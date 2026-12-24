// Browser checks for the Icebound Workshop (v0.22), phone landscape, clock held and stepped: Tinsel gives the
// quest; the frosted door in the Toy Works takes you down (the world hides, the rooms show, no snow, the delve's
// own lamps); the move pad walks you between rooms and each one is named; real throws fly and hit; the ice wall stops you until the imps
// are frozen; the ribbon cannon thaws and the rolls go; the boiler prompts light the boilers; Jack Frost arrives
// with a boss bar and his lines, splits into copies, freezes the rink (your own physics slides too), and escapes;
// the scrap's prompt picks it up; the lift brings you back up. Then the boss bar on a phone held upright.
// No page errors. Screenshots in tests/e2e/out/delve-*.png.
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
const ok = (n, c, info) => res.push((c ? 'PASS ' : 'FAIL ') + n + (info ? ' ' + info : ''));
await p.goto(BASE); await p.waitForSelector('#title', { timeout: 60000 });
await p.evaluate(() => { const a = window.__snowtopia; Object.assign(a.profile.data.tips, { gestures: 1, school: 1, tipBlock: 1, tipCounter: 1, build2: 1 }); a.profile.data.wonderDay = 99999; const q = a.profile.data.quests || (a.profile.data.quests = {}); q.welcome = { step: 3, n: 0, done: true, got: [] }; });
await p.tap('#b-play');
await p.waitForFunction(() => window.__snowtopia.game && window.__snowtopia.game.me && window.__snowtopia.game.me.m && window.__snowtopia.game.transport.room, null, { timeout: 40000 });
await p.waitForTimeout(1500);
await p.evaluate(() => {
  const a = window.__snowtopia, g = a.game, r = g.transport.room; a.hold = true;
  const off = 0.45 * 720 - r.time; r.dayOffset = off; g.dayOffset = off;
  const me = r.players.get(g.me.id); me.quests.welcome = { step: 3, n: 0, done: true, got: [] };
  window.__O = [-104, 1200, -110];
  // stand somewhere (world x, y, z) facing yaw
  window.__put = (x, y, z, yaw) => { for (const m of [me.m, g.me.m]) { m.x = x; m.y = y; m.z = z; m.vx = m.vy = m.vz = 0; } me.allowT = 99; g.me.m.sled = false; if (yaw !== undefined) { g.rig.yaw = yaw; g.me.yaw = yaw; me.yaw = yaw; } g.rig.pitch = -0.08; g.lastLookT = 1e9; };
  window.__putL = (lx, lz, yaw) => window.__put(window.__O[0] + lx, window.__O[1] + 0.02, window.__O[2] + lz, yaw);
  window.__me = me;
  const ui = a.ui, o = ui.banner.bind(ui); window.__banners = []; ui.banner = (t, sub) => { window.__banners.push(t + ' | ' + (sub || '')); return o(t, sub); };
});
const step = (n) => p.evaluate((n) => window.__snowtopia.stepFrames(n, 1 / 30), n);
const prompt = () => p.evaluate(() => { const g = window.__snowtopia.game; g.updateInteract(0.016); return g.prompt ? g.prompt.label : ''; });
const act = () => p.evaluate(() => { const g = window.__snowtopia.game; g.updateInteract(0.016); if (g.prompt) g.prompt.act(); });
const walk = async (frames, fz = 0.85) => { await p.evaluate((fz) => { const i = window.__snowtopia.game.input; i.touchMove[0] = 0; i.touchMove[1] = fz; }, fz); await step(frames); await p.evaluate(() => { window.__snowtopia.game.input.touchMove[1] = 0; }); await step(4); };
const where = () => p.evaluate(() => { const g = window.__snowtopia.game, m = g.me.m, O = window.__O; return { lx: +(m.x - O[0]).toFixed(2), ly: +(m.y - O[1]).toFixed(2), lz: +(m.z - O[2]).toFixed(2), zone: document.getElementById('zone').textContent }; });
const st = () => p.evaluate(() => JSON.parse(JSON.stringify(window.__snowtopia.game.delve.st.workshop)));
// stand at a delve-local spot before walking: place, let any position updates still on their way to the Room
// arrive (one from the old spot would otherwise be taken after the move and the next ones corrected back), place again
const place = async (lx, lz, yaw) => { await p.evaluate(([lx, lz, yaw]) => window.__putL(lx, lz, yaw), [lx, lz, yaw]); await step(3); await p.evaluate(([lx, lz, yaw]) => window.__putL(lx, lz, yaw), [lx, lz, yaw]); };

