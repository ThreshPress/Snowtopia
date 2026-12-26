// Browser checks for building (v0.38), clock held and stepped, with a real thumb on the glass:
//  - a sky-high present: walk up and nothing nags you (v0.43); the hammer builds the steps, climb, present, 1 / 10
//  - the hammer: six tiles, look at a house, tap the pad, steps to the roof; walk up onto it; Undo; a bridge between two
//    stacks; the bouncer; a fort; single blocks behind Blocks, and back
//  - nothing cut off: every tile, word and button of both bars on nine screens, clear of the thumb pads
// No page errors. Screenshots in tests/e2e/out/build-*.png.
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
const ev = (f, q) => p.evaluate(f, q), shot = async (n) => { await ev(() => window.__snowtopia.stepFrames(1, 1 / 60)); return p.screenshot({ path: path.join(OUT, 'build-' + n + '.png') }); };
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


const tap = async (x, y) => { await T('touchStart', [[x, y, 1]]); await T('touchEnd', []); }, PAD = [734, 273], run = (n) => ev((n) => window.__run(n), n), builds = () => ev(() => [...window.__R.ents.values()].filter((e) => e.kind === 'build').map((e) => e.piece));
await ev(() => { const a = window.__snowtopia, g = a.game; document.body.classList.remove('newbie'); window.__R.dayOffset = g.dayOffset = 330; window.__face = (x, z) => { g.rig.yaw = g.me.yaw = Math.atan2(x - g.me.m.x, z - g.me.m.z); g.rig.pitch = 0.05; g.lastLookT = 1e9; };
  window.__walk = (x, z, n = 240, stop = 0.6) => window.__quiet(() => { let k = 0; for (; k < n; k++) { if (Math.hypot(x - g.me.m.x, z - g.me.m.z) < stop) break; window.__face(x, z); g.input.touchMove[0] = 0; g.input.touchMove[1] = 1; a.stepFrames(1, 1 / 30); } g.input.touchMove[1] = 0; a.stepFrames(4, 1 / 30); return k; }); });

// an open patch of snow near the village (no moles or imps about to spoil the building)
await ev(async () => { const S = await import('/shared/sim/smart.js'), g = window.__snowtopia.game; let at = null; for (let k = 0; k < 400 && !at; k++) { const a = k * 2.4, d = 12 + k * 0.05, x = Math.cos(a) * d, z = Math.sin(a) * d, me = { x, z, y: g.world.T.heightAt(x, z) }, c = { me, L: g.L, players: [] }; if (S.planFort(g.world, me, 0, c).ok && S.planFort(g.world, me, 0, c).parts.length >= 9 && S.planBouncer(g.world, me, 0, c).ok && !g.world.query(x, z, 5).length) at = [x, z]; }
  window.__open = () => { window.__put(at[0], at[1]); window.__face(at[0], at[1] + 9); }; });
const press = async (q) => { await p.tap(q); await p.waitForTimeout(90); }; // (a finger's lift can arrive a moment after the tap is made)

// ---- a sky-high present
const s0 = await ev(() => { const g = window.__snowtopia.game, s = g.L.sky[0]; window.__put(s.x - 3.6, s.z - 7.4); window.__face(s.x, s.z); window.__run(30); return { say: g.prompt && g.prompt.label, ghost: Object.values(g.batch.ghost.sets).reduce((n, q) => n + q.count, 0), top: s.top }; }); await shot('1-quiet');
ok('walk up to a sky-high present and nothing is drawn in for you: no outline, no button', !/build|bridge/i.test(s0.say || '') && s0.ghost === 0, s0);
await press('#t-bld'); await run(20); const pr = PAD, s1 = await ev(() => { const g = window.__snowtopia.game, b = g.me.building; return { on: !!b, piece: b && b.piece, ok: b && b.ok }; }); ok('the hammer still knows how: steps, up to the present', s1.on && s1.piece === 'steps' && s1.ok, s1);
await tap(...pr); await run(12); await shot('2-going-up'); const half = await ev(() => { const g = window.__snowtopia.game, s = g.batch.sets; return { caps: s.cap ? s.cap.count : 0, e: [...g.ents.values()].map((r) => r.e).find((e) => e.p === 'steps') }; }); await run(80); const full = await ev(() => window.__snowtopia.game.batch.sets.cap.count);
ok('one tap, and they build themselves, a step at a time', half.e && half.caps > 2 && half.caps < half.e.a && full === half.e.a, { half, full });
const c0 = await ev(() => { const g = window.__snowtopia.game, e = [...g.ents.values()].map((r) => r.e).find((q) => q.p === 'steps'), s = g.L.sky[0]; window.__walk(e.x - Math.sin(e.r) * 0.6, e.z - Math.cos(e.r) * 0.6); window.__walk(e.x + Math.sin(e.r) * e.a * 0.3, e.z + Math.cos(e.r) * e.a * 0.3); window.__walk(s.x, s.z, 90, 0.8); window.__run(6); return { y: g.me.m.y, top: s.top, got: (g.profile.data.collected || []).includes(s.id), again: g.prompt && g.prompt.label }; }); await shot('3-got-it');
ok('up you go, and the present\'s yours', Math.abs(c0.y - c0.top) < 0.3 && c0.got && !/Build/.test(c0.again || ''), c0);

