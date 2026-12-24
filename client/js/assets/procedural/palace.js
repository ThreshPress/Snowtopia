// Visuals for the Frost Palace (v0.34, chapter 5; layout in shared/world/palace.js). Built in the palace's own
// coordinates, like the other delves. Jack has been getting it ready for company for a hundred winters: pale ice and
// silver, tall windows full of northern lights, a ballroom, a table laid for a hundred, and a theatre of a throne
// room with rows of seats nobody has ever sat in.
//   main: walls, floors, furniture   ice: packed ice   glow: unlit (lamps, windows)   sky: the outside of the palace,
//   the sea and the floes, only drawn while you're out on the steps
import { GB, GQ, EMIT } from '../../engine/geometry.js';
import { hexToRgb } from '../../engine/math3d.js';
import { C } from '../palette.js';
import { SURF, mixc, sstep, blob, latheS, tube } from './sculpt.js';
import { pole, cord, lightsAlong } from './props.js';
import { cliff, squarish, boulder, hsh } from './rocks.js';
import { RIG_BUILDERS } from './characters.js';
import { DOOR_H, roomOf, roomY, roomTop } from '../../../../shared/world/delves.js';
import { PALACE_Y, GIANT, FEAST } from '../../../../shared/world/palace.js';

const TAU = Math.PI * 2, WALL = 0.5, J0 = { jitter: 0 }, F0 = { jitter: 0, bevel: 0 };
const PALE = '#dcebf7', PALER = '#eef6fc', BLUE = '#8fb8e0', DEEP = '#4f78b8', NAVY = '#2c4680', SILVER = '#c3cfdf', GOLD = '#f0c050', VELVET = '#3a4fa8', VELVETD = '#2b3a80', RUG = '#b83a56';
const PARTY = ['#e8364f', '#2fa45a', '#3d9bff', '#ffc93c', '#b56bff', '#ff8c2b', '#ff5c8a'];
const mixHex = (a, b, t) => '#' + mixc(a, b, t).map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('');

// ------------------------------------------------------------------ pieces of palace
// a slim column (a half column against a wall is the same thing, half buried)
function column(g, x, y, z, h, r = 0.3, col = PALER) {
  const n = GQ.bevel ? 12 : 8;
  g.cyl(x, y, z, r * 1.3, r * 1.45, 0.28, n, SILVER, J0); g.cyl(x, y + 0.26, z, r * 0.86, r, h - 0.7, n, col, { jitter: 0.02, bevel: 0 });
  g.cyl(x, y + h - 0.5, z, r * 1.35, r * 0.88, 0.32, n, SILVER, J0); g.box(x, y + h - 0.2, z, r * 3, 0.22, r * 3, PALER, J0);
}
// a tall window with a pointed top, full of the northern lights (face: which way it looks, as a yaw)
function lights(L, x, y, z, w, h, face, seed) {
  const g = L.main; g.pushT(x, y, z, face); L.glow.pushT(x, y, z, face);
  const n = 7, cols = [[0.10, 0.16, 0.42], [0.13, 0.3, 0.58], [0.16, 0.56, 0.62], [0.24, 0.78, 0.6], [0.32, 0.55, 0.78], [0.36, 0.32, 0.72], [0.2, 0.2, 0.5]], hw = w / 2, body = h * 0.72;
  for (let i = 0; i < n; i++) { // (bands of colour that wave from side to side)
    const y0 = (i / n) * body, y1 = ((i + 1) / n) * body, a = cols[(i + seed) % 7], b = cols[(i + seed + 1) % 7];
    for (let k = 0; k < 2; k++) L.glow.quad([k ? 0 : -hw, y0, 0.02], [k ? hw : 0, y0, 0.02], [k ? hw : 0, y1, 0.02], [k ? 0 : -hw, y1, 0.02], a.map((v, q) => (v * (k ? 0.75 : 1) + b[q] * (k ? 0.35 : 0.1)) * 0.95), 0);
  }
  const top = cols[(n + seed) % 7]; L.glow.tri([-hw, body, 0.02], [hw, body, 0.02], [0, h, 0.02], top, 0);
  // the frame: two posts, the arch, bars, a sill with snow on it
  for (const s of [-1, 1]) { g.box(s * hw, -0.05, 0.03, 0.14, body + 0.08, 0.16, SILVER, J0); pole(g, s * hw, body, 0.04, 0, h + 0.02, 0.04, 0.08, 0.08, 6, SILVER, F0); }
  g.box(0, 0, 0.05, 0.06, h - 0.1, 0.06, SILVER, F0); for (const q of [0.33, 0.66, 1]) g.box(0, body * q - 0.03, 0.05, w, 0.06, 0.06, SILVER, F0);
  g.box(0, -0.2, 0.12, w + 0.35, 0.18, 0.36, PALER, J0);
  g.pop(); L.glow.pop();
}
// a chandelier: a silver hoop on three chains with candles that never go out
function chandelier(L, x, top, z, y, r = 1.3, n = 8) {
  const g = L.main; g.cyl(x, y + 1.1, z, 0.03, 0.03, top - y - 1.1, 5, SILVER, F0); g.sphere(x, y + 1.1, z, 0.14, GOLD, { detail: 1, jitter: 0 });
  g.torus(x, y, z, r, 0.06, 22, 6, SILVER, J0); for (let k = 0; k < 3; k++) { const a = (k / 3) * TAU; pole(g, x, y + 1.1, z, x + Math.sin(a) * r, y, z + Math.cos(a) * r, 0.022, 0.022, 4, SILVER, F0); }
  for (let k = 0; k < n; k++) {
    const a = (k / n) * TAU, cx = x + Math.sin(a) * r, cz = z + Math.cos(a) * r; g.cyl(cx, y + 0.02, cz, 0.06, 0.06, 0.22, 6, '#fff6e2', F0); L.glow.sphere(cx, y + 0.32, cz, 0.075, [1, 0.84, 0.5], { detail: 1, sy: 1.6, jitter: 0 });
    g.cone(cx, y - 0.34, cz, 0.05, -0.001, 5, C.iceLight, F0); g.pushT(cx, y - 0.02, cz, 0, Math.PI).cone(0, 0, 0, 0.05, 0.34, 5, '#d8effc', F0).pop();
  }
}
// a six-pointed snowflake lying in the xy plane, facing +z
export function flake(g, r, th, col, e = 0) {
  for (let k = 0; k < 3; k++) { g.pushT(0, 0, 0, 0, 0, (k * Math.PI) / 3).box(0, -r, 0, th, r * 2, th * 0.6, col, { ...F0, e }).pop(); }
  for (let k = 0; k < 6; k++) for (const s of [-1, 1]) { const a = (k * Math.PI) / 3; g.pushT(Math.sin(a) * r * 0.58, Math.cos(a) * r * 0.58, 0, 0, 0, -a + s * 0.85).box(0, 0, 0, th * 0.8, r * 0.36, th * 0.6, col, { ...F0, e }).pop(); }
}

