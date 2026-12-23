// Santa's reindeer (v0.32): Dasher, Dancer, Prancer, Vixen, Comet, Cupid, Donder and Blitzen, and Pip, who can't fly
// yet. Four-legged, so they aren't character rigs: a body, a neck, a head (with its eyes open and shut) and floppy
// ears each, and one set of leg pieces everybody shares, tinted to match (DeerRig.js puts them together and moves
// them). Everything faces +z with its hooves at y = 0; a grown reindeer is about 1.4 m at the shoulder.
import { GB, EMIT, withQuality } from '../../engine/geometry.js';
import { SURF, TAU, rgb, mixc, sstep, blob, blobZ, latheS, tube, eye, brow, mouth, lock, ringPts, lowRes } from './sculpt.js';
import { C } from '../palette.js';

const gold = C.gold;
// coat, cream (chest, muzzle), band (harness), iris; ant: antler shape; and each one's own little touches
export const LOOKS = {
  dasher: { fur: '#a8572f', cream: '#f4dfc0', band: '#e8364f', iris: '#6b3a1a', ant: 'swept', kit: 'number', size: 1 },
  dancer: { fur: '#e6cdb0', cream: '#fffaf2', band: '#ff8fc0', iris: '#8a5fd0', ant: 'fine', kit: 'ribbon', size: 0.97, lashes: true },
  prancer: { fur: '#c98d4c', cream: '#fff0d6', band: '#8a4fd8', iris: '#3f8f5a', ant: 'curl', kit: 'bow', size: 1.02 },
  vixen: { fur: '#8d7f7c', cream: '#f3eee9', band: '#2fa45a', iris: '#4fae5a', ant: 'fine', kit: 'mask', size: 0.96, lashes: true, lid: 1.1, tilt: -0.1 },
  comet: { fur: '#56618a', cream: '#dfe7fb', band: '#ffd23f', iris: '#4a90e0', ant: 'swept', kit: 'stars', size: 1 },
  cupid: { fur: '#c9754a', cream: '#ffe9d6', band: '#ff5d7a', iris: '#7a4a2a', ant: 'round', kit: 'heart', size: 0.98 },
  donder: { fur: '#5f4030', cream: '#d9c2a4', band: '#d8a53a', iris: '#5a3a1e', ant: 'broad', kit: 'shag', size: 1.24 },
  blitzen: { fur: '#a9b4c6', cream: '#ffffff', band: '#ffc93c', iris: '#2f86e8', ant: 'spike', kit: 'bolt', size: 1 },
  // Holly's little calves, who are filling in on the sleigh
  calf: { fur: '#b5774a', cream: '#fff1da', band: '#3d9bff', iris: '#5a3a1e', ant: 'nub', kit: 'fawn', size: 0.6, head: 1.24, lid: 0.7 },
  pip: { fur: '#c77f45', cream: '#fff1da', band: '#e8364f', iris: '#6b4420', ant: 'nub', kit: 'fawn', size: 0.8, head: 1.28, lid: 0.6 },
};
export const DEER_IDS = Object.keys(LOOKS);

// where the pieces join (at size 1); the rig reads these
export const PIVOT = 1.05;
export const JOINT = { neck: [0, 1.2, 0.47], head: [0, 0.47, 0.2], legs: [[-0.19, 1.0, 0.4], [0.19, 1.0, 0.4], [-0.2, 1.02, -0.43], [0.2, 1.02, -0.43]], thigh: 0.47, seat: [0, 1.4, -0.06], ear: [0.185, 0.3, -0.03] };

const bell = (g, x, y, z, r) => { blob(g, { c: [x, y, z], r, seg: 14, rings: 10, col: gold, e: SURF.GLOSS }); if (!lowRes()) { tube(g, ringPts(y - r * 0.1, r * 1.02, r * 1.02, 14, x, z), r * 0.09, { seg: 5, raw: true, col: '#a87412', e: SURF.GLOSS, caps: 'none' }); blob(g, { c: [x, y - r * 0.5, z + r * 0.72], r: [r * 0.42, r * 0.1, r * 0.14], seg: 8, rings: 5, col: '#4a3208', e: SURF.BASE }); } };

