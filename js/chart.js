// Nifty chart: Lightweight Charts + apne drawing tools.
import * as st from './store.js';
import { pivots, FIB } from './calc.js';
import { TF, intraday, secs, dayT, dayOf, minuteBars, longBars, ema, vwap, toIndex, toTime, tick } from './bars.js';
import { $, esc, n0, n2, pm, nice, toast } from './ui.js';

const SYM = 'NIFTY50', TOOLS = [['cursor', 'Select', 'M6 3l12 9-5.5 1L16 20l-2.5 1-3-6.5L6 18z'], ['trend', 'Trendline', 'M5 19L19 5M5 19h.01M19 5h.01'], ['ray', 'Ray', 'M4 18l16-11M4 18h.01M12 12.500h.01'], ['hline', 'Horizontal line', 'M3 12h18M12 12h.01'], ['vline', 'Vertical line', 'M12 3v18M12 12h.01'], ['fib', 'Fib', 'M4 5h16M4 10h16M4 14h16M4 19h16'], ['rect', 'Box', 'M4 7h16v10H4z'], ['measure', 'Napna', 'M4 17L17 4l3 3L7 20zM8 13l2 2M11 10l2 2M14 7l2 2'], ['text', 'Text', 'M5 6h14M12 6v13']];
const COLORS = ['#2f86e0', '#e0752a', '#1f9d78', '#d0443e', '#8a6be8', '#8b9691'];
const NEED = { trend: 2, ray: 2, fib: 2, rect: 2, measure: 2, hline: 1, vline: 1, text: 1 };
const DEF = { tf: '5', cpr: true, pd: true, ema20: true, ema50: false, vwap: false, vol: true, exp: true, magnet: true };
const C = { on: false, B: [], min: new Map(), days: [], px: {}, tool: 'cursor', D: [], sel: null, tmp: null, hist: [], color: COLORS[0], exp: null, s: { ...DEF } };
try { Object.assign(C.s, JSON.parse(localStorage.getItem('nw-chart')) || {}); } catch { /* pehli baar */ }
const keepS = () => { try { localStorage.setItem('nw-chart', JSON.stringify(C.s)); } catch { /* private */ } };
let LC, chart, main, vol, lines = {}, raf = 0, key = '', drag = null, saveT, token = 0, loading = false;
const lib = () => LC ? Promise.resolve(LC) : new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'vendor/lightweight-charts.js'; s.onload = () => ok(LC = window.LightweightCharts); s.onerror = () => no(new Error('Chart load nahi hua')); document.head.append(s); });
const css = v => { const e = document.createElement('i'); e.style.color = `var(--${v})`; document.body.append(e); const c = getComputedStyle(e).color; e.remove(); return c; };

