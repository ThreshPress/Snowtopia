// Browser checks for chapter 5 (v0.34), the end of the story, phone landscape, clock held and stepped:
//  - Santa's last quest, the sleigh by the road, the flight (its three shots, and that it always gives the controls back)
//  - the palace steps, the Hall of Mirrors turned with real snowballs, the waltz and the music box, the golden frame
//  - the finale with the lock-on the way a phone plays it: hands, friends through the roof, the heart, down it comes
//  - the letter, everybody's lines, the sleigh home, Jack at the table, The End, and Jack on the character screen
// The letter and the last card on a phone held upright too. No page errors. Screenshots in tests/e2e/out/palace-*.png.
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
const ok = (n, c, info) => console.log(res[res.push((c ? 'PASS ' : 'FAIL ') + n + (info && !c ? ' ' + info : '')) - 1]);
const shot = async (n) => { await p.evaluate(() => { const a = window.__snowtopia; if (a.hold) a.stepFrames(1, 1 / 60); }); return p.screenshot({ path: path.join(OUT, 'palace-' + n + '.png') }); };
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
  window.__H = g.L.delves.palace.D;
  window.__L = (lx, ly, lz, yaw) => { const O = window.__H.origin; window.__put(O[0] + lx, O[1] + ly + 0.03, O[2] + lz, yaw); };
  // (long runs of frames in chunks, letting the software GPU catch up between them, so a screenshot never waits on
  // hundreds of queued frames)
  window.__run = (n) => { const gl = a.renderer.gl, px = new Uint8Array(4); for (let i = 0; i < n; i += 30) { a.stepFrames(Math.min(30, n - i), 1 / 60); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); } };
  window.__st = () => room.delve.st.palace;
  window.__V = () => g.delve.v.palace;
  window.__prompt = () => { g.updateInteract(0.016); return g.prompt ? g.prompt.label : null; };
  window.__guide = () => { g.guide.t = 0; a.stepFrames(2, 1 / 60); return { line: g.guide.line || '', obj: g.guide.obj ? g.guide.obj.label : '', quest: document.getElementById('quest').innerText }; };
  // chapters 1 to 4 done, as the Room sees it and as this device does
  const me = window.__me();
  for (const q of ['welcome', 'icebound', 'hollow', 'beacon', 'herd']) me.quests[q] = { step: 9, n: 0, done: true, got: [] };
  for (const k of ['delve_workshop', 'delve_hollow', 'delve_lighthouse', 'scrap_1', 'scrap_2', 'scrap_3', 'scrap_4', 'letter_4', 'pip_flies']) { me.collected.add(k); if (!a.profile.data.collected.includes(k)) a.profile.data.collected.push(k); }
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


// ---- 1. Santa, and his sleigh
const q1 = await p.evaluate(() => {
  const a = window.__snowtopia, g = a.game, n = g.L.npcs.find((q) => q.id === 'santa'), d = g.L.delves.palace.door, out = {};
  window.__put(n.x + 1.2, n.y, n.z + 1.2); window.__run(20); out.mark = a.ui.npcMarker(g, 'santa');
  g.send({ t: 'talk', npc: 'santa' }); window.__run(4); out.dlg = !!a.ui.dlgEl; a.ui.closeDialog(); g.send({ t: 'accept', q: 'palace' }); window.__run(6); out.quest = !!g.quests.palace;
  window.__put(d.out[0], d.out[1], d.out[2]); window.__run(30); out.guide = window.__guide().obj; out.prompt = window.__prompt(); return out;
});
ok('Santa has the last chapter for you', q1.mark === '!' && q1.dlg && q1.quest, JSON.stringify(q1)); ok('the quest helper and the prompt send you to the sleigh', q1.guide === "Santa's sleigh" && /Fly to the Frost Palace/.test(q1.prompt), JSON.stringify(q1)); await shot('1-sleigh');
const fl = await p.evaluate(() => {
  const a = window.__snowtopia, g = a.game, out = { cams: [] }; g.prompt.act(); a.stepFrames(10, 1 / 60); out.up = g.me.m.y > 900; const F = g.flight; F.start(window.__H); out.on = F.on; out.lock = g.input.uiOpen;
  window.__quiet(() => { for (let i = 0; i < 60 * 12 && F.on; i++) { a.stepFrames(1, 1 / 60); if (i % 150 === 60) out.cams.push(g.cam.pos.map((v, k) => Math.round(v - window.__H.origin[k]))); if (g.me.view.root.pos.some((v) => !isFinite(v))) out.bad = 1; } }); out.off = !F.on; out.free = !g.input.uiOpen; out.cine = !!g.cine; out.card = !!document.querySelector('.bosscard'); window.__run(6); out.at = g.me.m.z - window.__H.origin[2]; return out;
});
ok('the flight: up, three shots, and you get the controls back on the steps', fl.up && fl.on && fl.lock && fl.cams.length >= 4 && fl.off && fl.free && !fl.cine && !fl.card && !fl.bad && Math.abs(fl.at - 5) < 1.5, JSON.stringify(fl)); await shot('2-steps');

