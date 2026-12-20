// Browser checks for game feel (v0.10): chunky impacts and splats, heavier fully packed throws (cue, comet,
// camera kick, shove), launcher personalities (peppermint balls that boing, a chaotic blizzard flurry, Santa's
// ornament with stars and confetti), bigger crits (3D stars, dizzy stars on a bonk), perfect-dodge
// afterimages, funny freeze poses, and thaws you can see (progress ring, warm ice, shatter, shared credit).
// The game clock is held and stepped frame by frame so timing is exact on a slow software renderer.
// Phone landscape with touch.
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
const b = await pw.chromium.launch(launchOpts);
const ctx = await b.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
const p = await ctx.newPage(); const errs = [];
p.on('pageerror', (e) => errs.push(e.message));
await p.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
await p.goto(BASE); await p.waitForSelector('#title', { timeout: 60000 });
await p.evaluate(() => { const a = window.__snowtopia; a.profile.data.tips.gestures = 1; a.profile.data.tips.tipBlock = 1; a.profile.data.tips.tipCounter = 1; });
const res = [];
const ok = (n, c, info) => res.push((c ? 'PASS ' : 'FAIL ') + n + (info ? ' ' + info : ''));
await p.evaluate(() => window.__snowtopia.startSolo('teamBattle', 8));
await p.waitForFunction(() => window.__snowtopia.game && window.__snowtopia.game.me && window.__snowtopia.game.transport.room && window.__snowtopia.game.transport.room.state === 'playing', null, { timeout: 40000 });
// hold the clock; park the bots; helpers to place everyone in an open lane of the arena
await p.evaluate(() => {
  const a = window.__snowtopia, g = a.game, r = g.transport.room, rp = r.players.get(g.me.id);
  a.hold = true;
  for (const q of r.players.values()) if (q.bot) { q.brain.thinkT = 1e9; q.brain.throwT = 1e9; q.parkAt = [-60 - Math.random() * 10, 100]; }
  const orig = a.frame.bind(a);
  a.frame = (dt) => { for (const q of r.players.values()) if (q.bot && q.parkAt) { q.m.x = q.parkAt[0]; q.m.z = q.parkAt[1]; q.m.y = r.T.heightAt(q.m.x, q.m.z); q.m.vx = q.m.vz = 0; q.dodgeT = 0; if (q.parkAt[2] !== undefined) q.yaw = q.parkAt[2]; } orig(dt); };
  window.__rp = rp; window.__foe = [...r.players.values()].find((q) => q.bot && q.team !== rp.team);
  window.__setup = (fx, fz) => {
    const mx = -13, mz = 109, yaw = Math.PI / 2;
    rp.m.x = mx; rp.m.z = mz; rp.m.y = r.T.heightAt(mx, mz); g.me.m.x = mx; g.me.m.z = mz; g.me.m.y = rp.m.y; g.me.m.vx = g.me.m.vz = 0;
    g.rig.yaw = yaw; g.me.yaw = yaw; g.rig.pitch = -0.12; g.lastLookT = -9; rp.invuln = 0;
    const f = window.__foe; f.parkAt = [fx, fz, yaw + Math.PI]; f.warmth = f.maxWarmth; f.invuln = 0;
    if (f.frozen) r.thaw(f, null);
  };
  window.__give = (w) => { rp.weapons.add(w); rp.ammo[w] = 20; g.me.weapons = [...rp.weapons]; g.me.ammo[w] = 20; g.equip(w); rp.weapon = w; rp.reloadT = 0; g.me.reloadT = 0; g.me.lastThrow = -9; rp.lastThrow = -99; r.time += 2; };
});
const step = (n, dt = 1 / 30) => p.evaluate(([n, dt]) => window.__snowtopia.stepFrames(n, dt), [n, dt]);
const ev = (fn, arg) => p.evaluate(fn, arg);

