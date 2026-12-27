// Browser checks for exploring (v0.11): secrets glow from afar and sparkle more up close, the belfry (build up,
// ring the bell, a secret spot found), springboards with timed bounces (real jump input), the geyser, the wonder
// of the day, the night trail and the starlit ice bridge (solid for the local player too), and a cooperative room
// event from start to finale (event card, snowballs counted, party gifts, map marker).
// The game clock is held and stepped frame by frame. Phone landscape with touch, plus a portrait check.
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
const PORT = 4300 + Math.floor(Math.random() * 50);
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
await p.evaluate(() => { const a = window.__snowtopia; a.profile.data.tips.gestures = 1; a.profile.data.wonderDay = 0; });
const res = [];
const ok = (n, c, info) => res.push((c ? 'PASS ' : 'FAIL ') + n + (info ? ' ' + info : ''));
const ev = (f, a) => p.evaluate(f, a);
const step = (n, dt = 1 / 30) => ev(([n, dt]) => window.__snowtopia.stepFrames(n, dt), [n, dt]);
await p.tap('#b-play');
await p.waitForFunction(() => window.__snowtopia.game && window.__snowtopia.game.me && window.__snowtopia.game.me.m, null, { timeout: 40000 });
await ev(() => {
  const a = window.__snowtopia, g = a.game, r = g.transport.room, rp = r.players.get(g.me.id);
  a.hold = true; window.__rp = rp;
  for (const q of r.players.values()) if (q.imp || q.bot) { q.m.x = 140; q.m.z = 140; }
  window.__put = (x, y, z, o = {}) => { const m = g.me.m; m.x = rp.m.x = x; m.y = rp.m.y = y; m.z = rp.m.z = z; m.vx = m.vz = m.vy = 0; Object.assign(m, o); };
  window.__go = (x, z, yaw, y) => { window.__put(x, y ?? r.world.groundAt(x, z, 80).y, z); g.rig.yaw = g.me.yaw = yaw; g.rig.pitch = -0.1; g.lastLookT = -9; };
  window.__time = (phase) => { const off = phase * 720 - r.time; r.dayOffset = off; g.dayOffset = off; };
});
await step(20);

// ---- the wonder of the day: in the welcome, announced once, shown in the quest panel
const won = await ev(() => { const g = window.__snowtopia.game; return { w: g.explore.wonder, server: g.transport.room.explore.wonder, line: document.querySelector('#quest') && document.querySelector('#quest').textContent }; });
ok('wonder of the day sent with the welcome and shown in the quest panel', won.w && won.w === won.server && /TODAY/.test(won.line || ''), JSON.stringify(won));

// ---- beacons: a golden snowflake glows from 50 m; up close it sparkles and a music box plays
await ev(() => window.__time(0.45));
const flake = await ev(() => { const g = window.__snowtopia.game, c = g.L.collectibles.find((q) => q.kind === 'snowflake' && g.world_view.collectibles.get(q.id).vis); return { id: c.id, x: c.x, y: c.y, z: c.z }; });
const beacon = async (d) => {
  await ev(([f, d]) => window.__go(f.x - d, f.z, Math.PI / 2), [flake, d]);
  await ev(() => { const a = window.__snowtopia.audio; window.__tw = 0; if (!a.__p) { a.__p = a.play.bind(a); a.play = (n, o) => { if (n === 'twinkle') window.__tw++; return a.__p(n, o); }; } });
  await step(40);
  return ev((id) => { const x = window.__snowtopia.game.explore; return { glow: x.glow.count, drawn: x.targets.some((t) => t.id === id), ring: x.ringed.includes(id), nearest: x.nearest && x.nearest.id === id, tw: window.__tw }; }, flake.id);
};
const far = await beacon(50), near = await beacon(8);
ok('a golden snowflake glows from 50 m away (no sparkle ring or music for it yet)', far.drawn && far.glow > 8 && !far.ring && !far.nearest, JSON.stringify(far));
ok('up close: its sparkle ring and a faint music box', near.ring && near.nearest && near.tw > 0, JSON.stringify(near));

