// What the things you build are made of (v0.38). Steps, bridges and bouncers come in any size, so they're put
// together from a few small shapes: a staircase is so many treads, each a packed-snow block (stretched down to the
// ground) with a snowy cap. That's what lets them build themselves in front of you, one step after another, and it
// keeps them cheap: every tread in the world is one drawing of the same little block (see BuildBatch).
import { GB } from '../engine/geometry.js';
import { C } from '../assets/palette.js';
import { star } from '../assets/procedural/items.js';
import { EMIT } from '../engine/geometry.js';
import { SM } from '../../../shared/sim/smart.js';

const W = SM.stepW, B = SM.bridgeW;
export const PART_GEO = {
  // a tread: its top is at y 0, its front edge (the way you come up from) at -z
  // (a plain slab with a round nose and a lump at each end: there can be hundreds of these)
  cap(g) { g.box(0, -0.16, 0.05, W, 0.16, SM.run + 0.03, C.snow, { jitter: 0.015, bevel: 0 }); g.pushT(0, -0.08, 0.05 - (SM.run + 0.03) / 2, 0, 0, Math.PI / 2).cyl(0, -W / 2, 0, 0.082, 0.082, W, 8, C.snow, { jitter: 0.01 }).pop(); for (const s of [-1, 1]) g.sphere(s * (W / 2 - 0.06), 0.02, 0.0, 0.17, C.snow, { detail: 1, sy: 0.85, jitter: 0.02 }); },
  core(g) { g.box(0, -1, 0, W - 0.1, 1, SM.run + 0.02, '#cfe0f4', { jitter: 0.02, bevel: 0 }); }, // (stretched down as far as it has to go)
  // a pennant by the top step: somebody built this
  flag(g) { for (let i = 0; i < 6; i++) g.cyl(0, i * 0.25, 0, 0.045, 0.045, 0.25, 8, i % 2 ? C.white : C.red, { jitter: 0 }); g.sphere(0, 1.54, 0, 0.085, C.gold, { detail: 1 }); const c = [0.18, 0.55, 0.95]; for (const s of [1, -1]) g.tri(s > 0 ? [0.03, 1.46, 0] : [0.03, 1.1, 0], s > 0 ? [0.03, 1.1, 0] : [0.03, 1.46, 0], [0.62, 1.28, 0.04 * s], c, 0); },
  // a slab of the bridge, and what holds it up underneath
  slab(g) { g.box(0, -0.2, 0, B, 0.2, SM.slab + 0.03, C.snow, { round: 0.28, jitter: 0.02 }); for (const s of [-1, 1]) { g.sphere(s * (B / 2 - 0.05), 0.07, -0.14, 0.19, C.snow, { detail: 1, sy: 0.95, jitter: 0.02 }); g.sphere(s * (B / 2 - 0.05), 0.07, 0.16, 0.18, C.snow, { detail: 1, sy: 0.9, jitter: 0.02 }); } },
  under(g) { g.box(0, -1, 0, B - 0.28, 1, SM.slab + 0.02, '#c3d8f2', { jitter: 0.02, bevel: 0 }); },
  // the pillar under a bridge that goes out over nothing: packed snow, spreading out under the deck, in a drift at the bottom
  leg(g) { g.cyl(0, -1, 0, SM.legR, SM.legR, 1, 14, '#d3e2f5', { jitter: 0.02 }); },
  knob(g) { g.cyl(0, -0.62, 0, SM.legR, 0.86, 0.66, 14, C.snowShade, { jitter: 0.02 }); g.cyl(0, -0.74, 0, SM.legR + 0.07, SM.legR + 0.07, 0.13, 14, C.red, { jitter: 0 }); },
  drift(g) { g.sphere(0, -0.08, 0, 0.78, C.snow, { detail: 2, sy: 0.42, jitter: 0.03 }); },
  post(g) { g.cyl(0, -0.25, 0, 0.13, 0.15, 0.3, 10, C.snow); for (let i = 0; i < 4; i++) g.cyl(0, 0.03 + i * 0.22, 0, 0.075, 0.075, 0.22, 10, i % 2 ? C.white : C.red, { jitter: 0 }); g.sphere(0, 1.02, 0, 0.17, C.snow, { detail: 2 }); },
  // the bouncer: a striped drum with a snow rim and an ice skin that gives
  drum(g) { const r = SM.bounceR; g.cyl(0, -0.45, 0, r + 0.04, r + 0.1, 0.72, 22, C.snowShade, { jitter: 0.02 }); for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; g.pushT(Math.sin(a) * (r + 0.05), 0.02, Math.cos(a) * (r + 0.05), a).box(0, 0, 0, 0.2, 0.27, 0.05, i % 2 ? C.red : C.white, { jitter: 0 }).pop(); } g.torus(0, 0.36, 0, r - 0.02, 0.14, 26, 8, C.snow); },
  skin(g) { const r = SM.bounceR; g.cyl(0, 0.3, 0, r - 0.06, r - 0.06, 0.1, 24, '#59c7ff', { jitter: 0, top: '#7fdcff' }); g.pushT(0, 0.43, 0); star(g, 0.5, 0.035, C.gold, EMIT.SOFT); g.pop(); },
};
export const partGeo = (assets, id) => assets.cached('snowpart:' + id, () => { const g = new GB(); PART_GEO[id](g); return g.smoothNormals(id === 'core' || id === 'under' ? 30 : 62); });

