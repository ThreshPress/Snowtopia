// Chapter 3 (v0.31): Captain Grumbleton's igloo, the lighthouse, Gullible, and the race down the Fjord Run (npm test).
import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../shared/sim/Room.js';
import { getLayout } from '../shared/world/layout.js';
import { getTerrain } from '../shared/world/terrain.js';
import { PhysicsWorld, newMover, moveCharacter, stepBall } from '../shared/world/physics.js';
import { DELVES, delveAt, dw, roomOf, roomY, deepestZ, alongPath } from '../shared/world/delves.js';
import { BOSS, BOSS_LINES } from '../shared/sim/delve.js';
import { GULL, divePath } from '../shared/sim/gull.js';
import { getRun, runPoint, locate, gangRun, gangAt, newRacer, stepRacer, RACE, GANG } from '../shared/world/fjord.js';
import { QUESTS } from '../shared/content/quests.js';
import { PLAYABLE, CHARACTERS } from '../shared/content/characters.js';
import { COSMETICS } from '../shared/content/items.js';
import { ANIM } from '../shared/constants.js';
import { rng } from '../shared/math.js';

const D = DELVES.lighthouse;
function mkRoom(o = {}) {
  const inbox = [];
  const room = new Room({ mode: 'freeRoam', bots: 0, thief: false, send: (to, m) => inbox.push({ to, m: JSON.parse(JSON.stringify(m)) }), rand: rng(11), ...o });
  return { room, inbox, msgs: (to, t) => inbox.filter((x) => x.to === to && (!t || x.m.t === t)).map((x) => x.m), clear: () => { inbox.length = 0; } };
}
const put = (p, x, y, z) => { p.m = newMover(x, y, z); };
const putL = (p, lx, ly, lz) => put(p, ...dw(D, lx, ly + 0.02, lz));
const st = (room) => room.delve.st.lighthouse;
const ticks = (room, n, dt = 0.05, each) => { for (let i = 0; i < n; i++) { if (each) each(i); room.tick(dt); } };
const done = () => ({ step: 3, n: 0, done: true, got: [] });
function join(room, id = 'a', name = 'Alice', char = 'jingle') {
  const p = room.join(id, { name, char });
  p.quests.welcome = done(); p.quests.icebound = done();
  return p;
}
function takeQuest(room, p) {
  const g = room.L.npcs.find((n) => n.id === 'grumbleton');
  put(p, g.x - 1.4, g.y, g.z);
  room.message(p.id, { t: 'talk', npc: 'grumbleton' });
  room.message(p.id, { t: 'accept', q: 'beacon' });
}
// a real snowball thrown at a point
function throwAt(room, p, x, y, z, c = 0) {
  const ox = p.m.x, oy = p.m.y + 1.3, oz = p.m.z, d = Math.hypot(x - ox, z - oz), sp = 17, t = d / sp, g = 12;
  p.ammo.snowball = 12; p.reloadT = 0; p.lastThrow = -9;
  room.message(p.id, { t: 'throw', w: 'snowball', o: [ox, oy, oz], v: [(x - ox) / t, (y - oy) / t + (g * t) / 2, (z - oz) / t], c, s: ++p.seq });
}
function enter(room, p) {
  const d = room.L.delves.lighthouse.door;
  put(p, d.out[0], d.out[1], d.out[2]);
  room.message(p.id, { t: 'dlv', a: 'enter', d: 'lighthouse' });
}
function ready(room, id = 'a', name = 'Alice') { const p = join(room, id, name); p.quests.beacon = { step: 1, n: 0, done: false, got: [] }; enter(room, p); return p; }
function freeze(room, set, by = 'a') { for (const id of [...set]) { const q = room.players.get(id); q.invuln = 0; room.damage(q, 999, by, null, { x: q.m.x, y: q.m.y + 1, z: q.m.z }); } ticks(room, 34); }
function toBoss(room, p) { const s = st(room); for (const g of ['g1', 'g2', 'g3']) room.delve.openGate(D, g); putL(p, 0, 15.4, 73); ticks(room, 2); return room.players.get(s.boss); }

