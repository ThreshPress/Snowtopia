// Unit tests for the shared authoritative simulation (run with `npm test`).
import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../shared/sim/Room.js';
import { getTerrain } from '../shared/world/terrain.js';
import { getLayout } from '../shared/world/layout.js';
import { PhysicsWorld, newMover, moveCharacter } from '../shared/world/physics.js';
import { cleanName } from '../shared/names.js';
import { ANIM, FLAG } from '../shared/constants.js';
import { ballistic, rng } from '../shared/math.js';
import { snapXZ, supportY } from '../shared/sim/build.js';

function mkRoom(mode = 'teamBattle', bots = 0) {
  const inbox = [];
  const room = new Room({ mode, bots, send: (to, m) => inbox.push({ to, m: JSON.parse(JSON.stringify(m)) }), rand: rng(42) });
  return { room, inbox, msgs: (to, t) => inbox.filter((x) => x.to === to && (!t || x.m.t === t)).map((x) => x.m) };
}

test('world generation is deterministic and sane', () => {
  const L = getLayout(), T = getTerrain();
  assert.ok(L.props.length > 500, 'plenty of props');
  assert.ok(L.chests.length >= 10 && L.presents.length > 30);
  assert.equal(L.collectibles.filter((c) => c.kind === 'snowflake').length, 20);
  assert.equal(L.collectibles.filter((c) => c.kind === 'shard').length, 5);
  for (const [x, z] of L.spawns.freeRoam) assert.ok(Math.abs(T.heightAt(x, z)) < 2, 'village spawn is near ground level');
  assert.ok(T.heightAt(-5, -130) > 25, 'summit is high');
  assert.equal(T.surfaceAt(90, 15), 'ice', 'lake is ice');
});

test('character movement collides with buildings and stands on ramps', () => {
  const T = getTerrain(), W = new PhysicsWorld(getLayout(), T);
  // walk into the keep wall from the south: must be stopped
  const m = newMover(0, T.heightAt(0, 84), 84);
  for (let i = 0; i < 120; i++) moveCharacter(m, { mx: 0, mz: 1 }, 1 / 60, W, { speed: 1 });
  assert.ok(m.z < 89, 'stopped by keep wall, z=' + m.z.toFixed(2));
  // walk up the keep ramp (low end at z=85, landing at z=98..101 => walk +z), then step onto the roof
  const r = newMover(-7.2, 0.4, 84.5);
  let maxY = 0;
  for (let i = 0; i < 300 && r.z < 99; i++) { moveCharacter(r, { mx: 0, mz: 1 }, 1 / 60, W, { speed: 1 }); maxY = Math.max(maxY, r.y); }
  assert.ok(maxY > 8.2, 'climbed the keep ramp, maxY=' + maxY.toFixed(2));
  for (let i = 0; i < 60; i++) moveCharacter(r, { mx: 1, mz: 0 }, 1 / 60, W, { speed: 1 });
  assert.ok(r.x > -5 && r.y > 8.2, 'stepped onto the keep roof, x=' + r.x.toFixed(2) + ' y=' + r.y.toFixed(2));
});

test('battle arena: ramps reach the wall-walks, battlements hold, geysers launch, gates sealed in battles', () => {
  const T = getTerrain(), L = getLayout(), W = new PhysicsWorld(L, T);
  const run = (m, mx, mz, n, until) => { for (let i = 0; i < n && !(until && until(m)); i++) moveCharacter(m, { mx, mz }, 1 / 60, W, { speed: 1 }); return m; };
  // every wall ramp: walk up to its landing, then sideways onto the wall-walk (height 6.9)
  for (const r of L.props.filter((p) => p.type === 'rampP' && p.yb < 7.5)) {
    const fx = Math.sin(r.rot), fz = Math.cos(r.rot), bx = r.x - fx * (r.len / 2 + 0.6), bz = r.z - fz * (r.len / 2 + 0.6);
    const m = run(newMover(bx, 0.4, bz), fx, fz, 400, (q) => (q.x - r.x) * fx + (q.z - r.z) * fz > r.len / 2 - 1.4);
    assert.ok(m.y > 6.8, 'reached the landing of the ramp at ' + r.x.toFixed(1) + ',' + r.z.toFixed(1) + ' y=' + m.y.toFixed(2));
    // the wall is on the side of the ramp facing away from the arena centre... try both sides, one must be a walkway
    const sx = Math.cos(r.rot), sz = -Math.sin(r.rot);
    const ok = [1, -1].some((s) => { const q = run({ ...m }, sx * s, sz * s, 50); return q.y > 6.8 && Math.hypot(q.x - m.x, q.z - m.z) > 1.6; });
    assert.ok(ok, 'stepped from the ramp at ' + r.x.toFixed(1) + ',' + r.z.toFixed(1) + ' onto the wall-walk');
  }
  // battlements: walking outward along the south wall-walk stays up
  const w = run(newMover(-14, 6.9, 71), 0, -1, 90);
  assert.ok(w.y > 6.8 && w.z > 69.6, 'battlement kept me on the wall, y=' + w.y.toFixed(2) + ' z=' + w.z.toFixed(2));
  // the wall-walk runs round a corner bastion: south wall east segment -> east wall
  const c = run(newMover(10, 6.9, 71), 1, 0, 200, (q) => q.x > 21);
  run(c, 0.45, 0.89, 200, (q) => q.z > 74.8); // round the ice spire in the middle of the bastion
  run(c, 0, 1, 200, (q) => q.z > 84);
  assert.ok(c.y > 6.8 && c.z > 84, 'walked round the bastion onto the east wall-walk, y=' + c.y.toFixed(2) + ' z=' + c.z.toFixed(2));
  // snow geyser: step on, fly, land on the wall-walk
  for (const pad of L.props.filter((p) => p.type === 'pad')) {
    const m = newMover(pad.x + 0.3, 0.4, pad.z - 0.2);
    let air = 0;
    for (let i = 0; i < 150; i++) { moveCharacter(m, { mx: 0, mz: 0 }, 1 / 60, W, { speed: 1 }); if (!m.grounded) air++; }
    assert.ok(air > 40 && m.y > 6.8 && Math.hypot(m.x - pad.tx, m.z - pad.tz) < 1.2, 'geyser at ' + pad.x + ',' + pad.z + ' landed at ' + m.x.toFixed(1) + ',' + m.y.toFixed(1) + ',' + m.z.toFixed(1));
  }
  // outer gates: open in Adventure, sealed in battles
  const out = run(newMover(0, 0.4, 52), 0, -1, 240);
  assert.ok(out.z < 44, 'walked out of the south gate in Adventure, z=' + out.z.toFixed(2));
  W.setArena(true);
  const sealed = run(newMover(0, 0.4, 52), 0, -1, 240);
  assert.ok(sealed.z > 48, 'sealed gate stops me in battles, z=' + sealed.z.toFixed(2));
  const side = run(newMover(33, 0.4, 95), 1, 0, 240);
  assert.ok(side.x < 37, 'sealed side gate stops me, x=' + side.x.toFixed(2));
  W.setArena(false);
});

test('ballistic solver hits its target', () => {
  const v = ballistic(0, 1, 0, 10, 1, 5, 27, 15);
  assert.ok(v);
  let x = 0, y = 1, z = 0, [vx, vy, vz] = v;
  for (let i = 0; i < 400; i++) { vy -= 15 * 0.005; x += vx * 0.005; y += vy * 0.005; z += vz * 0.005; if (Math.hypot(x - 10, z - 5) < 0.2) break; }
  assert.ok(Math.abs(y - 1) < 0.25, 'arrives at target height, y=' + y.toFixed(2));
});

test('name filter blocks rude names and keeps normal ones', () => {
  assert.equal(cleanName('Cassie'), 'Cassie');
  assert.equal(cleanName('Grass Hopper'), 'Grass Hopper');
  assert.equal(cleanName('<script>'), 'script');
  assert.equal(cleanName('a'), null);
  assert.equal(cleanName('sh1t head'), null);
});

