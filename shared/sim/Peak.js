// The high country (v0.43), the Room's side: which camps on Mount Humbug you've got to, the rope back up to the last one,
// the two doors of the Blue Halls, the giant humbugs and the bell at the very top. Where everything is comes from
// shared/world/humbug.js and caverns.js.
import { CAMPS, SUMMIT, HUMBUG, PEAK_REWARD, GLIDER, SWEET_IDS, SWEET_MILESTONES, SWEET_REWARD, sweetCount, HILL_Z } from '../world/humbug.js';
import { MOUTHS, CAVE_UP, getCave, inCave } from '../world/caverns.js';
import { POCKET_MIN_Y } from '../world/delves.js';

export const peakKey = (id) => 'hb_' + id;
// the highest camp somebody has got to (null: none on the mountain itself yet)
export function bestCamp(has) { for (let i = CAMPS.length - 1; i > 0; i--) if (has(peakKey(CAMPS[i].id))) return CAMPS[i]; return null; }
// Fallen off? There's a rope up to your camp from anywhere in the high country a good way below it.
export function ropeFor(has, x, y, z) {
  const c = y < POCKET_MIN_Y && z < HILL_Z - 12 ? bestCamp(has) : null; if (!c) return null;
  const cy = campY(c); return y < cy - 5.5 ? c : null;
}
const Y = {}; let T0 = null;
export function campY(c, T) { if (T) T0 = T; return Y[c.id] ?? (T0 ? (Y[c.id] = T0.heightAt(c.x, c.z)) : 0); }

export class Peak {
  constructor(room) { this.room = room; this.t = 0; this.rang = -99; this.on = room.mode.id === 'freeRoam'; for (const c of CAMPS) campY(c, room.T); }
  has(p) { return (k) => p.collected.has(k); }
  // in the Blue Halls: anywhere there's air
  allowed(x, y, z) { const C = getCave(); return this.on && inCave(y) && y > C.floorAt(x, z) - 1.6 && y < C.roofAt(x, z) + 0.8; }
  tick(dt) {
    this.t += dt; if (!this.on || this.t < 0.3) return; this.t = 0;
    for (const p of this.room.players.values()) {
      if (p.bot || p.imp || !p.m || p.race || p.m.z > HILL_Z || p.m.y > POCKET_MIN_Y) continue;
      for (const c of CAMPS) if (!p.collected.has(peakKey(c.id)) && Math.hypot(p.m.x - c.x, p.m.z - c.z) < 6.5 && Math.abs(p.m.y - campY(c)) < 3) this.reach(p, c.id);
    }
  }
  reach(p, id) {
    const R = this.room; if (p.collected.has(peakKey(id))) return false;
    p.collected.add(peakKey(id)); R.send(p.id, { t: 'col', id: peakKey(id) }); R.send(p.id, { t: 'peak', k: 'camp', c: id });
    R.reward(p, { ...PEAK_REWARD[id] }, id === 'top' ? 'The top of Mount Humbug!' : CAMPS.find((c) => c.id === id).name);
    R.questEvent(p, 'peak', { id }); return true;
  }
  message(p, m) {
    if (!this.on || p.frozen || p.race || typeof m.a !== 'string') return; const R = this.room, h = p.m;
    if (m.a === 'in') { const M = MOUTHS[m.m === 'high' ? 'high' : m.m === 'low' ? 'low' : '']; if (!M || h.y > POCKET_MIN_Y || Math.hypot(h.x - M.at[0], h.z - M.at[1]) > 5 || Math.abs(h.y - M.in[1]) > 4) return; R.teleport(p, M.in[0], M.in[1] + CAVE_UP + 0.05, M.in[2], M.inYaw); return; }
    if (m.a === 'out') { const M = MOUTHS[m.m === 'high' ? 'high' : m.m === 'low' ? 'low' : '']; if (!M || !inCave(h.y) || Math.hypot(h.x - M.in[0], h.z - M.in[2]) > 7 || Math.abs(h.y - CAVE_UP - M.in[1]) > 4) return; R.teleport(p, M.out[0], R.T.heightAt(M.out[0], M.out[1]) + 0.05, M.out[1], M.outYaw); return; }
    if (m.a === 'rope') { // (back up to the last camp you got to: never further)
      const c = ropeFor(this.has(p), h.x, h.y, h.z); if (!c) return; R.teleport(p, c.x, campY(c) + 0.05, c.z, (c.a * Math.PI) / 180 + Math.PI / 2); return;
    }
    if (m.a === 'bell') {
      if (Math.hypot(h.x - SUMMIT.bell[0], h.z - SUMMIT.bell[1]) > 4 || Math.abs(h.y - HUMBUG.top) > 3 || R.time - this.rang < 2.5) return;
      this.rang = R.time; R.broadcast({ t: 'peak', k: 'bell', id: p.id, first: p.collected.has(peakKey('top')) ? 0 : 1 });
      this.reach(p, 'top');
      if (!p.collected.has(GLIDER)) { p.collected.add(GLIDER); R.send(p.id, { t: 'col', id: GLIDER }); R.send(p.id, { t: 'peak', k: 'wing' }); }
    }
  }
  sweet(p, c) {
    const R = this.room; if (!this.on || p.collected.has(c.id) || !SWEET_IDS.includes(c.id)) return;
    p.collected.add(c.id); R.send(p.id, { t: 'col', id: c.id }); const n = sweetCount(this.has(p)), M = SWEET_MILESTONES[n];
    R.reward(p, { xp: SWEET_REWARD.xp, coins: SWEET_REWARD.coins * R.explore.coinMult() }, 'Giant humbug ' + n + '/' + SWEET_IDS.length);
    if (M) R.reward(p, { cosmetic: M.cosmetic, xp: M.xp }, M.why);
  }
}
