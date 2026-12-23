// Visuals out at the edge of the fjord (v0.31): Captain Grumbleton's corner of the Overlook (the igloo he wants to nap
// in, the barrel of confiscated snowballs, the ice boat on its davits, Torpedo's flag) and the Fjord Run: a bobsled run
// of packed snow and blue ice, its start and finish gates, arrows, heaps, kickers and coins. The run's shape and what's
// on it come from shared/world/fjord.js.
import { GB, EMIT } from '../../engine/geometry.js';
import { hexToRgb } from '../../engine/math3d.js';
import { C } from '../palette.js';
import { FJORD } from '../../../../shared/world/terrain.js';
import { RACE, runAt, runPoint, bankAt } from '../../../../shared/world/fjord.js';
import { boat } from './lighthouse.js';

const TAU = Math.PI * 2, J0 = { jitter: 0, bevel: 0 }, IRON = '#3a4258', BRASS = '#d9a53f', SNOW = '#eef4fb', RED = '#d8394c', WOOD = '#8a5e3c';
const hsh = (a, b = 0) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };

// ------------------------------------------------------------------ the igloo: a frame of bent poles...
const IR = 1.42, IH = 1.66, DOOR = 0.3; // the dome's radius and height; how much of a turn (each way) the doorway takes
const dome = (a, t, k = 0) => { const p = t * Math.PI / 2; return [Math.sin(a) * Math.cos(p) * (IR + k), Math.sin(p) * (IH + k), Math.cos(a) * Math.cos(p) * (IR + k)]; };
export function igloo(L) {
  const g = L.main, pole = (a, b, r) => { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d); g.pushT((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, Math.atan2(d[0], d[2]), -Math.asin(d[1] / l)); g.box(0, -r / 2, 0, r, r, l + 0.02, '#b58450', { jitter: 0.03, bevel: 0 }); g.pop(); };
  for (let k = 0; k < 8; k++) { const a = (k + 0.5) / 8 * TAU; for (let i = 0; i < 5; i++) pole(dome(a, i / 5, -0.12), dome(a, (i + 1) / 5, -0.12), 0.07); }
  for (const t of [0.28, 0.6]) for (let k = 0; k < 16; k++) { const a0 = k / 16 * TAU, a1 = (k + 1) / 16 * TAU, m = Math.abs(Math.atan2(Math.sin((a0 + a1) / 2), Math.cos((a0 + a1) / 2))); if (t < 0.5 && m < DOOR) continue; pole(dome(a0, t, -0.1), dome(a1, t, -0.1), 0.055); }
  // inside: a fat striped cushion, a blanket, a dark cosy back wall
  g.sphere(0, 0.1, -0.1, 0.62, RED, { detail: 1, sy: 0.35, jitter: 0.02 }); g.sphere(-0.3, 0.32, -0.55, 0.36, '#fff3dc', { detail: 1, sy: 0.6, jitter: 0.02 });
  g.cyl(0, -0.02, 0, IR + 0.18, IR + 0.3, 0.09, 24, SNOW, { jitter: 0.02 });
}
// ...and the snow packed on to it, n twelfths of the way up (a course of blocks at a time, from the bottom)
export function buildIglooSnow(n) {
  const g = new GB(), rows = 6, all = [];
  for (let r = 0; r < rows; r++) { const t0 = r / rows, t1 = (r + 1) / rows, m = Math.max(5, Math.round(15 * Math.cos(t0 * Math.PI / 2))); for (let k = 0; k < m; k++) { const a = ((k + (r % 2) * 0.5) / m) * TAU, d = Math.abs(Math.atan2(Math.sin(a), Math.cos(a))); if (t0 < 0.5 && d < DOOR) continue; all.push([a, t0, t1, m]); } }
  const upto = Math.round(all.length * Math.min(1, n / 12));
  all.slice(0, upto).forEach(([a, t0, t1, m], i) => {
    const w = (TAU / m) * 0.965, q = (s, t, k) => dome(a + s * w / 2, t, k), th = 0.17 + hsh(i, 3) * 0.05, c = hexToRgb(['#f4f8fd', '#e4ecf7', '#eef3fb', '#dbe6f4'][i % 4]), sh = hexToRgb('#c3d2e8'), tt = t1 - 0.012;
    const A = q(-1, t0, th), B = q(1, t0, th), D = q(1, tt, th), E = q(-1, tt, th), a0 = q(-1, t0, -0.04), b0 = q(1, t0, -0.04), d0 = q(1, tt, -0.04), e0 = q(-1, tt, -0.04);
    // outside, top, sides, inside (each both ways round: the blocks lean over, and you can look in through the door)
    for (const [w0, w1, w2, w3, cc] of [[A, B, D, E, c], [E, D, d0, e0, c], [a0, A, E, e0, sh], [B, b0, d0, D, sh], [b0, a0, e0, d0, sh]]) { g.quad(w0, w1, w2, w3, cc); }
  });
  if (n >= 12) {
    // finished: a little snow porch over the way in, and a cap on top
    for (let k = 0; k < 7; k++) { const a = -Math.PI / 2 + (k / 6) * Math.PI, x = Math.sin(a) * 0.62, y = Math.cos(a) * 0.62 + 0.36; g.pushT(x, y, IR + 0.22, 0, 0, -a); g.box(0, -0.1, 0, 0.36, 0.22, 0.62, k % 2 ? '#f4f8fd' : '#e1eaf6', { jitter: 0.02, round: 0.3 }); g.pop(); }
    for (const s of [-1, 1]) g.box(s * 0.62, 0, IR + 0.22, 0.22, 0.4, 0.62, '#e8eff9', { jitter: 0.02, round: 0.3 });
    g.sphere(0, IH + 0.1, 0, 0.36, '#ffffff', { detail: 1, sy: 0.5, jitter: 0.02 });
  }
  return g;
}

