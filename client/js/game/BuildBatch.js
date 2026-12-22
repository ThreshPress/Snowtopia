// Everything anyone has built, drawn in one go per kind of piece (v0.28: forts last now, so there can be a lot of
// them). Each piece keeps its own node as a plain transform (it still pops in and wobbles); this copies the
// transforms into instanced meshes, and only when something actually changed.
import { Instanced } from '../engine/scene.js';
import { m4 } from '../engine/math3d.js';
import { KEEP } from '../../../shared/sim/Keep.js';

export class BuildBatch {
  constructor(game, geoOf) { this.g = game; this.geoOf = geoOf; this.sets = {}; this.dirty = true; this.m = m4.create(); }
  update(ents) {
    let any = false; for (const r of ents.values()) if (r.e.k === 'build' && r.node.dirty) { any = true; r.node.dirty = false; }
    if (!any && !this.dirty) return;
    this.dirty = false; for (const s of Object.values(this.sets)) s.count = 0;
    for (const r of ents.values()) {
      if (r.e.k !== 'build') continue;
      const key = r.e.p + (r.e.g ? ':g' : ''), n = r.node; let s = this.sets[key];
      if (!s) { s = this.sets[key] = new Instanced(this.geoOf(r.e.p, !!r.e.g), this.g.mats.flat, KEEP.max * 2); this.g.scene.add(s); }
      if (s.count >= s.max) continue;
      m4.compose(this.m, n.pos[0], n.pos[1], n.pos[2], n.rot[0], n.rot[1], n.rot[2], n.scale[0], n.scale[1], n.scale[2]); s.set(s.count++, this.m);
    }
    for (const s of Object.values(this.sets)) { s.visible = s.count > 0; s.needsUpload = true; }
  }
  dispose() { for (const s of Object.values(this.sets)) this.g.scene.remove(s); this.sets = {}; }
}
