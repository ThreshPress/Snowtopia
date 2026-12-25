// Browser checks for the RPG layer (v0.8): trophies, locker slots, mastery unlocks, crits, perfect dodge + counter,
// streaks, item cards, achievements, the Imp Chief and its treasure beam, daily bounties and launcher stars.
// Phone landscape with touch. Needs Playwright + Chrome like run.mjs. Screenshots go to tests/e2e/out/rpg-*.png.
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
const PORT = 4200 + Math.floor(Math.random() * 50);
const BASE = `http://localhost:${PORT}/?test&solo`; // solo: Play stays on this device (the suite drives the in-browser room)
const srv = spawn(process.execPath, ['server/index.js'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT) } });
for (let i = 0; i < 50; i++) { try { if ((await fetch(`http://localhost:${PORT}/healthz`)).ok) break; } catch (e) { /* wait */ } await new Promise((r) => setTimeout(r, 100)); }
const launchOpts = { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] };
if (fs.existsSync('/usr/bin/google-chrome')) launchOpts.executablePath = '/usr/bin/google-chrome';
const W = +(process.env.W || 844), H = +(process.env.H || 390);
const b = await pw.chromium.launch(launchOpts);
const ctx = await b.newContext({ viewport: { width: W, height: H }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
const p = await ctx.newPage(); const errs = [], results = [];
p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/ERR_FAILED|fonts/.test(m.text())) errs.push(m.text()); });
await p.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
const ok = (name, cond, info = '') => { results.push((cond ? 'PASS ' : 'FAIL ') + name + (info ? ' (' + info + ')' : '')); };
const shot = (n) => p.screenshot({ path: path.join(OUT, `rpg-${n}.png`) });
await p.goto(BASE); await p.waitForSelector('#title', { timeout: 60000 });
await p.evaluate(() => { const d = window.__snowtopia.profile.data; d.tips.gestures = 1; d.tips.tipCounter = 1; });
ok('title: one big Play button and your character (trophies live in the game menu now)', (await p.isVisible('#b-play')) && (await p.isVisible('#pc')) && !(await p.$('#b-troph')));
await shot('title');
// Trophies
await p.evaluate(() => window.__snowtopia.ui.trophiesModal()); await p.waitForTimeout(300);
const nAch = await p.$$eval('.ach', (e) => e.length);
ok('trophies: achievements listed', nAch >= 25, nAch + ' achievements');
await shot('trophies');
await p.tap('[data-tab=mastery]'); await p.waitForTimeout(200);
ok('trophies: mastery tab shows 6 characters', (await p.$$eval('.mrow', (e) => e.length)) === 6);
await shot('mastery');
await p.tap('#back'); await p.waitForTimeout(200);
// Characters: aurora palette is locked, new slots exist
await p.tap('#pc'); await p.waitForTimeout(500);
const locked = await p.$$eval('.sw.shiny', (e) => e.map((x) => x.classList.contains('locked')));
ok('locker: Aurora colours start locked', locked.length === 1 && locked[0]);
ok('locker: trail, finisher and title slots', (await p.$$eval('[data-slot]', (e) => new Set(e.map((x) => x.dataset.slot)).size)) === 3);
// unlock via mastery: give Jingle 700 XP of mastery through a reward
await p.evaluate(() => { const pr = window.__snowtopia.profile; pr.data.char = 'jingle'; pr.applyReward({ xp: 700 }); });
ok('mastery 2 unlocks the Aurora colours', await p.evaluate(() => window.__snowtopia.profile.data.cosmetics.includes('pal_jingle')));
await p.tap('#back'); await p.waitForTimeout(200); await p.tap('#pc'); await p.waitForTimeout(500);
await p.tap('.sw.shiny'); await p.waitForTimeout(800);
ok('locker: Aurora palette equips', await p.evaluate(() => window.__snowtopia.profile.data.cos.palette === 3));
// give a few rewards and equip them
await p.evaluate(() => { const d = window.__snowtopia.profile.data; for (const c of ['title_sharp', 'trail_rainbow', 'fin_confetti', 'hat_wizard', 'scarf_candy']) d.cosmetics.push(c); d.cos.title = 'title_sharp'; d.cos.trail = 'trail_rainbow'; d.cos.fin = 'fin_confetti'; d.cos.hat = 'hat_wizard'; d.cos.scarf = 'scarf_candy'; window.__snowtopia.profile.save(); });
await p.tap('#back'); await p.waitForTimeout(200); await p.tap('#pc'); await p.waitForTimeout(900);
await shot('locker');
await p.tap('#back'); await p.waitForTimeout(200);

