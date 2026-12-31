// Expectation + confidence meter, aaj ka review + trades, aur Journal.
import * as st from './store.js';
import * as m from './meter.js';
import * as ai from './ai.js';
import { $, esc, fd, fs, n0, n2, pm, sg, nice, toast } from './ui.js';
import { num } from './parse.js';

const TAGS = ['Koi galti nahi', 'Trigger se pehle entry', 'Late entry', 'SL hataya ya bada kiya', 'Jaldi exit', 'Level ke beech entry', 'Plan ke khilaf trade', 'Overtrade', 'Size zyada'];
const P = { sig: '', exps: {}, revs: {}, trades: [], poi: {}, px: {}, err: '', ready: false }, draft = {};
const why = e => /expectations|reviews|trades|schema cache|does not exist/i.test(e.message) ? 'Step 4 ka SQL abhi Supabase mein chala nahi hai.' : /LOCKED/.test(e.message) ? '9:15 ho chuke hain, ab ye expectation nahi badal sakti.' : nice(e);
async function chunks(f, d) { const out = {}; for (let i = 0; i < d.length; i += 100) Object.assign(out, await f(d.slice(i, i + 100))); return out; }
export async function sync(list) {
  const sig = list.length + '|' + list.reduce((s, x) => (x.updated_at > s ? x.updated_at : s), ''); if (P.ready && P.sig === sig) return;
  const of = k => [...new Set(list.filter(x => x.kind === k).map(x => x.day))].sort().slice(-300);
  try {
    const [poi, px, e, r, t] = await Promise.all([chunks(d => st.many('poi', d), of('poi')), chunks(st.ohlc, of('candles')), st.expectations(), st.reviews(), st.trades()]);
    Object.assign(P, { sig, poi, px, exps: Object.fromEntries(e.map(x => [x.day, x])), revs: Object.fromEntries(r.map(x => [x.day, x.note])), trades: t, err: '', ready: true });
  } catch (e) { P.err = why(e); P.ready = false; }
}
const rec = () => m.record(Object.values(P.exps), P.px);
// AI ko: is din tak ke pichhle 5 result. P&L aur trades kabhi nahi bheje jaate.
export function past(day) {
  return Object.values(P.exps).sort((a, b) => (a.day < b.day ? -1 : 1)).map(e => ({ e, r: m.result(e, P.px) })).filter(x => x.r && x.r.day <= day).slice(-5).map(({ e, r }) => ({ kis_din_ke_liye: r.day, socha: m.DIRS[e.dir], meter: +e.pct, nikla: m.DIRS[r.got], sahi: r.ok, wajah_jo_likhi_thi: e.why.slice(0, 300) }));
}
export const expFor = day => Object.values(P.exps).find(e => m.nextDay(e.day, P.px) === day) || null;

