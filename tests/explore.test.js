// Exploring (v0.11): toys, hideouts, the world's daily and nightly changes, and cooperative room events.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../shared/sim/Room.js';
import { getTerrain, LAKE } from '../shared/world/terrain.js';
import { getLayout } from '../shared/world/layout.js';
import { PhysicsWorld, newMover, moveCharacter, geyserErupting } from '../shared/world/physics.js';
import { pieceCollider } from '../shared/sim/build.js';
import { rng } from '../shared/math.js';
import { DAY_LENGTH } from '../shared/constants.js';
import { CHARACTERS } from '../shared/content/characters.js';
import { bridgeState, wonderFor, WONDERS, ROOM_EVENTS, FEET, foundFeet } from '../shared/content/explore.js';

const NIGHT = DAY_LENGTH * 0.85, NOON = DAY_LENGTH * 0.5;
function mkRoom(o = {}) {
  const inbox = [];
  const room = new Room({ mode: 'freeRoam', bots: 0, send: (to, m) => inbox.push({ to, m: JSON.parse(JSON.stringify(m)) }), rand: rng(7), dayOffset: NOON, wonder: 'gifts', ...o });
  return { room, inbox, msgs: (to, t) => inbox.filter((x) => x.to === to && (!t || x.m.t === t)).map((x) => x.m) };
}
const put = (p, x, y, z) => { p.m.x = x; p.m.y = y; p.m.z = z; };
const step = (m, W, inp, n, mods = { speed: 1 }) => { for (let i = 0; i < n; i++) moveCharacter(m, inp, 1 / 60, W, mods); return m; };

test('springboards: land to bounce, jump just as you land to bounce higher each time (up to a cap)', () => {
  const L = getLayout(), W = new PhysicsWorld(L, getTerrain());
  const sp = L.props.find((p) => p.id === 'springPlaza'), top = sp.y + 0.35;
  const bounce = (timed) => {
    const m = newMover(sp.x, top + 3, sp.z); m.grounded = false; m.jumps = 2; // dropping in from a double jump
    const peaks = []; let peak = 0, rising = false;
    for (let i = 0; i < 60 * 12 && peaks.length < 5; i++) {
      // tap jump in the last moment before touching down
      const jump = timed && m.vy < 0 && m.y - top < 0.35 && m.y - top > 0.05;
      moveCharacter(m, { mx: 0, mz: 0, jump }, 1 / 60, W, { speed: 1 });
      if (m.vy > 0) { if (!rising) peak = m.y; rising = true; peak = Math.max(peak, m.y); } else if (rising) { peaks.push(peak - top); rising = false; }
    }
    return peaks;
  };
  const lazy = bounce(false), timed = bounce(true);
  assert.ok(lazy.length >= 3 && lazy.every((h) => Math.abs(h - lazy[0]) < 0.3), 'without timing every bounce is the same: ' + lazy.map((h) => h.toFixed(1)));
  assert.ok(lazy[0] > 1.8 && lazy[0] < 3, 'a plain bounce is a couple of metres: ' + lazy[0].toFixed(2));
  for (let i = 1; i < 3; i++) assert.ok(timed[i] > timed[i - 1] + 1, 'timed bounces climb: ' + timed.map((h) => h.toFixed(1)));
  assert.ok(Math.max(...timed) < 11, 'but not forever: ' + Math.max(...timed).toFixed(1));
  assert.ok(timed[3] > 8, 'a few good bounces send you really high: ' + timed[3].toFixed(1));
});

