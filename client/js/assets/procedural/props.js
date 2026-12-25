// Procedural prop models in local space (ground at y=0, front faces +Z).
// Each builder receives layer builders {main, ice, cave} already transformed to the prop's
// world placement, plus the prop record from shared/world/layout.js.
import { stables, hay, oven } from './stables.js';
import { cliff, squarish, dome, boulder, hsh } from './rocks.js';
import { EMIT, GQ } from '../../engine/geometry.js';
import { C } from '../palette.js';
import { hexToRgb } from '../../engine/math3d.js';
import { BUILD_PIECES } from '../../../../shared/content/items.js';
import { OPEN } from '../../../../shared/world/interiors.js';
import { star as goldStar } from './items.js';
import { hollowShell, openDoor, furnish } from './interiors.js';
import { solidRuns, bastionSegs, PARA_T } from '../../../../shared/world/layout.js';
import { igloo, confiscated, iceBoat, raceFlag } from './fjordrun.js';
import { whooshHole } from './whooshset.js';
import { feast } from './palace.js';

const TAU = Math.PI * 2;
let lightIdx = 0;
export function bulb(g, x, y, z, r = 0.075) {
  g.sphere(x, y, z, r, C.lights[lightIdx++ % C.lights.length], { detail: 0, e: EMIT.TWINKLE, jitter: 0 });
}
// a thin cord from a to b (three-sided: it's only ever a line)
export function cord(g, ax, ay, az, bx, by, bz, r = 0.016, col = '#2f4a3c') {
  const dx = bx - ax, dy = by - ay, dz = bz - az, l = Math.hypot(dx, dy, dz) || 1, ux = dx / l, uy = dy / l, uz = dz / l, h = Math.hypot(ux, uz), s = h > 0.1 ? [uz / h, 0, -ux / h] : [1, 0, 0], t = [uy * s[2] - uz * s[1], uz * s[0] - ux * s[2], ux * s[1] - uy * s[0]], c = hexToRgb(col);
  const P = (k, x, y, z) => { const a = (k / 3) * TAU, ca = Math.cos(a) * r, sa = Math.sin(a) * r; return [x + s[0] * ca + t[0] * sa, y + s[1] * ca + t[1] * sa, z + s[2] * ca + t[2] * sa]; };
  for (let k = 0; k < 3; k++) { const p = P(k, ax, ay, az), q = P(k + 1, ax, ay, az), u = P(k + 1, bx, by, bz), v = P(k, bx, by, bz); g.quad(p, q, u, v, c); }
}
// string lights on their cord. The two ends are where it's tied: put them on (or in) something
export function lightsAlong(g, ax, ay, az, bx, by, bz, spacing = 0.5, sag = 0.12, r = 0.075) {
  const L = Math.hypot(bx - ax, by - ay, bz - az), n = Math.max(2, Math.round(L / spacing)), at = (i) => { const t = i / n; return [ax + (bx - ax) * t, ay + (by - ay) * t - Math.sin(Math.PI * t) * sag, az + (bz - az) * t]; };
  for (let i = 0; i < n; i++) cord(g, ...at(i), ...at(i + 1));
  for (let i = 0; i <= n; i++) {
    const t = i / n, s = Math.sin(Math.PI * t) * sag;
    bulb(g, ax + (bx - ax) * t, ay + (by - ay) * t - s, az + (bz - az) * t, r);
  }
}
// a round bar from a to b
export function pole(g, ax, ay, az, bx, by, bz, r0, r1 = r0, seg = 6, col = C.wood, o = {}) {
  const dx = bx - ax, dy = by - ay, dz = bz - az, l = Math.hypot(dx, dy, dz);
  g.pushT(ax, ay, az, Math.atan2(dx, dz), Math.acos(Math.max(-1, Math.min(1, dy / l)))); g.cyl(0, 0, 0, r1, r0, l, seg, col, { jitter: 0.02, ...o }); g.pop();
}
export function stripedPole(g, x, y, z, r, h, a = C.red, b = C.white, band = 0.28) {
  const n = Math.ceil(h / band);
  for (let i = 0; i < n; i++) g.cyl(x, y + i * band, z, r, r, Math.min(band, h - i * band), 8, i % 2 ? a : b, { jitter: 0.02, bevel: 0, caps: i === n - 1 || i === 0 });
}
function icicles(g, x0, x1, y, z, seed = 1) { // (y, z: the eave's lower edge)
  for (let x = x0; x <= x1; x += 0.32) {
    const h = 0.18 + ((Math.sin(x * 12.9 + seed) * 43758.5) % 1 + 1) % 1 * 0.42;
    g.cyl(x, y - h, z - Math.sign(z) * 0.07, 0.062, 0, h + 0.09, 5, C.iceLight, { jitter: 0.02 }); // (grown into the eave, not hung in front of it)
  }
}
function snowCap(g, x, y, z, sx, sz, h = 0.18) { g.box(x, y, z, sx, h, sz, C.snow, { taper: 0.12, jitter: 0.02, ...(GQ.bevel ? { round: 0.45 } : {}) }); }

// ---------- buildings ----------
// A pane of window glass (EMIT.GLASS) at depth z facing +z*face: the vertex colours are the room's light behind
// it, warm and bright in the middle (a lamp), deeper amber at the edges.
export function glassPane(g, x, y, z, w, h, face = 1, warm = '#ffd690', edge = '#c4733a') {
  const W = hexToRgb(warm), E = hexToRgb(edge), hw = w / 2;
  const c = [x, y + h * 0.42, z], q = [[x - hw, y, z], [x + hw, y, z], [x + hw, y + h, z], [x - hw, y + h, z]];
  for (let i = 0; i < 4; i++) {
    const a = q[i], b = q[(i + 1) % 4];
    // face the pane outwards (+z * face)
    const nz = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    if (nz * face > 0) g.tri3(a, b, c, E, E, W, EMIT.GLASS); else g.tri3(a, c, b, E, W, E, EMIT.GLASS);
  }
}
const CURTAINS = ['#b23a48', '#3f7d5a', '#e9d8b8', '#4f5fa8', '#c0783a'];
// A cottage window: a recessed frame (four bars), the glass with the room glowing behind it at night, curtains
// drawn to the sides (softly lit from inside at night), mullions, and a sill with a cushion of snow.
function window_(g, x, y, z, w = 0.9, h = 0.95, frame = C.white, face = 1, curtain) {
  const t = 0.09, d = 0.13, fz = z + 0.035 * face;
  g.box(x, y - 0.06, fz, w + 0.18, t, d, frame, { jitter: 0.01 });
  g.box(x, y + h - 0.03, fz, w + 0.18, t, d, frame, { jitter: 0.01 });
  for (const s of [-1, 1]) g.box(x + s * (w / 2 + 0.045), y - 0.02, fz, t, h + 0.02, d, frame, { jitter: 0.01 });
  glassPane(g, x, y + 0.02, z + 0.012 * face, w, h - 0.05, face);
  const cc = curtain || CURTAINS[Math.abs(Math.round(x * 7 + z * 3)) % CURTAINS.length];
  for (const s of [-1, 1]) g.box(x + s * (w / 2 - w * 0.13), y + 0.02, z + 0.03 * face, w * 0.22, h - 0.06, 0.025, cc, { e: EMIT.SOFT, jitter: 0.04, bevel: 0 });
  g.box(x - 0.02, y, z + 0.06 * face, 0.05, h - 0.02, 0.04, frame, { jitter: 0, bevel: 0 });
  g.box(x, y + h / 2 - 0.03, z + 0.06 * face, w, 0.05, 0.04, frame, { jitter: 0, bevel: 0 });
  g.box(x, y - 0.14, z + 0.1 * face, w + 0.26, 0.08, 0.2, frame, { jitter: 0 });
  snowCap(g, x, y - 0.06, z + 0.12 * face, w + 0.3, 0.24, 0.07);
}

export function cottage(L, p) {
  const g = L.main, w = p.w, d = p.d, H = p.wallH, R = p.roofH;
  const wall = p.old ? C.woodDark : p.color || C.red;
  const roof = p.old ? '#4b4f5e' : p.shop ? '#2e7d6b' : C.roofs[(p.v || 0) % C.roofs.length];
  g.box(0, -0.6, 0, w + 0.35, 0.95, d + 0.35, C.stone, { top: C.snowShade });
  if (p.old) {
    for (let y = 0.35; y < H; y += 0.36) g.box(0, y, 0, w + ((y * 7) % 0.2), 0.34, d + 0.05, (y * 10) % 2 > 1 ? C.woodDark : '#6b4a33', { jitter: 0.06 });
  } else {
    // a walk-in cottage (Holly Cottage, the toy shop) has hollow walls, a doorway and a furnished room
    if (OPEN[p.open]) hollowShell(L, p, wall, [
      { side: 'front', x: -w * 0.3, y: 1.25, w: 0.9, h: 0.93 }, { side: 'front', x: w * 0.3, y: 1.25, w: 0.9, h: 0.93 },
      { side: 'left', y: 1.25, w: 0.9, h: 0.93 }, { side: 'right', y: 1.25, w: 0.9, h: 0.93 }, { side: 'back', x: 0, y: 1.25, w: 0.9, h: 0.93 },
    ]);
    else g.box(0, 0.35, 0, w, H - 0.35, d, wall, { jitter: 0.03 });
    // timber trim and corner posts
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.box(sx * (w / 2 - 0.06), 0.35, sz * (d / 2 - 0.06), 0.18, H - 0.35, 0.18, C.white, { jitter: 0 });
    // the trim band round the top of the walls (four bars for a walk-in house, so nothing hangs under its ceiling)
    if (OPEN[p.open]) { for (const s of [-1, 1]) { g.box(0, H - 0.18, s * (d / 2 - 0.02), w + 0.06, 0.18, 0.1, C.white, { jitter: 0 }); g.box(s * (w / 2 - 0.02), H - 0.18, 0, 0.1, 0.18, d + 0.06, C.white, { jitter: 0 }); } }
    else g.box(0, H - 0.18, 0, w + 0.06, 0.18, d + 0.06, C.white, { jitter: 0 });
  }
  // door
  const fz = d / 2;
  if (OPEN[p.open]) {
    // an open doorway: a white frame round it, the door standing open inside, the wreath over the top, a step
    const S = OPEN[p.open], dw = S.door, dh = S.doorH, F = S.floor;
    for (const s of [-1, 1]) g.box(s * (dw / 2 + 0.07), F, fz, 0.14, dh + 0.07, 0.12, C.white, { jitter: 0 });
    g.box(0, F + dh, fz, dw + 0.28, 0.14, 0.12, C.white, { jitter: 0 });
    openDoor(L, p, C.door);
    g.pushT(0, F + dh + 0.42, fz + 0.055, 0, Math.PI / 2); g.torus(0, 0, 0, 0.22, 0.075, 14, 6, C.pine); g.pop();
    g.sphere(0, F + dh + 0.22, fz + 0.13, 0.07, C.red, { detail: 0 });
    g.box(0, 0, fz + 0.25, dw + 0.5, F * 0.5, 0.5, C.stone, { top: '#c9c3b8', jitter: 0.04 });
    furnish(L, p);
  } else {
    g.box(0, 0.35, fz, 1.25, 2.25, 0.12, C.white, { jitter: 0 });
    g.box(0, 0.35, fz + 0.05, 1.05, 2.1, 0.1, p.old ? '#3d2a1c' : C.door);
    g.sphere(0.33, 1.35, fz + 0.14, 0.06, C.gold, { detail: 0 });
    if (!p.old) {
      // wreath with bow
      g.pushT(0, 2.0, fz + 0.14, 0, Math.PI / 2); g.torus(0, 0, 0, 0.26, 0.09, 10, 5, C.pine); g.pop();
      g.sphere(0, 1.75, fz + 0.2, 0.08, C.red, { detail: 0 });
      for (let i = 0; i < 6; i++) bulb(g, Math.cos(i) * 0.26, 2.0 + Math.sin(i) * 0.26, fz + 0.25, 0.04);
    }
  }
  // windows front + sides + back
  const wy = 1.25;
  if (p.old) { g.box(-w * 0.3, wy, fz + 0.03, 0.9, 0.9, 0.08, '#2a2a33'); for (const k of [-0.2, 0.15]) g.pushT(-w * 0.3, wy + 0.45 + k, fz + 0.1, 0, 0, k * 1.5).box(0, 0, 0, 1.1, 0.14, 0.06, C.plank).pop(); }
  else { window_(g, -w * 0.3, wy, fz); window_(g, w * 0.3, wy, fz); }
  for (const side of [-1, 1]) {
    g.pushT(side * w / 2, 0, 0, side * Math.PI / 2);
    if (!p.old) window_(g, 0, wy, 0.0);
    g.pop();
  }
  g.pushT(0, 0, -d / 2, Math.PI); if (!p.old) window_(g, 0, wy, 0); g.pop();
  // roof (coloured) + snow layer + overhang drips
  g.roof(0, H, 0, w + 0.6, d + 0.9, R, roof, { side: p.old ? C.woodDark : wall });
  g.roof(0, H + 0.16, 0, w + 0.42, d + 1.06, R + 0.1, C.snow, { side: C.snowShade });
  for (const s of [-1, 1]) pole(g, -w / 2 - 0.2, H + 0.13, s * (d / 2 + 0.48), w / 2 + 0.2, H + 0.13, s * (d / 2 + 0.48), 0.11, 0.11, 9, C.snow, { jitter: 0.01 });
  icicles(g, -w / 2, w / 2, H + 0.02, fz + 0.48, p.v || 0);
  icicles(g, -w / 2, w / 2, H + 0.02, -fz - 0.48, (p.v || 0) + 3);
  // chimney
  const cx = w * 0.22, cz = -d * 0.18;
  g.box(cx, H + R * 0.3, cz, 0.7, R * 0.85 + 0.4, 0.7, p.old ? C.stone : C.brick);
  snowCap(g, cx, H + R * 1.15 + 0.4, cz, 0.85, 0.85, 0.16);
  // lights along front eave
  if (p.lit) lightsAlong(g, -w / 2 - 0.2, H + 0.05, fz + 0.5, w / 2 + 0.2, H + 0.05, fz + 0.5, 0.42, 0.12);
  if (p.shop) {
    // striped awning + sign
    for (let i = 0; i < 8; i++) g.pushT(-w * 0.42 + i * (w * 0.84 / 7), 2.75, fz + 0.45, 0, 0.42).box(0, 0, 0, w * 0.84 / 7 + 0.02, 0.06, 1.05, i % 2 ? C.white : C.red, { jitter: 0, bevel: 0 }).pop();
    for (const s of [-1, 1]) { pole(g, s * w * 0.45, 2.3, fz, s * w * 0.45, 2.58, fz + 0.88, 0.035, 0.035, 6, C.iron); pole(g, s * w * 0.45, 2.96, fz, s * w * 0.45, 2.58, fz + 0.88, 0.035, 0.035, 6, C.iron); } pole(g, -w * 0.47, 2.59, fz + 0.88, w * 0.47, 2.59, fz + 0.88, 0.03, 0.03, 6, C.iron);
    for (const s of [-1, 1]) g.box(s * 1.2, H + 0.02, fz + 0.5, 0.12, 0.95, 0.16, C.woodDark, { jitter: 0 }); // (on two posts at the eave)
    g.box(0, H + 0.2, fz + 0.62, 3.2, 0.9, 0.16, C.gold);
    g.box(0, H + 0.28, fz + 0.72, 2.9, 0.7, 0.06, C.red, { e: EMIT.WINDOW });
  }
  // snow drifts along walls
  g.sphere(-w / 2 - 0.1, 0.05, d * 0.2, 0.7, C.snow, { detail: 0, sy: 0.35, jitter: 0.02 });
  g.sphere(w / 2 + 0.1, 0.05, -d * 0.25, 0.8, C.snow, { detail: 0, sy: 0.32, jitter: 0.02 });
}

