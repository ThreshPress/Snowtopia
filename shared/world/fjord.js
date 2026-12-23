// The Fjord Run (v0.31): a bobsled run of packed snow out on the frozen fjord, from the lighthouse islet down through
// the icebergs to the foot of Frostwatch Overlook, where the Waddle Gang race. It's really there (you can see it from
// the railing), but nobody walks on it: a racer is `s` metres along its middle line and `u` metres to the right of
// it (stepRacer), so it's smooth at any speed and frame rate, and the Room can check it. The same sums run on the
// server and on every client; the gang's race is worked out once, up front (gangRun), and everyone sees the same one.
import { FJORD } from './terrain.js';
import { rng } from '../math.js';

// the middle line: x, z, and height above the sea ice (a gentle hill all the way down)
const POINTS = [
  [94, 336, 9], [68, 336, 8.2], [38, 352, 7.2], [4, 368, 6.4], [-36, 360, 5.8], [-56, 324, 5.2], [-40, 288, 4.7], [-8, 276, 4.3], [24, 292, 3.9], [58, 294, 3.5], [84, 268, 3.1],
  [78, 234, 2.8], [44, 234, 2.5], [18, 248, 2.3], [-10, 248, 2.1], [-40, 234, 2.0], [-22, 210, 1.9], [2, 203, 1.8], [26, 206, 1.7], [44, 191, 1.6], [41, 170, 1.5], [18, 163, 1.45], [-6, 164, 1.4],
];
export const RACE = {
  W: 4.8,                 // half the width of the ice
  cruise: 17.5, tuck: 1.3, boost: 25.5, accel: 7.5, push: 18, ease: 4.5, // speeds (m/s) and how quickly you get to them
  steer: 8.2, grip: 6.5, drift: 0.3,
  hop: 5.2, kick: 7.2, g: 16, boostT: 1.15, trickT: 0.7, bump: 0.5,
  grid: 5.5,              // seconds on the start line before the off
  limit: 110,             // a race is over by then, whoever's still out
  top: 30,                // nobody goes faster than this (the Room's check)
};
export const GANG = [ // Torpedo's the fastest: beat him and you've won
  { name: 'Torpedo', k: 0.98, seed: 5, wob: 0.35, look: 0 }, { name: 'Zip', k: 0.955, seed: 11, wob: 0.8, look: 1 },
  { name: 'Splash', k: 0.93, seed: 23, wob: 1.1, look: 2 }, { name: 'Pebble', k: 0.9, seed: 37, wob: 1.4, look: 3 },
];

