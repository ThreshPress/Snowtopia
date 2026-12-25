// The Big Delivery (v0.40): Santa's sleigh, a sack full of presents and a different round every night. You fly along a
// line in the sky (like Starlight Night, skyride.js: `s` metres along, `u` to the right, `h` above it) out round
// everybody who lives a long way off, then once round the village roofs as fast as you like, and home before dawn.
// A present falls the way things fall: it keeps the sleigh's speed, so you let go before the chimney, not over it.
// Everything here is worked out from the night's number alone, so the Room and every game have the same round.
import { getTerrain } from './terrain.js';
import { getLayout } from './layout.js';
import { PhysicsWorld } from './physics.js';
import { rng } from '../math.js';
import { rideAt, ridePoint, rideFind } from './skyride.js';

export const DROP = {
  cruise: 15.5, boost: 22, slow: 10, accel: 7, ease: 6, steer: 9.5, lift: 6, grip: 6, up: 2.6,
  g: 18, keep: 0.94, side: 0.35,                         // how a present falls (how much of your speed it keeps)
  perfect: 1.9, good: 3.3, ok: 5.1,                     // how far from the chimney it comes down (m)
  gap: 0.36, lead: 3.4, top: 27, limit: 170,             // seconds between presents; the countdown; the Room's checks
  grab: 1.6, ring: 1.9, bump: 2.0, boostT: 1.3, slowT: 1.1,
  pts: { perfect: 100, good: 60, ok: 30, cookie: 10, ring: 25, imp: 40, early: 10 }, mult: 5, // (a run of good drops counts double, triple...)
};
const STEP = 1.5, TAU = Math.PI * 2;
// where Santa's sleigh is parked, and the two ways out of the village from there
export const SLEIGH_AT = [-9, -37.4];
const OUT = [[-0.866, 0.5], [0.72, 0.69]];

