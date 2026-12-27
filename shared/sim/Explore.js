// Exploration rules for a Room (v0.11), all decided here on the server side:
//  - the wonder of the day, the night (a trail of lights to a moonlight gift), the starlit ice bridge
//  - geysers and springboards (the shared physics reads the room clock and the wonder from the world)
//  - Santa's flyover (announced, a trail of gifts, a golden bell, every present refilled afterwards)
//  - hideout stashes, first visits to chests, golden snowflake milestones
//  - cooperative room events: Snowball Star, Snowman Parade, Lantern Lights (and the Great Tree's finale)
import { TAU, rng } from '../math.js';
import { dayKey } from '../content/progression.js';
import { rollLoot } from '../content/items.js';
import {
  wonderFor, dayPhase, isNight, nightClock, bridgeState, isDusk, ROOM_EVENTS, EVENT_ORDER, EVENT_GAP,
  STASH, FIRST_CHEST, FLAKE_MILESTONES, FEET, foundFeet,
} from '../content/explore.js';

const r2 = (v) => Math.round(v * 100) / 100;

export class Explore {
  constructor(room, opts = {}) {
    this.room = room;
    this.on = room.mode.id === 'freeRoam';
    this.fixedWonder = opts.wonder || null;
    this.day = dayKey();
    this.wonder = this.fixedWonder || wonderFor(this.day);
    this.night = null; this.nightIdx = 0; this.trail = -1; this.nightGifts = [];
    this.bridgeUp = false;
    this.ev = null; this.evT = 75 + room.rand() * 45; this.evN = Math.floor(room.rand() * EVENT_ORDER.length);
    this.bellT = -99; this.checkT = 0; this.lanternT = 0; this.lanternsLit = false;
  }

  pub() {
    return { wonder: this.wonder, night: this.night ? 1 : 0, trail: this.trail, lit: this.lanternsLit ? 1 : 0, ev: this.ev ? this.pubEv() : null };
  }
  pubEv() {
    const e = this.ev;
    return { id: e.id, x: r2(e.x), y: r2(e.y), z: r2(e.z), place: e.place, goal: e.goal, p: e.prog, t: Math.ceil(e.t), lit: e.lit ? [...e.lit] : undefined };
  }

  // ------------------------------------------------------------------ per tick
  tick(dt) {
    const R = this.room, W = R.world;
    W.time = R.time; W.fastGeysers = this.wonder === 'geysers'; W.springBoost = this.wonder === 'geysers' ? 1.12 : 1;
    if (!this.on) return;
    // a new real day brings a new wonder
    this.checkT -= dt;
    if (this.checkT <= 0) {
      this.checkT = 60;
      const d = dayKey();
      if (d !== this.day) { this.day = d; if (!this.fixedWonder) { this.wonder = wonderFor(d); R.broadcast({ t: 'ev', k: 'wonder', w: this.wonder }); } }
    }
    const ph = dayPhase(R.time, R.dayOffset);
    // the ice bridge: solid for everyone (server, bots, and each client's own copy) at the same moments
    const bs = bridgeState(R.time, R.dayOffset, this.wonder);
    if (bs.up !== this.bridgeUp) {
      this.bridgeUp = bs.up;
      for (const c of R.L.iceBridge.cols) { if (bs.up) W.addDynamic(c); else W.removeDynamic(c.id); }
    }
    // night falls / day breaks
    const n = isNight(ph);
    if (n !== this.night) { if (n) this.startNight(ph); else if (this.night !== null) this.endNight(); this.night = n; }
    this.tickEvent(dt, ph);
  }

  // ------------------------------------------------------------------ night trail
  startNight(ph) {
    const R = this.room, T = R.L.nightTrails;
    this.trail = ((this.day + this.nightIdx++) % T.length + T.length) % T.length;
    const tr = T[this.trail], ttl = nightClock(ph).until;
    const spots = [tr.gift];
    if (this.wonder === 'aurora') { const m = tr.pts[Math.floor(tr.pts.length * 0.6)]; spots.push({ x: m[0] + 2.5, z: m[1] + 2.5 }); }
    this.nightGifts = spots.map((g) => R.addEnt({ kind: 'gift', tier: 'moon', x: g.x, y: R.world.groundAt(g.x, g.z, 60).y, z: g.z, ttl }).id);
    R.broadcast({ t: 'ev', k: 'night', on: 1, d: this.trail });
  }
  endNight() {
    const R = this.room;
    for (const id of this.nightGifts) if (R.ents.has(id)) R.removeEnt(id, 'fade');
    this.nightGifts = []; this.trail = -1; this.lanternsLit = false;
    R.broadcast({ t: 'ev', k: 'night', on: 0 });
  }

