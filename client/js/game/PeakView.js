// The high country on this device (v0.43): the parts of Mount Humbug that move (slabs on steam, shelves of loose snow, the
// bell), the camps, the rope back up, the wing, and the Blue Halls inside the mountain. What's where and what's allowed:
// shared/world/humbug.js, shared/world/caverns.js, shared/sim/Peak.js.
import { GB, withQuality } from '../engine/geometry.js';
import { Node, Material } from '../engine/scene.js';
import { box } from '../../../shared/world/colliders.js';
import { CAMPS, SUMMIT, HUMBUG, HILL_Z, CLIMB, GLIDER, SWEET_IDS, onHumbug } from '../../../shared/world/humbug.js';
import { HALLS, CAVE_UP, INSIDE, MOUTHS, CAVE_LAMPS, inCave, hallAt, getCave } from '../../../shared/world/caverns.js';
import { ropeFor, peakKey, campY } from '../../../shared/sim/Peak.js';
import { FLAG } from '../../../shared/constants.js';
import { slabGeo, crumbGeo, bellGeo, wingGeo } from '../assets/procedural/humbug.js';
import { shell, dressing, crystals, leftovers, daylight, shaft, hueAt } from '../assets/procedural/caverns.js';

const R = Math.random, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), TAU = Math.PI * 2;
void box; const FOOT = onHumbug(-26); // (where the road leaves the valley)
export class PeakView {
  constructor(g) {
    this.g = g; this.t = 0; this.inside = false; this.sent = -9; this.bellT = 9; this.crumbs = null; this.slabs = null; this.wings = new Map(); this.glideD = 0; this.fellT = -1; this.halls = new Set(g.profile.data.halls || []); this.jobs = null;
    this.top = new Node(); g.world_view.root.add(this.top); this.root = new Node(); this.root.visible = false; g.scene.add(this.root);
  }
  get on() { return this.g.mode && this.g.mode.id === 'freeRoam'; }
  has(k) { return (this.g.profile.data.collected || []).includes(k); }
  get canGlide() { return this.on && this.has(GLIDER) && !this.inside; }
  geo(k, f, sn = 45) { return this.g.assets.cached('peak:' + k, () => withQuality({ bevel: this.g.world_view.soft }, () => { const q = f(); return sn ? q.smoothNormals(sn) : q; })); }

