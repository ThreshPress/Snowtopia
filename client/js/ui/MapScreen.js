// The overhead map: a painted, shaded relief of the world with drawn trees, buildings and landmarks,
// live markers (you, friends, quest targets, battle objectives) and touch/mouse pan & zoom.
// North (up) is -z, matching the minimap. Everything is drawn procedurally; nothing is downloaded.
import { BARN } from '../../../shared/world/herd.js';
import { FEAST } from '../../../shared/world/palace.js';
import { BOWL } from '../../../shared/world/roll.js';
import { getTerrain, ZONES, PATHS, SLED_RUN, RINKS, LAKE, RIVER, ISLAND, shorePt } from '../../../shared/world/terrain.js';
import { RINK, TARN, OUTLET, FALLS, cliffLine, tarnDist } from '../../../shared/world/aurora.js';
import { getLayout } from '../../../shared/world/layout.js';
import { CASTLE_SPOT } from '../../../shared/world/castle.js';
import { SLOPES, SLOPE_IDS, getSlope, LIFT, SKI_PATH } from '../../../shared/world/slopes.js';
import { TEAMS, NORTH } from '../../../shared/constants.js';
import { stripe } from '../assets/procedural/humbug.js';
import { CAMPS, HUMBUG } from '../../../shared/world/humbug.js';
import { MOUTHS } from '../../../shared/world/caverns.js';
import { QUESTS } from '../../../shared/content/quests.js';
import { POWERS } from '../../../shared/sim/rules.js';
import { timeLabel } from '../world/Sky.js';
import { questGoals } from '../game/goals.js';

// (300 m across; 480 north to south since the high country opened, so its middle is up towards the mountains)
const HALF = 150, SPAN = 300, TALL = HALF - NORTH, MIDZ = (HALF + NORTH) / 2;
const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const hex = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };

// ---------------------------------------------------------------- relief (baked once)
let reliefCache = null;
// Shaded relief of the terrain: hillshade lit from the north-west, elevation tint, rock on steep slopes,
// contour lines and a faint grain. Water is painted on top as smooth shapes (see paintStatic).
export function bakeRelief(N = 512) {
  if (reliefCache && reliefCache.width >= N) return reliefCache;
  const T = getTerrain(), cell = SPAN / N, M = Math.round(TALL / cell);
  const H = new Float32Array(N * M);
  for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) H[j * N + i] = T.bareAt(-HALF + (i + 0.5) * cell, NORTH + (j + 0.5) * cell);
  const cv = document.createElement('canvas'); cv.width = N; cv.height = M;
  const ctx = cv.getContext('2d'), img = ctx.createImageData(N, M), d = img.data;
  const L = [-0.55, 0.72, -0.42], Ll = Math.hypot(...L); L[0] /= Ll; L[1] /= Ll; L[2] /= Ll;
  const flatDiff = L[1];
  const lo = hex('#f6f9fe'), hi = hex('#dde6f4'), rock = hex('#aeb8cb');
  const hAt = (i, j) => H[clamp(j, 0, M - 1) * N + clamp(i, 0, N - 1)];
  const grain = (i, j) => { const q = Math.sin(i * 12.9898 + j * 78.233) * 43758.5453; return q - Math.floor(q); };
  for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) {
    const k = j * N + i, h = H[k], wz = NORTH + (j + 0.5) * cell;
    const gx = (hAt(i + 1, j) - hAt(i - 1, j)) / (2 * cell), gz = (hAt(i, j + 1) - hAt(i, j - 1)) / (2 * cell);
    const ex = 1.7; let nx = -gx * ex, ny = 1, nz = -gz * ex; const nl = Math.hypot(nx, ny, nz); nx /= nl; ny /= nl; nz /= nl;
    const diff = Math.max(0, nx * L[0] + ny * L[1] + nz * L[2]);
    const e = clamp((h - 1.5) / 34, 0, 1) ** 0.8;
    let c = [lerp(lo[0], hi[0], e), lerp(lo[1], hi[1], e), lerp(lo[2], hi[2], e)];
    const steep = clamp((0.8 - ny) / 0.22, 0, 1);
    if (steep > 0) { const q0 = wz < -160 ? stripe(-HALF + (i + 0.5) * cell, h, wz).map((v) => 70 + v * 190) : rock; c = c.map((v, q) => lerp(v, q0[q], steep * 0.7)); } // (Mount Humbug's stripes)
    // hillshade: light side a touch brighter, shade side bluer and darker
    const sh = Math.min(1.15, diff / flatDiff), kk = 0.74 + 0.28 * sh;
    c = [c[0] * kk * lerp(0.86, 1, Math.min(1, sh)), c[1] * kk * lerp(0.92, 1, Math.min(1, sh)), c[2] * kk];
    // contour lines every 4 m, stronger every 20 m
    const b = Math.floor(h / 4), br = Math.floor(hAt(i + 1, j) / 4), bd = Math.floor(hAt(i, j + 1) / 4);
    if (h > 0.9 && (b !== br || b !== bd)) {
      const major = Math.floor(h / 20) !== Math.floor(hAt(i + 1, j) / 20) || Math.floor(h / 20) !== Math.floor(hAt(i, j + 1) / 20);
      const a = major ? 0.3 : 0.14;
      c = [lerp(c[0], 96, a), lerp(c[1], 124, a), lerp(c[2], 170, a)];
    }
    const gn = (grain(i, j) - 0.5) * 6;
    d[k * 4] = clamp(c[0] + gn, 0, 255); d[k * 4 + 1] = clamp(c[1] + gn, 0, 255); d[k * 4 + 2] = clamp(c[2] + gn, 0, 255); d[k * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  reliefCache = cv;
  return cv;
}

// ---------------------------------------------------------------- vector painting
// A view maps world (x, z) to canvas pixels: X = ox + x * s, Y = oy + z * s
function painter(ctx, v) {
  const X = (x) => v.ox + x * v.s, Y = (z) => v.oy + z * v.s;
  return { X, Y, s: v.s };
}
function rotRect(ctx, x, y, w, h, rot) { ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.beginPath(); ctx.rect(-w / 2, -h / 2, w, h); ctx.restore(); }

function pine(ctx, x, y, r, simple) {
  if (!simple) { ctx.fillStyle = 'rgba(48,70,120,.2)'; ctx.beginPath(); ctx.ellipse(x + r * 0.45, y + r * 0.55, r * 0.95, r * 0.6, 0.5, 0, TAU); ctx.fill(); }
  ctx.fillStyle = '#2a6f5e';
  ctx.beginPath(); ctx.moveTo(x, y - r * 1.25); ctx.lineTo(x + r, y + r * 0.6); ctx.lineTo(x - r, y + r * 0.6); ctx.closePath(); ctx.fill();
  if (simple) return;
  ctx.fillStyle = '#3c9078'; // lit left half
  ctx.beginPath(); ctx.moveTo(x, y - r * 1.25); ctx.lineTo(x, y + r * 0.6); ctx.lineTo(x - r, y + r * 0.6); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.moveTo(x, y - r * 1.25); ctx.lineTo(x + r * 0.42, y - r * 0.5); ctx.lineTo(x - r * 0.42, y - r * 0.5); ctx.closePath(); ctx.fill();
}
function house(ctx, x, y, w, d, rot, wallCol, roofCol) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
  ctx.fillStyle = 'rgba(40,60,110,.25)'; ctx.fillRect(-w / 2 + d * 0.18, -d / 2 + d * 0.22, w, d);
  ctx.fillStyle = wallCol; ctx.fillRect(-w / 2, -d / 2, w, d);
  // roof in the house colour, snow piled on both slopes (the south one a little shaded), coloured eaves showing
  const e = Math.max(1, Math.min(w, d) * 0.16);
  ctx.fillStyle = '#ffffff'; ctx.fillRect(-w / 2 + e, -d / 2 + e, w - 2 * e, d / 2 - e);
  ctx.fillStyle = '#d6e1f2'; ctx.fillRect(-w / 2 + e, 0, w - 2 * e, d / 2 - e);
  ctx.strokeStyle = roofCol; ctx.lineWidth = Math.max(1, d * 0.07); ctx.strokeRect(-w / 2, -d / 2, w, d);
  ctx.beginPath(); ctx.moveTo(-w / 2, 0); ctx.lineTo(w / 2, 0); ctx.stroke();
  if (Math.min(w, d) > 9) { ctx.fillStyle = '#ffd34d'; ctx.fillRect(w * 0.18, -d / 2 + e * 1.4, e * 0.9, e * 0.9); } // a glowing chimney/skylight
  ctx.restore();
}
function badge(ctx, x, y, r, fill, draw) {
  ctx.fillStyle = 'rgba(20,32,74,.28)'; ctx.beginPath(); ctx.arc(x + 1, y + 2, r, 0, TAU); ctx.fill();
  ctx.fillStyle = fill; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  ctx.lineWidth = Math.max(1.5, r * 0.16); ctx.strokeStyle = '#fff'; ctx.stroke();
  ctx.save(); ctx.translate(x, y); ctx.scale(r / 10, r / 10); ctx.fillStyle = '#fff'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; draw(ctx); ctx.restore();
}
// tiny vector icons, drawn in a 20x20 box centred on 0,0
const ICON = {
  gift: (c) => { c.fillRect(-5.5, -2, 11, 7.5); c.fillRect(-6.5, -4.5, 13, 3); c.clearRect(-0.9, -4.5, 1.8, 10); c.beginPath(); c.moveTo(0, -4.5); c.quadraticCurveTo(-5, -9, -2.5, -4.5); c.moveTo(0, -4.5); c.quadraticCurveTo(5, -9, 2.5, -4.5); c.stroke(); },
  mug: (c) => { c.fillRect(-5, -4, 8, 9); c.beginPath(); c.arc(4.2, 0.5, 2.6, -1.2, 1.2); c.stroke(); c.beginPath(); c.moveTo(-3, -6.5); c.quadraticCurveTo(-1.5, -8.5, -3, -10); c.moveTo(1, -6.5); c.quadraticCurveTo(2.5, -8.5, 1, -10); c.stroke(); },
  fire: (c) => { c.beginPath(); c.moveTo(0, -8); c.quadraticCurveTo(7, -1, 4, 4); c.quadraticCurveTo(0, 8, -4, 4); c.quadraticCurveTo(-7, -1, 0, -8); c.fill(); },
  skate: (c) => { c.beginPath(); c.moveTo(-5, -7); c.lineTo(-5, 1); c.lineTo(5, 1); c.lineTo(5, -2); c.lineTo(0, -3); c.lineTo(0, -7); c.closePath(); c.fill(); c.beginPath(); c.moveTo(-6.5, 5); c.lineTo(6.5, 5); c.stroke(); },
  lift: (c) => { c.beginPath(); c.moveTo(-8, -6); c.lineTo(8, -2); c.stroke(); c.fillRect(-4, -1, 8, 7); c.beginPath(); c.moveTo(0, -4); c.lineTo(0, -1); c.stroke(); },
  scope: (c) => { c.save(); c.rotate(-0.5); c.fillRect(-7, -2.5, 12, 5); c.restore(); c.beginPath(); c.moveTo(-1, 2); c.lineTo(-4, 8); c.moveTo(-1, 2); c.lineTo(2, 8); c.stroke(); },
  cave: (c) => { c.beginPath(); c.moveTo(-8, 6); c.quadraticCurveTo(-8, -7, 0, -7); c.quadraticCurveTo(8, -7, 8, 6); c.closePath(); c.fill(); c.fillStyle = '#5a6db0'; c.beginPath(); c.moveTo(-4, 6); c.quadraticCurveTo(-4, -2, 0, -2); c.quadraticCurveTo(4, -2, 4, 6); c.fill(); },
  scroll: (c) => { c.fillRect(-5, -6, 10, 12); c.fillStyle = '#5a6db0'; c.fillRect(-3, -3, 6, 1.4); c.fillRect(-3, 0, 6, 1.4); c.fillRect(-3, 3, 4, 1.4); },
  star: (c) => { c.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 3.6 : 8, a = -Math.PI / 2 + i * Math.PI / 5; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); } c.closePath(); c.fill(); },
  tree: (c) => { c.beginPath(); c.moveTo(0, -8); c.lineTo(6, 4); c.lineTo(-6, 4); c.closePath(); c.fill(); c.fillRect(-1.2, 4, 2.4, 3); },
  sled: (c) => { c.beginPath(); c.moveTo(-7, 2); c.lineTo(5, 2); c.quadraticCurveTo(9, 2, 8, -3); c.stroke(); c.fillRect(-6, -3, 10, 3); },
  castle: (c) => { c.fillRect(-7, -2, 14, 8); for (const x of [-7, -2.5, 2]) c.fillRect(x, -6, 3, 4); },
  house: (c) => { c.beginPath(); c.moveTo(-7, -1); c.lineTo(0, -7.5); c.lineTo(7, -1); c.closePath(); c.fill(); c.fillRect(-5, -1, 10, 7); },
  flag: (c) => { c.beginPath(); c.moveTo(-4, 8); c.lineTo(-4, -8); c.stroke(); c.beginPath(); c.moveTo(-4, -8); c.lineTo(6, -4.5); c.lineTo(-4, -1); c.closePath(); c.fill(); },
  calf: (c) => { c.beginPath(); c.ellipse(0, 1, 6, 4, 0, 0, TAU); c.fill(); c.beginPath(); c.arc(5.5, -3.5, 3, 0, TAU); c.fill(); c.beginPath(); c.moveTo(5, -6); c.lineTo(3.5, -9); c.moveTo(7, -6); c.lineTo(8.5, -9); c.stroke(); },
  flake: (c) => { for (let i = 0; i < 3; i++) { c.save(); c.rotate(i * Math.PI / 3); c.beginPath(); c.moveTo(0, -8); c.lineTo(0, 8); c.stroke(); c.restore(); } },
  gem: (c) => { c.beginPath(); c.moveTo(0, -8); c.lineTo(6, -1); c.lineTo(0, 8); c.lineTo(-6, -1); c.closePath(); c.fill(); },
  whoosh: (c) => { c.lineWidth = 2.4; c.lineCap = 'round'; c.beginPath(); for (let i = 0; i <= 40; i++) { const a = i / 40 * Math.PI * 4.4, r = 8.2 * (1 - i / 44); c[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } c.strokeStyle = c.fillStyle; c.stroke(); },
  bolt: (c) => { c.beginPath(); c.moveTo(2, -9); c.lineTo(-5, 1); c.lineTo(0, 1); c.lineTo(-2, 9); c.lineTo(5, -1); c.lineTo(0, -1); c.closePath(); c.fill(); },
};

