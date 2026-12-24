// Visuals for Thunderpaw's Hollow (v0.24): steam caves climbing up through the mountain. Built in the delve's own
// coordinates like the Workshop (shared/world/delves.js has the rooms; the colliders come from there too).
//   main: the cave (rock, snow, wood)   ice: packed ice (icicles, the walkway, frozen falls)   glow: unlit (embers)
// The parts that change (the pine Bjorn fells, the goats, the ice plugs, the frozen pool, the chute) are built by
// the functions after buildCave, and DelveView moves them.
import { hsh, bulge } from './rocks.js';
import { GB, EMIT, GQ } from '../../engine/geometry.js';
import { hexToRgb } from '../../engine/math3d.js';
import { C } from '../palette.js';
import { DOOR_H, roomY, roomLo, roomTop, roomOf, floorAt } from '../../../../shared/world/delves.js';

const TAU = Math.PI * 2, WALL = 0.5;
// (warm granite with a touch of lavender, so the cave isn't all one cold blue: the snow, ice and crystals carry the blue)
const ROCK = '#80778a', ROCKD = '#5f5869', ROCKL = '#a0978f', SNOW = '#eef3fb', SNOWS = '#d8e2f2', STONE = '#8a8290', OCHRE = '#9a7a5c';
const AMBER = '#ffb45c', BLUE = '#8fd8ff';

// a slab with a sloping top (a ramp's floor): rises from ya at z0 to yb at z1, down to y0 underneath
function slab(g, x0, x1, z0, z1, ya, yb, y0, top, side) {
  const t = hexToRgb(top), sd = hexToRgb(side);
  const A = [x0, y0, z0], B = [x1, y0, z0], Cc = [x1, y0, z1], D = [x0, y0, z1];
  const At = [x0, ya, z0], Bt = [x1, ya, z0], Ct = [x1, yb, z1], Dt = [x0, yb, z1];
  g.quad(At, Dt, Ct, Bt, t); g.quad(A, At, Bt, B, sd); g.quad(D, Cc, Ct, Dt, sd); g.quad(A, D, Dt, At, sd); g.quad(B, Bt, Ct, Cc, sd);
}
// a lumpy rock: a squashed, noisy sphere
function lump(g, x, y, z, r, col, o = {}) { g.sphere(x, y, z, r, col, { detail: o.detail ?? 1, sx: o.sx ?? 1, sy: o.sy ?? 1, sz: o.sz ?? 1, noise: o.noise ?? 0.18, jitter: 0.06 }); }
// A cave wall as one sculpted sheet: big bulging boulders and ledges pushed in and out of a grid, with its light
// baked in (dark in the cracks, pale on what sticks out, snow lying on the ledges, a rusty seam). at(u, v, d) gives
// the point d metres out from the wall. Low down it stays shallow, so you can still walk right up to it.
function rockFace(g, u0, u1, v0, v1, at, floorOf, seed = 0) {
  if (u1 - u0 < 0.05 || v1 - v0 < 0.05) return;
  const nu = Math.max(1, Math.round((u1 - u0) / 0.62)), nv = Math.max(1, Math.round((v1 - v0) / 0.62)), P = [], K = [], c = (h) => hexToRgb(h), cols = [c('#6b6076'), c('#857a88'), c('#a3968f'), c('#a07a58')], dark = c('#403b58'), snow = c(SNOW);
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const ed = i === 0 || i === nu || j === nv, u = u0 + (u1 - u0) * (i + (ed ? 0 : (hsh(i + seed, j) - 0.5) * 0.35)) / nu, v = v0 + (v1 - v0) * (j + (j === 0 || ed ? 0 : (hsh(j, i + seed) - 0.5) * 0.35)) / nv;
    const [b, edge, id] = bulge(u + seed * 13.7, v), hi = v - floorOf(u), reach = hi < 2.6 ? 0.34 : Math.min(1.05, 0.34 + (hi - 2.6) * 0.4);
    P.push(at(u, v, ed ? 0.02 : b * reach - 0.02));
    let q = cols[id > 0.9 ? 3 : id > 0.62 ? 2 : id > 0.3 ? 1 : 0]; const seam = Math.max(0, Math.sin(v * 1.9 + u * 0.35 + seed) - 0.72) * 1.4;
    const lit = Math.min(1, 0.12 + edge * 0.95) * (0.82 + 0.18 * Math.min(1, hi / 3)); q = q.map((x, k) => { const w = x * (1 - seam) + cols[3][k] * seam; return dark[k] + (w - dark[k]) * lit; });
    K.push(q);
  }
  g.pid++;
  const A = P[0], B = P[1], D = P[nu + 1], o = at((u0 + u1) / 2, (v0 + v1) / 2, 1), w = at((u0 + u1) / 2, (v0 + v1) / 2, 0), n = [o[0] - w[0], o[1] - w[1], o[2] - w[2]];
  const e1 = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], e2 = [D[0] - A[0], D[1] - A[1], D[2] - A[2]], flip = (e1[1] * e2[2] - e1[2] * e2[1]) * n[0] + (e1[2] * e2[0] - e1[0] * e2[2]) * n[1] + (e1[0] * e2[1] - e1[1] * e2[0]) * n[2] < 0;
  const T = (a, b, d) => { const t = flip ? [a, d, b] : [a, b, d], c0 = g.c.length, n0 = g.n.length; g.tri(P[t[0]], P[t[1]], P[t[2]], [1, 1, 1], 0); if (g.c.length === c0) return;
    // (mostly one colour a facet, like the rest of the game's rock; facets that face up hold snow)
    const mid = [0, 1, 2].map((m) => (K[a][m] + K[b][m] + K[d][m]) / 3), sn = g.n[n0 + 1] > 0.62;
    for (let k = 0; k < 3; k++) for (let m = 0; m < 3; m++) g.c[c0 + k * 4 + m] = sn ? snow[m] : mid[m] * 0.7 + K[t[k]][m] * 0.3; };
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, d = a + nu + 1, e = d + 1; if ((i + j) % 2) { T(a, b, e); T(a, e, d); } else { T(a, b, d); T(b, e, d); } }
}
// a cluster of glowing crystals growing out of a surface
function crystals(g, x, y, z, col, n = 4, s = 1, k = 0) {
  for (let i = 0; i < n; i++) {
    const a = hsh(i, k) * TAU, tilt = 0.25 + hsh(k, i) * 0.4, h = (0.4 + hsh(i + 3, k) * 0.6) * s;
    g.pushT(x + Math.cos(a) * 0.12 * s, y, z + Math.sin(a) * 0.12 * s, a, tilt);
    g.cyl(0, 0, 0, 0.06 * s, 0.09 * s, h, 5, col, { e: EMIT.GLOW, jitter: 0 }); g.cone(0, h, 0, 0.06 * s, 0.16 * s, 5, '#ffffff', { e: EMIT.GLOW, jitter: 0 });
    g.pop();
  }
}
function icicle(g, x, y, z, len, r = 0.06) { g.cyl(x, y - len, z, r, 0, len, 5, C.iceLight, { jitter: 0.02 }); }
// a stalactite (rock, frosted at the tip) hanging from y
function stalactite(L, x, y, z, len, r) {
  L.main.cyl(x, y - len * 0.6, z, r * 0.45, r, len * 0.6, 6, ROCKD, { jitter: 0.05 });
  L.ice.cyl(x, y - len, z, 0, r * 0.45, len * 0.4, 5, C.iceLight, { jitter: 0.02 });
}

