// The Big Delivery (v0.40), the Room's side (shared/world/delivery.js has the round and all the sums). You fly your
// own sleigh; the Room follows where you are, keeps you to a believable speed, works out for itself where every
// present comes down, counts what you catch, and pays you at the end. While you're up p.race is set (with `gift`), so
// nobody can snowball you out of the sky, as in any race.
import { dayKey } from '../content/progression.js';
import { getRound, ridePoint, rideFind, rideAt, DROP, SLEIGH_AT, missBy, gradeOf, newScore, scoreDrop, scoreMiss, scoreGrab, starsOf } from '../world/delivery.js';
import { newMover } from '../world/physics.js';

const r2 = (v) => Math.round(v * 100) / 100, num = (v) => typeof v === 'number' && isFinite(v), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const nightNo = dayKey;

export class Delivery {
  constructor(room) { this.room = room; this.on = room.mode.id === 'freeRoam'; this.night = room.opts.night; }
  tonight() { return this.night ?? nightNo(); }
  message(p, m) {
    if (!this.on || !m) return; const mine = p.race && p.race.gift;
    if (m.a === 'join') this.join(p); else if (m.a === 'drop' && mine) this.drop(p, m); else if (m.a === 'leave' && mine) this.back(p);
  }
  join(p) {
    const R = this.room; if (p.race || p.frozen || p.carrying || p.bot || !R.near(p, SLEIGH_AT[0], SLEIGH_AT[1], 6.5)) return;
    const night = this.tonight(), F = getRound(night), [x, y, z, yaw] = ridePoint(F, F.start);
    p.race = { gift: true, F, night, s: F.start, u: 0, h: 0, t: R.time, t0: R.time + DROP.lead, S: newScore(), got: new Set(), past: 0, had: { cookie: new Set(), ring: new Set(), imp: new Set() }, dropT: -9 };
    R.teleport(p, x, y, z, yaw); p.invuln = Math.max(p.invuln, 3);
    R.send(p.id, { t: 'santarun', k: 'on', t0: r2(p.race.t0), night }); R.broadcast({ t: 'santarun', k: 'up', id: p.id, on: 1 }, p.id);
  }

  // a move from somebody in the air: near where they were, at a speed that can be done
  moved(p, x, y, z) {
    const q = p.race, R = this.room, F = q.F, dt = Math.max(0.05, R.time - q.t), at = rideFind(F, x, y, z, q.s, Math.max(40, DROP.top * dt + 6));
    if (!at || at.s - q.s > DROP.top * dt + 3 || (R.time < q.t0 - 0.25 && at.s > q.s + 1) || at.s > F.start + DROP.top * Math.max(0, R.time - q.t0 + 0.4) + 6) return false;
    if (at.s > q.s) {
      // (the same reach as on your own screen, a hair more, from where you were as you went by it)
      const pass = (L, k, reach) => { for (let i = 0; i < L.length; i++) { const c = L[i]; if (c.s <= q.s - 0.9 || c.s > at.s + 0.9 || q.had[k].has(i)) continue; const f = clamp((c.s - q.s) / (at.s - q.s), 0, 1); if (Math.hypot(c.u - q.u - (at.u - q.u) * f, c.h - q.h - (at.h - q.h) * f) < reach + 0.2) { q.had[k].add(i); scoreGrab(q.S, k); } } };
      pass(F.cookies, 'cookie', DROP.grab); pass(F.rings, 'ring', DROP.ring); pass(F.imps, 'imp', DROP.bump);
      q.s = at.s; while (q.past < F.stops.length && F.stops[q.past].s + 4 < q.s) { if (!q.got.has(q.past)) scoreMiss(q.S); q.past++; }
    }
    q.u = at.u; q.h = at.h; q.t = R.time; return true;
  }

  // you've let go of one: where does it come down? (you say where you were at that moment; it has to fit what's known)
  drop(p, m) {
    const q = p.race, R = this.room, F = q.F; if (![m.s, m.u, m.h, m.v, m.vu].every(num) || q.done || R.time < q.t0 || R.time - q.dropT < DROP.gap * 0.7) return;
    if (m.s < q.s - 7 || m.s > q.s + DROP.top * Math.max(0.05, R.time - q.t) + 5 || Math.abs(m.u - q.u) > 4.5 || Math.abs(m.h - q.h) > 3.5) return;
    q.dropT = R.time; const w = rideAt(F, m.s).w + 0.6, u = clamp(m.u, -w, w), v = clamp(m.v, 5, DROP.boost + 1), vu = clamp(m.vu, -16, 16); let best = -1, bd = 1e9;
    for (let i = 0; i < F.stops.length; i++) { const c = F.stops[i]; if (q.got.has(i) || c.s < m.s - 6 || c.s > m.s + 50) continue; const d = missBy(F, i, m.s, u, m.h, v, vu); if (d < bd) { bd = d; best = i; } }
    const g = best >= 0 ? gradeOf(bd) : null; if (g) q.got.add(best); const pts = scoreDrop(q.S, g); R.send(p.id, { t: 'santarun', k: g ? 'hit' : 'miss', i: g ? best : -1, g, pts, n: q.S.n, run: q.S.run });
  }

  tick() {
    if (!this.on) return; const R = this.room;
    for (const p of R.players.values()) {
      const q = p.race; if (!q || !q.gift) continue; if (!p.connected) { this.back(p, false); continue; } p.invuln = Math.max(p.invuln, 1);
      if (!q.done && q.s >= q.F.end - 3) this.finish(p); else if (q.done && R.time > q.done + 2.6) this.back(p); else if (!q.done && R.time > q.t0 + DROP.limit) { R.send(p.id, { t: 'santarun', k: 'over' }); this.back(p); }
    }
  }
  finish(p) {
    const R = this.room, q = p.race, F = q.F, S = q.S, early = Math.round(clamp(F.par - (R.time - q.t0), 0, 20)); q.done = R.time; S.n += early * DROP.pts.early; const stars = S.given ? Math.max(1, starsOf(F, S.n)) : 0; // (one present down one chimney is worth a star: somebody woke up to it)
    R.send(p.id, { t: 'santarun', k: 'end', n: S.n, stars, given: S.given, of: F.stops.length, perfect: S.perfect, early, night: q.night });
    if (S.given) { R.reward(p, { xp: 40 + S.given * 8 + stars * 20, coins: 5 + S.given + stars * 8 }, 'The Big Delivery!'); R.questEvent(p, 'santarun', { n: S.given }); }
    if (S.given === F.stops.length) R.broadcast({ t: 'toast', text: p.name + ' delivered every single present tonight!' }, p.id);
  }
  // back on your feet, beside the sleigh
  back(p, tell = true) {
    const R = this.room, x = SLEIGH_AT[0] + 2.6, z = SLEIGH_AT[1] + 1.2, y = R.T.heightAt(x, z), yaw = Math.PI * 1.3; p.race = null;
    R.broadcast({ t: 'santarun', k: 'up', id: p.id, on: 0 }, p.id); if (tell) { R.teleport(p, x, y, z, yaw); R.send(p.id, { t: 'santarun', k: 'off' }); } else { p.m = newMover(x, y, z); p.yaw = yaw; }
  }
}
