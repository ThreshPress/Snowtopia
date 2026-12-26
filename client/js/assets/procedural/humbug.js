// The high country (v0.43): what stands on Mount Humbug and round it. The rock is striped like the sweet, and the stripes
// are level all the way round (stripe() is the same sum the ground's shader does), so a pillar's bands carry straight on
// from the cliff behind it.
import { C } from '../palette.js';
import { hexToRgb } from '../../engine/math3d.js';
import { GQ, EMIT } from '../../engine/geometry.js';
import { cliff, squarish, hsh } from './rocks.js';
import { pole } from './props.js';

const TAU = Math.PI * 2, sm = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const CREAM = [0.80, 0.83, 0.90], PLUM = [0.31, 0.27, 0.43], THIN = [0.42, 0.55, 0.66];
// the rock's colour at a point of the world
export function stripe(x, y, z) {
  const f = (y + 0.9 * Math.sin(x * 0.09 + 1) + 0.7 * Math.sin(z * 0.11)) / 6.4, t = f - Math.floor(f), a = sm(0.03, 0.07, t) * (1 - sm(0.40, 0.44, t)), b = sm(0.60, 0.62, t) * (1 - sm(0.67, 0.69, t));
  return [0, 1, 2].map((k) => { const c = CREAM[k] + (PLUM[k] - CREAM[k]) * a; return c + (THIN[k] - c) * b * 0.8; });
}
const painter = (p) => { const c = Math.cos(p.rot || 0), s = Math.sin(p.rot || 0); return (q, id, lit) => stripe(p.x + q[0] * c + q[2] * s, p.y + q[1], p.z - q[0] * s + q[2] * c).map((v) => v * (0.62 + 0.38 * lit) * (0.92 + id * 0.12)); };