const STEP = 1.5;
let RUN = null;
export function getRun() {
  if (RUN) return RUN;
  // a smooth curve through the points (Catmull-Rom), then even steps along it
  const raw = [], P = (i) => POINTS[Math.max(0, Math.min(POINTS.length - 1, i))];
  for (let i = 0; i < POINTS.length - 1; i++) {
    const a = P(i - 1), b = P(i), c = P(i + 1), d = P(i + 2);
    for (let k = 0; k < 24; k++) {
      const t = k / 24, t2 = t * t, t3 = t2 * t;
      raw.push([0, 1, 2].map((m) => 0.5 * (2 * b[m] + (c[m] - a[m]) * t + (2 * a[m] - 5 * b[m] + 4 * c[m] - d[m]) * t2 + (3 * b[m] - a[m] - 3 * c[m] + d[m]) * t3)));
    }
  }
  raw.push([...POINTS[POINTS.length - 1]]);
  // (rounded off, so there's no bend tighter than you can carve)
  for (let pass = 0; pass < 90; pass++) for (let i = 1; i < raw.length - 1; i++) for (let m = 0; m < 3; m++) raw[i][m] += ((raw[i - 1][m] + raw[i + 1][m]) / 2 - raw[i][m]) * 0.9;
  const pts = []; let need = 0, len = 0;
  for (let i = 0; i < raw.length - 1; i++) {
    const a = raw[i], b = raw[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    while (need <= len + l) { const k = (need - len) / (l || 1); pts.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]); need += STEP; }
    len += l;
  }
  const n = pts.length, L = (n - 1) * STEP;
  const x = new Float64Array(n), y = new Float64Array(n), z = new Float64Array(n), yaw = new Float64Array(n), k = new Float64Array(n);
  for (let i = 0; i < n; i++) { x[i] = pts[i][0]; z[i] = pts[i][1]; y[i] = FJORD.sea + pts[i][2]; }
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1);
    let w = Math.atan2(x[b] - x[a], z[b] - z[a]);
    if (i) { while (w - yaw[i - 1] > Math.PI) w -= Math.PI * 2; while (w - yaw[i - 1] < -Math.PI) w += Math.PI * 2; }
    yaw[i] = w; // (unwrapped, so it can be averaged)
  }
  for (let i = 0; i < n; i++) { const a = Math.max(0, i - 3), b = Math.min(n - 1, i + 3); k[i] = (yaw[b] - yaw[a]) / ((b - a) * STEP); }
  RUN = { n, L, x, y, z, yaw, k, start: 8, finish: L - 30 };
  Object.assign(RUN, items(RUN));
  return RUN;
}
// what's on the ice: arrows that speed you up, soft heaps of snow that slow you down, kickers to fly off, and coins
function items(run) {
  const R = rng(9176), boosts = [], heaps = [], kicks = [], coins = [], W = RACE.W;
  const line = (s, u, n, gap = 2.4, du = 0) => { for (let i = 0; i < n; i++) coins.push({ s: s + i * gap, u: Math.max(-W + 0.9, Math.min(W - 0.9, u + du * i)) }); };
  let side = 1;
  // (every 34 metres or so, one of a few little set pieces; the first and last stretches are clear)
  let i = 0;
  for (let s = 52; s < run.finish - 40; s += 31 + R() * 7, i++) {
    side = -side; const a = side * (1.6 + R() * 1.2), kind = [0, 1, 2, 0, 3, 1, 4][i % 7];
    if (kind === 0) { boosts.push({ s, u: a }); line(s + 6, a, 4); heaps.push({ s: s + 2, u: -a * 0.9, r: 1.15 }); }              // arrows one side, a heap the other
    else if (kind === 1) { heaps.push({ s, u: 0, r: 1.35 }, { s: s + 13, u: a, r: 1.15 }); line(s - 3, -a, 3); line(s + 10, -a * 0.8, 4); } // weave through
    else if (kind === 2) { kicks.push({ s, u: 0, w: 2.6 }); line(s + 4, 0, 4, 2.6); }                                            // up and over, coins in the air
    else if (kind === 3) { line(s, -a, 6, 2.4, a * 0.4); }                                                                       // a long curl of coins
    else { kicks.push({ s, u: a, w: 1.7 }); boosts.push({ s: s + 1, u: -a }); line(s + 4, a, 3, 2.6); }                           // fly or zoom
  }
  boosts.push({ s: run.finish - 34, u: 2.2 }, { s: run.finish - 34, u: -2.2 }); // one last dash
  return { boosts, heaps, kicks, coins };
}

