// Delves on the client (v0.22): the rooms (built once, shown only while the camera is up in a pocket, and the
// world hidden while it is), the doors into them out in the world, the parts that change, the prompts, the
// bosses' lines and the boss bar. The Room decides all of it (Delves in shared/sim/delve.js); this only shows it,
// and keeps your own physics in step (gates, bridges, rink tiles).
//   The Icebound Workshop: ice gates that melt, the ribbon cannon thawing out of its ice, boilers lighting, the hall
//   freezing into a rink, Jack Frost's sparkling footprints, the lift out.
//   Thunderpaw's Hollow (v0.24): the pine Bjorn fells across the gorge, the Cliff Kickers and their snowslides,
//   where Thunderpaw's boulders will land, his snow waves, the ice plugs cracking, the Steamspring thawing, steam,
//   his hug and his laugh, the ice chute out.
//   The Lighthouse Climb (v0.31): TowerView.js. The Frost Palace (v0.34): PalaceView.js.
import { Node, Material } from '../engine/scene.js';
import { GB, withQuality, EMIT } from '../engine/geometry.js';
import { DELVES, POCKET_MIN_Y, delveAt, dw, ownDelveTiles, roomOf, roomY, floorAt } from '../../../shared/world/delves.js';
import { BOSS_LINES, BOSS } from '../../../shared/sim/delve.js';
import { buildDelve, buildIceGate, buildRolls, buildCannon, buildCannonIce, buildBoilerIce, buildFire, buildLift, buildRink, buildScrap } from '../assets/procedural/delves.js';
import { buildPine, buildStump, buildGoat, buildPlug, buildPlugCracks, buildPoolIce, buildPoolWater, buildChute } from '../assets/procedural/hollow.js';
import { CHARACTERS } from '../../../shared/content/characters.js';
import { setDelveLights } from '../world/lights.js';
import { C } from '../assets/palette.js';
import { TowerView, EVENING } from './TowerView.js';
import { PalaceView, NIGHT, sleighGeo } from './PalaceView.js';
import { FEAST } from '../../../shared/world/palace.js';

const R = Math.random, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const STATIC = {}; // the static builds, kept only until they're on the GPU
const ICE = [0.72, 0.9, 1], FIRE = [1, 0.62, 0.25], STEAM = [0.96, 0.97, 1], SNOWC = [0.95, 0.97, 1];
const PINE_LEN = 8.6, PINE_BASE = -0.49, GOAT_S = 1.3; // (goats a touch bigger than life, so you spot them up on their perches) // the pine Bjorn fells: its height, and its root below the near floor

export class DelveView {
  // Delves only exist in your own world (never in a battle), and each one's rooms are built the first time they're
  // wanted: when you get near its door, when you stand still for a moment (so the cost lands where nobody notices),
  // or when you arrive in it. The gates are in your physics from the start either way.
  constructor(game) {
    this.g = game; this.L = game.L; this.t = 0; this.on = false; this.idleT = 0;
    this.st = {}; this.v = {}; this.pocket = false; this.cur = null; this.told = {};
    this.root = new Node(); this.root.visible = false; game.scene.add(this.root);
    this.ground = new Node(); game.scene.add(this.ground);
    this.tiles = {};
    for (const D of Object.values(DELVES)) this.st[D.id] = this.fresh();
  }
  ensure(D) {
    if (!this.on) return null;
    if (!this.v[D.id]) { this.build(D); this.apply(D, null, true); this.v[D.id].node.visible = !this.curShown || D.id === this.curShown; } // (one built while you're down in another stays hidden)
    return this.v[D.id];
  }
  fresh() { return { a: 0, o: [], c: 0, b: 0, ph: 0, w: 0, rk: 0, bs: 0, pl: [], gs: 0 }; }
  inside(D) { const me = this.g.me; if (!me || !me.m) return false; const at = delveAt(me.m.x, me.m.y, me.m.z); return !!at && at.D === D; }

