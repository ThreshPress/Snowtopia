// The Whoosh on your screen (v0.37): the penguins' underground (shared/world/whoosh.js has the slides and the sliding,
// the same sums the Room checks). Left thumb steers: up the wall, round the bends, and left or right where the slide
// splits. Swipe up to hop, and again in the air for a trick. Everything's drawn from the slide's own point of view, so
// upside down in a loop is no harder than the right way up.
// Only the stretch of ice just ahead (and any cavern you can see) is ever made or drawn.
import { Node, Material, Instanced } from '../engine/scene.js';
import { withQuality } from '../engine/geometry.js';
import { m4 } from '../engine/math3d.js';
import { getWhoosh, newSlider, stepSlider, frameAt, laneAt, slidePoint, isOpen, forkSigns, whereabouts, holeOf, holes, runName, runSub, WH, WHOOSH_Y, FINDS, HOLE_REACH } from '../../../shared/world/whoosh.js';
import { tunnelChunk, troughChunk, mouth, hall, palAt } from '../assets/procedural/whoosh.js';
import { buildPad, buildGlint, buildLantern, buildCurtain, buildFind, buildArch } from '../assets/procedural/whooshset.js';
import { SETS } from '../assets/procedural/whooshhalls.js';
import { penguinGeo } from './RollView.js';
import { DECK as SIT } from '../assets/procedural/sled.js';

const R = Math.random, PI = Math.PI, TAU = PI * 2, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), sm = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const GOLD = [1, 0.9, 0.5], ICE = [0.75, 0.93, 1];
const CHUNK = 22, AHEAD = 135, BEHIND = 20, KEEP = 110;
const pick = (a) => a[Math.floor(R() * a.length)];
// the lamps along the tunnels: every so many metres, one side then the other
const LAMP = 17;

export class WhooshView {
  constructor(game) {
    this.g = game; this.on = false; this.root = new Node(); this.root.visible = false; game.scene.add(this.root); this.t = 0; this.r = null; this.chunks = new Map(); this.halls = {}; this.m = m4.create(); this.me = m4.create(); this.others = new Map(); this.F = {}; this.F2 = {};
    this.jobs = []; this.prev = null; this.told = {}; this.sig = {};
  }
  welcome() { this.stop(); }
  get N() { return this.net || (this.net = getWhoosh()); }
  has(id) { return (this.g.profile.data.collected || []).includes(id); }
  low() { return this.g.app.quality === 'low'; }

  build() {
    if (this.built) return; this.built = true; const g = this.g, a = g.assets;
    this.ice = new Material({ glacier: true, snow: 1, spec: 0.7, castShadow: false, receiveShadow: false }); this.rock = new Material({ glacier: true, snow: 0.35, spec: 0.8, castShadow: false, receiveShadow: false }); this.out = new Material({ glacier: true, snow: 0.8, spec: 0.7, cull: false, castShadow: false, receiveShadow: false });
    this.glow = new Material({ unlit: true, castShadow: false, receiveShadow: false }); this.solid = new Material({ toon: 0, rim: 0.4, spec: 0.25, castShadow: false, receiveShadow: false }); this.clear = new Material({ glacier: true, snow: 0.6, spec: 1, transparent: true, alpha: 0.6, cull: false, castShadow: false, receiveShadow: false, depthWrite: false });
    const c = (k, fn, sn = 0) => a.cached('whoosh:' + k, () => withQuality({ bevel: 0 }, () => (sn ? fn().smoothNormals(sn) : fn())));
    this.glints = new Instanced(c('glint', buildGlint), this.glow, 90); this.pads = new Instanced(c('pad', buildPad), this.glow, 14); this.lamps = new Instanced(c('lamp', buildLantern, 40), this.solid, 24); this.arches = new Instanced(c('arch', buildArch, 40), this.solid, 10);
    this.pengs = new Instanced(a.cached('roll:penguin', () => withQuality({ bevel: 0, detail: 0 }, penguinGeo)), new Material({ toon: 0, rim: 0.7, spec: 0.25, castShadow: false, receiveShadow: false }), 14);
    this.sheets = []; for (let i = 0; i < 4; i++) { const n = new Node(a.r.geometry(buildCurtain()), this.clear); n.visible = false; n.cull = false; this.root.add(n); this.sheets.push(n); }
    this.finds = {}; for (const f of FINDS) { const n = new Node(c('find:' + f.id, () => buildFind(f.id), 40), this.solid); n.visible = false; n.cull = false; n.frame = m4.create(); this.root.add(n); this.finds[f.id] = n; }
    this.root.add(this.glints, this.pads, this.lamps, this.arches, this.pengs);
  }

