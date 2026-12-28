// Collision world + character movement + snowball flight, shared by client prediction,
// server authority and AI bots so everyone agrees on what is solid.
import { TOP } from './slopes.js';
import { GRAVITY, PLAYER_RADIUS, PLAYER_HEIGHT, STEP_HEIGHT, WORLD_HALF, NORTH, BASE_SPEED, SPRINT_MULT, JUMP_SPEED, CROUCH, SLED, ROLL } from '../constants.js';
import { topAt, pushCircle, sphereOverlaps, surfaceNormal } from './colliders.js';
import { clamp } from '../math.js';
import { POCKET_Y, POCKET_MIN_Y, SEAL } from './delves.js';
import { HILL_Z } from './humbug.js';
import { getCave, inCave, CAVE_HI } from './caverns.js';
import { fallsRough } from './aurora.js';

const CELL = 8;

// Erupting geysers (v0.11): pad.cyc = [period, eruption length, phase] in seconds of room time. Everyone uses
// the room clock, so every player sees (and rides) the same eruptions. `fast` halves the wait (Geyser Day).
export function geyserErupting(P, t, fast = false) {
  if (!P.cyc) return true;
  const period = P.cyc[0] * (fast ? 0.5 : 1);
  return (((t + P.cyc[2]) % period) + period) % period < P.cyc[1];
}
// Springboards (v0.11): land on one and you bounce. Jump just as you land (a press up to a quarter of a second
// before touching down counts) and each bounce goes higher, up to the board's max; miss the beat and it starts over.
export const SPRING = { mult: 1.32, add: 1, window: 0.24, keep: 0.85 };
export function springNext(prev, timed, S, boost = 1) {
  if (!timed || !(prev > 0)) return S.base * boost;
  return Math.min(S.max * boost, prev * SPRING.mult + SPRING.add);
}
const key = (i, j) => (i + 512) * 1024 + (j + 512);
// The high country and the caverns (v0.43). STEEP: how much a slope may climb per metre before it's a wall: you can't run
// up it, and you slide back down if you land on it. PULL: a ledge up to this far above your feet is one you catch hold of
// and pull yourself up onto, if you're in the air and heading for it. (Only up there: the village's own slopes are as they were.)
export const STEEP = 1.12, PULL = 1.3;
const rough = (s) => (s.z < HILL_Z - 4 || fallsRough(s.x, s.z)) && s.y < POCKET_MIN_Y || inCave(s.y);
// The wing from the top of Mount Humbug: jump, flip, then jump once more to open it, and again to fold it.
export const GLIDE = { speed: 11.5, sink: 2.5, drift: 7.5, up: 6.5 };

const THIN = 0.35;

