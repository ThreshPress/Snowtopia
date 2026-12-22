// v0.19 launchers and pickups: seven new launchers, each with its own trick, and launcher loot that doesn't
// keep handing out the same few (rarity pools that prefer ones you haven't got; a shuffled deck in battles,
// mirrored pairs, fewer on the field, a loadout of three).
import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../shared/sim/Room.js';
import { LAUNCHERS, POOLS, LOOT, launcherRange } from '../shared/content/items.js';
import { PERKS, CRIT_WORDS } from '../shared/content/progression.js';
import { ballInit, expandThrow, splitVel, BOOM, ballStats, numId, throwCooldown } from '../shared/sim/rules.js';
import { stepBall } from '../shared/world/physics.js';
import { ROLL, STREAM, STAMINA } from '../shared/constants.js';
import { rng, ballistic } from '../shared/math.js';

const NEW = ['goo', 'puck', 'boomerang', 'fan', 'roller', 'globe', 'comet', 'blower'];
const mkRoom = (mode = 'freeRoam', opts = {}) => {
  const inbox = [];
  const room = new Room({ mode, bots: 0, rand: rng(5), send: (to, m) => inbox.push({ to, m }), ...opts });
  const msgs = (id, t) => inbox.filter((x) => x.to === id && x.m.t === t).map((x) => x.m);
  return { room, inbox, msgs };
};
const stand = (room, p, x, z) => { p.m.x = x; p.m.z = z; p.m.y = room.T.heightAt(x, z); p.m.vx = p.m.vz = 0; p.invuln = 0; }; // (no spawn protection)
const run = (room, secs) => { for (let i = 0; i < secs * 30; i++) room.tick(1 / 30); };
const give = (p, w) => { p.weapons.add(w); p.ammo[w] = LAUNCHERS[w].clip; p.weapon = w; };
// a ball as the Room makes it
const mkBall = (w, o, v, c = 0) => {
  const bs = ballStats('jingle', w, c), b = expandThrow(1, 1, w, v)[0];
  return { x: o[0], y: o[1], z: o[2], vx: b.vx, vy: b.vy, vz: b.vz, r: bs.r, g: bs.g, bounce: bs.bounce, b0: bs.bounce, dmg: bs.dmg, splash: bs.splash, knock: bs.knock, ...ballInit(w, b.vx, b.vz, bs.r, bs.dmg, bs.splash, bs.knock) };
};
// an open, flat stretch of snow to try throws on (the frozen lake's ice is flat; any big open field works)
function openSpot(room) {
  for (let z = -100; z <= 100; z += 10) for (let x = -100; x <= 100; x += 10) {
    let ok = true; const h0 = room.T.heightAt(x, z);
    for (let k = 0; k <= 30 && ok; k += 2) { const h = room.T.heightAt(x, z + k); if (Math.abs(h - h0) > 0.4 || room.world.query(x, z + k, 3, []).length) ok = false; }
    if (ok) return [x, z];
  }
  throw new Error('no open spot');
}

test('the new launchers are all findable, each has a perk, and the hidden globe shard is never loot', () => {
  for (const w of NEW) {
    assert.ok(LAUNCHERS[w], w);
    assert.ok(PERKS[w] && PERKS[w].name && PERKS[w].desc, 'perk for ' + w);
    assert.ok(POOLS[LAUNCHERS[w].rarity].includes(w), w + ' is in its rarity pool');
  }
  const all = Object.values(POOLS).flat();
  assert.ok(!all.includes('globebit') && !all.includes('snowball') && !all.includes('icicle'));
  assert.equal(all.length, Object.keys(LAUNCHERS).length - 4, 'every launcher but the snowball, the shard, Jack Frost\'s icicle brush and Thunderpaw\'s boulders can be found');
  for (const k of ['skip', 'boom', 'goo', 'globe']) assert.ok(CRIT_WORDS[k]);
  // loot tables name a pool or a real launcher, never one that doesn't exist
  for (const [t, rows] of Object.entries(LOOT)) for (const [, r] of rows) { if (r.launcher) assert.ok(LAUNCHERS[r.launcher], t); if (r.pool) assert.ok(POOLS[r.pool], t); }
  // presents give launchers less often than before (was 24%)
  const pr = LOOT.present, tot = pr.reduce((a, r) => a + r[0], 0), launch = pr.filter((r) => r[1].pool || r[1].launcher).reduce((a, r) => a + r[0], 0);
  assert.ok(launch / tot <= 0.15, 'presents: ' + Math.round((launch / tot) * 100) + '% launchers');
  assert.equal(launcherRange(LAUNCHERS.fan), 7);
});

