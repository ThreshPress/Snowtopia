// What a family's world remembers, and the family cabin (v0.28, npm test).
import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../shared/sim/Room.js';
import { KEEP } from '../shared/sim/Keep.js';
import { newMover, moveCharacter } from '../shared/world/physics.js';
import { snapXZ } from '../shared/sim/build.js';
import { HOME_ITEMS, HOME_SPOTS, PET_BEDS } from '../shared/content/home.js';
import { OPEN, toWorld } from '../shared/world/interiors.js';
import { rng } from '../shared/math.js';

function mk(mode = 'freeRoam') {
  const out = [], room = new Room({ mode, bots: 0, send: (to, m) => out.push({ to, m: JSON.parse(JSON.stringify(m)) }), rand: rng(5) });
  return { room, last: (to, t) => out.filter((q) => q.to === to && q.m.t === t).map((q) => q.m).pop(), all: (to, t) => out.filter((q) => q.to === to && q.m.t === t).length };
}
const ticks = (r, n = 40) => { for (let i = 0; i < n; i++) r.tick(0.05); };
const join = (room, id, hello = {}) => room.join(id, { name: id, char: 'jingle', coins: 1000, ...hello });
const T0 = [-20, 36];
function build(room, p, k, dx, dz, up = 0, r = 0) { // on the snow (or `up` metres higher) near T0
  const [x, z] = snapXZ(k, T0[0] + dx, T0[1] + dz, r); p.m = newMover(x - 3, room.world.T.heightAt(x, z), z - 3); p.snow = 30;
  const y = up || room.world.groundAt(x, z, 1).y; room.message(p.id, { t: 'build', k, x, y, z, r }); return y;
}
const reply = (room, id, w) => { const n = Math.max(1, Math.ceil(w.length / KEEP.part)); for (let i = 0; i < n; i++) room.message(id, { t: 'keep', i, n, d: w.slice(i * KEEP.part, (i + 1) * KEEP.part) }); };
const shape = (room) => room.keep.builds().map((e) => [e.piece, e.x.toFixed(1), Math.round(e.y * 10 - 0.2), e.z.toFixed(1), Math.round((e.r || 0) * 10)].join()).sort();

