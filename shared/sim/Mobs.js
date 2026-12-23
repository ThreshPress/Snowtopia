// The Cookie Knight, the Snow Mole and the Hat Bandit (v0.29): what they do and what beats them. The Room calls
// tickMob for each of them instead of the ordinary bot brain, asks onDamage before a hit counts, and tells
// everyone what happened with small {t:'mob', id, k, ...} messages (client/js/game/MobView.js shows them).
// Tuning is in shared/content/mobs.js. They only exist in the family's world, never in battles.
import { MOBS } from '../content/mobs.js';
import { ANIM, BASE_SPEED, FLAG } from '../constants.js';
import { LAUNCHERS } from '../content/items.js';
import { CHARACTERS } from '../content/characters.js';
import { moveCharacter } from '../world/physics.js';
import { ballistic, TAU } from '../math.js';
import { POCKET_MIN_Y } from '../world/delves.js';
import { ballStats } from './rules.js';
import { think, blocked, steerClear, lvl } from './bots.js';

const { knight: K, mole: M, bandit: H } = MOBS;
const r2 = (v) => Math.round(v * 100) / 100;
const wrap = (a) => { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; };
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const Q = [];

export class Mobs {
  // thief: false keeps the Hat Bandit from turning up by himself (tests; call him with callBandit)
  constructor(room, opts = {}) {
    this.room = room;
    this.on = !!room.mode.imps;
    this.thief = opts.thief !== false;
    this.thiefT = this.span(H.first);
    this.hats = new Map(); // whose hat is gone: person id -> the bandit's id
  }
  span([a, b]) { return a + this.room.rand() * (b - a); }

  // everyone who lives out in the world: imps, their chief, Cookie Knights and Snow Moles
  populate() {
    const R = this.room;
    for (const zn of R.L.impZones) {
      for (let i = 0; i < zn.count; i++) R.addImp(zn);
      for (let i = 0; i < (zn.knights || 0); i++) R.addImp(zn, false, 'knight');
      for (let i = 0; i < (zn.moles || 0); i++) R.addImp(zn, false, 'mole');
      if (zn.chief) R.addImp(zn, true);
    }
  }
  // a new creature (Room.addImp made the person): its own state, and what it starts with
  init(p, kind) {
    p.mob = kind; p.maxWarmth = p.warmth = MOBS[kind].warmth;
    p.ms = { k: 'start', t: 0 };
    if (kind === 'knight') { p.cookie = K.cookie; p.ck = 0; this.go(p, 'guard'); p.brain.throwT = 1 + this.room.rand() * 2; p.brain.bumpT = 0; p.shieldUp = true; }
    if (kind === 'mole') { this.go(p, 'under'); p.under = true; p.thump = 0; }
    if (kind === 'bandit') this.go(p, 'sneak');
  }
  // what someone joining needs to know: how nibbled the cookie is (4 = gone), or whose hat he's carrying
  pub(p) { return p.mob === 'knight' ? { ck: p.ck } : p.mob === 'bandit' && p.hat ? { hv: p.hat } : null; }

  go(p, k) { p.ms.k = k; p.ms.t = 0; p.ms.did = false; }
  say(p, k, x) { this.room.broadcast({ t: 'mob', id: p.id, k, ...x }); }
  people() { const o = []; for (const q of this.room.players.values()) if (!q.bot && !q.imp && q.connected) o.push(q); return o; }

  // ---------------------------------------------------------------- the world's side, once a tick
  tick(dt) {
    if (!this.on) return;
    for (const q of this.people()) this.stomps(q);
    // someone whose hat is gone left, went down into a delve or got home to the village: it comes straight back
    for (const [vid, tid] of this.hats) {
      const v = this.room.players.get(vid), t = this.room.players.get(tid);
      if (!t || !v || !v.connected || v.m.y > POCKET_MIN_Y || Math.hypot(v.m.x, v.m.z) < H.village - 8) this.giveBack(t, vid, 'home');
    }
    this.director(dt);
  }

