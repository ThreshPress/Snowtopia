// Snow hockey at Waddle Gardens (v0.49): the Room's side. Three skaters and a goalie each. Walk up to a team's bench to
// play for them: you take one of their penguins' places (family can play together, or against each other), and everybody
// else out there is a penguin of the Waddle Gang. Nothing here ever freezes anybody.
//
// The one idea: with the puck, a throw is a shot. Without it, a throw is what it always is, so bowl the penguin who's got
// it over with a snowball and the puck comes loose. The Room decides who has the puck, who takes it, what's saved and
// what's a goal; you skate yourself, and it only checks you're on the rink.
//   out: hk  { k: 'game' (who's playing) | 'face' | 'drop' | 'take' | 'shot' | 'save' | 'down' | 'post' | 'goal' | 'gold' | 'over' | 'off' }
//        hks (ten times a second, to whoever's near: the puck, the penguins, the goalies)
import { RINK, GOAL, PUCK, HOCKEY as H, TEAMS, BENCH, towards, spotOf, worth, boards, stepPuck, atStick, aimShot } from '../world/hockey.js';
import { ICE_Y } from '../world/aurora.js';
import { segPointDist } from './Explore.js';
import { PLAYED } from './Falls.js';

const r2 = (v) => Math.round(v * 100) / 100, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), hyp = Math.hypot;
const TEN = 0.1;

export class Hockey {
  constructor(room) { this.room = room; this.on = room.mode.id === 'freeRoam'; this.g = null; this.sendT = 0; this.rand = room.rand ? () => room.rand() : Math.random; }
  // what somebody who's just arrived needs to know
  pub() { return this.on && this.g ? this.told() : null; }
  told() { const g = this.g; return { k: g.k, s: g.score, l: r2(g.left), pt: r2(g.t), gold: g.gold ? 1 : 0, who: g.men.map((m) => m.id || 0) }; }
  near(p) { return p.connected && !p.bot && p.m && hyp(p.m.x - RINK.x, p.m.z - RINK.z) < 85 && p.m.y < 900; }
  tell(m) { for (const p of this.room.players.values()) if (this.near(p) || p.hk) this.room.send(p.id, { ...m, t: 'hk' }); }
  people() { return this.g ? this.g.men.filter((m) => m.id) : []; }

  message(p, m) {
    if (!this.on || p.bot || typeof m.a !== 'string') return;
    if (m.a === 'join') this.join(p, TEAMS.indexOf(m.team), m.w);
    else if (m.a === 'leave') this.leave(p);
    else if (m.a === 'shoot') this.shoot(p, +m.y);
    else if (m.a === 'again') { if (p.hk && this.g && this.g.k === 'over') this.g.again = true; }
  }

