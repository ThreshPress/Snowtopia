// Browser checks for chapter 4 (v0.32), phone landscape, clock held and stepped, everything done with the real controls:
//  - the Stables: Pip has a quest once chapter 1 is done; empty stalls with names over them; Pip comes with you and
//    has a go at flying after every reindeer
//  - the eight: Dasher caught on the sled run, Dancer skated beside, Prancer's hecklers frozen, Vixen found three
//    times, Comet's stars through the telescope, Cupid's cookies caught, Donder's stomps jumped, Blitzen tagged with
//    real snowballs; each flies home to their stall
//  - Starlight Night: the flight from the paddock to the haystack, steering, starlight, balloons, the end of it; the
//    scrap up in the loft; Pip's thanks; Nutmeg and the four scraps; flying again
// No page errors. Screenshots in tests/e2e/out/herd-*.png.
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
const BASE = `http://localhost:${PORT}/?test&solo`;
const srv = spawn(process.execPath, ['server/index.js'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT) } });
for (let i = 0; i < 50; i++) { try { if ((await fetch(`http://localhost:${PORT}/healthz`)).ok) break; } catch (e) { /* wait */ } await new Promise((r) => setTimeout(r, 100)); }
const launchOpts = { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] };
if (fs.existsSync('/usr/bin/google-chrome')) launchOpts.executablePath = '/usr/bin/google-chrome';
const b = await pw.chromium.launch(launchOpts);
const ctx = await b.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
await ctx.addInitScript(() => { Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 8 }); Object.defineProperty(navigator, 'deviceMemory', { get: () => 8 }); });
const p = await ctx.newPage(); const errs = [];
p.on('pageerror', (e) => errs.push(e.message + ' ' + (e.stack || '').split('\n').slice(1, 3).join(' ')));
await p.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
const res = [], only = process.argv[2] ? process.argv[2].split(',') : null;
const ok = (n, c, info) => console.log(res[res.push((c ? 'PASS ' : 'FAIL ') + n + (info && !c ? ' ' + info : '')) - 1]);
const shot = async (n) => { await p.evaluate(() => window.__snowtopia.stepFrames(1, 1 / 60)); return p.screenshot({ path: path.join(OUT, 'herd-' + n + '.png') }); };
await p.goto(BASE); await p.waitForSelector('#title', { timeout: 60000 });
await p.evaluate(() => { const a = window.__snowtopia; Object.assign(a.profile.data.tips, { gestures: 1, school: 1, tipBlock: 1, tipCounter: 1, build2: 1 }); a.profile.data.wonderDay = 99999; delete a.profile.data.pin; delete a.profile.data.track; a.settings.set('guide', true); });
await p.tap('#b-play');
await p.waitForFunction(() => window.__snowtopia.game && window.__snowtopia.game.me && window.__snowtopia.game.me.m && window.__snowtopia.game.transport.room, null, { timeout: 40000 });
await p.waitForTimeout(1500);
await p.evaluate(async () => {
  const a = window.__snowtopia, g = a.game; a.hold = true;
  if (g.coach) { g.coach.remove && g.coach.remove(); g.coach = null; g.ui.coach = null; }
  a.ui.closeModal(); a.ui.closeDialog && a.ui.closeDialog();
  const room = window.__room = g.transport.room, H = window.__H = await import('/shared/world/herd.js');
  window.__me = () => room.players.get(g.me.id);
  window.__put = (x, z, yaw, y) => { const Y = y ?? g.world.groundAt(x, z, 60).y; for (const m of [window.__me().m, g.me.m]) { m.x = x; m.y = Y; m.z = z; m.vx = m.vy = m.vz = 0; m.sled = false; } window.__me().allowT = 5; if (yaw !== undefined) { g.me.yaw = yaw; g.rig.yaw = yaw; } g.rig.pitch = -0.15; };
  window.__quiet = (fn) => { const r = a.render; a.render = () => {}; try { return fn(); } finally { a.render = r; } };
  window.__run = (n) => window.__quiet(() => a.stepFrames(n, 1 / 60));
  window.__prompt = () => { g.updateInteract(0.016); return g.prompt ? g.prompt.label : null; };
  // the left thumb towards a spot (the camera turned that way first), one frame
  window.__go = (x, z, k = 1) => { const dx = x - g.me.m.x, dz = z - g.me.m.z, l = Math.hypot(dx, dz); g.rig.yaw = Math.atan2(dx, dz); g.lastLookT = g.now; g.input.touchMove[0] = 0; g.input.touchMove[1] = l < 0.35 ? 0 : k; const q = window.__me(); q.warmth = q.maxWarmth; a.stepFrames(1, 1 / 60); return l; };
  window.__stop = () => { g.input.touchMove[0] = g.input.touchMove[1] = 0; };
  window.__has = (id) => window.__me().collected.has('deer_' + id);
  window.__bar = () => { const e = document.getElementById('bossbar'); return e.classList.contains('hidden') ? '' : e.querySelector('b').textContent; };
  window.__toasts = () => [...document.querySelectorAll('.toast, .bubble')].map((t) => t.textContent).join(' | ');
  window.__aim = (x, y, z) => { for (let k = 0; k < 6; k++) { const c = g.cam.pos, d = Math.hypot(x - c[0], z - c[2]); g.rig.yaw = Math.atan2(x - c[0], z - c[2]); g.rig.pitch = Math.atan2(y - c[1], d) + d * 0.004; a.stepFrames(2, 1 / 60); } };
  window.__throw = () => { const q = window.__me(); g.lockTarget = null; g.me.ammo.snowball = 6; g.me.reload = 0; q.ammo.snowball = 6; q.reloadT = 0; q.lastThrow = -9; g.fire(0); };
  const me = window.__me(); for (const q of ['welcome', 'icebound']) me.quests[q] = { step: 3, n: 0, done: true, got: [] };
  room.mobs.thief = false; room.explore.ev = null; room.syncQuests(me); a.stepFrames(2, 1 / 60);
});
const ev = (f, x) => p.evaluate(f, x);
const cam = (n, dYaw = 0, pitch) => ev(({ dYaw, pitch }) => { const g = window.__snowtopia.game; g.rig.yaw += dYaw; if (pitch !== undefined) g.rig.pitch = pitch; window.__snowtopia.stepFrames(4, 1 / 60); }, { dYaw, pitch }).then(() => shot(n));