  // ------------------------------------------------------------------ Santa
  // Called by the Room when the sleigh is due. Announced first, then a trail of gifts with one golden bell
  // among them, and when the sleigh has passed, every present in the world is wrapped up again.
  santa() {
    const R = this.room;
    R.broadcast({ t: 'ev', k: 'santaSoon' });
    R.later(14, () => {
      const a = R.rand() * TAU, from = [Math.cos(a) * 170, Math.sin(a) * 170], to = [-from[0], -from[1]], dur = 24;
      R.broadcast({ t: 'ev', k: 'santa', from, to, dur });
      const G = rng((R.time * 1000) | 0);
      const bell = 2 + Math.floor(G() * 5);
      for (let i = 0; i < 8; i++) {
        const f = 0.18 + i * 0.085 + G() * 0.03;
        const x = from[0] + (to[0] - from[0]) * f + (G() - 0.5) * 28, z = from[1] + (to[1] - from[1]) * f + (G() - 0.5) * 28;
        if (Math.abs(x) > 140 || Math.abs(z) > 140) continue;
        R.later(dur * f, () => R.addEnt({ kind: 'gift', tier: i === bell ? 'bell' : 'santa', x, y: R.world.groundAt(x, z, 60).y, z, ttl: 160 }));
      }
      R.later(dur + 1, () => {
        let n = 0;
        for (const [id, st] of R.presents) if (!st.alive) { st.alive = true; n++; R.broadcast({ t: 'pres', id, alive: true }); }
        R.broadcast({ t: 'ev', k: 'refill', n });
      });
    });
  }

  // ------------------------------------------------------------------ secrets
  coinMult() { return this.wonder === 'glitter' ? 2 : 1; }
  // a hideout stash (chest tier 'stash'): good loot, and the first time you find each hideout, a bonus
  openStash(p, c) {
    const R = this.room, first = p.collected && !p.collected.has('h:' + c.hid);
    // the discovery comes first (the big moment), then what's in the box
    if (first) {
      p.collected.add('h:' + c.hid);
      R.send(p.id, { t: 'col', id: 'h:' + c.hid, hid: c.hid });
      const found = R.L.hideouts.filter((h) => p.collected.has('h:' + h.id)).length;
      R.reward(p, { xp: STASH.firstXp, coins: STASH.firstCoins * this.coinMult(), hideout: c.hid, found, of: R.L.hideouts.length }, 'Secret spot found: ' + c.name + ' (' + found + '/' + R.L.hideouts.length + ')');
      if (found === R.L.hideouts.length) R.reward(p, { ...STASH.all }, 'Every secret spot found! Title: Secret Keeper');
    }
    const loot = rollLoot('chest_stash', R.rand);
    if (loot.coins) loot.coins *= this.coinMult();
    R.grantLoot(p, loot, { xp: STASH.xp }, 'Hideout treasure: ' + c.name);
  }
  // the first time you open each treasure chest, a little extra
  firstChest(p, c) {
    if (!p.collected || p.collected.has('c:' + c.id)) return;
    p.collected.add('c:' + c.id);
    this.room.send(p.id, { t: 'col', id: 'c:' + c.id });
    this.room.reward(p, { coins: FIRST_CHEST.coins * this.coinMult(), quiet: true }, 'New treasure spot!');
  }
  flakeMilestone(p, n) {
    const M = FLAKE_MILESTONES[n];
    if (M) this.room.reward(p, { cosmetic: M.cosmetic, xp: M.xp }, M.why);
  }

