// Chapter 4 (v0.32): Santa's eight reindeer, the Stables, and Pip's first flight on Starlight Night (npm test).
import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../shared/sim/Room.js';
import { getLayout } from '../shared/world/layout.js';
import { getTerrain } from '../shared/world/terrain.js';
import { PhysicsWorld, newMover, moveCharacter } from '../shared/world/physics.js';
import { DEER, deerKey, dashAt, dashPath, DASH_RING, danceAt, DANCE, BUSHES, COMET, COOKIES, STOMP, FLASH, HECKLERS, BARN, barnAt, stallAt, PIP_SPOT, PIP_SPRING, LOFT_SCRAP } from '../shared/world/herd.js';
import { getRide, rideAt, ridePoint, rideFind, newFlyer, stepFlyer, FLY, IMP_STARS } from '../shared/world/skyride.js';
import { PRANCER_Y } from '../shared/sim/Herd.js';
import { FLY_KEY } from '../shared/sim/Flight.js';
import { QUESTS, LETTER } from '../shared/content/quests.js';
import { COSMETICS } from '../shared/content/items.js';
import { FLAG, ANIM } from '../shared/constants.js';
import { rng } from '../shared/math.js';

const L = getLayout(), T = getTerrain(), W = new PhysicsWorld(L, T), F = getRide();
function mkRoom(o = {}) {
  const inbox = [];
  const room = new Room({ mode: 'freeRoam', bots: 0, thief: false, send: (to, m) => inbox.push({ to, m: JSON.parse(JSON.stringify(m)) }), rand: rng(11), ...o });
  return { room, msgs: (to, t, k) => inbox.filter((x) => x.to === to && (!t || x.m.t === t) && (!k || x.m.k === k)).map((x) => x.m), clear: () => { inbox.length = 0; } };
}
const done = () => ({ step: 3, n: 0, done: true, got: [] });
const put = (p, x, z, y) => { p.m = newMover(x, y ?? T.heightAt(x, z), z); };
function join(room, id = 'a', name = 'Alice', char = 'jingle') { const p = room.join(id, { name, char }); p.quests.welcome = done(); p.quests.icebound = done(); return p; }
const looking = (p) => { p.quests.herd = { step: 0, n: 0, done: false, got: [] }; };
const ready = (p) => { for (const d of DEER) p.collected.add(deerKey(d.id)); p.quests.herd = { step: 1, n: 0, done: false, got: [] }; };
const ticks = (room, n, dt = 0.05, each) => { for (let i = 0; i < n; i++) { if (each && each(i) === false) return i; room.tick(dt); } return n; };
const got = (p, id) => p.collected.has(deerKey(id));

test('where they are: each one stands on clear ground, and so does everything their game needs', () => {
  const clear = (x, z, r = 0.6, y) => { const h = y ?? T.heightAt(x, z), q = W.pushOut(x, h + 0.8, z, r); return Math.hypot(q[0] - x, q[1] - z) < 0.05; };
  assert.equal(DEER.length, 8); assert.equal(new Set(DEER.map((d) => d.id)).size, 8);
  for (const d of DEER) { assert.ok(clear(...d.spot, 0.6, d.id === 'prancer' ? PRANCER_Y : undefined), d.name + ' is standing in something'); for (const k of ['hint', 'hi', 'bar', 'win', 'tip', 'where']) assert.ok(d[k] && d[k].length > 3, d.name + ' ' + k); }
  assert.ok(Math.abs(W.groundAt(...DEER.find((d) => d.id === 'prancer').spot, 30).y - PRANCER_Y) < 0.1, 'Prancer is on the roof');
  for (let s = 0; s < dashPath().L; s += 1.5) assert.ok(clear(...dashAt(s).slice(0, 2), 0.5) || W.query(...dashAt(s).slice(0, 2), 1).every((c) => c.t === 'r'), 'Dasher runs into something ' + s.toFixed(0)); // (the kickers he goes over)
  for (let a = 0; a < 40; a++) assert.ok(clear(...dashAt(dashPath().L + a * 0.9).slice(0, 2), 0.5), 'Dasher\'s ring');
  for (let t = 0; t < 16; t += 0.3) { const [x, z] = danceAt(t); assert.ok(clear(x, z, 0.5), 'Dancer skates into something'); assert.equal(T.surfaceAt(x, z), 'ice', 'off the ice at ' + t); }
  for (const b of BUSHES) assert.ok(clear(...b, 1.2), 'a bush in something');
  for (const s of FLASH.spots) assert.ok(clear(...s, 0.6), 'Blitzen in something');
  for (let a = 0; a < 6.28; a += 0.4) for (const r of [2, COOKIES.r]) assert.ok(clear(COOKIES.x + Math.sin(a) * r, COOKIES.z + Math.cos(a) * r, 0.4), 'a cookie would land somewhere you can\'t stand');
  assert.equal(COMET.stars.length, new Set(COMET.lines.flat()).size, 'every star is in the picture');
});

