// Rock you could climb (v0.33): cliffs, outcrops and boulders sculpted as one sheet of bulging stones, dark in the
// cracks, pale where they stick out, snow lying on every ledge. The cave walls (hollow.js) use the same stones.
import { hexToRgb } from '../../engine/math3d.js';
import { GQ } from '../../engine/geometry.js';
import { C } from '../palette.js';

const TAU = Math.PI * 2;
export const hsh = (a, b = 0) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
export const ns = (x, y) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, h = y - j, a = f * f * (3 - 2 * f), b = h * h * (3 - 2 * h); return (hsh(i, j) * (1 - a) + hsh(i + 1, j) * a) * (1 - b) + (hsh(i, j + 1) * (1 - a) + hsh(i + 1, j + 1) * a) * b; };
// rounded boulders (nearest of jittered centres), each standing out by its own amount: [how far out, how near a crack, which]
export function bulge(u, v) {
  let d1 = 9, d2 = 9, id = 0; const U = u / 2.3, V = v / 1.75, i0 = Math.floor(U), j0 = Math.floor(V);
  for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++) { const d = Math.hypot(U - i - 0.15 - hsh(i, j + 40) * 0.7, V - j - 0.15 - hsh(i + 60, j) * 0.7); if (d < d1) { d2 = d1; d1 = d; id = hsh(i + 7, j + 3); } else if (d < d2) d2 = d; }
  const edge = Math.min(1, (d2 - d1) * 2.6); return [Math.sqrt(edge) * (0.45 + id * 0.75) + ns(u * 0.9, v * 0.9) * 0.3, edge, id];
}
const STONES = [C.rockDark, C.rock, C.rockLight, '#7d8296'].map((h) => hexToRgb(h)), CRACK = hexToRgb('#39435c'), SNOW = hexToRgb(C.snow);

// A ring (or dome) of rock: at(a, v, d) is the point at angle a, row v (0 to 1), d metres out. size: metres round, metres up.
// paint(point, stone, lit): the colour of the rock there, if it isn't ordinary grey (Mount Humbug's stripes)
function sheet(g, at, size, seed, reach, skip, snowAt = 0.6, crown = 2, paint = null) {
  const cell = GQ.bevel ? 0.62 : 0.95, nu = Math.max(8, Math.round(size[0] / cell)), nv = Math.max(3, Math.round(size[1] / cell)), P = [], K = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i < nu; i++) {
    const ed = j === 0 || j === nv, a = ((i + (ed ? 0 : (hsh(i + seed, j) - 0.5) * 0.4)) / nu) * TAU, v = (j + (ed ? 0 : (hsh(j, i + seed) - 0.5) * 0.4)) / nv;
    const w = Math.min(1, i / 3), u = (a / TAU) * size[0], [b0, e0, id] = bulge(u + seed * 13.7, v * size[1] + seed), b1 = bulge(u + size[0] + seed * 13.7, v * size[1] + seed), b = b1[0] + (b0 - b1[0]) * w, edge = b1[1] + (e0 - b1[1]) * w; // (blended where the ends meet)
    P.push(at(a, v, (b - 0.35) * reach)); const lit = Math.min(1, 0.3 + edge * 0.8), q = STONES[id > 0.85 ? 3 : id > 0.55 ? 2 : id > 0.25 ? 1 : 0]; K.push(paint ? paint(P[P.length - 1], id, lit) : q.map((x, k) => CRACK[k] + (x - CRACK[k]) * lit));
  }
  g.pid++;
  let row = 0; const T = (a, b, d) => { const c0 = g.c.length, n0 = g.n.length; g.tri(P[a], P[b], P[d], [1, 1, 1], 0); if (g.c.length === c0) return; const sn = g.n[n0 + 1] > snowAt || row > crown, t = [a, b, d];
    for (let k = 0; k < 3; k++) for (let m = 0; m < 3; m++) g.c[c0 + k * 4 + m] = sn ? SNOW[m] : ((K[a][m] + K[b][m] + K[d][m]) / 3) * 0.7 + K[t[k]][m] * 0.3; };
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    row = (j + 0.5) / nv; const i1 = (i + 1) % nu, a = j * nu + i, b = j * nu + i1, d = a + nu, e = b + nu; if (skip && skip([0, 1, 2].map((k) => (P[a][k] + P[b][k] + P[d][k] + P[e][k]) / 4))) continue;
    if ((i + j) % 2) { T(a, b, e); T(a, e, d); } else { T(a, b, d); T(b, e, d); }
  }
}
// The sides of an outcrop: r(a) is its outline, y0 to y1 its height; it spreads towards the bottom.
export function cliff(g, r, y0, y1, seed = 0, { reach = 0.55, flare = 0.35, x = 0, z = 0, paint = null } = {}) {
  const R = typeof r === 'function' ? r : () => r, len = TAU * (R(0) + R(0.8)) / 2;
  sheet(g, (a, v, d) => { const q = R(a) + d * (1 - v * v * 0.5) + flare * (1 - v) * (1 - v); return [x + Math.sin(a) * q, y0 + (y1 - y0) * v, z + Math.cos(a) * q]; }, [len, y1 - y0], seed, reach, undefined, 0.6, 2, paint);
}
// the outline of a box w by d with its corners rounded off
export const squarish = (w, d, k = 7) => (a) => 1 / (Math.abs(Math.sin(a) / (w / 2)) ** k + Math.abs(Math.cos(a) / (d / 2)) ** k) ** (1 / k);
// A hollow dome of rock with a doorway (half-width hw, height h) towards +z.
export function dome(g, R, sy, hw, h, seed = 0) {
  sheet(g, (a, v, d) => { const e = v * Math.PI * 0.499, q = R + d; return [Math.sin(a) * Math.cos(e) * q, v === 0 ? -2.2 : Math.sin(e) * q * sy, Math.cos(a) * Math.cos(e) * q]; }, [TAU * R * 0.8, R * 1.5], seed, 0.6, (c) => c[2] > 0 && Math.abs(c[0]) < hw && c[1] < h, 0.6, 0.72);
}
// a boulder with snow on top: sizes across, up and along
export function boulder(g, x, y, z, sx, sy, sz, seed = 0) {
  const big = Math.max(sx, sz) > 2.4 && GQ.bevel, base = [C.rockDark, C.rock, C.rockLight][Math.floor(hsh(seed, 3) * 3)], m = (c) => (c[1] > 0.5 + 0.16 * Math.sin(c[0] * 7 + seed) * Math.cos(c[2] * 6) ? C.snow : c[1] < -0.15 ? C.rockDark : base);
  g.sphere(x, y, z, 1, (a, b, c) => m([a, b, c]), { detail: big ? 2 : GQ.bevel || Math.max(sx, sz) > 1.2 ? 1 : 0, sx, sy, sz, noise: 0.13, jitter: 0.1 });
}