// a barrel heaped with other people's snowballs, a crossed-out snowball painted on a board
export function confiscated(L) {
  const g = L.main;
  g.lathe(0, 0, 0, [[0.36, 0], [0.44, 0.3], [0.46, 0.5], [0.44, 0.72], [0.38, 0.98]], 16, WOOD, { jitter: 0.04 });
  for (const y of [0.12, 0.42, 0.78]) g.cyl(0, y, 0, y === 0.42 ? 0.475 : 0.445, y === 0.42 ? 0.475 : 0.445, 0.08, 16, IRON, J0);
  for (let k = 0; k < 13; k++) { const a = k * 2.4, r = k < 8 ? 0.26 : 0.12; g.sphere(Math.cos(a) * r, 0.98 + (k < 8 ? 0 : 0.16) + hsh(k, 1) * 0.05, Math.sin(a) * r, 0.135, k % 3 ? '#f4f8fd' : '#dfe9f6', { detail: 1, jitter: 0.02 }); }
  g.pushT(0, 0.6, -0.5, 0, 0.06); g.box(0, -0.24, 0, 0.62, 0.5, 0.05, '#e9d6ae', { jitter: 0.02 }); g.sphere(0, 0.02, -0.03, 0.15, '#ffffff', { detail: 1, sz: 0.2, jitter: 0 });
  for (const s of [-1, 1]) { g.pushT(0, 0.02, -0.06, 0, 0, s * Math.PI / 4); g.box(0, -0.25, 0, 0.055, 0.5, 0.02, RED, J0); g.pop(); } g.pop();
}
// the ice boat: slung over the railing on two davits, a lantern at the bow. (+z is out to sea)
export function iceBoat(L) {
  const g = L.main;
  boat(g, 0, 1.02, 0.05, Math.PI / 2);
  for (const s of [-1, 1]) {
    g.cyl(s * 0.95, 0, -1.42, 0.07, 0.09, 2.2, 8, RED, { jitter: 0.02 });
    for (let k = 0; k < 6; k++) { const a0 = (k / 6) * Math.PI * 0.5, a1 = ((k + 1) / 6) * Math.PI * 0.5, p = (a) => [2.2 + Math.sin(a) * 0.5, -1.42 + (1 - Math.cos(a)) * 1.48], [y0, z0] = p(a0), [y1, z1] = p(a1); g.pushT(s * 0.95, (y0 + y1) / 2, (z0 + z1) / 2, 0, -Math.atan2(y1 - y0, z1 - z0)); g.box(0, -0.06, 0, 0.12, 0.12, Math.hypot(y1 - y0, z1 - z0) + 0.04, RED, { jitter: 0.02 }); g.pop(); }
    g.cyl(s * 0.95, 1.6, 0.05, 0.02, 0.02, 1.08, 5, '#d9c08a', J0); g.sphere(s * 0.95, 2.62, 0.05, 0.09, BRASS, { detail: 1, jitter: 0 });
  }
  g.cyl(1.25, 1.66, 0.05, 0.07, 0.09, 0.08, 8, BRASS, J0); g.cyl(1.25, 1.74, 0.05, 0.075, 0.075, 0.18, 8, '#ffd27a', { e: EMIT.GLOW, jitter: 0 }); g.cone(1.25, 1.92, 0.05, 0.1, 0.12, 8, RED, J0);
}
// Torpedo's start flag: a candy pole and a chequered flag, and a little crate to stand on
export function raceFlag(L) {
  const g = L.main;
  for (let k = 0; k < 9; k++) g.cyl(0, k * 0.32, 0, 0.055, 0.055, 0.32, 8, k % 2 ? '#ffffff' : RED, J0);
  g.sphere(0, 2.94, 0, 0.1, C.gold, { detail: 1, jitter: 0 });
  for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) { const w = (x) => Math.sin(x * 3.2) * 0.09, x0 = 0.05 + i * 0.22, y0 = 2.0 + j * 0.21, c = hexToRgb((i + j) % 2 ? '#22283a' : '#ffffff'), p = (x, y) => [x, y - x * 0.05, w(x)]; g.quad(p(x0, y0), p(x0 + 0.22, y0), p(x0 + 0.22, y0 + 0.21), p(x0, y0 + 0.21), c); g.quad(p(x0, y0 + 0.21), p(x0 + 0.22, y0 + 0.21), p(x0 + 0.22, y0), p(x0, y0), c); }
}

