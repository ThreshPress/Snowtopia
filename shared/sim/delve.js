// Delves (v0.22): the Room's side of shared/world/delves.js. The Room decides everything here: who may go in, the
// Frost Imps in each room, the gates (ice walls that melt when a room is cleared, a heap of ribbon rolls the
// ribbon cannon blasts, a log bridge Big Bjorn fells), the boilers, the goats, the boss and the rewards. A delve
// wakes up when someone goes in and puts itself back as it was a while after the last person leaves, so a family
// can come back and play it again.
//
// The boss of the Icebound Workshop is Jack Frost: a player-like figure the Room moves itself (bossTick). He
// skates round the hall flicking icicles; at two thirds of his warmth he splits into three (two ice copies that
// shatter at a touch; only the real Jack leaves sparkling footprints), at a third he freezes the floor into a rink
// (the warm vents keep a patch round each one clear). Out-snowballed, he bows and escapes through the skylight,
// dropping a scrap of the invitation.
//
// The boss of Thunderpaw's Hollow (v0.24) is Thunderpaw, the oldest yeti in the North: not a villain, just cold
// and cranky since Jack froze his hot spring. His bar is how grumpy he is, and a good snowball fight cheers him up.
// He hurls snowballs the size of boulders (they shatter into Giant Snowballs you can grab and throw back); at two
// thirds he starts pounding the floor (rolling waves of snow: jump them); at a third he's worn out, and the three
// ice plugs on the steam vents glow: two packed throws crack each one. With all three gone the Steamspring bursts
// back to life, he sinks into it with a happy sigh, hugs everyone and laughs, and the scrap floats up.
//
// The boss of the lighthouse (v0.31) is Gullible, a seagull: see gull.js. His delve's own moving parts are here: the
// ship's bells in the cellar, and the barrels the imps shove down the spiral stairs.
import { DELVES, delveAt, dw, roomOf, ownDelveTiles, deepestZ, floorAt, roomY, roomTop, alongPath, POCKET_MIN_Y } from '../world/delves.js';
import { GULL, GULL_LINES, startGull, gullTick, tickPlops, lampLit } from './gull.js';
import { SHOW, SHOW_LINES, freshPalace, pubPalace, tickPalace, mirrorHit, look, startShow, showTick, crystalHit, giveLetter } from './palace.js';
import { newMover, moveCharacter } from '../world/physics.js';
import { ANIM } from '../constants.js';
import { ballistic } from '../math.js';
import { LAUNCHERS } from '../content/items.js';

const r2 = (v) => Math.round(v * 100) / 100;
const EMPTY_RESET = 40;          // seconds a delve waits, empty, before it puts itself back as it was
export const BOSS = {
  jack: {
    name: 'Jack Frost', warmth: 320, perExtra: 220, // more warmth for each extra person in the delve (up to 4)
    hit: [1.85, 0.6], // (snowball hit capsule: height, radius)
    // (skating a touch slower than you walk at first, quicker later; and stopping to pose and throw every few
    // seconds, which is the moment to hit him)
    speed: [0, 0.85, 0.95, 1.08], throwT: [0, 1.15, 1.05, 0.8], volleyEvery: [0, 5, 4.5, 4], pose: 1.4,
    split: 0.66, rink: 0.33, decoys: 2, shuffle: 10, regrow: 6,
  },
  thunderpaw: {
    name: 'Thunderpaw', warmth: 420, perExtra: 260, hit: [6.1, 1.75], scale: 3.3,
    waves: 0.66, tired: 0.34,                          // the bar (grumpiness): waves start, then he's worn out
    throwEvery: [0, 3.4, 3.0, 5.5], waveEvery: [0, 0, 7, 11], windup: 1.1,
    wave: { speed: 6.2, r: 21, band: 0.8, dmg: 12, kick: 6.5 },
    boulder: { speed: 21, g: 14 }, chunkTtl: 14, chunksMax: 6,
    plugHits: 2, packed: 0.8,                          // packed throws (charged this far) or Giant Snowballs crack a plug
  },
  gull: GULL,
  show: SHOW,
};
// what the bosses say (shown over their heads and along the bottom of the screen); keys go over the network
export const BOSS_LINES = {
  intro: 'Brrr-illiant! Guests! I do love an audience.',
  split: 'Now, which one of us is the real Jack?',
  rink: 'Let\'s see how you skate!',
  fooled: 'Ha! Just ice!',
  taunt1: 'Too slow! Too warm!',
  taunt2: 'Every window in the North is my canvas!',
  taunt3: 'Nobody invites Jack Frost anywhere. So here I am!',
  beaten: 'Brrr-illiant... but this isn\'t over!',
  // Thunderpaw
  p_intro: 'HRRRMMM! Who comes stomping into my cave? Too cold... too COLD!',
  p_waves: 'HRRAAAH! Cold toes! STOMP! STOMP!',
  p_tired: 'Hrrm... so... cold... so... tired...',
  p_taunt1: 'Brrrr! My spring! My lovely warm spring!',
  p_taunt2: 'Hrrrm! Snowballs? I invented snowballs!',
  p_taunt3: 'Stomp! STOMP! Too cold to sit still!',
  p_warm1: 'Hrrm? ...Warm?',
  p_warm2: 'Warmer...! Hrrrm...!',
  p_ahh: 'Hrrrrmmm... AHHHHH. Warm toes.',
  p_hug: 'C\'mere, little friends!',
  p_laugh: 'HROO-HO-HO-HOOO!',
  ...GULL_LINES,
  ...SHOW_LINES,
};
export const BARREL = { hit: 0.95, chill: 6, kick: 6, pop: 0.45 }; // the barrels on the spiral stairs: how close is a hit, how cold, how hard; (pop: a little more reach for a snowball)
const TAUNTS = { jack: ['taunt1', 'taunt2', 'taunt3'], thunderpaw: ['p_taunt1', 'p_taunt2', 'p_taunt3'] };

export class Delves {
  constructor(room) {
    this.room = room;
    // Adventure worlds only: battles never open the doors
    this.on = room.mode.id === 'freeRoam';
    this.st = {}; this.D5 = DELVES.palace;
    if (!this.on) return;
    this.tiles = ownDelveTiles(room.world, room.L); // (this Room's own rink tiles)
    for (const D of Object.values(DELVES)) {
      this.st[D.id] = this.fresh(D);
      this.shut(D);
    }
  }
  fresh(D) {
    return {
      active: false, emptyT: 0, open: {}, cannon: 0, boilers: (D.boilers || []).map(() => false), imps: (D.imps || []).map(() => new Set()), boss: null, decoys: [], phase: 0, won: false, rink: false, scrap: null, wonT: 0,
      // Thunderpaw's Hollow: plug hits, the goats (scared off until), snowslides and snow waves on their way, boulder chunks
      plugs: (D.plugs || []).map(() => 0), goats: (D.goats || []).map((g) => ({ scared: 0, next: g.phase })), slides: [], waves: [], chunks: [], slideN: 0,
      // the lighthouse: bells rung (bits), barrels on their way down, cracks in the lamp's ice, snow plops falling
      bells: 0, barrels: [], barrelN: 0, barrelT: 1.5, lh: 0, plops: [],
      // the palace: its mirrors, its dancers, the giant, the letter
      pal: D.mirrors ? freshPalace() : null,
    };
  }
  // every gate of a delve shut again: its blockers in the world, a bridge's log not
  shut(D) {
    const w = this.room.world, L = this.room.L.delves[D.id];
    for (const [id, g] of Object.entries(L.gates)) {
      for (const c of [g, ...((L.extra || {})[id] || [])]) if (!w.dynamic.has(c.id)) w.addDynamic(c);
      const deck = (L.decks || {})[id]; if (deck && w.dynamic.has(deck.id)) w.removeDynamic(deck.id);
    }
  }

