// Browser checks for the Cookie Knight, the Snow Mole and the Hat Bandit (v0.29), phone landscape with touch, clock held
// and stepped, fought with the real throw code. Screenshots in tests/e2e/out/mobs-*.png.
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
const PORT = 4660 + Math.floor(Math.random() * 50);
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
const shot = (n) => p.screenshot({ path: path.join(OUT, 'mobs-' + n + '.png') });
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
  // one of them, brought here to live, everyone else away; the camera and you turned to face it
  const M = room.mobs; M.thief = false; window.__M = M; window.__room = room; window.__me = me;
  window.__only = (kind, x, z) => { let c = null; for (const q of [...room.players.values()]) if (q.imp) { if (q.mob === kind && !c) c = q; else { room.players.delete(q.id); room.broadcast({ t: 'pl', id: q.id }); } } if (!c && kind) c = room.addImp({ x, z, r: 14 }, false, kind); if (c) { c.home = { x, z, r: 14 }; const y = g.world.T.heightAt(x, z); c.m.x = x; c.m.y = y; c.m.z = z; c.m.vx = c.m.vz = 0; c.invuln = 0; } room.timers = []; return c && c.id; };
  window.__face = (id, turn = 0) => { const c = g.players.get(id); if (!c) return; const yaw = Math.atan2(c.x - g.me.m.x, c.z - g.me.m.z) + turn; g.rig.yaw = yaw; g.me.yaw = yaw; g.rig.pitch = -0.12; };
  window.__throw = (id, charge = 0) => { window.__face(id); window.__run(2); g.me.ammo.snowball = 6; g.me.reload = 0; me.ammo.snowball = 6; me.reloadT = 0; me.lastThrow = -9; g.fire(charge); window.__run(22); };
});
const S = (id) => p.evaluate((id) => { const g = window.__snowtopia.game, c = window.__room.players.get(id), v = g.players.get(id); return c && v ? { k: c.ms.k, ck: c.ck, w: Math.round(c.warmth), under: !!c.under, hat: c.hat || null, cookie: v.view.mob.cookie ? v.view.mob.cookie.visible : null, vck: v.view.mob.ck, heap: v.view.mob.heap ? v.view.mob.heap.visible : null, body: v.view.body.visible, tag: (() => { for (const t of g.ui.tags.values()) if (t.p === v) return t.vis; return null; })(), d: Math.hypot(v.x - g.me.m.x, v.z - g.me.m.z) } : null; }, id);
const stats = () => p.evaluate(() => { const g = window.__snowtopia.game; return { ...g.profile.data.life }; });

// ---- 1. the Cookie Knight
let id = await p.evaluate(() => { window.__put(60, 78, 0); const id = window.__only('knight', 60, 85); window.__M.go(window.__room.players.get(id), 'guard'); const c = window.__room.players.get(id); c.yaw = Math.PI; c.brain.throwT = 99; c.brain.bumpT = 99; window.__run(20); window.__face(id); window.__run(8); return id; });
await p.evaluate((id) => { window.__face(id, 0.2); window.__run(3); }, id); await shot('1-knight'); const k0 = await S(id);
ok('a Cookie Knight stands behind his cookie, whole and smiling', k0 && k0.k === 'guard' && k0.cookie && k0.vck === 0, JSON.stringify(k0));
let k1 = null; for (let i = 0; i < 3 && !(k1 && k1.ck); i++) { await p.evaluate((id) => window.__throw(id), id); if (!i) await shot('2-crunch'); k1 = await S(id); } // (he's walking about: a throw can go wide)
ok('a snowball from the front only takes a bite out of it', k1.ck === 1 && k1.vck === 1 && k1.w === k0.w, JSON.stringify(k1));
await p.evaluate((id) => { window.__throw(id, 1); }, id); const k2 = await S(id);
let kb = null; for (let i = 0; i < 3 && !(kb && kb.ck === 4); i++) { await p.evaluate((id) => window.__throw(id, 1), id); kb = await S(id); } await shot('3-crumbled');
const st0 = await stats();
ok('packed snowballs crumble it: it is gone from his arm, he sees stars, and it counts', k2.ck > k1.ck && kb.ck === 4 && kb.cookie === false && kb.k === 'broke' && st0.cookies === 1, JSON.stringify({ k2, kb, c: st0.cookies }));
await p.evaluate(() => window.__run(130)); await shot('4-panic');
ok('then he runs about in a panic', (await S(id)).k !== 'guard');
// from behind
id = await p.evaluate(() => { const id = window.__only(null) || window.__only('knight', 60, 85); const c = window.__room.players.get(id); c.yaw = 0; c.brain.throwT = 99; c.brain.bumpT = 99; c.brain.thinkT = 99; c.brain.target = null; c.brain.goal = null; window.__put(60.4, 80.5, 0); window.__run(20); window.__face(id); window.__run(6); return id; });
await p.evaluate((id) => { window.__face(id, 0.2); window.__run(3); }, id); await shot('5-behind'); const b0 = await S(id); await p.evaluate((id) => { window.__room.players.get(id).yaw = 0; window.__throw(id); }, id); const b1 = await S(id); await shot('6-sneaky');
ok('a snowball in the back lands, hard, and leaves the cookie alone', b1.w < b0.w - 20 && b1.ck === 0, JSON.stringify({ b0, b1 }));

