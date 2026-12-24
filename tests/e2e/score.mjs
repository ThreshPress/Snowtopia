// Browser checks for the score (v0.35): the band starts on a tap, and what it plays follows what's going on: the village,
// the lake, dusk, an imp scuffle (fought with the real Room), being frozen, a sled run, a quest done, a chat, a castle
// battle. Phone landscape with touch, clock held and stepped. Real recordings of every piece: tools/score-render.mjs.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const require = createRequire(import.meta.url);
let pw;
for (const p of ['playwright', '/opt/npm-tools/node_modules/playwright']) { try { pw = require(p); break; } catch (e) { /* next */ } }
if (!pw) { console.error('Install Playwright first: npm i -D playwright && npx playwright install chromium'); process.exit(1); }
const PORT = 4760 + Math.floor(Math.random() * 50);
const srv = spawn(process.execPath, ['server/index.js'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT) } });
for (let i = 0; i < 50; i++) { try { if ((await fetch(`http://localhost:${PORT}/healthz`)).ok) break; } catch (e) { /* wait */ } await new Promise((r) => setTimeout(r, 100)); }
const launchOpts = { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] };
if (fs.existsSync('/usr/bin/google-chrome')) launchOpts.executablePath = '/usr/bin/google-chrome';
const b = await pw.chromium.launch(launchOpts);
const ctx = await b.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
await ctx.addInitScript(() => { Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 8 }); Object.defineProperty(navigator, 'deviceMemory', { get: () => 8 }); });
const p = await ctx.newPage(); const errs = [];
p.on('pageerror', (e) => errs.push(e.message + ' ' + (e.stack || '').split('\n')[1]));
await p.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
const res = [];
const ok = (n, c, info) => { res.push((c ? 'PASS ' : 'FAIL ') + n + (info !== undefined && !c ? ' ' + JSON.stringify(info) : '')); };
await p.goto(`http://localhost:${PORT}/?test&solo`); await p.waitForSelector('#title', { timeout: 60000 });
await p.evaluate(() => { const a = window.__snowtopia; Object.assign(a.profile.data.tips, { gestures: 1, school: 1, tipBlock: 1, tipCounter: 1, build2: 1 }); a.profile.data.wonderDay = 99999; a.settings.set('volMusic', 0.5); });
// -- the title
const T0 = await p.evaluate(() => { const A = window.__snowtopia.audio; return { ready: A.ready, pending: A.pendingTrack }; });
await p.touchscreen.tap(5, 380);
await p.waitForFunction(() => { const B = window.__snowtopia.audio.band; return B.cue === 'title' && B.booked > 5; }, null, { timeout: 30000 }).catch(() => {});
const T1 = await p.evaluate(() => { const A = window.__snowtopia.audio, B = A.band; return { cue: B.cue, booked: B.booked, state: A.ctx && A.ctx.state }; });
ok('the title tune waits for the first tap, then plays', !T0.ready && T0.pending === 'title' && T1.cue === 'title' && T1.booked > 5, { T0, T1 });
// -- into the village
await p.tap('#b-play');
await p.waitForFunction(() => window.__snowtopia.game && window.__snowtopia.game.me && window.__snowtopia.game.me.m && window.__snowtopia.game.transport.room, null, { timeout: 40000 });
await p.waitForTimeout(800);
await p.evaluate(() => {
  const a = window.__snowtopia, g = a.game; a.hold = true; a.renderer.render = () => {}; // (nothing to look at here: just the game and the band)
  if (g.coach) { g.coach.remove && g.coach.remove(); g.coach = null; } a.ui.closeModal(); a.ui.closeDialog && a.ui.closeDialog();
  const room = g.transport.room, me = room.players.get(g.me.id); window.__me = me;
  window.__put = (x, z) => { const y = g.world.T.heightAt(x, z) + 0.03; for (const m of [me.m, g.me.m]) { m.x = x; m.y = y; m.z = z; m.vx = m.vy = m.vz = 0; } me.allowT = 3; };
  window.__day = (h) => { for (const o of [room, g]) o.dayOffset = 0; const P = g.env.phase; window.__want = h; for (const o of [room, g]) o.dayOffset = (o.dayOffset || 0) + 0; void P; };
});
const run = async (secs, each) => { for (let t = 0; t < secs; t += 0.5) { await p.evaluate(({ each }) => { const a = window.__snowtopia; for (let i = 0; i < 10; i++) { if (each) (0, eval)(each); a.stepFrames(1, 0.05); } }, { each }); await p.waitForTimeout(60); } };
const cueIs = async (c, ms = 9000) => { const t = Date.now(); let q; while (Date.now() - t < ms) { q = await p.evaluate(() => { const B = window.__snowtopia.audio.band, g = window.__snowtopia.game; return { cue: B.cue, next: B.next && B.next.cue, e: +B.energy.toFixed(2), night: g.env.night, fight: g.score.fight, heat: +g.score.heat.toFixed(2), want: g.score.cue, open: B.open }; }); if ([].concat(c).includes(q.cue)) return { yes: true, ...q }; await p.waitForTimeout(100); } return { yes: false, ...q }; };
const night = (n) => p.evaluate((n) => { const g = window.__snowtopia.game; const U = g.__u || (g.__u = g.score.read.bind(g.score)); g.score.read = (dt) => { g.env.night = n; return U(dt); }; }, n); // (what time the music thinks it is)
await night(0); await run(3); const V = await cueIs('home'); ok('the village by day has its own tune', V.yes, V);
await night(1); await run(12); const N = await cueIs('night'); ok('after dark it turns to Silent Night', N.yes, N);
await night(0); await run(2);
await p.evaluate(() => window.__put(92, 15)); await run(12); const L = await cueIs('lake'); ok('the lake has skating music', L.yes, L);
// -- a scuffle with real imps
// (beside a different one each time: they duck behind the castle's walls)
let F; for (let k = 0; k < 5; k++) { F = await p.evaluate((k) => { const g = window.__snowtopia.game, I = [...g.transport.room.players.values()].filter((q) => q.imp && !q.mob && !q.frozen && q.m.y < 200 && Math.hypot(q.m.x, q.m.z) > 40), q = I[k % I.length]; window.__put(q.m.x + 4, q.m.z + 3); return [q.id, q.m.x, q.m.z]; }, k); await run(8, 'window.__me.warmth = 100'); if (await p.evaluate(() => window.__snowtopia.game.score.fight)) break; }
const S = await cueIs('scuffle', 4000); ok('imps throwing at you start a scuffle', S.yes, { S, F }); ok('with drums under it', S.e >= 1.2, S);
await p.evaluate(() => { window.__put(0, 12); }); await run(22, 'window.__me.warmth = 100'); const S2 = await cueIs('home'); ok('and it settles again once you have got away', S2.yes, S2);
// -- frozen: heard through the ice
const Z = await p.evaluate(async () => { const a = window.__snowtopia, g = a.game, B = a.audio.band; g.me.frozen = true; g.score.update(0.3); const cold = B.cold; await new Promise((r) => setTimeout(r, 500)); const f = B.lid.frequency.value; g.me.frozen = false; const n = B.booked; g.score.update(0.3); const warm = B.cold; await new Promise((r) => setTimeout(r, 900)); return { cold, f, warm, f2: B.lid.frequency.value, sting: B.stingName, n: B.booked - n }; });
ok('frozen, the band sounds far off; thawed, it opens up again', Z.cold > 0.7 && Z.f < 3000 && Z.warm === 0 && Z.f2 > 9000 && Z.sting === 'thaw', Z);
// -- little moments
const Q = await p.evaluate(async () => { const a = window.__snowtopia, B = a.audio.band; await new Promise((r) => setTimeout(r, 2500)); a.audio.play('fanfare'); a.audio.schedule(); const h = B.hold.k; a.audio.play('levelup'); const q = B.after; return { sting: B.stingName, h, q, voices: B.voices.length }; });
ok('a finished quest gets a fanfare, the band makes room, and a level-up waits its turn', Q.sting === 'questDone' && Q.h < 0.3 && Q.q === 'levelUp', Q);
const D = await p.evaluate(async () => { const a = window.__snowtopia, g = a.game, B = a.audio.band; const n = g.L.npcs.find((q) => q.id === 'santa'); window.__put(n.x, n.z + 1.5); a.ui.dialog(g, { npc: 'santa', lines: ['Ho ho!'] }); g.score.update(0.3); const on = B.talking; a.ui.closeDialog(); g.score.update(0.3); return { on, off: B.talking }; });
ok('it plays softer while somebody is talking', D.on && !D.off, D);
// -- a sled run
await p.evaluate(() => { window.__put(0, 30); }); await run(3.5, "g = window.__snowtopia.game; g.score.read = ((U) => (dt) => { const s = U.call(g.score, dt); s.sled = true; s.sp = 24; return s; })(Object.getPrototypeOf(g.score).read); g.score.t = 1"); const G = await cueIs('sled'); ok('on a sled it goes at a gallop', G.yes && G.e > 1.5, G);
// -- what it costs: the instruments and the booking
const cost = await p.evaluate(() => { const A = window.__snowtopia.audio, B = A.band; let w = 0; for (let i = 0; i < 40; i++) { const t = performance.now(); B.tick(); w = Math.max(w, performance.now() - t); } let mb = 0; for (const v of B.buf.values()) mb += v.a.length * 4; return { tick: w, mb: mb / 1e6, jobs: B.jobs.length, voices: B.voices.filter((v) => v.end > A.ctx.currentTime).length }; });
ok('it costs next to nothing to keep going', cost.tick < 12 && cost.mb < 26 && cost.voices < 160, cost); console.log('cost', JSON.stringify(cost));
// -- a castle battle
await p.evaluate(() => { const a = window.__snowtopia; a.hold = false; a.startSolo('teamBattle', 8); }); await p.waitForFunction(() => window.__snowtopia.game && window.__snowtopia.game.mode && window.__snowtopia.game.mode.teams && window.__snowtopia.game.me, null, { timeout: 40000 }).catch(() => {});
await p.waitForTimeout(1500); const B1 = await cueIs('battle', 15000); ok('a castle battle has a march of its own', B1.yes, B1);
ok('no errors', !errs.length, errs);
console.log(res.join('\n')); await b.close(); srv.kill(); process.exit(res.some((r) => r.startsWith('FAIL')) ? 1 : 0);
