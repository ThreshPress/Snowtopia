// Mount Marzipan (v0.44): the four slopes (how long they take, that everything on them can be ridden, reached and
// cleared), the ground under them, the lift, and the Room's side (the lift, races, tricks it believes and tricks it
// doesn't, medals, Ziggy's quest).
import test from 'node:test';
import assert from 'node:assert/strict';
import { SLOPES, SLOPE_IDS, SKI, getSlope, slopeAt, slopePoint, groundAt, across, bumpAt, mogulAt, locateOn, newRider, stepRider, autoInput, railQ, points, comboWorth, MEDALS, medalFor, medalsOf, MEDAL_GIFTS, skiKey, TOP, FOOT, RESORT, LIFT, LODGE, SKI_PATH, onTop, offPiste, pylons, cableAt, liftAt, PIPE_LIP } from '../shared/world/slopes.js';
import { getTerrain } from '../shared/world/terrain.js';
import { getLayout } from '../shared/world/layout.js';
import { PhysicsWorld, newMover, moveCharacter } from '../shared/world/physics.js';
import { Room } from '../shared/sim/Room.js';
import { COSMETICS } from '../shared/content/items.js';
import { rng } from '../shared/math.js';
import * as M from '../client/js/assets/procedural/slopes.js';
import { withQuality, GB } from '../client/js/engine/geometry.js';
import { loose } from '../tools/loose.mjs';

const T = getTerrain(), L = getLayout(), W = new PhysicsWorld(L, T), Cs = SLOPE_IDS.map(getSlope);
// ride one to the bottom: act(r, C, t) says what to do
function down(C, act, { gear = 'board', dt = 1 / 60, from = null } = {}) {
  const r = newRider(gear), ev = {}, seen = []; if (from) Object.assign(r, from); let t = 0, stuck = 0;
  while (!r.done && t < 150) { stepRider(r, act(r, C, t), dt, C); t += dt; for (const e of r.ev) { ev[e.k] = (ev[e.k] || 0) + 1; seen.push(e); } r.ev.length = 0; assert.ok([r.s, r.q, r.v, r.vq, r.y, r.vy].every(Number.isFinite), 'a number went wrong at ' + r.s); const g = groundAt(C, r.s, r.q); assert.ok(r.y > g - 0.9 || r.wall, `${C.id}: under the snow at ${r.s.toFixed(0)}, ${(g - r.y).toFixed(2)} m`); stuck = r.v < 2 && r.s > 20 ? stuck + dt : 0; assert.ok(stuck < 4, `${C.id}: stopped at ${r.s.toFixed(0)}`); }
  assert.ok(r.done, `${C.id}: never got to the bottom, at ${r.s.toFixed(0)}`); return { t, r, ev, seen };
}

test('four slopes, each about as long as a trip down the Whoosh, for a beginner and for somebody who knows the way', () => {
  assert.equal(Cs.length, 4);
  for (const C of Cs) for (const gear of ['board', 'ski']) {
    const R = rng(3), easy = down(C, () => ({ x: 0, y: 0 }), { gear }).t, good = down(C, (r) => autoInput(r, C, 1, R), { gear }).t;
    assert.ok(easy > 48 && easy < 84, `${C.id} on a ${gear}, hands off: ${easy.toFixed(0)} s`); assert.ok(good > 43 && good < 66, `${C.id} on a ${gear}, flat out: ${good.toFixed(0)} s`);
    // the medals: just getting down isn't gold, and gold can be had
    assert.ok(MEDALS[C.id].time[0] > good + 8 && MEDALS[C.id].time[2] < easy - 1 && MEDALS[C.id].time[2] > good, `${C.id} ${gear}: gold is ${MEDALS[C.id].time[2]}, flat out ${good.toFixed(1)}, hands off ${easy.toFixed(1)}`);
  }
});

test('the same run at 30, 60 and 120 frames a second', () => {
  for (const C of Cs) { const ts = [30, 60, 120].map((f) => down(C, () => ({ x: 0, y: 0.6 }), { dt: 1 / f }).t); assert.ok(Math.max(...ts) - Math.min(...ts) < 2.2, `${C.id}: ${ts.map((v) => v.toFixed(1)).join(', ')}`); }
});

