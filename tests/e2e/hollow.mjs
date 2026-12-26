// Browser checks for chapter 2 (v0.24), phone landscape, clock held and stepped:
//  - Big Bjorn's camp: the lumber camp on the map, Bjorn with a quest once chapter 1 is done, the cave mouth
//    (locked until he sends you), the helper pointing at it
//  - Thunderpaw's Hollow: arriving in the Steam Caves, the quest box saying what to do, the Frost Imps across the
//    gap, the pine falling into a log bridge you can walk over (your own physics), the Cliff Kickers and their
//    snowslides (a snowball shoos one), the springboards
//  - Thunderpaw: his model (big, near build), the boss bar, boulders with a landing spot, heaps of snowballs, snow
//    waves, worn out, the ice plugs cracking and popping, the Steamspring thawing, Bjorn at the spring, the scrap,
//    the ice chute out, and back at camp Thunderpaw visiting and the quest done
// Then a phone held upright: the boss bar fits. No page errors. Screenshots in tests/e2e/out/hollow-*.png.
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
const PORT = 4500 + Math.floor(Math.random() * 50);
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
const shot = (n) => p.screenshot({ path: path.join(OUT, 'hollow-' + n + '.png') });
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
  window.__H = g.L.delves.hollow.D;
  window.__L = (lx, ly, lz, yaw) => { const O = window.__H.origin; window.__put(O[0] + lx, O[1] + ly + 0.03, O[2] + lz, yaw); };
  // (long runs of frames in chunks, letting the software GPU catch up between them, so a screenshot never waits on
  // hundreds of queued frames)
  window.__run = (n) => { const gl = a.renderer.gl, px = new Uint8Array(4); for (let i = 0; i < n; i += 30) { a.stepFrames(Math.min(30, n - i), 1 / 60); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); } };
  window.__st = () => room.delve.st.hollow;
  window.__V = () => g.delve.v.hollow;
  window.__prompt = () => { g.updateInteract(0.016); return g.prompt ? g.prompt.label : null; };
  window.__guide = () => { g.guide.t = 0; a.stepFrames(2, 1 / 60); return { line: g.guide.line || '', obj: g.guide.obj ? g.guide.obj.label : '', quest: document.getElementById('quest').innerText }; };
  // a real snowball at a spot in the world: the camera's own aim, the real throw (v0.36: these used to call the Room's
  // hit code directly, and never noticed that a snowball couldn't get across the gorge)
  window.__quiet = (fn) => { const r = a.render; a.render = () => {}; try { return fn(); } finally { a.render = r; } };
  window.__throwAt = (x, y, z, c = 0, n = 45) => window.__quiet(() => { for (let k = 0; k < 7; k++) { const e = g.cam.pos, d = Math.hypot(x - e[0], z - e[2]); g.rig.yaw = Math.atan2(x - e[0], z - e[2]); g.rig.pitch = Math.atan2(y - e[1], d); a.stepFrames(4, 1 / 60); } const q = window.__me(); q.warmth = q.maxWarmth; q.frozen = false; g.me.ammo.snowball = 6; g.me.reload = 0; q.ammo.snowball = 6; q.reloadT = 0; q.lastThrow = -9; g.lockTarget = null; g.aimPoint = [x, y, z]; g.fire(c); a.stepFrames(n, 1 / 60); });
  // keep throwing at whoever's left of a group of imps, from where you stand, the way a thumb does it: turn towards one,
  // let the lock-on take him, pack it, let go. How many it took
  window.__clear = (ids, c = 1, max = 60) => window.__quiet(() => { let n = 0; g.settings.set('aimAssist', true); while (n < max) { const left = [...ids].map((id) => g.players.get(id)).filter((q) => q && !q.frozen); if (!left.length) break; const m = g.me.m; left.sort((u, v) => Math.hypot(u.x - m.x, u.z - m.z) - Math.hypot(v.x - m.x, v.z - m.z)); const q = left[0], z = window.__me(); z.warmth = z.maxWarmth; z.frozen = false; g.me.frozen = false; for (let k = 0; k < 4; k++) { const e = g.cam.pos; g.rig.yaw = Math.atan2(q.x - e[0], q.z - e[2]); g.rig.pitch = Math.atan2(q.y + 0.8 - e[1], Math.hypot(q.x - e[0], q.z - e[2])); a.stepFrames(4, 1 / 60); } g.me.ammo.snowball = 6; g.me.reload = 0; z.ammo.snowball = 6; z.reloadT = 0; z.lastThrow = -9; g.computeAim(); g.fire(c); a.stepFrames(30, 1 / 60); n++; } return n; });
  // chapter 1 done (the Icebound Workshop), as the Room sees it and as this device does
  const me = window.__me();
  for (const q of ['welcome', 'icebound']) me.quests[q] = { step: 3, n: 0, done: true, got: [] };
  room.syncQuests(me); a.stepFrames(2, 1 / 60);
});
const step = (n = 20) => p.evaluate((n) => window.__snowtopia.stepFrames(n, 1 / 60), n);

