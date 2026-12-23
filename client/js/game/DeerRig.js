// How a reindeer moves (v0.32). One DeerRig is a body, neck, head and ears as nodes; everybody's legs are drawn
// together (HerdLegs: two instanced draws however many reindeer there are). Feet stay put on the ground: a planted
// hoof sweeps back at exactly the walking speed while the others swing through, from an amble up to a gallop.
import { Node, Material, Instanced } from '../engine/scene.js';
import { withQuality } from '../engine/geometry.js';
import { m4 } from '../engine/math3d.js';
import { LOOKS, JOINT, PIVOT, deerBody, deerNeck, deerHead, deerEar, deerThigh, deerShin, deerFar } from '../assets/procedural/deer.js';
import { rgb } from '../assets/procedural/sculpt.js';
import { CHAR_Q } from './CharacterView.js';
import { Spring, smooth, envelope } from './anim.js';

const R = Math.random, TAU = Math.PI * 2, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, t) => a + (b - a) * t, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
// (up close: the same smoothness as the rest of the cast, a touch lighter, since there can be nine of them)
const Q_NEAR = { ...CHAR_Q, seg: 1.45 };
const Q_FAR = { ...CHAR_Q, seg: 0.85, detail: 0 };
let MAT = null, MATIN = null, BUILDS = 1; // (BUILDS: close-up pieces that may still be made this frame)
export const deerMat = () => (MAT ||= new Material({ toon: 0, rim: 1.0, spec: 0.12, char: 1 }));
const inMat = () => (MATIN ||= new Material({ toon: 0, rim: 1.0, spec: 0.12, char: 1, castShadow: false })); // (in a stall, in the shade already)
const geo = (assets, key, q, fn) => assets.cached('deer:' + key + (q === Q_NEAR ? '' : ':lo'), () => withQuality(q, () => fn().smoothNormals(70)));

export class HerdLegs {
  constructor(game, max = 12) {
    const a = game.assets; this.n = 0; this.max = max * 4;
    this.thigh = new Instanced(geo(a, 'thigh', Q_FAR, deerThigh), deerMat(), this.max); this.shin = new Instanced(geo(a, 'shin', Q_FAR, deerShin), deerMat(), this.max);
    this.thighHi = new Instanced(geo(a, 'thigh', Q_NEAR, deerThigh), deerMat(), 16); this.shinHi = new Instanced(geo(a, 'shin', Q_NEAR, deerShin), deerMat(), 16);
    this.thighIn = new Instanced(this.thigh.geo, inMat(), 32); this.shinIn = new Instanced(this.shin.geo, inMat(), 32);
    this.all = [this.thigh, this.shin, this.thighHi, this.shinHi, this.thighIn, this.shinIn]; game.scene.add(...this.all); this.scene = game.scene;
  }
  begin() { for (const n of this.all) n.count = 0; BUILDS = 1; }
  put(hi, a, b, c, inside) { let T = this.thighHi, S = this.shinHi; if (!hi || T.count >= 16) { T = inside ? this.thighIn : this.thigh; S = inside ? this.shinIn : this.shin; } if (T.count >= T.max) return; T.set(T.count++, a, c[0], c[1], c[2]); S.set(S.count++, b, c[0], c[1], c[2]); }
  end() { for (const n of this.all) n.visible = n.count > 0; }
  dispose() { for (const n of this.all) this.scene.remove(n); }
}

// which part of the stride each leg is in: front left, front right, back left, back right
const WALK = [0, 0.5, 0.75, 0.25], TROT = [0, 0.5, 0.5, 0], GALLOP = [0.02, 0.14, 0.52, 0.64];

