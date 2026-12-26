// The Blue Halls as you see them (v0.43): floor and roof from the very grid you walk on (shared/world/caverns.js), in
// facets, like something chipped out of a glacier; frosted wherever you can stand, clear and deep blue where you can't.
import { C } from '../palette.js';
import { EMIT } from '../../engine/geometry.js';
import { Sheets, spike } from './whoosh.js';
import { hsh, ns } from './rocks.js';
import { HALLS, CAVE_UP, getCave, INSIDE, CAVE_LAMPS, CAMP_LOST, MOUTHS } from '../../../../shared/world/caverns.js';
import { hexToRgb } from '../../engine/math3d.js';
import { hbTent, hbCrates, hbFlag } from './humbug.js';

const TAU = Math.PI * 2, P = (...a) => a.map(hexToRgb), sm = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t;
// each hall's own blue: [low down, high up, the glow of its crystals]
export const HUE = [P('#5fb0e6', '#8fd2f4', '#bff0ff'), P('#5a9fe6', '#7fc6f6', '#a8ecff'), P('#7a86e0', '#a3b4f0', '#cbb0ff'), P('#6fb2d6', '#a8d2e6', '#ffd9a0'), P('#56b6c4', '#8fdcd8', '#a6ffe0'), P('#4f97dc', '#86d6fa', '#c0f4ff')];
export function hueAt(x, z, i) { // (one hall's colours run into the next one's)
  let w = 0; const o = [0, 0, 0]; for (const h of HALLS) { const d = Math.max(0.5, Math.hypot(x - h.x, z - h.z) - h.r * 0.7), k = 1 / (d * d); w += k; for (let j = 0; j < 3; j++) o[j] += HUE[h.col][i][j] * k; } return o.map((v) => v / w);
}
const Y0 = (x, z) => { const h = HALLS.reduce((b, q) => { const d = Math.hypot(x - q.x, z - q.z) - q.r; return d < b[0] ? [d, q] : b; }, [1e9, null])[1]; return h.y; };

