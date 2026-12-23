// Maple the moose (v0.33), harnessed to her log sled at the lumber camp: she breathes, flicks an ear, has a chew, and
// turns her great head to watch you go by. (How she's built: assets/procedural/moose.js.)
import { Node, Material } from '../engine/scene.js';
import { withQuality } from '../engine/geometry.js';
import { mooseBody, mooseHead, mooseEar, NECK, EAR } from '../assets/procedural/moose.js';
import { slope } from '../assets/procedural/settle.js';
import { Spring } from './anim.js';
import { getLayout } from '../../../shared/world/layout.js';
import { getTerrain } from '../../../shared/world/terrain.js';

const Q = [{ seg: 1.5, detail: 1, minR: 0.2, jit: 0 }, { seg: 0.7, detail: 0, cap: 1, minR: 0.2, jit: 0 }], clamp = (v, a, b) => Math.max(a, Math.min(b, v)), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export class Maple {
  constructor(game, p) {
    this.g = game; this.p = p; this.t = Math.random() * 9; this.lod = -1; this.root = new Node(); this.root.setPos(p.x, p.y, p.z); this.root.setRot(0, p.rot, 0); this.root.visible = false; game.scene.add(this.root);
    // the hillside she's standing on: how much higher or lower each hoof is, and the bar of the sled behind her
    const T = getTerrain(), c = Math.cos(p.rot), s = Math.sin(p.rot), at = (x, z) => [p.x + x * c + z * s, p.z - x * s + z * c]; this.foot = (x, z) => T.heightAt(...at(x, z)) - p.y;
    const sl = getLayout().props.find((q) => q.id === 'mapleSled'), b = at(0, -1.52), [ax, az] = sl ? slope(sl, T) : [0, 0]; this.hitch = sl ? sl.y + (b[0] - sl.x) * ax + (b[1] - sl.z) * az - p.y : 0;
    this.yaw = new Spring(26, 0.95); this.pit = new Spring(26, 0.95); this.flick = [new Spring(120, 0.35), new Spring(120, 0.35)]; this.next = 2; this.chew = 0; this.look = [0, 0];
  }
  build(l) {
    if (this.lod === l) return; this.lod = l; const A = this.g.assets, mk = (k, f) => A.cached('maple:' + k + l, () => withQuality(Q[l], () => f().smoothNormals(70)));
    if (!this.body) { const M = new Material({ toon: 0, rim: 1, spec: 0.12, char: 1 }); this.body = new Node(null, M); this.head = new Node(null, M); this.ears = [-1, 1].map((s) => { const n = new Node(null, M); n.setPos(s * EAR[0], EAR[1], EAR[2]); this.head.add(n); return n; }); this.head.setPos(...NECK); this.body.add(this.head); this.root.add(this.body); }
    this.body.geo = mk('body', () => mooseBody(this.foot, this.hitch)); this.head.geo = mk('head', mooseHead); this.ears.forEach((n, i) => { n.geo = mk('ear' + i, () => mooseEar(i ? 1 : -1)); });
  }
  update(dt, x, y, z) {
    const p = this.p, dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz), on = d < 75 && Math.abs(y - p.y) < 60; this.root.visible = on; if (!on) return;
    const c = this.g.cam.pos, cd = Math.hypot(c[0] - p.x, c[1] - p.y - 1.5, c[2] - p.z); this.build(this.lod === 0 ? (cd > 24 ? 1 : 0) : cd < 20 ? 0 : 1);
    const t = (this.t += dt); this.next -= dt; this.chew = Math.max(0, this.chew - dt);
    if (this.next <= 0) { this.next = 2.5 + Math.random() * 4; const r = Math.random(); if (r < 0.55) this.flick[r < 0.27 ? 0 : 1].v += 9; else if (r < 0.8) this.chew = 2.4; else this.look = [(Math.random() - 0.5) * 1.1, (Math.random() - 0.3) * 0.25]; }
    // whoever's near and in front of her has her attention
    const a = wrap(Math.atan2(dx, dz) - p.rot), near = d < 13 && Math.abs(a) < 2.1, ty = near ? clamp(a, -0.8, 0.8) : this.look[0], tp = near ? clamp(0.16 - (y + 1 - p.y - 1.9) / Math.max(2.5, d) * 0.7, -0.15, 0.5) : this.look[1];
    this.yaw.step(ty, dt); this.pit.step(tp, dt); const br = Math.sin(t * 1.5) * 0.012, ch = this.chew > 0 ? Math.sin(t * 9) * 0.025 : 0;
    this.body.setScale(1 + br * 0.6, 1 + br * 0.4, 1); this.head.setRot(this.pit.x + br + ch, this.yaw.x, -this.yaw.x * 0.14 + ch * 0.6);
    this.ears.forEach((n, i) => { const s = i ? 1 : -1, f = this.flick[i]; f.step(0, dt); n.setRot(0.1, s * (0.25 + f.x), s * (0.35 + f.x * 0.4)); });
  }
}