// ------------------------------------------------------------------ the rooms
function rooms(L, D) {
  const g = L.main, R = D.rooms;
  R.forEach((r, i) => {
    const y = roomY(r), lo = roomLo(r), top = roomTop(r), w = r.x1 - r.x0, d = r.z1 - r.z0, cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2;
    // floors: stone with a crust of snow on top (ramps as sloping slabs)
    const floors = r.floors || [{ z0: r.z0, z1: r.z1, y }];
    for (const f of floors) {
      const x0 = f.x0 ?? r.x0, x1 = f.x1 ?? r.x1;
      if (f.ramp) slab(g, x0, x1, f.z0, f.z1, f.ramp[0], f.ramp[1], Math.min(f.ramp[0], f.ramp[1]) - 1.5, SNOW, STONE);
      else { g.box((x0 + x1) / 2, lo - 1, (f.z0 + f.z1) / 2, x1 - x0, f.y - lo + 0.94, f.z1 - f.z0, STONE, { jitter: 0.05, bevel: 0 }); g.box((x0 + x1) / 2, f.y - 0.06, (f.z0 + f.z1) / 2, x1 - x0, 0.06, f.z1 - f.z0, f.y < y - 0.5 ? SNOWS : SNOW, { jitter: 0.03, bevel: 0 }); }
    }
    // snowy lumps along the foot of each side wall (low, so you can walk right up to the wall)
    for (const s of [-1, 1]) for (let z = r.z0 + 0.8; z < r.z1 - 0.5; z += 1.7 + hsh(z, s) * 0.8) {
      const fx = s < 0 ? r.x0 : r.x1, fy = floorAt(r, fx - s * 0.3, z);
      g.sphere(fx - s * 0.05, fy, z, 0.4 + hsh(s, z) * 0.25, SNOW, { detail: 0, sx: 0.55, sy: 0.4, sz: 1.3, cut: 0, jitter: 0.02 });
    }
    // the ceiling: a slab of dark rock with lumps and stalactites
    g.box(cx, top - 0.3, cz, w + 0.02, 0.6, d + 0.02, ROCKD, { jitter: 0.05, bevel: 0 });
    for (let k = 0; k < Math.round(w * d / 14); k++) {
      const x = r.x0 + 0.8 + hsh(k, i) * (w - 1.6), z = r.z0 + 0.8 + hsh(i, k + 7) * (d - 1.6);
      lump(g, x, top - 0.35, z, 0.6 + hsh(k + 2, i) * 0.6, k % 3 ? ROCKD : ROCK, { sy: 0.45, detail: 0 });
      if (k % 2 === 0) stalactite(L, x + 0.3, top - 0.45, z - 0.2, 0.7 + hsh(k, i + 9) * Math.min(2.2, r.h * 0.18), 0.22);
    }
    // the side walls: a flat back, rocks bulging out of it (shallow low down, bigger higher up), frost near the top
    for (const s of [-1, 1]) {
      const fx = s < 0 ? r.x0 : r.x1;
      g.box(fx - s * -WALL / 2, lo, cz, WALL, top - lo, d + 0.02, ROCKD, { jitter: 0.04, bevel: 0 });
      rockFace(g, r.z0 - 0.01, r.z1 + 0.01, lo, top, (u, v, d) => [fx - s * d, v, u], (u) => floorAt(r, fx, Math.max(r.z0 + 0.01, Math.min(r.z1 - 0.01, u))), i * 5 + s + 2);
      for (let z = r.z0 + 1; z < r.z1 - 0.5; z += 2.2) icicle(L.ice, fx - s * 0.35, top + 0.02, z + hsh(z, s) * 0.6, 0.9 + hsh(s, z) * 0.8, 0.09);
    }
    // end walls: solid rock where there's no doorway (the first room's back wall, the last room's far wall)
    const endWall = (z, f) => {
      g.box(cx, lo, z + f * WALL / 2, w + WALL * 2, top - lo, WALL, ROCKD, { jitter: 0.04, bevel: 0 });
      rockFace(g, r.x0, r.x1, lo, top, (u, v, d) => [u, v, z - f * d], () => lo, i * 7 + 31);
    };
    if (i === 0) endWall(r.z0, -1);
    if (i === R.length - 1) endWall(r.z1, 1);
    // doorways: a wall of rock with an arch of boulders round the opening, on both faces
    if (i > 0) {
      const p = R[i - 1], X0 = Math.min(p.x0, r.x0) - WALL, X1 = Math.max(p.x1, r.x1) + WALL, H = Math.max(roomTop(p), top), L0 = Math.min(roomLo(p), lo), hw = r.door / 2, z = r.z0, dy = y;
      g.box((X0 - hw) / 2, L0, z, -hw - X0, H - L0, WALL, ROCKD, { jitter: 0.04, bevel: 0 });
      g.box((X1 + hw) / 2, L0, z, X1 - hw, H - L0, WALL, ROCKD, { jitter: 0.04, bevel: 0 });
      g.box(0, dy + DOOR_H, z, r.door, H - dy - DOOR_H, WALL, ROCKD, { jitter: 0.04, bevel: 0 });
      if (dy > L0 + 0.01) g.box(0, L0, z, r.door, dy - L0, WALL, ROCK, { jitter: 0.04, bevel: 0 });
      for (const f of [-1, 1]) {
        const fz = z + f * (WALL / 2 + 0.15), q = f < 0 ? p : r, qt = roomTop(q), ql = roomLo(q), wz = (u, v, d) => [u, v, z + f * (WALL / 2 + d)], fl = () => roomY(q);
        rockFace(g, q.x0, -hw - 0.1, ql, qt, wz, fl, i * 9 + f + 50); rockFace(g, hw + 0.1, q.x1, ql, qt, wz, fl, i * 9 + f + 70); rockFace(g, -hw - 0.1, hw + 0.1, dy + DOOR_H, qt, wz, fl, i * 9 + f + 90); if (dy > ql + 0.1) rockFace(g, -hw - 0.1, hw + 0.1, ql, dy - 0.05, wz, fl, i * 9 + f + 110);
        for (let yy = dy + 0.4; yy < dy + DOOR_H; yy += 0.95) for (const sx of [-1, 1]) lump(g, sx * (hw + 0.6), yy, fz, 0.55 + hsh(yy, sx + f) * 0.12, yy > dy + 2 ? ROCK : ROCKD, { sz: 0.7 });
        for (let x = -hw - 0.2; x <= hw + 0.21; x += 0.9) lump(g, x, dy + DOOR_H + 0.45, fz, 0.55, ROCKL, { sz: 0.7, sy: 0.8, detail: 0 });
        for (let k = 0; k < 6; k++) icicle(L.ice, -hw + 0.3 + k * ((r.door - 0.6) / 5), dy + DOOR_H + 0.3, fz, 0.5 + hsh(k, i + f) * 0.35, 0.07);
        // a warm glow from the next room's crystals by each doorway
        crystals(L.glow, (f > 0 ? 1 : -1) * (hw + 1.2), (f > 0 ? y : roomY(p)) + 0.05, fz + f * 0.4, i % 2 ? AMBER : BLUE, 3, 0.8, i * 7 + f);
      }
    }
    // glowing crystals here and there along the walls
    for (let k = 0; k < Math.max(2, Math.round(d / 7)); k++) {
      const s = k % 2 ? 1 : -1, z = r.z0 + 2 + (k + 0.5) * ((d - 3) / Math.max(2, Math.round(d / 7))), fx = s < 0 ? r.x0 + 0.35 : r.x1 - 0.35;
      crystals(L.glow, fx, floorAt(r, fx, z) + 0.02, z, (k + i) % 3 ? AMBER : BLUE, 4, 1.1, k + i * 5);
    }
  });
}

