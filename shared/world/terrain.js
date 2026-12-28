// Deterministic terrain shared by renderer, physics, bots and the server.
// The heightfield is sampled on a grid and interpolated exactly the way the
// renderer triangulates it, so what you see is exactly what you stand on.
import { WORLD_HALF, NORTH } from '../constants.js';
import { fbm, noise2, smoothstep, lerp, polylineDist, segDist, clamp } from '../math.js';
import { HILL_Z, HUMBUG, highland, highIce, canyonDist, glacierK } from './humbug.js';
import { marzipan, resortK, footY, SKI_PATH, TOP } from './slopes.js';
import { ICE_Y, LAKE, lakeDist, shorePt, auroraHeight, onTarn, onTopland, behindFalls, RINK, TARN } from './aurora.js';

export { ICE_Y, LAKE, lakeDist, shorePt };
export const GRID_STEP = 2.5;
export const GRID_N = Math.round((WORLD_HALF * 2) / GRID_STEP) + 1; // 121 across
export const GRID_NZ = Math.round((WORLD_HALF - NORTH) / GRID_STEP) + 1; // 193 north to south (row 0 is the northern edge)

export const ISLAND = { x: 101, z: 22, r: 6.5 };
export const RIVER = [[44, -149], [40, -112], [46, -82], [52, -50], [54, -22], [56, -4], [66, 6]];
// Behind Glacier Keep (v0.17): the north gate opens onto Frostwatch Overlook, a terrace on top of a sea cliff,
// railed along the edge of the world (rail: the railing's line). Past the edge the land drops into a frozen
// fjord (FJORD: sea ice level, sea floor, half-width at the cliff), seen but never walked on.
export const OVERLOOK = { x: 0, z: 146.6, y: 0.45, rail: 148.55 };
export const FJORD = { sea: -26, floor: -29, w0: 44 };
export const SLED_RUN = [[-6, -130], [2, -114], [14, -102], [9, -90], [19, -78], [22, -70]];
export const RINKS = [
  { x: 25.5, z: 16, r: 5.5, y: 0.2, name: 'Village Rink' },
  { x: 14.5, z: 81, r: 4.5, y: 0.4, name: 'Courtyard Rink' },
  { x: -107, z: -58, r: 6, name: 'Whisperfall Pond' },
  { x: -14.5, z: 109, r: 4.5, y: 0.4, name: 'Courtyard Rink', badge: false },
];
export const PATHS = [
  [[0, -20], [0, -45]],
  [[14, -50], [19, -62], [22, -72]],
  [[19, -4], [44, -8], [60, -14], [64, -11]],
  [[0, 20], [0, 50]],
  [[-20, 0], [-50, -3], [-72, -7]],
  [[-14, 14], [-40, 42], [-64, 72]],
  [[-72, -7], [-92, -20], [-104, -46]],
  [[-72, -7], [-80, 24]],
  [[14, -14], [27, -25]],
  [[0, 50], [0, 72]],
];
export const VILLAGE_RING = 20;
export const FLATS = [
  { x: 0, z: 0, r: 30, r2: 46, y: 0.2 },
  { x: 0, z: -56, r: 17, r2: 27, y: 0.4 },
  { x: 0, z: 95, hx: 41, hz: 49.5, r: 0, r2: 10, y: 0.4 }, // Glacier Keep (rectangular)
  { x: -78, z: 84, r: 15, r2: 25, y: 0.3 },
  { x: 35, z: -32.6, r: 13.5, r2: 19, y: 0.3 }, // the reindeer paddock and the Stables (v0.32)
  { x: -88, z: -32, r: 8, r2: 13 },
  { x: -80, z: 30, r: 9, r2: 14 },
  { x: -112, z: -72, r: 5.5, r2: 8.5 },
  { x: 30, z: -108, r: 5.5, r2: 8.5 },
  { x: -112, z: 22, r: 8, r2: 13 },
  { x: -6, z: -130, r: 7, r2: 12 },
  // Frostwatch Overlook: the terrace outside the keep's north gate, level out to the cliff edge
  { x: 0, z: 146.6, hx: 37, hz: 3.5, r: 0, r2: 3, y: 0.45 },
];

