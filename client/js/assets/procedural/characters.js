// Procedural character rigs (v0.12: sculpted, smooth and soft, like characters made in Blender for an
// animated film). Every character shares one rigid-part rig layout so the same procedural animator drives them
// all, and a GLB with nodes named the same way (see docs/ASSET_GUIDE.md) can replace any of them.
//   root (feet at y=0, facing +Z)
//   ├─ legL, legR  (pivot = hip joint)
//   └─ body        (pivot = hips)
//       ├─ head    (pivot = neck)  → hat anchor at rig.hatY
//       ├─ armL, armR (pivot = shoulder) → hand anchor at rig.hand
// rig.extras: small bouncy bits (ears, tails, scarf ends, pompoms) that swing on a spring.
// rig.mat: material tweaks. rig.ao: settings for the baked soft shading (GB.bakeAO).
// Surfaces carry a type in the vertex alpha (SURF: glossy, fabric, skin, fur, snow) that the character
// shader reads: glossy eyes and candy, soft skin that glows warm at the edge of its shadow, velvety felt.
import { GB, EMIT } from '../../engine/geometry.js';
import { C } from '../palette.js';
import { CHARACTERS } from '../../../../shared/content/characters.js';
import { SURF, TAU, rgb, mixc, hexOf, sstep, clamp, lowRes, puffRing, fluffBand, blob, blobZ, latheS, tube, eye, patch, oval, brow, mouth, lock, loopOn, ringPts, stripes, ellZ } from './sculpt.js';

const mix = (a, b, t) => hexOf(mixc(a, b, t));
const G = (d, c, s) => Math.exp(-((d[0] - c[0]) ** 2 + (d[1] - c[1]) ** 2 + (d[2] - c[2]) ** 2) / s); // soft spot on a blob
const BLUSH = '#ff8f9e';

function newRig() {
  return { parts: { body: new GB(), head: new GB(), armL: new GB(), armR: new GB(), legL: new GB(), legR: new GB() }, pivots: {}, hand: [0, -0.45, 0.06], hatY: 0.45, hatR: 0.25, style: {}, height: 1.5, scarfY: 0.5, scarfR: 0.22, extras: [], mat: {}, ao: { k: 0.55, max: 0.22, grad: 0.06 } };
}

// ---------- shared pieces ----------
// a head with soft rosy cheeks baked into its colours; returns the face surface for decals
function head(g, c, r, skin, o = {}) {
  const blush = o.blush ?? 0.42, cheekY = o.cheekY ?? -0.3, push = o.push;
  const col = (d) => {
    const w = Math.max(G(d, [0.56, cheekY, 0.78], 0.07), G(d, [-0.56, cheekY, 0.78], 0.07));
    let k = mixc(skin, o.blushCol || BLUSH, blush * w);
    if (o.tint) k = o.tint(d, k);
    return k;
  };
  const opts = { c, r, seg: o.seg || 34, rings: o.rings || 24, col, e: o.e ?? SURF.SKIN, push };
  blob(g, opts);
  return blobZ(opts);
}
// a glossy round bit (buttons, bells, berries, gumdrops) with a tiny catch-light
function bead(g, x, y, z, r, col, o = {}) {
  blob(g, { c: [x, y, z], r: [r, r * (o.sy || 1), r * (o.sz || 1)], seg: o.seg || 10, rings: 7, col, e: SURF.GLOSS });
}
function bell(g, x, y, z, r, col = C.gold) {
  blob(g, { c: [x, y, z], r: [r, r * 0.95, r], seg: 10, rings: 7, col: (d) => mixc(col, '#8a5a10', sstep(-0.2, -0.9, d[1]) * 0.5), e: SURF.GLOSS });
  tube(g, [[x - r * 0.7, y - r * 0.15, z + r * 0.72], [x + r * 0.7, y - r * 0.15, z + r * 0.72]], r * 0.1, { seg: 5, sub: 1, col: '#6a4a10', caps: 'none' });
}
// a knitted mitten with a thumb and a ribbed cuff
function mitten(g, x, y, z, col, side, cuff, s = 1) {
  g.pushT(x, y, z, 0, 0, 0, s);
  blob(g, { c: [0, -0.005, 0], r: [0.078, 0.09, 0.07], seg: 14, rings: 10, col, e: SURF.FABRIC, push: (d) => 1 + 0.06 * Math.max(0, -d[1]) });
  blob(g, { c: [side * 0.062, 0.018, 0.03], r: [0.03, 0.042, 0.03], seg: 10, rings: 6, col, e: SURF.FABRIC });
  if (cuff) latheS(g, [[0.072, 0.075], [0.08, 0.06], [0.08, 0.035], [0.072, 0.02]], { seg: 14, sub: 2, col: cuff, e: SURF.FABRIC });
  g.pop();
}
// a soft round clump of fur (plush, never spiky): a short fat lock with a rounded tip
function clump(g, x, y, z, dx, dy, dz, len, r, col, o = {}) {
  const l = Math.hypot(dx, dy, dz) || 1, ux = dx / l, uy = dy / l, uz = dz / l;
  tube(g, [[x, y, z], [x + ux * len * 0.5, y + uy * len * 0.5 - len * 0.08, z + uz * len * 0.5], [x + ux * len, y + uy * len - len * 0.2, z + uz * len]], (t) => r * (1 - 0.55 * t * t), { seg: o.seg || 8, sub: 2, col, e: o.e ?? SURF.FUR });
}
// a ring of soft clumps round the Y axis (cuffs, collars, hems)
function clumpRing(g, y, rx, rz, n, len, r, col, o = {}) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + (o.a0 || 0), dx = Math.sin(a), dz = Math.cos(a);
    if (o.skipFront && dz > o.skipFront) continue;
    const c = o.shade && i % 2 ? o.shade : col;
    clump(g, dx * rx, y, dz * rz, dx * (o.out ?? 0.6), o.down ?? -1, dz * (o.out ?? 0.6), len * (0.85 + 0.3 * ((i * 7) % 3) / 2), r, c, o);
  }
}

