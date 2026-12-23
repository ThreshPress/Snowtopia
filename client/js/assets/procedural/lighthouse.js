// Visuals for the Lighthouse Climb (v0.31): Captain Grumbleton's boathouse cellar, the frozen spiral stairs, his den
// (with rather a lot of knitting in it), the last steps, and the lamp gallery out on top, above a sea of fog. Built in
// the delve's own coordinates like the others (shared/world/delves.js has the rooms; the colliders come from there).
//   main: the building   ice: packed ice   glow: unlit (lamp glass, embers)   sky: the sea of fog and the rooftops
//   sticking out of it, only drawn while you're up where you can see it
// The parts that move (seals, bells, barrels, the lamp's ice, the basket) are built by the functions after buildTower.
import { pole } from './props.js';
import { GB, EMIT } from '../../engine/geometry.js';
import { hexToRgb } from '../../engine/math3d.js';
import { C } from '../palette.js';
import { DOOR_H, roomY, roomTop, roomOf } from '../../../../shared/world/delves.js';
import { buildSeal as sealShape } from './harbour.js';

const TAU = Math.PI * 2, WALL = 0.5;
const STONE = '#a9a5a6', STONED = '#857f86', STONEL = '#c4bfbc', PLASTER = '#eee9df', REDP = '#d8394c', WOOD = '#8a5e3c', WOODD = '#5f3f29', PLANK = '#a87a50', IRON = '#3a4258', BRASS = '#d9a53f', SNOW = '#eef4fb', FROST = '#d6ebf8', NAVY = '#24427c';
const hsh = (a, b = 0) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
const J0 = { jitter: 0, bevel: 0 };
export const YARN = ['#e8364f', '#ffc93c', '#3d9bff', '#2fa45a', '#b56bff', '#ff8c2b', '#ff7fa6'];

// a slab with a sloping top and bottom (a flight of stairs), climbing the way `dir` says, with real steps on top
function flight(g, f) {
  const n = 12, alongX = f.dir[0] === 'x', up = f.dir[1] === '+', L = alongX ? f.x1 - f.x0 : f.z1 - f.z0, W = alongX ? f.z1 - f.z0 : f.x1 - f.x0, rise = f.y[1] - f.y[0], st = L / n;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n, a = (up ? t : 1 - t) * L, y = f.y[0] + rise * t; // (the tread's middle sits on the ramp you walk on)
    const x = alongX ? f.x0 + a : (f.x0 + f.x1) / 2, z = alongX ? (f.z0 + f.z1) / 2 : f.z0 + a;
    g.box(x, y - 0.42, z, alongX ? st + 0.02 : W, 0.42, alongX ? W : st + 0.02, i % 2 ? STONE : STONEL, { jitter: 0.04, bevel: 0, top: i % 3 === 1 ? '#e6eef6' : '#d3d3d8' });
  }
}
// an iron handrail from a to b (posts every metre or so, two rails)
function rail(g, a, b, h = 1.0, n = 6) {
  const [ax, ay, az] = a, [bx, by, bz] = b, l = Math.hypot(bx - ax, bz - az), yaw = Math.atan2(bx - ax, bz - az), p = Math.atan2(by - ay, l), len = Math.hypot(l, by - ay);
  for (let i = 0; i <= n; i++) { const t = i / n; g.box(ax + (bx - ax) * t, ay + (by - ay) * t, az + (bz - az) * t, 0.06, h, 0.06, IRON, J0); if (i % 3 === 0) g.sphere(ax + (bx - ax) * t, ay + (by - ay) * t + h + 0.04, az + (bz - az) * t, 0.07, BRASS, { detail: 1, jitter: 0 }); }
  for (const y of [h, h * 0.5]) { g.pushT((ax + bx) / 2, (ay + by) / 2 + y, (az + bz) / 2, yaw, -p); g.box(0, -0.03, 0, 0.055, 0.055, len, y === h ? REDP : IRON, J0); g.pop(); }
}
// a round window: a brass ring, frosted glass with the last of the light in it. f: which way the wall faces (yaw)
function porthole(L, x, y, z, f, r = 0.42) {
  const g = L.main; g.pushT(x, y, z, f);
  g.pushT(0, 0, 0, 0, Math.PI / 2); g.torus(0, 0.03, 0, r, 0.07, 20, 6, BRASS, { jitter: 0 }); g.pop();
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; g.sphere(Math.cos(a) * r, Math.sin(a) * r, 0.09, 0.03, '#b8862f', { detail: 0, jitter: 0 }); }
  g.pop();
  L.glow.pushT(x, y, z, f, Math.PI / 2); L.glow.cyl(0, 0.0, 0, r * 0.95, r * 0.95, 0.03, 18, '#b9cdf6', { e: EMIT.WINDOW, jitter: 0 }); L.glow.pop();
  g.pushT(x, y, z, f); g.sphere(0, -r - 0.02, 0.06, 0.3, SNOW, { detail: 1, sy: 0.35, sz: 0.5, jitter: 0.02 }); g.pop();
}
// a ship's lantern hanging on a chain (len) from y
function lantern(L, x, y, z, len) {
  const g = L.main; g.cyl(x, y - len, z, 0.012, 0.012, len, 4, IRON, J0);
  const b = y - len; g.cyl(x, b - 0.1, z, 0.16, 0.1, 0.12, 8, BRASS, J0); g.cyl(x, b - 0.52, z, 0.13, 0.15, 0.06, 8, BRASS, J0);
  L.glow.cyl(x, b - 0.46, z, 0.115, 0.115, 0.36, 8, '#ffd27a', { e: EMIT.GLOW, jitter: 0 });
  for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.4; g.box(x + Math.cos(a) * 0.14, b - 0.48, z + Math.sin(a) * 0.14, 0.02, 0.4, 0.02, IRON, J0); }
}
// blocks of stone standing proud of a wall here and there (u along it, v up); at(u, v) puts them on it
function stones(g, u0, u1, v0, v1, seed, put) {
  const n = Math.round((u1 - u0) * (v1 - v0) / 3.4);
  for (let k = 0; k < n; k++) { const u = u0 + 0.6 + hsh(k, seed) * (u1 - u0 - 1.2), v = v0 + 0.3 + Math.floor(hsh(seed, k) * ((v1 - v0 - 0.7) / 0.46)) * 0.46; put(u, v, 0.5 + hsh(k, seed + 3) * 0.55, 0.4, k % 4 ? STONEL : STONED); }
}
function icicleRow(L, x0, x1, y, z, n, k = 0) { for (let i = 0; i < n; i++) { const len = 0.22 + hsh(i, k) * 0.5; L.ice.cyl(x0 + (x1 - x0) * ((i + 0.5) / n), y - len, z, 0.055, 0, len, 5, C.iceLight, { jitter: 0.02 }); } }

