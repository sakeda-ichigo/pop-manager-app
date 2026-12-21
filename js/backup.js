// バックアップ：自分のデータ（カード・設定・期限リスト・各ポスターの内容・選んだ写真）を、ファイルに書き出して、戻せる。
// ※ファイルの入力は、ここと photo.js だけ。ここで読むのは、この簡易版で書き出したバックアップだけ（ほかの紙・写真・画面は読みません）。通信はしません。
import { validDataUrl, MAX_PHOTOS } from './photo.js';
export const BACKUP_APP = 'pop-manager-lite', BACKUP_VER = 1, MAX_BYTES = 40 * 1024 * 1024;
export function buildBackup(data, photos, now = new Date()) {
  return JSON.stringify({ app: BACKUP_APP, ver: BACKUP_VER, at: now.toISOString(), data, photos });
}
export const backupName = (d = new Date()) => 'pop-manager-backup-' + d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0') + '.json';
// 読んだ文字列を確かめる。{ data, photos, dropped }（戻せなかった写真の数）か、{ error }
export function parseBackup(text) {
  let o; try { o = JSON.parse(text); } catch (e) { return { error: 'このファイルは、バックアップではありません。' }; }
  if (!o || o.app !== BACKUP_APP || typeof o.data !== 'object' || !o.data) return { error: 'このファイルは、この簡易版のバックアップではありません。' };
  if (!(o.ver >= 1) || o.ver > BACKUP_VER) return { error: 'このバックアップは、新しい版で作られています。簡易版を新しくしてください。' };
  const photos = {}; let dropped = 0, n = 0;
  Object.keys(o.photos && typeof o.photos === 'object' ? o.photos : {}).forEach((k) => {
    if (!/^[\w-]{1,40}$/.test(k) || !validDataUrl(o.photos[k])) { dropped++; return; }
    if (n >= MAX_PHOTOS) { dropped++; return; }
    photos[k] = o.photos[k]; n++;
  });
  return { data: o.data, photos, dropped };
}
// ファイルを 1 つ選んで、文字として読む（バックアップの復元用）。選ばなければ null
export function pickBackupText() {
  return new Promise((resolve) => {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json,application/json'; inp.hidden = true; document.body.appendChild(inp);
    let done = false; const fin = (v) => { if (done) return; done = true; inp.remove(); resolve(v); };
    inp.addEventListener('change', async () => {
      const f = inp.files && inp.files[0]; if (!f) { fin(null); return; }
      if (f.size > MAX_BYTES) { fin({ error: 'ファイルが大きすぎます。' }); return; }
      try { fin({ text: await f.text() }); } catch (e) { fin({ error: 'ファイルを読めませんでした。' }); }
    });
    inp.addEventListener('cancel', () => fin(null)); inp.click();
  });
}
