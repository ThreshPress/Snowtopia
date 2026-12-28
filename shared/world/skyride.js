// Starlight Night (v0.32): Pip's first flight. It starts as a run: out of the paddock, up the path, twice off a
// springboard (oof), through the shower of starlight under the Great Tree, and off the third one, up and away. Then
// all of Snowball Kingdom from the air: over the lake, up the mountain, through the forest, over the Hamlet and the Keep,
// out past the lighthouse, up into the northern lights and home again.
// Like the Fjord Run (fjord.js), a flyer is `s` metres along a line in the sky, `u` metres to the right of it and
// `h` metres above it, so it's smooth at any frame rate, nobody can get lost, and the Room can check it.
import { getTerrain } from './terrain.js';
import { barnAt } from './herd.js';
import { rng } from '../math.js';

const G0 = barnAt(0, 9.2), G1 = barnAt(0, 13.5);
// [x, z, y, half-width]; y null means along the ground
const POINTS = [
  [...barnAt(0, 7.6), null, 0.8], [...G0, null, 0.8], [...G1, null, 0.7], [22.6, -21, null, 1.4], [16.6, -15.3, null, 0.7], [16.6, -11, null, 1.0], [13.4, -6.2, null, 1.4], [10.6, -1.8, null, 1.5], [9.6, 3, null, 1.5], [5.8, 7.2, null, 1.6], [2.6, 10.8, null, 1.6], [0.4, 15.5, null, 1.7], [0, 21, null, 1.8], [0, 27, null, 2],
  [1.5, 36, 7.5, 3], [7.5, 44.5, 13, 3], [20, 46.5, 15, 5], [35.5, 37, 13, 5], [51, 26, 8, 5], [66, 16, 3.6, 5], [78, 4, 1.8, 5], [88, -7, 2.4, 5], [95, -23, 9.5, 5],
  [89, -42, 16, 5], [70, -62, 19, 5], [53, -78, 19, 5], [40, -94, 25, 5], [27, -110, 33, 5], [12, -124, 42, 5], [-7, -131, 47, 5], [-28, -126, 46, 5],
  [-48, -110, 38, 5], [-66, -90, 27, 5], [-82, -68, 18, 5], [-93, -46, 14, 4.5], [-99, -24, 13.2, 4], [-93, -4, 13, 4], [-96, 16, 13.2, 4.5], [-94, 38, 14, 5],
  [-86, 58, 14.5, 5], [-72, 76, 13.5, 5], [-54, 90, 16.5, 5], [-34, 100, 20, 5], [-14, 108, 21.5, 5], [2, 124, 21, 5], [12, 144, 17.5, 5],
  [22, 164, 4, 5], [34, 184, -10, 5], [38, 206, -17.5, 5], [24, 226, -20, 5], [0, 232, -20, 5], [-24, 222, -15, 5], [-42, 202, -4, 5], [-52, 178, 10, 5],
  [-52, 152, 24, 5], [-42, 126, 37, 5], [-24, 104, 48, 5], [0, 86, 55, 5], [22, 66, 57, 5], [34, 42, 53, 5], [32, 18, 45, 5],
  [18, -4, 37, 5], [-2, -20, 31, 5], [-21, -12, 26.5, 5], [-23, 8, 23, 5], [-8, 22, 20, 5], [14, 22, 17.5, 5], [30, 10, 15.5, 4], [38, -6, 12, 3], [38, -17, 8, 2], [34.6, -25.6, 3.8, 1], [...barnAt(0, 8.8), 1.5, 0.4], [...barnAt(0, 7.2), 1.0, 0.3],
];
export const FLY = {
  run: 10.5, cruise: 16, boost: 23, accel: 7, ease: 4.5,  // speeds (m/s): on the ground, in the air, through a star ring
  steer: 8.5, lift: 7.2, grip: 5.5,                       // how fast you slide about the sky, and how quickly you get there
  up: 3.2,                                                // how far above or below the line you can go
  ring: 1.8, g: 15, hop: 6.6, boostT: 1.2, trickT: 0.75,
  grab: 1.7, pull: 3.2,                                   // starlight you catch, and starlight that drifts over to you
  lead: 3.2,                                              // seconds on Pip's back before the off
  top: 27, limit: 210,                                    // the Room's checks
  popAhead: 46, popGap: 0.28,                             // balloons: how far you can throw from up here, and how often
};
const STEP = 1.5;
let RIDE = null;
export function getRide() {
  if (RIDE) return RIDE;
  const T = getTerrain(), raw = [], pt = POINTS.map(([x, z, y, w]) => [x, y === null ? T.heightAt(x, z) : y, z, w, y === null ? 1 : 0]), P = (i) => pt[Math.max(0, Math.min(pt.length - 1, i))];
  for (let i = 0; i < pt.length - 1; i++) {
    const a = P(i - 1), b = P(i), c = P(i + 1), d = P(i + 2);
    for (let k = 0; k < 20; k++) {
      const t = k / 20, t2 = t * t, t3 = t2 * t;
      raw.push([0, 1, 2, 3, 4].map((m) => (m > 2 ? b[m] + (c[m] - b[m]) * t : 0.5 * (2 * b[m] + (c[m] - a[m]) * t + (2 * a[m] - 5 * b[m] + 4 * c[m] - d[m]) * t2 + (3 * b[m] - a[m] - 3 * c[m] + d[m]) * t3))));
    }
  }
  raw.push([...pt[pt.length - 1]]);
  for (let pass = 0; pass < 40; pass++) for (let i = 1; i < raw.length - 1; i++) for (let m = 0; m < 4; m++) raw[i][m] += ((raw[i - 1][m] + raw[i + 1][m]) / 2 - raw[i][m]) * 0.9;
  const pts = []; let need = 0, len = 0;
  for (let i = 0; i < raw.length - 1; i++) {
    const a = raw[i], b = raw[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    while (need <= len + l) { const k = (need - len) / (l || 1); pts.push(a.map((v, m) => v + (b[m] - v) * k)); need += STEP; }
    len += l;
  }
  const n = pts.length, L = (n - 1) * STEP, A = () => new Float64Array(n), x = A(), y = A(), z = A(), w = A(), yaw = A(), tilt = A(), low = A(), k = A();
  let lift = 0; while (lift < n && pts[lift][4] > 0.02) lift++; // (where the ground ends: the third springboard)
  const up = lift * STEP;
  for (let i = 0; i < n; i++) { x[i] = pts[i][0]; z[i] = pts[i][2]; w[i] = pts[i][3]; y[i] = i < lift ? T.heightAt(x[i], z[i]) : pts[i][1]; }
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1);
    let v = Math.atan2(x[b] - x[a], z[b] - z[a]);
    if (i) { while (v - yaw[i - 1] > Math.PI) v -= Math.PI * 2; while (v - yaw[i - 1] < -Math.PI) v += Math.PI * 2; }
    yaw[i] = v; tilt[i] = Math.atan2(y[b] - y[a], Math.hypot(x[b] - x[a], z[b] - z[a]) || 1);
  }
  for (let i = 0; i < n; i++) { const a = Math.max(0, i - 4), b = Math.min(n - 1, i + 4); k[i] = (yaw[b] - yaw[a]) / ((b - a) * STEP); }
  // how low you may dip here without your hooves in the snow (the Room and the game clamp to the same thing)
  for (let i = 0; i < n; i++) {
    let g = -99; const c = Math.cos(yaw[i]), s = Math.sin(yaw[i]);
    for (const u of [-1, -0.5, 0, 0.5, 1]) { const px = x[i] - c * u * w[i], pz = z[i] + s * u * w[i]; g = Math.max(g, Math.abs(pz) < 152 ? T.heightAt(px, pz) : -25.5); }
    low[i] = i < lift ? 0 : Math.max(-FLY.up, Math.min(0, g + 1.1 - y[i]));
  }
  RIDE = { n, L, x, y, z, w, yaw, tilt, low, k, up, start: 1.5, land: L - 2 };
  Object.assign(RIDE, sky(RIDE));
  return RIDE;
}
// the line at s
export function rideAt(F, s, o = {}) {
  const q = Math.max(0, Math.min(F.L - 1e-6, s)) / STEP, i = Math.floor(q), f = q - i, j = Math.min(F.n - 1, i + 1);
  for (const m of ['x', 'y', 'z', 'w', 'yaw', 'tilt', 'low', 'k']) o[m] = F[m][i] + (F[m][j] - F[m][i]) * f;
  return o;
}
// a place beside it: [x, y, z, yaw, tilt]
export function ridePoint(F, s, u = 0, h = 0) { const c = rideAt(F, s); return [c.x - Math.cos(c.yaw) * u, c.y + h, c.z + Math.sin(c.yaw) * u, c.yaw, c.tilt]; }
// which stretch of the ride someone is on, near where they were: { s, u, h } or null
export function rideFind(F, x, y, z, hint, ahead = 40) {
  let best = -1, bd = 1e9;
  for (let i = Math.max(0, Math.floor((hint - 6) / STEP)), e = Math.min(F.n - 1, Math.ceil((hint + ahead) / STEP)); i <= e; i++) { const d = (F.x[i] - x) ** 2 + (F.y[i] - y) ** 2 * 0.25 + (F.z[i] - z) ** 2; if (d < bd) { bd = d; best = i; } }
  if (best < 0) return null;
  const c = Math.cos(F.yaw[best]), s = Math.sin(F.yaw[best]), dx = x - F.x[best], dz = z - F.z[best];
  const along = dx * s + dz * c, u = -dx * c + dz * s, S = Math.max(0, Math.min(F.L, best * STEP + along)), q = rideAt(F, S);
  if (Math.abs(u) > q.w + 2.5 || Math.abs(along) > 6) return null;
  const h = y - q.y; if (h > FLY.up + 9 || h < q.low - 2) return null;
  return { s: S, u, h };
}