test('whatever anybody does with their thumbs, they stay on the snow and get to the bottom', () => {
  for (const C of Cs) for (let k = 0; k < 14; k++) { const R = rng(100 + k); let x = 0, y = 0, n = 0; const e = down(C, () => { if (n-- <= 0) { n = 8 + R() * 50; x = R() < 0.25 ? Math.sign(R() - 0.5) : R() * 2 - 1; y = R() < 0.12 ? -1 : R() * 1.6 - 0.6; } return { x, y, jump: R() < 0.03, trick: R() < 0.03 ? 'LRUD'[Math.floor(R() * 4)] : null, grab: R() < 0.3, soak: R() < 0.3 }; }, { gear: k % 2 ? 'ski' : 'board' }); assert.ok(e.t < 140); }
});

test('every jump throws you a good way and puts you down on snow, the big ones clear of the cocoa', () => {
  for (const C of Cs) for (const K of C.kicks) {
    const r = newRider(); r.s = K.s - 40; r.q = K.q; r.v = 21; let air = 0, off = 0, end = 0; for (let i = 0; i < 400 && r.s < K.s + 100; i++) { stepRider(r, { x: (K.q - r.q) * 0.5, y: 0 }, 1 / 60, C); if (r.air && r.s > K.s - 0.5) { air += 1 / 60; if (!off) off = r.s; end = r.s; } else if (air) break; }
    const least = [0, 0.75, 1.05, 1.3, 1.45][K.size]; assert.ok(air > least, `${C.id} at ${K.s.toFixed(0)}: ${air.toFixed(2)} s in the air off a size ${K.size}`); assert.ok(end < C.L - 60);
    if (K.size === 4) assert.ok(end > K.s + 27, `${C.id}: into the cocoa, ${(end - K.s).toFixed(0)} m`);
    // nothing solid where you come down: no rail starting, no other ramp face
    for (const o of C.kicks) if (o !== K && Math.abs(o.q - K.q) < 3 && o.s > K.s) assert.ok(o.s - o.len > end - 4, `${C.id}: you land on the next jump, at ${end.toFixed(0)}`);
  }
});

test('every rail takes you, all the way along', () => {
  for (const C of Cs) for (const R of C.rails) for (const gear of ['board', 'ski']) { const r = newRider(gear); r.s = R.s0 - 26; r.q = R.q0 + 1.6; r.v = 19; let on = 0; for (let i = 0; i < 400 && r.s < R.s1 + 6; i++) { stepRider(r, { x: 0, y: 0 }, 1 / 60, C); if (r.rail === R.i) on = Math.max(on, r.railT); } assert.ok(on > (R.s1 - R.s0) * 0.9, `${C.id}, ${R.kind} at ${R.s0.toFixed(0)}: ${on.toFixed(0)} of ${(R.s1 - R.s0).toFixed(0)} m`); }
  assert.ok(getSlope('cane').rails.length >= 10);
});

test('every letter and every gate can be got, and the half-pipe throws you well over its lip', () => {
  for (const C of Cs) {
    assert.equal(C.letters.map((l) => l.c).join(''), 'SNOW'); assert.ok(C.letters.every((l, i) => !i || l.s > C.letters[i - 1].s + 60));
    for (const l of C.letters) { let got = false; for (let k = 0; k < 260 && !got; k++) { const R = rng(k + 1), r = newRider(k % 2 ? 'ski' : 'board'), pipe = slopeAt(C, l.s, {}).pipe > 0.5, w = slopeAt(C, l.s - 70, {}).w; r.s = l.s - (pipe ? 90 + R() * 60 : 70); r.q = pipe ? (R() - 0.5) * 6 : Math.max(-w, Math.min(w, l.q * R())); r.v = 18 + R() * 6; r.vq = pipe ? (R() - 0.5) * 16 : 0; const hop = R() < 0.6 ? l.s - R() * 22 : -1; let h = false; for (let i = 0; i < 700 && r.s < l.s + 5; i++) { const I = pipe ? { ...autoInput(r, C, 0.2, R), jump: Math.abs(r.q) > 9 && !r.air && R() < 0.3 } : { x: Math.max(-1, Math.min(1, (l.q - r.q) * 0.5 - r.vq * 0.06)), y: 0 }; if (!h && hop > 0 && r.s > hop) { I.jump = true; h = true; } stepRider(r, I, 1 / 60, C); r.ev.length = 0; } got = !!r.letters[l.c]; } assert.ok(got, `${C.id}: nobody can reach the ${l.c}`); }
  }
  const G = getSlope('gum'), R = rng(2), run = down(G, (r) => autoInput(r, G, 0.5, R), { gear: 'ski' }), yes = run.seen.filter((e) => e.k === 'gate' && e.yes).length; assert.ok(yes >= G.gates.length - 1, `${yes} of ${G.gates.length} gates`); assert.ok(run.seen.some((e) => e.every));
  const P = getSlope('cane'), hi = { v: 0, n: 0 }; down(P, (r, C) => { if (r.wall) { hi.v = Math.max(hi.v, r.y - slopeAt(C, r.s, {}).y - 4.98); } return autoInput(r, C, 1, R); }).seen.forEach((e) => { if (e.k === 'off' && e.wall) hi.n++; }); assert.ok(hi.v > 1.8 && hi.v < 9, `${hi.v.toFixed(1)} m over the lip`); assert.ok(hi.n >= 3, `${hi.n} airs`);
});

