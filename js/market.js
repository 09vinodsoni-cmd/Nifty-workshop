// Upstox se data: chhoote hue din, purani candles aur chart ka live price.
import { market, put } from './store.js';
const p2 = x => String(x).padStart(2, '0');
// Hamesha India ka time, device ka timezone kuch bhi ho.
export function now(ms = Date.now()) { const d = new Date(ms + 330 * 60000); return { day: d.toISOString().slice(0, 10), hm: `${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}`, wd: d.getUTCDay() }; }
export const addDays = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
export const openNow = t => t.wd % 6 !== 0 && t.hm >= '09:15' && t.hm < '15:30';
// Band market mein hi chain "pichhle trading din" ki hoti hai. 9 se 15:45 ke beech nahi uthani.
export const chainReady = (t, last) => last === t.day ? t.hm >= '15:45' : t.wd % 6 === 0 || t.hm < '08:30';
// Ek-ek mahine ke tukde
export function months(from, to) {
  const out = []; let a = from;
  while (a <= to) { const d = new Date(Date.UTC(+a.slice(0, 4), +a.slice(5, 7), 0)).toISOString().slice(0, 10), b = d < to ? d : to; out.push([a, b]); a = addDays(b, 1); }
  return out;
}
const S = { state: 'wait', msg: '', ran: false };
export const info = () => S;
const fail = e => { S.state = ['NO_TOKEN', 'OFF'].includes(e.code) ? 'off' : 'bad'; S.msg = e.message; };
const rec = (days, have) => Object.entries(days).filter(([d]) => !have.has(d)).map(([day, data]) => ({ kind: 'candles', day, data, source: 'Upstox' }));
const candleDays = list => new Set(list.filter(x => x.kind === 'candles').map(x => x.day));

// App khulte hi: pichhle 30 din mein jo chhoota ho wo le aao. Wapas = kitni cheezein save hui.
export async function catchUp(list) {
  const t = now(), have = candleDays(list), last = [...have].sort().at(-1), out = [];
  try {
    let days = {}; const a = last ? [addDays(last, 1), addDays(t.day, -30)].sort().at(-1) : addDays(t.day, -30), y = addDays(t.day, -1);
    if (a <= y) days = (await market({ task: 'history', from: a, to: y })).days;
    if (t.hm >= '15:45' && !have.has(t.day) && t.wd % 6) Object.assign(days, (await market({ task: 'today' })).days);
    if (t.hm < '15:45') delete days[t.day];
    out.push(...rec(days, have));
    const L = [...have, ...Object.keys(days)].sort().at(-1);
    S.state = 'ok'; S.msg = '';
    if (L && L >= addDays(t.day, -5) && chainReady(t, L) && !list.some(x => x.kind === 'chain' && x.day === L)) {
      try { const { rows, expiry } = await market({ task: 'chain', day: L }); out.push({ kind: 'chain', day: L, data: { rows, expiry }, source: 'Upstox' }); } catch (e) { S.msg = e.message; }
    }
    if (out.length) await put(out); else if (a > y) await market({ task: 'ltp' });
  } catch (e) { fail(e); return 0; }
  S.ran = true; return out.length;
}
export async function older(list, from, step) {
  const t = now(), have = candleDays(list), M = months(from < '2022-01-01' ? '2022-01-01' : from, addDays(t.day, -1)).reverse(); let n = 0;
  for (const [i, [a, b]] of M.entries()) { step(i, M.length, n); const r = rec((await market({ task: 'history', from: a, to: b })).days, have); if (r.length) await put(r); n += r.length; }
  S.state = 'ok'; return n;
}

// ---------- live
let run = 0;
export function stop() { run++; }
const wait = ms => new Promise(r => setTimeout(r, ms));
export async function live(chart, say) {
  const my = ++run; let full = 0, traded = null, bad = 0;
  while (my === run) {
    const t = now();
    if (document.hidden) { await wait(1000); continue; }
    try {
      // Aaj ki candles: khulte hi, phir har minute, taaki 3 second ke beech ka high/low na chhoote.
      if (t.wd % 6 && t.hm >= '09:15' && (Date.now() - full > (traded === t.day ? (openNow(t) ? 60000 : 9e8) : 60000) || (t.hm >= '15:30' && traded === t.day && full && now(full).hm < '15:31'))) {
        const d = (await market({ task: 'today' })).days[t.day]; if (my !== run) return; full = Date.now(); if (d) { traded = t.day; chart.today(t.day, d); }
      }
      if (openNow(t) && traded === t.day) { const p = await market({ task: 'ltp' }); if (my !== run) return; if (openNow(now())) chart.live(p.price, p.time); say('live'); bad = 0; await wait(3000); continue; }
      say(traded === t.day ? 'done' : 'closed'); bad = 0; S.state = 'ok';
    } catch (e) {
      if (my !== run) return; fail(e); say('bad', e.message); if (S.state === 'off' || ['TOKEN', 'OWNER', 'LOGIN'].includes(e.code)) return; bad++; await wait(Math.min(60000, 5000 * bad)); continue;
    }
    await wait(20000);
  }
}
