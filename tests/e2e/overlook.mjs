// Browser checks for Frostwatch Overlook and the ice (v0.17), phone landscape, clock held and stepped, a normal
// phone's world: walk out of Glacier Keep's north gate onto the overlook (named and discovered; the railing, not
// an invisible wall, stops you); look through the telescope (zoomed, ringed view; push the stick to step back);
// ride the zipline from the lookout deck over the curtain wall to the inner wall-walk (riding pose, the server
// keeps up, you land standing on the wall-walk); the lighthouse beam sweeps at night; Aurora Lake's ice uses the
// in-ice shading (no crack sticks on top). Screenshots of each.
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
const PORT = 4460 + Math.floor(Math.random() * 40);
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
const stick = (x, z) => p.evaluate(([x, z]) => { const i = window.__snowtopia.game.input; i.touchMove[0] = x; i.touchMove[1] = z; }, [x, z]);
const place = (x, y, z, yaw, pitch) => p.evaluate(([x, y, z, yaw, pitch]) => {
  const g = window.__snowtopia.game, room = g.transport.room, me = room.players.get(g.me.id);
  if (y === null) y = room.world.groundAt(x, z, g.world.T.heightAt(x, z) + 1.2).y;
  me.m.x = x; me.m.z = z; me.m.y = y; me.allowT = 2; me.lastStateT = room.time;
  g.me.m.x = x; g.me.m.y = y; g.me.m.z = z; g.me.m.vx = g.me.m.vz = g.me.m.vy = 0; g.me.m.sled = false;
  g.rig.yaw = yaw; g.rig.pitch = pitch; g.lastLookT = -9; me.yaw = yaw; g.me.yaw = yaw; window.__cors = 0;
}, [x, y, z, yaw, pitch]);
const st = () => p.evaluate(() => {
  const g = window.__snowtopia.game, m = g.me.m, z = g.world.T.zoneAt(m.x, m.z);
  return { x: +m.x.toFixed(2), y: +m.y.toFixed(2), z: +m.z.toFixed(2), grounded: m.grounded, zone: z && z.name, prompt: g.prompt && g.prompt.label, anim: g.me.anim, zip: !!g.me.zip, scope: !!g.scope, fov: +g.rig.fov.toFixed(1), cors: window.__cors | 0 };
});
await p.evaluate(() => {
  const a = window.__snowtopia, g = a.game, ui = a.ui, o = ui.banner.bind(ui), om = g.onMessage.bind(g);
  window.__banners = []; ui.banner = (t, s) => { window.__banners.push(t + ' | ' + (s || '')); return o(t, s); };
  // corrections while riding (a stale state from before a test teleport doesn't count)
  g.onMessage = (m) => { if (m && m.t === 'cor' && g.me.zip) window.__cors = (window.__cors || 0) + 1; return om(m); };
});

// ---- out of the north gate
await place(0, null, 136, 0, -0.1); await step(2);
await stick(0, 1); await step(80); await stick(0, 0); await step(10);
const s1 = await st(), banners = await p.evaluate(() => window.__banners);
ok('out of the north gate onto Frostwatch Overlook (named on screen, a new discovery)', s1.zone === 'Frostwatch Overlook' && banners.some((b) => /Frostwatch Overlook/.test(b) && /discovered/.test(b)), JSON.stringify({ s1, banners }));
ok('the railing stops you at the cliff edge (before the edge of the world)', s1.z > 147 && s1.z < 148.4 && s1.grounded, JSON.stringify(s1));
await p.evaluate(() => { const g = window.__snowtopia.game; g.rig.yaw = 0.35; g.rig.pitch = 0.02; }); await step(6);
await p.screenshot({ path: path.join(OUT, 'overlook-terrace.png') });

