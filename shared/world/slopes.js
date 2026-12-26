// Mount Marzipan (v0.44): the ski mountain east of the village. A fast lift from the Snowed In Lodge up to the top, and
// four long slopes that all end back beside the lift.
//
// It's really there: the land east of the old edge is this mountain (marzipan() is asked by terrain.js for every height
// out there), and you can see friends coming down it. But nobody walks on it: a rider is `s` metres down a slope's middle
// line and `q` metres across it (stepRider), so it's smooth at any speed and frame rate and the Room can check it. The
// same sums run on the server and on every device.
//
// A slope is a line on the map (`pts`), how steep each part of it is (`steep`) and a list of what's on it (`set`), read
// from the top: numbers are metres to go on before the next thing. See build() for the things.
import { noise2, fbm, smoothstep, lerp, clamp, rng } from '../math.js';

export const TOP = { x: 1000, z: -50, y: 220, r: 26 };          // the snowy square at the top
export const FOOT = { x: 118, z: -52, y: 0.4 };                 // where everybody ends up
export const SKI = {
  g: 14, drag: 0.0079, tuck: 0.0058, pull: 15.8, start: 9,          // falling; the air pushing back, less when you tuck; how the hill pulls you
  slow: 4.5, brake: 8.5, side: 12.5, grip: { board: 5.2, ski: 7.4 }, drift: 0.16,
  hop: 5.4, pop: 1.9, popT: 0.16, max: 32, zoom: 27.5, zoomT: 1.2, rushT: 6.5,
  spinT: 0.44, flipT: 0.58, link: 1.7,                          // a full turn, a flip, and how long you have to carry a combo on
  grid: 4.2, limit: 200, back: 14,                              // the countdown; nobody's out longer than this; stopping after the line
};
export const RIDES = ['board', 'ski'];
export const LIFT = { a: [109.5, -84], b: [1017, -50], ya: 5.0, yb: 224.7, time: 24, off: [1007, -50], side: 2.2, cab: 4.1 }; // (side: how far each cable is from the middle; cab: from the cable down to the floor)
export const SQUARE = { map: [1006, -66, 0.2], rack: [1012.5, -63.5, -0.3], pole: [1003, -35] }; // (on the square at the top: x, z, facing)
// the way there from the village: over the river, past the lodge, to the lift
export const SKI_PATH = [[62, -15], [76, -25], [90, -34.5], [104, -38.5], [113.5, -45], [115, -62], [111, -77]];
export const LODGE = { x: 103.5, z: -50.5, rot: Math.PI / 2, w: 12, d: 9, h: 10 };

// size of a jump: how long the ramp is, how high, how much room it needs after it
const KICK = [null, { len: 7, h: 1.25, room: 24 }, { len: 10, h: 2.3, room: 40 }, { len: 14, h: 3.7, room: 58 }, { len: 17, h: 4.9, room: 78 }];

export const SLOPES = {
  mile: {
    id: 'mile', name: 'Marshmallow Mile', grade: 1, best: 'either', col: '#ff5fa6', W: 15, say: 'Wide, soft and friendly',
    pts: [[985, -72], [960, -150], [890, -215], [845, -310], [765, -380], [680, -345], [640, -265], [560, -250], [505, -325], [445, -395], [365, -370], [325, -285], [345, -200], [300, -135], [225, -135], [175, -78], [118, -72]],
    steep: [1, 1.1, 0.9, 1.15, 0.85, 1.2, 0.9, 1.1, 1],
    set: [44, ['candy', 0, 6], 34, ['kick', 0, 1], 34, ['zoom', -5], ['candy', 5, 5], 26, ['snowmen', 3, 0], 26, ['kick', -5, 1], ['kick', 5, 1], 32, ['letter', 'S', 0, 2.6], 12, ['cane', 0, 0, 22], 44, ['rollers', 4], 50, ['candy', -6, 7, 1.8], 28, ['kick', 0, 2], 46, ['zoom', 0], 24, ['gates', 5, 24, 3.7], 134,
      ['cane', -5, -5, 20], ['cane', 5, 5, 20], 40, ['letter', 'N', 11, 1.2], 14, ['snowmen', 5, -3], 26, ['kick', 0, 2], 44, ['candy', 6, 7, -1.8], 28, ['zoom', 5], ['zoom', -5], 26, ['kick', 0, 1], 28, ['rollers', 5], 58, ['letter', 'O', 0, 3.4], 6, ['cane', 0, 0, 30], 52, ['snowmen', 4, 2], 26, ['kick', -5, 2], ['kick', 5, 1], 46, ['zoom', 0], 26, ['candy', 0, 8], 30, ['kick', 0, 3], ['fly', 'W'], 64, ['snowmen', 7, 0], 26, ['zoom', 0]],
  },
  cane: {
    id: 'cane', name: 'Candy Cane Alley', grade: 2, best: 'board', col: '#ff4d63', W: 13, say: 'Canes to grind and a half-pipe',
    pts: [[973.5, -59], [905, -64], [868, -135], [800, -205], [725, -190], [700, -105], [655, -30], [585, -45], [560, -130], [505, -195], [440, -170], [425, -80], [385, -15], [315, -25], [255, -75], [175, -60], [118, -59]],
    steep: [1.1, 0.95, 1.1, 0.9, 0.62, 0.62, 1.05, 1.15, 0.9, 1.05, 1],
    set: [46, ['cane', 0, 0, 20], 30, ['kick', -5, 2], ['kick', 5, 1], 34, ['cane', -4, -4, 18], ['box', 4, 4, 16], 28, ['cane', 4, 4, 18], ['box', -4, -4, 16], 26, ['kick', 0, 2], ['fly', 'S'], 46, ['zoom', 0], 22, ['rainbow', 0, 0, 30], 50,
      ['pipe', 270], 64, ['letter', 'N', 12.3, 3.3], 92, ['letter', 'O', -12.3, 3.3], 126, ['zoom', 0], 20, ['kick', 0, 3], 62, ['cane', -6, 0, 24], ['cane', 6, 0, 24], 27, ['cane', 0, 0, 24], 44, ['kick', -5, 2], ['rainbow', 5, 5, 26], 50, ['snowmen', 5, 0], 24, ['box', 0, 0, 20], 26, ['cane', -4, -4, 26], ['cane', 4, 4, 26], 14, ['letter', 'W', 4, 3.0], 34, ['zoom', 0], 20, ['kick', 0, 3], 60, ['candy', 0, 6]],
  },
  gum: {
    id: 'gum', name: 'Gumdrop Gully', grade: 2, best: 'ski', col: '#7ad04a', W: 13, say: 'Bumps, gates and quick turns',
    pts: [[973.5, -40], [914, 4], [905, 90], [850, 160], [775, 150], [740, 75], [680, 40], [625, 85], [605, 170], [545, 225], [475, 195], [462, 110], [415, 50], [364, 62], [350, 126], [308, 160], [263, 138], [257, 76], [237, 14], [180, -38], [118, -46]],
    steep: [1.05, 1, 1.15, 0.9, 1.1, 1, 0.95, 1.15, 0.95, 1.05, 1],
    set: [46, ['gates', 6, 22, 4.3], 140, ['kick', 0, 2], 44, ['moguls', 84], 92, ['letter', 'S', 0, 2.4], 6, ['kick', 0, 1], 34, ['zoom', 0], 18, ['gates', 7, 22, 4.9], 156, ['kick', -5, 2], ['kick', 5, 2], 46, ['letter', 'N', -11, 1.2], 6, ['moguls', 108], 118, ['zoom', 0], 20, ['kick', 0, 3], 60, ['gates', 6, 22, 5.5], 126, ['letter', 'O', 11, 1.2], 12, ['moguls', 70], 78, ['kick', 0, 2], ['fly', 'W'], 48, ['zoom', 0]],
  },
  icicle: {
    id: 'icicle', name: 'Icicle Canyon', grade: 3, best: 'either', col: '#4db8ff', W: 11, say: 'Steep, fast, and enormous jumps',
    pts: [[985, -28], [985, 60], [955, 150], [885, 215], [850, 300], [765, 335], [690, 290], [610, 310], [565, 390], [480, 400], [425, 335], [430, 265], [380, 215], [295, 226], [226, 200], [206, 120], [204, 38], [168, -26], [118, -33]],
    steep: [1.3, 0.7, 1.45, 0.75, 1.3, 0.8, 1.4, 0.7, 1.35, 0.8, 1.3, 1],
    set: [48, ['kick', 0, 3], 60, ['canyon', 150], 22, ['candy', 13, 7], 44, ['candy', -13, 7], 96, ['kick', 0, 2], 44, ['zoom', 0], 50, ['chasm'], 104, ['letter', 'S', 6, 1.2], 14, ['cane', 0, 0, 34], 58, ['kick', 0, 3], 64, ['canyon', 170], 112, ['letter', 'N', 14.5, 1.6], 84, ['kick', 0, 3], ['fly', 'O'], 80, ['zoom', 0], 40, ['chasm'], 104, ['rollers', 4], 52, ['rainbow', 0, 0, 34], 56, ['kick', -5, 3], ['cane', 5, 5, 26], 64, ['zoom', 0], 34, ['chasm'], ['fly', 'W'], 104, ['kick', 0, 2], 44, ['snowmen', 6, 0]],
  },
};
export const SLOPE_IDS = Object.keys(SLOPES);