  // ---------------------------------------------------------------- what moves on the mountain
  buildTop() {
    if (this.slabs) return; const g = this.g, W = g.world, V = g.world_view, solid = V.mats.props;
    this.slabs = W.bobs.map((c) => { const cave = c.bobY > 900, n = new Node(this.geo(cave ? 'slabB' + c.r : 'slab' + c.r, () => slabGeo(GB, c.r, cave)), solid); n.setPos(c.x, c.bobY, c.z); n.maxDist = 130; (cave ? this.root : this.top).add(n); return { c, n, cave, foot: cave ? getCave().floorAt(c.x, c.z) : W.T.heightAt(c.x, c.z) }; });
    this.crumbs = g.L.colliders.filter((c) => c.crumb).map((c) => { const n = new Node(this.geo('crumb', () => crumbGeo(GB, c.hw * 2, c.hd * 2), 60), solid); n.setPos(c.x, c.y1, c.z); n.setRot(0, c.rot, 0); n.maxDist = 130; this.top.add(n); return { c, n, t: 0, gone: 0, k: 1 }; });
    this.bell = new Node(this.geo('bell', () => bellGeo(GB)), solid); this.bell.setPos(SUMMIT.bell[0], W.T.heightAt(...SUMMIT.bell) + 3.02, SUMMIT.bell[1]); this.bell.maxDist = 200; this.top.add(this.bell);
  }
  update(dt) {
    const g = this.g, me = g.me, m = me && me.m; this.t += dt; if (!m) return;
    const inside = inCave(m.y); if (inside !== this.inside) { this.inside = inside; if (inside) this.enterHalls(); }
    if (g.delve && g.delve.root && inside) g.delve.root.visible = false; this.root.visible = inside;
    if (!g.aloft && !(g.whoosh && g.whoosh.on)) { // (from up there you should see the village, not just where it is: its lighter builds, further off)
      const V = g.app.renderer, want = 1 + (this.far || 0) * (g.app.quality === 'low' ? 0.5 : 1.05); if (this.far > 0 || this.wide) { V.viewMul = want; this.wide = this.far > 0; } }
    if (!this.on) return;
    const high = m.z < -120 || inside; if (high) this.buildTop();
    // the caverns get made a piece at a time, once you're anywhere near a way in
    if (!this.jobs && ((m.z < HILL_Z - 10 && m.y < 900) || inside)) this.plan(); if (this.jobs && this.jobs.length) { const t = performance.now(); do this.jobs.shift()(); while (this.jobs.length && (inside || performance.now() - t < 3)); }
    if (this.slabs) { this.moveSlabs(dt, inside, m); this.crumble(dt, m); }
    this.doors(m, inside); this.wingAll(dt); if (inside) this.hallsTick(dt, m); else this.vents(dt, m);
    if (this.bellT < 6) { this.bellT += dt; const k = Math.exp(-this.bellT * 0.7); this.bell && this.bell.setRot(Math.sin(this.bellT * 5.2) * 0.62 * k, 0.25, 0); }
    // a soft round shadow right under your feet: it shows where a jump's going to come down (there's no sun in the halls,
    // and up on the mountain your real shadow's often off down the cliff)
    if (!this.blob) { this.blob = new Node(this.geo('blob', () => { const q = new GB(), n = 18; for (let i = 0; i < n; i++) { const a = i / n * TAU, b = (i + 1) / n * TAU; q.tri([0, 0, 0], [Math.sin(a), 0, Math.cos(a)], [Math.sin(b), 0, Math.cos(b)], [0.05, 0.1, 0.24]); } return q; }, 0), new Material({ unlit: true, glow: 0, transparent: true, alpha: 0.3, depthWrite: false, castShadow: false, receiveShadow: false, cull: false })); g.scene.add(this.blob); }
    { const show = (inside || (m.z < HILL_Z && !m.grounded)) && !g.rig.fp && !g.rails; this.blob.visible = show; if (show) { const f = g.world.groundAt(m.x, m.z, m.y, 0.2).y, h = Math.max(0, m.y - f), s = 0.42 + Math.min(0.5, h * 0.06); this.blob.setPos(m.x, f + 0.05, m.z); this.blob.setScale(s, 1, s); this.blob.mat.alpha = 0.34 * Math.max(0.35, 1 - h / 26); } }
    // how far you've just come down (on foot: gliding down's no accident)
    if (m.glide || inside || m.z > HILL_Z || this.lastY === undefined || Math.abs(m.y - this.lastY) > 12) this.highY = m.y; else if (m.grounded) { if (this.highY - m.y > 5 && this.t > 2) this.fellT = this.t + 16; this.highY = m.y; } else this.highY = Math.max(this.highY ?? m.y, m.y); this.lastY = m.y;
    if (m.pulled) { g.audio.play('step', { vol: 0.6, pitch: 0.8 }); g.effects.puff(m.x, m.y + 0.5, m.z, 0.4, 8); me.view.reach && me.view.reach(); }
  }
  moveSlabs(dt, inside, m) {
    const g = this.g;
    for (const s of this.slabs) {
      if (s.cave !== inside) continue; const y = s.c.y1, near = Math.hypot(s.c.x - m.x, s.c.z - m.z) < 34 && Math.abs(y - m.y) < 40; s.n.setPos(s.c.x, y, s.c.z); if (!near) continue;
      // steam: thick under it while it's going up, a wisp while it settles
      const up = Math.cos((g.now / s.c.bob[1] + s.c.bob[2]) * TAU) > -0.1; if (R() < dt * (up ? 26 : 9)) { const a = R() * TAU, q = R() * s.c.r * 0.7, h = y - 1 - R() * Math.min(5, y - s.foot); g.effects.soft.add(s.c.x + Math.sin(a) * q, h, s.c.z + Math.cos(a) * q, (R() - 0.5) * 0.4, up ? 3.2 : 1.2, (R() - 0.5) * 0.4, 0.9 + R() * 0.5, 0.5 + R() * 0.4, [0.93, 0.97, 1], { grav: -0.4, drag: 0.8, grow: 0.8 }); }
    }
  }
  // a shelf of loose snow: it shakes when you land on it, drops a moment later, and the wind packs a new one
  crumble(dt, m) {
    const g = this.g, W = g.world, on = m.grounded && m.groundCol && m.groundCol.crumb;
    for (const q of this.crumbs) {
      if (q.gone > 0) {
        q.gone -= dt; if (q.gone < 0.8 && q.gone + dt >= 0.8) g.effects.puff(q.c.x, q.c.y1 - 0.2, q.c.z, 0.8, 12);
        if (q.gone <= 0) { if (Math.hypot(m.x - q.c.x, m.z - q.c.z) < 2.4 && m.y < q.c.y1 && m.y > q.c.y1 - 3) { q.gone = 0.3; continue; } q.gone = 0; q.t = 0; W.insert(q.c); }
        const k = clamp((0.8 - q.gone) / 0.8, 0, 1); q.n.visible = k > 0.02; q.n.setPos(q.c.x, q.c.y1, q.c.z); q.n.setRot(0, q.c.rot, 0); q.n.setScale(0.3 + 0.7 * k, 0.2 + 0.8 * k, 0.3 + 0.7 * k); continue;
      }
      if (on === q.c.crumb || q.t > 0) {
        if (q.t === 0) g.audio.play('crunch', { pos: [q.c.x, q.c.y1, q.c.z], vol: 0.7 }); q.t += dt; const s = Math.min(1, q.t * 1.6); q.n.setPos(q.c.x + Math.sin(this.t * 61) * 0.035 * s, q.c.y1 + Math.sin(this.t * 47) * 0.02 * s, q.c.z); q.n.setRot(Math.sin(this.t * 53) * 0.03 * s, q.c.rot, 0);
        if (R() < dt * 30 * s) g.effects.soft.add(q.c.x + (R() - 0.5) * 2.2, q.c.y1 - 0.5, q.c.z + (R() - 0.5) * 2.2, 0, -1, 0, 0.7, 0.14 + R() * 0.12, [1, 1, 1], { grav: 9, drag: 0.6 });
        if (q.t > 1.15) { W.remove(q.c); q.gone = 3.4; q.n.visible = false; g.effects.puff(q.c.x, q.c.y1 - 0.4, q.c.z, 1.1, 26); g.audio.play('crumble', { pos: [q.c.x, q.c.y1, q.c.z], vol: 0.8 }); }
      }
    }
  }
  vents(dt, m) {
    const g = this.g; for (const L of g.L.lifts) { const d = Math.hypot(L.x - m.x, L.z - m.z); if (d > 75 || R() > dt * 22) continue; const a = R() * TAU, r = R() * L.r * 0.8, y = L.y0 + (d < 14 ? Math.max(0, m.y - L.y0 - 9) + R() * 16 : R() * 22); if (y < L.y1) g.effects.soft.add(L.x + Math.sin(a) * r, y, L.z + Math.cos(a) * r, Math.cos(a) * 1.1, 6.2, -Math.sin(a) * 1.1, 1.5, 0.16 + R() * 0.2, [1, 0.93, 0.84], { grav: -0.6, drag: 0.3 }); }
  }
  // ---------------------------------------------------------------- in and out of the mountain: just walk
  doors(m, inside) {
    const g = this.g; if (g.me.frozen || this.t - this.sent < 1.6) return;
    for (const k in MOUTHS) {
      const M = MOUTHS[k], a = M.inYaw + Math.PI, d = k === 'low' ? 2.6 : 2.7;
      if (!inside && Math.hypot(m.x - M.at[0], m.z - M.at[1]) < 2.0 && Math.abs(m.y - M.in[1]) < 3 && m.y < 900) return this.go('in', k);
      if (inside && Math.hypot(m.x - M.in[0] - Math.sin(a) * d, m.z - M.in[2] - Math.cos(a) * d) < 1.5 && Math.abs(m.y - CAVE_UP - M.in[1]) < 3) return this.go('out', k);
    }
  }
  go(a, k) { const g = this.g, m = g.me.m; this.sent = this.t; const r = (v) => Math.round(v * 100) / 100; g.send({ t: 'st', s: [r(m.x), r(m.y), r(m.z), r(m.vx), r(m.vy), r(m.vz), r(g.me.yaw), r(g.rig.pitch), g.me.anim, g.me.flagsOut || 0] }); g.send({ t: 'peak', a, m: k }); }
  prompts(opts, m) {
    if (!this.on || this.inside) return; const g = this.g;
    if (Math.hypot(m.x - SUMMIT.bell[0], m.z - SUMMIT.bell[1]) < 3.2 && Math.abs(m.y - HUMBUG.top) < 2.5) opts.push({ d: 0.4, x: SUMMIT.bell[0], z: SUMMIT.bell[1], label: 'Ring the bell!', icon: 'star', act: () => this.go('bell') });
    // just fallen a long way below a camp you've been to, or down at the start of the road: there's a rope up. (Not all the
    // time: somebody pottering about lower down on purpose doesn't want a button following them)
    const c = m.grounded && (this.t < this.fellT || Math.hypot(m.x - FOOT[0], m.z - FOOT[1]) < 7) && ropeFor((k) => this.has(k), m.x, m.y, m.z); if (c) opts.push({ d: 4, label: 'Back up to ' + c.name, icon: 'lift', act: () => this.go('rope') }); void campY; void g;
  }
  // ---------------------------------------------------------------- news from the Room
  on_peak(m) {
    const g = this.g;
    if (m.k === 'camp' && m.c !== 'top') { const c = CAMPS.find((q) => q.id === m.c); if (!c) return; g.ui.banner(c.name, c.say); g.audio.play('discover', { vol: 0.7 }); if (g.me) g.effects.starBurst(c.x, campY(c) + 2.2, c.z, [[1, 0.6, 0.25], [1, 0.95, 0.85], [0.6, 0.45, 0.8]], 18, 6, 0.15, 0.9); }
    if (m.k === 'bell') {
      this.buildTop(); this.bellT = 0; const p = g.players.get(m.id), mine = p && p.isMe, y = HUMBUG.top; g.audio.play('bigbell', mine ? { vol: 1, pitch: 0.75 } : { vol: 0.55, pitch: 0.75 }); setTimeout(() => g.alive !== false && g.audio.play('bigbell', { vol: mine ? 0.8 : 0.4, pitch: 0.75 }), 1100);
      if (mine) { if (m.first) { g.effects.fireworks && g.effects.fireworks(SUMMIT.x + 8, y + 5, SUMMIT.z - 6); g.audio.play('victory', { vol: 0.7 }); g.ui.banner('The top of Mount Humbug!', 'They heard that all over the Kingdom'); } else g.effects.puff(SUMMIT.bell[0], y + 2, SUMMIT.bell[1], 0.6, 12); }
      else if (p && m.first) g.ui.toast((p.info.name || 'Somebody') + ' just rang the bell on top of Mount Humbug!', 'quest');
    }
    if (m.k === 'wing') setTimeout(() => { if (g.alive === false) return; g.ui.toast(g.ui.isTouch ? 'You\'ve got the Humbug Wing! Jump off, swipe up to flip, then swipe up once more to open it' : 'You\'ve got the Humbug Wing! Jump off, press Space to flip, then Space once more to open it', 'quest'); }, 3600);
  }
  // ---------------------------------------------------------------- the wing
  wingAll(dt) {
    const g = this.g, m = g.me.m;
    if (m.opened) { g.audio.play('whoosh', { vol: 0.7, pitch: 0.75 }); g.effects.puff(m.x, m.y + 2.4, m.z, 0.5, 10); }
    if (m.glide) { this.glideD += Math.hypot(m.vx, m.vz) * dt; if (this.glideD > 25) { g.track('glide', 25); this.glideD -= 25; } } else if (this.wasGlide) g.audio.play('jump2', { vol: 0.3, pitch: 0.7 }); this.wasGlide = m.glide;
  }
  // ---------------------------------------------------------------- the Blue Halls
  plan() {
    const g = this.g, r = g.assets.r, V = g.world_view, put = (n, o = {}) => { n.static = true; n.fixed = false; Object.assign(n, o); this.root.add(n); return n; };
    this.rock = new Material({ glacier: true, snow: 0.35, spec: 0.8, castShadow: false, receiveShadow: false }); this.gem = new Material({ glacier: true, snow: 0.2, spec: 1, castShadow: false, receiveShadow: false }); this.glow = new Material({ unlit: true, castShadow: false, receiveShadow: false }); this.beam = new Material({ unlit: true, castShadow: false, receiveShadow: false, transparent: true, additive: true, alpha: 0.07, depthWrite: false, cull: false });
    const mesh = (S, mat) => { const at = [-50, CAVE_UP + 45, -282], n = put(new Node(r.geometry(S.pack(at)), mat)); n.setPos(...at); return n; }, gb = (f, mat, sn = 45) => { const q = new GB(); withQuality({ bevel: 0 }, () => f(q)); if (sn) q.smoothNormals(sn); return put(new Node(r.geometry(q.pack()), mat)); };
    this.jobs = [
      () => getCave(), () => mesh(shell(false), this.rock), () => mesh(shell(true), this.rock), () => mesh(dressing(), this.rock), () => mesh(crystals(), this.gem),
      () => gb(leftovers, new Material({ toon: 0.04, rim: 0.4, castShadow: false, receiveShadow: false })), () => gb(daylight, this.glow, 0),
      () => { this.beams = [[-47, -273, 0.8, 3.4], [-56, -281, 0.5, 2.4], [HALLS[5].x + 1, HALLS[5].z + 0.5, 0.9, 2.6], [-83, -288, 0.4, 2.0]].map(([x, z, a, b], i) => { const K = getCave(), f = K.floorAt(x, z), n = gb((q) => shaft(q, a, b, K.roofAt(x, z) - f), this.beam, 0); n.setPos(x, f, z); n.setRot(0.05 * (i - 1), 0, 0.06 * (i % 2 ? 1 : -1)); return n; }); },
      // the treasure and the sweets down here belong to this set, not to the world outside
      () => { for (const c of V.chests.values()) if (c.c.y > 900) this.root.add(c.n); for (const c of V.collectibles.values()) if (c.c.y > 900 && c.n) this.root.add(c.n); },
    ];
  }
  enterHalls() { this.buildTop(); }
  hallsTick(dt, m) {
    const g = this.g, h = hallAt(m.x, m.z);
    if (h && !this.halls.has(h.id)) { this.halls.add(h.id); g.profile.data.halls = [...this.halls]; g.profile.save(); g.track('halls', this.halls.size, true); g.ui.banner(h.name, h.sub); g.audio.play('discover', { vol: 0.6 }); }
    // it glitters: motes hanging in the air, a drip now and then
    if (R() < dt * 16) { const a = R() * TAU, d = 2 + R() * 12, x = m.x + Math.sin(a) * d, z = m.z + Math.cos(a) * d, K = getCave(), f = K.floorAt(x, z), top = K.roofAt(x, z); if (top - f > 2.5) { const c = hueAt(x, z, 2); g.effects.glow.add(x, f + 0.4 + R() * Math.min(9, top - f - 1), z, (R() - 0.5) * 0.12, 0.05, (R() - 0.5) * 0.12, 2.6, 0.035 + R() * 0.03, c, { grav: 0, drag: 0.4 }); } }
    if (R() < dt * 0.25) g.audio.play('drip', { pos: [m.x + (R() - 0.5) * 18, m.y + 3, m.z + (R() - 0.5) * 18], vol: 0.35, pitch: 0.8 + R() * 0.6 });
  }
  env(e) {
    const m = this.g.me.m, K = 1 - Math.exp(-0.05), lo = hueAt(m.x, m.z, 0), hi = hueAt(m.x, m.z, 1), C = this.col || (this.col = { a: lo.slice(), b: hi.slice() }); for (let i = 0; i < 3; i++) { C.a[i] += (lo[i] - C.a[i]) * K; C.b[i] += (hi[i] - C.b[i]) * K; }
    e.shadows = false; e.skyColor = C.b.map((v) => v * 0.52 + 0.13); e.groundColor = C.a.map((v) => v * 0.3 + 0.03); e.shadeColor = [0.06, 0.1, 0.2]; const fog = C.a.map((v) => v * 0.3); e.fogColor = fog; e.zenith = fog; e.horizon = fog; e.fogDensity = 0.011; e.night = 0; e.aurora = 0; e.clouds = 0; e.snowDensity = 0; e.gusts = 0; e.exposure = 1.04;
    e.sunDir = [0.36, 0.86, 0.36]; e.sunColor = [0.60, 0.66, 0.78];
    // a small light that comes along with you, so you're never a shape in the dark
    const L = e.lights, n = Math.min(5, L.count); L.pos.set([m.x - Math.sin(this.g.rig.yaw) * 1.5, m.y + 2.6, m.z - Math.cos(this.g.rig.yaw) * 1.5, 12], n * 4); L.col.set([0.75, 0.85, 1.0].map((v) => v * 0.9), n * 3); L.count = n + 1;
  }
  dispose() { const S = this.g.scene; if (!S.remove) return; S.remove(this.root); if (this.blob) S.remove(this.blob); }
}
// a wing over somebody's head (CharacterView hangs it there while FLAG.wing is up)
export const wingNode = (assets, mat) => new Node(assets.cached('peak:wing', () => withQuality({ bevel: 0 }, () => wingGeo(GB))), mat);
export const wingOn = (flags) => !!(flags & FLAG.wing);
void CLIMB; void INSIDE; void CAVE_LAMPS; void peakKey; void SWEET_IDS;
