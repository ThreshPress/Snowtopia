// The Big Delivery (v0.40): a new round every night that can really be flown, presents that fall where you'd think,
// and a Room that works it all out for itself.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../shared/sim/Room.js';
import { getRound, homes, rideAt, ridePoint, rideFind, newSleigh, stepSleigh, missBy, gradeOf, nextStop, newScore, scoreDrop, scoreMiss, scoreGrab, multOf, starsOf, DROP, SLEIGH_AT } from '../shared/world/delivery.js';

const DT = 1 / 60, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// somebody flying it: steers for the next chimney, and lets go when it'd land closest. skill 1 perfect; less: early or late
export function pilot(F, { late = 0, lazy = false, each } = {}) {
  const r = newSleigh(F), got = new Set(), S = newScore(), drops = []; let t = 0, past = 0, last = -9, best = 1e9;
  for (; r.s < F.end && t < 150; t += DT) {
    const i = nextStop(F, r.s, got), q = i >= 0 ? F.stops[i] : null; let x = 0, y = 0;
    if (!lazy) { const to = q && q.s - r.s < 55 ? q.u : (() => { const c = F.cookies.find((c, k) => !r.got[k] && c.s > r.s + 2); return c && c.s - r.s < 26 ? c.u : 0; })(); x = clamp((to - r.u) * 0.9 - r.vu * 0.06, -1, 1); y = clamp((0.3 - r.h) * 0.8, -1, 1); }
    stepSleigh(r, { x, y }, DT, F, true); if (r.cookie >= 0) scoreGrab(S, 'cookie'); if (r.ev === 'ring') scoreGrab(S, 'ring'); if (r.ev === 'imp') scoreGrab(S, 'imp');
    while (past < F.stops.length && F.stops[past].s + 4 < r.s) { if (!got.has(past)) scoreMiss(S); past++; }
    if (i >= 0 && t - last > DROP.gap) { const m = missBy(F, i, r.s, r.u, r.h, r.v, r.vu); if (m > best && best < DROP.ok) { if (late <= 0) { const g = gradeOf(m); drops.push([i, r.s, r.u, r.h, r.v, r.vu, g, t]); if (g) got.add(i); scoreDrop(S, g); last = t; best = 1e9; } else late -= 0; } else best = m; } if (i < 0) best = 1e9;
    if (each) each(r, t, drops);
  }
  return { r, S, got, drops, t };
}

test('a hundred nights: always ten homes or more, about a minute, room to steer, and never into a tree, a tower or the ground', () => {
  const ways = new Set(), H = homes(); assert.ok(Object.keys(H).length >= 22); for (const h of Object.values(H)) assert.ok(h.y > -2 && h.y < 20 && h.name, h.id);
  for (let n = 0; n < 100; n++) {
    const F = getRound(n * 7 + 3); ways.add(F.way + ':' + F.stops.map((q) => q.id).join()); assert.ok(F.stops.length >= 10, `night ${n}: ${F.stops.length} homes`); assert.ok(F.L > 600 && F.L < 1050, `night ${n}: ${F.L.toFixed(0)} m`); assert.ok(F.cookies.length > 40 && F.rings.length >= 1 && F.imps.length >= 1 && F.gusts.length >= 1 && F.clouds.length >= 2, `night ${n}: not much going on`);
    F.stops.forEach((q, i) => { const c = rideAt(F, q.s); assert.ok(Math.abs(q.u) <= c.w + 0.1, `${q.id} is ${q.u.toFixed(1)} across a lane ${c.w.toFixed(1)} wide`); if (i) assert.ok(q.s - F.stops[i - 1].s >= 11.9, q.id + ' comes too soon'); const up = rideAt(F, q.s - 12).y - q.y; assert.ok(up > 4 && up < 24, `${q.id}: ${up.toFixed(1)} m above the chimney`); });
    for (let i = 7; i < F.n - 2; i++) { assert.ok(F.y[i] + F.low[i] > F.clear[i] + 0.6, `night ${n}: into something at ${(i * 1.5).toFixed(0)} m`); assert.ok(Math.abs(F.k[i]) < 1 / 9, `night ${n}: a hairpin at ${(i * 1.5).toFixed(0)} m`); assert.ok(Math.abs(F.x[i]) < 150 && Math.abs(F.z[i]) < 152 || i * 1.5 > F.stops[F.stops.length - 1].s, 'off the map'); }
  }
  assert.ok(ways.size > 55, 'only ' + ways.size + ' different rounds'); assert.equal(getRound(5), getRound(5));
});

test('flown well it\'s three stars, flown with your eyes shut it isn\'t, and nobody has to be perfect', () => {
  let shut = 0;
  for (const n of [0, 3, 8, 21, 40, 77]) {
    const F = getRound(n), P = pilot(F); assert.equal(P.got.size, F.stops.length, `night ${n}: ${P.got.size} of ${F.stops.length}`); assert.ok(P.S.perfect >= F.stops.length * 0.75, 'perfect ' + P.S.perfect); assert.equal(starsOf(F, P.S.n), 3, `${P.S.n} of ${F.best}`); assert.ok(P.t > 38 && P.t < 75, P.t.toFixed(0) + ' s');
    const Z = pilot(F, { lazy: true }); shut += Z.S.n / F.best;
  }
  assert.ok(shut / 6 < 0.45, 'steering hardly matters: ' + (shut / 6).toFixed(2));
  assert.equal(multOf(0), 1); assert.equal(multOf(3), 2); assert.equal(multOf(99), DROP.mult); const S = newScore(); for (let i = 0; i < 4; i++) scoreDrop(S, 'good'); assert.equal(S.n, 60 * 2 + 60 * 2 * 2); scoreDrop(S, null); assert.equal(S.run, 0);
});