  // ------------------------------------------------------------------ making the ice, a stretch at a time
  // a run's pieces are cut at its joins, its cavern's walls, and every CHUNK metres between
  cuts(q) {
    if (q.cuts) return q.cuts; const at = new Set([0, q.L]); if (q.join) at.add(WH.split); if (q.next && q.next.length === 2) at.add(q.L - WH.split); if (q.room) { at.add(q.room.s0); at.add(q.room.s1); }
    const e = [...at].sort((a, b) => a - b), o = []; for (let i = 0; i < e.length - 1; i++) { const n = Math.max(1, Math.round((e[i + 1] - e[i]) / CHUNK)); for (let k = 0; k < n; k++) o.push([e[i] + (e[i + 1] - e[i]) * k / n, e[i] + (e[i + 1] - e[i]) * (k + 1) / n]); } return (q.cuts = o);
  }
  chunk(q, i) {
    const k = q.id + ':' + i; let c = this.chunks.get(k); if (c) return c; this.build();
    const [s0, s1] = this.cuts(q)[i], open = isOpen(q, (s0 + s1) / 2), fine = this.low() ? 0 : 1, S = open ? troughChunk(this.N, q, s0, s1, fine) : tunnelChunk(this.N, q, s0, s1, fine), F = frameAt(q, (s0 + s1) / 2, this.F2), at = [...F.P];
    const n = new Node(S.empty ? null : this.g.assets.r.geometry(S.pack(at)), open ? this.out : this.ice); n.setPos(...at); n.static = true; this.root.add(n); c = { n, k, q, s0, s1, open, seen: 0, more: [] };
    if (q.room && !open) for (const [s, into] of [[q.room.s0, true], [q.room.s1, false]]) if (Math.abs((into ? s1 : s0) - s) < 0.01) { const m = new Node(this.g.assets.r.geometry(mouth(this.N, q, s, into).pack(at)), this.rock); m.setPos(...at); m.static = true; this.root.add(m); c.more.push(m); }
    this.chunks.set(k, c); return c;
  }
  drop(c) { for (const n of [c.n, ...c.more]) { this.root.remove(n); if (n.geo) this.g.assets.r.deleteGeometry(n.geo); } this.chunks.delete(c.k); }
  // a cavern: its walls, and everything in it (a piece at a time, `now`: all of it)
  hall(q, now) {
    let H = this.halls[q.id]; if (!H) { this.build(); H = this.halls[q.id] = { q, node: new Node(), lights: [], jobs: [], tick: null, ready: false }; H.node.visible = false; this.root.add(H.node); const O = q.room, r = this.g.assets.r;
      H.jobs.push(() => { const n = new Node(r.geometry(hall(this.N, q, this.low() ? 0 : 1).pack(O.c)), this.rock); n.setPos(...O.c); n.static = true; H.node.add(n); H.wall = n; });
      const set = SETS[q.id]; if (set) set({ N: this.N, q, O, H, view: this, g: this.g, add: (fn) => H.jobs.push(fn) }); }
    do { const j = H.jobs.shift(); if (j) j(); } while (now && H.jobs.length); H.ready = !H.jobs.length; return H;
  }
  // everything you could see from (seg, s): [segment, from, to] down every branch
  ahead(seg, s, far, out = []) { const q = this.N.segs[seg]; out.push([q, s, Math.min(q.L, s + far)]); if (q.next && s + far > q.L) for (const [to] of q.next) this.ahead(to, 0, far - (q.L - s), out); return out; }
  // make what's needed: at most n stretches this frame, the nearest first
  want(seg, s, far, n = 1) {
    const need = []; for (const [q, a, b] of this.ahead(seg, s, far)) this.cuts(q).forEach(([c0, c1], i) => { if (c1 > a - (q.id === seg ? BEHIND : 0) && c0 < b) need.push([q, i]); });
    let made = 0; for (const [q, i] of need) { if (!this.chunks.has(q.id + ':' + i)) { if (made >= n) break; this.chunk(q, i); made++; } }
    if (!made) for (const [q, a, b] of this.ahead(seg, s, far + 60)) if (q.room && q.room.s0 < b && q.room.s1 > a) { const H = this.halls[q.id]; if (!H || !H.ready) { if (this.t > (this.jobT || 0) || (this.on && this.r && this.r.seg === q.id)) { this.jobT = this.t + 0.12; this.hall(q); } return 1; } }
    return made;
  }

  // ------------------------------------------------------------------ the Room says
  on_whoosh(m) {
    const g = this.g, me = g.me; if (!me) return;
    if (m.k === 'in') {
      this.build(); this.on = true; const r = this.r = newSlider('in:' + m.h); this.t0 = m.t0; this.from = m.h; this.prev = null; this.trail = []; this.ca = 0; this.spin = 0; this.spinV = 0; this.arm = 0; this.whee = 0; this.star = 0; this.starT = -9; this.streak = 0; this.end = null; this.boostK = 0; this.sig = {}; this.lastFork = null; this.pals = [];
      this.root.visible = true; me.m.sled = false; me.building && g.cancelBuild && g.cancelBuild(); g.endScope && g.endScope(); this.want(r.seg, 0, 75, 9); this.place(0); this.herd(true); g.ui.irisIn && g.ui.irisIn(); g.audio.play('whoosh', { vol: 0.9 }); g.audio.play('whee', { vol: 0.8 });
      if (this.once('whoosh')) g.ui.toast(g.ui.isTouch ? 'Left thumb steers. Lean left or right where the slide splits!' : 'Steer with A and D. Lean left or right where the slide splits!', 'tip');
    } else if (m.k === 'new') { this.fresh = m.r; }
    else if (m.k === 'found') { const f = FINDS.find((c) => c.id === m.id); g.audio.play('achieve', { vol: 0.8 }); const n = FINDS.filter((c) => c.id === m.id || this.has(c.id)).length; g.ui.toast(`You found ${f.name}! (${n} of ${FINDS.length} lost things)`, 'good'); }
    else if (m.k === 'out') this.pop(m);
  }
  once(k) { const d = this.g.profile.data, t = d.tips || (d.tips = {}); if (t[k]) return false; t[k] = 1; this.g.profile.save(); return true; }
  // out of a hole and up into the daylight
  pop(m) {
    const g = this.g, H = holes().find((h) => h.id === m.h), me = g.me, r = this.r, flips = r ? r.flips : 0; this.stop(); if (!me || !me.m) return;
    const q = me.m, k = m.back ? 0.4 : 1; q.vx = Math.sin(H.rot) * 4.6 * k; q.vz = Math.cos(H.rot) * 4.6 * k; q.vy = 10.5 * k + 1; q.grounded = false; q.jumps = 1; g.rig.yaw = H.rot; g.rig.pitch = -0.3; me.view.flip && me.view.flip();
    const E = g.effects; E.puff(H.x, H.y + 1.6, H.z, 1.8, 50); for (let i = 0; i < 40; i++) { const a = R() * TAU; E.soft.add(H.out[0], H.out[1], H.out[2], Math.cos(a) * 2.5 * R() + Math.sin(H.rot) * 2, 6 + R() * 7, Math.sin(a) * 2.5 * R() + Math.cos(H.rot) * 2, 1.5, 0.34, [1, 1, 1], { grav: 8, drag: 0.8, grow: 1.4, a: 0.7 }); } g.audio.play('whoosh', { vol: 0.8 }); g.audio.play('pop', { vol: 0.9 }); g.audio.play('whee', { vol: 0.5, pitch: 1.1 }); this.popT = 0.001; this.popAt = m.h;
    if (m.back) return; g.ui.toast(`${H.name}! ${m.n ? '★ ' + m.n + ' starlight' + (m.c ? `, +${m.c} coins` : '') : 'Mind the gap'}${flips > 1 ? `, ${flips} tricks` : ''}`, 'good');
    if (m.first) setTimeout(() => g.alive && g.ui.toast('Six holes, six caverns, and every one\'s joined up. Hop in again and lean the other way!', 'tip'), 3800);
  }
  stop() {
    if (!this.on) return; const g = this.g; this.on = false; this.r = null; this.root.visible = false; for (const k in this.halls) this.halls[k].node.visible = false; g.cam.up = null; g.env.shadows = undefined; if (g.me && g.me.view) { g.me.view.root.frame = null; g.me.view.root.dirty = true; } g.ui.forkSigns && g.ui.forkSigns(null); g.ui.raceBar && g.ui.raceBar(null); this.freeT = 25;
  }

