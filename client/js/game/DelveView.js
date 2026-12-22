// Delves on the client (v0.22): the rooms (built once, shown only while the camera is up in a pocket, and the
// world hidden while it is), the frosted door in the Toy Works, the parts that change (ice gates that melt, the
// ribbon cannon thawing out of its ice, boilers lighting, the hall freezing into a rink, the lift out), the
// prompts, Jack Frost's lines, his sparkling footprints and the boss bar. The Room decides all of it (Delves in
// shared/sim/delve.js); this only shows it, and keeps your own physics in step (gates, rink tiles).
import { Node } from '../engine/scene.js';
import { GB, withQuality, EMIT } from '../engine/geometry.js';
import { DELVES, POCKET_MIN_Y, delveAt, dw, ownDelveTiles, roomOf } from '../../../shared/world/delves.js';
import { BOSS_LINES, BOSS } from '../../../shared/sim/delve.js';
import { buildDelve, buildIceGate, buildRolls, buildCannon, buildCannonIce, buildBoilerIce, buildFire, buildLift, buildRink, buildScrap } from '../assets/procedural/delves.js';
import { setDelveLights } from '../world/lights.js';
import { C } from '../assets/palette.js';

const R = Math.random, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const STATIC = {}; // the static builds, kept only until they're on the GPU
const ICE = [0.72, 0.9, 1], FIRE = [1, 0.62, 0.25];

export class DelveView {
  constructor(game) {
    this.g = game; this.L = game.L; this.t = 0;
    this.st = {}; this.v = {}; this.pocket = false;
    this.root = new Node(); this.root.visible = false; game.scene.add(this.root);
    this.ground = new Node(); game.scene.add(this.ground);
    this.tiles = ownDelveTiles(game.world, game.L);
    for (const D of Object.values(DELVES)) { this.build(D); this.st[D.id] = this.fresh(); }
    this.applyAll();
  }
  fresh() { return { a: 0, o: [], c: 0, b: 0, ph: 0, w: 0, rk: 0, bs: 0 }; }

