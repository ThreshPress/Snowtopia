// Sculpting tools for characters (v0.12): smooth, high-resolution surfaces with soft colour gradients, the
// way a model made in Blender looks, instead of stuck-together low-poly balls.
//  - surface(): the core. A grid of points from a function, with smooth normals and a colour per vertex.
//  - blob(): a smooth ellipsoid you can push and pull (cheeks, bellies, pear shapes), coloured by direction.
//  - latheS(): a smooth turned shape from a profile (hats, sleeves, carrots, tunics), with scalloped hems.
//  - tube(): a smooth tube along a curve (hair locks, icing, antlers, twigs, scarves) with round ends.
//  - bandSphere(): a sphere coloured in crisp rings around an axis (eyeballs: pupil, iris, white).
//  - eye(): a proper cartoon eye: eyeball, iris with a dark rim and a light centre, pupil, two catch-lights,
//    and skin eyelids with a lash line (the lids are what make a face look alive).
//  - patch()/oval()/brow(): flush decals on a face (mouths, cheeks, brows), following its curve.
// Resolution follows the global quality (GQ.seg): characters are built at full size near the camera and with
// about a third of the segments for the far-away build.
import { GB, GQ, SURF, EMIT } from '../../engine/geometry.js';
import { hexToRgb } from '../../engine/math3d.js';

