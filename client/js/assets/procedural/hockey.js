// Waddle Gardens (v0.49): the hockey rink on Aurora Lake's south bay. Boards of packed snow with a painted rail, two goals
// that are half an igloo each, the teams' benches, lamp posts with strings of lights, the painted lines; and the things that
// move (HockeyView): the puck, sticks, the Waddle Gang's skaters and goalies. Sizes come from shared/world/aurora.js (RINK)
// and shared/world/hockey.js (GOAL).
import { C } from '../palette.js';
import { EMIT, GQ } from '../../engine/geometry.js';
import { RINK } from '../../../../shared/world/aurora.js';
import { GOAL, GATE } from '../../../../shared/world/hockey.js';
import { lightsAlong, stripedPole } from './props.js';
import { hsh } from './rocks.js';
import { hexToRgb } from '../../engine/math3d.js';

const HX = new Map(), rgb = (c) => { if (typeof c !== 'string') return c; let v = HX.get(c); if (!v) HX.set(c, (v = hexToRgb(c))); return v; }, Q = (g, a, b, c, d, col) => g.quad(a, b, c, d, rgb(col)), T3 = (g, a, b, c, col) => g.tri(a, b, c, rgb(col));
const TAU = Math.PI * 2; export const TEAM_COL = { peppermint: ['#e8364f', '#ffffff', '#b8263c'], frost: ['#2f86e8', '#d9f6ff', '#1f5fb4'] };
// round the edge of the ice, corners rounded: points every so often, [x, z, which way is out (x, z)]
export function rinkEdge(step = 1.1, grow = 0) {
  const out = [], { hw, hd, r } = RINK, W = hw - r, D = hd - r, q = r + grow, arc = q * Math.PI / 2, put = (x, z, a) => out.push([x + Math.sin(a) * q, z + Math.cos(a) * q, Math.sin(a), Math.cos(a)]);
  const side = (x0, z0, x1, z1, a) => { const n = Math.round(Math.hypot(x1 - x0, z1 - z0) / step); for (let i = 0; i < n; i++) put(x0 + (x1 - x0) * i / n, z0 + (z1 - z0) * i / n, a); }, bend = (x, z, a0) => { const n = Math.round(arc / step); for (let i = 0; i < n; i++) put(x, z, a0 + (i / n) * Math.PI / 2); };
  side(-W, D, W, D, 0); bend(W, D, 0); side(W, D, W, -D, Math.PI / 2); bend(W, -D, Math.PI / 2); side(W, -D, -W, -D, Math.PI); bend(-W, -D, Math.PI); side(-W, -D, -W, D, Math.PI * 1.5); bend(-W, D, Math.PI * 1.5); return out;
}
export function rinkBoards(L, p) {
  const g = L.main, E = rinkEdge(GQ.far ? 3.2 : GQ.bevel ? 1.0 : 2.0, 0.02), n = E.length, h = 0.86, sh = '#dfe9f8';
  const gap = (x, z) => (Math.abs(z) < GOAL.w / 2 + 0.15 && Math.abs(x) > RINK.hw - 0.3) || (z < 0 && Math.abs(x) < GATE / 2 && Math.abs(z) > RINK.hd - 0.3);
  for (let i = 0; i < n; i++) {
    const a = E[i], b = E[(i + 1) % n], mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2; if (gap(mx, mz)) continue;
    const I = (q, o, y) => [q[0] + q[2] * o, y, q[1] + q[3] * o], red = mx < 0, col = Math.abs(mx) < 1.2 ? C.white : red ? TEAM_COL.peppermint[0] : TEAM_COL.frost[0];
    // inside face, a painted rail along the top, and the snow heaped against the outside
    Q(g, I(b, 0, -0.35), I(a, 0, -0.35), I(a, 0, h - 0.16), I(b, 0, h - 0.16), sh); Q(g, I(b, -0.03, h - 0.18), I(a, -0.03, h - 0.18), I(a, -0.03, h - 0.02), I(b, -0.03, h - 0.02), col); Q(g, I(b, -0.03, h - 0.02), I(a, -0.03, h - 0.02), I(a, 0.3, h), I(b, 0.3, h), C.snow); Q(g, I(b, 0, h - 0.18), I(a, 0, h - 0.18), I(a, -0.03, h - 0.18), I(b, -0.03, h - 0.18), col);
    Q(g, I(b, 0.3, h), I(a, 0.3, h), I(a, 0.62, h * 0.5), I(b, 0.62, h * 0.5), C.snow); Q(g, I(b, 0.62, h * 0.5), I(a, 0.62, h * 0.5), I(a, 1.15, -0.12), I(b, 1.15, -0.12), C.snowShade);
    for (const [q, o] of [[a, b], [b, a]]) { const s = q === a ? -1 : 1, ex = q[0] + (q[0] - o[0]) * 0.55, ez = q[1] + (q[1] - o[1]) * 0.55; if (!gap(ex, ez)) continue; const P = [I(q, 0, -0.35), I(q, -0.03, h - 0.02), I(q, 0.3, h), I(q, 0.62, h * 0.5), I(q, 1.15, -0.12)]; for (let k = 1; k < 4; k++) s < 0 ? T3(g, P[0], P[k], P[k + 1], C.snowShade) : T3(g, P[0], P[k + 1], P[k], C.snowShade); }
  }
  // two gate posts of candy, a lamp post at each corner and lights from post to post
  for (const s of [-1, 1]) { stripedPole(g, s * (GATE / 2 + 0.25), -0.3, -RINK.hd - 0.25, 0.13, 2.3, s < 0 ? TEAM_COL.peppermint[0] : TEAM_COL.frost[0], C.white, 0.3); g.sphere(s * (GATE / 2 + 0.25), 2.12, -RINK.hd - 0.25, 0.22, C.snow, { detail: 1, jitter: 0 }); }
  const P = [[-RINK.hw + 2.2, -RINK.hd - 0.7], [0, -RINK.hd - 3.4], [RINK.hw - 2.2, -RINK.hd - 0.7], [RINK.hw - 2.2, RINK.hd + 0.7], [0, RINK.hd + 1.5], [-RINK.hw + 2.2, RINK.hd + 0.7]].filter((_, i) => i !== 1 && i !== 4), top = 5.4;
  for (const [x, z] of P) { g.cyl(x, -0.3, z, 0.09, 0.13, top + 0.3, 8, '#3d5a99', { jitter: 0 }); g.sphere(x, top + 0.05, z, 0.2, '#fff2c4', { detail: 1, e: EMIT.GLOW, jitter: 0 }); g.sphere(x, 0, z, 0.42, C.snow, { detail: 1, sy: 0.7, jitter: 0.02 }); }
  for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; lightsAlong(g, a[0], top - 0.12, a[1], b[0], top - 0.12, b[1], GQ.far ? 2.4 : 1.15, 0.9, 0.1); }
}
// the lines painted on the ice: one flat sheet a few centimetres up
export function rinkLines(L, p) {
  const g = L.main, y = 0.055, red = '#ef6b7d', blue = '#5da4ee', up = (a, b, c, d, col) => Q(g, a, b, c, d, col), bar = (x0, x1, z0, z1, col) => up([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], col), wide = (x) => { const W = RINK.hw - RINK.r, d = Math.abs(x) - W; return d <= 0 ? RINK.hd : RINK.hd - RINK.r + Math.sqrt(Math.max(0, RINK.r ** 2 - d * d)); };
  const ring = (x, z, r, w, col, a0 = 0, a1 = TAU) => { const n = Math.round((GQ.far ? 14 : GQ.bevel ? 40 : 22) * (a1 - a0) / TAU); for (let i = 0; i < n; i++) { const a = a0 + (a1 - a0) * i / n, b = a0 + (a1 - a0) * (i + 1) / n, q = (t, k) => [x + Math.sin(t) * k, y, z + Math.cos(t) * k]; up(q(a, r), q(b, r), q(b, r - w), q(a, r - w), col); } };
  const c = wide(0) - 0.1; bar(-0.16, 0.16, 3.2, c, red); bar(-0.16, 0.16, -c, -3.2, red); ring(0, 0, 3.2, 0.22, red); ring(0, 0, 0.42, 0.42, red);
  for (const s of [-1, 1]) { const x = s * 7.2, w = wide(x) - 0.1, gx = s * (RINK.hw - 0.6), col = s < 0 ? red : blue; bar(x - 0.16, x + 0.16, -w, w, blue); for (const z of [-5.6, 5.6]) { ring(s * 12.6, z, 2.0, 0.16, col); ring(s * 12.6, z, 0.3, 0.3, col); } ring(gx, 0, 3.0, 0.18, col, s < 0 ? 0 : Math.PI, s < 0 ? Math.PI : TAU); bar(gx - 0.08, gx + 0.08, -GOAL.w / 2, GOAL.w / 2, col); }
}
// a goal: half an igloo, its mouth towards the ice (+z), with a net of icing across the back and a lamp on top
export function rinkGoal(L, p) {
  const g = L.main, [a, b, dk] = TEAM_COL[p.team], w = GOAL.w / 2, h = GOAL.h, d = GOAL.d, N = GQ.bevel ? 12 : 8, M = 5, R = (t, k) => { const e = k / M * Math.PI / 2, q = Math.cos(e) ** 0.7; return [Math.sin(t) * (w + 0.55) * q, Math.max(-0.3, Math.cos(t) * (h + 0.5) * q), -Math.sin(e) * (d + 0.5)]; };
  for (let i = 0; i < N; i++) for (let k = 0; k < M; k++) { const t0 = (i / N - 0.5) * Math.PI * 1.08, t1 = ((i + 1) / N - 0.5) * Math.PI * 1.08, A = R(t0, k), B = R(t1, k), D = R(t1, k + 1), E = R(t0, k + 1), c = (i + k) % 2 ? C.snow : '#e3ecf9'; Q(g, A, B, D, E, c); }
  // the mouth: a fat striped arch, and the dark inside with its net
  const seg = GQ.bevel ? 16 : 10; for (let i = 0; i < seg; i++) { const t0 = (i / seg - 0.5) * Math.PI, t1 = ((i + 1) / seg - 0.5) * Math.PI, c = i % 2 ? a : b, q = (t, o, z) => [Math.sin(t) * (w + o), Math.max(-0.3, Math.cos(t) * (h + o)) - (Math.abs(t) > 1.55 ? 0.2 : 0), z]; Q(g, q(t0, 0, 0.18), q(t1, 0, 0.18), q(t1, 0.62, 0.18), q(t0, 0.62, 0.18), c); Q(g, q(t0, 0.62, 0.18), q(t1, 0.62, 0.18), q(t1, 0.62, -0.2), q(t0, 0.62, -0.2), c); Q(g, q(t1, 0, 0.18), q(t0, 0, 0.18), q(t0, 0, -0.3), q(t1, 0, -0.3), dk); const n = 3; for (let k = 0; k < n; k++) { const f = (j) => 1 - (j / n) ** 2 * 0.55, za = -0.3 - (d - 0.4) * k / n, zb = -0.3 - (d - 0.4) * (k + 1) / n, I = (t, j, z) => [Math.sin(t) * w * f(j), Math.max(-0.1, Math.cos(t) * h * f(j)), z]; Q(g, I(t1, k, za), I(t0, k, za), I(t0, k + 1, zb), I(t1, k + 1, zb), k ? '#3a5a92' : '#5478b4', 0); } T3(g, [0, -0.1, -d + 0.1], [Math.sin(t1) * w * 0.45, Math.max(-0.1, Math.cos(t1) * h * 0.45), -d + 0.1], [Math.sin(t0) * w * 0.45, Math.max(-0.1, Math.cos(t0) * h * 0.45), -d + 0.1], '#2c4678'); }
  if (!GQ.far) { for (let i = -4; i <= 4; i++) { const x = i * w / 5, y = h * Math.sqrt(Math.max(0, 1 - (x / w) ** 2)) * 0.86; g.box(x * 0.86, -0.08, -d * 0.62, 0.035, y, 0.035, '#dfeaff', { jitter: 0, bevel: 0 }); } for (let k = 1; k < 5; k++) { const y = k * h / 5, q = w * Math.sqrt(1 - (y / h) ** 2) * 0.86; g.box(0, y * 0.9, -d * 0.62, q * 2, 0.035, 0.035, '#dfeaff', { jitter: 0, bevel: 0 }); } }
  g.cyl(0, h + 0.55, 0, 0.22, 0.3, 0.16, 10, C.iron, { jitter: 0 }); g.sphere(0, h + 0.78, 0, 0.2, p.team === 'frost' ? '#7fd0ff' : '#ff7d8f', { detail: 1, jitter: 0 });
  for (const s of [-1, 1]) { g.sphere(s * (w + 0.5), -0.1, 0.05, 0.55, C.snow, { detail: 1, sy: 0.6, jitter: 0.02 }); g.sphere(s * (w + 0.35), -0.1, -0.9, 0.7, C.snow, { detail: 1, sy: 0.6, jitter: 0.02 }); }
}
// a team's bench: a striped awning, their colours, a rack of sticks. Walk up to it to play for them
export function rinkBench(L, p) {
  const g = L.main, [a, b, dk] = TEAM_COL[p.team]; g.box(0, -0.25, -0.1, 4.0, 0.3, 1.5, C.woodDark, { jitter: 0.02 }); g.box(0, 0.44, -0.35, 3.5, 0.1, 0.5, C.woodLight, { jitter: 0.02 }); for (const x of [-1.5, 0, 1.5]) g.box(x, 0, -0.35, 0.12, 0.46, 0.42, C.wood, { jitter: 0.02 });
  g.box(0, 0, -0.78, 3.9, 1.3, 0.1, C.wood, { jitter: 0.02 }); for (const s of [-1, 1]) for (const z of [-0.78, 0.5]) g.cyl(s * 1.88, -0.1, z, 0.06, 0.06, z < 0 ? 2.55 : 2.2, 6, dk, { jitter: 0 });
  const n = 10; for (let i = 0; i < n; i++) { const x0 = -2.05 + i * 0.41, x1 = x0 + 0.41, c = i % 2 ? b : a; Q(g, [x0, 2.12, 0.72], [x1, 2.12, 0.72], [x1, 2.5, -0.92], [x0, 2.5, -0.92], c); Q(g, [x0, 2.42, -0.92], [x1, 2.42, -0.92], [x1, 2.04, 0.72], [x0, 2.04, 0.72], c); Q(g, [x0, 1.9, 0.73], [x1, 1.9, 0.73], [x1, 2.13, 0.72], [x0, 2.13, 0.72], c); Q(g, [x1, 1.9, 0.71], [x0, 1.9, 0.71], [x0, 2.13, 0.7], [x1, 2.13, 0.7], c); }
  for (const s of [-1, 1]) { Q(g, [s * 2.05, 2.04, s * 0.72], [s * 2.05, 2.42 - (s > 0 ? 0 : 0.0), s * -0.92], [s * 2.05, 2.5, s * -0.92], [s * 2.05, 2.12, s * 0.72], a); }
  g.sphere(0, 2.42, -0.4, 0.9, C.snow, { detail: 1, sx: 1.9, sy: 0.16, sz: 0.6, jitter: 0.02 });
  for (let i = 0; i < 3; i++) stick(g, 1.0 + i * 0.28, 1.28, -0.66, -0.12 + i * 0.03, i % 2 ? a : b); g.box(1.28, 1.1, -0.7, 0.9, 0.08, 0.08, C.woodDark, { jitter: 0 }); void hsh;
}
// a candy-cane hockey stick, its blade down, leaning a little (along: how far the shaft leans)
export function stick(g, x, y, z, lean, col) { g.pushT(x, y, z, 0, 0, lean); const n = 7, l = 1.18 / n; for (let i = 0; i < n; i++) g.cyl(0, -1.14 + i * l, 0, 0.034, 0.034, l, 6, i % 2 ? '#ffffff' : col, { jitter: 0, bevel: 0, caps: i === 0 || i === n - 1 }); g.box(0, -1.2, 0.14, 0.05, 0.12, 0.38, col, { jitter: 0 }); g.pop(); }
// the scoreboard's frame (the numbers are HockeyView's)
export function rinkScore(L, p) {
  const g = L.main; for (const s of [-1, 1]) { g.box(s * 2.5, -0.4, 0, 0.26, 4.9, 0.26, C.woodDark, { jitter: 0.03 }); g.sphere(s * 2.5, -0.05, 0, 0.5, C.snow, { detail: 1, sy: 0.6, jitter: 0.02 }); }
  g.box(0, 2.0, 0, 5.4, 2.4, 0.22, C.wood, { jitter: 0.03 }); g.box(0, 2.12, 0.12, 5.1, 2.15, 0.06, '#26324f', { jitter: 0 }); g.box(0, 4.4, 0, 5.7, 0.2, 0.5, C.snow, { jitter: 0.02 }); for (const s of [-1, 1]) { g.box(s * 1.72, 3.78, 0.16, 1.45, 0.3, 0.05, TEAM_COL[s < 0 ? 'peppermint' : 'frost'][0], { jitter: 0 }); } for (const x of [-2.2, -0.9, 0.5, 1.8]) g.sphere(x, 4.62, 0, 0.36, C.snow, { detail: 1, sy: 0.5, jitter: 0.02 });
}