// ---- 2. the Snow Mole
id = await p.evaluate(() => { window.__put(64, 84, 0); const id = window.__only('mole', 64, 96); window.__M.go(window.__room.players.get(id), 'under'); window.__room.players.get(id).under = true; window.__run(40); window.__face(id); window.__run(20); window.__face(id); window.__run(4); return id; });
await p.evaluate((id) => { window.__face(id, 0.2); window.__run(3); }, id); await shot('7-heap'); const m0 = await S(id); const clods = await p.evaluate(() => window.__snowtopia.game.mobs.clods.count);
ok('a mole swims towards you under a moving heap, leaving a furrow; you can\'t see him', m0.under && m0.heap && !m0.body && clods > 4, JSON.stringify({ m0, clods }));
let up = null; for (let i = 0; i < 60 && !up; i++) { await p.evaluate((id) => { window.__face(id); window.__run(10); }, id); const q = await S(id); if (q.k === 'up') up = q; }
await p.evaluate((id) => { window.__run(28); window.__face(id, 0.2); window.__run(4); }, id); await shot('8-up');
ok('up he pops, out of a crater, helmet lamp and all', up && !up.under && (await S(id)).body, JSON.stringify(up));
await p.evaluate((id) => { window.__run(60); window.__face(id); window.__run(2); }, id); await shot('8b-throw');
// back under, then jump on him
let un = null; for (let i = 0; i < 60 && !un; i++) { await p.evaluate(() => window.__run(10)); const q = await S(id); if (q.k === 'under') un = q; }
await p.evaluate((id) => { const g = window.__snowtopia.game, c = window.__room.players.get(id), me = window.__me; c.brain.stunT = 99; c.m.vx = c.m.vz = 0; window.__run(20); window.__put(c.m.x + 0.4, c.m.z - 0.3, 0); for (const m of [me.m, g.me.m]) { m.y += 1.6; m.grounded = false; m.vy = 0; } window.__run(34); window.__face(id); }, id);
const m1 = await S(id), st1 = await stats(); await p.evaluate(() => window.__run(6)); await shot('9-boop');
const air = await p.evaluate(() => window.__snowtopia.game.me.m.y - window.__snowtopia.game.world.T.heightAt(window.__snowtopia.game.me.m.x, window.__snowtopia.game.me.m.z));
ok('jumping on the heap boops him out, dizzy; you bounce up again, and it counts', m1.k === 'dizzy' && st1.boops === 1 && air > 0.4, JSON.stringify({ m1, b: st1.boops, air }));