export const latest = () => Object.values(P.exps).sort((a, b) => (a.day < b.day ? 1 : -1))[0] || null;
// ---------- expectation
let day = '';
export function mount(d) { day = d; paintPlan(); paintReview(); }
const D = d => draft[d] ??= {};
const val = k => D(day)[k] ?? P.exps[day]?.[k] ?? '';
export function paintPlan() {
  const el = $('#plan'); if (!el) return;
  if (!st.cloud) { el.innerHTML = '<p class="mut">Demo mode mein expectation save nahi hoti.</p>'; return; }
  if (P.err) { el.innerHTML = `<p class="note">${esc(P.err)}</p>`; return; }
  if (!P.px[day]) { el.innerHTML = '<p class="mut">Pehle is din ki candles daalo, tab meter chalega.</p>'; return; }
  const e = P.exps[day], ch = m.chances(day, P.poi, P.px), R = rec(), dir = val('dir'), c = dir && m.confidence(dir, ch, R), res = e && m.result(e, P.px), locked = e && Date.now() >= m.lockAt(day), nx = m.nextDay(day, P.px), op = ai.opinion(day);
  const same = Object.entries(ch.me).filter(([, v]) => v != null).map(([k, v]) => m.TRAIT[k][v ? 0 : 1]);
  const meter = `<div class="meter">${['up', 'range', 'down'].map(k => `<div class="mrow${k === dir ? ' on' : ''}"><span>${m.DIRS[k]}</span><i><b style="width:${ch.p[k] * 100}%"></b></i><span>${Math.round(ch.p[k] * 100)}%</span></div>`).join('')}</div>
  <p class="mut">${ch.n} purane dinon se, jinmein ${ch.like} aaj jaise the: ${same.join(', ')}. Upar = 0.3% se zyada badhna, Neeche = 0.3% se zyada girna, Range = beech mein.</p>`;
  const big = (p, sub) => `<div class="conf"><b>${p}%</b><span>${sub}</span></div>`, learn = ch.n < m.LEARN ? `Abhi seekh raha hai: ${ch.n} / ${m.LEARN} din` : 'Purane dinon ke hisaab se';
  if (locked || (e && nx)) {
    el.innerHTML = `<p class="lead">${m.DIRS[e.dir]}</p>${big(Math.round(e.pct), `${e.basis?.learning ? 'Tab meter seekh raha tha' : 'Us din ka meter'}. Lock ho chuka hai, ab nahi badlega.`)}
    <dl class="kv">${[['Support', n0(e.sup && +e.sup)], ['Resistance', n0(e.res && +e.res)], ['Kyun', e.why], ['Trigger', e.trig], ['Galat kab', e.inval]].filter(x => x[1] && x[1] !== '–').map(([a, b]) => `<div><dt>${a}</dt><dd>${esc(b)}</dd></div>`).join('')}</dl>
    ${res ? `<p>${fd(res.day)}: Nifty ${sg(res.move, n2)}, yaani <b>${m.DIRS[res.got]}</b>. ${res.ok ? 'Expectation sahi nikli.' : 'Expectation sahi nahi nikli.'}${res.late ? ' Ye market khulne ke baad likhi thi, isliye score mein nahi gini.' : ''} <a href="#workshop/${res.day}">Us din ka review</a></p>` : '<p class="mut">Agle din ki candles aate hi result yahan dikhega.</p>'}`; return;
  }
  el.innerHTML = `${nx ? `<p class="note">${fd(nx)} ka data aa chuka hai. Ab likhi expectation score mein nahi ginegi.</p>` : ''}
  ${op ? `<div class="prop"><div><small>AI ki rai</small><b>${m.DIRS[op.dir]}</b>. ${esc(op.why)}</div><button data-p="useai">Form mein bharo</button></div>` : ''}
  <form id="planform"><p class="lbl">Agle din Nifty kahan band hoga?</p><div class="seg" role="group">${Object.entries(m.DIRS).map(([k, t]) => `<button type="button" data-p="dir" data-v="${k}" aria-pressed="${k === dir}">${t}</button>`).join('')}</div>
  ${c ? big(c.pct, `${learn}${c.shift ? `. Aapke purane score ki wajah se ${pm(c.shift)}` : ''}`) : '<p class="mut" style="margin-top:14px">Disha chuno, confidence yahan dikhega.</p>'}${meter}
  <div class="f3"><label>Support<input data-k="sup" id="p-sup" inputmode="decimal" value="${esc(val('sup'))}"></label><label>Resistance<input data-k="res" id="p-res" inputmode="decimal" value="${esc(val('res'))}"></label></div>
  ${[['why', 'Kyun? FII kya chahta hai, retail kahan phansega'], ['trig', 'Trigger: kya hone par soch pakki maanoge'], ['inval', 'Galat kab maanoge']].map(([k, t]) => `<label>${t}<textarea data-k="${k}" id="p-${k}" rows="2" maxlength="1500">${esc(val(k))}</textarea></label>`).join('')}
  <div class="row"><button class="go">${e ? 'Badlaav save karo' : 'Expectation save karo'}</button><span class="mut">${e ? 'Save hai. ' : ''}${new Date(m.lockAt(day)).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })} par lock hogi</span></div></form>`;
}
async function savePlan() {
  const d = day, dir = val('dir'); if (!m.DIRS[dir]) return toast('Pehle Upar, Range ya Neeche chuno.');
  const o = {}; for (const k of ['sup', 'res']) { const s = String(val(k)).trim(); o[k] = s ? num(s) : null; if (s && o[k] == null) return toast(`${k === 'sup' ? 'Support' : 'Resistance'} number mein likho.`); }
  if (o.sup && o.res && o.sup >= o.res) return toast('Support, resistance se neeche hona chahiye.');
  const ch = m.chances(d, P.poi, P.px), R = rec(), c = m.confidence(dir, ch, R);
  const x = await st.putExp({ day: d, dir, ...o, why: val('why').trim(), trig: val('trig').trim(), inval: val('inval').trim(), pct: c.pct, ai_dir: ai.opinion(d)?.dir || null, basis: { p: ch.p, n: ch.n, like: ch.like, me: ch.me, shift: c.shift, learning: c.learning } });
  P.exps[d] = x; delete draft[d]; if (day === d) { paintPlan(); } toast('Expectation save ho gayi.');
}

