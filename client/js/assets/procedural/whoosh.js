// The Whoosh's ice (v0.37): tunnels, slides out in the open, and the caverns they run through. The lines come from
// shared/world/whoosh.js; this wraps ice round them, a stretch at a time, so a phone only makes (and draws) what's just
// ahead. Straight into typed arrays with its own uv (metres along, metres round) for the glacier shader.
// What's in the caverns is in whooshset.js.
import { hexToRgb } from '../../engine/math3d.js';
import { WH, frameAt, laneAt, isOpen, inRoom } from '../../../../shared/world/whoosh.js';

const PI = Math.PI, TAU = PI * 2, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), sm = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }, mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const hsh = (a, b = 0) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
// lumpiness from where a place is, so two pieces of ice that meet always agree about it (about -1 to 1)
export const lump = (x, y, z) => Math.sin(x * 0.31 + 1.7 * Math.sin(z * 0.17 + y * 0.09)) * 0.5 + Math.sin(z * 0.37 + 1.4 * Math.sin(y * 0.23 + x * 0.13) + 2.1) * 0.35 + Math.sin(y * 0.71 + x * 0.53 - z * 0.47) * 0.2;

// each cavern has colours of its own, and the tunnels either side fade into them: ice, a second ice, and what glows
const P = (a, b, c) => [a, b, c].map((h) => hexToRgb(h));
export const PALS = {
  plain: P('#79bfe8', '#5a9be0', '#a8ecff'), falls: P('#74c4f2', '#6f8cec', '#c9b6ff'), roots: P('#74cfc0', '#5fae9c', '#ffd98a'), lake: P('#66d4e6', '#4aa6e8', '#9dfff0'),
  lost: P('#8fa8ee', '#7f7ee0', '#ffb8d8'), carousel: P('#b79af2', '#e08fd0', '#ffd0f0'), ship: P('#5fa4d8', '#5b84c8', '#ffcf8a'),
};
export function palAt(N, q, s) {
  if (q.run) return PALS[q.run];
  if (!q.pals) { const to = q.next && N.segs[q.next[0][0]].run, from = q.way === 'in' ? null : q.way === 'out' ? N.list.find((c) => c.run && c.next.some(([t]) => t === q.id)).run : q.id.split('-')[0]; q.pals = [PALS[from] || PALS.plain, PALS[to] || PALS.plain]; }
  const [a, b] = q.pals, k = sm((s / q.L - 0.25) / 0.5);
  return a.map((c, i) => mix(c, b[i], k));
}

