// Mount Marzipan (v0.44): everything that's built on it. The resort's props come first (skiLodge, skiLift...: placed by
// layout.js like any others), then what SlopeView makes for itself: the mountain's own ground, a slope a stretch at a time
// with its jumps, rails and gumdrops, the square at the top, boards and skis, and the gondolas.
// Along a slope, `q` is metres to the right; in a model that faces down the slope, right is -x.
import { C, C as PAL } from '../palette.js';
import { GB, GQ, EMIT } from '../../engine/geometry.js';
import { hexToRgb, mixRgb } from '../../engine/math3d.js';
import { pole, cord, stripedPole, lightsAlong } from './props.js';
import { fbm, noise2, smoothstep, lerp, rng } from '../../../../shared/math.js';
import { SLOPES, SLOPE_IDS, getSlope, slopeAt, slopePoint, across, bumpAt, railQ, railY, PIPE, PIPE_LIP, MOG, TOP, SQUARE, LIFT, EAST, eastGrid, offPiste } from '../../../../shared/world/slopes.js';

const TAU = Math.PI * 2, PI = Math.PI, J0 = { jitter: 0 }, GL = { e: EMIT.GLOW, jitter: 0 };
const hsh = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
const shade = (c, k) => [c[0] * k, c[1] * k, c[2] * k];