// ---- Battle: crits, streaks, perfect dodge ----
await p.evaluate(() => window.__snowtopia.startSolo('teamBattle', 8));
await p.waitForFunction(() => window.__snowtopia.game && window.__snowtopia.game.me && window.__snowtopia.game.transport.room && window.__snowtopia.game.transport.room.state === 'playing', null, { timeout: 30000 });
await p.waitForTimeout(1500);
const crit = await p.evaluate(async () => {
  const g = window.__snowtopia.game, room = g.transport.room, me = room.players.get(g.me.id);
  const foe = [...room.players.values()].find((q) => q.bot && q.team !== me.team);
  // stand the foe right in front of me, then throw a fully charged snowball (Packed Tight perk = crit)
  const yaw = g.rig.yaw, fx = me.m.x + Math.sin(yaw) * 5, fz = me.m.z + Math.cos(yaw) * 5; foe.invuln = 0; foe.dodgeT = 0;
  const pin = setInterval(() => { for (const q of room.players.values()) if (q.bot && q !== foe) { q.m.x = me.m.x - Math.sin(yaw) * 9; q.m.z = me.m.z - Math.cos(yaw) * 9; q.brain.throwT = 2; q.brain.windup = 0; } /* (everyone else out of the way) */ foe.warmth = Math.max(foe.warmth, 60); foe.brain.throwT = 2; foe.m.x = fx; foe.m.z = fz; foe.m.y = me.m.y; foe.m.vx = foe.m.vz = 0; foe.dodgeT = 0; foe.invuln = 0; }, 5); setTimeout(() => clearInterval(pin), 2100);
  foe.m.x = fx; foe.m.z = fz; foe.m.y = me.m.y;
  await new Promise((r) => setTimeout(r, 400)); // (let the pin work first: a friend walking by could take the snowball)
  const got = [];
  const orig = g.on_hit.bind(g); g.on_hit = (m) => { got.push(m); orig(m); };
  g.aimPoint = [foe.m.x, foe.m.y + 0.8, foe.m.z];
  g.fire(1);
  for (let i = 0; i < 40 && !got.some((m) => m.id === foe.id && m.by === me.id); i++) await new Promise((r) => setTimeout(r, 50)); // (until it lands: a slow machine takes a while)
  g.on_hit = orig;
  return got.filter((m) => m.id === foe.id).map((m) => m.cr + ':' + m.d + ':' + (m.f || ''));
});
ok('crit: a fully charged snowball lands a PACKED crit', crit.some((c) => c.startsWith('packed')), crit.join(','));
await shot('crit');
// streak: two freezes already, the third announces "On a Roll"
const stk = await p.evaluate(async () => {
  const g = window.__snowtopia.game, room = g.transport.room, me = room.players.get(g.me.id);
  const foes = [...room.players.values()].filter((q) => q.bot && q.team !== me.team && !q.frozen);
  const seen = []; const orig = g.on_stk.bind(g); g.on_stk = (m) => { seen.push(m.n); orig(m); };
  for (let i = 0; i < 3; i++) room.freeze(foes[i], me);
  await new Promise((r) => setTimeout(r, 300));
  g.on_stk = orig;
  return { seen, banner: !!document.querySelector('.streakban'), best: window.__snowtopia.profile.data.life.bestStreak };
});
ok('streak: 3 in a row announces On a Roll', stk.seen.includes(3) && stk.banner, JSON.stringify(stk));
await p.waitForTimeout(250); await shot('streak');
// perfect dodge: slide as a snowball arrives -> pd, counter window
await p.waitForTimeout(2200);
const pd = await p.evaluate(async () => {
  const g = window.__snowtopia.game, room = g.transport.room, me = room.players.get(g.me.id);
  const foe = [...room.players.values()].find((q) => q.bot && q.team !== me.team && !q.frozen);
  foe.m.x = me.m.x + 6; foe.m.z = me.m.z; foe.m.y = me.m.y;
  me.slideCdS = 0; me.frozen = false; room.onSlide(me);
  const o = [foe.m.x, foe.m.y + 1.3, foe.m.z], v = [-27, 1.5, 0];
  const before = me.warmth;
  room.doThrow(foe, 'snowball', o, v, 0, 900);
  for (let i = 0; i < 40 && !(me.stats.pdodges && g.counterUntil > g.now); i++) await new Promise((r) => setTimeout(r, 50));
  return { pdodges: me.stats.pdodges, counter: room.time < me.counterT, ui: g.counterUntil > g.now, warmthUp: me.warmth >= before };
});
ok('perfect dodge: dodging a snowball mid-slide counts, warms you and readies a counter', pd.pdodges === 1 && pd.counter && pd.ui && pd.warmthUp, JSON.stringify(pd));
// the counter throw crits (straight away: a screenshot in between can take longer than the counter lasts)
const ctr = await p.evaluate(async () => {
  const g = window.__snowtopia.game, room = g.transport.room, me = room.players.get(g.me.id);
  const foe = [...room.players.values()].find((q) => q.bot && q.team !== me.team && !q.frozen);
  const yaw = g.rig.yaw, fx = me.m.x + Math.sin(yaw) * 5, fz = me.m.z + Math.cos(yaw) * 5; foe.invuln = 0; foe.dodgeT = 0;
  const pin = setInterval(() => { for (const q of room.players.values()) if (q.bot && q !== foe) { q.m.x = me.m.x - Math.sin(yaw) * 9; q.m.z = me.m.z - Math.cos(yaw) * 9; q.brain.throwT = 2; q.brain.windup = 0; } /* (everyone else out of the way) */ foe.warmth = Math.max(foe.warmth, 60); foe.brain.throwT = 2; foe.m.x = fx; foe.m.z = fz; foe.m.y = me.m.y; foe.m.vx = foe.m.vz = 0; foe.dodgeT = 0; foe.invuln = 0; }, 5); setTimeout(() => clearInterval(pin), 2100);
  foe.m.x = fx; foe.m.z = fz; foe.m.y = me.m.y;
  const got = []; const orig = g.on_hit.bind(g); g.on_hit = (m) => { got.push(m); orig(m); };
  for (const q of room.players.values()) if (q.bot && q !== foe) { q.m.x = me.m.x - Math.sin(yaw) * 9; q.m.z = me.m.z - Math.cos(yaw) * 9; } // (out of the way before it's thrown, not just after)
  g.aimPoint = [foe.m.x, foe.m.y + 0.7, foe.m.z]; me.lastThrow = -99; g.me.lastThrow = 0;
  g.fire(0);
  for (let i = 0; i < 40 && !got.some((m) => m.id === foe.id && m.by === me.id); i++) await new Promise((r) => setTimeout(r, 50));
  g.on_hit = orig;
  return got.filter((m) => m.id === foe.id).map((m) => m.cr + ':' + m.d + ':' + (m.f || ''));
});
ok('counter: the throw after a perfect dodge crits', ctr.some((c) => c.startsWith('counter')), ctr.join(','));
await shot('pdodge');
// item card
await p.evaluate(() => window.__snowtopia.ui.lootReveal({ launcher: 'golden', star: 3, loot: true }));
await p.waitForTimeout(300); // (looked at before the picture: on a slow machine the card's gone again by the time it's taken)
ok('item card shows stars and the perk', await p.evaluate(() => !!document.querySelector('.icard .stars') && /Midas Touch/.test(document.querySelector('.icard').textContent))); await shot('card');
await p.evaluate(() => document.querySelectorAll('.loot').forEach((l) => l.remove()));
// achievement banner
const ach = await p.evaluate(() => { const g = window.__snowtopia.game; g.track('pdodges', 40); return Object.keys(window.__snowtopia.profile.data.ach); });
ok('achievements unlock from lifetime stats', ach.includes('dodge_30'), ach.join(','));
await p.waitForTimeout(500); await shot('achievement');
await p.evaluate(() => window.__snowtopia.leaveGame && window.__snowtopia.leaveGame());
await p.waitForTimeout(800);

