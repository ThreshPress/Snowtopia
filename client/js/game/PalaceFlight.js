// The ride to the Frost Palace (v0.34): Santa's sleigh, the Eight, and Pip doing loops round everybody, over the last
// of the sea with the palace getting bigger and bigger under the northern lights. Ten seconds, three camera shots, a
// tap skips it; none of it with Reduce motion on. The Room has already put you on the palace steps (and nobody can
// touch you for a bit): this only plays over the top of that.
import { Node, Material } from '../engine/scene.js';
import { withQuality, GB } from '../engine/geometry.js';
import { SURF, tube } from '../assets/procedural/sculpt.js';
import { deerWhole } from '../assets/procedural/deer.js';
import { DEER } from '../../../shared/world/herd.js';
import { buildSleigh } from './SantaSleigh.js';
import { smooth } from './anim.js';

const R = Math.random, mix = (a, b, k) => a + (b - a) * k, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// where the sleigh is, and when (the palace's own coordinates)
const WAY = [[0, -74, 36, -236], [1.9, -54, 41, -168], [3.8, -22, 38, -106], [5.6, 14, 30, -66], [7.2, 6, 19, -40], [8.8, -5.4, 8, -19], [10.4, -6.4, 2.6, -8]];
const DUR = 10.2, CUT1 = 3.5, CUT2 = 6.7;
export function sleighAt(t) {
  let i = 0; while (i < WAY.length - 2 && t > WAY[i + 1][0]) i++; const a = WAY[i], b = WAY[i + 1], p = WAY[i - 1] || a, q = WAY[i + 2] || b, h = b[0] - a[0], u = clamp((t - a[0]) / h, 0, 1), u2 = u * u, u3 = u2 * u, o = [0, 0, 0], d = [0, 0, 0];
  for (let k = 1; k < 4; k++) {
    const m0 = ((b[k] - p[k]) / (b[0] - p[0] || 1)) * h, m1 = ((q[k] - a[k]) / (q[0] - a[0] || 1)) * h;
    o[k - 1] = (2 * u3 - 3 * u2 + 1) * a[k] + (u3 - 2 * u2 + u) * m0 + (3 * u2 - 2 * u3) * b[k] + (u3 - u2) * m1; d[k - 1] = (6 * u2 - 6 * u) * a[k] + (3 * u2 - 4 * u + 1) * m0 + (6 * u - 6 * u2) * b[k] + (3 * u2 - 2 * u) * m1;
  }
  const l = Math.hypot(...d) || 1; return { p: o, d: d.map((v) => v / l) };
}

