// 白黒チラシ：A4／A3 縦・黒と白と灰色だけ。上に黒い帯（条件の 1 行＋大きな文字 1〜3 行）→ 注記 → 見出しつきのスタンプ欄 2 つ → きまりの文。
// すべて手で入れた文字だけで作る（画像・コード画像・入れ込みなし）。
import { fitLine, drawParagraph, fontStr, cleanLine, cleanLines } from './drawutil.js';
import { pickFace } from './fonts.js';
export const FLY_BIG_MAX = 3, FLY_BIG_LEN = 12, FLY_COND_LEN = 40, FLY_NOTES = 4, FLY_RULES = 6, FLY_LINE_LEN = 50, BOX_LEN = 12;
export const FLY_PAPERS = { A4: [210, 297], A3: [297, 420] };
const INK = '#111111', GREY = '#b5b5b5', PAPER = '#ffffff';
export const FLY_DEFAULT = () => ({ cond: '', big: [], notes: [], boxes: ['', ''], rules: [], face: 'gothic', paper: 'A4' });
export function cleanFlyer(f) {
  const x = f || {};
  return {
    cond: cleanLine(x.cond, FLY_COND_LEN), big: cleanLines(x.big, FLY_BIG_MAX, FLY_BIG_LEN), notes: cleanLines(x.notes, FLY_NOTES, FLY_LINE_LEN),
    boxes: [0, 1].map((i) => cleanLine(Array.isArray(x.boxes) ? x.boxes[i] : '', BOX_LEN)), rules: cleanLines(x.rules, FLY_RULES, FLY_LINE_LEN),
    face: pickFace(x.face), paper: x.paper === 'A3' ? 'A3' : 'A4',
  };
}
export const flyerEmpty = (f) => !cleanFlyer(f).big.length;
export const fillShop = (t, shop) => String(t).replace(/\{店名\}/g, shop || '当店');
// canvas に描く（W×H は px。紙の縦横比のまま）
export function drawFlyer(canvas, f, W, H, shop) {
  const c = cleanFlyer(f); canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d'), m = Math.round(W * 0.04), w = W - m * 2, face = c.face;
  ctx.fillStyle = PAPER; ctx.fillRect(0, 0, W, H);
  const bandH = H * (c.big.length ? 0.105 + 0.08 * c.big.length : 0.1);
  ctx.fillStyle = INK; ctx.fillRect(0, 0, W, bandH);
  let y = m * 0.8;
  if (c.cond) { const px = fitLine(ctx, c.cond, face, w, H * 0.026, 8); ctx.fillStyle = PAPER; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.fillText(c.cond, W / 2, y + px); y += px * 1.5; }
  const rowH = (bandH - y - m * 0.6) / Math.max(1, c.big.length);
  c.big.forEach((ln, i) => {
    const px = fitLine(ctx, ln, face, w, rowH * 0.92, 10); ctx.fillStyle = PAPER; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    const base = y + rowH * i + rowH * 0.5 + px * 0.36; ctx.fillText(ln, W / 2, base);
    if (i === c.big.length - 1) { ctx.fillRect(m, base + px * 0.2, w, Math.max(2, H * 0.003)); }
  });
  let ny = bandH + H * 0.015;
  c.notes.forEach((ln) => { ny = drawParagraph(ctx, fillShop(ln, shop), face, m, ny, w, H * 0.019, 2, '#333333', 'left', 1.25) + H * 0.004; });
  const boxes = c.boxes.map((t, i) => ({ t, i })).filter((b) => b.t);
  const rulesH = c.rules.length ? c.rules.length * H * 0.027 + H * 0.01 : 0;
  const footer = H * 0.03;
  const top = Math.max(ny + H * 0.012, bandH + H * 0.05), bottom = H - m - footer - rulesH;
  if (boxes.length && bottom - top > H * 0.12) {
    const gap = m, bw = boxes.length === 1 ? w * 0.6 : (w - gap) / 2, bh = bottom - top, hh = Math.min(H * 0.07, bh * 0.2);
    boxes.forEach((b, k) => {
      const bx = boxes.length === 1 ? (W - bw) / 2 : m + k * (bw + gap);
      ctx.fillStyle = INK; ctx.fillRect(bx, top, bw, hh);
      const px = fitLine(ctx, b.t, face, bw * 0.9, hh * 0.62, 8); ctx.fillStyle = PAPER; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.fillText(b.t, bx + bw / 2, top + hh / 2 + px * 0.36);
      ctx.strokeStyle = INK; ctx.lineWidth = Math.max(2, W * 0.003); ctx.strokeRect(bx, top, bw, bh);
      const cols = 3, rows = Math.max(2, Math.min(5, Math.floor((bh - hh) / (bw / cols)))), cell = Math.min(bw / cols, (bh - hh) / rows), r = cell * 0.36;
      for (let rr = 0; rr < rows; rr++) for (let cc = 0; cc < cols; cc++) {
        const cx = bx + bw / 2 + (cc - (cols - 1) / 2) * cell, cy = top + hh + (bh - hh) / 2 + (rr - (rows - 1) / 2) * cell;
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.strokeStyle = GREY; ctx.lineWidth = Math.max(2, W * 0.0025); ctx.setLineDash([r * 0.3, r * 0.2]); ctx.stroke(); ctx.setLineDash([]);
      }
    });
  }
  let ry = H - m - footer - rulesH + H * 0.008;
  c.rules.forEach((ln) => { ry = drawParagraph(ctx, '・' + fillShop(ln, shop), face, m, ry, w, H * 0.02, 1, INK, 'left', 1.3) + H * 0.006; });
  ctx.font = fontStr(face, H * 0.016); ctx.fillStyle = '#555'; ctx.textAlign = 'right'; ctx.textBaseline = 'alphabetic'; ctx.fillText(shop || '', W - m, H - m * 0.6);
  return canvas;
}