test('boomerang: swoops out to about where it was aimed and comes back to the thrower', () => {
  const { room } = mkRoom();
  const [x, z] = openSpot(room), y = room.T.heightAt(x, z) + 1.4;
  const sp = ballStats('jingle', 'boomerang', 0).maxSpeed * 0.98;
  const b = mkBall('boomerang', [x, y, z], [0, 0, sp]);
  const D = b.boom[4];
  assert.ok(D > 12 && D < 20, 'turns round ' + D.toFixed(1) + ' m out');
  let far = 0, side = 0, t = 0, hit = null;
  while (t < BOOM.T - 0.01 && !hit) { hit = stepBall(b, 1 / 60, room.world); t += 1 / 60; far = Math.max(far, b.z - z); side = Math.max(side, Math.abs(b.x - x)); }
  assert.equal(hit, null, 'flies the whole loop over open snow');
  assert.ok(Math.abs(far - D) < 1, 'reaches ' + far.toFixed(1) + ' m (aimed ' + D.toFixed(1) + ')');
  assert.ok(side > 2, 'swings out to the side (' + side.toFixed(1) + ' m), not straight back along the same line');
  assert.ok(Math.hypot(b.x - x, b.z - z) < 1.2 && Math.abs(b.y - y) < 1.5, 'back where it was thrown from');
});

test('boomerang in the Room: catching it gives the throw back, and a hit on the way home is a Return Trip crit', () => {
  const { room, msgs } = mkRoom();
  const a = room.join('a', { name: 'A', char: 'jingle' });
  const [x, z] = openSpot(room); stand(room, a, x, z); give(a, 'boomerang');
  const sp = ballStats('jingle', 'boomerang', 0).maxSpeed * 0.98;
  room.doThrow(a, 'boomerang', [x, a.m.y + 1.3, z + 0.3], [0, 0, sp], 0, 1);
  assert.equal(a.ammo.boomerang, LAUNCHERS.boomerang.clip - 1);
  run(room, BOOM.T + 0.4);
  assert.equal(msgs('a', 'catch').length, 1, 'caught');
  assert.equal(a.ammo.boomerang, LAUNCHERS.boomerang.clip, 'the throw came back');
  // the perk: hits after half the loop crit
  const b = { w: 'boomerang', boom: [0, 1, -1, 0, 15, 4, BOOM.T], bt: BOOM.T * 0.7, c: 0, bounce: 0, b0: 0 };
  assert.equal(room.critFor(b, a, false, { eff: {} })[1], 'boom');
  assert.equal(room.critFor({ ...b, bt: 0.3 }, a, false, { eff: {} })[1], null);
});

test('ice puck: skips low along the snow, several times, keeping its speed', () => {
  const { room } = mkRoom();
  const [x, z] = openSpot(room), y = room.T.heightAt(x, z) + 1.3;
  const b = mkBall('puck', [x, y, z], [0, -2, 26]);
  let skips = 0, top = 0, t = 0, hit = null;
  // (heights measured over the flat stretch checked by openSpot, 30 m)
  while (t < 3 && !hit) { hit = stepBall(b, 1 / 60, room.world); t += 1 / 60; if (b.bounced) { skips++; b.bounced = false; } if (skips && b.z - z < 28) top = Math.max(top, b.y - room.T.heightAt(b.x, b.z)); }
  assert.ok(skips >= 3, skips + ' skips');
  assert.ok(top < 0.9, 'stays low: ' + top.toFixed(2) + ' m');
  assert.ok(b.z - z > 25, 'carries on far: ' + (b.z - z).toFixed(1) + ' m');
});