  // Jumping on a heap: you have to come down on it from a bit of a height. Sliding, rolling or sledding into it works too.
  stomps(q) {
    const air = q.anim === ANIM.air || !(q.flags & FLAG.grounded);
    if (air && !q.frozen) { q.airPk = Math.max(q.airPk ?? -1e9, q.m.y); return; }
    const drop = q.airPk === undefined ? 0 : q.airPk - q.m.y;
    q.airPk = undefined;
    const slid = q.anim === ANIM.slide || q.anim === ANIM.roll || q.anim === ANIM.sled;
    if (q.frozen || !(drop > M.stomp.drop || slid)) return;
    for (const p of this.room.players.values()) {
      if (p.mob !== 'mole' || !p.under || p.frozen || Math.abs(p.m.y - q.m.y) > 1.2) continue;
      if (flat(p.m, q.m) > (slid ? M.stomp.r - 0.25 : M.stomp.r)) continue;
      this.boop(p, q, slid ? 'slide' : 'stomp');
      if (!slid) this.room.knock(q, q.m.vx * 0.5, M.stomp.hop, q.m.vz * 0.5); // up you go again
      return;
    }
  }
  // popped out of the snow, seeing stars
  boop(p, by, how) {
    const R = this.room;
    p.under = false; p.thump = 0; p.lastHit = R.time; p.invuln = 0; this.go(p, 'dizzy');
    this.say(p, 'boop', { by: by ? by.id : null, h: how, x: r2(p.m.x), y: r2(p.m.y), z: r2(p.m.z) });
    if (by && !by.bot) { R.reward(by, { xp: 10, quiet: 1 }, 'Boop!'); R.questEvent(by, 'mob', { kind: 'mole' }); R.bountyEvent(by, 'moles'); }
  }

  // ---------------------------------------------------------------- hits
  hitBox(p) { return p.mob === 'mole' && p.under ? M.mound : MOBS[p.mob].hit; }
  behind(b, v) { const l = Math.hypot(b.vx, b.vz) || 1; return (b.vx * Math.sin(v.yaw) + b.vz * Math.cos(v.yaw)) / l > K.cone; }
  // extra damage: [crit kind, times] or null
  crit(b, v) {
    if (v.mob === 'knight' && v.ms.k !== 'imp' && this.behind(b, v)) return ['sneak', K.sneak];
    if (v.mob === 'mole' && v.ms.k === 'dizzy') return ['dizzy', M.dizzyMult];
    return null;
  }
  // A hit on one of them, before it counts. True = that's all it did (the cookie took it, or it thumped on the snow).
  // b is null for splashes, bonks and big rolling snowballs: those go round a cookie.
  onDamage(v, dmg, by, b, base) {
    const R = this.room;
    if (v.mob === 'knight' && v.shieldUp && b) {
      const l = Math.hypot(b.vx, b.vz) || 1, facing = -(b.vx * Math.sin(v.yaw) + b.vz * Math.cos(v.yaw)) / l;
      if (facing <= K.cone) return false;
      v.cookie -= dmg * (b.c >= 0.95 || b.knock > 0 || b.splash > 0 ? K.packed : 1); v.lastHit = R.time;
      const stage = v.cookie <= 0 ? 4 : Math.min(3, Math.floor((1 - v.cookie / K.cookie) * 4)), was = v.ck;
      v.ck = Math.max(was, stage);
      R.broadcast({ ...base, d: 0, f: 'cookie', ck: v.ck });
      if (v.ck >= 4) this.crumble(v, by);
      return true;
    }
    if (v.mob === 'mole' && v.under) {
      v.thump = (v.thump || 0) + dmg; v.lastHit = R.time;
      const out = !b || v.thump >= M.thump;
      R.broadcast({ ...base, d: 0, f: 'mound', y: r2(v.m.y + 0.45) });
      if (out) this.boop(v, by, 'thump');
      else if (v.ms.k === 'under') v.brain.stunT = 0.35; // (he stops for a moment: who's knocking?)
      return true;
    }
    if (v.mob === 'bandit') {
      if (v.hat) { this.giveBack(v, v.hat, 'hit', by); this.go(v, 'stumble'); }
      else if (v.ms.k !== 'stumble' && v.ms.k !== 'bolt') this.go(v, 'bolt');
    }
    return false;
  }
  // the cookie's gone: he sees stars, runs about in a panic, and after that he's just an imp with a pan on his head
  crumble(v, by) {
    const R = this.room;
    v.cookie = 0; v.ck = 4; v.shieldUp = false; v.brain.windup = 0; this.go(v, 'broke');
    this.say(v, 'broke', { by: by ? by.id : null });
    if (by && !by.bot) {
      by.warmth = Math.min(by.maxWarmth, by.warmth + K.crumbs); // warm crumbs all round
      this.say(v, 'crumbs', { by: by.id, wa: Math.round(by.warmth) });
      R.reward(by, { xp: 20, quiet: 1 }, 'Cookie crumbled!'); R.questEvent(by, 'mob', { kind: 'knight' }); R.bountyEvent(by, 'cookies');
    }
  }
  // frozen: what whoever did it gets
  frozen(v, by) {
    const R = this.room;
    if (v.hat) this.giveBack(v, v.hat, 'hit', by);
    if (v.mob === 'knight') {
      R.reward(by, { xp: 40 }, 'Froze a Cookie Knight'); R.questEvent(by, 'freezeImp', {}); R.bountyEvent(by, 'imps');
      if (v.ck < 4) { R.questEvent(by, 'mob', { kind: 'knight' }); R.bountyEvent(by, 'cookies'); } // (outfoxed, cookie and all)
    } else if (v.mob === 'mole') R.reward(by, { xp: 35 }, 'Froze a Snow Mole');
    else { R.reward(by, { xp: 80, coins: H.caughtCoins }, 'Caught the Hat Bandit!'); R.questEvent(by, 'mob', { kind: 'bandit' }); }
  }

