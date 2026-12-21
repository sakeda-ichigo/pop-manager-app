// 期限リスト：何を・どこに・いつまで貼ったかを、手で入れて覚えておく。期限が近い・過ぎたものが一目で分かる。
export const MAX_EXPIRY = 300, NAME_MAX = 40, PLACE_MAX = 30, NEAR_CHOICES = [1, 2, 3, 5, 7, 14], NEAR_DEFAULT = 3;
export const newEid = () => 'e' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
export const ymdOf = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
export function validYmd(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || '')); if (!m) return false;
  const d = new Date(+m[1], +m[2] - 1, +m[3]); return d.getFullYear() === +m[1] && d.getMonth() === +m[2] - 1 && d.getDate() === +m[3] && +m[1] >= 2000 && +m[1] <= 2100;
}
const DAY = 86400000, utc = (s) => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); };
export const daysLeft = (until, today) => Math.round((utc(until) - utc(today)) / DAY);
export function normExpiry(v) {
  const what = String(v.what == null ? '' : v.what).replace(/\s+/g, ' ').trim().slice(0, NAME_MAX);
  const place = String(v.place == null ? '' : v.place).replace(/\s+/g, ' ').trim().slice(0, PLACE_MAX);
  const until = String(v.until == null ? '' : v.until).trim();
  if (!what) return { error: 'what' };
  if (!validYmd(until)) return { error: 'until' };
  return { what, place, until, done: !!v.done };
}
// 'done'＝はがした／'over'＝期限を過ぎた／'near'＝近い／'ok'
export function statusOf(it, today, near = NEAR_DEFAULT) {
  if (it.done) return 'done';
  const d = daysLeft(it.until, today);
  return d < 0 ? 'over' : d <= near ? 'near' : 'ok';
}
export function labelOf(it, today, near = NEAR_DEFAULT) {
  const st = statusOf(it, today, near), d = daysLeft(it.until, today);
  if (st === 'done') return 'はがしました';
  if (st === 'over') return '期限切れ（' + (-d) + '日すぎ）';
  return d === 0 ? '今日まで' : 'あと ' + d + ' 日';
}
const ORDER = { over: 0, near: 1, ok: 2, done: 3 };
export function sortExpiry(items, today, near = NEAR_DEFAULT) {
  return items.slice().sort((a, b) => (ORDER[statusOf(a, today, near)] - ORDER[statusOf(b, today, near)]) || a.until.localeCompare(b.until) || a.what.localeCompare(b.what, 'ja'));
}
export function summary(items, today, near = NEAR_DEFAULT) {
  const s = { over: 0, near: 0, ok: 0, done: 0 };
  items.forEach((it) => { s[statusOf(it, today, near)]++; });
  return s;
}
