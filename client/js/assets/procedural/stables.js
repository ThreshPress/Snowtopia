// The Stables (v0.32) and the other things reindeer need: hay, Cupid's outdoor oven, Vixen's bushes. The barn's shape
// is BARN in shared/world/herd.js (its colliders read the same numbers); it faces local +z.
import { cord } from './props.js';
import { EMIT } from '../../engine/geometry.js';
import { hexToRgb } from '../../engine/math3d.js';
import { BARN, BARN_W, stallX, DEER } from '../../../../shared/world/herd.js';
import { C } from '../palette.js';

const TAU = Math.PI * 2, HAY = '#dcb865', HAY2 = '#c39c4e', RED = '#b8323c', REDD = '#8e2430', TRIM = '#fff4e2', PLANK = '#8a5a3a', PLANKD = '#6a4229';
const LIGHTS = ['#ff5a5a', '#ffd23f', '#5fd68a', '#5aa8ff'];

function bale(g, x, y, z, w, h, d, ry = 0, snow = 0) {
  g.pushT(x, y, z, ry);
  g.box(0, 0, 0, w, h, d, HAY, { jitter: 0.08, round: 0.12 });
  for (const s of [-1, 1]) g.box(s * w * 0.27, -0.004, 0, 0.045, h + 0.016, d + 0.016, '#a8462e', { jitter: 0, bevel: 0 });
  for (let i = 0; i < 9; i++) { const a = i * 2.4; g.pushT(Math.cos(a) * w * 0.46, h * (0.2 + (i % 4) * 0.22), Math.sin(a) > 0 ? d / 2 : -d / 2, a, 0.6); g.box(0, 0, 0, 0.025, 0.22, 0.02, i % 2 ? HAY2 : '#f2d47a', { jitter: 0, bevel: 0 }); g.pop(); }
  if (snow) g.box(0, h - 0.02, 0, w * 0.96, 0.13, d * 0.96, C.snow, { taper: 0.14, jitter: 0.02, round: 0.45 });
  g.pop();
}
export function hay(L, p) {
  const g = L.main;
  if (p.v % 3 === 0) { bale(g, -0.02, 0, 0, 2.0, 1.05, 1.2, 0, 1); }
  else if (p.v % 3 === 1) { g.cyl(0, 0, 0, 0.8, 0.8, 0.9, 20, HAY, { jitter: 0.06 }); for (const y of [0.22, 0.62]) g.torus(0, y, 0, 0.805, 0.024, 22, 4, '#a8462e', { jitter: 0 }); g.cyl(0, 0.88, 0, 0.7, 0.76, 0.13, 18, C.snow, { jitter: 0.02 }); }
  else bale(g, 0, 0, 0, 1.2, 0.62, 0.9, 0, 1);
}