  // ---------------------------------------------------------------- each one, every tick
  // (false: let the ordinary imp brain do it)
  tickMob(p, dt) {
    if (p.frozen) return false;
    p.ms.t += dt;
    return p.mob === 'knight' ? this.knight(p, dt) : p.mob === 'mole' ? this.mole(p, dt) : this.bandit(p, dt);
  }

  // walk towards a spot at v m/s, round whatever's in the way (v 0: stand)
  walk(p, gx, gz, v, dt) {
    const m = p.m, B = p.brain, st = CHARACTERS[p.char].stats;
    let dx = gx - m.x, dz = gz - m.z; const d = Math.hypot(dx, dz);
    if (v <= 0 || d < 0.25) { dx = 0; dz = 0; } else { dx /= d; dz /= d; }
    let jump = false;
    if (dx || dz) {
      [dx, dz] = steerClear(this.room, m, B, dx, dz, dt);
      B.stuckT += dt;
      if (B.stuckT > 0.9) { if (Math.hypot(m.x - B.lastX, m.z - B.lastZ) < v * 0.25) { jump = !p.under; B.side = -B.side; B.stuckN = (B.stuckN || 0) + 1; } else B.stuckN = 0; B.stuckT = 0; B.lastX = m.x; B.lastZ = m.z; }
    }
    const mods = { speed: v / BASE_SPEED, jump: st.jump, iceGrip: 1, slowed: p.eff.slow > 0, mult: 1, impulse: p.under ? null : B.impulse };
    moveCharacter(m, { mx: dx, mz: dz, jump }, dt, this.room.world, mods);
    B.impulse = p.under ? null : mods.impulse;
    return d;
  }
  turn(p, want, rate, dt) { const d = wrap(want - p.yaw); p.yaw = wrap(p.yaw + Math.max(-rate * dt, Math.min(rate * dt, d))); return Math.abs(d); }
  faceWay(p, rate, dt) { if (Math.hypot(p.m.vx, p.m.vz) > 0.5) this.turn(p, Math.atan2(p.m.vx, p.m.vz), rate, dt); }
  pose(p, anim) {
    const m = p.m, sp = Math.hypot(m.vx, m.vz);
    p.anim = anim !== undefined ? anim : !m.grounded ? ANIM.air : sp > 7.5 ? ANIM.run : sp > 0.6 ? ANIM.walk : ANIM.idle;
    p.flags = (m.grounded || p.under ? FLAG.grounded : 0) | (p.shieldUp ? FLAG.block : 0) | (p.brain.windup > 0 ? FLAG.charging : 0);
  }
  mind(p, dt) { const B = p.brain; B.thinkT -= dt; if (B.thinkT <= 0) { think(this.room, p, B); B.thinkT = 0.4 + B.rand() * 0.25; } const t = B.target ? this.room.players.get(B.target) : null; if (t) B.seenT += dt; return t && !t.frozen ? t : null; }