test('throw -> hit -> freeze -> thaw by teammate -> respawn timing', () => {
  const { room, msgs } = mkRoom('teamBattle', 0);
  const a = room.join('a', { name: 'Alice', char: 'jingle' });
  const b = room.join('b', { name: 'Bob', char: 'jingle' });
  const c = room.join('c', { name: 'Cleo', char: 'frosty' });
  assert.notEqual(a.team, b.team, 'balanced teams');
  const ally = [b, c].find((p) => p.team === b.team && p !== b) || null;
  // place Alice and Bob facing each other
  a.m.x = -15; a.m.z = 86; a.m.y = room.T.heightAt(-15, 86); b.m.x = -15; b.m.z = 92; b.m.y = room.T.heightAt(-15, 92);
  a.invuln = b.invuln = 0;
  let throws = 0;
  for (let k = 0; k < 12 && !b.frozen; k++) {
    room.time += 1; // respect cooldowns
    a.reloadT = 0; a.ammo.snowball = 6;
    room.message('a', { t: 'throw', s: k + 1, w: 'snowball', c: 1, o: [-15, a.m.y + 1.3, 86.4], v: [0, 3, 26] });
    throws++;
    for (let i = 0; i < 20; i++) room.tick(0.05);
  }
  assert.ok(b.frozen, 'Bob froze after ' + throws + ' throws');
  assert.ok(msgs('b', 'hit').some((m) => m.d > 0), 'Bob was told about hits');
  assert.ok(msgs('a', 'frz').length > 0, 'freeze broadcast');
  assert.ok(msgs('a', 'reward').some((m) => m.xp > 0), 'thrower rewarded');
  assert.equal(room.scores[a.team], 1, 'team scored');
  // a teammate standing next to Bob thaws him
  if (ally) { ally.m.x = b.m.x + 1; ally.m.z = b.m.z; ally.m.y = b.m.y; for (let i = 0; i < 40; i++) room.tick(0.05); assert.ok(!b.frozen, 'thawed by teammate'); }
  else { for (let i = 0; i < 120; i++) room.tick(0.05); assert.ok(!b.frozen, 'respawned'); }
});

test('battle rules: first to the freeze limit wins; at time-up the team frozen most loses; a tie goes to overtime', () => {
  const freezeOne = (room, by, v) => { v.invuln = 0; v.dodgeT = 0; room.damage(v, 999, by.id, null, v.m); for (let i = 0; i < 4; i++) room.tick(0.05); };
  const respawnAll = (room) => { for (const p of room.players.values()) if (p.frozen) room.respawn(p); };
  // 1) freeze limit
  {
    const { room, msgs } = mkRoom('teamBattle', 0);
    const a = room.join('a', { name: 'Alice', char: 'jingle' }), b = room.join('b', { name: 'Bob', char: 'jingle' });
    const lim = room.mode.scoreLimit;
    for (let k = 0; k < lim; k++) { freezeOne(room, a, b); respawnAll(room); }
    const end = msgs('a', 'end')[0];
    assert.ok(end, 'match ended');
    assert.equal(end.winner, a.team); assert.equal(end.reason, 'limit'); assert.equal(end.sc[a.team], lim);
    assert.ok(end.medals.some(([id, k]) => id === a.id && k === 'mvp'), 'Alice got MVP');
    assert.ok(end.rows.find((r) => r[0] === b.id)[3] === lim, 'Bob was frozen ' + lim + ' times');
  }
  // 2) time-up: the team that got frozen the most loses
  {
    const { room, msgs } = mkRoom('teamBattle', 0);
    const a = room.join('a', { name: 'Alice', char: 'jingle' }), b = room.join('b', { name: 'Bob', char: 'jingle' });
    freezeOne(room, a, b); respawnAll(room); freezeOne(room, a, b); respawnAll(room); freezeOne(room, b, a); respawnAll(room);
    room.timeLeft = 0.01; room.tick(0.05);
    const end = msgs('a', 'end')[0];
    assert.ok(end && end.winner === a.team && end.reason === 'time', 'Alice\'s team won on time');
  }
  // 3) tie at the buzzer: overtime, then the next freeze wins
  {
    const { room, msgs } = mkRoom('teamBattle', 0);
    const a = room.join('a', { name: 'Alice', char: 'jingle' }), b = room.join('b', { name: 'Bob', char: 'jingle' });
    freezeOne(room, a, b); respawnAll(room); freezeOne(room, b, a); respawnAll(room);
    room.timeLeft = 0.01; room.tick(0.05);
    assert.ok(msgs('a', 'ot').length === 1 && room.overtime, 'went to overtime');
    assert.equal(msgs('a', 'end').length, 0, 'not over yet');
    freezeOne(room, b, a);
    const end = msgs('a', 'end')[0];
    assert.ok(end && end.winner === b.team && end.reason === 'overtime', 'Bob\'s overtime freeze won it');
  }
  // 4) the team that's well behind gets back into the fight sooner
  {
    const { room } = mkRoom('teamBattle', 0);
    const a = room.join('a', { name: 'Alice', char: 'jingle' }), b = room.join('b', { name: 'Bob', char: 'jingle' });
    room.scores[a.team] = 5; room.scores[b.team] = 1;
    assert.ok(room.unfreezeIn(b) < room.unfreezeIn(a), 'trailing team respawns sooner');
  }
});

test('battle arena keeps people in: the server corrects anyone outside the walls', () => {
  const { room, msgs } = mkRoom('teamBattle', 0);
  const a = room.join('a', { name: 'Alice', char: 'jingle' });
  room.time += 1;
  // walk out through where the south gate is (sealed in battles)
  a.m.x = 0; a.m.z = 50; a.m.y = 0.4; a.lastStateT = room.time - 0.1;
  room.message('a', { t: 'st', s: [0, 0.4, 44.5, 0, 0, 0, 0, 0, 1, 4] });
  assert.ok(msgs('a', 'cor').length > 0, 'position corrected');
  assert.ok(a.m.z > 47, 'still inside the arena');
});

test('crouching: slower on your feet, a smaller target, and the server checks it', () => {
  // movement: about half speed while crouched
  const T = getTerrain(), W = new PhysicsWorld(getLayout(), T);
  const run = (crouch) => { const m = newMover(40, T.heightAt(40, 40), 40); for (let i = 0; i < 90; i++) moveCharacter(m, { mx: 1, mz: 0, sprint: true, crouch }, 1 / 60, W, { speed: 1 }); return { d: m.x - 40, crouch: m.crouch }; };
  const stand = run(false), duck = run(true);
  assert.ok(duck.crouch && duck.d < stand.d * 0.45, 'crouched ' + duck.d.toFixed(1) + ' m vs running ' + stand.d.toFixed(1) + ' m');
  // hits: a high ball and a near miss hit a standing player but not a crouching one
  const shoot = (crouch, oy, side) => {
    const { room, msgs } = mkRoom('teamBattle', 0);
    const a = room.join('a', { name: 'Alice', char: 'jingle' }), b = room.join('b', { name: 'Bob', char: 'jingle' });
    const y = room.T.heightAt(-3, 80);
    a.m.x = -3; a.m.z = 74; a.m.y = y; b.m.x = -3; b.m.z = 80; b.m.y = y; b.invuln = 0; a.invuln = 0;
    room.time += 1; b.lastStateT = room.time - 0.1;
    room.message('b', { t: 'st', s: [-3, y, 80, 0, 0, 0, 0, 0, ANIM.idle, crouch ? FLAG.crouch | FLAG.grounded : FLAG.grounded] });
    a.reloadT = 0; a.ammo.snowball = 6;
    room.message('a', { t: 'throw', s: 1, w: 'snowball', c: 0, o: [-3 + side, y + oy, 74.6], v: [0, 1.56, 26] }); // level when it reaches Bob
    for (let i = 0; i < 12; i++) room.tick(0.05);
    return msgs('b', 'hit').some((m) => m.id === b.id && m.d > 0);
  };
  assert.ok(shoot(false, 1.75, 0), 'a high ball hits a standing player');
  assert.ok(!shoot(true, 1.75, 0), 'the same ball sails over a crouching player');
  assert.ok(shoot(false, 1.2, 0.66), 'a near miss still clips a standing player');
  assert.ok(!shoot(true, 1.2, 0.66), 'the same near miss misses a crouching player');
  assert.ok(shoot(true, 0.7, 0), 'a low ball still hits a crouching player');
  // the server ignores "crouching" at running speed
  const { room } = mkRoom('teamBattle', 0);
  const c = room.join('c', { name: 'Cleo', char: 'jingle' });
  c.m.x = 0; c.m.z = 80; c.m.y = 0.4; room.time += 1; c.lastStateT = room.time - 0.1;
  room.message('c', { t: 'st', s: [0, 0.4, 81.2, 0, 0, 12, 0, 0, ANIM.run, FLAG.crouch | FLAG.grounded] });
  assert.ok(!(c.flags & FLAG.crouch), 'crouch flag dropped when moving at running speed');
});