test('the Overlook corner: Grumbleton, his igloo, the boat, Torpedo (once the lamp is lit), all on the terrace and out of the way', () => {
  const L = getLayout(), T = getTerrain(), w = new PhysicsWorld(L, T);
  const g = L.npcs.find((n) => n.id === 'grumbleton'), t = L.npcs.find((n) => n.id === 'torpedo');
  assert.ok(g && t && t.show === 'lighthouse');
  for (const [x, z] of [[g.x, g.z], [t.x, t.z], [L.igloo.x, L.igloo.z], [L.delves.lighthouse.door.out[0], L.delves.lighthouse.door.out[2]]]) { assert.ok(Math.abs(T.heightAt(x, z) - 0.45) < 0.1, 'on the terrace'); assert.ok(z > 144.2 && z < 148.3); }
  for (const k of ['igloo', 'confiscated', 'iceBoat', 'raceFlag']) assert.ok(L.props.some((p) => p.type === k), k);
  // you can walk from the north gate to the igloo
  const m = newMover(4, 0.5, 146.4);
  for (let i = 0; i < 60 * 9; i++) { const tx = 27.4, tz = 146, d = Math.hypot(tx - m.x, tz - m.z) || 1; moveCharacter(m, { mx: (tx - m.x) / d, mz: (tz - m.z) / d }, 1 / 60, w, {}); }
  assert.ok(m.x > 24.5, 'the way along the terrace is clear: ' + m.x.toFixed(1));
});

test('the quest: Grumbleton asks after chapter 1, twelve snowballs build the igloo, and only then is his boat yours', () => {
  const { room, msgs } = mkRoom(), p = room.join('a', { name: 'Alice', char: 'jingle' }), I = room.L.igloo;
  takeQuest(room, p);
  assert.ok(!p.quests.beacon, 'not before chapter 1');
  p.quests.welcome = done(); p.quests.icebound = done();
  takeQuest(room, p);
  assert.ok(p.quests.beacon && p.quests.beacon.step === 0);
  enter(room, p);
  assert.ok(p.m.y < 100, 'the boat waits for the igloo');
  assert.match(msgs('a', 'toast').pop().text, /ice boat/);
  put(p, 24.5, 0.45, 145.4);
  for (let i = 0; i < 12; i++) { assert.equal(p.quests.beacon.step, 0); throwAt(room, p, I.x, I.y + 0.9, I.z); ticks(room, 16); }
  assert.equal(p.quests.beacon.step, 1, 'packed: ' + JSON.stringify(p.quests.beacon));
  assert.equal(msgs('a', 'igloo').length, 12);
  enter(room, p);
  assert.ok(delveAt(p.m.x, p.m.y, p.m.z).D === D);
  // Grumbleton has something of his own to say while you're at it
  p.m = newMover(26.8, 0.45, 146.6);
  room.message('a', { t: 'talk', npc: 'grumbleton' });
  assert.deepEqual(msgs('a', 'dialog').pop().lines, QUESTS.beacon.steps[1].nag);
  assert.ok(COSMETICS[QUESTS.beacon.reward.cosmetic]);
});

test('the cellar: every bell can be rung, the hidden ones only off a seal, and all three open the way', () => {
  const { room, msgs } = mkRoom(), p = ready(room), s = st(room);
  assert.ok(s.active);
  // no straight throw from anywhere on the walkway reaches a hidden bell
  for (const i of [1, 2]) {
    const b = D.bells[i], c = room.world, hidden = [];
    for (let x = -5; x <= 5; x += 1) for (let z = 1; z <= 27; z += 1) {
      const [ox, oy, oz] = dw(D, x, 1.3, z), [bx, by, bz] = dw(D, b.x, b.y, b.z), d = Math.hypot(bx - ox, by - oy, bz - oz);
      const r = c.raycast(ox, oy, oz, (bx - ox) / d, (by - oy) / d, (bz - oz) / d, d - 0.8, 0.1);
      if (!r.hit) hidden.push([x, z]);
    }
    assert.equal(hidden.length, 0, 'bell ' + i + ' can be seen from ' + JSON.stringify(hidden.slice(0, 5)));
  }
  // the one over the door: a straight throw
  const ring = (px, pz, tx, ty, tz) => { putL(p, px, 0, pz); throwAt(room, p, ...dw(D, tx, ty, tz)); ticks(room, 50); };
  ring(0, 16, D.bells[0].x, D.bells[0].y, D.bells[0].z);
  assert.equal(s.bells, 1);
  ring(-1, 15, D.seals[0].x, 1.0, D.seals[0].z);
  assert.equal(s.bells, 3, 'off the first seal');
  assert.ok(!s.open.g1);
  ring(1, 9, D.seals[1].x, 1.0, D.seals[1].z);
  assert.equal(s.bells, 7, 'two seals in a row');
  assert.ok(s.open.g1, 'the ice melts');
  assert.ok(msgs('a', 'dfx').some((m) => m.k === 'bell' && m.n === 3));
  assert.ok(deepestZ(D, s.open) > 28);
});