// ---- 1. the camp: on the map, Bjorn with a quest, the cave locked until he sends you
const camp = await p.evaluate(() => {
  const a = window.__snowtopia, g = a.game, L = g.L, bj = L.npcs.find((n) => n.id === 'bjorn');
  window.__put(bj.x - 5, g.world.T.heightAt(bj.x - 5, bj.z + 4) + 0.05, bj.z + 4, Math.atan2(5, -4)); g.rig.pitch = -0.05;
  window.__run(40);
  const marker = a.ui.npcMarker(g, 'bjorn');
  return { marker, zone: document.getElementById('zone').textContent, camp: !!L.camp, maple: L.props.some((q) => q.type === 'moose'), tp: g.npcShown(L.npcs.find((n) => n.id === 'thunderpaw')) };
});
ok('Big Bjorn has a quest for you once the Workshop is done, at Bramblebeard Lumber Camp', camp.marker === '!' && /Bramblebeard/.test(camp.zone) && camp.maple, JSON.stringify(camp));
ok('Thunderpaw isn\'t at the camp yet', camp.tp === false, JSON.stringify(camp));
await shot('1-camp');
const lock = await p.evaluate(() => {
  const a = window.__snowtopia, g = a.game, d = g.L.delves.hollow.door;
  window.__put(d.out[0], d.out[1], d.out[2] - 1.5, Math.PI); a.stepFrames(6, 1 / 60);
  const label = window.__prompt();
  const before = g.me.m.y; g.prompt && g.prompt.act(); a.stepFrames(10, 1 / 60);
  return { label, stayed: g.me.m.y < 900 && Math.abs(g.me.m.y - before) < 2, toast: [...document.querySelectorAll('.toast')].map((t) => t.textContent).join(' | ') };
});
ok('without Bjorn\'s quest the cave says "Peek into the cave" and tells you to ask at the camp', /Peek into the cave/.test(lock.label || '') && lock.stayed && /Big Bjorn/.test(lock.toast), JSON.stringify(lock));
// take the quest
const took = await p.evaluate(() => {
  const a = window.__snowtopia, g = a.game, room = g.transport.room, bj = g.L.npcs.find((n) => n.id === 'bjorn');
  window.__put(bj.x + 1.4, bj.y, bj.z); a.stepFrames(4, 1 / 60);
  const label = window.__prompt(); g.prompt && g.prompt.act(); a.stepFrames(6, 1 / 60);
  const dlg = document.querySelector('.dialog') ? document.querySelector('.dialog').innerText : '';
  room.message(g.me.id, { t: 'accept', q: 'footprints' }); a.stepFrames(6, 1 / 60); a.ui.closeDialog && a.ui.closeDialog();
  window.__put(bj.x - 8, g.world.T.heightAt(bj.x - 8, bj.z + 6) + 0.05, bj.z + 6); a.stepFrames(4, 1 / 60);
  return { label, dlg: dlg.slice(0, 120), q: !!g.quests.footprints, guide: window.__guide() };
});
ok('talking to Bjorn starts "Footprints in the Snow"', /Bjorn/.test(took.label || '') && took.q, JSON.stringify(took));
ok('the helper then points at the cave', /cave/i.test(took.guide.obj), JSON.stringify(took.guide));

