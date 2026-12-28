// Browser checks for the simple start, family worlds and castle battles (v0.18), phone landscape. First the
// full-screen buttons (v0.18.1): title, game menu, a computer's pause menu, and the advice where it's blocked.
// On this device (?solo): the title is one big Play button with a small "Join family" link, your character and
// a gear (no list of modes); Play drops you straight into Adventure; building turns up after Snowball School;
// near Glacier Keep the battle panel invites you onto the circles; standing on one starts a countdown and the
// game can be picked from three pictures; then you're off to that battle on your circle's team (bots labelled),
// and when it ends "Back to the snow" puts you back at the circles. Online (the server): Play opens your family
// world under your picture code; family join with the picture keypad; the battle horn invites everyone and
// "Go!" takes you to the castle; both on the circles go to a private battle room together, on the right teams.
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
const PORT = 4300 + Math.floor(Math.random() * 40);
const srv = spawn(process.execPath, ['server/index.js'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT) } });
for (let i = 0; i < 50; i++) { try { if ((await fetch(`http://localhost:${PORT}/healthz`)).ok) break; } catch (e) { /* wait */ } await new Promise((r) => setTimeout(r, 100)); }
const launchOpts = { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] };
if (fs.existsSync('/usr/bin/google-chrome')) launchOpts.executablePath = '/usr/bin/google-chrome';
const b = await pw.chromium.launch(launchOpts);
const errs = [], res = [];
const ok = (n, c, info) => res.push((c ? 'PASS ' : 'FAIL ') + n + (info ? ' ' + info : ''));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function phone(query) {
  const ctx = await b.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errs.push(e.message));
  await p.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await p.goto(`http://localhost:${PORT}/?test${query}`); await p.waitForSelector('#title', { timeout: 60000 });
  await p.evaluate(() => { window.__snowtopia.profile.data.wonderDay = 99999; window.__snowtopia.profile.data.tips.gestures = 1; });
  return p;
}
const inGame = (p, mode) => p.waitForFunction((mode) => { const g = window.__snowtopia.game; return g && g.me && g.me.m && g.mode && g.mode.id === mode && !g.switching; }, mode, { timeout: 40000 });
const g = (p, f) => p.evaluate(f);
const diag = (pg) => pg.evaluate(() => { const gm = window.__snowtopia.game; return gm ? { mode: gm.mode && gm.mode.id, at: gm.me && gm.me.m && [gm.me.m.x.toFixed(1), gm.me.m.z.toFixed(1)], castle: gm.castle, panel: !!document.querySelector('#cpanel:not(.hidden)'), sw: gm.switching } : 'no game'; });
async function waitSel(pg, sel, name) { try { await pg.waitForSelector(sel, { timeout: 6000 }); return true; } catch (e) { ok(name, false, 'timed out: ' + JSON.stringify(await diag(pg))); return false; } }

