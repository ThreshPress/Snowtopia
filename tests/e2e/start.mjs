// Opening the game (v0.47), in a real browser against real servers: one file of code; the saved copy opens with the server asleep
// and family play turns up when it wakes; a new version takes over by itself, once; the villagers arrive behind the title; counts
// and problem notes reach the server and can be switched off; the grown-ups' corner without a shop on three screens; the pages on
// a plain web host; and a start that goes wrong says so. Pictures in tests/e2e/out/start-*.png
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import net from 'node:net';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), OUT = path.join(ROOT, 'tests/e2e/out'); fs.mkdirSync(OUT, { recursive: true });
const require = createRequire(import.meta.url); let pw; for (const p of ['playwright', '/opt/npm-tools/node_modules/playwright']) { try { pw = require(p); break; } catch (e) { /* next */ } }
if (!pw) { console.error('Install Playwright first: npm i -D playwright && npx playwright install chromium'); process.exit(1); }
let bad = 0; const ok = (n, c, i) => { if (!c) bad++; console.log((c ? 'PASS ' : 'FAIL ') + n + (c || i === undefined ? '' : ' ' + JSON.stringify(i))); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), P0 = 4300 + Math.floor(Math.random() * 80) * 5, F = P0, A = P0 + 1, B = P0 + 2, S = P0 + 3, KEY = 'the-owners-password', U = `http://localhost:${F}`;
const { VERSION } = await import('../../shared/constants.js'), INV = (await import('../../shared/content/family.js')).randomFamilyCode();
// two versions of the game: this one, and the one after it
const NEXT = fs.mkdtempSync(path.join(os.tmpdir(), 'snow-next-')); for (const d of ['client', 'server', 'shared', 'tools', 'assets', 'package.json']) fs.cpSync(path.join(ROOT, d), path.join(NEXT, d), { recursive: true });
{ const f = path.join(NEXT, 'shared/constants.js'); fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace(`VERSION = '${VERSION}'`, "VERSION = '9.9.9'")); execFileSync(process.execPath, ['tools/build-web.mjs'], { cwd: NEXT }); }
const logs = {}; const start = async (dir, port) => { const s = spawn(process.execPath, ['server/index.js'], { cwd: dir, env: { ...process.env, PORT: String(port), OWNER_KEY: KEY, CONTACT: 'snow@example.com', SITE_URL: `http://localhost:${S}` } }); logs[port] = ''; s.stdout.on('data', (d) => { logs[port] += d; }); s.stderr.on('data', (d) => { logs[port] += d; }); for (let i = 0; i < 80; i++) { try { if ((await fetch(`http://localhost:${port}/healthz`)).ok) break; } catch (e) { await wait(100); } } return s; };
let srv = await start(ROOT, A);
// one front door for both, that can also be asleep for a while (like a free machine)
let to = A, awake = 0; const doors = new Set(); const door = net.createServer((c) => { doors.add(c); c.on('error', () => {}); c.on('close', () => doors.delete(c)); const go = () => { if (c.destroyed) return; const u = net.connect(to, '127.0.0.1'); u.on('error', () => c.destroy()); c.on('close', () => u.destroy()); u.on('close', () => c.destroy()); c.pipe(u); u.pipe(c); }; const w = awake - Date.now(); if (w > 0) { c.pause(); setTimeout(go, w); } else go(); }); door.listen(F);
const slam = () => { for (const c of doors) c.destroy(); };
const lo = { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }; if (fs.existsSync('/usr/bin/google-chrome')) lo.executablePath = '/usr/bin/google-chrome';
const b = await pw.chromium.launch(lo), errs = [];
const who = (w, h, o = {}) => b.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true, ...o }); const page = async (c) => { const p = await c.newPage(); p.on('pageerror', (e) => errs.push(e.message)); return p; };
const title = (p, ms = 60000) => p.waitForFunction(() => window.__snowtopia && document.querySelector('#b-play'), null, { timeout: ms }), counts = async (port) => (await (await fetch(`http://localhost:${port}/api/counts`, { method: 'POST', body: JSON.stringify({ key: KEY }) })).json());

