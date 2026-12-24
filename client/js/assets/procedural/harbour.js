// The harbour crowd (v0.31): Captain Barnacle Grumbleton (a walrus), the kit Torpedo and the Waddle Gang race in,
// Gullible the seagull, and the Bop Seals. Characters are rigs in the same six parts as everybody else; the seal is
// a plain model DelveView tips and bobs.
import { GB, EMIT } from '../../engine/geometry.js';
import { SURF, TAU, mixc, sstep, blob, blobZ, maxZ, latheS, tube, eye, oval, brow, mouth, lock, ringPts, patch } from './sculpt.js';
import { newRig, head } from './characters.js';
import { stationHat } from './hats.js';
import { hexToRgb } from '../../engine/math3d.js';
import { C } from '../palette.js';

const RL = [['legL', -1], ['legR', 1]], RA = [['armL', -1], ['armR', 1]];

// ---------- Captain Barnacle Grumbleton: a huge old walrus in a navy peacoat, brass caps on his tusks ----------
export function buildWalrus(pal) {
  const R = newRig(), P = R.parts, coat = pal.main, coatD = mixc(coat, '#060a18', 0.4), hide = pal.skin, hideD = mixc(hide, '#4a2f3a', 0.45), brass = C.gold;
  R.pivots = { legL: [-0.24, 0.24, 0.06], legR: [0.24, 0.24, 0.06], body: [0, 0.2, 0], head: [0, 1.22, 0.1], armL: [-0.62, 1.02, 0.04], armR: [0.62, 1.02, 0.04] };
  // broad flippers for feet, three blunt toes each
  for (const [k, s] of RL) {
    blob(P[k], { c: [0, -0.08, 0.04], r: [0.17, 0.16, 0.2], seg: 18, rings: 12, col: hide, e: SURF.SKIN });
    for (let i = -1; i <= 1; i++) { P[k].pushT(i * 0.09 + s * 0.02, -0.18, 0.24, i * 0.35 + s * 0.12); blob(P[k], { r: [0.075, 0.05, 0.17], seg: 14, rings: 9, col: mixc(hide, hideD, 0.3), e: SURF.SKIN, cut: -0.042 }); P[k].pop(); }
  }
  const b = P.body;
  // one enormous belly in a double-breasted coat, wider at the hem
  const bo = { c: [0, 0.58, 0.02], r: [0.74, 0.72, 0.66], push: (d) => 1 + 0.07 * Math.max(0, -d[1]) - 0.1 * Math.max(0, d[1]) * Math.max(0, d[1]) }, zb = blobZ(bo);
  blob(b, { ...bo, seg: 44, rings: 30, e: SURF.FABRIC, col: (d) => mixc(coat, coatD, 0.7 * sstep(0.15, -0.95, d[1])) });
  latheS(b, [[0, -0.04], [0.4, -0.035], [0.6, 0.0], [0.685, 0.07], [0.725, 0.17], [0.742, 0.27], [0.728, 0.33]], { c: [0, 0, 0.02], sz: 0.893, seg: 44, col: (t) => mixc(coatD, coat, 0.35 * t), e: SURF.FABRIC });
  tube(b, ringPts(0.035, 0.655, 0.585, 44, 0, 0.02), 0.03, { seg: 6, raw: true, col: mixc(coat, '#ffffff', 0.12), e: SURF.FABRIC, caps: 'none' });
  blob(b, { c: [0, 1.06, -0.02], r: [0.6, 0.27, 0.45], seg: 34, rings: 20, col: coat, e: SURF.FABRIC });
  // the coat's front: an overlap down one side, two rows of brass buttons with anchors' gleam, a big folded collar
  const zf0 = (x, y) => Math.max(zb(x, y), y > 0.95 ? 0.36 : -9);
  tube(b, [0.12, 0.3, 0.5, 0.7, 0.9, 1.06].map((y) => [0.1, y, zf0(0.1, y) + 0.006]), 0.016, { seg: 6, col: coatD, e: SURF.FABRIC });
  for (const sx of [-0.14, 0.27]) for (let i = 0; i < 4; i++) { const y = 0.38 + i * 0.18; blob(b, { c: [sx, y, zf0(sx, y) + 0.012], r: [0.05, 0.05, 0.022], seg: 14, rings: 8, col: brass, e: SURF.GLOSS }); }
  for (const s of [-1, 1]) {
    tube(b, [[s * 0.05, 0.86, zf0(0.05, 0.86) + 0.035], [s * 0.2, 1.02, zf0(0.2, 0.98) + 0.05], [s * 0.4, 1.2, 0.22], [s * 0.42, 1.28, -0.06], [s * 0.2, 1.33, -0.3]], (t) => 0.085 - 0.02 * t, { seg: 12, col: mixc(coat, '#ffffff', 0.07), e: SURF.FABRIC, sx: 0.55 });
    // pocket flaps
    patch(b, zb, s < 0 ? -0.52 : 0.3, s < 0 ? -0.3 : 0.52, () => 0.45, () => 0.36, mixc(coat, '#ffffff', 0.1), { off: 0.009, e: SURF.FABRIC });
  }
  // the end of something knitted, poking out of his pocket (he'd rather you didn't mention it)
  for (let i = 0; i < 4; i++) blob(b, { c: [0.43 + (i % 2) * 0.02, 0.45 + i * 0.028, zb(0.43, 0.46) + 0.02], r: [0.06, 0.022, 0.03], seg: 10, rings: 6, col: i % 2 ? '#fff3dc' : '#e8364f', e: SURF.FABRIC });
  const h = P.head;
  // a great wrinkly head sunk in his collar, two huge whisker pads with a moustache of bristles
  const zf1 = head(h, [0, 0.24, 0], [0.4, 0.36, 0.36], hide, { tint: (d, k) => mixc(k, hideD, 0.5 * sstep(0.0, -0.9, d[1]) + 0.12 * Math.max(0, Math.sin(d[1] * 22)) * sstep(0.2, 0.7, d[1])) });
  const pads = [-1, 1].map((s) => ({ c: [s * 0.125, 0.13, 0.3], r: [0.165, 0.125, 0.145] })), pad = mixc(hide, '#ffffff', 0.22);
  for (const o of pads) blob(h, { ...o, seg: 26, rings: 18, col: (d) => mixc(pad, hide, 0.5 * sstep(-0.1, -0.9, d[1])), e: SURF.SKIN });
  const zf = maxZ(zf1, ...pads.map((o) => blobZ(o)));
  for (const s of [-1, 1]) {
    for (let i = 0; i < 9; i++) { const x = s * (0.05 + (i % 3) * 0.075), y = 0.075 + Math.floor(i / 3) * 0.045, z = zf(x, y); tube(h, [[x, y, z - 0.01], [x + s * 0.05, y - 0.03, z + 0.05], [x + s * 0.09, y - 0.1, z + 0.055]], (t) => 0.011 * (1 - t * 0.75), { seg: 5, col: '#efe6d2', e: SURF.BASE }); }
    // tusks, capped with brass
    tube(h, [[s * 0.12, 0.06, 0.36], [s * 0.135, -0.1, 0.4], [s * 0.125, -0.27, 0.37]], (t) => 0.045 - 0.012 * t, { seg: 12, col: (t) => mixc('#fff8e6', '#e6d3a8', t * 0.5), e: SURF.GLOSS });
    tube(h, [[s * 0.128, -0.235, 0.378], [s * 0.123, -0.305, 0.362]], (t) => 0.041 - 0.012 * t, { seg: 12, col: brass, e: SURF.GLOSS });
  }
  blob(h, { c: [0, 0.215, zf(0, 0.215) + 0.0], r: [0.085, 0.055, 0.06], seg: 18, rings: 12, col: '#5b3a48', e: SURF.GLOSS });
  // small sleepy eyes with heavy bags under mighty white brows
  for (const s of [-1, 1]) {
    eye(h, s * 0.145, 0.33, zf1(s * 0.145, 0.33) - 0.032, 0.056, { side: s, iris: '#6b4a2a', lidCol: hide, lash: hideD, lid: 0.78, lower: 0.5, lidTilt: 0.12 });
    brow(h, zf1, s * 0.15, 0.425, 0.17, 0.06, '#f3efe6', { tilt: s * 0.3, arch: 0.012, e: SURF.FUR, off: 0.012 });
    for (let i = 0; i < 4; i++) { const x = s * (0.09 + i * 0.04); lock(h, [[x, 0.42 + s * 0, zf1(x, 0.42) + 0.01], [x + s * 0.03, 0.44, zf1(x, 0.42) + 0.05], [x + s * 0.07, 0.425, zf1(x, 0.42) + 0.055]], 0.024, '#f3efe6', { e: SURF.FUR }); }
  }
  mouth(h, zf, 0, 0.03, 0.07, 0.035, { open: 0.35, inside: '#4a1f2a', tongueCol: '#e98a90' });
  // earmuffs he never takes off: a band over the top (behind the cap), two big red muffs
  tube(h, Array.from({ length: 13 }, (_, i) => { const a = -1.75 + (i / 12) * 3.5; return [Math.sin(a) * 0.43, 0.24 + Math.cos(a) * 0.4, -0.1]; }), 0.022, { seg: 7, raw: true, col: '#8b1f2e', e: SURF.GLOSS });
  for (const s of [-1, 1]) { blob(h, { c: [s * 0.41, 0.19, -0.03], r: [0.085, 0.15, 0.15], seg: 22, rings: 14, col: '#e8364f', e: SURF.FUR }); blob(h, { c: [s * 0.48, 0.19, -0.03], r: [0.03, 0.09, 0.09], seg: 16, rings: 8, col: '#8b1f2e', e: SURF.BASE }); }
  // the captain's cap: white crown, navy band, gold braid, a glossy peak, a little lighthouse badge
  h.pushT(0, 0.53, 0.02, 0, -0.1);
  latheS(h, [[0.29, -0.03], [0.3, 0.05]], { seg: 32, raw: true, col: coat, e: SURF.FABRIC });
  latheS(h, [[0.3, 0.04], [0.37, 0.09], [0.38, 0.13], [0.3, 0.17], [0, 0.18]], { seg: 32, col: '#fdfbf5', e: SURF.FABRIC, sz: 0.95 });
  tube(h, ringPts(0.012, 0.305, 0.305, 32), 0.013, { seg: 6, raw: true, col: brass, e: SURF.GLOSS, caps: 'none' });
  blob(h, { c: [0, -0.035, 0.25], r: [0.25, 0.02, 0.2], seg: 24, rings: 8, col: '#16181f', e: SURF.GLOSS, keep: (d) => d[2] > -0.35 });
  blob(h, { c: [0, 0.08, 0.335], r: [0.05, 0.05, 0.02], seg: 14, rings: 8, col: brass, e: SURF.GLOSS });
  h.box(0, 0.05, 0.35, 0.022, 0.06, 0.012, '#fdfbf5', { jitter: 0, bevel: 0 }); h.box(0, 0.075, 0.352, 0.024, 0.014, 0.012, '#e8364f', { jitter: 0, bevel: 0 });
  h.pop();
  for (const [k, s] of RA) {
    const a = P[k];
    tube(a, [[0, 0.05, 0], [s * 0.05, -0.2, 0.03], [s * 0.04, -0.42, 0.09]], (t) => 0.175 - 0.035 * t, { seg: 18, sub: 4, col: (t) => mixc(coat, coatD, t * 0.35), e: SURF.FABRIC, caps: 'start' });
    a.pushT(s * 0.04, -0.4, 0.085, 0, -0.25); latheS(a, [[0.145, -0.03], [0.165, -0.02], [0.165, 0.05], [0.15, 0.06]], { seg: 18, col: mixc(coat, '#ffffff', 0.1), e: SURF.FABRIC }); for (let i = -1; i <= 1; i++) tube(a, ringPts(0.015 + i * 0.022, 0.169, 0.169, 18), 0.006, { seg: 4, raw: true, col: brass, e: SURF.GLOSS, caps: 'none' }); a.pop();
    blob(a, { c: [s * 0.03, -0.56, 0.12], r: [0.13, 0.17, 0.07], seg: 18, rings: 12, col: hide, e: SURF.SKIN });
    for (let i = -1; i <= 1; i++) blob(a, { c: [s * 0.03 + i * 0.07, -0.7, 0.13], r: [0.045, 0.06, 0.045], seg: 10, rings: 7, col: mixc(hide, hideD, 0.25), e: SURF.SKIN });
  }
  R.hand = [0.03, -0.6, 0.14]; R.hatY = 0.6; R.hatR = 0.32; R.height = 2.05; R.scarfY = 1.15; R.scarfR = 0.4;
  R.defaultHat = null; R.style = { waddle: true };
  R.mat = { rim: 0.95, spec: 0.2 };
  return R;
}