// ---- 2. into the Hollow
const inn = await p.evaluate(() => {
  const a = window.__snowtopia, g = a.game, d = g.L.delves.hollow.door;
  window.__put(d.out[0], d.out[1], d.out[2] - 1.5, Math.PI); a.stepFrames(6, 1 / 60);
  const label = window.__prompt(); g.prompt && g.prompt.act(); window.__run(40);
  const m = g.me.m, H = window.__H;
  return { label, y: m.y - H.origin[1], lz: m.z - H.origin[2], zone: document.getElementById('zone').textContent, guide: window.__guide(), shown: window.__V().node.visible && !(g.delve.v.workshop && g.delve.v.workshop.node.visible) };
});
ok('with the quest: "Follow the footprints into the cave" takes you into the Steam Caves', /Follow the footprints/.test(inn.label || '') && inn.y > -0.2 && inn.y < 3 && inn.lz < 14 && /Steam Caves/.test(inn.zone), JSON.stringify(inn));
ok('only this delve is drawn in the pocket', inn.shown, JSON.stringify(inn));
ok('the quest box says to freeze the imps across the gap', /Freeze the Frost Imps across the gap \(3 left\)/.test(inn.guide.line) && /Freeze the Frost Imps/.test(inn.guide.quest), JSON.stringify(inn.guide));
await shot('2-arrive');

// ---- 3. the gorge: the pine stands, the gap is shut in your own physics; freeze the imps, TIMBER, walk across
const gorge = await p.evaluate(() => {
  const a = window.__snowtopia, g = a.game, room = g.transport.room, me = window.__me();
  window.__L(1, 0, 19.5, 0); g.rig.pitch = 0.02; window.__run(30);
  const before = { wall: g.world.dynamic.has('dg_hollow_g1'), trunk: g.world.dynamic.has('dg_hollow_g1_x0'), deck: g.world.dynamic.has('dd_hollow_g1') };
  const throws = window.__clear([...window.__st().imps[0]]), stayed = me.m.z - window.__H.origin[2]; void room;
  window.__run(240); // (a frozen imp poofs after a moment, then the pine takes a second and a half to come down)
  const G = window.__V().gates.g1;
  const after = { wall: g.world.dynamic.has('dg_hollow_g1'), trunk: g.world.dynamic.has('dg_hollow_g1_x0'), deck: g.world.dynamic.has('dd_hollow_g1'), fall: G.fall, rx: +G.n.rot[0].toFixed(2), stump: G.stump.visible };
  return { before, after, throws, stayed, guide: window.__guide() };
});
ok('real snowballs get across the gap and freeze the imps from your side', gorge.throws >= 3 && gorge.throws < 50 && gorge.stayed < 22.5, JSON.stringify([gorge.throws, gorge.stayed]));
ok('before: the gap is shut and the pine stands (in your own physics too)', gorge.before.wall && gorge.before.trunk && !gorge.before.deck, JSON.stringify(gorge.before));
ok('freezing the imps fells the pine across the gap: the log is in your physics, the stump is left', !gorge.after.wall && !gorge.after.trunk && gorge.after.deck && gorge.after.fall === 1 && gorge.after.rx > 1.3 && gorge.after.stump, JSON.stringify(gorge.after));
ok('the helper says to cross the log bridge', /log bridge/i.test(gorge.guide.line), JSON.stringify(gorge.guide));
await shot('3-bridge');
const walk = await p.evaluate(async () => {
  const { moveCharacter, newMover } = await import('/shared/world/physics.js');
  const g = window.__snowtopia.game, H = window.__H, O = H.origin;
  const m = newMover(O[0] - 2.5, O[1] + 0.05, O[2] + 21.3);
  let maxDrop = 0;
  for (let i = 0; i < 300; i++) { moveCharacter(m, { mx: 0, mz: 1 }, 1 / 60, g.world, { speed: 1 }); maxDrop = Math.min(maxDrop, m.y - O[1]); }
  return { lz: +(m.z - O[2]).toFixed(1), ly: +(m.y - O[1]).toFixed(2), maxDrop: +maxDrop.toFixed(2) };
}).catch((e) => ({ err: String(e) }));
ok('you can walk along the log to the far ledge (no falling into the pit)', walk.lz > 30 && walk.ly > 1.2 && walk.maxDrop > -0.5, JSON.stringify(walk));