// ---- the belfry: out of reach by jumping, build up two blocks, ring the bell, a secret spot found
// (approached square-on from the village side, the way its door faces)
const bf = await ev(() => { const q = window.__snowtopia.game.L.props.find((p) => p.id === 'belfry'), l = Math.hypot(q.x, q.z); return { x: q.x, y: q.y, z: q.z, h: q.h, w: q.w, ux: -q.x / l, uz: -q.z / l }; });
await ev((bf) => window.__go(bf.x + bf.ux * (bf.w / 2 + 1.2), bf.z + bf.uz * (bf.w / 2 + 1.2), Math.atan2(-bf.ux, -bf.uz)), bf);
await step(5);
const jumpTry = await ev(async (bf) => {
  const g = window.__snowtopia.game; let best = 0;
  g.input.keys.add('KeyW');
  for (let i = 0; i < 50; i++) { if (i === 2 || i === 14) g.input.press('jump'); window.__snowtopia.stepFrames(1, 1 / 30); best = Math.max(best, g.me.m.y); }
  g.input.keys.delete('KeyW');
  return { best, top: bf.y + bf.h };
}, bf);
ok('the belfry top is out of jumping reach', jumpTry.best < jumpTry.top - 0.5, JSON.stringify(jumpTry));
await ev((bf) => { const r = window.__snowtopia.game.transport.room, rp = window.__rp, x = bf.x + bf.ux * (bf.w / 2 + 0.62), z = bf.z + bf.uz * (bf.w / 2 + 0.62), gy = r.T.heightAt(x, z), rot = Math.atan2(bf.ux, bf.uz); window.__put(x + bf.ux * 3, gy, z + bf.uz * 3); r.placePiece(rp, 'block', x, gy, z, rot, 0, false, true); r.placePiece(rp, 'block', x, gy + 1.2, z, rot, 0, false, false); }, bf);
await step(5);
const climb = await ev(async (bf) => {
  const g = window.__snowtopia.game, x = bf.x + bf.ux * (bf.w / 2 + 0.62), z = bf.z + bf.uz * (bf.w / 2 + 0.62);
  window.__go(x, z, Math.atan2(-bf.ux, -bf.uz), g.world.groundAt(x, z, 30).y);
  window.__snowtopia.stepFrames(3, 1 / 30);
  g.input.keys.add('KeyW');
  for (let i = 0; i < 40; i++) { if (i === 2 || i === 13) g.input.press('jump'); if (Math.hypot(g.me.m.x - bf.x, g.me.m.z - bf.z) < 1) g.input.keys.delete('KeyW'); /* (let go over the top, or you run off the far side) */ window.__snowtopia.stepFrames(1, 1 / 30); if (i > 16 && g.me.m.grounded && g.me.m.y > bf.y + bf.h - 0.3) break; }
  g.input.keys.delete('KeyW');
  for (let i = 0; i < 8; i++) window.__snowtopia.stepFrames(1, 1 / 30);
  return { y: g.me.m.y, top: bf.y + bf.h, prompt: g.prompt && g.prompt.label, card: !!document.querySelector('.discovery'), stash: g.world_view.chests.get('h_belfry').open };
}, bf);
ok('two snow blocks and a double jump get you up', Math.abs(climb.y - climb.top) < 0.4, JSON.stringify(climb));
ok('reaching the hideout pops its stash open with a "Secret spot found!" card', climb.stash && climb.card, JSON.stringify(climb));
ok('"Ring the bell!" offered up top', climb.prompt === 'Ring the bell!', climb.prompt);
await ev(() => window.__snowtopia.game.prompt && window.__snowtopia.game.prompt.act());
await step(6);
const bell = await ev(() => Math.abs(window.__snowtopia.game.explore.bell.a));
ok('the bell swings when rung', bell > 0.05, bell.toFixed(3));
await p.screenshot({ path: path.join(OUT, 'explore-belfry.png') });

// ---- springboard: real jump presses just before landing climb higher each bounce
const S = await ev(() => { const q = window.__snowtopia.game.L.props.find((p) => p.id === 'springPlaza'); return { x: q.x, y: q.y, z: q.z }; });
await ev((S) => window.__put(S.x, S.y + 2, S.z, { grounded: false, jumps: 2 }), S);
const bounces = await ev(async (S) => {
  const g = window.__snowtopia.game, top = S.y + 0.35, out = []; let cur = null;
  for (let i = 0; i < 170 && out.length < 4; i++) {
    const m = g.me.m;
    if (m.vy < 0 && m.y - top < 0.5 && m.y - top > 0.02) g.input.press('jump');
    window.__snowtopia.stepFrames(1, 1 / 30);
    if (m.vy > 0) { cur = Math.max(cur ?? 0, m.y - top); } else if (cur !== null) { out.push(+cur.toFixed(1)); cur = null; }
  }
  return out;
}, S);
ok('springboard: timed bounces go higher and higher', bounces.length >= 3 && bounces[1] > bounces[0] + 1 && bounces[2] > bounces[1] + 1, JSON.stringify(bounces));

// ---- the geyser: rumbles, erupts (plume shown), between eruptions just a hop
const gz = await ev(() => { const g = window.__snowtopia.game, q = g.L.props.find((p) => p.id === 'perchGeyser'); return { x: q.x, y: q.y, z: q.z }; });
await ev((gz) => window.__go(gz.x + 5, gz.z + 5, Math.atan2(-5, -5)), gz);
let sawPlume = false, sawRest = false;
for (let i = 0; i < 30 && !(sawPlume && sawRest); i++) { await step(15); const v = await ev(() => window.__snowtopia.game.explore.geysers[0].h); if (v > 0.7) sawPlume = true; else if (v < 0.3) sawRest = true; } // (five seconds a go; on Bouncy Day it hardly gets its breath back)
ok('the geyser erupts every few seconds (plume) and rests in between', sawPlume && sawRest);

