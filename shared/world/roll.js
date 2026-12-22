// Giant snowballs you can roll (v0.25), and the penguins who love being bowled over. Pure movement, shared: the
// Room runs it for everyone, and your own device runs the same steps for the ball you're pushing, so it answers
// at once (client/js/game/RollView.js).
import { GRAVITY } from '../constants.js';
import { pushCircle, topAt } from './colliders.js';

export const ROLL_BALL = { r0: 0.7, rMax: 2.3, grow: 0.034, vMax: 20, burst: 9.5 };
// where they start: the bowling lane by the lake, the village green, the top of the sled run
export const ROLL_HOMES = [
  { id: 'lane', x: 37, z: 15, bowl: true }, { id: 'green', x: -8, z: 20 }, { id: 'summit', x: -4, z: -127 },
];
// ten penguins in a triangle out on Aurora Lake, facing the shore
export const BOWL = { x: 65, z: 15, gap: 1.35, reset: 8, settle: 3.6, slide: 2.4, body: 0.52 };
export const PINS = [];
for (let row = 0; row < 4; row++) for (let i = 0; i <= row; i++) PINS.push({ x: BOWL.x + row * BOWL.gap * 0.88, z: BOWL.z + (i - row / 2) * BOWL.gap });

const Q = [];
// one step of a rolling ball {x, z, vx, vz, r}. Returns the speed of a hard bump into something solid (or 0).
export function stepRoll(b, dt, world) {
  const T = world.T, ice = T.surfaceAt(b.x, b.z) === 'ice', n = T.normalAt(b.x, b.z);
  const g = GRAVITY * 0.62 * n[1];
  let sp = Math.hypot(b.vx, b.vz);
  const steep = Math.hypot(n[0], n[2]) * g, hold = ice ? 0.12 : 1.1;
  if (sp < 0.25 && steep < hold) { b.vx = b.vz = 0; return 0; }
  b.vx += n[0] * g * dt; b.vz += n[2] * g * dt;
  sp = Math.hypot(b.vx, b.vz);
  const want = Math.min(ROLL_BALL.vMax, Math.max(0, sp - (hold + sp * (ice ? 0.05 : 0.16)) * dt));
  if (sp > 1e-4) { b.vx *= want / sp; b.vz *= want / sp; }
  b.x += b.vx * dt; b.z += b.vz * dt;
  if (!ice) b.r = Math.min(ROLL_BALL.rMax, b.r + want * dt * ROLL_BALL.grow);
  let bump = 0;
  const y = T.heightAt(b.x, b.z);
  for (const c of world.query(b.x, b.z, b.r, Q)) {
    // (kerbs and low edges roll under it; anything well above it is clear)
    const top = c.t === 'r' ? topAt(c, b.x, b.z, b.r) : c.y1;
    if (top < y + 0.35 || c.y0 > y + b.r * 2) continue;
    const p = pushCircle(c, b.x, b.z, b.r * 0.92); if (!p) continue;
    const dx = p[0] - b.x, dz = p[1] - b.z, d = Math.hypot(dx, dz); if (d < 1e-5) continue;
    b.x = p[0]; b.z = p[1];
    const vn = (b.vx * dx + b.vz * dz) / d;
    if (vn < 0) { bump = Math.max(bump, -vn); b.vx -= 1.4 * vn * dx / d; b.vz -= 1.4 * vn * dz / d; }
  }
  for (const k of ['x', 'z']) if (Math.abs(b[k]) > 144) { b[k] = Math.sign(b[k]) * 144; b['v' + k] *= -0.4; }
  return bump;
}
// someone at (x, z) moving (vx, vz) leans on the ball: it goes where they're going (steered a little toward
// their heading, so it doesn't squirt off sideways). True while they touch it.
export function pushRoll(b, x, z, vx, vz, dt) {
  const dx = b.x - x, dz = b.z - z, d = Math.hypot(dx, dz) || 1e-3;
  if (d > b.r + 0.5) return false;
  const sp = Math.hypot(vx, vz), nx = dx / d, nz = dz / d;
  const toward = sp > 0.3 ? (vx * nx + vz * nz) / sp : 0;
  if (toward < 0.15) return d < b.r + 0.3;
  let ux = nx + (vx / sp) * 1.3, uz = nz + (vz / sp) * 1.3; const l = Math.hypot(ux, uz) || 1; ux /= l; uz /= l;
  const want = Math.min(ROLL_BALL.vMax, sp * (1.12 + 0.1 * toward) + 0.5), k = Math.min(1, dt * 16 / (0.6 + b.r));
  const along = b.vx * ux + b.vz * uz;
  if (along < want) { b.vx += (ux * want - b.vx) * k; b.vz += (uz * want - b.vz) * k; }
  return true;
}
// a bowled penguin tobogganing on its tummy
export function slidePenguin(q, dt) {
  const sp = Math.hypot(q.vx, q.vz); if (sp < 0.05) { q.vx = q.vz = 0; return false; }
  const k = Math.max(0, sp - BOWL.slide * dt) / sp; q.vx *= k; q.vz *= k; q.x += q.vx * dt; q.z += q.vz * dt; return true;
}