  // ---------------------------------------------------------------- coming and going
  start() {
    const g = this.g = { k: 'join', t: H.join, left: H.time, score: [0, 0], gold: false, puck: { x: RINK.x, z: RINK.z, vx: 0, vz: 0, r: PUCK.r0 }, who: -1, last: -1, prev: -1, shotBy: -1, men: [], keep: [], drop: 0, saves: [0, 0], again: false, lv: 0, extra: 0, heard: new Set() };
    for (let k = 0; k < 6; k++) { const team = k % 2, i = k >> 1, [x, z] = spotOf(team, i); g.men.push({ k, team, i, id: null, x, z, vx: 0, vz: 0, yaw: towards(team) * Math.PI / 2, down: 0, safe: 0, cd: 0, held: 0, by: 0, goals: 0, aim: null, think: 0 }); }
    for (let team = 0; team < 2; team++) g.keep.push({ team, x: RINK.x - towards(team) * (RINK.hw - 1.0), z: RINK.z, v: 0, down: 0, hold: 0 });
  }
  join(p, team, wins) {
    const R = this.room; if (team < 0 || p.hk || p.race || p.frozen || p.carrying || !p.m) return; const B = BENCH[TEAMS[team]]; if (hyp(p.m.x - B.x, p.m.z - B.z) > 7 || p.m.y > 3) return;
    if (!this.g) this.start(); const g = this.g; if (g.k === 'over') return;
    const m = g.men.find((q) => q.team === team && !q.id); if (!m) { R.send(p.id, { t: 'hk', k: 'full', team }); return; } // (three of you on that side already)
    m.id = p.id; m.goals = 0; p.hk = { k: m.k, team }; p.invuln = Math.max(p.invuln || 0, 2); g.lv = Math.max(g.lv, clamp(wins | 0, 0, 12) / 3); if (g.who === m.k) this.loose(0, 0);
    const [x, z] = spotOf(team, m.i); R.teleport(p, x, ICE_Y, z, towards(team) * Math.PI / 2); m.x = x; m.z = z;
    if (this.people().length === 1) { g.k = 'join'; g.t = H.join; } this.tell({ ...this.told(), k: 'game', st: g.k, new: p.id });
    if (g.k === 'join' && g.t < 3) g.t = 3;
  }
  leave(p) {
    const g = this.g, was = p.hk; p.hk = null; if (!g || !was) return; const m = g.men[was.k];
    if (m && m.id === p.id) { m.id = null; m.x = clamp(p.m.x, RINK.x - RINK.hw + 1, RINK.x + RINK.hw - 1); m.z = clamp(p.m.z, RINK.z - RINK.hd + 1, RINK.z + RINK.hd - 1); m.vx = m.vz = 0; m.down = 0; }
    this.room.send(p.id, { t: 'hk', k: 'off' }); if (!this.people().length) this.stop(); else this.tell({ ...this.told(), k: 'game', st: g.k });
  }
  stop() { this.g = null; for (const p of this.room.players.values()) if (p.hk) p.hk = null; this.tell({ k: 'off' }); }
  // somebody's own skating: anywhere on the rink's fine
  allowed(x, z) { return Math.abs(x - RINK.x) < RINK.hw + 1.4 && Math.abs(z - RINK.z) < RINK.hd + 1.4; }

  // ---------------------------------------------------------------- the puck
  at(m) { return atStick(m.x, m.z, m.yaw, this.g.puck.r); }
  loose(vx, vz) { const g = this.g; if (g.who >= 0) g.men[g.who].cd = 0.5; g.who = -1; g.puck.vx = vx; g.puck.vz = vz; }
  take(m) { const g = this.g; if (g.who === m.k) return; g.prev = g.last; g.who = m.k; g.last = m.k; m.safe = m.id ? 0.9 : 0.8; m.held = 0; m.think = 0.25; for (const o of g.men) o.by = 0; this.tell({ k: 'take', m: m.k }); }
  shoot(p, yaw) { const g = this.g; if (!p.hk || !g || g.k !== 'play' || g.who !== p.hk.k || !Number.isFinite(yaw)) return; const m = g.men[g.who]; m.yaw = yaw; this.shot(m, yaw, 0); }
  shot(m, yaw, miss) {
    const g = this.g, mates = g.men.filter((q) => q.team === m.team && q !== m && !q.down), S = aimShot(m.x, m.z, yaw, m.team, mates), a = S.a + miss, P = g.puck; [P.x, P.z] = this.at(m);
    // (a big puck's a heavy one)
    const v = S.v * (1.08 - (P.r - PUCK.r0) * 0.45); this.loose(Math.sin(a) * v, Math.cos(a) * v); m.cd = 0.45; g.shotBy = m.k; g.shotAt = this.room.time; this.tell({ k: 'shot', m: m.k, a: r2(a), v: r2(v), p: S.pass >= 0 ? 1 : 0 });
  }

