// Your sled (v0.33): two golden runners that curl up at the front, joined to a slatted red deck by posts, with a
// curled-over nose to brace your feet on. The top of the deck is DECK above the snow: whoever's on it sits at that
// height (CharacterView's SITS), and the sled itself stands on the ground.
import { SURF, mixc, tube } from './sculpt.js';

export const DECK = 0.27;
export function sled(g) {
  const red = '#dc3c50', dark = mixc(red, '#5a1020', 0.35), gold = '#f3bb38', wood = '#a9683a';
  // the deck: five slats, a rail down each side, and the front swept up into a curl
  for (let i = -2; i <= 2; i++) g.box(i * 0.148, DECK - 0.05, -0.06, 0.14, 0.05, 1.36, i % 2 ? '#e4495c' : red, { jitter: 0, e: SURF.GLOSS, round: 0.3 });
  for (const s of [-1, 1]) tube(g, [[s * 0.385, DECK, -0.76], [s * 0.385, DECK + 0.015, 0], [s * 0.385, DECK + 0.02, 0.5], [s * 0.375, DECK + 0.1, 0.72], [s * 0.36, DECK + 0.24, 0.8]], 0.034, { seg: 8, sub: 4, col: dark, e: SURF.GLOSS });
  const curl = [[0.6, 0.0], [0.7, 0.035], [0.77, 0.115], [0.795, 0.215], [0.77, 0.29]];
  for (let i = 0; i < 4; i++) { const [z0, y0] = curl[i], [z1, y1] = curl[i + 1], a = Math.atan2(y1 - y0, z1 - z0), l = Math.hypot(z1 - z0, y1 - y0); g.pushT(0, DECK - 0.045 + (y0 + y1) / 2, (z0 + z1) / 2, 0, -a); g.box(0, 0, 0, 0.74, 0.045, l + 0.04, i % 2 ? '#e4495c' : red, { jitter: 0, e: SURF.GLOSS, bevel: 0 }); g.pop(); }
  tube(g, [[-0.37, DECK + 0.245, 0.775], [0.37, DECK + 0.245, 0.775]], 0.036, { seg: 8, col: gold, e: SURF.GLOSS });
  // two cross-bars under it, four posts, and the runners
  for (const z of [-0.5, 0.36]) {
    g.box(0, DECK - 0.1, z, 0.72, 0.055, 0.09, wood, { jitter: 0, e: SURF.BASE, bevel: 0 });
    for (const s of [-1, 1]) tube(g, [[s * 0.33, DECK - 0.06, z], [s * 0.36, 0.03, z]], 0.026, { seg: 7, col: gold, e: SURF.GLOSS });
  }
  for (const s of [-1, 1]) tube(g, [[s * 0.36, 0.05, -0.86], [s * 0.36, 0.026, -0.7], [s * 0.36, 0.026, 0], [s * 0.36, 0.026, 0.55], [s * 0.36, 0.075, 0.79], [s * 0.36, 0.2, 0.94], [s * 0.36, 0.36, 0.925], [s * 0.36, 0.435, 0.82], [s * 0.36, 0.42, 0.775]], 0.027, { seg: 8, sub: 4, col: gold, e: SURF.GLOSS });
  // the rope handle, looped over the nose
  tube(g, [[-0.3, DECK + 0.25, 0.77], [-0.22, DECK + 0.33, 0.66], [0, DECK + 0.36, 0.58], [0.22, DECK + 0.33, 0.66], [0.3, DECK + 0.25, 0.77]], 0.014, { seg: 6, sub: 5, col: '#f4e4c0', e: SURF.FABRIC });
  return g;
}
