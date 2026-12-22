// Browser checks for v0.26's finishing touches: the iris, boss entrances, title cards. Screenshots polish-*.png.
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
const PORT = 4620 + Math.floor(Math.random() * 50);
const BASE = `http://localhost:${PORT}/?test&solo&cine`;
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
const shot = (n) => p.screenshot({ path: path.join(OUT, 'polish-' + n + '.png') });
await p.goto(BASE); await p.waitForSelector('#title', { timeout: 60000 });
await p.evaluate(() => { const a = window.__snowtopia; Object.assign(a.profile.data.tips, { gestures: 1, school: 1, tipBlock: 1, tipCounter: 1, build2: 1 }); a.profile.data.wonderDay = 99999; delete a.profile.data.pin; delete a.profile.data.track; a.settings.set('guide', true); });
await p.tap('#b-play');
await p.waitForFunction(() => window.__snowtopia.game && window.__snowtopia.game.me && window.__snowtopia.game.me.m && window.__snowtopia.game.transport.room, null, { timeout: 40000 });
await p.waitForTimeout(1500);
await p.evaluate(() => {
  const a = window.__snowtopia, g = a.game; if (g.coach) { g.coach.remove && g.coach.remove(); g.coach = null; } a.ui.closeModal(); a.ui.closeDialog && a.ui.closeDialog();
  const room = g.transport.room, me = room.players.get(g.me.id); window.__me = me;
  for (const q of ['welcome', 'icebound']) me.quests[q] = { step: 3, n: 0, done: true, got: [] };
  me.quests.footprints = { step: 0, n: 0, done: false, got: [] }; me.collected.add('delve_workshop'); room.syncQuests(me); g.profile.data.collected = [...new Set([...(g.profile.data.collected || []), 'delve_workshop'])];
  window.__put = (x, y, z, yaw) => { for (const m of [me.m, g.me.m]) { m.x = x; m.y = y; m.z = z; m.vx = m.vy = m.vz = 0; } me.allowT = 3; if (yaw !== undefined) { g.me.yaw = yaw; g.rig.yaw = yaw; } };
  window.__at = (ms) => document.getAnimations().forEach((q) => { q.pause(); q.currentTime = ms; });
  Object.defineProperty(a.ui, 'fancy', { get: () => true, configurable: true });
});
// ---- 1. the iris: it shuts, you're through the door, it opens again and gets out of the way (real time)
const iris = await p.evaluate(async () => {
  const a = window.__snowtopia, g = a.game, d = g.L.delves.hollow.door; g.delve.ensure(g.L.delves.hollow.D);
  window.__put(d.out[0], d.out[1], d.out[2] - 1.5, Math.PI); await new Promise((r) => setTimeout(r, 600));
  g.updateInteract(0.016); const label = g.prompt && g.prompt.label; g.prompt.act();
  const shut = document.querySelector('.iris.on') !== null, y0 = g.me.m.y; await new Promise((r) => setTimeout(r, 2600));
  return { label, shut, y0, y1: g.me.m.y, gone: !document.querySelector('.iris.on') };
});
ok('a door closes the iris, takes you through, and opens it again', /Follow/.test(iris.label) && iris.shut && iris.y0 < 900 && iris.y1 > 900 && iris.gone, JSON.stringify(iris));
await p.evaluate(() => { const a = window.__snowtopia; a.hold = true; a.stepFrames(5, 1 / 60); a.ui.irisIn(); window.__at(250); clearTimeout(a.ui.irisT); }); await shot('1-iris');
await p.evaluate(() => { document.querySelector('.iris').classList.remove('on'); document.querySelectorAll('.banner').forEach((q) => q.remove()); });
// ---- 2. the bosses' entrances
for (const [id, pos] of [['hollow', [-3, 15.4, 86]], ['workshop', [0, 0, 84.5]]]) {
  const r = await p.evaluate(([id, pos]) => {
    const a = window.__snowtopia, g = a.game, D = g.L.delves[id].D, room = g.transport.room, O = D.origin, s = room.delve.st[id];
    if (id === 'workshop') { room.message(g.me.id, { t: 'dlv', a: 'exit' }); a.stepFrames(3, 1 / 60); const d = g.L.delves[id].door; window.__put(...d.out); room.message(g.me.id, { t: 'dlv', a: 'enter', d: id }); a.stepFrames(5, 1 / 60); for (const k of Object.keys(D.gates)) room.delve.openGate(D, k); }
    g.cine = null; window.__put(O[0] + pos[0], O[1] + pos[1] + 0.05, O[2] + pos[2], 0);
    let n = 0; while (!g.cine && n++ < 60) a.stepFrames(1, 1 / 60);
    const cam0 = [...g.cam.pos]; a.stepFrames(55, 1 / 60); window.__at(1100);
    if (a.ui.irisN) a.ui.irisN.classList.remove('on');
    const c = document.querySelector('.bosscard'), b = g.cine && g.cine.p;
    return { name: c && c.innerText, cine: !!g.cine, near: b ? Math.hypot(g.cam.pos[0] - b.x, g.cam.pos[2] - b.z) : -1, far: b ? Math.hypot(cam0[0] - b.x, cam0[2] - b.z) : -1, hud: document.body.classList.contains('cine') };
  }, [id, pos]);
  await p.evaluate(() => { const a = window.__snowtopia, b = a.game.cine.p; document.querySelectorAll('.bosscard').forEach((q) => q.remove()); const w = window.setTimeout; window.setTimeout = () => 0; a.ui.bossCard(b.info.name, b.info.boss === 'jack' ? 'The Festival Crasher' : 'The Yeti of the Mountain', 2500, b.info.boss !== 'jack'); window.setTimeout = w; window.__at(1100); });
  await shot(id === 'hollow' ? '2-thunderpaw' : '3-jack');
  const back = await p.evaluate(() => { const a = window.__snowtopia, g = a.game; a.stepFrames(110, 1 / 60); document.querySelectorAll('.bosscard').forEach((q) => q.remove()); document.body.classList.remove('cine'); return { cine: !!g.cine, d: Math.hypot(g.cam.pos[0] - g.me.m.x, g.cam.pos[2] - g.me.m.z) }; });
  ok((id === 'hollow' ? 'Thunderpaw' : 'Jack Frost') + ' gets an entrance: name up, camera on him, then back to you', r.cine && r.hud && /Thunderpaw|Jack Frost/i.test(r.name) && r.near < 13.5 && !back.cine && back.d < 9, JSON.stringify({ r, back }));
}
// ---- 3. a title card, landing letter by letter
await p.evaluate(() => { const a = window.__snowtopia, g = a.game; g.transport.room.message(g.me.id, { t: 'dlv', a: 'exit' }); window.__put(37, g.world.T.heightAt(33.5, 15), 15, 1.57); window.__put(33.5, g.world.T.heightAt(33.5, 15) + 0.05, 15, 1.57); a.stepFrames(20, 1 / 60); a.ui.banner('Aurora Lake', 'New place discovered! +50 XP'); window.__at(330); document.querySelector('.iris').classList.remove('on'); });
const bt = await p.evaluate(() => document.querySelector('.banner h2').innerText); await shot('4-banner');
ok('title cards keep their words whole', bt === 'Aurora Lake', bt);
await p.evaluate(() => { document.querySelectorAll('.banner').forEach((q) => q.remove()); window.__snowtopia.settings.set('reducedMotion', true); });
const calm = await p.evaluate(() => { const a = window.__snowtopia; delete a.ui.fancy; a.hold = false; let ran = false; a.ui.irisOut(() => (ran = true)); return ran && !document.querySelector('.iris.on'); });
ok('Reduce motion: no iris, doors just work', calm);
console.log(res.join('\n'));
const bad = res.some((r) => r.startsWith('FAIL')) || errs.length;
console.log(errs.length ? 'page errors: ' + errs.join(' | ') : 'no page errors');
console.log(bad ? 'POLISH CHECKS FAILED' : 'POLISH OK');
await b.close(); srv.kill();
process.exit(bad ? 1 : 0);
