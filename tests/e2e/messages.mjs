// Where messages go on phones and tablets (v0.30): every real message the game can show (tips, places, wonders, secrets,
// quests, all the achievements, a card for every launcher...) on six screens and one with notches. Each must be whole on
// the screen, with no text cut off, not on top of another, and out of the middle. Computers keep them in the middle.
// Screenshots in tests/e2e/out/messages-*.png.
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
const PORT = 4760 + Math.floor(Math.random() * 50);
const BASE = `http://localhost:${PORT}/?test&solo`;
const srv = spawn(process.execPath, ['server/index.js'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT) } });
for (let i = 0; i < 50; i++) { try { if ((await fetch(`http://localhost:${PORT}/healthz`)).ok) break; } catch (e) { /* wait */ } await new Promise((r) => setTimeout(r, 100)); }
const launchOpts = { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] };
if (fs.existsSync('/usr/bin/google-chrome')) launchOpts.executablePath = '/usr/bin/google-chrome';
const b = await pw.chromium.launch(launchOpts);

const SCREENS = [['phone', 844, 390], ['short', 740, 300], ['small', 667, 375], ['notch', 852, 393, 59], ['upright', 390, 844], ['ipad', 1180, 820], ['ipad-upright', 820, 1180]];
const res = []; let errs = [];
const ok = (n, c, info) => res.push((c ? 'PASS ' : 'FAIL ') + n + (info && !c ? ' ' + info : ''));
const open = async (w, h, touch, notch) => {
  const p = await (await b.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch })).newPage();
  p.on('pageerror', (e) => errs.push(e.message)); await p.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await p.goto(BASE); await p.waitForFunction(() => window.__snowtopia && window.__snowtopia.ui && document.querySelector('#title'), null, { timeout: 90000 });
  if (notch) await p.evaluate((n) => { const s = document.documentElement.style; s.setProperty('--safe-l', n + 'px'); s.setProperty('--safe-r', n + 'px'); }, notch);
  await p.evaluate(() => { const a = window.__snowtopia; Object.assign(a.profile.data.tips, { gestures: 1, school: 1, build2: 1 }); a.profile.data.wonderDay = 99999; a.startSolo('freeRoam', 0); });
  await p.waitForFunction(() => { const g = window.__snowtopia.game; return g && g.me && g.me.m && g.transport.room; }, null, { timeout: 60000 }); await p.waitForTimeout(1200);
  await p.evaluate(() => { const a = window.__snowtopia, g = a.game, R = g.transport.room, me = R.players.get(g.me.id); a.hold = true; R.mobs.thief = false; if (g.coach) { g.coach.remove && g.coach.remove(); g.coach = null; }
    window.__at = (x, z) => { const y = g.world.T.heightAt(x, z) + 0.05; for (const m of [me.m, g.me.m]) { m.x = x; m.z = z; m.y = y; } }; window.__at(60, 60); a.stepFrames(12, 1 / 60);
    const ui = a.ui, KIND = '.toast,.banner,.discovery,.achbanner,.lootchip,.loot,.evcard,.cpanel,.horncard,.frozenmsg,.school,.kfeed .kf,.powchips span';
    window.__clear = () => { document.querySelectorAll('.toast,.banner,.discovery,.achbanner,.lootchip,.loot,.horncard,.streakban').forEach((e) => e.remove()); ui.achQ = null; };
    // everything showing now: is it whole, is its text whole, does it keep out of the middle, is it clear of the others?
    window.__check = () => {
      if (ui.msg.fit && ui.side) ui.msg.fit();
      const W = innerWidth, H = innerHeight, up = H > W * 1.05, bad = [], L = [];
      const mid = up && W < 600 ? [0, H * 0.5, W, H * 0.8] : [W * 0.335, H * 0.2, W * 0.665, H * 0.85];
      for (const e of document.querySelectorAll(KIND)) {
        for (const q of [e, ...e.querySelectorAll('*')]) q.getAnimations && q.getAnimations().forEach((n) => { if (n.playState !== 'finished') { n.pause(); n.currentTime = Math.min(700, n.effect.getComputedTiming().endTime * 0.5); } });
        const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2) continue;
        const t = (e.innerText || '').replace(/\s+/g, ' ').slice(0, 46);
        if (r.left < -0.5 || r.top < -0.5 || r.right > W + 0.5 || r.bottom > H + 0.5) bad.push('off the screen: ' + t + ' ' + [r.left, r.top, r.right, r.bottom].map(Math.round));
        if (r.left < mid[2] && r.right > mid[0] && r.top < mid[3] && r.bottom > mid[1]) bad.push('in the middle: ' + t + ' ' + [r.left, r.top, r.right, r.bottom].map(Math.round));
        const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT); // (every line of text inside its box)
        for (let n = w.nextNode(); n; n = w.nextNode()) { if (!n.textContent.trim() || !n.parentElement.offsetParent) continue; const g = document.createRange(); g.selectNodeContents(n); for (const q of g.getClientRects()) if (q.width > 0 && (q.left < r.left - 1 || q.right > r.right + 1 || q.bottom > r.bottom + 2 || q.top < r.top - 14)) { bad.push('text cut off: ' + n.textContent.slice(0, 40)); break; } }
        for (const o of L) if (r.left < o.r.right - 1 && r.right > o.r.left + 1 && r.top < o.r.bottom - 1 && r.bottom > o.r.top + 1) bad.push('on top of each other: ' + t + ' / ' + o.t);
        L.push({ r, t });
      }
      return { n: L.length, bad };
    };
  });
  return p;
};
for (const [name, w, h, notch] of SCREENS) {
  const p = await open(w, h, true, notch), shot = (n) => p.screenshot({ path: path.join(OUT, `messages-${name}-${n}.png`) });
  // every real message, one at a time
  const one = await p.evaluate(async () => {
    const a = window.__snowtopia, ui = a.ui, imp = (f) => import('/shared/' + f);
    const [{ ACHIEVEMENTS }, { LAUNCHERS, COSMETICS }, { MOBS }, { QUESTS }, X, { ZONES }] = await Promise.all([imp('content/progression.js'), imp('content/items.js'), imp('content/mobs.js'), imp('content/quests.js'), imp('content/explore.js'), imp('world/terrain.js')]);
    const bad = []; let n = 0; const go = (f) => { window.__clear(); f(); const c = window.__check(); if (!c.n) bad.push('nothing showed: ' + f); n++; bad.push(...c.bad); };
    for (const m of Object.values(MOBS)) go(() => ui.toast(m.tip, 'tip'));
    for (const q of Object.values(QUESTS)) { go(() => ui.toast('Quest complete: ' + q.name + '!', 'good')); go(() => ui.reward(q.name, '+600 XP +150 coins')); }
    for (const [t, q] of [['Snowballs just bounce off him!', 'Get the lamp behind you, then dodge: let HIM crack the ice'], ['The lighthouse shines again!', 'But the foghorn is gone... and there are penguin tracks everywhere'], ['You won back the foghorn!', 'And there\'s something rolled up inside: a scrap of that old invitation!'], ['The igloo is ready!', 'Zzzzz... The ice boat to the lighthouse is yours to borrow'], ['2nd place!', '0:31.4 (best 0:29.0). Torpedo says best of... well, have another go!']]) go(() => ui.banner(t, q));
    go(() => ui.toast('It\'s Captain Grumbleton\'s ice boat. He\'s not letting anyone borrow it... yet.')); go(() => ui.callout('Barrels! Jump them, or burst them with a snowball', 'bad')); go(() => ui.callout('Bop! The seals knock your snowballs on for you', 'good'));
    for (const t of ['Building! Aim with the camera, tap the right side to place, hold to keep placing. Jump and place to build up under your feet', 'Sledding! Push your left thumb to go fast and steer. Swipe down to hop off', "Santa's sleigh is flying over! Look for his gifts, and his golden bell"]) go(() => ui.toast(t, 'tip'));
    // chapter 4 (v0.32): what the reindeer say, their flying tips, everything said on the way round with Pip
    const { DEER } = await imp('world/herd.js'), sky = a.game.sky; sky.build();
    for (const d of DEER) { for (const t of [d.hi, d.win]) go(() => ui.toast(`${d.name}: "${t}"`, 'tip')); go(() => ui.toast(`${d.name}'s flying tip: "${d.tip}"`, 'good')); go(() => ui.reward(d.name + ' is heading home! 8/8', '+80 XP +12 coins')); }
    for (const c of sky.cues) if (c.text) go(() => ui.toast(`${c.who || c.join}: "${c.text}"`, 'tip'));
    for (const [t, q] of [['All eight are home!', 'The clearest night of the year. Pip\'s waiting at his springboard'], ['Pip can FLY!', 'Starlight: 208 of 320 · 10 balloons popped'], ['Starlight Night', 'Up, up and AWAY!']]) go(() => ui.banner(t, q));
    go(() => ui.toast('Something fluttered down in the hay loft over Pip\'s stall...', 'quest')); go(() => ui.toast('Left thumb steers: side to side, up and down. Catch the starlight!', 'tip'));
    for (const z of ZONES) go(() => ui.banner(z.name, (z.sub ? z.sub + ' · ' : '') + 'New place discovered! +50 XP'));
    for (const W of Object.values(X.WONDERS || {})) if (W && W.name) go(() => ui.banner("Today's wonder: " + W.name, W.desc));
    for (const o of a.game.L.hideouts) go(() => ui.discovery(o.name, 'Secret spot 7 of ' + a.game.L.hideouts.length));
    for (const c of ['That is one GIANT snowball!', 'Your team takes the lead!', '10 penguins! Best so far']) go(() => ui.callout(c, 'good'));
    for (const id of Object.keys(LAUNCHERS)) if (LAUNCHERS[id].pool !== false && !['boulder', 'icicle', 'globebit'].includes(id)) { a.profile.data.seenL = []; go(() => ui.lootReveal({ launcher: id, star: 5, coins: 25, loot: true })); go(() => ui.lootChip({ launcher: id, star: 5, coins: 25 })); }
    for (const id of Object.keys(COSMETICS)) if (/^hat_/.test(id)) go(() => ui.lootReveal({ cosmetic: id }));
    for (const q of ACHIEVEMENTS) { window.__clear(); ui.achievement(q); await new Promise((r) => setTimeout(r, 0)); const c = window.__check(); n++; if (!c.n) bad.push('no trophy card: ' + q.name); bad.push(...c.bad); }
    window.__clear(); return { n, bad: [...new Set(bad)] };
  });
  ok(`${name} ${w}x${h}: each of the ${one.n} messages is whole, readable and out of the middle`, one.n > 150 && !one.bad.length, JSON.stringify(one.bad.slice(0, 6)));
  // a reindeer's game on: its bar keeps clear of the warmth bar, the menu button and the messages; then the starlight strip
  const bars = await p.evaluate(() => {
    const a = window.__snowtopia, ui = a.ui, bad = [], hit = (x, y) => x.left < y.right - 1 && x.right > y.left + 1 && x.top < y.bottom - 1 && x.bottom > y.top + 1;
    for (const [n, q, on, off] of [['game', '.bossbar', () => ui.bossBar({ name: 'Cupid', sub: 'catch the cookies 3/8', k: 0.4, warm: true }), () => ui.bossBar(null)], ['flight', '.racebar', () => ui.raceBar({ place: '★ 208', time: '72%', me: 0.7, heads: [] }), () => ui.raceBar(null)]]) {
      window.__clear(); on(); ui.toast('Cupid: "Oh good, a helper! The oven won\'t stop. CATCH!"', 'tip'); ui.toast('Stand on the gold rings to catch the cookies', 'tip'); ui.banner('Gingerbread Hamlet', 'New place discovered! +50 XP'); bad.push(...window.__check().bad);
      const r = document.querySelector(q).getBoundingClientRect(); if (r.width < 60 || r.left < 0 || r.right > innerWidth) bad.push(n + ' bar off the screen');
      for (const e of document.querySelectorAll('.toast,.banner,.hud-tl .warmth,.hud-tr button')) { const o = e.getBoundingClientRect(); if (o.width && hit(r, o)) bad.push(n + ' bar over ' + (e.className || e.id) + ' ' + (e.textContent || '').slice(0, 20)); } off();
    } window.__clear(); return bad;
  });
  ok(`${name}: the bar for a reindeer's game, and the starlight strip, keep clear of everything`, !bars.length, JSON.stringify(bars));
  // a busy moment: a battle call, a room event, the castle panel, notes and news all at once
  const busy = await p.evaluate(async () => {
    const a = window.__snowtopia, ui = a.ui, g = a.game, R = g.transport.room; const { CASTLE_SPOT } = await import('/shared/world/castle.js');
    { const q = [...R.players.values()].find((v) => !v.bot); q.quests.welcome = { step: 2, n: 0, done: true, got: [] }; R.syncQuests(q); a.stepFrames(4, 1 / 30); } R.explore.startEvent('star'); window.__at(CASTLE_SPOT.x, CASTLE_SPOT.z - 6); a.stepFrames(40, 1 / 30); window.__clear();
    const cp = !ui.h.cpanel.classList.contains('hidden'); const c0 = window.__check();
    ui.hornInvite(g, { by: 'Grandma Pinecone', mode: 'teamBattle' }); ui.toast('Night falls. A trail of moonlight wisps leads to the foot of Snowcap...', 'quest'); ui.reward('Froze a Cookie Knight', '+40 XP'); ui.reward('Got your hat back!', '+60 XP +30 coins'); ui.toast('Quest complete: New Faces in the Snow!', 'good');
    a.profile.data.seenL = []; ui.lootReveal({ launcher: 'santa', loot: true }); ui.banner('Molehill Meadow', 'Mind the bumps · New place discovered! +50 XP'); ui.discovery('The Lighthouse Lantern Room', 'Secret spot 7 of 9');
    const c = window.__check(), newest = !!document.querySelector('.discovery'); document.querySelectorAll('#news>*,.toast').forEach((e) => e.remove()); const after = window.__check(); // (the news has gone: the call and the panels are still there)
    return { cp, first: c0, now: c, after, newest, horn: !!document.querySelector('.horncard') };
  });
  await shot('busy');
  ok(`${name}: the castle panel is off to the side`, busy.cp && !busy.first.bad.length, JSON.stringify(busy.first.bad));
  ok(`${name}: with everything at once nothing overlaps or is cut off, and the newest news and the battle call are there`, !busy.now.bad.length && !busy.after.bad.length && busy.newest && busy.horn, JSON.stringify(busy.now));
  const tap = await p.evaluate(() => { const q = (s) => { const e = document.querySelector(s), r = e.getBoundingClientRect(); return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.closest('button') === e; }; const out = { go: q('#hc-go'), no: q('#hc-no') }; document.querySelector('.horncard').remove(); window.__clear(); window.__snowtopia.ui.msg.fit(); out.mode = q('[data-cm]'); out.horn = q('#cp-horn'); return out; });
  ok(`${name}: the buttons on them can be tapped`, tap.go && tap.no && tap.mode && tap.horn, JSON.stringify(tap));
  // frozen, then a battle
  const frz = await p.evaluate(() => { const a = window.__snowtopia, g = a.game, R = g.transport.room, me = R.players.get(g.me.id); R.explore.ev = null; window.__at(60, 60); me.invuln = 0; R.freeze(me, null); a.stepFrames(20, 1 / 30); const e = document.querySelector('.frozenmsg'); return { on: !!e && e.getBoundingClientRect().height > 10, ...window.__check() }; });
  await shot('frozen'); ok(`${name}: "Frozen solid!" is at the side too`, frz.on && !frz.bad.length, JSON.stringify(frz));
  await p.evaluate(() => { window.__clear(); const a = window.__snowtopia; a.hold = false; a.startSolo('teamBattle', 8); });
  await p.waitForFunction(() => { const g = window.__snowtopia.game; return g && g.me && g.mode.teams && g.transport.room && g.transport.room.state === 'playing'; }, null, { timeout: 60000 }); await p.waitForTimeout(700);
  const bat = await p.evaluate(() => { const a = window.__snowtopia, ui = a.ui, g = a.game, R = g.transport.room, me = R.players.get(g.me.id); a.hold = true; window.__clear(); const f = [...R.players.values()].filter((q) => q.team !== me.team && !q.frozen); R.freeze(f[0], me); R.freeze(f[1], me); g.me.eff.shield = 8; me.eff.shield = 8; a.stepFrames(24, 1 / 30); ui.callout('Your team takes the lead!', 'up'); ui.pop('DOUBLE FREEZE!', 'streak');
    const s = document.querySelector('#score'), sr = s.getBoundingClientRect(), pop = document.querySelector('.pop').getBoundingClientRect(), cut = [...s.querySelectorAll('span')].filter((e) => e.offsetParent && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').map((e) => e.className + ':' + e.textContent);
    const c = window.__check(); for (const e of document.querySelectorAll('.side #msgs .toast,.side #msgs .banner,.side #msgs .achbanner,.kf')) { const r = e.getBoundingClientRect(); if (r.height && r.left < sr.right - 1 && r.right > sr.left + 1 && r.top < sr.bottom - 1 && r.bottom > sr.top + 1) c.bad.push('over the score: ' + e.textContent); }
    return { ...c, cut, low: pop.bottom / innerHeight, over: pop.top < sr.bottom - 6 }; });
  await shot('battle');
  ok(`${name}: in a battle the notes keep off the score, names are whole, and "Double freeze!" stays small and high`, !bat.bad.length && !bat.cut.length && bat.low < (h > w ? 0.45 : 0.42) && !bat.over, JSON.stringify(bat));
  await p.close();
}
// a computer: as it was, big and in the middle
{
  const p = await open(1366, 768, false);
  const d = await p.evaluate(() => { const ui = window.__snowtopia.ui; window.__clear(); ui.banner('Molehill Meadow', 'Mind the bumps'); ui.toast('A tip', 'tip'); const m = (q) => { const r = document.querySelector(q).getBoundingClientRect(); return Math.round(r.left + r.width / 2); }; return { side: ui.side, banner: m('.banner'), toast: m('.toast') }; });
  await p.screenshot({ path: path.join(OUT, 'messages-computer.png') });
  ok('a computer keeps them in the middle', !d.side && Math.abs(d.banner - 683) < 4 && Math.abs(d.toast - 683) < 4, JSON.stringify(d)); await p.close();
}
ok('no errors', errs.length === 0, [...new Set(errs)].join(' | '));
console.log(res.join('\n')); await b.close(); srv.kill(); process.exit(res.some((r) => r.startsWith('FAIL')) ? 1 : 0);