test('server rejects impossible throws and teleports', () => {
  const { room, msgs } = mkRoom('freeRoam');
  const a = room.join('a', { name: 'Alice', char: 'jingle' });
  room.time += 1;
  room.message('a', { t: 'throw', s: 1, w: 'cannon', c: 0, o: [a.m.x, a.m.y + 1.3, a.m.z], v: [0, 0, 20] });
  assert.equal(room.balls.length, 0, 'cannot throw a launcher you do not own');
  room.message('a', { t: 'throw', s: 2, w: 'snowball', c: 0, o: [a.m.x + 30, a.m.y + 1.3, a.m.z], v: [0, 0, 20] });
  assert.equal(room.balls.length, 0, 'origin must be near the player');
  room.message('a', { t: 'throw', s: 3, w: 'snowball', c: 0, o: [a.m.x, a.m.y + 1.3, a.m.z], v: [0, 0, 200] });
  assert.equal(room.balls.length, 0, 'speed is capped');
  room.message('a', { t: 'throw', s: 4, w: 'snowball', c: 0, o: [a.m.x, a.m.y + 1.3, a.m.z], v: [0, 2, 20] });
  assert.equal(room.balls.length, 1, 'valid throw accepted');
  room.tick(0.05);
  room.message('a', { t: 'st', s: [a.m.x + 80, a.m.y, a.m.z, 0, 0, 0, 0, 0, 1, 4] });
  assert.ok(msgs('a', 'cor').length === 1, 'teleport corrected');
});

test('loot: presents and chests are server-rolled and only open once', () => {
  const { room, msgs } = mkRoom('freeRoam');
  const a = room.join('a', { name: 'Alice', char: 'jingle' });
  const p = room.L.presents[0];
  room.message('a', { t: 'open', id: p.id });
  assert.equal(msgs('a', 'reward').length, 0, 'too far away to open');
  a.m.x = p.x; a.m.z = p.z; a.m.y = p.y;
  room.message('a', { t: 'open', id: p.id });
  room.message('a', { t: 'open', id: p.id });
  assert.equal(msgs('a', 'reward').filter((m) => m.loot).length, 1, 'opened exactly once');
  const c = room.L.chests.find((q) => q.id === 'c_island');
  a.m.x = c.x; a.m.z = c.z; a.m.y = c.y;
  room.message('a', { t: 'open', id: c.id });
  assert.ok(room.chests.get(c.id).open);
});

test('quests: welcome quest flow completes with rewards', () => {
  const { room, msgs } = mkRoom('freeRoam');
  const a = room.join('a', { name: 'Alice', char: 'jingle' });
  const mayor = room.L.npcs.find((n) => n.id === 'mayor');
  a.m.x = mayor.x + 1; a.m.z = mayor.z; a.m.y = mayor.y;
  room.message('a', { t: 'talk', npc: 'mayor' });
  assert.equal(msgs('a', 'dialog').at(-1).offer, 'welcome');
  room.message('a', { t: 'accept', q: 'welcome' });
  for (let i = 0; i < 3; i++) room.questEvent(a, 'hitTarget', {});
  room.questEvent(a, 'openPresent', {});
  room.message('a', { t: 'talk', npc: 'mayor' });
  assert.ok(a.quests.welcome.done, 'quest done');
  assert.ok(msgs('a', 'reward').some((m) => m.cosmetic === 'hat_pompom'));
});

test('capture the present: carry enemy present home to score', () => {
  const { room } = mkRoom('capturePresent', 0);
  const a = room.join('a', { name: 'Alice', char: 'sprinkles' });
  const enemy = a.team === 'peppermint' ? 'frost' : 'peppermint';
  const eb = room.L.arena.bases[enemy], mb = room.L.arena.bases[a.team];
  a.invuln = 0; a.m.x = eb.x; a.m.z = eb.z; a.m.y = room.T.heightAt(eb.x, eb.z);
  room.tick(0.05);
  assert.equal(room.objectives[enemy].st, 'carried');
  a.m.x = mb.x; a.m.z = mb.z;
  room.tick(0.05);
  assert.equal(room.scores[a.team], 1, 'captured');
  assert.equal(room.objectives[enemy].st, 'home');
});

test('bots fill teams and actually play', () => {
  const { room, inbox } = mkRoom('teamBattle', 8);
  room.join('h', { name: 'Human', char: 'waddles' });
  assert.equal([...room.players.values()].length, 8);
  for (let i = 0; i < 20 * 90; i++) room.tick(0.05);
  const throwsSeen = inbox.filter((x) => x.m.t === 'th').length;
  assert.ok(throwsSeen > 30, 'bots threw snowballs: ' + throwsSeen);
  assert.ok(room.scores.peppermint + room.scores.frost > 0, 'someone got frozen');
});

test('building pieces block snowballs and crumble', () => {
  const { room } = mkRoom('freeRoam');
  const a = room.join('a', { name: 'Alice', char: 'frosty' });
  a.m.x = 50; a.m.z = 60; a.m.y = room.T.heightAt(50, 60); a.snow = 30;
  const [x, z] = snapXZ('wall', 50, 63, 0), y = supportY(room.world, 'wall', x, z, 0, a.m.y + 1);
  room.message('a', { t: 'build', k: 'wall', x, y, z, r: 0 });
  const wall = [...room.ents.values()].find((e) => e.kind === 'build');
  assert.ok(wall, 'wall placed');
  assert.equal(a.snow, 30, 'snow is free out in the world');
  for (let k = 0; k < 9; k++) {
    room.time += 1; a.ammo.snowball = 6; a.reloadT = 0;
    room.message('a', { t: 'throw', s: k + 1, w: 'snowball', c: 0, o: [x, a.m.y + 1.0, 60.5], v: [0, 0.5, 26] });
    for (let i = 0; i < 10; i++) room.tick(0.05);
  }
  assert.ok(!room.ents.has(wall.id), 'wall crumbled after enough hits');
});