export class PhysicsWorld {
  constructor(layout, terrain) {
    this.T = terrain;
    this.time = 0; this.fastGeysers = false; this.springBoost = 1; // set by whoever owns the world each frame
    this.grid = new Map();
    this.stamp = 1;
    this.dynamic = new Map();
    this.bobs = (layout.colliders || []).filter((c) => c.bob); // slabs that ride up and down on steam (v0.43)
    this.lifts = layout.lifts || [];                          // rising air for a glider
    this.arenaCols = layout.arenaColliders || []; this.arenaOn = false;
    for (const c of layout.colliders) this.insert(c);
  }
  // battle modes seal the arena gates
  setArena(on) {
    if (!!on === this.arenaOn) return;
    this.arenaOn = !!on;
    for (const c of this.arenaCols) { if (on) this.insert(c); else this.remove(c); }
  }
  cells(c, fn) {
    const i0 = Math.floor((c.x - c.br) / CELL), i1 = Math.floor((c.x + c.br) / CELL);
    const j0 = Math.floor((c.z - c.br) / CELL), j1 = Math.floor((c.z + c.br) / CELL);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) fn(key(i, j));
  }
  insert(c) { this.cells(c, (k) => { let a = this.grid.get(k); if (!a) this.grid.set(k, (a = [])); a.push(c); }); }
  remove(c) { this.cells(c, (k) => { const a = this.grid.get(k); if (a) { const i = a.indexOf(c); if (i >= 0) a.splice(i, 1); } }); }
  addDynamic(c) { this.dynamic.set(c.id, c); this.insert(c); return c; }
  removeDynamic(id) { const c = this.dynamic.get(id); if (c) { this.remove(c); this.dynamic.delete(id); } }
  clearDynamic() { for (const id of [...this.dynamic.keys()]) this.removeDynamic(id); }

  query(x, z, r, out = []) {
    out.length = 0;
    const s = ++this.stamp;
    const i0 = Math.floor((x - r) / CELL), i1 = Math.floor((x + r) / CELL);
    const j0 = Math.floor((z - r) / CELL), j1 = Math.floor((z + r) / CELL);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const a = this.grid.get(key(i, j));
      if (!a) continue;
      for (const c of a) {
        if (c._s === s) continue;
        c._s = s;
        if (Math.abs(c.x - x) <= c.br + r && Math.abs(c.z - z) <= c.br + r) out.push(c);
      }
    }
    return out;
  }

  // Where the steam slabs are at a moment of the Room's clock: everybody's are in the same place.
  bob(t) { for (const c of this.bobs) { const y = c.bobY + Math.sin((t / c.bob[1] + c.bob[2]) * Math.PI * 2) * c.bob[0]; c.y1 = y; c.y0 = y - 0.9; } }
  // The bare ground under somebody at height y: the hills, or the floor of the caverns inside them.
  land(x, z, y) { return inCave(y) ? getCave().floorAt(x, z) : this.T.heightAt(x, z); }

  // Highest walkable surface at (x,z) not above y+STEP. Returns {y, col}.
  groundAt(x, z, y, r = 0.25) {
    let best = this.land(x, z, y), col = null;
    const near = this.query(x, z, r + 0.1, this._q1 || (this._q1 = []));
    for (const c of near) {
      if (c.roof) continue;
      const t = topAt(c, x, z, c.t === 'c' ? r * 0.5 : r * 0.6);
      if (t > best && t <= y + STEP_HEIGHT + 0.05) { best = t; col = c; }
    }
    return { y: best, col };
  }

  // Ray march for cameras and aiming. Returns distance to first hit (or max).
  // Nudge a point (the camera) sideways out of anything it's within r of at its height, so the edge of the view
  // never pokes through a wall it's right up against (indoors and in delves that showed the outside). Returns [x, z].
  pushOut(x, y, z, r) {
    const q = this._q3 || (this._q3 = []);
    for (let k = 0; k < 2; k++) for (const c of this.query(x, z, r + 0.1, q)) {
      if (c.npc || c.ceiling || c.soft || y < c.y0 - 0.25 || y > (c.t === 'r' ? Math.max(c.y1a, c.y1b) : c.y1) + 0.25) continue;
      // (a point already inside something stays put: pushing it out could take it through a wall to the far side)
      if (c.t === 'c' ? Math.hypot(x - c.x, z - c.z) < c.r : insideBox(c, x, z)) continue;
      const p = pushCircle(c, x, z, r);
      if (p) { x = p[0]; z = p[1]; }
    }
    return [x, z];
  }
  // skipNpc: true leaves people out; 'cam' leaves out lamp posts, poles and flagsticks too (thinner than `THIN`): the camera
  // slips past those rather than jumping in every time one goes by, and they dissolve if they end up right beside it
  raycast(ox, oy, oz, dx, dy, dz, max, step = 0.3, skipNpc = false) {
    let t = 0; const thin = skipNpc === 'cam';
    const q = this._q2 || (this._q2 = []);
    while (t < max) {
      t = Math.min(max, t + step);
      const x = ox + dx * t, y = oy + dy * t, z = oz + dz * t;
      const cave = inCave(y);
      if (y < this.land(x, z, y) || (cave && y > getCave().roofAt(x, z))) {
        // refine
        let lo = t - step, hi = t;
        for (let k = 0; k < 6; k++) { const m = (lo + hi) / 2, mx = ox + dx * m, my = oy + dy * m, mz = oz + dz * m; if (my < this.land(mx, mz, my) || (cave && my > getCave().roofAt(mx, mz))) hi = m; else lo = m; }
        return { t: lo, hit: 'ground' };
      }
      for (const c of this.query(x, z, 0.05, q)) {
        if (c.soft || (skipNpc && c.npc) || (thin && c.t === 'c' && c.r <= THIN)) continue; // (soft: a railing that only stops people)
        if (sphereOverlaps(c, x, y, z, 0.05)) return { t: Math.max(0, t - step * 0.5), hit: 'col', col: c };
      }
      if (t > 25) step = Math.max(step, 0.6);
    }
    return { t: max, hit: null };
  }
}

function insideBox(c, x, z) { const dx = x - c.x, dz = z - c.z, lx = dx * c.cos - dz * c.sin, lz = dx * c.sin + dz * c.cos; return Math.abs(lx) < c.hw && Math.abs(lz) < c.hd; }

export function newMover(x, y, z) {
  return { x, y, z, vx: 0, vy: 0, vz: 0, grounded: true, jumps: 0, coyote: 0, slideT: 0, slideCd: 0, rollT: 0, jumpBuf: 0, longJump: false, sled: false, airT: 0, surface: 'snow', bump: null, landed: 0, groundCol: null, padT: 0, padded: 0, crouch: false, springV: 0, springN: 0 };
}