  // ------------------------------------------------------------------ building
  build(D) {
    const g = this.g, a = g.assets, wv = g.world_view, M = wv.mats, soft = wv.soft;
    const key = (k) => 'delve:' + D.id + ':' + k;
    const node = new Node(); node.setPos(...D.origin); this.root.add(node);
    const sn = (geo, mat, parent = node) => { const n = new Node(geo, mat); n.static = true; parent.add(n); return n; };
    const S = D.style === 'palace' || this.hasGeo(key('main')) ? null : (STATIC[D.id] ||= withQuality({ bevel: soft }, () => buildDelve(D)));
    // (a bright indoor material: the lamps make warm pools, but it's never gloomy down here)
    this.mat = this.mat || M.inside.clone({ amb: 0.95, rim: 0.25 });
    const palace = D.style === 'palace'; // (it draws its own rooms, one at a time)
    if (!palace) {
      sn(a.cached(key('main'), () => S.main.smoothNormals(50)), this.mat);
      sn(a.cached(key('ice'), () => S.ice.smoothNormals(50)), M.ice);
      sn(a.cached(key('glow'), () => S.glow), M.flame);
    }
    STATIC[D.id] = null;
    const V = this.v[D.id] = { node, gates: {}, melt: {}, boilers: [], t: 0, slides: [], waves: [], marks: [], plugs: [], goats: [] };
    const L = this.L.delves[D.id], ay = D.arena ? roomY(roomOf(D, D.arena.room)) : 0;
    const geo = (k, f) => a.cached(key(k), () => withQuality({ bevel: soft }, () => f().smoothNormals(50)));
    // gates: ice walls and the heap of ribbon rolls (the Workshop); the pine for the log bridge (the Hollow)
    for (const [id, g0] of Object.entries(D.gates || {})) {
      if (g0.kind === 'bridge') {
        const pine = new Node(geo('pine', () => buildPine(PINE_LEN)), this.mat); pine.setPos(g0.tree[0], (g0.nearY || 0) + PINE_BASE, g0.tree[1]); node.add(pine);
        const stump = new Node(geo('stump', () => buildStump()), this.mat); stump.setPos(g0.tree[0], g0.nearY || 0, g0.tree[1] - 0.45); stump.visible = false; node.add(stump);
        V.gates[id] = { n: pine, stump, g0, open: false, k: 1, fall: 0 };
        continue;
      }
      const n = g0.look ? new Node() : new Node(geo('gate:' + id, () => (g0.kind === 'ice' ? buildIceGate(D, g0) : buildRolls(D, g0))), g0.kind === 'ice' ? M.ice : this.mat);
      n.setPos(g0.kind === 'ice' ? 0 : (g0.x0 + g0.x1) / 2, g0.y || 0, g0.kind === 'ice' ? g0.z : (g0.z0 + g0.z1) / 2);
      node.add(n); V.gates[id] = { n, g0, open: false, k: 1 };
    }
    // the ribbon cannon, pointing at the heap of rolls, in its block of ice
    if (D.cannon) {
      const c = D.cannon, g2 = D.gates.g2, yaw = g2 ? Math.atan2((g2.x0 + g2.x1) / 2 - c.x, (g2.z0 + g2.z1) / 2 - c.z) : 0;
      V.cannon = sn(geo('cannon', () => buildCannon()), this.mat);
      V.cannon.static = false; V.cannon.setPos(c.x, 0, c.z); V.cannon.setRot(0, yaw, 0); V.cannonYaw = yaw;
      V.cannonIce = new Node(a.cached(key('cannonIce'), () => buildCannonIce().smoothNormals(50)), M.ice); V.cannonIce.setPos(c.x, 0, c.z); V.cannonIce.setRot(0, yaw, 0); node.add(V.cannonIce);
      V.thaw = 0;
    }
    // boilers: a frost crust while cold, a fire in the firebox once lit
    if (!palace) (D.boilers || []).forEach((b, i) => {
      const by = b.y || 0, br = roomOf(D, D.rooms.find((r) => b.z > r.z0 && b.z < r.z1).id), face = Math.atan2((br.x0 + br.x1) / 2 - b.x, (br.z0 + br.z1) / 2 - b.z); // (its firebox faces the middle of its room)
      const ice = new Node(a.cached(key('bice'), () => buildBoilerIce(b).smoothNormals(50)), M.ice); ice.setPos(b.x, by, b.z); node.add(ice);
      const fire = new Node(a.cached('delve:fire', () => buildFire()), M.flame);
      const fx = b.x + Math.sin(face) * (b.r + 0.02), fz = b.z + Math.cos(face) * (b.r + 0.02);
      fire.setPos(fx, by + 0.45, fz); fire.setRot(0, face, 0); fire.visible = false; node.add(fire);
      V.boilers.push({ ice, fire, b, at: dw(D, fx, by + 0.75, fz), top: dw(D, b.x, by + b.h + 0.1, b.z), lit: false, k: 0 });
    });
    if (D.arena) {
      if (D.rooms.some((r) => r.tiles)) { V.rink = sn(a.cached(key('rink'), () => buildRink(D)), M.ice); V.rink.visible = false; V.rinkK = 0; }
      // the way out once the boss is done: the Workshop's lift, the Hollow's ice chute (in the wall behind it)
      V.lift = new Node(); V.lift.setPos(D.lift[0], ay, D.lift[1]); V.lift.visible = false; node.add(V.lift);
      if (D.style === 'cave') {
        const ch = buildChute(), r = roomOf(D, D.arena.room);
        V.lift.add(new Node(a.cached(key('chute'), () => ch.g.smoothNormals(50)), this.mat), new Node(a.cached(key('chuteGlow'), () => ch.gl), M.flame));
        V.lift.setPos(D.lift[0], ay, r.z1 - 0.3); V.lift.setRot(0, Math.PI, 0); V.liftSpin = false;
      } else if (D.style !== 'tower' && !palace) {
        const lift = buildLift(); V.liftSpin = true;
        V.lift.add(new Node(a.cached(key('lift'), () => lift.g.smoothNormals(50)), this.mat), new Node(a.cached(key('liftGlow'), () => lift.gl), M.flame));
      }
    }
    // Cliff Kickers on their perches (facing down the slope), and the snowslides they kick
    (D.goats || []).forEach((G) => {
      const n = new Node(a.cached('delve:goat', () => withQuality({ bevel: soft }, () => buildGoat().smoothNormals(60))), this.mat);
      n.setPos(G.x, G.y, G.z); n.setRot(0, Math.PI + (G.x < 0 ? 0.5 : -0.5), 0); n.setScale(GOAT_S); node.add(n);
      V.goats.push({ n, G, gone: false, k: 1, hop: 0, kick: 0 });
    });
    if (D.slides) {
      V.slideGeo = a.cached('delve:slide', () => { const q = new GB(); q.sphere(0, 0, 0, 1, '#ffffff', { detail: 2, noise: 0.18, jitter: 0.03 }); return q.smoothNormals(70); });
    }
    // the steam vents' ice plugs (with their cracks), and the frozen pool with the warm spring under it
    (D.plugs || []).forEach((pl) => {
      const n = new Node(a.cached('delve:plug', () => buildPlug().smoothNormals(50)), M.ice); n.setPos(pl.x, ay, pl.z); node.add(n);
      const cr = new Node(a.cached('delve:plugCracks', () => buildPlugCracks()), M.flame); cr.visible = false; n.add(cr);
      V.plugs.push({ n, cr, pl, hits: 0, gone: false, k: 1 });
    });
    if (D.pool) {
      V.poolIce = new Node(a.cached(key('poolIce'), () => buildPoolIce(D.pool.r).smoothNormals(50)), M.ice); V.poolIce.setPos(D.pool.x, ay, D.pool.z); node.add(V.poolIce);
      V.poolWater = new Node(a.cached(key('poolWater'), () => buildPoolWater(D.pool.r).smoothNormals(50)), M.flame); V.poolWater.setPos(D.pool.x, ay, D.pool.z); V.poolWater.visible = false; node.add(V.poolWater);
      V.thawK = 0;
    }
    // a snow wave's crest: a thin torus, stretched up (a wall of powder) and out to the wave's radius as it rolls
    V.ringGeo = a.cached('delve:ring', () => { const q = new GB(); q.torus(0, 0, 0, 1, 0.02, 64, 6, '#f4f8ff', { jitter: 0 }); return q; });
    // where a boulder will land: a soft blue shadow on the snow inside a glowing ring, closing in as it falls
    V.markGeo = a.cached('delve:mark', () => { const q = new GB(); q.cyl(0, 0, 0, 0.92, 0.92, 0.015, 24, '#a9b8d4', { jitter: 0, bevel: 0 }); q.cyl(0, 0.004, 0, 0.5, 0.5, 0.015, 20, '#93a4c4', { jitter: 0, bevel: 0 }); q.torus(0, 0.02, 0, 1, 0.06, 28, 4, '#ff8a5c', { e: EMIT.GLOW, jitter: 0 }); return q; });
    if (D.style === 'tower') V.tower = new TowerView(this, D, V, S);
    if (palace) V.palace = new PalaceView(this, D, V);
    // the door in the world: the Workshop's frosted door in the Toy Works (the Hollow's cave mouth is scenery)
    const d = L.door;
    if (!D.door.open) { V.mouth = d; return; }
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
      for (let k = 0; k < 3; k++) { q.pushT(0, 0, 0, 0, 0, (k / 3) * Math.PI).box(0, -0.4, 0, 0.05, 0.8, 0.015, ICEG, { e: EMIT.GLOW, jitter: 0, bevel: 0 }).pop(); for (const sg of [-1, 1]) for (const dd of [0.22, -0.22]) q.pushT(Math.sin((k / 3) * Math.PI) * dd, Math.cos((k / 3) * Math.PI) * dd, 0, 0, 0, (k / 3) * Math.PI + sg * 0.7).box(0, 0, 0, 0.035, 0.16, 0.015, ICEG, { e: EMIT.GLOW, jitter: 0, bevel: 0 }).pop(); }
      q.pop();
      return q.smoothNormals(50);
    })), M.inside);
    // (d.rot faces into the room: the door is drawn facing that way, its back against the wall)
    door.setPos(d.x - Math.sin(d.rot) * 0.08, d.y, d.z - Math.cos(d.rot) * 0.08); door.setRot(0, d.rot, 0);
    this.ground.add(door); V.door = door;
  }
  // (is a delve's own look one of the bigger ones, with a file to itself?)
  own(V) { return V.tower || V.palace; }
  // Santa's sleigh, parked by the road (its runners flat on the snow, whichever way that slopes)
  parkSleigh() {
    const p = this.L.props.find((q) => q.id === 'santaSleigh'); if (!p) return; const T = this.g.world.T, s = Math.sin(p.rot), c = Math.cos(p.rot), H = (k, w) => T.heightAt(p.x + s * k + c * w, p.z + c * k - s * w), f = H(1.4, 0), b = H(-1.4, 0), l = H(0, -0.62), r = H(0, 0.62);
    const n = this.parked = new Node(sleighGeo(this.g.assets), new Material({ toon: 0, rim: 1, spec: 0.3, char: 1 })); n.setPos(p.x, (f + b + l + r) / 4 + 0.225, p.z); n.setRot(-Math.atan2(f - b, 2.8), p.rot, Math.atan2(r - l, 1.24)); n.maxDist = 120; this.ground.add(n);
  }
  hasGeo(k) { const c = this.g.assets.geo; return !!(c && c.has && c.has(k)); }

  // ------------------------------------------------------------------ state from the Room
  welcome(list) {
    // (the mode has arrived by now: delves are for your own world)
    this.on = !this.g.mode || this.g.mode.id === 'freeRoam';
    if (this.on) this.tiles = ownDelveTiles(this.g.world, this.g.L);
    for (const D of Object.values(DELVES)) this.st[D.id] = this.fresh();
    for (const m of list || []) this.st[m.d] = { ...this.fresh(), ...m };
    this.applyAll(true);
  }
  on_dv(m) { const prev = this.st[m.d]; this.st[m.d] = { ...this.fresh(), ...m }; this.apply(DELVES[m.d], prev); }
  applyAll(instant) { for (const D of Object.values(DELVES)) this.apply(D, null, instant); }
  apply(D, prev, instant) {
    if (!D || !this.on) return;
    const s = this.st[D.id], V = this.v[D.id], g = this.g, w = g.world, L = this.L.delves[D.id];
    const add = (c) => { if (c && !w.dynamic.has(c.id)) w.addDynamic(c); }, rem = (c) => { if (c) w.removeDynamic(c.id); };
    // gates in your physics (built or not): a shut one blocks you, an open one doesn't (a bridge's log is there)
    for (const [id, col] of Object.entries(L.gates)) {
      const extra = (L.extra || {})[id] || [], deck = (L.decks || {})[id];
      if (s.o.includes(id)) { rem(col); extra.forEach(rem); add(deck); } else { add(col); extra.forEach(add); rem(deck); }
    }
    // the rink (your own copies of the hall's tiles freeze too, so you slide just as the Room says you do)
    if (D.arena && (this.tiles[D.id] || []).length) {
      const hall = roomOf(D, D.arena.room), [ox, , oz] = D.origin;
      for (const c of this.tiles[D.id]) { const lx = c.x - ox, lz = c.z - oz; c.ice = !!s.rk && lz > hall.z0 && !(D.vents || []).some((v) => Math.hypot(lx - v.x, lz - v.z) < D.ventR); }
    }
    if (!V) return; // (its rooms aren't built yet: they'll be put right when they are)
    // gates: open ones melt away (or blow apart, or fall across the gap)
    for (const [id, G] of Object.entries(V.gates)) {
      const open = s.o.includes(id);
      if (open === G.open) continue;
      G.open = open;
      if (open) {
        if (G.g0.kind === 'bridge') { G.fall = instant || !prev ? 1 : 0; G.stump.visible = true; this.placePine(G); }
        else if (instant || !prev) { G.k = 0; G.n.visible = false; } else V.melt[id] = 1;
      } else {
        G.k = 1; G.n.visible = true; delete V.melt[id];
        if (G.g0.kind === 'bridge') { G.fall = 0; G.stump.visible = false; this.placePine(G); } else G.n.setScale(1, 1, 1);
      }
    }
    if (V.rink && instant) V.rinkK = s.rk ? 1 : 0;
    if (V.lift && !D.liftGiven) V.lift.visible = !!s.w;
    if (this.own(V)) this.own(V).apply(s, prev, instant);
    V.boilers.forEach((B, i) => { const lit = !!(s.b & (1 << i)); if (lit && !B.lit && !instant && prev) this.lightFx(B); B.lit = lit; if (instant) B.k = lit ? 1 : 0; });
    if (V.cannonIce && instant) V.thaw = s.c / D.cannon.need;
    // the Hollow: plugs, goats, the pool
    const need = D.boss ? (BOSS[D.boss].plugHits || 2) : 2;
    V.plugs.forEach((P, i) => {
      const hits = (s.pl || [])[i] | 0, gone = hits >= need;
      P.hits = hits; P.cr.visible = hits > 0 && !gone;
      if (gone !== P.gone) { P.gone = gone; if (instant || !prev) { P.k = gone ? 0 : 1; P.n.visible = !gone; } }
    });
    V.goats.forEach((G, i) => {
      const gone = !!(s.gs & (1 << i));
      if (gone !== G.gone) { G.gone = gone; G.hop = instant || !prev ? 0 : 1; if (instant || !prev) { G.k = gone ? 0 : 1; G.n.visible = !gone; } }
    });
    if (V.poolIce && (instant || !prev)) V.thawK = s.w ? 1 : 0;
    if (!s.a || s.w) { for (const W of V.waves) V.node.remove(W.n); V.waves.length = 0; }
  }
  // the felled pine: upright at fall 0, lying across the gap at 1 (pivoting at its root, toward +z)
  placePine(G) {
    const g0 = G.g0, down = Math.atan2((g0.y || 0) + 0.08 - ((g0.nearY || 0) + 0.12), (g0.z + 0.5) - g0.near);
    // (it speeds up as it goes, like a real tree, and lands with a little bounce)
    const f = clamp(G.fall, 0, 1), bounce = G.fall >= 1 && G.bounceT > 0 ? Math.sin(G.bounceT * 18) * G.bounceT * 0.06 : 0;
    G.n.setRot((Math.PI / 2 - down) * f - bounce, 0, 0);
  }
  lightFx(B) {
    const E = this.g.effects, [x, y, z] = B.at;
    for (let i = 0; i < 26; i++) E.glow.add(x, y, z, (R() - 0.5) * 3, 1 + R() * 3, (R() - 0.5) * 3, 0.6 + R() * 0.4, 0.08 + R() * 0.06, R() < 0.5 ? FIRE : [1, 0.85, 0.4], { grav: 1, drag: 2 });
    E.puff(x, y, z, 0.6, 10);
    this.g.audio.play('whoosh', { pos: B.at, vol: 0.7, pitch: 0.6 });
  }
  // a puff of steam (soft, growing, rising); none right in front of the camera, where one sprite would fill the
  // screen (they're the heaviest thing to draw down here)
  steam(x, y, z, vx, vy, vz, life, size, grow = 1.4, a = 0.32) {
    const c = this.g.cam.pos;
    if (Math.hypot(x - c[0], y - c[1], z - c[2]) < 3.5) return;
    this.g.effects.soft.add(x, y, z, vx, vy, vz, life, size, STEAM, { grav: -0.2, drag: 0.6, grow, a });
  }
  // a snowball bounced off a Bop Seal's nose (which one: the collider it remembers)
  onBop(b) { const V = this.v.lighthouse; if (!V || !V.tower) return; const L = this.L.colliders.find((c) => c.id === b.bopped); if (L) V.tower.onBop(b, L); }
  // out of Santa's sleigh, on to the palace steps: he'll wait; and somebody's very pleased you came
  landed() { const V = this.ensure(DELVES.palace); if (V) V.palace.landed(); }
  // the giant in the Frost Palace: what's worth aiming at just now, and where to look
  crystals() { const V = this.v.palace; return V && this.st.palace.bs && !this.st.palace.w && this.cur === 'palace' ? V.palace.crystals(this.st.palace) : []; }
  watch() { const s = this.st.palace; return s.bs && !s.w && this.cur === 'palace' && this.inside(DELVES.palace) ? [DELVES.palace.origin[0], DELVES.palace.origin[2] + 134] : null; }
  callout(D, text, k = 'good') { if (this.inside(D)) this.g.ui.callout(text, k); }
  once(k) { if (this.told[k]) return false; this.told[k] = 1; return true; }

  // one-off moments
  on_dfx(m) {
    const D = DELVES[m.d]; if (!D) return;
    const V = this.v[D.id] || (this.inside(D) ? this.ensure(D) : null); if (!V) return; // (a delve nobody here has seen yet)
    const g = this.g, E = g.effects, A = g.audio, here = this.inside(D), ay = D.arena ? roomY(roomOf(D, D.arena.room)) : 0;
    if (this.own(V) && this.own(V).fx(m, here)) return;
    if (m.k === 'gate') {
      const g0 = D.gates[m.g]; if (!g0) return;
      if (g0.kind === 'bridge') {
        // TIMBERRR! Bjorn's axe, the crack, the fall (apply() swings it down), the thud
        const [x, y, z] = dw(D, g0.tree[0], (g0.nearY || 0) + 1.2, g0.tree[1]);
        A.play('crunch', { pos: [x, y, z], vol: 1 }); A.play('crumble', { pos: [x, y, z], vol: 0.6 }); A.play('whoosh', { pos: [x, y + 3, z + 3], vol: 0.6, pitch: 0.5 });
        setTimeout(() => { if (!g.alive) return; /* (the pine lands ~1.4 s after it starts to fall) */ const [lx, ly, lz] = dw(D, g0.tree[0], (g0.y || 0) + 0.4, g0.z); A.play('boomph', { pos: [lx, ly, lz], vol: 1 }); E.puff(lx, ly, lz, 2.4, 40); if (this.inside(D)) g.kick(0.35); }, 1400);
        const bj = this.L.npcs.find((q) => q.id === 'bjorn_gorge');
        if (bj && here) g.ui.float('TIMBERRR!', bj.x, bj.y + 3.1, bj.z, '#ffd23f', 'crit');
        this.callout(D, 'TIMBERRR! Bjorn felled a pine across the gap!');
        return;
      }
      const [x, y, z] = g0.kind === 'ice' ? dw(D, 0, (g0.y || 0) + 1.6, g0.z) : dw(D, (g0.x0 + g0.x1) / 2, 1.8, (g0.z0 + g0.z1) / 2);
      if (g0.kind === 'ice') { E.shatter(x, y - 1.6, z, 3.4); for (let i = 0; i < 30; i++) E.glow.add(x + (R() - 0.5) * 3, y + (R() - 0.5) * 3, z, (R() - 0.5) * 4, R() * 3, (R() - 0.5) * 4, 0.7, 0.08, ICE, { grav: 3, drag: 1.5 }); A.play('shatter', { pos: [x, y, z], vol: 0.9 }); }
      else { E.confetti(x, y, z, [[1, 0.36, 0.5], [0.24, 0.86, 0.52], [1, 0.79, 0.24], [0.24, 0.6, 1]], 60, 6, 7); E.puff(x, y - 1, z, 2.2, 40); A.play('boomph', { pos: [x, y, z], vol: 1 }); }
      this.callout(D, m.g === 'g2' ? 'The way is clear!' : 'The ice melted!');
    } else if (m.k === 'cannon') {
      const c = D.cannon, [x, y, z] = dw(D, c.x, 1.2, c.z);
      E.confetti(x, y + 0.6, z, [[1, 0.36, 0.5], [0.24, 0.86, 0.52], [1, 0.79, 0.24]], 40, 3, 6);
      A.play('cannon', { pos: [x, y, z], vol: 1 }); V.kick = 1;
      this.callout(D, 'The ribbon cannon is thawed! BOOM!');
    } else if (m.k === 'boiler') {
      const B = V.boilers[m.i]; if (B) this.lightFx(B);
    } else if (m.k === 'rink') {
      const [x, y, z] = dw(D, D.arena.cx, 0.2, D.arena.cz);
      for (let i = 0; i < 50; i++) { const a = R() * 6.28, r = R() * 11; E.glow.add(x + Math.cos(a) * r, y, z + Math.sin(a) * r, 0, 0.6, 0, 0.9, 0.12, ICE, { grav: 0, drag: 1 }); }
      A.play('freeze', { pos: [x, y, z], vol: 0.9 });
      this.callout(D, 'The floor froze into a rink! Warm up on the vents', 'bad');
    } else if (m.k === 'escape') {
      const p = g.players.get(m.id);
      if (p) for (let i = 0; i < 40; i++) E.glow.add(p.x, p.y + 1, p.z, (R() - 0.5) * 3, 2 + R() * 5, (R() - 0.5) * 3, 1.2, 0.1, ICE, { grav: -1, drag: 1 });
      A.play('fanfare', { vol: 0.8 });
      if (here) g.ui.banner(D.text.escaped[0], D.text.escaped[1]);
    } else if (m.k === 'kick') {
      // a Cliff Kicker kicks a snowslide down its lane
      const G = V.goats[m.i]; if (!G) return;
      G.kick = 1;
      const S = D.slides, r = roomOf(D, 'slopes');
      const n = new Node(V.slideGeo, this.mat); V.node.add(n);
      V.slides.push({ n, x: G.G.lane, z: G.G.z, r: S.r, sp: S.speed, z1: S.z1, room: r, spin: 0 });
      if (here) { const [x, y, z] = dw(D, G.G.x, G.G.y + 0.5, G.G.z); A.play('boomph', { pos: [x, y, z], vol: 0.45, pitch: 1.4 }); E.puff(x, y, z, 0.8, 10); }
      if (here && this.once('kick')) this.callout(D, 'Snowslide! Jump it, dodge it, or snowball the goat', 'bad');
    } else if (m.k === 'goat') {
      const G = V.goats[m.i]; if (!G) return;
      const [x, y, z] = dw(D, G.G.x, G.G.y + 0.8, G.G.z);
      if (m.sc) { E.puff(x, y, z, 1.0, 18); A.play('boing', { pos: [x, y, z], vol: 0.6, pitch: 1.5 }); if (here) g.ui.float('Meh-eh-eh!', x, y + 0.8, z, '#ffffff'); }
      else E.puff(x, y, z, 0.6, 8);
    } else if (m.k === 'boulder') {
      // where Thunderpaw's boulder will come down: a shadow on the floor, closing in as it falls
      const n = new Node(V.markGeo, this.mat); n.setPos(m.x - D.origin[0], m.y - D.origin[1] + 0.03, m.z - D.origin[2]); V.node.add(n);
      V.marks.push({ n, t: 0, ft: Math.max(0.4, m.ft || 1.5) });
    } else if (m.k === 'windup') {
      if (here && this.once('windup')) this.callout(D, 'He\'s going to STOMP! Jump the wave of snow!', 'bad');
    } else if (m.k === 'wave') {
      const n = new Node(V.ringGeo, this.mat); n.setPos(m.x - D.origin[0], m.y - D.origin[1] + 0.05, m.z - D.origin[2]); n.setScale(0.3, 30, 0.3); V.node.add(n);
      V.waves.push({ n, x: m.x, y: m.y, z: m.z, sp: m.sp || 6, rMax: m.r || 20, t: 0 });
      A.play('boomph', { pos: [m.x, m.y, m.z], vol: 1, pitch: 0.6 });
      if (here) g.kick(0.5);
    } else if (m.k === 'plugs') {
      if (here) g.ui.banner('The steam vents are glowing!', 'Hit their ice plugs with PACKED snowballs (hold to pack)');
      A.play('chime', { vol: 0.7 });
    } else if (m.k === 'plug') {
      const P = V.plugs[m.i]; if (!P) return;
      const [x, y, z] = dw(D, P.pl.x, ay + 0.7, P.pl.z);
      if (m.no) { A.play('tink', { pos: [x, y, z], vol: 0.6, pitch: 1.2 }); E.sparkle(x, y, z, ICE, 6, 0.4); return; }
      const need = BOSS[D.boss].plugHits;
      if (m.n >= need) {
        E.shatter(x, y - 0.6, z, 2.4); A.play('shatter', { pos: [x, y, z], vol: 1 }); A.play('whoosh', { pos: [x, y, z], vol: 0.8, pitch: 0.5 });
        for (let i = 0; i < 16; i++) this.steam(x + (R() - 0.5) * 1.2, y, z + (R() - 0.5) * 1.2, (R() - 0.5) * 1.5, 4 + R() * 5, (R() - 0.5) * 1.5, 1.3 + R() * 0.8, 0.4 + R() * 0.3, 1.5, 0.45);
        P.gone = true; P.k = 1;
        this.callout(D, 'Whoosh! A vent is free!');
      } else { A.play('crunch', { pos: [x, y, z], vol: 0.8, pitch: 1.4 }); E.sparkle(x, y, z, ICE, 14, 0.8); P.cr.visible = true; P.shake = 1; }
    } else if (m.k === 'spring') {
      // the Steamspring bursts back to life
      const [x, y, z] = dw(D, D.pool.x, ay + 0.3, D.pool.z);
      for (let i = 0; i < 36; i++) { const a = R() * 6.28, r = R() * D.pool.r; this.steam(x + Math.cos(a) * r, y, z + Math.sin(a) * r, (R() - 0.5) * 2, 3 + R() * 6, (R() - 0.5) * 2, 1.8 + R() * 1.2, 0.45 + R() * 0.4, 1.5, 0.42); }
      E.shatter(x, y, z, 3); A.play('shatter', { pos: [x, y, z], vol: 1 }); A.play('fanfare', { vol: 0.8 });
      if (here) { g.ui.banner(D.text.escaped[0], D.text.escaped[1]); g.kick(0.4); }
    } else if (m.k === 'hug') {
      const p = g.players.get(m.id), t = m.to && g.players.get(m.to);
      if (p) {
        const [hx, hy, hz] = [p.x, p.y + 5.4, p.z];
        for (let i = 0; i < 24; i++) E.glow.add(hx + (R() - 0.5) * 2, hy + R(), hz + (R() - 0.5) * 2, (R() - 0.5) * 1.2, 1 + R() * 1.5, (R() - 0.5) * 1.2, 1.4, 0.14, R() < 0.5 ? [1, 0.45, 0.6] : [1, 0.75, 0.85], { grav: -0.2, drag: 1 });
        if (p.view && p.view.playEmote) p.view.playEmote(0);
      }
      if (t && t.isMe) { g.ui.callout('The biggest hug in the North!', 'good'); g.kick(0.3); A.play('jingle', { vol: 0.7 }); }
    } else if (m.k === 'laugh') {
      // three trees lost their snow, the story goes: here, it shakes down from the roof
      const r = roomOf(D, D.arena.room), top = D.origin[1] + roomY(r) + r.h - 1;
      for (let i = 0; i < 80; i++) { const lx = r.x0 + R() * (r.x1 - r.x0), lz = r.z0 + R() * (r.z1 - r.z0); E.soft.add(D.origin[0] + lx, top - R() * 2, D.origin[2] + lz, (R() - 0.5) * 0.4, -1 - R() * 2, (R() - 0.5) * 0.4, 2.5 + R() * 1.5, 0.12 + R() * 0.12, SNOWC, { grav: 2, drag: 0.6, a: 0.8 }); }
      A.play('rumble', { vol: 0.8 }); if (here) g.kick(0.6);
    }
  }
  // the bosses' lines: a speech bubble over them and a line along the bottom of the screen
  on_bsay(m) {
    const line = BOSS_LINES[m.k]; if (!line) return;
    const g = this.g, p = g.players.get(m.id);
    if (!p || !delveAt(g.me.m.x, g.me.m.y, g.me.m.z)) return;
    const pv = this.v.palace && this.inside(DELVES.palace) ? this.v.palace.palace : null, who = pv && pv.speaker(m.k);
    if (who) { who.v.playEmote(0); pv.say(who.v, who.at, line); return; } // (somebody else has something to say)
    if (!(p.info.boss === 'gull' && p.view.height > 2) && !(p.info.boss === 'show' && !this.st.palace.w)) g.ui.bubble(p, null, line, true); // (Gullible's up where the boss bar is: his line shows there, till he's his own size again)
    g.ui.bossLine && g.ui.bossLine((p.info && p.info.name) || 'Jack Frost', line);
  }

  // ------------------------------------------------------------------ every frame
  update(dt) {
    const g = this.g, cam = g.cam.pos, me = g.me;
    this.t += dt;
    if (!this.on) { g.ui.bossBar && g.ui.bossBar(null); return; }
    if (!this.parked) this.parkSleigh();
    // build a delve's rooms when they're wanted: arriving in it, getting near its door, or a quiet moment
    if (me && me.m) {
      const at = me.m.y > POCKET_MIN_Y ? delveAt(me.m.x, me.m.y, me.m.z) : null;
      if (at) this.ensure(at.D);
      this.idleT = Math.hypot(me.m.vx, me.m.vz) < 0.3 && !me.building ? this.idleT + dt : 0;
      for (const D of Object.values(DELVES)) {
        if (this.v[D.id]) continue;
        if (D.style === 'palace' && !(g.quests && g.quests.palace) && !(g.profile.data.collected || []).includes('delve_palace')) continue; // (nobody needs the palace till the last chapter)
        const d = this.L.delves[D.id].door;
        if (Math.hypot(me.m.x - d.x, me.m.z - d.z) < 60 || this.idleT > 1.5) { this.ensure(D); this.idleT = 0; break; }
      }
    }
    const pocket = cam[1] > POCKET_MIN_Y || !!(me && me.m && me.m.y > POCKET_MIN_Y);
    if (pocket !== this.pocket) {
      this.pocket = pocket;
      this.root.visible = pocket;
      g.world_view.root.visible = !pocket; // (nothing of the world can be seen from in here, or this from out there)
      this.ground.visible = !pocket;
    }
    // only the delve you're in is drawn (the other one is far away in the same pocket)
    const at = me && me.m && pocket ? delveAt(me.m.x, me.m.y, me.m.z) : null, cur = at ? at.D.id : this.cur;
    if (cur !== this.curShown) { this.curShown = cur; for (const D of Object.values(DELVES)) if (this.v[D.id]) this.v[D.id].node.visible = !cur || D.id === cur; }
    this.cur = cur;
    const lit = {};
    for (const D of Object.values(DELVES)) {
      const V = this.v[D.id], s = this.st[D.id]; if (!V) continue;
      const vis = pocket && V.node.visible;
      // melting gates: they sink and shrink, then go
      for (const [id, k0] of Object.entries(V.melt)) {
        const G = V.gates[id], k = Math.max(0, k0 - dt * (G.g0.kind === 'ice' ? 1.3 : 3));
        V.melt[id] = k; G.n.setScale(1, Math.max(0.01, k), 1);
        if (vis && G.g0.kind === 'ice' && R() < 0.6) { const [x, y, z] = dw(D, (R() - 0.5) * G.g0.w, (G.g0.y || 0) + DOOR_Y * k, G.g0.z); g.effects.glow.add(x, y, z, 0, -1, 0, 0.6, 0.07, ICE, { grav: 4, drag: 1 }); }
        if (k <= 0) { G.n.visible = false; delete V.melt[id]; }
      }
      // the pine falling across the gorge
      for (const G of Object.values(V.gates)) {
        if (G.g0.kind !== 'bridge' || !G.open) continue;
        if (G.fall < 1) { G.fall = Math.min(1, G.fall + dt * 0.95 * (0.35 + G.fall)); if (G.fall >= 1) G.bounceT = 0.5; this.placePine(G); }
        else if (G.bounceT > 0) { G.bounceT = Math.max(0, G.bounceT - dt); this.placePine(G); }
      }
      // the cannon's ice shrinks as it thaws; a kick when it fires
      if (V.cannonIce) {
        const want = clamp(s.c / D.cannon.need, 0, 1);
        if (want > V.thaw + 0.001 && vis) { const [x, y, z] = dw(D, D.cannon.x, 1, D.cannon.z); for (let i = 0; i < 4; i++) g.effects.glow.add(x + (R() - 0.5) * 2, y + R() * 0.8, z + (R() - 0.5) * 2, 0, -0.5, 0, 0.5, 0.06, ICE, { grav: 3, drag: 1 }); }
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
        if (vis && B.lit && R() < dt * 6) { const [x, y, z] = B.at; g.effects.glow.add(x + (R() - 0.5) * 0.5, y, z + (R() - 0.5) * 0.5, (R() - 0.5) * 0.6, 1 + R(), (R() - 0.5) * 0.6, 0.8, 0.05, FIRE, { grav: -0.5, drag: 1 }); }
        if (vis) lit['boiler' + i] = 0.12 + 0.88 * B.k; // (several delves have a "boiler0")
      });
      // the rink fades in; warm shimmer over the vents
      if (V.rink) {
        V.rinkK += ((s.rk ? 1 : 0) - V.rinkK) * Math.min(1, dt * 3);
        V.rink.visible = V.rinkK > 0.05;
        if (vis) for (const v of D.vents) if (R() < dt * 5) { const [x, y, z] = dw(D, v.x + (R() - 0.5) * 1.6, 0.1, v.z + (R() - 0.5) * 1.6); g.effects.soft.add(x, y, z, 0, 0.9 + R() * 0.5, 0, 1.4, 0.35, [1, 0.85, 0.7], { grav: -0.2, drag: 0.5, grow: 1.5, a: 0.18 }); }
      }
      if (V.lift && V.lift.visible && V.liftSpin) V.lift.setRot(0, this.t * 0.4, 0);
      if (D.style === 'cave') this.updateHollow(D, V, s, dt, vis, lit);
      if (this.own(V)) this.own(V).update(dt, s, vis, lit);
    }
    setDelveLights(lit);
    // the doors in the world: the frosted door twinkles in the Toy Works; steam curls out of the cave mouth
    if (!pocket && me && me.m) for (const D of Object.values(DELVES)) {
      const d = this.L.delves[D.id].door;
      if (Math.hypot(me.m.x - d.x, me.m.z - d.z) > 26 || Math.abs(me.m.y - d.y) > 8) continue;
      if (D.door.kind === 'sleigh' && Math.hypot(me.m.x - d.x, me.m.z - d.z) < 14 && g.quests && g.quests[D.quest] && g.ui.fancy) g.flight.warm(dt);
      if (!D.door.open) {
        if (D.door.kind === 'cave' && R() < dt * 5) { const u = (R() - 0.5) * 1.8; g.effects.soft.add(d.x + u, d.y + 1.6 + R() * 1.2, d.z - 0.8, (R() - 0.5) * 0.3, 0.5 + R() * 0.4, 0.5 + R() * 0.3, 2.2, 0.4 + R() * 0.3, STEAM, { grav: -0.15, drag: 0.6, grow: 1.6, a: 0.28 }); }
        continue;
      }
      if (Math.abs(me.m.y - d.y) < 4 && Math.hypot(me.m.x - d.x, me.m.z - d.z) < 22 && R() < dt * 9) {
        const u = (R() - 0.5) * 1.9, y = d.y + R() * 3, fx = Math.cos(d.rot), fz = -Math.sin(d.rot);
        g.effects.glow.add(d.x + fx * u + Math.sin(d.rot) * 0.15, y, d.z + fz * u + Math.cos(d.rot) * 0.15, Math.sin(d.rot) * 0.3, 0.25, Math.cos(d.rot) * 0.3, 1.2, 0.06, ICE, { grav: -0.1, drag: 0.8 });
      }
    }
    if (pocket) this.bossFx(dt);
    const bi = this.bossInfo();
    if (bi || !(g.herd && g.herd.bar)) g.ui.bossBar && g.ui.bossBar(bi); // (up top, a reindeer's game may be using it: HerdView)
    // the boss fight has the battle music; back to the village tune when it's over
    if (!!bi !== !!this.bossMusic) { this.bossMusic = !!bi; if (bi && bi.k > 0.99) g.bossIntro(bi.cam || bi.p, bi.name, bi.kind, !!bi.warm); g.audio.music(bi ? 'battle' : g.mode.teams ? 'battle' : 'village'); if (this.v.palace) this.v.palace.palace.song = undefined; } // (the palace has tunes of its own: PalaceView.tune)
    // the party tune, round the festival table while the party's on
    const pt = !pocket && !!(me && me.m) && Math.hypot(me.m.x - FEAST.x, me.m.z - FEAST.z) < 24 && (g.profile.data.collected || []).includes('scrap_5') && g.partyOn(); if (pt !== !!this.partyMusic) { this.partyMusic = pt; if (!pocket) g.audio.music(pt ? 'party' : 'village'); }
  }
  // Thunderpaw's Hollow, every frame
  updateHollow(D, V, s, dt, vis, lit) {
    const g = this.g, E = g.effects, [ox, oy, oz] = D.origin, ay = roomY(roomOf(D, D.arena.room));
    // goats: a proud little bob on the perch; a kick; a hop away when shooed (and back again)
    V.goats.forEach((G, i) => {
      if (G.hop > 0) {
        G.hop = Math.max(0, G.hop - dt * 1.6);
        const k = 1 - G.hop, side = G.G.x < 0 ? -1 : 1;
        if (G.gone) { G.n.setPos(G.G.x + side * k * 1.2, G.G.y + Math.sin(k * Math.PI) * 1.4, G.G.z + k * 1.8); G.n.setScale(GOAT_S * Math.max(0.01, 1 - k * k)); if (G.hop <= 0) G.n.visible = false; }
        else { G.n.visible = true; G.n.setPos(G.G.x, G.G.y + Math.sin(k * Math.PI) * 0.6, G.G.z); G.n.setScale(GOAT_S * Math.min(1, 0.3 + k)); }
      } else if (!G.gone) {
        G.kick = Math.max(0, G.kick - dt * 3);
        G.n.setPos(G.G.x, G.G.y + Math.abs(Math.sin(this.t * 2 + i)) * 0.04, G.G.z);
        G.n.setRot(-G.kick * 0.5, Math.PI + (G.G.x < 0 ? 0.5 : -0.5), 0);
      }
    });
    // snowslides rolling down their lanes
    V.slides = V.slides.filter((S) => {
      S.z -= S.sp * dt; S.spin += S.sp * dt / S.r;
      if (S.z < S.z1) { V.node.remove(S.n); if (vis) E.puff(ox + S.x, oy + floorAt(S.room, S.x, S.z1), oz + S.z1, 1.2, 16); return false; }
      const y = floorAt(S.room, S.x, S.z);
      S.n.setPos(S.x, y + S.r * 0.85, S.z); S.n.setRot(-S.spin, 0, 0); S.n.setScale(S.r);
      if (vis && R() < dt * 14) E.soft.add(ox + S.x + (R() - 0.5) * S.r, oy + y + 0.2, oz + S.z + S.r, (R() - 0.5) * 1.2, 0.8 + R(), 1 + R(), 0.8, 0.35, SNOWC, { grav: 1, drag: 1.2, grow: 1.4, a: 0.5 });
      return true;
    });
    // boulder shadows close in; snow waves roll out
    V.marks = V.marks.filter((M) => {
      M.t += dt; const k = M.t / M.ft;
      if (k >= 1.05) { V.node.remove(M.n); return false; }
      const ms = Math.max(0.6, 2.0 - k * 1.1); M.n.setScale(ms, 1, ms);
      return true;
    });
    V.waves = V.waves.filter((W) => {
      W.t += dt; const r = W.t * W.sp;
      if (r > W.rMax) { V.node.remove(W.n); return false; }
      W.n.setScale(Math.max(0.3, r), 30 * (1 - 0.55 * r / W.rMax) * (1 + Math.sin(W.t * 18) * 0.08), Math.max(0.3, r)); // (about 0.6 m tall, settling as it spreads)
      // (powder kicked up along the crest: a few small puffs, fewer close to the camera so they don't fill the screen)
      if (vis) { const cam = g.cam.pos; for (let i = 0; i < 2; i++) { const a = R() * 6.28, px = W.x + Math.cos(a) * r, pz = W.z + Math.sin(a) * r; if (Math.hypot(px - cam[0], pz - cam[2]) < 3.5) continue; E.soft.add(px, W.y + 0.15, pz, Math.cos(a) * 1.2, 1 + R(), Math.sin(a) * 1.2, 0.5, 0.18 + R() * 0.12, SNOWC, { grav: 4, drag: 1.5, grow: 1.3, a: 0.55 }); } }
      return true;
    });
    // the ice plugs: glowing and pulsing once he's worn out; shaking when cracked; gone in a burst of steam
    const tired = s.ph === 3;
    V.plugs.forEach((P, i) => {
      if (P.gone) {
        P.k = Math.max(0, P.k - dt * 3); P.n.setScale(1 + (1 - P.k) * 0.4, Math.max(0.01, P.k), 1 + (1 - P.k) * 0.4); if (P.k <= 0) P.n.visible = false;
        lit['plug' + i] = 1;
        if (vis && R() < dt * 4) { const [x, y, z] = dw(D, P.pl.x + (R() - 0.5) * 0.8, ay + 0.2, P.pl.z + (R() - 0.5) * 0.8); this.steam(x, y, z, (R() - 0.5) * 0.4, 2.5 + R() * 2, (R() - 0.5) * 0.4, 1.6, 0.3 + R() * 0.2, 1.5, 0.34); }
      } else {
        P.shake = Math.max(0, (P.shake || 0) - dt * 3);
        const pulse = tired ? 1 + Math.sin(this.t * 5 + i) * 0.04 : 1;
        P.n.setPos(P.pl.x + Math.sin(this.t * 60) * P.shake * 0.06, ay, P.pl.z); P.n.setScale(pulse, pulse, pulse);
        lit['plug' + i] = tired ? 0.38 + 0.18 * Math.sin(this.t * 5 + i) : 0.2; // (the vent glows warm under its ice; brighter once he's worn out)
        if (vis && tired && R() < dt * 6) { const [x, y, z] = dw(D, P.pl.x, ay + 1.1, P.pl.z); E.glow.add(x + (R() - 0.5) * 1.2, y, z + (R() - 0.5) * 1.2, 0, 0.8, 0, 0.8, 0.1, ICE, { grav: 0, drag: 1 }); }
      }
    });
    // the pool thaws into a warm, steaming spring
    if (V.poolIce) {
      V.thawK += ((s.w ? 1 : 0) - V.thawK) * Math.min(1, dt * 1.2);
      V.poolIce.visible = V.thawK < 0.97; V.poolIce.setScale(1, Math.max(0.02, 1 - V.thawK), 1);
      V.poolWater.visible = V.thawK > 0.03;
      lit.pool = 0.3 + 0.7 * V.thawK;
      if (vis && V.thawK > 0.3 && R() < dt * 3) { const a = R() * 6.28, r = R() * D.pool.r; this.steam(ox + D.pool.x + Math.cos(a) * r, oy + ay + 0.05, oz + D.pool.z + Math.sin(a) * r, 0, 0.6 + R() * 0.6, 0, 2.2, 0.35 + R() * 0.25, 1.3, 0.25); }
    }
    // warm steam from the vents in the first cave
    if (vis) for (const [x, z] of [[-3.4, 9], [3.6, 6.2]]) if (R() < dt * 4) this.steam(ox + x + (R() - 0.5) * 0.6, oy + 0.2, oz + z + (R() - 0.5) * 0.6, (R() - 0.5) * 0.3, 1.2 + R(), (R() - 0.5) * 0.3, 2, 0.3 + R() * 0.2, 1.5, 0.3);
  }
  // the real Jack leaves sparkling footprints on the floor as he skates (his ice copies don't)
  bossFx(dt) {
    for (const p of this.g.players.values()) {
      if (p.info.boss !== 'jack' || p.info.dc || p.frozen) continue;
      p.printT = (p.printT || 0) - dt;
      if (p.printT <= 0 && p.speed > 1) {
        p.printT = 0.12; p.printSide = -(p.printSide || 1);
        const side = p.printSide, x = p.x + Math.cos(p.yaw) * side * 0.16, z = p.z - Math.sin(p.yaw) * side * 0.16;
        this.g.effects.glow.add(x, p.y + 0.06, z, 0, 0.15, 0, 2.4, 0.11, [0.75, 0.92, 1], { grav: 0, drag: 2, a: 0.95 });
        if (R() < 0.5) this.g.effects.glow.add(x, p.y + 0.1, z, (R() - 0.5) * 0.4, 0.5 + R() * 0.6, (R() - 0.5) * 0.4, 0.8, 0.05, [1, 1, 1], { grav: 0.4, drag: 1.5 });
      }
    }
  }
  // the time of day in a delve: lamplight at noon, except out on the lighthouse's gallery, where it's always evening
  phase() { const P = this.v.palace; if (P && P.palace.out && P.node.visible) return NIGHT; const V = this.v.lighthouse; return V && V.tower && V.tower.out && V.node.visible ? EVENING : 0.42; }
  outdoors() { return this.phase() !== 0.42; }
  // what the clock says: in Jack's palace it's been midnight for a hundred winters
  clock() { return this.pocket && this.inside(DELVES.palace) ? 'midnight' : null; }
  starry() { return this.phase() === NIGHT; }
  bossInfo() {
    const g = this.g, me = g.me;
    if (!me || !me.m || me.m.y < POCKET_MIN_Y) return null;
    for (const D of Object.values(DELVES)) {
      const s = this.st[D.id]; if (!s.bs || s.w) continue; // (gone as soon as it's won)
      const p = g.players.get(s.bs); if (!p) continue;
      if (!this.inside(D)) continue;
      const V0 = this.v[D.id];
      const info = { p, kind: (CHARACTERS[D.boss] || BOSS[D.boss]).kind, name: BOSS[D.boss].name, k: clamp(p.warmth / (p.max || 1), 0, 1), ph: s.ph };
      if (D.boss === 'thunderpaw') {
        info.warm = 1;
        if (s.ph === 3) { const need = BOSS.thunderpaw.plugHits, n = (s.pl || []).filter((h) => h >= need).length; info.sub = 'Break the ice plugs: ' + n + '/' + D.plugs.length; }
        else info.sub = 'Grumpy';
      }
      if (V0 && V0.palace) V0.palace.info(s, info);
      if (D.boss === 'gull' && s.ph === 3) info.sub = 'Lure him into the lamp: ' + (s.lh || 0) + '/' + BOSS.gull.bonks;
      return info;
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
        if (dd < (D.door.kind === 'sleigh' ? 3 : 2.3) && Math.abs(m.y - d.y) < 1.6) {
          const can = (g.quests && g.quests[D.quest]) || col.has('delve_' + D.id);
          opts.push({ d: dd * 0.8, label: can ? D.text.enter : D.text.locked, icon: 'door', act: () => (can ? g.ui.irisOut(() => send('enter', { d: D.id })) : send('enter', { d: D.id })) });
        }
      }
      return;
    }
    const at = delveAt(m.x, m.y, m.z); if (!at) return;
    const D = at.D, s = this.st[D.id];
    for (const e of D.exits) { const d = Math.hypot(at.lx - e.x, at.lz - e.z); if (d < 2.0) opts.push({ d, label: D.text.exit, icon: 'door', act: () => g.ui.irisOut(() => send('exit')) }); }
    const V = this.v[D.id]; if (V && V.palace) V.palace.prompts(opts, at, s, send);
    if (s.w && D.lift && (!D.liftGiven || s.gv)) { const d = Math.hypot(at.lx - D.lift[0], at.lz - D.lift[1]); if (d < 2.4) opts.push({ d: d * 0.5, label: D.text.lift, icon: 'lift', act: () => g.ui.irisOut(() => send('exit')) }); }
    (D.boilers || []).forEach((b, i) => {
      if (s.b & (1 << i)) return;
      const d = Math.hypot(at.lx - b.x, at.lz - b.z) - b.r;
      if (d < 1.6) opts.push({ d, label: D.text.boiler || 'Light the boiler', icon: 'fire', act: () => send('boiler', { i }) });
    });
    for (const r of g.ents.values()) {
      if (r.e.k !== 'scrap' || col.has('scrap_' + r.e.it)) continue;
      const d = Math.hypot(m.x - r.e.x, m.z - r.e.z);
      if (d < 2.4 && Math.abs(m.y - r.e.y) < 2.5) opts.push({ d: d * 0.5, label: 'Pick up the paper scrap', icon: 'star', act: () => g.send({ t: 'open', id: r.e.id }) });
    }
  }

  dispose() {
    if (this.v.palace) this.v.palace.palace.dispose();
    this.g.scene.remove(this.root); this.g.scene.remove(this.ground);
    this.g.world_view.root.visible = true;
    const w = this.g.world;
    for (const D of Object.values(DELVES)) { const L = this.L.delves[D.id]; for (const [id, c] of Object.entries(L.gates)) { w.removeDynamic(c.id); for (const x of (L.extra || {})[id] || []) w.removeDynamic(x.id); const dk = (L.decks || {})[id]; if (dk) w.removeDynamic(dk.id); } }
    for (const list of Object.values(this.tiles)) for (const c of list) c.ice = false;
    setDelveLights({});
  }
}
const DOOR_Y = 3.6;
export function scrapGeo(game) { return game.assets.cached('delve:scrap', () => buildScrap()); }