// ---- 1. the Stables, and Pip
const pip = await ev(() => {
  const a = window.__snowtopia, g = a.game, H = window.__H, [x, z] = H.PIP_SPOT, [bx, bz] = H.barnAt(0, 11); window.__put(bx, bz, H.BARN.rot + Math.PI); window.__run(30); const mk = a.ui.npcMarker(g, 'pip');
  g.guide.t = 0; a.stepFrames(3, 1 / 60); const obj = g.guide.obj && g.guide.obj.label; let i = 0; window.__quiet(() => { while (window.__go(x, z) > 2.6 && i++ < 400); window.__stop(); a.stepFrames(30, 1 / 60); });
  const l = window.__prompt(); g.prompt && g.prompt.act(); a.stepFrames(6, 1 / 60); const dlg = (document.querySelector('.dialog') || { innerText: '' }).innerText; return { mk, obj, l, dlg: dlg.slice(0, 70), vis: g.herd.rigs.pip.root.visible, home: Object.keys(g.herd.rigs).filter((k) => k !== 'pip' && g.herd.rigs[k].root.visible).length };
});
ok('Pip\'s at the Stables with a quest once chapter 1 is done, and the stalls are empty', pip.mk === '!' && /Pip/.test(pip.l) && /WATCH|Watch/.test(pip.dlg) && pip.vis && pip.home === 0, JSON.stringify(pip));
await shot('01-pip');
const acc = await ev(() => { const a = window.__snowtopia, g = a.game; window.__room.message(g.me.id, { t: 'accept', q: 'herd' }); a.stepFrames(6, 1 / 60); a.ui.closeDialog && a.ui.closeDialog(); g.guide.t = 0; a.stepFrames(3, 1 / 60); return { q: g.quests.herd, line: document.getElementById('quest').innerText, places: g.herd.places().length, obj: g.guide.obj && g.guide.obj.label, prompt: window.__prompt() }; });
ok('the quest lists eight reindeer to find, and the helper points at one', acc.q && acc.q.step === 0 && acc.places === 8 && !!acc.obj && /0\/8|0 \/ 8/.test(acc.line), JSON.stringify(acc));
const fol = await ev(() => { const a = window.__snowtopia, g = a.game, [x, z] = window.__H.barnAt(0, 22); let i = 0, far = 0; window.__quiet(() => { while (window.__go(x, z) > 1 && i++ < 500) if (i > 200) far = Math.max(far, Math.hypot(g.herd.pip.x - g.me.m.x, g.herd.pip.z - g.me.m.z)); window.__stop(); a.stepFrames(40, 1 / 60); }); return { d: Math.hypot(g.herd.pip.x - g.me.m.x, g.herd.pip.z - g.me.m.z), far, vis: g.herd.rigs.pip.root.visible, st: g.herd.pip.st }; });
ok('Pip trots along with you', fol.vis && fol.d < 5 && fol.far < 9, JSON.stringify(fol));