  // ---------------------------------------------------------------- twenty times a second
  tick(dt) {
    const g = this.g; if (!g) return; const R = this.room;
    for (const m of this.people()) { // (where the people are comes from them)
      const p = R.players.get(m.id); if (!p || !p.connected || !p.hk || p.race || p.m.y > 40 || !this.allowed(p.m.x, p.m.z)) { if (p) this.leave(p); else { m.id = null; if (!this.people().length) { this.stop(); return; } } if (!this.g) return; continue; }
      m.x = p.m.x; m.z = p.m.z; m.vx = p.m.vx; m.vz = p.m.vz; m.yaw = p.yaw; p.invuln = Math.max(p.invuln || 0, 1); }
    g.t -= dt;
    if (g.k === 'join') { this.skate(dt, false); if (g.t <= 0) this.face(); }
    else if (g.k === 'face') { this.skate(dt, false); if (g.t <= 0) { g.k = 'play'; g.t = 0; this.tell({ k: 'drop' }); } }
    else if (g.k === 'play') this.play(dt);
    else if (g.k === 'goal') { this.skate(dt, false); if (g.t <= (g.fin ? 1.4 : 0)) { if (g.fin) this.over(); else this.face(); } }
    else if (g.k === 'over') { this.skate(dt, false); if (g.again) this.rematch(); else if (g.t <= 0) { this.stop(); return; } }
    if (!this.g) return; this.sendT -= dt; if (this.sendT <= 0) { this.sendT += TEN; this.snap(); }
  }
  face() { const g = this.g; g.k = 'face'; g.t = H.face; Object.assign(g.puck, { x: RINK.x, z: RINK.z, vx: 0, vz: 0, r: g.gold ? PUCK.big + 0.02 : PUCK.r0 }); g.who = g.last = g.prev = g.shotBy = -1; this.tell({ k: 'face', s: g.score, l: r2(g.left), gold: g.gold ? 1 : 0 }); }
  rematch() { const g = this.g; g.score = [0, 0]; g.left = H.time; g.gold = false; g.extra = 0; g.again = false; g.fin = false; const us = this.people(); if (us.length) g.lv = clamp(g.lv + (us.some((m) => m.team === this.won) ? 0.5 : -0.5), 0, 4); g.saves = [0, 0]; for (const m of g.men) m.goals = 0; this.tell({ ...this.told(), k: 'game', st: 'face' }); this.face(); }