// ---------- Jingle the Elf ----------
export function buildJingle(pal, o = {}) {
  const R = newRig(), P = R.parts, hair = o.hair || '#7a3b1f', skin = pal.skin, shoe = mix(pal.main, '#1d2433', 0.3);
  R.pivots = { legL: [-0.12, 0.6, 0], legR: [0.12, 0.6, 0], body: [0, 0.6, 0], head: [0, 0.52, 0], armL: [-0.26, 0.42, 0], armR: [0.26, 0.42, 0] };
  for (const k of ['legL', 'legR']) {
    const g = P[k];
    // striped stockings with crisp stripes on one smooth leg shape
    const rOf = (y) => 0.064 + 0.012 * sstep(-0.45, 0.0, y) + 0.006 * sstep(-0.4, -0.52, y);
    stripes(g, rOf, 0.02, -0.52, 6, pal.accent, '#fbfbf7', { e: SURF.FABRIC, seg: 16 });
    blob(g, { c: [0, 0.0, 0], r: [0.08, 0.06, 0.08], seg: 14, rings: 8, col: pal.accent, e: SURF.FABRIC });
    // curly elf shoe with a bell on the curl
    blob(g, { c: [0, -0.548, 0.05], r: [0.086, 0.066, 0.155], seg: 18, rings: 12, col: shoe, e: SURF.FABRIC, cut: -0.592, push: (d) => 1 + 0.12 * Math.max(0, d[2]) * Math.max(0, d[1]) });
    blob(g, { c: [0, -0.592, 0.055], r: [0.088, 0.016, 0.16], seg: 14, rings: 6, col: '#3a2a22', e: SURF.BASE });
    tube(g, [[0, -0.53, 0.17], [0, -0.5, 0.23], [0, -0.44, 0.255], [0, -0.405, 0.225]], (t) => 0.042 * (1 - t * 0.62), { seg: 10, col: shoe, e: SURF.FABRIC });
    bell(g, 0, -0.39, 0.205, 0.03);
    latheS(g, [[0.074, -0.47], [0.086, -0.48], [0.086, -0.5], [0.074, -0.51]], { seg: 16, sub: 2, col: pal.trim, e: SURF.FABRIC });
  }
  const b = P.body;
  // flared tunic with a pointy hem, all one sculpted piece
  latheS(b, [[0.292, -0.115], [0.3, -0.07], [0.272, 0.08], [0.236, 0.24], [0.2, 0.38], [0.15, 0.46], [0.085, 0.515], [0.0, 0.53]], {
    seg: 40, sub: 3, e: SURF.FABRIC,
    col: (t, a) => mixc(pal.main, mixc(pal.main, '#0b1a10', 0.35), sstep(0.35, 0.0, t) * 0.5),
    wave: (a, t) => { const w = sstep(0.12, 0.0, t), p = Math.pow(0.5 + 0.5 * Math.cos(a * 8), 3); return [0.012 * w * p, -0.075 * w * p]; },
  });
  // belt with a golden buckle
  latheS(b, [[0.277, 0.025], [0.287, 0.04], [0.288, 0.085], [0.278, 0.1]], { seg: 30, sub: 2, col: '#3a2620', e: SURF.BASE });
  blob(b, { c: [0, 0.062, 0.286], r: [0.07, 0.05, 0.016], seg: 12, rings: 8, col: C.gold, e: SURF.GLOSS });
  if (!lowRes()) blob(b, { c: [0, 0.062, 0.297], r: [0.04, 0.026, 0.008], seg: 10, rings: 6, col: '#3a2620', e: SURF.BASE });
  for (let i = 0; i < 2; i++) bead(b, 0, 0.22 + i * 0.1, 0.236 - i * 0.03, 0.022, C.gold);
  // pointed collar petals, little bells on the front ones
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + Math.PI / 8, px = Math.sin(a) * 0.13, pz = Math.cos(a) * 0.13;
    b.pushT(px, 0.47, pz, a, 0.95);
    blob(b, { c: [0, 0, 0.07], r: [0.06, 0.016, 0.1], seg: 10, rings: 6, col: pal.trim, e: SURF.FABRIC, push: (d) => 1 - 0.45 * Math.max(0, d[2]) * Math.abs(d[0]) * 2 });
    b.pop();
    if (Math.cos(a) > 0.2 && !lowRes()) bell(b, Math.sin(a) * 0.27, 0.385, Math.cos(a) * 0.27, 0.022);
  }
  const h = P.head, HY = 0.2;
  const zf = head(h, [0, HY, 0], [0.258, 0.25, 0.248], skin, { push: (d) => 1 + 0.03 * sstep(0.2, 0.6, Math.abs(d[0])) * sstep(0.0, -0.5, d[1]) * Math.max(0, d[2]) });
  // elf ears: leaf-shaped, angled up and out, pink inside
  for (const s of [-1, 1]) {
    h.pushT(s * 0.235, 0.2, -0.02, s * 0.5, 0.15, -s * 1.02);
    latheS(h, [[0, -0.01], [0.05, 0.03], [0.064, 0.09], [0.05, 0.16], [0.022, 0.22], [0.0, 0.25]], { seg: 16, sub: 2, sz: 0.42, e: SURF.SKIN, col: (t, a) => mixc(skin, '#ffaab4', 0.65 * sstep(0.3, 0.95, Math.cos(a)) * sstep(0.08, 0.3, t) * sstep(0.95, 0.6, t)) });
    h.pop();
  }
  const ex = 0.094, ey = HY + 0.012, er = 0.06;
  for (const s of [-1, 1]) eye(h, s * ex, ey, zf(s * ex, ey) - er * 0.52, er, { side: s, iris: o.iris || '#3a7bd5', lidCol: skin, lash: '#2a1712', lid: 1.02, lower: 0.4, lashes: true });
  for (const s of [-1, 1]) brow(h, zf, s * 0.1, HY + 0.096, 0.074, 0.017, hair, { tilt: -s * 0.18, arch: 0.01 });
  blob(h, { c: [0, 0.163, zf(0, 0.163) - 0.008], r: [0.028, 0.024, 0.026], seg: 12, rings: 8, col: mixc(skin, '#e8806a', 0.28), e: SURF.SKIN });
  mouth(h, zf, 0, 0.116, 0.052, 0.034, { open: 0.85 });
  if (!lowRes()) for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const fx = s * (0.118 + (i % 2) * 0.028), fy = 0.17 - i * 0.017; oval(h, zf, fx, fy, 0.0055, 0.005, mixc(skin, '#a0583a', 0.4), { cols: 6, rows: 2 }); }
  // sculpted hair: a cap over the back and top, and swept locks falling over the forehead
  const hm = (d) => Math.max(sstep(-0.06, 0.06, d[1] - 0.16 - 0.4 * Math.max(0, d[2])), sstep(-0.08, 0.08, -d[2] - 0.12) * sstep(-0.12, 0.05, d[1] + 0.3));
  blob(h, { c: [0, HY + 0.012, -0.008], r: [0.268, 0.262, 0.262], seg: 34, rings: 24, col: (d) => mixc(hair, '#000000', 0.25 * sstep(0.2, -0.6, d[1])), e: SURF.FUR, push: (d) => 0.93 + 0.075 * hm(d) });
  for (let i = 0; i < 5; i++) {
    const x0 = -0.14 + i * 0.068, y0 = HY + 0.2 - Math.abs(x0) * 0.25, x1 = x0 + 0.045 + i * 0.004, y1 = HY + 0.115 + Math.abs(x1) * 0.18;
    lock(h, [[x0, y0, zf(x0, y0) - 0.012], [(x0 + x1) / 2 + 0.012, (y0 + y1) / 2 + 0.01, zf((x0 + x1) / 2, (y0 + y1) / 2) + 0.016], [x1, y1, zf(x1, y1) + 0.008]], 0.036, hair, { e: SURF.FUR });
  }
  for (const s of [-1, 1]) lock(h, [[s * 0.215, 0.27, 0.06], [s * 0.245, 0.19, 0.09], [s * 0.23, 0.12, 0.1]], 0.034, hair, { e: SURF.FUR });
  for (const s of [-1, 1]) {
    const a = P[s < 0 ? 'armL' : 'armR'];
    latheS(a, [[0.0, 0.07], [0.068, 0.045], [0.078, -0.03], [0.068, -0.18], [0.06, -0.3], [0.07, -0.34], [0.074, -0.36]], { seg: 18, sub: 2, col: pal.main, e: SURF.FABRIC });
    latheS(a, [[0.07, -0.33], [0.082, -0.345], [0.082, -0.37], [0.07, -0.38]], { seg: 16, sub: 2, col: pal.trim, e: SURF.FABRIC });
    mitten(a, 0, -0.43, 0.012, pal.accent, s, null, 0.95);
  }
  R.hand = [0, -0.45, 0.07]; R.hatY = 0.38; R.hatR = 0.25; R.height = 1.45; R.scarfY = 0.5; R.scarfR = 0.19;
  R.mat = { rim: 1, spec: 0.14 };
  // a long, soft, floppy hat; its bell tip swings as you run
  R.defaultHat = (g) => {
    latheS(g, [[0.25, -0.05], [0.272, -0.035], [0.278, 0.01], [0.27, 0.05], [0.24, 0.07]], { seg: 32, col: pal.trim, e: SURF.FUR });
    tube(g, [[0, 0.02, 0], [0, 0.24, -0.03], [0, 0.4, -0.08], [0, 0.48, -0.15]], (t) => 0.24 * Math.pow(1 - t, 0.95) + 0.038, { seg: 26, sub: 6, caps: 'none', col: (t) => mixc(pal.main, mixc(pal.main, '#ffffff', 0.12), t), e: SURF.FABRIC });
  };
  R.hatExtra = { pivot: [0, 0.48, -0.15], amp: 0.5, axis: 'x', build: (g) => { tube(g, [[0, 0, 0], [0, 0.0, -0.07], [0, -0.05, -0.13], [0, -0.11, -0.16]], (t) => 0.038 * (1 - t * 0.6), { seg: 14, col: pal.main, e: SURF.FABRIC, caps: 'end' }); bell(g, 0, -0.14, -0.165, 0.04); } };
  return R;
}