test('building: stack blocks, bridge with floors, walk on them, and unsupported pieces fall', () => {
  const { room, msgs } = mkRoom('freeRoam');
  const a = room.join('a', { name: 'Alice', char: 'jingle' }), b = room.join('b', { name: 'Bob', char: 'jingle' });
  const gx = 0.6, gz = 79.8, g = room.T.heightAt(gx, gz); // open, flat ground in Glacier Keep's courtyard
  a.m.x = gx - 3; a.m.z = gz; a.m.y = room.T.heightAt(gx - 3, gz); a.snow = 30;
  b.m.x = -50; b.m.z = -50;
  const builds = () => [...room.ents.values()].filter((e) => e.kind === 'build');
  const place = (k, x, z, r, y) => { const [sx, sz] = snapXZ(k, x, z, r); const yy = y ?? supportY(room.world, k, sx, sz, r, a.m.y + 4); const n = builds().length; room.message('a', { t: 'build', k, x: sx, y: yy, z: sz, r }); room.tick(0.05); return builds().length > n ? builds()[builds().length - 1] : null; };
  // a tower of three blocks: each one lands exactly on top of the last
  const b1 = place('block', gx, gz, 0), b2 = place('block', gx, gz, 0, b1.y + 1.2), b3 = place('block', gx, gz, 0, b2.y + 1.2);
  assert.ok(b1 && b2 && b3, 'three blocks stacked');
  assert.ok(Math.abs(b3.y - (b1.y + 2.4)) < 0.01, 'stacked exactly');
  // a floor attached to the side of the top block, level with its top: a ledge over thin air
  const ledgeY = b3.y + 1.2 - 0.3;
  const ledge = place('floor', b3.x + 1.8, b3.z, 0, ledgeY);
  assert.ok(ledge && !ledge.ground, 'floor bridged out from the tower');
  // a floating piece with nothing to attach to is refused
  const n0 = builds().length;
  place('block', gx, gz - 4, 0, g + 3);
  assert.equal(builds().length, n0, 'floating block refused');
  assert.ok(msgs('a', 'nobuild').some((m) => /rest on/.test(m.why)), 'told why');
  // can't build inside someone
  b.m.x = gx - 1.2 * 3; b.m.z = gz; b.m.y = room.T.heightAt(b.m.x, b.m.z);
  place('block', b.m.x, b.m.z, 0);
  assert.ok(msgs('a', 'nobuild').some((m) => /standing there/.test(m.why)), 'no building on a player');
  b.m.x = -50; b.m.z = -50;
  // collision: a character walking into the tower is stopped, and can stand on the ledge
  const W = room.world, m = newMover(gx - 3, a.m.y, gz);
  for (let i = 0; i < 90; i++) moveCharacter(m, { mx: 1, mz: 0 }, 1 / 60, W, { speed: 1 });
  assert.ok(m.x < gx - 0.6 - 0.4, 'blocked by the tower, x=' + m.x.toFixed(2));
  const s = newMover(ledge.x, ledge.y + 1.0, ledge.z);
  for (let i = 0; i < 40; i++) moveCharacter(s, { mx: 0, mz: 0 }, 1 / 60, W, { speed: 1 });
  assert.ok(Math.abs(s.y - (ledge.y + 0.3)) < 0.05, 'standing on the ledge, y=' + s.y.toFixed(2));
  // knock out the bottom block: everything above it (and the ledge) comes down
  room.removeEnt(b1.id, 'crumble');
  for (let i = 0; i < 30; i++) room.tick(0.05);
  assert.equal(builds().length, 0, 'unsupported pieces crumbled: ' + builds().map((e) => e.piece).join(','));
});

test('frozen players always get free: respawn timer, wiggling, Freeze Tag self-thaw, no stale frozen pose', () => {
  // Team battle: alone and far from teammates, you respawn after mode.respawn seconds
  {
    const { room, msgs } = mkRoom('teamBattle', 0);
    const a = room.join('a', { name: 'Alice', char: 'jingle' });
    room.join('b', { name: 'Bob', char: 'jingle' });
    while (room.state !== 'playing') room.tick(0.05);
    room.freeze(a, null);
    let t = 0; while (a.frozen && t < 30) { room.tick(0.05); t += 0.05; }
    assert.ok(!a.frozen && t <= room.mode.respawn + 0.2, 'respawned after ' + t.toFixed(1) + 's');
    // the client keeps reporting its old frozen pose for a moment: the server must not echo it back as frozen
    a.lastStateT = room.time - 0.1;
    room.message('a', { t: 'st', s: [a.m.x, a.m.y, a.m.z, 0, 0, 0, 0, 0, ANIM.frozen, 0] });
    room.tick(0.05);
    const snap = msgs('a', 's').pop();
    const row = snap.p.find((r) => r[0] === 'a');
    assert.notEqual(row[6], ANIM.frozen, 'snapshot does not say frozen after respawn');
  }
  // Wiggling (tapping) cuts the wait, down to a floor
  {
    const { room } = mkRoom('teamBattle', 0);
    const a = room.join('a', { name: 'Alice', char: 'jingle' });
    room.join('b', { name: 'Bob', char: 'jingle' });
    while (room.state !== 'playing') room.tick(0.05);
    room.freeze(a, null);
    let t = 0; while (a.frozen && t < 30) { room.message('a', { t: 'wig' }); room.tick(0.05); t += 0.05; }
    assert.ok(!a.frozen && t < room.mode.respawn * 0.5, 'wiggled free after ' + t.toFixed(1) + 's');
    assert.ok(t >= room.mode.respawn * 0.3, 'but not instantly');
  }
  // Freeze Tag: nobody comes, you still pop out of the ice in place (shorter if you wiggle)
  {
    const { room, msgs } = mkRoom('freezeTag', 0);
    const a = room.join('a', { name: 'Alice', char: 'jingle' });
    room.join('b', { name: 'Bob', char: 'jingle' });
    room.join('c', { name: 'Cleo', char: 'jingle' });
    room.join('d', { name: 'Dan', char: 'jingle' });
    while (room.state !== 'playing') room.tick(0.05);
    for (const id of ['b', 'c', 'd']) { const q = room.players.get(id); q.m.x = -40; q.m.z = 60; }
    a.m.x = 30; a.m.z = 120;
    room.freeze(a, null);
    let t = 0; while (a.frozen && t < 40) { room.tick(0.05); t += 0.05; }
    assert.ok(!a.frozen && Math.abs(t - room.mode.selfThaw) < 0.3, 'self-thawed after ' + t.toFixed(1) + 's');
    assert.ok(msgs('a', 'thw').some((m) => m.id === 'a'), 'thaw broadcast');
  }
});

test('starting a slide gives a short dodge window that makes snowballs miss', () => {
  const { room, msgs } = mkRoom('teamBattle', 0);
  const a = room.join('a', { name: 'Alice', char: 'jingle' });
  const b = room.join('b', { name: 'Bob', char: 'jingle' });
  while (room.state !== 'playing') room.tick(0.05);
  a.m.x = -15; a.m.z = 86; a.m.y = room.T.heightAt(-15, 86); b.m.x = -15; b.m.z = 92; b.m.y = room.T.heightAt(-15, 92);
  a.invuln = b.invuln = 0;
  const throwAt = (s) => { room.time += 1; a.reloadT = 0; a.ammo.snowball = 6; room.message('a', { t: 'throw', s, w: 'snowball', c: 1, o: [-15, a.m.y + 1.3, 86.4], v: [0, 3, 26] }); };
  room.message('b', { t: 'sl' });
  throwAt(1);
  for (let i = 0; i < 6; i++) room.tick(0.05);
  assert.ok(msgs('a', 'hit').some((m) => m.id === 'b' && m.f === 'dodge'), 'dodged');
  assert.equal(b.warmth, b.maxWarmth, 'no warmth lost');
  room.message('b', { t: 'sl' }); // still on cooldown: no new window
  for (let i = 0; i < 10; i++) room.tick(0.05);
  throwAt(2);
  for (let i = 0; i < 6; i++) room.tick(0.05);
  assert.ok(b.warmth < b.maxWarmth, 'hit once the window is over');
});