  play(dt) {
    const g = this.g, P = g.puck; if (!g.gold) g.left -= dt; else { const was = g.extra; g.extra += dt; if (was < H.puff && g.extra >= H.puff) this.tell({ k: 'puffed' }); } // (it can't go on for ever: the goalies get out of breath)
    if (g.left <= 0 && !g.gold) { g.left = 0; if (g.score[0] !== g.score[1]) { this.over(); return; } g.gold = true; P.r = Math.max(P.r, PUCK.big + 0.02); this.tell({ k: 'gold' }); }
    this.skate(dt, true);
    if (g.who >= 0) {
      const m = g.men[g.who]; m.held += dt; const [x, z] = this.at(m), was = P.x; P.vx = (x - P.x) / dt; P.vz = (z - P.z) / dt; P.x = x; P.z = z; P.r = Math.min(PUCK.r1, P.r + hyp(m.vx, m.vz) * dt * PUCK.grow); void was;
      // skated right in with it
      if (Math.abs(P.x - RINK.x) > RINK.hw - 0.05 && Math.abs(P.z - RINK.z) < GOAL.w / 2 - 0.1) { this.goal(P.x < RINK.x ? 0 : 1); return; }
      const c = { x: P.x, z: P.z, vx: 0, vz: 0 }; boards(c, P.r * 0.9, 0, true); P.x = c.x; P.z = c.z;
      this.steal(m, dt);
    } else {
      const s = stepPuck(P, dt); if (s.goal !== null) { this.goal(s.goal); return; } if (s.hit > 5) this.tell({ k: 'post', x: r2(P.x), z: r2(P.z), v: r2(s.hit) });
      this.pick(dt);
    }
    if (g.k === 'play') this.goalies(dt);
  }
  // a loose puck: whoever's stick is on it first
  pick(dt) {
    const g = this.g, P = g.puck; let best = null, bd = 9;
    for (const m of g.men) { m.cd -= dt; if (m.cd > 0 || m.down > 0) continue; const [x, z] = this.at(m), d = Math.min(hyp(x - P.x, z - P.z), hyp(m.x - P.x, m.z - P.z) - 0.15) - (m.id ? 0.4 : 0), reach = H.reach * (hyp(P.vx, P.vz) > 17 && !m.id ? 0.62 : 1); if (d < reach && d < bd) { bd = d; best = m; } }
    if (best) this.take(best);
  }
  // somebody on the other side gets a stick in: people at once, penguins after a moment right beside it
  steal(m, dt) {
    const g = this.g, P = g.puck; m.safe -= dt; if (m.safe > 0) return;
    for (const o of g.men) { if (o.team === m.team || o.down > 0) continue; const d = Math.min(hyp(o.x - P.x, o.z - P.z), hyp(this.at(o)[0] - P.x, this.at(o)[1] - P.z)); if (d > (o.id ? 1.25 : H.steal)) { o.by = Math.max(0, o.by - dt); continue; } o.by += dt; if (o.by > (o.id ? 0.22 : this.level(o.team).steal)) { m.cd = 0.7; this.take(o); this.tell({ k: 'nick', m: o.k, o: m.k }); return; } }
  }
  goalies(dt) {
    const g = this.g, P = g.puck;
    for (const K of g.keep) {
      const L = this.level(K.team), d = towards(K.team); K.down = Math.max(0, K.down - dt); if (K.down > 0) { K.v = 0; continue; }
      const mine = d > 0 ? P.x < RINK.x + 6 : P.x > RINK.x - 6, lim = GOAL.w / 2 - 0.62, tired = 1 - 0.7 * clamp((g.extra - H.puff) / 30, 0, 1), want = clamp((mine ? (P.z - RINK.z) * (0.55 + 0.4 * clamp(1 - Math.abs(P.x - K.x) / 16, 0, 1)) + P.vz * (0.05 + (L.read || 0)) : 0), -lim, lim), rush = g.who >= 0 && g.men[g.who].team !== K.team && hyp(P.x - K.x, P.z - K.z) < 5, quick = L.keep * (rush ? 1.75 : 1) * tired, dz = (rush ? clamp(P.z - RINK.z, -lim, lim) : want) - (K.z - RINK.z), v = clamp(dz * 6, -quick, quick); // (somebody skating right at him gets his full attention: shoot from further out)
      K.v += clamp(v - K.v, -26 * dt, 26 * dt); K.z += K.v * dt;
      const px = P.x - K.x, pz = P.z - K.z, dd = hyp(px, pz), reach = 0.66 + P.r * 0.55 + (L.read || 0) + (rush ? 0.32 : 0) - (1 - tired) * 0.3; if (dd > reach) continue;
      if (g.who >= 0) { const m = g.men[g.who]; if (m.team === K.team) continue; m.cd = 0.8; }
      else if (P.vx * d > 0 && hyp(P.vx, P.vz) > 3) continue; // (already on its way out)
      // saved! and out it goes to the side it came from, more or less
      const sp = hyp(P.vx, P.vz), side = Math.abs(pz) > 0.12 ? Math.sign(pz) : (this.rand() < 0.5 ? -1 : 1), a = 0.5 + this.rand() * 0.55, v2 = 7 + this.rand() * 4; P.x = K.x + d * reach; this.loose(d * Math.cos(a) * v2, side * Math.sin(a) * v2); if (sp > 7) { g.saves[K.team]++; this.tell({ k: 'save', g: K.team, m: g.shotBy }); } for (const m of g.men) if (m.team !== K.team) m.cd = Math.max(m.cd, 0.28);
    }
  }
  goal(net) { // (net: whose goal it's in)
    const g = this.g, P = g.puck, team = 1 - net, n = worth(P.r), by = g.who >= 0 && g.men[g.who].team === team ? g.who : g.last >= 0 && g.men[g.last].team === team ? g.last : g.prev >= 0 && g.men[g.prev].team === team ? g.prev : -1, own = by < 0; g.score[team] += n; g.who = -1;
    const m = by >= 0 ? g.men[by] : null; if (m) m.goals++; const as = m && g.prev >= 0 && g.prev !== by && g.men[g.prev].team === team ? g.prev : -1;
    const p = m && m.id ? this.room.players.get(m.id) : null; g.k = 'goal'; g.t = H.party; this.tell({ k: 'goal', team, by, as, own: own ? 1 : 0, n, s: g.score, x: r2(P.x), z: r2(P.z), r: r2(P.r), h: m && m.id ? m.goals : 0 });
    if (p) { this.room.reward(p, { xp: 12 * n, coins: 2 * n, quiet: true }, 'Goal!'); this.room.questEvent(p, 'goal', {}); } P.vx = P.vz = 0;
    g.fin = g.score[team] >= H.goals || g.gold;
  }
  over() {
    const g = this.g, R = this.room, win = g.score[0] > g.score[1] ? 0 : 1; g.k = 'over'; g.t = H.end; g.fin = false; g.again = false; g.who = -1;
    this.won = win; const best = g.men.reduce((b, m) => (m.goals > (b ? b.goals : 0) ? m : b), null); this.tell({ k: 'over', win, s: g.score, star: best ? best.k : -1, goals: g.men.map((m) => m.goals), saves: g.saves });
    for (const m of this.people()) { const p = R.players.get(m.id), won = m.team === win; if (!p) continue; if (!p.collected.has(PLAYED)) { p.collected.add(PLAYED); R.send(p.id, { t: 'col', id: PLAYED }); } R.later(1.6, () => { if (!p.connected) return; R.reward(p, won ? { xp: 90, coins: 18 } : { xp: 40, coins: 8 }, won ? 'You won the hockey!' : 'A good game of hockey'); R.questEvent(p, 'hockey', { won }); }); }
  }