test('Bop Seals: any launcher\'s snowball goes where the seal looks, the same on every machine; the water\'s rope stops people, not snowballs', () => {
  const L = getLayout(), T = getTerrain(), w = new PhysicsWorld(L, T), q = D.seals[0];
  const fly = (extra) => {
    const [x, y, z] = dw(D, -2, 1.3, 16), [tx, ty, tz] = dw(D, q.x, 1.0, q.z), t = Math.hypot(tx - x, tz - z) / 17;
    const b = { x, y, z, vx: (tx - x) / t, vz: (tz - z) / t, vy: (ty - y) / t + 6 * t, r: 0.2, g: 12, bounce: 0, dmg: 10, age: 0, ...extra };
    for (let i = 0; i < 200; i++) { const h = stepBall(b, 1 / 60, w); if (h) return { h, b }; } return { b };
  };
  for (const ex of [{}, { bounce: 3, hop: true }, { bounce: 2, skim: true }, { wob: [5, 9, 0] }]) { const { h, b } = fly(ex); assert.ok(h && h.col && h.col.dtarget === 'bell' && h.col.i === 1, JSON.stringify(ex)); assert.equal(b.bops, 1); }
  const m = newMover(...dw(D, -4, 0.05, 15));
  for (let i = 0; i < 180; i++) moveCharacter(m, { mx: -1, mz: 0, jump: i % 30 === 0 }, 1 / 60, w, {});
  assert.ok(m.x - D.origin[0] > -5.6, 'the rope holds: ' + (m.x - D.origin[0]).toFixed(2));
});

test('the spiral: you can walk it from the bottom to the top, and never fall off the inside', () => {
  const L = getLayout(), T = getTerrain(), w = new PhysicsWorld(L, T), [ox, oy, oz] = D.origin;
  for (const fps of [30, 60, 120]) {
    const m = newMover(...dw(D, 0, 0.02, 30));
    const way = [[6.5, 38], [6.5, 42.5], [4, 42.5], [-6.5, 42.5], [-6.5, 29.5], [6.5, 29.5], [6.5, 42.5], [0, 42.5]]; let k = 0;
    for (let i = 0; i < fps * 30 && k < way.length; i++) {
      const dx = way[k][0] - (m.x - ox), dz = way[k][1] - (m.z - oz), d = Math.hypot(dx, dz);
      if (d < 0.5) { k++; continue; }
      moveCharacter(m, { mx: dx / d, mz: dz / d, sprint: true }, 1 / fps, w, {});
    }
    assert.equal(k, way.length, fps + ' fps: stuck at ' + [(m.x - ox).toFixed(1), (m.y - oy).toFixed(1), (m.z - oz).toFixed(1)]);
    assert.ok(Math.abs(m.y - oy - 10.4) < 0.1);
    // push at the inner railing the whole way along each flight
    for (const [x, y, z, mx, mz] of [[0, 1.4, 42.5, 0, -1], [-6.5, 4, 36, 1, 0], [0, 6.6, 29.5, 0, 1], [6.5, 9.2, 36, -1, 0], [2, 10.5, 42.5, 0, -1]]) {
      const q = newMover(...dw(D, x, y, z)); for (let i = 0; i < fps * 2; i++) moveCharacter(q, { mx, mz, jump: i === 10 }, 1 / fps, w, {});
      assert.ok(q.y - oy > y - 1.6, 'fell off at ' + [x, y, z] + ' to ' + (q.y - oy).toFixed(1));
    }
  }
});