// ================================================================== the resort (props)
// The Snowed In: a tall, steep chalet with a roof right down to the drifts. Faces +z.
export function skiLodge(L, p) {
  const g = L.main, w = p.w, d = p.d, h = p.h, far = GQ.far, hw = w / 2, hd = d / 2;
  // the front and back walls: planks inside an A of thick beams
  const wall = (z, s) => { const n = 9; for (let i = 0; i < n; i++) { const y0 = (h - 0.9) * i / n, y1 = (h - 0.9) * (i + 1) / n, x0 = (hw - 0.5) * (1 - y0 / h), x1 = (hw - 0.5) * (1 - y1 / h), c = shade(hexToRgb(i % 2 ? '#a8623c' : '#9b5835'), 1); g.pid++; const a = [-x0, y0, z], b = [x0, y0, z], e = [x1, y1, z], f = [-x1, y1, z]; if (s > 0) g.quad(a, b, e, f, c); else g.quad(b, a, f, e, c); } };
  wall(hd - 0.7, 1); wall(-hd + 0.7, -1); g.box(0, -0.6, 0, w - 1.6, 0.75, d - 1.2, '#8b93a8', { jitter: 0.05 });
  // the roof: two great slopes, snow on them, down to the ground
  const lean = Math.atan2(hw, h), len = Math.hypot(hw, h) + 0.5;
  for (const s of [-1, 1]) {
    g.pushT(s * hw / 2, h / 2, 0, 0, 0, s * lean); g.box(0, -len / 2 - 0.3, 0, 0.26, len + 0.3, d, '#5d3a2a', { jitter: 0.02 }); g.box(s * 0.24, -len / 2 + 0.2, 0, 0.34, len - 0.1, d + 0.2, C.snow, { round: 0.42, jitter: 0.01 }); g.pop();
    for (const z of [-hd, hd]) pole(g, s * (hw + 0.1), -0.3, z, -s * 0.5, h + 0.62, z, 0.17, 0.15, 6, C.woodDark); // (crossed at the top)
  }
  g.box(0, h - 0.12, 0, 0.6, 0.3, d + 0.3, C.snow, { round: 0.45, jitter: 0 });
  // windows all the way up the front, warm inside, and the door
  const win = (x, y, ww, hh) => { g.box(x, y - 0.1, hd - 0.66, ww + 0.24, hh + 0.24, 0.1, C.woodDark, J0); g.box(x, y, hd - 0.6, ww, hh, 0.06, '#ffd98f', { e: EMIT.WINDOW, jitter: 0, bevel: 0 }); if (!far) { g.box(x, y, hd - 0.56, 0.07, hh, 0.05, C.woodDark, J0); g.box(x, y + hh / 2, hd - 0.56, ww, 0.07, 0.05, C.woodDark, J0); } g.box(x, y - 0.22, hd - 0.5, ww + 0.3, 0.14, 0.3, C.snow, { round: 0.4, jitter: 0 }); };
  win(-2.7, 1.0, 1.3, 1.5); win(2.7, 1.0, 1.3, 1.5); win(-1.25, 4.1, 1.2, 1.5); win(1.25, 4.1, 1.2, 1.5); if (h > 8) win(0, 6.7, 0.8, 1.0);
  g.box(0, 0, hd - 0.64, 1.9, 2.7, 0.16, C.woodDark, J0); g.box(0, 0.05, hd - 0.55, 1.5, 2.4, 0.14, '#c23a48', { jitter: 0.02 }); g.sphere(0.5, 1.2, hd - 0.44, 0.07, C.gold, { detail: 1, jitter: 0 }); g.torus(0, 0, 0, 0.001, 0.001, 3, 3, C.pine, J0);
  g.pushT(0, 1.85, hd - 0.42, 0, PI / 2); g.torus(0, 0, 0, 0.32, 0.09, 12, 6, C.pine, { jitter: 0.08 }); g.pop(); g.box(0, 1.46, hd - 0.36, 0.2, 0.16, 0.08, C.red, J0);
  // the deck and its steps, a balcony, lights along the beams
  g.box(0, -0.4, hd + 1.1, w * 0.72, 0.52, 3.2, C.wood, { jitter: 0.03 }); for (let i = 0; i < 7; i++) g.box(-w * 0.32 + i * w * 0.107, 0.12, hd + 1.1, w * 0.1, 0.03, 3.1, i % 2 ? C.woodLight : C.wood, { jitter: 0.02, bevel: 0 });
  g.box(0, -0.5, hd + 3.0, 2.6, 0.36, 0.7, C.woodDark, { jitter: 0.02 });
  for (const s of [-1, 1]) { for (const x of [1.5, w * 0.35]) g.box(s * x, 0.1, hd + 2.6, 0.12, 0.95, 0.12, C.woodDark, J0); g.box(s * (1.5 + w * 0.35) / 2, 0.98, hd + 2.6, w * 0.35 - 1.4, 0.1, 0.16, C.woodDark, J0); g.box(s * (1.5 + w * 0.35) / 2, 1.07, hd + 2.6, w * 0.35 - 1.5, 0.09, 0.24, C.snow, { round: 0.4, jitter: 0 }); }
  g.box(0, 3.42, hd - 0.1, 5.2, 0.16, 1.3, C.wood, { jitter: 0.02 }); for (let i = 0; i < 9; i++) g.box(-2.5 + i * 0.625, 3.55, hd + 0.48, 0.09, 0.62, 0.07, C.woodDark, J0); g.box(0, 4.14, hd + 0.48, 5.2, 0.09, 0.13, C.woodDark, J0);
  if (!far) for (const s of [-1, 1]) lightsAlong(L.main, s * (hw - 0.1), 0.7, hd + 0.2, s * 0.15, h - 0.1, hd + 0.2, 0.62, 0, 0.075);
  // skis stuck in the snow by the door, a chimney with a hat of snow
  for (const [x, c] of [[-1.55, '#36b8ff'], [-1.8, '#36b8ff'], [1.6, '#ffc93c'], [1.88, '#ffc93c']]) { g.pushT(x, 0.1, hd - 0.4, 0, -0.1); g.box(0, 0, 0, 0.14, 1.9, 0.05, c, J0); g.pop(); }
  g.box(-2.0, h * 0.55, -hd * 0.3, 1.1, h * 0.6, 1.1, '#8f8a96', { jitter: 0.1 }); g.box(-2.0, h * 1.15 - 0.02, -hd * 0.3, 1.36, 0.3, 1.36, C.snow, { round: 0.4, jitter: 0 });
}
// The bottom (or top) of the lift: a round roof like an iced bun over the big wheel, open at both ends. Cable leaves along +z.
export function skiLift(L, p) {
  const g = L.main, R = 4.2, top = p.y1 ?? 4.6, far = GQ.far;
  g.box(0, -0.6, -0.5, 9.6, 0.86, 9.5, '#8b93a8', { jitter: 0.04 }); g.box(0, 0.22, -0.5, 9.2, 0.06, 9.1, C.woodLight, { jitter: 0.03, bevel: 0 }); g.box(0, -0.6, 4.7, 5.4, 0.6, 1.0, C.woodDark, { jitter: 0.03 });
  for (const [x, z] of [[-4.1, -4.4], [4.1, -4.4], [-4.1, 2.8], [4.1, 2.8]]) stripedPole(g, x, 0, z, 0.2, top + 1.05, C.red, C.white, 0.5);
  // the big wheel, lying down, on its axle
  g.cyl(0, 0, -2.2, 0.36, 0.5, top - 0.05, 10, '#4a5570', { jitter: 0.02 }); g.cyl(0, top - 0.16, -2.2, 2.1, 2.1, 0.32, far ? 12 : 22, '#ffc93c', { jitter: 0.01 }); g.torus(0, top, -2.2, 2.08, 0.13, far ? 12 : 26, 6, '#39415a', J0); for (let i = 0; i < 6; i++) { g.pushT(0, top + 0.17, -2.2, i * TAU / 6); g.box(1.05, 0, 0, 1.7, 0.06, 0.18, '#e89b2e', J0); g.pop(); }
  // the roof: pink icing with a snow cap and sprinkles
  g.pushT(0, top + 0.95, -0.8, 0, 0, 0, 1, 1, 1.35); g.lathe(0, 0, 0, [[R + 0.95, 0], [R + 1.0, 0.24], [R + 0.7, 0.62], [R * 0.86, 1.25], [R * 0.5, 1.7], [0, 1.9]], far ? 12 : 26, '#ff8fb6', { jitter: 0.015 }); g.lathe(0, 0, 0, [[R + 0.95, 0.001], [0, 0.0]], far ? 12 : 26, '#ffe0ec', J0);
  g.lathe(0, 0.08, 0, [[R * 0.98, 1.0], [R * 0.72, 1.44], [R * 0.4, 1.8], [0, 1.96]], far ? 12 : 24, C.snow, { jitter: 0.01 });
  if (!far) for (let i = 0; i < 26; i++) { const a = hsh(i, 3) * TAU, k = hsh(i, 7), r = k < 0.4 ? lerp(R + 1.0, R + 0.7, k / 0.4) : lerp(R + 0.7, R * 0.98, (k - 0.4) / 0.6), y = k < 0.4 ? lerp(0.24, 0.62, k / 0.4) : lerp(0.62, 0.95, (k - 0.4) / 0.6); g.pushT(Math.sin(a) * r * 0.975, y - 0.03, Math.cos(a) * r * 0.975, a + hsh(i, 1) * 2, 0.5); g.box(0, 0, 0, 0.09, 0.08, 0.3, ['#ffd23c', '#4db8ff', '#7ad04a', '#ffffff'][i % 4], J0); g.pop(); }
  g.pop();
}
// a big board with all four slopes painted on it (the picture itself is a texture: SlopeView)
export function skiMap(L, p) {
  const g = L.main; for (const x of [-2.5, 2.5]) { g.cyl(x, -0.5, 0, 0.14, 0.17, 4.5, 8, C.woodDark, { jitter: 0.03 }); g.sphere(x, 4.05, 0, 0.26, C.snow, { detail: 1, sy: 0.6, jitter: 0 }); }
  g.box(0, 0.95, 0, 5.0, 2.75, 0.18, '#7a4a30', { jitter: 0.02 }); g.box(0, 3.72, 0, 5.6, 0.16, 0.6, C.woodDark, { jitter: 0.02 }); g.box(0, 3.86, 0, 5.5, 0.26, 0.74, C.snow, { round: 0.42, jitter: 0 });
}
const RACK = ['#ff4d63', '#4db8ff', '#ffc93c', '#7ad04a', '#b56bff', '#ff8fb6'];
export function skiRack(L, p) {
  const g = L.main; for (const x of [-1.3, 1.3]) { pole(g, x, -0.2, 0.34, x, 1.1, 0, 0.06, 0.05, 6, C.woodDark); pole(g, x, -0.2, -0.34, x, 1.1, 0, 0.06, 0.05, 6, C.woodDark); } g.box(0, 1.04, 0, 3.0, 0.1, 0.12, C.wood, J0); g.box(0, 0.34, 0.24, 3.0, 0.08, 0.1, C.wood, J0); g.box(0, 1.13, 0, 3.0, 0.08, 0.2, C.snow, { round: 0.4, jitter: 0 });
  for (let i = 0; i < 6; i++) { const x = -1.1 + i * 0.44, c = RACK[(i + p.v) % 6]; g.pushT(x, 0.0, 0.36, 0, -0.27); if (i % 3 === 2) { g.box(0, 0.02, 0, 0.3, 1.6, 0.05, c, { round: 0.3, jitter: 0 }); g.box(0, 0.6, 0.03, 0.31, 0.12, 0.03, '#ffffff', J0); g.box(0, 1.0, 0.03, 0.31, 0.12, 0.03, '#ffffff', J0); } else for (const s of [-0.07, 0.07]) { g.box(s, 0.02, 0, 0.09, 1.75, 0.04, c, J0); g.box(s, 0.7, 0.03, 0.09, 0.22, 0.04, '#39415a', J0); } g.pop(); }
}
// an arch over the end of a slope: two fat candy canes bent together, with a banner
export function skiArch(L, p) {
  const g = L.main, n = GQ.far ? 14 : 26, w = p.w / 2, h = p.h, red = p.col, pt = (t) => { const a = t * PI; return [-Math.cos(a) * w, Math.pow(Math.sin(a), 0.62) * h, 0]; }; for (let i = 0; i < n; i++) { const a = pt(i / n), b = pt((i + 1) / n); if (!i) a[1] = -0.5; if (i === n - 1) b[1] = -0.5; pole(g, ...a, ...b, 0.3, 0.3, GQ.far ? 6 : 9, i % 2 ? '#ffffff' : red, { jitter: 0, bevel: 0 }); g.sphere(b[0], b[1], 0, 0.3, i % 2 ? '#ffffff' : red, { detail: 1, jitter: 0 }); }
  for (const s of [-1, 1]) g.sphere(s * w, 0.06, 0, 0.75, C.snow, { detail: 1, sy: 0.5, jitter: 0.02 });
  const by = h - 1.75; for (let i = 0; i < 8; i++) for (let j = 0; j < 2; j++) g.box((i - 3.5) * 0.5, by + j * 0.5, 0, 0.5, 0.5, 0.05, (i + j) % 2 ? '#39415a' : '#ffffff', { jitter: 0, bevel: 0 }); g.box(0, by - 0.1, 0, 4.2, 0.1, 0.12, red, J0); g.box(0, by + 1.0, 0, 4.2, 0.1, 0.12, red, J0); for (const s of [-1, 1]) cord(g, s * 2.0, by + 1.05, 0, s * 2.0, h - 0.24 - 0.09, 0, 0.03, '#8a6a4a');
}