// ---------- the Waddle Gang: racing goggles, a number and a scarf that streams out behind ----------
export function racerKit(R, pal) {
  const h = R.parts.head, b = R.parts.body, band = pal.band || '#e8364f';
  // goggles pushed up on the forehead: a strap round the head, two brass-rimmed lenses
  tube(h, Array.from({ length: 27 }, (_, i) => { const a = (i / 26) * TAU; return [Math.sin(a) * 0.253, 0.322 - 0.03 * Math.cos(a), Math.cos(a) * 0.243]; }), 0.019, { seg: 6, raw: true, col: '#3a2a22', e: SURF.BASE, caps: 'none' });
  for (const s of [-1, 1]) {
    h.pushT(s * 0.085, 0.355, 0.225, s * 0.3, -0.62);
    latheS(h, [[0.075, -0.02], [0.082, 0.0], [0.075, 0.022], [0.06, 0.026]], { seg: 20, raw: true, col: C.gold, e: SURF.GLOSS });
    blob(h, { c: [0, 0.012, 0], r: [0.064, 0.02, 0.064], seg: 18, rings: 8, col: pal.lens || '#ff9a3d', e: SURF.GLOSS });
    h.pop();
  }
  R.defaultHat = null; R.hatExtra = null; // (nothing on his head but the goggles: hats blow off)
  // a scarf in the racer's own colour, its number on a white disc
  tube(b, ringPts(0.8, 0.285, 0.265, 28), 0.05, { seg: 10, raw: true, col: band, e: SURF.FABRIC, caps: 'none' });
  const zb = blobZ({ c: [0, 0.45, 0], r: [0.4, 0.5, 0.37] });
  oval(b, zb, 0, 0.5, 0.13, 0.13, '#ffffff', { off: 0.012, cols: 14, rows: 8, e: SURF.FABRIC });
  oval(b, zb, 0, 0.5, 0.115, 0.115, band, { off: 0.015, cols: 14, rows: 8, e: SURF.FABRIC });
  for (const [x, y, w, hh] of DIGIT[pal.num || 1]) patch(b, zb, x - w / 2, x + w / 2, () => 0.5 + y + hh / 2, () => 0.5 + y - hh / 2, '#ffffff', { off: 0.019, e: SURF.FABRIC });
  R.extras.push({ part: 'body', pivot: [0.12, 0.8, -0.24], axis: 'x', amp: 0.9, stiff: 40, build: (g) => { tube(g, [[0, 0, 0], [0.03, -0.12, -0.08], [0.0, -0.28, -0.12], [0.04, -0.42, -0.2]], (t) => 0.05 + 0.012 * t, { seg: 8, col: (t) => (Math.floor(t * 7) % 2 ? '#ffffff' : band), e: SURF.FABRIC, sx: 0.35 }); } });
}
const DIGIT = {
  1: [[0, 0, 0.032, 0.14]], 2: [[0, 0.056, 0.08, 0.026], [0.028, 0.028, 0.026, 0.05], [0, 0, 0.08, 0.026], [-0.028, -0.028, 0.026, 0.05], [0, -0.056, 0.08, 0.026]],
  3: [[0, 0.056, 0.08, 0.026], [0.028, 0, 0.026, 0.13], [0, 0, 0.07, 0.026], [0, -0.056, 0.08, 0.026]], 4: [[-0.028, 0.03, 0.026, 0.08], [0.02, 0, 0.026, 0.14], [0, -0.008, 0.085, 0.026]],
};

