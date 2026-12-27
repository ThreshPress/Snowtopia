// Visual snowballs. They fly with the same shared physics as the authoritative Room;
// the Room decides who was hit and tells us (we then pop the matching ball).
// Each launcher has its own look in the air (see LauncherFX): peppermint swirls, ice chips, golden balls,
// Christmas ornaments; and fully packed throws become frosty comets.
import { Instanced, Material } from '../engine/scene.js';
import { GB, EMIT } from '../engine/geometry.js';
import { m4, hexToRgb } from '../engine/math3d.js';
import { stepBall } from '../../../shared/world/physics.js';
import { surfaceNormal } from '../../../shared/world/colliders.js';
import { LAUNCHERS, COSMETICS, RARITIES } from '../../../shared/content/items.js';
import { ballStats, expandThrow, numId, powerBall, ballInit, splitVel, BOOM } from '../../../shared/sim/rules.js';
import { ballStyle, ballCol, trailFx, bounceFx, impactFx } from './LauncherFX.js';
import { teamRgb } from './CharacterView.js';

const ONE = [1, 1, 1];

// ball meshes (unit radius), one instanced mesh per look
function buildBall(style) {
  const g = new GB();
  switch (style) {
    case 'mint': // peppermint swirl
      g.sphere(0, 0, 0, 1, (x, y, z) => (Math.sin(Math.atan2(z, x) * 3 + y * 3.2) > 0.25 ? '#e8364f' : '#ffffff'), { detail: 2, jitter: 0.02 });
      break;
    case 'shard': // an ice chip: a stretched, faceted crystal
      g.sphere(0, 0, 0, 1, '#d8f3ff', { detail: 0, sy: 1.5, jitter: 0.06, noise: 0.18 });
      break;
    case 'gold':
      g.sphere(0, 0, 0, 1, '#ffd44d', { detail: 1, jitter: 0.08 });
      break;
    case 'ornament': // a red Christmas bauble with a gold ribbon cross and a little cap
      g.sphere(0, 0, 0, 1, '#e3283f', { detail: 2, jitter: 0.02 });
      g.torus(0, 0, 0, 1.0, 0.13, 14, 4, '#ffcf3f', { e: EMIT.GLOW });
      g.pushT(0, 0, 0, 0, Math.PI / 2).torus(0, 0, 0, 1.0, 0.13, 14, 4, '#ffcf3f', { e: EMIT.GLOW }).pop();
      g.cyl(0, 0.95, 0, 0.3, 0.32, 0.28, 8, '#ffe08a', { e: EMIT.GLOW });
      g.torus(0, 1.3, 0, 0.16, 0.05, 8, 3, '#ffe08a');
      break;
    case 'bauble': // tinted per launcher colour, with a silver cap
      g.sphere(0, 0, 0, 1, '#ffffff', { detail: 2, jitter: 0.02 });
      g.cyl(0, 0.93, 0, 0.28, 0.3, 0.26, 8, '#dfe6f0');
      break;
    // v0.19 launchers
    case 'gumdrop': // a sugared gumdrop: a squat dome on a flat foot (tinted per throw)
      g.sphere(0, 0.12, 0, 0.95, '#ffffff', { detail: 2, sy: 0.82, jitter: 0.02 });
      g.cyl(0, -0.55, 0, 0.92, 0.98, 0.42, 12, '#f2f2f2', { jitter: 0.02 });
      break;
    case 'puck': // a flat disc of ice with a frosty rim
      g.cyl(0, -0.19, 0, 1, 1, 0.38, 16, '#cdeeff', { jitter: 0.02 });
      g.torus(0, 0.17, 0, 0.82, 0.07, 16, 4, '#f4fbff');
      break;
    case 'flake': // a six-armed snowflake that spins flat
      for (let k = 0; k < 3; k++) {
        g.pushT(0, 0, 0, (k / 3) * Math.PI).box(0, -0.08, 0, 2.2, 0.16, 0.26, '#eaf8ff', { jitter: 0, e: EMIT.SOFT });
        for (const s of [-1, 1]) for (const d of [0.55, 0.85]) g.pushT(s * d, 0, 0, s * 0.8).box(0, -0.07, 0, 0.12, 0.14, 0.62 - d * 0.35, '#f4fcff', { jitter: 0, e: EMIT.SOFT }).pop();
        g.pop();
      }
      g.cyl(0, -0.1, 0, 0.32, 0.32, 0.2, 6, '#ffffff', { jitter: 0, e: EMIT.SOFT });
      break;
    case 'globe': // a snow globe: a pale glassy dome, a little tree inside it and a red base with a gold band
      g.sphere(0, 0.18, 0, 0.88, '#d8f1ff', { detail: 2, jitter: 0.01, e: EMIT.SOFT });
      g.cyl(0, -0.25, 0, 0.12, 0.42, 0.75, 6, '#2f9e5a', { jitter: 0 });
      g.cyl(0, -0.92, 0, 0.78, 0.86, 0.42, 14, '#c8323f', { jitter: 0 });
      g.torus(0, -0.62, 0, 0.8, 0.07, 14, 4, '#ffcf3f', { e: EMIT.GLOW });
      break;
    case 'comet': // a ball of aurora light: green, with a violet band round it (soft glow, so the colour shows)
      g.sphere(0, 0, 0, 1, '#3cf5b0', { detail: 2, jitter: 0.03 });
      g.torus(0, 0, 0, 1.02, 0.22, 16, 5, '#b77bff', { e: EMIT.SOFT });
      break;
    case 'roller': // a big round packed snowball, smooth enough not to look like a rock when it's grown
      g.sphere(0, 0, 0, 1, '#ffffff', { detail: 3, noise: 0.04, jitter: 0.02, smooth: true });
      break;
    default:
      g.sphere(0, 0, 0, 1, '#ffffff', { detail: 1, noise: 0.08, jitter: 0.03 });
  }
  return g;
}