test('the imps\' barrels: they roll while the imps are up, bowl you back a little, can be jumped or burst, and stop when the imps are beaten', () => {
  const { room, msgs } = mkRoom(), p = ready(room), s = st(room), S = D.barrels;
  room.delve.openGate(D, 'g1');
  putL(p, 0, 0, 34); ticks(room, 60, 0.05, () => { p.warmth = p.maxWarmth; });
  assert.ok(s.barrels.length >= 1 && msgs('a', 'dfx').some((m) => m.k === 'barrel'));
  // the path stays on the stairs all the way down
  const w = room.world;
  for (let d = 0; d < 60; d += 0.5) { const at = alongPath(S.path, d); if (!at) break; const [x, y, z] = dw(D, at[0], at[1], at[2]), g = w.groundAt(x, z, y + 0.3); assert.ok(Math.abs(g.y - y) < 0.35, 'at ' + d + ': ' + (g.y - y).toFixed(2)); }
  // hit by one: a chill (never a freeze) and a knock back down
  const near = (up) => { s.barrels = [{ n: 90, t0: room.time - 14 / S.speed }]; const at = alongPath(S.path, 14 + 0.05 * S.speed); putL(p, at[0], at[1] + up, at[2]); p.warmth = 12; p.invuln = 0; p.lastAirT = up ? room.time : -9; room.tick(0.05); };
  near(0); assert.equal(s.barrels.length, 0); assert.ok(p.warmth >= 10 && !p.frozen); assert.ok(msgs('a', 'kb').length);
  near(1.4); assert.equal(s.barrels.length, 1, 'jumped it');
  // a snowball bursts it
  s.barrels = [{ n: 91, t0: room.time }]; putL(p, 6.5, 7.8, 30); s.barrelT = 99;
  let burst = false; for (let i = 0; i < 40 && !burst; i++) { const at = alongPath(S.path, (room.time - s.barrels[0].t0) * S.speed + 1.5); if (i > 8 && i % 9 === 0) throwAt(room, p, ...dw(D, at[0], at[1] + 0.5, at[2])); room.tick(0.05); burst = !s.barrels.length; }
  assert.ok(burst, 'a snowball bursts a barrel');
  // the imps beaten: no more barrels, and the gate to the den opens
  freeze(room, s.imps[1]);
  assert.ok(s.open.g2);
  s.barrels = []; s.barrelT = 0; ticks(room, 120); assert.equal(s.barrels.length, 0);
});

test('the den and the last steps: light the stove, the ice melts, up on to the deck; the railing keeps you there', () => {
  const { room } = mkRoom(), p = ready(room), s = st(room), w = room.world, [ox, oy, oz] = D.origin;
  room.delve.openGate(D, 'g1'); room.delve.openGate(D, 'g2');
  putL(p, 0, 10.4, 46); room.tick(0.05); assert.ok(!s.open.g3);
  putL(p, -3.4, 10.4, 52); room.message('a', { t: 'dlv', a: 'boiler', i: 0 });
  assert.ok(s.open.g3 && s.boilers[0]); assert.ok(room.delve.ventNear(p), 'the stove warms you');
  const m = newMover(...dw(D, 0, 10.42, 54));
  for (let i = 0; i < 60 * 6; i++) moveCharacter(m, { mx: 0, mz: m.z - oz < 72 ? 1 : 0 }, 1 / 60, w, {});
  assert.ok(Math.abs(m.y - oy - 15.4) < 0.1 && m.z - oz > 70, 'on the deck');
  // all the way round the railing, jumping
  for (let a = 0; a < 6.28; a += 0.13) {
    const q = newMover(...dw(D, Math.sin(a) * 11, 15.42, 82 + Math.cos(a) * 11));
    for (let i = 0; i < 90; i++) moveCharacter(q, { mx: Math.sin(a), mz: Math.cos(a), sprint: true, jump: i % 20 === 5 }, 1 / 60, w, {});
    assert.ok(q.y - oy > 15.3, 'off the edge at ' + a.toFixed(2)); assert.ok(delveAt(q.x, q.y, q.z), 'still in the gallery');
  }
  // ...and a snowball sails out over it
  const b = { x: ox + 12, y: oy + 17.4, z: oz + 82, vx: 18, vy: 2, vz: 0, r: 0.2, g: 10, bounce: 0, age: 0 };
  for (let i = 0; i < 30; i++) assert.ok(!stepBall(b, 1 / 60, w)); assert.ok(b.x - ox > 18);
});

