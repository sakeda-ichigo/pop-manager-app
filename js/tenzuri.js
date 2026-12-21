// 天吊りPOP：天井から吊るす縦長のバナー。文字と色だけ。A3（または A4）縦を 2〜4 枚に分けて印刷し、のりしろ 10mm で貼り合わせる。
// 白黒印刷でも読めるよう、字は、地の色との明るさの差が大きい黒か白にする。
import { fitLine, fontStr, drawParagraph, textOn, cleanLine, cleanLines } from './drawutil.js';
import { pickFace } from './fonts.js';
export const TZ_W = 297, SHEET_H = 420, OVERLAP = 10, EDGE = 8, BORDER = 2.4;
export const TZ_HEAD = 4, TZ_HEAD_LEN = 12, TZ_APPEAL = 3, TZ_APPEAL_LEN = 12, TZ_PERIOD_LEN = 30, TZ_NOTE_LEN = 120;
export const TZ_THEMES = {
  black: { label: '黒', main: '#111111', accent: '#ffd400' }, red: { label: '赤', main: '#c8101a', accent: '#ffd400' },
  yellow: { label: '黄', main: '#ffd400', accent: '#111111' }, blue: { label: '青', main: '#0d4fa8', accent: '#ffd400' },
  green: { label: '緑', main: '#14702c', accent: '#ffd400' }, mono: { label: '白黒', main: '#111111', accent: '#ffffff' },
};
export const TZ_SHEETS = [2, 3, 4];
export const TZ_DEFAULT = () => ({ head: [], appeal: [], period: '', note: '', theme: 'red', face: 'gothic', sheets: 3, paper: 'A3' });
export function cleanTz(x) {
  const s = x || {};
  return { head: cleanLines(s.head, TZ_HEAD, TZ_HEAD_LEN), appeal: cleanLines(s.appeal, TZ_APPEAL, TZ_APPEAL_LEN), period: cleanLine(s.period, TZ_PERIOD_LEN), note: cleanLine(s.note, TZ_NOTE_LEN),
    theme: TZ_THEMES[s.theme] ? s.theme : 'red', face: pickFace(s.face), sheets: TZ_SHEETS.includes(Number(s.sheets)) ? Number(s.sheets) : 3, paper: s.paper === 'A4' ? 'A4' : 'A3' };
}
export const tzEmpty = (s) => { const c = cleanTz(s); return !c.head.length && !c.appeal.length; };
export const tzLength = (n) => n * SHEET_H - (n - 1) * OVERLAP;
// 完成したバナーを、mm の座標で描く（幅 TZ_W・長さ tzLength）。ctx は、mm の座標に拡大・移動してある前提
export function drawBanner(ctx, s) {
  const c = cleanTz(s), th = TZ_THEMES[c.theme], L = tzLength(c.sheets), W = TZ_W, face = c.face, w = W - EDGE * 2;
  const hasAp = c.appeal.length > 0, hasFoot = !!(c.period || c.note);
  const hH = L * (hasAp ? (hasFoot ? 0.46 : 0.58) : (hasFoot ? 0.68 : 1)), aH = hasAp ? L * (hasFoot ? 0.26 : 0.42) : 0, fH = L - hH - aH;
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, L);
  const panel = (y0, h, bg, lines, maxPx, fg) => {
    ctx.fillStyle = bg; ctx.fillRect(EDGE / 2, y0 + EDGE / 2, W - EDGE, h - EDGE);
    ctx.strokeStyle = '#111111'; ctx.lineWidth = BORDER; ctx.strokeRect(EDGE / 2, y0 + EDGE / 2, W - EDGE, h - EDGE);
    const inner = h - EDGE * 2, row = inner / Math.max(1, lines.length);
    ctx.fillStyle = fg; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    lines.forEach((ln, i) => { const px = fitLine(ctx, ln, face, w - 8, Math.min(row * 0.9, maxPx), 8); ctx.fillStyle = fg; ctx.fillText(ln, W / 2, y0 + EDGE + row * i + row / 2 + px * 0.36); });
  };
  panel(0, hH, th.main, c.head, 130, textOn(th.main));
  if (hasAp) panel(hH, aH, th.accent, c.appeal, 90, textOn(th.accent));
  if (hasFoot) {
    let y = hH + aH + EDGE;
    if (c.period) { const px = fitLine(ctx, c.period, face, w, Math.min(fH * 0.28, 40), 6); ctx.fillStyle = '#111'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.fillText(c.period, W / 2, y + px); y += px * 1.5; }
    if (c.note) drawParagraph(ctx, c.note, face, EDGE, y, w, 22, 5, '#222222', 'center', 1.35);
  }
}
// i 番目（0 から）の紙を、canvas に描く。paper：'A3'／'A4'（A4 は、同じ絵を 0.707 倍に縮める）。dpi は、その紙の dpi
export function renderSheet(canvas, s, i, dpi) {
  const c = cleanTz(s), k = c.paper === 'A4' ? 210 / 297 : 1, u = dpi / 25.4 * k;
  canvas.width = Math.round(TZ_W * u); canvas.height = Math.round(SHEET_H * u);
  const ctx = canvas.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.save(); ctx.scale(u, u); ctx.translate(0, -i * (SHEET_H - OVERLAP)); ctx.beginPath(); ctx.rect(0, i * (SHEET_H - OVERLAP), TZ_W, SHEET_H); ctx.clip();
  drawBanner(ctx, c); ctx.restore();
  if (i > 0) { ctx.save(); ctx.scale(u, u); ctx.strokeStyle = '#888'; ctx.lineWidth = 0.3; ctx.setLineDash([3, 2]); ctx.beginPath(); ctx.moveTo(0, OVERLAP); ctx.lineTo(TZ_W, OVERLAP); ctx.stroke(); ctx.fillStyle = '#888'; ctx.font = '4px sans-serif'; ctx.fillText('前の紙に重ねる線（' + (i + 1) + '枚目）', 3, OVERLAP - 1.5); ctx.restore(); }
  return canvas;
}