export function deerBody(id) { // (drawn round PIVOT, so it rears and rolls about its middle)
  const g = new GB().pushT(0, -PIVOT, 0), K = LOOKS[id], fur = K.fur, cream = K.cream, dk = mixc(fur, '#1a0d06', 0.3), pip = K.kit === 'fawn', shag = K.kit === 'shag';
  // a deep chest, tucked in behind, a rounded rump; pale underneath
  const B = { c: [0, 1.1, 0], r: [pip ? 0.32 : 0.335, pip ? 0.32 : 0.35, 0.66], push: (d) => { const f = sstep(-0.1, 0.8, d[2]), r = sstep(0.3, -0.9, d[2]); return [1 + 0.06 * r, 1 + 0.1 * f * sstep(0.2, -0.8, d[1]) - 0.09 * sstep(0.35, 0, Math.abs(d[2] + 0.2)) * sstep(0, -0.8, d[1]), 1]; } };
  blob(g, { ...B, seg: 36, rings: 26, e: SURF.FUR, col: (d) => mixc(mixc(fur, dk, 0.55 * sstep(0.55, 1, d[1])), cream, sstep(-0.42, -0.82, d[1] + 0.25 * Math.abs(d[2]))) });
  // the ruff: one big soft bib of cream fur, with a ragged edge of tufts along the bottom
  const fluff = mixc(cream, '#ffffff', 0.35);
  blob(g, { c: [0, 1.2, 0.42], r: [0.235, 0.29, 0.245], seg: 30, rings: 22, e: SURF.FUR, push: (d) => 1 + 0.035 * Math.sin(Math.atan2(d[0], d[2]) * 9 + d[1] * 5) * sstep(0.4, -0.5, d[1]), col: (d) => mixc(cream, fluff, 0.5 + 0.5 * Math.sin(d[1] * 7 + d[0] * 5)), keep: (d) => d[2] > -0.35 });
  for (let j = 0; j < 2; j++) for (let i = -2; i <= 2; i++) {
    const a = i * 0.42 + j * 0.21, r = 0.185, y = 1.0 + j * 0.07 - (2 - Math.abs(i)) * 0.03; if (j && i === 2) continue;
    lock(g, [[Math.sin(a) * r, y + 0.06, 0.42 + Math.cos(a) * r * 1.1], [Math.sin(a) * (r + 0.03), y - 0.05, 0.45 + Math.cos(a) * r * 1.12], [Math.sin(a) * (r - 0.03), y - (shag ? 0.24 : 0.17), 0.42 + Math.cos(a) * r]], shag ? 0.105 : 0.088, j ? fluff : mixc(cream, fluff, 0.5), { e: SURF.FUR });
  }
  // a flag of a tail, white underneath
  blob(g, { c: [0, 1.29, -0.66], r: [0.075, 0.12, 0.085], seg: 16, rings: 10, col: fur, e: SURF.FUR });
  for (let i = -1; i <= 1; i++) lock(g, [[i * 0.03, 1.27, -0.7], [i * 0.055, 1.33, -0.78], [i * 0.06, 1.43, -0.79]], 0.052, fluff, { e: SURF.FUR });
  // the harness: a girth strap and a breast band in their own colour, with bells
  const strap = K.band, strapD = mixc(strap, '#20060c', 0.35);
  if (!pip) {
    const ring = (z, k) => Array.from({ length: 33 }, (_, i) => { const a = (i / 32) * TAU, q = Math.sqrt(Math.max(0, 1 - (z / 0.66) ** 2)); return [Math.sin(a) * 0.335 * q * k, 1.1 + Math.cos(a) * 0.35 * q * k, z]; });
    tube(g, ring(0.12, 1.0), 0.046, { seg: 8, raw: true, col: strap, e: SURF.FABRIC, caps: 'none', sx: 0.42 });
    for (const a of [-1.05, -0.62, 0.62, 1.05]) bell(g, Math.sin(a) * 0.35, 1.1 + Math.cos(a) * 0.365, 0.12, 0.034);
    // a small folded blanket over the back, edged in gold
    for (const [k, col, w, l] of [[1.03, gold, 0.98, 0.2], [1.045, strap, 0.9, 0.17]]) {
      const U = 14, V = 4, P = (i, j) => { const a = -w + (i / U) * 2 * w, z = -0.2 - l + (j / V) * 2 * l, q = Math.sqrt(Math.max(0, 1 - (z / 0.68) ** 2)); return [Math.sin(a) * 0.345 * q * k, 1.1 + Math.cos(a) * 0.36 * q * k, z]; };
      for (let i = 0; i < U; i++) for (let j = 0; j < V; j++) g.quad(P(i, j + 1), P(i + 1, j + 1), P(i + 1, j), P(i, j), rgb(col), SURF.FABRIC);
    }
  } else {
    // Pip: fawn spots that haven't faded, and a red blanket for whoever's brave enough
    for (const [x, y, z, r] of [[0.2, 1.33, -0.3, 0.036], [0.27, 1.2, -0.42, 0.032], [0.24, 1.26, -0.14, 0.026], [0.3, 1.1, -0.3, 0.03], [0.17, 1.33, -0.5, 0.03], [0.29, 1.13, -0.1, 0.024], [0.24, 1.15, -0.55, 0.03], [0.29, 1.2, 0.22, 0.028], [0.24, 1.3, 0.3, 0.026]]) for (const s of [-1, 1]) {
      const d = [s * x / 0.32, (y - 1.1) / 0.32, z / 0.66], l = Math.hypot(...d), p = [d[0] / l * 0.327, 1.1 + d[1] / l * 0.327, d[2] / l * 0.67];
      g.pushT(p[0], p[1], p[2], Math.atan2(d[0], d[2] * 0.5), -Math.asin(Math.max(-1, Math.min(1, d[1] / l))), 0); blob(g, { r: [r, r * 1.1, 0.008], seg: 12, rings: 6, col: '#fff3de', e: SURF.FUR }); g.pop();
    }
    for (const [k, col, w, l] of [[1.035, gold, 0.84, 0.2], [1.055, '#d8283f', 0.76, 0.172]]) {
      const U = 14, V = 4, P = (i, j) => { const a = -w + (i / U) * 2 * w, z = -0.04 - l + (j / V) * 2 * l, q = Math.sqrt(Math.max(0, 1 - (z / 0.68) ** 2)); return [Math.sin(a) * 0.33 * q * k, 1.1 + Math.cos(a) * 0.335 * q * k, z]; };
      for (let i = 0; i < U; i++) for (let j = 0; j < V; j++) g.quad(P(i, j + 1), P(i + 1, j + 1), P(i + 1, j), P(i, j), rgb(col), SURF.FABRIC);
    }
  }
  if (K.kit === 'stars') for (const [x, y, z, r] of [[0.2, 1.33, -0.38, 0.02], [0.28, 1.18, 0.3, 0.016], [0.25, 1.25, -0.5, 0.014], [0.32, 1.1, -0.12, 0.018], [0.3, 1.16, -0.3, 0.012], [0.3, 1.0, 0.18, 0.013], [0.12, 1.4, -0.45, 0.013]]) for (const s of [-1, 1]) { const d = [s * x / 0.335, (y - 1.1) / 0.35, z / 0.66], l = Math.hypot(...d); blob(g, { c: [d[0] / l * 0.342, 1.1 + d[1] / l * 0.357, d[2] / l * 0.672], r, seg: 8, rings: 6, col: '#fff6d0', e: EMIT.WINDOW }); }
  if (shag) for (let i = 0; i < 9; i++) for (const s of [-1, 1]) { const z = 0.42 - i * 0.105; lock(g, [[s * 0.27, 0.98, z], [s * 0.285, 0.88, z - 0.02], [s * 0.25, 0.77, z - 0.03]], 0.055, i % 2 ? fur : mixc(fur, dk, 0.5), { e: SURF.FUR }); }
  if (K.kit === 'number') for (const s of [-1, 1]) { g.pushT(s * 0.318, 1.16, 0.33, s * 1.28, 0, 0); blob(g, { r: [0.085, 0.085, 0.014], seg: 18, rings: 6, col: '#ffffff', e: SURF.FABRIC }); g.box(0, -0.05, 0.016, 0.022, 0.1, 0.008, strap, { jitter: 0, bevel: 0 }); g.pop(); }
  void strapD;
  g.pop();
  return g;
}

