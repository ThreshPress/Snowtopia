// Delves (v0.22): the Icebound Workshop under Santa's Toy Works and its boss, Jack Frost (npm test).
import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../shared/sim/Room.js';
import { getTerrain } from '../shared/world/terrain.js';
import { getLayout } from '../shared/world/layout.js';
import { PhysicsWorld, newMover, moveCharacter } from '../shared/world/physics.js';
import { DELVES, POCKET_Y, POCKET_MIN_Y, delveAt, dw, roomOf, ownDelveTiles, deepestZ } from '../shared/world/delves.js';
import { BOSS } from '../shared/sim/delve.js';
import { QUESTS } from '../shared/content/quests.js';
import { CHARACTERS, PLAYABLE } from '../shared/content/characters.js';
import { LAUNCHERS, COSMETICS } from '../shared/content/items.js';
import { rng } from '../shared/math.js';

const D = DELVES.workshop;
function mkRoom(o = {}) {
  const inbox = [];
  const room = new Room({ mode: 'freeRoam', bots: 0, send: (to, m) => inbox.push({ to, m: JSON.parse(JSON.stringify(m)) }), rand: rng(7), ...o });
  return { room, inbox, msgs: (to, t) => inbox.filter((x) => x.to === to && (!t || x.m.t === t)).map((x) => x.m), clear: () => { inbox.length = 0; } };
}
const put = (p, x, y, z) => { p.m = newMover(x, y, z); };
const putL = (p, lx, lz, ly = 0.02) => { const [x, y, z] = dw(D, lx, ly, lz); put(p, x, y, z); };
// a player who has done the welcome quest and taken Tinsel's
function questReady(room, id = 'a', name = 'Alice') {
  const p = room.join(id, { name, char: 'jingle' });
  p.quests.welcome = { step: 3, n: 0, done: true, got: [] };
  const t = room.L.npcs.find((n) => n.id === 'tinsel');
  put(p, t.x + 1.2, t.y, t.z);
  room.message(id, { t: 'talk', npc: 'tinsel' });
  room.message(id, { t: 'accept', q: 'icebound' });
  return p;
}
const atDoor = (room, p) => { const d = room.L.delves.workshop.door; put(p, d.out[0], d.out[1], d.out[2]); };
const enter = (room, p) => { atDoor(room, p); room.message(p.id, { t: 'dlv', a: 'enter', d: 'workshop' }); };
const delveImps = (room) => [...room.players.values()].filter((q) => q.imp && q.home && q.home.delve === 'workshop' && !q.boss);
const freezeAll = (room, list) => { for (const q of list) { q.invuln = 0; room.damage(q, 999, 'a', null, { x: q.m.x, y: q.m.y + 1, z: q.m.z }); } room.time += 2; for (let i = 0; i < 3; i++) room.tick(0.05); };
const st = (room) => room.delve.st.workshop;
function openAll(room) {
  freezeAll(room, delveImps(room));
  const c = room.world.query(...dw(D, D.cannon.x, 0, D.cannon.z).filter((_, i) => i !== 1), 1, []).find((q) => q.dtarget === 'cannon');
  for (let i = 0; i < 12; i++) room.ballHitsCollider({ owner: 'a', w: 'snowball' }, c);
  for (let i = 0; i < D.boilers.length; i++) { const b = D.boilers[i]; putL(room.players.get('a'), b.x + 0.2, b.z + b.r + 0.6); room.message('a', { t: 'dlv', a: 'boiler', i }); }
}