// ---- 4. the Kicker Slope: goats on their perches kick snowslides while you're on the slope; a snowball shoos one
const goats = await p.evaluate(() => {
  const a = window.__snowtopia, g = a.game, room = g.transport.room, me = window.__me(), H = window.__H;
  window.__L(-1, 3.0, 45, 0.3); g.rig.pitch = 0.3; window.__run(240);
  const V = window.__V(), seen = V.goats.map((q) => q.n.visible), slides = V.slides.length;
  const guide = window.__guide();
  void room; void me; let n = 0; while (n < 6 && !V.goats[0].gone) { window.__throwAt(H.origin[0] + H.goats[0].x, H.origin[1] + H.goats[0].y + 0.7, H.origin[2] + H.goats[0].z); n++; } window.__run(60);
  return { n, seen, slides, guide, gone: V.goats[0].gone, hidden: !V.goats[0].n.visible, other: V.goats[1].n.visible };
});
ok('the Cliff Kickers stand on their perches and kick snowslides down the slope', goats.seen.every(Boolean) && goats.slides > 0, JSON.stringify(goats));
ok('the helper says to climb the slope and shoo the goats', /slope/i.test(goats.guide.line) && /Kickers/.test(goats.guide.line), JSON.stringify(goats.guide));
ok('a snowball shoos a goat off its perch (and only that one)', goats.gone && goats.hidden && goats.other, JSON.stringify(goats));
await shot('4-slope');

// ---- 5. the shaft: springboards, then the icy ledge
const shaft = await p.evaluate(() => {
  const a = window.__snowtopia;
  window.__L(0, 7.4, 64, 0); a.stepFrames(10, 1 / 60); const g1 = window.__guide();
  window.__L(-5.5, 15.4, 68, 0); a.stepFrames(10, 1 / 60); const g2 = window.__guide();
  return { g1, g2 };
});
ok('in the shaft the helper points at the springboards, then along the icy ledge', /springboard/i.test(shaft.g1.line) && /icy ledge/i.test(shaft.g2.line), JSON.stringify(shaft));

