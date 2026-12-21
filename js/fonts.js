// 書体：端末にある太字（ゴシック・明朝）と、配布物に埋め込んだ 3 書体（SIL Open Font License 1.1。fonts/ のライセンス文を参照）。
// 外部のサーバーからは読み込まない。埋め込みの書体は、使うときに fonts/ から 1 回だけ読む。
export const SYS_GOTHIC = '"Hiragino Sans","Hiragino Kaku Gothic ProN","Noto Sans JP","Yu Gothic","Meiryo",sans-serif';
export const SYS_MINCHO = '"Hiragino Mincho ProN","Yu Mincho","Noto Serif JP","MS PMincho",serif';
export const FACES = {
  gothic: { label: 'ゴシック（太い）', stack: SYS_GOTHIC, weight: 900 },
  mincho: { label: '明朝（太い）', stack: SYS_MINCHO, weight: 900 },
  brush: { label: '筆文字（Yuji Boku）', stack: '"LiteYujiBoku",' + SYS_MINCHO, weight: 400, file: 'fonts/YujiBoku.woff2', family: 'LiteYujiBoku' },
  pop: { label: 'ポップ（Mochiy Pop One）', stack: '"LiteMochiyPop",' + SYS_GOTHIC, weight: 400, file: 'fonts/MochiyPopOne.woff2', family: 'LiteMochiyPop' },
  maru: { label: '丸ゴシック（Zen Maru Gothic）', stack: '"LiteZenMaru",' + SYS_GOTHIC, weight: 900, file: 'fonts/ZenMaruGothic.woff2', family: 'LiteZenMaru' },
};
export const FACE_KEYS = Object.keys(FACES);
export const faceOf = (k) => FACES[k] || FACES.gothic;
export const pickFace = (k, d = 'gothic') => (FACES[k] ? k : d);
const loading = new Map();
// 書体を使えるようにする（端末の書体は何もしない）。読み込めなくても、端末の書体で続ける
export function ensureFace(key) {
  const f = FACES[key];
  if (!f || !f.file || typeof FontFace === 'undefined') return Promise.resolve();
  if (!loading.has(key)) {
    loading.set(key, new FontFace(f.family, 'url(' + f.file + ')', { weight: String(f.weight) }).load()
      .then((ff) => { document.fonts.add(ff); }).catch(() => {}));
  }
  return loading.get(key);
}
