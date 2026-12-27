// Particles, footprints, glows and fireworks. All pooled; nothing allocates per frame.
import { Points, Instanced, Material } from '../engine/scene.js';
import { GB } from '../engine/geometry.js';
import { m4, hexToRgb } from '../engine/math3d.js';
import { Chunks, Stars, Decals, Ghosts, Auras, Streaks } from './Juice.js';

const R = Math.random;
const WHITE = [1, 1, 1], SNOW = [1.22, 1.24, 1.3]; // chunks are a bit over-bright so they read as fresh snow, not grey rubble

class Pool {
  constructor(max, additive) {
    this.pts = new Points(max, { additive, order: additive ? 2 : 1 });
    this.pts.dynamic = true;
    this.p = []; this.max = max;
  }
  add(x, y, z, vx, vy, vz, life, size, col, o = {}) {
    if (this.p.length >= this.max) this.p.shift();
    this.p.push({ x, y, z, vx, vy, vz, life, max: life, size, r: col[0], g: col[1], b: col[2], a: o.a ?? 1, grav: o.grav ?? 9, drag: o.drag ?? 0.5, grow: o.grow ?? 0, fade: o.fade ?? 1 });
  }
  update(dt) {
    const out = this.pts; let n = 0;
    const keep = [];
    for (const q of this.p) {
      q.life -= dt;
      if (q.life <= 0) continue;
      q.vy -= q.grav * dt; const d = Math.max(0, 1 - q.drag * dt); q.vx *= d; q.vy *= d; q.vz *= d;
      q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
      const k = q.life / q.max;
      out.setPoint(n++, q.x, q.y, q.z, q.size * (1 + q.grow * (1 - k)), q.r, q.g, q.b, q.a * (q.fade ? Math.min(1, k * 2.5) : 1));
      keep.push(q);
    }
    this.p = keep; out.count = n; out.needsUpload = true;
  }
}

export class Effects {
  constructor(game, quality) {
    this.game = game;
    this.quality = quality;
    const mul = quality === 'low' ? 0.45 : quality === 'high' ? 1.3 : 1;
    this.mul = mul;
    this.soft = new Pool(Math.round(900 * mul), false);
    this.glow = new Pool(Math.round(700 * mul), true);
    game.scene.add(this.soft.pts, this.glow.pts);
    // falling snow (GPU animated)
    const n = Math.round(2400 * mul);
    this.snow = new Points(n, { snow: true, order: 0 });
    this.snow.box = [70, 40, 70];
    for (let i = 0; i < n; i++) this.snow.setPoint(i, Math.random() * 70, Math.random() * 40, Math.random() * 70, 0.07 + Math.random() * 0.13, 1, 1, 1, 0.9);
    this.snow.count = n; this.snowMax = n;
    game.scene.add(this.snow);
    // footprints
    const fg = new GB(); fg.sphere(0, 0, 0, 0.13, '#c9d8ef', { detail: 0, sy: 0.05, sz: 1.5, jitter: 0 });
    this.prints = new Instanced(game.r.geometry(fg.pack()), new Material({ castShadow: false }), 200);
    this.printList = []; this.printI = 0;
    game.scene.add(this.prints);
    // static night glows (lamps, fires)
    this.halo = new Points(400, { additive: true, order: 3 });
    game.scene.add(this.halo);
    this.smokeT = 0; this.sparkT = 0; this.m = m4.create();
    // juice: chunky impacts, 3D stars, splat marks, afterimages and per-frame auras
    this.chunks = new Chunks(game, Math.round(150 * mul));
    this.stars = new Stars(game, Math.round(70 * Math.max(0.7, mul)));
    this.decals = new Decals(game, Math.round(56 * Math.max(0.6, mul)));
    this.ghosts = new Ghosts(game);
    this.auras = new Auras(game);
    this.streaks = new Streaks(game, Math.round(44 * Math.max(0.6, mul)));
  }