export class DeerRig {
  constructor(game, id) {
    const K = this.K = LOOKS[id], a = game.assets; this.id = id; this.g = game; this.size = K.size; this.tint = rgb(K.fur);
    // the pieces, plain (far off, and always on Low) and close-up. A close-up set takes a while to make, so its pieces
    // are made one a frame while the reindeer's still a little way off (ready), and swapped in once they're all there.
    this.plan = (k) => { const q = k === 'hi' ? Q_NEAR : Q_FAR, P = (n, f) => [n, () => geo(a, id + ':' + n, q, f)], open = P('open', () => deerHead(id, 'open')); return [P('body', () => deerBody(id)), P('neck', () => deerNeck(id)), open, k === 'lo' ? ['shut', open[1]] : P('shut', () => deerHead(id, 'shut')), k === 'lo' ? ['glad', open[1]] : P('glad', () => deerHead(id, 'glad')), P('earL', () => deerEar(id, -1)), P('earR', () => deerEar(id, 1))]; };
    this.sets = { lo: Object.fromEntries(this.plan('lo').map(([n, f]) => [n, f()])) }; this.todo = null;
    const G = this.sets.lo, M = deerMat();
    this.root = new Node(); this.body = new Node(G.body, M); this.neck = new Node(G.neck, M); this.head = new Node(G.open, M); this.earL = new Node(G.earL, M); this.earR = new Node(G.earR, M);
    this.root.add(this.body); this.body.add(this.neck); this.neck.add(this.head); this.head.add(this.earL, this.earR);
    this.neck.setPos(JOINT.neck[0], JOINT.neck[1] - PIVOT, JOINT.neck[2]); this.head.setPos(...JOINT.head);
    const e = JOINT.ear, hk = (K.head || 1.12); this.earL.setPos(-e[0] * hk, e[1] * hk, e[2] * hk); this.earR.setPos(e[0] * hk, e[1] * hk, e[2] * hk);
    this.lod = 'lo'; this.t = R() * 10; this.ph = R(); this.fl = 0; this.blink = 2 + R() * 3; this.look = [0, 0]; this.pose = {}; this.flop = new Spring(46, 0.28); this.nod = new Spring(90, 0.5); this.sq = new Spring(170, 0.45);
    this.leg = [0, 0, 0, 0].map(() => [0, 0]); this.m = [m4.create(), m4.create(), m4.create(), m4.create()]; this.mood = 'open'; this.x = this.y = this.z = 0; this.yaw = 0; this.kick = 0;
    this.act = null; this.actT = 0; this.last = null;
  }
  // a one-off: 'rear', 'stomp', 'shake', 'cheer', 'bow', 'nibble' (seconds)
  play(act, sec) { this.act = act; this.actT = 0; this.actL = sec || { rear: 1.5, stomp: 1.1, shake: 0.9, cheer: 2.2, bow: 1.8, nibble: 2.6 }[act] || 1.5; }
  ready() {
    if (this.sets.hi) return true; if (BUILDS <= 0) return false;
    if (!this.todo) { this.todo = this.plan('hi'); this.part = {}; }
    const [n, f] = this.todo.shift(); this.part[n] = f(); BUILDS--; if (!this.todo.length) this.sets.hi = this.part; return !!this.sets.hi;
  }
  // far off: everything but the legs is one piece (one draw instead of five)
  farReady() { if (this.far) return true; if (BUILDS <= 0) return false; BUILDS--; this.far = geo(this.g.assets, this.id + ':far', Q_FAR, () => deerFar(this.id)); return true; }
  setLod(k) {
    if (k === this.lod) return; this.lod = k; this.neck.visible = k !== 'far'; if (k === 'far') { this.body.geo = this.far; return; } const G = this.sets[k]; this.body.geo = G.body; this.neck.geo = G.neck; this.earL.geo = G.earL; this.earR.geo = G.earR; }

