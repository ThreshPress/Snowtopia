// What's down the Whoosh (v0.37): lamps, arrows, starlight, sheets of ice to smash, the six lost things, and what's in
// each of the six caverns. The ice itself is in whoosh.js; where everything is comes from shared/world/whoosh.js.
import { GB, EMIT } from '../../engine/geometry.js';
import { hexToRgb } from '../../engine/math3d.js';
import { C } from '../palette.js';
import { Sheets } from './whoosh.js';

const PI = Math.PI, TAU = PI * 2, J0 = { jitter: 0, bevel: 0 }, GL = { jitter: 0, bevel: 0, e: EMIT.GLOW };
const hsh = (a, b = 0) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };

// ---------------------------------------------------------------- along the way
export function buildGlint() {
  const g = new GB(); for (const ry of [0, PI / 2]) for (let k = 0; k < 4; k++) { g.pushT(0, 0, 0, ry, 0, k * PI / 2); const l = k % 2 ? 0.24 : 0.34; g.tri([-0.07, 0.03, 0], [0.07, 0.03, 0], [0, l, 0], [1, 0.95, 0.66], EMIT.GLOW); g.tri([0.07, 0.03, 0], [-0.07, 0.03, 0], [0, l, 0], [1, 0.95, 0.66], EMIT.GLOW); g.pop(); }
  g.sphere(0, 0, 0, 0.1, '#fffbe6', { detail: 1, ...GL }); return g;
}
// three arrows on the ice, pointing the way you're going (+z), each a bit bigger than the last. Bent to the slide.
export function buildPad() {
  const g = new GB(), lift = (x) => 0.02 + x * x * 0.2, P = (x, z) => [x, lift(x), z];
  for (let i = 0; i < 3; i++) { const z = -1.2 + i * 1.05, w = 0.78, t = 0.4, c = hexToRgb(['#39d6ff', '#7fe9ff', '#d6fbff'][i]); for (const s of [-1, 1]) for (let k = 0; k < 4; k++) { const x0 = s * w * k / 4, x1 = s * w * (k + 1) / 4, y = (x) => z + 0.62 - Math.abs(x) * 0.85, a = P(x0, y(x0)), b = P(x1, y(x1)), d = P(x1, y(x1) - t), e = P(x0, y(x0) - t); if (s > 0) g.quad(a, b, d, e, c, EMIT.GLOW); else g.quad(b, a, e, d, c, EMIT.GLOW); } }
  return g;
}
// a lantern on an iron hook: the hook comes out of the wall along +x, the lamp hangs under it
export function buildLantern() {
  const g = new GB(), I = '#39415a', B = '#d9a53f';
  g.box(-0.05, -0.1, 0, 0.1, 0.3, 0.16, I, J0); g.pushT(0, 0.05, 0, 0, 0, -PI / 2); g.cyl(0, 0, 0, 0.03, 0.035, 0.42, 6, I, J0); g.pop();
  g.cyl(0.4, -0.12, 0, 0.012, 0.012, 0.17, 4, I, J0); g.cone(0.4, -0.2, 0, 0.17, 0.13, 8, B, J0); g.cyl(0.4, -0.5, 0, 0.11, 0.1, 0.3, 8, '#fff0c4', GL); for (let k = 0; k < 4; k++) { const a = k * PI / 2 + PI / 4; g.box(0.4 + Math.cos(a) * 0.115, -0.5, Math.sin(a) * 0.115, 0.02, 0.3, 0.02, I, J0); } g.cyl(0.4, -0.56, 0, 0.14, 0.11, 0.07, 8, B, J0);
  return g;
}
// just before a fork: a striped hoop with a big arrow hanging each side of the middle
export function buildArch() {
  const g = new GB(), n = 22, r = 3.02;
  for (let i = 0; i < n; i++) { const a0 = -2.3 + 4.6 * i / n, a1 = -2.3 + 4.6 * (i + 1) / n, m = (a0 + a1) / 2; g.pushT(Math.sin(m) * r, Math.cos(m) * r, 0, 0, 0, -m); g.box(0, -0.09, 0, (a1 - a0) * r * 1.03, 0.18, 0.2, i % 2 ? '#ffffff' : C.red, J0); g.pop(); }
  // (+x is to your left here: the slide's frame)
  for (const s of [1, -1]) { const c = s > 0 ? '#36b8ff' : '#ffab36'; g.pushT(s * 1.0, 1.62, 0, 0, 0, 0); for (const k of [-0.35, 0.35]) g.cyl(k, 0.2, 0, 0.015, 0.015, 0.9, 4, '#e8dcc0', J0); g.box(-s * 0.12, -0.2, 0, 0.8, 0.4, 0.12, c, J0); for (const f of [1, -1]) { const x0 = s * 0.28, x1 = s * 0.8, z = -0.065 * f, a = [x0, -0.42, z], b = [x0, 0.42, z], d = [x1, 0, z], cc = hexToRgb('#ffffff'); if (f * s > 0) g.tri(a, b, d, cc, EMIT.GLOW); else g.tri(a, d, b, cc, EMIT.GLOW); } g.box(-s * 0.12, -0.09, -0.07, 0.7, 0.18, 0.02, '#ffffff', GL); g.pop(); }
  return g;
}
// a sheet of thin ice right across the tunnel, in big flat splinters (glacier shader: packed with its uv)
export function buildCurtain() {
  const S = new Sheets(), rings = [0, 0.7, 1.6, 2.7, 4.3], seg = 18, rows = rings.map((r, i) => { const p = [], c = [], v = []; for (let j = 0; j <= seg; j++) { const a = TAU * (j % seg) / seg + (i % 2) * 0.17, k = r * (1 + 0.16 * (hsh(i, j % seg) - 0.5)); p.push([Math.sin(a) * k, -Math.cos(a) * k, (hsh(i + 7, j % seg) - 0.5) * 0.34]); c.push([0.7, 0.92, 1, r > 3.5 ? 0.4 : 0.1 + 0.26 * hsh(i, j % seg)]); v.push(a * 2); } return { p, c, u: r, v, wrap: true }; });
  return S.add(rows, false, true).pack();
}

