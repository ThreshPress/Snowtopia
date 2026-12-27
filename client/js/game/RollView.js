// Giant snowballs and the bowling penguins on your screen (v0.25). The Room decides what happened (shared/sim/Roll.js);
// this rolls the balls smoothly between its messages with the same physics, answers your own push at once, and draws
// it all cheaply: one mesh per ball, and all ten penguins in two instanced draws that switch off when far away.
import { Node, Material, Instanced } from '../engine/scene.js';
import { GB, withQuality } from '../engine/geometry.js';
import { m4 } from '../engine/math3d.js';
import { ROLL_BALL, ROLL_HOMES, BOWL, PINS, stepRoll, pushRoll, slidePenguin } from '../../../shared/world/roll.js';

const R = Math.random, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const PARTY = [[1, 0.36, 0.5], [0.24, 0.86, 0.52], [1, 0.79, 0.24], [0.24, 0.6, 1]], SHOULDER = [0.27, 0.62, 0];

function ballGeo() {
  const g = new GB();
  // packed snow in slightly different whites (so you can see it turn), with twigs and needles picked up on the way
  g.sphere(0, 0, 0, 1, (x, y, z) => (Math.sin(x * 5.1 + y * 3.3) * Math.cos(z * 4.7 - y * 2.1) > 0.25 ? '#d3e0f1' : '#f3f7fd'), { detail: 3, noise: 0.07, jitter: 0.02 });
  for (let k = 0; k < 9; k++) {
    const a = k * 2.4, t = Math.acos(1 - 2 * (k + 0.5) / 9), x = Math.sin(t) * Math.cos(a), y = Math.cos(t), z = Math.sin(t) * Math.sin(a);
    g.pushT(x * 0.97, y * 0.97, z * 0.97, a, t, k); g.box(0, 0, 0, 0.035, 0.05, 0.26, k % 3 ? '#6b4a32' : '#2f7d5b', { jitter: 0, bevel: 0 }); g.pop();
  }
  return g.smoothNormals(75);
}
export function penguinGeo() {
  const g = new GB(), dark = '#2b3350', white = '#f8fafd', beak = '#ffab3d';
  g.sphere(0, 0.42, 0, 0.32, dark, { detail: 2, sx: 0.95, sy: 1.3, sz: 0.92, jitter: 0 });
  g.sphere(0, 0.38, 0.075, 0.27, white, { detail: 1, sx: 0.92, sy: 1.27, sz: 0.97, jitter: 0 });
  g.sphere(0, 0.93, 0.01, 0.235, dark, { detail: 2, jitter: 0 });
  for (const s of [-1, 1]) {
    g.sphere(s * 0.085, 0.93, 0.1, 0.138, white, { detail: 1, sy: 1.1, jitter: 0 });
    g.sphere(s * 0.09, 0.965, 0.218, 0.036, '#161a2c', { detail: 1, jitter: 0 }); g.sphere(s * 0.09 + 0.012, 0.98, 0.248, 0.012, '#ffffff', { detail: 0, jitter: 0 });
    g.sphere(s * 0.12, 0.035, 0.1, 0.1, beak, { detail: 0, sy: 0.4, sz: 1.5, jitter: 0 });
  }
  g.pushT(0, 0.88, 0.2, 0, Math.PI / 2); g.cone(0, 0, 0, 0.055, 0.13, 6, beak, { jitter: 0 }); g.pop();
  g.torus(0, 0.735, 0.01, 0.2, 0.06, 10, 4, '#e8364f', { jitter: 0 });
  g.box(0.13, 0.48, 0.27, 0.1, 0.24, 0.05, '#e8364f', { jitter: 0 });
  return g.smoothNormals(60);
}