// ---------- Frosty the Snowman ----------
export function buildFrosty(pal, o = {}) {
  const R = newRig(), P = R.parts, coal = '#23262e', twig = '#5a3a24', snow = pal.main;
  const snowCol = (d) => mixc(snow, mixc(snow, '#b9cce8', 0.9), 0.55 * sstep(0.1, -0.95, d[1]));
  R.pivots = { legL: [-0.18, 0.15, 0], legR: [0.18, 0.15, 0], body: [0, 0, 0], head: [0, 1.32, 0], armL: [-0.32, 1.12, 0], armR: [0.32, 1.12, 0] };
  for (const k of ['legL', 'legR']) blob(P[k], { c: [0, -0.06, 0.06], r: [0.13, 0.09, 0.16], seg: 20, rings: 12, col: snowCol, e: SURF.SNOW, cut: -0.145 });
  const b = P.body;
  blob(b, { c: [0, 0.47, 0], r: [0.49, 0.47, 0.47], seg: 36, rings: 24, col: snowCol, e: SURF.SNOW, cut: 0.02, push: (d) => 1 + 0.03 * Math.max(0, -d[1]) });
  blob(b, { c: [0, 1.04, 0], r: [0.355, 0.335, 0.34], seg: 32, rings: 22, col: snowCol, e: SURF.SNOW });
  tube(b, ringPts(0.86, 0.28, 0.28, 28), 0.04, { seg: 10, caps: 'none', col: mix(snow, '#c8d8ee', 0.35), e: SURF.SNOW });
  // glossy coal buttons
  const zU = blobZ({ c: [0, 1.04, 0], r: [0.355, 0.335, 0.34] }), zL = blobZ({ c: [0, 0.47, 0], r: [0.49, 0.47, 0.47] });
  for (let i = 0; i < 3; i++) { const y = 0.9 + i * 0.12; bead(b, 0, y, zU(0, y) - 0.012, 0.036, coal, { sz: 0.7 }); }
  for (let i = 0; i < 2; i++) { const y = 0.44 + i * 0.16; bead(b, 0, y, zL(0, y) - 0.014, 0.042, coal, { sz: 0.7 }); }
  const h = P.head;
  const zf = head(h, [0, 0.24, 0], [0.29, 0.28, 0.285], snow, { e: SURF.SNOW, blush: 0.4, tint: (d, k) => mixc(k, '#b9cce8', 0.45 * sstep(0.0, -0.95, d[1])) });
  // big friendly eyes with snowy lids, painted coal brows
  for (const s of [-1, 1]) eye(h, s * 0.105, 0.3, zf(s * 0.105, 0.3) - 0.03, 0.058, { side: s, iris: '#3a3f4f', pupilSize: 0.34, irisSize: 0.7, lidCol: snow, lidE: SURF.SNOW, lash: '#3a3f4f', lid: 1.02, lower: 0.38 });
  for (const s of [-1, 1]) brow(h, zf, s * 0.108, 0.39, 0.085, 0.02, coal, { tilt: -s * 0.15, arch: 0.012 });
  // a carrot nose with growth rings
  tube(h, [[0, 0.24, 0.265], [0.004, 0.236, 0.38], [0.012, 0.222, 0.52]], (t) => 0.056 * (1 - t) + 0.006, { seg: 14, sub: 12, caps: 'end', e: SURF.BASE, col: (t) => { const ring = sstep(0.8, 1.0, Math.sin(t * 34)); return mixc(mixc(pal.skin, '#ffd08a', t * 0.25), mixc(pal.skin, '#8a3a10', 0.5), ring * 0.45); } });
  mouth(h, zf, 0, 0.135, 0.1, 0.05, { open: 0.7, inside: coal, teeth: false, tongueCol: '#ff8a9c', line: 0.006 });
  for (const s of [-1, 1]) {
    const a = P[s < 0 ? 'armL' : 'armR'];
    // knobbly twig arm with little branches and a knitted mitten
    tube(a, [[0, 0.02, 0], [s * 0.01, -0.2, 0.01], [0, -0.38, 0.0], [0, -0.55, 0.02]], (t) => 0.03 - t * 0.008, { seg: 9, col: (t) => mixc(twig, '#3a2414', 0.3 * Math.sin(t * 20) ** 2), e: SURF.BASE });
    tube(a, [[0, -0.33, 0.0], [s * 0.07, -0.42, 0.01], [s * 0.11, -0.47, 0.01]], (t) => 0.014 * (1 - t * 0.5), { seg: 7, col: twig, e: SURF.BASE });
    tube(a, [[0, -0.17, 0.0], [-s * 0.05, -0.24, 0.02], [-s * 0.07, -0.3, 0.03]], (t) => 0.012 * (1 - t * 0.5), { seg: 7, col: twig, e: SURF.BASE });
    mitten(a, 0, -0.6, 0.02, pal.trim, s, '#ffffff');
  }
  R.hand = [0, -0.6, 0.06]; R.hatY = 0.44; R.hatR = 0.27; R.height = 1.85; R.scarfY = 1.32; R.scarfR = 0.24;
  R.style = { hop: true };
  R.mat = { rim: 0.9, spec: 0.22, sparkle: 0.35 };
  R.defaultHat = (g) => {
    latheS(g, [[0.335, -0.03], [0.345, -0.012], [0.332, 0.008], [0.215, 0.018], [0.2, 0.05], [0.205, 0.4], [0.198, 0.43], [0.15, 0.445], [0, 0.448]], { seg: 36, sub: 3, col: '#1d2230', e: SURF.FABRIC });
    latheS(g, [[0.205, 0.05], [0.212, 0.06], [0.213, 0.13], [0.207, 0.14]], { seg: 32, col: pal.trim, e: SURF.FABRIC });
    // a holly sprig with glossy berries
    for (const s of [-1, 1]) { g.pushT(0.12 + s * 0.05, 0.11, 0.18, s * 0.6, -0.2, s * 0.4); blob(g, { r: [0.06, 0.012, 0.028], seg: 14, rings: 8, col: '#2f8a4a', e: SURF.GLOSS, push: (d) => 1 - 0.5 * Math.abs(d[0]) ** 3 }); g.pop(); }
    for (let i = 0; i < 3; i++) bead(g, 0.1 + i * 0.024, 0.125 + (i % 2) * 0.02, 0.2, 0.019, C.red);
  };
  R.scarfAlways = true;
  // the scarf's dangling end sways
  R.extras.push({ part: 'body', pivot: [0.14, 1.28, 0.24], axis: 'x', amp: 0.6, stiff: 30, build: (g) => {
    blob(g, { c: [0, -0.15, 0.0], r: [0.062, 0.165, 0.02], seg: 14, rings: 12, e: SURF.FABRIC, col: (d, p) => (p[1] < -0.2 && p[1] > -0.24 ? rgb('#ffffff') : rgb(pal.trim)) });
    for (let i = 0; i < 4; i++) tube(g, [[-0.036 + i * 0.024, -0.29, 0.0], [-0.038 + i * 0.025, -0.36, 0.002]], 0.009, { seg: 6, col: pal.trim, e: SURF.FABRIC });
  } });
  return R;
}

