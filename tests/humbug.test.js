// The high country (v0.43): Mount Humbug climbed for real, the Blue Halls walked through, every hole you can fall into
// climbed out of, the snow banks gone over, the Room's side of it all, and what the wing does.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { climber } from '../tools/climber.mjs';
import { Room } from '../shared/sim/Room.js';
import { rng } from '../shared/math.js';
import { getLayout } from '../shared/world/layout.js';
import { getTerrain, terrainRaw } from '../shared/world/terrain.js';
import { newMover, moveCharacter, GLIDE, PhysicsWorld, stepBall } from '../shared/world/physics.js';
import { CLIMB, CAMPS, climbSpot, onHumbug, BLOW, SUMMIT, slabY, HUMBUG, CANDLES, SECTIONS, roadY, SWEET_IDS, SWEET_MILESTONES, PEAK_IDS, GLIDER } from '../shared/world/humbug.js';
import { INSIDE, CAVE_UP, MOUTHS, HALLS, getCave, hallAt, inCave } from '../shared/world/caverns.js';
import { stripe } from '../client/js/assets/procedural/humbug.js';
import { MOUND } from '../shared/world/mounds.js';
import { COSMETICS, LOOT } from '../shared/content/items.js';
import { WORLD_HALF, NORTH } from '../shared/constants.js';
import { CHARACTERS, PLAYABLE } from '../shared/content/characters.js';

const L = getLayout(), T = getTerrain();
const OLD_SUM = 1053701528; // (every height south of the pass, as it was in v0.42)
const road = (a) => { const [x, z] = onHumbug(a); return { x, z, r: 1.4, n: 'the road at ' + a }; };
const holds = (C, a0, a1) => CLIMB.filter((c) => c.a > a0 && c.a < a1).map((c) => { const [x, z] = climbSpot(c); return { x, z, y: c.y, n: c.t + ' at ' + c.a, r: 0.8, ...(c.t === 'slab' ? { bob: () => slabY(c, C.t) } : {}) }; });
const all = (C, list) => { for (const q of list) if (!C.go({ r: 0.9, ...q }, 18)) assert.fail(`stuck on the way to ${q.n || [q.x, q.z].map((v) => v.toFixed(1))}: at ${[C.s.x, C.s.y, C.s.z].map((v) => v.toFixed(1))}`); };
const step = (C, k) => { const q = INSIDE[k], y = q.y + CAVE_UP; return { x: q.x, z: q.z, y, n: q.t + ' ' + k, ...(q.bob ? { bob: () => y + Math.sin((C.t / q.bob[1] + q.bob[2]) * Math.PI * 2) * q.bob[0] } : {}) }; };
const inside = (list) => list.map(([x, z, r = 1]) => ({ x, z, r, y: getCave().floorAt(x, z) }));
const weakest = Math.min(...PLAYABLE.map((c) => CHARACTERS[c].stats.jump));

test('the old world is where it was: every height south of the pass, and the new ground joins it', () => {
  let sum = 0; for (let x = -149; x <= 149; x += 3.7) for (let z = -149; z <= 149; z += 3.7) if (!(x > 89 && z > -127 && z < 0) && !(x > 48 && z > -8 && z < 100)) sum = (sum * 31 + Math.round(T.bareAt(x, z) * 1000)) | 0; // (that corner's the ski resort now: v0.44; the other's the bigger lake and the falls: v0.49)
  assert.equal(sum, OLD_SUM, 'the ground in the village has moved');
  for (let x = -150; x <= 150; x += 2.5) assert.ok(Math.abs(terrainRaw(x, -150) - terrainRaw(x, -150.01)) < 0.05, 'a step at the old edge, x ' + x);
  assert.equal(T.nz, (WORLD_HALF - NORTH) / 2.5 + 1); assert.ok(T.heightAt(HUMBUG.x, HUMBUG.z) > 117.5);
});

