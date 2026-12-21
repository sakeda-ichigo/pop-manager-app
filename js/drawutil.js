// 描くための小さな道具（チラシ・天吊り・ポスターで共通）
import { faceOf } from './fonts.js';
export const fontStr = (face, px) => { const f = faceOf(face); return f.weight + ' ' + Math.round(px) + 'px ' + f.stack; };
// 1 行が maxW に入る大きさ（maxPx から minPx まで下げる）
export function fitLine(ctx, text, face, maxW, maxPx, minPx = 6) {
  let px = Math.max(minPx, Math.round(maxPx));
  for (; px > minPx; px--) { ctx.font = fontStr(face, px); if (ctx.measureText(text).width <= maxW) break; }
  ctx.font = fontStr(face, px); return px;
}
// 折り返し（英数字のひとかたまりは切らない）
export function wrapText(ctx, text, maxW) {
  const units = String(text).match(/[A-Za-z0-9.,%/+\-]+|\s|[^\s]/gu) || [], lines = []; let cur = '';
  for (const u of units) {
    if (/^\s$/.test(u) && !cur) continue;
    if (cur && ctx.measureText(cur + u).width > maxW) { lines.push(cur.trimEnd()); cur = /^\s$/.test(u) ? '' : u; } else cur += u;
  }
  if (cur.trim()) lines.push(cur.trimEnd());
  return lines;
}
// 文章を、枠の幅に折り返して、maxLines 行に入る大きさで描く。描いた下の端を返す
export function drawParagraph(ctx, text, face, x, y, maxW, maxPx, maxLines, color, align = 'left', lh = 1.3) {
  let px = Math.round(maxPx), lines;
  for (;;) { ctx.font = fontStr(face, px); lines = wrapText(ctx, text, maxW); if (lines.length <= maxLines || px <= 6) break; px -= 1; }
  ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'alphabetic';
  const ax = align === 'center' ? x + maxW / 2 : align === 'right' ? x + maxW : x;
  lines.slice(0, maxLines).forEach((ln, i) => ctx.fillText(ln, ax, y + px + i * px * lh));
  return y + px * lh * Math.min(lines.length, maxLines);
}
export const cleanLine = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, n);
export const cleanLines = (v, n, len) => (Array.isArray(v) ? v : String(v == null ? '' : v).split(/\r?\n/)).map((l) => cleanLine(l, len)).filter(Boolean).slice(0, n);
// 明るさの比（白黒印刷でも読める字の色を選ぶ）
const chan = (v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
export function lum(hex) { const m = /^#?([0-9a-f]{6})$/i.exec(String(hex)); if (!m) return 0; const n = parseInt(m[1], 16); return 0.2126 * chan((n >> 16) & 255) + 0.7152 * chan((n >> 8) & 255) + 0.0722 * chan(n & 255); }
export const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
export const textOn = (bg) => (contrast(bg, '#111111') >= contrast(bg, '#ffffff') ? '#111111' : '#ffffff');
