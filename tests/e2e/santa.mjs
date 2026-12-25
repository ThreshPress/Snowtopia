// Browser checks for the Big Delivery (v0.40), clock held and stepped, on a phone:
//  - Santa's quest and the sign by the sleigh; hop in; 3, 2, 1; a real thumb steers and a real tap lets one go
//  - a whole round flown on the real controls: presents down chimneys, the ring going gold, combos, gingerbread, the
//    sunrise, stars, the pay, and back on your feet beside the sleigh with everything put away
//  - nothing off the screen on five sizes; what it costs to draw
// No page errors. Screenshots in tests/e2e/out/santa-*.png.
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
const PORT = 4960 + Math.floor(Math.random() * 50);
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
const ev = (f, q) => p.evaluate(f, q), shot = async (n) => { await ev(() => window.__snowtopia.stepFrames(1, 1 / 60)); return p.screenshot({ path: path.join(OUT, 'santa-' + n + '.png') }); };
await p.goto(`http://localhost:${PORT}/?test&solo`); await p.waitForSelector('#title', { timeout: 60000 });
await ev(() => { const a = window.__snowtopia; Object.assign(a.profile.data.tips, { gestures: 1, school: 1, tipBlock: 1, tipCounter: 1, build2: 1 }); a.profile.data.wonderDay = 99999; });
await p.tap('#b-play');
await p.waitForFunction(() => window.__snowtopia.game && window.__snowtopia.game.me && window.__snowtopia.game.me.m && window.__snowtopia.game.transport.room, null, { timeout: 40000 }); await p.waitForTimeout(1200);
await ev(async () => {
  const a = window.__snowtopia, g = a.game, R = window.__R = g.transport.room; a.hold = true; R.mobs.thief = false; if (g.coach) { g.coach.remove && g.coach.remove(); g.coach = null; g.ui.coach = null; } a.ui.closeModal(); a.ui.closeDialog && a.ui.closeDialog();
  window.__me = () => R.players.get(g.me.id);
  window.__put = (x, z, y) => { const Y = y ?? g.world.T.heightAt(x, z); for (const m of [window.__me().m, g.me.m]) { m.x = x; m.y = Y; m.z = z; m.vx = m.vy = m.vz = 0; } window.__me().allowT = 9; window.__me().lastStateT = R.time; };
  window.__quiet = (fn) => { const r = a.render; a.render = () => {}; try { return fn(); } finally { a.render = r; } };
  window.__run = (n) => window.__quiet(() => a.stepFrames(n, 1 / 60)); window.__toasts = () => [...document.querySelectorAll('.toast, .banner, .news')].map((t) => t.textContent.trim()).filter(Boolean);
  window.__me().quests.welcome = { step: 3, n: 0, done: true, got: [] }; R.syncQuests(window.__me()); a.stepFrames(20, 1 / 60);
});


const tap = async (x, y) => { await T('touchStart', [[x, y, 1]]); await T('touchEnd', []); }, run = (n) => ev((n) => window.__run(n), n), V = () => ev(() => { const D = window.__snowtopia.game.delivery; return { on: D.on, s: D.r && D.r.s, u: D.r && D.r.u, S: D.S && { ...D.S }, got: D.got ? [...D.got.values()] : [], falls: D.falls.length }; });
await ev(async () => { window.D = await import('/shared/world/delivery.js'); const g = window.__snowtopia.game, a = window.__snowtopia; document.body.classList.remove('newbie'); window.__R.santaRun.night = 8; window.__R.dayOffset = g.dayOffset = 330; window.__me().quests.santarun = { step: 0, n: 0, done: false, got: [] }; window.__R.syncQuests(window.__me());
  window.__fly = (n, drop = true) => window.__quiet(() => { const V = g.delivery, I = g.input; for (let k = 0; k < n && V.on; k++) { const r = V.r, F = V.F, i = D.nextStop(F, r.s, V.got), q = i >= 0 ? F.stops[i] : null, c = F.cookies.find((c, j) => !r.got[j] && c.s > r.s + 2 && c.s < r.s + 26), to = q && q.s - r.s < 55 ? q.u : c ? c.u : 0; I.touchMove[0] = Math.max(-1, Math.min(1, (to - r.u) * 0.9 - r.vu * 0.06)); I.touchMove[1] = Math.max(-1, Math.min(1, (0.3 - r.h) * 0.8)); if (q && drop && D.missBy(F, i, r.s, r.u, r.h, r.v, r.vu) < 1.2) I.press('padDown'); a.stepFrames(1, 1 / 30); } I.touchMove[0] = I.touchMove[1] = 0; });
  window.__upTo = (s, drop) => { let k = 0; while (g.delivery.on && g.delivery.r.s < s && k++ < 3000) window.__fly(1, drop); }; });