test('a fort and the cabin come back when the server has forgotten them', () => {
  const A = mk(), a = join(A.room, 'a'); assert.equal(A.all('a', 'keepq'), 0);
  const y = build(A.room, a, 'block', 0, 0); build(A.room, a, 'block', 0, 0, y + 1.2); build(A.room, a, 'wall', 4, 0); build(A.room, a, 'floor', 0, 0, y + 2.4); build(A.room, a, 'snowman', -4, 2);
  assert.equal(A.room.keep.builds().length, 5);
  const c = A.room.keep.cabin; a.m = newMover(c.x, c.y + 0.35, c.z);
  A.room.message('a', { t: 'home', i: 'sofa_candy' }); A.room.message('a', { t: 'home', i: 'light_disco' }); A.room.message('a', { t: 'home', i: 'light_lamp' });
  assert.equal(a.coins, 1000 - 140 - 320); ticks(A.room);
  const w = A.last('a', 'keep').w; assert.ok(!/["\\]/.test(w) && +w.split('|')[0] === 1);
  // a brand new room; the same person comes in saying they have copy number 1
  const B = mk(), b = join(B.room, 'a', { kr: 1 }); assert.equal(B.all('a', 'keepq'), 1);
  b.m = newMover(0, 0.3, 14); reply(B.room, 'a', w);
  assert.deepEqual(shape(B.room), shape(A.room)); const h = B.room.keep.pub();
  assert.equal(h.put.sofa, 'sofa_candy'); assert.equal(h.put.light, 'light_lamp'); assert.ok(h.own.includes('light_disco'));
  // someone with an older copy is given this one, not asked for theirs
  join(B.room, 'c'); assert.equal(B.all('c', 'keepq'), 0); assert.ok(B.last('c', 'keep').w.length > 40);
});
test('a late copy is added round what people have just built, and nothing you could not build gets in', () => {
  const A = mk(), a = join(A.room, 'a'); build(A.room, a, 'block', 0, 0); build(A.room, a, 'block', 6, 0); ticks(A.room); const w = '9' + A.last('a', 'keep').w.slice(1);
  const B = mk(), b = join(B.room, 'b'); build(B.room, b, 'block', 0, 0); ticks(B.room); const c = join(B.room, 'c', { kr: 9 }); c.m = newMover(0, 0.3, 14); b.m = newMover(4, 0.3, 14);
  reply(B.room, 'c', w); assert.equal(B.room.keep.builds().length, 2, 'the shared block once, plus the new one'); ticks(B.room); assert.ok(B.room.keep.rev > 9);
  const C = mk(), d = join(C.room, 'd', { kr: 5 }); d.m = newMover(0, 0.3, 14);
  reply(C.room, 'd', '5|sofa_candy,hax|sofa_cloud,hax|0,0,60,0,0;0,999,0,0,0;9,1,1,1,0;0,-19.8,0.1,36.17,0;;NaN,1;1,' + 'x'.repeat(50));
  assert.equal(C.room.keep.builds().length, 0); assert.equal(C.room.keep.put.sofa, 'sofa_plain', 'not owned, not placed');
  C.room.message('d', { t: 'keep', i: 0, n: 1, d: '99||x|' }); assert.equal(C.room.keep.rev, 5, 'only when asked');
});
test('two of the family hold different copies: the newer one wins, whoever comes first', () => {
  const A = mk(), a = join(A.room, 'a'); const y = build(A.room, a, 'block', 0, 0); build(A.room, a, 'block', 0, 0, y + 1.2); ticks(A.room); const w1 = A.last('a', 'keep').w;
  build(A.room, a, 'wall', 5, 0); A.room.removeEnt(A.room.keep.builds()[1].id, 'crumble'); ticks(A.room); const w2 = A.last('a', 'keep').w, want = shape(A.room);
  const B = mk(), b = join(B.room, 'b', { kr: 1 }); b.m = newMover(0, 0.3, 14); reply(B.room, 'b', w1); assert.equal(B.room.keep.builds().length, 2);
  const c = join(B.room, 'c', { kr: 2 }); c.m = newMover(1, 0.3, 14); reply(B.room, 'c', w2); ticks(B.room, 80);
  assert.deepEqual(shape(B.room), want); assert.equal(B.last('b', 'keep').w, w2, 'and everyone is brought up to date');
});
test('the copy fits what the server accepts, and a world keeps its newest pieces', () => {
  const A = mk(), a = join(A.room, 'a'); for (let i = 0; i < 60; i++) build(A.room, a, 'block', (i % 8) * 1.2, Math.floor(i / 8) * 1.2 - 4);
  assert.ok(A.room.keep.builds().length <= KEEP.perPerson && A.room.keep.builds().length > 30);
  assert.ok(KEEP.max * 34 < KEEP.part * KEEP.parts, 'a full world fits');
  assert.equal(mk('teamBattle').room.keep.pub(), null);
});
test('the cabin: walk in, coins are checked, far away does nothing, every item has a spot and a price', () => {
  const A = mk(), a = join(A.room, 'a', { coins: 100 }), c = A.room.keep.cabin, S = OPEN.cabin;
  const [x, z] = toWorld(c, 0, 6.2), m = newMover(x, A.room.world.groundAt(x, z, c.y + 1).y, z), [ix, iz] = toWorld(c, 0, 2.6), d = Math.hypot(ix - x, iz - z);
  for (let i = 0; i < 150; i++) moveCharacter(m, { mx: (ix - x) / d, mz: (iz - z) / d }, 1 / 60, A.room.world, { speed: 1 });
  assert.ok(Math.abs(m.y - c.y - S.floor) < 0.1 && Math.hypot(m.x - c.x, m.z - c.z) < 3.4, 'walked in the door');
  A.room.message('a', { t: 'home', i: 'rug_flake' }); assert.equal(A.room.keep.put.rug, 'rug_red', 'too far');
  a.m = newMover(ix, c.y + S.floor, iz); A.room.message('a', { t: 'home', i: 'bed_igloo' }); assert.equal(A.room.keep.put.bed, 'bed_quilt', 'too dear'); assert.equal(a.coins, 100);
  a.quests.cabin = { step: 0, n: 0, got: [] }; A.room.message('a', { t: 'home', i: 'rug_flake' }); assert.equal(A.room.keep.put.rug, 'rug_flake'); assert.equal(a.coins, 40); assert.equal(a.quests.cabin.step, 1);
  assert.equal(Object.keys(HOME_ITEMS).length, HOME_SPOTS.reduce((n, s) => n + s.items.length, 0)); for (const s of HOME_SPOTS) assert.equal(HOME_ITEMS[s.items[0]].price, 0);
  // room to move: from the door you can get to the fire, and pets have somewhere clear to nap
  for (const [px, pz] of [...PET_BEDS, [0, 2.6], [-1.9, 1.0], [1.95, 0.9], [0, -2.6]]) { const [wx, wz] = toWorld(c, px, pz); assert.ok(!A.room.world.query(wx, wz, 0.3, []).some((q) => !q.roof && !q.ceiling && q.y0 < c.y + 1.2 && q.y1 > c.y + S.floor + 0.1 && Math.hypot(Math.max(0, Math.abs((wx - q.x) * (q.cos ?? 1) - (wz - q.z) * (q.sin ?? 0)) - (q.hw ?? q.r)), Math.max(0, Math.abs((wx - q.x) * (q.sin ?? 0) + (wz - q.z) * (q.cos ?? 1)) - (q.hd ?? q.r))) < 0.1), 'clear at ' + [px, pz]); }
  A.room.message('a', { t: 'goto', to: 'home' }); assert.ok(Math.hypot(a.m.x - c.x, a.m.z - c.z) < 4);
});