// How steeply the ground falls away from a point (looking down the slope only, so the foot of a cliff is level ground).
function slopeDown(world, x, z, y) {
  const e = 0.35, h = world.land(x, z, y), gx = world.land(x + e, z, y) - world.land(x - e, z, y), gz = world.land(x, z + e, y) - world.land(x, z - e, y), l = Math.hypot(gx, gz);
  return l < 0.02 ? 0 : (h - world.land(x - (gx / l) * e, z - (gz / l) * e, y)) / e;
}
// Under the wing: a gentle sink, a steady glide the way you lean, and warm air that carries you up again.
function glide(s, input, dt, world) {
  const mag = Math.min(1, Math.hypot(input.mx, input.mz)), sp = Math.hypot(s.vx, s.vz) || 0.001; let up = -GLIDE.sink;
  for (const L of world.lifts) { const d = Math.hypot(s.x - L.x, s.z - L.z); if (d < L.r && s.y > L.y0 - 2 && s.y < L.y1) up = Math.max(up, GLIDE.up * (1 - (d / L.r) ** 2 * 0.6) * Math.min(1, (L.y1 - s.y) / 5)); }
  s.vy += (up - s.vy) * Math.min(1, dt * (s.vy < up ? 5 : 2.2));
  const wx = mag > 0.1 ? (input.mx / mag) * GLIDE.speed * (0.45 + 0.55 * mag) : (s.vx / sp) * GLIDE.drift, wz = mag > 0.1 ? (input.mz / mag) * GLIDE.speed * (0.45 + 0.55 * mag) : (s.vz / sp) * GLIDE.drift, k = Math.min(1, dt * 1.7);
  s.vx += (wx - s.vx) * k; s.vz += (wz - s.vz) * k;
}

