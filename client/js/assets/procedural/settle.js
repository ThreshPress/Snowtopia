// How scenery meets the ground. Builders make everything on flat ground; the world isn't flat. Shared by the world
// (WorldView) and the check that nothing hangs in the air (tests/loose.test.js).

// piles of snow and flat things: every corner follows the ground under it
export const DRAPE = new Set(['bank', 'drift', 'lump', 'burrow', 'teamCircle', 'yetiPrint', 'pebbles', 'tuft', 'rink']);
// things that would really lie or stand along a slope: tilted as a whole, so straight things stay straight
export const LEAN = new Set(['campfire', 'logPile', 'logSled', 'sawhorse', 'crystal', 'hbVent']);

// what stands on the lake, hangs from a wall or reaches over a drop has no footing of its own to find
const FREE = new Set(['rinkBoards', 'rinkLines', 'rinkGoal', 'hbPillar', 'hbRock', 'hbCandle', 'hbPlank', 'hbBridge', 'hbMouth', 'bridge', 'lakeLantern', 'iceBoat', 'zipEnd', 'cave', 'waterfall', 'wall', 'lookout', 'kicker', 'caveMouth', 'conveyor', 'giantTree', 'treehouse', 'hut', 'igloo', 'balustrade', 'rampP', 'gate', 'barrier']);
const DEEP = 4; // (how far down a foot may reach)

// Moves the corners from `start` on (already in world coordinates) to suit the ground under prop p.
export function settle(g, start, p, T) {
  const P = g.p;
  if (DRAPE.has(p.type)) for (let i = start * 3; i < P.length; i += 3) P[i + 1] += T.bareAt(P[i], P[i + 2]) - p.y;
  else if (LEAN.has(p.type)) { const [a, b] = slope(p, T); for (let i = start * 3; i < P.length; i += 3) P[i + 1] += (P[i] - p.x) * a + (P[i + 2] - p.z) * b; }
  else if (!FREE.has(p.type)) {
    // (a rock tips with the hillside it sits on, up to a point)
    if (p.type === 'rock') { let [a, b] = slope(p, T, p.s || 1); const m = Math.hypot(a, b), q = m > 0.55 ? 0.55 / m : 1; a *= q; b *= q; for (let i = start * 3; i < P.length; i += 3) P[i + 1] += (P[i] - p.x) * a + (P[i + 2] - p.z) * b; }
    // everything else stays upright, and its feet (posts, trunks, footings; the lower half of a rock) reach down to the ground
    const s = p.s || 1;
    for (let i = start * 3; i < P.length; i += 3) {
      const d = T.bareAt(P[i], P[i + 2]) - p.y; if (P[i + 1] > p.y + (p.type === 'rock' ? Math.min(0, d) + 0.25 * s : 0.03)) continue; if (d >= 0 || d < -DEEP) continue;
      if (p.type === 'rock') { if (P[i + 1] > p.y + d - 0.1) P[i + 1] = p.y + d - 0.1 - 0.15 * s; } else P[i + 1] = Math.min(P[i + 1], p.y + d - 0.12);
    }
  }
}
// how steep the ground is at a prop, along x and along z
export function slope(p, T, d = 1.3) {
  return [(T.bareAt(p.x + d, p.z) - T.bareAt(p.x - d, p.z)) / (2 * d), (T.bareAt(p.x, p.z + d) - T.bareAt(p.x, p.z - d)) / (2 * d)];
}
