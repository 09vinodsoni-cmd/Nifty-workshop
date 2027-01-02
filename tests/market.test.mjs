import assert from 'node:assert/strict'; import fs from 'node:fs';
globalThis.window = { supabase: { createClient: () => ({}) } };
const m = await import('../js/market.js');
const at = s => m.now(Date.parse(s + '+05:30'));
assert.deepEqual(at('2027-01-04T09:15:00'), { day: '2027-01-04', hm: '09:15', wd: 1 });
assert.equal(m.openNow(at('2027-01-04T09:14:00')), false); assert.equal(m.openNow(at('2027-01-04T15:29:00')), true); assert.equal(m.openNow(at('2027-01-04T15:30:00')), false); assert.equal(m.openNow(at('2027-01-02T11:00:00')), false);
assert.equal(m.chainReady(at('2027-01-02T11:00:00'), '2027-01-01'), true); assert.equal(m.chainReady(at('2027-01-04T10:00:00'), '2027-01-01'), false); assert.equal(m.chainReady(at('2027-01-04T15:50:00'), '2027-01-04'), true); assert.equal(m.chainReady(at('2027-01-04T15:50:00'), '2027-01-01'), false);
assert.deepEqual(m.months('2026-11-15', '2027-01-02'), [['2026-11-15', '2026-11-30'], ['2026-12-01', '2026-12-31'], ['2027-01-01', '2027-01-02']]);
// Function: order ka koi raasta nahi, token bahar nahi jata
const src = fs.readFileSync('supabase/functions/market/index.ts', 'utf8'); assert.ok(!/\/order|gtt/i.test(src)); 
console.log('market: pass');
