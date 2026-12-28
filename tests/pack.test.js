// The website in one piece, and the copy a phone keeps (v0.47): up to date, asked for by a name that changes when it does, and
// never half old and half new.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawn, execFileSync } from 'node:child_process';
import { Pack, stamp, DIR, ROOT, sha } from '../server/pack.js';
import { VERSION } from '../shared/constants.js';

const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

test('client/pack is made from the code as it is now (if this fails: npm run build:web)', () => {
  const m = JSON.parse(fs.readFileSync(path.join(DIR, 'pack.json'), 'utf8')); assert.equal(m.stamp, stamp(), 'something in client/js, client/css or shared has changed since: npm run build:web');
  const js = zlib.brotliDecompressSync(fs.readFileSync(path.join(DIR, 'app.js.br'))), css = zlib.brotliDecompressSync(fs.readFileSync(path.join(DIR, 'game.css.br'))); assert.equal(sha(js), m.v['app.js']); assert.equal(sha(css), m.v['game.css']);
  assert.ok(js.includes(VERSION), 'this version'); assert.ok(!/\bimport\s*["'{]/.test(js.toString('utf8').slice(0, 2000)), 'nothing left to fetch'); assert.ok(css.includes('url(../img/title-wide.jpg)'));
});

test('the page asks for it, a test page doesn\'t, and the saved copy has a new name whenever anything in it changes', () => {
  const p = new Pack(); assert.ok(p.on); const html = p.page(read('client/index.html')); assert.match(html, /<script type="module" src="app\.js\?v=[0-9a-f]{10}">/); assert.match(html, /rel="stylesheet" href="css\/pack\.css\?v=/); assert.ok(!html.includes('js/main.js'));
  const w = p.worker(read('client/sw.js'), html), [, name, list] = /const CACHE = '(snowtopia-[0-9a-f]{12})', SHELL = (\[.*?\]);/.exec(w), shell = JSON.parse(list); assert.equal(shell[0], './'); assert.ok(shell.includes(/app\.js\?v=\w+/.exec(html)[0])); assert.ok(shell.includes(/css\/pack\.css\?v=\w+/.exec(html)[0]));
  for (const f of shell.slice(1)) assert.ok(/^(app\.js|css\/pack\.css)\?/.test(f) || fs.existsSync(path.join(ROOT, 'client', f.split('?')[0])), f); for (const f of shell) if (/^icons/.test(f)) assert.ok(html.includes(f), f + ': the same address the page uses');
  assert.notEqual(name, /CACHE = '([^']+)'/.exec(p.worker(read('client/sw.js'), html + ' '))[1]); assert.ok(!/const CACHE = 'snowtopia', SHELL = null/.test(w), 'the server found the line it fills in');
});

test('a real server: one file of code, kept for good under its name; test pages get the separate ones; privacy for all; counts', async () => {
  const port = 4150 + Math.floor(Math.random() * 80), srv = spawn(process.execPath, ['server/index.js'], { cwd: ROOT, env: { ...process.env, PORT: String(port), CONTACT: 'snow@example.com', SITE_URL: 'https://pages.example' } }), B = 'http://localhost:' + port; let out = ''; srv.stdout.on('data', (d) => { out += d; });
  try {
    for (let i = 0; i < 200; i++) { try { if ((await fetch(B + '/healthz')).ok) break; } catch (e) { /* wait */ } await new Promise((r) => setTimeout(r, 100)); }
    const page = await (await fetch(B + '/')).text(), app = /app\.js\?v=\w+/.exec(page)[0], r = await fetch(B + '/' + app); assert.equal(r.status, 200); assert.match(r.headers.get('content-type'), /javascript/); assert.match(r.headers.get('cache-control'), /immutable/); assert.equal(sha(Buffer.from(await r.arrayBuffer())), /v=(\w+)/.exec(app)[1]);
    assert.match((await fetch(B + '/')).headers.get('cache-control'), /no-cache/); assert.match(await (await fetch(B + '/?test&solo')).text(), /src="js\/main\.js"/); assert.match(await (await fetch(B + '/sw.js')).text(), /SHELL = \["\.\/"/); assert.equal((await fetch(B + '/js/main.js')).status, 200);
    const plain = await new Promise((ok) => { import('node:http').then((h) => h.get(B + '/' + app, (q) => { let n = 0; q.on('data', (d) => { n += d.length; }); q.on('end', () => ok([q.headers['content-encoding'], n])); })); }); assert.equal(plain[0], undefined); assert.ok(plain[1] > 1e6, 'a browser that can\'t unsqueeze it gets it plain');
    const s = await (await fetch(B + '/api/status', { headers: { origin: 'https://pages.example' } })); assert.equal(s.headers.get('access-control-allow-origin'), 'https://pages.example'); { const j = await s.json(); assert.equal(j.contact, 'snow@example.com'); assert.equal(j.site, 'https://pages.example', 'and the old address knows where the new one is'); } assert.equal((await fetch(B + '/api/status', { headers: { origin: 'https://other.example' } })).headers.get('access-control-allow-origin'), null);
    assert.match(await (await fetch(B + '/privacy')).text(), /mailto:snow@example\.com/); assert.equal((await fetch(B + '/api/count', { method: 'POST', body: 'open play' })).status, 204); assert.equal((await fetch(B + '/counts')).status, 404);
    srv.kill('SIGTERM'); await new Promise((r) => srv.on('exit', r)); assert.match(out, /\[tally\] .*open 1, play 1/, 'the totals go in the log on the way out');
  } finally { srv.kill('SIGKILL'); }
});

test('the pages can live on a plain web host, pointed at the server', () => {
  const dir = 'dist/site-test'; execFileSync(process.execPath, ['tools/site.mjs', 'https://snow.example/', dir], { cwd: ROOT }); const D = path.join(ROOT, dir), html = fs.readFileSync(path.join(D, 'index.html'), 'utf8');
  assert.match(html, /<meta name="game-server" content="https:\/\/snow\.example">/); const w = fs.readFileSync(path.join(D, 'sw.js'), 'utf8'), shell = JSON.parse(/SHELL = (\[.*?\]);/.exec(w)[1]); for (const f of shell.slice(1)) assert.ok(fs.existsSync(path.join(D, f.split('?')[0])), f); fs.rmSync(D, { recursive: true, force: true });
});
