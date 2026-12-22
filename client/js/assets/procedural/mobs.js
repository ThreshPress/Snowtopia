// The Cookie Knight, the Snow Mole and the Hat Bandit (v0.29): rigs in the same six parts as everybody else, plus
// the knight's giant cookie (four states of nibbled), the mole's heap of snow and the bandit's twigs.
// How they move: client/js/game/MobRig.js.
import { EMIT } from '../../engine/geometry.js';
import { SURF, TAU, mixc, sstep, res, lowRes, surface, blob, blobZ, latheS, tube, eye, oval, brow, mouth, lock } from './sculpt.js';
import { newRig, head } from './characters.js';
import { panHat, minerHat, towerHat } from './hats.js';

const RL = [['legL', -1], ['legR', 1]], RA = [['armL', -1], ['armR', 1]];

// A stout snow imp who takes guard duty very seriously: icing moustache, saucepan helmet, and on his back, holding
// the cookie's strap, a big peppermint. (That's the bit to aim for.)
export function buildKnight(pal) {
  const R = newRig(), P = R.parts, body = pal.main, frost = (d) => mixc(body, mixc(body, '#6f86d8', 0.6), 0.55 * sstep(0.1, -0.9, d[1]));
  R.pivots = { legL: [-0.13, 0.27, 0], legR: [0.13, 0.27, 0], body: [0, 0.24, 0], head: [0, 0.47, 0.01], armL: [-0.3, 0.34, 0.02], armR: [0.3, 0.34, 0.02] };
  for (const [k] of RL) {
    latheS(P[k], [[0, 0.04], [0.075, 0.0], [0.07, -0.1], [0.075, -0.17]], { seg: 16, col: body, e: SURF.SNOW });
    // big buttoned boots
    latheS(P[k], [[0.07, -0.1], [0.092, -0.11], [0.095, -0.14], [0.085, -0.17], [0.09, -0.24]], { seg: 18, col: '#fff6ea', e: SURF.FABRIC });
    blob(P[k], { c: [0, -0.215, 0.045], r: [0.098, 0.066, 0.135], seg: 20, rings: 12, col: (d) => mixc(pal.accent, '#1d2350', 0.4 * sstep(0.0, -0.8, d[1])), e: SURF.BASE, cut: -0.262 });
  }
  const b = P.body, bo = { c: [0, 0.2, 0], r: [0.32, 0.29, 0.28], push: (d) => 1 + 0.07 * Math.max(0, -d[1]) };
  blob(b, { ...bo, seg: 36, rings: 24, col: frost, e: SURF.SNOW });
  // a twist of icing for a belt, with a gumdrop buckle
  for (let i = 0; i < 26; i++) { const a = (i / 26) * TAU, r = 0.333; b.pushT(Math.sin(a) * r, 0.1, Math.cos(a) * r * 0.88, a, 0, 0.6); blob(b, { r: [0.05, 0.03, 0.026], seg: 10, rings: 7, col: i % 2 ? '#ffffff' : '#ffd9e2', e: SURF.GLOSS }); b.pop(); }
  blob(b, { c: [0, 0.1, 0.31], r: [0.058, 0.055, 0.042], seg: 18, rings: 12, col: '#ff5d7a', e: SURF.GLOSS });
  // the strap over his shoulder and the peppermint that holds it
  tube(b, [[0.25, 0.37, 0.09], [0.13, 0.47, -0.08], [-0.02, 0.36, -0.27], [-0.2, 0.14, -0.27], [-0.31, 0.02, -0.08]], 0.026, { seg: 8, col: '#7a4526', e: SURF.BASE, sx: 1.7 });
  b.pushT(-0.02, 0.27, -0.285, Math.PI, -0.14, 0); // (facing backwards, tipped with the curve of his back)
  b.pushT(0, 0, 0, 0, Math.PI / 2, 0);
  latheS(b, [[0, 0], [0.15, 0], [0.178, 0.016], [0.178, 0.04], [0.155, 0.056], [0, 0.062]], { seg: 30, raw: true, col: '#ffffff', e: SURF.GLOSS });
  b.pop();
  peppermint(b, 0.172, 0.0635); b.pop();
  const h = P.head, zf = head(h, [0, 0.17, 0], [0.29, 0.255, 0.265], body, { e: SURF.SNOW, tint: (d, k) => mixc(k, '#8fa3ee', 0.35 * sstep(0.0, -0.9, d[1])) });
  for (const s of [-1, 1]) eye(h, s * 0.1, 0.19, zf(s * 0.1, 0.19) - 0.03, 0.058, { side: s, iris: pal.skin, pupilSize: 0.36, lidCol: body, lidE: SURF.SNOW, lash: '#2b3170', lid: 1.08, lidTilt: -0.1, lashW: 0.06 });
  for (const s of [-1, 1]) brow(h, zf, s * 0.105, 0.272, 0.12, 0.038, '#ffffff', { tilt: s * 0.16, arch: 0.006, e: SURF.FABRIC });
  mouth(h, zf, 0, 0.018, 0.06, 0.03, { open: 0.5, inside: '#20264f', tongueCol: '#ff9db0' });
  // a round pink nose and a piped icing moustache, curled at the ends
  blob(h, { c: [0, 0.135, zf(0, 0.135) + 0.018], r: [0.048, 0.042, 0.042], seg: 16, rings: 12, col: '#8f9df0', e: SURF.GLOSS });
  for (const s of [-1, 1]) {
    const z0 = zf(s * 0.03, 0.09);
    tube(h, [[s * 0.008, 0.092, z0 + 0.02], [s * 0.07, 0.078, zf(s * 0.07, 0.08) + 0.024], [s * 0.135, 0.086, zf(s * 0.135, 0.085) + 0.02], [s * 0.178, 0.12, zf(s * 0.17, 0.12) + 0.014], [s * 0.166, 0.148, zf(s * 0.166, 0.148) + 0.012]], (t) => 0.046 * (1 - t * 0.7), { seg: 12, sub: 4, col: (t, a) => (Math.sin(t * 26 + a) > 0.55 ? '#ffc4d0' : '#ffffff'), e: SURF.GLOSS });
    h.pushT(s * 0.275, 0.16, -0.01, s * 0.3, 0, -s * 1.25); latheS(h, [[0, -0.01], [0.055, 0.02], [0.04, 0.08], [0, 0.13]], { seg: 14, sz: 0.5, col: body, e: SURF.SNOW }); h.pop();
  }
  for (const [k, s] of RA) {
    const a = P[k];
    latheS(a, [[0, 0.04], [0.068, 0.0], [0.058, -0.12], [0.062, -0.2]], { seg: 14, col: body, e: SURF.SNOW });
    latheS(a, [[0.06, -0.17], [0.082, -0.18], [0.085, -0.21], [0.07, -0.225]], { seg: 16, col: '#fff6ea', e: SURF.FABRIC });
    blob(a, { c: [0, -0.275, 0.01], r: [0.08, 0.085, 0.08], seg: 18, rings: 14, col: '#ff5d7a', e: SURF.FABRIC }); // red oven mitts
    blob(a, { c: [-s * 0.055, -0.255, 0.055], r: [0.034, 0.045, 0.034], seg: 12, rings: 8, col: '#ff5d7a', e: SURF.FABRIC });
  }
  R.hand = [0, -0.33, 0.06]; R.hatY = 0.405; R.hatR = 0.29; R.height = 1.14; R.scarfY = 0.46; R.scarfR = 0.22;
  R.defaultHat = (g) => { g.pushT(0, 0, -0.015, 0.35, -0.12, 0.07, 1.08); panHat(g); g.pop(); };
  R.scale = 1.27; // (stout: he has a cookie to carry)
  R.mat = { rim: 1.05, spec: 0.32 };
  return R;
}
// the red swirl of a peppermint, facing +Z at z = lift (r: radius)
function peppermint(g, r, lift) {
  const n = 6, S = lowRes() ? 5 : 9;
  for (let i = 0; i < n; i++) {
    surface(g, 4, S, (u, v) => { const a = (i / n) * TAU + v * 1.0 + (u - 0.5) * 0.52 * (0.3 + v * 0.75), q = r * (0.1 + v * 0.84); return [Math.cos(a) * q, Math.sin(a) * q, lift]; }, '#e8364f', { e: SURF.GLOSS, out: () => [0, 0, 1] });
  }
}