// floors, walls, ceilings and doorways of every room with a roof
const LOOK = { mirrors: { wall: '#d3e3f2', low: '#9dbfe2', step: 4.67, win: [2.0, 4.6, 1.7] }, waltz: { wall: '#dbe3f4', low: '#a5b6e0', step: 5, win: [2.5, 6.8, 1.7] }, table: { wall: '#e6e2ee', low: '#b9a9d2', step: 5.5, win: [1.7, 3.5, 1.9] }, throne: { wall: '#ece6ee', low: '#8a8fd0', step: 6, win: [2.4, 8.5, 5.2] } };
function shells(P, W, D, only) {
  D.rooms.forEach((r, i) => {
    if (r.open || (only && only !== 'walls' && only !== r.id)) return; const L = P[r.id]; let g = L.main;
    const K = LOOK[r.id], y = roomY(r), top = roomTop(r), h = r.h, w = r.x1 - r.x0, d = r.z1 - r.z0, cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2;
    if (only !== 'walls') {
    // polished tiles, dark and light, a little frostier along the edges
    const nx = Math.round(w / 2), nz = Math.round(d / 2), tw = w / nx, td = d / nz;
    for (let a = 0; a < nx; a++) for (let b = 0; b < nz; b++) { const x = r.x0 + (a + 0.5) * tw, z = r.z0 + (b + 0.5) * td, e = Math.min(x - r.x0, r.x1 - x) < 2 ? 0.35 : 0; g.quad(...[[x - tw / 2, y, z + td / 2], [x + tw / 2, y, z + td / 2], [x + tw / 2, y, z - td / 2], [x - tw / 2, y, z - td / 2]], mixc((a + b) % 2 ? '#b9d2ee' : '#eaf3fb', '#f6fbff', e + hsh(a, b) * 0.12)); }
    // the ceiling, with ribs that run up from the columns and meet in the middle
    g.box(cx, top - 0.3, cz, w + 0.02, 0.6, d + 0.02, mixHex(K.low, NAVY, 0.25), F0);
    const bays = Math.max(2, Math.round(d / K.step)), bay = d / bays;
    for (let b = 0; b <= bays; b++) {
      const z = Math.max(r.z0 + 0.18, Math.min(r.z1 - 0.18, r.z0 + b * bay)), spring = y + h * 0.62, n = GQ.bevel ? 7 : 4;
      for (const s of [-1, 1]) for (let k = 0; k < n; k++) { const P = (q) => { const t = q / n; return [cx + s * (w / 2 - 0.12) * (1 - t), spring + (top - 0.35 - spring) * Math.sin(t * Math.PI / 2)]; }, [x0, y0] = P(k), [x1, y1] = P(k + 1); pole(g, x0, y0, z, x1, y1, z, 0.13, 0.13, 6, PALER, F0); }
    }
    pole(g, cx, top - 0.36, r.z0, cx, top - 0.36, r.z1, 0.16, 0.16, 6, SILVER, F0);
    for (const s of [-1, 1]) {
      const x = s < 0 ? r.x0 - WALL / 2 : r.x1 + WALL / 2, fx = s < 0 ? r.x0 : r.x1;
      g.box(x, y - 0.4, cz, WALL, h + 0.4, d + 0.02, K.wall, F0);
      g.box(fx - s * 0.05, y, cz, 0.1, 1.15, d, K.low, F0); g.box(fx - s * 0.09, y + 1.12, cz, 0.16, 0.12, d, SILVER, F0); g.box(fx - s * 0.08, y, cz, 0.14, 0.24, d, SILVER, F0);
      for (let b = 0; b <= bays; b++) column(g, fx - s * 0.1, y, Math.max(r.z0 + 0.45, Math.min(r.z1 - 0.45, r.z0 + b * bay)), h * 0.62 + 0.1, 0.27);
      for (let b = 0; b < bays; b++) { const z = r.z0 + (b + 0.5) * bay; lights(L, fx - s * 0.01, y + K.win[2], z, K.win[0], K.win[1], s < 0 ? Math.PI / 2 : -Math.PI / 2, b * 2 + (s > 0 ? 3 : 0)); }
    }
    if (i === D.rooms.length - 1) L.main.box(cx, y - 0.4, r.z1 + WALL / 2, w + WALL * 2, h + 0.4, WALL, K.wall, F0);
    if (only) return; }
    // the wall you came in through (seen from both sides, so it's kept with the walls: PalaceView): a doorway with columns, a pointed arch and a snowflake over it
    const p = D.rooms[i - 1], z = r.z0, hw = r.door / 2, X = Math.max(r.x1, p.open ? 0 : p.x1) + WALL, H = Math.max(top, p.open ? 0 : roomTop(p)); g = W;
    for (const s of [-1, 1]) g.box(s * (hw + (X - hw) / 2), y - 0.4, z, X - hw, H - y + 0.4, WALL, K.wall, F0);
    g.box(0, y + DOOR_H, z, r.door, H - y - DOOR_H, WALL, K.wall, F0);
    for (const f of p.open ? [1] : [-1, 1]) {
      for (const s of [-1, 1]) { column(g, s * (hw + 0.22), y, z + f * 0.3, DOOR_H + 0.25, 0.22, PALER); pole(g, s * (hw + 0.24), y + DOOR_H + 0.2, z + f * 0.36, 0, y + DOOR_H + 1.55, z + f * 0.36, 0.12, 0.1, 7, SILVER, F0); }
      g.box(0, y + DOOR_H - 0.02, z + f * 0.31, r.door + 0.9, 0.26, 0.2, SILVER, J0); g.pushT(0, y + DOOR_H + 0.78, z + f * 0.272, f > 0 ? 0 : Math.PI); flake(g, 0.42, 0.09, GOLD); g.pop();
    }
  });
}

