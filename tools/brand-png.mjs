// Renders the brand SVGs (tools/brand.py) to the PNGs the app and stores need, in a real browser so filters
// and gradients look exactly as they will on phones. Needs Playwright (npx playwright install chromium).
//   node tools/brand-png.mjs            -> client/icons/*.png, assets/brand/*.png
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
let pw; for (const p of ['playwright', '/opt/npm-tools/node_modules/playwright']) { try { pw = require(p); break; } catch (e) { /* next */ } }
if (!pw) { console.error('Install Playwright first'); process.exit(1); }
const opts = {}; if (fs.existsSync('/usr/bin/google-chrome')) opts.executablePath = '/usr/bin/google-chrome';
const b = await pw.chromium.launch(opts);
const p = await b.newPage();
const B = (f) => fs.readFileSync(path.join(ROOT, 'assets/brand', f), 'utf8');
// [svg, out file, width, height, transparent]
const jobs = [
  ['icon.svg', 'client/icons/icon-192.png', 192, 192, true],
  ['icon.svg', 'client/icons/icon-512.png', 512, 512, true],
  ['icon-full.svg', 'client/icons/icon-maskable-192.png', 192, 192, false],
  ['icon-full.svg', 'client/icons/icon-maskable-512.png', 512, 512, false],
  ['icon-ios.svg', 'client/icons/apple-touch-icon.png', 180, 180, false],
  ['favicon.svg', 'client/icons/favicon-32.png', 32, 32, true],
  ['icon-ios.svg', 'assets/brand/icon-1024.png', 1024, 1024, false],
  ...(process.argv.includes('--icons') ? [] : [
    ['logo.svg', 'assets/brand/logo.png', 1600, 0, true],
    ['social.svg', 'assets/brand/social.png', 1200, 630, false],
  ]),
];
for (const [svg, out, w, h0, clear] of jobs) {
  if (!fs.existsSync(path.join(ROOT, 'assets/brand', svg))) continue;
  const src = B(svg), vb = src.match(/viewBox="([^"]+)"/)[1].split(/\s+/).map(Number);
  const h = h0 || Math.round((w * vb[3]) / vb[2]);
  await p.setViewportSize({ width: w, height: h });
  await p.setContent(`<html><body style="margin:0;background:transparent">${src.replace(/<svg /, `<svg style="display:block;width:${w}px;height:${h}px" `)}</body></html>`);
  await p.screenshot({ path: path.join(ROOT, out), omitBackground: clear, clip: { x: 0, y: 0, width: w, height: h } });
  console.log('wrote', out, w + 'x' + h);
}
fs.copyFileSync(path.join(ROOT, 'assets/brand/favicon.svg'), path.join(ROOT, 'client/icons/favicon.svg'));
// the link preview picture, as a small JPEG (1200x630)
if (fs.existsSync(path.join(ROOT, 'assets/brand/social.png'))) {
  await p.setViewportSize({ width: 1200, height: 630 });
  await p.setContent(`<html><body style="margin:0">${B('social.svg').replace(/<svg /, '<svg style="display:block;width:1200px;height:630px" ')}</body></html>`);
  await p.screenshot({ path: path.join(ROOT, 'client/icons/social.jpg'), type: 'jpeg', quality: 86, clip: { x: 0, y: 0, width: 1200, height: 630 } });
  console.log('wrote client/icons/social.jpg');
}
console.log('copied client/icons/favicon.svg');
await b.close();
// new pictures need new addresses, or phones keep the old icon
(await import('node:child_process')).execFileSync(process.execPath, [path.join(ROOT, 'tools/stamp-icons.mjs')], { stdio: 'inherit' });
