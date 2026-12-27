// Browser checks for the camera distance setting and pinch-to-zoom (v0.13). Phone landscape with real
// multi-touch (Chrome DevTools touch events, so the game sees genuine pointer events):
//   default distance is Normal; Settings → Close / Normal / Far moves the camera and is saved; picking a
//   distance leaves first person; a two-finger pinch moves the camera in and out without turning it or walking,
//   is clamped, saved when the fingers lift, and pinching all the way in (and back out) switches first person;
//   both thumbs landing on the pads together, or walking while turning the camera, never pinch;
//   Ctrl + wheel zooms on a computer; props beside the camera use the dissolving shader, never in first person;
//   Settings → Show frame rate switched on mid-match shows a readable pill (and goes away when switched off).
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = path.join(ROOT, 'tests/e2e/out');
fs.mkdirSync(OUT, { recursive: true });
const require = createRequire(import.meta.url);
let pw;
for (const p of ['playwright', '/opt/npm-tools/node_modules/playwright']) { try { pw = require(p); break; } catch (e) { /* next */ } }
if (!pw) { console.error('Install Playwright first: npm i -D playwright && npx playwright install chromium'); process.exit(1); }
const PORT = 4250 + Math.floor(Math.random() * 50);
const BASE = `http://localhost:${PORT}/?test&solo`; // solo: Play stays on this device (the suite drives the in-browser room)
const srv = spawn(process.execPath, ['server/index.js'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT) } });
for (let i = 0; i < 50; i++) { try { if ((await fetch(`http://localhost:${PORT}/healthz`)).ok) break; } catch (e) { /* wait */ } await new Promise((r) => setTimeout(r, 100)); }
const launchOpts = { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] };
if (fs.existsSync('/usr/bin/google-chrome')) launchOpts.executablePath = '/usr/bin/google-chrome';
const W = 844, H = 390;
const b = await pw.chromium.launch(launchOpts);
const ctx = await b.newContext({ viewport: { width: W, height: H }, hasTouch: true, isMobile: true });
const p = await ctx.newPage(); const errs = [];
p.on('pageerror', (e) => errs.push(e.message));
await p.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
const cdp = await ctx.newCDPSession(p);
const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id]) => ({ x, y, id })) });
const wait = (ms) => p.waitForTimeout(ms);
const res = [];
const ok = (n, c, info) => res.push((c ? 'PASS ' : 'FAIL ') + n + (info ? ' ' + info : ''));

await p.goto(BASE); await p.waitForSelector('#title', { timeout: 60000 });
await p.evaluate(() => { const a = window.__snowtopia; a.profile.data.tips.gestures = 1; a.profile.data.tips.tipBlock = 1; a.profile.data.wonderDay = 99999; });
ok('a new profile defaults to the Normal distance', await p.evaluate(() => window.__snowtopia.settings.get('camDist') === 7));
await p.tap('#b-play');
await p.waitForFunction(() => window.__snowtopia.game && window.__snowtopia.game.me && window.__snowtopia.game.me.m && window.__snowtopia.game.transport.room, null, { timeout: 40000 });
await wait(2500);
// stand in the open village square, looking along the street
const put = () => p.evaluate(() => {
  const g = window.__snowtopia.game, room = g.transport.room, me = room.players.get(g.me.id);
  const x = -4.2, z = -30, y = room.world.groundAt(x, z, 60).y;
  me.m.x = x; me.m.z = z; me.m.y = y; me.allowT = 99; g.me.m.x = x; g.me.m.y = y; g.me.m.z = z; g.me.m.vx = g.me.m.vz = 0;
  g.rig.yaw = Math.PI; g.rig.pitch = -0.12; g.lastLookT = 1e9;
});
await put(); await wait(1500);
const camTo = () => p.evaluate(() => { const g = window.__snowtopia.game; return { dist: g.rig.dist, cur: +g.rig.curDist.toFixed(2), fp: g.rig.fp, yaw: g.rig.yaw, saved: window.__snowtopia.settings.get('camDist'), savedFp: window.__snowtopia.settings.get('firstPerson'), move: [...g.input.touchMove] }; });
let c = await camTo();
ok('in game the camera sits at the Normal distance (7 m, was 5.4)', c.dist === 7 && Math.abs(c.cur - 7) < 0.15, JSON.stringify(c));

