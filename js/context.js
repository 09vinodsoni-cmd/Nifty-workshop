// AI ko bheja jaane wala chhota saar. Saare numbers yahin code se nikalte hain. Pure functions.
import { WHO, INDICES, poiSummary, netBias, optionBias, expiryEffect, chainSummary, zones, levels, resample, atmStrike } from './calc.js';
const r0 = x => x == null ? null : Math.round(x), r2 = x => x == null ? null : Math.round(x * 100) / 100;

export function group(px, key) {
  const out = [];
  for (const d of Object.keys(px).sort()) {
    const k = key(d), o = px[d], l = out.at(-1);
    if (l?.k === k) { l.high = Math.max(l.high, o.h); l.low = Math.min(l.low, o.l); l.close = o.c; l.se_tak = `${l.se_tak.slice(0, 10)} - ${d}`; l.din++; }
    else out.push({ k, se_tak: d, open: o.o, high: o.h, low: o.l, close: o.c, din: 1 });
  }
  return out.map(({ k, ...x }) => x);
}
export const weekOf = d => { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() - (t.getUTCDay() + 6) % 7); return t.toISOString().slice(0, 10); };
// Pichhle dinon ke high/low jinhe baad mein price ne paar nahi kiya.
export function untouched(px) {
  const D = Object.keys(px).sort(), hi = [], lo = []; let H = -Infinity, L = Infinity;
  for (const d of D.reverse()) { const o = px[d]; if (o.h > H) { hi.push({ din: d, level: r2(o.h) }); H = o.h; } if (o.l < L) { lo.push({ din: d, level: r2(o.l) }); L = o.l; } }
  return { upar: hi.slice(0, 5), neeche: lo.slice(0, 5) };
}
export function fiiRecord(days, poi, px) {
  let n = 0, hit = 0;
  for (let i = 1; i < days.length - 1; i++) {
    const [a, b, c] = [days[i - 1], days[i], days[i + 1]]; if (!poi[a] || !poi[b] || !px[b] || !px[c]) continue;
    const s = optionBias(poi[b].fii) - optionBias(poi[a].fii), m = px[c].c - px[b].c; if (!s || !m) continue; n++; hit += (s > 0) === (m > 0);
  }
  return { din: n, sahi: hit };
}
// V = workshop ka din, long = 130 din tak ka {day: ohlc}
export function build(V, long, fib) {
  const { day } = V, p = V.poi[day], o = V.px[day], s = p && poiSummary(p, V.poi[V.prevPoi]), hist = V.days.filter(d => d < day).slice(-10);
  const c = V.chain, out = { din: day, nifty: o ? { ...o, badlaav: V.px[V.prevPx] ? r2(o.c - V.px[V.prevPx].c) : null } : 'data nahi hai' };
  if (V.candles) out.din_ka_raasta_30min = resample(V.candles.rows, 30).map(r => [r[0], r[4]]);
  out.client_wise_oi = s ? { expiry_asar: expiryEffect(p, V.poi[V.prevPoi]), ...Object.fromEntries(WHO.map(([k, n]) => [n, { futures: s[k].net.fut, call: s[k].net.call, put: s[k].net.put, badlaav: s[k].change, net_bias: s[k].bias, options_ka_aaj_badlaav: s[k].intraday, options_overall: s[k].overall }])) } : 'data nahi hai';
  const a = V.act, sp = v => v && Object.fromEntries(INDICES.map((n, i) => [n, v[i]]));
  out.fii_dii_crore = a ? { fii_cash: a.fiiCash, dii_cash: a.diiCash, fii_index_futures: a.fut, futures_hisse: sp(a.futSplit), fii_index_options: a.opt, options_hisse: sp(a.optSplit), fii_stock_futures: a.stkFut, fii_stock_options: a.stkOpt } : 'data nahi hai';
  if (c) {
    const q = chainSummary(c.rows), top = (k, n = 4) => [...c.rows].sort((x, y) => y[k] - x[k]).slice(0, n).filter(x => x[k] > 0).map(x => [x.k, x[k]]), low = k => [...c.rows].sort((x, y) => x[k] - y[k]).slice(0, 3).filter(x => x[k] < 0).map(x => [x.k, x[k]]);
    const atm = atmStrike(c.rows, o?.c), i = c.rows.findIndex(x => x.k === atm);
    out.option_chain = { expiry: c.expiry || 'pata nahi', pcr: r2(q.pcr), max_pain: q.maxPain, sabse_bada_call_oi: top('co'), sabse_bada_put_oi: top('po'), call_oi_juda: top('cc'), put_oi_juda: top('pc'), call_oi_ghata: low('cc'), put_oi_ghata: low('pc'), atm_ke_paas: { columns: ['strike', 'call_oi', 'call_change', 'put_oi', 'put_change'], rows: c.rows.slice(Math.max(0, i - 6), i + 7).map(x => [x.k, x.co, x.cc, x.po, x.pc]) } };
  } else out.option_chain = 'data nahi hai';
  if (o) out.agle_din_ke_levels = zones(levels({ ohlc: o, fib, chain: c?.rows }), o.c).map(z => ({ level: r0((z.hi + z.lo) / 2), kya: z.names.join(' + '), do_tareeke_mile: z.meet }));
  out.pichhle_din = { columns: ['din', 'close', 'badlaav', 'FII_net_bias', 'FII_options_badlaav', 'Client_net_bias', 'expiry_asar'], rows: hist.map(d => { const i = V.days.indexOf(d), b = V.days[i - 1], x = V.poi[d], y = V.poi[b]; return [d, V.px[d]?.c ?? null, V.px[d] && V.px[b] ? r2(V.px[d].c - V.px[b].c) : null, x ? netBias(x.fii) : null, x && y ? optionBias(x.fii) - optionBias(y.fii) : null, x ? netBias(x.client) : null, x && y ? expiryEffect(x, y) : null]; }) };
  out.fii_signal_record = { ...fiiRecord(V.days, V.poi, V.px), matlab: 'FII options ka aaj ka badlaav jis taraf tha, Nifty agle din usi taraf band hua' };
  out.weekly = group(long, weekOf).slice(-8); out.monthly = group(long, d => d.slice(0, 7)).slice(-7);
  out.kul_candle_din = Object.keys(long).length; out.high_low_jo_abhi_tak_nahi_toote = untouched(long);
  return out;
}