// ---- the hammer: steps onto a roof
const h0 = await ev(() => { const g = window.__snowtopia.game; window.__put(-17, 7); window.__face(-26, 12); window.__run(20); return !!document.querySelector('#t-bld').offsetWidth; }); await press('#t-bld'); await run(20); await shot('4-hammer');
const h1 = await ev(() => { const g = window.__snowtopia.game, b = g.me.building; return { on: !!b, piece: b && b.piece, ok: b && b.ok, to: b && b.plan && b.plan.to, say: document.querySelector('.bb-say').textContent, tiles: [...document.querySelectorAll('.bbt span')].map((e) => e.textContent), pad: getComputedStyle(document.querySelector('.pad-b')).display }; });
ok('the hammer: six things to build, steps to the roof already drawn, and it says so', h0 && h1.on && h1.piece === 'steps' && h1.ok && h1.to && /steps up there/.test(h1.say) && h1.tiles.join() === 'Steps,Bridge,Bouncer,Fort,Snowman,Blocks' && h1.pad === 'block', h1);
await tap(...PAD); await run(70); const h2 = await ev(() => { const g = window.__snowtopia.game, e = [...g.ents.values()].map((r) => r.e).filter((q) => q.p === 'steps').pop(); window.__walk(e.x - Math.sin(e.r) * 0.6, e.z - Math.cos(e.r) * 0.6); window.__walk(e.x + Math.sin(e.r) * (e.a * 0.3 + 0.8), e.z + Math.cos(e.r) * (e.a * 0.3 + 0.8)); return { y: g.me.m.y - g.world.T.heightAt(g.me.m.x, g.me.m.z), closed: !g.me.building, rise: e.a * 0.3 }; }); await shot('5-roof');
ok('tap the right side: they\'re built, the bar gets out of the way, and you can walk up onto the roof', h2.closed && h2.y > h2.rise - 0.5, h2);
const n0 = (await builds()).length; await press('#t-bld'); await run(12); await press('[data-b="undo"]'); await run(20); ok('Undo takes it down again', (await builds()).length === n0 - 1, [n0, await builds()]);

// ---- the others
await ev(() => { window.__open(); window.__run(10); }); await press('.bt-fort'); await run(14); await shot('6-fort-outline'); await tap(...PAD); await run(60); const f1 = await builds(); await shot('7-fort');
ok('a fort goes up all round you in one tap', f1.filter((k) => k === 'block').length >= 7, f1);
await press('[data-b="undo"]'); await run(30); await press('.bt-bouncer'); await run(14); await tap(...PAD); await run(40); const b1 = await ev(() => { const a = window.__snowtopia, g = a.game, e = [...g.ents.values()].map((r) => r.e).find((q) => q.p === 'bouncer'); if (!e) return null; g.me.building && g.toggleBuild(); window.__put(e.x, e.z, e.y + 1.4); let top = 0; window.__quiet(() => { for (let i = 0; i < 60; i++) { a.stepFrames(1, 1 / 30); top = Math.max(top, g.me.m.y - e.y); } }); return { top, e }; }); await shot('8-bouncer');
ok('the bouncer: boing, six metres up', b1 && b1.top > 6, b1);
const br = await ev(() => { const g = window.__snowtopia.game, s = g.L.sky[2], v = s.via; window.__put(v.x, v.z, v.top); window.__face(s.x, s.z); window.__run(20); return { say: g.prompt && g.prompt.label }; }); await press('#t-bld'); await run(12); await press('.bt-bridge'); await run(14); await shot('9-bridge'); const br1 = await ev(() => ({ ok: window.__snowtopia.game.me.building.ok, say: document.querySelector('.bb-say').textContent })); await tap(...PAD); await run(70);
const br2 = await ev(() => { const g = window.__snowtopia.game, s = g.L.sky[2]; window.__walk(s.x, s.z, 160, 0.8); window.__run(6); return { y: g.me.m.y, top: s.top, got: g.profile.data.collected.includes(s.id) }; });
ok('two stacks side by side: nothing nags, the hammer builds a bridge, and it holds', !/build|bridge/i.test(br.say || '') && br1.ok && /across/.test(br1.say) && Math.abs(br2.y - br2.top) < 0.3 && br2.got, { br, br1, br2 });
await ev(() => { window.__open(); window.__run(10); }); await press('#t-bld'); await run(12); await press('.bt-blocks'); await run(12); const bl = await ev(() => [...document.querySelectorAll('.bbt span')].map((e) => e.textContent).join()); await press('.bt-back'); await run(12); const bl2 = await ev(() => window.__snowtopia.game.me.building.piece); ok('single blocks are behind Blocks, and Back comes back', bl === 'Back,Block,Wall,Ramp,Floor' && bl2 === 'steps', { bl, bl2 });
const deep = await ev(() => { const g = window.__snowtopia.game; window.__put(g.L.npcs.find((n) => n.id === 'mayor').x + 1.5, g.L.npcs.find((n) => n.id === 'mayor').z); window.__run(10); g.pickBuild('bridge'); window.__run(20); return { ok: g.me.building.ok, say: document.querySelector('.bb-say').textContent, bad: document.querySelector('.bb-say').classList.contains('bad') }; }); ok('when it can\'t, it says why, in the bar', !deep.ok && deep.bad && deep.say.length > 8, deep);

