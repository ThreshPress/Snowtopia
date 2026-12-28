// Starlight Night (v0.32): the Room's side of the flight over Snowball Kingdom (shared/world/skyride.js). Once all eight
// reindeer are home, Pip has another go at flying, with you on his back; after that he'll take you up any time.
// You fly your own; the Room follows where you are along the ride, keeps you to a believable speed, counts the
// starlight you pass through and pops the Frost Imps' balloons you throw at. While you're up, p.race is set (with
// `fly`), so nobody can snowball you out of the sky and everything else waits, as in a race.
import { getRide, ridePoint, rideFind, FLY, IMP_STARS } from '../world/skyride.js';
import { PIP_SPOT, barnAt, BARN, LOFT_SCRAP } from '../world/herd.js';
import { newMover } from '../world/physics.js';

const r2 = (v) => Math.round(v * 100) / 100;
export const FLY_KEY = 'pip_flies';

export class Flight {
  constructor(room) { this.room = room; this.on = room.mode.id === 'freeRoam'; }

  // your quest has got as far as Starlight Night, or he's flown before
  can(p) { const q = p.quests && p.quests.herd; return p.collected.has(FLY_KEY) || !!(q && !q.done && q.step >= 1); }
  message(p, m) {
    if (!this.on || !m) return;
    if (m.a === 'join') this.join(p);
    else if (m.a === 'pop' && p.race && p.race.fly) this.pop(p, m.i | 0);
    else if (m.a === 'leave' && p.race && p.race.fly) this.back(p);
    else if (m.a === 'scrap') this.scrap(p);
  }
  join(p) {
    const R = this.room;
    if (p.race || p.frozen || p.carrying || p.bot || !this.can(p) || !R.near(p, PIP_SPOT[0], PIP_SPOT[1], 7)) return;
    const F = getRide(), [x, y, z, yaw] = ridePoint(F, F.start);
    p.race = { fly: true, s: F.start, u: 0, h: 0, t: R.time, t0: R.time + FLY.lead, stars: new Set(), pops: new Set(), popT: -9, first: !p.collected.has(FLY_KEY) };
    R.teleport(p, x, y, z, yaw);
    p.invuln = Math.max(p.invuln, 3);
    R.send(p.id, { t: 'fly', k: 'on', t0: r2(p.race.t0), first: p.race.first ? 1 : 0 });
  }

  // a move from someone in the air: near where they were, at a speed that can be done
  moved(p, x, y, z) {
    const q = p.race, R = this.room, dt = Math.max(0.05, R.time - q.t), F = getRide(), at = rideFind(F, x, y, z, q.s, Math.max(40, FLY.top * dt + 6));
    if (!at || at.s - q.s > FLY.top * dt + 3 || (R.time < q.t0 - 0.25 && at.s > q.s + 1) || at.s > F.start + FLY.top * Math.max(0, R.time - q.t0 + 0.4) + 6) return false;
    if (at.s > q.s) {
      // (the same reach as in your own game, a hair more, from where you were as you went by it)
      for (let i = 0; i < F.stars.length; i++) { const c = F.stars[i]; if (c.s <= q.s - 0.8 || c.s > at.s + 0.8 || q.stars.has(i)) continue; const k = Math.max(0, Math.min(1, (c.s - q.s) / (at.s - q.s))); if (Math.abs(c.u - q.u - (at.u - q.u) * k) < FLY.grab + 0.15 && (at.s < F.up || Math.abs(c.h - q.h - (at.h - q.h) * k) < FLY.grab + 0.15)) q.stars.add(i); }
      q.s = at.s;
    }
    q.u = at.u; q.h = at.h; q.t = R.time;
    return true;
  }

  // a snowball from up here: it finds its balloon if there's one close enough ahead
  pop(p, i) {
    const F = getRide(), q = p.race, imp = F.imps[i], R = this.room;
    if (!imp || q.pops.has(i) || R.time - q.popT < FLY.popGap || imp.s < q.s - 3 || imp.s > q.s + FLY.popAhead + 6) return;
    q.popT = R.time; q.pops.add(i);
    R.send(p.id, { t: 'fly', k: 'pop', i });
  }

  tick() {
    if (!this.on) return;
    const R = this.room, F = getRide();
    for (const p of R.players.values()) {
      const q = p.race; if (!q || !q.fly) continue;
      if (!p.connected) { this.back(p, false); continue; }
      p.invuln = Math.max(p.invuln, 1);
      if (!q.done && q.s >= F.land - 3) this.finish(p);
      else if (q.done && R.time > q.done + 1.1) this.back(p);
      else if (!q.done && R.time > q.t0 + FLY.limit) { R.send(p.id, { t: 'fly', k: 'over' }); this.back(p); }
    }
  }

  finish(p) {
    const R = this.room, q = p.race, F = getRide(), n = q.stars.size + q.pops.size * IMP_STARS, of = F.stars.length + F.imps.length * IMP_STARS;
    q.done = R.time;
    R.send(p.id, { t: 'fly', k: 'end', n, of, imps: q.pops.size, first: q.first ? 1 : 0 });
    if (q.first) {
      p.collected.add(FLY_KEY); R.send(p.id, { t: 'col', id: FLY_KEY });
      R.reward(p, { xp: 400, coins: 80 }, 'Pip can FLY!');
      R.broadcast({ t: 'toast', text: p.name + ' helped Pip fly for the very first time!' }, p.id);
      R.questEvent(p, 'fly', {});
    } else R.reward(p, { xp: 60, coins: 5 + Math.round((n / of) * 25) }, 'Starlight ride!');
  }

  // back on the ground beside him in the paddock
  back(p, tell = true) {
    const R = this.room, [x, z] = barnAt(0.4, 9.4), y = R.T.heightAt(x, z), yaw = BARN.rot + Math.PI;
    p.race = null;
    if (tell) { R.teleport(p, x, y, z, yaw); R.send(p.id, { t: 'fly', k: 'off' }); }
    else { p.m = newMover(x, y, z); p.yaw = yaw; }
  }

  // the fourth scrap of the invitation, up in the hay loft: it blew in through the window a hundred winters ago
  scrap(p) {
    const R = this.room, q = p.quests && p.quests.herd, [x, z, h] = LOFT_SCRAP;
    if (!q || q.done || q.step !== 2 || p.collected.has('scrap_4') || p.frozen || Math.hypot(p.m.x - x, p.m.z - z) > 3 || p.m.y < BARN.y + h - 1) return;
    p.collected.add('scrap_4'); R.send(p.id, { t: 'col', id: 'scrap_4' });
    R.reward(p, { xp: 100 }, 'A scrap of an old invitation!');
    R.questEvent(p, 'collect', { kind: 'scrap', item: 4 });
  }
}
