// Data ka darwaza. Cloud = Supabase, demo = sirf is tab ki memory.
import { SUPABASE_URL, SUPABASE_KEY } from '../config.js';
export const cloud = Boolean(SUPABASE_URL && SUPABASE_KEY);
const sb = cloud ? window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY) : null;
const mem = new Map();
const ok = ({ data, error }) => { if (error) throw new Error(error.message || 'Supabase error'); return data; };

export const auth = {
  async session() { return cloud ? ok(await sb.auth.getSession()).session : { demo: true }; },
  async signIn(email, password) { return ok(await sb.auth.signInWithPassword({ email, password })); },
  async signOut() { ok(await sb.auth.signOut({ scope: 'local' })); },
  onOut(f) { sb?.auth.onAuthStateChange(e => { if (e === 'SIGNED_OUT') f(); }); },
};
async function pages(cols) {
  const out = [];
  for (let i = 0; ; i += 500) {
    const d = ok(await sb.from('records').select(cols).order('day').order('kind').range(i, i + 499));
    out.push(...d); if (d.length < 500) return out;
  }
}
export async function index() {
  return cloud ? pages('kind,day,source,updated_at') : [...mem.values()].map(({ data, ...x }) => x);
}
export async function get(kind, day) {
  if (!cloud) return structuredClone(mem.get(kind + day)?.data ?? null);
  return ok(await sb.from('records').select('data').eq('kind', kind).eq('day', day).maybeSingle())?.data ?? null;
}
export async function put(items, onStep) {
  for (let i = 0; i < items.length; i += 15) {
    const part = items.slice(i, i + 15).map(({ kind, day, data, source }) => ({ kind, day, data, source: source || '' }));
    if (cloud) ok(await sb.from('records').upsert(part, { onConflict: 'user_id,kind,day' }));
    else for (const x of part) mem.set(x.kind + x.day, { ...structuredClone(x), updated_at: new Date().toISOString() });
    onStep?.(Math.min(i + 15, items.length), items.length);
  }
}
export async function del(kind, day) {
  if (cloud) ok(await sb.from('records').delete().eq('kind', kind).eq('day', day)); else mem.delete(kind + day);
}
export async function all() {
  return cloud ? pages('kind,day,data,source') : [...mem.values()].map(({ kind, day, data, source }) => ({ kind, day, data, source }));
}
export async function many(kind, days) {
  if (!days.length) return {};
  const d = cloud ? ok(await sb.from('records').select('day,data').eq('kind', kind).in('day', days)) : [...mem.values()].filter(x => x.kind === kind && days.includes(x.day));
  return Object.fromEntries(d.map(x => [x.day, x.data]));
}
// Sirf open/high/low/close, poori candles nahi.
export async function ohlc(days) {
  if (!days.length) return {};
  const d = cloud ? ok(await sb.from('records').select('day,o:data->o,h:data->h,l:data->l,c:data->c').eq('kind', 'candles').in('day', days)) : [...mem.values()].filter(x => x.kind === 'candles' && days.includes(x.day)).map(x => ({ day: x.day, o: x.data.o, h: x.data.h, l: x.data.l, c: x.data.c }));
  return Object.fromEntries(d.map(({ day, ...x }) => [day, x]));
}

// ---------- AI
export async function ai(body) {
  if (!cloud) throw new Error('Demo mode mein AI nahi chalta.');
  const { data, error } = await sb.functions.invoke('ai', { body });
  if (!error) return data;
  let m = null; try { m = (await error.context.json()).error; } catch { /* function tak pahunche hi nahi */ }
  const code = error.context?.status, slow = [502, 504, 546].includes(code);
  const e = new Error(m?.message || (slow ? `AI ko jawab dene mein bahut time laga (${code}). Dobara try karo.` : code === 404 ? 'Supabase mein "ai" naam ka function nahi mila.' : `AI function se jawab nahi aaya${code ? ` (${code})` : ''}. Ek baar aur try karo; phir bhi na aaye to Supabase mein function ke Logs dekho.`)); e.code = m?.code || 'OFF'; throw e;
}
export async function aiItems(day) { return ok(await sb.from('ai_items').select('id,kind,question,data,created_at').eq('day', day).order('created_at')); }
export async function delItem(id) { ok(await sb.from('ai_items').delete().eq('id', id)); }
export async function notes() { return cloud ? ok(await sb.from('notes').select('id,kind,body,day,by_ai,created_at').order('created_at', { ascending: false }).limit(500)) : []; }
export async function addNote(n) { return ok(await sb.from('notes').insert(n).select().single()); }
export async function editNote(id, n) { ok(await sb.from('notes').update(n).eq('id', id)); }
export async function delNote(id) { ok(await sb.from('notes').delete().eq('id', id)); }

export async function market(body) {
  if (!cloud) { const e = new Error('Demo mode mein Upstox nahi chalta.'); e.code = 'OFF'; throw e; }
  const { data, error } = await sb.functions.invoke('market', { body });
  if (!error) return data;
  let m = null; try { m = (await error.context.json()).error; } catch { /* function tak pahunche hi nahi */ }
  const e = new Error(m?.message || (error.context?.status === 404 ? 'Supabase mein "market" naam ka function abhi nahi hai.' : 'Upstox wale function se jawab nahi aaya.')); e.code = m?.code || (error.context?.status === 404 ? 'OFF' : 'NET'); throw e;
}

// ---------- expectation, review, trades
const table = async (t, order) => cloud ? ok(await sb.from(t).select('*').order(order).limit(1000)) : [];
export const expectations = () => table('expectations', 'day');
export const reviews = () => table('reviews', 'day');
export const trades = () => table('trades', 'day');
export async function putExp(e) { return ok(await sb.from('expectations').upsert(e, { onConflict: 'user_id,day' }).select().single()); }
export async function putReview(day, note) { return ok(await sb.from('reviews').upsert({ day, note }, { onConflict: 'user_id,day' }).select().single()); }
export async function putTrade(t) { return ok(await sb.from('trades').upsert(t).select().single()); }
export async function delTrade(id) { ok(await sb.from('trades').delete().eq('id', id)); }

// ---------- chart drawings
export async function draws(symbol) { return cloud ? ok(await sb.from('drawings').select('data').eq('symbol', symbol).maybeSingle())?.data ?? null : null; }
export async function putDraws(symbol, data) { ok(await sb.from('drawings').upsert({ symbol, data, updated_at: new Date().toISOString() }, { onConflict: 'user_id,symbol' })); }
