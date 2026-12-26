// Browser checks for v0.23's way-finding and wardrobe, phone landscape, clock held and stepped:
//  - the quest helper: a new player gets a gold marker over the villager with a quest (above their tag, with a
//    distance); turned away, it waits at the edge of the screen with an arrow; "Follow" in the quest list picks
//    which quest it follows; Settings can turn it off; with Tinsel's quest it points at the frosted door, and down
//    in the delve the quest box says what to do next (freeze the imps, thaw the cannon, light the boilers...)
//  - the map marker: holding a spot on the map drops a blue marker (saved), it shows in the world and on the
//    minimap, tapping it on the map takes it away, and walking there clears it
//  - the Backpack's Outfit tab: wear a hat you own mid-game and the server and your character both change; one
//    you haven't found isn't there
// Then a phone held upright: the markers stay on screen. No page errors. Screenshots in tests/e2e/out/guide-*.png.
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
const PORT = 4450 + Math.floor(Math.random() * 50);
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
const ok = (n, c, info) => res.push((c ? 'PASS ' : 'FAIL ') + n + (info ? ' ' + info : ''));
const shot = (n) => p.screenshot({ path: path.join(OUT, 'guide-' + n + '.png') });
await p.goto(BASE); await p.waitForSelector('#title', { timeout: 60000 });
await p.evaluate(() => { const a = window.__snowtopia; Object.assign(a.profile.data.tips, { gestures: 1, school: 1, tipBlock: 1, tipCounter: 1, build2: 1 }); a.profile.data.wonderDay = 99999; delete a.profile.data.pin; delete a.profile.data.track; a.settings.set('guide', true); });
await p.tap('#b-play');
await p.waitForFunction(() => window.__snowtopia.game && window.__snowtopia.game.me && window.__snowtopia.game.me.m && window.__snowtopia.game.transport.room, null, { timeout: 40000 });
await p.waitForTimeout(1500);
await p.evaluate(() => {
  const a = window.__snowtopia, g = a.game; a.hold = true;
  if (g.coach) { g.coach.remove && g.coach.remove(); g.coach = null; }
  a.ui.closeModal(); a.ui.closeDialog && a.ui.closeDialog();
  window.__me = () => g.transport.room.players.get(g.me.id);
  window.__put = (x, y, z, yaw) => { for (const m of [window.__me().m, g.me.m]) { m.x = x; m.y = y; m.z = z; m.vx = m.vy = m.vz = 0; } if (yaw !== undefined) { g.me.yaw = yaw; g.rig.yaw = yaw; } };
  window.__face = (x, z) => { const m = g.me.m, yaw = Math.atan2(x - m.x, z - m.z); g.me.yaw = yaw; g.rig.yaw = yaw; g.rig.pitch = -0.08; };
  window.__wp = () => [...document.querySelectorAll('.wp')].filter((e) => e.style.display !== 'none').map((e) => { const r = e.querySelector('.wp-b').getBoundingClientRect(); return { edge: e.classList.contains('edge'), pin: e.classList.contains('pin'), d: e.querySelector('.wp-d').textContent, l: e.querySelector('.wp-l').textContent, x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
});
const step = (n = 20) => p.evaluate((n) => window.__snowtopia.stepFrames(n, 1 / 60), n);

// ---- 1. a new player: the gold marker points at the villager with a quest
await p.evaluate(() => { const g = window.__snowtopia.game, mayor = g.L.npcs.find((n) => n.id === 'mayor'); window.__put(mayor.x + 12, g.world.T.heightAt(mayor.x + 12, mayor.z + 9) + 0.05, mayor.z + 9); window.__face(mayor.x, mayor.z); });
await step(30);
let w = await p.evaluate(() => ({ wp: window.__wp(), obj: window.__snowtopia.game.guide.obj, tag: (() => { const g = window.__snowtopia.game; const t = window.__snowtopia.ui.npcTags.find((q) => q.n.id === 'mayor'); return t && t.e.style.display !== 'none' ? t.e.getBoundingClientRect().top : null; })() }));
const gold = w.wp.find((q) => !q.pin);
ok('a new player sees a gold marker over the villager with a quest, with how far it is', gold && !gold.edge && /^\d+ m$/.test(gold.d) && w.obj && /Mayor/.test(w.obj.label), JSON.stringify(w));
ok('the marker sits above the villager\'s own tag (their ! stays visible)', gold && w.tag !== null && gold.y + 17 < w.tag + 4, JSON.stringify({ g: gold && gold.y, tag: w.tag }));
await shot('1-start');
await p.evaluate(() => { const g = window.__snowtopia.game; g.rig.yaw += Math.PI; g.me.yaw = g.rig.yaw; });
await step(20);
w = await p.evaluate(() => window.__wp());
const back = w.find((q) => !q.pin);
ok('turned away, the marker waits at the edge of the screen with an arrow', back && back.edge && back.x > 30 && back.x < 814 && back.y > 30 && back.y < 360, JSON.stringify(w));
await shot('2-behind');

// ---- 1b. "Open a wrapped present" (v0.44.1): the marker is over the nearest real one, the ones by the tree say they're for show, and walking into it counts
const pre = await p.evaluate(() => { const a = window.__snowtopia, g = a.game, q = window.__me(), R = g.transport.room, mayor = g.L.npcs.find((n) => n.id === 'mayor'); window.__was = JSON.parse(JSON.stringify(q.quests)); q.quests.welcome = { step: 1, n: 0, done: false, got: [] }; R.syncQuests(q); const tr = g.L.props.find((v) => v.type === 'presentPile'); window.__put(tr.x + 1.6, g.world.T.heightAt(tr.x + 1.6, tr.z) + 0.05, tr.z); a.stepFrames(40, 1 / 60); const o = g.guide.obj, near = [...g.L.presents].filter((c) => g.world_view.presentAlive.get(c.id)).sort((x, y) => Math.hypot(x.x - g.me.m.x, x.z - g.me.m.z) - Math.hypot(y.x - g.me.m.x, y.z - g.me.m.z))[0]; window.__face(near.x, near.z); a.stepFrames(20, 1 / 60); return { label: o && o.label, same: o && o.x === near.x && o.z === near.z, prompt: g.prompt && [g.prompt.note, g.prompt.label], quest: document.querySelector('#hud').textContent.includes('wrapped present') }; });
await shot('1b-present');
const opened = await p.evaluate(() => { const a = window.__snowtopia, g = a.game, o = g.guide.obj; window.__put(o.x + 1, g.world.T.heightAt(o.x + 1, o.z) + 0.05, o.z); a.stepFrames(40, 1 / 60); const st = window.__me().quests.welcome, v = g.guide.obj; const r = { step: st.step, next: v && v.label }; window.__me().quests = window.__was; g.transport.room.syncQuests(window.__me()); const mayor = g.L.npcs.find((n) => n.id === 'mayor'); window.__put(mayor.x + 12, g.world.T.heightAt(mayor.x + 12, mayor.z + 9) + 0.05, mayor.z + 9); a.stepFrames(30, 1 / 60); return r; });
ok('"Open a wrapped present": the gold marker is over the nearest real one, and the piles by the tree say they\'re for show', pre.label === 'Wrapped present' && pre.same && pre.prompt && pre.prompt[0] && /just for show/.test(pre.prompt[1]), JSON.stringify(pre));
ok('walking into that one counts, and the marker goes back to the Mayor', opened.step === 2 && /Mayor/.test(opened.next), JSON.stringify(opened));

// ---- 2. Settings: the quest helper can be turned off (and back on)
await p.evaluate(() => window.__snowtopia.settings.set('guide', false));
await step(20);
const off = await p.evaluate(() => window.__wp().filter((q) => !q.pin).length);
await p.evaluate(() => window.__snowtopia.settings.set('guide', true));
await step(20);
ok('Settings can turn the quest helper off', off === 0, 'markers: ' + off);

// ---- 3. two quests: Follow picks which one it points at
const fol = await p.evaluate(() => {
  const a = window.__snowtopia, g = a.game, room = g.transport.room, me = window.__me();
  me.quests.welcome = { step: 3, n: 0, done: true, got: [] };
  for (const [npc, q] of [['tinsel', 'icebound'], ['keeper', 'reindeer']]) {
    const n = g.L.npcs.find((v) => v.id === npc); window.__put(n.x + 1, n.y, n.z);
    room.message(g.me.id, { t: 'talk', npc }); room.message(g.me.id, { t: 'accept', q });
    a.stepFrames(6, 1 / 60); a.ui.closeDialog && a.ui.closeDialog();
  }
  return Object.keys(g.quests);
});
await p.evaluate(() => { const g = window.__snowtopia.game; window.__put(10, g.world.T.heightAt(10, 18) + 0.05, 18, 0); });
await step(20);
await p.evaluate(() => window.__snowtopia.ui.questSheet(window.__snowtopia.game));
await step(4);
const btns = await p.evaluate(() => [...document.querySelectorAll('[data-tr]')].map((b) => b.dataset.tr));
await p.evaluate(() => document.querySelector('[data-tr="icebound"]').click());
await step(20);
const tracked = await p.evaluate(() => ({ track: window.__snowtopia.profile.data.track, obj: window.__snowtopia.game.guide.obj && window.__snowtopia.game.guide.obj.label, pressed: !!document.querySelector('[data-tr="icebound"][aria-pressed="true"]'), quest: document.getElementById('quest').innerText }));
await shot('3-follow');
await p.evaluate(() => window.__snowtopia.ui.closeModal());
ok('the quest list has a Follow button for each quest, and following Tinsel\'s points at the frosted door', btns.length >= 2 && tracked.track === 'icebound' && /frosted door/i.test(tracked.obj || '') && tracked.pressed && /◆/.test(tracked.quest), JSON.stringify({ fol, btns, tracked }));

// ---- 4. the map: hold a spot to drop a marker, follow it, tap it to remove it
await p.evaluate(() => { const a = window.__snowtopia; a.ui.toggleMap(a.game); });
await step(6);
const cdp = await ctx.newCDPSession(p);
const hold = async (x, y, ms) => { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); await p.waitForTimeout(ms); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await p.waitForTimeout(150); };
await hold(600, 140, 750);
const pin = await p.evaluate(() => ({ pin: window.__snowtopia.profile.data.pin, saved: JSON.parse(localStorage.getItem(Object.keys(localStorage).find((k) => /snowtopia/i.test(k)) || '{}') || '{}').pin, hint: document.querySelector('.map-hint').textContent }));
await shot('4-map-pin');
ok('holding a spot on the map drops your marker there (and it is saved)', pin.pin && typeof pin.pin.x === 'number' && pin.saved && pin.saved.x === pin.pin.x, JSON.stringify(pin));
// a quick tap somewhere else only names things: the marker stays
await hold(300, 300, 60);
const still = await p.evaluate(() => !!window.__snowtopia.profile.data.pin);
ok('a quick tap elsewhere on the map leaves the marker alone', still);
await p.evaluate(() => window.__snowtopia.ui.closeModal());
await step(20);
w = await p.evaluate(() => window.__wp());
const blue = w.find((q) => q.pin);
ok('the marker shows in the world, blue, with how far it is', blue && /m$/.test(blue.d), JSON.stringify(w));
await shot('5-world-pin');
// tap it on the map to take it away
await p.evaluate(() => { const a = window.__snowtopia; a.ui.toggleMap(a.game); });
await step(6);
// (the map's own view says where the marker is drawn)
const where = await p.evaluate(() => { const a = window.__snowtopia, ms = a.ui.lastMap; const v = ms.view(), pin = a.profile.data.pin; return [v.ox + pin.x * v.s, v.oy + pin.z * v.s]; });
await hold(Math.round(where[0]), Math.round(where[1]), 60);
const gone = await p.evaluate(() => window.__snowtopia.profile.data.pin || null);
ok('tapping your marker on the map takes it away', gone === null, JSON.stringify({ where, gone }));
await p.evaluate(() => window.__snowtopia.ui.closeModal());
// drop one again and walk there: it clears itself
await p.evaluate(() => { const a = window.__snowtopia, g = a.game; g.guide.setPin(40, 30); window.__put(40.5, g.world.T.heightAt(40.5, 30) + 0.05, 30); });
await step(30);
const arrived = await p.evaluate(() => window.__snowtopia.profile.data.pin || null);
ok('walking to your marker clears it', arrived === null);

// ---- 5. the Backpack's Outfit tab
await p.evaluate(() => { const a = window.__snowtopia, d = a.profile.data; if (!d.cosmetics.includes('hat_tophat')) d.cosmetics.push('hat_tophat'); d.cosmetics = d.cosmetics.filter((c) => c !== 'hat_champ'); window.__me().cosOwned.add('hat_tophat'); a.ui.toggleInventory(a.game, 'look'); });
await step(4);
const tab = await p.evaluate(() => ({ tabs: [...document.querySelectorAll('[data-bt]')].map((b) => b.textContent.trim()), top: !!document.querySelector('[data-slot="hat"][data-id="hat_tophat"]'), champ: !!document.querySelector('[data-id="hat_champ"]'), note: (document.querySelector('.outfit-note') || {}).textContent }));
await shot('6-outfit');
await p.evaluate(() => document.querySelector('[data-slot="hat"][data-id="hat_tophat"]').click());
await step(10);
const worn = await p.evaluate(() => { const g = window.__snowtopia.game; return { server: window.__me().cos.hat, me: g.players.get(g.me.id).info.cos.hat, saved: window.__snowtopia.profile.data.cos.hat, pressed: !!document.querySelector('[data-slot="hat"][data-id="hat_tophat"][aria-pressed="true"]') }; });
ok('the Backpack has an Outfit tab with what you own (looks only), and not what you haven\'t found', tab.tabs.length === 2 && /Outfit/.test(tab.tabs[1]) && tab.top && !tab.champ && /Looks only/.test(tab.note || ''), JSON.stringify(tab));
ok('wearing a hat from the Backpack changes it on the server and on your character, mid-game', worn.server === 'hat_tophat' && worn.me === 'hat_tophat' && worn.saved === 'hat_tophat' && worn.pressed, JSON.stringify(worn));
await p.evaluate(() => window.__snowtopia.ui.closeModal());

// ---- 6. down in the delve, the quest box says what to do next
await p.evaluate(() => { const g = window.__snowtopia.game, d = g.L.delves.workshop.door; window.__put(d.out[0], d.out[1], d.out[2], -Math.PI / 2); });
await step(10);
await p.evaluate(() => { const g = window.__snowtopia.game; g.updateInteract(0.016); g.prompt && g.prompt.act(); });
await step(40);
await p.evaluate(() => { const D = [-104, 1200, -110]; window.__put(D[0], D[1] + 0.02, D[2] + 12, 0); window.__snowtopia.game.rig.pitch = -0.1; });
await step(40);
const dv = await p.evaluate(() => ({ q: document.getElementById('quest').innerText, line: window.__snowtopia.game.guide.line }));
await shot('7-delve');
ok('down in the delve, the quest box says what to do next', /Icebound Workshop/i.test(dv.q) && /Frost Imps/i.test(dv.line), JSON.stringify(dv));
// freeze the belt imps: next it's the cannon
const nx = await p.evaluate(() => {
  const g = window.__snowtopia.game, room = g.transport.room, me = window.__me();
  for (const q of [...room.players.values()]) if (q.imp && q.home && q.home.delve) { q.invuln = 0; room.damage(q, 999, me.id, null, { x: q.m.x, y: q.m.y + 1, z: q.m.z }); }
  room.time += 2; window.__snowtopia.stepFrames(30, 1 / 60);
  return { line: g.guide.line, obj: g.guide.obj && g.guide.obj.label };
});
ok('with the belt imps frozen, the helper moves on to the ribbon cannon', /cannon/i.test(nx.line) && /cannon/i.test(nx.obj || ''), JSON.stringify(nx));

// ---- 7. a phone held upright: the edge marker stays on screen
await p.setViewportSize({ width: 390, height: 844 });
await p.evaluate(() => { const g = window.__snowtopia.game; g.rig.yaw += Math.PI; g.me.yaw = g.rig.yaw; });
await step(20);
w = await p.evaluate(() => window.__wp());
ok('on a phone held upright the marker stays on screen', w.length > 0 && w.every((q) => q.x > 15 && q.x < 375 && q.y > 30 && q.y < 820), JSON.stringify(w));
await shot('8-portrait');

console.log(res.join('\n'));
const bad = res.some((r) => r.startsWith('FAIL')) || errs.length;
console.log(errs.length ? 'page errors: ' + errs.join(' | ') : 'no page errors');
console.log(bad ? 'GUIDE CHECKS FAILED' : 'GUIDE OK');
await b.close(); srv.kill();
process.exit(bad ? 1 : 0);