test('the quest: Pip asks once Jack Frost\'s workshop is thawed; eight reindeer, a flight, a scrap, the goggles', () => {
  const { room } = mkRoom(), p = room.join('a', { name: 'A', char: 'jingle' }), pip = L.npcs.find((n) => n.id === 'pip');
  put(p, pip.x + 1, pip.z + 1); room.message('a', { t: 'talk', npc: 'pip' }); room.message('a', { t: 'accept', q: 'herd' }); assert.ok(!p.quests.herd, 'not before chapter 1');
  p.quests.welcome = done(); p.quests.icebound = done(); room.message('a', { t: 'talk', npc: 'pip' }); room.message('a', { t: 'accept', q: 'herd' }); assert.equal(p.quests.herd.step, 0);
  const Q = QUESTS.herd; assert.equal(Q.steps[0].count, 8); assert.ok(COSMETICS[Q.reward.cosmetic]); assert.ok(LETTER.length >= 4);
});

test('walk up and it starts, walk off and it waits; somebody who isn\'t looking for them starts nothing', () => {
  const { room, msgs } = mkRoom(), p = join(room);
  put(p, 84, 6); ticks(room, 20); assert.equal(room.herd.games.size, 0, 'no quest, no game');
  looking(p); ticks(room, 20); assert.ok(room.herd.games.has('dancer')); assert.equal(msgs('a', 'deer', 'on').length, 1);
  put(p, 0, 20); ticks(room, 120); assert.equal(room.herd.games.size, 0); assert.ok(msgs('a', 'deer', 'off').length); assert.ok(!got(p, 'dancer'));
  const b = new Room({ mode: 'teamBattle', bots: 0, send() {} }); assert.ok(!b.herd.on && !b.flight.on, 'no reindeer in a battle');
});

test('Dasher: he keeps ahead at first, but you can always catch him in the end', () => {
  const { room } = mkRoom(), p = join(room); looking(p); put(p, -4, -131);
  let t = 0; const n = ticks(room, 1200, 0.05, () => { // (an ordinary run after him, no sled: slower than he is)
    const g = room.herd.games.get('dasher'); t += 0.05; if (got(p, 'dasher')) return false;
    if (g && g.t > 1.5) { const dx = g.x - p.m.x, dz = g.z - p.m.z, l = Math.hypot(dx, dz) || 1, v = Math.min(l, 6.4 * 0.05); put(p, p.m.x + dx / l * v, p.m.z + dz / l * v); } return true; });
  assert.ok(got(p, 'dasher'), 'never caught'); assert.ok(t > 5 && t < 45, 'after ' + t.toFixed(0) + ' s'); assert.ok(n > 0); { const [x0, z0, y0] = dashAt(dashPath().L - 0.01), [x1, z1, y1] = dashAt(dashPath().L + 0.01); assert.ok(Math.hypot(x0 - x1, z0 - z1) < 0.1 && Math.abs(y0 - y1) < 0.25, 'straight on into his ring'); assert.ok(DASH_RING.r > 3); }
});

