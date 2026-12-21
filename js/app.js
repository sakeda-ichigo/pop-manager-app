import { ACCESS_HASH } from './access-config.js';
import { codeMatches, isUnlocked, remember } from './access.js';
import { buildPdf, A4_PT } from './pdf.js';
const A3_PT = [841.89, 1190.55];
import { normCard, newId, gridOf, cardMm, layoutPages, sheetsFor, renderPage, CARD_COLORS, colorOf, orientOf,
  MAX_COLS, MAX_ROWS, LAND_MAX, MAX_CARDS, MAX_COPIES, MAX_SHEETS as CARD_MAX_SHEETS, NAME_MAX, NOTE_MAX } from './card-print.js';
import { tokenize, layoutDeka, renderDekaPage, fontGlyph, pageMm, countChars, sheetCount, tiledSize, tileGrid, DEKA_FONTS, MAX_CHARS, MAX_SHEETS as DEKA_MAX_SHEETS, MAX_SHEETS_A3 } from './deka.js';
import { FACES, FACE_KEYS, pickFace, ensureFace } from './fonts.js';
import { loadPhotos, photoField, imagesOf, keepOnly, allPhotos, setPhotos, clearPhotos, photoCount, hasPhoto, MAX_PHOTOS } from './photo.js';
import { buildBackup, parseBackup, backupName, pickBackupText } from './backup.js';
import { MAX_EXPIRY, NEAR_CHOICES, NEAR_DEFAULT, normExpiry, newEid, ymdOf, statusOf, labelOf, sortExpiry, summary } from './expiry.js';
import { cleanFlyer, drawFlyer, flyerEmpty, FLY_PAPERS, FLY_BIG_MAX, FLY_COND_LEN, FLY_LINE_LEN, BOX_LEN } from './flyer.js';
import { cleanTz, tzEmpty, renderSheet, TZ_THEMES, TZ_SHEETS, TZ_HEAD, TZ_HEAD_LEN, TZ_APPEAL, TZ_APPEAL_LEN, TZ_PERIOD_LEN, TZ_NOTE_LEN } from './tenzuri.js';
import { cleanPoster, normItem, newItemId, autoLayout, drawPoster, hitItem, posToCenter, posterEmpty, BANDS, BGS, BAND_LABEL, BG_LABEL, SIZES, MAX_ITEMS, NAME_MAX as PNAME_MAX, TAG_MAX, TITLE_MAX, SUB_MAX, NOTE_MAX as PNOTE_MAX, PW, PH } from './poster.js';

/* ---------- 部品 ---------- */
const $ = (s, r) => (r || document).querySelector(s);
function h(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  if (attrs) Object.keys(attrs).forEach((k) => {
    const v = attrs[k]; if (v == null || v === false) return;
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? '' : v);
  });
  kids.forEach((k0) => [].concat(k0).forEach((c) => {
    if (c == null || c === false) return;
    e.append(c && c.nodeType ? c : document.createTextNode(String(c)));
  }));
  return e;
}
let toastTimer = null;
function toast(msg) {
  const el = $('#toast'); el.textContent = msg; el.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.hidden = true; }, 3600);
}
// 2 回押しの確認（confirm() は、アプリ内のブラウザでは出ないことがあるため使わない）
function twoStep(btn, again, run) {
  let armed = false, timer = null, label = '';
  btn.addEventListener('click', async () => {
    if (!armed) {
      label = btn.textContent; armed = true; btn.textContent = again; btn.classList.add('armed');
      timer = setTimeout(() => { armed = false; btn.textContent = label; btn.classList.remove('armed'); }, 4000); return;
    }
    clearTimeout(timer); armed = false; btn.disabled = true;
    try { await run(); } finally { btn.disabled = false; btn.textContent = label; btn.classList.remove('armed'); }
  });
  return btn;
}
function openSheet(title, sub, body) {
  $('#sheetTitle').textContent = title; $('#sheetSub').textContent = sub || '';
  $('#sheetBody').replaceChildren(body); $('#sheet').hidden = false; document.documentElement.classList.add('noscroll');
}
function closeSheet() { $('#sheet').hidden = true; document.documentElement.classList.remove('noscroll'); }
$('#sheet').addEventListener('click', (e) => { if (e.target.closest('[data-close]')) closeSheet(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#sheet').hidden) closeSheet(); });

/* ---------- この端末の保存（localStorage だけ。どこにも送らない） ---------- */
const KEY = 'pml:v1';
export const SAMPLE_CARDS = [
  { name: 'おにぎり 鮭', price: 140, note: '', color: 'white' },
  { name: 'お茶 500ml', price: 150, note: '冷たいです', color: 'blue' },
  { name: '食パン 6枚切り', price: 180, note: '', color: 'yellow' },
  { name: 'たまご 10個入り', price: 248, note: '本日のおすすめ', color: 'orange' },
];
const DEFAULTS = () => ({
  shop: 'マイ店舗', cards: [], copies: {},
  print: { orient: 'p', cols: 4, rows: 4, start: 1 },
  deka: { text: '', style: 'gothic', color: 'black', layout: 'one', cols: 2, rows: 2, orient: 'portrait', paper: 'A4' },
  expiry: { near: NEAR_DEFAULT, items: [] }, flyer: cleanFlyer({}), tz: cleanTz({}), poster: cleanPoster({}),
});
const pickIn = (v, list, d) => (list.includes(v) ? v : d);
function clean(raw) {
  const d = DEFAULTS(); if (!raw || typeof raw !== 'object') return d;
  const o = { ...d };
  o.shop = String(raw.shop == null ? d.shop : raw.shop).slice(0, 20) || d.shop;
  o.cards = (Array.isArray(raw.cards) ? raw.cards : []).slice(0, MAX_CARDS).map((c) => { const n = normCard(c || {}); return n.error ? null : { id: String((c && c.id) || newId()), ...n }; }).filter(Boolean);
  o.copies = {}; if (raw.copies && typeof raw.copies === 'object') o.cards.forEach((c) => { const n = Math.floor(Number(raw.copies[c.id])); if (n > 0) o.copies[c.id] = Math.min(n, MAX_COPIES); });
  const p = raw.print || {}, ori = orientOf(p.orient), g = gridOf(p.cols, p.rows, ori);
  o.print = { orient: ori, cols: g.cols, rows: g.rows, start: Math.min(Math.max(Math.floor(Number(p.start)) || 1, 1), g.per) };
  const k = raw.deka || {};
  o.deka = { text: String(k.text || '').slice(0, 200), style: pickIn(k.style, ['gothic', 'mincho'], 'gothic'), color: pickIn(k.color, ['black', 'red', 'blue'], 'black'),
    layout: pickIn(k.layout, ['one', 'line', 'tileChar', 'tileAll'], 'one'), cols: tileGrid(k.cols, k.rows).cols, rows: tileGrid(k.cols, k.rows).rows, orient: pickIn(k.orient, ['portrait', 'landscape'], 'portrait'), paper: pickIn(k.paper, ['A4', 'A3'], 'A4') };
  o.deka.style = pickFace(k.style);
  const ex = raw.expiry || {}; o.expiry = { near: NEAR_CHOICES.includes(Number(ex.near)) ? Number(ex.near) : NEAR_DEFAULT, items: [] };
  (Array.isArray(ex.items) ? ex.items : []).slice(0, MAX_EXPIRY).forEach((it) => { const n = normExpiry(it || {}); if (!n.error) o.expiry.items.push({ id: String((it && it.id) || newEid()).replace(/[^\w-]/g, '').slice(0, 30), ...n }); });
  o.flyer = cleanFlyer(raw.flyer); o.tz = cleanTz(raw.tz); o.poster = cleanPoster(raw.poster);
  return o;
}
let state = DEFAULTS();
function load() { try { state = clean(JSON.parse(localStorage.getItem(KEY) || 'null')); } catch (e) { state = DEFAULTS(); } loadPhotos(); gcPhotos(); }
// 使っていない写真を捨てる（カードとポスターが使っている写真だけ残す）
function photoRefs() { return [...state.cards.map((c) => c.photo && c.photo.id), ...state.poster.items.map((i) => i.photo && i.photo.id)].filter(Boolean); }
function gcPhotos() { keepOnly(photoRefs()); }
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); return true; }
  catch (e) { toast('この端末に保存できませんでした（プライベートモードや、保存の許可が切れています）'); return false; }
}