test('gumdrops: soaked up, they add up; not soaked up, they slow you down, and skis mind them less than a board', () => {
  const C = getSlope('gum'), m = C.moguls[1], over = (gear, I) => { const r = newRider(gear); r.s = m.s0 - 2; r.v = 21; const ev = {}; for (let i = 0; i < 900 && r.s < m.s1; i++) { stepRider(r, { x: 0, ...I }, 1 / 60, C); for (const e of r.ev) ev[e.k] = (ev[e.k] || 0) + 1; r.ev.length = 0; } return { v: r.v, ev }; };
  const a = over('ski', { y: 0.8 }), b = over('ski', { y: 0 }), c = over('board', { y: 0 }), d = over('ski', { y: 0, soak: true }); assert.ok(a.ev.soak >= 5 && !a.ev.bump); assert.ok(b.ev.bump >= 5 && !b.ev.soak); assert.ok(d.ev.soak >= 5); assert.ok(a.v > b.v + 1 && b.v > c.v); let hi = 0; for (let s = m.s0; s < m.s1; s += 0.5) hi = Math.max(hi, mogulAt(C, s, 0)); assert.ok(hi > 0.5);
});

test('tricks: a spin takes a moment, finishing one is worth something, coming down half way round isn\'t, and a mix is worth more than more of the same', () => {
  const C = getSlope('mile'), K = C.kicks.find((k) => k.size === 3), fly = (plan) => { const r = newRider(); r.s = K.s - 30; r.q = K.q; r.v = 22; const ev = []; let t = 0; for (let i = 0; i < 480; i++) { const I = { x: 0, y: 0, ...(plan(r, t) || {}) }; stepRider(r, I, 1 / 60, C); if (r.air) t += 1 / 60; ev.push(...r.ev); r.ev.length = 0; if (ev.some((e) => e.k === 'bank')) break; } return { r, ev, k: (n) => ev.filter((e) => e.k === n) }; };
  let one = false; const a = fly((r, t) => (r.air && !one && t > 0.05 ? ((one = true), { trick: 'L' }) : null)); assert.ok(a.k('bank').length === 1 && a.k('bank')[0].list.some((t) => t[0] === 'spin' && t[1] === 1)); assert.equal(a.k('tumble').length, 0);
  const late = fly((r) => (r.air && r.vy < -8.5 && !r.trick ? { trick: 'U' } : null)); assert.ok(late.k('tumble').length || late.k('bank').length); // (it's kind near the end, not all the way)
  const pop = fly((r) => (!r.air && K.s - r.s < 2.6 && K.s - r.s > 0 ? { jump: true } : null)); assert.ok(pop.ev.some((e) => e.k === 'trick' && e.t[0] === 'pop'), 'no Perfect Pop');
  assert.ok(comboWorth([['spin', 1], ['flip', 1, 'back']], 0).total > comboWorth([['spin', 1], ['spin', 1]], 0).total); assert.equal(comboWorth([['spin', 1]], 1).total, 200); assert.ok(comboWorth(Array(60).fill(['spin', 6]), 0).mult === 1); assert.equal(points(['hack', 99999]), 0); assert.ok(points(['spin', 9999]) <= 1400 && points(['rail', 1e9]) <= 540);
  // sugar: enough tricks and it goes off by itself
  const r = newRider(); r.sugar = 0.999; r.s = 60; r.v = 20; const ev = []; r.combo = null; for (let i = 0; i < 400; i++) { stepRider(r, { x: 0, y: 0 }, 1 / 60, C); ev.push(...r.ev); r.ev.length = 0; } assert.ok(ev.some((e) => e.k === 'rush'));
});

