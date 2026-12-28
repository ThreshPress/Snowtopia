// Browser checks for the high country (v0.43), clock held and stepped, with a real thumb on the glass:
//  - over the pass on foot to Base Camp; up Mount Humbug from the bottom to the top with the real controls and the Room
//    checking every step; a shelf of loose snow drops and comes back; fall off, and the rope takes you back to your camp
//  - in at the ice canyon and through the Blue Halls: zone names, a chest, a giant humbug, out at Camp Two
//  - the bell: a button, everybody hears, the wing; jump, flip, open, and glide home over the village
//  - what it costs to draw; the map; everything on screen at three sizes. No page errors.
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
const PORT = 5270 + Math.floor(Math.random() * 50);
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
const ev = (f, q) => p.evaluate(f, q), shot = async (n) => { await ev(() => { const a = window.__snowtopia; a.stepFrames(1, 1 / 60); }); return p.screenshot({ path: path.join(OUT, 'humbug-' + n + '.png') }); };
await p.goto(`http://localhost:${PORT}/?test&solo`); await p.waitForSelector('#title', { timeout: 60000 });
await ev(() => { const a = window.__snowtopia; Object.assign(a.profile.data.tips, { gestures: 1, school: 1, tipBlock: 1, tipCounter: 1, build2: 1 }); a.profile.data.wonderDay = 99999; a.profile.data.quests = { welcome: { step: 3, n: 0, done: true, got: [] } }; });
await p.tap('#b-play');
await p.waitForFunction(() => window.__snowtopia.game && window.__snowtopia.game.me && window.__snowtopia.game.me.m && window.__snowtopia.game.transport.room, null, { timeout: 40000 }); await p.waitForTimeout(1000);
await ev(async () => {
  const a = window.__snowtopia, g = a.game, R = window.__R = g.transport.room, H = window.__H = await import('/shared/world/humbug.js'); window.__C = await import('/shared/world/caverns.js'); a.hold = true; R.mobs.thief = false; if (g.coach) { g.coach.remove && g.coach.remove(); g.coach = null; g.ui.coach = null; } a.ui.closeModal(); a.ui.closeDialog && a.ui.closeDialog(); document.body.classList.remove('newbie'); R.dayOffset = g.dayOffset = 210;
  window.__me = () => R.players.get(g.me.id); window.__cor = 0; const oc = g.on_cor; g.on_cor = function (m) { window.__cor++; (window.__cors ||= []).push([m.p, [g.me.m.x, g.me.m.y, g.me.m.z].map((v) => +v.toFixed(1)), g.me.anim]); return oc.call(this, m); };
  window.__put = (x, z, y) => { const Y = y ?? g.world.T.heightAt(x, z); for (const m of [window.__me().m, g.me.m]) { m.x = x; m.y = Y; m.z = z; m.vx = m.vy = m.vz = 0; } window.__me().allowT = 2; window.__me().lastStateT = R.time; };
  window.__quiet = (fn) => { const r = a.render; a.render = () => {}; try { return fn(); } finally { a.render = r; } }; window.__run = (n) => window.__quiet(() => a.stepFrames(n, 1 / 60));
  // run and jump from spot to spot like somebody with two thumbs: look at it, push the stick, swipe up at the edge, again if it's far
  window.__go = (list, max = 16) => window.__quiet(() => {
    const m = () => g.me.m, W = g.world, cor0 = window.__cor; // (only what the Room puts right on the way counts: not being set down somewhere by this test)
    for (const to of list) {
      const r = to.r || 0.9; let done = false;
      for (let k = 0; k < max * 60; k++) {
        const s = m(), dx = to.x - s.x, dz = to.z - s.z, d = Math.hypot(dx, dz), ty = to.c ? to.c.y1 : to.y ?? W.groundAt(to.x, to.z, 1e4, 0.2).y; if (d < r && s.grounded && Math.abs(s.y - ty) < 0.7) { done = true; break; }
        const ux = dx / (d || 1), uz = dz / (d || 1); g.rig.yaw = Math.atan2(ux, uz); g.rig.pitch = -0.1; g.lastLookT = 1e9; let go = 1, j = false;
        if (s.grounded) { if ((to.c && ty - s.y > 1.5 && d < 7) || (s.groundCol && s.groundCol.bob && ty - s.y > 1.8)) go = 0; else { const gr = (q, h) => W.groundAt(s.x + ux * q, s.z + uz * q, s.y + h, 0.1).y; if ((gr(0.55, 0.1) < s.y - 0.7 && gr(1.1, 0.1) < s.y - 0.7) || gr(1, 3.4) > s.y + 0.6 || (ty > s.y + 0.7 && d < 3.6)) j = true; } } else if (s.jumps < 2 && s.vy < 1.2 && (ty > s.y - 0.5 || d > 3.4)) j = true;
        if (!s.grounded && d < 0.35) go = 0; else if (!s.grounded && d < 1.4) go = 0.6;
        g.input.touchMove[0] = 0; g.input.touchMove[1] = go; if (j) g.input.press('jump'); a.stepFrames(1, 1 / 60);
      }
      if (!done) { g.input.touchMove[1] = 0; return { stuck: to.n || [to.x, to.z], at: [m().x, m().y, m().z].map((v) => +v.toFixed(1)) }; }
    }
    g.input.touchMove[1] = 0; a.stepFrames(4, 1 / 60); window.__bad = (window.__bad || 0) + window.__cor - cor0; return 'there';
  });
  window.__road = (...q) => q.map((n) => { const [x, z] = H.onHumbug(n); return { x, z, r: 1.4, n: 'road ' + n }; });
  window.__holds = (a0, a1) => H.CLIMB.filter((c) => c.a > a0 && c.a < a1).map((c) => { const [x, z] = H.climbSpot(c); return { x, z, y: c.y, n: c.t + c.a, ...(c.t === 'slab' ? { c: g.world.bobs.find((q) => Math.hypot(q.x - x, q.z - z) < 0.1) } : {}) }; });
  window.__words = () => [...document.querySelectorAll('.toast, .banner, .news')].map((t) => t.textContent.trim()).filter(Boolean).join(' | ');
  window.__off = () => { const out = []; for (const e of document.querySelectorAll('.prompt:not(.hidden), .banner, .news, .toast, .wp')) { const r = e.getBoundingClientRect(); if (r.width && (r.left < -1 || r.right > innerWidth + 1 || r.top < -1 || r.bottom > innerHeight + 1)) out.push(e.className + ': ' + e.textContent.slice(0, 30)); } return out; };
});
const has = (k) => ev((k) => window.__snowtopia.game.profile.data.collected.includes(k), k), run = (n) => ev((n) => window.__run(n), n);
const tapPrompt = async () => { const r = await ev(() => { const e = document.querySelector('.prompt:not(.hidden)'); if (!e) return null; const q = e.getBoundingClientRect(); return [q.left + q.width / 2, q.top + q.height / 2, e.textContent]; }); if (r) { await T('touchStart', [[r[0], r[1], 1]]); await T('touchEnd', []); await p.waitForTimeout(90); } return r && r[2]; };