export function deerNeck(id) {
  const g = new GB(), K = LOOKS[id], fur = K.fur, cream = K.cream, pip = K.kit === 'fawn', shag = K.kit === 'shag', w = shag ? 1.2 : 1;
  tube(g, [[0, -0.1, -0.05], [0, 0.12, 0.06], [0, 0.32, 0.14], [0, 0.53, 0.2]], (t) => (0.215 - 0.085 * t) * w, { seg: 18, sub: 4, e: SURF.FUR, col: (t, a) => mixc(fur, cream, sstep(0.1, 0.75, Math.cos(a || 0))) });
  const fluff = mixc(cream, '#ffffff', 0.35);
  for (let j = 0; j < 2; j++) for (let i = -1; i <= 1; i++) { const a = i * 0.62 + j * 0.31, y = 0.26 - j * 0.13, r = 0.14 + j * 0.02, z = 0.11 - j * 0.05; if (j && i === 1) continue; lock(g, [[Math.sin(a) * r, y, z + Math.cos(a) * r], [Math.sin(a) * (r + 0.05), y - 0.09, z + Math.cos(a) * (r + 0.05)], [Math.sin(a) * (r + 0.03), y - 0.21, z + Math.cos(a) * (r + 0.04)]], (shag ? 0.1 : 0.082) * w, i ? cream : fluff, { e: SURF.FUR }); }
  // the collar: Pip's is two sizes too big, and hangs crooked
  g.pushT(0, pip ? 0.16 : 0.3, pip ? 0.08 : 0.13, 0, pip ? 0.75 : 0.42, pip ? 0.14 : 0);
  const R = (pip ? 0.262 : 0.182) * w;
  tube(g, ringPts(0, R, R, 30), pip ? 0.036 : 0.03, { seg: 9, raw: true, col: K.band, e: SURF.FABRIC, caps: 'none' });
  for (const a of pip ? [-1.5, -0.95, 0.95, 1.5, 2.4, -2.4] : [-1.2, -0.6, 0.6, 1.2]) bell(g, Math.sin(a) * (R + 0.03), -0.015, Math.cos(a) * (R + 0.03), pip ? 0.04 : 0.032);
  bell(g, 0, -0.055, R + 0.03, pip ? 0.085 : shag ? 0.085 : 0.058);
  if (K.kit === 'bow') { for (const s of [-1, 1]) { g.pushT(s * 0.09, 0.03, R + 0.03, 0, 0, s * 0.25); blob(g, { r: [0.09, 0.062, 0.035], seg: 16, rings: 10, col: '#8a4fd8', e: SURF.FABRIC, push: (d) => 1 - 0.35 * sstep(0.2, -1, d[0] * s) }); g.pop(); } blob(g, { c: [0, 0.03, R + 0.05], r: [0.035, 0.04, 0.035], seg: 12, rings: 8, col: '#6a34b8', e: SURF.FABRIC }); }
  if (K.kit === 'heart') { for (const s of [-1, 1]) blob(g, { c: [s * 0.026, -0.12, R + 0.045], r: [0.037, 0.037, 0.02], seg: 14, rings: 8, col: '#ff3d63', e: SURF.GLOSS }); g.pushT(0, -0.145, R + 0.045, 0, 0, Math.PI / 4); g.box(0, -0.03, 0, 0.055, 0.055, 0.032, '#ff3d63', { jitter: 0, bevel: 0.01, e: SURF.GLOSS }); g.pop(); }
  g.pop();
  return g;
}