// ---- 6. Thunderpaw
const boss = await p.evaluate(() => {
  const a = window.__snowtopia, g = a.game, room = g.transport.room;
  window.__L(-3, 15.4, 86, 0); window.__run(30);
  window.__L(8, 15.4, 90, -0.55); g.rig.pitch = 0.08; window.__run(120);
  const s = window.__st(), P = g.players.get(s.boss), v = P && P.view;
  return { have: !!P, scale: v && v.root.scale[0], h: v && +v.height.toFixed(2), lod: v && v.lod, bar: document.getElementById('bossbar').innerText, warm: document.getElementById('bossbar').classList.contains('warm'), guide: window.__guide() };
});
ok('stepping into the Steamspring wakes Thunderpaw: big (cottage-sized) and drawn up close', boss.have && boss.scale > 2.5 && boss.h > 5 && boss.lod === 0, JSON.stringify(boss));
ok('the boss bar says "Thunderpaw · Grumpy" in warm colours', /Thunderpaw · Grumpy/.test(boss.bar) && boss.warm, JSON.stringify(boss));
ok('the helper says to dodge the boulders and hit him', /boulders/i.test(boss.guide.line), JSON.stringify(boss.guide));
await shot('5-thunderpaw');
const boulders = await p.evaluate(() => {
  const a = window.__snowtopia, g = a.game; let marks = 0, chunks = 0;
  for (let i = 0; i < 40 && !(marks && chunks); i++) { window.__run(15); marks = Math.max(marks, window.__V().marks.length); chunks = [...g.ents.values()].filter((r) => r.e.k === 'chunk').length; }
  const ch = [...g.ents.values()].find((r) => r.e.k === 'chunk');
  return { marks, chunks, node: !!(ch && ch.node && ch.node.children.length) };
});
{ const c = await p.evaluate(() => window.__snowtopia.game.score.cue); ok('the band plays Thunderpaw\'s fight', c === 'boss_paw', c); }
ok('his boulders show where they\'ll land, and break into heaps of snowballs on the floor', boulders.marks > 0 && boulders.chunks > 0 && boulders.node, JSON.stringify(boulders));
await shot('6-boulders');
const waves = await p.evaluate(() => {
  const a = window.__snowtopia, g = a.game, room = g.transport.room, s = window.__st(), P = room.players.get(s.boss), me = window.__me();
  P.invuln = 0; room.damage(P, P.maxWarmth * 0.36, me.id, null, { x: P.m.x, y: P.m.y + 2, z: P.m.z });
  let ring = null;
  for (let i = 0; i < 60 && !ring; i++) { me.warmth = me.maxWarmth; window.__run(15); const w = window.__V().waves[0]; if (w) ring = w; }
  const r0 = ring && ring.n.scale[0]; window.__run(20); const r1 = ring && ring.n.scale[0];
  return { ph: s.phase, ring: !!ring, grows: r1 > r0, r0, r1, guide: window.__guide() };
});
ok('worn down a third: he stomps, and a snow wave rolls out across the floor', waves.ph === 2 && waves.ring && waves.grows, JSON.stringify(waves));
ok('the helper says to jump the waves', /waves/i.test(waves.guide.line), JSON.stringify(waves.guide));
await shot('7-wave');
const plugs = await p.evaluate(() => {
  const a = window.__snowtopia, g = a.game, room = g.transport.room, s = window.__st(), P = room.players.get(s.boss), me = window.__me(), H = window.__H;
  room.damage(P, 99999, me.id, null, { x: P.m.x, y: P.m.y + 2, z: P.m.z }); window.__run(30);
  const tired = { ph: s.phase, frozen: P.frozen, bar: document.getElementById('bossbar').innerText, guide: window.__guide() };
  const plug = (i) => { P.m.x = H.origin[0]; P.m.z = H.origin[2] + 107.5; window.__L(H.plugs[i].x * 0.55 + 2, 15.4, H.plugs[i].z + 3.5, 0); a.stepFrames(4, 1 / 60); window.__throwAt(H.origin[0] + H.plugs[i].x, H.origin[1] + 15.4 + 0.5, H.origin[2] + H.plugs[i].z, 1); };
  plug(0); a.stepFrames(10, 1 / 60);
  const cracked = window.__V().plugs[0].cr.visible;
  plug(0); window.__run(40);
  const popped = { gone: window.__V().plugs[0].gone, hidden: !window.__V().plugs[0].n.visible, bar: document.getElementById('bossbar').innerText };
  return { tired, cracked, popped };
});
ok('worn out (not frozen): the bar says to break the ice plugs, and so does the helper', plugs.tired.ph === 3 && !plugs.tired.frozen && /Break the ice plugs: 0\/3/.test(plugs.tired.bar) && /ice plug/i.test(plugs.tired.guide.obj), JSON.stringify(plugs.tired));
ok('a packed snowball cracks a plug; a second pops it (and the bar counts it)', plugs.cracked && plugs.popped.gone && plugs.popped.hidden && /1\/3/.test(plugs.popped.bar), JSON.stringify(plugs));
await shot('8-plug');
const won = await p.evaluate(() => {
  const a = window.__snowtopia, g = a.game, room = g.transport.room, me = window.__me(), H = window.__H;
  const plug = (i) => room.world.query(H.origin[0] + H.plugs[i].x, H.origin[2] + H.plugs[i].z, 1, []).find((q) => q.dtarget === 'plug' && q.i === i);
  for (const i of [1, 2]) for (let k = 0; k < 2; k++) room.ballHitsCollider({ owner: me.id, w: 'snowball', c: 1 }, plug(i));
  a.stepFrames(10, 1 / 60);
  const banner = document.querySelector('.banner') ? document.querySelector('.banner').innerText : '';
  window.__run(420);
  const V = window.__V(), bj = g.L.npcs.find((n) => n.id === 'bjorn_spring');
  return { banner, bar: !document.getElementById('bossbar').classList.contains('hidden'), water: V.poolWater.visible, ice: V.poolIce.visible, chute: V.lift.visible, bjorn: g.npcShown(bj), guide: window.__guide() };
});
ok('the last plug: "The Steamspring is flowing again!", the pool thaws, the bar goes', /Steamspring is flowing again/.test(won.banner) && !won.bar && won.water && !won.ice, JSON.stringify(won));
ok('Big Bjorn turns up at the spring, the ice chute opens, the helper points at the scrap', won.bjorn && won.chute && /scrap/i.test(won.guide.line), JSON.stringify(won));
await shot('9-spring');
const out = await p.evaluate(() => {
  const a = window.__snowtopia, g = a.game, room = g.transport.room, H = window.__H;
  const sc = [...g.ents.values()].find((r) => r.e.k === 'scrap');
  window.__put(sc.e.x, sc.e.y - 0.5, sc.e.z); a.stepFrames(20, 1 / 60); // (long enough for the Room to hear where you are: nobody really jumps there)
  const take = window.__prompt(); g.prompt && g.prompt.act(); window.__run(30);
  const after = window.__guide();
  window.__L(H.lift[0], 15.4, H.lift[1], 0); a.stepFrames(6, 1 / 60);
  const chute = window.__prompt(); g.prompt && g.prompt.act(); window.__run(40);
  const m = g.me.m, d = g.L.delves.hollow.door;
  return { take, after, chute, outside: m.y < 900 && Math.hypot(m.x - d.x, m.z - d.z) < 8, scrap: window.__me().collected.has('scrap_2') };
});
ok('picking up the scrap, then "Slide down the ice chute" takes you back out by the cave', /paper scrap/i.test(out.take || '') && out.scrap && /ice chute/i.test(out.after.line) && /ice chute/i.test(out.chute || '') && out.outside, JSON.stringify(out));
const fin = await p.evaluate(() => {
  const a = window.__snowtopia, g = a.game, room = g.transport.room, bj = g.L.npcs.find((n) => n.id === 'bjorn'), tp = g.L.npcs.find((n) => n.id === 'thunderpaw');
  a.stepFrames(10, 1 / 60);
  const visiting = g.npcShown(tp);
  window.__put(bj.x + 1.4, bj.y, bj.z); a.stepFrames(4, 1 / 60);
  room.message(g.me.id, { t: 'talk', npc: 'bjorn' }); a.stepFrames(10, 1 / 60); a.ui.closeDialog && a.ui.closeDialog();
  const me = window.__me();
  window.__put(tp.x - 7, g.world.T.heightAt(tp.x - 7, tp.z + 5) + 0.05, tp.z + 5, Math.atan2(7, -5)); g.rig.pitch = 0.05; window.__run(40);
  return { visiting, done: !!(me.quests.footprints && me.quests.footprints.done), hat: me.cosOwned.has('hat_trapper') };
});
ok('back at camp: Thunderpaw visits, and Bjorn finishes the quest with his trapper hat', fin.visiting && fin.done && fin.hat, JSON.stringify(fin));
await shot('10-visit');

