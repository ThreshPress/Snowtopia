// Castle battles (v0.18): where they start. Two team circles in the snow either side of the path outside Glacier
// Keep's south gate; you step on one to join a battle (see shared/sim/castle.js). Shared by the layout (props),
// the Room (who's standing where) and the client (the panel and the map).
export const CIRCLES = { peppermint: { x: -8, z: 40 }, frost: { x: 8, z: 40 }, r: 2.5 };
// where you arrive when you answer the battle horn, and where you're back to after a battle
export const CASTLE_SPOT = { x: 0, z: 37 };
export const BATTLE_MODES = ['teamBattle', 'capturePresent', 'freezeTag'];

// the team circle at (x, z), or null
export function circleAt(x, z) {
  for (const team of ['peppermint', 'frost']) {
    const c = CIRCLES[team];
    if (Math.hypot(x - c.x, z - c.z) < CIRCLES.r) return team;
  }
  return null;
}
export function nearCircles(x, z, d = 18) { return Math.hypot(x - CASTLE_SPOT.x, z - (CIRCLES.frost.z)) < d; }