test('the Icebound Workshop: rooms in a pocket far above the world, a door in the Toy Works, a quest from Tinsel', () => {
  const L = getLayout(), T = getTerrain();
  assert.ok(POCKET_Y - 60 > 950, 'out past the camera\'s far plane from anywhere on the ground');
  for (const r of D.rooms) for (const [lx, lz] of [[r.x0, r.z0], [r.x1, r.z1]]) { const [x, , z] = dw(D, lx, 0, lz); assert.ok(Math.abs(x) < 148 && Math.abs(z) < 148, 'inside the world\'s bounds'); }
  // every room is an interior (no snow, a ceiling for the camera, a name), its colliders are tagged
  const ins = L.interiors.filter((i) => i.kind === 'delve' && i.delve === 'workshop');
  assert.equal(ins.length, D.rooms.length);
  for (const i of ins) assert.ok(i.name && i.y === POCKET_Y && i.h >= 5);
  assert.ok(L.colliders.filter((c) => c.delve === 'workshop').length > 100);
  for (const [id, g] of Object.entries(L.delves.workshop.gates)) assert.equal(g.id, 'dg_workshop_' + id);
  // the door is inside the Toy Works, on its floor
  const tw = L.props.find((p) => p.open === 'workshop'), door = L.delves.workshop.door;
  assert.ok(Math.abs(door.x - tw.x) < tw.w / 2 && Math.abs(door.z - tw.z) < tw.d / 2 && Math.abs(door.y - (T.heightAt(tw.x, tw.z) + 0.4)) < 0.05);
  // the cast is there, inside, and the quest hangs together
  for (const id of ['santa', 'mrsclaus', 'tinsel', 'nutmeg']) { const n = L.npcs.find((q) => q.id === id); assert.ok(n && Math.abs(n.y - door.y) < 0.01, id); }
  const Q = QUESTS.icebound;
  assert.equal(Q.giver, 'tinsel'); assert.equal(Q.steps[0].type, 'delve'); assert.equal(Q.steps[0].id, 'workshop'); assert.ok(COSMETICS[Q.reward.cosmetic]);
  assert.equal(D.quest, 'icebound');
  // Snowby (the playable snowman, still 'frosty' inside), and Jack is nobody's to pick
  assert.equal(CHARACTERS.frosty.name, 'Snowby');
  assert.ok(!PLAYABLE.includes('jack') && CHARACTERS.jack.hidden && LAUNCHERS.icicle.hidden);
});

test('in a delve you stand on its floors, its walls hold you in, the belts carry you and the gates block the way', () => {
  const T = getTerrain(), L = getLayout(), W = new PhysicsWorld(L, T);
  const [x0, y0, z0] = dw(D, 0, 0.02, 5);
  const m = newMover(x0, y0 + 0.5, z0);
  for (let i = 0; i < 60; i++) moveCharacter(m, { mx: 0, mz: 0 }, 1 / 60, W, { speed: 1 });
  assert.ok(m.grounded && Math.abs(m.y - POCKET_Y) < 0.01, 'standing on the floor at y ' + m.y.toFixed(2));
  assert.equal(m.surface, 'floor');
  // walk into each wall of each room: it stops you inside
  for (const r of D.rooms) {
    for (const [dx, dz, lx, lz] of [[1, 0, 0, (r.z0 + r.z1) / 2], [-1, 0, 0, (r.z0 + r.z1) / 2]]) {
      const [sx, sy, sz] = dw(D, lx, 0.02, lz + 0.7), w = newMover(sx, sy, sz);
      for (let i = 0; i < 240; i++) moveCharacter(w, { mx: dx, mz: dz }, 1 / 60, W, { speed: 1.3 });
      const at = delveAt(w.x, w.y, w.z);
      assert.ok(at && w.x - D.origin[0] > r.x0 - 0.01 && w.x - D.origin[0] < r.x1 + 0.01, r.id + ' wall');
    }
  }
  // the back wall and the stairs: can't leave by walking
  { const [sx, sy, sz] = dw(D, 2.6, 0.02, 4), w = newMover(sx, sy, sz); for (let i = 0; i < 240; i++) moveCharacter(w, { mx: 0, mz: -1 }, 1 / 60, W, { speed: 1.3 }); assert.ok(w.z - D.origin[2] > 0.2); }
  { const [sx, sy, sz] = dw(D, 0, 0.02, 4.5), w = newMover(sx, sy, sz); for (let i = 0; i < 240; i++) moveCharacter(w, { mx: 0, mz: -1 }, 1 / 60, W, { speed: 1.3 }); assert.ok(w.z - D.origin[2] > D.stair.d, 'the stairs are not climbable'); assert.ok(w.y < POCKET_Y + 0.6); }
  // the belts: the left one carries you in, the right one back out
  for (const c of D.conveyors) {
    const [sx, , sz] = dw(D, c.x, 0, 23), w = newMover(sx, POCKET_Y + c.h + 0.05, sz);
    for (let i = 0; i < 60; i++) moveCharacter(w, { mx: 0, mz: 0 }, 1 / 60, W, { speed: 1 });
    assert.ok(Math.sign(w.z - sz) === Math.sign(c.dir) && Math.abs(w.z - sz) > 3, 'belt at x ' + c.x + ' moved ' + (w.z - sz).toFixed(2));
  }
  // the first gate: shut, it stops you at the doorway; open, you walk through
  const gate = L.delves.workshop.gates.g1;
  const walk = () => { const [sx, sy, sz] = dw(D, 0, 0.02, 36), w = newMover(sx, sy, sz); for (let i = 0; i < 200; i++) moveCharacter(w, { mx: 0, mz: 1 }, 1 / 60, W, { speed: 1.3 }); return w.z - D.origin[2]; };
  W.addDynamic(gate);
  assert.ok(walk() < 38, 'blocked by the ice');
  W.removeDynamic(gate.id);
  assert.ok(walk() > 39, 'through once it melts');
});