// ------------------------------------------------------------------ the rooms' shells
function shells(L, D) {
  const g = L.main, R = D.rooms;
  R.forEach((r, i) => {
    if (r.open) return;
    const y = roomY(r), top = roomTop(r), w = r.x1 - r.x0, d = r.z1 - r.z0, cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2, H = top - y, cellar = r.id === 'cellar', den = r.id === 'den';
    const wallC = cellar ? STONE : den ? '#dfe6ee' : PLASTER;
    // the floor: flagstones, or the den's warm boards
    if (den) { const n = 18; for (let k = 0; k < n; k++) g.box(r.x0 + (k + 0.5) * (w / n), y - 0.06, cz, w / n, 0.06, d, ['#a87a50', '#9a6d46', '#b0835a'][k % 3], { jitter: 0.03, bevel: 0 }); }
    else if (r.id !== 'steps') {
      const s = 1.375, wx0 = cellar ? -5.5 : r.x0, wx1 = cellar ? 5.5 : r.x1, nx = Math.round((wx1 - wx0) / s), nz = Math.round(d / s);
      for (let a = 0; a < nx; a++) for (let b = 0; b < nz; b++) { const k = hsh(a, b + i * 9); g.box(wx0 + (a + 0.5) * (wx1 - wx0) / nx, y - 0.1, r.z0 + (b + 0.5) * d / nz, (wx1 - wx0) / nx - 0.04, 0.1, d / nz - 0.04, k > 0.7 ? '#c2bcb8' : k > 0.35 ? '#b0aaa8' : '#a09a9b', { jitter: 0.03, bevel: 0 }); }
      g.box((wx0 + wx1) / 2, y - 0.3, cz, wx1 - wx0, 0.21, d, '#6a6468', J0);
    }
    // the ceiling: a slab and beams
    g.box(cx, top - 0.3, cz, w + 0.02, 0.6, d + 0.02, cellar ? '#6a5140' : '#cfd6e2', { jitter: 0.02, bevel: 0 });
    if (r.id !== 'steps') for (let z = r.z0 + 1.4; z < r.z1 - 0.4; z += cellar ? 2.8 : 3) g.box(cx, top - 0.64, z, w, 0.34, 0.3, WOODD, { jitter: 0.03 });
    // the side walls: stone in the cellar; above, white plaster with a broad red band and a stone foot
    for (const s of [-1, 1]) {
      const fx = s < 0 ? r.x0 : r.x1;
      g.box(fx + s * WALL / 2, y - 0.4, cz, WALL, H + 0.4, d + 0.02, wallC, { jitter: 0.03, bevel: 0 });
      if (cellar) stones(g, r.z0, r.z1, 0, H, i + s, (u, v, a, b, c) => g.box(fx - s * 0.03, v, u, 0.1, b, a, c, { jitter: 0.04 }));
      else if (den) { g.box(fx - s * 0.04, y, cz, 0.08, 1.2, d, NAVY, { jitter: 0.02, bevel: 0 }); g.box(fx - s * 0.08, y + 1.18, cz, 0.12, 0.09, d, '#f4efe2', J0); for (let z = r.z0 + 0.5; z < r.z1; z += 1) g.box(fx - s * 0.09, y, z, 0.03, 1.18, 0.05, '#1c3566', J0); }
      else { g.box(fx - s * 0.02, y, cz, 0.04, 0.5, d, STONED, J0); stripes(g, fx - s * 0.015, null, cz, 0.03, d, y, top); }
    }
    // the end walls (the first room's back wall; doorways otherwise, both faces)
    if (i === 0) { g.box(cx, 0, r.z0 - WALL / 2, w + 1, H, WALL, wallC, { jitter: 0.03, bevel: 0 }); stones(g, r.x0, r.x1, 0, H, 77, (u, v, a, b, c) => g.box(u, v, r.z0 + 0.03, a, b, 0.1, c, { jitter: 0.04 })); }
    if (i > 0) {
      const p = R[i - 1], X0 = Math.min(p.x0, r.x0) - WALL, X1 = Math.max(p.x1, r.x1) + WALL, HH = Math.max(roomTop(p), top), L0 = Math.min(roomY(p), y), hw = r.door / 2, z = r.z0;
      const cA = p.id === 'cellar' ? STONE : p.id === 'den' ? '#dfe6ee' : PLASTER;
      for (const [f, q, col] of [[-1, p, cA], [1, r, wallC]]) { // (half the wall's thickness each, in each room's own colour)
        const zz = z + f * WALL / 4, qt = roomTop(q), qy = roomY(q), qx0 = q.x0 - WALL, qx1 = q.x1 + WALL;
        g.box((qx0 - hw) / 2, qy - 0.3, zz, -hw - qx0, qt - qy + 0.3, WALL / 2, col, { jitter: 0.03, bevel: 0 }); g.box((qx1 + hw) / 2, qy - 0.3, zz, qx1 - hw, qt - qy + 0.3, WALL / 2, col, { jitter: 0.03, bevel: 0 });
        g.box(0, y + DOOR_H, zz, r.door, Math.max(0.1, qt - y - DOOR_H), WALL / 2, col, { jitter: 0.03, bevel: 0 });
        if (y > qy + 0.05) g.box(0, qy - 0.3, zz, r.door, y - qy + 0.3, WALL / 2, col, { jitter: 0.03, bevel: 0 });
        if (q.id === 'cellar') stones(g, qx0, qx1, 0, qt - qy, 40 + f, (u, v, a, b, c) => { if (Math.abs(u) > hw + 1) g.box(u, v, z + f * (WALL / 2 + 0.02), a, b, 0.1, c, { jitter: 0.04 }); });
        else if (q.id === 'stair') stripes(g, null, z + f * (WALL / 2 + 0.012), cz, qx1 - qx0 - 1, 0.03, qy, qt, 0, hw, y);
        // a heavy frame of stone blocks round the opening
        for (const sx of [-1, 1]) for (let k = 0; k < 6; k++) g.box(sx * (hw + 0.22), y + k * (DOOR_H / 6), z + f * (WALL / 2 + 0.05), 0.44 + (k % 2) * 0.14, DOOR_H / 6 - 0.03, 0.16, k % 2 ? STONEL : STONE, { jitter: 0.04 });
        g.box(0, y + DOOR_H, z + f * (WALL / 2 + 0.05), r.door + 1.0, 0.42, 0.18, STONEL, { jitter: 0.04, top: SNOW });
        icicleRow(L, -hw, hw, y + DOOR_H + 0.02, z + f * (WALL / 2 + 0.12), 7, i + f);
      }
      void X0; void X1; void HH; void L0;
    }
    // frost along the foot of the walls and icicles off the beams
    if (!den && !cellar) for (const s of [-1, 1]) for (let z = r.z0 + 0.8; z < r.z1; z += 1.8) g.sphere((s < 0 ? r.x0 : r.x1) - s * 0.05, y, z, 0.3 + hsh(z, s) * 0.2, SNOW, { detail: 1, sx: 0.5, sy: 0.4, sz: 1.4, cut: 0, jitter: 0.02 });
  });
}
// the tower's painted bands: broad red ones on the white plaster. fx: a side wall's face, or fz: an end wall's
function stripes(g, fx, fz, cz, a, b, y0, y1, cx = 0, hw = 0, dy = 0) {
  for (let y = y0 + 2.2; y < y1 - 1; y += 4.4) {
    const h = Math.min(2.2, y1 - 0.4 - y);
    if (fx !== null) g.box(fx, y, cz, 0.05, h, b, REDP, { jitter: 0.03, bevel: 0 });
    else if (!hw || y > dy + DOOR_H + 0.3 || y + h < dy - 0.1) g.box(cx, y, fz, a, h, 0.03, REDP, { jitter: 0.03, bevel: 0 });
    else for (const s of [-1, 1]) g.box(s * (a / 2 + hw + 0.6) / 2, y, fz, a / 2 - hw - 0.6, h, 0.03, REDP, { jitter: 0.03, bevel: 0 });
  }
}