// ---------- Flurry the Yeti (a big friendly plush hugger) ----------
export function buildFlurry(pal, o = {}) {
  const R = newRig(), P = R.parts, furCol = pal.main, shade = mix(pal.main, pal.trim, 0.14), face = o.bear ? furCol : mix(pal.skin, '#ffffff', 0.22), bel = mix(furCol, '#ffffff', 0.55);
  const nose = o.bear ? pal.skin : mix(pal.trim, '#1d1a3a', 0.35);
  R.pivots = { legL: [-0.2, 0.48, 0], legR: [0.2, 0.48, 0], body: [0, 0.45, 0], head: [0, 1.0, 0.05], armL: [-0.5, 0.82, 0], armR: [0.5, 0.82, 0] };
  for (const k of ['legL', 'legR']) {
    const g = P[k];
    blob(g, { c: [0, -0.2, 0], r: [0.165, 0.26, 0.165], seg: 18, rings: 12, col: furCol, e: SURF.FUR });
    // big soft feet with pink-ish pads
    blob(g, { c: [0, -0.41, 0.06], r: [0.16, 0.08, 0.205], seg: 20, rings: 12, col: face, e: SURF.SKIN, cut: -0.475 });
    for (let i = -1; i <= 1; i++) blob(g, { c: [i * 0.065, -0.405, 0.235], r: [0.045, 0.05, 0.045], seg: 10, rings: 6, col: face, e: SURF.SKIN });
  }
  const b = P.body;
  blob(b, { c: [0, 0.48, 0], r: [0.55, 0.57, 0.5], seg: 36, rings: 24, e: SURF.FUR, push: (d) => 1 + 0.07 * Math.max(0, -d[1]) - 0.04 * Math.max(0, d[1]),
    col: (d) => mixc(furCol, bel, sstep(0.3, 0.62, d[2] - Math.abs(d[0]) * 0.55 + Math.min(0, d[1] + 0.55) * 0.6)) });
  // plush fluff: rounded clumps at the hem, a soft collar ruff and shoulder fluff
  // soft round fluff at the shoulders and a lighter tuft on the chest (plush, never spiky)
  for (const s of [-1, 1]) { blob(b, { c: [s * 0.4, 0.86, -0.02], r: [0.15, 0.12, 0.15], seg: 16, rings: 10, col: furCol, e: SURF.FUR }); blob(b, { c: [s * 0.3, 0.95, -0.08], r: [0.12, 0.1, 0.12], seg: 14, rings: 9, col: shade, e: SURF.FUR }); }
  for (let i = 0; i < 3; i++) blob(b, { c: [(i - 1) * 0.07, 0.86 - (i % 2) * 0.03, 0.4 - Math.abs(i - 1) * 0.04], r: [0.06, 0.05, 0.04], seg: 12, rings: 8, col: bel, e: SURF.FUR });
  const h = P.head;
  // a round furry head with a soft blue face
  blob(h, { c: [0, 0.25, 0], r: [0.37, 0.355, 0.35], seg: 34, rings: 22, col: furCol, e: SURF.FUR });
  const fo = { c: [0, 0.205, 0.155], r: [0.275, 0.24, 0.22], push: (d) => 1 + 0.06 * sstep(0.1, 0.6, Math.abs(d[0])) * sstep(0.1, -0.5, d[1]) - 0.08 * sstep(0.55, 0.95, d[1]) };
  blob(h, { ...fo, seg: 30, rings: 20, e: SURF.SKIN, col: (d) => mixc(face, BLUSH, 0.5 * Math.max(G(d, [0.62, -0.3, 0.72], 0.06), G(d, [-0.62, -0.3, 0.72], 0.06))) });
  const zf = blobZ(fo);
  for (const s of [-1, 1]) eye(h, s * 0.105, 0.265, zf(s * 0.105, 0.265) - 0.036, 0.066, { side: s, iris: o.iris || pal.iris || '#3aa0ff', lidCol: face, lash: mix(face, '#1d1a3a', 0.65), lid: 0.98, lower: 0.42 });
  for (const s of [-1, 1]) brow(h, zf, s * 0.11, 0.352, 0.08, 0.022, o.bear ? mix(furCol, '#6a6a7a', 0.5) : mix(face, pal.trim, 0.7), { tilt: -s * 0.22, arch: 0.012 });
  // a little heart nose, a big happy smile
  blob(h, { c: [0, 0.192, zf(0, 0.192) - 0.004], r: [0.05, 0.036, 0.035], seg: 18, rings: 12, col: nose, e: SURF.GLOSS, push: (d) => 1 + 0.18 * Math.max(0, d[1]) * Math.abs(d[0]) * 1.6 - 0.25 * Math.max(0, -d[1]) * (1 - Math.abs(d[0])) });
  mouth(h, zf, 0, 0.142, 0.085, 0.05, { open: 0.72, inside: '#3a1f4a', tongueCol: '#ff7fa0' });
  // round ears, and a soft swirl of fur on top
  for (const s of [-1, 1]) {
    blob(h, { c: [s * 0.29, 0.48, -0.03], r: [0.105, 0.1, 0.055], seg: 18, rings: 12, col: furCol, e: SURF.FUR });
    blob(h, { c: [s * 0.29, 0.475, 0.0], r: [0.062, 0.058, 0.03], seg: 14, rings: 8, col: mix(face, BLUSH, 0.3), e: SURF.SKIN });
  }
  // a soft swirl of fur on top and fluffy cheeks
  tube(h, [[-0.05, 0.56, 0.0], [0.02, 0.63, 0.02], [0.08, 0.62, 0.0], [0.07, 0.57, -0.02]], (t) => 0.055 * (1 - t * 0.6), { seg: 12, col: furCol, e: SURF.FUR });
  for (const s of [-1, 1]) for (let i = 0; i < 2; i++) blob(h, { c: [s * 0.33, 0.2 - i * 0.08, 0.06 - i * 0.04], r: [0.07, 0.06, 0.06], seg: 12, rings: 8, col: i ? shade : furCol, e: SURF.FUR });
  for (const s of [-1, 1]) {
    const a = P[s < 0 ? 'armL' : 'armR'];
    // a thick, soft arm with a little bend at the elbow
    tube(a, [[0, 0.05, -0.01], [s * 0.025, -0.24, 0.0], [0, -0.52, 0.05]], (t) => 0.148 - 0.03 * t, { seg: 18, sub: 4, col: furCol, e: SURF.FUR, caps: 'start' });
    // big soft paws: a palm, three chunky fingers, a thumb
    blob(a, { c: [0, -0.645, 0.06], r: [0.13, 0.13, 0.11], seg: 18, rings: 12, col: face, e: SURF.SKIN });
    for (let i = -1; i <= 1; i++) blob(a, { c: [i * 0.058, -0.76, 0.1], r: [0.04, 0.052, 0.04], seg: 10, rings: 6, col: face, e: SURF.SKIN });
    blob(a, { c: [-s * 0.1, -0.63, 0.12], r: [0.042, 0.046, 0.042], seg: 10, rings: 6, col: face, e: SURF.SKIN });
  }
  R.hand = [0, -0.7, 0.1]; R.hatY = 0.6; R.hatR = 0.34; R.height = 1.95; R.scarfY = 0.98; R.scarfR = 0.34;
  R.defaultHat = null;
  R.mat = { rim: 1.1, spec: 0.05 };
  R.ao = { k: 0.55, max: 0.22, r: 0.08, grad: 0.08 };
  return R;
}