  // ---------------------------------------------------------------- the Waddle Gang
  // how good a side's penguins are. They're your friends or your rivals: friends are always decent, rivals start gentle,
  // get better as you win, and ease off when they're well ahead
  level(team) {
    const g = this.g, us = this.people(), mixed = us.some((m) => m.team === 0) && us.some((m) => m.team === 1), theirs = !mixed && us.length && us[0].team !== team; if (!theirs) return mixed ? { v: 7.4, steal: 0.5, miss: 0.1, keep: 3.8, wits: 0.6 } : { v: 6.6, steal: 0.8, miss: 0.16, keep: 2.5, wits: 0.45, read: 0 };
    const lead = g.score[team] - g.score[1 - team], k = clamp(g.lv + (lead >= 2 ? -1.2 : lead <= -3 ? 0.8 : 0), -0.8, 4); return { v: 7.3 + k * 0.62, steal: 0.5 - k * 0.095, miss: 0.13 - k * 0.026, keep: 3.3 + k * 0.62, wits: 0.55 + k * 0.17, read: Math.max(0, k) * 0.028 };
  }
  skate(dt, live) {
    const g = this.g, P = g.puck;
    for (const m of g.men) {
      if (m.down > 0) m.down -= dt; if (m.id) continue; const L = this.level(m.team), d = towards(m.team);
      if (m.down > 0) { const k = Math.max(0, 1 - 1.6 * dt); m.vx *= k; m.vz *= k; m.x += m.vx * dt; m.z += m.vz * dt; boards(m, 0.45, 0.5); continue; }
      let tx, tz, v = L.v, look = null;
      if (!live) { [tx, tz] = spotOf(m.team, m.i); v = 5.5; look = d * Math.PI / 2; if (g.k === 'over' || g.k === 'goal') { const a = this.room.time * 1.1 + m.k * 1.05; tx = RINK.x - d * 6 + Math.sin(a) * 4; tz = RINK.z + Math.cos(a) * 4; look = null; v = 6; } }
      else [tx, tz, v] = this.think(m, L, dt);
      let dx = tx - m.x, dz = tz - m.z; const l = hyp(dx, dz) || 1e-3; let ux = dx / l, uz = dz / l;
      // round each other, not through
      for (const o of g.men) if (o !== m) { const ex = m.x - o.x, ez = m.z - o.z, e = hyp(ex, ez) || 1e-3; if (e < 1.7) { const k = (1.7 - e) * (o.team === m.team ? 1.1 : 0.55); ux += ex / e * k; uz += ez / e * k; } }
      const go = v * Math.min(1, l / 1.6), k = Math.min(1, dt * 3.4); m.vx += (ux * go - m.vx) * k; m.vz += (uz * go - m.vz) * k; m.x += m.vx * dt; m.z += m.vz * dt; boards(m, 0.45, 0.2);
      for (const K of g.keep) { const ex = m.x - K.x, ez = m.z - K.z, e = hyp(ex, ez) || 1e-3; if (e < 1.15) { m.x = K.x + ex / e * 1.15; m.z = K.z + ez / e * 1.15; } }
      const sp = hyp(m.vx, m.vz), wantYaw = m.aim !== null && live ? m.aim : sp > 0.8 && look === null ? Math.atan2(m.vx, m.vz) : l < 0.7 && look !== null ? look : sp > 0.8 ? Math.atan2(m.vx, m.vz) : Math.atan2(P.x - m.x, P.z - m.z); m.yaw = wrap(m.yaw + clamp(wrap(wantYaw - m.yaw), -8 * dt, 8 * dt));
    }
  }
  // where a penguin wants to be, and what it does with the puck: [x, z, how fast]
  think(m, L, dt) {
    const g = this.g, P = g.puck, d = towards(m.team), gx = RINK.x + d * RINK.hw, own = RINK.x - d * RINK.hw, c = g.who >= 0 ? g.men[g.who] : null, mates = g.men.filter((q) => q.team === m.team && q !== m), foes = g.men.filter((q) => q.team !== m.team && !(q.down > 0)); m.aim = null;
    if (c === m) {
      const D = hyp(gx - m.x, RINK.z - m.z), press = Math.min(...foes.map((q) => hyp(q.x - m.x, q.z - m.z)), 9), friend = mates.filter((q) => q.id && !(q.down > 0)).sort((a, b) => hyp(gx - a.x, RINK.z - a.z) - hyp(gx - b.x, RINK.z - b.z))[0]; m.think -= dt;
      const K = g.keep[1 - m.team], open = K.z > RINK.z ? -1 : 1;
      if (m.think <= 0) {
        m.think = 0.16; const f = friend || mates.find((q) => !q.id), fd = f ? hyp(f.x - m.x, f.z - m.z) : 0, clear = f && fd > 3.5 && fd < 20 && foes.every((q) => { const t = clamp(((q.x - m.x) * (f.x - m.x) + (q.z - m.z) * (f.z - m.z)) / (fd * fd), 0, 1); return hyp(q.x - m.x - (f.x - m.x) * t, q.z - m.z - (f.z - m.z) * t) > 1.4; });
        // a person on the side gets the puck sooner rather than later (it's their game)
        const give = clear && (f.id ? m.held > 0.7 && this.rand() < 0.4 : (press < 2.2 && this.rand() < L.wits * 0.35) || m.held > 3.2);
        if (give) { const t = fd / H.pass; this.shot(m, Math.atan2(f.x + f.vx * t * 0.7 - m.x, f.z + f.vz * t * 0.7 - m.z), 0); return [m.x, m.z, 0]; }
        if (m.held > 0.4 && D < (friend ? 9.5 : 13) && Math.abs(m.x - gx) > 2.2 && this.rand() < 0.16 + L.wits * 0.2) { const aim = Math.atan2(gx - m.x, RINK.z + open * (GOAL.w / 2 - 0.8) - m.z); this.shot(m, aim, (this.rand() - 0.5) * 2 * L.miss); return [m.x, m.z, 0]; }
        if (m.held > 5) { this.shot(m, Math.atan2(gx - m.x, RINK.z - m.z), (this.rand() - 0.5) * 0.5); return [m.x, m.z, 0]; }
      }
      // towards the goal, bending away from whoever's in the way
      let tz = RINK.z + open * 2.4 + Math.sin(this.room.time * 0.9 + m.k * 2) * 2.6; for (const q of foes) { const ahead = (q.x - m.x) * d; if (ahead > 0 && ahead < 6 && Math.abs(q.z - m.z) < 2.4) tz += (m.z >= q.z ? 1 : -1) * 4.5; }
      return [gx - d * 5.5, clamp(tz, RINK.z - RINK.hd + 1.6, RINK.z + RINK.hd - 1.6), L.v * 0.92];
    }
    const wide = (q) => clamp(q, RINK.z - RINK.hd + 1.4, RINK.z + RINK.hd - 1.4);
    if (c && c.team === m.team) { // ours: get open, one up ahead on each side
      const lane = (mates.find((q) => q !== c) || m).k > m.k ? -1 : 1, side = RINK.z + lane * 6.4; return [clamp(c.x + d * 6.5, RINK.x - RINK.hw + 3, RINK.x + RINK.hw - 3), wide(side + Math.sin(this.room.time * 0.7 + m.k) * 1.6), L.v];
    }
    // theirs, or nobody's: the nearest of us goes for it (but never races a friend for a loose puck)
    const lead = 0.28, px = P.x + (c ? c.vx : P.vx) * lead, pz = P.z + (c ? c.vz : P.vz) * lead, dist = (q) => hyp(q.x - P.x, q.z - P.z), us = [m, ...mates].filter((q) => !(q.down > 0)).sort((a, b) => dist(a) - dist(b) - (a.id && !c ? 2.5 : 0) + (b.id && !c ? 2.5 : 0));
    if (us[0] === m || (c && us[0].id && us[1] === m)) return [px, pz, L.v];
    const back = us[us.length - 1] === m; if (back) return [own + d * 6.5, wide(RINK.z + (P.z - RINK.z) * 0.55), L.v * 0.92];
    return [clamp(P.x - d * 4.5, RINK.x - RINK.hw + 4, RINK.x + RINK.hw - 4), wide(RINK.z - Math.sign(P.z - RINK.z || 1) * 4.4), L.v * 0.92];
  }