// ---- Tinsel's quest, the frosted door
await p.evaluate(() => { const g = window.__snowtopia.game, t = g.L.npcs.find((n) => n.id === 'tinsel'); window.__put(t.x - 1.4, t.y, t.z, Math.PI / 2); });
await step(10);
ok('Tinsel is in the Toy Works and offers a talk', /Tinsel/.test(await prompt()));
await act(); await step(10);
// read through her lines (Next) until the quest is offered
let offer = 0;
for (let i = 0; i < 6 && !offer; i++) {
  offer = await p.evaluate(() => [...document.querySelectorAll('button')].filter((x) => /Accept quest/.test(x.textContent)).length);
  if (!offer) { await p.evaluate(() => { const bt = [...document.querySelectorAll('button')].find((x) => /^\s*Next/.test(x.textContent)); if (bt) bt.click(); }); await step(4); }
}
await p.evaluate(() => { const bt = [...document.querySelectorAll('button')].find((x) => /Accept quest/.test(x.textContent)); if (bt) bt.click(); });
await step(10);
const hasQ = await p.evaluate(() => !!(window.__snowtopia.game.quests && window.__snowtopia.game.quests.icebound));
ok('she offers The Icebound Workshop and you can take it', offer > 0 && hasQ);
await p.evaluate(() => { const g = window.__snowtopia.game, d = g.L.delves.workshop.door; window.__put(d.out[0], d.out[1], d.out[2], d.rot); });
await step(12);
await p.screenshot({ path: path.join(OUT, 'delve-door.png') });
ok('by the frosted door the prompt says you can go down', /machine floor/i.test(await prompt()));
await act(); await step(30);
let w = await where();
const view = await p.evaluate(() => { const g = window.__snowtopia.game; return { world: g.world_view.root.visible, delve: g.delve.root.visible, snow: g.env.snowDensity, lights: g.env.lights.count, ly: g.env.lights.count ? g.env.lights.pos[1] : 0 }; });
ok('it takes you down to the machine floor: named, the world hidden and the rooms shown, no snow falling, lit by its own lamps', w.ly > -0.1 && w.ly < 0.6 && /Machine Stairs/.test(w.zone) && !view.world && view.delve && view.snow === 0 && view.lights > 0 && view.ly > 1000, JSON.stringify({ w, view }));
await p.screenshot({ path: path.join(OUT, 'delve-stairs.png') });

