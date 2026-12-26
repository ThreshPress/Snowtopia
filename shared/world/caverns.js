// The Blue Halls (v0.43): the ice caverns under Mount Humbug. In at the end of the ice canyon, out at the back of Camp
// Two half way up the mountain, with side halls worth going out of your way for.
//
// They're really where they say they are: the same x and z as the mountain on top of them, so the map shows you walking
// about inside it. Only the height is moved, up into the pocket the delves use (CAVE_UP), so nothing of the outside can
// be seen from in there. A hall is a hollow (HALLS), a passage joins two (WAYS). One sum gives the floor and the roof at
// any point: walls are where the floor climbs to meet the roof. The same grid is what you stand on, what stops you
// (STEEP in physics.js), what a snowball hits and what's drawn (assets/procedural/caverns.js).
import { noise2, fbm, smoothstep, lerp, clamp } from '../math.js';
import { HUMBUG, onHumbug } from './humbug.js';

export const CAVE_UP = 1300, CAVE_LO = 1310, CAVE_HI = 1395;
export const inCave = (y) => y > CAVE_LO && y < CAVE_HI;
const DEG = Math.PI / 180, out = [Math.sin(238 * DEG), Math.cos(238 * DEG)]; // (out of the mountain, at the back door)
const CH = { x: HUMBUG.x + out[0] * 21, z: HUMBUG.z + out[1] * 21 };

export const HALLS = [
  { id: 'door', name: 'The Blue Door', sub: 'Mind your head. Mind your feet. Mind Gerald.', x: -68, z: -254, r: 7, y: 37.6, h: 7.5, col: 0 },
  { id: 'hall', name: 'The Hall of Columns', sub: 'Holding up the mountain since forever', x: -50, z: -278, r: 18, y: 34, h: 24, col: 1 },
  { id: 'drop', name: 'The Look-Before-You-Leap', sub: 'You will leap', x: -81, z: -287, r: 11, y: 38, h: 13, col: 2 },
  { id: 'lost', name: 'The Lost Expedition', sub: 'Last seen having lunch', x: -63, z: -308, r: 8.5, y: 46, h: 9, col: 3 },
  { id: 'garden', name: 'The Crystal Garden', sub: 'It hums, very quietly', x: -17, z: -291, r: 12, y: 44, h: 13, col: 4 },
  { id: 'chimney', name: 'The Chimney', sub: 'The mountain is breathing', x: CH.x, z: CH.z, r: 8, y: 44.5, h: 33, col: 5 },
];
const H = Object.fromEntries(HALLS.map((h) => [h.id, h]));
// passages: points [x, z, floor], how wide and how high
export const WAYS = [
  { p: [[-68, -247.5, 37.6], [-68, -254, 37.6]], w: 2.8, h: 5 },                 // the way in
  { p: [[-66, -257, 37.6], [-61, -266, 35.2], [-56, -270, 34]], w: 2.8, h: 5.2 },
  { p: [[-64, -281, 34], [-69, -283, 36], [-75, -285, 38]], w: 2.5, h: 4.6 },
  { p: [[-56, -291, 44], [-59, -297, 45], [-62, -303, 46]], w: 2.4, h: 4.6 },    // (from the gallery)
  { p: [[-36, -281, 34], [-30, -285, 38.5], [-24, -289, 44]], w: 2.7, h: 5 },
  { p: [[-57, -311, 46], [-42, -311, 46], [-28, -303, 45], [-22, -297, 44]], w: 2.4, h: 4.4 },
  { p: [[-14, -283, 44], [-9, -274, 44.4], [CH.x + 1.5, CH.z - 6, 44.5]], w: 2.6, h: 5 },
  { p: [[CH.x + out[0] * 5.5, CH.z + out[1] * 5.5, 67], [CH.x + out[0] * 12.4, CH.z + out[1] * 12.4, 67]], w: 2.5, h: 4.6 }, // the way out
];
// where you come out, inside and outside, and which way you face (at the top: along the road to the camp, not over the edge)
const cz = (a, dr) => onHumbug(a, dr);
export const MOUTHS = {
  low: { in: [-68, 37.6, -249.4], inYaw: Math.PI, out: [-67.6, -236.4], outYaw: 0, at: [-68, -241.6], yaw: 0, name: 'The Blue Halls' },
  high: { in: [CH.x + out[0] * 10.6, 67, CH.z + out[1] * 10.6], inYaw: 238 * DEG + Math.PI, out: cz(238, 0.6), outYaw: Math.atan2(-Math.cos(238 * DEG), Math.sin(238 * DEG)), at: cz(238, -4.4), yaw: 238 * DEG, name: 'The back door of the Blue Halls' },
};

