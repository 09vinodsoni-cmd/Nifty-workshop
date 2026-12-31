// Expectation ka score aur confidence meter. Pure functions.
import { optionBias, expiryEffect } from './calc.js';
export const DIRS = { up: 'Upar', range: 'Range', down: 'Neeche' };
export const BAND = 0.3; // % se kam badlaav = range
export const LEARN = 45; // itne din tak "seekh raha hai"

export function outcome(prevClose, close) { const p = (close - prevClose) / prevClose * 100; return p > BAND ? 'up' : p < -BAND ? 'down' : 'range'; }
const utc = d => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8));
export function weekdaysBetween(a, b) { let n = 0; for (let t = utc(a) + 864e5; t < utc(b); t += 864e5) if (new Date(t).getUTCDay() % 6) n++; return n; }
// Agla din jiska candles ka data hai. Beech mein 2 se zyada weekday gayab hon to data adhoora maano.
export function nextDay(day, px) { const n = Object.keys(px).filter(d => d > day).sort()[0]; return n && weekdaysBetween(day, n) <= 2 ? n : null; }
export const openAt = d => utc(d) + (9 * 60 + 15 - 330) * 60000; // 9:15 IST
export function lockAt(day) { const w = new Date(utc(day)).getUTCDay(); return openAt(new Date(utc(day) + (w === 5 ? 3 : w === 6 ? 2 : 1) * 864e5).toISOString().slice(0, 10)); }
export function result(e, px) {
  const n = nextDay(e.day, px); if (!n || !px[e.day]) return null;
  const got = outcome(px[e.day].c, px[n].c);
  return { day: n, got, move: px[n].c - px[e.day].c, ok: got === e.dir, aiOk: e.ai_dir ? got === e.ai_dir : null, late: Date.parse(e.saved_at) >= openAt(n) };
}

// Ek din ki pehchaan: 4 haan/na sawaal.
export function traits(day, poi, px) {
  const D = Object.keys(px).filter(d => d <= day).sort(), o = px[day]; if (!o) return null;
  const pd = Object.keys(poi).filter(d => d < day).sort().at(-1), a = poi[day], b = pd && poi[pd], last5 = D.slice(-5).map(d => px[d].c), avg = last5.reduce((s, x) => s + x, 0) / last5.length;
  return { fii: a && b ? optionBias(a.fii) - optionBias(b.fii) > 0 : null, expiry: a && b ? expiryEffect(a, b) : null, trend: last5.length >= 3 ? o.c > avg : null, close: o.h > o.l ? (o.c - o.l) / (o.h - o.l) >= 0.5 : null };
}
export const TRAIT = { fii: ['FII options mein bullish badlaav', 'FII options mein bearish badlaav'], expiry: ['expiry ka asar', 'aam din'], trend: ['close 5 din ke average ke upar', 'close 5 din ke average ke neeche'], close: ['close din ke upari hisse mein', 'close din ke nichle hisse mein'] };
export function chances(day, poi, px) {
  const me = traits(day, poi, px), D = Object.keys(px).sort().filter(d => d < day), k = ['up', 'range', 'down'], all = { up: 0, range: 0, down: 0 }, sim = { up: 0, range: 0, down: 0 }; let n = 0, like = 0, w = 0;
  if (!me) return null;
  for (const d of D) {
    const nx = nextDay(d, px); if (!nx || nx > day) continue; // aage ka result kabhi nahi
    const got = outcome(px[d].c, px[nx].c), t = traits(d, poi, px); n++; all[got]++;
    const keys = Object.keys(me).filter(x => me[x] != null && t[x] != null), same = keys.filter(x => me[x] === t[x]).length;
    const wt = keys.length < 2 ? 0 : same === keys.length ? 1 : same === keys.length - 1 ? 0.5 : 0; if (wt) { like++; w += wt; sim[got] += wt; }
  }
  // Pehle sab dinon ka hisaab (1/3 ki taraf khincha), phir milte-julte din us par jhukaav dete hain.
  const base = Object.fromEntries(k.map(x => [x, (all[x] + 3) / (n + 9)]));
  return { n, like, me, p: Object.fromEntries(k.map(x => [x, (sim[x] + 10 * base[x]) / (w + 10)])) };
}
// Apna purana record: meter ne jitna kaha, usse zyada sach nikla ya kam?
export function record(list, px) {
  const S = list.map(e => ({ e, r: result(e, px) })).filter(x => x.r && !x.r.late), n = S.length, ok = S.filter(x => x.r.ok).length, said = n ? S.reduce((s, x) => s + +x.e.pct, 0) / n : 0, A = S.filter(x => x.r.aiOk != null);
  return { rows: S, n, ok, said, hit: n ? ok / n * 100 : 0, ai: { n: A.length, ok: A.filter(x => x.r.aiOk).length }, buckets: [[0, 40], [40, 50], [50, 60], [60, 101]].map(([a, b]) => { const v = S.filter(x => x.e.pct >= a && x.e.pct < b); return { a, b: Math.min(b, 100), n: v.length, ok: v.filter(x => x.r.ok).length }; }).filter(x => x.n) };
}
export function confidence(dir, ch, rec) {
  if (!ch) return null;
  const shift = rec.n >= 10 ? (rec.hit - rec.said) * rec.n / (rec.n + 30) : 0; // 10 result ke baad apni galti se seekhta hai
  return { pct: Math.round(Math.max(5, Math.min(90, ch.p[dir] * 100 + shift))), raw: Math.round(ch.p[dir] * 100), shift: Math.round(shift), learning: ch.n < LEARN };
}
export const pnl = t => t.exit == null ? null : (t.exit - t.entry) * (t.side === 'sell' ? -1 : 1) * t.qty - (+t.charges || 0);
export function rr(t) { const k = t.sl == null ? 0 : Math.abs(t.entry - t.sl) * t.qty, p = pnl(t); return k && p != null ? p / k : null; }