test('hideouts are out of jumping reach, but two stacked snow blocks get you up', () => {
  const L = getLayout(), T = getTerrain();
  const bounciest = Math.max(...Object.values(CHARACTERS).filter((c) => c.stats).map((c) => c.stats.jump || 1));
  for (const id of ['belfry', 'owl']) {
    const W = new PhysicsWorld(L, T), pr = L.props.find((p) => p.id === id), h = L.hideouts.find((q) => q.id === id);
    const half = pr.type === 'belfry' ? pr.w / 2 : pr.r;
    // stand next to it on the side facing the village and jump at it with everything you've got
    const ux = -pr.x / Math.hypot(pr.x, pr.z), uz = -pr.z / Math.hypot(pr.x, pr.z);
    const sx = pr.x + ux * (half + 1.0), sz = pr.z + uz * (half + 1.0);
    const tryJump = (x, y, z, mods) => {
      const m = newMover(x, y, z); let best = m.y, go = true;
      for (let i = 0; i < 90; i++) { moveCharacter(m, { mx: go ? -ux : 0, mz: go ? -uz : 0, jump: i === 2 || i === 22 }, 1 / 60, W, mods); best = Math.max(best, m.y); if (i > 25 && m.grounded) go = false; }
      return { m, best };
    };
    const ground = W.groundAt(sx, sz, 50).y;
    const plain = tryJump(sx, ground, sz, { speed: 1, jump: bounciest });
    assert.ok(plain.m.y < h.y - 1, id + ': even the bounciest jump cannot reach the top (ended at ' + plain.m.y.toFixed(2) + ', top ' + h.y.toFixed(2) + ')');
    // two blocks stacked against it
    const bx = pr.x + ux * (half + 0.62), bz = pr.z + uz * (half + 0.62), rot = Math.atan2(ux, uz);
    W.addDynamic(pieceCollider('block', bx, ground, bz, rot));
    W.addDynamic(pieceCollider('block', bx, ground + 1.2, bz, rot));
    const up = tryJump(bx, ground + 2.4, bz, { speed: 1, jump: 1 });
    assert.ok(Math.abs(up.m.y - pr.y - pr.h) < 0.6, id + ': made it up from the blocks (y ' + up.m.y.toFixed(2) + ')');
  }
});

test('Toy Works rooftop: three bounces in time on the springboard, lean onto the roof, walk up to the stash', () => {
  const L = getLayout(), W = new PhysicsWorld(L, getTerrain());
  const sp = L.props.find((p) => p.id === 'springWorks'), top = sp.y + 0.35, stash = L.chests.find((c) => c.id === 'h_roof');
  const m = newMover(sp.x, top + 2, sp.z); m.grounded = false; m.jumps = 2;
  let bounces = 0, phase = 0;
  for (let i = 0; i < 60 * 12; i++) {
    const jump = phase === 0 && m.vy < 0 && m.y - top < 0.35 && m.y - top > 0.05;
    let mx = 0, mz = 0;
    if (bounces >= 3 && m.vy < 2 && phase === 0) phase = 1;
    if (phase === 1) { mz = -1; if (m.grounded && m.y > 6) phase = 2; }
    if (phase === 2) { const dx = stash.x - m.x, dz = stash.z - m.z, d = Math.hypot(dx, dz); if (d < 0.6) break; mx = dx / d; mz = dz / d; }
    moveCharacter(m, { mx, mz, jump }, 1 / 60, W, { speed: 1 });
    if (m.padded === 2 || m.padded === 3) bounces++;
  }
  assert.ok(Math.hypot(m.x - stash.x, m.z - stash.z) < 2.3 && Math.abs(m.y - stash.y) < 1.3, 'reached the rooftop stash (' + m.x.toFixed(1) + ', ' + m.y.toFixed(1) + ', ' + m.z.toFixed(1) + ')');
  // and plain bouncing without timing never gets up there
  const n = newMover(sp.x, top + 2, sp.z); n.grounded = false; n.jumps = 2; let best = 0;
  for (let i = 0; i < 60 * 8; i++) { moveCharacter(n, { mx: 0, mz: i > 120 ? -1 : 0 }, 1 / 60, W, { speed: 1 }); best = Math.max(best, n.y); }
  assert.ok(best < 6, 'lazy bouncing stays below the eaves (' + best.toFixed(1) + ')');
});