  // a snowball at someone, with the same aim (and the same gentleness with beginners) as any bot
  toss(p, t, opt = {}) {
    const R = this.room, m = p.m, B = p.brain, L = t.bot ? 0.9 : lvl(R), td = flat(t.m, m);
    const bs = ballStats(p.char, 'snowball', 0), sp = bs.maxSpeed * (opt.sp || 0.9);
    const o = [m.x + Math.sin(p.yaw + 0.5) * 0.4, m.y + 1.15, m.z + Math.cos(p.yaw + 0.5) * 0.4];
    const lead = B.skill * 0.8 * (0.3 + 0.7 * L) * (td / (sp * 0.9)), err = (1.15 - B.skill) * (0.6 + td * 0.06) * (2.6 - 1.6 * L);
    const v = ballistic(o[0], o[1], o[2], t.m.x + t.m.vx * lead + (B.rand() - 0.5) * 2 * err, t.m.y + (t.flags & FLAG.crouch ? 0.55 : 0.9) + (B.rand() - 0.5) * err * 0.6, t.m.z + t.m.vz * lead + (B.rand() - 0.5) * 2 * err, sp, bs.g);
    if (!v) return false;
    p.ammo.snowball = LAUNCHERS.snowball.clip;
    if (opt.fan) p.eff.triple = 1;
    R.doThrow(p, 'snowball', o, v, 0, ++p.seq);
    p.eff.triple = 0;
    return true;
  }

  // ---- the Cookie Knight ----
  knight(p, dt) {
    const R = this.room, m = p.m, B = p.brain, S = p.ms;
    if (S.k === 'imp') return false;
    if (S.k === 'broke') {
      if (S.t < K.dizzy) { this.walk(p, 0, 0, 0, dt); this.pose(p, ANIM.dizzy); return true; }
      if (S.t < K.dizzy + K.panic) { this.runAway(p, K.run, dt); this.faceWay(p, 9, dt); this.pose(p, ANIM.panic); return true; }
      this.go(p, 'imp'); B.thinkT = 0; B.throwT = 1;
      return false;
    }
    const t = this.mind(p, dt), d = t ? flat(t.m, m) : 99;
    const dir = t ? Math.atan2(t.m.x - m.x, t.m.z - m.z) : 0, off = t ? Math.abs(wrap(dir - p.yaw)) : 9;
    B.throwT -= dt; B.bumpT -= dt;
    p.shieldUp = S.k === 'guard' || S.k === 'bumpw' || S.k === 'bump';
    B.windup = 0;
    if (S.k === 'guard') {
      if (t) {
        this.turn(p, dir, K.turn, dt); // he turns slowly: that's how you get round him
        this.walk(p, t.m.x, t.m.z, d > 9 ? K.walk : d > K.near ? K.creep : 0, dt);
        if (R.state === 'playing') {
          if (d < K.bump.reach && off < 0.9 && B.bumpT <= 0 && Math.abs(t.m.y - m.y) < 1) { this.go(p, 'bumpw'); this.say(p, 'bumpw'); }
          else if (B.throwT <= 0 && d < K.range && d > 2.4 && off < 0.5 && B.seenT > 0.8) this.go(p, 'wind');
        }
      } else {
        if (B.goal) this.walk(p, B.goal[0], B.goal[1], K.creep, dt); else this.walk(p, 0, 0, 0, dt);
        this.faceWay(p, 2.5, dt);
      }
    } else if (S.k === 'wind') { // cookie down, arm back: now!
      B.windup = 1; this.walk(p, 0, 0, 0, dt); if (t) this.turn(p, dir, K.turn, dt);
      if (S.t > K.wind) { if (t && off < 0.8) this.toss(p, t); this.go(p, 'after'); B.throwT = this.span(K.throwEvery); }
    } else if (S.k === 'after') { this.walk(p, 0, 0, 0, dt); if (S.t > K.after) this.go(p, 'guard'); }
    else if (S.k === 'bumpw') { this.walk(p, 0, 0, 0, dt); if (t) this.turn(p, dir, K.turn * 0.6, dt); if (S.t > K.bump.wind) { this.go(p, 'bump'); this.say(p, 'bump'); } }
    else if (S.k === 'bump') {
      const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
      this.walk(p, m.x + fx * 4, m.z + fz * 4, 7.5, dt);
      if (!S.did) for (const q of R.players.values()) {
        if (q === p || q.frozen || q.imp || !R.canHurt(p.team, true, q)) continue;
        const dx = q.m.x - m.x, dz = q.m.z - m.z, l = Math.hypot(dx, dz) || 1;
        if (l > 1.75 || Math.abs(q.m.y - m.y) > 1 || (dx * fx + dz * fz) / l < 0.35) continue;
        S.did = true;
        if (q.dodgeT > 0) { R.broadcast({ t: 'hit', id: q.id, by: p.id, b: null, d: 0, f: 'dodge', x: r2(q.m.x), y: r2(q.m.y + 1), z: r2(q.m.z) }); continue; }
        R.damage(q, K.bump.dmg, p.id, null, { x: q.m.x, y: q.m.y + 0.9, z: q.m.z });
        if (!q.frozen) R.knock(q, fx * K.bump.push * (q.blocking ? 0.4 : 1), 3.5, fz * K.bump.push * (q.blocking ? 0.4 : 1));
      }
      if (S.t > K.bump.go) { this.go(p, 'after'); S.t = K.after - K.bump.after; B.bumpT = K.bump.cd; }
    }
    this.pose(p, S.k === 'bumpw' || S.k === 'bump' ? ANIM.bump : undefined);
    return true;
  }

