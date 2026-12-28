// Browser checks for v0.20 (the app): the logo on the loading and title screens, and Get the app: the browser's
// own install where it offers one (Chrome/Edge), Safari's Add to Home Screen steps on an iPhone, and nothing to
// install (and no full-screen button) once it's opened from the home screen. Also the files an installed app and
// link previews need: icons, manifest, share picture with a full address.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = path.join(ROOT, 'tests/e2e/out');
fs.mkdirSync(OUT, { recursive: true });
const require = createRequire(import.meta.url);
let pw;
for (const p of ['playwright', '/opt/npm-tools/node_modules/playwright']) { try { pw = require(p); break; } catch (e) { /* next */ } }
if (!pw) { console.error('Install Playwright first: npm i -D playwright && npx playwright install chromium'); process.exit(1); }
const res = [];
const ok = (n, c, info) => res.push((c ? 'PASS ' : 'FAIL ') + n + (info ? ' ' + info : ''));
const PORT = 4910 + Math.floor(Math.random() * 30);
const srv = spawn(process.execPath, ['server/index.js'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT) } });
for (let i = 0; i < 50; i++) { try { if ((await fetch(`http://localhost:${PORT}/healthz`)).ok) break; } catch (e) {} await new Promise((r) => setTimeout(r, 100)); }
const launchOpts = { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] };
if (fs.existsSync('/usr/bin/google-chrome')) launchOpts.executablePath = '/usr/bin/google-chrome';
const b = await pw.chromium.launch(launchOpts);
// the files
const get = async (u, h = {}) => { const r = await fetch(`http://localhost:${PORT}${u}`, { headers: h }); return { s: r.status, t: r.headers.get('content-type'), body: Buffer.from(await r.arrayBuffer()) }; };
const man = JSON.parse((await get('/manifest.webmanifest')).body.toString());
const icons = await Promise.all(man.icons.map((i) => get('/' + i.src)));
ok('manifest: name, full screen, landscape, icons that all load (192 and 512, regular and maskable)', man.name === 'Snowball Kingdom' && man.short_name === 'Snowball' && man.display === 'fullscreen' && man.icons.some((i) => i.sizes === '512x512' && i.purpose === 'maskable') && man.icons.some((i) => i.sizes === '192x192' && i.purpose === 'any') && icons.every((r) => r.s === 200 && /^image\//.test(r.t)), JSON.stringify(man.icons.map((i) => i.src)));
const home = (await get('/', { host: 'snowtopia.example', 'x-forwarded-proto': 'https' })).body.toString();
const og = (home.match(/og:image" content="([^"]+)"/) || [])[1];
const jpg = await get('/icons/social.jpg'), apple = await get('/icons/apple-touch-icon.png');
// (behind Render's https the page is asked for with x-forwarded-proto: https; fetch can't change the host, so it's this server's)
ok('link previews: a full https address for the share picture, which loads as a JPEG', /^https:\/\/localhost:\d+\/icons\/social\.jpg$/.test(og || '') && jpg.s === 200 && jpg.t === 'image/jpeg', og);
ok('iPhone home screen icon and browser tab icons', apple.s === 200 && /apple-touch-icon\.png/.test(home) && /favicon\.svg/.test(home));
const errs = [];
async function page(vp, opts = {}, init) {
  const ctx = await b.newContext({ viewport: vp, hasTouch: true, isMobile: true, ...opts });
  if (init) await ctx.addInitScript(init);
  const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message));
  await p.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  return p;
}
// loading screen
let p = await page({ width: 844, height: 390 });
await p.goto(`http://localhost:${PORT}/?test`);
await p.waitForTimeout(300); await p.screenshot({ path: path.join(OUT, 'app-loading.png') });
ok('loading screen: the logo over the picture of the gang, and nothing has an old name', await p.evaluate(() => !!document.querySelector('#loading .logo-art') && /title-wide\.jpg/.test(getComputedStyle(document.querySelector('#loading')).backgroundImage) && document.title === 'Snowball Kingdom' && !/showdown|snowtopia</i.test(document.documentElement.outerHTML)));
const font = await get('/fonts/fredoka.woff2'); ok('our own copy of the font, and no other site asked for anything', font.t === 'font/woff2' && !/googleapis/.test(home), font.t);
await p.waitForSelector('#b-play', { timeout: 60000 });
const before = await p.evaluate(() => !document.querySelector('#b-install').classList.contains('hidden'));
// Chrome offers to install
await p.evaluate(() => { const e = new Event('beforeinstallprompt'); e.prompt = () => { window.__prompted = 1; }; e.userChoice = Promise.resolve({ outcome: 'accepted' }); window.dispatchEvent(e); });
const shown = await p.evaluate(() => ({ vis: !document.querySelector('#b-install').classList.contains('hidden'), text: document.querySelector('#b-install').textContent }));
await p.screenshot({ path: path.join(OUT, 'app-title-land.png') });
await p.tap('#b-install'); await p.waitForTimeout(300);
const after = await p.evaluate(() => ({ prompted: !!window.__prompted, vis: !document.querySelector('#b-install').classList.contains('hidden') }));
const over = await p.evaluate(() => { const r = (s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return [Math.round(b.top), Math.round(b.bottom), Math.round(b.left), Math.round(b.right)]; }; return { logo: r('#title .logo-art'), pc: r('#pc'), set: r('#b-settings'), w: innerWidth, cast: window.__snowtopia.titleScene.cast.length, play: r('#b-play'), install: r('#b-install'), join: r('#b-join'), h: innerHeight }; });
ok('title: a big logo with Play under it on the left, your character and settings top right, the whole gang on the right', over.logo && over.logo[0] >= 0 && over.logo[1] - over.logo[0] > 130 && over.logo[3] < over.w * 0.52 && over.play[0] >= over.logo[1] - 2 && over.join[1] <= over.h - 14 && over.pc[2] > over.w * 0.5 && over.set[3] <= over.w && over.cast === 6, JSON.stringify(over));
ok('Get the app appears when the browser offers to install, and opens its install', !before && shown.vis && after.prompted, JSON.stringify({ before, shown, after }));
ok('...and goes away once installed', !after.vis);
// portrait
p = await page({ width: 390, height: 844 });
await p.goto(`http://localhost:${PORT}/?test`); await p.waitForSelector('#b-play', { timeout: 60000 });
await p.waitForTimeout(900); await p.screenshot({ path: path.join(OUT, 'app-title-port.png') });
const tall = await p.evaluate(() => { const r = (s) => { const b = document.querySelector(s).getBoundingClientRect(); return [b.top, b.bottom, b.left, b.right].map(Math.round); }; return { logo: r('#title .logo-art'), play: r('#b-play'), foot: r('#title .foot'), pc: r('#pc'), h: innerHeight, w: innerWidth }; });
ok('...and on an upright phone the logo goes across the top and Play across the bottom', tall.logo[0] >= tall.pc[1] && tall.logo[2] >= 0 && tall.logo[3] <= tall.w && tall.logo[1] < tall.h * 0.3 && tall.play[0] > tall.h * 0.75 && tall.play[1] < tall.foot[0] && tall.foot[1] <= tall.h, JSON.stringify(tall));
// iPhone (Safari)
const iosUA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
p = await page({ width: 844, height: 390 }, { userAgent: iosUA });
await p.goto(`http://localhost:${PORT}/?test`); await p.waitForSelector('#b-play', { timeout: 60000 });
const ios = await p.evaluate(() => !document.querySelector('#b-install').classList.contains('hidden'));
await p.tap('#b-install'); await p.waitForTimeout(300);
const steps = await p.evaluate(() => document.querySelectorAll('.modal ol.steps li').length);
await p.screenshot({ path: path.join(OUT, 'app-ios.png') });
ok('iPhone: Get the app shows the three Add to Home Screen steps', ios && steps === 3, JSON.stringify({ ios, steps }));
// opened from the home screen
p = await page({ width: 844, height: 390 }, {}, () => { const mm = window.matchMedia.bind(window); window.matchMedia = (q) => (/display-mode: (standalone|fullscreen)/.test(q) ? { matches: true, addEventListener() {}, removeEventListener() {} } : mm(q)); });
await p.goto(`http://localhost:${PORT}/?test`); await p.waitForSelector('#b-play', { timeout: 60000 });
const app = await p.evaluate(() => ({ install: !document.querySelector('#b-install').classList.contains('hidden'), fs: !document.querySelector('#b-fs').classList.contains('hidden') }));
ok('opened from the home screen: nothing to install, no full-screen button', !app.install && !app.fs, JSON.stringify(app));
ok('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
console.log(res.join('\n'));
console.log(res.some((x) => x.startsWith('FAIL')) ? 'APP CHECKS FAILED' : 'APP OK');
await b.close(); srv.kill();
process.exit(res.some((x) => x.startsWith('FAIL')) ? 1 : 0);
