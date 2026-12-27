// The Family Pack's looks (v0.46, shared/content/pack.js): four hats and two pets. Hats are drawn round the hat anchor (the
// crown of the head is a little below y = 0) for a head of radius about 0.25, like the ones in hats.js; pets stand on y = 0
// and look along +Z.
import { EMIT, GQ, withQuality } from '../../engine/geometry.js';
import { SURF, TAU, mixc, blob, blobZ, latheS, tube, eye, mouth, ringPts, lowRes } from './sculpt.js';

const GINGER = '#bd7434', BAKED = '#8f4f22', ICING = '#fffaf2', SWEETS = ['#ff5d7a', '#ffc73a', '#5fd68a', '#58b8ff', '#c78bff'];
const sweet = (g, x, y, z, r, i, o = {}) => blob(g, { c: [x, y, z], r: [r, r * 1.05, r], seg: r > 0.024 ? 14 : 9, rings: r > 0.024 ? 9 : 6, col: (d) => mixc(SWEETS[((i % 5) + 5) % 5], '#ffffff', Math.max(0, d[1]) * 0.28), e: SURF.GLOSS, ...o });
// a wiggly line of icing through some points
const pipe = (g, pts, r = 0.011, o = {}) => tube(g, pts, r, { seg: 7, col: ICING, e: SURF.GLOSS, ...o });
// a candy cane post, from y0 up to y1, with a crook towards dx
function cane(g, x, z, y0, y1, r, dx) {
  const R = r * 2.6, pts = [[x, y0, z], [x, (y0 + y1) / 2, z], [x, y1 - R, z], [x + dx * R * 0.3, y1 - R * 0.28, z], [x + dx * R, y1, z], [x + dx * R * 1.72, y1 - R * 0.3, z], [x + dx * R * 1.95, y1 - R * 1.1, z]];
  tube(g, pts, r, { seg: 8, sub: 4, col: (t, a) => (Math.sin(t * 34 + a) > 0 ? '#ff4d63' : '#ffffff'), e: SURF.GLOSS });
}