  // ------------------------------------------------------------------ building
  build(D) {
    const g = this.g, a = g.assets, wv = g.world_view, M = wv.mats, soft = wv.soft;
    const key = (k) => 'delve:' + D.id + ':' + k;
    const node = new Node(); node.setPos(...D.origin); this.root.add(node);
    const sn = (geo, mat, parent = node) => { const n = new Node(geo, mat); n.static = true; parent.add(n); return n; };
    const S = this.hasGeo(key('main')) ? null : (STATIC[D.id] ||= withQuality({ bevel: soft }, () => buildDelve(D)));
    // (a bright indoor material: the lamps make warm pools, but it's never gloomy down here)
    this.mat = this.mat || M.inside.clone({ amb: 0.95, rim: 0.25 });
    sn(a.cached(key('main'), () => S.main.smoothNormals(50)), this.mat);
    sn(a.cached(key('ice'), () => S.ice.smoothNormals(50)), M.ice);
    sn(a.cached(key('glow'), () => S.glow), M.flame);
    STATIC[D.id] = null;
    const V = this.v[D.id] = { node, gates: {}, melt: {}, boilers: [], t: 0 };
    const L = this.L.delves[D.id];
    // gates
    for (const [id, g0] of Object.entries(D.gates || {})) {
      const n = new Node(a.cached(key('gate:' + id), () => withQuality({ bevel: soft }, () => (g0.kind === 'ice' ? buildIceGate(D, g0) : buildRolls(D, g0)).smoothNormals(50))), g0.kind === 'ice' ? M.ice : this.mat);
      n.setPos(g0.kind === 'ice' ? 0 : (g0.x0 + g0.x1) / 2, 0, g0.kind === 'ice' ? g0.z : (g0.z0 + g0.z1) / 2);
      node.add(n); V.gates[id] = { n, g0, open: false, k: 1, col: L.gates[id] };
    }
    // the ribbon cannon, pointing at the heap of rolls, in its block of ice
    if (D.cannon) {
      const c = D.cannon, g2 = D.gates.g2, yaw = g2 ? Math.atan2((g2.x0 + g2.x1) / 2 - c.x, (g2.z0 + g2.z1) / 2 - c.z) : 0;
      V.cannon = sn(a.cached(key('cannon'), () => withQuality({ bevel: soft }, () => buildCannon().smoothNormals(50))), this.mat);
      V.cannon.static = false; V.cannon.setPos(c.x, 0, c.z); V.cannon.setRot(0, yaw, 0); V.cannonYaw = yaw;
      V.cannonIce = new Node(a.cached(key('cannonIce'), () => buildCannonIce().smoothNormals(50)), M.ice); V.cannonIce.setPos(c.x, 0, c.z); V.cannonIce.setRot(0, yaw, 0); node.add(V.cannonIce);
      V.thaw = 0;
    }
    // boilers: a frost crust while cold, a fire in the firebox once lit
    (D.boilers || []).forEach((b, i) => {
      const face = Math.atan2(0 - b.x, 69 - b.z);
      const ice = new Node(a.cached(key('bice'), () => buildBoilerIce(b).smoothNormals(50)), M.ice); ice.setPos(b.x, 0, b.z); node.add(ice);
      const fire = new Node(a.cached('delve:fire', () => buildFire()), M.flame);
      const fx = b.x + Math.sin(face) * (b.r + 0.02), fz = b.z + Math.cos(face) * (b.r + 0.02);
      fire.setPos(fx, 0.45, fz); fire.setRot(0, face, 0); fire.visible = false; node.add(fire);
      V.boilers.push({ ice, fire, b, at: dw(D, fx, 0.75, fz), top: dw(D, b.x, b.h + 0.1, b.z), lit: false, k: 0 });
    });
    if (D.arena) {
      V.rink = sn(a.cached(key('rink'), () => buildRink(D)), M.ice); V.rink.visible = false; V.rinkK = 0;
      const lift = buildLift();
      V.lift = new Node(); V.lift.setPos(D.lift[0], 0, D.lift[1]); V.lift.visible = false; node.add(V.lift);
      V.lift.add(new Node(a.cached(key('lift'), () => lift.g.smoothNormals(50)), this.mat), new Node(a.cached(key('liftGlow'), () => lift.gl), M.flame));
    }
    // the frosted door in the world (always there): wood glazed with frost, icicles, a glow round the edge
    const d = L.door;
    const door = new Node(a.cached(key('door'), () => withQuality({ bevel: soft }, () => {
      const q = new GB(), W = 1.8, Hd = 2.9, ICEG = '#bfe9ff';
      q.box(0, 0, -0.06, W, Hd, 0.12, '#6b4a32', { jitter: 0.03 });
      for (const x of [-0.6, 0, 0.6]) q.box(x, 0.05, 0.005, 0.54, Hd - 0.1, 0.05, '#8a6040', { jitter: 0.04, top: '#dceefa' });
      for (const y of [0.5, Hd - 0.6]) q.box(0, y, 0.03, W - 0.1, 0.14, 0.05, '#5a3a24', { jitter: 0.03 });
      q.box(0, Hd, -0.06, W + 0.36, 0.26, 0.22, '#5a3a24', { jitter: 0.03, top: '#eef6fc' });
      for (const sx of [-1, 1]) q.box(sx * (W / 2 + 0.09), 0, -0.06, 0.2, Hd + 0.05, 0.2, '#5a3a24', { jitter: 0.03 });
      q.sphere(0.62, 1.3, 0.09, 0.065, C.gold, { detail: 1 });
      // frost: icicles off the lintel, a crust round the bottom, and glowing frost lines round the frame
      for (let k = 0; k < 11; k++) { q.pushT(-W / 2 - 0.1 + k * ((W + 0.2) / 10), Hd, 0.07, 0, Math.PI); q.cone(0, 0, 0, 0.055, 0.2 + ((k * 7) % 5) * 0.07, 5, C.iceLight, { jitter: 0 }); q.pop(); }
      for (let k = 0; k < 8; k++) q.sphere(-W / 2 + 0.1 + k * (W / 7.4), 0.08 + ((k * 3) % 4) * 0.05, 0.05, 0.17, '#e8f4fc', { detail: 1, sz: 0.35, jitter: 0.02 });
      for (const sx of [-1, 1]) q.box(sx * (W / 2 + 0.005), 0.1, 0.06, 0.04, Hd - 0.2, 0.02, ICEG, { e: EMIT.GLOW, jitter: 0, bevel: 0 });
      q.box(0, Hd - 0.08, 0.06, W, 0.04, 0.02, ICEG, { e: EMIT.GLOW, jitter: 0, bevel: 0 });
      // a frost snowflake grown across the middle of the door
      q.pushT(0, 1.75, 0.065);
      for (let k = 0; k < 3; k++) { q.pushT(0, 0, 0, 0, 0, (k / 3) * Math.PI).box(0, -0.4, 0, 0.05, 0.8, 0.015, ICEG, { e: EMIT.GLOW, jitter: 0, bevel: 0 }).pop(); for (const sg of [-1, 1]) for (const d of [0.22, -0.22]) q.pushT(Math.sin((k / 3) * Math.PI) * d, Math.cos((k / 3) * Math.PI) * d, 0, 0, 0, (k / 3) * Math.PI + sg * 0.7).box(0, 0, 0, 0.035, 0.16, 0.015, ICEG, { e: EMIT.GLOW, jitter: 0, bevel: 0 }).pop(); }
      q.pop();
      return q.smoothNormals(50);
    })), M.inside);
    // (d.rot faces into the room: the door is drawn facing that way, its back against the wall)
    door.setPos(d.x - Math.sin(d.rot) * 0.08, d.y, d.z - Math.cos(d.rot) * 0.08); door.setRot(0, d.rot, 0);
    this.ground.add(door); V.door = door;
  }
  hasGeo(k) { const c = this.g.assets.geo; return !!(c && c.has && c.has(k)); }