// ------------------------------------------------------------------ what's in each room
function mouth(L, D) {
  const g = L.main, r = roomOf(D, 'mouth');
  // daylight from the way you came in, at the back
  g.pushT(0, 1.9, r.z0 + 0.06);
  for (let k = 0; k < 24; k++) { const a = (k / 24) * TAU, b = ((k + 1) / 24) * TAU; g.tri([0, 0, 0], [Math.cos(b) * 1.5, Math.sin(b) * 1.9, 0], [Math.cos(a) * 1.5, Math.sin(a) * 1.9, 0], hexToRgb('#ffffff'), EMIT.SKY); }
  g.pop();
  for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI; lump(g, Math.cos(a) * 1.9, 1.9 + Math.sin(a) * 2.2 - 0.4, r.z0 + 0.25, 0.42, ROCK, { sz: 0.5 }); }
  // two warm steam vents (DelveView puffs the steam), and a frozen waterfall down the right wall
  for (const [x, z] of [[-3.4, 9], [3.6, 6.2]]) vent(L, x, 0, z, false);
  for (let i = 0; i < 6; i++) L.ice.cyl(r.x1 - 0.5, 0, 9.5 + i * 0.5, 0.28 + (i % 2) * 0.1, 0.35, r.h - 0.6, 6, i % 2 ? C.iceDeep : C.ice, { e: EMIT.SOFT, jitter: 0.05 });
  // giant footprints, going in
  for (let k = 0; k < 3; k++) print(g, (k % 2 ? 0.9 : -0.9), 0.02, 4 + k * 3.2, 1.2);
}
// a steam vent in the floor: a ring of rocks round a glowing crack
function vent(L, x, y, z, big) {
  const g = L.main, R = big ? 1.0 : 0.75;
  for (let k = 0; k < 9; k++) { const a = (k / 9) * TAU; lump(L.main, x + Math.cos(a) * R, y + 0.08, z + Math.sin(a) * R, big ? 0.32 : 0.25, k % 2 ? ROCK : ROCKD, { sy: 0.6 }); }
  g.cyl(x, y + 0.01, z, R - 0.1, R - 0.1, 0.03, 12, '#3a3040', { jitter: 0, bevel: 0 });
  L.glow.cyl(x, y + 0.03, z, R * 0.45, R * 0.55, 0.03, 10, '#ff9a4a', { jitter: 0 });
}
// a yeti footprint pressed into the snow (flat, for the cave floors)
function print(g, x, y, z, s) {
  const sh = '#c4d3ea';
  g.cyl(x, y, z, 0.5 * s, 0.5 * s, 0.012, 12, sh, { jitter: 0, bevel: 0 });
  g.cyl(x, y + 0.004, z + 0.5 * s, 0.42 * s, 0.42 * s, 0.012, 12, sh, { jitter: 0, bevel: 0 });
  for (let k = 0; k < 4; k++) g.cyl(x + (k - 1.5) * 0.22 * s, y + 0.006, z + 0.98 * s, 0.11 * s, 0.11 * s, 0.012, 8, sh, { jitter: 0, bevel: 0 });
}
function gorge(L, D) {
  const g = L.main, r = roomOf(D, 'gorge'), G = D.gates.g1;
  // the pit: soft snow heaped in the bottom, and a snowy slope up the right side
  for (let k = 0; k < 14; k++) { const x = -7 + hsh(k, 1) * 11, z = 22.6 + hsh(k, 2) * 5.4; g.sphere(x, -2.5, z, 0.5 + hsh(k, 3) * 0.5, SNOW, { detail: 1, sy: 0.4, cut: 0, jitter: 0.02 }); }
  // the old rope bridge, snapped (why Bjorn needs a tree): posts on both edges, ropes hanging into the gap
  for (const [z, y] of [[21.7, 0], [28.8, 1.4]]) for (const sx of [-1.3, 1.3]) {
    g.cyl(sx + 1.4, y, z, 0.1, 0.12, 1.3, 6, C.woodDark);
    const hang = z < 25 ? 1 : -1;
    g.pushT(sx + 1.4, y + 1.15, z, 0, hang * 0.15); g.cyl(0, -1.6, 0, 0.03, 0.03, 1.6, 4, '#c8a060', { jitter: 0 }); g.pop();
  }
  for (let k = 0; k < 3; k++) g.pushT(1.4, -0.4 - k * 0.5, 22.0 + k * 0.1, 0, 0.6 + k * 0.2).box(0, 0, 0, 2.4, 0.06, 0.25, C.wood, { jitter: 0.05 }).pop();
  // Bjorn's work spot by the tree: wood chips, a coil of rope, his lantern
  for (let k = 0; k < 10; k++) { const a = k * 0.8, rr = 0.8 + (k % 3) * 0.3; g.box(G.tree[0] + Math.cos(a) * rr, 0.01, G.tree[1] - 1.2 + Math.sin(a) * rr * 0.6, 0.16, 0.03, 0.08, '#c8925f', { jitter: 0.05, bevel: 0 }); }
  g.torus(-6.6, 0.12, 21.2, 0.3, 0.08, 10, 5, '#c8a060');
  g.cyl(-7.2, 0, 17, 0.04, 0.04, 1.5, 5, C.iron); g.sphere(-7.2, 1.6, 17, 0.14, '#ffd68a', { detail: 1, e: EMIT.GLOW });
  // the stump left behind when the tree comes down is part of the tree (DelveView); a few more pines, frozen
  for (const [x, z, h] of [[-6.6, 15.5, 5], [6.8, 35.5, 6], [-6.4, 36.5, 4.5]]) {
    const fy = floorAt(r, x, z);
    g.cyl(x, fy, z, 0.18, 0.26, h * 0.4, 7, C.bark);
    for (let t = 0; t < 3; t++) g.cone(x, fy + h * 0.3 + t * h * 0.2, z, 1.1 - t * 0.28, h * 0.32, 8, t % 2 ? C.pineDark : C.pine, { top: SNOW });
  }
  // the far ledge's face: a cliff of rock with icicles along its lip
  for (let x = r.x0 + 0.5; x < r.x1; x += 1.1) { lump(g, x, -1.8, 28.3, 0.7, ROCKD, { sz: 0.5 }); lump(g, x + 0.4, -0.4, 28.35, 0.6, ROCK, { sz: 0.5 }); icicle(L.ice, x, 1.35, 28.5, 0.35 + hsh(x, 5) * 0.5, 0.08); }
  for (let x = r.x0 + 0.6; x < 4.4; x += 1.2) lump(g, x, -1.6, 22.2, 0.6, ROCKD, { sz: 0.5 });
}
function slopes(L, D) {
  const g = L.main, r = roomOf(D, 'slopes');
  // Thunderpaw's great footprints up the middle, between Bjorn's trail flags: seen from across the gorge the bare slope
  // filled the doorway like a wall of ice (v0.36). They lie flat on the snow and stand clear of the snowslides' lanes
  { const s0 = [41, 1.4], s1 = [58, 7.4], k = (s1[1] - s0[1]) / (s1[0] - s0[0]), tilt = -Math.atan(k), at = (z) => s0[1] + (z - s0[0]) * k;
    for (let i = 0; i < 6; i++) { const z = 42.6 + i * 2.5, x = (i % 2 ? 0.55 : -0.75), sd = '#8fa9d6', sd2 = '#7f9bcd'; g.pushT(x, at(z) + 0.03, z, 0, tilt); g.cyl(0, 0, -0.08, 0.34, 0.34, 0.015, 12, sd, { jitter: 0, bevel: 0, top: sd }); g.cyl(0, 0.004, 0.26, 0.3, 0.3, 0.015, 12, sd, { jitter: 0, bevel: 0, top: sd }); for (let t = 0; t < 4; t++) g.cyl((t - 1.5) * 0.15, 0.006, 0.62 + Math.cos((t - 1.5) * 0.7) * 0.07, 0.08, 0.08, 0.015, 8, sd2, { jitter: 0, bevel: 0, top: sd2 }); g.pop(); }
    for (const [x, z] of [[-1.35, 42.2], [1.15, 45.2], [-1.35, 48.6], [1.15, 52], [-1.35, 55.4]]) { const y = at(z); g.cyl(x, y - 0.2, z, 0.035, 0.045, 1.55, 6, '#6b4a30', { jitter: 0, bevel: 0 }); g.sphere(x, y + 1.38, z, 0.07, '#ffd76a', { detail: 0, jitter: 0 }); g.box(x + 0.24, y + 0.98, z, 0.46, 0.26, 0.03, '#d8323f', { jitter: 0, bevel: 0 }); }
  }
  // the goats' lanes: grooves worn into the snow (where the snowslides come down), so you can see the danger
  for (const G of D.goats) for (let z = 41.5; z < G.z - 0.5; z += 0.9) { const y = floorAt(r, G.lane, z); g.pushT(G.lane, y + 0.015, z, 0, -Math.atan2(6, 17)); g.box(0, 0, 0, 1.5, 0.02, 0.7, SNOWS, { jitter: 0.03, bevel: 0 }); g.pop(); }
  // rocks and frozen bushes along the edges (out of the lanes), snow piled on the perches
  for (const l of D.ledges.slice(0, 2)) { g.box((l.x0 + l.x1) / 2, l.y - 0.02, (l.z0 + l.z1) / 2, l.x1 - l.x0, 0.1, l.z1 - l.z0, SNOW, { jitter: 0.03, top: '#ffffff' }); for (let z = l.z0; z < l.z1; z += 0.9) lump(g, (l.x0 + l.x1) / 2, l.y - 0.7, z, 0.75, ROCK, { sx: 0.8, sy: 0.7 }); }
  for (const [x, z] of [[-6.2, 44], [6.3, 46], [-6.3, 50], [6.2, 57]]) lump(g, x, floorAt(r, x, z) + 0.2, z, 0.6, ROCK);
}
function shaft(L, D) {
  const g = L.main;
  // the ledges: rock with snow on top
  for (const l of D.ledges.slice(2)) {
    g.box((l.x0 + l.x1) / 2, l.y - 0.05, (l.z0 + l.z1) / 2, l.x1 - l.x0, 0.12, l.z1 - l.z0, SNOW, { jitter: 0.03 });
    for (let z = l.z0 + 0.4; z < l.z1; z += 1.2) for (let x = l.x0 + 0.4; x < l.x1; x += 1.6) lump(g, x, l.y - 0.9, z, 0.75, hsh(x, z) > 0.5 ? ROCK : ROCKD, { sy: 0.9 });
    for (let x = l.x0 + 0.3; x < l.x1; x += 0.8) icicle(L.ice, x, l.y - 0.1, l.z0 + 0.05, 0.3 + hsh(x, l.y) * 0.5, 0.06);
  }
  // the ice walkway: a slab of clear ice, icicles hanging under it
  for (const w of D.walks) {
    L.ice.box((w.x0 + w.x1) / 2, w.y - 0.4, (w.z0 + w.z1) / 2, w.x1 - w.x0, 0.42, w.z1 - w.z0, C.ice, { jitter: 0.03, top: C.iceLight });
    for (let z = w.z0 + 0.3; z < w.z1; z += 0.55) for (const x of [w.x0 + 0.2, w.x1 - 0.2]) icicle(L.ice, x, w.y - 0.4, z, 0.4 + hsh(z, x) * 0.7, 0.07);
  }
  // Bjorn's springboards: a plank on two fat coil springs, painted red and white
  for (const P of D.pads) springboard(g, P.x, P.y, P.z, Math.atan2(P.to[0] - P.x, P.to[1] - P.z));
}
function springboard(g, x, y, z, yaw) {
  g.pushT(x, y, z, yaw);
  g.cyl(0, 0, 0, 0.95, 1.0, 0.06, 14, ROCKD, { jitter: 0 });
  for (const sx of [-0.45, 0.45]) for (let k = 0; k < 4; k++) g.torus(sx, 0.08 + k * 0.035, 0, 0.18, 0.025, 10, 4, '#c0c6d0', { jitter: 0 });
  g.box(0, 0.22, 0, 1.6, 0.08, 1.3, C.woodLight, { jitter: 0.03 });
  for (let k = 0; k < 4; k++) g.box(-0.6 + k * 0.4, 0.302, 0, 0.18, 0.01, 1.28, k % 2 ? C.white : C.red, { jitter: 0, bevel: 0 });
  // an arrow painted on it, pointing the way it throws you
  g.pushT(0, 0.31, 0.2); for (const s of [-1, 1]) g.pushT(s * 0.12, 0, 0, s * 0.8).box(0, 0, 0, 0.08, 0.01, 0.35, '#ffd23f', { jitter: 0, bevel: 0 }).pop(); g.pop();
  g.pop();
}
function spring(L, D) {
  const g = L.main, r = roomOf(D, 'spring'), y = roomY(r), P = D.pool;
  // the pool's rim of rocks (the ice and the water over it are DelveView's)
  for (let k = 0; k < 22; k++) { const a = (k / 22) * TAU; lump(g, P.x + Math.cos(a) * (P.r + 0.3), y + 0.1, P.z + Math.sin(a) * (P.r + 0.3), 0.45 + hsh(k, 4) * 0.2, k % 2 ? ROCK : ROCKD, { sy: 0.65 }); }
  g.cyl(P.x, y - 0.6, P.z, P.r, P.r, 0.61, 24, '#33415e', { jitter: 0, bevel: 0 });
  // the three steam vents (their ice plugs are DelveView's)
  for (const pl of D.plugs) vent(L, pl.x, y, pl.z, true);
  // Thunderpaw's corner: a heap of boulders and an old snow nest behind where he stands
  for (let k = 0; k < 9; k++) lump(g, D.paw[0] - 5 + k * 1.25, y + 0.5, r.z1 - 1.1 - (k % 2) * 0.5, 1.0 + hsh(k, 8) * 0.5, k % 2 ? ROCK : ROCKD);
  g.sphere(D.paw[0], y, r.z1 - 2.2, 2.4, SNOW, { detail: 1, sx: 1.6, sy: 0.35, sz: 0.9, cut: 0, jitter: 0.02 });
  // big crystals in the corners, steamy icicles
  for (const [x, z] of [[r.x0 + 1.2, r.z0 + 2], [r.x1 - 1.2, r.z0 + 2], [r.x0 + 1.5, r.z1 - 3], [r.x1 - 2.5, r.z1 - 2]]) crystals(L.glow, x, y, z, hsh(x, z) > 0.5 ? BLUE : AMBER, 6, 1.8, x * 3);
  // giant footprints round the pool
  for (let k = 0; k < 6; k++) { const a = -0.6 + k * 0.5; print(g, P.x + Math.cos(a) * 7.2, y + 0.02, P.z + 2 + Math.sin(a) * 4.5, 1.3); }
}

