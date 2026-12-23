// Hats that came with the Cookie Knight, the Snow Mole and the Hat Bandit (v0.29), and Pip's co-pilot's cap (v0.32). Drawn round the hat anchor (the
// crown of the head is a little below y = 0) for a head of radius about 0.25; buildHat scales them.
import { EMIT } from '../../engine/geometry.js';
import { SURF, TAU, mixc, blob, latheS, tube } from './sculpt.js';

// A red enamel saucepan, upside down, with its handle sticking out at the back. A very good saucepan.
export function panHat(g) {
  const red = '#dd3f4e', cream = '#fff3e2';
  latheS(g, [[0, 0.17], [0.13, 0.171], [0.205, 0.163], [0.24, 0.138], [0.251, 0.09], [0.257, -0.03], [0.262, -0.07]], { seg: 34, col: (t) => mixc(red, '#8f1f34', t * 0.35), e: SURF.GLOSS });
  latheS(g, [[0.262, -0.064], [0.284, -0.07], [0.29, -0.082], [0.284, -0.095], [0.262, -0.098], [0.246, -0.085]], { seg: 34, col: cream, e: SURF.GLOSS });
  for (let i = 0; i < 9; i++) { const a = i * 2.4 + 0.5, y = 0.1 - (i % 4) * 0.04, r = 0.2535 + (0.1 - y) * 0.035; blob(g, { c: [Math.sin(a) * r, y, Math.cos(a) * r], r: [0.012, 0.012, 0.012], seg: 8, rings: 6, col: cream, e: SURF.GLOSS }); }
  tube(g, [[-0.16, 0.03, -0.19], [-0.27, 0.05, -0.3], [-0.4, 0.09, -0.43]], (t) => 0.026 + t * 0.012, { seg: 12, col: (t) => (t < 0.2 ? '#aeb7c6' : '#4a3328'), e: SURF.GLOSS });
  tube(g, [[-0.405, 0.12, -0.4], [-0.43, 0.13, -0.425], [-0.43, 0.105, -0.455]], 0.008, { seg: 6, col: '#aeb7c6', e: SURF.GLOSS });
}
// A beret that is also a cookie: scalloped edge, white icing, sprinkles and a gumdrop. Do not eat your hat.
export function cookieHat(g) {
  // (the felt cap it's sewn to)
  latheS(g, [[0, 0.075], [0.13, 0.068], [0.21, 0.035], [0.248, -0.03], [0.255, -0.09]], { seg: 28, col: '#8a4f28', e: SURF.FABRIC });
  g.pushT(0.03, 0.015, 0.005, 0, -0.06, -0.17);
  latheS(g, [[0, 0.1], [0.16, 0.095], [0.27, 0.07], [0.315, 0.03], [0.3, -0.01], [0.24, -0.03], [0.1, -0.02]], { seg: 48, col: (t, a) => mixc('#dfa35a', '#a8672f', t * t * 0.8 + 0.05 * Math.sin(a * 9)), e: SURF.BASE, wave: (a, t) => [0.012 * Math.sin(a * 12) * t, 0] });
  latheS(g, [[0, 0.118], [0.12, 0.112], [0.2, 0.1], [0.228, 0.084], [0.226, 0.074]], { seg: 48, col: '#fffaf2', e: SURF.GLOSS, wave: (a, t) => [0.018 * Math.sin(a * 7 + 1) * t, 0] });
  const cols = ['#ff5d7a', '#4fc3ff', '#ffd23f', '#5fd68a'];
  for (let i = 0; i < 14; i++) { const a = i * 2.4, r = 0.06 + ((i * 37) % 13) / 13 * 0.13, x = Math.cos(a) * r, z = Math.sin(a) * r, y = 0.119 - r * r * 0.35; g.pushT(x, y, z, a * 1.7, 0, 0); tube(g, [[-0.014, 0, 0], [0.014, 0, 0]], 0.006, { seg: 5, sub: 1, col: cols[i % 4], e: SURF.GLOSS }); g.pop(); }
  blob(g, { c: [0, 0.135, 0], r: [0.05, 0.05, 0.05], seg: 16, rings: 10, col: (d) => mixc('#ff4f78', '#ffb3c4', Math.max(0, d[1]) * 0.6), e: SURF.GLOSS, cut: 0.11 });
  g.pop();
  latheS(g, [[0.243, -0.02], [0.262, -0.04], [0.262, -0.085], [0.243, -0.1]], { seg: 28, col: '#8a4f28', e: SURF.FABRIC });
}
// A miner's helmet with a lamp that really glows, and a leather strap round it.
export function minerHat(g, main = '#ff9a2e') {
  const dk = mixc(main, '#8a3c00', 0.45);
  latheS(g, [[0, 0.17], [0.1, 0.162], [0.19, 0.115], [0.246, 0.03], [0.258, -0.045]], { seg: 32, col: (t) => mixc(main, '#ffd08a', (1 - t) * 0.25), e: SURF.GLOSS });
  latheS(g, [[0.25, -0.035], [0.3, -0.048], [0.33, -0.062], [0.327, -0.076], [0.26, -0.07]], { seg: 32, col: main, e: SURF.GLOSS, sz: 1.08 });
  tube(g, [[0, 0.02, -0.255], [0, 0.13, -0.16], [0, 0.182, 0], [0, 0.135, 0.15], [0, 0.03, 0.25]], 0.018, { seg: 8, col: dk, e: SURF.GLOSS, sx: 1.6 });
  latheS(g, [[0.258, -0.005], [0.266, -0.012], [0.267, -0.034], [0.26, -0.042]], { seg: 32, col: '#5a3a28', e: SURF.BASE });
  // the lamp: a brass ring, a glowing lens
  g.pushT(0, 0.045, 0.245, 0, Math.PI / 2 - 0.16, 0);
  latheS(g, [[0, -0.02], [0.07, -0.02], [0.08, 0], [0.08, 0.035], [0.07, 0.045], [0.06, 0.04]], { seg: 22, col: '#f0b83c', e: SURF.GLOSS });
  blob(g, { c: [0, 0.034, 0], r: [0.062, 0.022, 0.062], seg: 18, rings: 10, col: '#fff2b8', e: EMIT.GLOW });
  g.pop();
}
// Hats on hats: a striped beanie, a plum top hat, and (the full tower) a tiny party hat to finish. n: how many.
export function towerHat(g, n = 3) {
  // the beanie
  latheS(g, [[0, 0.15], [0.09, 0.143], [0.18, 0.1], [0.24, 0.02], [0.254, -0.05]], { seg: 28, col: (t, a) => (Math.floor(t * 5) % 2 ? '#fff6e6' : '#36b58a'), e: SURF.FABRIC });
  latheS(g, [[0.25, -0.03], [0.275, -0.04], [0.28, -0.075], [0.27, -0.11], [0.25, -0.105]], { seg: 28, col: '#2a8f6c', e: SURF.FABRIC });
  // the top hat, on a slant
  g.pushT(0.035, 0.135, 0, 0, 0.05, -0.2);
  latheS(g, [[0.12, 0.012], [0.2, 0.004], [0.225, 0.014], [0.2, 0.024], [0.13, 0.03]], { seg: 26, col: '#6d3a8c', e: SURF.FABRIC });
  latheS(g, [[0.133, 0.02], [0.13, 0.09], [0.142, 0.2], [0.134, 0.212], [0, 0.214]], { seg: 26, col: (t) => mixc('#6d3a8c', '#4a2466', t * 0.3), e: SURF.FABRIC });
  latheS(g, [[0.137, 0.028], [0.138, 0.062], [0.136, 0.066]], { seg: 26, col: '#ffc93c', e: SURF.FABRIC });
  if (n > 2) {
    g.pushT(-0.03, 0.2, 0, 0, -0.04, 0.26);
    latheS(g, [[0.1, 0], [0.066, 0.075], [0.032, 0.15], [0.004, 0.215]], { seg: 20, col: (t, a) => (Math.sin(a * 3 + t * 9) > 0.15 ? '#ff5d7a' : '#ffe066'), e: SURF.FABRIC });
    blob(g, { c: [0, 0.225, 0], r: 0.036, seg: 14, rings: 10, col: '#ffffff', e: SURF.FABRIC, push: (d) => 1 + 0.12 * Math.sin(d[0] * 19) * Math.sin(d[1] * 17 + d[2] * 13) });
    g.pop();
  }
  g.pop();
}
// A leather flying cap: stitched seams, fleece all round, ear flaps, and brass goggles pushed up ready on top (v0.32).
export function copilotHat(g) {
  const hide = '#9a5b34', dark = '#5e3520', wool = '#fff4e0', brass = '#e9b03a';
  latheS(g, [[0, 0.172], [0.11, 0.163], [0.195, 0.12], [0.246, 0.035], [0.258, -0.045], [0.261, -0.08]], { seg: 32, col: (t, a) => mixc(hide, dark, 0.1 + t * 0.18 + (Math.abs(Math.sin(a)) < 0.05 ? 0.35 : 0)), e: SURF.BASE });
  // seams: over the top from ear to ear, and front to back
  tube(g, [[-0.253, 0.0, 0], [-0.17, 0.138, 0], [0, 0.178, 0], [0.17, 0.138, 0], [0.253, 0.0, 0]], 0.0085, { seg: 6, col: dark, e: SURF.BASE });
  tube(g, [[0, 0.04, -0.25], [0, 0.135, -0.172], [0, 0.178, 0], [0, 0.135, 0.172], [0, 0.04, 0.25]], 0.0085, { seg: 6, col: dark, e: SURF.BASE });
  // fleece round the edge (lumpy, like fleece is)
  latheS(g, [[0.25, -0.045], [0.279, -0.055], [0.29, -0.08], [0.279, -0.106], [0.25, -0.112]], { seg: 44, col: (t, a) => mixc(wool, '#e8d3b2', 0.18 + 0.18 * Math.sin(a * 13)), e: SURF.FUR, wave: (a, t) => [0.007 * Math.sin(a * 17) * Math.sin(t * 3.1), 0.004 * Math.sin(a * 23)] });
  // ear flaps, fleece showing at the edges
  for (const s of [-1, 1]) {
    blob(g, { c: [s * 0.262, -0.175, -0.015], r: [0.03, 0.115, 0.088], seg: 20, rings: 14, col: wool, e: SURF.FUR });
    blob(g, { c: [s * 0.279, -0.165, -0.015], r: [0.024, 0.1, 0.073], seg: 20, rings: 14, col: mixc(hide, dark, 0.15), e: SURF.BASE });
    blob(g, { c: [s * 0.302, -0.215, -0.015], r: [0.007, 0.013, 0.013], seg: 10, rings: 8, col: brass, e: SURF.GLOSS });
  }
  // the goggles: a strap, two brass-rimmed lenses and the bit between
  latheS(g, [[0.246, 0.052], [0.258, 0.047], [0.265, 0.014], [0.262, 0.004], [0.25, 0.002]], { seg: 36, col: '#3a2a26', e: SURF.FABRIC });
  for (const s of [-1, 1]) {
    g.pushT(s * 0.098, 0.052, 0.232, s * 0.4, Math.PI / 2 - 0.34, 0);
    latheS(g, [[0.03, -0.03], [0.078, -0.028], [0.089, -0.01], [0.092, 0.022], [0.086, 0.036], [0.074, 0.04], [0.068, 0.03]], { seg: 26, col: brass, e: SURF.GLOSS });
    blob(g, { c: [0, 0.026, 0], r: [0.072, 0.017, 0.072], seg: 22, rings: 10, col: (d) => mixc('#2f8fd8', '#a8ecff', Math.max(0, Math.min(1, 0.5 + d[0] * 0.35 - d[2] * 0.55))), e: SURF.GLOSS });
    blob(g, { c: [-0.022, 0.041, -0.026], r: [0.02, 0.004, 0.012], seg: 10, rings: 6, col: '#ffffff', e: SURF.GLOSS });
    g.pop();
  }
  tube(g, [[-0.026, 0.062, 0.266], [0, 0.07, 0.272], [0.026, 0.062, 0.266]], 0.011, { seg: 8, col: brass, e: SURF.GLOSS });
}
