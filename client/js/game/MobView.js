// The Cookie Knight, the Snow Mole and the Hat Bandit on your screen (v0.29): what everyone sees and hears when one of
// them does something ('mob' messages and hits that a cookie or a heap of snow took), the trail a mole leaves, giggles,
// hats that fly home, and a tip the first time you meet each one. Rules: shared/sim/Mobs.js. Poses: MobRig.js.
import { Node, Material, Instanced } from '../engine/scene.js';
import { GB } from '../engine/geometry.js';
import { m4 } from '../engine/math3d.js';
import { ANIM } from '../../../shared/constants.js';
import { MOBS } from '../../../shared/content/mobs.js';
import { CharacterView } from './CharacterView.js';

const R = Math.random, COOKIE = [[0.87, 0.62, 0.32], [0.62, 0.36, 0.17], [1.05, 0.98, 0.92], [0.94, 0.8, 0.58]], SNOW = [1, 1.02, 1.06], GOLD = [1, 0.85, 0.3];
const TRAIL = 90;

export class MobView {
  constructor(game) {
    this.g = game; this.hats = new Map(); this.flying = []; this.trail = []; this.trailN = 0; this.m = m4.create(); this.on = !!(game.mode && game.mode.imps);
    if (!this.on) return;
    // the furrow: little clods of turned-over snow, all in one draw (and none at all when no mole is about)
    const g = new GB(); g.sphere(0, 0, 0, 1, '#eef4fc', { detail: 1, sy: 0.62, noise: 0.2, jitter: 0.02 });
    this.clods = new Instanced(game.assets.cached('mob:clod', () => g.smoothNormals(70)), new Material({ toon: 0, rim: 0.5, spec: 0.1, castShadow: false }), TRAIL);
    this.clods.count = 0; game.scene.add(this.clods);
    // the bandit's model takes a moment to make: do it now, while the world is loading, not when he turns up
    new CharacterView(game, { id: '_', char: 'bandit', cos: {}, imp: true }).dispose();
  }
  dispose() { if (this.clods) this.g.scene.remove(this.clods); for (const f of this.flying) this.g.scene.remove(f.n); }
  // still sneaking about: no name over his head and no dot on the map (you'll have to spot him yourself)
  sneaking(p) { return p.info.char === 'bandit' && !this.hats.has(p.id) && p.anim !== ANIM.dizzy && p.anim !== ANIM.panic && !p.frozen && !p.hurt; }
  myThief() { const me = this.g.me; if (!me) return null; for (const [t, v] of this.hats) if (v === me.id) return this.g.players.get(t) || null; return null; }
  at(p) { return [p.x, p.y, p.z]; }
  tip(kind) { this.g.ui.toast(MOBS[kind].tip, 'tip', 'mob_' + kind); }

  // a snowball that a cookie or a heap of snow took
  onHit(m, v, byMe, ball) {
    const g = this.g, fx = g.effects, rig = v && v.view.mob; if (!rig) return;
    v.view.ex = null;
    if (m.f === 'cookie') {
      const big = !!(ball && ball.c >= 0.95);
      rig.thud(big ? 2 : 1); if (m.ck !== rig.ck && m.ck < 4) rig.setCookie(m.ck);
      const floor = fx.floorAt(m.x, m.y, m.z), n = big ? 12 : 6;
      for (let i = 0; i < n; i++) { const a = R() * 6.28, q = 1.4 + R() * 2.6; fx.chunks.add(m.x, m.y, m.z, Math.cos(a) * q, 1.5 + R() * 3, Math.sin(a) * q, 0.03 + R() * 0.05, COOKIE[i % 4], { floor }); }
      g.audio.play('cookie', { pos: [m.x, m.y, m.z], vol: 0.75, pitch: 1 - m.ck * 0.06 });
      if (byMe) { g.ui.float(['Crunch!', 'Crunch!', 'Nibble!', 'Crack!', 'CRUMBLE!'][m.ck], m.x, m.y + 0.6, m.z, '#ffd9a0', big || m.ck > 2); g.ui.hitmarker(false); this.tip('knight'); }
    } else {
      rig.knockT = 0.3; rig.pop.kick(-4);
      for (let i = 0; i < 6; i++) { const a = R() * 6.28; fx.chunks.add(m.x, m.y, m.z, Math.cos(a) * 1.8, 2 + R() * 2, Math.sin(a) * 1.8, 0.05 + R() * 0.05, SNOW, { floor: v.y }); }
      g.audio.play('thump', { pos: [m.x, m.y, m.z], vol: 0.7, pitch: 1.3 });
      if (byMe) { g.ui.float('Thump!', m.x, m.y + 0.8, m.z, '#dcecff'); g.ui.hitmarker(false); this.tip('mole'); }
    }
  }