// ------------------------------------------------------------------ the front steps, and the palace from outside
export function sleighRuts(g) { for (const s of [-1, 1]) g.box(-6.4 + s * 0.62, 0.0, 3.4, 0.14, 0.03, 6.4, '#cfdeee', F0); }
function lampPost(L, x, y, z) {
  const g = L.main; g.cyl(x, y, z, 0.2, 0.26, 0.2, 10, SILVER, J0); g.cyl(x, y + 0.15, z, 0.06, 0.08, 2.5, 8, SILVER, F0); g.cyl(x, y + 2.6, z, 0.2, 0.12, 0.12, 8, SILVER, J0);
  L.glow.sphere(x, y + 2.95, z, 0.24, [1, 0.85, 0.55], { detail: 2, sy: 1.2, jitter: 0 }); for (let k = 0; k < 4; k++) { const a = (k / 4) * TAU + 0.785; pole(g, x + Math.sin(a) * 0.17, y + 2.7, z + Math.cos(a) * 0.17, x + Math.sin(a) * 0.21, y + 3.25, z + Math.cos(a) * 0.21, 0.018, 0.018, 4, SILVER, F0); }
  g.cone(x, y + 3.22, z, 0.32, 0.4, 8, SILVER, J0); g.sphere(x, y + 3.62, z, 0.06, GOLD, { detail: 1, jitter: 0 });
}
// a swan carved in ice, on a plinth
export function swan(g, x, y, z, yaw) {
  g.pushT(x, y, z, yaw); g.box(0, 0, 0, 1.5, 0.75, 2.1, PALER, J0); g.box(0, 0.72, 0, 1.7, 0.14, 2.3, SILVER, J0); g.pushT(0, 0.36, 1.06); flake(g, 0.28, 0.05, BLUE); g.pop(); g.pop();
}
export function swanBird() { // (sculpted: it needs the glossy material)
  const g = new GB(), ice = (d) => mixc('#bfe2f8', '#f4fbff', 0.5 + 0.5 * d[1]), o = { e: SURF.GLOSS };
  blob(g, { c: [0, 0.38, -0.05], r: [0.42, 0.36, 0.78], seg: 26, rings: 16, col: ice, ...o, push: (d) => 1 + 0.25 * Math.max(0, -d[2]) * Math.max(0, d[1]) });
  tube(g, [[0, 0.45, 0.5], [0, 0.85, 0.82], [0, 1.25, 0.62], [0, 1.55, 0.42], [0, 1.78, 0.56], [0, 1.74, 0.76]], (t) => 0.16 - 0.07 * t, { seg: 14, sub: 5, col: '#eaf6fe', ...o });
  blob(g, { c: [0, 1.75, 0.78], r: [0.11, 0.105, 0.15], seg: 16, rings: 12, col: '#eaf6fe', ...o }); tube(g, [[0, 1.73, 0.88], [0, 1.69, 1.04]], (t) => 0.055 * (1 - t * 0.6), { seg: 10, col: '#7fb4e4', ...o, caps: 'end' });
  for (const s of [-1, 1]) { blob(g, { c: [s * 0.085, 1.79, 0.85], r: 0.02, seg: 8, rings: 6, col: NAVY, ...o }); for (let k = 0; k < 3; k++) { g.pushT(s * (0.34 + k * 0.03), 0.52 + k * 0.12, -0.2 - k * 0.14, 0, -0.45 - k * 0.12, -s * 0.24); blob(g, { r: [0.07, 0.24 - k * 0.03, 0.62 - k * 0.1], seg: 16, rings: 10, col: ice, ...o }); g.pop(); } }
  return g;
}
function steps(L, D) {
  const g = L.main, r = D.rooms[0], y = PALACE_Y;
  // snow on a slab of ice; the steps up; the terrace before the doors
  g.box(0, -1.2, 5.5, 22.6, 1.2, 11.1, C.snow, { jitter: 0.02, round: 0.3 }); sleighRuts(g);
  for (let k = 0; k < 12; k++) { const z = 11 + (k + 0.5) * (7 / 12), h = ((k + 0.5) / 12) * y; g.box(0, -1.2, z, 13, 1.2 + h, 7 / 12 + 0.02, k % 2 ? '#e4eefa' : '#d4e4f4', { jitter: 0.01, bevel: 0 }); g.box(0, h - 0.02, z, 4.2, 0.035, 7 / 12 + 0.02, RUG, F0); }
  for (const s of [-1, 1]) { // (snowy banks either side of the steps, which you walk up just the same)
    const P = [[s * 6.5, 0, 11], [s * 11.3, 0, 11], [s * 11.3, y, 18], [s * 6.5, y, 18]]; if (s > 0) P.reverse(); g.quad(...P.reverse(), hexToRgb(C.snow));
    g.box(s * 11.3, -1.2, 14.5, 0.05, 1.3, 7, C.snow, F0); g.tri(...(s < 0 ? [[-11.3, 0, 11], [-11.3, 0, 18], [-11.3, y, 18]] : [[11.3, 0, 11], [11.3, y, 18], [11.3, 0, 18]]), hexToRgb('#dfe9f5'));
    pole(g, s * 6.5, 0.95, 11, s * 6.5, y + 0.95, 18, 0.1, 0.1, 8, SILVER, F0); for (let k = 0; k <= 6; k++) { const z = 11 + k * (7 / 6), h = (k / 6) * y; g.cyl(s * 6.5, h - 0.05, z, 0.07, 0.09, 1.0, 8, PALER, F0); }
    lampPost(L, s * 6.5, 0, 10.4); lampPost(L, s * 6.5, y, 18.8);
  }
  g.box(0, -1.2, 22.1, 22.6, y + 1.2, 8.2, '#e6f0fa', { jitter: 0.01, bevel: 0 }); g.box(0, y - 0.01, 21.9, 4.2, 0.035, 7.8, RUG, F0); for (const s of [-1, 1]) g.box(s * 2.18, y - 0.01, 21.9, 0.16, 0.045, 7.8, GOLD, F0);
  for (const [x, z, rr] of [[-9.6, 8.6, 1.3], [9.4, 3, 1.5], [9.8, 9, 1.0], [-10, 0.9, 1.1], [3, 0.6, 0.9]]) g.sphere(x, -0.05, z, rr, C.snow, { detail: 2, sy: 0.42, cut: 0, jitter: 0.02 });
  swan(g, -8.8, y, 21.8, 0.35 + Math.PI); swan(g, 8.8, y, 21.8, -0.35 + Math.PI);
}
// spires, towers, walls and windows (still mostly dark: nobody's home but Jack), the sea and the floes
function spire(g, x, y, z, r, h, cone, win = 0) {
  const n = 12; g.cyl(x, y, z, r * 0.92, r, h, n, '#a9c6e6', { jitter: 0.03, bevel: 0 }); g.cyl(x, y + h - 0.5, z, r * 1.22, r * 0.95, 0.9, n, '#dbe9f6', F0); g.cone(x, y + h + 0.38, z, r * 1.24, cone, n, '#5f86c4', { jitter: 0.03 });
  g.cone(x, y + h + 0.38 + cone * 0.55, z, r * 0.62, cone * 0.5, n, '#eef6fd', F0); pole(g, x, y + h + cone, z, x, y + h + cone + r * 1.3, z, 0.07, 0.04, 5, GOLD, F0); g.sphere(x, y + h + cone + r * 1.3, z, 0.22, GOLD, { detail: 1, jitter: 0, e: EMIT.GLOW });
  for (let k = 0; k < win; k++) { const a = Math.PI + (k % 3 - 1) * 0.6, yy = y + h * (0.35 + 0.2 * (k % 3)), rr = r * 0.94; g.pushT(x + Math.sin(a) * rr, yy, z + Math.cos(a) * rr, a).box(0, 0, 0, 0.55, 1.6, 0.1, k % 4 === 1 ? '#e08a2c' : '#3f7fe0', { ...F0, e: EMIT.GLOW }).pop(); }
}
export function outside(g, far) {
  const y = PALACE_Y, z = 26;
  // the front: a wide wall with the doorway in it, buttresses, a rose window
  for (const s of [-1, 1]) g.box(s * 9.6, -3, z - 0.12, 15.8, 19, 0.6, '#b4cfeb', { jitter: 0.02, bevel: 0 }); g.box(0, y + DOOR_H, z - 0.12, 3.4, 16 - y - DOOR_H, 0.6, '#b4cfeb', F0);
  for (const x of [-17.4, -11.6, -5.4, 5.4, 11.6, 17.4]) { g.box(x, -3, z - 0.5, 1.1, 17.4, 1.1, '#dbe9f6', { jitter: 0.02 }); g.pushT(x, 14.4, z - 0.5).cone(0, 0, 0, 0.85, 2.6, 4, '#7f9fd0', { jitter: 0.02 }).pop(); }
  for (let k = 0; k < 23; k++) g.box(-17 + k * 1.545, 16, z, 0.8, 0.9, 0.9, '#e6f0fa', J0); g.box(0, 15.6, z, 35.4, 0.5, 1.0, '#e6f0fa', J0);
  for (const x of [-14.5, -8.5, 8.5, 14.5]) for (const yy of [4.6, 9.6]) { g.box(x, yy, z - 0.3, 1.5, 3.1, 0.12, x === 8.5 && yy > 9 ? '#e8932f' : '#3f7fe0', { ...F0, e: EMIT.GLOW }); g.box(x, yy, z - 0.36, 0.09, 3.1, 0.1, '#e6f0fa', F0); g.box(x, yy + 1.5, z - 0.36, 1.5, 0.09, 0.1, '#e6f0fa', F0); g.pushT(x, yy + 3.1, z - 0.3).cone(0, 0, 0, 1.0, 1.1, 4, '#dbe9f6', J0).pop(); }
  // the great doorway: columns, a pointed arch of silver, a snowflake the size of a cart
  for (const s of [-1, 1]) { column(g, s * 2.35, y, z - 0.6, 5.4, 0.42); column(g, s * 3.3, y, z - 0.5, 4.8, 0.3); pole(g, s * 2.5, y + 5.3, z - 0.55, 0, y + 9.4, z - 0.55, 0.26, 0.22, 8, SILVER, F0); pole(g, s * 3.3, y + 4.8, z - 0.45, 0, y + 10.6, z - 0.45, 0.16, 0.14, 7, GOLD, F0); }
  g.box(0, y + DOOR_H, z - 0.42, 5.2, 0.4, 0.4, SILVER, J0); g.pushT(0, y + 6.35, z - 0.42); flake(g, 1.35, 0.2, '#f2f9ff', EMIT.GLOW); g.pop();
  // towers behind it, taller and taller
  for (const [x, zz, r, h, c, w] of [[-18.4, 27, 2.4, 22, 9, 5], [18.4, 27, 2.4, 24, 9, 5], [-9.4, 34, 2.7, 29, 11, 5], [9.4, 34, 2.7, 27, 11, 5], [0, 40, 4.4, 40, 17, 6], [-26, 38, 3, 20, 10, 4], [26, 40, 3, 25, 12, 4], [-16, 52, 3.4, 36, 14, 4], [17, 54, 3.2, 33, 13, 4]]) spire(g, x, -4, zz, r, h, c, w);
  g.box(0, -4, 44, 36, 22, 34, '#9fbfe2', F0); for (let k = 0; k < 12; k++) g.pushT(-16.5 + k * 3, 18, 27.6).cone(0, 0, 0, 1.1, 2.6, 4, '#cfe2f4', J0).pop();
  // the ice it stands on, the black sea, floes, bergs, and mountains along the edge of the world
  g = far; const SEA = -4.2; g.cyl(0, SEA - 1.05, 20, 420, 420, 1, 40, '#16305c', F0); g.pushT(0, 0, 10); cliff(g, squarish(24, 26, 6), SEA - 0.6, -0.15, 21, { reach: 0.7, flare: 1.5 }); g.pop(); g.pushT(0, 0, 44); cliff(g, squarish(66, 46, 5), SEA - 0.6, -1.4, 23, { reach: 1.2, flare: 3 }); g.pop(); g.box(0, -3.4, 44, 62, 2.4, 42, C.snow, F0);
  for (let k = 0; k < 46; k++) { const a = hsh(k, 3) * TAU, d = 28 + hsh(3, k) ** 1.5 * 170, x = Math.sin(a) * d, zz = -6 + Math.cos(a) * d * 1.1; if (zz > 14 && Math.abs(x) < 48) continue; const s = 1.6 + hsh(k, 8) * 4 + d * 0.02; g.cyl(x, SEA - 0.3, zz, s * 0.94, s, 0.62, 7, C.snow, { jitter: 0.02, bevel: 0 }); }
  for (let k = 0; k < 9; k++) { const a = hsh(k, 13) * TAU, d = 70 + hsh(13, k) * 110, x = Math.sin(a) * d, zz = -10 + Math.cos(a) * d; if (zz > 0 && Math.abs(x) < 60) continue; boulder(g, x, SEA + 1.5, zz, 5 + hsh(k, 5) * 6, 5 + hsh(k, 6) * 8, 5 + hsh(k, 7) * 5, k + 60); }
  for (let k = 0; k < 30; k++) { const a = (k / 30) * TAU + hsh(k, 4) * 0.1, d = 300, s = 34 + hsh(k, 2) * 34; g.pushT(Math.sin(a) * d, SEA - 2, 20 + Math.cos(a) * d, hsh(k, 6) * 3).cone(0, 0, 0, s, s * (0.7 + hsh(6, k) * 0.7), 6, k % 2 ? '#8fa9d6' : '#a6bbe2', { jitter: 0.04 }).pop(); }
}