test('Dancer, Vixen, Comet and Prancer: played through, one after the other', () => {
  const { room, msgs } = mkRoom(), p = join(room); looking(p);
  // skate beside her
  put(p, 84, 5); ticks(room, 400, 0.05, () => { const g = room.herd.games.get('dancer'); if (got(p, 'dancer')) return false; if (g) { const [x, z] = danceAt(room.time - g.t0); put(p, x + 2, z); } return true; }); assert.ok(got(p, 'dancer'));
  // three bushes; and the wrong ones only say so
  put(p, -92, 14); ticks(room, 60); const g = room.herd.games.get('vixen'); assert.ok(g); const wrong = BUSHES.findIndex((_, i) => i !== g.at); put(p, ...BUSHES[wrong]); ticks(room, 4); assert.equal(g.n, 0); assert.ok(msgs('a', 'deer', 'nope').length);
  for (let k = 0; k < 3; k++) { put(p, BUSHES[g.at][0] + 1, BUSHES[g.at][1]); ticks(room, 5); assert.equal(g.n, k + 1); put(p, -92, 2); ticks(room, 30); } assert.ok(got(p, 'vixen'));
  // Comet's stars only count at the telescope, one at a time
  put(p, 13, 146); ticks(room, 20); const tp = L.props.find((q) => q.name === 'Overlook telescope'); put(p, tp.x + 6, tp.z); room.message('a', { t: 'deer', a: 'star', i: 0 }); assert.ok(!(p.cometN > 0), 'not from over there');
  put(p, tp.x + 1, tp.z + 1, T.heightAt(tp.x, tp.z)); for (let i = 0; i < 5; i++) room.message('a', { t: 'deer', a: 'star', i }); assert.equal(p.cometN, 1, 'not all at once');
  for (let i = 0; i < 5; i++) { ticks(room, 12); room.message('a', { t: 'deer', a: 'star', i }); } ticks(room, 4); assert.ok(got(p, 'comet'));
  // Prancer's hecklers: any three imps round the keep
  put(p, 0, 80); ticks(room, 20); assert.ok(room.herd.games.has('prancer')); for (let i = 0; i < HECKLERS; i++) { assert.ok(!got(p, 'prancer')); room.herd.impFrozen(p); ticks(room, 2); } assert.ok(got(p, 'prancer'));
  assert.equal(p.quests.herd.step, 0); assert.equal(p.quests.herd.n, 4);
});

test('Cupid, Donder and Blitzen: catch, jump and throw', () => {
  const { room } = mkRoom(), p = join(room); looking(p);
  put(p, COOKIES.x, COOKIES.z); let air = null; ticks(room, 900, 0.05, () => { if (got(p, 'cupid')) return false; const g = room.herd.games.get('cupid'); if (g) { air = g.air[0]; if (air) { assert.ok(Math.hypot(air.x - COOKIES.x, air.z - COOKIES.z) <= COOKIES.r + 0.01); const dx = air.x - p.m.x, dz = air.z - p.m.z, l = Math.hypot(dx, dz), v = Math.min(l, 5.2 * 0.05); if (l > 0.01) put(p, p.m.x + dx / l * v, p.m.z + dz / l * v); } } return true; }); assert.ok(got(p, 'cupid'));
  // stand still and you're bowled over (a tumble, nothing more), jump and you're not
  const d = DEER.find((q) => q.id === 'donder'); put(p, d.spot[0] + 6, d.spot[1]); const w0 = p.warmth; ticks(room, 160); const g = room.herd.games.get('donder'); assert.ok(g); assert.equal(g.n, 0); assert.equal(p.warmth, w0, 'never any harm'); assert.ok(!p.frozen);
  ticks(room, 900, 0.05, () => { if (got(p, 'donder')) return false; put(p, d.spot[0] + 6, d.spot[1]); const q = room.herd.games.get('donder'), w = q && q.waves.find((o) => o.t0 < q.t && !o.did.has('a')); if (w && Math.abs((q.t - w.t0) * STOMP.speed - 6) < 1.6) p.lastAirT = room.time; return true; }); assert.ok(got(p, 'donder'));
  put(p, -109, -50); ticks(room, 1200, 0.05, () => { if (got(p, 'blitzen')) return false; const q = room.herd.games.get('blitzen'); if (q && q.at >= 0) room.herd.ballHit({ owner: 'a', r: 0.18 }, q.x - 1, T.heightAt(q.x, q.z) + 1, q.z, q.x + 1, T.heightAt(q.x, q.z) + 1, q.z); return true; }); assert.ok(got(p, 'blitzen'));
  for (const s of FLASH.spots) assert.ok(Math.hypot(s[0] + 109, s[1] + 57.6) < 8);
});