export function stables(L, p) {
  const g = L.main, W = BARN_W, D = BARN.d, H = BARN.wallH, M = BARN.mid, F = BARN.loft, E = BARN.eave, fz = D / 2, hsh = (i) => { const v = Math.sin(i * 91.7) * 4375.5; return v - Math.floor(v); };
  // a plank floor strewn with straw
  g.box(0, -0.6, 0, W + 0.4, 0.64, D + 0.2, C.stone, { top: '#b98e5c', jitter: 0.02 });
  for (let i = 0; i < 40; i++) { g.pushT((hsh(i) - 0.5) * (W - 1), 0.045, (hsh(i + 50) - 0.5) * (D - 0.8), hsh(i + 9) * 3); g.box(0, 0, 0, 0.5, 0.012, 0.05, i % 2 ? HAY : '#f2d47a', { jitter: 0, bevel: 0 }); g.pop(); }
  g.box(0, 0, -fz - 0.02, W, H + 0.7, 0.1, REDD, { jitter: 0, bevel: 0 }); g.box(0, H, -fz - 0.02, M * 2, F + E - 0.02 - H, 0.1, REDD, { jitter: 0, bevel: 0 }); // (nothing shows between the boards)
  // back and end walls: red boards, cream trim
  const boards = (x0, x1, z, y0, y1, ry = 0) => { const n = Math.max(1, Math.round((x1 - x0) / 0.62)), s = (x1 - x0) / n; for (let i = 0; i < n; i++) g.box(x0 + s * (i + 0.5), y0, z, s - 0.03, y1 - y0, 0.24, i % 2 ? RED : '#c23a44', { jitter: 0.03, bevel: 0 }); void ry; };
  boards(-W / 2, W / 2, -fz, 0, H + 0.75);
  for (const s of [-1, 1]) {
    g.pushT(s * W / 2, 0, 0, Math.PI / 2); { const n = 7, st = D / n; g.box(0, 0, 0, D, H, 0.1, REDD, { jitter: 0, bevel: 0 }); for (let i = 0; i < n; i++) g.box(-D / 2 + st * (i + 0.5), 0, 0, st - 0.03, H + 0.05 + 0.66 * ((i + 0.5) / n), 0.24, i % 2 ? RED : '#c23a44', { jitter: 0.03, bevel: 0 }); } g.pop(); // (taller towards the back)
    for (const z of [-fz, fz]) g.box(s * W / 2, 0, z, 0.32, H + (z < 0 ? 0.75 : 0.05), 0.32, TRIM, { jitter: 0 });
  }
  // between the stalls: low boards with a rounded rail, posts holding up the front beam
  for (const s of [-1, 1]) for (let i = 1; i < 4; i++) {
    const x = s * (M + i * BARN.stall);
    for (let k = 0; k < 3; k++) g.box(x, 0.08 + k * 0.38, -0.3, 0.1, 0.34, D - 0.9, k % 2 ? PLANK : PLANKD, { jitter: 0.04, bevel: 0 });
    for (const z of [-0.3 - (D - 0.9) / 2 + 0.08, -0.3, -0.3 + (D - 0.9) / 2 - 0.08]) g.box(x, 0, z, 0.15, 1.24, 0.12, PLANKD, { jitter: 0.02 }); // (uprights the boards are nailed to)
    g.pushT(x, 1.25, -0.3, 0, Math.PI / 2); g.cyl(0, -(D - 0.8) / 2, 0, 0.075, 0.075, D - 0.8, 8, TRIM, { jitter: 0 }); g.pop();
    g.box(x, 0, fz - 0.06, 0.2, H, 0.2, TRIM, { jitter: 0.01 });
  }
  // the lean-to roofs either side: dark boards under a fat blanket of snow
  for (const s of [-1, 1]) {
    const cx = s * (M + 2 * BARN.stall), w = 4 * BARN.stall + 0.34, len = D + 1.1, a = Math.atan2(0.75, len);
    g.box(cx, H - 0.24, fz - 0.06, w, 0.26, 0.24, TRIM, { jitter: 0.01 });
    g.pushT(cx, H + 0.625, 0.1, 0, a);
    g.box(0, -0.34, 0, w + 0.1, 0.16, len / Math.cos(a), PLANKD, { jitter: 0.02 });
    g.box(0, -0.2, 0, w + 0.02, 0.2, len / Math.cos(a) + 0.12, C.snow, { jitter: 0.015, taper: 0.03, round: 0.4 });
    g.pop();
    for (let i = 0; i < 15; i++) { const x = cx - w / 2 + 0.3 + i * ((w - 0.6) / 14), l = 0.14 + hsh(i * 3 + s) * 0.34; g.cyl(x, H - 0.02 - l, fz + 0.62, 0.045, 0, l, 5, C.iceLight, { jitter: 0 }); }
  }
  // the middle: Pip's stall, and over it the hay loft, open at the front with a little porch
  for (const s of [-1, 1]) { g.box(s * M, 0, 0, 0.24, F + E, D, RED, { jitter: 0.03 }); g.box(s * M, 0, fz, 0.3, F + E, 0.3, TRIM, { jitter: 0 }); }
  boards(-M, M, -fz, H + 0.75, F + E + 0.02);
  g.box(0, F - 0.24, BARN.porch / 2, M * 2 + 0.24, 0.24, D + BARN.porch, PLANK, { top: '#b98e5c', jitter: 0.02 });
  g.box(0, F - 0.3, fz + BARN.porch - 0.05, M * 2 + 0.34, 0.3, 0.16, TRIM, { jitter: 0 });
  for (const s of [-1, 1]) { g.pushT(s * (M - 0.05), F - 0.28, fz + 0.05, 0, 0.72); g.box(0, -0.75, 0.0, 0.14, 1.0, 0.14, TRIM, { jitter: 0 }); g.pop(); }
  // its steep roof, snow on top, the ridge beam sticking out with a pulley and a star
  g.pushT(0, F + E, 0.32, Math.PI / 2); g.roof(0, 0, 0, D + 1.4, M * 2 + 1.1, 1.75, PLANKD, { side: RED }); g.roof(0, 0.19, 0, D + 1.6, M * 2 + 1.24, 1.84, C.snow, { side: TRIM }); g.pop();
  g.box(0, F + E - 0.06, fz + 0.99, M * 2 + 0.5, 0.2, 0.1, TRIM, { jitter: 0 });
  g.box(0, F + 3.8, fz + 1.0, 0.16, 0.16, 1.1, PLANKD, { jitter: 0 }); g.cyl(0, F + 3.56, fz + 1.44, 0.025, 0.025, 0.26, 6, C.iron, { jitter: 0, bevel: 0 }); g.pushT(-0.04, F + 3.6, fz + 1.44, 0, 0, -Math.PI / 2); g.cyl(0, 0, 0, 0.12, 0.12, 0.08, 14, C.iron, { jitter: 0 }); g.pop();
  g.pushT(0, F + 4.78, 0.5); g.cyl(0, -0.3, 0, 0.03, 0.04, 1.2, 6, C.iron, { jitter: 0 }); for (let i = 0; i < 5; i++) { g.pushT(0, 0.9, 0, 0, 0, (i / 5) * TAU); g.cone(0, 0.08, 0, 0.13, 0.34, 4, C.gold, { e: EMIT.WINDOW, jitter: 0 }); g.pop(); } g.sphere(0, 0.9, 0, 0.17, C.gold, { detail: 1, e: EMIT.WINDOW, jitter: 0 }); g.pop();
  // (the gables again, from the inside)
  g.tri([-M - 0.5, F + E - 0.05, -fz + 0.08], [M + 0.5, F + E - 0.05, -fz + 0.08], [0, F + E + 1.72, -fz + 0.08], hexToRgb('#9c2430')); g.tri([M + 0.5, F + E - 0.05, fz + 0.9], [-M - 0.5, F + E - 0.05, fz + 0.9], [0, F + E + 1.72, fz + 0.9], hexToRgb('#9c2430'));
  // up in the loft: hay, and the window that's been stuck open for a hundred winters, with snow blown in under it
  bale(g, -0.95, F, -1.55, 0.9, 0.6, 1.1, 0.1); bale(g, -0.92, F + 0.6, -1.65, 0.8, 0.52, 0.9, -0.15); bale(g, 0.98, F, -1.7, 0.8, 0.6, 0.9, -0.1); bale(g, 1.02, F, 0.9, 0.7, 0.5, 0.9, 0.2);
  for (let i = 0; i < 4; i++) g.sphere(-0.35 + i * 0.3, F, -1.2 + (i % 2) * 0.35, 0.42, i % 2 ? HAY : '#ecc866', { detail: 1, sy: 0.38, noise: 0.12, cut: 0, jitter: 0.08 });
  g.box(0.1, F + 0.95, -fz + 0.14, 0.86, 0.92, 0.06, TRIM, { jitter: 0 }); g.box(0.1, F + 1.02, -fz + 0.18, 0.7, 0.78, 0.04, '#9fd0ff', { e: EMIT.SKY, jitter: 0, bevel: 0 }); g.box(0.1, F + 1.38, -fz + 0.21, 0.7, 0.05, 0.03, TRIM, { jitter: 0, bevel: 0 });
  g.sphere(0.1, F + 0.0, -fz + 0.42, 0.5, C.snow, { detail: 1, sy: 0.42, sz: 0.6, cut: 0, jitter: 0.02 }); g.box(0.1, F + 0.9, -fz + 0.22, 0.8, 0.1, 0.16, C.snow, { round: 0.4, jitter: 0.02 });
  // each stall: a window at the back, a hay rack, a water bucket, their own colour of blanket over the rail
  for (let i = 0; i < 8; i++) {
    const x = stallX(i), band = ['#e8364f', '#ff8fc0', '#8a4fd8', '#2fa45a', '#ffd23f', '#ff5d7a', '#d8a53a', '#ffc93c'][i], s = i % 2 ? 1 : -1;
    g.box(x, 1.45, -fz + 0.13, 0.9, 0.72, 0.06, TRIM, { jitter: 0 }); g.box(x, 1.51, -fz + 0.17, 0.76, 0.6, 0.04, '#ffd9a0', { e: EMIT.GLASS, jitter: 0, bevel: 0 }); g.box(x, 1.51, -fz + 0.2, 0.05, 0.6, 0.03, TRIM, { jitter: 0, bevel: 0 });
    g.sphere(x + 0.42, 0, -1.62, 0.5, HAY, { detail: 1, sy: 0.6, noise: 0.15, cut: 0, jitter: 0.1 });
    g.cyl(x - 0.62, 0, -1.7, 0.2, 0.16, 0.34, 12, '#9aa6ba', { jitter: 0 }); g.cyl(x - 0.62, 0.3, -1.7, 0.17, 0.17, 0.02, 12, '#6fc0ee', { jitter: 0 });
    const rx = s * (M + (Math.floor(i / 2) + 1) * BARN.stall); if (Math.floor(i / 2) < 3) { g.box(rx, 0.86, 0.75, 0.2, 0.44, 0.62, band, { jitter: 0.01, round: 0.1 }); g.box(rx, 0.84, 0.75, 0.214, 0.07, 0.63, C.gold, { jitter: 0, bevel: 0 }); }
  }
  // Pip's stall: patched-up boards where he's gone through them, and a very large pile of straw
  g.sphere(0, 0, -1.2, 1.1, HAY, { detail: 2, sy: 0.4, noise: 0.1, cut: 0, jitter: 0.08 });
  for (const [x, y, r] of [[-0.6, 1.6, 0.5], [0.5, 1.2, -0.4], [0.1, 2.1, 0.15]]) { g.pushT(x, y, -fz + 0.135, 0, 0, r); g.box(0, 0, 0, 0.95, 0.17, 0.05, '#d9b98a', { jitter: 0.04, bevel: 0 }); g.pop(); }
  // a garland along the front with fairy lights, a lantern on every other post
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
    const x0 = s * (M + i * BARN.stall), x1 = s * (M + (i + 1) * BARN.stall);
    const yy = (u) => H - 0.3 - Math.sin(u * Math.PI) * 0.2; for (let k = 0; k < 10; k++) cord(g, x0 + (x1 - x0) * k / 10, yy(k / 10), fz + 0.1, x0 + (x1 - x0) * (k + 1) / 10, yy((k + 1) / 10), fz + 0.1, 0.035, '#2a6a40');
    for (let k = 0; k <= 10; k++) { const u = k / 10, x = x0 + (x1 - x0) * u, y = H - 0.3 - Math.sin(u * Math.PI) * 0.2; g.sphere(x, y, fz + 0.1, 0.085, k % 2 ? '#2f7d4a' : '#3a9058', { detail: 0, noise: 0.25, jitter: 0.06 }); if (k % 3 === 1) g.sphere(x, y - 0.09, fz + 0.16, 0.04, LIGHTS[(k + i) % 4], { detail: 0, e: EMIT.TWINKLE, jitter: 0 }); }
    if (i % 2 === 1) { g.box(x1, 1.7, fz + 0.28, 0.025, 0.05, 0.025, C.iron, { jitter: 0, bevel: 0 }); g.box(x1, 1.72, fz + 0.16, 0.05, 0.05, 0.3, C.iron, { jitter: 0, bevel: 0 }); g.box(x1, 1.38, fz + 0.28, 0.17, 0.26, 0.17, '#ffd68a', { e: EMIT.GLOW, jitter: 0 }); g.box(x1, 1.635, fz + 0.28, 0.22, 0.07, 0.22, C.iron, { jitter: 0 }); }
  }
  // a wreath on the loft's gable
  for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU; g.sphere(Math.sin(a) * 0.36, F + 3.1 + Math.cos(a) * 0.36, fz + 1.1, 0.13, i % 2 ? '#2f7d4a' : '#3a9058', { detail: 0, noise: 0.25, jitter: 0.05 }); if (i % 3 === 0) g.sphere(Math.sin(a) * 0.36, F + 3.1 + Math.cos(a) * 0.36, fz + 1.22, 0.045, LIGHTS[(i / 3) % 4 | 0], { detail: 0, e: EMIT.TWINKLE, jitter: 0 }); }
  for (const s of [-1, 1]) { g.pushT(s * 0.11, F + 2.76, fz + 1.18, 0, 0, s * 0.5); g.box(0, -0.08, 0, 0.17, 0.16, 0.05, C.red, { jitter: 0, round: 0.2 }); g.pop(); }
}
// the name boards along the front (the words are painted on by HerdView)
export const NAMEPLATES = [...DEER.map((d, i) => ({ text: d.name, x: stallX(i), y: BARN.wallH - 0.38 })), { text: 'Pip', x: 0, y: BARN.loft - 0.62 }];