test('the Aurora Perch geyser erupts every few seconds and throws you onto the mesa; between eruptions it just hops', () => {
  const L = getLayout(), W = new PhysicsWorld(L, getTerrain());
  const gz = L.props.find((p) => p.id === 'perchGeyser'), mesa = L.props.find((p) => p.id === 'perch');
  const P = { cyc: gz.cyc };
  let on = 0; for (let t = 0; t < 50; t += 0.05) if (geyserErupting(P, t)) on++;
  assert.ok(on / 1000 > 0.2 && on / 1000 < 0.35, 'erupts about a quarter of the time: ' + (on / 1000).toFixed(2));
  // step on while it's resting: a little hop, you stay by the geyser
  W.time = 2.5; assert.equal(geyserErupting(P, W.time), false);
  const m = newMover(gz.x, gz.y + 0.5, gz.z); m.grounded = false;
  for (let i = 0; i < 40; i++) { W.time += 1 / 60; moveCharacter(m, { mx: 0, mz: 0 }, 1 / 60, W, { speed: 1 }); }
  assert.ok(Math.hypot(m.x - gz.x, m.z - gz.z) < 1 && m.y < gz.y + 2, 'just a hop');
  // during an eruption: launched onto the top of the mesa
  W.time = 5.2; const n = newMover(gz.x, gz.y + 0.3, gz.z); n.grounded = false;
  for (let i = 0; i < 180; i++) { W.time += 1 / 60; moveCharacter(n, { mx: 0, mz: 0 }, 1 / 60, W, { speed: 1 }); }
  assert.ok(Math.abs(n.y - mesa.y - mesa.h) < 0.3 && Math.hypot(n.x - mesa.x, n.z - mesa.z) < mesa.r, 'landed on the Aurora Perch (y ' + n.y.toFixed(2) + ')');
  // Bouncy Day: twice as often
  let fast = 0; for (let t = 0; t < 50; t += 0.05) if (geyserErupting(P, t, true)) fast++;
  assert.ok(fast > on * 1.6, 'Bouncy Day geysers erupt more');
});

test('the starlit ice bridge: up at night (and all day on Ice Bridge Day), walkable from the ridge to Starfall Plateau', () => {
  const day = mkRoom({ dayOffset: NOON }).room, night = mkRoom({ dayOffset: NIGHT }).room, bday = mkRoom({ dayOffset: NOON, wonder: 'bridge' }).room;
  for (const r of [day, night, bday]) r.tick(0.05);
  const cols = getLayout().iceBridge.cols;
  assert.ok(!day.world.dynamic.has(cols[0].id), 'no bridge at noon');
  assert.ok(bday.world.dynamic.has(cols[0].id), 'Ice Bridge Day: up at noon');
  // it freezes over a few seconds after dark
  assert.equal(bridgeState(0, NIGHT - DAY_LENGTH * 0.05 + 1, null).up, false);
  for (let i = 0; i < 120; i++) night.tick(0.05);
  assert.ok(night.world.dynamic.has(cols[0].id), 'up at night');
  // walk it
  const B = getLayout().iceBridge, plat = getLayout().props.find((p) => p.id === 'starfall');
  const m = newMover(B.from[0], night.world.groundAt(B.from[0], B.from[1], 60).y, B.from[1]);
  const ux = plat.x - B.from[0], uz = plat.z - B.from[1], ul = Math.hypot(ux, uz);
  for (let i = 0; i < 60 * 6 && Math.hypot(m.x - plat.x, m.z - plat.z) > 1.5; i++) moveCharacter(m, { mx: ux / ul, mz: uz / ul }, 1 / 60, night.world, { speed: 1 });
  assert.ok(Math.hypot(m.x - plat.x, m.z - plat.z) < 2 && Math.abs(m.y - plat.top) < 0.4, 'walked across onto the plateau (y ' + m.y.toFixed(2) + ', top ' + plat.top.toFixed(2) + ')');
  // and it melts at dawn
  night.time = DAY_LENGTH * 0.36; night.tick(0.05);
  assert.ok(!night.world.dynamic.has(cols[0].id), 'gone by day');
});