// (leg: where a bridge's pillar goes, from bridgeLeg)
// The parts of one steps, bridge or bouncer: [shape, x, y, z, turn, stretch up, when it pops in (seconds), sound]
export function smartParts(k, x, y, z, r, a, b, leg = null) {
  const out = [], dx = Math.sin(r), dz = Math.cos(r), at = (u, v) => [x + dx * u + dz * v, z + dz * u - dx * v];
  if (k === 'steps') {
    const T = Math.min(0.055, 1.05 / a), low = y - b * 0.5;
    for (let i = 0; i < a; i++) { const [px, pz] = at((i + 0.5) * SM.run, 0), top = y + (i + 1) * SM.rise - 0.06, t = i * T; out.push(['core', px, top - 0.12, pz, r, top - 0.12 - low, t], ['cap', px, top, pz, r, 1, t, i]); }
    if (a >= 8) for (const s of [-1, 1]) { const [px, pz] = at((a - 0.6) * SM.run, s * (W / 2 - 0.06)); out.push(['flag', px, y + a * SM.rise - 0.02, pz, r + Math.PI * 0.5, 1, a * T + 0.1]); }
  } else if (k === 'bridge') {
    const T = Math.min(0.075, 1.2 / a), up = b * 0.1;
    for (let i = 0; i < a; i++) { const f = (i + 0.5) / a, [px, pz] = at((i + 0.5) * SM.slab, 0), py = y + up * f, arch = 0.14 + 0.85 * Math.pow(Math.abs(f * 2 - 1), 2.4), t = i * T; out.push(['slab', px, py, pz, r, 1, t, i], ['under', px, py - 0.16, pz, r, arch, t]); }
    if (leg) { const t = a * T; out.push(['leg', leg.x, leg.y1 - 0.4, leg.z, r, Math.max(0.1, leg.y1 - leg.y0 - 0.1), t], ['knob', leg.x, leg.y1 + 0.02, leg.z, r, 1, t], ['drift', leg.x, leg.y0, leg.z, r, 1, t]); }
    for (const [u, t] of [[0.25, 0.05], [a * SM.slab - 0.25, a * T + 0.1]]) for (const s of [-1, 1]) { const [px, pz] = at(u, s * (B / 2 - 0.05)); out.push(['post', px, y + up * u / (a * SM.slab), pz, r, 1, t]); }
  } else { out.push(['drum', x, y, z, r, 1, 0, 0], ['skin', x, y, z, r, 1, 0.12, 4]); }
  return out;
}
