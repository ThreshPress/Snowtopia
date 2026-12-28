// Aurora Lake, both of them (v0.49). The lake you know has grown a wide bay to the south, with a hockey rink on it
// (Waddle Gardens). At its east end stands a cliff, and over the cliff comes the Aurora Falls, frozen solid. Above that,
// eleven metres up, there's another lake that nobody down below knew about: Skyglass. And because the falls froze a
// little way out from the rock, there's a way in behind them.
//
// Two layers in one place is something the ground (one height per spot) can't do by itself: the cliff's top and the
// roof of the room behind the falls are colliders (CLIFF, ROOF, layout.js puts them in), and the ground underneath is
// low. Everywhere else the ground is just the ground, and terrain.js asks auroraHeight() for it.
import { smoothstep, lerp, clamp, noise2 } from '../math.js';

export const ICE_Y = -1.0;
export const LAKE = { x: 90, z: 15, rx: 40, rz: 32 };
export const BAY = { x: 95, z: 54, hx: 28, hz: 20 };           // (a rounded oblong, melted into the round lake)
export const RINK = { x: 94, z: 57, hw: 20, hd: 11.5, r: 6 };  // the ice inside the boards: goals at the two ends, west and east

const cube = (a, b) => Math.cbrt(a * a * a + b * b * b), smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
export function mainDist(x, z) { const dx = (x - LAKE.x) / LAKE.rx, dz = (z - LAKE.z) / LAKE.rz; return Math.sqrt(dx * dx + dz * dz); }
// how far out from the middle of the lake: 1 is the shore, all the way round, bay and all
export function lakeDist(x, z) { const a = mainDist(x, z); return z < 12 ? a : smin(a, cube(Math.abs(x - BAY.x) / BAY.hx, Math.abs(z - BAY.z) / BAY.hz) + noise2(x * 0.11, z * 0.11, 403) * 0.05 * smoothstep(38, 52, z), 0.25); }
// the point at angle a (from the lake's middle) where lakeDist is k. The shore turns no corner a line from the middle can't
// see, so there's always exactly one. (Well inside, it's just that share of the way out)
const SH = new Map();
export function shorePt(a, k = 1) {
  const q = Math.max(k, 0.86), key = Math.round(a * 1e4) * 100 + Math.round(q * 1e3) / 1e3; let r = SH.get(key);
  if (r === undefined) { const c = Math.cos(a), s = Math.sin(a); let lo = 20, hi = 90; for (let i = 0; i < 26; i++) { const m = (lo + hi) / 2; if (lakeDist(LAKE.x + c * m, LAKE.z + s * m) < q) lo = m; else hi = m; } r = (lo + hi) / 2; if (SH.size < 20000) SH.set(key, r); }
  r *= k / q; return [LAKE.x + Math.cos(a) * r, LAKE.z + Math.sin(a) * r];
}

// ---------- the cliff and the lake on top of it ----------
export const TOP_Y = 11;                                       // how high Skyglass is (its ice, and the snow round it)
export const FLOOR_Y = -0.8;                                   // the floor of the room behind the falls
// the face of the cliff, north to south. d: how deep the solid rock goes behind it, y0: where it starts (a doorway under it)
export const CLIFF = [
  { a: [130.8, 25.4], b: [125.8, 28.4], d: 4.6 }, { a: [125.8, 28.4], b: [123.0, 33.0], d: 3.4 }, { a: [123.0, 33.0], b: [122.5, 37.4], d: 2.1 },
  { a: [122.5, 37.4], b: [122.5, 41.0], d: 2.1, y0: 3.4 },     // the way in, behind the falls
  { a: [122.5, 41.0], b: [122.7, 46.0], d: 2.1 }, { a: [122.7, 46.0], b: [122.0, 53.0], d: 5.4 }, { a: [122.0, 53.0], b: [123.1, 60.0], d: 5.4 }, { a: [123.1, 60.0], b: [122.2, 67.0], d: 5.4 },
  { a: [122.2, 67.0], b: [123.8, 74.0], d: 5.4 }, { a: [123.8, 74.0], b: [127.4, 80.4], d: 5.4 }, { a: [127.4, 80.4], b: [133.4, 84.6], d: 4.8 },
];
const FRONT = [CLIFF[0].a, ...CLIFF.map((c) => c.b)];
export const cliffLine = FRONT;
const TOPLAND = [...FRONT, [140, 87], [150, 84], [150, 27], [140, 25.4]];  // everything up there
// Skyglass: long, narrow and very still; and the little stream out of it that goes over the edge
export const TARN = { x: 135.2, z: 57.4, hx: 8.7, hz: 23 };
export const OUTLET = { x0: 117.9, x1: 130, z0: 36.7, z1: 41.7 };
export function tarnDist(x, z) { return cube(Math.abs(x - TARN.x) / TARN.hx, Math.abs(z - TARN.z) / TARN.hz) + noise2(x * 0.16, z * 0.16, 401) * 0.035; }
export const onOutlet = (x, z) => x > OUTLET.x0 && x < OUTLET.x1 && z > OUTLET.z0 && z < OUTLET.z1;
export const onTarn = (x, z) => tarnDist(x, z) < 0.97 || onOutlet(x, z);
// where the ground stays low, because there's a room there (and a store room behind it)
const HOLE = { x0: 121, x1: 139, z0: 32, z1: 45.6 };
export const ROOF = { x0: 124.2, x1: 143, z0: 29.6, z1: 49.2, y0: 5.5 };
export const CAVE = { x0: 124.6, x1: 132.4, z0: 34.4, z1: 44.4, door: [38.1, 40.9], back: { x0: 133.6, x1: 137.2, z0: 36.6, z1: 42.4, y: 4.4 } };
// inside the room or the space behind the ice (as opposed to on the roof of it)
export const behindFalls = (x, y, z) => y < 9 && x > 119.3 && x < 137.4 && z > 34.2 && z < 46 && y > -3;
// the path up: gentle enough to walk, and to come down on a sled and go right across the lake
export const TRAIL = [[127, 5.5, -0.9], [131, 12, 1.6], [134, 18, 4.7], [136.6, 23.4, 7.9], [137.4, 29.4, 11]];

