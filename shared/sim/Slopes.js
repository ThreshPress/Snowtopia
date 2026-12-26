// Mount Marzipan (v0.44), the Room's side of shared/world/slopes.js: the lift, who's on which slope, and what a run is
// worth. You ride your own board (the same sums on every device); the Room follows where you are, keeps you to a speed
// that can be done, picks up the sweets and the letters itself, and only counts a trick you had the air, the rail or the
// bumps for. Two people starting the same slope within a few seconds of each other race it together.
import { SLOPES, SLOPE_IDS, getSlope, slopePoint, slopeAt, groundAt, locateOn, newRider, startQ, points, comboWorth, medalFor, medalsOf, skiKey, MEDAL_GIFTS, SKI, LIFT, TOP, RESORT, onTop, liftAt, pylons, RIDES } from '../world/slopes.js';
import { newMover } from '../world/physics.js';

const r2 = (v) => Math.round(v * 100) / 100, num = (v) => typeof v === 'number' && isFinite(v), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const atResort = (x, y, z) => y < 60 && x > RESORT.x0 - 4 && x < 151 && z > RESORT.z0 - 8 && z < RESORT.z1 + 8;
const KINDS = new Set(['spin', 'flip', 'grab', 'air', 'rail', 'pop', 'bump', 'gate', 'man']);

export class SlopesRoom {
  constructor(room) { this.room = room; this.on = room.mode.id === 'freeRoam'; this.runs = new Map(); this.n = 0; }

  message(p, m) {
    if (!this.on || !m || typeof m.a !== 'string' || p.bot || p.frozen) return; const R = this.room, q = p.race && p.race.ski ? p.race : null, h = p.m;
    if (p.race && !q) return;
    if (m.a === 'lift' || m.a === 'down') { if (q || p.carrying) return; const up = m.a === 'lift', S = up ? LIFT.a : LIFT.b; if (up ? h.y > 60 || Math.hypot(h.x - S[0], h.z - S[1]) > 9 : !onTop(h.x, h.z, -2) || Math.hypot(h.x - S[0], h.z - S[1]) > 11) return; return this.lift(p, up); }
    if (m.a === 'go') { // from the top, from the bottom (straight back up for another go), or half way down (start again)
      if (!SLOPES[m.id] || !RIDES.includes(m.g) || p.carrying || (q && q.lift)) return; if (!q && !(onTop(h.x, h.z, -2) || atResort(h.x, h.y, h.z))) return;
      if (R.time - (p.skiT ?? -9) < 0.8) return; p.skiT = R.time; return this.start(p, m.id, m.g);
    }
    if (!q) return;
    if (m.a === 'bank') this.bank(p, q, m);
    else if (m.a === 'leave') this.leave(p, q);
    else if (m.a === 'tr' && typeof m.k === 'string' && m.k.length < 8 && R.time - (q.trT ?? -9) > 0.08) { q.trT = R.time; R.broadcast({ t: 'ski', k: 'tr', id: p.id, w: m.k }, p.id); } // (so everybody sees you spin)
  }

  // ---- the Gumdrop Express
  lift(p, up) {
    const R = this.room; pylons((x, z) => R.T.heightAt(x, z)); p.race = { ski: true, lift: true, up, t0: R.time, t: R.time }; p.invuln = Math.max(p.invuln, 2);
    R.send(p.id, { t: 'ski', k: 'lift', up: up ? 1 : 0, t0: r2(R.time) });
  }

  // ---- on to a slope
  start(p, id, g) {
    const R = this.room, C = getSlope(id); if (p.race) this.drop(p); let h = [...this.runs.values()].find((q) => q.id === id && R.time < q.t0 - 1.6 && q.who.size < 8);
    if (!h) { h = { n: ++this.n, id, t0: R.time + SKI.grid, who: new Map() }; this.runs.set(h.n, h); }
    const used = new Set([...h.who.values()].map((w) => w.slot)); let slot = 0; while (used.has(slot)) slot++;
    const r = newRider(g, slot), [x, y, z, yaw] = slopePoint(C, r.s, startQ(slot)); h.who.set(p.id, { slot, done: null });
    p.race = { ski: true, h: h.n, id, g, s: r.s, q: startQ(slot), y, t: R.time, air: 0, flew: 0, rail: 0, got: new Set(), let: new Set(), score: 0, best: 0, sugar: 0, rushT: -9, bankS: 0, bankT: h.t0, doneAt: null };
    p.invuln = Math.max(p.invuln, 3); R.teleport(p, x, y, z, yaw); this.tell(h);
  }
  tell(h) { const who = [...h.who].map(([id, w]) => [id, w.slot, (this.room.players.get(id) || { race: {} }).race.g]); for (const id of h.who.keys()) this.room.send(id, { t: 'ski', k: 'grid', h: h.n, id: h.id, t0: r2(h.t0), who }); }
  drop(p) { const h = p.race && this.runs.get(p.race.h); if (h) { h.who.delete(p.id); if (!h.who.size) this.runs.delete(h.n); } p.race = null; }