// steps up and down inside a hall, added to its floor
function shape(h, x, z) {
  const dx = x - h.x, dz = z - h.z, r = Math.hypot(dx, dz);
  if (h.id === 'hall') { // the gallery: a shelf ten metres up round the south-west side of it
    const a = Math.atan2(dx, dz) / DEG, d = Math.abs(((a - 198 + 540) % 360) - 180); // (the passage leaves at 206; it stops short of the one to the west, down on the floor)
    return 10 * smoothstep(12.2, 13.9, r + 0.6 * noise2(x * 0.4, z * 0.4, 251)) * (1 - smoothstep(42, 50, d));
  }
  if (h.id === 'drop') return -10.5 * (1 - smoothstep(5.6, 7.4, Math.hypot(dx + 0.6, dz + 0.4) + noise2(x * 0.3, z * 0.3, 252) * 0.8));
  if (h.id === 'garden') return 0.5 * noise2(x * 0.25, z * 0.25, 253);
  if (h.id === 'chimney') { const k = dx * out[0] + dz * out[1], s = Math.abs(dx * out[1] - dz * out[0]); return 22.5 * smoothstep(2.9, 4.4, k) * (1 - smoothstep(3.4, 5.2, s) * (1 - smoothstep(6.5, 8, k))); } // the landing at the top
  return 0;
}
const way = [0, 0];
function onWay(W, x, z) { // how far from its middle, and the floor there
  let bd = 1e9, by = 0;
  for (let i = 0; i < W.p.length - 1; i++) { const [ax, az, ay] = W.p[i], [bx, bz, b] = W.p[i + 1], ux = bx - ax, uz = bz - az, t = clamp(((x - ax) * ux + (z - az) * uz) / (ux * ux + uz * uz), 0, 1), d = Math.hypot(x - ax - ux * t, z - az - uz * t); if (d < bd) { bd = d; by = lerp(ay, b, t); } }
  way[0] = bd; way[1] = by; return way;
}
const dome = (k) => Math.sqrt(1 - (1 - clamp(k, 0, 1)) ** 2);
// floor and roof at (x, z), and how far inside the ice you are (d: below 0 in the open)
export function hollow(x, z, o = {}) {
  const wob = noise2(x * 0.22, z * 0.22, 241) * 0.9 + noise2(x * 0.6, z * 0.6, 242) * 0.35;
  let D = 99, fy = 0, fw = 0, roof = -1e9;
  const put = (d, y, h, L) => {
    if (d < D) D = d; if (d > 1.3) return;
    const w = (1.35 - d) ** 3; fy += y * w; fw += w; if (d < 0) roof = Math.max(roof, y + h * dome(-d / L));
  };
  for (const h of HALLS) { const d = Math.hypot(x - h.x, z - h.z) - h.r + wob; if (d < 1.3) { const s = shape(h, x, z); put(d, h.y + s, h.h - s, h.r * 0.85); } }
  for (const W of WAYS) { const [q, y] = onWay(W, x, z); put(q - W.w + wob * 0.4, y, W.h, W.w * 0.8); }
  o.d = D; if (D > 1.3) { o.floor = 999; o.roof = 999; return o; }
  const f = fy / fw + noise2(x * 0.5, z * 0.5, 243) * 0.12; if (roof < f + 2.7 && D < -1.1) roof = f + 2.7; roof += fbm(x * 0.3, z * 0.3, 2, 244) * Math.min(1.4, Math.max(0, roof - f - 3.4) * 0.4);
  const top = Math.max(f + 1.2, roof), k = smoothstep(-1.35, 0.3, D);
  o.floor = lerp(f, top + 1.2, k); o.roof = lerp(top, top + 0.6, k); o.base = f; return o;
}