// ---------- Waddles the Penguin ----------
export function buildWaddles(pal, o = {}) {
  const R = newRig(), P = R.parts, belly = pal.skin, beak = pal.trim, dark = pal.main;
  R.pivots = { legL: [-0.13, 0.12, 0.02], legR: [0.13, 0.12, 0.02], body: [0, 0.08, 0], head: [0, 0.86, 0], armL: [-0.36, 0.66, 0], armR: [0.36, 0.66, 0] };
  for (const k of ['legL', 'legR']) {
    const g = P[k];
    blob(g, { c: [0, -0.09, 0.09], r: [0.085, 0.034, 0.12], seg: 18, rings: 10, col: beak, e: SURF.BASE, cut: -0.118 });
    for (let i = -1; i <= 1; i++) { g.pushT(i * 0.05, -0.1, 0.19, i * 0.38); blob(g, { r: [0.036, 0.024, 0.065], seg: 12, rings: 8, col: beak, e: SURF.BASE, cut: -0.018 }); g.pop(); }
  }
  const b = P.body;
  // one smooth egg-shaped body; the white tummy blends in softly
  const bo = { c: [0, 0.45, 0], r: [0.4, 0.5, 0.37], push: (d) => 1 + 0.1 * Math.max(0, -d[1]) };
  blob(b, { ...bo, seg: 36, rings: 26, e: SURF.BASE, col: dark });
  oval(b, blobZ(bo), 0, 0.37, 0.3, 0.39, belly, { cols: 18, rows: 10, off: 0.003, e: SURF.BASE });
  b.pushT(0, 0.08, -0.33, 0, 0.9); blob(b, { r: [0.08, 0.13, 0.03], seg: 14, rings: 8, col: dark, e: SURF.BASE, push: (d) => 1 - 0.4 * Math.max(0, d[1]) }); b.pop();
  const h = P.head;
  const zf = head(h, [0, 0.18, 0], [0.29, 0.28, 0.28], dark, { e: SURF.BASE, blush: 0 });
  // a heart-shaped white face: two rounds round the eyes and the cheeks below, rosy
  for (const s of [-1, 1]) oval(h, zf, s * 0.1, 0.2, 0.105, 0.115, belly, { cols: 14, rows: 8, off: 0.0028, e: SURF.BASE });
  oval(h, zf, 0, 0.12, 0.15, 0.085, belly, { cols: 14, rows: 6, off: 0.0031, e: SURF.BASE });
  for (const s of [-1, 1]) oval(h, zf, s * 0.15, 0.125, 0.034, 0.024, mix(belly, BLUSH, 0.55), { off: 0.0038, e: SURF.SKIN });
  for (const s of [-1, 1]) eye(h, s * 0.102, 0.212, zf(s * 0.102, 0.212) - 0.03, 0.058, { side: s, iris: o.iris || '#5a3a2a', lidCol: belly, lidE: SURF.BASE, lash: '#1b1e2c', lid: 0.9, lower: 0.34, lashW: 0.06 });
  for (const s of [-1, 1]) brow(h, zf, s * 0.105, 0.3, 0.07, 0.016, dark, { tilt: -s * 0.25, arch: 0.01 });
  // a glossy two-part beak, smiling
  h.pushT(0, 0.13, zf(0, 0.13) - 0.03, 0, Math.PI / 2 + 0.06);
  latheS(h, [[0, -0.01], [0.064, 0.0], [0.06, 0.04], [0.035, 0.1], [0.012, 0.135], [0, 0.145]], { seg: 22, sx: 1.15, sz: 0.78, col: (t) => mixc(beak, '#fff0b0', t * 0.25), e: SURF.GLOSS });
  h.pop();
  h.pushT(0, 0.1, zf(0, 0.1) - 0.03, 0, Math.PI / 2 + 0.25);
  latheS(h, [[0, -0.01], [0.045, 0.0], [0.04, 0.035], [0.015, 0.08], [0, 0.09]], { seg: 18, sx: 1.1, sz: 0.7, col: mix(beak, '#c05a00', 0.25), e: SURF.GLOSS });
  h.pop();
  for (let i = -1; i <= 1; i++) lock(h, [[i * 0.035, 0.43, 0.02], [i * 0.05, 0.5, 0.0], [i * 0.07, 0.54, -0.04]], 0.022, dark, { e: SURF.BASE });
  for (const s of [-1, 1]) {
    const a = P[s < 0 ? 'armL' : 'armR'];
    a.pushT(s * 0.03, -0.25, 0, 0, 0, s * 0.12);
    blob(a, { r: [0.07, 0.27, 0.15], seg: 22, rings: 16, e: SURF.BASE, push: (d) => 1 - 0.35 * Math.max(0, -d[1]) * Math.max(0, -d[1]), col: (d) => mixc(dark, mixc(dark, belly, 0.35), sstep(0.0, 0.6, -d[0] * s)) });
    a.pop();
  }
  R.hand = [0, -0.45, 0.08]; R.hatY = 0.4; R.hatR = 0.27; R.height = 1.25; R.scarfY = 0.84; R.scarfR = 0.28;
  R.style = { waddle: true };
  R.mat = { rim: 1, spec: 0.35 };
  R.defaultHat = (g) => {
    blob(g, { c: [0, -0.06, 0], r: [0.28, 0.21, 0.28], seg: 32, rings: 20, cut: -0.06, col: (d) => mixc(pal.accent, '#000000', 0.12 * Math.abs(Math.sin(Math.atan2(d[0], d[2]) * 14))), e: SURF.FABRIC });
    latheS(g, [[0.272, -0.11], [0.292, -0.095], [0.295, -0.04], [0.283, -0.02], [0.27, -0.015]], { seg: 32, col: '#ffffff', e: SURF.FABRIC });
  };
  R.hatExtra = { pivot: [0, 0.16, 0], amp: 0.35, axis: 'z', build: (g) => { for (let i = 0; i < 9; i++) { const a = i * 2.4, rr = 0.045 * Math.sqrt((i + 0.5) / 9); blob(g, { c: [Math.cos(a) * rr, 0.06 + (i % 3 - 1) * 0.03, Math.sin(a) * rr], r: 0.05, seg: 12, rings: 8, col: '#ffffff', e: SURF.FUR }); } } };
  R.extras.push({ part: 'body', pivot: [0, 0.14, -0.34], axis: 'z', amp: 0.7, stiff: 45, build: (g) => { g.pushT(0, 0, 0, 0, 0.8); blob(g, { r: [0.06, 0.09, 0.025], seg: 12, rings: 8, col: dark, e: SURF.BASE }); g.pop(); } });
  return R;
}