// ------------------------------------------------------------------ the boathouse cellar
function cellar(L, D) {
  const g = L.main, r = roomOf(D, 'cellar');
  for (const s of [-1, 1]) {
    // the dock's edge, and the water beside it, skinned over with ice
    g.box(s * 5.62, -0.9, 15, 0.3, 0.98, 26, WOODD, { jitter: 0.03, top: '#cfdcec' });
    L.ice.box(s * 8.35, -0.6, 15, 5.3, 0.28, 26, '#9fd3ee', { jitter: 0.03, bevel: 0 });
    for (let k = 0; k < 9; k++) L.ice.cyl(s * (6.6 + hsh(k, s) * 3.6), -0.34, 3.5 + k * 2.8 + hsh(s, k), 0.45 + hsh(k, 4) * 0.5, 0.5 + hsh(k, 4) * 0.5, 0.1, 7, C.iceLight, { jitter: 0.08 });
    // rope along posts: that's as far as you go
    for (let z = 2; z <= 28; z += 2.6) { g.cyl(s * 5.7, -0.1, z, 0.1, 0.12, 1.05, 8, WOOD, { jitter: 0.03 }); g.cyl(s * 5.7, 0.95, z, 0.13, 0.11, 0.09, 8, SNOW, J0); }
    for (let z = 2; z < 27.5; z += 2.6) for (let k = 0; k < 4; k++) { const t0 = k / 4, t1 = (k + 1) / 4, sag = (t) => 0.8 - Math.sin(t * Math.PI) * 0.2, za = z + t0 * 2.6, zb = z + t1 * 2.6, ya = sag(t0), yb = sag(t1); g.pushT(s * 5.7, (ya + yb) / 2, (za + zb) / 2, 0, -Math.atan2(yb - ya, zb - za)); g.cyl(0, 0, 0, 0.001, 0.001, 0.001, 3, WOOD, J0); g.box(0, -0.025, 0, 0.05, 0.05, Math.hypot(yb - ya, zb - za) + 0.02, '#d9c08a', J0); g.pop(); }
    g.box(s * 8.35, 0.0, 2, 5.3, 0.9, 0.25, STONE, { jitter: 0.03, top: SNOW });
  }
  // the stone screens the bells hide behind
  for (const w of D.screens) {
    g.box((w.x0 + w.x1) / 2, -0.6, (w.z0 + w.z1) / 2, w.x1 - w.x0, w.h + 0.6, w.z1 - w.z0, STONED, { jitter: 0.03, bevel: 0, top: SNOW });
    if (w.x1 - w.x0 < 0.7) for (const s of [-1, 1]) stones(g, w.z0, w.z1, 0, w.h, w.x0 * 3 + s, (u, v, a, b, c) => g.box((s < 0 ? w.x0 : w.x1) + s * 0.02, v, u, 0.09, b, Math.min(a, 0.9), c, { jitter: 0.04 }));
    g.sphere((w.x0 + w.x1) / 2, w.h - 0.05, (w.z0 + w.z1) / 2, 0.3, SNOW, { detail: 1, sx: Math.max(1, (w.x1 - w.x0) * 1.7), sy: 0.6, sz: Math.max(1, (w.z1 - w.z0) * 1.7), jitter: 0.02 });
  }
  // an ice floe for each seal, with its hole
  for (const q of D.seals) { L.ice.cyl(q.x, -0.4, q.z, 1.2, 1.35, 0.34, 10, C.iceLight, { jitter: 0.06 }); L.ice.torus(q.x, -0.04, q.z, 0.72, 0.12, 16, 6, '#ffffff', { jitter: 0.02 }); }
  // brackets for the bells: a wooden arm and a chain
  for (const b of D.bells) {
    const top = b.y + 0.62;
    if (Math.abs(b.x) < 1) { g.box(b.x, top + 0.1, 27.45, 0.18, 0.18, 1.1, WOODD, { jitter: 0.02 }); g.box(b.x, top - 0.7, 27.85, 0.22, 1.0, 0.2, WOODD, { jitter: 0.02 }); }
    else { const s = Math.sign(b.x), wx = s * 11; g.box((b.x + wx) / 2, top + 0.08, b.z, Math.abs(wx - b.x) + 0.3, 0.18, 0.18, WOODD, { jitter: 0.02 }); }
  }
  // the ice boat you came in, drawn up by the steps, and Grumbleton's clutter: barrels, crates, coils of rope, a net, an anchor
  boat(g, -3.4, 0, 1.8, 0.5);
  const barrelAt = (x, z, y = 0) => { g.cyl(x, y, z, 0.42, 0.42, 1.0, 12, WOOD, { jitter: 0.03 }); g.cyl(x, y + 0.25, z, 0.46, 0.46, 0.1, 12, IRON, J0); g.cyl(x, y + 0.65, z, 0.46, 0.46, 0.1, 12, IRON, J0); g.sphere(x, y + 0.98, z, 0.4, SNOW, { detail: 1, sy: 0.3, jitter: 0.02 }); };
  barrelAt(4.7, 1.0); barrelAt(3.7, 0.8); barrelAt(4.75, 1.95);
  for (const [x, z] of [[-4.9, 26.8], [4.8, 26.6]]) { g.torus(x, 0.1, z, 0.36, 0.1, 14, 6, '#d9c08a', { jitter: 0.02 }); g.torus(x, 0.28, z, 0.32, 0.09, 14, 6, '#cdb27a', { jitter: 0.02 }); }
  // a striped lifebelt and crossed oars on the back wall
  g.pushT(0.0, 3.4, r.z0 + 0.08, 0, Math.PI / 2); for (let k = 0; k < 8; k++) { const a = (k / 8) * TAU; g.pushT(Math.cos(a) * 0.62, 0, Math.sin(a) * 0.62, -a); g.box(0, -0.09, 0, 0.26, 0.18, 0.5, k % 2 ? REDP : '#ffffff', { jitter: 0.01 }); g.pop(); } g.pop();
  for (const s of [-1, 1]) { g.pushT(s * 2.6, 3.2, r.z0 + 0.03, 0, 0, s * 0.5); g.box(0, -1.2, 0, 0.08, 2.4, 0.06, PLANK, { jitter: 0.02 }); g.box(0, 0.9, 0, 0.3, 0.7, 0.05, REDP, { jitter: 0.02 }); g.pop(); }
  for (const z of [6, 14, 22]) lantern(L, 0, r.h, z, 1.5);
  for (const z of [6, 13, 20, 26]) for (const s of [-1, 1]) if (!(s < 0 && z === 6)) porthole(L, s * 10.96, 4.6, z, s < 0 ? Math.PI / 2 : -Math.PI / 2);
  for (let z = 1.4; z < 27; z += 2.8) icicleRow(L, -10.6, 10.6, r.h - 0.62, z, 13, z);
}
export function boat(g, x, y, z, yaw) {
  g.pushT(x, y, z, yaw);
  // a stubby clinker rowing boat on two brass runners
  for (const s of [-1, 1]) { g.box(s * 0.42, 0, 0, 0.07, 0.1, 2.7, BRASS, J0); for (const q of [-0.8, 0.8]) g.box(s * 0.36, 0.08, q, 0.14, 0.3, 0.07, IRON, J0); }
  for (let k = 0; k < 3; k++) for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const t = i / 4, t1 = (i + 1) / 4, wd = (q) => (0.34 + k * 0.14) * Math.pow(Math.max(0, 1 - q * q), 0.5), z0 = -1.35 + t * 2.7, z1 = -1.35 + t1 * 2.7, a = wd(-0.98 + t * 1.96), b = wd(-0.98 + t1 * 1.96); g.pushT(s * (a + b) / 2, 0.3 + k * 0.19, (z0 + z1) / 2, s * Math.atan2(b - a, z1 - z0)); g.box(0, 0, 0, 0.06, 0.2, Math.hypot(b - a, z1 - z0) + 0.03, k === 2 ? REDP : '#f6f1e6', { jitter: 0.02, bevel: 0 }); g.pop(); }
  g.sphere(0, 0.5, 0, 1, '#f6f1e6', { detail: 2, sx: 0.5, sy: 0.36, sz: 1.32, jitter: 0.01 }); g.box(0, 0.6, 0, 0.72, 0.28, 1.9, PLANK, { jitter: 0.02 });
  for (const q of [-0.5, 0.45]) g.box(0, 0.88, q, 1.05, 0.06, 0.3, WOOD, { jitter: 0.02 });
  g.pop();
}