// Round and velvety, with a pink nose, two proud front teeth, paddles for paws and a lamp on his helmet.
export function buildMole(pal) {
  const R = newRig(), P = R.parts, fur = pal.main, light = mixc(fur, '#e9e4ff', 0.42), pink = pal.skin;
  const shade = (d) => mixc(fur, '#3c3f6a', 0.5 * sstep(0.1, -0.95, d[1]));
  R.pivots = { legL: [-0.12, 0.14, 0], legR: [0.12, 0.14, 0], body: [0, 0.12, 0], head: [0, 0.52, 0.02], armL: [-0.27, 0.4, 0.05], armR: [0.27, 0.4, 0.05] };
  for (const [k] of RL) { blob(P[k], { c: [0, -0.02, 0], r: [0.09, 0.09, 0.09], seg: 16, rings: 10, col: fur, e: SURF.FUR }); blob(P[k], { c: [0, -0.1, 0.08], r: [0.075, 0.04, 0.12], seg: 16, rings: 10, col: pink, e: SURF.SKIN, cut: -0.132 }); }
  const b = P.body, bo = { c: [0, 0.3, 0], r: [0.33, 0.38, 0.3], push: (d) => 1 + 0.09 * Math.max(0, -d[1]) };
  blob(b, { ...bo, seg: 36, rings: 26, col: shade, e: SURF.FUR });
  oval(b, blobZ(bo), 0, 0.23, 0.21, 0.26, light, { cols: 16, rows: 10, off: 0.004, e: SURF.FUR });
  // a little yellow neckerchief
  latheS(b, [[0.2, 0.575], [0.245, 0.56], [0.262, 0.52], [0.24, 0.49], [0.2, 0.5]], { seg: 26, col: pal.trim, e: SURF.FABRIC, sz: 0.94 });
  b.pushT(0, 0.5, 0.235, 0, 0.32, 0); latheS(b, [[0.09, 0.03], [0.07, -0.03], [0.03, -0.1], [0.0, -0.13]], { seg: 14, sz: 0.24, col: pal.trim, e: SURF.FABRIC }); b.pop();
  const h = P.head, ho = { c: [0, 0.15, 0], r: [0.275, 0.25, 0.265] };
  blob(h, { ...ho, seg: 34, rings: 24, col: (d) => mixc(fur, light, 0.5 * sstep(0.2, -0.7, d[1]) * sstep(-0.1, 0.6, d[2])), e: SURF.FUR });
  // the snout: a soft cone out to a big pink nose
  const so = { c: [0, 0.095, 0.21], r: [0.125, 0.095, 0.15] }; blob(h, { ...so, seg: 24, rings: 16, col: light, e: SURF.FUR });
  blob(h, { c: [0, 0.125, 0.372], r: [0.066, 0.058, 0.052], seg: 20, rings: 14, col: (d) => mixc('#ff8fab', '#ffd3de', Math.max(0, d[1]) * 0.5), e: SURF.GLOSS });
  const zf = (x, y) => Math.max(blobZ(ho)(x, y), blobZ(so)(x, y));
  for (const s of [-1, 1]) eye(h, s * 0.108, 0.205, blobZ(ho)(s * 0.108, 0.205) - 0.02, 0.046, { side: s, iris: '#3a2c5c', pupilSize: 0.5, lidCol: fur, lidE: SURF.FUR, lash: '#23264a', lid: 1.0, lashW: 0.07 });
  for (const s of [-1, 1]) brow(h, blobZ(ho), s * 0.112, 0.272, 0.07, 0.022, '#3c3f6a', { tilt: -s * 0.3, arch: 0.01 });
  mouth(h, zf, 0, 0.028, 0.085, 0.034, { open: 0.6, inside: '#3a1f3a', tongueCol: '#ff9db0' });
  // two proud front teeth
  for (const s of [-1, 1]) { h.pushT(s * 0.02, 0.026, zf(0, 0.04) + 0.006, s * 0.12); blob(h, { r: [0.019, 0.03, 0.012], seg: 10, rings: 8, col: '#fffdf4', e: SURF.GLOSS }); h.pop(); }
  // whiskers, and tiny ears that only just poke out
  if (!lowRes()) for (const s of [-1, 1]) for (let i = 0; i < 3; i++) tube(h, [[s * 0.075, 0.09 - i * 0.022, 0.31], [s * 0.15, 0.1 - i * 0.034, 0.325], [s * 0.22, 0.095 - i * 0.05, 0.3]], (t) => 0.0045 * (1 - t * 0.7), { seg: 4, col: '#f4f0ff', e: SURF.BASE });
  for (const s of [-1, 1]) blob(h, { c: [s * 0.255, 0.19, -0.03], r: [0.035, 0.055, 0.05], seg: 12, rings: 8, col: pink, e: SURF.SKIN });
  // paddles: broad pink paws with blunt, creamy claws
  for (const [k, s] of RA) {
    const a = P[k];
    latheS(a, [[0, 0.05], [0.085, 0.0], [0.075, -0.1], [0.07, -0.15]], { seg: 16, col: fur, e: SURF.FUR });
    a.pushT(0, -0.22, 0.015, 0, 0.1, s * 0.05);
    blob(a, { r: [0.115, 0.1, 0.05], seg: 20, rings: 14, col: pink, e: SURF.SKIN });
    for (let i = 0; i < 4; i++) { const t = (i - 1.5) / 1.5; a.pushT(t * 0.082, -0.075 - (1 - t * t) * 0.022, 0.006, 0, 0.12, t * 0.42); blob(a, { c: [0, -0.03, 0], r: [0.022, 0.05, 0.018], seg: 10, rings: 8, col: (d) => mixc('#ffe9c8', '#ffffff', sstep(0.2, -0.8, d[1])), e: SURF.GLOSS }); a.pop(); }
    a.pop();
  }
  R.hand = [0, -0.32, 0.07]; R.hatY = 0.36; R.hatR = 0.26; R.height = 1.0; R.scarfY = 0.5; R.scarfR = 0.24;
  R.defaultHat = (g) => { g.pushT(0, 0, 0, 0, -0.06, 0.05, 1.04); minerHat(g, pal.trim); g.pop(); };
  R.scale = 1.22;
  R.mat = { rim: 1.15, spec: 0.2 };
  return R;
}

