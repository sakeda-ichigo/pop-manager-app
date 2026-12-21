// でか文字メーカー：打った文字を、大きく並べて印刷する。画面に関わらない計算と描画だけ。
// 字は、この端末にある書体で描く（外部のフォントは読み込まない）。
import { FACES, FACE_KEYS } from './fonts.js';
export const PAPERS = { A4: { mm: [210, 297] }, A3: { mm: [297, 420] } };

export const DEKA_STYLES = FACE_KEYS;
// 書体：端末の太字（ゴシック・明朝）と、埋め込みの 3 書体（fonts.js）
export const DEKA_FONTS = FACES;
export const DEKA_COLORS = { black: '#111111', red: '#d40000', blue: '#0b3fb3' };
// 1 枚に 1 文字／1 枚に並べる／1 文字ずつ何枚かに分けて特大／言葉全体を何枚かに分けて特大（huge は前の形：1 文字を 2×2）
export const DEKA_LAYOUTS = ['one', 'line', 'tileChar', 'tileAll'];
export const MAX_TILES = 6;     // 横・縦それぞれの枚数の上限
export const MAX_SHEETS = 120, MAX_SHEETS_A3 = 40;  // 1 回に作る紙の数の上限（PDF が大きくなりすぎないように）
export const SMALL_KANA = new Set('ぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮヵヶ');
export const MAX_CHARS = 40;
export const MARGIN_MM = 8;
export const OVERLAP_MM = 12; // 何枚かに分けるときの、のりしろ（となりの紙と重ねる幅）

// 字の画像の名前（text）を、NFKC にそろえる（半角カナ・全角英数のちがいをなくす）
export const normText = (s) => String(s || '').normalize('NFKC');

// 打った文字を、描く単位（1 字ずつ・行ごと）に分ける。[{ text, line }]
export function tokenize(input) {
  const lines = normText(input).replace(/\r/g, '').split('\n').map((l) => l.replace(/[ 　\t]+/g, ' ').trim()).filter((l) => l);
  const out = [];
  lines.forEach((line, li) => { for (const ch of line) out.push({ text: ch, line: li }); });
  return out;
}
export const countChars = (input) => [...normText(input).replace(/\s/g, '')].length;

// 用紙（mm）。横向きなら入れ替える
export function pageMm(paperKey, landscape) {
  const p = (PAPERS[paperKey] || PAPERS.A4).mm;
  return landscape ? [p[1], p[0]] : [p[0], p[1]];
}

// 1 字ぶんの枠の中に、字（w×h の形）を収める大きさと位置。小さいカナは小さく、下・やや左に寄せる（横書きの形）
export function fitGlyph(w, h, box, text) {
  const small = [...text].length === 1 && SMALL_KANA.has(text);
  const k = small ? 0.62 : 0.92;
  const s = Math.min(box.w * k / w, box.h * k / h);
  const dw = w * s, dh = h * s;
  const x = small ? box.x + box.w * 0.14 : box.x + (box.w - dw) / 2;
  const y = small ? box.y + box.h * 0.96 - dh : box.y + (box.h - dh) / 2;
  return { x, y, w: dw, h: dh };
}

// 横 cols 枚 × 縦 rows 枚の数を、1〜MAX_TILES にそろえる
export const tileGrid = (cols, rows) => ({ cols: Math.max(1, Math.min(MAX_TILES, Math.floor(Number(cols)) || 1)), rows: Math.max(1, Math.min(MAX_TILES, Math.floor(Number(rows)) || 1)) });
// 何枚かに分けたときの全体の大きさ（となりの紙と OVERLAP_MM 重ねて貼るので、のりしろの分だけ小さくなる）
export const tiledSize = (W, H, g) => ({ w: g.cols * W - (g.cols - 1) * OVERLAP_MM, h: g.rows * H - (g.rows - 1) * OVERLAP_MM });

// 行ごとに横に並べ、全部の行を W×H の中に収める
function lineBoxes(tokens, W, H, m) {
  const lines = [];
  tokens.forEach((t) => { (lines[t.line] = lines[t.line] || []).push(t); });
  const rows = lines.filter(Boolean);
  const units = (r) => r.reduce((a, t) => a + [...t.text].length, 0);
  const maxU = Math.max(...rows.map(units));
  const cell = Math.min((W - 2 * m) / maxU, (H - 2 * m) / rows.length);
  const top = m + ((H - 2 * m) - cell * rows.length) / 2;
  const boxes = [];
  rows.forEach((r, ri) => {
    let x = m + ((W - 2 * m) - cell * units(r)) / 2;
    r.forEach((t) => { const u = [...t.text].length; boxes.push({ token: t, box: { x, y: top + ri * cell, w: cell * u, h: cell } }); x += cell * u; });
  });
  return boxes;
}

