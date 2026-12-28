// The Whoosh (v0.37): the penguins' underground. A hole in the ice in six places, and under Snowball Kingdom a tangle of
// ice slides joining them all up: loops, corkscrews, spirals, jumps and forks. Hop in at any hole, lean left or right
// where the slide splits, and the steam at the bottom blows you out of another one.
//
// Like the Fjord Run (fjord.js) and Pip's ride (skyride.js) there are no colliders down here. A slider is on a piece of
// track (`seg`), `s` metres along it, and `a` radians round the inside of the slide (0 at the bottom, + to the right),
// `h` metres off the ice. So it's smooth at any frame rate, upside down is no harder than the right way up, nobody can
// fall out, and the Room can check it.
//
// The map: six ways in, three long runs (each with two slides pouring into its top and a fork at its bottom), six
// links, three more runs, six ways out. Whichever hole you jump in, two choices take you to any of four others.
//
//      summit  forest        hamlet  keep         lake  village
//          \   /                 \   /                \   /
//          Falls                 Roots               Under the Lake
//         /     \               /     \               /     \
//   Carousel   Lost Property  Carousel  Ship     Lost Property  Ship
//
// It's all in a pocket of its own, high above the delves' (nothing up there can be seen from anywhere else).
import { getTerrain } from './terrain.js';
import { rng } from '../math.js';

const PI = Math.PI, TAU = PI * 2, RAD = PI / 180, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), sm = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
export const WH = {
  r: 2.6, tube: 1.72, open: 1.2,                     // how round the slide is, and how far up its sides you can go: in a tunnel, and out in the open
  cruise: 19, slope: 25, min: 14, max: 33, boost: 38, sticky: 23, // speeds (m/s): on the level, what a hill adds, the least, the most
  accel: 9, ease: 4.5, push: 22, tuck: 2.5, brake: 4,
  steer: 20, g: 13, swing: 0.42, damp: 1.5, air: 0.3,  // side to side: your thumb, gravity, how hard bends throw you up the wall
  hop: 5.2, fall: 15, boostT: 1.0, trickT: 0.9, over: 7, // off the ice: a hop, coming down, and how far past a gap you land
  split: 26, D: 5.2,                                  // where slides join and part: over how many metres, and how far apart they end up
  grab: 1.35, lead: 0.7, top: 41, limit: 150,         // reach for what's on the way; the Room's checks
};
export const WHOOSH_Y = 1450;                         // (everything down here is above this)
const STEP = 1, Y = 1720;

// ---------------------------------------------------------------- the six holes
// where they are up in Snowball Kingdom: x, z, and which way you pop out. line: the colour of their signs. under: where the
// slides start and finish below (moving a hole a little doesn't move the slides)
export const HOLES = [
  { id: 'village', name: 'Christmas Village', x: 18, z: 8.5, rot: -1.95, line: '#ffc93c', under: [23.5, 17.5] },
  { id: 'summit', name: 'Snowcap Summit', x: -9.5, z: -130, rot: 1.1, line: '#b48bff', under: [8, -126] },
  { id: 'lake', name: 'Aurora Lake', x: 58, z: 33, rot: 2.06, line: '#3fc7ff', under: [60, 34] },
  { id: 'forest', name: 'Frostpine Forest', x: -80, z: -11, rot: 1.4, line: '#4fdc8a', under: [-84, -14] },
  { id: 'hamlet', name: 'Gingerbread Hamlet', x: -57, z: 66, rot: -0.82, line: '#ff8fb0', under: [-62, 72] },
  { id: 'keep', name: 'Glacier Keep', x: 27, z: 137, rot: -1.2, line: '#ff9a4a', under: [27, 137] },
];
export const holeOf = (id) => HOLES.find((h) => h.id === id);
export const HOLE_R = 1.5, HOLE_REACH = 3.6;

