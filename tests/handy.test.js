// Things to open, tap and read (v0.36): every chest opens from wherever you'd stand, says when it'll fill up again and
// can be told apart shut from open; every step of every quest has a hint; every launcher has a short word about it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Room } from '../shared/sim/Room.js';
import { newMover, moveCharacter } from '../shared/world/physics.js';
import { CHEST } from '../shared/constants.js';
import { LAUNCHERS, LAUNCHER_TIPS } from '../shared/content/items.js';
import { QUESTS } from '../shared/content/quests.js';
import { DELVES } from '../shared/world/delves.js';
import { buildChest } from '../client/js/assets/procedural/items.js';
import { DELVE_HINTS, STEP_HINTS, WAITS, stepHints, delveHints, say } from '../client/js/game/Hints.js';
import { getLayout } from '../shared/world/layout.js';
import { rng } from '../shared/math.js';

const mk = () => { const inbox = [], room = new Room({ mode: 'freeRoam', bots: 0, rand: rng(3), thief: false, send: (to, m) => inbox.push(JSON.parse(JSON.stringify(m))) }), p = room.join('a', { name: 'A', char: 'jingle' }); return { room, p, inbox }; };

test('every chest opens from all round it, says how long it will be empty, and then fills up again', () => {
  const { room, p, inbox } = mk(); assert.ok(room.L.chests.length >= 20);
  for (const c of room.L.chests) {
    let n = 0; for (let k = 0; k < 8; k++) { const d = c.tier === 'stash' ? 1.2 : 2.4, x = c.x + Math.sin(k * 0.785) * d, z = c.z + Math.cos(k * 0.785) * d, y = c.climb ? c.y : room.world.groundAt(x, z, c.y + 1.2).y; if (Math.abs(y - c.y) > (c.tier === 'stash' ? c.low || 1.3 : 2.6)) continue; p.m = newMover(x, y, z); room.chests.get(c.id).open = false; inbox.length = 0; room.message('a', { t: 'open', id: c.id }); assert.ok(room.chests.get(c.id).open, `${c.id} from ${k}`); const m = inbox.find((q) => q.t === 'chest'); assert.ok(m.open && m.left === CHEST.refill); n++; } assert.ok(n >= 3, c.id + ' stood at from ' + n);
    p.m = newMover(c.x + 5, c.y, c.z); room.chests.get(c.id).open = false; room.message('a', { t: 'open', id: c.id }); assert.ok(!room.chests.get(c.id).open, c.id + ' not from 5 m away');
  }
  const c = room.L.chests[0]; p.m = newMover(c.x + 1, c.y, c.z); room.message('a', { t: 'open', id: c.id }); assert.ok(room.welcome(p).refill[c.id] > CHEST.refill - 2); room.time += CHEST.refill + 1; room.tick(0.05); assert.ok(!room.chests.get(c.id).open); assert.deepEqual(room.welcome(p).refill[c.id], undefined);
});

// (climb: on top of something in the high country. tests/humbug.test.js climbs up to those)
test('you can walk right up to every chest that is meant to be found on foot', () => {
  const { room } = mk(); for (const c of room.L.chests.filter((q) => q.tier !== 'stash' && !q.climb)) { let best = 99; for (let k = 0; k < 8; k++) { const x = c.x + Math.sin(k * 0.785) * 2.8, z = c.z + Math.cos(k * 0.785) * 2.8, g = room.world.groundAt(x, z, c.y + 1.2).y; if (Math.abs(g - c.y) > 2.6) continue; const m = newMover(x, g + 0.02, z); for (let i = 0; i < 70; i++) { const dx = c.x - m.x, dz = c.z - m.z, l = Math.hypot(dx, dz) || 1; moveCharacter(m, { mx: dx / l, mz: dz / l, jump: false }, 1 / 60, room.world, { speed: 1 }); if (Math.abs(m.y - c.y) < 1.8) best = Math.min(best, Math.hypot(m.x - c.x, m.z - c.z)); } } assert.ok(best < CHEST.auto - 0.2, `${c.id}: ${best.toFixed(2)} m`); }
});

