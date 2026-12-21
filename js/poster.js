// 今週のポスター：今週のおすすめを手で入れて、自由に置いて、1 枚のポスターにする。A4／A3 縦（同じ縦横比）。
// 商品は、写真の大きさ（大・中・小）で目立ち方を変える。写真は自分のもの（なくてもよい）。座標は、ポスターの幅 1000 ×高さ 1414 を基準にした値。
import { fitLine, fontStr, drawParagraph, textOn, cleanLine } from './drawutil.js';
import { drawFitted, normPhoto } from './imgfit.js';
import { pickFace } from './fonts.js';
export const PW = 1000, PH = 1414, HEAD_H = 230, FOOT_H = 70, FREE_TOP = HEAD_H + 20, FREE_BOTTOM = PH - FOOT_H - 10;
export const MAX_ITEMS = 12, NAME_MAX = 20, TAG_MAX = 10, TITLE_MAX = 16, SUB_MAX = 30, NOTE_MAX = 60;
export const SIZES = { l: { label: '大', w: 460 }, m: { label: '中', w: 330 }, s: { label: '小', w: 240 } };
export const BANDS = { red: '#c8340c', blue: '#0d4fa8', green: '#14702c', orange: '#e07b00', navy: '#1f2a5a', black: '#111111' };
export const BGS = { white: '#ffffff', cream: '#fff7e0', sky: '#e6f3ff', mint: '#e4f6e4', rose: '#ffe8ee' };
export const BAND_LABEL = { red: '赤', blue: '青', green: '緑', orange: 'だいだい', navy: '紺', black: '黒' };
export const BG_LABEL = { white: '白', cream: 'クリーム', sky: 'うす青', mint: 'うす緑', rose: 'うすピンク' };
export const POSTER_PAPERS = { A4: [210, 297], A3: [297, 420] };
export const POSTER_DEFAULT = () => ({ title: '', sub: '', note: '', band: 'red', bg: 'cream', face: 'gothic', paper: 'A4', items: [] });
export const newItemId = () => 'i' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const clamp01 = (v, d = 0.5) => { const n = Number(v); return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : d; };
export function normItem(x) {
  const name = cleanLine(x && x.name, NAME_MAX); if (!name) return null;
  const photo = normPhoto(x.photo);
  return { id: String((x && x.id) || newItemId()).replace(/[^\w-]/g, '').slice(0, 30) || newItemId(), name, tag: cleanLine(x.tag, TAG_MAX), ...(photo ? { photo } : {}), cx: clamp01(x.cx), cy: clamp01(x.cy), size: SIZES[x.size] ? x.size : 'm' };
}
export function cleanPoster(x) {
  const s = x || {}, seen = new Set(), items = [];
  (Array.isArray(s.items) ? s.items : []).forEach((it) => { const n = normItem(it || {}); if (n && items.length < MAX_ITEMS && !seen.has(n.id)) { seen.add(n.id); items.push(n); } });
  return { title: cleanLine(s.title, TITLE_MAX), sub: cleanLine(s.sub, SUB_MAX), note: cleanLine(s.note, NOTE_MAX), band: BANDS[s.band] ? s.band : 'red', bg: BGS[s.bg] ? s.bg : 'cream', face: pickFace(s.face), paper: s.paper === 'A3' ? 'A3' : 'A4', items };
}
export const posterEmpty = (p) => { const c = cleanPoster(p); return !c.title && !c.items.length; };
// 1 つの置き場所（写真＋名前）の、縦横の大きさ。写真は横長（3:2）
export const tileSize = (it) => { const w = SIZES[it.size].w; return { w, ph: w * 0.66, h: w * 0.66 + 78 }; };
// 中心 (cx,cy)（0〜1）から、ポスター上の左上の位置。はみ出さないよう、自由に置ける範囲に収める
export function tileRect(it) {
  const t = tileSize(it), x = it.cx * (PW - t.w), y = FREE_TOP + it.cy * (FREE_BOTTOM - FREE_TOP - t.h);
  return { x, y, w: t.w, h: t.h };
}
// ポスター上の点 (px,py) に当たる置き場所（いちばん手前）
export function hitItem(items, px, py) {
  for (let i = items.length - 1; i >= 0; i--) { const r = tileRect(items[i]); if (px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h) return items[i]; }
  return null;
}
// 点 (px,py) を、置き場所の中心にしたときの cx,cy
export function posToCenter(it, px, py) {
  const t = tileSize(it);
  return { cx: clamp01((px - t.w / 2) / (PW - t.w), 0.5), cy: clamp01((py - t.h / 2 - FREE_TOP) / (FREE_BOTTOM - FREE_TOP - t.h), 0.5) };
}
// 自動で並べる：大きい順に、行ごとに詰める
export function autoLayout(items) {
  const order = items.slice().sort((a, b) => SIZES[b.size].w - SIZES[a.size].w), rows = [];
  const gap = 30; let row = [], rw = 0;
  order.forEach((it) => { const t = tileSize(it); if (row.length && rw + gap + t.w > PW - 60) { rows.push(row); row = []; rw = 0; } row.push(it); rw += (row.length > 1 ? gap : 0) + t.w; });
  if (row.length) rows.push(row);
  const hs = rows.map((r) => Math.max(...r.map((it) => tileSize(it).h))), total = hs.reduce((a, b) => a + b, 0) + gap * (rows.length - 1), free = FREE_BOTTOM - FREE_TOP;
  let y = FREE_TOP + Math.max(0, (free - total) / 2); const pos = new Map();
  rows.forEach((r, ri) => {
    const tw = r.reduce((a, it) => a + tileSize(it).w, 0) + gap * (r.length - 1); let x = (PW - tw) / 2;
    r.forEach((it) => { const t = tileSize(it); const yy = y + (hs[ri] - t.h) / 2; pos.set(it.id, { cx: clamp01((x) / Math.max(1, PW - t.w)), cy: clamp01((yy - FREE_TOP) / Math.max(1, free - t.h)) }); x += t.w + gap; });
    y += hs[ri] + gap;
  });
  return items.map((it) => ({ ...it, ...(pos.get(it.id) || {}) }));
}
// ひとこと（値段など）を、丸い印の中で 2 行にする：真ん中に近い所で、数字の途中を避けて切る
export function splitTag(t) {
  if (t.length <= 5) return [t];
  const isD = (ch) => /[0-9０-９,.]/.test(ch); let best = -1;
  for (let i = 1; i < t.length; i++) { if (isD(t[i - 1]) && isD(t[i])) continue; if (best < 0 || Math.abs(i - t.length / 2) < Math.abs(best - t.length / 2)) best = i; }
  if (best < 0) best = Math.ceil(t.length / 2);
  return [t.slice(0, best), t.slice(best)];
}
// ポスター 1 枚を、canvas に描く。imgOf(id)：写真の Image（なければ null）。W は px（高さは W×√2）
export function drawPoster(canvas, p, W, shop, imgOf) {
  const c = cleanPoster(p), H = Math.round(W * PH / PW), k = W / PW; canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d'); ctx.save(); ctx.scale(k, k);
  const band = BANDS[c.band], face = c.face;
  ctx.fillStyle = BGS[c.bg]; ctx.fillRect(0, 0, PW, PH);
  ctx.fillStyle = band; ctx.fillRect(0, 0, PW, HEAD_H);
  const fg = textOn(band);
  if (c.title) { const px = fitLine(ctx, c.title, face, PW - 100, c.sub ? 130 : 160, 30); ctx.fillStyle = fg; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.fillText(c.title, PW / 2, c.sub ? 120 : 150 + 0); }
  if (c.sub) { const px = fitLine(ctx, c.sub, face, PW - 120, 46, 18); ctx.fillStyle = fg; ctx.textAlign = 'center'; ctx.fillText(c.sub, PW / 2, HEAD_H - 38); }
  c.items.forEach((it) => {
    const r = tileRect(it), t = tileSize(it), img = it.photo && imgOf ? imgOf(it.photo.id) : null;
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.18)'; ctx.shadowBlur = 14; ctx.shadowOffsetY = 4; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.roundRect(r.x, r.y, r.w, r.h, 16); ctx.fill(); ctx.restore();
    ctx.strokeStyle = '#d6d6d6'; ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect(r.x, r.y, r.w, r.h, 16); ctx.stroke();
    if (it.photo && img) drawFitted(ctx, img, r.x + 8, r.y + 8, r.w - 16, t.ph - 8, it.photo, 10);
    else { ctx.fillStyle = band; ctx.globalAlpha = 0.12; ctx.beginPath(); ctx.roundRect(r.x + 8, r.y + 8, r.w - 16, t.ph - 8, 10); ctx.fill(); ctx.globalAlpha = 1; }
    const npx = fitLine(ctx, it.name, face, r.w - 24, 56, 16); ctx.fillStyle = '#111'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.fillText(it.name, r.x + r.w / 2, r.y + t.ph + 8 + (78 - 16) / 2 + npx * 0.36);
    if (it.tag) {
      const rad = Math.max(46, r.w * 0.17), cx = r.x + r.w - rad * 0.55, cy = r.y + rad * 0.55;
      ctx.fillStyle = band; ctx.beginPath(); ctx.arc(cx, cy, rad, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 5; ctx.stroke();
      const parts = splitTag(it.tag), lpx = Math.min(rad * 0.7, rad * 1.5 / Math.max(...parts.map((q) => q.length)));
      ctx.fillStyle = textOn(band); ctx.font = fontStr(face, lpx); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      parts.forEach((q, i) => ctx.fillText(q, cx, cy + (i - (parts.length - 1) / 2) * lpx * 1.1));
    }
  });
  ctx.fillStyle = band; ctx.fillRect(0, PH - FOOT_H, PW, FOOT_H);
  ctx.fillStyle = textOn(band); ctx.textBaseline = 'alphabetic';
  const left = c.note || '', right = shop || '';
  if (left) { fitLine(ctx, left, face, PW * 0.62, 32, 14); ctx.textAlign = 'left'; ctx.fillText(left, 28, PH - FOOT_H / 2 + 11); }
  if (right) { fitLine(ctx, right, face, PW * 0.3, 34, 14); ctx.textAlign = 'right'; ctx.fillText(right, PW - 28, PH - FOOT_H / 2 + 11); }
  ctx.restore();
  return canvas;
}