test('Gullible: circles, dives where you were, sticks his beak in the deck; a dodge clears it, standing still doesn\'t', () => {
  const { room, msgs } = mkRoom(), p = ready(room), boss = toBoss(room, p), s = st(room);
  assert.ok(boss && boss.char === 'gull' && s.phase === 1 && boss.maxWarmth === GULL.warmth);
  assert.ok(!PLAYABLE.includes('gull') && CHARACTERS.gull.hidden);
  let dives = 0, hits = 0, stuck = 0;
  // standing still: he gets you
  ticks(room, 20 * 22, 0.05, () => { p.warmth = p.maxWarmth; });
  dives = msgs('a', 'dfx').filter((m) => m.k === 'dive').length; hits = msgs('a', 'hit').filter((m) => m.id === 'a' && m.by === boss.id).length; stuck = msgs('a', 'dfx').filter((m) => m.k === 'stuck' || m.k === 'bonk').length;
  assert.ok(dives >= 2 && hits >= dives - 1, `dives ${dives} hits ${hits}`); assert.ok(stuck >= dives - 1);
  // stepping aside when the lane is drawn, at walking speed: he misses every time
  const r2 = mkRoom({ rand: rng(5) }), q = ready(r2.room, 'a'), b2 = toBoss(r2.room, q); let seen = 0, side = null;
  for (let i = 0; i < 20 * 40; i++) {
    const L = r2.msgs('a', 'dfx').filter((m) => m.k === 'dive');
    if (L.length > seen) { seen = L.length; const d = L[L.length - 1], l = Math.hypot(d.x1 - d.x0, d.z1 - d.z0); let n = [(d.z1 - d.z0) / l, -(d.x1 - d.x0) / l]; if ((q.m.x + n[0] * 3 - D.origin[0]) ** 2 + (q.m.z + n[1] * 3 - D.origin[2] - 82) ** 2 > 169) n = [-n[0], -n[1]]; side = { n, t: 0.9 }; }
    if (side && side.t > 0) { side.t -= 0.05; q.m.x += side.n[0] * 5 * 0.05; q.m.z += side.n[1] * 5 * 0.05; }
    r2.room.tick(0.05);
  }
  assert.ok(seen >= 5); assert.equal(r2.msgs('a', 'hit').filter((m) => m.id === 'a' && m.by === b2.id).length, 0, 'a step to the side is enough');
});

test('Gullible: snowballs count more while his beak is stuck; from two thirds he drops snow; at a third only the lamp stops him, three bonks light it', () => {
  const { room, msgs } = mkRoom(), p = ready(room), boss = toBoss(room, p), s = st(room);
  const hit = (d) => { boss.invuln = 0; const w = boss.warmth; room.damage(boss, d, 'a', null, { x: boss.m.x, y: boss.m.y + 1, z: boss.m.z }); return w - boss.warmth; };
  const keep = () => { p.warmth = p.maxWarmth; };
  ticks(room, 60, 0.05, keep);
  boss.brain.mode = 'circle'; const plain = hit(20); boss.brain.mode = 'stuck'; boss.brain.t = 0; boss.brain.dur = 1; const soft = hit(20);
  assert.ok(soft > plain * 1.3, `${plain} ${soft}`);
  boss.warmth = boss.maxWarmth * 0.6; ticks(room, 20 * 40, 0.05, keep);
  assert.equal(s.phase, 2); assert.ok(msgs('a', 'dfx').filter((m) => m.k === 'plop').length >= 4, 'plops');
  for (let i = 0; i < 40; i++) hit(60);
  assert.ok(Math.abs(boss.warmth - boss.maxWarmth * GULL.cross) <= 1, 'the bar stops there'); assert.equal(hit(60), 0);
  assert.ok(!s.won);
  // now the lamp: wherever you stand, he swings round so it's behind you
  let n = 0; const spots = [[6, 82], [-4, 88], [2, 74], [9, 85], [-8, 78]];
  for (let i = 0; i < 20 * 90 && !s.won; i++) { const k = spots[s.lh % spots.length]; if (i % 4 === 0) putL(p, k[0], 15.4, k[1]); keep(); room.tick(0.05); n = i; }
  assert.ok(s.won && s.lh === 3, `cracks ${s.lh} after ${(n / 20).toFixed(0)} s`);
  assert.ok(n < 20 * 45, 'in good time: ' + n / 20);
  assert.ok(p.collected.has('delve_lighthouse')); assert.equal(p.quests.beacon.step, 2);
  assert.ok(!p.collected.has('scrap_3'), 'the scrap is in the foghorn');
  // small and sorry, over by the basket; and you can ride down
  ticks(room, 20 * 14, 0.05, keep);
  assert.deepEqual(msgs('a', 'bsay').map((m) => m.k).filter((k) => ['g_lit', 'g_lamp', 'g_bye'].includes(k)), ['g_lit', 'g_lamp', 'g_bye']);
  for (const m of msgs('a', 'bsay')) assert.ok(BOSS_LINES[m.k]);
  assert.ok(Math.hypot(boss.m.x - D.origin[0] - D.lift[0], boss.m.z - D.origin[2] - D.lift[1]) < 4);
  putL(p, D.lift[0] - 1, 15.4, D.lift[1] + 0.6); room.message('a', { t: 'dlv', a: 'exit' });
  assert.ok(p.m.y < 10 && Math.abs(p.m.x - 22.9) < 1);
  ticks(room, 20 * 42); assert.ok(!st(room).active && !st(room).won, 'and it all starts again for next time');
});