test('the door only opens for those Tinsel sent (or who\'ve been before); it takes you down, the stairs bring you back', () => {
  const { room, msgs } = mkRoom();
  const b = room.join('b', { name: 'Bob', char: 'jingle' });
  enter(room, b);
  assert.ok(b.m.y < POCKET_MIN_Y, 'no quest: the door stays shut');
  assert.ok(msgs('b', 'toast').some((m) => /frozen shut/i.test(m.text)));
  const a = questReady(room);
  assert.ok(a.quests.icebound, 'took the quest');
  // from across the room: no
  put(a, 0, 0.8, -60); room.message('a', { t: 'dlv', a: 'enter', d: 'workshop' });
  assert.ok(a.m.y < POCKET_MIN_Y);
  enter(room, a);
  assert.ok(a.m.y > POCKET_MIN_Y && delveAt(a.m.x, a.m.y, a.m.z).room.id === 'stairs', 'down on the machine floor');
  const tp = msgs('a', 'tp').pop(); assert.ok(tp && tp.p[1] > POCKET_MIN_Y, 'told where they are now');
  assert.ok(msgs('a', 'dv').some((m) => m.d === 'workshop' && m.a === 1), 'and how the delve stands');
  room.tick(0.05);
  assert.equal(delveImps(room).length, D.imps.reduce((n, z) => n + z.n, 0), 'its Frost Imps woke up');
  assert.ok(delveImps(room).every((q) => q.name === (q.mob ? 'Cookie Knight' : 'Frost Imp') && delveAt(q.m.x, q.m.y, q.m.z)));
  // climbing out: only from the foot of the stairs
  putL(a, 0, 20); room.message('a', { t: 'dlv', a: 'exit' });
  assert.ok(a.m.y > POCKET_MIN_Y, 'not from the middle of the belts');
  putL(a, 0, D.exits[0].z + 0.5); room.message('a', { t: 'dlv', a: 'exit' });
  const d = room.L.delves.workshop.door;
  assert.ok(a.m.y < POCKET_MIN_Y && Math.hypot(a.m.x - d.out[0], a.m.z - d.out[2]) < 0.01, 'back in the Toy Works');
});