/* ---------- 画面の切り替え ---------- */
const SCREENS = ['home', 'card', 'deka', 'poster', 'flyer', 'tz', 'exp', 'set'];
let screen = 'home';
function go(id, push) {
  if (!SCREENS.includes(id)) id = 'home';
  screen = id;
  SCREENS.forEach((x) => { $('#' + x).hidden = (x !== id); });
  $('#homeLink').hidden = (id === 'home');
  if (push !== false) { const hash = id === 'home' ? '' : '#' + id; if (location.hash !== hash) history.pushState(null, '', hash || location.pathname + location.search); }
  window.scrollTo(0, 0);
  render();
}
window.addEventListener('popstate', () => { if (!$('#app').hidden) go(location.hash.slice(1) || 'home', false); });
$('#homeLink').addEventListener('click', () => go('home'));
$('#goCard').addEventListener('click', () => go('card'));
$('#goDeka').addEventListener('click', () => go('deka'));
$('#goSet').addEventListener('click', () => go('set'));
[['#goPoster', 'poster'], ['#goFlyer', 'flyer'], ['#goTz', 'tz'], ['#goExp', 'exp']].forEach(([b, id]) => $(b).addEventListener('click', () => go(id)));
function render() {
  $('#shopName').textContent = state.shop;
  if (screen === 'home') renderHome();
  else if (screen === 'card') renderCard();
  else if (screen === 'deka') renderDeka();
  else if (screen === 'poster') renderPoster();
  else if (screen === 'flyer') renderFlyer();
  else if (screen === 'tz') renderTz();
  else if (screen === 'exp') renderExp();
  else if (screen === 'set') { $('#shopIn').value = state.shop; renderBackupBox(); }
}
function renderHome() {
  const n = state.cards.length;
  $('#cardSub').textContent = n ? 'カード ' + n + ' 件' : '';
  const pn = state.poster.items.length; $('#posterSub').textContent = pn ? 'おすすめ ' + pn + ' 件' : '';
  const sm = summary(state.expiry.items, todayStr(), state.expiry.near), bad = sm.over + sm.near;
  $('#expSub').textContent = state.expiry.items.length ? (bad ? '期限切れ ' + sm.over + '・近い ' + sm.near : 'すべて余裕あり') : '';
  $('#expSub').classList.toggle('warnsub', bad > 0);
}
const todayStr = () => ymdOf(new Date());
$('#howOpen').addEventListener('click', () => {
  openSheet('使い方', '', h('div', { class: 'stack' },
    h('ol', { class: 'guide' },
      h('li', { text: '「プライスカード」で、商品名と価格を入れてカードを作ります。' }),
      h('li', { text: '印刷したいカードの枚数を決め、向きと並べ方を選んで「PDF を作る」を押します。' }),
      h('li', { text: '「印刷する」でそのまま印刷するか、「共有・保存する」で PDF を保存します。' }),
      h('li', { text: '大きな文字の紙は「でか文字メーカー」、1 枚のポスターは「今週のポスター」、黒と白のチラシは「白黒チラシ」、縦長のバナーは「天吊りPOP」で作れます。' }),
      h('li', { text: '貼ったものの期限は「期限リスト」に入れておくと、近いもの・過ぎたものが分かります。' }),
      h('li', { text: '大事なデータは、設定の「バックアップ」でファイルに書き出しておけます。' })),
    h('p', { class: 'small muted', text: '入れたものは、この端末の中だけに保存されます。ほかの端末には送られません。' })));
});