// ---- the belt room: walking in with the move pad, the ice wall
await place(0, 5.5, 0); await walk(120);
w = await where();
const banner = await p.evaluate(() => window.__banners.join(' || '));
ok('walking on through the doorway: The Conveyor Freeze, a new place found', /Conveyor Freeze/.test(w.zone) && /Conveyor Freeze/.test(banner), JSON.stringify(w));
await place(-5.2, 34, 0); await walk(90);
w = await where();
ok('the ice wall in the far doorway stops you', w.lz < 38 && w.lz > 34, JSON.stringify(w));
// real throws, through the game's own fire(): the snowball flies and lands, and it hits a Frost Imp
const fireAt = (sel) => p.evaluate((sel) => {
  const a = window.__snowtopia, g = a.game, room = g.transport.room, me = g.me, rp = window.__me;
  const t = sel === 'jack' ? room.players.get(room.delve.st.workshop.boss) : [...room.players.values()].filter((q) => q.imp && q.home && q.home.delve && !q.boss && !q.frozen).sort((x, y) => Math.hypot(x.m.x - me.m.x, x.m.z - me.m.z) - Math.hypot(y.m.x - me.m.x, y.m.z - me.m.z))[0];
  if (!t) return null;
  t.invuln = 0; me.lastThrow = -9; rp.lastThrow = -99; room.time += 1; me.ammo.snowball = 9; rp.ammo.snowball = 9; rp.reloadT = 0; me.reloadT = 0;
  // lead a moving target a little (flight time from the distance), as the lock-on would
  const d = Math.hypot(t.m.x - me.m.x, t.m.z - me.m.z), ft = d / 26;
  g.aimPoint = [t.m.x + (t.m.vx || 0) * ft, t.m.y + 0.8, t.m.z + (t.m.vz || 0) * ft]; g.fire(0.4);
  return { id: t.id, w: t.warmth, flying: g.snowballs.balls.size };
}, sel);
await place(0, 27.2, 0); await step(10); // (clear of the crates between the belts)
let shots = [], flewFor = 0, impHit = false;
for (let i = 0; i < 12 && !(impHit && flewFor); i++) { // (an imp right next to you can be hit before we get to look, so throw again)
  const s0 = await fireAt('imp'); if (!s0) break;
  await step(3); const mid = await p.evaluate(() => window.__snowtopia.game.snowballs.balls.size); if (mid > 0) flewFor++;
  await step(25);
  const w1 = await p.evaluate((id) => { const q = window.__snowtopia.game.transport.room.players.get(id); return q ? q.warmth : -1; }, s0.id);
  shots.push([s0.w, w1]); if (w1 < s0.w) impHit = true;
}
ok('down here your snowballs fly (they used to vanish the moment they left your hand) and hit a Frost Imp', flewFor > 0 && impHit, JSON.stringify({ flewFor, shots }));
await p.evaluate(() => { const g = window.__snowtopia.game, room = g.transport.room; for (const q of [...room.players.values()].filter((q) => q.imp && q.home && q.home.delve && q.home.dz === 0)) { q.invuln = 0; room.damage(q, 999, g.me.id, null, { x: q.m.x, y: q.m.y + 1, z: q.m.z }); } room.time += 2; });
await step(40);
await place(0, 35.5, 0);
await walk(70);
w = await where();
ok('freeze the belt room\'s Frost Imps and the ice melts: on into The Wrapping Room', (await st()).o.includes('g1') && w.lz > 38.5 && /Wrapping Room/.test(w.zone), JSON.stringify(w));

// ---- the ribbon cannon, the boilers
await p.evaluate(() => { const g = window.__snowtopia.game, room = g.transport.room, O = window.__O, c = room.world.query(O[0] + 6.6, O[2] + 50, 1, []).find((q) => q.dtarget === 'cannon'); for (let i = 0; i < 5; i++) room.ballHitsCollider({ owner: g.me.id, w: 'snowball' }, c); window.__putL(2, 45, 1.0); });
await step(40);
const half = await p.evaluate(() => { const V = window.__snowtopia.game.delve.v.workshop; return { k: V.cannonIce.scale[1], vis: V.cannonIce.visible }; });
await p.evaluate(() => { const g = window.__snowtopia.game, room = g.transport.room, O = window.__O, c = room.world.query(O[0] + 6.6, O[2] + 50, 1, []).find((q) => q.dtarget === 'cannon'); for (let i = 0; i < 5; i++) room.ballHitsCollider({ owner: g.me.id, w: 'snowball' }, c); });
await step(40);
const blast = await p.evaluate(() => { const g = window.__snowtopia.game, V = g.delve.v.workshop; return { ice: V.cannonIce.visible, rolls: V.gates.g2.n.visible, phys: g.world.dynamic.has('dg_workshop_g2') }; });
ok('snowballs thaw the ribbon cannon out of its ice, and it blasts the rolls out of the way', half.vis && half.k < 0.8 && half.k > 0.2 && !blast.ice && !blast.rolls && !blast.phys, JSON.stringify({ half, blast }));
const bo = [[-6.2, 66, 1], [6.2, 66, 1], [0, 75.2, -1]];
let lit = 0;
for (let i = 0; i < 3; i++) {
  const [x, z, f] = bo[i];
  await p.evaluate(([x, z, f]) => window.__putL(x + 0.3, z + f * 2.0, f > 0 ? Math.PI : 0), [x, z, f]); await step(8);
  if (/Light the boiler/.test(await prompt())) { await act(); lit++; }
  await step(20);
}
const fires = await p.evaluate(() => window.__snowtopia.game.delve.v.workshop.boilers.map((B) => B.fire.visible));
ok('each boiler offers "Light the boiler"; lit, its fire burns and the hall\'s ice melts', lit === 3 && fires.every(Boolean) && (await st()).o.includes('g3'), JSON.stringify({ lit, fires }));
await p.evaluate(() => window.__putL(0, 62, 0)); await step(30);
await p.screenshot({ path: path.join(OUT, 'delve-boilers.png') });

