// Santa's sleigh flying over with presents (when it comes, and what falls out of it, is the Room's business:
// shared/sim/Explore.js). Four calves in training pull it, until you've brought the Eight home: then it's their job.
import { Node, Material } from '../engine/scene.js';
import { GB, withQuality } from '../engine/geometry.js';
import { deerWhole } from '../assets/procedural/deer.js';
import { SURF, mixc, blob, latheS, tube } from '../assets/procedural/sculpt.js';
import { DEER, deerKey } from '../../../shared/world/herd.js';

const RED = '#d62f42', GOLD = '#f3bd3a', WOOL = '#fff6ea';

// (solo: without Santa in it, for when it's parked)
export function buildSleigh(solo = false) {
  const g = new GB();
  // the body: a deep scoop, high at the back, curling over at the front (side walls between two curves)
  const top = [[-1.55, 1.75], [-1.2, 1.5], [-0.7, 1.02], [0.2, 0.78], [0.95, 0.86], [1.42, 1.28], [1.5, 1.62]], bot = [[-1.45, 0.72], [-1.2, 0.34], [-0.7, 0.16], [0.2, 0.12], [0.95, 0.2], [1.36, 0.62], [1.5, 1.62]];
  const wall = (x, c) => { for (let i = 0; i < 6; i++) { const [z0, y0] = top[i], [z1, y1] = top[i + 1], [w0, v0] = bot[i], [w1, v1] = bot[i + 1]; for (const f of [0, 1]) { const q = [[x, v0, w0], [x, v1, w1], [x, y1, z1], [x, y0, z0]]; if (f) q.reverse(); g.quad(...q, c, SURF.GLOSS); } } };
  for (const s of [-1, 1]) wall(s * 0.74, mixc(RED, '#ffffff', 0));
  for (let i = 0; i < 6; i++) { const [w0, v0] = bot[i], [w1, v1] = bot[i + 1]; for (const f of [0, 1]) { const q = [[-0.74, v0, w0], [0.74, v0, w0], [0.74, v1, w1], [-0.74, v1, w1]]; if (!f) q.reverse(); g.quad(...q, mixc(RED, '#7d1426', 0.35), SURF.GLOSS); } }
  g.box(0, 0.7, -1.5, 1.5, 1.05, 0.08, RED, { jitter: 0, e: SURF.GLOSS });
  for (const s of [-1, 1]) {
    tube(g, top.map(([z, y]) => [s * 0.74, y, z]), 0.05, { seg: 8, col: GOLD, e: SURF.GLOSS });
    tube(g, [[s * 0.62, -0.22, -1.7], [s * 0.62, -0.24, -0.6], [s * 0.62, -0.24, 0.9], [s * 0.62, -0.1, 1.6], [s * 0.62, 0.3, 1.95], [s * 0.62, 0.66, 1.8], [s * 0.62, 0.62, 1.55]], 0.05, { seg: 8, col: GOLD, e: SURF.GLOSS });
    for (const z of [-1.0, 0.75]) tube(g, [[s * 0.62, -0.24, z], [s * 0.66, 0.25, z * 0.95]], 0.035, { seg: 6, col: GOLD, e: SURF.GLOSS });
  }
  // the sack, full to bursting, and what's sticking out of it
  blob(g, { c: [0, 1.0, -0.75], r: [0.62, 0.78, 0.55], seg: 22, rings: 16, col: (d) => mixc('#8a5a34', '#b98455', 0.5 + d[1] * 0.5), e: SURF.FABRIC, push: (d) => 1 + 0.05 * Math.sin(d[0] * 9 + d[1] * 5) });
  for (const [x, y, z, s, c, r] of [[-0.25, 1.62, -0.7, 0.34, '#3ddc84', 0.4], [0.22, 1.7, -0.85, 0.3, '#3d9bff', -0.3], [0.05, 1.86, -0.6, 0.24, '#b56bff', 0.7]]) { g.pushT(x, y, z, r, 0.1, r * 0.3); g.box(0, 0, 0, s, s, s, c, { jitter: 0 }); g.box(0, -0.005, 0, s + 0.012, s + 0.012, s * 0.2, GOLD, { jitter: 0 }); g.pop(); }
  if (solo) return g;
  // himself, one arm up
  blob(g, { c: [0, 1.1, 0.3], r: [0.44, 0.52, 0.42], seg: 24, rings: 16, col: RED, e: SURF.FABRIC });
  latheS(g, [[0.41, 1.0], [0.45, 0.98], [0.45, 0.88], [0.41, 0.86]], { seg: 24, col: '#2b2430', e: SURF.GLOSS, c: [0, 0, 0.3] });
  blob(g, { c: [0, 1.78, 0.32], r: [0.27, 0.28, 0.27], seg: 22, rings: 16, col: '#f7c9a8', e: SURF.SKIN });
  blob(g, { c: [0, 1.64, 0.45], r: [0.29, 0.3, 0.2], seg: 22, rings: 16, col: WOOL, e: SURF.FUR, push: (d) => 1 + 0.05 * Math.sin(d[0] * 14) * Math.sin(d[1] * 11) });
  blob(g, { c: [0, 1.79, 0.6], r: 0.06, seg: 12, rings: 8, col: '#f0a58c', e: SURF.BASE });
  for (const s of [-1, 1]) blob(g, { c: [s * 0.1, 1.87, 0.55], r: 0.032, seg: 10, rings: 8, col: '#2b2024', e: SURF.GLOSS });
  tube(g, [[0, 1.98, 0.3], [0, 2.2, 0.24], [0.06, 2.36, 0.06], [0.14, 2.34, -0.18]], (t) => 0.25 * (1 - t * 0.78), { seg: 16, col: RED, e: SURF.FABRIC });
  blob(g, { c: [0.15, 2.33, -0.22], r: 0.085, seg: 14, rings: 10, col: WOOL, e: SURF.FUR }); g.torus(0, 1.98, 0.31, 0.25, 0.065, 20, 8, WOOL, { jitter: 0, e: SURF.FUR });
  tube(g, [[0.36, 1.36, 0.3], [0.62, 1.62, 0.36], [0.68, 2.02, 0.42]], 0.12, { seg: 12, col: RED, e: SURF.FABRIC }); blob(g, { c: [0.69, 2.14, 0.43], r: 0.13, seg: 14, rings: 10, col: '#2f6f4a', e: SURF.FABRIC });
  tube(g, [[-0.36, 1.34, 0.3], [-0.42, 1.1, 0.62], [-0.2, 1.12, 0.86]], 0.12, { seg: 12, col: RED, e: SURF.FABRIC }); blob(g, { c: [-0.15, 1.13, 0.94], r: 0.12, seg: 14, rings: 10, col: '#2f6f4a', e: SURF.FABRIC });
  return g;
}

