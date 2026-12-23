// Visuals for the buildings you can walk into (layout in shared/world/interiors.js, which the colliders use too).
// Everything inside goes in the `inside` layer (WorldView draws it with the indoor material: less sky light, so
// the fireplace, stove and lamps make warm pools of light); the outer skin of the walls stays in `main`.
// Local coordinates as in interiors.js: origin at the building's centre on the ground, +z out of the door.
import { EMIT, GQ } from '../../engine/geometry.js';
import { hexToRgb } from '../../engine/math3d.js';
import { C } from '../palette.js';
import { OPEN } from '../../../../shared/world/interiors.js';

const TAU = Math.PI * 2;
const darker = (hex, k) => { const c = hexToRgb(hex); return '#' + c.map((v) => Math.round(Math.max(0, Math.min(255, v * 255 * k))).toString(16).padStart(2, '0')).join(''); };

// A window seen from inside (EMIT.SKY: daylight by day, deep blue at night) with a wooden frame and sill.
function skyWindow(g, x, y, z, w, h, face, trim) {
  // the pane faces into the room (-face); x/z are on the inner wall surface
  const P = [[x - w / 2, y, z], [x + w / 2, y, z], [x + w / 2, y + h, z], [x - w / 2, y + h, z]];
  const col = [1, 1, 1];
  const nz = (P[1][0] - P[0][0]) * (P[2][1] - P[0][1]) - (P[1][1] - P[0][1]) * (P[2][0] - P[0][0]);
  if (nz * -face > 0) { g.tri(P[0], P[1], P[2], col, EMIT.SKY); g.tri(P[0], P[2], P[3], col, EMIT.SKY); }
  else { g.tri(P[0], P[2], P[1], col, EMIT.SKY); g.tri(P[0], P[3], P[2], col, EMIT.SKY); }
  const fz = z - face * 0.03;
  g.box(x, y - 0.06, fz, w + 0.16, 0.08, 0.07, trim, { jitter: 0 });
  g.box(x, y + h - 0.02, fz, w + 0.16, 0.08, 0.07, trim, { jitter: 0 });
  for (const s of [-1, 1]) g.box(x + s * (w / 2 + 0.04), y - 0.02, fz, 0.08, h, 0.07, trim, { jitter: 0 });
  g.box(x - 0.02, y, fz - face * 0.01, 0.045, h, 0.04, trim, { jitter: 0, bevel: 0 });
  g.box(x, y + h / 2 - 0.02, fz - face * 0.01, w, 0.045, 0.04, trim, { jitter: 0, bevel: 0 });
  g.box(x, y - 0.12, z - face * 0.09, w + 0.22, 0.06, 0.18, trim, { jitter: 0 });
}

