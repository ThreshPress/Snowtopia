// The quest helper (v0.23): one gold marker on screen showing where to head next (the tracked quest's nearest
// step, or a villager with a new quest when there's nothing else), with the distance, sliding to the edge of the
// screen with an arrow when it's behind you or off to the side. Down in a delve it walks you through the delve
// step by step (the imps, the cannon, the boilers, the hall, Jack, the scrap, the lift).
// Your own map marker (hold a spot on the map) is a second, blue marker, cleared when you get there.
// Settings → "Quest helper" turns the gold one off; Adventure only.
import { questGoals, questGivers } from './goals.js';
import { POCKET_MIN_Y, delveAt, dw } from '../../../shared/world/delves.js';
import { QUESTS } from '../../../shared/content/quests.js';

const near = (m, g) => Math.hypot(g.x - m.x, (g.y - 1.5) - m.y, g.z - m.z);

export class Guide {
  constructor(game) { this.g = game; this.t = 0; this.obj = null; this.line = ''; this.lastLine = null; }
  on() { const g = this.g; return g.mode && g.mode.id === 'freeRoam' && g.settings.get('guide') !== false; }

  update(dt) {
    this.t -= dt;
    if (this.t > 0) return;
    this.t = 0.25;
    const g = this.g, me = g.me;
    if (!me || !me.m) return;
    this.line = '';
    this.obj = g.mode && g.mode.id === 'freeRoam' ? this.pick(me.m) : null;
    if (!this.on()) this.obj = null; // (the delve's line in the quest box stays)
    if (this.line !== this.lastLine) { this.lastLine = this.line; g.ui.quests(g); }
    // your map marker: done when you get there
    const pin = this.pin();
    if (pin && me.m.y < POCKET_MIN_Y && Math.hypot(me.m.x - pin.x, me.m.z - pin.z) < 6) {
      this.clearPin();
      g.ui.toast('You made it to your marker!', 'good');
      g.audio.play('quest', { vol: 0.6 });
    }
  }

  // ---------------------------------------------------------------- what to head for
  pick(m) {
    const g = this.g;
    if (m.y > POCKET_MIN_Y) return this.inDelve(m);
    const track = g.profile.data.track, Q = track && g.quests && g.quests[track] && !g.quests[track].done ? track : null;
    let goals = questGoals(g, Q);
    if (!goals.length && Q) goals = questGoals(g);
    if (!goals.length) goals = questGivers(g).map((v) => ({ ...v, label: 'New quest: ' + v.label }));
    if (!goals.length) return null;
    let best = null, bd = Infinity;
    for (const v of goals) { const d = near(m, v); if (d < bd) { bd = d; best = v; } }
    return best;
  }

  // the next thing to do down in a delve, and a line for the quest box saying what it is
  inDelve(m) {
    const g = this.g, at = delveAt(m.x, m.y, m.z);
    if (!at) return null;
    const D = at.D, s = g.delve.st[D.id] || {}, open = new Set(s.o || []);
    const col = new Set(g.profile.data.collected || []);
    const P = (lx, ly, lz, icon, label, line) => { const [x, y, z] = dw(D, lx, ly, lz); this.line = line; return { x, y, z, icon, label, delve: true }; };
    if (s.w) {
      const sc = [...g.ents.values()].find((r) => r.e.k === 'scrap');
      if (sc && col.has('delve_' + D.id) && !col.has('scrap_' + sc.e.it)) { this.line = 'Pick up the paper scrap Jack dropped'; return { x: sc.e.x, y: sc.e.y + 0.9, z: sc.e.z, icon: 'star', label: 'Paper scrap', delve: true }; }
      return P(D.lift[0], 2.4, D.lift[1], 'lift', 'The lift', 'Ride the lift back up to the Toy Works');
    }
    if (s.bs) {
      const J = g.players.get(s.bs);
      if (s.ph === 2) return P(D.arena.cx, 1.6, D.arena.cz, 'snowflake', 'Jack Frost', 'Find the real Jack: only he leaves sparkly footprints!');
      if (J) { this.line = s.ph === 3 ? 'Out-snowball Jack! Warm up on the glowing vents' : 'Out-snowball Jack Frost! Hit him when he stops to pose'; return { ref: J, dy: 2.9, icon: 'snowflake', label: 'Jack Frost', delve: true }; }
    }
    if (!open.has('g1')) {
      const belts = D.rooms.find((r) => r.id === 'belts'), imps = [];
      for (const p of g.players.values()) {
        if (!p.info.imp || p.info.boss || p.frozen || p.y < POCKET_MIN_Y) continue;
        const a = delveAt(p.x, p.y, p.z);
        if (a && a.D === D && a.room === belts) imps.push(p);
      }
      const n = imps.length;
      if (n) { let best = imps[0]; for (const p of imps) if (Math.hypot(p.x - m.x, p.z - m.z) < Math.hypot(best.x - m.x, best.z - m.z)) best = p; this.line = `Freeze the Frost Imps on the belts (${n} left)`; return { ref: best, dy: 1.9, icon: 'ball', label: 'Frost Imp', delve: true }; }
      return P(0, 2.4, D.gates.g1.z, 'star', 'Ice wall', 'The ice wall is melting...');
    }
    if (!open.has('g2')) return P(D.cannon.x, 2.6, D.cannon.z, 'cannon', 'Ribbon cannon', `Thaw the ribbon cannon with snowballs (${Math.min(100, Math.round(s.c || 0))}%)`);
    if (!open.has('g3')) {
      let best = null, bd = Infinity, lit = 0;
      (D.boilers || []).forEach((b, i) => { if (s.b & (1 << i)) { lit++; return; } const [x, , z] = dw(D, b.x, 0, b.z), d = Math.hypot(x - m.x, z - m.z); if (d < bd) { bd = d; best = b; } });
      if (best) return P(best.x, best.h + 1.0, best.z, 'lantern', 'Boiler', `Light the three boilers (${lit}/3)`);
    }
    return P(0, 2.6, D.arena.cz - D.arena.rz + 3, 'snowflake', 'The Clockwork Hall', 'Into the Clockwork Hall... someone is waiting');
  }

  // ---------------------------------------------------------------- your map marker
  pin() { const p = this.g.profile.data.pin; return p && typeof p.x === 'number' && this.g.mode && this.g.mode.id === 'freeRoam' ? p : null; }
  setPin(x, z) { this.g.profile.data.pin = { x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10 }; this.g.profile.save(); }
  clearPin() { delete this.g.profile.data.pin; this.g.profile.save(); }

  // the markers to draw this frame
  goals() {
    const g = this.g, out = [], m = g.me && g.me.m;
    if (!m) return out;
    const pin = this.pin();
    if (pin && m.y < POCKET_MIN_Y) out.push({ x: pin.x, y: g.world.T.heightAt(pin.x, pin.z) + 2.2, z: pin.z, icon: 'pin', label: 'Your marker', pin: true });
    if (this.obj) out.push(this.obj);
    return out;
  }
  // which quest the helper follows (from the quest list), or null for "the nearest"
  track(qid) { const d = this.g.profile.data; if (qid && QUESTS[qid]) d.track = qid; else delete d.track; this.g.profile.save(); this.t = 0; }
}
