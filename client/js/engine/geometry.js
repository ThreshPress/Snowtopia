// GeometryBuilder: composes low-poly, flat-shaded, vertex-coloured meshes from primitives.
// Vertex colour alpha encodes emissive behaviour (see EMIT) so glowing windows and
// twinkling lights need no extra draw calls.
import { m4, hexToRgb } from './math3d.js';

// SOFT: like WINDOW (glows only as night falls) but faint, for ice: crystals, frozen falls, castle panes
// GLASS: a window pane: sky reflections over a dim room by day, a warm glowing room as night falls (the vertex
// colour is the room's light)
// SKY: a window seen from inside a building: daylight by day, deep blue at night
export const EMIT = { NONE: 0, SOFT: 0.47, WINDOW: 0.5, GLASS: 0.53, SKY: 0.565, GLOW: 0.75, TWINKLE: 1.0 };
// Surface types for characters, in the same vertex-alpha channel below the emissive codes (the character
// shader reads them; everything else treats them as plain surfaces): glossy (eyes, candy, beaks, buttons),
// fabric (knits and felt: soft sheen, no hard highlight), skin (soft light that bleeds warm at the edge),
// fur (soft sheen, a little scatter), snow (scatters cool light).
export const SURF = { BASE: 0, GLOSS: 0.1, FABRIC: 0.2, SKIN: 0.28, FUR: 0.34, SNOW: 0.4 };

const ico = {};
function icosphere(detail) {
  if (ico[detail]) return ico[detail];
  const t = (1 + Math.sqrt(5)) / 2;
  let v = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(norm);
  let f = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  for (let d = 0; d < detail; d++) {
    const cache = new Map(), nf = [];
    const mid = (a, b) => {
      const k = a < b ? a + '_' + b : b + '_' + a;
      if (cache.has(k)) return cache.get(k);
      const p = norm([(v[a][0] + v[b][0]) / 2, (v[a][1] + v[b][1]) / 2, (v[a][2] + v[b][2]) / 2]);
      v.push(p); cache.set(k, v.length - 1); return v.length - 1;
    };
    for (const [a, b, c] of f) { const ab = mid(a, b), bc = mid(b, c), ca = mid(c, a); nf.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]); }
    f = nf;
  }
  return (ico[detail] = { v, f });
}
function norm(p) { const l = Math.hypot(p[0], p[1], p[2]); return [p[0] / l, p[1] / l, p[2] / l]; }

let jitterSeed = 1;
function jit(amount) {
  if (!amount) return 1;
  jitterSeed = (jitterSeed * 16807) % 2147483647;
  return 1 + ((jitterSeed / 2147483647) - 0.5) * 2 * amount;
}

// Global tessellation quality. Characters are built with more segments and less colour noise so they
// read as smooth, rounded toys instead of faceted low-poly shapes.
// bevel (0..1): world props are built with softly bevelled boxes, cylinder rims and thick rounded roofs, so the
// scenery matches the sculpted characters (WorldView turns it on while building, except on Graphics: Low).
// far (v0.41): the lighter build of the scenery that's shown from further off: same shapes and colours, fewer triangles.
export const GQ = { seg: 1, detail: 0, minR: 0.12, jit: 1, cap: undefined, bevel: 0, far: 0 };
export function withQuality(q, fn) { const prev = { ...GQ }; Object.assign(GQ, { cap: undefined, bevel: 0, far: 0 }, q); try { return fn(); } finally { Object.assign(GQ, prev); } }
const segs = (n) => (GQ.seg === 1 ? n : Math.max(3, Math.round(n * GQ.seg)));

export class GB {
  constructor() {
    this.p = []; this.n = []; this.c = []; this.uv = null;
    this.pid = 0; this.pids = []; // which primitive each vertex came from (for bakeAO)
    this.stack = [];
    this.xf = null;
  }
  get count() { return this.p.length / 3; }
  // Transform stack: push a matrix that applies to subsequent primitives.
  push(m) { const cur = this.xf ? m4.mul(m4.create(), this.xf, m) : m4.copy(m4.create(), m); this.stack.push(this.xf); this.xf = cur; return this; }
  pushT(x, y, z, ry = 0, rx = 0, rz = 0, s = 1, sy, sz) { return this.push(m4.compose(m4.create(), x, y, z, rx, ry, rz, s, sy ?? s, sz ?? s)); }
  pop() { this.xf = this.stack.pop() || null; return this; }