  // ------------------------------------------------------------------ state from the Room
  welcome(list) {
    for (const D of Object.values(DELVES)) this.st[D.id] = this.fresh();
    for (const m of list || []) this.st[m.d] = { ...this.fresh(), ...m };
    this.applyAll(true);
  }
  on_dv(m) { const prev = this.st[m.d]; this.st[m.d] = { ...this.fresh(), ...m }; this.apply(DELVES[m.d], prev); }
  applyAll(instant) { for (const D of Object.values(DELVES)) this.apply(D, null, instant); }
  apply(D, prev, instant) {
    if (!D) return;
    const s = this.st[D.id], V = this.v[D.id], g = this.g;
    // gates: shut ones are in your physics, open ones melt away (or blow apart) and leave it
    for (const [id, G] of Object.entries(V.gates)) {
      const open = s.o.includes(id);
      if (open !== G.open) {
        G.open = open;
        if (open) { g.world.removeDynamic(G.col.id); if (instant || !prev) { G.k = 0; G.n.visible = false; } else V.melt[id] = 1; }
        else { if (!g.world.dynamic.has(G.col.id)) g.world.addDynamic(G.col); G.k = 1; G.n.visible = true; G.n.setScale(1, 1, 1); delete V.melt[id]; }
      } else if (!open && !g.world.dynamic.has(G.col.id)) g.world.addDynamic(G.col);
    }
    // the rink (your own copies of the hall's tiles freeze too, so you slide just as the Room says you do)
    if (D.arena) {
      const hall = roomOf(D, D.arena.room), [ox, , oz] = D.origin;
      for (const c of this.tiles[D.id]) { const lx = c.x - ox, lz = c.z - oz; c.ice = !!s.rk && lz > hall.z0 && !D.vents.some((v) => Math.hypot(lx - v.x, lz - v.z) < D.ventR); }
      if (instant) V.rinkK = s.rk ? 1 : 0;
      V.lift.visible = !!s.w;
    }
    V.boilers.forEach((B, i) => { const lit = !!(s.b & (1 << i)); if (lit && !B.lit && !instant && prev) this.lightFx(B); B.lit = lit; if (instant) B.k = lit ? 1 : 0; });
    if (V.cannonIce && instant) V.thaw = s.c / D.cannon.need;
  }
  lightFx(B) {
    const E = this.g.effects, [x, y, z] = B.at;
    for (let i = 0; i < 26; i++) E.glow.add(x, y, z, (R() - 0.5) * 3, 1 + R() * 3, (R() - 0.5) * 3, 0.6 + R() * 0.4, 0.08 + R() * 0.06, R() < 0.5 ? FIRE : [1, 0.85, 0.4], { grav: 1, drag: 2 });
    E.puff(x, y, z, 0.6, 10);
    this.g.audio.play('whoosh', { pos: B.at, vol: 0.7, pitch: 0.6 });
  }
  // one-off moments: a gate melting, the cannon firing, a boiler lit, the rink, Jack escaping
  on_dfx(m) {
    const D = DELVES[m.d]; if (!D) return;
    const g = this.g, E = g.effects, A = g.audio;
    if (m.k === 'gate') {
      const g0 = D.gates[m.g]; if (!g0) return;
      const [x, y, z] = g0.kind === 'ice' ? dw(D, 0, 1.6, g0.z) : dw(D, (g0.x0 + g0.x1) / 2, 1.8, (g0.z0 + g0.z1) / 2);
      if (g0.kind === 'ice') { E.shatter(x, y - 1.6, z, 3.4); for (let i = 0; i < 30; i++) E.glow.add(x + (R() - 0.5) * 3, y + (R() - 0.5) * 3, z, (R() - 0.5) * 4, R() * 3, (R() - 0.5) * 4, 0.7, 0.08, ICE, { grav: 3, drag: 1.5 }); A.play('shatter', { pos: [x, y, z], vol: 0.9 }); }
      else { E.confetti(x, y, z, [[1, 0.36, 0.5], [0.24, 0.86, 0.52], [1, 0.79, 0.24], [0.24, 0.6, 1]], 60, 6, 7); E.puff(x, y - 1, z, 2.2, 40); A.play('boomph', { pos: [x, y, z], vol: 1 }); }
      if (delveAt(g.me.m.x, g.me.m.y, g.me.m.z)) g.ui.callout(m.g === 'g2' ? 'The way is clear!' : 'The ice melted!', 'good');
    } else if (m.k === 'cannon') {
      const c = D.cannon, V = this.v[D.id], [x, y, z] = dw(D, c.x, 1.2, c.z);
      E.confetti(x, y + 0.6, z, [[1, 0.36, 0.5], [0.24, 0.86, 0.52], [1, 0.79, 0.24]], 40, 3, 6);
      A.play('cannon', { pos: [x, y, z], vol: 1 }); V.kick = 1;
      if (delveAt(g.me.m.x, g.me.m.y, g.me.m.z)) g.ui.callout('The ribbon cannon is thawed! BOOM!', 'good');
    } else if (m.k === 'boiler') {
      const B = this.v[D.id].boilers[m.i]; if (B) this.lightFx(B);
    } else if (m.k === 'rink') {
      const [x, y, z] = dw(D, D.arena.cx, 0.2, D.arena.cz);
      for (let i = 0; i < 50; i++) { const a = R() * 6.28, r = R() * 11; E.glow.add(x + Math.cos(a) * r, y, z + Math.sin(a) * r, 0, 0.6, 0, 0.9, 0.12, ICE, { grav: 0, drag: 1 }); }
      A.play('freeze', { pos: [x, y, z], vol: 0.9 });
      if (delveAt(g.me.m.x, g.me.m.y, g.me.m.z)) g.ui.callout('The floor froze into a rink! Warm up on the vents', 'bad');
    } else if (m.k === 'escape') {
      const p = g.players.get(m.id);
      if (p) for (let i = 0; i < 40; i++) E.glow.add(p.x, p.y + 1, p.z, (R() - 0.5) * 3, 2 + R() * 5, (R() - 0.5) * 3, 1.2, 0.1, ICE, { grav: -1, drag: 1 });
      A.play('fanfare', { vol: 0.8 });
      if (delveAt(g.me.m.x, g.me.m.y, g.me.m.z)) g.ui.banner('Jack Frost escaped!', 'He dropped something... and the lift is working again');
    }
  }
  // Jack's lines: a speech bubble over him and a line along the bottom of the screen
  on_bsay(m) {
    const line = BOSS_LINES[m.k]; if (!line) return;
    const g = this.g, p = g.players.get(m.id);
    if (!p || !delveAt(g.me.m.x, g.me.m.y, g.me.m.z)) return;
    g.ui.bubble(p, null, line);
    g.ui.bossLine && g.ui.bossLine((p.info && p.info.name) || 'Jack Frost', line);
  }

