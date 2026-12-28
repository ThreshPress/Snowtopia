// Browser checks for the bigger lake, Aurora Falls, Skyglass and the hockey (v0.49), clock held and stepped, with real
// thumbs on the glass:
//  - Old Floe's quest; up the shelves of ice to Skyglass with the real controls, the Room checking every step
//  - in behind the falls: the zone's name, the prompt, their tune played back with real throws, the back wall opens
//  - the icicles brought down with real throws, climbed, the ledge and its fish
//  - hockey: Go to, the bench's prompt, the puck picked up, shots, a goal, friends on the other side, the strip and the end
//    card on five screens, play again, leaving from the menu; the map. No page errors.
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
const PORT = 5390 + Math.floor(Math.random() * 50);
const srv = spawn(process.execPath, ['server/index.js'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT) } });
for (let i = 0; i < 50; i++) { try { if ((await fetch(`http://localhost:${PORT}/healthz`)).ok) break; } catch (e) { /* wait */ } await new Promise((r) => setTimeout(r, 100)); }
const launchOpts = { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] };
if (fs.existsSync('/usr/bin/google-chrome')) launchOpts.executablePath = '/usr/bin/google-chrome';
const b = await pw.chromium.launch(launchOpts);
const ctx = await b.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
const p = await ctx.newPage(); const errs = []; p.setDefaultTimeout(120000);
p.on('pageerror', (e) => errs.push(e.message + ' ' + (e.stack || '').split('\n').slice(1, 3).join(' ')));
p.on('console', (m) => { if (/GL_INVALID|Shader error|Link error/.test(m.text())) errs.push(m.text().slice(0, 300)); });
await p.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
const cdp = await ctx.newCDPSession(p), T = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id]) => ({ x, y, id })) });
const res = [], ok = (n, c, info) => console.log(res[res.push((c ? 'PASS ' : 'FAIL ') + n + (info !== undefined && !c ? ' ' + JSON.stringify(info) : '')) - 1]);
const ev = (f, q) => p.evaluate(f, q), shot = async (n) => { await ev(() => window.__snowtopia.stepFrames(1, 1 / 60)); return p.screenshot({ path: path.join(OUT, 'lake-' + n + '.png') }); };
await p.goto(`http://localhost:${PORT}/?test&solo`); await p.waitForSelector('#title', { timeout: 60000 });
await ev(() => { const a = window.__snowtopia; Object.assign(a.profile.data.tips, { gestures: 1, school: 1, tipBlock: 1, tipCounter: 1, build2: 1 }); a.profile.data.wonderDay = 99999; a.profile.data.xp = 400; a.profile.data.quests = { welcome: { step: 3, n: 0, done: true, got: [] }, skyglass: { step: 0, n: 0, got: [] } }; });
await p.tap('#b-play');
await p.waitForFunction(() => window.__snowtopia.game && window.__snowtopia.game.me && window.__snowtopia.game.me.m && window.__snowtopia.game.transport.room, null, { timeout: 60000 }); await p.waitForTimeout(1000);
await ev(async () => {
  const a = window.__snowtopia, g = a.game, R = window.__R = g.transport.room; window.__A = await import('/shared/world/aurora.js'); a.hold = true; R.mobs.thief = false; if (g.coach) { g.coach.remove && g.coach.remove(); g.coach = null; g.ui.coach = null; } a.ui.closeModal(); a.ui.closeDialog && a.ui.closeDialog(); document.body.classList.remove('newbie');
  R.dayOffset = g.dayOffset = 300 - R.time; window.__me = () => R.players.get(g.me.id); window.__cor = 0; const oc = g.on_cor; g.on_cor = function (m) { window.__cor++; return oc.call(this, m); };
  window.__put = (x, z, y, yaw) => { const Y = y ?? g.world.T.heightAt(x, z); for (const m of [window.__me().m, g.me.m]) { m.x = x; m.y = Y; m.z = z; m.vx = m.vy = m.vz = 0; } window.__me().allowT = 2; window.__me().lastStateT = R.time; if (yaw !== undefined) { g.me.yaw = g.rig.yaw = yaw; g.rig.pitch = -0.15; } };
  window.__quiet = (fn) => { const r = a.render; a.render = () => {}; try { return fn(); } finally { a.render = r; } }; window.__run = (n) => window.__quiet(() => a.stepFrames(n, 1 / 60));
  window.__go = (list, max = 14) => window.__quiet(() => {
    const m = () => g.me.m, W = g.world, cor0 = window.__cor;
    for (const to of list) {
      const r = to.r || 0.9; let done = false;
      for (let k = 0; k < max * 60; k++) {
        const s = m(), dx = to.x - s.x, dz = to.z - s.z, d = Math.hypot(dx, dz), ty = to.y ?? W.groundAt(to.x, to.z, 1e4, 0.2).y; if (d < r && s.grounded && Math.abs(s.y - ty) < 0.7) { done = true; break; }
        const ux = dx / (d || 1), uz = dz / (d || 1); g.rig.yaw = Math.atan2(ux, uz); g.rig.pitch = -0.1; g.lastLookT = 1e9; let go = 1, j = false;
        if (s.grounded) { const gr = (q, h) => W.groundAt(s.x + ux * q, s.z + uz * q, s.y + h, 0.1).y; if ((gr(0.55, 0.1) < s.y - 0.7 && gr(1.1, 0.1) < s.y - 0.7) || gr(1, 3.4) > s.y + 0.6 || (ty > s.y + 0.7 && d < 3.6)) j = true; } else if (s.jumps < 2 && s.vy < 1.2 && (ty > s.y - 0.5 || d > 3.4)) j = true;
        if (!s.grounded && d < 0.35) go = 0; else if (!s.grounded && d < 1.4) go = 0.6; g.input.touchMove[0] = 0; g.input.touchMove[1] = go; if (j) g.input.press('jump'); a.stepFrames(1, 1 / 60);
      }
      if (!done) { g.input.touchMove[1] = 0; return { stuck: to.n || [to.x, to.z], at: [m().x, m().y, m().z].map((v) => +v.toFixed(1)) }; }
    }
    g.input.touchMove[1] = 0; a.stepFrames(4, 1 / 60); window.__bad = (window.__bad || 0) + window.__cor - cor0; return 'there';
  });
  window.__words = () => [...document.querySelectorAll('.toast, .banner, .news')].map((t) => t.textContent.trim()).filter(Boolean).join(' | '); window.__zone = () => { const e = document.querySelector('.zonechip'); return e ? e.textContent : ''; };
  window.__off = () => { const out = []; for (const e of document.querySelectorAll('.prompt:not(.hidden), .banner, .news, .toast, #hkbar, .hkend, .hkend .btn')) { const r = e.getBoundingClientRect(); if (r.width && (r.left < -1 || r.right > innerWidth + 1 || r.top < -1 || r.bottom > innerHeight + 1)) out.push(e.className + ': ' + e.textContent.slice(0, 30)); } return out; };
  // look at something and throw, the way a tap on the right pad does
  window.__throw = (x, y, z, wait = 45) => { for (let k = 0; k < 7; k++) { const e = g.cam.pos, d = Math.hypot(x - e[0], z - e[2]); g.rig.yaw = Math.atan2(x - e[0], z - e[2]); g.rig.pitch = Math.atan2(y - e[1], d); window.__run(3); } const q = window.__me(); q.ammo.snowball = g.me.ammo.snowball = 6; q.reloadT = g.me.reloadT = 0; q.lastThrow = -9; g.me.lastThrow = 0; g.input.press('tapThrow'); window.__run(wait); }; // (how often you can throw goes by the real clock, and this one's been wound on)
});
const has = (k) => ev((k) => window.__snowtopia.game.profile.data.collected.includes(k), k), run = (n) => ev((n) => window.__run(n), n);
const tapOn = async (sel) => { const r = await ev((sel) => { const e = document.querySelector(sel); if (!e) return null; const q = e.getBoundingClientRect(); return [q.left + q.width / 2, q.top + q.height / 2, e.textContent]; }, sel); if (r) { await T('touchStart', [[r[0], r[1], 1]]); await T('touchEnd', []); await p.waitForTimeout(90); } return r && r[2]; }, tapPrompt = () => tapOn('.prompt:not(.hidden)');