// ---------------------------------------------------------------- making a slope
const STEP = 1.5, made = {};
export function getSlope(id) { return made[id] || (made[id] = build(SLOPES[id])); }
function middle(pts) { // a smooth curve through the points, even steps along it, no bend tighter than you can carve
  const raw = [], P = (i) => pts[clamp(i, 0, pts.length - 1)];
  for (let i = 0; i < pts.length - 1; i++) { const a = P(i - 1), b = P(i), c = P(i + 1), d = P(i + 2); for (let k = 0; k < 24; k++) { const t = k / 24, t2 = t * t, t3 = t2 * t; raw.push([0, 1].map((m) => 0.5 * (2 * b[m] + (c[m] - a[m]) * t + (2 * a[m] - 5 * b[m] + 4 * c[m] - d[m]) * t2 + (3 * b[m] - a[m] - 3 * c[m] + d[m]) * t3))); } }
  raw.push([...pts[pts.length - 1]]);
  for (let q = 0; q < 170; q++) for (let i = 1; i < raw.length - 1; i++) for (let m = 0; m < 2; m++) raw[i][m] += ((raw[i - 1][m] + raw[i + 1][m]) / 2 - raw[i][m]) * 0.9;
  const out = []; let need = 0, len = 0;
  for (let i = 0; i < raw.length - 1; i++) { const a = raw[i], b = raw[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]); while (need <= len + l) { const k = (need - len) / (l || 1); out.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]); need += STEP; } len += l; }
  return out;
}
// the resort at the bottom: the old hills in the north-east corner make way for it, and the run-outs lead into it
export const RESORT = { x0: 90, x1: 99, z0: -96, z1: -18, soft: 13, north: 28 };
export const footY = (x) => tailY(Math.max(0, x - FOOT.x));
export function resortK(x, z) { if (x < RESORT.x0 || x > 330) return 0; const d = Math.max((RESORT.z0 - z) * RESORT.soft / RESORT.north, z - RESORT.z1 - 26 * smoothstep(148, 160, x), 0); // (it opens out past the old edge)
  return d > RESORT.soft ? 0 : smoothstep(RESORT.x0, RESORT.x1, x) * (1 - smoothstep(0, RESORT.soft, d)); }
