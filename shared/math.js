// Small, dependency-free math helpers shared by client and server.

export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export const dist2 = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);
export const wrapAngle = (a) => {
  while (a > Math.PI) a -= TAU;
  while (a < -Math.PI) a += TAU;
  return a;
};
export const approach = (cur, target, step) =>
  cur < target ? Math.min(cur + step, target) : Math.max(cur - step, target);

// Deterministic PRNG (mulberry32). Same seed => same sequence on every machine.
export function rng(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  next.range = (lo, hi) => lo + (hi - lo) * next();
  next.int = (lo, hi) => Math.floor(lo + (hi - lo + 1) * next());
  next.pick = (arr) => arr[Math.floor(next() * arr.length)];
  next.chance = (p) => next() < p;
  return next;
}

// Integer hash -> [0,1)
export function hash2(x, z, seed = 0) {
  let h = (x | 0) * 374761393 + (z | 0) * 668265263 + seed * 2147483647;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

// Smooth value noise in [-1,1].
export function noise2(x, z, seed = 0) {
  const xi = Math.floor(x), zi = Math.floor(z);
  const xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash2(xi, zi, seed), b = hash2(xi + 1, zi, seed);
  const c = hash2(xi, zi + 1, seed), d = hash2(xi + 1, zi + 1, seed);
  return (lerp(lerp(a, b, u), lerp(c, d, u), v)) * 2 - 1;
}

export function fbm(x, z, oct = 3, seed = 0) {
  let s = 0, amp = 1, f = 1, tot = 0;
  for (let i = 0; i < oct; i++) {
    s += noise2(x * f, z * f, seed + i * 17) * amp;
    tot += amp; amp *= 0.5; f *= 2.03;
  }
  return s / tot;
}

// Distance from point to a segment in XZ, returns {d, t}
export function segDist(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const l2 = dx * dx + dz * dz || 1e-9;
  let t = ((px - ax) * dx + (pz - az) * dz) / l2;
  t = clamp(t, 0, 1);
  const qx = ax + dx * t, qz = az + dz * t;
  return Math.hypot(px - qx, pz - qz);
}

export function polylineDist(px, pz, pts) {
  let best = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const d = segDist(px, pz, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]);
    if (d < best) best = d;
  }
  return best;
}

// Solve launch velocity to hit target with gravity g and speed s (low arc).
// Returns [vx,vy,vz] or null when out of range.
// high: the lob (the steep solution) instead of the flat one, e.g. the Snow Globe Lobber over walls
export function ballistic(ox, oy, oz, tx, ty, tz, speed, g, high = false) {
  const dx = tx - ox, dz = tz - oz, dy = ty - oy;
  const h = Math.hypot(dx, dz);
  if (h < 0.01) return [0, speed * Math.sign(dy || 1), 0];
  if (g < 0.01) {
    const l = Math.hypot(h, dy);
    return [(dx / l) * speed, (dy / l) * speed, (dz / l) * speed];
  }
  const s2 = speed * speed;
  const disc = s2 * s2 - g * (g * h * h + 2 * dy * s2);
  if (disc < 0) return null;
  const ang = Math.atan2(s2 + (high ? 1 : -1) * Math.sqrt(disc), g * h);
  const c = Math.cos(ang);
  return [(dx / h) * speed * c, Math.sin(ang) * speed, (dz / h) * speed * c];
}
