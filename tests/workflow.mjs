import { lab } from '../server/index.mjs';
import { mkdtempSync, rmSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';
const dir = mkdtempSync(join(tmpdir(), 'prooftrace-'));
const server = lab(dir);
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const api = 'http://127.0.0.1:' + server.address().port + '/api/evidence';
async function post(action, id, path) {
  const body = new FormData();
  body.set('action', action);
  if (id) body.set('id', id);
  body.set('note', 'Checked file');
  if (path) body.set('file', new File([readFileSync(path)], 'events.log'));
  const response = await fetch(api, {
    method: 'POST',
    body
  });
  assert.equal(response.status, 200);
  return response.json();
}
try {
  const original = 'samples/original.txt',
    edited = 'samples/edited.txt';
  const {
    id
  } = await post('register', null, original);
  assert.ok(id);
  assert.equal((await post('verify', id, original)).match, true);
  const mismatch = await post('verify', id, edited);
  assert.equal(mismatch.match, false);
  assert.deepEqual(mismatch.changes.map(c => c.line), [1]);
  await post('custody', id);
  const {
    item,
    history,
    chainValid,
    signatureValid
  } = await (await fetch(api + '?id=' + id)).json();
  assert.ok(chainValid && signatureValid);
  assert.equal(history.length, 4);
  const proof = {
    manifest: item.manifest,
    signature: item.signature,
    public_key: JSON.parse(item.public_key),
    events: history,
    audit_head: history.at(-1).hash
  };
  const path = join(dir, 'proof.json');
  function verify(file) {
    writeFileSync(path, JSON.stringify(proof));
    return spawnSync(process.execPath, ['scripts/verify-proof.mjs', path, file, join(dir, 'public.json')]).status;
  }
  assert.equal(verify(original), 0);
  assert.equal(verify(edited), 1);
  proof.events[3].detail.note = 'Changed';
  assert.equal(verify(original), 1);
  assert.equal((await fetch(api, {
    headers: {
      Origin: 'https://example.org'
    }
  })).status, 403);
  console.log('Passed registration, matching, mismatch, custody, offline verification and origin checks.');
} finally {
  await new Promise(resolve => server.close(resolve));
  rmSync(dir, {
    recursive: true,
    force: true
  });
}