// ================================================================== the mountain's own ground
const SNOW = hexToRgb('#f4f8ff'), COOL = hexToRgb('#d6e4fa'), ROCK = hexToRgb('#8390ad'), ROCKD = hexToRgb('#66718f'), WOODS = hexToRgb('#8fb0c4'), GROOM = hexToRgb('#fbfdff'), LANE = hexToRgb('#d3e3fb'), COCOA = hexToRgb('#7b4727'), DARKW = hexToRgb('#2f6470'), ICING = hexToRgb('#ffd3dc');
export const BLOCKS = 4; // (the land is drawn as BLOCKS x BLOCKS pieces)
export function landBlock(bi, bj, away) { // away: how it looks from right across the valley (the woods darker, so the slopes show up)
  const { N, M, h, near } = eastGrid(), S = EAST.step, g = new GB(), n0 = Math.floor((N - 1) / BLOCKS), i0 = bi * n0, i1 = bi === BLOCKS - 1 ? N - 1 : i0 + n0, m0 = Math.floor((M - 1) / BLOCKS), j0 = bj * m0, j1 = bj === BLOCKS - 1 ? M - 1 : j0 + m0;
  const H = (i, j) => h[Math.max(0, Math.min(M - 1, j)) * N + Math.max(0, Math.min(N - 1, i))];
  const V = (i, j) => { const x = EAST.x0 + i * S, z = EAST.z0 + j * S, y = H(i, j), dx = (H(i + 1, j) - H(i - 1, j)) / (2 * S), dz = (H(i, j + 1) - H(i, j - 1)) / (2 * S), l = Math.hypot(dx, 1, dz), ny = 1 / l, d = near[j * N + i], n = fbm(x * 0.02, z * 0.02, 2, 77) * 0.5 + 0.5; let c = mixRgb(SNOW, COOL, n * 0.4 + 0.5 * smoothstep(0.98, 0.86, ny)); if (d < (away ? 5 : 1)) c = GROOM; else if (d < 190 && y < 212) c = mixRgb(c, away ? DARKW : WOODS, (away ? 0.86 : 0.5) * smoothstep(away ? 5 : 3, away ? 9 : 12, d) * smoothstep(0.7, 0.88, ny) * (away ? 0.72 + 0.28 * n : 1)); if (y > 236) c = mixRgb(c, ICING, 0.62 * smoothstep(236, 262, y + 8 * noise2(x * 0.05, z * 0.05, 78)) * smoothstep(0.55, 0.8, ny)); if (ny < 0.78) c = mixRgb(c, mixRgb(ROCK, ROCKD, n), smoothstep(0.78, 0.62, ny)); return [x, y, z, -dx / l, ny, -dz / l, ...c]; };
  const cache = new Map(), v = (i, j) => { const k = j * N + i; let q = cache.get(k); if (!q) cache.set(k, q = V(i, j)); g.vert(...q); };
  const st = away ? 2 : 1; for (let j = j0; j < j1; j += st) for (let i = i0; i < i1; i += st) { const a = Math.min(i1, i + st), b = Math.min(j1, j + st); v(i, j); v(i, b); v(a, j); v(a, b); v(a, j); v(i, b); } // (half as fine from right across the valley)
  // a curtain hanging down all round the outside, so there's never a gap to see through
  const skirt = (a, b) => { const A = V(...a), B = V(...b), D = 320, col = A.slice(6); g.vert(...A); g.vert(B[0], B[1], B[2], A[3], A[4], A[5], ...col); g.vert(A[0], A[1] - D, A[2], A[3], A[4], A[5], ...col); g.vert(B[0], B[1], B[2], A[3], A[4], A[5], ...col); g.vert(B[0], B[1] - D, B[2], A[3], A[4], A[5], ...col); g.vert(A[0], A[1] - D, A[2], A[3], A[4], A[5], ...col); };
  for (let i = i0; i < i1; i++) { if (!j0) { skirt([i, 0], [i + 1, 0]); skirt([i + 1, 0], [i, 0]); } if (j1 === M - 1) { skirt([i, M - 1], [i + 1, M - 1]); skirt([i + 1, M - 1], [i, M - 1]); } } if (i1 === N - 1) for (let j = j0; j < j1; j++) { skirt([N - 1, j], [N - 1, j + 1]); skirt([N - 1, j + 1], [N - 1, j]); }
  return g;
}
// ================================================================== a slope, a stretch at a time
export const CHUNK = 36, chunksOf = (C) => Math.ceil((C.L - 46) / CHUNK);
const ab = [0, 0];
const cols = (c, can) => {
  if (c.pipe > 0.01) { const o = [0, 2, PIPE.flat]; for (let i = 1; i <= 7; i++) o.push(PIPE.flat + PIPE.r * PIPE.a * i / 7); o.splice(o.length - 1, 0, PIPE_LIP - 0.45); return [...o, PIPE_LIP + 0.02, PIPE_LIP + 1.6, PIPE_LIP + 3.4, PIPE_LIP + 6, PIPE_LIP + 10]; }
  const w = c.w, k = Math.min(1, w / 11); return can ? [0, w * 0.22, w * 0.44, w * 0.66, w - 0.55, w, w + 0.5, w + 1.6, w + 2.8, w + 4.0, w + 5.2, w + 7.2, w + 10, w + 15] : [0, w * 0.17, w * 0.34, w * 0.51, w * 0.68, w * 0.85, w - 0.55 * k, w, w + 0.5 * k, w + 1.5 * k, w + 3.2 * k, w + 6 * k, w + 10 * k];
};
// how high the drawn snow is at (s, q): the slope itself, and at its sides whatever joins it up with the hill
export function snowY(C, c, s, q, landY, o = ab) {
  const a = Math.abs(q), y = c.y + across(c, q, o)[1]; if (c.pipe > 0.01) { const k = smoothstep(PIPE_LIP + 1.6, PIPE_LIP + 9, a); return k > 0 ? lerp(y, landY - 0.4, k) : y; }
  const kw = Math.min(1, c.w / 11), e = a - c.w; if (e <= 1.5 * kw) return y; const near = lerp(y, landY - 0.4, smoothstep(1.4 * kw, 9 * kw, e)); if (c.can <= 0) return near;
  const wall = c.y + (9 + 4.5 * noise2(s * 0.07, Math.sign(q) * 9, 311) + 1.6 * noise2(s * 0.31, q, 312)) * smoothstep(1.4, 5.4, e) * (1 - smoothstep(8.5, 15, e)) + across(c, Math.sign(q) * (c.w + 1.4), o)[1]; across(c, q, o); return lerp(near, Math.max(near, wall), c.can);
}
export function slopeChunk(C, k, T) {
  const g = new GB(), s0 = k * CHUNK, s1 = Math.min(C.L - 46, s0 + CHUNK), fine = C.rolls.some((r) => s1 > r.s0 - 2 && s0 < r.s1 + 2) || C.dips.some((r) => s1 > r.s0 - 6 && s0 < r.s1), step = fine ? 1.5 : 3, n = Math.max(1, Math.round((s1 - s0) / step)), a = slopeAt(C, s0, {}), b = slopeAt(C, s1, {}), can = a.can > 0 || b.can > 0 || slopeAt(C, (s0 + s1) / 2, {}).can > 0;
  const pipe = a.pipe > 0.01 || b.pipe > 0.01, tone = hexToRgb(C.D.col), ice = hexToRgb('#a6dcf4'), deep = hexToRgb('#5fb2dd'), at = {}, rows = [], lipAt = new Set(); void lipAt;
  const Q = (() => { const c = slopeAt(C, (s0 + s1) / 2, {}); if (pipe) c.pipe = 1; const h = cols(c, can); return [...h.slice(1).reverse().map((v) => -v), ...h]; })(), ref = slopeAt(C, (s0 + s1) / 2, {}).w;
  const P = (s, q0) => { const c = slopeAt(C, s, at), q = pipe ? q0 : Math.abs(q0) <= ref ? q0 * c.w / ref : Math.sign(q0) * (c.w + (Math.abs(q0) - ref) * Math.min(1, c.w / 11)), o = across(c, q, ab), x = c.x - Math.cos(c.yaw) * o[0], z = c.z + Math.sin(c.yaw) * o[0], y = snowY(C, c, s, q, T.bareAt(x, z)); return [x, y, z, q, c.w, c.pipe, c.can]; };
  for (let i = -1; i <= n + 1; i++) rows.push(Q.map((q) => P(Math.max(0, Math.min(C.L - 40, s0 + (s1 - s0) * i / n)), q)));
  const col = (i, j, v, ny) => { const q = v[3], aq = Math.abs(q), e = aq - v[4], s = s0 + (s1 - s0) * i / n; let c = mixRgb(GROOM, LANE, (j % 2 ? 0.55 : 0.05) + 0.14 * noise2(s * 0.09, q * 0.2, 71)); if (v[5] < 0.5 && Math.abs(e) < 0.02) c = mixRgb(c, tone, 0.62 * smoothstep(20, 40, s)); if (e > 0.1 && v[5] < 0.5) c = mixRgb(SNOW, COOL, 0.75); for (const o of C.dips) if (s > o.s0 - 0.8 && s < o.s0 + 50) { const k = smoothstep(-0.8, 1, s - o.s0) * (1 - smoothstep(26, 34, s - o.s0)); c = mixRgb(c, s - o.s0 > 7 && s - o.s0 < 27 && aq < v[4] + 1.6 ? COCOA : deep, k * (aq < v[4] + 1.6 ? 0.95 : 0.6)); } /* (over the cocoa) */ if (v[5] > 0.02) c = mixRgb(c, aq > PIPE_LIP - 0.5 && aq < PIPE_LIP + 0.2 ? tone : ice, v[5] * (aq > PIPE_LIP - 0.5 && aq < PIPE_LIP + 0.2 ? 0.85 : 0.5 * smoothstep(PIPE.flat, PIPE_LIP, aq) * (aq > PIPE_LIP + 0.3 ? 0 : 1))); if (v[6] > 0 && e > 1) c = mixRgb(c, mixRgb(ice, deep, 0.5 + 0.5 * noise2(s * 0.2, q * 0.4, 73)), v[6] * smoothstep(1, 3, e) * smoothstep(0.95, 0.7, ny)); return c; };
  const N = (i, j) => { const A = rows[Math.min(n + 2, i + 1)][j], B = rows[Math.max(0, i - 1)][j], R = rows[i][Math.min(Q.length - 1, j + 1)], S = rows[i][Math.max(0, j - 1)], ux = A[0] - B[0], uy = A[1] - B[1], uz = A[2] - B[2], vx = R[0] - S[0], vy = R[1] - S[1], vz = R[2] - S[2]; let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; if (y < 0) { x = -x; y = -y; z = -z; } const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };
  const V = rows.map((r, i) => (i === 0 || i === n + 2 ? null : r.map((v, j) => { const m = N(i, j); return [v[0], v[1], v[2], ...m, ...col(i - 1, j, v, m[1])]; })));
  for (let i = 1; i <= n; i++) for (let j = 0; j < Q.length - 1; j++) { const a = V[i][j], b = V[i][j + 1], c = V[i + 1][j], d = V[i + 1][j + 1]; g.vert(...a); g.vert(...b); g.vert(...c); g.vert(...b); g.vert(...d); g.vert(...c); }
  // where it meets the resort's own snow, tuck the end under
  if (s1 >= C.L - 46.01) { const r = V[n + 1]; for (let j = 0; j < Q.length - 1; j++) { const a = r[j], b = r[j + 1], dn = (v) => [v[0], v[1] - 0.8, v[2], ...v.slice(3)]; g.vert(...a); g.vert(...b); g.vert(...dn(a)); g.vert(...b); g.vert(...dn(b)); g.vert(...dn(a)); } }
  return g;
}
const GUM = ['#ff6b81', '#ffb03b', '#62cf74', '#5ab6ff', '#b983ff', '#ff94c9'].map(hexToRgb);
// everything standing on that stretch: g is solid, gl glows
export function slopeSet(C, k, T) {
  const g = new GB(), gl = new GB(), s0 = k * CHUNK, s1 = s0 + CHUNK, inn = (s) => s >= s0 && s < s1, D = C.D, tone = hexToRgb(D.col), white = [0.97, 0.98, 1], snow = [0.93, 0.96, 1], P = (s, q, up = 0) => slopePoint(C, s, q, up, slopeAt(C, s, {}).y + across(slopeAt(C, s, {}), q, [0, 0])[1] + up);
  const post = (s, q, h, r, c) => { const a = P(s, q, -0.5); pole(g, a[0], a[1], a[2], a[0], a[1] + h + 0.5, a[2], r, r, 5, c, { jitter: 0, bevel: 0 }); return [a[0], a[1] + h + 0.5, a[2], a[3]]; };
  const pennant = (s, q, h, c) => { const t = post(s, q, h, 0.045, '#e9eef8'); g.pushT(t[0], t[1], t[2], t[3]); g.pid++; const rgb = hexToRgb(c); for (const f of [0, 1]) g.tri(...(f ? [[0, -0.05, 0.01], [0, -0.75, 0.01], [-Math.sign(q || 1) * -0.95, -0.4, 0.01]] : [[0, -0.75, -0.01], [0, -0.05, -0.01], [-Math.sign(q || 1) * -0.95, -0.4, -0.01]]), rgb); g.pop(); gl.sphere(t[0], t[1] + 0.06, t[2], 0.1, c, { detail: 1, ...GL }); };
  // a wedge of snow you ride up: length, half-width, height, how it steepens
  const wedge = (s, q, len, w, h, pw, bright) => {
    const n = 6, m = Math.max(2, Math.round(w)), top = []; for (let i = 0; i <= n; i++) { const t = i / n, r = []; for (let j = 0; j <= m; j++) r.push(P(s - len + len * t, q + (j / m * 2 - 1) * w, h * t ** pw + 0.03)); top.push(r); }
    g.pid++; const dye = (i, j) => (i === n - 1 ? hexToRgb('#2f9be0') : bright && (j === 0 || j === m - 1) ? tone : bright && i % 2 && i < n - 1 ? [0.86, 0.92, 1] : white);
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) g.quad(top[i][j], top[i][j + 1], top[i + 1][j + 1], top[i + 1][j], dye(i, j));
    g.pid++; const dn = (p, k) => [p[0], p[1] - h * k ** pw - 0.6, p[2]]; for (const [j, f] of [[0, 1], [m, -1]]) for (let i = 0; i < n; i++) { const a = top[i][j], b = top[i + 1][j], c = dn(b, (i + 1) / n), d = dn(a, i / n); f > 0 ? g.quad(a, b, c, d, snow) : g.quad(b, a, d, c, snow); }
    g.pid++; for (let j = 0; j < m; j++) { const a = top[n][j], b = top[n][j + 1]; g.quad(a, b, dn(b, 1), dn(a, 1), [0.72, 0.86, 0.97]); }
  };
  for (const o of C.kicks) if (inn(o.s)) { const c = slopeAt(C, o.s, {}), w = Math.min(o.w, c.w + 1.5); wedge(o.s, o.q, o.len, w, o.h, 1.7, true); for (const sd of [-1, 1]) pennant(o.s - 0.3, o.q + sd * (w + 0.55), o.h + 2.2, D.col); if (o.size === 4) { for (let i = 0; i < 26; i++) { const t = P(o.s + 8.5 + hsh(i, 1) * 17, (hsh(i, 2) - 0.5) * 2 * c.w, -0.28), r = 0.38 + hsh(i, 3) * 0.3; g.pushT(t[0], t[1], t[2], i * 2.1, (hsh(i, 4) - 0.5) * 0.5, (hsh(i, 5) - 0.5) * 0.5); g.cyl(0, 0, 0, r, r, r * 1.2, 10, i % 4 ? '#ffffff' : '#ffc4d6', { jitter: 0.02, bevel: 0 }); g.pop(); } for (const sd of [-1, 1]) for (let i = 0; i < 5; i++) { const t = P(o.s + 3 + i * 8, sd * (c.w + 2.5 + i % 2), -7); g.cyl(t[0], t[1], t[2], 0, 1.3, 4 + i % 3 * 1.5, 6, PAL.iceLight, { jitter: 0.05 }); } } }
  for (const r of C.rails) if (inn(r.s0)) {
    wedge(r.s0, r.q0, 5, 1.2, r.h - 0.04, 1.3, false); const L = r.s1 - r.s0, n = Math.round(L / (r.kind === 'box' ? 1.2 : 0.8)), pt = (i, side = 0, up = 0) => { const s = r.s0 + L * i / n, p = slopePoint(C, s, railQ(r, s) + side, 0, railY(C, r, s) + up); return p; };
    if (r.kind === 'cane') { for (let i = 0; i < n; i++) pole(g, ...pt(i, 0, -0.17).slice(0, 3), ...pt(i + 1, 0, -0.17).slice(0, 3), 0.17, 0.17, 8, i % 2 ? '#ffffff' : '#ff3350', { jitter: 0, bevel: 0 }); for (const e of [0, n]) { const p = pt(e, 0, -0.17); g.sphere(p[0], p[1], p[2], 0.2, '#ffffff', { detail: 1, jitter: 0 }); } }
    else if (r.kind === 'box') for (let i = 0; i < n; i++) { const a = pt(i, -0.42), b = pt(i, 0.42), c = pt(i + 1, 0.42), d = pt(i + 1, -0.42), low = (p) => [p[0], p[1] - 0.34, p[2]], c1 = hexToRgb(i % 2 ? '#7a4326' : '#6b3a20'), c2 = hexToRgb('#8d5230'); g.pid++; g.quad(a, b, c, d, i % 2 ? c1 : c2); g.quad(b, low(b), low(c), c, c1); g.quad(low(a), a, d, low(d), c1); if (!i) g.quad(low(a), low(b), b, a, c1); if (i === n - 1) g.quad(d, c, low(c), low(d), c1); }
    else { const cs = ['#ff4d63', '#ffa23c', '#ffe04d', '#5fd06a', '#4db0ff', '#a46bff']; for (let j = 0; j < 6; j++) { const q0 = -0.48 + j * 0.16, col = hexToRgb(cs[j]); g.pid++; for (let i = 0; i < n; i++) { const a = pt(i, q0), b = pt(i, q0 + 0.16), c = pt(i + 1, q0 + 0.16), d = pt(i + 1, q0); g.quad(a, b, c, d, col); const w = (p) => [p[0], p[1] - 0.16, p[2]]; if (j === 0) g.quad(w(a), a, d, w(d), col); if (j === 5) g.quad(b, w(b), w(c), c, col); g.quad(w(d), w(c), w(b), w(a), shade(col, 0.7)); } } }
    for (let i = 0; i <= Math.round(L / 6); i++) { const s = r.s0 + 0.4 + (L - 0.8) * i / Math.round(L / 6), y = railY(C, r, s), a = P(s, railQ(r, s), -0.5); if (r.kind !== 'box' || i % 1 === 0) pole(g, a[0], a[1], a[2], a[0], y - (r.kind === 'cane' ? 0.2 : r.kind === 'box' ? 0.3 : 0.12), a[2], 0.09, 0.08, 6, r.kind === 'box' ? PAL.woodDark : '#dfe7f5', { jitter: 0, bevel: 0 }); }
    { const q = r.q0 + (r.q0 > 0 ? 1.9 : -1.9), b = P(r.s0, q, -0.4); g.pushT(b[0], b[1], b[2], b[3] + PI / 2, 0, 0, 1); const N2 = 16; for (let i = 0; i < N2; i++) { const f = (t) => (t < 0.62 ? [0, t / 0.62 * 3.0, 0] : [0, 3.0 + Math.sin((t - 0.62) / 0.38 * PI) * 0.62, (1 - Math.cos((t - 0.62) / 0.38 * PI)) * 0.55]); pole(g, ...f(i / N2), ...f((i + 1) / N2), 0.13, 0.13, 6, i % 2 ? '#ffffff' : '#ff3350', { jitter: 0, bevel: 0 }); } g.pop(); }
  }
  // gumdrops
  for (const m of C.moguls) for (let i = 0; i * MOG.ds + m.s0 < m.s1 - 2; i++) { const sm = m.s0 + (i + 0.5) * MOG.ds; if (!inn(sm)) continue; const w = slopeAt(C, sm, {}).w; for (let b = -3; b <= 3; b++) { const q = (b - (i % 2) * 0.5) * MOG.dq; if (Math.abs(q) > w - 0.8) continue; const col = GUM[Math.floor(hsh(i + m.s0, b) * 6)], rings = [0.985, 0.88, 0.7, 0.42, 0], seg = 18, V = rings.map((r) => { const o = []; for (let a = 0; a < seg; a++) { const t = a / seg * TAU; o.push(P(sm + Math.cos(t) * r * MOG.ds / 2 * 0.98, q + Math.sin(t) * r * MOG.dq / 2, r > 0.97 ? -0.12 : MOG.h * (1 - r * r) ** 0.95 + 0.02)); } return o; }); g.pid++; for (let r = 0; r < 4; r++) for (let a = 0; a < seg; a++) { const n = (a + 1) % seg, c = mixRgb(col, [1, 1, 1], 0.04 + r * 0.07 + hsh(a * 3 + r * 7, b + i) * 0.13); r === 3 ? g.tri(V[3][n], V[3][a], V[4][0], c) : g.quad(V[r][n], V[r][a], V[r + 1][a], V[r + 1][n], c); } } }
  // the edges: striped marker poles, closer together on the outside of a bend
  for (let i = Math.ceil(s0 / 12); i * 12 < s1; i++) { const s = i * 12; if (s < 16 || s > C.L - 60) continue; const c = slopeAt(C, s, {}); if (c.pipe > 0.05) continue; const out = Math.sign(c.k) || 1; for (const sd of [-1, 1]) { if (i % 2 && !(Math.abs(c.k) > 0.009 && sd === out)) continue; const q = sd * (c.w + 1.1), a = P(s, q, -0.4); for (let j = 0; j < 5; j++) pole(g, a[0], a[1] + j * 0.48, a[2], a[0], a[1] + (j + 1) * 0.48, a[2], 0.085, 0.085, 6, j % 2 ? '#ffffff' : D.col, { jitter: 0, bevel: 0 }); gl.sphere(a[0], a[1] + 2.5, a[2], 0.17, D.col, { detail: 1, ...GL }); } }
  // the canyon: icicles along the top, a few standing up at the foot of the walls
  for (let s = Math.ceil(s0 / 5) * 5; s < s1; s += 5) { const c = slopeAt(C, s, {}); if (c.can < 0.8) continue; for (const sd of [-1, 1]) { const q = sd * (c.w + 4.6 + hsh(s, sd) * 1.5), o = across(c, q, [0, 0]), x = c.x - Math.cos(c.yaw) * o[0], z = c.z + Math.sin(c.yaw) * o[0], y = snowY(C, c, s, q, T.bareAt(x, z)), l = 1.4 + hsh(s, sd + 4) * 2.4; g.cyl(x, y - 0.5, z, 0, 0.55 + l * 0.14, l + 0.5, 6, hsh(s, 7) > 0.6 ? PAL.snow : PAL.iceLight, { jitter: 0.05 }); if (hsh(s, sd + 9) > 0.5) { const b = P(s + 2, sd * (c.w + 2.1), -0.6); g.cyl(b[0], b[1], b[2], 0, 0.7, 2.6 + hsh(s, 2) * 2.4, 6, hsh(s, 5) > 0.5 ? PAL.iceLight : PAL.ice, { jitter: 0.06 }); } } }
  // lamps along the half-pipe, a line of little lights over the chasms
  for (let s = Math.ceil(s0 / 24) * 24; s < s1; s += 24) { const c = slopeAt(C, s, {}); if (c.pipe < 0.9) continue; for (const sd of [-1, 1]) { const a = P(s, sd * (PIPE_LIP + 2.6), -0.4); stripedPoleAt(g, a, 4.4); gl.sphere(a[0], a[1] + 4.75, a[2], 0.36, '#ffe7ad', { detail: 1, ...GL }); g.cone(a[0], a[1] + 4.95, a[2], 0.5, 0.3, 8, '#39415a', J0); } }
  return { g, gl };
}
const stripedPoleAt = (g, a, h) => { const n = 9; for (let j = 0; j < n; j++) pole(g, a[0], a[1] + h * j / n, a[2], a[0], a[1] + h * (j + 1) / n, a[2], 0.09, 0.09, 6, j % 2 ? '#ffffff' : '#ff3350', { jitter: 0, bevel: 0 }); };