// the open snowfield between the Keep and the lake, where the Snow Moles live (v0.29)
export const MEADOW = { x: 64, z: 86, r: 20 };
export const ZONES = [
  { id: 'village', name: 'Christmas Village', x: 0, z: 0, r: 44 },
  { id: 'workshop', name: "Santa's Toy Works", x: 0, z: -56, r: 20 },
  { id: 'forest', name: 'Frostpine Forest', x: -100, z: -10, r: 60 },
  { id: 'falls', name: 'Whisperfall Grotto', x: -112, z: -58, r: 16 },
  { id: 'lake', name: 'Aurora Lake', x: 92, z: 15, r: 46 },
  // (v0.49: the bay, and what's up over the falls: shared/world/aurora.js)
  { id: 'gardens', name: 'Waddle Gardens', x: RINK.x, z: RINK.z, r: 24, hx: 25, hz: 14.5, sub: 'Home of snow hockey' },
  { id: 'skyglass', name: 'Skyglass', x: TARN.x, z: TARN.z, r: 30, hx: 12.6, hz: 31, sub: 'The lake above the lake' },
  { id: 'mountains', name: 'Snowcap Mountains', x: 0, z: -118, r: 60 },
  // the high country (v0.43)
  { id: 'humbug', name: 'Mount Humbug', x: HUMBUG.x, z: HUMBUG.z, r: 60, sub: 'The mountain that says no' },
  { id: 'glacier', name: 'The Peppermint Glacier', x: -72, z: -246, r: 38, hx: 28, hz: 62 },
  { id: 'candles', name: 'The Candlesticks', x: 76, z: -218, r: 22 },
  { id: 'high', name: 'The High Valley', x: 0, z: -245, r: 140, hx: 146, hz: 84, sub: 'North of everything' },
  // Mount Marzipan (v0.44)
  { id: 'resort', name: 'The Snowed Inn', x: 121, z: -56, r: 34, hx: 30, hz: 38, sub: 'Mount Marzipan starts here' },
  { id: 'marzipan', name: 'Mount Marzipan', x: TOP.x, z: TOP.z, r: 40, sub: 'Four ways down' },
  { id: 'camp', name: 'Bramblebeard Lumber Camp', x: 46, z: -83, r: 13, sub: "Big Bjorn's camp" },
  { id: 'castle', name: 'Glacier Keep', x: 0, z: 95, r: 52 },
  // a long, narrow terrace (a box, not a circle: hx, hz)
  { id: 'overlook', name: 'Frostwatch Overlook', x: 0, z: 146.5, r: 40, hx: 42, hz: 2.4 },
  { id: 'meadow', name: 'Molehill Meadow', x: 64, z: 86, r: 20, sub: 'Mind the bumps' },
  { id: 'hamlet', name: 'Gingerbread Hamlet', x: -78, z: 84, r: 26 },
];

const lengths = new WeakMap();
export function nearestOnPolyline(px, pz, pts) {
  let best = Infinity, bx = 0, bz = 0, bt = 0, acc = 0, total = lengths.get(pts);
  if (total === undefined) { total = 0; for (let i = 0; i < pts.length - 1; i++) total += Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]); lengths.set(pts, total); }
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [cx, cz] = pts[i + 1];
    const dx = cx - ax, dz = cz - az, l2 = dx * dx + dz * dz, len = Math.sqrt(l2);
    const t = clamp(((px - ax) * dx + (pz - az) * dz) / l2, 0, 1);
    const qx = ax + dx * t, qz = az + dz * t, d = Math.sqrt((px - qx) * (px - qx) + (pz - qz) * (pz - qz));
    if (d < best) { best = d; bx = qx; bz = qz; bt = (acc + t * len) / total; }
    acc += len;
  }
  return { d: best, x: bx, z: bz, t: bt };
}

export function pathDist(x, z) {
  let d = Math.abs(Math.hypot(x, z) - VILLAGE_RING);
  for (const p of PATHS) d = Math.min(d, polylineDist(x, z, p));
  return d;
}

// (how far to the nearest path to look at: the resort's came later, and the woods were planted without it)
export const pathLook = (x, z) => Math.min(pathDist(x, z), x > 55 && z < -8 ? polylineDist(x, z, SKI_PATH) : 99);