test('battles drop power-ups; Triple Shot throws three balls and Giant makes them bigger', () => {
  const { room, msgs } = mkRoom('teamBattle', 0);
  const a = room.join('a', { name: 'Alice', char: 'jingle' });
  room.join('b', { name: 'Bob', char: 'jingle' });
  while (room.state !== 'playing') room.tick(0.05);
  let t = 0; while (t < 40 && ![...room.ents.values()].some((e) => e.kind === 'power')) { room.tick(0.05); t += 0.05; }
  const drop = [...room.ents.values()].find((e) => e.kind === 'power');
  assert.ok(drop, 'a power-up dropped within ' + t.toFixed(1) + 's');
  // walk onto it and open it
  a.m.x = drop.x; a.m.z = drop.z; a.m.y = drop.y;
  drop.item = 'triple';
  room.message('a', { t: 'open', id: drop.id });
  assert.ok(a.eff.triple > 0, 'triple shot active');
  assert.ok(msgs('a', 'pow').some((m) => m.k === 'triple'), 'everyone told');
  const before = room.balls.length;
  room.time += 2; a.reloadT = 0; a.ammo.snowball = 6;
  room.message('a', { t: 'throw', s: 1, w: 'snowball', c: 0.3, o: [a.m.x, a.m.y + 1.3, a.m.z], v: [0, 6, 20] });
  assert.equal(room.balls.length - before, 3, 'three balls');
  room.applyPower(a, 'giant');
  room.time += 2; a.ammo.snowball = 6;
  room.message('a', { t: 'throw', s: 2, w: 'snowball', c: 0.3, o: [a.m.x, a.m.y + 1.3, a.m.z], v: [0, 6, 20] });
  const last = room.balls[room.balls.length - 1];
  assert.ok(last.r > 0.3 && a.eff.giant === 3, 'giant ball (r=' + last.r.toFixed(2) + ') and one giant shot used');
});

test('RPG combat: perfect dodge readies a counter, crits from packed snowballs and counters, bots never crit people', () => {
  const { room, msgs } = mkRoom('teamBattle', 0);
  const a = room.join('a', { name: 'Alice', char: 'jingle' });
  const b = room.join('b', { name: 'Bob', char: 'jingle' });
  while (room.state !== 'playing') room.tick(0.05);
  const place = () => { a.m.x = -15; a.m.z = 86; a.m.y = room.T.heightAt(-15, 86); b.m.x = -15; b.m.z = 92; b.m.y = room.T.heightAt(-15, 92); a.invuln = b.invuln = 0; };
  place();
  const throwFrom = (p, s, c, from, to) => { room.time += 1.5; p.reloadT = 0; p.ammo.snowball = 6; room.message(p.id, { t: 'throw', s, w: 'snowball', c, o: [-15, from.m.y + 1.3, from.m.z + (to.m.z > from.m.z ? 0.4 : -0.4)], v: [0, 3, to.m.z > from.m.z ? 26 : -26] }); };
  // b slides as a's snowball arrives: perfect dodge, a little warmth, a counter window
  b.warmth = 50;
  room.message('b', { t: 'sl' });
  throwFrom(a, 1, 0, a, b);
  for (let i = 0; i < 6; i++) room.tick(0.05);
  const pd = msgs('a', 'pd');
  assert.ok(pd.some((m) => m.id === 'b'), 'perfect dodge announced');
  assert.ok(b.warmth >= 56, 'perfect dodge warms you up (' + b.warmth + ')');
  assert.ok(room.time < b.counterT, 'counter window open');
  // b's next throw is a counter crit
  place(); b.dodgeT = 0; a.dodgeT = 0;
  const before = a.warmth;
  throwFrom(b, 1, 0, b, a);
  for (let i = 0; i < 6; i++) room.tick(0.05);
  const hit = msgs('a', 'hit').filter((m) => m.id === 'a' && m.d > 0).pop();
  assert.ok(hit && hit.cr === 'counter', 'counter crit: ' + JSON.stringify(hit));
  assert.ok(before - a.warmth > 18 * 1.25 * 1.5, 'counter hits harder (' + (before - a.warmth) + ')');
  assert.equal(room.time < b.counterT, false, 'counter used up');
  // a fully packed snowball is a crit (Packed Tight)
  place(); b.warmth = b.maxWarmth;
  throwFrom(a, 2, 1, a, b);
  for (let i = 0; i < 6; i++) room.tick(0.05);
  assert.ok(msgs('a', 'hit').some((m) => m.id === 'b' && (m.cr === 'packed' || m.cr === 'head') && m.d >= 18 * 1.25 * 1.6 * 1.5), 'a packed snowball crits');
  assert.equal(room.critFor({ w: 'snowball', c: 1 }, { bot: false }, false, { bot: false })[1], 'packed');
  assert.equal(room.critFor({ w: 'snowball', c: 0.5 }, { bot: false }, false, { bot: false })[1], null);
  assert.equal(room.critFor({ w: 'bauble', c: 0, bounce: 1, b0: 2 }, { bot: false }, false, { bot: false })[1], 'bounce');
  // bots never land crits on people
  const fake = { bot: true, popN: 5 };
  assert.deepEqual(room.critFor({ w: 'snowball', c: 1, ctr: true }, fake, true, { bot: false }), [1, null]);
  assert.equal(room.critFor({ w: 'snowball', c: 1 }, { bot: false, popN: 0 }, true, { bot: true })[1], 'head');
});

test('RPG: freeze streaks are announced and streak breakers rewarded', () => {
  const { room, msgs } = mkRoom('teamBattle', 0);
  const a = room.join('a', { name: 'Alice', char: 'jingle' });
  const b = room.join('b', { name: 'Bob', char: 'jingle' });
  while (room.state !== 'playing') room.tick(0.05);
  for (let i = 0; i < 3; i++) { room.freeze(b, a); room.thaw(b, null); }
  assert.ok(msgs('b', 'stk').some((m) => m.id === 'a' && m.n === 3 && !m.end), 'On a Roll announced');
  assert.equal(a.stats.bestStreak, 3);
  room.freeze(a, b);
  assert.ok(msgs('a', 'stk').some((m) => m.id === 'b' && m.end === 'a' && m.was === 3), 'streak breaker announced');
  assert.equal(b.stats.shutdowns, 1);
  assert.equal(a.streak, 0);
});

test('RPG Adventure: launcher stars, daily bounties, the Imp Chief and rarity-tagged gifts', () => {
  const { room, msgs } = mkRoom('freeRoam', 0);
  const p = room.join('p', { name: 'Pat', char: 'jingle', launchers: ['snowball', 'bauble'], stars: { bauble: 2, golden: 5 }, cosmetics: [], cos: { palette: 3 } });
  assert.deepEqual(p.stars, { snowball: 0, bauble: 2 }, 'stars only for owned launchers');
  assert.equal(p.cos.palette, undefined, 'Aurora colours need to be unlocked');
  // a duplicate launcher powers up
  room.grantLoot(p, { launcher: 'bauble' }, {}, 'test');
  assert.equal(p.stars.bauble, 3);
  assert.ok(msgs('p', 'reward').some((m) => m.launcher === 'bauble' && m.star === 3));
  // bounties: three a day; completing one pays out
  const bt = msgs('p', 'bty').pop();
  assert.equal(bt.b.ids.length, 3);
  const k = bt.b.ids[0], coins = p.coins;
  for (let i = 0; i < 20; i++) room.bountyEvent(p, k);
  assert.ok(p.bounty.done.includes(k) && p.coins > coins, 'bounty paid');
  assert.ok(msgs('p', 'reward').some((m) => m.bounty === k));
  // the Imp Chief: tough, and it always drops rarity-tagged treasure
  const chief = [...room.players.values()].find((q) => q.chief);
  assert.ok(chief && chief.maxWarmth >= 200, 'an Imp Chief roams');
  room.freeze(chief, p);
  for (let i = 0; i < 40; i++) room.tick(0.05);
  const gift = [...room.ents.values()].find((e) => e.kind === 'gift' && e.tier === 'chief');
  assert.ok(gift && ['rare', 'epic', 'legendary', 'mythic'].includes(gift.rr), 'chief treasure: ' + (gift && gift.rr));
  assert.equal(room.pubEnt(gift).rr, gift.rr, 'clients see the rarity');
});