// A whole gingerbread house, on its own cookie. The lights are on. Somebody very small is in.
function houseHat(g) {
  latheS(g, [[0, 0.05], [0.14, 0.045], [0.22, 0.01], [0.252, -0.04], [0.258, -0.1]], { seg: 28, col: BAKED, e: SURF.FABRIC }); // (the cap it's sewn to)
  latheS(g, [[0, 0.078], [0.2, 0.078], [0.315, 0.066], [0.335, 0.045], [0.315, 0.022], [0.2, 0.014], [0, 0.014]], { seg: 42, sub: 2, col: (t, a) => mixc(GINGER, BAKED, 0.12 + 0.1 * Math.sin(a * 7)), e: SURF.BASE, wave: (a, t) => [0.01 * Math.sin(a * 14) * Math.sin(t * Math.PI), 0] });
  latheS(g, [[0, 0.09], [0.2, 0.09], [0.272, 0.084], [0.286, 0.072], [0.28, 0.066]], { seg: 42, sub: 2, col: ICING, e: SURF.GLOSS, wave: (a, t) => [0.017 * Math.sin(a * 9 + 0.8) * t, 0] }); // a garden of icing snow
  for (let i = 0; i < 12; i++) { const a = (i + 0.5) / 12 * TAU; if (Math.abs(Math.sin(a / 2)) > 0.2) sweet(g, Math.sin(a) * 0.294, 0.082, Math.cos(a) * 0.294, 0.021, i); }
  // walls, both gables, and the roof
  const W = 0.29, D = 0.23, y0 = 0.08, H = 0.15, top = 0.15, wall = '#c98040';
  g.box(0, y0, 0, W, H, D, wall, { jitter: 0, bevel: 0 });
  for (const s of [-1, 1]) { const z = s * D / 2, a = [-W / 2, y0 + H, z], b = [W / 2, y0 + H, z], c = [0, y0 + H + top, z], q = mixc(wall, '#ffffff', 0.04); s > 0 ? g.tri(a, b, c, q) : g.tri(b, a, c, q); }
  const L = Math.hypot(W / 2, top) + 0.055, ang = Math.atan2(top, W / 2);
  for (const s of [-1, 1]) {
    g.pushT(s * W / 4, y0 + H + top / 2 + 0.012, 0, 0, 0, -s * ang);
    g.box(s * 0.018, -0.004, 0, L, 0.024, D + 0.075, BAKED, { jitter: 0, bevel: 0 });
    g.box(s * 0.013, 0.02, 0, L - 0.012, 0.022, D + 0.06, ICING, { round: 0.45, jitter: 0, e: SURF.GLOSS });
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) sweet(g, s * (-0.055 + i * 0.062), 0.044, (j - 1) * 0.083 + (i % 2) * 0.012, 0.0165, i * 2 + j + (s > 0 ? 1 : 0));
    g.pop();
    // icing that ran down and set, along both eaves
    const ex = s * (W / 2 + 0.042), ey = y0 + H - 0.018; for (let i = 0; i < 7; i++) { const z = (i - 3) * 0.044, l = 0.022 + ((i * 5) % 3) * 0.011; tube(g, [[ex, ey + 0.012, z], [ex, ey - l * 0.4, z], [ex, ey - l, z]], (t) => 0.0135 - 0.004 * t, { seg: 6, sub: 1, col: ICING, e: SURF.GLOSS, caps: 'end' }); }
  }
  for (let i = 0; i < 5; i++) sweet(g, 0, y0 + H + top + 0.046, (i - 2) * 0.062, 0.022, i + 1); // the ridge
  // the front: icing along the gable, a door with a sugar knob, two lit windows, a round one above
  const f = D / 2 + 0.006;
  for (const s of [-1, 1]) pipe(g, [[0, y0 + H + top - 0.03, f], [s * 0.075, y0 + H + top * 0.42, f], [s * 0.138, y0 + H + 0.002, f]], 0.0085);
  g.box(0, y0, f, 0.082, 0.118, 0.014, '#7c3f1a', { jitter: 0, bevel: 0 }); pipe(g, [[-0.05, y0 + 0.004, f + 0.006], [-0.05, y0 + 0.09, f + 0.006], [-0.03, y0 + 0.124, f + 0.006], [0, y0 + 0.134, f + 0.006], [0.03, y0 + 0.124, f + 0.006], [0.05, y0 + 0.09, f + 0.006], [0.05, y0 + 0.004, f + 0.006]], 0.0085); sweet(g, 0.024, y0 + 0.055, f + 0.012, 0.009, 1);
  const glow = (x, y, z, w, h, ry) => { g.pushT(x, y, z, ry); g.box(0, 0, 0, w, h, 0.012, '#ffd977', { jitter: 0, bevel: 0, e: EMIT.WINDOW }); for (const [X, Y, sx, sy] of [[0, -0.006, w + 0.02, 0.012], [0, h - 0.005, w + 0.02, 0.012], [-w / 2, 0, 0.011, h], [w / 2, 0, 0.011, h], [0, 0, 0.007, h], [0, h / 2 - 0.003, w, 0.007]]) g.box(X, Y, 0.004, sx, sy, 0.014, ICING, { jitter: 0, bevel: 0 }); g.pop(); };
  for (const s of [-1, 1]) { glow(s * 0.099, y0 + 0.052, f, 0.052, 0.056, 0); glow(s * (W / 2 + 0.006), y0 + 0.05, 0, 0.09, 0.06, s * Math.PI / 2); } glow(0, y0 + 0.05, -f, 0.09, 0.06, Math.PI);
  blob(g, { c: [0, y0 + H + 0.052, f - 0.004], r: [0.027, 0.027, 0.012], seg: 14, rings: 8, col: '#ffd977', e: EMIT.WINDOW }); pipe(g, Array.from({ length: 13 }, (_, i) => { const a = i / 12 * TAU; return [Math.cos(a) * 0.031, y0 + H + 0.052 + Math.sin(a) * 0.031, f + 0.004]; }), 0.0065, { caps: 'none', sub: 1 });
  // a chimney, with its own snow
  g.box(0.083, y0 + H + 0.03, -0.055, 0.052, 0.15, 0.052, '#a55c2a', { jitter: 0, bevel: 0 }); g.box(0.083, y0 + H + 0.17, -0.055, 0.07, 0.03, 0.07, ICING, { round: 0.45, jitter: 0, e: SURF.GLOSS });
  for (const s of [-1, 1]) cane(g, s * 0.075, f + 0.07, 0.074, 0.215, 0.0115, -s);
}

