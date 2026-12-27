// The camera in tight spots (v0.45): stand all over the village, the castle and the stables, right up close to things, look every
// way, and it always finds somewhere to be: not in the back of your head, not inside a wall, and able to see you.
import test from 'node:test';
import assert from 'node:assert/strict';
import { getLayout } from '../shared/world/layout.js';
import { getTerrain } from '../shared/world/terrain.js';
import { PhysicsWorld } from '../shared/world/physics.js';
import { sphereOverlaps } from '../shared/world/colliders.js';
import { CameraRig, CAM_DIST } from '../client/js/game/CameraRig.js';

const L = getLayout(), T = getTerrain(), W = new PhysicsWorld(L, T);
const inside = (x, y, z) => L.interiors.some((I) => { const c = Math.cos(I.rot || 0), q = Math.sin(I.rot || 0), dx = x - I.x, dz = z - I.z; return Math.abs(dx * c - dz * q) < I.hw + 0.4 && Math.abs(dx * q + dz * c) < I.hd + 0.4 && Math.abs(y - I.y) < 6; });
const look = (x, y, z, yaw, opts = {}, pitch = -0.12) => { const cam = { pos: [0, 0, 0], target: [0, 0, 0] }, R = new CameraRig(cam, W); R.yaw = yaw; R.pitch = pitch; for (let i = 0; i < 40; i++) R.update(1 / 15, [x, y, z], 1.6, 0, { grounded: true, ...opts }); return { cam, R, d: Math.hypot(cam.pos[0] - x, cam.pos[1] - (y + 1.2), cam.pos[2] - z) }; };

test('close to houses, walls and posts all over the map: hardly ever jammed, and it can see you', () => {
  for (const [name, x0, z0, x1, z1, st, most] of [['the village', -34, -34, 34, 34, 2.9, 0.022], ['the castle', -32, 48, 32, 146, 4.1, 0.024], ['the stables', 18, -48, 48, -22, 2.3, 0.05]]) {
    let n = 0, jam = 0, lost = 0;
    for (let x = x0; x <= x1; x += st) for (let z = z0; z <= z1; z += st) {
      const y = W.groundAt(x, z, T.heightAt(x, z) + 0.3).y; if (inside(x, y, z)) continue; const near = W.query(x, z, 2.4).filter((c) => !c.soft && !c.npc && c.y1 > y + 1.2 && c.y0 < y + 3); if (!near.length || near.some((c) => sphereOverlaps(c, x, y + 0.6, z, 0.34) || sphereOverlaps(c, x, y + 1.3, z, 0.34))) continue;
      for (let k = 0; k < 8; k++) { const { cam, d } = look(x, y, z, k / 8 * Math.PI * 2), h = [x - cam.pos[0], y + 1.2 - cam.pos[1], z - cam.pos[2]], l = Math.hypot(...h); n++; assert.ok(cam.pos.every(Number.isFinite)); if (d < 1.6) jam++; if (W.raycast(...cam.pos, h[0] / l, h[1] / l, h[2] / l, Math.max(0.1, l - 0.4), 0.2, 'cam').t < l - 0.7) lost++; }
    }
    assert.ok(n > 400, name + ': ' + n); assert.ok(jam / n < most, `${name}: jammed ${(jam / n * 100).toFixed(1)}% of the time (it was 5 or 6)`); assert.ok(lost / n < 0.045, `${name}: can't see you ${(lost / n * 100).toFixed(1)}%`);
  }
});

test('out in the open nothing\'s changed: the distance you picked, level, and the aim where you\'re looking', () => {
  const { cam, R, d } = look(0, T.heightAt(0, 20), 20, 0.4); assert.ok(Math.abs(R.curDist - CAM_DIST.normal) < 0.02 && d > 6.5); assert.equal(R.lift, 0); assert.ok(Math.abs(R.f[1] - Math.sin(-0.12)) < 1e-6); const f = cam.target.map((v, i) => (v - cam.pos[i]) / 10); assert.ok(f.every((v, i) => Math.abs(v - R.f[i]) < 1e-6));
});

test('set to Far with the corner of a cottage behind you: it comes in under the eaves, not right up against you', () => {
  const x = -6, z = -30, R = new CameraRig({ pos: [0, 0, 0], target: [0, 0, 0] }, W); R.yaw = Math.PI; R.pitch = -0.12; R.dist = CAM_DIST.far; for (let i = 0; i < 60; i++) R.update(1 / 15, [x, W.groundAt(x, z, 60).y, z], 1.6, 0, { grounded: true });
  assert.ok(R.curDist > 5.2, 'it was 3.9: ' + R.curDist.toFixed(2));
});

test('back to a wall: it comes up over your head rather than into it, looks where it aims, and hardly tips in a fight', () => {
  const c = L.colliders.filter((q) => q.t === 'b' && q.hw > 3 && q.y0 < 2 && q.y1 > 7 && !q.delve && q.z > 48 && q.z < 146 && Math.abs(q.rot || 0) < 0.01)[0]; let t = null;
  for (const s of [1, -1]) { const z = c.z + s * (c.hd + 0.5), y = W.groundAt(c.x, z, T.heightAt(c.x, z) + 0.3).y; if (!W.query(c.x, z, 0.4).some((q) => !q.soft && sphereOverlaps(q, c.x, y + 0.9, z, 0.34))) { t = [c.x, y, z, s > 0 ? 0 : Math.PI]; break; } }
  assert.ok(t, 'a wall to stand against'); const a = look(...t), f = look(...t, { combat: true }); assert.ok(a.cam.pos[1] > t[1] + 1.95, 'above your head: ' + (a.cam.pos[1] - t[1]).toFixed(2)); assert.ok(a.R.near > 0.5); assert.ok(f.R.f[1] > a.R.f[1] - 1e-9 && f.R.f[1] > -0.34); assert.ok(a.cam.fov > 62 * Math.PI / 180 + 0.05, 'and a wider view');
});
