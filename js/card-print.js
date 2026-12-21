import { normPhoto, drawFitted } from './imgfit.js';
// プライスカード：手で入れた商品名・価格などを、決めた型で A4 に並べて印刷する。画面に関わらない計算と描画だけ。
export const PAGE_MM = [210, 297], MARGIN_MM = 5;
export const MAX_COLS = 4, MAX_ROWS = 5;               // 縦のカード：A4 に 横 4 × 縦 5 まで（既定 4×4）
export const DEFAULT_COLS = 4, DEFAULT_ROWS = 4;
export const LAND_DEFAULT = { cols: 2, rows: 4 }, LAND_MAX = { cols: 2, rows: 4 }; // 横のカード：横 2 × 縦 4 まで
export const MAX_CARDS = 200, MAX_COPIES = 99, MAX_SHEETS = 100;                    // 保存できるカード数・1 枚の枚数・1 回に作る用紙の数
export const NAME_MAX = 40, NOTE_MAX = 30, PRICE_MAX = 99999;
export const HOLE_MM = [5, 6];                         // 穴あけガイド：上の端から円の中心まで・円の直径
const FONT = '"Hiragino Sans","Hiragino Kaku Gothic ProN","Noto Sans JP","Yu Gothic UI","Meiryo",sans-serif';
const ACCENT = '#c8340c';
// 台紙の色（字が黒のまま読めるよう、うすい色だけ）
export const CARD_COLORS = { white: '#ffffff', yellow: '#fff3b0', pink: '#ffd9e2', blue: '#d6ecff', green: '#dcf5d6', orange: '#ffe1c2' };
export const colorOf = (key) => CARD_COLORS[key] || CARD_COLORS.white;
export const orientOf = (o) => (o === 'l' ? 'l' : 'p');

export const newId = () => 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

// 入力を、保存する形にする。だめなら { error: '<理由>' }
export function normCard(v) {
  const name = String(v.name == null ? '' : v.name).replace(/\s+/g, ' ').trim().slice(0, NAME_MAX);
  const raw = String(v.price == null ? '' : v.price).normalize('NFKC').trim();
  const note = String(v.note == null ? '' : v.note).replace(/\s+/g, ' ').trim().slice(0, NOTE_MAX);
  const color = CARD_COLORS[v.color] ? v.color : 'white';
  if (!name) return { error: 'name' };
  if (!/^\d{1,5}$/.test(raw.replace(/[,，円]/g, ''))) return { error: 'price' }; // 空・数字以外は断る（0 円も可）
  const price = Number(raw.replace(/[,，円]/g, ''));
  if (price > PRICE_MAX) return { error: 'price' };
  const photo = normPhoto(v.photo);
  return photo ? { name, price, note, color, photo } : { name, price, note, color };
}

// 列×行を、決まった範囲にそろえる
export function gridOf(cols, rows, orient = 'p') {
  const l = orientOf(orient) === 'l', dc = l ? LAND_DEFAULT.cols : DEFAULT_COLS, dr = l ? LAND_DEFAULT.rows : DEFAULT_ROWS;
  const c = Math.min(Math.max(Math.floor(Number(cols)) || dc, 1), l ? LAND_MAX.cols : MAX_COLS);
  const r = Math.min(Math.max(Math.floor(Number(rows)) || dr, 1), l ? LAND_MAX.rows : MAX_ROWS);
  return { cols: c, rows: r, per: c * r };
}
// 用紙に並べたカード 1 枚の実寸（mm）。枠から 1mm 引いた大きさ（renderPage と同じ）
export function cardMm(cols, rows, orient = 'p') {
  const g = gridOf(cols, rows, orient);
  return [(PAGE_MM[0] - MARGIN_MM * 2) / g.cols - 1, (PAGE_MM[1] - MARGIN_MM * 2) / g.rows - 1];
}