  // ------------------------------------------------------------------ every frame
  update(dt) {
    const g = this.g, cam = g.cam.pos, me = g.me;
    this.t += dt;
    const pocket = cam[1] > POCKET_MIN_Y || !!(me && me.m && me.m.y > POCKET_MIN_Y);
    if (pocket !== this.pocket) {
      this.pocket = pocket;
      this.root.visible = pocket;
      g.world_view.root.visible = !pocket; // (nothing of the world can be seen from in here, or this from out there)
      this.ground.visible = !pocket;
    }
    const lit = {};
    for (const D of Object.values(DELVES)) {
      const V = this.v[D.id], s = this.st[D.id];
      // melting gates: they sink and shrink, then go
      for (const [id, k0] of Object.entries(V.melt)) {
        const G = V.gates[id], k = Math.max(0, k0 - dt * (G.g0.kind === 'ice' ? 1.3 : 3));
        V.melt[id] = k; G.n.setScale(1, Math.max(0.01, k), 1);
        if (pocket && G.g0.kind === 'ice' && R() < 0.6) { const [x, y, z] = dw(D, (R() - 0.5) * G.g0.w, DOOR_Y * k, G.g0.z); g.effects.glow.add(x, y, z, 0, -1, 0, 0.6, 0.07, ICE, { grav: 4, drag: 1 }); }
        if (k <= 0) { G.n.visible = false; delete V.melt[id]; }
      }
      // the cannon's ice shrinks as it thaws; a kick when it fires
      if (V.cannonIce) {
        const want = clamp(s.c / D.cannon.need, 0, 1);
        if (want > V.thaw + 0.001 && pocket) { const [x, y, z] = dw(D, D.cannon.x, 1, D.cannon.z); for (let i = 0; i < 4; i++) g.effects.glow.add(x + (R() - 0.5) * 2, y + R() * 0.8, z + (R() - 0.5) * 2, 0, -0.5, 0, 0.5, 0.06, ICE, { grav: 3, drag: 1 }); }
        V.thaw += (want - V.thaw) * Math.min(1, dt * 4);
        const k = 1 - V.thaw;
        V.cannonIce.visible = k > 0.02; V.cannonIce.setScale(0.55 + 0.45 * k, Math.max(0.05, k), 0.55 + 0.45 * k);
        if (V.kick > 0) { V.kick = Math.max(0, V.kick - dt * 2.5); V.cannon.setPos(D.cannon.x - Math.sin(V.cannonYaw) * V.kick * 0.4, 0, D.cannon.z - Math.cos(V.cannonYaw) * V.kick * 0.4); }
      }
      // boilers: the fire grows in, flickers, throws sparks; the frost crust melts off
      V.boilers.forEach((B, i) => {
        B.k += ((B.lit ? 1 : 0) - B.k) * Math.min(1, dt * 2.5);
        B.ice.visible = B.k < 0.98; B.ice.setScale(1, Math.max(0.02, 1 - B.k), 1);
        B.fire.visible = B.k > 0.02;
        if (B.fire.visible) { const f = 0.85 + 0.15 * Math.sin(this.t * 17 + i * 2) * Math.sin(this.t * 7.3 + i); B.fire.setScale(B.k * (0.9 + 0.1 * f), B.k * f, B.k); }
        if (pocket && B.lit && R() < dt * 6) { const [x, y, z] = B.at; g.effects.glow.add(x + (R() - 0.5) * 0.5, y, z + (R() - 0.5) * 0.5, (R() - 0.5) * 0.6, 1 + R(), (R() - 0.5) * 0.6, 0.8, 0.05, FIRE, { grav: -0.5, drag: 1 }); }
        lit['boiler' + i] = 0.12 + 0.88 * B.k;
      });
      // the rink fades in; warm shimmer over the vents
      if (V.rink) {
        V.rinkK += ((s.rk ? 1 : 0) - V.rinkK) * Math.min(1, dt * 3);
        V.rink.visible = V.rinkK > 0.05;
        if (pocket) for (const v of D.vents) if (R() < dt * 5) { const [x, y, z] = dw(D, v.x + (R() - 0.5) * 1.6, 0.1, v.z + (R() - 0.5) * 1.6); g.effects.soft.add(x, y, z, 0, 0.9 + R() * 0.5, 0, 1.4, 0.35, [1, 0.85, 0.7], { grav: -0.2, drag: 0.5, grow: 1.5, a: 0.18 }); }
        if (V.lift.visible) V.lift.setRot(0, this.t * 0.4, 0);
      }
    }
    setDelveLights(lit);
    // the frosted door twinkles when you're in the Toy Works (so you spot it)
    if (!pocket && me && me.m) for (const D of Object.values(DELVES)) {
      const d = this.L.delves[D.id].door;
      if (Math.hypot(me.m.x - d.x, me.m.z - d.z) < 22 && Math.abs(me.m.y - d.y) < 4 && R() < dt * 9) {
        const u = (R() - 0.5) * 1.9, y = d.y + R() * 3, fx = Math.cos(d.rot), fz = -Math.sin(d.rot);
        g.effects.glow.add(d.x + fx * u + Math.sin(d.rot) * 0.15, y, d.z + fz * u + Math.cos(d.rot) * 0.15, Math.sin(d.rot) * 0.3, 0.25, Math.cos(d.rot) * 0.3, 1.2, 0.06, ICE, { grav: -0.1, drag: 0.8 });
      }
    }
    if (pocket) this.bossFx(dt);
    const bi = this.bossInfo();
    g.ui.bossBar && g.ui.bossBar(bi);
    // the boss fight has the battle music; back to the village tune when it's over
    if (!!bi !== !!this.bossMusic) { this.bossMusic = !!bi; g.audio.music(bi ? 'battle' : g.mode.teams ? 'battle' : 'village'); }
  }
  // the real Jack leaves sparkling footprints on the floor as he skates (his ice copies don't)
  bossFx(dt) {
    for (const p of this.g.players.values()) {
      if (!p.info.boss || p.info.dc || p.frozen) continue;
      p.printT = (p.printT || 0) - dt;
      if (p.printT <= 0 && p.speed > 1) {
        p.printT = 0.12; p.printSide = -(p.printSide || 1);
        const side = p.printSide, x = p.x + Math.cos(p.yaw) * side * 0.16, z = p.z - Math.sin(p.yaw) * side * 0.16;
        this.g.effects.glow.add(x, p.y + 0.06, z, 0, 0.15, 0, 2.4, 0.11, [0.75, 0.92, 1], { grav: 0, drag: 2, a: 0.95 });
        if (R() < 0.5) this.g.effects.glow.add(x, p.y + 0.1, z, (R() - 0.5) * 0.4, 0.5 + R() * 0.6, (R() - 0.5) * 0.4, 0.8, 0.05, [1, 1, 1], { grav: 0.4, drag: 1.5 });
      }
    }
  }
  bossInfo() {
    const g = this.g, me = g.me;
    if (!me || !me.m || me.m.y < POCKET_MIN_Y) return null;
    for (const D of Object.values(DELVES)) {
      const s = this.st[D.id]; if (!s.bs || s.w) continue; // (gone as soon as he's beaten)
      const p = g.players.get(s.bs); if (!p) continue;
      if (!delveAt(me.m.x, me.m.y, me.m.z) || delveAt(me.m.x, me.m.y, me.m.z).D !== D) continue;
      return { name: BOSS[D.boss].name, k: clamp(p.warmth / (p.max || 1), 0, 1), ph: s.ph };
    }
    return null;
  }

