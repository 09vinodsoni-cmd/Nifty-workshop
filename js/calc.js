// Aapki Excel sheet ke formulas. Pure functions, koi DOM nahi.
export const WHO = [['fii', 'FII'], ['client', 'Client'], ['pro', 'Pro'], ['dii', 'DII']];

export function net(q) {
  return { fut: q.fil - q.fis, call: q.icl - q.ics, put: q.ipl - q.ips };
}
// Sheet: BIAS = futures + call - put
export function netBias(q) { const n = net(q); return n.fut + n.call - n.put; }
// Sheet: BIAS OVERALL = (call long + put short) - (put long + call short)
export function optionBias(q) { return q.icl + q.ips - q.ipl - q.ics; }

export function poiSummary(cur, prev) {
  const out = {};
  for (const [k] of WHO) {
    const n = net(cur[k]), p = prev && net(prev[k]);
    out[k] = {
      net: n,
      change: p && { fut: n.fut - p.fut, call: n.call - p.call, put: n.put - p.put },
      bias: netBias(cur[k]),
      overall: optionBias(cur[k]),
      intraday: prev ? optionBias(cur[k]) - optionBias(prev[k]) : null,
    };
  }
  return out;
}
// Index options ka kul OI 20% se zyada gire to expiry ka asar maano.
export function expiryEffect(cur, prev) {
  if (!prev) return false;
  const t = d => WHO.reduce((s, [k]) => s + d[k].icl + d[k].ipl, 0);
  return t(cur) < t(prev) * 0.8;
}
// Har contract ka ek long aur ek short hota hai, isliye dono ka jod barabar hona chahiye.
export function poiBalanced(d) {
  return [['fil', 'fis'], ['icl', 'ics'], ['ipl', 'ips']].every(([a, b]) => {
    const s = k => WHO.reduce((t, [w]) => t + d[w][k], 0);
    return Math.abs(s(a) - s(b)) <= 5;
  });
}
export function chainSummary(rows) {
  const c = rows.reduce((s, r) => s + r.co, 0), p = rows.reduce((s, r) => s + r.po, 0);
  let maxPain = null, best = Infinity;
  for (const { k } of rows) {
    let t = 0;
    for (const r of rows) t += r.co * Math.max(0, k - r.k) + r.po * Math.max(0, r.k - k);
    if (t < best) { best = t; maxPain = k; }
  }
  return { callOI: c, putOI: p, pcr: c ? p / c : null, maxPain };
}
export const INDICES = ['Nifty 50', 'Nifty Bank', 'Nifty Financial Services', 'Nifty India FPI 150', 'Nifty Midcap Select', 'Nifty Next 50'];
// Split bhara ho to uska jod total se milna chahiye (site 2 decimal par round karti hai).
export function activityCheck(a) {
  const bad = [];
  for (const [t, s, name] of [['fut', 'futSplit', 'Index futures'], ['opt', 'optSplit', 'Index options']]) {
    const v = a[s];
    if (a[t] == null || !v || v.some(x => x == null)) continue;
    const sum = v.reduce((x, y) => x + y, 0);
    if (Math.abs(sum - a[t]) > 0.06) bad.push(`${name}: total ${a[t]}, par hisson ka jod ${sum.toFixed(2)}`);
  }
  return bad;
}

// ---------- price action
// Ek din ke high/low/close se agle din ke pivot aur CPR.
export function pivots({ h, l, c }) {
  const p = (h + l + c) / 3, b = (h + l) / 2, t = 2 * p - b;
  return { p, top: Math.max(t, b), bot: Math.min(t, b), r1: 2 * p - l, s1: 2 * p - h, r2: p + h - l, s2: p - h + l, width: Math.abs(t - b) / p * 100 };
}
export const FIB = [0.236, 0.382, 0.5, 0.618, 0.786];
// days: purane se naye [{h,l,hAt,lAt}], At = us high/low ka waqt (string, bada = baad mein)
export function fibSwing(days) {
  if (!days.length) return null;
  let H = days[0], L = days[0];
  for (const d of days) { if (d.h > H.h) H = d; if (d.l < L.l) L = d; }
  return fibFrom(H.h, L.l, H.hAt > L.lAt);
}
export function fibFrom(high, low, up) {
  return high > low ? { high, low, up, lv: FIB.map(r => [r, up ? high - (high - low) * r : low + (high - low) * r]) } : null;
}
export function levels({ ohlc, fib, chain }) {
  const L = [], add = (fam, name, v) => L.push({ fam, name, v });
  if (ohlc) {
    const p = pivots(ohlc);
    add('pivot', 'Pivot', p.p); add('pivot', 'CPR upar', p.top); add('pivot', 'CPR neeche', p.bot);
    add('pivot', 'R1', p.r1); add('pivot', 'S1', p.s1); add('pivot', 'R2', p.r2); add('pivot', 'S2', p.s2);
    add('price', 'Din ka high', ohlc.h); add('price', 'Din ka low', ohlc.l);
  }
  if (fib) for (const [r, v] of fib.lv) add('fib', `Fib ${(r * 100).toFixed(1)}%`, v);
  if (chain) {
    const top = k => [...chain].filter(r => r[k] > 0).sort((a, b) => b[k] - a[k]).slice(0, 3);
    top('co').forEach((r, i) => add('oi', `Call OI #${i + 1}`, r.k)); top('po').forEach((r, i) => add('oi', `Put OI #${i + 1}`, r.k));
  }
  return L.sort((a, b) => b.v - a.v);
}
// 0.08% ke andar wale levels ek zone. meet = do alag tareeke ek jagah mile.
export function zones(L, ref) {
  const out = [], tol = ref * 0.0008;
  for (const l of L) {
    const z = out.at(-1);
    if (z && z.hi - l.v <= tol) { z.lo = l.v; z.names.push(l.name); z.fams.add(l.fam); } else out.push({ hi: l.v, lo: l.v, names: [l.name], fams: new Set([l.fam]) });
  }
  return out.map(z => ({ ...z, meet: z.fams.size > 1 }));
}
export function resample(rows, m) {
  if (m === 1) return rows;
  const out = [];
  for (const r of rows) {
    const t = +r[0].slice(0, 2) * 60 + +r[0].slice(3) - 555, b = Math.floor(t / m), l = out.at(-1);
    if (l?.b === b) { l.r[2] = Math.max(l.r[2], r[2]); l.r[3] = Math.min(l.r[3], r[3]); l.r[4] = r[4]; l.r[5] += r[5] || 0; }
    else out.push({ b, r: [...r.slice(0, 5), r[5] || 0] });
  }
  return out.map(x => x.r);
}
// Bina candles ke spot ka andaza: jahan call aur put ka LTP sabse paas ho.
export function atmStrike(rows, spot) {
  const ok = spot ? rows : rows.filter(r => r.cp > 0 && r.pp > 0);
  if (!ok.length) return null;
  const f = spot ? r => Math.abs(r.k - spot) : r => Math.abs(r.cp - r.pp);
  return ok.reduce((a, b) => (f(b) < f(a) ? b : a)).k;
}