// ---------------------------------------------------------------- the six runs
// Each is drawn like a turtle would: ['go', metres, turn (deg, + right), slope at the end (deg, + up)], ['loop', radius,
// sideways], ['cork', metres], ['jump', gap]. room: from piece a to piece b it's out in a cavern.
const RUNS = {
  // under the mountain: a plunge beside a frozen waterfall, a loop, and a jump over the chasm
  falls: { name: 'The Frozen Falls', sub: 'Under Snowcap Summit', tilt: -8,
    go: [['go', 30, 0, -9], ['go', 34, 40, -13], ['go', 34, -40, -10], ['go', 30, 0, -34], ['go', 22, 0, 2], ['loop', 7.2, 6.6], ['go', 12, 0, 3], ['jump', 26, -18], ['go', 40, 90, -7], ['go', 48, 0, -5]], room: [3, 7], big: [15, 18, 15, 5] },
  // under the woods: round and round the Great Tree's biggest root
  roots: { name: 'The Rootworks', sub: 'What the Great Tree is standing on', tilt: -8,
    go: [['go', 30, 0, -9], ['go', 26, 30, -12], ['go', 26, -10, -12], ['go', 150, -470, -13], ['jump', 16, -8], ['go', 24, 20, -6], ['go', 48, 0, -5]], room: [3, 3], big: [9, 12, 10, 9] },
  // under Aurora Lake: a clear ice ceiling with the lake on the other side of it, and somebody very large swimming along
  lake: { name: 'Under Aurora Lake', sub: 'Look up!', tilt: -8,
    go: [['go', 30, 0, -8], ['go', 26, -30, -10], ['go', 44, 70, -8], ['go', 16, 0, -20], ['go', 14, 0, 4], ['jump', 14, -14], ['go', 44, -76, -9], ['go', 40, 36, -8], ['go', 48, 0, -5]], room: [2, 6], big: [14, 11, 9, 5] },
  // everything that's ever gone missing in Snowball Kingdom went down a hole. This is where it all ended up
  lost: { name: 'Lost Property', sub: 'So THAT\'S where your mittens went', tilt: -8,
    go: [['go', 30, 0, -9], ['go', 30, -34, -14], ['go', 26, 34, -24], ['go', 14, 0, 6], ['jump', 18, -16], ['go', 16, 0, 5], ['jump', 18, -12], ['cork', 40], ['go', 30, 40, -8], ['go', 48, 0, -5]], room: [2, 7], big: [16, 14, 12, 5] },
  // somebody lost a whole carousel. It still works
  carousel: { name: 'The Merry-Go-Frozen', sub: 'Somebody lost a WHOLE carousel', tilt: -8,
    go: [['go', 30, 0, -9], ['go', 26, 30, -14], ['go', 158, -468, -8], ['cork', 38], ['go', 24, 30, -6], ['go', 48, 0, -5]], room: [2, 2], big: [9, 13, 9, 9] },
  // and somebody else lost a ship
  ship: { name: 'The Good Ship Marmalade', sub: 'Last seen: a hundred winters ago', tilt: -8,
    go: [['go', 30, 0, -9], ['go', 26, 40, -13], ['go', 34, -60, -20], ['go', 40, 0, 0], ['go', 10, 0, 10], ['jump', 30, -20], ['loop', 7.6, -6.8], ['go', 26, 40, -5], ['go', 48, 0, -5]], room: [3, 6], big: [15, 20, 12, 5] },
};
export const RUN_IDS = Object.keys(RUNS);
export const runName = (id) => RUNS[id].name;
export const runSub = (id) => RUNS[id].sub;
// what's on the end of what. lane -1: the left of the two slides pouring in (or parting), 1: the right
const TOP = Y, MID = Y - 106, FOOT = 44, HEAD = 62;                     // (how high up the first runs start, and the second; how far below a run its ways out end, and above it its ways in start)
const INTO = { falls: ['summit', 'forest'], roots: ['hamlet', 'keep'], lake: ['lake', 'village'] };          // [left, right]
const LINKS = { falls: [['lost', -1], ['carousel', 1]], roots: [['carousel', -1], ['ship', 1]], lake: [['ship', -1], ['lost', 1]] }; // [left, right] -> [run, lane]
const OUT = { lost: ['summit', 'village'], carousel: ['hamlet', 'forest'], ship: ['lake', 'keep'] };         // [left, right]
// where everything goes, so that nothing runs into anything else (worked out by tools/whoosh-layout.mjs; tests check it)
// runs: [x, z, yaw, mirrored]; holes: which way each way in sets off, and each way out arrives
export const PLACE = {
  runs: { falls: [-87.91, -128.4, 0.51, -1], roots: [-85.93, 132.06, -2.47, -1], lake: [149.3, 10.97, -0.96, -1], lost: [58.7, 114.11, -2.77, 1], carousel: [2.7, -84.28, -1.84, 1], ship: [-142.8, 53.5, 1.24, -1] },
  in: { summit: -2.28, forest: -2.33, hamlet: -0.16, keep: -2.11, lake: 0.48, village: 2.25 },
  out: { summit: -0.82, forest: 0.88, hamlet: -0.12, keep: -2.88, lake: -2.4, village: -0.23 },
};

// ---------------------------------------------------------------- building the lines
const dir = (yaw, tilt) => [Math.sin(yaw) * Math.cos(tilt), Math.sin(tilt), Math.cos(yaw) * Math.cos(tilt)];
const upOf = (yaw, tilt) => [-Math.sin(yaw) * Math.sin(tilt), Math.cos(tilt), -Math.cos(yaw) * Math.sin(tilt)];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = (v) => { const l = Math.hypot(...v) || 1; return v.map((c) => c / l); };
// 0 to 1 with a steady middle and soft ends (so a bend comes on gently): q is how much of it each end takes
const ramp = (t, q) => { const h = 1 / (1 - q); return t < q ? h * t * t / (2 * q) : t > 1 - q ? 1 - h * (1 - t) * (1 - t) / (2 * q) : h * (t - q / 2); };