  // ---------------------------------------------------------------- who's where
  humansIn(D) {
    const out = [];
    for (const p of this.room.players.values()) {
      if (p.bot || p.imp || !p.connected) continue;
      const at = delveAt(p.m.x, p.m.y, p.m.z);
      if (at && at.D === D) out.push({ p, at });
    }
    return out;
  }
  // the checkpoint a frozen player in a delve comes back at: [x, z, y], or null outside one
  checkpoint(p) {
    const at = delveAt(p.m.x, p.m.y, p.m.z);
    if (!at) return null;
    const mine = p.delveCp && p.delveCp.d === at.D.id, cp = mine ? p.delveCp.cp : at.D.rooms[0].cp;
    const room = (mine && at.D.rooms[p.delveCp.i]) || at.D.rooms.find((r) => r.cp === cp) || at.D.rooms[0];
    const [x, y, z] = dw(at.D, cp[0], floorAt(room, cp[0], cp[1]), cp[1]);
    return [x, z, y];
  }

  // standing on one of the warm vents in a boss hall (warms you up, like a campfire): the Workshop's four, or the
  // Hollow's steam vents once their ice plugs are gone
  ventNear(p) {
    const at = delveAt(p.m.x, p.m.y, p.m.z);
    if (!at || !at.D.arena) return false;
    // (the keeper's stove warms you too, once it's lit)
    if ((at.D.boilers || []).some((b, i) => b.warm && this.st[at.D.id].boilers[i] && Math.hypot(at.lx - b.x, at.lz - b.z) < b.warm)) return true;
    if (at.room.id !== at.D.arena.room) return false;
    if (at.D.vents) return at.D.vents.some((v) => Math.hypot(at.lx - v.x, at.lz - v.z) < 2.3);
    const s = this.st[at.D.id], B = BOSS[at.D.boss];
    return !!at.D.plugs && at.D.plugs.some((v, i) => s.plugs[i] >= B.plugHits && Math.hypot(at.lx - v.x, at.lz - v.z) < at.D.ventR);
  }

  // a position someone in a delve may be at: inside one of its rooms, and not past a gate that's still shut
  allowed(x, y, z) {
    const at = delveAt(x, y, z);
    if (!at) return false;
    const s = this.st[at.D.id];
    return !!s && at.lz <= deepestZ(at.D, s.open) + 0.3;
  }

  // ---------------------------------------------------------------- the network
  pub(D) {
    const s = this.st[D.id];
    const o = { t: 'dv', d: D.id, a: s.active ? 1 : 0, o: Object.keys(s.open).filter((k) => s.open[k]), c: Math.round(s.cannon), b: s.boilers.reduce((m, on, i) => m | (on ? 1 << i : 0), 0), ph: s.phase, w: s.won ? 1 : 0, rk: s.rink ? 1 : 0, bs: s.boss || 0 };
    if (D.plugs) o.pl = [...s.plugs];
    if (D.bells) o.bl = s.bells;
    if (D.lamp) o.lh = s.lh;
    if (s.pal) Object.assign(o, pubPalace(s));
    if (D.goats) o.gs = s.goats.reduce((m, g, i) => m | (g.scared > this.room.time ? 1 << i : 0), 0);
    return o;
  }
  pubAll() { return this.on ? Object.values(DELVES).map((D) => this.pub(D)) : []; }
  sync(D) { this.room.broadcast(this.pub(D)); }
  say(p, k) { this.room.broadcast({ t: 'bsay', id: p.id, k }); }
  fx(D, k, extra) { this.room.broadcast({ t: 'dfx', d: D.id, k, ...extra }); }

  // ---------------------------------------------------------------- intents from players
  message(p, m) {
    if (!this.on || !m || typeof m.a !== 'string') return;
    if (m.a === 'enter') return this.enter(p, typeof m.d === 'string' && Object.prototype.hasOwnProperty.call(DELVES, m.d) ? DELVES[m.d] : null);
    const at = delveAt(p.m.x, p.m.y, p.m.z);
    if (!at || p.frozen) return;
    if (m.a === 'exit') return this.exit(p, at);
    if (m.a === 'boiler') return this.boiler(p, at, m.i | 0);
    if (m.a === 'look') return look(this, p, at, m.i | 0);
    if (m.a === 'give' && this.st[at.D.id].pal) return giveLetter(this, p, at);
  }

  // in through the frosted door: you need to have heard about it first (from the quest's giver), or been before
  enter(p, D) {
    if (!D || p.frozen || p.carrying || p.bot) return;
    const R = this.room, door = R.L.delves[D.id].door;
    if (Math.hypot(p.m.x - door.x, p.m.z - door.z) > 3.2 || Math.abs(p.m.y - door.y) > 2) return;
    // (some doors want the first part of the quest done, too: Grumbleton's boat, his igloo)
    const q = p.quests[D.quest];
    if (!((q && (q.done || q.step >= (D.needStep || 0))) || p.collected.has('delve_' + D.id))) { R.send(p.id, { t: 'toast', text: D.text.shut }); return; }
    const s = this.st[D.id];
    if (!s.active) this.activate(D);
    p.delveCp = { d: D.id, cp: D.rooms[0].cp, i: 0 };
    const [x, y, z] = dw(D, D.spawn[0], floorAt(D.rooms[0], D.spawn[0], D.spawn[1]) + 0.02, D.spawn[1]);
    R.teleport(p, x, y, z, D.spawnYaw);
    if (D.door.kind === 'sleigh') p.invuln = Math.max(p.invuln, 13); // (nobody bothers you while you're landing)
    R.send(p.id, this.pub(D));
  }
  exit(p, at) {
    const D = at.D, s = this.st[D.id], R = this.room;
    const near = (pt, d) => Math.hypot(at.lx - pt[0], at.lz - pt[1]) < d;
    if (!D.exits.some((e) => near([e.x, e.z], 2.6)) && !(s.won && D.lift && (!D.liftGiven || s.pal.given) && near(D.lift, 2.8))) return;
    const door = R.L.delves[D.id].door, home = D.home && s.won && near(D.lift, 2.8);
    p.delveCp = null;
    // (Santa sets you down at the party, once there is one)
    if (home) return R.teleport(p, D.home[0], R.world.T.heightAt(D.home[0], D.home[1]), D.home[1], D.home[2]);
    const [x, y, z] = door.out; R.teleport(p, x, y, z, door.outYaw);
  }
  boiler(p, at, i) {
    const D = at.D, s = this.st[D.id], b = (D.boilers || [])[i];
    if (!b || s.boilers[i] || !s.active) return;
    if (Math.hypot(at.lx - b.x, at.lz - b.z) > b.r + 2.0) return;
    s.boilers[i] = true;
    this.fx(D, 'boiler', { i, by: p.id });
    this.room.reward(p, { xp: 20 }, D.text.lit || 'Lit a boiler!');
    if (s.boilers.every(Boolean)) this.openGate(D, D.boilerGate);
    else this.sync(D);
  }