test('nobody walks between the ground and a delve except through the door, nor past a gate that is still shut', () => {
  const { room, msgs, clear } = mkRoom();
  const a = questReady(room);
  // standing on the ground under the delve, claiming to be up in it: corrected
  const [gx, , gz] = dw(D, 0, 0, 5);
  put(a, gx, room.T.heightAt(gx, gz), gz); clear();
  room.time += 0.2; room.message('a', { t: 'st', s: [gx, POCKET_Y, gz, 0, 0, 0, 0, 0, 0, 0] });
  assert.ok(a.m.y < POCKET_MIN_Y && msgs('a', 'cor').length, 'no climbing in by claim');
  enter(room, a); room.tick(0.05);
  // in the belt room, claiming to be in the wrapping room behind the ice: corrected; once it's melted, fine
  putL(a, 0, 36); clear();
  const [x1, y1, z1] = dw(D, 0, 0, 39);
  room.time += 0.4; room.message('a', { t: 'st', s: [x1, y1, z1, 0, 0, 0, 0, 0, 0, 0] });
  assert.ok(a.m.z - D.origin[2] < 37 && msgs('a', 'cor').length, 'not through the ice');
  assert.equal(deepestZ(D, {}), D.gates.g1.z - 0.2);
  freezeAll(room, delveImps(room).filter((q) => q.home.dz === 0));
  assert.ok(st(room).open.g1, 'the belt room\'s imps are frozen: the ice melts');
  clear(); room.time += 0.4; room.message('a', { t: 'st', s: [x1, y1, z1, 0, 0, 0, 0, 0, 0, 0] });
  assert.ok(Math.abs(a.m.z - z1) < 0.01 && !msgs('a', 'cor').length, 'through now');
  // and climbing out by claim: corrected too
  clear(); room.time += 0.4; room.message('a', { t: 'st', s: [x1, 0.8, z1, 0, 0, 0, 0, 0, 0, 0] });
  assert.ok(a.m.y > POCKET_MIN_Y && msgs('a', 'cor').length);
});

test('up in a delve the world\'s ground-level things leave you be: villages, campfires, treasure, chatty villagers, imps and bots', () => {
  const { room } = mkRoom({ bots: 0 });
  const a = questReady(room); enter(room, a); room.tick(0.05);
  // near() never matches something on the ground for someone in a pocket, even straight below them
  assert.equal(room.near(a, a.m.x, a.m.z, 5), false);
  assert.equal(room.near(a, a.m.x, a.m.z, 5, a.m.y), true);
  // a campfire straight below doesn't warm you; the hall's warm vents do
  const fire = room.L.stations[0];
  put(a, fire.x, POCKET_Y, fire.z); a.warmth = 10; a.lastHit = -99; room.tick(0.5);
  assert.ok(a.warmth < 20, 'no campfire up here');
  const v = D.vents[0]; putL(a, v.x, v.z); a.warmth = 10; a.lastHit = -99;
  for (let i = 0; i < 10; i++) room.tick(0.1);
  assert.ok(a.warmth > 20, 'the vents warm you');
  // the world's imps don't chase someone up there, and the delve's imps don't chase people on the ground
  const imp = delveImps(room)[0];
  assert.ok(Math.abs(imp.m.y - a.m.y) < 20);
  const g = room.join('g', { name: 'Gwen', char: 'jingle' });
  put(g, imp.m.x, room.T.heightAt(imp.m.x, imp.m.z), imp.m.z); room.tick(0.6);
  assert.notEqual(imp.brain.target, 'g', 'a Frost Imp ignores someone far below');
  // building is off down here
  room.message('a', { t: 'build', k: 'block', x: a.m.x, y: a.m.y, z: a.m.z + 2, r: 0 });
  assert.ok(![...room.ents.values()].some((e) => e.kind === 'build'));
});