function turtle(id) {
  const Q = RUNS[id], [X, Z, YAW, MIR] = PLACE.runs[id], raw = [], marks = [], d = 0.25; let p = [X, INTO[id] ? TOP : MID, Z], yaw = YAW, tilt = Q.tilt * RAD, s = 0;
  const put = (U, stick, gap) => raw.push({ p: [...p], U, stick, gap });
  put(upOf(yaw, tilt), 0, 0);
  for (const [kind, a, b, c] of Q.go) {
    const s0 = s, mark = { kind, s0 };
    if (kind === 'go' || kind === 'jump') {
      // (a jump: the ice goes on, but there's a gap in it. Its own line drops away underneath you as you fly)
      const len = a, turn = kind === 'go' ? b * RAD * MIR : 0, t1 = (kind === 'go' ? c : b) * RAD, y0 = yaw, t0 = tilt, n = Math.round(len / d), q = Math.min(0.3, 9 / len);
      for (let i = 1; i <= n; i++) { const t = i / n; yaw = y0 - turn * ramp(t, q); tilt = t0 + (t1 - t0) * sm(Math.min(1, t * (len > 60 ? len / 30 : 1))); const v = dir(yaw, tilt); p = p.map((q2, k) => q2 + v[k] * (len / n)); put(upOf(yaw, tilt), 0, kind === 'jump' ? 1 : 0); }
      yaw = y0 - turn; tilt = t1; s += len;
    } else if (kind === 'loop') {
      // round and over: tighter at the top than at the bottom, sliding sideways so you come out beside where you went in
      const t0 = tilt, L0 = 8; let th = 0, u = 0; const pts = [];
      while (th < TAU - 1e-3) { const soft = Math.min(1, 0.12 + u / L0, 0.12 + Math.max(0, (TAU - th) * a * 1.5) / L0), k = (1 / a) * (0.62 + 0.55 * (1 - Math.cos(th)) / 2) * soft; th = Math.min(TAU, th + k * d); u += d; const v = dir(yaw, t0 + th); p = p.map((q2, k2) => q2 + v[k2] * d); pts.push([[...p], upOf(yaw, t0 + th)]); }
      const R = cross(dir(yaw, 0), [0, 1, 0]); pts.forEach(([q, U], i) => { const k = sm((i + 1) / pts.length) * b * MIR; p = q.map((c2, m) => c2 + R[m] * k); put(U, 1, 0); }); s += u; mark.R = a;
    } else if (kind === 'cork') {
      // a corkscrew: straight on, turning right over once on the way, round a line a little way above the ice
      const n = Math.round(a / d), T = dir(yaw, tilt), U = upOf(yaw, tilt), R = cross(T, U), rad = 1.9, o = [...p];
      for (let i = 1; i <= n; i++) { const t = i / n, f = ramp(t, 0.3) * TAU, cx = Math.sin(f) * rad * MIR, cy = (1 - Math.cos(f)) * rad; p = o.map((c2, k) => c2 + T[k] * a * t + R[k] * cx + U[k] * cy); put(U.map((c2, k) => c2 * Math.cos(f) - R[k] * Math.sin(f) * MIR), 1, 0); }
      p = o.map((c2, k) => c2 + T[k] * a); s += a;
    }
    mark.s1 = s; marks.push(mark);
  }
  return { raw, marks };
}
// a slide from one place to another: round one bend, straight on, and round another (whichever way is shortest), going
// down steadily, and swishing from side to side a little where there's room
function link(A0, B0, rad = 25) {
  // (it sets off straight, and straightens up again before it arrives, so there's never a kink at a join)
  const lead = 9, step = (F, d) => ({ ...F, p: F.p.map((v, k) => v + F.T[k] * d) }), A = step(A0, lead), B = step(B0, -lead);
  const ya = Math.atan2(A.T[0], A.T[2]), yb = Math.atan2(B.T[0], B.T[2]), mod = (v) => ((v % TAU) + TAU) % TAU; let best = null;
  for (const m0 of [1, -1]) for (const m1 of [1, -1]) {
    // (m 1: turning right, which makes yaw smaller; the middle of that circle is to the right)
    const cx = A.p[0] - Math.cos(ya) * rad * m0, cz = A.p[2] + Math.sin(ya) * rad * m0, ex = B.p[0] - Math.cos(yb) * rad * m1, ez = B.p[2] + Math.sin(yb) * rad * m1, dx = ex - cx, dz = ez - cz, D = Math.hypot(dx, dz); let mid = Math.atan2(dx, dz), run = D;
    if (m0 !== m1) { if (D < 2 * rad) continue; run = Math.sqrt(D * D - 4 * rad * rad); mid -= m0 * Math.asin(2 * rad / D); }
    const t0 = mod((ya - mid) * m0), t1 = mod((mid - yb) * m1), len = (t0 + t1) * rad + run; if (!best || len < best.len) best = { len, m0, m1, t0, t1, run };
  }
  const { m0, m1, t0, t1, run } = best, len = best.len + lead * 2, n = Math.max(20, Math.round(len / 0.5)), d = len / n, a0 = t0 * rad + lead, a1 = a0 + run; let raw = [], x = A0.p[0], z = A0.p[2], yaw = ya; const xz = [[x, z]];
  for (let i = 0; i < n; i++) { const s = (i + 0.5) * d, w = s < lead || s > len - lead ? 0 : s < a0 ? -m0 / rad : s > a1 ? -m1 / rad : 0; yaw += w * d; x += Math.sin(yaw) * d; z += Math.cos(yaw) * d; xz.push([x, z]); }
  const ex = B0.p[0] - x, ez = B0.p[2] - z; xz.forEach((q, i) => { const k = sm((i * d - lead) / (len - lead * 2)); q[0] += ex * k; q[1] += ez * k; });
  // the swish: a wave along the straight part
  if (run > 60) { const waves = Math.max(1, Math.round((run - 20) / 62)), size = Math.min(5, run / 22), nx = -Math.cos(ya - m0 * t0), nz = Math.sin(ya - m0 * t0); xz.forEach((q, i) => { const t = (i * d - a0) / run; if (t <= 0 || t >= 1) return; const w = Math.sin(t * TAU * waves) * size * sm(t * 5) * sm((1 - t) * 5); q[0] += nx * w; q[1] += nz * w; }); }
  // bends that come on gently
  for (let pass = 0; pass < 90; pass++) for (let i = 1; i < n; i++) { const e = clamp((Math.min(i, n - i) - 4) / 14, 0, 1) * 0.9; for (let k = 0; k < 2; k++) xz[i][k] += ((xz[i - 1][k] + xz[i + 1][k]) / 2 - xz[i][k]) * e; }
  const y0 = A0.p[1], y1 = B0.p[1], g0 = A.T[1] / Math.hypot(A.T[0], A.T[2]), g1 = B.T[1] / Math.hypot(B.T[0], B.T[2]), q = Math.min(0.25, 16 / len), mid = ((y1 - y0) / len - (g0 + g1) * q / 2) / (1 - q);
  let y = y0; raw = xz.map(([a, b], i) => { const t = i / n, v = { p: [a, y, b], U: null, stick: 0, gap: 0 }, u = t + 0.5 / n, g = u < q ? g0 + (mid - g0) * u / q : u > 1 - q ? g1 + (mid - g1) * (1 - u) / q : mid; y += g * d; return v; });
  const ey = y1 - raw[n].p[1]; raw.forEach((v, i) => { v.p[1] += ey * i / n; });
  return { raw, marks: [], len };
}
// the first drop under a hole (straight down, nearly), or the curl up into a steam shaft
function chute(p, yaw, t0, t1, len) { const raw = [{ p: [...p], U: null, stick: 0, gap: 0 }], n = Math.round(len / 0.25); let q = [...p]; for (let i = 1; i <= n; i++) { const v = dir(yaw, t0 + (t1 - t0) * sm(i / n)); q = q.map((c, k) => c + v[k] * len / n); raw.push({ p: [...q], U: null, stick: 0, gap: 0 }); } return { raw, end: { p: q, T: dir(yaw, t1) } }; }

