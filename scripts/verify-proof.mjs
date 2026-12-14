import { readFile } from 'node:fs/promises';
import { createHash, webcrypto } from 'node:crypto';
const [proofPath, filePath, trustedKeyPath] = process.argv.slice(2);
if (!proofPath || !filePath) {
  console.error('Usage: node scripts/verify-proof.mjs proof.json original-file [trusted-public-key.json]');
  process.exit(2);
}
const proof = JSON.parse(await readFile(proofPath, 'utf8')),
  manifest = JSON.parse(proof.manifest);
const hash = b => createHash('sha256').update(b).digest('hex');
const key = trustedKeyPath ? JSON.parse(await readFile(trustedKeyPath, 'utf8')) : proof.public_key;
const publicKey = await webcrypto.subtle.importKey('jwk', key, {
  name: 'ECDSA',
  namedCurve: 'P-256'
}, false, ['verify']);
const signed = await webcrypto.subtle.verify({
  name: 'ECDSA',
  hash: 'SHA-256'
}, publicKey, Buffer.from(proof.signature, 'base64'), Buffer.from(proof.manifest));
const matches = hash(await readFile(filePath)) === manifest.sha256;
let previous = 'GENESIS',
  chain = proof.events.length > 0;
for (let i = 0; i < proof.events.length; i++) {
  const {
    hash: recordHash,
    ...payload
  } = proof.events[i];
  if (payload.evidence_id !== manifest.evidence_id || payload.seq !== i + 1 || payload.previous !== previous || hash(JSON.stringify(payload)) !== recordHash) chain = false;
  previous = recordHash;
}
chain = chain && previous === proof.audit_head;
console.log(JSON.stringify({
  signature_valid: signed,
  file_matches: matches,
  audit_links_valid: chain,
  trusted_key_supplied: !!trustedKeyPath
}, null, 2));
if (!trustedKeyPath) console.log('Embedded public key checks consistency only. Use an independently trusted key to establish signing authority.');
process.exitCode = signed && matches && chain ? 0 : 1;