// ------------------------------------------------------------------ the rooms' furniture
function mirrorHall(L, D) {
  const g = L.main, y = PALACE_Y, S = D.star;
  // the star lamp: a lens on a brass stand, pointing along the floor
  g.cyl(S.x, y, S.z, 0.46, 0.56, 0.24, 12, SILVER, J0); g.cyl(S.x, y + 0.2, S.z, 0.12, 0.16, 0.9, 10, GOLD, J0); g.sphere(S.x, D.beamY, S.z, 0.3, GOLD, { detail: 2, jitter: 0 }); g.pushT(S.x - 0.12, D.beamY, S.z, Math.PI / 2); star5(g, 0.74, '#ffd25a'); g.pop();
  g.pushT(S.x + 0.1, D.beamY, S.z, 0, 0, -Math.PI / 2); g.cyl(0, 0, 0, 0.3, 0.2, 0.6, 14, GOLD, J0); g.cyl(0, 0.52, 0, 0.36, 0.36, 0.1, 14, SILVER, J0); g.pop(); L.glow.pushT(S.x + 0.705, D.beamY, S.z, 0, 0, -Math.PI / 2); L.glow.cyl(0, 0.012, 0, 0.27, 0.27, 0.02, 14, [1, 0.94, 0.7], F0); L.glow.pop();
  for (const c of D.crystals) { g.cyl(c.x, y, c.z, 0.5, 0.62, 0.22, 12, SILVER, J0); g.cyl(c.x, y + 0.2, c.z, 0.3, 0.42, 0.5, 12, PALER, J0); g.cyl(c.x, y + 0.66, c.z, 0.42, 0.3, 0.14, 12, SILVER, J0); }
  for (const m of D.mirrors) { g.cyl(m.x, y, m.z, 0.62, 0.74, 0.2, 14, SILVER, J0); g.cyl(m.x, y + 0.18, m.z, 0.2, 0.34, 0.34, 12, PALER, J0); }
  chandelier(L, 0, roomTop(roomOf(D, 'mirrors')) - 0.3, 34, y + 5.6, 1.4); chandelier(L, 0, roomTop(roomOf(D, 'mirrors')) - 0.3, 46, y + 5.6, 1.4);
  for (const [x, z, a] of [[10.2, 30, -1.57], [10.2, 51, -1.57], [-10.2, 51.5, 1.57]]) chair(g, x, y, z, a, BLUE);
}
function ballroom(L, D) {
  const g = L.main, r = roomOf(D, 'waltz'), y = roomY(r), top = roomTop(r) - 0.3;
  // a great snowflake let into the dance floor; three chandeliers; a rope of little flags; frozen refreshments
  g.pushT(D.dance.cx, y + 0.012, D.dance.cz, 0, -Math.PI / 2); flake(g, 4.2, 0.22, '#8fb8e6'); g.pop(); g.torus(D.dance.cx, y + 0.005, D.dance.cz, 11.9, 0.09, 56, 4, '#9dbbe4', F0); g.torus(D.dance.cx, y + 0.005, D.dance.cz, 2.6, 0.07, 30, 4, '#9dbbe4', F0);
  chandelier(L, 0, top, 69, y + 7.4, 2.4, 14); chandelier(L, -7.5, top, 60, y + 7.8, 1.3); chandelier(L, 7.5, top, 78, y + 7.8, 1.3);
  // a great clock over the far door, stopped at midnight
  g.pushT(0, y + 7.5, 83.72, Math.PI); L.glow.pushT(0, y + 7.5, 83.72, Math.PI); L.glow.pushT(0, 0, 0.04, 0, Math.PI / 2); L.glow.cyl(0, 0, 0, 2.05, 2.05, 0.02, 36, [0.78, 0.86, 1.0], F0); L.glow.pop(); g.pushT(0, 0, 0.05, 0, Math.PI / 2); g.torus(0, 0, 0, 2.15, 0.17, 40, 8, GOLD, J0); g.torus(0, 0.02, 0, 1.45, 0.03, 36, 4, BLUE, F0); g.pop();
  for (let k = 0; k < 12; k++) { const a = (k / 12) * TAU; g.pushT(Math.sin(a) * 1.74, Math.cos(a) * 1.74, 0.08, 0, 0, -a).box(0, -0.16, 0, k % 3 ? 0.08 : 0.15, 0.32, 0.05, NAVY, F0).pop(); }
  for (const [l, w] of [[1.35, 0.1], [0.95, 0.15]]) g.box(0, -0.1, 0.11, w, l, 0.04, NAVY, F0); g.sphere(0, 0, 0.12, 0.15, GOLD, { detail: 1, jitter: 0 }); L.glow.pop(); g.pop();
  for (const s of [-1, 1]) bunting(g, [s * 13.6, y + 6.4, 54.24], [s * 13.6, y + 6.4, 83.76], 30, 0.9);
  for (const [x, z] of [[-12.4, 82], [12.4, 82]]) { g.cyl(x, y, z, 0.75, 0.9, 0.95, 14, VELVET, { jitter: 0.02 }); g.cyl(x, y + 0.93, z, 0.98, 0.98, 0.06, 18, PALER, J0); for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU; g.cyl(x + Math.sin(a) * 0.6, y + 0.98, z + Math.cos(a) * 0.6, 0.09, 0.05, 0.22, 8, '#cfeafb', J0); } g.cyl(x, y + 0.98, z, 0.3, 0.34, 0.3, 12, '#d6efff', J0); g.sphere(x, y + 1.3, z, 0.24, '#e9f8ff', { detail: 1, jitter: 0.02 }); }
}
export function bunting(g, a, b, n, sag) {
  const P = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * sag, a[2] + (b[2] - a[2]) * t], l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, ux = (b[0] - a[0]) / l, uz = (b[2] - a[2]) / l;
  for (let i = 0; i < n; i++) { const p = P(i / n), q = P((i + 1) / n), m = P((i + 0.5) / n), c = hexToRgb(PARTY[i % PARTY.length]), w = 0.17; cord(g, ...p, ...q, 0.018, '#f4f0e6'); g.tri([m[0] - ux * w, m[1] + 0.01, m[2] - uz * w], [m[0] + ux * w, m[1] + 0.01, m[2] + uz * w], [m[0], m[1] - 0.42, m[2]], c); g.tri([m[0] + ux * w, m[1] + 0.01, m[2] + uz * w], [m[0] - ux * w, m[1] + 0.01, m[2] - uz * w], [m[0], m[1] - 0.42, m[2]], c); }
}
export function partyHat(g, x, y, z, s, k, tilt = 0) { g.pushT(x, y, z, k, tilt, 0, s); g.cone(0, 0, 0, 0.2, 0.46, 12, PARTY[k % 7], { jitter: 0, smooth: true }); for (let i = 0; i < 2; i++) g.cyl(0, 0.1 + i * 0.13, 0, 0.15 - i * 0.057, 0.163 - i * 0.057, 0.035, 12, '#ffffff', { ...F0, caps: false }); g.sphere(0, 0.46, 0, 0.06, '#fff4c8', { detail: 1, jitter: 0 }); g.pop(); }
export function chair(g, x, y, z, yaw, col = BLUE, back = 0.75) {
  g.pushT(x, y, z, yaw); for (const a of [-1, 1]) for (const b of [-1, 1]) g.box(a * 0.23, 0, b * 0.21, 0.07, 0.46, 0.07, SILVER, F0);
  g.box(0, 0.44, 0, 0.56, 0.07, 0.52, SILVER, J0); g.box(0, 0.5, 0.01, 0.48, 0.06, 0.44, col, J0); for (const a of [-1, 1]) g.box(a * 0.24, 0.48, -0.23, 0.06, back, 0.06, SILVER, F0); g.box(0, 0.62, -0.23, 0.44, back - 0.24, 0.05, col, J0); g.box(0, 0.48 + back - 0.04, -0.23, 0.56, 0.1, 0.08, SILVER, J0); g.pop();
}
export function cake(g, x, y, z, frost) {
  const T = [[0.62, 0.34], [0.46, 0.3], [0.3, 0.28]]; let h = y; g.cyl(x, h, z, 0.78, 0.7, 0.06, 20, SILVER, J0); h += 0.05;
  T.forEach(([r, t], i) => { g.cyl(x, h, z, r, r, t, 20, frost ? '#d3e6f6' : ['#ffb3c7', '#fff4e2', '#bfe3ff'][i], J0); g.cyl(x, h + t - 0.05, z, r + 0.035, r + 0.045, 0.07, 20, '#ffffff', J0); const n = 10 - i * 2; for (let k = 0; k < n; k++) { const a = (k / n) * TAU + i; g.sphere(x + Math.sin(a) * (r + 0.02), h + t - 0.09 - hsh(k, i) * 0.05, z + Math.cos(a) * (r + 0.02), 0.052, '#ffffff', { detail: 1, sy: 1.5, jitter: 0 }); if (!frost) g.sphere(x + Math.sin(a) * (r - 0.08), h + t + 0.05, z + Math.cos(a) * (r - 0.08), 0.045, PARTY[(k + i) % 7], { detail: 1, jitter: 0 }); } h += t; });
  return h;
}
function longTable(L, D) {
  const g = L.main, r = roomOf(D, 'table'), y = roomY(r), T = D.props.find((p) => p.k === 'table'), z0 = T.z - T.d / 2, z1 = T.z + T.d / 2, h = T.h;
  // a cloth to the floor, a runner, and a place for everybody: card, plate, goblet, party hat, chair
  g.box(0, y, T.z, T.w - 0.24, h - 0.08, T.d - 0.24, '#f1ecf6', { jitter: 0.01 }); g.box(0, y + h - 0.1, T.z, T.w, 0.1, T.d, '#fbf8ff', J0); g.box(0, y + h - 0.004, T.z, 0.6, 0.012, T.d + 0.02, VELVET, F0);
  for (const s of [-1, 1]) for (let k = 0; k < 14; k++) g.pushT(s * (T.w / 2 - 0.09), y + h - 0.1, z0 + 0.42 + k * ((T.d - 0.84) / 13), s * Math.PI / 2, Math.PI).cone(0, 0, 0, 0.22, 0.24, 6, '#fbf8ff', F0).pop();
  const n = 9; for (let k = 0; k < n; k++) for (const s of [-1, 1]) {
    const z = z0 + 0.75 + k * ((T.d - 1.5) / (n - 1)), x = s * 0.82, c = k * 2 + (s > 0 ? 1 : 0); chair(g, s * (T.w / 2 + 0.42), y, z, -s * Math.PI / 2, PARTY[c % 7]);
    g.cyl(x, y + h, z, 0.21, 0.17, 0.025, 14, '#e9f1fa', J0); partyHat(g, x, y + h + 0.02, z, 0.62, c, (hsh(c, 1) - 0.5) * 0.3); g.cyl(x - s * 0.3, y + h, z + 0.26, 0.02, 0.06, 0.12, 8, '#cfe6f8', F0); g.cyl(x - s * 0.3, y + h + 0.1, z + 0.26, 0.07, 0.035, 0.12, 8, '#cfe6f8', F0);
    g.pushT(x + s * 0.2, y + h, z - 0.24, s * Math.PI / 2, -0.35); g.box(0, 0, 0, 0.2, 0.13, 0.012, '#fffdf4', F0); g.box(0, 0.05, 0.008, 0.13, 0.02, 0.006, '#3a4a7a', F0); g.pop(); // (the name cards stand up)
    // a hundred winters of frost over all of it
    if (hsh(c, 5) > 0.45) g.sphere(x, y + h, z + 0.05, 0.3, '#eef7fe', { detail: 1, sy: 0.16, cut: 0, jitter: 0.02 });
  }
  cake(g, 0, y + h, T.z, true); for (const z of [T.z - 3.4, T.z + 3.4]) { g.cyl(0, y + h, z, 0.05, 0.16, 0.42, 10, SILVER, J0); for (const s of [-1, 0, 1]) { pole(g, 0, y + h + 0.38, z, 0, y + h + 0.52, z + s * 0.3, 0.025, 0.025, 5, SILVER, F0); g.cyl(0, y + h + 0.5, z + s * 0.3, 0.035, 0.035, 0.26, 7, '#fff6e2', F0); L.glow.sphere(0, y + h + 0.82, z + s * 0.3, 0.05, [1, 0.84, 0.5], { detail: 1, sy: 1.7, jitter: 0 }); } }
  // the host's own chair at the far end, bigger than the rest, with a star on it. He's never sat in it either
  g.pushT(0, 0, 0); chair(g, 0, y, z1 + 0.62, Math.PI, '#ffc93c', 1.15); g.pop(); g.pushT(0, y + 1.86, z1 + 0.87); star5(g, 0.26, GOLD); g.pop(); partyHat(g, 0, y + 0.55, z1 + 0.6, 0.8, 1);
  for (const s of [-1, 1]) bunting(g, [s * 7.7, y + 4.9, 84.24], [s * 7.7, y + 4.9, 105.76], 21, 0.7); bunting(g, [-7.98, y + 5.4, 90], [7.98, y + 5.4, 90], 16, 0.8); bunting(g, [-7.98, y + 5.4, 99], [7.98, y + 5.4, 99], 16, 0.8);
  // presents, one for everybody, wrapped and waiting under the windows
  for (let k = 0; k < 18; k++) { const s = k % 2 ? 1 : -1, z = 86.6 + Math.floor(k / 2) * 2.05, q = 0.4 + hsh(k, 7) * 0.4, x = s * (7.35 - q / 2 - hsh(k, 3) * 0.3), c = PARTY[(k * 3) % 7]; if (s > 0 && z > 101.6) continue; g.pushT(x, y, z, hsh(k, 2) * 0.6 - 0.3); g.box(0, 0, 0, q, q * 0.8, q, c, { jitter: 0.01 }); g.box(0, 0, 0, q * 0.18, q * 0.82, q * 1.02, '#fff6d8', F0); g.box(0, 0, 0, q * 1.02, q * 0.82, q * 0.18, '#fff6d8', F0); g.sphere(0, q * 0.86, 0, q * 0.16, '#fff6d8', { detail: 1, jitter: 0 }); g.box(0, q * 0.78, 0, q * 0.8, 0.04, q * 0.8, '#eef7fe', F0); g.pop(); }
  // the golden frame by the last door, with a little lamp over it
  const F = D.looks.find((q) => q.id === 'frame'), fz = r.z1 - WALL / 2; g.pushT(F.x, y + 1.95, fz - 0.02, Math.PI);
  for (const s of [-1, 1]) { g.box(s * 0.98, -0.72, 0.03, 0.18, 1.44, 0.14, GOLD, J0); g.box(0, s * 0.72 - 0.09, 0.03, 2.14, 0.18, 0.14, GOLD, J0); for (const t of [-1, 1]) g.sphere(s * 0.98, t * 0.72, 0.08, 0.14, '#ffdf8a', { detail: 1, jitter: 0 }); }
  g.box(0, -0.68, 0, 1.86, 1.36, 0.05, VELVETD, F0); pole(g, 0, 0.8, 0.02, 0, 1.08, 0.42, 0.025, 0.025, 6, GOLD, F0); g.cyl(0, 1.0, 0.42, 0.06, 0.16, 0.14, 10, GOLD, J0); L.glow.pushT(F.x, y + 1.95, fz - 0.02, Math.PI); L.glow.sphere(0, 1.0, 0.42, 0.075, [1, 0.88, 0.6], { detail: 1, jitter: 0 }); L.glow.pop(); g.pop();
  chandelier(L, 0, roomTop(r) - 0.3, 95, y + 4.7, 1.2);
}
export function star5(g, r, col, e = 0) { for (let k = 0; k < 5; k++) g.pushT(0, 0, 0, 0, 0, (k / 5) * TAU).cone(0, 0, 0, r * 0.42, r, 4, col, { ...J0, e }).pop(); g.sphere(0, 0, 0, r * 0.42, col, { detail: 1, sz: 0.7, jitter: 0, e }); }
// the throne room is a theatre: a stage with velvet curtains, footlights, a sign in lights, and empty seats
function throneRoom(L, D) {
  const g = L.main, r = roomOf(D, 'throne'), y = roomY(r), S = D.props.find((p) => p.k === 'stage'), sz = S.z - S.d / 2, top = roomTop(r) - 0.3;
  g.box(S.x, y, S.z, S.w, S.h, S.d, '#8fa6d6', { jitter: 0.01 }); g.box(S.x, y + S.h - 0.02, S.z, S.w + 0.3, 0.1, S.d + 0.3, '#e4ecf8', J0);
  for (let k = 0; k < 13; k++) { const x = -10.8 + k * 1.8; g.sphere(x, y + S.h + 0.05, sz + 0.12, 0.17, GOLD, { detail: 1, cut: 0, jitter: 0 }); L.glow.sphere(x, y + S.h + 0.1, sz + 0.05, 0.11, [1, 0.87, 0.56], { detail: 1, jitter: 0 }); }
  g.box(0, y - 0.01, 119.4, 4.2, 0.035, 26.6, RUG, F0); for (const s of [-1, 1]) g.box(s * 2.18, y - 0.01, 119.4, 0.16, 0.045, 26.6, GOLD, F0);
  // curtains gathered at the sides, a swagged pelmet across the top
  const drape = (x, w, n, h) => { for (let k = 0; k < n; k++) { const xx = x + (k + 0.5) * (w / n), q = (w / n) * 0.62; g.cyl(xx, y + S.h, sz + 1.0 + (k % 2) * 0.12, q * 0.9, q, h, 8, k % 2 ? VELVET : VELVETD, F0); } g.box(x + w / 2, y + S.h, sz + 1.06, w + 0.1, 0.22, 0.75, GOLD, F0); };
  drape(-13.4, 3.6, 7, 16); drape(9.8, 3.6, 7, 16);
  for (let k = 0; k < 7; k++) { const x = -11.4 + k * 3.8; g.pushT(x, y + 17.1, sz + 0.75, 0, Math.PI / 2); g.cyl(0, -0.25, 0, 2.05, 2.05, 0.5, 16, k % 2 ? VELVET : VELVETD, F0); g.pop(); g.pushT(x, y + 17.1, sz + 0.72, 0, Math.PI / 2); g.torus(0, 0.3, 0, 2.0, 0.08, 20, 5, GOLD, { ...F0, arc: Math.PI, a0: 0 }); g.pop(); }
  g.box(0, y + 16.8, sz + 0.85, 33.6, 4.9, 0.9, '#7f9fd0', F0); g.box(0, y + 16.7, sz + 0.4, 33.6, 0.3, 0.3, GOLD, J0);
  // a painted backdrop: a deep blue night, a big moon, and stars on strings
  g.box(0, y + 0.02, r.z1 - 0.3, 33.9, 21.3, 0.2, '#1d2a5c', F0); g.box(0, y + S.h, r.z1 - 0.42, 33.9, 2.6, 0.1, '#3c5a9e', F0); for (let k = 0; k < 11; k++) g.pushT(-15 + k * 3, y + S.h + 2.5, r.z1 - 0.42, 0, 0, 0).cone(0, 0, 0, 1.9, 1.6 + (k * 7 % 4) * 0.5, 4, '#3c5a9e', { ...F0 }).pop();
  L.glow.pushT(-7.4, y + 11.2, r.z1 - 0.4, 0, -Math.PI / 2); L.glow.cyl(0, 0, 0, 1.9, 1.9, 0.05, 32, [0.95, 0.93, 0.74], F0); L.glow.pop();
  for (let k = 0; k < 16; k++) { const x = -12 + k * 1.6 + hsh(k, 41) * 0.8, yy = y + 6.4 + hsh(41, k) * 7.4; if (Math.hypot(x + 7.4, yy - y - 11.2) < 2.6) continue; g.pushT(x, yy, r.z1 - 1.0); star5(g, 0.2 + hsh(k, 42) * 0.16, '#ffe08a', EMIT.GLOW); g.pop(); g.cyl(x, yy, r.z1 - 1.0, 0.012, 0.012, top - yy, 3, '#8fa0c8', F0); }
  // the throne itself waits at the side of the stage; statues, seats in rows (all empty), and banners
  thronePiece(g, -9.6, y + S.h, S.z + 0.6, 0.6);
  for (const s of [-1, 1]) for (let a = 0; a < 2; a++) for (let k = 0; k < 5; k++) chair(g, s * (15.9 - a * 1.25), y, 109.6 + k * 1.15, -s * 1.15, VELVET, 0.7);
  for (const s of [-1, 1]) for (const z of [115, 127]) { g.box(s * 16.75, y + 13.6, z, 0.12, 0.14, 1.7, GOLD, J0); g.box(s * 16.8, y + 9.6, z, 0.05, 4.0, 1.4, RUG, F0); g.pushT(s * 16.76, y + 11.7, z, -s * Math.PI / 2); flake(g, 0.5, 0.09, '#fff4d8'); g.pop(); g.pushT(s * 16.8, y + 9.62, z, -s * Math.PI / 2, 0, Math.PI).cone(0, 0, 0, 0.7, 0.8, 4, RUG, F0).pop(); }
  for (const p of D.pillars) { g.cyl(p.x, y, p.z, p.r * 1.12, p.r * 1.22, 0.5, 18, SILVER, J0); g.cyl(p.x, y + 0.45, p.z, p.r * 0.92, p.r, top - y - 1.5, 18, PALER, { jitter: 0.01, bevel: 0 }); for (let k = 0; k < 10; k++) { const a = (k / 10) * TAU; pole(g, p.x + Math.sin(a) * p.r * 0.985, y + 0.5, p.z + Math.cos(a) * p.r * 0.985, p.x + Math.sin(a) * p.r * 0.91, top - 1.1, p.z + Math.cos(a) * p.r * 0.91, 0.09, 0.08, 5, SILVER, F0); } g.cyl(p.x, top - 1.1, p.z, p.r * 1.7, p.r * 0.95, 1.1, 18, SILVER, J0); }
  for (const [x, z] of [[-8, 111.5], [8, 111.5], [0, 119]]) chandelier(L, x, top, z, y + (x ? 11 : 13), x ? 1.5 : 2.2, x ? 8 : 12);
}
function thronePiece(g, x, y, z, yaw) {
  g.pushT(x, y, z, yaw); g.box(0, 0, 0, 2.2, 0.3, 2.0, SILVER, J0); g.box(0, 0.28, 0.1, 1.5, 0.55, 1.3, '#bcd6f0', J0); g.box(0, 0.8, 0.12, 1.2, 0.14, 1.1, VELVET, J0);
  for (const s of [-1, 1]) { g.box(s * 0.8, 0.28, 0.1, 0.24, 1.05, 1.3, PALER, J0); g.sphere(s * 0.8, 1.38, 0.68, 0.18, '#a8dcff', { detail: 1, jitter: 0 }); }
  g.box(0, 0.6, -0.62, 1.5, 2.1, 0.24, '#bcd6f0', J0); g.box(0, 1.0, -0.48, 1.05, 1.4, 0.08, VELVET, J0);
  for (let k = 0; k < 9; k++) { const a = (k - 4) * 0.3, h = 1.7 - Math.abs(k - 4) * 0.12; g.pushT(Math.sin(a) * 0.35, 2.3, -0.62, 0, 0, -a); g.cyl(0, 0, 0, 0.03, 0.17, h, 6, k % 2 ? '#a8dcff' : PALER, J0); g.cone(0, h, 0, 0.16, 0.4, 4, '#e8f7ff', J0); g.pop(); }
  g.pop();
}
export function buildPalaceRooms(D, only) {
  // (kept a room at a time, so only the one you're in and the one you can see into get drawn. only: just that room,
  // 'walls', or 'outside', so the game can make it bit by bit while you're walking about: PalaceView)
  const rooms = {}, walls = new GB(), sky = new GB(), face = new GB(); for (const r of D.rooms) rooms[r.id] = { main: new GB(), glow: new GB(), sky, face };
  if (only !== 'outside') shells(rooms, walls, D, only);
  for (const [id, f] of [['steps', steps], ['mirrors', mirrorHall], ['waltz', ballroom], ['table', longTable], ['throne', throneRoom]]) if (!only || only === id) f(rooms[id], D);
  if (!only || only === 'outside') outside(face, sky);
  return { rooms, walls, sky, face };
}