const BROW = { donder: 0.16, vixen: 0.3, blitzen: 0.18, prancer: -0.22, cupid: -0.08, dancer: -0.06 }; // (+: knitted, -: soft)
function antlers(h, K) {
  const bone = K.kit === 'bow' ? '#f0cf8a' : '#dcc09a', col = (t) => mixc(bone, '#fff6e2', t * 0.55), T = (pts, r0, r1) => tube(h, pts, (t) => r0 + (r1 - r0) * t, { seg: 9, sub: 4, col, e: SURF.BASE });
  for (const s of [-1, 1]) {
    if (K.ant === 'nub') { h.pushT(s * 0.085, 0.4, 0.0, 0, 0, -s * 0.25); T([[0, 0, 0], [s * 0.004, 0.06, 0], [s * 0.012, 0.105, -0.005]], 0.034, 0.022); blob(h, { c: [s * 0.012, 0.108, -0.005], r: 0.023, seg: 10, rings: 7, col: '#fff6e2', e: SURF.FUR }); h.pop(); continue; }
    h.pushT(s * 0.1, 0.39, -0.03, 0, 0, -s * 0.3);
    if (K.ant === 'swept') { T([[0, 0, 0], [s * 0.05, 0.2, -0.1], [s * 0.09, 0.4, -0.3], [s * 0.1, 0.5, -0.5]], 0.032, 0.012); T([[s * 0.02, 0.08, -0.03], [s * 0.05, 0.16, 0.1], [s * 0.04, 0.24, 0.17]], 0.02, 0.008); T([[s * 0.07, 0.3, -0.2], [s * 0.11, 0.44, -0.18], [s * 0.1, 0.52, -0.16]], 0.018, 0.007); T([[s * 0.09, 0.42, -0.34], [s * 0.12, 0.56, -0.34]], 0.015, 0.006); }
    else if (K.ant === 'fine') { T([[0, 0, 0], [s * 0.08, 0.18, -0.04], [s * 0.1, 0.38, -0.02], [s * 0.04, 0.55, 0.05]], 0.024, 0.009); T([[s * 0.06, 0.13, -0.03], [s * 0.05, 0.2, 0.1]], 0.015, 0.006); T([[s * 0.1, 0.32, -0.03], [s * 0.2, 0.42, -0.04], [s * 0.22, 0.51, 0.0]], 0.015, 0.006); T([[s * 0.08, 0.46, 0.02], [s * 0.15, 0.55, 0.08]], 0.012, 0.005); }
    else if (K.ant === 'curl') { T([[0, 0, 0], [s * 0.12, 0.17, -0.05], [s * 0.18, 0.38, -0.06], [s * 0.1, 0.56, 0], [s * 0.01, 0.58, 0.05], [s * 0.01, 0.5, 0.08]], 0.031, 0.012); T([[s * 0.15, 0.26, -0.05], [s * 0.28, 0.33, -0.02], [s * 0.3, 0.43, 0.03], [s * 0.24, 0.46, 0.06]], 0.02, 0.009); T([[s * 0.05, 0.09, -0.02], [s * 0.06, 0.14, 0.11], [s * 0.04, 0.21, 0.15]], 0.018, 0.008); for (const p of [[0.01, 0.5, 0.08], [0.24, 0.46, 0.06], [0.04, 0.21, 0.15]]) blob(h, { c: [s * p[0], p[1], p[2]], r: 0.022, seg: 10, rings: 7, col: gold, e: SURF.GLOSS }); }
    else if (K.ant === 'round') { T([[0, 0, 0], [s * 0.1, 0.14, -0.04], [s * 0.15, 0.32, -0.02], [s * 0.1, 0.46, 0.04]], 0.031, 0.02); T([[s * 0.13, 0.22, -0.03], [s * 0.24, 0.29, 0.0]], 0.022, 0.016); T([[s * 0.05, 0.08, -0.02], [s * 0.05, 0.13, 0.1]], 0.02, 0.014); for (const p of [[0.1, 0.46, 0.04], [0.24, 0.29, 0], [0.05, 0.13, 0.1]]) blob(h, { c: [s * p[0], p[1], p[2]], r: 0.022, seg: 10, rings: 7, col: '#fff6e2', e: SURF.BASE }); }
    else if (K.ant === 'broad') { // great shovels, points all along the top
      T([[0, 0, 0], [s * 0.12, 0.09, -0.04], [s * 0.24, 0.2, -0.05]], 0.044, 0.05);
      h.pushT(s * 0.36, 0.32, -0.05, 0, 0.12, -s * 0.62); blob(h, { r: [0.115, 0.2, 0.034], seg: 20, rings: 14, col: (d) => col(0.2 + 0.5 * Math.max(0, d[1])), e: SURF.BASE, push: (d) => [1 + 0.25 * d[1], 1, 1] }); h.pop();
      for (let i = 0; i < 6; i++) { const u = i / 5, bx = 0.24 + u * 0.26, by = 0.36 + Math.sin(u * 2.6) * 0.1 + u * 0.03, l = 0.1 + 0.055 * Math.sin(u * 3.1); T([[s * bx, by, -0.05], [s * (bx + 0.02 + u * 0.07), by + l * 0.6, -0.02], [s * (bx + 0.02 + u * 0.1), by + l, 0.03]], 0.036, 0.006); }
      T([[s * 0.09, 0.07, -0.03], [s * 0.12, 0.13, 0.12], [s * 0.1, 0.21, 0.17]], 0.026, 0.01);
    }
    else { const z = [[0, 0, 0], [0.09, 0.16, -0.03], [0.05, 0.28, -0.03], [0.17, 0.42, -0.05], [0.13, 0.6, -0.06]]; tube(h, z.map((p) => [s * p[0], p[1], p[2]]), (t) => 0.03 - 0.021 * t, { seg: 7, raw: true, col, e: SURF.BASE }); tube(h, [[s * 0.08, 0.15, -0.03], [s * 0.2, 0.2, 0.02], [s * 0.18, 0.3, 0.03]], (t) => 0.018 - 0.011 * t, { seg: 7, raw: true, col, e: SURF.BASE }); tube(h, [[s * 0.15, 0.4, -0.05], [s * 0.27, 0.46, -0.02], [s * 0.25, 0.55, 0]], (t) => 0.016 - 0.01 * t, { seg: 7, raw: true, col, e: SURF.BASE }); }
    if (K.kit === 'ribbon') { tube(h, [[s * 0.06, 0.1, 0.0], [s * 0.11, 0.17, 0.02], [s * 0.06, 0.22, -0.06], [s * 0.13, 0.28, 0.0]], 0.012, { seg: 6, col: '#ff8fc0', e: SURF.FABRIC }); tube(h, [[s * 0.11, 0.16, 0.03], [s * 0.2, 0.1, 0.05], [s * 0.23, -0.02, 0.06]], (t) => 0.014 - 0.006 * t, { seg: 6, col: '#ff8fc0', e: SURF.FABRIC }); }
    h.pop();
  }
}

