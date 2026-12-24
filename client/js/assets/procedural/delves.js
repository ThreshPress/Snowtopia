// Visuals for the delves (shared/world/delves.js, which the colliders come from too). Everything is built in the
// delve's own coordinates (origin at the entry, +z deeper in) and DelveView puts it at the delve's origin.
// The Icebound Workshop: the toy factory under Santa's Toy Works, frozen solid by Jack Frost. Warm brick, wood and
// brass under a crust of frost; frozen belts, a ribbon cannon stuck in ice, three cold boilers, and a clockwork hall.
//   main: the indoor material (walls, floors, furniture)   ice: packed ice (gates, icicles, frost crusts)
//   glow: unlit (lamp glass, embers, vent grates)
import { GB, EMIT, GQ } from '../../engine/geometry.js';
import { hexToRgb } from '../../engine/math3d.js';
import { C } from '../palette.js';
import { DOOR_H, tileGrid } from '../../../../shared/world/delves.js';
import { buildCave } from './hollow.js';
import { buildTower } from './lighthouse.js';
import { buildPalaceRooms } from './palace.js';

const TAU = Math.PI * 2, WALL = 0.5;
const mixHex = (a, b, t) => { const A = hexToRgb(a), B = hexToRgb(b); return '#' + A.map((v, i) => Math.round((v + (B[i] - v) * t) * 255).toString(16).padStart(2, '0')).join(''); };
const FROST = '#d6ebf8', BRICK = '#b8664a', MORTAR = '#8a4f3c', PLASTER = '#e8d6b6', WOOD = '#8a5e3c', WOODD = '#63412a', PLANK = '#a8794e', BRASS = '#d4a043', STEEL = '#7a8496';
const TOY = ['#e8364f', '#2fa45a', '#3d9bff', '#ffc93c', '#b56bff', '#ff8c2b', '#ff5c8a'];

// a cheap hash for stable "random" choices
const hsh = (a, b = 0) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };

// ------------------------------------------------------------------ the shell: floors, walls, ceilings, doorways
// each room has its own wall colour: warm cream at the top of the stairs, rosy in the Wrapping Room, sooty by the
// boilers, and frost-white in Jack's Clockwork Hall
const ROOM_WALL = { stairs: '#ead8b8', belts: '#e6d3b0', wrap: '#f2dad2', boiler: '#d8be98', hall: '#d3e2f0' };
const wallOf = (r) => ROOM_WALL[r.id] || PLASTER;
function shell(L, D) {
  const g = L.main, R = D.rooms;
  R.forEach((r, i) => {
    const w = r.x1 - r.x0, d = r.z1 - r.z0, cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2, PLASTER = wallOf(r);
    // floor: planks running deeper in, frostier toward the walls (the hall's floor is drawn tile by tile below)
    if (!r.tiles) {
      const n = Math.max(6, Math.round(w / 0.5)), pw = w / n;
      for (let k = 0; k < n; k++) {
        const x = r.x0 + pw * (k + 0.5), edge = 1 - Math.min(1, Math.min(x - r.x0, r.x1 - x) / 2.2);
        const base = k % 3 === 0 ? mixHex(PLANK, '#000000', 0.1) : k % 3 === 1 ? PLANK : mixHex(PLANK, '#ffffff', 0.06);
        g.box(x, -0.06, cz, pw, 0.06, d, mixHex(base, FROST, 0.18 + 0.45 * edge), { jitter: 0.03, bevel: 0 });
      }
    }
    // frost drifts along the foot of each side wall
    for (const sx of [r.x0 + 0.25, r.x1 - 0.25]) for (let z = r.z0 + 1; z < r.z1 - 0.5; z += 2.2) g.sphere(sx, 0, z + hsh(z, sx) * 0.6, 0.45 + hsh(sx, z) * 0.25, '#eef6fc', { detail: 1, sx: 0.8, sy: 0.35, sz: 1.6, cut: 0, jitter: 0.02 });
    // the ceiling (the collider's slab) and its beams
    g.box(cx, r.h - 0.3, cz, w + 0.02, 0.6, d + 0.02, '#8a6a4c', { jitter: 0.02, bevel: 0 });
    for (let z = r.z0 + 1.5; z < r.z1 - 0.5; z += 3) g.box(cx, r.h - 0.62, z, w, 0.32, 0.26, WOODD, { jitter: 0.03 });
    // side walls: wood wainscot, brick above with mortar courses, posts, a frosty skirting
    for (const s of [-1, 1]) {
      const x = s < 0 ? r.x0 - WALL / 2 : r.x1 + WALL / 2, fx = s < 0 ? r.x0 : r.x1;
      g.box(x, 0, cz, WALL, r.h, d + 0.02, PLASTER, { jitter: 0.02, bevel: 0 });
      g.box(fx - s * 0.04, 0, cz, 0.08, 1.25, d, WOOD, { jitter: 0.03, bevel: 0 });
      g.box(fx - s * 0.09, 1.2, cz, 0.12, 0.1, d, WOODD, { jitter: 0, bevel: 0 });
      g.box(fx - s * 0.1, 0, cz, 0.04, 0.28, d, FROST, { jitter: 0.02, bevel: 0 });
      // frost creeping down from the ceiling (the bays between the posts are dressed in dress() below)
      g.box(fx - s * 0.012, r.h - 1.3, cz, 0.024, 1.0, d, '#eef6fc', { jitter: 0.03, bevel: 0 });
      for (let z = r.z0 + 1.5; z < r.z1 - 0.5; z += 3) g.box(fx - s * 0.06, 0, z, 0.12, r.h - 0.3, 0.3, WOODD, { jitter: 0.03 });
    }
    // the wall at the start: solid in the first room, a doorway with a frame otherwise
    if (i === 0) g.box(cx, 0, r.z0 - WALL / 2, w + WALL * 2, r.h, WALL, PLASTER, { jitter: 0.02, bevel: 0 });
    else {
      const p = R[i - 1], X0 = Math.min(p.x0, r.x0) - WALL, X1 = Math.max(p.x1, r.x1) + WALL, H = Math.max(p.h, r.h), hw = r.door / 2, z = r.z0;
      g.box((X0 - hw) / 2, 0, z, -hw - X0, H, WALL, PLASTER, { jitter: 0.02, bevel: 0 });
      g.box((X1 + hw) / 2, 0, z, X1 - hw, H, WALL, PLASTER, { jitter: 0.02, bevel: 0 });
      g.box(0, DOOR_H, z, r.door, H - DOOR_H, WALL, PLASTER, { jitter: 0.02, bevel: 0 });
      // a chunky wooden frame round the doorway, on both faces, with a little brass lamp bracket
      for (const f of [-1, 1]) {
        const fz = z + f * (WALL / 2 + 0.05);
        for (const s of [-1, 1]) g.box(s * (hw + 0.13), 0, fz, 0.26, DOOR_H + 0.1, 0.12, WOODD, { jitter: 0.03 });
        g.box(0, DOOR_H, fz, r.door + 0.52, 0.3, 0.14, WOODD, { jitter: 0.03 });
        for (let k = 0; k < 7; k++) { L.ice.pushT(-hw + (k + 0.5) * (r.door / 7), DOOR_H + 0.02, fz + f * 0.03, 0, Math.PI); L.ice.cone(0, 0, 0, 0.06, 0.25 + hsh(i + f, k) * 0.25, 5, C.iceLight, { jitter: 0 }); L.ice.pop(); }
      }
    }
    if (i === R.length - 1) g.box(cx, 0, r.z1 + WALL / 2, w + WALL * 2, r.h, WALL, PLASTER, { jitter: 0.02, bevel: 0 });
    // the end walls get the same wainscot as the sides (round the doorways)
    const near = i === 0 ? { z: r.z0 + 0.04, hw: 0 } : { z: r.z0 + WALL / 2 + 0.04, hw: r.door / 2 };
    const far = i === R.length - 1 ? { z: r.z1 - 0.04, hw: 0 } : { z: r.z1 - WALL / 2 - 0.04, hw: R[i + 1].door / 2 };
    for (const f of [near, far]) for (const s of [-1, 1]) { const len = r.x1 - f.hw; if (len > 0.2) g.box(s * (f.hw + len / 2), 0, f.z, len, 1.25, 0.08, WOOD, { jitter: 0.03, bevel: 0 }); }
  });
}