export function gingerHouse(L, p) {
  const g = L.main, w = p.w, d = p.d, H = p.wallH, R = p.roofH;
  g.box(0, -0.5, 0, w + 0.3, 0.8, d + 0.3, C.gingerDark, { top: C.snowShade });
  g.box(0, 0.3, 0, w, H - 0.3, d, C.gingerbread, { jitter: 0.05 });
  // icing trims
  for (const y of [0.3, H - 0.1]) g.box(0, y, 0, w + 0.08, 0.12, d + 0.08, C.icing, { jitter: 0 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.cyl(sx * w / 2, 0.3, sz * d / 2, 0.14, 0.14, H - 0.3, 6, C.red, { jitter: 0 });
  const fz = d / 2;
  g.box(0, 0.3, fz, 1.1, 1.9, 0.12, C.icing); g.box(0, 0.3, fz + 0.05, 0.9, 1.75, 0.1, '#5a2e14');
  for (const sx of [-0.3, 0.3]) { g.box(sx * w, 1.15, fz, 0.85, 0.85, 0.12, C.icing); glassPane(g, sx * w, 1.2, fz + 0.065, 0.65, 0.65, 1, '#ffc27a', '#b0602e'); }
  g.roof(0, H, 0, w + 0.6, d + 0.9, R, '#7a3b1e', { side: C.gingerbread });
  g.roof(0, H + 0.14, 0, w + 0.5, d + 1.0, R + 0.08, C.icing, { side: C.snowShade });
  // icing drips + gumdrops on the ridge
  for (let x = -w / 2; x <= w / 2; x += 0.42) for (const s of [-1, 1]) g.cyl(x, H - 0.15, s * (d / 2 + 0.48), 0.07, 0.02, 0.25, 4, C.icing);
  for (let x = -w / 2 + 0.3; x <= w / 2 - 0.2; x += 0.6) g.sphere(x, H + R + 0.28, 0, 0.16, C.gumdrops[Math.abs(Math.round(x * 3)) % 5], { detail: 0, sy: 0.8 });
  for (let x = -w / 2 + 0.3; x <= w / 2; x += 0.7) g.cyl(x, 0.28, fz + 0.1, 0.1, 0.12, 0.09, 8, C.gumdrops[Math.abs(Math.round(x * 5)) % 5], { e: EMIT.TWINKLE });
  if (p.lit) lightsAlong(g, -w / 2, H + 0.02, fz + 0.48, w / 2, H + 0.02, fz + 0.48, 0.45, 0.1);
}

export function workshop(L, p) {
  const g = L.main, w = p.w, d = p.d, H = p.wallH, R = p.roofH;
  g.box(0, -0.5, 0, w + 0.4, 0.9, d + 0.4, C.stone, { top: C.snowShade });
  // a big gold star on the roof ridge, lit up at night: find Santa's from anywhere
  g.cyl(0, H + R - 0.2, 0, 0.1, 0.14, 1.3, 6, C.woodDark);
  g.pushT(0, H + R + 2.0, 0, 0, Math.PI / 2); goldStar(g, 1.25, 0.3, '#ffcf3f', EMIT.WINDOW); g.pop();
  const open = OPEN[p.open];
  if (open) hollowShell(L, p, p.color, [
    ...[-7, -4.3, 4.3, 7].map((x) => ({ side: 'front', x, y: 1.6, w: 1.3, h: 1.9 })), ...[-6, -2, 2, 6].map((x) => ({ side: 'front', x, y: 4.45, w: 0.95, h: 0.9 })),
  ]);
  else g.box(0, 0.4, 0, w, H - 0.4, d, p.color);
  for (let x = -w / 2; x <= w / 2 + 0.01; x += w / 6) if (!open || Math.abs(x) > open.door / 2 + 0.3) g.box(x, 0.4, d / 2 - 0.08, 0.35, H - 0.4, 0.3, C.white, { jitter: 0 });
  // big doors: closed, or (walk-in) both leaves swung wide open into the yard under a lit frame
  if (open) {
    for (const s of [-1, 1]) {
      g.box(s * 2.1, 0.4, d / 2 + 1.05, 0.14, 3.85, 2.05, C.woodDark);
      for (const zz of [0.45, 1.65]) g.box(s * 2.1, 0.45, d / 2 + zz, 0.18, 3.75, 0.08, C.gold, { jitter: 0, bevel: 0 });
      g.box(s * (open.door / 2 + 0.09), 0.4, d / 2, 0.18, open.doorH + 0.1, 0.2, C.gold, { jitter: 0 });
    }
    g.box(0, 0.4 + open.doorH, d / 2, open.door + 0.36, 0.2, 0.22, C.gold, { jitter: 0 });
    lightsAlong(g, -open.door / 2 - 0.1, 0.5 + open.doorH + 0.2, d / 2 + 0.14, open.door / 2 + 0.1, 0.5 + open.doorH + 0.2, d / 2 + 0.14, 0.3, 0.08);
    g.box(0, 0, d / 2 + 0.25, open.door + 0.5, open.floor * 0.5, 0.5, C.stone, { top: '#c9c3b8', jitter: 0.04 });
    furnish(L, p);
  } else {
    g.box(0, 0.4, d / 2 + 0.05, 4.2, 3.8, 0.15, C.woodDark);
    g.box(0, 0.4, d / 2 + 0.12, 0.08, 3.8, 0.1, C.gold, { jitter: 0 });
    g.cyl(0, 4.2, d / 2 + 0.08, 2.1, 2.1, 0.12, 12, C.woodDark, { a0: 0 });
  }
  for (const x of [-7, -4.3, 4.3, 7]) { g.box(x, 1.5, d / 2, 1.6, 2.2, 0.12, C.white); glassPane(g, x, 1.6, d / 2 + 0.065, 1.3, 1.9, 1, '#ffe2a6', '#c98a44'); }
  for (const x of [-6, -2, 2, 6]) { g.box(x, 4.4, d / 2, 1.2, 1.1, 0.12, C.white); glassPane(g, x, 4.45, d / 2 + 0.065, 0.95, 0.9, 1, '#ffe2a6', '#c98a44'); }
  g.roof(0, H, 0, w + 0.8, d + 1.2, R, '#2c5d48');
  g.roof(0, H + 0.2, 0, w + 0.6, d + 1.4, R + 0.12, C.snow, { side: C.snowShade });
  // sign + clock
  for (const x of [-2.9, 0, 2.9]) { g.box(x, H - 0.05, d / 2 + 0.6, 0.18, 1.9, 0.18, C.woodDark, { jitter: 0 }); pole(g, x, H + 1.6, d / 2 + 0.6, x, H + 1.1, d / 2 - 1.0, 0.05, 0.05, 6, C.iron, { jitter: 0 }); } // (posts and stays)
  g.box(0, H + 0.6, d / 2 + 0.75, 7, 1.3, 0.2, C.gold);
  g.box(0, H + 0.7, d / 2 + 0.87, 6.6, 1.1, 0.06, C.redDark, { e: EMIT.WINDOW });
  // the clock, in a little gabled house of its own standing out of the roof
  { const cz = d * 0.33, cy = H + R - 0.5; g.box(0, H + R * 0.4, cz / 2, 2.5, cy + 1.05 - H - R * 0.4, cz, p.color, { jitter: 0.02 });
    g.pushT(0, cy + 1.02, cz / 2 + 0.05, Math.PI / 2); g.roof(0, 0, 0, cz + 0.4, 2.9, 0.8, '#2c5d48', { side: p.color }); g.roof(0, 0.12, 0, cz + 0.55, 3.0, 0.88, C.snow, { side: C.snowShade }); g.pop();
    g.pushT(0, cy, cz - 0.02, 0, Math.PI / 2); g.cyl(0, 0, 0, 1.02, 1.02, 0.12, 24, C.gold, { jitter: 0 }); g.cyl(0, 0.02, 0, 0.9, 0.9, 0.13, 24, C.white, { e: EMIT.WINDOW }); g.pop();
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; g.box(Math.sin(a) * 0.76, cy + Math.cos(a) * 0.76 - 0.05, cz + 0.125, i % 3 ? 0.05 : 0.09, i % 3 ? 0.05 : 0.1, 0.03, C.redDark, { jitter: 0, bevel: 0 }); }
    for (const [a, l, r] of [[-1.05, 0.45, 0.045], [1.05, 0.66, 0.03]]) pole(g, 0, cy, cz + 0.14, Math.sin(a) * l, cy + Math.cos(a) * l, cz + 0.14, r, r * 0.6, 5, C.woodDark, { jitter: 0, bevel: 0 }); g.sphere(0, cy, cz + 0.15, 0.07, C.gold, { detail: 0 }); }
  for (const cx of [-w * 0.3, w * 0.3]) { g.cyl(cx, H + R * 0.4, -d * 0.2, 0.45, 0.45, R * 0.9 + 1.2, 8, C.brick); snowCap(g, cx, H + R * 1.3 + 1.2, -d * 0.2, 1.1, 1.1, 0.2); }
  lightsAlong(g, -w / 2 - 0.3, H + 0.05, d / 2 + 0.6, w / 2 + 0.3, H + 0.05, d / 2 + 0.6, 0.5, 0.14);
  icicles(g, -w / 2, w / 2, H + 0.02, d / 2 + 0.58, 9);
}

// ---------- nature ----------
// One rounded, drooping branch tier (lathe) with a snow cap on top.
export function pineTier(g, y, r, h, col, snow, seg = 9, a0 = 0) {
  if (GQ.bevel || GQ.far) return branchTier(g, y, r, h, col, snow, seg, a0);
  g.pushT(0, y, 0, a0);
  g.lathe(0, 0, 0, [[r, 0.0], [r * 0.82, h * 0.25], [r * 0.4, h * 0.68], [0, h]], seg, col, { jitter: 0.06 });
  g.lathe(0, 0, 0, [[0, 0.15], [r, 0.0]], seg, col, { jitter: 0.04 });
  if (snow) g.lathe(0, 0, 0, [[r * 0.705, h * 0.36], [r * 0.4, h * 0.72 + 0.06], [0, h + 0.05]], seg, snow, { jitter: 0.02 });
  g.pop();
}
// The soft world's branch tier: a full, rounded skirt whose rim is a ring of drooping branch tips (lobes), with
// snow resting on the upper half (in the vertex colours, so it costs no extra triangles) and a darker underside.
// About the same triangle count as the old tier; the props' normal smoothing makes it read as one soft shape.
// tierShape() is the same shape as numbers, so decorations (the Great Tree's lights, ornaments, snow) can sit
// exactly on the branches instead of floating beside them.
export function tierShape(y, r, h, seg, a0) {
  const lobes = Math.max(5, Math.round(seg * 0.75)), n = lobes * 2;
  const rim = (k) => { k = ((k % n) + n) % n; const tip = k % 2 === 0, a = a0 + (k / n) * TAU, rr = r * (tip ? 1.06 : 0.8); return [Math.cos(a) * rr, y + (tip ? -h * 0.1 : h * 0.04), Math.sin(a) * rr]; };
  const sho = (k) => { k = ((k % n) + n) % n; const a = a0 + ((k + 0.5) / n) * TAU, rr = r * 0.5; return [Math.cos(a) * rr, y + h * 0.5, Math.sin(a) * rr]; };
  const lerp = (A, B, u) => [A[0] + (B[0] - A[0]) * u, A[1] + (B[1] - A[1]) * u, A[2] + (B[2] - A[2]) * u];
  // a point on the upper surface at angle a: f = 0 on the rim, 1 at the shoulder ring, 2 at the very top
  const at = (a, f) => {
    let q = ((a - a0) / TAU) * n; q = ((q % n) + n) % n;
    const k0 = Math.floor(q), R = lerp(rim(k0), rim(k0 + 1), q - k0);
    let qs = q - 0.5; qs = ((qs % n) + n) % n;
    const s0 = Math.floor(qs), S = lerp(sho(s0), sho(s0 + 1), qs - s0);
    return f <= 1 ? lerp(R, S, f) : lerp(S, [0, y + h, 0], f - 1);
  };
  return { lobes, n, rim, sho, at, tipAngle: (j) => a0 + ((2 * j) / n) * TAU, valleyAngle: (j) => a0 + ((2 * j + 1) / n) * TAU };
}
function branchTier(g, y, r, h, col, snow, seg, a0) {
  const { n, rim, sho } = tierShape(y, r, h, seg, a0);
  const green = hexToRgb(col), dark = [green[0] * 0.62, green[1] * 0.62, green[2] * 0.66], lite = [green[0] * 1.1, green[1] * 1.1, green[2] * 1.06];
  const white = hexToRgb(C.snow), shade = hexToRgb(C.snowShade);
  const tip = [0, y + h, 0], under = (k) => { const a = a0 + (k / n) * TAU; return [Math.cos(a) * r * 0.07, y + h * 0.2, Math.sin(a) * r * 0.07]; }; // (right in against the trunk: no gap to see up through)
  const mix = (a, bb, t) => [a[0] + (bb[0] - a[0]) * t, a[1] + (bb[1] - a[1]) * t, a[2] + (bb[2] - a[2]) * t];
  // wind every triangle to face away from a point inside the tier (up and out for the top, down for the underside)
  const T = (A, B, Cc, ca, cb, cc, inY) => {
    const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = Cc[0] - A[0], vy = Cc[1] - A[1], vz = Cc[2] - A[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const mx = (A[0] + B[0] + Cc[0]) / 3, my = (A[1] + B[1] + Cc[1]) / 3 - inY, mz = (A[2] + B[2] + Cc[2]) / 3;
    if (nx * mx + ny * my + nz * mz < 0) g.tri3(A, Cc, B, ca, cc, cb); else g.tri3(A, B, Cc, ca, cb, cc);
  };
  const inTop = y + h * 0.2, inUnder = y + h * 0.4;
  // from further off: the same ring of branch tips (so the same outline), straight up to the top and in to the trunk
  if (GQ.far) {
    const low = [0, y + h * 0.2, 0], top = snow ? white : lite;
    for (let k = 0; k < n; k++) {
      const k1 = (k + 1) % n, a = k % 2 ? green : lite, b = k % 2 ? lite : green, A = snow ? mix(a, white, 0.3) : a, B = snow ? mix(b, white, 0.3) : b;
      T(rim(k), tip, rim(k1), A, top, B, inTop); T(rim(k), rim(k1), low, mix(a, dark, 0.6), mix(b, dark, 0.6), dark, inUnder);
    }
    return;
  }
  for (let k = 0; k < n; k++) {
    const k1 = (k + 1) % n, isTip = k % 2 === 0;
    // the rim up to the shoulder: green, lighter at the tips; a snowy tier has snow sitting on the shoulder
    const cRim = isTip ? lite : green, cRim1 = (k1 % 2 === 0) ? lite : green;
    const cSho = snow ? mix(green, white, 0.75) : mix(green, lite, 0.5);
    T(rim(k), sho(k), rim(k1), cRim, cSho, cRim1, inTop);
    // shoulder to the top: snow cap (snowy tiers) or green
    const cTop = snow ? white : lite;
    T(sho(k), tip, sho(k1), snow ? mix(cSho, shade, 0.5) : cSho, cTop, snow ? white : cSho, inTop);
    // the shoulder ring between neighbouring lobes
    T(rim(k1), sho(k), sho(k1), cRim1, cSho, cSho, inTop);
    // underside: from the rim in towards the trunk, darker
    T(rim(k), rim(k1), under(k1), mix(cRim, dark, 0.5), mix(cRim1, dark, 0.5), dark, inUnder);
    T(rim(k), under(k1), under(k), mix(cRim, dark, 0.5), dark, dark, inUnder);
  }
}
export function pine(L, p) {
  const g = L.main, s = p.s || 1, v = p.v || 0;
  g.cyl(0, 0, 0, 0.16 * s, 0.26 * s, 1.4 * s, 7, C.bark);
  const greens = [C.pine, C.pineLight, C.pineTeal];
  const tiers = v === 1 ? [[0.9, 1.9, 1.7], [2.0, 1.55, 1.55], [3.0, 1.2, 1.4], [3.9, 0.85, 1.2], [4.7, 0.5, 1.0]]
    : v === 2 ? [[0.9, 1.35, 1.9], [2.2, 1.1, 1.75], [3.4, 0.85, 1.6], [4.5, 0.6, 1.4], [5.5, 0.35, 1.2]]
      : [[1.0, 1.85, 2.0], [2.35, 1.5, 1.8], [3.6, 1.12, 1.6], [4.7, 0.76, 1.4], [5.7, 0.42, 1.2]];
  tiers.forEach(([y, r, h], i) => pineTier(g, y * s, r * s, h * s, greens[(i + v) % 3], i === tiers.length - 1 || i % 2 === 0 ? C.snow : null, 7, i * 0.7 + (p.rot || 0)));
}

export function rock(L, p) {
  const s = p.s || 1, v = p.v || 0, sx = [1.2, 0.9, 1.4][v], sy = [0.8, 1.1, 0.6][v], sz = [1.0, 1.2, 0.8][v], k = (p.x * 7.3 + p.z * 3.1) % 50;
  boulder(L.main, 0, 0.2 * s, 0, s * sx, s * sy, s * sz, k);
  if (s > 1.1 && GQ.bevel) boulder(L.main, s * sx * 0.75, 0.05 * s, s * 0.45, s * 0.45, s * 0.4, s * 0.4, k + 5); // (a smaller one leaning on it)
}

// Plowed snowbank: a long, soft, slightly lumpy mound (along paths).
// ---- snow piles: height maps that start at zero on their rim, so they sink into the snowfield instead of sitting
// on it like eggs. WorldView then drapes them onto the terrain (DRAPE), so on a slope every edge still meets the
// ground. hf(x, z) is the height above the ground in local metres (0 or less outside the pile).
const hash2 = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
function vnoise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi, u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash2(xi, zi), b = hash2(xi + 1, zi), c = hash2(xi, zi + 1), d = hash2(xi + 1, zi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function mound(g, hw, hd, hf, o = {}) {
  const cell = o.cell || 0.3, nx = Math.max(2, Math.ceil((hw * 2) / cell)), nz = Math.max(2, Math.ceil((hd * 2) / cell));
  const snow = hexToRgb(o.col || C.snow), shade = hexToRgb(C.snowShade), warm = hexToRgb(C.snowWarm);
  const H = [], P = [], Cc = [];
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const x = -hw + (i / nx) * hw * 2, z = -hd + (j / nz) * hd * 2, h = hf(x, z);
    H.push(h);
    // the rim sinks a little below the ground so the pile melts into the snowfield
    P.push([x, Math.max(-0.05, h > 0.001 ? h : -0.05), z]);
    // lower slopes a touch bluer (they catch less light), crests a touch warmer
    const k = Math.min(1, Math.max(0, h / (o.hMax || 1)));
    Cc.push(k < 0.35 ? [snow[0] + (shade[0] - snow[0]) * (0.35 - k) * 0.5, snow[1] + (shade[1] - snow[1]) * (0.35 - k) * 0.5, snow[2] + (shade[2] - snow[2]) * (0.35 - k) * 0.5]
      : [snow[0] + (warm[0] - snow[0]) * (k - 0.35) * 0.35, snow[1] + (warm[1] - snow[1]) * (k - 0.35) * 0.35, snow[2] + (warm[2] - snow[2]) * (k - 0.35) * 0.35]);
  }
  const id = (i, j) => j * (nx + 1) + i;
  const T = (a, b, c) => {
    const A = P[a], B = P[b], Cv = P[c], ny = (B[2] - A[2]) * (Cv[0] - A[0]) - (B[0] - A[0]) * (Cv[2] - A[2]);
    if (ny >= 0) g.tri3(A, B, Cv, Cc[a], Cc[b], Cc[c]); else g.tri3(A, Cv, B, Cc[a], Cc[c], Cc[b]);
  };
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const a = id(i, j), b = id(i + 1, j), c = id(i + 1, j + 1), d = id(i, j + 1);
    if (Math.max(H[a], H[b], H[c], H[d]) <= 0.001) continue; // bare ground: leave it to the terrain
    T(a, b, c); T(a, c, d);
  }
}
const smooth01 = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };

// Plowed snowbank along a path: a long ridge of chunky, shovelled clumps.
export function bank(L, p) {
  const s = p.s || 1, v = p.v || 0, len = 2.3 * s, wid = 1.0 * s, H = 0.72 * s, seed = v * 7.3 + (p.x || 0) * 0.13;
  mound(L.main, len + 0.2, wid + 0.25, (x, z) => {
    const along = smooth01((len - Math.abs(x)) / (0.9 * s)), across = Math.max(0, 1 - (z / wid) ** 2);
    if (along <= 0 || across <= 0) return 0;
    const clumps = 0.72 + 0.4 * vnoise(x * 1.4 + seed, z * 1.4) + 0.14 * vnoise(x * 4 + seed, z * 4);
    return H * along * across ** 0.8 * clumps;
  }, { hMax: H, cell: 0.36 });
}
// Wind drift banked against a wall (local +z is the wall): steep and tall where it meets the wall, a long gentle
// tail away from it, tapering at the ends, with faint wind ripples.
export function drift(L, p) {
  const s = p.s || 1, len = 3.1 * s, H = 1.05, seed = (p.x || 0) * 0.21 + (p.z || 0) * 0.17, wall = p.wall ?? 0.9;
  mound(L.main, len + 0.3, 2.0, (x, z) => {
    if (z > wall - 0.05) return 0; // cut off at the wall (it would poke into a room you can walk into)
    const along = smooth01((len - Math.abs(x) + vnoise(x * 0.6 + seed, 3) * 0.8) / 1.6);
    const t = (z + 1.9) / 2.6; // 0 at the far edge of the tail, 1 against the wall
    if (along <= 0 || t <= 0) return 0;
    const prof = t >= 1 ? 1 : Math.pow(smooth01(t), 1.6);
    const ripples = 1 + 0.06 * Math.sin(x * 2.6 + z * 0.8 + seed) * (1 - prof);
    return H * along * prof * ripples * (0.85 + 0.25 * vnoise(x * 0.9 + seed, z * 0.9));
  }, { hMax: H, cell: 0.32 });
}
// A soft mound of snow out in the open, blown into a gentle tail on its downwind side.
export function lump(L, p) {
  const s = p.s || 1, v = p.v || 0, a = 1.5 * s, b = 1.2 * s, H = (0.36 + v * 0.06) * s, seed = (p.x || 0) * 0.3;
  mound(L.main, a * 1.25, b * 2.1, (x, z) => {
    const bz = z < 0 ? b * 1.9 : b; // the tail
    let h = H * Math.exp(-((x / a) ** 2 + (z / bz) ** 2) * 2.2) * (0.88 + 0.24 * vnoise(x * 1.2 + seed, z * 1.2));
    if (v === 2) h += H * 0.6 * Math.exp(-(((x - 0.7 * s) / (0.6 * s)) ** 2 + ((z - 0.3 * s) / (0.5 * s)) ** 2) * 2.2);
    return h - 0.015;
  }, { hMax: H, cell: 0.3 });
}
// An old Snow Mole burrow (v0.29): a ring of dug-out snow round a dark hole, clods about it, and on some of them a
// little twig signpost or a lost sock. Only the plain heaps move; these are just where the moles have been.
export function burrow(L, p) {
  const g = L.main, s = p.s || 1, v = p.v || 0, R0 = 0.62 * s, H = 0.34 * s;
  mound(g, 1.35 * s, 1.35 * s, (x, z) => { const r = Math.hypot(x, z), n = 0.8 + 0.4 * vnoise(x * 2.2 + v, z * 2.2); return H * Math.exp(-(((r - R0) / (0.36 * s)) ** 2)) * n - 0.012; }, { hMax: H, cell: 0.17 });
  g.cyl(0, -0.02, 0, 0.36 * s, 0.4 * s, 0.05, 14, '#3c4a6e', { jitter: 0, bevel: 0 });
  g.cyl(0, 0.032, 0, 0.24 * s, 0.24 * s, 0.006, 12, '#1d2542', { jitter: 0, bevel: 0 });
  for (let i = 0; i < 6; i++) { const a = i * 2.4 + v, r = (0.95 + (i % 3) * 0.14) * s; g.sphere(Math.sin(a) * r, 0.02, Math.cos(a) * r, (0.07 + (i % 2) * 0.03) * s, i % 2 ? C.snow : C.snowShade, { detail: 1, noise: 0.18, jitter: 0.02 }); }
  if (v % 3 === 0) { // "HOME"
    g.pushT(0.86 * s, 0, 0.2 * s, 0.5, 0, 0.1); g.cyl(0, 0, 0, 0.022, 0.026, 0.62, 6, '#7a5236'); g.box(0, 0.42, 0.03, 0.34, 0.17, 0.035, '#c98f58', { jitter: 0.05 });
    g.sphere(0, 0.505, 0.052, 0.034, '#ff9db5', { detail: 1, jitter: 0 }); for (const q of [-1, 1]) g.sphere(q * 0.045, 0.545, 0.052, 0.013, '#3a2a22', { detail: 0, jitter: 0 });
    g.pop();
  } else if (v % 3 === 1) { g.pushT(-0.5 * s, 0.24 * s, 0.42 * s, 0.7, 0.5, 0.3); g.cyl(0, 0, 0, 0.05, 0.055, 0.2, 8, '#e8364f', { jitter: 0 }); g.cyl(0, 0.16, 0, 0.056, 0.056, 0.05, 8, '#ffffff', { jitter: 0 }); g.sphere(0, 0.0, 0.05, 0.06, '#e8364f', { detail: 1, sz: 1.5, jitter: 0 }); g.pop(); }
}
// Dry winter grass poking through the snow, with a little snow collar.
export function tuft(L, p) {
  const g = L.main, s = p.s || 1, v = p.v || 0;
  const cols = ['#b9a37a', '#a48f66', '#c8b48a'];
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4 + v, r = 0.06 + (i % 3) * 0.05;
    g.pushT(Math.cos(a) * r * s, 0, Math.sin(a) * r * s, 0, (Math.cos(a) * 0.35), (Math.sin(a) * 0.35));
    g.cone(0, 0, 0, 0.025 * s, (0.35 + (i % 3) * 0.12) * s, 3, cols[i % 3], { jitter: 0.06 });
    g.pop();
  }
  g.sphere(0, -0.02, 0, 1, C.snow, { detail: 1, sx: 0.34 * s, sy: 0.1 * s, sz: 0.34 * s, cut: 0, jitter: 0.01 });
}
// A few pebbles half buried.
export function pebbles(L, p) {
  const g = L.main, s = p.s || 1, v = p.v || 0;
  for (let i = 0; i < 4 + v; i++) {
    const a = i * 1.9 + v, r = 0.15 + (i % 3) * 0.12;
    g.sphere(Math.cos(a) * r * s, 0.0, Math.sin(a) * r * s, (0.07 + (i % 2) * 0.05) * s, i % 2 ? C.rock : '#8a93a8', { detail: 0, sy: 0.6, noise: 0.15, jitter: 0.08 });
  }
}

export function crystal(L, p) {
  const g = L.main, s = p.s || 1; // (not the packed-ice layer: that one draws block joints)
  const parts = [[0, 0, 0, 2.4, 0.42, 0], [0.45, 0, 0.2, 1.6, 0.3, 0.35], [-0.4, 0, -0.1, 1.8, 0.3, -0.3], [0.1, 0, -0.45, 1.3, 0.25, 0.2]];
  for (const [x, y, z, h, r, tilt] of parts) {
    g.pushT(x * s, y, z * s, tilt * 2, tilt, -tilt);
    g.cyl(0, 0, 0, r * s, r * s * 0.8, h * s * 0.75, 6, C.iceDeep, { e: EMIT.SOFT, jitter: 0.08 });
    g.cone(0, h * s * 0.75, 0, r * s, h * s * 0.3, 6, C.iceLight, { e: EMIT.SOFT });
    g.pop();
  }
}

// ---------- village furniture ----------
export function lamp(L, p) {
  const g = L.main;
  if (p.v === 'cane') {
    g.cyl(0, 0, 0, 0.22, 0.26, 0.25, 8, C.iron);
    stripedPole(g, 0, 0.25, 0, 0.1, 3.05);
    g.pushT(0.3, 3.3, 0, 0, Math.PI / 2); g.torus(0, 0, 0, 0.3, 0.1, 8, 6, C.red, { arc: Math.PI, stripe: C.white, a0: Math.PI }); g.pop();
    g.cyl(0.6, 2.99, 0, 0.09, 0.21, 0.32, 8, C.iron);
    g.sphere(0.6, 2.93, 0, 0.17, '#fff2c4', { detail: 1, e: EMIT.GLOW });
    g.box(0.15, 2.2, 0.0, 0.5, 0.05, 0.05, C.pine);
    bulb(g, 0.36, 2.2, 0.045, 0.05); bulb(g, -0.06, 2.2, 0.045, 0.05);
  } else {
    g.cyl(0, 0, 0, 0.2, 0.25, 0.3, 6, C.iron);
    g.cyl(0, 0.3, 0, 0.07, 0.09, 2.7, 6, C.iron);
    g.box(0, 3.0, 0, 0.42, 0.5, 0.42, C.iron);
    g.box(0, 3.05, 0, 0.32, 0.4, 0.32, '#ffe2a0', { e: EMIT.GLOW });
    g.cone(0, 3.5, 0, 0.36, 0.3, 4, C.iron, { a0: Math.PI / 4 });
    g.cone(0, 3.58, 0, 0.26, 0.22, 4, C.snow, { a0: Math.PI / 4 });
  }
}

export function fence(L, p) {
  const g = L.main, len = p.len;
  const n = Math.max(1, Math.round(len / 1.3));
  for (let i = 0; i <= n; i++) { const z = -len / 2 + (i / n) * len; g.box(0, 0, z, 0.16, 1.05, 0.16, C.wood); snowCap(g, 0, 1.05, z, 0.22, 0.22, 0.1); }
  for (const y of [0.4, 0.82]) g.box(0, y, 0, 0.08, 0.12, len, C.woodLight);
  snowCap(g, 0, 0.94, 0, 0.12, len, 0.06);
}

export function stand(L, p) {
  const g = L.main;
  g.box(0, 0, 0.2, 3.0, 1.1, 1.2, C.woodLight);
  for (let i = 0; i < 5; i++) g.box(-1.2 + i * 0.6, 0.06, 0.81, 0.05, 1.0, 0.04, C.woodDark, { jitter: 0, bevel: 0 });
  g.box(0, 1.08, 0.2, 3.2, 0.1, 1.4, C.woodDark, { top: C.snow });
  // four posts and two beams hold up the striped awning, which slopes down to the front with a scalloped edge
  for (const x of [-1.45, 1.45]) { g.box(x, 0, -0.6, 0.14, 2.75, 0.14, C.wood); g.box(x, 1.15, 0.8, 0.12, 1.24, 0.12, C.wood); }
  g.box(0, 2.66, -0.6, 3.1, 0.12, 0.12, C.wood, { jitter: 0.02 }); g.box(0, 2.31, 0.8, 3.1, 0.1, 0.1, C.wood, { jitter: 0.02 });
  for (let i = 0; i < 7; i++) {
    const col = i % 2 ? C.white : C.red, x = -1.5 + i * 0.5;
    g.pushT(x, 2.6, 0.16, 0, 0.24).box(0, -0.03, 0, 0.51, 0.06, 1.9, col, { jitter: 0, bevel: 0 }).pop();
    g.pushT(x, 2.4, 1.075, 0, Math.PI / 2).cyl(0, -0.02, 0, 0.25, 0.25, 0.045, 12, col, { jitter: 0, bevel: 0 }).pop();
  }
  for (let i = 0; i < 4; i++) { const x = -1 + i * 0.6; g.cyl(x, 1.17, 0.5, 0.11, 0.1, 0.22, 8, [C.red, C.white, C.green, C.gold][i]); g.cyl(x, 1.38, 0.5, 0.09, 0.09, 0.02, 8, '#6b3a1f'); }
  // giant mug sign, standing on the awning
  g.cyl(0, 2.52, 0.2, 0.42, 0.38, 0.8, 14, C.white, { e: EMIT.WINDOW }); g.cyl(0, 3.29, 0.2, 0.37, 0.37, 0.04, 14, '#7a4122', { bevel: 0 });
  g.pushT(0.4, 2.92, 0.2, 0, Math.PI / 2); g.torus(0, 0, 0, 0.2, 0.06, 10, 5, C.white, { arc: Math.PI, a0: -Math.PI / 2 }); g.pop();
  for (let i = 0; i < 3; i++) g.sphere(-0.15 + i * 0.15, 3.35, 0.2 + (i % 2) * 0.08, 0.1, C.snowWarm, { detail: 0 });
  lightsAlong(g, -1.5, 2.36, 0.87, 1.5, 2.36, 0.87, 0.35, 0.06);
}

export function board(L, p) {
  const g = L.main;
  for (const x of [-0.95, 0.95]) g.box(x, 0, 0, 0.14, 2.4, 0.14, C.wood);
  g.box(0, 0.9, 0, 2.0, 1.25, 0.12, C.woodLight);
  const notes = [[-0.55, 1.3, '#fff6d6'], [0.1, 1.4, '#ffe0e8'], [0.62, 1.2, '#e0f4ff'], [-0.3, 1.0, '#e8ffe0'], [0.45, 0.98, '#fff6d6']];
  for (const [x, y, c] of notes) g.box(x, y, 0.07, 0.42, 0.36, 0.03, c, { jitter: 0 });
  g.sphere(0.1, 1.62, 0.1, 0.05, C.red, { detail: 0 });
  g.roof(0, 2.25, 0, 2.5, 0.8, 0.4, C.woodDark); g.roof(0, 2.32, 0, 2.4, 0.9, 0.4, C.snow);
  g.box(0, 1.95, 0.1, 1.1, 0.22, 0.04, C.gold, { e: EMIT.WINDOW });
}

export function bench(L, p) {
  const g = L.main;
  for (const x of [-0.8, 0.8]) { g.box(x, 0, 0, 0.1, 0.45, 0.6, C.iron); g.box(x, 0.45, -0.25, 0.1, 0.55, 0.08, C.iron); }
  g.box(0, 0.42, 0, 1.9, 0.08, 0.6, C.woodLight, { top: C.snow });
  g.box(0, 0.7, -0.27, 1.9, 0.3, 0.06, C.woodLight);
  snowCap(g, 0, 1.0, -0.27, 1.9, 0.1, 0.06);
}

export function presentPile(L, p) {
  const g = L.main, v = p.v || 0;
  const items = [[0, 0, 0.9, '#e8364f', C.gold], [0.7, 0.1, 0.6, '#3d9bff', C.white], [-0.6, 0.3, 0.7, '#2fa45a', C.red], [0.08, 0.04, 0.55, '#b56bff', C.gold], [-0.2, -0.65, 0.5, C.gold, C.red]];
  items.forEach(([x, z, s, c, rib], i) => {
    const y = i === 3 ? 0.89 : 0; // (on top of the big one)
    g.pushT(x, y, z, (v + i) * 0.7);
    g.box(0, 0, 0, s, s, s, c);
    g.box(0, 0, 0, s + 0.02, s + 0.01, 0.12, rib, { jitter: 0 }); g.box(0, 0, 0, 0.12, s + 0.01, s + 0.02, rib, { jitter: 0 });
    g.sphere(-0.08, s + 0.06, 0, 0.1, rib, { detail: 0, sx: 1.4 }); g.sphere(0.08, s + 0.06, 0, 0.1, rib, { detail: 0, sx: 1.4 });
    g.pop();
  });
}

export function campfire(L, p) {
  const g = L.main;
  for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; g.sphere(Math.cos(a) * 0.85, 0.1, Math.sin(a) * 0.85, 0.24, i % 2 ? C.rock : C.rockDark, { detail: 0, sy: 0.7, jitter: 0.1 }); }
  for (let i = 0; i < 4; i++) g.pushT(0, 0.18, 0, (i / 4) * Math.PI, 0, 0.35).cyl(0, -0.55, 0, 0.09, 0.11, 1.1, 6, C.bark).pop();
  g.cyl(0, 0.02, 0, 0.5, 0.55, 0.08, 8, '#3a2a22');
  if (p.imp) g.cyl(0, 0.08, 0, 0.35, 0.4, 0.08, 8, '#7fd4ff', { e: EMIT.GLOW });
  // log seats
  if (!p.imp) for (const a of [0.6, 2.6, 4.4]) g.pushT(Math.cos(a) * 2.3, 0.17, Math.sin(a) * 2.3, -a, 0, Math.PI / 2).cyl(0, -0.7, 0, 0.22, 0.22, 1.4, 9, C.bark, { top: '#c8925f' }).pop();
}

export function snowmanDeco(L, p) {
  const g = L.main;
  g.sphere(0, 0.5, 0, 0.55, C.snow, { detail: 2, jitter: 0 }); g.sphere(0, 1.25, 0, 0.4, C.snow, { detail: 2, jitter: 0 }); g.sphere(0, 1.8, 0, 0.3, C.snow, { detail: 2, jitter: 0 });
  for (const x of [-0.1, 0.1]) g.sphere(x, 1.88, 0.26, 0.04, C.black, { detail: 0 });
  g.pushT(0, 1.8, 0.28, 0, Math.PI / 2).cone(0, 0, 0, 0.06, 0.32, 6, C.orange).pop();
  for (let i = 0; i < 3; i++) g.sphere(0, 1.05 + i * 0.16, 0.39 - i * 0.02, 0.045, C.black, { detail: 0 });
}