// ---- a fully packed throw: the cue, the comet, a heavy burst with chunks and splats, the shove, the camera kick
await ev(() => window.__setup(-3, 109)); await step(10);
await ev(() => window.__snowtopia.game.input.hold('throw', true));
await step(30);
const packed = await ev(() => { const g = window.__snowtopia.game; return { cue: !!g.me.packedCue, full: document.querySelector('#xh').classList.contains('full'), aura: g.effects.auras.has('charge'), held: +g.me.view.hand.children[0].scale[0].toFixed(2) }; });
ok('packing a snowball: a "fully packed" cue (sound, sparkle, crosshair pulse), the ball grows in your hand', packed.cue && packed.full && packed.aura && packed.held > 1.4, JSON.stringify(packed));
await ev(() => window.__snowtopia.game.input.hold('throw', false));
await step(2);
const flight = await ev(() => { const g = window.__snowtopia.game, bl = [...g.snowballs.balls.values()].filter((x) => x.owner === g.me.id); return { n: bl.length, c: bl[0] && bl[0].c, kick: Math.abs(g.rig.kv[0]) + Math.abs(g.rig.ko[0]), pow: g.me.view.throwPow }; });
ok('a fully packed throw is a big one: heavy ball, a camera shove, a bigger wind-up', flight.n === 1 && flight.c >= 0.95 && flight.kick > 0.05 && flight.pow > 0.9, JSON.stringify(flight));
let hit = null;
for (let i = 0; i < 20 && !hit; i++) { await step(2); hit = await ev(() => { const g = window.__snowtopia.game; return g.snowballs.balls.size === 0 ? { chunks: g.effects.chunks.list.length, stars: g.effects.stars.list.length, warm: window.__foe.warmth, max: window.__foe.maxWarmth } : null; }); }
ok('the burst throws out chunky snow and a starburst (a packed throw always crits)', hit && hit.chunks > 15 && hit.stars >= 6 && hit.warm < hit.max, JSON.stringify(hit));
// chunks fly out at random speeds, so give them up to 1.5 s (they live 1.4 to 2.6 s) rather than one fixed frame
let settled = null;
for (let i = 0; i < 9; i++) { await step(5); settled = await ev(() => { const g = window.__snowtopia.game, rest = g.effects.chunks.list.filter((q) => q.rest).length; return { rest, decals: g.effects.decals.list.filter(Boolean).length, t: 0 }; }); settled.t = +((i + 1) * 5 / 30).toFixed(2); if (settled.rest > 3) break; }
ok('snow chunks settle on the ground for a moment', settled.rest > 3, JSON.stringify(settled));
await p.screenshot({ path: path.join(OUT, 'juice-packed.png') });
// a light throw onto the snow leaves a splat mark
await ev(() => { const g = window.__snowtopia.game; window.__give('snowball'); g.aimPoint = [-6, window.__snowtopia.game.transport.room.T.heightAt(-6, 109), 109]; g.fire(0.3); });
await step(25);
const splat = await ev(() => window.__snowtopia.game.effects.decals.list.filter(Boolean).length);
ok('snowballs leave splat marks where they burst', splat >= 1, 'decals ' + splat);

// ---- candy cane: peppermint balls that boing along the ground
await ev(() => window.__setup(30, 140)); await step(5);
await ev(() => { const g = window.__snowtopia.game; window.__give('candycane'); g.aimPoint = [-7, window.__snowtopia.game.transport.room.T.heightAt(-7, 109), 109]; g.fire(0.4); });
let maxNb = 0, style = '';
for (let i = 0; i < 40; i++) { await step(2); const s = await ev(() => { const bl = [...window.__snowtopia.game.snowballs.balls.values()][0]; return bl ? { nb: bl.nb || 0, st: bl.style } : null; }); if (!s) break; maxNb = Math.max(maxNb, s.nb); style = s.st; }
ok('candy cane snowballs are peppermint swirls that boing along the ground', style === 'mint' && maxNb >= 2, JSON.stringify({ style, boings: maxNb }));