// Hot cocoa, to go. Extra marshmallows, whipped cream, and it hasn't spilled once.
function mugHat(g) {
  const red = '#e2374c', rim = '#fff4e4';
  latheS(g, [[0, 0.03], [0.17, 0.02], [0.235, -0.015], [0.262, -0.06], [0.262, -0.1]], { seg: 28, col: '#b22a40', e: SURF.FABRIC });
  latheS(g, [[0.12, 0.012], [0.2, 0.03], [0.3, 0.05], [0.352, 0.076], [0.358, 0.088], [0.346, 0.092], [0.29, 0.07], [0.2, 0.056], [0.1, 0.054]], { seg: 40, col: (t) => (t > 0.36 && t < 0.62 ? '#ffc93c' : rim), e: SURF.GLOSS }); // the saucer, with a gold edge
  g.pushT(0, 0.05, 0, 0, 0, -0.07);
  latheS(g, [[0.14, 0], [0.19, 0.012], [0.205, 0.05], [0.207, 0.16], [0.212, 0.272], [0.219, 0.29], [0.212, 0.302], [0.198, 0.296], [0.193, 0.262]], { seg: 40, col: (t) => (t > 0.66 ? rim : mixc(red, '#a81e38', (1 - t) * 0.3)), e: SURF.GLOSS });
  tube(g, [[0.2, 0.235, 0], [0.275, 0.245, 0], [0.325, 0.19, 0], [0.31, 0.115, 0], [0.255, 0.075, 0], [0.2, 0.082, 0]], 0.023, { seg: 12, sub: 5, col: red, e: SURF.GLOSS, caps: 'none' });
  latheS(g, [[0, 0.276], [0.13, 0.276], [0.2, 0.27]], { seg: 28, col: (t) => mixc('#8a5030', '#6b3a20', t), e: SURF.GLOSS }); // the cocoa
  // whipped cream, going round and up
  const cr = []; for (let i = 0; i <= 34; i++) { const t = i / 34, a = t * TAU * 2.6, r = 0.115 * (1 - t) ** 0.75; cr.push([Math.sin(a) * r - 0.015, 0.292 + t * 0.12, Math.cos(a) * r - 0.02]); }
  blob(g, { c: [-0.015, 0.29, -0.02], r: [0.11, 0.085, 0.11], seg: 20, rings: 12, col: ICING, e: SURF.SKIN }); tube(g, cr, (t) => 0.043 * (1 - t) ** 0.55 + 0.007, { seg: 10, sub: 1, col: ICING, e: SURF.SKIN });
  for (const [x, z, r, i] of [[0.115, 0.085, 0.4, 0], [-0.1, 0.125, 1.1, 1], [0.045, 0.148, 2.2, 2], [-0.158, 0.02, 0.2, 3], [0.09, -0.12, 0.9, 4]]) { g.pushT(x, 0.29 + (i % 2) * 0.012, z, r, 0.3 - (i % 3) * 0.3, 0.25); g.cyl(0, -0.02, 0, 0.033, 0.033, 0.048, 14, i % 2 ? '#ffd3de' : '#ffffff', { jitter: 0, smooth: true, bevel: 0 }); g.pop(); }
  g.pushT(-0.075, 0.27, -0.075, 0.9, -0.2, 0.18); cane(g, 0, 0, 0, 0.28, 0.0155, -1); g.pop();
  // chocolate sprinkles, and a snowflake on the front
  if (!lowRes()) for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 0.03 + (i % 4) * 0.02; g.pushT(Math.sin(a) * r - 0.015, 0.4 - r * 0.62, Math.cos(a) * r - 0.02, a * 1.7, 0.4); g.box(0, 0, 0, 0.026, 0.007, 0.007, SWEETS[i % 5], { jitter: 0, bevel: 0 }); g.pop(); }
  for (let k = 0; k < 3; k++) { const a = k * Math.PI / 3, p = (s, r) => { const x = Math.cos(a) * r * s, y = 0.14 + Math.sin(a) * r * s; return [x, y, Math.sqrt(0.211 ** 2 - x * x)]; }; tube(g, [p(-1, 0.066), p(-1, 0.03), p(1, 0.03), p(1, 0.066)], 0.0075, { seg: 6, col: '#ffffff', e: SURF.GLOSS }); for (const s of [-1, 1]) { const [x, y, z] = p(s, 0.044); for (const q of [-1, 1]) { const b = a + (s < 0 ? Math.PI : 0) + q * 0.95, X = x + Math.cos(b) * 0.024, Y = y + Math.sin(b) * 0.024; tube(g, [[x, y, z], [X, Y, Math.sqrt(0.211 ** 2 - X * X)]], 0.0058, { seg: 5, sub: 1, col: '#ffffff', e: SURF.GLOSS }); } } }
  g.pop();
}

