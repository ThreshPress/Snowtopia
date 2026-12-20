// Night lights (v0.19): only 6 point lights fit in the shader, so walking through the village the nearest 6
// keep changing. The light that reaches any spot on the snow must change smoothly as you walk; before v0.19 a
// lamp's pool of light switched off at full strength the moment a 7th light came closer (it showed as blinking).
import test from 'node:test';
import assert from 'node:assert/strict';
import { getLayout } from '../shared/world/layout.js';
import { getTerrain } from '../shared/world/terrain.js';
import { pickLights } from '../client/js/world/lights.js';

// the light arriving at a point on the ground, with the shader's falloff (see renderer.js, "lamps and campfires")
function lightAt(lt, x, y, z) {
  let s = 0;
  for (let i = 0; i < lt.count; i++) {
    const dx = lt.pos[i * 4] - x, dy = lt.pos[i * 4 + 1] - y, dz = lt.pos[i * 4 + 2] - z, d = Math.hypot(dx, dy, dz), r = lt.pos[i * 4 + 3];
    if (d > r) continue;
    let a = 1 - d / r; a = (a * a) / (1 + d * d * 0.06);
    s += (lt.col[i * 3] + lt.col[i * 3 + 1] + lt.col[i * 3 + 2]) / 3 * a;
  }
  return s;
}

test('walking through the village at night, no pool of light jumps on or off', () => {
  const L = getLayout(), T = getTerrain();
  const env = { glow: 1 };
  // spots on the snow beside every lamp and lit window near the path
  const path = [];
  for (let i = 0; i <= 900; i++) { const t = i / 900; path.push([-70 + t * 140, -40 + t * 70 + Math.sin(t * 9) * 14]); }
  const spots = [];
  for (const p of L.props) if ((p.type === 'lamp' || p.type === 'cottage' || p.type === 'campfire') && Math.abs(p.x) < 80 && Math.abs(p.z) < 60) for (const [ox, oz] of [[1.5, 0], [-1.5, 0], [0, 2], [0, -2]]) spots.push([p.x + ox, T.heightAt(p.x + ox, p.z + oz) + 0.05, p.z + oz]);
  assert.ok(spots.length > 40, 'enough lamps to test: ' + spots.length);
  let prev = null, worst = 0, crowded = 0;
  for (const [x, z] of path) {
    const cam = { pos: [x, T.heightAt(x, z) + 3, z] };
    pickLights(L, env, cam, 0);
    if (env.lights.tmp.length > 6) crowded++;
    const now = spots.map(([sx, sy, sz]) => lightAt(env.lights, sx, sy, sz));
    if (prev) for (let k = 0; k < now.length; k++) worst = Math.max(worst, Math.abs(now[k] - prev[k]));
    prev = now;
  }
  assert.ok(crowded > 100, 'the path goes where more than 6 lights are in reach (' + crowded + ' steps)');
  // steps are ~0.18 m: a smooth handover changes a spot's light by a few hundredths; a pop by up to ~1
  assert.ok(worst < 0.12, 'largest change in the light on one spot between two steps: ' + worst.toFixed(3));
});