// ---------- Gullible: a round, earnest, very gullible seagull, frosted up as big as a sleigh ----------
// The wings hang like arms (feathers down) and lift out sideways to fly: GullRig poses them.
export function buildGull(pal) {
  const R = newRig(), P = R.parts, white = pal.main, grey = pal.trim, beak = pal.skin, dark = pal.accent, frost = '#a9e2ff';
  R.pivots = { legL: [-0.13, 0.2, 0.0], legR: [0.13, 0.2, 0.0], body: [0, 0.18, 0], head: [0, 0.68, 0.18], armL: [-0.27, 0.6, 0.0], armR: [0.27, 0.6, 0.0] };
  for (const [k] of RL) {
    tube(P[k], [[0, 0.04, 0], [0, -0.13, 0.0]], 0.022, { seg: 8, col: beak, e: SURF.GLOSS });
    for (let i = -1; i <= 1; i++) { P[k].pushT(i * 0.035, -0.165, 0.055, i * 0.42); blob(P[k], { r: [0.036, 0.016, 0.085], seg: 12, rings: 7, col: beak, e: SURF.GLOSS, cut: -0.012 }); P[k].pop(); }
    blob(P[k], { c: [0, -0.168, 0.045], r: [0.075, 0.012, 0.07], seg: 14, rings: 6, col: mixc(beak, '#c86a10', 0.25), e: SURF.BASE });
  }
  const b = P.body;
  // plump and egg-shaped, longer behind; a grey back like a cape, frost sparkling along its edge
  const bo = { c: [0, 0.36, -0.02], r: [0.33, 0.34, 0.42], push: (d) => 1 + 0.1 * Math.max(0, d[2]) * Math.max(0, -d[1]) - 0.12 * Math.max(0, -d[2]) * Math.max(0, d[1]) };
  blob(b, { ...bo, seg: 40, rings: 28, e: SURF.FUR, col: (d) => { const k = sstep(0.2, 0.32, d[1] - d[2] * 0.55 - Math.abs(d[0]) * 0.05), e = Math.exp(-Math.pow((d[1] - d[2] * 0.55 - 0.24) * 14, 2)); return mixc(mixc(mixc(white, '#cfdcf0', 0.6 * sstep(-0.1, -0.95, d[1])), grey, k), frost, e * 0.7); } });
  // tail feathers, fanned
  for (let i = -2; i <= 2; i++) { b.pushT(i * 0.05, 0.36, -0.4, i * 0.22, 0.12); blob(b, { c: [0, 0, -0.16], r: [0.055, 0.02, 0.2], seg: 12, rings: 8, col: (d) => mixc(white, dark, sstep(-0.45, -0.75, d[2])), e: SURF.FABRIC }); b.pop(); }
  for (let i = 0; i < 7; i++) { const a = (i - 3) * 0.34; lock(b, [[Math.sin(a) * 0.24, 0.6, 0.2 + Math.cos(a) * 0.1], [Math.sin(a) * 0.29, 0.52, 0.3 + Math.cos(a) * 0.12], [Math.sin(a) * 0.27, 0.43, 0.32 + Math.cos(a) * 0.12]], 0.06, i % 2 ? white : mixc(white, '#dfe9f7', 0.7), { e: SURF.FUR }); }
  const h = P.head;
  const zf = head(h, [0, 0.16, 0], [0.235, 0.235, 0.24], white, { e: SURF.FUR });
  // enormous, wide-set, slightly crossed eyes: he believes everything he sees
  for (const s of [-1, 1]) {
    eye(h, s * 0.105, 0.225, zf(s * 0.105, 0.225) - 0.036, 0.088, { side: s, iris: pal.iris, irisSize: 0.5, pupilSize: 0.26, gaze: [-0.16, 0.02], lidCol: white, lidE: SURF.FUR, lash: dark, lid: 1.2, lower: 0.2, lashW: 0.05 });
    brow(h, zf, s * 0.115, 0.345, 0.12, 0.034, grey, { tilt: s * 0.35, arch: 0.012, e: SURF.FUR, off: 0.012 });
  }
  // a big hooked yellow beak with an orange spot; the lower half hangs open a little
  tube(h, [[0, 0.15, 0.17], [0, 0.145, 0.33], [0, 0.115, 0.46], [0, 0.04, 0.505]], (t) => 0.078 * (1 - 0.72 * t * t), { seg: 16, sub: 4, col: (t) => mixc(beak, '#fff0a8', 0.25 * (1 - t)), e: SURF.GLOSS, sx: 0.82 });
  tube(h, [[0, 0.095, 0.18], [0, 0.062, 0.31], [0, 0.028, 0.42]], (t) => 0.052 * (1 - 0.7 * t), { seg: 14, sub: 3, col: mixc(beak, '#d9760f', 0.35), e: SURF.GLOSS, sx: 0.85 });
  for (const s of [-1, 1]) blob(h, { c: [s * 0.028, 0.04, 0.385], r: [0.014, 0.02, 0.026], seg: 10, rings: 7, col: '#e8462a', e: SURF.GLOSS });
  for (const s of [-1, 1]) blob(h, { c: [s * 0.045, 0.175, 0.285], r: [0.008, 0.007, 0.022], seg: 8, rings: 5, col: '#8a5a10', e: SURF.BASE });
  // tufty hair, and (while he's frosted up) a crest of icicles
  for (let i = -1; i <= 1; i++) lock(h, [[i * 0.04, 0.38, 0.03], [i * 0.07, 0.45, 0.0], [i * 0.12, 0.47, -0.07]], 0.03, i ? white : grey, { e: SURF.FUR });
  R.extras.push({ part: 'head', pivot: [0, 0.36, -0.02], axis: 'x', amp: 0.15, stiff: 90, build: (g) => { for (let i = 0; i < 6; i++) { const u = i / 5, a = -0.5 + u * 1.5; tube(g, [[0, 0.01, 0.06 - u * 0.2], [0, 0.1 + 0.1 * Math.sin(u * 3), 0.05 - u * 0.28], [0, 0.17 + 0.13 * Math.sin(u * 3), 0.02 - u * 0.36]], (t) => 0.034 * (1 - t * 0.9), { seg: 6, col: (t) => mixc('#7cc9ff', '#ffffff', t * 0.8), e: SURF.GLOSS }); void a; } } });
  // wings: long, grey above, black tips with white spots, three rows of feathers
  for (const [k, s] of RA) {
    const a = P[k];
    blob(a, { c: [s * 0.01, -0.42, -0.02], r: [0.06, 0.48, 0.17], seg: 20, rings: 18, e: SURF.FABRIC, push: (d) => [1, 1, 1 - 0.35 * Math.max(0, -d[1])], col: (d) => mixc(mixc(mixc(grey, white, sstep(0.1, -0.45, d[0] * s)), white, 0.8 * sstep(0.72, 0.95, d[2])), dark, sstep(-0.72, -0.84, d[1])) });
    for (let i = 0; i < 9; i++) {
      const u = i / 8, y = -0.12 - u * 0.68, len = 0.26 + 0.16 * Math.sin(u * 2.6 + 0.3); // (from the elbow to the wingtip, sweeping back and down)
      a.pushT(s * 0.005, y, -0.06, 0, 0.35 + u * 1.05); // rx: tips the feather from pointing back to pointing down the wing
      blob(a, { c: [0, 0, -len * 0.55], r: [0.022, 0.06, len * 0.62], seg: 10, rings: 9, e: SURF.FABRIC, col: (d) => (u > 0.6 ? mixc(dark, '#ffffff', d[2] < -0.86 ? 1 : 0) : mixc(grey, white, sstep(-0.3, -0.9, d[2]))) });
      a.pop();
    }
    for (let i = 0; i < 5; i++) tube(a, [[s * 0.03, -0.1 - i * 0.15, 0.095 - i * 0.012], [s * 0.035, -0.16 - i * 0.15, 0.145 - i * 0.012], [s * 0.03, -0.24 - i * 0.15, 0.155 - i * 0.014]], (t) => 0.02 * (1 - t * 0.85), { seg: 5, col: frost, e: SURF.GLOSS });
  }
  R.hand = [0, -0.75, 0.04]; R.hatY = 0.38; R.hatR = 0.22; R.height = 1.25; R.scarfY = 0.56; R.scarfR = 0.22;
  R.defaultHat = null; R.scale = 2.5;
  R.mat = { rim: 1.05, spec: 0.16 };
  R.ao = { k: 0.5, max: 0.2, r: 0.08, grad: 0.08 };
  return R;
}