test('the Wrapping Room: snowballs thaw the ribbon cannon (people\'s, not imps\'), and it blasts the rolls away; the boilers open the hall', () => {
  const { room, msgs } = mkRoom();
  const a = questReady(room); enter(room, a); room.tick(0.05);
  freezeAll(room, delveImps(room));
  assert.ok(st(room).open.g1);
  const [cx, , cz] = dw(D, D.cannon.x, 0, D.cannon.z), c = room.world.query(cx, cz, 1, []).find((q) => q.dtarget === 'cannon');
  assert.ok(c, 'the cannon has a collider');
  room.ballHitsCollider({ owner: delveImps(room)[0]?.id || 'nobody', w: 'snowball' }, c);
  room.message('a', { t: 'dlv', a: 'enter', d: '__proto__' }); room.message('a', { t: 'dlv', a: 'enter', d: 'constructor' }); room.message('a', { t: 'dlv', a: 'boiler', i: 'x' }); room.message('a', { t: 'dlv' });
  assert.ok(a.m.y > POCKET_MIN_Y, 'nonsense intents are ignored');
  assert.equal(st(room).cannon, 0, 'imps don\'t thaw it');
  for (let i = 0; i < 9; i++) room.ballHitsCollider({ owner: 'a', w: 'snowball' }, c);
  assert.ok(st(room).cannon === 90 && !st(room).open.g2);
  room.ballHitsCollider({ owner: 'a', w: 'blower' }, c);
  assert.ok(st(room).cannon < 100, 'a puff of spray only thaws it a little');
  room.ballHitsCollider({ owner: 'a', w: 'cannon' }, c);
  assert.ok(st(room).open.g2, 'BOOM: the way to the Boiler Room is clear');
  assert.ok(msgs('a', 'dfx').some((m) => m.k === 'cannon') && msgs('a', 'dfx').some((m) => m.k === 'gate' && m.g === 'g2'));
  // the boilers: only up close, each once, all three open the hall
  room.message('a', { t: 'dlv', a: 'boiler', i: 0 });
  assert.ok(!st(room).boilers[0], 'not from the other end of the delve');
  D.boilers.forEach((b, i) => { putL(a, b.x + 0.2, b.z + b.r + 0.6); room.message('a', { t: 'dlv', a: 'boiler', i }); });
  room.message('a', { t: 'dlv', a: 'boiler', i: 1 });
  assert.ok(st(room).boilers.every(Boolean) && st(room).open.g3, 'all three lit: the hall\'s ice melts');
  assert.equal(msgs('a', 'dfx').filter((m) => m.k === 'boiler').length, 3);
});

