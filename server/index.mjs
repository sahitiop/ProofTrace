import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { generateKeyPairSync, createPrivateKey, createPublicKey, sign, verify, randomUUID, createHash } from 'node:crypto';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { resolve, extname } from 'node:path';
import { checkChain, entities, textDiff } from '../lib/proof.ts';
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const actor = 'Local analyst';
const maxBytes = 5 * 1024 * 1024;
export function lab(directory) {
  mkdirSync(directory, {
    recursive: true,
    mode: 0o700
  });
  const keyPath = resolve(directory, 'signing.pem');
  if (!existsSync(keyPath)) {
    if (existsSync(resolve(directory, 'lab.sqlite'))) throw Error('Restore the original signing key before continuing.');
    const pair = generateKeyPairSync('ec', {
      namedCurve: 'prime256v1'
    });
    writeFileSync(keyPath, pair.privateKey.export({
      type: 'pkcs8',
      format: 'pem'
    }), {
      flag: 'wx',
      mode: 0o600
    });
  }
  const key = createPrivateKey(readFileSync(keyPath));
  const pub = createPublicKey(key);
  const jwk = JSON.stringify(pub.export({
    format: 'jwk'
  }));
  writeFileSync(resolve(directory, 'public.json'), jwk);
  const db = new DatabaseSync(resolve(directory, 'lab.sqlite'));
  db.exec(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'));
  const one = (sql, ...args) => db.prepare(sql).get(...args);
  const run = (sql, ...args) => db.prepare(sql).run(...args);
  function audit(id, action, detail = {}) {
    const prev = one('SELECT seq,hash FROM events WHERE evidence_id=? ORDER BY seq DESC LIMIT 1', id);
    const seq = (prev?.seq ?? 0) + 1;
    const payload = JSON.stringify({
      evidence_id: id,
      seq,
      at: new Date().toISOString(),
      actor,
      action,
      detail,
      previous: prev?.hash ?? 'GENESIS'
    });
    run('INSERT INTO events VALUES(?,?,?,?,?)', randomUUID(), id, seq, payload, hash(payload));
  }
  function valid(item) {
    const m = JSON.parse(item.manifest);
    return m.evidence_id === item.id && m.sha256 === item.hash && m.filename === item.name && m.case === item.case_name && m.size === item.size && m.registered_at === item.created && item.public_key === jwk && verify('sha256', Buffer.from(item.manifest), {
      key: pub,
      dsaEncoding: 'ieee-p1363'
    }, Buffer.from(item.signature, 'base64'));
  }
  async function api(req, res, url, json) {
    if (req.method === 'GET' && !url.searchParams.has('id')) {
      return json({
        items: db.prepare('SELECT * FROM evidence ORDER BY created DESC').all(),
        user: actor
      });
    }
    let form;
    if (req.method === 'POST') {
      const parts = [];
      let length = 0;
      for await (const chunk of req) {
        length += chunk.length;
        if (length > maxBytes + 65536) return json({
          error: 'Maximum upload is 5 MB.'
        }, 413);
        parts.push(chunk);
      }
      form = await new Response(Buffer.concat(parts), {
        headers: {
          'Content-Type': req.headers['content-type']
        }
      }).formData();
    }
    const action = form?.get('action') ?? 'register';
    const id = form?.get('id') ?? url.searchParams.get('id');
    const item = id && one('SELECT * FROM evidence WHERE id=?', id);
    if ((!form || action !== 'register') && !item) return json({
      error: 'Record not found.'
    }, 404);
    const bytes = () => one('SELECT bytes FROM originals WHERE id=?', id).bytes;
    if (!form) {
      if (url.searchParams.get('download') === '1') {
        const data = bytes();
        if (!valid(item) || hash(data) !== item.hash) return json({
          error: 'Original failed validation.'
        }, 409);
        audit(id, 'Original downloaded');
        res.writeHead(200, {
          'Content-Type': 'application/octet-stream',
          'Content-Disposition': "attachment; filename*=UTF-8''" + encodeURIComponent(item.name)
        });
        return res.end(data);
      }
      const rows = db.prepare('SELECT * FROM events WHERE evidence_id=? ORDER BY seq').all(id);
      const history = rows.map(r => ({
        ...JSON.parse(r.payload),
        hash: r.hash
      }));
      return json({
        item,
        history,
        chainValid: (await checkChain(rows)) && history.every(e => e.evidence_id === id),
        signatureValid: valid(item)
      });
    }
    if (action === 'custody') {
      const note = String(form.get('note') ?? '').trim();
      if (!note || note.length > 1000) return json({
        error: 'Use 1–1000 characters.'
      }, 400);
      audit(id, 'Custody note recorded', {
        note
      });
      return json({
        ok: true
      });
    }
    const file = form.get('file');
    if (!(file instanceof File) || file.size > maxBytes) return json({
      error: 'Select a file up to 5 MB.'
    }, 400);
    const data = Buffer.from(await file.arrayBuffer()),
      sha = hash(data);
    const isText = name => /\.(log|txt|csv|json|md|xml|yaml|yml|js|py|html)$/i.test(name);
    if (action === 'verify') {
      const original = Buffer.from(bytes());
      const baselineValid = hash(original) === item.hash,
        signatureValid = valid(item);
      if (!baselineValid || !signatureValid) {
        audit(id, 'Baseline validation failed', {
          baselineValid,
          signatureValid
        });
        return json({
          error: 'Stored original or signature failed validation. Comparison stopped.'
        }, 409);
      }
      const match = sha === item.hash;
      const text = isText(item.name) || item.mime.startsWith('text/');
      const preview = text && !match && Math.max(data.length, original.length) <= 512 * 1024;
      const changes = preview ? textDiff(original.toString(), data.toString()) : [];
      audit(id, 'Candidate verified', {
        candidate: file.name,
        sha256: sha,
        match,
        baselineValid,
        signatureValid
      });
      return json({
        match,
        hash: sha,
        baselineValid,
        signatureValid,
        changes,
        text: preview,
        originalSize: item.size,
        candidateSize: data.length,
        note: match ? 'Candidate matches the registered bytes.' : 'Candidate differs from the registered bytes.'
      });
    }
    if (action !== 'register') return json({
      error: 'Unknown action.'
    }, 400);
    const uid = randomUUID(),
      created = new Date().toISOString(),
      name = file.name.slice(0, 255);
    const label = String(form.get('caseName') ?? '').trim().slice(0, 100) || 'Untitled investigation';
    const manifest = JSON.stringify({
      version: 1,
      evidence_id: uid,
      filename: name,
      case: label,
      size: file.size,
      sha256: sha,
      registered_at: created,
      collector: actor,
      signature_authority: 'ProofTrace local'
    });
    const signature = sign('sha256', Buffer.from(manifest), {
      key,
      dsaEncoding: 'ieee-p1363'
    }).toString('base64');
    const ips = isText(name) || file.type.startsWith('text/') ? entities(data.toString()) : [];
    db.exec('BEGIN IMMEDIATE');
    try {
      run('INSERT INTO evidence VALUES(?,?,?,?,?,?,?,?,?,?,?,?)', uid, actor, name, label, file.type, file.size, created, sha, manifest, signature, jwk, JSON.stringify(ips));
      run('INSERT INTO originals VALUES(?,?)', uid, data);
      audit(uid, 'Evidence registered', {
        sha256: sha
      });
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
    return json({
      id: uid
    });
  }
  const server = createServer(async (req, res) => {
    const json = (data, status = 200) => {
      res.writeHead(status, {
        'Content-Type': 'application/json'
      });
      res.end(JSON.stringify(data));
    };
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'");
    const host = '127.0.0.1:' + server.address().port;
    if (req.headers.host !== host || req.headers.origin && req.headers.origin !== 'http://' + host || req.headers['sec-fetch-site'] && !['none', 'same-origin'].includes(req.headers['sec-fetch-site'])) return json({
      error: 'Local requests only.'
    }, 403);
    try {
      const url = new URL(req.url, 'http://' + host);
      if (!['POST', 'GET'].includes(req.method)) return json({
        error: 'Method not supported.'
      }, 405);
      if (url.pathname === '/api/evidence') return await api(req, res, url, json);
      const path = url.pathname === '/' ? '/index.html' : url.pathname;
      if (path !== '/index.html' && !/^\/assets\/[\w.-]+\.(js|css)$/.test(path)) return json({
        error: 'Not found.'
      }, 404);
      const data = readFileSync('dist' + path);
      res.setHeader('Content-Type', {
        '.html': 'text/html',
        '.js': 'text/javascript',
        '.css': 'text/css'
      }[extname(path)]);
      res.end(data);
    } catch (e) {
      console.error(e.message);
      json({
        error: 'Unable to complete request. Check the local console.'
      }, 500);
    }
  });
  server.once('close', () => db.close());
  return server;
}
if (import.meta.main) lab('.data').listen(4173, '127.0.0.1', () => console.log('ProofTrace: http://127.0.0.1:4173'));