/* ---------- プライスカード ---------- */
const orient = () => state.print.orient;
function fillSelect(sel, from, to, value) {
  sel.replaceChildren(...Array.from({ length: to - from + 1 }, (_, i) => h('option', { value: String(from + i), text: String(from + i) })));
  sel.value = String(value);
}
function syncGridSelects() {
  const l = orient() === 'l', g = gridOf(state.print.cols, state.print.rows, orient());
  $('#cOrient').value = orient();
  fillSelect($('#cCols'), 1, l ? LAND_MAX.cols : MAX_COLS, g.cols);
  fillSelect($('#cRows'), 1, l ? LAND_MAX.rows : MAX_ROWS, g.rows);
  fillSelect($('#cStart'), 1, g.per, Math.min(state.print.start, g.per));
}
function picks() { return state.cards.map((card) => ({ card, copies: state.copies[card.id] || 0 })).filter((p) => p.copies > 0); }
function totalCopies() { return picks().reduce((a, p) => a + p.copies, 0); }
function cardRow(c) {
  const n = state.copies[c.id] || 0;
  const setN = (v) => { const x = Math.min(MAX_COPIES, Math.max(0, v)); if (x) state.copies[c.id] = x; else delete state.copies[c.id]; save(); invalidateCard(); $('#cn-' + c.id).textContent = String(x); updateCardSum(); };
  return h('li', { class: 'cardrow' },
    h('div', null,
      h('div', { class: 'nm' }, h('span', { class: 'sw', style: 'background:' + colorOf(c.color) }), c.name),
      h('div', { class: 'small muted' }, [c.note ? 'ひとこと：' + c.note : '', c.photo ? (c.note ? '　' : '') + '写真あり' : ''].join(''))),
    h('div', { class: 'pr', text: '¥' + c.price.toLocaleString('ja-JP') + '（税込）' }),
    h('div', { class: 'acts' },
      h('span', { class: 'stepper', role: 'group', 'aria-label': c.name + 'の枚数' },
        h('button', { type: 'button', class: 'btn sm', 'aria-label': '減らす', text: '−', onclick: () => setN((state.copies[c.id] || 0) - 1) }),
        h('span', { class: 'n', id: 'cn-' + c.id, text: String(n) }),
        h('button', { type: 'button', class: 'btn sm', 'aria-label': '増やす', text: '＋', onclick: () => setN((state.copies[c.id] || 0) + 1) }),
        h('span', { class: 'small muted', text: '枚' })),
      h('button', { type: 'button', class: 'btn sm', text: '直す', onclick: () => openCardForm(c) })));
}
function renderCard() {
  syncGridSelects();
  const list = $('#cardList'); list.replaceChildren(...state.cards.map(cardRow));
  $('#cardEmpty').hidden = state.cards.length > 0;
  updateCardSum();
}
function updateCardSum() {
  const g = gridOf(state.print.cols, state.print.rows, orient()), n = totalCopies(), sheets = sheetsFor(n, g.per, state.print.start);
  const [w, hh] = cardMm(g.cols, g.rows, orient());
  $('#cHint').textContent = 'カード 1 枚の大きさ：約 ' + Math.round(w) + '×' + Math.round(hh) + 'mm（A4 の まわりは 5mm あけます。プリンタによっては、ふちが少し切れることがあります）';
  const over = sheets > CARD_MAX_SHEETS;
  $('#cSum').textContent = n ? '合計 ' + n + ' 枚 ＝ A4 ' + sheets + ' 枚' + (over ? '（1 回に作れるのは ' + CARD_MAX_SHEETS + ' 枚までです）' : '') : '印刷する枚数を決めてください（カードの「＋」）。';
  $('#cMake').disabled = !n || over;
}
function openCardForm(c) {
  const v = { name: c ? c.name : '', price: c ? String(c.price) : '', note: c ? c.note : '', color: c ? c.color : 'white', photo: c && c.photo ? { ...c.photo } : null };
  const msg = h('div', { class: 'status', role: 'status', 'aria-live': 'polite' });
  const nameIn = h('input', { type: 'text', maxlength: String(NAME_MAX), autocomplete: 'off', value: v.name });
  const priceIn = h('input', { type: 'text', inputmode: 'numeric', autocomplete: 'off', value: v.price, 'aria-label': '税込の価格（円）' });
  const noteIn = h('input', { type: 'text', maxlength: String(NOTE_MAX), autocomplete: 'off', value: v.note });
  const sw = h('div', { class: 'swatches', role: 'group', 'aria-label': '台紙の色' });
  const drawSw = () => sw.replaceChildren(...Object.keys(CARD_COLORS).map((k) => h('button', { type: 'button', style: 'background:' + CARD_COLORS[k], 'aria-label': k, 'aria-pressed': v.color === k ? 'true' : 'false', onclick: () => { v.color = k; drawSw(); } })));
  drawSw();
  const form = h('form', { class: 'form', autocomplete: 'off', onsubmit: (e) => {
    e.preventDefault();
    const r = normCard({ name: nameIn.value, price: priceIn.value, note: noteIn.value, color: v.color, photo: v.photo });
    if (r.error) { msg.className = 'status err'; msg.textContent = r.error === 'name' ? '商品名を入れてください。' : '価格は、0〜99999 の数字で入れてください。'; return; }
    if (c) { delete c.photo; Object.assign(c, r); }
    else { if (state.cards.length >= MAX_CARDS) { msg.className = 'status err'; msg.textContent = 'カードは ' + MAX_CARDS + ' 件までです。'; return; } state.cards.push({ id: newId(), ...r }); }
    if (!save()) return;
    gcPhotos(); invalidateCard(); closeSheet(); renderCard(); toast('保存しました');
  } },
    h('label', null, h('span', { text: '商品名' }), nameIn),
    h('label', null, h('span', { text: '価格（税込・円）' }), priceIn),
    h('label', null, h('span', { text: 'ひとこと（なくてもよい）' }), noteIn),
    h('div', null, h('div', { class: 'small', text: '台紙の色' }), sw),
    photoField(h, v.photo, (p) => { v.photo = p; }, '商品の写真（なくてもよい）'),
    msg,
    h('button', { type: 'submit', class: 'btn primary block', text: '保存する' }));
  if (c) {
    const del = h('button', { type: 'button', class: 'btn block', text: 'このカードを消す' });
    twoStep(del, 'もう一度押すと消えます', async () => {
      state.cards = state.cards.filter((x) => x.id !== c.id); delete state.copies[c.id]; save(); gcPhotos(); invalidateCard(); closeSheet(); renderCard(); toast('消しました');
    });
    form.append(del);
  }
  openSheet(c ? 'カードを直す' : 'カードを足す', '', form);
  nameIn.focus();
}
$('#cardAdd').addEventListener('click', () => openCardForm(null));
$('#cardSample').addEventListener('click', () => {
  SAMPLE_CARDS.forEach((c) => { if (state.cards.length < MAX_CARDS) state.cards.push({ id: newId(), ...c }); });
  save(); renderCard();
});
$('#cOrient').addEventListener('change', () => {
  state.print.orient = orientOf($('#cOrient').value);
  const g = gridOf(0, 0, state.print.orient); state.print.cols = g.cols; state.print.rows = g.rows; state.print.start = 1;
  save(); invalidateCard(); syncGridSelects(); updateCardSum();
});
['#cCols', '#cRows', '#cStart'].forEach((sel) => $(sel).addEventListener('change', () => {
  const g = gridOf($('#cCols').value, $('#cRows').value, orient());
  state.print.cols = g.cols; state.print.rows = g.rows; state.print.start = Math.min(Number($('#cStart').value) || 1, g.per);
  save(); invalidateCard(); syncGridSelects(); updateCardSum();
}));

/* ---------- 出力（PDF・印刷）：どちらも、同じ JPEG のページから ---------- */
const DPI = 200;
const toBlob = (canvas, type, q) => new Promise((res) => canvas.toBlob(res, type, q));
const nextTick = () => new Promise((r) => setTimeout(r, 20));
// jobs: [{ draw(canvas, dpi), land }] → { pdf: Blob, urls: [string], lands: [bool] }
async function makeOutput(jobs, onProgress) {
  const canvas = document.createElement('canvas'), pages = [], urls = [], lands = [];
  for (let i = 0; i < jobs.length; i++) {
    onProgress(i + 1, jobs.length); await nextTick();
    jobs[i].draw(canvas, jobs[i].paper === 'A3' ? 150 : DPI);
    const blob = await toBlob(canvas, 'image/jpeg', 0.92);
    if (!blob) throw new Error('jpeg');
    const base = jobs[i].paper === 'A3' ? A3_PT : A4_PT;
    pages.push({ jpeg: new Uint8Array(await blob.arrayBuffer()), width: canvas.width, height: canvas.height, size: jobs[i].land ? [base[1], base[0]] : base });
    urls.push(URL.createObjectURL(blob)); lands.push((jobs[i].paper === 'A3' ? 'a3' : '') + (jobs[i].land ? ' land' : ''));
  }
  return { pdf: new Blob([buildPdf(pages)], { type: 'application/pdf' }), urls, lands };
}
const freeOut = (o) => { if (o) o.urls.forEach((u) => URL.revokeObjectURL(u)); };
async function deliver(blob, name) {
  const file = new File([blob], name, { type: blob.type });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return; } catch (e) { if (e && e.name === 'AbortError') return; }
  }
  const url = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