// a stack of striped rock with a level, snowy top: r across, from y0 up to h
function stackOf(g, p, r, y0, h, o = {}) {
  const seed = (Math.round(p.x * 3 + p.z) & 63) + (p.v || 0), pn = painter(p), dark = stripe(p.x, p.y + h * 0.5, p.z).map((v) => v * 0.7);
  g.cyl(0, y0, 0, r * 0.84, r * 0.9 + (o.flare || 0.3), h - y0 - 0.12, 12, '#' + dark.map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join(''), { jitter: 0, bevel: 0 });
  cliff(g, o.box ? squarish(r * 1.86, r * 1.8, 5) : r * 0.94, y0, h - 0.1, seed, { reach: Math.min(0.42, r * 0.3), flare: o.flare ?? 0.35, paint: pn });
  // (the snow on top is what you land on: level, and as wide as it looks)
  g.cyl(0, h - 0.24, 0, r * 0.99, r * 1.03, 0.24, GQ.bevel ? 20 : 12, C.snow, { jitter: 0.01 });
  for (let i = 0; i < 4; i++) { const a = i * 1.7 + seed, q = r * 0.97; g.sphere(Math.sin(a) * q, h - 0.2, Math.cos(a) * q, 0.24 + hsh(i, seed) * 0.12, C.snow, { detail: 1, sy: 0.7, jitter: 0.02 }); }
}
export function hbPillar(L, p) {
  stackOf(L.main, p, p.r, -p.base, p.h, { flare: 0.5 });
  for (let i = 0; i < 5; i++) { const a = i * 1.26 + p.v, l = 0.4 + hsh(i, p.v) * 0.7; L.main.cyl(Math.sin(a) * p.r * 0.97, p.h - 0.16 - l, Math.cos(a) * p.r * 0.97, 0.08, 0, l, 5, C.iceLight, { jitter: 0.02 }); }
}
export function hbRock(L, p) { stackOf(L.main, p, p.r, -p.base, p.h, { flare: 0.7, box: 1 }); }
export function hbCandle(L, p) {
  const g = L.main; stackOf(g, p, p.r, -2, p.h, { flare: 0.6 });
  // (a lip of rock under the snow, so each one looks like something that could be blown out)
  if (p.h > 3) for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU + p.v, l = 0.5 + hsh(i, p.v + 9) * 1.1; g.cyl(Math.sin(a) * p.r * 0.98, p.h - 0.14 - l, Math.cos(a) * p.r * 0.98, 0.1, 0, l, 5, C.iceLight, { jitter: 0.02 }); }
}
// Gerald's Planks: three boards on two beams driven into the cliff behind (-z), a strut under each
export function hbPlank(L, p) {
  const g = L.main, w = p.w, d = p.d, back = -d / 2 - 1.5;
  for (const x of [-w * 0.3, w * 0.3]) { g.box(x, -0.34, (back + d / 2 - 0.1) / 2, 0.2, 0.2, d / 2 - 0.1 - back, C.woodDark, { jitter: 0.03 }); pole(g, x, -1.9, back + 0.3, x, -0.28, d / 2 - 0.5, 0.075, 0.075, 6, C.woodDark); }
  const n = 4, b = d / n; for (let i = 0; i < n; i++) { const o = (hsh(i, p.v) - 0.5) * 0.22; g.box(o, -0.15, -d / 2 + b * (i + 0.5), w - 0.1 - hsh(i + 5, p.v) * 0.14, 0.13, b - 0.045, i % 2 ? C.wood : C.woodLight, { jitter: 0.04 }); }
  for (let i = 0; i < 3; i++) g.sphere((hsh(i, p.v + 3) - 0.5) * w * 0.8, -0.03, (hsh(i + 9, p.v) - 0.5) * d * 0.8, 0.3 + hsh(i, 5) * 0.15, C.snow, { detail: 1, sy: 0.17, jitter: 0.02 });
  g.box(0, -0.13, -d / 2 - 0.05, w * 0.9, 0.2, 0.3, C.snow, { jitter: 0.02 });
  if (p.v % 5 < 2) { g.cyl(w * 0.42, -0.1, d * 0.36, 0.035, 0.035, 1.15, 6, C.woodDark, { jitter: 0 }); g.box(w * 0.42 - 0.2, 0.78, d * 0.36, 0.4, 0.24, 0.025, '#ff8a3d', { jitter: 0 }); }
}
// a bridge of packed snow over a crack in the glacier: thick at the ends, blue underneath
export function hbBridge(L, p) {
  const g = L.main, n = 14, w = p.w / 2, top = [0.95, 0.97, 1], side = [0.62, 0.84, 0.95], under = [0.32, 0.62, 0.84], S = [];
  for (let i = 0; i <= n; i++) { const t = i / n, z = (t - 0.5) * p.len, y = p.a + (p.b - p.a) * t - p.y, m = Math.sin(t * Math.PI), wob = (hsh(i, 3) - 0.5) * 0.24, th = 0.62 + (1 - m) * 2.4, q = w + 0.12 + (1 - m) * 0.7; S.push([[-q + wob, y, z], [q + wob, y, z], [q * 0.8 + wob, y - th * 0.55, z], [wob * 2, y - th, z], [-q * 0.8 + wob, y - th * 0.55, z]]); }
  g.pid++;
  for (let i = 0; i < n; i++) for (let k = 0; k < 5; k++) { const a = S[i][k], b = S[i][(k + 1) % 5], c = S[i + 1][(k + 1) % 5], d = S[i + 1][k]; g.quad(a, d, c, b, k === 0 ? top : k === 1 || k === 4 ? side : under); }
  for (let i = 2; i < n - 1; i += 1) { const q = S[i][3], l = 0.4 + hsh(i, 8) * 0.9; g.cyl(q[0], q[1] - l + 0.12, q[2], 0.11, 0, l, 5, C.iceLight, { jitter: 0.02 }); }
}
export function hbFlag(L, p) {
  const g = L.main, h = p.big === 2 ? 5.2 : p.big ? 3.1 : 1.8, r = p.big ? 0.055 : 0.035; g.cyl(0, -0.4, 0, r, r * 1.3, h + 0.4, 6, C.woodDark, { jitter: 0 }); g.sphere(0, h, 0, r * 1.9, C.gold, { detail: 1, jitter: 0 }); g.sphere(0, 0.02, 0, 0.24, C.snow, { detail: 1, sy: 0.5, jitter: 0 });
  if (p.big === 2) { // the expedition's own flag: humbug stripes
    for (let i = 0; i < 6; i++) g.box(-0.2 - i * 0.3, h - 1.2, Math.sin(i * 1.1) * 0.02, 0.32, 1.05, 0.04, i % 2 ? '#fff3df' : '#4a3560', { jitter: 0, bevel: 0 });
  } else { const s = p.big ? 1.7 : 1; for (let i = 0; i < 4; i++) g.box((-0.08 - i * 0.14) * s, h - (0.42 - i * 0.045) * s, Math.sin(i * 1.3) * 0.03, 0.15 * s, (0.36 - i * 0.085) * s, 0.02, '#ff8a3d', { jitter: 0, bevel: 0 }); }
}
// a penguin-sized tent
export function hbTent(L, p) {
  const g = L.main, col = ['#ff8a3d', '#4a3560', '#35a5c9', '#e8364f', '#ff8a3d'][p.v % 5];
  g.pushT(0, 0, 0, Math.PI / 2); g.roof(0, -0.05, 0, 2.0, 1.75, 1.4, col, { side: '#fff3df' }); g.pop(); // (its ridge runs front to back)
  g.box(0, 0.0, 1.0, 0.62, 0.85, 0.04, '#2b2438', { jitter: 0, taper: 0.7, bevel: 0 }); g.cyl(0, 1.2, 0.9, 0.03, 0.03, 0.5, 5, C.woodDark, { jitter: 0 }); g.cyl(0, 1.2, -0.9, 0.03, 0.03, 0.4, 5, C.woodDark, { jitter: 0 });
  g.sphere(0.0, 1.32, 0, 0.26, C.snow, { detail: 1, sx: 0.7, sy: 0.35, sz: 3.6, jitter: 0.02 }); for (const s of [-1, 1]) g.sphere(s * 0.85, 0, -0.2, 0.34, C.snow, { detail: 1, sy: 0.6, sz: 2.4, jitter: 0.02 });
}
// what an expedition carries: crates, a coil of rope, a tin of sardines the size of a drum
export function hbCrates(L, p) {
  const g = L.main; g.box(0, -0.2, 0, 0.8, 0.85, 0.7, C.woodLight, { jitter: 0.04 }); g.box(0, 0.18, 0, 0.84, 0.09, 0.74, C.woodDark, { jitter: 0.02 }); g.pushT(0.86, 0, 0.14, 0.5); g.box(0, -0.2, 0, 0.6, 0.62, 0.6, C.wood, { jitter: 0.04 }); g.pop();
  g.pushT(0.05, 0.65, 0.0, 0.25); if (p.v % 2) { g.cyl(0, 0, 0, 0.24, 0.24, 0.2, 16, '#c9d3e6', { jitter: 0 }); g.cyl(0, 0.04, 0, 0.246, 0.246, 0.12, 16, '#35a5c9', { jitter: 0, caps: false, bevel: 0 }); } else for (let i = 0; i < 3; i++) g.torus(0, 0.045 + i * 0.075, 0, 0.2 - i * 0.012, 0.045, 14, 5, '#ff8a3d', { jitter: 0 }); g.pop();
  g.sphere(0.86, 0.42, 0.14, 0.27, C.snow, { detail: 1, sy: 0.3, jitter: 0.02 }); g.sphere(-0.3, 0, 0.42, 0.3, C.snow, { detail: 1, sy: 0.5, jitter: 0.02 });
}
// the frame the summit bell hangs in (the bell itself swings: PeakView)
export function hbBell(L, p) {
  const g = L.main; for (const s of [-1, 1]) { pole(g, s * 1.5, -0.6, 0, s * 1.2, 3.2, 0, 0.17, 0.13, 10, C.woodDark); pole(g, s * 1.42, 0.5, -0.02, s * 1.32, 0.52, 0.95, 0.07, 0.05, 6, C.wood); g.sphere(s * 1.5, 0, 0, 0.42, C.snow, { detail: 1, sy: 0.45, jitter: 0.02 }); }
  g.box(0, 3.0, 0, 3.1, 0.26, 0.28, C.wood, { jitter: 0.03 }); g.roof(0, 3.26, 0, 3.7, 1.5, 0.75, C.woodDark); g.roof(0, 3.36, 0, 3.5, 1.45, 0.74, C.snow); void p;
}
export function hbPicnic(L) {
  const g = L.main; for (let i = 0; i < 5; i++) for (let k = 0; k < 4; k++) g.box(-0.8 + i * 0.4, 0.01, -0.6 + k * 0.4, 0.4, 0.05, 0.4, (i + k) % 2 ? '#fff3df' : '#e8364f', { jitter: 0, bevel: 0 });
  g.cyl(0.1, 0.05, 0.0, 0.26, 0.2, 0.05, 18, '#ffffff', { jitter: 0 }); for (let i = 0; i < 3; i++) { g.pushT(0.1 + (i - 1) * 0.13, 0.1, 0.02 * i, i * 0.5); g.box(0, 0, 0, 0.2, 0.05, 0.2, '#f5d9a8', { jitter: 0.02 }); g.box(0, 0.05, 0, 0.21, 0.025, 0.21, '#6fbf5a', { jitter: 0, bevel: 0 }); g.box(0, 0.075, 0, 0.2, 0.05, 0.2, '#f5d9a8', { jitter: 0.02 }); g.pop(); }
  g.cyl(-0.55, 0.05, 0.3, 0.08, 0.08, 0.34, 12, '#35a5c9', { jitter: 0 }); g.cyl(-0.55, 0.39, 0.3, 0.06, 0.07, 0.09, 12, '#c9d3e6', { jitter: 0 });
}
// a hole that breathes warm air: stones round it, a glow down inside
export function hbVent(L, p) {
  const g = L.main, r = p.r; for (let i = 0; i < 11; i++) { const a = (i / 11) * TAU; g.sphere(Math.sin(a) * (r + 0.3), -0.06, Math.cos(a) * (r + 0.3), 0.46 + hsh(i, 2) * 0.16, i % 2 ? '#8a86a8' : '#5b5478', { detail: 1, sy: 0.95, noise: 0.16, jitter: 0.05 }); }
  g.cyl(0, -0.8, 0, r + 0.1, r + 0.1, 0.84, 20, '#2b2438', { jitter: 0, bevel: 0 }); g.cyl(0, 0.045, 0, r * 0.72, r * 0.72, 0.02, 20, '#ffcf9a', { e: EMIT.SOFT, jitter: 0 });
}
// a door into the Blue Halls: blocks of old blue ice leaning together, and light coming up from inside
export function hbMouth(L, p) {
  const g = L.ice, m = L.main; void p;
  for (const s of [-1, 1]) {
    for (let k = 0; k < 4; k++) { m.pushT(s * (2.5 - k * k * 0.06), -0.8 + k * 1.25, -0.5 - (k % 2) * 0.2, s * 0.2 + k * 0.4, (k % 2 - 0.5) * 0.16, s * k * 0.09); m.box(0, 0, 0, 1.35 - k * 0.08, 1.5, 1.5 - k * 0.1, ['#6fc1e6', '#8fd4f0', '#5fb3de', '#a5e0f5'][k], { jitter: 0.03 }); m.pop(); }
    m.sphere(s * 3.3, -0.1, 0.1, 0.95, C.snow, { detail: 1, sy: 0.7, noise: 0.08, jitter: 0.02 }); m.sphere(s * 2.15, 0, 0.55, 0.5, C.snow, { detail: 1, sy: 0.5, jitter: 0.02 });
  }
  m.pushT(0, 4.0, -0.5, 0.05, 0, 0.05); m.box(0, 0, 0, 4.9, 1.15, 1.7, '#8fd4f0', { jitter: 0.03 }); m.pop(); m.pushT(0.2, 4.95, -0.6, -0.1); m.box(0, 0, 0, 4.0, 0.5, 1.6, C.snow, { jitter: 0.02 }); m.pop();
  for (let k = 0; k < 10; k++) { const x = -1.75 + k * 0.39, l = 0.35 + hsh(k, 4) * 0.8; m.cyl(x, 4.05 - l, 0.1 + (k % 2) * 0.14, 0.1, 0, l, 5, C.iceLight, { jitter: 0.02 }); }
  // looking in: dark blue, then the glow of the first hall
  m.box(0, -0.4, -1.05, 4.4, 4.8, 0.2, '#0f3f6e', { jitter: 0, bevel: 0 }); m.sphere(0, 1.55, -0.92, 1.0, '#2b86c4', { detail: 2, sx: 1.35, sy: 1.5, sz: 0.08, jitter: 0, e: EMIT.SOFT }); m.sphere(0, 1.35, -0.86, 0.6, '#9fe8ff', { detail: 2, sx: 1.2, sy: 1.6, sz: 0.08, jitter: 0, e: EMIT.SOFT });
  void g;
}
// ---------- the parts that move (PeakView) ----------
// a slab of ice and striped rock that rides on steam
export function slabGeo(GB, r, blue) { const g = new GB(); g.cyl(0, -0.2, 0, r * 0.99, r * 1.03, 0.2, 18, C.snow, { jitter: 0.01 }); g.cyl(0, -0.62, 0, r * 1.0, r * 0.9, 0.44, 11, blue ? '#5fb3de' : '#cfd4e6', { jitter: 0.04 }); g.cyl(0, -0.95, 0, r * 0.88, r * 0.55, 0.36, 9, blue ? '#3a8fc4' : '#5b4f78', { jitter: 0.05 }); return g; }
// a shelf of blown snow: soft on top, hollow and crumbly below
export function crumbGeo(GB, w, d) { const g = new GB(); g.box(0, -0.34, 0, w, 0.34, d, C.snow, { jitter: 0.01, round: 0.45 }); for (let i = 0; i < 9; i++) { const x = (hsh(i, 1) - 0.5) * w * 0.8, z = (hsh(i, 2) - 0.5) * d * 0.8; g.sphere(x, -0.42 - hsh(i, 3) * 0.2, z, 0.34 + hsh(i, 4) * 0.22, i % 3 ? C.snowShade : C.snow, { detail: 1, noise: 0.14, jitter: 0.02 }); } g.box(0, -0.42, -d * 0.62, w * 0.96, 0.46, d * 0.5, C.snow, { jitter: 0.01, round: 0.4 }); g.box(0, -0.95, -d * 0.52, w * 0.82, 0.7, d * 0.52, C.snowShade, { jitter: 0.02, round: 0.4 }); g.box(0, -1.5, -d * 0.66, w * 0.6, 0.75, d * 0.42, C.snowShade, { jitter: 0.02, round: 0.4 }); return g; }
export function bellGeo(GB) { const g = new GB(); g.cyl(0, -0.16, 0, 0.05, 0.05, 0.18, 8, C.iron, { jitter: 0 }); g.lathe(0, -1.15, 0, [[0.62, 0], [0.66, 0.05], [0.56, 0.16], [0.44, 0.42], [0.38, 0.72], [0.24, 0.94], [0, 1.0]], 24, C.gold, { smooth: true }); g.cyl(0, -1.12, 0, 0.56, 0.6, 0.05, 24, '#a86d12', { jitter: 0, bevel: 0 }); g.sphere(0, -1.2, 0, 0.14, '#7a4d10', { detail: 2, jitter: 0 }); return g; }
// a giant humbug: a fat, twisted, striped sweet, wrapped at both ends
export function sweetGeo(GB) {
  const g = new GB(), n = 16, m = 10, P = (i, k) => { const t = -1 + (2 * k) / m, x = Math.sin((t * Math.PI) / 2), r = Math.sqrt(Math.max(0, 1 - x * x)) ** 0.8, a = (i / n) * TAU + x * 1.5; return [x * 0.47, Math.sin(a) * r * 0.39, Math.cos(a) * r * 0.39]; };
  g.pid++; for (let i = 0; i < n; i++) for (let k = 0; k < m; k++) { const col = hexToRgb(i % 4 < 2 ? '#fff3df' : '#4a2f63'); if (k > 0) g.tri(P(i, k), P(i, k + 1), P(i + 1, k), col); if (k < m - 1) g.tri(P(i + 1, k), P(i, k + 1), P(i + 1, k + 1), col); }
  for (const s of [-1, 1]) { g.pushT(s * 0.44, 0, 0, 0, 0, s * -Math.PI / 2); g.cyl(0, 0, 0, 0.085, 0.1, 0.1, 10, '#bff3e4', { jitter: 0 }); g.cyl(0, 0.09, 0, 0.27, 0.07, 0.2, 12, '#d8fff4', { jitter: 0 }); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; g.pushT(0, 0, 0, a); g.box(0.15, 0.1, 0, 0.12, 0.2, 0.03, '#8fe0cb', { jitter: 0, bevel: 0 }); g.pop(); } g.pop(); }
  return g;
}
// The wing: a striped canopy, a curve of nine panels, with lines down to a bar over your head
export function wingGeo(GB) {
  const g = new GB(), n = 9, P = (i, k, o = 0) => { const u = (i / n - 0.5) * 2, a = u * 1.02; return [Math.sin(a) * (2.35 + o), Math.cos(a) * (2.35 + o) - 0.85 + (k === 1 ? 0.2 : k === 2 ? 0.02 : 0), 0.85 - k * 0.85]; };
  g.pid++; for (let i = 0; i < n; i++) for (let k = 0; k < 2; k++) { const col = hexToRgb(i % 2 ? '#fff3df' : '#5b3f73'); g.quad(P(i, k), P(i + 1, k), P(i + 1, k + 1), P(i, k + 1), col); g.quad(P(i, k, -0.05), P(i, k + 1, -0.05), P(i + 1, k + 1, -0.05), P(i + 1, k, -0.05), col.map((v) => v * 0.8)); }
  for (const s of [-1, 1]) for (const i of [0.4, 2.2, 3.8]) { const q = P(n / 2 + s * (n / 2 - i), 1); pole(g, q[0], q[1], q[2], s * 0.34, 0.02, 0, 0.012, 0.012, 3, '#ffcf6b', { caps: false }); }
  g.pushT(-0.42, 0, 0, 0, 0, -Math.PI / 2); g.cyl(0, 0, 0, 0.035, 0.035, 0.84, 8, C.woodLight, { jitter: 0 }); g.pop(); return g;
}
