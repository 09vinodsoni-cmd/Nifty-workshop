// Saanjhe helpers: text, number aur date ka format.
export const $ = s => document.querySelector(s);
export const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const KIND = { poi: 'Client-wise OI', activity: 'FII/DII activity', chain: 'Option chain', candles: 'Candles' };
const p2 = x => String(x).padStart(2, '0');
export const iso = d => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
export const today = () => iso(new Date());
export const asDate = d => new Date(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8));
export const fd = d => asDate(d).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
export const fs = d => asDate(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
export const n0 = x => x == null ? '–' : Math.round(x).toLocaleString('en-IN');
export const n2 = x => x == null ? '–' : x.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const pm = (x, f = n0) => x == null ? '–' : (x > 0 ? '+' : '') + f(x);
export const sg = (x, f = n0) => x == null ? '–' : `<span class="${x < 0 ? 'dn' : 'up'}">${pm(x, f)}</span>`;
// 5,24,386 -> 5.24 L
export const lk = x => { const a = Math.abs(x), s = x < 0 ? '-' : ''; return a >= 1e7 ? s + (a / 1e7).toFixed(2) + ' Cr' : a >= 1e5 ? s + (a / 1e5).toFixed(2) + ' L' : a >= 1e3 ? s + (a / 1e3).toFixed(1) + 'k' : s + Math.round(a); };
export const nice = e => /fetch|network/i.test(e.message) ? 'Internet ya Supabase se connection nahi hua. Dobara try karo.' : e.message;
let tt;
export function toast(t) { $('#toast').textContent = t; $('#toast').hidden = false; clearTimeout(tt); tt = setTimeout(() => { $('#toast').hidden = true; }, 5000); }
