import assert from 'node:assert/strict';
import * as m from '../js/meter.js';
import { group, weekOf, streak, turns } from '../js/context.js';
assert.equal(m.outcome(10000, 10031), 'up'); assert.equal(m.outcome(10000, 10030), 'range'); assert.equal(m.outcome(10000, 9969), 'down');
assert.equal(new Date(m.lockAt('2026-12-31')).toISOString(), '2027-01-01T03:45:00.000Z'); assert.equal(new Date(m.lockAt('2027-01-01')).toISOString(), '2027-01-04T03:45:00.000Z');
const px = { '2026-12-24': { h: 11, l: 9, c: 10000 }, '2026-12-28': { h: 1, l: 0, c: 10100 }, '2027-01-08': { h: 1, l: 0, c: 10200 } };
assert.equal(m.nextDay('2026-12-24', px), '2026-12-28'); assert.equal(m.nextDay('2026-12-28', px), null);
const e = { day: '2026-12-24', dir: 'up', pct: 40, saved_at: '2026-12-28T03:44:00Z' };
assert.equal(m.result(e, px).ok, true); assert.equal(m.result(e, px).late, false); assert.equal(m.result({ ...e, saved_at: '2026-12-28T03:45:00Z' }, px).late, true);
// meter: jod 100, aur aage ka data kabhi asar na kare
const P = {}, O = {}; let c = 25000; const q = (x, t = 1e6) => { const z = { fil: 0, fis: 0, icl: 0, ics: 0, ipl: 0, ips: 0 }; return { fii: { ...z, icl: x }, client: { ...z, icl: t }, pro: z, dii: z }; };
const D = []; for (let t = Date.UTC(2026, 0, 1); D.length < 120; t += 864e5) if (new Date(t).getUTCDay() % 6) D.push(new Date(t).toISOString().slice(0, 10));
let x = 0; D.forEach((d, i) => { const up = i % 2 === 0; c *= i && (i - 1) % 2 === 0 ? 1.01 : 0.99; O[d] = { o: c, h: c + 50, l: c - 50, c }; x += up ? 500 : -500; P[d] = q(x + 5000); });
const a = m.chances(D[100], P, O), Pc = {}, Oc = {}; D.slice(0, 101).forEach(d => { Pc[d] = P[d]; Oc[d] = O[d]; });
assert.deepEqual(a, m.chances(D[100], Pc, Oc)); assert.ok(Math.abs(a.p.up + a.p.down + a.p.range - 1) < 1e-9); assert.ok(a.p.up > .6, 'signal seekha ' + a.p.up); assert.ok(m.chances(D[101], P, O).p.down > .6);
const few = m.chances(D[5], P, O); assert.ok(Math.max(...Object.values(few.p)) < .6, 'kam data par bada % nahi');
// calibration: 60% bola, 30% sahi -> neeche khinche
const L = D.slice(0, 40).map((d, i) => ({ day: d, dir: i % 10 < 3 ? m.outcome(O[d].c, O[D[i + 1]].c) : 'range', pct: 60, saved_at: d + 'T12:00:00Z' })), rec = m.record(L, O);
assert.equal(rec.n, 40); assert.equal(rec.ok, 12); const z = m.confidence('up', a, rec); assert.ok(z.shift < -10 && z.pct < z.raw);
assert.equal(m.pnl({ entry: 120, exit: 150, side: 'buy', qty: 75, charges: 50 }), 2200); assert.equal(m.rr({ entry: 120, exit: 150, sl: 100, side: 'buy', qty: 75, charges: 0 }), 1.5); assert.equal(m.pnl({ entry: 1, exit: null }), null);
const g = group({ '2026-12-04': { o: 1, h: 1, l: 1, c: 100 }, '2026-12-11': { o: 1, h: 1, l: 1, c: 90 }, '2026-12-18': { o: 1, h: 1, l: 1, c: 80 } }, weekOf); assert.match(streak(g), /lagatar 2 neeche/);
assert.equal(turns([['09:15', 5, 9, 4, 5], ['14:30', 5, 6, 1, 6]], { h: 9, l: 1, c: 6 }).low_kab, '14:30');
console.log('meter: sab theek');
