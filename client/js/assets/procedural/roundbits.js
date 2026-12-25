// What's up in the sky on the Big Delivery (v0.40): gingerbread to catch, frosty clouds, the light over a chimney
// that's waiting for its present, and the reins.
import { GB, EMIT } from '../../engine/geometry.js';
import { C } from '../palette.js';
import { SURF, tube, blob } from './sculpt.js';

const TAU = Math.PI * 2;
// a gingerbread star, iced, about as wide as a dinner plate (facing along z)
export function buildCookie() {
  const g = new GB(), n = 10, P = (r, i) => { const a = (i / n) * TAU; const q = i % 2 ? r * 0.6 : r; return [Math.sin(a) * q, Math.cos(a) * q]; };
  for (const [r, z, col, e] of [[0.46, 0.07, '#b9692c', EMIT.SOFT], [0.36, 0.085, '#fff4e0', EMIT.GLOW], [0.3, 0.1, '#c97a38', EMIT.SOFT]]) for (const s of [1, -1]) for (let i = 0; i < n; i++) { const a = P(r, i), b = P(r, i + 1); const t = [[0, 0, z * s * 1.15], [a[0], a[1], z * s], [b[0], b[1], z * s]]; if (s > 0) t.reverse(); g.tri(...t, col, e); }
  for (let i = 0; i < n; i++) { const a = P(0.46, i), b = P(0.46, i + 1); g.quad([a[0], a[1], -0.07], [b[0], b[1], -0.07], [b[0], b[1], 0.07], [a[0], a[1], 0.07], '#8f4d1e', EMIT.SOFT); }
  for (const s of [1, -1]) for (const [x, y, c] of [[0, 0.02, '#ff4d6d'], [-0.13, -0.1, '#3ddc84'], [0.13, -0.1, '#4dabff']]) g.sphere(x, y, s * 0.12, 0.05, c, { detail: 1, jitter: 0, e: EMIT.GLOW });
  return g;
}
// a grumpy little cloud full of frost
export function buildCloud() {
  const g = new GB(); for (const [x, y, z, r, c] of [[0, 0, 0, 0.62, '#8fb2e8'], [-0.55, -0.1, 0.05, 0.42, '#7ea2dd'], [0.56, -0.08, -0.04, 0.46, '#86aae3'], [-0.2, 0.3, -0.1, 0.44, '#b9d2f6'], [0.28, 0.32, 0.08, 0.4, '#a9c6f2']]) g.sphere(x, y, z, r, c, { detail: 2, jitter: 0.02, sy: 0.86 });
  for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU; g.cone(Math.sin(a) * 0.55, -0.42 - (i % 3) * 0.05, Math.cos(a) * 0.3, 0.07, -0.34, 5, '#e6f7ff', { jitter: 0, e: EMIT.SOFT }); }
  return g;
}
// the light standing over a chimney (white: each one's tinted), and the ring turning round its foot
export function buildBeam() { const g = new GB(); g.cyl(0, 0, 0, 0.95, 0.5, 15, 14, '#ffffff', { e: EMIT.GLOW, caps: false, jitter: 0, bevel: 0 }); return g; }
export function buildHalo() { const g = new GB(); g.torus(0, 0, 0, 1.25, 0.075, 36, 6, '#ffffff', { jitter: 0, e: EMIT.GLOW }); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; g.sphere(Math.sin(a) * 1.25, 0, Math.cos(a) * 1.25, 0.15, '#ffffff', { detail: 1, jitter: 0, e: EMIT.GLOW }); } return g; }
// the reins, from Santa's seat along both sides of the team; and a lantern on a pole at the front corner
export function buildReins(rows, gap, side) {
  const g = new GB(), l = 3 + (rows - 1) * gap; for (const s of [-1, 1]) { tube(g, [[s * 0.2, 1.12, 0.95], [s * 0.34, 0.8, 2.1], [s * side, 0.78, 3.2], [s * side, 0.8, l + 0.5]], 0.022, { seg: 5, col: '#7a4a2c', e: SURF.BASE }); }
  // the driver's bench: up high, so you can see over the team (and so everybody can see you)
  g.box(0, 0.42, 0.2, 1.36, 0.62, 0.56, '#8a5530', { jitter: 0, e: SURF.BASE }); g.box(0, 1.02, 0.2, 1.42, 0.14, 0.64, C.red, { jitter: 0, e: SURF.FABRIC, round: 0.3 }); for (const s of [-1, 1]) tube(g, [[s * 0.7, 0.5, -0.06], [s * 0.72, 1.1, -0.08], [s * 0.72, 1.36, -0.04], [s * 0.72, 1.4, 0.2]], 0.034, { seg: 7, col: '#f3bd3a', e: SURF.GLOSS });
  tube(g, [[0.66, 0.95, 1.36], [0.72, 1.5, 1.5], [0.6, 1.72, 1.7]], 0.026, { seg: 6, col: '#e9b03a', e: SURF.GLOSS }); blob(g, { c: [0.58, 1.55, 1.74], r: [0.11, 0.14, 0.11], seg: 12, rings: 10, col: '#fff1b8', e: EMIT.GLOW }); g.cone(0.58, 1.68, 1.74, 0.14, 0.12, 8, C.red, { jitter: 0 });
  return g;
}