export function target(L, p) {
  const g = L.main;
  snowmanDeco(L, p);
  g.pushT(0, 1.0, 0.5, 0, Math.PI / 2);
  [[0.5, C.red], [0.38, C.white], [0.26, C.red], [0.13, C.gold]].forEach(([r, c], i) => g.cyl(0, i * 0.02, 0, r, r, 0.04, 14, c, { jitter: 0 }));
  g.pop();
  g.cyl(0, 0, -0.6, 0.05, 0.05, 1.4, 5, C.wood);
}

export function sign(L, p) {
  const g = L.main;
  g.cyl(0, 0, 0, 0.08, 0.1, 2.4, 6, C.wood);
  g.box(0, 1.5, 0.08, 2.5, 0.68, 0.1, C.woodLight);
  g.box(0, 1.44, 0.06, 2.64, 0.8, 0.06, C.woodDark);
  snowCap(g, 0, 2.22, 0.08, 2.6, 0.18, 0.08);
  g.cone(0, 2.4, 0, 0.12, 0.2, 5, C.snow);
}

export function hut(L, p) {
  const g = L.main;
  if (p.style === 'stable') {
    for (const sx of [-1.3, 1.3]) for (const sz of [-1.1, 1.1]) g.box(sx, 0, sz, 0.18, 2.4, 0.18, C.wood);
    g.box(0, 0, -1.2, 2.8, 2.2, 0.15, C.wood);
    g.roof(0, 2.4, 0, 3.2, 2.9, 0.9, C.woodDark); g.roof(0, 2.5, 0, 3.0, 3.0, 0.9, C.snow);
    g.box(0, 0, -0.6, 2.2, 0.5, 0.8, '#d9b45a', { top: '#e8c76a' });
    return;
  }
  g.box(0, 0, 0, 2.6, 2.2, 2.4, p.color || C.red);
  g.box(0, 0, 1.22, 0.85, 1.7, 0.08, C.white); g.box(0, 0.05, 1.25, 0.7, 1.55, 0.06, C.woodDark);
  g.pushT(1.31, 0, 0, Math.PI / 2); window_(g, 0, 1.2, 0, 0.6, 0.6); g.pop();
  g.roof(0, 2.2, 0, 3.0, 2.9, 0.8, C.white, { snow: false, side: p.color || C.red }); g.roof(0, 2.3, 0, 2.9, 3.0, 0.8, C.snow);
  g.cyl(-0.7, 2.4, -0.5, 0.1, 0.1, 1.2, 6, C.iron);
  // fishing hole + rod
  g.cyl(0.4, 0.01, 2.6, 0.55, 0.55, 0.03, 10, '#1d4f7a', { jitter: 0 });
  g.cyl(0.4, 0.0, 2.6, 0.68, 0.7, 0.06, 10, C.snow, { capTop: false });
  pole(g, -0.38, -0.05, 2.02, -0.34, 0.52, 2.06, 0.035, 0.03, 5, C.wood);
  pole(g, -0.62, 0.36, 1.86, 0.38, 1.12, 2.62, 0.032, 0.014, 5, C.woodDark); cord(g, 0.38, 1.12, 2.62, 0.4, 0.02, 2.6, 0.006, '#e8eef8');
}

export function tent(L, p) {
  const g = L.main;
  g.pushT(0, 0, 0, 0); g.roof(0, 0, 0, 3.0, 3.0, 2.4, p.color || C.red, { side: p.imp ? C.iceLight : C.white }); g.pop();
  g.roof(0, 0.6, 0.02, 3.05, 2.4, 1.9, C.snow);
  g.cyl(0, 2.3, 0, 0.04, 0.04, 0.7, 4, C.woodDark);
  g.box(0, 2.85, 0.2, 0.02, 0.35, 0.5, p.color || C.red, { jitter: 0 });
}

export function flagBase(L, p) {
  const g = L.main;
  const col = p.team === 'peppermint' ? '#ff4d6d' : p.team === 'frost' ? '#3d9bff' : p.flag || C.red;
  g.cyl(0, 0, 0, 2.2, 2.4, 0.4, 12, p.team ? C.white : C.stone, { top: p.team ? col : C.snow });
  g.cyl(0, 0.4, 0, 1.4, 1.4, 0.06, 12, col, { e: p.team ? EMIT.GLOW : 0 });
  g.cyl(-2.0, 0, 0, 0.08, 0.08, 5.5, 6, C.iron);
  g.box(-1.2, 4.3, 0, 1.6, 1.0, 0.06, col, { jitter: 0 });
  if (p.team) for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; bulb(g, Math.cos(a) * 2.1, 0.42, Math.sin(a) * 2.1, 0.075); }
}

export function telescope(L, p) {
  const g = L.main;
  for (let i = 0; i < 3; i++) g.pushT(0, 0, 0, (i / 3) * TAU, 0.3).cyl(0, 0, 0, 0.03, 0.03, 1.3, 4, C.woodDark).pop();
  g.pushT(0, 1.25, 0, 0, -0.5).cyl(0, -0.5, 0, 0.09, 0.12, 1.2, 8, C.gold).pop();
}

// ---- castle battle circles (v0.18) ----
// A team circle in the snow outside Glacier Keep: a glowing ring in the team's colour round a patch of packed
// snow, the team's emblem in the middle (a peppermint swirl or a snowflake) and four pennants. Drawn flat and
// draped onto the ground (WorldView DRAPE), so every part of it sits on the snow.
export function teamCircle(L, p) {
  const g = L.main, R = p.r, red = p.team === 'peppermint', col = red ? '#e8364f' : '#3d8bff', pale = red ? '#ffd9df' : '#d6e8ff';
  const ring = hexToRgb(col), patch = hexToRgb(red ? '#f6eef0' : '#eef4fb'), N = 40;
  const pt = (a, r, y) => [Math.cos(a) * r, y, Math.sin(a) * r];
  for (let i = 0; i < N; i++) {
    const a = (i / N) * TAU, b = ((i + 1) / N) * TAU;
    // packed snow inside, then the glowing ring
    g.tri([0, 0.03, 0], pt(b, R - 0.3, 0.03), pt(a, R - 0.3, 0.03), patch);
    const A0 = pt(a, R - 0.3, 0.045), B0 = pt(b, R - 0.3, 0.045), A1 = pt(a, R, 0.045), B1 = pt(b, R, 0.045);
    g.tri(A0, B0, B1, ring, EMIT.SOFT); g.tri(A0, B1, A1, ring, EMIT.SOFT);
  }
  // the emblem
  if (red) {
    for (let k = 0; k < 6; k++) { const a0 = (k / 6) * TAU; for (let j = 0; j < 6; j++) { const a = a0 + j * 0.12, b = a0 + (j + 1) * 0.12, r0 = 0.15 + j * 0.13, r1 = 0.15 + (j + 1) * 0.13; g.tri([0, 0.05, 0], pt(b, r1, 0.05), pt(a, r0, 0.05), ring); } }
  } else {
    for (let k = 0; k < 6; k++) g.pushT(0, 0.05, 0, (k / 6) * Math.PI).box(0, 0, 0, 1.9, 0.02, 0.14, col, { jitter: 0 }).pop();
    for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU; g.pushT(Math.cos(a) * 0.6, 0.055, Math.sin(a) * 0.6, -a + Math.PI / 2).box(0, 0, 0, 0.36, 0.02, 0.09, col, { jitter: 0 }).pop(); }
  }
  // four pennants round the edge
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * TAU + Math.PI / 4, x = Math.cos(a) * (R + 0.35), z = Math.sin(a) * (R + 0.35);
    g.cyl(x, 0, z, 0.05, 0.05, 1.9, 5, C.wood);
    g.sphere(x, 1.95, z, 0.07, C.gold, { detail: 0 });
    const t = hexToRgb(col), f = hexToRgb(pale);
    g.tri([x, 1.85, z], [x, 1.4, z], [x + Math.cos(a + 1.2) * 0.7, 1.62, z + Math.sin(a + 1.2) * 0.7], k % 2 ? f : t);
    g.tri([x, 1.4, z], [x, 1.85, z], [x + Math.cos(a + 1.2) * 0.7, 1.62, z + Math.sin(a + 1.2) * 0.7], k % 2 ? f : t);
  }
}

// ---- Frostwatch Overlook (v0.17) ----
// Carved-ice balustrade along the cliff edge: squat posts with snow caps, a thick rounded top rail, and
// turned balusters between. Each post stands on the ground (p.posts, world x and y), so it follows the slope
// past the terrace. Drawn in world space (the prop sits at x 0 with no turn), into the ice layer.
export function balustrade(L, p) {
  const g = L.ice, gm = L.main, y0 = p.y, ps = p.posts;
  for (let i = 0; i < ps.length; i++) {
    const [x, y] = ps[i], ly = y - y0;
    g.box(x, ly - 0.2, 0, 0.42, 1.32, 0.42, C.iceLight, { jitter: 0.01, ...(GQ.bevel ? { round: 0.25 } : {}) });
    g.box(x, ly + 1.12, 0, 0.5, 0.08, 0.5, C.ice, { jitter: 0 });
    snowCap(gm, x, ly + 1.2, 0, 0.5, 0.5, 0.12);
    if (i % 6 === 3) { g.sphere(x, ly + 1.42, 0, 0.13, C.iceLight, { detail: 1, e: EMIT.SOFT }); }
    if (i === ps.length - 1) break;
    const [x1, y1] = ps[i + 1], l1 = y1 - y0, len = Math.hypot(x1 - x, l1 - ly), mx = (x + x1) / 2, my = (ly + l1) / 2, tilt = Math.atan2(l1 - ly, x1 - x);
    // top rail and bottom rail, following the slope
    g.pushT(mx, my + 0.98, 0, 0, 0, tilt); g.box(0, 0, 0, len, 0.14, 0.3, C.iceLight, { jitter: 0, ...(GQ.bevel ? { round: 0.5 } : {}) }); g.pop();
    gm.pushT(mx, my + 1.06, 0, 0, 0, tilt); gm.box(0, 0, 0, len - 0.3, 0.06, 0.28, C.snow, { jitter: 0.01, ...(GQ.bevel ? { round: 0.6 } : {}) }); gm.pop();
    g.pushT(mx, my + 0.12, 0, 0, 0, tilt); g.box(0, 0, 0, len, 0.12, 0.26, C.iceLight, { jitter: 0 }); g.pop();
    // balusters: fat in the middle, like turned stone
    for (let k = 1; k <= 4; k++) {
      const u = k / 5, bx = x + (x1 - x) * u, by = ly + (l1 - ly) * u;
      g.lathe(bx, by + 0.18, 0, [[0.06, 0], [0.1, 0.18], [0.07, 0.42], [0.05, 0.62], [0.07, 0.74]], 6, C.ice);
    }
  }
}
// The lookout deck the zipline leaves from: log posts with cross braces, a plank deck with snow on it, rails
// round three sides, and a gantry over the south edge holding the cable (lanterns on top)
export function lookout(L, p) {
  const g = L.main, hw = p.w / 2, hd = p.d / 2, H = p.h, top = H;
  const corners = [[-hw + 0.2, -hd + 0.2], [hw - 0.2, -hd + 0.2], [-hw + 0.2, hd - 0.2], [hw - 0.2, hd - 0.2]];
  for (const [x, z] of corners) g.cyl(x, -0.4, z, 0.2, 0.24, H + 0.4, 7, C.wood, { caps: false });
  // cross braces on all four sides, at two levels
  const brace = (ax, az, bx, bz, y0, y1) => {
    const l = Math.hypot(bx - ax, bz - az, y1 - y0), yaw = Math.atan2(bx - ax, bz - az), pitch = -Math.asin((y1 - y0) / l);
    g.pushT((ax + bx) / 2, (y0 + y1) / 2, (az + bz) / 2, yaw, pitch); g.box(0, 0, 0, 0.12, 0.12, l, C.woodDark, { jitter: 0 }); g.pop();
  };
  for (const [a, b] of [[0, 1], [2, 3], [0, 2], [1, 3]]) {
    const [ax, az] = corners[a], [bx, bz] = corners[b];
    brace(ax, az, bx, bz, 0.6, H * 0.5); brace(bx, bz, ax, az, 0.6, H * 0.5);
    brace(ax, az, bx, bz, H * 0.5, H - 0.4); brace(bx, bz, ax, az, H * 0.5, H - 0.4);
  }
  // the deck: beams, planks, a skin of snow
  g.box(0, top - 0.42, 0, p.w + 0.2, 0.18, p.d + 0.2, C.woodDark, { jitter: 0 });
  // (boards edge to edge: gaps between them flickered as dashed lines with the sea showing through) (v0.19)
  for (let i = 0; i < 9; i++) g.box(-hw + (i + 0.5) * (p.w / 9), top - 0.17, 0, p.w / 9, 0.16, p.d, i % 2 ? C.plank : C.woodLight, { jitter: 0.01 });
  g.box(0.3, top - 0.06, 0.3, p.w * 0.7, 0.08, p.d * 0.6, C.snow, { jitter: 0.03, ...(GQ.bevel ? { round: 0.6 } : {}) });
  // rails (gaps east where the ramp arrives, south where you ride off)
  const rail = (ax, az, bx, bz) => {
    const l = Math.hypot(bx - ax, bz - az), yaw = Math.atan2(bx - ax, bz - az);
    g.pushT((ax + bx) / 2, top, (az + bz) / 2, yaw); g.box(0, 1.0, 0, 0.12, 0.12, l, C.woodLight, { jitter: 0 }); g.box(0, 0.5, 0, 0.08, 0.08, l, C.woodLight, { jitter: 0 }); g.pop();
    for (let k = 0; k <= Math.round(l / 1.2); k++) { const u = k / Math.max(1, Math.round(l / 1.2)); g.box(ax + (bx - ax) * u, top - 0.1, az + (bz - az) * u, 0.1, 1.25, 0.1, C.wood, { jitter: 0 }); }
    snowCap(g, (ax + bx) / 2, top + 1.06, (az + bz) / 2, Math.abs(bx - ax) + 0.14, Math.abs(bz - az) + 0.14, 0.05);
  };
  const gS0 = p.gapS[0] - p.x, gS1 = p.gapS[1] - p.x, gE0 = p.gapE[0] - p.z, gE1 = p.gapE[1] - p.z;
  rail(-hw, hd, hw, hd); rail(-hw, -hd, -hw, hd);
  rail(-hw, -hd, gS0, -hd); rail(gS1, -hd, hw, -hd);
  rail(hw, -hd, hw, gE0); rail(hw, gE1, hw, hd);
  // the gantry: two posts and a crossbar over the deck, the cable's anchor, a lantern on each post
  const gz = p.gz - p.z;
  for (const gx of [-1.1, 1.1]) {
    g.cyl(gx, top, gz, 0.13, 0.15, 3.1, 7, C.woodDark);
    g.box(gx, top + 3.05, gz, 0.44, 0.07, 0.44, C.iron, { jitter: 0 }); g.box(gx, top + 3.1, gz, 0.32, 0.36, 0.32, '#ffe2a0', { e: EMIT.GLOW }); for (const q of [-1, 1]) for (const w of [-1, 1]) g.box(gx + q * 0.18, top + 3.1, gz + w * 0.18, 0.05, 0.38, 0.05, C.iron, { jitter: 0, bevel: 0 });
    g.box(gx, top + 3.45, gz, 0.46, 0.07, 0.46, C.iron, { jitter: 0 }); snowCap(g, gx, top + 3.5, gz, 0.46, 0.46, 0.09);
  }
  g.box(0, top + 2.9, gz, 2.5, 0.2, 0.22, C.woodDark, { jitter: 0 });
  g.cyl(0, top + 2.72, gz, 0.11, 0.11, 0.22, 8, C.iron);
  snowCap(g, 0, top + 3.0, gz, 2.5, 0.24, 0.06);
  // a pennant flying from the gantry
  g.cyl(-1.1, top + 3.45, gz, 0.03, 0.03, 1.15, 5, C.iron);
  const red = hexToRgb(C.red);
  g.tri([-1.1, top + 4.55, gz], [-1.1, top + 4.15, gz], [-0.25, top + 4.38, gz + 0.1], red);
  g.tri([-1.1, top + 4.15, gz], [-1.1, top + 4.55, gz], [-0.25, top + 4.38, gz + 0.1], red);
}
// Where the zipline ends: a stout post on the inner parapet with a padded buffer
export function zipEnd(L, p) {
  const g = L.main;
  g.box(0, 0, 0, 0.62, 0.3, 0.62, C.stone);
  g.cyl(0, 0.22, 0, 0.2, 0.24, 2.6, 8, C.woodDark);
  g.cyl(0, 2.3, 0, 0.11, 0.11, 0.25, 8, C.iron);
  g.sphere(0, 2.0, 0.28, 0.3, C.red, { detail: 1, sy: 0.8 });
  snowCap(g, 0, 2.79, 0, 0.5, 0.5, 0.12);
}
// A tall pole with a hanging banner (a white snowflake on deep blue), either side of the north gate
export function banner(L, p) {
  const g = L.main;
  g.cyl(0, 0, 0, 0.09, 0.11, 4.4, 6, C.iron);
  g.sphere(0, 4.45, 0, 0.13, C.gold, { detail: 1 });
  g.box(0, 4.05, 0, 0.9, 0.06, 0.06, C.iron);
  g.box(0, 3.1, 0.06, 0.84, 1.9, 0.05, '#2a4f9e', { jitter: 0 });
  const blue = hexToRgb('#2a4f9e');
  g.tri([-0.42, 2.15, 0.06], [0.42, 2.15, 0.06], [0, 1.75, 0.06], blue); g.tri([0.42, 2.15, 0.06], [-0.42, 2.15, 0.06], [0, 1.75, 0.06], blue);
  for (let i = 0; i < 3; i++) g.pushT(0, 3.15, 0.1, 0, 0, (i / 3) * Math.PI).box(0, 0, 0, 0.62, 0.07, 0.03, C.white, { jitter: 0 }).pop();
}