// ------------------------------------------------------------------ the frozen spiral
function stair(L, D) {
  const g = L.main, r = roomOf(D, 'stair');
  for (const f of D.flights) flight(g, f);
  for (const l of D.landings) { g.box((l.x0 + l.x1) / 2, l.y - 0.42, (l.z0 + l.z1) / 2, l.x1 - l.x0, 0.42, l.z1 - l.z0, STONEL, { jitter: 0.03, bevel: 0, top: '#dadbe0' }); }
  // corbels under the landings, red-topped iron rails along the inside edge
  for (const l of D.landings) if (l.y > 1) for (const x of [l.x0 + 0.5, l.x1 - 0.5]) g.box(x, l.y - 0.9, l.z0 < 36 ? l.z0 + 0.35 : l.z1 - 0.35, 0.4, 0.5, 0.7, STONED, { jitter: 0.03 });
  rail(g, [5, 0.1, 40.86], [-4.86, 2.6, 40.86], 1.0, 9); rail(g, [-4.86, 2.6, 40.86], [-4.86, 5.2, 31.14], 1.0, 9); rail(g, [-4.86, 5.2, 31.14], [4.86, 7.8, 31.14], 1.0, 9); rail(g, [4.86, 7.8, 31.14], [4.86, 10.4, 40.86], 1.0, 9); rail(g, [4.86, 10.4, 40.86], [-3.34, 10.4, 40.86], 1.0, 8); rail(g, [-3.34, 10.4, 40.86], [-3.34, 10.4, 43.9], 1.0, 3);
  // frozen streams of ice down the inside of the well, and long icicles under the flights
  for (const [x, z, y, h] of [[-4.7, 34, 5.0, 4.4], [4.86, 36, 8.6, 7.6], [1.5, 31.2, 6.4, 3.4], [-2.4, 41.05, 1.6, 1.6]]) for (let k = 0; k < 4; k++) L.ice.cyl(x + (hsh(k, x) - 0.5) * 0.4, y - h * (0.5 + hsh(x, k) * 0.5), z + (hsh(k, z) - 0.5) * 0.4, 0.2, 0.06, h * (0.5 + hsh(x, k) * 0.5), 6, C.iceLight, { jitter: 0.04 });
  for (let k = 0; k < 12; k++) { const h = 0.7 + hsh(k, 2) * 0.8; L.ice.cyl(-7 + hsh(k, 1) * 14, r.h - h, 29 + hsh(1, k) * 14, 0.09, 0, h, 5, C.iceLight, { jitter: 0.02 }); }
  // a great brass lantern on a long chain down the middle of the well
  lantern(L, 0, r.h, 36, 3.9); lantern(L, 0, r.h - 4.4, 36, 5.2);
  // portholes winding up with the stairs, a compass rose on the floor
  for (const [x, y, z, f] of [[-7.96, 6.4, 36, Math.PI / 2], [7.96, 11.4, 36, -Math.PI / 2], [-7.96, 12.6, 36, Math.PI / 2], [0, 9.2, 28.28, 0], [-4.5, 13.0, 28.28, 0], [-5.6, 6.2, 43.72, Math.PI]]) porthole(L, x, y, z, f, 0.5);
  rose(g, 0, 0.012, 36, 2.3);
}
// a compass rose inlaid in the floor
function rose(g, x, y, z, R) {
  g.cyl(x, y - 0.02, z, R, R, 0.03, 32, '#dfe7f2', J0); g.cyl(x, y - 0.015, z, R * 0.93, R * 0.93, 0.03, 32, NAVY, J0);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, l = i % 2 ? 0.55 : 0.88; for (const s of [-1, 1]) { const w = i % 2 ? 0.1 : 0.15; const p = (d, o) => [x + Math.sin(a) * d * R + Math.cos(a) * o * R, y + 0.018, z + Math.cos(a) * d * R - Math.sin(a) * o * R]; const A = p(0, 0), B = p(w, s * w), Q = p(l, 0), c = hexToRgb(s < 0 ? (i === 0 ? REDP : '#f2e3b8') : i === 0 ? '#9c2236' : BRASS); if (s < 0) g.tri(A, B, Q, c); else g.tri(A, Q, B, c); } }
}