  // ---- the Snow Mole ----
  mole(p, dt) {
    const R = this.room, m = p.m, B = p.brain, S = p.ms;
    const t = this.mind(p, dt), d = t ? flat(t.m, m) : 99;
    p.thump = Math.max(0, (p.thump || 0) - dt * 9);
    B.windup = 0;
    if (S.k === 'under') {
      p.under = true;
      B.stunT = (B.stunT || 0) - dt; S.re = (S.re || 0) - dt;
      if (B.stunT > 0) this.walk(p, 0, 0, 0, dt);
      else if (t) {
        // round to somewhere in front of you, a few steps off
        if (!S.at || S.re <= 0 || B.stuckN > 1) {
          const a = Math.atan2(m.x - t.m.x, m.z - t.m.z) + (B.rand() - 0.5) * (B.stuckN > 1 ? 5 : 1.9), rr = this.span(M.spot);
          let x = t.m.x + Math.sin(a) * rr, z = t.m.z + Math.cos(a) * rr;
          const hx = x - p.home.x, hz = z - p.home.z, hl = Math.hypot(hx, hz), mx = p.home.r + 8;
          if (hl > mx) { x = p.home.x + (hx / hl) * mx; z = p.home.z + (hz / hl) * mx; }
          S.at = [x, z]; S.re = 1.1 + B.rand() * 0.8; B.stuckN = 0;
        }
        const g = this.walk(p, S.at[0], S.at[1], M.dig, dt);
        const good = d > 2.8 && d < 11 && R.state === 'playing';
        if (S.t > M.under[0] && good && (g < 1.1 || S.t > M.under[1])) this.rise(p);
      } else if (B.goal) this.walk(p, B.goal[0], B.goal[1], M.stroll, dt);
      else this.walk(p, 0, 0, 0, dt);
      this.faceWay(p, 8, dt);
    } else {
      this.walk(p, 0, 0, 0, dt);
      if (t && S.k !== 'dizzy' && S.k !== 'dive') this.turn(p, Math.atan2(t.m.x - m.x, t.m.z - m.z), 5, dt);
      if (S.k === 'rise') { p.under = true; if (S.t > M.rise) { p.under = false; this.go(p, 'up'); this.say(p, 'up'); } }
      else if (S.k === 'up') {
        if (!S.did && S.t > M.aim) B.windup = 1;
        if (!S.did && S.t > M.shoot) { S.did = true; B.windup = 0; if (t && d < M.range) this.toss(p, t, { fan: true, sp: 0.75 }); }
        if (S.t > M.up || (!t && S.t > 1.2)) this.dive(p);
      } else if (S.k === 'dizzy') { if (S.t > M.dizzy) this.dive(p); }
      else if (S.k === 'dive' && S.t > M.dive) { this.go(p, 'under'); S.at = null; }
    }
    this.pose(p, S.k === 'up' ? ANIM.up : S.k === 'dizzy' ? ANIM.dizzy : ANIM.under);
    return true;
  }
  rise(p) { this.go(p, 'rise'); this.say(p, 'rise'); }
  dive(p) { p.under = true; p.thump = 0; this.go(p, 'dive'); this.say(p, 'dive'); }