export function liftTower(L, p) {
  const g = L.main;
  g.box(0, 0, 0, 0.7, 0.4, 0.7, C.stone);
  g.cyl(0, 0.4, 0, 0.2, 0.25, 8.4, 6, '#d14b4b');
  g.box(0, 8.6, 0, 3.6, 0.25, 0.3, '#d14b4b');
  for (const x of [-1.6, 1.6]) g.pushT(x, 8.9, 0, 0, 0, Math.PI / 2).cyl(0, -0.1, 0, 0.3, 0.3, 0.2, 10, C.iron).pop();
  snowCap(g, 0, 8.85, 0, 3.6, 0.3, 0.08);
}
export function liftStation(L, p) {
  const g = L.main;
  g.box(0, 0, 0, 4, 0.4, 3, C.woodLight, { top: C.plank });
  for (const sx of [-1.8, 1.8]) for (const sz of [-1.3, 1.3]) g.box(sx, 0.4, sz, 0.15, 3.2, 0.15, C.wood);
  g.roof(0, 3.6, 0, 4.6, 3.6, 1.2, '#d14b4b'); g.roof(0, 3.7, 0, 4.4, 3.8, 1.2, C.snow);
  g.pushT(0, 3.1, 0, 0, 0, Math.PI / 2).torus(0, 0, 0, 1.3, 0.1, 14, 4, C.iron).pop();
  lightsAlong(g, -2.2, 3.55, 1.8, 2.2, 3.55, 1.8, 0.4, 0.1);
}

export function conveyor(L, p) {
  const g = L.main, len = p.len;
  for (let z = -len / 2 + 0.4; z <= len / 2 - 0.3; z += 1.6) for (const x of [-0.6, 0.6]) g.box(x, 0, z, 0.12, 0.6, 0.12, C.iron);
  g.box(0, 0.55, 0, 1.5, 0.2, len, '#4a5165');
  g.box(0, 0.75, 0, 1.3, 0.08, len, '#2b2f3a');
  for (const x of [-0.72, 0.72]) g.box(x, 0.75, 0, 0.08, 0.18, len, C.gold, { jitter: 0 });
  for (const z of [-len / 2, len / 2]) g.pushT(0, 0.65, z, 0, 0, Math.PI / 2).cyl(0, -0.75, 0, 0.18, 0.18, 1.5, 8, C.iron).pop();
}

export function machine(L, p) {
  const g = L.main, v = p.v || 0;
  const body = ['#d84a5a', '#3f7fd6', '#e0a13a'][v];
  g.box(0, 0, 0, 2.2, 2.2, 2.2, body);
  g.box(0, 2.2, 0, 2.3, 0.2, 2.3, C.white, { top: C.snow });
  for (let i = 0; i < 3; i++) g.pushT(-0.6 + i * 0.6, 1.4, 1.08, 0, Math.PI / 2).cyl(0, 0, 0, 0.18, 0.18, 0.08, 10, ['#3ddc84', '#ffd23f', '#ff4d6d'][i], { e: EMIT.TWINKLE }).pop();
  g.box(0, 0.4, 1.12, 1.2, 0.6, 0.08, '#20242e');
  g.cyl(0.6, 2.4, -0.5, 0.18, 0.18, 1.0, 8, C.iron); stripedPole(g, -0.6, 2.4, -0.4, 0.14, 0.9, C.red, C.white, 0.18);
  g.pushT(-1.12, 1.3, 0, 0, 0, Math.PI / 2).torus(0, 0, 0, 0.45, 0.1, 12, 4, C.gold).pop();
}

// ---------- castle ----------
function iceBlock(g, x, y, z, sx, sy, sz) { g.box(x, y, z, sx, sy, sz, C.iceDeep, { top: C.iceLight, jitter: 0.07 }); }
export function wall(L, p) {
  if (p.style === 'hedge') {
    const g = L.main;
    g.box(0, 0, 0, p.len, p.h, p.thick, C.pineDark, { jitter: 0.06 });
    snowCap(g, 0, p.h, 0, p.len + 0.15, p.thick + 0.15, 0.2);
    const L2 = Math.max(p.len, p.thick); const alongZ = p.thick > p.len;
    lightsAlong(g, alongZ ? 0 : -L2 / 2, p.h + 0.05, alongZ ? -L2 / 2 : 0.0, alongZ ? 0 : L2 / 2, p.h + 0.05, alongZ ? L2 / 2 : 0, 0.5, 0.0, 0.06);
    return;
  }
  const g = L.ice, len = p.len, th = p.thick, H = p.h;
  iceBlock(g, 0, -1.5, 0, len, H + 1.5, th);
  if (p.walk) {
    // wall-walk: packed snow underfoot, battlements on both edges (gaps where ramps arrive)
    L.main.box(0, H, 0, len, 0.07, th - 2 * PARA_T, C.snow, { jitter: 0.02 });
    for (const sd of [-1, 1]) {
      const gaps = (sd === p.inner ? p.gapsIn : p.gapsOut) || [];
      for (const [a, b] of solidRuns(len, gaps.map(([u, v]) => [u + len / 2, v + len / 2]))) battlement(g, L.main, a - len / 2, b - len / 2, sd * (th / 2 - PARA_T / 2), H);
    }
  } else {
    // curtain wall: a row of merlons along both edges, snow on top
    L.main.box(0, H, 0, len, 0.1, th - 0.5, C.snow, { jitter: 0.02 });
    for (const sd of [-1, 1]) for (let x = -len / 2 + 0.55; x <= len / 2 - 0.4; x += 1.5) { iceBlock(g, x, H, sd * (th / 2 - 0.3), 0.85, 1.0, 0.6); snowCap(L.main, x, H + 1.0, sd * (th / 2 - 0.3), 0.9, 0.65, 0.12); }
  }
}
// low parapet with merlons from x=a to x=b along local x at depth z (top of wall at y=H)
function battlement(g, snow, a, b, z, H) {
  const len = b - a, mid = (a + b) / 2;
  g.box(mid, H, z, len, 0.55, PARA_T, C.iceDeep, { top: C.iceLight, jitter: 0.04 });
  const n = Math.max(1, Math.round(len / 1.3));
  for (let i = 0; i < n; i++) {
    const x = a + (i + 0.5) * (len / n), w = Math.min(0.72, len / n - 0.1);
    g.box(x, H + 0.55, z, w, 0.5, PARA_T + 0.04, C.iceDeep, { top: C.iceLight, jitter: 0.05 });
    snow.box(x, H + 1.05, z, w + 0.04, 0.09, PARA_T + 0.1, C.snow, { taper: 0.15, jitter: 0.02 });
  }
}
export function tower(L, p) {
  const g = L.ice, r = p.r, H = p.h;
  g.cyl(0, -2, 0, r, r * 1.08, H + 2, 12, C.iceDeep, { top: C.iceLight, jitter: 0.06 });
  for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; iceBlock(g, Math.cos(a) * (r - 0.35), H, Math.sin(a) * (r - 0.35), 0.7, 0.9, 0.7); }
  for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.4; L.main.pushT(Math.cos(a) * (r + 0.02), H * 0.6, Math.sin(a) * (r + 0.02), Math.PI / 2 - a).box(0, 0, 0, 0.5, 1.1, 0.1, '#bfe9ff', { e: EMIT.SOFT }).pop(); }
  // a slim spire on two of the towers, open tops on the others (walkable)
  if (p.v === 1 || p.v === 2) {
    // (tall enough, with a flag big enough, to pick out from the village and the summit)
    const flag = p.v === 1 ? '#ff4d6d' : '#ffc53d';
    g.cyl(0, H - 0.05, 0, r * 0.5, r * 0.55, 1.05, 12, C.iceDeep, { top: C.iceLight, jitter: 0.05 }); // (a drum of ice blocks for it to stand on)
    L.main.cone(0, H + 0.9, 0, r * 0.62, 6.2, 12, '#4a5fd8'); L.main.cone(0, H + 5.0, 0, r * 0.23, 2.3, 12, C.snow);
    L.main.cyl(0, H + 7.1, 0, 0.06, 0.06, 2.4, 5, C.iron); L.main.sphere(0, H + 9.6, 0, 0.18, C.gold, { detail: 1, jitter: 0 });
    L.main.box(0.85, H + 8.2, 0, 1.6, 1.05, 0.06, flag, { jitter: 0 }); L.main.box(0.85, H + 8.6, 0, 1.62, 0.2, 0.08, C.white, { jitter: 0 });
  }
  L.main.cyl(0, H, 0, r - 0.3, r - 0.3, 0.08, 12, C.snow, { jitter: 0 });
}
export function keep(L, p) {
  const g = L.ice, w = p.w, H = p.h, hw = w / 2, G = p.gaps || {};
  iceBlock(g, 0, -1, 0, w, H + 1, w);
  // battlements on the roof edges, with openings where the ramps arrive
  const edge = (gaps, fn) => { for (const [a, b] of solidRuns(w, (gaps || []).map(([u, v]) => [u + hw, v + hw]))) fn(a - hw, b - hw); };
  edge(G.s, (a, b) => battlement(g, L.main, a, b, -hw + PARA_T / 2, H));
  edge(G.n, (a, b) => battlement(g, L.main, a, b, hw - PARA_T / 2, H));
  for (const [sd, gg] of [[-1, G.w], [1, G.e]]) edge(gg, (a, b) => { for (const q of [g, L.main]) q.pushT(sd * (hw - PARA_T / 2), 0, 0, Math.PI / 2); battlement(g, L.main, -b, -a, 0, H); g.pop(); L.main.pop(); }); // (the snow on them is in the other layer: turn both)
  for (const [x, z, ry] of [[0, hw + 0.02, 0], [0, -hw - 0.02, Math.PI], [hw + 0.02, 0, Math.PI / 2], [-hw - 0.02, 0, -Math.PI / 2]]) {
    L.main.pushT(x, 0, z, ry);
    L.main.box(0, 0, 0, 2.4, 3.2, 0.2, '#3b6fb8'); L.main.cyl(0, 3.2, 0.0, 1.2, 1.2, 0.2, 10, '#3b6fb8', { a0: 0 });
    for (const [x, c] of [[-2.5, '#ff4d6d'], [2.5, '#3d9bff']]) { L.main.box(x, 4.2, 0.02, 1.2, 2.2, 0.07, c, { jitter: 0, bevel: 0 }); L.main.box(x, 6.36, 0.03, 1.4, 0.09, 0.1, C.gold, { jitter: 0 }); }
    L.main.pushT(0, 5.3, 0, 0, Math.PI / 2); L.main.cyl(0, 0, 0, 0.78, 0.78, 0.1, 22, C.gold, { jitter: 0 }); L.main.cyl(0, 0.05, 0, 0.66, 0.66, 0.08, 22, '#2f6fd0', { jitter: 0, bevel: 0 }); L.main.pop(); // (a round shield with a snowflake on it)
    for (let k = 0; k < 3; k++) { L.main.pushT(0, 5.3, 0.14, 0, 0, k * Math.PI / 3); L.main.box(0, -0.52, 0, 0.09, 1.04, 0.05, '#ffffff', { jitter: 0, bevel: 0 }); for (const q of [-1, 1]) for (const w of [-1, 1]) { L.main.pushT(0, q * 0.3, 0, 0, 0, q > 0 ? w * 0.8 : Math.PI + w * 0.8); L.main.box(0, 0, 0, 0.06, 0.2, 0.05, '#ffffff', { jitter: 0, bevel: 0 }); L.main.pop(); } L.main.pop(); }
    L.main.pop();
  }
  L.main.box(0, H, 0, w - 2 * PARA_T, 0.07, w - 2 * PARA_T, C.snow, { jitter: 0.01 });
}
// A solid ice ramp (wedge) with a flat landing at the top; faces are wound to point outward.
export function rampP(L, p) {
  const g = p.style === 'ice' ? L.ice : L.main;
  const hw = p.w / 2, hl = p.len / 2, ya = (p.ya ?? p.y) - p.y, yb = p.yb - p.y, y0 = -0.6, land = p.land || 0, zl = hl - land;
  const side = hexToRgb(p.style === 'ice' ? C.iceDeep : C.snowShade), top = hexToRgb(p.style === 'ice' ? C.iceLight : C.snow);
  // profile along local z: bottom end (ya) -> start of landing (yb) -> top end (yb)
  const prof = [[-hl, ya], [zl, yb], [hl, yb]];
  const ctr = [0, (ya + yb) / 2 * 0.5, 0];
  const out = (a, b, c, d, col) => {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const mx = (a[0] + b[0] + c[0] + d[0]) / 4 - ctr[0], my = (a[1] + b[1] + c[1] + d[1]) / 4 - ctr[1], mz = (a[2] + b[2] + c[2] + d[2]) / 4 - ctr[2];
    if (nx * mx + ny * my + nz * mz >= 0) g.quad(a, b, c, d, col); else g.quad(a, d, c, b, col);
  };
  for (let i = 0; i < prof.length - 1; i++) {
    const [z0, h0] = prof[i], [z1, h1] = prof[i + 1];
    if (z1 - z0 < 0.01) continue;
    out([-hw, h0, z0], [hw, h0, z0], [hw, h1, z1], [-hw, h1, z1], top);       // walking surface
    out([-hw, y0, z0], [-hw, h0, z0], [-hw, h1, z1], [-hw, y0, z1], side);    // left side
    out([hw, y0, z0], [hw, y0, z1], [hw, h1, z1], [hw, h0, z0], side);        // right side
  }
  out([-hw, y0, hl], [-hw, yb, hl], [hw, yb, hl], [hw, y0, hl], side);       // top end
  if (ya > y0 + 0.05) out([-hw, y0, -hl], [hw, y0, -hl], [hw, ya, -hl], [-hw, ya, -hl], side);
  // snow on top and frosty step edges to read as stairs
  const n = Math.floor((p.len - land) / 0.8);
  for (let i = 1; i < n; i++) { const z = -hl + (i / n) * (p.len - land), y = ya + (yb - ya) * (i / n); g.box(0, y - 0.03, z, p.w - 0.1, 0.07, 0.1, p.style === 'ice' ? C.iceLight : '#dfe8f5', { jitter: 0 }); }
  if (land) L.main.box(0, yb, hl - land / 2, p.w - 0.06, 0.06, land - 0.06, C.snow, { jitter: 0.01 });
}
export function gate(L, p) {
  const g = L.ice, H = p.h, sp = p.span, th = p.thick, half = sp / 2 + 1.4;
  for (const sd of [-1, 1]) iceBlock(g, sd * (sp / 2 + 0.7), -1.5, 0, 1.4, H + 1.5 + (p.tall ? 1.6 : 0), th + 0.3);
  iceBlock(g, 0, H - 1.7, 0, sp + 2.8, 1.7, th);
  for (const fz of [1, -1]) {
    L.main.pushT(0, H - 0.85, fz * (th / 2 - 0.01), fz > 0 ? 0 : Math.PI, Math.PI / 2);
    for (let i = 0; i < 3; i++) L.main.pushT(0, 0, 0, i * Math.PI / 3).box(0, 0.0, -0.08, 0.14, 0.04, 1.4, '#e6f7ff', { e: EMIT.GLOW }).pop();
    L.main.pop();
  }
  if (p.walk) {
    L.main.box(0, H, 0, sp + 2.8, 0.07, th - 2 * PARA_T, C.snow, { jitter: 0 });
    for (const sd of [-1, 1]) battlement(g, L.main, -half, half, sd * (th / 2 - PARA_T / 2), H);
  } else {
    L.main.box(0, H, 0, sp + 2.8, 0.1, th - 0.5, C.snow, { jitter: 0 });
    for (const sd of [-1, 1]) { snowCap(L.main, sd * (sp / 2 + 0.7), H + 1.6, 0, 1.5, th + 0.4, 0.2); for (let x = -sp / 2 + 0.5; x <= sp / 2 - 0.4; x += 1.5) { iceBlock(g, x, H, sd * (th / 2 - 0.3), 0.85, 1.0, 0.6); snowCap(L.main, x, H + 1.0, sd * (th / 2 - 0.3), 0.9, 0.65, 0.12); } }
  }
}
// round corner bastion: walkable top level with the wall-walks, battlement ring, ice spire
export function bastion(L, p) {
  const g = L.ice, r = p.r, H = p.h, { R, seg, angles } = bastionSegs(p);
  g.cyl(0, -1.5, 0, r, r * 1.05, H + 1.5, 22, C.iceDeep, { top: C.iceLight, jitter: 0.04 });
  L.main.cyl(0, H, 0, r - PARA_T, r - PARA_T, 0.07, 22, C.snow, { jitter: 0 });
  for (const a of angles) { for (const q of [g, L.main]) q.pushT(Math.sin(a) * R, 0, Math.cos(a) * R, a); battlement(g, L.main, -seg / 2, seg / 2, 0, H); g.pop(); L.main.pop(); }
  g.cyl(0, H, 0, 0.6, 0.75, 3.4, 10, C.iceDeep, { top: C.iceLight, jitter: 0.03 });
  g.cone(0, H + 3.4, 0, 0.62, 2.6, 10, C.iceLight, { jitter: 0.02 });
  L.main.sphere(0, H + 6.15, 0, 0.22, '#dff6ff', { detail: 1, e: EMIT.GLOW, jitter: 0 });
  for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.3; L.main.pushT(Math.sin(a) * (r + 0.02), H * 0.55, Math.cos(a) * (r + 0.02), a).box(0, 0, 0, 0.45, 1.0, 0.08, '#bfe9ff', { e: EMIT.SOFT }).pop(); }
}
// snow geyser: an icy vent ring with an arrow showing where it throws you
export function pad(L, p) {
  const g = L.main, r = p.r;
  const yaw = Math.atan2(p.tx - p.x, p.tz - p.z) - (p.rot || 0);
  L.ice.cyl(0, -0.2, 0, r + 0.25, r + 0.4, 0.36, 18, C.iceDeep, { top: C.iceLight, jitter: 0.03 });
  g.cyl(0, 0.16, 0, r - 0.05, r - 0.05, 0.02, 18, '#e9fbff', { e: EMIT.GLOW, jitter: 0 });
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; g.sphere(Math.sin(a) * (r + 0.18), 0.18, Math.cos(a) * (r + 0.18), 0.14, C.snow, { detail: 0 }); }
  g.pushT(0, 0.2, 0, yaw);
  for (const dz of [-0.25, 0.2]) { g.pushT(0, 0, dz, 0, Math.PI / 2); g.cone(0, -0.02, 0, 0.32, 0.4, 3, '#7fd4ff', { e: EMIT.GLOW, jitter: 0 }); g.pop(); }
  g.pop();
}
export function pillar(L, p) {
  const g = L.ice, w = p.w, H = p.h;
  iceBlock(g, 0, -0.5, 0, w, H + 0.5, w);
  iceBlock(g, 0, H - 0.25, 0, w + 0.3, 0.35, w + 0.3);
  snowCap(L.main, 0, H + 0.1, 0, w + 0.32, w + 0.32, 0.22);
}
// the ice curtain that seals a gate in battles (shown only in battle modes)
export function barrier(L, p) {
  const g = L.main, sp = p.span, th = p.thick;
  g.box(0, -0.2, 0, sp, 7.2, 0.25, '#cdefff', { jitter: 0 });
  for (let i = -2; i <= 2; i++) g.box(i * sp / 5, -0.2, 0.16, 0.1, 7.2, 0.06, '#eefaff', { e: EMIT.SOFT, jitter: 0 });
  void th;
}
export function fort(L, p) {
  const g = L.main, len = p.len;
  g.box(0, -0.4, 0, len, 1.85, 0.9, C.snowShade, { top: C.snow, jitter: 0.04 });
  for (let x = -len / 2 + 0.35; x < len / 2; x += 0.7) g.box(x + ((x * 3) % 0.2), 1.45, 0, 0.6, 0.3, 0.75, C.snow, { jitter: 0.06 });
  for (let x = -len / 2 + 0.6; x < len / 2; x += 1.2) g.sphere(x, 0.05, 0.55, 0.22, C.snow, { detail: 0 });
}