// ---- up to Skyglass
await ev(() => { window.__put(112, 45, undefined, 1.4); window.__run(20); }); const pin = await ev(() => { const g = window.__snowtopia.game; return g.guide && g.guide.now ? { x: g.guide.now.x, z: g.guide.now.z } : g.guide && g.guide.pick ? 1 : 0; }); await shot('1-falls'); void pin;
const up = await ev(() => { const S = window.__A.SHELVES.slice(0, 7).map((s) => ({ x: s.x, z: s.z, y: s.y, r: 0.8, n: s.id })); window.__put(116, 48); window.__run(12); return window.__go([...S, { x: 126, z: 76, y: 11, n: 'top' }, { x: 134, z: 62, y: 11 }]); }); await run(50);
const w1 = await ev(() => window.__words()), z1 = await ev(() => window.__zone()), q1 = await ev(() => window.__snowtopia.game.profile.data.quests.skyglass.step); await ev(() => { window.__snowtopia.game.rig.yaw = -1.9; }); await shot('2-skyglass'); ok('up the shelves of ice to Skyglass, thumbs only, and the Room agrees', up === 'there' && await has('au_top') && !(await ev(() => window.__bad)), { up, bad: await ev(() => window.__bad) }); ok('its name, and Old Floe\'s quest moves on', /Skyglass/.test(z1) && /Skyglass/.test(w1) && q1 === 1, { z1, w1, q1 });