// ページごとの字の枠（mm）。W×H は 1 枚の紙の大きさ、m は余白、grid は { cols, rows }（何枚かに分けるとき）
// one：1 枚に 1 単位。line：行ごとに横に並べ、全部を 1 枚に。
// tileChar：1 単位ずつ、横 cols × 縦 rows 枚ぶんの大きさで。tileAll：言葉全体を、横 cols × 縦 rows 枚ぶんの大きさに並べる。
// 何枚かに分けるページには tiles（{ cols, rows }）が付く。紙の数は sheetCount で数える
export function layoutDeka(tokens, layout, W, H, m, grid) {
  if (!tokens.length) return [];
  if (layout === 'line') return [{ boxes: lineBoxes(tokens, W, H, m) }];
  if (layout === 'huge') { layout = 'tileChar'; grid = { cols: 2, rows: 2 }; }
  if (layout === 'tileChar' || layout === 'tileAll') {
    const g = tileGrid(grid && grid.cols, grid && grid.rows), T = tiledSize(W, H, g);
    if (layout === 'tileAll') return [{ boxes: lineBoxes(tokens, T.w, T.h, m), tiles: g }];
    return tokens.map((t) => ({ boxes: [{ token: t, box: { x: m, y: m, w: T.w - 2 * m, h: T.h - 2 * m } }], tiles: g }));
  }
  return tokens.map((t) => ({ boxes: [{ token: t, box: { x: m, y: m, w: W - 2 * m, h: H - 2 * m } }] }));
}
export const sheetCount = (pages) => pages.reduce((a, p) => a + (p.tiles ? p.tiles.cols * p.tiles.rows : 1), 0);

// 何枚かに分けたうちの part 番目（左上から右へ、段ごとに）の紙が、全体のどこから始まるか（mm）
export function tileOffset(part, W, H, cols) {
  return { x: (part % cols) * (W - OVERLAP_MM), y: Math.floor(part / cols) * (H - OVERLAP_MM) };
}

// 黒い字の形（透明度だけを使う）を、色を付けて描く
export function drawTinted(ctx, src, r, color) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(r.w)); c.height = Math.max(1, Math.round(r.h));
  const x = c.getContext('2d');
  x.drawImage(src, 0, 0, c.width, c.height);
  x.globalCompositeOperation = 'source-in'; x.fillStyle = color; x.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(c, r.x, r.y, r.w, r.h);
}

// 書体で描いた字を、字の外側を切り落とした画像にする
export function fontGlyph(text, font) {
  const size = 400 * Math.max(1, [...text].length);
  const c = document.createElement('canvas'); c.width = size + 200; c.height = 600;
  const x = c.getContext('2d');
  x.font = font.weight + ' 400px ' + font.stack; x.textBaseline = 'alphabetic'; x.fillStyle = '#000';
  x.fillText(text, 100, 450);
  const d = x.getImageData(0, 0, c.width, c.height).data;
  let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1;
  for (let y = 0; y < c.height; y++) for (let i = 0; i < c.width; i++) {
    if (d[(y * c.width + i) * 4 + 3] > 40) { if (i < x0) x0 = i; if (i > x1) x1 = i; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  if (x1 < 0) return null;
  const o = document.createElement('canvas'); o.width = x1 - x0 + 1; o.height = y1 - y0 + 1;
  o.getContext('2d').drawImage(c, -x0, -y0);
  return o;
}

// 1 ページを描く。opt：{ paper, landscape, color, dpi, part, partLabel(row, col) }。枠は mm で、ここで px にする。
// 何枚かに分けるページ（tiles）は、part 番目の紙の分を描き、のりしろに点線と、どの紙かの目印を入れる
export function renderDekaPage(canvas, page, opt, getGlyph) {
  const [wmm, hmm] = pageMm(opt.paper, opt.landscape);
  const u = (opt.dpi || 150) / 25.4;
  const W = Math.round(wmm * u), H = Math.round(hmm * u);
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
  const color = DEKA_COLORS[opt.color] || DEKA_COLORS.black;
  const part = opt.part || 0, g = page.tiles;
  const off = g ? tileOffset(part, wmm, hmm, g.cols) : { x: 0, y: 0 };
  for (const { token, box } of page.boxes) {
    const gl = getGlyph(token);
    if (!gl) continue;
    const r = fitGlyph(gl.width, gl.height, box, token.text);
    drawTinted(ctx, gl, { x: (r.x - off.x) * u, y: (r.y - off.y) * u, w: r.w * u, h: r.h * u }, color);
  }
  if (g && g.cols * g.rows > 1) {
    const col = part % g.cols, row = Math.floor(part / g.cols), ov = OVERLAP_MM * u;
    ctx.save(); ctx.strokeStyle = '#888'; ctx.lineWidth = Math.max(1, u * 0.3); ctx.setLineDash([u * 3, u * 2]);
    // 左に紙がある紙：左端から のりしろ の所に線（左の紙の上に重ねる目安）。上に紙がある紙：上端から のりしろ の所に線
    if (col > 0) { ctx.beginPath(); ctx.moveTo(ov, 0); ctx.lineTo(ov, H); ctx.stroke(); }
    if (row > 0) { ctx.beginPath(); ctx.moveTo(0, ov); ctx.lineTo(W, ov); ctx.stroke(); }
    ctx.restore();
    const name = page.boxes.length === 1 ? page.boxes[0].token.text + ' ' : '';
    const pos = opt.partLabel ? opt.partLabel(row + 1, col + 1) : (row + 1) + '-' + (col + 1);
    ctx.fillStyle = '#888'; ctx.font = Math.round(4 * u) + 'px sans-serif';
    ctx.fillText(name + pos, (col > 0 ? ov : 0) + 3 * u, H - 3 * u);
  }
}