// The 4:15 to the Great Tree, now calling at every ear.
function trainHat(g) {
  const felt = '#24427c', dk = '#1b3260';
  latheS(g, [[0, 0.115], [0.09, 0.112], [0.16, 0.088], [0.212, 0.03], [0.232, -0.05], [0.236, -0.1]], { seg: 32, col: (t) => mixc(felt, dk, t * 0.35), e: SURF.FABRIC });
  latheS(g, [[0.225, -0.022], [0.3, -0.03], [0.385, -0.022], [0.398, -0.034], [0.385, -0.052], [0.3, -0.06], [0.225, -0.056]], { seg: 44, col: felt, e: SURF.FABRIC });
  // the line: sleepers and two brass rails, on a bed of snow
  latheS(g, [[0.232, -0.03], [0.255, -0.012], [0.3, -0.004], [0.35, -0.006], [0.372, -0.016], [0.379, -0.036]], { seg: 44, col: '#eef5ff', e: SURF.BASE });
  if (!lowRes()) for (let i = 0; i < 26; i++) { const a = i / 26 * TAU; g.pushT(Math.sin(a) * 0.312, -0.009, Math.cos(a) * 0.312, a); g.box(0, -0.004, 0, 0.018, 0.014, 0.088, '#8a5a3c', { jitter: 0.03, bevel: 0 }); g.pop(); }
  for (const r of [0.288, 0.337]) g.torus(0, 0.006, 0, r, 0.0055, 44, 5, '#ffcf5a', { jitter: 0, e: SURF.GLOSS });
  const at = (a, f) => { g.pushT(Math.sin(a) * 0.3125, 0.01, Math.cos(a) * 0.3125, a + Math.PI / 2); f(); g.pop(); }; // (inside f: +z is the way it's going, x is across)
  const wheels = (zs) => { for (const z of zs) for (const s of [-1, 1]) { g.pushT(s * 0.036, 0.017, z, 0, 0, Math.PI / 2); g.cyl(0, -0.005, 0, 0.017, 0.017, 0.01, 12, '#ffcf5a', { jitter: 0, bevel: 0, smooth: true }); g.pop(); } };
  at(0.3, () => { // the engine
    wheels([-0.04, 0, 0.04]); g.box(0, 0.016, 0, 0.062, 0.02, 0.135, '#1c2238', { jitter: 0, bevel: 0 });
    tube(g, [[0, 0.064, -0.01], [0, 0.064, 0.03], [0, 0.064, 0.064]], 0.03, { seg: 14, col: (t) => (t > 0.93 ? '#1c2238' : '#e2374c'), e: SURF.GLOSS }); for (const z of [0.005, 0.045]) tube(g, Array.from({ length: 13 }, (_, i) => [Math.cos(i / 12 * TAU) * 0.031, 0.064 + Math.sin(i / 12 * TAU) * 0.031, z]), 0.0035, { seg: 5, sub: 1, col: '#ffcf5a', e: SURF.GLOSS, caps: 'none' });
    g.box(0, 0.03, -0.045, 0.07, 0.088, 0.05, '#2f9b5b', { jitter: 0, bevel: 0 }); g.box(0, 0.118, -0.045, 0.084, 0.013, 0.066, '#1c2238', { jitter: 0, bevel: 0 }); for (const s of [-1, 1]) g.box(s * 0.0355, 0.075, -0.045, 0.004, 0.028, 0.028, '#ffe08a', { jitter: 0, bevel: 0, e: EMIT.WINDOW });
    latheS(g, [[0.009, 0.085], [0.0105, 0.12], [0.021, 0.143], [0.021, 0.15], [0, 0.151]], { c: [0, 0, 0.042], seg: 14, col: '#ffcf5a', e: SURF.GLOSS }); blob(g, { c: [0, 0.098, 0.012], r: 0.011, seg: 10, rings: 8, col: '#ffcf5a', e: SURF.GLOSS }); blob(g, { c: [0, 0.078, 0.096], r: [0.012, 0.012, 0.009], seg: 10, rings: 8, col: '#fff6c8', e: EMIT.GLOW });
    for (const [x, y, z, r] of [[0.004, 0.176, 0.03, 0.02], [-0.008, 0.205, 0.004, 0.027], [0.008, 0.238, -0.032, 0.034]]) blob(g, { c: [x, y, z], r, seg: 12, rings: 8, col: '#ffffff', e: SURF.FUR }); // puff, puff, puff
  });
  const truck = (a, col, load) => at(a, () => { wheels([-0.03, 0.03]); g.box(0, 0.017, 0, 0.066, 0.016, 0.1, '#1c2238', { jitter: 0, bevel: 0 }); g.box(0, 0.03, 0, 0.07, 0.036, 0.096, col, { jitter: 0, bevel: 0 }); g.box(0, 0.063, 0, 0.076, 0.007, 0.102, '#fff4e2', { jitter: 0, bevel: 0 }); g.box(0, 0.022, 0.066, 0.01, 0.007, 0.045, '#1c2238', { jitter: 0, bevel: 0 }); load(); });
  truck(-0.12, '#ffb03a', () => { for (const [x, z, c, r] of [[-0.012, 0.022, '#e2374c', '#ffffff'], [0.012, -0.022, '#3d9bff', '#ffd23f']]) { g.box(x, 0.068, z, 0.036, 0.034, 0.034, c, { jitter: 0, bevel: 0 }); g.box(x, 0.0675, z, 0.038, 0.036, 0.008, r, { jitter: 0, bevel: 0 }); g.box(x, 0.0675, z, 0.008, 0.036, 0.036, r, { jitter: 0, bevel: 0 }); } });
  truck(-0.53, '#58b8ff', () => { for (let i = 0; i < 6; i++) sweet(g, (i % 2 ? 1 : -1) * 0.017, 0.076 + (i > 3 ? 0.012 : 0), (Math.floor(i / 2) - 1) * 0.03, 0.0175, i); });
  truck(-0.94, '#c78bff', () => { g.pushT(0, 0.066, 0); g.cone(0, 0.0, 0, 0.034, 0.062, 10, '#2f9b5b', { jitter: 0, smooth: true }); g.cone(0, 0.03, 0, 0.026, 0.052, 10, '#37b56b', { jitter: 0, smooth: true }); g.pop(); });
  // a tree on top, for it to go round
  g.cyl(0, 0.1, 0, 0.022, 0.028, 0.05, 8, '#8a5a3c', { jitter: 0, bevel: 0 });
  for (let i = 0; i < 3; i++) { const y = 0.14 + i * 0.075, r = 0.12 - i * 0.03; latheS(g, [[0, 0.115 - i * 0.008], [r * 0.5, 0.05], [r, 0], [r * 0.9, -0.012], [r * 0.3, 0]], { c: [0, y, 0], seg: 24, col: (t) => mixc('#eaf7ff', '#2f9b5b', Math.min(1, t * 2.6)), e: SURF.FABRIC, wave: (a, t) => [0.008 * Math.sin(a * 8 + i) * t, -0.008 * Math.cos(a * 8 + i) * t] }); }
  for (let i = 0; i < 11; i++) { const t = i / 11, a = i * 2.05, y = 0.142 + t * 0.19, r = 0.122 - t * 0.088 - ((i * 7) % 3) * 0.004; blob(g, { c: [Math.sin(a) * r, y, Math.cos(a) * r], r: 0.0125, seg: 8, rings: 6, col: SWEETS[i % 5], e: EMIT.GLOW }); }
  blob(g, { c: [0, 0.41, 0], r: [0.033, 0.033, 0.018], seg: 20, rings: 12, col: '#ffd23f', e: EMIT.GLOW, push: (d) => 0.72 + 0.42 * Math.max(0, Math.cos(Math.atan2(d[0], d[1]) * 5)) });
}