// ---------- the grid ----------
export const CB = { x0: -96, x1: 8, z0: -322, z1: -244, step: 1 };
export class Cave {
  constructor() {
    const N = this.nx = CB.x1 - CB.x0 + 1, M = this.nz = CB.z1 - CB.z0 + 1, o = {};
    this.f = new Float32Array(N * M); this.r = new Float32Array(N * M); this.d = new Float32Array(N * M);
    for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { hollow(CB.x0 + i, CB.z0 + j, o); const k = j * N + i; this.d[k] = o.d; this.f[k] = o.floor + (o.floor < 900 ? CAVE_UP : CAVE_UP); this.r[k] = o.roof + CAVE_UP; }
    // (solid ice next to a wall is only a little higher than the wall, so the wall's top is where it should be)
    for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { const k = j * N + i; if (this.f[k] < 2000) continue; let b = -1; for (let dj = -1; dj < 2; dj++) for (let di = -1; di < 2; di++) { const q = (j + dj) * N + i + di; if (i + di >= 0 && i + di < N && j + dj >= 0 && j + dj < M && this.f[q] < 2000) b = Math.max(b, this.f[q]); } this.f[k] = b > 0 ? b + 5 + 2000 : 4000; }
    for (let k = 0; k < N * M; k++) if (this.f[k] >= 3000 && this.f[k] < 4000) this.f[k] -= 2000;
  }
  at(A, x, z) {
    const gx = clamp(x - CB.x0, 0, this.nx - 1.0001), gz = clamp(z - CB.z0, 0, this.nz - 1.0001), i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j, N = this.nx, h00 = A[j * N + i], h10 = A[j * N + i + 1], h01 = A[(j + 1) * N + i], h11 = A[(j + 1) * N + i + 1];
    return fx + fz <= 1 ? h00 + (h10 - h00) * fx + (h01 - h00) * fz : h11 + (h01 - h11) * (1 - fx) + (h10 - h11) * (1 - fz);
  }
  floorAt(x, z) { return this.at(this.f, x, z); }
  roofAt(x, z) { return this.at(this.r, x, z); }
  open(x, z) { return this.at(this.d, x, z) < 0.2; }
}
let shared = null;
export const getCave = () => shared || (shared = new Cave());
export function hallAt(x, z) { let b = null, bd = 1.5; for (const h of HALLS) { const d = Math.hypot(x - h.x, z - h.z) - h.r; if (d < bd) { bd = d; b = h; } } return b; }