  // a move from somebody out here
  moved(p, x, y, z) {
    const R = this.room, q = p.race; if (q.lift) { const k = clamp((R.time - q.t0) / LIFT.time, 0, 1); for (const d of [0, -0.03, 0.03, -0.07, 0.07, -0.12]) { const at = liftAt(clamp((q.up ? k : 1 - k) + d, 0, 1)); if (Math.hypot(x - at[0], z - at[2]) < 16 && Math.abs(y - at[1]) < 14) return true; } return false; }
    const h = this.runs.get(q.h), C = getSlope(q.id), dt = Math.max(0.05, R.time - q.t); if (!h) return false;
    const at = locateOn(C, x, z, q.s, Math.max(40, SKI.max * dt + 8)); if (!at || at.s - q.s > SKI.max * 1.06 * dt + 4 || (R.time < h.t0 - 0.3 && at.s > q.s + 1.2)) return false;
    const c = slopeAt(C, at.s, {}), up = y - groundAt(C, at.s, at.q, c); if (up < -3.5 || up > 34) return false;
    if (up > 0.35) { q.air += dt; q.flew = Math.max(q.flew, up); } if (at.s > q.s) { const d = at.s - q.s; if (C.rails.some((r) => at.s > r.s0 - 2 && at.s < r.s1 + 3)) q.rail += d; this.pick(p, q, C, at, y); q.s = at.s; }
    q.q = at.q; q.y = y; q.t = R.time; return true;
  }
  // everything between where you were and where you are, as near as it needs to be
  pick(p, q, C, at, y) {
    const near = (o, w) => { if (o.s <= q.s - 1.2 || o.s > at.s + 1.2) return false; const f = clamp((o.s - q.s) / Math.max(0.1, at.s - q.s), 0, 1), cq = q.q + (at.q - q.q) * f, cy = q.y + (y - q.y) * f, c = slopeAt(C, o.s, {}); return Math.abs(cq - o.q) < w && Math.abs(cy - (groundAt(C, o.s, o.q, c) + o.h - 0.9)) < 4.2; };
    C.candies.forEach((o, i) => { if (!q.got.has(i) && near(o, 2.4)) { q.got.add(i); q.sugar += 0.013; } });
    for (const o of C.letters) if (!q.let.has(o.c) && near(o, 3.3)) q.let.add(o.c);
  }

  // a combo, landed: a list of what was in it. Never more than there was room for since the last one.
  bank(p, q, m) {
    const R = this.room, C = getSlope(q.id); if (q.lift || !Array.isArray(m.l) || m.l.length > 60 || R.time < q.bankT) return;
    let need = 0, rail = 0, bump = 0, gate = 0, man = 0; const list = [], span = (a, b) => a < q.s + 40 && b > q.bankS - 6;
    for (const t of m.l) {
      if (!Array.isArray(t) || !KINDS.has(t[0])) return; const n = num(t[1]) ? t[1] : 1, w = typeof t[2] === 'string' ? t[2].slice(0, 8) : t[2] ? 1 : 0;
      if (t[0] === 'spin') need += n * SKI.spinT * 0.62; else if (t[0] === 'flip') need += n * SKI.flipT * 0.62; else if (t[0] === 'rail') rail += n; else if (t[0] === 'bump') bump += n; else if (t[0] === 'gate') gate += n; else if (t[0] === 'man') man++;
      list.push([t[0], n, w]);
    }
    // (a grab goes along with a spin, so it isn't time of its own; being in the air on a rail counts as air too)
    const air = q.air + rail / 18 + 1.1, gates = C.gates.filter((g) => span(g.s, g.s)).length, men = C.men.filter((g) => span(g.s, g.s)).length, bumps = C.moguls.reduce((a, g) => a + (span(g.s0, g.s1) ? Math.ceil((g.s1 - g.s0) / 8) : 0), 0);
    if (need > air || rail > q.rail + 34 || gate > gates || bump > bumps || man > men) return;
    q.air = Math.max(0, q.air - need); q.rail = Math.max(0, q.rail - rail); q.bankS = q.s; let pts = 0; for (const t of list) pts += points(t); q.sugar += pts / 2600;
    let rush = false; if (m.r) { if (R.time < q.rushT) rush = true; else if (q.sugar > 0.7) { rush = true; q.sugar = 0; q.rushT = R.time + SKI.rushT + 3; } }
    const w = comboWorth(list, rush); q.score += w.total; q.best = Math.max(q.best, w.total);
  }