// a patch of bare brick on a wall (x is the wall's surface, s which way it faces into the room)
function brickPatch(g, x, y, z, w, h, s) {
  g.box(x, y, z, 0.03, h, w, MORTAR, { jitter: 0, bevel: 0 });
  for (let row = 0, yy = y + 0.03; yy < y + h - 0.12; row++, yy += 0.2) {
    for (let zz = z - w / 2 + 0.03 + (row % 2) * 0.16; zz < z + w / 2 - 0.3; zz += 0.33) g.box(x - s * 0.025, yy, zz + 0.15, 0.03, 0.16, 0.29, hsh(zz, yy) > 0.5 ? BRICK : mixHex(BRICK, '#5a2a1e', 0.25), { jitter: 0.04, bevel: 0 });
  }
}

// icicles hanging from the beams (packed ice), denser deeper in
function icicles(L, D) {
  const g = L.ice;
  D.rooms.forEach((r, i) => {
    for (let z = r.z0 + 1.5; z < r.z1 - 0.5; z += 3) {
      const n = Math.round((r.x1 - r.x0) / (1.6 - i * 0.12));
      for (let k = 0; k < n; k++) {
        const x = r.x0 + 0.5 + (k + hsh(k, z)) * ((r.x1 - r.x0 - 1) / n), len = 0.25 + hsh(z, k) * (0.4 + i * 0.08);
        g.pushT(x, r.h - 0.62, z + (hsh(k + 3, z) - 0.5) * 0.18, 0, Math.PI); g.cone(0, 0, 0, 0.05 + len * 0.08, len, 5, C.iceLight, { jitter: 0.02 }); g.pop();
      }
    }
  });
}

// hanging lanterns at the delve's lamp lights (the fire lights belong to boilers and vents)
function lanterns(L, D) {
  const g = L.main, gl = L.glow;
  for (const l of D.lights) {
    if (l.fire) continue;
    const r = D.rooms.find((q) => l.z >= q.z0 && l.z <= q.z1) || D.rooms[0], top = r.h - 0.3, y = l.y;
    g.cyl(l.x, y + 0.42, l.z, 0.012, 0.012, Math.max(0.05, top - y - 0.42), 4, C.iron, { jitter: 0 });
    g.cyl(l.x, y + 0.3, l.z, 0.06, 0.2, 0.14, 8, BRASS, { jitter: 0 });
    g.cyl(l.x, y - 0.32, l.z, 0.2, 0.16, 0.08, 8, BRASS, { jitter: 0 });
    for (let k = 0; k < 4; k++) { const a = (k / 4) * TAU + Math.PI / 4; g.box(l.x + Math.cos(a) * 0.17, y - 0.25, l.z + Math.sin(a) * 0.17, 0.03, 0.55, 0.03, BRASS, { jitter: 0, bevel: 0 }); }
    gl.cyl(l.x, y - 0.24, l.z, 0.15, 0.15, 0.54, 8, '#cfe8ff', { jitter: 0 });
    gl.sphere(l.x, y + 0.02, l.z, 0.09, '#ffffff', { detail: 1 });
  }
}