// evenly spaced along its length, with a frame at every step: T along, U up out of the ice, R to the right
function lay(id, { raw, marks }) {
  const len = [0]; for (let i = 1; i < raw.length; i++) { const a = raw[i - 1].p, b = raw[i].p; len.push(len[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])); }
  const n = Math.max(2, Math.round(len[len.length - 1] / STEP) + 1), L = len[len.length - 1], st = L / (n - 1), A = () => new Float64Array(n * 3), P = A(), T = A(), U = A(), R = A(), K = A(), stick = new Uint8Array(n), gap = new Uint8Array(n); let j = 0; const Us = [];
  for (let i = 0; i < n; i++) {
    const s = i * st; while (j < raw.length - 2 && len[j + 1] < s) j++; const f = clamp((s - len[j]) / ((len[j + 1] - len[j]) || 1), 0, 1), a = raw[j], b = raw[j + 1];
    for (let k = 0; k < 3; k++) P[i * 3 + k] = a.p[k] + (b.p[k] - a.p[k]) * f;
    Us.push(a.U ? a.U.map((v, k) => v + (b.U[k] - v) * f) : null); stick[i] = b.stick; gap[i] = b.gap;
  }
  const at = (M, i) => [M[i * 3], M[i * 3 + 1], M[i * 3 + 2]], set = (M, i, v) => { M[i * 3] = v[0]; M[i * 3 + 1] = v[1]; M[i * 3 + 2] = v[2]; };
  for (let i = 0; i < n; i++) { const a = at(P, Math.max(0, i - 1)), b = at(P, Math.min(n - 1, i + 1)); set(T, i, norm(b.map((v, k) => v - a[k]))); }
  for (let i = 0; i < n; i++) { const t = at(T, i), u0 = Us[i] || [0, 1, 0], d = dot(u0, t), u = norm(u0.map((v, k) => v - t[k] * d)); set(U, i, u); set(R, i, cross(t, u)); }
  for (let i = 0; i < n; i++) { const a = Math.max(0, i - 2), b = Math.min(n - 1, i + 2), t0 = at(T, a), t1 = at(T, b); set(K, i, t1.map((v, k) => (v - t0[k]) / ((b - a) * st))); }
  // (the marks were made before it was measured: stretch them to fit)
  const m1 = marks.length ? marks[marks.length - 1].s1 : 1; for (const m of marks) { m.s0 *= L / m1; m.s1 *= L / m1; }
  return { id, n, L, st, P, T, U, R, K, stick, gap, marks, fork: null, join: false, next: null, room: null, pads: [], glints: [], curtains: [], kicks: [], find: null };
}