// ---- hop in
const p0 = await ev(() => { const g = window.__snowtopia.game; window.__put(-6, -36.4); g.rig.yaw = g.me.yaw = Math.atan2(-3, -1); window.__run(50); const q = g.prompt; return { say: q && q.label, goal: (g.quests.santarun || {}).step, sign: g.L.props.some((p) => p.id === 'santaRun'), parked: g.delve.parked.visible }; }); await shot('0-sleigh');
ok('the sleigh by the road, its sign, and a button', p0.say === "Fly tonight's round" && p0.sign && p0.parked, p0);
const bt = await ev(() => { const r = document.querySelector('.prompt').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }); await tap(...bt); await run(20); await shot('1-ready');
const p1 = await ev(() => { const g = window.__snowtopia.game, D = g.delivery; return { on: D.on, parked: g.delve.parked.visible, night: g.env.night, pad: document.querySelector('.pad-b').textContent, crew: D.crew.length, seat: D.mySeat()[1] - D.at3[1], v: g.me.view.root.visible, hidden: getComputedStyle(document.querySelector('.hud-tl')).visibility }; }); ok('in you hop: night falls, the reindeer are harnessed, and the right side says Drop!', p1.on && !p1.parked && p1.night > 0.8 && p1.pad === 'Drop!' && p1.crew === 4 && p1.seat > 0.6 && p1.v && p1.hidden === 'hidden', p1);

// ---- a real thumb
await ev(() => window.__upTo(22, false)); const u0 = (await V()).u; await T('touchStart', [[110, 273, 1]]); await T('touchMove', [[165, 273, 1]]); await p.waitForTimeout(120); await run(18); const u1 = (await V()).u; await T('touchMove', [[55, 273, 1]]); await p.waitForTimeout(120); await run(24); const u2 = (await V()).u, dbg = await ev(() => { const g = window.__snowtopia.game; return [g.delivery.r.s, g.delivery.r.vu, g.delivery.r.gust, [...g.input.touchMove]]; }); await T('touchEnd', []); await run(4);
ok('your left thumb steers, both ways', u1 > u0 + 0.7 && u2 < u1 - 0.4, { u0, u1, u2, dbg });
await T('touchStart', [[734, 273, 2]]); await run(2); const d1 = await V(); await T('touchEnd', []); await run(3); const d2 = await V(); ok('a present goes the moment you touch the right side, and only one', d1.falls === 1 && d2.falls === 1, { d1, d2 }); await run(50);
const gold = await ev(() => { const g = window.__snowtopia.game, F = g.delivery.F, q = F.stops[0]; let cls = new Set(); window.__upTo(q.s - 30, false); while (g.delivery.r.s < q.s - 4) { window.__fly(1, false); cls.add(document.querySelector('.dropring').className.split(' ')[1] || 'white'); if (cls.has('gold') && !window.__g1) { window.__g1 = 1; break; } } return { seen: [...cls], name: document.querySelector('.dropname').textContent, want: q.name }; }); await shot('2-gold');
ok('the ring goes green, then gold, over the next chimney, and it says whose it is', gold.seen.includes('gold') && gold.name === gold.want, gold);