test('the ground: under every slope and never through it, no slope crosses another, and they all finish side by side by the lift', () => {
  for (const C of Cs) { for (let s = 0; s < C.L - 60; s += 4) { const c = slopeAt(C, s, {}); for (const f of [-1, -0.5, 0, 0.5, 1]) { const p = slopePoint(C, s, f * c.w, 0, c.y + across(c, f * c.w, [0, 0])[1]); assert.ok(T.bareAt(p[0], p[2]) < p[1] + 0.03, `${C.id}: the hill comes through at ${s}`); } }
    const e = slopePoint(C, C.L, 0, 0); assert.ok(Math.abs(e[0] - FOOT.x) < 1.7 && Math.abs(e[1] - T.heightAt(e[0], e[2])) < 0.12, C.id); assert.ok(Math.hypot(e[0] - LIFT.a[0], e[2] - LIFT.a[1]) < 56); assert.ok(C.x[Math.floor(C.finish / C.STEP)] < 156);
    for (let s = C.L - 45; s < C.L; s += 2) { const p = slopePoint(C, s, 0, 0); assert.ok(Math.abs(T.heightAt(p[0], p[2]) - p[1]) < 0.16, `${C.id}: a step on to the resort's snow at ${(C.L - s).toFixed(0)} to go: ${(T.heightAt(p[0], p[2]) - p[1]).toFixed(2)}`); }
    let tight = 1e9; for (let i = 6; i < C.n - 6; i++) tight = Math.min(tight, 1 / Math.max(1e-6, Math.abs(C.k[i]))); assert.ok(tight > 26, `${C.id}: a bend of ${tight.toFixed(0)} m`); assert.ok(C.fit > 0.86, C.id + ' is too full'); }
  for (let a = 0; a < 4; a++) for (let b = a + 1; b < 4; b++) { let d = 1e9; for (let i = 0; i < Cs[a].n; i += 3) if (Cs[a].x[i] > 235 && Cs[a].x[i] < 930) for (let j = 0; j < Cs[b].n; j += 3) d = Math.min(d, Math.hypot(Cs[a].x[i] - Cs[b].x[j], Cs[a].z[i] - Cs[b].z[j])); assert.ok(d > 42, `${Cs[a].id} and ${Cs[b].id}: ${d.toFixed(0)} m apart`); }
  // finding your place again from where you are (what the Room does)
  for (const C of Cs) for (let s = 10; s < C.L - 20; s += 23) for (const q of [-6, 0, 5]) { const p = slopePoint(C, s, q, 0), at = locateOn(C, p[0], p[2], s - 6); assert.ok(at && Math.abs(at.s - s) < 1.6 && Math.abs(at.q - q) < 0.5, `${C.id} ${s} ${q}: ${at && [at.s.toFixed(1), at.q.toFixed(1)]}`); }
});

test('the resort and the square at the top: room to walk, a way there from the village, and you can\'t fall off', () => {
  const free = (x, z, y) => { const q = W.pushOut(x, y + 0.8, z, 0.4); return Math.hypot(q[0] - x, q[1] - z) < 0.05; };
  for (let i = 0; i < SKI_PATH.length - 1; i++) for (let t = 0; t <= 1; t += 0.1) { const x = SKI_PATH[i][0] + (SKI_PATH[i + 1][0] - SKI_PATH[i][0]) * t, z = SKI_PATH[i][1] + (SKI_PATH[i + 1][1] - SKI_PATH[i][1]) * t; assert.ok(free(x, z, T.heightAt(x, z)), `something in the way at ${x.toFixed(0)}, ${z.toFixed(0)}`); }
  // walk it, all the way on to the lift
  const s = newMover(62, T.heightAt(62, -15), -15), to = [...SKI_PATH.slice(1), [LIFT.a[0], LIFT.a[1] + 1]]; let t = 0; for (const [x, z] of to) { while (Math.hypot(s.x - x, s.z - z) > 1.2 && t < 40) { const d = Math.hypot(x - s.x, z - s.z); moveCharacter(s, { mx: (x - s.x) / d, mz: (z - s.z) / d, sprint: true }, 1 / 60, W, { speed: 1, jump: 1 }); t += 1 / 60; } assert.ok(t < 40, `stuck at ${s.x.toFixed(1)}, ${s.z.toFixed(1)}, on the way to ${x}, ${z}`); } assert.ok(s.y > 0.4);
  for (let k = 0; k < 24; k++) { const a = k / 24 * Math.PI * 2, u = newMover(TOP.x, TOP.y, TOP.z); for (let i = 0; i < 60 * 9; i++) moveCharacter(u, { mx: Math.sin(a), mz: Math.cos(a), sprint: true, jump: i % 50 === 0 }, 1 / 60, W, { speed: 1, jump: 1 }); assert.ok(Math.hypot(u.x - TOP.x, u.z - TOP.z) < TOP.r && Math.abs(u.y - TOP.y) < 4, `off the edge at ${k}`); assert.ok(onTop(u.x, u.z)); }
  assert.ok(free(LIFT.off[0], LIFT.off[1], TOP.y)); for (const C of Cs) { const p = slopePoint(C, 0, 0, 0); assert.ok(Math.hypot(p[0] - TOP.x, p[2] - TOP.z) < TOP.r + 3); }
  assert.ok(L.npcs.some((n) => n.id === 'ziggy')); assert.ok(LODGE.x > RESORT.x0);
});