// ---------- Gingersnap the Gingerbread Kid ----------
export function buildGingersnap(pal, o = {}) {
  const R = newRig(), P = R.parts, icing = pal.trim, cookie = pal.main, baked = mix(cookie, '#4a240c', 0.42), light = mix(cookie, '#ffd9a0', 0.22);
  // cookie dough: lighter in the middle, toasted round the edges
  const dough = (d) => mixc(mixc(light, cookie, sstep(0.95, 0.6, Math.abs(d[2]))), baked, sstep(0.42, 0.05, Math.abs(d[2])));
  const pipe = (g, pts, r = 0.016) => tube(g, pts, r, { seg: 8, sub: 4, col: icing, e: SURF.GLOSS });
  const zig = (zf, cx, cy, w, n, amp, lift = 0.008) => { const pts = []; for (let i = 0; i <= n; i++) { const x = cx - w + (2 * w * i) / n, y = cy + (i % 2 ? amp : -amp); pts.push([x, y, zf(x, y) + lift]); } return pts; };
  R.pivots = { legL: [-0.15, 0.45, 0], legR: [0.15, 0.45, 0], body: [0, 0.45, 0], head: [0, 0.48, 0], armL: [-0.34, 0.36, 0], armR: [0.34, 0.36, 0] };
  for (const k of ['legL', 'legR']) {
    const g = P[k], lo = { c: [0, -0.22, 0], r: [0.13, 0.25, 0.1] };
    blob(g, { ...lo, seg: 22, rings: 16, col: dough, e: SURF.SKIN, cut: -0.445 });
    pipe(g, zig(blobZ(lo), 0, -0.3, 0.07, 6, 0.014, 0.004), 0.012);
  }
  const b = P.body, bo = { c: [0, 0.2, 0], r: [0.34, 0.36, 0.17] };
  blob(b, { ...bo, seg: 32, rings: 22, col: dough, e: SURF.SKIN });
  const zb = blobZ(bo);
  pipe(b, loopOn(zb, 0, 0.18, 0.25, 0.27, 30, 0.006, (a) => 0.012 * Math.sin(a * 12)), 0.014);
  // glossy gumdrop buttons and a frosting bow tie
  for (let i = 0; i < 3; i++) { const y = 0.06 + i * 0.13; blob(b, { c: [0, y, zb(0, y) - 0.008], r: [0.048, 0.042, 0.03], seg: 16, rings: 10, col: C.gumdrops[(i + (o.v || 0)) % 5], e: SURF.GLOSS, push: (d) => 1 - 0.18 * Math.max(0, -d[1]) }); }
  for (const s of [-1, 1]) { b.pushT(s * 0.058, 0.47, zb(s * 0.06, 0.47) + 0.004, 0, 0, -s * 0.25); blob(b, { r: [0.055, 0.038, 0.02], seg: 14, rings: 10, col: pal.skin, e: SURF.GLOSS, push: (d) => 1 - 0.3 * Math.max(0, -d[0] * s) }); b.pop(); }
  blob(b, { c: [0, 0.47, zb(0, 0.47) + 0.012], r: [0.025, 0.025, 0.018], seg: 12, rings: 8, col: pal.skin, e: SURF.GLOSS });
  const h = P.head, ho = { c: [0, 0.24, 0], r: [0.3, 0.29, 0.16] };
  blob(h, { ...ho, seg: 34, rings: 24, col: dough, e: SURF.SKIN });
  const zf = blobZ(ho);
  pipe(h, loopOn(zf, 0, 0.24, 0.255, 0.245, 36, 0.004), 0.014);
  for (const s of [-1, 1]) eye(h, s * 0.1, 0.29, zf(s * 0.1, 0.29) - 0.034, 0.058, { side: s, iris: C.gumdrops[(o.v || 0) % 5 === 1 ? 3 : 4], lidCol: cookie, lash: baked, lid: 1.0, lower: 0.4 });
  for (const s of [-1, 1]) { const pts = []; for (let i = 0; i <= 4; i++) { const x = s * (0.06 + i * 0.022), y = 0.375 + 0.012 * Math.sin((i / 4) * Math.PI) - s * (x - s * 0.1) * 0.15; pts.push([x, y, zf(x, y) + 0.006]); } pipe(h, pts, 0.011); }
  mouth(h, zf, 0, 0.175, 0.085, 0.042, { open: 0.7, inside: '#4a1d10', tongueCol: '#ff7b8e' });
  for (const s of [-1, 1]) oval(h, zf, s * 0.17, 0.19, 0.032, 0.026, mix(BLUSH, '#ffffff', 0.15), { e: SURF.GLOSS, off: 0.004 });
  for (const s of [-1, 1]) {
    const a = P[s < 0 ? 'armL' : 'armR'], ao = { c: [0, -0.2, 0], r: [0.11, 0.25, 0.09] };
    blob(a, { ...ao, seg: 22, rings: 16, col: dough, e: SURF.SKIN });
    pipe(a, zig(blobZ(ao), 0, -0.3, 0.06, 5, 0.013, 0.004), 0.011);
  }
  R.hand = [0, -0.42, 0.06]; R.hatY = 0.55; R.hatR = 0.26; R.height = 1.35; R.scarfY = 0.5; R.scarfR = 0.2;
  R.mat = { rim: 0.9, spec: 0.24 };
  R.defaultHat = (g) => {
    // a candy-cane hair clip with twisting stripes
    tube(g, [[0, -0.05, -0.04], [0, 0.2, -0.04], [0, 0.32, -0.04], [0.06, 0.38, -0.04], [0.12, 0.35, -0.04], [0.14, 0.28, -0.04]], 0.04, { seg: 14, sub: 6, e: SURF.GLOSS, col: (t, a) => (Math.sin(t * 40 + a * 1) > 0 ? rgb(C.red) : rgb('#ffffff')) });
  };
  return R;
}