// ---- Settings → Camera distance
await p.evaluate(() => window.__snowtopia.ui.showSettings(null, true));
await p.waitForSelector('[data-cd=far]');
const pressed = () => p.evaluate(() => [...document.querySelectorAll('[data-cd]')].filter((x) => x.getAttribute('aria-pressed') === 'true').map((x) => x.dataset.cd).join(','));
ok('the settings menu shows Close / Normal / Far with Normal picked', (await p.evaluate(() => [...document.querySelectorAll('[data-cd]')].map((x) => x.textContent).join('/'))) === 'Close/Normal/Far' && (await pressed()) === 'normal');
await p.tap('[data-cd=far]'); await wait(1200);
c = await camTo();
ok('Far: the camera pulls noticeably further back and it is saved', c.dist === 9.6 && c.saved === 9.6 && c.cur > 9 && (await pressed()) === 'far', JSON.stringify(c));
await p.screenshot({ path: path.join(OUT, 'camera-settings.png') });
await p.tap('[data-cd=close]'); await wait(600);
c = await camTo();
ok('Close: back in near your character', c.dist === 5.2 && c.saved === 5.2 && c.cur < 5.4, JSON.stringify(c));
await p.click('input[data-k=firstPerson]'); await wait(200);
const fpOn = await p.evaluate(() => ({ fp: window.__snowtopia.game.rig.fp, note: document.querySelector('#camd-note').textContent }));
ok('first person still works, and no distance shows as picked while it is on', fpOn.fp && (await pressed()) === '' && /First person is on/.test(fpOn.note), JSON.stringify(fpOn) + ' ' + (await pressed()));
await p.tap('[data-cd=normal]'); await wait(300);
c = await camTo();
ok('picking a distance leaves first person', !c.fp && !c.savedFp && c.dist === 7 && !(await p.evaluate(() => document.querySelector('input[data-k=firstPerson]').checked)), JSON.stringify(c));
// ---- Settings → Show frame rate, switched on mid-match: a readable pill under the warmth bar, clear of the thumbs
await p.click('input[data-k=showFps]'); await wait(200);
await p.evaluate(() => window.__snowtopia.ui.closeModal()); await wait(900);
const fps = await p.evaluate(() => {
  const e = document.querySelector('#fps'); if (!e) return null;
  const r = e.getBoundingClientRect(), w = document.querySelector('#hud .warmth').getBoundingClientRect(), pad = document.querySelector('.pad.move').getBoundingClientRect();
  const cs = getComputedStyle(e), top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return { text: e.textContent, x: Math.round(r.left), y: Math.round(r.top), h: Math.round(r.height), belowWarmth: r.top >= w.bottom - 1, clearOfPad: r.bottom < pad.top, bg: cs.backgroundColor, size: cs.fontSize, onTop: !!top && (top === e || e.contains(top) || top.id === 'tz') };
});
await p.screenshot({ path: path.join(OUT, 'camera-fps.png') });
ok('Show frame rate works when switched on mid-match: readable numbers under the warmth bar, clear of the thumb pads', !!fps && /^\d+ fps( \(60 max\))? · (\d+×\d+ → )?\d+×\d+ · cpu [\d.]+ ms · \d+ draws · \d+k tris/.test(fps.text) && fps.belowWarmth && fps.clearOfPad && fps.size === '12px' && /rgba\(14, 24, 60/.test(fps.bg), JSON.stringify(fps));
await p.evaluate(() => window.__snowtopia.ui.showSettings(null, true)); await p.waitForSelector('input[data-k=showFps]');
await p.click('input[data-k=showFps]'); await wait(200);
await p.evaluate(() => window.__snowtopia.ui.closeModal()); await wait(600);
ok('switching it off removes it', await p.evaluate(() => !document.querySelector('#fps')));

// ---- pinch (fingers in the middle of the screen)
const cx = W / 2, cy = H * 0.5;
// together: both fingers land at once (as a hand does; the software renderer here is far too slow to send them
// a realistic few tens of milliseconds apart). apart: the second finger follows 40 ms later (camera-area only)
const pinch = async (from, to, steps = 8, apart = false) => {
  if (apart) { await touch('touchStart', [[cx - from / 2, cy, 1]]); await wait(40); }
  await touch('touchStart', [[cx - from / 2, cy, 1], [cx + from / 2, cy, 2]]); await wait(40);
  for (let i = 1; i <= steps; i++) { const s = from + (to - from) * i / steps; await touch('touchMove', [[cx - s / 2, cy, 1], [cx + s / 2, cy, 2]]); await wait(30); }
  await touch('touchEnd', []); await wait(300); // (DevTools touch events lift both fingers together)
};
await put(); await wait(300);
const before = await camTo();
// (the game's clock held for this one: at the software renderer's few frames a second, touches are delivered a
// frame apart, so a second finger 40 ms behind the first could arrive half a second later)
await p.evaluate(() => { window.__snowtopia.hold = true; });
await pinch(60, 220, 8, true);
await p.evaluate(() => { window.__snowtopia.hold = false; });
c = await camTo();
ok('spreading two fingers moves the camera in', c.dist < before.dist - 1 && c.dist >= 3.6 && !c.fp, `${before.dist} -> ${c.dist.toFixed(2)}`);
ok('the pinch neither turned the camera nor walked you', Math.abs(c.yaw - before.yaw) < 0.03 && c.move[0] === 0 && c.move[1] === 0, JSON.stringify({ dyaw: c.yaw - before.yaw, move: c.move }));
ok('the pinched distance is saved when the fingers lift', Math.abs(c.saved - c.dist) < 0.011, JSON.stringify(c));
const settingsNote = await p.evaluate(() => { const ui = window.__snowtopia.ui; return ui.camNote(); });
ok('Settings then shows it as a custom distance', /Custom distance/.test(settingsNote), settingsNote);
await pinch(240, 40); await pinch(240, 40);
c = await camTo();
ok('pinching two fingers together moves it out, up to the limit (11.5 m, never ridiculous)', c.dist === 11.5 && !c.fp, String(c.dist));
await p.screenshot({ path: path.join(OUT, 'camera-max.png') });
await p.evaluate(() => window.__snowtopia.game.setCamDist(5, false)); await wait(100);
await pinch(40, 300);
c = await camTo();
ok('pinching all the way in switches to first person (and saves it)', c.fp && c.savedFp, JSON.stringify(c));
const nf = await p.evaluate(() => window.__snowtopia.game.env.nearFade);
ok('nothing dissolves in first person', nf === 0, String(nf));
await pinch(240, 170);
c = await camTo();
ok('pinching back out returns to third person at the closest distance', !c.fp && !c.savedFp && c.dist < 4.6, JSON.stringify(c));
await p.evaluate(() => window.__snowtopia.game.setCamDist(7)); await wait(300);

// ---- gameplay touches must never become a pinch
await put(); await wait(300);
const d0 = (await camTo()).dist;
// both thumbs land on the pads at the same moment, then the left one walks
await touch('touchStart', [[110, 300, 1]]);
await touch('touchStart', [[110, 300, 1], [734, 300, 2]]); await wait(60);
for (let i = 1; i <= 5; i++) { await touch('touchMove', [[110, 300 - i * 10, 1], [734, 300, 2]]); await wait(40); }
const both = await camTo();
const padOn = await p.evaluate(() => document.querySelector('.pad.move').classList.contains('on'));
await touch('touchEnd', []); await wait(200);
ok('both thumbs pressing the pads together still walks (no pinch)', both.dist === d0 && padOn && both.move[1] > 0.3, JSON.stringify({ dist: both.dist, padOn, move: both.move }));
// turning the camera with one finger, then the other thumb starts walking
await touch('touchStart', [[cx, cy, 1]]); await wait(60);
for (let i = 1; i <= 6; i++) { await touch('touchMove', [[cx + i * 12, cy, 1]]); await wait(40); }
await wait(300);
await touch('touchStart', [[cx + 72, cy, 1], [200, 300, 2]]); await wait(60);
for (let i = 1; i <= 4; i++) { await touch('touchMove', [[cx + 72 + i * 8, cy, 1], [200, 300 - i * 12, 2]]); await wait(40); }
const walkTurn = await camTo();
await touch('touchEnd', []); await wait(200);
ok('turning the camera while you start walking still works (no pinch)', walkTurn.dist === d0 && walkTurn.move[1] > 0.3 && Math.abs(walkTurn.yaw - Math.PI) > 0.05, JSON.stringify({ dist: walkTurn.dist, move: walkTurn.move, yaw: walkTurn.yaw }));
// a single tap in the middle still does what it did (no zoom)
await touch('touchStart', [[cx, cy, 1]]); await wait(60); await touch('touchEnd', []); await wait(200);
ok('a single tap leaves the camera distance alone', (await camTo()).dist === d0);

// ---- Ctrl + wheel (a computer's trackpad pinch)
// (on a phone the touch layer sits over the canvas, so send it straight to the canvas as a computer would)
await p.evaluate(() => document.querySelector('canvas#gl').dispatchEvent(new WheelEvent('wheel', { deltaY: 120, ctrlKey: true, cancelable: true, bubbles: true })));
await wait(150);
const wheel = await camTo();
ok('Ctrl + wheel moves the camera out on a computer', wheel.dist > d0 + 0.3, `${d0} -> ${wheel.dist.toFixed(2)}`);
await p.evaluate(() => window.__snowtopia.game.setCamDist(7)); await wait(200);

// ---- props right beside the camera dissolve (a candy-cane lamp at the village edge), Far distance
const fade = await p.evaluate(async () => {
  const a = window.__snowtopia, g = a.game, room = g.transport.room, me = room.players.get(g.me.id);
  const x = -22.9 + 1.9, z = -3 + 8.1, y = room.world.groundAt(x, z, 60).y;
  g.setCamDist(9.6, false);
  for (let i = 0; i < 40; i++) {
    me.m.x = x; me.m.z = z; me.m.y = y; me.allowT = 99; g.me.m.x = x; g.me.m.y = y; g.me.m.z = z; g.me.m.vx = g.me.m.vz = 0;
    g.rig.yaw = 0; g.rig.pitch = -0.12; g.lastLookT = 1e9; me.yaw = 0; g.me.yaw = 0;
    await new Promise((r) => requestAnimationFrame(r));
  }
  const near = []; const walk = (n) => { if (n._near) near.push(n.mat.noFade ? 'ground!' : 'prop'); for (const k of n.children) walk(k); }; walk(a.scene);
  const cp = g.cam.pos;
  return { nearFade: g.env.nearFade, lamp: +Math.hypot(cp[0] + 22.9, cp[2] + 3).toFixed(2), near: near.length, ground: near.includes('ground!') };
});
await p.screenshot({ path: path.join(OUT, 'camera-nearfade.png') });
ok('a lamp post right beside the Far camera dissolves instead of blocking the view', fade.nearFade >= 2.9 && fade.lamp < 3 && fade.near > 0 && !fade.ground, JSON.stringify(fade));
await p.evaluate(() => window.__snowtopia.game.setCamDist(9.6)); await wait(300);

// ---- the choice survives a reload
await p.evaluate(() => window.__snowtopia.leaveGame()); await wait(600);
await p.goto(BASE); await p.waitForSelector('#title', { timeout: 60000 });
ok('the distance is remembered after reloading', await p.evaluate(() => window.__snowtopia.settings.get('camDist') === 9.6));

console.log(res.join('\n'));
const bad = res.some((r) => r.startsWith('FAIL')) || errs.length;
console.log(errs.length ? 'page errors: ' + errs.join(' | ') : 'no page errors');
console.log(bad ? 'CAMERA CHECKS FAILED' : 'CAMERA OK');
await b.close(); srv.kill();
process.exit(bad ? 1 : 0);
