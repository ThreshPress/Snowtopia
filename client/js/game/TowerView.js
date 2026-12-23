// The Lighthouse Climb on the client (v0.31): what moves in it. The Bop Seals and the bells they knock snowballs on
// to, the barrels rolling down the spiral, Gullible's dive lanes and snow plops, the lamp's ice cracking and the light
// bursting out, the basket down, and the sky up on the gallery (a purple evening above a sea of fog). DelveView owns
// the delve's rooms and calls in here; the Room decides everything (shared/sim/delve.js, gull.js).
import { Node, Material } from '../engine/scene.js';
import { GB, withQuality } from '../engine/geometry.js';
import { dw, roomOf, roomY, alongPath } from '../../../shared/world/delves.js';
import { GULL } from '../../../shared/sim/gull.js';
import { buildSeal, buildBell, buildBarrel, buildLampIce, buildLampCracks, buildLampLight, buildLampDark, buildBeam, buildLane, buildBasket } from '../assets/procedural/lighthouse.js';
import { Spring } from './anim.js';
import { CharacterView } from './CharacterView.js';

const R = Math.random, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ICE = [0.72, 0.9, 1], SNOWC = [0.95, 0.97, 1], GOLD = [1, 0.85, 0.4];
export const EVENING = 0.763; // the time of day it always is up on the gallery

export class TowerView {
  constructor(dv, D, V, S) {
    this.dv = dv; this.g = dv.g; this.D = D; this.V = V; this.t = 0;
    const g = this.g, a = g.assets, M = g.world_view.mats, soft = g.world_view.soft, key = (k) => 'delve:' + D.id + ':' + k, ay = this.ay = roomY(roomOf(D, D.arena.room));
    const geo = (k, f, cr = 50) => a.cached(key(k), () => withQuality({ bevel: soft }, () => f().smoothNormals(cr)));
    // the sea of fog and the rooftops (only while you're up where you can see out)
    this.sky = new Node(a.cached(key('sky'), () => S.sky.smoothNormals(80)), dv.mat); this.sky.visible = false; this.sky.cull = false; V.node.add(this.sky);
    this.seals = D.seals.map((q, i) => {
      const n = new Node(geo('seal', buildSeal, 70), dv.mat), yaw = Math.atan2(q.to[0] - q.x, q.to[2] - q.z);
      n.setPos(q.x, -0.12, q.z); n.setRot(0, yaw, 0); V.node.add(n);
      return { n, q, i, yaw, bop: new Spring(190, 0.28), look: yaw };
    });
    this.bells = D.bells.map((q) => { const n = new Node(geo('bell', buildBell, 60), dv.mat); n.setPos(q.x, q.y + 0.62, q.z); V.node.add(n); return { n, q, sw: new Spring(26, 0.07), sz: new Spring(30, 0.08), on: false }; });
    this.barrelGeo = geo('barrel', () => buildBarrel(D.barrels.r)); this.barrels = [];
    // the lamp: dark glass in a block of ice, three lots of cracks, the light, and its two long beams
    const l = D.lamp, at = (n) => { n.setPos(l.x, ay, l.z); V.node.add(n); return n; };
    this.iceMat = g.mats.iceBlock.clone(); this.iceMat.alpha = 0.66; this.ice = at(new Node(geo('lampIce', () => buildLampIce(l)), this.iceMat)); this.dark = at(new Node(geo('lampDark', () => buildLampDark(l)), dv.mat));
    this.light = at(new Node(a.cached(key('lampLight'), () => buildLampLight(l)), M.flame)); this.light.visible = false;
    this.cracks = [0, 1].map((k) => { const n = at(new Node(a.cached(key('lampCracks' + k), () => buildLampCracks(l, k)), M.flame)); n.visible = false; return n; });
    this.beam = new Node(a.cached(key('beam'), () => buildBeam(70)), new Material({ unlit: true, transparent: true, additive: true, depthWrite: false, castShadow: false, receiveShadow: false, alpha: 0, cull: false, tint: [0.62, 0.55, 0.38] }));
    this.beam.setPos(l.x, ay + 2.6, l.z); this.beam.visible = false; this.beam.cull = false; V.node.add(this.beam);
    this.k = 0; this.crackN = 0; this.shake = 0; this.beamA = 0;
    // dive lanes, snow plops, their shadows
    this.lane = new Node(a.cached(key('lane'), buildLane), new Material({ unlit: true, transparent: true, depthWrite: false, castShadow: false, receiveShadow: false, alpha: 0, cull: false })); this.lane.visible = false; this.lane.order = 2; V.node.add(this.lane);
    this.plopGeo = a.cached('delve:slide', () => { const q = new GB(); q.sphere(0, 0, 0, 1, '#ffffff', { detail: 2, noise: 0.18, jitter: 0.03 }); return q.smoothNormals(70); });
    this.plops = [];
    // the basket down, once it's all over
    const b = buildBasket(); V.lift.setPos(D.lift[0], ay, D.lift[1]); V.lift.setRot(0, Math.atan2(-D.lift[0], 82 - D.lift[1]) + Math.PI / 2, 0); V.liftSpin = false;
    V.lift.add(new Node(a.cached(key('basket'), () => b.g.smoothNormals(50)), dv.mat), new Node(a.cached(key('basketGlow'), () => b.gl), M.flame));
  }
  // where things stand (from the Room's 'dv' message)
  apply(s, prev, instant) {
    this.bells.forEach((B, i) => { B.on = !!((s.bl || 0) & (1 << i)); });
    this.crackN = s.lh || 0; if (instant || !prev) this.k = s.w ? 1 : 0;
    if (!s.a) { for (const b of this.barrels) this.V.node.remove(b.n); this.barrels.length = 0; for (const q of this.plops) this.V.node.remove(q.n); this.plops.length = 0; }
  }
  at(x, y, z) { return dw(this.D, x, y, z); }
  boss() { return this.g.players.get(this.dv.st[this.D.id].bs); }