// ---------- aaj ka review aur trades
const T = { edit: null, d: {}, open: false }; let note = {};
export function paintReview() {
  const el = $('#review'); if (!el) return; if (!st.cloud || P.err || !P.ready) { el.innerHTML = ''; return; }
  const e = expFor(day), r = e && m.result(e, P.px), o = P.px[day], L = P.trades.filter(t => t.day === day).sort((a, b) => (a.t_in < b.t_in ? -1 : 1)), v = k => esc(T.d[k] ?? '');
  const lv = (n, x, s) => !x || !o ? '' : s ? (o.l > x ? `${n} ${n0(x)} tak aaya hi nahi` : o.c >= x ? `${n} ${n0(x)} touch hua, close upar raha` : `${n} ${n0(x)} toota`) : (o.h < x ? `${n} ${n0(x)} tak gaya hi nahi` : o.c <= x ? `${n} ${n0(x)} touch hua, close neeche raha` : `${n} ${n0(x)} toota`);
  const f = (k, t, a = '') => `<label>${t}<input id="t-${k}" data-t="${k}" value="${v(k)}" autocomplete="off" ${a}></label>`;
  el.innerHTML = `<h2>Is din ka review</h2>${r ? `<p class="lead">${r.ok ? `${m.DIRS[e.dir]} socha tha, wahi hua` : `${m.DIRS[e.dir]} socha tha, ${m.DIRS[r.got].toLowerCase()} nikla`}</p><p>Nifty ${sg(r.move, n2)}. Meter ne <b>${Math.round(e.pct)}%</b> kaha tha.${r.late ? ' Expectation market khulne ke baad likhi thi, isliye score mein nahi gini.' : ''}</p><ul>${[lv('Support', +e.sup, 1), lv('Resistance', +e.res, 0)].filter(Boolean).map(x => `<li>${x}</li>`).join('')}</ul>${e.why ? `<p class="mut">Socha tha: ${esc(e.why)}</p>` : ''}<div id="aireview"></div>` : '<p class="mut">Is din ke liye pehle se koi expectation nahi likhi thi.</p>'}
  <h3>Trades</h3>${L.length ? `<div class="scroll pin"><table><thead><tr><th>Trade</th><th>Entry</th><th>SL</th><th>Exit</th><th>P&amp;L ₹</th><th>R</th><th>Galti</th><th></th></tr></thead><tbody>${L.map(t => `<tr><td><b>${esc(t.inst)}</b><small>${t.side === 'sell' ? 'Sell' : 'Buy'} × ${n0(+t.qty)}</small></td><td>${n2(+t.entry)}</td><td>${t.sl == null ? '–' : n2(+t.sl)}</td><td>${t.exit == null ? 'Khula' : n2(+t.exit)}</td><td>${sg(m.pnl(t))}</td><td>${m.rr(t) == null ? '–' : m.rr(t).toFixed(1)}</td><td>${esc(t.tag)}</td><td><button data-p="tedit" data-v="${t.id}">Badlo</button> <button data-p="tdel" data-v="${t.id}">Hatao</button></td></tr>`).join('')}</tbody></table></div>` : '<p class="mut">Koi trade nahi. Trade na lena bhi theek hai.</p>'}
  <details id="tdet"${T.open ? ' open' : ''}><summary>${T.edit ? 'Trade badlo' : 'Trade jodo'}</summary><form id="tform"><div class="f3">${f('inst', 'Kya trade kiya', 'maxlength="60" placeholder="25200 PE" required')}<label>Side<select id="t-side" data-t="side"><option value="buy">Buy</option><option value="sell"${T.d.side === 'sell' ? ' selected' : ''}>Sell</option></select></label>${f('qty', 'Quantity', 'inputmode="decimal" required')}${f('entry', 'Entry', 'inputmode="decimal" required')}${f('sl', 'Stop loss', 'inputmode="decimal"')}${f('exit', 'Exit', 'inputmode="decimal"')}${f('charges', 'Charges ₹', 'inputmode="decimal"')}${f('t_in', 'Entry time', 'type="time"')}${f('t_out', 'Exit time', 'type="time"')}<label>Galti<select id="t-tag" data-t="tag">${TAGS.map(t => `<option${T.d.tag === t ? ' selected' : ''}>${t}</option>`).join('')}</select></label></div><label>Entry kyun li<textarea id="t-why" data-t="why" rows="2" maxlength="1000">${v('why')}</textarea></label><p></p><div class="row"><button class="go">Trade save karo</button>${T.edit ? '<button type="button" data-p="tcancel">Rehne do</button>' : ''}</div></form></details>
  <form id="nform"><label>Aaj kya seekha<textarea id="r-note" rows="3" maxlength="2000">${esc(note[day] ?? P.revs[day] ?? '')}</textarea></label><p></p><button class="go">Seekh save karo</button></form>`;
  ai.paint();
}
async function saveTrade() {
  const t = { day, inst: (T.d.inst || '').trim(), side: T.d.side || 'buy', tag: T.d.tag || TAGS[0], why: (T.d.why || '').trim(), t_in: T.d.t_in || '', t_out: T.d.t_out || '' };
  for (const k of ['qty', 'entry', 'sl', 'exit', 'charges']) { const s = String(T.d[k] ?? '').trim(); t[k] = s ? num(s) : null; if (s && t[k] == null) return toast(`"${s}" number nahi hai.`); }
  if (!t.inst || !(t.qty > 0) || t.entry == null) return toast('Trade ka naam, quantity aur entry chahiye.'); t.charges ??= 0; if (T.edit) t.id = T.edit;
  const x = await st.putTrade(t); P.trades = [...P.trades.filter(y => y.id !== x.id), x]; Object.assign(T, { edit: null, d: {}, open: false }); paintReview(); toast('Trade save ho gaya.');
}