// ---- who lives where: a name, and where their present goes in
let HOMES = null;
export function homes() {
  if (HOMES) return HOMES;
  const L = getLayout(), T = getTerrain(), H = (HOMES = {}), of = (t) => L.props.filter((p) => p.type === t);
  const put = (id, name, p, lx, lz, top, far) => { const c = Math.cos(p.rot || 0), s = Math.sin(p.rot || 0), x = p.x + lx * c + lz * s, z = p.z - lx * s + lz * c; H[id] = { id, name, x, z, y: (p.y ?? T.heightAt(p.x, p.z)) + top, far: !!far }; };
  const cot = (id, name, p, far) => put(id, name, p, p.w * 0.22, -p.d * 0.18, p.wallH + p.roofH * 1.15 + 0.55, far);
  const C = of('cottage'); ['Holly Cottage', 'the Bakers', 'the Lanterns', 'the Whittlers', 'the Muffins', 'the Jinglesons', 'the Snowdrops', 'the Pepperpots'].forEach((n, i) => cot('c' + i, n, C[i])); cot('shop', "Tinker's Toy Shop", C.find((p) => p.id === 'shop')); cot('cabin', 'your own cabin', C.find((p) => p.id === 'cabin'));
  cot('forest', 'the old forest cabin', of('cabin')[0], 1);
  of('gingerHouse').forEach((p, i) => put('g' + i, ['the Crumbs', 'the Gumdrops', 'the Icings', 'the Sprinkles', 'the Marzipans'][i], p, 0, 0, p.wallH + p.roofH + 0.2, 1));
  const ic = of('hut'); ['the red fishing hut', 'the yellow fishing hut', 'the blue fishing hut'].forEach((n, i) => ic[i] && put('h' + i, n, ic[i], 0, 0, 2.6, 1));
  const one = (t, id, name, top) => { const p = of(t)[0]; if (p) put(id, name, p, 0, 0, top, 1); };
  one('treehouse', 'tree', "Owl's Nook", 10); one('igloo', 'igloo', "Captain Grumbleton's igloo", 1.9); one('stables', 'stables', 'the reindeer', 7.6); one('logCabin', 'bjorn', 'Big Bjorn', 5.4);
  const tent = of('tent').filter((p) => p.imp)[3]; if (tent) put('imps', 'the Frost Imps (even them!)', tent, 0, 0, 2.6, 1);
  return H;
}
// the far homes in the order you'd pass them, setting off to the west; then the village, coming in from the east
const FAR = ['forest', 'imps', 'tree', 'g0', 'g3', 'g4', 'g2', 'g1', 'igloo', 'h0', 'h2', 'h1', 'bjorn', 'stables'];
// (coming in from the stables, or from the forest; either way round)
const RING = [[['shop', 'c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'c0', 'cabin'], ['cabin', 'c0', 'c7', 'c6', 'c5', 'c4', 'c3', 'c2', 'c1', 'shop']], [['c5', 'c6', 'c7', 'cabin', 'c0', 'shop', 'c1', 'c2', 'c3', 'c4'], ['c4', 'c3', 'c2', 'c1', 'shop', 'c0', 'cabin', 'c7', 'c6', 'c5']]];

// ---- how high is everything? (a tree, a tower, a stack of presents: whatever could catch a runner)
let W = null; const Q = [];
function top(x, z, r) {
  W ||= new PhysicsWorld(getLayout(), getTerrain()); let t = Math.abs(x) < 150 && Math.abs(z) < 150 ? W.T.heightAt(x, z) : 0; // (past the edge it's only scenery)
  for (const c of W.query(x, z, r, Q)) { if (c.y0 > 150 || c.soft || c.y1 > 150) continue; if (Math.hypot(c.x - x, c.z - z) - c.br < r) t = Math.max(t, c.t === 'r' ? Math.max(c.y1a, c.y1b) : c.y1 > 39 && c.y1 < 41.5 ? (c.t === 'c' ? 19 : 10) : c.y1); } // (the castle's walls stop people climbing out right up to 40 m; what you see is walls, and towers with roofs on)
  return t;
}

const DONE = new Map();
export function getRound(night) {
  const key = ((night | 0) % 997 + 997) % 997; if (DONE.has(key)) return DONE.get(key);
  // (anybody it can't get to comfortably tonight is left out, one at a time: Santa will do them on his way home)
  let F = null; for (let again = 0; again < 4 && !(F && F.stops.length >= 12); again++) { let G = null; const skip = new Set(); for (let go = 0; go < 14; go++) { const bad = build(key + again * 1000, skip, (f) => (G = f)); if (!bad) break; skip.add(bad); } if (!F || G.stops.length > F.stops.length) F = G; } // (a thin round? then another way round tonight)
  if (DONE.size > 3) DONE.delete(DONE.keys().next().value); DONE.set(key, F); return F;
}
function build(night, skip, give) {
  const R = rng(7177 + night * 31), way = R() < 0.5 ? 0 : 1, H = homes(), T = getTerrain(), far = FAR.filter((id) => H[id]); for (const c of ['h', 'g', 'g', 'x']) { const from = far.filter((id) => (c === 'x' ? ['imps', 'forest', 'tree', 'stables'].includes(id) : id[0] === c)), drop = from[Math.floor(R() * from.length)]; if (drop) far.splice(far.indexOf(drop), 1); }
  if (way) far.reverse(); const order = [...far, ...RING[way][R() < 0.5 ? 0 : 1]].filter((id) => !skip.has(id)), off = Object.fromEntries([...FAR, ...RING[0][0]].map((id) => [id, (R() < 0.5 ? -1 : 1) * (H[id] && H[id].far ? 1.5 + R() * 1.5 : 0.9 + R() * 1.4)]));
  // the line on the map: out of the village, by everybody, and away over the rooftops into the sunrise
  const o = OUT[way], P = [[...SLEIGH_AT], [SLEIGH_AT[0] + o[0] * 10, SLEIGH_AT[1] + o[1] * 10], [SLEIGH_AT[0] + o[0] * 26, SLEIGH_AT[1] + o[1] * 26]]; if (way) P.push([24, 2], [40, -14]);
  const lead = P.length, want = order.map((id, i) => { const a = H[order[Math.max(0, i - 1)]], b = H[order[Math.min(order.length - 1, i + 1)]], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1; return [H[id].x + (-dz / l) * off[id], H[id].z + (dx / l) * off[id]]; }), pull = want.map((q) => [...q]);
  const even = (pts) => { const out = []; let need = 0, len = 0; for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]); while (need <= len + l) { const k = (need - len) / (l || 1); out.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]); need += STEP; } len += l; } return out; };
  let pts = null; const thread = () => {
    const Z = [...P.slice(0, lead), ...pull], a = want[want.length - 2], b = want[want.length - 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; Z.push([b[0] + ((b[0] - a[0]) / l) * 34, b[1] + ((b[1] - a[1]) / l) * 34], [b[0] + ((b[0] - a[0]) / l) * 80, b[1] + ((b[1] - a[1]) / l) * 80]);
    let raw = []; const at = (i) => Z[Math.max(0, Math.min(Z.length - 1, i))];
    for (let i = 0; i < Z.length - 1; i++) { const a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2), n = Math.max(4, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]))); for (let k = 0; k < n; k++) { const t = k / n, t2 = t * t, t3 = t2 * t; raw.push([0, 1].map((m) => 0.5 * (2 * b[m] + (c[m] - a[m]) * t + (2 * a[m] - 5 * b[m] + 4 * c[m] - d[m]) * t2 + (3 * b[m] - a[m] - 3 * c[m] + d[m]) * t3))); } }
    raw.push(at(Z.length - 1)); raw = even(raw); for (let pass = 0; pass < 70; pass++) for (let i = 1; i < raw.length - 1; i++) for (let m = 0; m < 2; m++) raw[i][m] += ((raw[i - 1][m] + raw[i + 1][m]) / 2 - raw[i][m]) * 0.9; pts = even(raw);
  };
  // (smoothing pulls it in off the corners, so the corners are pushed out until it goes by everybody again)
  for (let go = 0; go < 9; go++) { thread(); let from = 0; if (go < 8) want.forEach((q, i) => { let b = from, bd = 1e9; for (let j = from; j < pts.length; j++) { const d = Math.hypot(pts[j][0] - q[0], pts[j][1] - q[1]); if (d < bd) { bd = d; b = j; } else if (d > bd + 45 && bd < 16) break; } from = Math.max(0, b - 3); for (const m of [0, 1]) pull[i][m] += (q[m] - pts[b][m]) * 0.7; }); }
  const n = pts.length, A = () => new Float64Array(n), F = { n, L: (n - 1) * STEP, x: A(), y: A(), z: A(), w: A(), yaw: A(), tilt: A(), low: A(), k: A(), night, way, up: 12, start: 1 };
  for (let i = 0; i < n; i++) { F.x[i] = pts[i][0]; F.z[i] = pts[i][1]; }
  for (let i = 0; i < n; i++) { const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1); let v = Math.atan2(F.x[b] - F.x[a], F.z[b] - F.z[a]); if (i) { while (v - F.yaw[i - 1] > Math.PI) v -= TAU; while (v - F.yaw[i - 1] < -Math.PI) v += TAU; } F.yaw[i] = v; }
  for (let i = 0; i < n; i++) { const a = Math.max(0, i - 4), b = Math.min(n - 1, i + 4); F.k[i] = (F.yaw[b] - F.yaw[a]) / ((b - a) * STEP); F.w[i] = Math.min(5, 0.4 + Math.max(0, i * STEP - 14) * 0.22); }
  // where everybody is along it
  const stops = []; let from = 8, bad = null, worst = 0; const no = (id, how) => { if (how > worst) { worst = how; bad = id; } };
  for (const id of order) {
    const h = H[id]; let b = -1, bd = 1e9; for (let i = from; i < n; i++) { const d = Math.hypot(F.x[i] - h.x, F.z[i] - h.z); if (d < bd) { bd = d; b = i; } else if (d > bd + 45 && bd < 14) break; }
    const u = -(h.x - F.x[b]) * Math.cos(F.yaw[b]) + (h.z - F.z[b]) * Math.sin(F.yaw[b]), s = b * STEP, last = stops[stops.length - 1];
    if (s < 44) no(id, 50); else if (bd > 4) no(id, bd); else if (last && s - last.s < 12) no(id, 3 + (12 - s + last.s) * 0.05); else { let k = 0; for (let i = Math.max(4, b - 7); i < Math.min(n - 4, b + 7); i++) k = Math.max(k, Math.abs(F.k[i])); if (k > 1 / 12) no(id, 1 + k); } stops.push({ id, name: h.name, x: h.x, y: h.y, z: h.z, s, u }); from = Math.max(8, b - 4);
  }
  // how high: well over everything in the lane, high enough over a chimney to drop something down it, no steeper than a reindeer likes
  const clear = A(), y0 = T.heightAt(...SLEIGH_AT);
  const side = (i, u, r) => top(F.x[i] - Math.cos(F.yaw[i]) * u, F.z[i] + Math.sin(F.yaw[i]) * u, r);
  for (let i = 0; i < n; i++) {
    const S = i * STEP, g = T.heightAt(F.x[i], F.z[i]); let t = g; if (S < 16) t = Math.max(S < 9 ? g : side(i, 0, 1.1), g);
    else { for (const u of [-2.4, -1.2, 0, 1.2, 2.4]) t = Math.max(t, side(i, u, 2)); let w = 2.6; for (const u of [3.4, 4.2, 5]) { if (u > F.w[i]) break; const q = Math.max(side(i, u, 2), side(i, -u, 2)); if (q > Math.max(t, g + 8) + 1.5) break; t = Math.max(t, q); w = u; } F.w[i] = Math.min(F.w[i], w); } // (a tower to one side makes the lane narrower, not higher)
    clear[i] = t; F.y[i] = S < 7 ? y0 + 0.35 : Math.max(t + (S < 30 ? 1.6 : 3.8), g + Math.min(11, S * 0.4));
  }
  { const m = Float64Array.from(F.w); for (let i = 0; i < n; i++) for (let j = Math.max(0, i - 3); j <= Math.min(n - 1, i + 3); j++) m[i] = Math.min(m[i], F.w[j]); for (let i = 0; i < n; i++) { let q = 0, c = 0; for (let j = Math.max(0, i - 3); j <= Math.min(n - 1, i + 3); j++) { q += m[j]; c++; } F.w[i] = q / c; } }
  for (const q of stops) for (let i = Math.max(5, Math.round(q.s / STEP) - 9); i <= Math.min(n - 1, Math.round(q.s / STEP) + 2); i++) F.y[i] = Math.max(F.y[i], q.y + 6);
  const G = 0.5 * STEP, env = () => { for (let i = 1; i < n; i++) F.y[i] = Math.max(F.y[i], F.y[i - 1] - G); for (let i = n - 2; i >= 5; i--) F.y[i] = Math.max(F.y[i], F.y[i + 1] - G); };
  env(); const floor = Float64Array.from(F.y); for (let pass = 0; pass < 60; pass++) { for (let i = 1; i < n - 1; i++) F.y[i] += ((F.y[i - 1] + F.y[i + 1]) / 2 - F.y[i]) * 0.9; for (let i = 6; i < n; i++) F.y[i] = Math.max(F.y[i], floor[i] - (i * STEP < 30 ? 0.6 : 1.1)); for (let i = 0; i < 5; i++) F.y[i] = y0 + 0.35; }
  const end = n - 1 - Math.round(52 / STEP); for (let i = end; i < n; i++) F.y[i] += ((i - end) / (n - end)) ** 2 * 26; // (up, up and away)
  for (let i = 0; i < n; i++) { const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1); F.tilt[i] = Math.atan2(F.y[b] - F.y[a], (b - a) * STEP); F.low[i] = i * STEP < 30 ? 0 : Math.max(-DROP.up, Math.min(0, clear[i] + 1.5 - F.y[i])); }
  F.stops = stops; F.end = F.L - 46; Object.assign(F, goodies(F, R)); F.best = bestScore(F); F.par = F.L / 15.2; F.clear = clear; give(F); return bad;
}
export { rideAt, ridePoint, rideFind };