test('Avalanche Roller: lands, rolls on, grows, speeds up downhill and bursts in the end', () => {
  const { room } = mkRoom();
  const [x, z] = openSpot(room), y = room.T.heightAt(x, z) + 1.3;
  const b = mkBall('roller', [x, y, z], [0, 2, 14]);
  const r0 = b.r, d0 = b.dmg;
  let t = 0, hit = null, rolledAt = null;
  while (t < 8 && !hit) { hit = stepBall(b, 1 / 60, room.world); t += 1 / 60; if (b.rolling && rolledAt === null) rolledAt = t; }
  assert.ok(rolledAt !== null && rolledAt < 1.5, 'touched down and started rolling');
  assert.ok(hit && hit.kind === 'ground', 'bursts by itself');
  assert.ok(t - rolledAt <= ROLL.time + 0.1, 'rolls ' + (t - rolledAt).toFixed(1) + ' s at most');
  assert.ok(b.r > r0 * 2, 'grew from ' + r0.toFixed(2) + ' to ' + b.r.toFixed(2));
  assert.ok(b.dmg > d0 * 1.5 && b.splash > LAUNCHERS.roller.splash * 2, 'hits harder and wider when big');
  // downhill: find a slope and roll down it
  let slope = null;
  for (let zz = -120; zz <= 120 && !slope; zz += 6) for (let xx = -120; xx <= 120 && !slope; xx += 6) { const n = room.T.normalAt(xx, zz); if (n[1] < 0.9 && n[1] > 0.75 && !room.world.query(xx, zz, 6, []).length) slope = [xx, zz, n]; }
  assert.ok(slope, 'a slope to test on');
  const [sx, sz, n] = slope, hl = Math.hypot(n[0], n[2]);
  const down = mkBall('roller', [sx, room.T.heightAt(sx, sz) + 0.3, sz], [(n[0] / hl) * 4, 0, (n[2] / hl) * 4]);
  down.rolling = true;
  for (let i = 0; i < 30; i++) stepBall(down, 1 / 60, room.world);
  assert.ok(Math.hypot(down.vx, down.vz) > 4.5, 'faster going downhill: ' + Math.hypot(down.vx, down.vz).toFixed(1));
});

test('Flurry Fan: seven puffs that melt away after a few metres and push people back', () => {
  const { room, msgs } = mkRoom('teamBattle');
  const fan = expandThrow(1, 1, 'fan', [0, 0, 20]);
  assert.equal(fan.length, 7);
  const [x, z] = openSpot(room);
  const b = mkBall('fan', [x, room.T.heightAt(x, z) + 1.2, z], [0, 0, 20]);
  let t = 0, hit = null; while (!hit && t < 2) { hit = stepBall(b, 1 / 60, room.world); t += 1 / 60; }
  assert.equal(hit.kind, 'gone', 'melts away');
  assert.ok(b.z - z > 6 && b.z - z < 10, 'reaches ' + (b.z - z).toFixed(1) + ' m');
  const a = room.join('a', { name: 'A', char: 'jingle' }), v = room.join('v', { name: 'V', char: 'jingle' });
  a.team = 'peppermint'; v.team = 'frost';
  stand(room, a, x, z); stand(room, v, x, z + 4); give(a, 'fan');
  room.doThrow(a, 'fan', [x, a.m.y + 1.2, z + 0.4], [0, 0, 20], 0, 1);
  run(room, 0.6);
  assert.ok(msgs('v', 'kb').length >= 1, 'pushed back');
});