// ---- Adventure: Imp Chief, bounties, beams ----
await p.waitForSelector('#title', { timeout: 20000 }).catch(() => {});
await p.tap('#b-play');
await p.waitForFunction(() => window.__snowtopia.game && window.__snowtopia.game.me && window.__snowtopia.game.transport.room, null, { timeout: 30000 });
await p.waitForTimeout(2500);
const adv = await p.evaluate(async () => {
  const g = window.__snowtopia.game, room = g.transport.room, me = room.players.get(g.me.id);
  const chief = [...room.players.values()].find((q) => q.chief);
  const bounty = g.profile.data.bounty;
  // walk up to the chief and look at it
  me.m.x = chief.m.x - 7; me.m.z = chief.m.z - 7; me.m.y = room.world.groundAt(me.m.x, me.m.z, 60).y;
  g.me.m.x = me.m.x; g.me.m.z = me.m.z; g.me.m.y = me.m.y; chief.brain.calmT = 99;
  g.rig.yaw = Math.atan2(chief.m.x - me.m.x, chief.m.z - me.m.z);
  return { chief: !!chief, chiefWarmth: chief && chief.maxWarmth, view: chief && g.players.get(chief.id) && g.players.get(chief.id).view.root.scale[0], bounty: bounty && bounty.ids, hud: document.querySelector('#quest') && document.querySelector('#quest').textContent };
});
ok('adventure: an Imp Chief roams with extra warmth', adv.chief && adv.chiefWarmth > 200 && adv.view > 1.5, JSON.stringify({ w: adv.chiefWarmth, s: adv.view }));
ok('adventure: today\'s 3 bounties arrive', adv.bounty && adv.bounty.length === 3, (adv.bounty || []).join(','));
await p.waitForTimeout(1200); await shot('chief');
const drop = await p.evaluate(async () => {
  const g = window.__snowtopia.game, room = g.transport.room, me = room.players.get(g.me.id);
  const chief = [...room.players.values()].find((q) => q.chief);
  room.freeze(chief, me);
  // the chief poofs 1.4 s of game time after freezing (a slow software GPU can stretch that in wall time)
  let gift = null;
  for (let i = 0; i < 40 && !gift; i++) { await new Promise((r) => setTimeout(r, 250)); gift = [...room.ents.values()].find((e) => e.kind === 'gift' && e.tier === 'chief'); }
  await new Promise((r) => setTimeout(r, 400));
  return { gift: !!gift, rr: gift && gift.rr, chiefs: g.profile.data.life.chiefs | 0, beam: !!(gift && g.ents.get(gift.id) && g.ents.get(gift.id).node.beamCol) };
});
ok('Imp Chief drops treasure with a rarity beam', drop.gift && drop.beam && ['rare', 'epic', 'legendary', 'mythic'].includes(drop.rr), JSON.stringify(drop));
ok('freezing the Imp Chief counts for its achievement', drop.chiefs === 1);
await p.waitForTimeout(400); await shot('beam');
// bounty progress through the server
const bty = await p.evaluate(async () => {
  const g = window.__snowtopia.game, room = g.transport.room, me = room.players.get(g.me.id);
  const k = me.bounty.ids.find((q) => !me.bounty.done.includes(q)); // (one that isn't done yet: the Imp Chief may have been one of today's)
  const coins0 = me.coins;
  for (let i = 0; i < 40 && !me.bounty.done.includes(k); i++) room.bountyEvent(me, k); // (whatever today's first one needs)
  await new Promise((r) => setTimeout(r, 300));
  return { k, done: g.profile.data.bounty.done, coins: me.coins - coins0 };
});
ok('bounty completes and pays coins', bty.done.includes(bty.k) && bty.coins > 0, JSON.stringify(bty));
// star up: finding a launcher you own
const star = await p.evaluate(async () => {
  const g = window.__snowtopia.game, room = g.transport.room, me = room.players.get(g.me.id);
  room.reward(me, { launcher: 'snowball' }, 'Found a launcher', true);
  await new Promise((r) => setTimeout(r, 300));
  return { server: me.stars.snowball, local: g.profile.data.stars.snowball, card: !!document.querySelector('.icard'), chip: document.querySelector('.lootchip')?.textContent || '' };
});
// (v0.19: a launcher you already have shows a small chip, not the big card that covered the screen)
ok('a duplicate launcher powers up (+1 star), shown as a small chip', star.server === 1 && star.local === 1 && !star.card && /Powered up ★/.test(star.chip), JSON.stringify(star));
await shot('starup');
console.log(results.join('\n'));
const bad = results.some((r) => r.startsWith('FAIL')) || errs.length;
console.log(errs.length ? 'page errors: ' + errs.join(' | ') : 'no page errors');
console.log(bad ? 'RPG CHECKS FAILED' : 'RPG OK');
await b.close(); srv.kill();
process.exit(bad ? 1 : 0);