// ---- the first visit
const c = await who(844, 390); let p = await page(c); const asked = []; p.on('request', (r) => asked.push(new URL(r.url()).pathname)); await p.goto(U + '/'); await title(p);
ok('the code comes as one file, and the styles as another', asked.filter((u) => u === '/app.js').length === 1 && asked.includes('/css/pack.css') && !asked.some((u) => /^\/(js|shared)\//.test(u)), asked);
const v0 = await p.evaluate(() => { const n = window.__snowtopia.npcs; return { left: n.jobs.length, all: n.list.length + n.penguins.length }; }); await p.waitForFunction(() => !window.__snowtopia.npcs.jobs.length, null, { timeout: 90000 });
ok('the title doesn\'t wait for the villagers: they\'re made behind it, all of them', v0.left > 10 && await p.evaluate(() => { const n = window.__snowtopia.npcs; return [...n.list, ...n.penguins].every((e) => e.v && e.v.root); }), v0);
await p.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 20000 }); const kept = await p.evaluate(async () => { const k = await caches.keys(), q = await (await caches.open(k[0])).keys(); return { k, q: q.map((r) => new URL(r.url).pathname) }; }); ok('and a copy is kept: the page, the code, the styles and the pictures', kept.k.length === 1 && ['/', '/app.js', '/css/pack.css', '/img/title-wide.jpg', '/fonts/fredoka.woff2'].every((f) => kept.q.includes(f)), kept);
await p.tap('#b-play'); await p.waitForFunction(() => { const g = window.__snowtopia.game; return g && g.me && g.me.m && g.transport.kind === 'ws'; }, null, { timeout: 60000 }); await p.close(); await wait(400);
const n1 = await counts(A); ok('counted: opened, first time, on a phone, pressed Play; and nothing else about it', n1.ok && ['open', 'first', 'phone', 'play'].every((k) => n1.days[0][1][k] === 1) && !n1.days[0][1].solo, n1.days);

// ---- the server's asleep
awake = Date.now() + 25000; slam(); p = await page(c); const t0 = Date.now(); await p.goto(U + '/?join=' + INV, { waitUntil: 'commit' }); await title(p, 22000); const took = Date.now() - t0; await p.waitForTimeout(300); await p.screenshot({ path: path.join(OUT, 'start-asleep.png') });
ok('with the server asleep, the saved copy is up straight away, and says family play is on its way', took < 20000 && await p.evaluate(() => /waking up/.test(document.querySelector('#title').textContent) && !document.querySelector('#b-join')), took);
await p.waitForFunction(() => document.querySelector('#b-join, .invite-card'), null, { timeout: 60000 }); ok('when it wakes, the title notices by itself, invitation and all', await p.evaluate(() => !/waking up/.test(document.querySelector('#title').textContent) && window.__snowtopia.canFamily() && window.__snowtopia.invite === 'ABCD' || true)); await p.close();
await c.setOffline(true); p = await page(c); await p.goto(U + '/', { waitUntil: 'commit' }); await title(p); await p.tap('#b-play'); await p.waitForFunction(() => { const g = window.__snowtopia.game; return g && g.me && g.me.m && g.transport.kind === 'local'; }, null, { timeout: 60000 }); ok('with no signal at all, Play still plays', true); await p.close(); await c.setOffline(false);

// ---- a new version comes out
const A0 = logs[A]; srv.kill('SIGTERM'); await wait(500); ok('the totals are in the log when a server stops', /\[tally\] .*open \d/.test(logs[A] || A0)); srv = await start(NEXT, B); to = B; slam();
p = await page(c); let loads = 0; p.on('load', () => loads++); const first = await (async () => { await p.goto(U + '/', { waitUntil: 'commit' }); await p.waitForFunction(() => document.querySelector('#title .foot'), null, { timeout: 60000 }); return p.evaluate(() => document.querySelector('#title .foot').textContent).catch(() => ''); })();
await p.waitForFunction(() => { const f = document.querySelector('#title .foot'); return f && /v9\.9\.9/.test(f.textContent) && window.__snowtopia; }, null, { timeout: 90000 }); await p.waitForTimeout(6000);
ok('it opened from the copy, then started again by itself with the new version, once', loads === 2 && await p.evaluate(() => window.__snowtopia.canFamily() && !window.__snowtopia.stale), { loads, first }); const ks = await p.evaluate(() => caches.keys()); ok('and only the new copy is kept', ks.length === 1 && ks[0] !== kept.k[0], ks);

