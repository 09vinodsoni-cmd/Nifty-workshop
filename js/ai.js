// AI partner (Workshop ke andar) aur AI ki notebook.
import * as st from './store.js';
import { build } from './context.js';
import { $, esc, fd, fs, nice, toast } from './ui.js';
import { INDICES } from './calc.js';
import { num } from './parse.js';

export const KINDS = { rule: 'Mere rules', structure: 'Market structure', support: 'Support', resistance: 'Resistance', liquidity: 'Liquidity', fii: 'FII ka tareeka', mistake: 'Galtiyan' };
const S = { day: '', items: [], busy: '', err: '', q: '', money: null, seen: new Set(), known: new Set(), get: null };
try { S.seen = new Set(JSON.parse(localStorage.getItem('nw-seen')) || []); } catch { /* private mode */ }
const saw = v => { S.seen.add(v); try { localStorage.setItem('nw-seen', JSON.stringify([...S.seen].slice(-400))); } catch { /* private mode */ } };
const meter = () => { const m = S.money; if (!m) return ''; return `<p class="mut">${m.provider === 'gemini' ? `Gemini free key. Aaj decode <b>${m.today?.decode ?? 0}</b> baar, chat aur screenshot <b>${m.today?.chat ?? 0}</b> baar. Limit poori hogi to yahan bata dunga. P&amp;L ya account ki baat yahan mat likhna, Google ise apne kaam mein le sakta hai.` : `Is mahine AI ka kharcha: <b>$${m.spent.toFixed(2)}</b> / $${m.limit.toFixed(2)}`}</p>`; };
const setup = m => /ai_items|notes|schema cache|does not exist/i.test(m) ? 'Step 3 ka SQL abhi Supabase mein chala nahi hai.' : nice(new Error(m));

// ctx() -> {V, list, fib}. Har naye din par ek baar data laata hai.
export async function mount(day, ctx) {
  S.get = ctx;
  if (S.day !== day) { S.day = day; S.items = []; S.err = ''; S.load = true; }
  paint();
  if (!S.load) return; S.load = false;
  try { const [x, nn] = await Promise.all([st.aiItems(day), st.notes()]); S.known = new Set(nn.map(n => n.body)); if (S.day === day) { S.items = x; paint(); S.get().onDecode(); } } catch (e) { if (S.day === day) { S.err = setup(e.message); paint(); } }
  if (!S.money) money();
}
export async function money() { try { S.money = await st.ai({ task: 'status' }); if (!S.money.key) S.err = 'AI ki API key abhi Supabase mein nahi daali gayi.'; } catch (e) { S.err ||= e.message; } paint(); const m = $('#nbmoney'); if (m) m.innerHTML = meter(); }