const flatCache = new Map();
function baseHeight(x, z) {
  let h = fbm(x * 0.018, z * 0.018, 3, 11) * 2.6 + noise2(x * 0.07, z * 0.07, 5) * 0.45;
  const forest = smoothstep(-42, -72, x);
  h += forest * fbm(x * 0.045, z * 0.045, 2, 23) * 1.7;
  const m = smoothstep(-64, -142, z);
  const mp = Math.pow(m, 1.35);
  let mh = mp * 44 * (0.8 + 0.3 * fbm(x * 0.025, z * 0.025, 3, 31)) + m * Math.abs(noise2(x * 0.05, z * 0.05, 41)) * 6;
  const run = polylineDist(x, z, SLED_RUN);
  mh = lerp(mh, mp * 44 * 0.88, 1 - smoothstep(4, 11, run));
  h += mh;
  const e = Math.max(smoothstep(122, 149, Math.abs(x)), smoothstep(140, 154, z));
  h += e * 24 * (0.8 + 0.3 * noise2(x * 0.05, z * 0.05, 7));
  // Whisperfall cliff plateau (frozen waterfall + grotto at its foot)
  h += smoothstep(-116, -123, x) * smoothstep(-36, -48, z) * (1 - smoothstep(-86, -98, z)) * 11;
  return h;
}

function preCarve(x, z) {
  let h = baseHeight(x, z);
  for (const f of FLATS) {
    const ax = Math.abs(x - f.x) - (f.hx || 0), az = Math.abs(z - f.z) - (f.hz || 0); if (ax > f.r2 || az > f.r2) continue; // (most of them are nowhere near)
    const d = f.hx ? Math.hypot(Math.max(ax, 0), Math.max(az, 0)) : Math.hypot(ax, az);
    if (d > f.r2) continue;
    let fy = f.y;
    if (fy === undefined) {
      const key = f.x + ',' + f.z;
      if (!flatCache.has(key)) flatCache.set(key, baseHeight(f.x, f.z));
      fy = flatCache.get(key);
    }
    h = lerp(h, fy, 1 - smoothstep(f.r, f.r2, d));
  }
  for (const r of RINKS) {
    const d = Math.hypot(x - r.x, z - r.z);
    if (d < r.r + 3) {
      const ry = r.y ?? baseHeight(r.x, r.z) - 0.6;
      h = lerp(h, ry, 1 - smoothstep(r.r - 0.5, r.r + 3, d));
    }
  }
  return h;
}

// (north of the old edge the high country takes over, from whatever the old hills would have been)
// (and in the north-east corner the hills make way for the ski resort: v0.44)
export function terrainRaw(x, z) { const h = oldRaw(x, z), k = resortK(x, z); return k > 0 ? lerp(h, footY(x), k) : z < HILL_Z ? highland(x, z, h) : h; }
const RIVER_BOX = [Math.min(...RIVER.map((p) => p[0])) - 7, Math.max(...RIVER.map((p) => p[0])) + 7, Math.min(...RIVER.map((p) => p[1])) - 7, Math.max(...RIVER.map((p) => p[1])) + 7];
function oldRaw(x, z) {
  let h = preCarve(x, z);
  const rv = x > RIVER_BOX[0] && x < RIVER_BOX[1] && z > RIVER_BOX[2] && z < RIVER_BOX[3] ? nearestOnPolyline(x, z, RIVER) : null;
  if (rv && rv.d < 7) {
    const bed = Math.min(preCarve(rv.x, rv.z) - 1.5, h);
    h = lerp(h, bed, 1 - smoothstep(2.4, 6.5, rv.d));
  }
  const ld = lakeDist(x, z);
  if (ld < 1.2) h = lerp(h, ICE_Y, 1 - smoothstep(0.93, 1.15, ld));
  const id = Math.hypot(x - ISLAND.x, z - ISLAND.z);
  if (id < ISLAND.r) h = Math.max(h, ICE_Y + 1.1 * (1 - smoothstep(ISLAND.r * 0.45, ISLAND.r, id)));
  return auroraHeight(x, z, h);
}