// picks: [{ card, copies }] → ページごとの配列（空きは null）。startSlot：途中まで使った用紙の続きから（1 始まり）
export function layoutPages(picks, cols, rows, startSlot = 1, orient = 'p') {
  const { per } = gridOf(cols, rows, orient);
  const cards = picks.flatMap((p) => Array(Math.max(0, Math.min(MAX_COPIES, Math.floor(p.copies) || 0))).fill(p.card));
  if (!cards.length) return [];
  const lead = Math.min(Math.max(Math.floor(startSlot) || 1, 1), per) - 1;
  const all = Array(lead).fill(null).concat(cards);
  const pages = [];
  for (let i = 0; i < all.length; i += per) {
    const p = all.slice(i, i + per);
    while (p.length < per) p.push(null);
    pages.push(p);
  }
  return pages;
}
export const sheetsFor = (n, per, startSlot = 1) => (n > 0 ? Math.ceil((n + Math.min(Math.max(Math.floor(startSlot) || 1, 1), per) - 1) / per) : 0);

// 折り返し：英数字のひとかたまり（500ml など）は途中で切らず、空白のところと、日本語の字の間で折る
function wrap(ctx, text, maxW) {
  const units = String(text).match(/[A-Za-z0-9.,%/+\-]+|\s|[^\s]/gu) || [];
  const lines = []; let cur = '';
  for (const u of units) {
    if (/^\s$/.test(u) && !cur) continue;
    if (cur && ctx.measureText(cur + u).width > maxW) { lines.push(cur.trimEnd()); cur = /^\s$/.test(u) ? '' : u; } else cur += u;
  }
  if (cur.trim()) lines.push(cur.trimEnd());
  return lines;
}
export function fitText(ctx, text, maxW, maxLines, startPx, minPx, weight) {
  let px = Math.max(1, Math.round(startPx));
  for (;;) {
    ctx.font = weight + ' ' + px + 'px ' + FONT;
    const lines = wrap(ctx, text, maxW);
    if (lines.length <= maxLines || px <= minPx) return { px, lines: lines.slice(0, maxLines) };
    px -= 1;
  }
}