test('Snow Blower: a held spray that melts away at about 7 m, never crits, pushes gently (feet on the snow), snows you in, counts a burst as one throw', () => {
  const { room, inbox, msgs } = mkRoom('teamBattle');
  const [x, z] = openSpot(room);
  const b = mkBall('blower', [x, room.T.heightAt(x, z) + 1.2, z], [0, 0, 20]);
  let t = 0, hit = null; while (!hit && t < 2) { hit = stepBall(b, 1 / 60, room.world); t += 1 / 60; }
  assert.equal(hit.kind, 'gone', 'melts away');
  assert.ok(b.z - z > 6 && b.z - z < 8.5, 'reaches ' + (b.z - z).toFixed(1) + ' m');
  assert.equal(launcherRange(LAUNCHERS.blower), 7);
  const a = room.join('a', { name: 'A', char: 'jingle' }), v = room.join('v', { name: 'V', char: 'jingle' });
  a.team = 'peppermint'; v.team = 'frost';
  stand(room, a, x, z); stand(room, v, x, z + 4); give(a, 'blower');
  // held down for 1.5 s: a puff each cooldown, as a client holding it down sends them
  let seq = 0, puffs = 0, last = -9;
  const cd = throwCooldown('jingle', 'blower');
  const spray = (secs) => { for (let i = 0; i < secs * 30; i++) { if (room.time - last >= cd - 1e-6 && room.canThrow(a, 'blower')) { last = room.time; room.onThrow(a, { w: 'blower', o: [x, a.m.y + 1.2, z + 0.5], v: [0, 0, 20.5], c: 0, s: ++seq }); puffs++; } room.tick(1 / 30); } };
  const w0 = v.warmth;
  spray(1.5);
  assert.ok(puffs >= 12 && puffs <= 20, puffs + ' puffs in 1.5 s (one every ' + cd.toFixed(3) + ' s, on 30 Hz ticks)');
  const hits = msgs('v', 'hit').filter((m) => m.id === 'v' && m.d > 0);
  assert.ok(hits.length >= 10, hits.length + ' puffs hit');
  assert.ok(hits.every((m) => m.s === 1 && !m.cr && m.d <= 5), 'each puff: a little, flagged as a stream, never a crit');
  assert.ok(w0 - v.warmth >= 40 && w0 - v.warmth <= 80, 'warmth lost ' + (w0 - v.warmth));
  // pushes: the way the spray blows, flat (no hop), throttled (not one per puff)
  const kb = msgs('v', 'kb');
  assert.ok(kb.length >= 6 && kb.length <= 11, kb.length + ' pushes');
  assert.ok(kb.every((m) => m.s === 1 && m.v[1] === 0 && m.v[2] > 0 && Math.abs(m.v[2] - STREAM.push) < 0.01));
  // snowed in after a second in it (everyone is told)
  assert.ok(inbox.some((q) => q.m.t === 'eff' && q.m.id === 'v' && q.m.k === 'slow' && q.m.src === 'drift'), 'snowed in');
  // the stats: one burst = one throw and one hit
  assert.equal(a.stats.throws, 1); assert.equal(a.stats.hits, 1);
  run(room, 0.6);
  a.ammo.blower = LAUNCHERS.blower.clip; a.reloadT = 0;
  spray(0.5);
  assert.equal(a.stats.throws, 2, 'a pause starts a new burst'); assert.equal(a.stats.hits, 2);
  // mittens up: soaked up for a sliver of stamina a puff, and never a perfect block off a spray
  run(room, 1);
  v.warmth = v.maxWarmth; v.stamina = STAMINA.max; v.blocking = true; v.blockSince = room.time; v.yaw = Math.PI;
  a.ammo.blower = LAUNCHERS.blower.clip; a.reloadT = 0;
  const n0 = inbox.length;
  spray(0.6);
  const bl = inbox.slice(n0).filter((q) => q.to === 'v' && q.m.t === 'hit' && q.m.id === 'v').map((q) => q.m);
  assert.ok(bl.length >= 4 && bl.every((m) => m.f === 'block'), 'blocked: ' + bl.map((m) => m.f).join(','));
  assert.ok(STAMINA.max - v.stamina < bl.length * STAMINA.block * 0.2 + 1, 'stamina ' + v.stamina);
  // a stream never crits, whoever sprays it
  assert.deepEqual(room.critFor({ w: 'blower', c: 0, ctr: true }, a, true, v), [1, null]);
});

test('Snow Blower bots spray in bursts: one wind-up, a run of puffs, then a breather', () => {
  const { room, inbox } = mkRoom('teamBattle');
  const [x, z] = openSpot(room);
  const v = room.join('v', { name: 'V', char: 'jingle' }); v.team = 'frost';
  room.addBot(); const bot = [...room.players.values()].find((q) => q.bot);
  bot.team = 'peppermint'; give(bot, 'blower'); bot.ammo.blower = 999;
  const times = [];
  for (let i = 0; i < 8 * 30; i++) {
    stand(room, v, x, z + 4.5); v.warmth = v.maxWarmth;
    if (Math.hypot(bot.m.x - x, bot.m.z - z) > 0.5) { bot.m.x = x; bot.m.z = z; bot.m.y = room.T.heightAt(x, z); }
    const n0 = inbox.length; room.tick(1 / 30);
    if (inbox.slice(n0).some((q) => q.m.t === 'th' && q.m.id === bot.id && q.m.w === 'blower')) times.push(room.time);
  }
  assert.ok(times.length >= 10, times.length + ' puffs');
  const gaps = times.slice(1).map((t, i) => t - times[i]);
  let run = 0, best = 0; for (const g of gaps) { run = g < 0.2 ? run + 1 : 0; best = Math.max(best, run); }
  assert.ok(best >= 5, 'a burst of ' + (best + 1) + ' puffs');
  assert.ok(gaps.some((g) => g > 0.6), 'and a breather between bursts');
});

