// Browser checks for iPads (v0.20.2), in portrait at iPad size with real multi-touch (DevTools touch events) and,
// where a test needs one finger to lift on its own, pointer events sent straight to the touch layer:
//   letting go of the move pad while sneaking stops you (it used to keep walking); the safety net lets go of the
//   pads when the screen says no fingers are down, when the app loses focus and when a menu opens; pinching works
//   from fingers spread wide, with the second finger landing late, after a re-grip, and between the two pads;
//   the thumb pads still walk and throw; the Snowball School banner and the castle's battle panel don't overlap;
//   sound is running after a tap; no page errors.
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
const PORT = 4300 + Math.floor(Math.random() * 50);
const BASE = `http://localhost:${PORT}/?test&solo`;
const srv = spawn(process.execPath, ['server/index.js'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT) } });
for (let i = 0; i < 50; i++) { try { if ((await fetch(`http://localhost:${PORT}/healthz`)).ok) break; } catch (e) { /* wait */ } await new Promise((r) => setTimeout(r, 100)); }
const launchOpts = { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] };
if (fs.existsSync('/usr/bin/google-chrome')) launchOpts.executablePath = '/usr/bin/google-chrome';
const W = 810, H = 1080; // a 10.2-inch iPad held upright (CSS pixels)
const b = await pw.chromium.launch(launchOpts);
const ctx = await b.newContext({ viewport: { width: W, height: H }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
const p = await ctx.newPage(); const errs = [];
p.on('pageerror', (e) => errs.push(e.message));
await p.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
const cdp = await ctx.newCDPSession(p);
const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id]) => ({ x, y, id })) });
const wait = (ms) => p.waitForTimeout(ms);
const res = [];
const ok = (n, c, info) => res.push((c ? 'PASS ' : 'FAIL ') + n + (info ? ' ' + info : ''));
// one synthetic finger: down on the touch layer, moves and lifts on the window (as the real ones arrive)
const ptr = (type, id, x, y) => p.evaluate(([type, id, x, y]) => {
  const o = { pointerId: id, clientX: x, clientY: y, bubbles: true, cancelable: true, pointerType: 'touch', isPrimary: false };
  const e = new PointerEvent(type, o);
  if (type === 'pointerdown') document.querySelector('#tz').dispatchEvent(e); else window.dispatchEvent(e);
}, [type, id, x, y]);

await p.goto(BASE); await p.waitForSelector('#title', { timeout: 60000 });
await p.evaluate(() => { const a = window.__snowtopia; a.profile.data.tips.gestures = 1; a.profile.data.tips.tipBlock = 1; a.profile.data.wonderDay = 99999; });
await p.tap('#b-play');
await p.waitForFunction(() => window.__snowtopia.game && window.__snowtopia.game.me && window.__snowtopia.game.me.m && window.__snowtopia.game.transport.room, null, { timeout: 40000 });
await wait(2500);
ok('sound is running after a tap', await p.evaluate(() => !!window.__snowtopia.audio.ctx && window.__snowtopia.audio.ctx.state === 'running'),
  await p.evaluate(() => window.__snowtopia.audio.ctx && window.__snowtopia.audio.ctx.state));
const put = (x = -6, z = -30) => p.evaluate(([x, z]) => {
  const g = window.__snowtopia.game, room = g.transport.room, me = room.players.get(g.me.id);
  const y = room.world.groundAt(x, z, 60).y;
  me.m.x = x; me.m.z = z; me.m.y = y; me.allowT = 99; g.me.m.x = x; g.me.m.y = y; g.me.m.z = z; g.me.m.vx = g.me.m.vz = 0;
  g.rig.yaw = Math.PI; g.rig.pitch = -0.12; g.lastLookT = 1e9;
}, [x, z]);
const state = () => p.evaluate(() => { const a = window.__snowtopia, g = a.game; return { move: [...a.input.touchMove], crouch: a.input.held.has('crouch'), padOn: document.querySelector('.pad.move').classList.contains('on'), dist: +g.rig.dist.toFixed(3), fp: g.rig.fp, x: g.me.m.x, z: g.me.m.z, sp: Math.hypot(g.me.m.vx, g.me.m.vz) }; });
const padHome = await p.evaluate(() => { const r = (q) => { const b = document.querySelector(q).getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; }; return { L: r('#touch .pad.move'), R: r('#touch .pad.act') }; });
await put(); await wait(800);

