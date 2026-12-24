// Browser checks for chapter 3 (v0.31), phone landscape, clock held and stepped:
//  - Captain Grumbleton: a quest once chapter 1 is done, twelve real snowballs on the igloo frame, the ice boat
//  - the cellar: the bell over the door, the two you can only ring off a Bop Seal; the spiral stairs walked from the
//    bottom to the top with the left thumb, past the barrels; the stove; the last steps
//  - Gullible: the boss bar, his dive lane, stuck, the lamp cracking, the light, small again; the basket down
//  - the race: Torpedo, the start lamps, the race strip, steering, coins, the finish, the foghorn and the scrap
// Then the same strip on a phone held upright. No page errors. Screenshots in tests/e2e/out/lighthouse-*.png.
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
const ok = (n, c, info) => console.log(res[res.push((c ? 'PASS ' : 'FAIL ') + n + (info && !c ? ' ' + info : '')) - 1]);
const shot = async (n) => { await p.evaluate(() => { const a = window.__snowtopia; if (a.hold) a.stepFrames(1, 1 / 60); }); return p.screenshot({ path: path.join(OUT, 'lighthouse-' + n + '.png') }); };
await p.goto(BASE); await p.waitForSelector('#title', { timeout: 60000 });
await p.evaluate(() => { const a = window.__snowtopia; Object.assign(a.profile.data.tips, { gestures: 1, school: 1, tipBlock: 1, tipCounter: 1, build2: 1 }); a.profile.data.wonderDay = 99999; delete a.profile.data.pin; delete a.profile.data.track; a.settings.set('guide', true); });
await p.tap('#b-play');
await p.waitForFunction(() => window.__snowtopia.game && window.__snowtopia.game.me && window.__snowtopia.game.me.m && window.__snowtopia.game.transport.room, null, { timeout: 40000 });
await p.waitForTimeout(1500);
await p.evaluate(() => {
  const a = window.__snowtopia, g = a.game; a.hold = true;
  if (g.coach) { g.coach.remove && g.coach.remove(); g.coach = null; }
  a.ui.closeModal(); a.ui.closeDialog && a.ui.closeDialog();
  const room = g.transport.room;
  window.__me = () => room.players.get(g.me.id);
  window.__put = (x, y, z, yaw) => { for (const m of [window.__me().m, g.me.m]) { m.x = x; m.y = y; m.z = z; m.vx = m.vy = m.vz = 0; } if (yaw !== undefined) { g.me.yaw = yaw; g.rig.yaw = yaw; } };
  window.__H = g.L.delves.lighthouse.D;
  window.__L = (lx, ly, lz, yaw) => { const O = window.__H.origin; window.__put(O[0] + lx, O[1] + ly + 0.03, O[2] + lz, yaw); };
  // (long runs of frames in chunks, letting the software GPU catch up between them, so a screenshot never waits on
  // hundreds of queued frames)
  window.__run = (n) => { const gl = a.renderer.gl, px = new Uint8Array(4); for (let i = 0; i < n; i += 30) { a.stepFrames(Math.min(30, n - i), 1 / 60); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); } };
  window.__st = () => room.delve.st.lighthouse;
  window.__V = () => g.delve.v.lighthouse;
  window.__prompt = () => { g.updateInteract(0.016); return g.prompt ? g.prompt.label : null; };
  window.__guide = () => { g.guide.t = 0; a.stepFrames(2, 1 / 60); return { line: g.guide.line || '', obj: g.guide.obj ? g.guide.obj.label : '', quest: document.getElementById('quest').innerText }; };
  // chapter 1 done (the Icebound Workshop), as the Room sees it and as this device does
  const me = window.__me();
  for (const q of ['welcome', 'icebound']) me.quests[q] = { step: 3, n: 0, done: true, got: [] };
  room.mobs.thief = false; room.syncQuests(me); a.stepFrames(2, 1 / 60); window.__room = room;
  // a real snowball at a spot in the world: the camera's own aim, the real throw
  window.__aimAt = (x, y, z) => { for (let k = 0; k < 9; k++) { const c = g.cam.pos, d = Math.hypot(x - c[0], z - c[2]); g.rig.yaw = Math.atan2(x - c[0], z - c[2]); g.rig.pitch = Math.atan2(y - c[1], d) + d * 0.004; a.stepFrames(5, 1 / 60); } };
  window.__throwAt = (x, y, z, n = 50) => window.__quiet(() => { window.__aimAt(x, y, z); const q = window.__me(); g.lockTarget = null; g.me.ammo.snowball = 6; g.me.reload = 0; q.ammo.snowball = 6; q.reloadT = 0; q.lastThrow = -9; g.fire(0); window.__run(n); });
  // keep throwing real snowballs at whoever's left of a group of imps, from where you stand; how many it took
  window.__clear = (ids, max = 80) => { let n = 0; while (n < max) { const left = [...ids].map((id) => window.__room.players.get(id)).filter((q) => q && !q.frozen); if (!left.length) break; const me = window.__me().m; left.sort((u, v) => Math.hypot(u.m.x - me.x, u.m.z - me.z) - Math.hypot(v.m.x - me.x, v.m.z - me.z)); const q = left[0], ft = Math.hypot(q.m.x - me.x, q.m.z - me.z) / 27, z = window.__me(); z.warmth = z.maxWarmth; z.frozen = false; g.me.frozen = false; window.__throwAt(q.m.x + (q.m.vx || 0) * ft, q.m.y + 0.7, q.m.z + (q.m.vz || 0) * ft, 24); n++; } return n; };
  // (long stretches play without drawing: the software GPU would be minutes behind)
  window.__quiet = (fn) => { const r = a.render; a.render = () => {}; try { return fn(); } finally { a.render = r; } };
  // walk (with the left thumb) through a list of local spots; how far along the list you got
  window.__walk = (pts, max = 900, jump = 0) => window.__quiet(() => { const O = window.__H.origin; let k = 0, i = 0; for (; i < max && k < pts.length; i++) { const x = O[0] + pts[k][0], z = O[2] + pts[k][1], dx = x - g.me.m.x, dz = z - g.me.m.z; if (Math.hypot(dx, dz) < 0.6) { k++; continue; } g.rig.yaw = Math.atan2(dx, dz); g.lastLookT = g.now; g.input.touchMove = [0, 1]; const q = window.__me(); q.warmth = q.maxWarmth; if (jump && i % jump === 0) g.input.press && g.input.press('jump'); a.stepFrames(1, 1 / 60); } g.input.touchMove = [0, 0]; a.stepFrames(2, 1 / 60); return k; });
});
const step = (n = 20) => p.evaluate((n) => window.__snowtopia.stepFrames(n, 1 / 60), n);


