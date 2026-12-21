// 自分の写真：買った人が、自分の端末の写真を選んで、カードやポスターに載せる。
// ※ファイルの入力は、この部品とバックアップ（backup.js）だけ。選んだ写真は縮めて、この端末の中（localStorage）にだけ置く。どこにも送らない。
import { clampPos, normFit, POS_STEP, drawFitted } from './imgfit.js';

export const PHOTO_KEY = 'pml:photos';
export const MAX_PHOTOS = 40, MAX_SIDE = 800, JPEG_Q = 0.8;
let photos = {};              // id → dataURL（JPEG）
const imgs = new Map();       // id → Image（描くために読んだもの）
export const photoCount = () => Object.keys(photos).length;
export const allPhotos = () => ({ ...photos });
const DATA_RE = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/;
export const validDataUrl = (s) => typeof s === 'string' && s.length < 3_000_000 && DATA_RE.test(s);

export function loadPhotos() {
  try { const o = JSON.parse(localStorage.getItem(PHOTO_KEY) || '{}'); photos = {}; Object.keys(o || {}).slice(0, MAX_PHOTOS).forEach((k) => { if (validDataUrl(o[k])) photos[k] = o[k]; }); }
  catch (e) { photos = {}; }
  imgs.clear();
}
export function savePhotos() { try { localStorage.setItem(PHOTO_KEY, JSON.stringify(photos)); return true; } catch (e) { return false; } }
export const hasPhoto = (id) => !!photos[id];
export const photoUrl = (id) => photos[id] || '';
export function setPhotos(map) { photos = {}; imgs.clear(); Object.keys(map || {}).slice(0, MAX_PHOTOS).forEach((k) => { if (validDataUrl(map[k])) photos[k] = map[k]; }); return savePhotos(); }
// 使っていない写真を捨てる（保存の容量を空けるため）。使っている id の一覧を渡す
export function keepOnly(ids) { const keep = new Set(ids); let n = 0; Object.keys(photos).forEach((k) => { if (!keep.has(k)) { delete photos[k]; imgs.delete(k); n++; } }); if (n) savePhotos(); return n; }
export function clearPhotos() { photos = {}; imgs.clear(); try { localStorage.removeItem(PHOTO_KEY); } catch (e) { /* 消せなくても先へ */ } }
// 描くための Image（保存している写真だけ）
export function imageOf(id) {
  if (!photos[id]) return Promise.resolve(null);
  if (!imgs.has(id)) imgs.set(id, new Promise((res) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = photos[id]; }));
  return imgs.get(id);
}
export async function imagesOf(ids) { const m = new Map(); await Promise.all([...new Set(ids)].map(async (id) => { m.set(id, await imageOf(id)); })); return m; }

const newPid = () => 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
// 端末の写真を 1 枚選んで、縮めて保存する。{ id } か、選ばなかったとき null か、{ error }
export function pickPhoto() {
  return new Promise((resolve) => {
    if (photoCount() >= MAX_PHOTOS) { resolve({ error: '写真は ' + MAX_PHOTOS + ' 枚まで置けます。使っていない写真を外してください。' }); return; }
    const inp = document.createElement('input');
    inp.type = 'file'; inp.accept = 'image/*'; inp.hidden = true; document.body.appendChild(inp);
    let done = false;
    const fin = (v) => { if (done) return; done = true; inp.remove(); resolve(v); };
    inp.addEventListener('change', () => {
      const f = inp.files && inp.files[0]; if (!f) { fin(null); return; }
      const url = URL.createObjectURL(f), im = new Image();
      im.onload = () => {
        try {
          const k = Math.min(1, MAX_SIDE / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas');
          c.width = Math.max(1, Math.round(im.naturalWidth * k)); c.height = Math.max(1, Math.round(im.naturalHeight * k));
          const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height);
          const data = c.toDataURL('image/jpeg', JPEG_Q), id = newPid(); photos[id] = data;
          if (!savePhotos()) { delete photos[id]; fin({ error: 'この端末に保存できませんでした（空き容量が足りません）。使っていない写真を外してください。' }); return; }
          fin({ id });
        } catch (e) { fin({ error: 'この写真は読めませんでした。' }); } finally { URL.revokeObjectURL(url); }
      };
      im.onerror = () => { URL.revokeObjectURL(url); fin({ error: 'この写真は読めませんでした。' }); };
      im.src = url;
    });
    inp.addEventListener('cancel', () => fin(null));
    inp.click();
  });
}

// 写真の設定（選ぶ・はずす・位置・全体／いっぱい）の部品。val は { id, fit, px, py } か null。変わるたびに onChange(新しい値か null)
export function photoField(h, val, onChange, label = '自分の写真') {
  let v = val ? { ...val } : null;
  const root = h('div', { class: 'photofield' });
  const msg = h('div', { class: 'status', role: 'status', 'aria-live': 'polite' });
  const draw = () => {
    const kids = [h('div', { class: 'small' }, label + '（この端末の中だけに置きます）')];
    if (v && photoUrl(v.id)) {
      const cv = h('canvas', { class: 'photoprev', width: '240', height: '120', 'aria-label': '写真の見え方（カードに載る形）' });
      const c = cv.getContext('2d'); imageOf(v.id).then((im) => { c.clearRect(0, 0, 240, 120); drawFitted(c, im, 0, 0, 240, 120, v, 6); c.strokeStyle = '#bbb'; c.strokeRect(0.5, 0.5, 239, 119); });
      const step = (k, d) => () => { v[k] = clampPos(v[k] + d); onChange({ ...v }); draw(); };
      const mv = (t, k, d, lab) => h('button', { type: 'button', class: 'btn sm', 'aria-label': lab, text: t, onclick: step(k, d) });
      kids.push(cv,
        h('div', { class: 'navrow' }, h('button', { type: 'button', class: 'btn sm', 'aria-pressed': v.fit === 'cover' ? 'true' : 'false', text: '枠いっぱい', onclick: () => { v.fit = 'cover'; onChange({ ...v }); draw(); } }),
          h('button', { type: 'button', class: 'btn sm', 'aria-pressed': v.fit === 'contain' ? 'true' : 'false', text: '全体を入れる', onclick: () => { v.fit = 'contain'; onChange({ ...v }); draw(); } })),
        h('div', { class: 'moverow' }, h('span', { class: 'small', text: '見せる所' }), mv('←', 'px', -POS_STEP, '左へ'), mv('→', 'px', POS_STEP, '右へ'), mv('↑', 'py', -POS_STEP, '上へ'), mv('↓', 'py', POS_STEP, '下へ')),
        h('div', { class: 'navrow' }, h('button', { type: 'button', class: 'btn sm', text: '写真を選びなおす', onclick: pick }), h('button', { type: 'button', class: 'btn sm', text: '写真をはずす', onclick: () => { v = null; onChange(null); draw(); } })));
    } else kids.push(h('button', { type: 'button', class: 'btn', text: '写真を選ぶ', onclick: pick }));
    kids.push(msg);
    root.replaceChildren(...kids);
  };
  async function pick() {
    msg.className = 'status'; msg.textContent = '';
    const r = await pickPhoto();
    if (!r) return;
    if (r.error) { msg.className = 'status err'; msg.textContent = r.error; return; }
    v = { id: r.id, fit: normFit(v && v.fit), px: v ? v.px : 50, py: v ? v.py : 50 }; onChange({ ...v }); draw();
  }
  draw();
  return root;
}
