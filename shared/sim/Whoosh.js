// The Whoosh (v0.37): the Room's side of the penguins' underground (shared/world/whoosh.js). Hop in at any hole and
// you're off; you slide your own slider, and the Room follows which piece of slide you're on and how far along, keeps
// you to a speed that can be done, counts the starlight you pass through, says when you've found one of the six
// caverns or one of the six lost things, and sees you out of the hole at the end. While you're down there p.race is
// set (with `whoosh`), so everything else waits, as in a race.
import { getWhoosh, holes, slidePoint, frameAt, whereabouts, onward, reach, WH, HOLE_REACH, FIND_IDS } from '../world/whoosh.js';
import { newMover } from '../world/physics.js';

const r2 = (v) => Math.round(v * 100) / 100;
export const RUN_KEY = (id) => 'whoosh_' + id;                       // (a cavern you've been through)
export const lostCount = (has) => FIND_IDS.filter((id) => has(id)).length;

export class Whoosh {
  constructor(room) { this.room = room; this.on = room.mode.id === 'freeRoam'; }

  message(p, m) {
    if (!this.on || !m) return;
    if (m.a === 'in') this.join(p, m.h);
    else if (m.a === 'leave' && p.race && p.race.whoosh) this.out(p, p.race.from, true);
  }
  join(p, id) {
    const R = this.room, H = holes().find((h) => h.id === id);
    if (!H || p.race || p.frozen || p.carrying || p.bot || !R.near(p, H.x, H.z, HOLE_REACH + 1) || Math.abs(p.m.y - H.y) > 6) return;
    const N = getWhoosh(), seg = 'in:' + id, q = N.segs[seg], [x, y, z] = slidePoint(q, 1.5), F = frameAt(q, 1.5);
    p.race = { whoosh: true, from: id, seg, s: 1.5, a: 0, h: 0, side: 0, t: R.time, t0: R.time + WH.lead, n: 0, runs: [] };
    R.teleport(p, x, y, z, Math.atan2(F.T[0], F.T[2]));
    p.invuln = Math.max(p.invuln, 3);
    R.send(p.id, { t: 'whoosh', k: 'in', h: id, t0: r2(p.race.t0) });
  }

  // a move from someone down there: on the slides, not far on from where they were
  moved(p, x, y, z) {
    const q = p.race, R = this.room, N = getWhoosh(), dt = Math.max(0.05, R.time - q.t), far = WH.top * dt + 5, at = whereabouts(N, x, y, z, q.seg, q.s, Math.max(40, far));
    if (!at) return false;
    const on = onward(N, q.seg, q.s, at.seg, at.s); if (on > far || on < -8 || (R.time < q.t0 - 0.3 && on > 1)) return false;
    if (on > 0) {
      // everything between there and here, a piece of slide at a time (the same reach as in your own game, a hair more)
      let seg = q.seg, s0 = q.s, left = on, guard = 0;
      while (guard++ < 4) {
        const c = N.segs[seg], s1 = seg === at.seg && s0 + left <= c.L + 0.01 ? at.s : c.L;
        for (const g of c.glints) if (g.s > s0 && g.s <= s1) { const k = (on - left + g.s - s0) / on, a = q.a + (at.a - q.a) * k, h = q.h + (at.h - q.h) * k; if (reach(g, a, h) < WH.grab + 0.45) q.n++; }
        if (c.find && c.find.s > s0 - 0.5 && c.find.s <= s1 + 0.5 && reach(c.find, at.a, at.h) < WH.grab + 0.9) this.found(p, c.find);
        if (c.run && s1 > c.room.s0 + 4 && !q.runs.includes(c.run)) this.cavern(p, c.run);
        if (s1 < c.L || seg === at.seg || !c.next) break;
        left -= c.L - s0; s0 = 0; const nx = c.next.find(([to]) => to === at.seg || (N.segs[to].next || []).some(([t]) => t === at.seg)); if (!nx) break; seg = nx[0];
      }
      q.seg = at.seg; q.s = at.s;
    }
    q.a = at.a; q.h = at.h; q.t = R.time;
    return true;
  }
  cavern(p, id) {
    const R = this.room, key = RUN_KEY(id); p.race.runs.push(id);
    if (p.collected.has(key)) return;
    p.collected.add(key); R.send(p.id, { t: 'col', id: key }); R.reward(p, { xp: 60, coins: 10, quiet: true }, 'Somewhere new'); R.send(p.id, { t: 'whoosh', k: 'new', r: id });
  }
  found(p, f) {
    const R = this.room; if (p.collected.has(f.id)) return;
    p.collected.add(f.id); R.send(p.id, { t: 'col', id: f.id }); R.send(p.id, { t: 'whoosh', k: 'found', id: f.id });
    R.reward(p, { xp: 80, quiet: true }, 'Lost and found'); R.questEvent(p, 'lost', {});
  }

  tick() {
    if (!this.on) return;
    const R = this.room, N = getWhoosh();
    for (const p of R.players.values()) {
      const q = p.race; if (!q || !q.whoosh) continue;
      if (!p.connected) { this.out(p, q.from, false); continue; }
      p.invuln = Math.max(p.invuln, 1);
      const c = N.segs[q.seg]; if (c.way === 'out' && q.s >= c.L - 3) this.out(p, c.hole);
      else if (R.time > q.t0 + WH.limit) this.out(p, q.from, true);
    }
  }
  // blown out of a hole, and back on your feet in the snow
  out(p, id, back = false) {
    const R = this.room, q = p.race, H = holes().find((h) => h.id === id), [x, y, z] = H.out;
    p.race = null;
    if (!p.connected) { p.m = newMover(H.x + Math.sin(H.rot) * 3, R.T.heightAt(H.x, H.z), H.z + Math.cos(H.rot) * 3); return; }
    R.teleport(p, x, y, z, H.rot); p.invuln = Math.max(p.invuln, 2);
    const coins = back === true ? 0 : Math.min(14, Math.ceil(q.n / 7)), first = !back && !p.collected.has('whoosh_first'); R.send(p.id, { t: 'whoosh', k: 'out', h: id, n: q.n, c: coins, back: back ? 1 : 0, first: first ? 1 : 0 });
    if (back) return;
    if (first) { p.collected.add('whoosh_first'); R.send(p.id, { t: 'col', id: 'whoosh_first' }); }
    R.reward(p, { xp: 20 + Math.min(40, q.n), coins, quiet: true }, 'Whoosh!'); R.questEvent(p, 'whoosh', {});
  }
}
