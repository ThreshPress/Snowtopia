// Game feel ("juice"): chunky 3D snow clumps that fly out of impacts and settle, 3D stars for crits and
// magic, snowball splat marks on the ground and walls, afterimage ghosts for perfect dodges, and a handful
// of per-frame glowing sprites (charge sparkle, counter aura, thaw glow). Everything is pooled and purely
// cosmetic: the server never sees any of it.
import { Node, Instanced, Points, Material } from '../engine/scene.js';
import { GB } from '../engine/geometry.js';
import { m4 } from '../engine/math3d.js';

const R = Math.random;

// Snow clumps, ice chips, peppermint bits, gold nuggets and gift-wrap confetti. Real geometry (not sprites),
// so a splash looks like it has weight: bits arc out, bounce once, sit on the snow for a moment and melt away.
export class Chunks {
  constructor(game, max) {
    const g = new GB(); g.sphere(0, 0, 0, 1, '#ffffff', { detail: 1, noise: 0.22, jitter: 0.04 });
    // a little self-glow and no shadow speckles, so small bits of snow look like fresh powder, not grey pebbles
    this.mesh = new Instanced(game.r.geometry(g.pack()), new Material({ castShadow: false, receiveShadow: false, toon: 0.1, rim: 0.8, spec: 0.3, sparkle: 0.6, emissive: [0.33, 0.34, 0.38] }), max);
    // flat bits: confetti and ribbon (flutter down slowly)
    const f = new GB(); f.box(0, 0, 0, 1, 0.12, 0.6, '#ffffff', { jitter: 0 });
    this.flat = new Instanced(game.r.geometry(f.pack()), new Material({ castShadow: false, receiveShadow: false, toon: 0.2, rim: 0.5, spec: 0.5, cull: false, emissive: [0.2, 0.2, 0.22] }), Math.round(max * 0.6));
    game.scene.add(this.mesh, this.flat);
    this.list = []; this.max = max; this.m = m4.create();
  }
  add(x, y, z, vx, vy, vz, size, col, o = {}) {
    if (this.list.length >= this.max) this.list.shift();
    this.list.push({ x, y, z, vx, vy, vz, s: size, c: col, e: o.e || 0, life: o.life ?? 1.4 + R() * 1.2, age: 0, floor: o.floor ?? -1e9,
      rx: R() * 6, ry: R() * 6, wx: (R() - 0.5) * 16, wy: (R() - 0.5) * 16, grav: o.grav ?? 20, drag: o.drag ?? 0.4, st: o.stretch || 1,
      flat: !!o.flat, bounced: false, rest: false });
  }
  update(dt) {
    let n = 0, nf = 0;
    const keep = [];
    for (const q of this.list) {
      q.age += dt;
      if (q.age >= q.life) continue;
      if (!q.rest) {
        q.vy -= q.grav * dt;
        const d = Math.max(0, 1 - q.drag * dt); q.vx *= d; q.vz *= d; if (q.flat) q.vy *= d;
        q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
        q.rx += q.wx * dt; q.ry += q.wy * dt;
        if (q.y - q.s * 0.5 < q.floor) {
          q.y = q.floor + q.s * 0.4;
          if (!q.bounced && q.vy < -2.5 && !q.flat) { q.bounced = true; q.vy *= -0.32; q.vx *= 0.5; q.vz *= 0.5; q.wx *= 0.4; q.wy *= 0.4; }
          else { q.rest = true; q.vx = q.vz = q.vy = 0; if (q.flat) { q.rx = 0; q.y = q.floor + 0.02; } }
        }
      }
      const k = Math.min(1, (q.life - q.age) / 0.5), s = q.s * k;
      if (q.flat) {
        if (nf < this.flat.max) { m4.compose(this.m, q.x, q.y, q.z, q.rx, q.ry, q.rest ? 0 : q.rx * 0.7, s, s, s); this.flat.set(nf++, this.m, q.c[0], q.c[1], q.c[2], q.e); }
      } else if (n < this.mesh.max) { m4.compose(this.m, q.x, q.y, q.z, q.rx, q.ry, 0, s, s * 0.8 * q.st, s); this.mesh.set(n++, this.m, q.c[0], q.c[1], q.c[2], q.e); }
      keep.push(q);
    }
    this.list = keep; this.mesh.count = n; this.flat.count = nf;
  }
}