test('night: a trail of light leads to a moonlight gift; it fades at dawn', () => {
  const { room, msgs } = mkRoom({ dayOffset: NIGHT });
  const a = room.join('a', { name: 'Alice', char: 'jingle' });
  room.tick(0.05);
  const gifts = () => [...room.ents.values()].filter((e) => e.kind === 'gift' && e.tier === 'moon');
  assert.equal(gifts().length, 1, 'one moonlight gift');
  assert.ok(msgs('a', 'ev').some((m) => m.k === 'night' && m.on === 1 && m.d >= 0), 'told night fell and which trail');
  const g = gifts()[0], T = room.L.nightTrails[room.explore.trail];
  assert.ok(Math.hypot(g.x - T.gift.x, g.z - T.gift.z) < 0.01, 'the gift waits at the end of the trail');
  put(a, g.x, g.y, g.z);
  room.message('a', { t: 'open', id: g.id });
  assert.ok(msgs('a', 'reward').some((m) => /moonlight/i.test(m.why)), 'moonlight gift opened');
  assert.ok(msgs('a', 'opened').some((m) => m.k === 'moon'));
  // a fresh one next night, and the trail changes from night to night
  const t0 = room.explore.trail;
  room.time += DAY_LENGTH * 0.5; room.tick(0.05);
  assert.ok(msgs('a', 'ev').some((m) => m.k === 'night' && m.on === 0), 'dawn');
  room.time += DAY_LENGTH * 0.5; room.tick(0.05);
  assert.equal(gifts().length, 1); assert.notEqual(room.explore.trail, t0, 'a different trail tonight');
  // Aurora Night: two gifts
  const au = mkRoom({ dayOffset: NIGHT, wonder: 'aurora' }).room; au.join('a', { name: 'A', char: 'jingle' }); au.tick(0.05);
  assert.equal([...au.ents.values()].filter((e) => e.kind === 'gift' && e.tier === 'moon').length, 2);
});

test('hideout stashes: only open once you are really up there; first finds pay extra; all six make you a Secret Keeper', () => {
  const { room, msgs } = mkRoom();
  const a = room.join('a', { name: 'Alice', char: 'jingle' });
  const stashes = room.L.chests.filter((c) => c.tier === 'stash');
  assert.equal(stashes.length, 6);
  const s = stashes[0];
  put(a, s.x, s.y - 2.4, s.z); // standing on two blocks underneath
  room.message('a', { t: 'open', id: s.id });
  assert.ok(!room.chests.get(s.id).open, 'not from below');
  for (const c of stashes) { put(a, c.x + 0.5, c.y, c.z); room.message('a', { t: 'open', id: c.id }); assert.ok(room.chests.get(c.id).open, c.name + ' opened'); }
  const rs = msgs('a', 'reward');
  assert.equal(rs.filter((m) => m.hideout).length, 6, 'six secret spots found');
  assert.equal(rs.filter((m) => m.hideout).at(-1).found, 6);
  assert.ok(rs.some((m) => m.cosmetic === 'title_secret'), 'Secret Keeper title');
  // re-open after it refills: treasure again, but no second "found"
  room.chests.get(s.id).open = false; put(a, s.x, s.y, s.z); room.message('a', { t: 'open', id: s.id });
  assert.equal(msgs('a', 'reward').filter((m) => m.hideout).length, 6);
});