// ---- 7. a battle builds no delves at all (and has none of their gates in its physics)
const bat = await p.evaluate(async () => {
  const a = window.__snowtopia; a.hold = false; a.startSolo('teamBattle', 4);
  for (let i = 0; i < 100 && !(a.game && a.game.mode && a.game.mode.id === 'teamBattle' && a.game.me); i++) await new Promise((r) => setTimeout(r, 100));
  a.hold = true; a.stepFrames(30, 1 / 60);
  const g = a.game; return { mode: g.mode.id, built: Object.keys(g.delve.v).length, gates: [...g.world.dynamic.keys()].filter((k) => /^d[gd]_/.test(k)).length };
});
ok('a battle builds no delves and has none of their gates', bat.mode === 'teamBattle' && bat.built === 0 && bat.gates === 0, JSON.stringify(bat));

// ---- 8. a phone held upright: the boss bar fits (a quick second fight would be long: check the bar's box instead)
await p.setViewportSize({ width: 390, height: 844 });
const fit = await p.evaluate(() => { const e = document.getElementById('bossbar'); e.classList.remove('hidden'); e.classList.add('warm'); e.querySelector('b').textContent = 'Thunderpaw · Break the ice plugs: 2/3'; const r = e.getBoundingClientRect(); const t = e.querySelector('b').getBoundingClientRect(); const o = { l: r.left, r: r.right, tl: t.left, tr: t.right, h: t.height }; e.classList.add('hidden'); return o; });
ok('on a phone held upright the boss bar and its words fit the screen', fit.l >= 0 && fit.r <= 390 && fit.tl >= 0 && fit.tr <= 390 && fit.h < 40, JSON.stringify(fit));

console.log(res.join('\n'));
const bad = res.some((r) => r.startsWith('FAIL')) || errs.length;
console.log(errs.length ? 'page errors: ' + errs.join(' | ') : 'no page errors');
console.log(bad ? 'HOLLOW CHECKS FAILED' : 'HOLLOW OK');
await b.close(); srv.kill();
process.exit(bad ? 1 : 0);