// ---- 2. the steps and the mirrors
const st = await p.evaluate(() => {
  const a = window.__snowtopia, g = a.game, R = window.__room, S = window.__st(), out = { line: window.__guide().line, imps: S.imps[0].size };
  window.__L(0, 2.4 * 0, 12, 0); { const m = g.me.m, y = g.world.groundAt(m.x, m.z, m.y + 4).y; for (const q of [m, window.__me().m]) q.y = y + 0.03; } a.stepFrames(6, 1 / 60); out.shots = window.__clear([...S.imps[0]], 120); void R; window.__me().warmth = 100; window.__quiet(() => window.__run(150)); out.open = S.open.g1; out.door = window.__V().palace.doorK;
  out.walk = window.__walk([[0, 16], [0, 24], [0, 29], [0.5, 32]], 1200); return out;
});
ok('the doormen go down to real snowballs, cookies and all', st.shots >= 4 && st.shots < 120, JSON.stringify(st.shots));
ok('the doormen give up and the great doors swing open', /doormen/.test(st.line) && st.imps === 4 && st.open && st.door > 0.8, JSON.stringify(st)); ok('up the steps and in, with the left thumb', JSON.stringify(st.walk).includes('4'), JSON.stringify(st.walk)); await shot('3-mirrors');
const mi = await p.evaluate(() => {
  const a = window.__snowtopia, g = a.game, R = window.__room, S = window.__st(), D = window.__H, V = window.__V().palace, out = { n: 0, line: window.__guide().line, label: g.guide.obj && g.guide.obj.label };
  for (const id of [...S.imps[1]]) { const q = R.players.get(id); q.invuln = 0; R.damage(q, 999, g.me.id, null, { x: q.m.x, y: q.m.y + 1, z: q.m.z }); }
  for (; out.n < 9 && !S.open.g2; out.n++) { window.__guide(); const o = g.guide.obj, x = o.x - D.origin[0], z = o.z - D.origin[2]; window.__me().warmth = 100; window.__L(x + (x < 0 ? 2.6 : -2.6), 2.4, z - 3.2); window.__run(4); window.__throwAt(o.x, D.origin[1] + 2.4 + 1.5, o.z, 45); }
  out.open = S.open.g2; window.__quiet(() => window.__run(60)); window.__L(0, 2.4, 41, Math.PI); window.__run(6); out.rays = V.rays.filter((r) => r.visible).length; out.lit = V.prisms.map((q) => q.k > 0.8); return out;
});
ok('the helper points at the next mirror; four real snowballs light both crystals', mi.label === 'This mirror' && mi.n === 4 && mi.open && mi.rays === 6 && mi.lit.every(Boolean), JSON.stringify(mi)); await shot('4-light');