// ---- over the pass
await ev(() => { window.__put(-8, -134); window.__run(10); }); const pass = await ev(() => window.__go([{ x: -9, z: -147 }, { x: -13, z: -156 }, { x: -12, z: -165 }, { x: -14, z: -176, r: 1.6 }].map((q) => ({ r: 1.2, ...q })))); await run(40);
const w0 = await ev(() => window.__words()); await shot('1-base'); ok('over the pass on foot, along the flags, to Base Camp', pass === 'there' && await has('hb_base') && /Base Camp/.test(w0), { pass, w0 });

// ---- the climb, all of it, with the real controls
const c1 = await ev(() => window.__go([...window.__road(-28, -14, 0, 14, 24), ...window.__holds(28, 31), ...window.__road(38, 52, 65), ...window.__holds(71, 89), ...window.__road(96, 109)])); await run(20); await shot('2-camp-one'); ok('up the road, over the Gap Teeth, Camp One', c1 === 'there' && await has('hb_c1'), c1);
// fall off
await ev(() => { const g = window.__snowtopia.game, H = window.__H, [x, z] = H.onHumbug(109, 12); g.rig.yaw = Math.atan2(x - g.me.m.x, z - g.me.m.z); g.input.touchMove[1] = 1; window.__run(70); g.input.touchMove[1] = 0; window.__run(150); }); const f0 = await tapPrompt(); await run(30); const f1 = await ev(() => { const m = window.__snowtopia.game.me.m, c = window.__H.CAMPS[1]; return Math.hypot(m.x - c.x, m.z - c.z) + Math.abs(m.y - 51); }); ok('fall off, and there\'s a rope back up to Camp One', /Back up to Camp One/.test(f0 || '') && f1 < 2.5, { f0, f1 });
const quiet = await ev(() => { const g = window.__snowtopia.game, [x, z] = window.__H.onHumbug(40); window.__put(x, z); window.__run(1100); const s = g.prompt && g.prompt.label; const c = window.__H.CAMPS[1]; window.__put(c.x, c.z); window.__run(20); return s; }); ok('but it doesn\'t follow you about', !/Back up/.test(quiet || ''), quiet);
const c2 = await ev(() => { const g = window.__snowtopia.game, H = window.__H, r = window.__go([...window.__road(122), ...window.__holds(126, 161), ...window.__road(168, 178)]); if (r !== 'there') return r; const [x, z] = H.onHumbug(H.BLOW.a); window.__go([{ x, z, r: 0.4 }], 2); window.__run(400); return g.me.m.y; }); ok('Gerald\'s Planks, and the Blowhole throws you up to the next shelf', typeof c2 === 'number' && Math.abs(c2 - 67.4) < 0.6, c2);
const c2b = await ev(() => window.__go(window.__road(212, 226))); await run(20); ok('Camp Two', c2b === 'there' && await has('hb_c2'), c2b);
// a shelf of loose snow
const cr = await ev(() => { const g = window.__snowtopia.game, q = g.peak.crumbs[1]; window.__put(q.c.x, q.c.z, q.c.y1 + 0.02); window.__run(30); const shake = q.t > 0 && g.me.m.grounded; window.__run(60); const fell = g.me.m.y < q.c.y1 - 1.5 && !q.n.visible; window.__run(260); return { shake, fell, back: q.gone === 0 && q.n.visible && g.world.groundAt(q.c.x, q.c.z, q.c.y1 + 0.2).col === q.c }; }); ok('a shelf of loose snow shakes, drops, and comes back', cr.shake && cr.fell && cr.back, cr);
await ev(() => { const [x, z] = window.__H.onHumbug(242); window.__put(x, z); window.__run(6); }); const c3 = await ev(() => window.__go([...window.__holds(246, 282), ...window.__road(288, 299), ...window.__holds(303, 314), ...window.__road(323, 346, 372)])); await shot('3-balcony'); ok('across the Crumbles, up to the Balcony', c3 === 'there', c3);
const c4 = await ev(() => window.__go([...window.__road(394), ...window.__holds(401, 433), ...window.__road(444, 455, 466)])); await run(20); await shot('4-camp-three'); ok('the Breathing Stones, Camp Three', c4 === 'there' && await has('hb_c3'), c4);
const c5 = await ev(() => window.__go([...window.__road(484, 495), ...window.__holds(501, 530), ...window.__road(541, 550, 570, 583), ...window.__holds(590, 622), ...window.__road(632, 645, 668), ...window.__holds(680, 800), { x: window.__H.SUMMIT.x, z: window.__H.SUMMIT.z, r: 2 }])); const cor = await ev(() => window.__bad), cors = await ev(() => window.__cors); ok('the Organ Pipes, the last planks, the ledges, the TOP, and the Room never had to put you back', c5 === 'there' && cor === 0, { c5, cor, cors });
const sum = await ev(() => { const a = window.__snowtopia, g = a.game; g.rig.yaw = g.me.yaw = 0; g.rig.pitch = -0.16; a.stepFrames(20, 1 / 30); return { ...a.renderer.stats, fog: g.env.fogDensity }; }); await shot('5-top'); ok('and the whole of Snowtopia below you, for about what the plaza costs to draw', sum.tris < 555000 && sum.calls < 375, sum); console.log('     from the top: ' + sum.calls + ' calls, ' + sum.tris + ' triangles');