// Cupid's oven, out in the Hamlet's square: a brick dome with a fire inside and a tray of dough on the side
export function oven(L) {
  const g = L.main;
  g.cyl(0, -0.3, 0, 1.35, 1.45, 0.95, 18, '#b06a4a', { jitter: 0.08, top: '#d9b08a' });
  g.sphere(0, 0.62, -0.05, 1.18, '#c67c56', { detail: 2, sy: 0.98, cut: 0, jitter: 0.07 });
  for (let i = 0; i < 9; i++) { const a = -1.1 + (i / 8) * 2.2; g.pushT(Math.sin(a) * 0.62, 0.66 + Math.cos(a) * 0.62, 1.0, 0, 0, -a); g.box(0, 0, 0, 0.2, 0.2, 0.34, i % 2 ? '#8f4e34' : '#a55c3e', { jitter: 0.05 }); g.pop(); }
  g.box(0, 0.62, 0.86, 1.02, 0.62, 0.3, '#3a1c14', { jitter: 0, bevel: 0 }); g.sphere(0, 0.72, 0.9, 0.4, '#ff9a3d', { detail: 1, sy: 0.7, sz: 0.4, e: EMIT.GLOW, jitter: 0 });
  g.box(0, 0.55, 1.2, 1.5, 0.1, 0.5, '#d9b08a', { jitter: 0.02 });
  g.cyl(0.35, 1.5, -0.45, 0.2, 0.24, 1.2, 10, '#a55c3e', { jitter: 0.06 }); g.cyl(0.35, 2.66, -0.45, 0.28, 0.26, 0.12, 10, C.snow, { jitter: 0.02 });
  g.sphere(0, 1.66, -0.3, 0.8, C.snow, { detail: 1, sy: 0.3, cut: 0, jitter: 0.02 });
  // a table with dough hearts waiting their turn
  g.pushT(1.9, 0, 0.55, -0.2); g.box(0, 0.72, 0, 1.3, 0.09, 0.8, C.woodLight, { jitter: 0.02 }); for (const x of [-0.55, 0.55]) for (const z of [-0.3, 0.3]) g.box(x, 0, z, 0.09, 0.72, 0.09, C.wood, { jitter: 0 });
  g.box(0, 0.81, 0, 1.1, 0.03, 0.62, '#aab4c4', { jitter: 0, bevel: 0 }); for (let i = 0; i < 6; i++) for (const s of [-1, 1]) g.sphere(-0.36 + (i % 3) * 0.36 + s * 0.045, 0.85, -0.14 + Math.floor(i / 3) * 0.28, 0.08, '#e6b07a', { detail: 1, sy: 0.35, jitter: 0 }); g.pop();
}
// one of Vixen's bushes: a round snowy holly bush (the antlers sticking out of one are Vixen's own)
export function buildBush(g) {
  const cs = ['#2f7d4a', '#286b40', '#3a9058'];
  for (let i = 0; i < 9; i++) { const a = i * 2.4, r = i ? 0.55 : 0; g.sphere(Math.cos(a) * r, 0.42 + (i % 3) * 0.22, Math.sin(a) * r, 0.62, cs[i % 3], { detail: 1, noise: 0.2, jitter: 0.06, sy: 0.92 }); }
  for (let i = 0; i < 5; i++) { const a = i * 2.4 + 0.6, r = i ? 0.4 : 0; g.sphere(Math.cos(a) * r, 1.12 + (i ? 0 : 0.16), Math.sin(a) * r, 0.46, C.snow, { detail: 1, sy: 0.42, jitter: 0.02 }); }
  for (let i = 0; i < 12; i++) { const a = i * 2.4, y = 0.4 + (i % 4) * 0.2; g.sphere(Math.cos(a) * 1.06 * Math.cos((y - 0.5) * 0.8), y, Math.sin(a) * 1.06 * Math.cos((y - 0.5) * 0.8), 0.065, '#e8364f', { detail: 1, jitter: 0 }); }
}
