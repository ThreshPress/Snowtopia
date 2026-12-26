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
import { MOB_BUILDERS } from './mobs.js';
import { buildWalrus, buildGull, racerKit, stationKit } from './harbour.js';
import { CHARACTERS } from '../../../../shared/content/characters.js';
import { SURF, EMIT as SEMIT, TAU, rgb, mixc, hexOf, sstep, clamp, lowRes, puffRing, fluffBand, blob, blobZ, latheS, tube, eye, patch, oval, brow, mouth, lock, loopOn, ringPts, stripes, ellZ, maxZ, faceBegin, faceEnd } from './sculpt.js';

const mix = (a, b, t) => hexOf(mixc(a, b, t));

export function newRig() {
  return { parts: { body: new GB(), head: new GB(), armL: new GB(), armR: new GB(), legL: new GB(), legR: new GB() }, pivots: {}, hand: [0, -0.45, 0.06], hatY: 0.45, hatR: 0.25, style: {}, height: 1.5, scarfY: 0.5, scarfR: 0.22, extras: [], mat: {}, ao: { k: 0.55, max: 0.22, grad: 0.06 } };
}

// ---------- shared pieces ----------
// a head in one even skin colour (no rosy cheeks since v0.21: they looked silly); returns the face surface for decals
export function head(g, c, r, skin, o = {}) {
  const push = o.push;
  const col = (d) => (o.tint ? o.tint(d, rgb(skin)) : rgb(skin));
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
    if (Math.cos(a) > 0.2 && !lowRes()) bell(b, Math.sin(a) * 0.226, 0.374, Math.cos(a) * 0.226, 0.024);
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
    latheS(g, [[0.25, -0.055], [0.284, -0.04], [0.292, 0.01], [0.282, 0.055], [0.236, 0.075]], { seg: 32, col: pal.trim, e: SURF.FUR });
    tube(g, [[0, 0.02, 0], [0, 0.24, -0.03], [0, 0.4, -0.08], [0, 0.48, -0.15]], (t) => 0.24 * Math.pow(1 - t, 0.95) + 0.038, { seg: 26, sub: 6, caps: 'none', col: (t) => mixc(pal.main, mixc(pal.main, '#ffffff', 0.12), t), e: SURF.FABRIC });
  };
  R.hatExtra = { pivot: [0, 0.48, -0.15], amp: 0.5, axis: 'x', build: (g) => { tube(g, [[0, 0, 0], [0, 0.0, -0.07], [0, -0.05, -0.13], [0, -0.11, -0.16]], (t) => 0.038 * (1 - t * 0.6), { seg: 14, col: pal.main, e: SURF.FABRIC, caps: 'end' }); bell(g, 0, -0.14, -0.165, 0.04); } };
  return R;
}