  // ---- the Hat Bandit ----
  // When someone has been out in the wilds for a while, he comes to see about their hat. One at a time in the whole world.
  director(dt) {
    if (!this.thief) return;
    const R = this.room, people = this.people();
    if (!people.length) return;
    for (const q of people) { q.metT ??= R.time; q.outT = this.outdoors(q) ? (q.outT || 0) + dt : 0; }
    for (const p of R.players.values()) if (p.mob === 'bandit') return;
    this.thiefT -= dt;
    if (this.thiefT > 0) return;
    this.thiefT = H.retry;
    const ok = people.filter((q) => !q.race && q.outT > 14 && R.time - q.lastHit > 6 && !q.frozen && q.warmth > q.maxWarmth * 0.45 && this.settled(q) && !(q.anim === ANIM.sled || q.anim === ANIM.zip));
    if (ok.length && this.callBandit(ok[Math.floor(R.rand() * ok.length)])) this.thiefT = this.span(H.again);
  }
  outdoors(q) {
    if (q.m.y > POCKET_MIN_Y || Math.hypot(q.m.x, q.m.z) < H.village + 4) return false;
    for (const n of this.room.L.interiors) if (Math.hypot(n.x - q.m.x, n.z - q.m.z) < Math.max(n.hw || 5, n.hd || 5) + 2) return false;
    return Math.abs(q.m.y - this.room.T.heightAt(q.m.x, q.m.z)) < 2.5; // (not up on a roof or a wall-walk)
  }
  // brand new players get to find their feet first
  settled(q) { const w = q.quests && q.quests.welcome; return !!(w && w.done) || this.room.time - (q.metT ?? this.room.time) > 240; }

