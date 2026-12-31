// Chart ke bars aur indicators. Pure functions. Time = India ka ghadi-time, UTC seconds ki tarah likha hua.
import { resample } from './calc.js';
export const TF = [['1', '1m'], ['3', '3m'], ['5', '5m'], ['15', '15m'], ['30', '30m'], ['60', '1h'], ['D', 'Day'], ['W', 'Week'], ['M', 'Month']];
export const intraday = tf => /^\d+$/.test(tf);
export const secs = tf => intraday(tf) ? +tf * 60 : { D: 86400, W: 7 * 86400, M: 30 * 86400 }[tf];
export const dayT = d => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8)) / 1000;
export const dayOf = t => new Date(t * 1000).toISOString().slice(0, 10);
const bar = (time, o, h, l, c, v = 0) => ({ time, open: o, high: h, low: l, close: c, volume: v });
export function minuteBars(byDay, tf) {
  const out = [];
  for (const d of Object.keys(byDay).sort()) for (const r of resample(byDay[d], +tf)) out.push(bar(dayT(d) + +r[0].slice(0, 2) * 3600 + +r[0].slice(3) * 60, r[1], r[2], r[3], r[4], r[5] || 0));
  return out;
}
export function longBars(px, tf) {
  const key = tf === 'M' ? d => d.slice(0, 7) : tf === 'W' ? d => { const t = new Date(dayT(d) * 1000); t.setUTCDate(t.getUTCDate() - (t.getUTCDay() + 6) % 7); return t.toISOString().slice(0, 10); } : d => d, out = []; let k = null;
  for (const d of Object.keys(px).sort()) {
    const o = px[d], l = out.at(-1);
    if (l && key(d) === k) { l.high = Math.max(l.high, o.h); l.low = Math.min(l.low, o.l); l.close = o.c; } else { k = key(d); out.push(bar(dayT(d), o.o, o.h, o.l, o.c)); }
  }
  return out;
}
export function ema(B, n) { const k = 2 / (n + 1); let e = 0; const out = []; B.forEach((b, i) => { if (i < n) { e += b.close / n; if (i === n - 1) out.push({ time: b.time, value: e }); } else { e = b.close * k + e * (1 - k); out.push({ time: b.time, value: e }); } }); return out; }
export function vwap(B) { let d = '', pv = 0, v = 0; return B.flatMap(b => { const x = dayOf(b.time); if (x !== d) { d = x; pv = v = 0; } pv += (b.high + b.low + b.close) / 3 * b.volume; v += b.volume; return v ? [{ time: b.time, value: pv / v }] : []; }); }
// time <-> bar number, taaki ek timeframe ki line doosre par sahi jagah dikhe
export function toIndex(B, t, step) {
  if (!B.length) return 0; let lo = 0, hi = B.length - 1;
  if (t < B[0].time) return (t - B[0].time) / step;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (B[m].time <= t) lo = m; else hi = m - 1; }
  if (lo === B.length - 1) return lo + Math.max(0, Math.floor((t - B[lo].time) / step));
  return lo;
}
export function toTime(B, i, step) { i = Math.round(i); if (!B.length) return 0; if (i < 0) return B[0].time + i * step; if (i >= B.length) return B.at(-1).time + (i - B.length + 1) * step; return B[i].time; }
// Live price ko aakhri bar mein milao
export function tick(B, price, time, tf) {
  const s = secs(tf), d = dayT(dayOf(time)), open = d + 9 * 3600 + 15 * 60, l = B.at(-1);
  const t = intraday(tf) ? open + Math.floor((time - open) / s) * s : d;
  const same = l && (intraday(tf) ? t <= l.time : tf === 'D' ? d <= l.time : tf === 'W' ? (d - l.time) / 86400 < 7 && new Date(d * 1000).getUTCDay() >= new Date(l.time * 1000).getUTCDay() : dayOf(d).slice(0, 7) === dayOf(l.time).slice(0, 7));
  if (same) { l.high = Math.max(l.high, price); l.low = Math.min(l.low, price); l.close = price; return l; }
  const n = bar(t, price, price, price, price); B.push(n); return n;
}