// ---------- Snowby the Snowman (id: frosty) ----------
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
  const zf = head(h, [0, 0.24, 0], [0.29, 0.28, 0.285], snow, { e: SURF.SNOW, tint: (d, k) => mixc(k, '#b9cce8', 0.45 * sstep(0.0, -0.95, d[1])) });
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
  blob(h, { ...fo, seg: 30, rings: 20, e: SURF.SKIN, col: face });
  const zf = blobZ(fo);
  for (const s of [-1, 1]) eye(h, s * 0.105, 0.265, zf(s * 0.105, 0.265) - 0.036, 0.066, { side: s, iris: o.iris || pal.iris || '#3aa0ff', lidCol: face, lash: mix(face, '#1d1a3a', 0.65), lid: 0.98, lower: 0.42 });
  for (const s of [-1, 1]) brow(h, zf, s * 0.11, 0.352, 0.08, 0.022, o.bear ? mix(furCol, '#6a6a7a', 0.5) : mix(face, pal.trim, 0.7), { tilt: -s * 0.22, arch: 0.012 });
  // a little heart nose, a big happy smile
  blob(h, { c: [0, 0.192, zf(0, 0.192) - 0.004], r: [0.05, 0.036, 0.035], seg: 18, rings: 12, col: nose, e: SURF.GLOSS, push: (d) => 1 + 0.18 * Math.max(0, d[1]) * Math.abs(d[0]) * 1.6 - 0.25 * Math.max(0, -d[1]) * (1 - Math.abs(d[0])) });
  mouth(h, zf, 0, 0.142, 0.085, 0.05, { open: 0.72, inside: '#3a1f4a', tongueCol: '#ff7fa0' });
  // round ears, and a soft swirl of fur on top
  for (const s of [-1, 1]) {
    blob(h, { c: [s * 0.29, 0.48, -0.03], r: [0.105, 0.1, 0.055], seg: 18, rings: 12, col: furCol, e: SURF.FUR });
    blob(h, { c: [s * 0.29, 0.475, 0.0], r: [0.062, 0.058, 0.03], seg: 14, rings: 8, col: mix(face, '#ffb3c0', 0.3), e: SURF.SKIN }); // (inside the ears)
  }
  // a soft swirl of fur on top and fluffy fur at the sides of the head
  tube(h, [[-0.05, 0.56, 0.0], [0.02, 0.63, 0.02], [0.08, 0.62, 0.0], [0.07, 0.57, -0.02]], (t) => 0.055 * (1 - t * 0.6), { seg: 12, col: furCol, e: SURF.FUR });
  for (const s of [-1, 1]) for (let i = 0; i < 2; i++) blob(h, { c: [s * 0.33, 0.2 - i * 0.08, 0.06 - i * 0.04], r: [0.07, 0.06, 0.06], seg: 12, rings: 8, col: i ? shade : furCol, e: SURF.FUR });
  for (const s of [-1, 1]) {
    const a = P[s < 0 ? 'armL' : 'armR'];
    // a thick, soft arm with a little bend at the elbow
    tube(a, [[0, 0.05, -0.01], [s * 0.025, -0.24, 0.0], [0, -0.59, 0.055]], (t) => 0.148 - 0.034 * t, { seg: 18, sub: 4, col: furCol, e: SURF.FUR, caps: 'start' });
    // big soft paws: a palm, three chunky fingers, a thumb
    blob(a, { c: [0, -0.645, 0.06], r: [0.13, 0.13, 0.11], seg: 18, rings: 12, col: face, e: SURF.SKIN });
    for (let i = -1; i <= 1; i++) blob(a, { c: [i * 0.058, -0.76, 0.1], r: [0.04, 0.052, 0.04], seg: 10, rings: 6, col: face, e: SURF.SKIN });
    blob(a, { c: [-s * 0.1, -0.63, 0.12], r: [0.042, 0.046, 0.042], seg: 10, rings: 6, col: face, e: SURF.SKIN });
  }
  R.hand = [0, -0.7, 0.1]; R.hatY = 0.6; R.hatR = 0.34; R.fit = [0.47, 0.315]; R.height = 1.95; R.scarfY = 0.98; R.scarfR = 0.34;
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
  const zf = head(h, [0, 0.18, 0], [0.29, 0.28, 0.28], dark, { e: SURF.BASE });
  // a heart-shaped white face: two rounds round the eyes and the cheeks below
  for (const s of [-1, 1]) oval(h, zf, s * 0.1, 0.2, 0.105, 0.115, belly, { cols: 14, rows: 8, off: 0.0028, e: SURF.BASE });
  oval(h, zf, 0, 0.12, 0.15, 0.085, belly, { cols: 14, rows: 6, off: 0.0031, e: SURF.BASE });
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
  R.hand = [0, -0.45, 0.08]; R.hatY = 0.4; R.hatR = 0.27; R.fit = [0.365, 0.262]; R.height = 1.25; R.scarfY = 0.84; R.scarfR = 0.28;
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
  for (const s of [-1, 1]) {
    const a = P[s < 0 ? 'armL' : 'armR'], ao = { c: [0, -0.2, 0], r: [0.11, 0.25, 0.09] };
    blob(a, { ...ao, seg: 22, rings: 16, col: dough, e: SURF.SKIN });
    pipe(a, zig(blobZ(ao), 0, -0.3, 0.06, 5, 0.013, 0.004), 0.011);
  }
  R.hand = [0, -0.42, 0.06]; R.hatY = 0.55; R.hatR = 0.26; R.fit = [0.44, 0.262]; R.height = 1.35; R.scarfY = 0.5; R.scarfR = 0.2;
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
  // one head with a soft muzzle pushed out of it (cream on the snout)
  const snout = (d) => sstep(0.45, 0.92, d[2]) * sstep(0.35, -0.45, d[1]);
  const ho = { c: [0, 0.22, 0], r: [0.22, 0.215, 0.205], push: (d) => 1 + 0.36 * snout(d) };
  blob(h, { ...ho, seg: 34, rings: 24, e: SURF.FUR, col: (d) => mixc(fur, cream, sstep(0.3, 0.7, snout(d) * 1.4)) });
  const zf = blobZ(ho);
  blob(h, { c: [0, 0.16, zf(0, 0.16) - 0.012], r: [0.058, 0.05, 0.05], seg: 20, rings: 14, col: pal.skin, e: EMIT.SOFT });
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
  R.hand = [0, -0.5, 0.07]; R.hatY = 0.42; R.hatR = 0.22; R.fit = [0.385, 0.224]; R.height = 1.6; R.scarfY = 0.5; R.scarfR = 0.18;
  R.defaultHat = null;
  R.mat = { rim: 1.05, spec: 0.12 };
  // floppy ears and a fluffy tail
  for (const s of [-1, 1]) R.extras.push({ part: 'head', pivot: [s * 0.19, 0.31, -0.02], axis: 'z', amp: 0.45, stiff: 38, rest: -s * 1.25, build: (g) => {
    blob(g, { c: [0, 0.085, 0], r: [0.048, 0.1, 0.03], seg: 16, rings: 12, e: SURF.FUR, push: (d) => 1 - 0.35 * Math.max(0, d[1]) ** 2, col: (d) => mixc(fur, '#ffb3bd', 0.7 * sstep(0.2, 0.8, d[2]) * sstep(0.9, 0.3, Math.abs(d[1]))) });
  } });
  R.extras.push({ part: 'body', pivot: [0, 0.3, -0.29], axis: 'x', amp: 0.8, stiff: 40, build: (g) => {
    blob(g, { c: [0, 0.01, 0.005], r: [0.052, 0.065, 0.07], seg: 14, rings: 10, col: fur, e: SURF.FUR });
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
  const zf = head(h, [0, 0.18, 0], [0.28, 0.26, 0.26], body, { e: SURF.SNOW, tint: (d, k) => mixc(k, '#9ecbf2', 0.35 * sstep(0.0, -0.9, d[1])) });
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

export const RIG_BUILDERS = { ...MOB_BUILDERS, gull: buildGull, jingle: buildJingle, frosty: buildFrosty, flurry: buildFlurry, waddles: buildWaddles, gingersnap: buildGingersnap, sprinkles: buildSprinkles, imp: buildImp, jack: buildJack, jackfrost: buildJack, thunderpaw: (pal) => buildThunderpaw(pal) };

export function buildRig(charId, paletteIndex = 0, opts = {}) {
  const def = CHARACTERS[charId] || CHARACTERS.jingle;
  const pal = opts.palette || def.palettes[Math.min(paletteIndex, def.palettes.length - 1)] || def.palettes[0];
  // opts.face: keep the eyes, lids and mouth as their own pieces (CharacterView's close-up build animates them)
  if (opts.face) faceBegin();
  const R = RIG_BUILDERS[charId] ? RIG_BUILDERS[charId](pal, { ...opts, iris: pal.iris }) : buildJingle(pal, opts);
  if (opts.face) R.face = faceEnd();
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
    // Tinsel, the workshop foreman: twelve-bell hat, clipboard, whistle
    { main: '#c8283c', trim: '#ffd166', skin: '#f3cba8', accent: '#2fa45a', hat: 'hat_bells', hair: '#d9822b', clipboard: true, whistle: true },
    // Nutmeg, the toymaker: goggles up on her forehead, a leather apron
    { main: '#8a5a2b', trim: '#e8b04a', skin: '#c98d6a', accent: '#ff8c2b', hair: '#3a2416', goggles: true, apron: '#5a3a24' },
    // Ziggy, who teaches everybody to ski (v0.44): bright as a sweet shop, goggles always ready
    { main: '#ff5fa6', trim: '#ffe04d', skin: '#e9b48f', accent: '#22b8a4', hair: '#e8742a', goggles: true, whistle: true },
  ],
  santa: [{ main: '#d42a3a', trim: '#fbf8f2', skin: '#f2c4a2', accent: '#23201f' }],
  mrsclaus: [{ main: '#c8283c', trim: '#fbf8f2', skin: '#f0c2a0', accent: '#2fa45a', hair: '#eceef4' }],
  bear: [{ main: '#fff8ec', trim: '#e8364f', skin: '#2b2b33', accent: '#e8364f' }],
  snowman: [{ main: '#f7fbff', trim: '#3d9bff', skin: '#ff8c2b', accent: '#1d2433', hat: 'hat_beanie' }, { main: '#f7fbff', trim: '#e8364f', skin: '#ff8c2b', accent: '#1d2433', hat: 'hat_crown' }],
  ginger: [{ main: '#c98a4b', trim: '#ffffff', skin: '#ff5c8a', accent: '#3ec46d' }],
  // the mountain (v0.24)
  // Jack Frost, in his seat at the festival table (v0.34)
  jack: [CHARACTERS.jack.palettes[0]],
  bjorn: [{ main: '#c8283c', trim: '#1d1a1f', skin: '#e9b48f', accent: '#3a5a8a', hair: '#b05a26' }],
  thunderpaw: [CHARACTERS.thunderpaw.palettes[0]],
  // the harbour (v0.31): Captain Grumbleton; Torpedo, Zip, Splash and Pebble of the Waddle Gang
  walrus: [{ main: '#24427c', trim: '#ffd166', skin: '#a9806f', accent: '#e8364f' }],
  penguin: [
    { main: '#2a3350', skin: '#ffffff', trim: '#ff9a2e', accent: '#e8364f', band: '#e8364f', num: 1, lens: '#ffb03a' }, { main: '#2f4a5c', skin: '#fffdf4', trim: '#ffab3d', accent: '#2fa45a', band: '#2fa45a', num: 2, lens: '#8dffb0' },
    { main: '#3a3a6a', skin: '#ffffff', trim: '#ff8f3a', accent: '#3d9bff', band: '#3d9bff', num: 3, lens: '#8fd4ff' }, { main: '#4a4458', skin: '#fff6ea', trim: '#ffb84a', accent: '#b56bff', band: '#b56bff', num: 4, lens: '#e6b8ff' },
    // Stationmaster Flapjack of the Whoosh (v0.37)
    { main: '#2c3e56', skin: '#ffffff', trim: '#ff9a2e', accent: '#c8283c', station: true },
  ],
};
export function buildNpcRig(model, look = 0, opts = {}) {
  const pal = (NPC_LOOKS[model] || NPC_LOOKS.elf)[look] || NPC_LOOKS[model][0];
  let R;
  if (opts.face) faceBegin();
  if (model === 'bear') { R = buildFlurry(pal, { bear: true, iris: '#3a2a1a' }); R.npcHat = null; }
  else if (model === 'santa') R = buildSanta(pal);
  else if (model === 'mrsclaus') R = buildMrsClaus(pal);
  else if (model === 'snowman') R = buildFrosty(pal);
  else if (model === 'ginger') R = buildGingersnap(pal, { v: 2 });
  else if (model === 'bjorn') R = buildBjorn(pal);
  else if (model === 'thunderpaw') R = buildThunderpaw(pal);
  else if (model === 'jack') { // (at the party, in two party hats at once)
    R = buildJack(pal); const h = R.parts.head;
    for (const [x, y, z, rz, rx, a, b] of [[-0.085, 0.4, 0.075, 0.3, 0.12, '#e8364f', '#ffd23f'], [0.1, 0.4, 0.05, -0.42, 0.05, '#2fa45a', '#ffffff']]) { h.pushT(x, y, z, 0, rx, rz); latheS(h, [[0.105, 0], [0.07, 0.115], [0.032, 0.235], [0.0, 0.31]], { seg: 18, sub: 2, col: (t) => (Math.sin(t * 17) > 0.3 ? rgb(b) : rgb(a)), e: SURF.FABRIC }); blob(h, { c: [0, 0.31, 0], r: 0.036, seg: 10, rings: 8, col: '#fff4c8', e: SURF.FUR }); h.pop(); }
  }
  else if (model === 'walrus') R = buildWalrus(pal);
  else if (model === 'penguin') { R = buildWaddles(pal); if (pal.station) stationKit(R); else racerKit(R, pal); }
  else R = buildJingle(pal, { hair: pal.hair });
  if (opts.face) R.face = faceEnd();
  R.npcHat = pal.hat || null;
  R.npcPal = pal;
  if (model === 'elf') elfKit(R, pal);
  if (model === 'bear') {
    // an apron, tied on
    const b = R.parts.body, zb = blobZ({ c: [0, 0.48, 0], r: [0.55, 0.57, 0.5] });
    patch(b, (x, y) => zb(x, y), -0.26, 0.26, (x) => 0.78 - Math.abs(x) * 0.2, () => 0.02, pal.trim, { off: 0.03, cols: 16, rows: 10, e: SURF.FABRIC });
    patch(b, (x, y) => zb(x, y), -0.1, 0.1, () => 0.6, () => 0.47, '#ffffff', { off: 0.034, cols: 8, rows: 3, e: SURF.FABRIC });
  }
  return R;
}

// ---------- The cast of The Melted Invitation (v0.22) ----------
// round wire spectacles on a face: two rims, a bridge, and arms back toward the ears
function specs(h, zf, ex, ey, r, col = C.gold) {
  for (const s of [-1, 1]) {
    const cx = s * ex, pts = [];
    for (let i = 0; i <= 22; i++) { const a = (i / 22) * TAU, x = cx + Math.cos(a) * r, y = ey + Math.sin(a) * r; pts.push([x, y, zf(x, y) + 0.016]); }
    tube(h, pts, 0.0065, { seg: 6, raw: true, col, e: SURF.GLOSS, caps: 'none' });
    const x0 = s * (ex + r), z0 = zf(x0, ey) + 0.01;
    tube(h, [[x0, ey, z0], [s * (ex + r + 0.028), ey + 0.006, z0 - 0.07], [s * (ex + r + 0.04), ey + 0.012, z0 - 0.17]], 0.006, { seg: 5, col, e: SURF.GLOSS, caps: 'end' });
  }
  const bx = ex - r;
  tube(h, [[-bx, ey + 0.004, zf(-bx, ey) + 0.016], [0, ey + 0.014, zf(0, ey + 0.014) + 0.022], [bx, ey + 0.004, zf(bx, ey) + 0.016]], 0.006, { seg: 5, col, e: SURF.GLOSS, caps: 'none' });
}
// an apron (or any panel over the front of a turned garment): part of a turn just outside the garment's profile
function apronPanel(g, prof, col, o = {}) {
  latheS(g, prof, { seg: 22, sub: 3, a0: -(o.half ?? 0.75), arc: 2 * (o.half ?? 0.75), e: o.e ?? SURF.FABRIC, col, wave: o.scallop ? (a, t) => [0, t < 0.02 ? -0.016 * Math.pow(0.5 + 0.5 * Math.cos(a * 22), 2) : 0] : undefined });
}

// ---------- Santa ----------
export function buildSanta(pal) {
  const R = newRig(), P = R.parts, red = pal.main, fur = pal.trim, skin = pal.skin, boot = pal.accent, beard = '#f7f7f3';
  const redD = mix(red, '#3a0710', 0.4), beardS = mix(beard, '#c9d2e0', 0.5);
  R.pivots = { legL: [-0.17, 0.42, 0], legR: [0.17, 0.42, 0], body: [0, 0.42, 0], head: [0, 0.98, 0.03], armL: [-0.47, 0.79, 0], armR: [0.47, 0.79, 0] };
  for (const k of ['legL', 'legR']) {
    const g = P[k];
    tube(g, [[0, 0.02, 0], [0, -0.15, 0.0], [0, -0.28, 0.01]], (t) => 0.125 - 0.02 * t, { seg: 16, col: red, e: SURF.FABRIC, caps: 'start' });
    // big glossy black boots with a turned-down fur cuff
    blob(g, { c: [0, -0.31, 0.01], r: [0.118, 0.1, 0.118], seg: 16, rings: 10, col: boot, e: SURF.GLOSS });
    blob(g, { c: [0, -0.362, 0.07], r: [0.124, 0.066, 0.19], seg: 18, rings: 10, col: boot, e: SURF.GLOSS, cut: -0.412 });
    blob(g, { c: [0, -0.41, 0.07], r: [0.127, 0.012, 0.192], seg: 14, rings: 5, col: '#14110f', e: SURF.BASE });
    fluffBand(g, -0.19, 0.116, 0.116, 0.07, 0.035, 8, fur);
  }
  const b = P.body;
  // a round jolly belly in the red coat (deeper red low down), the coat's skirt and its fur hem
  const bo = { c: [0, 0.38, 0.04], r: [0.5, 0.5, 0.47], push: (d) => 1 + 0.05 * Math.max(0, -d[1]) - 0.14 * Math.max(0, d[1]) * Math.max(0, d[1]) };
  blob(b, { ...bo, seg: 40, rings: 28, e: SURF.FABRIC, col: (d) => mixc(red, redD, 0.45 * sstep(0.2, -0.9, d[1])) });
  const zb = blobZ(bo);
  latheS(b, [[0.42, -0.15], [0.465, -0.07], [0.495, 0.08], [0.5, 0.26]], { c: [0, 0, 0.04], sz: 0.94, seg: 40, col: redD, e: SURF.FABRIC });
  b.pushT(0, 0, 0.04); fluffBand(b, -0.05, 0.47, 0.44, 0.11, 0.05, 13, fur); b.pop();
  // broad shoulders and a fur collar
  blob(b, { c: [0, 0.8, -0.01], r: [0.37, 0.22, 0.33], seg: 30, rings: 20, col: red, e: SURF.FABRIC });
  fluffBand(b, 1.0, 0.19, 0.18, 0.09, 0.06, 10, fur);
  // the fur strip down the front, from the collar to the hem (soft puffs on the coat's surface)
  const front = (y) => Math.max(zb(0, y), y < 0.28 ? 0.04 + 0.94 * (0.42 + (0.5 - 0.42) * sstep(-0.15, 0.26, y)) : -9);
  for (let y = -0.06; y <= 0.86; y += 0.07) if (Math.abs(y - 0.36) > 0.06) blob(b, { c: [0, y, front(y) - 0.012], r: [0.068, 0.052, 0.034], seg: 12, rings: 8, col: fur, e: SURF.FUR });
  // a wide black belt with a big gold buckle
  tube(b, ringPts(0.36, 0.506, 0.478, 36, 0, 0.04), 0.052, { seg: 8, raw: true, col: '#221a17', e: SURF.GLOSS, caps: 'none' });
  blob(b, { c: [0, 0.36, 0.54], r: [0.09, 0.075, 0.022], seg: 14, rings: 8, col: C.gold, e: SURF.GLOSS });
  blob(b, { c: [0, 0.36, 0.556], r: [0.052, 0.038, 0.012], seg: 12, rings: 6, col: '#221a17', e: SURF.GLOSS });
  const h = P.head, HY = 0.22;
  const zf = head(h, [0, HY, 0], [0.25, 0.25, 0.24], skin);
  for (const s of [-1, 1]) blob(h, { c: [s * 0.243, HY, -0.01], r: [0.034, 0.058, 0.044], seg: 12, rings: 8, col: skin, e: SURF.SKIN });
  // kind, twinkly eyes behind little gold spectacles, big snowy brows, a round button nose
  const ex = 0.088, ey = HY + 0.03, er = 0.047;
  for (const s of [-1, 1]) eye(h, s * ex, ey, zf(s * ex, ey) - er * 0.5, er, { side: s, iris: '#3a7bd5', lidCol: skin, lash: '#7a6a60', lid: 1.12, lower: 0.44 });
  specs(h, zf, ex, ey, er * 1.45);
  for (const s of [-1, 1]) brow(h, zf, s * 0.095, ey + 0.088, 0.095, 0.032, beard, { tilt: -s * 0.12, arch: 0.016, e: SURF.FUR, off: 0.008 });
  blob(h, { c: [0, HY - 0.035, zf(0, HY - 0.035) - 0.004], r: [0.043, 0.039, 0.037], seg: 14, rings: 10, col: mix(skin, '#d98a6e', 0.32), e: SURF.SKIN });
  // the beard: big, soft and snowy, coming to a round point on his chest, with fluffy tufts at the bottom
  const bd = { c: [0, HY - 0.2, 0.085], r: [0.235, 0.2, 0.19], push: (d) => 1 + 0.45 * Math.pow(Math.max(0, -d[1]), 1.5) - 0.15 * Math.max(0, d[1]) };
  blob(h, { ...bd, seg: 30, rings: 20, col: (d) => mixc(beard, beardS, 0.5 * sstep(0.1, -0.95, d[1])), e: SURF.FUR });
  for (let i = -2; i <= 2; i++) clump(h, i * 0.075, HY - 0.4 + Math.abs(i) * 0.05, 0.17 - Math.abs(i) * 0.04, i * 0.1, -1, 0.25, 0.09, 0.045, i % 2 ? beardS : beard);
  for (const s of [-1, 1]) blob(h, { c: [s * 0.212, HY - 0.03, 0.05], r: [0.06, 0.12, 0.085], seg: 14, rings: 10, col: beard, e: SURF.FUR });
  const zm = maxZ(zf, blobZ(bd));
  // a curly moustache over a smile
  for (const s of [-1, 1]) lock(h, [[s * 0.008, HY - 0.07, zm(s * 0.008, HY - 0.07) + 0.01], [s * 0.075, HY - 0.088, zm(s * 0.075, HY - 0.088) + 0.008], [s * 0.145, HY - 0.07, zm(s * 0.145, HY - 0.07) - 0.004], [s * 0.168, HY - 0.035, zm(s * 0.168, HY - 0.035) - 0.03]], 0.042, beard, { e: SURF.FUR });
  mouth(h, zm, 0, HY - 0.118, 0.05, 0.034, { open: 0.75, inside: '#6a2430' });
  // snowy hair round the back and sides, under the hat
  blob(h, { c: [0, HY + 0.01, -0.035], r: [0.262, 0.225, 0.245], seg: 28, rings: 18, col: beard, e: SURF.FUR, keep: (d) => d[2] < 0.25 });
  for (const s of [-1, 1]) {
    const a = P[s < 0 ? 'armL' : 'armR'];
    // big red sleeves (angled out round the belly), fur cuffs, white gloves
    blob(a, { c: [s * 0.01, 0.0, -0.01], r: [0.13, 0.13, 0.13], seg: 16, rings: 10, col: red, e: SURF.FABRIC });
    tube(a, [[0, 0.02, -0.01], [s * 0.045, -0.2, 0.03], [s * 0.075, -0.41, 0.1]], (t) => 0.118 - 0.018 * t, { seg: 18, sub: 4, col: red, e: SURF.FABRIC, caps: 'start' });
    a.pushT(s * 0.075, -0.43, 0.1); fluffBand(a, 0.04, 0.098, 0.098, 0.07, 0.035, 7, fur); a.pop();
    mitten(a, s * 0.075, -0.545, 0.11, '#f4f1ea', s, null, 1.25);
  }
  R.hand = [0.075, -0.57, 0.13]; R.hatY = 0.4; R.hatR = 0.26; R.height = 2.0; R.scarfY = 0.98; R.scarfR = 0.22;
  R.mat = { rim: 1, spec: 0.12 };
  // his hat: a floppy red cap with a fur brim, and a pompom that swings
  R.defaultHat = (g) => {
    tube(g, [[0, 0.03, 0], [0, 0.22, -0.04], [0.05, 0.36, -0.12], [0.12, 0.4, -0.22]], (t) => 0.245 * Math.pow(1 - t, 0.9) + 0.035, { seg: 26, sub: 6, caps: 'none', col: (t) => mixc(red, mixc(red, '#ffffff', 0.08), t), e: SURF.FABRIC });
    latheS(g, [[0.25, -0.07], [0.29, -0.05], [0.3, 0.0], [0.29, 0.05], [0.25, 0.07]], { seg: 32, col: fur, e: SURF.FUR });
  };
  R.hatExtra = { pivot: [0.12, 0.4, -0.22], amp: 0.45, axis: 'x', build: (g) => blob(g, { c: [0.02, -0.05, -0.03], r: 0.078, seg: 14, rings: 10, col: fur, e: SURF.FUR }) };
  return R;
}

// ---------- Mrs. Claus ----------
export function buildMrsClaus(pal) {
  const R = newRig(), P = R.parts, red = pal.main, fur = pal.trim, skin = pal.skin, hair = pal.hair || '#eceef4', apron = '#fbf7ee';
  const redD = mix(red, '#3a0710', 0.4);
  R.pivots = { legL: [-0.1, 0.4, 0], legR: [0.1, 0.4, 0], body: [0, 0.4, 0], head: [0, 0.74, 0.02], armL: [-0.3, 0.6, 0], armR: [0.3, 0.6, 0] };
  for (const k of ['legL', 'legR']) {
    const g = P[k];
    tube(g, [[0, -0.05, 0], [0, -0.3, 0.01]], 0.05, { seg: 10, col: '#f2ece4', e: SURF.FABRIC });
    blob(g, { c: [0, -0.355, 0.04], r: [0.07, 0.05, 0.11], seg: 14, rings: 8, col: '#2b2020', e: SURF.GLOSS, cut: -0.4 });
  }
  const b = P.body;
  // a long red dress with a fur hem, a frilly white apron, the bodice and a soft fur collar
  latheS(b, [[0.4, -0.34], [0.41, -0.3], [0.37, -0.05], [0.31, 0.15], [0.25, 0.3], [0.23, 0.38]], { seg: 40, sub: 3, e: SURF.FABRIC, col: (t) => mixc(redD, red, sstep(0, 0.5, t)) });
  fluffBand(b, -0.25, 0.4, 0.4, 0.1, 0.045, 14, fur);
  apronPanel(b, [[0.418, -0.21], [0.388, -0.05], [0.333, 0.12], [0.285, 0.26]], apron, { half: 0.78, scallop: true });
  tube(b, ringPts(0.27, 0.279, 0.279, 32), 0.012, { seg: 6, raw: true, col: apron, e: SURF.FABRIC, caps: 'none' });
  for (const s of [-1, 1]) blob(b, { c: [s * 0.05, 0.27, -0.285], r: [0.05, 0.028, 0.02], seg: 10, rings: 6, col: apron, e: SURF.FABRIC });
  blob(b, { c: [0, 0.46, 0.0], r: [0.25, 0.23, 0.225], seg: 30, rings: 20, col: red, e: SURF.FABRIC });
  fluffBand(b, 0.69, 0.15, 0.14, 0.09, 0.06, 10, fur);
  const h = P.head, HY = 0.2;
  const zf = head(h, [0, HY, 0], [0.235, 0.235, 0.225], skin);
  blob(h, { c: [0, -0.01, -0.01], r: [0.095, 0.12, 0.09], seg: 18, rings: 12, col: skin, e: SURF.SKIN }); // (her neck)
  for (const s of [-1, 1]) blob(h, { c: [s * 0.228, HY, -0.01], r: [0.03, 0.05, 0.038], seg: 12, rings: 8, col: skin, e: SURF.SKIN });
  const ex = 0.083, ey = HY + 0.012, er = 0.05;
  for (const s of [-1, 1]) eye(h, s * ex, ey, zf(s * ex, ey) - er * 0.52, er, { side: s, iris: '#5a8a4a', lidCol: skin, lash: '#4a3a34', lid: 1.08, lower: 0.42, lashes: true });
  specs(h, zf, ex, ey, er * 1.4);
  for (const s of [-1, 1]) brow(h, zf, s * 0.09, ey + 0.085, 0.07, 0.016, mix(hair, '#8a909a', 0.45), { tilt: -s * 0.2, arch: 0.012 });
  blob(h, { c: [0, HY - 0.035, zf(0, HY - 0.035) - 0.006], r: [0.03, 0.026, 0.028], seg: 12, rings: 8, col: mix(skin, '#e0907a', 0.25), e: SURF.SKIN });
  mouth(h, zf, 0, HY - 0.092, 0.05, 0.032, { open: 0.75 });
  // snowy hair swept up into a round bun, with a sprig of holly
  blob(h, { c: [0, HY + 0.015, -0.012], r: [0.248, 0.248, 0.24], seg: 32, rings: 22, e: SURF.FUR, col: (d) => mixc(hair, '#c9ced8', 0.3 * sstep(0.3, -0.6, d[1])), push: (d) => 0.9 + 0.1 * Math.max(sstep(0.2, 0.36, d[1] - 0.12 * Math.max(0, d[2])), sstep(-0.3, -0.12, -d[2]) * sstep(-0.62, -0.42, d[1])) });
  for (let i = 0; i < 5; i++) { const x0 = -0.14 + i * 0.07, y0 = HY + 0.165 - Math.abs(x0) * 0.3; lock(h, [[x0, y0, zf(x0, y0) - 0.004], [x0 * 1.05, y0 + 0.07, zf(x0, y0 + 0.05) - 0.03], [x0 * 0.9, y0 + 0.12, zf(x0, y0 + 0.08) - 0.09]], 0.03, hair, { e: SURF.FUR }); }
  blob(h, { c: [0, HY + 0.27, -0.08], r: [0.105, 0.09, 0.1], seg: 18, rings: 12, col: hair, e: SURF.FUR });
  tube(h, [[-0.06, HY + 0.3, -0.03], [0, HY + 0.345, -0.05], [0.07, HY + 0.31, -0.07], [0.03, HY + 0.27, -0.0]], 0.02, { seg: 8, col: mix(hair, '#c9ced8', 0.4), e: SURF.FUR });
  for (const s of [-1, 1]) { h.pushT(0.08 + s * 0.035, HY + 0.31, -0.02, s * 0.6, -0.3, s * 0.5); blob(h, { r: [0.045, 0.01, 0.022], seg: 12, rings: 6, col: '#2f8a4a', e: SURF.GLOSS, push: (d) => 1 - 0.5 * Math.abs(d[0]) ** 3 }); h.pop(); }
  for (let i = 0; i < 3; i++) bead(h, 0.07 + i * 0.018, HY + 0.32 + (i % 2) * 0.016, -0.0, 0.014, C.red);
  for (const s of [-1, 1]) {
    const a = P[s < 0 ? 'armL' : 'armR'];
    tube(a, [[0, 0.04, 0], [s * 0.03, -0.14, 0.0], [s * 0.035, -0.3, 0.04]], (t) => 0.075 - 0.01 * t, { seg: 14, sub: 3, col: red, e: SURF.FABRIC, caps: 'start' });
    a.pushT(s * 0.035, -0.31, 0.045); fluffBand(a, 0.03, 0.068, 0.068, 0.06, 0.03, 7, fur); a.pop();
    mitten(a, s * 0.035, -0.39, 0.05, skin, s, null, 0.85);
  }
  R.hand = [0.035, -0.42, 0.07]; R.hatY = 0.44; R.hatR = 0.22; R.height = 1.7; R.scarfY = 0.72; R.scarfR = 0.17;
  R.defaultHat = null;
  R.mat = { rim: 1, spec: 0.12 };
  return R;
}

// ---------- Jack Frost (the boss of the Icebound Workshop) ----------
// Tall and thin, pale-ice skin, chiming icicle hair, a long coat painted with frost ferns, skates for shoes.
export function buildJack(pal) {
  const R = newRig(), P = R.parts, hair = pal.main, frost = pal.trim, skin = pal.skin, coat = pal.accent;
  const navy = mix(coat, '#0d1838', 0.5), pale = '#eaf6ff', silver = '#d6e2ee';
  // the coat's frost ferns: thin curling streaks, thicker toward the hem, and a pale vest where it falls open
  const fern = (t, a) => {
    // feathery fronds curling up from the hem (thin bright veins), a frost line round the hem, the pale vest
    const frond = Math.pow(Math.abs(Math.sin(a * 13 + 2.2 * Math.sin(t * 7 + a * 3))), 24) * sstep(0.75, 0.05, t);
    const vein = Math.pow(Math.abs(Math.sin(a * 23 - t * 19 + Math.sin(a * 5) * 2)), 30) * 0.7;
    const f = Math.min(0.85, frond + vein * sstep(0.9, 0.3, t) + 0.45 * sstep(0.16, 0.0, t));
    return mixc(mixc(coat, frost, f), pale, sstep(0.93, 0.985, Math.cos(a)) * sstep(0.16, 0.26, t) * 0.92);
  };
  R.pivots = { legL: [-0.11, 0.86, 0], legR: [0.11, 0.86, 0], body: [0, 0.86, 0], head: [0, 0.7, 0.02], armL: [-0.25, 0.58, 0], armR: [0.25, 0.58, 0] };
  for (const k of ['legL', 'legR']) {
    const g = P[k];
    tube(g, [[0, 0.03, 0], [0, -0.33, 0.01], [0, -0.66, 0.02]], (t) => 0.068 - 0.012 * t, { seg: 14, sub: 4, col: navy, e: SURF.FABRIC, caps: 'start' });
    // pointy ice-blue boots with a little curl, on silver skate blades
    blob(g, { c: [0, -0.715, 0.035], r: [0.074, 0.062, 0.13], seg: 16, rings: 10, col: frost, e: SURF.GLOSS, push: (d) => 1 + 0.18 * Math.max(0, d[2]) });
    tube(g, [[0, -0.73, 0.15], [0, -0.71, 0.205], [0, -0.67, 0.215], [0, -0.65, 0.19]], (t) => 0.03 * (1 - t * 0.6), { seg: 8, col: frost, e: SURF.GLOSS, caps: 'end' });
    for (const z of [-0.04, 0.1]) tube(g, [[0, -0.77, z], [0, -0.83, z]], 0.012, { seg: 6, col: silver, e: SURF.GLOSS, caps: 'none' });
    blob(g, { c: [0, -0.838, 0.04], r: [0.012, 0.02, 0.17], seg: 10, rings: 6, col: silver, e: SURF.GLOSS });
    tube(g, [[0, -0.838, 0.2], [0, -0.82, 0.235], [0, -0.79, 0.228]], 0.011, { seg: 6, col: silver, e: SURF.GLOSS, caps: 'end' });
  }
  const b = P.body;
  // the long coat: tails split at the back and open in front at the hem, a slim waist, a silver belt
  latheS(b, [[0.21, -0.44], [0.205, -0.3], [0.17, -0.06], [0.152, 0.04], [0.165, 0.2], [0.2, 0.42], [0.205, 0.52], [0.17, 0.6], [0.1, 0.64], [0.0, 0.65]], {
    seg: 44, sub: 3, e: SURF.FABRIC, col: fern,
    wave: (a, t) => { const w = sstep(0.24, 0.0, t); return [0, w * (0.32 * Math.pow(Math.max(0, -Math.cos(a)), 40) + 0.3 * Math.pow(Math.max(0, Math.cos(a)), 14))]; },
  });
  tube(b, ringPts(0.03, 0.158, 0.158, 30), 0.016, { seg: 6, raw: true, col: silver, e: SURF.GLOSS, caps: 'none' });
  // squared-off shoulders under the coat
  blob(b, { c: [0, 0.53, -0.005], r: [0.25, 0.1, 0.17], seg: 24, rings: 14, col: (d) => fern(0.82 + d[1] * 0.1, Math.atan2(d[0], d[2])), e: SURF.FABRIC });
  blob(b, { c: [0, 0.03, 0.17], r: [0.03, 0.03, 0.014], seg: 12, rings: 8, col: '#bfe9ff', e: SEMIT.GLOW });
  // a tall collar of frosty crystals standing up behind his neck (round-tipped, like icicles in a cartoon)
  for (let i = 0; i < 7; i++) {
    const a = Math.PI + (i - 3) * 0.42, dx = Math.sin(a), dz = Math.cos(a), len = 0.2 + 0.07 * (1 - Math.abs(i - 3) / 3);
    lock(b, [[dx * 0.1, 0.58, dz * 0.1], [dx * 0.15, 0.58 + len * 0.55, dz * 0.15], [dx * 0.19, 0.58 + len, dz * 0.19]], 0.042, (t) => mixc(pale, frost, t * 0.8), { e: SURF.GLOSS });
  }
  const h = P.head, HY = 0.22;
  const zf = head(h, [0, HY, 0], [0.2, 0.235, 0.205], skin, { push: (d) => 1 - 0.1 * Math.pow(Math.max(0, -d[1]), 2) * (1 - Math.abs(d[0])) });
  // pointed ears, swept back
  for (const s of [-1, 1]) {
    h.pushT(s * 0.19, HY + 0.01, -0.02, s * 0.7, 0.2, -s * 1.15);
    latheS(h, [[0, -0.01], [0.04, 0.03], [0.05, 0.08], [0.035, 0.14], [0.012, 0.19], [0.0, 0.21]], { seg: 14, sub: 2, sz: 0.4, e: SURF.SKIN, col: (t, a) => mixc(skin, frost, 0.35 * sstep(0.5, 1, t)) });
    h.pop();
  }
  // big bright ice-blue eyes, half-lidded and up to something; high arched brows; a slim pointed nose; a grin
  const ex = 0.082, ey = HY + 0.022, er = 0.062;
  for (const s of [-1, 1]) eye(h, s * ex, ey, zf(s * ex, ey) - er * 0.5, er, { side: s, iris: '#4fc4ff', lidCol: mix(skin, frost, 0.25), lash: '#3a5f9a', lid: 1.16, lower: 0.4, lidTilt: 0.12, lashes: true });
  for (const s of [-1, 1]) brow(h, zf, s * 0.088, ey + 0.1, 0.085, 0.014, mix(hair, frost, 0.4), { tilt: s * 0.28, arch: 0.022 });
  tube(h, [[0, HY - 0.0, zf(0, HY) - 0.025], [0, HY - 0.035, zf(0, HY - 0.035) + 0.025], [0.004, HY - 0.055, zf(0, HY - 0.055) + 0.052]], (t) => 0.028 * (1 - t * 0.65), { seg: 12, sub: 4, col: (t) => mixc(skin, frost, t * 0.3), e: SURF.SKIN, caps: 'end' });
  mouth(h, zf, 0.008, HY - 0.102, 0.062, 0.036, { open: 0.55, inside: '#3a2a5a', tongueCol: '#ff9ab8' });
  // icicle hair: a cap of frosty white and a crown of glossy locks swept up and back, bluer at the tips
  const hm = (d) => Math.max(sstep(-0.05, 0.05, d[1] - 0.25 - 0.4 * Math.max(0, d[2])), sstep(-0.08, 0.08, -d[2] - 0.1) * sstep(-0.15, 0.05, d[1] + 0.2));
  blob(h, { c: [0, HY + 0.012, -0.008], r: [0.21, 0.245, 0.215], seg: 30, rings: 22, col: (d) => mixc(hair, frost, 0.3 * sstep(0.2, -0.6, d[1])), e: SURF.GLOSS, push: (d) => 0.93 + 0.08 * hm(d) });
  const spikes = [[0, 0.26, 0.1, 0, 0.27, -0.08], [-0.08, 0.24, 0.08, -0.1, 0.24, -0.1], [0.08, 0.24, 0.08, 0.1, 0.24, -0.1], [-0.15, 0.17, 0.02, -0.17, 0.18, -0.13], [0.15, 0.17, 0.02, 0.17, 0.18, -0.13], [-0.05, 0.22, -0.08, -0.07, 0.24, -0.27], [0.05, 0.22, -0.08, 0.07, 0.24, -0.27], [-0.13, 0.11, -0.09, -0.16, 0.12, -0.26], [0.13, 0.11, -0.09, 0.16, 0.12, -0.26]];
  for (const [x0, y0, z0, dx, dy, dz] of spikes) {
    lock(h, [[x0, HY + y0, z0], [x0 + dx * 0.5, HY + y0 + dy * 0.55, z0 + dz * 0.5], [x0 + dx, HY + y0 + dy, z0 + dz]], 0.06, (t) => mixc(hair, frost, sstep(0.3, 1, t) * 0.85), { e: SURF.GLOSS, taper: 1.1 });
  }
  for (const s of [-1, 1]) {
    const a = P[s < 0 ? 'armL' : 'armR'];
    // long thin sleeves with frost-crystal cuffs, and slim ice-blue gloves
    tube(a, [[0, 0.05, 0], [s * 0.03, -0.24, 0.0], [s * 0.02, -0.5, 0.04]], (t) => 0.07 - 0.012 * t, { seg: 14, sub: 4, col: (t) => fern(0.5 + t * 0.4, s * 2.2 + t * 3), e: SURF.FABRIC, caps: 'start' });
    a.pushT(s * 0.02, -0.5, 0.04); fluffBand(a, 0.04, 0.064, 0.064, 0.07, 0.03, 8, pale, { e: SURF.GLOSS, shade: frost }); a.pop();
    mitten(a, s * 0.02, -0.6, 0.05, mix(frost, '#ffffff', 0.4), s, null, 0.88);
  }
  R.hand = [0, -0.62, 0.07]; R.hatY = 0.46; R.hatR = 0.21; R.fit = [0.42, 0.225]; R.height = 2.05; R.scarfY = 0.6; R.scarfR = 0.17;
  R.defaultHat = null;
  R.mat = { rim: 1.1, spec: 0.2 };
  return R;
}

// ---------- Big Bjorn Bramblebeard (v0.24): seven and a half feet of plaid flannel and booming laugh ----------
// Red-and-black buffalo check, braces, jeans and big boots, a red toque with a pompom, an enormous braided ginger
// beard with a family of chickadees peeking out of it, and his axe across his back.
export function buildBjorn(pal) {
  const R = newRig(), P = R.parts, skin = pal.skin, hair = pal.hair || '#a0522d', jean = pal.accent, red = pal.main, blk = pal.trim;
  const hairD = mix(hair, '#3a1a0a', 0.35), hairL = mix(hair, '#ffcf9a', 0.25), jeanD = mix(jean, '#0a1020', 0.35);
  // buffalo check: red where neither band is, dark where one is, black where both cross
  const plaid = (x, y) => { const a = ((Math.floor(x * 9 + 40) % 2) + 2) % 2, b = ((Math.floor(y * 9 + 40) % 2) + 2) % 2; return a && b ? rgb(blk) : a || b ? mixc(red, blk, 0.55) : rgb(red); };
  R.pivots = { legL: [-0.2, 0.62, 0], legR: [0.2, 0.62, 0], body: [0, 0.62, 0], head: [0, 1.16, 0.05], armL: [-0.56, 0.96, 0], armR: [0.56, 0.96, 0] };
  for (const k of ['legL', 'legR']) {
    const g = P[k];
    tube(g, [[0, 0.02, 0], [0, -0.22, 0.0], [0, -0.44, 0.01]], (t) => 0.135 - 0.015 * t, { seg: 16, sub: 3, col: (t) => mixc(jean, jeanD, t * 0.4), e: SURF.FABRIC, caps: 'start' });
    // rolled-up cuffs and big lace-up boots with chunky soles
    latheS(g, [[0.13, -0.42], [0.142, -0.44], [0.142, -0.48], [0.13, -0.49]], { seg: 16, col: mix(jean, '#ffffff', 0.18), e: SURF.FABRIC });
    blob(g, { c: [0, -0.52, 0.04], r: [0.135, 0.09, 0.2], seg: 18, rings: 10, col: '#6b4228', e: SURF.BASE, cut: -0.585 });
    blob(g, { c: [0, -0.585, 0.045], r: [0.145, 0.025, 0.215], seg: 16, rings: 6, col: '#2a2220', e: SURF.BASE });
    for (let i = 0; i < 3; i++) tube(g, [[-0.06, -0.47 - i * 0.03, 0.16 + i * 0.02], [0.06, -0.47 - i * 0.03, 0.16 + i * 0.02]], 0.008, { seg: 4, col: '#e8d8b0', caps: 'none' });
  }
  const b = P.body;
  // a barrel chest and a big belly in the flannel shirt, tucked into the jeans
  const bo = { c: [0, 0.5, 0.03], r: [0.56, 0.6, 0.48], push: (d) => 1 + 0.06 * Math.max(0, -d[1]) - 0.08 * Math.max(0, d[1]) * Math.max(0, d[1]) };
  blob(b, { ...bo, seg: 40, rings: 28, e: SURF.FABRIC, col: (d, q) => plaid(q[0] + q[2] * 0.4, q[1]) });
  // (the jeans come up over the bottom of his belly, all the way round, closed underneath)
  latheS(b, [[0, -0.15], [0.2, -0.145], [0.37, -0.1], [0.455, 0.0], [0.502, 0.11], [0.522, 0.2], [0.515, 0.235]], { c: [0, 0, 0.03], sz: 0.86, seg: 40, col: (t) => mixc(jean, jeanD, 0.45 * (1 - t)), e: SURF.FABRIC });
  tube(b, ringPts(0.2, 0.527, 0.453, 40, 0, 0.03), 0.034, { seg: 8, raw: true, col: '#3a2418', e: SURF.GLOSS, caps: 'none' });
  blob(b, { c: [0, 0.2, 0.505], r: [0.085, 0.06, 0.022], seg: 14, rings: 8, col: C.gold, e: SURF.GLOSS });
  blob(b, { c: [0, 0.2, 0.522], r: [0.05, 0.032, 0.012], seg: 12, rings: 6, col: '#3a2418', e: SURF.GLOSS });
  // broad shoulders, and a pair of braces over them
  blob(b, { c: [0, 0.98, -0.02], r: [0.5, 0.24, 0.36], seg: 32, rings: 20, e: SURF.FABRIC, col: (d, q) => plaid(q[0], q[1] + q[2] * 0.3) });
  const zb = blobZ(bo), back = (x, y) => Math.min(0.03 - (zb(x, y) > -1 ? zb(x, y) - 0.03 : 0), y > 0.8 ? -0.02 - 0.36 * Math.sqrt(Math.max(0, 1 - (x / 0.5) ** 2 - ((y - 0.98) / 0.24) ** 2)) : 9);
  for (const sx of [-1, 1]) {
    const pts = []; for (let i = 0; i <= 5; i++) { const y = 0.21 + i * 0.14, x = sx * (0.2 + i * 0.012); pts.push([x, y, Math.max(zb(x, y), y > 0.85 ? 0.3 : -9) + 0.014]); }
    // (over the shoulder, and crossing between his shoulder blades)
    pts.push([sx * 0.27, 1.09, 0.255], [sx * 0.27, 1.182, 0.09], [sx * 0.255, 1.18, -0.12]); for (const [x, y] of [[0.2, 1.06], [0.1, 0.9], [0.0, 0.76], [-0.09, 0.6], [-0.16, 0.42], [-0.2, 0.24]]) pts.push([sx * x, y, back(sx * x, y) - 0.012 - (sx > 0 ? 0.008 : 0)]);
    tube(b, pts, 0.03, { seg: 6, sub: 4, col: '#b8263c', e: SURF.FABRIC, caps: 'none', sx: 0.7 });
    blob(b, { c: [sx * 0.2, 0.25, zb(sx * 0.2, 0.25) + 0.026], r: [0.03, 0.03, 0.014], seg: 10, rings: 6, col: C.gold, e: SURF.GLOSS });
  }
  // the axe, through a leather loop where his braces cross
  blob(b, { c: [0, 0.76, back(0, 0.76) - 0.02], r: [0.075, 0.09, 0.022], seg: 14, rings: 8, col: '#6b4228', e: SURF.BASE });
  b.pushT(0, 0.74, back(0, 0.74) - 0.055, 0, 0.1, 0.7);
  tube(b, [[0, -0.55, 0], [0, 0.0, 0], [0, 0.5, 0]], 0.03, { seg: 8, col: '#b07c52', e: SURF.BASE, caps: 'both' });
  for (const y of [-0.05, 0.05]) tube(b, ringPts(y, 0.04, 0.045, 14), 0.014, { seg: 5, raw: true, col: '#4a2c1a', e: SURF.BASE, caps: 'none' });
  // (a proper axe head: a wedge with a curved bright edge, fitted over the handle)
  b.box(0, 0.36, 0, 0.13, 0.17, 0.085, '#59657a', { jitter: 0, bevel: 0 });
  { const e0 = [[0.06, 0.375, 0.036], [0.2, 0.335, 0.014], [0.255, 0.445, 0.004], [0.2, 0.555, 0.014], [0.06, 0.515, 0.036]], St = rgb('#8d99ad'), Ed = rgb('#dfe7f2');
    for (const f of [1, -1]) { const q = e0.map(([x, y, z]) => [x, y, z * f]); const T = (a, c, d, k) => (f > 0 ? b.tri3(a, c, d, k[0], k[1], k[2], SURF.GLOSS) : b.tri3(a, d, c, k[0], k[2], k[1], SURF.GLOSS)); T(q[0], q[1], q[2], [St, St, Ed]); T(q[0], q[2], q[4], [St, Ed, St]); T(q[4], q[2], q[3], [St, Ed, St]); } }
  b.pop();
  const h = P.head, HY = 0.24;
  const zf = head(h, [0, HY, 0], [0.24, 0.25, 0.235], skin);
  for (const s of [-1, 1]) blob(h, { c: [s * 0.235, HY + 0.01, -0.01], r: [0.034, 0.056, 0.042], seg: 12, rings: 8, col: skin, e: SURF.SKIN });
  // warm twinkly eyes under big bushy ginger brows, a big round nose
  const ex = 0.088, ey = HY + 0.045, er = 0.05;
  for (const s of [-1, 1]) eye(h, s * ex, ey, zf(s * ex, ey) - er * 0.5, er, { side: s, iris: '#3a7a5a', lidCol: skin, lash: '#5a3020', lid: 1.1, lower: 0.44 });
  for (const s of [-1, 1]) brow(h, zf, s * 0.095, ey + 0.085, 0.1, 0.034, hairD, { tilt: -s * 0.1, arch: 0.02, e: SURF.FUR, off: 0.01 });
  blob(h, { c: [0, HY - 0.02, zf(0, HY - 0.02) - 0.004], r: [0.05, 0.045, 0.045], seg: 14, rings: 10, col: mix(skin, '#d07a5e', 0.28), e: SURF.SKIN });
  // the beard: huge and bushy, all the way down his chest, with a thick braid down the middle tied with ribbon
  const bd = { c: [0, HY - 0.24, 0.09], r: [0.27, 0.25, 0.21], push: (d) => 1 + 0.4 * Math.pow(Math.max(0, -d[1]), 1.4) - 0.12 * Math.max(0, d[1]) };
  blob(h, { ...bd, seg: 30, rings: 20, col: (d) => mixc(hair, hairD, 0.45 * sstep(0.2, -0.95, d[1]) + 0.15 * Math.abs(d[0])), e: SURF.FUR });
  for (let i = -2; i <= 2; i++) clump(h, i * 0.085, HY - 0.42 + Math.abs(i) * 0.05, 0.19 - Math.abs(i) * 0.04, i * 0.12, -1, 0.3, 0.1, 0.05, i % 2 ? hairD : hair);
  for (const s of [-1, 1]) blob(h, { c: [s * 0.215, HY - 0.05, 0.05], r: [0.065, 0.13, 0.09], seg: 14, rings: 10, col: hair, e: SURF.FUR });
  const zm = maxZ(zf, blobZ(bd));
  for (let i = 0; i < 6; i++) { const y = HY - 0.5 - i * 0.075, x = (i % 2 ? 0.012 : -0.012); blob(h, { c: [x, y, 0.27 + i * 0.01], r: [0.05 - i * 0.003, 0.045, 0.045], seg: 12, rings: 8, col: i % 2 ? hairL : hair, e: SURF.FUR }); }
  tube(h, ringPts(HY - 0.93, 0.04, 0.04, 14, 0, 0.32), 0.012, { seg: 5, raw: true, col: '#2f8a4a', e: SURF.FABRIC, caps: 'none' });
  blob(h, { c: [0, HY - 0.99, 0.33], r: [0.035, 0.05, 0.035], seg: 10, rings: 7, col: hair, e: SURF.FUR });
  // the moustache over a big grin
  for (const s of [-1, 1]) lock(h, [[s * 0.01, HY - 0.075, zm(s * 0.01, HY - 0.075) + 0.012], [s * 0.08, HY - 0.095, zm(s * 0.08, HY - 0.095) + 0.008], [s * 0.15, HY - 0.08, zm(s * 0.15, HY - 0.08) - 0.006]], 0.045, hair, { e: SURF.FUR });
  mouth(h, zm, 0, HY - 0.125, 0.055, 0.036, { open: 0.75, inside: '#6a2430' });
  // two chickadees live with him: one looks out of the beard, the other rides on his shoulder
  const bird = (g, k) => { // (faces +z, sitting at y 0)
    const buff = '#f0d9b4', cap = '#2a2a33', grey = '#8d97a8';
    blob(g, { c: [0, 0.062 * k, 0], r: [0.052 * k, 0.058 * k, 0.062 * k], seg: 16, rings: 12, col: (d) => mixc(buff, grey, sstep(-0.05, -0.4, d[2] - d[1] * 0.3)), e: SURF.FUR });
    blob(g, { c: [0, 0.128 * k, 0.022 * k], r: [0.046 * k, 0.043 * k, 0.045 * k], seg: 16, rings: 12, col: (d) => (d[1] > 0.22 - Math.max(0, d[2]) * 0.12 ? rgb(cap) : d[1] < -0.45 && d[2] > 0 ? rgb(cap) : rgb('#fffaf0')), e: SURF.FUR });
    for (const q of [-1, 1]) { blob(g, { c: [q * 0.021 * k, 0.136 * k, 0.06 * k], r: 0.0085 * k, seg: 8, rings: 6, col: '#0d0d10', e: SURF.GLOSS }); blob(g, { c: [q * 0.047 * k, 0.062 * k, -0.012 * k], r: [0.014 * k, 0.038 * k, 0.05 * k], seg: 12, rings: 8, col: '#6f7a8e', e: SURF.FABRIC }); }
    tube(g, [[0, 0.123 * k, 0.06 * k], [0, 0.119 * k, 0.09 * k]], (t) => 0.012 * k * (1 - t * 0.85), { seg: 6, col: '#ffb03a', e: SURF.GLOSS, caps: 'end' });
    tube(g, [[0, 0.06 * k, -0.04 * k], [0, 0.05 * k, -0.115 * k]], 0.016 * k, { seg: 6, col: '#6f7a8e', e: SURF.FABRIC, sx: 1.6 });
  };
  { const cx = -0.135, cy = HY - 0.36; h.pushT(cx, cy, zm(cx, cy) - 0.045, -0.35, 0.05); bird(h, 1.15); h.pop(); }
  for (let i = 0; i < 4; i++) clump(h, -0.21 + i * 0.05, HY - 0.33, zm(-0.13, HY - 0.36) - 0.02, 0.1, -1, 0.15, 0.09, 0.034, i % 2 ? hairD : hair); // (tucked in)
  b.pushT(0.425, 1.095, 0.02, 0.35); bird(b, 1.35); b.pop();
  // ginger hair at the back, under the toque
  blob(h, { c: [0, HY + 0.02, -0.03], r: [0.25, 0.23, 0.24], seg: 28, rings: 18, col: hair, e: SURF.FUR, keep: (d) => d[2] < 0.2 });
  for (const s of [-1, 1]) {
    const a = P[s < 0 ? 'armL' : 'armR'];
    // big arms in flannel sleeves rolled to the elbow, hairy forearms, leather work gloves
    blob(a, { c: [s * 0.02, 0.0, -0.01], r: [0.15, 0.15, 0.15], seg: 16, rings: 10, e: SURF.FABRIC, col: (d, q) => plaid(q[0] + 0.3, q[1] + 0.2) });
    tube(a, [[0, 0.02, -0.01], [s * 0.04, -0.3, 0.02]], (t) => 0.13 - 0.01 * t, { seg: 18, sub: 3, e: SURF.FABRIC, col: (t) => plaid(t * 0.2 + 0.31 * s, -t * 0.3), caps: 'start' });
    latheS(a, [[0.12, -0.27], [0.135, -0.31], [0.13, -0.36]], { c: [s * 0.04, 0, 0.02], seg: 16, col: mixc(red, blk, 0.55), e: SURF.FABRIC });
    tube(a, [[s * 0.04, -0.33, 0.02], [s * 0.06, -0.6, 0.09]], (t) => 0.1 - 0.012 * t, { seg: 16, sub: 3, col: skin, e: SURF.SKIN, caps: 'none' });
    mitten(a, s * 0.065, -0.69, 0.11, '#8a5a32', s, '#6b4228', 1.4);
  }
  R.hand = [0.065, -0.72, 0.13]; R.hatY = 0.42; R.hatR = 0.25; R.height = 2.3; R.scarfY = 1.12; R.scarfR = 0.24;
  R.mat = { rim: 1, spec: 0.1 };
  // his red toque with a fat pompom that bounces when he laughs
  R.defaultHat = (g) => {
    latheS(g, [[0.255, -0.04], [0.262, 0.04], [0.25, 0.12], [0.2, 0.22], [0.1, 0.28], [0.0, 0.29]], { seg: 28, col: (t) => mixc('#c8283c', '#a01e30', t * 0.4), e: SURF.FABRIC });
    latheS(g, [[0.268, -0.08], [0.275, -0.04], [0.272, 0.04], [0.262, 0.06]], { seg: 28, col: '#efe4d0', e: SURF.FABRIC });
  };
  R.hatExtra = { pivot: [0, 0.3, 0], amp: 0.35, axis: 'x', build: (g) => blob(g, { c: [0, 0.05, 0], r: 0.085, seg: 14, rings: 10, col: '#efe4d0', e: SURF.FUR }) };
  return R;
}

// ---------- Thunderpaw (v0.24): the oldest yeti in the North, as tall as a cottage ----------
// Flurry's grandpa: the same round family face, older and shaggier. Blue-grey fur, frost crystals on his shoulders
// like snowcaps, eyebrows of icicles, a long shaggy chin beard, great long arms and enormous paws. Built at
// Flurry's size; the view scales him up (R.scale).
export function buildThunderpaw(pal) {
  const R = newRig(), P = R.parts, fur = pal.main, furD = pal.trim, face = pal.skin, belly = mix(fur, '#ffffff', 0.4), ice = pal.accent, iceD = '#9fd8f5';
  R.pivots = { legL: [-0.24, 0.5, 0], legR: [0.24, 0.5, 0], body: [0, 0.47, 0], head: [0, 0.98, 0.16], armL: [-0.58, 0.86, 0.04], armR: [0.58, 0.86, 0.04] };
  for (const k of ['legL', 'legR']) {
    const g = P[k];
    blob(g, { c: [0, -0.2, 0], r: [0.19, 0.27, 0.19], seg: 18, rings: 12, col: fur, e: SURF.FUR });
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; clump(g, Math.sin(a) * 0.17, -0.3, Math.cos(a) * 0.17, Math.sin(a) * 0.5, -1, Math.cos(a) * 0.5, 0.12, 0.05, i % 2 ? furD : fur); }
    blob(g, { c: [0, -0.43, 0.07], r: [0.19, 0.08, 0.24], seg: 20, rings: 12, col: face, e: SURF.SKIN, cut: -0.5 });
    for (let i = -1; i <= 1; i++) blob(g, { c: [i * 0.075, -0.43, 0.28], r: [0.055, 0.055, 0.05], seg: 10, rings: 6, col: face, e: SURF.SKIN });
  }
  const b = P.body;
  // a huge round body, a pale shaggy chest, fur hanging in clumps at the hem
  blob(b, { c: [0, 0.5, 0], r: [0.62, 0.6, 0.55], seg: 36, rings: 24, e: SURF.FUR, push: (d) => 1 + 0.08 * Math.max(0, -d[1]) - 0.03 * Math.max(0, d[1]),
    col: (d) => mixc(fur, belly, sstep(0.35, 0.65, d[2] - Math.abs(d[0]) * 0.5 + Math.min(0, d[1] + 0.5) * 0.6)) });
  clumpRing(b, 0.06, 0.55, 0.5, 14, 0.18, 0.07, fur, { shade: furD, out: 0.35 });
  for (let i = 0; i < 5; i++) clump(b, (i - 2) * 0.09, 0.78 - (i % 2) * 0.05, 0.47 - Math.abs(i - 2) * 0.04, 0, -1, 0.25, 0.16, 0.05, belly);
  // big humped shoulders, capped with frost crystals like the snowcaps on a peak
  for (const s of [-1, 1]) {
    blob(b, { c: [s * 0.42, 0.9, -0.04], r: [0.2, 0.16, 0.2], seg: 16, rings: 10, col: fur, e: SURF.FUR });
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * TAU, rr = 0.06 + (i % 3) * 0.03, x = s * 0.42 + Math.sin(a) * rr, z = -0.04 + Math.cos(a) * rr, len = 0.12 + ((i * 5) % 4) * 0.04;
      tube(b, [[x, 1.02, z], [x + Math.sin(a) * 0.03 + s * 0.02, 1.02 + len * 0.6, z + Math.cos(a) * 0.03], [x + Math.sin(a) * 0.05 + s * 0.03, 1.02 + len, z + Math.cos(a) * 0.05]], (t) => 0.034 * (1 - t * 0.85), { seg: 6, col: (t) => mixc(ice, iceD, t * 0.6), e: SURF.GLOSS, caps: 'end' });
    }
  }
  const h = P.head;
  // a big shaggy head with the family face (the same as Flurry's, older), amber eyes deep under icicle brows
  blob(h, { c: [0, 0.26, 0], r: [0.4, 0.37, 0.37], seg: 34, rings: 22, col: fur, e: SURF.FUR });
  const fo = { c: [0, 0.2, 0.17], r: [0.29, 0.25, 0.22], push: (d) => 1 + 0.06 * sstep(0.1, 0.6, Math.abs(d[0])) * sstep(0.1, -0.5, d[1]) - 0.1 * sstep(0.5, 0.95, d[1]) };
  blob(h, { ...fo, seg: 30, rings: 20, e: SURF.SKIN, col: face });
  const zf = blobZ(fo);
  for (const s of [-1, 1]) eye(h, s * 0.105, 0.255, zf(s * 0.105, 0.255) - 0.032, 0.058, { side: s, iris: pal.iris || '#ffb347', lidCol: face, lash: mix(face, '#1d1a3a', 0.65), lid: 1.12, lower: 0.46, lidTilt: -0.12 });
  // heavy fur brows with icicles growing off them
  for (const s of [-1, 1]) {
    brow(h, zf, s * 0.11, 0.345, 0.11, 0.05, furD, { tilt: s * 0.18, arch: 0.01, e: SURF.FUR, off: 0.01 });
    for (let i = 0; i < 4; i++) { const x = s * (0.05 + i * 0.045), y = 0.335 + i * 0.012, z = zf(x, y) + 0.02; tube(h, [[x, y, z], [x + s * 0.03, y + 0.01, z + 0.03], [x + s * 0.06, y - 0.005 - i * 0.01, z + 0.05]], (t) => 0.018 * (1 - t * 0.9), { seg: 6, col: (t) => mixc(ice, iceD, t * 0.5), e: SURF.GLOSS, caps: 'end' }); }
  }
  // a big dark nose and a wide mouth (grumpy or grinning: the face animates it)
  blob(h, { c: [0, 0.19, zf(0, 0.19) - 0.002], r: [0.065, 0.045, 0.045], seg: 18, rings: 12, col: mix(furD, '#1d1a3a', 0.45), e: SURF.GLOSS, push: (d) => 1 + 0.15 * Math.max(0, d[1]) * Math.abs(d[0]) * 1.6 });
  mouth(h, zf, 0, 0.125, 0.11, 0.06, { open: 0.7, inside: '#3a1f4a', tongueCol: '#ff7fa0' });
  // a long shaggy chin beard and side whiskers, a tuft on top, little round ears
  for (let i = -2; i <= 2; i++) clump(h, i * 0.075, 0.04 + Math.abs(i) * 0.02, 0.24 - Math.abs(i) * 0.03, i * 0.15, -1, 0.35, 0.2 - Math.abs(i) * 0.03, 0.055, i % 2 ? furD : belly);
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) clump(h, s * 0.34, 0.24 - i * 0.08, 0.06 - i * 0.03, s * 0.6, -0.8, 0.2, 0.13, 0.05, i % 2 ? furD : fur);
  for (const s of [-1, 1]) { blob(h, { c: [s * 0.3, 0.52, -0.04], r: [0.09, 0.085, 0.05], seg: 14, rings: 10, col: fur, e: SURF.FUR }); blob(h, { c: [s * 0.3, 0.515, -0.01], r: [0.05, 0.045, 0.025], seg: 12, rings: 8, col: mix(face, '#ffb3c0', 0.25), e: SURF.SKIN }); }
  tube(h, [[-0.06, 0.6, 0.0], [0.0, 0.68, 0.02], [0.07, 0.67, -0.01], [0.06, 0.61, -0.03]], (t) => 0.06 * (1 - t * 0.6), { seg: 12, col: furD, e: SURF.FUR });
  for (const s of [-1, 1]) {
    const a = P[s < 0 ? 'armL' : 'armR'];
    // long, thick, shaggy arms that reach past his knees, and enormous paws
    tube(a, [[0, 0.06, -0.01], [s * 0.04, -0.3, 0.02], [s * 0.02, -0.66, 0.08]], (t) => 0.165 - 0.03 * t, { seg: 18, sub: 4, col: fur, e: SURF.FUR, caps: 'start' });
    for (let i = 0; i < 5; i++) clump(a, s * 0.14, -0.1 - i * 0.12, 0.0, s * 0.8, -0.6, 0, 0.12, 0.045, i % 2 ? furD : fur);
    blob(a, { c: [s * 0.02, -0.8, 0.09], r: [0.15, 0.15, 0.13], seg: 18, rings: 12, col: face, e: SURF.SKIN });
    for (let i = -1; i <= 1; i++) blob(a, { c: [s * 0.02 + i * 0.065, -0.93, 0.14], r: [0.045, 0.06, 0.045], seg: 10, rings: 6, col: face, e: SURF.SKIN });
    blob(a, { c: [-s * 0.1, -0.78, 0.17], r: [0.05, 0.055, 0.05], seg: 10, rings: 6, col: face, e: SURF.SKIN });
  }
  R.hand = [0, -0.85, 0.12]; R.hatY = 0.62; R.hatR = 0.38; R.height = 2.0; R.scarfY = 1.0; R.scarfR = 0.38;
  R.defaultHat = null;
  R.scale = 3.3; // (about 7 m: as tall as a cottage)
  R.mat = { rim: 1.1, spec: 0.05 };
  R.ao = { k: 0.55, max: 0.22, r: 0.08, grad: 0.08 };
  return R;
}