  // he turns up somewhere behind them, out of the way (returns him, or null if there's nowhere good)
  callBandit(q) {
    const R = this.room, T = R.T;
    for (let i = 0; i < 26; i++) {
      const a = q.yaw + Math.PI + (R.rand() - 0.5) * (1.6 + i * 0.12), d = this.span(H.from), x = q.m.x + Math.sin(a) * d, z = q.m.z + Math.cos(a) * d;
      if (Math.abs(x) > H.edge || Math.abs(z) > H.edge || Math.hypot(x, z) < H.village + 2 || !this.footing(x, z)) continue;
      if (Math.abs(T.heightAt(x, z) - q.m.y) > 7) continue;
      const p = R.addImp({ x, z, r: 0.01, once: true }, false, 'bandit');
      p.mark = q.id; p.invuln = 0; p.life = 0; p.yaw = Math.atan2(q.m.x - x, q.m.z - z);
      return p;
    }
    return null;
  }
  // somewhere to stand: snow or a path, nothing in the way, not a cliff
  footing(x, z) {
    const R = this.room, T = R.T, h = T.heightAt(x, z), s = T.surfaceAt(x, z);
    if (s === 'ice' || s === 'water') return false;
    if (Math.abs(T.heightAt(x + 1, z) - h) > 0.8 || Math.abs(T.heightAt(x, z + 1) - h) > 0.8) return false;
    for (const c of R.world.query(x, z, 1.1, Q)) if (!c.roof && c.y1 > h + 0.3 && c.y0 < h + 2) return false;
    return true;
  }
  bandit(p, dt) {
    const R = this.room, m = p.m, B = p.brain, S = p.ms;
    p.life += dt; p.shieldUp = false; B.windup = 0;
    const v = R.players.get(p.mark), vOk = v && v.connected && !v.frozen && v.m.y < POCKET_MIN_Y && Math.hypot(v.m.x, v.m.z) > H.village - 4;
    const d = v ? flat(v.m, m) : 99;
    if (S.k === 'sneak' || S.k === 'statue' || S.k === 'dash') {
      if (!vOk || p.life > H.patience || (d > 55 && p.life > 5)) { this.gone(p); return true; }
      const looks = d < 17 && ((m.x - v.m.x) * Math.sin(v.yaw) + (m.z - v.m.z) * Math.cos(v.yaw)) / (d || 1) > 0.5;
      const dir = Math.atan2(v.m.x - m.x, v.m.z - m.z), vs = Math.hypot(v.m.vx, v.m.vz);
      if (S.k === 'statue') { // "just a bush. Nothing to see here."
        this.walk(p, 0, 0, 0, dt); this.turn(p, dir, 6, dt); this.pose(p, ANIM.statue);
        p.seenT = (p.seenT || 0) + dt;
        if (!looks && S.t > 0.7) this.go(p, 'sneak');
        else if (p.seenT > H.statue || d < 3.2) { this.go(p, 'dash'); this.say(p, 'dash'); }
        return true;
      }
      if (S.k === 'sneak' && looks && d < 14 && d > 3.2 && S.t > 0.5) { this.go(p, 'statue'); this.say(p, 'statue'); this.pose(p, ANIM.statue); return true; }
      const dash = S.k === 'dash', sp = dash ? H.dash : d > 11 ? H.trot : Math.max(H.sneak, Math.min(H.trot, vs + 1.4));
      this.walk(p, v.m.x, v.m.z, sp, dt); this.faceWay(p, 10, dt);
      if (B.stuckN > 3) { this.gone(p); return true; }
      if (d < H.grab && Math.abs(v.m.y - m.y) < 1.3 && R.state === 'playing') this.snatch(p, v);
      else if (dash && S.t > 5) { p.seenT = 0; this.go(p, 'sneak'); }
      if (S.k === 'sneak' || S.k === 'dash') this.pose(p, dash || sp > 5 ? undefined : ANIM.tiptoe);
      return true;
    }
    // off he goes: with the hat (flee, stopping now and then to show it off) or without (bolt)
    const near = this.nearest(p);
    if (S.k === 'flee') {
      if (!vOk || p.life - p.tookAt > H.chase || near.d > 48) { this.gone(p); return true; }
      S.next = S.next ?? this.span(H.tauntEvery);
      if (S.t > S.next && near.d > 5.5 && m.grounded) { this.go(p, 'taunt'); S.next = undefined; this.say(p, 'taunt'); }
      else { this.runAway(p, H.flee, dt); this.faceWay(p, 10, dt); this.pose(p); }
    } else if (S.k === 'taunt') {
      this.walk(p, 0, 0, 0, dt); if (near.q) this.turn(p, Math.atan2(near.q.m.x - m.x, near.q.m.z - m.z), 9, dt);
      this.pose(p, ANIM.taunt);
      if (S.t > H.taunt || near.d < 3) this.go(p, 'flee');
    } else if (S.k === 'stumble') {
      this.walk(p, 0, 0, 0, dt); this.pose(p, ANIM.dizzy);
      if (S.t > H.stumble) this.go(p, 'bolt');
    } else {
      this.runAway(p, H.bolt, dt); this.faceWay(p, 10, dt); this.pose(p, ANIM.panic);
      if (S.t > 6 || near.d > 40) this.gone(p);
    }
    return true;
  }
  nearest(p) { let q = null, d = 99; for (const o of this.people()) { if (o.frozen || o.m.y > POCKET_MIN_Y) continue; const k = flat(o.m, p.m); if (k < d) { d = k; q = o; } } return { q, d }; }