// ---- the telescope
await place(11.5, null, 146.6, 0, -0.1); await step(3);
const s2 = await st();
ok('the telescope offers a look', s2.prompt === 'Look through the telescope', JSON.stringify(s2));
await p.evaluate(() => window.__snowtopia.game.prompt.act()); await step(18);
const s3 = await st(), ring = await p.evaluate(() => { const e = document.querySelector('.scope'); return !!e && e.classList.contains('on') && getComputedStyle(e).opacity > 0.5; });
const hidden = await p.evaluate(() => !window.__snowtopia.game.me.view.root.visible);
ok('looking through it: zoomed right in, in a ringed view, your character out of the way', s3.scope && s3.fov < 20 && ring && hidden && s3.prompt === 'Step back', JSON.stringify({ s3, ring, hidden }));
await p.screenshot({ path: path.join(OUT, 'overlook-telescope.png') });
await stick(0, 1); await step(2); await stick(0, 0); await step(8);
const s4 = await st(), ringOff = await p.evaluate(() => !document.querySelector('.scope').classList.contains('on'));
ok('pushing the stick steps you back from it', !s4.scope && ringOff && s4.fov > 40, JSON.stringify(s4));

// ---- the zipline
const Z = await p.evaluate(() => window.__snowtopia.game.L.zip);
await place(Z.board[0], Z.deckY, Z.board[2], 2.8, -0.2); await step(3); await p.evaluate(() => { window.__cors = 0; });
const s5 = await st();
ok('the lookout deck offers the zipline', s5.prompt === 'Ride the zipline', JSON.stringify(s5));
await p.evaluate(() => window.__snowtopia.game.prompt.act());
let over = null, rodeAnim = false, shot = false, n = 0;
for (; n < 200; n++) {
  await step(1);
  const s = await st();
  if (s.anim === 11) rodeAnim = true;
  if (s.z < 144.2 && s.z > 141.8 && s.zip) over = s;
  if (!shot && s.z < 137 && s.zip) { await p.screenshot({ path: path.join(OUT, 'overlook-zipline.png') }); shot = true; }
  if (!s.zip && n > 5) break;
}
await step(45);
const s6 = await st();
ok('you ride it hanging from the trolley, high over the curtain wall', rodeAnim && over && over.y > 9.3, JSON.stringify({ over, n }));
ok('and land standing on the inner wall-walk, back in Glacier Keep', !s6.zip && s6.grounded && Math.abs(s6.y - 6.9) < 0.15 && s6.zone === 'Glacier Keep', JSON.stringify(s6));
ok('the server keeps up with the ride (no corrections)', s6.cors === 0, JSON.stringify(s6));

// ---- night: the lighthouse lights up and its beam sweeps round
await p.evaluate(() => { const g = window.__snowtopia.game, r = g.transport.room, off = 0.93 * 720 - r.time; r.dayOffset = off; g.dayOffset = off; });
await place(4, null, 146.4, 0.45, 0.0); await step(10);
await p.evaluate(() => { window.__snowtopia.game.on_col({ id: 'delve_lighthouse' }); window.__snowtopia.stepFrames(2, 1 / 30); }); // (you've lit it: chapter 3)
const beam = await p.evaluate(() => { const w = window.__snowtopia.game.world_view; const r0 = w.beam.rot[1]; window.__snowtopia.stepFrames(10, 1 / 30); return { on: w.beam.visible, turned: Math.abs(w.beam.rot[1] - r0) > 0.1 }; });
ok('after dark the lighthouse beam sweeps round', beam.on && beam.turned, JSON.stringify(beam));
await p.screenshot({ path: path.join(OUT, 'overlook-night.png') });
await p.evaluate(() => { const g = window.__snowtopia.game, r = g.transport.room, off = 0.45 * 720 - r.time; r.dayOffset = off; g.dayOffset = off; });

// ---- Aurora Lake's ice: shaded from inside (the old crack sticks are gone)
const ice = await p.evaluate(() => { const w = window.__snowtopia.game.world_view; return { lake: !!(w.mats.lake && w.mats.lake.ice), sea: !!(w.mats.sea && w.mats.sea.ice) }; });
ok('lake and sea ice use the in-ice shading', ice.lake && ice.sea, JSON.stringify(ice));
await place(84, null, 22, 0.6, -0.4); await step(8);
await p.screenshot({ path: path.join(OUT, 'lake-ice.png') });

ok('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
console.log(res.join('\n'));
console.log(res.some((r) => r.startsWith('FAIL')) ? 'OVERLOOK CHECKS FAILED' : 'OVERLOOK OK');
await b.close(); srv.kill();
process.exit(res.some((r) => r.startsWith('FAIL')) ? 1 : 0);
