export const encode = new TextEncoder();
export async function digest(bytes: BufferSource) {
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))).map(x => x.toString(16).padStart(2, '0')).join('');
}
export function b64(bytes: ArrayBuffer) {
  return btoa(String.fromCharCode(...new Uint8Array(bytes)));
}
export function unb64(s: string) {
  return Uint8Array.from(atob(s), c => c.charCodeAt(0));
}
export async function verifySignature(manifest: string, signature: string, key: JsonWebKey) {
  try {
    return await crypto.subtle.verify({
      name: 'ECDSA',
      hash: 'SHA-256'
    }, await crypto.subtle.importKey('jwk', key, {
      name: 'ECDSA',
      namedCurve: 'P-256'
    }, false, ['verify']), unb64(signature), encode.encode(manifest));
  } catch {
    return false;
  }
}
export function entities(text: string) {
  return [...new Set((text.match(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g) || []).filter(ip => ip.split('.').every(n => +n <= 255)))].slice(0, 100);
}
export function textDiff(a: string, b: string) {
  const aa = a.split('\n'),
    bb = b.split('\n');
  return Array.from({
    length: Math.max(aa.length, bb.length)
  }, (_, i) => ({
    line: i + 1,
    before: aa[i] ?? null,
    after: bb[i] ?? null
  })).filter(x => x.before !== x.after).slice(0, 200);
}
export async function checkChain(rows: any[]) {
  let previous = 'GENESIS';
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i],
      p = JSON.parse(row.payload);
    if (row.seq !== i + 1 || p.seq !== row.seq || p.previous !== previous || (await digest(encode.encode(row.payload))) !== row.hash) return false;
    previous = row.hash;
  }
  return rows.length > 0;
}