  // Where bits thrown out of an impact come to rest: the walkable surface under the impact (ground, roof, wall-walk).
  floorAt(x, y, z) {
    const W = this.game.world;
    if (!W || !W.groundAt) return y - 0.2;
    return W.groundAt(x, z, y + 0.2, 0.1).y;
  }
  // A short, bright flash at an impact.
  flash(x, y, z, size = 1, col = WHITE) { this.glow.add(x, y, z, 0, 0, 0, 0.11, size, col, { grav: 0, drag: 0, fade: 0, a: 0.9 }); }
  // A chunky snowball impact. o: {size (about 1 for a hand-packed ball), heavy, col (chunk colour), col2 (second
  // chunk colour, mixed in), nrm (surface normal), onPlayer, decal (rgb or false), mist}
  snowImpact(x, y, z, o = {}) {
    const size = o.size ?? 1, heavy = !!o.heavy, q = this.quality === 'low' ? 0.55 : this.quality === 'high' ? 1.25 : 1;
    const n = o.nrm || [0, 1, 0], col = o.col || SNOW, col2 = o.col2 || null;
    const floor = o.floor ?? this.floorAt(x, y, z);
    const cnt = Math.round((5 + 9 * size) * (heavy ? 1.9 : 1) * q);
    const sp = (2.4 + 2.2 * Math.sqrt(size)) * (heavy ? 1.45 : 1);
    for (let i = 0; i < cnt; i++) {
      // out along the surface normal, fanned into a crown
      let dx = R() * 2 - 1, dy = R() * 2 - 1, dz = R() * 2 - 1;
      const l = Math.hypot(dx, dy, dz) || 1; dx = dx / l + n[0] * 1.1; dy = dy / l + n[1] * 1.1 + 0.35; dz = dz / l + n[2] * 1.1;
      const v = sp * (0.45 + R() * 0.75), s = (0.035 + R() * 0.05) * (0.75 + size * 0.35);
      this.chunks.add(x + n[0] * 0.1, y + n[1] * 0.1 + 0.05, z + n[2] * 0.1, dx * v, dy * v, dz * v, s, col2 && i % 2 ? col2 : col, { floor, stretch: o.stretch });
    }
    // fine spray, a soft puff, a flash, a few glints
    const ns = Math.round((10 + 8 * size) * (heavy ? 1.6 : 1) * q);
    for (let i = 0; i < ns; i++) {
      const a = R() * 6.28, u = R(), v = (2 + R() * 4) * Math.sqrt(size) * (heavy ? 1.3 : 1);
      this.soft.add(x, y, z, Math.cos(a) * v * (1 - u * 0.5) + n[0] * 2, 2 + R() * 3.5 * size + n[1], Math.sin(a) * v * (1 - u * 0.5) + n[2] * 2, 0.45 + R() * 0.45, 0.08 + R() * 0.1 * size, R() < 0.3 ? [0.85, 0.92, 1] : col.map((c) => Math.min(1, c)), { grav: 14, drag: 1.2 });
    }
    for (let i = 0; i < (heavy ? 5 : 3); i++) this.soft.add(x + (R() - 0.5) * 0.4 * size, y + 0.1, z + (R() - 0.5) * 0.4 * size, (R() - 0.5) * 1.6 + n[0] * 1.2, 0.6 + R() * 1.2, (R() - 0.5) * 1.6 + n[2] * 1.2, 0.5 + R() * 0.4, (0.28 + R() * 0.22) * Math.min(1.6, size) * (heavy ? 1.25 : 1), o.mist || [0.96, 0.98, 1], { grav: 0.3, drag: 2.2, grow: 1.1, a: 0.45 });
    this.flash(x, y, z, (heavy ? 1.6 : 0.85) * Math.sqrt(size), o.flash || [0.9, 0.97, 1]);
    for (let i = 0; i < (heavy ? 10 : 4); i++) { const a = R() * 6.28; this.glow.add(x, y + 0.1, z, Math.cos(a) * 2.2, 1.5 + R() * 2.5, Math.sin(a) * 2.2, 0.35 + R() * 0.35, 0.07 + R() * 0.05, o.glint || [0.85, 0.95, 1], { grav: 5, drag: 2 }); }
    if (heavy) { this.ring(x, Math.max(floor, y - 0.6), z, 1.2 + size * 0.5, [1, 1, 1]); this.puff(x, Math.max(floor, y - 0.5), z, 0.5 * size, 7); }
    if (!o.onPlayer && o.decal !== false) this.decals.add(x, n[1] > 0.7 ? Math.max(floor, y - 0.1) : y, z, n, (0.32 + size * 0.2) * (heavy ? 1.35 : 1), o.decal || [1, 1, 1]);
  }
  // Ice shatters: a frozen friend breaks free.
  shatter(x, y, z, h = 1.6) {
    const floor = this.floorAt(x, y + 0.3, z), q = this.quality === 'low' ? 0.6 : 1;
    for (let i = 0; i < 26 * q; i++) {
      const a = R() * 6.28, up = R(), hy = y + 0.2 + R() * h, v = 2 + R() * 3.5;
      this.chunks.add(x + Math.cos(a) * 0.45, hy, z + Math.sin(a) * 0.45, Math.cos(a) * v, 1.5 + up * 5, Math.sin(a) * v, 0.08 + R() * 0.11, i % 3 ? [0.9, 1.1, 1.3] : [1.15, 1.22, 1.3], { floor, stretch: 1.6, e: i % 4 ? 0 : 0.5, life: 1.1 + R() * 0.8 });
    }
    for (let i = 0; i < 10; i++) this.soft.add(x + (R() - 0.5) * 0.8, y + R() * h, z + (R() - 0.5) * 0.8, (R() - 0.5) * 1.2, 1 + R() * 1.4, (R() - 0.5) * 1.2, 1.1 + R() * 0.6, 0.5 + R() * 0.35, [1, 1, 1], { grav: -0.6, drag: 1.4, grow: 1.6, a: 0.5 });
    this.sparkle(x, y + h * 0.6, z, [1, 0.8, 0.45], 24, 1.6);
    this.flash(x, y + h * 0.5, z, 2.2, [1, 0.93, 0.8]);
  }
  // Ice chips knocked off a frozen player as they wiggle.
  chips(x, y, z, n = 4) {
    const floor = this.floorAt(x, y + 0.3, z);
    for (let i = 0; i < n; i++) { const a = R() * 6.28, v = 1.5 + R() * 2; this.chunks.add(x + Math.cos(a) * 0.55, y + 0.4 + R() * 1.2, z + Math.sin(a) * 0.55, Math.cos(a) * v, 1.5 + R() * 2.5, Math.sin(a) * v, 0.045 + R() * 0.05, [0.95, 1.12, 1.3], { floor, stretch: 1.5, life: 0.9 }); }
  }
  // Frost rushing in as someone freezes.
  frostBurst(x, y, z, h = 1.6) {
    for (let i = 0; i < 18; i++) { const a = (i / 18) * 6.28; this.soft.add(x + Math.cos(a) * 1.3, y + 0.2 + R() * h, z + Math.sin(a) * 1.3, -Math.cos(a) * 3, 0.3, -Math.sin(a) * 3, 0.45, 0.35, [0.85, 0.95, 1], { grav: 0, drag: 3, grow: 0.8, a: 0.6 }); }
    this.sparkle(x, y + h * 0.6, z, [0.75, 0.93, 1], 10, 1.1);
    this.flash(x, y + h * 0.5, z, 1.2, [0.8, 0.94, 1]);
  }
  // Confetti and ribbon that flutter down (Santa's presents, candy canes, rescues).
  confetti(x, y, z, cols, n = 24, spread = 3.5, up = 4.5) {
    const floor = this.floorAt(x, y + 0.5, z);
    for (let i = 0; i < n; i++) { const a = R() * 6.28, v = spread * (0.4 + R() * 0.6); this.chunks.add(x, y, z, Math.cos(a) * v, up * (0.5 + R() * 0.7), Math.sin(a) * v, 0.07 + R() * 0.05, cols[i % cols.length], { flat: true, grav: 5, drag: 2.2, floor, life: 1.8 + R() * 1.2 }); }
  }
  // A burst of 3D stars.
  starBurst(x, y, z, cols, n = 6, speed = 5, size = 0.13, life = 0.65) {
    for (let i = 0; i < n; i++) { const a = (i / n) * 6.28 + R() * 0.5, e = (R() - 0.3) * 0.9; this.stars.fly(x, y, z, Math.cos(a) * speed, e * speed + 1.5, Math.sin(a) * speed, size * (0.8 + R() * 0.4), cols[i % cols.length], life * (0.8 + R() * 0.4)); }
  }

