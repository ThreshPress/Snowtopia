// What's up in the sky on Starlight Night (v0.32): starlight to catch, rings of stars, Frost Imps hanging off balloons,
// the springboards on the way out, the ice floe where somebody's sitting by himself, and, far off across the fjord,
// a palace.
import { GB, EMIT } from '../../engine/geometry.js';
import { C } from '../palette.js';

const TAU = Math.PI * 2;
// a mote of starlight: a soft four-pointed star, bright whichever way it's facing
export function buildStar() {
  const g = new GB();
  for (const ry of [0, Math.PI / 2]) for (let k = 0; k < 4; k++) { g.pushT(0, 0, 0, ry, 0, (k * Math.PI) / 2); const l = k % 2 ? 0.34 : 0.44; g.tri([-0.075, 0.04, 0], [0.075, 0.04, 0], [0, l, 0], [1, 0.95, 0.72], EMIT.GLOW); g.tri([0.075, 0.04, 0], [-0.075, 0.04, 0], [0, l, 0], [1, 0.95, 0.72], EMIT.GLOW); g.pop(); }
  g.sphere(0, 0, 0, 0.115, '#fffbe6', { detail: 1, e: EMIT.GLOW, jitter: 0 });
  return g;
}
// a ring of stars to fly through (you go through it along z)
export function buildRing() {
  const g = new GB(); g.pushT(0, 0, 0, 0, Math.PI / 2); g.torus(0, 0, 0, 2.25, 0.055, 40, 6, '#7fe8ff', { jitter: 0, e: EMIT.GLOW }); g.torus(0, 0, 0, 2.05, 0.025, 40, 5, '#ffffff', { jitter: 0, e: EMIT.GLOW }); g.pop();
  for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU, big = i % 2 ? 0.2 : 0.34; g.pushT(Math.sin(a) * 2.25, Math.cos(a) * 2.25, 0, 0, 0, -a); for (let k = 0; k < 5; k++) { g.pushT(0, 0, 0, 0, 0, (k / 5) * TAU); g.cone(0, big * 0.12, 0, big * 0.3, big, 4, i % 2 ? '#ffffff' : '#ffe27a', { e: EMIT.GLOW, jitter: 0 }); g.pop(); } g.pop(); }
  return g;
}
export function buildBoard() {
  const g = new GB(); for (let i = 0; i < 4; i++) g.torus(0, 0.05 + i * 0.06, 0, 0.62, 0.04, 14, 4, '#c9ced9', { jitter: 0 });
  g.pushT(0, 0.28, 0, 0, -0.16); g.box(0, 0, 0, 2.3, 0.12, 1.8, C.red, { jitter: 0, round: 0.1 }); for (let k = 0; k < 3; k++) g.box(-0.7 + k * 0.7, 0.125, 0, 0.3, 0.02, 1.78, '#fff6ea', { jitter: 0, bevel: 0 });
  for (const s of [-1, 1]) g.pushT(s * 0.2, 0.15, 0.1, s * 0.75).box(0, 0, 0, 0.13, 0.02, 0.62, '#ffd23f', { jitter: 0, bevel: 0, e: EMIT.GLOW }).pop(); g.pop();
  return g;
}
// a Frost Imp who's tied himself to a balloon with a net to pinch starlight. Drawn round the imp: the balloon's above.
export function buildBalloon() {
  const g = new GB(), cols = ['#e8364f', '#fff6ea'];
  for (let i = 0; i < 12; i++) { const a0 = (i / 12) * TAU, a1 = ((i + 1) / 12) * TAU, P = (a, t) => { const th = t * Math.PI, r = Math.sin(th) * (1.02 - 0.16 * t * t), y = Math.cos(th) * 1.18; return [Math.sin(a) * r, 3.0 + y - (t > 0.8 ? (t - 0.8) * 1.1 : 0), Math.cos(a) * r]; }, c = i % 2 ? [0.91, 0.21, 0.31] : [1, 0.96, 0.9]; for (let j = 0; j < 9; j++) { const A = P(a0, j / 9), B = P(a1, j / 9), D = P(a0, (j + 1) / 9), E = P(a1, (j + 1) / 9); g.quad(D, E, B, A, c, 0); } }
  g.cone(0, 1.52, 0, 0.13, 0.2, 8, cols[0], { jitter: 0 });
  for (const s of [-1, 1]) g.pushT(s * 0.09, 1.0, 0, 0, 0, s * 0.12).cyl(0, 0, 0, 0.012, 0.012, 0.62, 4, '#e8dcc0', { jitter: 0 }).pop();
  return g;
}
export function buildSkyImp() {
  const g = new GB(), b = '#bfe6ff', d = '#6fb4e8';
  g.sphere(0, 0.38, 0, 0.3, b, { detail: 2, sy: 1.05, jitter: 0 }); g.sphere(0, 0.88, 0.02, 0.32, b, { detail: 2, sy: 0.95, jitter: 0 });
  for (const s of [-1, 1]) {
    g.sphere(s * 0.12, 0.93, 0.28, 0.085, '#ffffff', { detail: 1, jitter: 0 }); g.sphere(s * 0.12, 0.93, 0.345, 0.042, '#1b2440', { detail: 1, jitter: 0 });
    g.pushT(s * 0.3, 0.98, 0, 0, 0, -s * 1.1); g.cone(0, 0, 0, 0.09, 0.3, 6, b, { jitter: 0 }); g.pop();
    g.pushT(s * 0.1, 0.12, 0, 0, 0.5, s * 0.2); g.cyl(0, -0.26, 0, 0.055, 0.07, 0.3, 7, d, { jitter: 0 }); g.sphere(0, -0.28, 0.05, 0.1, '#3c6fb8', { detail: 1, sy: 0.6, sz: 1.3, jitter: 0 }); g.pop();
    g.pushT(s * 0.26, 0.5, 0, 0, 0, s * (s > 0 ? 1.9 : 2.7)); g.cyl(0, 0, 0, 0.05, 0.06, 0.34, 7, b, { jitter: 0 }); g.sphere(0, 0.36, 0, 0.08, '#3c6fb8', { detail: 1, jitter: 0 }); g.pop();
  }
  g.box(0, 0.79, 0.31, 0.16, 0.03, 0.03, '#24406e', { jitter: 0, bevel: 0 });
  for (let i = 0; i < 4; i++) g.pushT(-0.15 + i * 0.1, 1.14, -0.02, 0, 0, (1.5 - i) * 0.25).cone(0, 0, 0, 0.05, 0.22, 5, '#e6f8ff', { e: EMIT.WINDOW, jitter: 0 }).pop();
  // the net, with a star in it
  g.pushT(0.66, 0.62, 0.1, 0, 0, -0.9); g.cyl(0, -0.5, 0, 0.022, 0.022, 0.95, 5, '#8a5a3a', { jitter: 0 }); g.pushT(0, 0.62, 0, 0, Math.PI / 2); g.torus(0, 0, 0, 0.2, 0.02, 14, 4, '#c9ced9', { jitter: 0 }); g.pop(); g.sphere(0, 0.62, 0, 0.19, '#ffe27a', { detail: 1, e: EMIT.GLOW, jitter: 0 }); g.pop();
  return g;
}
// an ice floe out on the fjord with a place to sit
export function buildFloe() {
  const g = new GB(); g.sphere(0, -0.9, 0, 4.2, '#d9efff', { detail: 2, sy: 0.32, noise: 0.08, jitter: 0.02 }); g.sphere(0.2, 0.1, -0.2, 3.1, C.snow, { detail: 2, sy: 0.22, noise: 0.06, jitter: 0.02 });
  for (const [x, z, h, r] of [[2.4, -1.6, 2.6, 0.6], [-2.6, -1.1, 1.8, 0.5], [3.1, 0.5, 1.2, 0.4]]) { g.pushT(x, 0, z, x, 0.1, x * 0.05); g.cyl(0, -0.4, 0, r * 0.15, r, h, 6, '#a9ddff', { jitter: 0.03 }); g.pop(); }
  g.box(0, 0.62, -0.35, 1.3, 0.42, 0.9, '#bfe6ff', { jitter: 0.02, round: 0.2 });
  return g;
}
// the Frost Palace, a very long way off: spires of ice, a few cold blue windows, and not one warm one
export function buildPalace() {
  const g = new GB(), ice = '#6f9fe0', ice2 = '#8fc0f6', e = EMIT.SOFT;
  const spire = (x, z, r, h, c) => { g.cyl(x, 0, z, r * 0.82, r, h * 0.62, 7, c, { jitter: 0, e }); g.cyl(x, h * 0.62, z, r * 1.02, r * 0.84, h * 0.04, 7, '#dff4ff', { jitter: 0, e }); g.cone(x, h * 0.66, z, r * 0.98, h * 0.4, 7, '#bfe4ff', { jitter: 0, e }); };
  for (const [x, z, r, h, c] of [[0, 0, 9, 92, ice2], [-15, 4, 6.4, 66, ice], [16, 3, 6.8, 72, ice], [-28, 9, 5, 44, ice2], [29, 8, 5.2, 50, ice2], [-8, 12, 4, 40, ice], [9, 12, 4, 44, ice2], [-40, 14, 3.6, 28, ice], [41, 13, 3.8, 31, ice]]) spire(x, z, r, h, c);
  g.box(0, 0, 8, 74, 17, 9, ice, { jitter: 0, e }); for (let i = 0; i < 19; i++) g.cone(-36 + i * 4, 17, 8, 1.7, 6, 4, '#cfeaff', { jitter: 0, e });
  for (let i = 0; i < 16; i++) g.box(-30 + i * 4, 6 + (i % 3) * 2.4, 12.6, 1.1, 2.6, 0.3, '#d9fbff', { e: EMIT.GLOW, jitter: 0, bevel: 0 });
  g.box(0, 0, 12.8, 7, 11, 0.6, '#20386e', { jitter: 0, bevel: 0 });
  for (let i = 0; i < 26; i++) { const a = (i / 26) * Math.PI - Math.PI / 2; g.cone(Math.sin(a) * 60, -4, Math.cos(a) * 26 - 6, 9, 18 + (i % 4) * 7, 5, '#39589c', { jitter: 0.04, e: EMIT.SOFT }); }
  return g;
}