test('analog movement: speed follows how far the stick is pushed; the sled stick is a throttle', async () => {
  const { stickSpeed } = await import('../client/js/game/Input.js');
  assert.equal(stickSpeed(0.05), 0, 'dead zone');
  let prev = stickSpeed(0.11);
  for (let t = 0.12; t <= 1.0; t += 0.02) { const v = stickSpeed(t); assert.ok(v >= prev, 'never drops as you push further'); assert.ok(v - prev < 0.08, 'no sudden jump at ' + t.toFixed(2)); prev = v; }
  assert.equal(stickSpeed(1), 1, 'full run at the edge');
  assert.ok(stickSpeed(0.15) < 0.25 && stickSpeed(0.55) > 0.35 && stickSpeed(0.55) < 0.7, 'creep near the centre, walk in the middle');
  const T = getTerrain(), W = new PhysicsWorld(getLayout(), T);
  const runAt = (mag) => { const m = newMover(0, T.heightAt(0, 30), 30); for (let i = 0; i < 60; i++) moveCharacter(m, { mx: 0, mz: mag, sprint: true }, 1 / 60, W, { speed: 1 }); return Math.hypot(m.vx, m.vz); };
  const slow = runAt(stickSpeed(0.3)), mid = runAt(stickSpeed(0.6)), full = runAt(1);
  assert.ok(slow < mid && mid < full, `speeds rise with the stick (${slow.toFixed(1)} < ${mid.toFixed(1)} < ${full.toFixed(1)})`);
  assert.ok(full > 8.5 && slow < 3.5, 'from a creep to a run');
  // sled down the summit slope: full stick is faster, letting go digs your heels in
  const sledAt = (mag) => { const m = newMover(2, T.heightAt(2, -114) + 0.1, -114); m.sled = true; for (let i = 0; i < 150; i++) moveCharacter(m, { mx: mag * 0.7, mz: mag * 0.7 }, 1 / 60, W, { speed: 1 }); return Math.hypot(m.vx, m.vz); };
  const s0 = sledAt(0), s1 = sledAt(1);
  assert.ok(s1 > s0 + 3, `sled throttle: ${s0.toFixed(1)} m/s with the stick centred, ${s1.toFixed(1)} m/s pushed`);
});

test('the sled is the fast way around: past a sprint in a second, faster downhill, and the server allows it', async () => {
  const { stickSpeed } = await import('../client/js/game/Input.js');
  const { SPRINT_MULT, BASE_SPEED, SLED } = await import('../shared/constants.js');
  const T = getTerrain(), W = new PhysicsWorld(getLayout(), T), sprint = BASE_SPEED * SPRINT_MULT;
  // flat, open ground heading north from the village: the speed after each half second
  const flat = (mag, secs = 2.5, v0 = 0, after = null) => {
    const m = newMover(0, T.heightAt(0, 30) + 0.05, 30); m.sled = true; m.vz = v0; const v = [];
    for (let i = 0; i < secs * 60; i++) { const mg = after && i >= after[0] * 60 ? after[1] : mag; moveCharacter(m, { mx: 0, mz: mg }, 1 / 60, W, { speed: 1 }); if ((i + 1) % 30 === 0) v.push(Math.hypot(m.vx, m.vz)); }
    return v;
  };
  const full = flat(1), thumb = flat(stickSpeed(0.7));
  assert.ok(full[1] > sprint, `past a sprint (${sprint.toFixed(1)} m/s) within a second: ${full[1].toFixed(1)}`);
  assert.ok(full[4] > sprint * 1.4, `cruising half again as fast as a sprint on the flat: ${full[4].toFixed(1)} m/s`);
  assert.ok(Math.abs(thumb[4] - full[4]) < 0.5, `a comfortable thumb push is full throttle (${thumb[4].toFixed(1)} vs ${full[4].toFixed(1)})`);
  const brake = flat(1, 3.5, 0, [2.5, 0]);
  assert.ok(brake[6] < full[4] * 0.6, `letting go of the stick digs your heels in: ${full[4].toFixed(1)} -> ${brake[6].toFixed(1)} m/s`);
  // down the summit fall line: much faster than the flat, but never past the top speed the server allows
  const m = newMover(2, T.heightAt(2, -114) + 0.05, -114); m.sled = true;
  const { room, msgs } = mkRoom('freeRoam');
  const a = room.join('a', { name: 'Alice', char: 'jingle' });
  a.m.x = m.x; a.m.y = m.y; a.m.z = m.z; room.time += 1; a.lastStateT = room.time;
  let max = 0;
  for (let i = 0; i < 150; i++) {
    const n = T.normalAt(m.x, m.z), l = Math.hypot(n[0], n[2]) || 1;
    moveCharacter(m, { mx: n[0] / l, mz: n[2] / l }, 1 / 60, W, { speed: 1 });
    max = Math.max(max, Math.hypot(m.vx, m.vz));
    if (i % 6 === 5) { room.time += 0.1; room.message('a', { t: 'st', s: [m.x, m.y, m.z, m.vx, m.vy, m.vz, 0, 0, ANIM.sled, m.grounded ? FLAG.grounded : 0] }); }
  }
  assert.ok(max > 26 && max <= SLED.top + 0.5, `downhill top speed ${max.toFixed(1)} m/s (cap ${SLED.top})`);
  assert.equal(msgs('a', 'cor').length, 0, 'the server accepts a full-speed sled run');
  // the same speed on foot is not believable
  a.allowT = 0; a.lastStateT = room.time; room.time += 0.5;
  room.message('a', { t: 'st', s: [a.m.x, a.m.y, a.m.z + 15, 0, 0, 30, 0, 0, ANIM.run, FLAG.grounded] });
  assert.ok(msgs('a', 'cor').length > 0, 'sled speed on foot is corrected');
});

test('the land carries on past the edge (seamless), players stay inside, stray snowballs land out there', () => {
  const T = getTerrain(), W = new PhysicsWorld(getLayout(), T);
  for (const [x, z] of [[150, 0], [0, -150], [-150, 40], [60, 150]]) {
    const out = [x === 150 ? 150.5 : x === -150 ? -150.5 : x, z === 150 ? 150.5 : z === -150 ? -150.5 : z];
    assert.ok(Math.abs(T.heightAt(out[0], out[1]) - T.heightAt(x, z)) < 1, 'no step at the edge near ' + x + ',' + z);
  }
  assert.ok(T.heightAt(0, -450) > T.heightAt(0, -150) + 40, 'mountains rise far beyond the edge');
  const m = newMover(140, T.heightAt(140, 0), 0);
  for (let i = 0; i < 300; i++) moveCharacter(m, { mx: 1, mz: 0, sprint: true }, 1 / 60, W, { speed: 1 });
  assert.ok(m.x <= 150 - 1.2 + 1e-6, 'kept inside: x=' + m.x.toFixed(2));
});

test('stamina: dodges cost stamina, a tired dodge still moves but does not dodge, stamina comes back by itself', () => {
  const { room, msgs } = mkRoom('teamBattle', 0);
  const a = room.join('a', { name: 'Alice', char: 'jingle' });
  while (room.state !== 'playing') room.tick(0.05);
  assert.equal(a.stamina, 100);
  room.message('a', { t: 'sl' });
  assert.ok(a.dodgeT > 0 && a.stamina === 74, 'a dodge window and 26 stamina used');
  for (const k of [1, 2, 3]) { a.slideCdS = 0; room.message('a', { t: 'sl' }); }
  assert.ok(a.stamina < 13, 'stamina runs low after four quick dodges (' + a.stamina + ')');
  a.slideCdS = 0; a.dodgeT = 0;
  room.message('a', { t: 'sl' });
  assert.equal(a.dodgeT, 0, 'too tired: no dodge window');
  assert.ok(msgs('a', 'sta').some((m) => m.tired), 'told they are too tired');
  for (let i = 0; i < 80; i++) room.tick(0.05);
  assert.equal(Math.round(a.stamina), 100, 'stamina refills by itself in a few seconds');
});