// ================================================================== pines: where they stand
export function pineSpots(T) {
  const R = rng(4412), out = [], S = 9; for (let x = EAST.x0 + 14; x < 1150; x += S) for (let z = EAST.z0 + 60; z < EAST.z1 - 60; z += S) {
    const px = x + (R() - 0.5) * S * 0.95, pz = z + (R() - 0.5) * S * 0.95, a = R(), sc = 0.75 + R() * 0.75, d = offPiste(px, pz); if (d < 4.5 || d > 190 || Math.hypot(px - TOP.x, pz - TOP.z) < TOP.r + 9) continue; if (a > (d < 26 ? 0.62 : d < 70 ? 0.34 : 0.17) * (0.75 + 0.5 * noise2(px * 0.02, pz * 0.02, 305))) continue; if (px < 178 && pz > -112 && pz < 26) continue; if (Math.abs(pz - lerp(LIFT.a[1], LIFT.b[1], (px - LIFT.a[0]) / (LIFT.b[0] - LIFT.a[0]))) < 6.5) continue; // (the run-outs, and under the lift)
    const y = T.bareAt(px, pz), sl = Math.hypot(T.bareAt(px + 3, pz) - y, T.bareAt(px, pz + 3) - y) / 3; if (sl > 0.8 || y > 214) continue; let under = false; for (const id of SLOPE_IDS) { const C = getSlope(id); if (d < 14 && C.pipes.some((q) => { for (let s = q.s0; s < q.s1; s += 6) { const c = slopeAt(C, s); if (Math.hypot(c.x - px, c.z - pz) < 21) return true; } return false; })) under = true; } if (under) continue; out.push([px, y - 0.35, pz, sc, R() * TAU, 0.86 + R() * 0.26]);
  } return out;
}
export const pineMid = () => { const g = new GB(); g.cyl(0, -0.2, 0, 0.16, 0.24, 1.0, 5, C.woodDark, J0); const T = [[1.75, 0.5, 2.0], [1.4, 1.6, 1.9], [1.0, 2.8, 1.75], [0.6, 3.9, 1.5]]; for (const [r, y, h] of T) { g.cone(0, y, 0, r, h, 8, C.pine, { jitter: 0.07 }); g.cone(0, y + h * 0.36, 0, r * 0.72, h * 0.72, 8, C.snow, { jitter: 0.03, a0: 0.4 }); } return g; };
export const pineFar = () => { const g = new GB(); g.lathe(0, 0.3, 0, [[1.75, 0], [0, 5.2]], 5, C.pine, { jitter: 0.05 }); g.lathe(0, 2.9, 0, [[0.95, 0.05], [0, 2.75]], 5, C.snow, { jitter: 0 }); return g; };
export const pineClump = () => { const g = new GB(); for (const [x, z, s] of [[0, 0, 1], [6, 3.5, 0.8], [-4.5, 6, 0.9], [1.5, -7, 0.85]]) g.lathe(x, 0, z, [[2.0 * s, 0], [0, 6.2 * s]], 4, '#6f97a0', { jitter: 0.08 }); return g; };