// ---- what's up there: gingerbread to catch, star rings, imps with somebody's present tied to a balloon, gusts and
// frosty clouds. Only between houses: near a chimney you've enough to think about.
function goodies(F, R) {
  const cookies = [], rings = [], imps = [], gusts = [], clouds = [], put = (s, u, h) => { const q = rideAt(F, s); cookies.push({ s, u: Math.max(-q.w + 0.6, Math.min(q.w - 0.6, u)), h: Math.max(q.low + 0.4, Math.min(DROP.up, h)) }); };
  const S = [28, ...F.stops.map((q) => q.s), F.L - 40]; let n = Math.floor(R() * 5), side = R() < 0.5 ? 1 : -1;
  for (let i = 0; i < S.length - 1; i++) {
    let a = S[i] + (i ? 7 : 14); const b = S[i + 1] - (i < S.length - 2 ? 19 : 6);
    while (b - a > 9) {
      side = -side; const kind = b - a < 22 ? 0 : [1, 2, 3, 4, 5][n++ % 5], w = 3.6;
      if (kind === 0) { for (let k = 0; k < 4; k++) put(a + k * 2.4, side * w * 0.5, 0.3); a += 13; }
      else if (kind === 1) { rings.push({ s: a + 2, u: side * w * 0.5, h: 0.3 }); for (let k = 0; k < 6; k++) put(a + 6 + k * 2.4, side * w * 0.5 * (1 - k * 0.35), 0.3 + Math.sin(k) * 0.4); a += 26; }
      else if (kind === 2) { gusts.push({ s0: a, s1: a + 20, d: side }); for (let k = 0; k < 6; k++) put(a + 3 + k * 2.8, -side * w * 0.45, 0.2); a += 28; }       // (the wind pushes one way, the gingerbread's the other)
      else if (kind === 3) { imps.push({ s: a + 9, u: side * w * 0.6, h: 0.7 }); put(a + 2, side * w * 0.3, 0.5); put(a + 5, side * w * 0.45, 0.6); a += 22; }
      else if (kind === 4) { clouds.push({ s: a + 8, u: side * w * 0.45, h: 0.2, r: 1.9 }, { s: a + 17, u: -side * w * 0.5, h: 0.6, r: 1.7 }); for (let k = 0; k < 7; k++) put(a + 3 + k * 2.6, -side * Math.cos(k * 0.52) * w * 0.55, 0.3); a += 28; }
      else { for (let k = 0; k < 8; k++) put(a + k * 2.1, Math.sin(k * 0.75) * w * 0.7, Math.cos(k * 0.75) * 1.2); a += 25; }
    }
  }
  return { cookies, rings, imps, gusts, clouds };
}