  // ------------------------------------------------------------------ sliding (Game.updateMe)
  drive(dt, inp, jump) {
    const g = this.g, r = this.r, N = this.N, A = g.audio, E = g.effects, m = g.me.m, go = g.now >= this.t0; let left = go ? Math.min(dt, 0.1) : 0;
    while (left > 1e-5) {
      const h = Math.min(left, 1 / 90); left -= h; const seg0 = r.seg, side0 = r.side; stepSlider(r, { x: clamp(inp.mx, -1, 1), y: clamp(inp.mz, -1, 1), jump }, h, N); jump = false; const e = r.ev;
      if (r.seg !== seg0) { this.prev = { seg: seg0, side: r.turned || side0 }; this.herd(); }
      if (e === 'kick') { A.play('jump2', { vol: 0.8 }); A.play('whee', { vol: 0.75, pitch: 0.95 + R() * 0.15 }); g.kick(0.35); this.whee = 1; E.puff(m.x, m.y, m.z, 0.9, 16); if (this.once('whooshTrick')) g.ui.toast(g.ui.isTouch ? 'Swipe up in the air for a trick!' : 'Space in the air for a trick!', 'tip'); }
      else if (e === 'hop') A.play('jump', { vol: 0.5, char: g.me.info.char });
      else if (e === 'trick') { this.spinV = (R() < 0.5 ? -1 : 1) * TAU / 0.55; this.spinN = TAU; A.play('jump2', { vol: 0.6, pitch: 1.3 }); }
      else if (e === 'tricked') { g.ui.float(pick(['Trick! Zoom!', 'WHEEE!', 'Smooth!', 'Ta-daa!']), m.x, m.y + 2, m.z, '#7dffe0'); A.play('zoom', { vol: 0.6, pitch: 1.2 }); g.kick(0.35); this.burst(ICE, 16); }
      else if (e === 'land') { A.play('land', { vol: 0.6 }); A.play('skate', { vol: 0.5 }); g.kick(0.3); this.burst([1, 1, 1], 12); }
      else if (e === 'boost') { A.play('zoom', { vol: 0.65 }); g.kick(0.3); this.burst([0.4, 0.95, 1], 20); this.whee = Math.max(this.whee, 0.7); }
      if (r.crash >= 0) this.smash(N.segs[r.seg], r.crash);
      if (r.star >= 0) { this.streak = g.now - this.starT < 0.8 ? Math.min(16, this.streak + 1) : 0; this.starT = g.now; A.play('starHit', { vol: 0.26, pitch: 0.85 + this.streak * 0.05 }); const c = N.segs[r.seg].glints[r.star], p = slidePoint(N.segs[r.seg], c.s, c.a, c.h); for (let k = 0; k < 4; k++) E.glow.add(p[0], p[1], p[2], m.vx * 0.6 + (R() - 0.5) * 4, m.vy * 0.6 + (R() - 0.5) * 4, m.vz * 0.6 + (R() - 0.5) * 4, 0.4, 0.12, GOLD, { grav: 1, drag: 1 }); }
    }
    const q = N.segs[r.seg]; if (r.edge && r.v > 10) { if (R() < dt * 40) E.chips(m.x, m.y, m.z, 1); if (g.now - (this.scrapeT || -9) > 0.35) { this.scrapeT = g.now; A.play('skate', { vol: 0.4, pitch: 0.8 }); } }
    // a cavern: its name the first time, and a whoop now and then
    if (q.run && q.room && r.s > q.room.s0 && r.s - r.v * dt <= q.room.s0 && go) { const id = q.run, isNew = !this.has('whoosh_' + id) || this.fresh === id; this.fresh = null; if (isNew && !this.told[id]) { g.ui.banner(runName(id), runSub(id)); A.play('discover', { vol: 0.7 }); } this.told[id] = 1; A.play('gust', { vol: 0.6 }); }
    // along the foot of a steam shaft: whoosh
    if (q.way === 'out' && r.s > q.L - 34 && !this.end) { this.end = 1; A.play('whoosh', { vol: 1, pitch: 1.2 }); A.play('whee', { vol: 0.7, pitch: 1.15 }); }
    if (this.end) for (let i = 0; i < 3; i++) E.soft.add(m.x + (R() - 0.5) * 3, m.y + (R() - 0.5) * 2, m.z + (R() - 0.5) * 3, 0, 14 + R() * 10, 0, 0.7, 0.5, [0.95, 0.98, 1], { grav: -2, drag: 0.4, grow: 1.6, a: 0.4 });
    this.place(dt);
  }
  burst(col, n) { const E = this.g.effects, m = this.g.me.m; for (let i = 0; i < n; i++) E.glow.add(m.x, m.y, m.z, m.vx * 0.8 + (R() - 0.5) * 7, m.vy * 0.8 + (R() - 0.5) * 7, m.vz * 0.8 + (R() - 0.5) * 7, 0.5, 0.13, col, { grav: 2, drag: 1.2 }); }
  // straight through a sheet of ice
  smash(q, i) {
    const g = this.g, m = g.me.m, c = q.curtains[i], F = frameAt(q, c.s, {}), E = g.effects; this.broken = this.broken || new Set(); this.broken.add(q.id + i); g.audio.play('globe', { vol: 0.9 }); g.audio.play('freeze', { vol: 0.5, pitch: 1.3 }); g.audio.play('impact', { vol: 0.6 }); g.kick(0.6);
    for (let k = 0; k < 46; k++) { const a = R() * TAU, d = Math.sqrt(R()) * 3, x = Math.sin(a) * d, y = Math.cos(a) * d, v = 0.5 + R() * 0.9; E.soft.add(F.P[0] + F.R[0] * x + F.U[0] * y, F.P[1] + F.R[1] * x + F.U[1] * y, F.P[2] + F.R[2] * x + F.U[2] * y, m.vx * v + F.R[0] * x * 2.5, m.vy * v + F.U[1] * y * 2.5 + 2, m.vz * v + F.R[2] * x * 2.5, 0.9 + R() * 0.5, 0.1 + R() * 0.2, k % 3 ? [0.8, 0.95, 1] : [1, 1, 1], { grav: 9, drag: 0.5, a: 0.9 }); }
    this.burst(ICE, 14); g.ui.float(pick(['SMASH!', 'KRISSH!', 'TINKLE!']), F.P[0], F.P[1], F.P[2], '#dff6ff', true);
  }
  // your own place in the world, from your place on the slide
  place(dt) {
    const g = this.g, r = this.r, q = this.N.segs[r.seg], F = frameAt(q, r.s, this.F), m = g.me.m, p = slidePoint(q, r.s, r.a, r.h, r.side, F), ca = Math.cos(r.a), sa = Math.sin(r.a);
    m.x = p[0]; m.y = p[1]; m.z = p[2]; for (const [k, ax] of [['vx', 0], ['vy', 1], ['vz', 2]]) m[k] = F.T[ax] * r.v + (F.R[ax] * ca + F.U[ax] * sa) * r.w; m.grounded = r.h <= 0.02; m.airT = 0; m.coyote = 0; m.jumps = 0; m.landed = 0; m.bump = null; m.sled = false; m.carve = 0; g.me.yaw = Math.atan2(F.T[0], F.T[2]);
    // spinning round on your behind, after a trick or a bump
    if (this.spinN > 0) { const d = Math.min(this.spinN, Math.abs(this.spinV) * dt); this.spinN -= d; this.spin += Math.sign(this.spinV) * d; if (this.spinN <= 0) this.spin = 0; }
    this.whee = Math.max(r.h > 0.3 ? 1 : 0, this.whee - dt * 0.8); this.arm += ((this.whee > 0.02 || F.stick ? 1 : clamp((r.v - 27) / 5, 0, 1)) - this.arm) * Math.min(1, dt * 7);
    this.lean = (this.lean || 0) + (clamp(r.w / 9, -1, 1) - (this.lean || 0)) * Math.min(1, dt * 8);
  }
  // a rider's placement: up is out of the ice, forward is along it. Writes into o (a 4x4)
  basis(o, F, a, w, v, p, lift = 0) {
    const ca = Math.cos(a), sa = Math.sin(a), d = Math.atan2(w, Math.max(6, v)) * 0.9, cd = Math.cos(d), sd = Math.sin(d); let l;
    const Nn = [0, 1, 2].map((k) => F.U[k] * ca - F.R[k] * sa), Z = [0, 1, 2].map((k) => F.T[k] * cd + (F.R[k] * ca + F.U[k] * sa) * sd), X = [Nn[1] * Z[2] - Nn[2] * Z[1], Nn[2] * Z[0] - Nn[0] * Z[2], Nn[0] * Z[1] - Nn[1] * Z[0]]; l = Math.hypot(...X) || 1;
    for (let k = 0; k < 3; k++) { o[k] = X[k] / l; o[4 + k] = Nn[k]; o[8 + k] = Z[k]; o[12 + k] = p[k] + Nn[k] * lift; } o[3] = o[7] = o[11] = 0; o[15] = 1; return o;
  }
  // sitting down on the ice, legs out in front, arms up when it gets exciting (after CharacterView.update has posed you)
  pose(view) {
    const r = this.r, q = this.N.segs[r.seg], F = this.F, m = this.g.me.m, belly = this.g.me.info.char === 'waddles'; this.basis(this.me, F, r.a, r.w, r.v, [m.x, m.y, m.z], belly ? 0 : -SIT + 0.1); void q; this.sit(view, this.me, this.arm, this.spin, this.lean, belly);
  }
  sit(view, M, arm, spin, lean, belly) {
    const n = view.root; n.frame = M; n.rot[1] = spin; n.dirty = true; if (belly) { n.rot[2] = lean * 0.2; return; } n.rot[0] = -0.1 * arm; n.rot[2] = -lean * 0.22; if (arm > 0.02) { const t = this.t * 13, k = arm; for (const [A, s] of [[view.armL, 1], [view.armR, -1]]) { A.rot[0] += (-2.75 + Math.sin(t + s) * 0.16 - A.rot[0]) * k; A.rot[2] += (s * (0.34 + Math.sin(t * 0.8 + s * 2) * 0.1) - A.rot[2]) * k; A.dirty = true; } view.head.rot[0] -= 0.16 * k; view.head.dirty = true; }
  }
  // other people sliding: the Room only sends where they are, so work out which way up that is
  other(p, dt) {
    if (p.y < WHOOSH_Y) { if (p.slid) { p.slid = null; p.view.root.frame = null; p.view.root.dirty = true; } return false; }
    const S = p.slid || (p.slid = { seg: null, s: 0, M: m4.create(), a: 0, arm: 0 }), N = this.N; let at = S.seg && whereabouts(N, p.x, p.y, p.z, S.seg, S.s, 60); if (!at) { let bd = 1e9; for (const q of N.list) for (let i = 0; i < q.n; i += 4) { const d = (q.P[i * 3] - p.x) ** 2 + (q.P[i * 3 + 1] - p.y) ** 2 + (q.P[i * 3 + 2] - p.z) ** 2; if (d < bd) { bd = d; S.seg = q.id; S.s = i * q.st; } } at = whereabouts(N, p.x, p.y, p.z, S.seg, S.s, 20); if (!at) return false; }
    S.seg = at.seg; S.s = at.s; S.a += clamp(at.a - S.a, -dt * 8, dt * 8); S.arm += ((at.h > 0.4 ? 1 : 0) - S.arm) * Math.min(1, dt * 6); const F = frameAt(N.segs[at.seg], at.s, this.F2), belly = p.info.char === 'waddles'; this.basis(S.M, F, S.a, 0, 20, [p.x, p.y, p.z], belly ? 0 : -SIT + 0.1); this.sit(p.view, S.M, S.arm, 0, 0, belly); return true;
  }

