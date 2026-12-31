import { auth, cloud, index, get, put, del, all } from './store.js';
import { parseCSV, readRows, num } from './parse.js';
import { WHO, poiSummary, expiryEffect, poiBalanced, chainSummary, activityCheck, INDICES } from './calc.js';

const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const KIND = { poi: 'Client-wise OI', activity: 'FII/DII activity', chain: 'Option chain', candles: 'Candles' };
const ICON = {
  chart: '<path d="M4 20V4M4 20h16M9 15V9M9 7v2M9 15v2M15 12V6M15 4v2M15 12v3"/>',
  workshop: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M4 9h16M9 9v11"/>',
  data: '<ellipse cx="12" cy="6" rx="7" ry="3"/><path d="M5 6v12c0 1.7 3.1 3 7 3s7-1.3 7-3V6M5 12c0 1.7 3.1 3 7 3s7-1.3 7-3"/>',
  journal: '<path d="M6 3h12v18H6zM9 8h6M9 12h6M9 16h3"/>',
  notebook: '<path d="M12 4a5 5 0 0 0-3 9v3h6v-3a5 5 0 0 0-3-9zM10 20h4"/>',
};
const NAV = [['chart', 'Nifty chart', 'Chart'], ['workshop', 'Workshop', 'Workshop'], ['data', 'Data', 'Data'], ['journal', 'Journal', 'Journal'], ['notebook', 'AI ki notebook', 'Notebook']];
const SOON = {
  chart: ['Nifty chart', 'Live price, saare timeframe aur drawing tools yahan aayenge. Ye Step 5 hai, Angel One account judne ke baad.'],
  workshop: ['Workshop', 'Ek din ka poora data ek page par, OI charts ke saath. Ye Step 2 hai.'],
  journal: ['Journal', 'Expectation vs result, trades aur galtiyan. Ye Step 4 hai.'],
  notebook: ['AI ki notebook', 'AI jo yaad rakhega wo yahan dikhega aur aap use sudhar sakoge. Ye Step 3 hai.'],
};
const p2 = x => String(x).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
const today = () => iso(new Date());
const asDate = d => new Date(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8));
const fd = d => asDate(d).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const n0 = x => x == null ? '–' : Math.round(x).toLocaleString('en-IN');
const n2 = x => x == null ? '–' : x.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const sg = (x, f = n0) => x == null ? '–' : `<span class="${x < 0 ? 'dn' : 'up'}">${x > 0 ? '+' : ''}${f(x)}</span>`;
let list = [], day = today(), pending = null, busy = false, tt;
function toast(t) { $('#toast').textContent = t; $('#toast').hidden = false; clearTimeout(tt); tt = setTimeout(() => { $('#toast').hidden = true; }, 5000); }
const has = (k, d) => list.find(x => x.kind === k && x.day === d);
const nice = e => /fetch|network/i.test(e.message) ? 'Internet ya Supabase se connection nahi hua. Dobara try karo.' : e.message;