test('Gumdrop Goo: a hit gives sticky boots (slowed), and a hit on sticky boots is a Gooey crit', () => {
  const { room, inbox } = mkRoom('teamBattle');
  const a = room.join('a', { name: 'A', char: 'jingle' }), v = room.join('v', { name: 'V', char: 'jingle' });
  a.team = 'peppermint'; v.team = 'frost';
  const [x, z] = openSpot(room); stand(room, a, x, z); stand(room, v, x, z + 8); give(a, 'goo');
  const o = [x, a.m.y + 1.3, z + 0.4], sp = ballStats('jingle', 'goo', 0).maxSpeed * 0.98;
  room.doThrow(a, 'goo', o, ballistic(...o, v.m.x, v.m.y + 1, v.m.z, sp, LAUNCHERS.goo.grav), 0, 1);
  run(room, 0.8);
  assert.ok(v.eff.slow > 0, 'sticky boots');
  assert.ok(inbox.some((x2) => x2.m.t === 'eff' && x2.m.src === 'goo'), 'everyone is told (goo on their boots)');
  assert.equal(room.critFor({ w: 'goo', c: 0, bounce: 0, b0: 0 }, a, false, v)[1], 'goo');
});

test('Snow Globe: lobbed high, then shatters into six little snowballs everyone sees the same', () => {
  const { room, inbox } = mkRoom();
  const a = room.join('a', { name: 'A', char: 'jingle' });
  const [x, z] = openSpot(room); stand(room, a, x, z); give(a, 'globe');
  const o = [x, a.m.y + 1.3, z], sp = ballStats('jingle', 'globe', 0).maxSpeed * 0.98, g = LAUNCHERS.globe.grav;
  const low = ballistic(...o, x, a.m.y, z + 12, sp, g), high = ballistic(...o, x, a.m.y, z + 12, sp, g, true);
  assert.ok(high[1] > low[1] * 2, 'the lob goes much higher than a flat throw');
  room.doThrow(a, 'globe', o, high, 0, 1);
  run(room, 3);
  const spl = inbox.filter((x2) => x2.m.t === 'spl');
  assert.equal(spl.length, 1, 'shattered once');
  const bits = splitVel(spl[0].m.k, 6);
  assert.equal(bits.length, 6);
  assert.deepEqual(splitVel(spl[0].m.k, 6), bits, 'the same ring every time');
  assert.ok(Math.hypot(spl[0].m.o[0] - x, spl[0].m.o[2] - (z + 12)) < 2, 'landed where it was aimed');
});

test('Aurora Comet: flies through two people (hitting each harder) and bursts on the third', () => {
  const { room, msgs } = mkRoom('teamBattle');
  const a = room.join('a', { name: 'A', char: 'jingle' });
  const vs = ['v1', 'v2', 'v3'].map((id) => { const v = room.join(id, { name: id, char: 'jingle' }); v.team = 'frost'; return v; });
  a.team = 'peppermint';
  const [x, z] = openSpot(room); stand(room, a, x, z);
  vs.forEach((v, i) => stand(room, v, x, z + 6 + i * 3));
  give(a, 'comet');
  const o = [x, a.m.y + 1.2, z + 0.4];
  room.doThrow(a, 'comet', o, [0, 0.9, 44], 0, 1);
  run(room, 1);
  const hits = vs.map((v) => msgs('a', 'hit').filter((h) => h.id === v.id && h.d > 0));
  assert.ok(hits.every((h) => h.length === 1), 'each of the three hit once: ' + hits.map((h) => h.length));
  assert.ok(hits[1][0].d > hits[0][0].d, 'the second hit is harder than the first (Northern Lights)');
});

test('launcher loot prefers launchers you have not got yet, then powers up the one with fewest stars', () => {
  const { room } = mkRoom();
  const a = room.join('a', { name: 'A', char: 'jingle', launchers: ['snowball', 'slingshot', 'bauble'] });
  const got = new Set();
  for (let i = 0; i < 40; i++) got.add(room.resolveLoot(a, { pool: 'uncommon' }).launcher);
  assert.deepEqual([...got].sort(), ['goo', 'puck'], 'only the two not owned yet');
  for (const w of POOLS.uncommon) a.weapons.add(w);
  a.stars = { slingshot: 3, bauble: 2, goo: 1, puck: 3 };
  assert.equal(room.resolveLoot(a, { pool: 'uncommon' }).launcher, 'goo', 'all owned: the one with fewest stars');
});