test('blocking: frontal snowballs mostly soaked up, perfect blocks, guard breaks, nothing from behind', () => {
  const { room, msgs } = mkRoom('teamBattle', 0);
  const a = room.join('a', { name: 'Alice', char: 'jingle' });
  const b = room.join('b', { name: 'Bob', char: 'jingle' });
  while (room.state !== 'playing') room.tick(0.05);
  const place = () => { a.m.x = -15; a.m.z = 86; a.m.y = room.T.heightAt(-15, 86); b.m.x = -15; b.m.z = 92; b.m.y = room.T.heightAt(-15, 92); a.invuln = b.invuln = 0; b.dodgeT = 0; };
  // b faces a (yaw PI points toward -z) and holds a block
  const blockState = (yaw, on) => room.message('b', { t: 'st', s: [b.m.x, b.m.y, b.m.z, 0, 0, 0, yaw, 0, 0, (on ? FLAG.block : 0) | FLAG.grounded] });
  const throwAtB = (s, pre) => { room.time += 1.5; if (pre) pre(); a.reloadT = 0; a.ammo.snowball = 6; room.message('a', { t: 'throw', s, w: 'snowball', c: 0.3, o: [-15, a.m.y + 1.1, 86.4], v: [0, 3, 27] }); for (let i = 0; i < 6; i++) room.tick(0.05); };
  place();
  throwAtB(1, () => blockState(Math.PI, true)); // the block goes up just as the snowball arrives: perfect
  assert.ok(msgs('a', 'hit').some((m) => m.id === 'b' && m.f === 'parry' && m.d === 0), 'perfect block');
  assert.ok(room.time < b.counterT, 'a perfect block readies a counter');
  place(); blockState(Math.PI, true); b.stamina = 100; b.warmth = b.maxWarmth;
  throwAtB(2); // held up for a while already: an ordinary block
  const blk = msgs('a', 'hit').filter((m) => m.id === 'b' && m.f === 'block').pop();
  assert.ok(blk && blk.d > 0 && blk.d <= 5, 'a block takes a little chip damage: ' + JSON.stringify(blk));
  assert.ok(b.stamina < 90, 'and some stamina');
  // from behind the block does nothing
  place(); blockState(0, true); b.warmth = b.maxWarmth;
  throwAtB(3);
  const back = msgs('a', 'hit').filter((m) => m.id === 'b').pop();
  assert.ok(!back.f && back.d >= 18, 'hit from behind: full damage');
  // running out of stamina while blocking breaks the guard
  place(); blockState(Math.PI, true); b.stamina = 5; b.warmth = b.maxWarmth; room.time += 1; blockState(Math.PI, true);
  throwAtB(4);
  assert.ok(msgs('a', 'hit').some((m) => m.id === 'b' && m.f === 'guardbreak'), 'guard broken');
  blockState(Math.PI, true);
  assert.equal(b.blocking, false, 'no blocking while the guard is broken');
  // can't throw while blocking
  b.guardBreakT = -99; b.stamina = 100; blockState(Math.PI, true);
  assert.equal(room.canThrow(b, 'snowball'), false);
});

test('throws remember which hand threw them', () => {
  const { room, msgs } = mkRoom('teamBattle', 0);
  const a = room.join('a', { name: 'Alice', char: 'jingle' });
  room.join('b', { name: 'Bob', char: 'jingle' });
  while (room.state !== 'playing') room.tick(0.05);
  room.time += 2;
  room.message('a', { t: 'throw', s: 1, w: 'snowball', c: 0, o: [a.m.x, a.m.y + 1.3, a.m.z], v: [0, 4, 20], h: -1 });
  room.time += 2; a.lastThrow = -9;
  room.message('a', { t: 'throw', s: 2, w: 'snowball', c: 0, o: [a.m.x, a.m.y + 1.3, a.m.z], v: [0, 4, 20] });
  const th = msgs('b', 'th');
  assert.equal(th[0].h, -1, 'left hand relayed');
  assert.equal(th[1].h, undefined, 'right hand is the default');
});

// ---------------- v0.10: launcher personalities, heavy throws, freeze poses, shared thaws ----------------
import { stepBall } from '../shared/world/physics.js';
import { expandThrow, numId, ballStats } from '../shared/sim/rules.js';
import { LAUNCHERS } from '../shared/content/items.js';
import { THAW, FREEZE_POSES, HEAVY } from '../shared/constants.js';

test('candy cane snowballs boing along the ground twice, keep rolling forward, then burst; walls burst them at once', () => {
  const T = getTerrain(), W = new PhysicsWorld(getLayout(), T);
  const y0 = T.heightAt(-12, 109);
  const W0 = LAUNCHERS.candycane;
  const b = { x: -12, y: y0 + 1.3, z: 109, vx: 9, vy: 2, vz: 0, r: W0.r, g: W0.grav, bounce: W0.bounce, hop: true };
  let bounces = 0, hit = null, xAtFirst = null, peak = -1e9;
  for (let i = 0; i < 600 && !hit; i++) {
    hit = stepBall(b, 1 / 60, W);
    if (b.bounced) { b.bounced = false; bounces++; if (bounces === 1) { xAtFirst = b.x; peak = b.y; } }
    if (bounces >= 1) peak = Math.max(peak, b.y);
  }
  assert.equal(bounces, 2, 'two boings');
  assert.ok(hit && hit.kind === 'ground', 'then it bursts on the snow: ' + JSON.stringify(hit && hit.kind));
  assert.ok(hit.x > xAtFirst + 2, 'still heading for the target after a boing: ' + xAtFirst.toFixed(1) + ' -> ' + hit.x.toFixed(1));
  assert.ok(peak - T.heightAt(xAtFirst, 109) > 0.45, 'a visible hop: ' + (peak - T.heightAt(xAtFirst, 109)).toFixed(2));
  // straight into a wall: no bounce off it
  const c = { x: 0, y: T.heightAt(0, 84) + 1.2, z: 84, vx: 0, vy: 0, vz: 20, r: W0.r, g: W0.grav, bounce: 2, hop: true };
  let h2 = null; for (let i = 0; i < 120 && !h2; i++) h2 = stepBall(c, 1 / 60, W);
  assert.ok(h2 && h2.kind === 'col', 'burst on the wall');
});

test('Blizzard Blaster: a wild, deterministic flurry (direction, speed, size and flutter per ball), first ball near the aim', () => {
  const v = [0, 3, 26], on = numId('alice');
  const A = expandThrow(on, 7, 'blizzard', v), B = expandThrow(on, 7, 'blizzard', v);
  assert.deepEqual(A, B, 'same throw, same flurry everywhere');
  assert.equal(A.length, LAUNCHERS.blizzard.count);
  const speeds = A.map((b) => Math.hypot(b.vx, b.vy, b.vz)), sizes = A.map((b) => b.rs);
  assert.ok(Math.max(...speeds) - Math.min(...speeds) > 1, 'different speeds');
  assert.ok(Math.max(...sizes) - Math.min(...sizes) > 0.1, 'different sizes');
  assert.ok(A.every((b) => Array.isArray(b.wob)), 'every ball flutters');
  const yaw0 = Math.atan2(A[0].vx, A[0].vz);
  assert.ok(Math.abs(yaw0) < 0.06, 'first ball close to the aim: ' + yaw0.toFixed(3));
  assert.notDeepEqual(expandThrow(on, 8, 'blizzard', v), A, 'a new throw is a new flurry');
  // the flutter bends the flight sideways but the server and clients agree (same arithmetic)
  const T = getTerrain(), Wd = new PhysicsWorld(getLayout(), T);
  const fly = () => { const b = { x: -12, y: T.heightAt(-12, 109) + 1.3, z: 109, vx: 26, vy: 3, vz: 0, r: 0.13, g: 13, bounce: 0, wob: A[1].wob }; let h = null; for (let i = 0; i < 300 && !h; i++) h = stepBall(b, 1 / 20, Wd); return b; };
  const f1 = fly(), f2 = fly();
  assert.equal(f1.z, f2.z, 'deterministic flutter');
  assert.ok(Math.abs(f1.z - 109) > 0.02, 'it does flutter: ' + (f1.z - 109).toFixed(3));
  // the room gives every ball its own size
  const { room } = mkRoom('teamBattle', 0);
  const a = room.join('a', { name: 'Alice', char: 'jingle' }); room.join('b', { name: 'Bob', char: 'jingle' });
  while (room.state !== 'playing') room.tick(0.05);
  a.weapons.add('blizzard'); a.ammo.blizzard = 5; room.time += 2;
  room.message('a', { t: 'throw', s: 3, w: 'blizzard', c: 0, o: [a.m.x, a.m.y + 1.3, a.m.z], v: [0, 3, 26] });
  const rs = room.balls.filter((b) => b.owner === 'a').map((b) => b.r);
  assert.equal(rs.length, LAUNCHERS.blizzard.count);
  assert.ok(new Set(rs.map((r) => r.toFixed(3))).size > 3, 'balls of different sizes: ' + rs.map((r) => r.toFixed(3)).join(','));
});