export const TAU = Math.PI * 2;
export { SURF, EMIT };
export const rgb = (c) => (typeof c === 'string' ? hexToRgb(c) : c);
export const mixc = (a, b, t) => { const A = rgb(a), B = rgb(b); return [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t]; };
export const hexOf = (c) => { const v = rgb(c); return '#' + v.map((x) => Math.max(0, Math.min(255, Math.round(x * 255))).toString(16).padStart(2, '0')).join(''); };
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
// segments scaled by the build quality (full near the camera, a third far away)
// the far-away build leaves out the tiniest details (freckles, lashes, little bells)
export const lowRes = () => (GQ.seg || 1) < 1;
export const res = (n, min = 3) => Math.max(min, Math.round(n * clamp((GQ.seg || 1) / 2, 0.3, 1.25)));
const norm = (v) => { const l = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// The core: a (U+1) x (V+1) grid of points. pos(u, v) -> [x,y,z]; out(u, v, p) -> a rough outward direction
// (used to orient normals and faces, and as the normal where the grid pinches to a point); col(u, v) -> colour.
export function surface(g, U, V, pos, col, o = {}) {
  g.pid++;
  const e = o.e || 0, wrap = !!o.wrapU, P = [], C = [], N = [];
  const cf = typeof col === 'function' ? col : null, c0 = cf ? null : rgb(col);
  for (let j = 0; j <= V; j++) for (let i = 0; i <= U; i++) { const u = i / U, v = j / V; P.push(pos(u, v)); C.push(cf ? rgb(cf(u, v)) : c0); }
  const at = (i, j) => { if (wrap) i = ((i % U) + U) % U; else i = clamp(i, 0, U); j = clamp(j, 0, V); return P[j * (U + 1) + i]; };
  for (let j = 0; j <= V; j++) for (let i = 0; i <= U; i++) {
    const p = P[j * (U + 1) + i];
    let n = cross(sub(at(i + 1, j), at(i - 1, j)), sub(at(i, j + 1), at(i, j - 1)));
    const ref = o.out ? o.out(i / U, j / V, p) : [0, 1, 0];
    if (n[0] * n[0] + n[1] * n[1] + n[2] * n[2] < 1e-20) n = ref;
    n = norm(n);
    if (dot(n, ref) < 0) n = [-n[0], -n[1], -n[2]];
    N.push(o.flip ? [-n[0], -n[1], -n[2]] : n);
  }
  const idx = (i, j) => j * (U + 1) + i;
  const T = (a, b, c) => {
    // wind each triangle so it faces the way its normals point (back faces are culled)
    const fa = cross(sub(P[b], P[a]), sub(P[c], P[a])), nn = [N[a][0] + N[b][0] + N[c][0], N[a][1] + N[b][1] + N[c][1], N[a][2] + N[b][2] + N[c][2]];
    if (dot(fa, nn) < 0) { const t = b; b = c; c = t; }
    g.tri3(P[a], P[b], P[c], C[a], C[b], C[c], e, N[a], N[b], N[c]);
  };
  for (let j = 0; j < V; j++) for (let i = 0; i < U; i++) {
    if (o.keep && !o.keep((i + 0.5) / U, (j + 0.5) / V)) continue;
    const a = idx(i, j), b = idx(i + 1, j), c = idx(i + 1, j + 1), d = idx(i, j + 1);
    T(a, b, c); T(a, c, d);
  }
  return g;
}

// A smooth ellipsoid. o: c [x,y,z], r [rx,ry,rz], seg, rings, col (hex or fn(d, p) of the unit direction d),
// e (surface code), push(d) -> radius multiplier (or [mx,my,mz] per axis), off(d) -> [dx,dy,dz] offset,
// cut: flatten everything below this y, keep(d) -> false to leave that bit out.
export function blob(g, o) {
  const [cx, cy, cz] = o.c || [0, 0, 0], r = typeof o.r === 'number' ? [o.r, o.r, o.r] : o.r;
  const big = Math.max(r[0], r[1], r[2]) >= 0.06, U = res(o.seg || 32, big ? 8 : 5), V = res(o.rings || 20, big ? 5 : 3);
  const dir = (u, v) => { const ph = u * TAU, th = v * Math.PI; return [Math.sin(th) * Math.sin(ph), Math.cos(th), Math.sin(th) * Math.cos(ph)]; };
  const pos = (u, v) => {
    const d = dir(u, v);
    let k = o.push ? o.push(d) : 1; if (typeof k === 'number') k = [k, k, k];
    let p = [cx + d[0] * r[0] * k[0], cy + d[1] * r[1] * k[1], cz + d[2] * r[2] * k[2]];
    if (o.off) { const q = o.off(d); p = [p[0] + q[0], p[1] + q[1], p[2] + q[2]]; }
    if (o.cut !== undefined && p[1] < o.cut) p[1] = o.cut;
    return p;
  };
  const col = typeof o.col === 'function' ? (u, v) => o.col(dir(u, v), pos(u, v)) : o.col;
  return surface(g, U, V, pos, col, { e: o.e, wrapU: true, out: (u, v, p) => { const d = dir(u, v); return v < 0.001 ? [0, 1, 0] : v > 0.999 ? [0, -1, 0] : [d[0] / r[0], d[1] / r[1], d[2] / r[2]]; }, keep: o.keep ? (u, v) => o.keep(dir(u, v)) : null });
}

// Catmull-Rom through a list of points (any dimension), sub steps per span.
export function spline(pts, sub = 6) {
  if (pts.length < 3) { const out = []; for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < sub; k++) { const t = k / sub; out.push(pts[i].map((a, j) => a + (pts[i + 1][j] - a) * t)); } out.push(pts[pts.length - 1]); return out; }
  const out = [], n = pts.length;
  for (let i = 0; i < n - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(n - 1, i + 2)];
    for (let k = 0; k < sub; k++) {
      const t = k / sub, t2 = t * t, t3 = t2 * t;
      out.push(p1.map((_, j) => 0.5 * ((2 * p1[j]) + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3)));
    }
  }
  out.push(pts[n - 1]);
  return out;
}

// A smooth turned shape: profile [[radius, y], ...] (smoothed), seg around. o: c, sx/sz (flatten), col(t, a)
// or hex, e, wave(a, t) -> [dr, dy] (scallops, pointy hems), sub (smoothing steps), a0/arc (part of a turn).
export function latheS(g, prof, o = {}) {
  const pts = o.raw ? prof : spline(prof, o.sub || (lowRes() ? 2 : 3)), [cx, cy, cz] = o.c || [0, 0, 0], sx = o.sx ?? 1, sz = o.sz ?? 1;
  const U = res(o.seg || 24, 6), V = pts.length - 1, arc = o.arc ?? TAU, a0 = o.a0 || 0;
  const pos = (u, v) => {
    const k = Math.round(v * V), a = a0 + u * arc; let [r, y] = pts[k];
    if (o.wave) { const w = o.wave(a, k / V); r += w[0]; y += w[1]; }
    return [cx + Math.sin(a) * r * sx, cy + y, cz + Math.cos(a) * r * sz];
  };
  const col = typeof o.col === 'function' ? (u, v) => o.col(Math.round(v * V) / V, a0 + u * arc) : o.col;
  return surface(g, U, V, pos, col, { e: o.e, wrapU: arc >= TAU - 1e-6, out: (u, v, p) => [p[0] - cx, 0.0001, p[2] - cz] });
}