// カード 1 枚（縦・横どちらも同じ並び：穴あけの印 → ひとこと → 商品名 → 税込価格）。大きさは、カードの高さに合わせて決める
export function drawCard(ctx, card, x, y, w, h, u, img) {
  const s = Math.min(w / (48 * u), h / (68 * u)), pad = 3 * u * Math.min(1, s), inner = w - pad * 2;
  const top0 = (HOLE_MM[0] * Math.min(1, s) + HOLE_MM[1] / 2 + 1) * u;           // 穴あけの印の下から
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 2.5 * u); ctx.clip();
  ctx.fillStyle = colorOf(card.color); ctx.fillRect(x, y, w, h);
  ctx.restore();
  ctx.strokeStyle = '#9a9a9a'; ctx.lineWidth = Math.max(1, 0.2 * u);
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 2.5 * u); ctx.stroke();
  // パンチの穴あけガイド：上の真ん中に、点線の円と十字
  const hx = x + w / 2, hy = y + HOLE_MM[0] * Math.min(1, s) * u, hr = HOLE_MM[1] / 2 * Math.min(1, s) * u;
  ctx.save(); ctx.strokeStyle = '#8a8a8a'; ctx.lineWidth = Math.max(1, 0.18 * u); ctx.setLineDash([0.8 * u, 0.6 * u]);
  ctx.beginPath(); ctx.arc(hx, hy, hr, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
  ctx.beginPath(); ctx.moveTo(hx - hr * 0.4, hy); ctx.lineTo(hx + hr * 0.4, hy); ctx.moveTo(hx, hy - hr * 0.4); ctx.lineTo(hx, hy + hr * 0.4); ctx.stroke();
  ctx.restore();

  const small = Math.max(6, Math.round(h * 0.04)), tp = '¥' + Number(card.price).toLocaleString('ja-JP');
  const pr = fitText(ctx, tp, inner * 0.8, 1, h * 0.26, h * 0.08, 900);
  const priceBase = y + h - pad - small * 0.6 - h * 0.04;                        // 税込価格の文字の下の線
  // ひとこと：色の帯（あれば）
  let bandH = card.note ? h * 0.1 : 0, nt = card.note ? fitText(ctx, card.note, inner * 0.94, 1, bandH * 0.64, bandH * 0.3, 900) : null;
  if (nt && nt.px < bandH * 0.45) { bandH = h * 0.14; nt = fitText(ctx, card.note, inner * 0.94, 2, bandH * 0.4, bandH * 0.2, 900); }
  const bandTop = y + top0 + h * 0.02;
  if (card.note) {
    ctx.fillStyle = ACCENT; ctx.beginPath(); ctx.roundRect(x + pad, bandTop, inner, bandH, 1.2 * u); ctx.fill();
    ctx.font = '900 ' + nt.px + 'px ' + FONT; ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    nt.lines.forEach((ln, i) => ctx.fillText(ln, x + w / 2, bandTop + bandH / 2 + (i - (nt.lines.length - 1) / 2) * nt.px * 1.1));
  }
  // 商品名：帯（無ければ穴の印）の下から、税込価格の上まで（3 行まで。入らなければ小さく）
  let nTop = card.note ? bandTop + bandH + h * 0.02 : bandTop;
  if (card.photo && img) {           // 自分の写真：横長の枠（見せる所と、枠いっぱい／全体を入れる、は設定どおり）
    const ph = h * 0.26; drawFitted(ctx, img, x + pad, nTop, inner, ph, card.photo, 1.2 * u);
    ctx.strokeStyle = '#c4c4c4'; ctx.lineWidth = Math.max(1, 0.15 * u); ctx.beginPath(); ctx.roundRect(x + pad, nTop, inner, ph, 1.2 * u); ctx.stroke();
    nTop += ph + h * 0.015;
  }
  const nBottom = priceBase - pr.px - h * 0.03, nSpace = Math.max(h * 0.1, nBottom - nTop);
  const nm = fitText(ctx, card.name, inner, 3, Math.min(h * 0.12, nSpace / 1.3), h * 0.035, 800);
  ctx.font = '800 ' + nm.px + 'px ' + FONT; ctx.fillStyle = '#1b1b1b'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  const lh = nm.px * 1.2;
  let ny = nTop + (nSpace - lh * nm.lines.length) / 2 + nm.px;
  for (const ln of nm.lines) { ctx.fillText(ln, x + w / 2, ny); ny += lh; }
  // 税込価格（大きく）と「税込」
  ctx.font = '900 ' + pr.px + 'px ' + FONT;
  const pw = ctx.measureText(tp).width;
  ctx.font = '700 ' + small + 'px ' + FONT;
  const tw = ctx.measureText('税込').width, px0 = x + (w - pw - tw - small * 0.4) / 2;
  ctx.textAlign = 'left'; ctx.fillStyle = ACCENT; ctx.font = '900 ' + pr.px + 'px ' + FONT;
  ctx.fillText(tp, px0, priceBase);
  ctx.fillStyle = '#1b1b1b'; ctx.font = '700 ' + small + 'px ' + FONT;
  ctx.fillText('税込', px0 + pw + small * 0.4, priceBase);
}

// 1 ページ（A4 縦）を canvas に描く。dpi 300 が印刷用
export function renderPage(canvas, slots, cols, rows, dpi = 300, orient = 'p', imgOf = null) {
  const g = gridOf(cols, rows, orient), c = g.cols;
  const u = dpi / 25.4;
  const cw = (PAGE_MM[0] - MARGIN_MM * 2) / g.cols, ch = (PAGE_MM[1] - MARGIN_MM * 2) / g.rows;
  canvas.width = Math.round(PAGE_MM[0] * u); canvas.height = Math.round(PAGE_MM[1] * u);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  slots.forEach((it, i) => {
    if (!it) return;
    const col = i % c, row = Math.floor(i / c);
    drawCard(ctx, it, (MARGIN_MM + col * cw) * u + 0.5 * u, (MARGIN_MM + row * ch) * u + 0.5 * u, (cw - 1) * u, (ch - 1) * u, u, imgOf && it.photo ? imgOf(it.photo.id) : null);
  });
  return canvas;
}
