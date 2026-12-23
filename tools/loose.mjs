// Finds loose parts: pieces of a model that don't touch the rest of it (a leg that stops short of the body, a belt
// hanging in the air) and pieces that touch neither the model nor the ground. Used by tests/loose.test.js: a failing
// name there says which builder, where the piece is, its colour and how far off it is.
const EPS = 0.012;

// A model's triangles, split into pieces that share corners: [{ tris: [x0..z2, ...], min, max, col }]
export function pieces(g, weld = 5e-4) {
  const n = g.p.length / 3, id = new Int32Array(n), map = new Map(), par = [];
  const find = (a) => { while (par[a] !== a) a = par[a] = par[par[a]]; return a; };
  for (let i = 0; i < n; i++) {
    const k = Math.round(g.p[i * 3] / weld) + ',' + Math.round(g.p[i * 3 + 1] / weld) + ',' + Math.round(g.p[i * 3 + 2] / weld);
    let v = map.get(k); if (v === undefined) { v = par.length; par.push(v); map.set(k, v); } id[i] = v;
  }
  for (let t = 0; t < n; t += 3) { const a = find(id[t]); par[find(id[t + 1])] = a; par[find(id[t + 2])] = find(a); }
  const out = new Map();
  for (let t = 0; t < n; t += 3) {
    const r = find(id[t]); let q = out.get(r); if (!q) { q = { tris: [], min: [1e9, 1e9, 1e9], max: [-1e9, -1e9, -1e9], col: [0, 0, 0], n: 0 }; out.set(r, q); }
    for (let k = 0; k < 9; k++) { const v = g.p[t * 3 + k]; q.tris.push(v); const a = k % 3; if (v < q.min[a]) q.min[a] = v; if (v > q.max[a]) q.max[a] = v; }
    for (let a = 0; a < 3; a++) q.col[a] += g.c[t * 4 + a]; q.n++;
  }
  return [...out.values()].map((q) => ({ ...q, col: q.col.map((v) => v / q.n) }));
}

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
function pointTri2(p, a, b, c) { // squared distance from a point to a triangle
  const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a), d1 = dot(ab, ap), d2 = dot(ac, ap); const D = (q) => { const v = sub(p, q); return dot(v, v); };
  if (d1 <= 0 && d2 <= 0) return D(a); const bp = sub(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp); if (d3 >= 0 && d4 <= d3) return D(b);
  const vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3); return D([a[0] + ab[0] * v, a[1] + ab[1] * v, a[2] + ab[2] * v]); }
  const cp = sub(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp); if (d6 >= 0 && d5 <= d6) return D(c);
  const vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); return D([a[0] + ac[0] * w, a[1] + ac[1] * w, a[2] + ac[2] * w]); }
  const va = d3 * d6 - d5 * d4; if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / (d4 - d3 + d5 - d6); return D([b[0] + (c[0] - b[0]) * w, b[1] + (c[1] - b[1]) * w, b[2] + (c[2] - b[2]) * w]); }
  const k = 1 / (va + vb + vc), v = vb * k, w = vc * k; return D([a[0] + ab[0] * v + ac[0] * w, a[1] + ab[1] * v + ac[1] * w, a[2] + ab[2] * v + ac[2] * w]);
}
function segTri(p, q, a, b, c) {
  const d = sub(q, p), e1 = sub(b, a), e2 = sub(c, a), h = cross(d, e2), k = dot(e1, h); if (Math.abs(k) < 1e-14) return false;
  const f = 1 / k, s = sub(p, a), u = f * dot(s, h); if (u < -1e-9 || u > 1 + 1e-9) return false; const m = cross(s, e1), v = f * dot(d, m); if (v < -1e-9 || u + v > 1 + 1e-9) return false;
  const t = f * dot(e2, m); return t >= -1e-9 && t <= 1 + 1e-9;
}
const T = (q, i) => [[q.tris[i], q.tris[i + 1], q.tris[i + 2]], [q.tris[i + 3], q.tris[i + 4], q.tris[i + 5]], [q.tris[i + 6], q.tris[i + 7], q.tris[i + 8]]];
const apart = (a, b, e) => { for (let k = 0; k < 3; k++) if (a.min[k] > b.max[k] + e || b.min[k] > a.max[k] + e) return true; return false; };
function clip(q, o, e) { // the triangles of q near o's box
  const out = [], t = q.tris; for (let i = 0; i < t.length; i += 9) { let ok = true; for (let k = 0; k < 3 && ok; k++) { const a = t[i + k], b = t[i + 3 + k], c = t[i + 6 + k]; if (Math.min(a, b, c) > o.max[k] + e || Math.max(a, b, c) < o.min[k] - e) ok = false; } if (ok) out.push(T(q, i)); } return out;
}
function inside(p, q) { let n = 0; const far = [p[0] + 1e3, p[1] + 331.7, p[2] + 211.3]; for (let i = 0; i < q.tris.length; i += 9) if (segTri(p, far, ...T(q, i))) n++; return n % 2 === 1; }
const box = (t, e) => [Math.min(t[0][0], t[1][0], t[2][0]) - e, Math.min(t[0][1], t[1][1], t[2][1]) - e, Math.min(t[0][2], t[1][2], t[2][2]) - e, Math.max(t[0][0], t[1][0], t[2][0]) + e, Math.max(t[0][1], t[1][1], t[2][1]) + e, Math.max(t[0][2], t[1][2], t[2][2]) + e];
export function touch(a, b, e = EPS) {
  if (apart(a, b, e)) return false;
  const A = clip(a, b, e), B = clip(b, a, e), BB = B.map((t) => box(t, e)), e2 = e * e;
  for (const t of A) {
    const x = box(t, 0);
    for (let j = 0; j < B.length; j++) {
      const y = BB[j]; if (x[0] > y[3] || x[3] < y[0] || x[1] > y[4] || x[4] < y[1] || x[2] > y[5] || x[5] < y[2]) continue; const u = B[j];
      for (let k = 0; k < 3; k++) if (pointTri2(t[k], ...u) < e2 || pointTri2(u[k], ...t) < e2 || segTri(t[k], t[(k + 1) % 3], ...u) || segTri(u[k], u[(k + 1) % 3], ...t)) return true;
    }
  }
  const c = (q) => [q.tris[0], q.tris[1], q.tris[2]]; return inside(c(a), b) || inside(c(b), a);
}
// how far a group of pieces is from another (corner to face, good enough to judge a gap by)
function gap(G, H) { let best = 1e9; for (const a of G) for (const b of H) { if (apart(a, b, Math.min(best, 3))) continue; for (const [p, q] of [[a, b], [b, a]]) { const st = Math.max(9, Math.floor(p.tris.length / 9 / 60) * 9); for (let i = 0; i < p.tris.length; i += st) { const v = [p.tris[i], p.tris[i + 1], p.tris[i + 2]]; for (let j = 0; j < q.tris.length; j += 9) { const d = pointTri2(v, ...T(q, j)); if (d < best * best) best = Math.sqrt(d); } } } } return best; }