// Chunky five-pointed 3D stars: crit starbursts, Santa's magic, and the little stars that circle a bonked head.
function starGeo(g, r = 1, inner = 0.46, th = 0.32) {
  const pts = [];
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 + Math.PI / 2, rr = i % 2 ? inner : r; pts.push([Math.cos(a) * rr, Math.sin(a) * rr]); }
  const c = [1, 1, 1];
  for (const s of [1, -1]) {
    // each face is a fan from a slightly raised centre, so the star looks puffy, not flat
    for (let i = 0; i < 10; i++) {
      const a = pts[i], b = pts[(i + 1) % 10];
      if (s > 0) g.tri([0, 0, th], [a[0], a[1], th * 0.35], [b[0], b[1], th * 0.35], c, 0);
      else g.tri([0, 0, -th], [b[0], b[1], -th * 0.35], [a[0], a[1], -th * 0.35], c, 0);
    }
  }
  for (let i = 0; i < 10; i++) { const a = pts[i], b = pts[(i + 1) % 10]; g.quad([a[0], a[1], -th * 0.35], [b[0], b[1], -th * 0.35], [b[0], b[1], th * 0.35], [a[0], a[1], th * 0.35], c, 0); }
  return g;
}
export class Stars {
  constructor(game, max) {
    this.mesh = new Instanced(game.r.geometry(starGeo(new GB()).pack()), new Material({ castShadow: false, toon: 0.25, rim: 1.2, spec: 0.9, cull: false }), max);
    game.scene.add(this.mesh);
    this.list = []; this.max = max; this.m = m4.create();
  }
  // a star flying out of a burst
  fly(x, y, z, vx, vy, vz, size, col, life = 0.7, o = {}) {
    if (this.list.length >= this.max) this.list.shift();
    this.list.push({ x, y, z, vx, vy, vz, s: size, c: col, life, age: 0, spin: (R() - 0.5) * 14, a: R() * 6, grav: o.grav ?? 4, drag: o.drag ?? 2.5 });
  }
  // stars circling something (a bonked head): at() returns [x, y, z] each frame
  orbit(at, n, col, life = 1.5, radius = 0.42, size = 0.11) {
    const ph = R() * 6;
    for (let i = 0; i < n; i++) { if (this.list.length >= this.max) this.list.shift(); this.list.push({ orbit: true, at, ph: ph + (i / n) * Math.PI * 2, rad: radius, s: size, c: col, life, age: 0, a: 0 }); }
  }
  update(dt) {
    let n = 0;
    const keep = [];
    for (const q of this.list) {
      q.age += dt;
      if (q.age >= q.life) continue;
      const k = Math.min(1, (q.life - q.age) / 0.25) * Math.min(1, q.age / 0.06 + 0.3);
      if (q.orbit) {
        const p = q.at(); if (!p) continue;
        const a = q.ph + q.age * 7;
        m4.compose(this.m, p[0] + Math.cos(a) * q.rad, p[1] + Math.sin(a * 2) * 0.05, p[2] + Math.sin(a) * q.rad, 0, -a, Math.sin(q.age * 9 + q.ph) * 0.4, q.s * k, q.s * k, q.s * k);
      } else {
        q.vy -= q.grav * dt; const d = Math.max(0, 1 - q.drag * dt); q.vx *= d; q.vy *= d; q.vz *= d;
        q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; q.a += q.spin * dt;
        m4.compose(this.m, q.x, q.y, q.z, 0, q.a, q.a * 0.3, q.s * k, q.s * k, q.s * k);
      }
      // lit, not glowing: solid, shiny stars read as stars (a glow would bloom them into white blobs)
      if (n < this.mesh.max) this.mesh.set(n++, this.m, q.c[0] * 1.25, q.c[1] * 1.25, q.c[2] * 1.25, 0);
      keep.push(q);
    }
    this.list = keep; this.mesh.count = n;
  }
}