// ---- the bell and the wing
await ev(() => { const H = window.__H; window.__put(H.SUMMIT.bell[0] + 0.4, H.SUMMIT.bell[1] + 1.7); window.__run(12); }); const bl = await tapPrompt(); await run(20); const w1 = await ev(() => window.__words()); await shot('6-bell'); ok('ring the bell: the banner, and the wing is yours', /Ring the bell/.test(bl || '') && /top of Mount Humbug/i.test(w1) && await has('glider') && await has('hb_top'), { bl, w1 });
await ev(() => { window.__put(window.__H.SUMMIT.x, window.__H.SUMMIT.z - 1); const g = window.__snowtopia.game; g.rig.yaw = g.me.yaw = 0.05; window.__run(4); window.__cor = 0; });
const pad = await ev(() => { const e = [...document.querySelectorAll('#touch .pad')].map((q) => q.getBoundingClientRect()).sort((q, r) => r.left - q.left)[0]; return [e.left + e.width / 2, e.top + e.height / 2]; }), swipe = async () => { await T('touchStart', [[pad[0], pad[1], 2]]); await T('touchMove', [[pad[0], pad[1] - 30, 2]]); await T('touchMove', [[pad[0], pad[1] - 62, 2]]); await T('touchEnd', []); await p.waitForTimeout(80); };
await ev(() => { window.__snowtopia.game.input.touchMove[1] = 1; window.__run(14); }); await swipe(); await run(16); await swipe(); await run(16); await swipe(); await run(16); const g1 = await ev(() => { const g = window.__snowtopia.game, m = g.me.m; return { glide: m.glide, y: m.y, wing: !!g.me.view.wingN }; }); ok('swipe up, swipe up, swipe up: the wing opens', g1.glide && g1.wing, g1);
const g2 = await ev(() => { const a = window.__snowtopia, g = a.game; let most = 0; for (let k = 0; k < 9; k++) { window.__run(90); a.stepFrames(1, 1 / 60); most = Math.max(most, a.renderer.stats.tris); } return { z: g.me.m.z, y: g.me.m.y, glide: g.me.m.glide, most, cor: window.__cor }; }); await shot('7-glide'); ok('and off you go over the village, with the Room happy and the picture affordable', g2.glide && g2.z > -110 && g2.y > 50 && g2.most < 590000 && g2.cor === 0, g2);
const g3 = await ev(() => { const g = window.__snowtopia.game; let n = 0; while (!g.me.m.grounded && n++ < 60) window.__run(60); g.input.touchMove[1] = 0; window.__run(20); return { down: g.me.m.grounded, folded: !g.me.m.glide && !g.me.view.wingN, z: g.me.m.z, stat: g.profile.data.life ? g.profile.data.life.glide : null }; }); ok('it folds away when you land', g3.down && g3.folded, g3);