// ---- the whole round
const F = await ev(() => { const F = window.__snowtopia.game.delivery.F; return { n: F.stops.length, end: F.end, last: F.stops[F.stops.length - 1].s, s: F.stops.map((q) => q.s) }; }); await ev((s) => window.__upTo(s), F.s[Math.floor(F.n * 0.7)] - 10); await shot('3-village');
const cost = await ev(() => { const a = window.__snowtopia; a.stepFrames(1, 1 / 60); const s = a.renderer.stats || {}; return { calls: s.calls, tris: s.tris }; });
await ev((s) => window.__upTo(s), F.last + 6); const v1 = await V(); ok('flown on the real controls: nearly every present home, and a combo worth having', v1.got.filter((q) => q !== 'missed').length >= F.n - 1 && v1.S.best >= 6 && v1.S.cookies > 20, v1);
await ev((s) => window.__upTo(s), F.end + 1); await run(30); const e1 = await ev(() => { const g = window.__snowtopia.game, D = g.delivery; return { end: D.end, dawn: D.dawn, night: g.env.night, words: window.__toasts().join(' | ') + ' ' + [...document.querySelectorAll('.bn, .banner, .news, .side')].map((e) => e.textContent).join(' ') }; }); await shot('4-sunrise');
ok('the sun comes up on three stars', e1.end && e1.end.stars === 3 && e1.end.given >= F.n - 1 && e1.dawn > 0.4 && /★★★/.test(e1.words), e1);
await run(150); const z = await ev(() => { const g = window.__snowtopia.game, d = g.profile.data; return { on: g.delivery.on, x: g.me.m.x, z: g.me.m.z, parked: g.delve.parked.visible, ring: !!document.querySelector('.dropring'), pad: document.querySelector('.pad-b').textContent, best: d.santaBest, gifts: (d.stats || {}).gifts, step: g.quests.santarun.step, cam: g.app.renderer.viewMul, roll: g.cam.roll }; }); await shot('5-back');
ok('and you\'re back by the sleigh, everything put away, Santa waiting to hear about it', !z.on && Math.hypot(z.x + 9, z.z + 37.4) < 6 && z.parked && !z.ring && z.pad === 'Build' && z.best > 2000 && z.step === 1 && z.cam === 1 && !z.roll, z);
ok('no dearer to draw than a walk through the village', !cost.calls || (cost.calls < 520 && cost.tris < 1.9e6), cost);

// ---- on other screens
for (const [w, h] of [[740, 300], [568, 320], [390, 844], [360, 640], [820, 1180]]) {
  await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(150); await ev(() => { const g = window.__snowtopia.game; window.__put(-6, -36.4); window.__run(20); g.prompt && g.prompt.act(); window.__run(6); const F = g.delivery.F; window.__upTo(F.stops[0].s - 15, false); window.__snowtopia.stepFrames(2, 1 / 60); });
  const bad = await ev(() => { const W = innerWidth, H = innerHeight, out = [], box = (e) => e.getBoundingClientRect(); for (const q of ['#racebar', '.dropname', '.dropring', '.pad.act', '.pad.move']) { const e = document.querySelector('#hud ' + q) || document.querySelector(q); if (!e) { out.push('no ' + q); continue; } const r = box(e); if (!r.width) out.push('hidden ' + q + ' ' + JSON.stringify([window.__snowtopia.game.delivery.on, window.__snowtopia.game.delivery.r && window.__snowtopia.game.delivery.r.s, window.__snowtopia.game.prompt && window.__snowtopia.game.prompt.label])); if (r.left < -1 || r.right > W + 1 || r.top < -1 || r.bottom > H + 1) out.push(`off: ${q} ${[r.left, r.right, r.top, r.bottom].map((v) => v.toFixed(0))}`); } return out; }); await shot(`fit-${w}x${h}`); ok(`everything on the screen at ${w} x ${h}`, !bad.length, bad);
  await ev(() => { const g = window.__snowtopia.game; g.send({ t: 'santarun', a: 'leave' }); window.__run(20); });
}
ok('no page errors', !errs.length, errs.slice(0, 4)); console.log(errs.length ? errs.join('\n') : 'no page errors');
await b.close(); srv.kill(); const fails = res.filter((r) => r.startsWith('FAIL')).length; console.log(fails ? `${fails} FAILED` : 'SANTA OK'); process.exit(fails ? 1 : 0);