  snatch(p, v) {
    if (v.dodgeT > 0) return;
    if (v.blocking) { this.say(p, 'nope', { v: v.id }); p.brain.impulse = [Math.sin(v.yaw) * 6, 3.5, Math.cos(v.yaw) * 6]; this.go(p, 'stumble'); return; } // hands up: he bounces off your mittens
    p.hat = v.id; p.tookAt = p.life; this.hats.set(v.id, p.id);
    this.say(p, 'snatch', { v: v.id });
    p.brain.impulse = [-Math.sin(p.yaw) * 4, 4.2, -Math.cos(p.yaw) * 4]; // hup!
    this.go(p, 'flee'); p.ms.next = 2.6;
  }
  // the hat goes home. why: 'hit' (somebody knocked it off him), 'gone' (he got away and dropped it), 'home'
  giveBack(p, vid, why, by) {
    const R = this.room, v = R.players.get(vid);
    this.hats.delete(vid);
    if (p) { p.hat = null; if (p.ms && (p.ms.k === 'flee' || p.ms.k === 'taunt')) this.go(p, 'bolt'); }
    R.broadcast({ t: 'mob', id: p ? p.id : null, k: 'hatback', v: vid, w: why, by: by ? by.id : null });
    if (why !== 'hit' || !by || by.bot) return;
    R.reward(by, { xp: H.xp, coins: H.coins }, by === v ? 'Got your hat back!' : 'Got ' + (v ? v.name : 'a friend') + "'s hat back!");
    if (v && by !== v && !v.bot) R.reward(v, { xp: 20 }, by.name + ' saved your hat!');
  }
  // away under a snowbank
  gone(p) {
    if (p.hat) this.giveBack(p, p.hat, 'gone');
    this.say(p, 'gone', { x: r2(p.m.x), y: r2(p.m.y), z: r2(p.m.z) });
    this.room.players.delete(p.id);
    this.room.broadcast({ t: 'pl', id: p.id });
  }

  // Running away from everyone close by: look round for the best way to go a few times a second.
  runAway(p, v, dt) {
    const R = this.room, m = p.m, S = p.ms;
    S.rt = (S.rt || 0) - dt;
    if (!S.run || S.rt <= 0 || p.brain.stuckN > 0) {
      S.rt = 0.3; p.brain.stuckN = 0;
      const from = this.people().filter((q) => !q.frozen && Math.abs(q.m.y - m.y) < 12 && flat(q.m, m) < 32);
      const home = p.mob === 'knight' ? p.home : null, h0 = m.y;
      let best = -1e9, bx = 0, bz = 1;
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * TAU + 0.2, ux = Math.sin(a), uz = Math.cos(a), x = m.x + ux * 7, z = m.z + uz * 7;
        let s = S.run ? 0.45 * (ux * S.run[0] + uz * S.run[1]) : 0;
        for (const q of from) { const dx = m.x - q.m.x, dz = m.z - q.m.z, l = Math.hypot(dx, dz) || 1; s += ((ux * dx + uz * dz) / l) * (1.4 / (1 + l * 0.06)); }
        if (Math.abs(x) > H.edge || Math.abs(z) > H.edge) s -= 4;
        if (Math.hypot(x, z) < H.village) s -= 3;
        if (home) { const o = Math.hypot(x - home.x, z - home.z) - home.r; if (o > 0) s -= o * 0.4; }
        if (R.T.surfaceAt(x, z) === 'ice') s -= 0.6;
        if (m.y < POCKET_MIN_Y) { const dh = R.T.heightAt(x, z) - h0; if (dh > 3.5) s -= 2; else if (dh < -5) s -= 1; }
        if (blocked(R, m, ux, uz)) s -= 1.7;
        if (s > best) { best = s; bx = ux; bz = uz; }
      }
      S.run = [bx, bz];
    }
    this.walk(p, m.x + S.run[0] * 6, m.z + S.run[1] * 6, v, dt);
  }
}
