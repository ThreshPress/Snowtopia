// Browser checks for v0.19, phone landscape, on this device (?solo):
// - the seven new launchers in flight on an open field: each flies with its own look and trick (gumdrops, a
//   skipping puck, a boomerang that comes home and is caught, seven fan puffs, a roller that rolls and grows,
//   a lobbed snow globe, the comet)
// - the reveal: the big card the first time you get a launcher, a small chip after that
// - battle pickups: two mirrored pairs and one on top of the keep; a known launcher picked up shows the chip
// - flicker: the workshop floor (its boards used to flicker as dashed lines) and the far dissolve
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
const PORT = 4400 + Math.floor(Math.random() * 40);
const srv = spawn(process.execPath, ['server/index.js'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT) } });
for (let i = 0; i < 50; i++) { try { if ((await fetch(`http://localhost:${PORT}/healthz`)).ok) break; } catch (e) { /* wait */ } await new Promise((r) => setTimeout(r, 100)); }
const launchOpts = { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] };
if (fs.existsSync('/usr/bin/google-chrome')) launchOpts.executablePath = '/usr/bin/google-chrome';
const b = await pw.chromium.launch(launchOpts);
const errs = [], res = [];
const ok = (n, c, info) => res.push((c ? 'PASS ' : 'FAIL ') + n + (info ? ' ' + info : ''));
const ctx = await b.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
const p = await ctx.newPage();
p.on('pageerror', (e) => errs.push(e.message));
await p.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
await p.goto(`http://localhost:${PORT}/?test&solo`); await p.waitForSelector('#b-play', { timeout: 60000 });
await p.evaluate(() => { const d = window.__snowtopia.profile.data; Object.assign(d.tips, { school: 1, controls: 1, gestures: 1 }); d.wonderDay = 99999; });
await p.evaluate(() => window.__snowtopia.startSolo('freeRoam', 0));
await p.waitForFunction(() => { const g = window.__snowtopia.game; return g && g.me && g.me.m && g.mode.id === 'freeRoam'; }, null, { timeout: 60000 });
await p.waitForTimeout(2000);

// ---------- the new launchers in flight ----------
// throws one (aimed 14 m ahead on open flat snow), steps the game, reports its balls, and looks at it close up
const throwIt = (w, steps) => p.evaluate(([w, steps]) => {
  const A = window.__snowtopia, g = A.game, room = g.transport.room, me = room.players.get(g.me.id);
  A.hold = true;
  if (!window.__open) {
    outer: for (let zz = -100; zz <= 100; zz += 10) for (let xx = -100; xx <= 100; xx += 10) {
      let ok = true; const h0 = room.T.heightAt(xx, zz);
      for (let k = -4; k <= 30 && ok; k += 2) { const h = room.T.heightAt(xx, zz + k); if (Math.abs(h - h0) > 0.4 || room.world.query(xx, zz + k, 3, []).length) ok = false; }
      if (ok) { window.__open = [xx, zz]; break outer; }
    }
  }
  const [x, z] = window.__open, y = room.T.heightAt(x, z);
  me.m.x = x; me.m.z = z; me.m.y = y; me.allowT = 3; g.me.m.x = x; g.me.m.z = z; g.me.m.y = y; g.me.m.vx = g.me.m.vz = 0;
  g.rig.yaw = 0; g.rig.pitch = -0.08; g.lastLookT = 1e9;
  me.weapons.add(w); me.ammo[w] = 9; me.weapon = w; me.reloadT = 0; me.lastThrow = -99;
  g.me.weapons = [...me.weapons]; g.me.weapon = w; g.me.ammo[w] = 9; g.me.reloadT = 0;
  for (const k of g.snowballs.balls.keys()) g.snowballs.balls.delete(k);
  room.balls.length = 0;
  A.stepFrames(6, 1 / 30);
  g.aimPoint = [x, y + 0.3, z + 14];
  g.fire(0);
  let maxH = 0, grown = 0;
  for (let i = 0; i < steps; i++) {
    A.stepFrames(1, 1 / 30);
    for (const q of g.snowballs.balls.values()) if (q.owner === g.me.id) { maxH = Math.max(maxH, q.y - room.T.heightAt(q.x, q.z)); if (q.r0) grown = Math.max(grown, q.r / q.r0); }
  }
  const balls = [...g.snowballs.balls.values()].filter((q) => q.owner === g.me.id && (q.w === w || (w === 'globe' && q.w === 'globebit')));
  const tb = balls[0];
  if (tb) {
    const R = A.renderer, orig = R.__o || (R.__o = R.render.bind(R)), d = w === 'fan' ? 3.2 : w === 'roller' ? 3 : 1.6;
    R.render = (s2, c, e) => { c.pos[0] = tb.x + d * 0.9; c.pos[1] = tb.y + d * 0.35; c.pos[2] = tb.z - d * 0.5; c.target[0] = tb.x; c.target[1] = tb.y; c.target[2] = tb.z; orig(s2, c, e); };
    A.stepFrames(1, 0.001);
  }
  return { n: balls.length, styles: [...new Set(balls.map((q) => q.style))], h: tb ? +(tb.y - room.T.heightAt(tb.x, tb.z)).toFixed(2) : null, dz: tb ? +(tb.z - z).toFixed(1) : null, rolling: balls.some((q) => q.rolling), maxH: +maxH.toFixed(2), grown: +grown.toFixed(2), ammo: me.ammo[w] };
}, [w, steps]);
const shot = async (w) => { await p.screenshot({ path: path.join(OUT, `launcher-${w}.png`) }); await p.evaluate(() => { const R = window.__snowtopia.renderer; if (R.__o) R.render = R.__o; }); };

