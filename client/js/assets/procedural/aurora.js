// What Aurora Lake's east end looks like (v0.49): the cliff, the frozen falls, the shelves of ice up the rock, the brow and
// the ledge over Skyglass, and the room behind the falls. Where everything is comes from shared/world/aurora.js, and the
// solid parts are there (and in layout.js): this only dresses them. `fine`: 1 close up, 0 from far off.
import { C } from '../palette.js';
import { hexToRgb } from '../../engine/math3d.js';
import { Sheets, spike } from './whoosh.js';
import { bulge, hsh, ns, cliff, squarish, boulder } from './rocks.js';
import { cliffLine, CLIFF, TOP_Y, FLOOR_Y, FALLS, NOOK, SHELVES, BROW, NEST, CAVE, ROOF, TARN, OUTLET, tarnDist, cliffD, onTopland } from '../../../../shared/world/aurora.js';

const TAU = Math.PI * 2, mix = (a, b, t) => a + (b - a) * t, mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)], sm = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const DEEP = [0.30, 0.58, 0.84], MID = [0.52, 0.79, 0.95], PALE = [0.86, 0.95, 1.0];
// a bent, dented sheet of ice: f(u, v) is [x, y, z, colour, frost, along, up] at a point of it
function panel(S, nu, nv, f, o = {}) {
  const rows = []; for (let j = 0; j <= nv; j++) { const p = [], c = [], us = [], v = []; for (let i = 0; i <= nu; i++) { const q = f(i / nu, j / nv); p.push([q[0], q[1], q[2]]); c.push([...q[3], q[4]]); us.push(q[5]); v.push(q[6]); } rows.push({ p, c, us, v, wrap: o.wrap }); }
  if (o.cut) rows.forEach((r, j) => { r.cut = (i) => o.cut((i + 0.5) / nu, (j + 0.5) / nv); });
  S.add(rows, !!o.flip, !!o.flat); return S;
}
const along = (pts, t) => { const n = pts.length - 1, k = Math.min(n - 1, Math.floor(t * n)), f = t * n - k, p = (i) => pts[Math.max(0, Math.min(n, i))], a = p(k - 1), b = p(k), c = p(k + 1), d = p(k + 2); return b.map((_, m) => 0.5 * (2 * b[m] + (c[m] - a[m]) * f + (2 * a[m] - 5 * b[m] + 4 * c[m] - d[m]) * f * f + (3 * b[m] - a[m] - 3 * c[m] + d[m]) * f * f * f)); };