// ---------- beyond the edge ----------
// The playable square ends at ±WORLD_HALF, but the land doesn't: the same hills, river valley and mountain
// range carry on, with deep drifts and forest just past the edge, then far ranges rising into the haze.
// Only seen (and hit by stray snowballs); players are kept inside by physics.
export function edgeDist(x, z) {
  const dx = Math.max(Math.abs(x) - WORLD_HALF, 0), dz = Math.max(z - WORLD_HALF, NORTH - z, 0);
  return Math.hypot(dx, dz);
}
// ridged noise with each octave turned, so ridges never line up with the axes
function ridged(x, z) {
  let s = 0, a = 0.55, f = 1;
  for (let i = 0; i < 4; i++) {
    const c = Math.cos(0.7 + i * 1.1), sn = Math.sin(0.7 + i * 1.1), u = (x * c - z * sn) * f, v = (x * sn + z * c) * f;
    const n = 1 - Math.abs(noise2(u, v, 90 + i * 13));
    s += n * n * a; a *= 0.5; f *= 2.07;
  }
  return s;
}
// (east of the edge that's Mount Marzipan: shared/world/slopes.js)
export function outerHeight(x, z) { return marzipan(x, z, wildHeight) ?? wildHeight(x, z); }
function wildHeight(x, z) {
  const h = terrainRaw(x, z), d = edgeDist(x, z);
  if (d <= 0) return h;
  // a drift bank right at the edge, a forested bench, then mountains that grow with distance
  const bank = smoothstep(0, 9, d) * 2.2 + smoothstep(0, 45, d) * 5 * (0.75 + 0.25 * fbm(x * 0.03, z * 0.03, 2, 61));
  // (lower straight behind Mount Humbug, so its top stands against the sky from anywhere in the village)
  const peaks = smoothstep(40, 330, d) * (45 + 160 * ridged(x * 0.0052, z * 0.0052)) * (z < NORTH ? 1 - 0.72 * smoothstep(0.62, 0.2, Math.abs(x - HUMBUG.x) / (130 + NORTH - z + 150)) : 1);
  // (and the last range goes down behind the one before it: nobody sees where the land stops)
  const out = h + (bank + peaks) * (1 - resortK(x, z)) * (1 - smoothstep(590, 745, d)) - 90 * smoothstep(590, 745, d), k = fjordK(x, z);
  if (k <= 0) return out;
  // the fjord north of Glacier Keep: a ragged lip level with the overlook, a sheer face, the sea floor (under
  // the sea ice), and far mountains rising out of the sea across the water
  const dz = z - WORLD_HALF, lip = k > 0.99 ? OVERLOOK.y : terrainRaw(x, WORLD_HALF);
  const t = smoothstep(0.25, 6.5, dz + noise2(x * 0.21, 3.7, 41) * 1.6);
  const face = Math.sin(t * Math.PI) * (noise2(x * 0.35, dz * 0.35, 43) * 2.2 + 0.6);
  const far = smoothstep(215, 430, dz) * (60 + 150 * ridged(x * 0.0052, z * 0.0052));
  return lerp(out, lerp(lip, FJORD.floor, t) + face + far, k);
}
// how much of the fjord there is at (x, z): all of it in the middle, opening wider out to sea, none to the sides
export function fjordK(x, z) {
  if (z <= WORLD_HALF) return 0;
  const hw = FJORD.w0 + (z - WORLD_HALF) * 0.9;
  return 1 - smoothstep(hw - 8, hw + 14, Math.abs(x));
}

export function surfaceRaw(x, z) {
  if (z < -162) return highIce(x, z) ? 'ice' : 'snow';
  if (x > 118 && onTarn(x, z)) return 'ice';
  const ld = lakeDist(x, z);
  if (ld < 0.97 && !(x > 122 && onTopland(x, z)) && Math.hypot(x - ISLAND.x, z - ISLAND.z) > ISLAND.r * 0.8) return 'ice';
  if (polylineDist(x, z, RIVER) < 2.7) return 'ice';
  for (const r of RINKS) if (Math.hypot(x - r.x, z - r.z) < r.r - 0.4) return 'ice';
  return 'snow';
}

