// The Humbugs (v0.43): the high country north of Snowcap Summit. A wide, quiet valley, a glacier with a canyon of blue
// ice in it, and Mount Humbug: striped like the sweet it's named after, and the mountain that says no.
//
// The whole mountain is part of the ground (terrain.js asks highland() for every height north of the old edge). A road
// winds up round it twice. It's kept as a list of SECTIONS by the angle they cover: a shelf you can run along, a
// `notch` (the road has fallen away) or a `wall` (nothing but cliff), and what gets you over those is in CLIMB below,
// which layout.js turns into rocks, pillars, planks and so on. Everything between two rounds of the road is cliff, much
// too steep to walk up (STEEP in physics.js).
//
// Angles are in degrees round the mountain: 0 faces the village, 90 is east. They keep counting on the second time
// round, so 400 is right above 40.
import { fbm, noise2, smoothstep, lerp, clamp } from '../math.js';

export const HILL_Z = -150;                                    // the high country starts here
export const HUMBUG = { x: 14, z: -248, top: 118, r: 7.4, floor: 38 };
const FALL = 0.36;                                             // cliffs go this far out for every metre down
const DEG = Math.PI / 180;

// how far out the road runs at an angle (it wanders a little: mountains aren't round)
export function roadR(a) {
  const r = a < 360 ? 51 - 22 * (a / 360) : Math.max(12.4, 29 - 16.5 * ((a - 360) / 330)), k = a < 360 ? 1 : 0.45;
  return r + (Math.sin(a * DEG * 3 + 1) * 1.7 + Math.sin(a * DEG * 5 + 2.2) * 0.9) * k;
}
export function onHumbug(a, dr = 0) { const r = roadR(a) + dr; return [HUMBUG.x + Math.sin(a * DEG) * r, HUMBUG.z + Math.cos(a * DEG) * r]; }

// a0, a1: from, to; y0, y1: how high (a shelf may slope); w: how wide; k: what it is; low: a notch's floor
export const SECTIONS = [
  { a0: -34, a1: -8, y0: 38.3, y1: 43.5, w: 8.5 },             // the road leaves the valley
  { a0: -8, a1: 34, y0: 43.5, y1: 44.6, w: 7.5 },
  { a0: 34, a1: 70, y0: 48.4, y1: 48.8, w: 7.5 },
  { a0: 70, a1: 90, y0: 49, y1: 50.5, k: 'notch', low: 39.5 }, // the Gap Teeth
  { a0: 90, a1: 126, y0: 50.6, y1: 51, w: 9 },                 // Camp One
  { a0: 126, a1: 161, y0: 51, y1: 57.5, k: 'wall' },           // Gerald's Planks
  { a0: 161, a1: 198, y0: 57.5, y1: 57.7, w: 8 },              // the Blowhole
  { a0: 198, a1: 246, y0: 67.2, y1: 67.6, w: 10 },             // Camp Two, and the back door of the caverns
  { a0: 246, a1: 282, y0: 67.6, y1: 72, k: 'wall' },           // the Crumbles
  { a0: 282, a1: 315, y0: 72, y1: 72.3, w: 7.5 },
  { a0: 315, a1: 400, y0: 78.4, y1: 79, w: 7.5 },              // the Balcony, looking down on the village
  { a0: 400, a1: 436, y0: 79, y1: 88, k: 'notch', low: 66 },   // the Breathing Stones
  { a0: 436, a1: 500, y0: 88.2, y1: 89, w: 8 },                // Camp Three
  { a0: 500, a1: 531, y0: 89, y1: 98, k: 'wall' },             // the Organ Pipes
  { a0: 531, a1: 590, y0: 98.2, y1: 99, w: 6.5 },
  { a0: 590, a1: 622, y0: 99, y1: 106, k: 'wall' },            // more of Gerald's Planks
  { a0: 622, a1: 690, y0: 106.2, y1: 107, w: 6.2 },            // under the top
];
const A0 = SECTIONS[0].a0, A1 = SECTIONS[SECTIONS.length - 1].a1;
export function sectionAt(a) { return SECTIONS.find((s) => a >= s.a0 && a < s.a1) || null; }
export function roadY(a) { const s = sectionAt(a); return s ? lerp(s.y0, s.y1, (a - s.a0) / (s.a1 - s.a0)) : HUMBUG.floor; }

