// Workshop: ek din, ek page.
import { many, ohlc } from './store.js';
import { WHO, INDICES, poiSummary, netBias, expiryEffect, chainSummary, pivots, fibSwing, fibFrom, levels, zones, resample, atmStrike } from './calc.js';
import { $, esc, KIND, fd, n0, n2, pm, sg, lk, today } from './ui.js';
import * as ch from './charts.js';

const ui = { people: 'net', oi: 'oi', n: 10, tf: 5, fib: { m: '5' } };
try { ui.fib = JSON.parse(localStorage.getItem('nw-fib')) || ui.fib; } catch { /* pehli baar */ }
let V = null, token = 0;

export const activeDays = list => [...new Set(list.map(x => x.day))].sort();
export function pickDay(list, want) {
  const d = activeDays(list); if (!d.length) return null;
  return /^\d{4}-\d\d-\d\d$/.test(want || '') ? want : d.at(-1);
}
const seg = (name, cur, o) => `<div class="seg" role="group">${o.map(([v, t]) => `<button data-ws="${name}" data-v="${v}" aria-pressed="${String(v) === String(cur)}">${t}</button>`).join('')}</div>`;
const need = (k, d) => `<p class="need">${KIND[k]} baaki hai. <button data-need="${k}/${d}">Upload karo</button></p>`;