// ---- night: a trail of wisps to a moonlight gift; the ice bridge freezes and is solid for you too
await ev(() => window.__time(0.84));
await step(30);
const night = await ev(() => { const g = window.__snowtopia.game, ex = g.explore, cols = g.L.iceBridge.cols; return { trail: ex.trail, wisps: ex.wisps.length, moon: [...g.ents.values()].some((r) => r.e.k === 'gift' && r.e.tr === 'moon'), bridgeClient: g.world.dynamic.has(cols[0].id), bridgeServer: g.transport.room.world.dynamic.has(cols[0].id), shown: ex.bridge.n.visible, markers: ex.markers().length }; });
ok('night: a trail of wisps leads to a moonlight gift (on the map too)', night.trail >= 0 && night.wisps > 10 && night.moon && night.markers > 0, JSON.stringify(night));
ok('night: the starlit ice bridge is up for the server and for your own movement', night.bridgeClient && night.bridgeServer && night.shown, JSON.stringify(night));
await ev(() => window.__time(0.45));
await step(10);
const day = await ev(() => { const g = window.__snowtopia.game; return { up: g.world.dynamic.has(g.L.iceBridge.cols[0].id), wonder: g.explore.wonder }; });
ok('by day the bridge is gone again (unless it is Ice Bridge Day)', day.up === (day.wonder === 'bridge'), JSON.stringify(day));

// ---- a room event: Snowball Star, start to finale
await ev(() => { const g = window.__snowtopia.game, r = g.transport.room, me = [...r.players.values()].find((q) => !q.bot); me.quests.welcome = { step: 2, n: 0, done: true, got: [] }; r.syncQuests(me); window.__snowtopia.stepFrames(4, 1 / 30); if (r.explore.ev) r.explore.finishEvent(false); r.explore.startEvent('star'); }); // (somebody who's done their first quest: before that the world keeps quiet)
await step(5);
const st = await ev(() => { const g = window.__snowtopia.game, e = g.explore.ev, c = document.querySelector('#evcard'); return { id: e && e.id, card: c && !c.classList.contains('hidden') && c.textContent, star: g.explore.star.n.visible, x: e.x, y: e.y, z: e.z, marker: g.explore.markers().some((m) => /Star/.test(m.label)) }; });
ok('event starts: card, star and map marker', st.id === 'star' && /Snowball Star/.test(st.card || '') && st.star && st.marker, JSON.stringify({ ...st, card: (st.card || '').slice(0, 40) }));
await ev((e) => window.__go(e.x + 8, e.z + 8, Math.atan2(-8, -8)), st);
for (let k = 0; k < 3; k++) {
  await ev((e) => { const g = window.__snowtopia.game, me = g.me, rp = window.__rp; me.lastThrow = -9; rp.lastThrow = -99; g.transport.room.time += 1; me.ammo.snowball = 9; rp.ammo.snowball = 9; g.aimPoint = [e.x, e.y, e.z]; g.fire(1); }, st);
  await step(14);
}
const prog = await ev(() => { const g = window.__snowtopia.game; return { p: g.explore.ev.p, card: document.querySelector('#evcard .evt').textContent }; });
ok('snowballs that hit the star count (packed ones double)', prog.p >= 4 && prog.card.startsWith(prog.p + '/'), JSON.stringify(prog));
await ev(() => { const ui = window.__snowtopia.ui, o = ui.banner.bind(ui); window.__ban = []; ui.banner = (t, q) => { o(t, q); window.__ban.push([...document.querySelectorAll('.banner h2')].map((e) => e.textContent).join(' + ')); }; const ex = window.__snowtopia.game.transport.room.explore; ex.ev.prog = ex.ev.goal; }); // (what's up each time one appears)
await step(4);
const fin = await ev(() => ({ banner: window.__ban.join(' | '), card: document.querySelector('#evcard').classList.contains('hidden') }));
await step(60);
const party = await ev(() => [...window.__snowtopia.game.ents.values()].filter((r) => r.e.k === 'gift' && r.e.tr === 'party').length);
ok('finale: "We did it!" for the room, card gone, party gifts rain down', /We did it/.test(fin.banner || '') && fin.card && party >= 3, JSON.stringify({ ...fin, party }));
await p.screenshot({ path: path.join(OUT, 'explore-star.png') });

// ---- portrait: the event card fits
await ev(() => { const r = window.__snowtopia.game.transport.room; r.explore.startEvent('parade'); });
await p.setViewportSize({ width: 390, height: 844 });
await step(8);
const fit = await ev(() => { const c = document.querySelector('#evcard').getBoundingClientRect(); return { l: c.left, r: c.right, w: innerWidth, h: c.height }; });
ok('portrait: the event card fits on screen', fit.l >= 0 && fit.r <= fit.w && fit.h < 120, JSON.stringify(fit));
await p.screenshot({ path: path.join(OUT, 'explore-portrait.png') });

ok('no page errors', errs.length === 0, errs.join(' | '));
for (const l of res) console.log(l);
await b.close(); srv.kill();
const failed = res.filter((l) => l.startsWith('FAIL')).length;
console.log(failed ? 'EXPLORE CHECKS FAILED' : 'EXPLORE OK');
process.exit(failed ? 1 : 0);