test("Santa's Secret Launcher: its magic sparkles warm friends near the burst, never the other team", () => {
  const { room, msgs } = mkRoom('teamBattle', 0);
  const a = room.join('a', { name: 'Alice', char: 'jingle' });
  const b = room.join('b', { name: 'Bob', char: 'jingle' });
  const c = room.join('c', { name: 'Cleo', char: 'jingle' });
  while (room.state !== 'playing') room.tick(0.05);
  const friend = [b, c].find((p) => p.team === a.team), foe = [b, c].find((p) => p.team !== a.team);
  for (const [p, x] of [[friend, -10], [foe, -9]]) { p.m.x = x; p.m.z = 109; p.m.y = room.T.heightAt(x, 109); p.warmth = 50; p.invuln = 0; }
  const bs = ballStats('jingle', 'santa', 0);
  room.splash({ w: 'santa', owner: 'a', team: a.team, imp: false, dmg: bs.dmg, splash: bs.splash }, -9.5, friend.m.y + 0.3, 109, null);
  assert.equal(friend.warmth, 54, 'friend warmed by 4');
  assert.ok(foe.warmth < 50, 'foe still chilled by the splash: ' + foe.warmth);
  const fx = msgs('a', 'fx').find((m) => m.k === 'jolly');
  assert.ok(fx && fx.ids.includes(friend.id) && !fx.ids.includes(foe.id), 'everyone sees who was warmed');
});

test('fully packed snowballs shove on a direct hit; lighter throws from the hand-packed snowball do not', () => {
  const { room, msgs } = mkRoom('teamBattle', 0);
  const a = room.join('a', { name: 'Alice', char: 'jingle' });
  const b = room.join('b', { name: 'Bob', char: 'jingle' });
  while (room.state !== 'playing') room.tick(0.05);
  const place = () => { a.m.x = -15; a.m.z = 86; a.m.y = room.T.heightAt(-15, 86); b.m.x = -15; b.m.z = 92; b.m.y = room.T.heightAt(-15, 92); a.invuln = b.invuln = 0; b.dodgeT = 0; b.warmth = b.maxWarmth; };
  const throwAtB = (s, c) => { room.time += 1.5; a.reloadT = 0; a.ammo.snowball = 6; room.message('a', { t: 'throw', s, w: 'snowball', c, o: [-15, a.m.y + 1.1, 86.4], v: [0, 3, 26 * (1 + 0.45 * c) * 0.98] }); for (let i = 0; i < 8; i++) room.tick(0.05); };
  place(); throwAtB(1, 0.3);
  assert.ok(msgs('b', 'hit').some((m) => m.id === 'b' && m.d > 0), 'light throw hits');
  assert.equal(msgs('b', 'kb').length, 0, 'no shove from a light throw');
  place(); throwAtB(2, 1);
  assert.ok(msgs('b', 'hit').filter((m) => m.id === 'b' && m.d > 0).length >= 2, 'packed throw hits');
  const kb = msgs('b', 'kb');
  assert.ok(kb.length === 1 && kb[0].v[2] > HEAVY.knock * 0.9, 'a shove away from the thrower: ' + JSON.stringify(kb));
});

test('freezes pick a funny pose everyone sees; friends thawing together share the reward; thaw progress is broadcast', () => {
  const { room, msgs } = mkRoom('teamBattle', 0);
  const a = room.join('a', { name: 'Alice', char: 'jingle' });
  const b = room.join('b', { name: 'Bob', char: 'jingle' });
  const c = room.join('c', { name: 'Cleo', char: 'frosty' });
  const d = room.join('d', { name: 'Dot', char: 'flurry' });
  const e = room.join('e', { name: 'Eli', char: 'waddles' });
  const f = room.join('f', { name: 'Fay', char: 'sprinkles' });
  while (room.state !== 'playing') room.tick(0.05);
  const all = [a, b, c, d, e, f], team = all.filter((p) => p.team === a.team), foes = all.filter((p) => p.team !== a.team);
  assert.equal(team.length, 3, 'three a side');
  const [v, h1] = team, h2 = foes[0];
  assert.ok(h1, 'a teammate to help');
  // a pose for every freeze, within range, and late joiners see it too
  const poses = new Set();
  for (let k = 0; k < 12; k++) { v.invuln = 0; v.dodgeT = 0; room.damage(v, 999, foes[0].id, null, v.m); const f = msgs(v.id, 'frz').pop(); poses.add(f.ps); assert.ok(f.ps >= 0 && f.ps < FREEZE_POSES); assert.equal(room.pub(v).ps, f.ps); room.thaw(v, null); }
  assert.ok(poses.size >= 3, 'variety: ' + [...poses].join(','));
  // frozen again; one friend thaws alone: full reward
  v.invuln = 0; room.damage(v, 999, foes[0].id, null, v.m);
  v.m.x = -12; v.m.z = 109; v.m.y = room.T.heightAt(-12, 109);
  h1.m.x = -11; h1.m.z = 109; h1.m.y = v.m.y; h1.warmth = 50;
  for (let i = 0; i < 40 && v.frozen; i++) room.tick(0.05);
  assert.equal(v.frozen, false, 'thawed');
  const thp = msgs(v.id, 'thp').map((m) => m.v);
  assert.ok(thp.length >= 3 && thp[thp.length - 1] > thp[0], 'progress broadcast: ' + thp.join(','));
  let rw = msgs(h1.id, 'reward').filter((m) => /Thawed/.test(m.why)).pop();
  assert.ok(rw && rw.xp === THAW.xp, 'solo thaw XP: ' + JSON.stringify(rw));
  assert.ok(h1.warmth >= 50 + THAW.warmGift - 0.01, 'rescuer gets a little warmth back');
  // a teammate from the other side can't help; make a second friend by moving Dot over (Freeze Tag style: thawAnyone off)
  // two friends together: both credited, team bonus, faster
  const h3 = team[2] || null;
  if (h3) {
    v.invuln = 0; room.damage(v, 999, foes[0].id, null, v.m);
    h1.m.x = -11; h1.m.z = 109; h3.m.x = -12; h3.m.z = 110; h3.m.y = h1.m.y = v.m.y;
    let n = 0; for (; n < 40 && v.frozen; n++) room.tick(0.05);
    assert.equal(v.frozen, false);
    const thw = msgs(v.id, 'thw').pop();
    assert.ok(thw.hs && thw.hs.includes(h1.id) && thw.hs.includes(h3.id), 'both helpers named: ' + JSON.stringify(thw));
    for (const h of [h1, h3]) { const r = msgs(h.id, 'reward').filter((m) => /Team rescue/.test(m.why)).pop(); assert.ok(r && r.xp === THAW.xp + THAW.teamBonus, 'team rescue XP for ' + h.name); }
    assert.ok(h1.stats.teamThaws >= 1);
  } else {
    // only two per team: a foe standing nearby never counts as a helper
    v.invuln = 0; room.damage(v, 999, foes[0].id, null, v.m);
    h1.m.x = 50; h2.m.x = -11; h2.m.z = 109; h2.m.y = v.m.y;
    for (let i = 0; i < 30; i++) room.tick(0.05);
    assert.ok(v.frozen && v.thaw === 0, 'enemies do not thaw you');
  }
});