  // ------------------------------------------------------------------ prompts
  prompts(opts, m) {
    const g = this.g, send = (a, extra) => g.send({ t: 'dlv', a, ...extra });
    if (!g.mode || g.mode.id !== 'freeRoam') return;
    const col = new Set(g.profile.data.collected || []);
    if (m.y < POCKET_MIN_Y) {
      for (const D of Object.values(DELVES)) {
        const d = this.L.delves[D.id].door, dd = Math.hypot(m.x - d.x, m.z - d.z);
        if (dd < 2.3 && Math.abs(m.y - d.y) < 1.6) {
          const can = (g.quests && g.quests[D.quest]) || col.has('delve_' + D.id);
          opts.push({ d: dd * 0.8, label: can ? 'Go down to the machine floor' : 'Try the frosted door', icon: 'door', act: () => send('enter', { d: D.id }) });
        }
      }
      return;
    }
    const at = delveAt(m.x, m.y, m.z); if (!at) return;
    const D = at.D, s = this.st[D.id];
    for (const e of D.exits) { const d = Math.hypot(at.lx - e.x, at.lz - e.z); if (d < 2.0) opts.push({ d, label: 'Climb back up to the Toy Works', icon: 'door', act: () => send('exit') }); }
    if (s.w && D.lift) { const d = Math.hypot(at.lx - D.lift[0], at.lz - D.lift[1]); if (d < 2.4) opts.push({ d: d * 0.5, label: 'Ride the lift up', icon: 'lift', act: () => send('exit') }); }
    (D.boilers || []).forEach((b, i) => {
      if (s.b & (1 << i)) return;
      const d = Math.hypot(at.lx - b.x, at.lz - b.z) - b.r;
      if (d < 1.6) opts.push({ d, label: 'Light the boiler', icon: 'fire', act: () => send('boiler', { i }) });
    });
    for (const r of g.ents.values()) {
      if (r.e.k !== 'scrap' || col.has('scrap_' + r.e.it)) continue;
      const d = Math.hypot(m.x - r.e.x, m.z - r.e.z);
      if (d < 2.4 && Math.abs(m.y - r.e.y) < 2.5) opts.push({ d: d * 0.5, label: 'Pick up the paper scrap', icon: 'star', act: () => g.send({ t: 'open', id: r.e.id }) });
    }
  }

  dispose() {
    this.g.scene.remove(this.root); this.g.scene.remove(this.ground);
    this.g.world_view.root.visible = true;
    for (const D of Object.values(DELVES)) for (const G of Object.values(this.v[D.id].gates)) this.g.world.removeDynamic(G.col.id);
    for (const list of Object.values(this.tiles)) for (const c of list) c.ice = false;
    setDelveLights({});
  }
}
const DOOR_Y = 3.6;
export function scrapGeo(game) { return game.assets.cached('delve:scrap', () => buildScrap()); }