// ---------- Bop Seals: sat up in a hole in the ice, nose in the air, waiting for you to throw something ----------
export function buildSeal(g) {
  const fur = '#b9bfcc', light = '#f6f4f0', dark = '#7a8196';
  const body = { c: [0, 0.62, 0], r: [0.52, 0.78, 0.5], push: (d) => 1 + 0.12 * Math.max(0, -d[1]) - 0.14 * Math.max(0, d[1]) }, zb = blobZ(body);
  blob(g, { ...body, seg: 30, rings: 24, e: 0, cut: 0, col: (d) => mixc(mixc(fur, dark, 0.35 * sstep(0.1, 0.9, -d[2])), dark, (Math.sin(d[0] * 11 + 2) * Math.sin(d[1] * 9) * Math.sin(d[2] * 10 + 1) > 0.42 ? 0.55 : 0)) });
  oval(g, zb, 0, 0.55, 0.36, 0.48, light, { cols: 18, rows: 12, off: 0.006 });
  // flippers held out for balance
  for (const s of [-1, 1]) { g.pushT(s * 0.44, 0.72, 0.1, 0, 0.2, s * 0.95); blob(g, { c: [0, -0.22, 0], r: [0.12, 0.3, 0.055], seg: 16, rings: 10, col: mixc(fur, dark, 0.3), e: 0 }); g.pop(); }
  // the head tipped up, a shiny button nose, whiskers, big dark hopeful eyes
  g.pushT(0, 1.36, 0.08, 0, -0.42);
  blob(g, { r: [0.36, 0.33, 0.36], seg: 28, rings: 18, col: fur, e: 0 });
  for (const s of [-1, 1]) blob(g, { c: [s * 0.095, -0.07, 0.3], r: [0.13, 0.1, 0.11], seg: 18, rings: 12, col: light, e: 0 });
  blob(g, { c: [0, 0.015, 0.4], r: [0.075, 0.055, 0.05], seg: 16, rings: 10, col: '#232a3e', e: SURF.GLOSS });
  for (const s of [-1, 1]) {
    blob(g, { c: [s * 0.16, 0.1, 0.275], r: [0.075, 0.082, 0.055], seg: 16, rings: 12, col: '#1a2136', e: SURF.GLOSS });
    blob(g, { c: [s * 0.185, 0.135, 0.322], r: [0.02, 0.02, 0.012], seg: 8, rings: 6, col: '#ffffff', e: EMIT.SOFT });
    for (let i = -1; i <= 1; i++) tube(g, [[s * 0.15, -0.07 + i * 0.03, 0.37], [s * 0.3, -0.08 + i * 0.06, 0.4], [s * 0.42, -0.11 + i * 0.08, 0.36]], 0.007, { seg: 4, col: '#f4f8ff', e: 0 });
  }
  g.pop();
}
void lock;