  // a snowball hit something of a delve's: the frozen ribbon cannon thaws a bit with every hit; a Cliff Kicker
  // scampers off for a while; a steam vent's ice plug cracks (packed throws only, once Thunderpaw is worn out)
  ballHit(b, c) {
    if (!this.on || (!c.dtarget && !(c.perch !== undefined && b.y > c.y1 - 2))) return; // (a goat's shelf, hit just under its hooves: close enough to make it jump)
    if (c.dtarget === 'igloo') return this.room.packIgloo(b);
    const D = DELVES[c.delve], s = this.st[D.id], owner = this.room.players.get(b.owner);
    if (!s || !s.active || !owner || owner.bot) return;
    if (c.dtarget === 'cannon') {
      if (s.open[D.cannonGate]) return;
      const k = b.w === 'cannon' ? 3 : b.w === 'blower' ? 0.25 : b.w === 'popper' ? 0.5 : 1;
      s.cannon = Math.min(D.cannon.need, s.cannon + D.cannon.perHit * k);
      if (s.cannon >= D.cannon.need) { this.fx(D, 'cannon'); this.openGate(D, D.cannonGate); }
      else this.sync(D);
    } else if (c.dtarget === 'goat' || c.perch !== undefined) this.goatHit(D, c.perch ?? c.i, owner);
    else if (c.dtarget === 'plug') this.plugHit(D, c.i, owner, b);
    else if (c.dtarget === 'bell') this.ring(D, c.i, owner, b);
    else if (c.dtarget === 'mirror') mirrorHit(this, D, c.i, owner);
  }

  // the ship's bells in the boathouse cellar: ring all three and the way up thaws
  ring(D, i, owner, b) {
    const s = this.st[D.id], n = D.bells.length, was = !!(s.bells & (1 << i));
    s.bells |= 1 << i;
    this.fx(D, 'bell', { i, by: owner.id, n: s.bells.toString(2).replace(/0/g, '').length, again: was ? 1 : 0 });
    if (was) return;
    this.room.reward(owner, { xp: b.bops ? 25 : 10 }, b.bops > 1 ? 'Double bop! Ding!' : b.bops ? 'Bop! Ding!' : 'Ding!');
    if (s.bells === (1 << n) - 1) this.openGate(D, D.bellGate);
    this.sync(D);
  }

  // The barrels on the spiral stairs: while the imps at the top are still up, they shove one down every few seconds.
  // One that rolls into you bursts and bowls you back down a few steps; a snowball bursts it first; or jump it, or
  // squeeze past.
  tickBarrels(D, inside) {
    const R = this.room, s = this.st[D.id], S = D.barrels, room = roomOf(D, S.room), [ox, oy, oz] = D.origin;
    const people = inside.filter(({ at }) => at.room === room), gate = D.imps[S.zone].gate;
    if (people.length && !s.open[gate] && s.imps[S.zone].size) {
      s.barrelT -= this.dt;
      if (s.barrelT <= 0) { s.barrelT = S.every; s.barrels.push({ n: ++s.barrelN, t0: R.time }); this.fx(D, 'barrel', { n: s.barrelN }); }
    }
    s.barrels = s.barrels.filter((q) => {
      const at = alongPath(S.path, (R.time - q.t0) * S.speed);
      if (!at) return false; // (it burst at the bottom: every client saw that coming)
      const x = ox + at[0], y = oy + at[1], z = oz + at[2];
      for (const { p } of people) {
        if (p.frozen || p.invuln > 0 || Math.hypot(p.m.x - x, p.m.z - z) > BARREL.hit || Math.abs(p.m.y - y) > 1.1) continue;
        if (p.m.y > y + S.r * 1.5 || R.time - (p.lastAirT ?? -9) < 0.2 || p.dodgeT > 0) continue; // (jumped it)
        const chill = Math.max(0, Math.min(BARREL.chill, p.warmth - 10));
        if (chill > 0) R.damage(p, chill, null, null, { x: p.m.x, y: p.m.y + 0.6, z: p.m.z });
        R.knock(p, at[3] * BARREL.kick, 4.2, at[4] * BARREL.kick);
        this.burst(D, q, x, y, z, null);
        return false;
      }
      return true;
    });
  }
  burst(D, q, x, y, z, by) { this.fx(D, 'burst', { n: q.n, x: r2(x), y: r2(y + 0.5), z: r2(z), by }); }
  // a snowball on its way past a barrel: it bursts, and the snowball with it
  hitBarrel(b, sx, sy, sz, ex, ey, ez) {
    if (!this.on || ey < POCKET_MIN_Y) return false;
    if (this.st.palace.boss && crystalHit(this, b, sx, sy, sz, ex, ey, ez)) return true; // (the giant's crystals)
    const D = DELVES.lighthouse, s = this.st.lighthouse, by = this.room.players.get(b.owner);
    if (!s.barrels.length || !by || by.bot) return false;
    const S = D.barrels, [ox, oy, oz] = D.origin;
    for (const q of s.barrels) {
      const at = alongPath(S.path, (this.room.time - q.t0) * S.speed); if (!at) continue;
      const x = ox + at[0], y = oy + at[1] + S.r, z = oz + at[2], dx = ex - sx, dy = ey - sy, dz = ez - sz, l2 = dx * dx + dy * dy + dz * dz;
      const u = l2 > 0 ? Math.max(0, Math.min(1, ((x - sx) * dx + (y - sy) * dy + (z - sz) * dz) / l2)) : 0;
      if (Math.hypot(sx + dx * u - x, sy + dy * u - y, sz + dz * u - z) > S.r + BARREL.pop + b.r) continue;
      s.barrels = s.barrels.filter((k) => k !== q);
      this.burst(D, q, x, y - S.r, z, by.id);
      this.room.broadcast({ t: 'rh', b: b.key, x: r2(ex), y: r2(ey), z: r2(ez) });
      this.room.reward(by, { xp: 5 }, 'Burst a barrel!');
      return true;
    }
    return false;
  }

  // a Frost Imp of a delve was frozen and poofed (they don't come back by themselves in here)
  impGone(p) {
    const z = p.home; if (!z || !z.delve) return;
    const D = DELVES[z.delve], s = this.st[D.id];
    s.imps[z.dz].delete(p.id);
    const gate = D.imps[z.dz].gate;
    if (gate && !s.imps[z.dz].size) this.openGate(D, gate);
  }

  openGate(D, id) {
    const s = this.st[D.id], w = this.room.world, L = this.room.L.delves[D.id];
    if (!id || s.open[id]) return;
    s.open[id] = true;
    w.removeDynamic(L.gates[id].id);
    for (const c of (L.extra || {})[id] || []) w.removeDynamic(c.id);
    const deck = (L.decks || {})[id]; if (deck && !w.dynamic.has(deck.id)) w.addDynamic(deck);
    this.fx(D, 'gate', { g: id });
    this.sync(D);
  }