// A raccoon with a hat problem: a mask he was born with, a big stripy tail, and other people's hats on his head.
export function buildBandit(pal) {
  const R = newRig(), P = R.parts, fur = pal.main, dark = pal.accent, white = pal.trim, belly = mixc(fur, white, 0.62);
  const shade = (d) => mixc(fur, dark, 0.35 * sstep(0.0, -0.95, d[1]));
  R.pivots = { legL: [-0.1, 0.26, 0], legR: [0.1, 0.26, 0], body: [0, 0.23, 0], head: [0, 0.49, 0.02], armL: [-0.23, 0.38, 0.01], armR: [0.23, 0.38, 0.01] };
  for (const [k] of RL) {
    latheS(P[k], [[0, 0.05], [0.08, 0.01], [0.066, -0.1], [0.055, -0.19]], { seg: 16, col: (t) => mixc(fur, dark, sstep(0.35, 0.8, t)), e: SURF.FUR });
    blob(P[k], { c: [0, -0.215, 0.04], r: [0.068, 0.045, 0.11], seg: 18, rings: 10, col: dark, e: SURF.FUR, cut: -0.252 });
  }
  const b = P.body, bo = { c: [0, 0.21, 0], r: [0.25, 0.29, 0.225], push: (d) => 1 + 0.12 * Math.max(0, -d[1]) };
  blob(b, { ...bo, seg: 34, rings: 24, col: shade, e: SURF.FUR });
  oval(b, blobZ(bo), 0, 0.18, 0.16, 0.22, belly, { cols: 16, rows: 10, off: 0.004, e: SURF.FUR });
  // a satchel for smaller hats, on a strap, with a mitten poking out of it
  tube(b, [[-0.17, 0.44, 0.09], [0.0, 0.32, 0.225], [0.2, 0.1, 0.2], [0.27, -0.0, 0.06]], 0.018, { seg: 8, col: '#8a5a34', e: SURF.BASE, sx: 1.7 });
  tube(b, [[-0.17, 0.44, 0.08], [-0.08, 0.47, -0.1], [0.12, 0.24, -0.24], [0.27, 0.02, -0.05]], 0.018, { seg: 8, col: '#8a5a34', e: SURF.BASE, sx: 1.7 });
  blob(b, { c: [0.29, -0.03, 0.02], r: [0.07, 0.1, 0.12], seg: 20, rings: 14, col: '#a8703f', e: SURF.BASE, push: (d) => 1 - 0.15 * Math.max(0, d[1]) });
  blob(b, { c: [0.32, 0.01, 0.02], r: [0.055, 0.055, 0.115], seg: 18, rings: 10, col: '#8a5a34', e: SURF.BASE });
  blob(b, { c: [0.365, -0.01, 0.02], r: 0.017, seg: 10, rings: 8, col: '#ffc93c', e: SURF.GLOSS });
  blob(b, { c: [0.27, 0.09, 0.05], r: [0.034, 0.05, 0.034], seg: 12, rings: 8, col: '#ff5d7a', e: SURF.FABRIC });
  // the head: cheeks fluffed out wide, a white muzzle, the mask
  const h = P.head, ho = { c: [0, 0.16, 0], r: [0.27, 0.235, 0.235], push: (d) => 1 + 0.2 * Math.max(0, Math.abs(d[0]) - 0.45) * sstep(0.45, -0.25, d[1]) };
  blob(h, { ...ho, seg: 38, rings: 26, col: (d) => mixc(fur, white, 0.75 * sstep(0.55, 0.85, Math.abs(d[0])) * sstep(0.35, -0.2, d[1])), e: SURF.FUR });
  const zf0 = blobZ(ho), mz = { c: [0, 0.095, 0.185], r: [0.105, 0.078, 0.105] };
  for (const s of [-1, 1]) {
    // white over the eyes, then the mask itself, sweeping out and down to a point
    oval(h, zf0, s * 0.1, 0.262, 0.088, 0.036, white, { cols: 14, rows: 5, off: 0.0036, e: SURF.FUR });
    h.pid++;
    maskPatch(h, zf0, s, dark);
  }
  oval(h, zf0, 0, 0.29, 0.024, 0.062, dark, { cols: 8, rows: 6, off: 0.004, e: SURF.FUR });
  blob(h, { ...mz, seg: 24, rings: 16, col: white, e: SURF.FUR });
  const zf = (x, y) => Math.max(zf0(x, y), blobZ(mz)(x, y));
  blob(h, { c: [0, 0.132, 0.286], r: [0.036, 0.028, 0.026], seg: 16, rings: 12, col: '#241d30', e: SURF.GLOSS });
  mouth(h, zf, 0.008, 0.062, 0.075, 0.032, { open: 0.7, inside: '#33203a', tongueCol: '#ff9db0' });
  for (const s of [-1, 1]) eye(h, s * 0.1, 0.195, zf0(s * 0.1, 0.195) - 0.022, 0.056, { side: s, iris: pal.skin, pupilSize: 0.42, lidCol: dark, lidE: SURF.FUR, lash: '#17121f', lid: 1.05, lidTilt: 0.12, lashW: 0.05 });
  for (const s of [-1, 1]) {
    // round ears, pale inside
    h.pushT(s * 0.185, 0.33, -0.02, s * 0.25, 0, -s * 0.42);
    blob(h, { c: [0, 0.03, 0], r: [0.078, 0.092, 0.042], seg: 18, rings: 14, col: fur, e: SURF.FUR }); blob(h, { c: [0, 0.028, 0.02], r: [0.05, 0.062, 0.03], seg: 16, rings: 12, col: white, e: SURF.FUR });
    h.pop();
    if (!lowRes()) for (let i = 0; i < 3; i++) lock(h, [[s * 0.255, 0.1 - i * 0.03, 0.05], [s * 0.32, 0.075 - i * 0.042, 0.045], [s * 0.36, 0.035 - i * 0.05, 0.03]], 0.028, white, { e: SURF.FUR });
  }
  for (const [k, s] of RA) {
    const a = P[k];
    latheS(a, [[0, 0.045], [0.062, 0.0], [0.052, -0.12], [0.046, -0.21]], { seg: 14, col: (t) => mixc(fur, dark, sstep(0.45, 0.8, t)), e: SURF.FUR });
    blob(a, { c: [0, -0.24, 0.01], r: [0.052, 0.055, 0.045], seg: 16, rings: 12, col: dark, e: SURF.FUR });
    for (let i = 0; i < 3; i++) blob(a, { c: [(i - 1) * 0.026, -0.29, 0.016], r: [0.015, 0.03, 0.016], seg: 8, rings: 6, col: dark, e: SURF.FUR });
    blob(a, { c: [-s * 0.045, -0.24, 0.035], r: [0.015, 0.026, 0.015], seg: 8, rings: 6, col: dark, e: SURF.FUR });
  }
  // the tail: thick, stripy, curling up behind him, on a spring
  R.extras = [{ part: 'body', pivot: [0, 0.04, -0.2], axis: 'z', stiff: 26, amp: 0.75, build: (g) => {
    const w = (t) => 0.055 + 0.085 * Math.sin(Math.min(1, t * 1.12) * Math.PI * 0.86) ** 0.8;
    tube(g, [[0, 0, 0.03], [0, -0.03, -0.12], [0, 0.03, -0.29], [0, 0.17, -0.41], [0, 0.34, -0.43], [0, 0.47, -0.36]], w, { seg: 18, sub: 6, col: (t) => (Math.floor(t * 9 + 0.35) % 2 ? dark : fur), e: SURF.FUR });
  } }];
  R.hand = [0, -0.29, 0.05]; R.hatY = 0.375; R.hatR = 0.24; R.height = 1.12; R.scarfY = 0.46; R.scarfR = 0.2;
  R.defaultHat = (g) => { g.pushT(0, 0.02, -0.01, 0, 0, 0.04, 0.92); towerHat(g, 2); g.pop(); };
  R.stackY = 0.33; // (where the next hat goes)
  R.scale = 1.12;
  R.mat = { rim: 1.15, spec: 0.22 };
  return R;
}
// one side of the mask: round the eye, narrowing to the cheek
function maskPatch(g, zf, s, col) {
  const U = 16, V = 6;
  surface(g, res(U, 8), V, (u, v) => {
    const x = s * (0.012 + u * 0.232), k = u < 0.4 ? sstep(0, 0.4, u) : 1, top = 0.232 + 0.016 * Math.sin(u * 3.1) - 0.05 * sstep(0.55, 1, u), bot = 0.168 - 0.032 * k + 0.012 * sstep(0.6, 1, u) - 0.02 * sstep(0.35, 0.7, u);
    const y = bot + (top - bot) * v; return [x, y, zf(x, y) + 0.0042];
  }, col, { e: SURF.FUR, out: (u, v, p) => [p[0], p[1] - 0.16, 0.6] });
}