const tmp = [];
// Advance a character one step. input: {mx, mz, sprint, jump, slide}. mods: {speed, jump, iceGrip, mult, slowed, boost}
export function moveCharacter(s, input, dt, world, mods) {
  const T = world.T;
  s.bump = null; s.landed = 0; s.padded = 0; s.wall = null; s.pulled = false; s.opened = false;
  s.slideCd = Math.max(0, s.slideCd - dt);
  // (in a delve, high above the world, the floor under you decides: wood and stone, or a rink Jack froze)
  const surf = s.grounded ? (s.y > POCKET_MIN_Y ? (s.groundCol && s.groundCol.ice ? 'ice' : inCave(s.y) ? 'snow' : 'floor') : T.surfaceAt(s.x, s.z, s.y)) : s.surface;
  s.surface = surf;
  const onIce = surf === 'ice' && s.grounded;
  // crouching (only on your feet, not while sliding, rolling or sledding): slower, no sprint
  s.crouch = !!input.crouch && s.grounded && !s.sled && s.slideT <= 0 && s.rollT <= 0;
  let maxSpeed = BASE_SPEED * (mods.speed || 1) * (input.sprint && !s.crouch ? SPRINT_MULT : 1) * (mods.mult || 1) * (s.crouch ? CROUCH.speed : 1);
  if (mods.slowed) maxSpeed *= 0.5;
  if (onIce && mods.iceGrip) maxSpeed *= 1.3;
  const dvx = input.mx * maxSpeed, dvz = input.mz * maxSpeed;

  if (s.sled) {
    let nx = 0, nz = 0;
    if (s.grounded && !s.groundCol) { const n = T.normalAt(s.x, s.z); nx = n[0]; nz = n[2]; }
    else if (s.groundCol && s.groundCol.t === 'r') {
      const c = s.groundCol, k = (c.y1b - c.y1a) / (2 * c.hd);
      nx = -k * c.sin; nz = -k * c.cos;
    }
    if (s.grounded) {
      // the stick is the throttle, and a comfortable push (not the very edge) is full throttle. Below cruise you
      // paddle hard (the first shove is the strongest, so you're past a sprint in about a second); above it only
      // slopes add speed and you coast. As the stick comes back to the middle you dig your heels in.
      const mag = Math.min(1, Math.hypot(input.mx, input.mz));
      const thr = clamp((mag - 0.08) / (SLED.fullAt - 0.08), 0, 1);
      s.vx += nx * GRAVITY * 1.05 * dt; s.vz += nz * GRAVITY * 1.05 * dt;
      if (thr > 0) {
        const ux = input.mx / mag, uz = input.mz / mag, cruise = SLED.cruise * (0.35 + 0.65 * thr) * (mods.mult || 1);
        const fwd = s.vx * ux + s.vz * uz;
        if (fwd < cruise) {
          const q = 1 - Math.max(0, fwd) / cruise, a = (SLED.paddle + (SLED.push - SLED.paddle) * q * q) * thr;
          const dv = Math.min(cruise - fwd, a * dt);
          s.vx += ux * dv; s.vz += uz * dv;
        }
      }
      // steer: rotate velocity toward the stick (a touch quicker at speed, so you can carve between trees)
      const sp = Math.hypot(s.vx, s.vz);
      if (sp > 1 && thr > 0) {
        const want = Math.atan2(input.mx, input.mz), cur = Math.atan2(s.vx, s.vz);
        let d = want - cur; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
        const rate = 2.2 + Math.min(0.8, sp * 0.03), turn = clamp(d, -rate * dt, rate * dt), na = cur + turn;
        s.vx = Math.sin(na) * sp; s.vz = Math.cos(na) * sp;
        s.carve = turn / dt;
      } else s.carve = 0;
      const fr = (onIce ? 0.04 : 0.1) + (1 - thr) * 0.75;
      s.vx *= Math.max(0, 1 - fr * dt); s.vz *= Math.max(0, 1 - fr * dt);
      // top speed follows the throttle too; easing down to it rather than snapping
      const cap = SLED.top * (0.5 + 0.5 * thr), sp2 = Math.hypot(s.vx, s.vz);
      if (sp2 > cap) { const f = Math.max(cap / sp2, 1 - 2.5 * dt); s.vx *= f; s.vz *= f; }
    }
  } else if (s.grounded) {
    let accel = onIce ? (mods.iceGrip ? 5 : 1.7) : 15;
    if (s.slideT > 0) accel = 0.8;
    if (s.rollT > 0) accel = 1.2;
    const k = Math.min(1, accel * dt);
    s.vx += (dvx - s.vx) * k; s.vz += (dvz - s.vz) * k;
  } else if (s.padT > 0) {
    // flying off a snow geyser: keep the launch velocity (it lands you on the walkway); input only nudges
    s.padT -= dt;
    s.vx += input.mx * 2.5 * dt; s.vz += input.mz * 2.5 * dt;
  } else {
    const k = Math.min(1, 3.5 * dt);
    const cur = Math.hypot(s.vx, s.vz);
    let nvx = s.vx + (dvx - s.vx) * k, nvz = s.vz + (dvz - s.vz) * k;
    const nsp = Math.hypot(nvx, nvz);
    if (nsp > Math.max(cur, maxSpeed) && nsp > 0) { const f = Math.max(cur, maxSpeed) / nsp; nvx *= f; nvz *= f; }
    s.vx = nvx; s.vz = nvz;
  }
  if (s.slideT > 0) s.slideT -= dt;
  if (s.rollT > 0) s.rollT -= dt;

  // jumping (a press just before landing is remembered for a moment, so jumps never feel eaten)
  if (s.jumpBuf > 0) s.jumpBuf -= dt;
  const wantJump = input.jump || (s.jumpBuf > 0 && s.grounded);
  if (wantJump) {
    if (s.grounded || s.coyote > 0) {
      s.vy = JUMP_SPEED * (mods.jump || 1); s.jumps = 1; s.grounded = false; s.coyote = 0; s.jumpBuf = 0;
      if (s.sled) s.vy *= 0.8;
      else if (s.slideT > 0) {
        // slide + jump = long jump: keep the slide's speed and add a bit
        const sp = Math.hypot(s.vx, s.vz), k = sp > 0.1 ? Math.min(17, sp * 1.2) / sp : 1;
        s.vx *= k; s.vz *= k; s.vy *= 0.9; s.slideT = 0; s.longJump = true;
      }
    } else if (s.jumps < 2 && !s.sled) {
      s.vy = JUMP_SPEED * 0.88 * (mods.jump || 1); s.jumps = 2;
    } else if (input.jump && mods.glider && !s.sled && !(s.springV > 0) && (s.glide || s.airT > 0.12)) {
      s.glide = !s.glide; s.slideT = 0; s.rollT = 0; s.padT = 0; if (s.glide) { s.opened = true; s.vy = Math.max(s.vy, -6); }
    } else if (input.jump) s.jumpBuf = s.springV > 0 ? SPRING.window : 0.16;
  }
  // dodge roll: a quick tumble sideways (or any direction), sharing the slide's cooldown
  if (input.roll && s.grounded && !s.sled && s.slideCd <= 0) {
    s.rollT = 0.42; s.slideCd = 0.9; s.slideT = 0;
    s.vx = input.roll[0] * 10.5; s.vz = input.roll[1] * 10.5;
  }
  if (input.slide && s.grounded && !s.sled && s.slideCd <= 0) {
    const sp = Math.hypot(s.vx, s.vz);
    if (sp > 3) { s.slideT = 0.75; s.slideCd = 1.1; const b = Math.min(1.45, 13 / sp); s.vx *= b; s.vz *= b; }
  }
  if (mods.impulse) { s.vx += mods.impulse[0]; s.vy = Math.max(s.vy, mods.impulse[1]); s.vz += mods.impulse[2]; s.grounded = false; mods.impulse = null; }

  if (s.glide && s.sled) s.glide = false;
  if (s.glide) glide(s, input, dt, world); else s.vy -= GRAVITY * dt;
  if (s.vy < -40) s.vy = -40;
  const wasGrounded = s.grounded;
  const prevY = s.y;
  s.x += s.vx * dt; s.z += s.vz * dt; s.y += s.vy * dt;

  // ceilings / horizontal collisions
  const r = PLAYER_RADIUS, H = PLAYER_HEIGHT;
  const near = world.query(s.x, s.z, r + 0.2, tmp);
  for (const c of near) {
    if (c.roof) continue;
    const top = c.t === 'r' ? topAt(c, s.x, s.z, r) : c.y1;
    // head bump from below a platform
    if (s.vy > 0 && prevY + H <= c.y0 + 0.05 && s.y + H > c.y0 && topAt(c, s.x, s.z, r * 0.3) > -Infinity) {
      s.y = c.y0 - H; s.vy = 0; continue;
    }
    const topH = top === -Infinity ? c.y1 : top;
    if (s.y + STEP_HEIGHT >= topH || s.y + H <= c.y0) continue;
    const p = pushCircle(c, s.x, s.z, r);
    if (!p) continue;
    let nx = p[0] - s.x, nz = p[1] - s.z;
    const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
    s.x = p[0]; s.z = p[1];
    const vn = s.vx * nx + s.vz * nz;
    if (vn < 0) {
      if (!s.bump || Math.abs(vn) > s.bump.v) s.bump = { c, v: Math.abs(vn) };
      const bounce = s.sled ? 0.35 : 0;
      s.vx -= nx * vn * (1 + bounce); s.vz -= nz * vn * (1 + bounce);
    }
  }

  // too steep to walk up: the hillside pushes back, and whatever speed went into it is turned along it (v0.43)
  const hills = rough(s); let slip = false;
  if (hills) {
    for (let k = 0; k < 4; k++) {
      const h = world.land(s.x, s.z, s.y); if (h <= s.y + 0.02) break;
      const e = 0.45, gx = (world.land(s.x + e, s.z, s.y) - world.land(s.x - e, s.z, s.y)) / (2 * e), gz = (world.land(s.x, s.z + e, s.y) - world.land(s.x, s.z - e, s.y)) / (2 * e), gl = Math.hypot(gx, gz);
      if (gl < STEEP) break; // (a slope you can run up)
      const nx = -gx / gl, nz = -gz / gl, push = Math.min(0.5, (h - s.y) / gl + 0.01); s.x += nx * push; s.z += nz * push;
      const vn = s.vx * nx + s.vz * nz; if (vn < 0) { s.vx -= nx * vn; s.vz -= nz * vn; }
      s.wall = [nx, nz];
    }
    if (inCave(s.y)) { const top = getCave().roofAt(s.x, s.z) - H; if (s.y > top && s.vy > 0) { s.y = Math.max(prevY, top); s.vy = 0; } }
    // catching a ledge: in the air, pushing towards one that's between your knees and just over your head
    s.pullT = Math.max(0, (s.pullT || 0) - dt);
    const push = Math.hypot(input.mx, input.mz);
    if (!wasGrounded && !s.sled && s.pullT <= 0 && push > 0.35 && s.vy < 3.5 && s.vy > -16 && !s.glide) {
      const ux = input.mx / push, uz = input.mz / push, near2 = world.groundAt(s.x + ux * (r + 0.4), s.z + uz * (r + 0.4), s.y + PULL - STEP_HEIGHT - 0.05, 0.1), far2 = near2.col ? near2 : world.groundAt(s.x + ux * (r + 1.15), s.z + uz * (r + 1.15), s.y + PULL - STEP_HEIGHT - 0.05, 0.1);
      const up = far2.y - s.y; // (open ground only counts if it's level enough up there to stand on)
      if (up > 0.25 && up <= PULL && (far2.col ? !far2.col.npc : slopeDown(world, s.x + ux * (r + 1.15), s.z + uz * (r + 1.15), far2.y) < STEEP)) {
        s.vy = Math.sqrt(2 * GRAVITY * (up + 0.3)); const v = Math.max(3.4, Math.min(6, Math.hypot(s.vx, s.vz))); s.vx = ux * v; s.vz = uz * v; s.pullT = 0.7; s.pulled = true; s.jumps = Math.max(s.jumps, 1);
      }
    }
  }
  // ground
  const g = world.groundAt(s.x, s.z, Math.max(s.y, prevY), r);
  // (on a slope that's too steep there's nothing to stand on: down you slide)
  if (hills && !g.col && !s.sled && s.pullT <= 0 && s.y <= g.y + 0.35 && slopeDown(world, s.x, s.z, g.y) > STEEP) {
    slip = true; const e = 0.45, gx = (world.land(s.x + e, s.z, g.y) - world.land(s.x - e, s.z, g.y)) / (2 * e), gz = (world.land(s.x, s.z + e, g.y) - world.land(s.x, s.z - e, g.y)) / (2 * e), gl = Math.hypot(gx, gz) || 1;
    s.vx -= (gx / gl) * 16 * dt; s.vz -= (gz / gl) * 16 * dt; const sp = Math.hypot(s.vx, s.vz); if (sp > 9) { s.vx *= 9 / sp; s.vz *= 9 / sp; }
    if (s.y <= g.y) { s.y = g.y; s.vy = Math.max(s.vy, -Math.min(14, sp * gl + 2)); } s.glide = false;
  }
  // a sled stays on the snow over the brow of a slope at any speed and frame rate (the drop in one step grows with
  // speed); kickers and roof edges still launch you, since those aren't open ground
  const glue = s.sled ? (!s.groundCol && !g.col ? Math.max(0.5, Math.hypot(s.vx, s.vz) * dt * 1.1) : 0.5) : 0.4;
  const snap = wasGrounded && s.vy <= 0 && s.y - g.y < glue;
  if (!slip && (s.y <= g.y + 0.001 || snap)) {
    s.glide = false;
    if (!wasGrounded && s.airT > 0.25) s.landed = Math.min(1, -s.vy / 20);
    s.y = g.y;
    if (s.vy < 0) s.vy = 0;
    s.grounded = true; s.jumps = 0; s.coyote = 0.12; s.airT = 0;
    s.groundCol = g.col; s.padT = 0;
    if (!(g.col && g.col.spring)) { s.springV = 0; s.springN = 0; }
    if (g.col && g.col.pad && !s.sled) {
      const P = g.col.pad;
      if (geyserErupting(P, world.time || 0, world.fastGeysers)) {
        // snow geyser: launch so the flight ends at the pad's landing spot
        s.vx = (P.tx - s.x) / P.t; s.vz = (P.tz - s.z) / P.t; s.vy = P.up;
        s.grounded = false; s.jumps = 1; s.coyote = 0; s.padT = P.t + 0.15; s.padded = 1; s.slideT = 0; s.rollT = 0;
      } else {
        // between eruptions it just burbles: a little hop straight up
        s.vy = P.hop || 8; s.grounded = false; s.jumps = 1; s.coyote = 0; s.padded = 4;
      }
      s.groundCol = null;
    } else if (g.col && g.col.spring && !s.sled) {
      // springboard: boing! (jump as you land to go higher each time)
      const timed = s.jumpBuf > 0 || !!input.jump, prev = s.springV;
      const v = springNext(prev, timed, g.col.spring, world.springBoost || 1);
      const chained = timed && prev > 0;
      s.vy = v; s.springV = v; s.springN = chained ? s.springN + 1 : 0;
      s.vx *= SPRING.keep; s.vz *= SPRING.keep;
      s.grounded = false; s.jumps = 2; s.coyote = 0; s.jumpBuf = 0; s.slideT = 0; s.rollT = 0; s.padded = chained ? 3 : 2;
      s.groundCol = null;
    }
    if (g.col && g.col.conveyor) {
      const c = g.col, v = c.conveyor;
      s.x += c.sin * v * dt; s.z += c.cos * v * dt;
    }
    // slope launch for ramps when sledding fast: keep upward velocity off kickers
  } else {
    if (wasGrounded && s.sled && g.col === null && s.groundCol && s.groundCol.t === 'r') {
      // left a kicker: give an upward pop proportional to speed
      const sp = Math.hypot(s.vx, s.vz);
      s.vy = Math.max(s.vy, sp * 0.42);
    }
    s.grounded = false; s.coyote -= dt; s.airT += dt; s.groundCol = null;
  }
  if (s.x > WORLD_HALF + 200) { // up on top of Mount Marzipan (v0.44): a round square with a railing of snow
    const dx = s.x - TOP.x, dz = s.z - TOP.z, d = Math.hypot(dx, dz), R = TOP.r - 0.8; if (d > R) { const nx = dx / d, nz = dz / d, v = s.vx * nx + s.vz * nz; s.x = TOP.x + nx * R; s.z = TOP.z + nz * R; if (v > 0) { s.vx -= nx * v; s.vz -= nz * v; } }
    const h = world.land(s.x, s.z, s.y); if (s.y < h - 2) s.y = h; return s;
  }
  const lim = WORLD_HALF - 1.2;
  if (s.x < -lim) { s.x = -lim; s.vx = Math.max(0, s.vx); }
  if (s.x > lim) { s.x = lim; s.vx = Math.min(0, s.vx); }
  if (s.z > lim) { s.z = lim; s.vz = Math.min(0, s.vz); }
  if (s.z < NORTH + 1.2) { s.z = NORTH + 1.2; s.vz = Math.max(0, s.vz); }
  { const h = world.land(s.x, s.z, s.y); if (s.y < h - 2) s.y = h; }
  return s;
}