  // ---------------------------------------------------------------- life cycle
  activate(D) {
    const s = this.st[D.id], R = this.room;
    s.active = true; s.emptyT = 0;
    (D.imps || []).forEach((z, i) => {
      const [x, y, zz] = dw(D, z.x, z.y || 0, z.z);
      const zone = { x, z: zz, y, r: z.r, count: z.n, delve: D.id, dz: i };
      // (n in all, of them this many Cookie Knights)
      for (let k = 0; k < z.n; k++) { const imp = R.addImp(zone, false, k < (z.knights || 0) ? 'knight' : null); s.imps[i].add(imp.id); }
    });
    this.sync(D);
  }
  reset(D) {
    const R = this.room, s = this.st[D.id];
    // anyone still in here (someone who lost their connection, waiting to come back) goes back up to the door
    const door = R.L.delves[D.id].door;
    for (const p of R.players.values()) {
      if (p.bot || p.imp) continue;
      const at = delveAt(p.m.x, p.m.y, p.m.z);
      if (at && at.D === D) { p.delveCp = null; R.teleport(p, door.out[0], door.out[1], door.out[2], door.outYaw); }
    }
    for (const set of s.imps) for (const id of set) this.removePlayer(id);
    for (const id of [s.boss, ...s.decoys]) if (id) this.removePlayer(id);
    if (s.scrap) R.removeEnt(s.scrap);
    for (const id of s.chunks) if (R.ents.has(id)) R.removeEnt(id);
    this.shut(D);
    this.setRink(D, false);
    this.st[D.id] = this.fresh(D);
    this.sync(D);
  }
  removePlayer(id) { const R = this.room; if (R.players.has(id)) { R.players.delete(id); R.broadcast({ t: 'pl', id }); } }

  tick(dt) {
    if (!this.on) return;
    const R = this.room; this.dt = dt;
    for (const D of Object.values(DELVES)) {
      const s = this.st[D.id], inside = this.humansIn(D);
      if (inside.length) {
        s.emptyT = 0;
        if (!s.active) this.activate(D);
        // checkpoints: the furthest room you've reached (a frozen player comes back there)
        for (const { p, at } of inside) {
          const i = D.rooms.indexOf(at.room);
          if (!p.delveCp || p.delveCp.d !== D.id || i > p.delveCp.i) p.delveCp = { d: D.id, cp: at.room.cp, i };
        }
        // the boss comes out once someone steps into the hall with the way open
        if (D.boss && (!D.bossGate || s.open[D.bossGate]) && !s.won && !s.boss) {
          const A = D.arena, hall = roomOf(D, A.room);
          if (inside.some(({ at }) => at.room === hall && at.lz > hall.z0 + 3.5)) this.spawnBoss(D, inside.length);
        }
        if (D.goats) this.tickSlides(D, inside, dt);
        if (D.boss === 'thunderpaw') { this.tickWaves(D, inside); this.tickChunks(D, inside); }
        if (D.barrels) this.tickBarrels(D, inside);
        if (D.boss === 'gull') tickPlops(this, D, inside);
        if (s.pal) tickPalace(this, D, inside);
      } else if (s.active) {
        s.emptyT += dt;
        if (s.emptyT >= EMPTY_RESET) this.reset(D);
      }
      // the lost-track safety net: a boss or decoy that somehow left the hall is put back in the middle
      for (const id of [s.boss, ...s.decoys]) {
        const b = id && R.players.get(id);
        if (b && !b.brain.escape && !delveAt(b.m.x, b.m.y, b.m.z)) { const [x, y, z] = dw(D, D.arena.cx, this.arenaY(D) + 0.5, D.arena.cz); b.m = newMover(x, y, z); }
      }
    }
  }

  // ---------------------------------------------------------------- the boss
  arenaY(D) { return D.arena ? roomY(roomOf(D, D.arena.room)) : 0; }
  bossPlayer(D, B, extra) {
    const R = this.room, p = R.makePlayer('j' + R.nextId++, { name: B.name, char: B.char || D.boss, team: 'imps', bot: true, imp: true });
    p.boss = D.boss; p.delve = D.id;
    const [x, y, z] = dw(D, D.arena.cx, this.arenaY(D), D.arena.cz);
    p.home = { x, z, y, r: Math.max(D.arena.rx, D.arena.rz), delve: D.id, boss: true };
    const w = D.boss === 'thunderpaw' ? 'boulder' : D.boss === 'gull' ? 'snowball' : 'icicle';
    p.weapons = new Set([w]); p.weapon = w; p.ammo = { [w]: 999 };
    p.brain = { ang: 0, dir: 1, throwT: 2.2, volleyT: 5, poseT: 0, tauntT: 12, shuffleT: B.shuffle, regrowT: 0, escape: false, ...extra };
    return p;
  }
  spawnBoss(D, n) {
    const R = this.room, s = this.st[D.id], B = BOSS[D.boss];
    const p = this.bossPlayer(D, B, {});
    p.maxWarmth = p.warmth = B.warmth + B.perExtra * (Math.min(4, n) - 1);
    // (an encore, if everybody here has seen it before: Jack's a friend by then)
    const encore = D.boss === 'show' && this.humansIn(D).every(({ p: q }) => q.collected.has('jack_friend'));
    if (D.boss === 'gull') startGull(D, p, R);
    else if (D.boss === 'show') startShow(this, D, p, n, encore);
    else if (D.boss === 'thunderpaw') {
      // he's already there, at the back of his cavern, and turns round with a roar
      const [x, y, z] = dw(D, D.paw[0], this.arenaY(D), D.paw[1]);
      p.m = newMover(x, y, z); p.yaw = Math.PI; p.invuln = 2.2;
      p.brain = { ...p.brain, throwT: 2.6, waveT: 4, windT: 0, tauntT: 14, homeX: x, sway: 0, happy: null };
    } else {
      const [x, y, z] = dw(D, D.arena.cx, this.arenaY(D) + 7, D.arena.cz - D.arena.rz);
      p.m = newMover(x, y, z); p.m.grounded = false; p.yaw = 0; p.invuln = 2.6; p.brain.ang = Math.PI; // drops in from the skylight
    }
    R.players.set(p.id, p);
    R.broadcast({ t: 'pj', p: R.pub(p) });
    s.boss = p.id; s.phase = 1;
    this.say(p, encore ? 'j_encore' : { thunderpaw: 'p_intro', gull: 'g_intro', show: 'j_intro' }[D.boss] || 'intro');
    this.sync(D);
  }
  spawnDecoys(D, jack) {
    const R = this.room, s = this.st[D.id], B = BOSS[D.boss];
    for (let k = s.decoys.length; k < B.decoys; k++) {
      const q = this.bossPlayer(D, B, { decoy: true, ang: jack.brain.ang + ((k + 1) * Math.PI * 2) / (B.decoys + 1), throwT: 1.6 + k * 0.7 });
      q.decoy = true; q.maxWarmth = jack.maxWarmth; q.warmth = jack.warmth; q.invuln = 0.6;
      const [x, y, z] = this.onPath(D, q.brain.ang);
      q.m = newMover(x, y, z);
      R.players.set(q.id, q);
      R.broadcast({ t: 'pj', p: R.pub(q) });
      s.decoys.push(q.id);
    }
    this.shuffle(D, jack);
  }
  // all the Jacks vanish in a puff and turn up at new places on the ellipse (so you have to find the real one again)
  shuffle(D, jack) {
    const R = this.room, s = this.st[D.id];
    const all = [jack, ...s.decoys.map((id) => R.players.get(id)).filter(Boolean)];
    const a0 = R.rand() * Math.PI * 2, order = all.map((_, i) => i).sort(() => R.rand() - 0.5);
    all.forEach((q, i) => {
      R.broadcast({ t: 'fx', k: 'poof', x: r2(q.m.x), y: r2(q.m.y), z: r2(q.m.z) });
      q.brain.ang = a0 + (order[i] * Math.PI * 2) / all.length;
      const [x, y, z] = this.onPath(D, q.brain.ang);
      q.m = newMover(x, y, z);
      R.broadcast({ t: 'spn', id: q.id, p: [r2(x), r2(y), r2(z)], w: q.warmth });
    });
  }
  onPath(D, a) { const A = D.arena; return dw(D, A.cx + Math.sin(a) * A.rx, this.arenaY(D) + 0.05, A.cz + Math.cos(a) * A.rz); }