// ---------- Sprinkles the Reindeer ----------
export function buildSprinkles(pal, o = {}) {
  const R = newRig(), P = R.parts, cream = pal.trim, fur = pal.main, hoof = '#2e2420', fluff = mix(cream, '#ffffff', 0.4), dk = mix(fur, '#1a0d06', 0.35);
  R.pivots = { legL: [-0.13, 0.62, 0], legR: [0.13, 0.62, 0], body: [0, 0.6, 0], head: [0, 0.58, 0.04], armL: [-0.25, 0.44, 0], armR: [0.25, 0.44, 0] };
  for (const k of ['legL', 'legR']) {
    const g = P[k];
    latheS(g, [[0.0, 0.07], [0.105, 0.03], [0.108, -0.08], [0.08, -0.28], [0.06, -0.44], [0.064, -0.5]], { seg: 18, sub: 2, col: fur, e: SURF.FUR });
    fluffBand(g, -0.43, 0.062, 0.062, 0.07, 0.026, 7, fluff, { seg: 20 });
    for (const s of [-1, 1]) blob(g, { c: [s * 0.034, -0.565, 0.02], r: [0.038, 0.05, 0.06], seg: 14, rings: 10, col: hoof, e: SURF.GLOSS, cut: -0.6 });
  }
  const b = P.body;
  blob(b, { c: [0, 0.22, 0], r: [0.3, 0.37, 0.27], seg: 32, rings: 22, e: SURF.FUR, col: (d) => mixc(fur, cream, sstep(0.3, 0.6, d[2] - Math.abs(d[0]) * 0.6)) });
  for (let i = 0; i < 6; i++) { const a = -0.55 + i * 0.22; blob(b, { c: [Math.sin(a) * 0.12, 0.41 - Math.abs(a) * 0.08 - (i % 2) * 0.03, 0.2 + Math.cos(a) * 0.03], r: [0.055, 0.05, 0.04], seg: 12, rings: 8, col: fluff, e: SURF.FUR }); }
  // a velvet collar of bells
  tube(b, ringPts(0.48, 0.2, 0.2, 26), 0.03, { seg: 10, caps: 'none', col: C.redDark, e: SURF.FABRIC });
  for (const a of [-0.55, 0, 0.55]) bell(b, Math.sin(a) * 0.225, 0.42, Math.cos(a) * 0.225, a === 0 ? 0.048 : 0.034);
  const h = P.head;
  // one head with a soft muzzle pushed out of it (cream on the snout, rosy cheeks)
  const snout = (d) => sstep(0.45, 0.92, d[2]) * sstep(0.35, -0.45, d[1]);
  const ho = { c: [0, 0.22, 0], r: [0.22, 0.215, 0.205], push: (d) => 1 + 0.36 * snout(d) };
  blob(h, { ...ho, seg: 34, rings: 24, e: SURF.FUR, col: (d) => mixc(mixc(fur, cream, sstep(0.3, 0.7, snout(d) * 1.4)), BLUSH, 0.4 * Math.max(G(d, [0.6, -0.15, 0.75], 0.04), G(d, [-0.6, -0.15, 0.75], 0.04))) });
  const zf = blobZ(ho);
  blob(h, { c: [0, 0.16, zf(0, 0.16) - 0.012], r: [0.058, 0.05, 0.05], seg: 20, rings: 14, col: pal.skin, e: EMIT.WINDOW });
  blob(h, { c: [-0.02, 0.18, zf(0, 0.16) + 0.03], r: [0.016, 0.014, 0.006], seg: 10, rings: 6, col: '#ffffff', e: EMIT.GLOW });
  for (const s of [-1, 1]) eye(h, s * 0.088, 0.275, zf(s * 0.088, 0.275) - 0.03, 0.054, { side: s, iris: o.iris || '#7a4a2a', lidCol: fur, lidE: SURF.FUR, lash: '#1a0d06', lid: 0.98, lower: 0.38, lashes: true });
  for (const s of [-1, 1]) brow(h, zf, s * 0.09, 0.36, 0.06, 0.015, dk, { tilt: -s * 0.2 });
  mouth(h, zf, 0, 0.095, 0.045, 0.028, { open: 0.6, inside: '#4a1d14', line: 0.004 });
  for (let i = 0; i < 4; i++) lock(h, [[(i - 1.5) * 0.03, 0.41, 0.05], [(i - 1.5) * 0.045, 0.47, 0.08], [(i - 1.5) * 0.07, 0.5, 0.1]], 0.022, dk, { e: SURF.FUR });
  const ant = '#e8c9a0', antC = (t) => mixc(ant, '#fff4e0', t * 0.4);
  for (const s of [-1, 1]) {
    h.pushT(s * 0.1, 0.38, -0.02, 0, 0, -s * 0.35);
    tube(h, [[0, 0, 0], [s * 0.01, 0.18, 0], [s * 0.03, 0.36, -0.02]], (t) => 0.03 - t * 0.012, { seg: 10, col: antC, e: SURF.BASE });
    tube(h, [[s * 0.005, 0.17, 0], [s * 0.09, 0.24, 0.0], [s * 0.15, 0.28, -0.01]], (t) => 0.02 - t * 0.008, { seg: 8, col: antC, e: SURF.BASE });
    tube(h, [[s * 0.02, 0.29, -0.01], [-s * 0.03, 0.37, 0.02], [-s * 0.06, 0.42, 0.03]], (t) => 0.018 - t * 0.007, { seg: 8, col: antC, e: SURF.BASE });
    blob(h, { c: [s * 0.155, 0.29, -0.01], r: 0.026, seg: 12, rings: 8, col: C.lights[1], e: EMIT.TWINKLE });
    blob(h, { c: [-s * 0.065, 0.43, 0.03], r: 0.025, seg: 12, rings: 8, col: C.lights[3], e: EMIT.TWINKLE });
    blob(h, { c: [s * 0.03, 0.375, -0.02], r: 0.026, seg: 12, rings: 8, col: C.lights[0], e: EMIT.TWINKLE });
    h.pop();
  }
  for (const s of [-1, 1]) {
    const a = P[s < 0 ? 'armL' : 'armR'];
    latheS(a, [[0.0, 0.06], [0.07, 0.04], [0.075, -0.05], [0.064, -0.25], [0.058, -0.4], [0.062, -0.43]], { seg: 16, sub: 2, col: fur, e: SURF.FUR });
    fluffBand(a, -0.36, 0.06, 0.06, 0.065, 0.024, 7, fluff, { seg: 18 });
    blob(a, { c: [0, -0.48, 0.01], r: [0.058, 0.06, 0.058], seg: 16, rings: 10, col: hoof, e: SURF.GLOSS });
  }
  R.hand = [0, -0.5, 0.07]; R.hatY = 0.42; R.hatR = 0.22; R.height = 1.6; R.scarfY = 0.5; R.scarfR = 0.18;
  R.defaultHat = null;
  R.mat = { rim: 1.05, spec: 0.12 };
  // floppy ears and a fluffy tail
  for (const s of [-1, 1]) R.extras.push({ part: 'head', pivot: [s * 0.19, 0.31, -0.02], axis: 'z', amp: 0.45, stiff: 38, rest: -s * 1.25, build: (g) => {
    blob(g, { c: [0, 0.085, 0], r: [0.048, 0.1, 0.03], seg: 16, rings: 12, e: SURF.FUR, push: (d) => 1 - 0.35 * Math.max(0, d[1]) ** 2, col: (d) => mixc(fur, '#ffb3bd', 0.7 * sstep(0.2, 0.8, d[2]) * sstep(0.9, 0.3, Math.abs(d[1]))) });
  } });
  R.extras.push({ part: 'body', pivot: [0, 0.3, -0.29], axis: 'x', amp: 0.8, stiff: 40, build: (g) => {
    blob(g, { c: [0, 0.02, -0.03], r: [0.05, 0.065, 0.045], seg: 14, rings: 10, col: fur, e: SURF.FUR });
    for (let i = 0; i < 3; i++) blob(g, { c: [(i - 1) * 0.03, 0.05 + (i % 2) * 0.02, -0.07], r: 0.04, seg: 10, rings: 7, col: fluff, e: SURF.FUR });
  } });
  return R;
}