// ------------------------------------------------------------------ the keeper's den: he'd rather you didn't look round
function den(L, D) {
  const g = L.main, r = roomOf(D, 'den'), y = r.y;
  // a round rag rug, an armchair with a dent in it, a footstool
  for (let k = 5; k >= 1; k--) g.cyl(0.2, y - 0.03 + (5 - k) * 0.004, 49.6, k * 0.42, k * 0.42, 0.045, 28, YARN[k], J0);
  const [ch, yn, bd] = D.props;
  g.pushT(ch.x, y, ch.z, 0.35);
  g.box(0, 0.12, 0, 1.3, 0.42, 1.15, '#8b2f3f', { jitter: 0.02, round: 0.3 }); g.box(0, 0.4, 0.05, 0.95, 0.2, 0.95, '#a63d4f', { jitter: 0.02, round: 0.45 }); g.box(0, 0.3, -0.52, 1.3, 1.25, 0.3, '#8b2f3f', { jitter: 0.02, round: 0.3 });
  for (const s of [-1, 1]) g.box(s * 0.6, 0.3, 0.0, 0.26, 0.5, 1.15, '#9a3748', { jitter: 0.02, round: 0.4 });
  // half a tiny scarf still on the needles, over the arm
  for (let k = 0; k < 7; k++) g.box(0.6, 0.79 - Math.max(0, k - 3) * 0.12, 0.1 + Math.min(k, 3) * 0.1, 0.2, 0.05, 0.11, k % 2 ? '#fff3dc' : '#3d9bff', { jitter: 0.02, bevel: 0 });
  for (const s of [-1, 1]) { g.pushT(0.6, 0.86, 0.05, s * 0.5, 0, 0.5); g.cyl(0, -0.3, 0, 0.014, 0.014, 0.62, 5, BRASS, J0); g.pop(); }
  g.pop();
  // a table heaped with balls of wool, and a basket of finished ones
  g.box(yn.x, y + 0.8, yn.z, yn.w, 0.1, yn.d, WOOD, { jitter: 0.02 }); for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.box(yn.x + sx * (yn.w / 2 - 0.1), y, yn.z + sz * (yn.d / 2 - 0.1), 0.1, 0.8, 0.1, WOODD, { jitter: 0.02 });
  for (let k = 0; k < 11; k++) { const rr = 0.13 + hsh(k, 5) * 0.06; ball(g, yn.x - 0.85 + (k % 6) * 0.33, y + 0.9 + rr + (k > 5 ? 0.2 : 0), yn.z - 0.25 + (k % 3) * 0.22, rr, YARN[k % YARN.length]); }
  g.cyl(yn.x - 1.8, y, yn.z + 0.2, 0.46, 0.36, 0.5, 14, '#b98a52', { jitter: 0.05 }); for (let k = 0; k < 6; k++) ball(g, yn.x - 1.8 + Math.cos(k * 2.4) * 0.22, y + 0.55, yn.z + 0.2 + Math.sin(k * 2.4) * 0.22, 0.17, YARN[(k + 3) % YARN.length]);
  // his bed, built for a walrus, with a patchwork quilt
  g.box(bd.x, y + 0.1, bd.z, bd.w, 0.4, bd.d, WOODD, { jitter: 0.02 }); g.box(bd.x, y + 0.45, bd.z, bd.w - 0.1, 0.25, bd.d - 0.1, '#f6f1e6', { jitter: 0.01, round: 0.3 });
  for (let a = 0; a < 5; a++) for (let b = 0; b < 5; b++) g.box(bd.x - bd.w / 2 + 0.28 + a * 0.46, y + 0.68, bd.z - 1.5 + b * 0.48, 0.45, 0.06, 0.47, YARN[(a * 3 + b * 2) % YARN.length], { jitter: 0.03, bevel: 0 });
  g.box(bd.x, y + 0.68, bd.z + 1.35, 1.5, 0.22, 0.6, '#ffffff', { jitter: 0.01, round: 0.45 }); g.box(bd.x, y, bd.z + bd.d / 2, bd.w, 1.4, 0.14, WOODD, { jitter: 0.02 });
  // the washing line: tiny scarves, one for every penguin in the harbour, each just the right size
  const z0 = 47.6, pts = []; for (let k = 0; k <= 16; k++) { const t = k / 16; pts.push([-6.9 + t * 13.8, y + 4.35 - Math.sin(t * Math.PI) * 0.55, z0]); }
  for (let k = 0; k < 16; k++) { const a = pts[k], b = pts[k + 1]; g.pushT((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, z0, 0, 0, Math.atan2(b[1] - a[1], b[0] - a[0])); g.box(0, -0.012, 0, Math.hypot(b[0] - a[0], b[1] - a[1]) + 0.01, 0.024, 0.024, '#e9dcc0', J0); g.pop(); }
  for (let k = 1; k < 16; k++) tinyScarf(g, pts[k][0], pts[k][1], z0, k);
  // framed portraits of penguins on the wall (thirty of them, all signed "to Uncle Barnacle")
  for (let k = 0; k < 4; k++) portrait(g, -6.9, y + 2.3, 46.0 + k * 1.15 + (k > 1 ? 0 : 0), Math.PI / 2, k);
  porthole(L, 6.96, y + 3.0, 50.2, -Math.PI / 2, 0.5); porthole(L, 6.96, y + 3.0, 53.4, -Math.PI / 2, 0.5);
  lantern(L, 0, roomTop(r) - 0.6, 50, 0.5);
  // the stove: a pot-bellied iron one with a kettle, its pipe up through the roof (DelveView lights it)
  const s = D.boilers[0]; g.cyl(s.x, y, s.z, 0.5, 0.62, 0.22, 12, IRON, { jitter: 0.02 }); g.sphere(s.x, y + 0.95, s.z, 0.82, '#4a536c', { detail: 2, sy: 1.0, jitter: 0.02 }); g.cyl(s.x, y + 1.62, s.z, 0.5, 0.56, 0.12, 14, IRON, J0); g.cyl(s.x, y + 1.7, s.z, 0.17, 0.17, 4.2, 10, IRON, J0);
  g.torus(s.x, y + 0.95, s.z, 0.82, 0.045, 24, 6, BRASS, { jitter: 0 });
  g.cyl(s.x + 0.28, y + 1.74, s.z + 0.1, 0.13, 0.17, 0.2, 10, REDP, J0); g.sphere(s.x + 0.28, y + 1.96, s.z + 0.1, 0.04, BRASS, { detail: 0, jitter: 0 });
  // a door sign on the way up
  g.box(2.6, y + 2.3, 55.7, 1.5, 0.62, 0.06, PLANK, { jitter: 0.02 }); for (let k = 0; k < 3; k++) g.box(2.6 + (k - 1) * 0.02, y + 2.42 + k * 0.15, 55.66, [0.9, 1.1, 0.7][k], 0.05, 0.02, WOODD, J0);
}
function ball(g, x, y, z, r, col) { g.sphere(x, y, z, r, col, { detail: 1, jitter: 0.02 }); for (let k = 0; k < 2; k++) { g.pushT(x, y, z, k * 1.3 + x * 5, 0.8 + k, z * 3); g.torus(0, 0, 0, r * 0.99, r * 0.09, 12, 4, col, { jitter: 0.06 }); g.pop(); } }
function tinyScarf(g, x, y, z, k) {
  const c = YARN[k % YARN.length], c2 = k % 3 ? '#fff6e4' : YARN[(k + 3) % YARN.length], sw = (hsh(k, 3) - 0.5) * 0.16;
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) { g.pushT(x + s * 0.055, y - 0.03 - i * 0.1, z + s * 0.03, 0, 0, sw); g.box(0, -0.1, 0, 0.1, 0.105, 0.035, i % 2 ? c2 : c, { jitter: 0.02, bevel: 0 }); g.pop(); }
  g.box(x, y - 0.03, z, 0.22, 0.07, 0.09, c, { jitter: 0.02, bevel: 0 });
}
function portrait(g, x, y, z, f, k) {
  g.pushT(x, y, z, f); g.box(0, 0, 0, 0.78, 0.92, 0.06, BRASS, { jitter: 0.02 }); g.box(0, 0.07, 0.03, 0.64, 0.78, 0.03, ['#9fd0f0', '#ffd9a0', '#c8e6c0', '#e2c8f0'][k % 4], J0);
  g.sphere(0, 0.3, 0.05, 0.19, '#2a3350', { detail: 1, sz: 0.12, sy: 1.25, jitter: 0 }); g.sphere(0, 0.27, 0.062, 0.13, '#ffffff', { detail: 1, sz: 0.12, sy: 1.25, jitter: 0 }); g.sphere(0, 0.58, 0.055, 0.12, '#2a3350', { detail: 1, sz: 0.15, jitter: 0 });
  for (const s of [-1, 1]) g.sphere(s * 0.045, 0.6, 0.075, 0.035, '#ffffff', { detail: 0, sz: 0.3, jitter: 0 }); g.sphere(0, 0.55, 0.082, 0.03, '#ffa52e', { detail: 0, sz: 0.6, jitter: 0 });
  g.box(0, 0.44, 0.07, 0.24, 0.06, 0.03, YARN[(k * 2 + 1) % YARN.length], { jitter: 0, bevel: 0 }); g.pop();
}