function lineNear(x, z, pts, closed) { // nearest point on a line of points: [distance, which piece, how far along it, side]
  let d = 1e9, at = 0, t0 = 0, side = 1; const n = closed ? pts.length : pts.length - 1;
  for (let i = 0; i < n; i++) { const p = pts[i], q = pts[(i + 1) % pts.length], ux = q[0] - p[0], uz = q[1] - p[1], t = clamp(((x - p[0]) * ux + (z - p[1]) * uz) / (ux * ux + uz * uz), 0, 1), e = Math.hypot(x - p[0] - ux * t, z - p[1] - uz * t); if (e < d) { d = e; at = i; t0 = t; side = ux * (z - p[1]) - uz * (x - p[0]) <= 0 ? 1 : -1; } }
  return [d, at, t0, side];
}
function inside(x, z, pts) { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, zi] = pts[i], [xj, zj] = pts[j]; if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c; } return c; }
export const onTopland = (x, z) => x > 122 && z > 25 && z < 87 && inside(x, z, TOPLAND);
// how far in from the cliff's edge (less than 0: out in front of it)
export function cliffD(x, z) { const q = lineNear(x, z, FRONT); return inside(x, z, TOPLAND) ? q[0] : -q[0]; }
export const nearFalls = (x, z) => x > 112 && z > 2 && z < 98;
// round here the hillsides are as steep as they look, and you can catch hold of a ledge (physics.js)
export const fallsRough = (x, z) => x > 117.5 && z > 9 && z < 96;

// the ground at (x, z), given what the hills would have made it (terrain.js has already sunk the lake into them)
export function auroraHeight(x, z, h) {
  if (!nearFalls(x, z)) return h;
  const [d, , , ] = lineNear(x, z, FRONT), up = inside(x, z, TOPLAND), end = smoothstep(26, 34, z) * (1 - smoothstep(76, 85, z));
  if (up) {
    const back = lerp(TOP_Y, Math.max(h, TOP_Y), smoothstep(145, 150, x)), low = lerp(h, -0.9, Math.max(end, 0.55));
    h = lerp(low, back, smoothstep(2.3, 3.2, d));
    if (x > HOLE.x0 && x < HOLE.x1 && z > HOLE.z0 && z < HOLE.z1) return FLOOR_Y;
  } else {
    // in front of it: level snow to the foot of the rock
    const f = (1 - smoothstep(1.5, 6, d)) * end; if (f > 0 && x > 116) h = lerp(h, Math.max(ICE_Y, FLOOR_Y + noise2(x * 0.3, z * 0.3, 402) * 0.08), f);
    // the two ends, where the hill comes up to meet it
    const e = lineNear(x, z, TOPLAND, true); if (e[1] >= FRONT.length - 1 && x < 150) h = lerp(h, TOP_Y, 1 - smoothstep(0.3, 6, e[0]));
  }
  const t = lineNear(x, z, TRAIL); if (t[0] < 5) { const p = TRAIL[t[1]], q = TRAIL[t[1] + 1]; h = lerp(h, lerp(p[2], q[2], t[2]), 1 - smoothstep(2.1, 5, t[0])); }
  return h;
}
export function trailDist(x, z) { return lineNear(x, z, TRAIL)[0]; }