// ---------------------------------------------------------------- the falls
// how the water ran: down out of the stream, over the edge, and splaying out where it hit the lake
const RUN = [[116.2, -1.35], [117.0, -0.75], [117.65, 0.4], [117.95, 2.2], [118.1, 4.6], [118.15, 7.2], [118.25, 9.0], [118.7, 10.35], [119.8, 10.98], [121.6, 11.07], [123.4, 11.07], [125.4, 11.05], [128.2, 11.045]];
const COLS = Array.from({ length: 13 }, (_, i) => ({ z: FALLS.z0 - 0.2 + (i + 0.5 + (hsh(i, 3) - 0.5) * 0.7) * (9.4 / 13), w: 0.42 + hsh(i, 5) * 0.5, a: 0.35 + hsh(i, 7) * 0.65, from: hsh(i, 9) < 0.3 ? 0.35 + hsh(i, 11) * 0.3 : 0 }));
function ribs(z, y) { // how far out the ice stands here (0: down in a groove, 1: on top of a column)
  let b = 0; for (const [i, c] of COLS.entries()) { const w = c.w * (1 + 0.55 * sm(2.5, -1, y) + 0.12 * Math.sin(y * 1.1 + i * 2)), d = Math.abs(z - c.z - Math.sin(y * 0.42 + i * 1.7) * 0.16) / w; if (d < 1) b = Math.max(b, Math.sqrt(1 - d * d) * c.a * (c.from ? sm(c.from * 9 - 1.2, c.from * 9, 9 - y) : 1)); }
  return b + (ns(z * 1.9, y * 0.55) - 0.5) * 0.22;
}
export function falls(fine = 1) {
  const S = new Sheets(), z0 = FALLS.z0 - 0.5, W = FALLS.z1 + 0.15 - z0, nu = fine ? 46 : 20, nv = fine ? 44 : 20;
  panel(S, nu, nv, (u, v) => {
    const [x, y] = along(RUN, v), zz = z0 + W * u, z = 39.2 + (zz - 39.2) * (1 - 0.42 * sm(0.62, 0.86, v)), k = ribs(zz, y), lip = sm(9.6, 10.9, y), out = (k - 0.35) * (1.0 - 0.6 * lip), end = sm(0, 0.05, u) * sm(1, 0.95, u), up = Math.max(0, lip * 0.12 * k) * sm(1, 0.8, v);
    const n = ns(z * 0.7 + 3, y * 0.4), still = sm(0.68, 0.84, v), col = mix3(mix3(mix3(DEEP, MID, sm(-0.05, 0.4, k)), PALE, sm(0.3, 0.85, k + n * 0.25)), [0.74, 0.88, 0.97], still), foot = sm(1.4, -0.8, y);
    return [x - out * end * (1 - lip * 0.8) + (u < 0.5 ? (1 - sm(0, 0.09, u)) * 1.7 * (1 - lip) : 0), y + up - (v > 0.8 ? (1 - end) * 0.1 : 0), z, col, Math.min(0.36, 0.02 + (0.28 - 0.1 * still) * lip + 0.24 * foot * (0.5 + n * 0.5) + sm(0.45, 0.95, k + (n - 0.5) * 0.5) * 0.2), z, y * 0.55];
  });
  // round its south end, and the back of it, that you see from behind: thinner, with the daylight coming through
  panel(S, fine ? 6 : 3, fine ? 18 : 8, (u, v) => { const y = -1.2 + v * 11.6, a = u * Math.PI, z = FALLS.z1 + Math.sin(a) * (0.2 + ns(y, 4) * 0.16), x = mix(118.05, 119.45, u) + (1 - v) * (1 - v) * -0.4 * (1 - u), k = 0.45 + 0.55 * Math.sin(a); return [x, y, z, mix3(MID, PALE, k * 0.8), 0.08, u * 1.4, y * 0.55]; });
  panel(S, fine ? 26 : 10, fine ? 18 : 8, (u, v) => { const z = FALLS.z1 + 0.05 - u * (FALLS.z1 - FALLS.z0 + 0.4), y = -1.2 + v * 11.1, k = ribs(z + 20, y * 0.8 + 3); return [119.46 + (k - 0.3) * 0.24, y, z, mix3([0.42, 0.74, 0.95], [0.8, 0.97, 1], sm(0, 0.9, k)), 0.0, z, y * 0.5]; });
  // shut at the north end, inside and out
  for (const [z, s] of [[FALLS.z0 + 0.85, 1], [FALLS.z0 - 0.3, -1]]) panel(S, fine ? 8 : 4, fine ? 14 : 6, (u, v) => { const x = mix(119.2, 123.0, s > 0 ? u : 1 - u), y = -1.2 + v * 12.1, k = ns(x * 1.6 + 9, y * 0.5); return [x, y, z + (k - 0.5) * 0.4, mix3(DEEP, PALE, k), 0.04, x, y * 0.5]; });
  // the shelf between the ice and the rock (you walk in under it), and the underside of the lip
  const slabOf = (x0, x1, za, zb, y0, y1, frost) => { panel(S, 3, fine ? 12 : 4, (u, v) => [mix(x0, x1, u), y1, mix(za, zb, v), PALE, frost, mix(x0, x1, u), mix(za, zb, v)], { flip: true }); panel(S, 3, fine ? 12 : 4, (u, v) => { const n = ns(v * 14, u * 3) * 0.3; return [mix(x0, x1, u), y0 - n, mix(za, zb, v), mix3(DEEP, MID, n * 2), 0, mix(x0, x1, u), mix(za, zb, v)]; }); panel(S, 3, 1, (u, v) => [mix(x0, x1, u), mix(y0 - 0.12, y1, v), zb, MID, 0.05, mix(x0, x1, u), v * 0.5]); };
  slabOf(NOOK.x0 - 0.1, NOOK.x1 + 0.1, NOOK.z0, NOOK.z1, NOOK.y - 0.5, NOOK.y, 0.3); slabOf(119.0, 123.2, FALLS.z0, FALLS.z1 + 0.1, FALLS.lip, FALLS.lip + 0.3, 0.05);
  // icicles: a fringe under the lip, front and back, and a few under the shelf
  const drip = (x, y, z, l, r) => spike(S, [x, y, z], [0, -1, 0], r, l, fine ? 6 : 4, mix3(MID, PALE, hsh(Math.round(z * 9), 2)), 0.02);
  for (let i = 0; i < (fine ? 24 : 9); i++) { const z = FALLS.z0 + 0.3 + (i + hsh(i, 1) * 0.8) * (8.6 / (fine ? 24 : 9)), l = 0.5 + hsh(i, 6) ** 2 * 2.6; drip(118.0 - ribs(z, 9.5) * 0.3, 9.9, z, l, 0.09 + l * 0.045); }
  for (let i = 0; i < (fine ? 10 : 4); i++) { const l = 0.4 + hsh(i, 16) * 1.0; drip(119.8 + hsh(i, 12) * 2.2, FALLS.lip + 0.05, FALLS.z0 + 1.3 + i * (8.0 / (fine ? 10 : 4)), l, 0.09 + l * 0.05); } for (let i = 0; i < (fine ? 7 : 3); i++) drip(119.7 + hsh(i, 22) * 0.35, NOOK.y - 0.45, NOOK.z0 + 0.6 + i * 1.0, 0.35 + hsh(i, 23) * 0.6, 0.08);
  drip(119.9, FALLS.lip + 0.1, FALLS.z1 + 0.05, 1.6, 0.16); drip(121.6, FALLS.lip + 0.1, FALLS.z1 + 0.05, 1.1, 0.14); drip(122.3, FALLS.lip + 0.1, FALLS.z1 + 0.05, 1.9, 0.17);
  // the shelves up the rock
  for (const [i, s] of SHELVES.entries()) shelf(S, s, i, fine);
  return S;
}
// a shelf of ice growing out of the cliff: level and frosted on top, tapering back into the rock underneath
function shelf(S, s, seed, fine) {
  const n = fine ? 14 : 8, back = 0.9, prof = [[0, 1.0, 0], [0.16, 1.02, 0], [0.5, 0.93, 0.12], [1.05, 0.68, 0.42], [1.8, 0.36, 0.8], [2.5, 0.04, 1.1]], rows = prof.map(([d, k, b], j) => { const p = [], c = [], v = [], us = []; for (let i = 0; i <= n; i++) { const a = (i % n) / n * TAU, w = s.r * k * (j > 0 && j < 5 ? 1 + (hsh(i % n + j * 5, seed) - 0.5) * 0.14 : 1); p.push([s.x + Math.sin(a) * w + b * back, s.y - d, s.z + Math.cos(a) * w]); c.push([...mix3(PALE, DEEP, Math.min(1, d * 0.62)), j < 2 ? 0.3 : 0.05]); us.push(a * s.r); v.push(d); } return { p, c, us, v, wrap: true }; });
  S.add(rows, true, true);
  S.add([0, 0.55, 1].map((q) => { const p = [], c = [], v = [], us = []; for (let i = 0; i <= n; i++) { const a = (i % n) / n * TAU, w = s.r * q; p.push([s.x + Math.sin(a) * w, s.y + (1 - q) * 0.02, s.z + Math.cos(a) * w]); c.push([0.95, 0.98, 1, 0.34]); us.push(Math.sin(a) * w); v.push(Math.cos(a) * w); } return { p, c, us, v }; }), true, false);
  for (let i = 0; i < (fine ? 6 : 2); i++) { const a = -2.6 + i * 0.85, l = 0.35 + hsh(i, seed + 30) * 0.8; spike(S, [s.x + Math.sin(a) * s.r * 0.86, s.y - 0.4, s.z + Math.cos(a) * s.r * 0.86], [0, -1, 0], 0.07 + l * 0.05, l, 5, PALE, 0.02); }
}

