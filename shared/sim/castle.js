// Castle battles and family helpers for Adventure rooms (v0.18). Pure JS, runs wherever the Room runs.
//
// Battles start where they happen: two team circles in the snow outside Glacier Keep. Step on one and you're in.
// The first person on starts a countdown (COUNT seconds, so family can come); once everyone in the world is on a
// circle it drops to ALL_ON. When it ends, everyone standing on the circles goes off to a battle together: the
// Room's onMatch hook (the server) makes a separate battle room for them, with bots filling the teams, and hands
// each of them a ticket; with no hook (solo, in this browser) the client starts a local battle itself. While a
// battle is on, people who step on a circle late are sent to join it (onMatchJoin). Afterwards everyone comes
// back to the circles. Anyone can blow the battle horn (once every HORN_CD seconds) to invite the whole world,
// and anyone on a circle can pick the game from three pictures. There is no queue to wait in and nobody from
// outside your world: a battle is only ever the people on your circles, plus bots (who are labelled as bots).
import { CIRCLES, CASTLE_SPOT, BATTLE_MODES, circleAt } from '../world/castle.js';
import { newMover } from '../world/physics.js';
import { sphereOverlaps } from '../world/colliders.js';
import { TAU } from '../math.js';
import { FLAG } from '../constants.js';
import { toWorld } from '../world/interiors.js';

export const COUNT = 20, ALL_ON = 4, HORN_CD = 20, TP_CD = 2, WAIT_MAX = 30;
// Nobody's ever pulled away in the middle of something (v0.44.1). While anyone on a circle is talking to a villager, in a
// menu or looking at a new launcher (FLAG.busy), the countdown stops and waits for them. If somebody else is standing
// there ready, it waits WAIT_MAX seconds and then goes without whoever's busy: they can hop in when they've finished.

export class Castle {
  constructor(room) {
    this.room = room;
    this.mode = 'teamBattle';
    this.t = 0;            // countdown (0: nobody's on a circle)
    this.on = new Map();   // player id -> team, for everyone standing on a circle
    this.hornT = 0;
    this.match = null;     // { code, mode, at } while a battle from here is on (online only)
    this.late = new Set(); // people already sent to join the battle that's on
    this.sent = new Map(); // player id -> when they were sent to a battle (they're on their way: don't count them)
    this.key = '';
    this.waiting = [];     // who we're waiting for (on a circle, but busy)
    this.waitT = 0;        // how long somebody ready has been kept waiting
  }
  // (just after you say hello counts too: the words are on their way to your screen)
  busy(p) { return !!(p.flags & FLAG.busy) || this.room.time - (p.talkT ?? -9) < 1.5; }

  get active() { return this.room.mode.id === 'freeRoam'; }

  tick(dt) {
    if (!this.active) return;
    const R = this.room;
    this.hornT = Math.max(0, this.hornT - dt);
    const on = new Map(), busy = new Set();
    let humans = 0;
    for (const p of R.players.values()) {
      if (p.bot || p.imp || !p.connected) continue;
      if (R.time - (this.sent.get(p.id) ?? -99) < 15) continue;
      humans++;
      if (p.frozen) continue;
      const team = circleAt(p.m.x, p.m.z);
      if (team && Math.abs(p.m.y - R.T.heightAt(p.m.x, p.m.z)) < 1.6) { on.set(p.id, team); if (this.busy(p)) busy.add(p.id); }
    }
    this.on = on; this.waiting = [...busy]; if (!busy.size) this.waitT = 0;
    // a battle from here is already on: whoever steps on a circle now goes straight to it
    if (this.match && R.opts.onMatchJoin) {
      for (const [id, team] of on) {
        if (this.late.has(id) || busy.has(id)) continue;
        const tk = R.opts.onMatchJoin(this.match.code, team);
        if (!tk) { this.matchOver(); break; }
        this.late.add(id); this.sent.set(id, R.time);
        R.send(id, { t: 'match', mode: this.match.mode, team, code: this.match.code, ticket: tk, late: 1 });
      }
      if (this.match) { this.publish(); return; }
    }
    if (!on.size) { if (this.t > 0) this.t = 0; this.publish(); return; }
    const ready = on.size - busy.size;
    if (busy.size && (!ready || this.waitT < WAIT_MAX)) { // (and when they're done there's time to step off again)
      if (ready) this.waitT += dt; if (this.t > 0) this.t = Math.max(this.t, ALL_ON);
      this.publish(); return;
    }
    if (this.t <= 0) this.t = COUNT;
    if (on.size >= humans) this.t = Math.min(this.t, ALL_ON);
    this.t -= dt;
    if (this.t <= 0) return this.start();
    this.publish();
  }

  start() {
    const R = this.room, entries = [...this.on].filter(([id]) => !this.waiting.includes(id)).map(([id, team]) => ({ id, team }));
    this.t = 0; this.waitT = 0; this.on = new Map(); this.waiting = [];
    const res = R.opts.onMatch ? R.opts.onMatch(this.mode, entries) : { local: true };
    if (!res) { for (const e of entries) R.send(e.id, { t: 'toast', text: 'The castle is busy right now. Try again in a moment!' }); this.publish(true); return; }
    for (const e of entries) { this.sent.set(e.id, R.time); R.send(e.id, { t: 'match', mode: this.mode, team: e.team, code: res.code || null, ticket: res.tickets ? res.tickets[e.id] : null, local: res.local ? 1 : 0 }); }
    if (res.code) { this.match = { code: res.code, mode: this.mode, at: R.time }; this.late = new Set(entries.map((e) => e.id)); }
    this.publish(true);
  }

