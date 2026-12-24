// Browser checks for v0.36: things that open, buttons that work with a thumb still on the stick, launchers that say what
// they are, and hints when you're stuck. Phone landscape with real touches (two fingers at once), clock held and stepped.
// Screenshots in tests/e2e/out/handy-*.png.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const require = createRequire(import.meta.url);
let pw;
for (const p of ['playwright', '/opt/npm-tools/node_modules/playwright']) { try { pw = require(p); break; } catch (e) { /* next */ } }
if (!pw) { console.error('Install Playwright first: npm i -D playwright && npx playwright install chromium'); process.exit(1); }
const PORT = 4860 + Math.floor(Math.random() * 50);
const srv = spawn(process.execPath, ['server/index.js'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT) } });
for (let i = 0; i < 50; i++) { try { if ((await fetch(`http://localhost:${PORT}/healthz`)).ok) break; } catch (e) { /* wait */ } await new Promise((r) => setTimeout(r, 100)); }
const launchOpts = { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] };
if (fs.existsSync('/usr/bin/google-chrome')) launchOpts.executablePath = '/usr/bin/google-chrome';
const b = await pw.chromium.launch(launchOpts);
const ctx = await b.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
await ctx.addInitScript(() => { Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 8 }); Object.defineProperty(navigator, 'deviceMemory', { get: () => 8 }); });
const p = await ctx.newPage(); const errs = [];
p.on('pageerror', (e) => errs.push(e.message + ' ' + (e.stack || '').split('\n')[1]));
await p.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
const res = [];
const ok = (n, c, info) => { res.push((c ? 'PASS ' : 'FAIL ') + n + (info !== undefined && !c ? ' ' + JSON.stringify(info) : '')); };
await p.goto(`http://localhost:${PORT}/?test&solo`); await p.waitForSelector('#title', { timeout: 60000 });
const OUT = path.join(ROOT, 'tests/e2e/out'); fs.mkdirSync(OUT, { recursive: true }); const shot = (n) => p.screenshot({ path: path.join(OUT, 'handy-' + n + '.png') });
await p.evaluate(() => { const a = window.__snowtopia; Object.assign(a.profile.data.tips, { gestures: 1, school: 1, tipBlock: 1, tipCounter: 1, build2: 1 }); a.profile.data.wonderDay = 99999; });
await p.tap('#b-play'); await p.waitForFunction(() => window.__snowtopia.game && window.__snowtopia.game.me && window.__snowtopia.game.me.m && window.__snowtopia.game.transport.room, null, { timeout: 40000 }); await p.waitForTimeout(800);
await p.evaluate(() => {
  const a = window.__snowtopia, g = a.game; a.hold = true; if (g.coach) { g.coach.remove && g.coach.remove(); g.coach = null; } a.ui.closeModal(); a.ui.closeDialog && a.ui.closeDialog();
  const R = window.__R = g.transport.room, me = window.__me = () => R.players.get(g.me.id); R.mobs.thief = false; for (const q of R.players.values()) if (q.imp) q.invuln = 0;
  window.__put = (x, y, z, yaw) => { for (const m of [me().m, g.me.m]) { m.x = x; m.y = y; m.z = z; m.vx = m.vy = m.vz = 0; } me().allowT = 9; if (yaw !== undefined) { g.me.yaw = yaw; g.rig.yaw = yaw; } };
  // (only the last frame of a run is drawn, and waited for: the software GPU would be minutes behind)
  const draw = a.render, gl = a.renderer.gl, px = new Uint8Array(4); window.__run = (n) => { const r = a.render; a.render = () => {}; a.stepFrames(n - 1, 1 / 60); a.render = r; a.stepFrames(1, 1 / 60); if (r === draw) gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); };
  window.__chest = (id) => g.L.chests.find((c) => c.id === id);
});
const cdp = await ctx.newCDPSession(p), T = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id]) => ({ x, y, id })) });
const mid = (sel) => p.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, sel);
const step = (n = 6) => p.evaluate((n) => window.__run(n), n);

