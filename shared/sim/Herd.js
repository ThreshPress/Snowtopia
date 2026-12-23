// Rounding up Santa's reindeer (v0.32): the Room's side of chapter 4. Each of the eight has a short game of their own
// (shared/world/herd.js says where and with what numbers). Walk up while you're looking for them and it starts; go
// off and it waits for you. Nobody can lose: every game keeps going until you've got it. Anyone playing nearby who's
// looking for that reindeer too gets them as well, so a family can do it together.
import { DEER, deerById, deerKey, herdCount, dashPath, dashAt, dashNear, danceAt, DANCE, HECKLERS, BUSHES, VIXEN, COMET, COOKIES, STOMP, FLASH } from '../world/herd.js';

const r2 = (v) => Math.round(v * 100) / 100, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const segD = (ax, ay, az, bx, by, bz, px, py, pz) => { const dx = bx - ax, dy = by - ay, dz = bz - az, l = dx * dx + dy * dy + dz * dz, t = l > 1e-9 ? clamp(((px - ax) * dx + (py - ay) * dy + (pz - az) * dz) / l, 0, 1) : 0; return Math.hypot(ax + dx * t - px, ay + dy * t - py, az + dz * t - pz); };
export const PRANCER_Y = 8.4; // (up on the keep's roof)

export class Herd {
  constructor(room) { this.room = room; this.on = room.mode.id === 'freeRoam'; this.games = new Map(); this.t = 0; }

  quest(p) { const q = p.quests && p.quests.herd; return q && !q.done && q.step === 0 ? q : null; }
  wants(p, id) { return !!this.quest(p) && !p.collected.has(deerKey(id)); }
  // everybody who could be playing with this one: looking for them, on their feet, and not too far away
  about(d, r, g) {
    const R = this.room, out = [], [x, z] = g && g.x !== undefined ? [g.x, g.z] : d.spot;
    for (const p of R.players.values()) if (!p.bot && p.connected && !p.race && p.m.y < 900 && this.wants(p, d.id) && Math.min(Math.hypot(p.m.x - x, p.m.z - z), Math.hypot(p.m.x - d.spot[0], p.m.z - d.spot[1])) < r) out.push(p);
    return out;
  }
  ground(x, z) { return this.room.T.heightAt(x, z); }
  tell(id, k, o = {}) { this.room.broadcast({ t: 'deer', id, k, ...o }); }

  message(p, m) {
    if (!this.on || !m) return;
    if (m.a === 'star') this.star(p, m.i | 0);
  }

  tick(dt) {
    if (!this.on) return;
    this.t += dt;
    for (const d of DEER) {
      const g = this.games.get(d.id);
      if (!g) { if ((this.t + d.near) % 0.3 < dt && this.about(d, d.near).length) this.start(d); continue; }
      const who = this.about(d, d.stay, g);
      if (!who.length) { g.away = (g.away || 0) + dt; if (g.away > 4 || ![...this.room.players.values()].some((p) => !p.bot && p.connected && this.wants(p, d.id))) { this.games.delete(d.id); this.tell(d.id, 'off'); } continue; }
      g.away = 0; g.t += dt; g.who = who;
      this[d.id](g, dt, who, d);
      if (g.won) this.win(d, g);
      else if (g.t > (g.barT || 0)) { g.barT = g.t + 0.5; this.tell(d.id, 'bar', { v: r2(g.k || 0), n: g.n | 0 }); }
    }
  }
  start(d) {
    const g = { t: 0, k: 0, n: 0, t0: this.room.time }; this.games.set(d.id, g);
    if (d.id === 'dasher') Object.assign(g, { s: 0, v: 0, x: d.spot[0], z: d.spot[1] });
    if (d.id === 'vixen') { const free = BUSHES.map((_, i) => i).filter((i) => !this.about(d, 60).some((p) => Math.hypot(p.m.x - BUSHES[i][0], p.m.z - BUSHES[i][1]) < 9)); g.at = free[Math.floor(this.room.rand() * free.length)] ?? 0; g.no = {}; }
    if (d.id === 'cupid') { g.air = []; g.next = 1.8; g.id = 0; }
    if (d.id === 'donder') { g.next = 2.2; g.waves = []; }
    if (d.id === 'blitzen') { g.at = -1; g.next = 1.4; }
    this.tell(d.id, 'on', { t0: r2(g.t0), at: g.at });
  }
  win(d, g) {
    const R = this.room, got = this.about(d, d.stay + 14, g);
    this.games.delete(d.id);
    const at = this.where(d, g);
    for (const p of got) {
      p.collected.add(deerKey(d.id)); R.send(p.id, { t: 'col', id: deerKey(d.id) });
      const n = herdCount((k) => p.collected.has(k));
      R.reward(p, { xp: 80, coins: 12 }, d.name + ' is heading home! ' + n + '/8');
      R.questEvent(p, 'deer', {});
    }
    this.tell(d.id, 'won', { who: got.map((p) => p.id), x: r2(at[0]), y: r2(at[1]), z: r2(at[2]) });
  }
  where(d, g) {
    if (d.id === 'prancer') return [d.spot[0], PRANCER_Y, d.spot[1]];
    let x = g.x ?? d.spot[0], z = g.z ?? d.spot[1];
    if (d.id === 'dancer') [x, z] = danceAt(this.room.time - g.t0);
    if (d.id === 'vixen') [x, z] = BUSHES[g.at];
    return [x, this.ground(x, z), z];
  }