// ---- a present on its way down. It follows the bend you're flying round, so there's only one thing to learn: line
// up with the chimney, and let go a little before it.
export const letGo = (F, s, u, h, v, vu) => ({ F, s, u, k: v * DROP.keep, du: vu * DROP.side, y: ridePoint(F, s, u, h)[1] - 0.2 });
export const fallTo = (d, y) => { const H = Math.max(0.2, d.y - y); return (-0.8 + Math.sqrt(0.64 + 2 * DROP.g * H)) / DROP.g; }; // (seconds till it's down at y)
export function fallAt(d, t) { const p = ridePoint(d.F, Math.min(d.F.L, d.s + d.k * t), d.u + d.du * t, 0); p[1] = d.y - 0.8 * t - DROP.g * t * t / 2; return p; }
// how near this chimney would it come down? (metres)
export function missBy(F, i, s, u, h, v, vu) { const c = F.stops[i], d = letGo(F, s, u, h, v, vu), p = fallAt(d, fallTo(d, c.y)); return Math.hypot(p[0] - c.x, p[2] - c.z); }
export const gradeOf = (m) => (m <= DROP.perfect ? 'perfect' : m <= DROP.good ? 'good' : m <= DROP.ok ? 'ok' : null);
// whose turn is it: the next one you could still hit
export function nextStop(F, s, got, ahead = 60) { for (let i = 0; i < F.stops.length; i++) { const q = F.stops[i]; if (got.has(i) || q.s < s + 3.5) continue; return q.s - s < ahead ? i : -1; } return -1; }