// ---- chests: walk up to one with the left thumb and it opens; it looks empty after, and says when it fills up
const C = await p.evaluate(() => {
  const g = window.__snowtopia.game, c = window.__chest('c_hamlet'), W = g.world_view.chests.get(c.id), out = {}; const f = c.rot; window.__put(c.x + Math.sin(f) * 5, g.world.groundAt(c.x + Math.sin(f) * 5, c.z + Math.cos(f) * 5, c.y + 2).y + 0.03, c.z + Math.cos(f) * 5, f + Math.PI); window.__run(10); out.shut = { ang: W.ang, full: W.fill.visible, open: window.__R.chests.get(c.id).open };
  const a9 = window.__snowtopia, r9 = a9.render; let i = 0; for (; i < 160 && !window.__R.chests.get(c.id).open; i++) { g.rig.yaw = Math.atan2(c.x - g.me.m.x, c.z - g.me.m.z); g.input.touchMove = [0, 1]; a9.render = () => {}; a9.stepFrames(1, 1 / 60); a9.render = r9; } g.input.touchMove = [0, 0]; out.frames = i; out.d = Math.hypot(g.me.m.x - c.x, g.me.m.z - c.z); out.open = window.__R.chests.get(c.id).open; window.__run(150); out.after = { ang: W.ang, full: W.fill.visible }; out.coins = window.__me().coins;
  window.__run(130); g.updateInteract(0.016); out.note = g.prompt && { l: g.prompt.label, note: g.prompt.note }; return out;
});
ok('walk up to a chest and it opens by itself, lid and all', !C.shut.open && C.shut.full && Math.abs(C.shut.ang) < 0.01 && C.open && C.d < 2 && C.after.ang < -1.8, C);
ok('an open one looks empty, and says when it fills up again', !C.after.full && C.note && C.note.note && /Empty! It fills up again in/.test(C.note.l), C); await shot('1-empty');
// ---- the prompt works with a thumb on the stick (one finger down already), and so does a plain tap
const two = async (id) => { await p.evaluate((id) => { const g = window.__snowtopia.game, c = window.__chest(id); window.__R.chests.get(id).open = false; g.world_view.setChestOpen(id, false); g.openTried.clear(); const f = c.rot; window.__put(c.x + Math.sin(f) * 2.5, g.world.groundAt(c.x + Math.sin(f) * 2.5, c.z + Math.cos(f) * 2.5, c.y + 2).y + 0.03, c.z + Math.cos(f) * 2.5, f + Math.PI); window.__run(6); }, id); return mid('#prompt'); };
let res2 = []; for (const id of ['c_summit', 'c_falls', 'c_ridge']) { const [x, y] = await two(id); await T('touchStart', [[110, 285, 1]]); await p.waitForTimeout(40); await T('touchStart', [[110, 285, 1], [x, y, 2]]); await p.waitForTimeout(50); await T('touchEnd', [[110, 285, 1]]); await p.waitForTimeout(40); await step(3); res2.push(await p.evaluate((id) => window.__R.chests.get(id).open, id)); await T('touchEnd', []); await step(2); }
ok('"Open chest" works with your other thumb still on the stick', res2.every(Boolean), res2);
{ const [x, y] = await two('c_glimmer'); await p.touchscreen.tap(x, y); await step(3); const one = await p.evaluate(() => window.__R.chests.get('c_glimmer').open); ok('and with a plain tap', one); }
// ---- facing decides: Holly on one side of you, Pip on the other
const F = await p.evaluate(() => { const g = window.__snowtopia.game, A = g.L.npcs.find((q) => q.id === 'keeper'), B = g.L.npcs.find((q) => q.id === 'pip'), mx = (A.x + B.x) / 2, mz = (A.z + B.z) / 2, look = (q) => Math.atan2(q.x - mx, q.z - mz), at = (q) => { window.__put(mx, g.world.groundAt(mx, mz, A.y + 1.5).y + 0.03, mz, look(q)); window.__run(2); g.me.yaw = look(q); g.updateInteract(0.016); return g.prompt && g.prompt.label; }; return { d: Math.hypot(A.x - B.x, A.z - B.z), a: at(A), b: at(B) }; });
ok('with two people in reach you talk to the one you are facing', /Holly/.test(F.a || '') && /Pip/.test(F.b || ''), F);
// ---- the quest board and the presents by the tree
const Q = await p.evaluate(() => { const g = window.__snowtopia.game, a = window.__snowtopia, b = g.L.props.find((q) => q.id === 'questboard'), pile = g.L.props.find((q) => q.type === 'presentPile'), out = {}; window.__put(b.x + Math.sin(b.rot) * 1.6, b.y + 0.03, b.z + Math.cos(b.rot) * 1.6, b.rot + Math.PI); window.__run(4); out.board = g.prompt && g.prompt.label; g.prompt && g.prompt.act(); out.sheet = !!(a.ui.modalEl && /Quests/.test(a.ui.modalEl.innerText)); a.ui.closeModal(); window.__put(pile.x + 1.7, pile.y + 0.03, pile.z, -1.57); window.__run(4); out.pile = g.prompt && g.prompt.label; const t = document.querySelectorAll('.toast').length; g.prompt && g.prompt.act(); out.said = document.querySelectorAll('.toast').length > 0 || t > 0; return out; });
ok('the quest board can be read, and the piles of presents can be shaken', Q.board === 'Read the quest board' && Q.sheet && Q.pile === 'Shake a present' && Q.said, Q);