// ---------------------------------------------------------------- sheets of ice
// A sheet is rows of points; each row has the same number. The front is the side you see going along a row (left to
// right) with the next row above it. (Written for speed: a phone makes these while you're sliding.)
class Sheets {
  constructor() { this.n = 0; this.grow(1536); }
  grow(n) { const old = this.pos ? this : null, cap = Math.max(n, old ? this.cap * 2 : 0), P = new Float64Array(cap * 3), M = new Float32Array(cap * 3), C = new Float32Array(cap * 4), U = new Float32Array(cap * 2); if (old) { P.set(this.pos); M.set(this.nrm); C.set(this.col); U.set(this.uv); } this.cap = cap; this.pos = P; this.nrm = M; this.col = C; this.uv = U; }
  // rows: [{ p: [[x, y, z]...], c: [[r, g, b, a]...], u, v: [...] }]. flip: seen from the other side; flat: in facets
  add(rows, flip = false, flat = false) {
    const m = rows[0].p.length, n = rows.length, N = new Float64Array(n * m * 3), T = new Int32Array((n - 1) * (m - 1) * 6), F = new Float32Array((n - 1) * (m - 1) * 6), X = new Float64Array(n * m * 3); let t = 0;
    for (let i = 0, k = 0; i < n; i++) for (const q of rows[i].p) { X[k++] = q[0]; X[k++] = q[1]; X[k++] = q[2]; }
    const tri = (a, b, c) => {
      const i = a * 3, j = b * 3, k = c * 3, ux = X[j] - X[i], uy = X[j + 1] - X[i + 1], uz = X[j + 2] - X[i + 2], vx = X[k] - X[i], vy = X[k + 1] - X[i + 1], vz = X[k + 2] - X[i + 2], s = flip ? -1 : 1, x = (uy * vz - uz * vy) * s, y = (uz * vx - ux * vz) * s, z = (ux * vy - uy * vx) * s; if (x * x + y * y + z * z < 1e-9) return;
      N[i] += x; N[i + 1] += y; N[i + 2] += z; N[j] += x; N[j + 1] += y; N[j + 2] += z; N[k] += x; N[k + 1] += y; N[k + 2] += z; F[t] = x; F[t + 1] = y; F[t + 2] = z; T[t] = a; T[t + 1] = flip ? c : b; T[t + 2] = flip ? b : c; t += 3;
    };
    for (let i = 0; i < n - 1; i++) { const cut = rows[i].cut; for (let j = 0; j < m - 1; j++) { if (cut && cut(j)) continue; const a = i * m + j; tri(a, a + 1, a + m + 1); tri(a, a + m + 1, a + m); } }
    if (rows[0].wrap) for (let i = 0; i < n; i++) { const a = i * m * 3, b = a + (m - 1) * 3; for (let k = 0; k < 3; k++) N[a + k] = N[b + k] = N[a + k] + N[b + k]; }
    if (this.n + t > this.cap) this.grow(this.n + t);
    const { pos, nrm, col, uv } = this; let o = this.n;
    for (let q = 0; q < t; q++, o++) {
      const v = T[q], i = v * 3, f = q - q % 3, x = flat ? F[f] : N[i], y = flat ? F[f + 1] : N[i + 1], z = flat ? F[f + 2] : N[i + 2], l = Math.sqrt(x * x + y * y + z * z) || 1, r = rows[(v / m) | 0], j = v % m, c = r.c[j];
      pos[o * 3] = X[i]; pos[o * 3 + 1] = X[i + 1]; pos[o * 3 + 2] = X[i + 2]; nrm[o * 3] = x / l; nrm[o * 3 + 1] = y / l; nrm[o * 3 + 2] = z / l; col[o * 4] = c[0]; col[o * 4 + 1] = c[1]; col[o * 4 + 2] = c[2]; col[o * 4 + 3] = c[3]; uv[o * 2] = r.u ?? r.us[j]; uv[o * 2 + 1] = r.v[j];
    }
    this.n = o; return this;
  }
  get empty() { return !this.n; }
  // the same 20 bytes a corner as GB.pack (geometry.js). at: where it's measured from
  pack(at = [0, 0, 0]) {
    const n = this.n, { pos, nrm, col } = this, buf = new ArrayBuffer(n * 20), f = new Float32Array(buf), i8 = new Int8Array(buf), u8 = new Uint8ClampedArray(buf), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) { const v = pos[i * 3 + k] - at[k]; f[i * 5 + k] = v; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; i8[i * 20 + 12 + k] = Math.round(nrm[i * 3 + k] * 127); } for (let k = 0; k < 4; k++) u8[i * 20 + 16 + k] = col[i * 4 + k] * 255; }
    const c = lo.map((v, k) => (v + hi[k]) / 2); return { buf, count: n, bounds: { c, r: Math.hypot(hi[0] - c[0], hi[1] - c[1], hi[2] - c[2]) }, uv: this.uv.slice(0, n * 2) };
  }
}
export { Sheets };
// a spike of ice: an icicle, a stalagmite or a crystal (sides: how many; tip: how much of it is the point)
export function spike(S, p, d, r, len, sides, col, frost, tip = 1, lean = 0) {
  const l = Math.hypot(...d), D = d.map((v) => v / l), A0 = Math.abs(D[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], X0 = [D[1] * A0[2] - D[2] * A0[1], D[2] * A0[0] - D[0] * A0[2], D[0] * A0[1] - D[1] * A0[0]], xl = Math.hypot(...X0), X = X0.map((v) => v / xl), Y = [D[1] * X[2] - D[2] * X[1], D[2] * X[0] - D[0] * X[2], D[0] * X[1] - D[1] * X[0]], rows = [];
  for (const [t, k] of tip >= 1 ? [[0, 1], [0.3, 0.66], [0.65, 0.3], [1, 0.001]] : [[0, 0.92], [1 - tip, 1], [1, 0.001]]) { const q = [], c = [], v = []; for (let j = 0; j <= sides; j++) { const a = TAU * (j % sides) / sides + lean, w = r * k * (tip >= 1 ? 0.85 + 0.3 * hsh(j % sides, r * 9) : 1), u = Math.cos(a) * w, y = Math.sin(a) * w; q.push([0, 1, 2].map((m) => p[m] + X[m] * u + Y[m] * y + D[m] * len * t)); c.push([...col.map((x) => x * (0.8 + 0.25 * t)), frost * (1 - t * 0.7)]); v.push(a * r); } rows.push({ p: q, c, u: t * len, v, wrap: true }); }
  S.add(rows, false, tip < 1); return S;
}

const F1 = {};
// how far along the pattern in the ice has got at the start of a piece (so it carries straight on through most joins)
const start = (N, q) => q.u0 ?? (q.u0 = q.run ? 700 * (1 + N.list.filter((c) => c.run).indexOf(q)) : q.way === 'in' ? start(N, N.segs[q.next[0][0]]) - q.L : ((c) => start(N, c) + c.L)(N.list.find((c) => c.next && c.next.some(([t]) => t === q.id))));
// a tunnel's outline: the slide itself is a smooth trough, then a snowy shoulder, then rough ice arching over
const LIP = WH.tube + 0.06, TROUGH = WH.r;
function rho(a, k) { const b = Math.abs(a); if (b <= WH.tube) return TROUGH; const t = sm((b - WH.tube) / 0.22); return TROUGH + t * (0.72 + Math.max(0, 0.5 + k) * 1.05 * sm((b - WH.tube) / 0.7)); }
// where a slide leaves a cavern the rough ice opens out like a trumpet
export function tunnelChunk(N, q, s0, s1, fine = 1) {
  const S = new Sheets(), U0 = start(N, q), seg = fine ? 36 : 24, step = fine ? 1.2 : 2.0, join = (s) => (q.join ? 1 - sm(s / 0.9) : q.next && q.next.length === 1 && N.segs[q.next[0][0]].run && q.way !== 'in' ? 1 - sm((q.L - s) / 0.9) : 0), n = Math.max(1, Math.ceil((s1 - s0) / step)), two = laneAt(q, (s0 + s1) / 2) > 0;
  for (const side of two ? [-1, 1] : [0]) {
    const rows = [];
    const top = s0 === 0 && q.way === 'in'; for (let i = top ? -8 : s0 === 0 ? -1 : 0; i <= n; i++) {
      // (a piece of slide starts with a skirt that tucks in behind the end of the one before, so no light gets through;
      // a way in starts a little higher up than you do, closing in to nothing)
      const s = s0 + (s1 - s0) * Math.max(0, i) / n, F = frameAt(q, s, F1), sk = i < 0 && !top ? 0.07 : 0, c = laneAt(q, s), shut = i === -8 ? 0.02 : 1; if (i < 0) for (let k = 0; k < 3; k++) F.P[k] += F.T[k] * (top ? i * 1.6 : -0.4); const pal = palAt(N, q, s), at = (u, v) => [F.P[0] + F.R[0] * u + F.U[0] * v, F.P[1] + F.R[1] * u + F.U[1] * v, F.P[2] + F.R[2] * u + F.U[2] * v], p = [], col = [], v = [];
      // (lane by lane: from the inner side, down round the bottom, up the outside, over the top and back)
      const edge = (lo) => { let a = lo ? -PI / 2 : PI * 1.5, b = lo ? 0 : PI; for (let k = 0; k < 12; k++) { const m = (a + b) / 2, r = rho(Math.atan2(Math.sin(m), Math.cos(m)), -0.5); if (c + Math.sin(m) * r < 0) a = m; else b = m; } return b; }, e0 = side && c < 4.6 ? edge(true) : -9, e1 = side && c < 4.6 ? edge(false) : 9;
      for (let j = 0; j <= seg; j++) {
        let a = side ? -PI / 2 + TAU * j / seg : -PI + TAU * j / seg, cut = 0; if (side) { if (a < e0) { a = e0; cut = 1; } else if (a > e1) { a = e1; cut = 1; } }
        const w = Math.atan2(Math.sin(a), Math.cos(a)), sg = side || 1, u0 = side * c + sg * Math.sin(a) * 3.4, v0 = -Math.cos(a) * 3.4, q0 = at(u0, v0), k = lump(...q0), r = rho(w, cut || (side && c < 5) ? k * sm((Math.min(a - e0, e1 - a)) / 0.5) - 0.5 * (1 - sm((Math.min(a - e0, e1 - a)) / 0.5))   : k) * shut + sk, x = side * c + sg * Math.sin(a) * r;
        p.push(at(cut || (side && x * side < 0) ? 0 : x, -Math.cos(a) * r)); v.push(a * TROUGH * sg);
        const b = Math.abs(w), lip = 1 - sm(Math.abs(b - LIP - 0.1) / 0.24), top = sm((b - 2.0) / 0.5), up = lump(q0[0] * 1.9 + 7, q0[1] * 1.9, q0[2] * 1.9), hue = mix(pal[0], pal[1], sm(0.5 + lump(q0[0] * 0.35, q0[1] * 0.35, q0[2] * 0.35 + 40))), dark = b < WH.tube ? 1 : 0.8 + 0.14 * k;
        const frost = Math.max(lip * 0.36, top * clamp(up * 0.34 - 0.02, 0, 0.24), (1 - sm((PI - b - 0.12 - 0.12 * up) / 0.2)) * 0.34, join(s) * 0.4, cut ? 0.38 : 0); col.push([hue[0] * dark, hue[1] * dark, hue[2] * dark, frost]);
      }
      rows.push({ p, c: col, u: U0 + s, v, wrap: !side });
    }
    S.add(rows, side < 0);
  }
  // the top of a steam shaft: daylight
  if (q.way === 'out' && s1 > q.L - 0.01) { const F = frameAt(q, q.L, F1), rows = [0, 1.6, 3.2, 5.2].map((r, i) => { const p = [], c = [], v = []; for (let j = 0; j <= 20; j++) { const a = TAU * j / 20, u = Math.sin(a) * r, w = -Math.cos(a) * r; p.push([0, 1, 2].map((k) => F.P[k] + F.R[k] * u + F.U[k] * w - F.T[k] * 0.1)); c.push([...[[1, 1, 1], [0.95, 0.99, 1], [0.8, 0.94, 1], [0.6, 0.86, 1]][i], 0.75]); v.push(a); } return { p, c, u: r, v, wrap: true }; }); S.add(rows, true); }
  // icicles along the roof, wherever it's the right way up
  if (!two) for (let s = s0 + 1; s < s1; s += fine ? 1.5 : 4) { const F = frameAt(q, s, F1); if (F.U[1] < 0.6) continue; for (let k = 0; k < 2; k++) { const h = hsh(s * 3.1, k + q.L); if (h > 0.55) continue; const a = PI + (hsh(k, s) - 0.5) * 1.7, r = rho(Math.atan2(Math.sin(a), Math.cos(a)), -0.1) + 0.25, u = Math.sin(a) * r, v = -Math.cos(a) * r, pal = palAt(N, q, s); spike(S, [0, 1, 2].map((m) => F.P[m] + F.R[m] * u + F.U[m] * v), [0, -1, 0], 0.1 + h * 0.16, 0.5 + h * 1.1, 5, mix(pal[0], [1, 1, 1], 0.4), 0.12); } }
  return S;
}
// out in the open: a trough of ice you can see from underneath, with a snowy rim. gap: nothing there
export function troughChunk(N, q, s0, s1, fine = 1) {
  const S = new Sheets(), U0 = start(N, q), inn = fine ? 14 : 10, A = WH.open + 0.1, th = 0.42, out = fine ? 8 : 6, step = fine ? 1.0 : 1.6; let run = null, after = false;
  const flush = (end) => { if (run && run.length > 1) { S.add(run); // and close off the ends at a jump with a snowy bank
    for (const [k, fl, on] of [[0, true, run.after], [run.length - 1, false, end]]) { if (!on) continue; const r = run[k], half = inn + 3, a = [], b = []; for (let j = 0; j < half; j++) { a.push(j); b.push(r.p.length - 1 - j); } const mk = (ix) => ({ p: ix.map((j) => r.p[Math.min(r.p.length - 1, Math.max(0, j))]), c: ix.map(() => [0.86, 0.93, 1, 0.36]), u: r.u, v: ix.map((_, j) => j * 0.4) }), oi = Array.from({ length: half }, (_, j) => j), oo = Array.from({ length: half }, (_, j) => r.p.length - 1 - Math.round(j / (half - 1) * (r.p.length - half - 1))); S.add([mk(oi), mk(oo)], fl); } } run = null; };
  const n = Math.max(1, Math.ceil((s1 - s0) / step)); after = q.kicks.some((k) => Math.abs(k.s + k.gap - s0) < 0.8 || (s0 > k.s && s0 < k.s + k.gap));
  for (let i = 0; i <= n; i++) {
    const s = s0 + (s1 - s0) * i / n, F = frameAt(q, s, F1), jump = q.kicks.find((k) => s > k.s + 0.01 && s < k.s + k.gap - 0.01); if (jump) { flush(true); after = true; continue; }
    if (!run) { run = []; run.after = after; after = false; } const pal = palAt(N, q, s), p = [], c = [], v = [], at = (a, r) => { const u = Math.sin(a) * r, w = -Math.cos(a) * r; return [F.P[0] + F.R[0] * u + F.U[0] * w, F.P[1] + F.R[1] * u + F.U[1] * w, F.P[2] + F.R[2] * u + F.U[2] * w]; };
    const put = (a, r, f, k = 1) => { const q0 = at(a, r), h = mix(pal[0], pal[1], sm(0.5 + lump(q0[0] * 0.35, q0[1] * 0.35, q0[2] * 0.35 + 40))); p.push(q0); c.push([h[0] * k, h[1] * k, h[2] * k, f]); v.push(a * r); };
    for (let j = 0; j <= inn; j++) { const a = -A + 2 * A * j / inn; put(a, TROUGH, Math.abs(a) > WH.open - 0.05 ? 0.24 : 0); }
    const w = (k) => 0.06 * Math.sin(s * 1.7 + k) + 0.05 * Math.sin(s * 0.9 + k * 2); // (the rim: a soft roll of snow, a bit uneven)
    put(A + 0.07, TROUGH - 0.12 + w(1), 0.4); put(A + 0.16, TROUGH + 0.12 + w(1), 0.4); put(A + 0.1, TROUGH + th, 0.3);
    for (let j = 1; j < out; j++) { const a = A - 2 * A * j / out; put(a, TROUGH + th + 0.24 * Math.cos(a * 1.2) + Math.max(0, lump(s * 1.3, a * 4, 3)) * 0.34, 0.05, 0.72); }
    put(-A - 0.1, TROUGH + th, 0.3); put(-A - 0.16, TROUGH + 0.12 + w(4), 0.4); put(-A - 0.07, TROUGH - 0.12 + w(4), 0.4); put(-A, TROUGH, 0.24);
    run.push({ p, c, u: U0 + s, v, wrap: true });
  }
  flush(); return S;
}
// a tunnel's mouth in a cavern's wall: a thick rolled lip of snowy ice, wide enough to cover the hole it came through
export function mouth(N, q, s, into) {
  const S = new Sheets(), F = frameAt(q, s, {}), seg = 60, rows = [], pal = palAt(N, q, s), d = into ? 1 : -1;
  for (const [r0, z, f] of [[0.05, -0.5, 0.2], [0.05, 0.35, 0.3], [0.3, 0.9, 0.4], [0.8, 1.05, 0.4], [1.3, 0.8, 0.36], [9, 0.25, 0.3], [9, -0.6, 0.2], [9, -4, 0.05]]) {
    const p = [], c = [], v = []; for (let j = 0; j <= seg; j++) { const a = -PI + TAU * (j % seg) / seg, b = Math.abs(a), k = lump(F.P[0] + Math.sin(a) * 4, F.P[1] + Math.cos(a) * 4, F.P[2]), low = 1 - sm((b - 1.1) / 0.5), wob = r0 > 0.2 ? (0.34 * Math.sin(a * 5 + s) + 0.2 * Math.sin(a * 11 + s * 2)) * Math.min(1, r0) * (1 - low * 0.8) : 0, r = r0 > 8 ? 5.2 : Math.min(5.2, rho(a, k) + r0 + wob), zz = low && z > -0.2 ? z * (1 - low) - 0.45 * low : z, u = Math.sin(a) * r, w = -Math.cos(a) * r; p.push([0, 1, 2].map((m) => F.P[m] + F.R[m] * u + F.U[m] * w + F.T[m] * zz * d)); c.push([...mix(pal[0], [1, 1, 1], 0.3), f]); v.push(a * r); }
    rows.push({ p, c, u: s + r0, v, wrap: true });
  }
  S.add(rows, !into ? true : false); return S;
}
// a cavern: a big rounded hall of ice with a lumpy roof, holes where the slides come in and go out, and a frozen floor
export function hall(N, q, fine = 1) {
  const O = q.room, S = new Sheets(), nu = fine ? 84 : 56, nv = fine ? 42 : 30, pal = PALS[q.run], c = Math.cos(O.yaw), s = Math.sin(O.yaw), ends = [O.s0, O.s1].map((v) => { const F = frameAt(q, v, {}); return { p: [...F.P], T: [...F.T] }; }), rows = [], PW = 3.2;
  const world = (u, v, w) => [O.c[0] - u * c + w * s, O.c[1] + v, O.c[2] + u * s + w * c];
  for (let i = 0; i <= nv; i++) {
    const p = [], col = [], us = [], vs = [], hole = [];
    for (let j = 0; j <= nu; j++) {
      const jj = j % nu, th = TAU * (jj + (i % 2) * 0.5 + (hsh(i, jj) - 0.5) * 0.5) / nu, ph = -PI / 2 + PI * clamp(i + (i > 0 && i < nv ? (hsh(jj, i + 50) - 0.5) * 0.6 : 0), 0, nv) / nv, d = [Math.cos(ph) * Math.sin(th), Math.sin(ph), Math.cos(ph) * Math.cos(th)], l = (Math.abs(d[0]) ** PW + Math.abs(d[1]) ** PW + Math.abs(d[2]) ** PW) ** (-1 / PW); let x = d[0] * l * O.R[0], y = d[1] * l * O.R[1], z = d[2] * l * O.R[2], w = world(x, y, z);
      // (walls like a frozen curtain: columns down them, bulging shelves, and hollows)
      const k = lump(w[0] * 0.7, w[1] * 0.7, w[2] * 0.7) + 0.5 * lump(w[0] * 1.6 + 9, w[1] * 1.6, w[2] * 1.6), run = th * (O.R[0] + O.R[2]) / 2, side = 1 - sm((Math.abs(d[1]) - 0.55) / 0.35), pipe = Math.abs(Math.sin(run * 0.42 + 0.9 * Math.sin(run * 0.13) + w[1] * 0.03)) * side; let near = 99, E = null, al = 0; for (const e of ends) { const v = [w[0] - e.p[0], w[1] - e.p[1], w[2] - e.p[2]], l2 = v[0] * e.T[0] + v[1] * e.T[1] + v[2] * e.T[2]; if (Math.abs(l2) < 14) { const m = Math.hypot(v[0] - e.T[0] * l2, v[1] - e.T[1] * l2, v[2] - e.T[2] * l2); if (m < near) { near = m; E = e; al = l2; } } }
      const amp = 1 + (0.06 * k + 0.05 - pipe * 0.075) * sm((near - 6) / 6) * (d[1] < -0.8 ? 0.2 : 1); x *= amp; y *= amp; z *= amp; const fl = -O.R[1] * 0.93; if (y < fl) y = fl; w = world(x, y, z);
      // (round a tunnel the wall draws back to meet its mouth, and lines up with it)
      if (E && near < 17) { const v = [0, 1, 2].map((m) => w[m] - E.p[m]), d2 = E === ends[0] ? 1 : -1, l2 = v[0] * E.T[0] + v[1] * E.T[1] + v[2] * E.T[2], o = v.map((c2, m) => c2 - E.T[m] * l2), l = Math.hypot(...o) || 1, pull = 1 - sm((near - 6) / 11), l3 = l2 * d2 > 0.1 ? l2 - d2 * (l2 * d2 - 0.1) * pull : l2 * d2 < -1.5 ? l2 + d2 * (-1.5 - l2 * d2) * pull : l2, r2 = near > 2.6 && near < 7 ? 5.1 : l; w = o.map((c2, m) => E.p[m] + E.T[m] * l3 + c2 / l * r2); } void al;
      const h = (y / O.R[1] + 1) / 2, hue = mix(pal[1], pal[0], sm(h * 1.1 + 0.05 + 0.5 * lump(w[0] * 0.3 + 5, w[1] * 0.4, w[2] * 0.3))), lit = (0.72 + 0.34 * h) * (0.62 + 0.42 * pipe + 0.3 * sm(0.5 + 0.7 * lump(w[0] * 0.22 + 30, w[1] * 0.3, w[2] * 0.22))) + 0.1, fr = d[1] < -0.55 ? 0.12 : clamp(0.24 * lump(w[0] * 1.2, w[1] * 2.2, w[2] * 1.2) - 0.03 + (h > 0.86 ? 0.06 : 0), 0, 0.3);
      p.push(w); col.push([hue[0] * lit, hue[1] * lit, hue[2] * lit, fr]); vs.push(th * (O.R[0] + O.R[2]) / 2 * 0.6); us.push(ph * O.R[1] * 0.7); hole.push(near <= 2.6);
    }
    rows.push({ p, c: col, us, v: vs.map((v, j) => (j === nu ? vs[0] + TAU * (O.R[0] + O.R[2]) / 2 * 0.6 : v)), wrap: true, hole });
  }
  rows.forEach((r, i) => { r.cut = (j) => i < rows.length - 1 && [r.hole[j], r.hole[j + 1], rows[i + 1].hole[j], rows[i + 1].hole[j + 1]].some(Boolean); });
  // (looked at from inside: going round with the angle, the next row up)
  // (in flat facets, like something chipped out of a glacier: the slide's the only smooth thing down here)
  S.add(rows, false, true); return S;
}
void hsh; void isOpen;
