import assert from 'node:assert/strict';
import * as b from '../js/bars.js';
const px = { '2026-12-31': { o: 1, h: 5, l: 1, c: 4 }, '2027-01-01': { o: 4, h: 9, l: 3, c: 8 }, '2027-01-04': { o: 8, h: 8, l: 2, c: 2 } };
assert.deepEqual(b.longBars(px, 'W').map(x => [b.dayOf(x.time), x.open, x.high, x.low, x.close]), [['2026-12-31', 1, 9, 1, 8], ['2027-01-04', 8, 8, 2, 2]]);
assert.deepEqual(b.longBars(px, 'M').map(x => [b.dayOf(x.time), x.close]), [['2026-12-31', 4], ['2027-01-01', 2]]);
const day = Array.from({ length: 375 }, (_, i) => { const t = 555 + i; return [String(t / 60 | 0).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0'), 100 + i, 101 + i, 99 + i, 100.5 + i, 10]; }), D = { '2026-12-31': day, '2027-01-01': day };
for (const [tf, n] of [['1', 375], ['3', 125], ['5', 75], ['15', 25], ['30', 13], ['60', 7]]) { const B = b.minuteBars(D, tf); assert.equal(B.length, n * 2, tf); assert.equal(B.reduce((s, x) => s + x.volume, 0), 7500); assert.ok(B.every((x, i) => !i || x.time > B[i - 1].time)); assert.equal(new Date(B[0].time * 1000).toISOString().slice(11, 16), '09:15'); }
const B5 = b.minuteBars(D, '5'), B1 = b.minuteBars(D, '1');
for (const i of [-3, 0, 40, 149, 155]) assert.equal(b.toIndex(B5, b.toTime(B5, i, 300), 300), i); assert.equal(b.toIndex(B5, B1[7].time, 300), 1);
assert.equal(b.ema([1, 2, 3, 4].map((c, i) => ({ time: i, close: c })), 2).at(-1).value.toFixed(3), '3.500');
const v = b.vwap(B5); assert.equal(v[75].value, v[0].value, 'VWAP roz naya');
// live: usi bar mein, phir nayi bar, phir naya din / hafta / mahina
const L = B5.slice(0, 1), t0 = L[0].time; b.tick(L, 200, t0 + 299, '5'); assert.equal(L.length, 1); assert.equal(L[0].high, 200); b.tick(L, 201, t0 + 300, '5'); assert.equal(L.length, 2); assert.equal(L[1].time, t0 + 300);
const d = b.longBars(px, 'D'), w = b.longBars(px, 'W'), m = b.longBars(px, 'M'), at = x => b.dayT(x) + 36000; b.tick(d, 10, at('2027-01-04'), 'D'); assert.equal(d.length, 3); b.tick(d, 10, at('2027-01-05'), 'D'); assert.equal(d.length, 4);
b.tick(w, 10, at('2027-01-08'), 'W'); assert.equal(w.length, 2); b.tick(w, 10, at('2027-01-11'), 'W'); assert.equal(w.length, 3); b.tick(m, 10, at('2027-01-29'), 'M'); assert.equal(m.length, 2); b.tick(m, 10, at('2027-02-01'), 'M'); assert.equal(m.length, 3);
console.log('bars: sab theek');
