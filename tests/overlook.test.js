// Frostwatch Overlook (v0.17): behind Glacier Keep the north gate opens onto a level terrace on top of a real
// sea cliff, railed along the edge of the world; a ramp climbs to the lookout deck, where the zipline leaves
// over the curtain wall and drops you on the inner wall-walk. The server accepts the ride.
import test from 'node:test';
import assert from 'node:assert/strict';
import { getTerrain, OVERLOOK, FJORD, outerHeight } from '../shared/world/terrain.js';
import { getLayout } from '../shared/world/layout.js';
import { PhysicsWorld, newMover, moveCharacter } from '../shared/world/physics.js';
import { zipPoint, zipLength, ZIP_HANG } from '../shared/world/zipline.js';
import { Room } from '../shared/sim/Room.js';
import { ANIM, WORLD_HALF } from '../shared/constants.js';
import { rng } from '../shared/math.js';

const T = getTerrain(), L = getLayout(), W = new PhysicsWorld(L, T);
const go = (m, dx, dz, secs) => { const l = Math.hypot(dx, dz); for (let i = 0; i < secs * 60; i++) moveCharacter(m, { mx: dx / l, mz: dz / l }, 1 / 60, W, { speed: 1 }); };

test('the terrace is level from the north gate to the railing, and the land past it is a real cliff', () => {
  for (let x = -30; x <= 30; x += 5) for (let z = 144.6; z <= 148.6; z += 1) {
    assert.ok(Math.abs(T.heightAt(x, z) - OVERLOOK.y) < 0.12, `level at ${x},${z}: ${T.heightAt(x, z).toFixed(2)}`);
  }
  for (let x = -30; x <= 30; x += 10) {
    const drop = OVERLOOK.y - outerHeight(x, WORLD_HALF + 8);
    assert.ok(drop > 22, `the cliff drops ${drop.toFixed(1)} m within 8 m of the edge at x ${x}`);
    assert.ok(outerHeight(x, WORLD_HALF + 60) < FJORD.sea - 1, 'and the sea floor lies under the sea ice');
  }
  assert.equal(T.zoneAt(0, 146.5).name, 'Frostwatch Overlook');
  assert.equal(T.zoneAt(0, 135).name, 'Glacier Keep', 'inside the north yard is still the keep');
});

test('out of the north gate onto the overlook; the railing stops you before the edge of the world does', () => {
  const m = newMover(0, T.heightAt(0, 136) + 0.05, 136);
  go(m, 0, 1, 4);
  assert.ok(m.z > 146.5 && m.z < OVERLOOK.rail - 0.15, `stopped at the railing: z ${m.z.toFixed(2)} (rail ${OVERLOOK.rail}, world limit ${WORLD_HALF - 1.2})`);
  assert.ok(Math.abs(m.y - OVERLOOK.y) < 0.15 && m.grounded, 'standing on the terrace');
  // all along the terrace too
  for (const x of [-20, 10, 28]) {
    const q = newMover(x, OVERLOOK.y + 0.05, 145.5); go(q, 0, 1, 2);
    assert.ok(q.z < OVERLOOK.rail - 0.15, `railing holds at x ${x}: z ${q.z.toFixed(2)}`);
  }
});

test('the ramp climbs to the lookout deck, where the zipline and a golden chest wait', () => {
  const m = newMover(-2.5, OVERLOOK.y + 0.05, 146.3);
  go(m, -1, 0, 6);
  const Z = L.zip;
  assert.ok(Math.abs(m.y - Z.deckY) < 0.2 && m.grounded, `on the deck: y ${m.y.toFixed(2)} (deck ${Z.deckY})`);
  // from the top of the ramp you can walk to the boarding spot
  for (let i = 0; i < 90 && Math.hypot(m.x - Z.board[0], m.z - Z.board[2]) > 0.6; i++) go(m, Z.board[0] - m.x, Z.board[2] - m.z, 1 / 60);
  assert.ok(Math.hypot(m.x - Z.board[0], m.z - Z.board[2]) < 1.9 && Math.abs(m.y - Z.deckY) < 0.2, 'reached the zipline');
  const c = L.chests.find((q) => q.id === 'c_lookout');
  assert.ok(c && c.tier === 'gold' && Math.abs(c.y - Z.deckY) < 0.01 && Math.abs(W.groundAt(c.x, c.z, Z.deckY + 1).y - Z.deckY) < 0.05, 'the chest sits on the deck');
});