const ymd = () => { const d = new Date(); return d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0'); };
function printOut(out) {
  const area = $('#printArea');
  area.replaceChildren(...out.urls.map((u, i) => h('img', { src: u, alt: '', class: out.lands[i] })));
  const imgs = [...area.querySelectorAll('img')];
  Promise.all(imgs.map((im) => (im.decode ? im.decode().catch(() => {}) : Promise.resolve()))).then(() => window.print());
}

let cardOut = null;
function invalidateCard() { freeOut(cardOut); cardOut = null; $('#cResult').hidden = true; $('#cPreview').replaceChildren(); }
$('#cMake').addEventListener('click', async () => {
  const g = gridOf(state.print.cols, state.print.rows, orient());
  const pages = layoutPages(picks(), g.cols, g.rows, state.print.start, orient());
  if (!pages.length) return;
  const btn = $('#cMake'), msg = $('#cMsg'); btn.disabled = true; msg.className = 'status'; invalidateCard();
  try {
    const imgs = await imagesOf(picks().map((p) => p.card.photo && p.card.photo.id).filter(Boolean)), imgOf = (id) => imgs.get(id) || null;
    cardOut = await makeOutput(pages.map((slots) => ({ draw: (cv, dpi) => renderPage(cv, slots, g.cols, g.rows, dpi, orient(), imgOf) })), (i, n) => { msg.textContent = i + ' / ' + n + ' 枚めを作っています…'; });
    const MAXV = 12;
    $('#cPreview').replaceChildren(...cardOut.urls.slice(0, MAXV).map((u, i) => h('img', { src: u, alt: (i + 1) + '枚めの見本' })), ...(pages.length > MAXV ? [h('span', { class: 'more', text: '…ほか ' + (pages.length - MAXV) + ' 枚' })] : []));
    $('#cResult').hidden = false; msg.textContent = 'A4 ' + pages.length + ' 枚ぶんを作りました。';
  } catch (e) { msg.className = 'status err'; msg.textContent = '作れませんでした。もう一度お試しください。'; } finally { updateCardSum(); }
});
$('#cShare').addEventListener('click', () => cardOut && deliver(cardOut.pdf, 'price-card-' + ymd() + '.pdf'));
$('#cOpen').addEventListener('click', () => { if (cardOut) window.open(URL.createObjectURL(cardOut.pdf), '_blank'); });
$('#cPrint').addEventListener('click', () => cardOut && printOut(cardOut));

/* ---------- でか文字メーカー ---------- */
let dekaOut = null, dekaTimer = 0;
const dekaGlyphs = new Map();
const glyphOf = (style) => (tk) => {
  const key = style + '|' + tk.text;
  if (!dekaGlyphs.has(key)) dekaGlyphs.set(key, fontGlyph(tk.text, DEKA_FONTS[style]));
  return dekaGlyphs.get(key);
};
const dekaOpt = () => ({ style: $('#dekaStyle').value, color: $('#dekaColor').value, layout: $('#dekaLayout').value, paper: $('#dekaPaper').value, landscape: $('#dekaOrient').value === 'landscape', grid: tileGrid($('#dekaCols').value, $('#dekaRows').value) });
const dekaTiled = (o) => o.layout === 'tileChar' || o.layout === 'tileAll';
const dekaPartLabel = (r, c) => r + '段目・' + c + '列目';
function dekaPages(o) { const [w, hh] = pageMm(o.paper, o.landscape); return layoutDeka(tokenize($('#dekaText').value), o.layout, w, hh, 8, o.grid); }
function dekaSave() {
  const o = dekaOpt();
  state.deka = { text: $('#dekaText').value.slice(0, 200), style: o.style, color: o.color, layout: o.layout, cols: o.grid.cols, rows: o.grid.rows, orient: $('#dekaOrient').value, paper: $('#dekaPaper').value };
  save();
}
function renderDeka() {
  const k = state.deka;
  if (!$('#dekaStyle').options.length) $('#dekaStyle').replaceChildren(...FACE_KEYS.map((f) => h('option', { value: f, text: FACES[f].label })));
  $('#dekaText').value = k.text; $('#dekaStyle').value = k.style; $('#dekaColor').value = k.color; $('#dekaLayout').value = k.layout;
  $('#dekaCols').value = String(k.cols); $('#dekaRows').value = String(k.rows); $('#dekaOrient').value = k.orient; $('#dekaPaper').value = k.paper;
  refreshDeka(true);
}
function refreshDeka(now) {
  const o = dekaOpt(), tiled = dekaTiled(o);
  $('#dekaHugeHint').hidden = !tiled; $('#dekaTileBox').hidden = !tiled;
  if (tiled) { const [w, hh] = pageMm(o.paper, o.landscape), T = tiledSize(w, hh, o.grid); $('#dekaTileSize').textContent = '全部で ' + (o.grid.cols * o.grid.rows) + ' 枚。貼り合わせると、およそ 横 ' + Math.round(T.w / 10) + 'cm × 縦 ' + Math.round(T.h / 10) + 'cm になります。'; }
  else $('#dekaTileSize').textContent = '';
  clearTimeout(dekaTimer);
  if (now) updateDeka(); else dekaTimer = setTimeout(updateDeka, 250);
}
let dekaSeq = 0;
async function updateDeka() {
  const my = ++dekaSeq; await ensureFace($('#dekaStyle').value); if (my !== dekaSeq) return;
  const o = dekaOpt(), n = countChars($('#dekaText').value), sum = $('#dekaSum'), maxSheets = o.paper === 'A3' ? MAX_SHEETS_A3 : DEKA_MAX_SHEETS;
  if (dekaOut) { freeOut(dekaOut); dekaOut = null; $('#dekaResult').hidden = true; }
  const cv = $('#dekaPreview');
  $('#dekaMake').disabled = !n || n > MAX_CHARS;
  if (!n || n > MAX_CHARS) { sum.textContent = n ? '文字が多すぎます（' + MAX_CHARS + ' 字まで）。' : '文字を打ってください。'; cv.width = 0; cv.height = 0; return; }
  const pages = dekaPages(o), sheets = sheetCount(pages);
  sum.textContent = n + ' 字 ＝ ' + o.paper + ' ' + sheets + ' 枚' + (sheets > maxSheets ? '（1 回に作れるのは ' + maxSheets + ' 枚までです）' : '');
  $('#dekaMake').disabled = sheets > maxSheets;
  dekaPreviewDraw(cv, pages[0], o);
}
// 見本：何枚かに分けるときは、全部の紙を、すき間をあけて並べた形で見せる（貼り合わせたときの見え方）
function dekaPreviewDraw(cv, page, o) {
  const get = glyphOf(o.style);
  if (!page.tiles) { renderDekaPage(cv, page, { ...o, dpi: 30, part: 0, partLabel: dekaPartLabel }, get); return; }
  const g = page.tiles, dpi = Math.max(8, Math.min(30, Math.round(30 * 2 / Math.max(g.cols, g.rows)))), gap = 4, one = document.createElement('canvas'), tiles = [];
  for (let part = 0; part < g.cols * g.rows; part++) {
    renderDekaPage(one, page, { ...o, dpi, part, partLabel: dekaPartLabel }, get);
    const d = document.createElement('canvas'); d.width = one.width; d.height = one.height; d.getContext('2d').drawImage(one, 0, 0); tiles.push(d);
  }
  cv.width = g.cols * one.width + (g.cols - 1) * gap; cv.height = g.rows * one.height + (g.rows - 1) * gap;
  const x = cv.getContext('2d'); x.fillStyle = '#888'; x.fillRect(0, 0, cv.width, cv.height);
  tiles.forEach((c, part) => x.drawImage(c, (part % g.cols) * (one.width + gap), Math.floor(part / g.cols) * (one.height + gap)));
}
['#dekaCols', '#dekaRows'].forEach((sel) => $(sel).addEventListener('change', () => { dekaSave(); refreshDeka(); }));
['#dekaText', '#dekaStyle', '#dekaColor', '#dekaLayout', '#dekaOrient', '#dekaPaper'].forEach((sel) => $(sel).addEventListener(sel === '#dekaText' ? 'input' : 'change', () => { dekaSave(); refreshDeka(); }));
$('#dekaMake').addEventListener('click', async () => {
  const o = dekaOpt(), btn = $('#dekaMake'), msg = $('#dekaMsg');
  await ensureFace(o.style); const pages = dekaPages(o), get = glyphOf(o.style);
  const jobs = [];
  pages.forEach((page) => {
    const parts = page.tiles ? page.tiles.cols * page.tiles.rows : 1;
    for (let part = 0; part < parts; part++) jobs.push({ land: o.landscape, paper: o.paper, draw: (cv, dpi) => renderDekaPage(cv, page, { ...o, dpi, part, partLabel: dekaPartLabel }, get) });
  });
  if (!jobs.length) return;
  btn.disabled = true; msg.className = 'status';
  try {
    await ensureFace(o.style);
    freeOut(dekaOut); dekaOut = await makeOutput(jobs, (i, n) => { msg.textContent = i + ' / ' + n + ' 枚めを作っています…'; });
    $('#dekaResult').hidden = false; msg.textContent = o.paper + ' ' + jobs.length + ' 枚ぶんを作りました。';
  } catch (e) { msg.className = 'status err'; msg.textContent = '作れませんでした。もう一度お試しください。'; } finally { btn.disabled = false; }
});
$('#dekaShare').addEventListener('click', () => dekaOut && deliver(dekaOut.pdf, 'deka-moji-' + ymd() + '.pdf'));
$('#dekaOpen').addEventListener('click', () => { if (dekaOut) window.open(URL.createObjectURL(dekaOut.pdf), '_blank'); });
$('#dekaPrint').addEventListener('click', () => dekaOut && printOut(dekaOut));

/* ---------- 設定 ---------- */
$('#shopSave').addEventListener('click', () => {
  state.shop = $('#shopIn').value.replace(/\s+/g, ' ').trim().slice(0, 20) || 'マイ店舗';
  if (save()) { $('#setStatus').textContent = '保存しました。'; $('#shopName').textContent = state.shop; }
});
twoStep($('#dataClear'), 'もう一度押すと、全部消えます', async () => {
  try { localStorage.removeItem(KEY); } catch (e) { /* 消せなくても先へ */ }
  clearPhotos(); invalidateCard(); state = DEFAULTS(); render(); toast('この端末のデータを消しました');
});

/* ---------- 画面の共通部品（今週のポスター・白黒チラシ・天吊りPOP・期限リスト・バックアップ） ---------- */
function helpBtn(title, lines) {
  return h('button', { type: 'button', class: 'helpbtn', 'aria-label': title + 'の説明', text: '？', onclick: () => openSheet(title, '', h('div', { class: 'stack' }, lines.map((t) => h('p', { text: t })))) });
}
const lab = (t, el) => h('label', { class: 'fieldrow' }, h('span', { text: t }), el);
const optsOf = (o) => Object.keys(o).map((k) => [k, o[k]]);
function selectOf(opts, val, on) {
  const s = h('select', null, opts.map(([v, t]) => h('option', { value: String(v), text: t }))); s.value = String(val);
  s.addEventListener('change', () => on(s.value)); return s;
}
const textIn = (val, max, on, attrs) => { const i = h('input', { type: 'text', maxlength: String(max), autocomplete: 'off', value: val, ...(attrs || {}) }); i.addEventListener('input', () => on(i.value)); return i; };
const areaIn = (val, rows, max, on, ph) => { const a = h('textarea', { rows: String(rows), maxlength: String(max), placeholder: ph || '' }); a.value = val; a.addEventListener('input', () => on(a.value)); return a; };
// 出力（PDF・印刷）の部品：結果の見本・共有保存・開く・印刷
function outPanel(fileBase) {
  let out = null;
  const msg = h('div', { class: 'status', role: 'status', 'aria-live': 'polite' }), pv = h('div', { class: 'pvlist' });
  const acts = h('div', { class: 'navrow', hidden: true },
    h('button', { type: 'button', class: 'btn primary', text: '共有・保存する', onclick: () => out && deliver(out.pdf, fileBase + '-' + ymd() + '.pdf') }),
    h('button', { type: 'button', class: 'btn', text: '開く', onclick: () => { if (out) window.open(URL.createObjectURL(out.pdf), '_blank'); } }),
    h('button', { type: 'button', class: 'btn', text: '印刷する', onclick: () => out && printOut(out) }));
  const api = {
    el: h('div', null, msg, pv, acts),
    clear() { freeOut(out); out = null; pv.replaceChildren(); acts.hidden = true; msg.textContent = ''; },
    async run(jobs) {
      api.clear();
      try {
        out = await makeOutput(jobs, (i, n) => { msg.textContent = i + ' / ' + n + ' 枚めを作っています…'; });
        pv.replaceChildren(...out.urls.slice(0, 8).map((u, i) => h('img', { src: u, alt: (i + 1) + '枚めの見本' })), ...(jobs.length > 8 ? [h('span', { class: 'more', text: '…ほか ' + (jobs.length - 8) + ' 枚' })] : []));
        acts.hidden = false; msg.className = 'status'; msg.textContent = jobs.length + ' 枚ぶんを作りました。';
      } catch (e) { msg.className = 'status err'; msg.textContent = '作れませんでした。もう一度お試しください。'; }
    },
  };
  return api;
}
// プレビューの canvas を、少し待ってから描く（打つたびに描き直さない）
function lazyDraw(fn) { let t = 0; return () => { clearTimeout(t); t = setTimeout(fn, 150); }; }
const faceSel = (val, on) => selectOf(FACE_KEYS.map((k) => [k, FACES[k].label]), val, on);
const paperSel = (val, on) => selectOf([['A4', 'A4'], ['A3', 'A3']], val, on);
const swatchRow = (map, cur, label, on) => {
  const row = h('div', { class: 'swatches', role: 'group', 'aria-label': label });
  const draw = () => row.replaceChildren(...Object.keys(map).map((k) => h('button', { type: 'button', style: 'background:' + map[k], 'aria-label': label + '：' + k, 'aria-pressed': cur === k ? 'true' : 'false', onclick: () => { cur = k; on(k); draw(); } })));
  draw(); return row;
};

/* ---------- 白黒チラシ ---------- */
function renderFlyer() {
  const f = state.flyer, out = outPanel('white-black-flyer'), cv = h('canvas', { class: 'buy-preview', 'aria-label': 'チラシの見本' });
  const draw = lazyDraw(async () => { await ensureFace(state.flyer.face); drawFlyer(cv, state.flyer, 420, 594, state.shop); });
  const F = {}; const upd = () => {
    state.flyer = cleanFlyer({ cond: F.cond.value, big: F.big.value, notes: F.notes.value, boxes: [F.b1.value, F.b2.value], rules: F.rules.value, face: F.face.value, paper: F.paper.value });
    save(); out.clear(); draw(); make.disabled = flyerEmpty(state.flyer);
  };
  const on = () => upd();
  F.cond = textIn(f.cond, FLY_COND_LEN, on); F.big = areaIn(f.big.join('\n'), 3, 60, on, '例：\nスタンプ 2 倍'); F.notes = areaIn(f.notes.join('\n'), 3, 200, on, '{店名} と書くと、設定のお店の名前に置き換わります');
  F.b1 = textIn(f.boxes[0], BOX_LEN, on); F.b2 = textIn(f.boxes[1], BOX_LEN, on); F.rules = areaIn(f.rules.join('\n'), 4, 300, on); F.face = faceSel(f.face, on); F.paper = paperSel(f.paper, on);
  const make = h('button', { type: 'button', class: 'btn primary block', text: 'PDF を作る', onclick: async () => {
    make.disabled = true; await ensureFace(state.flyer.face);
    await out.run([{ paper: state.flyer.paper, draw: (c, dpi) => { const [wm, hm] = FLY_PAPERS[state.flyer.paper]; drawFlyer(c, state.flyer, Math.round(wm * dpi / 25.4), Math.round(hm * dpi / 25.4), state.shop); } }]); make.disabled = flyerEmpty(state.flyer);
  } });
  $('#flyer').replaceChildren(
    h('div', { class: 'lead' }, h('h2', { text: '白黒チラシ', style: 'display:inline' }), helpBtn('白黒チラシ', ['黒と白と灰色だけで作る、チラシです。白黒のコピーでもきれいに出ます。', '「大きな文字」は 1 行ずつ（3 行まで）。上の黒い帯に、白抜きで大きく入ります。', '「スタンプ欄の見出し」を入れると、見出しつきのスタンプ欄ができます（空なら出ません）。', '全部、手で入れた文字だけで作ります。写真やコード画像は入りません。'])),
    h('div', { class: 'setgrp' },
      lab('条件（上の 1 行）', F.cond), lab('大きな文字（1 行ずつ・3 行まで）', F.big), lab('注記', F.notes),
      h('div', { class: 'two' }, lab('スタンプ欄の見出し 1', F.b1), lab('スタンプ欄の見出し 2', F.b2)),
      lab('決まり（1 行ずつ・6 行まで）', F.rules),
      h('div', { class: 'two' }, lab('書体', F.face), lab('用紙', F.paper)),
      h('h3', { class: 'subh', text: '見本' }), cv, make, out.el));
  make.disabled = flyerEmpty(f); draw();
}

/* ---------- 天吊りPOP ---------- */
function renderTz() {
  const t = state.tz, out = outPanel('tenzuri-pop'), cv = h('canvas', { class: 'buy-preview', 'aria-label': '天吊りPOPの見本（1 枚目）' });
  const draw = lazyDraw(async () => { await ensureFace(state.tz.face); const c = renderSheet(document.createElement('canvas'), state.tz, 0, 30); cv.width = c.width; cv.height = c.height; cv.getContext('2d').drawImage(c, 0, 0); });
  const F = {}; const upd = () => {
    state.tz = cleanTz({ head: F.head.value, appeal: F.appeal.value, period: F.period.value, note: F.note.value, theme: F.theme.value, face: F.face.value, sheets: F.sheets.value, paper: F.paper.value });
    save(); out.clear(); draw(); make.disabled = tzEmpty(state.tz); info.textContent = infoText();
  };
  const infoText = () => '紙は ' + state.tz.paper + ' 縦を ' + state.tz.sheets + ' 枚。となりの紙と 10mm 重ねて貼り合わせます。';
  F.head = areaIn(t.head.join('\n'), 3, 80, upd, '例：\n春の大感謝祭'); F.appeal = areaIn(t.appeal.join('\n'), 2, 60, upd); F.period = textIn(t.period, TZ_PERIOD_LEN, upd); F.note = textIn(t.note, TZ_NOTE_LEN, upd);
  F.theme = selectOf(Object.keys(TZ_THEMES).map((k) => [k, TZ_THEMES[k].label]), t.theme, upd); F.face = faceSel(t.face, upd);
  F.sheets = selectOf(TZ_SHEETS.map((n) => [n, n + ' 枚']), t.sheets, upd); F.paper = paperSel(t.paper, upd);
  const info = h('p', { class: 'muted small', text: infoText() });
  const make = h('button', { type: 'button', class: 'btn primary block', text: 'PDF を作る', onclick: async () => {
    make.disabled = true; await ensureFace(state.tz.face); const n = state.tz.sheets, paper = state.tz.paper;
    await out.run(Array.from({ length: n }, (_, i) => ({ paper, draw: (c, dpi) => renderSheet(c, state.tz, i, dpi) }))); make.disabled = tzEmpty(state.tz);
  } });
  $('#tz').replaceChildren(
    h('div', { class: 'lead' }, h('h2', { text: '天吊りPOP', style: 'display:inline' }), helpBtn('天吊りPOP', ['天井から吊るす、縦長のバナーです。文字と色だけで作ります。', '「見出し」は 1 行ずつ（4 行まで）、大きく入ります。「ひとこと」は、その下の色の帯です。', '紙を何枚かに分けて印刷します。となりの紙と 10mm 重ねて、のりで貼り合わせてください。', '字は、地の色に合わせて、読みやすい黒か白になります。'])),
    h('div', { class: 'setgrp' },
      lab('見出し（1 行ずつ・4 行まで）', F.head), lab('ひとこと（1 行ずつ・3 行まで）', F.appeal), lab('期間', F.period), lab('注意書き', F.note),
      h('div', { class: 'two' }, lab('色', F.theme), lab('書体', F.face)), h('div', { class: 'two' }, lab('枚数', F.sheets), lab('用紙', F.paper)), info,
      h('h3', { class: 'subh', text: '見本（1 枚目）' }), cv, make, out.el));
  make.disabled = tzEmpty(t); draw();
}

/* ---------- 期限リスト ---------- */
function renderExp() {
  const ex = state.expiry, today = todayStr(), sm = summary(ex.items, today, ex.near);
  const list = h('ul', { class: 'list' }, sortExpiry(ex.items, today, ex.near).map((it) => {
    const st = statusOf(it, today, ex.near);
    return h('li', { class: 'cardrow exprow ' + st },
      h('div', null, h('div', { class: 'nm' }, it.what), h('div', { class: 'small muted' }, (it.place ? it.place + '　' : '') + '〜 ' + it.until.replace(/-/g, '/'))),
      h('span', { class: 'badge ' + st, text: labelOf(it, today, ex.near) }),
      h('div', { class: 'acts' },
        h('button', { type: 'button', class: 'btn sm', text: it.done ? 'もどす' : 'はがした', onclick: () => { it.done = !it.done; save(); renderExp(); } }),
        h('button', { type: 'button', class: 'btn sm', text: '直す', onclick: () => openExpForm(it) })));
  }));
  $('#exp').replaceChildren(
    h('div', { class: 'lead' }, h('h2', { text: '期限リスト', style: 'display:inline' }), helpBtn('期限リスト', ['何を・どこに・いつまで貼ったかを入れておくと、期限が近いもの・過ぎたものが上に出ます。', '「近い」の日数は、下で選べます。貼りかえたら「はがした」を押すと、下に下がります。', '入れた内容は、この端末の中だけに保存されます。'])),
    h('button', { type: 'button', class: 'btn primary block', id: 'expAdd', text: '貼ったものを足す', onclick: () => openExpForm(null) }),
    h('p', { class: 'status', id: 'expSum', text: ex.items.length ? '期限切れ ' + sm.over + ' 件・近い ' + sm.near + ' 件・余裕あり ' + sm.ok + ' 件・はがした ' + sm.done + ' 件' : '' }),
    ex.items.length ? list : h('div', { class: 'empty' }, h('p', { text: 'まだ何も入っていません。「貼ったものを足す」から入れてください。' })),
    h('div', { class: 'setgrp' }, lab('「近い」とする日数（期限の何日前から）', selectOf(NEAR_CHOICES.map((n) => [n, n + ' 日前から']), ex.near, (v) => { ex.near = Number(v); save(); renderExp(); }))));
}
function openExpForm(it) {
  const v = { what: it ? it.what : '', place: it ? it.place : '', until: it ? it.until : '' };
  const msg = h('div', { class: 'status', role: 'status', 'aria-live': 'polite' });
  const what = textIn(v.what, 40, (x) => { v.what = x; }), place = textIn(v.place, 30, (x) => { v.place = x; });
  const until = h('input', { type: 'date', value: v.until, min: '2000-01-01', max: '2100-12-31', 'aria-label': '期限の日' }); until.addEventListener('input', () => { v.until = until.value; });
  const form = h('form', { class: 'form', autocomplete: 'off', onsubmit: (e) => {
    e.preventDefault(); v.until = until.value;
    const r = normExpiry({ ...v, done: it ? it.done : false });
    if (r.error) { msg.className = 'status err'; msg.textContent = r.error === 'what' ? '何を貼ったかを入れてください。' : '期限の日を選んでください。'; return; }
    if (it) Object.assign(it, r);
    else { if (state.expiry.items.length >= MAX_EXPIRY) { msg.className = 'status err'; msg.textContent = MAX_EXPIRY + ' 件までです。'; return; } state.expiry.items.push({ id: newEid(), ...r }); }
    if (!save()) return; closeSheet(); renderExp(); toast('保存しました');
  } },
    lab('何を貼ったか', what), lab('どこに（なくてもよい）', place), lab('期限の日', until), msg,
    h('button', { type: 'submit', class: 'btn primary block', text: '保存する' }));
  if (it) { const del = h('button', { type: 'button', class: 'btn block', text: 'これを消す' }); twoStep(del, 'もう一度押すと消えます', async () => { state.expiry.items = state.expiry.items.filter((x) => x.id !== it.id); save(); closeSheet(); renderExp(); toast('消しました'); }); form.append(del); }
  openSheet(it ? '直す' : '貼ったものを足す', '', form); what.focus();
}

/* ---------- 今週のポスター ---------- */
let posterImgs = new Map();
async function posterImagesReady() { const ids = state.poster.items.map((i) => i.photo && i.photo.id).filter(Boolean).filter((id) => !posterImgs.has(id)); if (ids.length) (await imagesOf(ids)).forEach((v, k) => posterImgs.set(k, v)); }
function renderPoster() {
  const p = state.poster, out = outPanel('weekly-poster');
  const cv = h('canvas', { class: 'postercv', id: 'posterCv', 'aria-label': 'ポスターの見本（商品をドラッグして動かせます）' });
  const redraw = async () => { await ensureFace(state.poster.face); await posterImagesReady(); drawPoster(cv, state.poster, 420, state.shop, (id) => posterImgs.get(id) || null); };
  const after = () => { save(); out.clear(); redraw(); make.disabled = posterEmpty(state.poster); };
  const set = (k) => (v) => { state.poster[k] = v; after(); };
  const title = textIn(p.title, TITLE_MAX, set('title')), sub = textIn(p.sub, SUB_MAX, set('sub')), note = textIn(p.note, PNOTE_MAX, set('note'));
  // 商品をドラッグして動かす
  let drag = null;
  const toPoster = (e) => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * PW, (e.clientY - r.top) / r.height * PH]; };
  cv.addEventListener('pointerdown', (e) => { const [x, y] = toPoster(e), it = hitItem(state.poster.items, x, y); if (!it) return; drag = it; cv.setPointerCapture(e.pointerId); const i = state.poster.items.indexOf(it); state.poster.items.push(state.poster.items.splice(i, 1)[0]); });
  cv.addEventListener('pointermove', (e) => { if (!drag) return; const [x, y] = toPoster(e); Object.assign(drag, posToCenter(drag, x, y)); drawPoster(cv, state.poster, 420, state.shop, (id) => posterImgs.get(id) || null); });
  const endDrag = () => { if (!drag) return; drag = null; save(); out.clear(); renderItems(); };
  cv.addEventListener('pointerup', endDrag); cv.addEventListener('pointercancel', endDrag);
  const itemsBox = h('ul', { class: 'list', id: 'posterItems' });
  const nudge = (it, k, d) => () => { it[k] = Math.min(1, Math.max(0, Math.round((it[k] + d) * 100) / 100)); save(); out.clear(); redraw(); };
  function renderItems() {
    itemsBox.replaceChildren(...state.poster.items.map((it) => h('li', { class: 'cardrow itemrow' },
      h('div', null, h('div', { class: 'nm' }, it.name, ' ', h('small', { text: SIZES[it.size].label + (it.photo ? '・写真あり' : '') + (it.tag ? '・' + it.tag : '') })), h('div', { class: 'moverow' },
        ...[['←', 'cx', -0.05, '左へ'], ['→', 'cx', 0.05, '右へ'], ['↑', 'cy', -0.05, '上へ'], ['↓', 'cy', 0.05, '下へ']].map(([t, k, d, l]) => h('button', { type: 'button', class: 'btn sm', 'aria-label': it.name + 'を' + l, text: t, onclick: nudge(it, k, d) })))),
      h('div', { class: 'acts' }, h('button', { type: 'button', class: 'btn sm', text: '直す', onclick: () => openPosterItem(it, () => { renderItems(); after(); }) })))));
    $('#posterCount') && ($('#posterCount').textContent = state.poster.items.length + ' / ' + MAX_ITEMS + ' 件');
  }
  const make = h('button', { type: 'button', class: 'btn primary block', text: 'PDF を作る', onclick: async () => {
    make.disabled = true; await ensureFace(state.poster.face); await posterImagesReady(); const paper = state.poster.paper;
    await out.run([{ paper, draw: (c, dpi) => drawPoster(c, state.poster, Math.round(({ A4: 210, A3: 297 })[paper] * dpi / 25.4), state.shop, (id) => posterImgs.get(id) || null) }]); make.disabled = posterEmpty(state.poster);
  } });
  $('#poster').replaceChildren(
    h('div', { class: 'lead' }, h('h2', { text: '今週のポスター', style: 'display:inline' }), helpBtn('今週のポスター', ['今週のおすすめを手で入れて、見本の上でドラッグして好きな場所に置けます（矢印のボタンでも動かせます）。', '商品の大きさは「大・中・小」。大きいほど目立ちます。', '写真は、自分の端末のものを選びます（なくてもよい）。この端末の外には出ません。', '色は、赤・青などから選べます。用紙は A4 か A3 です。'])),
    cv,
    h('button', { type: 'button', class: 'btn primary block', id: 'posterAdd', text: '商品を足す', onclick: () => openPosterItem(null, () => { renderItems(); after(); }) }),
    h('button', { type: 'button', class: 'btn block', id: 'posterAuto', text: '自動で並べなおす', onclick: () => { state.poster.items = autoLayout(state.poster.items); renderItems(); after(); } }),
    h('h3', { class: 'subh' }, 'おすすめ ', h('span', { id: 'posterCount', class: 'muted small' })), itemsBox,
    h('div', { class: 'setgrp' },
      lab('見出し', title), lab('見出しの下の 1 行（期間など）', sub), lab('下の帯の一言', note),
      h('div', null, h('div', { class: 'small', text: '見出しの色' }), swatchRow(BANDS, p.band, '見出しの色', set('band'))),
      h('div', null, h('div', { class: 'small', text: '地の色' }), swatchRow(BGS, p.bg, '地の色', set('bg'))),
      h('div', { class: 'two' }, lab('書体', faceSel(p.face, set('face'))), lab('用紙', paperSel(p.paper, set('paper')))),
      make, out.el));
  renderItems(); make.disabled = posterEmpty(p); redraw();
}
function openPosterItem(it, done) {
  const v = { name: it ? it.name : '', tag: it ? it.tag : '', size: it ? it.size : 'm', photo: it && it.photo ? { ...it.photo } : null };
  const msg = h('div', { class: 'status', role: 'status', 'aria-live': 'polite' });
  const name = textIn(v.name, PNAME_MAX, (x) => { v.name = x; }), tag = textIn(v.tag, TAG_MAX, (x) => { v.tag = x; }, { placeholder: '例：2個で298円' });
  const size = selectOf(Object.keys(SIZES).map((k) => [k, SIZES[k].label]), v.size, (x) => { v.size = x; });
  const form = h('form', { class: 'form', autocomplete: 'off', onsubmit: (e) => {
    e.preventDefault();
    const r = normItem({ id: it ? it.id : newItemId(), name: v.name, tag: v.tag, size: v.size, photo: v.photo, cx: it ? it.cx : 0.5, cy: it ? it.cy : 0.5 });
    if (!r) { msg.className = 'status err'; msg.textContent = '名前を入れてください。'; return; }
    if (it) { delete it.photo; Object.assign(it, r); }
    else {
      if (state.poster.items.length >= MAX_ITEMS) { msg.className = 'status err'; msg.textContent = MAX_ITEMS + ' 件までです。'; return; }
      const all = autoLayout([...state.poster.items, r]); state.poster.items.push({ ...r, cx: all[all.length - 1].cx, cy: all[all.length - 1].cy });
    }
    if (!save()) return; gcPhotos(); closeSheet(); done(); toast('保存しました');
  } }, lab('名前', name), lab('ひとこと（値段・お得など。なくてもよい）', tag), lab('大きさ', size), photoField(h, v.photo, (x) => { v.photo = x; }, '自分の写真'), msg,
    h('button', { type: 'submit', class: 'btn primary block', text: '保存する' }));
  if (it) { const del = h('button', { type: 'button', class: 'btn block', text: 'これを消す' }); twoStep(del, 'もう一度押すと消えます', async () => { state.poster.items = state.poster.items.filter((x) => x.id !== it.id); save(); gcPhotos(); closeSheet(); done(); toast('消しました'); }); form.append(del); }
  openSheet(it ? '商品を直す' : '商品を足す', '', form); name.focus();
}