// ------------------------------------------------------------------ the static build
export function buildCave(D, stats) {
  const L = { main: new GB(), ice: new GB(), glow: new GB() };
  for (const [k, f] of [['rooms', rooms], ['mouth', mouth], ['gorge', gorge], ['slopes', slopes], ['shaft', shaft], ['spring', spring]]) { const n0 = L.main.p.length; f(L, D); if (stats) stats[k] = (L.main.p.length - n0) / 9; }
  return L;
}

// ------------------------------------------------------------------ the parts that change
// The pine Bjorn fells for a bridge, built standing at its base (origin), falling over toward +z. Mostly bare
// trunk (he's trimmed it), a few snowy branch stubs and a small crown at the top. Returns { g, ice }.
export function buildPine(len) {
  const g = new GB();
  g.cyl(0, 0, 0, 0.42, 0.55, len * 0.55, 10, C.bark, { jitter: 0.05 });
  g.cyl(0, len * 0.55, 0, 0.26, 0.42, len * 0.3, 9, C.bark, { jitter: 0.05 });
  for (let k = 0; k < 5; k++) { const a = k * 2.4, yy = len * (0.3 + k * 0.1); g.pushT(Math.cos(a) * 0.38, yy, Math.sin(a) * 0.38, a, 0, 1.2); g.cyl(0, 0, 0, 0.06, 0.1, 0.45, 5, C.bark, { jitter: 0 }); g.pop(); }
  for (let t = 0; t < 3; t++) g.cone(0, len * 0.72 + t * len * 0.07, 0, 1.0 - t * 0.28, len * 0.14, 8, t % 2 ? C.pineDark : C.pine, { top: SNOW });
  g.sphere(0, len * 0.55, 0.3, 0.3, SNOW, { detail: 1, sy: 0.5, jitter: 0.02 });
  return g;
}
// the stump and the axe marks left at the near edge once it's down
export function buildStump() {
  const g = new GB();
  g.cyl(0, -0.2, 0, 0.5, 0.6, 0.75, 10, C.bark, { top: '#d8b07a', jitter: 0.05 });
  for (let k = 0; k < 6; k++) { const a = k * 1.1; g.box(Math.cos(a) * 0.8, 0.0, Math.sin(a) * 0.8, 0.18, 0.04, 0.09, '#c8925f', { jitter: 0.05, bevel: 0 }); }
  return g;
}
// a Cliff Kicker: a little white mountain goat with curly black horns, a beard and a very proud face (faces +z)
export function buildGoat() {
  const g = new GB(), fur = '#f4f0e8', shade = '#d8d0c0', dark = '#2a2628';
  for (const [x, z] of [[-0.14, 0.24], [0.14, 0.24], [-0.14, -0.24], [0.14, -0.24]]) { g.cyl(x, 0.05, z, 0.05, 0.06, 0.42, 6, shade, { jitter: 0 }); g.cyl(x, 0, z, 0.055, 0.055, 0.07, 6, dark, { jitter: 0 }); }
  g.sphere(0, 0.62, 0, 0.3, fur, { detail: 2, sx: 0.85, sy: 0.8, sz: 1.35, jitter: 0.02 });
  g.sphere(0, 0.5, 0, 0.27, fur, { detail: 1, sx: 0.9, sy: 0.6, sz: 1.3, noise: 0.15, jitter: 0.02 });
  g.sphere(0, 0.66, -0.4, 0.07, fur, { detail: 1, jitter: 0 });
  g.sphere(0, 0.88, 0.36, 0.17, fur, { detail: 2, sy: 1.05, sz: 1.25, jitter: 0.02 });
  g.sphere(0, 0.82, 0.52, 0.1, shade, { detail: 1, sz: 1.1, jitter: 0 });
  for (const s of [-1, 1]) { g.sphere(s * 0.085, 0.93, 0.47, 0.03, dark, { detail: 1, jitter: 0 }); g.sphere(s * 0.09, 0.945, 0.49, 0.009, '#ffffff', { detail: 0, e: EMIT.GLOW, jitter: 0 }); }
  g.cone(0, 0.62, 0.48, 0.05, 0.16, 6, fur, { jitter: 0 }); // (beard, pointing down: drawn as a cone below the chin)
  g.pushT(0, 0.7, 0.5, 0, Math.PI); g.cone(0, 0, 0, 0.05, 0.14, 6, fur, { jitter: 0 }); g.pop();
  for (const s of [-1, 1]) {
    g.pushT(s * 0.07, 1.03, 0.3, 0, -0.5, -s * 0.3); for (let k = 0; k < 5; k++) g.sphere(0, k * 0.045, -k * k * 0.012, 0.043 - k * 0.0045, dark, { detail: 1, jitter: 0 }); g.pop();
    g.pushT(s * 0.15, 0.95, 0.3, 0, 0, s * 1.2); g.sphere(0, 0.05, 0, 0.05, shade, { detail: 1, sy: 1.6, sz: 0.5, jitter: 0 }); g.pop();
  }
  return g;
}
// a steam vent's ice plug: a frosty dome of ice sitting in the vent's mouth, with cracks (a separate node)
export function buildPlug() {
  const g = new GB();
  g.sphere(0, 0.25, 0, 0.75, C.ice, { detail: 2, sy: 0.85, cut: 0, noise: 0.08, jitter: 0.03 });
  g.sphere(0.15, 0.7, 0.1, 0.25, C.iceLight, { detail: 1, jitter: 0.02 });
  return g;
}
export function buildPlugCracks() {
  const g = new GB();
  for (let k = 0; k < 7; k++) { const a = k * 0.9; g.pushT(Math.cos(a) * 0.55, 0.55, Math.sin(a) * 0.55, -a + Math.PI / 2, 0.7, 0); g.box(0, 0, 0, 0.04, 0.5, 0.02, '#e9fbff', { e: EMIT.GLOW, jitter: 0, bevel: 0 }); g.pop(); }
  return g;
}
// the frozen pool's lid of ice, and the warm water under it (with a soft glow)
export function buildPoolIce(r) {
  const g = new GB();
  g.cyl(0, -0.08, 0, r, r, 0.14, 28, C.iceLight, { jitter: 0.02, top: '#eaf8ff' }); // (its top just above the basin's rim)
  for (let k = 0; k < 6; k++) { const a = k * 1.05; g.pushT(Math.cos(a) * r * 0.45, 0.045, Math.sin(a) * r * 0.45, a); g.box(0, 0, 0, r * 0.8, 0.005, 0.03, '#ffffff', { jitter: 0, bevel: 0 }); g.pop(); }
  return g;
}
export function buildPoolWater(r) {
  const g = new GB();
  g.cyl(0, -0.11, 0, r, r, 0.14, 28, '#5ac8f0', { e: EMIT.SOFT, jitter: 0.02, top: '#8fe0ff' }); // (the surface just above the basin)
  for (let k = 0; k < 3; k++) g.torus(0, 0.035, 0, r * (0.3 + k * 0.22), 0.025, 28, 3, '#c8f2ff', { e: EMIT.GLOW, jitter: 0 }); // (ripples)
  return g;
}
// the ice chute out (appears once the spring flows): a round hole in the rock wall, a slide of ice going in
export function buildChute() {
  const g = new GB(), gl = new GB();
  for (let k = 0; k < 12; k++) { const a = (k / 12) * TAU; g.sphere(Math.cos(a) * 1.3, 1.3 + Math.sin(a) * 1.3, 0, 0.35, k % 2 ? ROCK : ROCKD, { detail: 1, noise: 0.15 }); }
  g.cyl(0, 0, 0.0, 1.05, 1.05, 0.06, 18, '#1a2030', { jitter: 0, bevel: 0 });
  gl.pushT(0, 1.3, -0.1, 0, Math.PI / 2); gl.cyl(0, 0, 0, 1.05, 1.05, 0.05, 18, '#bfe9ff', { e: EMIT.GLOW, jitter: 0 }); gl.pop();
  g.box(0, 0, 0.7, 1.6, 0.15, 1.4, C.iceLight, { jitter: 0.02 });
  return { g, gl };
}
// a heap of snowballs from a shattered boulder (Giant Snowballs: grab it)
export function buildChunk() {
  const g = new GB();
  for (const [x, z, r] of [[0, 0, 0.32], [0.38, 0.15, 0.24], [-0.3, 0.25, 0.22], [0.1, -0.35, 0.2], [0.05, 0.2, 0.18]]) g.sphere(x, r * 0.7 + (r < 0.2 ? 0.3 : 0), z, r, '#ffffff', { detail: 1, noise: 0.15, jitter: 0.02 });
  return g;
}
