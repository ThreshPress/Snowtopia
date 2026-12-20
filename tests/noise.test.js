// The baked snow noise (client/js/engine/noise.js): its stored slope matches the noise, it repeats seamlessly
// (the texture wraps), it stays in gradient noise's usual range, and the mip chain goes down to 1x1.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeGradientNoise, bakeNoiseLevels, NOISE_PERIOD } from '../client/js/engine/noise.js';

test('the stored slope is the slope of the noise', () => {
  const f = makeGradientNoise();
  let worst = 0;
  for (let i = 0; i < 400; i++) {
    const x = (i * 7.31) % 30 + 0.13, y = (i * 3.77) % 30 + 0.29, e = 1e-4;
    const [, dx, dy] = f(x, y);
    const nx = (f(x + e, y)[0] - f(x - e, y)[0]) / (2 * e), ny = (f(x, y + e)[0] - f(x, y - e)[0]) / (2 * e);
    worst = Math.max(worst, Math.abs(nx - dx), Math.abs(ny - dy));
  }
  assert.ok(worst < 1e-3, 'largest slope error ' + worst);
});

test('it repeats every period, so the texture tiles without seams', () => {
  const f = makeGradientNoise();
  for (const [x, y] of [[0.3, 0.7], [5.5, 12.25], [31.9, 0.1]]) {
    const a = f(x, y), b = f(x + NOISE_PERIOD, y), c = f(x, y - NOISE_PERIOD);
    for (let k = 0; k < 3; k++) { assert.ok(Math.abs(a[k] - b[k]) < 1e-9); assert.ok(Math.abs(a[k] - c[k]) < 1e-9); }
  }
});

test('values stay in the range the snow shading was tuned for, and are smooth', () => {
  const f = makeGradientNoise();
  let lo = 1, hi = -1, jump = 0, prev = f(0, 0.5)[0];
  for (let i = 1; i < 20000; i++) { const v = f(i * 0.0016 * NOISE_PERIOD, 0.5)[0]; lo = Math.min(lo, v); hi = Math.max(hi, v); jump = Math.max(jump, Math.abs(v - prev)); prev = v; }
  assert.ok(lo > -1 && hi < 1 && hi - lo > 0.6, 'range ' + lo.toFixed(2) + '..' + hi.toFixed(2));
  assert.ok(jump < 0.1, 'no jumps between neighbours: ' + jump);
});

test('the mip chain halves down to 1x1 and keeps the average', () => {
  const L = bakeNoiseLevels();
  assert.equal(L[0].size, 256); assert.equal(L[L.length - 1].size, 1); assert.equal(L.length, 9);
  const mean = (d) => { let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i]; return s / (d.length / 4); };
  assert.ok(Math.abs(mean(L[0].data) - L[L.length - 1].data[0]) < 1e-4);
});

test('the 8-bit encoding keeps values and slopes within a hair of the real ones', async () => {
  const { encodeLevels, NOISE_VK, NOISE_SK } = await import('../client/js/engine/noise.js');
  const L = bakeNoiseLevels(), E = encodeLevels(L);
  let wv = 0, ws = 0;
  for (let i = 0; i < L[0].data.length; i += 4) {
    wv = Math.max(wv, Math.abs((E[0].data[i] / 255 - 0.5) * NOISE_VK - L[0].data[i]));
    ws = Math.max(ws, Math.abs((E[0].data[i + 1] / 255 - 0.5) * NOISE_SK - L[0].data[i + 1]), Math.abs((E[0].data[i + 2] / 255 - 0.5) * NOISE_SK - L[0].data[i + 2]));
  }
  assert.ok(wv < 0.004 && ws < 0.009, `value error ${wv}, slope error ${ws} (nothing clipped)`);
});