test('golden snowflakes give more now, with prizes at 5, 15 and 20; chests pay a bonus the first time', () => {
  const { room, msgs } = mkRoom();
  const a = room.join('a', { name: 'Alice', char: 'jingle' });
  const flakes = room.L.collectibles.filter((c) => c.kind === 'snowflake');
  for (const f of flakes) { put(a, f.x, f.y - 1, f.z); room.message('a', { t: 'collect', id: f.id }); }
  const rs = msgs('a', 'reward');
  for (const c of ['trail_glitter', 'scarf_flake', 'title_flakes']) assert.ok(rs.some((m) => m.cosmetic === c), c);
  assert.ok(rs.find((m) => /snowflake 1\/20/.test(m.why)).coins === 10);
  const c = room.L.chests.find((q) => q.tier === 'wood');
  put(a, c.x, c.y, c.z); room.message('a', { t: 'open', id: c.id });
  assert.ok(msgs('a', 'reward').some((m) => /New treasure spot/.test(m.why)), 'first-visit bonus');
  room.chests.get(c.id).open = false; const n = msgs('a', 'reward').length;
  room.message('a', { t: 'open', id: c.id });
  assert.equal(msgs('a', 'reward').slice(n).filter((m) => /New treasure spot/.test(m.why)).length, 0, 'only the first time');
});

test('the wonder of the day is the same for everyone and changes daily; Glitter Day doubles snowflake coins', () => {
  assert.equal(wonderFor(20000), wonderFor(20000));
  assert.equal(new Set(Array.from({ length: WONDERS.length }, (_, i) => wonderFor(20000 + i))).size, WONDERS.length);
  const { room, msgs } = mkRoom({ wonder: 'glitter' });
  const a = room.join('a', { name: 'Alice', char: 'jingle' });
  assert.equal(msgs('a', 'welcome')[0].ex.wonder, 'glitter', 'sent with welcome');
  const f = room.L.collectibles.find((c) => c.kind === 'snowflake');
  put(a, f.x, f.y - 1, f.z); room.message('a', { t: 'collect', id: f.id });
  assert.equal(msgs('a', 'reward').at(-1).coins, 20);
});

test('the belfry bell rings for everyone when someone up top rings it (a little reward the first time)', () => {
  const { room, msgs } = mkRoom();
  const a = room.join('a', { name: 'Alice', char: 'jingle' }), b = room.join('b', { name: 'Bob', char: 'frosty' });
  const bf = room.L.props.find((p) => p.id === 'belfry');
  put(a, bf.x, bf.y, bf.z + 3); room.message('a', { t: 'ring' });
  assert.equal(msgs('b', 'bell').length, 0, 'not from the ground');
  put(a, bf.x + 0.5, bf.y + bf.h, bf.z); room.message('a', { t: 'ring' });
  assert.equal(msgs('b', 'bell').length, 1, 'everyone hears it');
  assert.ok(msgs('a', 'reward').some((m) => /Belfry bell/.test(m.why)));
  room.time += 5; room.message('a', { t: 'ring' });
  assert.equal(msgs('b', 'bell').length, 2);
  assert.equal(msgs('a', 'reward').filter((m) => /Belfry bell/.test(m.why)).length, 1, 'reward only once');
});

test('Santa: announced, drops a trail of gifts with one golden bell, then wraps every present again', () => {
  const { room, msgs } = mkRoom();
  const a = room.join('a', { name: 'Alice', char: 'jingle' });
  const p = room.L.presents[0]; put(a, p.x, p.y, p.z); room.message('a', { t: 'open', id: p.id });
  assert.equal(room.presents.get(p.id).alive, false);
  room.explore.santa();
  assert.ok(msgs('a', 'ev').some((m) => m.k === 'santaSoon'));
  for (let i = 0; i < 60 * 45; i++) room.tick(1 / 60);
  assert.ok(msgs('a', 'ev').some((m) => m.k === 'santa'), 'flew over');
  const gifts = [...room.ents.values()].filter((e) => e.kind === 'gift' && (e.tier === 'santa' || e.tier === 'bell'));
  assert.ok(gifts.length >= 4 && gifts.filter((e) => e.tier === 'bell').length <= 1, 'gifts dropped: ' + gifts.length);
  assert.equal(room.presents.get(p.id).alive, true, 'presents refilled');
  assert.ok(msgs('a', 'ev').some((m) => m.k === 'refill'));
});