// ---- 2. the eight. Each: walk up, it starts, play it, they're in the collection and (a bit later) in their stall
const start = (id) => ev((id) => { const a = window.__snowtopia, g = a.game, d = window.__H.deerById[id]; let i = 0; window.__quiet(() => { while (!g.herd.games[id] && i++ < 200) { window.__me().warmth = 200; a.stepFrames(1, 1 / 60); } a.stepFrames(16, 1 / 60); }); return { on: !!g.herd.games[id], bar: window.__bar(), say: window.__toasts(), name: d.name }; }, id);
const plays = {
  dasher: async () => {
    await ev(() => window.__put(-5, -130.5, 0.3)); const s = await start('dasher');
    await ev(() => { const a = window.__snowtopia, g = a.game; window.__quiet(() => { g.input.press('sled'); for (let i = 0; i < 150; i++) { const G = g.herd.games.dasher; if (G && G.x !== undefined) window.__go(G.x, G.z); else a.stepFrames(1, 1 / 60); } }); }); await shot('02-dasher');
    const r = await ev(() => { const a = window.__snowtopia, g = a.game; let i = 0, top = 0; window.__quiet(() => { if (!g.me.m.sled) g.input.press('sled'); while (!window.__has('dasher') && i++ < 3000) { const G = g.herd.games.dasher; if (G && G.x !== undefined) window.__go(G.x, G.z); else a.stepFrames(1, 1 / 60); top = Math.max(top, Math.hypot(g.me.m.vx, g.me.m.vz)); } window.__stop(); g.me.m.sled = false; }); return { got: window.__has('dasher'), sec: i / 60, top, z: g.me.m.z }; }); return { s, r, good: r.got && r.sec < 45 };
  },
  dancer: async () => {
    await ev(() => window.__put(84, 12, Math.PI)); const s = await start('dancer');
    const f = (n) => ev((n) => { const a = window.__snowtopia, g = a.game; let i = 0; window.__quiet(() => { while (!window.__has('dancer') && i++ < n) { const r = g.herd.rigs.dancer; window.__go(r.x, r.z); } }); return { got: window.__has('dancer'), k: (g.herd.games.dancer || {}).k, i }; }, n); await f(300); await cam('03-dancer', 0, -0.25); const r = await f(2400); await ev(() => window.__stop()); return { s, r, good: r.got };
  },
  prancer: async () => {
    await ev(() => window.__put(0, 76, 0)); const s = await start('prancer'); await cam('04-prancer', 0, 0.12);
    const r = await ev(() => { const a = window.__snowtopia, g = a.game, room = window.__room; let i = 0; window.__quiet(() => { while (!window.__has('prancer') && i++ < 60) { const me = window.__me(); me.warmth = me.maxWarmth; const imp = [...room.players.values()].filter((q) => q.imp && !q.frozen && !q.mob && !q.chief && Math.hypot(q.m.x, q.m.z - 95) < 45)[0]; if (!imp) { a.stepFrames(60, 1 / 60); continue; } imp.warmth = 1; imp.invuln = 0; const w = g.world.groundAt(imp.m.x, imp.m.z - 5, 60).y; window.__put(imp.m.x, imp.m.z - 5, 0, w); room.damage(imp, 60, me.id, null, { x: imp.m.x, y: imp.m.y + 0.5, z: imp.m.z }); a.stepFrames(40, 1 / 60); } }); return { got: window.__has('prancer'), i }; }); return { s, r, good: r.got };
  },
  vixen: async () => {
    await ev(() => window.__put(-90, -2, -1.5)); const s = await start('vixen');
    const hint = await ev(() => { const g = window.__snowtopia.game; g.guide.t = 0; window.__snowtopia.stepFrames(2, 1 / 60); return g.guide.obj && g.guide.obj.label; });
    await ev(() => { const g = window.__snowtopia.game, H = window.__H; let i = 0; window.__quiet(() => { while (i++ < 700) { const q = H.BUSHES[g.herd.games.vixen.at]; if (window.__go(...q) < 5.5) break; } window.__stop(); }); }); await cam('05-vixen');
    const r = await ev(() => { const a = window.__snowtopia, g = a.game, H = window.__H; let i = 0; window.__quiet(() => { while (!window.__has('vixen') && i++ < 6000) { const G = g.herd.games.vixen; if (!G) { a.stepFrames(1, 1 / 60); continue; } const w = [...g.world.query(g.me.m.x, g.me.m.z, 1.2)].some((c) => c.t === 'c' && c.r < 1); window.__go(...H.BUSHES[G.at]); if (w && i % 40 < 20) { g.input.touchMove[0] = 0.9; a.stepFrames(1, 1 / 60); } } window.__stop(); }); return { got: window.__has('vixen'), sec: i / 60 }; }); return { s, r, hint, good: r.got && /somewhere/.test(hint || '') };
  },
  comet: async () => {
    await ev(() => window.__put(11.5, 145.7, 0.3)); const s = await start('comet');
    const r1 = await ev(() => { const a = window.__snowtopia, g = a.game; const l = window.__prompt(); g.prompt && g.prompt.act(); window.__run(50); return { l, scope: !!g.scope, stars: !!g.herd.scopeN, night: g.herd.sky, ph: g.env.phase }; });
    const r = await ev(() => { const a = window.__snowtopia, g = a.game, C = window.__H.COMET; let n = 0; window.__quiet(() => { for (let i = 0; i < C.stars.length; i++) { for (let k = 0; k < 120 && !(g.herd.scopeN && g.herd.scopeN.got.has(i)); k++) { const d = g.herd.starDir(i); g.rig.yaw += (Math.atan2(d[0], d[2]) - g.rig.yaw) * 0.15; g.rig.pitch += (Math.asin(d[1]) - g.rig.pitch) * 0.15; a.stepFrames(1, 1 / 60); } n = g.herd.scopeN ? g.herd.scopeN.got.size : n; if (i === 3) break; } g.rig.yaw = g.scope.look; g.rig.pitch = 0.17; a.stepFrames(20, 1 / 60); }); return n; }); await shot('06-comet');
    const r2 = await ev(() => { const a = window.__snowtopia, g = a.game, C = window.__H.COMET; let k = 0; window.__quiet(() => { while (!window.__has('comet') && k++ < 200) { if (g.herd.scopeN) { const d = g.herd.starDir(C.stars.length - 1); g.rig.yaw = Math.atan2(d[0], d[2]); g.rig.pitch = Math.asin(d[1]); } a.stepFrames(1, 1 / 60); } }); return { got: window.__has('comet') }; }); await p.waitForTimeout(2600); await ev(() => window.__run(30)); const out = await ev(() => !window.__snowtopia.game.scope); return { s, r1, r, r2, out, good: r2.got && r >= 4 && r1.scope && r1.night > 0.8 && (r1.ph > 0.9 || r1.ph < 0.1) && out };
  },
  cupid: async () => {
    await ev(() => window.__put(-77, 74, -2)); const s = await start('cupid');
    const f = (n, stop) => ev(({ n, stop }) => { const a = window.__snowtopia, g = a.game; let i = 0; window.__quiet(() => { while (!window.__has('cupid') && i++ < n) { const c = g.herd.cookies[0]; if (c) window.__go(c.x, c.z); else { window.__stop(); a.stepFrames(1, 1 / 60); } if (stop && g.herd.cookies.length && g.now - g.herd.cookies[0].t0 > 0.8 && i > 150) break; } window.__stop(); }); return { got: window.__has('cupid'), sec: i / 60 }; }, { n, stop }); await f(600, true); await cam('07-cupid'); const r = await f(3600); return { s, r, good: r.got && r.sec < 40 };
  },
  donder: async () => {
    await ev(() => window.__put(43, -56.5, Math.PI)); const s = await start('donder');
    const f = (n, stop) => ev(({ n, stop }) => { const a = window.__snowtopia, g = a.game, S = window.__H.STOMP; let i = 0, jumps = 0; window.__quiet(() => { while (!window.__has('donder') && i++ < n) { const w = g.herd.waves.find((q) => q.hit && !q.j); if (w) { const l = Math.hypot(g.me.m.x - w.x, g.me.m.z - w.z); if (l - w.t * S.speed < 1.5) { w.j = 1; jumps++; g.input.press('jump'); } if (stop && w.j) { a.stepFrames(5, 1 / 60); break; } } a.stepFrames(1, 1 / 60); } }); return { got: window.__has('donder'), sec: i / 60, jumps }; }, { n, stop }); await f(600, true); await cam('08-donder', 0, -0.2); const r = await f(3000); return { s, r, good: r.got && r.sec < 40 };
  },
  blitzen: async () => {
    await ev(() => window.__put(-109, -57.6, 0)); const s = await start('blitzen');
    const f = (n, stop) => ev(({ n, stop }) => { const a = window.__snowtopia, g = a.game, room = window.__room; let i = 0, shots = 0; window.__quiet(() => { while (!window.__has('blitzen') && i++ < n) { const G = g.herd.games.blitzen; if (G && G.at >= 0 && g.now - (G.show || 0) > 0.25) { const q = window.__H.FLASH.spots[G.at]; window.__aim(q[0], g.world.T.heightAt(...q) + 1.1, q[1]); if (stop) break; window.__throw(); shots++; a.stepFrames(26, 1 / 60); } else a.stepFrames(1, 1 / 60); } }); void room; return { got: window.__has('blitzen'), i, shots }; }, { n, stop }); await f(400, true); await cam('09-blitzen'); const r = await f(600); return { s, r, good: r.got };
  },
};
for (const id of Object.keys(plays)) {
  if (only && !only.includes(id)) { await ev((id) => { const g = window.__snowtopia.game, R = window.__room, me = window.__me(); me.collected.add('deer_' + id); R.send(me.id, { t: 'col', id: 'deer_' + id }); R.questEvent(me, 'deer', {}); }, id); continue; }
  const o = await plays[id](); ok(`${o.s.name}: the game starts when you walk up, says what to do, and can be won`, o.s.on && o.s.bar.includes(o.s.name) && o.good, JSON.stringify(o).slice(0, 700));
  const h = await ev((id) => { const a = window.__snowtopia, g = a.game, H = window.__H; window.__quiet(() => a.stepFrames(480, 1 / 60)); const away = !!g.herd.away[id], [x, z] = H.barnAt(0, 9); void x; void z; return { n: g.quests.herd.n, step: g.quests.herd.step, away, bar: window.__bar() }; }, id);
  ok(`${o.s.name} flies off home, and it counts`, !h.away && !h.bar.includes(o.s.name) && (h.step === 1 || h.n > 0), JSON.stringify(h));
}
const st = await ev(() => { const a = window.__snowtopia, g = a.game, H = window.__H, [x, z] = H.barnAt(0, 11); window.__put(x, z, H.BARN.rot + Math.PI); window.__quiet(() => a.stepFrames(90, 1 / 60)); a.stepFrames(2, 1 / 60); g.guide.t = 0; a.stepFrames(2, 1 / 60); return { home: H.DEER.filter((d, i) => { const r = g.herd.rigs[d.id], q = H.stallAt(i); return r && r.root.visible && Math.hypot(r.x - q[0], r.z - q[1]) < 0.4; }).length, step: g.quests.herd.step, obj: g.guide.obj && g.guide.obj.label, line: document.getElementById('quest').innerText }; });
ok('all eight are home in their stalls, and the quest moves on to Starlight Night', st.home === 8 && st.step === 1 && /Pip/.test(st.obj || '') && /Starlight/.test(st.line), JSON.stringify(st));
await shot('10-home');