test('battle pickups: mirrored pairs, a rarer one on the keep, a shuffled deck, a loadout of three, and they come back', () => {
  const { room, msgs } = mkRoom('teamBattle', { bots: 0 });
  const A = room.L.arena.pickups, pk = () => [...room.ents.values()].filter((e) => e.kind === 'pickup');
  assert.equal(pk().length, 5, 'two pairs and the top of the keep');
  for (const [i, j] of room.pk.pairs) { const a = pk().find((e) => e.slot === i), b = pk().find((e) => e.slot === j); if (a || b) { assert.ok(a && b, 'pairs come together'); assert.equal(a.item, b.item, 'both teams get the same launcher'); } }
  const top = pk().find((e) => e.slot === room.pk.top);
  assert.ok(top && A[top.slot].top && ['epic', 'legendary'].includes(LAUNCHERS[top.item].rarity), 'something rarer on top: ' + (top && top.item));
  // the deck: one full deck holds every findable launcher below legendary (common ones three times, rare
  // twice, epic once), so all of them turn up before any deck comes round again
  room.pk.deck.length = 0;
  const n = POOLS.uncommon.length * 3 + POOLS.rare.length * 2 + POOLS.epic.length;
  const seen = []; for (let i = 0; i < n; i++) seen.push(room.nextPick(false));
  const counts = {}; for (const w of seen) counts[w] = (counts[w] || 0) + 1;
  assert.equal(Object.keys(counts).length, POOLS.uncommon.length + POOLS.rare.length + POOLS.epic.length, 'every one of them in one deck');
  for (const w of POOLS.uncommon) assert.equal(counts[w], 3); for (const w of POOLS.epic) assert.equal(counts[w], 1);
  for (let i = 1; i < seen.length; i++) if (seen[i] === seen[i - 1]) assert.ok(POOLS.uncommon.includes(seen[i]), 'only common ones can come twice in a row (three copies in a deck)');
  // grabbing: a full launcher you already hold is left lying there; a 4th launcher replaces your oldest
  const p = room.join('p', { name: 'P', char: 'jingle' });
  const e0 = pk()[0];
  assert.ok(room.grabPickup(p, e0));
  assert.ok(p.weapons.has(e0.item) && p.weapon === e0.item);
  const same = room.spawnPickupAt(0, e0.item) || pk().find((e) => e.slot === 0);
  assert.equal(room.grabPickup(p, same), false, 'left for someone else: already full');
  p.ammo[e0.item] = 0; assert.ok(room.grabPickup(p, same), 'but it refills an empty one');
  assert.equal(msgs('p', 'loot').at(-1).refill, 1);
  for (const w of ['comet', 'roller', 'goo']) { room.spawnPickupAt(2, w); room.grabPickup(p, pk().find((e) => e.slot === 2)); }
  assert.equal([...p.weapons].filter((w) => w !== 'snowball').length, 3, 'snowball and three launchers');
  assert.ok(!p.weapons.has(e0.item), 'the oldest one went');
});

test('battle pickups come back: a pair 38-52 s after both are taken, maybe somewhere else; never more than two pairs out', () => {
  const { room } = mkRoom('teamBattle', { bots: 0 });
  const pk = () => [...room.ents.values()].filter((e) => e.kind === 'pickup');
  const out = () => room.pk.pairs.filter((q) => q.some((i) => room.pk.slots[i])).length;
  assert.equal(out(), 2);
  const pr = room.pk.pairs.find((q) => q.every((i) => room.pk.slots[i]));
  const q = room.join('q', { name: 'Q', char: 'jingle' });
  room.grabPickup(q, pk().find((e) => e.slot === pr[0]));
  run(room, 60); assert.equal(out(), 2, 'one side of a pair taken: the other waits, nothing new comes');
  room.grabPickup(room.join('r', { name: 'R', char: 'jingle' }), pk().find((e) => e.slot === pr[1]));
  assert.equal(out(), 1);
  run(room, 30); assert.equal(out(), 1, 'not back yet after 30 s');
  run(room, 25); assert.equal(out(), 2, 'a pair is back within a minute');
  assert.equal(pk().length, 5);
});