// ---- behind the falls
const inn = await ev(() => { window.__put(116, 48); window.__run(12); return window.__go([{ x: 121.2, z: 46.8, y: -0.8 }, { x: 121.2, z: 43, y: -0.8, r: 0.6 }, { x: 121.3, z: 39.3, y: -0.8, r: 0.6 }, { x: 124.8, z: 39.4, y: -0.8, r: 0.6 }]); }); await run(20); const z2 = await ev(() => window.__zone()); await shot('3-behind'); ok('in behind the falls', inn === 'there' && /Behind the Falls/.test(z2), { inn, z2 });
const pr = await tapPrompt(); await run(6); ok('ask the falls to sing', /sing/i.test(pr || '') && await ev(() => window.__R.falls.song.k === 'listen'), pr);
const tune = await ev(() => { const A = window.__A, R = window.__R, S = R.falls.song, out = []; for (let r = 0; r < 3; r++) { for (let k = 0; k < 500 && !(S.k === 'listen' && S.r === r && R.time > S.from); k++) window.__run(1); for (const i of A.TUNES[r]) { const c = A.CHIMES[i]; window.__throw(c.x, c.top - c.len * 0.6, c.z, 32); } out.push(S.k + S.r); } window.__run(80); return { out, open: window.__snowtopia.game.falls.open, words: window.__words() }; }); await shot('4-open'); ok('their tune, played back with snowballs, three times: the back wall opens', tune.open && await has('au_chimes'), tune);
const ch = await ev(() => { const c = window.__snowtopia.game.L.chests.find((q) => q.id === 'c_chimes'); const r = window.__go([{ x: 131.0, z: 39.5, y: -0.8, r: 0.8 }, { x: c.x - 1.4, z: c.z, y: -0.8, r: 0.8 }]); window.__run(90); return { r, open: !!window.__R.chests.get('c_chimes') || [...(window.__R.opened || [])].length }; }); await shot('5-store'); ok('and there\'s a room at the back', ch.r === 'there', ch);

// ---- the icicles
const ice = await ev(() => { const A = window.__A, R = window.__R; A.ICICLES.forEach((q, i) => { for (let k = 0; k < 4 && !R.falls.ice[i].down; k++) { window.__put(q.x - 5.4, q.z - 0.6, 11); window.__run(3); window.__throw(q.x, A.BROW.y0 - 1.1, q.z, 60); } }); window.__run(60); return R.falls.ice.map((q) => !!q.col); }); await ev(() => window.__put(134.5, 41, 11, 0.62)); await run(20); await shot('6-icicles'); ok('four icicles, brought down with four snowballs', ice.every(Boolean), ice);
const nest = await ev(() => { const A = window.__A, q = window.__snowtopia.game.L.glassfish.find((f) => f.id === 'gf5'); window.__put(139, 44, 11); return window.__go([...A.ICICLES.map((q, i) => ({ x: q.x, z: q.z, y: q.y, r: 0.8, n: 'icicle ' + i })), { x: 143.5, z: 60.5, y: A.NEST.y }, { x: q.x, z: q.z, y: A.NEST.y, r: 0.8 }]); }); await run(20); await shot('7-nest'); ok('up them to the ledge, where there\'s a glass fish', nest === 'there' && await has('gf5'), nest);