// The shell: outer skin (the building's colour) in `main`, inner skin (the room's colour) in `inside`, a doorway
// with a lintel, a plank floor, a beamed ceiling, skirting, and the windows from the inside.
// windows: [{ x, z, y, w, h, side: 'front'|'back'|'left'|'right' }] in the building's own window positions.
export function hollowShell(L, p, outCol, windows) {
  const S = OPEN[p.open], g = L.main, gi = L.inside || L.main;
  const w = p.w, d = p.d, H = p.wallH, t = S.t, F = S.floor, dw = S.door, dh = S.doorH, ti = 0.05, to = t - ti, WH = H - F;
  // outer skin
  g.box(0, F, -d / 2 + to / 2, w, WH, to, outCol, { jitter: 0.03 });
  for (const s of [-1, 1]) g.box(s * (w / 2 - to / 2), F, 0, to, WH, d, outCol, { jitter: 0.03 });
  const sw = (w - dw) / 2;
  for (const s of [-1, 1]) g.box(s * (dw / 2 + sw / 2), F, d / 2 - to / 2, sw, WH, to, outCol, { jitter: 0.03 });
  g.box(0, F + dh, d / 2 - to / 2, dw, WH - dh, to, outCol, { jitter: 0.03 });
  // inner skin
  const iw = w - to * 2, idd = d - to * 2;
  gi.box(0, F, -d / 2 + to + ti / 2, iw, WH, ti, S.inside, { jitter: 0.02 });
  for (const s of [-1, 1]) gi.box(s * (w / 2 - to - ti / 2), F, 0, ti, WH, idd, S.inside, { jitter: 0.02 });
  const isw = (iw - dw) / 2;
  for (const s of [-1, 1]) gi.box(s * (dw / 2 + isw / 2), F, d / 2 - to - ti / 2, isw, WH, ti, S.inside, { jitter: 0.02 });
  gi.box(0, F + dh, d / 2 - to - ti / 2, dw, WH - dh, ti, S.inside, { jitter: 0.02 });
  // the doorway's reveals and threshold
  for (const s of [-1, 1]) gi.box(s * (dw / 2 + 0.03), F, d / 2 - t / 2, 0.06, dh, t + 0.02, S.trim, { jitter: 0, bevel: 0 });
  gi.box(0, F + dh - 0.03, d / 2 - t / 2, dw + 0.12, 0.08, t + 0.02, S.trim, { jitter: 0, bevel: 0 });
  // floor: planks running front to back, alternating shades
  const iw2 = w - t * 2, id2 = d - t * 2, n = Math.max(4, Math.round(iw2 / 0.42)), pw = iw2 / n;
  // (side by side with no gaps: 1.5 cm gaps between them flickered as dashed lines when you moved; the boards
  // show by their shades) (v0.19)
  for (let i = 0; i < n; i++) gi.box(-iw2 / 2 + pw * (i + 0.5), F - 0.03, 0, pw, 0.06, id2, i % 3 === 0 ? darker(S.floorCol, 0.9) : i % 3 === 1 ? S.floorCol : darker(S.floorCol, 1.07), { jitter: 0.03, bevel: 0 });
  // ceiling with beams across
  gi.box(0, H - 0.15, 0, iw2, 0.15, id2, S.ceiling, { jitter: 0.02 });
  const nb = Math.max(2, Math.round(iw2 / 2.2));
  for (let i = 0; i < nb; i++) gi.box(-iw2 / 2 + (iw2 / nb) * (i + 0.5), H - 0.38, 0, 0.2, 0.24, id2, S.trim, { jitter: 0.03 });
  // skirting boards
  gi.box(0, F, -id2 / 2 + 0.03, iw2, 0.14, 0.05, S.trim, { jitter: 0, bevel: 0 });
  for (const s of [-1, 1]) gi.box(s * (iw2 / 2 - 0.03), F, 0, 0.05, 0.14, id2, S.trim, { jitter: 0, bevel: 0 });
  // windows from the inside
  for (const wn of windows) {
    if (wn.side === 'back' && S.backWindow === false) continue;
    if (wn.side === 'front') skyWindow(gi, wn.x, wn.y, d / 2 - t - 0.004, wn.w, wn.h, 1, S.trim);
    else if (wn.side === 'back') { gi.pushT(0, 0, 0, Math.PI); skyWindow(gi, -wn.x, wn.y, d / 2 - t - 0.004, wn.w, wn.h, 1, S.trim); gi.pop(); }
    else { const s = wn.side === 'right' ? 1 : -1; gi.pushT(s * w / 2, 0, 0, s * Math.PI / 2); skyWindow(gi, wn.x || 0, wn.y, -t - 0.004, wn.w, wn.h, 1, S.trim); gi.pop(); }
  }
}

// A hinged door standing open against the inside of the front wall, beside the doorway (it has a collider).
export function openDoor(L, p, col) {
  const S = OPEN[p.open], gi = L.inside || L.main, d = p.d, t = S.t, F = S.floor, dw = S.door, dh = S.doorH;
  const len = dw - 0.05, x = -dw / 2 - 0.05, z = d / 2 - t - len / 2;
  gi.box(x, F, z, 0.08, dh - 0.05, len, col, { jitter: 0.02 });
  gi.sphere(x + 0.07, F + 1.0, z + len / 2 - 0.12, 0.05, C.gold, { detail: 0, jitter: 0 });
}

// ---------------------------------------------------------------- furniture
const BOOKS = ['#b23a48', '#3f7d5a', '#4f5fa8', '#e0a64a', '#7a4fa0', '#2f8f9f', '#c0783a'];
const TOYS = ['#e0203f', '#f0b000', '#1a6ee0', '#12b04e', '#d83ab0', '#ff8f3a'];

function item(gi, F, it, build) { gi.pushT(it.x, F, it.z, it.rot || 0); build(gi); gi.pop(); }