  // the rink: every tile of the hall's floor freezes except those near a warm vent
  setRink(D, on) {
    if (!D.arena) return;
    const hall = roomOf(D, D.arena.room), [ox, , oz] = D.origin;
    for (const c of this.tiles[D.id] || []) {
      const lx = c.x - ox, lz = c.z - oz;
      c.ice = !!on && !(D.vents || []).some((v) => Math.hypot(lx - v.x, lz - v.z) < D.ventR) && lz > hall.z0;
    }
    this.st[D.id].rink = !!on;
  }

  // every tick, for each boss (and Jack's ice copies)
  bossTick(p, dt) {
    const D = DELVES[p.delve];
    if (!D || !this.st[D.id]) return;
    if (p.boss === 'thunderpaw') this.pawTick(D, p, dt); else if (p.boss === 'gull') gullTick(this, D, p, dt); else if (p.boss === 'show') showTick(this, D, p, dt); else this.jackTick(D, p, dt);
  }
  // the people in a delve who could be aimed at
  targetsIn(D) { return this.humansIn(D).map((h) => h.p).filter((q) => !q.frozen && q.invuln <= 0.8); }
  nearest(p, list) { return list.length ? list.reduce((a, b) => (Math.hypot(b.m.x - p.m.x, b.m.z - p.m.z) < Math.hypot(a.m.x - p.m.x, a.m.z - p.m.z) ? b : a)) : null; }

  // Jack: skating, posing, splitting, freezing the floor
  jackTick(D, p, dt) {
    const R = this.room, s = this.st[D.id], B = BOSS[D.boss], Bb = p.brain;
    if (Bb.escape) { p.m.y += 7 * dt; p.anim = ANIM.air; return; } // up and away through the skylight
    const jack = R.players.get(s.boss);
    const phase = s.phase || 1;
    // phases follow the real Jack's warmth
    if (!Bb.decoy && !p.frozen) {
      const k = p.warmth / p.maxWarmth;
      if (phase === 1 && k < B.split) { s.phase = 2; this.say(p, 'split'); this.spawnDecoys(D, p); this.sync(D); }
      else if (phase === 2 && k < B.rink) {
        s.phase = 3; this.say(p, 'rink');
        for (const id of s.decoys) { const q = R.players.get(id); if (q) R.broadcast({ t: 'fx', k: 'shatter', x: r2(q.m.x), y: r2(q.m.y), z: r2(q.m.z) }); this.removePlayer(id); }
        s.decoys = [];
        this.setRink(D, true); this.fx(D, 'rink'); this.sync(D);
      }
      if (s.phase === 2) {
        Bb.shuffleT -= dt;
        if (s.decoys.length < B.decoys) { Bb.regrowT += dt; if (Bb.regrowT > B.regrow) { Bb.regrowT = 0; this.spawnDecoys(D, p); } }
        else if (Bb.shuffleT <= 0) { Bb.shuffleT = B.shuffle; this.shuffle(D, p); }
      }
      Bb.tauntT -= dt;
      if (Bb.tauntT <= 0) { Bb.tauntT = 11 + R.rand() * 6; this.say(p, TAUNTS.jack[Math.floor(R.rand() * TAUNTS.jack.length)]); }
    }
    if (Bb.decoy && !jack) { this.removePlayer(p.id); return; }
    // an ice copy shows the real Jack's warmth (a snowball shatters it whatever it shows: Room.damage)
    if (Bb.decoy) { p.warmth = jack.warmth; p.maxWarmth = jack.maxWarmth; }
    // targets: the people in the delve who aren't frozen
    const targets = this.targetsIn(D);
    // skate round the ellipse, sometimes stopping to strike a pose and throw a volley
    const A = D.arena, sp = 6.6 * B.speed[s.phase || 1];
    if (Bb.poseT > 0) Bb.poseT -= dt;
    else Bb.ang += (sp / Math.max(A.rx, A.rz)) * dt * Bb.dir;
    const [tx, , tz] = this.onPath(D, Bb.ang + 0.35 * Bb.dir);
    let mx = tx - p.m.x, mz = tz - p.m.z; const ml = Math.hypot(mx, mz) || 1;
    if (Bb.poseT > 0) { mx = 0; mz = 0; } else { mx /= ml; mz /= ml; }
    moveCharacter(p.m, { mx, mz, sprint: false, jump: false }, dt, R.world, { speed: B.speed[s.phase || 1], jump: 1, iceGrip: true });
    const vs = Math.hypot(p.m.vx, p.m.vz);
    p.anim = !p.m.grounded ? ANIM.air : Bb.poseT > 0 ? ANIM.idle : vs > 1 ? ANIM.skate : ANIM.idle;
    // face whoever he's about to throw at while posing, else where he's skating
    const tgt = this.nearest(p, targets);
    if (tgt && (Bb.poseT > 0 || vs < 1)) p.yaw = Math.atan2(tgt.m.x - p.m.x, tgt.m.z - p.m.z);
    else if (vs > 0.5) p.yaw = Math.atan2(p.m.vx, p.m.vz);
    p.flags = (p.m.grounded ? 4 : 0) | (Bb.poseT > 0.4 ? 1 : 0);
    if (!tgt || p.invuln > 1.5) return;
    // throwing: icicles one at a time, a fan of three from a pose every few seconds
    Bb.throwT -= dt; Bb.volleyT -= dt;
    if (!Bb.decoy && Bb.volleyT <= 0) { Bb.volleyT = B.volleyEvery[s.phase || 1] + R.rand() * 1.5; Bb.poseT = B.pose; Bb.throwT = 0.55; Bb.volley = 3; }
    if (Bb.throwT > 0) return;
    const many = Bb.volley > 0;
    Bb.throwT = many ? 0.08 : (Bb.decoy ? 2.4 : B.throwT[s.phase || 1]) + R.rand() * 0.35;
    const aimAt = targets[Math.floor(R.rand() * targets.length)] || tgt, spread = many ? (Bb.volley - 2) * 0.22 : 0;
    if (many) Bb.volley--;
    this.throwIcicle(p, aimAt, spread);
  }
  throwIcicle(p, t, spread) {
    const R = this.room, speed = 28;
    const ox = p.m.x + Math.sin(p.yaw + 0.5) * 0.4, oy = p.m.y + 1.45, oz = p.m.z + Math.cos(p.yaw + 0.5) * 0.4;
    const d = Math.hypot(t.m.x - ox, t.m.z - oz), flight = d / speed;
    let tx = t.m.x + t.m.vx * flight * 0.55, tz = t.m.z + t.m.vz * flight * 0.55;
    if (spread) { const a = Math.atan2(tx - ox, tz - oz) + spread; tx = ox + Math.sin(a) * d; tz = oz + Math.cos(a) * d; }
    const v = ballistic(ox, oy, oz, tx, t.m.y + 0.9, tz, speed, 8, false);
    if (!v) return;
    p.ammo.icicle = 999;
    R.doThrow(p, 'icicle', [ox, oy, oz], v, 0, ++p.seq);
  }