// Keep a mover inside a circular arena (battle modes).
export function confine(s, cx, cz, r) {
  const dx = s.x - cx, dz = s.z - cz, d = Math.hypot(dx, dz);
  if (d > r) { s.x = cx + (dx / d) * r; s.z = cz + (dz / d) * r; const vn = (s.vx * dx + s.vz * dz) / d; if (vn > 0) { s.vx -= (dx / d) * vn; s.vz -= (dz / d) * vn; } return true; }
  return false;
}

// Advance a snowball. b: {x,y,z,vx,vy,vz,r,g,bounce}. Returns hit or null.
// Optional personality: b.hop (candy cane: springy boings along the ground that keep their forward speed, and
// it bursts on walls instead of bouncing off them) and b.wob [accel, freq, phase] (blizzard: a sideways
// flutter). v0.19 (see ballInit in shared/sim/rules.js): b.skim (ice puck: low skips that keep its speed),
// b.boom (boomerang: flies a loop out to the aim point and home), b.roll (Avalanche Roller: lands, then rolls
// along the snow, pulled downhill and growing), b.life (Gusty Fan puffs melt away after that long). All plain
// arithmetic on the ball and the terrain, so the server and every client fly the same path.
// The ground under a snowball up in a delve: the top of the floor (or belt, crate, shelf) below it, not the terrain
// far beneath. (Nothing a ball is meant to hit side-on counts: the ribbon cannon, the boilers.) -Infinity if none.
function pocketFloor(world, x, z, y) {
  let best = -Infinity;
  for (const c of world.query(x, z, 0.05, pocketFloor.q || (pocketFloor.q = []))) {
    if (!c.delve || c.ceiling || c.soft || c.dtarget || c.boiler !== undefined) continue;
    const t = topAt(c, x, z, 0);
    if (t > best && t <= y + 0.05) best = t;
  }
  return best;
}
const UP = [0, 1, 0];

