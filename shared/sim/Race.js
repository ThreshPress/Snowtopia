// The race down the Fjord Run (v0.31): the Room's side of shared/world/fjord.js. Torpedo's Waddle Gang "borrowed"
// Captain Grumbleton's foghorn as the prize; whoever beats them wins it back (and can race again any time after).
// Talk to Torpedo on the Overlook and you're on the start line; anyone else in your world who joins in before the
// off races in the same heat. You slide your own racer; the Room follows where you are along the run, keeps you to a
// believable speed, counts the coins you pass through and says who came where. The gang's race is the same sums on
// every machine (gangRun), a little slower each time you lose.
import { getRun, runPoint, gridSpot, locate, gangRun, RACE } from '../world/fjord.js';
import { newMover } from '../world/physics.js';

const r2 = (v) => Math.round(v * 100) / 100;
export const RACE_BACK = [20.4, 146.2, Math.PI]; // where you come back to: beside Torpedo, x, z, facing

export class Race {
  constructor(room) { this.room = room; this.on = room.mode.id === 'freeRoam'; this.heats = new Map(); this.n = 0; }

  message(p, m) {
    if (!this.on || !m || typeof m.a !== 'string') return;
    if (m.a === 'join') this.join(p);
    else if (m.a === 'leave' && p.race && !p.race.fly && !p.race.whoosh) this.leave(p);
  }
  // you can race once the lighthouse is shining (it's Torpedo's next stop after the cellar)
  can(p) { return p.collected.has('delve_lighthouse'); }
  join(p) {
    const R = this.room, npc = R.L.npcs.find((q) => q.id === 'torpedo');
    if (p.race || p.frozen || p.carrying || p.bot || !npc || !this.can(p) || !R.near(p, npc.x, npc.z, 6)) return;
    let h = [...this.heats.values()].find((q) => R.time < q.t0 - 1.2 && q.who.size < 8);
    if (!h) { h = { id: ++this.n, t0: R.time + RACE.grid, who: new Map(), ease: 0 }; this.heats.set(h.id, h); }
    const slot = [0, 4, 5, 6, 7, 1, 2, 3][h.who.size], q = gridSpot(slot), [x, y, z, yaw] = runPoint(getRun(), q.s, q.u);
    // (the gang goes easier on whoever needs it most)
    h.ease = Math.max(h.ease, Math.min(5, p.raceLost | 0));
    h.who.set(p.id, { slot, done: null });
    p.race = { h: h.id, s: q.s, u: q.u, t: R.time, coins: new Set() };
    R.teleport(p, x, y, z, yaw);
    p.invuln = Math.max(p.invuln, 3);
    this.tell(h);
  }
  // everyone in the heat hears who's in it, when the off is and how the gang's feeling
  tell(h) {
    const o = { t: 'race', k: 'grid', h: h.id, t0: r2(h.t0), e: h.ease, who: [...h.who].map(([id, q]) => [id, q.slot]) };
    for (const id of h.who.keys()) this.room.send(id, o);
  }

  // a move from someone in a race: they have to be on the run, near where they were, at a speed that can be done
  moved(p, x, y, z) {
    // (as far on as they could have got since the last one, so a hiccup in the network doesn't strand anyone)
    const q = p.race, R = this.room, dt = Math.max(0.05, R.time - q.t), at = locate(getRun(), x, z, q.s, Math.max(40, RACE.top * dt + 6)), h = this.heats.get(q.h);
    if (!at || !h) return false;
    if (at.s - q.s > RACE.top * dt + 3 || (R.time < h.t0 - 0.25 && at.s > q.s + 1)) return false;
    if (at.s > q.s) {
      const run = getRun();
      for (const [i, c] of run.coins.entries()) if (c.s > q.s - 1 && c.s <= at.s + 1 && Math.abs(c.u - (at.u + q.u) / 2) < 1.9) q.coins.add(i);
      q.s = at.s;
    }
    q.u = at.u; q.t = R.time;
    return true;
  }

  tick() {
    if (!this.on || !this.heats.size) return;
    const R = this.room, run = getRun();
    for (const h of this.heats.values()) {
      for (const id of [...h.who.keys()]) {
        const p = R.players.get(id), w = h.who.get(id);
        if (!p || !p.race || p.race.h !== h.id) { h.who.delete(id); continue; }
        if (!p.connected) { this.back(p, false); h.who.delete(id); continue; }
        p.invuln = Math.max(p.invuln, 1); // (nobody can snowball you off the run)
        if (w.done === null && p.race.s >= run.finish) this.finish(h, p, w);
        else if (w.done === null && R.time > h.t0 + RACE.limit) { R.send(p.id, { t: 'race', k: 'over' }); this.back(p); h.who.delete(id); }
        else if (w.done !== null && R.time > w.backAt) { this.back(p); h.who.delete(id); }
      }
      if (!h.who.size) this.heats.delete(h.id);
    }
  }

  finish(h, p, w) {
    const R = this.room, t = Math.max(1, R.time - h.t0), gang = gangRun(h.ease);
    w.done = t; w.backAt = R.time + 6;
    const ahead = gang.filter((g) => g.fin !== null && g.fin < t).length, people = [...h.who.values()].filter((q) => q !== w && q.done !== null && q.done < t).length;
    const won = ahead === 0, first = won && !p.collected.has('foghorn'), coins = p.race.coins.size;
    R.broadcast({ t: 'race', k: 'end', id: p.id, h: h.id, time: r2(t), place: ahead + people + 1, gang: ahead + 1, of: gang.length + h.who.size, won: won ? 1 : 0, first: first ? 1 : 0, coins });
    p.raceLost = won ? 0 : Math.min(5, (p.raceLost | 0) + 1);
    if (won) {
      if (first) {
        // the foghorn, and what's rolled up inside it
        for (const id of ['foghorn', 'scrap_3']) { p.collected.add(id); R.send(p.id, { t: 'col', id }); }
        R.reward(p, { xp: 300, coins: 60 }, 'You won back the foghorn!');
      } else R.reward(p, { xp: 80, coins: 15 }, 'You beat the Waddle Gang!');
      R.questEvent(p, 'race', { id: 'fjord' });
    } else R.reward(p, { xp: 25, coins: 3 }, 'You finished the Fjord Run!');
    if (coins) R.reward(p, { coins: Math.ceil(coins / 3), quiet: true }, 'Coins on the ice');
  }

  leave(p) { const h = this.heats.get(p.race.h); if (h) h.who.delete(p.id); this.back(p); }
  // back up to the Overlook, beside Torpedo
  back(p, tell = true) {
    const R = this.room, [x, z, yaw] = RACE_BACK, y = R.T.heightAt(x, z);
    p.race = null;
    if (tell) { R.teleport(p, x, y, z, yaw); R.send(p.id, { t: 'race', k: 'back' }); }
    else { p.m = newMover(x, y, z); p.yaw = yaw; }
  }
}