// ---------------------------------------------------------------- what's up there
// springboards on the way out, starlight to catch, star rings to fly through, and Frost Imps who've tied themselves
// to balloons to pinch some of it
function sky(F) {
  const R = rng(2412), stars = [], rings = [], imps = [], W = (s) => rideAt(F, s).w, put = (s, u, h) => { const q = rideAt(F, s); stars.push({ s, u: Math.max(-q.w + 0.5, Math.min(q.w - 0.5, u)), h: Math.max(q.low + 0.5, Math.min(FLY.up, h)) }); };
  const near = (x, z, a, b) => { let best = a, bd = 1e9; for (let s = a; s < b; s += 1) { const q = rideAt(F, s), d = Math.hypot(q.x - x, q.z - z); if (d < bd) { bd = d; best = s; } } return best; };
  const boards = [near(17.5, -16.2, 0, F.up), near(10.6, 4, 0, F.up), F.up - 0.5];
  // the shower under the Great Tree: starlight coming down all over the path
  const shower = [boards[1] + 3, boards[2] - 7];
  for (let s = shower[0]; s < shower[1]; s += 1.7) put(s, (R() - 0.5) * 2.8, 0.9);
  // up in the air: a new little pattern every thirty-odd metres
  let i = 0, side = 1;
  // (nothing but a little starlight on the bend round the ice where Jack Frost's sitting: you should see him)
  const quiet = near(14, 230, 760, 1010);
  for (let s = F.up + 22; s < F.land - 58; i++) {
    if (s > quiet - 62 && s < quiet + 14) { for (let k = 0; k < 3; k++) put(s + k * 3, -2.4, 0.4); s += 22; i--; continue; }
    side = -side; const w = W(s) - 0.9, kind = [0, 1, 2, 3, 4, 1, 5, 2][i % 8];
    if (kind === 0) { for (let k = 0; k < 7; k++) put(s + k * 2.6, side * (w * 0.55 - k * w * 0.18), 0.2 + Math.sin(k * 0.5) * 0.8); s += 26; }                 // a slant across
    else if (kind === 1) { rings.push({ s: s + 4, u: side * w * 0.45, h: 0.6 * side }); for (let k = 0; k < 5; k++) put(s + 8 + k * 2.6, side * w * 0.45 * (1 - k * 0.2), 0.6 * side); s += 29; } // a ring, and a trail out of it
    else if (kind === 2) { for (let k = 0; k < 9; k++) put(s + k * 1.9, Math.sin(k * 0.8) * w * 0.6, Math.cos(k * 0.8) * 1.7 + 0.2); s += 26; }                    // a corkscrew
    else if (kind === 3) { imps.push({ s: s + 16, u: side * w * 0.5, h: 0.9, k: imps.length }, { s: s + 21, u: -side * w * 0.45, h: 0.1, k: imps.length + 1 }); s += 30; }   // imps!
    else if (kind === 4) { for (let k = 0; k < 6; k++) { put(s + k * 2.3, -w * 0.5, 1.1); if (k % 2) put(s + k * 2.3, w * 0.5, -0.6); } s += 24; }                   // high road, low road
    else { rings.push({ s: s + 3, u: 0, h: 1.2 }, { s: s + 13, u: -side * w * 0.5, h: -0.4 }); for (let k = 0; k < 4; k++) put(s + 6 + k * 2, -side * w * 0.12 * k, 1.1 - k * 0.4); s += 28; }
  }
  // down the last spiral, one long glittering line home
  for (let k = 0; k < 12; k++) put(F.land - 52 + k * 2.7, Math.sin(k * 0.55) * 1.4, 0.2);
  return { stars, rings, imps, boards, shower, near };
}
export const IMP_STARS = 3; // (what an imp was holding on to)