const TAIL = 130; // (the last stretch is the same on all four: down off the hill, over the line, level)
const tailY = (left) => FOOT.y + (left <= 40 ? 0 : ((left - 40) ** 2) * 0.0011);
function build(D) {
  const p = middle(D.pts), n = p.length, L = (n - 1) * STEP, C = { D, id: D.id, n, L, STEP, start: 6, finish: L - 34 }, F = () => new Float64Array(n);
  C.x = F(); C.z = F(); C.y = F(); C.gy = F(); C.yaw = F(); C.k = F(); C.w = F(); C.pipe = F(); C.can = F(); C.bed = F();
  for (let i = 0; i < n; i++) { C.x[i] = p[i][0]; C.z[i] = p[i][1]; }
  for (let i = 0; i < n; i++) { const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1); let w = Math.atan2(C.x[b] - C.x[a], C.z[b] - C.z[a]); if (i) { while (w - C.yaw[i - 1] > Math.PI) w -= Math.PI * 2; while (w - C.yaw[i - 1] < -Math.PI) w += Math.PI * 2; } C.yaw[i] = w; }
  for (let i = 0; i < n; i++) { const a = Math.max(0, i - 4), b = Math.min(n - 1, i + 4); C.k[i] = (C.yaw[b] - C.yaw[a]) / ((b - a) * STEP); }
  // what's on it
  Object.assign(C, { kicks: [], rails: [], gates: [], zooms: [], candies: [], men: [], letters: [], moguls: [], pipes: [], canyons: [], rolls: [], dips: [] });
  let s = 0; const R = rng(D.id.length * 977 + D.pts.length), gaps = D.set.reduce((a, it) => a + (typeof it === 'number' ? it : 0), 0); C.fit = (L - TAIL + 22) / gaps; // (the gaps stretch to fill it)
  for (const it of D.set) { if (typeof it === 'number') s += it * C.fit; else PUT[it[0]](C, s, it, R); }
  // how wide it is, and where it's a pipe or a canyon
  for (let i = 0; i < n; i++) {
    const q = i * STEP; C.w[i] = lerp(6, lerp(6, D.W, smoothstep(16, 105, q)), smoothstep(48, TAIL + 34, L - q));
    C.bed[i] = smoothstep(44, 90, L - q); // (0: the resort's own snow, dead level)
    for (const P of C.pipes) { const k = smoothstep(P.s0, P.s0 + 26, q) * (1 - smoothstep(P.s1 - 26, P.s1, q)); if (k > 0) C.pipe[i] = k; }
    for (const P of C.canyons) { const k = smoothstep(P.s0, P.s0 + 30, q) * (1 - smoothstep(P.s1 - 30, P.s1, q)); if (k > 0) C.can[i] = k; }
  }
  // how high: level at the gate, over the edge, then as steep as each part says, to fit between the top and the tail
  const g = F(); let sum = 0; const m = D.steep.length - 1;
  for (let i = 0; i < n; i++) { const q = i * STEP, t = clamp((q - 14) / (L - TAIL - 14), 0, 1) * m, j = Math.min(m - 1, Math.floor(t)), u = smoothstep(0, 1, t - j); g[i] = q > L - TAIL ? 0 : smoothstep(9, 26, q) * (lerp(D.steep[j], D.steep[j + 1], u) + 0.55 * smoothstep(12, 24, q) * (1 - smoothstep(34, 58, q))); if (i) sum += (g[i] + g[i - 1]) / 2 * STEP; }
  const k = (TOP.y - tailY(TAIL)) / sum; let y = TOP.y; C.y[0] = y;
  for (let i = 1; i < n; i++) { const left = L - i * STEP; if (left > TAIL) y -= (g[i] + g[i - 1]) / 2 * STEP * k; else y = tailY(left); C.y[i] = y; }
  for (let pass = 0; pass < 6; pass++) for (let i = 2; i < n - 24; i++) C.y[i] += ((C.y[i - 1] + C.y[i + 1]) / 2 - C.y[i]) * 0.6;
  for (let i = 0; i < n; i++) { const q = i * STEP; for (const o of C.rolls) if (q > o.s0 && q < o.s1) C.y[i] += o.h * Math.sin(((q - o.s0) / o.gap) * Math.PI) ** 2; for (const o of C.dips) if (q > o.s0 && q < o.s1) C.y[i] -= o.h * smoothstep(0, 5, q - o.s0) * smoothstep(0, 24, o.s1 - q); }
  for (let i = 0; i < n; i++) { const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1); C.gy[i] = (C.y[b] - C.y[a]) / ((b - a) * STEP); }
  // the sweets over a jump hang where you'd fly, and so does a letter: send somebody over it and see
  for (const K of C.kicks) {
    const r = newRider(); r.s = K.s - 30; r.q = K.q; r.v = K.size > 3 ? 23 : 21; const path = []; let top = null;
    for (let i = 0; i < 400; i++) { r.vq = 0; r.q = K.q; stepRider(r, { x: 0, y: 0, jump: false }, 1 / 60, C); if (r.s > K.s + 1 && !r.air && path.length) break; if (r.air && r.s > K.s) { path.push([r.s, r.y]); if (!top || r.vy > 0) top = [r.s, r.y]; } if (r.s > K.s + 90) break; }
    const n = path.length; K.fly = n ? path[n - 1][0] - K.s : 0; const put = (i) => { const [s, y] = path[Math.min(n - 1, Math.floor(i))]; return { s, q: K.q, h: y - flatY(C, s, K.q) + 0.9 }; };
    if (n) for (let i = 1; i <= K.sweets; i++) C.candies.push({ ...put(((i - 0.2) / (K.sweets + 0.6)) * n), air: 1 });
    for (const l of C.letters) if (l.over === K && n) Object.assign(l, put(path.findIndex((q) => q[0] >= top[0])));
  }
  C.candies.sort((a, b) => a.s - b.s); C.items = C.candies.length;
  return C;
}
const line = (C, s, q, n, dq = 0, gap = 3.2, h = 0.9) => { for (let i = 0; i < n; i++) C.candies.push({ s: s + i * gap, q: q + (dq ? Math.sin((i / (n - 1)) * Math.PI) * dq * 2.4 : 0), h }); };
const rail = (kind) => (C, s, [, q0, q1, len]) => { const h = kind === 'box' ? 0.62 : 0.95; C.rails.push({ i: C.rails.length, kind, s0: s, s1: s + len, q0, q1, h, up: kind === 'rainbow' ? 1.7 : 0 }); for (let i = 0; i < 3; i++) { const t = 0.3 + i * 0.25; C.candies.push({ s: s + len * t, q: lerp(q0, q1, t), h: h + 1.0 + (kind === 'rainbow' ? 1.7 * Math.sin(t * Math.PI) : 0) }); } };
const PUT = {
  kick(C, s, [, q, size]) { const K = KICK[size]; C.kicks.push({ s, q, size, w: size > 2 ? 4.2 : size > 1 ? 3.2 : 2.6, len: K.len, h: K.h, sweets: 2 + size }); },
  chasm(C, s) { const K = KICK[4]; C.kicks.push({ s, q: 0, size: 4, w: 30, len: K.len, h: K.h }); C.kicks[C.kicks.length - 1].sweets = 6; C.dips.push({ s0: s, s1: s + 56, h: 7.5 }); },
  cane: rail('cane'), box: rail('box'), rainbow: rail('rainbow'),
  zoom(C, s, [, q]) { C.zooms.push({ s, q }); },
  candy(C, s, [, q, n, dq]) { line(C, s, q, n, dq); },
  snowmen(C, s, [, n, q], R) { for (let i = 0; i < n; i++) C.men.push({ s: s + i * 1.3 + R() * 1.4, q: q + ((i % 2) * 2 - 1) * Math.ceil(i / 2) * 1.9 + (R() - 0.5) }); },
  letter(C, s, [, c, q, h]) { C.letters.push({ c, s, q, h }); },
  fly(C, s, [, c]) { C.letters.push({ c, over: C.kicks[C.kicks.length - 1], s: 0, q: 0, h: 0 }); }, // (at the top of the jump just before it)
  gates(C, s, [, n, gap, amp]) { const set = C.gates.length ? C.gates[C.gates.length - 1].set + 1 : 0; for (let i = 0; i < n; i++) C.gates.push({ s: s + i * gap, q: (i % 2 ? 1 : -1) * amp * (0.75 + 0.25 * ((i * 7) % 3) / 2), w: 4.4, set, i, n }); },
  moguls(C, s, [, len]) { C.moguls.push({ s0: s, s1: s + len }); },
  pipe(C, s, [, len]) { C.pipes.push({ s0: s, s1: s + len }); line(C, s + 40, 0, 4); },
  canyon(C, s, [, len]) { C.canyons.push({ s0: s, s1: s + len }); },
  rollers(C, s, [, n]) { C.rolls.push({ s0: s, s1: s + n * 11, gap: 11, h: 1.05 }); },
};