// ================================================================== little things
export function sweet() { const g = new GB(), n = 12; for (const f of [1, -1]) for (let i = 0; i < n; i++) { const a = i / n * TAU, b = (i + 1) / n * TAU, tw = 0.5, r = 0.36, c = hexToRgb(Math.floor(i / 2) % 2 ? '#ffffff' : '#ff2f52'), m = [Math.cos(a + tw) * r * 0.5, Math.sin(a + tw) * r * 0.5, f * 0.1], M = [Math.cos(b + tw) * r * 0.5, Math.sin(b + tw) * r * 0.5, f * 0.1], A = [Math.cos(a) * r, Math.sin(a) * r, f * 0.05], B = [Math.cos(b) * r, Math.sin(b) * r, f * 0.05]; f > 0 ? (g.tri([0, 0, 0.13], m, M, c), g.quad(m, A, B, M, c)) : (g.tri([0, 0, -0.13], M, m, c), g.quad(M, B, A, m, c)); if (f > 0) { const Z = [B[0], B[1], -0.05], Y = [A[0], A[1], -0.05]; g.quad(A, Y, Z, B, c); } } return g; }
const GLYPH = { // letters as bent strips, in a box 1.2 wide and 1.7 high
  S: [[0.5, 1.45], [0.2, 1.68], [-0.25, 1.62], [-0.5, 1.3], [-0.3, 0.98], [0.3, 0.76], [0.5, 0.42], [0.26, 0.08], [-0.2, 0.02], [-0.5, 0.26]], N: [[-0.48, 0], [-0.48, 1.7], [0.48, 0], [0.48, 1.7]], O: [[0, 1.7], [-0.4, 1.5], [-0.54, 0.85], [-0.4, 0.2], [0, 0], [0.4, 0.2], [0.54, 0.85], [0.4, 1.5], [0, 1.7]], W: [[-0.66, 1.7], [-0.36, 0], [0, 1.15], [0.36, 0], [0.66, 1.7]],
};
export function letterGeo(ch) { const g = new GB(), P = GLYPH[ch]; for (const [r, c, z] of [[0.2, '#ffffff', 0], [0.145, '#ff3358', 0.1]]) for (const d of z ? [z, -z] : [0]) for (let i = 0; i < P.length - 1; i++) { pole(g, P[i][0], P[i][1] - 0.85, d, P[i + 1][0], P[i + 1][1] - 0.85, d, r, r, 7, c, { e: EMIT.GLOW, jitter: 0, bevel: 0 }); g.sphere(P[i + 1][0], P[i + 1][1] - 0.85, d, r, c, { detail: 1, ...GL }); if (!i) g.sphere(P[0][0], P[0][1] - 0.85, d, r, c, { detail: 1, ...GL }); } return g; }
export function gatePole() { const g = new GB(); g.cyl(0, -0.3, 0, 0.05, 0.06, 2.3, 6, '#ffffff', J0); g.box(0, 1.0, 0, 0.72, 0.8, 0.05, '#ffffff', J0); g.sphere(0, 2.02, 0, 0.09, '#ffffff', { detail: 1, ...GL }); return g; }
export function littleMan() { const g = new GB(); g.sphere(0, 0.36, 0, 0.46, C.snow, { detail: 1, jitter: 0.02 }); g.sphere(0, 0.98, 0, 0.32, C.snow, { detail: 1, jitter: 0.02 }); g.cone(0, 0, 0, 0.0001, 0.0001, 3, C.snow, J0); g.pushT(0, 0.98, -0.28, 0, -PI / 2); g.cone(0, 0, 0, 0.06, 0.3, 6, '#ff8a3d', J0); g.pop(); for (const s of [-1, 1]) { g.sphere(s * 0.11, 1.08, -0.27, 0.04, '#23273a', { detail: 1, jitter: 0 }); pole(g, s * 0.36, 0.52, 0, s * 0.78, 0.86, 0, 0.03, 0.02, 4, C.woodDark, J0); } g.torus(0, 0.74, 0, 0.27, 0.075, 10, 5, C.red, J0); g.cyl(0, 1.22, 0, 0.2, 0.23, 0.12, 9, '#4db8ff', J0); g.sphere(0, 1.4, 0, 0.19, '#4db8ff', { detail: 1, jitter: 0 }); g.sphere(0, 1.6, 0, 0.08, '#ffffff', { detail: 1, jitter: 0 }); return g; }