export function html() {
  const t = (k, n) => `<button data-c="tog" data-v="${k}" aria-pressed="${!!C.s[k]}">${n}</button>`;
  return `<div class="chartpage"><div class="cbar"><div class="seg" role="group" aria-label="Timeframe">${TF.map(([k, n]) => `<button data-c="tf" data-v="${k}" aria-pressed="${k === C.s.tf}">${n}</button>`).join('')}</div>
  <details class="menu"><summary>Indicators</summary><div>${t('cpr', 'CPR + Pivot')}${t('pd', 'Pichhle din ka high/low')}${t('ema20', 'EMA 20')}${t('ema50', 'EMA 50')}${t('vwap', 'VWAP')}${t('vol', 'Volume')}${t('exp', 'Meri expectation ke level')}</div></details></div>
  <div class="crow"><div class="tools" role="toolbar" aria-label="Drawing tools">${TOOLS.map(([k, n, p]) => `<button data-c="tool" data-v="${k}" title="${n}" aria-label="${n}" aria-pressed="${k === C.tool}"><svg viewBox="0 0 24 24"><path d="${p}"/></svg></button>`).join('')}<button data-c="tog" data-v="magnet" title="Magnet: candle ke high/low se chipke" aria-label="Magnet" aria-pressed="${!!C.s.magnet}"><svg viewBox="0 0 24 24"><path d="M6 4v8a6 6 0 0 0 12 0V4h-4v8a2 2 0 0 1-4 0V4zM6 8h4M14 8h4"/></svg></button><button data-c="undo" title="Undo" aria-label="Undo"><svg viewBox="0 0 24 24"><path d="M9 7L4 12l5 5M4 12h10a5 5 0 0 1 0 10h-2"/></svg></button><button data-c="clear" title="Saari drawings hatao" aria-label="Saari drawings hatao"><svg viewBox="0 0 24 24"><path d="M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13"/></svg></button></div>
  <div class="cwrap"><div id="lc"></div><svg id="ov"></svg><div id="cinfo"></div><div id="cedit" hidden></div><p id="cmsg"></p></div></div>
  <p class="mut cfoot"><span id="cstat"></span> Chart library: <a href="https://www.tradingview.com/" target="_blank" rel="noopener">TradingView Lightweight Charts™</a></p></div>`;
}
export async function mount(list, exp) {
  const my = ++token; C.exp = exp; C.on = true; C.days = [...new Set(list.filter(x => x.kind === 'candles').map(x => x.day))].sort();
  if (!C.days.length) { $('#cmsg').textContent = 'Abhi candles nahi hain. Data section mein candles ki CSV ya apni Excel sheet daalo.'; return; }
  $('#cmsg').textContent = 'Chart khul raha hai…';
  try {
    const [, px] = await Promise.all([lib(), (async () => { const o = {}; for (let i = 0; i < C.days.length; i += 150) Object.assign(o, await st.ohlc(C.days.slice(i, i + 150))); return o; })(), loadDraws()]);
    if (my !== token || !$('#lc')) return; C.px = px; build(); await setTF(C.s.tf);
  } catch (e) { if ($('#cmsg')) $('#cmsg').textContent = nice(e); }
}
export function unmount() { if (!C.on) return; C.on = false; C.ask = null; token++; cancelAnimationFrame(raf); chart?.remove(); chart = main = vol = null; lines = {}; key = ''; drag = null; C.tmp = null; }
function build() {
  const ink = css('ink'), mut = css('mut'), line = css('line'), up = css('up'), dn = css('dn');
  chart?.remove(); lines = {};
  chart = LC.createChart($('#lc'), { autoSize: true, layout: { background: { color: 'transparent' }, textColor: mut, attributionLogo: true, fontFamily: getComputedStyle(document.body).fontFamily }, grid: { vertLines: { color: line }, horzLines: { color: line } }, crosshair: { mode: LC.CrosshairMode.Normal }, rightPriceScale: { borderColor: line }, timeScale: { borderColor: line, rightOffset: 8 }, localization: { locale: 'en-IN', priceFormatter: n2 } });
  main = chart.addSeries(LC.CandlestickSeries, { upColor: up, downColor: dn, wickUpColor: up, wickDownColor: dn, borderVisible: false }); main.priceScale().applyOptions({ scaleMargins: { top: .08, bottom: .18 } });
  vol = chart.addSeries(LC.HistogramSeries, { priceScaleId: 'vol', priceFormat: { type: 'volume' }, color: mut, lastValueVisible: false, priceLineVisible: false }); chart.priceScale('vol').applyOptions({ scaleMargins: { top: .86, bottom: 0 } });
  for (const [k, c] of [['ema20', '#2f86e0'], ['ema50', '#e0752a'], ['vwap', '#8a6be8']]) lines[k] = chart.addSeries(LC.LineSeries, { color: c, lineWidth: 2, lastValueVisible: false, priceLineVisible: false, crosshairMarkerVisible: false });
  chart.subscribeCrosshairMove(p => info(p.seriesData?.get(main), p.time)); chart.timeScale().subscribeVisibleLogicalRangeChange(r => { if (r && r.from < 15) older(); });
  C.ink = ink; cancelAnimationFrame(raf); const loop = () => { if (!C.on) return; const r = chart.timeScale().getVisibleLogicalRange(), k = r ? [r.from, r.to, main.priceToCoordinate(C.B.at(-1)?.close), main.coordinateToPrice(0), chart.timeScale().width(), $('#lc')?.clientHeight].join() : ''; if (k !== key) { key = k; paint(); } raf = requestAnimationFrame(loop); }; loop();
}
const vals = b => b && b.open != null ? b : null;
function info(b, time) {
  const el = $('#cinfo'); if (!el) return; b = vals(b) || C.B.at(-1); if (!b) { el.textContent = ''; return; } const i = C.B.findIndex(x => x.time === (time ?? b.time)), p = C.B[i - 1]?.close, d = p ? b.close - p : null, t = new Date((time ?? b.time) * 1000);
  el.innerHTML = `<b>NIFTY 50</b> <span>${t.toLocaleString('en-IN', { timeZone: 'UTC', day: 'numeric', month: 'short', year: '2-digit', ...(intraday(C.s.tf) ? { hour: '2-digit', minute: '2-digit', hour12: false } : {}) })}</span> <span>O ${n2(b.open)}</span> <span>H ${n2(b.high)}</span> <span>L ${n2(b.low)}</span> <span>C ${n2(b.close)}</span>${d == null ? '' : ` <span class="${d < 0 ? 'dn' : 'up'}">${pm(d, n2)} (${pm(d / p * 100, n2)}%)</span>`}`;
}
// ---------- data
const page = tf => tf === '1' ? 4 : tf === '3' ? 8 : tf === '5' ? 10 : 40;
async function fetchDays(d) { const need = d.filter(x => !C.min.has(x)); for (let i = 0; i < need.length; i += 20) { const part = need.slice(i, i + 20), r = await st.many('candles', part); for (const x of part) C.min.set(x, r[x]?.rows || []); } }
async function setTF(tf) {
  const my = token, seq = C.seq = (C.seq || 0) + 1; C.s.tf = tf; keepS();
  if (intraday(tf)) { C.shown = C.days.slice(-page(tf)); $('#cmsg').textContent = 'Candles aa rahi hain…'; await fetchDays(C.shown); if (my !== token || seq !== C.seq) return; }
  fill(); $('#cmsg').textContent = ''; chart.timeScale().applyOptions({ timeVisible: intraday(tf), secondsVisible: false });
  const n = C.B.length; chart.timeScale().setVisibleLogicalRange({ from: Math.max(-2, n - (innerWidth < 800 ? 60 : 130)), to: n + 8 }); info();
  C.short = !intraday(tf) && n < 20; stat();
}
async function older() {
  if (loading || !intraday(C.s.tf) || !C.shown || C.shown[0] === C.days[0]) return; loading = true; const my = token, seq = C.seq;
  try { const i = C.days.indexOf(C.shown[0]), more = C.days.slice(Math.max(0, i - page(C.s.tf)), i); await fetchDays(more); if (my !== token || seq !== C.seq) return; const n = C.B.length, r = chart.timeScale().getVisibleLogicalRange(); C.shown = [...more, ...C.shown]; fill(); const add = C.B.length - n; chart.timeScale().setVisibleLogicalRange({ from: r.from + add, to: r.to + add }); } catch (e) { toast(nice(e)); } finally { loading = false; }
}
function fill() {
  const tf = C.s.tf; C.B = intraday(tf) ? minuteBars(Object.fromEntries(C.shown.map(d => [d, C.min.get(d) || []])), tf) : longBars(C.px, tf);
  main.setData(C.B); study(); key = '';
}
function study() {
  const i = intraday(C.s.tf), up = css('up').replace('rgb(', 'rgba(').replace(')', ', .4)'), dn = css('dn').replace('rgb(', 'rgba(').replace(')', ', .4)');
  vol.setData(C.s.vol && i ? C.B.filter(b => b.volume).map(b => ({ time: b.time, value: b.volume, color: b.close >= b.open ? up : dn })) : []);
  lines.ema20.setData(C.s.ema20 ? ema(C.B, 20) : []); lines.ema50.setData(C.s.ema50 ? ema(C.B, 50) : []); lines.vwap.setData(C.s.vwap && i ? vwap(C.B) : []);
}
function stat() { const e = $('#cstat'); if (e && C.B.length) e.textContent = (C.note || `Candles ${dayOf(C.B.at(-1).time)} tak.`) + (C.short ? ' Data section se purani candles laoge to ye chart lamba hoga.' : ''); }
export function note(t) { C.note = t; stat(); }
// Aaj ki poori candles Upstox se. Jahan dekh rahe ho wahin raho.
export function today(day, x) {
  if (!C.on || !main || !C.B.length) return; if (day < C.days.at(-1)) return;
  if (!C.days.includes(day)) { C.days.push(day); C.shown?.push(day); } C.min.set(day, x.rows); C.px[day] = { o: x.o, h: x.h, l: x.l, c: x.c };
  const n = C.B.length, r = chart.timeScale().getVisibleLogicalRange(), end = r && r.to >= n - 1; fill(); const add = end ? C.B.length - n : 0;
  if (r) chart.timeScale().setVisibleLogicalRange({ from: r.from + add, to: r.to + add }); info(); stat();
}
export function live(price, time) { if (!C.on || !main || !C.B.length) return; const d = dayOf(time), x = C.px[d]; if (x) { x.h = Math.max(x.h, price); x.l = Math.min(x.l, price); x.c = price; } const b = tick(C.B, price, time, C.s.tf); main.update(b); info(); key = ''; }

