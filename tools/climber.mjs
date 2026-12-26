// A climber for the tests: runs and jumps from one spot to the next with the real movement code, the way a person would
// (run at it, jump at the edge, flip if it's still high or far, wait for a slab to come within reach).
import { moveCharacter, newMover, PhysicsWorld } from '../shared/world/physics.js';
import { getLayout } from '../shared/world/layout.js';
import { getTerrain } from '../shared/world/terrain.js';

export function climber({ jump = 1, speed = 1, dt = 1 / 60, glider = false } = {}) {
  const L = getLayout(), T = getTerrain(), W = new PhysicsWorld(L, T), C = { W, L, T, t: 0, s: null, mods: { speed, jump, glider }, log: [], pulls: 0 };
  const step = (input) => { C.t += dt; W.time = C.t; W.bob(C.t); moveCharacter(C.s, { mx: 0, mz: 0, sprint: false, jump: false, slide: false, ...input }, dt, W, { ...C.mods }); if (C.s.pulled) C.pulls++; };
  C.step = step;
  C.at = (x, y, z) => { C.s = newMover(x, y, z); for (let i = 0; i < 20; i++) step({}); return C; };
  // to: { x, z, y?, r (close enough), bob?: () => its height now }
  C.go = (to, max = 14) => {
    const s = C.s, r = to.r || 0.7; let hold = 0;
    for (let k = 0; k < max / dt; k++) {
      const dx = to.x - s.x, dz = to.z - s.z, d = Math.hypot(dx, dz), ty = to.bob ? to.bob() : to.y ?? C.W.groundAt(to.x, to.z, 1e4, 0.2).y;
      if (d < r && s.grounded && Math.abs(s.y - ty) < 0.7) return true;
      const ux = dx / (d || 1), uz = dz / (d || 1);
      let go = 1, j = false, sprint = d > 4;
      if (s.grounded) {
        // (wait for a slab to come down to where you can reach it, or for the one you're on to carry you up)
        if ((to.bob && ty - s.y > 1.5 && d < 7) || (s.groundCol && s.groundCol.bob && ty - s.y > 1.8)) go = 0;
        else {
          const ahead = W.groundAt(s.x + ux * 0.55, s.z + uz * 0.55, s.y + 0.1, 0.1).y, far = W.groundAt(s.x + ux * 1.1, s.z + uz * 1.1, s.y + 0.1, 0.1).y, up = W.groundAt(s.x + ux * 1.0, s.z + uz * 1.0, s.y + 3.4, 0.1).y;
          if ((ahead < s.y - 0.7 && far < s.y - 0.7) || up > s.y + 0.6 || (ty > s.y + 0.7 && d < 3.6)) { j = true; }
        }
      } else if (s.jumps < 2 && s.vy < 1.2 && (ty > s.y - 0.5 || d > 3.4)) j = true;
      if (!s.grounded && d < 0.35) go = 0; else if (!s.grounded && d < 1.4) go = 0.6;
      step({ mx: ux * go, mz: uz * go, sprint, jump: j }); hold++;
    }
    return false;
  };
  return C;
}