const F = [['fii', 'FII kya kar raha hai'], ['retail', 'Retail kahan phans sakta hai'], ['khilaf', 'Is soch ke khilaf kya hai'], ['upar', 'Agar upar jaye'], ['neeche', 'Agar neeche jaye'], ['range', 'Agar range mein rahe'], ['daily', 'Daily structure'], ['weekly', 'Weekly structure'], ['monthly', 'Monthly structure'], ['support', 'Support'], ['resistance', 'Resistance'], ['liquidity', 'Liquidity'], ['trade_kab_nahi', 'Kab trade nahi karna'], ['missing', 'Kaunsa data nahi tha']];
const text = v => Array.isArray(v) ? (v.length ? `<ul>${v.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '') : v ? `<p>${esc(v)}</p>` : '';
const props = i => (i.data.notes || []).map((n, k) => { const id = `${i.id}:${k}`; return S.seen.has(id) || S.known.has(n.text) ? '' : `<div class="prop"><div><small>${KINDS[n.kind] || n.kind}</small>${esc(n.text)}</div><div class="row"><button data-ai="keep" data-v="${id}">Yaad rakho</button><button data-ai="skip" data-v="${id}">Nahi</button></div></div>`; }).join('');
const notesBox = i => { const p = props(i); return p ? `<p class="mut" style="margin:14px 0 4px">Kya ye notebook mein yaad rakhun?</p>${p}` : ''; };
// Decode ki rai, expectation form ke liye.
export function opinion(day) {
  const d = S.day === day && S.items.filter(x => x.kind === 'decode').at(-1)?.data; if (!d || !['up', 'down', 'range'].includes(d.rai_dir)) return null;
  const first = v => (v || []).map(x => String(x).match(/\d{2},?\d{3}(\.\d+)?/)?.[0].replace(',', '')).find(Boolean) || ''; return { dir: d.rai_dir, why: d.rai_kyun || '', sup: first(d.support), res: first(d.resistance) };
}
export function paint() {
  const rv = $('#aireview'); if (rv) { const x = S.items.filter(i => i.kind === 'review').at(-1); rv.innerHTML = `${x ? `<dl class="kv">${[['nateeja', 'Nateeja'], ['kya_dikha', 'Pehle se kya dikh raha tha'], ['kya_chhoota', 'Kya chhoota'], ['agli_baar', 'Agli baar']].filter(([k]) => x.data[k]).map(([k, t]) => `<div><dt>${t}</dt><dd>${esc(x.data[k])}</dd></div>`).join('')}</dl>${notesBox(x)}` : ''}<p><button data-ai="review"${S.busy ? ' disabled' : ''}>${S.busy === 'review' ? 'AI dekh raha hai…' : x ? 'AI se dobara poochho' : 'AI se poochho: kyun sahi ya galat nikli'}</button></p>`; }
  const el = $('#ai'); if (!el) return; const y = scrollY, act = document.activeElement?.id === 'aiq';
  if (!st.cloud) { el.innerHTML = '<p class="mut">Demo mode mein AI nahi chalta.</p>'; return; }
  const dec = S.items.filter(x => x.kind === 'decode').at(-1), chat = S.items.filter(x => x.kind === 'chat');
  el.innerHTML = `${S.err ? `<p class="note">${esc(S.err)}</p>` : ''}
  <div class="row"><button class="go" data-ai="decode"${S.busy ? ' disabled' : ''}>${S.busy === 'decode' ? 'Data padh raha hai, 2 minute tak lag sakte hain…' : dec ? 'Dobara decode karo' : 'Is din ka data decode karo'}</button></div>
  ${dec ? `<div class="dec"><h3 class="big">${esc(dec.data.headline)}</h3><p class="mut">${new Date(dec.created_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })} ${dec.data.model ? ', ' + esc(dec.data.model) : ''} ka decode. AI galti kar sakta hai, number upar ke data se milao.</p><dl>${F.map(([k, t]) => { const h = text(dec.data[k]); return h ? `<div${k === 'khilaf' ? ' class="against"' : ''}><dt>${t}</dt><dd>${h}</dd></div>` : ''; }).join('')}</dl>${notesBox(dec)}</div>` : ''}
  <h3>Sawaal poochho ya kuch sikhao</h3>${chat.map(c => `<div class="qa"><p class="q">${esc(c.question)}</p><p class="a">${esc(c.data.answer)}</p>${notesBox(c)}</div>`).join('')}
  ${S.busy === 'chat' ? `<div class="qa"><p class="q">${esc(S.asking)}</p><p class="mut">Soch raha hai…</p></div>` : ''}
  <form id="aiform"><label for="aiq">Is din ke data par</label><textarea id="aiq" rows="3" maxlength="2000" placeholder="Jaise: FII ke put kyun badhe? Ya: yaad rakho, main expiry ke din trade nahi leta">${esc(S.q)}</textarea><button class="go"${S.busy ? ' disabled' : ''}>Bhejo</button></form>${meter()}`;
  scrollTo(0, y); if (act) { const q = $('#aiq'); q.focus({ preventScroll: true }); q.setSelectionRange(q.value.length, q.value.length); }
}
async function run(task, extra = {}, more = {}) {
  if (S.busy) return; const day = S.day, { V, list, fib, past } = S.get();
  if (!V || V.day !== day) return; if (!V.poi[day] && !V.px[day] && !V.chain && !V.act) return toast('Is din ka koi data nahi hai. Pehle upload karo.');
  S.busy = task; S.err = ''; paint();
  try {
    const days = [...new Set(list.filter(x => x.kind === 'candles' && x.day <= day).map(x => x.day))].sort().slice(-130), long = await st.ohlc(days);
    const r = await st.ai({ task, day, context: { ...build(V, long, fib, past), ...more }, ...extra });
    S.money = { ...S.money, spent: r.spent, limit: r.limit, provider: r.provider, today: r.today }; if (S.day === day && r.item) S.items.push(r.item);
    return true;
  } catch (e) { S.err = e.message; } finally { S.busy = ''; paint(); }
}
async function ask() {
  const q = S.q.trim(); if (!q) return toast('Pehle sawaal likho.'); if (S.busy) return;
  S.asking = q; S.q = ''; if (!await run('chat', { question: q }) && !S.q) { S.q = q; paint(); }
}
async function keep(v) {
  const [id, k] = v.split(':'), n = S.items.find(x => x.id === id)?.data.notes[k]; if (!n) return;
  await st.addNote({ kind: n.kind, body: n.text, day: n.kind === 'rule' ? null : S.day, by_ai: true }); saw(v); S.known.add(n.text); paint(); toast('Notebook mein yaad rakh liya.');
}

// ---------- notebook
const N = { list: [], edit: '' };
export async function notebook() {
  if (!st.cloud) return '<h1>AI ki notebook</h1><p>Demo mode mein notebook nahi chalti.</p>';
  let err = ''; try { N.list = await st.notes(); } catch (e) { err = setup(e.message); }
  return `<h1>AI ki notebook</h1><p class="mut">AI har jawab se pehle yahan ke sabse naye 60 notes padhta hai. Galat ya purana note hata do.</p>${err ? `<p class="note">${esc(err)}</p>` : ''}<div id="nbmoney">${meter()}</div>
  <form id="noteform" class="box"><h2>Naya note</h2><div class="f3"><label>Kis baare mein<select id="nk">${Object.entries(KINDS).map(([k, t]) => `<option value="${k}">${t}</option>`).join('')}</select></label></div><label>Kya yaad rakhna hai<textarea id="nt" rows="3" maxlength="600" required></textarea></label><p></p><button class="go">Yaad rakho</button></form>
  ${N.list.length ? Object.entries(KINDS).map(([k, t]) => { const L = N.list.filter(x => x.kind === k); return L.length ? `<section><h2>${t}</h2>${L.map(note).join('')}</section>` : ''; }).join('') : '<p>Abhi koi note nahi hai. Khud likho, ya Workshop mein AI ke sujhaye note rakho.</p>'}`;
}
const note = x => N.edit === x.id ? `<form class="nt" data-note="${x.id}"><label>Note badlo<textarea rows="3" maxlength="600" required>${esc(x.body)}</textarea></label><div class="row" style="margin-top:8px"><button class="go">Save</button><button type="button" data-ai="cancel">Rehne do</button></div></form>`
  : `<div class="nt"><p>${esc(x.body)}</p><div class="row sp"><span class="mut">${x.day ? fs(x.day) + ' ka, ' : ''}${x.by_ai ? 'AI ne sujhaya' : 'aapne likha'}</span><span class="row"><button data-ai="edit" data-v="${x.id}">Badlo</button><button data-ai="del" data-v="${x.id}">Hatao</button></span></div></div>`;

// app.js se aane wale click aur submit. redraw = notebook dobara banao.
export async function click(b, redraw) {
  const { ai: a, v } = b.dataset;
  if (a === 'decode') { if (await run('decode')) S.get().onDecode(); } else if (a === 'review') { if (!await run('review', {}, { expectation: S.get().exp })) toast(S.err); } else if (a === 'keep') { b.disabled = true; await keep(v); } else if (a === 'skip') { saw(v); paint(); }
  else if (a === 'edit') { N.edit = v; redraw(); } else if (a === 'cancel') { N.edit = ''; redraw(); }
  else if (a === 'del') { if (b.dataset.sure) { await st.delNote(v); redraw(); } else { b.dataset.sure = 1; b.textContent = 'Pakka hatao?'; } }
}
export async function submit(f, redraw) {
  if (f.id === 'aiform') { ask(); return true; }
  if (f.id === 'noteform') { const body = $('#nt').value.trim(); if (!body) return true; await st.addNote({ kind: $('#nk').value, body, by_ai: false }); toast('Yaad rakh liya.'); redraw(); return true; }
  if (f.dataset.note) { const body = f.querySelector('textarea').value.trim(); if (!body) return true; await st.editNote(f.dataset.note, { body }); N.edit = ''; redraw(); return true; }
}
document.addEventListener('input', e => { if (e.target.id === 'aiq') S.q = e.target.value; });

// ---------- FII/DII screenshot
async function shrink(f) {
  const im = await createImageBitmap(f), k = Math.min(1, 1568 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height);
  let u = c.toDataURL('image/png'); if (u.length > 1.6e6) u = c.toDataURL('image/jpeg', .92); return { type: u.slice(5, u.indexOf(';')), data: u.slice(u.indexOf(',') + 1) };
}
export async function screenshots(files) {
  if (files.length > 4) throw new Error('Ek baar mein 4 screenshot tak daalo.');
  const { result: r, item, ...m } = await st.ai({ task: 'image', images: await Promise.all(files.map(shrink)) }); S.money = { ...S.money, ...m };
  const o = {}; for (const k of ['fiiCash', 'diiCash', 'fut', 'opt', 'stkFut', 'stkOpt']) { const v = num(r[k]); if (v != null) o[k] = v; }
  const C = ['Nifty50', 'Bank', 'FinService', 'FPI150', 'Midcap', 'Next50'];
  for (const p of ['fut', 'opt']) { const v = INDICES.map((_, i) => num(r[`${p}_${C[i]}`])); if (v.some(x => x != null)) o[p + 'Split'] = v; }
  if (!Object.keys(o).length) throw new Error('Screenshot mein FII/DII ke number nahi mile.');
  return { day: /^\d{4}-\d\d-\d\d$/.test(r.day) ? r.day : null, data: o };
}
