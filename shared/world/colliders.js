// Collider primitives: vertical circles (cylinders), oriented boxes and ramps.
// All live in world XZ with a vertical extent [y0, y1]. Ramps have a sloped top
// that rises from y1a (local -Z end) to y1b (local +Z end).

let NEXT_ID = 1;

export function circle(x, z, r, y0, y1, extra) {
  return { id: NEXT_ID++, t: 'c', x, z, r, y0, y1, br: r, ...extra };
}

// rot: yaw. Local +Z maps to world (sin rot, cos rot); local +X to (cos rot, -sin rot).
export function box(x, z, w, d, y0, y1, rot = 0, extra) {
  const hw = w / 2, hd = d / 2;
  return { id: NEXT_ID++, t: 'b', x, z, hw, hd, y0, y1, rot, cos: Math.cos(rot), sin: Math.sin(rot), br: Math.hypot(hw, hd), ...extra };
}

export function ramp(x, z, w, d, y0, y1a, y1b, rot = 0, extra) {
  const c = box(x, z, w, d, y0, Math.max(y1a, y1b), rot, extra);
  c.t = 'r'; c.y1a = y1a; c.y1b = y1b;
  return c;
}

export function toLocal(c, x, z) {
  const dx = x - c.x, dz = z - c.z;
  return [dx * c.cos - dz * c.sin, dx * c.sin + dz * c.cos];
}

export function toWorldDir(c, lx, lz) {
  return [lx * c.cos + lz * c.sin, -lx * c.sin + lz * c.cos];
}

// Height of the collider's top surface at world (x,z), or -Infinity if outside.
export function topAt(c, x, z, pad = 0) {
  if (c.t === 'c') {
    return Math.hypot(x - c.x, z - c.z) <= c.r + pad ? c.y1 : -Infinity;
  }
  const [lx, lz] = toLocal(c, x, z);
  if (Math.abs(lx) > c.hw + pad || Math.abs(lz) > c.hd + pad) return -Infinity;
  if (c.t === 'r') {
    const t = Math.min(1, Math.max(0, (lz + c.hd) / (2 * c.hd)));
    return c.y1a + (c.y1b - c.y1a) * t;
  }
  return c.y1;
}

// Push a circle (radius r at x,z) out of collider. Returns [nx, nz] or null.
export function pushCircle(c, x, z, r) {
  if (c.t === 'c') {
    const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz), m = c.r + r;
    if (d >= m) return null;
    if (d < 1e-5) return [c.x + m, z];
    return [c.x + (dx / d) * m, c.z + (dz / d) * m];
  }
  const [lx, lz] = toLocal(c, x, z);
  const cx = Math.max(-c.hw, Math.min(c.hw, lx)), cz = Math.max(-c.hd, Math.min(c.hd, lz));
  let dx = lx - cx, dz = lz - cz;
  const d = Math.hypot(dx, dz);
  let nlx, nlz;
  if (d > 1e-6) {
    if (d >= r) return null;
    nlx = cx + (dx / d) * r; nlz = cz + (dz / d) * r;
  } else {
    // centre inside the box: exit through the nearest face
    const px = c.hw - Math.abs(lx), pz = c.hd - Math.abs(lz);
    if (px < pz) { nlx = Math.sign(lx || 1) * (c.hw + r); nlz = lz; } else { nlx = lx; nlz = Math.sign(lz || 1) * (c.hd + r); }
  }
  const [wx, wz] = toWorldDir(c, nlx, nlz);
  return [c.x + wx, c.z + wz];
}

// Does a sphere (x,y,z,r) overlap the collider volume?
export function sphereOverlaps(c, x, y, z, r) {
  if (c.t === 'c') {
    if (y + r < c.y0 || y - r > c.y1) return false;
    return Math.hypot(x - c.x, z - c.z) < c.r + r;
  }
  const [lx, lz] = toLocal(c, x, z);
  if (Math.abs(lx) > c.hw + r || Math.abs(lz) > c.hd + r) return false;
  if (y + r < c.y0) return false;
  const top = c.t === 'r' ? topAt(c, x, z, r) : c.y1;
  return y - r < (top === -Infinity ? c.y1 : top);
}

// Approximate outward normal for a sphere touching the collider.
export function surfaceNormal(c, x, y, z) {
  if (c.t === 'c') {
    if (y > c.y1 - 0.15) return [0, 1, 0];
    const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz) || 1;
    return [dx / d, 0, dz / d];
  }
  const [lx, lz] = toLocal(c, x, z);
  const top = c.t === 'r' ? topAt(c, x, z, 0.5) : c.y1;
  if (y > top - 0.15) return [0, 1, 0];
  const px = c.hw - Math.abs(lx), pz = c.hd - Math.abs(lz);
  const [wx, wz] = px < pz ? toWorldDir(c, Math.sign(lx), 0) : toWorldDir(c, 0, Math.sign(lz));
  return [wx, 0, wz];
}