// ---- Jack Frost
await p.evaluate(() => window.__putL(0, 84.5, 0)); await step(70);
const boss = await p.evaluate(() => { const g = window.__snowtopia.game, bar = document.getElementById('bossbar'); const J = [...g.players.values()].find((q) => q.info.boss && !q.info.dc); return { jack: !!J, name: bar.querySelector('b').textContent, shown: !bar.classList.contains('hidden'), line: bar.querySelector('small').textContent, bubble: [...document.querySelectorAll('.bubble')].map((x) => x.textContent).join('|') }; });
ok('into the hall: Jack Frost drops in, with a boss bar and his line', boss.jack && boss.shown && boss.name === 'Jack Frost' && /Brrr-illiant/.test(boss.line), JSON.stringify(boss));
await step(60);
await p.screenshot({ path: path.join(OUT, 'delve-jack.png') });
// Jack's frost flicks fly at you, and your snowballs hit him
let jackBalls = 0;
for (let i = 0; i < 40 && !jackBalls; i++) { await step(3); jackBalls = await p.evaluate(() => { const g = window.__snowtopia.game, J = g.transport.room.delve.st.workshop.boss; return [...g.snowballs.balls.values()].filter((b) => b.owner === J).length; }); }
// (aimed the way you aim on a phone: camera on him, the lock-on picks him and leads him, throw)
let jackHit = false, jw = [], locked = 0;
for (let i = 0; i < 12 && !jackHit; i++) {
  const s0 = await p.evaluate(() => {
    const a = window.__snowtopia, g = a.game, room = g.transport.room, me = g.me, rp = window.__me, J = room.players.get(room.delve.st.workshop.boss);
    if (!J) return null;
    window.__putL(0, 86); g.rig.yaw = Math.atan2(J.m.x - me.m.x, J.m.z - me.m.z); g.rig.pitch = -0.05;
    a.stepFrames(2, 1 / 30);
    J.invuln = 0; me.lastThrow = -9; rp.lastThrow = -99; room.time += 1; me.ammo.snowball = 9; rp.ammo.snowball = 9; rp.reloadT = 0; me.reloadT = 0;
    g.computeAim(); const lk = !!(g.lockTarget && g.lockTarget.info.boss); g.fire(0.4);
    return { id: J.id, w: J.warmth, lk };
  });
  if (!s0) break;
  if (s0.lk) locked++;
  await step(25);
  const w1 = await p.evaluate((id) => { const q = window.__snowtopia.game.transport.room.players.get(id); return q ? q.warmth : -1; }, s0.id);
  jw.push([Math.round(s0.w), Math.round(w1)]); if (w1 < s0.w) jackHit = true;
}
{ const c = await p.evaluate(() => window.__snowtopia.game.score.cue); ok('the band plays Jack\'s fight', c === 'boss_jack', c); }
ok('Jack\'s frost flicks fly at you, and your snowballs (with the lock-on) hit him', jackBalls > 0 && jackHit && locked > 0, JSON.stringify({ jackBalls, locked, jw }));
await p.evaluate(() => { const g = window.__snowtopia.game, room = g.transport.room, J = room.players.get(room.delve.st.workshop.boss); J.invuln = 0; room.damage(J, J.maxWarmth * 0.4, g.me.id, null, { x: J.m.x, y: J.m.y + 1, z: J.m.z }); });
await step(40);
const split = await p.evaluate(() => { const g = window.__snowtopia.game; return { jacks: [...g.players.values()].filter((q) => q.info.boss).length, copies: [...g.players.values()].filter((q) => q.info.dc).length, bar: parseFloat(document.querySelector('#bossbar .bb i').style.width) }; });
ok('at two thirds he splits into two ice copies; the bar follows his warmth', split.jacks === 3 && split.copies === 2 && split.bar < 66 && split.bar > 40, JSON.stringify(split));
await p.evaluate(() => { const g = window.__snowtopia.game, room = g.transport.room, J = room.players.get(room.delve.st.workshop.boss); room.damage(J, J.warmth - J.maxWarmth * 0.28, g.me.id, null, { x: J.m.x, y: J.m.y + 1, z: J.m.z }); window.__putL(0, 93, 0); });
await step(60);
const rink = await p.evaluate(() => { const g = window.__snowtopia.game, V = g.delve.v.workshop, m = g.me.m; return { vis: V.rink.visible, ice: g.delve.tiles.workshop.filter((t) => t.ice).length, surf: m.surface, copies: [...g.players.values()].filter((q) => q.info.dc).length }; });
ok('at a third the floor freezes into a rink (and you slide on it), the copies gone', rink.vis && rink.ice > 50 && rink.surf === 'ice' && rink.copies === 0, JSON.stringify(rink));
await p.screenshot({ path: path.join(OUT, 'delve-rink.png') });
await p.evaluate(() => { const g = window.__snowtopia.game, room = g.transport.room, J = room.players.get(room.delve.st.workshop.boss); room.damage(J, 99999, g.me.id, null, { x: J.m.x, y: J.m.y + 1, z: J.m.z }); });
await step(100);
const won = await p.evaluate(() => { const g = window.__snowtopia.game; return { bar: !document.getElementById('bossbar').classList.contains('hidden'), jack: [...g.players.values()].some((q) => q.info.boss), scrap: [...g.ents.values()].some((r) => r.e.k === 'scrap'), lift: g.delve.v.workshop.lift.visible, rink: g.delve.tiles.workshop.some((t) => t.ice), banner: window.__banners.join(' || ') }; });
ok('out-snowballed, he escapes through the skylight: bar gone, the floor thaws, a scrap of paper and the lift appear', !won.bar && !won.jack && won.scrap && won.lift && !won.rink && /escaped/.test(won.banner), JSON.stringify(won));
// (one of Jack's last icicles may have frozen you as he went: thaw out first)
await p.evaluate(() => { const room = window.__snowtopia.game.transport.room; if (window.__me.frozen) room.thaw(window.__me); });
await step(10);
await p.evaluate(() => { const g = window.__snowtopia.game, s = [...g.ents.values()].find((r) => r.e.k === 'scrap'); window.__put(s.e.x + 1, s.e.y - 1.08, s.e.z, -Math.PI / 2); });
await step(10);
const sp = await prompt(); await act(); await step(20);
const got = await p.evaluate(() => ({ col: window.__snowtopia.profile.data.collected.includes('scrap_1'), q: window.__snowtopia.game.quests.icebound }));
{ const c = await p.evaluate(() => window.__snowtopia.game.score.cue); ok('with him gone it cheers up again', c === 'toys', c); }
ok('the scrap\'s prompt picks it up; the quest moves on to Nutmeg', /paper scrap/.test(sp) && got.col && got.q && got.q.step === 2, JSON.stringify({ sp, got }));
await p.evaluate(() => window.__putL(0, 103, 0)); await step(10);
const lp = await prompt(); await act(); await step(30);
w = await where();
const up = await p.evaluate(() => ({ world: window.__snowtopia.game.world_view.root.visible, delve: window.__snowtopia.game.delve.root.visible }));
ok('the lift takes you back up to the Toy Works, and the world comes back', /lift/i.test(lp) && w.ly < -1000 && up.world && !up.delve, JSON.stringify({ lp, w, up }));

// ---- a phone held upright: the boss bar fits under the top buttons
await p.setViewportSize({ width: 390, height: 844 });
await p.evaluate(() => { const g = window.__snowtopia.game; g.delve.bossInfo = () => ({ name: 'Jack Frost', k: 0.55, ph: 2 }); window.__snowtopia.ui.bossLine('Jack Frost', 'Now, which one of us is the real Jack?'); });
await step(10);
const bb = await p.evaluate(() => { const r = document.getElementById('bossbar').getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, vw: innerWidth }; });
ok('on a phone held upright the boss bar fits on screen', bb.l >= 0 && bb.r <= bb.vw && bb.t >= 0 && bb.b < 260, JSON.stringify(bb));
await p.screenshot({ path: path.join(OUT, 'delve-portrait.png') });
await p.evaluate(() => { delete window.__snowtopia.game.delve.bossInfo; });

console.log(res.join('\n'));
const bad = res.some((r) => r.startsWith('FAIL')) || errs.length;
console.log(errs.length ? 'page errors: ' + errs.join(' | ') : 'no page errors');
console.log(bad ? 'DELVE CHECKS FAILED' : 'DELVE OK');
await b.close(); srv.kill();
process.exit(bad ? 1 : 0);