  _v(x, y, z) {
    const m = this.xf;
    if (!m) return [x, y, z];
    return [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]];
  }
  _n(x, y, z) {
    const m = this.xf;
    if (!m) return [x, y, z];
    const r = [m[0] * x + m[4] * y + m[8] * z, m[1] * x + m[5] * y + m[9] * z, m[2] * x + m[6] * y + m[10] * z];
    const l = Math.sqrt(r[0] * r[0] + r[1] * r[1] + r[2] * r[2]) || 1; return [r[0] / l, r[1] / l, r[2] / l];
  }
  // Raw triangle with colour [r,g,b] and emissive code e. Optional per-vertex normals.
  tri(a, b, c, col, e = 0, na, nb, nc, uva, uvb, uvc) {
    if (!this.put(a, b, c, col, col, col, e, na, nb, nc, 1e-12)) return;
    if (uva) { if (!this.uv) this.uv = new Array((this.count - 3) * 2).fill(0); this.uv.push(...uva, ...uvb, ...uvc); }
    else if (this.uv) this.uv.push(0, 0, 0, 0, 0, 0);
  }
  // Triangle with a colour per vertex (soft gradients: blush, bellies, baked edges) and per-vertex normals.
  tri3(a, b, c, ca, cb, cc, e = 0, na, nb, nc) {
    if (this.put(a, b, c, ca, cb, cc, e, na, nb, nc, 1e-14) && this.uv) this.uv.push(0, 0, 0, 0, 0, 0);
  }
  // (a million triangles go through here while the game loads, so it makes no little arrays on the way)
  put(a, b, c, ca, cb, cc, e, na, nb, nc, thin) {
    const m = this.xf; let ax = a[0], ay = a[1], az = a[2], bx = b[0], by = b[1], bz = b[2], cx = c[0], cy = c[1], cz = c[2];
    if (m) {
      let x = ax, y = ay, z = az; ax = m[0] * x + m[4] * y + m[8] * z + m[12]; ay = m[1] * x + m[5] * y + m[9] * z + m[13]; az = m[2] * x + m[6] * y + m[10] * z + m[14];
      x = bx; y = by; z = bz; bx = m[0] * x + m[4] * y + m[8] * z + m[12]; by = m[1] * x + m[5] * y + m[9] * z + m[13]; bz = m[2] * x + m[6] * y + m[10] * z + m[14];
      x = cx; y = cy; z = cz; cx = m[0] * x + m[4] * y + m[8] * z + m[12]; cy = m[1] * x + m[5] * y + m[9] * z + m[13]; cz = m[2] * x + m[6] * y + m[10] * z + m[14];
    }
    const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az;
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.sqrt(nx * nx + ny * ny + nz * nz);
    if (!na || thin < 1e-13) { if (l < thin) return false; } if (l > 0) { nx /= l; ny /= l; nz /= l; }
    this.p.push(ax, ay, az, bx, by, bz, cx, cy, cz);
    if (na && nb && nc && !m) this.n.push(na[0], na[1], na[2], nb[0], nb[1], nb[2], nc[0], nc[1], nc[2]);
    else if (na || nb || nc) { const A = na ? this._n(na[0], na[1], na[2]) : [nx, ny, nz], B = nb ? this._n(nb[0], nb[1], nb[2]) : [nx, ny, nz], C = nc ? this._n(nc[0], nc[1], nc[2]) : [nx, ny, nz]; this.n.push(A[0], A[1], A[2], B[0], B[1], B[2], C[0], C[1], C[2]); }
    else this.n.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    this.c.push(ca[0], ca[1], ca[2], e, cb[0], cb[1], cb[2], e, cc[0], cc[1], cc[2], e); this.pids.push(this.pid, this.pid, this.pid);
    return true;
  }
  quad(a, b, c, d, col, e = 0, uv) {
    if (uv) { this.tri(a, b, c, col, e, null, null, null, uv[0], uv[1], uv[2]); this.tri(a, c, d, col, e, null, null, null, uv[0], uv[2], uv[3]); }
    else { this.tri(a, b, c, col, e); this.tri(a, c, d, col, e); }
  }
  // Axis-aligned box centred at (x, y+sy/2, z): y is the BOTTOM.
  // With GQ.bevel on (world props), every edge gets a small 45-degree bevel; the props' normal smoothing turns
  // it into a soft rounded highlight while the big faces stay flat. o.round (a fraction of the smallest side,
  // up to 0.45) asks for a bigger, pillowy bevel (snow caps); o.bevel: 0 keeps an edge crisp.
  box(x, y, z, sx, sy, sz, color, o = {}) {
    if ((GQ.bevel || o.round) && !o.skip && o.bevel !== 0) {
      const mn = Math.min(sx, sy, sz), b = o.round ? Math.min(0.45, o.round) * mn : Math.min(0.06 + 0.04 * mn, 0.16 * mn, 0.22) * GQ.bevel; // bigger shapes, rounder edges
      if (b >= (o.round ? 0.012 : 0.02)) return this.bevelBox(x, y, z, sx, sy, sz, b, color, o);
    }
    this.pid++;
    const c = hexToRgb(color), top = o.top ? hexToRgb(o.top) : c, e = o.e || 0, j = (o.jitter ?? 0.04) * GQ.jit;
    const hx = sx / 2, hz = sz / 2, y0 = y, y1 = y + sy, t = o.taper || 0;
    const tx = hx * (1 - t), tz = hz * (1 - t);
    const p = [[x - hx, y0, z - hz], [x + hx, y0, z - hz], [x + hx, y0, z + hz], [x - hx, y0, z + hz], [x - tx, y1, z - tz], [x + tx, y1, z - tz], [x + tx, y1, z + tz], [x - tx, y1, z + tz]];
    const sh = (col, k) => [col[0] * k, col[1] * k, col[2] * k];
    const faces = [[3, 2, 6, 7], [1, 0, 4, 5], [2, 1, 5, 6], [0, 3, 7, 4], [7, 6, 5, 4], [0, 1, 2, 3]];
    faces.forEach((f, i) => {
      if (o.skip && o.skip.includes(i)) return;
      const col = i === 4 ? top : c;
      this.quad(p[f[0]], p[f[1]], p[f[2]], p[f[3]], sh(col, jit(j)), e);
    });
    return this;
  }
  // A box with every edge bevelled by b (8 corner triangles, 12 edge strips, 6 faces: 44 triangles).
  bevelBox(x, y, z, sx, sy, sz, b, color, o = {}) {
    this.pid++;
    const c = hexToRgb(color), top = o.top ? hexToRgb(o.top) : c, e = o.e || 0, j = (o.jitter ?? 0.04) * GQ.jit, k = jit(j);
    const cs = [c[0] * k, c[1] * k, c[2] * k], ct = [top[0] * k, top[1] * k, top[2] * k];
    const hx = sx / 2, hy = sy / 2, hz = sz / 2, cy = y + hy, t = o.taper || 0;
    // taper: shrink x/z towards the top, as the plain box does
    const P = (px, py, pz) => { const f = 1 - t * ((py - y) / sy); return [x + px * f, cy + (py - cy), z + pz * f]; };
    const pt = (X, Y, Z, ax) => P(X * (ax === 0 ? hx : hx - b), cy + Y * (ax === 1 ? hy : hy - b), Z * (ax === 2 ? hz : hz - b));
    const ctr = [x, cy, z];
    const out = (a, bb, cc, col) => {
      // wind each triangle to face away from the box centre (the shape is convex)
      const ux = bb[0] - a[0], uy = bb[1] - a[1], uz = bb[2] - a[2], vx = cc[0] - a[0], vy = cc[1] - a[1], vz = cc[2] - a[2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const mx = (a[0] + bb[0] + cc[0]) / 3 - ctr[0], my = (a[1] + bb[1] + cc[1]) / 3 - ctr[1], mz = (a[2] + bb[2] + cc[2]) / 3 - ctr[2];
      if (nx * mx + ny * my + nz * mz < 0) this.tri(a, cc, bb, col, e); else this.tri(a, bb, cc, col, e);
    };
    const q4 = (a, bb, cc, d, col) => { out(a, bb, cc, col); out(a, cc, d, col); };
    const S = [-1, 1];
    // faces
    for (const s of S) {
      q4(pt(s, -1, -1, 0), pt(s, 1, -1, 0), pt(s, 1, 1, 0), pt(s, -1, 1, 0), cs);
      q4(pt(-1, s, -1, 1), pt(1, s, -1, 1), pt(1, s, 1, 1), pt(-1, s, 1, 1), s > 0 ? ct : cs);
      q4(pt(-1, -1, s, 2), pt(1, -1, s, 2), pt(1, 1, s, 2), pt(-1, 1, s, 2), cs);
    }
    // edge strips (the ones along the top take the top colour, like snow rounding over the edge)
    for (const a of S) for (const bb of S) {
      q4(pt(a, bb, -1, 0), pt(a, bb, -1, 1), pt(a, bb, 1, 1), pt(a, bb, 1, 0), bb > 0 ? ct : cs); // x-y edges, along z
      q4(pt(-1, a, bb, 1), pt(-1, a, bb, 2), pt(1, a, bb, 2), pt(1, a, bb, 1), a > 0 ? ct : cs); // y-z edges, along x
      q4(pt(a, -1, bb, 0), pt(a, -1, bb, 2), pt(a, 1, bb, 2), pt(a, 1, bb, 0), cs); // x-z edges, along y
    }
    // corners
    for (const a of S) for (const bb of S) for (const cc of S) out(pt(a, bb, cc, 0), pt(a, bb, cc, 1), pt(a, bb, cc, 2), bb > 0 ? ct : cs);
    return this;
  }
  // Cylinder/cone along +Y from y. seg sides. Caps on by default. With GQ.bevel on, capped cylinders get a
  // bevelled rim top and bottom (logs, posts, towers, chimneys read as soft, turned shapes).
  cyl(x, y, z, rTop, rBot, h, seg, color, o = {}) {
    if (GQ.bevel && o.caps !== false && o.bevel !== 0 && !o.smooth && rTop > 0.07 && rBot > 0.07 && h > 0.12) {
      const b = Math.min(0.09, 0.18 * Math.min(rTop, rBot, h)) * GQ.bevel;
      if (b >= 0.015) return this.bevelCyl(x, y, z, rTop, rBot, h, seg, b, color, o);
    }
    this.pid++;
    seg = segs(seg);
    const c = hexToRgb(color), e = o.e || 0, j = (o.jitter ?? 0.04) * GQ.jit, a0 = o.a0 || 0;
    const top = o.top ? hexToRgb(o.top) : c;
    const smooth = o.smooth;
    for (let i = 0; i < seg; i++) {
      const a = a0 + (i / seg) * Math.PI * 2, b = a0 + ((i + 1) / seg) * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
      const p0 = [x + ca * rBot, y, z + sa * rBot], p1 = [x + cb * rBot, y, z + sb * rBot];
      const p2 = [x + cb * rTop, y + h, z + sb * rTop], p3 = [x + ca * rTop, y + h, z + sa * rTop];
      const k = jit(j), col = [c[0] * k, c[1] * k, c[2] * k];
      if (smooth) {
        const sl = (rBot - rTop) / h;
        const na = [ca, sl, sa], nb = [cb, sl, sb];
        if (rTop > 1e-4) { this.tri(p0, p2, p1, col, e, na, nb, nb); this.tri(p0, p3, p2, col, e, na, na, nb); }
        else this.tri(p0, p3, p1, col, e, na, na, nb);
      } else if (rTop > 1e-4) this.quad(p0, p3, p2, p1, col, e);
      else this.tri(p0, p3, p1, col, e);
      if (o.caps !== false) {
        if (rTop > 1e-4 && o.capTop !== false) this.tri([x, y + h, z], p2, p3, top, e);
        if (rBot > 1e-4 && o.capBot !== false) this.tri([x, y, z], p0, p1, c, e);
      }
    }
    return this;
  }
  bevelCyl(x, y, z, rTop, rBot, h, seg, b, color, o = {}) {
    this.pid++;
    seg = segs(seg);
    const c = hexToRgb(color), e = o.e || 0, j = (o.jitter ?? 0.04) * GQ.jit, a0 = o.a0 || 0, kk = jit(j);
    const cs = [c[0] * kk, c[1] * kk, c[2] * kk], top = o.top ? hexToRgb(o.top) : c, ct = [top[0] * kk, top[1] * kk, top[2] * kk];
    // rings bottom to top: cap edge, rim, rim, cap edge
    const R = [[rBot - b, y], [rBot, y + b], [rTop, y + h - b], [rTop - b, y + h]];
    const ring = (k, a) => [x + Math.cos(a) * R[k][0], R[k][1], z + Math.sin(a) * R[k][0]];
    for (let i = 0; i < seg; i++) {
      const a = a0 + (i / seg) * Math.PI * 2, bA = a0 + ((i + 1) / seg) * Math.PI * 2;
      for (let k = 0; k < 3; k++) this.quad(ring(k, a), ring(k + 1, a), ring(k + 1, bA), ring(k, bA), k === 2 ? ct : cs, e);
      if (o.capTop !== false) this.tri([x, y + h, z], ring(3, bA), ring(3, a), ct, e);
      if (o.capBot !== false) this.tri([x, y, z], ring(0, a), ring(0, bA), cs, e);
    }
    return this;
  }
  cone(x, y, z, r, h, seg, color, o) { return this.cyl(x, y, z, 0, r, h, seg, color, o); }
  // Sphere centred at (x,y,z). detail 0..2. o.sx/sy/sz squash; o.noise displaces; o.smooth.
  sphere(x, y, z, r, color, o = {}) {
    this.pid++;
    let det = o.detail ?? 1;
    // soft world: snow lumps and drifts big enough to notice get one more level (round, not diamond-shaped)
    if (GQ.bevel && det === 0 && r * Math.max(o.sx || 1, o.sz || 1) >= 0.15 && typeof color === 'string') { const q = hexToRgb(color); if (Math.min(q[0], q[1], q[2]) > 0.8) det = 1; }
    if (GQ.detail && r >= 0.03) det = Math.min(r >= GQ.minR ? 3 : 2, det + GQ.detail);
    if (GQ.cap !== undefined) det = Math.min(det, r >= 0.12 ? GQ.cap : GQ.cap - 1 < 0 ? 0 : GQ.cap - 1); // level-of-detail cap
    const { v, f } = icosphere(det);
    const c = typeof color === 'function' ? null : hexToRgb(color), e = o.e || 0, j = (o.jitter ?? 0.05) * GQ.jit;
    const sx = (o.sx ?? 1) * r, sy = (o.sy ?? 1) * r, sz = (o.sz ?? 1) * r;
    const disp = (p) => {
      let k = 1;
      if (o.noise) k += Math.sin(p[0] * 12.9 + p[1] * 7.1) * Math.cos(p[2] * 9.3 + p[0] * 3.7) * o.noise;
      if (o.cut !== undefined && p[1] < o.cut) return [p[0] * sx * k, o.cut * sy, p[2] * sz * k];
      return [p[0] * sx * k + x, p[1] * sy * k + y, p[2] * sz * k + z];
    };
    for (const [a, b, d] of f) {
      let A = disp(v[a]), B = disp(v[b]), D = disp(v[d]);
      if (o.cut !== undefined) { A = fixCut(A, v[a], o, x, y, z, sx, sz); B = fixCut(B, v[b], o, x, y, z, sx, sz); D = fixCut(D, v[d], o, x, y, z, sx, sz); }
      let col = c;
      if (!c) { const cy = (v[a][1] + v[b][1] + v[d][1]) / 3, cx = (v[a][0] + v[b][0] + v[d][0]) / 3, cz = (v[a][2] + v[b][2] + v[d][2]) / 3; col = hexToRgb(color(cx, cy, cz)); }
      const k = jit(j);
      col = [col[0] * k, col[1] * k, col[2] * k];
      if (o.smooth) this.tri(A, B, D, col, e, v[a].map((q, i) => q / [sx, sy, sz][i]), v[b].map((q, i) => q / [sx, sy, sz][i]), v[d].map((q, i) => q / [sx, sy, sz][i]));
      else this.tri(A, B, D, col, e);
    }
    return this;
  }
  // Torus in the XZ plane around (x,y,z). o.arc limits sweep (radians).
  torus(x, y, z, R, r, segR, segr, color, o = {}) {
    this.pid++;
    segR = segs(segR); segr = segs(segr);
    const c = hexToRgb(color), e = o.e || 0, arc = o.arc ?? Math.PI * 2, j = (o.jitter ?? 0.04) * GQ.jit;
    const P = (i, k) => {
      const a = (i / segR) * arc + (o.a0 || 0), b = (k / segr) * Math.PI * 2;
      const rr = R + Math.cos(b) * r;
      return [x + Math.cos(a) * rr, y + Math.sin(b) * r, z + Math.sin(a) * rr];
    };
    for (let i = 0; i < segR; i++) for (let k = 0; k < segr; k++) {
      const kk = jit(j), col = o.stripe && i % 2 ? hexToRgb(o.stripe) : c;
      this.quad(P(i, k), P(i, k + 1), P(i + 1, k + 1), P(i + 1, k), [col[0] * kk, col[1] * kk, col[2] * kk], e);
    }
    return this;
  }
  // Lathe a profile [[radius, y], ...] around Y.
  lathe(x, y, z, prof, seg, color, o = {}) {
    this.pid++;
    seg = segs(seg);
    const e = o.e || 0, j = (o.jitter ?? 0.04) * GQ.jit;
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * Math.PI * 2, b = ((i + 1) / seg) * Math.PI * 2;
      for (let k = 0; k < prof.length - 1; k++) {
        const [r0, y0] = prof[k], [r1, y1] = prof[k + 1];
        const p0 = [x + Math.cos(a) * r0, y + y0, z + Math.sin(a) * r0], p1 = [x + Math.cos(b) * r0, y + y0, z + Math.sin(b) * r0];
        const p2 = [x + Math.cos(b) * r1, y + y1, z + Math.sin(b) * r1], p3 = [x + Math.cos(a) * r1, y + y1, z + Math.sin(a) * r1];
        const col0 = typeof color === 'function' ? hexToRgb(color(k, i)) : hexToRgb(color);
        const kk = jit(j), col = [col0[0] * kk, col0[1] * kk, col0[2] * kk];
        if (r0 < 1e-4) this.tri(p0, p3, p2, col, e);
        else if (r1 < 1e-4) this.tri(p0, p3, p1, col, e);
        else this.quad(p0, p3, p2, p1, col, e);
      }
    }
    return this;
  }
  // Gable roof (triangular prism) with ridge along X. y = eave height.
  roof(x, y, z, w, d, h, color, o = {}) {
    if (GQ.bevel && !o.thin) return this.thickRoof(x, y, z, w, d, h, color, o);
    const c = hexToRgb(color), hw = w / 2, hd = d / 2, side = o.side ? hexToRgb(o.side) : c;
    const a = [x - hw, y, z - hd], b = [x + hw, y, z - hd], cc = [x + hw, y, z + hd], dd = [x - hw, y, z + hd];
    const ra = [x - hw, y + h, z], rb = [x + hw, y + h, z];
    this.quad(a, ra, rb, b, c); this.quad(cc, rb, ra, dd, c);
    this.tri(dd, ra, a, side); this.tri(b, rb, cc, side);
    if (o.bottom ?? !o.snowy) this.quad(a, b, cc, dd, side); // (closed underneath: no daylight between it and the walls)
    return this;
  }
  // A storybook roof: two thick slopes with softly rounded edges meeting at the ridge (instead of two paper-thin
  // planes), the gable ends filled in the wall colour underneath. A near-white roof is a snow layer: thicker,
  // pillowy edges, no gables, so it sits on the roof below like a soft blanket.
  thickRoof(x, y, z, w, d, h, color, o = {}) {
    const rgb = hexToRgb(color), snow = o.snow ?? (Math.min(rgb[0], rgb[1], rgb[2]) > 0.84 && Math.max(rgb[0], rgb[1], rgb[2]) - Math.min(rgb[0], rgb[1], rgb[2]) < 0.12);
    const hd = d / 2, L = Math.hypot(hd, h), ang = Math.atan2(h, hd);
    const t = o.t ?? (snow ? Math.min(0.26, 0.09 + 0.025 * Math.max(w, d)) : Math.min(0.2, 0.07 + 0.02 * Math.max(w, d)));
    const over = t * 0.9; // reach past the ridge so the two slopes meet without a gap
    for (const s of [-1, 1]) {
      // slab whose top face lies in the original slope plane: centre on the slope, pushed in by t/2
      const n = [0, hd / L, s * h / L], mz = z + s * hd / 2, my = y + h / 2;
      this.pushT(x - n[0] * t / 2, my - n[1] * t / 2, mz - n[2] * t / 2, 0, s * ang);
      // a little beyond the ridge (towards it), then the slab
      this.box(0, -t / 2, -s * over / 2, w, t, L + over, color, { round: snow ? 0.45 : 0.3, jitter: o.jitter ?? 0.02 });
      this.pop();
    }
    if (!snow && o.gables !== false) {
      const c = hexToRgb(o.side || color), hw = w / 2 - 0.02;
      const a = [x - hw, y, z - hd], bb = [x + hw, y, z - hd], cc = [x + hw, y, z + hd], dd = [x - hw, y, z + hd];
      const ra = [x - hw, y + h - t * 0.6, z], rb = [x + hw, y + h - t * 0.6, z];
      this.tri(dd, ra, a, c); this.tri(bb, rb, cc, c);
      // the boards under the eaves, closing it off: the walls (built up to y) meet these, not a slit of daylight
      this.box(x, y - 0.07, z, w - 0.06, 0.13, Math.max(0.1, d - 0.46), o.side || color, { jitter: 0, bevel: 0 });
    }
    return this;
  }
  // Arbitrary extruded polygon (XZ outline) from y0 to y1.
  prism(pts, y0, y1, color, o = {}) {
    const c = hexToRgb(color), top = o.top ? hexToRgb(o.top) : c;
    for (let i = 0; i < pts.length; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % pts.length];
      this.quad([ax, y0, az], [ax, y1, az], [bx, y1, bz], [bx, y0, bz], c, o.e || 0);
    }
    for (let i = 1; i < pts.length - 1; i++) {
      this.tri([pts[0][0], y1, pts[0][1]], [pts[i + 1][0], y1, pts[i + 1][1]], [pts[i][0], y1, pts[i][1]], top, o.e || 0);
      if (o.bottom) this.tri([pts[0][0], y0, pts[0][1]], [pts[i][0], y0, pts[i][1]], [pts[i + 1][0], y0, pts[i + 1][1]], c, o.e || 0);
    }
    return this;
  }
  // Append another builder (its vertices already in its own space) through the current transform.
  merge(other) {
    const P = other.p, N = other.n, C = other.c;
    for (let i = 0; i < P.length; i += 3) {
      const v = this._v(P[i], P[i + 1], P[i + 2]), n = this._n(N[i], N[i + 1], N[i + 2]);
      this.p.push(v[0], v[1], v[2]); this.n.push(n[0], n[1], n[2]);
      const ci = (i / 3) * 4; this.c.push(C[ci], C[ci + 1], C[ci + 2], C[ci + 3]);
      this.pids.push(this.pid + 1 + ((other.pids && other.pids[i / 3]) | 0));
    }
    this.pid += 1 + (other.pid | 0);
    if (other.uv || this.uv) {
      if (!this.uv) this.uv = new Array((this.count - other.count) * 2).fill(0);
      if (other.uv) this.uv.push(...other.uv); else for (let i = 0; i < other.count; i++) this.uv.push(0, 0);
    }
    return this;
  }
  // Baked soft shading: darken vertices tucked into creases (where one shape sinks into or sits
  // against another) and, gently, toward the bottom of the part, as if light can't quite reach.
  // Works on unique positions (shared corners get one value). o.r: reach, o.k: strength, o.grad: bottom darkening.
  bakeAO(o = {}) {
    const P = this.p, N = this.n, Cc = this.c, ids = this.pids, n = this.count;
    if (!n || ids.length !== n) return this;
    const R = o.r ?? 0.06, K = o.k ?? 1.0, grad = o.grad ?? 0.14, Q = 2000;
    // unique positions with averaged normals
    // (a table of whole numbers, like smoothNormals: this shades every face in the village while the game loads)
    let cap = 256; while (cap < n * 2) cap *= 2; const slot = new Int32Array(cap).fill(-1), at = new Int32Array(n * 4);
    const uIdx = new Int32Array(n), ux = [], uy = [], uz = [], nx = [], ny = [], nz = [], up = [];
    for (let i = 0; i < n; i++) {
      const o3 = i * 3, x = Math.round(P[o3] * Q), y = Math.round(P[o3 + 1] * Q), z = Math.round(P[o3 + 2] * Q), d = ids[i] & 1023; let u = -1;
      let h = Math.imul(Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791) ^ Math.imul(d, 25165843), 0x9e3779b1); h = (h ^ (h >>> 15)) & (cap - 1);
      for (;;) { const j = slot[h]; if (j < 0) break; if (at[j * 4] === x && at[j * 4 + 1] === y && at[j * 4 + 2] === z && at[j * 4 + 3] === d) { u = j; break; } h = (h + 1) & (cap - 1); }
      if (u < 0) { u = ux.length; slot[h] = u; at[u * 4] = x; at[u * 4 + 1] = y; at[u * 4 + 2] = z; at[u * 4 + 3] = d; ux.push(P[o3]); uy.push(P[o3 + 1]); uz.push(P[o3 + 2]); nx.push(0); ny.push(0); nz.push(0); up.push(ids[i]); }
      nx[u] += N[o3]; ny[u] += N[o3 + 1]; nz[u] += N[o3 + 2]; uIdx[i] = u;
    }
    // only shapes of some size cast soft shadows: little decals (eyes, buttons, blush) shouldn't smudge what's under them
    const big = new Map(), minSz = o.minSize ?? 0.1;
    { const bb = new Map(); for (let u = 0; u < ux.length; u++) { let q = bb.get(up[u]); if (!q) bb.set(up[u], (q = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9])); q[0] = Math.min(q[0], ux[u]); q[1] = Math.min(q[1], uy[u]); q[2] = Math.min(q[2], uz[u]); q[3] = Math.max(q[3], ux[u]); q[4] = Math.max(q[4], uy[u]); q[5] = Math.max(q[5], uz[u]); }
      for (const [id, q] of bb) big.set(id, Math.max(q[3] - q[0], q[4] - q[1], q[5] - q[2]) >= minSz); }
    const m = ux.length, inv = 1 / R, grid = new Map();
    const key3 = (x, y, z) => ((((x + 512) & 1023) << 20) | (((y + 512) & 1023) << 10) | ((z + 512) & 1023)), cell = (x, y, z) => key3(Math.floor(x * inv), Math.floor(y * inv), Math.floor(z * inv));
    let minY = Infinity, maxY = -Infinity;
    for (let u = 0; u < m; u++) {
      const l = Math.hypot(nx[u], ny[u], nz[u]) || 1; nx[u] /= l; ny[u] /= l; nz[u] /= l;
      if (big.get(up[u]) && u % 3 === 0) { const k = cell(ux[u], uy[u], uz[u]); let a = grid.get(k); if (!a) grid.set(k, (a = [])); a.push(u); }
      if (uy[u] < minY) minY = uy[u]; if (uy[u] > maxY) maxY = uy[u];
    }
    const shade = new Float32Array(m), round = new Map(); // (round: who's in the 27 cells about a cell, looked up once for all the corners in it)
    for (let u = 0; u < m; u++) {
      const cx = Math.floor(ux[u] * inv), cy = Math.floor(uy[u] * inv), cz = Math.floor(uz[u] * inv), ck = key3(cx, cy, cz); let near = round.get(ck);
      if (!near) { near = []; for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) { const a = grid.get(key3(cx + dx, cy + dy, cz + dz)); if (a) near.push(a); } round.set(ck, near); }
      let occ = 0;
      for (let q = 0; q < near.length; q++) {
        const a = near[q];
        for (let w = 0; w < a.length; w++) { const v = a[w];
          if (up[v] === up[u]) continue;
          const ddx = ux[v] - ux[u], ddy = uy[v] - uy[u], ddz = uz[v] - uz[u], q = ddx * ddx + ddy * ddy + ddz * ddz;
          if (q > R * R || q < 1e-12) continue; const d = Math.sqrt(q);
          const facing = (ddx * nx[u] + ddy * ny[u] + ddz * nz[u]) / d;
          if (facing < -0.2) continue;
          occ += (1 - d / R) * (0.35 + 0.65 * Math.max(0, facing));
        }
      }
      const g = maxY > minY ? (uy[u] - minY) / (maxY - minY) : 1;
      shade[u] = (1 - Math.min(o.max ?? 0.34, occ * K * 0.24)) * (1 - grad * (1 - g) * (1 - g));
    }
    for (let i = 0; i < n; i++) { const k = shade[uIdx[i]], o4 = i * 4; Cc[o4] *= k; Cc[o4 + 1] *= k; Cc[o4 + 2] *= k; }
    return this;
  }
  // Recompute normals smoothly across shared vertex positions, keeping hard edges whose
  // faces meet at more than `crease` degrees (boxes stay crisp, spheres/cones turn round).
  // Only vertices from index `start` onward are affected (so props can be smoothed as they are added).
  smoothNormals(crease = 60, start = 0) {
    const P = this.p, N = this.n, n = P.length / 3;
    if (n <= start) return this;
    const cosT = Math.cos((crease * Math.PI) / 180);
    const cnt = n - start;
    const fa = new Float32Array(cnt * 3), fu = new Float32Array(cnt * 3);
    for (let v = start; v + 2 < n; v += 3) {
      const a = v * 3, b = a + 3, c = a + 6;
      const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2];
      const vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
      for (let k = 0; k < 3; k++) {
        const o = (v - start + k) * 3;
        fa[o] = nx; fa[o + 1] = ny; fa[o + 2] = nz;
        fu[o] = nx / l; fu[o + 1] = ny / l; fu[o + 2] = nz / l;
      }
    }
    // corners in the same place, chained together (plain number arrays: this runs over every corner in the game while
    // it's loading, and used to be the slowest part of it)
    const Q = 2000; let cap = 256; while (cap < cnt * 2) cap *= 2; const head = new Int32Array(cap).fill(-1), next = new Int32Array(cnt), at = new Int32Array(cnt * 3), heads = new Int32Array(cnt); let nh = 0;
    for (let i = 0; i < cnt; i++) {
      const o = (start + i) * 3, x = Math.round(P[o] * Q), y = Math.round(P[o + 1] * Q), z = Math.round(P[o + 2] * Q); at[i * 3] = x; at[i * 3 + 1] = y; at[i * 3 + 2] = z;
      let h = Math.imul(Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791), 0x9e3779b1); h = (h ^ (h >>> 15)) & (cap - 1);
      for (;;) { const j = head[h]; if (j < 0) { head[h] = i; next[i] = -1; heads[nh++] = h; break; } if (at[j * 3] === x && at[j * 3 + 1] === y && at[j * 3 + 2] === z) { next[i] = next[j]; next[j] = i; break; } h = (h + 1) & (cap - 1); }
    }
    for (let k = 0; k < nh; k++) for (let i = head[heads[k]], first = i; i >= 0; i = next[i]) {
      const oi = i * 3, pi = (start + i) * 3, ax = fu[oi], ay = fu[oi + 1], az = fu[oi + 2]; let sx = 0, sy = 0, sz = 0;
      for (let j = first; j >= 0; j = next[j]) { const oj = j * 3; if (ax * fu[oj] + ay * fu[oj + 1] + az * fu[oj + 2] < cosT) continue; sx += fa[oj]; sy += fa[oj + 1]; sz += fa[oj + 2]; }
      const l = Math.sqrt(sx * sx + sy * sy + sz * sz);
      if (l > 1e-9) { N[pi] = sx / l; N[pi + 1] = sy / l; N[pi + 2] = sz / l; }
    }
    return this;
  }
  // Raw vertex with explicit normal and colour (used by smooth terrain).
  vert(x, y, z, nx, ny, nz, r, g, b, e = 0) {
    this.p.push(x, y, z); this.n.push(nx, ny, nz); this.c.push(r, g, b, e); this.pids.push(this.pid);
    if (this.uv) this.uv.push(0, 0);
  }
  // Pack into typed arrays: 20-byte interleaved vertices (pos f32x3, normal i8x4, colour u8x4)
  pack() {
    const n = this.count, buf = new ArrayBuffer(n * 20), f = new Float32Array(buf), i8 = new Int8Array(buf), u8 = new Uint8Array(buf);
    let minx = Infinity, miny = Infinity, minz = Infinity, maxx = -Infinity, maxy = -Infinity, maxz = -Infinity; const P = this.p, N = this.n, K = this.c, by = (v) => (v <= 0 ? 0 : v >= 1 ? 255 : (v * 255 + 0.5) | 0);
    for (let i = 0; i < n; i++) {
      const a = i * 3, k = i * 4, o = i * 20, x = P[a], y = P[a + 1], z = P[a + 2];
      f[i * 5] = x; f[i * 5 + 1] = y; f[i * 5 + 2] = z;
      if (x < minx) minx = x; if (y < miny) miny = y; if (z < minz) minz = z; if (x > maxx) maxx = x; if (y > maxy) maxy = y; if (z > maxz) maxz = z;
      i8[o + 12] = Math.round(N[a] * 127); i8[o + 13] = Math.round(N[a + 1] * 127); i8[o + 14] = Math.round(N[a + 2] * 127);
      u8[o + 16] = by(K[k]); u8[o + 17] = by(K[k + 1]); u8[o + 18] = by(K[k + 2]); u8[o + 19] = by(K[k + 3]);
    }
    const c = [(minx + maxx) / 2, (miny + maxy) / 2, (minz + maxz) / 2];
    let r = 0;
    for (let i = 0; i < n * 3; i += 3) { const x = P[i] - c[0], y = P[i + 1] - c[1], z = P[i + 2] - c[2], q = x * x + y * y + z * z; if (q > r) r = q; } r = Math.sqrt(r);
    return { buf, count: n, bounds: { c, r }, uv: this.uv ? new Float32Array(this.uv) : null };
  }
}

function fixCut(P, v, o, x, y, z, sx, sz) {
  if (v[1] < o.cut) return [v[0] * sx + x, o.cut * (o.sy ?? 1) + y, v[2] * sz + z];
  return P;
}
