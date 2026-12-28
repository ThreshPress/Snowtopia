// Joins the website's code into one file, client/pack/ (server/pack.js says why). Run it after changing anything in
// client/js, client/css or shared: `npm run build:web` (needs esbuild, like build:single). tests/pack.test.js reminds you.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { createRequire } from 'node:module';
import { ROOT, DIR, stamp, sha } from '../server/pack.js';

const require = createRequire(import.meta.url);
let esbuild; for (const p of ['esbuild', '/opt/npm-tools/node_modules/esbuild']) { try { esbuild = require(p); break; } catch (e) { /* next */ } }
if (!esbuild) { console.error('esbuild not found: run `npm i -D esbuild` first'); process.exit(1); }
const common = { bundle: true, minify: true, write: false, target: ['es2020', 'safari15'], legalComments: 'none', outdir: ROOT, logOverride: { 'duplicate-object-key': 'error' } }; // (two things with one id: the second would quietly take the first one's place)
const js = await esbuild.build({ ...common, entryPoints: [path.join(ROOT, 'client/js/main.js')], format: 'esm', define: { __ASSETS__: JSON.stringify(JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/manifest.json'), 'utf8'))) }, sourcemap: 'external', sourcesContent: false });
const css = await esbuild.build({ ...common, entryPoints: [path.join(ROOT, 'client/css/game.css')], external: ['../*'] });
const files = { 'app.js': js.outputFiles.find((f) => /\.js$/.test(f.path)).contents, 'game.css': css.outputFiles[0].contents }, v = {};
fs.mkdirSync(DIR, { recursive: true });
for (const [k, b] of Object.entries(files)) { v[k] = sha(b); const z = zlib.brotliCompressSync(b, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11, [zlib.constants.BROTLI_PARAM_LGWIN]: 22, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: b.length } }); fs.writeFileSync(path.join(DIR, k + '.br'), z); console.log(k, (b.length / 1024).toFixed(0) + ' KB,', (z.length / 1024).toFixed(0) + ' KB to download'); }
fs.writeFileSync(path.join(DIR, 'pack.json'), JSON.stringify({ stamp: stamp(), v }) + '\n');
// (which line of ours a problem report is about: tools/where.mjs)
fs.mkdirSync(path.join(ROOT, 'dist'), { recursive: true }); fs.writeFileSync(path.join(ROOT, 'dist/app.js.map'), js.outputFiles.find((f) => /\.map$/.test(f.path)).contents);