// ------------------------------------------------------------------ the parts that move
// one of the great doors (hinged at x = 0, 1.7 wide; dir: which way it reaches)
export function buildDoor(dir) {
  const g = new GB(), w = 1.7; g.box(dir * w / 2, 0, 0, w, DOOR_H, 0.26, '#a9c9ea', { jitter: 0.02 });
  for (const yy of [0.35, 2.15]) { g.box(dir * w / 2, yy, -0.14, w - 0.5, 1.3, 0.08, '#d3e5f6', J0); g.box(dir * w / 2, yy, 0.14, w - 0.5, 1.3, 0.08, '#d3e5f6', J0); }
  for (const s of [-1, 1]) { g.box(dir * w / 2, 0.02, s * 0.15, w - 0.05, 0.16, 0.06, SILVER, J0); g.box(dir * w / 2, DOOR_H - 0.2, s * 0.15, w - 0.05, 0.16, 0.06, SILVER, J0); g.box(dir * w / 2, 1.72, s * 0.15, w - 0.05, 0.14, 0.06, SILVER, J0); g.pushT(dir * (w - 0.24), 1.55, s * 0.2, 0, Math.PI / 2); g.torus(0, 0, 0, 0.15, 0.035, 14, 6, GOLD, J0); g.pop(); g.sphere(dir * (w - 0.24), 1.72, s * 0.17, 0.08, GOLD, { detail: 1, jitter: 0 }); }
  for (let k = 0; k < 5; k++) g.sphere(dir * (0.2 + k * 0.33), 0.06, -0.12, 0.2, '#f2f8fd', { detail: 1, sy: 0.6, sz: 0.5, jitter: 0.02 });
  return g;
}
// a mirror of ice in a silver frame, turning on its stand (facing +z and -z both)
export function buildMirror() {
  const g = new GB(), y = 1.5, a = 0.72, b = 1.02, n = 26; g.cyl(0, 0.1, 0, 0.09, 0.12, 0.42, 10, SILVER, J0);
  const P = (i) => { const q = (i / n) * TAU; return [Math.sin(q) * a, y + Math.cos(q) * b]; };
  for (let i = 0; i < n; i++) { const [x0, y0] = P(i), [x1, y1] = P(i + 1); pole(g, x0, y0, 0, x1, y1, 0, 0.075, 0.075, 7, i % 13 === 0 ? GOLD : SILVER, F0); for (const s of [1, -1]) { const t = [[0, y, s * 0.035], [x1, y1, s * 0.02], [x0, y0, s * 0.02]]; if (s < 0) t.reverse(); g.tri(...t, mixc('#5f9fdc', '#c9e8fb', 0.5 + 0.5 * Math.cos(((i + 0.5) / n) * TAU)), 0.12); } }
  for (const s of [1, -1]) for (const [x, w] of [[-0.22, 0.13], [0.02, 0.05]]) { const q = [[x - 0.26, y - 0.5, s * 0.042], [x - 0.26 + w, y - 0.5, s * 0.042], [x + 0.26 + w, y + 0.5, s * 0.042], [x + 0.26, y + 0.5, s * 0.042]]; if (s < 0) q.reverse(); g.quad(...q, hexToRgb('#f2fbff'), 0.3); }
  g.pushT(0, y + b + 0.13, 0); flake(g, 0.2, 0.05, GOLD); g.pop(); for (const s of [-1, 1]) g.sphere(s * a, y, 0, 0.13, GOLD, { detail: 1, jitter: 0 });
  return g;
}
export function buildPrism() { const g = new GB(); for (const [x, z, h, r, t] of [[0, 0, 1.15, 0.27, 0], [0.24, 0.08, 0.62, 0.14, -0.3], [-0.2, 0.14, 0.55, 0.13, 0.3], [0.02, -0.24, 0.5, 0.13, 0.05]]) { g.pushT(x, 0.76, z, 0, 0, t); g.cyl(0, 0, 0, r, r * 0.78, h * 0.72, 6, '#cfeaff', { jitter: 0.03, bevel: 0 }); g.cone(0, h * 0.72, 0, r, h * 0.34, 6, '#f2fbff', { jitter: 0.02 }); g.pop(); } return g; }
// a beam of light, one metre long along +z (stretched to fit)
export function buildRay() { const g = new GB(); g.pushT(0, 0, 0, 0, Math.PI / 2); g.cyl(0, 0, 0, 0.026, 0.026, 1, 6, [0.9, 0.8, 0.5], { ...F0, caps: false }); g.cyl(0, 0, 0, 0.085, 0.085, 1, 10, [0.3, 0.22, 0.09], { ...F0, caps: false }); g.pop(); return g; }