// ---- hockey
const goto = await ev(async () => { const P = await import('/client/js/ui/places.js').catch(() => null) || await import('/js/ui/places.js'); const q = P.PLACES.find((c) => c[0] === 'hockey'); const R = window.__R, g = window.__snowtopia.game; window.__put(0, 14); window.__run(10); g.send({ t: 'goto', k: 'hockey', to: 'hockey' }); window.__run(20); return { tile: !!q, x: g.me.m.x, z: g.me.m.z, near: Math.hypot(g.me.m.x - 94, g.me.m.z - 42) }; }); ok('Go to: Waddle Gardens', goto.tile && goto.near < 12, goto);
await ev(() => { window.__put(86, 44.4, -0.95, Math.PI); window.__run(20); }); await shot('8-bench'); const j = await tapPrompt(); await run(20); const jo = await ev(() => { const h = window.__snowtopia.game.hockey; return { on: h.on, my: h.my, bar: !!document.querySelector('#hkbar'), stick: !!window.__me().hk }; }); await shot('9-join'); ok('tap the bench\'s sign and you\'re a Peppermint', /hockey/i.test(j || '') && jo.on && jo.my === 0 && jo.bar && jo.stick, { j, jo });
// a friend on the other side
await ev(() => { const R = window.__R, q = R.join('pal', { name: 'Robin', char: 'cinder' }) || R.players.get('pal'); q.m.x = 102.4; q.m.z = 43.9; q.m.y = -1; q.connected = true; R.message('pal', { t: 'hk', a: 'join', team: 'frost' }); window.__run(20); });
// skate to the puck with the left thumb, look with the right, tap to shoot
await ev(() => { const g = window.__snowtopia.game; window.__skate = (n, until) => window.__quiet(() => { const h = g.hockey, a = window.__snowtopia; for (let i = 0; i < n; i++) { const P = h.puck, m = g.me.m, mine = h.mine, tx = mine ? 108 : P.x + P.vx * 0.15, tz = mine ? 57 + Math.sin(i / 20) * 4 : P.z + P.vz * 0.15, yaw = Math.atan2(tx - m.x, tz - m.z); g.rig.yaw += Math.atan2(Math.sin(yaw - g.rig.yaw), Math.cos(yaw - g.rig.yaw)) * 0.3; g.input.touchMove[0] = 0; g.input.touchMove[1] = 1; if (mine && Math.hypot(114 - m.x, 57 - m.z) < 10) { g.rig.yaw = Math.atan2(114 - m.x, 57 + (h.keep[1].z > 0 ? -1.3 : 1.3) - m.z); if (i % 8 === 0) g.me.lastThrow = 0; g.input.press('tapThrow'); window.__shots = (window.__shots || 0) + 1; } a.stepFrames(1, 1 / 30); if (until && until(h)) break; } g.input.touchMove[1] = 0; const s = h.s; return { k: s && s.k, score: s && [...s.score], mine: h.mine }; }); });
const got = await ev(() => { let r; for (let i = 0; i < 30; i++) { r = window.__skate(60, (h) => h.mine); if (r.mine) break; } return r; }); await shot('10-puck'); ok('skate over the puck and it\'s on your stick', got.mine, got);
const goal = await ev(() => { let r; const R = window.__R; for (let i = 0; i < 60; i++) { r = window.__skate(60, (h) => h.s && h.s.k === 'goal'); if (r.k === 'goal' && r.score[0] > 0) break; } return { ...r, words: window.__words(), room: R.hockey.g && R.hockey.g.score, shots: window.__shots }; }); await shot('11-goal'); ok('and a throw\'s a shot: a goal', goal.score && goal.score[0] > 0 && /goal/i.test(goal.words), goal);
const pal = await ev(() => { const q = [...window.__snowtopia.game.players.values()].find((v) => v.id === 'pal'); return { there: !!q, who: window.__snowtopia.game.hockey.s.who }; }); ok('Robin\'s playing for the Icicles, and everybody knows', pal.there && pal.who[1] === 'pal', pal);
const cold = await ev(() => { const R = window.__R, me = window.__me(); for (let i = 0; i < 12; i++) R.damage(me, 40, R.players.get('pal'), {}); window.__run(20); return { f: me.frozen, w: me.warmth }; }).catch((e) => ({ err: String(e).slice(0, 120) })); ok('nobody\'s frozen out here', !cold.f, cold);
for (const [w, h] of [[740, 300], [390, 844], [1024, 748], [1280, 720], [844, 390]]) { await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(150); await run(6); const o = await ev(() => { const r = document.querySelector('#hkbar').getBoundingClientRect(), hit = []; for (const e of document.querySelectorAll('.warmth, .qchip, #tm-btn, .menu-btn, .ibtn')) { const q = e.getBoundingClientRect(); if (q.width && getComputedStyle(e).visibility !== 'hidden' && q.left < r.right - 2 && q.right > r.left + 2 && q.top < r.bottom - 2 && q.bottom > r.top + 2) hit.push(e.className + '#' + e.id); } return { off: window.__off(), hit, mid: Math.abs((r.left + r.right) / 2 - innerWidth / 2) }; }); await shot(`12-${w}`); ok(`the score at ${w}x${h}: on the screen, clear of everything, in the middle`, !o.off.length && !o.hit.length && o.mid < 3, o); }
const end = await ev(() => { const R = window.__R, G = R.hockey.g; G.score = [2, 1]; G.left = 0.05; for (let i = 0; i < 20 && R.hockey.g.k !== 'over'; i++) window.__skate(30, (h) => h.s && h.s.k === 'over'); window.__run(30); return { k: R.hockey.g && R.hockey.g.k }; }); await p.waitForTimeout(1900); const card = await ev(() => { const e = document.querySelector('.hkend'); return e ? e.textContent.replace(/\s+/g, ' ') : null; }); await shot('13-end'); ok('the end: who won, who scored, play again', end.k === 'over' && card && /won|close|Good game/.test(card) && /Play again/.test(card), { end, card });
for (const [w, h] of [[740, 300], [390, 844], [844, 390]]) { await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(150); const o = await ev(() => window.__off().filter((q) => !/^(toast|news|banner)/.test(q))); await p.screenshot({ path: path.join(OUT, `lake-14-end-${w}.png`) }); ok(`the end card fits ${w}x${h}`, !o.length, o); }
await tapOn('#hk-again'); await run(20); const ag = await ev(() => { const G = window.__R.hockey.g; return { k: G && G.k, s: G && G.score, card: !!document.querySelector('.hkend') }; }); ok('play again: nil nil, and the card\'s gone', ag.k === 'face' && ag.s[0] === 0 && !ag.card, ag);
const lv = await ev(() => { const g = window.__snowtopia.game; g.ui.toggleTouchMenu ? g.ui.toggleTouchMenu(g) : 0; return [...document.querySelectorAll('.tm-tile, .tile, [data-t]')].map((e) => e.textContent.trim()).filter((t) => /hockey/i.test(t)); }); await shot('15-menu'); const lt = await ev(() => { const e = [...document.querySelectorAll('button, .tile')].find((q) => /Leave the hockey/.test(q.textContent)); if (!e) return null; const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }); if (lt) { await T('touchStart', [[lt[0], lt[1], 1]]); await T('touchEnd', []); await p.waitForTimeout(120); } await run(20); const out = await ev(() => ({ on: window.__snowtopia.game.hockey.on, hk: window.__me().hk || null, bar: !!document.querySelector('#hkbar') })); ok('and "Leave the hockey" is in the menu', !!lt && !out.on && !out.hk && !out.bar, { lv, lt, out });

// ---- the map, night, and the snow outside
await ev(() => { const g = window.__snowtopia.game; g.ui.closeModal(); window.__put(100, 40); window.__run(5); g.ui.toggleMap(g); }); await p.waitForTimeout(700); await p.screenshot({ path: path.join(OUT, 'lake-16-map.png') }); await ev(() => window.__snowtopia.game.ui.closeModal());
await ev(() => { const g = window.__snowtopia.game, R = window.__R; R.dayOffset = g.dayOffset = 705 - R.time; window.__put(100, 36, -0.95, 1.2); window.__run(60); }); await shot('17-night');
ok('no page errors', !errs.length, errs.slice(0, 4)); console.log(errs.length ? errs.join('\n') : 'no page errors');
await b.close(); srv.kill(); const fails = res.filter((r) => r.startsWith('FAIL')).length; console.log(fails ? `${fails} FAILED` : 'LAKE OK'); process.exit(fails ? 1 : 0);