  // ------------------------------------------------------------------ a colony of penguins on their way to work
  herd(first) {
    const r = this.r, q = this.N.segs[r.seg]; if (first) this.pg = []; if (!this.pg) return; if ((q.way === 'in' && first) || (!q.run && q.way !== 'out')) { const n = this.low() ? 5 : 8; for (let i = 0; i < n; i++) this.pg.push({ seg: q.id, s: (first ? 46 : 34) + i * 3.4 + R() * 2, a: (R() - 0.5) * 1.4, v: 17 + R() * 3, p: R() * 6, side: r.side, h: 0, hop: 0 }); if (this.pg.length > 14) this.pg.splice(0, this.pg.length - 14); }
  }
  penguins(dt) {
    const g = this.g, r = this.r, N = this.N; let n = 0; const M = this.m;
    this.pg = (this.pg || []).filter((q) => {
      let c = N.segs[q.seg]; const same = q.seg === r.seg, ds = q.s - r.s; if (same && ds < -14) return false; q.v += ((frameAt(c, q.s, this.F2).T[1] * -22 + 18.5 + (q.scared || 0) * 9) - q.v) * Math.min(1, dt * 1.5); q.scared = Math.max(0, (q.scared || 0) - dt); q.s += q.v * dt;
      if (q.s >= c.L) { if (!c.next || !same && c.id !== r.seg) return false; const [to, ln] = c.next[c.next.length === 2 && q.a > 0 ? 1 : 0]; q.s -= c.L; q.seg = to; q.side = ln; c = N.segs[to]; }
      const F = frameAt(c, q.s, this.F2), cv = laneAt(c, q.s), want = clamp(-dot(F.K, F.R) * 14, -0.7, 0.7) + Math.sin(this.t * 1.7 + q.p) * 0.35; if (cv > 0 && !q.side) q.side = Math.sign(q.a) || 1; if (cv <= 0) q.side = 0;
      // (they scoot up the wall, giggling, if you come through the middle of them)
      if (same && Math.abs(ds) < 5 && Math.abs(q.a - r.a) < 0.75 && r.h < 0.8) { q.a += (Math.sign(q.a - r.a) || 1) * dt * 3.4; if (!q.scared) { q.scared = 1.2; q.spin = TAU; g.audio.play('giggle', { vol: 0.45, pitch: 1.2 + R() * 0.3 }); if (Math.abs(ds) < 1.3 && Math.abs(q.a - r.a) < 0.4) { r.w -= (Math.sign(q.a - r.a) || 1) * 2.5; g.audio.play('bounce', { vol: 0.5 }); } } } else q.a += (want - q.a) * Math.min(1, dt * 1.6);
      const k = c.kicks.find((j) => q.s > j.s && q.s < j.s + j.gap + 6); let h = 0; if (k) { const u = (q.s - k.s) / (k.gap + 6); h = 9 * u * (1 - u); q.spin = q.spin || TAU; } if (q.spin) q.spin = Math.max(0, q.spin - dt * 9);
      if (Math.hypot(F.P[0] - g.cam.pos[0], F.P[1] - g.cam.pos[1], F.P[2] - g.cam.pos[2]) > 110 || n >= 14) return true;
      const p = slidePoint(c, q.s, q.a, h + 0.3, q.side, F); this.basis(this.me2 || (this.me2 = m4.create()), F, q.a, 0, 20, p); m4.compose(this.m2 || (this.m2 = m4.create()), 0, 0, -0.45, 1.38, q.spin || 0, Math.sin(this.t * 9 + q.p) * 0.14, 0.92, 0.92, 0.92); m4.mul(M, this.me2, this.m2); this.pengs.set(n++, M); return true;
    }); this.pengs.count = n;
  }