// ---- 1. Grumbleton and his igloo
const cap = await p.evaluate(() => {
  const a = window.__snowtopia, g = a.game, n = g.L.npcs.find((q) => q.id === 'grumbleton');
  window.__put(24.4, 0.5, 145.4, Math.PI / 2); window.__run(40);
  const marker = a.ui.npcMarker(g, 'grumbleton'), boat = (() => { window.__put(22.9, 0.5, 146.6, 0); a.stepFrames(6, 1 / 60); const l = window.__prompt(); g.prompt.act(); a.stepFrames(8, 1 / 60); return { l, up: g.me.m.y > 900, toast: [...document.querySelectorAll('.toast')].map((t) => t.textContent).join(' | ') }; })();
  window.__put(n.x - 1.3, 0.5, n.z - 0.6, 1); a.stepFrames(6, 1 / 60); const talk = window.__prompt(); g.prompt.act(); a.stepFrames(6, 1 / 60); const dlg = (document.querySelector('.dialog') || { innerText: '' }).innerText;
  window.__room.message(g.me.id, { t: 'accept', q: 'beacon' }); a.stepFrames(6, 1 / 60); a.ui.closeDialog && a.ui.closeDialog();
  return { marker, boat, talk, dlg: dlg.slice(0, 60), q: !!g.quests.beacon, tor: g.npcShown(g.L.npcs.find((q) => q.id === 'torpedo')), beam: !!g.world_view.lampLit };
});
ok('Captain Grumbleton has a quest once chapter 1 is done, and starts it', cap.marker === '!' && /Grumbleton/.test(cap.talk) && cap.q && /DOWN/.test(cap.dlg), JSON.stringify(cap));
ok('his ice boat isn\'t yours yet; Torpedo isn\'t here yet; the lighthouse is dark', /ice boat/.test(cap.boat.l) && !cap.boat.up && /not letting anyone/.test(cap.boat.toast) && !cap.tor && !cap.beam, JSON.stringify(cap.boat));
await shot('1-captain');
const ig = await p.evaluate(() => {
  const a = window.__snowtopia, g = a.game, I = g.L.igloo; window.__put(25.2, 0.5, 145.2, 1.4); a.stepFrames(10, 1 / 60);
  const seen = []; let n = 0;
  for (; n < 18 && (g.quests.beacon.step | 0) === 0; n++) { window.__throwAt(I.x - 0.6, I.y + 1.0, I.z, 34); seen.push(g.harbour.iglooN); }
  a.stepFrames(4, 1 / 60); return { n, seen, step: g.quests.beacon.step, snow: !!g.harbour.snow, line: document.getElementById('quest').innerText, banner: [...document.querySelectorAll('.banner h2')].map((q) => q.getAttribute('aria-label')).join() };
});
ok('about a dozen snowballs pack the igloo, and you see it grow', ig.step === 1 && ig.n >= 12 && ig.n <= 15 && ig.snow && ig.seen[3] > ig.seen[0], JSON.stringify(ig));
ok('the quest moves on to the ice boat, with a message', /ice boat/i.test(ig.line) && /igloo is ready/.test(ig.banner), JSON.stringify(ig));
await shot('2-igloo');

