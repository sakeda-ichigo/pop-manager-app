// 招待コードの入口。コードそのものは持たず、ハッシュだけで照合する（ハッシュは access-config.js の 1 か所）。
// 一度通ると、この端末が覚える。ハッシュが変わると、古い印は無効になる（もう一度コードが要る）。

// 入力 → 照合用の文字：大文字にし、ハイフン類と空白を取り除く（全角の英数・ハイフンは半角にそろえる）
export const normCode = (s) => String(s == null ? '' : s).normalize('NFKC').toUpperCase().replace(/[\s\u2010-\u2015\u2212\uFF0D-]/g, '');

// SHA-256（外部の部品なし。crypto.subtle の無い環境でも動くよう自前）。入力は文字列（UTF-8）→ 16 進（小文字）
const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2]);
export function sha256Hex(str) {
  const msg = new TextEncoder().encode(String(str)), n = msg.length;
  const total = (((n + 9 + 63) >> 6) << 6), buf = new Uint8Array(total);
  buf.set(msg); buf[n] = 0x80;
  const dv = new DataView(buf.buffer);
  dv.setUint32(total - 8, Math.floor((n * 8) / 0x100000000)); dv.setUint32(total - 4, (n * 8) >>> 0);
  const H = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
  const w = new Uint32Array(64), rr = (x, k) => (x >>> k) | (x << (32 - k));
  for (let o = 0; o < total; o += 64) {
    for (let i = 0; i < 16; i++) w[i] = dv.getUint32(o + i * 4);
    for (let i = 16; i < 64; i++) {
      const s0 = rr(w[i - 15], 7) ^ rr(w[i - 15], 18) ^ (w[i - 15] >>> 3), s1 = rr(w[i - 2], 17) ^ rr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const S1 = rr(e, 6) ^ rr(e, 11) ^ rr(e, 25), ch = (e & f) ^ (~e & g), t1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
      const S0 = rr(a, 2) ^ rr(a, 13) ^ rr(a, 22), mj = (a & b) ^ (a & c) ^ (b & c), t2 = (S0 + mj) >>> 0;
      h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    H[0] += a; H[1] += b; H[2] += c; H[3] += d; H[4] += e; H[5] += f; H[6] += g; H[7] += h;
  }
  return Array.from(H, (x) => (x >>> 0).toString(16).padStart(8, '0')).join('');
}

// 入力したコードが、ハッシュに合うか
export const codeMatches = (input, hash) => {
  const n = normCode(input);
  return n !== '' && sha256Hex(n) === String(hash || '').toLowerCase();
};

// この端末が覚えている印（通ったときのハッシュ）。いまのハッシュと同じときだけ有効
const KEY = 'pml:access';
export function isUnlocked(hash, storage) {
  try { return (storage || localStorage).getItem(KEY) === String(hash); } catch (e) { return false; }
}
export function remember(hash, storage) {
  try { (storage || localStorage).setItem(KEY, String(hash)); return true; } catch (e) { return false; }
}
