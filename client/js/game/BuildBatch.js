// Everything anyone has built, drawn in one go per kind of shape (v0.28: forts last now, so there can be a lot of
// them). Each piece keeps its own node as a plain transform (it still pops in and wobbles); this copies the
// transforms into instanced meshes, and only when something actually changed. Steps, bridges and bouncers (v0.38) are
// several shapes each (SnowParts.js), popping in one after another; the see-through preview uses the same sets.
import { Instanced } from '../engine/scene.js';
import { m4 } from '../engine/math3d.js';
import { KEEP } from '../../../shared/sim/Keep.js';
import { smartParts, partGeo } from './SnowParts.js';
import { bridgeLeg } from '../../../shared/sim/smart.js';

const POP = 0.2, back = (k) => { const c = 1.9, q = k - 1; return 1 + (c + 1) * q * q * q + c * q * q; };
// sets of instanced shapes, filled afresh each time something changes
class Sets {
  constructor(g, mat, geoOf, max, order) { this.g = g; this.mat = mat; this.geoOf = geoOf; this.max = max; this.order = order; this.sets = {}; this.m = m4.create(); }
  begin() { for (const s of Object.values(this.sets)) s.count = 0; }
  put(key, x, y, z, r, sx, sy, sz, tint = 1) {
    let s = this.sets[key]; if (!s) { s = this.sets[key] = new Instanced(this.geoOf(key), this.mat, this.max(key)); if (this.order) s.order = this.order; this.g.scene.add(s); }
    if (s.count >= s.max) { // (more than there's room for: a bigger set, with what's in the old one)
      const big = new Instanced(s.geo, s.mat, s.max * 2); big.data.set(s.data); big.count = s.count; if (this.order) big.order = this.order; this.g.scene.remove(s); this.g.scene.add(big); s = this.sets[key] = big;
    }
    m4.compose(this.m, x, y, z, 0, r, 0, sx, sy, sz); s.set(s.count++, this.m, tint, tint, tint * (tint < 1 ? 1.06 : 1));
  }
  end() { for (const s of Object.values(this.sets)) { s.visible = s.count > 0; s.needsUpload = true; } }
  dispose() { for (const s of Object.values(this.sets)) this.g.scene.remove(s); this.sets = {}; }
}
const PART = /^(cap|core|flag|slab|under|post|leg|knob|drift|drum|skin)$/, LONG = { core: 1, under: 1, leg: 1 }; // (LONG: stretched down as far as they have to go)

export class BuildBatch {
  constructor(game, geoOf) {
    this.g = game; this.dirty = true; const geo = (key) => (PART.test(key) ? partGeo(game.assets, key) : geoOf(key.replace(':g', ''), key.endsWith(':g')));
    this.all = new Sets(game, game.mats.flat, geo, (key) => (key === 'cap' || key === 'core' ? 900 : key === 'slab' || key === 'under' ? 500 : KEEP.max * 2));
    this.ghost = new Sets(game, game.ghostMat, geo, () => 80, 2);
  }
  get sets() { return this.all.sets; }
  partsOf(e, k = e.p) { return smartParts(k, e.x, e.y, e.z, e.r || 0, e.a | 0, e.b | 0, k === 'bridge' ? bridgeLeg(this.g.world, e.x, e.y, e.z, e.r || 0, e.a | 0, e.b | 0) : null); }
  update(ents) {
    let any = false; for (const r of ents.values()) if (r.e.k === 'build' && (r.node.dirty || r.popping)) { any = true; r.node.dirty = false; }
    if (!any && !this.dirty) return;
    this.dirty = false; const S = this.all; S.begin();
    for (const r of ents.values()) {
      if (r.e.k !== 'build') continue; const n = r.node;
      if (!r.parts) { S.put(r.e.p + (r.e.g ? ':g' : ''), n.pos[0], n.pos[1], n.pos[2], n.rot[1], n.scale[0], n.scale[1], n.scale[2]); continue; }
      const ox = n.pos[0] - r.e.x, oz = n.pos[2] - r.e.z, tint = r.worn ? 0.84 : 1; let busy = false;
      for (const p of r.parts) {
        const k = (r.t - p[6]) / POP; if (k <= 0) { busy = true; continue; } if (k < 1) busy = true; const s = k >= 1 ? 1 : Math.max(0.05, back(k)), sq = p[0] === 'skin' && r.boing > 0 ? 1 - r.boing * 2 : 1;
        S.put(p[0], p[1] + ox, p[2] - (1 - s) * 0.35, p[3] + oz, p[4], s, (LONG[p[0]] ? p[5] : 1) * (s > 1 ? 1 : s) * sq, s, tint);
      }
      r.popping = busy || r.boing > 0;
    }
    S.end();
  }
  // the preview: whatever `list` says, see-through ([{ parts }] for the ones that size themselves, or [{ k, x, y, z, r, ground }])
  preview(list) {
    const S = this.ghost; S.begin();
    for (const q of list || []) if (q.parts) { for (const p of q.parts) S.put(p[0], p[1], p[2], p[3], p[4], 1, LONG[p[0]] ? p[5] : 1, 1); } else S.put(q.k + (q.ground === false ? '' : ':g'), q.x, q.y, q.z, q.r || 0, 1, 1, 1);
    S.end();
  }
  dispose() { this.all.dispose(); this.ghost.dispose(); }
}