// ------------------------------------------------------------------ the run itself
// across it: blue ice in the middle, curling up into soft snowy banks, then down to the sea ice
const W = RACE.W, SECT = [[-W - 3.6, null, '#b8c9e4'], [-W - 1.9, 1.25, '#e6eef9'], [-W - 1.0, 1.55, '#ffffff'], [-W - 0.15, 0.95, '#f3f7fd'], [-W * 0.86, 0, '#dcebf8'], [-W * 0.62, 0, '#b4def4'], [0, 0, '#9fd6f2'], [W * 0.62, 0, '#b4def4'], [W * 0.86, 0, '#dcebf8'], [W + 0.15, 0.95, '#f3f7fd'], [W + 1.0, 1.55, '#ffffff'], [W + 1.9, 1.25, '#e6eef9'], [W + 3.6, null, '#b8c9e4']];
export const RUN_PARTS = 6;
export function buildRunPart(run, part) {
  const g = new GB(), n0 = Math.floor((run.n - 1) * part / RUN_PARTS), n1 = Math.floor((run.n - 1) * (part + 1) / RUN_PARTS), cols = SECT.map((q) => hexToRgb(q[2]));
  const row = (i) => { const cy = Math.cos(run.yaw[i]), sy = Math.sin(run.yaw[i]), lump = (k) => (hsh(i, k) - 0.5) * 0.22; return SECT.map(([u, h], k) => [run.x[i] - cy * u, h === null ? FJORD.sea - 0.1 : run.y[i] + (Math.abs(u) <= W ? bankAt(u) : h + lump(k)), run.z[i] + sy * u]); };
  let A = row(n0);
  for (let i = n0; i < n1; i++) {
    const B = row(i + 1), mid = i % 2 ? 1 : 0.965;
    for (let k = 0; k < SECT.length - 1; k++) { const c = cols[k].map((v, m) => (v + cols[k + 1][m]) / 2 * (k > 2 && k < 9 ? mid : 0.97 + hsh(i, k) * 0.05)); g.quad(A[k + 1], B[k + 1], B[k], A[k], c); }
    A = B;
  }
  // skate-thin lines down the ice, and little red and white markers along the banks
  for (let i = n0; i < n1; i++) {
    const s = i * 1.5;
    if (i % 6 === 0) for (const sd of [-1, 1]) { const [x, y, z, yaw] = runPoint(run, s, sd * (W + 1.0)); const yy = run.y[i] + 1.5; void y; g.pushT(x, yy, z, yaw); g.cyl(0, 0, 0, 0.05, 0.06, 1.15, 6, i % 12 ? RED : '#ffffff', J0); g.tri([0, 1.12, 0], [0, 0.78, 0], [0, 0.95, -0.52], hexToRgb(i % 12 ? '#ffffff' : RED)); g.tri([0, 1.12, 0], [0, 0.95, -0.52], [0, 0.78, 0], hexToRgb(i % 12 ? '#ffffff' : RED)); g.pop(); }
    // blocks of ice stacked on the outside of the tighter bends, chevrons on them
    if (Math.abs(run.k[i]) > 0.042 && i % 3 === 0) { const sd = run.k[i] > 0 ? 1 : -1, [x, , z, yaw] = runPoint(run, s, sd * (W + 1.15)); g.pushT(x, run.y[i] + 1.35, z, yaw); g.box(0, 0, 0, 0.5, 1.0, 2.6, '#bfe4f6', { jitter: 0.04, top: '#ffffff' }); for (const q of [-0.7, 0.35]) { g.pushT(-sd * 0.27, 0.5, q); for (const v of [-1, 1]) { g.pushT(0, v * 0.16, 0, 0, v * 0.75); g.box(0, -0.06, 0, 0.04, 0.12, 0.62, RED, J0); g.pop(); } g.pop(); } g.pop(); }
  }
  return g;
}
// the kickers, and the gates at each end
export function buildRunBits(run) {
  const g = new GB(), gl = new GB();
  for (const q of run.kicks) { const [x, y, z, yaw] = runPoint(run, q.s - 1.6, q.u); g.pushT(x, y, z, yaw); const w = q.w, a = hexToRgb('#ffffff'), b = hexToRgb('#cfe0f3'); const F = [[-w, -0.05, -1.6], [w, -0.05, -1.6], [w, 0.85, 1.6], [-w, 0.85, 1.6]], G = [[-w, -0.15, 1.9], [w, -0.15, 1.9]];
    for (const [q0, q1, q2, q3, c] of [[F[0], F[1], F[2], F[3], a], [F[3], F[2], G[1], G[0], b], [F[0], F[3], G[0], [-w, -0.15, -1.6], b], [F[1], [w, -0.15, -1.6], G[1], F[2], b]]) { g.quad(q0, q1, q2, q3, c); g.quad(q3, q2, q1, q0, c); } // (seen from every side)
    for (const v of [-0.8, 0.2]) { gl.pushT(x, y + 0.02, z, yaw); chevron(gl, 0, 0.45 + v * 0.27 + 0.03, v, w * 0.55, '#ff9a3d', 0.266); gl.pop(); } g.pop(); }
  for (const q of run.boosts) for (let k = 0; k < 3; k++) { const [x, y, z, yaw] = runPoint(run, q.s - 1.2 + k * 1.2, q.u); gl.pushT(x, y + 0.04, z, yaw); chevron(gl, 0, 0, 0, 1.15, ['#4fe0ff', '#7dffe0', '#c9fff0'][k], 0); gl.pop(); }
  // the start: two candy posts and a banner; its three lamps are HarbourView's
  gate(g, run, run.start + 1.6, RED, '#ffffff', false); gate(g, run, run.finish, '#22283a', '#ffffff', true);
  return { g, gl };
}
function chevron(g, x, y, z, w, col, slope) { const c = hexToRgb(col), d = 0.55, t = 0.34, f = (px, pz) => [x + px, y + pz * slope, z + pz]; for (const s of [-1, 1]) { const P = [f(0, d), f(s * w, -d + 0.2), f(s * w, -d + 0.2 - t), f(0, d - t - 0.1)]; if (s > 0) g.quad(P[0], P[1], P[2], P[3], c, EMIT.GLOW); else g.quad(P[3], P[2], P[1], P[0], c, EMIT.GLOW); } }
function gate(g, run, s, a, b, check) {
  const [x, , z, yaw] = runPoint(run, s, 0), c = runAt(run, s), H = 5.6, hw = W + 1.4; g.pushT(x, c.y, z, yaw);
  for (const sx of [-1, 1]) { for (let k = 0; k < 9; k++) g.cyl(sx * hw, k * (H / 9), 0, 0.2, 0.2, H / 9, 10, k % 2 ? a : b, J0); g.sphere(sx * hw, H + 0.15, 0, 0.32, C.gold, { detail: 1, jitter: 0 }); g.sphere(sx * hw, 0.9, 0, 0.8, SNOW, { detail: 1, sy: 0.6, jitter: 0.03 }); }
  if (check) { const n = 22, w = (hw * 2 - 0.4) / n; for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) g.box(-hw + 0.2 + (i + 0.5) * w, H - 1.35 + j * 0.42, 0, w, 0.42, 0.14, (i + j) % 2 ? a : b, J0); }
  else { g.box(0, H - 1.25, 0, hw * 2 - 0.4, 1.15, 0.16, a, { jitter: 0.01 }); for (const sd of [-1, 1]) for (let k = -3; k <= 3; k++) { if (!k) continue; g.sphere(k * 1.35, H - 0.68, sd * 0.09, 0.3, '#ffffff', { detail: 1, sz: 0.15, jitter: 0 }); } }
  g.box(0, H - 0.1, 0, hw * 2, 0.12, 0.26, SNOW, { jitter: 0.02, round: 0.4 }); g.pop();
  // a chequered line across the ice
  if (check) for (let i = 0; i < 12; i++) for (let j = 0; j < 2; j++) { const u0 = -W + i * (W * 2 / 12), P = (u, ss) => { const q = runPoint(run, ss, u, 0.03); return [q[0], q[1], q[2]]; }; g.quad(P(u0, s + j * 0.8), P(u0, s + (j + 1) * 0.8), P(u0 + W * 2 / 12, s + (j + 1) * 0.8), P(u0 + W * 2 / 12, s + j * 0.8), hexToRgb((i + j) % 2 ? '#22283a' : '#ffffff')); }
}
// a soft heap of snow in the way, one coin
export function buildHeap() { const g = new GB(); g.sphere(0, 0.05, 0, 1, '#ffffff', { detail: 2, sy: 0.68, noise: 0.14, cut: 0, jitter: 0.03 }); g.sphere(0.5, 0.02, 0.3, 0.55, '#e3ecf8', { detail: 1, sy: 0.6, cut: 0, jitter: 0.03 }); g.sphere(-0.55, 0.02, -0.2, 0.5, '#dbe6f5', { detail: 1, sy: 0.6, cut: 0, jitter: 0.03 }); return g; }
export function buildCoin() { const g = new GB(); g.pushT(0, 0, 0, 0, Math.PI / 2); g.cyl(0, -0.05, 0, 0.34, 0.34, 0.1, 14, '#ffd23f', J0); for (const s of [-1, 1]) for (let k = 0; k < 3; k++) { g.pushT(0, s * 0.055, 0, (k / 3) * Math.PI); g.box(0, -0.01, 0, 0.055, 0.02, 0.44, '#fff3b8', J0); g.pop(); } g.pop(); return g; }