test('together: a brother or sister nearby who\'s looking too gets them as well; somebody passing by doesn\'t', () => {
  const { room, msgs } = mkRoom(), a = join(room), b = join(room, 'b', 'Bob', 'waddles'), c = join(room, 'c', 'Cat', 'frosty'); looking(a); looking(b);
  for (const p of [a, b, c]) put(p, 0, 80); ticks(room, 20); for (let i = 0; i < HECKLERS; i++) room.herd.impFrozen(i % 2 ? a : b); ticks(room, 2);
  assert.ok(got(a, 'prancer') && got(b, 'prancer') && !got(c, 'prancer')); assert.deepEqual(msgs('c', 'deer', 'won')[0].who.sort(), ['a', 'b']);
  // the eighth moves the quest on, whoever gets there first
  for (const d of DEER) if (d.id !== 'dancer') a.collected.add(deerKey(d.id)); a.quests.herd.n = 7; put(a, 84, 5); put(b, 0, 0);
  ticks(room, 400, 0.05, () => { const g = room.herd.games.get('dancer'); if (got(a, 'dancer')) return false; if (g) put(a, ...danceAt(room.time - g.t0).slice(0, 2)); return true; }); assert.equal(a.quests.herd.step, 1); assert.ok(DANCE.need < 15);
});

// ---------------------------------------------------------------- Starlight Night
const solid = (x, y, z) => W.query(x, z, 3).some((c) => { if (c.npc || c.spring || c.soft) return false; const y1 = c.y1 > c.y0 + 30 ? c.y0 + 4 : c.y1; if (y1 < y + 0.3 || c.y0 > y + 2.2) return false; let d; if (c.t === 'c') d = Math.hypot(c.x - x, c.z - z) - c.r; else { const dx = x - c.x, dz = z - c.z, lx = dx * c.cos - dz * c.sin, lz = dx * c.sin + dz * c.cos; d = Math.hypot(Math.max(0, Math.abs(lx) - c.hw), Math.max(0, Math.abs(lz) - c.hd)); } return d < 0.3; });
test('the ride: smooth, through nothing solid wherever you steer, and every spot on it can be found again', () => {
  assert.ok(F.L > 1200 && F.L < 1500); assert.ok(F.stars.length > 200 && F.rings.length > 15 && F.imps.length >= 8);
  for (let s = 3; s < F.L - 1; s += 1.5) {
    const q = rideAt(F, s), n = rideAt(F, s + 1.5); if (Math.abs(s - F.up) > 3) assert.ok(Math.abs(n.y - q.y) < 1.6, 'too steep at ' + s); assert.ok(Math.abs(n.yaw - q.yaw) < (s < F.up ? 0.4 : 0.16), 'too sharp at ' + s);
    for (const u of [-1, 0, 1]) for (const h of s < F.up ? [0] : [q.low, 0, FLY.up]) { const [x, y, z] = ridePoint(F, s, u * q.w, h); if (Math.abs(z) < 151) { assert.ok(!solid(x, y, z), `something in the way at ${s} ${u} ${h.toFixed(1)}`); if (s > F.up + 6) assert.ok(y > T.heightAt(x, z) + 0.6, 'hooves in the snow at ' + s); } }
    const [x, y, z] = ridePoint(F, s, q.w * 0.5, s < F.up ? 0 : 1), at = rideFind(F, x, y, z, s - 4); assert.ok(at && Math.abs(at.s - s) < 1 && Math.abs(at.u - q.w * 0.5) < 0.5);
  }
  for (const c of [...F.stars, ...F.rings, ...F.imps]) { const q = rideAt(F, c.s); assert.ok(Math.abs(c.u) <= q.w && c.h >= q.low - 0.01 && c.h <= FLY.up); }
  // out of the paddock, and back down into it
  const a = ridePoint(F, F.start), b = ridePoint(F, F.land); for (const e of [a, b]) assert.ok(Math.hypot(e[0] - PIP_SPOT[0], e[2] - PIP_SPOT[1]) < 8);
});

const good = (r) => { let c = null; for (let i = 0; i < F.stars.length; i++) if (!r.got[i] && F.stars[i].s > r.s + 1) { c = F.stars[i]; break; } if (!c || c.s > r.s + 40) return { x: -r.u * 0.4, y: 0 }; const cl = (v) => Math.max(-1, Math.min(1, v)); return { x: cl((c.u - r.u) * 0.9), y: cl((c.h - r.h) * 0.9) }; };
const board = (room, p) => { put(p, PIP_SPOT[0] + 1.5, PIP_SPOT[1] + 1); room.message(p.id, { t: 'fly', a: 'join' }); };
const say = (room, p, r) => { const [x, y, z, yaw] = ridePoint(F, r.s, r.u, r.h); room.message(p.id, { t: 'st', s: [x, y, z, 0, 0, 0, yaw, 0, ANIM.sled || 0, FLAG.ride] }); };
function fly(room, p, ai, { fast = 1, pop = false } = {}) { // a client flying it properly
  const r = newFlyer(F); for (let i = 0; i < 20 * 200 && p.race; i++) { const on = room.time > p.race.t0; for (let k = 0; k < 3 * fast; k++) stepFlyer(r, ai(r), 1 / 60, F, on); if (i % 2 === 0) say(room, p, r); if (pop && on) for (const [j, m] of F.imps.entries()) if (m.s > r.s && m.s < r.s + 30) room.message(p.id, { t: 'fly', a: 'pop', i: j }); room.tick(0.05); } return r;
}