  // st: x, y, z, yaw, pitch (nose up +), roll, speed, mode ('' on the ground, 'fly', 'skate', 'stuck', 'peek'),
  // look: a point to look at, glad: happy face. legs: a HerdLegs to draw the legs with.
  update(dt, st, legs) {
    this.t += dt; const t = this.t, K = this.K, S = this.size * (st.scale ?? 1), mode = st.mode || '', sp = (st.speed || 0) / S, c = this.g.cam.pos;
    const d = Math.hypot(st.x - c[0], st.y - c[1], st.z - c[2]); const low = this.g.app.quality === 'low'; this.setLod(d > (this.lod === 'far' ? 27 : 30) && this.farReady() ? 'far' : d < 26 && !low && this.ready() && d < (this.lod === 'hi' ? 15 : 12) ? 'hi' : 'lo');
    this.x = st.x; this.y = st.y; this.z = st.z; this.yaw = st.yaw;
    const fly = mode === 'fly' ? 1 : 0; this.fl += (fly - this.fl) * Math.min(1, dt * 5); const f = this.fl;
    // ---- the stride
    const amp = clamp(0.24 + sp * 0.042, 0.24, 0.72), duty = clamp(0.66 - sp * 0.026, 0.34, 0.66), len = (2 * Math.sin(amp)) / duty;
    this.ph = (this.ph + dt * (f > 0.5 ? st.beat ?? 1.75 : mode === 'skate' ? 0.55 : sp / len)) % 1;
    const g1 = clamp((sp - 2.5) / 2.5, 0, 1), g2 = clamp((sp - 6.5) / 3, 0, 1), go = clamp(sp * 1.6, 0, 1), ph = this.ph * TAU;
    let bob = 0, pit = 0, rol = 0, up = 0, nk = 0, hd = 0, hy = 0, hr = 0; const L = this.leg;
    for (let i = 0; i < 4; i++) {
      const o = mix(mix(WALK[i], TROT[i], g1), GALLOP[i], g2), p = (((this.ph + o) % 1) + 1) % 1, s = Math.sin(amp), hind = i > 1;
      let a, b;
      if (p < duty) { const u = 1 - (2 * p) / duty; a = -Math.asin(s * u); b = 0.06 + 0.1 * (1 - Math.abs(u)) * g2; }
      else { const u = (p - duty) / (1 - duty), k = Math.sin(u * Math.PI); a = -Math.asin(s * (-Math.cos(u * Math.PI))) - k * 0.24 * (0.5 + g2 * 0.5); b = 0.06 + k * mix(0.75, 1.45, g2); }
      // standing: weight on all four, the odd shuffle
      const rest = hind ? -0.1 : 0.02, a0 = rest, b0 = hind ? 0.2 : 0.02; a = mix(a0, a + (hind ? -0.05 : 0), go); b = mix(b0, b + (hind ? 0.1 : 0), go);
      // in the air: a long easy gallop on nothing, front legs reaching, back legs trailing
      if (f > 0.01) { const q = ph + (hind ? Math.PI * 0.85 : 0) + (i % 2) * 0.55, fa = (hind ? 0.42 : -0.62) + Math.sin(q) * 0.5, fb = (hind ? 0.42 : 0.62) + Math.max(0, Math.cos(q)) * 0.75; a = mix(a, fa, f); b = mix(b, fb, f); }
      if (mode === 'skate') { const q = ph + (i % 2 ? Math.PI : 0) + (hind ? Math.PI : 0); a = (hind ? 0.12 : -0.12) + Math.sin(q) * 0.3; b = 0.1 + Math.max(0, Math.cos(q)) * 0.35; }
      L[i][0] = a; L[i][1] = b;
    }
    const br = Math.sin(t * 1.9) * 0.008;
    bob = mix(br, Math.abs(Math.sin(ph * (1 + (1 - g2)))) * mix(0.025, 0.09, g2), go); pit = go * (Math.sin(ph + 0.6) * 0.1 * g2 + 0.015 * Math.sin(ph * 2)); nk = -pit * 0.7 + go * g2 * 0.26 + go * 0.06 * Math.sin(ph * 2 + 1); hd = -nk * 0.5;
    if (f > 0.01) { bob = mix(bob, Math.sin(ph) * 0.1, f); pit = mix(pit, Math.sin(ph + 0.9) * 0.085 + 0.05, f); nk = mix(nk, 0.3 - Math.sin(ph + 0.5) * 0.08, f); hd = mix(hd, -0.22, f); }
    if (mode === 'skate') { rol = Math.sin(ph) * 0.1; bob = Math.abs(Math.cos(ph)) * 0.04; nk = -0.12; hd = 0.1; }
    // ---- a look round, when there's nothing on
    let lx = 0, ly = 0;
    if (st.look) { const dx = st.look[0] - st.x, dz = st.look[2] - st.z, l = Math.hypot(dx, dz) || 1; lx = clamp(wrap(Math.atan2(dx, dz) - st.yaw), -1.25, 1.25); ly = clamp(Math.atan2(st.look[1] - (st.y + 1.75 * S), l), -0.6, 0.5); }
    else if (go < 0.3 && !f) { lx = Math.sin(t * 0.37 + this.size * 9) * 0.5 * envelope((t * 0.11) % 1, 0.2, 0.2); ly = Math.sin(t * 0.61) * 0.08; }
    const k = Math.min(1, dt * 5); this.look[0] += (lx - this.look[0]) * k; this.look[1] += (ly - this.look[1]) * k;
    hy = this.look[0]; hd -= this.look[1] * 0.7; nk -= this.look[1] * 0.25;
    // ---- one-off moves
    if (this.act) {
      this.actT += dt; const u = this.actT / this.actL, e = envelope(u, 0.22, 0.26), A = this.act;
      if (A === 'rear') { pit += 0.62 * e; up += 0.2 * e; for (const i of [0, 1]) { L[i][0] = mix(L[i][0], -1.0 + Math.sin(t * 9 + i * 2) * 0.22, e); L[i][1] = mix(L[i][1], 1.5 + Math.sin(t * 9 + i * 2) * 0.3, e); } for (const i of [2, 3]) L[i][0] -= -0.55 * e; nk -= 0.1 * e; hd += 0.35 * e; }
      else if (A === 'stomp') { const w = smooth(u / 0.55), dn = smooth((u - 0.6) / 0.09), q = w * (1 - dn); pit += 0.5 * q - 0.12 * dn * (1 - smooth((u - 0.7) / 0.3)); up += 0.12 * q; for (const i of [0, 1]) { L[i][0] = mix(L[i][0], -1.1, q); L[i][1] = mix(L[i][1], 1.3, q); } for (const i of [2, 3]) L[i][0] += 0.45 * q; }
      else if (A === 'shake') { rol += Math.sin(this.actT * 38) * 0.1 * e; hr += Math.sin(this.actT * 38 + 1) * 0.3 * e; }
      else if (A === 'cheer') { const h = Math.abs(Math.sin(u * Math.PI * 3)); up += h * 0.32; pit += Math.cos(u * Math.PI * 6) * 0.1 * e; for (let i = 0; i < 4; i++) { L[i][0] += (i > 1 ? 0.3 : -0.4) * h; L[i][1] += 0.6 * h; } hd -= 0.12 * e; }
      else if (A === 'bow') { pit -= 0.3 * e; up -= 0.12 * e; L[0][0] = mix(L[0][0], -0.95, e); L[1][0] = mix(L[1][0], 0.25, e); L[1][1] = mix(L[1][1], 1.2, e); nk += 0.6 * e; hd += 0.4 * e; for (const i of [2, 3]) L[i][0] += 0.28 * e; }
      else if (A === 'nibble') { nk += 1.05 * e; hd += (0.5 + Math.sin(this.actT * 13) * 0.07) * e; }
      if (u >= 1) this.act = null;
    }
    if (st.wind) { const q = smooth(st.wind); pit += 0.5 * q; up += 0.12 * q; for (const i of [0, 1]) { L[i][0] = mix(L[i][0], -1.1, q); L[i][1] = mix(L[i][1], 1.3, q); } for (const i of [2, 3]) L[i][0] += 0.45 * q; }
    // a Pip-landing: headfirst in the snow, back legs pedalling
    if (mode === 'stuck') { pit = -1.95 + Math.sin(t * 9) * 0.03; up = -0.52; rol = Math.sin(t * 4) * 0.06; nk = 0.25; hd = 0.2; hy = 0; for (let i = 0; i < 4; i++) { const q = t * 15 + i * 2.1; L[i][0] = i > 1 ? 0.1 + Math.sin(q) * 0.55 : -1.0; L[i][1] = i > 1 ? 0.4 + Math.max(0, Math.cos(q)) * 0.9 : 1.6; } }
    // ---- put it together (a spring squash on landings; kick it with this.sq.kick)
    const sq = clamp(this.sq.step(0, dt), -0.3, 0.3), Sx = S * (1 + sq * 0.5), Sy = S * (1 - sq);
    this.root.setPos(st.x, st.y, st.z); this.root.setRot(-(st.pitch || 0), st.yaw, st.roll || 0); this.root.setScale(Sx, Sy, Sx);
    this.body.setPos(0, PIVOT + bob + up, 0); this.body.setRot(-pit, 0, rol);
    this.neck.setRot(nk, hy * 0.45, 0); this.head.setRot(hd + this.nod.step(0, dt), hy * 0.6, hr + (st.tilt || 0));
    // ears: perked, flicking now and then; Pip's left one never quite stays up
    const flick = Math.max(0, Math.sin(t * 2.3 + this.size * 7) - 0.93) * 6, back = clamp(sp * 0.05 + f * 0.5, 0, 0.7), fz = this.flop.step(-pit * 2 - (up + bob) * 2.4, dt);
    this.earR.setRot(0, back, (K.kit === 'fawn' ? 0.55 : 0.32) + flick * 0.4); this.earL.setRot(0, -back, K.kit === 'fawn' ? 0.95 + fz * 0.9 : -0.32 - flick * 0.25);
    // eyes
    this.blink -= dt; if (this.blink < -0.13) this.blink = 1.8 + R() * 3.6;
    if (!!st.inside !== !!this.ins) { this.ins = st.inside; const M = st.inside ? inMat() : deerMat(); for (const n of [this.body, this.neck, this.head, this.earL, this.earR]) n.mat = M; }
    const face = st.glad || (this.act === 'cheer') ? 'glad' : this.blink < 0 ? 'shut' : 'open', G = this.sets[this.lod] || this.sets.lo; if (this.head.geo !== G[face]) this.head.geo = G[face];
    this.root.visible = true;
    if (!legs) return;
    // ---- legs: worked out here, in the same frame as the body
    const [A, B, C2, D] = this.m;
    m4.compose(A, st.x, st.y, st.z, -(st.pitch || 0), st.yaw, st.roll || 0, Sx, Sy, Sx);
    m4.compose(B, 0, PIVOT + bob + up, 0, -pit, 0, rol, 1, 1, 1); m4.mul(C2, A, B); const BM = this.bm || (this.bm = m4.create()); m4.copy(BM, C2);
    const w = K.kit === 'shag' ? 1.18 : 1;
    for (let i = 0; i < 4; i++) {
      const j = JOINT.legs[i];
      m4.compose(A, j[0], j[1] - PIVOT, j[2], L[i][0], 0, (i % 2 ? 1 : -1) * 0.015, w, 1, w); m4.mul(B, BM, A);
      m4.compose(A, 0, -JOINT.thigh, 0, L[i][1], 0, 0, 1, 1, 1); m4.mul(D, B, A);
      legs.put(this.lod === 'hi', B, D, this.tint, st.inside);
    }
  }
  // where a rider sits: [x, y, z] in the world (after update)
  seat(out = [0, 0, 0]) { const M = this.bm, s = JOINT.seat, y = s[1] - PIVOT; if (!M) return out; for (let i = 0; i < 3; i++) out[i] = M[i] * s[0] + M[4 + i] * y + M[8 + i] * s[2] + M[12 + i]; return out; }
  hide() { this.root.visible = false; }
  dispose() { this.g.scene.remove(this.root); }
}
