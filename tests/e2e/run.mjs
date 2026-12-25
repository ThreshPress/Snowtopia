// Browser end-to-end checks (needs Playwright + Chrome: `npm i -D playwright && npx playwright install chromium`).
// Starts the server, then: boots at desktop/tablet/phone sizes, plays a solo match, and
// connects two browsers to one online room. Screenshots go to tests/e2e/out/.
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
const PORT = 4100 + Math.floor(Math.random() * 50);
const BASE = `http://localhost:${PORT}/?test`;
const srv = spawn(process.execPath, ['server/index.js'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT) } });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
for (let i = 0; i < 50; i++) { try { if ((await fetch(`http://localhost:${PORT}/healthz`)).ok) break; } catch (e) { /* wait */ } await sleep(100); }

const launchOpts = { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] };
if (fs.existsSync('/usr/bin/google-chrome')) launchOpts.executablePath = '/usr/bin/google-chrome';
const browser = await pw.chromium.launch(launchOpts);
const errors = [];
let failed = false;
const check = (ok, msg) => { console.log((ok ? 'PASS ' : 'FAIL ') + msg); if (!ok) failed = true; };

async function page(vp, touch) {
  const ctx = await browser.newContext({ viewport: vp, hasTouch: touch, isMobile: touch });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(e.message));
  await p.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await p.goto(BASE);
  await p.waitForSelector('#title', { timeout: 60000 });
  return p;
}