  onMsg(m) {
    const g = this.g, fx = g.effects, p = m.id ? g.players.get(m.id) : null, me = g.me, mine = me && m.by === me.id, rig = p && p.view.mob, q = p && this.at(p);
    if (rig && m.k !== 'hatback' && m.k !== 'crumbs') rig.event(m.k);
    switch (m.k) {
      case 'broke': {
        if (!p) return; rig.setCookie(4);
        const x = q[0] + Math.sin(p.yaw) * 0.55, z = q[2] + Math.cos(p.yaw) * 0.55, y = q[1] + 0.6, floor = fx.floorAt(x, y, z);
        for (let i = 0; i < 26; i++) { const a = R() * 6.28, v = 1.5 + R() * 3.6; fx.chunks.add(x + (R() - 0.5) * 0.6, y + (R() - 0.3) * 0.7, z + (R() - 0.5) * 0.6, Math.cos(a) * v, 2 + R() * 4.2, Math.sin(a) * v, 0.05 + R() * 0.1, COOKIE[i % 4], { floor, life: 2.6 + R() * 2, stretch: 1.5 }); }
        fx.puff(x, y, z, 0.8, 12); fx.starBurst(x, y + 0.4, z, [[1, 0.82, 0.4], [1, 1, 1]], 6, 4.5, 0.12, 0.7);
        fx.stars.orbit(() => g.headOf(p), 5, GOLD, MOBS.knight.dizzy + 0.2, 0.42, 0.11);
        g.audio.play('cookiebreak', { pos: q, vol: 0.9 });
        if (mine) { g.ui.pop('COOKIE CRUMBLED!', 'pdodge'); g.hitStop(0.07); g.kick(0.6, 0, -2.5); g.track('cookies'); }
        break;
      }
      case 'crumbs': if (mine) { if (m.wa !== undefined) me.warmth = m.wa; setTimeout(() => { if (g.me !== me || !g.alive) return; const c = g.posOf(me); g.ui.float('Warm crumbs! +' + MOBS.knight.crumbs, c[0], c[1] + 2.1, c[2], '#ffc27a'); }, 700); } break;
      case 'bumpw': if (q) g.audio.play('jump', { pos: q, vol: 0.35, pitch: 0.7 }); break;
      case 'bump': if (q) { fx.puff(q[0], q[1], q[2], 0.5, 8); g.audio.play('gust', { pos: q, vol: 0.4 }); } break;
      case 'rise': if (q) g.audio.play('dig', { pos: q, vol: 0.8, pitch: 1.25 }); break;
      case 'up': case 'boop': {
        if (!p) return;
        if (m.x !== undefined) q[0] = m.x, q[1] = m.y, q[2] = m.z;
        const floor = q[1];
        for (let i = 0; i < 18; i++) { const a = R() * 6.28, v = 1.6 + R() * 2.6; fx.chunks.add(q[0] + Math.cos(a) * 0.3, q[1] + 0.35, q[2] + Math.sin(a) * 0.3, Math.cos(a) * v, 2.5 + R() * 3.6, Math.sin(a) * v, 0.05 + R() * 0.09, SNOW, { floor }); }
        fx.puff(q[0], q[1] + 0.2, q[2], 0.8, 12);
        g.audio.play('popup', { pos: q, vol: 0.85 });
        if (m.k === 'up') { this.near(p, 12) && this.tip('mole'); break; }
        fx.starBurst(q[0], q[1] + 0.9, q[2], [GOLD, [1, 1, 1]], 7, 5, 0.13, 0.7); fx.stars.orbit(() => g.headOf(p), 5, GOLD, MOBS.mole.dizzy, 0.4, 0.11);
        g.audio.play('bonk', { pos: q, vol: 0.6, pitch: 1.25 }); g.audio.play('boing', { pos: q, vol: 0.5, pitch: 1.2 });
        if (mine) { g.ui.pop('BOOP!', 'pdodge'); g.hitStop(0.05); g.track('boops'); if (navigator.vibrate && g.ui.isTouch) try { navigator.vibrate(18); } catch (e) { /* ignore */ } }
        break;
      }
      case 'dive': if (q) { fx.puff(q[0], q[1] + 0.1, q[2], 0.7, 10); g.audio.play('dig', { pos: q, vol: 0.7 }); } break;
      case 'statue': if (this.near(p, 14)) g.audio.play('tink', { pos: q, vol: 0.5, pitch: 0.8 }); break;
      case 'dash': if (q) { fx.puff(q[0], q[1], q[2], 0.5, 8); this.giggle(p, 1.15); } break;
      case 'nope': if (q) { fx.starBurst(q[0], q[1] + 1, q[2], [[0.6, 0.92, 1], [1, 1, 1]], 6, 4, 0.1, 0.6); g.audio.play('boing', { pos: q, vol: 0.6 }); if (me && m.v === me.id) g.ui.pop('Hands off my hat!', 'dodge'); } break;
      case 'snatch': {
        if (!p) return; this.hats.set(p.id, m.v); this.giggle(p, 1);
        const v = g.players.get(m.v); if (v) { const h = g.headOf(v); fx.starBurst(h[0], h[1], h[2], [GOLD, [1, 1, 1]], 6, 4, 0.11, 0.6); }
        g.audio.play('yoink', { pos: q, vol: 0.9 });
        if (me && m.v === me.id) { g.ui.pop('HEY! MY HAT!', 'dodge'); g.kick(0.5, 0, 0); g.ui.toast(MOBS.bandit.tip, 'tip'); }
        else if (v) g.ui.toast('The Hat Bandit has ' + v.info.name + "'s hat! Snowball him!", 'tip');
        break;
      }
      case 'taunt': if (p) this.giggle(p, 1.05); break;
      case 'hatback': this.home(m, p, mine); break;
      case 'gone': { const c = [m.x, m.y, m.z]; fx.puff(c[0], c[1], c[2], 0.9, 18); for (let i = 0; i < 10; i++) { const a = R() * 6.28; fx.chunks.add(c[0], c[1] + 0.2, c[2], Math.cos(a) * 2, 2 + R() * 3, Math.sin(a) * 2, 0.06 + R() * 0.06, SNOW, { floor: c[1] }); } g.audio.play('dig', { pos: c, vol: 0.8 }); break; }
      default:
    }
  }
  near(p, d) { const m = this.g.me && this.g.me.m; return !!(p && m && Math.hypot(p.x - m.x, p.z - m.z) < d && Math.abs(p.y - m.y) < 6); }
  giggle(p, pitch) { if (!p) return; this.g.audio.play('giggle', { pos: this.at(p), vol: 0.8, pitch }); if (this.near(p, 22)) this.g.ui.float('hee hee!', p.x, p.y + p.view.height + 0.35, p.z, '#e8dcff'); p.giggleAt = this.g.now; }