// ---- the score, the same sums on both sides
export const newScore = () => ({ n: 0, run: 0, best: 0, perfect: 0, given: 0, missed: 0, cookies: 0, rings: 0, imps: 0 });
export const multOf = (run) => Math.min(DROP.mult, 1 + Math.floor(run / 3));
export function scoreDrop(S, g) { if (!g) { S.run = 0; return 0; } S.given++; if (g === 'perfect') S.perfect++; if (g !== 'ok') S.run++; S.best = Math.max(S.best, S.run); const p = DROP.pts[g] * multOf(S.run); S.n += p; return p; }
export function scoreMiss(S) { S.missed++; S.run = 0; }
export function scoreGrab(S, k) { S[k + 's']++; const p = DROP.pts[k]; S.n += p; return p; }
function bestScore(F) { const S = newScore(); for (let i = 0; i < F.stops.length; i++) scoreDrop(S, 'perfect'); return S.n + F.cookies.length * DROP.pts.cookie + F.rings.length * DROP.pts.ring + F.imps.length * DROP.pts.imp; }
// one, two or three stars (three takes a good eye, not a perfect one)
export const starsOf = (F, n) => (n >= F.best * 0.66 ? 3 : n >= F.best * 0.36 ? 2 : n >= F.best * 0.12 ? 1 : 0);