test('a dive never ends outside the railing or inside the lamp, from anywhere to anywhere', () => {
  const R = rng(3); let bonks = 0;
  for (let i = 0; i < 4000; i++) {
    const a = R() * 6.28, b = R() * 6.28, r = Math.sqrt(R()) * 13.4, sx = Math.sin(a) * GULL.r, sz = 82 + Math.cos(a) * GULL.r, tx = Math.sin(b) * r, tz = 82 + Math.cos(b) * r;
    if (Math.hypot(tx, tz - 82) < 2.8) continue;
    const q = divePath(D, sx, sz, tx, tz), ex = sx + q.ux * q.end, ez = sz + q.uz * q.end;
    assert.ok(q.end >= 0 && Math.hypot(ex, ez - 82) < 14, 'over the edge'); assert.ok(Math.hypot(ex, ez - 82) > D.lamp.r + 0.9, 'in the lamp'); if (q.bonk) bonks++;
  }
  assert.ok(bonks > 400);
});

test('bosses scale for a family: more warmth for each extra person, the bar never sticks', () => {
  const { room } = mkRoom(), p = ready(room); ready(room, 'b', 'Bob');
  putL(room.players.get('b'), 1, 15.4, 72);
  const boss = toBoss(room, p);
  assert.equal(boss.maxWarmth, GULL.warmth + GULL.perExtra); assert.equal(BOSS.gull, GULL);
});

// ---------------------------------------------------------------- the Fjord Run
test('the run: downhill all the way, clear of the icebergs, wide of itself, and every spot on it can be found again', () => {
  const run = getRun(), T = getTerrain();
  assert.ok(run.finish > 480 && run.boosts.length >= 6 && run.heaps.length >= 8 && run.kicks.length >= 3 && run.coins.length > 40);
  for (let i = 1; i < run.n; i++) { assert.ok(run.y[i] <= run.y[i - 1] + 1e-6); assert.ok(run.y[i] > T.heightAt(run.x[i], run.z[i]) + 2); assert.ok(run.z[i] > 156 && run.z[i] < 380); assert.ok(Math.abs(run.k[i]) < 1 / 8.5, 'no bend too tight'); }
  for (let i = 0; i < run.n; i++) for (let j = i + 30; j < run.n; j++) assert.ok(Math.hypot(run.x[i] - run.x[j], run.z[i] - run.z[j]) > 20);
  for (const [x, z, s] of [[-16, 171, 0.6], [24, 183, 0.85], [-44, 200, 1.1], [58, 214, 1.3], [-82, 262, 2.0], [-10, 330, 2.6]]) for (let i = 0; i < run.n; i++) assert.ok(Math.hypot(run.x[i] - x, run.z[i] - z) > 7.8 * s + RACE.W + 2.5, 'an iceberg in the way at ' + [x, z]);
  for (let s = 5; s < run.finish; s += 3.7) for (const u of [-4, 0, 3]) { const [x, , z] = runPoint(run, s, u), q = locate(run, x, z, s - 6); assert.ok(q && Math.abs(q.s - s) < 1.3 && Math.abs(q.u - u) < 0.5, `${s} ${u} ${JSON.stringify(q)}`); }
  for (const q of run.heaps) for (const b of run.boosts) assert.ok(Math.hypot(q.s - b.s, q.u - b.u) > q.r + 1.2, 'a heap on an arrow');
});