// ---- sneaking, then letting go, stops you
const [lx, ly] = padHome.L;
await touch('touchStart', [[lx, ly, 1]]); await wait(520); // held still: crouch
for (let i = 1; i <= 4; i++) { await touch('touchMove', [[lx, ly - i * 9, 1]]); await wait(40); }
const sneaking = await state();
await touch('touchEnd', []); await wait(150);
const afterLift = await state();
await wait(900);
const settled = await state();
ok('holding the move pad still crouches, dragging then sneaks', sneaking.crouch && sneaking.move[1] > 0.1, JSON.stringify(sneaking));
ok('letting go while sneaking lets go of the stick (it used to keep walking)', afterLift.move[0] === 0 && afterLift.move[1] === 0 && !afterLift.crouch, JSON.stringify(afterLift));
ok('and the character stops', settled.sp < 0.3, 'speed ' + settled.sp.toFixed(2));

// ---- the safety net: the screen says no fingers are down, but no release ever came
await ptr('pointerdown', 21, lx, ly); await ptr('pointermove', 21, lx, ly - 45); await wait(60);
const walking = await state();
await p.evaluate(() => window.dispatchEvent(new TouchEvent('touchend', { touches: [], changedTouches: [] })));
await wait(400);
const net = await state();
ok('a lost finger-lift (no fingers on the screen) lets go of the stick', walking.move[1] > 0.5 && net.move[1] === 0 && !net.padOn, JSON.stringify({ walking: walking.move, net }));
await ptr('pointerdown', 22, lx, ly); await ptr('pointermove', 22, lx, ly - 45); await wait(60);
await p.evaluate(() => window.dispatchEvent(new Event('blur'))); await wait(150);
const blurred = await state();
ok('the app losing focus lets go of the stick', blurred.move[1] === 0 && !blurred.padOn, JSON.stringify(blurred));
await ptr('pointerdown', 23, lx, ly); await ptr('pointermove', 23, lx, ly - 45); await wait(60);
await p.evaluate(() => window.__snowtopia.ui.showSettings(null, true)); await wait(400);
const menu = await state();
await p.evaluate(() => window.__snowtopia.ui.closeModal()); await wait(400);
ok('opening a menu under a thumb lets go of the stick', menu.move[1] === 0 && !menu.padOn, JSON.stringify(menu));
await ptr('pointerup', 23, lx, ly - 45);

// ---- pinching on a big screen
await put(); await wait(300);
const cx = W / 2, cy = H * 0.4;
const pinch = async (from, to, lateMs = 0, y = cy) => {
  if (lateMs) { await touch('touchStart', [[cx - from / 2, y, 1]]); await wait(lateMs); }
  await touch('touchStart', [[cx - from / 2, y, 1], [cx + from / 2, y, 2]]); await wait(40);
  for (let i = 1; i <= 8; i++) { const s = from + (to - from) * i / 8; await touch('touchMove', [[cx - s / 2, y, 1], [cx + s / 2, y, 2]]); await wait(30); }
  await touch('touchEnd', []); await wait(300);
};
await p.evaluate(() => window.__snowtopia.game.setCamDist(6, false)); await wait(100);
let d0 = (await state()).dist;
await pinch(540, 150);
let c = await state();
ok('fingers starting spread wide and pinching together move the camera out', c.dist > d0 + 1 && !c.fp, `${d0} -> ${c.dist}`);
d0 = c.dist;
await pinch(150, 540);
c = await state();
ok('spreading them moves it back in', c.dist < d0 - 1, `${d0} -> ${c.dist}`);
await p.evaluate(() => window.__snowtopia.game.setCamDist(6, false)); await wait(100);
d0 = (await state()).dist;
await pinch(160, 460, 550);
c = await state();
ok('a second finger landing half a second late still pinches', c.dist < d0 - 0.8, `${d0} -> ${c.dist}`);
// re-grip: lift one finger mid-pinch, put it back down, keep going
await p.evaluate(() => window.__snowtopia.game.setCamDist(6, false)); await wait(100);
d0 = (await state()).dist;
await ptr('pointerdown', 31, cx - 80, cy); await ptr('pointerdown', 32, cx + 80, cy);
for (let i = 1; i <= 5; i++) { await ptr('pointermove', 31, cx - 80 + i * 4, cy); await ptr('pointermove', 32, cx + 80 - i * 4, cy); }
await wait(300);
const mid = (await state()).dist;
await ptr('pointerup', 32, cx + 60, cy); await wait(80);
await ptr('pointerdown', 33, cx + 220, cy);
for (let i = 1; i <= 5; i++) await ptr('pointermove', 33, cx + 220 - i * 25, cy);
await wait(300);
const regrip = (await state()).dist;
await ptr('pointerup', 31, cx - 60, cy); await ptr('pointerup', 33, cx + 95, cy); await wait(200);
ok('lifting one finger and putting it back keeps pinching', mid > d0 + 0.3 && regrip > mid + 0.3, `${d0} -> ${mid.toFixed(2)} -> ${regrip.toFixed(2)}`);
// in the lower part of the screen, just above the pads (on a phone held upright that part belongs to the thumbs)
await p.evaluate(() => window.__snowtopia.game.setCamDist(6, false)); await wait(100);
d0 = (await state()).dist;
await pinch(140, 420, 0, H * 0.68);
c = await state();
ok('pinching low on the screen, just above the pads, works too', c.dist < d0 - 0.8 && c.move[1] === 0, `${d0} -> ${c.dist} move ${c.move}`);
await p.evaluate(() => window.__snowtopia.game.setCamDist(7)); await wait(300);