// ------------------------------------------------------------------ the last steps, up and out into the wind
function steps(L, D) {
  const g = L.main, r = roomOf(D, 'steps');
  g.box(0, r.y - 0.4, 56.75, 4.4, 0.4, 1.5, STONEL, { jitter: 0.03, bevel: 0 }); flight(g, { x0: -2.2, x1: 2.2, z0: 57.5, z1: 64, dir: 'z+', y: [10.4, 15.4] }); g.box(0, 15.0, 64.5, 4.4, 0.4, 1, STONEL, { jitter: 0.03, bevel: 0, top: SNOW });
  for (const s of [-1, 1]) { rail(g, [s * 2.05, 10.4, 57.5], [s * 2.05, 15.4, 64], 0.9, 6); porthole(L, s * 2.18, 16.4, 61, s < 0 ? Math.PI / 2 : -Math.PI / 2, 0.34); }
  lantern(L, 0, roomTop(r) - 0.3, 60.5, 0.5);
  for (let k = 0; k < 8; k++) g.sphere((hsh(k, 2) - 0.5) * 3.6, 10.4 + Math.max(0, (57.5 + k * 0.85 - 57.5)) * 0.769, 57.9 + k * 0.85, 0.24, SNOW, { detail: 1, sy: 0.35, cut: 0, jitter: 0.02 });
}

// ------------------------------------------------------------------ the lamp gallery, open to the sky
function gallery(L, D) {
  const g = L.main, r = roomOf(D, 'gallery'), y = r.y, K = r.deck, l = D.lamp;
  // the deck: rings of stone flags, a red kerb, snow drifted against it
  for (let q = 0; q < 6; q++) {
    const r0 = 2.2 + q * 2.03, r1 = r0 + 2.0, n = 10 + q * 5;
    for (let k = 0; k < n; k++) { const a0 = (k / n) * TAU, a1 = ((k + 0.985) / n) * TAU, c = hexToRgb(['#b9c4d8', '#aab6cd', '#c6d0e1', '#b2bdd3'][Math.floor(hsh(k, q) * 4)]), p = (rr, a) => [K.x + Math.sin(a) * rr, y, K.z + Math.cos(a) * rr]; const m = (a0 + a1) / 2; g.quad(p(r0, a0), p(r1, a0), p(r1, m), p(r0, m), c); g.quad(p(r0, m), p(r1, m), p(r1, a1), p(r0, a1), c); }
  }
  g.cyl(K.x, y - 1.15, K.z, K.r + 0.35, K.r - 0.3, 0.95, 40, '#7f86a0', J0); g.cyl(K.x, y - 0.22, K.z, 2.3, 2.3, 0.2, 20, '#aab6cd', J0);
  const n = 36, gap = Math.asin((K.gap + 0.1) / K.r);
  for (let k = 0; k < n; k++) {
    const w = (TAU - gap * 2) / n, a = Math.PI + gap + (k + 0.5) * w, x = K.x + Math.sin(a) * K.r, z = K.z + Math.cos(a) * K.r, len = 2 * K.r * Math.tan(w / 2) + 0.03;
    g.pushT(x, y, z, a); g.box(0, 0, 0, len, 0.3, 0.42, k % 2 ? REDP : '#f7f3ea', { jitter: 0.02, top: SNOW }); // kerb
    g.box(0, 1.02, 0, len, 0.09, 0.1, REDP, J0); g.box(0, 0.62, 0, len, 0.05, 0.05, IRON, J0); g.box(-len / 2, 0.25, 0, 0.08, 0.9, 0.08, IRON, J0); g.box(0, 0.25, 0, 0.045, 0.8, 0.045, IRON, J0); g.sphere(-len / 2, 1.18, 0, 0.09, BRASS, { detail: 1, jitter: 0 });
    if (hsh(k, 4) > 0.35) g.sphere(0, 0.0, -0.55, 0.55 + hsh(k, 6) * 0.3, SNOW, { detail: 1, sx: 1.4, sy: 0.32, cut: 0, jitter: 0.02 });
    g.pop();
    if (k % 9 === 4) { g.pushT(x, y, z, a); g.cyl(0, 0, 0, 0.09, 0.12, 2.7, 8, IRON, J0); g.cyl(0, 2.6, 0, 0.26, 0.16, 0.14, 8, BRASS, J0); g.cyl(0, 3.14, 0, 0.06, 0.3, 0.24, 8, REDP, { jitter: 0, top: SNOW }); g.pop(); L.glow.cyl(x, y + 2.74, z, 0.19, 0.19, 0.4, 8, '#ffd27a', { e: EMIT.GLOW, jitter: 0 }); }
  }
  // the walkway on to it from the stairhead
  g.box(0, y - 0.5, 67.6, K.gap * 2, 0.49, 5.4, '#a5b1c8', { jitter: 0.02, bevel: 0 });
  for (const s of [-1, 1]) rail(g, [s * (K.gap + 0.05), y, 65.4], [s * (K.gap + 0.05), y, 68.1], 1.0, 3);
  // the lamp house: a stone drum, brass posts, a red dome with a gold ball and a weather-gull on top
  g.cyl(l.x, y, l.z, l.r - 0.1, l.r + 0.05, 1.05, 24, '#f7f3ea', { jitter: 0.02 }); g.cyl(l.x, y + 1.0, l.z, l.r + 0.12, l.r + 0.12, 0.16, 24, REDP, J0);
  for (let k = 0; k < 8; k++) { const a = (k / 8) * TAU + 0.39; g.box(l.x + Math.sin(a) * (l.r - 0.22), y + 1.1, l.z + Math.cos(a) * (l.r - 0.22), 0.11, 2.9, 0.11, BRASS, J0); }
  for (const yy of [1.14, 2.5, 3.95]) g.torus(l.x, y + yy, l.z, l.r - 0.22, 0.06, 28, 6, BRASS, { jitter: 0 });
  g.lathe(l.x, y + 3.98, l.z, [[l.r + 0.25, 0], [l.r + 0.2, 0.14], [l.r - 0.25, 0.75], [1.1, 1.2], [0.35, 1.5], [0, 1.55]], 24, REDP); g.sphere(l.x, y + 5.6, l.z, 0.24, C.gold, { detail: 1, jitter: 0 }); g.cyl(l.x, y + 5.7, l.z, 0.03, 0.03, 0.7, 5, IRON, J0);
  for (let k = 0; k < 7; k++) { const a = (k / 7) * TAU; g.sphere(l.x + Math.sin(a) * 1.3, y + 5.0, l.z + Math.cos(a) * 1.3, 0.55, SNOW, { detail: 1, sy: 0.4, jitter: 0.02 }); }
  for (let k = 0; k < 26; k++) { const a = (k / 26) * TAU, h = 0.25 + hsh(k, 3) * 0.45; L.ice.cyl(l.x + Math.sin(a) * (l.r + 0.19), y + 4.08 - h, l.z + Math.cos(a) * (l.r + 0.19), 0.06, 0, h, 5, C.iceLight, { jitter: 0.02 }); } // (all round the eaves)
}