// ---------------------------------------------------------------- the rock
const STONES = ['#6d7996', '#8693b2', '#a3afca', '#949ab2'].map((h) => hexToRgb(h)), CRACK = hexToRgb('#4a5676'), SNOW = hexToRgb(C.snow), WASH = hexToRgb('#a9cfe8');
// a strip of rock along a line of points on the map, from y0 up to y1(s), leaning out a little at the bottom. cut(x, y, z): leave a hole there
function wall(g, pts, y0, y1, seed, fine, { cut, out = 0.5, flare = 0.45, wash, tame } = {}) {
  const L = [0]; for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); const len = L[L.length - 1], cell = fine ? 0.66 : 1.25, nu = Math.round(len / cell), nv = Math.round((y1 - y0) / cell), P = [], K = [];
  const spot = (s) => { let i = 0; while (i < pts.length - 2 && s > L[i + 1]) i++; const t = (s - L[i]) / (L[i + 1] - L[i]), nrm = (k) => { const a = pts[Math.max(0, k)], b = pts[Math.min(pts.length - 1, k + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; }, n0 = nrm(i), n1 = nrm(t > 0.5 ? Math.min(pts.length - 2, i + 1) : Math.max(0, i - 1)), w = Math.abs(t - 0.5), n = [mix(n0[0], n1[0], w), mix(n0[1], n1[1], w)]; return [mix(pts[i][0], pts[i + 1][0], t), mix(pts[i][1], pts[i + 1][1], t), n[0], n[1]]; };
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const s = Math.min(len, Math.max(0, (i + (i && i < nu && j && j < nv ? (hsh(i + seed, j) - 0.5) * 0.4 : 0)) / nu * len)), v = (j + (j && j < nv ? (hsh(j, i + seed) - 0.5) * 0.4 : 0)) / nv, [x, z, nx, nz] = spot(s), y = mix(y0, y1, v), [b, edge, id] = bulge(s + seed * 13.7, y + seed), d = ((b - 0.42) * out * (j === nv ? 0.4 : 1) + flare * (1 - v) * (1 - v)) * (tame ? tame(x, y, z) : 1);
    P.push([x + nx * d, y, z + nz * d]); const lit = Math.min(1, 0.3 + edge * 0.8), q = STONES[id > 0.85 ? 3 : id > 0.55 ? 2 : id > 0.25 ? 1 : 0]; let c = q.map((h, k) => CRACK[k] + (h - CRACK[k]) * lit); if (wash) { const w = wash(x, y, z) * (0.4 + 0.6 * ns(s * 1.7, y * 0.3)); c = mix3(c, WASH, w); } K.push(c);
  }
  g.pid++;
  const T = (a, b, d) => { const c0 = g.c.length, n0 = g.n.length; g.tri(P[a], P[b], P[d], [1, 1, 1], 0); if (g.c.length === c0) return; const sn = sm(0.3, 0.7, g.n[n0 + 1]), t = [a, b, d]; for (let k = 0; k < 3; k++) for (let m = 0; m < 3; m++) g.c[c0 + k * 4 + m] = mix(((K[a][m] + K[b][m] + K[d][m]) / 3) * 0.7 + K[t[k]][m] * 0.3, SNOW[m], sn); }, w = nu + 1;
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * w + i, b = a + 1, d = a + w, e = d + 1; if (cut && cut((P[a][0] + P[e][0]) / 2, (P[a][1] + P[e][1]) / 2, (P[a][2] + P[e][2]) / 2)) continue; if ((i + j) % 2) { T(a, b, e); T(a, e, d); } else { T(a, b, d); T(b, e, d); } }
}
const DOOR = CLIFF.find((c) => c.y0 !== undefined);
export function rockFace(g, fine = 1) {
  // (behind the falls it's smooth: the water did that, and there's not much room in there)
  wall(g, [[136, 26.6], ...cliffLine, [138.6, 86.4]], -1.6, TOP_Y - 0.05, 3, fine, { tame: (x, y, z) => 0.12 + 0.88 * Math.max(sm(36, 32, z), sm(45, 48.5, z)), cut: (x, y, z) => y < DOOR.y0 && z > DOOR.a[1] && z < DOOR.b[1], wash: (x, y, z) => sm(4.5, 0, Math.min(Math.abs(z - FALLS.z0), Math.abs(z - FALLS.z1))) * 0.7 + sm(6, 11, y) * 0.2 });
  // boulders where it runs out into the hillside, and at its foot
  for (const [i, [x, y, z, s]] of [[130.6, 3.6, 24.6, 2.9], [127.6, 0.6, 26.2, 2.4], [125.2, -0.7, 27.4, 1.7], [133.0, 7.4, 24.6, 2.0], [134.2, 8.4, 85.6, 2.6], [131.0, 4.8, 84.0, 2.6], [128.0, 1.6, 82.0, 2.3], [136.6, 10.2, 87.0, 1.8], [122.9, -0.7, 30.6, 1.3], [121.4, -0.7, 72.6, 1.2], [122.6, -0.7, 78.2, 1.5]].entries()) boulder(g, x, y, z, s * 1.1, s * 0.85, s, i + 60);
  // the brow and the ledge over Skyglass, with the hill they grow out of
  const over = (B, y0, y1, seed) => { // (thicker towards the hill)
     const w = B.x1 - B.x0, d = B.z1 - B.z0; g.pushT((B.x0 + B.x1) / 2, 0, (B.z0 + B.z1) / 2); cliff(g, squarish(w, d, 6), y0, y1 - 0.1, seed, { reach: 0.4, flare: -0.25 }); g.pop(); g.box((B.x0 + B.x1) / 2, y1 - 0.24, (B.z0 + B.z1) / 2, w - 0.3, 0.24, d - 0.3, C.snow, { jitter: 0.01 }); g.box((B.x0 + B.x1) / 2, y0 + 0.02, (B.z0 + B.z1) / 2, w - 0.9, 0.3, d - 0.9, C.rockDark, { jitter: 0.02, bevel: 0 }); };
  over(BROW, BROW.y0 - 0.35, BROW.y1, 21); over({ ...NEST }, NEST.y - 1.3, NEST.y, 22);
  wall(g, [[148.6, 36.5], [146.6, 40], [145.6, 45], [145.9, 51], [145.4, 56.5], [145.8, 61], [146.6, 66], [148.6, 69.5]], 10.4, BROW.y0 + 0.1, 5, fine, { out: 0.8, flare: 0.9, cut: (x, y, z) => y > NEST.y - 0.6 && z > NEST.z0 - 0.4 });
}
// the snow on top of the cliff and over the room behind the falls: the ground there is only a lid
export function lid(g, fine = 1) {
  const line = cliffLine, n = line.length, N = line.map((p, i) => { const a = line[Math.max(0, i - 1)], b = line[Math.min(n - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; }), D = [[-0.42, -0.34], [-0.36, -0.08], [-0.1, 0.05], [0.6, 0.06], [2.2, 0.05], [4.2, 0.03], [6.4, -0.12]], split = fine ? 6 : 2, P = [], sn = hexToRgb(C.snow), sh = hexToRgb(C.snowShade);
  const Y = (x, z, dy, d) => { const t = tarnDist(x, z), ice = t < 1.0 || (x > OUTLET.x0 && z > OUTLET.z0 - 0.3 && z < OUTLET.z1 + 0.3 && x < OUTLET.x1); return TOP_Y + (ice ? -0.4 : dy) + (d < 0 ? (ns(x * 0.9, z * 0.9) - 0.5) * 0.14 : 0); };
  for (let i = 0; i < n - 1; i++) for (let k = 0; k < split + (i === n - 2 ? 1 : 0); k++) { const t = k / split, x = mix(line[i][0], line[i + 1][0], t), z = mix(line[i][1], line[i + 1][1], t), nx = mix(N[i][0], N[i + 1][0], t), nz = mix(N[i][1], N[i + 1][1], t); P.push(D.map(([d, dy]) => { const wob = d < 0.3 ? (ns(z * 0.8, x * 0.5) - 0.5) * 0.35 : 0, X = x + nx * (d + wob), Z = z + nz * (d + wob); return [X, Y(X, Z, dy, d), Z]; })); }
  g.pid++;
  for (let i = 0; i < P.length - 1; i++) for (let j = 0; j < D.length - 1; j++) { const a = P[i][j], b = P[i][j + 1], c = P[i + 1][j + 1], d = P[i + 1][j]; const c0 = j < 1 ? sh : sn; g.tri3(a, d, b, c0, c0, sn); g.tri3(b, d, c, sn, c0, sn); }
  // over the room: a plain sheet, a hand's breadth lower, wherever it isn't lake
  const s = fine ? 1.2 : 2.4, nx = Math.round((ROOF.x1 - 127 + 1) / s), nz = Math.round((ROOF.z1 - ROOF.z0) / s), Q = (i, j) => { const x = 126 + i * s, z = ROOF.z0 + j * s, d = cliffD(x, z); return [x, TOP_Y + (tarnDist(x, z) < 0.99 || d < 1.5 ? -0.4 : -0.03), z]; };
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const a = Q(i, j), b = Q(i + 1, j), c = Q(i + 1, j + 1), d = Q(i, j + 1); if (!onTopland(a[0], a[2])) continue; g.tri3(a, d, b, sn, sn, sn); g.tri3(b, d, c, sn, sn, sn); }
}

// ---------------------------------------------------------------- the room behind the falls
export function room() {
  const S = new Sheets(), K = CAVE, B = K.back, cx = (K.x0 + K.x1) / 2, cz = (K.z0 + K.z1) / 2, lo = [0.36, 0.62, 0.9], hi = [0.62, 0.92, 0.98];
  const dome = (x, z, hw, hd, top, kk, gaps, a, b) => {
    const r = (t) => 1 / (Math.abs(Math.sin(t) / hw) ** kk + Math.abs(Math.cos(t) / hd) ** kk) ** (1 / kk), nu = 52, nv = 14;
    panel(S, nu, nv, (u, v) => { const t = u * TAU, e = v * Math.PI / 2, up = Math.sin(e) ** 0.8, w = r(t) * (v < 0.5 ? 1 : Math.cos((v - 0.5) * Math.PI) ** 0.55), rough = (ns(u * 21 + 2, v * 6) - 0.5) * (v > 0.95 ? 0 : 0.4), q = Math.max(0, w + Math.min(0.12, rough)); const y = FLOOR_Y - 0.1 + (top - FLOOR_Y) * up, k = ns(u * 13, v * 5), day = v > 0.72 ? 1 : 0; return [x + Math.sin(t) * q, y, z + Math.cos(t) * q, mix3(mix3(a, b, v * 0.8 + k * 0.3), [0.85, 1, 1], day * 0.5), day ? 0.05 : Math.max(0, 0.16 - v * 0.3), u * TAU * (hw + hd) / 2, v * 7]; }, { flip: true, wrap: true, flat: true, cut: (u, v) => { const t = u * TAU, q = r(t), px = x + Math.sin(t) * q, pz = z + Math.cos(t) * q, y = FLOOR_Y + (top - FLOOR_Y) * Math.sin(v * Math.PI / 2) ** 0.8; return gaps.some((g) => px > g[0] && px < g[1] && pz > g[2] && pz < g[3] && y < g[4]); } });
  };
  dome(cx, cz, K.x1 - cx + 0.1, K.z1 - cz + 0.1, 5.5, 5, [[K.x0 - 1, K.x0 + 1, DOOR.a[1] - 0.1, DOOR.b[1] + 0.1, DOOR.y0 + 0.1], [K.x1 - 1, K.x1 + 1, K.door[0] - 0.1, K.door[1] + 0.1, 3.0]], lo, hi);
  dome((B.x0 + B.x1) / 2, (B.z0 + B.z1) / 2, (B.x1 - B.x0) / 2 + 0.1, (B.z1 - B.z0) / 2 + 0.1, B.y, 4, [[B.x0 - 1, B.x0 + 1, K.door[0] - 0.1, K.door[1] + 0.1, 3.0]], [0.5, 0.5, 0.9], [0.86, 0.76, 1]);
  // the two short passages: in from the falls, and through to the store room
  const pass = (x0, x1, z0, z1, h) => panel(S, 14, 4, (u, v) => { const a = (u - 0.5) * Math.PI * 1.02, zc = (z0 + z1) / 2, w = (z1 - z0) / 2 + 0.06, z = zc + Math.sign(a) * Math.abs(Math.sin(a)) ** 0.5 * w, y = FLOOR_Y - 0.1 + Math.min(h - FLOOR_Y + 0.1, Math.max(0, Math.cos(a)) ** 0.36 * (h - FLOOR_Y + 0.1)), x = mix(x0, x1, v), n = (ns(u * 9, x) - 0.5) * 0.14; return [x, Math.max(FLOOR_Y - 0.1, y + n), z, mix3(lo, hi, 0.5 + n * 2), 0.06, x, u * 6]; }, { flip: true, flat: true });
  pass(K.x0 - 2.3, K.x0 + 0.25, DOOR.a[1], DOOR.b[1], DOOR.y0); pass(K.x1 - 0.2, B.x0 + 0.25, K.door[0], K.door[1], 3.0);
  // the floor: packed frost, a little higher at the walls
  const floor = (x0, x1, z0, z1) => panel(S, 12, 12, (u, v) => { const x = mix(x0, x1, u), z = mix(z0, z1, v), e = Math.max(Math.abs(u - 0.5), Math.abs(v - 0.5)) * 2; return [x, FLOOR_Y + 0.015 + sm(0.9, 1, e) * 0.12 * 0, z, [0.8, 0.92, 1], 0.24 + ns(x, z) * 0.1, x, z]; }, { flip: true });
  floor(K.x0 - 0.2, K.x1 + 0.2, K.z0 - 0.2, K.z1 + 0.2); floor(B.x0 - 1.6, B.x1 + 0.2, B.z0 - 0.2, B.z1 + 0.2); floor(119.2, K.x0 + 0.2, 34.9, 45.8);
  // icicles and stumps round the edges
  for (let i = 0; i < 40; i++) { const a = hsh(i, 41) * TAU, q = 0.72 + hsh(i, 42) * 0.22, x = cx + Math.sin(a) * (K.x1 - cx) * q, z = cz + Math.cos(a) * (K.z1 - cz) * q; if (Math.abs(z - 39.5) < 2.4) continue; if (i % 3) { const l = 0.4 + hsh(i, 43) * 1.3; spike(S, [x, 4.1 + (1 - q) * 3, z], [0, -1, 0], 0.09 + l * 0.05, l, 6, hi, 0.02); } else { const l = 0.3 + hsh(i, 44) * 0.8; spike(S, [x, FLOOR_Y - 0.1, z], [0, 1, 0], 0.14 + l * 0.12, l, 6, hi, 0.12); } }
  return S;
}
// ---------------------------------------------------------------- Skyglass
// the outline of its ice (and k times as far out as that)
const TR = new Map();
export function tarnPt(a, k = 1) { const key = Math.round(a * 1e4) * 10 + k; let r = TR.get(key); if (r === undefined) { let lo = 1, hi = 40; for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (tarnDist(TARN.x + Math.cos(a) * m, TARN.z + Math.sin(a) * m) < k) lo = m; else hi = m; } r = (lo + hi) / 2; TR.set(key, r); } return [TARN.x + Math.cos(a) * r, TARN.z + Math.sin(a) * r]; }
export function skyglass(g, bed) {
  const seg = 72, Y = TOP_Y + 0.02, rings = [[0, [0.26, 0.5, 0.74]], [0.5, [0.28, 0.53, 0.76]], [0.8, [0.36, 0.62, 0.82]], [0.92, [0.62, 0.8, 0.92]], [0.985, [0.88, 0.94, 0.98]]], pt = (a, k, y) => { const [x, z] = tarnPt(a, Math.max(k, 0.8)), q = k < 0.8 ? k / 0.8 : 1; return [mix(TARN.x, x, q), y, mix(TARN.z, z, q)]; };
  for (let i = 0; i < seg; i++) {
    const a = (i / seg) * TAU, b = ((i + 1) / seg) * TAU;
    for (let r = 0; r < rings.length - 1; r++) { const [k0, c0] = rings[r], [k1, c1] = rings[r + 1], A1 = pt(a, k1, Y), B1 = pt(b, k1, Y); if (!k0) { g.vert(TARN.x, Y, TARN.z, 0, 1, 0, ...c0); g.vert(...B1, 0, 1, 0, ...c1); g.vert(...A1, 0, 1, 0, ...c1); continue; } const A0 = pt(a, k0, Y), B0 = pt(b, k0, Y); g.vert(...A0, 0, 1, 0, ...c0); g.vert(...B0, 0, 1, 0, ...c0); g.vert(...B1, 0, 1, 0, ...c1); g.vert(...A0, 0, 1, 0, ...c0); g.vert(...B1, 0, 1, 0, ...c1); g.vert(...A1, 0, 1, 0, ...c1); }
    bed.tri([TARN.x, TOP_Y - 0.09, TARN.z], pt(b, 0.975, TOP_Y - 0.09), pt(a, 0.975, TOP_Y - 0.09), [0.07, 0.24, 0.42]);
  }
}
// ---------------------------------------------------------------- what moves (AuroraView)
// a hanging chime: its root at the origin, its point below
export function chimeGeo(c) { const S = new Sheets(), n = 9, prof = [[-0.35, 1.5], [0, 1.15], [c.len * 0.35, 0.92], [c.len * 0.75, 0.62], [c.len * 0.94, 0.3], [c.len, 0.03]]; S.add(prof.map(([d, k], j) => { const p = [], q = [], v = [], us = []; for (let i = 0; i <= n; i++) { const a = (i % n) / n * TAU, w = c.r * k * (1 + (hsh(i % n + j * 3, c.i) - 0.5) * 0.12); p.push([Math.sin(a) * w, -d, Math.cos(a) * w]); q.push([0.78, 0.92, 1, j < 1 ? 0.2 : 0.02]); us.push(a * 0.6); v.push(d); } return { p, c: q, us, v, wrap: true }; }), true, true); return S; }
// the stone in the middle: a round of clear ice with a dip in the top, and a ring of little crystals
export function singerGeo() { const S = new Sheets(), n = 14, prof = [[-0.1, 0.72], [0.12, 0.66], [0.5, 0.6], [0.72, 0.64], [0.76, 0.56], [0.68, 0.3], [0.64, 0.01]]; S.add(prof.map(([y, r], j) => { const p = [], q = [], v = [], us = []; for (let i = 0; i <= n; i++) { const a = (i % n) / n * TAU; p.push([Math.sin(a) * r, y, Math.cos(a) * r]); q.push([0.72, 0.93, 1, j > 4 ? 0.04 : 0.12]); us.push(a * 0.6); v.push(y); } return { p, c: q, us, v, wrap: true }; }), false, true); for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; spike(S, [Math.sin(a) * 0.6, 0, Math.cos(a) * 0.6], [Math.sin(a) * 0.7, 1, Math.cos(a) * 0.7], 0.09, 0.4 + hsh(i, 3) * 0.3, 6, PALE, 0.02, 0.4, i); } return S; }
export function doorGeo() { const S = new Sheets(), H = CAVE.door[1] - CAVE.door[0] + 0.1; for (const s of [-1, 1]) panel(S, 6, 7, (u, v) => { const z = (u - 0.5) * H, y = -0.1 + v * 3.9, n = (hsh(Math.round(u * 6), Math.round(v * 7) + s) - 0.5) * 0.22; return [s * (0.16 + n * 0.5), y, z, mix3(MID, PALE, hsh(Math.round(u * 6) + 3, Math.round(v * 7))), 0.05, z, y]; }, { flip: s < 0, flat: true }); return S; }
// one of the four great icicles: flat end up (that's the bit you'll stand on), its point well down in the ice
export function icicleGeo(q, seed) { const S = new Sheets(), H = q.y - TOP_Y, n = 11, prof = [[H, 1], [H - 0.18, 1.03], [H * 0.6, 0.86], [H * 0.25, 0.6], [0, 0.42], [-0.7, 0.04]]; S.add(prof.map(([y, k], j) => { const p = [], c = [], v = [], us = []; for (let i = 0; i <= n; i++) { const a = (i % n) / n * TAU, w = q.r * k * (j > 1 ? 1 + (hsh(i % n + j * 3, seed + 50) - 0.5) * 0.14 : 1); p.push([Math.sin(a) * w, y, Math.cos(a) * w]); c.push([...mix3(MID, PALE, j < 2 ? 1 : hsh(i, j) * 0.8), j < 2 ? 0.3 : 0.04]); us.push(a * q.r); v.push(y); } return { p, c, us, v, wrap: true }; }), true, true); S.add([0, 0.6, 1].map((k) => { const p = [], c = [], v = [], us = []; for (let i = 0; i <= n; i++) { const a = (i % n) / n * TAU, w = q.r * k; p.push([Math.sin(a) * w, H + (1 - k) * 0.02, Math.cos(a) * w]); c.push([0.95, 0.98, 1, 0.34]); us.push(Math.sin(a) * w); v.push(Math.cos(a) * w); } return { p, c, us, v }; }), true, false); return S; }
// the one that got away: a long, slow, golden shape under the ice (flat: you only ever see it from above)
export function bigFish(GB) { const g = new GB(), n = 16, body = [], w = (t) => Math.sin(Math.min(1, t * 1.15) * Math.PI) ** 0.7 * 0.62 * (1 - t * 0.25); for (let i = 0; i <= n; i++) { const t = i / n; body.push([w(t), 2.2 - t * 4.2]); } const a = [0.95, 0.72, 0.3], b = [0.8, 0.5, 0.2]; for (let i = 0; i < n; i++) { const [w0, z0] = body[i], [w1, z1] = body[i + 1]; g.quad([-w0, 0, z0], [-w1, 0, z1], [w1, 0, z1], [w0, 0, z0], i % 3 === 2 ? b : a); } g.tri([0, 0, -1.7], [-0.75, 0, -2.9], [0, 0, -2.45], b); g.tri([0, 0, -1.7], [0, 0, -2.45], [0.75, 0, -2.9], b); for (const s of [-1, 1]) s > 0 ? g.tri([0.5, 0, 0.9], [0.55, 0, 0.1], [1.15, 0, -0.1], b) : g.tri([-0.5, 0, 0.9], [-1.15, 0, -0.1], [-0.55, 0, 0.1], b); return g; }
// a glass fish: something somebody blew by hand and hung on a tree, once. Clear, with a twist of colour in it
export function glassFish(GB) { const g = new GB(), m = (x, y) => (Math.sin(y * 7 + x * 4) > 0.35 ? '#ff9f5a' : Math.sin(y * 7 + x * 4) < -0.55 ? '#7ff0e0' : '#d8f6ff'); g.sphere(0, 0, 0.02, 0.24, (x, y, z) => m(z, y), { detail: 2, sx: 0.62, sy: 0.85, sz: 1.35, jitter: 0 }); for (const s of [-1, 1]) { g.sphere(s * 0.115, 0.05, 0.2, 0.05, '#ffffff', { detail: 1, jitter: 0 }); g.sphere(s * 0.142, 0.055, 0.215, 0.028, '#1d2433', { detail: 1, jitter: 0 }); g.sphere(s * 0.14, -0.07, 0.02, 0.09, '#ff9f5a', { detail: 1, sx: 0.4, sy: 0.6, sz: 1.2, jitter: 0 }); g.pushT(0, s * 0.1, -0.36, 0, s * 0.75); g.sphere(0, 0, 0, 0.13, '#ff9f5a', { detail: 1, sx: 0.28, sy: 0.6, sz: 1.35, jitter: 0 }); g.pop(); } g.sphere(0, 0.2, -0.02, 0.1, '#7ff0e0', { detail: 1, sx: 0.3, sy: 0.9, sz: 1.5, jitter: 0 }); g.torus(0, 0.285, 0, 0.045, 0.014, 10, 5, C.gold, { jitter: 0 }); return g; }