// ---- the pads themselves still work
await put(); await wait(300);
await touch('touchStart', [[lx, ly, 1]]); await wait(60);
for (let i = 1; i <= 5; i++) { await touch('touchMove', [[lx, ly - i * 12, 1]]); await wait(40); }
const walk = await state();
await touch('touchEnd', []); await wait(200);
ok('the left thumb still walks', walk.padOn && walk.move[1] > 0.5, JSON.stringify(walk));
const am0 = await p.evaluate(() => { const g = window.__snowtopia.game; return g.me.ammo[g.me.weapon] | 0; });
await touch('touchStart', [[padHome.R[0], padHome.R[1], 1]]); await wait(70); await touch('touchEnd', []); await wait(700);
const am1 = await p.evaluate(() => { const g = window.__snowtopia.game; return g.me.ammo[g.me.weapon] | 0; });
ok('a tap on the right pad still throws', am1 < am0, `${am0} -> ${am1}`);

// ---- Snowball School banner and the castle panel (portrait): no overlap
await p.evaluate(async () => {
  const { CASTLE_SPOT } = await import('/shared/world/castle.js');
  const g = window.__snowtopia.game, room = g.transport.room, me = room.players.get(g.me.id);
  const x = CASTLE_SPOT.x, z = CASTLE_SPOT.z - 6, y = room.world.groundAt(x, z, 60).y;
  me.m.x = x; me.m.z = z; me.m.y = y; g.me.m.x = x; g.me.m.y = y; g.me.m.z = z;
});
await wait(2500);
const lay = await p.evaluate(() => {
  const r = (q) => { const e = document.querySelector(q); if (!e || e.classList.contains('hidden') || !e.isConnected) return null; const b = e.getBoundingClientRect(); return b.height ? { top: Math.round(b.top), bottom: Math.round(b.bottom), left: Math.round(b.left), right: Math.round(b.right) } : null; };
  return { school: r('.school'), cpanel: r('#cpanel'), zone: r('#zone') };
});
await p.screenshot({ path: path.join(OUT, 'ipad-portrait.png') });
ok('the castle panel shows near the castle', !!lay.cpanel, JSON.stringify(lay));
ok('the Snowball School banner and the castle panel don\'t overlap in portrait', !!lay.school && !!lay.cpanel && (lay.cpanel.top >= lay.school.bottom || lay.cpanel.left >= lay.school.right || lay.school.left >= lay.cpanel.right), JSON.stringify(lay));

ok('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
await b.close(); srv.kill();
for (const r of res) console.log(r);
const failed = res.filter((r) => r.startsWith('FAIL')).length;
console.log(failed ? 'IPAD CHECKS FAILED' : 'IPAD CHECKS PASSED');
process.exit(failed ? 1 : 0);