// the two corners of the road at an angle: [how far out, how high] of its outer edge, and of its inner one
function corners(s, a, o) {
  const R = roadR(a), y = lerp(s.y0, s.y1, clamp((a - s.a0) / (s.a1 - s.a0), 0, 1));
  if (!s.k) { o[0] = R + s.w / 2; o[1] = y; o[2] = R - s.w / 2; o[3] = y + 0.25; }
  else if (s.k === 'notch') { o[0] = R + 5; o[1] = s.low; o[2] = R - 3.6; o[3] = s.low + 1; }
  else { o[0] = R + 2.8; o[1] = y - 13; o[2] = R - 2.1; o[3] = y - 1; }
  return o;
}
const c1 = [0, 0, 0, 0], c2 = [0, 0, 0, 0];
function shelf(a, o) { // (false: no road at this angle, on this round)
  const i = SECTIONS.findIndex((s) => a >= s.a0 && a < s.a1), b = 1.5 / (roadR(a) * DEG); // (sections run into each other over three metres)
  if (i < 0) { return false; }
  const s = SECTIONS[i]; corners(s, a, o); let n = null, t = 0;
  if (a - s.a0 < b && i > 0) { n = SECTIONS[i - 1]; t = 0.5 - (a - s.a0) / b / 2; } else if (s.a1 - a < b && i < SECTIONS.length - 1) { n = SECTIONS[i + 1]; t = 0.5 - (s.a1 - a) / b / 2; }
  if (n) { corners(n, a, c2); t = smoothstep(0, 1, t); for (let k = 0; k < 4; k++) o[k] = lerp(o[k], c2[k], t); }
  return true;
}
const P = new Float64Array(20);
// how high the mountain is at (x, z): -Infinity well away from it
export function humbugY(x, z) {
  const dx = x - HUMBUG.x, dz = z - HUMBUG.z, r = Math.hypot(dx, dz); if (r > 76) return -Infinity;
  let th = Math.atan2(dx, dz) / DEG; if (th < 0) th += 360;
  // the corners of its outline from the outside in
  let n = 0;
  for (let k = -1; k < 2; k++) { const a = th + k * 360; if (a < A0 || a >= A1 || !shelf(a, c1)) continue; P[n++] = c1[0]; P[n++] = c1[1]; P[n++] = c1[2]; P[n++] = c1[3]; }
  P[n++] = HUMBUG.r; P[n++] = HUMBUG.top; P[n++] = 0; P[n++] = HUMBUG.top + 0.3;
  let h, cliff = 1;
  if (r >= P[0]) { h = P[1] - (r - P[0]) / FALL; cliff = smoothstep(0, 3, r - P[0]); }
  else {
    let i = 0; while (i + 2 < n && r < P[i + 2]) i += 2;
    const ra = P[i], ya = P[i + 1], rb = P[i + 2], yb = P[i + 3], t = (ra - r) / Math.max(0.01, ra - rb); h = lerp(ya, yb, t);
    cliff = Math.abs(yb - ya) < 1.5 ? 0 : 4 * t * (1 - t) * smoothstep(3, 9, ra - rb);
  }
  // crags: the cliffs lean in and out, the road stays level
  return h + cliff * (noise2(x * 0.16, z * 0.16, 221) * 3.4 + noise2(x * 0.4, z * 0.4, 222) * 1.0);
}

// ---------- the glacier west of it, and the canyon up into it ----------
export const CANYON = [[-52, -176], [-57, -192], [-70, -208], [-64, -226], [-68, -240]];
export const SLOT = { z: -266, x0: -101, x1: -58, y: 41 };     // a great crack right across: it opens on the west side
function lineDist(x, z, pts) { let d = 1e9; for (let i = 0; i < pts.length - 1; i++) { const [ax, az] = pts[i], [bx, bz] = pts[i + 1], ux = bx - ax, uz = bz - az, t = clamp(((x - ax) * ux + (z - az) * uz) / (ux * ux + uz * uz), 0, 1); d = Math.min(d, Math.hypot(x - ax - ux * t, z - az - uz * t)); } return d; }
export function glacierK(x, z) { // how much of the ground here is glacier
  const cx = -70 + 6 * Math.sin((z + 190) * 0.03), hw = 25 + noise2(z * 0.07, 1.5, 231) * 3;
  return (1 - smoothstep(hw - 5, hw, Math.abs(x - cx))) * smoothstep(-184, -196, z) * (1 - smoothstep(-296, -308, z));
}
export function glacierTop(x, z) { return 44 + Math.max(0, -196 - z) * 0.15 + noise2(x * 0.09, z * 0.09, 232) * 1.1; }
export const canyonDist = (x, z) => lineDist(x, z, CANYON);