  // ------------------------------------------------------------------ the belfry bell (a toy for everyone)
  ring(p) {
    const R = this.room, b = R.L.props.find((q) => q.id === 'belfry');
    if (!b || p.frozen || R.time - this.bellT < 2.5) return;
    if (Math.hypot(p.m.x - b.x, p.m.z - b.z) > 2.6 || p.m.y < b.y + b.h - 0.4 || p.m.y > b.y + b.h + 6) return;
    this.bellT = R.time;
    R.broadcast({ t: 'bell', by: p.id });
    if (!p.bot && p.collected && !p.collected.has('x:bell')) {
      p.collected.add('x:bell'); R.send(p.id, { t: 'col', id: 'x:bell' });
      R.reward(p, { xp: 40, coins: 10 }, 'You rang the Belfry bell!');
    }
  }

  // ------------------------------------------------------------------ room events
  humans() { return [...this.room.players.values()].filter((q) => !q.bot && !q.imp && q.connected); }
  settled(p) { p.metT ??= this.room.time; return foundFeet(p.quests, p.road ? p.road.xp : 0, this.room.time - p.metT); }
  // is there anybody here for a big event to be for?
  ready() { return this.humans().some((p) => this.settled(p)); }
  tickEvent(dt, ph) {
    const R = this.room;
    if (!this.ev) {
      if (!this.humans().length) return;
      if (!this.ready()) { this.evT = Math.max(this.evT, FEET.gap); return; }
      this.evT -= dt;
      if (this.evT > 0) return;
      // the next event in the rotation that suits the time of day (lanterns only from dusk to dawn)
      for (let k = 0; k < EVENT_ORDER.length; k++) {
        const id = EVENT_ORDER[(this.evN + k) % EVENT_ORDER.length];
        if (ROOM_EVENTS[id].dusk && !isDusk(ph)) continue;
        this.evN = (this.evN + k + 1) % EVENT_ORDER.length;
        this.startEvent(id);
        return;
      }
      return;
    }
    const e = this.ev;
    e.t -= dt;
    if (e.id === 'lanterns') {
      this.lanternT -= dt;
      if (this.lanternT <= 0) {
        this.lanternT = 0.2;
        for (const p of this.humans()) {
          if (p.frozen) continue;
          R.L.lanterns.forEach((l, i) => { if (!e.lit.has(i) && Math.hypot(p.m.x - l.x, p.m.z - l.z) < 2.3 && Math.abs(p.m.y - l.y) < 2.5) this.light(i, p); });
        }
      }
    }
    if (e.prog >= e.goal) this.finishEvent(true);
    else if (e.t <= 0) this.finishEvent(false);
  }
  startEvent(id) {
    const R = this.room, E = ROOM_EVENTS[id];
    if (!E || this.ev) return null;
    const n = Math.max(1, this.humans().length);
    let spot;
    if (id === 'star') spot = R.L.eventSpots.star[Math.floor(R.rand() * R.L.eventSpots.star.length)];
    else if (id === 'parade') { const z = R.L.eventSpots.parade; spot = { x: z.x, z: z.z, y: R.T.heightAt(z.x, z.z), place: z.place }; }
    else { const L = R.L.lanterns; spot = { x: L.reduce((s, l) => s + l.x, 0) / L.length, z: L.reduce((s, l) => s + l.z, 0) / L.length, y: 1, place: 'Aurora Lake' }; }
    this.ev = { id, t: E.dur, goal: E.goal(n), prog: 0, by: new Map(), x: spot.x, y: spot.y, z: spot.z, place: spot.place, lit: id === 'lanterns' ? new Set() : null, made: new Set() };
    R.broadcast({ t: 'rev', k: 'start', e: this.pubEv() });
    return this.ev;
  }
  credit(p, n = 1) { if (p && !p.bot) this.ev.by.set(p.id, (this.ev.by.get(p.id) || 0) + n); }
  progress(extra) { this.room.broadcast({ t: 'rev', k: 'prog', p: this.ev.prog, ...extra }); }
  light(i, p) {
    const e = this.ev;
    if (!e || e.id !== 'lanterns' || e.lit.has(i)) return;
    e.lit.add(i); e.prog = e.lit.size; this.credit(p);
    this.progress({ lit: i, by: p ? p.id : null });
  }
  // snowballs: the Snowball Star takes hits; lanterns light when hit. Returns true if the ball was used up.
  ballHit(b, sx, sy, sz, ex, ey, ez) {
    const e = this.ev, R = this.room;
    if (!e || b.imp) return false;
    const owner = R.players.get(b.owner);
    if (!owner || owner.bot) return false;
    if (e.id === 'star') {
      const d = segPointDist(sx, sy, sz, ex, ey, ez, e.x, e.y, e.z);
      if (d > ROOM_EVENTS.star.r + b.r) return false;
      const n = b.c >= 0.95 ? 2 : 1;
      e.prog = Math.min(e.goal, e.prog + n); this.credit(owner, n);
      this.progress({ hx: r2(ex), hy: r2(ey), hz: r2(ez), b: b.key });
      return true;
    }
    if (e.id === 'lanterns') {
      const i = R.L.lanterns.findIndex((l, k) => !e.lit.has(k) && segPointDist(sx, sy, sz, ex, ey, ez, l.x, l.y + 1.9, l.z) < 0.8 + b.r);
      if (i < 0) return false;
      this.light(i, owner);
      return true;
    }
    return false;
  }
  // a snowman built in the plaza during the Snowman Parade joins it
  onPlace(p, ent) {
    const e = this.ev, Z = this.room.L.eventSpots.parade;
    if (!e || e.id !== 'parade' || ent.piece !== 'snowman' || p.bot) return;
    if (Math.hypot(ent.x - Z.x, ent.z - Z.z) > Z.r) return;
    e.made.add(ent.id); e.prog = e.made.size; this.credit(p);
    this.progress({ made: ent.id });
  }
  finishEvent(ok) {
    const R = this.room, e = this.ev, E = ROOM_EVENTS[e.id];
    this.ev = null;
    this.evT = EVENT_GAP[0] + R.rand() * EVENT_GAP[1];
    if (!ok) { R.broadcast({ t: 'rev', k: 'end', ok: 0, id: e.id }); return; }
    let top = null, topN = 0;
    for (const [id, n] of e.by) if (n > topN) { topN = n; top = id; }
    const topP = top && R.players.get(top);
    if (e.id === 'lanterns' && this.night) this.lanternsLit = true; // they stay lit till dawn
    R.broadcast({ t: 'rev', k: 'end', ok: 1, id: e.id, top: topP ? topP.name : null, x: r2(e.x), y: r2(e.y), z: r2(e.z), made: [...e.made] });
    // everyone in the room celebrates; the people who helped get the full reward
    for (const p of this.humans()) {
      const helped = e.by.has(p.id);
      R.reward(p, helped ? { xp: E.xp, coins: E.coins * this.coinMult(), event: e.id } : { xp: Math.round(E.xp / 2), event: e.id }, (helped ? 'We did it! ' : 'The room did it! ') + E.name);
    }
    // and a shower of party gifts
    const spots = e.id === 'lanterns' ? R.L.lanterns.map((l) => [l.x, l.z]) : [[e.x, e.z]];
    const n = this.humans().length + 3;
    for (let i = 0; i < n; i++) {
      const [cx, cz] = spots[i % spots.length], a = R.rand() * TAU, d = (e.id === 'lanterns' ? 1.6 : 2.5) + R.rand() * 4;
      const x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
      R.later(0.6 + i * 0.25, () => R.addEnt({ kind: 'gift', tier: 'party', x, y: R.world.groundAt(x, z, 60).y, z, ttl: 140 }));
    }
  }
  // the Great Tree is lit: shooting stars all over the sky and a shower of gifts round the plaza
  treeFinale() {
    const R = this.room, n = this.humans().length + 4;
    R.broadcast({ t: 'ev', k: 'starfall' });
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + R.rand() * 0.4, d = 8 + R.rand() * 5, x = Math.cos(a) * d, z = Math.sin(a) * d;
      R.later(1.2 + i * 0.3, () => R.addEnt({ kind: 'gift', tier: 'party', x, y: R.world.groundAt(x, z, 60).y, z, ttl: 160 }));
    }
  }
}

// distance from point P to segment AB
export function segPointDist(ax, ay, az, bx, by, bz, px, py, pz) {
  const dx = bx - ax, dy = by - ay, dz = bz - az, l2 = dx * dx + dy * dy + dz * dz;
  let t = l2 > 0 ? ((px - ax) * dx + (py - ay) * dy + (pz - az) * dz) / l2 : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(ax + dx * t - px, ay + dy * t - py, az + dz * t - pz);
}