// ---------------------------------------------------------------- the cookie, 0 whole .. 3 hanging together by icing
const BITES = [[0.62, 0.5, 0.17], [2.5, 0.52, 0.16], [4.35, 0.49, 0.19], [5.45, 0.53, 0.15], [1.55, 0.54, 0.13], [3.5, 0.55, 0.14]];
export function buildCookie(g, stage) {
  const Rr = 0.5, bites = BITES.slice(0, [0, 1, 3, 6][stage]), U = res(56, 24);
  const rim = (a) => {
    let r = Rr * (1 + 0.014 * Math.sin(a * 7 + 1) + 0.008 * Math.sin(a * 13));
    const ux = Math.cos(a), uy = Math.sin(a);
    for (const [ba, bc, br] of bites) {
      const cx = Math.cos(ba) * bc, cy = Math.sin(ba) * bc, along = ux * cx + uy * cy, off2 = cx * cx + cy * cy - along * along;
      const b2 = br * (1 + 0.1 * Math.abs(Math.sin(a * 24))); // (tooth marks)
      if (along > 0 && off2 < b2 * b2) r = Math.min(r, along - Math.sqrt(b2 * b2 - off2));
    }
    return r;
  };
  const bitten = (a) => rim(a) < Rr * 0.95;
  // across the front, round the edge and over the back
  const prof = [[0, 0.05], [0.25, 0.054], [0.5, 0.054], [0.72, 0.051], [0.88, 0.043], [0.97, 0.024], [1, 0], [0.97, -0.024], [0.85, -0.036], [0, -0.038]], V = prof.length - 1;
  surface(g, U, V, (u, v) => { const a = u * TAU, [k, z] = prof[Math.round(v * V)], r = rim(a) * k; return [Math.cos(a) * r, Math.sin(a) * r, z]; },
    (u, v) => { const k = Math.round(v * V), a = u * TAU, n = Math.sin(a * 11 + k * 2.3) * Math.sin(a * 5 - k) * 0.12; return bitten(a) && k >= 4 && k <= 8 ? '#f0cf9c' : mixc(k < 9 ? '#dda050' : '#b97b3c', '#9c5a28', Math.min(1, Math.max(0, sstep(0.45, 1, prof[k][0]) * 0.75 + n))); },
    { e: SURF.BASE, wrapU: true, out: (u, v) => { const k = Math.round(v * V), a = u * TAU; return k <= 3 ? [0, 0, 1] : k >= 8 ? [0, 0, -1] : [Math.cos(a), Math.sin(a), (5.5 - k) * 0.3]; } });
  const ice = (pts, r, col = '#fffaf2') => tube(g, pts, r, { seg: 8, sub: 3, col, e: SURF.GLOSS });
  // a wavy piped border (it follows what's left of the edge, and is gone where he's been nibbled)
  let run = [];
  for (let i = 0; i <= 72; i++) {
    const a = (i / 72) * TAU, r = Rr * 0.83 + 0.016 * Math.sin(a * 12), ok = r < rim(a) - 0.045;
    if (ok) run.push([Math.cos(a) * r, Math.sin(a) * r, 0.058]);
    if ((!ok || i === 72) && run.length) { if (run.length > 3) tube(g, run, 0.017, { seg: 7, raw: true, col: '#fffaf2', e: SURF.GLOSS }); run = []; }
  }
  // the face the baker gave it: it gets more worried as the bites go in
  for (const s of [-1, 1]) {
    blob(g, { c: [s * 0.13, 0.075, 0.056], r: [0.064, stage > 1 ? 0.078 : 0.07, 0.022], seg: 20, rings: 12, col: '#fffaf2', e: SURF.GLOSS });
    blob(g, { c: [s * 0.13 + (stage === 1 ? 0.018 : 0), 0.07 + (stage === 1 ? 0.02 : 0), 0.076], r: [0.03, 0.036, 0.014], seg: 14, rings: 10, col: '#4a2616', e: SURF.GLOSS });
    blob(g, { c: [s * 0.13 + 0.008 + (stage === 1 ? 0.018 : 0), 0.086 + (stage === 1 ? 0.02 : 0), 0.089], r: 0.008, seg: 8, rings: 6, col: '#ffffff', e: SURF.GLOSS });
    if (stage > 0) ice([[s * 0.075, 0.19 + stage * 0.012, 0.062], [s * 0.13, 0.188 + stage * 0.004, 0.062], [s * 0.18, 0.166, 0.06]], 0.0125);
    blob(g, { c: [s * 0.235, -0.045, 0.052], r: [0.036, 0.036, 0.026], seg: 14, rings: 10, col: s < 0 ? '#ff5d7a' : '#5fd68a', e: SURF.GLOSS });
  }
  const m = [[[-0.11, -0.05], [-0.06, -0.105], [0, -0.122], [0.06, -0.105], [0.11, -0.05]], [[-0.1, -0.1], [-0.04, -0.085], [0.02, -0.105], [0.09, -0.085]], null, null][stage];
  if (m) ice(m.map(([x, y]) => [x, y, 0.06]), 0.0155);
  else { const pts = [], w = stage === 2 ? 0.045 : 0.066, hh = stage === 2 ? 0.042 : 0.07; for (let i = 0; i <= 14; i++) { const a = (i / 14) * TAU; pts.push([Math.cos(a) * w, -0.105 + Math.sin(a) * hh, 0.06]); } blob(g, { c: [0, -0.105, 0.052], r: [w, hh, 0.008], seg: 16, rings: 8, col: '#5a2f1a', e: SURF.BASE }); tube(g, pts, 0.0135, { seg: 7, raw: true, col: '#fffaf2', e: SURF.GLOSS }); }
  // gumdrops round the top, and cracks running in from the bites
  [[1.57, '#ffd23f'], [1.05, '#4fc3ff'], [2.09, '#ff5d7a']].forEach(([a, c]) => { const r = 0.325; if (r < rim(a) - 0.06) blob(g, { c: [Math.cos(a) * r, Math.sin(a) * r, 0.052], r: [0.034, 0.034, 0.03], seg: 14, rings: 10, col: c, e: SURF.GLOSS }); });
  bites.slice(0, stage * 2).forEach(([ba], i) => {
    let a = ba, r = rim(ba) - 0.01; const pts = [[Math.cos(a) * r, Math.sin(a) * r, 0.05]];
    for (let k = 0; k < 2 + stage; k++) { r -= 0.06; a += (k % 2 ? -1 : 1) * (0.2 + 0.05 * i); if (r < 0.05) break; pts.push([Math.cos(a) * r, Math.sin(a) * r, 0.0545]); }
    tube(g, pts, (t) => 0.0085 * (1 - t * 0.75), { seg: 5, sub: 1, col: '#5a2f1a', e: SURF.BASE });
  });
  // a leather loop on the back for his arm
  tube(g, [[-0.1, 0.12, -0.035], [-0.11, 0, -0.085], [-0.1, -0.12, -0.035]], 0.02, { seg: 7, col: '#7a4526', e: SURF.BASE });
  return g;
}