// a cavern: a big rounded box of air round a stretch of a run (from one mark to another), in line with where it's
// going. big: how much room there is at the sides, above, below, and beyond each end. s0, s1: where the slide comes
// in through the wall, and goes out again
const POW = 3.2;
function room(q, Q) {
  const a = q.marks[Q.room[0]], b = q.marks[Q.room[1]], [side, up, down, ends] = Q.big, i0 = Math.round(a.s0 / q.st), i1 = Math.round(b.s1 / q.st), at = (i) => [q.P[i * 3], q.P[i * 3 + 1], q.P[i * 3 + 2]], A = at(i0), B = at(i1), yaw = Q.big[4] ?? Math.atan2(B[0] - A[0], B[2] - A[2]), c = Math.cos(yaw), s = Math.sin(yaw), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (let i = i0; i <= i1; i++) { const p = at(i), v = [-p[0] * c + p[2] * s, p[1], p[0] * s + p[2] * c]; for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], v[k]); hi[k] = Math.max(hi[k], v[k]); } }
  lo[0] -= side; hi[0] += side; lo[1] -= down; hi[1] += up; lo[2] -= ends; hi[2] += ends;
  const m = lo.map((v, k) => (v + hi[k]) / 2), R = lo.map((v, k) => (hi[k] - v) / 2), O = { c: [-m[0] * c + m[2] * s, m[1], m[0] * s + m[2] * c], yaw, R, s0: 0, s1: 0 };
  let i = i0; while (i > 0 && inRoom(O, ...at(i)) < 1) i--; O.s0 = i * q.st; i = i1; while (i < q.n - 1 && inRoom(O, ...at(i)) < 1) i++; O.s1 = i * q.st;
  return O;
}
// how far out towards a cavern's wall a place is (1: on it)
export function inRoom(O, x, y, z) { const dx = x - O.c[0], dy = y - O.c[1], dz = z - O.c[2], c = Math.cos(O.yaw), s = Math.sin(O.yaw), u = (-dx * c + dz * s) / O.R[0], v = dy / O.R[1], w = (dx * s + dz * c) / O.R[2]; return (Math.abs(u) ** POW + Math.abs(v) ** POW + Math.abs(w) ** POW) ** (1 / POW); }

let NET = null;
export const resetWhoosh = () => { NET = null; }; // (for the tool that works out where everything goes)
export function getWhoosh(bare = false) {
  if (NET) return NET;
  const segs = {}, add = (q, o) => Object.assign(segs[q.id] = q, o), end = (q, e) => { const i = e ? q.n - 1 : 0, at = (M) => [M[i * 3], M[i * 3 + 1], M[i * 3 + 2]]; return { p: at(q.P), T: at(q.T), U: at(q.U), R: at(q.R) }; };
  const lane = (F, side) => ({ ...F, p: F.p.map((v, k) => v + F.R[k] * side * WH.D) });
  for (const id of RUN_IDS) { const q = add(lay(id, turtle(id)), { run: id, name: RUNS[id].name, join: true }); q.marks.forEach((m) => { if (m.kind === 'jump') q.kicks.push({ s: m.s0, gap: m.s1 - m.s0 }); }); q.room = room(q, RUNS[id]); }
  // in: from under a hole, straight down and off
  for (const [id, two] of Object.entries(INTO)) two.forEach((h, i) => { const H = holeOf(h), c = chute([H.under[0], TOP + HEAD, H.under[1]], PLACE.in[h], -66 * RAD, -20 * RAD, 30), l = link(c.end, lane(end(segs[id], 0), i ? 1 : -1), 22); add(lay('in:' + h, { raw: [...c.raw, ...l.raw.slice(1)], marks: [] }), { hole: h, way: 'in', next: [[id, i ? 1 : -1]] }); });
  // across
  for (const [id, two] of Object.entries(LINKS)) segs[id].next = two.map(([to, side], i) => { const nm = id + '-' + to; add(lay(nm, link(lane(end(segs[id], 1), i ? 1 : -1), lane(end(segs[to], 0), side))), { next: [[to, side]] }); return [nm, 0]; });
  // out: to the foot of a steam shaft, and up
  for (const [id, two] of Object.entries(OUT)) { const y = end(segs[id], 1).p[1] - FOOT; segs[id].next = two.map((h, i) => { const H = holeOf(h), v = PLACE.out[h], c = chute([0, 0, 0], v, -4 * RAD, 76 * RAD, 34), st = { p: [H.under[0] - c.end.p[0], y, H.under[1] - c.end.p[2]], T: dir(v, -4 * RAD) }, l = link(lane(end(segs[id], 1), i ? 1 : -1), st); add(lay('out:' + h, { raw: [...l.raw, ...c.raw.slice(1).map((r) => ({ ...r, p: r.p.map((w, k) => w + st.p[k]) }))], marks: [] }), { hole: h, way: 'out', next: null }); return ['out:' + h, 0]; }); }
  NET = { segs, list: Object.values(segs) };
  if (!bare) for (const q of NET.list) dress(NET, q);
  return NET;
}

// how far to the side each of the two slides is, where they join or part (0: there's only the one)
export function laneAt(q, s) {
  if (q.join && s < WH.split) return WH.D * (1 - sm(s / WH.split));
  if (q.next && q.next.length === 2 && s > q.L - WH.split) return WH.D * sm((s - q.L + WH.split) / WH.split);
  return 0;
}
// the middle of the slide at s: { p, T, U, R, K } (written into o)
const V3 = ['P', 'T', 'U', 'R', 'K'];
export function frameAt(q, s, o = {}) {
  const f0 = clamp(s, 0, q.L - 1e-6) / q.st, i = Math.min(q.n - 2, Math.floor(f0)), f = f0 - i;
  for (const m of V3) { const M = q[m], a = i * 3, v = o[m] || (o[m] = [0, 0, 0]); for (let k = 0; k < 3; k++) v[k] = M[a + k] + (M[a + 3 + k] - M[a + k]) * f; }
  o.stick = q.stick[f > 0.5 ? i + 1 : i]; o.gap = q.gap[f > 0.5 ? i + 1 : i];
  return o;
}
// a place in the slide: a round from the bottom, h up from the ice, side: which of two it's in. Returns [x, y, z]
export function slidePoint(q, s, a = 0, h = 0, side = 0, F = frameAt(q, s)) {
  const c = laneAt(q, s) * side, r = WH.r - h, u = c + Math.sin(a) * r, v = -Math.cos(a) * r;
  return [F.P[0] + F.R[0] * u + F.U[0] * v, F.P[1] + F.R[1] * u + F.U[1] * v, F.P[2] + F.R[2] * u + F.U[2] * v];
}
export const isOpen = (q, s) => !!q.room && s > q.room.s0 && s < q.room.s1;