// ---------------------------------------------------------------- the lost things, about a metre high to be easy to spot
export function buildFind(id) {
  const g = new GB(), G = '#ffcf4a', G2 = '#d99a2b', S = '#dfe7f2', W = '#9a6a3f';
  g.pushT(0, 0, 0, 0, 0, 0.25, 1.15);
  if (id === 'lost_bugle') { const prof = [[0.05, -0.55], [0.055, -0.2], [0.06, 0.1], [0.09, 0.3], [0.17, 0.45], [0.3, 0.56]]; g.lathe(0, 0, 0, prof, 16, G, { jitter: 0 }); g.torus(0, -0.12, 0.17, 0.17, 0.045, 18, 8, G2, { jitter: 0 }); g.sphere(0, -0.6, 0, 0.075, S, { detail: 1, jitter: 0 }); g.cyl(0, 0.0, 0.0, 0.075, 0.075, 0.06, 10, C.red, J0); g.box(0.16, -0.32, 0, 0.1, 0.26, 0.03, C.red, J0); }
  else if (id === 'lost_spoon') { g.sphere(0, 0.38, 0, 0.24, S, { detail: 2, sy: 1.3, sz: 0.4, jitter: 0 }); g.sphere(0, 0.39, 0.055, 0.19, '#9fb2cc', { detail: 2, sy: 1.3, sz: 0.28, jitter: 0 }); g.cyl(0, -0.55, 0, 0.032, 0.045, 0.72, 8, S, J0); g.sphere(0, -0.58, 0, 0.09, S, { detail: 1, sz: 0.5, jitter: 0 }); g.sphere(0, -0.58, 0.04, 0.045, C.red, { detail: 1, jitter: 0 }); }
  else if (id === 'lost_lure') { g.sphere(0, 0.05, 0, 0.24, '#ff5a4a', { detail: 2, sy: 1.6, jitter: 0 }); g.sphere(0, -0.12, 0, 0.225, '#ffe07a', { detail: 2, sy: 1.1, jitter: 0 }); for (const s of [-1, 1]) { g.sphere(s * 0.17, 0.24, 0.1, 0.06, '#ffffff', { detail: 1, jitter: 0 }); g.sphere(s * 0.2, 0.25, 0.13, 0.03, '#1b2440', { detail: 1, jitter: 0 }); } g.torus(0, 0.5, 0, 0.07, 0.02, 10, 5, S, { jitter: 0 }); for (let k = 0; k < 7; k++) { const a = k / 7 * TAU; g.pushT(Math.cos(a) * 0.1, -0.42, Math.sin(a) * 0.1, 0, Math.sin(a) * 0.4, -Math.cos(a) * 0.4); g.cone(0, -0.2, 0, 0.05, 0.3, 4, k % 2 ? '#39d6ff' : '#ff8fd0', J0); g.pop(); } }
  else if (id === 'lost_watch') { g.pushT(0, -0.05, 0, 0, PI / 2); g.cyl(0, -0.07, 0, 0.42, 0.42, 0.14, 26, G, J0); g.cyl(0, 0.072, 0, 0.35, 0.35, 0.012, 26, '#fffaf0', { ...J0 }); for (let k = 0; k < 12; k++) { const a = k / 12 * TAU; g.box(Math.sin(a) * 0.29, 0.085, Math.cos(a) * 0.29, 0.03, 0.01, 0.05, '#22283a', J0); } g.box(0, 0.09, -0.1, 0.03, 0.012, 0.22, '#22283a', J0); g.box(0.07, 0.09, 0, 0.16, 0.012, 0.03, '#22283a', J0); g.pop(); g.cyl(0, 0.36, 0, 0.05, 0.06, 0.1, 8, G2, J0); g.torus(0, 0.53, 0, 0.09, 0.025, 12, 6, G, { jitter: 0 }); }
  else if (id === 'lost_key') { g.cyl(0, -0.55, 0, 0.06, 0.06, 0.8, 10, G, J0); for (const s of [-1, 1]) { g.pushT(s * 0.19, 0.4, 0, 0, PI / 2); g.torus(0, 0, 0, 0.17, 0.055, 16, 8, G, { jitter: 0 }); g.pop(); } g.box(0.13, -0.52, 0, 0.2, 0.09, 0.08, G2, J0); g.box(0.11, -0.36, 0, 0.16, 0.08, 0.08, G2, J0); }
  else { g.pushT(0, 0, 0, 0, 0, PI / 2 - 0.4); g.cyl(0, -0.36, 0, 0.14, 0.14, 0.72, 14, '#e0b078', J0); for (const s of [-1, 1]) { g.cyl(0, s > 0 ? 0.36 : -0.56, 0, 0.05, 0.05, 0.2, 8, C.red, J0); g.sphere(0, s * 0.58, 0, 0.075, C.red, { detail: 1, jitter: 0 }); } g.pop(); }
  void W; g.pop(); return g;
}

