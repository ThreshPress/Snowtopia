// Browser checks for Snowball School (the hands-on tutorial) and the battery saver (v0.14). Phone landscape
// with real multi-touch (Chrome DevTools touch events through the real thumb pads), the game clock held and
// stepped while fingers are down:
//   it starts by itself the first time you enter Adventure, the animated finger sits on the right pad, and
//   each step (walk, look, throw, pack, jump, roll, slide, power, hit a target) only passes when you really
//   do it; graduating gives the Snowball Scholar achievement and title; Skip works and remembers; it doesn't
//   start again, nor in a first battle (the cheat sheet shows there); How to play offers it; on a computer
//   the steps name keys; it fits in portrait; Battery saver is on by default on phones, off on computers.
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
const res = [], errs = [];
const ok = (n, c, info) => res.push((c ? 'PASS ' : 'FAIL ') + n + (info ? ' ' + info : ''));
const wait = (p, ms) => p.waitForTimeout(ms);

async function open(opts) {
  const ctx = await b.newContext(opts);
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errs.push(e.message));
  await p.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await p.goto(BASE); await p.waitForSelector('#title', { timeout: 60000 });
  await p.evaluate(() => { const a = window.__snowtopia; a.profile.data.wonderDay = 99999; });
  return { ctx, p };
}
async function play(p, mode) {
  // Adventure is the Play button; battles start from the castle circles, so tests start them directly
  if (mode === 'freeRoam') await p.tap('#b-play').catch(() => p.click('#b-play'));
  else await p.evaluate((m) => window.__snowtopia.startSolo(m, 8), mode);
  await p.waitForFunction(() => window.__snowtopia.game && window.__snowtopia.game.me && window.__snowtopia.game.me.m && window.__snowtopia.game.transport.room, null, { timeout: 40000 });
}
const step = (p, n = 1) => p.evaluate((n) => window.__snowtopia.stepFrames(n, 1 / 30), n);
const state = (p) => p.evaluate(() => { const g = window.__snowtopia.game, c = g && g.coach, card = document.querySelector('.school'); return { on: !!c, i: c ? c.i : -1, id: c && c.step ? c.step.id : null, done: c ? c.doneT > 0 : false, text: card ? card.querySelector('.school-t').textContent : '', sub: card ? card.querySelector('.school-sub').textContent : '', fin: c ? c.finished : false }; });
// after a step passes, let the praise show and move on to the next
const next = async (p) => { await step(p, 32); };