let r = await throwIt('goo', 8); await shot('goo');
ok('Gumdrop Goo Blaster: a gumdrop flies', r.n === 1 && r.styles[0] === 'gumdrop', JSON.stringify(r));
r = await throwIt('puck', 22); await shot('puck');
ok('Ice Puck Skipper: skips on, low over the snow', r.n === 1 && r.styles[0] === 'puck' && r.h < 0.6 && r.dz > 15, JSON.stringify(r));
r = await throwIt('boomerang', 20); await shot('boomerang');
ok('Snowflake Boomerang: a spinning snowflake out at the turn, gliding above the snow', r.n === 1 && r.styles[0] === 'flake' && r.dz > 10 && r.h > 0.7, JSON.stringify(r));
// (one throw left in it while it's out; catching it makes two)
r = await p.evaluate(() => { const A = window.__snowtopia, g = A.game, room = g.transport.room, me = room.players.get(g.me.id); me.ammo.boomerang = 1; A.stepFrames(60, 1 / 30); return { ammo: me.ammo.boomerang, flying: [...g.snowballs.balls.values()].some((q) => q.w === 'boomerang') }; });
ok('...and it comes home and is caught: the throw comes back', r.ammo === 2 && !r.flying, JSON.stringify(r));
r = await throwIt('fan', 5); await shot('fan');
ok('Flurry Fan: seven puffs of powder (no snowball mesh)', r.n === 7 && r.styles.length === 1 && r.styles[0] === 'puff', JSON.stringify(r));
r = await throwIt('roller', 40); await shot('roller');
ok('Avalanche Roller: lands and rolls on, growing', r.n === 1 && r.rolling && r.grown > 1.4 && r.dz > 16, JSON.stringify(r));
r = await throwIt('globe', 16); await shot('globe');
ok('Snow Globe Lobber: a snow globe lobbed high', r.n === 1 && r.styles[0] === 'globe' && r.maxH > 4, JSON.stringify(r));
r = await p.evaluate(() => { const A = window.__snowtopia, g = A.game; A.stepFrames(45, 1 / 30); return [...g.snowballs.recent.values(), ...g.snowballs.balls.values()].filter((q) => q.w === 'globebit').length; });
ok('...that shatters into six little snowballs', r === 6, String(r));
r = await throwIt('comet', 6); await shot('comet');
ok('Aurora Comet: a comet flies', r.n === 1 && r.styles[0] === 'comet', JSON.stringify(r));