test('the gang: the same race every time, a little easier each time you lose; a good run beats Torpedo, hands off doesn\'t', () => {
  const run = getRun(), A = gangRun(0);
  assert.deepEqual(A.map((g) => g.name), GANG.map((g) => g.name));
  for (const g of A) assert.ok(g.fin > 25 && g.fin < 45);
  assert.ok(A[0].fin <= Math.min(...A.map((g) => g.fin)), 'Torpedo is the fastest');
  let last = 0; for (let e = 0; e < 6; e++) { const best = Math.min(...gangRun(e).map((g) => g.fin)); assert.ok(best > last + 0.4); last = best; }
  const play = (ai, fps = 60) => { const r = newRacer(0); let t = 0; while (r.s < run.finish && t < 120) { stepRacer(r, ai(r), 1 / fps, run); t += 1 / fps; } return t; };
  const to = (r, u) => Math.max(-1, Math.min(1, (u - r.u) * 0.8));
  const good = (r) => { let u = 0; for (const q of run.boosts) if (q.s > r.s && q.s < r.s + 22) u = q.u; for (const q of run.heaps) if (q.s > r.s && q.s < r.s + 14 && Math.abs(q.u - r.u) < q.r + 1) u = q.u + (r.u >= q.u ? 1 : -1) * (q.r + 1.5); return { steer: to(r, u), tuck: 1 }; };
  assert.ok(play(good) < A[0].fin - 0.3); const lazy = play(() => ({ steer: 0, tuck: 0 }));
  assert.ok(lazy > A[0].fin + 2); assert.ok(lazy < last, 'but the littlest racer gets there in the end');
  assert.ok(Math.abs(play(good, 30) - play(good, 120)) < 0.7, 'fair at any frame rate');
  const p = gangAt(A[0], A[0].fin); assert.ok(Math.abs(p.s - run.finish) < 2);
});

// someone sliding the run for the Room, n updates a second
function slide(room, p, ai, until = 60, k = 1) {
  const run = getRun(), r = newRacer(0), h = [...room.race.heats.values()].find((q) => q.who.has(p.id)); r.s = p.race.s; r.u = p.race.u;
  let sendT = 0;
  for (let i = 0; i < until * 60 && p.race; i++) {
    const go = room.time >= h.t0; if (go) stepRacer(r, ai(r), k / 60, run); else room.tick(0);
    room.tick(1 / 60); sendT -= 1 / 60;
    if (sendT <= 0) { sendT = 1 / 15; const [x, y, z, yaw] = runPoint(run, r.s, r.u, r.h); room.message(p.id, { t: 'st', s: [x, y, z, 0, 0, 0, yaw, 0, ANIM.sled, 4] }); }
  }
  return r;
}
const goodAI = (r) => { const run = getRun(); let u = 0; for (const q of run.boosts) if (q.s > r.s && q.s < r.s + 22) u = q.u; for (const q of run.heaps) if (q.s > r.s && q.s < r.s + 14 && Math.abs(q.u - r.u) < q.r + 1) u = q.u + (r.u >= q.u ? 1 : -1) * (q.r + 1.5); return { steer: Math.max(-1, Math.min(1, (u - r.u) * 0.8)), tuck: 1 }; };
const atTorpedo = (p) => put(p, 20.2, 0.45, 146);

