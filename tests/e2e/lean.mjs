// Browser checks for leaning (v0.9.1): running about, walking along cover or being locked on never leans;
// packing or tapping a throw round the left edge of cover leans out, throws from the leaned-out hand, and
// settles fully upright afterwards; walking off returns to the right shoulder. Phone landscape with touch.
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
const PORT = 4200 + Math.floor(Math.random() * 50);
const BASE = `http://localhost:${PORT}/?test&solo`; // solo: Play stays on this device (the suite drives the in-browser room)
const srv = spawn(process.execPath, ['server/index.js'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT) } });
for (let i = 0; i < 50; i++) { try { if ((await fetch(`http://localhost:${PORT}/healthz`)).ok) break; } catch (e) { /* wait */ } await new Promise((r) => setTimeout(r, 100)); }
const launchOpts = { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] };
if (fs.existsSync('/usr/bin/google-chrome')) launchOpts.executablePath = '/usr/bin/google-chrome';
const W = +(process.env.W || 844), H = +(process.env.H || 390);
const b = await pw.chromium.launch(launchOpts);
const ctx = await b.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
const p = await ctx.newPage(); const errs = [];
p.on('pageerror', (e) => errs.push(e.message));
await p.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
await p.goto(BASE); await p.waitForSelector('#title', { timeout: 60000 });
await p.evaluate(() => { const a = window.__snowtopia; a.profile.data.tips.gestures = 1; a.profile.data.tips.tipBlock = 1; });
const res = [];
const ok = (n, c, info) => res.push((c ? 'PASS ' : 'FAIL ') + n + (info ? ' ' + info : ''));
// ---- a battle: run around among enemies for a while, sampling the lean
await p.evaluate(() => window.__snowtopia.startSolo('teamBattle', 8));
await p.waitForFunction(() => window.__snowtopia.game && window.__snowtopia.game.me && window.__snowtopia.game.transport.room && window.__snowtopia.game.transport.room.state === 'playing', null, { timeout: 30000 });
// everything after this waits in game time, not clock time: a slow machine steps the game slower than real time
await p.evaluate(() => { const a = window.__snowtopia, f = a.frame.bind(a); window.__gt = 0; a.frame = (dt) => { if (window.__pre) window.__pre(); window.__gt += dt; return f(dt); }; window.__pass = (ms) => new Promise((r) => { const t0 = window.__gt, look = () => (window.__gt - t0 >= ms / 1000 ? r() : requestAnimationFrame(look)); look(); }); });
const pass = (ms) => p.evaluate((ms) => window.__pass(ms), ms);
await pass(1500);
const run = await p.evaluate(async () => {
  const g = window.__snowtopia.game, inp = g.input, samples = [];
  const dirs = [[0, 1], [1, 0.6], [-1, 0.5], [0.3, 1], [-0.7, -0.7], [0.9, -0.3]];
  for (const [x, z] of dirs) {
    inp.touchMove[0] = x * 0.9; inp.touchMove[1] = z * 0.9;
    for (let i = 0; i < 6; i++) { await window.__pass(120); const v = g.me.view; samples.push({ lean: g.lean, k: v.leanK, tilt: Math.abs(v.body.rot[2]), aimT: !!g.aimTarget, side: g.side }); }
  }
  inp.touchMove[0] = inp.touchMove[1] = 0;
  return { maxLean: Math.max(...samples.map((s) => s.lean)), maxK: Math.max(...samples.map((s) => s.k)), maxTilt: Math.max(...samples.map((s) => s.tilt)), sawEnemy: samples.some((s) => s.aimT), sides: [...new Set(samples.map((s) => s.side))] };
});
ok('battle: running about among enemies never leans', run.maxLean === 0 && run.maxK === 0, JSON.stringify(run));
await p.evaluate(() => window.__snowtopia.leaveGame()); await pass(800);
// ---- Adventure: walk past cover, then throw round its left edge
await p.tap('#b-play');
await p.waitForFunction(() => window.__snowtopia.game && window.__snowtopia.game.me && window.__snowtopia.game.transport.room, null, { timeout: 30000 });
await pass(2500);
await p.evaluate(() => {
  const g = window.__snowtopia.game, room = g.transport.room, me = room.players.get(g.me.id);
  const x = 6, z = 36, y = room.world.groundAt(x, z, 60).y;
  me.m.x = x; me.m.z = z; me.m.y = y; me.allowT = 99; g.me.m.x = x; g.me.m.y = y; g.me.m.z = z; g.me.m.vx = g.me.m.vz = 0;
  g.rig.yaw = 0; g.rig.pitch = -0.05; g.lastLookT = 1e9; me.yaw = 0; g.me.yaw = 0;
  // snow blocks two high in front, from 2.6 m right of you to 0.4 m left of centre: both shoulders blocked, leaning left clears it
  for (const cx of [-2.6, -1.4, -0.2]) for (let k = 0; k < 2; k++) room.placePiece(me, 'block', x + cx, y + k * 1.2, z + 1.6, 0, 0, true, true);
  window.__home = [x, y, z];
  // an imp standing in plain view ahead (so you have a target the whole time)
  const imp = [...room.players.values()].find((q) => q.imp && !q.chief);
  if (imp) { imp.brain.calmT = 99; setInterval(() => { imp.m.x = x + 7; imp.m.z = z + 12; imp.m.y = room.world.groundAt(x + 7, z + 12, 60).y; imp.m.vx = imp.m.vz = 0; imp.lastThrow = room.time; }, 5); }
});
await pass(1500);
const idle = await p.evaluate(() => ({ lean: window.__snowtopia.game.lean, k: window.__snowtopia.game.me.view.leanK }));
ok('standing behind cover without throwing: upright', idle.lean === 0 && idle.k === 0, JSON.stringify(idle));
// walk along the cover (strafe) without throwing
const walk = await p.evaluate(async () => {
  const g = window.__snowtopia.game; let mx = 0, had = false;
  // locked on to the imp the whole time (the old bug leaned whenever you had a target). The game re-picks its
  // lock every frame, so it is set again before each one.
  const imp = [...g.players.values()].find((q) => q.info.imp && !q.info.chief);
  window.__pre = () => { g.lockTarget = imp; had = had || !!imp; };
  g.input.touchMove[0] = 0.6; g.input.touchMove[1] = 0;
  for (let i = 0; i < 10; i++) { await window.__pass(100); mx = Math.max(mx, g.me.view.leanK, g.lean); }
  g.input.touchMove[0] = 0; window.__pre = null; g.lockTarget = null;
  return mx + (had ? '' : ' (no target)');
});
ok('walking along cover locked on to an enemy: no lean', String(walk) === '0', 'max ' + walk);
// back to the spot, hold to pack a throw: lean out left
await p.evaluate(() => { const g = window.__snowtopia.game, room = g.transport.room, me = room.players.get(g.me.id), h = window.__home; me.m.x = g.me.m.x = h[0]; me.m.y = g.me.m.y = h[1]; me.m.z = g.me.m.z = h[2]; g.me.m.vx = g.me.m.vz = 0; g.rig.yaw = 0; me.yaw = g.me.yaw = 0; });
await pass(1200);
await p.evaluate(() => window.__snowtopia.game.input.held.add('throw'));
await pass(600);
const ch = await p.evaluate(() => { const g = window.__snowtopia.game; return { lean: +g.lean.toFixed(2), k: +g.me.view.leanK.toFixed(2), side: g.side, hand: g.me.view.handSide }; });
ok('packing a throw round the left of cover: leans out left, left hand', ch.lean > 0.9 && ch.k > 0.8 && ch.side === -1 && ch.hand === -1, JSON.stringify(ch));
await p.screenshot({ path: path.join(OUT, 'lean-throw.png') });
// let go: the throw leaves from the leaned-out hand, then you settle upright
const thr = await p.evaluate(async () => {
  const g = window.__snowtopia.game, room = g.transport.room, me = room.players.get(g.me.id); let o = null;
  const orig = room.broadcast.bind(room); room.broadcast = (m, ex) => { if (m.t === 'th' && m.id === me.id) o = m.o; return orig(m, ex); };
  g.input.held.delete('throw');
  await window.__pass(300);
  room.broadcast = orig;
  return { dx: o ? +(o[0] - window.__home[0]).toFixed(2) : null };
});
ok('the snowball leaves from the leaned-out side (past the cover edge)', thr.dx !== null && thr.dx > 0.55, JSON.stringify(thr));
await pass(1500);
const after = await p.evaluate(() => ({ lean: window.__snowtopia.game.lean, k: window.__snowtopia.game.me.view.leanK, tilt: +Math.abs(window.__snowtopia.game.me.view.body.rot[2]).toFixed(3) }));
ok('after the throw: fully upright again', after.lean === 0 && after.k === 0, JSON.stringify(after));
// a quick tap throw round the corner also leans out in time (the cover ends 0.4 m to that side)
await p.evaluate(() => { const g = window.__snowtopia.game; g.me.lastThrow = 0; });
const tap = await p.evaluate(async () => {
  const g = window.__snowtopia.game, room = g.transport.room, me = room.players.get(g.me.id); let o = null;
  const orig = room.broadcast.bind(room); room.broadcast = (m, ex) => { if (m.t === 'th' && m.id === me.id) o = m.o; return orig(m, ex); };
  g.input.press('tapThrow');
  await window.__pass(400);
  room.broadcast = orig;
  return { dx: o ? +(o[0] - window.__home[0]).toFixed(2) : null, side: g.side };
});
ok('a quick tap round the corner throws from the leaned-out side', tap.dx !== null && tap.dx > 0.5 && tap.side === -1, JSON.stringify(tap));
await pass(1500);
const after2 = await p.evaluate(() => ({ lean: window.__snowtopia.game.lean, k: window.__snowtopia.game.me.view.leanK }));
ok('and settles upright again', after2.lean === 0 && after2.k === 0, JSON.stringify(after2));
// walk out into the open: back to the right shoulder
await p.evaluate(() => { const g = window.__snowtopia.game; g.input.touchMove[0] = -0.9; g.input.touchMove[1] = -0.4; });
await pass(3200);
await p.evaluate(() => { const g = window.__snowtopia.game; g.input.touchMove[0] = 0; g.input.touchMove[1] = 0; });
const open = await p.evaluate(() => ({ side: window.__snowtopia.game.side, lean: window.__snowtopia.game.lean }));
ok('walking off: back to the right shoulder, no lean', open.side === 1 && open.lean === 0, JSON.stringify(open));
console.log(res.join('\n'));
const bad = res.some((r) => r.startsWith('FAIL')) || errs.length;
console.log(errs.length ? 'page errors: ' + errs.join(' | ') : 'no page errors');
console.log(bad ? 'LEAN CHECKS FAILED' : 'LEAN OK');
await b.close(); srv.kill();
process.exit(bad ? 1 : 0);