test('room event: Snowball Star - everyone pelts it together, then the whole room celebrates', () => {
  const { room, msgs } = mkRoom();
  const a = room.join('a', { name: 'Alice', char: 'jingle' }), b = room.join('b', { name: 'Bob', char: 'frosty' });
  const e = room.explore.startEvent('star');
  assert.equal(e.goal, ROOM_EVENTS.star.goal(2));
  assert.ok(msgs('b', 'rev').some((m) => m.k === 'start' && m.e.id === 'star'));
  // Alice throws at the star from 8 m away until it bursts
  put(a, e.x, e.y - 1.5, e.z + 8); put(b, e.x + 30, room.T.heightAt(e.x + 30, e.z), e.z);
  let seq = 0;
  for (let k = 0; k < 40 && room.explore.ev; k++) {
    a.lastThrow = -99; a.ammo.snowball = 9;
    room.doThrow(a, 'snowball', [e.x, e.y, e.z + 7], [0, 1.2, -18], 1, ++seq);
    for (let i = 0; i < 30; i++) room.tick(1 / 60);
  }
  assert.equal(room.explore.ev, null, 'the star burst');
  const end = msgs('b', 'rev').find((m) => m.k === 'end');
  assert.ok(end && end.ok === 1 && end.top === 'Alice', 'finished, Alice the biggest helper');
  assert.ok(msgs('a', 'reward').some((m) => m.event === 'star' && m.coins > 0), 'helper rewarded');
  assert.ok(msgs('b', 'reward').some((m) => m.event === 'star' && m.xp > 0 && !m.coins), 'everyone else celebrates too');
  for (let i = 0; i < 60 * 3; i++) room.tick(1 / 60);
  assert.ok([...room.ents.values()].filter((x) => x.kind === 'gift' && x.tier === 'party').length >= 5, 'party gifts rained down');
});

test('room events: Snowman Parade counts snowmen built in the plaza; Lantern Lights lights by walking up or a snowball', () => {
  const { room, msgs } = mkRoom({ dayOffset: NIGHT });
  const a = room.join('a', { name: 'Alice', char: 'jingle' });
  const e = room.explore.startEvent('parade');
  assert.equal(e.goal, 3);
  a.snow = 30;
  const spots = [[6, 6], [-6, 6], [6, -6]];
  for (const [x, z] of spots) { put(a, x - 2, room.T.heightAt(x - 2, z), z); room.message('a', { t: 'st', s: [a.m.x, a.m.y, a.m.z, 0, 0, 0, 0, 0, 0, 0] }); room.message('a', { t: 'build', k: 'snowman', x: x + 0.6, y: room.T.heightAt(x + 0.6, z + 0.6), z: z + 0.6, r: 0 }); room.tick(0.1); }
  const done = msgs('a', 'rev').find((m) => m.k === 'end' && m.id === 'parade');
  assert.ok(done && done.ok === 1 && done.made.length === 3, 'parade complete: ' + JSON.stringify(msgs('a', 'rev').map((m) => m.k + ':' + (m.p ?? '')) ) + ' ' + JSON.stringify(msgs('a', 'nobuild')));
  // lanterns (dusk to dawn)
  const ev = room.explore.startEvent('lanterns');
  assert.ok(ev);
  const L = room.L.lanterns;
  for (let i = 0; i < 5; i++) { put(a, L[i].x + 1, L[i].y, L[i].z); for (let k = 0; k < 6; k++) room.tick(0.05); }
  assert.equal(room.explore.ev.prog, 5, 'five lit by walking up');
  const lx = LAKE.x - L[5].x, lz = LAKE.z - L[5].z, ll = Math.hypot(lx, lz), ox = L[5].x + (lx / ll) * 5, oz = L[5].z + (lz / ll) * 5;
  put(a, ox, room.world.groundAt(ox, oz, 20).y, oz);
  room.doThrow(a, 'snowball', [ox, L[5].y + 1.9, oz], [(-lx / ll) * 14, 1.2, (-lz / ll) * 14], 1, 900);
  for (let i = 0; i < 40; i++) room.tick(1 / 60);
  assert.ok(msgs('a', 'rev').some((m) => m.k === 'end' && m.id === 'lanterns' && m.ok === 1), 'the last one lit by a snowball');
  assert.equal(room.explore.pub().lit, 1, 'they stay lit till dawn');
});