// ---------------------------------------------------------------- where things are
const at = { x: 0, z: 0, y: 0, gy: 0, yaw: 0, k: 0, w: 0, pipe: 0, can: 0, bed: 0 };
export function slopeAt(C, s, o = at) {
  const t = clamp(s, 0, C.L - 1e-6) / STEP, i = Math.floor(t), f = t - i, j = Math.min(C.n - 1, i + 1), m = (A) => A[i] + (A[j] - A[i]) * f;
  o.x = m(C.x); o.z = m(C.z); o.yaw = m(C.yaw); o.k = m(C.k); o.w = m(C.w); o.pipe = m(C.pipe); o.can = m(C.can); o.bed = m(C.bed);
  // (the height along a smooth curve, not a string of little flats: at these speeds you'd feel every joint)
  const f2 = f * f, f3 = f2 * f, a = C.gy[i] * STEP, b = C.gy[j] * STEP; o.y = C.y[i] * (2 * f3 - 3 * f2 + 1) + a * (f3 - 2 * f2 + f) + C.y[j] * (3 * f2 - 2 * f3) + b * (f3 - f2); o.gy = m(C.gy);
  return o;
}
// the shape across the slope: at q metres from the middle (measured along the snow), how far out that is and how high.
// A groomed run is nearly flat and curls up at the edges; the half-pipe's walls go up till they're all but upright; in
// the canyon the edges are walls of ice you can swoop up.
export const PIPE = { flat: 4.2, r: 6, a: 1.4 };
export const PIPE_LIP = PIPE.flat + PIPE.r * PIPE.a, PIPE_U = PIPE.flat + PIPE.r * Math.sin(PIPE.a), PIPE_H = PIPE.r * (1 - Math.cos(PIPE.a));
export function across(c, q, o) {
  const e = Math.max(0, Math.abs(q) - c.w), sg = Math.sign(q), curl = 0.085 + 0.13 * c.can; let u = q - sg * Math.min(e, 9) * 0.12 * c.can, y = q * q * 0.0022 + (e < 8 ? e * e * curl : 64 * curl + (e - 8) * 0.25);
  if (c.pipe > 0) {
    const a = Math.abs(q), p = clamp((a - PIPE.flat) / PIPE.r, 0, PIPE.a), pu = a < PIPE.flat ? a : PIPE.flat + PIPE.r * Math.sin(p) + Math.max(0, a - PIPE_LIP), py = PIPE.r * (1 - Math.cos(p)) + (a > PIPE_LIP ? 0.1 : 0);
    u = lerp(u, sg * pu, c.pipe); y = lerp(y, py, c.pipe);
  }
  o[0] = u; o[1] = y * c.bed; return o;
}
const ramp = (t) => t ** 1.7; // (a jump's ramp steepens towards its lip)
// jumps and the little run-ups to the rails: what they add to the height at (s, q)
export function bumpAt(C, s, q) {
  let h = 0;
  for (const k of C.kicks) if (s > k.s - k.len && s <= k.s) { const d = Math.abs(q - k.q) - k.w; if (d < 0.7) h = Math.max(h, k.h * ramp((s - k.s + k.len) / k.len) * (1 - smoothstep(0, 0.7, d))); }
  for (const r of C.rails) if (s > r.s0 - 5 && s <= r.s0) { const d = Math.abs(q - r.q0) - 1.15; if (d < 0.4) h = Math.max(h, r.h * ((s - r.s0 + 5) / 5) ** 1.3 * (1 - smoothstep(0, 0.4, d))); }
  return h;
}
// the bumps in a field of gumdrops: rounded, in rows, every other row stepped across
export const MOG = { ds: 8.4, dq: 5.4, h: 1.0 };
export function mogulAt(C, s, q) {
  for (const m of C.moguls) if (s > m.s0 && s < m.s1) { const a = (s - m.s0) / MOG.ds, i = Math.floor(a), b = q / MOG.dq + (i % 2) * 0.5, x = (a - i - 0.5) * 2, z = (b - Math.round(b)) * 2, r = x * x * 0.8 + z * z; return r < 1 ? MOG.h * (1 - r) ** 0.95 : 0; }
  return 0;
}
const ab = [0, 0], fl = {};
const flatY = (C, s, q) => slopeAt(C, s, fl).y + across(fl, q, [0, 0])[1];
export const groundAt = (C, s, q, c = slopeAt(C, s)) => c.y + across(c, q, ab)[1] + bumpAt(C, s, q);
// a spot in the world: s down the slope, q across it, up metres above the snow (or `y`, an exact height)
export function slopePoint(C, s, q, up = 0, y) { const c = slopeAt(C, s), o = across(c, q, ab), h = y ?? c.y + o[1] + bumpAt(C, s, q) + up; return [c.x - Math.cos(c.yaw) * o[0], h, c.z + Math.sin(c.yaw) * o[0], c.yaw]; }
export const railQ = (r, s) => lerp(r.q0, r.q1, clamp((s - r.s0) / (r.s1 - r.s0), 0, 1));
export const railY = (C, r, s) => { const t = clamp((s - r.s0) / (r.s1 - r.s0), 0, 1); return slopeAt(C, s).y + across(at, railQ(r, s), ab)[1] + r.h + r.up * Math.sin(t * Math.PI); };
// which bit of slope (x, z) is on, looking from a little behind `hint` to `ahead` past it: { s, q }, or null
export function locateOn(C, x, z, hint, ahead = 60, behind = 12) {
  let best = -1, bd = 1e9; const i0 = Math.max(0, Math.floor((hint - behind) / STEP)), i1 = Math.min(C.n - 1, Math.ceil((hint + ahead) / STEP));
  for (let i = i0; i <= i1; i++) { const d = (C.x[i] - x) ** 2 + (C.z[i] - z) ** 2; if (d < bd) { bd = d; best = i; } }
  if (best < 0) return null; const w = C.yaw[best], dx = x - C.x[best], dz = z - C.z[best], s = best * STEP + dx * Math.sin(w) + dz * Math.cos(w), u = -dx * Math.cos(w) + dz * Math.sin(w);
  if (Math.abs(u) > C.w[best] + 12 || Math.abs(s - best * STEP) > STEP * 2.5) return null;
  // (in the half-pipe, from how far out back to how far up the wall: near enough)
  let q = u; const k = C.pipe[best]; if (k > 0.5) { const a = Math.abs(u); q = Math.sign(u) * (a < PIPE.flat ? a : PIPE.flat + PIPE.r * Math.asin(clamp((a - PIPE.flat) / PIPE.r, 0, Math.sin(PIPE.a)))); }
  return { s, q };
}

// ---------------------------------------------------------------- riding it
export const startQ = (slot) => [0, -2.4, 2.4, -4.2, 4.2, -1.2, 1.2, 3.4][slot % 8];
export function newRider(gear = 'board', slot = 0) {
  return { gear, s: 6 - Math.floor(slot / 5) * 2.4, q: startQ(slot), v: 0, vq: 0, y: null, vy: 0, air: 0, wall: 0, rail: -1, railT: 0, zoom: 0, rush: 0, sugar: 0, wob: 0, down: 0, trick: null, next: null, nextT: 0, grab: null, spins: 0, flips: 0, airT: 0, lipT: 9, popT: 0,
    got: {}, letters: {}, men: {}, gate: 0, streak: 0, combo: null, score: 0, best: 0, absorb: 0, mog: -1, mogs: 0, ev: [], done: 0, lean: 0, face: 1 };
}
// what a trick's worth
export const GRABS = { indy: 'Indy', nose: 'Nose Grab', tail: 'Tail Grab', method: 'Method', mute: 'Mute', cross: 'Ski Cross' };
export function points(t) { // a trick is a little list: what, how much, [which]
  switch (t[0]) {
    case 'spin': { const n = clamp(t[1] | 0, 1, 6); return [0, 100, 250, 450, 700, 1000, 1400][n]; }
    case 'flip': { const n = clamp(t[1] | 0, 1, 4); return [0, 200, 500, 900, 1400][n]; }
    case 'grab': return 50 + Math.round(clamp(t[1], 0, 3) * 100);
    case 'air': return Math.round(clamp(t[1] - 1, 0, 3) * 100);
    case 'rail': return Math.round(clamp(t[1], 0, 60) * 9);
    case 'pop': return 40;
    case 'bump': return 25 * clamp(t[1] | 0, 0, 40);
    case 'gate': return 40 * clamp(t[1] | 0, 0, 12) + (t[2] ? 200 : 0);
    case 'man': return 30;
    default: return 0;
  }
}
// a combo: everything added up, times how many different things there are in it (six at most)
export function comboWorth(list, rush) { let n = 0; const kinds = new Set(); for (const t of list) { n += points(t); if (t[0] !== 'pop' && t[0] !== 'man' && t[0] !== 'air') kinds.add(t[0] + (t[0] === 'grab' || t[0] === 'rail' ? t[2] || '' : t[0] === 'spin' || t[0] === 'flip' ? t[1] : '')); } const mult = clamp(kinds.size, 1, 6); return { pts: Math.round(n), mult, total: Math.round(n * mult * (rush ? 2 : 1)) }; }
export function trickName(t) { const N = ['', '', 'Double ', 'Triple ', 'Quad ']; return t[0] === 'spin' ? String(t[1] * 360) : t[0] === 'flip' ? (N[t[1]] || '') + (t[2] === 'back' ? 'Backflip' : 'Frontflip') : t[0] === 'grab' ? GRABS[t[2]] || 'Grab' : t[0] === 'rail' ? { cane: 'Candy Cane', box: 'Chocolate Bar', rainbow: 'Rainbow Rail' }[t[2]] || 'Grind' : t[0] === 'air' ? 'Big Air' : t[0] === 'bump' ? 'Smooth x' + t[1] : t[0] === 'gate' ? (t[2] ? 'Every Gate!' : 'Gates x' + t[1]) : t[0] === 'pop' ? 'Perfect Pop' : t[0] === 'man' ? 'Pardon Me!' : ''; }

