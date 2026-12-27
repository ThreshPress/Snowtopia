// Scene graph: Node (transform + optional geometry/material), instanced meshes, point clouds, camera.
import { m4 } from './math3d.js';

export class Material {
  constructor(o = {}) {
    this.tint = [1, 1, 1]; this.emissive = [0, 0, 0]; this.alpha = 1; this.spec = 0; this.sparkle = 0; this.snow = 0; this.blocks = 0;
    this.unlit = false; this.cull = true; this.transparent = false; this.additive = false; this.depthWrite = true;
    this.castShadow = true; this.receiveShadow = true; this.tex = null; this.toon = 1; this.rim = 1;
    this.glacier = false; // the Whoosh's ice (v0.37): its own shader, needs uv; snow: how scratched it is
    this.ground = false; // snow all over (the terrain): dunes and wind ripples, read in a way that suits ground seen from low down
    this.edge = null; // an edge round the shape: [r, g, b, how] (see uEdge in the shader)
    this.ice = null; // lake and sea ice: [cracks per metre, surface frost, detail (0: no deep layer)], drawn in the shader
    Object.assign(this, o);
  }
  clone(o = {}) { const m = new Material(); Object.assign(m, this, { tint: [...this.tint], emissive: [...this.emissive] }, o); return m; }
}

export const DEFAULT_MAT = new Material();

const FR = m4.create();
export class Node {
  constructor(geo = null, mat = null) {
    this.frame = null;
    this.geo = geo; this.mat = mat || (geo ? DEFAULT_MAT : null);
    this.pos = [0, 0, 0]; this.rot = [0, 0, 0]; this.scale = [1, 1, 1];
    this.children = []; this.parent = null; this.visible = true;
    this.local = m4.create(); this.world = m4.create();
    this.static = false; this.dirty = true; this.name = ''; this.cull = true; this.order = 0;
    this.was = [NaN, 0, 0, 0, 0, 0, 1, 1, 1]; this.wv = 0; this.moved = -99; // (where it was last worked out for; how often that's changed; the frame it last did)
    this.fixed = false; // (built into the ground, nothing hanging off it: not even looked at)
    this.live = false; // worked out even while hidden (something asks where its hand is)
  }
  add(...cs) { for (const c of cs) { if (c.parent) c.parent.remove(c); c.parent = this; this.children.push(c); } return this; }
  remove(c) { const i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1); c.parent = null; return this; }
  setPos(x, y, z) { this.pos[0] = x; this.pos[1] = y; this.pos[2] = z; this.dirty = true; return this; }
  setRot(x, y, z) { this.rot[0] = x; this.rot[1] = y; this.rot[2] = z; this.dirty = true; return this; }
  setScale(x, y = x, z = x) { this.scale[0] = x; this.scale[1] = y; this.scale[2] = z; this.dirty = true; return this; }
  find(name) { if (this.name === name) return this; for (const c of this.children) { const f = c.find(name); if (f) return f; } return null; }
  // Has anything about its place changed since last time? (Most of the world never moves: this is all it costs.)
  changed() {
    const w = this.was, p = this.pos, r = this.rot, s = this.scale;
    if (w[0] === p[0] && w[1] === p[1] && w[2] === p[2] && w[3] === r[0] && w[4] === r[1] && w[5] === r[2] && w[6] === s[0] && w[7] === s[1] && w[8] === s[2]) return !!this.frame;
    w[0] = p[0]; w[1] = p[1]; w[2] = p[2]; w[3] = r[0]; w[4] = r[1]; w[5] = r[2]; w[6] = s[0]; w[7] = s[1]; w[8] = s[2]; return true;
  }
  updateWorld(parent, force, now) {
    if (this.fixed && !force && !this.dirty) return;
    if (!this.visible && !this.live && now !== undefined) { if (force) this.dirty = true; return; } // (hidden: caught up with when it's shown)
    if (this.changed() || this.dirty || force) {
      // (frame: a whole placement of its own, any way up, that rot and scale go on top of: sliding through a loop)
      if (this.frame) { m4.compose(FR, 0, 0, 0, this.rot[0], this.rot[1], this.rot[2], this.scale[0], this.scale[1], this.scale[2]); m4.mul(this.local, this.frame, FR); }
      else m4.compose(this.local, this.pos[0], this.pos[1], this.pos[2], this.rot[0], this.rot[1], this.rot[2], this.scale[0], this.scale[1], this.scale[2]);
      if (parent) m4.mul(this.world, parent, this.local); else m4.copy(this.world, this.local);
      if (this.wv++ && now !== undefined) this.moved = now;
      force = true; this.dirty = false;
    } else force = false;
    const ch = this.children; for (let i = 0; i < ch.length; i++) ch[i].updateWorld(this.world, force, now);
  }
  worldPos(out = [0, 0, 0]) { out[0] = this.world[12]; out[1] = this.world[13]; out[2] = this.world[14]; return out; }
}