  // a hat goes home: it flies back in an arc and lands on the head it belongs to
  home(m, p, mine) {
    const g = this.g, v = g.players.get(m.v), me = g.me;
    for (const [t, w] of [...this.hats]) if (w === m.v) { this.hats.delete(t); const q = g.players.get(t); if (q && q.view.mob) q.view.mob.wear(null); }
    if (!v) return;
    const isMe = me && m.v === me.id, from = p ? [p.x, p.y + p.view.height + 0.2, p.z] : null;
    if (from && v.view.hatNode.children.length) {
      const n = new Node(); for (const c of v.view.hatNode.children) { const q = new Node(c.geo, c.mat); q.setPos(...c.pos); q.setRot(...c.rot); q.setScale(...c.scale); n.add(q); }
      n.setPos(...from); g.scene.add(n); this.flying.push({ n, from, v, t: 0, dur: 0.75 + Math.min(0.5, Math.hypot(from[0] - v.x, from[2] - v.z) * 0.012) }); v.hatAway = true;
    } else { v.view.hatNode.visible = true; v.hatAway = false; }
    if (m.w === 'hit') {
      if (from) { g.effects.starBurst(from[0], from[1], from[2], [GOLD, [1, 1, 1], [0.7, 1, 0.8]], 8, 5, 0.12, 0.8); g.audio.play('bonk', { pos: from, vol: 0.6 }); }
      if (mine) { g.ui.pop('HAT SAVED!', 'pdodge'); g.hitStop(0.07); g.track('hatsback'); g.audio.play('rescue', { vol: 0.7 }); }
      else if (isMe) g.audio.play('rescue', { vol: 0.7 });
    } else if (isMe) g.ui.toast(m.w === 'gone' ? 'The Hat Bandit got away... but he dropped your hat!' : 'Your hat is back on your head', 'good');
  }

