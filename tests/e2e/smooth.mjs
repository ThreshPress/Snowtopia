// Browser checks for running smoothly on old tablets (v0.41), clock held and stepped, at the size of an older iPad:
//  - how much is drawn in the busiest places, and how many separate instructions that takes
//  - the village's shadows are kept, not redrawn every frame; moved on when you've walked; a gate that shuts gets its shadow
//  - scenery changes to its lighter build further off, one melting into the other; Graphics: High asked for later gets the
//    full village without a restart
//  - the automatic savings keep the picture smooth (the canvas stays full size), and the speed check reads out
// No page errors, no graphics errors. Screenshots in tests/e2e/out/smooth-*.png.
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
const PORT = 5060 + Math.floor(Math.random() * 50);
const srv = spawn(process.execPath, ['server/index.js'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT) } });
for (let i = 0; i < 50; i++) { try { if ((await fetch(`http://localhost:${PORT}/healthz`)).ok) break; } catch (e) { /* wait */ } await new Promise((r) => setTimeout(r, 100)); }
const launchOpts = { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] };
if (fs.existsSync('/usr/bin/google-chrome')) launchOpts.executablePath = '/usr/bin/google-chrome';
const b = await pw.chromium.launch(launchOpts);
const ctx = await b.newContext({ viewport: { width: 1024, height: 748 }, hasTouch: true, isMobile: true });
const p = await ctx.newPage(); const errs = []; p.setDefaultTimeout(180000);
p.on('pageerror', (e) => errs.push(e.message + ' ' + (e.stack || '').split('\n').slice(1, 3).join(' '))); p.on('console', (m) => { if (/GL_INVALID|Shader error|Link error/.test(m.text())) errs.push(m.text().slice(0, 300)); });
await p.addInitScript(() => Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 2 })); // (an old iPad: on Auto it starts with the plain village)
await p.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
const res = [], ok = (n, c, info) => console.log(res[res.push((c ? 'PASS ' : 'FAIL ') + n + (info !== undefined && !c ? ' ' + JSON.stringify(info) : '')) - 1]);
const ev = (f, q) => p.evaluate(f, q);
await p.goto(`http://localhost:${PORT}/?test&solo`); await p.waitForSelector('#title', { timeout: 120000 });
await ev(() => { const a = window.__snowtopia; a.hold = true; Object.assign(a.profile.data.tips, { gestures: 1, school: 1, tipBlock: 1, tipCounter: 1, build2: 1 }); a.profile.data.wonderDay = 99999; a.startSolo('freeRoam', 0); });
await p.waitForFunction(() => { const a = window.__snowtopia; a.stepFrames(1, 0.016); return a.game && a.game.me && a.game.me.m && a.game.transport.room; });
await ev(() => {
  const a = window.__snowtopia, g = a.game, R = g.transport.room, r = a.renderer; R.mobs.thief = false; if (g.coach) { g.coach.remove && g.coach.remove(); g.coach = null; g.ui.coach = null; } a.governor.update = () => false; a.governor.setLevel(0);
  const me = () => R.players.get(g.me.id), pos = (x, z) => { const y = g.world.T.heightAt(x, z); for (const m of [me().m, g.me.m]) { m.x = x; m.y = y; m.z = z; m.vx = m.vy = m.vz = 0; } me().allowT = 9; me().lastStateT = R.time; };
  window.__put = (x, z, yaw) => { pos(x, z); g.rig.yaw = g.me.yaw = yaw; g.rig.pitch = 0; const k = a.render; a.render = () => {}; a.stepFrames(30, 1 / 30); a.render = k; pos(x, z); R.dayOffset = g.dayOffset = 330 - R.time; a.stepFrames(3, 1 / 60); }; window.__pos = pos;
  // counts what's drawn, and what's told to the graphics chip, over n frames
  window.__count = (n, each) => { const gl = r.gl, keep = {}; let told = 0; const dp = r.depthPass; let still = 0; for (const k of Object.keys(Object.getPrototypeOf(gl))) if (/^(uniform|bind|draw|useProgram|enable|disable|blendFunc|depthMask|activeTexture|viewport|clear)/.test(k) && typeof gl[k] === 'function') { keep[k] = 1; const f = gl[k].bind(gl); gl[k] = (...q) => { told++; return f(...q); }; }
    r.depthPass = function (m, ...q) { if (m !== this.moverMap) still++; return dp.call(this, m, ...q); }; let calls = 0, tris = 0, most = 0; for (let i = 0; i < n; i++) { if (each) each(i); a.stepFrames(1, 1 / 60); calls += r.stats.calls; tris += r.stats.tris; most = Math.max(most, r.stats.tris); } for (const k in keep) delete gl[k]; delete r.depthPass; return { calls: Math.round(calls / n), tris: Math.round(tris / n), most: Math.round(most), told: Math.round(told / n), still }; };
});
const shot = (n) => p.screenshot({ path: path.join(OUT, 'smooth-' + n + '.png') });

