// Smooth, softly painted terrain chunks (per-vertex normals and colours) built from the
// shared heightfield. Positions match the physics triangulation exactly.
import { tarnDist } from '../../../shared/world/aurora.js';
import { GB } from '../engine/geometry.js';
import { WORLD_HALF, NORTH } from '../../../shared/constants.js';
import { GRID_N, GRID_NZ, GRID_STEP, ICE_Y, lakeDist, pathLook, ISLAND, outerHeight, edgeDist } from '../../../shared/world/terrain.js';
import { HUMBUG, glacierK, canyonDist } from '../../../shared/world/humbug.js';
import { hexToRgb, mixRgb } from '../engine/math3d.js';
import { fbm, smoothstep } from '../../../shared/math.js';
import { EAST } from '../../../shared/world/slopes.js';

const DEEP = hexToRgb('#2f8fc9'), PALE = hexToRgb('#a9e3f7'); // (the glacier's own ice: deep down, and near the top)
const SNOW = hexToRgb('#f6f9ff'), SNOW_SHADE = hexToRgb('#dfe9fb'), SNOW_WARM = hexToRgb('#fffaf3'), ROCK = hexToRgb('#7d8aa8'), ROCK_D = hexToRgb('#5f6b8a');
const PATH = hexToRgb('#eadfd0'), ICE = hexToRgb('#94cfe6'), ICE_D = hexToRgb('#6fb5d6'), STONE = hexToRgb('#ddd3c6'), CASTLE = hexToRgb('#dcefff');

export const CHUNKS = 5;
export const CHUNK_CELLS = (GRID_N - 1) / CHUNKS;
export const CHUNKS_Z = (GRID_NZ - 1) / CHUNK_CELLS; // (eight north to south since the high country opened: v0.43)

let cache = null;
function vertexData(T) {
  if (cache) return cache;
  const N = GRID_N, M = GRID_NZ, H = T.h;
  const nrm = new Float32Array(N * M * 3), col = new Float32Array(N * M * 3);
  // past the border the land carries on (outerHeight), so edge normals match the land beyond: no seam
  const h = (i, j) => (i < 0 || j < 0 || i >= N || j >= M ? outerHeight(-WORLD_HALF + i * GRID_STEP, NORTH + j * GRID_STEP) : H[j * N + i]);
  for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) {
    const dx = h(i + 1, j) - h(i - 1, j), dz = h(i, j + 1) - h(i, j - 1);
    const nx = -dx, ny = 2 * GRID_STEP, nz = -dz, l = Math.hypot(nx, ny, nz);
    const o = (j * N + i) * 3;
    nrm[o] = nx / l; nrm[o + 1] = ny / l; nrm[o + 2] = nz / l;
    const x = -WORLD_HALF + i * GRID_STEP, z = NORTH + j * GRID_STEP, y = H[j * N + i];
    const c = colorAt(T, x, y, z, ny / l);
    col[o] = c[0]; col[o + 1] = c[1]; col[o + 2] = c[2];
  }
  return (cache = { nrm, col });
}

export function colorAt(T, x, y, z, slopeY) {
  const n = fbm(x * 0.05, z * 0.05, 2, 77) * 0.5 + 0.5;
  let c = mixRgb(SNOW, SNOW_SHADE, smoothstep(0.98, 0.84, slopeY) * 0.9 + n * 0.18);
  c = mixRgb(c, SNOW_WARM, smoothstep(0.55, 0.9, n) * 0.35);
  // ground under Aurora Lake's see-through ice (round the island and at the shore) is lakebed, not snow or pale
  // ice, or it shows through as squares
  if (y < ICE_Y + 0.06 && lakeDist(x, z) < 0.95) return mixRgb([0.13, 0.35, 0.5], [0.18, 0.42, 0.57], n);
  if (z < -176 && z > -312) { // (the sides of the glacier and of the canyon in it are blue ice, bluer the deeper they go)
    const g = glacierK(x, z), cd = canyonDist(x, z);
    if ((g > 0.04 || cd < 8) && slopeY < 0.86 && x < -40) return mixRgb(mixRgb(DEEP, PALE, smoothstep(HUMBUG.floor, HUMBUG.floor + 15, y) * 0.8 + n * 0.25), c, smoothstep(0.62, 0.86, slopeY));
  }
  if (T.surfaceAt(x, z) === 'ice' && !(y > ICE_Y + 0.07 && lakeDist(x, z) < 1.05)) return mixRgb(ICE, ICE_D, n); // (up on the lake's shore, or its island, it's snow)
  const pd = pathLook(x, z);
  if (Math.hypot(x, z) < 14.5) c = mixRgb(STONE, SNOW, 0.25 + n * 0.2);
  else if (pd < 3.4) c = mixRgb(c, PATH, smoothstep(3.4, 1.6, pd) * 0.85);
  if (Math.abs(x) < 23 && z > 72 && z < 118) c = mixRgb(c, CASTLE, 0.55);
  if (slopeY < 0.8) c = mixRgb(c, mixRgb(ROCK, ROCK_D, n), smoothstep(0.8, 0.62, slopeY));
  return c;
}