export async function load(list, day) {
  const my = ++token, all = activeDays(list), of = k => all.filter(d => d <= day && list.some(x => x.kind === k && x.day === d));
  const poiD = of('poi').slice(-20), cD = of('candles').slice(-20), days = [...new Set([...poiD, ...cD])].sort().slice(-20);
  const has = k => list.some(x => x.kind === k && x.day === day);
  const [poi, px, act, cha, can] = await Promise.all([many('poi', poiD), ohlc(cD), has('activity') ? many('activity', [day]) : {}, has('chain') ? many('chain', [day]) : {}, many('candles', cD.slice(-5))]);
  if (my !== token) return null;
  const prevPoi = poiD.filter(d => d < day).at(-1), prevPx = cD.filter(d => d < day).at(-1);
  return V = { day, all, days, poi, px, act: act[day], chain: cha[day], candles: can[day], swing: cD.slice(-5).filter(d => can[d]).map(d => ({ day: d, h: can[d].h, l: can[d].l, hAt: d + can[d].rows.find(r => r[2] === can[d].h)?.[0], lAt: d + can[d].rows.find(r => r[3] === can[d].l)?.[0] })), prevPoi, prevPx };
}
function fibNow() {
  const f = ui.fib;
  if (f.m === 'man') return fibFrom(+f.h, +f.l, f.up !== 'down');
  return V.px[V.day] ? fibSwing(f.m === '1' ? V.swing.filter(x => x.day === V.day) : V.swing) : null;
}
export function bars(a) {
  const mxOf = v => Math.max(1, ...v.filter(x => x != null).map(Math.abs));
  const one = (t, v, mx, sub) => { const w = v == null ? 0 : Math.abs(v) / mx * 50; return `<div class="bar${sub ? ' sub' : ''}"><span>${t}</span><i style="--l:${v < 0 ? 50 - w : 50}%;--w:${w}%;--c:var(--${v < 0 ? 'dn' : 'up'})"></i><span>${sg(v, n2)}</span></div>`; };
  const mx = mxOf([a.fiiCash, a.diiCash, a.fut, a.opt, a.stkFut, a.stkOpt]);
  const split = (t, v, s) => s?.some(x => x != null) ? `<details open><summary>${one(t, v, mx)}</summary>${INDICES.map((n, i) => one(n, s[i], mxOf(s), 1)).join('')}</details>` : one(t, v, mx);
  return `<p class="mut">Net buy / (sell), ₹ crore</p>${one('FII cash', a.fiiCash, mx)}${one('DII cash', a.diiCash, mx)}${split('FII index futures', a.fut, a.futSplit)}${split('FII index options', a.opt, a.optSplit)}${one('FII stock futures', a.stkFut, mx)}${one('FII stock options', a.stkOpt, mx)}<p class="mut">Index options ka + ye nahi batata ki call kharida ya put.</p>`;
}
export function poiTable(s, prev) {
  const c = (w, k) => `<td>${sg(s[w].net[k])}<small>${s[w].change ? pm(s[w].change[k]) : ''}</small></td>`;
  return `<div class="scroll pin"><table><thead><tr><th>Kaun</th><th>Index futures</th><th>Calls</th><th>Puts</th><th>Bias</th><th>Bias intraday</th><th>Bias overall</th></tr></thead><tbody>${WHO.map(([k, n]) => `<tr><td><b>${n}</b></td>${c(k, 'fut')}${c(k, 'call')}${c(k, 'put')}<td>${sg(s[k].bias)}</td><td>${sg(s[k].intraday)}</td><td>${sg(s[k].overall)}</td></tr>`).join('')}</tbody></table></div><p class="mut" style="margin-top:12px">Bada number = net contracts (long − short). Chhota number = ${prev ? fd(prev) + ' se badlaav' : 'pichhla din nahi hai'}. Client mein retail ke saath HNI aur companies bhi hoti hain.</p>`;
}
export function chainTable(rows, atm) {
  return `<div class="scroll pin tall"><table><thead><tr><th>Strike</th><th>Call OI</th><th>Call change</th><th>Call IV</th><th>Call LTP</th><th>Put LTP</th><th>Put IV</th><th>Put change</th><th>Put OI</th></tr></thead><tbody>${rows.map(r => `<tr${r.k === atm ? ' class="atm"' : ''}><td><b>${n0(r.k)}</b></td><td>${n0(r.co)}</td><td>${sg(r.cc)}</td><td>${n2(r.ci)}</td><td>${n2(r.cp)}</td><td>${n2(r.pp)}</td><td>${n2(r.pi)}</td><td>${sg(r.pc)}</td><td>${n0(r.po)}</td></tr>`).join('')}</tbody></table></div>`;
}
function summary() {
  const p = V.poi[V.day], o = V.px[V.day], pc = V.px[V.prevPx]?.c, s = p && poiSummary(p, V.poi[V.prevPoi]), side = v => v < 0 ? 'bearish' : 'bullish';
  const card = (t, big, sub) => `<div><span class="mut">${t}</span><b>${big}</b><small>${sub}</small></div>`;
  let h = '<div class="sum">';
  h += o ? card('Nifty close', n2(o.c), pc ? `${sg(o.c - pc, n2)} (${pm((o.c - pc) / pc * 100, n2)}%)` : `Range ${n0(o.l)} – ${n0(o.h)}`) : card('Nifty close', '–', 'Candles baaki');
  for (const [k, n] of [['fii', 'FII net bias'], ['client', 'Client net bias']]) h += s ? card(n, `<span class="${s[k].bias < 0 ? 'dn' : 'up'}">${pm(s[k].bias, lk)}</span>`, `${side(s[k].bias)}${s[k].intraday == null ? '' : `, options mein aaj ${pm(s[k].intraday, lk)}`}`) : card(n, '–', 'Client-wise OI baaki');
  const c = V.chain && chainSummary(V.chain.rows);
  h += c ? card('PCR', c.pcr == null ? '–' : c.pcr.toFixed(2), `Max pain ${n0(c.maxPain)}`) : card('PCR', '–', 'Option chain baaki');
  h += '</div>';
  if (p && expiryEffect(p, V.poi[V.prevPoi])) h += '<p class="note">Expiry ka asar: kul option OI 20% se zyada gira. Purane contracts khatam hue hain, isliye aaj ka badlaav nayi position nahi batata.</p>';
  return h;
}
function levelsHTML() {
  const o = V.px[V.day]; if (!o) return '';
  const p = pivots(o), Z = zones(levels({ ohlc: o, fib: fibNow(), chain: V.chain?.rows }), o.c), f = ui.fib; let done = false;
  const now = `<div class="lad now"><span>${n2(o.c)}</span><span>Aaj ka close</span><span></span></div>`;
  return `<div class="row sp"><h3>Agle din ke levels</h3><label class="inl">Fib ka swing <select id="fibm"><option value="5"${f.m === '5' ? ' selected' : ''}>Pichhle 5 din</option><option value="1"${f.m === '1' ? ' selected' : ''}>Sirf is din</option><option value="man"${f.m === 'man' ? ' selected' : ''}>Khud daalo</option></select></label></div>
  ${f.m === 'man' ? `<div class="f3"><label>High<input id="fibh" inputmode="decimal" value="${esc(f.h ?? '')}"></label><label>Low<input id="fibl" inputmode="decimal" value="${esc(f.l ?? '')}"></label><label>Move<select id="fibu"><option value="up">Low se high</option><option value="down"${f.up === 'down' ? ' selected' : ''}>High se low</option></select></label></div>` : ''}
  <p class="mut">CPR ki chaudai ${p.width.toFixed(2)}%. Rangeen zone = do alag tareeke ke levels ek jagah.</p>
  ${Z.map(z => { let s = ''; if (!done && z.hi < o.c) { s = now; done = true; } return s + `<div class="lad${z.meet ? ' meet' : ''}"><span>${n0(z.hi)}${z.hi - z.lo >= 3 ? ' – ' + n0(z.lo) : ''}</span><span>${z.names.join(' + ')}</span><span>${pm((z.hi + z.lo) / 2 - o.c)}</span></div>`; }).join('')}${done ? '' : now}`;
}
export function html() {
  const { day, all } = V, p = V.poi[day], s = p && poiSummary(p, V.poi[V.prevPoi]), prev = all.filter(d => d < day).at(-1), next = all.find(d => d > day), rows = V.chain?.rows;
  const atm = rows && atmStrike(rows, V.px[day]?.c);
  return `<div class="head"><div><h1>${fd(day)}</h1><p class="mut">${all.includes(day) ? 'Workshop' : 'Is din ka koi data nahi hai'}</p></div><div class="row"><button data-goday="${prev || ''}"${prev ? '' : ' disabled'} aria-label="Pichhla din">‹</button><input id="wday" type="date" value="${day}" max="${today()}" aria-label="Date chuno"><button data-goday="${next || ''}"${next ? '' : ' disabled'} aria-label="Agla din">›</button></div></div>
  ${summary()}
  <section><h2>FII/DII activity</h2>${V.act ? bars(V.act) : need('activity', day)}</section>
  <section><h2>Client-wise OI</h2>${s ? `<div class="row sp">${ch.legend()}${seg('people', ui.people, [['net', 'Net'], ['change', 'Aaj ka badlaav']])}</div><div class="chart" id="c-people" data-label="Client-wise net OI"></div>` : need('poi', day)}
  ${V.days.length > 1 ? `<h3>Pichhle ${V.days.length} din</h3><div class="chart" id="c-trend" data-label="Nifty close aur net bias"></div><p class="mut">Net bias = futures + call − put. Computer par kisi din par click karke wo din khol sakte ho.</p>` : ''}${s ? `<details><summary>Poori table</summary>${poiTable(s, V.prevPoi)}</details>` : ''}</section>
  <section><h2>OI aur change in OI</h2>${rows ? `<div class="row sp">${seg('oi', ui.oi, [['oi', 'OI'], ['chg', 'Change in OI']])}${seg('n', ui.n, [[10, '±10 strikes'], [20, '±20'], [999, 'Saare']])}</div><div class="chart" id="c-oi" data-label="Strike-wise call aur put OI"></div><p class="mut">${ui.oi === 'chg' ? 'Bhara bar = OI juda, khaali bar = OI ghata. ' : ''}Shaded line = ATM. Bada OI kisne becha ya kharida, ye option chain se pata nahi chalta.</p><details><summary>Option chain table</summary>${V.chain.expiry ? `<p class="mut">Expiry ${fd(V.chain.expiry)}</p>` : ''}${chainTable(rows, atm)}</details>` : need('chain', day)}</section>
  <section><h2>Price action</h2>${V.candles ? `<div class="row sp">${seg('tf', ui.tf, [[1, '1 min'], [5, '5 min'], [15, '15 min'], [60, '1 ghanta']])}<span class="mut">${V.prevPx ? 'Lines: is din ka CPR, pichhle din ka high (PDH) aur low (PDL)' : ''}</span></div><div class="chart" id="c-px" data-label="Din ki candles"></div><div id="lv">${levelsHTML()}</div>` : need('candles', day)}</section>
  <section class="soon"><h2>AI partner</h2><p class="mut">Data ka decode aur chat yahan aayega. Step 3.</p></section>
  <section class="soon"><h2>Agle din ki expectation</h2><p class="mut">Expectation aur confidence meter yahan aayega. Step 4.</p></section>`;
}
export function draw() {
  if (!V) return; const { day } = V, q = i => $('#' + i);
  if (q('c-people')) ch.people(q('c-people'), poiSummary(V.poi[day], V.poi[V.prevPoi]), ui.people);
  if (q('c-trend')) ch.trend(q('c-trend'), V.days.map(d => ({ day: d, close: V.px[d]?.c, bias: V.poi[d] && Object.fromEntries(WHO.map(([k]) => [k, netBias(V.poi[d][k])])) })), day);
  if (q('c-oi')) { const r = V.chain.rows, atm = atmStrike(r, V.px[day]?.c), i = Math.max(0, r.findIndex(x => x.k === atm)); ch.strikes(q('c-oi'), r.slice(Math.max(0, i - ui.n), i + +ui.n + 1).reverse(), ui.oi, atm); }
  if (q('c-px')) { const a = V.px[V.prevPx], p = a && pivots(a); ch.candles(q('c-px'), resample(V.candles.rows, +ui.tf), p ? [{ name: 'CPR top', v: p.top }, { name: 'CPR low', v: p.bot }, { name: 'PDH', v: a.h }, { name: 'PDL', v: a.l }] : []); }
}
export function setting(k, v) { ui[k] = k === 'people' || k === 'oi' ? v : +v; }
export function fibChange() {
  const f = ui.fib, x = i => $(i)?.value.replace(/,/g, '').trim(); f.m = $('#fibm').value;
  if ($('#fibh')) { f.h = x('#fibh'); f.l = x('#fibl'); f.up = $('#fibu').value; }
  try { localStorage.setItem('nw-fib', JSON.stringify(f)); } catch { /* private mode */ }
  $('#lv').innerHTML = levelsHTML();
}
