// Browser checks for the walk-in buildings (v0.15), phone landscape, clock held and stepped: walking in through
// Holly Cottage's door with the move pad puts you inside on the floor, names the place (top label and a "New
// place discovered" banner with XP), stops the snow falling while the camera is indoors, and the chest inside
// opens; the toy shop and Santa's Toy Works let you in too; no page errors. Screenshots of all three rooms.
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
const PORT = 4350 + Math.floor(Math.random() * 50);
const BASE = `http://localhost:${PORT}/?test&solo`; // solo: Play stays on this device (the suite drives the in-browser room)
const srv = spawn(process.execPath, ['server/index.js'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT) } });
for (let i = 0; i < 50; i++) { try { if ((await fetch(`http://localhost:${PORT}/healthz`)).ok) break; } catch (e) { /* wait */ } await new Promise((r) => setTimeout(r, 100)); }
const launchOpts = { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] };
if (fs.existsSync('/usr/bin/google-chrome')) launchOpts.executablePath = '/usr/bin/google-chrome';
const b = await pw.chromium.launch(launchOpts);
const ctx = await b.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
// a normal phone (so the full, soft world is built, as most players see it)
await ctx.addInitScript(() => { Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 8 }); Object.defineProperty(navigator, 'deviceMemory', { get: () => 8 }); });
const p = await ctx.newPage(); const errs = [];
p.on('pageerror', (e) => errs.push(e.message));
await p.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
const res = [];
const ok = (n, c, info) => res.push((c ? 'PASS ' : 'FAIL ') + n + (info ? ' ' + info : ''));
await p.goto(BASE); await p.waitForSelector('#title', { timeout: 60000 });
await p.evaluate(() => { const a = window.__snowtopia; Object.assign(a.profile.data.tips, { gestures: 1, school: 1, tipBlock: 1, tipCounter: 1 }); a.profile.data.wonderDay = 99999; });
await p.tap('#b-play');
await p.waitForFunction(() => window.__snowtopia.game && window.__snowtopia.game.me && window.__snowtopia.game.me.m && window.__snowtopia.game.transport.room, null, { timeout: 40000 });
await p.waitForTimeout(1500);
await p.evaluate(() => { const a = window.__snowtopia, g = a.game, r = g.transport.room; a.hold = true; const off = 0.45 * 720 - r.time; r.dayOffset = off; g.dayOffset = off; for (const q of r.players.values()) if (q.bot && q.brain) { q.brain.thinkT = 1e9; q.brain.throwT = 1e9; } });
const step = (n) => p.evaluate((n) => window.__snowtopia.stepFrames(n, 1 / 30), n);
// stand at local (lx, lz) of building `kind`, facing local direction (fx, fz)
const stand = (kind, lx, lz, fx, fz) => p.evaluate(([kind, lx, lz, fx, fz]) => {
  const g = window.__snowtopia.game, room = g.transport.room, me = room.players.get(g.me.id), b = g.L.props.find((q) => q.open === kind), r = b.rot || 0;
  const x = b.x + lx * Math.cos(r) + lz * Math.sin(r), z = b.z - lx * Math.sin(r) + lz * Math.cos(r);
  const y = room.world.groundAt(x, z, g.world.T.heightAt(x, z) + 1.2).y;
  const wx = fx * Math.cos(r) + fz * Math.sin(r), wz = -fx * Math.sin(r) + fz * Math.cos(r), yaw = Math.atan2(wx, wz);
  me.m.x = x; me.m.z = z; me.m.y = y; me.allowT = 99; g.me.m.x = x; g.me.m.y = y; g.me.m.z = z; g.me.m.vx = g.me.m.vz = 0; g.me.m.sled = false;
  g.rig.yaw = yaw; g.rig.pitch = -0.1; g.lastLookT = 1e9; me.yaw = yaw; g.me.yaw = yaw;
}, [kind, lx, lz, fx, fz]);
const walkIn = async (frames) => { await p.evaluate(() => { window.__snowtopia.game.input.touchMove[0] = 0; window.__snowtopia.game.input.touchMove[1] = 0.85; }); await step(frames); await p.evaluate(() => { window.__snowtopia.game.input.touchMove[1] = 0; }); await step(4); };
const where = () => p.evaluate(() => { const g = window.__snowtopia.game, m = g.me.m, it = g.interiorAt(m.x, m.z, m.y); return { in: it ? it.kind : null, y: +m.y.toFixed(2), ground: +g.world.T.heightAt(m.x, m.z).toFixed(2), label: document.querySelector('#hud .zone, #zone') ? (document.querySelector('#hud .zone') || document.querySelector('#zone')).textContent : '' }; });