// ---------- the reveal ----------
const rv = await p.evaluate(() => {
  const A = window.__snowtopia, g = A.game, d = A.profile.data;
  document.querySelectorAll('.loot,.lootchip').forEach((l) => l.remove());
  d.seenL = ['snowball', 'slingshot'];
  g.on_loot({ items: [{ launcher: 'slingshot' }], temp: true });
  const known = { chip: !!document.querySelector('.lootchip'), card: !!document.querySelector('.loot'), taps: document.querySelector('.lootchip') && getComputedStyle(document.querySelector('.lootchip')).pointerEvents };
  return known;
});
await p.waitForTimeout(450); await p.screenshot({ path: path.join(OUT, 'launcher-chip.png') });
ok('a launcher you know: a small chip that never takes taps, no big card', rv.chip && !rv.card && rv.taps === 'none', JSON.stringify(rv));
const rv2 = await p.evaluate(() => {
  const A = window.__snowtopia, g = A.game;
  document.querySelectorAll('.lootchip').forEach((l) => l.remove());
  g.on_loot({ items: [{ launcher: 'comet' }], temp: true });
  const first = !!document.querySelector('.loot');
  document.querySelectorAll('.loot').forEach((l) => l.remove());
  g.on_loot({ items: [{ launcher: 'comet' }], temp: true });
  return { first, again: !!document.querySelector('.loot'), chip: !!document.querySelector('.lootchip') };
});
ok('a launcher you have never had: the big card, once; the next time a chip', rv2.first && !rv2.again && rv2.chip, JSON.stringify(rv2));
const ad = await p.evaluate(() => {
  const g = window.__snowtopia.game;
  document.querySelectorAll('.loot,.lootchip').forEach((l) => l.remove());
  g.on_reward({ launcher: 'slingshot', star: 2, loot: true, why: 'Opened a present' });
  return { chip: document.querySelector('.lootchip')?.textContent || '', card: !!document.querySelector('.loot') };
});
ok('Adventure: a launcher you own powering up shows the chip with its stars', /Powered up ★★/.test(ad.chip) && !ad.card, JSON.stringify(ad));