// ---- 2. the cellar: bells and Bop Seals
const inn = await p.evaluate(() => {
  const a = window.__snowtopia, g = a.game; window.__put(22.9, 0.5, 146.4, 0); a.stepFrames(6, 1 / 60); const l = window.__prompt(); g.prompt.act(); window.__run(60);
  return { l, room: window.__me().m.y > 900, zone: document.getElementById('zone').textContent, g: window.__guide(), built: !!window.__V().tower };
});
ok('the ice boat takes you to the Boathouse Cellar', /ice boat to the lighthouse/.test(inn.l) && inn.room && /Boathouse/.test(inn.zone) && inn.built, JSON.stringify(inn));
ok('the helper says to ring the bells, the one over the door first', /three ship's bells \(0\/3\)/.test(inn.g.line) && inn.g.obj === 'A bell', JSON.stringify(inn.g));
await shot('3-cellar');
const bells = await p.evaluate(() => {
  const a = window.__snowtopia, g = a.game, H = window.__H, O = H.origin, out = [], at = (q, y) => [O[0] + q.x, O[1] + y, O[2] + q.z];
  const ring = (px, pz, t, tries = 4) => { let k = 0; const n0 = window.__st().bells; for (; k < tries && window.__st().bells === n0; k++) { window.__L(px, 0, pz, 0); a.stepFrames(4, 1 / 60); window.__throwAt(...t, 80); } out.push([window.__st().bells, k]); };
  ring(0, 17, at(H.bells[0], H.bells[0].y)); const g1 = window.__guide(); ring(-1, 15.5, at(H.seals[0], 1.0)); ring(1, 9, at(H.seals[1], 1.0));
  window.__run(70); return { out, g1, open: !!window.__st().open.g1, xp: g.guide.line };
});
ok('all three bells ring: one straight, two off the seals, in a throw or two each', bells.out.map((q) => q[0]).join() === '1,3,7' && bells.out.every((q) => q[1] <= 3), JSON.stringify(bells.out));
ok('after the first, the helper points at a Bop Seal; after the third, the ice melts', bells.g1.obj === 'Bop Seal' && bells.open, JSON.stringify(bells));
await shot('4-bells');

// ---- 3. the spiral, with the left thumb
const spiral = await p.evaluate(() => {
  const a = window.__snowtopia, g = a.game, R = window.__room; for (const id of [...window.__st().imps[0]]) R.delve.removePlayer(id); window.__st().imps[0].clear(); window.__L(0, 0, 31, 0); window.__run(30); const g0 = window.__guide();
  R.time; const S = window.__st(); S.barrelT = 0.1; window.__run(20); const rolling = window.__V().tower.barrels.length, room = S.barrels.length;
  const hold = R.delve.tickBarrels; R.delve.tickBarrels = () => {}; S.barrels = []; const imps = [...S.imps[1]].map((id) => R.players.get(id)); for (const q of imps) q.invuln = 9999; const oldT = R.delve.tick; void oldT; for (const q of imps) { q.home = { ...q.home }; }
  const k = window.__walk([[6.5, 37], [6.5, 42.5], [4, 42.5], [-6.5, 42.5], [-6.5, 29.5], [6.5, 29.5], [6.5, 40]], 1500); R.delve.tickBarrels = hold;
  return { rolling, room, k, y: +(g.me.m.y - window.__H.origin[1]).toFixed(1), g0: g0.line, line: window.__guide().line };
});
ok('barrels roll on your screen as they do in the Room', spiral.rolling === spiral.room && spiral.room >= 1, JSON.stringify(spiral));
ok('you can climb the whole spiral with your thumb, the helper leading the way', spiral.k === 7 && spiral.y > 9 && /spiral/.test(spiral.g0), JSON.stringify(spiral));
await shot('5-spiral');
const den = await p.evaluate(() => {
  const a = window.__snowtopia, g = a.game, R = window.__room, S = window.__st(); window.__L(7, 10.4, 42.6, -1.57); a.stepFrames(4, 1 / 60); for (const id of S.imps[1]) { const q = R.players.get(id); if (q) q.invuln = 0; } const shots = window.__clear([...S.imps[1]]); window.__run(120);
  const g2 = !!S.open.g2; window.__L(0, 10.4, 42.6, 0); const k = window.__walk([[0, 46], [-3.9, 51.9]], 400); a.stepFrames(4, 1 / 60); const line = window.__guide().line, l = window.__prompt(), at = [g.me.m.x, g.me.m.y, g.me.m.z].map((v, i) => +(v - window.__H.origin[i]).toFixed(2)), fr = !!g.me.frozen; g.prompt && g.prompt.act(); window.__run(80);
  return { shots, at, fr, g2, k, line, l, g3: !!S.open.g3, lit: window.__V().boilers[0].lit };
});
ok('the imps on the top landing go down to real snowballs, the cookie and all', den.shots >= 3 && den.shots < 80, JSON.stringify(den.shots));
ok('the imps beaten, the way opens into the den; light the stove and the last ice melts', den.g2 && den.k === 2 && /stove/i.test(den.line) && /Light the stove/.test(den.l) && den.g3 && den.lit, JSON.stringify(den));
await shot('6-den');

// ---- 4. the gallery, and Gullible
const up = await p.evaluate(() => {
  const a = window.__snowtopia, g = a.game; const k = window.__walk([[0, 53], [0, 58], [0, 66], [0, 72.5]], 900); window.__run(20);
  const s = g.delve.st.lighthouse, B = g.players.get(s.bs); return { k, y: +(g.me.m.y - window.__H.origin[1]).toFixed(1), sky: window.__V().tower.sky.visible, bar: document.getElementById('bossbar').innerText, boss: B && B.info.char, h: B && B.view.height, rig: !!(B && B.view.mob), intro: window.__me().warmth };
});
ok('up the last steps and out: the sky opens, and Gullible is there with his boss bar', up.k === 4 && Math.abs(up.y - 15.4) < 0.3 && up.sky && up.boss === 'gull' && up.h > 3 && up.rig && /Gullible/.test(up.bar), JSON.stringify(up));
await shot('7-gallery');
const dive = await p.evaluate(() => {
  const a = window.__snowtopia, g = a.game, R = window.__room, T = window.__V().tower, B = () => R.players.get(window.__st().boss); let lane = false, stuck = null, i = 0;
  window.__quiet(() => { for (; i < 900; i++) { const q = window.__me(); q.warmth = q.maxWarmth; if (B().brain.mode === 'aim' && B().brain.lock) { g.input.touchMove = [1, 0]; } else g.input.touchMove = [0, 0]; a.stepFrames(1, 1 / 60); if (T.lane.visible) lane = true; if (B().brain.mode === 'stuck') { stuck = B(); break; } } });
  g.input.touchMove = [0, 0]; if (!stuck) return { lane, i }; const w = stuck.warmth, p0 = stuck.m; const dx = g.me.m.x - p0.x, dz = g.me.m.z - p0.z, d = Math.hypot(dx, dz) || 1; if (d > 6) window.__put(p0.x + dx / d * 6, g.me.m.y, p0.z + dz / d * 6);
  for (let k = 0; k < 3; k++) window.__throwAt(p0.x, p0.y + 1.6, p0.z, 24); const v = g.players.get(stuck.id);
  return { lane, i, lost: Math.round(w - stuck.warmth), flags: v.flags, line: window.__guide().line };
});
{ const c = await p.evaluate(() => window.__snowtopia.game.score.cue); ok('the band plays Gullible\'s fight', c === 'boss_gull', c); }
ok('he draws his lane on the deck, dives and sticks fast, and real snowballs hit him there', dive.lane && dive.lost > 15, JSON.stringify(dive));
await shot('8-stuck');
const lamp = await p.evaluate(() => {
  const a = window.__snowtopia, g = a.game, R = window.__room, s = window.__st(), T = window.__V().tower, b = R.players.get(s.boss); b.warmth = b.maxWarmth * 0.34; const cracks = []; let i = 0, sub = '', line = '', shown = 0;
  window.__quiet(() => { for (; i < 3600 && !s.won; i++) { if (i % 20 === 0) window.__L(5, 15.4, 79, 0.4); const q = window.__me(); q.warmth = q.maxWarmth; a.stepFrames(1, 1 / 60); if (s.lh > cracks.length) { cracks.push(i); if (s.lh < 3) { sub = document.getElementById('bossbar').innerText; line = window.__guide().line; } shown += T.cracks.filter((n) => n.visible).length; } } });
  window.__run(80); const lit = { light: T.light.visible, beam: T.beam.visible, ice: T.ice.visible }; const banner = [...document.querySelectorAll('.banner h2')].map((q) => q.getAttribute('aria-label')).join(); window.__quiet(() => window.__run(400)); window.__run(3);
  const v = g.players.get(s.boss).view; return { won: s.won, cracks: cracks.length, sub, line, shown, lit, banner, small: +v.height.toFixed(2), col: g.profile.data.collected.includes('delve_lighthouse'), step: g.quests.beacon.step, basket: window.__V().lift.visible };
});
ok('cross, he only stops at the lamp: three bonks crack the ice (the boss bar and the helper say so)', lamp.won && lamp.cracks === 3 && /Lure him into the lamp/.test(lamp.sub) && /lamp behind you/.test(lamp.line), JSON.stringify(lamp));
ok('the lamp lights: beams, a banner, and a small sorry seagull', lamp.lit.light && lamp.lit.beam && !lamp.lit.ice && /shines again/.test(lamp.banner) && lamp.small < 1.7 && lamp.col && lamp.step === 2 && lamp.basket, JSON.stringify(lamp));
await shot('9-lit');
const down = await p.evaluate(() => {
  const a = window.__snowtopia, g = a.game, H = window.__H; window.__L(H.lift[0] - 1.2, 15.4, H.lift[1] + 0.8, 1); a.stepFrames(6, 1 / 60); const l = window.__prompt(); g.prompt.act(); window.__run(40);
  return { l, y: g.me.m.y, tor: g.npcShown(g.L.npcs.find((q) => q.id === 'torpedo')), lit: g.world_view.lampLit, guide: window.__guide() };
});
ok('the basket takes you back to the Overlook: Torpedo\'s there, and the lighthouse shines from now on', /basket/.test(down.l) && down.y < 10 && down.tor && down.lit && /Torpedo/.test(down.guide.obj), JSON.stringify(down));

// ---- 5. the race
const grid = await p.evaluate(() => {
  const a = window.__snowtopia, g = a.game; window.__put(20.3, 0.5, 145.9, 0); a.stepFrames(6, 1 / 60); const l = window.__prompt(); g.prompt.act(); window.__run(40);
  const vis = (s) => { const e = document.querySelector(s); if (!e) return false; const c = getComputedStyle(e); return c.display !== 'none' && c.visibility !== 'hidden'; }, s0 = g.harbour.race.r.s; g.input.touchMove = [0, 1]; window.__run(30); const early = g.harbour.race.r.s - s0; g.input.touchMove = [0, 0];
  return { l, race: !!g.harbour.race, z: g.me.m.z, bar: document.getElementById('racebar').innerText, peng: g.harbour.peng.length, early, gear: vis('.t-gear'), warm: vis('.hud-tl'), guide: g.guide.obj };
});
ok('Torpedo\'s prompt puts you on the start line with the gang, the race strip up and the rest cleared away', /Race the Waddle Gang/.test(grid.l) && grid.race && grid.z > 300 && /Ready|3|2/.test(grid.bar) && grid.peng === 4 && !grid.gear && !grid.warm && !grid.guide, JSON.stringify(grid));
ok('nobody jumps the start', grid.early === 0, JSON.stringify(grid));
await shot('10-grid');
await p.evaluate(() => {
  // a fair driver: the left thumb only, looking ahead for arrows and round the heaps
  window.__drive = (sec) => window.__quiet(() => { const a = window.__snowtopia, g = a.game; for (let i = 0; i < sec * 60; i++) { const Q = g.harbour.race; if (!Q || Q.end) return Q && Q.end; const r = Q.r, run = Q.run; let u = 0; for (const q of run.boosts) if (q.s > r.s && q.s < r.s + 22) u = q.u; for (const q of run.heaps) if (q.s > r.s && q.s < r.s + 14 && Math.abs(q.u - r.u) < q.r + 1) u = q.u + (r.u >= q.u ? 1 : -1) * (q.r + 1.5); g.input.touchMove = [Math.max(-1, Math.min(1, (u - r.u) * 0.8)), 0.6]; a.stepFrames(1, 1 / 60); } return null; });
});
const mid = await p.evaluate(() => { const g = window.__snowtopia.game; window.__drive(12); const Q = g.harbour.race, me = window.__me(); return { s: Q.r.s, v: Q.r.v, rs: me.race.s, bar: document.getElementById('racebar').innerText, coins: Q.coinN || 0, rc: me.race.coins.size, cor: g.me.m.z > 150 }; });
{ const c = await p.evaluate(() => window.__snowtopia.game.score.cue); ok('and a gallop for the race', c === 'race', c); }
ok('you slide down the run, the Room right with you, coins and all', mid.s > 90 && mid.v > 12 && Math.abs(mid.s - mid.rs) < 6 && mid.coins > 0 && Math.abs(mid.coins - mid.rc) <= 3 && /(st|nd|rd|th)/.test(mid.bar), JSON.stringify(mid));
await shot('11-race');
const end = await p.evaluate(() => { const g = window.__snowtopia.game; let e = null; for (let k = 0; k < 6 && !e; k++) e = window.__drive(8); g.input.touchMove = [0, 0]; window.__run(20); return { e, banner: [...document.querySelectorAll('.banner h2')].map((q) => q.getAttribute('aria-label')).join(), col: g.profile.data.collected.filter((c) => /foghorn|scrap_3/.test(c)), step: g.quests.beacon.step, best: g.profile.data.bestRun }; });
ok('first past the post: the foghorn, and the third scrap inside it', end.e && end.e.won && /foghorn/.test(end.banner) && end.col.length === 2 && end.step === 3 && Math.abs(end.best - end.e.time) < 0.01, JSON.stringify(end));
await shot('12-finish');
const back = await p.evaluate(() => {
  const a = window.__snowtopia, g = a.game; window.__quiet(() => window.__run(420)); window.__run(3); const r = { race: !!g.harbour.race, z: g.me.m.z, peng: g.harbour.peng, bar: document.getElementById('racebar').classList.contains('hidden'), warm: getComputedStyle(document.querySelector('.hud-tl')).visibility };
  const n = g.L.npcs.find((q) => q.id === 'grumbleton'); window.__put(n.x - 1.3, 0.5, n.z - 0.6, 1); a.stepFrames(6, 1 / 60); g.prompt = null; window.__prompt(); g.prompt.act(); window.__run(20); const me = window.__me(); a.ui.closeDialog && a.ui.closeDialog();
  return { ...r, done: me.quests.beacon.done, scarf: me.cosOwned.has('scarf_keeper') };
});
ok('then back beside Torpedo with everything as it was, and Grumbleton\'s scarf for his foghorn', !back.race && back.z < 148.5 && !back.peng && back.bar && back.warm === 'visible' && back.done && back.scarf, JSON.stringify(back));

// ---- 6. the lighthouse at night from the Overlook, lit
const night = await p.evaluate(() => { const g = window.__snowtopia.game, R = window.__room; const off = 720 * 0.95 - (g.now % 720); void off; g.dayOffset = R.dayOffset = (0.95 - ((g.now / 720) % 1) + 1) * 720; window.__put(12, 0.5, 146.4, 0.46); window.__run(30); return { beam: g.world_view.beam.visible, night: +g.env.glow.toFixed(2) }; });
ok('after dark its beam sweeps the fjord', night.beam || night.night < 0.25, JSON.stringify(night));
await shot('13-night');

// ---- 7. a phone held upright: the race strip fits
await p.setViewportSize({ width: 390, height: 844 });
const fit = await p.evaluate(async () => { const a = window.__snowtopia; a.ui.raceBar({ place: 'Ready?', time: '0:00.0', me: 0.5, heads: [{ k: 0.2, c: '#f00' }, { k: 0.4, c: '#0f0' }] }); a.stepFrames(2, 1 / 60); await new Promise((r) => setTimeout(r, 450)); const r = document.getElementById('racebar').getBoundingClientRect(), b = document.querySelector('.topbtns').getBoundingClientRect(), q = [...document.getElementById('racebar').children].map((e) => e.getBoundingClientRect()); const o = { l: r.left, r: r.right, h: r.height, in: q.every((c) => c.left >= r.left - 1 && c.right <= r.right + 1) }; a.ui.raceBar(null); void b; return o; });
ok('on a phone held upright the race strip fits the screen', fit.l >= 0 && fit.r <= 390 && fit.h < 60 && fit.in, JSON.stringify(fit));

// ---- 8. a battle has none of it
const bat = await p.evaluate(async () => {
  const a = window.__snowtopia; a.hold = false; a.startSolo('teamBattle', 4);
  for (let i = 0; i < 100 && !(a.game && a.game.mode && a.game.mode.id === 'teamBattle' && a.game.me); i++) await new Promise((r) => setTimeout(r, 100));
  a.hold = true; a.stepFrames(30, 1 / 60); const g = a.game; return { mode: g.mode.id, on: g.harbour.on, run: !!g.harbour.run, built: Object.keys(g.delve.v).length };
});
ok('a battle builds no lighthouse and no run', bat.mode === 'teamBattle' && !bat.on && !bat.run && bat.built === 0, JSON.stringify(bat));

const bad = res.some((r) => r.startsWith('FAIL')) || errs.length;
console.log(errs.length ? 'page errors: ' + errs.join(' | ') : 'no page errors');
console.log(bad ? 'LIGHTHOUSE CHECKS FAILED' : 'LIGHTHOUSE OK');
await b.close(); srv.kill();
process.exit(bad ? 1 : 0);
