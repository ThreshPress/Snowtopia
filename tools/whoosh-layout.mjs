// Works out where the Whoosh's slides go (shared/world/whoosh.js, PLACE) so that nothing runs into anything else:
// shuffles the six runs about, turns and mirrors them, scores how short everything is and how much room there is, and
// keeps what's better. node tools/whoosh-layout.mjs [seconds] [seed] [near]: prints a new PLACE
// (near: starting from the one there is, and not going far from it).
import { PLACE, getWhoosh, resetWhoosh, laneAt, inRoom, RUN_IDS, HOLES } from '../shared/world/whoosh.js';
import { rng } from '../shared/math.js';

const secs = +(process.argv[2] || 60), R = rng(+(process.argv[3] || 1)), near = process.argv[4] === 'near', GAP = 2.5, SHELL = 4.9;
export function score(N, why) {
  let bad = 0, len = 0; const S = 5, pts = [];
  for (const q of N.list) {
    len += q.L * (q.way === 'out' ? 1.2 : 1);
    if (!q.run && q.L > 260) bad += (q.L - 260) * 0.5; if (!q.run && q.way !== 'in' && q.L < 110) bad += (110 - q.L) * 3; if (q.way === 'in' && q.L < 110) bad += (110 - q.L) * 3;
    for (let i = 0; i < q.n; i += S) { const s = i * q.st; pts.push([q.P[i * 3], q.P[i * 3 + 1], q.P[i * 3 + 2], SHELL + laneAt(q, s), q, s]); }
    if (q.way !== 'out') for (let i = q.way === 'in' ? 34 : 0; i < q.n; i += 3) { const t = q.T[i * 3 + 1]; if (!q.run && t < -0.42) bad += (-0.42 - t) * 30; }
  }
  const near = (A, B) => { // (neighbours are allowed to be close where they join)
    const a = A[4], b = B[4]; if (a === b) return Math.abs(A[5] - B[5]) < 30 || (a.room && A[5] > a.room.s0 && A[5] < a.room.s1 && B[5] > a.room.s0 && B[5] < a.room.s1);
    for (const [p, q, P, Q] of [[a, b, A, B], [b, a, B, A]]) if (p.next && p.next.some(([t]) => t === q.id) && P[5] > p.L - 40 && Q[5] < 40) return true;
    const from = (q) => N.list.find((p) => p.next && p.next.length === 2 && p.next.some(([t]) => t === q.id)), into = (q) => q.next && q.next.length === 1 && q.next[0][0];
    const wide = Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]) > 9.9; // (side by side is fine, as they are where they part)
    if (from(a) && from(a) === from(b) && ((A[5] < 32 && B[5] < 32) || (wide && A[5] < 90 && B[5] < 90))) return true; if (into(a) && into(a) === into(b) && ((A[5] > a.L - 32 && B[5] > b.L - 32) || (wide && A[5] > a.L - 90 && B[5] > b.L - 90))) return true;
    return false;
  };
  const cell = 24, grid = new Map(); pts.forEach((p, i) => { const k = Math.floor(p[0] / cell) + ',' + Math.floor(p[1] / cell) + ',' + Math.floor(p[2] / cell); (grid.get(k) || grid.set(k, []).get(k)).push(i); });
  const hit = {};
  pts.forEach((A, i) => { const x = Math.floor(A[0] / cell), y = Math.floor(A[1] / cell), z = Math.floor(A[2] / cell); for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let c = -1; c < 2; c++) for (const j of grid.get((x + a) + ',' + (y + b) + ',' + (z + c)) || []) { if (j <= i) continue; const B = pts[j], d = Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]) - A[3] - B[3] - GAP; if (d < 0 && !near(A, B)) { bad += 6 - d * 3; if (why) { const k = A[4].id + ' x ' + B[4].id; hit[k] = Math.min(hit[k] ?? 0, d); } } } });
  // caverns: nobody else's slide through one, and no two of them touching
  const rooms = N.list.filter((q) => q.run);
  for (const q of rooms) for (const p of pts) { if (p[4] === q) { if ((p[5] < q.room.s0 - 9 || p[5] > q.room.s1 + 9) && inRoom(q.room, p[0], p[1], p[2]) < 1.2) bad += 8; continue; } const f = inRoom(q.room, p[0], p[1], p[2]), m = 1 + (p[3] + 4) / Math.min(...q.room.R); if (f < m) { bad += 10 + (m - f) * 60; if (why) hit['room ' + q.id + ' x ' + p[4].id] = f; } }
  for (let i = 0; i < 6; i++) for (let j = i + 1; j < 6; j++) { const a = rooms[i].room, b = rooms[j].room; for (let u = -1; u <= 1; u += 0.5) for (let w = -1; w <= 1; w += 0.5) for (const v of [-1, 0, 1]) { const c = Math.cos(a.yaw), s = Math.sin(a.yaw), X = u * a.R[0], Z = w * a.R[2]; if (inRoom(b, a.c[0] - X * c + Z * s, a.c[1] + v * a.R[1], a.c[2] + X * s + Z * c) < 1.15) bad += 40; } }
  for (const p of pts) { const o = Math.max(Math.abs(p[0]), Math.abs(p[2])) - 215; if (o > 0) bad += o * 0.6; }
  if (why === true) console.error(hit);
  return { hit, bad, len, cost: bad * 10 + len * 0.35 };
}
if (process.argv[1] && process.argv[1].endsWith('whoosh-layout.mjs')) {
  const cp = () => JSON.parse(JSON.stringify(PLACE)), put = (o) => { for (const k of ['runs', 'in', 'out']) Object.assign(PLACE[k], JSON.parse(JSON.stringify(o[k]))); }, run = () => { resetWhoosh(); return score(getWhoosh(true)); };
  let cur = cp(), c = run(), best = cur, bc = c, n = 0; const t0 = Date.now(), T = secs * 1000, names = HOLES.map((h) => h.id);
  while (Date.now() - t0 < T) {
    const k = (Date.now() - t0) / T, hot = (near ? 60 : 260) * (1 - k) ** 2 + 4, big = (near ? 0.35 : 1) * (1 - k * 0.8); put(cur); n++;
    for (let m = 0; m < 1 + (R() * 2 | 0); m++) { const w = R(); if (w < 0.62) { const q = PLACE.runs[RUN_IDS[R() * 6 | 0]], v = R(); if (v < 0.5) { q[0] += (R() - 0.5) * 90 * big; q[1] += (R() - 0.5) * 90 * big; } else if (v < 0.92) q[2] += (R() - 0.5) * 2.4 * big; else q[3] *= -1; } else { const o = R() < 0.5 ? PLACE.in : PLACE.out, h = names[R() * 6 | 0]; o[h] += (R() - 0.5) * 3 * big; } }
    const s = run(); if (s.cost < c.cost || R() < Math.exp((c.cost - s.cost) / hot)) { cur = cp(); c = s; if (s.cost < bc.cost) { best = cur; bc = s; } }
  }
  put(best); resetWhoosh(); score(getWhoosh(true), true); console.error(n, 'tries', bc);
  const r2 = (v) => Math.round(v * 100) / 100, wr = (a) => r2(Math.atan2(Math.sin(a), Math.cos(a)));
  console.log(JSON.stringify({ runs: Object.fromEntries(Object.entries(best.runs).map(([k2, [x, z, y, m]]) => [k2, [r2(x), r2(z), wr(y), m]])), in: Object.fromEntries(Object.entries(best.in).map(([a, b]) => [a, wr(b)])), out: Object.fromEntries(Object.entries(best.out).map(([a, b]) => [a, wr(b)])) }));
}