// ---------- flicker: the workshop floor, and the far dissolve ----------
const fl = await p.evaluate(() => {
  const A = window.__snowtopia, g = A.game, R = A.renderer, T = g.world.T;
  document.querySelectorAll('.loot,.lootchip,#hud,.hud,#toasts').forEach((l) => (l.style.display = 'none'));
  A.governor.setLevel(0); A.governor.update = () => false; // (the picture this Graphics setting asks for, not what a slow test machine settles on)
  const ws = g.L.props.find((q) => q.type === 'workshop');
  const orig = R.__o || R.render.bind(R); let cam = null, buf = null;
  R.render = (s, c, e) => { c.pos[0] = cam[0]; c.pos[1] = cam[1]; c.pos[2] = cam[2]; c.target[0] = cam[3]; c.target[1] = cam[4]; c.target[2] = cam[5]; orig(s, c, e); const gl = R.gl, w = gl.drawingBufferWidth, h = gl.drawingBufferHeight; buf = { w, h, d: new Uint8Array(w * h * 4) }; gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, buf.d); };
  const eu = g.effects.update; g.effects.update = () => {}; g.effects.snow.visible = false;
  const rnd = Math.random; let seed = 1; Math.random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const frame = (c) => { cam = c; seed = 3; A.stepFrames(1, 0.000001); return buf; };
  // pixels that hold still when the view is still but flip when the camera moves 2 mm, away from edges
  const flips = (a, c, a2) => {
    let n = 0; const w = a.w, A1 = a.d, B1 = c.d, A2 = a2.d;
    const df = (P, i, Q, j) => Math.max(Math.abs(P[i] - Q[j]), Math.abs(P[i + 1] - Q[j + 1]), Math.abs(P[i + 2] - Q[j + 2]));
    for (let y = 2; y < a.h - 2; y++) for (let x = 2; x < w - 2; x++) {
      const i = (y * w + x) * 4;
      if (df(A1, i, B1, i) < 28 || df(A1, i, A2, i) > 10) continue;
      let e = 0; for (const o of [4, -4, w * 4, -w * 4, 8, -8, w * 8, -w * 8]) e = Math.max(e, df(A1, i, A1, i + o), df(B1, i, B1, i + o));
      if (e <= 60) n++;
    }
    return n; };
  // inside the workshop, looking across its floor from the door
  const fy = T.heightAt(ws.x, ws.z), base = [ws.x, fy + 2.2, ws.z + 3.2, ws.x, fy + 0.6, ws.z - 3];
  const m = g.me.m; m.x = ws.x; m.z = ws.z; m.y = fy; g.env.shadowCenter = [ws.x, fy, ws.z];
  frame(base); frame(base);
  const a = frame(base).d.slice(), a2 = frame(base).d.slice(), c = frame([base[0] + 0.002, base[1], base[2], base[3] + 0.002, base[4], base[5]]);
  const floor = flips({ w: buf.w, h: buf.h, d: a }, c, { w: buf.w, h: buf.h, d: a2 });
  // the far dissolve: stand exactly at one group of props' draw distance, looking at it, and compare the view
  // with the group drawn and with it culled (cullBias). With the dissolve the group is already see-through
  // there, so culling it changes next to nothing; without (the old way) it pops.
  const groups = [], leaves = []; const walk = (n) => { if (n.geo || n.points) leaves.push([n, n.visible]); if (n.geo && !n.instanced && n.maxDist > 90 && n.maxDist < 200 && n.cull && n.geo.bounds) groups.push(n); for (const c2 of n.children || []) walk(c2); };
  walk(A.scene);
  // (only the group being tested is drawn, over the sky, so nothing else that moves gets counted)
  const only = (n) => { for (const [q] of leaves) q.visible = q === n; };
  const pop = {};
  for (const mode of ['dissolve', 'old']) {
    R.noDistFade = mode === 'old'; let tot = 0, tried = 0;
    for (const n of groups.slice(0, 40)) {
      const bb = n.geo.bounds, wm = n.world, cx = wm[0] * bb.c[0] + wm[4] * bb.c[1] + wm[8] * bb.c[2] + wm[12], cz = wm[2] * bb.c[0] + wm[6] * bb.c[1] + wm[10] * bb.c[2] + wm[14], cy = wm[1] * bb.c[0] + wm[5] * bb.c[1] + wm[9] * bb.c[2] + wm[13];
      const d = bb.r + n.maxDist - 1.5, a2 = Math.atan2(cx, cz);
      const x = cx - Math.sin(a2) * d, z = cz - Math.cos(a2) * d;
      if (Math.abs(x) > 140 || Math.abs(z) > 140) continue;
      const gy = T.heightAt(x, z), cc = [x, gy + 6, z, cx, cy, cz];
      m.x = x; m.z = z; m.y = gy; g.env.shadowCenter = [x, gy, z];
      only(n);
      R.cullBias = 0; frame(cc); frame(cc);
      const p0 = frame(cc).d.slice(); R.cullBias = 3; const p1 = frame(cc).d; R.cullBias = 0;
      for (let k = 0; k < p0.length; k += 4) if (Math.max(Math.abs(p0[k] - p1[k]), Math.abs(p0[k + 1] - p1[k + 1]), Math.abs(p0[k + 2] - p1[k + 2])) > 10) tot++;
      if (++tried >= 6) break;
    }
    pop[mode] = tot;
  }
  R.noDistFade = false;
  for (const [q, v] of leaves) q.visible = v;
  const pops = pop.dissolve, popsOld = pop.old;
  g.effects.update = eu; Math.random = rnd; R.render = orig;
  return { floor, pops, popsOld, w: buf.w, h: buf.h };
});
ok('workshop floor: no boards flickering as the camera moves', fl.floor < 300, JSON.stringify(fl));
ok('far groups of props dissolve instead of popping out (culling one at its draw distance changes next to nothing)', fl.popsOld > 300 && fl.pops < fl.popsOld * 0.15, JSON.stringify(fl));

ok('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
console.log(res.join('\n'));
console.log(res.some((x) => x.startsWith('FAIL')) ? 'LAUNCHER CHECKS FAILED' : 'LAUNCHERS OK');
await b.close(); srv.kill();
process.exit(res.some((x) => x.startsWith('FAIL')) ? 1 : 0);