  // Thunderpaw: lumbering about at the back of his cavern, hurling boulders, pounding the floor; worn out at the
  // end; and, once the spring flows, wading in, hugging everyone and laughing
  pawTick(D, p, dt) {
    const R = this.room, s = this.st[D.id], B = BOSS.thunderpaw, Bb = p.brain, fy = D.origin[1] + this.arenaY(D);
    if (Bb.happy) return this.pawHappy(D, p, dt);
    const k = p.warmth / p.maxWarmth;
    if (s.phase === 1 && k < B.waves) { s.phase = 2; Bb.waveT = 1.5; this.say(p, 'p_waves'); this.sync(D); }
    else if (s.phase === 2 && k <= B.tired + 1e-6) { s.phase = 3; Bb.waveT = 6; Bb.windT = 0; this.say(p, 'p_tired'); this.fx(D, 'plugs'); this.sync(D); }
    Bb.tauntT -= dt;
    if (Bb.tauntT <= 0 && s.phase < 3) { Bb.tauntT = 12 + R.rand() * 6; this.say(p, TAUNTS.thunderpaw[Math.floor(R.rand() * 3)]); }
    const targets = this.targetsIn(D), tgt = this.nearest(p, targets);
    // he sways from side to side at the back (stands his ground: far too big to chase anyone)
    Bb.sway += dt * (s.phase === 3 ? 0.25 : 0.5);
    const want = Bb.homeX + Math.sin(Bb.sway) * (s.phase === 3 ? 0.6 : 3.2);
    const mx = Math.abs(want - p.m.x) > 0.25 && Bb.windT <= 0 ? Math.sign(want - p.m.x) : 0;
    moveCharacter(p.m, { mx, mz: 0, sprint: false, jump: false }, dt, R.world, { speed: B.speed || 0.45, jump: 1 });
    if (p.m.y < fy - 1) { p.m.y = fy; p.m.vy = 0; }
    if (tgt) p.yaw = Math.atan2(tgt.m.x - p.m.x, tgt.m.z - p.m.z);
    const vs = Math.hypot(p.m.vx, p.m.vz);
    p.anim = vs > 0.5 ? ANIM.walk : ANIM.idle;
    // (flags: 1 winding up a stomp, 1024 slumped and worn out)
    p.flags = 4 | (Bb.windT > 0 ? 1 : 0) | (s.phase === 3 ? 1024 : 0);
    if (!tgt || p.invuln > 1.2) return;
    // the stomp: arms up (a moment to get ready), then a wave of snow rolls out across the floor
    if (Bb.windT > 0) {
      Bb.windT -= dt;
      if (Bb.windT <= 0) this.startWave(D, p);
      return;
    }
    if (s.phase >= 2) { Bb.waveT -= dt; if (Bb.waveT <= 0) { Bb.waveT = B.waveEvery[s.phase] + R.rand() * 2; Bb.windT = B.windup; this.fx(D, 'windup', { id: p.id }); return; } }
    Bb.throwT -= dt;
    if (Bb.throwT <= 0) { Bb.throwT = B.throwEvery[s.phase] + R.rand() * 1.2; this.throwBoulder(D, p, targets[Math.floor(R.rand() * targets.length)] || tgt); }
  }
  throwBoulder(D, p, t) {
    const R = this.room, B = BOSS.thunderpaw.boulder;
    const ox = p.m.x + Math.sin(p.yaw) * 1.5, oy = p.m.y + 5.6, oz = p.m.z + Math.cos(p.yaw) * 1.5;
    const tx = t.m.x + t.m.vx * 0.5, tz = t.m.z + t.m.vz * 0.5, ty = t.m.y;
    // a high lob you can see coming, as long as it stays under the cavern's roof (else a flatter one)
    // (thrown just a little faster than the slowest throw that gets there: a lob a bit steeper than 45 degrees)
    const roof = D.origin[1] + roomTop(roomOf(D, D.arena.room)) - 1.2, under = (v) => v && oy + (v[1] * v[1]) / (2 * B.g) < roof;
    const d = Math.hypot(tx - ox, tz - oz), dy = ty + 0.4 - oy, vmin = Math.sqrt(B.g * (dy + Math.hypot(dy, d)));
    let v = null;
    for (const [sp, high] of [[Math.max(9, vmin * 1.1), true], [Math.max(9, vmin * 1.03), true], [B.speed, false], [B.speed * 1.3, false]]) { const q = ballistic(ox, oy, oz, tx, ty + 0.4, tz, sp, B.g, high); if (q && (under(q) || !high)) { v = q; break; } }
    if (!v) return;
    p.ammo.boulder = 999;
    R.doThrow(p, 'boulder', [ox, oy, oz], v, 0, ++p.seq);
    // where it will come down, and when (a shadow grows on the floor there)
    const tt = (v[1] + Math.sqrt(Math.max(0, v[1] * v[1] + 2 * B.g * (oy - ty)))) / B.g;
    this.fx(D, 'boulder', { x: r2(ox + v[0] * tt), y: r2(ty), z: r2(oz + v[2] * tt), ft: r2(tt) });
  }
  // a boulder came down: it shatters into a heap of snowballs anyone can grab (Giant Snowballs)
  boulderLanded(b, x, y, z) {
    const R = this.room, at = delveAt(x, y + 0.5, z);
    if (!this.on || !at || at.D.boss !== 'thunderpaw') return;
    const D = at.D, s = this.st[D.id], B = BOSS.thunderpaw;
    if (!s.active) return;
    // two heaps, flung out either side of where it hit (so it never drops one in your lap), each on the floor
    // there and kept inside the cavern
    const room = at.room, a0 = R.rand() * Math.PI * 2;
    for (let k = 0; k < 2; k++) {
      while (s.chunks.length >= B.chunksMax) { const id = s.chunks.shift(); if (R.ents.has(id)) R.removeEnt(id); }
      const a = a0 + k * Math.PI, lx = Math.max(room.x0 + 1, Math.min(room.x1 - 1, at.lx + Math.cos(a) * 2.2)), lz = Math.max(room.z0 + 1.5, Math.min(room.z1 - 1, at.lz + Math.sin(a) * 2.2));
      const [ex, ey, ez] = dw(D, lx, floorAt(room, lx, lz), lz);
      s.chunks.push(R.addEnt({ kind: 'chunk', x: r2(ex), y: r2(ey), z: r2(ez), ttl: B.chunkTtl, delve: D.id, t0: R.time }).id);
    }
  }
  tickChunks(D, inside) {
    const R = this.room, s = this.st[D.id];
    s.chunks = s.chunks.filter((id) => R.ents.has(id));
    for (const id of [...s.chunks]) {
      const e = R.ents.get(id);
      if (R.time - (e.t0 || 0) < 0.5) continue; // (it lands first: you see it before you can grab it)
      const who = inside.find(({ p }) => !p.frozen && Math.hypot(p.m.x - e.x, p.m.z - e.z) < 1.6 && Math.abs(p.m.y - e.y) < 2);
      if (who) this.takeChunk(who.p, e);
    }
  }
  takeChunk(p, e) {
    const R = this.room, s = this.st[e.delve];
    if (s) s.chunks = s.chunks.filter((id) => id !== e.id);
    R.removeEnt(e.id, 'open');
    R.applyPower(p, 'giant');
    // and a full handful of snow for whatever you're holding
    const W = p.weapon;
    if (W && LAUNCHERS[W] && !p.bot) { p.reloadT = 0; p.ammo[W] = Math.max(p.ammo[W] | 0, LAUNCHERS[W].clip); R.send(p.id, R.inv(p)); }
  }
  // the stomp's wave of snow: a ring rolling out from his feet; anyone on the ground when it passes is bowled over
  startWave(D, p) {
    const s = this.st[D.id], W = BOSS.thunderpaw.wave;
    const w = { x: p.m.x, z: p.m.z, y: p.m.y, t0: this.room.time, hit: new Set() };
    s.waves.push(w);
    this.fx(D, 'wave', { x: r2(w.x), y: r2(w.y), z: r2(w.z), sp: W.speed, r: W.r });
  }
  tickWaves(D, inside) {
    const R = this.room, s = this.st[D.id], W = BOSS.thunderpaw.wave;
    s.waves = s.waves.filter((w) => (R.time - w.t0) * W.speed < W.r + W.band);
    for (const w of s.waves) {
      const r = (R.time - w.t0) * W.speed;
      for (const { p } of inside) {
        if (w.hit.has(p.id) || p.frozen || p.invuln > 0) continue;
        const d = Math.hypot(p.m.x - w.x, p.m.z - w.z);
        if (Math.abs(d - r) > W.band) continue;
        // jumping clears it (a little allowance for the time your jump takes to reach the Room)
        if (R.time - (p.lastAirT ?? -9) < 0.3 || p.m.y > w.y + 0.6) continue;
        w.hit.add(p.id);
        const ux = (p.m.x - w.x) / (d || 1), uz = (p.m.z - w.z) / (d || 1);
        R.damage(p, W.dmg, s.boss, null, { x: p.m.x, y: p.m.y + 0.4, z: p.m.z });
        if (!p.frozen) R.knock(p, ux * W.kick, 5.5, uz * W.kick);
      }
    }
  }
  // a snowball on a steam vent's ice plug: only once he's worn out, only packed throws (or Giant Snowballs)
  plugHit(D, i, owner, b) {
    const R = this.room, s = this.st[D.id], B = BOSS.thunderpaw;
    if (i === undefined || !D.plugs[i] || s.plugs[i] >= B.plugHits || s.won) return;
    const tell = (k, text) => { if ((owner.plugTold || {})[k] && R.time - owner.plugTold[k] < 6) return; (owner.plugTold ||= {})[k] = R.time; R.send(owner.id, { t: 'toast', text }); };
    if (s.phase !== 3) { this.fx(D, 'plug', { i, n: s.plugs[i], no: 1 }); tell('early', 'Those ice plugs are frozen rock-hard... for now.'); return; }
    if (!((b.c || 0) >= B.packed || b.pw)) { this.fx(D, 'plug', { i, n: s.plugs[i], no: 1 }); tell('pack', 'Pack it harder! Hold to throw a packed snowball'); return; }
    s.plugs[i]++;
    const popped = s.plugs[i] >= B.plugHits;
    this.fx(D, 'plug', { i, n: s.plugs[i], by: owner.id });
    if (popped) {
      R.reward(owner, { xp: 30 }, 'A steam vent is free!');
      const n = s.plugs.filter((h) => h >= B.plugHits).length, paw = R.players.get(s.boss);
      if (n >= D.plugs.length) { this.calmed(D); return; }
      if (paw) this.say(paw, n === 1 ? 'p_warm1' : 'p_warm2');
    }
    this.sync(D);
  }
  // all three vents free: the Steamspring bursts back to life. Everyone inside gets the win.
  calmed(D) {
    const R = this.room, s = this.st[D.id], paw = R.players.get(s.boss);
    if (s.won) return;
    s.won = true; s.phase = 4; s.wonT = R.time; s.waves = [];
    if (paw) { paw.brain.happy = { t: 0, said: 0 }; paw.invuln = 99; paw.flags = 4; }
    this.fx(D, 'spring');
    // the scrap: frozen into the spring all along, it floats up at the near edge of the pool
    const [x, y, z] = dw(D, D.pool.x, this.arenaY(D) + 0.55, D.pool.z - D.pool.r - 0.7);
    s.scrap = R.addEnt({ kind: 'scrap', item: D.scrap, x, y, z, delve: D.id }).id;
    this.winFor(D);
    this.sync(D);
  }
  pawHappy(D, p, dt) {
    const R = this.room, h = p.brain.happy, fy = D.origin[1] + this.arenaY(D);
    h.t += dt;
    const [px, , pz] = dw(D, D.pool.x, 0, D.pool.z + 1.2);
    const d = Math.hypot(px - p.m.x, pz - p.m.z);
    if (d > 0.4 && h.t < 6) {
      // wading over to the spring
      const sp = Math.min(2.4, d) ;
      p.m.x += ((px - p.m.x) / d) * sp * dt; p.m.z += ((pz - p.m.z) / d) * sp * dt; p.m.y = fy; p.m.vx = p.m.vz = 0;
      p.yaw = Math.atan2(px - p.m.x, pz - p.m.z); p.anim = ANIM.walk; p.flags = 4;
      return;
    }
    // sitting in the warm water, up to his tummy
    p.m.x = px; p.m.z = pz; p.m.y = fy - 1.35; p.m.vx = p.m.vz = 0; p.anim = ANIM.idle; p.flags = 4 | 1024;
    p.yaw = Math.PI;
    if (h.said === 0) { h.said = 1; h.sat = h.t; this.say(p, 'p_ahh'); }
    else if (h.said === 1 && h.t > h.sat + 3) {
      h.said = 2; this.say(p, 'p_hug');
      const t = this.nearest(p, this.humansIn(D).map((q) => q.p));
      this.fx(D, 'hug', { id: p.id, to: t ? t.id : null });
    } else if (h.said === 2 && h.t > h.sat + 6.5) { h.said = 3; this.say(p, 'p_laugh'); this.fx(D, 'laugh', { id: p.id }); }
  }