// A toy drum with a peak on the front and a plume on top. Walking anywhere in it counts as a parade.
function drumHat(g) {
  const red = '#d5283f', gold = '#ffc93c', y0 = 0.0, H = 0.27, R = (t) => 0.262 + 0.022 * t;
  latheS(g, [[0.25, y0 - 0.1], [R(0), y0], [R(0.5), y0 + H / 2], [R(1), y0 + H], [0.24, y0 + H + 0.004]], { seg: 40, col: (t) => mixc(red, '#9c1830', (1 - t) * 0.25), e: SURF.GLOSS });
  for (const [y, k] of [[y0 - 0.012, 0], [y0 + H, 1]]) latheS(g, [[R(k) - 0.012, -0.028], [R(k) + 0.012, -0.026], [R(k) + 0.02, 0], [R(k) + 0.012, 0.026], [R(k) - 0.014, 0.028]], { c: [0, y, 0], seg: 40, col: gold, e: SURF.GLOSS });
  latheS(g, [[0, y0 + H + 0.022], [0.2, y0 + H + 0.018], [0.274, y0 + H + 0.008]], { seg: 32, col: (t) => mixc('#fff8ea', '#f1dfc0', t), e: SURF.SKIN });
  // the cords, up and down all the way round, and the leather lugs that tighten them
  const n = 9, P = []; for (let i = 0; i <= n * 2; i++) { const a = i / (n * 2) * TAU, k = i % 2; P.push([Math.sin(a) * (R(k) + 0.012), k ? y0 + H - 0.028 : y0 + 0.022, Math.cos(a) * (R(k) + 0.012)]); }
  for (let i = 0; i < n * 2; i++) { const a = P[i], b = P[i + 1], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], q = (R(0.5) + 0.012) / Math.hypot(m[0], m[2]); tube(g, [a, [m[0] * q, m[1], m[2] * q], b], 0.0085, { seg: 7, col: ICING, e: SURF.FABRIC }); if (i % 2 === 0) blob(g, { c: [(P[i][0] * 0.62 + m[0] * q * 0.38) * 1.012, P[i][1] * 0.62 + m[1] * 0.38, (P[i][2] * 0.62 + m[2] * q * 0.38) * 1.012], r: [0.017, 0.026, 0.017], seg: 10, rings: 8, col: '#7c3f1a', e: SURF.BASE }); }
  // a glossy peak, a gold badge with a star, a braid
  surfPeak(g); blob(g, { c: [0, y0 + H * 0.56, 0.279], r: [0.062, 0.062, 0.02], seg: 24, rings: 10, col: gold, e: SURF.GLOSS });
  blob(g, { c: [0, y0 + H * 0.56, 0.294], r: [0.044, 0.044, 0.014], seg: 30, rings: 10, col: '#ffffff', e: SURF.GLOSS, push: (d) => 0.62 + 0.5 * Math.max(0, Math.cos(Math.atan2(d[0], d[1]) * 5)) });
  // the plume
  g.cyl(0, y0 + H - 0.01, 0.236, 0.017, 0.022, 0.06, 12, gold, { jitter: 0, smooth: true, bevel: 0 });
  blob(g, { c: [0, y0 + H + 0.17, 0.222], r: [0.06, 0.14, 0.058], seg: 22, rings: 18, col: (d) => mixc('#ffffff', '#ff5d7a', Math.max(0, d[1] - 0.1) * 0.95), e: SURF.FUR, push: (d) => (0.94 + 0.08 * Math.sin(d[1] * 24 + Math.atan2(d[0], d[2]) * 3)) * (1 + 0.16 * d[1]) });
}
function surfPeak(g) { // a curved peak: a slice of a dish, thick enough to see from underneath
  const seg = 22, a0 = -1.12, da = 2.24 / seg, c = [0.09, 0.1, 0.16], pt = (i, k, up) => { const a = a0 + i * da, u = Math.cos((i / seg - 0.5) * Math.PI), r = 0.258 + k * 0.135 * u ** 0.6; return [Math.sin(a) * r, -0.012 - k * 0.05 * u + up * 0.013, Math.cos(a) * r]; };
  for (let i = 0; i < seg; i++) for (let k = 0; k < 3; k++) { const q = (j, m, up) => pt(j, m / 3, up); g.quad(q(i, k, 1), q(i, k + 1, 1), q(i + 1, k + 1, 1), q(i + 1, k, 1), c, SURF.GLOSS); g.quad(q(i, k, 0), q(i + 1, k, 0), q(i + 1, k + 1, 0), q(i, k + 1, 0), c, SURF.GLOSS); if (k === 2) g.quad(q(i, 3, 1), q(i, 3, 0), q(i + 1, 3, 0), q(i + 1, 3, 1), [1, 0.79, 0.24], SURF.GLOSS); }
}