// ---------- ways up ----------
// Shelves of ice up the cliff. The first seven are the way to the top; the last two are for people who look behind things.
export const SHELVES = [
  { id: 'a1', x: 120.9, z: 49.6, y: 0.7, r: 1.35 }, { id: 'a2', x: 120.4, z: 53.5, y: 2.3, r: 1.35 }, { id: 'a3', x: 121.4, z: 57.6, y: 3.9, r: 1.35 },
  { id: 'a4', x: 121.0, z: 62.0, y: 5.4, r: 2.1, box: 1 },     // (the Box Seats: the best view of the hockey there is)
  { id: 'a5', x: 120.5, z: 66.6, y: 6.9, r: 1.35 }, { id: 'a6', x: 121.5, z: 70.7, y: 8.4, r: 1.35 }, { id: 'a7', x: 123.0, z: 74.8, y: 9.8, r: 1.35 },
  { id: 'n1', x: 120.6, z: 49.3, y: 4.0, r: 1.2, nook: 1 }, { id: 'n2', x: 120.4, z: 45.4, y: 5.5, r: 1.15, nook: 1 },
];
// the frozen falls: a curtain of ice this far out from the rock, a lip over the top, closed off at the north end
export const FALLS = { x0: 118.0, x1: 119.4, z0: 34.6, z1: 43.6, lip: 9.7, y1: TOP_Y };
export const NOOK = { x0: 119.4, x1: 122.7, z0: 36.6, z1: 43.4, y: 6.4 };  // a shelf between the ice and the rock, over your head as you walk in
// the brow of rock over the far side of Skyglass, with four great icicles hanging off it. Knock one down with a snowball and
// it stands in the ice, flat end up: a stepping stone. (y: how high its top is, once it's standing)
export const BROW = { x0: 140.6, x1: 150, z0: 40.6, z1: 57.4, y0: 20.4, y1: 21.2 };
export const NEST = { x0: 141.4, x1: 150, z0: 58.6, z1: 66.4, y: 18.6 };
export const ICICLES = [{ x: 142.0, z: 43.4, y: 12.7, r: 1.0 }, { x: 141.6, z: 47.2, y: 14.3, r: 1.05 }, { x: 142.0, z: 51.0, y: 15.9, r: 1.1 }, { x: 141.8, z: 54.8, y: 17.4, r: 1.15 }];
export const ICICLE = { fall: 0.75, back: 80, near: 15 };

// ---------- the ice chimes, in the room behind the falls ----------
// Five hanging icicles, long to short, low to high (steps of a scale, so any of them sound well together). The falls sing a
// few notes; play them back with snowballs (or a tap) and they sing a longer bit. Three times, and the back wall opens.
export const CHIMES = [0, 1, 2, 3, 4].map((i) => { const a = (i - 2) * 0.5; return { i, x: 127.3 + Math.cos(a) * 3.9, z: 39.5 + Math.sin(a) * 4.0, len: 2.5 - i * 0.36, r: 0.34 - i * 0.025, top: 4.6, note: [0, 2, 4, 7, 9][i], col: [[0.42, 0.62, 1], [0.35, 0.86, 1], [0.42, 1, 0.78], [1, 0.8, 0.45], [1, 0.55, 0.8]][i] }; });
export const TUNES = [[2, 4, 3], [2, 4, 3, 1], [2, 4, 3, 1, 0]]; // (every go adds one note to the end: the same tune, a little further on)
export const SINGER = { x: 126.4, z: 39.5 };                   // the round stone of ice in the middle that starts them off
export const CHIME = { first: 1.0, gap: 0.62, wait: 14, sent: 0.2 };

// ---------- eight glass fish ----------
// Somebody once blew a shoal of little fish out of glass and hid them round both lakes. Old Floe says it was his gran.
export const FISH = [
  { id: 'gf1', x: 121.3, z: 36.1, y: FLOOR_Y, at: 'behind the falls' },
  { id: 'gf2', x: 121.2, z: 62.6, y: 5.4, at: 'up in the Box Seats' },
  { id: 'gf3', hut: 2, at: 'on the roof of a fishing hut' },
  { id: 'gf4', x: 134.6, z: 81.6, y: TOP_Y, at: 'at the far end of Skyglass' },
  { id: 'gf5', x: 146.6, z: 62.5, y: NEST.y, at: 'on the ledge over Skyglass' },
  { id: 'gf6', goal: 1, at: 'on top of a goal' },
  { id: 'gf7', x: 118.9, z: 39.2, y: TOP_Y, at: 'on the very edge of the falls' },
  { id: 'gf8', x: 146, z: 49, y: BROW.y1, at: 'up above the icicles' },
];
export const FISH_IDS = FISH.map((f) => f.id);
export const fishCount = (has) => FISH_IDS.reduce((n, id) => n + (has(id) ? 1 : 0), 0);
export const FISH_REWARD = { xp: 60, coins: 20 };
export const FISH_MILESTONES = {
  3: { cosmetic: 'scarf_skyglass', xp: 100, why: 'Three glass fish! Skyglass Scarf' },
  5: { cosmetic: 'trail_skyglass', xp: 160, why: 'Five glass fish! Glass Fish Trail' },
  8: { cosmetic: 'hat_fishbowl', xp: 350, why: 'The whole shoal! Fishbowl Hat' },
};
export const SEEN = 'au_top', SUNG = 'au_chimes';              // (kept with your other finds: been up to Skyglass; played the falls their tune)
