// SHA-256 written out, so the seal can update on every keystroke without waiting on a promise.
const K = [], H0 = [];
for (let n = 2; K.length < 64; n++) {
  let prime = true;
  for (let d = 2; d * d <= n; d++) if (n % d === 0) prime = false;
  if (!prime) continue;
  const frac = x => (x - Math.floor(x)) * 2 ** 32 | 0;
  if (H0.length < 8) H0.push(frac(Math.sqrt(n)));
  K.push(frac(Math.cbrt(n)));
}
const rr = (x, n) => x >>> n | x << 32 - n;

export function sha256(text) {
  const m = [...new TextEncoder().encode(text)], len = m.length * 8;
  m.push(128);
  while (m.length % 64 !== 56) m.push(0);
  for (let i = 7; i >= 0; i--) m.push(Math.floor(len / 2 ** (8 * i)) & 255);
  const H = [...H0];
  for (let o = 0; o < m.length; o += 64) {
    const w = [];
    for (let i = 0; i < 64; i++) {
      w[i] = i < 16
        ? m[o + 4 * i] << 24 | m[o + 4 * i + 1] << 16 | m[o + 4 * i + 2] << 8 | m[o + 4 * i + 3]
        : (w[i - 16] + (rr(w[i - 15], 7) ^ rr(w[i - 15], 18) ^ w[i - 15] >>> 3) + w[i - 7] + (rr(w[i - 2], 17) ^ rr(w[i - 2], 19) ^ w[i - 2] >>> 10)) | 0;
    }
    let [a, b, c, d, e, f, g, j] = H;
    for (let i = 0; i < 64; i++) {
      const t1 = (j + (rr(e, 6) ^ rr(e, 11) ^ rr(e, 25)) + (e & f ^ ~e & g) + K[i] + w[i]) | 0;
      const t2 = ((rr(a, 2) ^ rr(a, 13) ^ rr(a, 22)) + (a & b ^ a & c ^ b & c)) | 0;
      j = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    [a, b, c, d, e, f, g, j].forEach((v, i) => { H[i] = (H[i] + v) | 0; });
  }
  return H.flatMap(v => [24, 16, 8, 0].map(s => v >>> s & 255));
}
export const hex = bytes => bytes.map(x => x.toString(16).padStart(2, '0')).join('');
export const bit = (bytes, i) => bytes[i >> 3] >> (7 - i % 8) & 1;