// ---- it all clicks together: tap, tap, up on top, a bridge out over nothing, a wall square with the steps
const pieces = () => ev(() => { const g = window.__snowtopia.game; return [...g.ents.values()].map((r) => r.e).filter((e) => e.k === 'build').map((e) => ({ p: e.p, x: e.x, y: e.y, z: e.z, r: e.r || 0, a: e.a | 0 })); }), say = () => ev(() => document.querySelector('.bb-say').textContent);
await ev(() => { const g = window.__snowtopia.game; if (g.me.building) g.toggleBuild(); for (const e of [...window.__R.ents.values()]) if (e.kind === 'build') window.__R.removeEnt(e.id, 'quiet'); window.__R.removeWait = 1; window.__put(69, 84); window.__face(69 + 6, 84 + 7); window.__run(20); g.toggleBuild(); window.__run(6); g.pickBuild('steps'); window.__run(20); });
await tap(...PAD); await run(80); const k1 = await pieces(), sayOn = await say(); await tap(...PAD); await run(80); const k2 = await pieces(), top = (e, f = 0) => [e.x + Math.sin(e.r) * (e.a * (e.p === 'bridge' ? 0.6 : 0.3) - f), e.z + Math.cos(e.r) * (e.a * (e.p === 'bridge' ? 0.6 : 0.3) - f)];
ok('steps, tap again, and the next flight carries on from the last one', k1.length === 1 && k2.length === 2 && /carry on up/.test(sayOn) && Math.hypot(k2[1].x - top(k2[0])[0], k2[1].z - top(k2[0])[1]) < 0.03 && k2[1].r === k2[0].r && Math.abs(k2[1].y - k2[0].y - k2[0].a * 0.3) < 0.03, { k1, k2, sayOn });
const up = await ev(([f, t]) => { const g = window.__snowtopia.game; window.__walk(...f); window.__walk(...t, 300, 0.35); return g.me.m.y; }, [[k2[0].x, k2[0].z], top(k2[1], 0.3)]); await ev((r) => { const g = window.__snowtopia.game; g.rig.yaw = g.me.yaw = r + 0.15; if (!g.me.building) g.toggleBuild(); g.pickBuild('bridge'); window.__run(20); }, k2[1].r); await shot('10-out'); const sayOut = await say();
await tap(...PAD); await run(80); const k3 = await pieces(), legs = await ev(() => { const s = window.__snowtopia.game.batch.sets; return { leg: s.leg ? s.leg.count : 0, col: [...window.__snowtopia.game.ents.values()].filter((r) => r.leg).length }; }); const br3 = k3.find((e) => e.p === 'bridge'); await shot('11-chain');
ok('up both flights, and a bridge goes on from the top, out over nothing, with a pillar under it', up > k2[1].y + 2 && br3 && /carry on out|build across/.test(sayOut) && legs.leg === legs.col && (legs.leg === 1 || /across/.test(sayOut)), { up, sayOut, k3, legs });
const over = br3 && await ev((t) => { const g = window.__snowtopia.game; if (g.me.building) g.toggleBuild(); window.__walk(...t, 300, 0.4); return g.me.m.y; }, top(br3, 0.8)); ok('and you walk straight onto it', br3 && Math.abs(over - br3.y) < 0.4, { over, br3 });
const w1 = await ev((s) => { const g = window.__snowtopia.game, x = s.x + Math.cos(s.r) * 3.6 + Math.sin(s.r) * 1.4, z = s.z - Math.sin(s.r) * 3.6 + Math.cos(s.r) * 1.4; window.__put(x, z); g.rig.yaw = g.me.yaw = Math.atan2(-Math.cos(s.r), Math.sin(s.r)); g.rig.pitch = -0.2; g.toggleBuild(); g.pickBuild('blocks'); g.pickBuild('wall'); window.__run(24); const b = g.me.building; return { ok: b.ok, r: b.r, say: document.querySelector('.bb-say').textContent }; }, k2[0]); await shot('12-square'); await tap(...PAD); await run(40); const k4 = (await pieces()).find((e) => e.p === 'wall');
ok('a wall by the steps turns to line up with them', w1.ok && /Clicks on/.test(w1.say) && k4 && Math.abs(Math.sin((k4.r - k2[0].r) * 2)) < 0.03, { w1, k4 });