  // ---------------------------------------------------------------- snowballs
  // a thrown snowball bowls a penguin over (only the other side's), wakes up a goalie, or knocks the puck
  ballHit(b, sx, sy, sz, ex, ey, ez) {
    const g = this.g; if (!g || g.k === 'over' || Math.min(sy, ey) > 2.4 || hyp(ex - RINK.x, ez - RINK.z) > 30) return false; const by = this.room.players.get(b.owner); if (!by || !by.hk) return false; const l = hyp(b.vx, b.vz) || 1, ux = b.vx / l, uz = b.vz / l;
    const pop = (x, z) => { this.room.broadcast({ t: 'rh', b: b.key, i: -1, x: r2(x), y: ICE_Y + 0.7, z: r2(z) }); return true; };
    for (const m of g.men) {
      if (m.team === by.hk.team || m.down > 0 || segPointDist(sx, sy, sz, ex, ey, ez, m.x, ICE_Y + 0.6, m.z) > 0.62 + b.r) continue; if (g.k === 'play' && g.who === m.k) this.loose(ux * 5 + m.vx * 0.3, uz * 5 + m.vz * 0.3);
      if (!m.id) { m.down = H.tumble; m.vx = ux * 5; m.vz = uz * 5; } else m.cd = 0.6; this.tell({ k: 'down', m: m.k, by: by.hk.k, a: r2(Math.atan2(ux, uz)) }); return pop(m.x, m.z);
    }
    for (const K of g.keep) if (K.team !== by.hk.team && K.down <= 0 && segPointDist(sx, sy, sz, ex, ey, ez, K.x, ICE_Y + 0.75, K.z) < 0.75 + b.r) { K.down = 1.1; this.tell({ k: 'down', g: K.team, by: by.hk.k }); return pop(K.x, K.z); }
    if (g.k === 'play' && g.who < 0 && segPointDist(sx, sy, sz, ex, ey, ez, g.puck.x, ICE_Y + 0.15, g.puck.z) < g.puck.r + b.r + 0.12) { g.puck.vx += ux * 9; g.puck.vz += uz * 9; g.prev = g.last; g.last = by.hk.k; return pop(g.puck.x, g.puck.z); }
    return false;
  }
  snap() {
    const g = this.g, P = g.puck, m = { t: 'hks', p: [r2(P.x), r2(P.z), r2(P.vx), r2(P.vz), r2(P.r), g.who], m: g.men.map((q) => (q.id ? 0 : [r2(q.x), r2(q.z), r2(q.yaw), q.down > 0 ? 1 : 0])), k: g.keep.map((q) => [r2(q.z), q.down > 0 ? 1 : 0]), c: r2(g.left) };
    for (const p of this.room.players.values()) { if (!this.near(p) && !p.hk) { g.heard.delete(p.id); continue; } if (!g.heard.has(p.id)) { g.heard.add(p.id); if (!p.hk) this.room.send(p.id, { ...this.told(), t: 'hk', k: 'game', st: g.k }); } this.room.send(p.id, m); } // (somebody who's just walked up hears the score first)
  }
}