test('the Gumdrop Express: a good deal faster than the old chairlift, clear of the ground, pylons off the slopes', () => {
  const P = pylons((x, z) => T.heightAt(x, z)); for (let i = 1; i < P.length - 1; i++) assert.ok(offPiste(P[i][0], P[i][2]) > 2.5, `a pylon on a slope: ${P[i][0].toFixed(0)}`);
  for (let k = 0.03; k < 0.97; k += 0.003) { const c = cableAt(k); assert.ok(c[1] - LIFT.cab - T.heightAt(c[0], c[2]) > 1.5, `through the snow at ${k.toFixed(2)}`); }
  const len = Math.hypot(P[0][0] - P.at(-1)[0], P[0][2] - P.at(-1)[2]); assert.ok(len / LIFT.time > 30, 'slow'); let last = liftAt(0), top = 0; for (let t = 0.004; t <= 1.0001; t += 0.004) { const c = liftAt(t), v = Math.hypot(c[0] - last[0], c[1] - last[1], c[2] - last[2]) / (0.004 * LIFT.time); top = Math.max(top, v); last = c; } assert.ok(top < 60); assert.ok(Math.abs(liftAt(1)[0] - LIFT.b[0]) < 0.1);
});

test('nothing on the slopes, the lift or the square at the top hangs in the air, and no number\'s gone wrong', () => {
  const ok = (g, n) => assert.ok(g.p.every(Number.isFinite) && g.c.every(Number.isFinite), n); for (const C of Cs) for (let k = 0; k < M.chunksOf(C); k++) { ok(M.slopeChunk(C, k, T), C.id + k); const q = withQuality({ bevel: 0 }, () => M.slopeSet(C, k, T)); ok(q.g, C.id + k); ok(q.gl, C.id + k); }
  for (const [n, fn] of [['gondola', () => M.gondola()], ['pylon', () => M.pylon(16)], ['board', () => M.buildBoard('')], ['ski', () => M.buildSki('')], ['pole', () => M.buildPole()], ['sweet', () => M.sweet()], ['gate', () => M.gatePole()], ['man', () => M.littleMan()], ...[...'SNOW'].map((c) => [c, () => M.letterGeo(c)])]) for (const bevel of [0, 1]) { const l = loose(withQuality({ bevel }, fn), {}); assert.equal(l.length, 0, `${n}: ${l.length} loose`); }
  const cs = SLOPE_IDS.map((id) => { const [x, , z, w] = slopePoint(getSlope(id), 3, 0, 0); return [x - TOP.x, z - TOP.z, w, id]; }), S = M.summitSet(cs), all = new GB(); all.merge(S.g); all.merge(S.gl); const l = loose(all, { ground: () => 0 }); assert.equal(l.length, 0, l.slice(0, 4).map((q) => JSON.stringify(q)).join(' '));
  for (const id of [...Object.values(MEDAL_GIFTS), 'ride_zigzag']) { assert.equal(COSMETICS[id].slot, 'ride'); assert.ok(M.RIDE_LOOKS[id], id); } assert.equal(Object.values(COSMETICS).filter((c) => c.slot === 'ride').length, Object.keys(M.RIDE_LOOKS).length - 1);
});