/* ---------- バックアップ（書き出し・戻す） ---------- */
const dataOf = () => ({ shop: state.shop, cards: state.cards, copies: state.copies, print: state.print, deka: state.deka, expiry: state.expiry, flyer: state.flyer, tz: state.tz, poster: state.poster });
function dropMissingPhotos() {
  state.cards.forEach((c) => { if (c.photo && !hasPhoto(c.photo.id)) delete c.photo; });
  state.poster.items.forEach((i) => { if (i.photo && !hasPhoto(i.photo.id)) delete i.photo; });
}
let backupNote = '';
function renderBackupBox() {
  const st = h('div', { class: 'status', role: 'status', 'aria-live': 'polite', text: backupNote }); backupNote = '';
  const exp = h('button', { type: 'button', class: 'btn', id: 'bkExport', text: 'バックアップを書き出す', onclick: async () => {
    await deliver(new Blob([buildBackup(dataOf(), allPhotos())], { type: 'application/json' }), backupName()); st.className = 'status'; st.textContent = '書き出しました（写真 ' + photoCount() + ' 枚を含みます）。';
  } });
  const res = h('button', { type: 'button', class: 'btn', id: 'bkRestore', text: 'バックアップから戻す' });
  twoStep(res, 'もう一度押して、ファイルを選ぶ（今のデータは置き換わります）', async () => {
    const r = await pickBackupText(); if (!r) return;
    if (r.error) { st.className = 'status err'; st.textContent = r.error; return; }
    const b = parseBackup(r.text); if (b.error) { st.className = 'status err'; st.textContent = b.error; return; }
    backupNote = '戻しました。' + (b.dropped ? '写真 ' + b.dropped + ' 枚は、戻せませんでした（壊れている・' + MAX_PHOTOS + ' 枚を超えた）。その写真は外れています。' : '');
    state = clean(b.data); setPhotos(b.photos); dropMissingPhotos(); gcPhotos(); posterImgs = new Map(); save(); invalidateCard(); render();
  });
  $('#backupBox').replaceChildren(h('h3', { text: 'バックアップ' }), h('p', { class: 'muted small', text: 'カード・ポスター・チラシ・期限リスト・設定と、選んだ写真（' + MAX_PHOTOS + ' 枚まで）を、1 つのファイルに書き出せます。この簡易版で書き出したファイルだけ、戻せます。' }),
    h('p', { class: 'muted small', text: '戻せないもの：このファイル以外から作ったもの、' + MAX_PHOTOS + ' 枚を超える写真、壊れた写真。' }), exp, res, st);
}

/* ---------- 入口（招待コード）と起動 ---------- */
function showApp() {
  $('#gate').hidden = true; $('#app').hidden = false;
  load();
  go(location.hash.slice(1) || 'home', false);
}
function showGate() {
  $('#app').hidden = true; $('#gate').hidden = false;
  $('#gateIn').value = ''; $('#gateStatus').textContent = '';
}
$('#gateForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const st = $('#gateStatus');
  if (!codeMatches($('#gateIn').value, ACCESS_HASH)) { st.className = 'status err'; st.textContent = '招待コードが違います。もう一度ご確認ください。'; return; }
  remember(ACCESS_HASH); showApp();
});
if (isUnlocked(ACCESS_HASH)) showApp(); else showGate();
