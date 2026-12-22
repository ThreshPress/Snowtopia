// The Room's side of giant snowballs and Penguin Bowling (v0.25): who pushed what, what it bowled over, the score.
// Only in Adventure (never in a battle). Nothing here ever freezes a player or a penguin: people get a tumble,
// penguins get a slide (they queue up for it), Frost Imps get flattened.
//   out: rb (moving balls, 10 a second), rbx (one burst or came back), pg (a penguin sent sliding), bowl (a score),
//        pgr (penguins back on their spots), rh (a thrown snowball stuck to a giant one)
import { ROLL_BALL, ROLL_HOMES, BOWL, PINS, stepRoll, pushRoll, slidePenguin } from '../world/roll.js';
import { segPointDist } from './Explore.js';
const r2 = (v) => Math.round(v * 100) / 100;

export class Roll {
  constructor(room) {
    this.room = room; this.on = room.mode.id === 'freeRoam'; this.sendT = 0; this.best = 0;
    this.balls = this.on ? ROLL_HOMES.map((h) => ({ h, ...this.home(h), by: null, byT: -99, idle: 0, gone: 0, hit: new Map() })) : [];
    this.resetPins();
  }
  home(h) { return { x: h.x, z: h.z, vx: 0, vz: 0, r: ROLL_BALL.r0 }; }
  resetPins() { this.pins = PINS.map((p) => ({ x: p.x, z: p.z, vx: 0, vz: 0, down: false })); this.game = null; }
  pubBall(b, i) { return [i, r2(b.x), r2(b.z), r2(b.vx), r2(b.vz), r2(b.r), b.gone > 0 ? 1 : 0]; }
  pub() { return this.on ? { b: this.balls.map((b, i) => this.pubBall(b, i)), p: this.pins.map((q) => (q.down ? [r2(q.x), r2(q.z)] : 0)), best: this.best } : null; }
  burst(b, why) {
    const i = this.balls.indexOf(b);
    this.room.broadcast({ t: 'rbx', i, x: r2(b.x), z: r2(b.z), r: r2(b.r), k: why });
    Object.assign(b, this.home(b.h), { gone: 2.5, idle: 0, by: null, byT: -99 }); b.hit.clear();
  }
  tick(dt) {
    if (!this.on) return;
    const R = this.room, people = [...R.players.values()].filter((p) => p.connected && p.m.y < 900);
    const moving = [];
    this.balls.forEach((b, i) => {
      if (b.gone > 0) { b.gone -= dt; if (b.gone <= 0) R.broadcast({ t: 'rbx', i, x: b.x, z: b.z, r: b.r, k: 'new' }); return; }
      const y = R.world.T.heightAt(b.x, b.z);
      for (const p of people) {
        if (p.bot || p.frozen || Math.abs(p.m.x - b.x) > 4 || Math.abs(p.m.z - b.z) > 4 || p.m.y > y + b.r * 1.3 || p.m.y < y - 1.5) continue;
        if (pushRoll(b, p.m.x, p.m.z, p.m.vx, p.m.vz, dt)) { b.by = p.id; b.byT = R.time; b.idle = 0; }
      }
      const was = Math.hypot(b.vx, b.vz), bump = was > 0.01 || this.sendT <= 0 ? stepRoll(b, dt, R.world) : 0, sp = Math.hypot(b.vx, b.vz);
      if (bump > ROLL_BALL.burst) { this.burst(b, 'boom'); return; }
      if (sp > 0.05 || was > 0.05) moving.push(this.pubBall(b, i));
      if (sp > 2.5) this.bowlOver(b, sp, y, people);
      if (b.h.bowl) this.pinsHit(b, sp);
      // left lying about away from home: it crumbles, and a fresh one turns up
      if (sp < 0.1 && Math.hypot(b.x - b.h.x, b.z - b.h.z) > 3 && !people.some((p) => !p.bot && Math.hypot(p.m.x - b.x, p.m.z - b.z) < 7)) { b.idle += dt; if (b.idle > 15) this.burst(b, 'crumble'); } else b.idle = 0;
    });
    this.tickPins(dt);
    this.sendT -= dt;
    if (this.sendT <= 0) { this.sendT = 0.1; if (moving.length) R.broadcast({ t: 'rb', b: moving }); }
  }
  // people take a tumble (never whoever's pushing), Frost Imps are flattened
  bowlOver(b, sp, y, people) {
    const R = this.room;
    for (const p of people) {
      if (p.frozen || p.boss || p.decoy || Math.hypot(p.m.x - b.x, p.m.z - b.z) > b.r + 0.35 || Math.abs(p.m.y - y) > b.r * 1.4) continue;
      if (p.id === b.by && R.time - b.byT < 1.5) continue;
      if (R.time - (b.hit.get(p.id) ?? -9) < 2) continue;
      b.hit.set(p.id, R.time);
      if (p.mob === 'mole' && p.under) { R.mobs.boop(p, R.players.get(b.by), 'roll'); continue; }
      if (p.imp) { if (!p.chief) { p.invuln = 0; R.damage(p, Math.ceil(p.warmth), b.by || p.id, null, { x: p.m.x, y: p.m.y + 0.7, z: p.m.z }); } }
      else if (sp > 4) R.knock(p, b.vx * 0.55, 5, b.vz * 0.55);
    }
  }
  pinsHit(b, sp) {
    if (sp < 0.8) return;
    for (let i = 0; i < this.pins.length; i++) {
      const q = this.pins[i]; if (q.down) continue;
      const dx = q.x - b.x, dz = q.z - b.z, d = Math.hypot(dx, dz) || 1e-3;
      if (d > b.r * 0.85 + BOWL.body) continue;
      const k = Math.max(2.5, Math.min(9, sp * 0.95));
      this.topple(i, (b.vx / sp * 0.8 + dx / d * 0.75) * k, (b.vz / sp * 0.8 + dz / d * 0.75) * k, b.by);
      b.vx *= 0.955; b.vz *= 0.955;
    }
  }
  topple(i, vx, vz, by) {
    const q = this.pins[i]; q.down = true; q.vx = vx; q.vz = vz;
    if (!this.game) this.game = { by, t: 0, told: false };
    this.room.broadcast({ t: 'pg', i, x: r2(q.x), z: r2(q.z), vx: r2(vx), vz: r2(vz) });
  }
  tickPins(dt) {
    const G = this.game; if (!G) return;
    G.t += dt;
    this.pins.forEach((q) => {
      if (!q.down || !slidePenguin(q, dt)) return;
      // penguins knock over penguins
      const sp = Math.hypot(q.vx, q.vz); if (sp < 1.2) return;
      this.pins.forEach((o, j) => { if (o.down) return; const dx = o.x - q.x, dz = o.z - q.z, d = Math.hypot(dx, dz) || 1e-3; if (d < BOWL.body * 2) { this.topple(j, q.vx * 0.55 + dx / d * sp * 0.4, q.vz * 0.55 + dz / d * sp * 0.4, G.by); q.vx *= 0.7; q.vz *= 0.7; } });
    });
    const n = this.pins.filter((q) => q.down).length;
    if (!G.told && (G.t > BOWL.settle || (n === PINS.length && G.t > 1))) {
      G.told = true; G.t = BOWL.settle;
      const p = this.room.players.get(G.by), rec = n > this.best; this.best = Math.max(this.best, n);
      this.room.broadcast({ t: 'bowl', n, by: G.by, name: p ? p.name : '', best: this.best, rec: rec ? 1 : 0 });
      if (p) {
        const strike = n === PINS.length, first = strike && !p.struck; if (strike) p.struck = true;
        // (a moment later, so a level-up doesn't talk over the score)
        this.room.later(2.6, () => this.room.reward(p, { xp: n * 3 + (strike ? 20 : 0), coins: first ? 40 : strike ? 12 : Math.floor(n / 2) }, strike ? 'STRIKE!' : 'Bowled over ' + n + (n === 1 ? ' penguin' : ' penguins')));
      }
    }
    if (G.t > BOWL.reset) {
      this.resetPins(); this.room.broadcast({ t: 'pgr' });
      const b = this.balls.find((q) => q.h.bowl); if (b && !b.gone && Math.hypot(b.x - b.h.x, b.z - b.h.z) > 3) this.burst(b, 'crumble');
    }
  }
  // a thrown snowball that hits a giant one sticks to it: a little bigger, a little shove
  ballHit(b, sx, sy, sz, ex, ey, ez) {
    for (let i = 0; i < this.balls.length; i++) {
      const g = this.balls[i]; if (g.gone > 0 || Math.abs(g.x - ex) > 6 || Math.abs(g.z - ez) > 6) continue;
      if (segPointDist(sx, sy, sz, ex, ey, ez, g.x, this.room.world.T.heightAt(g.x, g.z) + g.r * 0.9, g.z) > g.r * 0.95 + b.r) continue;
      const l = Math.hypot(b.vx, b.vz) || 1, k = 0.9 / g.r;
      g.vx += b.vx / l * k; g.vz += b.vz / l * k; g.r = Math.min(ROLL_BALL.rMax, g.r + 0.012);
      this.room.broadcast({ t: 'rh', b: b.key, i, x: r2(ex), y: r2(ey), z: r2(ez) });
      return true;
    }
    return false;
  }
}