export const ITEMS = {
  fireplace(g, it, S, H) {
    const { w, d, h } = it, stone = '#a9a39a', dark = '#2a2220';
    g.box(0, 0, 0, w, h, d, stone, { jitter: 0.06 });
    g.box(0, h, -d * 0.15, w * 0.62, H - h - 0.15, d * 0.7, stone, { jitter: 0.06 }); // chimney breast
    g.box(0, 0.12, d / 2 - 0.02, w * 0.56, h * 0.55, 0.06, dark, { jitter: 0, bevel: 0 }); // the opening
    g.box(0, h, 0.05, w + 0.3, 0.12, d + 0.2, '#7a4a2c', { jitter: 0.02 }); // mantel
    g.box(0, -0.02, d / 2 + 0.35, w + 0.4, 0.05, 0.7, '#8d8780', { jitter: 0.04, bevel: 0 }); // hearth
    // logs and flickering flames (TWINKLE)
    for (const s of [-1, 1]) g.pushT(s * 0.12, 0.08, d / 2 + 0.16, s * 0.3, 0, Math.PI / 2).cyl(0, -0.3, 0, 0.08, 0.08, 0.6, 7, '#5a3a22').pop();
    [[0, 0.42, 0.13, '#ff8a2a'], [-0.16, 0.32, 0.09, '#ffb347'], [0.17, 0.34, 0.09, '#ffb347'], [0, 0.26, 0.07, '#fff1a0']].forEach(([x, hh, r, c]) => g.cone(x, 0.14, d / 2 + 0.16, r, hh, 6, c, { e: EMIT.TWINKLE, jitter: 0 }));
    // stockings, garland, a clock and candles on the mantel
    [-0.6, 0, 0.6].forEach((x, i) => { g.box(x, h - 0.48, d / 2 + 0.12, 0.2, 0.5, 0.08, [C.red, '#3f7d5a', C.red][i], { jitter: 0, bevel: 0 }); g.box(x + 0.06, h - 0.5, d / 2 + 0.12, 0.26, 0.12, 0.09, [C.red, '#3f7d5a', C.red][i], { jitter: 0, bevel: 0 }); g.box(x, h - 0.14, d / 2 + 0.13, 0.23, 0.09, 0.1, C.white, { jitter: 0, bevel: 0 }); });
    for (let i = 0; i < 9; i++) g.sphere(-w / 2 + 0.1 + (i / 8) * (w - 0.2), h + 0.13, d / 2 + 0.06, 0.07, i % 2 ? '#2f7a4a' : '#3f8f5a', { detail: 0, jitter: 0.05 });
    for (const x of [-0.7, 0.7]) { g.cyl(x, h + 0.12, 0.15, 0.04, 0.04, 0.22, 6, '#f5ecd8', { jitter: 0 }); g.sphere(x, h + 0.38, 0.15, 0.035, '#ffd27a', { detail: 0, e: EMIT.TWINKLE, jitter: 0 }); }
    g.box(0, h + 0.12, 0.05, 0.3, 0.36, 0.14, '#7a4a2c', { jitter: 0 }); g.cyl(0, h + 0.3, 0.13, 0.1, 0.1, 0.02, 10, '#f5ecd8', { jitter: 0, bevel: 0 });
  },
  rug(g, it) { g.cyl(0, 0.03, 0, it.r, it.r, 0.02, 20, C.gold, { jitter: 0, bevel: 0 }); g.cyl(0, 0.035, 0, it.r * 0.86, it.r * 0.86, 0.02, 20, '#9e2f3c', { jitter: 0, bevel: 0 }); g.cyl(0, 0.04, 0, it.r * 0.45, it.r * 0.45, 0.02, 16, '#d8b45a', { jitter: 0, bevel: 0 }); },
  armchair(g, it) {
    const { w, d, col } = it, c2 = darker(col, 0.8);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.cyl(sx * (w / 2 - 0.1), 0, sz * (d / 2 - 0.1), 0.04, 0.04, 0.14, 5, '#5a3a22');
    g.box(0, 0.12, 0, w, 0.3, d, c2, { jitter: 0.02 });
    g.box(0, 0.42, 0.04, w - 0.3, 0.14, d - 0.2, col, { round: 0.4, jitter: 0.02 }); // cushion
    g.box(0, 0.42, -d / 2 + 0.11, w, 0.62, 0.22, col, { round: 0.25, jitter: 0.02 }); // back
    for (const s of [-1, 1]) g.box(s * (w / 2 - 0.1), 0.42, 0, 0.2, 0.28, d, c2, { round: 0.35, jitter: 0.02 }); // arms
  },
  sidetable(g, it) {
    g.cyl(0, 0, 0, 0.12, 0.18, 0.06, 10, '#5a3a22'); g.cyl(0, 0.06, 0, 0.05, 0.05, it.h - 0.1, 6, '#6b4a33'); g.cyl(0, it.h - 0.05, 0, it.r, it.r, 0.05, 14, '#8a5a3a');
    [[-0.13, 0.08, C.red], [0.12, -0.06, C.white]].forEach(([x, z, c]) => { g.cyl(x, it.h, z, 0.055, 0.05, 0.11, 8, c, { jitter: 0 }); g.cyl(x, it.h + 0.095, z, 0.045, 0.045, 0.012, 8, '#6b3a1e', { jitter: 0, bevel: 0 }); });
    g.cyl(0.04, it.h, 0.15, 0.13, 0.13, 0.015, 12, C.white, { jitter: 0, bevel: 0 });
    for (let i = 0; i < 3; i++) g.cyl(0.04 + Math.cos(i * 2.1) * 0.06, it.h + 0.015, 0.15 + Math.sin(i * 2.1) * 0.06, 0.04, 0.04, 0.02, 8, '#c68a4a', { jitter: 0, bevel: 0 });
  },
  bookshelf(g, it) {
    const { w, d, h } = it, wood = '#6b4a33';
    g.box(0, 0, -d / 2 + 0.03, w, h, 0.06, darker(wood, 0.8));
    for (const s of [-1, 1]) g.box(s * (w / 2 - 0.04), 0, 0, 0.08, h, d, wood);
    g.box(0, h - 0.06, 0, w, 0.08, d + 0.04, wood);
    const shelves = 4, sh = (h - 0.12) / shelves;
    for (let k = 0; k < shelves; k++) {
      const y = 0.04 + k * sh; g.box(0, y, 0, w - 0.1, 0.05, d, wood, { jitter: 0, bevel: 0 });
      let x = -w / 2 + 0.1;
      while (x < w / 2 - 0.16) { const bw = 0.05 + ((x * 37 + k * 11) % 1 + 1) % 1 * 0.06, bh = sh * (0.6 + (((x * 53 + k) % 1) + 1) % 1 * 0.3); g.box(x + bw / 2, y + 0.05, 0.02, bw - 0.008, bh, d - 0.12, BOOKS[Math.abs(Math.round(x * 31 + k * 3)) % BOOKS.length], { jitter: 0.05, bevel: 0 }); x += bw; }
    }
  },
  minitree(g, it) {
    const s = it.h / 1.9, r = it.r;
    g.cyl(0, 0, 0, 0.2 * s, 0.24 * s, 0.22 * s, 8, '#b23a48'); // pot
    g.cyl(0, 0.2 * s, 0, 0.05 * s, 0.06 * s, 0.4 * s, 6, C.bark);
    [[0.4, 1.0, 0.75], [0.85, 0.78, 0.65], [1.25, 0.55, 0.55], [1.58, 0.32, 0.45]].forEach(([y, rr, hh], i) => g.cone(0, y * s, 0, rr * r / 0.55 * 0.95, hh * s, 9, [C.pine, C.pineLight][i % 2], { jitter: 0.04 }));
    for (let i = 0; i < 22; i++) { const t = i / 22, a = t * TAU * 3.2, y = (0.45 + t * 1.35) * s, rr = (1 - t * 0.85) * r * 0.92; g.sphere(Math.cos(a) * rr, y, Math.sin(a) * rr, 0.035 * s + 0.01, TOYS[i % TOYS.length], { detail: 0, e: EMIT.TWINKLE, jitter: 0 }); }
    g.pushT(0, 1.98 * s, 0, 0, Math.PI / 2); for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; g.cone(Math.cos(a) * 0.05, 0, Math.sin(a) * 0.05, 0.05 * s, 0.1 * s, 3, C.gold, { e: EMIT.GLOW, jitter: 0 }); } g.pop();
    [[0.45, 0.3, C.red], [-0.4, 0.35, '#1a6ee0'], [0.1, -0.5, C.gold]].forEach(([x, z, c]) => { g.box(x * s, 0, z * s, 0.3 * s, 0.24 * s, 0.3 * s, c, { jitter: 0 }); g.box(x * s, 0.24 * s, z * s, 0.32 * s, 0.03, 0.06, C.white, { jitter: 0, bevel: 0 }); });
  },
  bed(g, it) {
    const { w, d } = it;
    g.box(0, 0, 0, w, 0.3, d, '#7a4a2c'); g.box(-w / 2 + 0.05, 0, 0, 0.1, 0.9, d, '#6b3a26'); // frame, headboard
    g.box(0.05, 0.3, 0, w - 0.15, 0.18, d - 0.1, '#f5ecd8', { round: 0.3 }); // mattress
    g.box(0.25, 0.46, 0, w - 0.55, 0.08, d - 0.04, '#b23a48', { round: 0.4 }); // quilt
    for (let i = 0; i < 4; i++) g.box(0.25 - (w - 0.55) / 2 + (i + 0.5) * ((w - 0.55) / 4), 0.535, 0, 0.18, 0.012, d - 0.1, i % 2 ? '#e9d8b8' : '#3f7d5a', { jitter: 0, bevel: 0 });
    g.box(-w / 2 + 0.33, 0.46, 0, 0.36, 0.14, d - 0.3, C.white, { round: 0.45 }); // pillow
  },
  lamp(g, it, S, H) {
    const y = it.y;
    g.cyl(0, y + 0.3, 0, 0.012, 0.012, H - y - 0.3, 3, '#333', { jitter: 0, bevel: 0 }); // cord
    g.cone(0, y + 0.05, 0, 0.32, 0.32, 10, '#3f7d5a', { jitter: 0 }); // shade
    g.sphere(0, y + 0.04, 0, 0.11, '#fff2c0', { detail: 1, e: EMIT.GLOW, jitter: 0 });
  },
  pictures(g, it, S, H, p) {
    const w = p.w, d = p.d, t = S.t, y = 1.75;
    [[-1, 0.45 * -1.0, '#5a79c9'], [1, -1.0, '#e0a64a']].forEach(([s, z, c]) => {
      g.pushT(s * (w / 2 - t - 0.02), y - S.floor, z, s * -Math.PI / 2);
      g.box(0, 0, 0, 0.62, 0.48, 0.05, '#7a4a2c'); g.box(0, 0.06, 0.02, 0.5, 0.36, 0.03, c, { jitter: 0, bevel: 0 }); g.sphere(0.08, 0.2, 0.04, 0.06, C.white, { detail: 0, jitter: 0 });
      g.pop();
    });
  },
  counter(g, it) {
    const { w, d, h } = it;
    g.box(0, 0, 0, w, h - 0.06, d, '#8a5a3a'); g.box(0, h - 0.08, 0, w + 0.12, 0.08, d + 0.1, '#5a3a22');
    for (let i = 0; i < 5; i++) g.box(-w / 2 + (i + 0.5) * (w / 5), 0.15, d / 2 + 0.005, w / 5 - 0.12, h - 0.35, 0.02, '#a8754a', { jitter: 0, bevel: 0 });
    g.box(w / 2 - 0.5, h, 0, 0.5, 0.32, 0.4, '#c9b37a'); g.box(w / 2 - 0.5, h + 0.32, -0.06, 0.4, 0.14, 0.06, '#3a6a4a', { e: EMIT.WINDOW, jitter: 0, bevel: 0 }); // till
    [[-1.4, C.red], [-1.0, '#12b04e'], [-0.6, '#f0b000']].forEach(([x, c]) => { g.cyl(x, h, 0, 0.13, 0.13, 0.28, 10, '#dff2ff', { jitter: 0 }); for (let k = 0; k < 5; k++) g.sphere(x + Math.cos(k * 2.3) * 0.06, h + 0.06 + k * 0.035, Math.sin(k * 2.3) * 0.06, 0.035, c, { detail: 0, jitter: 0 }); g.cyl(x, h + 0.28, 0, 0.09, 0.09, 0.05, 10, '#b23a48', { jitter: 0 }); });
  },
  toyshelf(g, it) {
    const { w, d, h } = it, wood = '#7a4a2c', shelves = Math.round(h / 0.7), sh = (h - 0.1) / shelves;
    g.box(0, 0, -d / 2 + 0.03, w, h, 0.06, darker(wood, 0.8));
    for (let k = 0; k <= Math.round(w / 2); k++) g.box(-w / 2 + 0.04 + k * ((w - 0.08) / Math.round(w / 2)), 0, 0, 0.08, h, d, wood);
    for (let k = 0; k < shelves; k++) {
      const y = 0.05 + k * sh; g.box(0, y, 0, w, 0.05, d, wood, { jitter: 0, bevel: 0 });
      for (let x = -w / 2 + 0.25, i = 0; x < w / 2 - 0.2; x += 0.42, i++) {
        const c = TOYS[(i + k * 2) % TOYS.length], kind = (i * 7 + k * 3) % 5, yy = y + 0.05;
        if (kind === 0) { g.sphere(x, yy + 0.1, 0, 0.13, '#a8754a', { detail: GQ.bevel, jitter: 0 }); g.sphere(x, yy + 0.29, 0.02, 0.1, '#a8754a', { detail: 0, jitter: 0 }); for (const s of [-1, 1]) g.sphere(x + s * 0.07, yy + 0.365, 0, 0.04, '#a8754a', { detail: 0, jitter: 0 }); } // teddy
        else if (kind === 1) { g.box(x, yy, 0, 0.14, 0.14, 0.14, c, { jitter: 0 }); g.box(x + 0.02, yy + 0.14, 0.01, 0.12, 0.12, 0.12, TOYS[(i + 2) % 6], { jitter: 0 }); } // blocks
        else if (kind === 2) { g.cyl(x, yy, 0, 0.13, 0.13, 0.18, 10, c, { jitter: 0 }); g.cyl(x, yy + 0.18, 0, 0.13, 0.13, 0.02, 10, C.white, { jitter: 0, bevel: 0 }); } // drum
        else if (kind === 3) g.sphere(x, yy + 0.1, 0, 0.12, c, { detail: GQ.bevel, jitter: 0 }); // ball
        else { g.box(x, yy + 0.04, 0, 0.3, 0.12, 0.14, c, { jitter: 0 }); g.box(x - 0.08, yy + 0.16, 0, 0.12, 0.12, 0.14, c, { jitter: 0 }); for (const s of [-1, 1]) g.pushT(x + s * 0.09, yy + 0.045, 0.06, 0, Math.PI / 2).cyl(0, 0, 0, 0.045, 0.045, 0.03, 10, '#333', { jitter: 0, bevel: 0 }).pop(); } // train
      }
    }
  },
  display(g, it) {
    const { w, d, h } = it;
    g.box(0, 0, 0, w, h, d, '#a8754a'); g.box(0, h - 0.04, 0, w + 0.06, 0.05, d + 0.06, '#5a3a22');
{ const b = '#c68a4a', c = '#ecc48e', at = (x, y, z, r, col, o = {}) => g.sphere(-0.4 + x, h + y, z, r, col, { detail: r > 0.08 ? 2 : 1, jitter: 0, ...o });
      at(0, 0.23, 0, 0.23, b); at(0, 0.22, 0.09, 0.165, c); at(0, 0.56, 0.02, 0.185, b, { sx: 1.08 }); at(0, 0.51, 0.16, 0.085, c, { sy: 0.8 }); at(0, 0.54, 0.235, 0.028, '#3a2418', { sy: 0.75 });
      for (const s of [-1, 1]) { at(s * 0.15, 0.71, 0, 0.07, b); at(s * 0.15, 0.71, 0.035, 0.042, c); at(s * 0.07, 0.6, 0.182, 0.022, '#241a18'); at(s * 0.23, 0.3, 0.08, 0.09, b, { sy: 1.5 }); at(s * 0.14, 0.07, 0.2, 0.1, b, { sz: 1.3 }); at(s * 0.14, 0.07, 0.31, 0.055, c, { sz: 0.5 }); at(s * 0.055, 0.41, 0.17, 0.045, C.red, { sx: 1.4, sz: 0.6 }); }
      at(0, 0.41, 0.185, 0.028, '#a81f33'); } // a big teddy with a bow
    g.box(0.3, h, 0, 0.6, 0.35, 0.4, C.white); for (const x of [0.08, 0.3, 0.52]) g.box(x, h + 0.35, 0, 0.12, 0.18, 0.4, C.white); g.box(0.3, h, 0.205, 0.22, 0.26, 0.02, '#4f5fa8', { jitter: 0, bevel: 0 }); // toy castle
  },
  rockinghorse(g, it) {
    for (const s of [-1, 1]) for (let i = -5; i < 5; i++) { const y = (k) => 0.045 + (k * 0.13) ** 2 * 0.5, z = i * 0.13; g.pushT(s * 0.15, (y(i) + y(i + 1)) / 2, z + 0.065, 0, -Math.atan2(y(i + 1) - y(i), 0.13)).box(0, -0.035, 0, 0.06, 0.07, 0.15, '#7a4a2c', { jitter: 0, bevel: 0 }).pop(); } // (two curved runners)
    for (const z of [-0.25, 0.25]) g.box(0, 0.07, z, 0.36, 0.05, 0.08, '#8a5a3a', { jitter: 0, bevel: 0 });
    g.box(0, 0.5, 0, 0.32, 0.3, 0.75, '#f5ecd8', { round: 0.4 });
    g.pushT(0, 0.68, 0.34, 0, -0.6).box(0, 0, 0, 0.18, 0.42, 0.2, '#f5ecd8', { round: 0.4 }).pop();
    g.box(0, 0.98, 0.44, 0.16, 0.18, 0.3, '#f5ecd8', { round: 0.4 });
    g.box(0, 0.78, 0.25, 0.06, 0.4, 0.22, C.red, { jitter: 0 }); g.box(0, 0.8, -0.05, 0.36, 0.05, 0.3, C.red, { jitter: 0, bevel: 0 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.cyl(sx * 0.12, 0.08, sz * 0.25, 0.045, 0.035, 0.5, 6, '#f5ecd8');
  },
  stove(g, it, S, H) {
    const r = it.r;
    g.cyl(0, 0, 0, r * 0.9, r * 0.8, 0.12, 10, '#2e2e33'); g.cyl(0, 0.12, 0, r, r, 0.85, 12, '#3a3a42'); g.cyl(0, 0.97, 0, r * 1.05, r, 0.1, 12, '#2e2e33');
    g.box(0, 0.35, r - 0.02, r * 0.8, 0.32, 0.06, '#ff8a2a', { e: EMIT.TWINKLE, jitter: 0, bevel: 0 }); // the fire through the door
    g.cyl(0, 1.07, 0, 0.12, 0.12, H - S.floor - 1.07, 8, '#2e2e33', { jitter: 0 });
    g.cyl(0.2, 1.07, 0.1, 0.11, 0.09, 0.16, 8, '#b23a48', { jitter: 0 }); // a kettle
  },
  workbench(g, it) {
    const { w, d, h } = it;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.box(sx * (w / 2 - 0.12), 0, sz * (d / 2 - 0.12), 0.12, h - 0.1, 0.12, '#6b4a33');
    g.box(0, h - 0.12, 0, w, 0.12, d, '#a8754a'); g.box(0, 0.25, 0, w - 0.3, 0.05, d - 0.3, '#8a5a3a', { jitter: 0, bevel: 0 });
    // toys being made, tools
    for (let i = 0; i < 5; i++) {
      const x = -w / 2 + 0.45 + i * ((w - 0.9) / 4), c = TOYS[i % TOYS.length];
      if (i % 3 === 0) { g.box(x, h, 0.1, 0.3, 0.16, 0.18, c, { jitter: 0 }); g.box(x - 0.08, h + 0.16, 0.1, 0.12, 0.12, 0.18, c, { jitter: 0 }); }
      else if (i % 3 === 1) { g.sphere(x, h + 0.11, -0.05, 0.13, '#c68a4a', { detail: 1, jitter: 0 }); g.sphere(x, h + 0.29, -0.03, 0.1, '#c68a4a', { detail: 0, jitter: 0 }); }
      else { g.cyl(x, h, 0, 0.12, 0.12, 0.16, 10, c, { jitter: 0 }); }
    }
    g.box(-w / 2 + 0.25, h, -d / 2 + 0.2, 0.3, 0.05, 0.06, '#9aa3b8', { jitter: 0, bevel: 0 }); g.box(-w / 2 + 0.35, h, -d / 2 + 0.2, 0.1, 0.06, 0.05, '#7a4a2c', { jitter: 0, bevel: 0 }); // hammer
    g.box(w / 2 - 0.35, h, -d / 2 + 0.25, 0.18, 0.22, 0.22, '#3a3f4f'); // vice
  },
  santadesk(g, it) {
    const { w, d, h } = it;
    g.box(0, 0, 0, w, h - 0.08, d, '#6b3a26'); g.box(0, h - 0.08, 0, w + 0.14, 0.09, d + 0.1, '#4a2818');
    for (const s of [-1, 1]) g.box(s * (w / 2 - 0.45), 0.1, d / 2 + 0.005, 0.6, h - 0.3, 0.02, '#8a5a3a', { jitter: 0, bevel: 0 });
    // the Nice List: a long scroll rolling off the desk
    g.pushT(-0.4, h + 0.06, 0, 0, 0, Math.PI / 2).cyl(0, -0.35, 0, 0.06, 0.06, 0.7, 10, '#f5ecd8', { jitter: 0 }).pop();
    g.box(-0.35, h + 0.005, 0.22, 0.6, 0.01, 0.45, '#f5ecd8', { jitter: 0, bevel: 0 });
    for (let i = 0; i < 6; i++) g.box(-0.4, h + 0.012, 0.05 + i * 0.065, 0.42, 0.004, 0.02, '#7a4a2c', { jitter: 0, bevel: 0 });
    g.cyl(0.7, h, -0.15, 0.1, 0.12, 0.05, 8, C.gold); g.cyl(0.7, h + 0.05, -0.15, 0.035, 0.035, 0.22, 6, '#f5ecd8', { jitter: 0 }); g.sphere(0.7, h + 0.3, -0.15, 0.035, '#ffd27a', { detail: 0, e: EMIT.TWINKLE, jitter: 0 });
    g.cyl(0.25, h, -0.25, 0.06, 0.055, 0.12, 8, C.red, { jitter: 0 });
    // Santa's big red chair behind it
    g.pushT(0, 0, -d / 2 - 0.55, Math.PI);
    g.box(0, 0, 0, 1.0, 0.5, 0.85, '#8e1f2c'); g.box(0, 0.5, 0.05, 0.8, 0.15, 0.7, '#b23a48', { round: 0.4 });
    g.box(0, 0.5, -0.36, 1.0, 1.1, 0.24, '#b23a48', { round: 0.25 }); for (const s of [-1, 1]) g.box(s * 0.42, 0.5, 0, 0.18, 0.32, 0.85, '#8e1f2c', { round: 0.35 });
    g.box(0, 1.6, -0.36, 1.04, 0.08, 0.26, C.gold, { jitter: 0 });
    g.pop();
  },
  sacks(g, it) {
    [[0, 0, 0.55, '#a8754a'], [0.7, 0.25, 0.45, '#9a6b45'], [-0.55, 0.3, 0.42, '#b0835a']].forEach(([x, z, r, c], i) => {
      g.sphere(x, r * 0.85, z, r, c, { detail: 1, sy: 1.1, jitter: 0.04 }); g.cyl(x, r * 1.7, z, r * 0.2, r * 0.3, r * 0.35, 8, c, { jitter: 0 }); g.cyl(x, r * 1.72, z, r * 0.24, r * 0.24, 0.05, 8, C.gold, { jitter: 0, bevel: 0 });
      g.box(x + r * 0.2, r * 1.75, z, 0.18, 0.18, 0.18, TOYS[i * 2], { jitter: 0 });
    });
  },
  traintrack(g, it) {
    const { w, d } = it, n = 40, rx = w / 2, rz = d / 2;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU, b = ((i + 1) / n) * TAU, ax = Math.cos(a) * rx, az = Math.sin(a) * rz, bx = Math.cos(b) * rx, bz = Math.sin(b) * rz;
      const yaw = Math.atan2(bx - ax, bz - az), len = Math.hypot(bx - ax, bz - az);
      g.pushT((ax + bx) / 2, 0.02, (az + bz) / 2, yaw); g.box(0, 0, 0, 0.36, 0.025, 0.07, '#7a4a2c', { jitter: 0, bevel: 0 });
      for (const s of [-1, 1]) g.box(s * 0.12, 0.025, 0, 0.03, 0.03, len + 0.02, '#9aa3b8', { jitter: 0, bevel: 0 }); g.pop();
    }
    // a little train on it
    const a0 = 0.5;
    for (let k = 0; k < 4; k++) {
      const a = a0 - k * 0.18, x = Math.cos(a) * rx, z = Math.sin(a) * rz, yaw = Math.atan2(-Math.sin(a) * rx, Math.cos(a) * rz);
      g.pushT(x, 0.06, z, yaw);
      if (k === 0) { g.box(0, 0, 0, 0.26, 0.22, 0.42, C.red, { jitter: 0 }); g.box(0, 0.22, -0.1, 0.24, 0.18, 0.2, C.red, { jitter: 0 }); g.cyl(0, 0.22, 0.12, 0.05, 0.06, 0.16, 8, '#333', { jitter: 0 }); }
      else g.box(0, 0, 0, 0.24, 0.16, 0.36, TOYS[k], { jitter: 0 });
      for (const s of [-1, 1]) for (const zz of [-0.12, 0.12]) g.pushT(s * 0.13, 0.02, zz, 0, 0, Math.PI / 2).cyl(0, -0.02, 0, 0.045, 0.045, 0.04, 8, '#2a2a2a', { jitter: 0, bevel: 0 }).pop();
      g.pop();
    }
  },
};

// Everything inside one building.
export function furnish(L, p) {
  const S = OPEN[p.open], gi = L.inside || L.main, F = S.floor, H = p.wallH;
  for (const it of S.items) {
    const fn = ITEMS[it.k];
    if (!fn) continue;
    if (it.k === 'pictures') { gi.pushT(0, F, 0); fn(gi, it, S, H - F, p); gi.pop(); continue; }
    if (it.k === 'lamp') { gi.pushT(it.x, F, it.z); fn(gi, { ...it, y: it.y - F }, S, H - F); gi.pop(); continue; }
    item(gi, F, it, (g) => fn(g, it, S, H - F));
  }
}
