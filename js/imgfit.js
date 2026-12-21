// 画像を、枠（w×h）にはめる計算と描画。fit：'cover'＝枠いっぱい（はみ出す所は切る）／'contain'＝全体を入れる。
// px・py（0〜100）は、はみ出す方向の位置（50＝中心）。画面や保存に関わらない。
export const POS_MIN = 0, POS_MAX = 100, POS_STEP = 10;
export const clampPos = (v) => Math.min(POS_MAX, Math.max(POS_MIN, Math.round(Number(v)) || 0));
export const normFit = (f) => (f === 'contain' ? 'contain' : 'cover');
// 画像 iw×ih を枠 w×h にはめたときの、描く位置と大きさ（枠の左上が 0,0）
export function fitRect(iw, ih, w, h, fit = 'cover', px = 50, py = 50) {
  if (!(iw > 0) || !(ih > 0) || !(w > 0) || !(h > 0)) return { x: 0, y: 0, w: 0, h: 0 };
  const s = normFit(fit) === 'contain' ? Math.min(w / iw, h / ih) : Math.max(w / iw, h / ih);
  const dw = iw * s, dh = ih * s;
  return { x: (w - dw) * clampPos(px) / 100, y: (h - dh) * clampPos(py) / 100, w: dw, h: dh };
}
// 写真の設定をそろえる（無ければ null）
export function normPhoto(p) {
  if (!p || typeof p !== 'object') return null;
  const id = String(p.id == null ? '' : p.id).replace(/[^\w-]/g, '').slice(0, 40);
  if (!id) return null;
  return { id, fit: normFit(p.fit), px: p.px == null ? 50 : clampPos(p.px), py: p.py == null ? 50 : clampPos(p.py) };
}
// 枠 (x,y,w,h) に、角を丸くして描く
export function drawFitted(ctx, img, x, y, w, h, p, radius = 0) {
  ctx.save();
  ctx.beginPath(); if (radius && ctx.roundRect) ctx.roundRect(x, y, w, h, radius); else ctx.rect(x, y, w, h); ctx.clip();
  ctx.fillStyle = '#fff'; ctx.fillRect(x, y, w, h);
  if (img) { const r = fitRect(img.naturalWidth || img.width, img.naturalHeight || img.height, w, h, p && p.fit, p && p.px, p && p.py); ctx.drawImage(img, x + r.x, y + r.y, r.w, r.h); }
  ctx.restore();
}