// ---------- outdoors features ----------
export function bridge(L, p) {
  const g = L.main, len = p.len;
  for (const x of [-1.2, 1.2]) g.box(x, -0.42, 0, 0.22, 0.27, len, C.woodDark, { jitter: 0.02 }); // (two beams under the planks)
  for (let z = -len / 2; z < len / 2; z += 0.45) g.box(0, -0.18, z + 0.22, 2.9, 0.18, 0.42, (Math.round(z * 2.2) % 2) ? C.plank : C.woodLight, { top: C.snowShade, jitter: 0.05 });
  for (const x of [-1.5, 1.5]) {
    for (let z = -len / 2; z <= len / 2 + 0.01; z += len / 6) { g.box(x, -1.6, z, 0.22, 2.7, 0.22, C.wood); snowCap(g, x, 1.1, z, 0.3, 0.3, 0.1); }
    g.box(x, 0.85, 0, 0.12, 0.14, len, C.woodLight); snowCap(g, x, 0.99, 0, 0.16, len, 0.06);
    lightsAlong(g, x, 0.95, -len / 2, x, 0.95, len / 2, 0.5, 0.0, 0.06);
  }
}
export function treehouse(L, p) {
  const g = L.main;
  g.cyl(0, 0, 0, 0.7, 1.0, 9.5, 8, C.bark);
  for (const [a, y] of [[0.5, 3.2], [2.4, 3.6], [4.2, 2.9]]) g.pushT(0, y, 0, a, 0, 0.9).cyl(0, 0, 0, 0.2, 0.28, 2.0, 5, C.bark).pop();
  g.box(0, 4.5, 0, 6.4, 0.3, 6.4, C.plank, { top: C.snowShade });
  for (const sx of [-3.1, 3.1]) for (const sz of [-3.1, 3.1]) g.box(sx, 0, sz, 0.2, 4.5, 0.2, C.wood);
  for (const [x, z, w2, d2] of [[0, -3.15, 6.4, 0.12], [-3.15, 0, 0.12, 6.4], [3.15, 1.5, 0.12, 3.4]]) g.box(x, 4.8, z, w2, 0.9, d2, C.woodLight);
  for (const [x, z] of [[-3.12, 3.12], [3.12, 3.12], [-3.12, -3.12], [3.12, -3.12]]) { g.box(x, 4.5, z, 0.18, 1.45, 0.18, C.wood); snowCap(g, x, 5.93, z, 0.26, 0.26, 0.09); } // (corner posts: rails and lights are tied to them)
  g.pushT(-0.8, 4.8, 0.6, 0);
  g.box(0, 0, 0, 3.4, 2.4, 3.0, '#a8693f'); g.box(0, 0, 1.52, 0.9, 1.7, 0.08, C.woodDark);
  window_(g, -1.0, 1.25, 1.5, 0.6, 0.6);
  g.roof(0, 2.4, 0, 3.9, 3.6, 1.3, C.redDark); g.roof(0, 2.5, 0, 3.8, 3.8, 1.3, C.snow);
  g.pop();
  // foliage crown with snow
  const leaf = (x, y, z, r, k) => g.sphere(x, y, z, r, (a, b, c) => (b > 0.42 + 0.14 * Math.sin(a * 8 + k) * Math.cos(c * 7) ? C.snow : b > 0 ? C.pineLight : C.pine), { detail: GQ.bevel ? 2 : 1, sy: 0.82, noise: 0.09, jitter: 0.06 });
  for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU; leaf(Math.cos(a) * 2.35, 8.9 + (i % 2) * 0.5, Math.sin(a) * 2.35, 1.75, i); }
  leaf(0, 10.4, 0, 2.2, 8); leaf(0.9, 11.5, -0.4, 1.35, 9);
  // ramp planks
  g.pushT(2.4, 0, -7.9, 0);
  const n = 18;
  for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, z = -4.8 + t * 9.6, y = t * 4.8; g.box(0, y - 0.15, z, 1.6, 0.12, 9.6 / n - 0.04, i % 2 ? C.plank : C.woodLight); }
  for (const x of [-0.62, 0.62]) { const a = Math.atan2(4.8, 9.6), l = Math.hypot(4.8, 9.6); g.pushT(x, 2.2, 0, 0, -a); g.box(0, -0.12, 0, 0.14, 0.24, l, C.woodDark, { jitter: 0.02 }); g.pop(); } // (stringers)
  for (const x of [-0.8, 0.8]) for (let i = 0; i <= 4; i++) { const t = i / 4; g.box(x, -0.3 + t * 4.8, -4.8 + t * 9.6, 0.1, 1.3, 0.1, C.wood); }
  g.pop();
  lightsAlong(g, -3.1, 5.82, 3.2, 3.1, 5.82, 3.2, 0.45, 0.2);
  lightsAlong(g, -3.2, 5.82, -3.1, -3.2, 5.82, 3.1, 0.45, 0.2);
}
export function cave(L, p) {
  const g = L.cave, R = p.r + 0.9;
  // a hollow dome of boulders with a doorway towards +Z (double-sided material)
  dome(g, R, 0.95, 1.65, 2.8, p.small ? 4 : 8);
  // inner glow crystals
  const ks = p.small ? p.r / 4.3 : 1;
  for (const [x0, z0, h] of [[-2.2, -1.5, 1.4], [2.0, -2.0, 1.1], [-1.4, 2.0, 0.9], [2.6, 0.8, 1.3], [0.3, -3.0, 1.6]]) {
    const x = x0 * ks, z = z0 * ks;
    L.main.pushT(x, 0, z, x, 0.2 * x, 0.15 * z); L.main.cyl(0, 0, 0, 0.22, 0.28, h, 5, '#7fe0ff', { e: EMIT.GLOW }); L.main.cone(0, h, 0, 0.22, 0.4, 5, '#c8f6ff', { e: EMIT.GLOW }); L.main.pop();
  }
  // arch rocks framing the doorway
  for (let i = 0; i <= 8; i++) { const a = -0.25 + (i / 8) * (Math.PI + 0.5), x = Math.cos(a) * 1.95, y = Math.max(0.0, Math.sin(a) * 2.95 + 0.1), q = (p.small ? 0.55 : 0.66) * (i === 0 || i === 8 ? 1.35 : 1), zz = Math.sqrt(Math.max(1, R * R - x * x - (y / 0.95) ** 2)); boulder(L.main, x, y, zz, q, q * (1.05 + (i % 2) * 0.2), q, i + (p.small ? 20 : 30)); }
}
export function waterfall(L, p) {
  // sheets of water caught in the act: smooth columns running down into each other, splaying at the foot, under a rocky lip
  const g = L.main, w = p.w, n = GQ.bevel ? 9 : 6;
  for (let i = 0; i < 15; i++) {
    const s = -w / 2 + (i + 0.5) * (w / 15), h = 10.1 + hsh(i, 1) * 0.7, r = 0.42 + hsh(i, 2) * 0.32, x = 0.15 + hsh(i, 3) * 0.45, o = { e: EMIT.SOFT, jitter: 0.03, bevel: 0 };
    g.cyl(x, 1.4, s, r * 0.72, r * 0.85, h - 1.4, n, [C.ice, '#bfe4fa', C.iceLight][i % 3], { ...o, caps: false }); g.cyl(x + 0.05, -0.4, s, r * 0.85, r * 1.45, 1.8, n, [C.ice, '#bfe4fa', C.iceLight][i % 3], { ...o, caps: false });
  }
  for (let i = 0; i < 9; i++) g.sphere(0.9 + hsh(i, 7) * 0.7, 0, -w / 2 + i * (w / 8), 0.7 + hsh(i, 8) * 0.4, i % 2 ? C.iceLight : C.snow, { detail: 1, sy: 0.45, jitter: 0.02 }); // (frozen spray heaped at the bottom)
  for (let i = 0; i < 9; i++) boulder(g, -0.5 + hsh(i, 5) * 0.5, 10.7 + hsh(i, 6) * 0.35, -w / 2 - 0.6 + i * ((w + 1.2) / 8), 1.5, 0.95, 1.05, i + 40);
  for (let i = 0; i < 14; i++) { const h = 0.9 + hsh(i, 9) * 1.3; g.cyl(0.5 + hsh(i, 4) * 0.2, 10.5 - h, -w / 2 + i * (w / 13), 0.13, 0, h, 6, C.iceLight, { bevel: 0 }); } // (icicles from under the lip)
}
export function kicker(L, p) {
  const g = L.main, ya = p.ya - p.y, yb = p.yb - p.y;
  const hw = 2.1, hl = 2.5, y0 = Math.min(ya, yb) - 3.2; // (well down into the hillside)
  const A = [-hw, y0, -hl], B = [hw, y0, -hl], Cc = [hw, y0, hl], D = [-hw, y0, hl];
  const At = [-hw, ya, -hl], Bt = [hw, ya, -hl], Ct = [hw, yb, hl], Dt = [-hw, yb, hl];
  const c = hexToRgb(C.snowShade), t = hexToRgb(C.snow);
  g.quad(At, Bt, Ct, Dt, t); g.quad(D, Dt, Ct, Cc, c); g.quad(A, D, Dt, At, c); g.quad(B, Bt, Ct, Cc, c); g.quad(Cc, Ct, Bt, B, c); g.quad(A, At, Dt, D, c);
  for (const x of [-hw, hw]) for (let i = 0; i < 4; i++) { const t2 = i / 3; g.cyl(x, ya + (yb - ya) * t2, -hl + t2 * 2 * hl, 0.08, 0.08, 0.7, 5, i % 2 ? C.red : C.white); }
}
export function rink(L, p) {
  const g = L.main;
  const n = Math.round(p.r * 2.2);
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU; g.sphere(Math.cos(a) * (p.r + 0.4), 0, Math.sin(a) * (p.r + 0.4), 0.45, C.snow, { detail: 0, sy: 0.55, jitter: 0.03 }); }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + 0.4, x = Math.cos(a) * (p.r + 1.1), z = Math.sin(a) * (p.r + 1.1);
    g.cyl(x, 0, z, 0.06, 0.06, 2.6, 5, C.iron); g.sphere(x, 2.65, z, 0.12, '#fff2c4', { detail: 0, e: EMIT.GLOW });
    const b = ((i + 1) / 4) * TAU + 0.4; lightsAlong(g, x, 2.5, z, Math.cos(b) * (p.r + 1.1), 2.5, Math.sin(b) * (p.r + 1.1), 0.5, 0.5, 0.06);
  }
}
export function candyCane(L, p) {
  const g = L.main, s = p.s || 1;
  stripedPole(g, 0, 0, 0, 0.18 * s, 3.4 * s, C.red, C.white, 0.35 * s);
  g.pushT(0.45 * s, 3.4 * s, 0, 0, Math.PI / 2); g.torus(0, 0, 0, 0.45 * s, 0.18 * s, 8, 6, C.red, { arc: Math.PI, stripe: C.white, a0: Math.PI }); g.pop();
}
export function lollipop(L, p) {
  const g = L.main, v = p.v || 0;
  g.cyl(0, 0, 0, 0.06, 0.06, 2.4, 5, C.white);
  g.pushT(0, 2.9, 0, 0, Math.PI / 2);
  const cols = [[C.gumdrops[v % 5], C.white], [C.gumdrops[(v + 2) % 5], C.gumdrops[(v + 3) % 5]]][v % 2];
  for (let i = 0; i < 5; i++) g.cyl(0, -0.1 + i * 0.001, 0, 0.75 - i * 0.14, 0.75 - i * 0.14, 0.2 + i * 0.01, 12, cols[i % 2], { jitter: 0 });
  g.pop();
}

// Snow pieces built by players (used for both local preview ghosts and real pieces).
// Player-built pieces. The base sits at y=0 and the top at exactly the piece height (what you see is
// what you bump into); pieces resting on the snow get a skirt that reaches a little below it.
export function buildPiece(g, k, grounded = true) {
  const B = BUILD_PIECES[k], y0 = grounded ? -0.4 : 0;
  if (k === 'block') {
    g.box(0, y0, 0, B.w, B.h - y0, B.d, C.snowShade, { top: C.snow, jitter: 0.04, round: 0.13 });
    g.box(0, B.h * 0.5 - 0.02, 0, B.w + 0.01, 0.035, B.d - 0.32, C.snowBlue, { jitter: 0, bevel: 0 }); g.box(0, B.h * 0.5 - 0.02, 0, B.w - 0.32, 0.035, B.d + 0.01, C.snowBlue, { jitter: 0, bevel: 0 });
    for (const [x, z] of [[-0.3, -0.3], [0.32, 0.25], [-0.25, 0.3]]) g.sphere(x, B.h - 0.02, z, 0.11, C.snow, { detail: 0, sy: 0.35, jitter: 0.02 });
  } else if (k === 'wall') {
    const body = B.h - 0.2;
    g.box(0, y0, 0, B.w, body - y0, B.d, C.snowShade, { top: C.snow, jitter: 0.04 });
    for (let y = 0.45; y < body - 0.1; y += 0.45) g.box(0, y, 0, B.w + 0.02, 0.04, B.d + 0.02, C.snowBlue, { jitter: 0 });
    for (let x = -B.w / 2 + 0.3; x < B.w / 2; x += 0.6) g.box(x, body, 0, 0.5, 0.2, B.d, C.snow, { jitter: 0.03 });
  } else if (k === 'ramp') {
    const hw = B.w / 2, hl = B.d / 2, h = B.h, side = hexToRgb(C.snowShade), top = hexToRgb(C.snow);
    const out = (a, b, c, d, col) => {
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const mx = (a[0] + b[0] + c[0] + d[0]) / 4, my = (a[1] + b[1] + c[1] + d[1]) / 4 - h * 0.3, mz = (a[2] + b[2] + c[2] + d[2]) / 4;
      if (nx * mx + ny * my + nz * mz >= 0) g.quad(a, b, c, d, col); else g.quad(a, d, c, b, col);
    };
    out([-hw, 0, -hl], [hw, 0, -hl], [hw, h, hl], [-hw, h, hl], top);
    out([-hw, y0, -hl], [-hw, 0, -hl], [-hw, h, hl], [-hw, y0, hl], side);
    out([hw, y0, -hl], [hw, y0, hl], [hw, h, hl], [hw, 0, -hl], side);
    out([-hw, y0, hl], [-hw, h, hl], [hw, h, hl], [hw, y0, hl], side);
    if (y0 < 0) out([-hw, y0, -hl], [hw, y0, -hl], [hw, 0, -hl], [-hw, 0, -hl], side);
    for (let i = 1; i < 4; i++) { const z = -hl + (i / 4) * B.d, y = (i / 4) * h; g.box(0, y - 0.03, z, B.w - 0.1, 0.06, 0.1, '#dfe8f5', { jitter: 0 }); }
  } else if (k === 'floor') {
    g.box(0, 0, 0, B.w, B.h, B.d, C.snowShade, { top: C.snow, jitter: 0.03 });
    for (const s of [-1, 1]) { g.box(s * (B.w / 2 - 0.05), B.h - 0.02, 0, 0.1, 0.06, B.d, C.snowBlue, { jitter: 0 }); g.box(0, B.h - 0.02, s * (B.d / 2 - 0.05), B.w, 0.06, 0.1, C.snowBlue, { jitter: 0 }); }
    if (grounded) g.box(0, -0.4, 0, B.w - 0.1, 0.4, B.d - 0.1, C.snowShade, { jitter: 0.03 });
  } else if (k === 'snowman') {
    snowmanDeco({ main: g }, {});
    g.cyl(0, 2.05 - 0.15, 0, 0.2, 0.22, 0.05, 10, C.black); g.cyl(0, 1.93, 0, 0.15, 0.15, 0.25, 10, C.black);
    g.cyl(0, 1.58, 0, 0.32, 0.34, 0.12, 10, C.red);
    for (const s of [-1, 1]) g.pushT(s * 0.35, 1.3, 0, 0, 0, -s * 1.0).cyl(0, 0, 0, 0.03, 0.04, 0.7, 4, C.woodDark).pop();
  }
}
// cracks drawn over a damaged piece
export function buildCracks(g, k) {
  const B = BUILD_PIECES[k], col = '#6f8fbf';
  if (k === 'snowman') { g.box(0.2, 0.6, 0.5, 0.04, 0.4, 0.02, col, { jitter: 0 }); return; }
  const hh = k === 'ramp' ? B.h * 0.5 : B.h;
  for (const s of [-1, 1]) {
    g.pushT(0, 0, s * (B.d / 2 + 0.01), 0);
    g.pushT(-B.w * 0.18, hh * 0.55, 0, 0, 0, 0.7).box(0, 0, 0, 0.05, Math.min(0.5, hh * 0.45), 0.02, col, { jitter: 0 }).pop();
    g.pushT(B.w * 0.22, hh * 0.35, 0, 0, 0, -0.5).box(0, 0, 0, 0.05, Math.min(0.4, hh * 0.35), 0.02, col, { jitter: 0 }).pop();
    g.pop();
  }
}