  // the server says the battle from here has finished (or emptied)
  matchOver() { this.match = null; this.late.clear(); this.publish(true); }

  // what everyone in the world sees: the countdown, who's on which circle, the game picked, and any battle on
  state() {
    return { t: 'cb', n: Math.ceil(Math.max(0, this.t)), on: [...this.on], mode: this.mode, live: this.match ? { mode: this.match.mode } : null, ...(this.waiting.length ? { w: this.waiting } : {}) };
  }
  publish(force) {
    const s = this.state(), key = s.n + '|' + s.on.map((e) => e.join(':')).join(',') + '|' + s.mode + '|' + (s.live ? s.live.mode : '') + '|' + (s.w || []).join();
    if (!force && key === this.key) return;
    this.key = key;
    this.room.broadcast(s);
  }

  pick(p, mode) {
    if (!this.active || !BATTLE_MODES.includes(mode)) return;
    if (Math.hypot(p.m.x - CASTLE_SPOT.x, p.m.z - CASTLE_SPOT.z) > 20) return; // you have to be at the castle to choose
    this.mode = mode;
    this.publish(true);
  }

  horn(p) {
    const R = this.room;
    if (!this.active) return;
    if (this.hornT > 0) { R.send(p.id, { t: 'toast', text: 'The horn needs a moment to warm up again' }); return; }
    this.hornT = HORN_CD;
    R.broadcast({ t: 'horn', id: p.id, by: p.name, mode: this.mode }, p.id);
    R.send(p.id, { t: 'toast', text: 'You blew the battle horn! Everyone in your world was called to Glacier Keep.' });
  }

  // Go to the castle circles, or to a friend (beside them, on the same floor, not through a wall). The Room moves
  // you (it's the authority) and tells your game where you are now.
  teleport(p, to) {
    const R = this.room, W = R.world;
    if (!this.active || p.frozen || p.carrying || p.race) return false;
    if (R.time - (p.lastTp ?? -99) < TP_CD) return false;
    let x, z, yaw;
    if (to === 'castle') {
      const a = R.rand() * TAU;
      x = CASTLE_SPOT.x + Math.cos(a) * 1.4; z = CASTLE_SPOT.z + Math.sin(a) * 1.0; yaw = 0;
    } else if (to === 'slopes') { // by the lift at the foot of Mount Marzipan (v0.44)
      const a = R.rand() * TAU; x = 116.5 + Math.cos(a) * 1.2; z = -65 + Math.sin(a) * 1.2; yaw = -2.6;
    } else if (to === 'hockey') { // by the gate of the rink on Aurora Lake (v0.49)
      const a = R.rand() * TAU; x = 95.4 + Math.cos(a) * 1.0; z = 41.6 + Math.sin(a) * 0.9; yaw = 0;
    } else if (to === 'village') { // by the Great Tree (v0.45)
      const a = R.rand() * TAU; x = Math.cos(a) * 1.2; z = 12 + Math.sin(a) * 1.0; yaw = Math.PI;
    } else if (to === 'home') { // just inside the cabin's door
      const c = R.L.props.find((q) => q.open === 'cabin'); [x, z] = toWorld(c, (R.rand() - 0.5) * 0.8, 2.7); yaw = (c.rot || 0) + Math.PI;
    } else {
      const q = R.players.get(to);
      if (!q || q === p || q.bot || q.imp || !q.connected || q.race) return false;
      let best = null;
      for (let k = 0; k < 8 && !best; k++) {
        const a = Math.atan2(-Math.sin(q.yaw), -Math.cos(q.yaw)) + k * (TAU / 8), cx = q.m.x + Math.sin(a) * 1.6, cz = q.m.z + Math.cos(a) * 1.6;
        const g = W.groundAt(cx, cz, q.m.y + 0.6);
        if (Math.abs(g.y - q.m.y) > 0.6) continue;
        if (W.raycast(q.m.x, q.m.y + 1, q.m.z, Math.sin(a), 0, Math.cos(a), 1.7, 0.2, true).t < 1.65) continue; // (not through a wall or a delve's ice)
        let clear = true;
        for (const c of W.query(cx, cz, 0.6)) if (sphereOverlaps(c, cx, g.y + 0.9, cz, 0.38) || sphereOverlaps(c, cx, g.y + 0.45, cz, 0.38)) { clear = false; break; }
        if (clear) best = [cx, cz];
      }
      [x, z] = best || [q.m.x, q.m.z];
      yaw = Math.atan2(q.m.x - x, q.m.z - z);
    }
    const y = W.groundAt(x, z, to === 'castle' ? 5 : to === 'home' || to === 'slopes' || to === 'village' || to === 'hockey' ? W.T.heightAt(x, z) + 1 : R.players.get(to).m.y + 0.6).y;
    p.m = newMover(x, y, z); p.yaw = yaw;
    p.allowT = Math.max(p.allowT, 1.5); p.lastStateT = R.time; p.lastTp = R.time;
    R.send(p.id, { t: 'tp', p: [Math.round(x * 100) / 100, Math.round(y * 100) / 100, Math.round(z * 100) / 100], yaw: Math.round(yaw * 100) / 100 });
    return true;
  }

  // where you arrive back from a battle (beside the path between the circles)
  spawnSpot() { const a = this.room.rand() * TAU; return [CASTLE_SPOT.x + Math.cos(a) * 1.6, CASTLE_SPOT.z - 1 + Math.sin(a) * 1.2]; }
}
export { CIRCLES };