  tick() {
    if (!this.on) return; const R = this.room;
    for (const p of R.players.values()) {
      const q = p.race; if (!q || !q.ski) continue; if (!p.connected) { if (!q.lift) this.drop(p); p.race = null; this.settle(p); continue; } p.invuln = Math.max(p.invuln, 1);
      if (q.lift) { if (R.time > q.t0 + LIFT.time) { const [x, z] = q.up ? LIFT.off : [LIFT.a[0] + 6, LIFT.a[1] + 9], y = R.T.heightAt(x, z), yaw = q.up ? -Math.PI / 2 : Math.PI * 0.2; p.race = null; R.teleport(p, x, y + 0.02, z, yaw); R.send(p.id, { t: 'ski', k: q.up ? 'top' : 'foot' }); if (q.up) R.questEvent(p, 'ski', { id: 'top' }); } continue; }
      const h = this.runs.get(q.h), C = getSlope(q.id); if (!h) { this.leave(p, q); continue; }
      if (q.doneAt === null && q.s >= C.finish - 0.5) { q.doneAt = R.time; q.time = Math.max(1, R.time - h.t0); }
      if (q.doneAt !== null && !q.paid && R.time > q.doneAt + 0.35) this.finish(p, q, h, C);
      if (q.paid && R.time > q.doneAt + SKI.back) { this.drop(p); R.send(p.id, { t: 'ski', k: 'off' }); }
      else if (q.doneAt === null && R.time > h.t0 + SKI.limit) { R.send(p.id, { t: 'ski', k: 'over' }); this.leave(p, q); }
    }
  }
  finish(p, q, h, C) {
    q.paid = true; const R = this.room, id = q.id, w = h.who.get(p.id); if (w) w.done = q.time; const has = (k) => p.collected.has(k), got = [], give = (k) => { const key = skiKey(id, k); if (has(key)) return false; p.collected.add(key); R.send(p.id, { t: 'col', id: key }); return true; };
    const n0 = medalsOf(has), first = give('d'), time = medalFor(id, 'time', q.time), score = medalFor(id, 'score', q.score), word = q.let.size === 4;
    for (let i = 1; i <= time; i++) if (give('t' + i)) got.push('t' + i); for (let i = 1; i <= score; i++) if (give('p' + i)) got.push('p' + i); if (word && give('w')) got.push('w');
    const n = medalsOf(has), all = [...h.who.values()].filter((v) => v !== w && v.done !== null && v.done < q.time).length;
    const xp = 40 + SLOPES[id].grade * 15 + (first ? 80 : 0) + got.length * 40, coins = 4 + Math.round(q.got.size / 5) + (first ? 15 : 0) + got.length * 12; let gift = null; for (const k in MEDAL_GIFTS) if (n0 < +k && n >= +k) { gift = MEDAL_GIFTS[k]; R.reward(p, { cosmetic: gift, quiet: true }, `${k} medals on Mount Marzipan`); }
    R.broadcast({ t: 'ski', k: 'end', xp, coins, gift, id: p.id, h: h.n, slope: id, g: q.g, time: r2(q.time), score: q.score, best: q.best, candy: q.got.size, of: C.candies.length, let: [...q.let].join(''), m: [time, score, word ? 1 : 0], got, n, place: all + 1, riders: h.who.size });
    R.reward(p, { xp, coins, quiet: true }, SLOPES[id].name);
    R.questEvent(p, 'ski', { id }); R.questEvent(p, 'slopes', {}); if (got.length) R.questEvent(p, 'medals', {});
  }
  // stopping half way: a lift down to the lodge
  leave(p, q) { const R = this.room, over = q.paid; if (q.lift) return; this.drop(p); if (!over) { const x = 121, z = -52; R.teleport(p, x, R.T.heightAt(x, z) + 0.02, z, -Math.PI / 2); } R.send(p.id, { t: 'ski', k: 'off' }); }
  settle(p) { const R = this.room, x = 121, z = -52; p.m = newMover(x, R.T.heightAt(x, z), z); }
}
export const slopesDone = (has) => SLOPE_IDS.filter((id) => has(skiKey(id, 'd'))).length;
export { TOP };