export function stepBall(b, dt, world, onCollider) {
  const sp = Math.hypot(b.vx, b.vy, b.vz);
  const n = Math.max(1, Math.ceil((sp * dt) / 0.4));
  const sdt = dt / n;
  const q = stepBall.q || (stepBall.q = []);
  const T = world.T;
  // (in a delve, high above the world, the floor is the ground and its rooms are the sky)
  const pocket = b.y > POCKET_MIN_Y, cave = inCave(b.y);
  const groundY = cave ? (x, z) => getCave().floorAt(x, z) : pocket ? (x, z, y) => pocketFloor(world, x, z, y) : (x, z) => T.heightAt(x, z);
  const groundN = pocket ? () => UP : (x, z) => T.normalAt(x, z);
  const top = cave ? CAVE_HI : pocket ? POCKET_Y + 80 : 220;
  for (let i = 0; i < n; i++) {
    if (b.life && (b.lt = (b.lt || 0) + sdt) > b.life) return { kind: 'gone', x: b.x, y: b.y, z: b.z };
    let g = b.g;
    if (b.boom) {
      // the loop: velocity straight from the path's shape (out and back along the aim, swinging to the side)
      const B = b.boom; b.bt = (b.bt || 0) + sdt;
      const u = b.bt / B[6];
      if (u < 1) {
        const vF = ((Math.PI * B[4]) / B[6]) * Math.cos(Math.PI * u), vS = ((2 * Math.PI * B[5]) / B[6]) * Math.cos(2 * Math.PI * u);
        b.vx = B[0] * vF + B[2] * vS; b.vz = B[1] * vF + B[3] * vS; b.vy *= Math.exp(-4 * sdt); g = 0;
        // it glides at about chest height, lifting over bumps in the snow rather than ploughing into them
        const lift = 1.1 - (b.y - groundY(b.x, b.z, b.y));
        if (lift > 0) b.vy += lift * 10 * sdt;
      }
    }
    if (b.rolling) {
      // rolling on the snow: pulled downhill, slowed a little by the snow, never quite stopping
      const nr = groundN(b.x, b.z);
      b.vx += nr[0] * ROLL.pull * sdt; b.vz += nr[2] * ROLL.pull * sdt;
      const k = Math.max(0, 1 - ROLL.drag * sdt); b.vx *= k; b.vz *= k;
      let hs = Math.hypot(b.vx, b.vz) || 0.001;
      if (hs > ROLL.max) { b.vx *= ROLL.max / hs; b.vz *= ROLL.max / hs; hs = ROLL.max; } else if (hs < ROLL.min) { b.vx *= ROLL.min / hs; b.vz *= ROLL.min / hs; hs = ROLL.min; }
      // ...and gathering snow as it goes: bigger, harder hitting, wider splash
      b.rt = (b.rt || 0) + sdt;
      b.r = Math.min(b.r0 * ROLL.grow, b.r + b.r0 * 0.12 * hs * sdt);
      const s = b.r / b.r0; b.dmg = b.dmg0 * Math.pow(s, 0.75); b.splash = b.spl0 * s; b.knock = (b.kn0 || 0) * Math.sqrt(s);
      if (b.rt > ROLL.time) return { kind: 'ground', x: b.x, y: groundY(b.x, b.z, b.y), z: b.z };
      b.vy = 0;
    } else b.vy -= g * sdt;
    if (b.wob) {
      b.wt = (b.wt || 0) + sdt;
      const hs = Math.hypot(b.vx, b.vz) || 1, a = b.wob[0] * Math.sin(b.wt * b.wob[1] + b.wob[2]) * sdt;
      b.vx += (b.vz / hs) * a; b.vz -= (b.vx / hs) * a;
    }
    b.px = b.x; b.py = b.y; b.pz = b.z;
    b.x += b.vx * sdt; b.y += b.vy * sdt; b.z += b.vz * sdt;
    const h = groundY(b.x, b.z, b.py);
    if (b.rolling) {
      // stays on the snow; rolls off a ledge (a drop of more than half a metre) and falls
      if (h < b.y - b.r - 0.5) { b.rolling = false; b.vy = 0; } else b.y = h + b.r;
    }
    if (b.y - b.r <= h && !b.rolling) {
      if (b.roll) {
        // touchdown: it keeps going, rolling
        b.rolling = true; b.y = h + b.r; b.vy = 0; b.vx *= 0.85; b.vz *= 0.85; b.bounced = true; continue;
      }
      if (b.bounce > 0 && b.hop) {
        // boing: up off the snow with a springy minimum height, still rolling on toward the target
        b.vy = Math.max(5.5, Math.abs(b.vy) * 0.72); b.vx *= 0.9; b.vz *= 0.9;
        b.y = h + b.r + 0.01; b.bounce--; b.bounced = true; continue;
      }
      if (b.bounce > 0 && b.skim) {
        // skip: a low hop off the snow, keeping nearly all its speed, like a flat stone on a pond
        b.vy = Math.max(2.6, Math.abs(b.vy) * 0.3); b.vx *= 0.96; b.vz *= 0.96;
        b.y = h + b.r + 0.01; b.bounce--; b.bounced = true; continue;
      }
      if (b.bounce > 0) {
        const nrm = groundN(b.x, b.z);
        reflect(b, nrm, 0.6); b.y = h + b.r + 0.01; b.bounce--; b.bounced = true; continue;
      }
      b.y = h + b.r * 0.5;
      return { kind: 'ground', x: b.x, y: h, z: b.z };
    }
    if (cave && b.y > getCave().roofAt(b.x, b.z)) return { kind: 'ground', x: b.px, y: b.py, z: b.pz };
    if (Math.abs(b.x) > WORLD_HALF + 70 || b.z > WORLD_HALF + 70 || b.z < NORTH - 70 || b.y > top || (pocket && b.y < POCKET_MIN_Y)) return { kind: 'gone', x: b.x, y: b.y, z: b.z };
    for (const c of world.query(b.x, b.z, b.r, q)) {
      if (c.soft || !sphereOverlaps(c, b.x, b.y, b.z, b.r)) continue;
      if (c.bop && b.bopped !== c.id) { if ((b.bops | 0) >= 4) return { kind: 'gone', x: b.x, y: b.y, z: b.z }; bopBall(b, c); break; }
      if (onCollider && onCollider(c, b) === false) continue;
      // walkable tops (roofs, wall-walks, snow blocks) boing a candy cane (and skip a puck) just like the ground
      if (b.bounce > 0 && (b.hop || b.skim) && c.y1 !== undefined && b.py - b.r >= c.y1 - 0.15 && b.vy < 0) {
        b.x = b.px; b.y = b.py; b.z = b.pz;
        if (b.skim) { b.vy = Math.max(2.6, Math.abs(b.vy) * 0.3); b.vx *= 0.96; b.vz *= 0.96; } else { b.vy = Math.max(5.5, Math.abs(b.vy) * 0.72); b.vx *= 0.9; b.vz *= 0.9; }
        b.bounce--; b.bounced = true; break;
      }
      if (b.bounce > 0 && !b.hop && !b.skim && !c.build) {
        const nrm = surfaceNormal(c, b.px, b.py, b.pz);
        b.x = b.px; b.y = b.py; b.z = b.pz;
        reflect(b, nrm, 0.6); b.bounce--; b.bounced = true; break;
      }
      return { kind: 'col', col: c, x: b.px, y: b.py, z: b.pz };
    }
  }
  return null;
}