// a pair of dancers carved in ice, round and round for a hundred winters, in party hats
export function buildDancers(k) {
  const g = new GB(), o = { e: SURF.GLOSS }, A = ['#cfe8fb', '#d9dcfb', '#cdf1f2'][k % 3], B = ['#a6cdf0', '#b4b2ee', '#96d8dc'][k % 3], W = '#f4fbff';
  // she: a big bell of a gown, he: a tailcoat; hand in hand, looking at each other
  g.pushT(0, 0, -0.36);
  latheS(g, [[0.0, 0.0], [0.62, 0.0], [0.6, 0.12], [0.44, 0.5], [0.24, 0.86], [0.15, 1.0], [0.17, 1.18], [0.19, 1.3], [0.1, 1.42], [0.055, 1.48], [0.0, 1.5]], { seg: 28, sub: 3, col: (t, a) => mixc(A, W, 0.35 + 0.35 * Math.sin(a * 8) * sstep(0.7, 0.1, t)), ...o });
  blob(g, { c: [0, 1.66, 0], r: [0.15, 0.175, 0.155], seg: 20, rings: 14, col: W, ...o }); blob(g, { c: [0, 1.76, -0.09], r: [0.16, 0.14, 0.14], seg: 16, rings: 12, col: B, ...o }); blob(g, { c: [0, 1.87, -0.16], r: 0.085, seg: 12, rings: 10, col: B, ...o }); g.pop();
  g.pushT(0, 0, 0.36);
  for (const s of [-1, 1]) { tube(g, [[s * 0.1, 0.02, 0], [s * 0.1, 0.45, 0.01], [s * 0.08, 0.86, 0]], 0.082, { seg: 12, col: B, ...o }); blob(g, { c: [s * 0.1, 0.05, -0.06], r: [0.075, 0.05, 0.14], seg: 12, rings: 8, col: B, ...o }); }
  latheS(g, [[0.16, 0.5], [0.2, 0.58], [0.17, 0.85], [0.165, 1.0], [0.21, 1.22], [0.22, 1.34], [0.12, 1.46], [0.055, 1.52], [0.0, 1.54]], { seg: 24, sub: 3, col: (t, a) => mixc(B, W, sstep(0.86, 0.97, -Math.cos(a)) * sstep(0.2, 0.5, t) * 0.9), ...o });
  blob(g, { c: [0, 1.7, 0], r: [0.15, 0.175, 0.155], seg: 20, rings: 14, col: W, ...o }); blob(g, { c: [0, 1.79, 0.05], r: [0.162, 0.12, 0.13], seg: 16, rings: 12, col: B, ...o }); g.pop();
  // faces: two dots and a smile each, towards the other
  for (const [z, d] of [[-0.36, 1], [0.36, -1]]) { for (const s of [-1, 1]) blob(g, { c: [s * 0.055, 1.69 + (d < 0 ? 0.03 : 0), z + d * 0.147], r: [0.018, 0.026, 0.012], seg: 8, rings: 6, col: NAVY, ...o }); tube(g, [[-0.05, 1.615 + (d < 0 ? 0.03 : 0), z + d * 0.142], [0, 1.592 + (d < 0 ? 0.03 : 0), z + d * 0.152], [0.05, 1.615 + (d < 0 ? 0.03 : 0), z + d * 0.142]], 0.009, { seg: 6, col: DEEP, ...o }); }
  // arms: one pair held out to the side, one round each other
  tube(g, [[0.17, 1.27, -0.34], [0.4, 1.2, -0.16], [0.62, 1.32, 0]], (t) => 0.052 - 0.012 * t, { seg: 10, col: W, ...o }); tube(g, [[0.2, 1.3, 0.34], [0.42, 1.22, 0.18], [0.62, 1.32, 0]], (t) => 0.062 - 0.015 * t, { seg: 10, col: B, ...o }); blob(g, { c: [0.63, 1.33, 0], r: 0.07, seg: 12, rings: 8, col: W, ...o });
  tube(g, [[-0.17, 1.27, -0.34], [-0.34, 1.25, -0.02], [-0.2, 1.34, 0.32]], 0.046, { seg: 10, col: W, ...o }); tube(g, [[-0.2, 1.3, 0.34], [-0.33, 1.08, 0.04], [-0.13, 1.06, -0.36]], 0.054, { seg: 10, col: B, ...o });
  for (const [z, c, y] of [[-0.38, k * 2, 1.86], [0.38, k * 2 + 3, 1.86]]) { g.pushT(0.02, y - 0.03, z + (z < 0 ? 0.05 : 0.0), 0, z < 0 ? -0.12 : 0.1, -0.12); latheS(g, [[0.125, 0], [0.085, 0.13], [0.04, 0.27], [0.0, 0.36]], { seg: 14, sub: 1, col: (t) => (Math.sin(t * 16) > 0.35 ? hexToRgb('#ffffff') : hexToRgb(PARTY[c % 7])), e: SURF.FABRIC }); blob(g, { c: [0, 0.36, 0], r: 0.045, seg: 10, rings: 8, col: '#fff4c8', e: SURF.FABRIC }); g.pop(); }
  return g;
}
// the music box: a chest with its lid up, a mirror in the lid, a crank on the side
export function buildMusicBox() {
  const g = new GB(); g.box(0, 0, 0, 1.7, 0.12, 1.25, GOLD, J0); g.box(0, 0.1, 0, 1.55, 0.78, 1.1, VELVET, { jitter: 0.01 }); g.box(0, 0.84, 0, 1.7, 0.1, 1.25, GOLD, J0); g.box(0, 0.93, 0, 1.4, 0.03, 0.95, '#e6d3f4', F0);
  for (const s of [-1, 1]) for (const t of [-1, 1]) g.sphere(s * 0.8, 0.04, t * 0.57, 0.12, GOLD, { detail: 1, jitter: 0 }); g.pushT(0, 0.48, -0.565, Math.PI); flake(g, 0.28, 0.05, GOLD); g.pop();
  g.pushT(0, 0.9, 0.58, 0, 0.32); g.box(0, 0, 0, 1.62, 1.05, 0.1, VELVET, J0); g.box(0, 0.08, -0.06, 1.35, 0.86, 0.03, '#cdeafc', { ...F0, e: 0.3 }); for (const s of [-1, 1]) g.box(s * 0.76, 0, -0.04, 0.1, 1.05, 0.08, GOLD, J0); g.box(0, 0.99, -0.04, 1.62, 0.1, 0.08, GOLD, J0); g.pop();
  return g;
}
export function buildCrank() { const g = new GB(); pole(g, 0, 0, 0, 0.26, 0, 0, 0.045, 0.045, 8, GOLD, J0); g.box(0.26, -0.05, 0, 0.07, 0.42, 0.09, GOLD, J0); pole(g, 0.26, 0.34, 0, 0.5, 0.34, 0, 0.05, 0.05, 8, '#f6efe2', J0); return g; }
export function buildTwirler() { const g = new GB(), o = { e: SURF.GLOSS }; latheS(g, [[0.0, 0], [0.1, 0], [0.03, 0.05], [0.02, 0.16], [0.17, 0.22], [0.05, 0.27], [0.045, 0.36], [0.0, 0.38]], { seg: 18, sub: 2, col: '#ffd3e4', ...o }); blob(g, { c: [0, 0.43, 0], r: 0.055, seg: 12, rings: 8, col: '#fff0e2', ...o }); for (const s of [-1, 1]) tube(g, [[s * 0.03, 0.34, 0], [s * 0.12, 0.44, 0], [s * 0.05, 0.56, 0]], 0.014, { seg: 6, col: '#fff0e2', ...o }); return g; }