// ------------------------------------------------------------------ what you see from up there
const FOG_Y = 12.6;
function outside(L, D) {
  const g = L.sky, st = roomOf(D, 'stair'), dn = roomOf(D, 'den'), sp = roomOf(D, 'steps'), K = roomOf(D, 'gallery').deck;
  // the sea of fog: flat far out, lumpy near the tower, with a hole for the building itself
  const X = [-420, -220, -120, -70, -40, -22, -8.5, -7.5, -2.7, 2.7, 7.5, 8.5, 22, 40, 70, 120, 220, 420], Z = [-330, -160, -80, -30, 0, 16, 28, 44, 56, 65, 82, 100, 122, 160, 220, 320, 500];
  const inB = (x, z) => (Math.abs(x) < 8.4 && z > 28 && z < 44) || (Math.abs(x) < 7.4 && z > 44 && z < 56) || (Math.abs(x) < 2.6 && z > 56 && z < 65), h = (x, z) => FOG_Y + Math.sin(x * 0.06 + 1) * Math.cos(z * 0.05) * Math.min(1.1, Math.hypot(x, z - 60) * 0.01);
  const c = (x, z) => { const k = 0.5 + 0.5 * Math.sin(x * 0.03 + z * 0.021); return [0.80 + k * 0.1, 0.84 + k * 0.08, 0.96]; };
  for (let i = 0; i < X.length - 1; i++) for (let j = 0; j < Z.length - 1; j++) { const a = X[i], b = X[i + 1], q = Z[j], w = Z[j + 1]; if (!inB((a + b) / 2, (q + w) / 2)) g.quad([a, h(a, w), w], [b, h(b, w), w], [b, h(b, q), q], [a, h(a, q), q], c((a + b) / 2, (q + w) / 2)); }
  for (let k = 0; k < 70; k++) { const a = hsh(k, 9) * TAU, d = 19 + Math.pow(hsh(9, k), 1.6) * 130, x = Math.cos(a) * d, z = 74 + Math.sin(a) * d, s = 3 + hsh(k, 2) * 4 + d * 0.05; if (Math.abs(x) < 12 && z < 68 && z > 20) continue; g.sphere(x, FOG_Y - s * 0.2, z, s, '#dfe6fb', { detail: 1, sx: 1.6, sy: 0.42, sz: 1.3, jitter: 0.02 }); }
  // the tower below the deck, and the roofs of the rooms you came up through, deep in snow
  g.cyl(K.x, FOG_Y - 4, K.z, K.r - 0.6, K.r - 3.4, 5.4, 32, '#f7f3ea', J0); g.cyl(K.x, FOG_Y - 0.6, K.z, K.r - 1.4, K.r - 2.2, 1.5, 32, REDP, J0);
  const roof = (r, ov) => { const t = roomTop(r) + 0.3; g.box((r.x0 + r.x1) / 2, FOG_Y - 3, (r.z0 + r.z1) / 2, r.x1 - r.x0 + 1.02, t - FOG_Y + 3, r.z1 - r.z0 + 0.02, '#f3efe6', { jitter: 0.02, bevel: 0 }); g.box((r.x0 + r.x1) / 2, t - 0.02, (r.z0 + r.z1) / 2, r.x1 - r.x0 + 1 + ov, 0.3, r.z1 - r.z0 + ov * 0.4, REDP, { jitter: 0.02 }); g.box((r.x0 + r.x1) / 2, t + 0.24, (r.z0 + r.z1) / 2, r.x1 - r.x0 + 1 + ov * 0.7, 0.42, r.z1 - r.z0 + ov * 0.3, SNOW, { jitter: 0.02, round: 0.45 }); };
  // (only their tops and outsides: the insides are the rooms' own)
  roof(st, 0.9); roof(dn, 0.8);
  for (const s of [-1, 1]) g.box(s * 2.72, FOG_Y - 3, 60.5, 0.06, roomTop(sp) - FOG_Y + 3, 9, '#f3efe6', { jitter: 0.02, bevel: 0 });
  g.box(0, roomTop(sp) + 0.28, 60.6, 6.4, 0.3, 9.6, REDP, { jitter: 0.02 }); g.box(0, roomTop(sp) + 0.54, 60.6, 6.2, 0.5, 9.4, SNOW, { jitter: 0.02, round: 0.45 });
  g.cyl(-5.4, 16, 52.6, 0.4, 0.4, 2.4, 10, '#a5503f', { jitter: 0.03, top: SNOW });
}

export function buildTower(D) {
  const L = { main: new GB(), ice: new GB(), glow: new GB(), sky: new GB() };
  shells(L, D); cellar(L, D); stair(L, D); den(L, D); steps(L, D); gallery(L, D); outside(L, D);
  return L;
}