  // ------------------------------------------------------------------ every frame, after everything has moved
  update(dt) {
    const g = this.g; this.t += dt; if (g.delve && g.delve.root) g.delve.root.visible = g.delve.pocket && !this.on;
    this.surface(dt);
    if (!this.on || !this.r) { if (this.freeT > 0 && (this.freeT -= dt) <= 0) for (const c of [...this.chunks.values()]) if (c.q.way !== 'in') this.drop(c); return; }
    const r = this.r, N = this.N, now = g.now, q = N.segs[r.seg], M = this.m;
    this.want(r.seg, r.s, AHEAD, r.v > 24 ? 2 : 1); this.show(); this.penguins(dt);
    // starlight, arrows, lamps, sheets of ice, all in one walk down every branch
    let gi = 0, pi = 0, li = 0, ci = 0, ai = 0; const lit = this.lit = []; if (q.way === 'out' && r.s > q.L - 60) { const F = frameAt(q, q.L, this.F2); lit.push({ ds: 1, x: F.P[0] - F.T[0] * 3, y: F.P[1] - F.T[1] * 3, z: F.P[2] - F.T[2] * 3, c: [1.1, 1.25, 1.35], k: 4.5, r: 34 }); } const see = this.ahead(r.seg, Math.max(0, r.s - 8), AHEAD); if (this.prev && r.s < 14) { const c = N.segs[this.prev.seg]; see.push([c, c.L - (14 - r.s), c.L]); }
    let base = -r.s; const B = this.B || (this.B = m4.create());
    see.forEach(([c, a, b], n) => {
      const d0 = c === q ? -r.s : c.id === (this.prev && this.prev.seg) ? -r.s - c.L : this.before(q, c) - r.s;
      for (let i = 0; i < c.glints.length && gi < 90; i++) { const o = c.glints[i], ds = d0 + o.s; if (o.s < a || o.s > b || ds > 90 || (c === q && r.got.has(i))) continue; const near = c === q && ds > 0 && ds < 8 && Math.abs(o.a - r.a) * WH.r < 2 ? sm((8 - ds) / 8) * 0.6 : 0, F = frameAt(c, o.s, this.F2), p = slidePoint(c, o.s, o.a + (r.a - o.a) * near, o.h + Math.sin(now * 3 + i) * 0.07, 0, F), k = clamp((92 - ds) / 16, 0, 1) * (0.95 + Math.sin(now * 5 + i * 1.7) * 0.12); this.basis(B, F, o.a, 0, 20, p); m4.compose(M, 0, 0, 0, 0, now * 2.4 + i, 0, k, k, k); m4.mul(M, B, M2(M)); this.glints.set(gi++, M); }
      for (const o of c.pads) { const ds = d0 + o.s; if (o.s < a || o.s > b || ds > 100 || pi >= 14) continue; const F = frameAt(c, o.s, this.F2), p = slidePoint(c, o.s, o.a, 0.03, 0, F); this.basis(B, F, o.a, 0, 20, p); const k = 0.9 + 0.12 * Math.sin(now * 8 - o.s); m4.compose(M, 0, 0, 0, 0, 0, 0, k, 1, k); m4.mul(M, B, M2(M)); this.pads.set(pi++, M, 1, 1, 1); }
      // (a lamp hangs up on the shoulder of the tunnel; its light's one of the six the ice can take)
      for (let s = Math.ceil((a + 1) / LAMP) * LAMP; s < b; s += LAMP) { const ds = d0 + s; if (ds > AHEAD || isOpen(c, s) || li >= 24) continue; const cv = laneAt(c, s), sides = cv > 0.4 ? [-1, 1] : [Math.round(s / LAMP) % 2 ? 1 : -1]; for (const sd of sides) { if (li >= 24) break; const F = frameAt(c, s, this.F2), an = sd * 2.12, P = slidePoint(c, s, an, -0.62, cv > 0.4 ? sd : 0, F), pal = palAt(N, c, s)[2]; this.basis(B, F, 0, 0, 20, P); m4.compose(M, 0, 0, 0, 0, sd > 0 ? 0 : PI, Math.sin(now * 1.3 + s) * 0.05, 1, 1, 1); m4.mul(M, B, M2(M)); this.lamps.set(li++, M); lit.push({ ds, x: P[0] - F.U[0] * 0.5 - F.R[0] * sd * 0.35, y: P[1] - F.U[1] * 0.5 - F.R[1] * sd * 0.35, z: P[2] - F.U[2] * 0.5 - F.R[2] * sd * 0.35, c: pal, k: 2.1, r: 16 }); } }
      c.curtains.forEach((o, i) => { if (o.s < a || o.s > b || ci >= 4 || (this.broken && this.broken.has(c.id + i))) return; const F = frameAt(c, o.s, this.F2), s = this.sheets[ci++]; if (!s.frame) s.frame = m4.create(); this.basis(s.frame, F, 0, 0, 20, F.P); s.visible = true; s.dirty = true; });
      if (c.next && c.next.length === 2 && ai < 10) { const s = c.L - WH.split - 3; if (s > a && s < b) { const F = frameAt(c, s, this.F2); this.basis(B, F, 0, 0, 20, F.P); this.arches.set(ai++, B); } }
    }); void base;
    for (; ci < 4; ci++) this.sheets[ci].visible = false; this.glints.count = gi; this.pads.count = pi; this.lamps.count = li; this.arches.count = ai; for (const n of [this.glints, this.pads, this.lamps, this.arches, this.pengs]) n.visible = n.count > 0;
    // the lost things
    for (const f of FINDS) { const n = this.finds[f.id], c = N.segs[f.run], vis = !this.has(f.id) && see.some(([x]) => x === c); n.visible = vis; if (!vis) continue; const o = c.find, F = frameAt(c, o.s, this.F2), p = slidePoint(c, o.s, o.a, o.h + 0.25 + Math.sin(now * 2) * 0.1, 0, F); this.basis(n.frame, F, o.a, 0, 20, p); n.rot[1] = now * 1.6; n.dirty = true; if (R() < dt * 14) g.effects.glow.add(p[0] + (R() - 0.5), p[1] + (R() - 0.5), p[2] + (R() - 0.5), 0, 0.4, 0, 0.8, 0.12, GOLD, { grav: 0, drag: 1 }); lit.push({ ds: c === q ? o.s - r.s : 60, x: p[0], y: p[1] + 0.6, z: p[2], c: [1, 0.8, 0.4], k: 1.6, r: 7 }); }
    this.forks(q); this.bar(dt);
  }
  before(q, c) { if (q.next) for (const [to] of q.next) { if (to === c.id) return q.L; const n = this.N.segs[to]; if (n.next) for (const [t2] of n.next) { if (t2 === c.id) return q.L + n.L; } } return q.L + 60; }
  // what's drawn: the ice near you, and all of a cavern if you're in it or nearly
  show() {
    const r = this.r, N = this.N, see = this.ahead(r.seg, r.s, AHEAD), now = this.t; if (this.prev && r.s < BEHIND) { const c = N.segs[this.prev.seg]; see.push([c, c.L - BEHIND, c.L]); }
    for (const c of this.chunks.values()) { let v = false; for (const [q, a, b] of see) if (c.q === q && c.s1 > a - BEHIND && c.s0 < b) v = true; if (!v && c.open && see.some(([q]) => q === c.q) && this.halls[c.q.id] && this.halls[c.q.id].node.visible) v = true; c.n.visible = v; for (const m of c.more) m.visible = v; if (v) c.seen = now; }
    if (this.chunks.size > KEEP) { const old = [...this.chunks.values()].filter((c) => now - c.seen > 6).sort((a, b) => a.seen - b.seen); for (const c of old.slice(0, 3)) this.drop(c); }
    for (const id in this.halls) { const H = this.halls[id], o = see.find(([q]) => q.id === id), vis = !!o && o[1] < H.q.room.s1 + 12 && o[2] > H.q.room.s0; H.node.visible = vis; if (vis && H.tick) H.tick(this.lastDt || 0.016, this.g.now); }
  }
  // left or right? signs at the sides of the screen, and painted ones on the ice
  forks(q) {
    const r = this.r, two = q.next && q.next.length === 2, d = q.L - WH.split * 0.55 - r.s, on = two && d < 88 && d > -4; if (on && this.lastFork !== q.id) { this.lastFork = q.id; this.g.audio.play('ding', { vol: 0.4 }); }
    if (on) { const S = forkSigns(this.N, q), nm = (id) => (holeOf(id) ? holeOf(id).name : runName(id)), side = r.side || (r.a > 0.12 ? 1 : r.a < -0.12 ? -1 : 0); this.g.ui.forkSigns && this.g.ui.forkSigns({ left: nm(S.left), right: nm(S.right), li: S.left, ri: S.right, side }); } else this.g.ui.forkSigns && this.g.ui.forkSigns(null);
  }
  bar() { const r = this.r; this.g.ui.raceBar && this.g.ui.raceBar({ place: '★ ' + r.n, time: Math.round(r.v * 2.6) + ' mph', me: null, heads: [] }); }