// ---- nothing cut off
for (const [w, h] of [[844, 390], [740, 300], [667, 331], [568, 320], [915, 412], [390, 844], [360, 640], [320, 568], [820, 1180]]) {
  await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(120); const bad = [];
  for (const blocks of [false, true]) { await ev((q) => { const g = window.__snowtopia.game; if (!g.me.building) g.toggleBuild(); g.pickBuild(q ? 'blocks' : 'back'); window.__run(12); }, blocks);
    bad.push(...await ev(() => { const out = [], W = innerWidth, H = innerHeight, box = (e) => e.getBoundingClientRect(), pads = [...document.querySelectorAll('#touch .pad')].map(box);
      for (const e of document.querySelectorAll('.bbar .bbt, .bbar .bbt span, .bbar .bb-x, .bbar .bb-say')) { const r = box(e); if (r.left < 0 || r.right > W + 0.5 || r.bottom > H + 0.5 || r.top < 0) out.push('off: ' + e.textContent); if (e.scrollWidth > e.clientWidth + 1 && e.clientWidth) out.push('cut: ' + e.textContent); if (e.matches('.bbt') && (r.width < 36 || r.height < 40)) out.push('small: ' + e.textContent + ' ' + (r.width | 0) + 'x' + (r.height | 0));
        if (e.matches('.bbt, .bb-x')) for (const q of pads) { const dx = Math.max(r.left - (q.left + q.width / 2), 0, q.left + q.width / 2 - r.right), dy = Math.max(r.top - (q.top + q.height / 2), 0, q.top + q.height / 2 - r.bottom); if (Math.hypot(dx, dy) < q.width / 2 - 12) out.push('under a pad: ' + e.textContent); } }
      const t = [...document.querySelectorAll('.bbt')].map(box); for (let i = 1; i < t.length; i++) if (t[i].left < t[i - 1].right - 0.5) out.push('overlap'); return out; })); }
  await shot(`fit-${w}x${h}`); ok(`everything fits at ${w} x ${h}`, !bad.length, [...new Set(bad)]);
}
// ---- in a battle: walls and blocks, nothing big
await p.setViewportSize({ width: 568, height: 320 }); await ev(() => { const a = window.__snowtopia; a.hold = false; a.startSolo('teamBattle', 4); }); await p.waitForFunction(() => window.__snowtopia.game && window.__snowtopia.game.mode.id === 'teamBattle' && window.__snowtopia.game.me && window.__snowtopia.game.me.m, null, { timeout: 40000 });
await p.waitForTimeout(1500); const war = await ev(() => { const a = window.__snowtopia, g = a.game; a.hold = true; a.stepFrames(30, 1 / 30); g.lastPiece = 'fort'; if (!g.me.building) g.toggleBuild(); a.stepFrames(8, 1 / 30); g.pickBuild('fort'); g.pickBuild('steps'); a.stepFrames(6, 1 / 30); const W = innerWidth, off = [...document.querySelectorAll('.bbar .bbt, .bbar .bb-x, .bbar .bb-say')].filter((e) => { const r = e.getBoundingClientRect(); return r.left < 0 || r.right > W + 0.5 || r.bottom > innerHeight + 0.5; }).map((e) => e.textContent); return { tiles: [...document.querySelectorAll('.bbt span')].map((e) => e.textContent).join(), piece: g.me.building && g.me.building.piece, turn: !!document.querySelector('[data-b="turn"]'), off }; }); await shot('13-battle');
ok('in a battle the bar has walls and blocks, and nothing big', war.tiles === 'Wall,Block,Ramp,Floor' && war.piece === 'wall' && war.turn && !war.off.length, war);
ok('no page errors', !errs.length, errs.slice(0, 4)); console.log(errs.length ? errs.join('\n') : 'no page errors');
await b.close(); srv.kill(); const fails = res.filter((r) => r.startsWith('FAIL')).length; console.log(fails ? `${fails} FAILED` : 'BUILD OK'); process.exit(fails ? 1 : 0);