export class RollView {
  constructor(game) {
    this.g = game; this.on = false; this.t = 0; this.root = new Node(); game.scene.add(this.root);
    this.balls = []; this.pins = []; this.party = 0; this.m = m4.create(); this.f = m4.create(); this.o = m4.create();
  }
  welcome(m) {
    this.on = !!m; if (!m) { this.root.visible = false; return; }
    const g = this.g, a = g.assets;
    this.root.visible = true;
    if (!this.balls.length) {
      const mat = new Material({ toon: 0, rim: 0.5, spec: 0.12, sparkle: 0.6 }), geo = a.cached('roll:ball', ballGeo);
      this.balls = ROLL_HOMES.map((h) => { const n = new Node(geo, mat); n.maxDist = 130; this.root.add(n); return { h, n, x: h.x, z: h.z, vx: 0, vz: 0, r: ROLL_BALL.r0, gone: false, rot: [1, 0, 0, 0, 1, 0, 0, 0, 1], trk: 0, snd: 0, grow: 1, mine: 0 }; });
      const pm = new Material({ toon: 0, rim: 0.7, spec: 0.25 });
      this.body = new Instanced(a.cached('roll:penguin', () => withQuality({ bevel: 0, detail: 0 }, penguinGeo)), pm, PINS.length); this.wing = new Instanced(a.cached('roll:wing', () => { const q = new GB(); q.sphere(0, -0.17, 0, 0.19, '#2b3350', { detail: 1, sx: 0.28, sz: 0.62, jitter: 0 }); return q.smoothNormals(80); }), new Material({ toon: 0, rim: 0.7, spec: 0.25, castShadow: false }), PINS.length * 2);
      // the grooves they leave: a ribbon of pressed snow with a little lip each side, laid down piece by piece
      const gg = new GB(); gg.box(0, 0, 0, 1.5, 0.02, 1.06, '#b9c9e2', { jitter: 0, bevel: 0 });
      for (const s of [-1, 1]) gg.box(s * 0.8, 0, 0, 0.16, 0.09, 1.06, '#eef3fb', { jitter: 0, bevel: 0 });
      this.trackN = 0; this.track = new Instanced(a.cached('roll:track', () => gg), new Material({ toon: 0, rim: 0.1, castShadow: false }), 160);
      this.root.add(this.body, this.wing, this.track);
    }
    for (const b of m.b) { const q = this.balls[b[0]]; Object.assign(q, { x: b[1], z: b[2], vx: b[3], vz: b[4], r: b[5], gone: !!b[6] }); }
    this.pins = PINS.map((h, i) => ({ h, i, x: m.p[i] ? m.p[i][0] : h.x, z: m.p[i] ? m.p[i][1] : h.z, vx: 0, vz: 0, yaw: -Math.PI / 2, st: m.p[i] ? 'up' : 'home', lie: 0, k: 0, s: 1.25 + ((i * 7) % 5) * 0.06 }));
  }
  near(x, z, d) { const c = this.g.cam.pos; return c[1] < 900 && Math.hypot(c[0] - x, c[2] - z) < d; }

