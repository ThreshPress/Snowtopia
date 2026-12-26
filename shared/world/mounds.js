// Snow banks, drifts and lumps (v0.43): how high each is above the ground, at a point in its own space. The model is made
// from these sums (procedural/props.js) and so is the ground (Terrain.setMounds), so what you see is what you go over.
const hash2 = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
export function vnoise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi, u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash2(xi, zi), b = hash2(xi + 1, zi), c = hash2(xi, zi + 1), d = hash2(xi + 1, zi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const smooth01 = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
// each gives { hw, hd, hf(x, z), H }: half its width and depth, its height at a point (0 or less outside it), about how tall
export const MOUND = {
  // Plowed snowbank along a path: a long ridge of chunky, shovelled clumps.
  bank(p) {
    const s = p.s || 1, v = p.v || 0, len = 2.3 * s, wid = 1.0 * s, H = 0.72 * s, seed = v * 7.3 + (p.x || 0) * 0.13;
    return { hw: len + 0.2, hd: wid + 0.25, H, hf(x, z) {
      const along = smooth01((len - Math.abs(x)) / (0.9 * s)), across = Math.max(0, 1 - (z / wid) ** 2); if (along <= 0 || across <= 0) return 0;
      return H * along * across ** 0.8 * (0.72 + 0.4 * vnoise(x * 1.4 + seed, z * 1.4) + 0.14 * vnoise(x * 4 + seed, z * 4));
    } };
  },
  // Wind drift banked against a wall (local +z is the wall): steep and tall where it meets the wall, a long gentle
  // tail away from it, tapering at the ends, with faint wind ripples.
  drift(p) {
    const s = p.s || 1, len = 3.1 * s, H = 1.05, seed = (p.x || 0) * 0.21 + (p.z || 0) * 0.17, wall = p.wall ?? 0.9;
    return { hw: len + 0.3, hd: 2.0, H, hf(x, z) {
      if (z > wall - 0.05) return 0; // cut off at the wall (it would poke into a room you can walk into)
      const along = smooth01((len - Math.abs(x) + vnoise(x * 0.6 + seed, 3) * 0.8) / 1.6), t = (z + 1.9) / 2.6; // 0 at the far edge of the tail, 1 against the wall
      if (along <= 0 || t <= 0) return 0;
      const prof = t >= 1 ? 1 : Math.pow(smooth01(t), 1.6), ripples = 1 + 0.06 * Math.sin(x * 2.6 + z * 0.8 + seed) * (1 - prof);
      return H * along * prof * ripples * (0.85 + 0.25 * vnoise(x * 0.9 + seed, z * 0.9));
    } };
  },
  // A soft mound of snow out in the open, blown into a gentle tail on its downwind side.
  lump(p) {
    const s = p.s || 1, v = p.v || 0, a = 1.5 * s, b = 1.2 * s, H = (0.36 + v * 0.06) * s, seed = (p.x || 0) * 0.3;
    return { hw: a * 1.25, hd: b * 2.1, H, hf(x, z) {
      const bz = z < 0 ? b * 1.9 : b; // the tail
      let h = H * Math.exp(-((x / a) ** 2 + (z / bz) ** 2) * 2.2) * (0.88 + 0.24 * vnoise(x * 1.2 + seed, z * 1.2));
      if (v === 2) h += H * 0.6 * Math.exp(-(((x - 0.7 * s) / (0.6 * s)) ** 2 + ((z - 0.3 * s) / (0.5 * s)) ** 2) * 2.2);
      return h - 0.015;
    } };
  },
};
// every one of them in a layout, ready for Terrain.setMounds
export const moundsOf = (props) => props.filter((p) => MOUND[p.type]).map((p) => ({ x: p.x, z: p.z, cos: Math.cos(p.rot || 0), sin: Math.sin(p.rot || 0), ...MOUND[p.type](p) }));