// ---- 3. the waltz, the table
const wz = await p.evaluate(() => {
  const a = window.__snowtopia, g = a.game, S = window.__st(), V = window.__V().palace, out = {}; window.__L(0, 2.4, 57, 0); window.__run(8); const x0 = V.dancers.map((q) => q.n.pos[0]); window.__run(40); out.moving = V.dancers.every((q, i) => Math.abs(q.n.pos[0] - x0[i]) + 1 > 0) && V.dancers.some((q, i) => Math.abs(q.n.pos[0] - x0[i]) > 0.3); out.song = g.audio.track || g.audio.pendingTrack;
  window.__me().warmth = 100; out.walk = window.__walk([[0, 62], [0, 70], [0, 76], [0, 79.4]], 1500); window.__L(0, 2.4, 79.5, 0); window.__run(3); out.prompt = window.__prompt(); if (g.prompt) g.prompt.act(); window.__quiet(() => window.__run(260)); out.open = S.open.g3; out.sides = V.dancers.every((q) => Math.abs(q.n.pos[0]) > 10); out.song2 = g.audio.track || g.audio.pendingTrack; return out;
});
ok('the dancers waltz; the music box is wound and they clear the floor to a party tune', wz.moving && wz.song === 'waltz' && /Wind the music box/.test(wz.prompt) && wz.open && wz.sides && wz.song2 === 'party', JSON.stringify(wz)); await shot('5-waltz');
const tb = await p.evaluate(() => {
  const a = window.__snowtopia, g = a.game, S = window.__st(), out = {}, look = (x, z) => { window.__L(x, 2.4, z, 0); window.__run(4); const l = window.__prompt(); g.prompt && g.prompt.act(); window.__run(4); const t = a.ui.dlgEl ? a.ui.dlgEl.innerText : ''; let n = 0, all = t; while (a.ui.dlgEl && n++ < 6) { const b = [...a.ui.dlgEl.querySelectorAll('button')].pop(); b.click(); if (a.ui.dlgEl) all += ' ' + a.ui.dlgEl.innerText; } return [l, all]; };
  out.cards = look(0, 86.6); out.chair = look(0, 101.6); out.shut = !S.open.g4; out.frame = look(4.6, 103); window.__run(30); out.open = S.open.g4; out.guide = window.__guide().line; return out;
});
ok('the name cards, the big chair, and the golden frame with his piece of the letter in it', /Nobody has ever sat here/.test(tb.cards[1]) && /big chair/.test(tb.chair[0]) && tb.shut && /Dear Jack Frost/.test(tb.frame[1]) && tb.open && /throne room/.test(tb.guide), JSON.stringify(tb).slice(0, 500)); await shot('6-table');

// ---- 4. the finale, played with the lock-on
const fi = await p.evaluate(() => {
  const a = window.__snowtopia, g = a.game, S = window.__st(), D = window.__H, V = window.__V().palace, out = { bar: '', locks: 0, throws: 0, jack: 0, seen: {}, max: 0 }; g.settings.set('aimAssist', true); window.__L(0, 2.4, 112, 0); window.__run(20); out.far = window.__guide().obj; window.__L(0, 2.4, 121, 0); let cd = 0;
  const near = () => { const m = window.__me(); m.warmth = 100; m.invuln = 0; };
  window.__quiet(() => { for (let i = 0; i < 60 * 260 && !S.won; i++) {
    near(); const G = S.pal && S.pal.g; if (G && G.mode === 'slam') window.__L(G.x + (G.x > 0 ? -4.6 : 4.6), 2.4, Math.max(111, G.z - 2)); else if (i % 90 === 0) window.__L(0, 2.4, S.phase === 3 ? 118 : 121);
    a.stepFrames(1, 1 / 60); cd--; if (g.lockTarget) { if (g.lockTarget.gem) out.locks++; if (g.lockTarget.info.boss) out.jack++; }
    if (g.lockTarget && g.lockTarget.gem && cd <= 0) { g.me.ammo.snowball = 6; g.me.reload = 0; const q = window.__me(); q.ammo.snowball = 6; q.reloadT = 0; q.lastThrow = -9; g.fire(0); out.throws++; cd = 34; }
    if (i === 260) out.bar = document.querySelector('.boss')?.innerText || document.getElementById('hud').innerText; const br = V.breath; if (br) out.seen.breath = 1; if (V.safeK > 0.5) out.seen.safe = 1; if (V.mark.visible) out.seen.mark = 1; if (V.G.open > 0.5) out.seen.heart = 1; const n = V.pals.filter((f) => f && (f.v ? f.v.root.visible : f.pip.visible)).length; out.max = Math.max(out.max, n); out.sec = i / 60;
  } }); out.won = S.won; window.__quiet(() => window.__run(60 * 5)); out.heap = V.heap.visible; out.giant = V.G.root.visible; return out;
});
{ const c = await p.evaluate(() => window.__snowtopia.game.score.cue); ok('the band plays the Grand Finale, then goes quiet for Jack', c === 'boss_show' || c === 'waltz', c); }
ok('the finale: shadows, crystals, a deep breath and somewhere to hide', fi.seen.mark && fi.seen.breath && fi.seen.safe && fi.seen.heart && /hand|middle/i.test(fi.bar) && fi.far === 'Closer!', JSON.stringify(fi)); ok('the lock-on goes for the glowing crystals, never for Jack, and it can be won that way', fi.locks > 100 && fi.jack === 0 && fi.won, JSON.stringify(fi)); ok('everybody came: Thunderpaw, Bjorn, Grumbleton, the Waddle Gang and Pip', fi.max === 8, 'saw ' + fi.max); ok('down it comes: no giant, a heap of snow', fi.heap && !fi.giant, JSON.stringify(fi));