// Jack's masterpiece: himself, in ice, waist-deep in the stage. The head and coat come from his own model (it's got
// his nose and everything); the arms are made to reach.
const ICEPAL = { main: '#e2f3ff', trim: '#8fcdf6', skin: '#bfe2f8', accent: '#79b2e6' };
export const GSCALE = 8, GWAIST = 3.56; // (how big he is, and how far his waist is above the floor: the hem of his coat is down in the stage)
export function giantParts() { const R = RIG_BUILDERS.jack(ICEPAL); return { body: R.parts.body, head: R.parts.head, piv: R.pivots }; }
export function buildArm(upper) { // (one bone's length along +y)
  const g = new GB(), l = GIANT.bone, r0 = upper ? 0.92 : 0.7, r1 = upper ? 0.7 : 0.56, o = { e: SURF.GLOSS };
  tube(g, [[0, 0, 0], [0, l * 0.33, 0], [0, l * 0.66, 0], [0, l, 0]], (t) => r0 + (r1 - r0) * t, { seg: 18, sub: 4, col: (t, a) => mixc('#d9effd', '#8fcdf6', 0.25 + 0.3 * Math.max(0, Math.sin(a * 5 + t * 9))), ...o });
  blob(g, { c: [0, 0, 0], r: r0 * 1.12, seg: 20, rings: 14, col: '#a9d8f6', ...o }); // (a ball at the shoulder and the elbow)
  return g;
}
// the icicle cuff round his wrist (pointing along +y, towards the hand)
export function buildCuff() { const g = new GB(), o = { e: SURF.GLOSS }; latheS(g, [[0.56, -0.5], [0.8, -0.3], [0.86, 0.1], [0.7, 0.3], [0.5, 0.3]], { seg: 22, sub: 2, col: '#e8f7ff', ...o }); for (let k = 0; k < 9; k++) { const a = (k / 9) * TAU; g.pushT(Math.sin(a) * 0.68, 0.0, Math.cos(a) * 0.68, a, 2.7); latheS(g, [[0.16, 0], [0.2, 0.25], [0.1, 0.65], [0.0, 0.9]], { seg: 8, sub: 1, col: '#eefaff', ...o }); g.pop(); } return g; }
export function buildFist(s) { // (palm down, knuckles to +z; the crystal sits in the back of the hand)
  const g = new GB(), o = { e: SURF.GLOSS }, c = (d) => mixc('#8fcdf6', '#f0faff', 0.5 + 0.5 * d[1]);
// (a great big mitten: one smooth shape with a thumb, and stitching across the back)
  blob(g, { c: [0, 0.0, 0.28], r: [1.22, 0.8, 1.55], seg: 34, rings: 22, col: c, ...o, push: (d) => 1 + 0.08 * Math.max(0, d[2]) * (1 - Math.abs(d[1])) }); g.pushT(-s * 1.12, -0.12, 0.1, -s * 0.62); blob(g, { c: [0, 0, 0.42], r: [0.5, 0.5, 0.98], seg: 22, rings: 16, col: c, ...o }); g.pop();
  const top = (x, z) => { const q = 1 - (x / 1.22) ** 2 - ((z - 0.28) / 1.55) ** 2; return 0.8 * Math.sqrt(Math.max(0, q)) * (1 + 0.03 * Math.max(0, z - 0.28)) + 0.012; }; // (three rows of stitching, right on the back of it)
  for (const x of [-0.46, 0, 0.46]) tube(g, [0.78, 0.98, 1.18, 1.36, 1.5, 1.6].map((z) => [x * (1 + (z - 0.78) * 0.12), top(x, z), z]), 0.05, { seg: 8, col: '#5fa8e6', ...o });
  latheS(g, [[0.5, 0.6], [0.72, 0.72], [0.66, 0.9], [0.5, 0.92]], { seg: 20, sub: 1, col: '#f0c050', ...o });
  return g;
}
export function buildGem(r) { const g = new GB(); g.sphere(0, 0, 0, r, (x, y) => (y > 0.3 ? '#fff2b8' : y > -0.2 ? '#ffc94a' : '#ff9a3c'), { detail: 1, sy: 0.85, jitter: 0.06 }); return g; }
// the jagged ice he's growing out of
export function buildBase() { const g = new GB(); for (let k = 0; k < 26; k++) { const a = (k / 26) * TAU + hsh(k, 51) * 0.2, d = 1.6 + hsh(51, k) * 2.2, h = 3.4 - d * 0.62 + hsh(k, 52) * 1.1, r = 0.42 + hsh(k, 53) * 0.4; g.pushT(Math.sin(a) * d * 1.25, -0.3, Math.cos(a) * d * 0.8, a, 0.12 + d * 0.13, 0); g.cyl(0, 0, 0, r * 0.8, r, h * 0.7, 6, mixHex('#9fd0f4', '#e9f7ff', hsh(k, 54)), { jitter: 0.02, bevel: 0 }); g.cone(0, h * 0.7 - 0.01, 0, r * 0.8, h * 0.42, 6, '#f2fbff', J0); g.pop(); } g.sphere(0, -0.2, 0, 3.6, '#eef7fe', { detail: 2, sx: 1.25, sy: 0.24, sz: 0.85, cut: 0, noise: 0.05, jitter: 0.02 }); return g; }
export function buildHeart() { // the crystal in the middle of his chest: a big glowing snowflake in a gold ring
  const g = new GB(); g.pushT(0, 0, 0, 0, Math.PI / 2); g.torus(0, 0, 0, 1.12, 0.16, 28, 8, '#f0c050', J0); g.pop(); return g;
}
export function buildHeartGlow() { const g = new GB(); g.sphere(0, 0, 0, 0.98, (x, y) => (y > 0.25 ? '#fff0b0' : y > -0.3 ? '#ffb84a' : '#ff8a3c'), { detail: 2, sz: 0.55, jitter: 0.05 }); g.pushT(0, 0, 0.56); flake(g, 0.78, 0.13, '#fff8dc'); g.pop(); return g; }
// the heap of snow it all comes down into
export function buildHeap() { const g = new GB(); g.sphere(0, 0, 0, 2.5, C.snow, { detail: 3, sy: 0.26, cut: 0, noise: 0.06, jitter: 0.02 }); for (let k = 0; k < 11; k++) { const a = (k / 11) * TAU + hsh(k, 1) * 0.4, d = 1.5 + hsh(1, k) * 1.5; g.sphere(Math.sin(a) * d, 0.08, Math.cos(a) * d, 0.4 + hsh(k, 4) * 0.45, k % 3 ? C.snow : '#dcecfa', { detail: 2, sy: 0.75, noise: 0.08, jitter: 0.02 }); } for (let k = 0; k < 6; k++) { const a = hsh(k, 21) * TAU, d = 1.6 + hsh(21, k) * 1.2; g.pushT(Math.sin(a) * d, 0.12, Math.cos(a) * d, a, 0.5, 0.4); g.box(0, 0, 0, 0.3, 0.55, 0.3, '#bfe2f8', { jitter: 0.03 }); g.pop(); } return g; }