test('Mount Humbug can be climbed to the top from Base Camp by whoever jumps least, and by whoever jumps most', () => {
  for (const jump of [weakest, 1, 1.28]) {
    const C = climber({ jump, speed: Math.min(1, jump) }); C.at(-13, T.heightAt(-13, -196), -196);
    all(C, [road(-28), road(-14), road(0), road(14), road(24), ...holds(C, 28, 31), road(38), road(52), road(65), ...holds(C, 71, 89), road(96), road(109), road(122), ...holds(C, 126, 161), road(168), road(178)]);
    const [x, z] = onHumbug(BLOW.a), [tx, tz] = onHumbug(BLOW.to); C.go({ x, z, r: 0.5, y: 57.8 }, 2); let n = 0;
    while (C.s.y < 66 && n++ < 900) { const d = Math.hypot(x - C.s.x, z - C.s.z), up = !C.s.grounded && C.s.y > 60; C.step(up || d < 0.2 ? {} : { mx: (x - C.s.x) / d * 0.4, mz: (z - C.s.z) / d * 0.4 }); } for (let i = 0; i < 90; i++) C.step({});
    assert.ok(Math.abs(C.s.y - 67.4) < 0.5 && Math.hypot(tx - C.s.x, tz - C.s.z) < 2.5, 'the Blowhole lands you on the next shelf');
    all(C, [road(212), road(228), road(242), ...holds(C, 246, 282), road(288), road(299), ...holds(C, 303, 314), road(323), road(332), road(346), road(360), road(380), road(394), ...holds(C, 401, 433), road(444), road(455), road(468), road(484), road(495), ...holds(C, 501, 530), road(541), road(550), road(570), road(583), ...holds(C, 590, 622), road(632), road(645), road(668), ...holds(C, 680, 800), { x: SUMMIT.x, z: SUMMIT.z, r: 2, n: 'the top' }]);
    assert.ok(C.s.y > HUMBUG.top - 0.5 && C.t < 240, `up in ${C.t.toFixed(0)} s`);
  }
});

test('but you can\'t just run up it: the cliffs push back, whatever you try', () => {
  for (const a of [10, 55, 110, 175, 235, 300, 340]) {
    const C = climber({ jump: 1.28 }), [x, z] = onHumbug(a, -1), y0 = T.heightAt(x, z); C.at(x, y0, z); let top = y0;
    for (let i = 0; i < 1500; i++) { const dx = HUMBUG.x - C.s.x, dz = HUMBUG.z - C.s.z, d = Math.hypot(dx, dz), w = Math.sin(i / 70) * 0.7; C.step({ mx: dx / d + dz / d * w, mz: dz / d - dx / d * w, sprint: true, jump: i % 23 === 0 }); const at = Math.atan2(C.s.x - HUMBUG.x, C.s.z - HUMBUG.z) * 180 / Math.PI, off = Math.abs(((at - a + 540) % 360) - 180); if (off > 13) break; if (C.s.grounded) top = Math.max(top, C.s.y); }
    assert.ok(top < y0 + 7.5, `from ${a} degrees somebody scrambled up ${(top - y0).toFixed(1)} m of bare cliff`);
  }
});

test('the road is level enough to run on and wide enough to stand about on, all the way round', () => {
  for (const s of SECTIONS) if (!s.k) for (let e = 3.6 / (Math.hypot(onHumbug(s.a0)[0] - HUMBUG.x, onHumbug(s.a0)[1] - HUMBUG.z) * Math.PI / 180), a = s.a0 + e; a < s.a1 - e; a += 3) { const [x, z] = onHumbug(a), y = T.heightAt(x, z); assert.ok(Math.abs(y - roadY(a)) < 1.1, `at ${a}: ${y.toFixed(1)} not ${roadY(a).toFixed(1)}`); let wide = 0; for (let dr = -4; dr <= 4; dr += 0.5) { const [u, v] = onHumbug(a, dr); if (Math.abs(T.heightAt(u, v) - y) < 0.9) wide += 0.5; } assert.ok(wide >= 3.5, `at ${a}: only ${wide} m wide`); }
});

