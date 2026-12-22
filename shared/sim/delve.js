// Delves (v0.22): the Room's side of shared/world/delves.js. The Room decides everything here: who may go in, the
// Frost Imps in each room, the gates (ice walls that melt when a room is cleared, a heap of ribbon rolls the
// ribbon cannon blasts), the boilers, the boss and the rewards. A delve wakes up when someone goes in and puts
// itself back as it was a while after the last person leaves, so a family can come back and play it again.
//
// The boss of the Icebound Workshop is Jack Frost: a player-like figure the Room moves itself (bossTick). He
// skates round the hall flicking icicles; at two thirds of his warmth he splits into three (two ice copies that
// shatter at a touch; only the real Jack leaves sparkling footprints), at a third he freezes the floor into a rink
// (the warm vents keep a patch round each one clear). Out-snowballed, he bows and escapes through the skylight,
// dropping a scrap of the invitation.
import { DELVES, delveAt, dw, roomOf, ownDelveTiles, deepestZ } from '../world/delves.js';
import { newMover, moveCharacter } from '../world/physics.js';
import { ANIM } from '../constants.js';
import { ballistic } from '../math.js';

const r2 = (v) => Math.round(v * 100) / 100;
const EMPTY_RESET = 40;          // seconds a delve waits, empty, before it puts itself back as it was
export const BOSS = {
  jack: {
    name: 'Jack Frost', warmth: 320, perExtra: 220, // more warmth for each extra person in the delve (up to 4)
    // (skating a touch slower than you walk at first, quicker later; and stopping to pose and throw every few
    // seconds, which is the moment to hit him)
    speed: [0, 0.85, 0.95, 1.08], throwT: [0, 1.15, 1.05, 0.8], volleyEvery: [0, 5, 4.5, 4], pose: 1.4,
    split: 0.66, rink: 0.33, decoys: 2, shuffle: 10, regrow: 6,
  },
};
// what Jack says (shown over his head and along the bottom of the screen); keys go over the network
export const BOSS_LINES = {
  intro: 'Brrr-illiant! Guests! I do love an audience.',
  split: 'Now, which one of us is the real Jack?',
  rink: 'Let\'s see how you skate!',
  fooled: 'Ha! Just ice!',
  taunt1: 'Too slow! Too warm!',
  taunt2: 'Every window in the North is my canvas!',
  taunt3: 'Nobody invites Jack Frost anywhere. So here I am!',
  beaten: 'Brrr-illiant... but this isn\'t over!',
};
const TAUNTS = ['taunt1', 'taunt2', 'taunt3'];