// ================= full screen (v0.18.1) =================
{
  const f = await phone('&solo');
  const fsState = (pg, sel) => pg.evaluate((sel) => ({ fs: !!document.fullscreenElement, label: document.querySelector(sel)?.getAttribute('aria-label') }), sel);
  const row = await g(f, () => { const t = [...document.querySelectorAll('#title .top .profilechip, #title .top .ibtn')].map((e) => e.getBoundingClientRect()); return t.every((r) => Math.abs(r.top - t[0].top) < 12 && r.right <= innerWidth); });
  await f.tap('#b-fs'); await f.waitForTimeout(400);
  const on = await fsState(f, '#b-fs');
  await f.tap('#b-fs'); await f.waitForTimeout(400);
  const off = await fsState(f, '#b-fs');
  ok('title: the full-screen button goes full screen and back, its icon and label following', row && on.fs && on.label === 'Leave full screen' && !off.fs && off.label === 'Full screen', JSON.stringify({ row, on, off }));
  await f.setViewportSize({ width: 390, height: 844 }); await f.waitForTimeout(300);
  const prow = await g(f, () => { const t = [...document.querySelectorAll('#title .top .profilechip, #title .top .ibtn')].map((e) => e.getBoundingClientRect()); return t.every((r) => Math.abs(r.top - t[0].top) < 12 && r.right <= innerWidth); });
  ok('portrait: character chip, full screen, sound and settings fit on one line', prow);
  await f.setViewportSize({ width: 844, height: 390 });
  await f.tap('#b-play');
  await inGame(f, 'freeRoam'); await f.waitForTimeout(2200);
  await g(f, () => { const c = window.__snowtopia.ui.coach; if (c) c.skip(); });
  await f.tap('#t-menu'); await f.waitForTimeout(300);
  await f.tap('#tm-fs'); await f.waitForTimeout(400);
  const mon = await fsState(f, '#tm-fs');
  await f.tap('#tm-fs'); await f.waitForTimeout(300);
  ok('game menu: full-screen button in the header', mon.fs && mon.label === 'Leave full screen' && !(await fsState(f, '#tm-fs')).fs, JSON.stringify(mon));
  await f.context().close();
  // a computer: the pause menu has it, with words
  const dctx = await b.newContext({ viewport: { width: 1280, height: 720 } });
  const dp = await dctx.newPage(); dp.on('pageerror', (e) => errs.push(e.message));
  await dp.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await dp.goto(`http://localhost:${PORT}/?test&solo`); await dp.waitForSelector('#b-play', { timeout: 60000 });
  await dp.evaluate(() => { const t = window.__snowtopia.profile.data.tips; Object.assign(t, { school: 1, controls: 1, gestures: 1 }); });
  await dp.click('#b-play'); await inGame(dp, 'freeRoam'); await dp.waitForTimeout(500);
  await dp.evaluate(() => window.__snowtopia.ui.togglePause ? window.__snowtopia.ui.togglePause(window.__snowtopia.game) : null);
  await dp.waitForTimeout(300);
  const hasPause = await dp.evaluate(() => !!document.querySelector('#p-fs'));
  if (hasPause) { await dp.click('#p-fs'); await dp.waitForTimeout(400); }
  const pon = await dp.evaluate(() => ({ fs: !!document.fullscreenElement, text: document.querySelector('#p-fs')?.textContent }));
  ok('computer: the pause menu has a Full screen button that works', hasPause && pon.fs && /Leave full screen/.test(pon.text), JSON.stringify({ hasPause, ...pon }));
  await dctx.close();
  // inside a page that doesn't allow full screen (like a preview), the button explains instead
  const fctx = await b.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
  const fp = await fctx.newPage(); fp.on('pageerror', (e) => errs.push(e.message));
  await fp.setContent(`<html><body style="margin:0"><iframe src="http://localhost:${PORT}/?test&solo" style="border:0;width:100vw;height:100vh"></iframe></body></html>`);
  const fr = await (await fp.waitForSelector('iframe')).contentFrame();
  await fr.waitForSelector('#b-fs', { timeout: 60000 }); await fr.tap('#b-fs'); await fp.waitForTimeout(400);
  const adv = await fr.evaluate(() => document.querySelector('.modal')?.textContent || '');
  ok('where full screen is blocked, the button says why and what to do', /own web address/.test(adv), adv.replace(/\s+/g, ' ').slice(0, 80));
  await fctx.close();
}

// ================= on this device =================
const p = await phone('&solo');
const title = await g(p, () => ({ play: !!document.querySelector('#b-play'), join: !!document.querySelector('#b-join'), chip: !!document.querySelector('#pc'), gear: !!document.querySelector('#b-settings'), modes: document.querySelectorAll('.mode').length, buttons: document.querySelectorAll('#title .btn').length, big: document.querySelector('#b-play').offsetWidth, char: window.__snowtopia.profile.data.char }));
ok('title: one big Play button, your character and a gear; no list of modes, and with nobody to join, no Join family', title.play && !title.join && title.chip && title.gear && title.modes === 0 && title.buttons === 0 && title.big > 300, JSON.stringify(title));
await p.tap('#b-play');
await inGame(p, 'freeRoam');
await p.waitForTimeout(800);
const first = await g(p, () => ({ local: window.__snowtopia.game.transport.kind === 'local', newbie: document.body.classList.contains('newbie'), build: getComputedStyle(document.querySelector('.t-buildbtn')).display }));
ok('Play drops you straight into Adventure, and new players start without the build button', first.local && first.newbie && first.build === 'none', JSON.stringify(first));
await p.waitForFunction(() => !!window.__snowtopia.ui.coach, null, { timeout: 8000 });
await g(p, () => { const a = window.__snowtopia; a.hold = true; a.ui.coach.skip(); });
const after = await g(p, () => ({ newbie: document.body.classList.contains('newbie'), build: getComputedStyle(document.querySelector('.t-buildbtn')).display }));
ok('after Snowball School (or skipping it) the build button turns up', !after.newbie && after.build !== 'none', JSON.stringify(after));
const step = (pg, n) => pg.evaluate((n) => window.__snowtopia.stepFrames(n, 1 / 30), n);
const place = (pg, x, z, yaw = 0) => pg.evaluate(([x, z, yaw]) => {
  const g = window.__snowtopia.game, room = g.transport.room, me = room.players.get(g.me.id), y = room.world.groundAt(x, z, 5).y;
  me.m.x = x; me.m.z = z; me.m.y = y; me.allowT = 2; me.lastStateT = room.time;
  g.me.m.x = x; g.me.m.y = y; g.me.m.z = z; g.me.m.vx = g.me.m.vz = 0; g.rig.yaw = yaw; g.rig.pitch = -0.15; g.lastLookT = 1e9;
}, [x, z, yaw]);
const panel = (pg) => pg.evaluate(() => { const e = document.querySelector('#cpanel'); return { on: !!e && !e.classList.contains('hidden'), text: e ? e.querySelector('.cp-h')?.textContent : '', modes: e ? e.querySelectorAll('[data-cm]').length : 0, horn: !!(e && e.querySelector('#cp-horn')) }; });