test('Jack Frost: drops in, splits into ice copies, freezes the floor into a rink, and escapes when out-snowballed', () => {
  const { room, msgs } = mkRoom();
  const a = questReady(room); const b = questReady(room, 'b', 'Bob');
  enter(room, a); enter(room, b); room.tick(0.05);
  openAll(room);
  assert.ok(st(room).open.g3);
  // into the hall: he arrives (tougher with two of you), invulnerable for a moment while he drops in
  putL(a, 0, 84); putL(b, 2, 84); room.tick(0.05);
  const J = room.players.get(st(room).boss);
  assert.ok(J && J.boss === 'jack' && J.char === 'jack' && J.name === 'Jack Frost' && J.bot && J.imp);
  assert.equal(J.maxWarmth, BOSS.jack.warmth + BOSS.jack.perExtra);
  assert.ok(msgs('a', 'pj').some((m) => m.p.boss === 'jack'), 'everyone sees him');
  assert.ok(msgs('a', 'bsay').some((m) => m.k === 'intro'));
  room.damage(J, 50, 'a', null, { x: J.m.x, y: J.m.y + 1, z: J.m.z });
  assert.equal(J.warmth, J.maxWarmth, 'no hits while he drops in');
  for (let i = 0; i < 70; i++) room.tick(0.05);
  assert.ok(J.m.grounded && delveAt(J.m.x, J.m.y, J.m.z).room.id === 'hall', 'landed in the hall');
  // he skates and throws icicles at you
  const before = J.stats.throws;
  for (let i = 0; i < 80; i++) room.tick(0.05);
  assert.ok(J.stats.throws > before, 'threw at us');
  assert.ok(room.balls.some((q) => q.w === 'icicle' && q.owner === J.id) || J.stats.throws - before >= 2);
  // phase 2: two copies; a hit shatters one
  room.damage(J, J.maxWarmth * 0.36, 'a', null, { x: J.m.x, y: J.m.y + 1, z: J.m.z });
  room.tick(0.05);
  assert.equal(st(room).phase, 2);
  const copies = st(room).decoys.map((id) => room.players.get(id));
  assert.equal(copies.length, 2); assert.ok(copies.every((q) => q.decoy && q.boss === 'jack' && q.warmth === J.warmth && q.maxWarmth === J.maxWarmth), 'they look just like him, warmth and all');
  for (let i = 0; i < 100; i++) room.tick(0.05);
  assert.ok(copies.every((q) => !room.players.has(q.id) || Math.abs(q.warmth - J.warmth) < 0.01), 'and keep showing his warmth');
  copies[0].invuln = 0;
  room.damage(copies[0], 5, 'a', null, { x: copies[0].m.x, y: copies[0].m.y + 1, z: copies[0].m.z });
  assert.ok(!room.players.has(copies[0].id) && st(room).decoys.length === 1, 'shattered');
  assert.ok(room.players.has(J.id) && !J.frozen, 'the real one is fine');
  // phase 3: the rink (warm patches round the vents), no copies
  room.damage(J, J.warmth - J.maxWarmth * 0.3, 'a', null, { x: J.m.x, y: J.m.y + 1, z: J.m.z });
  room.tick(0.05);
  assert.equal(st(room).phase, 3); assert.equal(st(room).decoys.length, 0);
  const tiles = room.delve.tiles.workshop, iced = tiles.filter((t) => t.ice), v = D.vents[0];
  assert.ok(iced.length > tiles.length * 0.6, 'most of the floor froze');
  assert.ok(tiles.filter((t) => Math.hypot(t.x - D.origin[0] - v.x, t.z - D.origin[2] - v.z) < 1.5).every((t) => !t.ice), 'but not by the vents');
  assert.ok(getLayout().delves.workshop.tiles.every((t) => !t.ice), 'the shared layout\'s tiles never freeze (every Room has its own)');
  // walking onto the rink: you slide
  const [rx, ry, rz] = dw(D, 0, 0.02, 93); const m = newMover(rx, ry, rz);
  moveCharacter(m, { mx: 0, mz: 0 }, 1 / 60, room.world, { speed: 1 }); moveCharacter(m, { mx: 0, mz: 0 }, 1 / 60, room.world, { speed: 1 });
  assert.equal(m.surface, 'ice');
  // out-snowballed: he never freezes; he bows out, everyone inside gets the win, a scrap drops, the lift works
  a.stats.xp = 0;
  room.damage(J, 9999, 'a', null, { x: J.m.x, y: J.m.y + 1, z: J.m.z });
  assert.ok(!J.frozen && J.brain.escape && st(room).won, 'escaping');
  assert.ok(msgs('a', 'bsay').some((m) => m.k === 'beaten'));
  assert.ok(a.collected.has('delve_workshop') && b.collected.has('delve_workshop'));
  assert.ok(msgs('b', 'reward').some((m) => /Jack Frost/.test(m.why) && m.xp === 400 && m.coins === 80));
  assert.ok(tiles.every((t) => !t.ice), 'the floor thaws');
  const scrap = [...room.ents.values()].find((e) => e.kind === 'scrap');
  assert.ok(scrap && scrap.item === 1);
  assert.equal(a.quests.icebound.step, 1, 'quest: on to the scrap');
  for (let i = 0; i < 70; i++) room.tick(0.05);
  assert.ok(!room.players.has(J.id) && !st(room).boss, 'gone through the skylight');
  // the scrap: everyone who was there can pick it up once
  put(a, scrap.x, scrap.y - 1, scrap.z); room.message('a', { t: 'open', id: scrap.id });
  assert.ok(a.collected.has('scrap_1') && room.ents.has(scrap.id), 'Alice has it, and it\'s still there for Bob');
  assert.equal(a.quests.icebound.step, 2);
  put(b, scrap.x, scrap.y - 1, scrap.z); room.message('b', { t: 'open', id: scrap.id });
  assert.ok(b.collected.has('scrap_1'));
  // the lift out
  putL(a, D.lift[0], D.lift[1]); room.message('a', { t: 'dlv', a: 'exit' });
  assert.ok(a.m.y < POCKET_MIN_Y, 'up the lift');
  // and Nutmeg finishes the quest
  const n = room.L.npcs.find((q) => q.id === 'nutmeg'); put(a, n.x + 1, n.y, n.z);
  room.message('a', { t: 'talk', npc: 'nutmeg' });
  assert.ok(a.quests.icebound.done && a.cosOwned.has('hat_bells'), 'quest done, Tinsel\'s hat');
});