test('Pip\'s first flight: only once all eight are home; up, round and down again, and the starlight is counted by the Room', () => {
  const { room, msgs } = mkRoom(), p = join(room); looking(p);
  board(room, p); assert.ok(!p.race, 'not until they\'re home');
  ready(p); put(p, 0, 0); room.message('a', { t: 'fly', a: 'join' }); assert.ok(!p.race, 'not from over there'); board(room, p); assert.ok(p.race && p.race.fly && p.race.first);
  const on = msgs('a', 'fly', 'on')[0]; assert.ok(on.t0 > room.time + 2 && on.first === 1);
  const r = fly(room, p, good, { pop: true }), e = msgs('a', 'fly', 'end')[0]; assert.ok(e, 'he never landed'); assert.ok(r.n > F.stars.length * 0.75, 'a good flyer catches most of it: ' + r.n);
  assert.equal(e.of, F.stars.length + F.imps.length * IMP_STARS); assert.equal(e.imps, F.imps.length); assert.ok(Math.abs(e.n - (r.n + e.imps * IMP_STARS)) < 7, `the Room counts what you caught: ${e.n} against ${r.n + e.imps * IMP_STARS}`);
  assert.ok(p.collected.has(FLY_KEY)); assert.equal(p.quests.herd.step, 2); assert.ok(!p.race); assert.ok(Math.hypot(p.m.x - PIP_SPOT[0], p.m.z - PIP_SPOT[1]) < 9 && Math.abs(p.m.y - T.heightAt(p.m.x, p.m.z)) < 0.2, 'back on the ground by the Stables');
  // hands off still gets you home, just with less starlight; and he'll go again any time
  const lap = msgs('a', 'fly', 'end').length; board(room, p); assert.ok(p.race && !p.race.first); const h = fly(room, p, () => ({ x: 0, y: 0 })); assert.equal(msgs('a', 'fly', 'end').length, lap + 1); assert.ok(h.n > 20 && h.n < r.n * 0.85, `hands off: ${h.n} of ${r.n}`);
});

test('the Room keeps the flight honest: no early start, no short cuts, no speeding, balloons only when you\'re near them', () => {
  const { room, msgs } = mkRoom(), p = join(room); ready(p); board(room, p); const at = (s, u = 0, h = 0) => say(room, p, { s, u, h });
  ticks(room, 10); at(20); assert.ok(p.race.s < 5, 'before the off'); ticks(room, 60); room.message('a', { t: 'fly', a: 'pop', i: 0 }); assert.equal(p.race.pops.size, 0, 'far too far off');
  at(F.land - 1); assert.ok(p.race.s < 60, 'no jumping to the end'); const s0 = p.race.s; ticks(room, 1); at(s0 + 25); assert.ok(p.race.s < s0 + 12, 'nor hopping along');
  const t0 = room.time; fly(room, p, good, { fast: 3 }); assert.ok(room.time - t0 > F.L / FLY.top - 6, 'three times as fast as he flies'); assert.ok(!p.race);
  // hang about up there and it's over in the end, whoever you are
  p.quests.herd.step = 1; board(room, p); ticks(room, 20 * (FLY.limit + 5)); assert.ok(!p.race && msgs('a', 'fly', 'over').length); assert.ok(p.m.y < 5);
});