export class Delves {
  constructor(room) {
    this.room = room;
    // Adventure worlds only: battles never open the doors
    this.on = room.mode.id === 'freeRoam';
    this.st = {};
    if (!this.on) return;
    this.tiles = ownDelveTiles(room.world, room.L); // (this Room's own rink tiles)
    for (const D of Object.values(DELVES)) {
      this.st[D.id] = this.fresh(D);
      for (const g of Object.values(room.L.delves[D.id].gates)) room.world.addDynamic(g);
    }
  }
  fresh(D) { return { active: false, emptyT: 0, open: {}, cannon: 0, boilers: (D.boilers || []).map(() => false), imps: (D.imps || []).map(() => new Set()), boss: null, decoys: [], phase: 0, won: false, rink: false, scrap: null, wonT: 0 }; }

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
    const cp = p.delveCp && p.delveCp.d === at.D.id ? p.delveCp.cp : at.D.rooms[0].cp;
    const [x, y, z] = dw(at.D, cp[0], 0, cp[1]);
    return [x, z, y];
  }

  // standing on one of the warm vents in a boss hall (warms you up, like a campfire)
  ventNear(p) {
    const at = delveAt(p.m.x, p.m.y, p.m.z);
    if (!at || !at.D.vents || at.room.id !== at.D.arena.room) return false;
    return at.D.vents.some((v) => Math.hypot(at.lx - v.x, at.lz - v.z) < 2.3);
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
    return { t: 'dv', d: D.id, a: s.active ? 1 : 0, o: Object.keys(s.open).filter((k) => s.open[k]), c: Math.round(s.cannon), b: s.boilers.reduce((m, on, i) => m | (on ? 1 << i : 0), 0), ph: s.phase, w: s.won ? 1 : 0, rk: s.rink ? 1 : 0, bs: s.boss || 0 };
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
  }

  // in through the frosted door: you need to have heard about it first (from the quest's giver), or been before
  enter(p, D) {
    if (!D || p.frozen || p.carrying || p.bot) return;
    const R = this.room, door = R.L.delves[D.id].door;
    if (Math.hypot(p.m.x - door.x, p.m.z - door.z) > 3.2 || Math.abs(p.m.y - door.y) > 2) return;
    if (!(p.quests[D.quest] || p.collected.has('delve_' + D.id))) { R.send(p.id, { t: 'toast', text: 'The door is frozen shut. Tinsel might know why...' }); return; }
    const s = this.st[D.id];
    if (!s.active) this.activate(D);
    p.delveCp = { d: D.id, cp: D.rooms[0].cp, i: 0 };
    const [x, y, z] = dw(D, D.spawn[0], 0.02, D.spawn[1]);
    R.teleport(p, x, y, z, D.spawnYaw);
    R.send(p.id, this.pub(D));
  }
  exit(p, at) {
    const D = at.D, s = this.st[D.id], R = this.room;
    const near = (pt, d) => Math.hypot(at.lx - pt[0], at.lz - pt[1]) < d;
    if (!D.exits.some((e) => near([e.x, e.z], 2.6)) && !(s.won && D.lift && near(D.lift, 2.8))) return;
    const door = R.L.delves[D.id].door, [x, y, z] = door.out;
    p.delveCp = null;
    R.teleport(p, x, y, z, door.outYaw);
  }
  boiler(p, at, i) {
    const D = at.D, s = this.st[D.id], b = (D.boilers || [])[i];
    if (!b || s.boilers[i] || !s.active) return;
    if (Math.hypot(at.lx - b.x, at.lz - b.z) > b.r + 2.0) return;
    s.boilers[i] = true;
    this.fx(D, 'boiler', { i, by: p.id });
    this.room.reward(p, { xp: 20 }, 'Lit a boiler!');
    if (s.boilers.every(Boolean)) this.openGate(D, 'g3');
    else this.sync(D);
  }

  // a snowball hit something of a delve's (the frozen ribbon cannon thaws a bit with every hit)
  ballHit(b, c) {
    if (!this.on || c.dtarget !== 'cannon') return;
    const D = DELVES[c.delve], s = this.st[D.id], owner = this.room.players.get(b.owner);
    if (!s.active || s.open.g2 || !owner || owner.bot) return;
    const k = b.w === 'cannon' ? 3 : b.w === 'blower' ? 0.25 : b.w === 'popper' ? 0.5 : 1;
    s.cannon = Math.min(D.cannon.need, s.cannon + D.cannon.perHit * k);
    if (s.cannon >= D.cannon.need) { this.fx(D, 'cannon'); this.openGate(D, 'g2'); }
    else this.sync(D);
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
    const s = this.st[D.id];
    if (s.open[id]) return;
    s.open[id] = true;
    this.room.world.removeDynamic(this.room.L.delves[D.id].gates[id].id);
    this.fx(D, 'gate', { g: id });
    this.sync(D);
  }

  // ---------------------------------------------------------------- life cycle
  activate(D) {
    const s = this.st[D.id], R = this.room;
    s.active = true; s.emptyT = 0;
    D.imps.forEach((z, i) => {
      const [x, y, zz] = dw(D, z.x, 0, z.z);
      const zone = { x, z: zz, y, r: z.r, count: z.n, delve: D.id, dz: i };
      for (let k = 0; k < z.n; k++) { const imp = R.addImp(zone); s.imps[i].add(imp.id); }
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
    for (const g of Object.values(R.L.delves[D.id].gates)) if (!R.world.dynamic.has(g.id)) R.world.addDynamic(g);
    this.setRink(D, false);
    this.st[D.id] = this.fresh(D);
    this.sync(D);
  }
  removePlayer(id) { const R = this.room; if (R.players.has(id)) { R.players.delete(id); R.broadcast({ t: 'pl', id }); } }

  tick(dt) {
    if (!this.on) return;
    const R = this.room;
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
        if (D.boss && s.open.g3 && !s.won && !s.boss) {
          const A = D.arena, hall = roomOf(D, A.room);
          if (inside.some(({ at }) => at.room === hall && at.lz > hall.z0 + 3.5)) this.spawnBoss(D, inside.length);
        }
      } else if (s.active) {
        s.emptyT += dt;
        if (s.emptyT >= EMPTY_RESET) this.reset(D);
      }
      // the lost-track safety net: a boss or decoy that somehow left the hall is put back in the middle
      for (const id of [s.boss, ...s.decoys]) {
        const b = id && R.players.get(id);
        if (b && !b.brain.escape && !delveAt(b.m.x, b.m.y, b.m.z)) { const [x, y, z] = dw(D, D.arena.cx, 0.5, D.arena.cz); b.m = newMover(x, y, z); }
      }
    }
  }

  // ---------------------------------------------------------------- the boss
  bossPlayer(D, B, extra) {
    const R = this.room, p = R.makePlayer('j' + R.nextId++, { name: B.name, char: D.boss, team: 'imps', bot: true, imp: true });
    p.boss = D.boss; p.delve = D.id;
    const [x, y, z] = dw(D, D.arena.cx, 0, D.arena.cz);
    p.home = { x, z, y, r: Math.max(D.arena.rx, D.arena.rz), delve: D.id, boss: true };
    p.weapons = new Set(['icicle']); p.weapon = 'icicle'; p.ammo = { icicle: 999 };
    p.brain = { ang: 0, dir: 1, throwT: 2.2, volleyT: 5, poseT: 0, tauntT: 12, shuffleT: B.shuffle, regrowT: 0, escape: false, ...extra };
    return p;
  }
  spawnBoss(D, n) {
    const R = this.room, s = this.st[D.id], B = BOSS[D.boss];
    const p = this.bossPlayer(D, B, {});
    p.maxWarmth = p.warmth = B.warmth + B.perExtra * (Math.min(4, n) - 1);
    const [x, y, z] = dw(D, D.arena.cx, 7, D.arena.cz - D.arena.rz);
    p.m = newMover(x, y, z); p.m.grounded = false; p.yaw = 0; p.invuln = 2.6; p.brain.ang = Math.PI; // drops in from the skylight
    R.players.set(p.id, p);
    R.broadcast({ t: 'pj', p: R.pub(p) });
    s.boss = p.id; s.phase = 1;
    this.say(p, 'intro');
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
  onPath(D, a) { const A = D.arena; return dw(D, A.cx + Math.sin(a) * A.rx, 0.05, A.cz + Math.cos(a) * A.rz); }

  // the rink: every tile of the hall's floor freezes except those near a warm vent
  setRink(D, on) {
    const hall = roomOf(D, D.arena.room), [ox, , oz] = D.origin;
    for (const c of this.tiles[D.id]) {
      const lx = c.x - ox, lz = c.z - oz;
      c.ice = !!on && !(D.vents || []).some((v) => Math.hypot(lx - v.x, lz - v.z) < D.ventR) && lz > hall.z0;
    }
    this.st[D.id].rink = !!on;
  }

  // Jack, every tick (and his ice copies)
  bossTick(p, dt) {
    const R = this.room, D = DELVES[p.delve], s = this.st[D.id], B = BOSS[D.boss], Bb = p.brain;
    if (!s) return;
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
      if (Bb.tauntT <= 0) { Bb.tauntT = 11 + R.rand() * 6; this.say(p, TAUNTS[Math.floor(R.rand() * TAUNTS.length)]); }
    }
    if (Bb.decoy && !jack) { this.removePlayer(p.id); return; }
    // an ice copy shows the real Jack's warmth (a snowball shatters it whatever it shows: Room.damage)
    if (Bb.decoy) { p.warmth = jack.warmth; p.maxWarmth = jack.maxWarmth; }
    // targets: the people in the delve who aren't frozen
    const targets = this.humansIn(D).map((h) => h.p).filter((q) => !q.frozen && q.invuln <= 0.8);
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
    const tgt = targets.length ? targets.reduce((a, b) => (Math.hypot(b.m.x - p.m.x, b.m.z - p.m.z) < Math.hypot(a.m.x - p.m.x, a.m.z - p.m.z) ? b : a)) : null;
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

  // out-snowballed: Jack bows, says his line and escapes through the skylight; everyone inside gets the win
  bossBeaten(v) {
    const R = this.room, D = DELVES[v.delve], s = this.st[D.id];
    if (!s || v.brain.escape) return;
    v.brain.escape = true; v.invuln = 99; v.warmth = 0; v.anim = ANIM.air;
    for (const id of s.decoys) this.removePlayer(id);
    s.decoys = []; s.won = true; s.phase = 4; s.wonT = R.time;
    this.setRink(D, false);
    this.say(v, 'beaten');
    this.fx(D, 'escape', { id: v.id });
    R.later(2.8, () => { this.removePlayer(v.id); if (s.boss === v.id) s.boss = null; this.sync(D); });
    // the scrap he drops, in the middle of the hall: everyone can pick it up once
    const [x, y, z] = dw(D, D.arena.cx, 1.1, D.arena.cz);
    s.scrap = R.addEnt({ kind: 'scrap', item: D.scrap, x, y, z, delve: D.id }).id;
    for (const { p } of this.humansIn(D)) {
      const first = !p.collected.has('delve_' + D.id);
      if (first) { p.collected.add('delve_' + D.id); R.send(p.id, { t: 'col', id: 'delve_' + D.id }); }
      R.reward(p, { xp: first ? 400 : 120, coins: first ? 80 : 25 }, 'You beat ' + BOSS[D.boss].name + '!');
      R.questEvent(p, 'delve', { id: D.id });
    }
    this.sync(D);
  }

  // picking up the scrap
  takeScrap(p, e) {
    const id = 'scrap_' + e.item;
    if (p.collected.has(id)) return;
    // it's the prize for beating the boss: someone who came in afterwards has to beat him themselves
    if (!p.collected.has('delve_' + e.delve)) { this.room.send(p.id, { t: 'toast', text: 'Beat ' + BOSS[DELVES[e.delve].boss].name + ' to earn this scrap!' }); return; }
    p.collected.add(id);
    this.room.send(p.id, { t: 'col', id });
    this.room.reward(p, { xp: 100 }, 'A scrap of an old invitation!');
    this.room.questEvent(p, 'collect', { kind: 'scrap' });
  }
}
