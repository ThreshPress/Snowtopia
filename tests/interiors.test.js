// Walk-in buildings (v0.15): the shared colliders let you in through the door and nowhere else, the walls and
// ceiling hold, the furniture is solid, and each chest sits on the floor where you can reach it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { getTerrain } from '../shared/world/terrain.js';
import { getLayout } from '../shared/world/layout.js';
import { OPEN, toWorld } from '../shared/world/interiors.js';
import { PhysicsWorld, newMover, moveCharacter } from '../shared/world/physics.js';
import { topAt } from '../shared/world/colliders.js';
import { PLAYER_HEIGHT } from '../shared/constants.js';

const T = getTerrain(), L = getLayout(), W = new PhysicsWorld(L, T);
const local = (b, x, z) => { const dx = x - b.x, dz = z - b.z, c = Math.cos(b.rot || 0), s = Math.sin(b.rot || 0); return [dx * c - dz * s, dx * s + dz * c]; };
const walk = (m, b, lx, lz, secs, jump = false) => {
  // lx, lz: direction in the building's own frame
  const r = b.rot || 0, wx = lx * Math.cos(r) + lz * Math.sin(r), wz = -lx * Math.sin(r) + lz * Math.cos(r);
  let maxY = -1e9;
  for (let i = 0; i < secs * 60; i++) { moveCharacter(m, { mx: wx, mz: wz, jump: jump && i % 20 === 0 }, 1 / 60, W, { speed: 1 }); maxY = Math.max(maxY, m.y); }
  return maxY;
};

test('the walk-in buildings are listed with their names', () => {
  // (the delves' rooms are interiors too since v0.22: tests/delves.test.js covers them)
  assert.deepEqual(L.interiors.filter((i) => i.kind !== 'delve').map((i) => i.kind).sort(), ['cabin', 'home', 'shop', 'workshop']);
  for (const i of L.interiors) assert.ok(i.name && i.hw > 1 && i.hd > 1 && i.h > 2, i.name);
});

for (const kind of ['cabin', 'home', 'shop', 'workshop']) {
  test(`${kind}: in through the door, the walls and ceiling hold, out again`, () => {
    const b = L.props.find((p) => p.open === kind), S = OPEN[kind], I = L.interiors.find((i) => i.kind === kind);
    const floorY = b.y + S.floor;
    // start on the ground 2.5 m in front of the door and walk straight in
    const [sx, sz] = toWorld(b, 0, b.d / 2 + 2.5), m = newMover(sx, T.heightAt(sx, sz), sz);
    walk(m, b, 0, -1, 2.2);
    let [lx, lz] = local(b, m.x, m.z);
    assert.ok(Math.abs(lx) < I.hw && Math.abs(lz) < I.hd, `inside after walking in (local ${lx.toFixed(2)}, ${lz.toFixed(2)})`);
    assert.ok(Math.abs(m.y - floorY) < 0.05, `standing on the floor (y ${m.y.toFixed(2)} vs ${floorY.toFixed(2)})`);
    // keep walking: the back wall (or the furniture against it) stops you
    walk(m, b, 0, -1, 4);
    [lx, lz] = local(b, m.x, m.z);
    assert.ok(lz > -b.d / 2 + S.t - 0.01, `stopped by the back wall (local z ${lz.toFixed(2)})`);
    // sideways into both side walls
    for (const s of [-1, 1]) { walk(m, b, s, 0, 4); [lx] = local(b, m.x, m.z); assert.ok(Math.abs(lx) < b.w / 2 - S.t + 0.01, `side wall holds (local x ${lx.toFixed(2)})`); }
    // jumping: the ceiling stops your head
    const c = toWorld(b, 0, Math.min(1.0, I.hd - 0.6)), j = newMover(c[0], floorY, c[1]);
    const top = walk(j, b, 0, 0, 3, true);
    assert.ok(top + PLAYER_HEIGHT <= b.y + b.wallH - 0.15 + 0.06, `head stops at the ceiling (top ${(top + PLAYER_HEIGHT).toFixed(2)})`);
    // and back out through the door
    const o = newMover(...((p) => [p[0], floorY, p[1]])(toWorld(b, 0, I.hd - 0.8)));
    walk(o, b, 0, 1, 2.5);
    [lx, lz] = local(b, o.x, o.z);
    assert.ok(lz > b.d / 2, `walked back out (local z ${lz.toFixed(2)})`);
  });

  test(`${kind}: no way in except the door`, () => {
    const b = L.props.find((p) => p.open === kind);
    // from outside each side and the back, walking at the wall
    for (const [ox, oz, dx, dz] of [[b.w / 2 + 2, 0, -1, 0], [-b.w / 2 - 2, 0, 1, 0], [0, -b.d / 2 - 2, 0, 1], [b.w / 2 - 1.2, b.d / 2 + 2, 0, -1]]) {
      const [sx, sz] = toWorld(b, ox, oz), m = newMover(sx, T.heightAt(sx, sz), sz);
      walk(m, b, dx, dz, 3);
      const [lx, lz] = local(b, m.x, m.z);
      assert.ok(Math.abs(lx) > b.w / 2 - 0.05 || Math.abs(lz) > b.d / 2 - 0.05, `kept out from (${ox}, ${oz}): local ${lx.toFixed(2)}, ${lz.toFixed(2)}`);
    }
  });

  test(`${kind}: the chest is on the floor, inside, clear of the furniture`, () => {
    const b = L.props.find((p) => p.open === kind), S = OPEN[kind], I = L.interiors.find((i) => i.kind === kind);
    const c = L.chests.find((q) => q.indoor === kind);
    assert.ok(c, 'has a chest');
    const [lx, lz] = local(b, c.x, c.z);
    assert.ok(Math.abs(lx) < I.hw - 0.3 && Math.abs(lz) < I.hd - 0.3, 'inside the room');
    assert.ok(Math.abs(c.y - (b.y + S.floor)) < 0.01, 'on the floor');
    const blocked = L.colliders.filter((q) => !q.ceiling && topAt(q, c.x, c.z, 0.35) > b.y + S.floor + 0.1 && topAt(q, c.x, c.z, 0.35) < b.y + b.wallH - 0.2);
    assert.equal(blocked.length, 0, 'no furniture on top of it');
  });
}

test('the workshop chest moved inside and the Toy Works rooftop stash is still on the roof', () => {
  const ws = L.props.find((p) => p.open === 'workshop'), c = L.chests.find((q) => q.id === 'c_workshop'), roof = L.chests.find((q) => q.id === 'h_roof');
  assert.equal(c.indoor, 'workshop');
  assert.ok(roof.y >= ws.y + ws.wallH - 0.01, 'rooftop stash y ' + roof.y.toFixed(2));
});