test('through the mountain: in at the ice canyon, out at Camp Two, and into every side hall', () => {
  for (const jump of [weakest, 1]) {
    const low = MOUTHS.low, C = climber({ jump }), go = (start, list) => { C.at(...start); all(C, list(C)); };
    go([-50, T.heightAt(-50, -172), -172], () => [[-57, -192], [-70, -208], [-64, -226], [-68, -238]].map(([x, z]) => ({ x, z, r: 1.6, y: T.heightAt(x, z) }))); assert.ok(Math.hypot(C.s.x - low.at[0], C.s.z - low.at[1]) < 5.5, 'the canyon ends at the door');
    go([low.in[0], low.in[1] + CAVE_UP, low.in[2]], (C) => [...inside([[-66, -257], [-61, -266], [-56, -270, 1.5], [-50, -276, 2], [-38, -280, 1.5], [-30, -285], [-24, -289, 1.5], [-16, -286, 1.5], [-9, -274], [-3, -265]]), ...[14, 15, 16, 17, 18, 19, 20].map((k) => step(C, k)), ...inside([[MOUTHS.high.in[0], MOUTHS.high.in[2]]])]);
    go([-50, 1334, -270], (C) => [0, 1, 2, 3, 4].map((k) => step(C, k)).concat(inside([[-53.5, -291.5]]), step(C, 5), step(C, 6))); // the chest on the columns
    go([-55, 1344, -291.5], () => inside([[-59, -297], [-62, -303], [-63, -309, 1.5], [-57, -311], [-42, -311], [-28, -303], [-20, -294, 1.5]]));
    go([-50, 1334, -277], () => inside([[-61, -280.5], [-66, -281.8], [-70, -283.3], [-73.6, -284.7]])); go([-73.6, 1338, -284.7], () => inside([[-70, -283.3], [-66, -281.8], [-61, -280.5], [-52, -277, 2]])); // the west passage, there and back
    go([-74, 1338, -285], (C) => [{ x: -80, z: -287, y: 1327.5, r: 1.5 }, ...[7, 8, 9, 10].map((k) => step(C, k)), { x: -73.5, z: -284.6, y: 1338, r: 1.3 }]); // down the hole, and out again
    go([-20, 1344, -292], (C) => [11, 12, 13].map((k) => step(C, k)));
    go([58, T.heightAt(58, -200), -200], () => CANDLES.map((c) => ({ x: c.x, z: c.z, y: HUMBUG.floor + c.h }))); // and the Candlesticks outside
  }
});

test('nowhere to be stuck: from the bottom of every crack and notch you can walk or jump out', () => {
  const ways = { crack: [[-91, -266], [[-100, -262], [-101, -250], [-100, -230], [-98, -205], [-90, -180]]], glacier: [[-80, -180], [[-78, -200], [-82, -225], [-78, -258], [-80.5, -275], [-72, -290]]], canyon: [[-68, -238], [[-64, -226], [-70, -208], [-57, -192], [-50, -172]]] };
  for (const [k, [[x, z], list]] of Object.entries(ways)) { const C = climber({ jump: weakest }); C.at(x, T.heightAt(x, z), z); all(C, list.map(([u, v]) => ({ x: u, z: v, r: 2.2, y: T.heightAt(u, v), n: k }))); }
  // fall off the mountain anywhere: you slide or walk, but you always end up standing on something
  const R = rng(9); for (let i = 0; i < 60; i++) { const a = R() * 700 - 20, [x, z] = onHumbug(a, R.range(2, 7)), C = climber({}); C.at(x, T.heightAt(x, z) + 1, z); for (let k = 0; k < 900 && !(k > 60 && C.s.grounded); k++) C.step({}); assert.ok(C.s.grounded, `still sliding from ${a.toFixed(0)}`); }
});