// ---------- Snow Imp (Adventure mischief-makers: cheeky, never scary) ----------
export function buildImp(pal) {
  const R = newRig(), P = R.parts, body = pal.main, frost = (d) => mixc(body, mixc(body, '#7fb6e8', 0.6), 0.5 * sstep(0.1, -0.9, d[1]));
  R.pivots = { legL: [-0.1, 0.28, 0], legR: [0.1, 0.28, 0], body: [0, 0.26, 0], head: [0, 0.4, 0], armL: [-0.24, 0.28, 0], armR: [0.24, 0.28, 0] };
  for (const k of ['legL', 'legR']) { latheS(P[k], [[0.0, 0.03], [0.06, 0.0], [0.052, -0.16], [0.044, -0.22]], { seg: 14, col: body, e: SURF.SNOW }); blob(P[k], { c: [0, -0.255, 0.04], r: [0.07, 0.045, 0.095], seg: 16, rings: 10, col: pal.accent, e: SURF.GLOSS, cut: -0.28 }); }
  const b = P.body;
  blob(b, { c: [0, 0.16, 0], r: [0.25, 0.26, 0.23], seg: 32, rings: 20, col: frost, e: SURF.SNOW });
  // little ice crystals down the back
  for (let i = 0; i < 4; i++) { b.pushT(-0.12 + i * 0.08, 0.28 - Math.abs(i - 1.5) * 0.03, -0.17, 0, -0.65, 0); latheS(b, [[0, 0], [0.04, 0.02], [0.03, 0.1], [0, 0.17]], { raw: true, seg: 6, col: pal.trim, e: EMIT.WINDOW }); b.pop(); }
  const h = P.head;
  const zf = head(h, [0, 0.18, 0], [0.28, 0.26, 0.26], body, { e: SURF.SNOW, blush: 0.25, tint: (d, k) => mixc(k, '#9ecbf2', 0.35 * sstep(0.0, -0.9, d[1])) });
  for (const s of [-1, 1]) eye(h, s * 0.098, 0.215, zf(s * 0.098, 0.215) - 0.03, 0.06, { side: s, iris: pal.skin, pupilSize: 0.3, lidCol: body, lidE: SURF.SNOW, lash: mix(pal.accent, '#000000', 0.4), lid: 1.08, lidTilt: -0.14, lower: 0.45 });
  for (const s of [-1, 1]) brow(h, zf, s * 0.1, 0.31, 0.07, 0.02, pal.accent, { tilt: s * 0.3, arch: 0.008 });
  mouth(h, zf, 0.012, 0.105, 0.07, 0.038, { open: 0.6, inside: '#1f2a4a', tongueCol: '#7fd4ff' });
  // pointy ears and a crown of ice crystals
  for (const s of [-1, 1]) { h.pushT(s * 0.25, 0.24, 0, s * 0.3, 0, -s * 1.15); latheS(h, [[0, -0.01], [0.055, 0.03], [0.04, 0.12], [0, 0.21]], { seg: 16, sz: 0.5, col: (t, a) => mixc(body, '#9ecbf2', 0.6 * sstep(0.3, 0.9, Math.cos(a))), e: SURF.SNOW }); h.pop(); }
  for (let i = 0; i < 5; i++) { h.pushT(-0.12 + i * 0.06, 0.4 - Math.abs(i - 2) * 0.025, -0.02, 0, (i % 2 ? -0.25 : 0.1), (i - 2) * 0.28); latheS(h, [[0, 0], [0.04, 0.02], [0.032, 0.1], [0, 0.19 - Math.abs(i - 2) * 0.03]], { raw: true, seg: 6, col: pal.trim, e: EMIT.WINDOW }); h.pop(); }
  for (const s of [-1, 1]) { const a = P[s < 0 ? 'armL' : 'armR']; latheS(a, [[0, 0.03], [0.045, 0.0], [0.035, -0.18], [0.04, -0.24]], { seg: 12, col: body, e: SURF.SNOW }); blob(a, { c: [0, -0.28, 0.01], r: 0.055, seg: 14, rings: 10, col: pal.accent, e: SURF.GLOSS }); }
  R.hand = [0, -0.3, 0.05]; R.hatY = 0.45; R.hatR = 0.27; R.height = 0.95; R.scarfY = 0.38; R.scarfR = 0.2;
  R.defaultHat = null;
  R.mat = { rim: 1.1, spec: 0.3 };
  return R;
}

export const RIG_BUILDERS = { jingle: buildJingle, frosty: buildFrosty, flurry: buildFlurry, waddles: buildWaddles, gingersnap: buildGingersnap, sprinkles: buildSprinkles, imp: buildImp };

export function buildRig(charId, paletteIndex = 0, opts = {}) {
  const def = CHARACTERS[charId] || CHARACTERS.jingle;
  const pal = opts.palette || def.palettes[Math.min(paletteIndex, def.palettes.length - 1)] || def.palettes[0];
  const R = RIG_BUILDERS[charId] ? RIG_BUILDERS[charId](pal, { ...opts, iris: pal.iris }) : buildJingle(pal, opts);
  if (pal.shiny) R.mat = { ...R.mat, spec: Math.max(R.mat.spec || 0, 0.45), sparkle: 0.5, rim: (R.mat.rim || 0.9) + 0.3 };
  return R;
}

// NPCs reuse player rigs with their own palettes and accessories.
const NPC_LOOKS = {
  elf: [
    { main: '#2fa45a', trim: '#f4c542', skin: '#f6c7a4', accent: '#e8364f' },
    { main: '#7a2e5a', trim: '#ffd166', skin: '#e9b48f', accent: '#ffffff', hat: 'hat_tophat', hair: '#d9d9d9' },
    { main: '#e8364f', trim: '#ffffff', skin: '#c98d6a', accent: '#2fa45a', hat: 'hat_santa', hair: '#2a1a12' },
    { main: '#3e7d3a', trim: '#d9a441', skin: '#f2c19e', accent: '#7a4a2c', hat: 'hat_beanie', hair: '#c8642a' },
    { main: '#4a6fa5', trim: '#ffc93c', skin: '#a8714f', accent: '#ff8c2b', hat: 'hat_earmuffs', hair: '#3a2416' },
  ],
  bear: [{ main: '#fff8ec', trim: '#e8364f', skin: '#2b2b33', accent: '#e8364f' }],
  snowman: [{ main: '#f7fbff', trim: '#3d9bff', skin: '#ff8c2b', accent: '#1d2433', hat: 'hat_beanie' }, { main: '#f7fbff', trim: '#e8364f', skin: '#ff8c2b', accent: '#1d2433', hat: 'hat_crown' }],
  ginger: [{ main: '#c98a4b', trim: '#ffffff', skin: '#ff5c8a', accent: '#3ec46d' }],
};
export function buildNpcRig(model, look = 0) {
  const pal = (NPC_LOOKS[model] || NPC_LOOKS.elf)[look] || NPC_LOOKS[model][0];
  let R;
  if (model === 'bear') { R = buildFlurry(pal, { bear: true, iris: '#3a2a1a' }); R.npcHat = null; }
  else if (model === 'snowman') R = buildFrosty(pal);
  else if (model === 'ginger') R = buildGingersnap(pal, { v: 2 });
  else R = buildJingle(pal, { hair: pal.hair });
  R.npcHat = pal.hat || null;
  R.npcPal = pal;
  if (model === 'bear') {
    // an apron, tied on
    const b = R.parts.body, zb = blobZ({ c: [0, 0.48, 0], r: [0.55, 0.57, 0.5] });
    patch(b, (x, y) => zb(x, y), -0.26, 0.26, (x) => 0.78 - Math.abs(x) * 0.2, () => 0.02, pal.trim, { off: 0.03, cols: 16, rows: 10, e: SURF.FABRIC });
    patch(b, (x, y) => zb(x, y), -0.1, 0.1, () => 0.6, () => 0.47, '#ffffff', { off: 0.034, cols: 8, rows: 3, e: SURF.FABRIC });
  }
  return R;
}