ok('on an old iPad, Auto starts with the plain village', await ev(() => window.__snowtopia.worldView.soft === 0 && window.__snowtopia.quality === 'medium'));
{ // Graphics: High chosen while playing
  const t = await ev(async () => { const a = window.__snowtopia, W = a.worldView, before = W.patches.reduce((n, Q) => n + (Q.nodes.main ? Q.nodes.main.geo.count : 0), 0); a.settings.set('quality', 'high'); a.applyQuality(); a.governor.setLevel(0); const t0 = performance.now(); let worst = 0, last = t0; while (W.softening && performance.now() - t0 < 120000) { await new Promise((r) => requestAnimationFrame(r)); worst = Math.max(worst, performance.now() - last); last = performance.now(); } return { soft: W.soft, done: !W.softening, before, after: W.patches.reduce((n, Q) => n + (Q.nodes.main ? Q.nodes.main.geo.count : 0), 0), worst: Math.round(worst) }; });
  ok('choosing High while playing brings the full village in, without a restart', t.soft === 1 && t.done && t.after > t.before * 1.15, t);
}
for (const [k, x, z, yaw, tris, calls, told] of [['plaza', 0, 18, Math.PI, 520000, 340, 1500], ['lake', 82, 22, 0.9, 330000, 260, 1200], ['the falls from the ice', 100, 36, 1.25, 400000, 300, 1400], ['the rink', 108, 57, -Math.PI / 2, 520000, 340, 1500], ['the rink, towards the cliff', 80, 57, Math.PI / 2, 400000, 300, 1400], ['forest', -70, -40, 2.2, 330000, 230, 1100]]) {
  await ev(([x, z, yaw]) => window.__put(x, z, yaw), [x, z, yaw]); const c = await ev(() => window.__count(40)); await shot(k); console.log('  ' + k, JSON.stringify(c));
  ok(`${k}: ${Math.round(c.tris / 1000)}k triangles, ${c.calls} draws, ${c.told} instructions a frame (it was 0.8 to 1.2 million, up to 420 and up to 4,500)`, c.tris < tris && c.calls < calls && c.told < told, c);
}
{ // shadows kept
  await ev(() => window.__put(0, 18, Math.PI)); const still = await ev(() => { const a = window.__snowtopia; a.stepFrames(60, 1 / 60); return window.__count(60); });
  ok('standing still, the village\'s shadows are kept from frame to frame', still.still <= 12, still);
  const walk = await ev(() => { const a = window.__snowtopia, g = a.game; return window.__count(120, (i) => window.__pos(0 + i * 0.12, 24)); }); ok('walking, they\'re brought along a bit at a time', walk.still > 2 && walk.still < 70 && walk.most < 700000, walk);
  const news = await ev(() => { const a = window.__snowtopia, W = a.worldView, r = a.renderer; window.__put(0, 60, 0); a.stepFrames(30, 1 / 60); const id = r.sun.id; a.stepFrames(8, 1 / 60); const same = r.sun.id === id; const n = [...a.game.world_view.chests.values()][0].n; const m = a.game.me.m; n.setPos(m.x + 3, m.y, m.z + 3); a.stepFrames(60, 1 / 60); return { same, now: r.sun.id !== id, on: r.sun.nodes.includes(n) }; });
  ok('something new that keeps still gets its shadow too', news.now && news.on, news);
}
{ // one build melts into the other
  const m = await ev(() => { const a = window.__snowtopia, r = a.renderer; window.__put(-70, -40, 2.2); a.stepFrames(40, 1 / 60); let mixing = 0, far = 0, near = 0; const see = () => { for (const n of r.list.opaque) { if (n._mix) mixing++; if (n.lo) { if (n._lo) far++; else near++; } } }; see(); const at = { near, far, mixing }; mixing = 0; for (let i = 0; i < 90; i++) { window.__pos(-70 + i * 0.25, -40 + i * 0.1); a.stepFrames(1, 1 / 60); see(); } return { at, mixing, err: r.gl.getError() }; });
  ok('scenery further off is the lighter build, and the two melt into each other as you walk', m.at.near > 0 && m.at.far > m.at.near && !m.at.mixing && m.mixing > 0 && !m.err, m);
}
{ // savings
  const s = await ev(() => { const a = window.__snowtopia, r = a.renderer, G = a.governor; window.__put(0, 18, Math.PI); const full = [r.canvas.width, r.canvas.height, r.sceneW]; const step = G.steps.length; G.setLevel(step); a.stepFrames(3, 1 / 60); const q = { canvas: [r.canvas.width, r.canvas.height], scene: r.sceneW, post: r.post }; return { full, q }; }); await shot('saving');
  ok('with every saving on, the picture is still finished smooth and close to full size', s.q.post && s.q.canvas[0] >= s.full[0] * 0.79 && s.q.scene >= s.full[2] * 0.5 && s.q.scene < s.q.canvas[0], s);
  await ev(() => window.__snowtopia.governor.setLevel(0));
  const c = await ev(async () => { const a = window.__snowtopia; const q = await a.speedCheck(); a.hold = true; return q; }); ok('the speed check says what a frame costs, piece by piece', c && ['all', 'tiny', 'noShadows', 'plainFinish', 'noVillage', 'code', 'now'].every((k) => c[k] > 0) && c.tiny < c.all, c);
}
ok('no page errors, no graphics errors', !errs.length && (await ev(() => window.__snowtopia.renderer.gl.getError())) === 0, errs.slice(0, 4));
const bad = res.filter((r) => r.startsWith('FAIL')); console.log(`\n${res.length - bad.length}/${res.length} passed`); await b.close(); srv.kill(); process.exit(bad.length ? 1 : 0);