// Which team threw it (v0.45): the ball's washed with their colour, has an edge in it and leaves a streak of it. Anywhere
// else they're the palest blue, so a snowball shows up against snow.
const TINTED = new Set(['plain', 'bauble', 'gumdrop', 'roller']), TEAM_BALL = { peppermint: [1, 0.72, 0.79], frost: [0.68, 0.85, 1] }, PLAIN_BALL = [0.86, 0.93, 1];
const washed = (t) => TEAM_BALL[t] || PLAIN_BALL, streak = (game, t) => teamRgb(game, t) || [0.5, 0.7, 1];

export class Snowballs {
  constructor(game) {
    this.game = game;
    this.meshes = {};
    const mats = { gold: { spec: 0.9, sparkle: 1 }, ornament: { spec: 1, toon: 0.2 }, bauble: { spec: 1, toon: 0.2 }, shard: { spec: 1, toon: 0.2 }, gumdrop: { spec: 0.6, sparkle: 1, toon: 0.4 }, puck: { spec: 1, toon: 0.2 }, globe: { spec: 1, toon: 0.2 }, flake: { spec: 0.5 }, roller: { sparkle: 1, spec: 0.3, toon: 0.35 }, comet: { toon: 0.3, emissive: [0.25, 0.55, 0.45] } };
    for (const [style, max] of [['plain', 220], ['mint', 40], ['shard', 90], ['gold', 50], ['ornament', 60], ['bauble', 40], ['gumdrop', 40], ['puck', 30], ['flake', 24], ['globe', 16], ['comet', 30], ['roller', 12]]) {
      const mesh = new Instanced(game.r.geometry(buildBall(style).pack()), new Material({ castShadow: true, ...(TINTED.has(style) ? { edge: [0, 0, 0, 2] } : {}), ...(mats[style] || {}) }), max);
      game.scene.add(mesh); this.meshes[style] = mesh;
    }
    this.mesh = this.meshes.plain;
    this.balls = new Map();
    this.recent = new Map(); // balls that just burst, so a late hit message still knows what it was
    this.m = m4.create();
  }

  // Spawn from a throw record (ours or another player's).
  spawn(ownerId, charId, seq, w, o, v, c, pw = '') {
    const bs = powerBall(ballStats(charId, w, c), pw);
    const W = LAUNCHERS[w] || LAUNCHERS.snowball;
    const col = hexToRgb(W.color || '#ffffff');
    // the thrower's cosmetic trail, and a little extra sparkle for epic-and-up launchers
    const op = this.game.players.get(ownerId), tc = op && op.info.cos && COSMETICS[op.info.cos.trail];
    const ctrail = tc ? tc.colors.map(hexToRgb) : null, power = (RARITIES[W.rarity] || RARITIES.common).rank >= 3;
    for (const b of expandThrow(numId(ownerId), seq, w, v, pw)) {
      const key = ownerId + ':' + seq + ':' + b.k;
      this.balls.set(key, { key, owner: ownerId, w, k: b.k, style: ballStyle(w, b.k, seq), x: o[0], y: o[1], z: o[2], vx: b.vx, vy: b.vy, vz: b.vz, r: bs.r * (b.rs || 1), g: bs.g, bounce: bs.bounce, b0: bs.bounce, wob: b.wob || null, ...ballInit(w, b.vx, b.vz, bs.r * (b.rs || 1), bs.dmg, bs.splash, bs.knock), splash: bs.splash, col: ballCol(w, col, seq, b.k), glow: W.glow ? 0.75 : 0, trail: W.trail && w !== 'candycane' && w !== 'santa' ? hexToRgb(W.trail) : null, ctrail, power, age: 0, c: +c || 0, spin: (Math.random() - 0.5) * 20, team: this.teamOf(op) });
    }
  }
  teamOf(p) { return this.game.mode && this.game.mode.teams && p ? p.info.team || p.team : null; }