// A smooth tube along a curve. pts [[x,y,z], ...] (smoothed), r number or fn(t), o: seg, sub, col (hex or
// fn(t, a)), e, caps ('round' both ends, 'start', 'end', or none), sx (flatten the cross-section), twist.
export function tube(g, pts, r, o = {}) {
  const P = o.raw ? pts : spline(pts, o.sub || 3), M = P.length, rf = typeof r === 'function' ? r : () => r;
  const U = res(o.seg || 10, 4), caps = o.caps ?? 'round', capN = lowRes() ? 1 : res(3, 2);
  // tangents and parallel-transported frames
  const Tg = P.map((p, i) => norm(sub(P[Math.min(M - 1, i + 1)], P[Math.max(0, i - 1)])));
  let ref = Math.abs(Tg[0][1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  let Nn = norm(cross(cross(Tg[0], ref), Tg[0]));
  const F = [];
  for (let i = 0; i < M; i++) {
    if (i > 0) { const t = Tg[i]; Nn = norm(sub(Nn, t.map((x) => x * dot(Nn, t)))); }
    F.push([Nn, norm(cross(Tg[i], Nn))]);
  }
  // rings: optional round caps made of shrinking rings past each end
  const rings = [];
  const add = (c, t, rad, fr, s) => rings.push({ c, t, rad, fr, s });
  const r0 = rf(0), r1 = rf(1);
  if (caps === 'round' || caps === 'start') for (let k = capN; k >= 1; k--) { const a = (k / capN) * Math.PI / 2; add(sub(P[0], Tg[0].map((x) => x * r0 * Math.sin(a))), 0, r0 * Math.cos(a), F[0], -1); }
  for (let i = 0; i < M; i++) add(P[i], i / (M - 1), rf(i / (M - 1)), F[i], 0);
  if (caps === 'round' || caps === 'end') for (let k = 1; k <= capN; k++) { const a = (k / capN) * Math.PI / 2; add(P[M - 1].map((x, j) => x + Tg[M - 1][j] * r1 * Math.sin(a)), 1, r1 * Math.cos(a), F[M - 1], 1); }
  const V = rings.length - 1, sx = o.sx ?? 1, tw = o.twist || 0;
  const pos = (u, v) => {
    const R = rings[Math.round(v * V)], a = u * TAU + tw * R.t, [n1, n2] = R.fr, ca = Math.cos(a) * R.rad * sx, sa = Math.sin(a) * R.rad;
    return [R.c[0] + n1[0] * ca + n2[0] * sa, R.c[1] + n1[1] * ca + n2[1] * sa, R.c[2] + n1[2] * ca + n2[2] * sa];
  };
  const col = typeof o.col === 'function' ? (u, v) => o.col(rings[Math.round(v * V)].t, u * TAU) : o.col;
  return surface(g, U, V, pos, col, { e: o.e, wrapU: true, out: (u, v, p) => { const R = rings[Math.round(v * V)]; const d = sub(p, R.c); if (R.rad < 1e-6 || Math.hypot(...d) < 1e-7) { const i = Math.round(v * V) <= capN ? 0 : M - 1; return R.s ? Tg[i].map((x) => x * R.s) : d; } return d; } });
}

// A sphere coloured in crisp rings around local +Z. stops: [[angle from +Z, colour], ...] in order (repeat an
// angle with a new colour for a hard edge); it covers from the first stop's angle to the last's.
// o: r, s [sx,sy,sz], seg, e, sub (rings per span).
export function bandSphere(g, stops, o = {}) {
  const r = o.r ?? 1, [sx, sy, sz] = o.s || [1, 1, 1], U = res(o.seg || 22, 7), list = [];
  for (let i = 0; i < stops.length - 1; i++) {
    const [a0, c0] = stops[i], [a1, c1] = stops[i + 1];
    if (a1 - a0 < 1e-6) continue;
    const n = Math.max(1, Math.round(((a1 - a0) / Math.PI) * res(o.rings || 14, 4)));
    for (let k = 0; k <= n; k++) { if (k === 0 && list.length && list[list.length - 1].a === a0 && list[list.length - 1].c === c0) continue; list.push({ a: a0 + ((a1 - a0) * k) / n, c: mixc(c0, c1, k / n) }); }
  }
  // each consecutive pair of rings is its own strip, so colour changes between strips stay crisp
  g.pid++;
  const pid = g.pid;
  for (let k = 0; k < list.length - 1; k++) {
    const A = list[k], B = list[k + 1];
    if (B.a - A.a < 1e-7) continue;
    surface(g, U, 1, (u, v) => { const th = v ? B.a : A.a, ph = u * TAU; return [Math.sin(th) * Math.cos(ph) * r * sx, Math.sin(th) * Math.sin(ph) * r * sy, Math.cos(th) * r * sz]; },
      (u, v) => (v ? B.c : A.c), { e: o.e, wrapU: true, out: (u, v, p) => [p[0] / (sx * sx), p[1] / (sy * sy), p[2] / (sz * sz)] });
    g.pid = pid;
  }
  return g;
}

// A cartoon eye centred at (x, y, z), radius r. o: iris, pupil, sclera, side (+1/-1: mirrors the lid tilt),
// gaze [yaw, pitch], s [sx,sy,sz], lid (how far the upper lid comes down: radians from the top, about 1.0 wide
// open to 1.4 sleepy), lidCol, lash, lidTilt (outer corner down > 0), lower (lower lid size, 0 for none),
// lashes (little flicks at the outer corner), shine (catch-light size).
// ---- face pieces (v0.21) ----
// While a face capture is open (faceBegin ... faceEnd round building a character), eye() keeps each eyeball and
// the upper lids apart from the head mesh and mouth() keeps the mouth apart, so the character view can turn the
// eyes, blink and change expression. Lids come in five positions and mouths in five shapes (the view swaps
// between them). Without a capture (far-away builds, pets) everything is baked into the head as before.
let FACE = null;
export const LID_STATES = ['wide', 'open', 'relax', 'half', 'closed'];
export const MOUTH_SHAPES = ['smile', 'grin', 'shout', 'flat', 'wince'];
export function faceBegin() { FACE = { eyes: [], lids: {}, mouths: {} }; }
export function faceEnd() { const f = FACE; FACE = null; return f && f.eyes.length ? f : null; }

export function eye(g, x, y, z, r, o = {}) {
  const side = o.side || 1, s = o.s || [1, 1.08, 0.92], [yaw, pitch] = o.gaze || [-0.03, 0];
  const iris = rgb(o.iris || '#3b6fd8'), irisD = mixc(iris, '#0b0f24', 0.55), irisL = mixc(iris, '#ffffff', 0.32);
  const pupil = o.pupil || '#12141c', sclera = o.sclera || '#fbfdff', back = mixc(sclera, '#c9d6ea', 0.6);
  const ir = o.irisSize ?? 0.66, pr = o.pupilSize ?? 0.27;
  // (only where the head isn't being built inside some other transform, so the pieces share its space)
  const cap = !!FACE && !g.xf;
  const bands = [[0, pupil], [pr, pupil], [pr, irisL], [ir * 0.55, mixc(irisL, iris, 0.5)], [ir * 0.86, iris], [ir * 0.86, irisD], [ir, irisD], [ir, sclera], [1.3, sclera], [Math.PI, back]];
  if (cap) {
    // a unit eyeball; its node puts it in place, at its size, looking ahead (and turns it to look around)
    const eg = new GB();
    bandSphere(eg, bands, { e: SURF.GLOSS, seg: o.seg || 20, rings: 12 });
    FACE.eyes.push({ side, pos: [x, y, z], rot: [-pitch, yaw * side, 0], scale: [r * s[0], r * s[1], r * s[2]], geo: eg });
  } else {
    g.pushT(x, y, z, yaw * side, -pitch, 0, 1, 1, 1);
    g.pushT(0, 0, 0, 0, 0, 0, r * s[0], r * s[1], r * s[2]);
    bandSphere(g, bands, { e: SURF.GLOSS, seg: o.seg || 20, rings: 12 });
    g.pop(); g.pop();
  }
  // catch-lights: a big one up and to one side, a small one opposite (the same side for both eyes). In a face
  // capture they go with the lid positions that leave the eye open, so they vanish when it shuts.
  const shine = o.shine ?? 1;
  const lights = (gg) => {
    if (shine > 0 && !lowRes()) {
      const put = (dx, dy, sz) => { const d = norm([dx, dy, 1]); gg.pushT(x + d[0] * r * s[0] * 1.0, y + d[1] * r * s[1] * 1.0, z + d[2] * r * s[2] * 1.0, Math.atan2(d[0], d[2]), -Math.asin(d[1]), 0); blob(gg, { c: [0, 0, 0], r: [sz * r, sz * r * 1.05, sz * r * 0.25], seg: 8, rings: 6, col: '#ffffff', e: EMIT.GLOW }); gg.pop(); };
      put(-0.34, 0.42, 0.2 * shine); put(0.3, -0.3, 0.085 * shine);
    } else if (shine > 0) { const d = norm([-0.34, 0.42, 1]); blob(gg, { c: [x + d[0] * r * s[0], y + d[1] * r * s[1], z + d[2] * r * s[2]], r: 0.2 * shine * r, seg: 6, rings: 4, col: '#ffffff', e: EMIT.GLOW }); }
  };
  if (cap) for (const k of ['wide', 'open', 'relax']) lights(FACE.lids[k] ||= new GB());
  else lights(g);
  // eyelids: a skin shell over the top of the eyeball, edged with a lash line; a small lower lid
  const lidCol = o.lidCol || '#f2c3a0', lash = o.lash || '#2a1c18', lid = o.lid ?? 1.0, rl = 1.07, lw = o.lashW ?? 0.085;
  // (the lid's local axes: z points up, y points back, so the eye's own squash goes on as [sx, sz, sy];
  // the tilt turns it round the forward axis, which slants the lid's edge). L: how far down it comes (radians
  // from the top of its shell)
  const lidAt = (gg, L) => {
    gg.pushT(x, y, z, 0, 0, -(o.lidTilt || 0) * side);
    gg.pushT(0, 0, 0, 0, -Math.PI / 2 - 0.06, 0, r * s[0] * rl, r * s[2] * rl, r * s[1] * rl);
    bandSphere(gg, [[0, lidCol], [L - lw, lidCol], [L - lw, lash], [L, lash]], { e: o.lidE ?? SURF.SKIN, seg: 20, rings: 8 });
    gg.pop(); gg.pop();
  };
  if (lid > 0) {
    if (cap) {
      // shut: down to meet the lower lid (the upper shell's top and the lower one's bottom are pi - 0.14 apart
      // round the front of the eye)
      const shut = Math.PI - 0.14 - (o.lower || 0.3) + 0.05;
      const L = { wide: Math.max(lw * 2.5, lid - 0.24), open: lid, relax: lid + 0.3, half: (lid + shut) / 2 + 0.05, closed: shut };
      for (const k of LID_STATES) lidAt(FACE.lids[k] ||= new GB(), L[k]);
    } else lidAt(g, lid);
    if (o.lashes && !lowRes()) for (let i = 0; i < 3; i++) {
      // flicks at the outer corner, curling out and up
      const a = 0.25 + i * 0.32, base = [x + side * Math.cos(a) * r * 0.95, y + Math.sin(a) * r * 0.85 + r * 0.1, z + r * 0.35];
      tube(g, [base, [base[0] + side * r * 0.28, base[1] + r * 0.22, base[2] + r * 0.05], [base[0] + side * r * 0.5, base[1] + r * 0.32, base[2] - r * 0.02]], (t) => r * 0.09 * (1 - t * 0.8), { seg: 5, sub: 2, col: lash, caps: 'end' });
    }
  }
  if (o.lower) {
    g.pushT(x, y, z, 0, 0, (o.lidTilt || 0) * side * 0.4);
    g.pushT(0, 0, 0, 0, Math.PI / 2 - 0.2, 0, r * s[0] * 1.05, r * s[2] * 1.05, r * s[1] * 1.05);
    bandSphere(g, [[0, lidCol], [o.lower, lidCol]], { e: o.lidE ?? SURF.SKIN, seg: 16, rings: 4 });
    g.pop(); g.pop();
  }
}

// Front surface of an ellipsoid: (x, y) -> z (for decals that sit flush on a face).
export const ellZ = (cx, cy, cz, rx, ry, rz) => (x, y) => cz + rz * Math.sqrt(Math.max(0, 1 - ((x - cx) / rx) ** 2 - ((y - cy) / ry) ** 2));
// the front-most of several surfaces (a head with a muzzle on it)
export const maxZ = (...fs) => (x, y) => Math.max(...fs.map((f) => f(x, y)));

// A decal between two curves on a face: x from x0 to x1, top(x) and bot(x). zf(x, y) is the face surface.
// o: off (how far in front of the surface), cols, rows, e, col may be fn(u, v) (u across, v from bottom to top).
export function patch(g, zf, x0, x1, top, bot, col, o = {}) {
  // cells stay small however far away the build is meant to be seen, so the decal never dips behind the
  // curved surface it sits on (a coarse decal on a round tummy lets the tummy poke through)
  let hMax = 0; for (let i = 0; i <= 8; i++) { const x = x0 + ((x1 - x0) * i) / 8; hMax = Math.max(hMax, Math.abs(top(x) - bot(x))); }
  const cell = lowRes() ? 0.07 : 0.035, off = (o.off ?? 0.0025) * (lowRes() ? 1.8 : 1);
  const U = Math.max(res(o.cols || 10, 4), Math.ceil(Math.abs(x1 - x0) / cell)), V = Math.max(res(o.rows || 3, 2), Math.ceil(hMax / cell)), h = 0.0008;
  const nAt = (x, y) => norm([-(zf(x + h, y) - zf(x - h, y)) / (2 * h), -(zf(x, y + h) - zf(x, y - h)) / (2 * h), 1]);
  const out = []; let k = 0; // (which way the face points at each spot: `surface` asks for them again in the same order, and finding one is the slow part of a smile)
  const pos = (u, v) => { const x = x0 + (x1 - x0) * u, y = bot(x) + (top(x) - bot(x)) * v, n = nAt(x, y), z = zf(x, y); out.push(n); return [x + n[0] * off, y + n[1] * off, z + n[2] * off]; };
  return surface(g, U, V, pos, col, { e: o.e, out: () => out[k++] });
}
// an oval decal (cheeks, freckles, nostrils, a heart nose)
export function oval(g, zf, cx, cy, rx, ry, col, o = {}) {
  const h = (x) => ry * Math.sqrt(Math.max(0, 1 - ((x - cx) / rx) ** 2));
  return patch(g, zf, cx - rx, cx + rx, (x) => cy + h(x), (x) => cy - h(x), col, { cols: 12, rows: 4, ...o });
}
// an eyebrow: an arched band, thicker in the middle, tilted (inner end up for a happy, kind look)
export function brow(g, zf, cx, cy, len, thick, col, o = {}) {
  const tilt = o.tilt || 0, arch = o.arch ?? thick * 0.8, x0 = cx - len / 2, x1 = cx + len / 2;
  const mid = (x) => { const u = (x - cx) / (len / 2); return cy + tilt * (x - cx) + arch * (1 - u * u); };
  const th = (x) => { const u = (x - x0) / (x1 - x0); return thick * (0.25 + 0.75 * Math.sin(Math.PI * Math.min(1, u * 1.15))); };
  return patch(g, zf, x0, x1, (x) => mid(x) + th(x) / 2, (x) => mid(x) - th(x) / 2, col, { cols: 14, rows: 3, off: o.off ?? 0.004, ...o });
}
// a smiling mouth on a face: the dark inside, white top teeth, a pink tongue, and soft lip corners.
// w: half-width, h: depth of the smile; o: open (0 closed line .. 1 big grin), teeth, tongue, line colour.
// A mouth decal. In a face capture it is made in five shapes the view swaps between: the character's own
// smile, a big grin, a shout (tall and open), a flat determined line and a wince.
export function mouth(g, zf, cx, cy, w, h, o = {}) {
  if (FACE && !g.xf) {
    const op = o.open ?? 1;
    const V = { smile: [w, h, op, {}], grin: [w * 1.14, h * 1.15, Math.max(op, 0.92), {}], shout: [w * 0.7, h * 1.5, 1, {}], flat: [w * 0.8, h * 0.55, 0, {}], wince: [w * 0.92, h * 0.6, 0.3, { tongue: false }] };
    for (const k of MOUTH_SHAPES) { const [ww, hh, oo, extra] = V[k]; mouthAt(FACE.mouths[k] ||= new GB(), zf, cx, cy, ww, hh, { ...o, open: oo, ...extra }); }
    return;
  }
  mouthAt(g, zf, cx, cy, w, h, o);
}
function mouthAt(g, zf, cx, cy, w, h, o = {}) {
  const inside = o.inside || '#5a1f2e', open = o.open ?? 1;
  const top = (x) => { const u = (x - cx) / w; return cy - h * 0.18 * (1 - u * u) + h * 0.12 * u * u; };
  const bot = (x) => { const u = (x - cx) / w; return top(x) - h * open * Math.sqrt(Math.max(0, 1 - u * u)) - 0.0015; };
  if (open > 0.05) {
    patch(g, zf, cx - w, cx + w, top, bot, inside, { cols: 14, rows: 4, off: 0.0024 });
    if (o.teeth !== false) patch(g, zf, cx - w * 0.72, cx + w * 0.72, (x) => top(x) - 0.0006, (x) => top(x) - h * open * 0.26 * Math.sqrt(Math.max(0, 1 - ((x - cx) / (w * 0.72)) ** 2)), '#fbfbf6', { cols: 12, rows: 2, off: 0.0032, e: SURF.GLOSS });
    if (o.tongue !== false) { const ty = (x) => bot(x) + 0.0008, tw = w * 0.5; patch(g, zf, cx - tw, cx + tw, (x) => ty(x) + h * open * 0.32 * Math.sqrt(Math.max(0, 1 - ((x - cx) / tw) ** 2)), (x) => Math.max(ty(x), bot(cx) + 0.0008), o.tongueCol || '#ff7b8e', { cols: 10, rows: 3, off: 0.0032 }); }
  }
  // the lip line and little dimples at the corners
  const lw = o.line ?? 0.0045, lc = o.lineCol || mixc(inside, '#000000', 0.2);
  patch(g, zf, cx - w * 1.04, cx + w * 1.04, (x) => top(x) + lw * 0.5, (x) => top(x) - lw * 0.5, lc, { cols: 18, rows: 2, off: 0.0036 });
  for (const s of [-1, 1]) oval(g, zf, cx + s * w * 1.08, top(cx + s * w) + h * 0.05, lw * 0.9, lw * 1.4, lc, { off: 0.0036 });
}

// a sculpted lock of hair, fur clump or petal: a tube that swells near the root and comes to a soft point
export function lock(g, pts, r, col, o = {}) {
  return tube(g, pts, (t) => r * Math.pow(Math.sin(Math.min(1, t * 1.25 + 0.18) * Math.PI * 0.5 + 0.0001), 0.6) * Math.pow(1 - t, o.taper ?? 0.85) + r * 0.04, { seg: o.seg || 8, sub: o.sub || 3, col, e: o.e, caps: 'round' });
}

// The front surface of a pushed/pulled blob (same options as blob()): (x, y) -> z, found by bisection along
// the view ray, so decals sit flush on cheeks, snouts and muzzles too.
export function blobZ(o) {
  const [cx, cy, cz] = o.c || [0, 0, 0], r = typeof o.r === 'number' ? [o.r, o.r, o.r] : o.r;
  const d = [0, 0, 0]; // (this runs a million times while the game loads: no new arrays on the way)
  const inside = (x, y, z) => {
    const qx = (x - cx) / r[0], qy = (y - cy) / r[1], qz = (z - cz) / r[2], l = Math.sqrt(qx * qx + qy * qy + qz * qz) || 1e-9; if (!o.push) return l < 1;
    const a = d[0] = qx / l, b = d[1] = qy / l, c = d[2] = qz / l, k = o.push(d); if (typeof k === 'number') return l < k;
    const A = Math.abs(a), B = Math.abs(b), C = Math.abs(c); return l < (A * k[0] + B * k[1] + C * k[2]) / (A + B + C);
  };
  return (x, y) => {
    let a = cz, b = cz + r[2] * 1.8;
    if (!inside(x, y, a)) return cz;
    for (let i = 0; i < 22; i++) { const m = (a + b) / 2; if (inside(x, y, m)) a = m; else b = m; }
    return (a + b) / 2;
  };
}
// a closed loop of points round an ellipse on a face (icing outlines, collars): z from zf plus lift
export function loopOn(zf, cx, cy, rx, ry, n, lift = 0.008, wob = null) {
  const pts = [];
  for (let i = 0; i <= n; i++) { const a = (i / n) * TAU, w = wob ? wob(a) : 0, x = cx + Math.cos(a) * (rx + w), y = cy + Math.sin(a) * (ry + w); pts.push([x, y, zf(x, y) + lift]); }
  return pts;
}
// a ring of points round the Y axis (belts, cuffs, collars on a turned shape)
export function ringPts(cy, rx, rz, n = 24, cx = 0, cz = 0) { const pts = []; for (let i = 0; i <= n; i++) { const a = (i / n) * TAU; pts.push([cx + Math.sin(a) * rx, cy, cz + Math.cos(a) * rz]); } return pts; }
// stripes on a turned shape with crisp edges: r(y) gives the radius, from y0 down to y1 in n bands
export function stripes(g, rOf, y0, y1, n, colA, colB, o = {}) {
  for (let i = 0; i < n; i++) {
    const ya = y0 + ((y1 - y0) * i) / n, yb = y0 + ((y1 - y0) * (i + 1)) / n, prof = [];
    for (let k = 0; k <= 3; k++) { const y = ya + ((yb - ya) * k) / 3; prof.push([rOf(y), y]); }
    latheS(g, prof, { raw: true, seg: o.seg || 20, col: i % 2 ? colB : colA, e: o.e, c: o.c });
  }
}

// a puffy ring of soft overlapping balls round the Y axis (fluffy cuffs, hems, collars: plush, never pointy)
export function puffRing(g, y, rx, rz, n, r, col, o = {}) {
  const shade = o.shade;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + (o.a0 || 0), dz = Math.cos(a);
    if (o.skipFront !== undefined && dz > o.skipFront) continue;
    const k = 1 + 0.12 * Math.sin(i * 2.7), c = shade && i % 2 ? shade : col;
    blob(g, { c: [Math.sin(a) * rx, y + (o.wob || 0) * Math.sin(i * 1.9), dz * rz], r: [r * k, r * k * (o.sy ?? 0.85), r * k], seg: o.seg || 12, rings: o.rings || 8, col: c, e: o.e ?? SURF.FUR });
  }
}

const lobeOf = (a, n) => { const f = ((((a * n) / TAU) % 1) + 1) % 1, u = f * 2 - 1; return Math.pow(Math.max(0, 1 - u * u), 0.35); };
// a soft fur trim: one rounded band round the Y axis whose lower edge falls in plush scallops (hems, collars,
// cuffs). y: top of the band, h: height, r0: radius where it meets the body (rx/rz), thick: how far it puffs
// out, n: scallops, o.skipFront: leave the front open (collars), o.shade: darker scallop tips.
export function fluffBand(g, y, rx, rz, h, thick, n, col, o = {}) {
  const prof = [[0, 0], [0.55, -0.12], [0.95, -0.38], [1.0, -0.62], [0.82, -0.86], [0.45, -1.0]].map(([k, t]) => [1 + (thick / Math.max(rx, 1e-6)) * k, y + t * h]);
  const sh = o.shade || col;
  latheS(g, prof, {
    seg: o.seg || 40, sub: 3, sx: rx, sz: rz, e: o.e ?? SURF.FUR, raw: false, a0: o.a0, arc: o.arc,
    // cloud-like scallops: each lobe is a round arc, with only a little nick between them
    col: (t, a) => mixc(col, sh, 0.5 * (1 - lobeOf(a, n)) * t),
    wave: (a, t) => { const lobe = lobeOf(a, n), w = sstep(0.4, 1.0, t); return [0.1 * lobe * w * thick / Math.max(rx, 1e-6), -h * 0.42 * lobe * w]; },
  });
}