// ---- 5. the letter, the lines, and home
const le = await p.evaluate(async () => {
  const a = window.__snowtopia, g = a.game, out = {}; for (let k = 0; k < 3; k++) { window.__L(1.3, 2.4, 121.4, 0); window.__run(6); if (Math.abs(g.me.m.x - window.__H.origin[0] - 1.3) < 0.3) break; } /* (a position sent just before the jump can put you back once: only a test ever jumps like this) */ out.guide = window.__guide().line; out.prompt = window.__prompt(); g.prompt && g.prompt.act(); window.__run(6); await new Promise((r) => setTimeout(r, 1100)); const q = document.querySelector('.bigletter'); out.up = !!q; out.pieces = q ? q.querySelectorAll('.piece').length : 0; if (q) { const r = q.querySelector('.ltr').getBoundingClientRect(), b = q.querySelector('.btn').getBoundingClientRect(); out.fits = r.left >= 0 && r.top >= 0 && r.right <= innerWidth && b.bottom <= innerHeight; } out.scrap = a.profile.data.collected.includes('scrap_5'); return out;
});
ok('you give him his invitation, and there it is, whole', /invitation/.test(le.prompt) && /invitation/.test(le.guide) && le.up && le.pieces === 5 && le.fits && le.scrap, JSON.stringify(le)); await p.waitForTimeout(900); await shot('7-letter');
const li = await p.evaluate(() => {
  const a = window.__snowtopia, g = a.game, V = window.__V().palace, out = { said: [], cut: [] }; a.ui.letterClose(); out.free = !g.input.uiOpen; const seen = new Set();
  window.__quiet(() => { for (let i = 0; i < 60 * 33; i++) { a.stepFrames(1, 1 / 60); if (i % 20 === 0) for (const b of a.ui.bubbles) if (!seen.has(b.el.textContent)) { seen.add(b.el.textContent); out.said.push(b.el.textContent.slice(0, 30)); const r = b.el.getBoundingClientRect(); if (r.left < 0 || r.right > innerWidth || r.top < 0 || r.bottom > innerHeight) out.cut.push(b.el.textContent.slice(0, 24) + [r.left, r.top, r.right, r.bottom].map(Math.round)); } } }); out.santa = !!(V.santa && V.santa.root.visible); out.lift = window.__V().lift.visible; window.__L(10.5, 2.4, 111.6, 0); window.__run(4); out.prompt = window.__prompt(); return out;
});
{ const c = await p.evaluate(() => window.__snowtopia.game.score.cue); ok('the letter has music of its own', c === 'letter', c); }
ok('Jack reads it, Santa tells him about his seat, and no line is cut off', li.free && li.said.length >= 5 && li.said.some((t) => /kept your seat/.test(t)) && li.said.some((t) => /cake/.test(t)) && !li.cut.length && li.santa, JSON.stringify(li)); ok('the sleigh is waiting to fly home to the party', li.lift && /party/.test(li.prompt), JSON.stringify(li)); await shot('8-sleigh-home');
const hm = await p.evaluate(async () => {
  const a = window.__snowtopia, g = a.game, out = {}; g.prompt.act(); window.__run(30); out.down = g.me.m.y < 100; out.guests = g.npcs.list.filter((e) => ['party', 'friend'].includes(e.def.show) && e.v.root.visible).length; const j = g.L.npcs.find((n) => n.id === 'jack_home'), F = g.L.props.find((q) => q.id === 'feast'); window.__put(F.x + Math.sin(F.rot) * 1.8, j.y, F.z + Math.cos(F.rot) * 1.8, F.rot + Math.PI); window.__run(12); out.guide = window.__guide().obj; g.updateInteract(0.016); out.prompt = window.__prompt(); return out;
});
ok('home to the festival table: six guests, one of them Jack, in his own chair', hm.down && hm.guests === 6 && /Jack/.test(hm.prompt), JSON.stringify(hm)); await shot('9-party');
const en = await p.evaluate(async () => {
  const a = window.__snowtopia, g = a.game, out = {}; g.prompt.act(); window.__run(10); out.dlg = a.ui.dlgEl ? a.ui.dlgEl.innerText.slice(0, 40) : ''; await new Promise((r) => setTimeout(r, 1300)); out.early = !!document.querySelector('.theend'); let n = 0; while (a.ui.dlgEl && n++ < 9) [...a.ui.dlgEl.querySelectorAll('button')].pop().click(); await new Promise((r) => setTimeout(r, 900)); const e = document.querySelector('.theend'); out.up = !!e; out.text = e ? e.innerText : ''; out.done = !!(g.quests.palace && g.quests.palace.done); out.friend = a.profile.data.collected.includes('jack_friend'); return out;
});
ok('Jack says his piece first; then The End', /You came/.test(en.dlg.replace(/\n/g, ' ')) && !en.early && en.up && /The End/.test(en.text) && /everybody came/.test(en.text) && en.done && en.friend, JSON.stringify(en)); await p.evaluate(() => { for (const q of document.getAnimations()) { try { q.finish(); } catch (e) { /* endless ones */ } } }); await shot('10-the-end');
await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(400);
const up = await p.evaluate(async () => { const a = window.__snowtopia, g = a.game, box = (s) => { const r = document.querySelector(s).getBoundingClientRect(); return r.left >= 0 && r.top >= 0 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5; }, out = { end: ['.theend h1', '.theend .b', '.theend .c', '.theend .btn'].every(box) }; document.querySelector('.theend .btn').click(); await new Promise((r) => setTimeout(r, 500)); out.closed = !document.querySelector('.theend') && !g.input.uiOpen && !document.body.classList.contains('cine'); a.ui.letter(g); out.letter = box('.bigletter .ltr') && box('.bigletter .btn'); a.ui.letterClose(); return out; });
ok('both fit a phone held upright, and close', up.end && up.closed && up.letter, JSON.stringify(up)); await p.setViewportSize({ width: 844, height: 390 });
const ch = await p.evaluate(async () => { const a = window.__snowtopia, col = a.profile.data.collected, out = {}; a.ui.showChars(); const q = () => document.querySelector('.char[data-c=jackfrost]'); out.open = !!q() && !q().classList.contains('locked'); a.profile.data.collected = col.filter((k) => k !== 'jack_friend'); a.ui.showChars(); out.locked = q().classList.contains('locked'); const was = a.profile.data.char; q().click(); out.no = a.profile.data.char === was; a.profile.data.collected = col; return out; }).catch((e) => ({ err: e.message }));
ok('Jack Frost on the character screen: locked until he\'s your friend', ch.open && ch.locked && ch.no, JSON.stringify(ch));
ok('no page errors', !errs.length, errs.slice(0, 3).join(' | '));
await b.close(); srv.kill(); const bad = res.filter((r) => r.startsWith('FAIL')).length; console.log(`${res.length - bad}/${res.length} passed`); process.exit(bad ? 1 : 0);