// state: 'open', 'shut' (blinks) or 'glad' (shut tight with a big smile)
export function deerHead(id, state = 'open') {
  const h = new GB(), K = LOOKS[id], fur = K.fur, cream = K.cream, dk = mixc(fur, '#1a0d06', 0.4), k = K.head || 1.12, pip = K.kit === 'fawn';
  h.pushT(0, 0, 0, 0, 0, 0, k);
  const snout = (d) => sstep(0.42, 0.94, d[2]) * sstep(0.42, -0.4, d[1]), long = pip ? 0.38 : 0.62;
  const ho = { c: [0, 0.2, 0.02], r: [0.215, 0.21, 0.215], push: (d) => [1 - 0.1 * snout(d), 1 - 0.05 * snout(d), 1 + long * snout(d)] };
  const paint = (d) => { let c = mixc(fur, cream, sstep(0.3, 0.72, snout(d) * 1.35)); if (K.kit === 'mask') c = mixc(c, mixc(fur, '#2a2226', 0.62), sstep(0.3, 0.12, Math.abs(d[1] - 0.24)) * sstep(0.15, 0.4, Math.abs(d[0])) * sstep(0.2, 0.55, d[2])); if (K.kit === 'bolt') c = mixc(c, '#ffffff', sstep(0.13, 0.09, Math.abs(d[0] - 0.09 * Math.sign(Math.sin(d[1] * 9)))) * sstep(0.2, 0.5, d[2]) * sstep(-0.1, 0.1, d[1])); return c; };
  blob(h, { ...ho, seg: 36, rings: 26, e: SURF.FUR, col: paint });
  const zf = blobZ(ho);
  // a soft dark nose (nobody here's glows), a small smile
  blob(h, { c: [0, 0.165, zf(0, 0.165) - 0.004], r: [0.058, 0.044, 0.04], seg: 20, rings: 14, col: pip ? '#4a2c22' : '#2e2220', e: SURF.GLOSS });
  blob(h, { c: [-0.018, 0.186, zf(0, 0.165) + 0.028], r: [0.015, 0.009, 0.006], seg: 8, rings: 5, col: '#c9b8b0', e: SURF.GLOSS });
  const ex = pip ? 0.098 : 0.1, ey = pip ? 0.265 : 0.275, er = pip ? 0.068 : 0.056, shut = Math.PI - 0.14 - 0.38 + 0.04;
  if (state === 'glad') for (const s of [-1, 1]) tube(h, Array.from({ length: 7 }, (_, i) => { const a = -1.1 + (i / 6) * 2.2, x = s * ex + Math.sin(a) * er * 0.95, y = ey - 0.012 + Math.cos(a) * er * 0.55; return [x, y, zf(x, y) + 0.004]; }), 0.0095, { seg: 6, raw: true, col: '#1a0d06', e: SURF.BASE });
  else for (const s of [-1, 1]) eye(h, s * ex, ey, zf(s * ex, ey) - er * 0.58, er, { side: s, iris: K.iris, irisSize: 0.72, pupilSize: 0.36, lidCol: K.kit === 'mask' ? mixc(fur, '#2a2226', 0.6) : fur, lidE: SURF.FUR, lash: '#1a0d06', lid: state === 'shut' ? shut : K.lid || 0.86, lower: 0.38, lidTilt: K.tilt || 0, lashes: !!K.lashes });
  for (const s of [-1, 1]) brow(h, zf, s * ex, ey + er * (pip ? 1.62 : 1.5), 0.065, 0.015, dk, { tilt: (BROW[id] || 0) * s, arch: pip ? 0.016 : 0.009 });
  mouth(h, zf, 0, 0.088, state === 'glad' ? 0.066 : 0.048, state === 'glad' ? 0.05 : 0.026, { open: state === 'glad' ? 1 : pip ? 0.7 : 0.5, inside: '#4a1d14', line: 0.004 });
  // a tuft between the antlers
  const tuft = K.kit === 'shag' ? 7 : 5; for (let i = 0; i < tuft; i++) { const u = (i / (tuft - 1) - 0.5) * 2; lock(h, [[u * 0.075, 0.385, 0.05], [u * 0.1, 0.45, 0.1], [u * 0.12, 0.44 - Math.abs(u) * 0.02, 0.175]], K.kit === 'shag' ? 0.038 : 0.028, i % 2 ? fur : dk, { e: SURF.FUR }); }
  antlers(h, K);
  if (K.kit === 'number') { tube(h, Array.from({ length: 21 }, (_, i) => { const a = (i / 20) * TAU; return [Math.sin(a) * 0.212, 0.335 + Math.cos(a) * 0.012, 0.02 + Math.cos(a) * 0.185]; }), 0.017, { seg: 6, raw: true, col: '#e8364f', e: SURF.FABRIC, caps: 'none', sx: 1.4 }); }
  if (K.kit === 'heart') for (const s of [-1, 1]) { h.pushT(0.115, 0.4, 0.09, 0.5, -0.5, -0.3); blob(h, { c: [s * 0.018, 0.012, 0], r: [0.026, 0.026, 0.014], seg: 12, rings: 7, col: '#ff3d63', e: SURF.GLOSS }); blob(h, { c: [0, -0.012, 0], r: [0.022, 0.026, 0.013], seg: 12, rings: 7, col: '#ff3d63', e: SURF.GLOSS }); h.pop(); }
  h.pop();
  return h;
}
// one ear, standing out sideways from its joint (s: 1 its right as you face it, -1 the other)
export function deerEar(id, s = 1) {
  const g = new GB(), K = LOOKS[id], fur = K.fur;
  g.pushT(0, 0, 0, 0, 0, 0, K.kit === 'fawn' ? 1.4 : 1.1);
  blob(g, { c: [s * 0.1, 0, 0], r: [0.115, 0.052, 0.032], seg: 18, rings: 12, e: SURF.FUR, push: (d) => 1 - 0.3 * Math.max(0, d[0] * s) ** 2, col: (d) => mixc(fur, '#ffc0b4', 0.75 * sstep(0.15, 0.75, d[2]) * sstep(0.95, 0.4, Math.abs(d[0]))) });
  g.pop();
  return g;
}
// legs, shared by everybody: pale, so each one's coat tints them (hooves stay nearly black)
export function deerThigh(col = '#f2f2f2') { const g = new GB(); latheS(g, [[0.09, 0.0], [0.0, 0.12], [-0.12, 0.118], [-0.3, 0.075], [-0.47, 0.054], [-0.5, 0.04]].map(([y, r]) => [r, y]), { seg: 16, sub: 2, col, e: SURF.FUR }); return g; }
export function deerShin(col = '#f2f2f2') {
  const g = new GB();
  latheS(g, [[0.04, 0.045], [0.0, 0.056], [-0.1, 0.05], [-0.3, 0.042], [-0.41, 0.05]].map(([y, r]) => [r, y]), { seg: 14, sub: 2, col: (t) => mixc(col, mixc(col, '#000000', 0.2), t * 0.7), e: SURF.FUR });
  latheS(g, [[-0.33, 0.045], [-0.36, 0.075], [-0.41, 0.082], [-0.44, 0.06]].map(([y, r]) => [r, y]), { seg: 14, sub: 1, col: mixc(col, '#ffffff', 0.3), e: SURF.FUR });
  for (const s of [-1, 1]) blob(g, { c: [s * 0.03, -0.482, 0.022], r: [0.036, 0.055, 0.062], seg: 12, rings: 8, col: '#231a18', e: SURF.GLOSS, cut: -0.525 });
  return g;
}
// everything but the legs in one piece, drawn round PIVOT like the body: a reindeer more than a stone's throw away
export function deerFar(id) {
  const g = deerBody(id), K = LOOKS[id], N = JOINT.neck, H = JOINT.head, e = JOINT.ear, k = K.head || 1.12;
  g.pushT(N[0], N[1] - PIVOT, N[2]); g.merge(deerNeck(id)); g.pushT(...H); g.merge(deerHead(id)); for (const s of [-1, 1]) { g.pushT(s * e[0] * k, e[1] * k, e[2] * k, s * 0.2, 0, s * 0.3); g.merge(deerEar(id, s)); g.pop(); } g.pop(); g.pop();
  return g;
}
// all in one piece, for far away: standing, or galloping (Santa's sleigh team)
export function deerWhole(id, run = false) {
  const g = new GB(), K = LOOKS[id], at = (geo, x, y, z, rx = 0, ry = 0, rz = 0) => { g.pushT(x, y, z, ry, rx, rz); g.merge(geo); g.pop(); };
  at(deerBody(id), 0, PIVOT, 0); const N = JOINT.neck, H = JOINT.head, e = JOINT.ear, k = K.head || 1.12;
  g.pushT(N[0], N[1], N[2], 0, run ? 0.25 : 0); g.merge(deerNeck(id)); g.pushT(H[0], H[1], H[2], 0, run ? -0.2 : 0); g.merge(deerHead(id)); for (const s of [-1, 1]) at(deerEar(id, s), s * e[0] * k, e[1] * k, e[2] * k, 0, s * 0.2, s * 0.3); g.pop(); g.pop();
  JOINT.legs.forEach(([x, y, z], i) => { const a = run ? (i > 1 ? 0.75 : -0.85) + (i % 2) * 0.3 : i > 1 ? -0.1 : 0.02, b = run ? (i > 1 ? 0.35 : 0.7) : i > 1 ? 0.2 : 0.02; g.pushT(x, y, z, 0, a); g.merge(deerThigh(K.fur)); g.pushT(0, -JOINT.thigh, 0, 0, b); g.merge(deerShin(K.fur)); g.pop(); g.pop(); });
  return g;
}
export { withQuality };