test('somebody brand new is left in peace till their first quest is done: no event, no Santa, no Hat Bandit (v0.45)', () => {
  const { room, msgs } = mkRoom(), a = room.join('a', { name: 'Alice', char: 'jingle' }); a.quests.welcome = { step: 0, n: 0, done: false, got: [] }; put(a, 60, room.T.heightAt(60, 40), 40);
  for (let i = 0; i < 60 * 15; i++) { room.tick(1); a.warmth = a.maxWarmth; } // (a quarter of an hour of it)
  assert.equal(room.explore.ev, null); assert.ok(!msgs('a', 'rev').length); assert.ok(!msgs('a', 'ev').some((m) => /santa/i.test(m.k)), 'Santa kept away'); assert.ok(![...room.players.values()].some((p) => p.mob === 'bandit'));
  a.quests.welcome.done = true; const t0 = room.time; for (let i = 0; i < 400 && !room.explore.ev; i++) room.tick(1); assert.ok(room.explore.ev, 'and then it all starts'); assert.ok(room.time - t0 >= FEET.gap - 1, 'but not in the same breath');
  // a family world: a big sister who's done it all gets her events; so does the world, whoever else has just turned up
  const f = mkRoom(); f.room.join('new', { name: 'Ben', char: 'frosty' }); f.room.join('old', { name: 'Ann', char: 'jingle', quests: { welcome: { step: 2, n: 0, done: true } } }); for (let i = 0; i < 400 && !f.room.explore.ev; i++) f.room.tick(1); assert.ok(f.room.explore.ev);
  // and nobody has to do the Mayor's quest for ever: any quest, level five, or twenty minutes will do
  assert.ok(!foundFeet({}, 0, 60)); assert.ok(!foundFeet({ welcome: { step: 2, done: false } }, 200, 1000)); assert.ok(foundFeet({ imps: { done: true } })); assert.ok(foundFeet({}, 1e5)); assert.ok(foundFeet({}, 0, 1300));
});

test('events only run with people around, and lighting the Great Tree ends in a starfall and a shower of gifts', () => {
  const { room, msgs } = mkRoom();
  for (let i = 0; i < 60 * 8; i++) room.tick(1 / 2);
  assert.equal(room.explore.ev, null, 'nobody here, no event');
  const a = room.join('a', { name: 'Alice', char: 'jingle', quests: { welcome: { step: 2, n: 0, done: true } } });
  for (let i = 0; i < 400 && !room.explore.ev; i++) room.tick(1);
  assert.ok(room.explore.ev, 'an event starts once someone is here');
  room.explore.finishEvent(false);
  assert.ok(msgs('a', 'rev').some((m) => m.k === 'end' && m.ok === 0), 'time ran out');
  for (const id of room.L.collectibles.filter((c) => c.kind === 'shard').map((c) => c.id)) room.shards.add(id);
  put(a, 1, room.T.heightAt(1, 1), 1);
  room.message('a', { t: 'light' });
  assert.ok(room.treeLit);
  assert.ok(msgs('a', 'ev').some((m) => m.k === 'starfall'));
  for (let i = 0; i < 60 * 4; i++) room.tick(1 / 60);
  assert.ok([...room.ents.values()].filter((x) => x.kind === 'gift' && x.tier === 'party').length >= 5, 'gift shower');
});