// ---------------------------------------------------------------- what's on the way
// the lost things of the Lost Property quest: one in each cavern, whose it is, and where up the side it's stuck
export const FINDS = [
  { id: 'lost_bugle', run: 'falls', name: 'Sergeant Sleet\'s bugle', a: 0.75, at: 0.2 },
  { id: 'lost_spoon', run: 'roots', name: 'Auntie Cocoa\'s silver spoon', a: -0.8, at: 0.45 },
  { id: 'lost_lure', run: 'lake', name: 'Old Floe\'s lucky lure', a: 0.8, at: 0.68 },
  { id: 'lost_watch', run: 'lost', name: 'the Mayor\'s pocket watch', a: -0.75, at: 0.13 },
  { id: 'lost_key', run: 'carousel', name: 'Tinker Tock\'s winding key', a: 0.8, at: 0.5 },
  { id: 'lost_pin', run: 'ship', name: 'Crumbs\' rolling pin', a: -0.8, at: 0.3 },
];
export const FIND_IDS = FINDS.map((f) => f.id);

function dress(N, q) {
  const R = rng(3700 + [...q.id].reduce((s, c) => s * 7 % 9973 + c.charCodeAt(0), 0)), P = (s) => frameAt(q, s), put = (s, a, h = 0.75) => { if (s > 4 && s < q.L - 4) q.glints.push({ s, a, h }); };
  const zone = (s) => laneAt(q, s) > 0, busy = (s, m = 6) => zone(s) || q.kicks.some((k) => s > k.s - m && s < k.s + k.gap + WH.over + m) || P(s).stick;
  // glints of starlight along the line somebody going fast would take: high up the outside of the bends
  const lean = (s) => { const F = P(s), k = dot(F.K, F.R); return clamp(-k * 26, -1.05, 1.05); };
  for (let s = (q.way === 'in' ? 26 : q.join ? WH.split + 8 : 10), i = 0; s < q.L - (q.way === 'out' ? 24 : 34); i++) {
    if (busy(s, 2)) { s += 4; continue; }
    const kind = i % 4, side = R() < 0.5 ? -1 : 1;
    if (kind === 3) { s += 12; continue; }
    const n = 5 + (R() * 3 | 0); for (let k = 0; k < n; k++) { const S = s + k * 2.6; if (busy(S, 1)) break; const b = lean(S); put(S, clamp(Math.abs(b) > 0.35 ? b * 0.85 : kind === 1 ? side * Math.sin(k * 0.7) * 0.8 : side * (0.2 + k * 0.1), -1.05, 1.05)); } s += n * 2.6 + 7;
  }
  // over a gap they hang in the air, right along your arc
  for (const k of q.kicks) { const v = 24, T = (k.gap + WH.over) / v; for (let i = 1; i < 7; i++) { const t = T * i / 7; put(k.s + v * t, 0, WH.fall * T / 2 * t - WH.fall * t * t / 2 + 0.7); } }
  // and round the inside of a loop or a corkscrew
  for (const m of q.marks) if (m.kind === 'loop' || m.kind === 'cork') for (let s = m.s0 + 5; s < m.s1 - 3; s += 3.4) put(s, 0);
  // arrows that push you on, before the loops and the jumps and here and there
  for (const m of q.marks) if ((m.kind === 'loop' || m.kind === 'jump') && !zone(m.s0 - 9)) q.pads.push({ s: m.s0 - 9, a: 0, w: 0.75 });
  if (!q.run) for (let s = q.way === 'out' ? 40 : 60; s < q.L - 40; s += 46 + R() * 20) if (!busy(s)) q.pads.push({ s, a: clamp(lean(s) * 0.8 + (R() - 0.5) * 0.5, -0.9, 0.9), w: 0.6 });
  // sheets of thin ice right across, to go SMASH
  if (!q.run && q.way !== 'out') for (const k of q.way === 'in' ? [0.5] : [0.34, 0.68]) { const s = q.L * k; if (!busy(s)) q.curtains.push({ s }); }
  if (q.way === 'out') q.curtains.push({ s: q.L * 0.42 });
  const f = FINDS.find((c) => c.run === q.id); if (f) { let s = q.room.s0 + (q.room.s1 - q.room.s0) * f.at; while (busy(s, 5) && s < q.room.s1 - 4) s += 1; q.find = { ...f, s, h: 0.8 }; q.glints = q.glints.filter((g) => Math.abs(g.s - s) > 6); }
}

