// Browser checks for the Whoosh (v0.37), the penguins' underground, phone landscape, clock held and stepped, steered with
// a real thumb on the glass:
//  - up top: Stationmaster Flapjack and his quest; the hole's button; jumping in; the six holes on the map
//  - a ride: in at the Village, the lost thing in each cavern gone after with the thumb, lean left and lean right take
//    you two different ways, signs at the forks clear of everything else, upside down in a loop with you in the
//    picture, starlight, tricks, out of the hole it said, on your feet
//  - sheets of ice, a colony of penguins, somebody else sliding along, Reduce motion, the band, and what it all costs
// No page errors. Screenshots in tests/e2e/out/whoosh-*.png.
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
const PORT = 4870 + Math.floor(Math.random() * 50);
const srv = spawn(process.execPath, ['server/index.js'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT) } });
for (let i = 0; i < 50; i++) { try { if ((await fetch(`http://localhost:${PORT}/healthz`)).ok) break; } catch (e) { /* wait */ } await new Promise((r) => setTimeout(r, 100)); }
const launchOpts = { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] };
if (fs.existsSync('/usr/bin/google-chrome')) launchOpts.executablePath = '/usr/bin/google-chrome';
const b = await pw.chromium.launch(launchOpts);
const ctx = await b.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
const p = await ctx.newPage(); const errs = [];
p.on('pageerror', (e) => errs.push(e.message + ' ' + (e.stack || '').split('\n').slice(1, 3).join(' ')));
await p.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
const cdp = await ctx.newCDPSession(p), T = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id]) => ({ x, y, id })) });
const res = [], ok = (n, c, info) => console.log(res[res.push((c ? 'PASS ' : 'FAIL ') + n + (info !== undefined && !c ? ' ' + JSON.stringify(info) : '')) - 1]);
const ev = (f, q) => p.evaluate(f, q), shot = async (n) => { await ev(() => window.__snowtopia.stepFrames(1, 1 / 60)); return p.screenshot({ path: path.join(OUT, 'whoosh-' + n + '.png') }); };
await p.goto(`http://localhost:${PORT}/?test&solo`); await p.waitForSelector('#title', { timeout: 60000 });
await ev(() => { const a = window.__snowtopia; Object.assign(a.profile.data.tips, { gestures: 1, school: 1, tipBlock: 1, tipCounter: 1, build2: 1 }); a.profile.data.wonderDay = 99999; });
await p.tap('#b-play');
await p.waitForFunction(() => window.__snowtopia.game && window.__snowtopia.game.me && window.__snowtopia.game.me.m && window.__snowtopia.game.transport.room, null, { timeout: 40000 }); await p.waitForTimeout(1200);
await ev(async () => {
  const a = window.__snowtopia, g = a.game, R = window.__R = g.transport.room; a.hold = true; R.mobs.thief = false; if (g.coach) { g.coach.remove && g.coach.remove(); g.coach = null; g.ui.coach = null; } a.ui.closeModal(); a.ui.closeDialog && a.ui.closeDialog();
  const W = window.__W = await import('/shared/world/whoosh.js'); window.__me = () => R.players.get(g.me.id);
  window.__put = (x, z, y) => { const Y = y ?? g.world.T.heightAt(x, z); for (const m of [window.__me().m, g.me.m]) { m.x = x; m.y = Y; m.z = z; m.vx = m.vy = m.vz = 0; } window.__me().allowT = 9; window.__me().lastStateT = R.time; };
  window.__quiet = (fn) => { const r = a.render; a.render = () => {}; try { return fn(); } finally { a.render = r; } };
  window.__run = (n) => window.__quiet(() => a.stepFrames(n, 1 / 60)); window.__toasts = () => [...document.querySelectorAll('.toast, .banner, .news')].map((t) => t.textContent.trim()).filter(Boolean);
  window.__me().quests.welcome = { step: 3, n: 0, done: true, got: [] }; R.syncQuests(window.__me()); a.stepFrames(20, 1 / 60);
});