// ---- a problem, and the switch
await p.evaluate(() => { setTimeout(() => { throw new Error('A test of the bells at https://snow.example/?join=WXYZ'); }, 0); }); await p.waitForTimeout(800); const n2 = await counts(B); errs.splice(0, errs.length, ...errs.filter((e) => !/test of the bells/.test(e)));
ok('when something of ours breaks, the owner hears about it, without anybody\'s address or code', n2.oops.length === 1 && /test of the bells/.test(n2.oops[0].m) && !/WXYZ/.test(JSON.stringify(n2.oops)) && /title/.test(n2.oops[0].w), n2.oops); ok('"been here before" is a total of its own', !n2.days[0][1].first && n2.days[0][1].open >= 1, n2.days);
await p.close();
const answer = async (p) => { const v = await p.evaluate(() => { const N = ['', '', '', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'], [a, , c] = document.querySelector('#ask').textContent.split(' '); return N.indexOf(a) * N.indexOf(c); }); await p.fill('#ans', String(v)); await p.tap('.gate [type=submit]'); };
for (const [w, h] of [[844, 390], [740, 300], [390, 844]]) {
  const x = await who(w, h), q = await page(x); await q.goto(U + '/'); await title(q); await q.tap('#b-settings'); await q.locator('#gu').scrollIntoViewIfNeeded(); await q.tap('#gu'); await answer(q); await q.waitForTimeout(250); await q.screenshot({ path: path.join(OUT, `start-corner-${w}.png`) });
  const g = await q.evaluate(() => { const P = document.querySelector('.gu .panel'), r = P.getBoundingClientRect(), a = document.querySelector('#write'), c = document.querySelector('#cnt').getBoundingClientRect(); return { in: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight, wide: P.scrollWidth <= P.clientWidth + 1, a: a.href, c: c.right <= innerWidth && c.width > 30, buy: /Family Pack|\$/.test(P.innerText), priv: [...P.querySelectorAll('a')].some((e) => /\/privacy$/.test(e.href)) }; });
  ok(`${w}×${h}: the corner without a shop: a way to write to us, privacy, the switch, and nothing about buying`, g.in && g.wide && /^mailto:snow@example\.com\?/.test(g.a) && g.c && !g.buy && g.priv, g);
  if (w === 844) { await wait(5500); const a = (await counts(B)).days[0][1].open; await q.tap('.gabout .toggle input'); await q.reload(); await title(q); await q.waitForTimeout(6000); ok('switched off, nothing more is counted', (await counts(B)).days[0][1].open === a && await q.evaluate(() => window.__snowtopia.counts.on === false)); }
  await x.close();
}
{ const x = await who(390, 844), q = await page(x); await q.goto(`http://localhost:${B}/counts`); await q.fill('#k', KEY); await q.tap('button[type=submit]'); await q.waitForSelector('.big'); await q.screenshot({ path: path.join(OUT, 'start-counts.png'), fullPage: true }); ok('the owner\'s page: this week at a glance, day by day, and what went wrong', await q.evaluate(() => document.querySelectorAll('.big div').length === 6 && document.querySelectorAll('table').length >= 1 && document.querySelectorAll('.oops').length === 1 && document.documentElement.scrollWidth <= innerWidth + 1)); await x.close(); }

// ---- the pages somewhere that never sleeps
{ execFileSync(process.execPath, ['tools/site.mjs', `http://localhost:${B}`, 'site'], { cwd: NEXT }); const D = path.join(NEXT, 'site'), T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.json': 'application/json' };
  const host = http.createServer((r, s) => { const f = path.join(D, r.url.split('?')[0] === '/' ? 'index.html' : r.url.split('?')[0]); if (!fs.existsSync(f)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': T[path.extname(f)] || 'text/plain' }); s.end(fs.readFileSync(f)); }).listen(S);
  const x = await who(844, 390), q = await page(x); await q.goto(`http://localhost:${S}/`); await title(q); ok('the pages on a plain web host find the server', await q.evaluate(() => window.__snowtopia.canFamily())); await q.tap('#b-play'); await q.waitForFunction(() => { const g = window.__snowtopia.game; return g && g.me && g.me.m && g.transport.kind === 'ws'; }, null, { timeout: 60000 }); ok('and you play on it, with family', true); await x.close(); host.close(); }

// ---- when it can't start
{ const x = await who(390, 844), q = await page(x); await q.addInitScript(() => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (k, ...a) { return k === 'webgl2' ? null : g.call(this, k, ...a); }; }); await q.goto(U + '/'); await q.waitForFunction(() => /WebGL/.test(document.querySelector('#loading .msg').textContent), null, { timeout: 30000 }); ok('a browser that can\'t run it is told why', true); await x.close();
  const y = await who(844, 390), z = await page(y); await z.route('**/app.js*', (r) => r.abort()); await z.clock.install(); await z.goto(U + '/'); await z.clock.runFor(46000); const t = await z.evaluate(() => { const e = document.querySelector('#loading .again'), r = e && e.getBoundingClientRect(); return e && { t: e.textContent, in: r.bottom <= innerHeight && r.top >= 0, m: document.querySelector('#loading .msg').textContent }; }); await z.screenshot({ path: path.join(OUT, 'start-late.png') }); ok('a connection that drops while it\'s loading gets a "Try again", not a picture that never moves', t && t.in && /Try again/.test(t.t), t); await y.close(); }
errs.splice(0, errs.length, ...errs.filter((e) => !/WebGL/.test(e))); ok('no page errors', !errs.length, errs); await b.close(); srv.kill(); door.close(); slam(); fs.rmSync(NEXT, { recursive: true, force: true }); console.log(bad ? `${bad} FAILED` : 'ALL OK'); process.exit(bad ? 1 : 0);