// A Bop Seal knocks a snowball on with its nose: whatever kind it is, it leaves from just above the nose as a plain
// ball on an arc that comes down on the seal's target (the Room and every client do the same sum).
function bopBall(b, c) {
  const [tx, ty, tz] = c.bop, d = Math.hypot(tx - c.x, tz - c.z), ux = (tx - c.x) / d, uz = (tz - c.z) / d;
  b.boom = null; b.wob = null; b.rolling = false; b.roll = null; b.hop = null; b.skim = null; b.bounce = 0; b.life = 0;
  b.g = 12; b.r = Math.min(b.r, 0.3);
  b.x = c.x + ux * (c.r + b.r + 0.05); b.z = c.z + uz * (c.r + b.r + 0.05); b.y = c.y0 + 1.5; b.px = b.x; b.py = b.y; b.pz = b.z;
  const t = Math.hypot(tx - b.x, tz - b.z) / SEAL.speed;
  b.vx = (tx - b.x) / t; b.vz = (tz - b.z) / t; b.vy = (ty - b.y) / t + (b.g * t) / 2;
  b.bopped = c.id; b.bops = (b.bops | 0) + 1; b.age = Math.min(b.age || 0, 1);
}
function reflect(b, n, damp) {
  const d = b.vx * n[0] + b.vy * n[1] + b.vz * n[2];
  b.vx = (b.vx - 2 * d * n[0]) * damp; b.vy = (b.vy - 2 * d * n[1]) * damp; b.vz = (b.vz - 2 * d * n[2]) * damp;
}

// Squared distance between segment AB and a vertical capsule at (px,py..py+h,pz).
export function segCapsuleHit(ax, ay, az, bx, by, bz, px, py, pz, h, r) {
  // sample segment at a few points: snowballs move < 0.4m per substep so this is plenty.
  for (let i = 0; i <= 4; i++) {
    const t = i / 4;
    const x = ax + (bx - ax) * t, y = ay + (by - ay) * t, z = az + (bz - az) * t;
    const cy = Math.max(py + 0.15, Math.min(py + h, y));
    const dx = x - px, dy = y - cy, dz = z - pz;
    if (dx * dx + dy * dy + dz * dz < r * r) return { x, y, z };
  }
  return null;
}