// ------------------------------------------------------------------ furniture
function shelfUnit(g, p, i) {
  const x0 = p.x - p.w / 2, z0 = p.z - p.d / 2;
  g.box(p.x, 0, p.z, p.w, 0.12, p.d, WOODD, { jitter: 0.03 });
  for (const y of [0.72, p.h - 0.1]) g.box(p.x, y, p.z, p.w, 0.1, p.d, WOOD, { jitter: 0.03 });
  for (const sx of [x0 + 0.08, x0 + p.w - 0.08]) for (let z = z0 + 0.08; z <= z0 + p.d - 0.07; z += (p.d - 0.16) / Math.max(1, Math.round(p.d / 2))) g.box(sx, 0, z, 0.12, p.h, 0.12, WOODD, { jitter: 0.03 });
  // frozen toys on the shelves: blocks, balls, teddies, spinning tops, rocking horses
  for (const y of [0.12, 0.82]) for (let z = z0 + 0.45; z < z0 + p.d - 0.3; z += 0.62) {
    const k = Math.floor(hsh(z * 3 + y, i) * 5), c = TOY[Math.floor(hsh(z, y + i) * TOY.length)], x = p.x + (hsh(i, z) - 0.5) * p.w * 0.4;
    if (k === 0) g.box(x, y, z, 0.32, 0.32, 0.32, c, { jitter: 0.02 });
    else if (k === 1) g.sphere(x, y + 0.18, z, 0.18, c, { detail: 1 });
    else if (k === 2) { g.sphere(x, y + 0.16, z, 0.17, '#a8693f', { detail: 1 }); g.sphere(x, y + 0.42, z, 0.12, '#a8693f', { detail: 1 }); for (const s of [-1, 1]) g.sphere(x + s * 0.09, y + 0.52, z, 0.045, '#a8693f', { detail: 0 }); }
    else if (k === 3) { g.cone(x, y + 0.02, z, 0.16, 0.18, 10, c, { jitter: 0 }); g.pushT(x, y + 0.2, z, 0, Math.PI).cone(0, 0, 0, 0.16, 0.12, 10, c, { jitter: 0 }).pop(); g.cyl(x, y + 0.2, z, 0.02, 0.02, 0.16, 5, C.gold, { jitter: 0 }); }
    else { g.box(x, y + 0.12, z, 0.1, 0.18, 0.34, c, { jitter: 0.02 }); g.box(x, y + 0.28, z + 0.15, 0.1, 0.16, 0.1, c, { jitter: 0.02 }); g.box(x, y, z, 0.12, 0.05, 0.5, WOODD, { jitter: 0 }); }
  }
  // a crust of frost on top, with a few icicles off the front edge
  g.box(p.x, p.h, p.z, p.w + 0.04, 0.05, p.d + 0.04, '#eef6fc', { jitter: 0.02 });
}
function crate(g, p) {
  g.box(p.x, 0, p.z, p.w, p.h, p.d, '#9a6a42', { jitter: 0.03 });
  for (const s of [-1, 1]) { g.box(p.x + s * (p.w / 2 - 0.07), 0, p.z, 0.14, p.h + 0.01, p.d + 0.02, '#6e4a2c', { jitter: 0.02, bevel: 0 }); g.box(p.x, 0, p.z + s * (p.d / 2 - 0.07), p.w + 0.02, p.h + 0.01, 0.14, '#6e4a2c', { jitter: 0.02, bevel: 0 }); }
  g.box(p.x, p.h, p.z, p.w + 0.05, 0.08, p.d + 0.05, '#eef6fc', { jitter: 0.02 });
}
function wrapTable(g, p) {
  g.box(p.x, p.h - 0.1, p.z, p.w, 0.1, p.d, WOOD, { jitter: 0.03 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.box(p.x + sx * (p.w / 2 - 0.12), 0, p.z + sz * (p.d / 2 - 0.12), 0.12, p.h - 0.1, 0.12, WOODD, { jitter: 0.03 });
  // a spread sheet of paper, a fat roll of paper, a spool of ribbon, a couple of half-wrapped presents
  g.box(p.x - 0.3, p.h, p.z, p.w * 0.55, 0.012, p.d * 0.8, '#ff5c8a', { jitter: 0, bevel: 0 });
  g.pushT(p.x + p.w * 0.3, p.h + 0.09, p.z, 0, 0, Math.PI / 2).cyl(0, -p.d * 0.45, 0, 0.09, 0.09, p.d * 0.9, 12, '#3ddc84', { jitter: 0 }).pop();
  g.cyl(p.x - p.w * 0.38, p.h, p.z + p.d * 0.25, 0.12, 0.12, 0.1, 12, C.gold, { jitter: 0 });
  g.box(p.x - 0.2, p.h, p.z - 0.2, 0.36, 0.3, 0.36, '#3d9bff', { jitter: 0.02 });
  g.box(p.x - 0.2, p.h, p.z - 0.2, 0.08, 0.31, 0.37, C.gold, { jitter: 0, bevel: 0 });
}
function giftTower(g, p, i) {
  let y = 0, s = Math.min(p.w, p.d);
  for (let k = 0; y < p.h - 0.1; k++) {
    const h = Math.min(p.h - y, 0.5 + hsh(k, i) * 0.25), c = TOY[(k * 3 + i) % TOY.length], rib = TOY[(k * 3 + i + 3) % TOY.length], a = hsh(i, k) * 0.6;
    g.pushT(p.x, y, p.z, a);
    g.box(0, 0, 0, s, h, s, c, { jitter: 0.02 });
    g.box(0, 0, 0, s * 0.18, h + 0.01, s + 0.01, rib, { jitter: 0, bevel: 0 }); g.box(0, 0, 0, s + 0.01, h + 0.01, s * 0.18, rib, { jitter: 0, bevel: 0 });
    g.pop();
    y += h; s *= 0.8;
  }
  g.sphere(p.x, y + 0.06, p.z, 0.12, C.gold, { detail: 1 });
}
function coalCrate(g, p) {
  crate(g, { ...p, h: p.h - 0.12 });
  for (let k = 0; k < 16; k++) g.sphere(p.x + (hsh(k, 1) - 0.5) * (p.w - 0.3), p.h - 0.08, p.z + (hsh(k, 2) - 0.5) * (p.d - 0.3), 0.1 + hsh(k, 3) * 0.06, '#22252c', { detail: 0, noise: 0.25 });
}

// the staircase you came down, against the back wall: climbing toward a warm glow from the hatch above
function stairs(L, D) {
  const g = L.main, s = D.stair, r = D.rooms[0], n = 10, sd = s.d / n, sh = (r.h - 0.3) / n;
  for (let k = 0; k < n; k++) g.box(s.x, 0, r.z0 + s.d - sd * (k + 0.5), s.w, sh * (k + 1), sd + 0.01, k % 2 ? WOOD : mixHex(WOOD, '#ffffff', 0.06), { jitter: 0.03 });
  for (const sx of [-1, 1]) {
    g.box(s.x + sx * (s.w / 2 + 0.06), 0, r.z0 + s.d / 2, 0.12, r.h - 0.3, s.d, WOODD, { jitter: 0.03 });
    g.pushT(s.x + sx * (s.w / 2 + 0.06), 1.0 + (r.h - 0.3) / 2, r.z0 + s.d / 2, 0, Math.atan2(r.h - 0.3, s.d)).box(0, 0, -Math.hypot(r.h - 0.3, s.d) / 2, 0.08, 0.08, Math.hypot(r.h - 0.3, s.d), BRASS, { jitter: 0 }).pop();
  }
  // the hatch: warm light from the Toy Works upstairs
  L.glow.box(s.x, r.h - 0.32, r.z0 + 0.7, s.w - 0.2, 0.02, 1.2, '#ffd9a0', { jitter: 0, bevel: 0 });
}

// the frozen conveyor belts: steel frames, rollers, a dark belt glazed with ice, glowing arrows the way it runs
function belts(L, D) {
  const g = L.main, gi = L.ice, gl = L.glow;
  for (const c of D.conveyors) {
    const len = c.z1 - c.z0, cz = (c.z0 + c.z1) / 2;
    for (const s of [-1, 1]) g.box(c.x + s * (c.w / 2 - 0.06), 0, cz, 0.12, c.h + 0.06, len, STEEL, { jitter: 0.02 });
    g.box(c.x, c.h - 0.08, cz, c.w - 0.16, 0.08, len, '#2a2e38', { jitter: 0.02, bevel: 0 });
    for (const z of [c.z0 + 0.25, c.z1 - 0.25]) g.pushT(c.x, c.h - 0.2, z, 0, 0, Math.PI / 2).cyl(0, -c.w / 2, 0, 0.2, 0.2, c.w, 10, '#8a94a6', { jitter: 0 }).pop();
    for (let z = c.z0 + 1; z < c.z1 - 0.6; z += 2.1 + hsh(z, c.x) * 1.2) gi.box(c.x + (hsh(c.x, z) - 0.5) * 0.6, c.h, z, 0.7 + hsh(z, 1) * 0.5, 0.025, 0.8 + hsh(z, 2) * 0.9, C.iceLight, { jitter: 0, bevel: 0 });
    for (let z = c.z0 + 1.2; z < c.z1 - 0.8; z += 1.6) {
      gl.pushT(c.x, c.h + 0.012, z, c.dir < 0 ? Math.PI : 0);
      for (const s of [-1, 1]) gl.pushT(s * 0.18, 0, 0, s * -0.75).box(0, 0, 0, 0.09, 0.012, 0.45, '#8fd8ff', { jitter: 0, bevel: 0 }).pop();
      gl.pop();
    }
    // red end plates where the belt turns under
    for (const z of [c.z0 + 0.25, c.z1 - 0.25]) g.box(c.x, c.h - 0.07, z, c.w - 0.14, 0.075, 0.5, '#c8323f', { jitter: 0.02, bevel: 0 });
  }
}

// the three boilers: copper with brass bands, a firebox door facing the middle of the room, pipes up to the ceiling
function boilers(L, D) {
  const g = L.main, r = D.rooms.find((q) => q.id === 'boiler');
  D.boilers.forEach((b, i) => {
    const face = Math.atan2(0 - b.x, 69 - b.z);
    g.cyl(b.x, 0, b.z, b.r, b.r + 0.05, b.h, 18, '#b86a3a', { jitter: 0.02 });
    for (const y of [0.3, b.h * 0.5, b.h - 0.35]) g.cyl(b.x, y, b.z, b.r + 0.06, b.r + 0.06, 0.12, 18, BRASS, { jitter: 0 });
    g.sphere(b.x, b.h, b.z, b.r, '#a85e32', { detail: 1, sy: 0.4, cut: 0 });
    g.cyl(b.x, b.h, b.z, 0.22, 0.22, r.h - b.h, 10, '#8a5a3a', { jitter: 0 });
    g.pushT(b.x, 0, b.z, face);
    g.box(0, 0.35, b.r - 0.05, 0.95, 0.85, 0.24, '#3a3436', { jitter: 0.02 });
    g.box(0, 0.42, b.r + 0.06, 0.75, 0.68, 0.04, '#1a1416', { jitter: 0, bevel: 0 });
    // a pressure gauge
    g.pushT(0.55, 1.7, b.r + 0.02, 0, Math.PI / 2).cyl(0, 0, 0, 0.17, 0.17, 0.08, 14, BRASS, { jitter: 0 }).pop();
    g.box(0.55, 1.67, b.r + 0.11, 0.24, 0.24, 0.01, '#f4efe2', { jitter: 0, bevel: 0 });
    g.pop();
  });
}

// the hall: a floor of square tiles (they freeze into the rink), pillars with gears, cogs on the walls, a clock
function hall(L, D) {
  const g = L.main, gl = L.glow, r = D.rooms.find((q) => q.id === 'hall');
  tileGrid(r).forEach(([x0, z0, x1, z1], k) => {
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, chk = (Math.round(x0 / r.tiles) + Math.round(z0 / r.tiles)) % 2;
    g.box(cx, -0.06, cz, x1 - x0 - 0.04, 0.06, z1 - z0 - 0.04, chk ? '#e2d2b0' : '#8a5a3c', { jitter: 0.03, bevel: 0 });
    void k;
  });
  // the grout between tiles (one dark slab under them)
  g.box((r.x0 + r.x1) / 2, -0.1, (r.z0 + r.z1) / 2, r.x1 - r.x0, 0.05, r.z1 - r.z0, '#3a2e26', { jitter: 0, bevel: 0 });
  for (const p of D.pillars) {
    g.cyl(p.x, 0, p.z, p.r + 0.06, p.r + 0.12, 0.5, 16, BRASS, { jitter: 0.02 });
    g.cyl(p.x, 0.5, p.z, p.r - 0.1, p.r - 0.06, r.h - 1.6, 16, '#b3303e', { jitter: 0.02 });
    g.cyl(p.x, r.h - 1.1, p.z, p.r + 0.15, p.r - 0.1, 0.8, 16, BRASS, { jitter: 0.02 });
    for (const y of [3.2, 6.4]) gear(g, p.x, y, p.z, p.r + 0.05, 0.16, BRASS, 'y');
  }
  // big cogs on the side walls, a clock face on the far wall
  for (const s of [-1, 1]) for (const [z, y, rr] of [[84, 6.5, 2.0], [93, 8.2, 2.8], [102, 6, 1.8]]) { g.pushT(s * (r.x1 - 0.12), y, z, s * Math.PI / 2); gear(g, 0, 0, 0, rr, 0.24, s * z % 2 ? BRASS : '#b08040', 'z'); g.pop(); }
  g.pushT(0, 7.2, r.z1 + 0.01, Math.PI);
  g.pushT(0, 0, 0, 0, Math.PI / 2).cyl(0, 0, 0, 2.6, 2.6, 0.2, 32, BRASS, { jitter: 0 }).cyl(0, 0.2, 0, 2.3, 2.3, 0.04, 32, '#f4efe2', { jitter: 0, bevel: 0 }).pop();
  for (let k = 0; k < 12; k++) { const a = (k / 12) * TAU; g.box(Math.sin(a) * 1.95, Math.cos(a) * 1.95 - 0.15, 0.25, 0.12, 0.3, 0.04, '#3a2e26', { jitter: 0, bevel: 0 }); }
  // its hands: ten to two (as all good clocks in pictures are)
  for (const [a, len] of [[-0.95, 1.3], [1.05, 1.8]]) g.pushT(0, 0, 0.27, 0, 0, -a).box(0, 0, 0, 0.12, len, 0.03, '#3a2e26', { jitter: 0, bevel: 0 }).pop();
  g.sphere(0, 0, 0.29, 0.14, BRASS, { detail: 1 });
  g.pop();
  // the four warm vents: brass rings round glowing grates
  for (const v of D.vents) {
    g.cyl(v.x, -0.02, v.z, 1.15, 1.2, 0.06, 18, BRASS, { jitter: 0 });
    gl.cyl(v.x, -0.01, v.z, 1.0, 1.0, 0.06, 18, '#ff9a4a', { jitter: 0 });
    for (let k = -3; k <= 3; k++) g.box(v.x + k * 0.27, 0.0, v.z, 0.07, 0.07, 2 * Math.sqrt(Math.max(0, 1 - (k * 0.27) ** 2)), '#2a2224', { jitter: 0, bevel: 0 });
  }
  // the skylight Jack drops in through: a round of night or day sky in the ceiling, with a brass ring
  const A = D.arena;
  g.pushT(0, r.h - 0.31, A.cz - A.rz); for (let k = 0; k < 20; k++) { const a = (k / 20) * TAU, b = ((k + 1) / 20) * TAU; g.tri([0, 0, 0], [Math.cos(a) * 1.8, 0, Math.sin(a) * 1.8], [Math.cos(b) * 1.8, 0, Math.sin(b) * 1.8], hexToRgb('#ffffff'), EMIT.SKY); } g.pop();
  g.torus(0, r.h - 0.36, A.cz - A.rz, 1.85, 0.12, 24, 6, BRASS, { jitter: 0 });
}
// a cog: a disc with teeth. axis 'y' (lying flat round a pillar) or 'z' (standing on a wall)
function gear(g, x, y, z, R, t, col, axis) {
  const n = Math.max(8, Math.round(R * 7));
  if (axis === 'z') g.pushT(x, y, z, 0, Math.PI / 2); else g.pushT(x, y, z);
  g.cyl(0, -t / 2, 0, R, R, t, 24, col, { jitter: 0 });
  g.cyl(0, -t / 2 - 0.02, 0, R * 0.3, R * 0.3, t + 0.04, 12, mixHex(col, '#000000', 0.25), { jitter: 0 });
  for (let k = 0; k < n; k++) { const a = (k / n) * TAU; g.pushT(Math.cos(a) * (R + 0.08), -t / 2, Math.sin(a) * (R + 0.08), -a).box(0, 0, 0, 0.2, t, 0.18, col, { jitter: 0 }).pop(); }
  g.pop();
}

// ------------------------------------------------------------------ dressing (v0.23): what makes it Santa's workshop
// A little light bulb: two cones (cheap, and the glow hides the shape). It twinkles (EMIT.TWINKLE).
function bulb(g, x, y, z, r, col) {
  g.cone(x, y, z, r, r * 1.1, 5, col, { e: EMIT.TWINKLE, jitter: 0, caps: false });
  g.pushT(x, y, z, 0, Math.PI).cone(0, 0, 0, r, r * 0.9, 5, col, { e: EMIT.TWINKLE, jitter: 0, caps: false }).pop();
}
// a rope from a to b (points), as a thin cylinder
function rope(g, a, b, r, col, seg = 6) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], len = Math.hypot(dx, dy, dz);
  if (len < 1e-3) return;
  const ry = Math.atan2(dx, dz), rx = Math.atan2(Math.hypot(dx, dz), dy);
  g.pushT(a[0], a[1], a[2], ry, rx).cyl(0, 0, 0, r, r, len, seg, col, { jitter: 0.06, bevel: 0, caps: false }).pop();
}
// a garland swag of pine with fairy lights on it, sagging between two points
function swag(L, a, b, sag, k0) {
  const n = GQ.bevel ? 8 : 4, pts = []; // (Graphics: Low gets a plainer garland)
  for (let i = 0; i <= n; i++) { const t = i / n; pts.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t]); }
  for (let i = 0; i < n; i++) rope(L.main, pts[i], pts[i + 1], 0.085, i % 2 ? '#2f7a4a' : '#2a6e43', GQ.bevel ? 6 : 4);
  const len = Math.hypot(b[0] - a[0], b[2] - a[2]), m = Math.max(2, Math.round(len / 0.42));
  for (let i = 1; i < m; i++) {
    const t = i / m, x = a[0] + (b[0] - a[0]) * t, z = a[2] + (b[2] - a[2]) * t, y = a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t) - 0.1;
    bulb(L.main, x, y, z, 0.06, C.lights[(i + k0) % C.lights.length]);
  }
}
// pictures for the walls: a toy blueprint, a framed painting of a toy, a notice board. On a side wall at fx (its
// surface), facing s (-1: the room is +x of it), centred at (y, z).
function blueprint(g, fx, s, y, z, w, h, k) {
  const x = (o) => fx - s * o;
  g.box(x(0.05), y - h / 2, z, 0.06, h, w, WOODD, { jitter: 0.02, bevel: 0 });
  g.box(x(0.085), y - h / 2 + 0.07, z, 0.01, h - 0.14, w - 0.14, '#2d63ad', { jitter: 0, bevel: 0 });
  const L = (y0, z0, hh, ww) => g.box(x(0.095), y0, z0, 0.006, hh, ww, '#dff0ff', { jitter: 0, bevel: 0 });
  // a grid, then a toy drawn in white lines: a train (k 0), a rocking horse (1) or a robot (2)
  for (let q = 1; q < 4; q++) L(y - h / 2 + 0.07 + (h - 0.14) * q / 4, z, 0.008, w - 0.14);
  if (k === 0) { L(y - 0.12, z - 0.15, 0.03, 0.7); L(y + 0.15, z - 0.15, 0.03, 0.7); L(y - 0.12, z - 0.5, 0.3, 0.03); L(y - 0.12, z + 0.2, 0.3, 0.03); L(y + 0.15, z + 0.05, 0.25, 0.03); L(y + 0.4, z + 0.05, 0.03, 0.32); g.cyl(x(0.1), y - 0.26, z - 0.32, 0.1, 0.1, 0.006, 10, '#dff0ff', { jitter: 0 }); }
  else if (k === 1) { L(y + 0.02, z - 0.32, 0.03, 0.64); L(y + 0.02, z + 0.3, 0.32, 0.03); L(y + 0.32, z + 0.3, 0.03, 0.2); L(y - 0.2, z - 0.25, 0.22, 0.03); L(y - 0.2, z + 0.2, 0.22, 0.03); L(y - 0.24, z - 0.42, 0.03, 0.84); }
  else { L(y - 0.25, z - 0.18, 0.42, 0.03); L(y - 0.25, z + 0.18, 0.42, 0.03); L(y + 0.17, z - 0.18, 0.03, 0.39); L(y - 0.25, z - 0.18, 0.03, 0.39); L(y + 0.2, z - 0.1, 0.18, 0.03); L(y + 0.2, z + 0.1, 0.18, 0.03); L(y + 0.38, z - 0.1, 0.03, 0.23); }
}
function painting(g, fx, s, y, z, w, h, k) {
  const x = (o) => fx - s * o, col = TOY[k % TOY.length];
  g.box(x(0.05), y - h / 2, z, 0.06, h, w, BRASS, { jitter: 0.02, bevel: 0 });
  g.box(x(0.085), y - h / 2 + 0.08, z, 0.01, h - 0.16, w - 0.16, k % 2 ? '#fbf3e0' : '#e4f1fb', { jitter: 0, bevel: 0 });
  const fl = { detail: 0, sx: 0.12, jitter: 0 };
  if (k % 3 === 0) { // a teddy
    g.sphere(x(0.1), y - 0.08, z, 0.2, '#a8693f', fl); g.sphere(x(0.1), y + 0.2, z, 0.14, '#a8693f', fl);
    for (const q of [-1, 1]) g.sphere(x(0.1), y + 0.31, z + q * 0.11, 0.05, '#a8693f', fl);
    g.sphere(x(0.12), y + 0.07, z, 0.05, col, fl);
  } else if (k % 3 === 1) { // a present
    g.box(x(0.1), y - 0.25, z, 0.03, 0.4, 0.46, col, { jitter: 0, bevel: 0 });
    g.box(x(0.115), y - 0.25, z, 0.01, 0.41, 0.08, C.gold, { jitter: 0, bevel: 0 });
    for (const q of [-1, 1]) g.sphere(x(0.12), y + 0.2, z + q * 0.09, 0.08, C.gold, fl);
  } else { // a Christmas tree with a star
    for (let t = 0; t < 3; t++) g.pushT(x(0.1), y - 0.28 + t * 0.16, z, 0, 0, s * Math.PI / 2).cone(0, -0.01, 0, 0.3 - t * 0.07, 0.03, 3, '#2fa45a', { jitter: 0, a0: Math.PI / 2 }).pop();
    g.sphere(x(0.12), y + 0.3, z, 0.06, C.gold, { ...fl, e: EMIT.GLOW });
  }
}
function noticeBoard(g, fx, s, y, z, w, h, k) {
  const x = (o) => fx - s * o;
  g.box(x(0.05), y - h / 2, z, 0.06, h, w, WOODD, { jitter: 0.02, bevel: 0 });
  g.box(x(0.085), y - h / 2 + 0.06, z, 0.01, h - 0.12, w - 0.12, '#c08a5a', { jitter: 0.04, bevel: 0 });
  // little notes and lists pinned up at slight angles (the Nice List, wrapping orders, a drawing of Jack...)
  for (let q = 0; q < 5; q++) {
    const zz = z + (hsh(q, k) - 0.5) * (w - 0.45), yy = y + (hsh(k, q) - 0.5) * (h - 0.4);
    g.pushT(x(0.098), yy, zz, 0, (hsh(q + k, 3) - 0.5) * 0.5).box(0, -0.13, 0, 0.006, 0.26, 0.2, ['#fff8e6', '#ffe08a', '#bfe6ff', '#ffd0dc'][(q + k) % 4], { jitter: 0, bevel: 0 }).pop();
    g.sphere(x(0.105), yy + 0.1, zz, 0.025, TOY[(q * 2 + k) % TOY.length], { detail: 0, jitter: 0 });
  }
}
// a wooden sign over a doorway with a picture of what's through it
function doorSign(L, z, f, kind) {
  const g = L.main, y = DOOR_H + 0.32, zz = z + f * (WALL / 2 + 0.1);
  g.box(0, y, zz, 1.5, 0.78, 0.08, WOODD, { jitter: 0.03 });
  g.box(0, y + 0.07, zz + f * 0.045, 1.32, 0.64, 0.02, '#f4e6c8', { jitter: 0.02, bevel: 0 });
  const zf = zz + f * 0.07, cy = y + 0.39;
  if (kind === 'belts') for (const dx of [-0.3, 0.05]) for (const q of [-1, 1]) g.pushT(dx, cy, zf, 0, 0, q * 0.8).box(0, -0.15, 0, 0.09, 0.3, 0.03, '#3d9bff', { jitter: 0, bevel: 0 }).pop();
  else if (kind === 'wrap') { g.box(-0.22, cy - 0.22, zf, 0.44, 0.38, 0.04, '#e8364f', { jitter: 0 }); g.box(-0.22, cy - 0.22, zf + f * 0.02, 0.08, 0.39, 0.04, C.gold, { jitter: 0, bevel: 0 }); for (const q of [-1, 1]) g.sphere(q * 0.1 - 0.22, cy + 0.2, zf, 0.09, C.gold, { detail: 1, sz: 0.4, jitter: 0 }); g.sphere(0.3, cy, zf, 0.13, '#3ddc84', { detail: 1, sz: 0.4, jitter: 0 }); }
  else if (kind === 'boiler') { g.cone(0, cy - 0.25, zf, 0.2, 0.5, 7, '#ff8a2a', { e: EMIT.GLOW, jitter: 0 }); g.cone(0, cy - 0.25, zf + f * 0.04, 0.11, 0.32, 7, '#ffe07a', { e: EMIT.GLOW, jitter: 0 }); }
  else if (kind === 'hall') { g.pushT(0, cy, zf); gear(g, 0, 0, 0, 0.22, 0.05, BRASS, 'z'); g.pop(); for (const q of [-1, 1]) g.sphere(q * 0.45, cy, zf, 0.07, '#bfe6ff', { detail: 1, jitter: 0, e: EMIT.GLOW }); }
}
// a stretch of carpet runner: red with a gold edge, lying flat on the floor
function runner(g, x, z0, z1, w) {
  const cz = (z0 + z1) / 2, d = z1 - z0;
  g.box(x, 0, cz, w - 0.24, 0.022, d - 0.24, '#b02a3a', { jitter: 0.03, bevel: 0 });
  for (const q of [-1, 1]) { g.box(x + q * (w / 2 - 0.06), 0, cz, 0.12, 0.022, d, '#e0b04a', { jitter: 0.02, bevel: 0 }); g.box(x, 0, cz + q * (d / 2 - 0.06), w - 0.24, 0.022, 0.12, '#e0b04a', { jitter: 0.02, bevel: 0 }); }
  // a row of white snowflake dots down the middle
  for (let z = z0 + 0.7; z < z1 - 0.5; z += 1.1) g.cyl(x, 0.02, z, 0.13, 0.13, 0.008, 8, '#f6e9d0', { jitter: 0, bevel: 0 });
}
function dress(L, D) {
  const g = L.main, R = D.rooms;
  R.forEach((r, i) => {
    for (const s of [-1, 1]) {
      const fx = s < 0 ? r.x0 : r.x1;
      // the wrapping room's walls are papered in candy stripes
      if (r.id === 'wrap') for (let z = r.z0 + 0.2; z < r.z1 - 0.2; z += 0.6) g.box(fx - s * 0.01, 1.32, z + 0.15, 0.02, r.h - 2.65, 0.3, '#f5c2cc', { jitter: 0.02, bevel: 0 });
      if (r.id === 'hall') for (let z = r.z0 + 0.5; z < r.z1 - 0.4; z += 1.0) g.box(fx - s * 0.01, 1.32, z, 0.02, r.h - 2.65, 0.14, '#eaf3fb', { jitter: 0.02, bevel: 0 });
      // the bays between the posts: a picture, a notice board or a patch of bare brick
      const posts = []; for (let z = r.z0 + 1.5; z < r.z1 - 0.5; z += 3) posts.push(z);
      for (let k = 0; k + 1 < posts.length; k++) {
        const z = (posts[k] + posts[k + 1]) / 2, hh = hsh(z * 1.7, s + i * 3);
        if (r.id === 'hall') continue; // (the hall has its cogs and banners)
        const y = Math.min(2.6, r.h - 2.6);
        if (hh < 0.34) blueprint(g, fx, s, y + 0.05, z, 1.3, 0.95, (k + i) % 3);
        else if (hh < 0.6) painting(g, fx, s, y + 0.1, z, 0.95, 1.05, k * 2 + i + (s > 0 ? 1 : 0));
        else if (hh < 0.8) noticeBoard(g, fx, s, y, z, 1.4, 0.9, k + i * 5);
        else brickPatch(g, fx - s * 0.015, 1.9, z, 1.6, Math.min(1.6, r.h - 4.2), s);
      }
      // garlands with fairy lights swagging from post to post, just under the frost
      const gy = r.h - 1.45;
      for (let k = 0; k + 1 < posts.length; k++) swag(L, [fx - s * 0.08, gy, posts[k]], [fx - s * 0.08, gy, posts[k + 1]], 0.38, k * 2 + i);
      // a red bow on each post where two swags meet
      for (const z of posts) { const x = fx - s * 0.2; g.sphere(x, gy - 0.02, z - 0.09, 0.09, '#d62f45', { detail: 0, sx: 0.5, jitter: 0 }); g.sphere(x, gy - 0.02, z + 0.09, 0.09, '#d62f45', { detail: 0, sx: 0.5, jitter: 0 }); g.sphere(x - s * 0.02, gy - 0.02, z, 0.05, '#a81f33', { detail: 0, jitter: 0 }); }
    }
    // garlands along the end walls too, either side of the doorways
    const ends = [{ z: i === 0 ? r.z0 + 0.08 : r.z0 + WALL / 2 + 0.08, hw: i === 0 ? -1 : r.door / 2 }, { z: i === R.length - 1 ? r.z1 - 0.08 : r.z1 - WALL / 2 - 0.08, hw: i === R.length - 1 ? -1 : R[i + 1].door / 2 }];
    for (const e of ends) {
      const gy = r.h - 1.45, spans = e.hw < 0 ? [[r.x0 + 0.3, r.x1 - 0.3]] : [[r.x0 + 0.3, -e.hw - 0.95], [e.hw + 0.95, r.x1 - 0.3]];
      for (const [a, b] of spans) { const n = Math.ceil((b - a) / 3); if (b - a < 0.8) continue; for (let k = 0; k < n; k++) swag(L, [a + (b - a) * k / n, gy, e.z], [a + (b - a) * (k + 1) / n, gy, e.z], 0.34, k + i * 2); }
    }
    // each doorway: lights over the frame on both sides, and a sign saying what's through it
    if (i > 0) {
      const hw = r.door / 2;
      for (const f of [-1, 1]) swag(L, [-hw - 0.2, DOOR_H + 0.28, r.z0 + f * (WALL / 2 + 0.16)], [hw + 0.2, DOOR_H + 0.28, r.z0 + f * (WALL / 2 + 0.16)], 0.16, i * 3 + f);
      doorSign(L, r.z0, -1, r.id);
    }
  });
  // carpet runners down the rooms you walk through
  const rm = (id) => R.find((q) => q.id === id);
  if (rm('stairs')) runner(g, 0, 3.0, rm('stairs').z1 - 0.3, 2.0);
  if (rm('wrap')) runner(g, 0, rm('wrap').z0 + 0.6, 56.0, 1.9);
  if (rm('boiler')) runner(g, 0, rm('boiler').z0 + 0.6, 73.4, 1.9);
  // the hall: banners, organ pipes round the clock, ice growing in the corners, baubles, lights round the pillars
  const H = rm('hall');
  if (H) {
    for (const s of [-1, 1]) for (const z of [88.5, 97.5]) {
      const x = s < 0 ? H.x0 + 0.06 : H.x1 - 0.06, xf = (o) => x - s * o;
      g.box(x, 4.4, z, 0.05, 5.0, 1.7, '#b3283a', { jitter: 0.02, bevel: 0 });
      for (const q of [-1, 1]) g.box(xf(0.035), 4.4, z + q * 0.78, 0.03, 5.0, 0.14, '#e0b04a', { jitter: 0, bevel: 0 });
      g.box(xf(0.035), 9.25, z, 0.03, 0.16, 1.7, '#e0b04a', { jitter: 0, bevel: 0 });
      g.cyl(xf(0.04), 9.38, z - 1.05, 0.05, 0.05, 0.1, 6, BRASS, { jitter: 0 });
      rope(g, [xf(0.05), 9.42, z - 1.0], [xf(0.05), 9.42, z + 1.0], 0.045, BRASS);
      // a snowflake on it, and a gold tassel
      for (let q = 0; q < 3; q++) g.pushT(xf(0.04), 7.3, z, 0, q * Math.PI / 3).box(0, -0.55, 0, 0.02, 1.1, 0.1, '#ffffff', { jitter: 0, bevel: 0 }).pop();
      g.sphere(xf(0.06), 7.3, z, 0.1, '#ffffff', { detail: 1, sx: 0.3, jitter: 0 });
      g.cone(xf(0.03), 4.0, z, 0.12, 0.42, 8, '#e0b04a', { jitter: 0 });
    }
    // organ pipes on the far wall either side of the clock
    for (const s of [-1, 1]) for (let k = 0; k < 6; k++) {
      const x = s * (3.4 + k * 0.62), top = 10.6 - Math.abs(k - 1.5) * 0.9 - k * 0.25, z = H.z1 - 0.23;
      g.cyl(x, 2.6, z, 0.24, 0.24, top - 2.6, 12, k % 2 ? BRASS : '#c4903c', { jitter: 0.02 });
      g.cyl(x, top, z, 0.27, 0.24, 0.12, 12, '#a87a2e', { jitter: 0 });
      g.box(x, 3.4 + (k % 3) * 0.3, z - 0.21, 0.18, 0.12, 0.08, '#3a2e26', { jitter: 0, bevel: 0 });
      g.box(x, 2.4, z + 0.1, 0.3, 0.2, 0.3, WOODD, { jitter: 0.02 });
    }
    // Jack's ice creeping in from the corners
    for (const [cx, cz] of [[H.x0 + 0.7, H.z0 + 0.8], [H.x1 - 0.7, H.z0 + 0.8], [H.x0 + 0.7, H.z1 - 0.8], [H.x1 - 0.7, H.z1 - 0.8]]) {
      for (let k = 0; k < 7; k++) {
        const a = hsh(k, cx) * TAU, rr = 0.15 + hsh(cz, k) * 0.55, h = 0.9 + hsh(k, cz) * 2.0;
        L.ice.pushT(cx + Math.cos(a) * rr, 0, cz + Math.sin(a) * rr, a, (hsh(k + 7, cx) - 0.3) * 0.5).cyl(0, 0, 0, 0, 0.18 + hsh(cx, k) * 0.22, h, 6, k % 3 ? C.iceLight : '#e8f6ff', { jitter: 0.03 }).pop();
      }
    }
    // giant baubles hanging from the beams
    [[-4.2, 86, 9.6, '#d62f45'], [4.2, 86, 9.9, '#e0b04a'], [-9.5, 90, 9.2, '#2fa45a'], [9.5, 90, 9.4, '#d62f45'], [-4.5, 100, 9.7, '#e0b04a'], [4.5, 100, 9.3, '#2fa45a'], [-9.5, 97, 9.8, '#3d9bff'], [9.5, 97, 9.1, '#e0b04a']].forEach(([x, z, y, c], k) => {
      g.cyl(x, y + 0.4, z, 0.012, 0.012, H.h - 0.3 - (y + 0.4), 4, C.iron, { jitter: 0 });
      g.sphere(x, y, z, 0.42 + (k % 3) * 0.06, c, { detail: 2, jitter: 0 });
      g.cyl(x, y + 0.36, z, 0.1, 0.1, 0.12, 8, BRASS, { jitter: 0 });
    });
    // fairy lights spiralling up the pillars
    for (const p of D.pillars) {
      const rr = p.r - 0.02, n = 70;
      for (let k = 0; k < n; k++) { const t = k / n, a = t * TAU * 3.2, y = 0.9 + t * (H.h - 2.8); bulb(g, p.x + Math.cos(a) * rr, y, p.z + Math.sin(a) * rr, 0.05, C.lights[k % C.lights.length]); }
    }
  }
}