test('the halls: six of them, all open to each other, with a roof over your head and treasure that rests on something', () => {
  const K = getCave(); assert.equal(HALLS.length, 6);
  for (const h of HALLS) { assert.ok(K.open(h.x, h.z)); assert.ok(K.roofAt(h.x, h.z) - K.floorAt(h.x, h.z) > 5, h.id); assert.equal(hallAt(h.x, h.z), h); }
  const W = new PhysicsWorld(L, T);
  for (const c of L.chests.filter((q) => q.y > 900)) { const g = W.groundAt(c.x, c.z, c.y + 0.3).y; assert.ok(Math.abs(g - c.y) < 0.35, `${c.id} is ${(c.y - g).toFixed(2)} m off the ground`); assert.ok(LOOT['chest_' + c.tier]); }
  // a snowball in there hits the floor, the walls and the roof, and never leaves
  const R = rng(4); for (let i = 0; i < 80; i++) { const h = HALLS[i % 6], b = { x: h.x, y: K.floorAt(h.x, h.z) + 2, z: h.z, vx: R.range(-20, 20), vy: R.range(-4, 22), vz: R.range(-20, 20), r: 0.2, g: 12, bounce: 0 }; let hit = null; for (let k = 0; k < 400 && !hit; k++) hit = stepBall(b, 1 / 30, W); assert.ok(hit && (hit.kind === 'ground' || hit.kind === 'col'), 'ball ' + i); assert.ok(inCave(hit.y)); }
});

test('snow banks are ground: over them at a run, on a sled and with a snowball, and what you see is what you stand on', () => {
  const banks = L.props.filter((p) => MOUND[p.type]); assert.ok(banks.length > 100, 'banks: ' + banks.length); let high = 0;
  const W = new PhysicsWorld(L, T);
  for (const p of banks) { const m = MOUND[p.type](p), c = Math.cos(p.rot || 0), s = Math.sin(p.rot || 0); let bx = 0, bz = 0, bh = 0; for (let i = -8; i <= 8; i++) for (let j = -8; j <= 8; j++) { const x = i / 8 * m.hw, z = j / 8 * m.hd, h = m.hf(x, z); if (h > bh) { bh = h; bx = x; bz = z; } } bz -= 0.02; const x = p.x + bx * c + bz * s, z = p.z - bx * s + bz * c; assert.ok(T.heightAt(x, z) - T.bareAt(x, z) >= bh - 0.05, p.type); if (bh > 0.4) high++; }
  assert.ok(high > 90, 'most of them are high enough to notice: ' + high);
  const p = banks.find((q) => q.type === 'bank' && q.s > 1 && T.moundAt(q.x, q.z) > 0.55 && Math.hypot(q.x, q.z) > 30), c = Math.cos(p.rot), s = Math.sin(p.rot);
  for (const sled of [false, true]) { const m = newMover(p.x - s * 5, T.heightAt(p.x - s * 5, p.z - c * 5), p.z - c * 5); m.sled = sled; let top = -9; for (let i = 0; i < 150; i++) { moveCharacter(m, { mx: s, mz: c, sprint: true }, 1 / 60, W, {}); const d = Math.hypot(m.x - p.x, m.z - p.z); if (d < 1.2) top = Math.max(top, m.y - T.bareAt(m.x, m.z)); if ((m.x - p.x) * s + (m.z - p.z) * c > 4) break; } assert.ok(top > 0.4, `${sled ? 'a sled' : 'a runner'} went over it, not through it (${top.toFixed(2)} m up)`); assert.ok((m.x - p.x) * s + (m.z - p.z) * c > 3, 'and got to the other side'); }
  const b = { x: p.x - s * 2.4, y: T.bareAt(p.x, p.z) + 0.3, z: p.z - c * 2.4, vx: s * 20, vy: 0, vz: c * 20, r: 0.2, g: 0, bounce: 0 }; b.y = Math.max(b.y, T.heightAt(b.x, b.z) + 0.3); const hit = stepBall(b, 1, W); assert.ok(hit && Math.hypot(hit.x - p.x, hit.z - p.z) < 3, 'a low snowball lands in it');
});

// ---------------------------------------------------------------- the Room's side
const mk = () => { const inbox = [], room = new Room({ mode: 'freeRoam', bots: 0, rand: rng(3), thief: false, send: (to, m) => inbox.push({ to, ...JSON.parse(JSON.stringify(m)) }) }), p = room.join('a', { name: 'A', char: 'jingle' }); return { room, p, inbox, put: (x, y, z) => { p.m = newMover(x, y, z); p.lastStateT = room.time; }, run: (s) => { for (let t = 0; t < s; t += 0.05) room.tick(0.05); } }; };

