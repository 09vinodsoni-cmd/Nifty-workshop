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