// Crumb. Baked on Christmas Eve, sat by the oven door until somebody came down. Doesn't chew slippers (professional courtesy).
function gingerPup(g) {
  const base = '#b96c2e', dk = '#86481a', lt = '#dc9a55', col = (d) => mixc(mixc(base, dk, Math.max(0, -d[1]) * 0.55), lt, Math.max(0, d[1]) * 0.22);
  // legs with iced paws
  for (const [x, z] of [[-0.075, 0.1], [0.075, 0.1], [-0.08, -0.125], [0.08, -0.125]]) { tube(g, [[x * 0.9, 0.19, z], [x, 0.11, z], [x, 0.045, z + 0.006]], (t) => 0.049 - 0.006 * t, { seg: 14, col: base, e: SURF.BASE }); blob(g, { c: [x, 0.036, z + 0.02], r: [0.053, 0.037, 0.062], seg: 16, rings: 10, col: base, e: SURF.BASE, cut: 0.001 }); tube(g, ringPts(0.074, 0.05, 0.05, 14, x, z + 0.003).map((p, i) => [p[0], p[1] + (i % 2 ? 0.007 : -0.003), p[2]]), 0.0095, { seg: 7, sub: 2, col: ICING, e: SURF.GLOSS, caps: 'none' }); }
  const body = { c: [0, 0.225, -0.02], r: [0.128, 0.115, 0.185] }; blob(g, { ...body, seg: 28, rings: 18, col, e: SURF.BASE });
  // icing along the back in a wave, with sugar buttons
  const by = (z) => 0.225 + 0.115 * Math.sqrt(Math.max(0, 1 - ((z + 0.02) / 0.185) ** 2)); for (let i = 0; i < 3; i++) sweet(g, 0, by(-0.02 - i * 0.062) + 0.004, -0.02 - i * 0.062, 0.0205, [0, 1, 2][i]);
  for (const s of [-1, 1]) { const pts = []; for (let i = 0; i <= 12; i++) { const z = 0.1 - i * 0.0215, x = s * (0.062 + 0.012 * Math.sin(i * Math.PI)), w = 0.068 + 0.014 * (i % 2 ? 1 : -1), k = Math.sqrt(Math.max(0, 1 - (w / 0.128) ** 2 - ((z + 0.02) / 0.185) ** 2)); pts.push([s * w, 0.225 + 0.115 * k + 0.003, z]); void x; } pipe(g, pts, 0.0088, { sub: 2 }); }
  // a tail that curls right round, iced in a spiral
  const tail = [[0, 0.27, -0.18], [0, 0.33, -0.225], [0, 0.4, -0.225], [0, 0.44, -0.175], [0, 0.415, -0.128], [0, 0.37, -0.145]]; tube(g, tail, (t) => 0.037 - 0.012 * t, { seg: 14, sub: 5, col: (t, a) => (Math.sin(t * 26 + a) > 0.72 ? ICING : base), e: SURF.BASE });
  // the head: big, round, one ear up and one down
  const hd = { c: [0, 0.435, 0.135], r: [0.168, 0.15, 0.148] }; blob(g, { ...hd, seg: 32, rings: 22, col, e: SURF.BASE });
  const mz = { c: [0, 0.392, 0.245], r: [0.083, 0.06, 0.07] }; blob(g, { ...mz, seg: 22, rings: 14, col: '#f0cb98', e: SURF.BASE });
  const zf = blobZ(hd), zm = blobZ(mz), zz = (x, y) => Math.max(zf(x, y), zm(x, y));
  for (const s of [-1, 1]) eye(g, s * 0.068, 0.462, zf(s * 0.068, 0.462) - 0.02, 0.043, { side: s, iris: '#7a4320', lidCol: base, lash: '#4a240c', lid: 0.6, lidTilt: 0.09, lower: 0.32 });
  blob(g, { c: [0, 0.419, zm(0, 0.419) + 0.004], r: [0.027, 0.019, 0.018], seg: 14, rings: 10, col: '#3a1c0c', e: SURF.GLOSS }); mouth(g, zz, 0, 0.386, 0.04, 0.03, { open: 0.75, inside: '#5a1f2e', teeth: false });
  for (const s of [-1, 1]) { const up = s < 0, P = up ? [[s * 0.105, 0.54, 0.11], [s * 0.15, 0.62, 0.105], [s * 0.196, 0.63, 0.13], [s * 0.226, 0.578, 0.155]] : [[s * 0.115, 0.53, 0.11], [s * 0.19, 0.545, 0.115], [s * 0.222, 0.475, 0.13], [s * 0.214, 0.4, 0.14]]; tube(g, P, (t) => 0.034 + 0.024 * Math.sin(t * 2.7), { seg: 14, sub: 5, col: mixc(base, dk, 0.5), e: SURF.BASE, sx: 0.55 }); }
  // icing: a heart on the forehead
  { const p = []; for (let i = 0; i <= 20; i++) { const a = i / 20 * TAU, x = 0.0021 * 16 * Math.sin(a) ** 3 * 0.8, y = 0.541 + 0.0021 * (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) * 0.8; p.push([x, y, zf(x, y) + 0.003]); } pipe(g, p, 0.0062, { sub: 1, caps: 'none' }); }
  // a red liquorice collar with a gumdrop on it
  tube(g, ringPts(0, 0.112, 0.105, 22).map(([x, , z]) => [x, 0.322 + z * -0.32, z + 0.085]), 0.0165, { seg: 10, sub: 1, col: '#e2374c', e: SURF.GLOSS, caps: 'none' }); sweet(g, 0, 0.262, 0.2, 0.028, 1);
}

