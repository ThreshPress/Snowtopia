// Browser checks for v0.28: forts and the family cabin that last, and moving progress to another device.
// Screenshots in tests/e2e/out/home-*.png.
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
const PORT = 4680 + Math.floor(Math.random() * 50);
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
const shot = (n) => p.screenshot({ path: path.join(OUT, 'home-' + n + '.png') });
await p.goto(BASE); await p.waitForSelector('#title', { timeout: 60000 });
await p.evaluate(() => { const a = window.__snowtopia; Object.assign(a.profile.data.tips, { gestures: 1, school: 1, tipBlock: 1, tipCounter: 1, build2: 1 }); a.profile.data.wonderDay = 99999; delete a.profile.data.pin; delete a.profile.data.track; a.settings.set('guide', true); });
await p.tap('#b-play');
await p.waitForFunction(() => window.__snowtopia.game && window.__snowtopia.game.me && window.__snowtopia.game.me.m && window.__snowtopia.game.transport.room, null, { timeout: 40000 });
await p.waitForTimeout(1500);
const prep = (pg) => pg.evaluate(() => {
  const a = window.__snowtopia, g = a.game; a.hold = true; if (g.coach) { g.coach.remove && g.coach.remove(); g.coach = null; } a.ui.closeModal(); a.ui.closeDialog && a.ui.closeDialog();
  const room = g.transport.room, me = room.players.get(g.me.id); window.__me = me;
  window.__put = (x, z, yaw, y) => { y = y ?? g.world.T.heightAt(x, z) + 0.03; for (const m of [me.m, g.me.m]) { m.x = x; m.y = y; m.z = z; m.vx = m.vy = m.vz = 0; } me.allowT = 3; if (yaw !== undefined) { g.me.yaw = yaw; g.rig.yaw = yaw; } };
  window.__run = (n) => { const gl = a.renderer.gl, px = new Uint8Array(4); for (let i = 0; i < n; i += 20) { a.stepFrames(Math.min(20, n - i), 1 / 60); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); } };
  const c = window.__c = g.home.cabin; window.__in = (lx, lz, lyaw, pitch = -0.1) => { const r = c.rot, C = Math.cos(r), S = Math.sin(r); window.__put(c.x + lx * C + lz * S, c.z - lx * S + lz * C, lyaw + r, c.y + 0.37); g.rig.pitch = pitch; window.__run(30); };
});
const play = async (pg) => { await pg.tap('#b-play'); await pg.waitForFunction(() => window.__snowtopia.game && window.__snowtopia.game.me && window.__snowtopia.game.me.m && window.__snowtopia.game.transport.room, null, { timeout: 40000 }); await pg.waitForTimeout(900); await prep(pg); };
await prep(p);
// ---- 1. a fort: 40 pieces, drawn in a couple of calls
const fort = await p.evaluate(() => {
  const a = window.__snowtopia, g = a.game, room = g.transport.room; window.__put(-20, 32, 0); window.__run(20); const S = () => a.renderer.stats.calls, before = S();
  for (let i = 0; i < 40; i++) { const x = (-20.5 + (i % 8)) * 1.2, z = (30.5 + Math.floor(i / 16)) * 1.2, up = Math.floor(i / 8) % 2; window.__me.snow = 30; window.__me.m.x = x - 2; window.__me.m.z = z - 3; room.message(g.me.id, { t: 'build', k: 'block', x: x + 0.0, y: room.world.groundAt(x, z, 1 + up * 1.2).y, z, r: 0 }); }
  window.__put(-20, 31, 0); window.__run(90); return { n: g.home && [...g.ents.values()].filter((r) => r.e.k === 'build').length, calls: S() - before, sets: Object.values(g.batch.sets).reduce((q, s) => q + s.count, 0) };
});
ok('a fort of many pieces is drawn in a handful of calls', fort.n > 20 && fort.sets === fort.n && fort.calls <= 12, JSON.stringify(fort)); await shot('1-fort');
// ---- 2. the cabin: the prompt, the sheet, buying takes two taps, it arrives
await p.evaluate(() => { const g = window.__snowtopia.game; window.__me.coins = g.me.coins = 2500; g.transport.room.send(g.me.id, g.transport.room.inv(window.__me)); window.__in(0, 3.2, Math.PI, -0.12); }); await shot('2-plain');
const pr = await p.evaluate(() => { const g = window.__snowtopia.game; window.__in(0, 2.3, Math.PI); g.updateInteract(0.016); const l = g.prompt && g.prompt.label; g.prompt.act(); return { l, cards: document.querySelectorAll('.hi').length, here: document.querySelector('.hi.here b').textContent }; });
await shot('3-sheet');
const buy = await p.evaluate(() => { const g = window.__snowtopia.game, card = () => [...document.querySelectorAll('[data-i]')].find((b) => b.dataset.i === 'sofa_candy'); card().click(); const ask = card().innerText; card().click(); window.__run(50); return { ask, put: g.home.put.sofa, coins: g.me.coins, open: !!document.querySelector('.homesheet') }; });
ok('at the sofa you can change it; buying asks once more, then it arrives and coins go', /sofa/.test(pr.l) && pr.cards === 3 && /Comfy/.test(pr.here) && /Tap again/.test(buy.ask) && buy.put === 'sofa_candy' && buy.coins === 2360 && !buy.open, JSON.stringify({ pr, buy }));
await p.evaluate(() => { const g = window.__snowtopia.game, d = g.profile.data; for (const i of ['rug_paw', 'bed_sleigh', 'corner_globe', 'table_feast', 'play_train', 'wall_aurora', 'light_stars', 'yard_deer']) g.transport.room.message(g.me.id, { t: 'home', i }); d.collected.push('delve_workshop', 'delve_hollow', 'scrap_1', 'scrap_2'); d.pets = ['calf', 'chick', 'yeti', 'fox'].filter(Boolean); d.life.strikes = 1; window.__in(3.9, 3.3, Math.PI + 0.62, -0.16); window.__run(120); }); await shot('4-full');
await p.evaluate(() => window.__in(3.0, 3.2, Math.PI + 0.75, -0.14)); await shot('5-left'); await p.evaluate(() => window.__in(-3.2, 0.2, Math.PI - 1.45, -0.1)); await shot('6-right');
await p.evaluate(() => { for (const i of ['rug_rainbow', 'bed_igloo', 'sofa_cloud', 'corner_penguin', 'table_craft', 'play_slide', 'wall_maple', 'light_disco', 'yard_snowfam']) { const g = window.__snowtopia.game; window.__me.coins = 3000; g.transport.room.message(g.me.id, { t: 'home', i }); } window.__in(3.9, 3.3, Math.PI + 0.62, -0.16); window.__run(120); }); await shot('7-other');
await p.evaluate(() => { const c = window.__c; window.__put(c.x - 13, c.z + 5, Math.PI / 2 + 0.3); window.__run(40); }); await shot('8-outside');
const cost = await p.evaluate(() => { const a = window.__snowtopia, g = a.game; window.__in(0, 3.3, Math.PI, -0.12); const on = { ...a.renderer.stats }; const u = g.home.update; g.home.update = () => { g.home.root.visible = false; }; window.__run(5); const off = { ...a.renderer.stats }; g.home.update = u; return { on, off }; });
res.push('INFO cabin cost ' + JSON.stringify(cost));
// ---- 3. close the game, open it again: the fort and the cabin are still there
await p.evaluate(() => window.__run(100)); const was = await p.evaluate(() => ({ w: window.__snowtopia.game.transport.room.keep.text(), xp: window.__snowtopia.profile.data.xp, name: window.__snowtopia.profile.data.name }));
await p.reload(); await p.waitForSelector('#title', { timeout: 60000 }); await play(p); await p.evaluate(() => window.__run(30));
const back = await p.evaluate(() => { const g = window.__snowtopia.game; return { w: g.transport.room.keep.text(), n: [...g.ents.values()].filter((r) => r.e.k === 'build').length, bed: g.home.put.bed }; });
ok('close and reopen: every piece and the whole cabin are still there', back.w.split('|')[3].split(';').sort().join() === was.w.split('|')[3].split(';').sort().join() && back.n === fort.n && back.bed === 'bed_igloo', JSON.stringify({ a: was.w.length, b: back.w.length, n: back.n, bed: back.bed }));
// ---- 4. a new phone: the save link carries it all; a broken one is refused
const link = await p.evaluate(async () => { const a = window.__snowtopia; await a.ui.saveSheet(); return document.querySelector('#sv').value; }); await shot('9-save');
const p2 = await (await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })).newPage(); p2.on('pageerror', (e) => errs.push('new phone: ' + e.message)); await p2.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
await p2.goto(link.replace('/#', '/?test&solo#').replace('?test&solo?test', '?test')); await p2.waitForSelector('#yes', { timeout: 60000 }); await p2.screenshot({ path: path.join(OUT, 'home-10-load.png') });
const asks = await p2.evaluate(() => ({ t: document.querySelector('.modal').innerText, hash: location.hash })); await p2.tap('#yes'); await p2.waitForTimeout(300);
const moved = await p2.evaluate(() => ({ xp: window.__snowtopia.profile.data.xp, name: window.__snowtopia.profile.data.name })); await play(p2); await p2.evaluate(() => window.__run(30));
const there = await p2.evaluate(() => { const g = window.__snowtopia.game; return { n: [...g.ents.values()].filter((r) => r.e.k === 'build').length, bed: g.home.put.bed }; });
ok('a save link on a new phone asks first, then brings progress, the fort and the cabin', asks.t.includes(was.name) && !asks.hash && moved.xp === was.xp && moved.name === was.name && there.n === fort.n && there.bed === 'bed_igloo', JSON.stringify({ asks, moved, was: was.name, there, len: link.length }));
res.push('INFO link length ' + link.length);
const bad = await p2.evaluate(async () => { const a = window.__snowtopia, x = a.profile.data.xp; await a.ui.loadSheet('SNOW1.zAAAAAAAAAAAAAAAAAAAAAAAAAA'); return { modal: !!document.querySelector('#yes'), same: a.profile.data.xp === x }; });
ok('a broken save is refused and changes nothing', !bad.modal && bad.same, JSON.stringify(bad));
// ---- 5. held upright
await p2.evaluate(() => { const g = window.__snowtopia.game; window.__in(0, 2.3, Math.PI); g.ui.homeSheet(g, 'light'); }); await p2.screenshot({ path: path.join(OUT, 'home-11-portrait.png') });
const fit = await p2.evaluate(() => { const r = document.querySelector('.homesheet').getBoundingClientRect(); return [r.left, r.right]; }); ok('the decorating sheet fits a phone held upright', fit[0] >= 0 && fit[1] <= 390, JSON.stringify(fit));
console.log(res.join('\n'));
const failed = res.some((r) => r.startsWith('FAIL')) || errs.length;
console.log(errs.length ? 'page errors: ' + errs.join(' | ') : 'no page errors');
console.log(failed ? 'HOME CHECKS FAILED' : 'HOME OK');
await b.close(); srv.kill();
process.exit(failed ? 1 : 0);
