// Bundles the whole client into ONE self-contained HTML file (dist/snowtopia.html).
// Used for offline play / sharing as a single page. Needs esbuild (npm i -D esbuild).
// The normal Render deployment does NOT need this: it serves the ES modules directly.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
let esbuild;
for (const p of ['esbuild', '/opt/npm-tools/node_modules/esbuild']) { try { esbuild = require(p); break; } catch (e) { /* next */ } }
if (!esbuild) { console.error('esbuild not found: run `npm i -D esbuild` first'); process.exit(1); }

const out = await esbuild.build({
  entryPoints: [path.join(ROOT, 'client/js/main.js')], bundle: true, format: 'iife', minify: true, write: false, target: ['es2020'],
  legalComments: 'none', define: { 'window.__SNOWTOPIA_SINGLE_FILE__': 'true' },
});
let js = out.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const MIME = { '.woff2': 'font/woff2', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.png': 'image/png' };
// (the font and the pictures the styles use go in as well: one file really is one file)
const css = fs.readFileSync(path.join(ROOT, 'client/css/game.css'), 'utf8').replace(/url\(\.\.\/([^)]+)\)/g, (_, f) => `url(data:${MIME[path.extname(f)]};base64,${fs.readFileSync(path.join(ROOT, 'client', f)).toString('base64')})`);
// The loading picture is the biggest thing in the file, and it used to sit in the styles at the very top, so a phone had to fetch all
// of it before it could show anything. The styles go first with the logo and the bar on plain blue; the pictures (one for each way
// of holding it) come straight after the loading screen, so that's up in half the time and the picture fills in behind it.
const pics = []; const first = css.replace(/(#loading\{[^}]*?)(background(?:-image)?:)([^;}]*?)url\((data:image\/jpeg[^)]+)\)([^;}]*)/g, (_, a, prop, pre, url, post) => { pics.push(url); return prop === 'background:' ? a + prop + pre + post.trim() : a + '--p:1'; });
if (pics.length !== 2) { console.error('the loading pictures have moved: see tools/build-single.mjs'); process.exit(1); }
const late = `<style>#loading{background-image:url(${pics[0]})}@media (max-aspect-ratio:115/100){#loading{background-image:url(${pics[1]});background-position:center}}</style>\n`;
let html = fs.readFileSync(path.join(ROOT, 'client/index.html'), 'utf8');
html = html
  .replace(/<link rel="manifest"[^>]*>\n?/, '')
  .replace(/<link rel="preload"[^>]*>\n?/g, '')
  .replace(/<link rel="icon"[^>]*>\n?/g, '')
  .replace(/<link rel="apple-touch-icon"[^>]*>\n?/, () => `<link rel="icon" href="data:image/svg+xml,${encodeURIComponent(fs.readFileSync(path.join(ROOT, 'client/icons/favicon.svg'), 'utf8'))}">\n`)
  .replace(/<meta (property="og:image[^"]*"|name="twitter:card")[^>]*>\n?/g, '')
  .replace('<link rel="stylesheet" href="css/game.css">', () => `<style>\n${first}\n</style>`)
  .replace('<script type="module" src="js/main.js"></script>', () => `${late}<script>window.__SNOWTOPIA_SINGLE_FILE__=true;</script>\n<script>\n${js}\n</script>`);
fs.mkdirSync(path.join(ROOT, 'dist'), { recursive: true });
const file = path.join(ROOT, 'dist/snowtopia.html');
fs.writeFileSync(file, html);
console.log('wrote', path.relative(ROOT, file), (html.length / 1024).toFixed(0) + ' KB');