// the height of the ground north of the old edge; h0: what it would be if the old hills just went on
export function highland(x, z, h0) {
  const k = smoothstep(HILL_Z, -172, z); if (k <= 0) return h0;
  let h = HUMBUG.floor + fbm(x * 0.02, z * 0.02, 3, 211) * 3.2 + noise2(x * 0.08, z * 0.08, 212) * 0.4;
  // crags all round, much too steep to climb
  const e = Math.max(smoothstep(105, 131, Math.abs(x) + noise2(x * 0.045, z * 0.045, 213) * 8), smoothstep(-311, -327, z + noise2(x * 0.06, z * 0.06, 214) * 5));
  h += e * ((1 - 0.5 * smoothstep(110, 40, Math.abs(x - HUMBUG.x))) * 46 + 16 * noise2(x * 0.03, z * 0.03, 215) + 9 * Math.abs(noise2(x * 0.11, z * 0.11, 216)));
  const g = glacierK(x, z); if (g > 0) h = lerp(h, Math.max(h, glacierTop(x, z)), g);
  const cd = canyonDist(x, z); if (cd < 7) h = lerp(h, HUMBUG.floor - 0.4, 1 - smoothstep(3.3, 6.4, cd));
  if (Math.abs(z - SLOT.z) < 5 && x > SLOT.x0 - 6 && x < SLOT.x1 + 4) { const d = Math.max(Math.abs(z - SLOT.z - Math.sin(x * 0.17) * 1.6), SLOT.x0 - x, x - SLOT.x1); h = Math.min(h, lerp(SLOT.y, h, smoothstep(1.7, 4.4, d))); }
  h = Math.max(h, humbugY(x, z));
  return lerp(h0, h, k);
}
export const highIce = (x, z) => z < -188 && glacierK(x, z) > 0.75 && canyonDist(x, z) > 5.5 && noise2(x * 0.06, z * 0.06, 233) > -0.12;

// ---------- the climb ----------
// Base Camp, then three camps on the mountain. Get to one and it's yours: fall off after that, and there's a rope up.
export const CAMPS = [
  { id: 'base', name: 'Base Camp', x: -14, z: -178, say: 'EXPEDITION, DAY 1: Going very well. Lots of sandwiches.' },
  { id: 'c1', name: 'Camp One', a: 109, say: 'DAY 4: Gerald has dropped the sandwiches.' },
  { id: 'c2', name: 'Camp Two', a: 224, say: 'DAY 9: Found a cave. Found a nicer cave. Lost Gerald.' },
  { id: 'c3', name: 'Camp Three', a: 468, say: 'DAY 13: Found Gerald. He says the view is "fine".' },
];
for (const c of CAMPS) if (c.a !== undefined) { const [x, z] = onHumbug(c.a, 1.4); c.x = x; c.z = z; }
export const SUMMIT = { x: HUMBUG.x, z: HUMBUG.z, bell: [HUMBUG.x - 1.6, HUMBUG.z - 2.2] };