// "Go to" (v0.45) has a tile of its own in the menu; on this device there's nobody to play with, so no Family tile
await p.tap('#t-menu'); await p.waitForTimeout(200); const tl = await g(p, () => [...document.querySelectorAll('.tile span')].map((e) => e.textContent)); ok('the menu has a Go to tile, and no Family one where there\'s no family to join', tl.includes('Go to') && !tl.includes('Family'), tl.join());
await g(p, () => [...document.querySelectorAll('.tile')].find((e) => /Go to/.test(e.textContent)).click()); await p.waitForTimeout(200);
const fs1 = await g(p, () => ({ code: document.querySelectorAll('.famcode .pic').length, castle: !!document.querySelector('#go-castle'), n: document.querySelectorAll('.place').length, text: document.querySelector('.modal .panel').textContent }));
ok('five places with pictures, and nothing about servers', fs1.code === 0 && fs1.castle && fs1.n === 5 && /Go to/.test(fs1.text) && !/server|Render|hosted|Nobody else/i.test(fs1.text), JSON.stringify({ ...fs1, text: fs1.text.slice(0, 90) }));
await p.tap('#go-castle'); await step(p, 3);
const at = await g(p, () => { const m = window.__snowtopia.game.me.m; return [m.x, m.z]; });
ok('"The castle" takes you to the circles', Math.hypot(at[0] - 0, at[1] - 37) < 2.5, JSON.stringify(at));
await step(p, 4);
const p0 = await panel(p);
ok('near the castle the battle panel invites you onto a circle', p0.on && /circle/.test(p0.text) && p0.modes === 3 && p0.horn, JSON.stringify(p0));
await p.screenshot({ path: path.join(OUT, 'family-circles.png') });
await place(p, 8, 40, Math.PI); await step(p, 8);
const p1 = await panel(p);
ok('standing on the blue circle starts a countdown', p1.on && /starts in/.test(p1.text), JSON.stringify(p1));
// talking, or in a menu, on a circle: the battle waits (v0.44.1: Sergeant Sleet's reward used to get cut off)
await g(p, () => window.__snowtopia.ui.dialog(window.__snowtopia.game, { npc: 'sergeant', lines: ['One.', 'Two.'] })); await step(p, 4); await step(p, 30 * 8);
const held = await panel(p), stay = await g(p, () => ({ mode: window.__snowtopia.game.mode.id, dlg: !!document.querySelector('.dialog'), t: window.__snowtopia.game.transport.room.castle.t }));
ok('while somebody\'s talking the countdown stops, for as long as it takes', stay.mode === 'freeRoam' && stay.dlg && stay.t >= 4 && /No rush/.test(held.text), JSON.stringify({ held, stay })); await p.screenshot({ path: path.join(OUT, 'family-waiting.png') });
await g(p, () => { const u = window.__snowtopia.ui; u.closeDialog(); u.lootReveal({ launcher: 'blizzard' }); }); await step(p, 30 * 6); const loot = await g(p, () => ({ mode: window.__snowtopia.game.mode.id, card: !!document.querySelector('.loot.cardpop') })); ok('...and while you\'re looking at a new launcher', loot.mode === 'freeRoam' && loot.card, JSON.stringify(loot));
await g(p, () => { window.__snowtopia.ui.cardTill = 0; document.querySelectorAll('.loot').forEach((e) => e.remove()); }); await step(p, 12); ok('then it carries on', /starts in/.test((await panel(p)).text), JSON.stringify(await panel(p)));
// Sergeant Sleet himself: by the path, and nowhere near a circle
await g(p, () => { window.__sl = window.__snowtopia.game.L.npcs.find((n) => n.id === 'sergeant'); }); await place(p, ...(await g(p, () => [window.__sl.x + 1.2, window.__sl.z - 1.2])), 0); await step(p, 20);
const sl = await g(p, () => ({ prompt: window.__snowtopia.game.prompt && window.__snowtopia.game.prompt.label, on: window.__snowtopia.game.castle.on.length })); await g(p, () => window.__snowtopia.game.prompt.act()); await step(p, 6); const talk = await g(p, () => ({ h: document.querySelector('.dialog h3') && document.querySelector('.dialog h3').textContent, mode: window.__snowtopia.game.mode.id })); await p.screenshot({ path: path.join(OUT, 'family-sleet.png') });
ok('Sergeant Sleet stands beside the path, clear of both circles, and you can talk to him in peace', /Sergeant Sleet/.test(sl.prompt) && sl.on === 0 && talk.h === 'Sergeant Sleet' && talk.mode === 'freeRoam', JSON.stringify({ sl, talk })); await g(p, () => window.__snowtopia.ui.closeDialog()); await place(p, 8, 40, Math.PI); await step(p, 8);
await p.tap('[data-cm=freezeTag]'); await step(p, 3);
const picked = await g(p, () => ({ mode: window.__snowtopia.game.castle.mode, pressed: document.querySelector('[data-cm=freezeTag]').getAttribute('aria-pressed') }));
ok('tapping a picture picks the game', picked.mode === 'freezeTag' && picked.pressed === 'true', JSON.stringify(picked));
await p.screenshot({ path: path.join(OUT, 'family-countdown.png') });
await step(p, 150);
await g(p, () => { window.__snowtopia.hold = false; });
await inGame(p, 'freezeTag');
await g(p, () => { window.__snowtopia.hold = true; });
const bt = await g(p, () => { const gm = window.__snowtopia.game, r = gm.transport.room, bots = [...r.players.values()].filter((q) => q.bot); return { team: gm.me.team, one: r.oneMatch, n: r.players.size, labelled: bots.every((q) => q.name.startsWith('Bot ')), match: !!gm.connInfo.match }; });
ok('off to Freeze Tag on Team Frost (your circle), bots fill the teams and are labelled as bots', bt.team === 'frost' && bt.one && bt.n === 8 && bt.labelled && bt.match, JSON.stringify(bt));
await g(p, () => { const r = window.__snowtopia.game.transport.room; r.endMatch('frost', 'limit'); });
await step(p, 6);
const end = await g(p, () => ({ back: !!document.querySelector('#back-now'), text: document.querySelector('.end-next')?.textContent, again: !!document.querySelector('#stay') }));
ok('at the end: "Back to the snow", not another match', end.back && /Back to the snow/.test(end.text) && !end.again, JSON.stringify(end));
await p.screenshot({ path: path.join(OUT, 'family-end.png') });
await p.tap('#back-now');
await g(p, () => { window.__snowtopia.hold = false; });
await inGame(p, 'freeRoam');
await p.waitForTimeout(600);
const home = await g(p, () => { const m = window.__snowtopia.game.me.m; return { x: m.x, z: m.z, transit: !!document.querySelector('.transit:not(.out)') }; });
ok('...and you\'re back in Adventure at the castle circles', Math.hypot(home.x, home.z - 37) < 4 && !home.transit, JSON.stringify(home));
await p.context().close();