// ---------------------------------------------------------------- the heap of snow a mole pushes up
// open: he's up through the top of it (lower and wider, with a crater to stand in)
export function buildHeap(g, open) {
  const n3 = (x, z) => Math.sin(x * 5.3 + 1.1) * Math.sin(z * 4.7 + 0.4) * 0.5 + Math.sin(x * 11.1 - z * 7.3) * 0.25, U = res(34, 16), V = res(12, 6);
  surface(g, U, V, (u, v) => {
    const a = u * TAU, r = v * (open ? 0.98 : 0.86), x = Math.sin(a) * r, z = Math.cos(a) * r * (open ? 1 : 1.12);
    let y = open ? 0.34 * Math.exp(-(((r - 0.46) / 0.24) ** 2)) + 0.05 * (1 - v) : 0.5 * Math.pow(Math.max(0, 1 - v ** 2.5), 1.25);
    y *= 1 + (open ? 0.3 : 0.2) * n3(x, z); y -= 0.09 * v * v * v;
    return [x, y, z];
  }, (u, v) => mixc('#ffffff', '#b4caec', 0.08 + (open ? 0.5 : 0.75) * sstep(0.3, 1, v) + 0.12 * Math.sin(u * 40) * v), { e: SURF.SNOW, wrapU: true, out: () => [0, 1, 0] });
  // on the move, a little orange flag on a springy stick shows where he's got to (he's very safety-conscious)
  if (!open) {
    tube(g, [[0, 0.4, -0.05], [0.0, 0.7, -0.07], [0.015, 1.06, -0.13]], 0.016, { seg: 6, col: '#f4f7ff', e: SURF.BASE });
    for (const f of [1, -1]) surface(g, 8, 4, (u, v) => { const w = 0.155 * (1 - u); return [0.012 + u * 0.33 + Math.sin(u * 5.5) * 0.025 * u, 0.9 + (v - 0.5) * 2 * w, -0.12 - u * 0.25 + f * 0.002]; }, (u) => mixc('#ff6a10', '#ffa630', u * 0.5), { e: EMIT.SOFT, out: () => [0.6 * f, 0, 0.8 * f] });
    blob(g, { c: [0.015, 1.08, -0.133], r: 0.032, seg: 10, rings: 8, col: '#ffd23f', e: SURF.GLOSS });
  }
  // clods round about
  const N = open ? 11 : 7;
  for (let i = 0; i < N; i++) { const a = i * 2.4 + 0.6, r = (open ? 0.78 : 0.62) + ((i * 7) % 5) * 0.045, s = 0.055 + ((i * 3) % 4) * 0.018; blob(g, { c: [Math.sin(a) * r, 0.02, Math.cos(a) * r], r: [s, s * 0.85, s], seg: 10, rings: 7, col: i % 2 ? '#f7fbff' : '#dfeaf8', e: SURF.SNOW, push: (d) => 1 + 0.16 * Math.sin(d[0] * 9 + i) * Math.sin(d[2] * 8) }); }
  return g;
}
// two bits of fir branch, for looking like a bush
export function buildTwig(g) {
  tube(g, [[0, -0.05, 0], [0.01, 0.16, 0.01], [0, 0.4, 0]], (t) => 0.016 * (1 - t * 0.6), { seg: 6, col: '#6b4a32', e: SURF.BASE });
  for (let i = 0; i < 8; i++) { const y = 0.06 + i * 0.042, l = 0.2 * (1 - i * 0.085); for (const s of [-1, 1]) lock(g, [[0, y, 0], [s * l * 0.55, y + 0.05, 0.02 * (i % 2 ? 1 : -1)], [s * l, y + 0.07, 0.03 * (i % 2 ? 1 : -1)]], 0.034, i % 3 ? '#2f8a5b' : '#3da06c', { e: SURF.BASE, seg: 6 }); }
  blob(g, { c: [0, 0.4, 0], r: [0.03, 0.05, 0.03], seg: 8, rings: 6, col: '#3da06c', e: SURF.BASE });
  for (const [x, y] of [[0.09, 0.17], [-0.1, 0.24]]) blob(g, { c: [x, y, 0.03], r: [0.045, 0.022, 0.03], seg: 10, rings: 7, col: '#ffffff', e: SURF.SNOW });
  return g;
}
export const MOB_BUILDERS = { knight: buildKnight, mole: buildMole, bandit: buildBandit };