export class Terrain {
  constructor() {
    const N = GRID_N, M = GRID_NZ;
    this.n = N; this.nz = M;
    this.h = new Float32Array(N * M);
    for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) {
      this.h[j * N + i] = terrainRaw(-WORLD_HALF + i * GRID_STEP, NORTH + j * GRID_STEP);
    }
    this.mounds = null;
  }
  // Snow banks, drifts and lumps (v0.43) are part of the ground: the layout hands them over once everything's placed,
  // and from then on whatever asks how high the ground is, a boot, a sled, a snowball or a bot, goes over them. Each is
  // { x, z, cos, sin, hw, hd, hf }: hf(lx, lz) is its height above the bare ground, the same sum its model is made from.
  setMounds(list) {
    const C = 6, G = new Map(); this.mounds = G;
    for (const m of list) {
      const r = Math.hypot(m.hw, m.hd);
      for (let j = Math.floor((m.z - r) / C); j <= Math.floor((m.z + r) / C); j++) for (let i = Math.floor((m.x - r) / C); i <= Math.floor((m.x + r) / C); i++) { const k = (j + 512) * 1024 + i + 512, a = G.get(k); if (a) a.push(m); else G.set(k, [m]); }
    }
  }
  moundAt(x, z) {
    const a = this.mounds && this.mounds.get((Math.floor(z / 6) + 512) * 1024 + Math.floor(x / 6) + 512); if (!a) return 0;
    let best = 0;
    for (const m of a) { const dx = x - m.x, dz = z - m.z, lx = dx * m.cos - dz * m.sin; if (lx > m.hw || lx < -m.hw) continue; const lz = dx * m.sin + dz * m.cos; if (lz > m.hd || lz < -m.hd) continue; const h = m.hf(lx, lz); if (h > best) best = h; }
    return best;
  }
  heightAt(x, z) { return this.mounds ? this.bareAt(x, z) + this.moundAt(x, z) : this.bareAt(x, z); }
  // Triangle-exact interpolation matching renderer triangulation:
  // cell split from (i+1,j) to (i,j+1).
  bareAt(x, z) {
    if (x < -WORLD_HALF || x > WORLD_HALF || z < NORTH || z > WORLD_HALF) return outerHeight(x, z);
    const N = this.n;
    const gx = clamp((x + WORLD_HALF) / GRID_STEP, 0, N - 1.0001);
    const gz = clamp((z - NORTH) / GRID_STEP, 0, this.nz - 1.0001);
    const i = Math.floor(gx), j = Math.floor(gz);
    const fx = gx - i, fz = gz - j;
    const h = this.h;
    const h00 = h[j * N + i], h10 = h[j * N + i + 1], h01 = h[(j + 1) * N + i], h11 = h[(j + 1) * N + i + 1];
    if (fx + fz <= 1) return h00 + (h10 - h00) * fx + (h01 - h00) * fz;
    return h11 + (h01 - h11) * (1 - fx) + (h10 - h11) * (1 - fz);
  }
  normalAt(x, z) {
    const e = 0.8;
    const dx = this.heightAt(x + e, z) - this.heightAt(x - e, z);
    const dz = this.heightAt(x, z + e) - this.heightAt(x, z - e);
    const l = Math.hypot(dx, 2 * e, dz);
    return [-dx / l, (2 * e) / l, -dz / l];
  }
  // (y: how high whoever's asking is. The room behind the falls has a snowy floor, whatever's on its roof)
  surfaceAt(x, z, y) { return y !== undefined && x > 119 && behindFalls(x, y, z) ? 'snow' : surfaceRaw(x, z); }
  zoneAt(x, z, y) {
    let best = null, bd = Infinity;
    for (const zn of ZONES) {
      if (y !== undefined && y < 9 && zn.id === 'skyglass') continue; // (that's the one upstairs)
      const d = zn.hx ? Math.max(Math.abs(x - zn.x) / zn.hx, Math.abs(z - zn.z) / zn.hz) : Math.hypot(x - zn.x, z - zn.z) / zn.r;
      if (d < 1 && d < bd) { bd = d; best = zn; }
    }
    return best;
  }
}

let shared = null;
export function getTerrain() { return shared || (shared = new Terrain()); }
export { segDist, canyonDist, glacierK };