// ---------- v0.11: places to explore ----------
// A snow-brick bell tower with an open belfry on top (the bell itself swings, so it's drawn by ExploreView).
export function belfry(L, p) {
  const g = L.main, w = p.w, H = p.h, top = H;
  g.box(0, -1, 0, w, top + 1, w, C.stone, { top: C.snowShade, jitter: 0.05 });
  // brick courses and corner stones
  for (let y = 0.6; y < top - 0.2; y += 0.9) for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) g.box(sx * (w / 2 - 0.12), y, sz * (w / 2 - 0.12), 0.34, 0.42, 0.34, (y * 3) % 2 > 1 ? '#aeb6c8' : '#8f98ad', { jitter: 0.05 });
  for (let y = 1.0; y < top - 0.3; y += 0.9) for (let s2 = 0; s2 < 4; s2++) { g.pushT(0, 0, 0, (s2 * Math.PI) / 2); g.box(0, y, w / 2 + 0.01, w - 0.6, 0.06, 0.04, '#7e879c', { jitter: 0 }); g.pop(); }
  // an arched door and little windows (painted on: the inside is solid)
  g.box(0, 0, w / 2 + 0.03, 1.0, 1.7, 0.06, C.door, { jitter: 0.03 }); g.sphere(0, 1.7, w / 2 + 0.03, 0.5, C.door, { detail: 0, sz: 0.12, cut: 0 });
  g.sphere(0.3, 0.85, w / 2 + 0.08, 0.06, C.gold, { detail: 0 });
  for (let s2 = 0; s2 < 4; s2++) { g.pushT(0, 0, 0, (s2 * Math.PI) / 2); window_(g, 0, top - 1.7, w / 2 + 0.02, 0.55, 0.75); g.pop(); }
  // snowy ledge round the belfry floor
  g.box(0, top - 0.14, 0, w + 0.3, 0.24, w + 0.3, C.stone, { top: C.snow, jitter: 0.03 });
  snowCap(g, 0, top + 0.08, 0, w + 0.3, w + 0.3, 0.12);
  // corner posts and a peaked roof
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) g.box(sx * (w / 2 - 0.18), top, sz * (w / 2 - 0.18), 0.32, 2.5, 0.32, C.woodDark, { jitter: 0.03 });
  g.box(0, top + 2.4, 0, w + 0.1, 0.22, w + 0.1, C.wood, { jitter: 0.02 });
  g.pushT(0, top + 2.55, 0, Math.PI / 4); g.cone(0, 0, 0, (w + 0.7) * 0.74, 1.55, 4, C.redDark, { jitter: 0.03 }); g.cone(0, 0.12, 0, (w + 0.5) * 0.74, 1.45, 4, C.snow, { jitter: 0.02, caps: false }); g.pop();
  g.sphere(0, top + 4.25, 0, 0.16, C.gold, { detail: 1, e: EMIT.GLOW });
  for (const [ax, az, bx, bz] of [[-1, 1, 1, 1], [1, 1, 1, -1], [1, -1, -1, -1], [-1, -1, -1, 1]]) lightsAlong(g, ax * (w / 2 + 0.05), top + 2.43, az * (w / 2 + 0.05), bx * (w / 2 + 0.05), top + 2.43, bz * (w / 2 + 0.05), 0.42, 0.16);
  // a little stack of snow bricks by the door, a hint for builders
  for (const [x, y, z] of [[1.98, 0, 1.24], [2.06, 0, 0.76], [2.03, 0.41, 1.0]]) g.box(x, y, z, 0.6, 0.42, 0.42, C.snowShade, { top: C.snow, jitter: 0.06 });
}
// Owl's Nook: a tall stack of weathered rocks with a snowy top and an owl who likes the view.
export function rockPillar(L, p) {
  const g = L.main, r = p.r, H = p.h;
  g.cyl(0, -0.6, 0, r * 0.84, r * 0.9, H + 0.6, 12, C.rockDark, { jitter: 0.05, bevel: 0 });
  cliff(g, r, -0.8, H, 17, { reach: 0.5, flare: 0.45 });
  g.cyl(0, H - 0.1, 0, r - 0.02, r + 0.08, 0.27, 20, C.snow, { jitter: 0.02 });
  // the owl, on a twig nest at the back
  g.pushT(-0.4, H + 0.12, -0.55, 0.4);
  g.torus(0, 0.06, 0, 0.36, 0.1, 10, 4, C.bark, { jitter: 0.12 });
  g.sphere(0, 0.36, 0, 0.3, '#e9e4d8', { detail: 1, sy: 1.25 });
  g.sphere(0, 0.42, 0.18, 0.2, '#fffaf0', { detail: 0, sy: 1.1, sz: 0.5 });
  for (const sx of [-0.1, 0.1]) { g.sphere(sx, 0.62, 0.24, 0.085, '#ffffff', { detail: 0 }); g.sphere(sx, 0.62, 0.31, 0.045, '#ffc93c', { detail: 0, e: EMIT.GLOW }); g.sphere(sx, 0.62, 0.345, 0.022, C.black, { detail: 0 }); }
  g.cone(0, 0.52, 0.3, 0.035, 0.08, 4, '#f0a030'); for (const sx of [-0.17, 0.17]) g.pushT(sx, 0.61, 0, 0, 0, -sx * 2).cone(0, 0, 0, 0.075, 0.24, 5, '#d8d2c4').pop();
  g.pop();
}
// Crystal Hollow's base: a broad rock shelf with icicles and boulders round its foot.
export function plinth(L, p) {
  const g = L.main, w = p.w, d = p.d, H = p.h;
  g.box(0, -1, 0, w - 0.7, H + 1, d - 0.7, C.rockDark, { jitter: 0.05, bevel: 0 });
  cliff(g, squarish(w, d), -1.2, H, 3, { reach: 0.6, flare: 0.6 });
  g.box(0, H - 0.12, 0, w + 0.1, 0.24, d + 0.1, C.snow, { round: 0.45, jitter: 0.02 });
  for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU + 0.3, rr = Math.max(w, d) * 0.64, s = 0.6 + (i % 3) * 0.25; boulder(g, Math.cos(a) * rr, 0.15, Math.sin(a) * rr, s * 1.15, s * 0.8, s, i + 2); }
  // a crystal or two poking out, so you can spot it from the river
  for (const [x, z, h] of [[w / 2 + 0.25, 1.4, 1.2], [-w / 2 - 0.25, -1.6, 0.9]]) { L.main.pushT(x, 0.1, z, 0, 0, -0.35 * Math.sign(x)); L.main.cyl(0, 0, 0, 0.18, 0.24, h, 6, '#7fe0ff', { e: EMIT.GLOW }); L.main.cone(0, h, 0, 0.18, 0.35, 6, '#c8f6ff', { e: EMIT.GLOW }); L.main.pop(); }
}
// Aurora Perch: a tall banded mesa by the lake.
export function mesa(L, p) {
  const g = L.main, r = p.r, H = p.h;
  g.cyl(0, -1, 0, r * 0.88, r * 0.95, H + 1, 14, C.rockDark, { jitter: 0.05, bevel: 0 });
  cliff(g, r, -1.2, H, 5, { reach: 0.6, flare: 0.75 });
  g.cyl(0, H - 0.1, 0, r + 0.02, r + 0.12, 0.27, 22, C.snow, { jitter: 0.02 });
  for (let i = 0; i < 6; i++) { const a = i * 1.1 + 0.4; boulder(g, Math.cos(a) * r * 1.38, 0.1, Math.sin(a) * r * 1.38, 0.9 - (i % 3) * 0.2, 0.62, 0.75, i + 9); }
  for (let i = 0; i < 26; i++) { const a = (i / 26) * TAU + 0.1, h = 0.25 + ((i * 7) % 5) * 0.09; L.ice.cyl(Math.cos(a) * (r + 0.07), H + 0.03 - h, Math.sin(a) * (r + 0.07), 0.07, 0, h, 5, C.iceLight, { jitter: 0.02 }); } // (all round the rim)
}
// rough boulders all round a cliff so it reads as rock, not a barrel (they stay within ~12% of the collider)
// What a sky-high present landed on (v0.38): a stack of giant sweets, of giant snowballs, or just a tall rock. Flat on
// top, and exactly as wide as its collider there, so steps meet it properly.
export function stack(L, p) {
  const g = L.main, r = p.r, H = p.h;
  if (p.v === 0) {
    const n = Math.round(H / 0.92), h = H / n, cols = ['#ff4d63', '#ffffff', '#3ecf82', '#ffffff', '#ffb938', '#ffffff'];
    for (let i = 0; i < n; i++) {
      const w = i === n - 1 ? 0 : ((i * 5) % 3 - 1) * 0.07, a = i * 2.4, x = Math.cos(a) * w, z = Math.sin(a) * w, y = i * h, c = cols[i % 6], c2 = i % 6 === 1 ? cols[0] : i % 6 === 3 ? cols[2] : cols[4];
      g.cyl(x, i ? y - 0.06 : -2, z, r * 0.95, r, i ? h * 0.24 + 0.06 : 2 + h * 0.24, 26, c, { jitter: 0 }); g.cyl(x, i ? y + h * 0.2 : -2.1, z, r, r, i ? h * 0.6 : 2.1 + h * 0.8, 26, c, { jitter: 0 }); g.cyl(x, y + h * 0.77, z, r, r * 0.95, h * 0.27, 26, c, { jitter: 0 });
      if (i % 2) for (let k = 0; k < 9; k++) { const q = (k / 9) * TAU + i; g.pushT(x + Math.sin(q) * (r - 0.02), y + h * 0.5, z + Math.cos(q) * (r - 0.02), q, 0, 0.5).box(0, -h * 0.3, 0, 0.22, h * 0.6, 0.07, c2, { jitter: 0, bevel: 0 }).pop(); }
    }
  } else if (p.v === 1) {
    const n = Math.max(3, Math.round(H / 2.5)), h = H / n;
    for (let i = 0; i < n; i++) { const top = i === n - 1, R = r * (1.2 - i * 0.05), a = i * 1.9; g.sphere(top ? 0 : Math.cos(a) * 0.1, i * h + h * 0.46, top ? 0 : Math.sin(a) * 0.1, R, i % 2 ? '#f3f8ff' : C.snow, { detail: 3, sy: (h * 0.66) / R, jitter: 0.012 }); }
    g.cyl(0, H - h * 0.55, 0, r * 0.98, r * 0.93, h * 0.55 - 0.1, 22, C.snowShade, { jitter: 0.02 }); g.cyl(0, -2, 0, r * 1.02, r * 1.05, 2.3, 18, C.snowShade, { jitter: 0.02 });
    for (const [a, i] of [[0.4, 1], [2.6, 0], [4.4, 1], [5.6, 0]]) { const R = r * (1.2 - i * 0.05), b = i * 1.9, last = i === n - 1; g.sphere((last ? 0 : Math.cos(b) * 0.1) + Math.cos(a) * (R - 0.05), i * h + h * 0.46, (last ? 0 : Math.sin(b) * 0.1) + Math.sin(a) * (R - 0.05), 0.2, '#2b3148', { detail: 1, jitter: 0 }); }
  } else { g.cyl(0, -1.6, 0, r * 0.86, r * 0.92, H + 1.6, 14, C.rockDark, { jitter: 0.05, bevel: 0 }); cliff(g, r, -1.8, H, Math.round(p.x) & 31, { reach: 0.5, flare: 0.6 }); }
  g.cyl(0, H - 0.12, 0, r + 0.02, r + 0.09, 0.27, 26, C.snow, { jitter: 0.015 });
  for (let i = 0; i < 14; i++) { const a = i / 14 * TAU + 0.2, h = 0.22 + ((i * 7) % 5) * 0.08; L.ice.cyl(Math.cos(a) * (r + 0.03), H + 0.0 - h, Math.sin(a) * (r + 0.03), 0.06, 0, h, 5, C.iceLight, { jitter: 0.02 }); }
}
// Starfall Plateau: a rock tower below the summit ridge, crowned with little star crystals.
export function plateau(L, p) {
  const g = L.main, r = p.r, H = p.top - p.y;
  g.cyl(0, -2.5, 0, r * 0.88, r * 0.95, H + 2.5, 14, C.rockDark, { jitter: 0.05, bevel: 0 });
  cliff(g, r, -2.6, H, 11, { reach: 0.6, flare: 1.2 });
  g.cyl(0, H - 0.1, 0, r + 0.02, r + 0.12, 0.27, 24, C.snow, { jitter: 0.02 });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + 0.5, x = Math.cos(a) * (r - 0.5), z = Math.sin(a) * (r - 0.5), h = 0.5 + (i % 3) * 0.25;
    L.main.pushT(x, H, z, a, 0.2, 0.15); L.main.cyl(0, 0, 0, 0.12, 0.16, h, 5, '#ffe9a6', { e: EMIT.GLOW }); L.main.cone(0, h, 0, 0.12, 0.25, 5, '#fff6d0', { e: EMIT.GLOW }); L.main.pop();
  }
}
// A candy-striped springboard. The bouncy top squashes when you land, so ExploreView draws it.
export function spring(L, p) {
  const g = L.main, r = p.r;
  g.cyl(0, -0.15, 0, r + 0.12, r + 0.22, 0.22, 16, C.iron, { jitter: 0.02 });
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; g.sphere(Math.sin(a) * (r + 0.24), 0.02, Math.cos(a) * (r + 0.24), 0.13, C.snow, { detail: 0, sy: 0.7 }); }
}
// An erupting snow geyser: a rocky vent with an arrow pointing where it throws you.
export function geyser(L, p) {
  const g = L.main, r = p.r;
  const yaw = Math.atan2(p.tx - p.x, p.tz - p.z) - (p.rot || 0);
  for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; g.sphere(Math.sin(a) * (r + 0.42), 0.08, Math.cos(a) * (r + 0.42), 0.36, i % 2 ? C.rock : C.rockDark, { detail: 0, sy: 0.6, noise: 0.15 }); }
  L.ice.cyl(0, -0.2, 0, r + 0.2, r + 0.35, 0.34, 18, C.iceDeep, { top: C.iceLight, jitter: 0.03 });
  g.cyl(0, 0.14, 0, r - 0.05, r - 0.05, 0.02, 18, '#e9fbff', { e: EMIT.GLOW, jitter: 0 });
  g.pushT(0, 0.18, 0, yaw);
  for (const dz of [-0.25, 0.2]) { g.pushT(0, 0, dz, 0, Math.PI / 2); g.cone(0, -0.02, 0, 0.3, 0.38, 3, '#7fd4ff', { e: EMIT.GLOW, jitter: 0 }); g.pop(); }
  g.pop();
}
// A lantern post by Aurora Lake (its flame is drawn by ExploreView, lit or dark).
export function lakeLantern(L, p) {
  const g = L.main;
  g.cyl(0, 0, 0, 0.16, 0.2, 0.25, 8, C.rockDark, { jitter: 0.05 });
  g.cyl(0, 0.2, 0, 0.07, 0.08, 1.55, 6, C.woodDark, { jitter: 0.03 });
  g.box(0, 1.72, 0, 0.42, 0.06, 0.42, C.iron, { jitter: 0 });
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) g.box(sx * 0.18, 1.76, sz * 0.18, 0.04, 0.42, 0.04, C.iron, { jitter: 0 });
  g.pushT(0, 2.18, 0, Math.PI / 4); g.cone(0, 0, 0, 0.34, 0.26, 4, C.iron, { jitter: 0 }); g.cone(0, 0.04, 0, 0.3, 0.22, 4, C.snow, { jitter: 0, caps: false }); g.pop();
  g.pushT(0, 2.46, 0, 0, Math.PI / 2); g.torus(0, 0, 0, 0.06, 0.02, 10, 5, C.iron, { jitter: 0 }); g.pop();
}