// ---------------------------------------------------------------- the Room
function join(over = {}) { const out = []; const room = new Room({ mode: 'freeRoam', bots: 0, thief: false, send: (id, m) => out.push([id, m]) }); room.join('a', { name: 'Ann', char: 'jingle', ...over }); return { room, out, p: room.players.get('a'), ski: (k) => out.filter(([, m]) => m.t === 'ski' && m.k === k).map(([, m]) => m) }; }
const put = (p, x, z, y) => { p.m.x = x; p.m.z = z; p.m.y = y ?? T.heightAt(x, z); p.lastStateT = 0; };
const st = (room, id, [x, y, z]) => room.message(id, { t: 'st', s: [x, y, z, 0, 0, 0, 0, 0, 5, 0] });
// ride for real: moves 15 times a second, tricks as the game sends them
function ride(room, id, C, gear, skill, R = rng(9), each) { const p = room.players.get(id), r = newRider(gear); let acc = 0, t = 0; while (p.race && t < 120 && !(r.done && r.v < 1)) { const dt = 1 / 60; t += dt; stepRider(r, autoInput(r, C, skill, R), dt, C, room.time >= [...room.slopes.runs.values()].find((h) => h.who.has(id)).t0); for (const e of r.ev) if (e.k === 'bank') room.message(id, { t: 'ski', a: 'bank', l: e.list, r: e.rush ? 1 : 0 }); r.ev.length = 0; acc += dt; if (acc > 1 / 15) { acc = 0; const c = slopeAt(C, r.s, {}), o = across(c, r.q, [0, 0]); st(room, id, [c.x - Math.cos(c.yaw) * o[0], r.y, c.z + Math.sin(c.yaw) * o[0]]); } room.tick(dt); if (each) each(r, t); } return r; }

test('the Room: up on the lift, out through a gate, all the way down, medals and sweets, and straight back up for another go', () => {
  const { room, p, ski } = join(); room.message('a', { t: 'ski', a: 'lift' }); assert.ok(!p.race, 'from the village'); room.message('a', { t: 'ski', a: 'go', id: 'mile', g: 'board' }); assert.ok(!p.race, 'from the village');
  put(p, LIFT.a[0], LIFT.a[1] + 2); room.message('a', { t: 'ski', a: 'lift' }); assert.ok(p.race && p.race.lift); assert.equal(ski('lift').length, 1); const t0 = room.time; let n = 0;
  while (p.race && n++ < 60 * 40) { const c = liftAt(Math.min(1, (room.time - t0) / LIFT.time)); if (n % 4 === 0) st(room, 'a', [c[0], c[1] - LIFT.cab, c[2] - 2.2]); room.tick(1 / 60); } assert.ok(Math.abs(room.time - t0 - LIFT.time) < 0.3); assert.ok(onTop(p.m.x, p.m.z)); assert.equal(ski('top').length, 1);
  // a walk about up there
  st(room, 'a', [p.m.x - 0.3, TOP.y, p.m.z]); assert.ok(Math.abs(p.m.x - LIFT.off[0] + 0.3) < 0.05); st(room, 'a', [TOP.x - 60, TOP.y, TOP.z]); assert.ok(onTop(p.m.x, p.m.z), 'over the edge');
  for (const [id, gear, skill] of [['cane', 'board', 0.8], ['gum', 'ski', 0.6]]) {
    for (let i = 0; i < 60; i++) room.tick(1 / 60); room.message('a', { t: 'ski', a: 'go', id, g: gear }); assert.ok(p.race && p.race.id === id, id); const C = getSlope(id), r = ride(room, 'a', C, gear, skill, rng(4)); for (let i = 0; i < 50; i++) room.tick(1 / 60); const e = ski('end').at(-1); assert.ok(e && e.slope === id, 'no result');
    assert.ok(e.score > r.score * 0.97 && e.score < r.score * 1.03, `${id}: the Room says ${e.score}, you had ${r.score}`); assert.ok(Math.abs(e.candy - Object.keys(r.got).length) <= 8, `sweets ${e.candy} / ${Object.keys(r.got).length}`); for (const c of Object.keys(r.letters)) assert.ok(e.let.includes(c), 'the Room missed the ' + c); assert.ok(p.collected.has(skiKey(id, 'd')) && e.got.length >= 2); assert.equal(e.n, medalsOf((k) => p.collected.has(k)));
  }
  assert.ok(p.cosOwned.has('ride_peppermint'), 'three medals'); assert.ok(p.coins > 0); // done: you're down by the lift, on your own two feet
  room.message('a', { t: 'ski', a: 'leave' }); assert.ok(!p.race); assert.ok(p.m.x < 151 && p.m.y < 3 && Math.hypot(p.m.x - LIFT.a[0], p.m.z - LIFT.a[1]) < 60);
});