// ================= phone: the whole school with real touches =================
{
  const { ctx, p } = await open({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
  const cdp = await ctx.newCDPSession(p);
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id]) => ({ x, y, id })) });
  ok('Battery saver is on by default on a phone', await p.evaluate(() => window.__snowtopia.settings.get('batterySaver') === true));
  await play(p, 'freeRoam');
  await wait(p, 2600);
  let s = await state(p);
  const hint = await p.evaluate(() => { const h = document.querySelector('.school-hint'), pad = document.querySelector('#touch .pad.move').getBoundingClientRect(), r = h.getBoundingClientRect(); return { cls: h.className, dx: Math.round(r.left - (pad.left + pad.width / 2)), dy: Math.round(r.top - (pad.top + pad.height / 2)) }; });
  await p.screenshot({ path: path.join(OUT, 'school-start.png') });
  ok('Snowball School starts by itself the first time you enter Adventure', s.on && s.id === 'walk' && /left pad/.test(s.text), JSON.stringify(s));
  ok('an animated finger shows the gesture on the move pad', /on h-drag/.test(hint.cls) && Math.abs(hint.dx) < 4 && Math.abs(hint.dy) < 4, JSON.stringify(hint));
  ok('the old static gesture sheet does not cover the screen', await p.evaluate(() => !document.querySelector('.coach')));
  await p.evaluate(() => { const a = window.__snowtopia; a.hold = true; const g = a.game, r = g.transport.room; for (const q of r.players.values()) if (q.bot && q.brain) { q.brain.thinkT = 1e9; q.brain.throwT = 1e9; } });
  const pads = await p.evaluate(() => { const c = (sel) => { const r = document.querySelector(sel).getBoundingClientRect(); return [Math.round(r.left + r.width / 2), Math.round(r.top + r.height / 2)]; }; return { L: c('#touch .pad.move'), R: c('#touch .pad.act') }; });
  const [lx, ly] = pads.L, [rx, ry] = pads.R;

  // 1 walk: tapping without moving doesn't count; dragging the move pad does
  await touch('touchStart', [[lx, ly, 1]]); await wait(p, 60); await touch('touchEnd', []); await step(p, 10);
  ok('a tap on the move pad is not a walk', (await state(p)).id === 'walk');
  await touch('touchStart', [[lx, ly, 1]]); for (let k = 1; k <= 6; k++) await touch('touchMove', [[lx + k * 2, ly - k * 9, 1]]);
  for (let k = 0; k < 10 && !(await state(p)).done; k++) await step(p, 15);
  s = await state(p); await touch('touchEnd', []);
  ok('step 1: dragging the move pad walks you and passes', s.done && /!/.test(s.text), JSON.stringify(s));
  await next(p);
  // 2 look: a swipe in the middle
  s = await state(p);
  ok('step 2 asks you to look around', s.id === 'look', JSON.stringify(s));
  for (let n = 0; n < 3 && !(await state(p)).done; n++) {
    await touch('touchStart', [[400, 200, 1]]); for (let k = 1; k <= 8; k++) { await touch('touchMove', [[400 + k * 30, 200, 1]]); await step(p, 1); } await touch('touchEnd', []); await step(p, 2);
  }
  ok('step 2: swiping in the middle passes', (await state(p)).done);
  await next(p);
  // 3 throw: a tap on the action pad
  ok('step 3 asks for a throw', (await state(p)).id === 'throw');
  await touch('touchStart', [[rx, ry, 1]]); await wait(p, 60); await touch('touchEnd', []); await step(p, 4);
  ok('step 3: tapping the action pad throws and passes', (await state(p)).done);
  await next(p);
  // 4 pack: a quick tap doesn't count, holding until it's packed does
  ok('step 4 asks you to pack a big one', (await state(p)).id === 'pack');
  await p.evaluate(() => { const g = window.__snowtopia.game; g.me.reloadT = 0; g.me.lastThrow = -9; for (const w in g.me.ammo) g.me.ammo[w] = 20; });
  await touch('touchStart', [[rx, ry, 1]]); await wait(p, 60); await touch('touchEnd', []); await step(p, 20);
  s = await state(p);
  ok('a quick tap is not a packed throw (it tells you to hold longer)', !s.done && /longer/.test(s.sub), JSON.stringify(s));
  await p.evaluate(() => { const g = window.__snowtopia.game; g.me.lastThrow = -9; g.me.reloadT = 0; });
  await touch('touchStart', [[rx, ry, 1]]); await wait(p, 320); await step(p, 50); await touch('touchEnd', []); await step(p, 4);
  ok('step 4: holding the action pad, then letting go, passes', (await state(p)).done, JSON.stringify(await state(p)));
  await next(p);
  // 5 jump: swipe up
  ok('step 5 asks for a jump', (await state(p)).id === 'jump');
  // (v0.44.1: small hands. One that's far too slow, one in the wrong place and one the wrong way each get a word of help; a slow one just works)
  const slow = async (dx, dy, ms, n = 12, x = rx, y = ry) => { await touch('touchStart', [[x, y, 1]]); for (let k = 1; k <= n; k++) { await wait(p, ms / n - 6); await touch('touchMove', [[x + dx * k / n, y + dy * k / n, 1]]); } await touch('touchEnd', []); await step(p, 4); }, cam = () => p.evaluate(() => { const r = window.__snowtopia.game.rig; return [r.yaw, r.pitch]; });
  await slow(0, -56, 2100); s = await state(p); ok('a swipe that\'s much too slow: "try a quicker flick!"', !s.done && /quicker flick/.test(s.sub), JSON.stringify(s)); await p.screenshot({ path: path.join(OUT, 'school-flick.png') }); await step(p, 40);
  await slow(0, -90, 300, 6, 420, 260); s = await state(p); ok('the right swipe in the middle of the screen: "down on the round pad"', !s.done && /round pad/.test(s.sub), JSON.stringify(s));
  await touch('touchStart', [[rx, ry, 1]]); await touch('touchMove', [[rx - 30, ry, 1]]); await touch('touchMove', [[rx - 75, ry, 1]]); await touch('touchEnd', []); await step(p, 6); s = await state(p); ok('a roll when it asked for a jump: it says which way', !s.done && /a roll.*up/i.test(s.sub), JSON.stringify(s)); await step(p, 40);
  const c0 = await cam(); await slow(4, -60, 700); const c1 = await cam();
  ok('step 5: a slow swipe up (0.7 s) jumps and passes, and the camera keeps still', (await state(p)).done && Math.abs(c1[1] - c0[1]) < 0.02 && Math.abs(c1[0] - c0[0]) < 0.02, JSON.stringify({ c0, c1, s: await state(p) }));
  await step(p, 40); await next(p);
  // 6 roll: swipe sideways
  ok('step 6 asks for a roll', (await state(p)).id === 'roll');
  const easy0 = await p.evaluate(() => !!window.__snowtopia.settings.get('easySwipes')); await slow(-55, 2, 750); await step(p, 2);
  ok('step 6: swiping sideways, slowly, rolls and passes, and Easy swipes stays on for whoever needed it', (await state(p)).done && !easy0 && await p.evaluate(() => window.__snowtopia.settings.get('easySwipes') === true), JSON.stringify(await state(p)));
  await step(p, 30); await next(p);
  // 7 slide: standing still, swipe down hops on the sled (the coach explains); walking + swipe down slides
  ok('step 7 asks for a slide', (await state(p)).id === 'slide');
  await touch('touchStart', [[rx, ry, 1]]); await touch('touchMove', [[rx, ry + 30, 1]]); await touch('touchMove', [[rx, ry + 70, 1]]); await touch('touchEnd', []); await step(p, 6);
  s = await state(p);
  const sled = await p.evaluate(() => window.__snowtopia.game.me.m.sled);
  ok('standing still, swipe down is the sled: the coach says how to get off and slide instead', !s.done && sled && /sled/.test(s.sub), JSON.stringify({ s, sled }));
  await touch('touchStart', [[rx, ry, 1]]); await touch('touchMove', [[rx, ry + 30, 1]]); await touch('touchMove', [[rx, ry + 70, 1]]); await touch('touchEnd', []); await step(p, 10);
  await touch('touchStart', [[lx, ly, 1]]); for (let k = 1; k <= 6; k++) await touch('touchMove', [[lx, ly - k * 9, 1]]);
  await step(p, 15);
  // (DevTools can't lift one finger and keep the other down, so both lift together; you're still moving fast)
  await touch('touchStart', [[lx, ly - 54, 1], [rx, ry, 2]]); await touch('touchMove', [[lx, ly - 54, 1], [rx, ry + 30, 2]]); await touch('touchMove', [[lx, ly - 54, 1], [rx, ry + 70, 2]]); await touch('touchEnd', []); await step(p, 8);
  s = await state(p);
  ok('step 7: walking, then swiping down, slides and passes', s.done, JSON.stringify(s));
  await step(p, 20); await next(p);
  // 8 power: double-tap the move pad
  ok('step 8 asks for your power', (await state(p)).id === 'power');
  await p.evaluate(() => { window.__snowtopia.game.me.abilityCd = 0; });
  await touch('touchStart', [[lx, ly, 1]]); await wait(p, 50); await touch('touchEnd', []); await wait(p, 90);
  await touch('touchStart', [[lx, ly, 1]]); await wait(p, 50); await touch('touchEnd', []); await step(p, 4);
  ok('step 8: double-tapping the move pad uses your power and passes', (await state(p)).done, JSON.stringify(await state(p)));
  await step(p, 40); await next(p);
  // 9 target: the marker points at a practice target; a snowball that hits it graduates you
  s = await state(p);
  const mark = await p.evaluate(() => { const m = document.querySelector('.school-mark'); return { on: m.classList.contains('on'), t: m.textContent }; });
  ok('step 9: hit a practice target, with a marker pointing the way', s.id === 'target' && mark.on, JSON.stringify({ s, mark }));
  // a throw that hits the ground doesn't count
  await touch('touchStart', [[rx, ry, 1]]); await wait(p, 60); await touch('touchEnd', []); await step(p, 40);
  ok('a snowball that misses the target does not count', !(await state(p)).done);
  // stand 7 m from the nearest target, aim the crosshair at it and tap
  await p.evaluate(() => {
    const a = window.__snowtopia, g = a.game, room = g.transport.room, me = room.players.get(g.me.id), t = g.L.targets[0];
    const x = t.x + 0, z = t.z - 7, y = room.world.groundAt(x, z, 60).y;
    me.m.x = x; me.m.z = z; me.m.y = y; g.me.m.x = x; g.me.m.y = y; g.me.m.z = z; g.me.m.vx = g.me.m.vz = 0; g.me.m.sled = false;
    g.rig.yaw = 0; g.rig.pitch = -0.1; g.lastLookT = 1e9; me.yaw = 0; g.me.yaw = 0; g.me.lastThrow = -9; g.me.reloadT = 0; for (const w in g.me.ammo) g.me.ammo[w] = 20;
    a.stepFrames(6, 1 / 30);
    const ty = (t.y ?? g.world.T.heightAt(t.x, t.z)) + 1.0, c = g.cam.pos;
    g.rig.pitch = Math.atan2(ty - c[1], Math.hypot(t.x - c[0], t.z - c[2]));
    a.stepFrames(4, 1 / 30);
  });
  await touch('touchStart', [[rx, ry, 1]]); await wait(p, 60); await touch('touchEnd', []);
  for (let k = 0; k < 6 && !(await state(p)).done && !(await state(p)).fin; k++) await step(p, 10);
  await step(p, 32);
  s = await state(p);
  await p.screenshot({ path: path.join(OUT, 'school-graduate.png') });
  const prof = await p.evaluate(() => { const d = window.__snowtopia.profile.data; return { ach: !!d.ach.school, title: d.cosmetics.includes('title_scholar'), tip: d.tips.school }; });
  ok('hitting the target graduates you: Snowball Scholar achievement and title', s.fin && /graduated/.test(s.text) && prof.ach && prof.title && prof.tip === 1, JSON.stringify({ s, prof }));
  await step(p, 160);
  ok('the card goes away by itself afterwards', !(await p.evaluate(() => !!document.querySelector('.school'))));
  // leaving and coming back: it does not start again
  await p.evaluate(() => { window.__snowtopia.hold = false; window.__snowtopia.leaveGame(); }); await wait(p, 600);
  await play(p, 'freeRoam'); await wait(p, 2600);
  ok('it does not start again once done', !(await p.evaluate(() => !!document.querySelector('.school'))));
  // How to play offers it again
  await p.evaluate(() => window.__snowtopia.ui.helpChooser(window.__snowtopia.game));
  await p.click('#hp-school'); await wait(p, 400);
  s = await state(p);
  ok('Menu → How to play → Snowball School starts it again', s.on && s.id === 'walk', JSON.stringify(s));
  await p.tap('.school-skip'); await wait(p, 300);
  ok('Skip closes it', !(await p.evaluate(() => !!document.querySelector('.school'))));
  await ctx.close();
}

