// File ke rows (array of arrays) se data nikalta hai. Pure functions, koi DOM nahi.
const MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const p2 = x => String(x).padStart(2, '0');
const lc = v => String(v ?? '').trim().toLowerCase().replace(/\s+/g, ' ');

export function num(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  const s = String(v ?? '').replace(/[,₹\s"]/g, '').replace('−', '-');
  return s === '' || s === '-' || !Number.isFinite(+s) ? null : +s;
}
function mk(y, m, d) {
  const t = new Date(Date.UTC(+y, m - 1, +d));
  return t.getUTCMonth() === m - 1 && t.getUTCDate() === +d ? `${y}-${p2(m)}-${p2(d)}` : null;
}
export function parseDate(v) {
  const s = String(v ?? ''); let m;
  if ((m = s.match(/(\d{4})-(\d\d)-(\d\d)/))) return mk(m[1], +m[2], m[3]);
  if ((m = s.match(/(\d{1,2})[-\/ ]([A-Za-z]{3})[a-z]*[-\/ ,]+(\d{4})/)) && MON.includes(lc(m[2]))) return mk(m[3], MON.indexOf(lc(m[2])) + 1, m[1]);
  if ((m = s.match(/([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2})\D+(\d{4})/)) && MON.includes(lc(m[1]))) return mk(m[3], MON.indexOf(lc(m[1])) + 1, m[2]);
  if ((m = s.match(/(\d{1,2})[-\/](\d{1,2})[-\/](\d{4})/))) return mk(m[3], +m[2], m[1]);
  return null;
}
export function parseCSV(t) {
  const out = []; let row = [], c = '', q = false;
  t = t.replace(/^\uFEFF/, '');
  for (let i = 0; i < t.length; i++) {
    const k = t[i];
    if (q) { if (k === '"') { if (t[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += k; }
    else if (k === '"') q = true;
    else if (k === ',') { row.push(c); c = ''; }
    else if (k === '\n') { row.push(c); out.push(row); row = []; c = ''; }
    else if (k !== '\r') c += k;
  }
  if (c || row.length) { row.push(c); out.push(row); }
  return out;
}

const POI = [['fil', 'future index long'], ['fis', 'future index short'], ['fsl', 'future stock long'], ['fss', 'future stock short'],
  ['icl', 'option index call long'], ['ipl', 'option index put long'], ['ics', 'option index call short'], ['ips', 'option index put short'],
  ['scl', 'option stock call long'], ['spl', 'option stock put long'], ['scs', 'option stock call short'], ['sps', 'option stock put short']];
const NEED = ['fil', 'fis', 'icl', 'ipl', 'ics', 'ips'];
const PEOPLE = ['client', 'dii', 'fii', 'pro'];

function poiAt(A, r, c) {
  const head = A[r], col = {};
  for (const [k, name] of POI) {
    const i = head.findIndex((v, j) => j > c && j < c + 16 && lc(v) === name);
    if (i >= 0) col[k] = i;
  }
  if (NEED.some(k => col[k] == null)) return null;
  const data = {};
  for (let i = r + 1; i < r + 8 && i < A.length; i++) {
    const who = lc(A[i]?.[c]);
    if (!PEOPLE.includes(who)) continue;
    const o = {};
    for (const k in col) { const v = num(A[i][col[k]]); if (v != null) o[k] = v; }
    if (NEED.every(k => o[k] != null)) data[who] = o;
  }
  if (PEOPLE.some(w => !data[w])) return null;
  return { day: parseDate((A[r - 1] || []).slice(c, c + 3).join(' ')), data };
}

// Aapki sheet ke sabse pehle block mein pichhle mahine ka aakhri din bhi hota hai.
function sheetPrevDay(A, firstDay) {
  const r = A.findIndex(x => (x || []).some(v => lc(v) === 'fut index'));
  if (r < 1 || !firstDay) return null;
  const c = A[r].findIndex(v => lc(v) === 'fut index');
  const m = String(A[r - 1]?.[c + 2] ?? '').match(/(\d{1,2})-([A-Za-z]{3})/);
  if (!m || !MON.includes(lc(m[2]))) return null;
  const mon = MON.indexOf(lc(m[2])) + 1, y = +firstDay.slice(0, 4) - (mon > +firstDay.slice(5, 7) ? 1 : 0);
  const day = mk(y, mon, m[1]), data = {};
  if (!day || day >= firstDay) return null;
  let at = r;
  for (const who of PEOPLE) {
    if (lc(A[at]?.[c]) !== 'fut index' || lc(A[at + 1]?.[c]) !== 'oi call' || lc(A[at + 2]?.[c]) !== 'oi put' || lc(A[at - 2]?.[c + 1]) !== who) return null;
    const L = i => num(A[at + i][c + 2]), S = i => num(A[at + i][c + 9]);
    const o = { fil: L(0), fis: S(0), icl: L(1), ics: S(1), ipl: L(2), ips: S(2), fsl: L(3), fss: S(3) };
    if (NEED.some(k => o[k] == null)) return null;
    data[who] = o; at += 8;
  }
  return { day, data };
}

function candlesAt(A, r, c) {
  const head = A[r], f = n => head.findIndex((v, i) => i > c && i < c + 8 && lc(v) === n);
  const I = ['open', 'high', 'low', 'close'].map(f), vi = f('volume');
  if (I.some(i => i < 0)) return {};
  const by = {};
  for (let i = r + 1; i < A.length; i++) {
    const s = String(A[i]?.[c] ?? ''), day = parseDate(s), t = s.match(/(\d{1,2}):(\d\d)/), v = I.map(k => num(A[i]?.[k]));
    if (!day || !t || v.some(x => x == null || x <= 0)) continue;
    (by[day] ??= new Map()).set(p2(t[1]) + ':' + t[2], [...v, vi >= 0 ? num(A[i][vi]) ?? 0 : 0]);
  }
  const out = {};
  for (const day in by) {
    const rows = [...by[day]].map(([t, v]) => [t, ...v]).sort((a, b) => (a[0] < b[0] ? -1 : 1));
    out[day] = { rows, o: rows[0][1], h: Math.max(...rows.map(x => x[2])), l: Math.min(...rows.map(x => x[3])), c: rows.at(-1)[4], last: rows.at(-1)[0] };
  }
  return out;
}

function chainAt(A, r, c) {
  const L = {}, R = {};
  A[r].forEach((v, i) => { const k = lc(v); if (k) (i < c ? L : R)[k] ??= i; });
  const g = (S, ...n) => n.map(x => S[x]).find(x => x != null);
  const I = { co: g(L, 'oi'), cc: g(L, 'chng in oi', 'change in oi'), cv: g(L, 'volume'), ci: g(L, 'iv'), cp: g(L, 'ltp'), po: g(R, 'oi'), pc: g(R, 'chng in oi', 'change in oi'), pv: g(R, 'volume'), pi: g(R, 'iv'), pp: g(R, 'ltp') };
  if (I.co == null || I.po == null) return null;
  const rows = [];
  for (let i = r + 1; i < A.length; i++) {
    const k = num(A[i]?.[c]); if (!(k > 0)) continue;
    const o = { k }; for (const f in I) o[f] = I[f] == null ? 0 : num(A[i][I[f]]) ?? 0;
    rows.push(o);
  }
  return rows.length ? rows.sort((a, b) => a.k - b.k) : null;
}

// Ek sheet mein jo bhi pehchana jaye sab nikalo. chosen = user ki chuni date.
export function readRows(A, name, chosen) {
  const items = [], notes = []; let first = null, last = null;
  const add = (kind, day, data, guessed) => items.push({ kind, day, data, guessed: !!guessed, source: name });
  for (let r = 0; r < A.length; r++) {
    const row = A[r] || [];
    for (let c = 0; c < row.length; c++) {
      const h = lc(row[c]); if (!h) continue;
      if (h === 'client type') {
        const x = poiAt(A, r, c);
        if (x) { add('poi', x.day || chosen, x.data, !x.day); if (x.day) { if (!first || x.day < first) first = x.day; if (!last || x.day > last) last = x.day; } }
      } else if (['timestamp', 'datetime', 'date time', 'date', 'time'].includes(h)) {
        const x = candlesAt(A, r, c);
        for (const d in x) add('candles', d, x[d]);
      } else if (h === 'strike' || h === 'strike price') {
        const rows = chainAt(A, r, c);
        if (rows) {
          if (/bank|fin|mid|sensex/i.test(name)) notes.push('File ke naam se ye Nifty 50 ki option chain nahi lagti. Check karo.');
          add('chain', chosen, { rows, expiry: parseDate(name.replace(/_/g, '-')) }, true);
        }
      } else if (h === 'category') {
        const ni = row.findIndex(v => /^net/.test(lc(v))), di = row.findIndex(v => /^date/.test(lc(v)));
        if (ni < 0) continue;
        const by = {};
        for (let i = r + 1; i < A.length; i++) {
          const k = lc(A[i]?.[c]), who = /^(fii|fpi)/.test(k) ? 'fiiCash' : /^dii/.test(k) ? 'diiCash' : null, v = num(A[i]?.[ni]);
          if (!who || v == null) continue;
          const d = di >= 0 ? parseDate(A[i][di]) : null;
          (by[d || ''] ??= {})[who] = v;
        }
        for (const d in by) add('activity', d || chosen, by[d], !d);
      }
    }
  }
  const pv = sheetPrevDay(A, first);
  if (pv && !items.some(i => i.kind === 'poi' && i.day === pv.day)) add('poi', pv.day, pv.data);
  return { items, notes };
}