  setHalos(points) {
    points.forEach((p, i) => this.halo.setPoint(i, p[0], p[1], p[2], p[3], p[4][0], p[4][1], p[4][2], 0.5));
    this.halo.count = points.length; this.halo.base = points; this.halo.needsUpload = true;
  }

  splash(x, y, z, size = 1, col = [1, 1, 1], big = false) {
    const n = Math.round((big ? 26 : 12) * size * (this.quality === 'low' ? 0.6 : 1));
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, u = Math.random();
      const s = (2 + Math.random() * 4) * Math.sqrt(size);
      this.soft.add(x, y, z, Math.cos(a) * s * (1 - u * 0.5), 2 + Math.random() * 4 * size, Math.sin(a) * s * (1 - u * 0.5), 0.5 + Math.random() * 0.5, 0.12 + Math.random() * 0.14 * size, Math.random() < 0.3 ? [0.85, 0.92, 1] : col, { grav: 14, drag: 1.2 });
    }
    for (let i = 0; i < 4 * size; i++) this.soft.add(x, y, z, (Math.random() - 0.5) * 2, Math.random() * 1.5, (Math.random() - 0.5) * 2, 0.9, 0.5 * size, [1, 1, 1], { grav: 1, drag: 2, grow: 1.5, a: 0.5 });
  }
  sparkle(x, y, z, col = [1, 0.85, 0.3], n = 18, spread = 1.2) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, e = Math.random() * 2 - 0.5;
      this.glow.add(x, y, z, Math.cos(a) * spread * 2, e * 3 + 2, Math.sin(a) * spread * 2, 0.6 + Math.random() * 0.7, 0.12 + Math.random() * 0.15, col, { grav: 2, drag: 1.5 });
    }
  }
  puff(x, y, z, r = 1.5, n = 30) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = Math.random() * r * 3;
      this.soft.add(x, y + 0.3, z, Math.cos(a) * s, Math.random() * 2.5, Math.sin(a) * s, 0.7 + Math.random() * 0.6, 0.35 + Math.random() * 0.4, [1, 1, 1], { grav: 0.5, drag: 2.2, grow: 1.2, a: 0.8 });
    }
  }
  // sledding: powder thrown up behind both runners (more, higher and bigger the faster you go), and a fan of it off
  // the outside edge when you carve a turn
  sledSpray(m, yaw, sp, carve, dt) {
    const fx = Math.sin(yaw), fz = Math.cos(yaw), rx = -fz, rz = fx;
    this.sprayAcc = (this.sprayAcc || 0) + dt * sp * 3 * this.mul;
    let n = 0;
    while (this.sprayAcc >= 1 && n < 14) {
      this.sprayAcc -= 1; n++;
      const s = R() < 0.5 ? -1 : 1, x = m.x - fx * 0.75 + rx * s * 0.3, z = m.z - fz * 0.75 + rz * s * 0.3;
      if (n % 3) {
        // flung powder: a faint blue tint so it reads against the snow it came from
        // (it keeps most of your speed and drags back, so it streams out behind the sled rather than vanishing under it)
        const f = 0.5 + R() * 0.3;
        this.soft.add(x, m.y + 0.08, z, m.vx * f + rx * s * (0.5 + R() * 1.3), 1.4 + R() * 2.2 + sp * 0.09, m.vz * f + rz * s * (0.5 + R() * 1.3),
          0.5 + R() * 0.35, 0.13 + R() * 0.12 + sp * 0.005, R() < 0.5 ? [0.78, 0.86, 0.98] : [0.9, 0.94, 1], { grav: 8, drag: 1.5, grow: 1.6, a: 0.9 });
      } else {
        // a soft cloud hanging in the air behind you
        this.soft.add(x, m.y + 0.25, z, m.vx * 0.45 + rx * s * 0.4, 0.6 + R() * 0.8, m.vz * 0.45 + rz * s * 0.4,
          0.7 + R() * 0.5, 0.3 + R() * 0.25 + sp * 0.008, [0.88, 0.92, 1], { grav: 0.3, drag: 2, grow: 2.6, a: 0.5 });
      }
    }
    const c = Math.abs(carve);
    if (c > 0.5 && sp > 6) {
      // positive carve turns toward +x (your left when facing +z), so the outside of the turn is your right
      const o = carve > 0 ? 1 : -1, ox = rx * o, oz = rz * o;
      this.carveAcc = (this.carveAcc || 0) + dt * c * sp * 2.2 * this.mul;
      let k2 = 0;
      while (this.carveAcc >= 1 && k2 < 10) {
        this.carveAcc -= 1; k2++;
        const a = (R() - 0.5) * 0.6, out = 2.5 + R() * 3 + sp * 0.12;
        this.soft.add(m.x + ox * 0.45 - fx * (0.2 + R() * 0.5), m.y + 0.08, m.z + oz * 0.45 - fz * (0.2 + R() * 0.5),
          ox * out + fx * a * out + m.vx * 0.55, 1.5 + R() * 2.2, oz * out + fz * a * out + m.vz * 0.55,
          0.5 + R() * 0.4, 0.14 + R() * 0.14, R() < 0.5 ? [0.78, 0.86, 0.98] : [0.92, 0.95, 1], { grav: 9, drag: 1.4, grow: 1.6, a: 0.9 });
      }
    } else this.carveAcc = 0;
  }
  ring(x, y, z, radius, col) {
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * Math.PI * 2;
      this.soft.add(x + Math.cos(a) * 0.5, y + 0.2, z + Math.sin(a) * 0.5, Math.cos(a) * radius * 2.4, 1.2, Math.sin(a) * radius * 2.4, 0.5, 0.35, col, { grav: 1, drag: 3.5, grow: 1, a: 0.85 });
    }
  }
  fireworks(x, y, z, count = 5) {
    const cols = [[1, 0.3, 0.4], [1, 0.85, 0.25], [0.3, 1, 0.55], [0.35, 0.65, 1], [1, 0.5, 0.95]];
    for (let k = 0; k < count; k++) {
      setTimeout(() => {
        const cx = x + (Math.random() - 0.5) * 24, cy = y + 14 + Math.random() * 12, cz = z + (Math.random() - 0.5) * 24, col = cols[k % cols.length];
        for (let i = 0; i < 70; i++) {
          const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, s = 7 + Math.random() * 3, r = Math.sqrt(1 - u * u);
          this.glow.add(cx, cy, cz, Math.cos(a) * r * s, u * s, Math.sin(a) * r * s, 1.2 + Math.random() * 0.8, 0.28, col, { grav: 4, drag: 1.4 });
        }
        this.game.audio.play('firework', { pos: [cx, cy, cz], vol: 0.8 });
      }, k * 380);
    }
  }
  // a gold starburst for critical hits
  critBurst(x, y, z, col = [1, 0.85, 0.25]) {
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2, s = 6 + Math.random() * 2;
      this.glow.add(x, y, z, Math.cos(a) * s, Math.sin(a) * s * 0.6 + 1, Math.sin(a) * s * 0.4, 0.35, 0.16, col, { grav: 0, drag: 5 });
    }
    this.sparkle(x, y, z, [1, 1, 1], 10, 0.8);
  }
  // perfect dodge: a ring of cold air and a swirl of sparkles around the dodger
  dodgeSwirl(x, y, z) {
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2;
      this.glow.add(x + Math.cos(a) * 0.6, y + 0.3 + (i % 4) * 0.35, z + Math.sin(a) * 0.6, -Math.sin(a) * 4 + Math.cos(a) * 2, 1.2, Math.cos(a) * 4 + Math.sin(a) * 2, 0.55, 0.13, [0.6, 0.95, 1], { grav: 0, drag: 3 });
    }
    this.ring(x, y, z, 1.4, [0.8, 0.95, 1]);
  }
  // freeze finishers (cosmetic): the burst that plays when someone is frozen
  finisher(kind, x, y, z) {
    const R = Math.random;
    if (kind === 'confetti') {
      const cols = [[1, 0.3, 0.45], [1, 0.85, 0.25], [0.35, 1, 0.6], [0.35, 0.7, 1], [1, 0.5, 0.95]];
      for (let i = 0; i < 70; i++) { const a = R() * Math.PI * 2, s = 2 + R() * 4; this.glow.add(x, y + 1.4, z, Math.cos(a) * s, 5 + R() * 5, Math.sin(a) * s, 1.4 + R() * 0.8, 0.12 + R() * 0.08, cols[i % 5], { grav: 7, drag: 1.8 }); }
      this.game.audio.play('pop', { pos: [x, y, z], pitch: 1.4 });
    } else if (kind === 'fireworks') {
      for (let k = 0; k < 3; k++) {
        const cx = x + (R() - 0.5) * 2, cy = y + 3.2 + k * 0.7, cz = z + (R() - 0.5) * 2, col = [[1, 0.35, 0.45], [1, 0.85, 0.3], [0.4, 0.75, 1]][k];
        for (let i = 0; i < 36; i++) { const u = R() * 2 - 1, a = R() * Math.PI * 2, s = 4 + R() * 1.5, r = Math.sqrt(1 - u * u); this.glow.add(cx, cy, cz, Math.cos(a) * r * s, u * s, Math.sin(a) * r * s, 0.9 + R() * 0.5, 0.18, col, { grav: 3, drag: 1.6 }); }
      }
      this.game.audio.play('firework', { pos: [x, y, z], vol: 0.6 });
    } else if (kind === 'aurora') {
      for (let i = 0; i < 60; i++) { const a = (i / 60) * Math.PI * 6, r = 0.9 + i * 0.01, col = i % 2 ? [0.45, 1, 0.8] : [0.75, 0.45, 1]; this.glow.add(x + Math.cos(a) * r, y + 0.2 + i * 0.05, z + Math.sin(a) * r, -Math.sin(a) * 1.5, 1.6, Math.cos(a) * 1.5, 1.6, 0.2, col, { grav: -0.4, drag: 1 }); }
    } else if (kind === 'globe') {
      for (let i = 0; i < 50; i++) { const u = R() * 2 - 1, a = R() * Math.PI * 2, r = Math.sqrt(1 - u * u); this.glow.add(x + Math.cos(a) * r * 1.6, y + 1 + u * 1.6, z + Math.sin(a) * r * 1.6, 0, -0.4, 0, 1.8, 0.12, [0.85, 0.95, 1], { grav: 0.5, drag: 1 }); }
      this.puff(x, y, z, 0.8, 18);
    } else if (kind === 'gumdrops') { // sweets go up like a fountain and bounce down all round (solid colours: they show on snow)
      const cols = [[0.95, 0.06, 0.2], [1, 0.46, 0], [0.04, 0.6, 0.22], [0.05, 0.38, 0.95], [0.52, 0.16, 0.92]]; // (deep, because the bits have a glow of their own)
      const floor = this.floorAt(x, y + 0.5, z); for (let i = 0; i < 40; i++) { const a = R() * Math.PI * 2, s = 0.8 + R() * 3; this.chunks.add(x, y + 1.2, z, Math.cos(a) * s, 6 + R() * 4, Math.sin(a) * s, 0.12 + R() * 0.06, cols[i % 5], { grav: 13, drag: 0.4, floor, life: 1.7 + R() * 0.9 }); }
      for (let i = 0; i < 16; i++) { const a = R() * Math.PI * 2; this.glow.add(x, y + 1.4, z, Math.cos(a) * 2.4, 4 + R() * 4, Math.sin(a) * 2.4, 0.9, 0.1, [1, 0.95, 0.8], { grav: 7, drag: 1.2 }); }
      this.game.audio.play('pop', { pos: [x, y, z], pitch: 1.15 });
    } else this.sparkle(x, y + 1, z, [0.7, 0.9, 1], 30, 1.5);
  }
  // a column of light over loot, coloured by rarity (refreshed every frame by the caller)
  beam(x, y, z, col, t) {
    if (Math.random() < 0.5) this.glow.add(x + (Math.random() - 0.5) * 0.5, y + 0.2, z + (Math.random() - 0.5) * 0.5, 0, 2.6 + Math.random() * 1.5, 0, 1.1, 0.12 + Math.random() * 0.08, col, { grav: 0, drag: 0.2 });
  }
  footprint(x, y, z, yaw, side) {
    const i = this.printI++ % this.prints.max;
    this.printList[i] = { x: x + Math.cos(yaw) * side * 0.12, y: y + 0.03, z: z - Math.sin(yaw) * side * 0.12, yaw, t: 0 };
  }
  trail(x, y, z, col, size = 0.16) { this.glow.add(x, y, z, 0, 0.3, 0, 0.35, size, col, { grav: 0, drag: 1 }); }
  breath(x, y, z) { this.soft.add(x, y, z, (Math.random() - 0.5) * 0.3, 0.4, (Math.random() - 0.5) * 0.3, 0.9, 0.12, [1, 1, 1], { grav: -0.3, drag: 1.5, grow: 2.5, a: 0.35 }); }

  setWeather() { /* snowfall now follows env.snowDensity, blended in update() */ }
  // wind-blown snow skimming the ground, and glittering diamond dust in the air
  weatherFx(dt, env) {
    const G = this.game.game || this.game, cam = this.game.cam.pos, me = G.me, Tn = this.game.world;
    const cx = me && me.m ? me.m.x : cam[0], cz = me && me.m ? me.m.z : cam[2];
    if (env.gusts > 0.05) {
      this.gustT = (this.gustT || 0) - dt;
      const gust = 0.55 + 0.45 * Math.sin(env.time * 0.7) * Math.sin(env.time * 0.23 + 1);
      const rate = env.gusts * gust * 34 * this.mul;
      let n = 0; this.gustAcc = (this.gustAcc || 0) + rate * dt;
      const wl = Math.hypot(env.wind[0], env.wind[1]) || 1, ux = env.wind[0] / wl, uz = env.wind[1] / wl;
      while (this.gustAcc >= 1 && n < 8) {
        this.gustAcc -= 1; n++;
        const a = Math.random() * Math.PI * 2, r = 3 + Math.random() * 20;
        const x = cx + Math.cos(a) * r - ux * 6, z = cz + Math.sin(a) * r - uz * 6;
        const y = (Tn && Tn.T ? Tn.T.heightAt(x, z) : (me ? me.m.y : 0)) + 0.1 + Math.random() * 0.4;
        const sp = 1.6 + Math.random() * 1.2;
        this.soft.add(x, y, z, env.wind[0] * sp, 0.2 + Math.random() * 0.3, env.wind[1] * sp, 1.1 + Math.random() * 0.7, 0.22 + Math.random() * 0.25, [0.95, 0.97, 1], { grav: 0.25, drag: 0.15, grow: 1.6, a: 0.2 });
      }
    }
    if (env.dust > 0.05) {
      this.dustAcc = (this.dustAcc || 0) + env.dust * 45 * this.mul * dt;
      let n = 0;
      while (this.dustAcc >= 1 && n < 6) {
        this.dustAcc -= 1; n++;
        const a = Math.random() * Math.PI * 2, r = 1.5 + Math.random() * 13;
        this.glow.add(cx + Math.cos(a) * r, (me ? me.m.y : 0) + 0.4 + Math.random() * 5, cz + Math.sin(a) * r, (Math.random() - 0.5) * 0.25, -0.12, (Math.random() - 0.5) * 0.25, 2 + Math.random() * 2, 0.045 + Math.random() * 0.04, [1, 0.97, 0.9], { grav: 0, drag: 0.1, a: 0.9 });
      }
    }
  }

  ambient(world, env, dt) {
    this.smokeT -= dt; this.sparkT -= dt;
    const cam = this.game.cam.pos;
    if (this.smokeT <= 0) {
      this.smokeT = 0.18;
      for (const s of world.smoke) {
        if (Math.abs(s[0] - cam[0]) > 90 || Math.abs(s[2] - cam[2]) > 90) continue;
        if (Math.random() < 0.5) this.soft.add(s[0] + (Math.random() - 0.5) * 0.3, s[1], s[2] + (Math.random() - 0.5) * 0.3, 0.4 + Math.random() * 0.3, 1.0 + Math.random() * 0.5, 0.2, 4 + Math.random() * 2, 0.45, [0.92, 0.94, 0.98], { grav: -0.05, drag: 0.3, grow: 3, a: 0.32 });
      }
    }
    if (this.sparkT <= 0) {
      this.sparkT = 0.12;
      for (const f of world.fires) {
        if (Math.abs(f.x - cam[0]) > 60 || Math.abs(f.z - cam[2]) > 60) continue;
        if (Math.random() < 0.6) this.glow.add(f.x + (Math.random() - 0.5) * 0.4, f.y + 0.8, f.z + (Math.random() - 0.5) * 0.4, (Math.random() - 0.5) * 0.8, 1.6 + Math.random() * 1.5, (Math.random() - 0.5) * 0.8, 0.9 + Math.random() * 0.6, 0.09, f.imp ? [0.5, 0.85, 1] : [1, 0.6, 0.2], { grav: -0.2, drag: 0.8 });
      }
      // glints near loot
      for (const r of world.collectibles.values()) {
        if (!r.vis || r.c.kind === 'calf') continue;
        const c = r.c;
        if (Math.abs(c.x - cam[0]) > 50 || Math.abs(c.z - cam[2]) > 50) continue;
        if (Math.random() < 0.35) this.glow.add(c.x + (Math.random() - 0.5) * 0.9, c.y + (Math.random() - 0.5) * 0.9, c.z + (Math.random() - 0.5) * 0.9, 0, 0.4, 0, 0.8, 0.12, c.kind === 'shard' ? [1, 0.95, 0.55] : [1, 0.82, 0.3], { grav: 0, drag: 1 });
      }
    }
  }

  update(dt, env) {
    if (env.snowDensity !== undefined) this.snow.count = Math.round(this.snowMax * Math.max(0, Math.min(1, env.snowDensity)));
    if ((this.game.game || this.game).me) this.weatherFx(dt, env);
    this.soft.update(dt); this.glow.update(dt);
    {
      const G = this.game.game || this.game, me = G.me, app = G.app || this.game;
      const calm = !!(app && app.settings && app.settings.get('reducedMotion'));
      this.streaks.update(dt, me && me.m, !!(me && me.m && (me.m.sled || me.zip) && !calm));
    }
    this.chunks.update(dt); this.stars.update(dt); this.decals.update(dt); this.ghosts.update(dt); this.auras.update(dt);
    // halos breathe with night
    if (this.halo.base) {
      const k = Math.max(0.08, env.glow) * 0.55;
      this.halo.base.forEach((p, i) => { this.halo.data[i * 8 + 7] = k * (p[5] ? 0.75 + 0.25 * Math.sin(env.time * 9 + i) : 1); });
      this.halo.needsUpload = true;
    }
    let n = 0;
    for (const f of this.printList) {
      if (!f) continue;
      f.t += dt;
      if (f.t > 14) continue;
      const s = Math.min(1, (14 - f.t) / 4);
      m4.compose(this.m, f.x, f.y, f.z, 0, f.yaw, 0, s, 1, s);
      this.prints.set(n++, this.m);
    }
    this.prints.count = n;
  }
}

export { hexToRgb };
