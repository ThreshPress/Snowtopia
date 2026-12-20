// Browser checks for the sled (v0.16), phone landscape, clock held and stepped: on the flat a comfortable thumb
// push gets you past a sprint within a second and up to half again as fast; speed shows (wider view, wind streaks,
// powder spray, a tuck); letting go slows you; the summit run passes 25 m/s with the camera drawn back; the server
// accepts it (no corrections); reduced motion turns the streaks off. Screenshots on the flat and on the summit.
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
const PORT = 4400 + Math.floor(Math.random() * 50);
const BASE = `http://localhost:${PORT}/?test&solo`; // solo: Play stays on this device (the suite drives the in-browser room)
const srv = spawn(process.execPath, ['server/index.js'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT) } });
for (let i = 0; i < 50; i++) { try { if ((await fetch(`http://localhost:${PORT}/healthz`)).ok) break; } catch (e) { /* wait */ } await new Promise((r) => setTimeout(r, 100)); }
const launchOpts = { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] };
if (fs.existsSync('/usr/bin/google-chrome')) launchOpts.executablePath = '/usr/bin/google-chrome';
const b = await pw.chromium.launch(launchOpts);
const ctx = await b.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
// a normal phone (so the full, soft world is built, as most players see it)
await ctx.addInitScript(() => { Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 8 }); Object.defineProperty(navigator, 'deviceMemory', { get: () => 8 }); });
const p = await ctx.newPage(); const errs = [];
p.on('pageerror', (e) => errs.push(e.message));
await p.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
const res = [];
const ok = (n, c, info) => res.push((c ? 'PASS ' : 'FAIL ') + n + (info ? ' ' + info : ''));
await p.goto(BASE); await p.waitForSelector('#title', { timeout: 60000 });
await p.evaluate(() => { const a = window.__snowtopia; Object.assign(a.profile.data.tips, { gestures: 1, school: 1, tipBlock: 1, tipCounter: 1 }); a.profile.data.wonderDay = 99999; });
await p.tap('#b-play');
await p.waitForFunction(() => window.__snowtopia.game && window.__snowtopia.game.me && window.__snowtopia.game.me.m && window.__snowtopia.game.transport.room, null, { timeout: 40000 });
await p.waitForTimeout(1500);
await p.evaluate(() => { const a = window.__snowtopia, g = a.game, r = g.transport.room; a.hold = true; const off = 0.45 * 720 - r.time; r.dayOffset = off; g.dayOffset = off; for (const q of r.players.values()) if (q.bot && q.brain) { q.brain.thinkT = 1e9; q.brain.throwT = 1e9; } });
const step = (n) => p.evaluate((n) => window.__snowtopia.stepFrames(n, 1 / 30), n);
const stick = (v) => p.evaluate((v) => { const i = window.__snowtopia.game.input; i.touchMove[0] = 0; i.touchMove[1] = v; }, v);
// stand at (x, z) facing yaw (or down the fall line when yaw is null), and hop on the sled
const onSled = (x, z, yaw) => p.evaluate(([x, z, yaw]) => {
  const g = window.__snowtopia.game, room = g.transport.room, me = room.players.get(g.me.id), T = g.world.T;
  if (yaw === null) { const n = T.normalAt(x, z); yaw = Math.atan2(n[0], n[2]); }
  const y = room.world.groundAt(x, z, T.heightAt(x, z) + 1.2).y;
  me.m.x = x; me.m.z = z; me.m.y = y; me.allowT = 1; me.lastStateT = room.time; g.me.m.x = x; g.me.m.y = y; g.me.m.z = z; g.me.m.vx = g.me.m.vz = 0; g.me.m.sled = false;
  g.rig.yaw = yaw; g.rig.pitch = -0.12; g.lastLookT = -9; me.yaw = yaw; g.me.yaw = yaw;
  window.__cors = 0; g.toggleSled();
}, [x, z, yaw]);
const st = () => p.evaluate(() => {
  const g = window.__snowtopia.game, m = g.me.m, me = g.transport.room.players.get(g.me.id);
  return { sled: m.sled, sp: +Math.hypot(m.vx, m.vz).toFixed(1), fov: +g.rig.fov.toFixed(1), dist: +g.rig.curDist.toFixed(2), streaks: g.effects.streaks.mesh.count, spray: g.effects.soft.p.length,
    lag: +Math.hypot(me.m.x - m.x, me.m.z - m.z).toFixed(2), cors: window.__cors, pose: +g.me.view.body.rot[0].toFixed(2) };
});
// count server corrections (a rubber band back would mean the server thought the sled was cheating)
await p.evaluate(() => { const g = window.__snowtopia.game, o = g.onMessage.bind(g); g.onMessage = (m) => { if (m && m.t === 'cor') window.__cors = (window.__cors || 0) + 1; return o(m); }; });

// ---- flat ground north of the village, a comfortable thumb push (not the edge of the pad)
await onSled(0, 30, 0); await stick(0.7); await step(1); await p.evaluate(() => { window.__cors = 0; });
const sprint = await p.evaluate(async () => { const { BASE_SPEED, SPRINT_MULT } = await import('/shared/constants.js'); return BASE_SPEED * SPRINT_MULT; });
await step(29);
const s1 = await st();
ok('on the flat, the sled is past a sprint within a second of pushing off', s1.sled && s1.sp > sprint, JSON.stringify({ sprint, ...s1 }));
await step(45);
const s2 = await st();
ok('and cruises half again as fast as a sprint', s2.sp > sprint * 1.4, JSON.stringify(s2));
ok('speed shows: the view widens, wind streaks rush past, powder sprays off the runners', s2.fov > 67.5 && s2.streaks > 3 && s2.spray > 20, JSON.stringify(s2));
ok('at speed you tuck down over the front of the sled', s2.pose > 0.1, JSON.stringify(s2));
await p.screenshot({ path: path.join(OUT, 'sled-flat.png') });
await stick(0); await step(40);
const s3 = await st();
ok('letting go of the stick slows you down', s3.sp < s2.sp * 0.6, JSON.stringify(s3));

// ---- down the summit fall line
await onSled(2, -114, null); await stick(0.7); await step(2); await p.evaluate(() => { window.__cors = 0; }); await step(38);
const s4 = await st();
ok('down the summit slope the sled flies (24+ m/s)', s4.sp > 24, JSON.stringify(s4));
ok('the camera drifts back and the view is wide at top speed', s4.fov > 72 && s4.dist > 7.2, JSON.stringify(s4));
await p.screenshot({ path: path.join(OUT, 'sled-summit.png') });
await step(8);
const s5 = await st();
ok('the server keeps up with a full-speed run (no rubber-banding)', s5.cors === 0 && s5.lag < 4, JSON.stringify(s5));

// ---- reduced motion: no wind streaks, a much gentler widening
await p.evaluate(() => window.__snowtopia.settings.set('reducedMotion', true));
await onSled(2, -114, null); await stick(0.7); await step(2); await p.evaluate(() => { window.__cors = 0; }); await step(38);
const s6 = await st();
ok('with reduced motion: no streaks and only a little widening', s6.sp > 20 && s6.streaks === 0 && s6.fov < 70, JSON.stringify(s6));
await p.evaluate(() => window.__snowtopia.settings.set('reducedMotion', false));
await stick(0);

ok('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
console.log(res.join('\n'));
console.log(res.some((r) => r.startsWith('FAIL')) ? 'SLED CHECKS FAILED' : 'SLED OK');
await b.close(); srv.kill();
process.exit(res.some((r) => r.startsWith('FAIL')) ? 1 : 0);