  // a loop, a corkscrew or a jump just ahead, or right now: the band wants to know
  big() { const r = this.r, q = r && this.N.segs[r.seg]; return !!q && (r.h > 0.5 || q.marks.some((m) => m.kind !== 'go' && r.s > m.s0 - 12 && r.s < m.s1 + 4)); }

  // ------------------------------------------------------------------ light, and the camera
  env(e) {
    if (!this.r) return; const N = this.N, r = this.r, q = N.segs[r.seg], F = this.F, pal = palAt(N, q, r.s), k = isOpen(q, r.s) ? 1 : 0, dt = this.lastDt || 0.016, C = this.col || (this.col = { sky: [0.5, 0.6, 0.8], fog: [0.1, 0.2, 0.35], k: 0 }), ease = Math.min(1, dt * 2.4); C.k += (k - C.k) * ease;
    const sky = [0, 1, 2].map((i) => pal[0][i] * 0.5 + 0.1), fog = [0, 1, 2].map((i) => pal[1][i] * (0.30 + 0.06 * C.k)); for (let i = 0; i < 3; i++) { C.sky[i] += (sky[i] - C.sky[i]) * ease; C.fog[i] += (fog[i] - C.fog[i]) * ease; }
    e.shadows = false; e.skyColor = C.sky; e.groundColor = C.sky.map((v) => v * 0.5); e.shadeColor = [0.05, 0.08, 0.16]; e.fogColor = C.fog; e.zenith = C.fog; e.horizon = C.fog; e.fogDensity = 0.0125 - C.k * 0.0045; e.night = 0; e.aurora = 0; e.clouds = 0; e.sunGlow = [0, 0, 0]; e.glow = 1; e.snowDensity = 0; e.gusts = 0; e.exposure = 1.12; e.dust = 0;
    // (the light on you always comes from behind you and above, whichever way up that is)
    const u = F.U || [0, 1, 0], T = F.T || [0, 0, 1], v = [u[0] * 0.8 - T[0] * 0.55, u[1] * 0.8 - T[1] * 0.55 + 0.25 * C.k, u[2] * 0.8 - T[2] * 0.55], l = Math.hypot(...v) || 1; e.sunDir = v.map((c) => c / l); e.sunColor = [0.66, 0.69, 0.78]; e.rush = Math.min(e.rush || 0, 0.3);
    // six lamps: the nearest ones along the slide, a cavern's own, and a little one that comes along with you
    const L = e.lights, all = this.lit || [], cam = this.g.cam.pos; for (const id in this.halls) { const H = this.halls[id]; if (H.node.visible) for (const o of H.lights) all.push({ ...o, ds: Math.hypot(o.x - cam[0], o.y - cam[1], o.z - cam[2]) - (o.r > 24 ? 14 : 0) }); }
    const s = all.filter((o) => o.ds > -9).sort((a, b) => a.ds - b.ds), n = Math.min(5, s.length), next = s.length > n ? s[n].ds : 200; for (let i = 0; i < n; i++) { const o = s[i], f = clamp((next - o.ds) / 7, 0, 1) * clamp((o.ds + 9) / 5, 0, 1) * o.k; L.pos.set([o.x, o.y, o.z, o.r], i * 4); L.col.set([o.c[0] * f, o.c[1] * f, o.c[2] * f], i * 3); }
    const m = this.g.me.m; L.pos.set([m.x + F.U[0] * 1.9 + F.T[0] * 2.5, m.y + F.U[1] * 1.9 + F.T[1] * 2.5, m.z + F.U[2] * 1.9 + F.T[2] * 2.5, 13], n * 4); L.col.set(pal[2].map((c) => (c * 0.5 + 0.5) * 0.5), n * 3); L.count = n + 1; this.lit = [];
  }
  // a frame `d` metres behind (-) or ahead (+) of you along the slide, whatever piece that's on
  along(d, o) {
    const r = this.r, N = this.N, q = N.segs[r.seg]; let s = r.s + d; if (s < 0) { if (this.prev) { const c = N.segs[this.prev.seg]; frameAt(c, c.L + s, o); o.lane = laneAt(c, c.L + s) * (this.prev.side || 0); return o; } frameAt(q, 0, o); o.lane = 0; for (let k = 0; k < 3; k++) o.P[k] += o.T[k] * s; return o; }
    const side = r.side || Math.sign(r.a) || 1; if (s > q.L) { if (q.next) { const [to, ln] = q.next[q.next.length === 2 && side > 0 ? 1 : 0], c = N.segs[to]; s = Math.min(c.L, s - q.L); frameAt(c, s, o); o.lane = laneAt(c, s) * ln; return o; } frameAt(q, q.L, o); for (let k = 0; k < 3; k++) o.P[k] += o.T[k] * (s - q.L); o.lane = 0; return o; }
    frameAt(q, s, o); o.lane = laneAt(q, s) * side; return o;
  }
  camera(dt) {
    const g = this.g, r = this.r, cam = g.cam, calm = !!g.app.settings.get('reducedMotion'), tall = innerHeight > innerWidth * 1.15 ? 1 : 0; this.lastDt = dt;
    this.ca += (r.a - this.ca) * Math.min(1, dt * 6); this.ch = (this.ch || 0) + (r.h - (this.ch || 0)) * Math.min(1, dt * 7); this.cs = (this.cs || 0) + (r.v - (this.cs || 0)) * Math.min(1, dt * 3);
    const back = 4.3 + (this.op || 0) * 1.1 + clamp((this.cs - 18) * 0.08, 0, 1.3) + tall * 1.7, A = this.along(-back, this.A1 || (this.A1 = {})), kk = Math.hypot(...(this.F.K || [0, 0, 0])), look = (9 + clamp(this.cs * 0.12, 0, 4)) * clamp(1.25 - kk * 7, 0.3, 1), B = this.along((this.la = (this.la || look) + (look - (this.la || look)) * Math.min(1, dt * 5)), this.A2 || (this.A2 = {})), at = (F, a, h, u = 0) => { const q = WH.r - h, x = F.lane + Math.sin(a) * q + u, y = -Math.cos(a) * q; return [F.P[0] + F.R[0] * x + F.U[0] * y, F.P[1] + F.R[1] * x + F.U[1] * y, F.P[2] + F.R[2] * x + F.U[2] * y]; };
    const open = this.r && isOpen(this.N.segs[r.seg], r.s) ? 1 : 0; this.op = (this.op || 0) + (open - (this.op || 0)) * Math.min(1, dt * 2.5); // (out in a cavern it hangs back, higher up, and looks into the bend, where there's always something to see)
    const bend = this.F.K ? clamp(dot(this.F.K, this.F.R) * 62, -3.4, 3.4) * this.op * (this.F.stick ? 0 : 1) : 0; this.bd = (this.bd || 0) + (bend - (this.bd || 0)) * Math.min(1, dt * 2.5); const hi = 2.05 + this.op * 1.9 + tall * 0.35 + this.ch * 0.85, p = at(A, this.ca * 0.72, hi, -this.bd * 0.35), t = at(B, this.ca * 0.42, 0.95 + this.op * 1.5 + this.ch * 0.7, this.bd);
    const n = (F, a) => [0, 1, 2].map((k) => F.U[k] * Math.cos(a) - F.R[k] * Math.sin(a)), u0 = n(A, this.ca * 0.5), u1 = n(this.F, this.ca * 0.5); const hug = this.F.stick ? clamp((kk - 0.02) * 14, 0.45, 0.88) : Math.max(this.op * 0.28, clamp((kk - 0.045) * 14, 0, 0.8)); this.hug = (this.hug || 0) + (hug - (this.hug || 0)) * Math.min(1, dt * 6); const me = g.me.m, mm = [me.x, me.y, me.z]; for (let k = 0; k < 3; k++) { t[k] += (mm[k] + u1[k] * 1.3 + this.F.T[k] * 1.5 - t[k]) * this.hug; cam.pos[k] = p[k]; cam.target[k] = t[k]; } cam.up = u0.map((v, k) => v * 0.5 + u1[k] * 0.5);
    const fov = ((calm ? 66 : 68 + clamp(this.cs - 17, 0, 18) * 0.6 + (r.boost > 0 ? 3 : 0)) + tall * 6) * PI / 180; this.fv = (this.fv || fov) + (fov - (this.fv || fov)) * Math.min(1, dt * 3); cam.fov = this.fv; cam.roll = 0;
    // Reduce motion: a loop or a corkscrew is something you watch from the side, right way up, instead of going round
    if (calm) { const q = this.N.segs[r.seg], k = q.marks.find((c) => (c.kind === 'loop' || c.kind === 'cork') && r.s > c.s0 - 1 && r.s < c.s1 + 1); if (k) { if (!k.see) { const c = [0, 0, 0], F0 = frameAt(q, k.s0, {}), n = 12; for (let i = 0; i < n; i++) { const F = frameAt(q, k.s0 + (k.s1 - k.s0) * i / n, {}); for (let m = 0; m < 3; m++) c[m] += F.P[m] / n; } const at = (sd) => c.map((v, m) => v + F0.R[m] * sd * 11 + (m === 1 ? 1.5 : 0)), far = (v) => -Math.min(...Array.from({ length: 40 }, (_, i) => { const F = frameAt(q, q.room.s0 + (q.room.s1 - q.room.s0) * i / 40, {}); return Math.hypot(F.P[0] - v[0], F.P[1] - v[1], F.P[2] - v[2]); })); k.see = far(at(1)) < far(at(-1)) ? at(1) : at(-1); } for (let m = 0; m < 3; m++) { cam.pos[m] = k.see[m]; cam.target[m] = mm[m]; } cam.up = [0, 1, 0]; cam.fov = 48 * PI / 180; } }
    const dx = t[0] - p[0], dy = t[1] - p[1], dz = t[2] - p[2]; g.rig.yaw = Math.atan2(dx, dz); g.rig.pitch = Math.atan2(dy, Math.hypot(dx, dz)); g.rig.curDist = back;
  }