  // ---------------------------------------------------------------- Dasher: catch him on the sled run
  // He keeps a dozen metres ahead of whoever's closest at first, then lets it slip; past the bottom he jogs round in
  // a ring, slower and slower, till he has to stop for a breather.
  dasher(g, dt, who) {
    const P = dashPath();
    if (g.t < 1.5) return;
    let lead = -1e9, close = 1e9;
    for (const p of who) { const s = dashNear(p.m.x, p.m.z); if (s > lead) lead = s; close = Math.min(close, Math.hypot(p.m.x - g.x, p.m.z - g.z)); }
    const gap = Math.max(0, 12 - Math.max(0, g.t - 3) * 1.5), ring = g.s >= P.L; if (ring) g.puff = (g.puff || 0) + dt;
    // (if you're nowhere near he slows right down and looks back for you)
    const want = ring ? Math.max(0, 5 - g.puff * 0.7) : clamp((gap - (g.s - lead)) * 1.5 + 11, close > 38 ? 0 : 5, 25);
    g.v += clamp(want - g.v, -16 * dt, 14 * dt); g.s += g.v * dt;
    const [x, z, yaw] = dashAt(g.s); g.x = x; g.z = z;
    g.k = clamp(1 - (close - 3) / 20, 0, 1);
    if (g.t > (g.posT || 0)) { g.posT = g.t + 0.1; this.tell('dasher', 'at', { x: r2(x), z: r2(z), yaw: r2(yaw), v: r2(g.v) }); }
    if (g.t > 3.2 && close < (ring ? 4 : 3.3)) g.won = true;
  }
  // ---------------------------------------------------------------- Dancer: skate along beside her
  dancer(g, dt, who) {
    if (g.t < 1.4) return;
    const [x, z] = danceAt(this.room.time - g.t0); g.x = x; g.z = z;
    const near = who.filter((p) => Math.hypot(p.m.x - x, p.m.z - z) < DANCE.near).length;
    if (near) g.k = Math.min(1, g.k + (dt / DANCE.need) * (1 + (near - 1) * 0.4));
    if (g.k >= 1) g.won = true;
  }
  // ---------------------------------------------------------------- Prancer: quieten the hecklers
  prancer(g) { g.k = g.n / HECKLERS; if (g.n >= HECKLERS) g.won = true; }
  impFrozen(p) { // (Room.freeze: somebody froze an imp)
    const g = this.games.get('prancer'); if (!g || p.bot || !this.wants(p, 'prancer') || Math.hypot(p.m.x, p.m.z - 95) > 60) return;
    g.n++; this.tell('prancer', 'n', { n: g.n });
  }
  // ---------------------------------------------------------------- Vixen: hide-and-seek, three times
  vixen(g, dt, who) {
    if (g.t < 1.6) return;
    for (const p of who) for (let i = 0; i < BUSHES.length; i++) {
      const d = Math.hypot(p.m.x - BUSHES[i][0], p.m.z - BUSHES[i][1]);
      if (i === g.at && d < VIXEN.r && g.t > (g.movT || 0)) {
        g.n++; g.k = g.n / VIXEN.find;
        if (g.n >= VIXEN.find) { g.x = BUSHES[i][0]; g.z = BUSHES[i][1]; g.won = true; return; }
        const from = g.at, free = BUSHES.map((_, k) => k).filter((k) => k !== from && who.every((q) => Math.hypot(q.m.x - BUSHES[k][0], q.m.z - BUSHES[k][1]) > 10));
        g.at = free.length ? free[Math.floor(this.room.rand() * free.length)] : (from + 2) % BUSHES.length; g.movT = g.t + 1.2; g.no = {};
        this.tell('vixen', 'found', { n: g.n, from, at: g.at }); return;
      }
      if (i !== g.at && d < VIXEN.nope && !g.no[i]) { g.no[i] = 1; this.tell('vixen', 'nope', { i }); }
    }
  }
  // ---------------------------------------------------------------- Comet: find his stars through the telescope
  comet(g, dt, who) { let n = 0; for (const p of who) { n = Math.max(n, p.cometN | 0); if ((p.cometN | 0) >= COMET.stars.length) g.won = true; } g.n = n; g.k = n / COMET.stars.length; }
  star(p, i) {
    const g = this.games.get('comet'), d = deerById.comet, tp = this.scope ||= this.room.L.props.find((q) => q.type === 'telescope' && q.name === 'Overlook telescope');
    if (!g || !this.wants(p, 'comet') || !tp || Math.hypot(p.m.x - tp.x, p.m.z - tp.z) > 3.4 || this.room.time - (p.cometT ?? -9) < COMET.hold * 0.7) return;
    const had = p.cometSet && p.cometG === g ? p.cometSet : new Set(); p.cometG = g; p.cometSet = had;
    if (i < 0 || i >= COMET.stars.length || had.has(i)) return;
    had.add(i); p.cometN = had.size; p.cometT = this.room.time;
    this.room.send(p.id, { t: 'deer', id: d.id, k: 'star', i, n: had.size });
  }
  // ---------------------------------------------------------------- Cupid: catch the cookies
  cupid(g, dt, who) {
    const R = this.room, C = COOKIES;
    if (g.t >= g.next) {
      g.next = g.t + C.every;
      // (a few steps from somebody, never far, always on the clear ground in front of the oven)
      const p = who[g.id % who.length], a = R.rand() * Math.PI * 2, l = 1.6 + R.rand() * 2.6; let x = p.m.x + Math.sin(a) * l, z = p.m.z + Math.cos(a) * l;
      const dx = x - C.x, dz = z - C.z, m = Math.hypot(dx, dz); if (m > C.r) { x = C.x + (dx / m) * C.r; z = C.z + (dz / m) * C.r; }
      const c = { i: ++g.id, x, z, at: g.t + C.air }; g.air.push(c);
      this.tell('cupid', 'toss', { i: c.i, x: r2(x), z: r2(z), y: r2(this.ground(x, z)), at: r2(R.time + C.air) });
    }
    g.air = g.air.filter((c) => {
      if (g.t < c.at - 0.12) return true;
      const p = who.find((q) => Math.hypot(q.m.x - c.x, q.m.z - c.z) < C.catch);
      if (p) { g.n++; this.tell('cupid', 'catch', { i: c.i, by: p.id, n: g.n }); return false; }
      if (g.t < c.at + 0.12) return true;
      this.tell('cupid', 'miss', { i: c.i }); return false;
    });
    g.k = g.n / C.need; if (g.n >= C.need) g.won = true;
  }
  // ---------------------------------------------------------------- Donder: jump his stomps
  donder(g, dt, who, d) {
    const R = this.room, S = STOMP, [cx, cz] = d.spot;
    if (g.t >= g.next) { g.next = g.t + S.every; g.waves.push({ t0: g.t + S.wind, did: new Set() }); this.tell('donder', 'stomp', { at: r2(R.time + S.wind) }); }
    g.waves = g.waves.filter((w) => {
      const r = (g.t - w.t0) * S.speed; if (r < 0) return true;
      for (const p of who) {
        if (w.did.has(p.id)) continue;
        const l = Math.hypot(p.m.x - cx, p.m.z - cz); if (l < 1.4 || l > S.r || Math.abs(l - r) > S.band) continue;
        const up = R.time - (p.lastAirT ?? -9) < 0.3 || p.m.y > this.ground(p.m.x, p.m.z) + 0.55;
        if (up) { w.did.add(p.id); if (!w.hit) { w.hit = 1; g.n++; this.tell('donder', 'jump', { by: p.id, n: g.n }); } }
        else if (r > l + S.band * 0.5) { w.did.add(p.id); const ux = (p.m.x - cx) / l, uz = (p.m.z - cz) / l; R.knock(p, ux * 4, 5, uz * 4); this.tell('donder', 'oof', { by: p.id }); }
      }
      return r < S.r + 1;
    });
    g.k = g.n / S.need; if (g.n >= S.need) g.won = true;
  }
  // ---------------------------------------------------------------- Blitzen: tag him with a snowball
  blitzen(g) {
    if (g.t < g.next) return;
    if (g.at >= 0) { g.last = g.at; g.at = -1; g.next = g.t + FLASH.gap; this.tell('blitzen', 'zip', { from: g.last }); return; }
    let i; do i = Math.floor(this.room.rand() * FLASH.spots.length); while (i === g.last);
    g.at = i; [g.x, g.z] = FLASH.spots[i]; g.next = g.t + FLASH.show[Math.min(g.n, FLASH.show.length - 1)] + 0.35; this.tell('blitzen', 'here', { at: i });
  }
  // a snowball in the air: did it get him? (Room.tickBalls)
  ballHit(b, sx, sy, sz, ex, ey, ez) {
    const g = this.games.get('blitzen'); if (!g || g.at < 0 || b.imp || g.won) return false;
    if (Math.abs(ex - g.x) > 9 || Math.abs(ez - g.z) > 9) return false;
    const p = this.room.players.get(b.owner); if (!p || p.bot || !this.wants(p, 'blitzen')) return false;
    if (segD(sx, sy, sz, ex, ey, ez, g.x, this.ground(g.x, g.z) + 1.1, g.z) > FLASH.r + b.r) return false;
    g.n++; g.k = g.n / FLASH.need; g.last = g.at; this.tell('blitzen', 'tag', { n: g.n, at: g.at, by: p.id });
    if (g.n >= FLASH.need) { g.won = true; return true; } // (win() runs next tick, with him where he was tagged)
    g.at = -1; g.next = g.t + FLASH.gap; return true;
  }
}