const add = (r, t, quiet) => { const c = r.combo || (r.combo = { list: [], t: 0, rush: 0 }); const last = c.list[c.list.length - 1]; if (last && last[0] === t[0] && (t[0] === 'bump' || t[0] === 'gate')) { last[1] += t[1]; if (t[2]) last[2] = t[2]; } else c.list.push(t); c.t = SKI.link; if (r.rush > 0) c.rush = 1; r.sugar = Math.min(1, r.sugar + points(t) / 2600); if (!quiet) r.ev.push({ k: 'trick', t }); };
export function bank(r) { // the combo's yours
  const c = r.combo; if (!c) return; r.combo = null; const w = comboWorth(c.list, c.rush); if (!w.total) return; r.score += w.total; r.best = Math.max(r.best, w.total); r.ev.push({ k: 'bank', ...w, list: c.list, rush: c.rush });
}
const goalFor = (r) => (r.zoom > 0 || r.rush > 0 ? 1 : 0);

// One step. inp: { x: -1..1 (right is +), y: -1..1 (1: tuck, -1: brake), jump, trick: 'L' 'R' 'U' 'D', grab: true while held }.
// go: the gate's open. What happened is left in r.ev, a list (for sounds, sparkles and the Room).
export function stepRider(r, inp, dt, C, go = true) {
  const G = SKI; let c = slopeAt(C, r.s); if (r.y === null) r.y = groundAt(C, r.s, r.q, c);
  if (inp.trick) { r.next = inp.trick; r.nextT = 0.3; } else if (r.nextT > 0) { r.nextT -= dt; if (r.nextT <= 0) r.next = null; }
  if (!go) { r.next = null; return r; }
  const over = r.s > C.finish; for (const k of ['zoom', 'rush', 'wob', 'down', 'popT']) if (r[k] > 0) r[k] = Math.max(0, r[k] - dt); r.lipT += dt;
  const x = r.down > 0 ? 0 : inp.x || 0, tuck = inp.y > 0.3 && r.down <= 0, s0 = r.s, q0 = r.q, y0 = r.y, inPipe = c.pipe > 0.55;
  r.lean += (x - r.lean) * Math.min(1, dt * 7);
  // ---- how fast
  if (r.rail >= 0) r.v += clamp(23 - r.v, -2, 5) * dt;
  else if (!r.air) {
    const hill = Math.max(-0.05, -c.gy), fast = goalFor(r); let a = G.pull * hill - (tuck || fast ? G.tuck : G.drag) * r.v * r.v;
    if (r.v < G.start && !over) a = Math.max(a, 7); // (a shove to get you going)
    if (inp.y < -0.45 && !over && !fast) a -= r.v > G.slow ? G.brake : 0;
    const e = Math.abs(r.q) - c.w; if (e > 0.6 && !inPipe && c.can < 0.4) a -= Math.min(7, e * 1.9) * (r.v > 9 ? 1 : 0); // (deep snow at the side)
    if (r.zoom > 0 && r.v < G.zoom) a = Math.max(a, 20); else if (r.rush > 0 && r.v < 26) a = Math.max(a, 8);
    if (r.down > 0) a = Math.min(a, r.v > 7 ? -13 : 0);
    if (over) a = -Math.max(3, (r.v * r.v) / (2 * Math.max(1.5, C.L - 5 - r.s))) * (r.v > 0.2 ? 1 : 0);
    r.v = clamp(r.v + a * dt, 0, G.max);
  } else r.v = Math.max(6, r.v - 0.4 * dt);
  // ---- across
  if (r.rail >= 0) { /* (the rail decides) */ }
  else if (r.air) { if (!r.wall) r.vq += (x * 5 - r.vq * 0.35) * dt * 1.5; }
  else if (inPipe) { // up one wall and down the other: the pipe swings you, the stick pumps it
    const o = across(c, r.q + 0.05, [0, 0])[1] - across(c, r.q - 0.05, [0, 0])[1]; r.vq += (-G.g * 0.86 * (o / 0.1) * c.pipe + x * 15 * (Math.abs(r.q) < PIPE.flat + 3 ? 1 : 0.35)) * dt; r.vq *= 1 - 0.12 * dt; r.vq = clamp(r.vq, -14.5, 14.5);
  } else {
    const want = x * G.side * Math.min(1, r.v / 9) * (r.gear === 'ski' ? 1.06 : 1); r.vq += (want - r.vq) * Math.min(1, G.grip[r.gear] * dt * (r.wob > 0 ? 0.5 : 1));
    r.vq += c.k * r.v * r.v * G.drift * dt * (r.gear === 'ski' ? 0.8 : 1); const e = Math.abs(r.q) - c.w; if (e > 0) r.vq -= Math.sign(r.q) * (6 + e * 9 * (1 - 0.45 * c.can)) * dt;
    if (Math.abs(x) < 0.55) for (const R of C.rails) { const dq = R.q0 - r.q; if (r.s > R.s0 - 15 && r.s < R.s0 && Math.abs(dq) < 2.7) r.vq += (dq * 5 - r.vq * 2.2) * dt * 3.2; } // (a rail draws you in a little)
    if (r.v > 12) r.v -= Math.abs(r.vq) * 0.055 * dt * 4;
  }
  r.s = Math.min(C.L - 2, r.s + r.v * dt / Math.max(0.6, 1 + c.k * across(c, r.q, ab)[0])); r.q += r.vq * dt;
  c = slopeAt(C, r.s); const lim = c.pipe > 0.55 ? PIPE_LIP : c.w + 7;
  // ---- off the lip of the half-pipe: straight up, and back down the same wall
  if (!r.air && r.rail < 0 && c.pipe > 0.55 && Math.abs(r.q) >= PIPE_LIP) {
    const up = Math.abs(r.vq); r.q = Math.sign(r.q) * (PIPE_LIP - 0.02);
    if (up > 2.2) { r.air = 1; r.wall = Math.sign(r.q); r.vy = up * 0.96 + (r.popT > 0 ? G.pop : 0) + c.gy * r.v; r.vq = 0; r.airT = 0; r.spins = r.flips = 0; r.y = c.y + PIPE_H + 0.02; r.ev.push({ k: 'off', wall: 1, v: up }); if (r.popT > 0) { add(r, ['pop']); r.popT = 0; } } else r.vq = -r.vq * 0.3;
  }
  if (Math.abs(r.q) > lim) { r.q = Math.sign(r.q) * lim; if (r.vq * r.q > 0) r.vq *= -0.2; }
  const g = r.wall ? c.y + PIPE_H * c.pipe : groundAt(C, r.s, r.q, c), slope = (g - y0) / dt;
  // ---- on a rail
  if (r.rail >= 0) {
    const R = C.rails[r.rail]; r.q = railQ(R, r.s); r.y = railY(C, R, r.s); r.vy = (r.y - y0) / dt; r.railT += r.s - s0; r.airT = 0; if (r.combo) r.combo.t = G.link;
    const off = r.s >= R.s1 - 0.05; if (off || inp.jump) { add(r, ['rail', Math.round(r.railT), R.kind]); r.rail = -1; r.air = 1; r.wall = 0; r.airT = 0; r.spins = r.flips = 0; r.vy += inp.jump ? G.hop : 1.6; r.vq = 0; r.ev.push({ k: inp.jump ? 'hop' : 'offrail' }); }
    spinOn(r, dt, inp); collect(r, C, s0); return r;
  }
  // riding up the little ramp on to a rail: it takes you, unless you've hopped over it
  if (!r.air && !inp.jump && c.pipe < 0.3) for (const R of C.rails) if (s0 < R.s0 && r.s >= R.s0 && Math.abs(R.q0 - r.q) < 1.5) { r.rail = R.i; r.railT = r.s - R.s0; r.q = railQ(R, r.s); r.y = railY(C, R, r.s); r.vq = 0; r.vy = 0; r.airT = 0; r.spins = r.flips = 0; r.ev.push({ k: 'rail', kind: R.kind }); collect(r, C, s0); return r; }
  if (!r.air) {
    // the snow drops away faster than you'd fall: you're flying
    const ball = y0 + r.vy * dt - G.g * dt * dt / 2; let fly = g < ball - 0.05 && r.vy > -40;
    if (!fly && r.v > 13 && c.pipe < 0.3 && Math.abs(r.q) < c.w + 1) { const under = (T) => groundAt(C, r.s + r.v * T, r.q) < y0 + r.vy * T - G.g * T * T / 2 - T * T * 6; if (under(0.26) && under(0.05) && under(0.13) && bumpAt(C, r.s, r.q) < 0.05 && bumpAt(C, r.s + r.v * 0.26, r.q) < 0.05) fly = true; slopeAt(C, r.s, at); } // (over a roller: let go of the snow a moment early, so it feels like a jump and not a wobble)
    if (inp.jump && r.down <= 0) {
      const lip = nextLip(C, r.s, r.q, r.v); if (c.pipe > 0.55 && Math.abs(r.q) > PIPE.flat + 1.5) r.popT = 0.5; // (up the wall already: save it for the lip)
      else if (lip !== null && lip < 0.32) r.popT = 0.4; else { r.vy = Math.max(slope, r.vy) + G.hop; fly = true; r.ev.push({ k: 'hop' }); }
    }
    if (fly) {
      r.air = 1; r.wall = 0; r.airT = 0; r.spins = r.flips = 0; r.y = Math.max(g, y0 + r.vy * dt); const big = bumpAt(C, s0, r.q) > 0.6 || r.vy > 3; r.lipT = 0;
      if (r.popT > 0) { r.vy += G.pop; add(r, ['pop']); r.popT = 0; } if (big) r.ev.push({ k: 'off', v: r.vy });
    } else { r.y = g; r.vy = clamp(slope, -30, 16); r.airT = 0; }
  } else {
    // ---- in the air
    if (inp.jump && r.lipT < G.popT && !r.wall) { r.vy += G.pop; r.lipT = 9; add(r, ['pop']); }
    r.vy -= G.g * dt; r.y = y0 + r.vy * dt; r.airT += dt; if (r.combo) r.combo.t = Math.max(r.combo.t, 0.9);
    spinOn(r, dt, inp);
    for (const R of C.rails) if (r.s > R.s0 - 0.6 && r.s < R.s1 - 1.5) { const dq = railQ(R, r.s) - r.q, ry = railY(C, R, r.s); slopeAt(C, r.s, at); if (Math.abs(dq) < 2.3 && r.y > ry - 0.3 && r.vy < 2) r.q += dq * Math.min(1, dt * 7); if (Math.abs(dq) < 1.35 && r.y <= ry + 0.12 && y0 >= ry - 0.55 && r.vy < 4) { finishTricks(r, true); r.air = 0; r.rail = R.i; r.railT = 0; r.y = ry; r.vq = 0; r.ev.push({ k: 'rail', kind: R.kind }); break; } }
    if (r.air && r.y <= g) touchDown(r, C, c, g, slope);
  }
  // ---- gumdrops: soak them up (crouch) or get bounced about
  if (!r.air) { const M = C.moguls.find((m) => r.s > m.s0 && r.s < m.s1); if (M) { const row = Math.floor((r.s - M.s0) / MOG.ds) + M.s0 * 10, h = mogulAt(C, r.s, r.q); if (row !== r.mog && h > MOG.h * 0.5) { r.mog = row; if (tuck || inp.soak) { r.mogs++; add(r, ['bump', 1], true); r.ev.push({ k: 'soak', n: r.mogs }); r.v = Math.min(24, r.v + 0.5); } else { r.mogs = 0; r.v *= r.gear === 'ski' ? 0.95 : 0.9; r.wob = 0.35; r.ev.push({ k: 'bump' }); } } } else r.mogs = 0; }
  if (r.combo && !r.air) { r.combo.t -= dt; if (r.combo.t <= 0) bank(r); }
  collect(r, C, s0); void q0;
  if (r.sugar >= 1) { r.sugar = 0; r.rush = G.rushT; r.ev.push({ k: 'rush' }); }
  if (over && !r.done) { r.done = 1; if (r.air) finishTricks(r, false); bank(r); r.ev.push({ k: 'finish' }); }
  return r;
}
// how long till the lip of the jump you're on (null: you're not on one)
function nextLip(C, s, q, v) { for (const k of C.kicks) if (s > k.s - k.len - v * 0.2 && s < k.s && Math.abs(q - k.q) < k.w) return (k.s - s) / Math.max(4, v); return null; }
// turning in the air: one turn at a time, the next one waiting
function spinOn(r, dt, inp) {
  if (!r.trick && r.next) { const d = r.next; r.next = null; r.nextT = 0; const flip = d === 'U' || d === 'D'; if (!(flip && r.rail >= 0)) { r.trick = { k: flip ? 'flip' : 'spin', d: d === 'L' || d === 'D' ? -1 : 1, t: 0, T: flip ? SKI.flipT : SKI.spinT }; r.ev.push({ k: 'start', d }); } }
  if (r.trick) { const t = r.trick; t.t += dt; if (t.t >= t.T) { r.trick = null; if (t.k === 'spin') { r.spins++; r.sd = t.d; } else { r.flips++; r.fd = t.d; } r.ev.push({ k: 'turn', n: t.k === 'spin' ? r.spins : r.flips, what: t.k }); if (r.rail >= 0) { finishTricks(r, true); } } }
  if (inp.grab && r.air && !r.grab) r.grab = { k: inp.y > 0.45 ? 'nose' : inp.y < -0.45 ? 'tail' : inp.x < -0.45 ? 'method' : inp.x > 0.45 ? 'mute' : r.gear === 'ski' ? 'cross' : 'indy', t: 0 }; if (r.grab) { if (inp.grab && r.air) r.grab.t += dt; else { if (r.grab.t > 0.18) add(r, ['grab', Math.round(r.grab.t * 10) / 10, r.grab.k]); r.grab = null; } }
}
function finishTricks(r, clean) {
  if (r.grab) { if (r.grab.t > 0.18) add(r, ['grab', Math.round(r.grab.t * 10) / 10, r.grab.k]); r.grab = null; }
  const t = r.trick; if (t) { if (clean || t.t / t.T > 0.55) { if (t.k === 'spin') { r.spins++; r.sd = t.d; } else { r.flips++; r.fd = t.d; } } r.trick = null; }
  if (r.spins) add(r, ['spin', r.spins]); if (r.flips) add(r, ['flip', r.flips, r.fd < 0 ? 'back' : 'front']); r.spins = r.flips = 0;
}
function touchDown(r, C, c, g, slope) {
  const hard = r.vy - slope, t = r.trick, half = t && t.t / t.T <= 0.55; r.air = 0; r.y = g; const wall = r.wall; r.wall = 0; if (wall) r.vq = -wall * Math.min(13.5, Math.max(4, Math.abs(r.vy - c.gy * r.v) * 0.93)); r.vy = clamp(slope, -30, 16);
  if (half && (r.airT < 0.35 || t.t / t.T < 0.22)) { // (only just started it? Then you didn't)
    r.trick = null; finishTricks(r, false); return; }
  if (half) { // came down half way round: over you go (and up again in a moment, no harm done)
    r.trick = null; r.grab = null; r.spins = r.flips = 0; r.combo = null; r.down = 1.0; r.streak = 0; r.ev.push({ k: 'tumble' }); return;
  }
  const did = !!t || r.spins || r.flips || !!r.grab; if (r.airT > 1.25) add(r, ['air', Math.round(r.airT * 10) / 10], true); finishTricks(r, true); r.ev.push({ k: 'land', hard: -hard, did, air: r.airT }); if (did) { r.zoom = Math.max(r.zoom, 0.55); if (r.combo) r.combo.t = SKI.link; }
}
function collect(r, C, s0) {
  const near = (o, h, w = 1.6) => o.s > s0 - 0.8 && o.s <= r.s + 0.8 && Math.abs(o.q - r.q) < w && Math.abs(r.y - groundFor(C, o) - (h - 0.9)) < 2.1;
  for (let i = 0; i < C.candies.length; i++) { const o = C.candies[i]; if (!r.got[i] && o.s > s0 - 1 && o.s < r.s + 1 && near(o, o.h)) { r.got[i] = 1; r.sugar = Math.min(1, r.sugar + 0.012); r.ev.push({ k: 'candy', i }); } }
  for (const o of C.letters) if (!r.letters[o.c] && near(o, o.h, 2.3)) { r.letters[o.c] = 1; r.ev.push({ k: 'letter', c: o.c }); }
  for (let i = 0; i < C.men.length; i++) { const o = C.men[i]; if (!r.men[i] && o.s > s0 - 0.6 && o.s < r.s + 0.6 && Math.abs(o.q - r.q) < 1.15 && r.y < groundFor(C, o) + 1.7) { r.men[i] = 1; r.v *= 0.97; add(r, ['man'], true); r.ev.push({ k: 'man', i }); } }
  if (r.rail < 0) for (const o of C.zooms) if (!r.air && o.s > s0 - 1.4 && o.s < r.s + 1.4 && Math.abs(o.q - r.q) < 1.9) { if (r.zoom < SKI.zoomT - 0.25) r.ev.push({ k: 'zoom' }); r.zoom = SKI.zoomT; }
  while (r.gate < C.gates.length && C.gates[r.gate].s <= r.s) { const o = C.gates[r.gate++]; if (o.s < s0 - 1) continue; const yes = Math.abs(o.q - r.q) < o.w / 2 + 0.35; if (o.i === 0) r.streak = 0; if (yes) { r.streak++; const every = r.streak === o.n; add(r, ['gate', 1, every ? 1 : 0], true); r.v = Math.min(30, r.v + (r.gear === 'ski' ? 1.1 : 0.6)); r.ev.push({ k: 'gate', yes: 1, i: r.gate - 1, n: r.streak, every }); if (every) r.zoom = Math.max(r.zoom, 0.9); } else { r.streak = 0; r.ev.push({ k: 'gate', yes: 0, i: r.gate - 1 }); } }
}
// (how high the snow is under something: looked up once, they don't move)
function groundFor(C, o) { return o.gy0 ?? (o.gy0 = flatY(C, o.s, o.q)); }