// ---------- what's in there (heights as on the mountain; layout.js adds CAVE_UP) ----------
// col: a column of ice you can stand on (r wide), stack: a block set in the wall, slab: one riding on steam
export const INSIDE = [
  // up to the gallery in the Hall of Columns, and out along the broken ones to the chest
  { t: 'col', x: -47, z: -270.5, y: 36.1, r: 1.5 }, { t: 'col', x: -43.2, z: -273.6, y: 38.2, r: 1.35 }, { t: 'col', x: -42.6, z: -278.8, y: 40.3, r: 1.3 }, { t: 'col', x: -44.6, z: -283.6, y: 42.3, r: 1.4 }, { t: 'col', x: -48.6, z: -287, y: 43.4, r: 1.3 },
  { t: 'col', x: -54.4, z: -283.6, y: 45.6, r: 1.15 }, { t: 'col', x: -52.6, z: -279.2, y: 47.3, r: 1.8 },
  // out of the pit again
  { t: 'col', x: -86.4, z: -285.2, y: 29.7, r: 1.2 }, { t: 'col', x: -85.6, z: -289.4, y: 31.8, r: 1.15 }, { t: 'col', x: -81.6, z: -291.6, y: 33.9, r: 1.15 }, { t: 'col', x: -77.6, z: -289.6, y: 36.0, r: 1.15 },
  // up the crystals
  { t: 'crys', x: -13.4, z: -297.6, y: 45.9, r: 1.25 }, { t: 'crys', x: -9.6, z: -294.4, y: 47.8, r: 1.2 }, { t: 'crys', x: -9.0, z: -289.6, y: 49.6, r: 1.6 },
  // up the Chimney: blocks, and slabs that rise and sink as the mountain breathes
  { t: 'col', x: CH.x + 3.4, z: CH.z - 1.4, y: 46.6, r: 1.25 }, { t: 'slab', x: CH.x + 3.0, z: CH.z + 2.6, y: 50.4, r: 1.5, bob: [3.1, 7, 0] },
  { t: 'col', x: CH.x - 0.6, z: CH.z + 4.6, y: 54.0, r: 1.35 }, { t: 'slab', x: CH.x - 0.2, z: CH.z + 0.6, y: 57.9, r: 1.5, bob: [3.1, 7, 0.5] },
  { t: 'col', x: CH.x + 1.6, z: CH.z - 4.0, y: 61.4, r: 1.35 }, { t: 'col', x: CH.x - 1.7, z: CH.z - 1.3, y: 63.4, r: 1.1 }, { t: 'col', x: CH.x - 2.2, z: CH.z + 2.8, y: 65.3, r: 1.1 },
];
export const CAVE_CHESTS = [
  { id: 'c_columns', x: -52.6, z: -279.2, y: 47.3, tier: 'gold', climb: 1, rot: 0.6 },
  { id: 'c_leap', x: -82.4, z: -286.8, y: 27.5, tier: 'crystal', rot: 2.2 },
  { id: 'c_lost', x: -66.6, z: -311.2, y: 46, tier: 'gold', rot: 0.7 },
  { id: 'c_garden', x: -9.0, z: -289.6, y: 49.6, tier: 'crystal', climb: 1, rot: -1.6 },
];
export const CAVE_SWEETS = [
  { id: 'hb9', x: -56.6, z: -290.4, y: 45, at: 'up on the gallery in the Hall of Columns' },
  { id: 'hb10', x: -63.6, z: -304.6, y: 47, at: 'with the Lost Expedition' },
  { id: 'hb11', x: -23.6, z: -284.4, y: 45, at: 'in the Crystal Garden' },
  { id: 'hb12', x: CH.x + 1.6, z: CH.z - 4.0, y: 62.4, at: 'high up in the Chimney' },
];
// lamps: old lanterns the penguins left behind (warm), and crystals (cold)
export const CAVE_LAMPS = [
  { x: -71.6, z: -251, y: 40.2, k: 1.9, r: 13, w: 1 }, { x: -61.4, z: -268.8, y: 37.6, k: 1.8, r: 14, w: 1 }, { x: -40.2, z: -270, y: 38, k: 2.4, r: 21, c: [0.35, 0.72, 1] }, { x: -53, z: -291.6, y: 47.4, k: 2.2, r: 18, w: 1 }, { x: -52.6, z: -279.2, y: 50.6, k: 1.7, r: 17, c: [1, 0.86, 0.45] },
  { x: -73.8, z: -288.8, y: 41.4, k: 1.8, r: 14, w: 1 }, { x: -82.4, z: -286.8, y: 30.6, k: 1.7, r: 13, c: [0.72, 0.5, 1] }, { x: -61, z: -311, y: 48.6, k: 2.6, r: 15, w: 1 },
  { x: -11, z: -295.4, y: 48.4, k: 2.5, r: 17, c: [0.45, 1, 0.8] }, { x: -23.6, z: -294.6, y: 47, k: 2.2, r: 15, c: [0.95, 0.45, 0.9] },
  { x: CH.x + 0.6, z: CH.z - 6.2, y: 47.4, k: 2.0, r: 15, w: 1 }, { x: CH.x + 5.2, z: CH.z + 1.4, y: 58.5, k: 2.3, r: 17, c: [0.4, 0.75, 1] }, { x: CH.x + out[0] * 6.4 - out[1] * 2.6, z: CH.z + out[1] * 6.4 + out[0] * 2.6, y: 69.6, k: 2.4, r: 15, w: 1 },
];
export const CAMP_LOST = { x: -63, z: -308, y: 46 };