test('a latecomer can\'t take the scrap without beating Jack; the delve resets when it has been empty a while', () => {
  const { room, msgs } = mkRoom();
  const a = questReady(room); enter(room, a); room.tick(0.05);
  openAll(room); putL(a, 0, 84); room.tick(0.05);
  const J = room.players.get(st(room).boss); J.invuln = 0;
  room.damage(J, 99999, 'a', null, { x: J.m.x, y: J.m.y + 1, z: J.m.z }); room.tick(0.05);
  const scrap = [...room.ents.values()].find((e) => e.kind === 'scrap');
  const c = questReady(room, 'c', 'Cleo'); enter(room, c); putL(c, 0, 90);
  room.message('c', { t: 'open', id: scrap.id });
  assert.ok(!c.collected.has('scrap_1') && msgs('c', 'toast').some((m) => /Beat Jack Frost/.test(m.text)));
  // everyone leaves
  for (const p of [a, c]) { putL(p, 0, D.exits[0].z + 0.4); room.message(p.id, { t: 'dlv', a: 'exit' }); }
  for (let i = 0; i < 45 * 20; i++) room.tick(0.05);
  assert.ok(!st(room).active && !st(room).won && !st(room).open.g1, 'back as it was');
  assert.equal(delveImps(room).length, 0);
  assert.ok(!room.ents.has(scrap.id));
  assert.ok(room.world.dynamic.has('dg_workshop_g1') && room.world.dynamic.has('dg_workshop_g3'), 'the gates are back');
  // and it can be played again (having been, Alice gets in without the quest step)
  a.quests.icebound.done = true; enter(room, a); room.tick(0.05);
  assert.ok(a.m.y > POCKET_MIN_Y && delveImps(room).length > 0);
  // (the safety net: anyone somehow still inside when it resets, say someone whose connection dropped, is taken
  // back up to the door rather than left past a gate that's shut again)
  putL(a, 0, 70); a.connected = false; room.delve.reset(D);
  assert.ok(a.m.y < POCKET_MIN_Y, 'back up in the Toy Works');
});

test('battles have no delves; each Room keeps its own rink tiles; freezing in a delve brings you back at the furthest room you reached', () => {
  const battle = new Room({ mode: 'teamBattle', bots: 0, send: () => {}, rand: rng(3) });
  assert.equal(battle.delve.on, false);
  assert.ok(!battle.world.dynamic.has('dg_workshop_g1'));
  const r1 = mkRoom().room, r2 = mkRoom().room;
  r1.delve.setRink(D, true);
  assert.ok(r1.delve.tiles.workshop.some((t) => t.ice) && r2.delve.tiles.workshop.every((t) => !t.ice), 'one Room\'s rink doesn\'t freeze another\'s floor');
  r1.delve.setRink(D, false);
  // checkpoints
  const { room } = mkRoom();
  const a = questReady(room); enter(room, a); room.tick(0.05);
  freezeAll(room, delveImps(room).filter((q) => q.home.dz === 0));
  putL(a, 0, 45); room.tick(0.05);
  assert.equal(a.delveCp.cp, roomOf(D, 'wrap').cp);
  a.invuln = 0; room.damage(a, 999, 'x', null, { x: a.m.x, y: a.m.y + 1, z: a.m.z });
  assert.ok(a.frozen);
  for (let i = 0; i < 20 * 20 && a.frozen; i++) room.tick(0.05);
  assert.ok(!a.frozen && delveAt(a.m.x, a.m.y, a.m.z) && delveAt(a.m.x, a.m.y, a.m.z).room.id === 'wrap', 'back at the Wrapping Room');
  void ownDelveTiles;
});