// ---------------------------------------------------------------- flying
export function newFlyer(F) { return { s: F.start, u: 0, h: 0, v: 0, vu: 0, vh: 0, air: false, up: false, boostT: 0, trickT: 0, hop: 0, got: new Uint8Array(F.stars.length), rung: new Uint8Array(F.rings.length), ev: null, n: 0 }; }
const HOPS = [5.4, 7.4]; // the first two springboards (up, over... and down)
// one small step. inp: { x: -1..1 (right), y: -1..1 (up), trick }. ev says what just happened.
export function stepFlyer(r, inp, dt, F, on) {
  r.ev = null; r.star = -1; if (!on) return r;
  const q = rideAt(F, r.s), flying = r.s >= F.up;
  r.boostT = Math.max(0, r.boostT - dt); r.trickT = Math.max(0, r.trickT - dt);
  const want = !flying ? FLY.run : r.boostT > 0 ? FLY.boost : r.s > F.land - 26 ? 11 : FLY.cruise + Math.max(-2, Math.min(4, -Math.sin(q.tilt) * 6));
  r.v += Math.max(-FLY.ease * dt, Math.min((r.boostT > 0 ? FLY.accel * 2.6 : FLY.accel) * dt, want - r.v));
  // left and right anywhere, up and down once you're flying
  r.vu += (inp.x * FLY.steer * (flying ? 1 : 0.75) - r.vu) * Math.min(1, dt * FLY.grip);
  r.u += r.vu * dt;
  const wide = Math.max(0.2, q.w); if (Math.abs(r.u) > wide) { r.u = Math.sign(r.u) * (wide + (Math.abs(r.u) - wide) * Math.exp(-dt * 9)); if (r.vu * r.u > 0) r.vu *= Math.exp(-dt * 9); }
  if (!flying) {
    // hooves on the ground, or in the air off a springboard
    if (r.air) { r.vh -= FLY.g * dt; r.h += r.vh * dt; if (r.h <= 0) { r.h = 0; r.vh = 0; r.air = false; r.ev = 'land'; } }
    for (let i = 0; i < 2; i++) if (r.hop === i && r.s >= F.boards[i]) { r.hop = i + 1; r.vh = HOPS[i]; r.air = true; r.ev = 'hop'; }
  } else {
    if (!r.up) { r.up = true; r.air = true; r.vh = 0; r.v = Math.max(r.v, 13); r.boostT = 0.9; r.ev = 'fly'; }
    r.vh += (inp.y * FLY.lift - r.vh) * Math.min(1, dt * FLY.grip);
    r.h += r.vh * dt;
    const hi = r.s > F.land - 40 ? Math.max(0, (F.land - r.s) / 40) * FLY.up : FLY.up; // (gathered in for the landing)
    if (r.h > hi) { r.h = hi + (r.h - hi) * Math.exp(-dt * 9); if (r.vh > 0) r.vh *= Math.exp(-dt * 9); }
    if (r.h < q.low) { r.h = q.low + (r.h - q.low) * Math.exp(-dt * 14); if (r.vh < 0) r.vh *= Math.exp(-dt * 14); }
    if (inp.trick && r.trickT <= 0) { r.trickT = FLY.trickT; r.ev = 'trick'; }
  }
  const s0 = r.s; r.s = Math.min(F.L, r.s + r.v * dt);
  for (let i = 0; i < F.stars.length; i++) { const c = F.stars[i]; if (!r.got[i] && c.s > s0 - 0.8 && c.s <= r.s + 0.8 && Math.abs(c.u - r.u) < FLY.grab && (r.s < F.up || Math.abs(c.h - r.h) < FLY.grab)) { r.got[i] = 1; r.star = i; r.n++; } }
  for (let i = 0; i < F.rings.length; i++) { const c = F.rings[i]; if (!r.rung[i] && c.s > s0 && c.s <= r.s) { r.rung[i] = Math.hypot(c.u - r.u, c.h - r.h) < FLY.ring ? 1 : 2; if (r.rung[i] === 1) { r.boostT = FLY.boostT; r.ev = 'ring'; r.ring = i; } } }
  return r;
}