// Thumb gestures, driven by precisely timed pointer events. Drawing is paused meanwhile, because the
// software GPU used in CI makes frames so slow that real swipe timing can't be reproduced.
// wait until the game's own clock has moved on by `secs` (frames are capped at 0.05 s each, so a very slow
// renderer runs the game slower than real time)
async function gameTime(p, secs) {
  await p.evaluate(() => { const A = window.__snowtopia; if (!A.__gtWrap) { const f = A.frame.bind(A); A.__gt = 0; A.frame = (dt) => { A.__gt += dt; return f(dt); }; A.__gtWrap = 1; } A.__gt0 = A.__gt; });
  await p.waitForFunction((secs) => { const A = window.__snowtopia; return A.__gt - A.__gt0 >= secs; }, secs, { timeout: 30000 });
}
async function gestures(p, vp) {
  await p.evaluate(() => {
    const app = window.__snowtopia, g = app.game; app.__render = app.render; app.render = () => {};
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const ev = (type, id, x, y) => document.elementFromPoint(x, innerHeight / 2).dispatchEvent(new PointerEvent(type, { pointerId: id, clientX: x, clientY: y, pointerType: 'touch', bubbles: true, cancelable: true }));
    window.__gesture = async (id, x, y, path, holdEnd = 0) => { ev('pointerdown', id, x, y); let px = x, py = y; for (const [dt, nx, ny] of path) { await sleep(dt); px = nx; py = ny; ev('pointermove', id, px, py); } await sleep(holdEnd); ev('pointerup', id, px, py); };
    window.__st = () => { const m = g.me.m; return { ammo: g.me.ammo[g.me.weapon] | 0, vy: m.vy, yaw: g.rig.yaw, ab: g.me.abilityCd, sled: m.sled, charge: g.me.charge }; };
  });
  const R = [vp.width * 0.86, vp.height * 0.7], L = [vp.width * 0.14, vp.height * 0.7], C = [vp.width * 0.5, vp.height * 0.4];
  const st = () => p.evaluate(() => window.__st());
  await p.evaluate(() => { const g = window.__snowtopia.game; g.me.ammo[g.me.weapon] = 6; g.me.reloadT = 0; g.me.lastThrow = -9; });
  let a = await st();
  await p.evaluate(([x, y]) => window.__gesture(21, x, y, [], 60), R); await p.waitForTimeout(400);
  let b = await st(); check(b.ammo === a.ammo - 1, 'gesture: tap right side throws');
  await p.evaluate(([x, y]) => window.__gesture(22, x, y, [], 600), R); await p.waitForTimeout(400);
  const c = await st(); check(c.ammo === b.ammo - 1, 'gesture: hold right side packs a snowball, release throws');
  await p.evaluate(([x, y]) => window.__gesture(23, x, y, [[30, x, y - 25], [30, x, y - 55], [30, x, y - 85]], 10), R); await p.waitForTimeout(60);
  check((await st()).vy > 2, 'gesture: swipe up jumps');
  await p.waitForTimeout(1200);
  a = await st();
  await p.evaluate(([x, y]) => window.__gesture(24, x, y, Array.from({ length: 12 }, (_, i) => [20, x + (i + 1) * 10, y - (i + 1) * 3])), C); await p.waitForTimeout(300);
  b = await st(); check(Math.abs(b.yaw - a.yaw) > 0.2 && b.ammo === a.ammo, 'gesture: swiping the middle of the screen turns the camera without throwing');
  a = await st();
  await p.evaluate(([x, y]) => window.__gesture(29, x, y, Array.from({ length: 6 }, (_, i) => [20, x - (i + 1) * 10, y])), [vp.width * 0.5, vp.height * 0.1]); await p.waitForTimeout(300);
  b = await st(); check(Math.abs(b.yaw - a.yaw) > 0.1, 'gesture: swiping along the top turns the camera too');
  await p.evaluate(async ([x, y]) => { await window.__gesture(25, x, y, [], 60); await new Promise((r) => setTimeout(r, 120)); await window.__gesture(26, x + 4, y, [], 60); }, L); await p.waitForTimeout(300);
  check((await st()).ab > 0, 'gesture: double-tap left side uses the special power');
  await p.evaluate(([x, y]) => window.__gesture(27, x, y, [[30, x, y + 25], [30, x, y + 55], [30, x, y + 85]], 10), R);
  // look for it over the next frames (on a slow software renderer one frame can take longer than the old 80 ms wait)
  const sl = await p.waitForFunction(() => { const g = window.__snowtopia.game, rp = [...g.transport.room.players.values()].find((q) => !q.bot && !q.imp); return g.me.m.slideT > 0 && rp.dodgeT > 0 ? { slide: true, dodge: true } : null; }, null, { timeout: 2000, polling: 'raf' }).then((h) => h.jsonValue()).catch(async () => p.evaluate(() => { const g = window.__snowtopia.game, rp = [...g.transport.room.players.values()].find((q) => !q.bot && !q.imp); return { slide: g.me.m.slideT > 0, dodge: rp.dodgeT > 0 }; }));
  check(sl.slide && sl.dodge, 'gesture: swipe down slides, and the server opens a dodge window ' + JSON.stringify(sl));
  await p.waitForTimeout(1300);
  await p.evaluate(([x, y]) => window.__gesture(30, x, y, [[30, x - 22, y], [30, x - 50, y], [30, x - 80, y]], 10), R); await p.waitForTimeout(80);
  const rl = await p.evaluate(() => { const g = window.__snowtopia.game, rp = [...g.transport.room.players.values()].find((q) => !q.bot && !q.imp); return { roll: g.me.m.rollT > 0, dodge: rp.dodgeT > 0, anim: rp.anim }; });
  check(rl.roll && rl.dodge, 'gesture: swipe sideways on the action pad dodge-rolls (server dodge window open)');
  // block: swipe down and keep holding raises the mittens (the server sees it); letting go lowers them
  await p.waitForTimeout(1300);
  p.evaluate(([x, y]) => window.__gesture(32, x, y, [[25, x, y + 20], [25, x, y + 45], [25, x, y + 60]], 900), R);
  await p.waitForTimeout(620);
  const bk = await p.evaluate(() => { const g = window.__snowtopia.game, rp = [...g.transport.room.players.values()].find((q) => !q.bot && !q.imp); return { me: !!g.me.blocking, server: !!rp.blocking, slide: g.me.m.slideT > 0, pad: document.querySelector('.pad.act').classList.contains('blocking') }; });
  await p.waitForTimeout(700);
  const bk2 = await p.evaluate(() => !!window.__snowtopia.game.me.blocking);
  check(bk.me && bk.server && bk.pad && !bk.slide && !bk2, 'gesture: swipe down and hold blocks (server agrees, no slide), letting go stops' + (bk.me && bk.server && !bk2 ? '' : ' ' + JSON.stringify(bk) + ' after ' + bk2));
  // crouch: hold the move pad still, drag to sneak while crouched, let go to stand up
  // (bots keep playing: a snowball's knockback mid-check would fake a fast "sneak", so no hits for a few seconds)
  await p.waitForTimeout(1400);
  await p.evaluate(() => { const rp = [...window.__snowtopia.game.transport.room.players.values()].find((q) => !q.bot && !q.imp); rp.invuln = 8; });
  const crSt = () => p.evaluate(() => { const g = window.__snowtopia.game, rp = [...g.transport.room.players.values()].find((q) => !q.bot && !q.imp); return { crouch: !!g.me.m.crouch, server: !!(rp.flags & 1024), pad: document.querySelector('.pad.move').classList.contains('crouch'), x: g.me.m.x, z: g.me.m.z, sp: Math.hypot(g.me.m.vx, g.me.m.vz) }; });
  await p.evaluate(([x, y]) => { window.__gesture(31, x, y, [[420, x, y], [40, x + 20, y - 30], [40, x + 30, y - 45], [40, x + 32, y - 50]], 900); }, L);
  await p.waitForTimeout(480);
  const cr1 = await crSt();
  await p.waitForTimeout(700);
  const cr2 = await crSt();
  await p.waitForTimeout(700);
  const cr3 = await crSt();
  check(cr1.crouch && cr1.pad && cr2.crouch && cr2.server && cr2.sp > 1 && cr2.sp < 5 && !cr3.crouch && !cr3.pad,
    `gesture: hold the move pad still to crouch, drag to sneak (speed ${cr2.sp.toFixed(1)}), let go to stand` + (cr2.sp < 5 && cr1.crouch ? '' : ' ' + JSON.stringify([cr1, cr2, cr3])));
  // analog speed: a short push creeps, a push to the edge runs (no crouch: start moving right away)
  await p.waitForTimeout(400);
  const padR = await p.evaluate(() => document.querySelector('.pad.move').getBoundingClientRect().width / 2);
  const home0 = await p.evaluate(() => { const m = window.__snowtopia.game.me.m; return [m.x, m.y, m.z]; });
  const spAt = async (frac, id) => {
    // start each push from the same spot, facing the open middle of the arena (no walls in the way)
    await p.evaluate((h) => { const g = window.__snowtopia.game, rp = [...g.transport.room.players.values()].find((q) => !q.bot && !q.imp), m = g.me.m; m.x = rp.m.x = h[0]; m.y = rp.m.y = h[1]; m.z = rp.m.z = h[2]; m.vx = m.vz = 0; rp.allowT = 5;
      let best = 0, by = 0; for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, t = g.world.raycast(m.x, m.y + 0.8, m.z, Math.sin(a), 0, Math.cos(a), 25, 0.5, true).t; if (t > best) { best = t; by = a; } }
      g.rig.yaw = by; g.lastLookT = 1e9; }, home0);
    p.evaluate(([x, y, d, id]) => window.__gesture(id, x, y, [[16, x, y - d * 0.5], [16, x, y - d]], 900), [...L, padR * frac, id]);
    await p.waitForTimeout(700);
    const v = await p.evaluate(() => Math.hypot(window.__snowtopia.game.me.m.vx, window.__snowtopia.game.me.m.vz));
    await p.waitForTimeout(500);
    return v;
  };
  const vSlow = await spAt(0.3, 41), vMid = await spAt(0.62, 42), vFull = await spAt(1.2, 43);
  check(vSlow > 0.5 && vSlow < vMid && vMid < vFull && vFull > 9, `analog stick: speed follows the push (${vSlow.toFixed(1)} / ${vMid.toFixed(1)} / ${vFull.toFixed(1)} m/s)`);
  // frozen: tapping wiggles you free sooner, and you really do come back (regression: stuck frozen forever)
  await p.waitForTimeout(1200);
  await p.evaluate(() => { const g = window.__snowtopia.game, r = g.transport.room, rp = [...r.players.values()].find((q) => !q.bot && !q.imp); for (const q of r.players.values()) if (q.bot && q.team === rp.team) { q.m.x = -45; q.m.z = 60; q.brain.thinkT = 1e9; q.brain.goal = null; } r.freeze(rp, null); window.__ft = performance.now(); });
  let freeAfter = null;
  for (let i = 0; i < 90; i++) {
    await p.evaluate(([x, y, i]) => window.__gesture(40 + i, x, y, [], 20), [i % 2 ? R[0] : L[0], R[1], i]);
    await p.waitForTimeout(60);
    if (await p.evaluate(() => !window.__snowtopia.game.me.frozen)) { freeAfter = await p.evaluate(() => (performance.now() - window.__ft) / 1000); break; }
  }
  const respawn = await p.evaluate(() => window.__snowtopia.game.mode.respawn);
  check(freeAfter !== null && freeAfter < respawn, 'frozen: tapping wiggles you free (' + (freeAfter ? freeAfter.toFixed(1) + 's' : 'never') + ', normal wait ' + respawn + 's)');
  await p.waitForTimeout(1500);
  check(await p.evaluate(() => !window.__snowtopia.game.me.frozen && document.querySelector('#frz').classList.contains('hidden')), 'frozen: stays unfrozen afterwards');
  // lock-on: an enemy straight ahead gets the red brackets
  await p.evaluate(() => { const g = window.__snowtopia.game, r = g.transport.room, rp = [...r.players.values()].find((q) => !q.bot && !q.imp); const foe = [...r.players.values()].find((q) => q.bot && q.team !== rp.team); foe.brain.thinkT = 1e9; foe.brain.goal = null; foe.brain.target = null; foe.brain.chase = false; foe.m.x = rp.m.x; foe.m.z = rp.m.z + 10 * (rp.team === 'peppermint' ? 1 : -1); g.rig.yaw = rp.team === 'peppermint' ? 0.1 : Math.PI + 0.1; g.lastLookT = -9; });
  await p.waitForTimeout(600);
  check(await p.evaluate(() => !!window.__snowtopia.game.lockTarget && document.querySelector('#lock').style.display === 'block'), 'lock-on: enemy ahead is targeted and the reticle shows');
  await p.evaluate(() => { const app = window.__snowtopia; app.render = app.__render; });
  await p.tap('#t-menu'); await p.waitForTimeout(300);
  const tiles = await p.$$eval('.tile', (e) => e.length);
  check(tiles >= 8, 'menu button opens the tile menu (' + tiles + ' tiles)');
  await p.screenshot({ path: path.join(OUT, 'phone-menu.png') });
  // the map screen: opens full-screen from the menu, pans and zooms, closes
  await p.tap('.tile:nth-child(3)'); await p.waitForTimeout(800);
  const mp = await p.evaluate(() => { const m = document.querySelector('.mapscreen'); if (!m) return null; const c = m.querySelector('canvas'); return { w: c.width, h: c.height, ui: window.__snowtopia.input.uiOpen }; });
  check(!!mp && mp.w > 0 && mp.ui, 'map: opens full-screen from the menu');
  await p.tap('[data-z=in]'); await p.waitForTimeout(200);
  await p.tap('.map-keybtn'); await p.waitForTimeout(200);
  check(await p.evaluate(() => !document.querySelector('.map-key').classList.contains('hidden')), 'map: zoom buttons and map key work');
  await p.screenshot({ path: path.join(OUT, 'phone-map.png') });
  await p.tap('.map-x'); await p.waitForTimeout(300);
  check(await p.evaluate(() => !document.querySelector('.mapscreen') && !window.__snowtopia.input.uiOpen), 'map: closes back to the game');
  // building: hammer button, aim + tap places a piece you then bump into, jump + place builds under you, Done exits
  await p.evaluate(() => { const g = window.__snowtopia.game, r = g.transport.room, rp = [...r.players.values()].find((q) => !q.bot && !q.imp);
    rp.m.x = 3.1; rp.m.z = 80.4; rp.allowT = 5; g.me.m.x = 3.1; g.me.m.z = 80.4; g.me.m.y = 0.4; g.me.m.vx = g.me.m.vz = 0; rp.snow = 30; g.me.snow = 30; g.me.snowPred = 0;
    for (const q of r.players.values()) if (q.bot) { q.m.x = -30; q.m.z = 130; q.brain.thinkT = 1e9; q.brain.goal = null; }
    g.rig.yaw = 0; g.rig.pitch = -0.42; g.lastLookT = 1e9; });
  await p.tap('#t-bld'); await p.waitForTimeout(300); const bbTiles = await p.evaluate(() => [...document.querySelectorAll('#hotbar .bbt')].map((e) => e.textContent.replace(/\d/g, '').trim())); await p.tap('#hotbar .bt-blocks'); await p.waitForTimeout(300); // (one block at a time is behind Blocks now)
  const nb = () => p.evaluate(() => [...window.__snowtopia.game.ents.values()].filter((r) => r.e.k === 'build').length);
  const b0 = await nb();
  await p.evaluate(([x, y]) => window.__gesture(41, x, y, [], 60), R); await p.waitForTimeout(500);
  const bs = await p.evaluate(() => { const g = window.__snowtopia.game, bb = g.me.building || {}; return { n: [...g.ents.values()].filter((r) => r.e.k === 'build').length, bar: document.querySelectorAll('#hotbar .bbt').length, dyn: g.world.dynamic.size, building: !!g.me.building, why: bb.why, ok: bb.ok, at: [bb.x, bb.y, bb.z], el: document.elementFromPoint(innerWidth * 0.86, innerHeight / 2)?.id || document.elementFromPoint(innerWidth * 0.86, innerHeight / 2)?.className, frozen: g.me.frozen, ui: window.__snowtopia.input.uiOpen }; });
  check(bs.building && bbTiles.join() === 'Steps,Bridge,Bouncer,Fort,Snowman,Blocks' && bs.bar === 5 && bs.n === b0 + 1 && bs.dyn >= 1, 'build: the hammer opens the build bar, tapping the right side places a piece where you aim' + (bs.n === b0 + 1 ? '' : ' ' + JSON.stringify(bs)));
  const z0 = await p.evaluate(() => { window.__snowtopia.input.touchMove[1] = 1; return window.__snowtopia.game.me.m.z; });
  // walk until stopped (by the piece) rather than for a fixed time: slow test machines cover less ground a second
  await p.waitForTimeout(800);
  for (let i = 0, prev = -1e9; i < 12; i++) { const z = await p.evaluate(() => window.__snowtopia.game.me.m.z); if (Math.abs(z - prev) < 0.02) break; prev = z; await p.waitForTimeout(250); }
  const z1 = await p.evaluate(() => { window.__snowtopia.input.touchMove[1] = 0; return window.__snowtopia.game.me.m.z; });
  // the piece I just placed (bots may have built walls elsewhere earlier in the match)
  const bz = await p.evaluate(() => [...window.__snowtopia.game.ents.values()].filter((r) => r.e.k === 'build' && Math.abs(r.e.x - 3.1) < 1.5 && r.e.z > 80.4 && r.e.z < 90).map((r) => r.e.z).sort((a, b) => a - b)[0]);
  check(z1 - z0 > 0.5 && z1 < bz - 0.6 - 0.3 && z1 > bz - 0.6 - 0.8, `build: you bump into what you built (walked ${(z1 - z0).toFixed(1)} m and stopped ${(bz - 0.6 - z1).toFixed(2)} m from it)`);
  await p.evaluate(() => { const g = window.__snowtopia.game; g.me.m.x = 6.1; g.me.m.z = 83.4; g.rig.pitch = -1.2; window.__snowtopia.input.press('jump'); });
  for (let i = 0; i < 7; i++) { await p.waitForTimeout(70); await p.evaluate(() => window.__snowtopia.input.press('tapThrow')); }
  await p.waitForTimeout(900);
  const py = await p.evaluate(() => window.__snowtopia.game.me.m.y);
  check(py > 1.5, 'build: jump + place puts a block under you (standing at ' + py.toFixed(2) + ' m)');
  await p.tap('#hotbar [data-b="done"]'); await p.waitForTimeout(200);
  check(await p.evaluate(() => !window.__snowtopia.game.me.building), 'build: the Done button leaves build mode');
  // battle: who's winning, sealed gates, the end-of-match screen
  const sb = await p.evaluate(() => { const g = window.__snowtopia.game, r = g.transport.room; r.scores = { peppermint: 0, frost: 0 }; r.scores[g.me.team] = 3; r.broadcast({ t: 'sc', sc: { ...r.scores } }); return true; });
  await p.waitForTimeout(500);
  // (bots keep playing meanwhile, so compare with the room's scores at the moment we read the bar)
  const bar = await p.evaluate(() => { const g = window.__snowtopia.game, sc = g.transport.room.scores, mine = sc[g.me.team], theirs = sc[g.me.team === 'peppermint' ? 'frost' : 'peppermint']; return { lead: document.querySelector('.sb-lead')?.textContent || '', goal: document.querySelector('.sb-goal')?.textContent || '', mine: document.querySelector('.sb-side.mine .sb-num')?.textContent, want: mine - theirs, m: mine }; });
  check(sb && bar.want > 0 && new RegExp('leads by ' + bar.want).test(bar.lead) && /First to 12/.test(bar.goal) && bar.mine === String(bar.m), 'battle: score bar shows your score, the target and who leads (' + bar.lead + ')');
  check(await p.evaluate(() => window.__snowtopia.physics.arenaOn && window.__snowtopia.worldView.barriers.visible), 'battle: arena gates are sealed (collision and visible ice)');
  await p.evaluate(() => window.__snowtopia.game.transport.room.endMatch(window.__snowtopia.game.me.team, 'limit'));
  await p.waitForTimeout(800);
  const end = await p.evaluate(() => ({ t: document.querySelector('.endscr h2')?.textContent, tables: document.querySelectorAll('.endscr .tt').length, rows: document.querySelectorAll('.endscr .tt tr').length }));
  await p.screenshot({ path: path.join(OUT, 'phone-endscreen.png') });
  check(end.t === 'Victory!' && end.tables === 2 && end.rows >= 10, 'battle: end screen shows the result and both teams\' stats');
  await p.tap('#stay'); await p.waitForTimeout(200);
}