// ---------------------------------------------------------------- up top: a hole in the ice (a prop: props.js)
// a snowy hump with a round mouth tipped towards you, striped like a stick of rock, blue light turning away down inside;
// and the Whoosh's sign beside it: a ring with a bar across, in that hole's own colour
export function whooshHole(L, p) {
  const g = L.main, line = p.line || '#ffc93c', tip = 0.52, cy = 1.06, cz = 0.5;
  g.sphere(0, 0, -0.95, 1.56, C.snow, { detail: 3, sy: 0.96, noise: 0.05, jitter: 0.015, cut: -0.1 });
  for (const [x, z, r, sy] of [[-1.35, 0.2, 0.62, 0.7], [1.3, 0.3, 0.7, 0.62], [0.95, -1.7, 0.72, 0.6], [-1.0, -1.65, 0.66, 0.7], [-0.78, 1.02, 0.36, 0.5], [0.84, 1.04, 0.34, 0.55]]) g.sphere(x, 0.02, z, r, C.snow, { detail: 2, sy, noise: 0.08, jitter: 0.02, cut: -0.2 });
  // the mouth: its middle, tipped back so you can see down it
  g.pushT(0, cy, cz, 0, PI / 2 - tip);
  g.cyl(0, -0.55, 0, 1.12, 1.3, 0.62, 32, C.snowShade, { jitter: 0.01, bevel: 0, caps: false });
  const n = 16; for (let i = 0; i < n; i++) { const a0 = i / n * TAU, a1 = (i + 1) / n * TAU, c = hexToRgb(i % 2 ? '#ffffff' : line), R0 = 1.02, r0 = 0.17; for (let j = 0; j < 8; j++) { const b0 = j / 8 * TAU, b1 = (j + 1) / 8 * TAU, P = (a, b) => [Math.sin(a) * (R0 + Math.cos(b) * r0), 0.1 + Math.sin(b) * r0, Math.cos(a) * (R0 + Math.cos(b) * r0)], N = (a, b) => [Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b)]; for (let k = 0; k < 2; k++) { const u0 = a0 + (a1 - a0) * k / 2, u1 = a0 + (a1 - a0) * (k + 1) / 2; g.tri(P(u0, b0), P(u1, b0), P(u1, b1), c, 0, N(u0, b0), N(u1, b0), N(u1, b1)); g.tri(P(u0, b0), P(u1, b1), P(u0, b1), c, 0, N(u0, b0), N(u1, b1), N(u0, b1)); } } }
  // inside: rings of ice going down and away, each darker, with a bright one between (painted on one shallow dish)
  const cols = ['#63a9cc', '#4390c4', '#3076b8', '#2662a8', '#1b4688', '#133069', '#0d2049', '#080f28']; for (let i = 0; i < cols.length; i++) { const r1 = 0.9 - i * 0.108, r2 = 0.9 - (i + 1) * 0.108, y1 = 0.12 - i * 0.03, y2 = 0.12 - (i + 1) * 0.03, off = [0, i * 0.028], of2 = [0, (i + 1) * 0.028], c = hexToRgb(cols[i]), m = 28; for (let j = 0; j < m; j++) { const a0 = j / m * TAU, a1 = (j + 1) / m * TAU, sw = Math.sin(a0 * 3 + i * 0.9) * 0.5 + 0.5, cc = c.map((v) => Math.min(1, v * (0.8 + sw * 0.42))), P = (a, r, y, o) => [Math.sin(a) * r + o[0], y, Math.cos(a) * r + o[1]]; if (i === cols.length - 1) g.tri(P(a0, r1, y1, off), P(a1, r1, y1, off), [of2[0], y2, of2[1]], cc, EMIT.GLOW); else g.quad(P(a0, r1, y1, off), P(a1, r1, y1, off), P(a1, r2, y2, of2), P(a0, r2, y2, of2), cc, EMIT.GLOW); } }
  g.pop();
  // the sign
  g.pushT(-1.72, 0, 0.62, 0.25); g.cyl(0, 0, 0, 0.055, 0.07, 1.62, 8, '#39415a', { jitter: 0 }); g.sphere(0, 0.02, 0, 0.26, C.snow, { detail: 2, sy: 0.5, jitter: 0.02 }); g.pushT(0, 1.95, 0, 0, PI / 2); g.torus(0, 0, 0, 0.36, 0.075, 30, 8, line, { jitter: 0 }); g.cyl(0, -0.02, 0, 0.3, 0.3, 0.04, 26, '#ffffff', { jitter: 0, bevel: 0 }); g.pop(); g.box(0, 1.87, 0, 1.02, 0.17, 0.13, '#24427c', { jitter: 0, bevel: 0 });
  // (a little penguin on his tummy, whooshing along the bar)
  for (const f of [1, -1]) { const z = f * 0.075; g.sphere(-0.02, 1.965, z, 0.075, '#ffffff', { detail: 1, sx: 2.1, sy: 0.8, sz: 0.25, jitter: 0 }); g.sphere(f * 0.17, 1.985, z, 0.055, '#ffffff', { detail: 1, sz: 0.3, jitter: 0 }); for (let k = 0; k < 3; k++) g.box(-f * (0.27 + k * 0.05), 1.925 + k * 0.03, z, 0.13 - k * 0.02, 0.014, 0.01, '#ffc93c', { jitter: 0, bevel: 0 }); }
  g.sphere(0, 2.4, 0, 0.09, C.gold, { detail: 1, jitter: 0 }); g.pop();
}