test('camps, the rope and the bell: earned once, checked by the Room, and the wing is yours at the top', () => {
  const { room, p, inbox, put, run } = mk(), got = () => PEAK_IDS.filter((k) => p.collected.has('hb_' + k)), rope = () => { inbox.length = 0; room.message('a', { t: 'peak', a: 'rope' }); return inbox.some((m) => m.t === 'tp'); };
  room.message('a', { t: 'peak', a: 'bell' }); assert.deepEqual(got(), []); assert.ok(!rope());
  for (const c of CAMPS) { put(c.x, T.heightAt(c.x, c.z), c.z); run(0.7); } assert.deepEqual(got(), ['base', 'c1', 'c2', 'c3']); const xp = p.xp; run(2); assert.equal(p.xp, xp, 'only once');
  assert.ok(!rope(), 'not when you\'re up there already'); put(-10, T.heightAt(-10, -190), -190); assert.ok(rope()); assert.ok(Math.hypot(p.m.x - CAMPS[3].x, p.m.z - CAMPS[3].z) < 1 && Math.abs(p.m.y - 88.8) < 1.2, 'back to the highest one');
  put(0, T.heightAt(0, 20), 20); assert.ok(!rope(), 'not from the village'); room.message('a', { t: 'peak', a: 'bell' }); assert.ok(!p.collected.has('hb_top'));
  put(SUMMIT.bell[0] + 1.5, HUMBUG.top + 0.2, SUMMIT.bell[1]); inbox.length = 0; room.message('a', { t: 'peak', a: 'bell' }); assert.ok(p.collected.has('hb_top') && p.collected.has(GLIDER)); assert.ok(inbox.some((m) => m.t === 'peak' && m.k === 'bell' && m.first) && inbox.some((m) => m.t === 'peak' && m.k === 'wing') && inbox.some((m) => m.t === 'reward' && m.cosmetic === 'title_top'));
  inbox.length = 0; room.message('a', { t: 'peak', a: 'bell' }); assert.ok(!inbox.length, 'let it finish ringing'); run(3); room.message('a', { t: 'peak', a: 'bell' }); assert.ok(inbox.some((m) => m.k === 'bell' && !m.first) && !inbox.some((m) => m.k === 'wing'));
});

test('the doors of the Blue Halls: only from right outside, and nobody walks through the ice', () => {
  const { room, p, inbox, put } = mk(), go = (a, m) => room.message('a', { t: 'peak', a, m }), st = (x, y, z) => { room.time += 0.3; inbox.length = 0; room.message('a', { t: 'st', s: [x, y, z, 0, 0, 0, 0, 0, 0, 4] }); return !inbox.some((m) => m.t === 'cor'); };
  go('in', 'low'); assert.ok(p.m.y < 900); put(-68, T.heightAt(-68, -239), -239); go('in', 'nowhere'); assert.ok(p.m.y < 900); go('in', 'low'); assert.ok(inCave(p.m.y));
  assert.ok(st(-68, 1337.7, -251)); assert.ok(!st(-68, 1300, -251), 'not under the floor'); assert.ok(!st(-68, 1360, -251), 'not over the roof'); assert.ok(!st(-68, 40, -251), 'not straight out into the world'); go('out', 'high'); assert.ok(inCave(p.m.y), 'that door\'s right across the mountain'); go('out', 'low'); assert.ok(p.m.y < 45 && p.m.z > -238);
  { const [x, z] = onHumbug(238, -1); put(x, T.heightAt(x, z), z); } go('in', 'high'); assert.ok(inCave(p.m.y) && p.m.y > 1366); go('out', 'high'); assert.ok(p.m.y > 66 && p.m.y < 69);
  inbox.length = 0; room.message('a', { t: 'build', k: 'steps', x: p.m.x, y: p.m.y, z: p.m.z, r: 0, a: 4, b: 0 }); assert.ok(inbox.some((m) => m.t === 'nobuild'), 'no building on the mountain');
});