// ---- blizzard: a chaotic flurry of snowballs and ice chips
await ev(() => { const g = window.__snowtopia.game; window.__give('blizzard'); g.aimPoint = [-1, 1, 109]; g.fire(0.3); });
await step(3);
const bl = await ev(() => { const bs = [...window.__snowtopia.game.snowballs.balls.values()]; return { n: bs.length, styles: [...new Set(bs.map((x) => x.style))].sort().join(','), sizes: new Set(bs.map((x) => x.r.toFixed(3))).size, wob: bs.every((x) => x.wob) }; });
ok('the Blizzard Blaster throws a wild flurry (snowballs and ice chips, all different, fluttering)', bl.n === 6 && bl.styles === 'plain,shard' && bl.sizes >= 4 && bl.wob, JSON.stringify(bl));
await step(30);

// ---- Santa: an ornament with a starry flourish, bursting like a present, warming friends
await ev(() => window.__setup(-3, 109)); await step(5);
const s0 = await ev(() => window.__snowtopia.game.effects.stars.list.length);
await ev(() => { const g = window.__snowtopia.game; window.__give('santa'); g.aimPoint = [-3, 1, 109]; g.fire(0.3); });
await step(1);
const s1 = await ev(() => { const g = window.__snowtopia.game, b0 = [...g.snowballs.balls.values()][0]; return { style: b0 && b0.style, stars: g.effects.stars.list.length }; });
let pres = null;
for (let i = 0; i < 25 && !pres; i++) { await step(2); pres = await ev(() => { const g = window.__snowtopia.game; return g.snowballs.balls.size === 0 ? { flat: g.effects.chunks.list.filter((q) => q.flat).length, stars: g.effects.stars.list.length } : null; }); }
ok("Santa's launcher: a Christmas ornament, a ring of stars on the throw, confetti and stars on the burst", s1.style === 'ornament' && s1.stars >= s0 + 4 && pres && pres.flat >= 15, JSON.stringify({ s0, s1, pres }));

// ---- a head bonk: cartoon stars circle the head
await ev(() => window.__setup(-4, 109)); await step(10);
await ev(() => { const g = window.__snowtopia.game, r = g.transport.room; r.critFor = () => [1.5, 'head']; window.__give('snowball'); g.aimPoint = [-4, 1.6, 109]; g.fire(0.3); });
let orb = 0;
for (let i = 0; i < 15 && !orb; i++) { await step(2); orb = await ev(() => window.__snowtopia.game.effects.stars.list.filter((q) => q.orbit).length); }
await ev(() => { const r = window.__snowtopia.game.transport.room; delete r.critFor; });
ok('a head bonk crit: dizzy stars circle the bonked head', orb >= 4, 'orbiting ' + orb);

// ---- perfect dodge: afterimages and slow motion
await ev(() => window.__setup(30, 140)); await step(5);
await ev(() => { const g = window.__snowtopia.game; g.me.m.vx = -7; g.wantSlide = true; }); await step(2);
await ev(() => window.__snowtopia.game.transport.room.perfectDodge(window.__rp, null)); await step(8);
const pd = await ev(() => { const g = window.__snowtopia.game; return { ghosts: g.effects.ghosts.list.length, slow: (g.slowT || 0) > 0, flash: !!document.querySelector('.edgeflash.speed') }; });
ok('a perfect dodge leaves icy afterimages, slows time and rushes speed lines in', pd.ghosts >= 2 && pd.slow && pd.flash, JSON.stringify(pd));
await step(30);