// A rider who knows the slope: for the tests, for the medals' times, and for the penguins out for a run. skill 0 to 1.
export function autoInput(r, C, skill = 1, R = Math.random) {
  const inp = { x: 0, y: skill > 0.3 ? 0.6 : 0, jump: false, trick: null, grab: false }, c = slopeAt(C, r.s, {}); let want = 0;
  if (c.pipe > 0.55) { inp.x = Math.abs(r.q) < PIPE.flat + 1 ? Math.sign(r.vq || 1) : 0; if (r.air && r.airT < 0.05 && r.vy - c.gy * r.v > 7) inp.trick = R() < 0.5 ? 'L' : 'D'; return inp; }
  const look = r.v * 1.1 + 6, gate = C.gates[r.gate]; if (gate && gate.s < r.s + look + 8) want = gate.q;
  else { let bd = 1e9; for (const L of [C.kicks, C.rails, C.zooms, C.letters]) for (const o of L) { const s = o.s0 ?? o.s, q = o.q0 ?? o.q; if (s > r.s + 1 && s < r.s + look * 1.7) { const d = s - r.s + Math.abs(q - r.q) * 3; if (d < bd) { bd = d; want = q; } } } if (bd > 1e8) want = 0; }
  const lead = c.k * r.v * r.v * SKI.drift / SKI.grip[r.gear] * 0.8; inp.x = clamp((want - r.q) * 0.5 - r.vq * 0.06 - lead * 0.1, -1, 1);
  if (r.air && r.airT < 0.05 && r.vy > 2 && skill > 0.4) inp.trick = ['L', 'R', 'U', 'D'][Math.floor(R() * 4)];
  if (r.air && skill > 0.7 && r.airT > 0.6 && !r.trick && r.vy > -6) inp.grab = true;
  const lip = nextLip(C, r.s, r.q, r.v); if (lip !== null && lip < 0.2 && skill > 0.8) inp.jump = true;
  return inp;
}