// ------------------------------------------------------------------ the parts that change
export function buildSeal() { const g = new GB(); sealShape(g); return g; }
// a ship's bell, hung from its top at the origin
export function buildBell() {
  const g = new GB();
  g.pushT(0, 0.02, 0, 0, Math.PI / 2); g.torus(0, 0, 0, 0.09, 0.03, 14, 6, IRON, { jitter: 0 }); g.pop(); g.cyl(0, -0.16, 0, 0.05, 0.07, 0.12, 8, IRON, J0);
  g.lathe(0, -1.14, 0, [[0.62, 0], [0.6, 0.06], [0.47, 0.2], [0.4, 0.55], [0.36, 0.82], [0.2, 1.0], [0.07, 1.04], [0, 1.05]], 20, '#e3ad45'); g.torus(0, -1.08, 0, 0.6, 0.045, 20, 6, '#f6cf74', { jitter: 0 }); g.torus(0, -0.45, 0, 0.39, 0.03, 18, 5, '#b8862f', { jitter: 0 });
  g.cyl(0, -1.2, 0, 0.03, 0.03, 0.5, 5, IRON, J0); g.sphere(0, -1.22, 0, 0.13, IRON, { detail: 1, jitter: 0 });
  return g;
}
// one of Grumbleton's barrels, lying on its side (rolling along +z), stencilled and stuffed with snowballs
export function buildBarrel(r) {
  const g = new GB(); g.pushT(0, 0, 0, 0, 0, Math.PI / 2);
  g.lathe(0, -0.62, 0, [[r * 0.8, 0], [r * 0.96, 0.3], [r, 0.62], [r * 0.96, 0.94], [r * 0.8, 1.24]], 14, PLANK, { jitter: 0.05 });
  for (const y of [-0.5, -0.22, 0.14, 0.42]) g.cyl(0, y, 0, r * (Math.abs(y + 0.04) > 0.4 ? 0.93 : 1.02), r * (Math.abs(y + 0.04) > 0.4 ? 0.93 : 1.02), 0.08, 14, IRON, J0);
  for (const s of [-1, 1]) { g.cyl(0, s > 0 ? 0.54 : -0.6, 0, r * 0.8, r * 0.8, 0.06, 14, WOODD, J0); for (let k = 0; k < 5; k++) { const a = k * 1.3; g.sphere(Math.cos(a) * r * 0.42, s * 0.62, Math.sin(a) * r * 0.42, r * 0.33, '#ffffff', { detail: 1, jitter: 0.02 }); } }
  g.pop(); return g;
}
// the ice round the lamp (n: how many cracks), and the light itself
export function buildLampIce(l) {
  const g = new GB();
  g.cyl(0, 0.9, 0, l.r + 0.32, l.r + 0.45, 3.2, 11, C.ice, { jitter: 0.08 }); for (let k = 0; k < 16; k++) { const a = hsh(k, 2) * TAU, y = 0.6 + hsh(k, 3) * 3.0; g.sphere(Math.sin(a) * (l.r + 0.25), y, Math.cos(a) * (l.r + 0.25), 0.5 + hsh(k, 5) * 0.45, C.iceLight, { detail: 1, sy: 1.3, jitter: 0.1 }); }
  for (let k = 0; k < 9; k++) { const a = (k / 9) * TAU; g.pushT(Math.sin(a) * (l.r + 0.3), 0.3, Math.cos(a) * (l.r + 0.3), a, -0.35); g.cone(0, 0, 0, 0.4, 1.3 + hsh(k, 7) * 0.7, 5, C.iceLight, { jitter: 0.06 }); g.pop(); }
  return g;
}
export function buildLampCracks(l, n) {
  const g = new GB();
  for (let k = 0; k < 5 + n * 7; k++) { const a = hsh(k, n + 11) * TAU, y = 0.9 + hsh(k, n + 13) * 2.8, R = l.r + 0.62; g.pushT(Math.sin(a) * R, y, Math.cos(a) * R, a, 0, (hsh(k, 17) - 0.5) * 2.4); g.box(0, -0.4, 0, 0.05, 0.5 + hsh(k, 19) * 0.7, 0.05, '#fff1b8', { e: EMIT.GLOW, jitter: 0, bevel: 0 }); g.pop(); }
  return g;
}
export function buildLampLight(l) {
  const g = new GB(); g.cyl(0, 1.15, 0, l.r - 0.35, l.r - 0.35, 2.8, 18, '#fff0b0', { e: EMIT.GLOW, jitter: 0 });
  for (let k = 0; k < 5; k++) g.torus(0, 1.5 + k * 0.52, 0, l.r - 0.34, 0.07, 20, 5, '#ffffff', { e: EMIT.GLOW, jitter: 0 }); return g;
}
// the lens when it's dark: cold blue glass
export function buildLampDark(l) { const g = new GB(); g.cyl(0, 1.15, 0, l.r - 0.35, l.r - 0.35, 2.8, 18, '#8fb0d8', { jitter: 0.02 }); for (let k = 0; k < 5; k++) g.torus(0, 1.5 + k * 0.52, 0, l.r - 0.34, 0.07, 20, 5, '#b9d2ee', { jitter: 0 }); return g; }
// two long soft fans of light, turning about the origin (additive)
export function buildBeam(len = 60) { const g = new GB(); for (const s of [0, Math.PI]) { g.pushT(0, 0, 0, s, Math.PI / 2 - 0.03); g.lathe(0, 0, 0, [[0.9, 1.6], [6.5, len]], 12, [1, 0.92, 0.66]); g.pop(); } return g; }
// where Gullible's going to land: a soft lane on the deck with an arrowhead, one metre long (stretched to fit), along +z
export function buildLane() {
  const g = new GB(), c = hexToRgb('#ff6a5a');
  g.quad([-0.62, 0, 0], [-0.62, 0, 1], [0.62, 0, 1], [0.62, 0, 0], hexToRgb('#ffb0a4')); g.quad([-0.62, 0.004, 0], [-0.62, 0.004, 1], [-0.5, 0.004, 1], [-0.5, 0.004, 0], c); g.quad([0.5, 0.004, 0], [0.5, 0.004, 1], [0.62, 0.004, 1], [0.62, 0.004, 0], c); return g;
}
// the big wicker basket down to the ice, hung from a little crane
export function buildBasket() {
  const g = new GB(), gl = new GB();
  g.cyl(0, 0.05, 0, 0.95, 0.8, 0.85, 16, '#b98a52', { jitter: 0.06 }); g.cyl(0, 0.6, 0, 0.84, 0.84, 0.32, 16, '#6b4a2c', J0); g.torus(0, 0.92, 0, 0.93, 0.08, 20, 6, '#d2a566', { jitter: 0.03 }); for (let k = 0; k < 3; k++) g.torus(0, 0.2 + k * 0.24, 0, 0.84 + k * 0.05, 0.04, 18, 5, '#96683a', { jitter: 0.03 });
  for (let k = 0; k < 4; k++) { const a = (k / 4) * TAU + 0.4; pole(g, Math.cos(a) * 0.93, 0.9, Math.sin(a) * 0.93, 0, 2.68, 0, 0.022, 0.022, 6, '#d9c08a', J0); }
  g.cyl(0, 2.6, 0, 0.03, 0.03, 1.2, 5, IRON, J0); g.box(0.9, 3.75, 0, 2.3, 0.16, 0.16, REDP, { jitter: 0.02 }); g.box(1.95, 0, 0, 0.2, 3.9, 0.2, REDP, { jitter: 0.02 }); g.cyl(0, 3.55, -0.09, 0.2, 0.2, 0.18, 10, BRASS, J0);
  gl.torus(0, 0.06, 0, 1.12, 0.05, 28, 5, '#ffe08a', { e: EMIT.GLOW, jitter: 0 });
  return { g, gl };
}