// ---- flying it
export const newSleigh = (F) => ({ s: F.start, u: 0, h: 0, v: 0, vu: 0, vh: 0, boostT: 0, slowT: 0, gust: 0, got: new Uint8Array(F.cookies.length), rung: new Uint8Array(F.rings.length), popped: new Uint8Array(F.imps.length), cold: new Uint8Array(F.clouds.length), ev: null, i: -1, cookie: -1 });
export function stepSleigh(r, inp, dt, F, on) {
  r.ev = null; r.cookie = -1; if (!on) return r; const q = rideAt(F, r.s); r.boostT = Math.max(0, r.boostT - dt); r.slowT = Math.max(0, r.slowT - dt);
  const want = r.boostT > 0 ? DROP.boost : r.slowT > 0 ? DROP.slow : r.s < 26 ? 8 + r.s * 0.29 : DROP.cruise + Math.max(-1.5, Math.min(2.5, -Math.sin(q.tilt) * 5));
  r.v += Math.max(-DROP.ease * (r.slowT > 0 ? 3 : 1) * dt, Math.min((r.boostT > 0 ? DROP.accel * 2.4 : DROP.accel) * dt, want - r.v));
  r.gust = 0; for (const g of F.gusts) if (r.s > g.s0 && r.s < g.s1) r.gust = g.d * Math.sin(((r.s - g.s0) / (g.s1 - g.s0)) * Math.PI);
  r.vu += (inp.x * DROP.steer * Math.min(1, r.s / 26) + r.gust * 5.2 - r.vu) * Math.min(1, dt * DROP.grip); r.u += r.vu * dt;
  if (Math.abs(r.u) > q.w) { r.u = Math.sign(r.u) * (q.w + (Math.abs(r.u) - q.w) * Math.exp(-dt * 9)); if (r.vu * r.u > 0) r.vu *= Math.exp(-dt * 9); }
  r.vh += (inp.y * DROP.lift - r.vh) * Math.min(1, dt * DROP.grip); r.h += r.vh * dt; const hi = r.s < 30 ? 0 : DROP.up;
  if (r.h > hi) { r.h = hi + (r.h - hi) * Math.exp(-dt * 9); if (r.vh > 0) r.vh *= Math.exp(-dt * 9); } if (r.h < q.low) { r.h = q.low + (r.h - q.low) * Math.exp(-dt * 14); if (r.vh < 0) r.vh *= Math.exp(-dt * 14); }
  const s0 = r.s; r.s = Math.min(F.L, r.s + r.v * dt); const off = (c) => Math.hypot(c.u - r.u, c.h - r.h);
  for (let i = 0; i < F.cookies.length; i++) { const c = F.cookies[i]; if (!r.got[i] && c.s > s0 - 0.9 && c.s <= r.s + 0.9 && off(c) < DROP.grab) { r.got[i] = 1; r.cookie = i; } }
  const by = (L, done, reach, ev) => { for (let i = 0; i < L.length; i++) { const c = L[i]; if (done[i] || c.s <= s0 || c.s > r.s) continue; done[i] = off(c) < reach(c) ? 1 : 2; if (done[i] === 1) { r.ev = ev; r.i = i; return true; } } return false; };
  if (by(F.rings, r.rung, () => DROP.ring, 'ring')) { r.boostT = DROP.boostT; r.slowT = 0; } else if (by(F.imps, r.popped, () => DROP.bump, 'imp')) { /* whoever it was meant for gets it after all */ } else if (by(F.clouds, r.cold, (c) => c.r, 'cold')) { r.slowT = DROP.slowT; r.boostT = 0; }
  return r;
}
