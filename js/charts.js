// SVG charts. Har function (el, data) leta hai aur el ki chaudai ke hisaab se banata hai.
import { WHO } from './calc.js';
import { esc, fs, fd, n0, n2, pm, lk } from './ui.js';
const col = k => `var(--${k})`;
const T = (x, y, t, a = '', c = '') => `<text x="${x}" y="${y}"${a ? ` text-anchor="${a}"` : ''}${c ? ` class="${c}"` : ''}>${esc(t)}</text>`;
const svg = (el, w, h, s) => { el.innerHTML = `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${esc(el.dataset.label)}">${s}</svg>`; };
const spread = (L, gap) => { L.sort((a, b) => a.y - b.y); for (let i = 1; i < L.length; i++) if (L[i].y - L[i - 1].y < gap) L[i].y = L[i - 1].y + gap; return L; };
export const legend = () => `<div class="legend">${WHO.map(([k, n]) => `<span><i style="background:${col(k)}"></i>${n}</span>`).join('')}</div>`;

// S: [{day, close, bias:{fii,...}}]
export function trend(el, S, sel) {
  const w = el.clientWidth, R = 74, A = 100, top = 138, H = 250, h = top + H + 24, cw = (w - R) / S.length, X = i => cw * (i + .5);
  let s = '';
  const si = S.findIndex(x => x.day === sel); if (si >= 0) s += `<rect x="${cw * si}" y="0" width="${cw}" height="${h - 20}" class="sel"/>`;
  const line = (pts, c, wd) => { let d = '', pen = 0; pts.forEach((y, i) => { if (y == null) pen = 0; else { d += `${pen ? 'L' : 'M'}${X(i).toFixed(1)} ${y.toFixed(1)}`; pen = 1; } }); return `<path d="${d}" fill="none" stroke="${c}" stroke-width="${wd}" stroke-linejoin="round" stroke-linecap="round"/>`; };
  const cl = S.map(x => x.close).filter(x => x != null);
  if (cl.length) {
    const hi = Math.max(...cl), lo = Math.min(...cl), Y = v => 24 + (hi - v) / (hi - lo || 1) * (A - 24), li = S.findLastIndex(x => x.close != null);
    s += T(0, 13, 'Nifty close') + line(S.map(x => x.close == null ? null : Y(x.close)), 'var(--ink)', 2) + `<circle cx="${X(li)}" cy="${Y(S[li].close)}" r="4" fill="var(--ink)"/>` + T(w - R + 8, Y(S[li].close) + 4, n0(S[li].close), '', 'strong');
  }
  const all = S.flatMap(x => x.bias ? WHO.map(([k]) => x.bias[k]) : []);
  if (all.length) {
    const m = Math.max(...all.map(Math.abs)) * 1.05, Y = v => top + (m - v) / (2 * m) * H, st = [1, 2, 2.5, 5].flatMap(a => [1e4, 1e5, 1e6].map(b => a * b)).sort((a, b) => a - b).find(v => v * 2 >= m * .9) || m;
    s += T(0, top - 6, 'Net bias, contracts');
    for (const v of [st, 0, -st]) s += `<path d="M0 ${Y(v)}H${w - R}" class="${v ? 'gridl' : 'base'}"/>`;
    for (const [k] of [...WHO].reverse()) s += line(S.map(x => x.bias ? Y(x.bias[k]) : null), col(k), k === 'fii' || k === 'client' ? 2.5 : 1.75);
    for (const v of [st, -st]) s += T(2, Y(v) - 5, pm(v, lk), '', 'halo');
    const li = S.findLastIndex(x => x.bias);
    for (const e of spread(WHO.map(([k, n]) => ({ k, n, y: Y(S[li].bias[k]) })), 17)) s += `<circle cx="${w - R + 10}" cy="${e.y}" r="4" fill="${col(e.k)}"/>` + T(w - R + 19, e.y + 4, e.n, '', 'strong');
  }
  const ev = Math.ceil(52 / cw);
  S.forEach((x, i) => {
    if ((S.length - 1 - i) % ev === 0) s += T(Math.max(18, X(i)), h - 5, fs(x.day), 'middle');
    s += `<rect class="hit" data-day="${x.day}" x="${cw * i}" y="0" width="${cw}" height="${h}" data-tip="${esc([fd(x.day), x.close != null ? 'Nifty ' + n2(x.close) : '', ...(x.bias ? WHO.map(([k, n]) => `${n} ${pm(x.bias[k])}`) : ['Client-wise OI baaki'])].filter(Boolean).join('\n'))}"/>`;
  });
  svg(el, w, h, s);
}
// sum: poiSummary, mode: 'net' | 'change'
export function people(el, sum, mode) {
  const w = el.clientWidth, G = [['fut', 'Index futures'], ['call', 'Calls'], ['put', 'Puts']], h = 270, B = h - 26, top = 8, gw = w / 3, bw = Math.min(34, (gw - 28) / 4 - 2);
  const val = (k, g) => sum[k][mode]?.[g], m = Math.max(1, ...WHO.flatMap(([k]) => G.map(([g]) => Math.abs(val(k, g) ?? 0)))), Y = v => top + (m - v) / (2 * m) * (B - top), z = Y(0);
  let s = '';
  for (const v of [m / 2, -m / 2]) s += `<path d="M0 ${Y(v)}H${w}" class="gridl"/>`;
  G.forEach(([g, n], gi) => {
    const x0 = gw * gi + (gw - 4 * (bw + 2)) / 2;
    WHO.forEach(([k, name], i) => {
      const v = val(k, g); if (v == null) return; const x = x0 + i * (bw + 2), y = Y(v), H = Math.abs(y - z), r = Math.min(4, H, bw / 2);
      s += H < .5 ? '' : v > 0 ? `<path d="M${x} ${z}V${y + r}q0 ${-r} ${r} ${-r}H${x + bw - r}q${r} 0 ${r} ${r}V${z}Z" fill="${col(k)}"/>` : `<path d="M${x} ${z}V${y - r}q0 ${r} ${r} ${r}H${x + bw - r}q${r} 0 ${r} ${-r}V${z}Z" fill="${col(k)}"/>`;
      s += `<rect class="hit" x="${x - 1}" y="${top}" width="${bw + 2}" height="${B - top}" data-tip="${esc(`${name}, ${n}\n${mode === 'net' ? 'Net' : 'Aaj ka badlaav'} ${pm(v)}`)}"/>`;
    });
    s += T(gw * (gi + .5), h - 6, n, 'middle', 'strong');
  });
  s += `<path d="M0 ${z}H${w}" class="base"/>` + T(0, Y(m / 2) - 4, pm(m / 2, lk)) + T(0, Y(-m / 2) - 4, lk(-m / 2));
  svg(el, w, h, s);
}
// rows: strikes bade se chhote; a,b = call/put field
export function strikes(el, rows, mode, atm) {
  const w = el.clientWidth, c = mode === 'oi' ? 'co' : 'cc', p = mode === 'oi' ? 'po' : 'pc', rh = 24, top = 22, h = top + rows.length * rh + 4, mid = w / 2, half = mid - 34, lab = 52;
  const m = Math.max(1, ...rows.flatMap(r => [Math.abs(r[c]), Math.abs(r[p])])), W = v => Math.abs(v) / m * (half - lab);
  let s = T(mid - 34, 13, 'Call', 'end', 'strong') + T(mid + 34, 13, 'Put', '', 'strong');
  rows.forEach((r, i) => {
    const y = top + i * rh, a = r.k === atm;
    if (a) s += `<rect x="0" y="${y}" width="${w}" height="${rh}" class="sel"/>`;
    const one = (v, k, dir) => { const L = Math.max(v ? 1 : 0, W(v)), x = dir < 0 ? mid - 34 - L : mid + 34; return `<rect x="${x}" y="${y + 5}" width="${L}" height="${rh - 10}" rx="2" fill="${v < 0 ? 'none' : col(k)}" stroke="${col(k)}" stroke-width="1.5"/>` + T(dir < 0 ? x - 5 : x + L + 5, y + 16, mode === 'oi' ? lk(v) : pm(v, lk), dir < 0 ? 'end' : ''); };
    s += one(r[c], 'call', -1) + one(r[p], 'put', 1) + T(mid, y + 16, n0(r.k), 'middle', 'strong');
    s += `<rect class="hit" x="0" y="${y}" width="${w}" height="${rh}" data-tip="${esc(`${n0(r.k)}${a ? ' (ATM)' : ''}\nCall OI ${n0(r.co)} (${pm(r.cc)})\nPut OI ${n0(r.po)} (${pm(r.pc)})`)}"/>`;
  });
  svg(el, w, h, s);
}
// rows: [t,o,h,l,c], lv: [{name,v}]
export function candles(el, rows, lv) {
  const w = el.clientWidth, R = 112, h = Math.max(300, Math.min(440, w * .46)), B = h - 24;
  let hi = Math.max(...rows.map(r => r[2])), lo = Math.min(...rows.map(r => r[3])); const g = hi - lo || 1;
  lv = lv.filter(l => l.v < hi + g * .35 && l.v > lo - g * .35); for (const l of lv) { hi = Math.max(hi, l.v); lo = Math.min(lo, l.v); }
  const Y = v => 12 + (hi - v) / (hi - lo || 1) * (B - 20), cw = (w - R) / rows.length, X = i => cw * (i + .5), b = Math.max(1, cw * .66); let s = '';
  for (const l of lv) s += `<path d="M0 ${Y(l.v)}H${w - R}" class="lvl"/>`;
  rows.forEach((r, i) => { const u = r[4] >= r[1], c = u ? 'var(--up)' : 'var(--dn)', y = Y(Math.max(r[1], r[4])); s += `<path d="M${X(i)} ${Y(r[2])}V${Y(r[3])}" stroke="${c}"/><rect x="${X(i) - b / 2}" y="${y}" width="${b}" height="${Math.max(1, Math.abs(Y(r[1]) - Y(r[4])))}" fill="${u ? 'var(--bg)' : c}" stroke="${c}"/>`; });
  let lx = -99; rows.forEach((r, i) => { if (/:(00|15)$/.test(r[0]) && X(i) - lx > 62 && X(i) > 16) { s += T(X(i), h - 6, r[0], 'middle'); lx = X(i); } });
  const last = rows.at(-1)[4];
  for (const e of spread([...lv.map(l => ({ y: Y(l.v), t: `${l.name} ${n0(l.v)}` })), { y: Y(last), t: `Close ${n0(last)}`, c: 'strong' }], 15)) s += T(w - R + 6, e.y + 4, e.t, '', e.c);
  const hw = Math.max(1, Math.ceil(6 / cw));
  for (let i = 0; i < rows.length; i += hw) { const r = rows[Math.min(rows.length - 1, i + (hw >> 1))]; s += `<rect class="hit" x="${cw * i}" y="0" width="${cw * hw}" height="${B}" data-tip="${esc(`${r[0]}\nOpen ${n2(r[1])}\nHigh ${n2(r[2])}\nLow ${n2(r[3])}\nClose ${n2(r[4])}`)}"/>`; }
  svg(el, w, h, s);
}