// ---------------------------------------------------------------- the mountain
export const EAST = { x0: 160, x1: 1290, z0: -580, z1: 540, step: 10 };
let land = null;
const inEast = (x, z) => x > EAST.x0 && x < EAST.x1 && z > EAST.z0 && z < EAST.z1;
function buildLand(natural) {
  const N = (EAST.x1 - EAST.x0) / EAST.step + 1, M = (EAST.z1 - EAST.z0) / EAST.step + 1, h = new Float32Array(N * M), near = new Float32Array(N * M).fill(999), Cs = SLOPE_IDS.map(getSlope);
  for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) {
    const x = EAST.x0 + i * EAST.step, z = EAST.z0 + j * EAST.step, t = (x - 150) / (TOP.x - 150), side = Math.abs(z + 20);
    // the body of it: a long ramp up to the top, shoulders falling away either side, a wall of peaks behind
    let m = TOP.y * smoothstep(-0.12, 1.02, t) * (1 - 0.42 * smoothstep(230, 560, side)) + 14 * fbm(x * 0.011, z * 0.011, 3, 301) + 5 * noise2(x * 0.04, z * 0.04, 302);
    { const pd = Math.hypot(x - 1168, (z + 55) / 1.2), rg = 1 - Math.abs(noise2(x * 0.016, z * 0.016, 306)); m += 265 * Math.max(0, 1 - pd / 230) ** 1.25 * (0.82 + 0.3 * rg) + smoothstep(1050, 1150, x) * (34 + 60 * Math.abs(noise2(x * 0.012, z * 0.012, 303))); } // (the peak itself, right behind the square)
    m += smoothstep(330, 520, side) * 34 * Math.abs(noise2(x * 0.014, z * 0.014, 304)) + smoothstep(405, 530, side) * smoothstep(190, 330, x) * (95 + 130 * (1 - Math.abs(noise2(x * 0.013, z * 0.013, 307))) ** 2); // (and peaks all along both sides: there's always a mountain at the end of the view)
    let W = 1, H = m, low = 1e9, dn = 1e9;
    for (const C of Cs) {
      let bd = 1e9, b = 0; for (let k = 0; k < C.n; k += 6) { const d = (C.x[k] - x) ** 2 + (C.z[k] - z) ** 2; if (d < bd) { bd = d; b = k; } } if (bd > 48000) continue; for (let k = Math.max(0, b - 6); k < Math.min(C.n, b + 7); k++) { const d = (C.x[k] - x) ** 2 + (C.z[k] - z) ** 2; if (d < bd) { bd = d; b = k; } }
      const d = Math.sqrt(bd), core = C.w[b] + 11, y = C.y[b]; dn = Math.min(dn, d - C.w[b]); if (d < core) low = Math.min(low, y - (1.6 + 1.4 * (1 - d / core)) * C.bed[b] - (C.dips.some((o) => Math.abs(b * STEP - o.s0) < 15) ? 9 : 0)); const w = (17 / Math.max(1.5, d - core)) ** 2.1; W += w; H += w * (y + 1.2);
    }
    let y = low < 1e8 ? low : H / W; const dt = Math.hypot(x - TOP.x, z - TOP.z); if (low > 1e8 || dt < TOP.r + 6) y = lerp(TOP.y, y, smoothstep(TOP.r + 8, TOP.r + 34, dt));
    const e = smoothstep(EAST.x0, EAST.x0 + 30, x);
    h[j * N + i] = lerp(natural(x, z), y, low < 1e8 ? Math.max(e, smoothstep(EAST.x0, EAST.x0 + 8, x)) : e); near[j * N + i] = dn;
  }
  return { N, M, h, near };
}
function sample(A, x, z) { const gx = (x - EAST.x0) / EAST.step, gz = (z - EAST.z0) / EAST.step, i = Math.min(land.N - 2, Math.floor(gx)), j = Math.min(land.M - 2, Math.floor(gz)), fx = gx - i, fz = gz - j, N = land.N, a = A[j * N + i], b = A[j * N + i + 1], c = A[(j + 1) * N + i], d = A[(j + 1) * N + i + 1]; return fx + fz <= 1 ? a + (b - a) * fx + (c - a) * fz : d + (c - d) * (1 - fx) + (b - d) * (1 - fz); }
// the height of the land out there (natural: what it would be without the mountain); null: not our business
export function marzipan(x, z, natural) { if (!inEast(x, z)) return null; if (!land) { land = {}; land = buildLand(natural); } return land.h ? sample(land.h, x, z) : null; }
export const eastGrid = () => land;
// how far it is from here to the edge of the nearest slope
export const offPiste = (x, z) => (land && land.near && inEast(x, z) ? sample(land.near, x, z) : 999);
export const onTop = (x, z, m = 0) => Math.hypot(x - TOP.x, z - TOP.z) < TOP.r - m;