// ------------------------------------------------------------------ the static build of a delve
export function buildDelve(D) {
  if (D.style === 'cave') return buildCave(D); // Thunderpaw's Hollow (hollow.js)
  if (D.style === 'tower') return buildTower(D); // the lighthouse (lighthouse.js)
  if (D.style === 'palace') return buildPalaceRooms(D); // the Frost Palace (palace.js), room by room
  const L = { main: new GB(), ice: new GB(), glow: new GB() };
  shell(L, D); dress(L, D); icicles(L, D); lanterns(L, D);
  if (D.stair) stairs(L, D);
  if (D.conveyors) belts(L, D);
  (D.props || []).forEach((p, i) => { if (p.k === 'shelf') shelfUnit(L.main, p, i); else if (p.k === 'crate') crate(L.main, p); else if (p.k === 'table') wrapTable(L.main, p); else if (p.k === 'gifts') giftTower(L.main, p, i); else if (p.k === 'coal') coalCrate(L.main, p); });
  if (D.boilers) boilers(L, D);
  if (D.arena) hall(L, D);
  return L;
}

// ------------------------------------------------------------------ the parts that change
// an ice wall in a doorway (packed ice with frost swirls and icicles along the top)
export function buildIceGate(D, g0) {
  const g = new GB(), w = g0.w;
  g.box(0, 0, 0, w + 0.2, DOOR_H, 0.7, C.ice, { jitter: 0.05, top: C.iceLight });
  for (let k = 0; k < 9; k++) g.sphere((hsh(k, 7) - 0.5) * w, 0.4 + hsh(k, 8) * (DOOR_H - 0.8), (hsh(k, 9) > 0.5 ? 1 : -1) * 0.36, 0.25 + hsh(k, 6) * 0.3, C.iceLight, { detail: 1, sz: 0.25, jitter: 0.02 });
  for (let k = 0; k < 8; k++) g.cone(-w / 2 + (k + 0.5) * (w / 8), DOOR_H, (hsh(k, 3) - 0.5) * 0.3, 0.14, 0.35 + hsh(k, 4) * 0.25, 5, C.iceLight, { jitter: 0.02 });
  return g;
}
// the heap of frozen ribbon rolls (gate g2): colourful rolls stacked up, glazed with ice
export function buildRolls(D, g0) {
  const g = new GB(), w = g0.x1 - g0.x0, d = g0.z1 - g0.z0;
  let k = 0;
  for (let row = 0, y = 0; y < g0.h - 0.3; row++) {
    const n = Math.max(1, Math.round((w - row * 0.9) / 0.85)), rr = 0.4;
    for (let i = 0; i < n; i++) {
      const x = -((n - 1) * 0.85) / 2 + i * 0.85, c = TOY[k++ % TOY.length];
      g.pushT(x, y + rr, 0, 0, Math.PI / 2);
      g.cyl(0, -d / 2 + 0.05, 0, rr, rr, d - 0.1, 14, c, { jitter: 0.02 });
      g.cyl(0, -d / 2 + 0.04, 0, 0.12, 0.12, d - 0.08, 8, '#f4efe2', { jitter: 0 });
      g.pop();
    }
    y += 0.72;
  }
  // the ice glaze over it all
  g.box(0, 0, 0, w, 0.25, d, C.iceLight, { jitter: 0.02 });
  for (let i = 0; i < 6; i++) g.sphere((hsh(i, 1) - 0.5) * w * 0.8, 0.8 + hsh(i, 2) * 2.6, (hsh(i, 3) - 0.5) * d * 0.9, 0.35, C.iceLight, { detail: 1, sy: 0.5, jitter: 0.02 });
  return g;
}
// the ribbon cannon: a red and gold barrel on a wheeled carriage, a big spool of ribbon; and the ice it's stuck in
export function buildCannon() {
  const g = new GB();
  g.box(0, 0.15, 0, 0.9, 0.35, 1.3, WOODD, { jitter: 0.02 });
  for (const s of [-1, 1]) for (const z of [-0.45, 0.45]) g.pushT(s * 0.52, 0.32, z, 0, 0, Math.PI / 2).cyl(0, -0.08, 0, 0.32, 0.32, 0.16, 14, '#c8323f', { jitter: 0 }).cyl(0, -0.1, 0, 0.1, 0.1, 0.2, 8, C.gold, { jitter: 0 }).pop();
  g.pushT(0, 0.85, 0, 0, Math.PI / 2 - 0.35);
  g.cyl(0, -0.55, 0, 0.3, 0.36, 1.5, 16, '#e8364f', { jitter: 0 });
  for (const y of [-0.45, 0.2, 0.85]) g.cyl(0, y, 0, 0.37, 0.37, 0.1, 16, C.gold, { jitter: 0 });
  g.cyl(0, 0.95, 0, 0.36, 0.3, 0.12, 16, C.gold, { jitter: 0 });
  g.pop();
  g.pushT(0, 0.85, -0.55, 0, 0, Math.PI / 2).cyl(0, -0.3, 0, 0.28, 0.28, 0.6, 14, '#3ddc84', { jitter: 0 }).cyl(0, -0.32, 0, 0.1, 0.1, 0.64, 8, C.gold, { jitter: 0 }).pop();
  return g;
}
export function buildCannonIce() {
  const g = new GB();
  g.box(0, 0, 0, 2.0, 1.75, 2.1, C.ice, { jitter: 0.05, top: C.iceLight });
  for (let k = 0; k < 6; k++) g.sphere((hsh(k, 1) - 0.5) * 1.8, 0.3 + hsh(k, 2) * 1.2, (hsh(k, 3) - 0.5) * 1.9, 0.35, C.iceLight, { detail: 1, jitter: 0.02 });
  return g;
}
// a boiler's frost crust (shown while it's cold) and its fire (shown once it's lit)
export function buildBoilerIce(b) {
  const g = new GB();
  g.cyl(0, 0, 0, b.r + 0.08, b.r + 0.12, 0.9, 18, '#eef6fc', { jitter: 0.03 });
  for (let k = 0; k < 10; k++) { const a = (k / 10) * TAU; g.pushT(Math.cos(a) * (b.r + 0.08), b.h - 0.35, Math.sin(a) * (b.r + 0.08), 0, Math.PI); g.cone(0, 0, 0, 0.07, 0.3 + hsh(k, 5) * 0.3, 5, C.iceLight, { jitter: 0 }); g.pop(); }
  return g;
}
export function buildFire() {
  const g = new GB();
  for (let k = 0; k < 5; k++) { const x = (k - 2) * 0.13; g.cone(x, 0, 0, 0.14, 0.4 + (2 - Math.abs(k - 2)) * 0.12, 6, k % 2 ? '#ffd24a' : '#ff7a2a', { jitter: 0 }); }
  g.sphere(0, 0.05, 0, 0.3, '#ffb347', { detail: 1, sy: 0.4 });
  return g;
}
// the lift out of the hall (appears once Jack is beaten): a golden cage on a glowing platform
export function buildLift() {
  const g = new GB(), gl = new GB();
  g.cyl(0, 0, 0, 1.5, 1.55, 0.15, 20, BRASS, { jitter: 0 });
  gl.cyl(0, 0.15, 0, 1.3, 1.3, 0.03, 20, '#ffe39a', { jitter: 0 });
  for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU + 0.5; g.cyl(Math.cos(a) * 1.45, 0.15, Math.sin(a) * 1.45, 0.06, 0.06, 3.2, 6, BRASS, { jitter: 0 }); }
  g.torus(0, 3.35, 0, 1.45, 0.08, 24, 5, BRASS, { jitter: 0 });
  g.cone(0, 3.35, 0, 1.6, 0.8, 16, '#c8323f', { jitter: 0 });
  g.sphere(0, 4.2, 0, 0.16, C.gold, { detail: 1 });
  // a big arrow pointing up
  gl.pushT(0, 1.9, 0); gl.box(0, -0.5, 0, 0.22, 0.8, 0.22, '#ffe39a', { jitter: 0, bevel: 0 }); gl.cone(0, 0.3, 0, 0.42, 0.55, 4, '#ffe39a', { jitter: 0 }); gl.pop();
  return { g, gl };
}
// the rink: a glassy sheet over the hall's tiles, leaving round warm patches by the vents
export function buildRink(D) {
  const g = new GB(), r = D.rooms.find((q) => q.id === D.arena.room);
  for (const [x0, z0, x1, z1] of tileGrid(r)) {
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    if (D.vents.some((v) => Math.hypot(cx - v.x, cz - v.z) < D.ventR)) continue;
    g.box(cx, 0.0, cz, x1 - x0 + 0.01, 0.035, z1 - z0 + 0.01, hsh(cx, cz) > 0.5 ? C.iceLight : '#c6ecfb', { jitter: 0.02, bevel: 0 });
  }
  return g;
}
// a scrap of the old invitation: a curled, torn piece of cream paper with swirly writing (and a soft glow round it)
export function buildScrap() {
  const g = new GB();
  for (let k = 0; k < 6; k++) { const u = k / 5, a = (u - 0.5) * 0.9; g.pushT(Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35 + 0.35, a).box(0, -0.22, 0, 0.16, 0.44 - (k === 5 ? 0.12 : 0) - (k === 0 ? 0.06 : 0), 0.015, '#f4e6c4', { jitter: 0.03, bevel: 0 }).pop(); }
  for (let k = 0; k < 4; k++) g.box(-0.02 + (k % 2) * 0.03, 0.08 - k * 0.07, 0.012, 0.22 - (k % 2) * 0.08, 0.015, 0.004, '#8a4a2a', { jitter: 0, bevel: 0 });
  return g;
}
