// Little point lights for the night: street lamps and campfires, nearest few to the camera.
import { CAVE_LAMPS, CAVE_UP } from '../../../shared/world/caverns.js';
import { RINK } from '../../../shared/world/aurora.js';
import { getTerrain } from '../../../shared/world/terrain.js';
import { OPEN, toWorld } from '../../../shared/world/interiors.js';
import { DELVES, POCKET_MIN_Y } from '../../../shared/world/delves.js';

let ALL = null;
// delve lights that come and go (a boiler that's lit): key -> brightness, set by DelveView each frame
let DYN = {};
export function setDelveLights(m) { DYN = m || {}; }
function collect(L) {
  const T = getTerrain(), out = [];
  for (const p of L.props) {
    // the fires and lamps inside the walk-in buildings (always on)
    if (OPEN[p.open]) for (const l of OPEN[p.open].lights) { const [x, z] = toWorld(p, l.x, l.z); out.push({ x, y: T.heightAt(p.x, p.z) + l.y + OPEN[p.open].floor, z, r: l.r, c: l.c, k: l.k, fire: !!l.fire, indoor: true }); }
    if (p.type === 'lamp') {
      // the cane lamp's lantern hangs off to the side of the pole
      const off = p.v === 'cane' ? 0.6 : 0, r = p.rot || 0;
      const x = p.x + Math.cos(r) * off, z = p.z - Math.sin(r) * off;
      out.push({ x, y: T.heightAt(p.x, p.z) + (p.v === 'cane' ? 2.55 : 3.0), z, r: 11, c: [1.0, 0.7, 0.4], k: 2.4, night: true });
    } else if ((p.type === 'cottage' || p.type === 'gingerHouse') && p.lit !== false && !p.old) {
      // warm light spilling from the front windows onto the snow at night
      const r = p.rot || 0, lz = p.d / 2 + 1.4;
      out.push({ x: p.x + Math.sin(r) * lz, y: T.heightAt(p.x, p.z) + 1.4, z: p.z + Math.cos(r) * lz, r: 7.5, c: [1.0, 0.72, 0.42], k: 1.5, night: true });
    } else if (p.type === 'stables') { // (a lantern's worth over each row of stalls, and one up in the loft)
      const c = Math.cos(p.rot), s = Math.sin(p.rot);
      for (const [lx, y, lz, r] of [[-5.7, 1.9, 1.6, 8], [5.7, 1.9, 1.6, 8], [0, 4.6, 1.2, 6]]) out.push({ x: p.x + lx * c + lz * s, y: T.heightAt(p.x, p.z) + y, z: p.z - lx * s + lz * c, r, c: [1.0, 0.72, 0.42], k: 2.2, night: true });
    } else if (p.type === 'feast') { // (the string of lights over the festival table)
      const c = Math.cos(p.rot), s = Math.sin(p.rot);
      for (const lx of [-2.2, 2.2]) out.push({ x: p.x + lx * c + 0.9 * s, y: T.heightAt(p.x, p.z) + 3.0, z: p.z - lx * s + 0.9 * c, r: 8.5, c: [1.0, 0.74, 0.44], k: 2.3, night: true });
    } else if (p.type === 'oven') {
      out.push({ x: p.x + Math.sin(p.rot) * 1.7, y: T.heightAt(p.x, p.z) + 0.9, z: p.z + Math.cos(p.rot) * 1.7, r: 7, c: [1.0, 0.52, 0.2], k: 2.0, fire: true });
    } else if (p.type === 'rinkBoards') { // (the four lamp posts round the rink, and the strings of lights between them)
      for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) out.push({ x: p.x + x * (RINK.hw - 9), y: p.y + 6.0, z: p.z + z * (RINK.hd - 5.5), r: 22, c: [1.0, 0.86, 0.66], k: 3.0, night: true });
    } else if (p.type === 'campfire') {
      out.push({ x: p.x, y: T.heightAt(p.x, p.z) + 0.75, z: p.z, r: 12, c: [1.0, 0.52, 0.2], k: 3.0, fire: true });
    }
  }
  // the delves' lamps and fires (up in their pockets: only lit while the camera's up there too)
  for (const D of Object.values(DELVES)) for (const l of D.lights) out.push({ x: D.origin[0] + l.x, y: D.origin[1] + l.y, z: D.origin[2] + l.z, r: l.r, c: l.c, k: l.k, fire: !!l.fire, indoor: true, pocket: true, dyn: l.dyn || null });
  for (const l of CAVE_LAMPS) out.push({ x: l.x, y: l.y + CAVE_UP, z: l.z, r: l.r, c: l.c || [1, 0.68, 0.36], k: l.k, fire: !!l.w, indoor: true, pocket: true });
  return out;
}

// Fills env.lights = { count, pos: Float32Array(24), col: Float32Array(18) }
export function pickLights(L, env, cam, time) {
  if (!ALL) ALL = collect(L);
  const glow = env.glow ?? 0;
  const lt = env.lights || (env.lights = { count: 0, pos: new Float32Array(24), col: new Float32Array(18), tmp: [] });
  const cx = cam.pos[0], cz = cam.pos[2], inPocket = cam.pos[1] > POCKET_MIN_Y, tmp = lt.tmp; tmp.length = 0;
  for (const l of ALL) {
    if (!!l.pocket !== inPocket) continue;
    const k = l.pocket ? (l.dyn ? DYN[l.dyn] ?? 1 : 1) : l.night ? glow : 0.6 + glow * 0.4;
    if (k < 0.02) continue;
    const d = Math.hypot(l.x - cx, l.z - cz);
    if (d < 60) tmp.push([d, l, k]);
  }
  tmp.sort((a, b) => a[0] - b[0]);
  const n = Math.min(6, tmp.length);
  // Only 6 lights fit in the shader. The 7th nearest is the next one waiting to come in, so the last ones fade
  // out as it gets close and are dark by the time the two swap places: walking through the village at night,
  // no lamp's pool of light ever switches off or on at full strength (v0.19; that showed as blinking).
  const next = tmp.length > n ? tmp[n][0] : 99;
  for (let i = 0; i < n; i++) {
    const [d, l, k0] = tmp[i];
    // fade the farthest ones in and out smoothly, and let fires flicker
    const fade = Math.max(0, Math.min(1, (60 - d) / 15, (next - d) / 6));
    const fl = l.fire ? 0.82 + 0.18 * Math.sin(time * 13 + l.x) * Math.sin(time * 7.3 + l.z) : 1;
    const k = l.k * k0 * fade * fl;
    lt.pos[i * 4] = l.x; lt.pos[i * 4 + 1] = l.y; lt.pos[i * 4 + 2] = l.z; lt.pos[i * 4 + 3] = l.r;
    lt.col[i * 3] = l.c[0] * k; lt.col[i * 3 + 1] = l.c[1] * k; lt.col[i * 3 + 2] = l.c[2] * k;
  }
  lt.count = n;
}