// boards and skis. A design is a base colour, an edge and a picture made of stripes.
export const RIDE_LOOKS = {
  '': ['#e8394f', '#ffffff', ['#ffffff', '#ffd23c']], ride_peppermint: ['#ffffff', '#ff2f52', ['#ff2f52', '#ff2f52', '#ff2f52', '#ff2f52']], ride_aurora: ['#1c3f7a', '#6affc8', ['#3dffb0', '#46d0ff', '#a26bff']], ride_cocoa: ['#6b3a20', '#f3dcc0', ['#fff3df', '#a8683e', '#fff3df']],
  ride_comet: ['#191d3d', '#ffd23c', ['#ffd23c', '#ff8a3d', '#ff4d63']], ride_humbug: ['#4a3560', '#fff3df', ['#fff3df', '#fff3df', '#fff3df']], ride_gold: ['#ffc93c', '#fff6d6', ['#fff6d6', '#e8952a', '#fff6d6']], ride_zigzag: ['#22b8a4', '#ffe04d', ['#ffe04d', '#ff5f8f', '#ffe04d']],
  ride_ginger: ['#b8652c', '#fff4e2', ['#fff4e2', '#ff5d7a', '#5fd68a', '#fff4e2']], ride_toymaker: ['#177a78', '#ffcf4a', ['#ffcf4a', '#e8364f', '#ffcf4a']], // (the Family Pack's)
};
const plank = (g, L, w, look, t, x0 = 0) => { // a plank along z with turned-up ends, a coloured edge and a picture on top
  const [base, edge, pic] = look, n = 14, b = hexToRgb(base), e = hexToRgb(edge), rows = []; for (let i = 0; i <= n; i++) { const u = i / n * 2 - 1, a = Math.abs(u), z = u * L / 2, r = w / 2 * (a > 0.8 ? Math.sqrt(Math.max(0.02, 1 - ((a - 0.8) / 0.2) ** 2)) : 1 - 0.14 * (1 - (a / 0.8) ** 2)), y = 0.02 + (a > 0.74 ? ((a - 0.74) / 0.26) ** 2 * 0.13 * (L > 1.6 ? 1.3 : 1) : 0); rows.push([z, r, y]); }
  g.pid++; for (let i = 0; i < n; i++) { const [z0, r0, y0] = rows[i], [z1, r1, y1] = rows[i + 1], A = (x, y, z) => [x + x0, y, z], k = (i + 0.5) / n; let c = b; pic.forEach((q, j) => { const m = 0.16 + (j + 0.5) * 0.68 / pic.length; if (Math.abs(k - m) < 0.045) c = hexToRgb(q); }); if (k < 0.09 || k > 0.91) c = e; g.quad(A(-r0, y0 + t, z0), A(-r1, y1 + t, z1), A(r1, y1 + t, z1), A(r0, y0 + t, z0), c); g.quad(A(-r0, y0, z0), A(r0, y0, z0), A(r1, y1, z1), A(-r1, y1, z1), shade(b, 0.7)); for (const s of [1, -1]) { const p = [A(s * r0, y0, z0), A(s * r0, y0 + t, z0), A(s * r1, y1 + t, z1), A(s * r1, y1, z1)]; s > 0 ? g.quad(p[0], p[1], p[2], p[3], e) : g.quad(p[3], p[2], p[1], p[0], e); } }
};
export function buildBoard(id) { const g = new GB(); plank(g, 1.72, 0.44, RIDE_LOOKS[id] || RIDE_LOOKS[''], 0.045); for (const z of [-0.34, 0.34]) { g.box(0, 0.06, z, 0.34, 0.05, 0.16, '#39415a', J0); g.box(0, 0.1, z, 0.3, 0.07, 0.1, '#5a6585', J0); } return g; }
export function buildSki(id) { const g = new GB(); plank(g, 1.95, 0.17, RIDE_LOOKS[id] || RIDE_LOOKS[''], 0.04); g.box(0, 0.05, -0.02, 0.14, 0.06, 0.42, '#39415a', J0); return g; }
export function buildPole() { const g = new GB(); g.cyl(0, -0.95, 0, 0.018, 0.012, 1.08, 5, '#dfe7f5', J0); g.cyl(0, 0.04, 0, 0.034, 0.03, 0.17, 6, '#39415a', J0); g.cyl(0, -0.86, 0, 0.075, 0.075, 0.02, 7, '#ff4d63', J0); return g; }

