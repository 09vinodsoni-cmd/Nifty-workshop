// Nifty workshop: Upstox se Nifty ka data. Supabase > Edge Functions mein naam "market" rakho.
// Secret: UPSTOX_TOKEN (Upstox Analytics Token, sirf data padhta hai). Is file mein order lagane ka koi code nahi hai.
const NIFTY = "NSE_INDEX|Nifty 50", API = "https://api.upstox.com";
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, x-client-info, apikey, content-type", "access-control-allow-methods": "POST, OPTIONS" };
class Stop extends Error { constructor(code, message, status = 400) { super(message); this.code = code; this.status = status; } }
const reply = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, "content-type": "application/json", "cache-control": "no-store" } });
const DAY = /^\d{4}-\d\d-\d\d$/;
// India ka ghadi-time, UTC ki tarah likha hua.
const ist = () => new Date(Date.now() + 330 * 60000);
const isoDay = (d) => d.toISOString().slice(0, 10);

async function upstox(path) {
  const token = (Deno.env.get("UPSTOX_TOKEN") || "").trim().replace(/^Bearer\s+/i, "");
  if (!token) throw new Stop("NO_TOKEN", "Upstox ka token abhi Supabase mein nahi daala gaya.", 503);
  let r;
  try { r = await fetch(API + path, { headers: { accept: "application/json", authorization: "Bearer " + token }, signal: AbortSignal.timeout(20000) }); }
  catch { throw new Stop("UPSTOX", "Upstox se connection nahi hua.", 502); }
  const b = await r.json().catch(() => ({}));
  if (r.ok && b.status === "success") return b.data;
  const e = b.errors?.[0] || {}, code = String(e.errorCode || e.error_code || r.status);
  console.error("upstox", path.split("?")[0], r.status, code, String(e.message || "").slice(0, 200));
  if (r.status === 401 || r.status === 403) throw new Stop("TOKEN", `Upstox ne token nahi maana (${code}). Naya token banakar Supabase mein badlo.`, 502);
  if (r.status === 429) throw new Stop("SLOW", "Upstox ki limit lag gayi. Thodi der baad try karo.", 429);
  throw new Stop("UPSTOX", `Upstox se data nahi mila (${code}).`, 502);
}

async function ltp() {
  const d = Object.values(await upstox(`/v3/market-quote/ltp?instrument_key=${encodeURIComponent(NIFTY)}`) || {})[0];
  if (!(d?.last_price > 0)) throw new Stop("UPSTOX", "Nifty ka price nahi mila.", 502);
  return { price: d.last_price, prev: d.cp ?? null, time: Math.floor(ist().getTime() / 1000) };
}
// [[iso, o, h, l, c, vol, oi]] -> { din: { rows, o, h, l, c, last } }
function byDay(candles) {
  const by = {}, out = {};
  for (const x of candles || []) {
    const day = String(x[0]).slice(0, 10), t = String(x[0]).slice(11, 16), v = x.slice(1, 5).map(Number);
    if (!DAY.test(day) || t < "09:15" && t >= "09:00" || !v.every((n) => n > 0)) continue;
    (by[day] ??= new Map()).set(t, [t, ...v, Number(x[5]) || 0]);
  }
  for (const day of Object.keys(by).sort()) {
    const rows = [...by[day].values()].sort((a, b) => (a[0] < b[0] ? -1 : 1));
    out[day] = { rows, o: rows[0][1], h: Math.max(...rows.map((r) => r[2])), l: Math.min(...rows.map((r) => r[3])), c: rows.at(-1)[4], last: rows.at(-1)[0] };
  }
  return out;
}
const todayCandles = async () => byDay((await upstox(`/v3/historical-candle/intraday/${encodeURIComponent(NIFTY)}/minutes/1`))?.candles);
async function history(from, to) {
  if (!DAY.test(from || "") || !DAY.test(to || "") || from > to || from < "2022-01-01" || (Date.parse(to) - Date.parse(from)) / 864e5 > 31) throw new Stop("BAD", "Ek baar mein ek mahina, 2022 ya uske baad ka.");
  return byDay((await upstox(`/v3/historical-candle/${encodeURIComponent(NIFTY)}/minutes/1/${to}/${from}`))?.candles);
}
// day = jis din ka OI hai. Expiry us din ke BAAD wali sabse paas ki, taaki expiry ke din khatam hota contract na aaye.
async function chain(day) {
  const key = encodeURIComponent(NIFTY), con = await upstox(`/v2/option/contract?instrument_key=${key}`) || [];
  const expiry = [...new Set(con.map((x) => String(x.expiry).slice(0, 10)))].filter((x) => DAY.test(x) && x > day).sort()[0];
  if (!expiry) throw new Stop("UPSTOX", "Nifty ki expiry nahi mili.", 502);
  const lot = Number(con.find((x) => String(x.expiry).slice(0, 10) === expiry)?.lot_size) || 0;
  const raw = await upstox(`/v2/option/chain?instrument_key=${key}&expiry_date=${expiry}`) || [], m = (x) => x?.market_data || {}, n = (v) => Number(v) || 0;
  // NSE ki file contracts mein hoti hai, Upstox quantity deta hai. Sab lot se kate to contracts bana do.
  const q = raw.flatMap((r) => [m(r.call_options), m(r.put_options)]).flatMap((x) => [n(x.oi), n(x.prev_oi)]), u = lot > 1 && q.every((v) => v % lot === 0) ? lot : 1;
  const side = (x, a) => { const d = m(x), g = x?.option_greeks || {}; return { [a + "o"]: n(d.oi) / u, [a + "c"]: (n(d.oi) - n(d.prev_oi)) / u, [a + "v"]: Math.round(n(d.volume) / u), [a + "i"]: Math.round(n(g.iv) * 100) / 100, [a + "p"]: n(d.ltp) }; };
  const rows = raw.map((r) => ({ k: n(r.strike_price), ...side(r.call_options, "c"), ...side(r.put_options, "p") })).filter((r) => r.k > 0 && (r.co || r.po || r.cv || r.pv)).sort((a, b) => a.k - b.k);
  if (!rows.length) throw new Stop("UPSTOX", "Option chain khaali aayi.", 502);
  if (rows.every((r) => !r.cc && !r.pc)) throw new Stop("NO_CHANGE", "Option chain mein change in OI abhi nahi aaya, isliye save nahi ki.", 502);
  return { rows, expiry, spot: n(raw[0]?.underlying_spot_price) || null };
}