// ---------------------------------------------------------------- sliding
export function newSlider(seg, s = 1.5) { return { seg, s, a: 0, w: 0, v: 7, h: 0, vh: 0, side: 0, boost: 0, trick: 0, flips: 0, smash: -1, n: 0, dist: 0, got: new Set(), ev: null }; }
const F0 = {};
// one small step. inp: { x: -1..1 (right), y: -1..1 (up: faster), jump }. r.ev says what just happened, r.star what you caught
export function stepSlider(r, inp, dt, N = getWhoosh()) {
  let q = N.segs[r.seg]; r.ev = null; r.star = -1; r.crash = -1; r.found = null;
  const F = frameAt(q, r.s, F0), open = isOpen(q, r.s), W = WH;
  if (r.boost > 0) r.boost -= dt;
  // speed: hills do most of it
  const want = r.boost > 0 ? W.boost : F.stick ? Math.max(W.sticky, Math.min(28, r.v)) : clamp(W.cruise - F.T[1] * W.slope + (inp.y > 0.3 ? W.tuck : inp.y < -0.45 ? -W.brake : 0), q.way === 'out' && r.s > q.L - 40 ? 24 : W.min, W.max);
  r.v += clamp(want - r.v, -W.ease * dt, (r.boost > 0 ? W.push : W.accel) * dt);
  // side to side: gravity, the bend throwing you up the outside, and your thumb
  const g = F.stick ? [-F.U[0] * W.g, -F.U[1] * W.g, -F.U[2] * W.g] : [0, -W.g, 0], sw = W.swing * r.v * r.v; for (let k = 0; k < 3; k++) g[k] -= F.K[k] * sw;
  const ca = Math.cos(r.a), sa = Math.sin(r.a), air = r.h > 0.05, ctl = air ? W.air : 1, side = dot(g, F.R) * ca + dot(g, F.U) * sa;
  r.w += (side * (air ? 0.15 : 1) + clamp(inp.x, -1, 1) * W.steer * ctl) * dt; r.w -= r.w * Math.min(1, W.damp * (Math.abs(inp.x) > 0.1 ? 0.8 : 1.5) * dt);
  r.a += r.w / W.r * dt;
  const low = q.join && r.side && r.a * r.side < 0 && r.s < W.split ? 0.5 * sm(r.s / 10) : 0, lim = open ? W.open : W.tube - low; r.edge = false; if (Math.abs(r.a) > lim) { const o = Math.sign(r.a); if (Math.abs(r.a) > lim + 0.02) r.a = o * Math.max(lim, Math.abs(r.a) - dt * 3); else r.a = o * lim; if (r.w * o > 2.5) r.ev = 'scrape'; if (r.w * o > 0) r.w *= -0.15; r.edge = true; }
  // on you go, and on to the next piece of slide
  const c0 = laneAt(q, r.s), rr = Math.max(0.9, W.r - r.h), x0 = r.side * c0 + Math.sin(r.a) * rr, s0 = r.s; r.s += r.v * dt; r.dist += r.v * dt;
  if (r.s >= q.L) {
    if (!q.next) { r.s = q.L - 1e-3; r.ev = 'out'; return r; }
    const two = q.next.length === 2, [to, ln] = q.next[two && (r.side || Math.sign(r.a) || 1) > 0 ? 1 : 0], over = r.s - q.L; r.turned = two ? (r.side > 0 ? 1 : -1) : 0;
    r.seg = to; r.s = over; r.side = ln; q = N.segs[to]; r.got = new Set(); r.smash = -1; r.ev = 'next'; return r;
  }
  // where two slides join or part: there's a ridge between them, and you roll down one side of it or the other
  const c1 = laneAt(q, r.s);
  if (c1 > 0 || c0 > 0) {
    const was = r.side; if (c1 > 0) r.side = Math.abs(x0) < 0.02 ? (inp.x || was || 1) > 0 ? 1 : -1 : Math.sign(x0);
    // (right up the wall you just go along with it; otherwise you keep your place and the floor moves under you)
    if (Math.abs(r.a) < 1.45 || (was && r.side !== was)) r.a = Math.asin(clamp((x0 - r.side * c1) / rr, -0.985, 0.985));
    if (c1 <= 0) r.side = 0;
  }
  // up in the air: over a gap you always come down on the far side of it
  const was = r.h > 0;
  // (a swipe a little early still counts: in the first moments of a jump, or just before the edge of one)
  r.tap = inp.jump ? 0 : (r.tap ?? 9) + dt;
  if (inp.jump) { if (!was && !F.stick) { r.vh = W.hop; r.h = 0.02; r.ev = 'hop'; } else if (was && !r.trick) r.want = 1; }
  const past = (s) => s0 < s && r.s >= s;
  for (const k of q.kicks) if (past(k.s)) { const T = (k.gap + W.over) / r.v; r.vh = W.fall * T / 2; r.h = Math.max(r.h, 0.03); r.ev = 'kick'; r.over = k.s + k.gap; if (r.tap < 0.3 && !r.trick) r.want = 1; }
  if (r.want && r.h > 0.4 && !r.trick && r.ev !== 'kick') { r.want = 0; r.trick = 1; r.ev = 'trick'; }
  if (r.h > 0) {
    r.vh -= W.fall * dt; r.h += r.vh * dt; if (r.over && r.s < r.over + 1 && r.h < 0.3 && r.vh < 0) { r.h = 0.3; r.vh = 0; } if (r.s > (r.over || 0) + 1) r.over = 0;
    if (r.h <= 0) { r.h = 0; r.vh = 0; r.want = 0; r.ev = 'land'; if (r.trick) { r.boost = Math.max(r.boost, W.trickT); r.flips++; r.trick = 0; r.ev = 'tricked'; } }
  }
  for (const p of q.pads) if (r.h < 0.7 && past(p.s) && Math.abs(p.a - r.a) < p.w) { r.boost = W.boostT; r.ev = 'boost'; }
  q.curtains.forEach((c, i) => { if (past(c.s)) { r.smash = i; r.crash = i; } });
  for (let i = 0; i < q.glints.length; i++) { const c = q.glints[i]; if (!r.got.has(i) && c.s > s0 - 0.9 && c.s <= r.s + 0.9 && reach(c, r.a, r.h) < W.grab) { r.got.add(i); r.star = i; r.n++; } }
  if (q.find && q.find.s > s0 - 0.9 && q.find.s <= r.s + 0.9 && reach(q.find, r.a, r.h) < W.grab + 0.25) r.found = q.find;
  return r;
}
// how far something on the ice is from a slider passing it (m)
export function reach(c, a, h) { return Math.hypot((c.a - a) * WH.r, Math.max(0, Math.abs(c.h - 0.75 - h) - 0.6)); }