// ---- freeze: a funny pose (the same one the server picked), the ice pops in
await ev(() => window.__setup(-7.5, 109)); await step(5);
await ev(() => { const r = window.__snowtopia.game.transport.room, f = window.__foe; f.invuln = 0; f.dodgeT = 0; r.freeze(f, window.__rp); });
await step(3);
const frz = await ev(() => { const g = window.__snowtopia.game, f = window.__foe, v = g.players.get(f.id); return { server: f.pose, client: v.view.pose, ice: v.view.ice.visible, pop: v.view.iceT < 0.32 }; });
ok('a frozen player strikes the funny pose the server picked, and the ice pops in', frz.server === frz.client && frz.server >= 0 && frz.server < 7 && frz.ice, JSON.stringify(frz));
await step(10);
// ---- thaw: a friend comes over; progress ring, warm ice, then the ice shatters and everyone celebrates
await ev(() => { const r = window.__snowtopia.game.transport.room, f = window.__foe, al = [...r.players.values()].find((q) => q.bot && q.team === f.team && q !== f); al.parkAt = [f.m.x + 0.6, f.m.z + 1.3, Math.PI]; window.__al = al; });
await step(24);
const th = await ev(() => { const g = window.__snowtopia.game, v = g.players.get(window.__foe.id); return { tv: v.thawV, k: +v.view.thawK.toFixed(2), ring: g.effects.auras.has('thaw' + v.id), warm: v.view.iceMat.emissive[0] > 0.05 }; });
ok('a thaw in progress: the ice glows warm and a ring on the snow fills up', th.tv > 0.2 && th.ring && th.warm, JSON.stringify(th));
await p.screenshot({ path: path.join(OUT, 'juice-thawing.png') });
let freed = null;
for (let i = 0; i < 20 && !freed; i++) { await step(3); freed = await ev(() => { const g = window.__snowtopia.game, v = g.players.get(window.__foe.id); return !window.__foe.frozen ? { emote: v.view.emote, chunks: g.effects.chunks.list.length, helper: g.players.get(window.__al.id).view.emote } : null; }); }
ok('thawed: the ice shatters, the freed friend shakes it off and the rescuer cheers', freed && freed.emote === 6 && freed.helper === 4 && freed.chunks > 15, JSON.stringify(freed));

// ---- and when I'm the one frozen, the HUD shows the thaw and I'm told who saved me
await ev(() => { const r = window.__snowtopia.game.transport.room, rp = window.__rp, al = [...r.players.values()].find((q) => q.bot && q.team === rp.team); rp.invuln = 0; r.freeze(rp, window.__foe); al.parkAt = [rp.m.x + 1, rp.m.z + 0.8, 0]; });
await step(20);
const meTh = await ev(() => { const e = document.querySelector('#frz'); return { thawing: e.classList.contains('thawing'), text: e.textContent.slice(0, 40) }; });
ok('frozen and being thawed: the HUD says a friend is warming you up', meTh.thawing && /Thawing/.test(meTh.text), JSON.stringify(meTh));
let saved = null;
for (let i = 0; i < 20 && !saved; i++) { await step(3); saved = await ev(() => (!window.__rp.frozen ? { pop: document.querySelector('#hud .pop').textContent, banner: (document.querySelector('.banner') || {}).textContent || '' } : null)); }
ok('free again: a FREE! pop and a "saved you" banner', saved && saved.pop === 'FREE!' && /saved you/.test(saved.banner), JSON.stringify(saved));
await p.screenshot({ path: path.join(OUT, 'juice-free.png') });

// ---- Reduced Motion turns off camera kicks
await ev(() => { const a = window.__snowtopia; a.settings.set('reducedMotion', true); const g = a.game; g.rig.kv = [0, 0]; g.rig.ko = [0, 0]; g.rig.fovP = 0; g.kick(2, 1, 5); });
const rm = await ev(() => { const g = window.__snowtopia.game; return Math.abs(g.rig.kv[0]) + Math.abs(g.rig.fovP); });
await ev(() => window.__snowtopia.settings.set('reducedMotion', false));
ok('Reduced Motion: no camera kicks', rm === 0, String(rm));

ok('no page errors', errs.length === 0, errs.join(' | '));
for (const l of res) console.log(l);
await b.close(); srv.kill();
const failed = res.filter((l) => l.startsWith('FAIL')).length;
console.log(failed ? 'JUICE CHECKS FAILED' : 'JUICE OK');
process.exit(failed ? 1 : 0);