  // ---- from the Room
  on_rb(m) {
    if (!this.on) return;
    for (const [i, x, z, vx, vz, r] of m.b) {
      const b = this.balls[i], ex = x - b.x, ez = z - b.z, far = Math.hypot(ex, ez) > 4;
      // your own push is already ahead of the Room: lean toward its answer rather than jumping to it
      const k = far ? 1 : b.mine > 0 ? 0.12 : 0.35; b.x += ex * k; b.z += ez * k;
      const kv = far ? 1 : b.mine > 0 ? 0.15 : 0.8; b.vx += (vx - b.vx) * kv; b.vz += (vz - b.vz) * kv; b.r += (r - b.r) * 0.5; b.gone = false;
    }
  }
  on_rbx(m) {
    if (!this.on) return;
    const b = this.balls[m.i], g = this.g, E = g.effects, y = g.world.T.heightAt(m.x, m.z), show = this.near(m.x, m.z, 90);
    if (m.k === 'new') { Object.assign(b, { x: m.x, z: m.z, vx: 0, vz: 0, r: m.r, gone: false, grow: 0, full: false }); if (show) { E.puff(m.x, y + 0.4, m.z, 0.9, 12); g.audio.play('pop', { pos: [m.x, y, m.z], vol: 0.5 }); } return; }
    b.gone = true; if (!show) return;
    const boom = m.k === 'boom';
    E.puff(m.x, y + m.r, m.z, m.r * (boom ? 1.7 : 1.1), boom ? 44 : 20); E.shatter(m.x, y, m.z, m.r * 1.2);
    g.audio.play(boom ? 'boomph' : 'crumble', { pos: [m.x, y, m.z], vol: boom ? 1 : 0.5 });
    if (boom && this.near(m.x, m.z, 16)) g.kick(0.5);
  }
  on_rh(m) {
    if (!this.on) return;
    const g = this.g; g.snowballs.pop(m.b, m.x, m.y, m.z, false); g.effects.puff(m.x, m.y, m.z, 0.5, 8);
  }
  on_pg(m) {
    const q = this.pins[m.i]; if (!q) return;
    Object.assign(q, { x: m.x, z: m.z, vx: m.vx, vz: m.vz, st: 'slide', yaw: Math.atan2(m.vx, m.vz) });
    if (!this.near(m.x, m.z, 60)) return;
    const y = this.g.world.T.heightAt(m.x, m.z);
    this.g.audio.play('bonk', { pos: [m.x, y, m.z], vol: 0.6, pitch: 1.2 + R() * 0.5 }); if (R() < 0.6) this.g.audio.play('whee', { pos: [m.x, y, m.z], vol: 0.45, pitch: 1.5 + R() * 0.5 });
    this.g.effects.puff(m.x, y + 0.3, m.z, 0.5, 7);
  }
  on_pgr() { for (const q of this.pins) if (q.st !== 'home') { q.st = 'back'; q.k = 0; } }
  on_bowl(m) {
    const g = this.g, all = m.n === PINS.length;
    this.party = all ? 4 : 1.2;
    for (const q of this.pins) if (q.st === 'slide') { q.st = 'up'; q.vx = q.vz = 0; }
    if (!this.near(BOWL.x, BOWL.z, 70)) return;
    const mine = g.me && m.by === g.me.id, who = mine ? 'You' : m.name || 'The hill';
    if (all && mine) { g.track('strikes'); g.profile.save(); }
    if (all) {
      g.ui.banner('STRIKE!', who + ' bowled over all ten penguins. They want to go again!');
      g.audio.play('fanfare', { vol: 0.8 }); g.effects.fireworks(BOWL.x + 2, g.world.T.heightAt(BOWL.x, BOWL.z), BOWL.z, 3);
      for (const q of this.pins.slice(0, 4)) g.effects.confetti(q.x, -0.4, q.z, PARTY, 12, 3, 5);
    } else { g.ui.callout(m.n + (m.n === 1 ? ' penguin!' : ' penguins!') + (m.rec ? ' Best so far' : ''), 'good'); g.audio.play('ding', { vol: 0.6, pitch: 0.8 + m.n * 0.06 }); }
  }