// The landmarks shown with a badge (and listed in the key)
function landmarks(L) {
  const out = [];
  const byType = (t) => L.props.filter((p) => p.type === t);
  for (const p of byType('workshop')) out.push({ x: p.x, z: p.z, icon: 'gift', fill: '#d64545', name: "Santa's Toy Works" });
  for (const p of byType('stand')) out.push({ x: p.x, z: p.z, icon: 'mug', fill: '#9a5a2f', name: 'Cocoa stand (shop)' });
  for (const p of byType('board')) out.push({ x: p.x, z: p.z, icon: 'scroll', fill: '#6a5acd', name: 'Quest board' });
  const CAVES = { grotto: 'Whisperfall Grotto', glimmer: 'Glimmer Cave', hollow: 'Crystal Hollow' };
  for (const p of byType('cave')) out.push({ x: p.x, z: p.z, icon: 'cave', fill: '#41507f', name: CAVES[p.id] || 'Cave', small: !!p.small });
  out.push({ x: BOWL.x, z: BOWL.z, icon: 'skate', fill: '#2b3350', name: 'Penguin Bowling' });
  out.push({ x: RINK.x, z: RINK.z, icon: 'skate', fill: '#c8313f', name: 'Snow puck hockey' }); // (v0.49)
  { const c = L.props.find((p) => p.open === 'cabin'); if (c) out.push({ x: c.x, z: c.z, icon: 'house', fill: '#a5563a', name: 'The Family Cabin' }); }
  out.push({ x: BARN.x, z: BARN.z, icon: 'calf', fill: '#b8323c', name: 'The Stables' });
  if (L.camp) out.push({ x: L.camp.x, z: L.camp.z, icon: 'house', fill: '#8a4b2a', name: 'Bramblebeard Lumber Camp' });
  if (L.delves && L.delves.palace) { const d = L.delves.palace.door; out.push({ x: d.x, z: d.z, icon: 'sled', fill: '#b8323c', name: "Santa's sleigh" }); }
  out.push({ x: FEAST.x, z: FEAST.z, icon: 'gift', fill: '#d9902f', name: 'The festival table' });
  if (L.delves && L.delves.hollow) { const d = L.delves.hollow.door; out.push({ x: d.x, z: d.z, icon: 'cave', fill: '#5d6f96', name: "Thunderpaw's Hollow" }); }
  for (const p of byType('whooshHole')) out.push({ x: p.x, z: p.z, icon: 'whoosh', fill: '#2b8fd6', name: 'The Whoosh (six holes)' });
  { const p = L.props.find((q) => q.type === 'skiLodge'); if (p) out.push({ x: p.x, z: p.z, icon: 'house', fill: '#d2578c', name: 'The Snowed Inn' }); }
  out.push({ x: LIFT.a[0], z: LIFT.a[1], icon: 'lift', fill: '#ff5fa6', name: 'Gumdrop Express to Mount Marzipan' }); // (v0.44)
  for (const p of byType('liftStation')) out.push({ x: p.x, z: p.z, icon: 'lift', fill: '#2f6fd1', name: 'Chairlift' });
  for (const p of byType('telescope')) out.push({ x: p.x, z: p.z, icon: 'scope', fill: '#3f4a6e', name: p.name || (p.z < -150 ? 'Humbug telescope' : 'Summit telescope') });
  // the high country (v0.43)
  for (const c of CAMPS) out.push({ x: c.x, z: c.z, icon: 'fire', fill: '#e07a2f', name: c.name, small: c.id !== 'base' });
  out.push({ x: HUMBUG.x, z: HUMBUG.z, icon: 'flag', fill: '#5b3f73', name: 'The top of Mount Humbug' });
  for (const k in MOUTHS) out.push({ x: MOUTHS[k].at[0], z: MOUTHS[k].at[1], icon: 'cave', fill: '#2b86c4', name: MOUTHS[k].name, small: k === 'high' });
  if (L.zip) out.push({ x: L.zip.board[0], z: L.zip.board[2], icon: 'lift', fill: '#c0392b', name: 'Frostwatch Zipline' });
  for (const p of byType('treehouse')) out.push({ x: p.x, z: p.z, icon: 'house', fill: '#7a5230', name: 'Treehouse' });
  for (const r of RINKS) if (r.badge !== false) out.push({ x: r.x, z: r.z, icon: 'skate', fill: '#2a9fd6', name: r.name || 'Skating rink' });
  if (SLED_RUN && SLED_RUN.length) out.push({ x: SLED_RUN[0][0], z: SLED_RUN[0][1], icon: 'sled', fill: '#e8364f', name: 'Sled run (top)' });
  out.push({ x: L.arena.x, z: L.arena.z + 3, icon: 'castle', fill: '#3a7bd5', name: 'Glacier Keep' });
  out.push({ x: CASTLE_SPOT.x, z: CASTLE_SPOT.z + 3, icon: 'flag', fill: '#e8364f', name: 'Battle circles' });
  for (const s of L.stations) out.push({ x: s.x, z: s.z, icon: 'fire', fill: '#f08a24', name: 'Campfire (warm up)', small: true });
  return out;
}