// ---- up top
const q0 = await ev(() => { const g = window.__snowtopia.game, n = g.L.npcs.find((c) => c.id === 'flapjack'); window.__put(n.x - 1.2, n.z + 1.2); window.__run(20); g.updateInteract(0.016); return { mark: g.ui.npcMarker(g, 'flapjack'), says: g.prompt && g.prompt.label }; });
ok('Stationmaster Flapjack has something to ask', q0.mark === '!' && /Flapjack/.test(q0.says || ''), q0);
await ev(() => { window.__snowtopia.game.prompt.act(); window.__run(12); }); for (let i = 0; i < 6; i++) { const more = await ev(() => { const d = document.querySelector('.dialog'); if (!d) return false; const q = [...d.querySelectorAll('button')].at(-1); q.click(); window.__run(8); return !!document.querySelector('.dialog'); }); if (!more) break; }
const q1 = await ev(() => { const g = window.__snowtopia.game; window.__run(30); g.guide.update(1); const o = g.guide.obj; return { q: g.quests.whoosh, label: o && o.label, now: g.ui.nowDo ? 1 : 0 }; });
ok('his quest starts, and the marker points to a hole', q1.q && q1.q.step === 0 && /The Whoosh/.test(q1.label || ''), q1);
const at = await ev(() => { const g = window.__snowtopia.game, H = window.__W.holes()[0]; window.__put(H.x + Math.sin(H.rot) * 2.4, H.z + Math.cos(H.rot) * 2.4); g.rig.yaw = H.rot + Math.PI; g.rig.pitch = -0.2; window.__run(140); window.__snowtopia.stepFrames(1, 1 / 60); const e = document.querySelector('.prompt, #prompt'), r = e && e.getBoundingClientRect(); return { says: g.prompt && g.prompt.label, ready: g.whoosh.chunks.size, r: r && [r.x + r.width / 2, r.y + r.height / 2, r.width] }; });
ok('the hole says "Slide in!", and the ice is made before you need it', at.says === 'Slide in!' && at.ready >= 3 && at.r && at.r[2] > 40, at);
await shot('1-hole'); await p.tap('.prompt'); const inn = await ev(() => { window.__run(6); return { on: window.__snowtopia.game.whoosh.on, race: !!(window.__me().race && window.__me().race.whoosh) }; }); ok('tap it and in you go', inn.on && inn.race, inn);