  // a snowball went off a seal's nose (seen by everyone who sees the ball: Snowballs.update)
  onBop(b, c) {
    const S = this.seals[c.i]; if (!S) return;
    S.bop.kick(7.5); const g = this.g;
    g.audio.play('boing', { pos: [b.x, b.y, b.z], vol: 0.55, pitch: 1.35 + c.i * 0.12 }); g.audio.play('arf', { pos: [b.x, b.y, b.z], vol: 0.6, pitch: 1 + c.i * 0.12 });
    g.effects.sparkle(b.x, b.y, b.z, [1, 1, 1], 8, 0.5);
    if (b.owner === (g.me && g.me.id) && this.dv.once('bop')) this.dv.callout(this.D, 'Bop! The seals knock your snowballs on for you');
  }

  fx(m, here) {
    const g = this.g, E = g.effects, A = g.audio, D = this.D, [ox, oy, oz] = D.origin, ay = this.ay, view = (id) => { const p = g.players.get(id); return p && p.view; };
    if (m.k === 'bell') {
      const B = this.bells[m.i]; if (!B) return true;
      B.sw.kick(4.5); B.sz.kick((R() - 0.5) * 3); const p = this.at(B.q.x, B.q.y, B.q.z);
      A.play('shipbell', { pos: p, vol: 1, pitch: [1, 1.19, 1.5][m.i % 3] }); E.sparkle(p[0], p[1], p[2], GOLD, 26, 1.3); E.ring && 0;
      if (here) { g.ui.float('DING!', p[0], p[1] + 0.8, p[2], '#ffe08a', 'crit'); if (!m.again && m.n < D.bells.length) this.dv.callout(D, `Ding! ${m.n} of ${D.bells.length} bells`); }
      return true;
    }
    if (m.k === 'barrel') { const n = new Node(this.barrelGeo, this.dv.mat); this.V.node.add(n); this.barrels.push({ n, id: m.n, d: 0, spin: 0 }); if (here) { const p = this.at(...D.barrels.path[0]); A.play('thump', { pos: p, vol: 0.8, pitch: 0.7 }); if (this.dv.once('barrel')) this.dv.callout(D, 'Barrels! Jump them, or burst them with a snowball', 'bad'); } return true; }
    if (m.k === 'burst') {
      const i = this.barrels.findIndex((b) => b.id === m.n); if (i >= 0) { this.V.node.remove(this.barrels[i].n); this.barrels.splice(i, 1); }
      this.burstFx(m.x, m.y, m.z); return true;
    }
    if (m.k === 'aim') {
      const p = view(m.id); A.play('squawk', { pos: p ? [p.root.pos[0], p.root.pos[1], p.root.pos[2]] : undefined, vol: 0.9 });
      if (here && this.dv.once('aim')) this.dv.callout(D, 'He\'s going to dive! Step out of the way', 'bad');
      return true;
    }
    if (m.k === 'dive') {
      const dx = m.x1 - m.x0, dz = m.z1 - m.z0, l = Math.hypot(dx, dz) || 1, cut = Math.min(l * 0.25, 4); // (drawn from where he gets low)
      this.lane.setPos(m.x0 - ox + (dx / l) * cut, ay + 0.03, m.z0 - oz + (dz / l) * cut); this.lane.setRot(0, Math.atan2(dx, dz), 0); this.lane.setScale(1.7, 1, l - cut + 0.6);
      this.laneT = m.in + m.ft; this.laneD = this.laneT; A.play('whoosh', { pos: [m.x1, m.y + 1, m.z1], vol: 0.55, pitch: 0.8 });
      return true;
    }
    if (m.k === 'stuck') { E.puff(m.x, m.y + 0.2, m.z, 1.4, 26); E.chips(m.x, m.y, m.z, 8); A.play('boomph', { pos: [m.x, m.y, m.z], vol: 0.9 }); A.play('twang', { pos: [m.x, m.y, m.z], vol: 0.9, pitch: 0.6 }); if (here) { g.kick(0.5); if (this.dv.once('stuck')) this.dv.callout(D, 'His beak\'s stuck! Pelt him with snowballs!'); } return true; }
    if (m.k === 'bonk') {
      const v = view(m.id), p = g.players.get(m.id); if (v && v.mob) v.mob.event('bonk'); if (p) { p.warmth = m.w; E.stars.orbit(() => g.headOf(p), 6, GOLD, 3, 0.9, 0.2); }
      A.play('bonk', { pos: [m.x, m.y, m.z], vol: 1, pitch: 0.7 }); A.play('shipbell', { pos: [m.x, m.y, m.z], vol: 0.7, pitch: 0.55 }); this.shake = 1;
      E.shatter(m.x, m.y - 1, m.z, m.n ? 3 : 1.6); if (m.n) A.play('shatter', { pos: [m.x, m.y, m.z], vol: 0.9 });
      if (here) { g.kick(0.8); g.ui.float('CLANG!', m.x, m.y + 2.2, m.z, '#ffe08a', 'crit'); if (m.n && m.n < GULL.bonks) this.dv.callout(D, `The lamp's ice is cracking! ${m.n} of ${GULL.bonks}`); else if (!m.n && this.dv.once('bonk0')) this.dv.callout(D, 'Clang! Straight into the lamp'); }
      return true;
    }
    if (m.k === 'free') { const v = view(m.id); if (v) { const p = v.root.pos; E.puff(p[0], p[1] + 0.3, p[2], 0.9, 12); A.play('pop', { pos: [p[0], p[1], p[2]], vol: 0.9, pitch: 0.6 }); } return true; }
    if (m.k === 'screech') { A.play('squawk', { vol: 0.9, pitch: 0.85 }); if (here && this.dv.once('drops')) this.dv.callout(D, 'Look out below! Keep off the shadows', 'bad'); return true; }
    if (m.k === 'cross') { if (here) g.ui.banner('Snowballs just bounce off him!', 'Get the lamp behind you, then dodge: let HIM crack the ice'); A.play('squawk', { vol: 1, pitch: 0.75 }); return true; }
    if (m.k === 'plop') {
      const n = new Node(this.plopGeo, this.dv.mat), mk = new Node(this.V.markGeo, this.dv.mat); mk.setPos(m.x - ox, ay + 0.02, m.z - oz); mk.setScale(1.5, 1, 1.5); this.V.node.add(n, mk);
      this.plops.push({ n, mk, x: m.x - ox, z: m.z - oz, h: m.h - oy, t: 0, ft: m.ft }); return true;
    }
    if (m.k === 'lamp') {
      const l = D.lamp, p = this.at(l.x, ay + 2.5, l.z);
      E.shatter(p[0], p[1] - 2, p[2], 5); for (let i = 0; i < 60; i++) { const a = R() * 6.28, q = 2 + R() * 9; E.glow.add(p[0], p[1], p[2], Math.sin(a) * q, (R() - 0.3) * 5, Math.cos(a) * q, 1.2 + R() * 0.6, 0.14, R() < 0.6 ? GOLD : [1, 1, 0.9], { grav: 1, drag: 1.2 }); }
      E.ring(p[0], p[1] - 2.4, p[2], 13, GOLD); A.play('shatter', { pos: p, vol: 1 }); A.play('fanfare', { vol: 0.9 }); A.play('discover', { vol: 0.8 });
      if (here) { g.ui.banner(D.text.escaped[0], D.text.escaped[1]); g.kick(0.9); }
      const v = m.id && view(m.id); if (v) { E.puff(v.root.pos[0], v.root.pos[1] + 2, v.root.pos[2], 3, 50); if (v.mob) setTimeout(() => v.mob.event('shrug'), 5200); }
      return true;
    }
    return false;
  }
  burstFx(x, y, z) {
    const E = this.g.effects; E.puff(x, y, z, 1.2, 26); E.chips(x, y, z, 10);
    for (let i = 0; i < 12; i++) E.soft.add(x, y + 0.2, z, (R() - 0.5) * 6, 2 + R() * 4, (R() - 0.5) * 6, 1, 0.13 + R() * 0.07, SNOWC, { grav: 14, drag: 0.4, a: 1 });
    this.g.audio.play('crumble', { pos: [x, y, z], vol: 0.7, pitch: 1.4 }); this.g.audio.play('boomph', { pos: [x, y, z], vol: 0.6, pitch: 1.3 });
  }

