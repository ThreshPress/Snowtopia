// Which line of ours is a problem note about? It says something like "app.js:1:234567", a place in the joined-up file.
//   npm run build:web && node tools/where.mjs 1:234567 1:99887
// Only right for the version the note came from: `git checkout` that one first if it's an older one.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../server/pack.js';

const f = path.join(ROOT, 'dist/app.js.map'); if (!fs.existsSync(f) || process.argv.length < 3) { console.error('npm run build:web, then: node tools/where.mjs 1:234567'); process.exit(1); }
const m = JSON.parse(fs.readFileSync(f, 'utf8')), ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const want = process.argv.slice(2).map((a) => { const q = a.split(':').map(Number).slice(-2); return { a, l: q[0], c: q[1], best: null }; }); let src = 0, sl = 0, sc = 0, nm = 0;
m.mappings.split(';').forEach((row, li) => { let col = 0; for (const seg of row.split(',')) { if (!seg) continue; const v = []; let n = 0, sh = 0; for (const ch of seg) { const d = ABC.indexOf(ch); n |= (d & 31) << sh; if (d & 32) sh += 5; else { v.push(n & 1 ? -(n >> 1) : n >> 1); n = 0; sh = 0; } } col += v[0]; if (v.length > 3) { src += v[1]; sl += v[2]; sc += v[3]; if (v.length > 4) nm += v[4]; } for (const w of want) if (w.l === li + 1 && col <= w.c - 1) w.best = { src, sl, sc, name: v.length > 4 ? m.names[nm] : '' }; } });
for (const w of want) if (!w.best) console.log(w.a, '?'); else { const p = path.resolve(ROOT, m.sources[w.best.src]); let line = ''; try { line = fs.readFileSync(p, 'utf8').split('\n')[w.best.sl].slice(Math.max(0, w.best.sc - 40), w.best.sc + 80).trim(); } catch (e) { /* (moved) */ } console.log(`${w.a}  ${path.relative(ROOT, p)}:${w.best.sl + 1}:${w.best.sc + 1}${w.best.name ? ' (' + w.best.name + ')' : ''}\n    ...${line}...`); }