test('the giant humbugs: twelve, each somewhere you can get to, with something at four, eight and twelve', () => {
  const { room, p, inbox, put } = mk(); assert.deepEqual(L.sweets.map((s) => s.id).sort(), [...SWEET_IDS].sort());
  for (const s of L.sweets) { put(s.x + 20, s.y, s.z); room.message('a', { t: 'collect', id: s.id }); assert.ok(!p.collected.has(s.id)); put(s.x, s.y - 1, s.z); room.message('a', { t: 'collect', id: s.id }); room.message('a', { t: 'collect', id: s.id }); assert.ok(p.collected.has(s.id), s.id); }
  for (const M of Object.values(SWEET_MILESTONES)) { assert.ok(COSMETICS[M.cosmetic], M.cosmetic); assert.equal(inbox.filter((m) => m.t === 'reward' && m.cosmetic === M.cosmetic).length, 1); }
});

test('Bjorn\'s quest: over the pass, Camp Two, the bell, and back to tell him', () => {
  const { room, p, put, run } = mk(); p.quests.footprints = { step: 3, n: 0, done: true, got: [] }; const bj = L.npcs.find((n) => n.id === 'bjorn'); put(bj.x + 1.5, bj.y, bj.z); room.message('a', { t: 'accept', q: 'humbug' }); const Q = () => p.quests.humbug; assert.ok(Q() && Q().step === 0);
  for (const [i, k] of [[0, 1], [2, 2]]) { const c = CAMPS[i]; put(c.x, T.heightAt(c.x, c.z), c.z); run(0.7); assert.equal(Q().step, k); }
  put(SUMMIT.bell[0] + 1, HUMBUG.top + 0.2, SUMMIT.bell[1]); room.message('a', { t: 'peak', a: 'bell' }); assert.equal(Q().step, 3); put(bj.x + 1.5, bj.y, bj.z); room.message('a', { t: 'talk', npc: 'bjorn' }); assert.ok(Q().done);
});

test('the wing: jump, flip, open, and you\'re off; no wing, no flying; and it folds when you land', () => {
  const W = new PhysicsWorld(L, T), fly = (glider) => { const m = newMover(HUMBUG.x, 118.3, HUMBUG.z - 3); let t = 0, open = 0; for (let i = 0; i < 60 * 90; i++) { const jump = i === 30 || i === 48 || i === 66; moveCharacter(m, { mx: 0, mz: 1, sprint: true, jump }, 1 / 60, W, { glider }); if (m.glide) { open++; t += 1 / 60; } if (i > 80 && m.grounded) break; } return { m, open, t }; };
  const a = fly(false), b = fly(true); assert.equal(a.open, 0); assert.ok(b.open > 1200, 'open for ' + b.t.toFixed(0) + ' s'); assert.ok(b.m.z > 0 && b.m.grounded && !b.m.glide, `flew home: z ${b.m.z.toFixed(0)}`); assert.ok(Math.hypot(b.m.vx, b.m.vz) < 13); assert.ok(GLIDE.speed < 20, 'well inside what the Room allows');
  // warm air carries you back up
  const Lf = L.lifts[0], m = newMover(Lf.x, Lf.y0 + 12, Lf.z); m.grounded = false; m.jumps = 2; m.airT = 1; let top = 0; for (let i = 0; i < 700; i++) { const dx = Lf.x - m.x, dz = Lf.z - m.z, d = Math.hypot(dx, dz) || 1; moveCharacter(m, { mx: dx / d * Math.min(1, d / 3), mz: dz / d * Math.min(1, d / 3), jump: i === 0 }, 1 / 60, W, { glider: true }); top = Math.max(top, m.y); } assert.ok(top > Lf.y0 + 45, 'up to ' + top.toFixed(0));
});

test('the stripes on the rocks are the stripes in the shader', async () => {
  const src = (await import('node:fs')).readFileSync(new URL('../client/js/engine/renderer.js', import.meta.url), 'utf8');
  assert.ok(/0\.9 \* sin\(vW\.x \* 0\.09 \+ 1\.0\) \+ 0\.7 \* sin\(vW\.z \* 0\.11\)/.test(src) && src.includes('/ 6.4), a = smoothstep(0.03, 0.07, t) * (1.0 - smoothstep(0.40, 0.44, t))')); assert.equal(stripe(3, 50, -200).length, 3);
});
