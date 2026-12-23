// Maple, Bjorn's moose (v0.33): a gentle giant, sculpted like Santa's reindeer. Two pieces, so she can look about: the
// body (legs, harness, the snow that never melts off her back) and the neck and head, drawn round NECK, with her ears
// apart. She faces +z with her hooves at y = 0, and stands about two metres at the shoulder.
import { GB } from '../../engine/geometry.js';
import { SURF, TAU, mixc, sstep, blob, blobZ, maxZ, tube, eye, brow, mouth, lock } from './sculpt.js';

export const NECK = [0, 1.78, 0.66], EAR = [0.2, 0.86, 0.5];
const FUR = '#6a4530', DARK = '#4a2e20', SOCK = '#c2a686', MUZZLE = '#b08d6e', BONE = '#e2c9a2', LEATHER = '#8a4f2c', RED = '#d8453a', CREAM = '#fbf0da';

// foot(x, z): how far the ground under a hoof is above or below her middle (she stands on a hillside); hitch: the same
// for the bar on her sled that the traces are tied to
export function mooseBody(foot = () => 0, hitch = 0) {
  const g = new GB();
  // deep in the chest, a hump over the shoulders, tucked in behind, a rounded rump
  const B = { c: [0, 1.52, -0.08], r: [0.43, 0.46, 0.98], push: (d) => { const f = sstep(-0.05, 0.6, d[2]); return [1 + 0.05 * sstep(0.2, -0.8, d[2]), 1 + 0.2 * f * Math.max(0, d[1]) + 0.1 * f * Math.max(0, -d[1]) - 0.14 * sstep(0.45, 0, Math.abs(d[2] + 0.25)) * sstep(0, -0.8, d[1]), 1]; } };
  blob(g, { ...B, seg: 40, rings: 28, e: SURF.FUR, col: (d) => mixc(mixc(FUR, DARK, 0.6 * sstep(0.35, 0.95, d[1])), '#8f6b4d', 0.6 * sstep(-0.45, -0.9, d[1])) });
  // long legs: a heavy shoulder and haunch, knobbly knees, pale stockings, split hooves
  const leg = (pts, r) => tube(g, pts.map(([x, y, z], i) => [x, y + foot(x, pts[4][2]) * Math.min(1, i / 3), z]), r, { seg: 16, sub: 5, e: SURF.FUR, col: (t) => mixc(FUR, SOCK, sstep(0.42, 0.62, t)), caps: 'round' });
  for (const s of [-1, 1]) {
    leg([[s * 0.25, 1.42, 0.52], [s * 0.255, 1.08, 0.55], [s * 0.25, 0.68, 0.57], [s * 0.25, 0.34, 0.55], [s * 0.25, 0.11, 0.56]], (t) => 0.2 - 0.115 * sstep(0, 0.42, t) + 0.018 * Math.exp(-(((t - 0.52) * 11) ** 2)) - 0.012 * sstep(0.6, 0.8, t) + 0.02 * sstep(0.88, 1, t));
    leg([[s * 0.25, 1.46, -0.62], [s * 0.265, 1.12, -0.6], [s * 0.26, 0.74, -0.74], [s * 0.255, 0.38, -0.74], [s * 0.255, 0.11, -0.7]], (t) => 0.27 - 0.185 * sstep(0, 0.45, t) + 0.018 * Math.exp(-(((t - 0.5) * 11) ** 2)) - 0.01 * sstep(0.6, 0.8, t) + 0.02 * sstep(0.88, 1, t));
    for (const z of [0.58, -0.68]) for (const q of [-1, 1]) blob(g, { c: [s * 0.252 + q * 0.042, 0.055 + foot(s * 0.25, z), z + 0.03], r: [0.05, 0.075, 0.095], seg: 14, rings: 9, col: '#2c2320', e: SURF.GLOSS });
  }
  blob(g, { c: [0, 1.62, -1.03], r: [0.07, 0.13, 0.07], seg: 14, rings: 10, col: DARK, e: SURF.FUR }); // (a stub of a tail)
  // the snow on her back: she stands about so still that it stays
  blob(g, { c: [0, 1.955, -0.32], r: [0.27, 0.07, 0.5], seg: 26, rings: 12, col: '#ffffff', e: SURF.SNOW, push: (d) => 1 + 0.06 * Math.sin(d[0] * 9 + d[2] * 5) });
  // the harness: a padded collar on her chest, a girth strap, and the two long traces back to the sled
  const ring = (z, k, n = 36) => Array.from({ length: n + 1 }, (_, i) => { const a = (i / n) * TAU, q = Math.sqrt(Math.max(0, 1 - ((z + 0.08) / 0.98) ** 2)), f = sstep(-0.05, 0.6, (z + 0.08) / 0.98), c = Math.cos(a); return [Math.sin(a) * 0.43 * q * k, 1.52 + c * 0.46 * q * k * (1 + (c > 0 ? 0.2 * f * c * q : -0.1 * f * c * q)), z]; });
  tube(g, ring(0.12, 1.02), 0.04, { seg: 8, raw: true, col: LEATHER, e: SURF.BASE, caps: 'none', sx: 0.6 });
  tube(g, ring(0.5, 1.03), 0.065, { seg: 10, raw: true, col: mixc(LEATHER, '#3a1c0c', 0.3), e: SURF.BASE, caps: 'none' });
  for (const s of [-1, 1]) {
    tube(g, [[s * 0.37, 1.5, 0.5], [s * 0.46, 1.46, 0.12], [s * 0.485, 1.32, -0.5], [s * 0.51, 1.0 + hitch * 0.45, -1.05], [s * 0.54, 0.56 + hitch, -1.52]], 0.026, { seg: 7, sub: 5, col: LEATHER, e: SURF.BASE });
    blob(g, { c: [s * 0.462, 1.46, 0.12], r: [0.03, 0.055, 0.055], seg: 12, rings: 8, col: '#e8b53c', e: SURF.GLOSS });
  }
  for (const a of [-0.9, 0.9]) { const q = ring(0.12, 1.1)[Math.round(((a + TAU) % TAU) / TAU * 36)]; blob(g, { c: q, r: 0.05, seg: 14, rings: 10, col: '#f0bb3c', e: SURF.GLOSS }); }
  return g;
}

