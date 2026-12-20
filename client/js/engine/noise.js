// Baked snow noise (v0.20.2). The snow surface used to work out its dunes, lumps, wind ripples and grain from
// 14 gradient-noise calls per pixel (about half of all the lighting work, and the reason older iPads crawled).
// Now one tileable gradient noise is baked once at start-up into a small float texture: red is the noise, green
// and blue its exact slope. The shader reads it at each scale it needs (a handful of texture reads) and builds
// the same height field and its slope with the chain rule, so the snow looks the same for a fraction of the cost.
//
// PERIOD lattice cells across the texture, TEXELS per cell; values are stored at texel centres, so
// texture(uNoise, q / PERIOD) is the noise at q. Mip levels are box-filtered here (float formats can't count on
// generateMipmap), so far snow fades to its average instead of shimmering.

export const NOISE_PERIOD = 32;
export const NOISE_TEXELS = 8;

function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// gradient noise on a P-periodic lattice with its analytic slope, like gn() in the shader (quintic fade)
export function makeGradientNoise(P = NOISE_PERIOD, seed = 1234) {
  const r = rng(seed), gx = new Float32Array(P * P), gy = new Float32Array(P * P);
  for (let i = 0; i < P * P; i++) { gx[i] = r() * 2 - 1; gy[i] = r() * 2 - 1; }
  const G = (ix, iy) => { const k = (((iy % P) + P) % P) * P + (((ix % P) + P) % P); return [gx[k], gy[k]]; };
  // returns [value, d/dx, d/dy]
  return (x, y) => {
    const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
    const ux = fx * fx * fx * (fx * (fx * 6 - 15) + 10), uy = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    const dux = 30 * fx * fx * (fx - 1) * (fx - 1), duy = 30 * fy * fy * (fy - 1) * (fy - 1);
    const ga = G(ix, iy), gb = G(ix + 1, iy), gc = G(ix, iy + 1), gd = G(ix + 1, iy + 1);
    const a = ga[0] * fx + ga[1] * fy, b = gb[0] * (fx - 1) + gb[1] * fy;
    const c = gc[0] * fx + gc[1] * (fy - 1), d = gd[0] * (fx - 1) + gd[1] * (fy - 1);
    const k = a - b - c + d;
    const v = a + (b - a) * ux + (c - a) * uy + k * ux * uy;
    const dx = ga[0] + ux * (gb[0] - ga[0]) + uy * (gc[0] - ga[0]) + ux * uy * (ga[0] - gb[0] - gc[0] + gd[0]) + dux * ((b - a) + uy * k);
    const dy = ga[1] + ux * (gb[1] - ga[1]) + uy * (gc[1] - ga[1]) + ux * uy * (ga[1] - gb[1] - gc[1] + gd[1]) + duy * ((c - a) + ux * k);
    return [v, dx, dy];
  };
}

// 8-bit encoding (v0.20.2): the noise is within about ±0.7 and its slope within about ±1.8, so value*0.667 and
// slope*0.25 (+0.5) fit 0..1; steps of 0.006 and 0.016 are far below anything the shading shows, and 8-bit
// textures are read faster than float ones everywhere (half the memory traffic)
export const NOISE_VK = 1.5, NOISE_SK = 4.0; // decode: (t - 0.5) * K
export function encodeLevels(levels) {
  return levels.map(({ size, data }) => {
    const out = new Uint8Array(data.length);
    for (let i = 0; i < data.length; i += 4) {
      out[i] = Math.round(Math.min(1, Math.max(0, data[i] / NOISE_VK + 0.5)) * 255);
      out[i + 1] = Math.round(Math.min(1, Math.max(0, data[i + 1] / NOISE_SK + 0.5)) * 255);
      out[i + 2] = Math.round(Math.min(1, Math.max(0, data[i + 2] / NOISE_SK + 0.5)) * 255);
      out[i + 3] = Math.round(Math.min(1, Math.max(0, data[i + 3] / NOISE_VK + 0.5)) * 255);
    }
    return { size, data: out };
  });
}

// all mip levels, largest first: [{ size, data: Float32Array RGBA }]
// alpha holds a second, independent noise at a quarter of the frequency (no slope), so the slow mask that fades
// the wind ripples in and out comes with one of the other reads instead of a read of its own
export function bakeNoiseLevels(P = NOISE_PERIOD, T = NOISE_TEXELS) {
  const N = P * T, f = makeGradientNoise(P), f2 = makeGradientNoise(P / 4, 777);
  const top = new Float32Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const [v, dx, dy] = f((x + 0.5) / T, (y + 0.5) / T), o = (y * N + x) * 4;
    top[o] = v; top[o + 1] = dx; top[o + 2] = dy; top[o + 3] = f2((x + 0.5) / T / 4, (y + 0.5) / T / 4)[0];
  }
  const levels = [{ size: N, data: top }];
  for (let s = N >> 1, prev = top; s >= 1; s >>= 1) {
    const d = new Float32Array(s * s * 4), ps = s * 2;
    for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) for (let c = 0; c < 4; c++) {
      const i = (yy, xx) => prev[((y * 2 + yy) * ps + (x * 2 + xx)) * 4 + c];
      d[(y * s + x) * 4 + c] = (i(0, 0) + i(0, 1) + i(1, 0) + i(1, 1)) / 4;
    }
    levels.push({ size: s, data: d }); prev = d;
  }
  return levels;
}
