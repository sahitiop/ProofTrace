import { strict as assert } from 'node:assert';
import { digest, encode, b64, verifySignature, checkChain, textDiff, entities } from '../lib/proof.ts';
assert.equal(await digest(encode.encode('abc')), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
const key = await crypto.subtle.generateKey({
  name: 'ECDSA',
  namedCurve: 'P-256'
}, true, ['sign', 'verify']);
const manifest = JSON.stringify({
  sha256: await digest(encode.encode('original'))
});
const signature = b64(await crypto.subtle.sign({
  name: 'ECDSA',
  hash: 'SHA-256'
}, key.privateKey, encode.encode(manifest)));
const pub = await crypto.subtle.exportKey('jwk', key.publicKey);
assert.equal(await verifySignature(manifest, signature, pub), true);
assert.equal(await verifySignature(manifest + ' ', signature, pub), false);
const p1 = JSON.stringify({
    seq: 1,
    previous: 'GENESIS'
  }),
  h1 = await digest(encode.encode(p1));
const p2 = JSON.stringify({
  seq: 2,
  previous: h1
});
const rows = [{
  seq: 1,
  payload: p1,
  hash: h1
}, {
  seq: 2,
  payload: p2,
  hash: await digest(encode.encode(p2))
}];
assert.equal(await checkChain(rows), true);
assert.equal(await checkChain([...rows].reverse()), false);
assert.equal(await checkChain([{
  ...rows[0],
  payload: p1 + ' '
}, rows[1]]), false);
assert.deepEqual(textDiff('LOGIN FAILED', 'LOGIN SUCCESS'), [{
  line: 1,
  before: 'LOGIN FAILED',
  after: 'LOGIN SUCCESS'
}]);
assert.deepEqual(entities('10.0.0.27 999.1.1.1 10.0.0.27'), ['10.0.0.27']);
console.log('Passed: known SHA-256 vector, valid and altered signatures, chain ordering and mutation, text diff, IPv4 extraction.');