// Many copies of one geometry. Each instance: mat4 + rgba (rgb tint, a = emissive code).
export class Instanced extends Node {
  constructor(geo, mat, max) {
    super(geo, mat);
    this.max = max; this.count = 0; this.data = new Float32Array(max * 20); this.needsUpload = true; this.instanced = true; this.cull = false;
    this.ball = null; this.ivao = null; this.pvao = null; // (ball: { c, r } round every copy, for ones that stay put: then it's only drawn when in view)
  }
  set(i, m, r = 1, g = 1, b = 1, e = 0) {
    const o = i * 20; this.data.set(m, o); this.data[o + 16] = r; this.data[o + 17] = g; this.data[o + 18] = b; this.data[o + 19] = e; this.needsUpload = true;
  }
}

// Point sprites (particles). Per point: xyz, size, rgba.
export class Points extends Node {
  constructor(max, o = {}) {
    super(null, null);
    this.max = max; this.count = 0; this.points = true; this.data = new Float32Array(max * 8); this.needsUpload = true;
    this.additive = !!o.additive; this.snow = !!o.snow; this.cull = false; this.order = o.order || 0; this.vao = null;
  }
  setPoint(i, x, y, z, s, r, g, b, a) { const o = i * 8; const d = this.data; d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = s; d[o + 4] = r; d[o + 5] = g; d[o + 6] = b; d[o + 7] = a; }
}

export class Camera {
  constructor() {
    this.pos = [0, 5, 10]; this.target = [0, 0, 0]; this.fov = 60 * Math.PI / 180; this.near = 0.22; this.far = 1500; // (near 0.22, not 0.15: 45% finer depth, less fighting far off; v0.19) this.aspect = 1;
    this.view = m4.create(); this.proj = m4.create(); this.vp = m4.create(); this.inv = m4.create(); this.planes = new Float32Array(24);
  }
  update() {
    if (this.up) m4.lookAt(this.view, ...this.pos, ...this.target, ...this.up); // (any way up: in the Whoosh)
    else if (this.roll) { // (leaning into a bend: the up of the view tips towards the right)
      const dx = this.target[0] - this.pos[0], dz = this.target[2] - this.pos[2], l = Math.hypot(dx, dz) || 1, s = Math.sin(this.roll), c = Math.cos(this.roll);
      m4.lookAt(this.view, ...this.pos, ...this.target, (-dz / l) * s, c, (dx / l) * s);
    } else m4.lookAt(this.view, ...this.pos, ...this.target);
    m4.perspective(this.proj, this.fov, this.aspect, this.near, this.far);
    m4.mul(this.vp, this.proj, this.view);
    m4.invert(this.inv, this.vp);
    extractPlanes(this.vp, this.planes);
  }
  // world -> screen (pixels). Returns null if behind camera.
  project(x, y, z, w, h, out = [0, 0, 0]) {
    const m = this.vp;
    const cx = m[0] * x + m[4] * y + m[8] * z + m[12], cy = m[1] * x + m[5] * y + m[9] * z + m[13], cw = m[3] * x + m[7] * y + m[11] * z + m[15];
    if (cw < 0.05) return null;
    out[0] = (cx / cw * 0.5 + 0.5) * w; out[1] = (1 - (cy / cw * 0.5 + 0.5)) * h; out[2] = cw;
    return out;
  }
}

export function extractPlanes(m, p) {
  const rows = [[m[3] + m[0], m[7] + m[4], m[11] + m[8], m[15] + m[12]], [m[3] - m[0], m[7] - m[4], m[11] - m[8], m[15] - m[12]],
    [m[3] + m[1], m[7] + m[5], m[11] + m[9], m[15] + m[13]], [m[3] - m[1], m[7] - m[5], m[11] - m[9], m[15] - m[13]],
    [m[3] + m[2], m[7] + m[6], m[11] + m[10], m[15] + m[14]], [m[3] - m[2], m[7] - m[6], m[11] - m[10], m[15] - m[14]]];
  rows.forEach((r, i) => { const l = Math.hypot(r[0], r[1], r[2]); p[i * 4] = r[0] / l; p[i * 4 + 1] = r[1] / l; p[i * 4 + 2] = r[2] / l; p[i * 4 + 3] = r[3] / l; });
  return p;
}

export function sphereVisible(p, x, y, z, r) {
  for (let i = 0; i < 6; i++) if (p[i * 4] * x + p[i * 4 + 1] * y + p[i * 4 + 2] * z + p[i * 4 + 3] < -r) return false;
  return true;
}