// Snowball splats left behind on the ground, walls and trees: a squashed star of packed snow that fades.
export class Decals {
  constructor(game, max) {
    const g = new GB();
    g.sphere(0, 0, 0, 0.55, '#ffffff', { detail: 2, sy: 0.06, noise: 0.12, jitter: 0.01, smooth: true });
    for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2 + (i % 2) * 0.3, d = 0.55 + (i % 3) * 0.12; g.sphere(Math.cos(a) * d, 0, Math.sin(a) * d, 0.17 + (i % 2) * 0.06, '#ffffff', { detail: 1, sy: 0.14, jitter: 0.01, smooth: true }); }
    // splats glow a little (fresh, packed powder is brighter than the snow round it), so they read even on white;
    // no shadows on them: a thin shape lying on the snow would only catch shadow-map speckles
    this.mesh = new Instanced(game.r.geometry(g.pack()), new Material({ castShadow: false, receiveShadow: false, toon: 0, rim: 0.1, spec: 0.35, sparkle: 1, emissive: [0.42, 0.43, 0.46] }), max);
    game.scene.add(this.mesh);
    this.list = []; this.i = 0; this.max = max; this.m = new Float32Array(16);
  }
  // n: surface normal. The splat lies flat on that surface, spun to a random angle.
  add(x, y, z, n, size, col, life = 14) {
    const q = { x: x + n[0] * 0.05, y: y + n[1] * 0.05, z: z + n[2] * 0.05, n, s: size, c: col, life, age: 0, spin: R() * Math.PI * 2 };
    // basis: Y along the normal, X and Z in the surface
    const up = Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    let ax = [up[1] * n[2] - up[2] * n[1], up[2] * n[0] - up[0] * n[2], up[0] * n[1] - up[1] * n[0]];
    const l = Math.hypot(ax[0], ax[1], ax[2]) || 1; ax = ax.map((v) => v / l);
    const az = [n[1] * ax[2] - n[2] * ax[1], n[2] * ax[0] - n[0] * ax[2], n[0] * ax[1] - n[1] * ax[0]];
    const c = Math.cos(q.spin), s = Math.sin(q.spin);
    q.X = [ax[0] * c + az[0] * s, ax[1] * c + az[1] * s, ax[2] * c + az[2] * s];
    q.Z = [az[0] * c - ax[0] * s, az[1] * c - ax[1] * s, az[2] * c - ax[2] * s];
    this.list[this.i++ % this.max] = q;
  }
  update(dt) {
    let n = 0;
    const m = this.m;
    for (const q of this.list) {
      if (!q) continue;
      q.age += dt;
      if (q.age > q.life) continue;
      const k = Math.min(1, (q.life - q.age) / 3) * Math.min(1, 0.4 + q.age * 12), s = q.s * k, sy = q.s * Math.min(1, (q.life - q.age) / 3);
      m[0] = q.X[0] * s; m[1] = q.X[1] * s; m[2] = q.X[2] * s; m[3] = 0;
      m[4] = q.n[0] * sy; m[5] = q.n[1] * sy; m[6] = q.n[2] * sy; m[7] = 0;
      m[8] = q.Z[0] * s; m[9] = q.Z[1] * s; m[10] = q.Z[2] * s; m[11] = 0;
      m[12] = q.x; m[13] = q.y; m[14] = q.z; m[15] = 1;
      this.mesh.set(n++, m, q.c[0] * 1.16, q.c[1] * 1.17, q.c[2] * 1.2, 0);
    }
    this.mesh.count = n;
  }
}

// A node that keeps the world matrix it was given (afterimages hold a frozen copy of a pose).
// Wind streaks: thin lines of rushing air that whip past you at sled speed. Each one hangs still in the world
// and is drawn stretched along your velocity, so the faster you go the longer they get and the quicker they
// stream by (and a turn bends them). Purely cosmetic; off with reduced motion.
export class Streaks {
  constructor(game, max = 44) {
    const g = new GB(); g.box(0, 0, -0.5, 1, 1, 1, '#ffffff', { jitter: 0 }); // trails behind its point
    this.mesh = new Instanced(game.r.geometry(g.pack()), new Material({ transparent: true, unlit: true, depthWrite: false, castShadow: false, receiveShadow: false, alpha: 0.6, cull: false }), max);
    game.scene.add(this.mesh);
    this.list = []; this.max = max; this.m = m4.create(); this.acc = 0;
  }
  // m: the mover (position and velocity); on: whether to spawn new ones this frame
  update(dt, m, on) {
    const sp = m ? Math.hypot(m.vx, m.vz) : 0;
    if (on && sp > 9) {
      this.acc += dt * Math.min(46, (sp - 9) * 2.6);
      const ux = m.vx / sp, uz = m.vz / sp;
      while (this.acc >= 1) {
        this.acc -= 1;
        if (this.list.length >= this.max) this.list.shift();
        // ahead of you and off to the sides (never straight down the middle of the view), at head height or above
        const ahead = 7 + R() * 12, s = R() < 0.5 ? -1 : 1, side = s * (1.3 + R() * 4.5), up = 0.5 + R() * 3.2;
        this.list.push({ x: m.x + ux * ahead - uz * side, y: m.y + up, z: m.z + uz * ahead + ux * side, age: 0, life: 0.38 + R() * 0.22, w: 0.022 + R() * 0.016 });
      }
    } else this.acc = 0;
    let n = 0;
    const keep = [];
    const vx = m ? m.vx : 0, vy = m ? m.vy * 0.5 : 0, vz = m ? m.vz : 0, v = Math.hypot(vx, vy, vz) || 1;
    const ry = Math.atan2(vx, vz), rx = -Math.asin(Math.max(-1, Math.min(1, vy / v)));
    for (const q of this.list) {
      q.age += dt;
      if (q.age >= q.life) continue;
      const k = Math.sin(Math.PI * q.age / q.life), len = Math.min(3.2, Math.max(0.4, sp * 0.1)) * (0.4 + 0.6 * k), w = q.w * k;
      if (n < this.max) { m4.compose(this.m, q.x, q.y, q.z, rx, ry, 0, w, w, len); this.mesh.set(n++, this.m, 0.93, 0.97, 1.05, 0); }
      keep.push(q);
    }
    this.list = keep; this.mesh.count = n;
  }
}