// ---------- journal
export function journal() {
  if (!st.cloud) return '<h1>Journal</h1><p>Demo mode mein Journal nahi chalta.</p>'; if (P.err) return `<h1>Journal</h1><p class="note">${esc(P.err)}</p>`;
  const R = rec(), tot = P.trades.reduce((s, t) => s + (m.pnl(t) || 0), 0), done = P.trades.filter(t => m.pnl(t) != null), win = done.filter(t => m.pnl(t) > 0).length, g = {};
  for (const t of done) if (t.tag && t.tag !== TAGS[0]) { (g[t.tag] ??= { n: 0, p: 0 }).n++; g[t.tag].p += m.pnl(t); }
  const days = [...new Set([...Object.keys(P.revs).filter(d => P.revs[d]), ...P.trades.map(t => t.day), ...Object.values(P.exps).map(e => m.nextDay(e.day, P.px) || e.day)])].sort().reverse(), card = (t, b, s) => `<div><span class="mut">${t}</span><b>${b}</b><small>${s}</small></div>`;
  return `<h1>Journal</h1><div class="sum" style="margin-top:18px">${card('Meri expectation', R.n ? `${R.ok} / ${R.n}` : '–', R.n ? 'sahi nikli' : 'abhi koi result nahi')}${card('AI ki rai', R.ai.n ? `${R.ai.ok} / ${R.ai.n}` : '–', 'unhi dinon par')}${card('Kul P&L ₹', sg(tot), `${done.length} trades, ${win} faayde mein`)}${card('Meter', R.n ? `${Math.round(R.said)}% / ${Math.round(R.hit)}%` : '–', 'kaha / sach nikla')}</div>
  <section><h2>Meter kitna sachcha hai</h2>${R.n ? `<table><thead><tr><th>Meter ne kaha</th><th>Kitni baar</th><th>Sahi nikla</th></tr></thead><tbody>${R.buckets.map(b => `<tr><td>${b.a}–${b.b}%</td><td>${b.n}</td><td>${b.ok} (${Math.round(b.ok / b.n * 100)}%)</td></tr>`).join('')}</tbody></table><p class="mut" style="margin-top:10px">${R.n < 30 ? `${R.n} result bahut kam hain, isse abhi nateeja mat nikalo. ` : ''}${R.n < 10 ? '10 result ke baad meter apni galti se khud ko theek karna shuru karega.' : 'Meter ab apne purane score ke hisaab se khud ko theek karta hai.'}</p>` : '<p>Workshop mein agle din ki expectation likho. Result aate hi score yahan banega.</p>'}</section>
  <section><h2>Meri galtiyan</h2>${Object.keys(g).length ? `<table><thead><tr><th>Galti</th><th>Kitni baar</th><th>P&amp;L ₹</th></tr></thead><tbody>${Object.entries(g).sort((a, b) => a[1].p - b[1].p).map(([k, x]) => `<tr><td>${esc(k)}</td><td>${x.n}</td><td>${sg(x.p)}</td></tr>`).join('')}</tbody></table>` : '<p>Trade jodte waqt galti chuno. Yahan dikhega ki kaunsi sabse mehngi padi.</p>'}</section>
  <section><div class="row sp"><h2>Din</h2>${days.length ? '<button data-p="csv">CSV download</button>' : ''}</div>${days.length ? `<div class="scroll pin"><table><thead><tr><th>Din</th><th>Socha</th><th>Meter</th><th>Nikla</th><th>Result</th><th>P&amp;L ₹</th><th style="text-align:left">Seekha</th></tr></thead><tbody>${days.map(d => { const x = row(d); return `<tr><td><a href="#workshop/${d}">${fs(d)}</a></td><td>${x.e ? m.DIRS[x.e.dir] : '–'}</td><td>${x.e ? Math.round(x.e.pct) + '%' : '–'}</td><td>${x.r ? m.DIRS[x.r.got] : '–'}</td><td>${x.r ? (x.r.ok ? 'Sahi' : 'Galat') + (x.r.late ? ' (late)' : '') : x.e ? 'Baaki' : '–'}</td><td>${x.t.length ? sg(x.p) : '–'}</td><td class="wrap">${esc(P.revs[d] || '')}</td></tr>`; }).join('')}</tbody></table></div>` : '<p>Abhi koi record nahi hai.</p>'}</section>`;
}
function row(d) { const e = expFor(d) || (P.exps[d] && !m.nextDay(d, P.px) ? P.exps[d] : null), t = P.trades.filter(x => x.day === d); return { e, r: e && m.result(e, P.px), t, p: t.reduce((s, x) => s + (m.pnl(x) || 0), 0) }; }
function csv() {
  const q = v => '"' + String(v ?? '').replace(/^(?=[=+@\t]|-(?!\d))/, "'").replace(/"/g, '""') + '"', L = [['Trade din', 'Kya', 'Side', 'Qty', 'Entry', 'SL', 'Exit', 'Charges', 'P&L', 'Galti', 'Wajah']];
  for (const t of [...P.trades].sort((a, b) => (a.day < b.day ? -1 : 1))) L.push([t.day, t.inst, t.side, t.qty, t.entry, t.sl, t.exit, t.charges, m.pnl(t), t.tag, t.why]);
  L.push([], ['Expectation ka din', 'Kis din ke liye', 'Socha', 'Meter %', 'Nikla', 'Sahi', 'Late', 'AI ki rai', 'Kyun', 'Seekha']);
  for (const e of Object.values(P.exps)) { const r = m.result(e, P.px); L.push([e.day, r?.day, m.DIRS[e.dir], e.pct, r && m.DIRS[r.got], r && (r.ok ? 'Haan' : 'Nahi'), r?.late ? 'Haan' : '', e.ai_dir && m.DIRS[e.ai_dir], e.why, r && P.revs[r.day]]); }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\uFEFF' + L.map(r => r.map(q).join(',')).join('\r\n')], { type: 'text/csv' })); a.download = 'nifty-journal.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
export const extra = () => ({ expectations: Object.values(P.exps), reviews: P.revs, trades: P.trades });

// ---------- events
document.addEventListener('input', e => { const t = e.target; if (t.dataset.k) D(day)[t.dataset.k] = t.value; else if (t.dataset.t) T.d[t.dataset.t] = t.value; else if (t.id === 'r-note') note[day] = t.value; });
document.addEventListener('toggle', e => { if (e.target.id === 'tdet') T.open = e.target.open; }, true);
export async function click(b) {
  const { p, v } = b.dataset;
  try {
    if (p === 'dir') { D(day).dir = v; paintPlan(); $(`[data-p=dir][data-v=${v}]`)?.focus({ preventScroll: true }); }
    else if (p === 'useai') { const o = ai.opinion(day); Object.assign(D(day), { dir: o.dir, ...(val('why') ? {} : { why: o.why }), ...(val('sup') || !o.sup ? {} : { sup: o.sup }), ...(val('res') || !o.res ? {} : { res: o.res }) }); paintPlan(); toast('Bhar diya. Apni soch ke hisaab se badlo, phir save karo.'); }
    else if (p === 'tedit') { const t = P.trades.find(x => x.id === v); Object.assign(T, { edit: v, open: true, d: Object.fromEntries(Object.entries(t).map(([k, x]) => [k, x == null ? '' : String(x)])) }); paintReview(); $('#t-inst').focus(); }
    else if (p === 'tcancel') { Object.assign(T, { edit: null, d: {}, open: false }); paintReview(); }
    else if (p === 'tdel') { if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Pakka?'; return; } await st.delTrade(v); P.trades = P.trades.filter(x => x.id !== v); paintReview(); }
    else if (p === 'csv') csv();
  } catch (e) { toast(why(e)); }
}
export async function submit(f) {
  const go = { planform: savePlan, tform: saveTrade, nform: async () => { const d = day, n = $('#r-note').value.trim(); await st.putReview(d, n); P.revs[d] = n; delete note[d]; toast('Seekh save ho gayi.'); } }[f.id]; if (!go) return false;
  try { await go(); } catch (e) { toast('Save nahi hua: ' + why(e)); } return true;
}