test('the zipline clears everything, crosses the curtain wall, and lets go above the inner wall-walk', () => {
  const Z = L.zip;
  // boarding: the rider's feet are at the deck
  assert.ok(Math.abs(zipPoint(Z, Z.t0)[1] - ZIP_HANG - Z.deckY) < 0.45, 'you board from the deck');
  let crossed = false;
  for (let t = Z.t0 + 0.01; t <= Z.t1; t += 0.004) {
    const p = zipPoint(Z, t), feet = p[1] - ZIP_HANG;
    for (const [ox, oz] of [[0, 0], [0.3, 0], [-0.3, 0], [0, 0.3], [0, -0.3]]) {
      const g = W.groundAt(p[0] + ox, p[2] + oz, feet + 0.04).y;
      assert.ok(feet >= g - 0.02, `feet clear at t ${t.toFixed(3)}: ${feet.toFixed(2)} vs ${g.toFixed(2)}`);
    }
    // the curtain wall itself is "too tall to stand on" (its collider runs up out of reach), so check its real top
    if (p[2] < 144.2 && p[2] > 141.8) { crossed = true; assert.ok(feet > 0.4 + 8 + 0.9, `over the battlements: feet ${feet.toFixed(2)}`); }
  }
  assert.ok(crossed, 'the line crosses the north curtain wall');
  // let go: you drop onto the wall-walk and stand there
  const p = zipPoint(Z, Z.t1), m = newMover(p[0], p[1] - ZIP_HANG, p[2]);
  const L1 = zipLength(Z); m.vx = (Z.b[0] - Z.a[0]) / L1 * 2; m.vz = (Z.b[2] - Z.a[2]) / L1 * 2; m.grounded = false;
  for (let i = 0; i < 90; i++) moveCharacter(m, { mx: 0, mz: 0 }, 1 / 60, W, { speed: 1 });
  assert.ok(m.grounded && Math.abs(m.y - 6.9) < 0.1, `landed on the wall-walk: y ${m.y.toFixed(2)} at ${m.x.toFixed(1)},${m.z.toFixed(1)}`);
  assert.equal(T.zoneAt(m.x, m.z).name, 'Glacier Keep');
});

test('the server accepts a zipline ride (riders announce it, like the chairlift)', () => {
  const inbox = [];
  const room = new Room({ mode: 'freeRoam', bots: 0, send: (to, m) => inbox.push({ to, m }), rand: rng(7) });
  const a = room.join('a', { name: 'Alice', char: 'jingle' });
  const Z = L.zip, L1 = zipLength(Z);
  let p = zipPoint(Z, Z.t0);
  a.m.x = p[0]; a.m.y = p[1] - ZIP_HANG; a.m.z = p[2]; room.time += 2; a.allowT = 0; a.lastStateT = room.time;
  let t = Z.t0, v = 2.5, sendT = 0;
  while (t < Z.t1) {
    const dt = 1 / 15;
    v = Math.min(Z.top, v + 8 * dt); t = Math.min(Z.t1, t + v * dt / L1); room.time += dt; a.allowT = Math.max(0, a.allowT - dt);
    sendT -= dt; if (sendT <= 0) { sendT = 0.6; room.message('a', { t: 'move' }); }
    p = zipPoint(Z, t);
    room.message('a', { t: 'st', s: [p[0], p[1] - ZIP_HANG, p[2], 0, 0, v, 0, 0, ANIM.zip, 0] });
  }
  assert.equal(inbox.filter((x) => x.to === 'a' && x.m.t === 'cor').length, 0, 'no corrections');
  assert.equal(a.anim, ANIM.zip);
});

test('the telescopes point where they say: the overlook one at the lighthouse, the summit one at the village', () => {
  const scopes = L.props.filter((q) => q.type === 'telescope');
  assert.equal(scopes.length, 4); // (one on top of Mount Humbug, v0.43, and one at Skyglass, v0.49)
  for (const s of scopes) {
    assert.ok(typeof s.look === 'number' && typeof s.pitch === 'number', 'look and pitch given');
    // the tube (its local -z, see props.js telescope) points along the view
    const tx = -Math.sin(s.rot), tz = -Math.cos(s.rot);
    assert.ok(tx * Math.sin(s.look) + tz * Math.cos(s.look) > 0.99, 'the tube points where you look');
  }
  const o = scopes.find((s) => s.name === 'Overlook telescope');
  assert.ok(Math.abs(o.look - Math.atan2(112 - o.x, 352 - o.z)) < 0.03, 'trained on the lighthouse');
});