  // A Snow Globe shattered at o (the Room says where): its six little snowballs hop out in the same ring as the
  // Room's (splitVel), and the globe itself bursts there if it hasn't already.
  split(key, ownerId, o) {
    this.pop(key, o[0], o[1] - 0.35, o[2], false);
    const bit = LAUNCHERS.globebit, col = hexToRgb(bit.color);
    splitVel(key, LAUNCHERS.globe.split).forEach((v, k) => {
      const kk = key + 's' + k;
      this.balls.set(kk, { key: kk, owner: ownerId, w: 'globebit', k, style: 'plain', x: o[0], y: o[1], z: o[2], vx: v[0], vy: v[1], vz: v[2], r: bit.r, g: bit.grav, bounce: bit.bounce, b0: bit.bounce, wob: null, ...ballInit('globebit', v[0], v[2], bit.r, bit.dmg, 0, 0), splash: 0, col, glow: 0.2, trail: null, ctrail: null, power: false, age: 0, c: 0, spin: (Math.random() - 0.5) * 20 , team: this.teamOf(this.game.players.get(ownerId)) });
    });
    this.game.effects.sparkle(o[0], o[1], o[2], [0.75, 0.92, 1], 22, 1.4);
    this.game.audio.play('globe', { pos: o, vol: 0.8 });
  }
  // A boomerang came home and was caught: it vanishes into the thrower's mitten with a twinkle.
  caught(key, ownerId) {
    const b = this.balls.get(key); if (!b) return;
    this.balls.delete(key); this.recent.set(key, b);
    const op = this.game.players.get(ownerId), me = this.game.me && ownerId === this.game.me.id;
    const at = me ? [this.game.me.m.x, this.game.me.m.y + 1.2, this.game.me.m.z] : op ? [op.x, op.y + 1.2, op.z] : [b.x, b.y, b.z];
    this.game.effects.sparkle(at[0], at[1], at[2], [0.7, 0.9, 1], 14, 0.8);
    this.game.audio.play('catch', { pos: at, vol: me ? 0.9 : 0.5 });
    if (me) this.game.ui.pop('Caught it! +1', 'catch');
  }

  // The server says this ball hit someone (or was stopped): burst it there.
  pop(key, x, y, z, onPlayer = true) {
    const b = this.balls.get(key) || this.recent.get(key);
    // an Aurora Comet goes on through the first people it hits: a burst of light there, and it keeps flying
    if (onPlayer && b && b.pierce > 0 && this.balls.has(key)) {
      b.pierce--;
      impactFx(this.game, b, x ?? b.x, y ?? b.y, z ?? b.z, [0, 1, 0], true);
      return 1;
    }
    const fresh = this.balls.has(key);
    if (fresh) { this.balls.delete(key); this.recent.set(key, b); }
    else if (b && !onPlayer) return 0; // already burst on the ground right here
    const px = x ?? b?.x, py = y ?? b?.y, pz = z ?? b?.z;
    const sz = impactFx(this.game, b, px, py, pz, [0, 1, 0], onPlayer);
    if (b && b.splash && b.w !== 'santa' && b.w !== 'candycane') this.game.effects.ring(px, py, pz, b.splash, b.col);
    this.game.onImpact && this.game.onImpact(px, py, pz, sz, b);
    return sz;
  }