test('a shut chest looks shut: the lid sits on the box, and the treasure fits under it', () => {
  const box = (g) => { const b = [[9, -9], [9, -9], [9, -9]]; for (let i = 0; i < g.p.length; i++) { const q = b[i % 3]; q[0] = Math.min(q[0], g.p[i]); q[1] = Math.max(q[1], g.p[i]); } return b; };
  for (const t of ['wood', 'gold', 'crystal', 'stash']) { const C = buildChest(t), B = box(C.base), L = box(C.lid), F = box(C.fill), [, py, pz] = C.lidPivot; for (const k of [0, 2]) { const o = k === 2 ? pz : 0; assert.ok(Math.abs(L[k][0] + o - B[k][0]) < 0.12 && Math.abs(L[k][1] + o - B[k][1]) < 0.12, `${t}: the lid covers the box (${k})`); } assert.ok(F[1][1] < py + L[1][1] && F[0][1] < B[0][1] && F[2][1] < B[2][1], t + ': treasure inside'); assert.ok(F[1][1] > B[1][1] - 0.06, t + ': and you can see it'); }
});

test('every launcher has a few words about it, short enough for its label', () => {
  for (const [k, W] of Object.entries(LAUNCHERS)) { if (W.hidden) continue; assert.ok(LAUNCHER_TIPS[k], k); assert.ok(LAUNCHER_TIPS[k].length <= 32, k); } for (const k of Object.keys(LAUNCHER_TIPS)) assert.ok(LAUNCHERS[k], k);
});

test('every step of every quest has a hint, and none of them names a quest that has gone', () => {
  const g = { L: getLayout(), herd: null };
  for (const [id, Q] of Object.entries(QUESTS)) Q.steps.forEach((s, i) => { const h = stepHints(id, { step: i, n: 0, got: [] }, g); assert.ok(h.length >= 1, `${id} step ${i} (${s.type})`); for (const t of h) for (const touch of [true, false]) { const q = say(t, touch); assert.ok(q.length > 10 && q.length < 190 && !/[{}]|undefined/.test(q), q); } });
  for (const k of Object.keys(STEP_HINTS)) { const [q, i] = k.split(':'); assert.ok(QUESTS[q] && QUESTS[q].steps[+i], k); }
});

test('everything the helper says in a delve has a hint to go with it', () => {
  const src = readFileSync(new URL('../client/js/game/Guide.js', import.meta.url), 'utf8'), part = (a, b) => src.slice(src.indexOf(a), b ? src.indexOf(b) : undefined);
  const secs = { workshop: part('  inDelve(m) {', '  // Thunderpaw\'s Hollow: the gorge'), hollow: part('  inHollow(D', '  // The Lighthouse Climb'), lighthouse: part('  inTower(D', '  // The Frost Palace'), palace: part('  inPalace(D', '  // ---------------------------------------------------------------- your map marker') };
  const text = (s) => { const o = new Set(); for (const m of s.matchAll(/(?:this\.line = |, )((['`"])(?:\\.|(?!\2).)*\2)(?=\)|;| :|, delve)/g)) o.add(m[1]); for (const m of s.matchAll(/line\('((?:\\.|[^'])*)'\)/g)) o.add("'Ring the three bells. " + m[1] + "'"); return [...o].map((q) => q.slice(1, -1).replace(/\$\{[^}]*\}/g, '1').replace(/\\'/g, "'")).filter((q) => q.length > 24 || / /.test(q) && q.length > 18); };
  let n = 0; for (const [id, s] of Object.entries(secs)) { const L = text(s); assert.ok(L.length >= 4, id + ' ' + L.length); for (const l of L) { if (id === 'workshop' && /ice wall is melting|spring$|lighthouse|foghorn|chute|Steamspring/.test(l)) continue; n++; assert.ok(delveHints(id, l).length, `${id}: "${l}"`); } } assert.ok(n > 40, String(n));
  for (const id of Object.keys(DELVES)) for (const [, ...h] of DELVE_HINTS[id]) for (const t of h) assert.ok(say(t, true).length < 190, t);
  for (const k of ['delve', 'boss', 'world']) assert.ok(WAITS[k][0] >= 40 && WAITS[k][0] < WAITS[k][1] && WAITS[k][1] < WAITS[k][2]);
});