// ---------- shell
function login(err = '') {
  $('#app').innerHTML = `<div class="login"><h1>Nifty workshop</h1><p class="mut">Apne email aur password se login karo.</p>${err ? `<p class="note">${esc(err)}</p>` : ''}
  <form id="login"><label>Email<input id="em" type="email" autocomplete="username" required></label><label>Password<input id="pw" type="password" autocomplete="current-password" required></label><button class="go">Login</button></form></div>`;
}
function shell(view, body) {
  $('#app').innerHTML = `<div class="shell"><aside><b>Nifty workshop</b><nav aria-label="Menu">${NAV.map(([k, t, s]) => `<a href="#${k}"${k === view ? ' aria-current="page"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg><span>${innerWidth > 800 ? t : s}</span></a>`).join('')}</nav>
  <div class="foot">${cloud ? '<button data-act="out">Logout</button>' : '<p class="mut">Demo mode: data save nahi hoga</p>'}</div></aside><main>${cloud ? '' : '<p class="note">Demo mode: Supabase abhi nahi juda hai. Page band karte hi data chala jayega.</p>'}${body}${cloud ? '<p class="mob" style="margin-top:32px"><button data-act="out">Logout</button></p>' : ''}</main></div>`;
}
async function route() {
  const [v, kind, d] = location.hash.slice(1).split('/');
  const view = NAV.some(x => x[0] === v) ? v : 'data';
  if (view !== 'data') return shell(view, `<h1>${SOON[view][0]}</h1><p>${SOON[view][1]}</p><p><a href="#data">Data section kholo</a></p>`);
  if (KIND[kind] && /^\d{4}-\d\d-\d\d$/.test(d || '')) return detail(kind, d);
  dataView();
}

// ---------- data section
function days() {
  const s = new Set(list.map(x => x.day)); if (!s.size) return [];
  const a = [...s].sort(), end = a.at(-1);
  for (let t = asDate(a[0]); iso(t) <= end; t.setDate(t.getDate() + 1)) if (t.getDay() % 6) s.add(iso(t));
  return [...s].sort().reverse();
}
let shown = 40;
function dataView() {
  const D = days(), full = new Set(list.map(x => x.day));
  shell('data', `<h1>Data</h1><p class="mut">Saari files yahan aayengi. Workshop yahin se data uthayega.</p>
  <div class="two"><label class="drop" id="drop"><b>Files chuno ya yahan chhodo</b><br><span class="mut">Monthly Excel sheet, participant OI, option chain, FII/DII, candles</span><input id="files" type="file" multiple accept=".csv,.xlsx,.xls,.json"></label>
  <label>Kis din ka data<input id="day" type="date" value="${day}" max="${today()}"><span style="display:block;margin-top:6px">Option chain ki file mein date nahi hoti, isliye ye date lagegi.</span></label></div>
  ${pending ? preview() : ''}
  <div class="row sp"><h2 style="margin:0">Date-wise list</h2><div class="row"><button data-act="form">FII/DII haath se bharo</button><button data-act="backup"${list.length ? '' : ' disabled'}>Backup lo</button></div></div>
  ${D.length ? `<div class="scroll"><table class="grid"><thead><tr><th>Din</th>${Object.values(KIND).map(k => `<th>${k}</th>`).join('')}</tr></thead><tbody>${D.slice(0, shown).map(d => `<tr><td>${fd(d)}${full.has(d) ? '' : '<small>Koi data nahi, chhutti ho sakti hai</small>'}</td>${Object.keys(KIND).map(k => has(k, d) ? `<td><button class="has" data-open="${k}/${d}" aria-label="${KIND[k]} ${fd(d)} dekho">Dekho</button></td>` : `<td><button class="no" data-need="${k}/${d}" aria-label="${KIND[k]} ${fd(d)} daalo">Baaki</button></td>`).join('')}</tr>`).join('')}</tbody></table></div>${D.length > shown ? '<p style="margin-top:14px"><button data-act="more">Aur purane din</button></p>' : ''}`
    : '<p style="margin-top:16px">Abhi koi data nahi hai. Apni December wali Excel sheet daalkar shuru karo, saare din ek saath aa jayenge.</p>'}`);
}
function preview() {
  const { items, notes } = pending, g = {};
  for (const i of items) (g[i.kind] ??= []).push(i);
  return `<section class="box" id="preview"><h2>${items.length ? 'Files mein ye mila' : 'Kuch save karne layak nahi mila'}</h2>${notes.map(n => `<p class="note">${esc(n)}</p>`).join('')}
  ${items.length ? `<ul>${Object.entries(g).map(([k, v]) => { const d = [...new Set(v.map(x => x.day))].sort(), old = d.filter(x => has(k, x)).length; return `<li><b>${KIND[k]}</b>: ${d.length === 1 ? fd(d[0]) : `${d.length} din, ${fd(d[0])} se ${fd(d.at(-1))}`}${v.some(x => x.guessed) ? ' (date aapki chuni hui)' : ''}${old ? `. ${old} din ka purana data badlega` : ''}</li>`; }).join('')}</ul>` : ''}
  <div class="row">${items.length ? `<button class="go" data-act="save"${busy ? ' disabled' : ''}>Save karo</button>` : ''}<button data-act="cancel">${items.length ? 'Rehne do' : 'Theek hai'}</button></div></section>`;
}
let xl;
const excel = () => xl ??= new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'vendor/xlsx.full.min.js'; s.onload = () => ok(window.XLSX); s.onerror = () => { xl = null; no(new Error('Excel reader load nahi hua')); }; document.head.append(s); });
function restore(o) {
  if (o?.app !== 'nifty-workshop' || !Array.isArray(o.records)) throw new Error('ye workshop ki backup file nahi hai');
  return o.records.filter(r => KIND[r.kind] && /^\d{4}-\d\d-\d\d$/.test(r.day) && r.data && typeof r.data === 'object').map(r => ({ kind: r.kind, day: r.day, data: r.data, source: String(r.source || 'backup') }));
}
async function readFiles(files) {
  if (busy) return; toast('Files padh raha hun…');
  const map = new Map(), notes = [];
  for (const f of files) {
    try {
      let items = [];
      if (/\.json$/i.test(f.name)) items = restore(JSON.parse(await f.text()));
      else {
        let sheets;
        if (/\.xlsx?$/i.test(f.name)) { const X = await excel(), wb = X.read(await f.arrayBuffer()); sheets = wb.SheetNames.map(n => X.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: true, blankrows: true, defval: '' })); }
        else sheets = [parseCSV(await f.text())];
        for (const A of sheets) { const r = readRows(A, f.name, day); items.push(...r.items); notes.push(...r.notes.map(n => `${f.name}: ${n}`)); }
      }
      if (!items.length) notes.push(`${f.name}: is file ka format pehchana nahi gaya.`);
      for (const i of items) {
        if (i.day > today()) { notes.push(`${f.name}: ${fd(i.day)} aage ki date hai, chhod diya.`); continue; }
        if (i.kind === 'poi' && !poiBalanced(i.data)) notes.push(`${fd(i.day)}: client-wise OI mein long aur short ka total barabar nahi hai. Number check karo.`);
        const k = i.kind + i.day, old = map.get(k);
        if (i.kind === 'activity' && old) old.data = { ...old.data, ...i.data }; else map.set(k, i);
      }
    } catch (e) { notes.push(`${f.name}: padh nahi paya (${e.message})`); }
  }
  // Adhoori candles file poore din ko na mitaye.
  for (const [k, i] of map) if (i.kind === 'candles' && has('candles', i.day)) {
    try { const o = await get('candles', i.day); if (o && o.rows.length > i.data.rows.length) { map.delete(k); notes.push(`${fd(i.day)}: pehle se ${o.rows.length} candles hain, nayi file mein sirf ${i.data.rows.length}. Purani rakhi.`); } } catch (e) { map.delete(k); notes.push(`${fd(i.day)} ki candles chhod di: ${nice(e)}`); }
  }
  pending = { items: [...map.values()], notes: notes.length > 8 ? [...notes.slice(0, 8), `aur ${notes.length - 8} notes`] : notes };
  $('#toast').hidden = true; dataView(); $('#preview').scrollIntoView({ block: 'nearest' });
}
async function saveItems(items) {
  const out = [];
  for (const i of items) out.push(i.kind === 'activity' && has('activity', i.day) ? { ...i, data: { ...(await get('activity', i.day)), ...i.data } } : i);
  await put(out, (a, b) => { if (b > 15) toast(`Save ho raha hai: ${a} / ${b}`); });
  list = await index();
}

// ---------- one record
async function detail(kind, d) {
  const here = location.hash;
  shell('data', '<p>Khul raha hai…</p>');
  try {
    const x = await get(kind, d); if (location.hash !== here) return;
    if (!x) { shell('data', `<h1>${KIND[kind]}</h1><p>${fd(d)} ka data nahi hai.</p><a href="#data">Wapas Data par</a>`); return; }
    let h = '';
    if (kind === 'poi') {
      const pd = list.filter(r => r.kind === 'poi' && r.day < d).map(r => r.day).sort().pop(), pv = pd && await get('poi', pd), s = poiSummary(x, pv);
      if (location.hash !== here) return;
      const c = (w, k) => `<td>${sg(s[w].net[k])}<small>${s[w].change ? (s[w].change[k] > 0 ? '+' : '') + n0(s[w].change[k]) : ''}</small></td>`;
      h = `${expiryEffect(x, pv) ? '<p class="note">Expiry ka asar: kul option OI 20% se zyada gira. Aaj ka badlaav nayi position nahi batata.</p>' : ''}<div class="scroll"><table><thead><tr><th>Kaun</th><th>Index futures</th><th>Calls</th><th>Puts</th><th>Bias</th><th>Bias intraday</th><th>Bias overall</th></tr></thead><tbody>${WHO.map(([k, n]) => `<tr><td><b>${n}</b></td>${c(k, 'fut')}${c(k, 'call')}${c(k, 'put')}<td>${sg(s[k].bias)}</td><td>${sg(s[k].intraday)}</td><td>${sg(s[k].overall)}</td></tr>`).join('')}</tbody></table></div><p class="mut" style="margin-top:12px">Bada number = net contracts (long − short). Chhota number = ${pd ? fd(pd) + ' se badlaav' : 'pichhla din nahi hai'}. Formulas aapki sheet wale hain.</p>`;
    } else if (kind === 'activity') h = bars(x) + `<p style="margin-top:16px"><button data-act="form" data-day="${d}">Number badlo</button></p>`;
    else if (kind === 'chain') {
      const s = chainSummary(x.rows);
      h = `<p>PCR <b>${s.pcr == null ? '–' : s.pcr.toFixed(2)}</b> · Max pain <b>${n0(s.maxPain)}</b> · ${x.rows.length} strikes${x.expiry ? ' · Expiry ' + fd(x.expiry) : ''}</p><div class="scroll" style="max-height:65vh"><table><thead><tr><th>Strike</th><th>Call OI</th><th>Call change</th><th>Call LTP</th><th>Put LTP</th><th>Put change</th><th>Put OI</th></tr></thead><tbody>${x.rows.map(r => `<tr><td><b>${n0(r.k)}</b></td><td>${n0(r.co)}</td><td>${sg(r.cc)}</td><td>${n2(r.cp)}</td><td>${n2(r.pp)}</td><td>${sg(r.pc)}</td><td>${n0(r.po)}</td></tr>`).join('')}</tbody></table></div>`;
    } else {
      const hr = []; for (const r of x.rows) { const k = r[0].slice(0, 2), l = hr.at(-1); if (l?.[0] === k) { l[2] = Math.max(l[2], r[2]); l[3] = Math.min(l[3], r[3]); l[4] = r[4]; } else hr.push([k, r[1], r[2], r[3], r[4]]); }
      h = `<p>Open <b>${n2(x.o)}</b> · High <b>${n2(x.h)}</b> · Low <b>${n2(x.l)}</b> · Close <b>${n2(x.c)}</b></p><p class="mut">${x.rows.length} candles, ${x.rows[0][0]} se ${x.last}. Neeche ghante-wise.</p><div class="scroll"><table><thead><tr><th>Ghanta</th><th>Open</th><th>High</th><th>Low</th><th>Close</th></tr></thead><tbody>${hr.map(r => `<tr><td>${r[0]}:00</td>${r.slice(1).map(v => `<td>${n2(v)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    }
    const m = has(kind, d);
    shell('data', `<p><a href="#data">← Data</a></p><h1>${KIND[kind]}</h1><p class="mut">${fd(d)}${m?.source ? ' · ' + esc(m.source) : ''}</p>${h}<p style="margin-top:28px"><button data-del="${kind}/${d}">Ye data hatao</button></p>`);
  } catch (e) { if (location.hash === here) shell('data', `<h1>Data nahi khula</h1><p>${esc(nice(e))}</p><a href="#data">Wapas Data par</a>`); }
}
function bars(a) {
  const group = v => Math.max(1, ...v.filter(x => x != null).map(Math.abs));
  const one = (t, v, mx, sub) => { const w = v == null ? 0 : Math.abs(v) / mx * 50; return `<div class="bar${sub ? ' sub' : ''}"><span>${t}</span><i style="--l:${v < 0 ? 50 - w : 50}%;--w:${w}%;--c:var(--${v < 0 ? 'dn' : 'up'})"></i><span>${sg(v, n2)}</span></div>`; };
  const mx = group([a.fiiCash, a.diiCash, a.fut, a.opt, a.stkFut, a.stkOpt]);
  const split = (t, v, s) => s?.some(x => x != null) ? `<details open><summary><span style="flex:1">${one(t, v, mx)}</span></summary>${INDICES.map((n, i) => one(n, s[i], group(s), 1)).join('')}</details>` : one(t, v, mx);
  return `<p class="mut">Net buy / (sell), ₹ crore</p>${one('FII cash', a.fiiCash, mx)}${one('DII cash', a.diiCash, mx)}${split('FII index futures', a.fut, a.futSplit)}${split('FII index options', a.opt, a.optSplit)}${one('FII stock futures', a.stkFut, mx)}${one('FII stock options', a.stkOpt, mx)}<p class="mut">Index options ka + ye nahi batata ki call kharida ya put.</p>`;
}
async function form(d) {
  let a = {}; try { a = await get('activity', d) || {}; } catch (e) { return toast(nice(e)); }
  const f = (id, t, v) => `<label>${t}<input id="${id}" inputmode="text" autocomplete="off" value="${v ?? ''}"></label>`;
  shell('data', `<p><a href="#data" data-act="back">← Data</a></p><h1>FII/DII activity</h1><p class="mut">Net number likho, ₹ crore mein. Sell ho to minus lagao. Jo na ho use khaali chhodo.</p><form id="act" data-day="${d}"><div class="f3"><label>Din<input id="ad" type="date" value="${d}" max="${today()}" required></label></div>
  <h2>Kul</h2><div class="f3">${f('fiiCash', 'FII cash', a.fiiCash)}${f('diiCash', 'DII cash', a.diiCash)}${f('fut', 'FII index futures', a.fut)}${f('opt', 'FII index options', a.opt)}${f('stkFut', 'FII stock futures', a.stkFut)}${f('stkOpt', 'FII stock options', a.stkOpt)}</div>
  <h2>Index futures ke hisse</h2><div class="f3">${INDICES.map((n, i) => f('futS' + i, n, a.futSplit?.[i])).join('')}</div><h2>Index options ke hisse</h2><div class="f3">${INDICES.map((n, i) => f('optS' + i, n, a.optSplit?.[i])).join('')}</div><div id="ferr"></div><button class="go">Save karo</button></form>`);
  scrollTo(0, 0);
}
function readForm() {
  const o = {}, bad = [], g = id => { const s = $('#' + id).value.trim(); if (!s) return null; const v = num(s); if (v == null) bad.push(s); return v; };
  for (const k of ['fiiCash', 'diiCash', 'fut', 'opt', 'stkFut', 'stkOpt']) o[k] = g(k);
  for (const [s, p] of [['futSplit', 'futS'], ['optSplit', 'optS']]) { const v = INDICES.map((_, i) => g(p + i)); if (v.some(x => x != null)) o[s] = v; }
  return { o, bad };
}

// ---------- events
let warned = '';
document.addEventListener('submit', async e => {
  e.preventDefault(); const b = e.target.querySelector('button.go'); b.disabled = true;
  try {
    if (e.target.id === 'login') { await auth.signIn($('#em').value.trim(), $('#pw').value); await enter(); }
    if (e.target.id === 'act') {
      const { o, bad } = readForm(), d = $('#ad').value, err = m => { $('#ferr').innerHTML = `<p class="note">${esc(m)}</p>`; };
      if (bad.length) return err(`Ye number nahi hai: ${bad.join(', ')}`);
      if (!Object.values(o).some(v => v != null)) return err('Kam se kam ek number likho.');
      const c = activityCheck(o), key = JSON.stringify(o);
      if (c.length && warned !== key) { warned = key; return err(c.join('. ') + '. Sahi hai to dobara Save dabao.'); }
      if (d !== e.target.dataset.day && has('activity', d) && warned !== key + d) { warned = key + d; return err(`${fd(d)} ka data pehle se hai. Badalna hai to dobara Save dabao.`); }
      await put([{ kind: 'activity', day: d, data: o, source: 'haath se' }]); list = await index(); day = d;
      if (location.hash === `#data/activity/${d}`) route(); else location.hash = `data/activity/${d}`; toast('Save ho gaya.');
    }
  } catch (x) { if (e.target.id === 'login') login(/invalid/i.test(x.message) ? 'Email ya password galat hai.' : nice(x)); else toast('Save nahi hua: ' + nice(x)); } finally { b.disabled = false; }
});
document.addEventListener('change', e => {
  if (e.target.id === 'files') { const f = [...e.target.files]; if (f.length) readFiles(f); }
  if (e.target.id === 'day' && e.target.value) { const old = day; day = e.target.value; for (const i of pending?.items || []) if (i.guessed && i.day === old) i.day = day; if (pending) dataView(); }
});
for (const t of ['dragover', 'dragleave', 'drop']) document.addEventListener(t, e => { const z = $('#drop'); if (!z) return; e.preventDefault(); z.classList.toggle('on', t === 'dragover'); if (t === 'drop' && e.dataTransfer.files.length) readFiles([...e.dataTransfer.files]); });
document.addEventListener('click', async e => {
  const b = e.target.closest('button,[data-act]'); if (!b) return; const s = b.dataset;
  try {
    if (s.open) location.hash = 'data/' + s.open;
    else if (s.need) { const [k, d] = s.need.split('/'); day = d; if (k === 'activity') await form(d); else { dataView(); $('#drop').scrollIntoView({ block: 'center' }); toast(`${fd(d)} chun li. Ab ${KIND[k]} ki file chuno.`); } }
    else if (s.del) { if (b.dataset.sure) { const [k, d] = s.del.split('/'); b.disabled = true; await del(k, d); list = await index(); location.hash = 'data'; toast('Hata diya.'); } else { b.dataset.sure = 1; b.textContent = 'Pakka hatao? Wapas nahi aayega'; } }
    else if (s.act === 'form') await form(s.day || day);
    else if (s.act === 'back') { if (location.hash === '#data' || !location.hash) { e.preventDefault(); dataView(); } }
    else if (s.act === 'more') { shown += 60; dataView(); }
    else if (s.act === 'cancel') { pending = null; dataView(); }
    else if (s.act === 'save') { if (busy) return; busy = true; b.disabled = true; try { const n = pending.items.length; await saveItems(pending.items); pending = null; toast(`${n} cheezein save ho gayi.`); } finally { busy = false; } dataView(); }
    else if (s.act === 'backup') { b.disabled = true; const r = await all(), a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ app: 'nifty-workshop', v: 1, records: r })], { type: 'application/json' })); a.download = `nifty-workshop-backup-${today()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); b.disabled = false; }
    else if (s.act === 'out') { await auth.signOut(); login(); }
  } catch (x) { b.disabled = false; toast(nice(x)); }
});
addEventListener('hashchange', () => { if ($('.shell')) route(); });
addEventListener('beforeunload', e => { if (busy) e.preventDefault(); });

// ---------- start
async function enter() { list = await index(); route(); }
auth.onOut(() => { list = []; pending = null; login(); });
(async () => {
  try { if (await auth.session()) await enter(); else login(); }
  catch (e) { $('#app').innerHTML = `<div class="login"><h1>Workshop nahi khula</h1><p>${esc(nice(e))}</p><button id="again">Dobara try karo</button></div>`; $('#again').onclick = () => location.reload(); }
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