// ---------------------------------------------------------------- what moves (HockeyView)
// a skater of the Waddle Gang: helmet, jersey and scarf in the team's colours, and little skates
export function skaterGeo(GB, team) { const g = new GB(); bird(g, team, false); return g; }
export function goalieGeo(GB, team) { const g = new GB(); bird(g, team, true); return g; }
function bird(g, team, keeper) {
  const dark = '#2b3350', white = '#f8fafd', beak = '#ffab3d', [a, b, dk] = TEAM_COL[team], o = { detail: 1, jitter: 0 };
  g.sphere(0, 0.44, 0, 0.32, (x, y) => (y > 0.32 || y < -0.62 ? dark : y > -0.12 && y < 0.1 ? b : a), { detail: 2, sx: keeper ? 1.16 : 0.97, sy: 1.26, sz: 0.94, jitter: 0 }); g.sphere(0, 0.3, 0.1, 0.24, white, { ...o, sx: keeper ? 1.1 : 0.9, sy: 0.85, sz: 0.95 });
  g.sphere(0, 0.93, 0.01, 0.235, dark, { detail: 2, jitter: 0 }); for (const s of [-1, 1]) { g.sphere(s * 0.085, 0.92, 0.1, 0.138, white, { ...o, sy: 1.05 }); g.sphere(s * 0.09, 0.945, 0.218, 0.036, '#161a2c', o); g.sphere(s * 0.09 + 0.012, 0.96, 0.248, 0.012, '#ffffff', { detail: 0, jitter: 0 }); g.sphere(s * 0.12, 0.05, 0.08, 0.1, beak, { detail: 0, sy: 0.45, sz: 1.4, jitter: 0 }); g.box(s * 0.12, -0.02, 0.08, 0.03, 0.05, 0.3, '#cfe0f2', { jitter: 0, bevel: 0 }); }
  g.pushT(0, 0.87, 0.2, 0, Math.PI / 2); g.cone(0, 0, 0, 0.055, 0.13, 6, beak, { jitter: 0 }); g.pop();
  // the helmet: a round shell with a stripe and a chin strap
  g.sphere(0, 1.0, -0.02, 0.262, (x, y) => (Math.abs(x) < 0.16 ? b : a), { detail: 2, sy: 0.86, jitter: 0, cut: 0.05 }); g.torus(0, 1.0, -0.02, 0.255, 0.028, 14, 4, dk, { jitter: 0 }); g.torus(0, 0.745, 0.01, 0.2, 0.055, 10, 4, b, { jitter: 0 });
  if (keeper) for (const s of [-1, 1]) { g.box(s * 0.17, 0.02, 0.26, 0.2, 0.42, 0.11, b, { jitter: 0 }); g.box(s * 0.17, 0.14, 0.32, 0.21, 0.06, 0.03, a, { jitter: 0, bevel: 0 }); g.box(s * 0.17, 0.28, 0.32, 0.21, 0.06, 0.03, a, { jitter: 0, bevel: 0 }); }
}
export function flipperGeo(GB) { const q = new GB(); q.sphere(0, -0.17, 0, 0.19, '#2b3350', { detail: 1, sx: 0.28, sz: 0.62, jitter: 0 }); return q; }
// a candy-cane stick: its handle at the origin, the blade a metre or so below and in front
export function stickGeo(GB, team) { const g = new GB(), a = TEAM_COL[team][0], n = 8, l = 1.02 / n; for (let i = 0; i < n; i++) g.cyl(0, 0.16 - (i + 1) * l, 0, 0.034, 0.034, l, 6, i % 2 ? '#ffffff' : a, { jitter: 0, bevel: 0, caps: i === 0 || i === n - 1 }); g.sphere(0, 0.17, 0, 0.045, '#ffffff', { detail: 0, jitter: 0 }); g.pushT(0, -0.86, 0, 0, 0.5); g.box(0, -0.06, 0.15, 0.05, 0.13, 0.4, a, { jitter: 0 }); g.box(0, -0.035, 0.22, 0.056, 0.05, 0.1, '#ffffff', { jitter: 0 }); g.pop(); return g; }
// the puck: a fat round of packed snow (one across), a bright ribbon round its middle so it shows up on the ice
export function puckGeo(GB) {
  const g = new GB(); g.cyl(0, 0.02, 0, 0.94, 0.98, 0.62, 18, '#f6f9fe', { jitter: 0.03 }); g.cyl(0, 0.2, 0, 1.0, 1.0, 0.26, 18, '#ff7a2f', { jitter: 0, bevel: 0 }); g.cyl(0, 0.6, 0, 0.7, 0.92, 0.1, 18, '#ffffff', { jitter: 0.02 }); for (let i = 0; i < 7; i++) { const a = i * 0.9; g.sphere(Math.sin(a) * (0.35 + hsh(i, 4) * 0.4), 0.68, Math.cos(a) * (0.35 + hsh(i, 4) * 0.4), 0.14 + hsh(i, 2) * 0.07, '#ffffff', { detail: 0, sy: 0.6, jitter: 0.02 }); } g.sphere(0, 0.7, 0, 0.26, '#ff7a2f', { detail: 1, sy: 0.35, jitter: 0 }); return g;
}
export function puckRing(GB) { const g = new GB(), n = 30; for (let i = 0; i < n; i++) { if (i % 5 === 4) continue; const a = i / n * TAU, b = (i + 1) / n * TAU, q = (t, r) => [Math.sin(t) * r, 0, Math.cos(t) * r]; g.quad(q(a, 1), q(b, 1), q(b, 0.8), q(a, 0.8), [1, 1, 1]); } return g; }
export function hatGeo(GB) { const g = new GB(); g.cyl(0, 0, 0, 0.27, 0.29, 0.13, 14, '#ffffff', { jitter: 0 }); g.sphere(0, 0.12, 0, 0.27, (x, y) => (y > 0.45 ? '#ffd23f' : '#e8364f'), { detail: 2, sy: 1.0, jitter: 0, cut: 0 }); g.sphere(0, 0.44, 0, 0.1, '#ffffff', { detail: 1, jitter: 0 }); return g; }
// the numbers on the scoreboard: seven strokes each, like the ones in a school hall
const SEG = ['1110111', '0010010', '1011101', '1011011', '0111010', '1101011', '1101111', '1010010', '1111111', '1111011'];
export function digits(g, a, b, left, gold) {
  const num = (n, x, y, s, col) => { const c = SEG[n] || SEG[0], z = 0.17, w = 0.36 * s, h = 0.36 * s, t = 0.09 * s, bar = (bx, by, sx, sy) => g.quad([bx - sx / 2, by - sy / 2, z], [bx + sx / 2, by - sy / 2, z], [bx + sx / 2, by + sy / 2, z], [bx - sx / 2, by + sy / 2, z], rgb(col), 0); if (+c[0]) bar(x, y + h, w, t); if (+c[1]) bar(x - w / 2, y + h / 2, t, h); if (+c[2]) bar(x + w / 2, y + h / 2, t, h); if (+c[3]) bar(x, y, w, t); if (+c[4]) bar(x - w / 2, y - h / 2, t, h); if (+c[5]) bar(x + w / 2, y - h / 2, t, h); if (+c[6]) bar(x, y - h, w, t); };
  const two = (n, x, col) => { if (n > 9) { num(Math.floor(n / 10), x - 0.42, 2.98, 1.35, col); num(n % 10, x + 0.32, 2.98, 1.35, col); } else num(n, x, 2.98, 1.6, col); }; two(a, -1.72, '#ff8c9a'); two(b, 1.72, '#8cc8ff');
  if (gold) { num(1, -0.02, 2.95, 1.1, '#ffd23f'); return; } const m = Math.floor(left / 60), s = Math.floor(left % 60); num(m, -0.5, 2.9, 0.85, '#ffd86a'); num(Math.floor(s / 10), 0.12, 2.9, 0.85, '#ffd86a'); num(s % 10, 0.58, 2.9, 0.85, '#ffd86a'); for (const y of [2.76, 3.04]) g.quad([-0.24, y, 0.17], [-0.16, y, 0.17], [-0.16, y + 0.09, 0.17], [-0.24, y + 0.09, 0.17], rgb('#ffd86a'), 0);
}