// ---- launchers: a tap says which one, a hold opens them all, and the Backpack has the same pictures
await p.evaluate(() => { const R = window.__R, me = window.__me(); for (const w of ['slingshot', 'cannon', 'boomerang', 'globe']) me.weapons.add(w); R.send(me.id, R.inv(me)); window.__put(6, window.__snowtopia.game.world.T.heightAt(6, 16) + 0.03, 16, 0); window.__run(4); });
const wb = await mid('#t-weap'); const names = []; for (let i = 0; i < 3; i++) { await T('touchStart', [[110, 285, 1]]); await T('touchStart', [[110, 285, 1], [...wb, 2]]); await p.waitForTimeout(50); await T('touchEnd', [[110, 285, 1]]); await p.waitForTimeout(40); await T('touchEnd', []); await step(3); names.push(await p.evaluate(() => { const e = document.querySelector('#wtag'), g = window.__snowtopia.game; return [g.me.weapon, e.classList.contains('on'), e.querySelector('b').textContent, e.querySelector('small').textContent, !!e.querySelector('svg')]; })); }
ok('changing launcher says what it is and what it is good at', names.length === 3 && new Set(names.map((n) => n[2])).size === 3 && names.every((n) => n[1] && n[2].length > 4 && n[3].length > 4 && n[4]), names); await p.waitForTimeout(200); await shot('2-launcher');
const fit = await p.evaluate(() => { const r = document.querySelector('#wtag').getBoundingClientRect(), g = document.querySelector('.t-gear').getBoundingClientRect(); return [r.left >= 0, r.right <= innerWidth, r.bottom <= g.top + 1]; }); ok('its label fits over the button', fit.every(Boolean), fit);
const before = await p.evaluate(() => window.__snowtopia.game.me.weapon); await T('touchStart', [[...wb, 1]]); await p.waitForTimeout(560); await T('touchEnd', []); await p.waitForTimeout(80);
const bag = await p.evaluate(() => { const g = window.__snowtopia.game, m = window.__snowtopia.ui.modalEl; return { inv: m && m.dataset.k, cards: m ? [...m.querySelectorAll('.inv')].map((b) => [b.dataset.w, !!b.querySelector('.ic svg'), b.querySelector('.ic svg').innerHTML === document.querySelector('#t-wi svg').innerHTML]) : [], w: g.me.weapon }; });
ok('holding the button opens the Backpack without changing anything, each launcher with its picture', bag.inv === 'inv' && bag.w === before && bag.cards.length >= 5 && bag.cards.every((c) => c[1]) && bag.cards.filter((c) => c[2]).map((c) => c[0]).join() === before, bag); await shot('3-backpack'); await p.evaluate(() => window.__snowtopia.ui.closeModal());