export class PalaceFlight {
  constructor(game) { this.g = game; this.on = false; this.t = 0; this.mat = new Material({ toon: 0, rim: 1.1, spec: 0.25, char: 1, castShadow: false, emissive: [0.085, 0.08, 0.095] }); this.crew = [...DEER.map((d) => d.id), 'pip']; }
  geo(k, fn) { return this.g.app.assets.cached('sleigh:' + k, () => withQuality({ bevel: 0, seg: 0.6, detail: 0, jit: 0 }, () => fn().smoothNormals(50))); }
  // one model a go, while you're walking up to the sleigh, so nothing has to be made as you take off
  warm(dt) { this.wt = (this.wt || 0) - dt; if (this.wt > 0) return; this.wt = 0.25; const i = this.wi || 0; if (i > this.crew.length) return; if (i === 0) this.geo('body', () => buildSleigh()); else this.geo(this.crew[i - 1], () => deerWhole(this.crew[i - 1], true)); this.wi = i + 1; }
  start(D) {
    if (this.on) return; const g = this.g; this.D = D; this.t = 0; this.on = true; this.done = false;
    const n = this.node = new Node(); g.scene.add(n); this.seatN = new Node(); this.body = new Node(this.geo('body', () => buildSleigh()), this.mat); n.add(this.body);
    this.team = this.crew.slice(0, 8).map((id, i) => { const q = new Node(this.geo(id, () => deerWhole(id, true)), this.mat), x = i % 2 ? 0.66 : -0.66, z = 3.0 + Math.floor(i / 2) * 2.35; q.setPos(x, -0.35, z); n.add(q); return { q, x, z }; });
    const r = new GB(); for (const s of [-1, 1]) tube(r, [[s * 0.18, 1.12, 0.95], [s * 0.34, 0.75, 2.1], [s * 0.66, 0.72, 3.4], [s * 0.66, 0.74, 10.4]], 0.02, { seg: 5, col: '#7a4a2c', e: SURF.BASE }); this.reins = new Node(g.r.geometry(r.pack()), this.mat); n.add(this.reins);
    this.pip = new Node(this.geo('pip', () => deerWhole('pip', true)), this.mat); g.scene.add(this.pip);
    g.cine = { fly: this, t: 0, dur: 99 }; g.app.input.uiOpen = true; g.app.input.unlock && g.app.input.unlock();
    this.card = g.ui.flightCard ? g.ui.flightCard(D.name, 'As far north as north goes', DUR * 1000) : null;
    g.audio.play('sleigh', { vol: 0.9 }); g.audio.play('gust', { vol: 0.5 });
    this.skip = () => { if (this.t > 0.5) this.end(); }; setTimeout(() => this.on && addEventListener('pointerdown', this.skip, { once: true }), 600); this.key = (e) => { if (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter') this.skip(); }; addEventListener('keydown', this.key);
  }
  end(now) {
    if (this.done) return; this.done = true; const g = this.g; removeEventListener('pointerdown', this.skip); removeEventListener('keydown', this.key);
    const f = () => { if (!this.on) return; this.on = false; g.scene.remove(this.node); g.scene.remove(this.pip); g.cine = null; g.app.input.uiOpen = !!g.ui.modalEl; if (this.card) this.card.remove(); document.body.classList.remove('cine'); if (now) return; g.ui.irisIn(); g.audio.play('thump', { vol: 0.8 }); g.audio.play('jingle', { vol: 0.8 }); if (g.me && g.me.m) { const s = this.D.props.find((q) => q.k === 'sleigh'), o = this.D.origin; g.effects.puff(o[0] + s.x, o[1] + 0.2, o[2] + s.z, 2.4, 40); } g.delve.landed(); };
    if (now) f(); else g.ui.irisOut(f);
  }
  dispose() { if (this.on) { this.done = false; this.end(true); } }
  update(dt) {
    if (!this.on) return; const g = this.g, E = g.effects, D = this.D; this.t += dt; const t = this.t;
    if (!g.me || !g.me.m || !g.delve.inside(D)) { this.done = false; this.end(true); return; }
    const S = sleighAt(t), S2 = sleighAt(t + 0.35), o = D.origin, p = this.p = [S.p[0] + o[0], S.p[1] + o[1] + Math.sin(t * 1.9) * 0.35, S.p[2] + o[2]], yaw = this.yaw = Math.atan2(S.d[0], S.d[2]), pitch = -Math.asin(clamp(S.d[1], -1, 1)) * 0.8, y2 = Math.atan2(S2.d[0], S2.d[2]), roll = clamp(Math.atan2(Math.sin(yaw - y2), Math.cos(yaw - y2)) * 1.6, -0.45, 0.45);
    this.d = S.d; this.node.setPos(...p); this.node.setRot(pitch + Math.sin(t * 2.2) * 0.02, yaw, roll);
    this.team.forEach((q, j) => { const a = t * 9.5 - Math.floor(j / 2) * 0.9 - (j % 2) * 0.5; q.q.setPos(q.x, -0.35 + Math.sin(a) * 0.1, q.z); q.q.setRot(Math.cos(a) * 0.12, 0, 0); });
    // Pip: a big corkscrew round the whole team, now and then upside down
    const a = t * 1.7, c = Math.cos(yaw), s = Math.sin(yaw), lx = Math.sin(a) * 3.6, ly = 1.4 + Math.cos(a) * 2.2, lz = 5.5 + Math.sin(t * 0.8) * 4.5; this.pip.setPos(p[0] + lx * c + lz * s, p[1] + ly, p[2] - lx * s + lz * c); this.pip.setRot(Math.sin(t * 9.5) * 0.12, yaw + Math.cos(a) * 0.35, a % 6.2832 > 4.4 ? ((a % 6.2832) - 4.4) * 3.336 : Math.cos(a) * -0.4);
    for (let i = 0; i < 3; i++) { const z = R() * 13 - 2, x = (R() - 0.5) * 2; E.glow.add(p[0] + x * c + z * s, p[1] - 0.4, p[2] - x * s + z * c, -S.d[0] * 3 + (R() - 0.5), -0.8, -S.d[2] * 3 + (R() - 0.5), 1.7, 0.16 + R() * 0.12, R() < 0.7 ? [1, 0.88, 0.5] : [0.75, 0.92, 1], { grav: 0.5, drag: 0.6 }); }
    if (R() < dt * 2.2) g.audio.play('tink', { vol: 0.35, pitch: 1.5 + R() * 0.5 });
    if (t >= DUR - 0.27) this.end();
  }
  // where you're sitting: up on the sack of presents, with the best view of anybody
  seat() { const S = this.node, m = S.world, x = 0, y = 1.5, z = -0.72; return [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]]; }
  // three shots: chasing it with the palace ahead, in front looking back at everybody's faces, and from the steps as
  // it comes down
  camera(dt, cam) {
    if (!this.p) return; const t = this.t, p = this.p, d = this.d, l = Math.hypot(d[0], d[2]) || 1, f = [d[0] / l, d[2] / l], s = [f[1], -f[0]], o = this.D.origin; let pos, tgt, fov = 62;
    if (t < CUT1) { const k = smooth(t / CUT1), b = mix(15, 9.5, k), sd = mix(-9, -5.5, k); pos = [p[0] - f[0] * b + s[0] * sd, p[1] + mix(5.5, 3.4, k), p[2] - f[1] * b + s[1] * sd]; const q = [p[0] + f[0] * 5, p[1] + 1, p[2] + f[1] * 5], w = [o[0], o[1] + 22, o[2] + 30]; tgt = [0, 1, 2].map((i) => mix(q[i], w[i], 0.18 + 0.1 * k)); }
    else if (t < CUT2) { const k = (t - CUT1) / (CUT2 - CUT1), b = mix(18, 5.4, smooth(k)), sd = mix(5.5, 2.5, k); pos = [p[0] + f[0] * b + s[0] * sd, p[1] + mix(0.4, 2.5, k), p[2] + f[1] * b + s[1] * sd]; tgt = [p[0] + f[0] * mix(4, 0, k), p[1] + 1.5, p[2] + f[1] * mix(4, 0, k)]; fov = 58; }
    else { const k = smooth((t - CUT2) / (DUR - CUT2)); pos = [o[0] + mix(3.2, 1.2, k), o[1] + mix(4.4, 3.4, k), o[2] + mix(17.5, 14, k)]; tgt = [p[0], p[1] + 1, p[2]]; fov = mix(56, 50, k); }
    cam.pos.splice(0, 3, ...pos); cam.target.splice(0, 3, ...tgt); cam.fov = (fov * Math.PI) / 180; this.g.env.shadowCenter = p;
  }
}
