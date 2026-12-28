// Snow hockey (v0.49), the part both sides share: the rink's walls, how the puck slides, and the sums the skaters live by.
// The puck is packed snow, so it picks more up as it goes: the longer nobody scores the bigger (and easier to hit, and
// slower) it gets, and a really big one counts double. Pure arithmetic: the Room runs it (shared/sim/Hockey.js) and every
// screen runs the same steps in between (client/js/game/HockeyView.js).
import { RINK, ICE_Y } from './aurora.js';

export { RINK };
export const GOAL = { w: 4.4, h: 1.75, d: 2.3 };                // how wide and high its mouth is, and how deep
export const GATE = 3.4;                                       // the way in, in the middle of the north side
export const PUCK = { r0: 0.42, r1: 0.92, big: 0.74, grow: 0.0011, slow: 0.42, hold: 0.85, max: 25, bounce: 0.74 };
export const HOCKEY = { side: 3, goals: 5, time: 180, face: 3.2, party: 4.2, end: 18, join: 6, shot: 21, pass: 15.5, reach: 1.2, steal: 1.05, stick: 1.12, pace: 0.82, carry: 0.86, tumble: 1.5, puff: 20 };  // (pace: how your own speed compares with a run across the lake: a rink's a small place)
export const TEAMS = ['peppermint', 'frost'], NAMES = { peppermint: 'Peppermints', frost: 'Icicles' };
// peppermint's goal is the west one, so they play towards the east (+x); frost the other way
export const towards = (team) => (team === 'peppermint' || team === 0 ? 1 : -1);
export const BENCH = { peppermint: { x: RINK.x - 8.4, z: RINK.z - RINK.hd - 2.6 }, frost: { x: RINK.x + 8.4, z: RINK.z - RINK.hd - 2.6 } };
export const SCORE_AT = { x: RINK.x, z: RINK.z + RINK.hd + 2.6 };
export const REF_AT = { x: RINK.x - 3.0, z: RINK.z - RINK.hd - 1.9 };
// where everybody lines up: [how far back from the middle, across]
export const SPOTS = [[2.2, 0], [5.6, -4.6], [5.6, 4.6]];
export const spotOf = (team, i) => { const d = towards(team), q = SPOTS[i % 3]; return [RINK.x - d * q[0], RINK.z + q[1]]; };
export const worth = (r) => (r >= PUCK.big ? 2 : 1);
export const ICE = ICE_Y;

// Keeps a round thing (radius r) inside the boards: { x, z, vx, vz } in the world. Returns how hard it hit them, or 0.
// mouth: let it into the goals (the puck goes in; people and penguins don't)
export function boards(o, r, bounce = 0, mouth = false) {
  let x = o.x - RINK.x, z = o.z - RINK.z, nx = 0, nz = 0; const hw = RINK.hw - r, hd = RINK.hd - r, R = Math.max(0.3, RINK.r - r), cx = Math.abs(x) - (hw - R), cz = Math.abs(z) - (hd - R);
  if (mouth && Math.abs(z) < GOAL.w / 2 - r * 0.6 && Math.abs(x) > hw - 0.5) return 0;
  if (cx > 0 && cz > 0) { const d = Math.hypot(cx, cz); if (d <= R) return 0; nx = -Math.sign(x) * cx / d; nz = -Math.sign(z) * cz / d; x -= -nx * (d - R); z -= -nz * (d - R); }
  else if (Math.abs(x) > hw) { nx = -Math.sign(x); x = Math.sign(x) * hw; } else if (Math.abs(z) > hd) { nz = -Math.sign(z); z = Math.sign(z) * hd; } else return 0;
  o.x = RINK.x + x; o.z = RINK.z + z; const v = o.vx * nx + o.vz * nz; if (v < 0) { o.vx -= (1 + bounce) * v * nx; o.vz -= (1 + bounce) * v * nz; return -v; } return 0;
}
// one step of a loose puck { x, z, vx, vz, r }. Returns { hit: how hard it hit the boards, goal: whose goal it's in (or null) }
export function stepPuck(p, dt) {
  const sp = Math.hypot(p.vx, p.vz); if (sp > 1e-3) { const k = Math.max(0, sp - (PUCK.hold + sp * PUCK.slow * (0.7 + p.r * 0.7)) * dt) / sp; p.vx *= k; p.vz *= k; }
  // (in short hops, so a hard shot can't get through anything)
  const n = Math.max(1, Math.ceil(sp * dt / 0.3)); let hit = 0;
  for (let i = 0; i < n; i++) {
    p.x += p.vx * dt / n; p.z += p.vz * dt / n; const x = p.x - RINK.x; p.r = Math.min(PUCK.r1, p.r + sp * dt / n * PUCK.grow);
    if (Math.abs(x) > RINK.hw - 0.1 && Math.abs(p.z - RINK.z) < GOAL.w / 2) return { hit, goal: x < 0 ? 0 : 1 };
    hit = Math.max(hit, boards(p, p.r * 0.9, PUCK.bounce, true));
  }
  return { hit, goal: null };
}
// Where somebody's stick has the puck: a little way out in front of them
export const atStick = (x, z, yaw, r = PUCK.r0) => [x + Math.sin(yaw) * (HOCKEY.stick + r * 0.5), z + Math.cos(yaw) * (HOCKEY.stick + r * 0.5)];
// Which way a shot goes: the way you're looking, helped a little towards the goal or a friend if that's nearly what you meant.
// mates: [{ x, z }]. Returns { a: angle, v: speed, pass: who it's for (index) or -1 }
export function aimShot(x, z, yaw, team, mates = []) {
  const d = towards(team), gx = RINK.x + d * RINK.hw, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), D = Math.hypot(gx - x, RINK.z - z);
  // the goal's two posts as angles: inside them is a shot on goal, near them gets pulled in
  const e = GOAL.w / 2 - 0.75, a0 = Math.atan2(gx - x, RINK.z - e - z), a1 = Math.atan2(gx - x, RINK.z + e - z), mid = Math.atan2(gx - x, RINK.z - z), half = Math.abs(wrap(a1 - a0)) / 2, off = wrap(yaw - mid), near = Math.abs(off) - half, help = D < 26 ? 0.24 : 0.12;
  if (near <= 0) return { a: yaw, v: HOCKEY.shot, pass: -1 }; if (near < help) return { a: mid + Math.sign(off) * half * 0.9, v: HOCKEY.shot, pass: -1 };
  let best = -1, bd = 0.3; mates.forEach((m, i) => { const l = Math.hypot(m.x - x, m.z - z); if (l < 2.5 || l > 26) return; const w = Math.abs(wrap(Math.atan2(m.x - x, m.z - z) - yaw)); if (w < bd) { bd = w; best = i; } });
  if (best >= 0) { const m = mates[best], l = Math.hypot(m.x - x, m.z - z), t = l / HOCKEY.pass; return { a: Math.atan2(m.x + (m.vx || 0) * t * 0.8 - x, m.z + (m.vz || 0) * t * 0.8 - z), v: Math.min(HOCKEY.shot, HOCKEY.pass + l * 0.22), pass: best }; }
  return { a: yaw, v: HOCKEY.shot, pass: -1 };
}