// ---------- Bramblebeard Lumber Camp (v0.24) ----------
// A log: a cylinder lying along local x, with pale cut ends.
function log(g, x, y, z, len, r, rot = 0, col = C.bark) {
  g.pushT(x, y, z, rot, 0, Math.PI / 2);
  g.cyl(0, -len / 2, 0, r, r, len, 9, col, { jitter: 0.06, top: '#d8b07a' });
  g.pop();
}
// Big Bjorn's cabin: walls of stacked logs (their ends poking out at the corners), a red door, warm windows,
// a stone chimney (WorldView adds its smoke) and a deep snowy roof, with snow drifted up one side.
export function logCabin(L, p) {
  const g = L.main, w = p.w, d = p.d, H = p.wallH, R = p.roofH, lr = 0.17;
  g.box(0, -0.6, 0, w + 0.3, 0.75, d + 0.3, C.stone, { top: C.snowShade });
  for (let k = 0, y = 0.15 + lr; y < H; k++, y += lr * 1.85) {
    const c = k % 2 ? '#7a5234' : '#6b4630';
    for (const sz of [-1, 1]) log(g, 0, y, sz * (d / 2 - lr), w + 0.55, lr, 0, c);
    for (const sx of [-1, 1]) { g.pushT(sx * (w / 2 - lr), y + lr * 0.9, 0, Math.PI / 2); log(g, 0, 0, 0, d + 0.55, lr, 0, k % 2 ? '#6b4630' : '#7a5234'); g.pop(); }
  }
  g.box(0, 0.3, 0, w - 0.5, H - 0.3, d - 0.5, '#5a3a24', { jitter: 0, bevel: 0 }); // (the inside: no gaps between logs)
  const fz = d / 2;
  g.box(0, 0.3, fz + 0.02, 1.2, 2.15, 0.12, '#3d2a1c', { jitter: 0 });
  g.box(0, 0.3, fz + 0.08, 1.0, 2.0, 0.1, C.red, { jitter: 0.02 });
  for (const y of [0.75, 1.6]) g.box(0, y, fz + 0.14, 0.95, 0.08, 0.04, '#3a3f4f', { jitter: 0 });
  g.sphere(0.34, 1.25, fz + 0.18, 0.06, C.gold, { detail: 0 });
  // an axe hung over the door, and antlers
  for (const x of [-0.35, 0.3]) g.box(x, 2.5 - x * 0.15, fz + 0.1, 0.06, 0.08, 0.2, C.iron, { jitter: 0 }); // (on two pegs)
  g.pushT(0, 2.6, fz + 0.24, 0, 0, Math.PI / 2 - 0.15); g.cyl(0, -0.55, 0, 0.04, 0.04, 1.1, 6, C.woodLight, { jitter: 0 }); g.pop();
  g.pushT(0.5, 2.66, fz + 0.24, 0, 0, -0.15); g.box(0, -0.12, 0, 0.32, 0.24, 0.05, '#aab4c4', { jitter: 0 }); g.pop();
  for (const sx of [-1, 1]) { const x = sx * (w * 0.3); g.box(x, 1.05, fz + 0.03, 1.0, 0.95, 0.1, '#3d2a1c', { jitter: 0 }); glassPane(g, x, 1.1, fz + 0.09, 0.82, 0.8, 1); g.box(x, 1.5, fz + 0.12, 0.84, 0.05, 0.04, '#3d2a1c', { jitter: 0, bevel: 0 }); g.box(x, 1.08, fz + 0.12, 0.05, 0.82, 0.04, '#3d2a1c', { jitter: 0, bevel: 0 }); }
  // roof: dark shingles under a fat layer of snow, icicles along the eaves
  g.roof(0, H, 0, w + 0.8, d + 0.9, R, '#4a3328', { side: '#6b4630' });
  g.roof(0, H + 0.18, 0, w + 0.62, d + 1.08, R + 0.12, C.snow, { side: C.snowShade });
  icicles(g, -w / 2, w / 2, H + 0.02, fz + 0.5, 3);
  icicles(g, -w / 2, w / 2, H + 0.02, -fz - 0.5, 7);
  const cx = -w * 0.26, cz = -d * 0.15;
  for (let i = 0; i < 6; i++) g.box(cx, H + R * 0.3 + i * (R * 0.85 + 0.5) / 6, cz, 0.85 - (i % 2) * 0.06, (R * 0.85 + 0.5) / 6 + 0.02, 0.85 - ((i + 1) % 2) * 0.06, i % 2 ? C.stone : '#8a93a8', { jitter: 0.06 });
  snowCap(g, cx, H + R * 1.15 + 0.5, cz, 0.95, 0.95, 0.16);
  // a lantern by the door and a stack of firewood on the porch
  g.cyl(w * 0.42, -0.2, fz + 0.4, 0.035, 0.045, 2.4, 6, C.iron, { jitter: 0 });
  g.sphere(w * 0.42, 2.28, fz + 0.4, 0.13, '#ffd68a', { detail: 1, e: EMIT.GLOW });
  for (const x of [-0.25, 0.25]) { g.box(-w * 0.38 + x, 0.43, fz + 0.5, 0.09, 0.09, 0.85, C.woodDark, { jitter: 0 }); pole(g, -w * 0.38 + x, 0.07, fz + 0.12, -w * 0.38 + x, 0.46, fz + 0.72, 0.045, 0.045, 6, C.woodDark, { jitter: 0 }); } // (a bracket shelf for the firewood: the hill drops away under it)
  for (let i = 0; i < 6; i++) log(g, -w * 0.38, 0.63 + Math.floor(i / 3) * 0.2, fz + 0.26 + (i % 3) * 0.23 + Math.floor(i / 3) * 0.115 - (i === 5 ? 0.345 : 0), 0.7, 0.12, 0, i % 2 ? C.bark : '#7a5234');
}
// a stack of logs with snow on top
export function logPile(L, p) {
  const g = L.main, len = p.len || 3;
  const rows = [[-0.39, 0.17], [0, 0.17], [0.39, 0.17], [-0.195, 0.505], [0.195, 0.505], [0, 0.84]];
  rows.forEach(([z, y], i) => log(g, 0, y, z, len - (i % 2) * 0.2, 0.2, 0, i % 3 ? C.bark : '#7a5234'));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.cyl(sx * (len / 2 - 0.3), -0.3, sz * 0.64, 0.06, 0.07, 1.2, 6, C.woodDark, { jitter: 0 });
  g.sphere(0, 0.98, 0, 0.5, C.snow, { detail: 2, sx: len * 0.9, sy: 0.3, sz: 0.62, jitter: 0.02 });
}
// a sawhorse with a log on it and a big two-handled saw leaning against it
export function sawhorse(L, p) {
  const g = L.main;
  for (const sx of [-0.8, 0.8]) for (const sz of [-1, 1]) g.pushT(sx, -0.1, sz * 0.4, 0, -sz * 0.34).box(0, 0, 0, 0.1, 1.15, 0.1, C.woodLight, { jitter: 0.04 }).pop();
  g.box(0, 0.9, 0, 2.0, 0.1, 0.14, C.wood, { jitter: 0.03 });
  log(g, 0, 1.17, 0, 2.2, 0.2, 0, C.bark);
  g.sphere(0, 1.36, 0, 0.24, C.snow, { detail: 2, sx: 4, sy: 0.32, sz: 0.75, jitter: 0.02 });
  g.pushT(0.3, -0.05, 0.46, 0, -0.25); g.box(0, 0, 0, 1.4, 0.32, 0.02, '#b8c0cc', { jitter: 0 }); for (const sx of [-0.75, 0.75]) g.box(sx, 0.05, 0, 0.12, 0.3, 0.06, C.wood, { jitter: 0 }); g.pop();
}
// the chopping block: a big round stump, an axe stuck in the top, chips of wood in the snow
export function chopBlock(L, p) {
  const g = L.main;
  g.cyl(0, 0, 0, 0.44, 0.5, 0.7, 12, C.bark, { top: '#d8b07a', jitter: 0.05 });
  for (let i = 0; i < 4; i++) { const a = i * 1.6; g.cyl(Math.cos(a) * 0.46, 0, Math.sin(a) * 0.46, 0.09, 0.14, 0.18, 5, C.bark, { jitter: 0 }); }
  g.pushT(0.05, 0.72, 0, 0, 0, 0.5); g.cyl(0, 0, 0, 0.04, 0.045, 0.85, 6, C.woodLight, { jitter: 0 }); g.pop();
  g.pushT(0.02, 0.7, 0, 0, 0, 0.5); g.box(-0.02, -0.02, 0, 0.16, 0.2, 0.32, '#aab4c4', { jitter: 0 }); g.box(-0.02, 0.06, 0, 0.12, 0.1, 0.12, C.iron, { jitter: 0 }); g.pop();
  for (let i = 0; i < 7; i++) { const a = i * 0.9 + 0.3, r = 0.7 + (i % 3) * 0.2; g.box(Math.cos(a) * r, -0.012, Math.sin(a) * r, 0.16, 0.035, 0.08, '#c8925f', { jitter: 0.05, bevel: 0 }); }
}
// where Bjorn and Thunderpaw arm-wrestle every evening: a wide stump table, two log stools (one much bigger)
export function armStump(L, p) {
  const g = L.main;
  g.cyl(0, -0.3, 0, 0.58, 0.68, 1.12, 14, C.bark, { top: '#d8b07a', jitter: 0.05 });
  g.cyl(0, 0.82, 0, 0.5, 0.5, 0.01, 14, '#c49058', { jitter: 0, bevel: 0 });
  g.cyl(0, -0.3, -1.1, 0.26, 0.29, 0.78, 9, C.bark, { top: '#d8b07a' });
  g.cyl(0, -0.35, 1.45, 0.6, 0.68, 0.97, 12, C.bark, { top: '#d8b07a' });
  g.sphere(0, 0.84, 0, 0.18, C.snow, { detail: 1, sx: 1.8, sy: 0.25, sz: 1.2, jitter: 0.02 });
}
// Maple's log sled: two long runners curling up at the front, posts, a deck, five logs held by stakes and a chain, and
// a bar across the front that her traces are hitched to (Maple herself: assets/procedural/moose.js)
export function logSled(L, p) {
  const g = L.main, iron = '#7d899c';
  for (const sx of [-0.6, 0.6]) {
    g.box(sx, 0, -0.15, 0.12, 0.1, 3.1, iron, { jitter: 0 });
    const c = [[0.05, 1.4], [0.09, 1.62], [0.22, 1.79], [0.4, 1.86], [0.56, 1.8]]; for (let i = 0; i < 4; i++) pole(g, sx, c[i][0], c[i][1], sx, c[i + 1][0], c[i + 1][1], 0.06, 0.06, 7, iron, { jitter: 0, bevel: 0 });
    for (const z of [-1.2, 0, 1.2]) g.box(sx, 0.07, z, 0.12, 0.33, 0.12, C.woodDark, { jitter: 0 });
  }
  pole(g, -0.66, 0.54, 1.8, 0.66, 0.54, 1.8, 0.05, 0.05, 8, C.wood); // (the hitching bar)
  for (const z of [-1.2, 0, 1.2]) g.box(0, 0.3, z, 1.5, 0.1, 0.16, C.woodDark, { jitter: 0 });
  g.box(0, 0.38, 0, 1.45, 0.09, 3.0, C.wood, { jitter: 0.03 });
  [[-0.41, 0.645], [0, 0.645], [0.41, 0.645], [-0.205, 0.99], [0.205, 0.99]].forEach(([x, y], i) => log(g, x, y, 0, 2.75 - (i % 2) * 0.22, 0.205, Math.PI / 2, i % 2 ? '#7a5234' : C.bark));
  for (const sx of [-1, 1]) for (const z of [-1.0, 1.0]) pole(g, sx * 0.67, 0.36, z, sx * 0.62, 1.0, z, 0.05, 0.045, 6, C.woodLight);
  for (const z of [-0.85, 0.85]) for (const [a, b] of [[[-0.62, 0.9], [-0.4, 1.12]], [[-0.4, 1.12], [-0.2, 1.21]], [[-0.2, 1.21], [0.2, 1.21]], [[0.2, 1.21], [0.4, 1.12]], [[0.4, 1.12], [0.62, 0.9]]]) pole(g, a[0], a[1], z, b[0], b[1], z, 0.022, 0.022, 5, '#c8a060', { jitter: 0 }); // (roped down)
  g.sphere(0, 1.17, -0.1, 0.3, C.snow, { detail: 2, sx: 1.15, sy: 0.36, sz: 3.6, jitter: 0.02 });
}
// a yeti footprint the size of a sled, pressed into the snow: a deep heel-and-ball oval and four toes
export function yetiPrint(L, p) {
  const g = L.main, sh = '#c4d3ea', sh2 = '#b3c5e2', s = p.side || 1;
  g.pushT(0, 0.025, 0, 0, 0, 0);
  g.cyl(0, 0, -0.1, 0.55, 0.55, 0.012, 14, sh, { jitter: 0, bevel: 0, caps: true, top: sh });
  g.cyl(0, 0.004, 0.45, 0.5, 0.5, 0.012, 14, sh, { jitter: 0, bevel: 0, top: sh });
  g.cyl(0, 0.008, 0.2, 0.42, 0.42, 0.012, 12, sh2, { jitter: 0, bevel: 0, top: sh2 });
  for (let k = 0; k < 4; k++) { const x = (k - 1.5) * 0.24 * s, z = 1.0 + Math.cos((k - 1.5) * 0.7) * 0.12; g.cyl(x, 0.006, z, 0.13, 0.13, 0.012, 8, sh2, { jitter: 0, bevel: 0, top: sh2 }); }
  // a ridge of pushed-up snow round the edge
  for (let k = 0; k < 10; k++) { const a = (k / 10) * TAU; g.sphere(Math.cos(a) * 0.6, 0.0, 0.2 + Math.sin(a) * 1.0, 0.17, C.snow, { detail: 0, sy: 0.45, jitter: 0.02 }); }
  g.pop();
}
// The mouth of Thunderpaw's Hollow: a great arch of rock set into the hillside, icicles along its brow, steam
// curling out (ExploreView-style puffs come from DelveView), and a dark, warm-looking way in. Faces local +z;
// y is the threshold you step in from.
export function caveMouth(L, p) {
  const g = L.main, cv = L.cave, rock = C.rock, rockD = C.rockDark, rockL = C.rockLight;
  for (const s of [-1, 1]) {
    for (let k = 0; k < 4; k++) g.sphere(s * (2.2 + k * 0.15), -0.4 + k * 1.2, -0.4 - k * 0.15, 1.1 - k * 0.12, k % 2 ? rockD : rock, { detail: 1, sx: 0.85, sy: 0.9, sz: 1.2, noise: 0.18, jitter: 0.06 });
    g.sphere(s * 3.2, -0.6, -1.4, 1.3, rockD, { detail: 1, sy: 1.4, noise: 0.2, jitter: 0.06 });
  }
  // the brow of the arch, snowy on top
  g.sphere(0, 4.3, -0.7, 1.4, rock, { detail: 2, sx: 2.3, sy: 0.75, sz: 1.2, noise: 0.15, jitter: 0.05 });
  g.sphere(0, 4.85, -0.8, 1.2, C.snow, { detail: 1, sx: 2.4, sy: 0.4, sz: 1.2, jitter: 0.02 });
  for (const s of [-1, 1]) g.sphere(s * 1.6, 3.7, -0.5, 0.9, rockL, { detail: 1, noise: 0.18, jitter: 0.05 });
  for (let k = 0; k < 9; k++) { const x = -1.6 + k * 0.4, h = 0.35 + ((k * 7) % 5) * 0.12; g.cyl(x, 3.55 - h, 0.15 + (k % 2) * 0.1, 0.07, 0, h, 5, C.iceLight, { jitter: 0.02 }); }
  // the way in: a dark tunnel going back into the hill, a soft warm glow deep inside
  cv.sphere(0, 1.2, -2.2, 1.9, '#2a2f44', { detail: 2, sx: 1.05, sy: 1.25, sz: 1.6, jitter: 0.04 });
  g.box(0, 0.3, -2.6, 2.4, 2.6, 0.2, '#3a2418', { jitter: 0, bevel: 0 });
  g.sphere(0, 1.0, -2.45, 0.6, '#ffb070', { detail: 1, sx: 1.4, sy: 1.1, sz: 0.3, e: EMIT.SOFT, jitter: 0 });
  // a trodden path of snow up to the threshold, and a big print right at it
  g.sphere(0, -0.15, 1.2, 1.3, C.snowShade, { detail: 1, sx: 1.1, sy: 0.18, sz: 1.6, jitter: 0.02 });
}

export const BUILDERS = {
  cottage, cabin: cottage, gingerHouse, workshop, pine, rock, crystal, lamp, fence, stand, board, bench, presentPile, campfire,
  snowman: snowmanDeco, target, sign, hut, tent, flagBase, telescope, liftTower, liftStation, conveyor, machine, balustrade, lookout, zipEnd, banner, teamCircle,
  stack, wall, tower, keep, rampP, gate, bastion, pad, pillar, barrier, fort, bridge, treehouse, cave, waterfall, kicker, rink, candyCane, lollipop,
  bank, drift, lump, burrow, tuft, pebbles,
  belfry, rockPillar, plinth, mesa, plateau, spring, geyser, lakeLantern,
  stables, hay, oven, // the Stables and Cupid's oven (stables.js)
  logCabin, logPile, sawhorse, chopBlock, armStump, logSled, yetiPrint, caveMouth,
  igloo, confiscated, iceBoat, raceFlag, feast, whooshHole,
};