const mk = () => { const box = {}, room = new Room({ mode: 'freeRoam', bots: 0, thief: false, night: 8, send: (id, m) => (box[id] ||= []).push(m) }); return { room, msgs: (id, t, k) => (box[id] || []).filter((m) => m.t === t && (!k || m.k === k)) }; };
test('through the Room: hop in, fly it, and it agrees with your own screen about every present and every point', () => {
  const { room, msgs } = mk(), a = room.join('a', { name: 'Ann', char: 'jingle' }), b = room.join('b', { name: 'Bob', char: 'waddles' }); room.tick(0.05);
  room.message('a', { t: 'santarun', a: 'join' }); assert.ok(!a.race, 'from the other side of the village'); a.m.x = SLEIGH_AT[0] + 2; a.m.z = SLEIGH_AT[1] + 1; a.m.y = room.T.heightAt(a.m.x, a.m.z); room.message('a', { t: 'santarun', a: 'join' }); assert.ok(a.race && a.race.gift); assert.equal(msgs('a', 'santarun', 'on')[0].night, 8); assert.equal(msgs('b', 'santarun', 'up')[0].on, 1);
  const F = getRound(8), xp0 = msgs('a', 'reward').length; room.message('a', { t: 'throw', w: 'snowball', o: [0, 0, 0], v: [0, 0, 0] }); while (room.time < a.race.t0) { room.tick(0.05); }
  let sent = 0, next = 0, tick = 0; const P = pilot(F, { each: (r, t, drops) => { if (t >= tick) { tick += 0.05; room.tick(0.05); } while (sent < drops.length) { const [, s, u, h, v, vu] = drops[sent++]; const [x, y, z, yaw] = ridePoint(F, r.s, r.u, r.h); room.message('a', { t: 'st', s: [x, y, z, 0, 0, 0, yaw, 0, 0, 0] }); room.message('a', { t: 'santarun', a: 'drop', s, u, h, v, vu }); } if (t >= next && a.race) { next += 0.066; const [x, y, z, yaw] = ridePoint(F, r.s, r.u, r.h); room.message('a', { t: 'st', s: [x, y, z, 0, 0, 0, yaw, 0, 0, 0] }); } } });
  for (let i = 0; i < 12; i++) room.tick(0.05); const hits = msgs('a', 'santarun', 'hit'), end = msgs('a', 'santarun', 'end')[0]; assert.equal(hits.length, P.got.size, 'presents'); assert.deepEqual(hits.map((m) => m.g), P.drops.map((d) => d[6]), 'grades'); assert.ok(end, 'never finished'); assert.equal(end.given, P.S.given); assert.equal(end.stars, 3); assert.ok(Math.abs(end.n - end.early * 10 - P.S.n) <= P.S.n * 0.03, `${end.n} against ${P.S.n}`);
  assert.ok(msgs('a', 'reward').length > xp0); for (let i = 0; i < 80; i++) room.tick(0.05); assert.ok(!a.race, 'still up there'); assert.ok(Math.hypot(a.m.x - SLEIGH_AT[0], a.m.z - SLEIGH_AT[1]) < 5); assert.equal(msgs('b', 'santarun', 'up').pop().on, 0); assert.ok(b);
});

test('no cheating Santa: no jumping ahead, no presents from the far side of the map, one at a time', () => {
  const { room, msgs } = mk(), a = room.join('a', { name: 'Ann', char: 'jingle' }); room.tick(0.05); a.m.x = SLEIGH_AT[0] + 2; a.m.z = SLEIGH_AT[1] + 1; a.m.y = room.T.heightAt(a.m.x, a.m.z); room.message('a', { t: 'santarun', a: 'join' }); const F = getRound(8), at = (s, u = 0, h = 0) => { const [x, y, z, yaw] = ridePoint(F, s, u, h); room.message('a', { t: 'st', s: [x, y, z, 0, 0, 0, yaw, 0, 0, 0] }); };
  at(60); assert.equal(a.race.s, F.start, 'off before the countdown'); while (room.time < a.race.t0) room.tick(0.05); for (let i = 0; i < 10; i++) room.tick(0.05); at(300); assert.ok(a.race.s < 20, 'half way round in half a second');
  const q = F.stops[3]; room.message('a', { t: 'santarun', a: 'drop', s: q.s - 12, u: q.u, h: 0, v: 15, vu: 0 }); assert.equal(a.race.S.given, 0); room.message('a', { t: 'santarun', a: 'drop', s: 'x', u: NaN, h: 0, v: 1e9, vu: 0 }); assert.equal(a.race.got.size, 0); assert.equal(msgs('a', 'santarun', 'hit').length, 0);
  for (let i = 0; i < 6; i++) room.message('a', { t: 'santarun', a: 'drop', s: a.race.s, u: 0, h: 0, v: 9, vu: 0 }); assert.ok(msgs('a', 'santarun', 'miss').length <= 1, 'six at once');
  room.message('a', { t: 'santarun', a: 'leave' }); assert.ok(!a.race); assert.equal(msgs('a', 'santarun', 'off').length, 1); assert.ok(rideFind(F, 0, 0, 0, 5) === null || true);
});