class FixedNode extends Node { updateWorld() {} }

// Afterimages: see-through, glowing copies of a character's pose that fade out behind them.
export class Ghosts {
  constructor(game) {
    this.game = game; this.list = [];
    // alpha-blended (not additive) so the icy copies show up against bright snow as well as dark walls
    this.mats = Array.from({ length: 8 }, () => new Material({ transparent: true, unlit: true, depthWrite: false, castShadow: false, alpha: 0.5, tint: [0.45, 0.85, 1.4] }));
    this.mi = 0;
  }
  snap(view, tint = [0.5, 0.85, 1.3], life = 0.5, alpha = 0.55) {
    if (!view || !view.root) return;
    view.root.updateWorld(null, true);
    const mat = this.mats[this.mi++ % this.mats.length];
    mat.tint = tint; mat.alpha = alpha;
    const nodes = [];
    for (const part of ['legL', 'legR', 'body', 'head', 'armL', 'armR']) {
      const src = view[part]; if (!src || !src.geo) continue;
      const n = new FixedNode(src.geo, mat); m4.copy(n.world, src.world); n.cull = false;
      this.game.scene.add(n); nodes.push(n);
    }
    this.list.push({ nodes, mat, t: 0, life, a0: alpha });
  }
  update(dt) {
    this.list = this.list.filter((g) => {
      g.t += dt;
      if (g.t >= g.life) { for (const n of g.nodes) this.game.scene.remove(n); return false; }
      g.mat.alpha = g.a0 * (1 - g.t / g.life);
      return true;
    });
  }
}

// Glowing sprites redrawn every frame by little "aura" functions (a charge sparkle around the throwing hand,
// the icy glow of a ready counter, the warm glow of a thaw in progress). Each aura draws for as long as its
// function returns true.
export class Auras {
  constructor(game, max = 220) {
    this.pts = new Points(max, { additive: true, order: 3 }); this.pts.dynamic = true;
    // colours that must show against bright snow (a warm thaw ring) go in a normally blended layer
    this.solid = new Points(Math.round(max / 2), { additive: false, order: 2 }); this.solid.dynamic = true;
    game.scene.add(this.solid, this.pts);
    this.list = new Map(); this.max = max; this.n = 0; this.ns = 0; this.t = 0;
  }
  set(key, fn) { this.list.set(key, fn); }
  has(key) { return this.list.has(key); }
  add(x, y, z, s, c, a = 1) { if (this.n < this.max) this.pts.setPoint(this.n++, x, y, z, s, c[0], c[1], c[2], a); }
  addSolid(x, y, z, s, c, a = 1) { if (this.ns < this.solid.max) this.solid.setPoint(this.ns++, x, y, z, s, c[0], c[1], c[2], a); }
  update(dt) {
    this.t += dt; this.n = 0; this.ns = 0;
    for (const [k, fn] of this.list) if (!fn(this, this.t, dt)) this.list.delete(k);
    this.pts.count = this.n; this.pts.needsUpload = true; this.solid.count = this.ns; this.solid.needsUpload = true;
  }
}