  update(dt, s, vis, lit) {
    const g = this.g, E = g.effects, D = this.D, [ox, oy, oz] = D.origin, me = g.me && g.me.m, cam = g.cam.pos, ay = this.ay; this.t += dt;
    // up on the steps and the gallery you can see out
    if (vis && !this.warm && me && me.z - oz > 44.5) { this.warm = 1; new CharacterView(g, { id: '', char: 'gull', cos: {}, imp: true, boss: 'gull' }).dispose(); } // (Gullible's model made ready while you're in the den, not as he swoops in)
    const cz = cam[2] - oz, out = vis && cz > 56.6 && cam[1] - oy > 9; this.sky.visible = out; this.out = out;
    // the seals bob and watch you (nose to the bell they're minding); a bop tips them right back
    if (vis) this.seals.forEach((S, i) => {
      const k = S.bop.step(0, dt), near = me && Math.hypot(me.x - ox - S.q.x, me.z - oz - S.q.z) < 14 && me.y - oy < 5;
      const want = near ? S.yaw + clamp(((Math.atan2(me.x - ox - S.q.x, me.z - oz - S.q.z) - S.yaw + 9.4248) % 6.2832) - 3.1416, -1.25, 1.25) : S.yaw;
      if (Math.abs(k) > 0.08) S.look += (S.yaw - S.look) * Math.min(1, dt * 14); // (round to the bell for the bop)
      S.look += (want - S.look) * Math.min(1, dt * 3);
      S.n.setPos(S.q.x, -0.12 + Math.sin(this.t * 1.7 + i * 2) * 0.05 + Math.max(0, k) * 0.35, S.q.z); S.n.setRot(-k * 0.5 + Math.sin(this.t * 2.1 + i) * 0.03, S.look, Math.sin(this.t * 1.3 + i * 1.7) * 0.06); S.n.setScale(1 - k * 0.08, 1 + k * 0.16, 1 - k * 0.08);
    });
    // bells swing; the ones still to ring glint now and then
    if (vis) for (const B of this.bells) { B.n.setRot(B.sw.step(0, dt) * 1.0, 0, B.sz.step(0, dt)); if (!B.on && R() < dt * 2.2) { const p = this.at(B.q.x + (R() - 0.5), B.q.y - 0.2 + R() * 0.8, B.q.z + (R() - 0.5)); E.glow.add(p[0], p[1], p[2], 0, 0.2, 0, 0.7, 0.13, GOLD, { grav: 0, drag: 1 }); } }
    // barrels: round and down (the Room rolls the same path)
    const P = D.barrels;
    this.barrels = this.barrels.filter((b) => {
      b.d += dt * P.speed; const q = alongPath(P.path, b.d);
      if (!q) { this.V.node.remove(b.n); if (vis) { const e = P.path[P.path.length - 1]; this.burstFx(...this.at(e[0], e[1] + 0.5, e[2])); } return false; }
      b.spin += dt * P.speed / P.r; const yaw = Math.atan2(q[3], q[4]); b.yaw = b.yaw === undefined ? yaw : b.yaw + Math.atan2(Math.sin(yaw - b.yaw), Math.cos(yaw - b.yaw)) * Math.min(1, dt * 8);
      b.n.setPos(q[0], q[1] + P.r + Math.abs(Math.sin(b.d * 3.1)) * 0.07, q[2]); b.n.setRot(b.spin, b.yaw, 0);
      if (vis && Math.floor(b.d / 0.83) !== b.stp) { b.stp = Math.floor(b.d / 0.83); g.audio.play('thump', { pos: this.at(q[0], q[1], q[2]), vol: 0.35, pitch: 1.3 }); }
      return true;
    });
    // the dive lane fades in, then out as he goes by
    if (this.laneT > 0) { this.laneT -= dt; const k = 1 - this.laneT / this.laneD; this.lane.visible = vis; this.lane.mat.alpha = 0.62 * Math.min(1, k * 7) * Math.min(1, this.laneT * 5) * (0.8 + 0.2 * Math.sin(this.t * 24)); } else this.lane.visible = false;
    this.plops = this.plops.filter((q) => {
      q.t += dt; const k = q.t / q.ft;
      if (k >= 1) { this.V.node.remove(q.n); this.V.node.remove(q.mk); if (vis) { const p = this.at(q.x, ay, q.z); E.puff(p[0], p[1] + 0.2, p[2], 1.5, 22); E.ring(p[0], p[1], p[2], 1.6, SNOWC); g.audio.play('splat', { pos: p, vol: 0.9, pitch: 0.7 }); } return false; }
      q.n.setPos(q.x, ay + 0.4 + (q.h - ay - 0.4) * (1 - k * k), q.z); q.n.setScale(0.62, 0.62 * (1 + k * 0.25), 0.62); q.n.setRot(q.t * 5, q.t * 3, 0); const ms = 1.75 - k * 0.75; q.mk.setScale(ms, 1, ms);
      return true;
    });
    // the lamp: the ice glows as it cracks; then it's gone, the light's up and the beams go round
    this.k += ((s.w ? 1 : 0) - this.k) * Math.min(1, dt * (s.w ? 5 : 20)); this.shake = Math.max(0, this.shake - dt * 2.2);
    const l = D.lamp, sh = Math.sin(this.t * 60) * this.shake * 0.07, hum = s.ph === 3 && !s.w ? 1 + Math.sin(this.t * 4) * 0.012 : 1;
    this.ice.visible = this.k < 0.6; this.ice.setPos(l.x + sh, ay, l.z); this.ice.setScale(hum * (1 + this.k * 0.4), Math.max(0.05, hum * (1 - this.k)), hum * (1 + this.k * 0.4));
    this.cracks.forEach((n, i) => { n.visible = this.ice.visible && this.crackN > i; n.setPos(l.x + sh, ay, l.z); });
    this.light.visible = this.k > 0.4; this.dark.visible = !this.light.visible; this.beam.visible = vis && this.k > 0.3;
    this.beamA += dt * 0.7; this.beam.setRot(0, this.beamA, 0); this.beam.mat.alpha = 0.12 * this.k;
    lit.lamp = 0.08 + 0.08 * this.crackN + (s.ph === 3 && !s.w ? 0.05 * Math.sin(this.t * 4) : 0) + 0.4 * this.k;
    // Gullible: his true size once the paint's off him; frost glitters off his wings before that
    const G = this.boss();
    if (G && G.view.mob) { G.view.mob.shrink = !!s.w; if (vis && !s.w && R() < dt * 9) E.glow.add(G.x + (R() - 0.5) * 4, G.y + 1 + R() * 1.6, G.z + (R() - 0.5) * 4, 0, -0.5, 0, 1.1, 0.09, ICE, { grav: 0.6, drag: 1 }); }
    // wind and a little spindrift on the gallery, smoke from the den's chimney
    if (out && me) {
      if (R() < dt * 16) { const a = R() * 6.28, q = R() * 13; const p = this.at(Math.sin(a) * q, ay + 0.2 + R() * 3, 82 + Math.cos(a) * q); if (Math.hypot(p[0] - cam[0], p[1] - cam[1], p[2] - cam[2]) > 3) E.soft.add(p[0], p[1], p[2], 2.6, -0.3, 1.1, 1.8, 0.05 + R() * 0.04, [1, 1, 1], { grav: 0.3, drag: 0.1, a: 0.8 }); }
      if (R() < dt * 4) { const p = this.at(-5.4, 18.6, 52.6); E.soft.add(p[0], p[1], p[2], 0.7, 1.2, 0.3, 3, 0.5, [0.86, 0.86, 0.92], { grav: -0.2, drag: 0.4, grow: 1.4, a: 0.4 }); }
    }
  }
}