// the floor (roof: 0) or the roof (1). fine: how many times each metre is split
export function shell(roof) {
  const K = getCave(), N = K.nx, M = K.nz, A = roof ? K.r : K.f, S = new Sheets(), rows = [], x0 = -96, z0 = -322, at = (i, j) => A[Math.min(M - 1, Math.max(0, j)) * N + Math.min(N - 1, Math.max(0, i))], dd = (i, j) => K.d[Math.min(M - 1, Math.max(0, j)) * N + Math.min(N - 1, Math.max(0, i))];
  for (let j = 0; j < M; j++) {
    const p = [], c = [], us = [], v = [], shut = [];
    for (let i = 0; i < N; i++) {
      const x = x0 + i, z = z0 + j, d = K.d[j * N + i], y = Math.min(at(i, j), K.r[j * N + i] + 1.5 > 3000 ? K.f[j * N + i] : K.r[j * N + i] + 1.5), gx = (dd(i + 1, j) - dd(i - 1, j)) / 2, gz = (dd(i, j + 1) - dd(i, j - 1)) / 2, gl = Math.hypot(gx, gz) || 1, up = y - CAVE_UP - Y0(x, z);
      const sx = (at(i + 1, j) - at(i - 1, j)) / 2, sz = (at(i, j + 1) - at(i, j - 1)) / 2, steep = Math.hypot(sx, sz), n = ns(x * 0.35 + 5, z * 0.35) + 0.4 * ns(x, z + 9);
      const hi = sm(0, 16, up), col = hueAt(x, z, 0).map((q, k) => mix(q, hueAt(x, z, 1)[k], hi * 0.6 + n * 0.35)), flat = roof ? 0 : 1 - sm(0.55, 1.15, steep), edge = roof ? 0 : sm(1.2, 3, steep) * 0; void edge;
      const lit = roof ? 0.5 + 0.28 * n : flat > 0.5 ? 0.84 + 0.12 * n : 0.62 + 0.3 * n; // (what you can stand on is the brightest thing about)
      p.push([x, y, z]); c.push([...col.map((q) => q * lit), roof ? Math.max(0, n - 0.75) * 0.5 : flat * (0.3 + 0.1 * n) + (1 - flat) * Math.max(0, n - 0.9) * 0.4]); us.push(x + (gx / gl) * up); v.push(z + (gz / gl) * up); shut.push(d > 0.32);
    }
    rows.push({ p, c, us, v, shut });
  }
  rows.forEach((r, j) => { r.cut = (i) => j < M - 1 && r.shut[i] && r.shut[i + 1] && rows[j + 1].shut[i] && rows[j + 1].shut[i + 1]; });
  S.add(rows, !roof, true); return S;
}
// a column of ice, cut off level at the top: faceted sides, a frosted cap you can stand on
export function column(S, x, y0, y1, z, r, hue, o = {}) {
  const n = o.sides || 9, wob = (j, k) => 1 + (hsh(j + k * 7, Math.round(x * 3)) - 0.5) * (o.rough ?? 0.16), rows = [], len = y1 - y0, st = Math.max(2, Math.round(len / 2.2));
  for (let k = 0; k <= st; k++) { const t = k / st, p = [], c = [], v = [], q = r * (o.crystal ? 1 : 0.8 + 0.2 * t ** 3 + (1 - t) ** 3 * 0.5); for (let j = 0; j <= n; j++) { const a = (j % n) / n * TAU + (o.turn || 0), w = q * (k === st ? 1 : wob(j % n, k)); p.push([x + Math.sin(a) * w, y0 + len * t, z + Math.cos(a) * w]); c.push([...hue.map((h) => h * (0.55 + 0.4 * t + (j % 2) * 0.08)), k === st ? 0.3 : 0.02]); v.push(j / n * TAU * r); } rows.push({ p, c, u: len * t, v }); }
  S.add(rows, false, true);
  const cap = [0, 0.6, 1].map((q) => { const p = [], c = [], v = [], us = []; for (let j = 0; j <= n; j++) { const a = (j % n) / n * TAU + (o.turn || 0), w = r * q; p.push([x + Math.sin(a) * w, y1 + (1 - q) * 0.015, z + Math.cos(a) * w]); c.push([...hue.map((h) => Math.min(1, h * 0.55 + 0.52)), 0.4]); us.push(Math.sin(a) * w); v.push(Math.cos(a) * w); } return { p, c, us, v }; }); S.add(cap, false, false);
  return S;
}
// everything of ice that stands still: the climbing columns, icicles, stalagmites by the walls, crystals
export function dressing() {
  const S = new Sheets(), K = getCave();
  for (const q of INSIDE) { if (q.t === 'slab') continue; const f = Math.min(K.floorAt(q.x, q.z), K.floorAt(q.x + q.r, q.z), K.floorAt(q.x - q.r, q.z), K.floorAt(q.x, q.z + q.r), K.floorAt(q.x, q.z - q.r)) - 0.6, y = q.y + CAVE_UP; column(S, q.x, Math.min(f, y - 1.2), y, q.z, q.r, hueAt(q.x, q.z, q.t === 'crys' ? 2 : 1), q.t === 'crys' ? { crystal: 1, sides: 6, rough: 0, turn: q.x } : {}); }
  // icicles over the open floor, thick at the edges; stumps standing along the walls (never in your way)
  for (let k = 0; k < 900; k++) {
    const x = -95 + hsh(k, 1) * 101, z = -320 + hsh(k, 2) * 74, d = K.at(K.d, x, z); if (d > -0.7) continue; const f = K.floorAt(x, z), r = K.roofAt(x, z), h = r - f; if (h < 3.4) continue; const hue = hueAt(x, z, 1), wall = d > -2.4;
    if (hsh(k, 3) < (wall ? 0.9 : 0.4)) { const l = Math.min(h * 0.32, 0.6 + hsh(k, 4) ** 2 * (h > 12 ? 6.5 : 2)); spike(S, [x, r + 0.35, z], [0, -1, 0], 0.12 + l * 0.09, l + 0.35, 6, hue.map((v) => v * 0.95), 0.02); }
    if (d > -1.5 && hsh(k, 5) < 0.5 && !INSIDE.some((q) => Math.hypot(q.x - x, q.z - z) < q.r + 1.1)) { const l = 0.4 + hsh(k, 6) * Math.min(1.8, h * 0.2); spike(S, [x, f - 0.25, z], [0, 1, 0], 0.16 + l * 0.12, l + 0.25, 6, hue.map((v) => v * 0.9), 0.1); }
  }
  return S;
}
// crystals that give off the light of the cold lamps: bunches of them, glowing (their own unlit mesh)
export function crystals() {
  const S = new Sheets(), K = getCave();
  for (const q of CAVE_LAMPS) { if (q.w) continue; const top = INSIDE.find((v) => v.t !== 'slab' && Math.hypot(v.x - q.x, v.z - q.z) < 1), y = top ? top.y + CAVE_UP : K.floorAt(q.x, q.z), col = q.c, n = top ? 0 : 8; for (let i = 0; i < n; i++) { const a = i * 2.4 + q.x, l = i ? 0.7 + hsh(i, 3) * 1.1 : 2.1, w = i ? 0.45 + hsh(i, 5) * 0.3 : 0; spike(S, [q.x + Math.sin(a) * w, y - 0.2, q.z + Math.cos(a) * w], [Math.sin(a) * w * 0.9, 1, Math.cos(a) * w * 0.9], 0.13 + l * 0.07, l, 6, col.map((v) => 0.32 + v * 0.6), 0.47, 0.35, i); } }
  // the garden: they're everywhere
  const G = HALLS.find((h) => h.id === 'garden'); for (let i = 0; i < 46; i++) { const a = i * 2.39996, r = 3.2 + hsh(i, 1) * 7.4, x = G.x + Math.sin(a) * r, z = G.z + Math.cos(a) * r, d = K.at(K.d, x, z); if (d > -0.6 || (d < -2.6 && hsh(i, 9) < 0.7) || INSIDE.some((q) => Math.hypot(q.x - x, q.z - z) < q.r + 0.7)) continue; const col = [[0.45, 1, 0.8], [0.95, 0.5, 0.95], [0.5, 0.8, 1], [1, 0.85, 0.5]][i % 4], l = 0.35 + hsh(i, 2) * 1.1; for (let k = 0; k < 3; k++) spike(S, [x + (hsh(i, k) - 0.5) * 0.4, K.floorAt(x, z) - 0.15, z + (hsh(k, i) - 0.5) * 0.4], [(hsh(i, k + 5) - 0.5) * 0.8, 1, (hsh(i, k + 8) - 0.5) * 0.8], 0.07 + l * 0.07, l * (1 - k * 0.22), 6, col.map((v) => 0.35 + v * 0.6), 0.47, 0.35, k); }
  return S;
}
// old lanterns on poles, and what's left of the expedition (ordinary things: lit like everything else)
export function leftovers(g) {
  const K = getCave(), at = (x, z) => K.floorAt(x, z);
  for (const q of CAVE_LAMPS) { if (!q.w) continue; const f = at(q.x, q.z), y = q.y + CAVE_UP; g.pushT(q.x, f, q.z, q.x); const h = Math.max(1.5, Math.min(2.6, y - f)); g.cyl(0, -0.4, 0, 0.05, 0.07, h + 0.4, 7, C.woodDark, { jitter: 0.02 }); g.box(0.2, h - 0.1, 0, 0.5, 0.06, 0.06, C.woodDark, { jitter: 0 }); g.cyl(0.4, h - 0.2, 0, 0.012, 0.012, 0.12, 4, C.iron, { jitter: 0 }); g.cyl(0.4, h - 0.26, 0, 0.05, 0.13, 0.08, 8, C.iron, { jitter: 0 }); g.cyl(0.4, h - 0.54, 0, 0.1, 0.1, 0.29, 8, '#ffab3d', { e: EMIT.GLOW, jitter: 0 }); g.cyl(0.4, h - 0.6, 0, 0.13, 0.13, 0.07, 8, C.iron, { jitter: 0 }); g.sphere(0, 0, 0, 0.24, C.snow, { detail: 1, sy: 0.5, jitter: 0 }); g.pop(); }
  const c = CAMP_LOST, y = (x, z) => at(c.x + x, c.z + z), put = (x, z, r, fn) => { g.pushT(c.x + x, y(x, z), c.z + z, r); fn(); g.pop(); }, L = { main: g };
  put(-4.4, 1.8, 0.9, () => hbTent(L, { v: 2 })); put(2.6, -4.4, -0.5, () => hbTent(L, { v: 1 })); put(4.2, 1.4, 0.4, () => hbCrates(L, { v: 1 })); put(-5.0, -2.2, 1.2, () => hbCrates(L, { v: 0 })); put(-1.4, 5.0, 2.4, () => hbFlag(L, { big: 1 }));
  // the table they were having lunch at: a gramophone, and five plates. One's still got a sandwich on it
  put(0.6, -0.6, 0.35, () => {
    g.box(0, 0.42, 0, 2.3, 0.08, 1.0, C.woodLight, { jitter: 0.03 }); for (const x of [-0.95, 0.95]) for (const z of [-0.36, 0.36]) g.box(x, -0.2, z, 0.09, 0.64, 0.09, C.woodDark, { jitter: 0 });
    for (let i = 0; i < 5; i++) { const x = -0.9 + i * 0.42, z = i % 2 ? 0.28 : -0.28; g.cyl(x, 0.5, z, 0.13, 0.1, 0.02, 14, '#ffffff', { jitter: 0 }); if (i === 3) { g.box(x, 0.52, z, 0.13, 0.05, 0.13, '#f5d9a8', { jitter: 0 }); } }
    g.box(0.55, 0.5, -0.12, 0.36, 0.16, 0.36, C.wood, { jitter: 0 }); g.cyl(0.55, 0.66, -0.12, 0.16, 0.16, 0.02, 18, '#2b2438', { jitter: 0 }); g.cyl(0.7, 0.66, -0.24, 0.02, 0.02, 0.24, 6, C.gold, { jitter: 0 }); g.pushT(0.7, 0.88, -0.24, 0.8, 0.9); g.cyl(0, 0, 0, 0.26, 0.03, 0.34, 14, C.gold, { jitter: 0 }); g.pop();
    for (const [x, z, r] of [[-0.7, 0.85, 0], [0.1, 0.9, 0.2], [0.8, 0.85, -0.2], [-0.3, -0.85, 0.1]]) { g.pushT(x, 0, z, r); g.cyl(0, -0.2, 0, 0.2, 0.22, 0.42, 10, C.wood, { jitter: 0.03 }); g.cyl(0, 0.22, 0, 0.21, 0.21, 0.03, 10, '#e8d5b0', { jitter: 0 }); g.pop(); }
  });
}
// daylight at the two ways out: a soft white glow you walk into
export function daylight(g) { for (const k of ['low', 'high']) { const M = MOUTHS[k], a = M.inYaw + Math.PI, d = k === 'low' ? 3.1 : 3.4, x = M.in[0] + Math.sin(a) * d, z = M.in[2] + Math.cos(a) * d; g.pushT(x, M.in[1] + CAVE_UP, z, M.inYaw); g.sphere(0, 1.7, 0, 2.6, (p) => { const q = Math.hypot(p[0], p[1]); return q < 0.55 ? '#ffffff' : q < 0.85 ? '#e2f4ff' : '#a9d9f7'; }, { detail: 3, sz: 0.12, sy: 1.1, jitter: 0, e: EMIT.GLOW }); g.pop(); } }
// a shaft of light from a crack in the roof
export function shaft(g, r0, r1, h) { const n = 14; for (let i = 0; i < n; i++) { const a = i / n * TAU, b = (i + 1) / n * TAU, p = (t, r, y) => [Math.sin(t) * r, y, Math.cos(t) * r]; g.quad(p(a, r1, 0), p(b, r1, 0), p(b, r0, h), p(a, r0, h), [0.55, 0.85, 1]); } }
