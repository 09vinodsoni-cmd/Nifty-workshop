import assert from 'node:assert/strict';
import { group, weekOf, untouched, fiiRecord } from '../js/context.js';
const px = { '2026-12-31': { o: 1, h: 5, l: 1, c: 4 }, '2027-01-01': { o: 4, h: 9, l: 3, c: 8 }, '2027-01-04': { o: 8, h: 8, l: 2, c: 2 } };
assert.equal(weekOf('2027-01-01'), '2026-12-28');
assert.deepEqual(group(px, weekOf).map(x => [x.open, x.high, x.low, x.close, x.din]), [[1, 9, 1, 8, 2], [8, 8, 2, 2, 1]]);
assert.deepEqual(untouched(px), { upar: [{ din: '2027-01-04', level: 8 }, { din: '2027-01-01', level: 9 }], neeche: [{ din: '2027-01-04', level: 2 }, { din: '2026-12-31', level: 1 }] });
const q = icl => ({ fii: { icl, ics: 0, ipl: 0, ips: 0 } });
assert.deepEqual(fiiRecord(['a', 'b', 'c'], { a: q(1), b: q(5) }, { b: { c: 10 }, c: { c: 12 } }), { din: 1, sahi: 1 });
console.log('context: sab theek');