test('a race: only once the lamp is lit; beat the gang and the foghorn is yours with the scrap inside; then back to the Overlook', () => {
  const { room, msgs } = mkRoom(), p = join(room);
  p.quests.beacon = { step: 2, n: 0, done: false, got: [] };
  atTorpedo(p); room.message('a', { t: 'race', a: 'join' }); assert.ok(!p.race, 'not yet');
  p.collected.add('delve_lighthouse'); room.message('a', { t: 'race', a: 'join' });
  assert.ok(p.race && p.m.z > 300); const g = msgs('a', 'race')[0]; assert.equal(g.k, 'grid'); assert.ok(g.t0 > room.time + 4);
  // out there it's only the race
  room.message('a', { t: 'throw', w: 'snowball', o: [p.m.x, p.m.y + 1.3, p.m.z], v: [5, 5, 5], s: 9 }); assert.equal(room.balls.length, 0);
  slide(room, p, goodAI);
  const e = msgs('a', 'race').find((m) => m.k === 'end');
  assert.ok(e && e.won && e.place === 1 && e.first, JSON.stringify(e)); assert.ok(e.coins > 8);
  for (const id of ['foghorn', 'scrap_3']) assert.ok(p.collected.has(id));
  assert.equal(p.quests.beacon.step, 3); assert.ok(!p.race && p.m.z < 148 && Math.abs(p.m.x - 20.4) < 0.1, 'back by Torpedo');
  // home to Grumbleton: the scarf
  put(p, 26.6, 0.45, 146.4); room.message('a', { t: 'talk', npc: 'grumbleton' });
  assert.ok(p.quests.beacon.done && p.cosOwned.has('scarf_keeper'));
  // a race again, just for fun
  atTorpedo(p); room.message('a', { t: 'race', a: 'join' }); assert.ok(p.race); room.message('a', { t: 'race', a: 'leave' }); assert.ok(!p.race && p.m.z < 148);
});

test('losing: the gang goes a little easier next time; no foghorn yet', () => {
  const { room, msgs } = mkRoom(), p = join(room); p.collected.add('delve_lighthouse');
  atTorpedo(p); room.message('a', { t: 'race', a: 'join' }); slide(room, p, () => ({ steer: 0, tuck: 0 }));
  const e = msgs('a', 'race').find((m) => m.k === 'end'); assert.ok(e && !e.won && e.place > 1); assert.ok(!p.collected.has('foghorn')); assert.equal(p.raceLost, 1);
  atTorpedo(p); room.message('a', { t: 'race', a: 'join' }); assert.equal(msgs('a', 'race').pop().e, 1);
});

test('the Room keeps the race honest: no false starts, no short cuts, no teleporting, no wandering off the run', () => {
  const { room, msgs } = mkRoom(), p = join(room), run = getRun(); p.collected.add('delve_lighthouse');
  atTorpedo(p); room.message('a', { t: 'race', a: 'join' });
  const say = (s, u = 0) => { const [x, y, z, yaw] = runPoint(run, s, u); room.message('a', { t: 'st', s: [x, y, z, 0, 0, 0, yaw, 0, ANIM.sled, 4] }); };
  ticks(room, 20); say(30); assert.ok(p.race.s < 10, 'before the off');
  ticks(room, 110); say(30); const s0 = p.race.s; assert.ok(s0 < 34);
  room.tick(0.05); say(run.finish + 1); assert.ok(p.race.s < 60, 'no jumping to the end');
  const [x, y, z] = runPoint(run, p.race.s + 2, 9); room.message('a', { t: 'st', s: [x, y, z, 0, 0, 0, 0, 0, ANIM.sled, 4] }); assert.ok(Math.abs(p.race.u) < 6);
  // three times as fast as it can be done: the Room's clock says no
  slide(room, p, goodAI, 14, 3); assert.ok(!msgs('a', 'race').some((m) => m.k === 'end'));
  // and it's over in the end, whoever's still out there
  ticks(room, 20 * 120); assert.ok(!p.race && p.m.z < 148 && msgs('a', 'race').some((m) => m.k === 'over'));
});

test('racing together: join before the off and you share a heat; someone who drops out is put back safely', () => {
  const { room, msgs } = mkRoom(), a = join(room), b = join(room, 'b', 'Bob', 'waddles'); for (const p of [a, b]) { p.collected.add('delve_lighthouse'); atTorpedo(p); }
  room.message('a', { t: 'race', a: 'join' }); ticks(room, 20); room.message('b', { t: 'race', a: 'join' });
  assert.equal(a.race.h, b.race.h); assert.equal(msgs('a', 'race').pop().who.length, 2); assert.notDeepEqual([a.race.s, a.race.u], [b.race.s, b.race.u]);
  assert.equal(room.castle.teleport(b, 'home'), false); a.lastTp = -99; b.lastTp = -99;
  b.connected = false; room.tick(0.05); assert.ok(!b.race && b.m.z < 148);
  slide(room, a, goodAI); assert.ok(a.collected.has('foghorn') && !b.collected.has('foghorn'));
  // battles have no races
  const t = new Room({ mode: 'teamBattle', bots: 0, send() {} }); assert.ok(!t.race.on);
});