// ================= online: family world, horn, battle together =================
const A = await phone(''), B = await phone('');
const famA = await g(A, () => window.__snowtopia.familyCode());
await A.tap('#b-play');
await inGame(A, 'freeRoam');
const aw = await g(A, () => ({ code: window.__snowtopia.game.code, ws: window.__snowtopia.game.transport.kind === 'ws' }));
ok('online: Play opens your family world under your picture code', aw.ws && aw.code === famA, JSON.stringify({ ...aw, famA }));
await B.tap('#b-join'); await B.waitForTimeout(200);
for (const l of famA) await B.tap(`.padpic[data-l="${l}"]`);
await B.tap('#join');
await inGame(B, 'freeRoam');
await sleep(1200);
for (const pg of [A, B]) await g(pg, () => { const c = window.__snowtopia.ui.coach || window.__snowtopia.game.coach; if (c) c.skip(); });
const both = await g(A, () => [...window.__snowtopia.game.players.values()].filter((q) => !q.info.bot && !q.info.imp).map((q) => q.info.name));
ok('family join with the picture keypad: both in one world', both.length === 2, JSON.stringify(both));
// A goes to the castle from the Family sheet and blows the horn from the battle panel
await g(A, () => window.__snowtopia.ui.familySheet(window.__snowtopia.game));
const list = await g(A, () => document.querySelectorAll('[data-go]').length);
ok('the Family sheet lists who\'s here, with Go to', list === 1, String(list));
await A.tap('#tocastle'); await sleep(900);
await waitSel(A, '#cpanel:not(.hidden) #cp-horn', 'battle panel at the castle');
await A.tap('#cp-horn');
await waitSel(B, '.horncard', 'horn card');
const card = await g(B, () => document.querySelector('.horncard').textContent);
ok('the battle horn reaches family with a one-tap Go', /calling everyone/.test(card), card.slice(0, 80));
await B.screenshot({ path: path.join(OUT, 'family-horn.png') });
await B.tap('#hc-go'); await sleep(900);
const bAt = await g(B, () => { const m = window.__snowtopia.game.me.m; return [m.x, m.z]; });
ok('"Go!" takes you to the castle circles', Math.hypot(bAt[0], bAt[1] - 37) < 2.5, JSON.stringify(bAt));
// both step onto the circles (right after arriving, while the server allows the hop)
const hop = (pg, x) => pg.evaluate((x) => { const m = window.__snowtopia.game.me.m; m.x = x; m.z = 40; m.vx = m.vz = 0; }, x);
await sleep(2200); // teleport cooldowns
const pre = await Promise.all([A, B].map((pg) => pg.evaluate(() => { const m = window.__snowtopia.game.me.m; return [m.x, m.z]; })));
await Promise.all([A, B].map((pg) => pg.evaluate(() => window.__snowtopia.game.send({ t: 'goto', to: 'castle' }))));
// hop once the Room's move has arrived (a busy page can take a while to read it; hopping first would be undone)
await Promise.all([A, B].map((pg, i) => pg.waitForFunction(([x, z]) => { const m = window.__snowtopia.game.me.m; return Math.hypot(m.x - x, m.z - z) > 0.01; }, pre[i], { timeout: 1500 }).catch(() => {})));
await Promise.all([hop(A, -8), hop(B, 8)]);
await sleep(1500);
const onC = await Promise.all([A, B].map((pg) => pg.evaluate(() => { const gm = window.__snowtopia.game, c = gm.castle; return { at: [gm.me.m.x.toFixed(1), gm.me.m.z.toFixed(1)], n: c && c.n, on: c && c.on }; })));
ok('both standing on the circles start the countdown', onC.every((c) => c.on && c.on.length === 2 && c.n > 0), JSON.stringify(onC));
await Promise.all([inGame(A, 'teamBattle'), inGame(B, 'teamBattle')]);
await sleep(1500);
const ba = await g(A, () => ({ code: window.__snowtopia.game.code, team: window.__snowtopia.game.me.team, ws: window.__snowtopia.game.transport.kind }));
const bb = await g(B, () => ({ code: window.__snowtopia.game.code, team: window.__snowtopia.game.me.team }));
ok('both on the circles: off to one private battle together, on the circles\' teams', ba.ws === 'ws' && ba.code === bb.code && /^[a-z0-9]{6}$/.test(ba.code) && ba.team === 'peppermint' && bb.team === 'frost', JSON.stringify({ ba, bb }));
await A.screenshot({ path: path.join(OUT, 'family-battle.png') });
// A heads back early: back in the family world at the circles, where the battle is shown as on
await g(A, () => window.__snowtopia.backToWorld());
await inGame(A, 'freeRoam'); await sleep(1500);
const back = await g(A, () => { const gm = window.__snowtopia.game; return { code: gm.code, live: !!(gm.castle && gm.castle.live), d: Math.hypot(gm.me.m.x, gm.me.m.z - 37) }; });
ok('back to the family world at the circles, which show the battle is still on', back.code === famA && back.live && back.d < 4, JSON.stringify(back));
await A.screenshot({ path: path.join(OUT, 'family-back.png') });

ok('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
console.log(res.join('\n'));
console.log(res.some((r) => r.startsWith('FAIL')) ? 'FAMILY CHECKS FAILED' : 'FAMILY OK');
await b.close(); srv.kill();
process.exit(res.some((r) => r.startsWith('FAIL')) ? 1 : 0);
