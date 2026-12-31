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