// opts.ground(x, z): the height of the ground there (or undefined: nothing stands on anything, everything must hang
// together). opts.scale: the model's own size, for tiny things. Returns the loose groups, biggest first.
export function loose(g, opts = {}) {
  const e = opts.eps ?? EPS, P = pieces(g), n = P.length, par = P.map((_, i) => i), find = (a) => { while (par[a] !== a) a = par[a] = par[par[a]]; return a; };
  const ord = P.map((_, i) => i).sort((a, b) => P[a].min[0] - P[b].min[0]);
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const a = ord[i], b = ord[j]; if (P[b].min[0] > P[a].max[0] + e) break; if (find(a) !== find(b) && touch(P[a], P[b], e)) par[find(a)] = find(b); }
  const groups = new Map(); P.forEach((q, i) => { const r = find(i); (groups.get(r) || groups.set(r, []).get(r)).push(q); });
  const G = [...groups.values()], size = (q) => q.reduce((s, p) => s + p.n, 0); let held;
  if (opts.ground) held = G.filter((q) => q.some((p) => { for (let i = 0; i < p.tris.length; i += 3) if (p.tris[i + 1] <= opts.ground(p.tris[i], p.tris[i + 2]) + (opts.lift ?? 0.02)) return true; return false; }));
  else held = [G.slice().sort((a, b) => size(b) - size(a))[0]].filter(Boolean);
  const free = G.filter((q) => !held.includes(q)), rest = held.flat();
  return free.map((q) => { const min = [0, 1, 2].map((k) => Math.min(...q.map((p) => p.min[k]))), max = [0, 1, 2].map((k) => Math.max(...q.map((p) => p.max[k]))), c = q.slice().sort((a, b) => b.n - a.n)[0].col; return { n: q.length, tris: size(q), at: min.map((v, k) => +((v + max[k]) / 2).toFixed(2)), size: min.map((v, k) => +(max[k] - v).toFixed(2)), col: '#' + c.map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0')).join(''), gap: +gap(q, G.filter((o) => o !== q).flat()).toFixed(3), min }; }).sort((a, b) => b.tris - a.tris);
}