// ================= phone: Skip on the first visit; a first battle shows the cheat sheet instead =================
{
  const { ctx, p } = await open({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
  await play(p, 'freeRoam'); await wait(p, 2600);
  await p.tap('.school-skip'); await wait(p, 400);
  const sk = await p.evaluate(() => ({ card: !!document.querySelector('.school'), tip: window.__snowtopia.profile.data.tips.school, toast: [...document.querySelectorAll('.toast')].map((t) => t.textContent).join('|') }));
  ok('Skip on the first visit closes it, remembers, and says where to find it', !sk.card && sk.tip === 1 && /How to play/.test(sk.toast), JSON.stringify(sk));
  await ctx.close();
}
{
  const { ctx, p } = await open({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
  await play(p, 'teamBattle'); await wait(p, 2600);
  const bt = await p.evaluate(() => ({ school: !!document.querySelector('.school'), sheet: !!document.querySelector('.coach') }));
  ok('a first battle shows the gesture cheat sheet, not the school (nobody pelts you while you learn)', !bt.school && bt.sheet, JSON.stringify(bt));
  await ctx.close();
}
// ================= portrait phone =================
{
  const { ctx, p } = await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await play(p, 'freeRoam'); await wait(p, 2600);
  const r = await p.evaluate(() => { const c = document.querySelector('.school'); if (!c) return null; const b = c.getBoundingClientRect(), top = document.querySelector('#hud .hud-tl').getBoundingClientRect(); return { l: Math.round(b.left), r: Math.round(b.right), t: Math.round(b.top), bottom: Math.round(b.bottom), hudBottom: Math.round(top.bottom) }; });
  await p.screenshot({ path: path.join(OUT, 'school-portrait.png') });
  ok('portrait: the card fits the screen', !!r && r.l >= 0 && r.r <= 390 && r.bottom < 844 * 0.45, JSON.stringify(r));
  await ctx.close();
}
// ================= computer =================
{
  const { ctx, p } = await open({ viewport: { width: 1366, height: 768 } });
  ok('Battery saver is off by default on a computer', await p.evaluate(() => window.__snowtopia.settings.get('batterySaver') === false));
  await play(p, 'freeRoam'); await wait(p, 2600);
  const d = await p.evaluate(() => { const c = document.querySelector('.school'); return { text: c ? c.querySelector('.school-t').innerHTML : '', hint: document.querySelector('.school-hint').className }; });
  ok('on a computer the steps name the keys, with no finger hint', /<kbd>W<\/kbd>/.test(d.text) && !/ on /.test(' ' + d.hint + ' '), JSON.stringify(d));
  await p.evaluate(() => window.__snowtopia.ui.showSettings(null, true));
  // Settings → Frame rate: 60 (battery saver) or 120, and picking one changes the setting
  const fr = await p.evaluate(() => { const b60 = document.querySelector('[data-fr="60"]'), b120 = document.querySelector('[data-fr="120"]'); if (!b60 || !b120) return null; const st = window.__snowtopia.settings, was = st.get('batterySaver'); b120.click(); const on120 = !st.get('batterySaver') && b120.getAttribute('aria-pressed') === 'true'; b60.click(); const on60 = st.get('batterySaver') === true && b60.getAttribute('aria-pressed') === 'true'; st.set('batterySaver', was); return { on120, on60, label: b120.textContent }; });
  ok('Settings has a Frame rate choice (60 battery saver / 120) that switches the cap', fr && fr.on120 && fr.on60 && /120/.test(fr.label), JSON.stringify(fr));
  await ctx.close();
}

console.log(res.join('\n'));
const bad = res.some((r) => r.startsWith('FAIL')) || errs.length;
console.log(errs.length ? 'page errors: ' + errs.join(' | ') : 'no page errors');
console.log(bad ? 'SCHOOL CHECKS FAILED' : 'SCHOOL OK');
await b.close(); srv.kill();
process.exit(bad ? 1 : 0);