  // ---------------------------------------------------------------- the Cliff Kickers and their snowslides
  // Each goat on its perch kicks a snowslide down its lane every few seconds while someone's on the slope; a
  // snowball sends it scampering off for a while (critters never freeze). A slide knocks you back down the slope
  // with a little chill (never enough to freeze you); jump it, step round it, or scare its goat off.
  tickSlides(D, inside, dt) {
    const R = this.room, s = this.st[D.id], S = D.slides, room = roomOf(D, 'slopes');
    const onSlope = inside.filter(({ at }) => at.room === room);
    s.goats.forEach((g, i) => {
      const G = D.goats[i];
      if (g.scared && g.scared <= R.time) { g.scared = 0; this.fx(D, 'goat', { i, sc: 0 }); this.sync(D); }
      if (g.scared || !onSlope.length) { g.next = Math.max(g.next, R.time + 0.8); return; }
      if (R.time >= g.next) {
        g.next = R.time + G.every;
        s.slides.push({ i, t0: R.time, x: G.lane, z0: G.z, hit: new Set(), n: ++s.slideN });
        this.fx(D, 'kick', { i, n: s.slideN });
      }
    });
    s.slides = s.slides.filter((sl) => sl.z0 - (R.time - sl.t0) * S.speed > S.z1);
    const [ox, oy, oz] = D.origin;
    for (const sl of s.slides) {
      const z = sl.z0 - (R.time - sl.t0) * S.speed, y = oy + floorAt(room, sl.x, z);
      for (const { p } of onSlope) {
        if (sl.hit.has(p.id) || p.frozen || p.invuln > 0) continue;
        if (Math.abs(p.m.x - (ox + sl.x)) > S.r + 0.45 || Math.abs(p.m.z - (oz + z)) > S.r + 0.35) continue;
        if (p.m.y > y + S.r * 1.6) continue; // (jumped over it)
        sl.hit.add(p.id);
        const chill = Math.max(0, Math.min(5, p.warmth - 10));
        if (chill > 0) R.damage(p, chill, null, null, { x: p.m.x, y: p.m.y + 0.5, z: p.m.z });
        R.knock(p, Math.sign(p.m.x - (ox + sl.x) || 1) * 2.2, 4.5, -7);
      }
    }
  }
  goatHit(D, i, owner) {
    const R = this.room, s = this.st[D.id], g = s.goats[i];
    if (!g || g.scared > R.time) return;
    g.scared = R.time + D.slides.scare;
    s.slides = s.slides.filter((sl) => sl.i !== i);
    this.fx(D, 'goat', { i, sc: 1, by: owner.id });
    R.reward(owner, { xp: 10 }, 'Shooed a Cliff Kicker!');
    this.sync(D);
  }