  // ------------------------------------------------------------------ up top: the six holes
  // the nearest hole you could hop into, for the button (Game.updateInteract)
  prompts(opts, m) { if (this.g.mode.id !== 'freeRoam') return; for (const h of holes()) { const d = Math.hypot(m.x - h.x, m.z - h.z); if (d < HOLE_REACH && Math.abs(m.y - h.y) < 4) opts.push({ d: d - 0.6, x: h.x, z: h.z, label: 'Slide in!', icon: 'slide', act: () => this.enter(h.id) }); } }
  enter(id) { const g = this.g; if (this.on || g.now - (this.askT || -9) < 0.8) return; this.askT = g.now; const h = holes().find((c) => c.id === id); if (g.me.building) g.toggleBuild && g.toggleBuild(); this.want('in:' + id, 0, 60, 4); g.effects.puff(h.x, h.y + 1.2, h.z, 1.1, 24); g.audio.play('jump2', { vol: 0.6 }); g.send({ t: 'whoosh', a: 'in', h: id }); }
  surface(dt) {
    const g = this.g, me = g.me; if (!me || !me.m || this.on || g.mode.id !== 'freeRoam' || me.m.y > 900) return; const m = me.m; let best = null, bd = 40;
    for (const h of holes()) { const d = Math.hypot(m.x - h.x, m.z - h.z); if (d < bd) { bd = d; best = h; } }
    if (this.popT) { this.popT += dt; if (this.popT > 1.6) this.popT = 0; }
    if (!best) { this.near = null; return; } this.near = best; const E = g.effects, fx = Math.sin(best.rot), fz = Math.cos(best.rot);
    // cold air and glitter breathing out of it
    if (bd < 30 && R() < dt * 7) E.soft.add(best.x + fx * 0.5 + (R() - 0.5) * 1.3, best.y + 1.2 + R() * 0.6, best.z + fz * 0.5 + (R() - 0.5) * 1.3, fx * (0.5 + R()), 0.5 + R() * 0.7, fz * (0.5 + R()), 1.8, 0.3 + R() * 0.25, [0.86, 0.95, 1], { grav: -0.1, drag: 0.7, grow: 1.7, a: 0.3 });
    if (bd < 22 && R() < dt * 9) E.glow.add(best.x + fx * 0.6 + (R() - 0.5) * 1.6, best.y + 1 + R(), best.z + fz * 0.6 + (R() - 0.5) * 1.6, fx * 0.4, 0.5, fz * 0.4, 1.1, 0.07, ICE, { grav: -0.2, drag: 0.7 });
    // jumping in counts too
    if (bd < 1.35 && !m.grounded && m.y > best.y + 0.5 && m.vy < 1 && !this.popT && !me.frozen && !g.rails && !me.zip && !me.riding) this.enter(best.id);
    // get the first stretch ready while you're close by, so there's no wait when you jump
    if (bd < 26 && this.readyT !== best.id && this.t > (this.buildT || 0)) { this.buildT = this.t + 0.1; this.build(); if (!this.want('in:' + best.id, 0, bd < 14 ? 190 : 60, 1)) this.readyT = bd < 14 ? best.id : null; }
  }
  dispose() { this.stop(); for (const c of [...this.chunks.values()]) this.drop(c); this.g.scene.remove(this.root); }
}
// (compose writes into the matrix it's about to be multiplied from: keep a copy)
const TMP = m4.create(); function M2(m) { TMP.set(m); return TMP; }