// ---- hints: stuck in the gorge, Bjorn helps out; doing something starts the wait again
const H = await p.evaluate(async () => {
  const a = window.__snowtopia, g = a.game, R = window.__R, me = window.__me(), out = {}, r = a.render; for (const q of ['welcome', 'icebound']) me.quests[q] = { step: 9, n: 0, done: true, got: [] }; me.quests.footprints = { step: 0, n: 0, done: false, got: [] }; me.collected.add('delve_workshop'); a.profile.data.collected.push('delve_workshop'); R.syncQuests(me); window.__run(2);
  const d = g.L.delves.hollow, D = d.D, [ox, oy, oz] = D.origin; window.__put(...d.door.out); window.__run(4); g.send({ t: 'dlv', a: 'enter', d: 'hollow' }); window.__run(20); for (const id of R.delve.st.hollow.imps[0]) { const q = R.players.get(id); q.brain.throwT = 9999; } const here = () => { window.__put(ox + 1, oy + 0.03, oz + 19.5, 0); me.warmth = 100; for (const id of R.delve.st.hollow.imps[0]) { const q = R.players.get(id); if (q && q.brain) q.brain.throwT = 99; } };
  document.querySelectorAll('.toast,.banner').forEach((e) => e.remove()); a.render = () => {}; const cards = () => [...document.querySelectorAll('.hintcard')].map((e) => e.innerText.replace(/\n/g, ' ')); const wait = (s) => { for (let t = 0; t < s; t += 0.5) { here(); a.stepFrames(5, 0.1); } };
  wait(30); out.early = cards(); wait(16); out.first = cards(); out.line = g.guide.line; document.querySelectorAll('.hintcard').forEach((e) => e.remove()); wait(48); out.second = cards(); document.querySelectorAll('.hintcard').forEach((e) => e.remove());
  const q = R.players.get([...R.delve.st.hollow.imps[0]][0]); q.invuln = 0; R.damage(q, 999, me.id, null, { x: q.m.x, y: q.m.y, z: q.m.z }); wait(35); out.reset = cards(); out.line2 = g.guide.line; g.settings.set('guide', false); wait(60); out.off = cards(); g.settings.set('guide', true); a.render = r; return out;
});
ok('nothing for the first half minute; then Big Bjorn has a clue, and later a plainer one', !H.early.length && H.first.length === 1 && /Big Bjorn/.test(H.first[0]) && H.second.length === 1 && H.second[0] !== H.first[0], H);
ok('getting somewhere starts the wait again; the helper switched off means no hints', !H.reset.length && /2 left/.test(H.line2) && !H.off.length, H);
await p.evaluate(() => { const g = window.__snowtopia.game; g.guide.t = 0; window.__run(3); g.ui.hint('They\'re only just over the gap. A snowball will get there!', 'Big Bjorn'); }); await p.waitForTimeout(500);
const where = await p.evaluate(() => { const r = document.querySelector('.hintcard').getBoundingClientRect(); return { l: r.left, r: r.right, w: innerWidth, b: r.bottom, h: innerHeight }; }); ok('it sits at the side, whole and out of the middle', where.l >= 0 && where.r < where.w * 0.36 && where.b < where.h, where); await shot('4-hint');
await p.tap('#t-menu'); await p.waitForTimeout(150); const M = await p.evaluate(() => (document.querySelector('#tm-now') || { innerText: '' }).innerText); ok('the menu says what to do now', /What to do now/i.test(M) && /Frost Imps across the gap/.test(M), M); await shot('5-menu');
await p.tap('#tm-now'); await p.waitForTimeout(150); const S = await p.evaluate(() => { const n = document.querySelector('.qnow'); return n && { t: n.innerText, how: n.querySelectorAll('li').length }; }); ok('and the quest list says how', S && /Frost Imps across the gap/.test(S.t) && S.how === 2, S); await shot('6-quests');
await p.evaluate(() => window.__snowtopia.ui.closeModal());

// ---- a castle battle has no treasure of its own, so there are no chests standing about that never open
await p.evaluate(() => { const a = window.__snowtopia; a.hold = false; a.startSolo('teamBattle', 8); }); await p.waitForFunction(() => window.__snowtopia.game && window.__snowtopia.game.mode && window.__snowtopia.game.mode.teams && window.__snowtopia.game.me, null, { timeout: 40000 }); await p.waitForTimeout(500);
const B = await p.evaluate(() => { const g = window.__snowtopia.game; return { chests: [...g.world_view.chests.values()].filter((c) => c.n.visible).length }; }); ok('no chests in a castle battle', B.chests === 0, B);
ok('no errors', !errs.length, errs);
console.log(res.join('\n')); await b.close(); srv.kill(); process.exit(res.some((r) => r.startsWith('FAIL')) ? 1 : 0);