// the run's middle line at s: { x, y, z, yaw, k }
export function runAt(run, s, out = {}) {
  const q = Math.max(0, Math.min(run.L - 1e-6, s)) / STEP, i = Math.floor(q), f = q - i, j = Math.min(run.n - 1, i + 1);
  out.x = run.x[i] + (run.x[j] - run.x[i]) * f; out.y = run.y[i] + (run.y[j] - run.y[i]) * f; out.z = run.z[i] + (run.z[j] - run.z[i]) * f;
  out.yaw = run.yaw[i] + (run.yaw[j] - run.yaw[i]) * f; out.k = run.k[i] + (run.k[j] - run.k[i]) * f;
  return out;
}
// how far the ice curls up at its edges
export const bankAt = (u) => { const e = Math.max(0, Math.abs(u) - RACE.W * 0.62); return e * e * 0.16; };
// a spot on the run in the world: s along, u to the right, h up: [x, y, z, yaw]
export function runPoint(run, s, u, h = 0) {
  const c = runAt(run, s); return [c.x - Math.cos(c.yaw) * u, c.y + bankAt(u) + h, c.z + Math.sin(c.yaw) * u, c.yaw];
}
// where (x, z) is on the run, looking only from a little behind `hint` to `ahead` metres past it:
// { s, u, d } (d: how far off the end of a side-to-side line it is), or null if it isn't on that stretch at all
export function locate(run, x, z, hint, ahead = 40) {
  let best = -1, bd = Infinity;
  const i0 = Math.max(0, Math.floor((hint - 10) / STEP)), i1 = Math.min(run.n - 1, Math.ceil((hint + ahead) / STEP));
  for (let i = i0; i <= i1; i++) { const d = (run.x[i] - x) ** 2 + (run.z[i] - z) ** 2; if (d < bd) { bd = d; best = i; } }
  if (best < 0) return null;
  const w = run.yaw[best], dx = x - run.x[best], dz = z - run.z[best];
  const s = best * STEP + dx * Math.sin(w) + dz * Math.cos(w), u = -dx * Math.cos(w) + dz * Math.sin(w);
  return Math.abs(u) > RACE.W + 2 || Math.abs(s - best * STEP) > STEP * 2 ? null : { s, u };
}

// a racer on the start line: slot 0 is on the inside
export function gridSpot(slot) { return { s: RUN_START(slot), u: [-0.9, 0.9, -2.7, 2.7][slot % 4] }; }
const RUN_START = (slot) => (slot < 4 ? 8 : 5.6);
export const newRacer = (slot = 0) => ({ ...gridSpot(slot), v: 0, vu: 0, h: 0, vh: 0, boost: 0, wob: 0, trick: 0, flips: 0, hits: {}, got: {}, ev: null });

// One step of a slide down the run. inp: { steer: -1..1 (right is +), tuck: -1..1 (stick up or down), jump }.
// go: the flag's down. k: how fast this one is (1 for people). What happened is left in r.ev (for sounds and sparkle).
export function stepRacer(r, inp, dt, run, go = true, k = 1) {
  const R = RACE, c = runAt(run, r.s); r.ev = null;
  if (!go) return r;
  const over = r.s > run.finish;
  // speed: a comfortable cruise, faster on the arrows, slower in deep snow; braking a little if you pull back
  if (r.boost > 0) r.boost -= dt;
  if (r.wob > 0) r.wob -= dt;
  const want = over ? 0 : (r.boost > 0 ? R.boost : R.cruise + (inp.tuck > 0.3 ? R.tuck : 0)) * k * (inp.tuck < -0.45 && r.boost <= 0 ? 0.6 : 1);
  if (r.v < want) r.v = Math.min(want, r.v + (r.boost > 0 ? R.push : R.accel) * dt); else r.v = Math.max(want, r.v - (over ? 9 : R.ease) * dt);
  if (over && r.s > run.L - 6) r.v = Math.min(r.v, Math.max(0, (run.L - 3 - r.s) * 3));
  // side to side: the stick, and the bend pushing you outwards
  const ctl = r.h > 0.05 ? 0.35 : 1;
  r.vu += ((inp.steer || 0) * R.steer * Math.min(1, r.v / 8) - r.vu) * Math.min(1, R.grip * ctl * dt);
  if (r.h <= 0.05) r.vu += c.k * r.v * r.v * R.drift * dt;
  r.u += r.vu * dt;
  const lim = R.W - 0.45;
  if (Math.abs(r.u) > lim) { r.u = Math.sign(r.u) * lim; if (Math.abs(r.vu) > 2.5) r.ev = 'scrape'; r.vu *= -0.15; if (r.v > 11) r.v -= 6 * dt; r.scrape = true; } else r.scrape = false;
  const s0 = r.s; r.s = Math.min(run.L - 1, r.s + r.v * dt);
  // up in the air
  const was = r.h > 0;
  if (inp.jump) { if (!was) { r.vh = R.hop; r.h = 0.02; r.ev = 'hop'; } else if (!r.trick && r.h > 0.5) { r.trick = 1; r.ev = 'trick'; } }
  if (r.h > 0) { r.vh -= R.g * dt; r.h += r.vh * dt; if (r.h <= 0) { r.h = 0; r.vh = 0; r.ev = 'land'; if (r.trick) { r.boost = Math.max(r.boost, R.trickT); r.flips++; r.trick = 0; r.ev = 'tricked'; } } }
  // the things on the ice
  const cross = (q, m = 0) => s0 < q.s + m && r.s >= q.s - m;
  for (const [i, q] of run.kicks.entries()) if (r.h < 0.3 && cross(q) && Math.abs(r.u - q.u) < q.w) { r.vh = R.kick; r.h = Math.max(r.h, 0.05); r.ev = 'kick'; void i; }
  for (const q of run.boosts) if (r.h < 0.6 && cross(q, 1.2) && Math.abs(r.u - q.u) < 1.5) { if (r.boost < R.boostT - 0.2) r.ev = 'boost'; r.boost = R.boostT; }
  for (const [i, q] of run.heaps.entries()) if (!r.hits[i] && r.h < 0.7 && Math.hypot(r.s - q.s, r.u - q.u) < q.r + 0.3) { r.hits[i] = 1; r.v *= R.bump; r.boost = 0; r.wob = 0.7; r.ev = 'heap'; r.heap = i; }
  for (const [i, q] of run.coins.entries()) if (!r.got[i] && q.s > s0 - 1.2 && q.s < r.s + 1.2 && Math.abs(r.u - q.u) < 1.15) { r.got[i] = 1; r.coin = i; r.ev = r.ev || 'coin'; }
  return r;
}

