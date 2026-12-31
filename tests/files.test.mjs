import { readdirSync, statSync } from 'node:fs';
import assert from 'node:assert/strict';
for (const d of ['.', 'js', 'vendor', 'icons', 'supabase']) for (const f of readdirSync(d)) { const s = statSync(`${d}/${f}`); if (s.isFile() && f !== '.nojekyll') assert.ok(s.size > 0, `${d}/${f} khaali hai`); }
console.log('files: koi khaali nahi');
