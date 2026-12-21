// 最小の PDF 作成。1 ページ = 用紙いっぱいの JPEG 1 枚。外部ライブラリなし。
export const A4_PT = [595.28, 841.89];
const enc = new TextEncoder();

// pages: [{ jpeg: Uint8Array, width: px, height: px, size?: [pt, pt] }] → Uint8Array（size が無ければ A4 縦）
export function buildPdf(pages) {
  const parts = []; let len = 0; const offsets = [];
  const push = (x) => { const b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); len += b.length; };
  const obj = (n, body) => { offsets[n] = len; push(n + ' 0 obj\n'); push(body); push('\nendobj\n'); };
  const N = pages.length;
  push('%PDF-1.4\n');
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  obj(2, '<< /Type /Pages /Count ' + N + ' /Kids [' + pages.map((_, i) => (3 + i * 3) + ' 0 R').join(' ') + '] >>');
  pages.forEach((p, i) => {
    const pg = 3 + i * 3, ct = pg + 1, im = pg + 2, S = p.size || A4_PT;
    obj(pg, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + S[0] + ' ' + S[1] + '] /Resources << /XObject << /Im0 ' + im + ' 0 R >> >> /Contents ' + ct + ' 0 R >>');
    const c = 'q ' + S[0] + ' 0 0 ' + S[1] + ' 0 0 cm /Im0 Do Q';
    obj(ct, '<< /Length ' + c.length + ' >>\nstream\n' + c + '\nendstream');
    offsets[im] = len;
    push(im + ' 0 obj\n<< /Type /XObject /Subtype /Image /Width ' + p.width + ' /Height ' + p.height + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + p.jpeg.length + ' >>\nstream\n');
    push(p.jpeg); push('\nendstream\nendobj\n');
  });
  const total = 3 + N * 3, xref = len;
  let x = 'xref\n0 ' + total + '\n0000000000 65535 f \n';
  for (let n = 1; n < total; n++) x += String(offsets[n]).padStart(10, '0') + ' 00000 n \n';
  push(x + 'trailer\n<< /Size ' + total + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');
  const out = new Uint8Array(len); let o = 0;
  for (const b of parts) { out.set(b, o); o += b.length; }
  return out;
}