// ---- a ride with a real thumb: turns is which way to lean at the forks, seek: go after the lost thing and the starlight
const PAD = await ev(() => { const g = window.__snowtopia.game, I = g.input; return { x: 110, y: 270, ok: !!I }; });
let down = false; const steer = async (x) => { const pts = [[PAD.x + x * 48, PAD.y, 1]]; if (!down) { await T('touchStart', [[PAD.x, PAD.y, 1]]); down = true; } await T('touchMove', pts); }, lift = async () => { if (down) { await T('touchEnd', []); down = false; } };
async function ride(turns, { shots = {}, on } = {}) {
  let last = '', log = []; const seen = new Set(), got = { min: 1, signs: [], frames: 0, off: 0, tris: 0, calls: 0, peng: 0, toasts: new Set(), stuck: 0, up: 0 };
  for (let i = 0; i < 1500; i++) {
    const s = await ev(([turns, i]) => { const g = window.__snowtopia.game, V = g.whoosh, r = V.r; if (!V.on) return null; const q = V.N.segs[r.seg]; let x = 0; if (q.next && q.next.length === 2 && r.s > q.L - 78) { const k = turns[q.id in { falls: 1, roots: 1, lake: 1 } ? 0 : 1] === 'R' ? 1 : -1; x = r.side ? k * 0.25 : k; } else { const f = q.find && !V.has(q.find.id) && q.find.s > r.s && q.find.s - r.s < 40 ? q.find : q.glints.find((c, j) => c.s > r.s + 3 && !r.got.has(j) && c.s - r.s < 30); if (f) x = Math.max(-1, Math.min(1, (f.a - r.a) * 1.9 - r.w * 0.07)); }
      const c = g.cam, m = g.me.m; c.update(); const scr = c.project(m.x, m.y, m.z, innerWidth, innerHeight); const forks = document.getElementById('forks'); return { x, seg: r.seg, s: r.s, L: q.L, h: r.h, v: r.v, up: V.F.U ? V.F.U[1] : 1, n: r.n, scr: scr && [scr[0] | 0, scr[1] | 0], stick: V.F.stick, signs: forks && forks.classList.contains('on') ? [...forks.querySelectorAll('b')].map((e) => e.textContent) : null, sel: forks ? [...forks.children].findIndex((e) => e.classList.contains('sel')) : -1, peng: V.pengs.count, toasts: window.__toasts(), flips: r.flips, curtain: q.curtains.find((c2) => c2.s > r.s && c2.s - r.s < 16) ? 1 : 0, room: q.room && r.s > q.room.s0 && r.s < q.room.s1 ? (r.s - q.room.s0) / (q.room.s1 - q.room.s0) : 0, end: q.way === 'out' && r.s > q.L - 45 ? 1 : 0 }; }, [turns, i]);
    if (!s) break; got.frames++; if (s.seg !== last) { log.push(s.seg); last = s.seg; } got.min = Math.min(got.min, s.up); if (!s.scr || s.scr[0] < 0 || s.scr[0] > 844 || s.scr[1] < 10 || s.scr[1] > 396) got.off++; if (s.signs) got.signs.push([s.seg, ...s.signs, s.sel]); got.peng = Math.max(got.peng, s.peng); s.toasts.forEach((t) => got.toasts.add(t)); got.n = s.n; got.flips = s.flips;
    for (const [k, f] of Object.entries(shots)) if (!seen.has(k) && f(s)) { seen.add(k); await shot(k); const c = await ev(() => { const r = window.__snowtopia.renderer.stats; return [r.calls, r.tris]; }); got.calls = Math.max(got.calls, c[0]); got.tris = Math.max(got.tris, c[1]); if (k.includes('fork')) got.box = await ev(() => { const f = [...document.querySelectorAll('#forks .fk')].map((e) => e.getBoundingClientRect()), o = [...document.querySelectorAll('.toast, .banner, .news, .racebar, .t-menu, #b-menu')].map((e) => e.getBoundingClientRect()).filter((r) => r.width); return { f: f.map((r) => [r.x, r.y, r.right, r.bottom].map(Math.round)), hit: f.some((a) => o.some((c) => a.x < c.right - 1 && a.right > c.x + 1 && a.y < c.bottom - 1 && a.bottom > c.y + 1)) }; }); }
    if (on) await on(s, i); if (Math.abs(s.x) > 0.06) await steer(s.x); else await lift(); await ev(() => window.__run(4));
  }
  await lift(); got.path = log; got.seen = [...seen]; return got;
}
let hop = 0; const A = await ride('RR', { shots: { '2-start': (s) => s.s > 30, '3-lake': (s) => s.seg === 'lake' && s.room > 0.4, '4-fork': (s) => s.signs && s.L - s.s < 45, '5-lost': (s) => s.seg === 'lost' && s.room > 0.3, '6-cork': (s) => s.seg === 'lost' && s.stick && s.up < 0, '7-shaft': (s) => s.end }, on: async (s) => { if (s.h > 0.6 && !s.flips && hop < 3) { hop++; await T('touchStart', [...(down ? [[PAD.x, PAD.y, 1]] : []), [734, 290, 2]]); await p.waitForTimeout(25); await T('touchMove', [...(down ? [[PAD.x, PAD.y, 1]] : []), [734, 215, 2]]); await p.waitForTimeout(25); await T('touchEnd', down ? [[PAD.x, PAD.y, 1]] : []); } } });
ok('all the way down: in at the Village, under the lake, through Lost Property, five pieces of slide', A.path.join('>') === 'in:village>lake>lake-lost>lost>out:village', A.path);
ok('you stay in the picture the whole way, upside down and all', A.off <= A.frames * 0.03 && A.min < -0.95, { off: A.off, of: A.frames, min: A.min });
ok('signs at both forks say where left and right go, and light up the way you lean', A.signs.some((s) => s[0] === 'lake' && s[1] === 'The Good Ship Marmalade' && s[2] === 'Lost Property') && A.signs.some((s) => s[0] === 'lost' && s[1] === 'Snowcap Summit' && s[2] === 'Christmas Village') && A.signs.some((s) => s[3] === 1), A.signs.slice(-2));
ok('the signs are clear of the messages, the star count and the menu', A.box && !A.box.hit && A.box.f.every((r) => r[0] >= 0 && r[2] <= 844), A.box);
ok('penguins on their way to work, and plenty of starlight', A.peng >= 5 && A.n > 60, { peng: A.peng, n: A.n });
ok('lighter to draw than the village', A.calls < 110 && A.tris < 330000, { calls: A.calls, tris: A.tris });
const out = await ev(() => { const g = window.__snowtopia.game, m = g.me.m, H = window.__W.holes()[0], up = m.vy; window.__run(130); return { d: Math.hypot(m.x - H.x, m.z - H.z), y: m.y - g.world.T.heightAt(m.x, m.z), up, frame: g.me.view.root.frame, race: window.__me().race, camUp: g.cam.up, col: [...window.__me().collected].filter((c) => /whoosh|lost_/.test(c)), forks: document.getElementById('forks').classList.contains('on'), world: g.world_view.root.visible, toasts: window.__toasts() }; });
ok('out of the hole it said, and on your feet beside it', out.d > 1.2 && out.d < 9 && out.y < 0.4 && !out.frame && !out.race && !out.camUp && !out.forks && out.world, out);
ok('a cavern each time you go through a new one, and both lost things picked up with the thumb', ['whoosh_lake', 'whoosh_lost', 'lost_lure', 'lost_watch'].every((k) => out.col.includes(k)), out.col);
console.log('     messages on the way: ' + [...A.toasts].join(' | ').slice(0, 700)); ok('a trick with a swipe of the other thumb', hop && A.flips > 0, { hop, flips: A.flips });