// ---------------------------------------------------------------- the Room's side: where on the slides is this?
// near where they were (seg, s), up to `ahead` metres further on (into the next piece too). { seg, s, a, h, side } or null
export function whereabouts(N, x, y, z, seg, s, ahead) {
  let best = null, bd = 1e9;
  // (where two slides run side by side, near either of them will do)
  const look = (q, a, b) => { for (let i = Math.max(0, Math.floor(a / q.st)), e = Math.min(q.n - 1, Math.ceil(b / q.st)); i <= e; i++) { const j = i * 3, u = x - q.P[j], v = y - q.P[j + 1], w = z - q.P[j + 2], c = laneAt(q, i * q.st); let d = u * u + v * v + w * w; if (c > 0) d += c * c - 2 * c * Math.abs(u * q.R[j] + v * q.R[j + 1] + w * q.R[j + 2]); if (d < bd - 1e-9) { bd = d; best = [q, i]; } } };
  const q0 = N.segs[seg]; if (!q0) return null;
  look(q0, s - 5, s + ahead);
  if (q0.next && s + ahead > q0.L) for (const [to] of q0.next) { const q1 = N.segs[to], more = s + ahead - q0.L; look(q1, 0, more); if (q1.next && more > q1.L) for (const [t2] of q1.next) look(N.segs[t2], 0, more - q1.L); }
  if (!best || bd > (WH.r + 6) ** 2) return null;
  const [q, i] = best, at = (M) => [M[i * 3], M[i * 3 + 1], M[i * 3 + 2]], d = [x, y, z].map((v, k) => v - q.P[i * 3 + k]), S = clamp(i * q.st + dot(d, at(q.T)), 0, q.L), F = frameAt(q, S), e = [x - F.P[0], y - F.P[1], z - F.P[2]], c = laneAt(q, S);
  let u = dot(e, F.R); const v = dot(e, F.U), side = c > 0 ? (Math.sign(u) || 1) : 0; u -= side * c; const rad = Math.hypot(u, v);
  if (rad > WH.r + 1 && !(v > 0 && rad < 9)) return null;
  // (a jump goes up through the middle of the slide and out the other side, so high up "a" is measured from straight up)
  const high = v > 0 && Math.abs(u) < 2.2; return { seg: q.id, s: S, a: high ? 0 : Math.atan2(u, -v), h: high ? WH.r + v : Math.max(0, WH.r - rad), side };
}
// how many metres on from (seg, s) to (seg2, s2)? Infinity if you can't get there directly
export function onward(N, seg, s, seg2, s2) {
  if (seg === seg2) return s2 - s; const q = N.segs[seg]; if (!q.next) return Infinity;
  for (const [to] of q.next) { if (to === seg2) return q.L - s + s2; const q1 = N.segs[to]; if (q1.next) for (const [t2] of q1.next) if (t2 === seg2) return q.L - s + q1.L + s2; }
  return Infinity;
}
// what a fork's two sides lead to: { left, right }, each a list of places
export function forkSigns(N, q) {
  const ends = (id) => { const c = N.segs[id]; if (c.hole && c.way === 'out') return [c.hole]; return c.next.flatMap(([to]) => (N.segs[to].run ? [N.segs[to].run] : ends(to))); };
  return q.next && q.next.length === 2 ? { left: ends(q.next[0][0])[0], right: ends(q.next[1][0])[0] } : null;
}

// ---------------------------------------------------------------- the holes, up top
let HL = null;
// where each hole is: { id, name, x, y, z, rot, out: [x, y, z] (where you pop out from), line }
export function holes() {
  if (HL) return HL; const T = getTerrain();
  HL = HOLES.map((h) => { const y = T.heightAt(h.x, h.z), fx = Math.sin(h.rot), fz = Math.cos(h.rot); return { ...h, y, out: [h.x + fx * 0.9, y + 1.9, h.z + fz * 0.9], yaw: h.rot }; });
  return HL;
}