// ---- 3. the Hat Bandit
id = await p.evaluate(() => { window.__only(null); window.__put(60, 84, 0); window.__run(10); const c = window.__M.callBandit(window.__me); window.__run(6); return c && c.id; });
let sn = null; for (let i = 0; i < 80 && !sn; i++) { await p.evaluate(() => { window.__put(60, 84, 0); window.__run(10); }); const q = await S(id); if (q && q.k === 'sneak' && q.d < 6) sn = q; }
await p.evaluate((id) => { const g = window.__snowtopia.game, c = g.players.get(id); g.rig.yaw = Math.atan2(c.x - g.me.m.x, c.z - g.me.m.z) + 0.25; g.rig.pitch = -0.1; window.__run(3); }, id); await shot('10-sneak');
ok('he creeps up behind you, and nothing gives him away but the giggling: no name, no dot', sn && sn.tag !== true, JSON.stringify(sn));
// (turn and look: he's a bush)
await p.evaluate((id) => { for (let i = 0; i < 6; i++) { window.__face(id); window.__me.yaw = window.__snowtopia.game.rig.yaw; window.__run(6); } }, id); const bush = await S(id); await p.evaluate((id) => { window.__face(id, 0.2); window.__run(3); }, id); await shot('11-bush');
ok('look round and he is a perfectly ordinary bush', bush && (bush.k === 'statue' || bush.k === 'dash'), JSON.stringify(bush));
let got = null; for (let i = 0; i < 120 && !got; i++) { await p.evaluate(() => { window.__put(60, 84, 0); window.__run(6); }); const q = await S(id); if (q && q.hat) got = q; }
await p.evaluate((id) => { window.__run(34); window.__face(id, 0.12); window.__run(4); }, id); await shot('12-snatched');
const bare = await p.evaluate((id) => { const g = window.__snowtopia.game; g.rig.yaw += Math.PI * 0.6; window.__run(30); return { goal: (g.guide.goals()[0] || {}).label, hat: g.me.view.hatNode.visible, stack: g.players.get(id).view.mob.stack.children.length, wp: [...document.querySelectorAll('.wp')].filter((e) => e.style.display !== 'none').map((e) => e.innerText.replace(/\s+/g, ' ')).join('|') }; }, id);
ok('your hat is off your head and on his, and the quest helper points at him', got && bare.hat === false && bare.stack >= 1 && bare.goal === 'Your hat!' && /\d+ m/.test(bare.wp), JSON.stringify({ got, bare }));
let tn = null; for (let i = 0; i < 60 && !tn; i++) { await p.evaluate((id) => { window.__run(6); const g = window.__snowtopia.game, c = g.players.get(id); if (c && Math.hypot(c.x - g.me.m.x, c.z - g.me.m.z) > 11) { const l = Math.hypot(c.x - g.me.m.x, c.z - g.me.m.z); window.__put(c.x - (c.x - g.me.m.x) / l * 9, c.z - (c.z - g.me.m.z) / l * 9, 0); } window.__face(id, 0.1); }, id); const q = await S(id); if (q && q.k === 'taunt') tn = q; }
await p.evaluate((id) => { window.__run(14); window.__face(id, 0.2); window.__run(2); }, id); await shot('13-taunt'); ok('he stops to show it off', !!tn);
let hit = null; for (let i = 0; i < 12 && !hit; i++) { await p.evaluate((id) => { const g = window.__snowtopia.game, c = window.__room.players.get(id); if (!c) return; window.__put(c.m.x - Math.sin(c.yaw) * 4, c.m.z - Math.cos(c.yaw) * 4, 0); window.__face(id); window.__run(1); g.lockPref = g.players.get(id); window.__throw(id); }, id); const q = await S(id); if (q && !q.hat) hit = q; } await shot('14-saved');
await p.evaluate(() => window.__run(90)); const st2 = await stats(), back = await p.evaluate(() => ({ hat: window.__snowtopia.game.me.view.hatNode.visible, fly: window.__snowtopia.game.mobs.flying.length })); await shot('15-back');
ok('one snowball and the hat flies home to your head; it counts', !!hit && back.hat && back.fly === 0 && st2.hatsback === 1, JSON.stringify({ hit, back, h: st2.hatsback }));

// ---- 4. the quest, the meadow and what it all costs
const q = await p.evaluate(() => { const g = window.__snowtopia.game, me = window.__me, R = window.__room; me.quests.rascals = { step: 0, n: 0, got: [] }; R.syncQuests(me); g.profile.data.track = 'rascals'; window.__put(40, 60, 0.5); window.__run(20); const a = g.guide.goals().map((v) => v.label).join(); me.quests.rascals.step = 1; R.syncQuests(me); window.__run(20); const b = g.guide.goals().map((v) => v.label).join(); delete g.profile.data.track; return { a, b }; });
ok('the quest helper knows where Cookie Knights and Snow Moles live', /Cookie Knights/.test(q.a) && /Molehill Meadow/.test(q.b), JSON.stringify(q));
const cost = await p.evaluate(() => {
  const a = window.__snowtopia, g = a.game, R = window.__room, gl = a.renderer.gl, px = new Uint8Array(4);
  window.__only(null); window.__put(64, 74, 0); g.rig.pitch = -0.1; window.__run(20); const s0 = { ...a.renderer.stats };
  const ids = []; for (const [k, x, z] of [['mole', 60, 84], ['mole', 64, 87], ['mole', 68, 84]]) { const c = R.addImp({ x, z, r: 6 }, false, k); const y = g.world.T.heightAt(x, z); c.m.x = x; c.m.y = y; c.m.z = z; ids.push(c.id); } window.__run(40); window.__put(64, 74, 0); window.__run(10); const s1 = { ...a.renderer.stats };
  let ms = 0; const n = 400; const t0 = performance.now(); for (let i = 0; i < n; i++) g.mobs.update(1 / 60); ms = (performance.now() - t0) / n; void gl; void px;
  // an imp coming back costs next to nothing now
  const V = g.me.view.constructor, t1 = performance.now(); for (let i = 0; i < 10; i++) new V(g, { id: 'z', char: 'imp', cos: {}, imp: true }).dispose(); const imp = (performance.now() - t1) / 10;
  return { calls: [s0.calls ?? s0.draws, s1.calls ?? s1.draws], tris: [s0.tris, s1.tris], ms: +ms.toFixed(3), imp: +imp.toFixed(2) };
});
await shot('16-meadow');
ok('three moles about: a few more draws, next to no script time; an imp coming back no longer stutters', cost.ms < 0.5 && cost.imp < 12, JSON.stringify(cost));
ok('no errors', errs.length === 0, errs.join(' | '));
console.log(res.join('\n')); console.log('cost', JSON.stringify(cost));
await b.close(); srv.kill(); process.exit(res.some((r) => r.startsWith('FAIL')) ? 1 : 0);