// Truffle. Snowy all over, except for the bits she's grown into. Asks "who?" and really wants to know.
function owlet(g) {
  const white = '#e6edf9', shade = '#b4c4e0', fleck = '#7488b2', B = { c: [0, 0.245, 0], r: [0.196, 0.226, 0.18], push: (d) => 1 + 0.035 * Math.max(0, -d[1]) }, zf = blobZ(B);
  blob(g, { ...B, seg: 34, rings: 26, cut: 0.03, col: (d) => mixc(white, shade, Math.max(0, -d[1] - 0.2) * 0.6), e: SURF.FUR });
  // rows of little arrow-shaped flecks down her front and back
  for (let r = 0; r < 3; r++) for (let i = -2; i <= 2; i++) { const x = (i + (r % 2) * 0.5) * 0.05, y = 0.185 - r * 0.042; if (Math.abs(x) > 0.115 - r * 0.012) continue; const z = zf(x, y) + 0.002; tube(g, [[x - 0.011, y + 0.009, z - 0.001], [x, y - 0.003, z + 0.0015], [x + 0.011, y + 0.009, z - 0.001]], 0.0045, { seg: 5, sub: 2, col: fleck, e: SURF.BASE }); }
  for (let r = 0; r < 4; r++) for (let i = -3; i <= 3; i++) { // (and a few more down her back)
    const y = 0.375 - r * 0.052, a = Math.PI + (i + (r % 2) * 0.5) * 0.3, k = Math.sqrt(Math.max(0, 1 - ((y - 0.245) / 0.226) ** 2)), P = (q, Y) => [Math.sin(a + q) * (0.196 * k + 0.002), Y, Math.cos(a + q) * (0.18 * k + 0.002)]; if (Math.abs(i) > 2.6 || y < 0.255 && y > 0.19) continue; tube(g, [P(-0.07, y + 0.01), P(0, y - 0.004), P(0.07, y + 0.01)], 0.005, { seg: 5, sub: 2, col: fleck, e: SURF.BASE });
  }
  // the face: two round discs like snowflakes, big gold eyes, a small beak
  for (const s of [-1, 1]) {
    const cx = s * 0.074, cy = 0.312, R = 0.082; blob(g, { c: [cx, cy, zf(cx, cy) - 0.024], r: [R, R * 1.02, 0.036], seg: 26, rings: 12, col: (d) => mixc('#ffffff', '#c9d7ef', Math.min(1, Math.hypot(d[0], d[1]) ** 5)), e: SURF.FUR });
    eye(g, cx * 0.93, cy, zf(cx, cy) - 0.022, 0.05, { side: s, iris: '#ffb52e', irisSize: 0.74, pupilSize: 0.4, lidCol: '#eaf1fd', lash: '#5b6a92', lid: 0.6, lidTilt: 0.18, lower: 0.26 });
    blob(g, { c: [s * 0.092, 0.452, 0.02], r: [0.032, 0.058, 0.024], seg: 12, rings: 10, col: (d) => mixc(white, fleck, Math.max(0, d[1]) * 0.55), e: SURF.FUR, off: (d) => [s * 0.016 * Math.max(0, d[1]), 0, 0] }); // tufts
    // wings, tucked in, tips flecked
    blob(g, { c: [s * 0.19, 0.225, -0.018], r: [0.042, 0.13, 0.1], seg: 20, rings: 16, col: (d) => mixc(white, '#a9b8d6', Math.max(0, -d[1] - 0.05) * 0.8), e: SURF.FUR, off: (d) => [s * -0.022 * Math.max(0, -d[1]), 0, -0.035 * Math.max(0, -d[1])] });
    for (let i = 0; i < 3; i++) blob(g, { c: [s * (0.052 + (i - 1) * 0.026), 0.017, 0.108 + (i === 1 ? 0.014 : 0)], r: [0.014, 0.0165, 0.033], seg: 10, rings: 8, col: '#ff9e3d', e: SURF.GLOSS, cut: 0.001 }); blob(g, { c: [s * 0.052, 0.035, 0.075], r: [0.036, 0.03, 0.038], seg: 12, rings: 8, col: white, e: SURF.FUR });
  }
  g.pushT(0, 0.287, zf(0, 0.287) + 0.006, 0, 0.35); latheS(g, [[0, 0.02], [0.016, 0.012], [0.017, -0.004], [0.008, -0.03], [0, -0.038]], { seg: 14, col: '#ffa53a', e: SURF.GLOSS, sz: 1.15 }); g.pop();
  blob(g, { c: [0, 0.115, -0.17], r: [0.062, 0.034, 0.08], seg: 14, rings: 10, col: (d) => mixc(white, fleck, Math.max(0, -d[2]) * 0.55), e: SURF.FUR }); // a stub of a tail
  // a knitted scarf: teal and gold, one end over her shoulder
  const y = 0.222; tube(g, ringPts(y, 0.199, 0.183, 60), 0.021, { seg: 10, sub: 1, col: (t) => (Math.floor(t * 60 + 0.5) % 6 < 3 ? '#177a78' : '#ffcf4a'), e: SURF.FABRIC, caps: 'none' });
  tube(g, [[0.075, y, 0.172], [0.088, y - 0.045, 0.188], [0.092, y - 0.095, 0.178]], 0.021, { seg: 10, sub: 9, col: (t) => (Math.floor(t * 7) % 2 ? '#177a78' : '#ffcf4a'), e: SURF.FABRIC, sx: 1.25 });
}

// A little less round than the characters are (you see these from further off): about half the triangles, and it doesn't show
const light = (f, k) => (g) => withQuality({ ...GQ, seg: (GQ.seg || 1) * k }, () => f(g));
const house = light(houseHat, 0.75), mug = light(mugHat, 0.72), train = light(trainHat, 0.62), drum = light(drumHat, 0.72), pup = light(gingerPup, 0.64), owl = light(owlet, 0.64);
export { house as houseHat, mug as mugHat, train as trainHat, drum as drumHat, pup as gingerPup, owl as owlet };