  // ---- every frame
  update(dt) {
    if (!this.on) return;
    const g = this.g, me = g.me, W = g.world, T = W.T;
    this.t += dt; this.party = Math.max(0, this.party - dt);
    const up = !(me && me.m && me.m.y > 900); this.root.visible = up; if (!up) return;
    for (const b of this.balls) {
      b.n.visible = !b.gone; if (b.gone) continue;
      let y = T.heightAt(b.x, b.z); b.mine = Math.max(0, b.mine - dt);
      const M = me && me.m, close = M && !me.frozen && !me.riding && !me.zip && Math.abs(M.x - b.x) < 5 && Math.abs(M.z - b.z) < 5 && M.y < y + b.r * 1.3 && M.y > y - 1.5;
      if (close && pushRoll(b, M.x, M.z, M.vx, M.vz, dt)) b.mine = 0.4;
      const ox = b.x, oz = b.z; stepRoll(b, dt, W); y = T.heightAt(b.x, b.z);
      if (close) { // it's solid: you can't walk into it
        const dx = M.x - b.x, dz = M.z - b.z, d = Math.hypot(dx, dz) || 1e-3, min = b.r * 0.92 + 0.28;
        if (d < min) { M.x = b.x + dx / d * min; M.z = b.z + dz / d * min; }
      }
      const mx = b.x - ox, mz = b.z - oz, d = Math.hypot(mx, mz), sp = Math.hypot(b.vx, b.vz);
      if (d > 1e-4) this.spin(b.rot, mz / d, -mx / d, d / b.r);
      b.grow = Math.min(1, b.grow + dt * 3);
      b.n.setPos(b.x, y + b.r * 0.93, b.z); b.n.setScale(b.r * (0.2 + 0.8 * b.grow));
      const o = b.rot; b.n.setRot(Math.asin(clamp(-o[5], -1, 1)), Math.atan2(o[2], o[8]), Math.atan2(o[3], o[4]));
      if (!this.near(b.x, b.z, 60)) continue;
      if (sp > 0.6) {
        b.trk += d; b.snd -= dt;
        // the groove it presses into the snow, powder off the back, and a rumble that deepens as it grows
        if (b.trk > b.r * 0.5) {
          if (T.surfaceAt(b.x, b.z) !== 'ice') {
            const len = b.trk, hx = b.vx / sp, hz = b.vz / sp, rise = T.heightAt(b.x + hx * 0.4, b.z + hz * 0.4) - T.heightAt(b.x - hx * 0.4, b.z - hz * 0.4), side = T.heightAt(b.x + hz * 0.4, b.z - hx * 0.4) - T.heightAt(b.x - hz * 0.4, b.z + hx * 0.4);
            m4.compose(this.m, b.x, y + 0.035, b.z, -Math.atan2(rise, 0.8), Math.atan2(hx, hz), Math.atan2(side, 0.8), b.r * 0.8, 1, len * 1.08);
            this.track.set(this.trackN++ % 160, this.m); this.track.count = Math.min(160, this.trackN);
          }
          b.trk = 0;
        }
        if (sp > 4 && R() < dt * 14) g.effects.soft.add(b.x - b.vx / sp * b.r, y + 0.2, b.z - b.vz / sp * b.r, (R() - 0.5) * 2, 1 + R() * 1.5, (R() - 0.5) * 2, 0.6, 0.2 + b.r * 0.12, [0.96, 0.98, 1], { grav: 3, drag: 1.2, grow: 1.3, a: 0.55 });
        if (b.snd <= 0) { b.snd = 0.55; g.audio.play('rollrum', { pos: [b.x, y, b.z], vol: clamp(sp / 14, 0.08, 0.6), pitch: 1.5 - b.r * 0.35 }); }
      }
      if (close && b.mine > 0 && !b.full && b.r > ROLL_BALL.rMax - 0.01) { b.full = true; g.ui.callout('That is one GIANT snowball!', 'good'); }
      if (M && !g.newHere && Math.abs(M.y - y) < 9 && Math.hypot(M.x - b.x, M.z - b.z) < 8) b.h.bowl ? g.ui.toast('Penguin Bowling! Push the giant snowball onto the ice and knock them all over. They love it.', 'tip', 'bowlTip') : g.ui.toast('Run into the giant snowball to roll it. It grows as it goes!', 'tip', 'rollTip');
      // everyone pushing puts both hands on it
      for (const p of g.players.values()) {
        const v = p.view, px = p === me ? M && M.x : p.x, pz = p === me ? M && M.z : p.z, ps = p === me ? M && Math.hypot(M.vx, M.vz) : p.speed;
        if (!v || !v.armL || px === undefined || !(ps > 0.8) || p.frozen || Math.hypot(px - b.x, pz - b.z) > b.r + 0.6) continue;
        const yaw = p === me ? me.yaw : p.yaw; if (Math.cos(wrap(Math.atan2(b.x - px, b.z - pz) - yaw)) < 0.5) continue;
        const w = Math.sin(this.t * 14) * 0.12; v.armL.setRot(-1.45 + w, 0, 0.12); v.armR.setRot(-1.45 - w, 0, -0.12);
      }
    }
    this.penguins(dt);
  }
  // turn a rotation (3 columns: where x, y and z point) about a flat axis (ax, 0, az)
  spin(o, ax, az, a) {
    const c = Math.cos(a), s = Math.sin(a), k = 1 - c;
    const m = [c + ax * ax * k, -az * s, ax * az * k, az * s, c, -ax * s, ax * az * k, ax * s, c + az * az * k], q = o.slice();
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) o[i * 3 + j] = m[i * 3] * q[j] + m[i * 3 + 1] * q[3 + j] + m[i * 3 + 2] * q[6 + j];
  }
  penguins(dt) {
    const show = this.near(BOWL.x, BOWL.z, 85); this.body.visible = this.wing.visible = show; this.body.mat.castShadow = this.near(BOWL.x, BOWL.z, 34); // (their shadows only when you're close enough to see them)
    const g = this.g, me = g.me && g.me.m, lane = this.balls.find((b) => b.h.bowl), t = this.t;
    const coming = lane && !lane.gone && lane.vx > 1 && Math.hypot(lane.x - BOWL.x, lane.z - BOWL.z) < 26;
    let n = 0;
    for (const q of this.pins) {
      let lie = 0, hop = 0, roll = 0, flap = 0.12 + Math.sin(t * 2 + q.i) * 0.06, yaw = q.yaw;
      if (q.st === 'slide') { lie = 1; flap = 1.1 + Math.sin(t * 22 + q.i) * 0.5; if (!slidePenguin(q, dt)) yaw = q.yaw += dt * 2 * Math.sin(t * 3 + q.i); }
      else if (q.st === 'back') { // waddle home
        const dx = q.h.x - q.x, dz = q.h.z - q.z, d = Math.hypot(dx, dz), v = Math.max(1.8, d * 0.9) * dt;
        if (d < 0.08) { q.st = 'home'; q.x = q.h.x; q.z = q.h.z; } else { const k = Math.min(1, v / d); q.x += dx * k; q.z += dz * k; yaw = Math.atan2(dx, dz); roll = Math.sin(t * 13 + q.i) * 0.2; flap = 0.6; }
      } else {
        yaw = me && Math.hypot(me.x - q.x, me.z - q.z) < 22 ? Math.atan2(me.x - q.x, me.z - q.z) : -Math.PI / 2;
        roll = Math.sin(t * 1.7 + q.i * 1.3) * 0.05;
        if (this.party > 0 || coming) { hop = Math.abs(Math.sin(t * 7 + q.i * 0.9)) * (this.party > 0 ? 0.42 : 0.2); flap = 1.3 + Math.sin(t * 26 + q.i) * 0.7; if (this.party > 0) yaw += t * 5; }
      }
      q.yaw += wrap(yaw - q.yaw) * Math.min(1, dt * 9); q.lie += (lie - q.lie) * Math.min(1, dt * 12);
      if (!show) continue;
      const y = g.world.T.heightAt(q.x, q.z) + hop + q.lie * 0.27;
      m4.compose(this.m, q.x, y, q.z, q.lie * Math.PI / 2, q.yaw, roll, q.s, q.s, q.s); this.body.set(n, this.m);
      for (const s of [-1, 1]) { m4.compose(this.f, s * SHOULDER[0], SHOULDER[1], 0, 0, 0, s * flap, 1, 1, 1); m4.mul(this.o, this.m, this.f); this.wing.set(n * 2 + (s > 0 ? 1 : 0), this.o); }
      n++;
    }
    this.body.count = n; this.wing.count = n * 2;
  }
  dispose() { this.g.scene.remove(this.root); }
}