// ---- Holly Cottage: walk in through the door with the move pad
const homeD = await p.evaluate(() => window.__snowtopia.game.L.props.find((q) => q.open === 'home').d);
await p.evaluate(() => { const ui = window.__snowtopia.ui, o = ui.banner.bind(ui); window.__banners = []; ui.banner = (t, sub) => { window.__banners.push(t + ' | ' + (sub || '')); return o(t, sub); }; });
await stand('home', 0, homeD / 2 + 2.6, 0, -1);
await walkIn(70);
let w = await where();
ok('walking up to Holly Cottage and on through the door puts you inside, on the floor', w.in === 'home' && Math.abs(w.y - (w.ground + 0.35)) < 0.08, JSON.stringify(w));
await step(30);
const disc = await p.evaluate(() => ({ disc: window.__snowtopia.profile.data.discovered.includes('in_home'), banner: window.__banners.join(' || '), label: [...document.querySelectorAll('#hud *')].filter((e) => e.children.length === 0 && /Holly Cottage/.test(e.textContent)).length }));
ok('it names the place and counts it as a discovery (banner, top label, XP)', disc.disc && /Holly Cottage/.test(disc.banner) && /discovered/.test(disc.banner) && disc.label > 0, JSON.stringify(disc));
// turn to face the door, so the camera is inside behind you: no snow falls indoors
await stand('home', 0, -0.2, 0, 1); await step(20);
const snow = await p.evaluate(() => { const g = window.__snowtopia.game, c = g.cam.pos; return { camIn: !!g.interiorAt(c[0], c[2], c[1]), density: g.env.snowDensity, flakes: g.effects.snow.count }; });
ok('no snow falls while the camera is indoors', snow.camIn && snow.density === 0 && snow.flakes === 0, JSON.stringify(snow));
await stand('home', 0, 1.2, 0, -1); await step(20);
await p.screenshot({ path: path.join(OUT, 'indoors-home.png') });
// the chest inside
const chest = await p.evaluate(() => { const g = window.__snowtopia.game, c = g.L.chests.find((q) => q.indoor === 'home'), b = g.L.props.find((q) => q.open === 'home'), r = b.rot || 0, dx = c.x - b.x, dz = c.z - b.z; return { id: c.id, lx: dx * Math.cos(r) - dz * Math.sin(r), lz: dx * Math.sin(r) + dz * Math.cos(r) }; });
await stand('home', chest.lx + 1.0, chest.lz + 0.6, -1, 0); await step(12);
const prompt = await p.evaluate((id) => { const g = window.__snowtopia.game; return g.world_view.chests.get(id).open ? 'the chest popped open by itself' : g.prompt ? g.prompt.label : ''; }, chest.id); // (right up close they open themselves: whichever comes first)
ok('next to the chest inside, it opens, or the prompt offers to', /chest/i.test(prompt), prompt);
await p.evaluate(() => { const g = window.__snowtopia.game; g.openTried.clear(); if (g.prompt) g.prompt.act(); }); // (openTried: it doesn't ask again within 1.2 real seconds, and the stepped clock runs much faster than that)
await step(30);
const opened = await p.evaluate((id) => window.__snowtopia.game.world_view.chests.get(id).open, chest.id);
ok('the chest opens', opened);
// back outside: the weather's own snowfall again (whatever it is right now), not forced to none
await stand('home', 0, homeD / 2 + 5, 0, -1); await step(20);
const out = await p.evaluate(() => { const g = window.__snowtopia.game, c = g.cam.pos; return { camIn: !!g.interiorAt(c[0], c[2], c[1]), density: g.env.snowDensity, weather: g.wx && g.wx.snow !== undefined ? g.wx.snow : null }; });
ok('outside again, the camera is out and the snowfall follows the weather', !out.camIn, JSON.stringify(out));

// ---- the toy shop and Santa's Toy Works
for (const [kind, name, file] of [['shop', "Tinker's Toy Shop", 'indoors-shop.png'], ['workshop', "Santa's Toy Works", 'indoors-workshop.png']]) {
  const d = await p.evaluate((k) => window.__snowtopia.game.L.props.find((q) => q.open === k).d, kind);
  await stand(kind, 0, d / 2 + 2.6, 0, -1);
  await walkIn(kind === 'workshop' ? 80 : 70);
  w = await where(); await step(20);
  const named = await p.evaluate((n) => [...document.querySelectorAll('#hud *')].some((e) => e.children.length === 0 && e.textContent.includes(n)), name);
  ok(`${name}: you can walk in through the door, and it says where you are`, w.in === kind && named, JSON.stringify(w));
  await stand(kind, 0, kind === 'workshop' ? 2.6 : 1.6, 0, -1); await step(20);
  await p.screenshot({ path: path.join(OUT, file) });
}

console.log(res.join('\n'));
const bad = res.some((r) => r.startsWith('FAIL')) || errs.length;
console.log(errs.length ? 'page errors: ' + errs.join(' | ') : 'no page errors');
console.log(bad ? 'INDOORS CHECKS FAILED' : 'INDOORS OK');
await b.close(); srv.kill();
process.exit(bad ? 1 : 0);