export function mooseHead() {
  const h = new GB();
  // a great thick neck with a shaggy mane, coming forward and up
  tube(h, [[0, -0.22, -0.2], [0, 0.06, 0.04], [0, 0.34, 0.24], [0, 0.6, 0.42]], (t) => 0.36 - 0.15 * t, { seg: 22, sub: 5, e: SURF.FUR, col: (t) => mixc(FUR, DARK, 0.25 * (1 - t)) });
  for (let i = 0; i < 5; i++) lock(h, [[0, 0.42 - i * 0.13, -0.02 - i * 0.05], [(i % 2 ? 0.05 : -0.05), 0.46 - i * 0.13, -0.13 - i * 0.05], [(i % 2 ? 0.07 : -0.07), 0.36 - i * 0.13, -0.2 - i * 0.05]], 0.1, i % 2 ? DARK : FUR, { e: SURF.FUR });
  // the head, and that wonderful long droopy nose
  const S = { c: [0, 0.72, 0.52], r: [0.225, 0.225, 0.25] }, M = { c: [0, 0.6, 0.86], r: [0.175, 0.17, 0.3], push: (d) => [1 + 0.1 * sstep(0.2, 0.9, d[2]), 1 + 0.16 * sstep(0.2, 0.9, d[2]) * Math.max(0, -d[1]), 1] };
  blob(h, { ...S, seg: 34, rings: 24, col: (d) => mixc(FUR, DARK, 0.35 * sstep(0.4, 0.9, d[1])), e: SURF.FUR });
  blob(h, { ...M, seg: 32, rings: 24, col: (d) => mixc(FUR, MUZZLE, sstep(-0.1, 0.55, d[2])), e: SURF.FUR });
  const zs = blobZ(S), zm = maxZ(zs, blobZ(M));
  for (const s of [-1, 1]) {
    blob(h, { c: [s * 0.078, 0.64, 1.125], r: [0.026, 0.034, 0.022], seg: 14, rings: 8, col: '#3a2420', e: SURF.GLOSS });
    const ex = 0.135, ey = 0.79;
    eye(h, s * ex, ey, zs(s * ex, ey) - 0.028, 0.056, { side: s, iris: '#6b3f1e', irisSize: 0.76, pupilSize: 0.4, lidCol: FUR, lidE: SURF.FUR, lash: '#1f120b', lid: 0.98, lower: 0.4, lashes: true });
    brow(h, zs, s * 0.13, 0.885, 0.075, 0.02, DARK, { tilt: -s * 0.22, arch: 0.014 });
  }
  mouth(h, zm, 0, 0.515, 0.075, 0.026, { open: 0.45, inside: '#4a1d14', line: 0.006 });
  // the "bell" under her chin, a tuft between the antlers
  tube(h, [[0, 0.5, 0.62], [0, 0.34, 0.63], [0, 0.2, 0.6]], (t) => 0.085 - 0.045 * t, { seg: 12, sub: 4, col: (t) => mixc(FUR, DARK, t * 0.6), e: SURF.FUR });
  for (let i = -2; i <= 2; i++) lock(h, [[i * 0.05, 0.915, 0.55], [i * 0.07, 1.0, 0.64], [i * 0.08, 0.97, 0.735]], 0.042, i % 2 ? FUR : DARK, { e: SURF.FUR });
  // the antlers: broad shovels, cupped a little, with a row of points along each
  const bone = (t) => mixc(BONE, '#fff7e4', t * 0.6);
  for (const s of [-1, 1]) {
    tube(h, [[s * 0.1, 0.87, 0.46], [s * 0.24, 0.99, 0.43], [s * 0.42, 1.08, 0.41]], (t) => 0.056 + 0.012 * t, { seg: 12, sub: 4, col: () => bone(0.1), e: SURF.BASE });
    const sh = { c: [s * 0.66, 1.22, 0.4], r: [0.3, 0.17, 0.05] };
    h.pushT(...sh.c, s * 0.18, 0.12, s * 0.42); blob(h, { r: sh.r, seg: 30, rings: 16, col: (d) => bone(0.15 + 0.5 * Math.max(0, d[1])), e: SURF.BASE, push: (d) => [1, 1 + 0.18 * d[0] * s, 1], off: (d) => [0, 0, 0.05 * d[0] * d[0]] });
    for (let i = 0; i < 6; i++) { const u = i / 5, a = 2.35 - u * 2.3, x = Math.cos(a) * 0.26 * s, y = Math.sin(a) * 0.14, l = 0.13 + 0.07 * Math.sin(u * 3.1); tube(h, [[x * 0.92, y * 0.8, 0.012], [x + s * Math.cos(a) * l * 0.5, y + l * 0.62, 0.03], [x + s * Math.cos(a) * l * 0.62, y + l, 0.075]], (t) => 0.036 * (1 - 0.82 * t), { seg: 9, sub: 4, col: bone, e: SURF.BASE }); }
    h.pop();
    tube(h, [[s * 0.2, 0.96, 0.44], [s * 0.25, 1.02, 0.6], [s * 0.23, 1.12, 0.7]], (t) => 0.034 * (1 - 0.75 * t), { seg: 9, sub: 4, col: bone, e: SURF.BASE });
  }
  // the scarf Bjorn knitted her: twice round, in stripes, the ends hanging down in front with a fringe
  const wrap = (y, z, rx, rz, tilt, r, k) => { const pts = Array.from({ length: 41 }, (_, i) => { const a = (i / 40) * TAU; return [Math.sin(a) * rx, y - Math.cos(a) * rz * Math.sin(tilt), z + Math.cos(a) * rz * Math.cos(tilt)]; }); tube(h, pts, r, { seg: 12, raw: true, col: (t) => (Math.floor(t * 18 + k) % 2 ? CREAM : RED), e: SURF.FABRIC, caps: 'none' }); };
  wrap(0.16, 0.12, 0.33, 0.33, 0.66, 0.085, 0); wrap(0.29, 0.22, 0.3, 0.3, 0.66, 0.08, 1);
  for (const [x, l, k] of [[-0.09, 0.52, 0], [0.09, 0.42, 1]]) {
    tube(h, [[x, 0.02, 0.4], [x * 1.1, -0.12, 0.47], [x * 1.25, -l, 0.46]], 0.075, { seg: 10, sub: 7, col: (t) => (Math.floor(t * 9 + k) % 2 ? CREAM : RED), e: SURF.FABRIC, sx: 0.4, twist: 0 });
    for (let i = -2; i <= 2; i++) tube(h, [[x * 1.25 + i * 0.026, -l - 0.02, 0.46], [x * 1.25 + i * 0.03, -l - 0.12, 0.465]], 0.013, { seg: 5, col: i % 2 ? CREAM : RED, e: SURF.FABRIC });
  }
  return h;
}
export function mooseEar(s) {
  const g = new GB(); blob(g, { c: [s * 0.13, 0.01, 0], r: [0.155, 0.068, 0.04], seg: 20, rings: 14, e: SURF.FUR, push: (d) => 1 - 0.3 * Math.max(0, d[0] * s) ** 2, col: (d) => mixc(FUR, '#e9b9a4', 0.7 * sstep(0.15, 0.75, d[2]) * sstep(0.95, 0.4, Math.abs(d[0]))) }); return g;
}