export class SantaSleigh {
  constructor(app) { this.app = app; this.node = new Node(); this.node.visible = false; app.scene.add(this.node); this.t = 0; this.dur = 0; this.team = []; }
  // the Eight if they're all home, or Holly's calves
  crew() { const have = new Set(this.app.profile.data.collected || []), home = DEER.every((d) => have.has(deerKey(d.id))); return home ? DEER.map((d) => d.id) : ['calf', 'calf', 'calf', 'calf']; }
  geo(k, fn) { return this.app.assets.cached('sleigh:' + k, () => withQuality({ bevel: 0, seg: 0.6, detail: 0, jit: 0 }, () => fn().smoothNormals(50))); }
  fly(from, to, dur) {
    this.from = from; this.to = to; this.dur = dur; this.t = 0; this.node.visible = true; for (const q of this.team) this.node.remove(q.n); this.team = []; if (this.reins) { this.node.remove(this.reins); this.reins = null; }
    this.mat ||= new Material({ toon: 0, rim: 1, spec: 0.25, char: 1, castShadow: false });
    if (!this.body) { this.body = new Node(this.geo('body', () => buildSleigh()), this.mat); this.node.add(this.body); }
    this.want = this.crew(); const calf = this.want[0] === 'calf'; this.gap = calf ? 1.75 : 2.35; this.k = calf ? 0.8 : 1;
  }
  update(dt) {
    if (!this.node.visible) return;
    this.t += dt; const u = this.t / this.dur; if (u >= 1) { this.node.visible = false; return; }
    // (harnessed one a frame while they're still a long way off: no hitch)
    const i = this.team.length;
    if (i < this.want.length) { const id = this.want[i], n = new Node(this.geo(id, () => deerWhole(id, true)), this.mat), x = i % 2 ? 0.62 : -0.62, z = 3.0 + Math.floor(i / 2) * this.gap; n.setPos(x, -0.35, z); n.setScale(this.k); this.node.add(n); this.team.push({ n, x, z }); }
    else if (!this.reins) { const g = new GB(), l = this.team[i - 1].z; for (const s of [-1, 1]) tube(g, [[s * 0.18, 1.12, 0.95], [s * 0.34, 0.75, 2.1], [s * 0.62, 0.72 * this.k, 3.4], [s * 0.62, 0.74 * this.k, l + 0.4]], 0.02, { seg: 5, col: '#7a4a2c', e: SURF.BASE }); this.reins = new Node(this.app.renderer.geometry(g.pack()), this.mat); this.node.add(this.reins); }
    this.team.forEach((q, j) => { const p = this.t * 9 - Math.floor(j / 2) * 0.9 - (j % 2) * 0.5; q.n.setPos(q.x, -0.35 + Math.sin(p) * 0.09, q.z); q.n.setRot(Math.cos(p) * 0.11, 0, 0); });
    const f = this.from, t = this.to, x = f[0] + (t[0] - f[0]) * u, z = f[1] + (t[1] - f[1]) * u, y = 42 + Math.sin(this.t * 1.5) * 1.5;
    this.node.setPos(x, y, z); this.node.setRot(Math.sin(this.t * 2) * 0.05, Math.atan2(t[0] - f[0], t[1] - f[1]), 0);
    if (Math.random() < 0.6) this.app.effects.glow.add(x + (Math.random() - 0.5) * 2, y - 0.5, z + (Math.random() - 0.5) * 2, 0, -1, 0, 2.5, 0.35, [1, 0.9, 0.5], { grav: 0.4, drag: 0.5 });
  }
}