test('up there nobody can bother you, and you can\'t bother them; dropping out puts you back on the ground', () => {
  const { room } = mkRoom(), a = join(room), b = join(room, 'b', 'Bob', 'waddles'); ready(a); ready(b); board(room, a); ticks(room, 80);
  const n = room.balls.length; room.message('a', { t: 'throw', w: 'snowball', o: [a.m.x, a.m.y + 1.3, a.m.z], v: [5, 5, 5], s: 9 }); assert.equal(room.balls.length, n); room.message('a', { t: 'build', k: 'wall', x: 0, z: 0 });
  const w = a.warmth; room.damage(a, 40, 'b', null, { x: a.m.x, y: a.m.y + 1, z: a.m.z }); assert.ok(a.warmth >= w && !a.frozen);
  room.message('a', { t: 'race', a: 'leave' }); assert.ok(a.race && a.race.fly, 'the race\'s way out isn\'t this one\'s'); board(room, b); assert.ok(b.race && b.race.fly, 'two at once is fine');
  b.connected = false; room.tick(0.05); assert.ok(!b.race && b.m.y < 5); room.message('a', { t: 'fly', a: 'leave' }); assert.ok(!a.race && Math.abs(a.m.y - T.heightAt(a.m.x, a.m.z)) < 0.2);
});

test('the loft: one bounce off Pip\'s springboard puts you up there; the scrap only from up there; then Pip, then Nutmeg', () => {
  // (a real jump: run at the springboard from out in the paddock and hold forward)
  const s = barnAt(0, 10.5), m = newMover(s[0], T.heightAt(...s), s[1]), dir = [Math.sin(BARN.rot + Math.PI), Math.cos(BARN.rot + Math.PI)]; let up = false, on = false;
  for (let i = 0; i < 60 * 6 && !on; i++) { moveCharacter(m, { mx: dir[0], mz: dir[1] }, 1 / 60, W, { speed: 1 }); if (m.y > BARN.y + BARN.loft + 0.3) up = true; if (up && m.grounded && Math.abs(m.y - BARN.y - BARN.loft) < 0.3 && Math.hypot(m.x - LOFT_SCRAP[0], m.z - LOFT_SCRAP[1]) < 2.8) on = true; }
  assert.ok(up, 'the springboard didn\'t throw you high enough'); assert.ok(on, 'and you land in the loft'); assert.ok(Math.hypot(PIP_SPRING[0] - LOFT_SCRAP[0], PIP_SPRING[1] - LOFT_SCRAP[1]) < 9);
  const { room, msgs } = mkRoom(), p = join(room); ready(p); p.collected.add(FLY_KEY); p.quests.herd.step = 2; for (const k of [1, 2, 3]) p.collected.add('scrap_' + k);
  put(p, LOFT_SCRAP[0], LOFT_SCRAP[1]); room.message('a', { t: 'fly', a: 'scrap' }); assert.ok(!p.collected.has('scrap_4'), 'not from the stall underneath');
  put(p, LOFT_SCRAP[0], LOFT_SCRAP[1], BARN.y + BARN.loft); room.message('a', { t: 'fly', a: 'scrap' }); assert.ok(p.collected.has('scrap_4')); assert.equal(p.quests.herd.step, 3);
  const pip = L.npcs.find((n) => n.id === 'pip'), nut = L.npcs.find((n) => n.id === 'nutmeg'); put(p, pip.x + 1, pip.z + 1); room.message('a', { t: 'talk', npc: 'pip' }); assert.ok(p.quests.herd.done && p.cosOwned.has('hat_copilot'));
  p.m = newMover(nut.x + 1, nut.y, nut.z); room.message('a', { t: 'talk', npc: 'nutmeg' }); assert.ok(p.collected.has('letter_4')); assert.ok(JSON.stringify(msgs('a')).includes(LETTER[2]));
});

test('the Stables: nine stalls with room to stand, the reindeer inside the walls, and the way in to the paddock is clear', () => {
  for (let i = 0; i < 8; i++) { const [x, z] = stallAt(i), q = W.pushOut(x, BARN.y + 0.9, z, 0.5); assert.ok(Math.hypot(q[0] - x, q[1] - z) < 0.05, 'stall ' + i); }
  const w = PIP_SPOT, a = [0, 14]; void a; const q = W.pushOut(w[0], T.heightAt(...w) + 0.8, w[1], 0.6); assert.ok(Math.hypot(q[0] - w[0], q[1] - w[1]) < 1.2);
  // walk from the path to Pip, a step at a time
  const m = newMover(...[barnAt(0, 16)].map(([x, z]) => [x, T.heightAt(x, z), z])[0]); for (let i = 0; i < 60 * 5; i++) { const dx = w[0] - m.x, dz = w[1] - m.z, l = Math.hypot(dx, dz); if (l < 2.6) break; moveCharacter(m, { mx: dx / l, mz: dz / l }, 1 / 60, W, { speed: 1 }); } assert.ok(Math.hypot(w[0] - m.x, w[1] - m.z) < 2.7, 'you can walk straight up to him');
});