// what gets you over the places where there's no road. a: where round the mountain, dr: how far out from the road's
// middle, y: its top. bob: [how far up and down, seconds, when]: a slab riding on steam. crumb: a shelf of blown snow
// that holds you for a moment, then drops
const pil = (a, y, r, dr = 0) => ({ t: 'pillar', a, y, r, dr }), plank = (a, y, dr = -0.6) => ({ t: 'plank', a, y, dr, w: 2.7, d: 2.6 }), rock = (a, y, r, dr = 0) => ({ t: 'rock', a, y, r, dr });
const crumb = (a, y) => ({ t: 'crumb', a, y, dr: -0.5, w: 2.8, d: 2.8 }), slab = (a, y, amp, ph) => ({ t: 'slab', a, y, r: 1.4, dr: 0.6, bob: [amp, 5.2, ph] });
export const CLIMB = [
  rock(29.5, 46.5, 1.9, -0.6),
  pil(74.6, 49.1, 1.45), pil(80, 49.8, 1.35, 0.8), pil(85.4, 50.4, 1.45, -0.3),
  plank(129.4, 52), plank(135, 53.1), plank(140.6, 54.2), plank(148.4, 55.1), plank(153.8, 56.2), plank(158.8, 57.1),
  crumb(250.6, 68.4), crumb(257.2, 69.2), crumb(263.8, 70), crumb(270.4, 70.8), crumb(277, 71.6),
  rock(306, 74.2, 1.7, -0.8), rock(311.6, 76.3, 1.5, -0.6),
  slab(405.5, 79.6, 1.2, 0), slab(413, 81.6, 1.7, 0.3), slab(420.8, 84.2, 1.7, 0.6), slab(428.8, 86.6, 1.5, 0.9),
  pil(505, 90.9, 1.25), pil(512, 92.9, 1.15, 0.2), pil(519, 94.9, 1.15, -0.1), pil(526, 96.8, 1.2),
  plank(595.6, 100.8), plank(605.2, 102.7), plank(614.8, 104.6),
  // the last bit: round the top itself, one ledge at a time
  { t: 'ledge', a: 684, y: 109.0 }, { t: 'ledge', a: 708, y: 111.0 }, { t: 'ledge', a: 733, y: 113.0 }, { t: 'ledge', a: 759, y: 115.0 }, { t: 'ledge', a: 786, y: 116.9 },
];
// where the last ledges go: out from the middle, in the cliff under the top
const ledgeR = (y) => HUMBUG.r + (HUMBUG.top - y) * 0.42 + 0.75;
export function climbSpot(c) { if (c.t !== 'ledge') return onHumbug(c.a, c.dr || 0); const r = ledgeR(c.y); return [HUMBUG.x + Math.sin(c.a * DEG) * r, HUMBUG.z + Math.cos(c.a * DEG) * r]; }
// the Blowhole: a geyser that throws you up to the next shelf
export const BLOW = { a: 190, to: 206, y: 57.7, ty: 67.3, t: 1.62, cyc: [4.4, 1.5, 0] };
export const slabY = (c, t) => c.y + Math.sin(((t / c.bob[1]) + c.bob[2]) * Math.PI * 2) * c.bob[0];

// the Candlesticks: tall stacks of the same striped rock on the east side of the valley, to hop up one after another
export const CANDLES = [[62, -205, 2.0, 1.9], [66.5, -209.5, 4.1, 1.7], [72, -211, 6.2, 1.6], [77.5, -208.5, 8.2, 1.5], [82, -212.5, 10.2, 1.6], [81, -218.6, 12.2, 1.5], [86.5, -222, 14.2, 1.5], [84, -228, 16.2, 1.45], [78, -231, 18.2, 2.4]]
  .map(([x, z, h, r]) => ({ x, z, h, r }));

// the giant humbugs (the sweets: striped, wrapped, as big as your head) hidden about the place: twelve of them. `cave`:
// down in the Blue Halls (caverns.js has those)
export const SWEETS = [
  { id: 'hb1', x: -64, z: -205, over: 1.0, at: 'in the ice canyon' },
  { id: 'hb2', x: -72, z: -256, over: 1.0, at: 'up on top of the glacier' },
  { id: 'hb3', x: 84, z: -228, dy: 16.2, at: 'near the top of the Candlesticks' },
  { id: 'hb4', a: 80, dr: 0.8, y: 49.8, at: 'over the Gap Teeth' },
  { id: 'hb5', a: 176, dr: -2, at: 'behind Mount Humbug' },
  { id: 'hb6', a: 263.8, dr: 0.2, y: 70, at: 'on the Crumbles' },
  { id: 'hb7', a: 372, dr: 2.2, at: 'out on the Balcony' },
  { id: 'hb8', a: 560, dr: 1.4, at: 'above Camp Three' },
];
export const SWEET_IDS = [...SWEETS.map((s) => s.id), 'hb9', 'hb10', 'hb11', 'hb12'];
export const sweetCount = (has) => SWEET_IDS.reduce((n, id) => n + (has(id) ? 1 : 0), 0);
export const SWEET_REWARD = { xp: 60, coins: 20 };
export const SWEET_MILESTONES = {
  4: { cosmetic: 'scarf_humbug', xp: 100, why: 'Four giant humbugs! Humbug Scarf' },
  8: { cosmetic: 'trail_humbug', xp: 160, why: 'Eight giant humbugs! Peppermint Trail' },
  12: { cosmetic: 'hat_climber', xp: 350, why: 'All twelve giant humbugs! Climber\'s Helmet' },
};
// what a camp and the top are worth, the first time
export const PEAK_REWARD = { base: { xp: 40, coins: 10 }, c1: { xp: 120, coins: 25 }, c2: { xp: 160, coins: 35 }, c3: { xp: 200, coins: 45 }, top: { xp: 500, coins: 150, cosmetic: 'title_top' } };
export const PEAK_IDS = ['base', 'c1', 'c2', 'c3', 'top'];
export const GLIDER = 'glider'; // (kept with your other finds: the wing you get at the top)