// The gang's race, worked out once: each penguin slides the run with a wobbly line of its own, dodging most heaps.
// ease (0..5): how much the gang takes it easy (a bit more each time you lose). Returns a table per penguin.
const DT = 1 / 20;
const runs = new Map();
export function gangRun(ease = 0) {
  const e = Math.max(0, Math.min(5, ease | 0));
  if (runs.has(e)) return runs.get(e);
  const run = getRun(), out = GANG.map((G, i) => {
    const R = rng(G.seed * 101 + e), r = newRacer([1, 2, 3, 0][i]); r.u = [0.9, -2.7, 2.7, 0][i]; if (i === 3) r.s = 5.6;
    const S = [], U = [], H = [], k = G.k * (1 - 0.034 * e); let fin = null, ph = R() * 6, aim = r.u;
    for (let t = 0; t < RACE.limit; t += DT) {
      S.push(r.s); U.push(r.u); H.push(r.h);
      // look ahead: round the heaps, on to the arrows when they're handy
      let want = Math.sin(r.s * 0.05 + ph) * G.wob * 1.6;
      for (const q of run.heaps) if (q.s > r.s && q.s < r.s + 14 && Math.abs(q.u - r.u) < q.r + 1.1) want = q.u + (r.u >= q.u ? 1 : -1) * (q.r + 1.6);
      for (const q of run.boosts) if (i < 2 && q.s > r.s && q.s < r.s + 16 && Math.abs(q.u - r.u) < 3 && (q.s * 7 + i) % 3 > 0.9) want = q.u;
      aim += (want - aim) * Math.min(1, DT * 4);
      stepRacer(r, { steer: Math.max(-1, Math.min(1, (aim - r.u) * 0.8)), tuck: 0.5 }, DT, run, true, k);
      if (fin === null && r.s >= run.finish) fin = t + DT;
      if (fin !== null && r.v < 0.05) break;
    }
    return { name: G.name, S, U, H, fin };
  });
  runs.set(e, out);
  return out;
}
// where a penguin is t seconds after the off: { s, u, h }
export function gangAt(tab, t) {
  const q = Math.max(0, t) / DT, i = Math.min(tab.S.length - 1, Math.floor(q)), j = Math.min(tab.S.length - 1, i + 1), f = Math.min(1, q - i);
  const m = (a) => a[i] + (a[j] - a[i]) * f; return { s: m(tab.S), u: m(tab.U), h: m(tab.H) };
}