  // a snowball found an ice copy: it shatters
  decoyHit(v) {
    const R = this.room, s = this.st[v.delve];
    if (!s) return;
    s.decoys = s.decoys.filter((id) => id !== v.id);
    R.broadcast({ t: 'fx', k: 'shatter', x: r2(v.m.x), y: r2(v.m.y), z: r2(v.m.z) });
    const jack = R.players.get(s.boss);
    if (jack && R.rand() < 0.6) this.say(jack, 'fooled');
    this.removePlayer(v.id);
  }

  // the most a snowball may take off a boss's bar: Thunderpaw's stops at "worn out" (the plugs finish it)
  bossCap(v, dmg) {
    // (Gullible: half as much again while his beak's stuck; and once he's cross, only the lamp stops him)
    if (v.boss === 'show') return 0; // (Jack, up on the giant's shoulder: it's the crystals that count)
    if (v.boss === 'gull') return Math.max(0, Math.min(Math.round(dmg * (v.brain.mode === 'stuck' ? GULL.soft : 1)), Math.ceil(v.warmth - v.maxWarmth * GULL.cross)));
    if (v.boss !== 'thunderpaw') return dmg;
    return Math.max(0, Math.min(dmg, v.warmth - v.maxWarmth * BOSS.thunderpaw.tired));
  }

  // out-snowballed: Jack bows, says his line and escapes through the skylight; everyone inside gets the win
  bossBeaten(v) {
    const R = this.room, D = DELVES[v.delve], s = this.st[D.id];
    if (!s || v.brain.escape) return;
    if (v.boss === 'gull' || v.boss === 'show') { v.warmth = Math.max(1, v.warmth); return; }
    if (v.boss === 'thunderpaw') { v.warmth = Math.max(1, v.maxWarmth * BOSS.thunderpaw.tired); return; } // (never: see bossCap)
    v.brain.escape = true; v.invuln = 99; v.warmth = 0; v.anim = ANIM.air;
    for (const id of s.decoys) this.removePlayer(id);
    s.decoys = []; s.won = true; s.phase = 4; s.wonT = R.time;
    this.setRink(D, false);
    this.say(v, 'beaten');
    this.fx(D, 'escape', { id: v.id });
    R.later(2.8, () => { this.removePlayer(v.id); if (s.boss === v.id) s.boss = null; this.sync(D); });
    // the scrap he drops, in the middle of the hall: everyone can pick it up once
    const [x, y, z] = dw(D, D.arena.cx, this.arenaY(D) + 1.1, D.arena.cz);
    s.scrap = R.addEnt({ kind: 'scrap', item: D.scrap, x, y, z, delve: D.id }).id;
    this.winFor(D);
    this.sync(D);
  }
  // the win, for everyone inside: the delve's credit (first time: big rewards), its quest step
  winFor(D) {
    const R = this.room;
    for (const { p } of this.humansIn(D)) {
      const first = !p.collected.has('delve_' + D.id);
      if (first) { p.collected.add('delve_' + D.id); R.send(p.id, { t: 'col', id: 'delve_' + D.id }); }
      R.reward(p, { xp: first ? 400 : 120, coins: first ? 80 : 25 }, D.boss === 'thunderpaw' ? 'You cheered up Thunderpaw!' : D.boss === 'gull' ? 'You lit the lighthouse!' : D.boss === 'show' ? 'What a finale!' : 'You beat ' + BOSS[D.boss].name + '!');
      R.questEvent(p, 'delve', { id: D.id });
    }
  }

  lampLit(D) { lampLit(this, D, this.room.players.get(this.st[D.id].boss)); } // (for tests)

  // picking up the scrap
  takeScrap(p, e) {
    const id = 'scrap_' + e.item, D = DELVES[e.delve];
    if (p.collected.has(id) || !D) return;
    // it's the prize for the boss: someone who came in afterwards has to win it themselves
    if (!p.collected.has('delve_' + e.delve)) { this.room.send(p.id, { t: 'toast', text: D.boss === 'thunderpaw' ? 'Cheer up Thunderpaw to earn this scrap!' : 'Beat ' + BOSS[D.boss].name + ' to earn this scrap!' }); return; }
    p.collected.add(id);
    this.room.send(p.id, { t: 'col', id });
    this.room.reward(p, { xp: 100 }, 'A scrap of an old invitation!');
    this.room.questEvent(p, 'collect', { kind: 'scrap', item: e.item });
  }
}