// Static layer: relief + paths + props + labels, for a given view
export function paintStatic(ctx, v, opts = {}) {
  const T = getTerrain(), L = getLayout(), P = painter(ctx, v), { X, Y, s } = P;
  const relief = bakeRelief();
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = '#16244f'; ctx.fillRect(0, 0, v.w, v.h);
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 24; ctx.fillStyle = '#eef3fb'; ctx.fillRect(X(-HALF), Y(NORTH), SPAN * s, TALL * s); ctx.restore();
  ctx.drawImage(relief, X(-HALF), Y(NORTH), SPAN * s, TALL * s);
  const vis = (x, z, m = 6) => X(x) > -m * s - 20 && X(x) < v.w + m * s + 20 && Y(z) > -m * s - 20 && Y(z) < v.h + m * s + 20;

  // frozen water: lake (with its island), river and rinks, drawn as smooth shapes
  const waterShape = () => {
    ctx.beginPath();
    for (let k = 0; k < 90; k++) { const [a, b] = shorePt(k / 90 * TAU, 0.97); if (k) ctx.lineTo(X(a), Y(b)); else ctx.moveTo(X(a), Y(b)); } ctx.closePath();
    ctx.moveTo(X(ISLAND.x) + ISLAND.r * 0.8 * s, Y(ISLAND.z)); ctx.arc(X(ISLAND.x), Y(ISLAND.z), ISLAND.r * 0.8 * s, 0, TAU, true);
    for (const r of RINKS) { ctx.moveTo(X(r.x) + (r.r - 0.4) * s, Y(r.z)); ctx.arc(X(r.x), Y(r.z), (r.r - 0.4) * s, 0, TAU); }
  };
  const river = () => { ctx.beginPath(); RIVER.forEach(([a, b], k) => (k ? ctx.lineTo(X(a), Y(b)) : ctx.moveTo(X(a), Y(b)))); };
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  // snowy rim, shoreline, ice
  river(); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 5.4 * s + 5; ctx.stroke();
  waterShape(); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 5; ctx.stroke();
  river(); ctx.strokeStyle = '#4c96c4'; ctx.lineWidth = 5.4 * s + 2; ctx.stroke();
  const lg = ctx.createRadialGradient(X(LAKE.x), Y(LAKE.z), 0, X(LAKE.x), Y(LAKE.z), Math.max(LAKE.rx, LAKE.rz) * s);
  lg.addColorStop(0, '#5fb1df'); lg.addColorStop(0.65, '#8fd0ef'); lg.addColorStop(1, '#c7edfb');
  waterShape(); ctx.fillStyle = lg; ctx.fill('evenodd'); ctx.strokeStyle = '#4c96c4'; ctx.lineWidth = 1.6; ctx.stroke();
  river(); ctx.strokeStyle = '#9fd7f1'; ctx.lineWidth = 5.4 * s; ctx.stroke();
  river(); ctx.strokeStyle = 'rgba(255,255,255,.45)'; ctx.lineWidth = 1.2 * s; ctx.setLineDash([3 * s, 4 * s]); ctx.stroke(); ctx.setLineDash([]);
  // glints on the lake ice
  ctx.save(); waterShape(); ctx.clip('evenodd');
  ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = Math.max(1, 0.5 * s);
  for (let k = -12; k <= 12; k++) { const gx = X(LAKE.x + k * 6.5), gy = Y(LAKE.z); ctx.beginPath(); ctx.moveTo(gx - 9 * s, gy + 40 * s); ctx.lineTo(gx + 9 * s, gy - 40 * s); if (k % 3 === 0) ctx.stroke(); }
  ctx.restore();

  // Skyglass up on its cliff, the falls coming over the edge, and the hockey rink (v0.49)
  if (vis(TARN.x, TARN.z, 40)) {
    const edge = () => { ctx.beginPath(); cliffLine.forEach(([a, b], k) => (k ? ctx.lineTo(X(a), Y(b)) : ctx.moveTo(X(a), Y(b)))); };
    edge(); ctx.strokeStyle = 'rgba(40,60,110,.35)'; ctx.lineWidth = 3.4 * s + 2; ctx.stroke(); edge(); ctx.strokeStyle = '#7886a8'; ctx.lineWidth = 2 * s + 1; ctx.stroke(); edge(); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(1, 0.7 * s); ctx.stroke();
    ctx.beginPath(); for (let k = 0; k < 48; k++) { const t = k / 48 * TAU, c = Math.cos(t), q = Math.sin(t); let lo = 1, hi = 40; for (let i = 0; i < 14; i++) { const m = (lo + hi) / 2; if (tarnDist(TARN.x + c * m, TARN.z + q * m) < 0.97) lo = m; else hi = m; } if (k) ctx.lineTo(X(TARN.x + c * lo), Y(TARN.z + q * lo)); else ctx.moveTo(X(TARN.x + c * lo), Y(TARN.z + q * lo)); } ctx.closePath();
    ctx.fillStyle = '#7cc4ea'; ctx.fill(); ctx.strokeStyle = '#4c96c4'; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.fillStyle = '#7cc4ea'; ctx.fillRect(X(FALLS.x1), Y(OUTLET.z0), (OUTLET.x1 - FALLS.x1) * s, (OUTLET.z1 - OUTLET.z0) * s); ctx.fillStyle = '#ffffff'; ctx.fillRect(X(FALLS.x0 - 0.8), Y(FALLS.z0), 2.6 * s, (FALLS.z1 - FALLS.z0) * s); ctx.strokeStyle = '#4c96c4'; ctx.lineWidth = 1; ctx.strokeRect(X(FALLS.x0 - 0.8), Y(FALLS.z0), 2.6 * s, (FALLS.z1 - FALLS.z0) * s);
  }
  { const { x, z, hw, hd, r } = RINK, box = () => { ctx.beginPath(); ctx.moveTo(X(x - hw + r), Y(z - hd)); ctx.arcTo(X(x + hw), Y(z - hd), X(x + hw), Y(z), r * s); ctx.arcTo(X(x + hw), Y(z + hd), X(x), Y(z + hd), r * s); ctx.arcTo(X(x - hw), Y(z + hd), X(x - hw), Y(z), r * s); ctx.arcTo(X(x - hw), Y(z - hd), X(x), Y(z - hd), r * s); ctx.closePath(); };
    box(); ctx.fillStyle = 'rgba(235,248,255,.75)'; ctx.fill(); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(2, 1.1 * s); ctx.stroke();
    ctx.lineWidth = Math.max(1, 0.35 * s); ctx.strokeStyle = '#e8364f'; ctx.beginPath(); ctx.moveTo(X(x), Y(z - hd)); ctx.lineTo(X(x), Y(z + hd)); ctx.moveTo(X(x) + 3 * s, Y(z)); ctx.arc(X(x), Y(z), 3 * s, 0, TAU); ctx.stroke(); }

  // paths: warm cobbled trails with a soft edge; the village plaza ring
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const trail = (pts, w) => {
    ctx.beginPath(); pts.forEach(([a, b], k) => (k ? ctx.lineTo(X(a), Y(b)) : ctx.moveTo(X(a), Y(b))));
    ctx.strokeStyle = 'rgba(132,104,74,.45)'; ctx.lineWidth = w * s + 2.5; ctx.stroke();
    ctx.strokeStyle = '#ecdcbf'; ctx.lineWidth = w * s; ctx.stroke();
    if (s > 2.2) { ctx.setLineDash([0.6 * s, 1.6 * s]); ctx.strokeStyle = 'rgba(176,146,108,.5)'; ctx.lineWidth = Math.max(1, 0.35 * s); ctx.stroke(); ctx.setLineDash([]); }
  };
  for (const p of PATHS) trail(p, 3.4); trail(SKI_PATH, 3.0);
  { // Mount Marzipan's off the edge of the map: the ends of its four slopes, and the lift going up to it (v0.44)
    for (const id of SLOPE_IDS) { const C = getSlope(id), z = C.z[C.n - 1]; ctx.beginPath(); ctx.moveTo(X(120), Y(z)); ctx.lineTo(X(150), Y(C.z[C.n - 22])); ctx.strokeStyle = '#fff'; ctx.lineWidth = 7 * s; ctx.stroke(); ctx.strokeStyle = SLOPES[id].col; ctx.lineWidth = 3 * s; ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(X(LIFT.a[0]), Y(LIFT.a[1])); ctx.lineTo(X(150), Y(LIFT.a[1] + 1.5)); ctx.setLineDash([Math.max(3, 1.5 * s), Math.max(2, 1 * s)]); ctx.strokeStyle = '#3b4a78'; ctx.lineWidth = Math.max(1.5, 0.5 * s); ctx.stroke(); ctx.setLineDash([]); }
  ctx.beginPath(); ctx.arc(X(0), Y(0), 20 * s, 0, TAU); ctx.strokeStyle = 'rgba(132,104,74,.45)'; ctx.lineWidth = 3.4 * s + 2.5; ctx.stroke(); ctx.strokeStyle = '#ecdcbf'; ctx.lineWidth = 3.4 * s; ctx.stroke();
  // sled run: red-and-white dashes
  if (SLED_RUN) {
    ctx.beginPath(); SLED_RUN.forEach(([a, b], k) => (k ? ctx.lineTo(X(a), Y(b)) : ctx.moveTo(X(a), Y(b))));
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(3, 2.6 * s); ctx.stroke();
    ctx.setLineDash([Math.max(4, 2.5 * s), Math.max(4, 2.5 * s)]); ctx.strokeStyle = '#e8364f'; ctx.lineWidth = Math.max(2, 1.6 * s); ctx.stroke(); ctx.setLineDash([]);
  }
  // chairlift cable
  if (L.lift) {
    ctx.beginPath(); ctx.moveTo(X(L.lift.base[0]), Y(L.lift.base[1])); ctx.lineTo(X(L.lift.top[0]), Y(L.lift.top[1]));
    ctx.setLineDash([Math.max(3, 1.5 * s), Math.max(2, 1 * s)]); ctx.strokeStyle = '#3b4a78'; ctx.lineWidth = Math.max(1.5, 0.5 * s); ctx.stroke(); ctx.setLineDash([]);
    for (const t of L.lift.towers) { ctx.fillStyle = '#3b4a78'; ctx.beginPath(); ctx.arc(X(t.x), Y(t.z), Math.max(2, 0.7 * s), 0, TAU); ctx.fill(); }
  }
  // the Frostwatch Zipline, from the lookout over the curtain wall
  if (L.zip) {
    ctx.beginPath(); ctx.moveTo(X(L.zip.a[0]), Y(L.zip.a[2])); ctx.lineTo(X(L.zip.b[0]), Y(L.zip.b[2]));
    ctx.setLineDash([Math.max(3, 1.5 * s), Math.max(2, 1 * s)]); ctx.strokeStyle = '#8a2b22'; ctx.lineWidth = Math.max(1.5, 0.5 * s); ctx.stroke(); ctx.setLineDash([]);
  }
  // bridge
  for (const b of L.bridges || []) { ctx.fillStyle = '#9a6b45'; rotRect(ctx, X(b.x), Y(b.z), b.len * s, 3.2 * s, -b.rot + Math.PI / 2); ctx.fill(); ctx.strokeStyle = '#6b4a30'; ctx.lineWidth = 1; ctx.stroke(); }

  // props, north to south so shadows fall naturally
  const simple = s < 1.4;
  const props = L.props.filter((p) => vis(p.x, p.z, 12));
  props.sort((a, b) => a.z - b.z);
  for (const p of props) {
    const x = X(p.x), y = Y(p.z), sc = p.s || 1;
    switch (p.type) {
      case 'pine': pine(ctx, x, y, Math.max(2.4, 1.9 * sc * s), simple); break;
      case 'giantTree': pine(ctx, x, y, Math.max(7, 6 * s)); ctx.fillStyle = '#ffd34d'; ctx.beginPath(); ctx.arc(x, y - Math.max(7, 6 * s) * 1.25, Math.max(3, 1.1 * s), 0, TAU); ctx.fill(); break;
      case 'rock': if (s > 1) { const r = Math.max(1.5, 1.1 * sc * s); ctx.fillStyle = '#8f9ab0'; ctx.beginPath(); ctx.ellipse(x, y, r * 1.2, r, p.rot || 0, 0, TAU); ctx.fill(); ctx.fillStyle = '#b9c2d3'; ctx.beginPath(); ctx.ellipse(x - r * 0.25, y - r * 0.25, r * 0.6, r * 0.45, p.rot || 0, 0, TAU); ctx.fill(); } break;
      case 'cottage': case 'cabin': house(ctx, x, y, (p.w || 6) * s, (p.d || 5) * s, -p.rot, p.color || '#c94f4f', '#7a3434'); break;
      case 'stables': house(ctx, x, y, p.w * s, (p.d + 1) * s, -p.rot, '#a3222c', '#5e1620'); break;
      case 'gingerHouse': house(ctx, x, y, (p.w || 5) * s, (p.d || 4.4) * s, -p.rot, '#b86b35', '#7a4220'); break;
      case 'workshop': house(ctx, x, y, (p.w || 22) * s, (p.d || 8) * s, -p.rot, p.color || '#b83a3a', '#6e2222'); break;
      case 'hut': house(ctx, x, y, 4.5 * s, 3.8 * s, -p.rot, p.color || '#8a5a3c', '#5a3a26'); break;
      case 'logCabin': house(ctx, x, y, (p.w || 6.4) * s, (p.d || 5) * s, -p.rot, '#8a5a3c', '#5a3a26'); break;
      case 'logPile': case 'logSled': if (s > 1.2) { ctx.fillStyle = '#9a6a42'; rotRect(ctx, x, y, 2.6 * s, 1.2 * s, -(p.rot || 0)); ctx.fill(); } break;
      case 'caveMouth': { const r = Math.max(2.5, 2.2 * s); ctx.fillStyle = '#5d5869'; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); ctx.fillStyle = '#26233a'; ctx.beginPath(); ctx.arc(x, y + r * 0.2, r * 0.55, 0, TAU); ctx.fill(); break; }
      case 'tent': ctx.fillStyle = p.color || '#7fb8e6'; ctx.beginPath(); ctx.moveTo(x, y - 1.8 * s); ctx.lineTo(x + 1.6 * s, y + 1.3 * s); ctx.lineTo(x - 1.6 * s, y + 1.3 * s); ctx.closePath(); ctx.fill(); break;
      case 'wall': { const hedge = p.style === 'hedge'; ctx.fillStyle = hedge ? '#3c8a6e' : '#8cc8f0'; rotRect(ctx, x, y, (p.len || 4) * s, Math.max(2, (p.thick || 1.2) * s), -p.rot); ctx.fill(); ctx.strokeStyle = hedge ? '#24604b' : '#4f8fc4'; ctx.lineWidth = 1; ctx.stroke(); break; }
      case 'gate': ctx.fillStyle = '#a6d6f5'; rotRect(ctx, x, y, (p.span || 7) * s, (p.thick || 2) * s, -p.rot); ctx.fill(); ctx.strokeStyle = '#4f8fc4'; ctx.lineWidth = 1; ctx.stroke(); break;
      case 'tower': ctx.fillStyle = '#a6d6f5'; ctx.beginPath(); ctx.arc(x, y, (p.r || 3) * s, 0, TAU); ctx.fill(); ctx.strokeStyle = '#4f8fc4'; ctx.lineWidth = 1.5; ctx.stroke(); ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(x - 0.6 * s, y - 0.6 * s, (p.r || 3) * s * 0.5, 0, TAU); ctx.fill(); break;
      case 'keep': ctx.fillStyle = '#bfe3fa'; rotRect(ctx, x, y, (p.w || 12) * s, (p.w || 12) * s, -p.rot); ctx.fill(); ctx.strokeStyle = '#4f8fc4'; ctx.lineWidth = 2; ctx.stroke(); ctx.fillStyle = '#ffffff'; rotRect(ctx, x - s, y - s, (p.w || 12) * s * 0.55, (p.w || 12) * s * 0.55, -p.rot); ctx.fill(); break;
      case 'bastion': ctx.fillStyle = '#a6d6f5'; ctx.beginPath(); ctx.arc(x, y, (p.r || 4) * s, 0, TAU); ctx.fill(); ctx.strokeStyle = '#4f8fc4'; ctx.lineWidth = 1.5; ctx.stroke(); ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(x, y, Math.max(1.5, 0.75 * s), 0, TAU); ctx.fill(); break;
      case 'pillar': ctx.fillStyle = '#a6d6f5'; rotRect(ctx, x, y, (p.w || 1.8) * s, (p.w || 1.8) * s, -p.rot); ctx.fill(); ctx.strokeStyle = '#4f8fc4'; ctx.lineWidth = 1; ctx.stroke(); break;
      case 'pad': { const r = Math.max(2.5, (p.r || 0.85) * s * 1.4); ctx.fillStyle = '#7fd4ff'; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5; ctx.stroke();
        if (s > 2) { const dx = (p.tx - p.x) * s, dy = (p.tz - p.z) * s; ctx.strokeStyle = 'rgba(40,120,200,.8)'; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + dx, y + dy); ctx.stroke(); ctx.setLineDash([]); } break; }
      case 'fort': ctx.fillStyle = '#ffffff'; rotRect(ctx, x, y, (p.len || 4) * s, Math.max(2, 1.1 * s), -p.rot); ctx.fill(); ctx.strokeStyle = '#8aa6cc'; ctx.lineWidth = 1; ctx.stroke(); break;
      case 'rampP': ctx.fillStyle = p.style === 'ice' ? '#bfe8f8' : '#eef3fb'; rotRect(ctx, x, y, (p.w || 2) * s, (p.len || 8) * s, -p.rot); ctx.fill(); ctx.strokeStyle = '#7fb0d6'; ctx.lineWidth = 1; ctx.stroke(); break;
      case 'fence': if (s > 1.6) { ctx.strokeStyle = '#9a6b45'; ctx.lineWidth = Math.max(1, 0.3 * s); ctx.save(); ctx.translate(x, y); ctx.rotate(-p.rot); ctx.beginPath(); ctx.moveTo(-(p.len || 3) * s / 2, 0); ctx.lineTo((p.len || 3) * s / 2, 0); ctx.stroke(); ctx.restore(); } break;
      case 'waterfall': ctx.fillStyle = '#9fdcf6'; rotRect(ctx, x, y, (p.w || 8) * s, 2.2 * s, -p.rot); ctx.fill(); break;
      case 'crystal': if (s > 1.2) { ctx.fillStyle = '#7fe0ff'; ctx.beginPath(); ctx.moveTo(x, y - 1.6 * s); ctx.lineTo(x + 0.8 * s, y); ctx.lineTo(x, y + 1.2 * s); ctx.lineTo(x - 0.8 * s, y); ctx.closePath(); ctx.fill(); } break;
      case 'snowman': if (s > 1.8) { ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#9fb3d6'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(x, y, 0.8 * s, 0, TAU); ctx.fill(); ctx.stroke(); } break;
      case 'lollipop': case 'candyCane': if (s > 1.8) { ctx.fillStyle = p.type === 'lollipop' ? '#ff6fae' : '#e8364f'; ctx.beginPath(); ctx.arc(x, y, 0.7 * s, 0, TAU); ctx.fill(); } break;
      case 'lamp': if (s > 3) { ctx.fillStyle = '#ffd34d'; ctx.beginPath(); ctx.arc(x, y, 0.35 * s, 0, TAU); ctx.fill(); } break;
      case 'bank': case 'drift': if (s > 2.2) { ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.beginPath(); ctx.ellipse(x, y, (p.type === 'drift' ? 3 : 2) * sc * s, 0.8 * sc * s, -p.rot + Math.PI / 2, 0, TAU); ctx.fill(); } break;
      default: break;
    }
  }

  // landmark badges
  const r = clamp(5 + s * 2.2, 8, 15);
  for (const m of landmarks(L)) { if (!vis(m.x, m.z)) continue; if (m.small && s < 1.1) continue; badge(ctx, X(m.x), Y(m.z), m.small ? r * 0.72 : r, m.fill, ICON[m.icon]); }

  // zone names (only when baking a picture; the live map draws them with the markers, avoiding overlaps)
  if (opts.labels) {
    const fs = clamp(11 + s * 3, 12, 22);
    ctx.font = `700 ${fs}px Fredoka, 'Trebuchet MS', sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const zn of ZONES) if (zn.x < HALF) {
      if (!vis(zn.x, zn.z, 20)) continue;
      const lx = X(zn.x), ly = Y(zn.z) - (zn.id === 'village' ? 26 * s : 0);
      ctx.lineWidth = Math.max(3, fs * 0.28); ctx.strokeStyle = 'rgba(22,36,84,.85)'; ctx.strokeText(zn.name.toUpperCase(), lx, ly);
      ctx.fillStyle = '#ffffff'; ctx.fillText(zn.name.toUpperCase(), lx, ly);
    }
  }
  void T;
}

// ---------------------------------------------------------------- the full-screen map
export class MapScreen {
  constructor(ui, game) {
    this.ui = ui; this.game = game;
    const el = document.createElement('div');
    el.className = 'mapscreen';
    el.innerHTML = `
      <canvas></canvas>
      <div class="map-top"><div class="map-title"><b></b><span></span></div><button class="ibtn map-x" aria-label="Close map">✕</button></div>
      <div class="map-compass" aria-hidden="true"><i></i><b>N</b></div>
      <div class="map-zoom"><button class="ibtn" data-z="in" aria-label="Zoom in">+</button><button class="ibtn" data-z="out" aria-label="Zoom out">−</button><button class="ibtn" data-z="me" aria-label="Center on me">◎</button></div>
      <button class="map-keybtn" aria-label="Map key">Key</button>
      <div class="map-key hidden"></div>
      <div class="map-quests"></div>
      <div class="map-tip"></div>
      <div class="map-hint"></div>`;
    document.body.appendChild(el);
    this.el = el; this.cv = el.querySelector('canvas'); this.ctx = this.cv.getContext('2d');
    this.layer = document.createElement('canvas'); this.lctx = this.layer.getContext('2d');
    this.ptrs = new Map(); this.follow = true; this.dirty = true; this.static = null;
    el.querySelector('.map-x').onclick = () => ui.closeModal();
    el.querySelectorAll('[data-z]').forEach((b) => (b.onclick = () => {
      if (b.dataset.z === 'me') { this.follow = true; this.center(); }
      else this.zoomAt(b.dataset.z === 'in' ? 1.6 : 1 / 1.6, this.w / 2, this.h / 2);
    }));
    const keyBtn = el.querySelector('.map-keybtn'), key = el.querySelector('.map-key');
    keyBtn.onclick = () => key.classList.toggle('hidden');
    key.innerHTML = this.keyHtml();
    this.bind();
    this.resize();
    // start view: battles show the arena, Adventure shows your surroundings
    const g = game, A = g.L.arena;
    if (g.mode.teams) { this.follow = false; this.cx = A.x; this.cz = A.z; this.s = Math.min(this.w / (A.hx * 2.4), this.h / (A.hz * 2.4)); }
    else { this.s = Math.max(this.fitScale(), Math.min(this.w, this.h) / 130); this.center(); }
    this.clampView();
    this.hint();
    this.raf = requestAnimationFrame(this.loop);
    this.onKey = (e) => { if (e.code === 'Escape' || e.code === 'KeyM') { e.preventDefault(); ui.closeModal(); } };
    addEventListener('keydown', this.onKey);
    this.onResize = () => { this.resize(); this.dirty = true; };
    addEventListener('resize', this.onResize);
  }
  destroy() { cancelAnimationFrame(this.raf); removeEventListener('keydown', this.onKey); removeEventListener('resize', this.onResize); this.el.remove(); }

  keyHtml() {
    const sw = (c, inner) => `<i style="background:${c}">${inner || ''}</i>`;
    const rows = this.game.mode.teams ? [
      [sw('#ff4d6d', '▲'), 'You (and where you are looking)'],
      [sw('#3ddc84'), 'Teammates'],
      [sw('#ff4d6d'), 'Opponents close to you'],
      [sw('#7fd4ff'), 'Frozen player (square)'],
      [sw('#e8364f', '⚑'), 'Team bases'],
      [sw('#ffcc4d', '⚡'), 'Power-up drop'],
      [sw('#7fd4ff'), 'Snow geyser: jump up onto the wall'],
    ] : [
      [sw('#ff4d6d', '▲'), 'You (and where you are looking)'],
      [sw('#3ddc84'), 'Friends'],
      [sw('#ffc93c', '!'), 'Someone has a quest for you'],
      [sw('#ffc93c', '?'), 'Quest step: talk to them'],
      [sw('#f0a500', '★'), 'Quest goal'],
      [sw('#2f7de1', '●'), 'Your marker (hold a spot to place it)'],
      [sw('#f08a24'), 'Campfire: warm up'],
      [sw('#d64545'), "Santa's Toy Works"],
      [sw('#9a5a2f'), 'Cocoa stand (shop)'],
      [sw('#2a9fd6'), 'Skating rink'],
      [sw('#2f6fd1'), 'Chairlift'],
      [sw('linear-gradient(90deg,#e8364f 50%,#fff 50%)'), 'Sled run'],
      [sw('#ecdcbf'), 'Paths'],
      [sw('#69b9e3'), 'Frozen water'],
    ];
    return `<h4>Map key</h4>` + rows.map(([a, b]) => `<div>${a}<span>${b}</span></div>`).join('');
  }

  resize() {
    const dpr = Math.min(2, devicePixelRatio || 1);
    this.w = innerWidth; this.h = innerHeight; this.dpr = dpr;
    this.cv.width = Math.round(this.w * dpr); this.cv.height = Math.round(this.h * dpr);
    this.cv.style.width = this.w + 'px'; this.cv.style.height = this.h + 'px';
    if (this.s) this.clampView();
  }
  fitScale() { return Math.min(this.w / (SPAN * 1.02), this.h / (TALL * 1.02)); }
  center() { const m = this.game.me.m; [this.cx, this.cz] = this.game.mapXZ(m.x, m.y, m.z); this.clampView(); this.dirty = true; }
  clampView() {
    this.s = clamp(this.s, this.fitScale(), 9);
    const hw = this.w / 2 / this.s, hh = this.h / 2 / this.s;
    this.cx = hw >= HALF ? 0 : clamp(this.cx, -HALF + hw, HALF - hw);
    this.cz = hh >= TALL / 2 ? MIDZ : clamp(this.cz, NORTH + hh, HALF - hh);
  }
  view() { return { s: this.s, ox: this.w / 2 - this.cx * this.s, oy: this.h / 2 - this.cz * this.s, w: this.w, h: this.h }; }
  zoomAt(k, px, py) {
    const wx = this.cx + (px - this.w / 2) / this.s, wz = this.cz + (py - this.h / 2) / this.s;
    this.s *= k; this.clampView();
    this.cx = wx - (px - this.w / 2) / this.s; this.cz = wz - (py - this.h / 2) / this.s;
    this.clampView(); this.dirty = true;
  }

  bind() {
    const cv = this.cv;
    const noHold = () => { if (this.holdT) { clearTimeout(this.holdT); this.holdT = 0; } };
    cv.addEventListener('pointerdown', (e) => {
      cv.setPointerCapture(e.pointerId);
      const p = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t0: performance.now() };
      this.ptrs.set(e.pointerId, p);
      noHold();
      // hold a spot (without moving) to put your marker there
      if (this.ptrs.size === 1 && this.canPin() && e.button !== 2) this.holdT = setTimeout(() => { this.holdT = 0; if (this.ptrs.get(e.pointerId) === p) { p.held = true; this.dropPin(p.x, p.y); } }, 480);
      if (this.ptrs.size === 2) { const [a, b] = [...this.ptrs.values()]; this.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), s: this.s }; }
    });
    cv.addEventListener('contextmenu', (e) => { e.preventDefault(); if (this.canPin()) this.dropPin(e.clientX, e.clientY); });
    cv.addEventListener('pointermove', (e) => {
      const p = this.ptrs.get(e.pointerId); if (!p) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
      if (Math.hypot(p.x - p.x0, p.y - p.y0) > 9) noHold();
      if (this.ptrs.size === 1) { this.cx -= dx / this.s; this.cz -= dy / this.s; if (Math.hypot(p.x - p.x0, p.y - p.y0) > 6) this.follow = false; this.clampView(); this.dirty = true; }
      else if (this.ptrs.size === 2 && this.pinch) {
        const [a, b] = [...this.ptrs.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
        this.follow = false; this.zoomAt((this.pinch.s * d / this.pinch.d) / this.s, (a.x + b.x) / 2, (a.y + b.y) / 2);
        this.cx -= dx / this.s / 2; this.cz -= dy / this.s / 2; this.clampView();
      }
    });
    const up = (e) => {
      const p = this.ptrs.get(e.pointerId); if (!p) return;
      this.ptrs.delete(e.pointerId); this.pinch = null; noHold();
      if (p.held) return;
      if (performance.now() - p.t0 < 280 && Math.hypot(p.x - p.x0, p.y - p.y0) < 8) {
        const now = performance.now();
        if (now - (this.lastTap || 0) < 300) { this.zoomAt(1.8, p.x, p.y); this.follow = false; this.lastTap = 0; }
        else { this.lastTap = now; this.tapInfo(p.x, p.y); }
      }
    };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('wheel', (e) => { e.preventDefault(); this.follow = false; this.zoomAt(Math.exp(-e.deltaY * 0.0015), e.clientX, e.clientY); }, { passive: false });
  }

  // your marker (v0.23): hold a spot on the map, then follow the blue marker in the world (Guide.js)
  canPin() { const g = this.game; return !!(g.guide && g.mode && g.mode.id === 'freeRoam'); }
  dropPin(px, py) {
    const v = this.view(), x = clamp((px - v.ox) / v.s, -HALF + 2, HALF - 2), z = clamp((py - v.oy) / v.s, NORTH + 2, HALF - 2);
    const m = this.game.me.m, [mx, mz] = this.game.mapXZ(m.x, m.y, m.z);
    if (Math.hypot(x - mx, z - mz) < 7) { this.tip('That\'s where you are already!', px, py); return; }
    this.game.guide.setPin(x, z);
    this.game.audio.play('click');
    try { if (navigator.vibrate) navigator.vibrate(18); } catch (e) { /* (not on every phone) */ }
    this.tip('Marker placed! Follow the blue marker', px, py);
    this.dirty = true; this.hint();
  }
  tip(text, x, y) {
    const tip = this.el.querySelector('.map-tip');
    tip.textContent = text; tip.style.left = x + 'px'; tip.style.top = y + 'px';
    tip.classList.remove('on'); void tip.offsetWidth; tip.classList.add('on');
  }
  hint() {
    const h = this.el.querySelector('.map-hint'), on = this.canPin();
    h.classList.toggle('hidden', !on);
    if (on) h.textContent = this.game.guide.pin() ? 'Tap your blue marker to remove it · hold somewhere else to move it' : (this.app_touch() ? 'Hold a spot to put a marker there' : 'Hold (or right-click) a spot to put a marker there');
  }
  app_touch() { return !!this.ui.isTouch; }

  // tapping a marker or landmark names it (and tapping your own marker takes it away)
  tapInfo(px, py) {
    const v = this.view(), X = (x) => v.ox + x * v.s, Y = (z) => v.oy + z * v.s;
    const pin = this.canPin() && this.game.guide.pin();
    if (pin && Math.hypot(X(pin.x) - px, Y(pin.z) - py) < 24) { this.game.guide.clearPin(); this.tip('Marker removed', px, py); this.dirty = true; this.hint(); return; }
    let best = null, bd = 26;
    const consider = (x, z, name) => { const d = Math.hypot(X(x) - px, Y(z) - py); if (d < bd) { bd = d; best = { x, z, name }; } };
    for (const m of landmarks(this.game.L)) consider(m.x, m.z, m.name);
    for (const n of this.game.L.npcs) consider(n.x, n.z, n.name);
    for (const p of this.game.players.values()) if (!p.isMe && this.shows(p)) consider(p.x, p.z, p.info.name);
    for (const zn of ZONES) if (zn.x < HALF) consider(zn.x, zn.z, zn.name);
    const tip = this.el.querySelector('.map-tip');
    if (!best) { tip.classList.remove('on'); return; }
    tip.textContent = best.name; tip.style.left = X(best.x) + 'px'; tip.style.top = Y(best.z) + 'px';
    tip.classList.remove('on'); void tip.offsetWidth; tip.classList.add('on');
  }
  shows(p) {
    const g = this.game, me = g.me.m;
    if (!g.isEnemy(p)) return true;
    return Math.hypot(p.x - me.x, p.z - me.z) < 45 && Math.abs(p.y - me.y) < 60;
  }

  // quest steps with a place you can mark (the same places the quest helper points at: game/goals.js)
  questTargets() { return questGoals(this.game).map((v) => ({ x: v.x, z: v.z, icon: v.mi, label: v.label, q: v.qn, id: v.q })); }

  loop = (t) => {
    this.raf = requestAnimationFrame(this.loop);
    const g = this.game; if (!g.me || !g.me.m) return;
    if (this.follow) { const m = g.me.m, [mx, mz] = g.mapXZ(m.x, m.y, m.z); if (Math.abs(mx - this.cx) > 0.05 || Math.abs(mz - this.cz) > 0.05) { this.cx = mx; this.cz = mz; this.clampView(); this.dirty = true; } }
    if (!this.dirty && t - (this.lastDraw || 0) < 120) return; // markers refresh ~8x a second
    this.lastDraw = t;
    this.draw(t / 1000);
  };

  draw(time) {
    const ctx = this.ctx, v = this.view(), dpr = this.dpr;
    // the static layer is re-painted only when zoom changes or we pan near its edge
    const st = this.static;
    const need = !st || Math.abs(st.s - v.s) > 1e-6 || Math.abs(st.cx - this.cx) * v.s > st.m * 0.8 || Math.abs(st.cz - this.cz) * v.s > st.m * 0.8 || st.w !== this.w || st.h !== this.h;
    if (need) {
      const m = Math.round(Math.max(this.w, this.h) * 0.35);
      this.layer.width = Math.round((this.w + 2 * m) * dpr); this.layer.height = Math.round((this.h + 2 * m) * dpr);
      const lc = this.lctx; lc.setTransform(dpr, 0, 0, dpr, 0, 0);
      paintStatic(lc, { s: v.s, ox: v.ox + m, oy: v.oy + m, w: this.w + 2 * m, h: this.h + 2 * m });
      this.static = { s: v.s, cx: this.cx, cz: this.cz, m, w: this.w, h: this.h };
    }
    const S = this.static;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#16244f'; ctx.fillRect(0, 0, this.cv.width, this.cv.height);
    const offX = (-S.m + (S.cx - this.cx) * v.s) * dpr, offY = (-S.m + (S.cz - this.cz) * v.s) * dpr;
    ctx.drawImage(this.layer, Math.round(offX), Math.round(offY));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.drawMarkers(ctx, v, time);
    this.dirty = false;
    this.updateHud();
  }

  drawMarkers(ctx, v, time) {
    const g = this.game, X = (x) => v.ox + x * v.s, Y = (z) => v.oy + z * v.s, s = v.s;
    // labels never overlap: each one claims its box, later ones that would collide are skipped
    const taken = [];
    const label = (text, x, y, fs, style = 'name') => {
      ctx.font = `700 ${fs}px Fredoka, 'Trebuchet MS', sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const w = ctx.measureText(text).width + 8, h = fs + 4, box = [x - w / 2, y - h / 2, x + w / 2, y + h / 2];
      if (box[0] < 4 || box[2] > v.w - 4 || box[1] < 4 || box[3] > v.h - 4) return false; // whole label on screen
      for (const b of taken) if (box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1]) return false;
      taken.push(box);
      ctx.lineWidth = style === 'zone' ? Math.max(3, fs * 0.26) : 3; ctx.strokeStyle = 'rgba(22,36,84,.85)'; ctx.strokeText(text, x, y);
      ctx.fillStyle = style === 'zone' ? '#ffffff' : style === 'quest' ? '#ffe08a' : '#ffffff'; ctx.fillText(text, x, y);
      return true;
    };
    // reserve your own spot and the on-screen panels/buttons so no label hides under them
    const [meX, meZ] = g.mapXZ(g.me.m.x, g.me.m.y, g.me.m.z);
    { const mx0 = X(meX), my0 = Y(meZ); taken.push([mx0 - 14, my0 - 14, mx0 + 14, my0 + 14]); }
    for (const q of this.el.querySelectorAll('.map-title,.map-x,.map-compass,.map-zoom,.map-keybtn,.map-quests:not(.hidden),.map-key:not(.hidden)')) { const r = q.getBoundingClientRect(); if (r.width) taken.push([r.left - 4, r.top - 4, r.right + 4, r.bottom + 4]); }
    const pulse = 0.5 + 0.5 * Math.sin(time * 4);
    // battle: arena edge, team bases, objectives, power-up drops
    if (g.mode.teams) {
      const A = g.L.arena;
      ctx.fillStyle = 'rgba(14,24,60,.35)'; ctx.beginPath(); ctx.rect(0, 0, this.w, this.h); ctx.rect(X(A.x - A.hx - 1.2), Y(A.z - A.hz - 1.2), (A.hx + 1.2) * 2 * s, (A.hz + 1.2) * 2 * s); ctx.fill('evenodd');
      for (const [team, b] of Object.entries(A.bases || {})) {
        const c = TEAMS[team] ? TEAMS[team].color : '#fff';
        ctx.fillStyle = c + '33'; ctx.beginPath(); ctx.arc(X(b.x), Y(b.z), 9 * s, 0, TAU); ctx.fill();
        badge(ctx, X(b.x), Y(b.z), clamp(7 + s * 2, 10, 15), c, ICON.flag);
      }
      for (const o of Object.values(g.objViews || {})) if (o.obj) badge(ctx, X(o.obj.x), Y(o.obj.z), 10 + pulse * 2, TEAMS[o.obj.team].color, ICON.gift);
      for (const r of g.ents.values()) {
        if (r.e.k !== 'power') continue;
        const P = POWERS[r.e.it] || POWERS.triple;
        ctx.fillStyle = 'rgba(255,255,255,' + (0.25 + pulse * 0.3) + ')'; ctx.beginPath(); ctx.arc(X(r.e.x), Y(r.e.z), 13 + pulse * 4, 0, TAU); ctx.fill();
        badge(ctx, X(r.e.x), Y(r.e.z), 10, P.color === '#ffffff' ? '#8fa6d6' : P.color, ICON.bolt);
      }
    } else {
      // Adventure: quest targets and people with quests
      for (const q of this.questTargets()) {
        ctx.fillStyle = 'rgba(255,201,60,' + (0.25 + pulse * 0.25) + ')'; ctx.beginPath(); ctx.arc(X(q.x), Y(q.z), 12 + pulse * 5, 0, TAU); ctx.fill();
        badge(ctx, X(q.x), Y(q.z), 9.5, '#f0a500', ICON[q.icon] || ICON.star);
      }
      ctx.font = `700 ${clamp(9 + s * 1.5, 11, 14)}px Fredoka, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (const n of g.L.npcs) {
        const mk = this.ui.npcMarker(g, n.id), x = X(n.x), y = Y(n.z);
        if (x < -20 || x > v.w + 20 || y < -20 || y > v.h + 20) continue;
        ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#2b3d7a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, mk ? 8 : 5, 0, TAU); ctx.fill(); ctx.stroke();
        if (mk) { ctx.fillStyle = '#f0a500'; ctx.fillText(mk, x, y + 0.5); }
        if (s > 2.4 || mk) label(n.name, x, y - 15, clamp(9 + s * 1.5, 11, 14), mk ? 'quest' : 'name');
      }
      if (g.shards && g.shards.size >= 5 && !g.treeLit) badge(ctx, X(0), Y(0), 12 + pulse * 2, '#f0a500', ICON.star);
      // your own marker: a blue pin
      const pin = this.canPin() && g.guide.pin();
      if (pin) {
        const px = X(pin.x), py = Y(pin.z);
        ctx.strokeStyle = 'rgba(47,125,225,' + (0.7 - pulse * 0.5) + ')'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(px, py, 10 + pulse * 9, 0, TAU); ctx.stroke();
        ctx.fillStyle = 'rgba(20,32,74,.3)'; ctx.beginPath(); ctx.ellipse(px + 1, py + 1, 6, 3, 0, 0, TAU); ctx.fill();
        ctx.save(); ctx.translate(px, py);
        ctx.fillStyle = '#2f7de1'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.bezierCurveTo(-4, -8, -10, -12, -10, -20); ctx.arc(0, -20, 10, Math.PI, 0); ctx.bezierCurveTo(10, -12, 4, -8, 0, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, -20, 3.6, 0, TAU); ctx.fill();
        ctx.restore();
      }
      // room events, the moonlight gift and Santa's golden bell
      if (g.explore) for (const mk of g.explore.markers()) {
        ctx.fillStyle = 'rgba(255,255,255,' + (0.3 + pulse * 0.3) + ')'; ctx.beginPath(); ctx.arc(X(mk.x), Y(mk.z), 13 + pulse * 5, 0, TAU); ctx.fill();
        badge(ctx, X(mk.x), Y(mk.z), 10, mk.col, ICON[mk.icon] || ICON.star);
        label(mk.label, X(mk.x), Y(mk.z) - 18, 12, 'quest');
      }
    }
    // other players
    ctx.font = '700 12px Fredoka, sans-serif'; ctx.textAlign = 'center';
    for (const p of g.players.values()) {
      if (p.isMe || !this.shows(p)) continue;
      // (someone down in a delve shows at its door; the Frost Imps down there don't show at all)
      if ((p.y > 900 && p.info.imp) || this.game.mobs.sneaking(p)) continue;
      const [pxw, pzw] = g.mapXZ(p.x, p.y, p.z), friend = !g.isEnemy(p), x = X(pxw), y = Y(pzw);
      ctx.fillStyle = p.info.imp ? '#7fd4ff' : friend ? '#3ddc84' : '#ff4d6d';
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, p.frozen ? 5 : 6, 0, TAU); ctx.fill(); ctx.stroke();
      if (p.frozen) { ctx.strokeStyle = '#7fd4ff'; ctx.lineWidth = 2; ctx.strokeRect(x - 7, y - 7, 14, 14); }
      if (s > 3 && !p.info.imp) label(p.info.name, x, y - 13, 12);
    }
    // place names: big when zoomed out, smaller and only where there's room when zoomed in
    const zfs = s < 2.4 ? clamp(11 + s * 3.2, 12, 20) : 13;
    for (const zn of ZONES) if (zn.x < HALF) label(zn.name.toUpperCase(), X(zn.x), Y(zn.z) + (zn.id === 'village' ? -24 * s : 0), zfs, 'zone');
    // you: a pulsing ring, a view cone for the camera, and an arrow for your facing
    const me = g.me, mx = X(meX), my = Y(meZ), cy = g.rig.yaw;
    const fwd = (a) => [Math.sin(a), Math.cos(a)];
    const [cfx, cfz] = fwd(cy), ang = Math.atan2(cfz, cfx), cone = 0.55, cr = clamp(40 + s * 6, 46, 90);
    const grad = ctx.createRadialGradient(mx, my, 4, mx, my, cr);
    grad.addColorStop(0, 'rgba(255,255,255,.55)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad; ctx.beginPath(); ctx.moveTo(mx, my); ctx.arc(mx, my, cr, ang - cone, ang + cone); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,77,109,' + (0.6 - pulse * 0.4) + ')'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(mx, my, 12 + pulse * 8, 0, TAU); ctx.stroke();
    const fa = me.yaw !== undefined ? me.yaw : cy, [ffx, ffz] = fwd(fa);
    ctx.save(); ctx.translate(mx, my); ctx.rotate(Math.atan2(ffz, ffx) + Math.PI / 2);
    ctx.fillStyle = 'rgba(20,32,74,.35)'; ctx.beginPath(); ctx.moveTo(1.5, -9); ctx.lineTo(9.5, 10); ctx.lineTo(1.5, 5); ctx.lineTo(-6.5, 10); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ff4d6d'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(0, -11); ctx.lineTo(8, 8); ctx.lineTo(0, 3.5); ctx.lineTo(-8, 8); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
    // world edge: a clean white frame
    ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 3; ctx.strokeRect(X(-HALF) - 1.5, Y(NORTH) - 1.5, SPAN * s + 3, TALL * s + 3);
  }

  updateHud() {
    const g = this.game, zone = g.zone || ZONES.find((zn) => Math.hypot(g.me.m.x - zn.x, g.me.m.z - zn.z) < zn.r);
    const title = this.el.querySelector('.map-title b'), sub = this.el.querySelector('.map-title span');
    const name = g.mode.teams ? g.mode.name : zone ? zone.name : 'Snowball Kingdom';
    if (title.textContent !== name) title.textContent = name;
    const w = { clear: 'Clear', sparkle: 'Diamond dust', flurries: 'Light snow', snow: 'Snowing', windy: 'Windy', blizzard: 'Blizzard' }[g.weather] || '';
    const subt = (g.mode.teams ? '' : timeLabel(g.env && g.env.phase !== undefined ? g.env.phase : 0.3) + ' · ') + w;
    if (sub.textContent !== subt) sub.textContent = subt;
    // quest list (Adventure)
    const qel = this.el.querySelector('.map-quests');
    const act = g.mode.teams ? [] : Object.entries(g.quests || {}).filter(([id, st2]) => QUESTS[id] && !st2.done).slice(0, 3);
    const html = act.map(([id, st2]) => { const Q = QUESTS[id], step = Q.steps[st2.step]; return `<div><b>${Q.name}</b><span>${step ? step.text : ''}</span></div>`; }).join('');
    if (qel.dataset.h !== html) { qel.dataset.h = html; qel.innerHTML = html; qel.classList.toggle('hidden', !html); }
  }
}