// a gondola: a big sugared gumdrop with a rail round it, hanging from an arm (its origin is on the cable)
const CAB = LIFT.cab;
export function gondola(col = '#ff6b9d', far) { // far: a plain one for a long way off
  const g = new GB(), s = far ? 7 : 20; if (far) { g.box(0, -1.05, 0, 0.14, 1.2, 0.14, '#39415a', J0); g.lathe(0, -CAB, 0, [[0, 0.0], [1.2, 0.05], [1.3, 0.95]], s, col, J0); for (let i = 0; i < 2; i++) g.box(i ? 1.05 : -1.05, -CAB + 0.95, 0, 0.09, 1.4, 0.09, '#fff3df', J0); g.lathe(0, -1.8, 0, [[1.34, 0], [0.7, 0.8], [0, 0.96]], s, col, J0); return g; }
  g.cyl(0, -0.16, 0, 0.09, 0.09, 0.4, 6, '#39415a', J0); g.box(0, 0.12, 0, 0.2, 0.18, 0.7, '#39415a', J0); pole(g, 0, -0.1, 0, 0, -1.05, 0, 0.07, 0.07, 6, '#39415a', J0);
  g.lathe(0, -CAB, 0, [[0, 0.0], [1.0, 0.0], [1.22, 0.12], [1.3, 0.42], [1.28, 0.95], [1.18, 0.95], [1.17, 0.16], [0, 0.12]], s, col, { jitter: 0.03 }); g.torus(0, -CAB + 0.97, 0, 1.23, 0.075, s, 6, '#fff3df', J0);
  for (let i = 0; i < 4; i++) { const a = i * PI / 2 + PI / 4; pole(g, Math.sin(a) * 1.2, -CAB + 0.95, Math.cos(a) * 1.2, Math.sin(a) * 1.02, -1.72, Math.cos(a) * 1.02, 0.045, 0.045, 6, '#fff3df', J0); }
  g.lathe(0, -1.8, 0, [[1.3, 0], [1.34, 0.12], [1.12, 0.5], [0.7, 0.8], [0, 0.93]], s, col, { jitter: 0.03 }); g.lathe(0, -1.8, 0, [[1.3, 0.001], [0, 0.0]], s, '#ffd9e6', J0); g.lathe(0, -1.74, 0, [[1.06, 0.56], [0.62, 0.86], [0, 0.98]], s, C.snow, { jitter: 0.01 });
  for (let i = 0; i < 30; i++) { const a = hsh(i, 2) * TAU, y = hsh(i, 5); g.box(Math.sin(a) * 1.3, -CAB + 0.25 + y * 0.6, Math.cos(a) * 1.3, 0.06, 0.06, 0.06, '#ffffff', J0); } return g;
}
export function pylon(h) { const g = new GB(); g.cyl(0, -3, 0, 0.3, 0.46, h + 3, 9, '#5a6585', { jitter: 0.02 }); g.box(0, h - 0.3, 0, 5.0, 0.34, 0.5, '#ffc93c', { jitter: 0.02 }); for (const s of [-1, 1]) { g.box(s * 2.2, h - 0.02, 0, 0.3, 0.2, 2.2, '#39415a', J0); for (const z of [-0.8, 0, 0.8]) { g.pushT(s * 2.2, h + 0.1, z, 0, 0, PI / 2); g.cyl(0, -0.12, 0, 0.17, 0.17, 0.24, 8, '#39415a', J0); g.pop(); } } g.box(0, h + 0.04, 0, 3.6, 0.16, 0.6, C.snow, { round: 0.4, jitter: 0 }); return g; }