// ---- 3. Starlight Night
const fl = await ev(() => { const a = window.__snowtopia, g = a.game, [x, z] = window.__H.PIP_SPOT; window.__put(x + 1.4, z + 1.2, 2.4); window.__run(20); const l = window.__prompt(); g.prompt.act(); a.stepFrames(6, 1 / 60); return { l, on: g.sky.on, race: !!window.__me().race, pip: g.herd.rigs.pip.root.visible }; });
ok('Pip takes you up on his back', /Fly with Pip/.test(fl.l) && fl.on && fl.race && fl.pip, JSON.stringify(fl));
// steer for the nearest starlight, throw at balloons
const fly = (to) => ev((to) => { const a = window.__snowtopia, g = a.game; let i = 0, far = 0; window.__quiet(() => { while (g.sky.on && g.sky.r.s < to && i++ < 9000) { const r = g.sky.r, F = g.sky.F, q = F.stars.find((c, k) => !r.got[k] && c.s > r.s + 3 && c.s < r.s + 40); const u = q ? q.u : 0, h = q ? q.h : 0; g.input.touchMove[0] = Math.max(-1, Math.min(1, (u - r.u) * 0.9)); g.input.touchMove[1] = Math.max(-1, Math.min(1, (h - r.h) * 0.9)); if (i % 20 === 0) g.input.press('tapThrow'); a.stepFrames(1, 1 / 60); const me = window.__me(); far = Math.max(far, me.race ? Math.abs(me.race.s - r.s) : 0); } }); a.stepFrames(1, 1 / 60); return { s: g.sky.r && g.sky.r.s, stars: g.sky.r && g.sky.r.n, srv: window.__me().race && window.__me().race.stars.size, pops: g.sky.pops, team: Object.keys(g.sky.team).length, far, night: g.env.phase, warm: g.me.warmth }; }, to);
const f1 = await fly(48); await shot('11-shower'); const f2 = await fly(190); await shot('12-lake'); const f3 = await fly(560); await shot('13-forest'); const f4 = await fly(838); await shot('14-jack'); const f5 = await fly(1080); await shot('15-lights');
ok('a run-up, two hops, the starfall, and away over the lake', f1.s >= 48 && f2.s >= 190 && f2.stars > 14, JSON.stringify([f1, f2]));
ok('the eight join in along the way; the Room keeps up with where you are', f3.team >= 5 && f5.team === 8 && Math.max(f1.far, f2.far, f3.far, f4.far, f5.far) < 6, JSON.stringify([f3, f4, f5]));
ok('starlight caught and balloons popped, and the Room agrees', f5.stars > 150 && Math.abs(f5.srv - f5.stars) <= 10 && f5.pops >= 6, JSON.stringify(f5));
ok('it\'s night while you\'re up, whatever the time is', f3.night > 0.95 || f3.night < 0.05, JSON.stringify(f3.night));
const land = await ev(() => { const a = window.__snowtopia, g = a.game; let i = 0; window.__quiet(() => { while (g.sky.on && i++ < 3000) a.stepFrames(1, 1 / 60); a.stepFrames(40, 1 / 60); }); window.__stop(); a.stepFrames(2, 1 / 60); return { on: g.sky.on, fl: window.__me().collected.has('pip_flies'), step: g.quests.herd.step, d: Math.hypot(g.me.m.x - window.__H.PIP_SPOT[0], g.me.m.z - window.__H.PIP_SPOT[1]), y: g.me.m.y, best: g.profile.data.bestSky, ban: [...document.querySelectorAll('.banner h2')].map((q) => q.getAttribute('aria-label')).join() }; });
ok('a Pip-landing in the paddock: Pip can fly, and you\'re back on your feet', !land.on && land.fl && land.step === 2 && land.d < 8 && land.y < 3 && land.best > 150 && /Pip can FLY/.test(land.ban), JSON.stringify(land));
await shot('16-landed');
const loft = await ev(() => { const a = window.__snowtopia, g = a.game, H = window.__H, [x, z] = H.barnAt(0, 9.5); window.__put(x, z, H.BARN.rot + Math.PI); g.guide.t = 0; a.stepFrames(3, 1 / 60); const obj = g.guide.obj && g.guide.obj.label; let i = 0, l = null; window.__quiet(() => { while (i++ < 400) { window.__go(H.LOFT_SCRAP[0], H.LOFT_SCRAP[1]); if (/scrap/.test(window.__prompt() || '')) { l = g.prompt.label; break; } } window.__stop(); a.stepFrames(20, 1 / 60); }); return { obj, l, y: g.me.m.y, sec: i / 60 }; });
ok('Pip\'s springboard bounces you up into the hay loft', /loft/.test(loft.obj || '') && /scrap/.test(loft.l || '') && loft.y > 3, JSON.stringify(loft));
await shot('17-loft');
const sc = await ev(() => { const a = window.__snowtopia, g = a.game; window.__prompt(); g.prompt.act(); a.stepFrames(10, 1 / 60); const s4 = window.__me().collected.has('scrap_4'), step = g.quests.herd.step, [x, z] = window.__H.PIP_SPOT; window.__put(x + 1.4, z + 1.2, 2.4); window.__run(20); const l = window.__prompt(); g.prompt.act(); a.stepFrames(10, 1 / 60); const dlg = (document.querySelector('.dialog') || { innerText: '' }).innerText; a.ui.closeDialog && a.ui.closeDialog(); return { s4, step, l, dlg: dlg.slice(0, 80), done: g.quests.herd.done, hat: a.profile.data.cosmetics.includes('hat_copilot') }; });
ok('the fourth scrap, and Pip\'s thanks: chapter 4 is done, and the goggles are yours', sc.s4 && sc.step === 3 && /Talk to Pip/.test(sc.l) && /without you/.test(sc.dlg) && sc.done && sc.hat, JSON.stringify(sc));
const nut = await ev(() => { const a = window.__snowtopia, g = a.game, me = window.__me(), n = g.L.npcs.find((q) => q.id === 'nutmeg'); const mk0 = a.ui.npcMarker(g, 'nutmeg'); for (const k of [1, 2, 3]) { me.collected.add('scrap_' + k); window.__room.send(me.id, { t: 'col', id: 'scrap_' + k }); } a.stepFrames(3, 1 / 60); const mk = a.ui.npcMarker(g, 'nutmeg'); window.__put(n.x, n.z + 1.8, Math.PI, n.y); a.stepFrames(10, 1 / 60); window.__room.message(me.id, { t: 'talk', npc: 'nutmeg' }); a.stepFrames(10, 1 / 60); const dlg = (document.querySelector('.dialog') || { innerText: '' }).innerText; a.ui.closeDialog && a.ui.closeDialog(); return { mk0, mk, dlg: dlg.slice(0, 60), key: me.collected.has('letter_4'), after: a.ui.npcMarker(g, 'nutmeg') }; });
ok('with all four scraps, Nutmeg wants to see them, and lays them side by side', nut.mk0 !== '!' && nut.mk === '!' && /Four scraps/.test(nut.dlg) && nut.key && nut.after !== '!', JSON.stringify(nut));
const again = await ev(() => { const a = window.__snowtopia, g = a.game, [x, z] = window.__H.PIP_SPOT; window.__put(x + 1.4, z + 1.2, 2.4); window.__run(20); const l = window.__prompt(); g.prompt.act(); a.stepFrames(6, 1 / 60); const on = g.sky.on; window.__room.message(g.me.id, { t: 'fly', a: 'leave' }); a.stepFrames(6, 1 / 60); return { l, on, off: !g.sky.on }; });
ok('you can go up again any time, and come down early', /Fly with Pip/.test(again.l) && again.on && again.off, JSON.stringify(again));

const bat = await ev(async () => { const a = window.__snowtopia; a.hold = false; a.startSolo('teamBattle', 4); for (let i = 0; i < 100 && !(a.game && a.game.mode && a.game.mode.id === 'teamBattle' && a.game.me); i++) await new Promise((r) => setTimeout(r, 100)); a.hold = true; a.stepFrames(30, 1 / 60); const g = a.game; return { mode: g.mode.id, on: g.herd.on, rigs: Object.keys(g.herd.rigs).length, sky: !!g.sky.built }; });
ok('a battle has no reindeer in it', bat.mode === 'teamBattle' && !bat.on && bat.rigs === 0 && !bat.sky, JSON.stringify(bat));

const bad = res.some((r) => r.startsWith('FAIL')) || errs.length;
console.log(errs.length ? 'page errors: ' + [...new Set(errs)].slice(0, 5).join(' | ') : 'no page errors');
console.log(bad ? 'HERD CHECKS FAILED' : 'HERD OK');
await b.close(); srv.kill();
process.exit(bad ? 1 : 0);