async function db(req, path, body = {}) {
  const r = await fetch(Deno.env.get("SUPABASE_URL") + path, { method: "POST", body: JSON.stringify(body), headers: { apikey: req.headers.get("apikey") || "", authorization: req.headers.get("authorization") || "", "content-type": "application/json" } });
  if (!r.ok) { console.error("db", path, r.status, (await r.text()).slice(0, 200)); throw new Stop(r.status === 401 || r.status === 403 ? "LOGIN" : "DB", r.status === 404 ? "Supabase mein SQL abhi chala nahi hai." : r.status === 401 || r.status === 403 ? "Dobara login karo." : "Database se jawab nahi mila.", r.status === 401 || r.status === 403 ? 401 : 500); }
  return await r.json();
}
// Live price har 3 second mein aata hai, isliye maalik ki jaanch 2 minute yaad rakho.
const seen = new Map();
async function owner(req) {
  const k = req.headers.get("authorization") || ""; if (!k) throw new Stop("LOGIN", "Dobara login karo.", 401);
  if (seen.get(k) > Date.now()) return;
  if ((await db(req, "/rest/v1/rpc/is_owner")) !== true) throw new Stop("OWNER", "Ye sirf workshop ke maalik ke liye hai.", 403);
  if (seen.size > 20) seen.clear(); seen.set(k, Date.now() + 120000);
}
// Roz market band hone ke baad Supabase ki ghadi (cron) ise bulati hai.
async function close(req, key) {
  const save = (kind, day, data) => db(req, "/rest/v1/rpc/market_save", { p_key: key, p_kind: kind, p_day: day, p_data: data, p_source: "Upstox" });
  if ((await db(req, "/rest/v1/rpc/market_key_ok", { p_key: key })) !== true) throw new Stop("KEY", "Ijazat nahi.", 403);
  const now = ist(), day = isoDay(now), out = { day };
  if (now.toISOString().slice(11, 16) < "15:45") return { ...out, skip: "market khula hai" };
  const c = (await todayCandles())[day]; if (!c) return { ...out, skip: "aaj trading nahi hui" };
  out.candles = await save("candles", day, c);
  try { const { rows, expiry } = await chain(day); out.chain = await save("chain", day, { rows, expiry }); } catch (e) { out.chain = e instanceof Stop ? e.message : "gadbad"; }
  return out;
}
async function handler(req) {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    if (req.method !== "POST") throw new Stop("METHOD", "Sirf POST.", 405);
    let q; try { q = JSON.parse((await req.text()).slice(0, 2000)); } catch { throw new Stop("BAD", "Request samajh nahi aayi."); }
    if (q?.task === "close") return reply(await close(req, String(q.key || "")));
    await owner(req);
    if (q.task === "ltp") return reply(await ltp());
    if (q.task === "today") return reply({ days: await todayCandles() });
    if (q.task === "history") return reply({ days: await history(q.from, q.to) });
    if (q.task === "chain") { if (!DAY.test(q.day || "")) throw new Stop("BAD", "Din nahi mila."); return reply(await chain(q.day)); }
    throw new Stop("BAD", "Ye kaam pata nahi.");
  } catch (e) {
    if (!(e instanceof Stop)) console.error(e);
    return reply({ error: { code: e.code || "ERROR", message: e instanceof Stop ? e.message : "Market function mein gadbad hui." } }, e instanceof Stop ? e.status : 500);
  }
}
Deno.serve(handler);