// ------------------------------------------------------------------ Stationmaster Flapjack (v0.37)
// the cap, a smart red waistcoat with brass buttons, a whistle on a cord, and a little green flag for "off you go"
export function stationKit(R) {
  const h = R.parts.head, b = R.parts.body, red = '#c8283c', zb = blobZ({ c: [0, 0.45, 0], r: [0.4, 0.5, 0.37] });
  R.defaultHat = null; R.hatExtra = null;
  h.pushT(0, 0.355, 0.0, 0, -0.1); stationHat(h); h.pop();
  for (const s of [-1, 1]) patch(b, zb, s > 0 ? 0.035 : -0.3, s > 0 ? 0.3 : -0.035, (x) => 0.76 - Math.abs(x) * 0.35, (x) => 0.2 + Math.abs(x) * 0.25, red, { off: 0.02, cols: 12, rows: 12, e: SURF.FABRIC });
  for (let i = 0; i < 3; i++) blob(b, { c: [0.06, 0.36 + i * 0.12, zb(0.06, 0.36 + i * 0.12) + 0.028], r: [0.02, 0.02, 0.012], seg: 12, rings: 8, col: C.gold, e: SURF.GLOSS });
  tube(b, ringPts(0.8, 0.27, 0.25, 28), 0.03, { seg: 8, raw: true, col: '#ffffff', e: SURF.FABRIC, caps: 'none' });
  tube(b, [[-0.16, 0.76, zb(-0.16, 0.76) + 0.03], [-0.13, 0.62, zb(-0.13, 0.62) + 0.045], [-0.1, 0.52, zb(-0.1, 0.52) + 0.05]], 0.008, { seg: 5, col: '#f2ead8' });
  blob(b, { c: [-0.1, 0.49, zb(-0.1, 0.49) + 0.055], r: [0.034, 0.026, 0.024], seg: 14, rings: 8, col: C.gold, e: SURF.GLOSS });
  const a = R.parts.armR; if (a) { a.pushT(0.02, -0.3, 0.1, 0, -0.5); a.cyl(0, 0, 0, 0.012, 0.012, 0.42, 6, '#8a5e3c', { jitter: 0, bevel: 0 }); const c = hexToRgb('#2fa45a'); for (const f of [1, -1]) { const A = [0, 0.42, 0], B = [0, 0.22, 0], D = [0.005, 0.24, 0.26], E = [0.005, 0.4, 0.26]; if (f > 0) a.quad(A, B, D, E, c, SURF.FABRIC); else a.quad(E, D, B, A, c, SURF.FABRIC); } a.pop(); }
}