test('"Go to" a family member down in a delve takes you to them, never past a gate that is still shut', () => {
  const { room } = mkRoom();
  const a = questReady(room); const b = room.join('b', { name: 'Bob', char: 'jingle' });
  enter(room, a); room.tick(0.05);
  // Alice waits right by the belt room's ice wall
  putL(a, 0, 37.0); a.yaw = 0; room.time += 3;
  room.message('b', { t: 'goto', to: 'a' });
  const at = delveAt(b.m.x, b.m.y, b.m.z);
  assert.ok(at && at.room.id === 'belts' && at.lz < D.gates.g1.z - 0.3, 'beside her, on this side of the ice (lz ' + (at && at.lz.toFixed(2)) + ')');
  assert.ok(room.delve.allowed(b.m.x, b.m.y, b.m.z));
});

test('snowballs fly down here: yours freeze a Frost Imp and thaw the ribbon cannon, Jack\'s hit you, and they splat on the floor', () => {
  const { room } = mkRoom();
  const a = questReady(room); enter(room, a); room.tick(0.05);
  a.invuln = 0;
  const throwAt = (s, tx, ty, tz) => {
    const o = [a.m.x, a.m.y + 1.3, a.m.z], d = Math.hypot(tx - o[0], tz - o[2]), sp = 26, t = d / sp;
    room.time += 0.6; a.ammo.snowball = 10; a.reloadT = 0; // (the test throws faster than a clip lasts)
    room.message('a', { t: 'throw', s, w: 'snowball', c: 0, o, v: [(tx - o[0]) / t, (ty - o[1]) / t + 0.5 * 18 * t, (tz - o[2]) / t] });
  };
  const ticks = (n) => { for (let i = 0; i < n; i++) room.tick(1 / 30); };
  // a snowball thrown along the belt room flies (it isn't lost for being so high up) and lands on the floor
  const before = room.balls.length;
  throwAt(1, a.m.x, POCKET_Y, a.m.z + 12);
  assert.equal(room.balls.length, before + 1, 'in the air');
  ticks(3); assert.ok(room.balls.length > before, 'still flying a moment later');
  ticks(40); assert.equal(room.balls.length, before, 'and down');
  // at a Frost Imp: it loses warmth, and enough snowballs freeze it
  const imp = delveImps(room).find((q) => q.home.dz === 0); imp.invuln = 0;
  const w0 = imp.warmth; let k = 2;
  for (let i = 0; i < 40 && !imp.frozen; i++) { imp.brain.goal = null; imp.m.vx = imp.m.vz = 0; putL(a, delveAt(imp.m.x, imp.m.y, imp.m.z).lx, delveAt(imp.m.x, imp.m.y, imp.m.z).lz - 6); a.m.y = imp.m.y; throwAt(k++, imp.m.x, imp.m.y + 0.6, imp.m.z); ticks(12); }
  assert.ok(imp.warmth < w0 || imp.frozen, 'hit');
  assert.ok(imp.frozen, 'frozen by snowballs (warmth ' + w0 + ' -> ' + imp.warmth.toFixed(1) + ' after ' + (k - 2) + ' throws, hits ' + a.stats.hits + ')');
  // at the ribbon cannon (once the ice is gone): real hits thaw it
  freezeAll(room, delveImps(room));
  putL(a, 6.6, 43); a.m.y = POCKET_Y;
  for (let i = 0; i < 4; i++) { throwAt(k++, D.origin[0] + D.cannon.x, POCKET_Y + 1.0, D.origin[2] + D.cannon.z); ticks(20); }
  assert.ok(st(room).cannon >= 30, 'thawing: ' + st(room).cannon);
  // Jack's frost flicks reach you
  openAll(room); putL(a, 0, 86); room.tick(0.05);
  const J = room.players.get(st(room).boss);
  a.warmth = a.maxWarmth; a.invuln = 0; const aw = a.warmth;
  for (let i = 0; i < 30 * 20 && a.warmth === aw; i++) { a.invuln = 0; a.m.vx = a.m.vz = 0; room.tick(1 / 30); }
  assert.ok(a.warmth < aw, 'hit by Jack (' + J.stats.throws + ' throws)');
});