// ------------------------------------------------------------------ the festival table under the Great Tree
// Everybody's place, a proper cake, and the best seat of all: a chair with a star on it that's been empty (with a
// little card on it) for a hundred winters
export function feast(L, p) {
  const g = L.main, F = FEAST, hw = F.len / 2; void p;
  for (const s of [-1, 1]) for (const z of [-0.45, 0.45]) g.box(s * (hw - 0.5), 0, z, 0.16, 0.78, 0.16, C.woodDark, { jitter: 0.02 });
  g.box(0, 0.76, 0, F.len, 0.1, 1.44, C.wood, { jitter: 0.02 }); g.box(0, 0.85, 0, F.len + 0.06, 0.035, 1.5, '#fffaf0', J0); for (const s of [-1, 1]) g.box(0, 0.62, s * 0.745, F.len + 0.06, 0.26, 0.03, '#fffaf0', F0); g.box(0, 0.88, 0, F.len + 0.1, 0.012, 0.5, C.red, F0);
  for (let k = 0; k < 15; k++) g.sphere(-hw + 0.25 + k * ((F.len - 0.5) / 14), 0.62, 0.765, 0.09, k % 2 ? C.red : C.green, { detail: 1, sz: 0.35, jitter: 0 });
  g.pushT(-0.98, 0.885, 0.08, 0, 0, 0, 0.82); cake(g, 0, 0, 0, false); g.pop(); // (right next to his place, where he can reach it)
  const P = [-3.1, -1.95, 1.75, 3.0]; P.forEach((x, i) => { g.cyl(x, 0.885, -0.42, 0.2, 0.16, 0.025, 14, '#e9f1fa', J0); g.cyl(x + 0.34, 0.885, -0.36, 0.09, 0.08, 0.17, 10, [C.red, C.green, '#3d9bff', C.gold][i], J0); g.cyl(x + 0.34, 1.045, -0.36, 0.075, 0.075, 0.015, 10, '#6b3a1f', F0); });
  // gingerbread, a bowl of sweets, the cocoa urn (right down at the far end, this year)
  g.cyl(0.72, 0.885, 0.3, 0.32, 0.22, 0.13, 14, '#3d9bff', J0); for (let k = 0; k < 8; k++) g.sphere(0.72 + Math.sin(k * 2.4) * 0.17, 1.04 + (k % 3) * 0.03, 0.3 + Math.cos(k * 2.4) * 0.17, 0.08, PARTY[k % 7], { detail: 1, jitter: 0 });
  for (let k = 0; k < 5; k++) { g.pushT(2.2 + (k % 3) * 0.2, 0.9 + Math.floor(k / 3) * 0.06, 0.34 + (k % 2) * 0.1, k); g.box(0, 0, 0, 0.17, 0.05, 0.22, '#b86b35', J0); g.box(0, 0.045, 0, 0.1, 0.012, 0.14, '#ffffff', F0); g.pop(); }
  g.cyl(hw - 0.42, 0.885, 0.16, 0.2, 0.24, 0.46, 14, C.gold, J0); g.sphere(hw - 0.42, 1.35, 0.16, 0.2, C.gold, { detail: 1, sy: 0.5, jitter: 0 }); g.sphere(hw - 0.42, 1.47, 0.16, 0.05, C.woodDark, { detail: 1, jitter: 0 }); pole(g, hw - 0.42, 1.0, 0.36, hw - 0.42, 0.97, 0.5, 0.025, 0.025, 6, C.iron, F0);
  // his chair: taller than the rest, a star at the top, a red cushion
  const z = F.seat; for (const a of [-1, 1]) for (const b of [-1, 1]) g.box(a * 0.4, 0, z + b * 0.32, 0.12, 0.44, 0.12, C.woodDark, J0); g.box(0, 0.42, z, 1.0, 0.1, 0.82, C.wood, J0); g.box(0, 0.5, z + 0.03, 0.84, 0.08, 0.68, C.red, { round: 0.3, jitter: 0.01 });
  for (const a of [-1, 1]) { g.box(a * 0.44, 0.44, z - 0.36, 0.12, 1.5, 0.12, C.woodDark, J0); g.sphere(a * 0.44, 1.98, z - 0.36, 0.09, C.gold, { detail: 1, jitter: 0 }); } g.box(0, 0.62, z - 0.37, 0.8, 1.1, 0.07, C.red, J0); g.box(0, 1.7, z - 0.37, 0.86, 0.14, 0.1, C.wood, J0); g.pushT(0, 2.02, z - 0.36); star5(g, 0.27, C.gold); g.pop();
  // two poles with a line of flags and lanterns over everybody's heads
  const zz = F.seat - 1.1; for (const s of [-1, 1]) { g.cyl(s * (hw + 0.9), 0, zz, 0.07, 0.1, 4.1, 8, C.wood, { jitter: 0.02 }); g.sphere(s * (hw + 0.9), 4.14, zz, 0.13, C.gold, { detail: 1, jitter: 0 }); }
  bunting(g, [-hw - 0.9, 4.0, zz], [hw + 0.9, 4.0, zz], 16, 0.55); lightsAlong(g, -hw - 0.9, 3.72, zz, hw + 0.9, 3.72, zz, 0.62, 0.42);
}