// ---- the Blue Halls
await ev(() => { window.__snowtopia.game.profile.data.collected = window.__snowtopia.game.profile.data.collected.filter((k) => k !== 'hb_c2'); window.__put(-57, -190); window.__run(10); }); const i0 = await ev(() => window.__go([[-70, -208], [-64, -226], [-68, -237.5]].map(([x, z]) => ({ x, z, r: 1.5 })))); await ev(() => { const g = window.__snowtopia.game; g.rig.yaw = Math.PI; g.input.touchMove[1] = 1; window.__run(60); g.input.touchMove[1] = 0; window.__run(40); });
const i1 = await ev(() => { const g = window.__snowtopia.game; return { in: g.peak.inside, y: g.me.m.y, words: window.__words(), zone: document.body.textContent.includes('The Blue Door') }; }); await shot('8-door'); ok('walk into the ice at the end of the canyon and you\'re in the Blue Halls', i0 === 'there' && i1.in && i1.zone, { i0, i1 });
const K = (x, z, r = 1.1) => ({ x, z, r }), floor = (list) => ev((l) => { const c = window.__C.getCave(); return window.__go(l.map((q) => ({ ...q, y: q.y ?? c.floorAt(q.x, q.z) }))); }, list);
const i2 = await floor([K(-66, -257), K(-61, -266), K(-56, -270, 1.5), K(-50, -276, 2)]); const st = await ev(() => { const a = window.__snowtopia; window.__snowtopia.game.rig.yaw = 2.4; a.stepFrames(20, 1 / 30); return { ...a.renderer.stats, halls: a.profile.data.halls }; }); await shot('9-hall'); ok('the Hall of Columns, and cheap to draw', i2 === 'there' && st.tris < 130000 && st.halls.includes('hall'), { i2, st });
const i3 = await floor([K(-61, -280.5), K(-66, -281.8), K(-70, -283.3), K(-73.6, -284.7), { x: -80, z: -287, y: 1327.5, r: 1.6 }]); await ev(() => window.__run(100)); const i3b = await ev(() => { const g = window.__snowtopia.game, C = window.__C; const q = g.world_view.chests.get('c_leap'); window.__go([{ x: q.c.x + 1.3, z: q.c.z, r: 0.9, y: q.c.y }], 4); window.__run(40); return { open: q.open, shown: q.n.parent === g.peak.root && !!C }; }); await shot('10-leap'); ok('leap into the hole, and the chest at the bottom opens', i3 === 'there' && i3b.open && i3b.shown, { i3, i3b });
const i4 = await ev(() => { const C = window.__C, W = window.__snowtopia.game.world, q = (k) => { const v = C.INSIDE[k]; return { x: v.x, z: v.z, y: v.y + C.CAVE_UP, n: v.t + k, ...(v.bob ? { c: W.bobs.find((o) => Math.hypot(o.x - v.x, o.z - v.z) < 0.1 && o.y1 > 900) } : {}) }; }; return window.__go([7, 8, 9, 10].map(q).concat([{ x: -73.5, z: -284.6, y: 1338, r: 1.3 }])); }); ok('and back out up the columns', i4 === 'there', i4);
await floor([K(-70, -283.3), K(-66, -281.8), K(-61, -280.5), K(-50, -278, 2)]); const i5 = await floor([K(-38, -280, 1.5), K(-30, -285), K(-24, -289, 1.5), K(-23.6, -284.8), K(-16, -286, 1.5), K(-9, -274), K(-3, -265)]); const i6 = await ev(() => { const C = window.__C, W = window.__snowtopia.game.world, q = (k) => { const v = C.INSIDE[k]; return { x: v.x, z: v.z, y: v.y + C.CAVE_UP, n: v.t + k, ...(v.bob ? { c: W.bobs.find((o) => Math.hypot(o.x - v.x, o.z - v.z) < 0.1 && o.y1 > 900) } : {}) }; }; return window.__go([14, 15, 16, 17, 18, 19, 20].map(q).concat([{ x: C.MOUTHS.high.in[0], z: C.MOUTHS.high.in[2], y: C.MOUTHS.high.in[1] + C.CAVE_UP, r: 1 }])); }); await shot('11-daylight');
await ev(() => { const g = window.__snowtopia.game; g.rig.yaw = window.__C.MOUTHS.high.inYaw + Math.PI; g.input.touchMove[1] = 1; window.__run(70); g.input.touchMove[1] = 0; window.__run(40); }); const i7 = await ev(() => ({ in: window.__snowtopia.game.peak.inside, y: window.__snowtopia.game.me.m.y })); await shot('12-out'); ok('through the Crystal Garden (a giant humbug on the way), up the Chimney, and out half way up the mountain', i5 === 'there' && i6 === 'there' && !i7.in && Math.abs(i7.y - 67.5) < 1 && await has('hb11') && await has('hb12'), { i5, i6, i7 });

