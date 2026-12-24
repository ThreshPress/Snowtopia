// Browser checks for giant snowballs and Penguin Bowling (v0.25), phone landscape with touch, clock held and stepped.
// Screenshots in tests/e2e/out/roll-*.png.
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
const PORT = 4560 + Math.floor(Math.random() * 50);
const BASE = `http://localhost:${PORT}/?test&solo`;
const srv = spawn(process.execPath, ['server/index.js'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT) } });
for (let i = 0; i < 50; i++) { try { if ((await fetch(`http://localhost:${PORT}/healthz`)).ok) break; } catch (e) { /* wait */ } await new Promise((r) => setTimeout(r, 100)); }
const launchOpts = { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] };
if (fs.existsSync('/usr/bin/google-chrome')) launchOpts.executablePath = '/usr/bin/google-chrome';
const b = await pw.chromium.launch(launchOpts);
const ctx = await b.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
await ctx.addInitScript(() => { Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 8 }); Object.defineProperty(navigator, 'deviceMemory', { get: () => 8 }); });
const p = await ctx.newPage(); const errs = [];
p.on('pageerror', (e) => errs.push(e.message));
await p.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
const res = [];
const ok = (n, c, info) => res.push((c ? 'PASS ' : 'FAIL ') + n + (info && !c ? ' ' + info : ''));
const shot = (n) => p.screenshot({ path: path.join(OUT, 'roll-' + n + '.png') });
await p.goto(BASE); await p.waitForSelector('#title', { timeout: 60000 });
await p.evaluate(() => { const a = window.__snowtopia; Object.assign(a.profile.data.tips, { gestures: 1, school: 1, tipBlock: 1, tipCounter: 1, build2: 1 }); a.profile.data.wonderDay = 99999; delete a.profile.data.pin; delete a.profile.data.track; a.settings.set('guide', true); });
await p.tap('#b-play');
await p.waitForFunction(() => window.__snowtopia.game && window.__snowtopia.game.me && window.__snowtopia.game.me.m && window.__snowtopia.game.transport.room, null, { timeout: 40000 });
await p.waitForTimeout(1500);
await p.evaluate(() => {
  const a = window.__snowtopia, g = a.game; a.hold = true;
  if (g.coach) { g.coach.remove && g.coach.remove(); g.coach = null; }
  a.ui.closeModal(); a.ui.closeDialog && a.ui.closeDialog();
  const room = g.transport.room, me = room.players.get(g.me.id);
  window.__put = (x, z, yaw) => { const y = g.world.T.heightAt(x, z) + 0.03; for (const m of [me.m, g.me.m]) { m.x = x; m.y = y; m.z = z; m.vx = m.vy = m.vz = 0; } me.allowT = 3; g.me.yaw = yaw; g.rig.yaw = yaw; };
  window.__run = (n) => { const gl = a.renderer.gl, px = new Uint8Array(4); for (let i = 0; i < n; i += 30) { a.stepFrames(Math.min(30, n - i), 1 / 60); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); } };
  window.__go = (on) => { a.input.touchMove[1] = on ? 1 : 0; };
});
const info = () => p.evaluate(() => { const g = window.__snowtopia.game, r = g.roll, s = g.transport.room.roll; return { b: r.balls.map((b) => [b.x, b.z, b.r].map((v) => +v.toFixed(2))), s: s.balls.map((b) => [b.x, b.z, b.r].map((v) => +v.toFixed(2))), st: r.pins.map((q) => q.st).join(','), me: [g.me.m.x, g.me.m.z].map((v) => +v.toFixed(2)), draws: window.__snowtopia.renderer.stats }; });
// ---- 1. the lane: the penguins wait; walking into the ball (the move pad, your own physics) rolls it
await p.evaluate(() => { window.__put(33.5, 15, Math.PI / 2); window.__snowtopia.game.rig.pitch = -0.1; window.__run(60); });
await shot('1-lane'); const i0 = await info();
ok('the lane: a giant snowball on the shore and ten penguins on the ice', i0.st.split(',').every((q) => q === 'home') && Math.abs(i0.b[0][0] - 37) < 0.2, JSON.stringify(i0));
await p.evaluate(() => { window.__go(1); window.__run(50); }); await shot('2-push');
const i1 = await info();
ok('pushing it with the move pad rolls it ahead of you, grown, and you never walk through it', i1.b[0][0] > 39 && i1.b[0][2] > 0.74 && i1.b[0][0] - i1.me[0] > i1.b[0][2] * 0.85, JSON.stringify(i1));
// (the Room steps every few frames, so its ball can be up to a step behind yours: about half a metre at a run)
ok('your own ball and the Room\'s agree', Math.hypot(i1.b[0][0] - i1.s[0][0], i1.b[0][1] - i1.s[0][1]) < 0.95, JSON.stringify(i1));
await p.evaluate(() => { window.__run(75); window.__go(0); });
let hit = null; for (let k = 0; k < 24 && !hit; k++) { await p.evaluate(() => window.__run(12)); const q = await info(); if (/slide/.test(q.st)) hit = q; }
await p.evaluate(() => window.__run(18)); await shot('3-crash');
let ban = ''; for (let k = 0; k < 24 && !ban; k++) { await p.evaluate(() => window.__run(15)); ban = await p.evaluate(() => { const b = document.querySelector('.banner'), c = document.getElementById('callout'); return b ? b.innerText : /penguin/.test(c.textContent) ? c.textContent : ''; }); }
await p.evaluate(() => window.__run(20)); await shot('4-score');
ok('the penguins go flying and the score comes up', !!hit && /STRIKE|penguin/i.test(ban), JSON.stringify({ hit, ban }));
await p.evaluate(() => window.__run(720)); const i2 = await info();
ok('they waddle back and a fresh snowball waits on the shore', i2.st.split(',').every((q) => q === 'home') && Math.abs(i2.b[0][0] - 37) < 0.2 && i2.b[0][2] < 0.75, JSON.stringify(i2));
// ---- 2. the summit: it thunders down the sled run
await p.evaluate(() => { const g = window.__snowtopia.game; window.__put(-4.6, -129.5, 0.24); g.rig.pitch = -0.25; window.__run(30); window.__go(1); window.__run(70); window.__go(0); });
await shot('5-summit'); await p.evaluate(() => window.__run(100));
await p.evaluate(() => { const g = window.__snowtopia.game, b = g.roll.balls[2]; window.__put(b.x - 7, b.z + 5, Math.atan2(7, -5)); g.rig.pitch = -0.02; window.__run(4); }); await shot('6-monster');
const i3 = await info(); ok('from the summit it grows into a monster', i3.b[2][2] > 1.1 || i3.s[2][2] === 0.7, JSON.stringify(i3));
// ---- 3. what it costs: draw calls and triangles with it shown and hidden, and the script time a frame
const cost = await p.evaluate(() => { const a = window.__snowtopia, g = a.game; window.__put(50, 15, Math.PI / 2); window.__run(30); const S = () => JSON.parse(JSON.stringify(a.renderer.stats)); const on = S(); const v = g.roll; const u = v.update; let t = performance.now(); for (let i = 0; i < 2000; i++) v.update(1e-5); const ms = (performance.now() - t) / 2000; v.update = () => { v.root.visible = false; }; window.__run(3); const off = S(); v.update = u; return { on, off, ms: +ms.toFixed(4) }; });
const dr = (cost.on.draws ?? cost.on.calls) - (cost.off.draws ?? cost.off.calls);
ok('it costs next to nothing: at most 8 draw calls (shadows included) and under 0.3 ms a frame', dr <= 8 && cost.on.tris - cost.off.tris < 35000 && cost.ms < 0.3, JSON.stringify(cost));
res.push('INFO cost ' + JSON.stringify(cost));
await p.evaluate(() => { window.__put(62.5, 13.6, 1.1); window.__snowtopia.game.rig.pitch = -0.02; window.__run(40); }); await shot('8-close');
await p.setViewportSize({ width: 390, height: 844 }); await p.evaluate(() => { window.__put(34, 15, Math.PI / 2); window.__run(30); }); await shot('7-portrait');
console.log(res.join('\n'));
const bad = res.some((r) => r.startsWith('FAIL')) || errs.length;
console.log(errs.length ? 'page errors: ' + errs.join(' | ') : 'no page errors');
console.log(bad ? 'ROLL CHECKS FAILED' : 'ROLL OK');
await b.close(); srv.kill();
process.exit(bad ? 1 : 0);