try {
  for (const [name, vp, touch] of [['desktop', { width: 1366, height: 768 }, false], ['tablet', { width: 1024, height: 768 }, true], ['phone', { width: 844, height: 390 }, true], ['portrait', { width: 390, height: 844 }, true]]) {
    const p = await page(vp, touch);
    await p.screenshot({ path: path.join(OUT, name + '-title.png') });
    if (name === 'desktop') check(await p.evaluate(() => !!document.querySelector('#b-play') && !!document.querySelector('#b-join') && !document.querySelector('.mode') && !document.querySelector('#b-friends')), 'title: one Play button and a small Join family link (no mode list)');
    // battles start from the castle circles in the game; this player has done Snowball School (so the build button is there)
    await p.evaluate(() => { const a = window.__snowtopia; a.profile.data.tips.school = 1; a.startSolo('teamBattle', 8); });
    await p.waitForFunction(() => window.__snowtopia.game && window.__snowtopia.game.me, null, { timeout: 20000 });
    await p.waitForTimeout(2500);
    if (touch) {
      check(!!(await p.$('.coach')), `${name}: two-thumb gesture guide shown on first play`);
      await p.tap('.coach'); await p.waitForTimeout(200);
      const hud = await p.evaluate(() => ['.minimap', '.quest', '.topbtns', '.hotbar'].filter((q) => { const e = document.querySelector(q); return e && getComputedStyle(e).display !== 'none'; }));
      check(hud.length === 0, `${name}: minimal touch HUD (no minimap, quest list, button rows or hotbar)` + (hud.length ? ' still visible: ' + hud.join(',') : ''));
    }
    const before = await p.evaluate(() => { const m = window.__snowtopia.game.me.m; return [m.x, m.z]; });
    // face the middle of the arena first, so a spawn next to a wall can't block the walk
    await p.evaluate(() => { const g = window.__snowtopia.game, m = g.me.m; g.rig.yaw = Math.atan2(0 - m.x, 95 - m.z); g.lastLookT = 1e9; g.input.touchMove[1] = 1; });
    await gameTime(p, 1.2); // 1.2 s of game time (on a slow software renderer that can take much longer than 1.2 s)
    await p.evaluate(() => { const g = window.__snowtopia.game; g.input.touchMove[1] = 0; g.input.held.add('throw'); });
    await p.waitForTimeout(400);
    await p.evaluate(() => window.__snowtopia.game.input.held.delete('throw'));
    await p.waitForTimeout(200);
    const st = await p.evaluate(() => { const g = window.__snowtopia.game; return { pos: [g.me.m.x, g.me.m.z], players: g.players.size, ammo: g.me.ammo.snowball }; });
    check(Math.hypot(st.pos[0] - before[0], st.pos[1] - before[1]) > 2, `${name}: player moves`);
    check(st.players === 8 && st.ammo < 6, `${name}: bots present and throwing works`);
    await p.screenshot({ path: path.join(OUT, name + '-game.png') });
    if (name === 'phone') await gestures(p, vp);
    await p.context().close();
  }
  // two browsers, one family world: A taps Play (their own family world on the server), B taps Join family
  // and the four pictures of A's family code
  const A = await page({ width: 1100, height: 650 }, false), B = await page({ width: 844, height: 390 }, true);
  const famA = await A.evaluate(() => window.__snowtopia.familyCode());
  await A.click('#b-play');
  await A.waitForFunction(() => window.__snowtopia.game && window.__snowtopia.game.me && window.__snowtopia.game.code, null, { timeout: 15000 });
  const code = await A.evaluate(() => window.__snowtopia.game.code);
  check(code === famA && (await A.evaluate(() => window.__snowtopia.game.transport.kind)) === 'ws', 'family: Play opens your own family world online, under your picture code');
  const sheet = await A.evaluate(() => { const g = window.__snowtopia.game; window.__snowtopia.ui.familySheet(g); const r = [...document.querySelectorAll('.famcode .pic small')].map((e) => e.textContent); return { pics: r, share: !!document.querySelector('#share') }; });
  await A.screenshot({ path: path.join(OUT, 'family-sheet.png') });
  check(sheet.pics.length === 4 && sheet.share, 'family: the Family sheet shows the code as four named pictures, with an invite link (' + sheet.pics.join(', ') + ')');
  await A.evaluate(() => window.__snowtopia.ui.closeModal());
  await B.tap('#b-join'); await B.waitForTimeout(300);
  await B.screenshot({ path: path.join(OUT, 'family-join.png') });
  for (const l of code) await B.tap(`.padpic[data-l="${l}"]`);
  await B.tap('#join');
  await B.waitForFunction(() => window.__snowtopia.game && window.__snowtopia.game.me, null, { timeout: 15000 });
  await sleep(1500);
  const seen = await A.evaluate(() => [...window.__snowtopia.game.players.values()].filter((p) => !p.info.bot && !p.info.imp).length);
  check(seen === 2 && (await B.evaluate(() => window.__snowtopia.game.code)) === code, 'family: B joined A\'s world with the picture keypad');
  await B.evaluate(() => { window.__snowtopia.game.input.touchMove[1] = 1; });
  await sleep(1500);
  await B.evaluate(() => { window.__snowtopia.game.input.touchMove[1] = 0; });
  await sleep(700);
  const [bSelf, bOnA] = await Promise.all([B.evaluate(() => { const m = window.__snowtopia.game.me.m; return [m.x, m.z]; }), A.evaluate(() => { const p = [...window.__snowtopia.game.players.values()].find((q) => !q.isMe && !q.info.bot && !q.info.imp); return [p.x, p.z]; })]);
  check(Math.hypot(bSelf[0] - bOnA[0], bSelf[1] - bOnA[1]) < 1, 'online: movement replicates between browsers');
  await A.screenshot({ path: path.join(OUT, 'online-A.png') }); await B.screenshot({ path: path.join(OUT, 'online-B.png') });
} catch (e) { console.error(e); failed = true; }
check(errors.length === 0, 'no page errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
await browser.close();
srv.kill();
console.log(failed ? 'E2E FAILED' : 'E2E OK - screenshots in tests/e2e/out/');
process.exit(failed ? 1 : 0);