// ---- everything on the screen, at three sizes; the map
for (const [w, h] of [[844, 390], [740, 300], [390, 844]]) { await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(150); await ev(() => { const g = window.__snowtopia.game, H = window.__H; g.on_peak({ k: 'camp', c: 'c2' }); g.on_peak({ k: 'bell', id: g.me.id, first: 1 }); window.__put(H.SUMMIT.bell[0] + 0.4, H.SUMMIT.bell[1] + 1.7); window.__run(20); }); await p.waitForTimeout(900); const off = await ev(() => window.__off()); await shot(`13-${w}x${h}`); ok(`nothing off the edge at ${w}x${h}`, !off.length, off); await run(500); }
await p.setViewportSize({ width: 844, height: 390 }); await ev(() => { const g = window.__snowtopia.game; g.ui.toggleMap ? g.ui.toggleMap(g) : g.ui.openMap ? g.ui.openMap(g) : g.toggleMap && g.toggleMap(); }); await p.waitForTimeout(700); await p.screenshot({ path: path.join(OUT, 'humbug-14-map.png') });
ok('no page errors', !errs.length, errs.slice(0, 4)); console.log(errs.length ? errs.join('\n') : 'no page errors');
await b.close(); srv.kill(); const fails = res.filter((r) => r.startsWith('FAIL')).length; console.log(fails ? `${fails} FAILED` : 'HUMBUG OK'); process.exit(fails ? 1 : 0);
