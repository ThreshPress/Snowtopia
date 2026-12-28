// Aurora Falls and Skyglass on your screen (v0.49): the ice chimes and the door they open, the four great icicles (a
// snowball brings one down, and you can climb it), the light behind the falls, snow blowing off the edge, and whoever it
// is that swims about under Skyglass. What's where: shared/world/aurora.js. What's decided: shared/sim/Falls.js.
import { Node, Material } from '../engine/scene.js';
import { GB, withQuality } from '../engine/geometry.js';
import { CHIMES, TUNES, SINGER, CHIME, ICICLES, ICICLE, BROW, FALLS, CAVE, TARN, TOP_Y, FLOOR_Y, SUNG, FISH_IDS, behindFalls, tarnDist } from '../../../shared/world/aurora.js';
import { icicleCol } from '../../../shared/sim/Falls.js';
import { chimeGeo, singerGeo, doorGeo, icicleGeo, bigFish } from '../assets/procedural/aurora.js';

const R = Math.random, TAU = Math.PI * 2, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), hyp = Math.hypot, sm = (v) => { v = clamp(v, 0, 1); return v * v * (3 - 2 * v); };
export class AuroraView {
  constructor(g) { this.g = g; this.t = 0; this.root = new Node(); g.scene.add(this.root); this.in = new Node(); this.root.add(this.in); this.ice = ICICLES.map(() => ({ down: 0, col: null, grow: 1, shake: 0 })); this.ringT = CHIMES.map(() => 9); this.notes = []; this.k = 'idle'; this.sent = -9; this.inside = false; this.fish = { a: 0, y: 0 }; this.doorK = 1; this.hum = 0; }
  welcome(m) { this.on = this.g.mode.id === 'freeRoam' && !!m; if (!this.on) return; (m.ic || []).forEach((d, i) => { const q = this.ice[i]; if (d && !q.col) { q.down = -99; q.col = icicleCol(i); this.g.world.insert(q.col); } else if (!d && q.col) this.up(i, true); }); this.openDoor(this.has(SUNG)); }
  has(k) { return (this.g.profile.data.collected || []).includes(k); }
  geo(k, f, sn = 50) { return this.g.assets.cached('aurora:' + k, () => withQuality({ bevel: this.g.world_view.soft }, () => { const q = f(); return sn ? q.smoothNormals(sn) : q; })); }
  build() {
    if (this.made) return; this.made = true; const g = this.g, V = g.world_view, r = g.assets.r, ice = V.mats.falls, put = (geo, mat, p = this.root) => { const n = new Node(geo, mat); p.add(n); return n; }, sheet = (S) => r.geometry(S.pack([0, 0, 0]));
    // (each hangs from its own root, so it can swing)
    this.chimes = CHIMES.map((c) => { const mat = new Material({ glacier: true, snow: 0.15, spec: 1, tint: c.col.map((v) => 0.62 + v * 0.5), emissive: [0, 0, 0], castShadow: false, receiveShadow: false }), n = put(sheet(chimeGeo(c)), mat, this.in); n.setPos(c.x, c.top, c.z); return n; });
    this.singer = put(sheet(singerGeo()), new Material({ glacier: true, snow: 0.2, spec: 1, castShadow: false, receiveShadow: false, emissive: [0.1, 0.16, 0.2] }), this.in); this.singer.setPos(SINGER.x, FLOOR_Y, SINGER.z);
    this.door = put(sheet(doorGeo()), new Material({ glacier: true, snow: 0.3, spec: 1, castShadow: false, receiveShadow: false }), this.in); this.door.setPos((CAVE.x1 + CAVE.back.x0) / 2, FLOOR_Y, 39.5);
    this.bergs = ICICLES.map((q, i) => { const n = put(sheet(icicleGeo(q, i)), ice); n.maxDist = 150; return n; });
    this.big = put(this.geo('big', () => bigFish(GB), 70), new Material({ unlit: true, glow: 0, transparent: true, alpha: 0.5, depthWrite: false, castShadow: false, receiveShadow: false })); this.big.order = -1; this.in.maxDist = 60;
  }
  openDoor(yes) { const W = this.g.world, c = this.g.L.colliders.find((q) => q.secret); if (!c) return; if (yes && !this.open) { this.open = true; W.remove(c); } else if (!yes && this.open) { this.open = false; W.insert(c); } }
  // ---------------------------------------------------------------- from the Room
  on_au(m) {
    if (!this.on) return; const g = this.g, A = g.audio, E = g.effects, me = g.me && g.me.m, here = me && behindFalls(me.x, me.y, me.z);
    if (m.k === 'sing') { this.k = 'sing'; const T = TUNES[m.r] || TUNES[0], gap = CHIME.gap * (m.slow ? 1.25 : 1); this.notes = T.map((i, n) => ({ i, at: m.t0 + n * CHIME.gap })); void gap; this.round = m.r; this.left = T.length; this.step = 0; if (here) this.say(m.r === 0 ? 'Listen...' : 'Listen again...'); }
    else if (m.k === 'ring') {
      this.build(); this.hit(m.i, m.ok > 0 || !m.ok ? 1 : 0.6); if (m.ok > 0) { this.step++; const c = CHIMES[m.i]; E.starBurst(c.x, c.top - c.len, c.z, [c.col, [1, 1, 1]], 8, 3, 0.09, 0.6); if (m.ok === 2 && here) { A.play('stepup', { vol: 0.6 }); this.say('That\'s it!'); } if (m.ok === 3) this.finale(); }
      if (m.ok === -1 && here) { A.play('nope', { vol: 0.35 }); this.say('Nearly! Listen once more'); }
    }
    else if (m.k === 'open') { if (here || this.has(SUNG)) { this.openDoor(true); if (here) { A.play('crumble', { vol: 0.8 }); A.play('discover', { vol: 0.8 }); g.rig.shake(0.25, 0.4); E.shatter(CAVE.x1 + 0.5, FLOOR_Y, 39.5, 2.6); E.puff(CAVE.x1, 0.8, 39.5, 1.2, 30); g.ui.banner('The falls know you now', 'And look what they were hiding'); } } }
    else if (m.k === 'drop') { this.build(); const q = this.ice[m.i], c = ICICLES[m.i]; q.down = g.now; q.grow = 1; q.landed = false; A.play('crackle', { pos: [c.x, BROW.y0, c.z], vol: 1 }); E.shatter(c.x, BROW.y0 - 0.8, c.z, 0.9); this.toldIce = true; }
    else if (m.k === 'grow') this.up(m.i);
  }
  up(i, now) { const q = this.ice[i]; if (q.col) this.g.world.remove(q.col); q.col = null; q.down = 0; q.grow = now ? 1 : 0; }
  say(t) { this.g.ui.callout(t, 'good'); }
  hit(i, k = 1) { const c = CHIMES[i], g = this.g; this.ringT[i] = 0; g.audio.play('icechime', { pos: [c.x, 2, c.z], vol: k, semi: c.note }); if (hyp(g.cam.pos[0] - c.x, g.cam.pos[2] - c.z) < 30) for (let n = 0; n < 6; n++) g.effects.glow.add(c.x + (R() - 0.5) * 0.4, c.top - c.len * R(), c.z + (R() - 0.5) * 0.4, (R() - 0.5) * 1.4, 0.4 + R(), (R() - 0.5) * 1.4, 0.8, 0.12, c.col, { grav: -0.2, drag: 1.5 }); }
  finale() { const g = this.g; [0, 1, 2, 3, 4, 2, 4].forEach((i, n) => setTimeout(() => { if (g.alive !== false) this.hit(i, 0.8); }, 160 + n * 90)); }
  // ---------------------------------------------------------------- what you can do
  prompts(opts, m) {
    if (!this.on || !behindFalls(m.x, m.y, m.z)) return; const g = this.g, d = hyp(m.x - SINGER.x, m.z - SINGER.z);
    if (d < 2.9 && this.k !== 'sing') opts.push({ d, x: SINGER.x, z: SINGER.z, label: 'Ask the falls to sing', icon: 'star', act: () => g.send({ t: 'au', a: 'sing' }) });
    for (const c of CHIMES) { const q = hyp(m.x - c.x, m.z - c.z); if (q < 1.7) opts.push({ d: q, x: c.x, z: c.z, label: 'Ring the ice', icon: 'star', act: () => g.send({ t: 'au', a: 'ring', i: c.i }) }); }
  }
  // what a snowball should go for in here, or up under the brow: whichever chime or icicle you're looking at
  target(f) {
    if (!this.on || !this.made) return null; const g = this.g, m = g.me.m, c0 = g.cam.pos; let best = null, bd = 0.26; const look = (x, y, z, w = 1) => { const dx = x - c0[0], dy = y - c0[1], dz = z - c0[2], d = hyp(dx, dy, dz) || 1, a = Math.acos(clamp((dx * f[0] + dy * f[1] + dz * f[2]) / d, -1, 1)) * w; if (a < bd && d < 30) { bd = a; best = this.aimed ||= { id: 'au', gem: 1, frozen: false, flags: 0, anim: 0, info: { imp: true, name: '' }, view: { root: { visible: true }, height: 1.75 } }; best.x = x; best.y = y - 0.95; best.z = z; } };
    if (behindFalls(m.x, m.y, m.z)) for (const c of CHIMES) look(c.x, c.top - c.len * 0.7, c.z); else if (m.y > TOP_Y - 1 && m.x > 124) ICICLES.forEach((q, i) => { if (!this.ice[i].down) look(q.x, BROW.y0 - (q.y - TOP_Y) * 0.6, q.z, 0.8); }); return best;
  }
  // ---------------------------------------------------------------- every frame
  update(dt) {
    if (!this.on) return; const g = this.g, m = g.me && g.me.m, cp = g.cam.pos, d = hyp(cp[0] - 128, cp[2] - 48); this.t += dt; const show = d < 170 && cp[1] < 120; this.root.visible = show; if (!show || !m) return; if (d < 75) this.build(); if (!this.made) return;
    const inside = behindFalls(m.x, m.y, m.z); if (inside && !this.inside && m.x > 123.4) { this.inside = true; g.ui.banner('Behind the Falls', this.has(SUNG) ? 'They remember you' : 'Something in here hums'); g.audio.play('discover', { vol: 0.5 }); } else if (!inside && m.x < 119) this.inside = false;
    this.in.visible = d < 60; this.chimeTick(dt, inside); this.iceTick(dt, m); this.under(dt); this.weather(dt, d);
    this.doorK += ((this.open ? 0 : 1) - this.doorK) * Math.min(1, dt * 3); this.door.visible = this.doorK > 0.03; this.door.setScale(1, Math.max(0.02, this.doorK), 1);
  }
  chimeTick(dt, inside) {
    const g = this.g; while (this.notes.length && g.now >= this.notes[0].at) { const q = this.notes.shift(); this.hit(q.i, 0.9); if (!this.notes.length) { this.k = 'listen'; setTimeout(() => { if (this.k === 'listen' && g.alive !== false && inside) this.say(this.round === 0 ? 'Now you! Snowball the ice' : 'Now you!'); }, 500); } }
    CHIMES.forEach((c, i) => { const t = this.ringT[i] += dt, k = Math.exp(-t * 1.5), n = this.chimes[i]; n.setRot(Math.sin(t * 11) * 0.07 * k, 0, Math.cos(t * 9) * 0.06 * k + Math.sin(this.t * 0.6 + i) * 0.008); const e = 0.16 + 1.15 * k + (this.k === 'listen' ? 0.06 * Math.sin(this.t * 3 + i) : 0); for (let j = 0; j < 3; j++) n.mat.emissive[j] = c.col[j] * e; });
    const p = 0.5 + 0.5 * Math.sin(this.t * 2.2); this.singer.mat.emissive[0] = 0.12 + p * 0.1; this.singer.mat.emissive[1] = 0.22 + p * 0.16; this.singer.mat.emissive[2] = 0.3 + p * 0.2;
    // out on the ice you can just hear it: a stray note now and then, so people go and look
    this.hum -= dt; if (this.hum <= 0) { this.hum = 3.5 + R() * 5; const m = g.me.m, d = hyp(m.x - 120.8, m.z - 41); if (d < 26 && !inside && !g.newHere && !(g.hockey && g.hockey.on)) g.audio.play('icechime', { pos: [122, 1, 41], vol: 0.3, semi: [0, 2, 4, 7, 9][Math.floor(R() * 5)] }); if (inside && R() < 0.4) g.audio.play('drip', { pos: [CAVE.x0 + R() * 7, 3, 36 + R() * 7], vol: 0.35, pitch: 0.8 + R() * 0.6 }); }
  }
  iceTick(dt, m) {
    const g = this.g; ICICLES.forEach((q, i) => {
      const s = this.ice[i], n = this.bergs[i], H = q.y - TOP_Y; if (!s.down) { s.grow = Math.min(1, s.grow + dt * 0.5); const k = sm(s.grow); n.visible = k > 0.02; n.setPos(q.x, BROW.y0 - H + 0.15 + (1 - k) * H, q.z); n.setScale(k, k, k); n.setRot(0, 0, 0); return; }
      const t = g.now - s.down, f = clamp(t / ICICLE.fall, 0, 1), y0 = BROW.y0 - H + 0.15; n.visible = true; n.setScale(1); n.setPos(q.x, y0 + (TOP_Y - y0) * f * f, q.z);
      if (f >= 1 && !s.col) { s.col = icicleCol(i); g.world.insert(s.col); if (t < 3) { g.audio.play('slam', { pos: [q.x, TOP_Y, q.z], vol: 0.8 }); g.effects.puff(q.x, TOP_Y + 0.3, q.z, 1.3, 34); g.effects.splash && g.effects.splash(q.x, TOP_Y + 0.05, q.z, 1.2); if (hyp(m.x - q.x, m.z - q.z) < 16) g.kick(0.3); s.t = 0; } }
      if (s.col) { s.t = (s.t ?? 9) + dt; n.setRot(Math.sin(s.t * 40) * 0.05 * Math.exp(-s.t * 5), 0, 0); if (hyp(m.x - q.x, m.z - q.z) < q.r + 0.4 && m.y < q.y - 0.4 && m.y > TOP_Y - 1 && s.t < 0.3) { const dx = m.x - q.x, dz = m.z - q.z, l = hyp(dx, dz) || 1; m.vx = dx / l * 6; m.vz = dz / l * 6; } }
    });
  }
  // under Skyglass: something as long as a sleigh, going round and round, gold when the sun catches it
  under(dt) { const F = this.fish; F.a += dt * 0.11; const a = F.a, wob = Math.sin(a * 3.1) * 0.16, x = TARN.x + Math.sin(a) * TARN.hx * (0.5 + wob * 0.5), z = TARN.z + Math.cos(a) * TARN.hz * (0.62 + wob * 0.3), e = 0.02, x2 = TARN.x + Math.sin(a + e) * TARN.hx * (0.5 + Math.sin((a + e) * 3.1) * 0.08), z2 = TARN.z + Math.cos(a + e) * TARN.hz * (0.62 + Math.sin((a + e) * 3.1) * 0.048); this.big.setPos(x, TOP_Y - 0.05, z); this.big.setRot(0, Math.atan2(x2 - x, z2 - z) + Math.sin(this.t * 2.4) * 0.1, 0); this.big.visible = tarnDist(x, z) < 0.8; this.big.maxDist = 70; }
  weather(dt, d) {
    const g = this.g, E = g.effects; if (d > 70) return; const n = g.env && g.env.night || 0;
    // spindrift off the lip, glints down the ice, and by night the lights in the sky get into it
    if (R() < dt * 9) E.soft.add(FALLS.x0 + 0.4, TOP_Y + 0.15, FALLS.z0 + R() * 9, -1.6 - R() * 1.5, 0.3, (R() - 0.5) * 0.6, 2.6, 0.3 + R() * 0.35, [0.97, 0.99, 1], { grav: 1.6, drag: 0.5, grow: 1.2, a: 0.42 });
    if (R() < dt * (5 + n * 9)) { const y = R() * 10, c = n > 0.5 ? [[0.45, 1, 0.75], [0.5, 0.75, 1], [0.85, 0.55, 1]][Math.floor(R() * 3)] : [1, 1, 1]; E.glow.add(118.1 - (y < 1.5 ? 0.7 : 0), y, FALLS.z0 + 0.4 + R() * 8.4, 0, 0, 0, 0.7, 0.13 + R() * 0.12, c, { grav: 0, drag: 0 }); }
  }
  // the room's own light, and the falls' colours after dark
  env(e) {
    if (!this.on || !this.made) return; const g = this.g, L = e.lights, add = (x, y, z, r, c) => { if (!L) return; if (L.count >= 6) L.count = 5; // (the furthest lamp gives way)
       L.pos.set([x, y, z, r], L.count * 4); L.col.set(c, L.count * 3); L.count++; }, m = g.me.m, c0 = g.cam.pos;
    if (c0[1] < 6 && c0[0] > 119 && c0[0] < 139 && c0[2] > 33 && c0[2] < 47) { L.count = 0; let k = 0, col = [0.7, 0.95, 1.05]; CHIMES.forEach((c, i) => { const q = Math.exp(-this.ringT[i] * 1.6); if (q > k) { k = q; col = c.col.map((v, j) => [0.7, 0.95, 1.05][j] * (1 - q) + v * 1.9 * q); } }); add(128.4, 3.6, 39.5, 11, col.map((v) => v * 1.25)); add(121.0, 3, 40, 7, [0.55, 0.85, 1.0]); if (this.open) add(135.4, 2.4, 39.5, 6, [1.0, 0.75, 1.1]); e.snowDensity = c0[0] > 123 ? 0 : e.snowDensity; }
    else if ((e.night || 0) > 0.3 && hyp(c0[0] - 116, c0[2] - 40) < 60) { const k = e.night, t = this.t * 0.25; add(115.5, 4.5, 39 + Math.sin(t) * 3, 15, [0.35 + 0.3 * Math.sin(t * 1.3), 0.95, 0.9 + 0.25 * Math.sin(t * 0.9)].map((v) => v * k * 2.6)); } void m;
  }
  dispose() { const S = this.g.scene; if (S.remove) S.remove(this.root); }
}
void FISH_IDS; void TAU;