// ---- the other way, by jumping in
const J = await ev(() => { const g = window.__snowtopia.game, H = window.__W.holes()[0]; window.__put(H.x + Math.sin(H.rot) * 2.3, H.z + Math.cos(H.rot) * 2.3); g.rig.yaw = H.rot + Math.PI; window.__run(100); g.lastLookT = g.now; let n = 0; while (!g.whoosh.on && n++ < 90) { g.rig.yaw = H.rot + Math.PI; g.input.touchMove[1] = 1; if (n === 3) g.input.pressed ? g.input.pressed.add('jump') : 0; window.__run(1); } g.input.touchMove[1] = 0; return { on: g.whoosh.on, n }; });
ok('or just jump in', J.on, J);
const B = await ride('LL', { shots: { '8-ship': (s) => s.seg === 'ship' && s.room > 0.22, '9-loop': (s) => s.seg === 'ship' && s.stick && s.up < -0.6 } });
ok('leaning left goes somewhere else: across the ship, round the loop and out at the lake', B.path.join('>') === 'in:village>lake>lake-ship>ship>out:lake' && B.min < -0.97 && B.off <= B.frames * 0.03, { path: B.path, min: B.min, off: B.off, of: B.frames });

// ---- the other four caverns: a picture of each, and the last three lost things
await ev(() => window.__run(120)); const from = async (id) => ev((id) => { const g = window.__snowtopia.game, H = window.__W.holes().find((h) => h.id === id); window.__put(H.x + Math.sin(H.rot) * 2.4, H.z + Math.cos(H.rot) * 2.4); window.__run(90); g.whoosh.askT = -99; g.whoosh.enter(id); window.__run(8); return g.whoosh.on; }, id);
await from('summit'); const C1 = await ride('RR', { shots: { '10-falls': (s) => s.seg === 'falls' && s.room > 0.06, '11-falls-loop': (s) => s.seg === 'falls' && s.stick && s.up < 0, '12-carousel': (s) => s.seg === 'carousel' && s.room > 0.62 } });
await ev(() => window.__run(120)); await from('keep'); const C2 = await ride('RL', { shots: { '13-roots': (s) => s.seg === 'roots' && s.room > 0.7 } });
const fin = await ev(() => { window.__run(60); const g = window.__snowtopia.game; return { lost: [...window.__me().collected].filter((c) => /^lost_/.test(c)).length, step: g.quests.whoosh.step, q: g.quests.whoosh }; });
ok('all six lost things can be had with a thumb in four rides', fin.lost === 6 && fin.step === 1, { fin, a: C1.path, b: C2.path });
await ev(() => { const g = window.__snowtopia.game, n = g.L.npcs.find((c) => c.id === 'flapjack'); window.__put(n.x - 1.2, n.z + 1.2); window.__run(20); g.updateInteract(0.016); g.prompt.act(); window.__run(12); }); await shot('14-thanks');
const cap = await ev(() => { const a = window.__snowtopia; return { done: a.game.quests.whoosh.done, own: a.profile.data.cosmetics ? a.profile.data.cosmetics.includes('hat_station') : (a.profile.data.owned || a.profile.data.cos || []).includes && JSON.stringify(a.profile.data).includes('hat_station') }; }); ok('Flapjack has them all back, and you have the cap', cap.done && cap.own, cap);