// ---------- drawings
const step = () => secs(C.s.tf), X = t => chart.timeScale().logicalToCoordinate(toIndex(C.B, t, step())), Y = v => main.priceToCoordinate(v);
async function loadDraws() {
  let loc = null; try { loc = JSON.parse(localStorage.getItem('nw-draw')); } catch { /* nahi hai */ }
  try { const r = await st.draws(SYM); C.D = r || loc || []; C.cloudOk = st.cloud; } catch { C.D = loc || []; C.cloudOk = false; }
  C.D = C.D.filter(d => NEED[d?.type] && Array.isArray(d.p) && d.p.length === NEED[d.type] && d.p.every(p => Number.isFinite(p.t) && Number.isFinite(p.v))); C.hist = [];
}
function persist() {
  try { localStorage.setItem('nw-draw', JSON.stringify(C.D)); } catch { /* private */ } if (!C.cloudOk) return;
  clearTimeout(saveT); saveT = setTimeout(() => st.putDraws(SYM, C.D).catch(() => toast('Drawing cloud mein save nahi hui, is device par hai.')), 700);
}
const mark = () => { C.hist.push(JSON.stringify(C.D)); if (C.hist.length > 40) C.hist.shift(); };
function shape(d, on) {
  const [a, b] = d.p, w = chart.timeScale().width(), h = $('#lc').clientHeight - chart.timeScale().height(), x1 = X(a.t), y1 = Y(a.v), x2 = b && X(b.t), y2 = b && Y(b.v); if (x1 == null || y1 == null || (b && (x2 == null || y2 == null))) return '';
  const c = COLORS.includes(d.color) ? d.color : COLORS[0], L = (x, y, X2, Y2, e = '') => `<line x1="${x}" y1="${y}" x2="${X2}" y2="${Y2}" stroke="${c}" stroke-width="2" ${e}/><line class="grab" x1="${x}" y1="${y}" x2="${X2}" y2="${Y2}"/>`, T = (x, y, t, an = 'start') => `<text x="${x}" y="${y}" fill="${c}" text-anchor="${an}">${esc(t)}</text>`; let s = '';
  if (d.type === 'trend') s = L(x1, y1, x2, y2);
  else if (d.type === 'ray') { const k = x2 === x1 ? null : (y2 - y1) / (x2 - x1), e = x2 >= x1 ? w : 0; s = k == null ? L(x1, y1, x2, y2 > y1 ? h : 0) : L(x1, y1, e, y1 + k * (e - x1)); }
  else if (d.type === 'hline') s = L(0, y1, w, y1) + T(w - 6, y1 - 6, n2(a.v), 'end');
  else if (d.type === 'vline') s = L(x1, 0, x1, h);
  else if (d.type === 'text') s = `<text class="grabt" x="${x1}" y="${y1}" fill="${c}" font-size="15" font-weight="600">${esc(d.text || '')}</text>`;
  else if (d.type === 'rect') s = `<rect class="grabf" x="${Math.min(x1, x2)}" y="${Math.min(y1, y2)}" width="${Math.abs(x2 - x1)}" height="${Math.abs(y2 - y1)}" fill="${c}" fill-opacity=".14" stroke="${c}" stroke-width="1.5"/>`;
  else if (d.type === 'fib') { const l = Math.min(x1, x2), r = Math.max(x1, x2, l + 60); s = L(x1, y1, x2, y2, 'stroke-dasharray="4 4" opacity=".6"') + [0, ...FIB, 1].map(f => { const v = b.v + (a.v - b.v) * f, y = Y(v); return y == null ? '' : L(l, y, r, y) + T(r + 5, y + 4, `${(f * 100).toFixed(1)}%  ${n0(v)}`); }).join(''); }
  else if (d.type === 'measure') { const df = b.v - a.v, n = Math.round(toIndex(C.B, b.t, step()) - toIndex(C.B, a.t, step())); s = `<rect class="grabf" x="${Math.min(x1, x2)}" y="${Math.min(y1, y2)}" width="${Math.abs(x2 - x1)}" height="${Math.abs(y2 - y1)}" fill="${df < 0 ? 'var(--dn)' : 'var(--up)'}" fill-opacity=".16"/>` + `<text x="${(x1 + x2) / 2}" y="${Math.min(y1, y2) - 8}" fill="var(--ink)" text-anchor="middle" font-weight="600">${pm(df, n2)} (${pm(df / a.v * 100, n2)}%), ${n} bars</text>`; }
  return `<g data-id="${esc(d.id)}">${s}${on ? d.p.map((p, i) => `<circle class="hnd" data-h="${i}" cx="${X(p.t)}" cy="${Y(p.v)}" r="7" fill="var(--bg)" stroke="${c}" stroke-width="2"/>`).join('') : ''}</g>`;
}
function autos() {
  const w = chart.timeScale().width(); let s = ''; const seg = (x1, x2, v, c, t, dash) => { const y = Y(v); if (y == null || x2 < 0 || x1 > w) return ''; return `<line x1="${Math.max(0, x1)}" y1="${y}" x2="${Math.min(w, x2)}" y2="${y}" stroke="${c}" stroke-width="1.5"${dash ? ' stroke-dasharray="5 4"' : ''}/>${t ? `<text class="al" x="${Math.min(w, x2) - 4}" y="${y - 4}" fill="${c}" text-anchor="end">${t}</text>` : ''}`; };
  if (intraday(C.s.tf) && (C.s.cpr || C.s.pd)) {
    const r = chart.timeScale().getVisibleLogicalRange(), first = {}, last = {}; C.B.forEach((b, i) => { const d = dayOf(b.time); first[d] ??= i; last[d] = i; }); const D = Object.keys(first), sp = X(C.B[1]?.time) - X(C.B[0].time) || 6, lastD = D.at(-1);
    for (const d of [...D, 'next']) {
      const nx = d === 'next', pd = nx ? lastD : C.days[C.days.indexOf(d) - 1], o = C.px[pd]; if (!o) continue; if (!nx && r && (last[d] < r.from || first[d] > r.to)) continue;
      const x1 = nx ? X(C.B.at(-1).time) + sp / 2 : X(C.B[first[d]].time) - sp / 2, x2 = nx ? w : X(C.B[last[d]].time) + sp / 2, p = pivots(o), lab = nx || (d === lastD && w - x2 < 70);
      if (C.s.cpr) { const a = Y(p.top), b = Y(p.bot); if (a != null && b != null && x2 > 0 && x1 < w) s += `<rect x="${Math.max(0, x1)}" y="${a}" width="${Math.max(0, Math.min(w, x2) - Math.max(0, x1))}" height="${Math.max(1, b - a)}" fill="#8a6be8" fill-opacity=".18"/>`; s += seg(x1, x2, p.p, '#8a6be8', nx ? 'Pivot' : '') + seg(x1, x2, p.r1, 'var(--mut)', nx ? 'R1' : '', 1) + seg(x1, x2, p.s1, 'var(--mut)', nx ? 'S1' : '', 1); }
      if (C.s.pd) s += seg(x1, x2, o.h, 'var(--up)', nx ? 'PDH' : '', 1) + seg(x1, x2, o.l, 'var(--dn)', nx ? 'PDL' : '', 1);
    }
  }
  if (C.s.exp && C.exp) for (const [k, t] of [['sup', 'Mera support'], ['res', 'Mera resistance']]) if (C.exp[k]) { const y = Y(+C.exp[k]); s += seg(0, w, +C.exp[k], '#e0752a', ''); if (y != null) s += `<text x="8" y="${y - 5}" fill="#e0752a">${t} ${n0(+C.exp[k])}</text>`; }
  return s;
}
function paint() {
  const o = $('#ov'); if (!o || !chart || !C.B.length) return; const w = chart.timeScale().width(), h = $('#lc').clientHeight - chart.timeScale().height(); o.setAttribute('width', w); o.setAttribute('height', h); o.classList.toggle('drawing', C.tool !== 'cursor');
  o.innerHTML = autos() + C.D.map(d => shape(d, d.id === C.sel)).join('') + (C.tmp ? shape(C.tmp, true) : ''); edit();
}
function edit() {
  const el = $('#cedit'), d = C.D.find(x => x.id === C.sel); if (!el || C.ask) return; el.hidden = !d; if (!d || el.dataset.id === d.id + d.color) return; el.dataset.id = d.id + d.color;
  el.innerHTML = `${COLORS.map(c => `<button class="dot" data-c="color" data-v="${c}" style="--c:${c}" aria-label="Rang" aria-pressed="${c === d.color}"></button>`).join('')}${d.type === 'text' ? '<button data-c="retext">Text badlo</button>' : ''}<button data-c="del">Hatao</button>`;
}
function point(e) {
  const r = $('#ov').getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, i = Math.round(chart.timeScale().coordinateToLogical(x)); let v = main.coordinateToPrice(y); const b = C.B[i];
  if (C.s.magnet && b) { let best = 10; for (const k of ['open', 'high', 'low', 'close']) { const q = Math.abs(Y(b[k]) - y); if (q < best) { best = q; v = b[k]; } } } return { t: toTime(C.B, i, step()), v: Math.round(v * 100) / 100 };
}
function ask(d, done) {
  const el = $('#cedit'); el.hidden = false; el.dataset.id = ''; el.innerHTML = `<form id="ctext"><input id="ctx" maxlength="80" aria-label="Text" value="${esc(d.text || '')}" placeholder="Kya likhna hai"><button class="go">OK</button></form>`; $('#ctx').focus(); C.ask = done;
}
function finish(d) { mark(); C.D.push(d); C.tmp = null; C.sel = d.id; setTool('cursor'); persist(); paint(); }
function setTool(t) { C.ask = null; C.tool = t; C.tmp = null; drag = null; document.querySelectorAll('[data-c=tool]').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === t)); if (t !== 'cursor') C.sel = null; key = ''; paint(); }
document.addEventListener('pointerdown', e => {
  if (!C.on || !chart || !e.target.closest?.('#ov')) return; const o = $('#ov');
  if (C.tool !== 'cursor') {
    e.preventDefault(); const p = point(e), n = NEED[C.tool];
    if (C.tmp) { C.tmp.p[1] = p; drag = null; return finish(C.tmp); }
    const d = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), type: C.tool, color: C.color, p: n === 2 ? [p, { ...p }] : [p] };
    if (C.tool === 'text') { C.tool = 'cursor'; return ask(d, t => { if (t) finish({ ...d, text: t }); else setTool('cursor'); }); }
    if (n === 1) return finish(d); C.tmp = d; drag = { make: true, x: e.clientX, y: e.clientY }; o.setPointerCapture(e.pointerId); paint(); return;
  }
  const g = e.target.closest('g[data-id]'); if (!g) return; e.preventDefault(); const d = C.D.find(x => x.id === g.dataset.id); C.sel = d.id; drag = { d, h: e.target.dataset.h, at: point(e), from: structuredClone(d.p), i: d.p.map(p => toIndex(C.B, p.t, step())), first: true }; o.setPointerCapture(e.pointerId); paint();
});
document.addEventListener('pointermove', e => {
  if (!C.on || !chart) return; if (C.tmp && e.target.closest?.('#ov')) { C.tmp.p[1] = point(e); return paint(); } if (!drag?.d) return;
  const p = point(e); if (drag.first) { if (p.t === drag.at.t && p.v === drag.at.v) return; mark(); drag.first = false; }
  if (drag.h != null) drag.d.p[+drag.h] = p; else { const di = toIndex(C.B, p.t, step()) - toIndex(C.B, drag.at.t, step()), dv = p.v - drag.at.v; drag.d.p = drag.from.map((q, k) => ({ t: di ? toTime(C.B, drag.i[k] + di, step()) : q.t, v: Math.round((q.v + dv) * 100) / 100 })); } paint();
});
document.addEventListener('pointerup', e => { if (!drag) return; if (drag.make) { const far = Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 12; drag = null; if (far && C.tmp) finish(C.tmp); return; } if (!drag.first) persist(); drag = null; });
document.addEventListener('pointercancel', () => { drag = null; });
document.addEventListener('pointerdown', e => { if (C.on && C.sel && C.tool === 'cursor' && e.target.closest?.('#lc')) { C.sel = null; paint(); } });
document.addEventListener('keydown', e => { if (!C.on || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return; if (e.key === 'Escape') { C.sel = null; setTool('cursor'); } if ((e.key === 'Delete' || e.key === 'Backspace') && C.sel) { e.preventDefault(); drop(); } if ((e.ctrlKey || e.metaKey) && e.key === 'z') { e.preventDefault(); undo(); } });
const drop = () => { mark(); C.D = C.D.filter(d => d.id !== C.sel); C.sel = null; persist(); paint(); }, undo = () => { if (C.tmp) return setTool('cursor'); const h = C.hist.pop(); if (!h) return toast('Undo ke liye kuch nahi hai.'); C.D = JSON.parse(h); C.sel = null; persist(); paint(); };
export async function click(b) {
  const { c, v } = b.dataset; if (!chart) return;
  if (c === 'tf') { document.querySelectorAll('[data-c=tf]').forEach(x => x.setAttribute('aria-pressed', x === b)); await setTF(v); }
  else if (c === 'tool') setTool(v); else if (c === 'undo') undo(); else if (c === 'del') drop();
  else if (c === 'tog') { C.s[v] = !C.s[v]; b.setAttribute('aria-pressed', C.s[v]); keepS(); study(); paint(); }
  else if (c === 'color') { const d = C.D.find(x => x.id === C.sel); mark(); d.color = C.color = v; persist(); paint(); }
  else if (c === 'retext') { const d = C.D.find(x => x.id === C.sel); ask(d, t => { if (t) { mark(); d.text = t; persist(); } paint(); }); }
  else if (c === 'clear') { if (!C.D.length) return toast('Koi drawing nahi hai.'); mark(); C.D = []; C.sel = null; persist(); paint(); toast('Saari drawings hata di. Undo se wapas aa jayengi.'); }
}
export function submit(f) { if (f.id !== 'ctext') return false; const t = $('#ctx').value.trim(), g = C.ask; C.ask = null; $('#cedit').hidden = true; g?.(t); return true; }
matchMedia('(prefers-color-scheme:dark)').addEventListener('change', () => { if (C.on && chart) { const r = chart.timeScale().getVisibleLogicalRange(); build(); fill(); chart.timeScale().applyOptions({ timeVisible: intraday(C.s.tf) }); if (r) chart.timeScale().setVisibleLogicalRange(r); } });