// The workshop elves' bits and bobs (NPC looks): goggles, a clipboard, a whistle, a leather apron.
function elfKit(R, pal) {
  const P = R.parts;
  if (pal.goggles) {
    R.defaultHat = null; R.hatExtra = null; // (no hat: the goggles sit up on her hair)
    const h = P.head, brass = '#b8862e', glass = '#9fd8ff';
    tube(h, ringPts(0.335, 0.243, 0.238, 30, 0, -0.008), 0.014, { seg: 6, raw: true, col: '#5a3a24', e: SURF.FABRIC, caps: 'none' });
    for (const s of [-1, 1]) {
      h.pushT(s * 0.085, 0.345, 0.228, s * 0.32, Math.PI / 2 - 0.5);
      blob(h, { r: [0.05, 0.016, 0.05], seg: 16, rings: 8, col: glass, e: SURF.GLOSS });
      h.torus(0, 0, 0, 0.056, 0.016, 16, 6, brass, { jitter: 0 });
      h.pop();
    }
    tube(h, [[-0.035, 0.35, 0.25], [0, 0.358, 0.258], [0.035, 0.35, 0.25]], 0.01, { seg: 6, col: brass, e: SURF.GLOSS, caps: 'none' });
  }
  if (pal.clipboard) {
    const a = P.armR;
    a.pushT(0.01, -0.47, 0.13, 0, -0.35);
    a.box(0, -0.115, 0, 0.17, 0.23, 0.014, '#8a5a3a', { jitter: 0 });
    a.box(0, -0.1, 0.009, 0.148, 0.19, 0.004, '#fbfbf6', { jitter: 0, bevel: 0 });
    for (let i = 0; i < 5; i++) a.box(-0.01, 0.04 - i * 0.032, 0.0115, 0.11 - (i % 2) * 0.03, 0.006, 0.002, '#8a96a8', { jitter: 0, bevel: 0 });
    a.box(0, 0.095, 0.012, 0.06, 0.026, 0.014, '#c0c6d0', { jitter: 0 });
    a.pop();
  }
  if (pal.whistle) {
    const b = P.body;
    tube(b, [[-0.1, 0.47, 0.08], [-0.06, 0.4, 0.19], [0, 0.35, 0.214], [0.06, 0.4, 0.19], [0.1, 0.47, 0.08]], 0.006, { seg: 5, col: pal.accent, e: SURF.FABRIC, caps: 'none' });
    blob(b, { c: [0, 0.325, 0.226], r: [0.026, 0.021, 0.036], seg: 12, rings: 8, col: '#d9dee6', e: SURF.GLOSS });
    tube(b, [[0, 0.33, 0.258], [0, 0.333, 0.282]], 0.01, { seg: 6, col: '#d9dee6', e: SURF.GLOSS });
  }
  if (pal.apron) {
    apronPanel(P.body, [[0.312, -0.09], [0.292, 0.06], [0.254, 0.22], [0.22, 0.34]], pal.apron, { half: 0.8 });
    blob(P.body, { c: [0.07, 0.07, 0.29], r: [0.06, 0.05, 0.012], seg: 12, rings: 6, col: mix(pal.apron, '#000000', 0.2), e: SURF.FABRIC });
  }
}