test('the Room: what it won\'t have', () => {
  const { room, p, ski } = join(), C = getSlope('mile'); put(p, 120, -52); room.message('a', { t: 'ski', a: 'go', id: 'everest', g: 'board' }); room.message('a', { t: 'ski', a: 'go', id: 'mile', g: 'jetpack' }); assert.ok(!p.race); room.message('a', { t: 'ski', a: 'go', id: 'mile', g: 'board' }); assert.ok(p.race);
  st(room, 'a', slopePoint(C, 60, 0, 0)); assert.ok(p.race.s < 8, 'before the off'); for (let i = 0; i < 60 * 4.5; i++) room.tick(1 / 60); st(room, 'a', slopePoint(C, 420, 0, 0)); st(room, 'a', slopePoint(C, C.L - 5, 0, 0)); assert.ok(p.race.s < 180, 'four hundred metres in a moment: ' + p.race.s); const s0 = p.race.s; for (let i = 0; i < 30; i++) room.tick(1 / 60); st(room, 'a', slopePoint(C, s0 + 8, 0, 60)); assert.ok(p.race.s < s0 + 1, 'sixty metres up');
  const bank = (l, r = 0) => { const n = p.race.score; room.message('a', { t: 'ski', a: 'bank', l, r }); return p.race.score - n; };
  assert.equal(bank([['spin', 6], ['flip', 4]]), 0, 'without leaving the ground'); assert.equal(bank([['rail', 60, 'cane']]), 0, 'no rail'); assert.equal(bank([['gate', 12, 1]]), 0); assert.equal(bank([['bump', 40]]), 0); assert.equal(bank([['gold', 9]]), 0); assert.equal(bank('lots'), 0); assert.equal(bank(Array(90).fill(['pop'])), 0); assert.ok(bank([['pop']]) === 40); assert.ok(bank([['pop']], 1) === 40, 'a sugar rush out of nowhere');
  room.message('a', { t: 'throw', w: 'snowball', o: [0, 0, 0], v: [0, 0, 1], c: 0 }); assert.equal(room.balls.length, 0); room.message('a', { t: 'ski', a: 'lift' }); assert.ok(!p.race.lift); for (let i = 0; i < 60 * 210 && p.race; i++) room.tick(1 / 60); assert.ok(!p.race, 'out there for ever'); assert.ok(p.m.y < 5 && p.m.x < 151); assert.equal(ski('end').length, 0);
  const f = join(); put(f.p, 120, -52); f.p.frozen = true; f.room.message('a', { t: 'ski', a: 'go', id: 'mile', g: 'ski' }); assert.ok(!f.p.race); const b = new Room({ mode: 'teamBattle', bots: 0, send() {} }); b.join('a', { name: 'Ann', char: 'jingle' }); put(b.players.get('a'), 120, -52); b.message('a', { t: 'ski', a: 'go', id: 'mile', g: 'ski' }); assert.ok(!b.players.get('a').race);
  // nobody can say they're on a slope when they aren't
  const c = join(); st(c.room, 'a', [c.p.m.x, c.p.m.y, c.p.m.z]); c.room.message('a', { t: 'st', s: [c.p.m.x, c.p.m.y, c.p.m.z, 0, 0, 0, 0, 0, 0, 65536 | 131072] }); assert.equal(c.p.flags & (65536 | 131072), 0);
});