export function buildTerrainChunk(T, ci, cj) {
  const g = new GB();
  const N = GRID_N, H = T.h, { nrm, col } = vertexData(T);
  const V = (i, j) => {
    const o = (j * N + i) * 3;
    // (what's under the lake's ice goes well under it, v0.41: level with it, the triangles along the shore came up through
    // the ice as a row of dark teeth. You stand on the ice there, so nothing you can feel has moved.)
    const x = -WORLD_HALF + i * GRID_STEP, z = NORTH + j * GRID_STEP, h = H[j * N + i], y = h < ICE_Y + 0.07 && lakeDist(x, z) < 0.945 ? ICE_Y - 0.35 : x > 125 && z > 30 && z < 82 && h > 10.9 && tarnDist(x, z) < 0.95 ? h - 0.5 : h; // (the ice ends at 0.965; Skyglass's the same)
    g.vert(x, y, z, nrm[o], nrm[o + 1], nrm[o + 2], col[o], col[o + 1], col[o + 2]);
  };
  const inLake = (i, j) => {
    const a = H[j * N + i], b = H[j * N + i + 1], c = H[(j + 1) * N + i], d = H[(j + 1) * N + i + 1];
    if (Math.max(a, b, c, d) > ICE_Y + 0.01) return false;
    const x = -WORLD_HALF + (i + 0.5) * GRID_STEP, z = NORTH + (j + 0.5) * GRID_STEP;
    return lakeDist(x, z) < 0.93 && Math.hypot(x - ISLAND.x, z - ISLAND.z) > ISLAND.r;
  };
  for (let j = cj * CHUNK_CELLS; j < (cj + 1) * CHUNK_CELLS; j++) {
    for (let i = ci * CHUNK_CELLS; i < (ci + 1) * CHUNK_CELLS; i++) {
      if (inLake(i, j)) continue; // lake drawn as see-through ice
      V(i, j); V(i, j + 1); V(i + 1, j);
      V(i + 1, j + 1); V(i + 1, j); V(i, j + 1);
    }
  }
  return g;
}

// ---------- the land beyond the edge ----------
// Four strips grow outward from the sides of the playable square. Columns along each side line up with the
// terrain grid at the border (2.5 m apart, same heights, same normals), rows get further apart with distance
// (2.5 m at the edge, about 70 m at the far end), and neighbouring strips share their diagonal seams, so
// the whole thing is watertight. Returns a few GBs per side, for culling.
export const OUTER_ROWS = 36;
export const outerRowDist = (k) => GRID_STEP * (Math.pow(1.1, k) - 1) / 0.1;
export function buildOuterTerrain(T) {
  // (the world is taller than it's wide: 300 m across, 480 north to south, its middle well up towards the mountains)
  const K = OUTER_ROWS, E = WORLD_HALF, EZ = (WORLD_HALF - NORTH) / 2, CZ = (WORLD_HALF + NORTH) / 2, SEG = 4, cols = (side) => (side % 2 ? GRID_NZ : GRID_N) - 1;
  const out = [];
  const hAt = (x, z) => (edgeDist(x, z) <= 0 ? T.bareAt(x, z) : outerHeight(x, z));
  // side: 0 north (+z), 1 east (+x), 2 south (-z), 3 west (-x); point at column c (0..M) and row k
  const pt = (side, c, k) => {
    const d = outerRowDist(k), t = 2 * c / cols(side) - 1, w = t * (E + d), wz = t * (EZ + d), o = E + d, oz = EZ + d;
    return side === 0 ? [w, CZ + oz] : side === 1 ? [o, CZ - wz] : side === 2 ? [-w, CZ - oz] : [-o, CZ + wz];
  };
  const cache = new Map();
  const vtx = (side, c, k) => {
    const [x, z] = pt(side, c, k), key = x.toFixed(2) + ',' + z.toFixed(2);
    let v = cache.get(key);
    if (!v) {
      // (Mount Marzipan has a finer mesh of its own: this one ducks under it)
      const y = (k === 0 ? hAt(x, z) : outerHeight(x, z)) - 60 * smoothstep(8, 60, x - EAST.x0) * smoothstep(-90, 5, z - EAST.z0) * smoothstep(-90, 5, EAST.z1 - z) * smoothstep(-90, 5, EAST.x1 - x);
      const e = k === 0 ? GRID_STEP : Math.max(GRID_STEP, (outerRowDist(k + 1) - outerRowDist(k - 1)) * 0.5);
      const dx = hAt(x + e, z) - hAt(x - e, z), dz = hAt(x, z + e) - hAt(x, z - e), l = Math.hypot(dx, 2 * e, dz);
      const n = [-dx / l, (2 * e) / l, -dz / l];
      const c0 = colorAt(T, x, y, z, n[1]);
      v = [x, y, z, n, c0]; cache.set(key, v);
    }
    return v;
  };
  const put = (g, a, b, c) => {
    // keep every triangle facing up
    const ux = b[0] - a[0], uz = b[2] - a[2], vx = c[0] - a[0], vz = c[2] - a[2];
    if (ux * vz - uz * vx > 0) { const t = b; b = c; c = t; }
    for (const v of [a, b, c]) g.vert(v[0], v[1], v[2], v[3][0], v[3][1], v[3][2], v[4][0], v[4][1], v[4][2]);
  };
  for (let side = 0; side < 4; side++) {
    const per = cols(side) / SEG;
    for (let sgm = 0; sgm < SEG; sgm++) {
      const g = new GB();
      for (let k = 0; k < K; k++) {
        for (let c = sgm * per; c < (sgm + 1) * per; c++) {
          const a = vtx(side, c, k), b = vtx(side, c + 1, k), cc = vtx(side, c, k + 1), d = vtx(side, c + 1, k + 1);
          put(g, a, b, cc); put(g, b, d, cc);
        }
      }
      out.push(g);
    }
  }
  return out;
}