// ---- somebody else down there, Reduce motion, the band, the map
const O = await ev(async () => { const a = window.__snowtopia, g = a.game, W = window.__W, R = window.__R; a.ui.closeDialog(); R.join('zz', { name: 'Zed', char: 'frosty' }); window.__run(20); const q = R.players.get('zz'), S = W.getWhoosh().segs.falls, k = S.marks.find((m) => m.kind === 'loop'), s = (k.s0 + k.s1) / 2, [x, y, z] = W.slidePoint(S, s, 0); q.race = { whoosh: true, from: 'summit', seg: 'falls', s, a: 0, h: 0, side: 0, t: R.time, t0: R.time + 60, n: 0, runs: ['falls'] }; Object.assign(q.m, { x, y, z }); q.anim = 7;
  const V = g.whoosh; V.enter('summit'); window.__put(...(() => { const H = W.holes()[1]; return [H.x + 2, H.z]; })()); V.askT = -99; V.enter('summit'); window.__run(4); V.r.seg = 'falls'; V.r.s = k.s0 - 12; const me = window.__me(); me.race.seg = 'falls'; me.race.s = V.r.s; V.want('falls', V.r.s, 120, 20); for (let i = 0; i < 24; i++) { q.race.t = R.time; Object.assign(q.m, { x, y, z }); window.__run(1); } const v = g.players.get('zz'), f = v && v.view.root.frame; return { up: f ? f[5] : null, cue: g.score.cue, e: g.score.e }; });
ok('somebody else in a loop is upside down on your screen too', O.up !== null && O.up < -0.7, O); ok('the band knows where you are', O.cue === 'whoosh', O); await shot('15-other');
const calm = await ev(() => { const a = window.__snowtopia, g = a.game, V = g.whoosh; a.settings.set('reducedMotion', true); V.r.seg = 'falls'; const k = V.N.segs.falls.marks.find((m) => m.kind === 'loop'); V.r.s = k.s0 + 8; V.r.v = 20; let lo = 1, moved = 0, last = null; for (let i = 0; i < 80 && V.r.s < k.s1 - 1; i++) { window.__run(1); lo = Math.min(lo, g.cam.up ? g.cam.up[1] : 1); if (last) moved = Math.max(moved, Math.hypot(...g.cam.pos.map((v, j) => v - last[j]))); last = [...g.cam.pos]; } a.settings.set('reducedMotion', false); return { lo, moved }; });
ok('Reduce motion: a loop is watched from the side, right way up', calm.lo > 0.99 && calm.moved < 0.01, calm);
const map = await ev(() => { const a = window.__snowtopia, g = a.game; g.whoosh.stop(); window.__me().race = null; const H = window.__W.holes()[0]; window.__put(H.x + 4, H.z); window.__run(30); g.ui.toggleMap(g); window.__run(10); return !!document.querySelector('.mapscreen'); }); await p.waitForTimeout(400); await shot('16-map'); ok('the holes are on the map', map);

const bad = res.some((r) => r.startsWith('FAIL')) || errs.length;
console.log(errs.length ? 'page errors: ' + [...new Set(errs)].slice(0, 5).join(' | ') : 'no page errors');
console.log(bad ? 'WHOOSH CHECKS FAILED' : 'WHOOSH OK');
await b.close(); srv.kill();
process.exit(bad ? 1 : 0);