test('Go to: the slopes puts you by the lift, on your feet, out in the open, and home again; and a friend can come to you on the summit', () => {
  const { room, p, out } = join(); room.time = 30; room.message('a', { t: 'goto', to: 'slopes' }); const tp = out.map((o) => o[1]).filter((m) => m.t === 'tp').pop();
  assert.ok(tp && Math.hypot(p.m.x - FOOT.x, p.m.z - FOOT.z) < 22 && Math.abs(p.m.y - room.T.heightAt(p.m.x, p.m.z)) < 0.3, JSON.stringify(tp)); assert.equal(room.world.query(p.m.x, p.m.z, 1).filter((c) => c.y1 > p.m.y + 0.5 && c.y0 < p.m.y + 2 && Math.hypot(c.x - p.m.x, c.z - p.m.z) < 1).length, 0);
  assert.ok(Math.hypot(p.m.x - LIFT.a[0], p.m.z - LIFT.a[1]) < 24 && Math.cos(p.yaw - Math.atan2(LIFT.a[0] - p.m.x, LIFT.a[1] - p.m.z)) > 0.9, 'looking at the lift');
  room.join('b', { name: 'Ben', char: 'frosty' }); const q = room.players.get('b'); p.m = newMover(1004, room.T.heightAt(1004, -44), -44); p.yaw = 0; room.message('b', { t: 'goto', to: 'a' }); assert.ok(Math.hypot(q.m.x - p.m.x, q.m.z - p.m.z) < 3 && q.m.y > 200, JSON.stringify(q.m));
  room.time += 60; room.message('a', { t: 'goto', to: 'village' }); assert.ok(Math.hypot(p.m.x, p.m.z - 12) < 2 && p.m.y < 3, 'by the Great Tree'); room.time += 60; room.message('a', { t: 'goto', to: 'home' }); assert.ok(p.m.y < 30 && Math.abs(p.m.x) < 150);
});
test('two friends pick the same slope within a few seconds: one race, side by side, and each sees the other finish', () => {
  const { room, out, p } = join(); room.join('b', { name: 'Ben', char: 'frosty' }); const b = room.players.get('b'); put(p, 120, -52); put(b, 121, -54); room.message('a', { t: 'ski', a: 'go', id: 'mile', g: 'board' }); for (let i = 0; i < 90; i++) room.tick(1 / 60); room.message('b', { t: 'ski', a: 'go', id: 'mile', g: 'ski' }); assert.equal(p.race.h, b.race.h); assert.ok(Math.abs(p.race.q - b.race.q) > 1.5); const g = out.filter(([id, m]) => id === 'a' && m.t === 'ski' && m.k === 'grid').at(-1)[1]; assert.equal(g.who.length, 2);
  const C = getSlope('mile'); ride(room, 'a', C, 'board', 0.2); for (let i = 0; i < 60; i++) room.tick(1 / 60); assert.ok(out.some(([id, m]) => id === 'b' && m.t === 'ski' && m.k === 'end' && m.id === 'a')); p.connected = false; b.connected = false; for (let i = 0; i < 5; i++) room.tick(1 / 60); assert.ok(!p.race && !b.race && room.slopes.runs.size === 0); assert.ok(b.m.x < 151);
});

test('Ziggy\'s quest, from the first run to the board with a zig on it; and medals only ever count once', () => {
  const { room, out, p } = join(), z = L.npcs.find((n) => n.id === 'ziggy'); p.quests.welcome = { step: 3, n: 0, done: true, got: [] }; put(p, z.x + 1, z.z + 1); room.message('a', { t: 'talk', npc: 'ziggy' }); assert.equal(out.at(-1)[1].offer, 'downhill'); room.message('a', { t: 'accept', q: 'downhill' }); assert.equal(p.quests.downhill.step, 0);
  const done = (id) => { p.race = null; room.slopes.runs.clear(); room.time += 2; put(p, 120, -52); room.message('a', { t: 'ski', a: 'go', id, g: 'board' }); const h = [...room.slopes.runs.values()][0], C = getSlope(id); p.race.s = C.finish + 1; h.t0 = room.time - 50; p.race.score = 9000; for (let i = 0; i < 40; i++) room.tick(1 / 60); };
  done('mile'); assert.equal(p.quests.downhill.step, 1); const n = medalsOf((k) => p.collected.has(k)); done('mile'); assert.equal(medalsOf((k) => p.collected.has(k)), n); done('cane'); done('gum'); assert.equal(p.quests.downhill.step, 1); done('icicle'); assert.equal(p.quests.downhill.step, 3, 'four slopes and more than eight medals'); room.message('a', { t: 'ski', a: 'leave' }); put(p, z.x + 1, z.z + 1); room.message('a', { t: 'talk', npc: 'ziggy' }); assert.ok(p.quests.downhill.done && p.cosOwned.has('ride_zigzag') && p.collected.has('slope_star'));
  assert.equal(medalFor('mile', 'time', 50), 3); assert.equal(medalFor('mile', 'time', 500), 0); assert.equal(medalFor('mile', 'score', 1500), 1); void railQ; void bumpAt; void PIPE_LIP; void SKI; void SLOPES;
});