// ================================================================== the square at the top
export function summitSet(cs) { // cs: the four gates [x, z, yaw, id], relative to the middle
  const g = new GB(), gl = new GB(), R = TOP.r, n = 72;
  // a low wall of snow all round, with four ways out
  for (let i = 0; i < n; i++) { const a = i / n * TAU, x = Math.sin(a) * (R + 0.3), z = Math.cos(a) * (R + 0.3); if (cs.some(([cx, cz]) => Math.hypot(cx - x, cz - z) < 6.6)) continue; g.pushT(x, -0.5, z, a + PI / 2); g.box(0, 0, 0, 0.9, 1.35 + (i % 2) * 0.12, 2.5, C.snow, { round: 0.42, jitter: 0.02 }); g.pop(); if (i % 6 === 0) { const h = 2.6; g.cyl(x, 0.6, z, 0.05, 0.05, h, 6, '#e9eef8', J0); gl.sphere(x, h + 0.7, z, 0.13, ['#ff4d63', '#ffd23c', '#4db8ff', '#7ad04a'][(i / 6) % 4], { detail: 1, ...GL }); } }
  for (const [x, z, yaw, id] of cs) { // a start gate: a gingerbread hut with a roof of icing, you go out through it
    const D = SLOPES[id]; g.pushT(x, 0, z, yaw); const W = 5.4, H = 3.7;
    for (const s of [-1, 1]) { stripedPole(g, s * W, -0.4, -0.6, 0.24, H + 0.4, D.col, C.white, 0.5); stripedPole(g, s * W, -0.4, 1.6, 0.24, H + 0.4, D.col, C.white, 0.5); g.box(s * W, -0.3, 0.5, 0.36, 1.35, 2.0, '#b87444', { jitter: 0.03 }); g.box(s * W, 1.02, 0.5, 0.5, 0.14, 2.2, C.snow, { round: 0.4, jitter: 0 }); }
    g.box(0, H - 0.1, 0.5, W * 2 + 1.4, 0.3, 3.0, '#a5623a', { jitter: 0.02 }); g.box(0, H + 0.18, 0.5, W * 2 + 1.6, 0.36, 3.2, C.snow, { round: 0.42, jitter: 0 }); g.box(0, H + 0.4, -0.5, W * 1.5, 1.5, 0.22, D.col, { jitter: 0.01 }); g.box(0, H + 1.88, -0.5, W * 1.56, 0.22, 0.42, C.snow, { round: 0.42, jitter: 0 });
    for (let i = 0; i < 12; i++) gl.sphere(x + Math.cos(yaw) * (-W + i * W * 2 / 11) + Math.sin(yaw) * -1.06, H + 0.1, z - Math.sin(yaw) * (-W + i * W * 2 / 11) + Math.cos(yaw) * -1.06, 0.13, i % 2 ? '#ffffff' : D.col, { detail: 1, ...GL });
    g.box(0, -0.3, 1.9, W * 1.8, 0.33, 0.3, '#2f9be0', J0); g.pop();
  }
  // a tall flagpole to one side with a star on top, a round bench of snow, and strings of lights (clear of the gondolas)
  const [fx, fz] = [SQUARE.pole[0] - TOP.x, SQUARE.pole[1] - TOP.z]; g.cyl(fx, -0.5, fz, 0.12, 0.2, 9.5, 8, '#e9eef8', J0); for (let i = 0; i < 5; i++) { gl.pushT(fx, 9.25, fz, 0, 0, i * TAU / 5); gl.box(0, 0, 0, 0.34, 0.75, 0.16, '#ffd23c', { taper: 0.9, ...GL }); gl.pop(); } gl.sphere(fx, 9.25, fz, 0.3, '#ffd23c', { detail: 1, ...GL }); g.torus(fx, 0.05, fz, 1.5, 0.42, 20, 7, C.snow, { jitter: 0.02 });
  for (const an of [-0.62, 0.0, 0.62, 1.3]) { const ex = Math.sin(an) * R, ez = Math.cos(an) * R, at = (u) => [lerp(fx, ex, u), lerp(8.7, 3.2, u) - Math.sin(u * PI) * 0.9, lerp(fz, ez, u)]; g.cyl(ex, 0.4, ez, 0.05, 0.06, 2.9, 6, '#e9eef8', J0); let p = null; for (let i = 0; i <= 10; i++) { const q = at(i / 10); if (p) cord(g, ...p, ...q, 0.02, '#39415a'); if (i && i < 10) gl.sphere(q[0], q[1] - 0.13, q[2], 0.12, ['#ff4d63', '#ffd23c', '#4db8ff', '#7ad04a', '#ff94c9'][i % 5], { detail: 1, ...GL }); p = q; } }
  return { g, gl };
}