  update(dt) {
    const world = this.game.world, E = this.game.effects;
    if (this.recent.size > 60) { const ks = [...this.recent.keys()]; for (let i = 0; i < 30; i++) this.recent.delete(ks[i]); }
    const n = {}; for (const s in this.meshes) n[s] = 0;
    for (const b of this.balls.values()) {
      b.age += dt;
      const bops = b.bops | 0, hit = stepBall(b, dt, world, (c) => !c.npc || true);
      if ((b.bops | 0) > bops) this.game.delve && this.game.delve.onBop(b);
      if (b.bounced) { b.bounced = false; bounceFx(this.game, b); }
      // the Jolly Star and the lake lanterns catch snowballs during room events
      if (!hit && this.game.explore && this.game.explore.catches(b)) { this.pop(b.key, b.x, b.y, b.z, false); continue; }
      // our own boomerang reaching us: the Room will say it's caught; hide it now so it doesn't fly on past
      if (b.boom && b.bt > b.boom[6] * 0.6 && this.game.me && b.owner === this.game.me.id) {
        const m = this.game.me.m;
        if (Math.hypot(m.x - b.x, m.y + 1.1 - b.y, m.z - b.z) < BOOM.catchR) { b.waitCatch = (b.waitCatch || 0) + dt; if (b.waitCatch < 0.6) continue; }
      }
      if (hit || b.age > 6) {
        this.balls.delete(b.key); this.recent.set(b.key, b);
        if (hit && hit.kind !== 'gone') {
          let nrm = hit.kind === 'ground' && hit.y < 900 ? world.T.normalAt(hit.x, hit.z) : [0, 1, 0];
          if (hit.kind === 'col' && hit.col) { try { nrm = surfaceNormal(hit.col, hit.x, hit.y, hit.z); } catch (e) { /* keep up */ } }
          const sz = impactFx(this.game, b, hit.x, hit.y + (hit.kind === 'ground' ? 0.05 : 0), hit.z, nrm, false);
          if (b.splash && b.w !== 'santa' && b.w !== 'candycane') E.ring(hit.x, hit.y, hit.z, b.splash, b.col);
          if (hit.col && hit.col.target) { this.game.world_view.wobbleTarget(hit.col.target); if (this.game.coach && this.game.me && b.owner === this.game.me.id) this.game.coach.event('target'); }
          this.game.onImpact && this.game.onImpact(hit.x, hit.y, hit.z, sz, b);
        }
        continue;
      }
      trailFx(E, b, dt);
      if (b.trail && Math.random() < 0.7) E.trail(b.x, b.y, b.z, b.trail);
      if (b.ctrail && Math.random() < 0.8) E.trail(b.x - b.vx * 0.012, b.y - b.vy * 0.012, b.z - b.vz * 0.012, b.ctrail[(Math.random() * b.ctrail.length) | 0], 0.12);
      if (b.style === 'puff') continue; // Flurry Fan puffs are all particles (trailFx)
      if (b.waitCatch) continue;
      // (a short streak behind it: normally blended, or it wouldn't show on snow)
      if (b.w !== 'popper' ? Math.random() < 0.75 : Math.random() < 0.35) { const s = b.streak || (b.streak = streak(this.game, b.team)), t = Math.random() * 0.016; E.soft.add(b.x - b.vx * t, b.y - b.vy * t, b.z - b.vz * t, 0, 0, 0, 0.2, b.r * 0.85, s, { grav: 0, drag: 0, grow: -0.5, a: TEAM_BALL[b.team] ? 0.62 : 0.4 }); }
      const mesh = this.meshes[b.style] || this.mesh;
      if (n[b.style] < mesh.max) {
        // squash on a bounce; Santa's ornament sways along a little magic spiral
        let sx = b.r, sy = b.r, ox = 0, oy = 0, oz = 0;
        if (b.sq > 0) { b.sq -= dt; const k = Math.max(0, b.sq / 0.16); sx *= 1 + 0.4 * k; sy *= 1 - 0.45 * k; }
        if (b.w === 'santa') { const a = b.age * 14, hs = Math.hypot(b.vx, b.vz) || 1; ox = (b.vz / hs) * Math.cos(a) * 0.12; oz = (-b.vx / hs) * Math.cos(a) * 0.12; oy = Math.sin(a) * 0.12; }
        const spin = b.style === 'ornament' ? 0 : b.age * (b.style === 'shard' ? b.spin * 1.5 : 9);
        const hd = Math.atan2(b.vx, b.vz);
        if (b.rolling || b.w === 'roller') {
          // rolling: turns about its own axle, the right amount for how far it has rolled
          b.rd = (b.rd || 0) + (Math.hypot(b.vx, b.vz) * dt) / Math.max(0.05, b.r);
          m4.compose(this.m, b.x, b.y, b.z, b.rd, hd, 0, b.r, b.r, b.r);
        } else if (b.style === 'flake') m4.compose(this.m, b.x, b.y, b.z, 0, b.age * 22, 0, b.r * 1.6, b.r * 1.6, b.r * 1.6); // spins flat like a frisbee
        else if (b.style === 'puck') m4.compose(this.m, b.x, b.y, b.z, 0, b.age * 14, 0, sx, sy, sx);                 // flat, spinning
        else if (b.style === 'globe') m4.compose(this.m, b.x, b.y, b.z, Math.sin(b.age * 5) * 0.4, b.age * 2, Math.cos(b.age * 4) * 0.3, sx, sy, sx); // tumbling slowly
        else m4.compose(this.m, b.x + ox, b.y + oy, b.z + oz, spin, b.style === 'ornament' ? b.age * 3 : b.age * 7, b.style === 'shard' ? b.age * b.spin : 0, sx, sy, sx);
        const col = TINTED.has(b.style) ? b.col : ONE, wash = TINTED.has(b.style) ? washed(b.team) : ONE;
        mesh.set(n[b.style]++, this.m, col[0] * wash[0], col[1] * wash[1], col[2] * wash[2], b.style === 'ornament' ? 0 : b.glow);
      }
    }
    for (const s in this.meshes) this.meshes[s].count = n[s];
  }
}