// ---------------------------------------------------------------- the lift
// The pylons stand clear of the slopes, 15 m up; the last one's at the edge of the square and taller, so the gondolas come
// in over everybody's heads.
const ease = (t) => { const a = 0.09; return t < a ? (t * t) / (2 * a * (1 - a)) : t > 1 - a ? 1 - ((1 - t) ** 2) / (2 * a * (1 - a)) : (t - a / 2) / (1 - a); };
export function liftAt(t, o = [0, 0, 0]) { return cableAt(ease(clamp(t, 0, 1)), o); }
let tops = null; const cuts = [0];
export function pylons(heightAt) {
  if (tops) return tops; const T = [[LIFT.a[0], LIFT.ya, LIFT.a[1]]], at = (k) => [lerp(LIFT.a[0], LIFT.b[0], k), lerp(LIFT.a[1], LIFT.b[1], k)];
  for (const k0 of [0.085, 0.2, 0.32, 0.44, 0.56, 0.68, 0.8]) { let best = k0, bd = -1; for (let i = -12; i <= 12; i++) { const k = k0 + i * 0.0035, [x, z] = at(k), d = Math.min(9, heightAt(x, z) && offPiste(x, z)) - Math.abs(i) * 0.2; if (d > bd) { bd = d; best = k; } } const [x, z] = at(best); T.push([x, heightAt(x, z) + 15, z]); }
  { const [x, z] = at(0.937); T.push([x, Math.max(heightAt(x, z) + 14, TOP.y + 11.5), z]); }
  T.push([LIFT.b[0], LIFT.yb, LIFT.b[1]]);
  // (over a hump between two of them? Both a bit taller, till there's room under everybody's feet)
  for (let n = 0; n < 12; n++) for (let i = 1; i < T.length - 2; i++) { const a = T[i], b = T[i + 1]; let low = 9; for (let f = 0.1; f < 0.95; f += 0.1) low = Math.min(low, lerp(a[1], b[1], f) - 10.4 * f * (1 - f) - LIFT.cab - heightAt(lerp(a[0], b[0], f), lerp(a[2], b[2], f))); if (low < 5) { a[1] += 1.2; b[1] += 1.2; } }
  let sum = 0; for (let i = 1; i < T.length; i++) { sum += Math.hypot(T[i][0] - T[i - 1][0], T[i][1] - T[i - 1][1], T[i][2] - T[i - 1][2]); cuts[i] = sum; } for (let i = 1; i < T.length; i++) cuts[i] /= sum; return (tops = T);
}
export function cableAt(k, o = [0, 0, 0]) { k = clamp(k, 0, 1); let i = 0; while (i < cuts.length - 2 && k > cuts[i + 1]) i++; const f = (k - cuts[i]) / (cuts[i + 1] - cuts[i]), a = tops[i], b = tops[i + 1]; for (let m = 0; m < 3; m++) o[m] = lerp(a[m], b[m], f); o[1] -= 4 * f * (1 - f) * Math.min(2.6, (cuts[i + 1] - cuts[i]) * 22); return o; }

// ---------------------------------------------------------------- medals
// seconds for bronze, silver, gold; points for bronze, silver, gold
export const MEDALS = {
  mile: { time: [72, 61, 54], score: [1500, 5000, 12000] }, cane: { time: [66, 56, 49], score: [2000, 7000, 16000] },
  gum: { time: [76, 65, 57.5], score: [1500, 5000, 12000] }, icicle: { time: [76, 66, 59], score: [2500, 8000, 18000] },
};
export const medalFor = (id, kind, v) => { const M = MEDALS[id][kind]; let n = 0; for (let i = 0; i < 3; i++) if (kind === 'time' ? v <= M[i] : v >= M[i]) n = i + 1; return n; };
export const skiKey = (id, k) => `sk:${id}:${k}`;
// medals won: up to three for time, three for tricks, and one for the letters, on each slope (28 in all)
export function medalsOf(has) { let n = 0; for (const id of SLOPE_IDS) { for (const k of ['t', 'p']) for (let i = 1; i <= 3; i++) if (has(skiKey(id, k + i))) n++; if (has(skiKey(id, 'w'))) n++; } return n; }
export const MEDAL_GIFTS = { 3: 'ride_peppermint', 7: 'ride_aurora', 12: 'ride_cocoa', 18: 'ride_comet', 24: 'ride_humbug', 28: 'ride_gold' };