  update(dt) {
    if (!this.on) return;
    const g = this.g, me = g.me, cam = g.cam.pos;
    for (const p of g.players.values()) {
      const c = p.info.char, rig = p.view.mob; if (!rig) continue;
      const d = me && me.m ? Math.hypot(p.x - me.m.x, p.z - me.m.z) : 99, vis = p.view.root.visible;
      if (c === 'mole') {
        if (!vis) { rig.heap.visible = false; continue; }
        const under = p.anim === ANIM.under && !p.frozen;
        if (under && Math.hypot(p.x - cam[0], p.z - cam[2]) < 46 && Math.abs(p.y - cam[1]) < 60) {
          rig.dist += p.speed * dt;
          if (rig.dist > 0.3) { rig.dist = 0; this.clod(p); if (R() < 0.6) g.effects.soft.add(p.x + (R() - 0.5) * 0.7, p.y + 0.3, p.z + (R() - 0.5) * 0.7, (R() - 0.5) * 0.8, 0.9 + R(), (R() - 0.5) * 0.8, 0.55, 0.2 + R() * 0.15, [1, 1, 1], { grav: 2.5, drag: 1.4, a: 0.6 }); }
          rig.sndT = (rig.sndT || 0) - dt; if (rig.sndT <= 0 && p.speed > 1 && d < 18) { rig.sndT = 0.42; g.audio.play('dig', { pos: this.at(p), vol: 0.45, pitch: 0.9 + R() * 0.2 }); }
        }
        if (d < 11 && me && !me.frozen && Math.abs(p.y - me.m.y) < 6) this.tip('mole');
      } else if (c === 'knight') { if (vis && d < 13 && p.view.mob.ck < 4 && me && !me.frozen && Math.abs(p.y - me.m.y) < 5) this.tip('knight'); }
      else if (c === 'bandit') {
        if (p.info.hv && !this.hats.has(p.id)) { this.hats.set(p.id, p.info.hv); } p.info.hv = null; // (he already had it when you joined)
        // you can hear him coming, if you listen
        if (p.anim === ANIM.tiptoe && d < 11 && g.now - (p.giggleAt ?? -9) > 2.4) this.giggle(p, 0.95 + R() * 0.15);
      }
    }
    // whose hat is on whose head
    for (const [t, v] of this.hats) {
      const a = g.players.get(t), b = g.players.get(v);
      if (!a) { this.hats.delete(t); if (b) b.hatAway = false, b.view.hatNode.visible = true; continue; }
      if (b && !a.view.mob.stack.children.length) a.view.mob.wear(b.view.hatNode.children.length ? b.view.hatNode.children : [this.spare()]);
      if (b) { b.view.hatNode.visible = false; b.hatAway = true; }
    }
    for (let i = this.flying.length - 1; i >= 0; i--) {
      const f = this.flying[i]; f.t += dt / f.dur; const h = g.headOf(f.v);
      if (f.t >= 1 || !h) { g.scene.remove(f.n); this.flying.splice(i, 1); f.v.hatAway = false; if (h) { f.v.view.hatNode.visible = true; f.v.view.sq.kick(-5); g.effects.sparkle(h[0], h[1], h[2], GOLD, 16, 0.7); g.audio.play('collect', { pos: h, vol: 0.5 }); } continue; }
      const k = f.t * f.t * (3 - 2 * f.t); f.n.setPos(f.from[0] + (h[0] - f.from[0]) * k, f.from[1] + (h[1] - 0.15 - f.from[1]) * k + Math.sin(f.t * Math.PI) * 2.6, f.from[2] + (h[2] - f.from[2]) * k); f.n.setRot(f.t * 9, f.t * 14, 0);
    }
    // the furrow sinks back into the snow
    let n = 0;
    for (let i = this.trail.length - 1; i >= 0; i--) if ((this.trail[i].t += dt) > 7) this.trail.splice(i, 1);
    for (const c of this.trail) {
      const s = c.s * Math.min(1, c.t * 9) * (c.t > 4 ? 1 - (c.t - 4) / 3 : 1);
      m4.identity(this.m); const M = this.m, co = Math.cos(c.r) * s, si = Math.sin(c.r) * s; M[0] = co; M[2] = -si; M[5] = s; M[8] = si; M[10] = co; M[12] = c.x; M[13] = c.y; M[14] = c.z; this.clods.set(n++, M);
    }
    this.clods.count = n;
  }
  clod(p) {
    const T = this.g.world.T;
    for (const s of [-1, 1]) {
      const o = 0.4 + R() * 0.14, x = p.x + Math.cos(p.yaw) * o * s - Math.sin(p.yaw) * 0.35, z = p.z - Math.sin(p.yaw) * o * s - Math.cos(p.yaw) * 0.35;
      if (this.trail.length >= TRAIL) this.trail.shift();
      this.trail.push({ x, y: (p.y > 900 ? p.y : T.heightAt(x, z)) + 0.01, z, s: 0.14 + R() * 0.12, r: R() * 6.28, t: 0 });
    }
  }
  spare() { return this.spareHat ||= new Node(this.g.assets.cached('mob:sparehat', () => { const g = new GB(); g.sphere(0, -0.05, 0, 0.26, '#ff5d7a', { detail: 1, sy: 0.75, cut: 0, smooth: true }); g.sphere(0, 0.16, 0, 0.07, '#ffffff', { detail: 1 }); return g.smoothNormals(70); }), this.g.mats.flat); }
}
