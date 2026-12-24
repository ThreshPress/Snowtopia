// The Frost Palace on the client (v0.34, chapter 5): everything in it that moves. The great doors, the mirrors and
// the star lamp's light, the dancers and their music box, the giant ice Jack and its long arms, the friends who come
// through the roof, the heap of snow it all ends in, and the sleigh home. DelveView owns the delve and calls in here;
// the Room decides everything (shared/sim/palace.js). Layout and sums: shared/world/palace.js.
import { Node, Material } from '../engine/scene.js';
import { GB, withQuality } from '../engine/geometry.js';
import { m4 } from '../engine/math3d.js';
import { dw, roomOf, roomY, roomTop } from '../../../shared/world/delves.js';
import { PALACE_Y, GIANT, DANCERS, dancerAt, bowAt, traceLight } from '../../../shared/world/palace.js';
import { SHOW, SHOW_LINES } from '../../../shared/sim/palace.js';
import { buildDoor, buildMirror, buildPrism, buildRay, buildDancers, buildMusicBox, buildCrank, buildTwirler, giantParts, GSCALE, GWAIST, buildArm, buildFist, buildCuff, buildGem, buildHeart, buildHeartGlow, buildHeap, buildBase, swanBird, buildPalaceRooms } from '../assets/procedural/palace.js';
import { deerWhole } from '../assets/procedural/deer.js';
import { circle } from '../../../shared/world/colliders.js';
import { ANIM } from '../../../shared/constants.js';
import { buildSleigh } from './SantaSleigh.js';
import { CharacterView } from './CharacterView.js';
import { Spring, smooth } from './anim.js';

const R = Math.random, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, k) => a + (b - a) * k, Y = PALACE_Y;
const ICE = [0.72, 0.9, 1], SNOWC = [0.95, 0.97, 1], GOLD = [1, 0.85, 0.4], WARM = [1, 0.72, 0.36];
// the parked sleigh: on the steps, in the throne room, and out by the road (DelveView)
export const sleighGeo = (a) => a.cached('sleigh:solo', () => withQuality({ bevel: 0, seg: 1, detail: 1, jit: 0 }, () => buildSleigh(true).smoothNormals(50)));
export const NIGHT = 0.985; // the time it always is out on the palace steps: a long, clear night
const V3 = (a, b, k) => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
// turned so that +y points along (dx, dy, dz)
const along = (n, dx, dy, dz) => { const l = Math.hypot(dx, dy, dz) || 1; n.setRot(Math.acos(clamp(dy / l, -1, 1)), Math.atan2(dx, dz), 0); };

// Who comes through the roof, and where they stand: [model, look, x, z, yaw, when]
const FRIENDS = [['thunderpaw', 0, -11.6, 126.4, 1.15, 2.3], ['bjorn', 0, 10.6, 126.6, -1.0, 2.9], ['walrus', 0, -5.2, 112.2, 0.35, 3.9]];
const GANG = [[15.9, 110.75], [14.65, 111.9], [15.9, 113.05], [-15.9, 111.9]]; // (the Waddle Gang take their seats, at last)
const PIP = [4.4, 114.6];

export class PalaceView {
  constructor(dv, D, V) {
    this.dv = dv; this.g = dv.g; this.D = D; this.V = V; this.t = 0;
    const g = this.g, a = this.a = g.assets, wv = g.world_view, M = this.M = wv.mats, soft = wv.soft, key = this.key = (k) => 'delve:' + D.id + ':' + k, mat = dv.mat;
    this.char = new Material({ toon: 0, rim: 1, spec: 0.3, char: 1 }); this.iceChar = new Material({ toon: 0, rim: 1.2, spec: 0.6, char: 1, emissive: [0.02, 0.045, 0.075] });
    const geo = this.geo = (k, f, cr = 50) => a.cached(key(k), () => withQuality({ bevel: soft }, () => f().smoothNormals(cr)));
    const sculpt = this.sculpt = (k, f, q = 1) => a.cached(key(k), () => withQuality({ bevel: 0, seg: 1.25 * q, detail: 1, minR: 0.2, jit: 0 }, () => f().smoothNormals(70)));
    const put = (n, x = 0, y = 0, z = 0, ry = 0, p = V.node) => { n.setPos(x, y, z); n.setRot(0, ry, 0); p.add(n); return n; };
    this.put = put;
    // the rooms: only the one you're in, and any you can see into, are drawn. All of it is made bit by bit while you're
    // still out in the snow (jobs, one every few frames), or the lot at once if you're suddenly in here
    const st = (n) => { n.static = true; return n; }; this.jobs = []; this.ready = false; this.wait = 0;
    this.rooms = D.rooms.map(() => { const n = st(put(new Node())); n.visible = false; return n; }); const [steps, mirrors, waltz, table, throne] = this.rooms, job = (f) => this.jobs.push(f);
    const part = (only) => withQuality({ bevel: soft }, () => buildPalaceRooms(D, only)), once = (f) => { let v = null; return () => (v ||= f()); };
    D.rooms.forEach((r, i) => job(() => { const q = once(() => part(r.id).rooms[r.id]); this.rooms[i].add(st(new Node(a.cached(key('main:' + r.id), () => q().main.smoothNormals(50)), mat)), st(new Node(a.cached(key('glow:' + r.id), () => q().glow), M.flame))); }));
    job(() => {
      this.walls = st(put(new Node(a.cached(key('walls'), () => part('walls').walls.smoothNormals(50)), mat)));
      const q = once(() => part('outside')); this.sky = st(put(new Node(a.cached(key('sky'), () => q().sky.smoothNormals(60)), mat))); this.sky.cull = false; this.sky.visible = false;
      this.face = st(put(new Node(a.cached(key('face'), () => q().face.smoothNormals(60)), M.inside.clone({ amb: 1.1, rim: 0.4, emissive: [0.1, 0.15, 0.225] })))); this.face.cull = false; // (ice with a bit of the northern lights in it)
    });
    // out on the steps: the ice swans, the sleigh you came in, the two great doors
    job(() => {
      for (const p of D.props) if (p.k === 'swan') put(new Node(sculpt('swan', swanBird), this.iceChar), p.x, Y + 0.86, p.z, Math.PI + (p.x < 0 ? 0.35 : -0.35), steps);
      const sl = D.props.find((p) => p.k === 'sleigh'); this.sleigh = put(new Node(sleighGeo(a), this.char), sl.x, 0.26, sl.z, 0, steps);
      this.doors = [-1, 1].map((s) => put(new Node(geo('door' + s, () => buildDoor(-s)), mat), s * 1.7, Y, 26 - 0.02));
    });
    // the Hall of Mirrors
    job(() => {
      this.mirrors = D.mirrors.map((m) => ({ n: put(new Node(geo('mirror', buildMirror), mat), m.x, Y + 0.28, m.z, 0, mirrors), m, q: null, sp: new Spring(120, 0.5), sh: new Spring(200, 0.25) }));
      this.prismGlow = D.crystals.map(() => new Material({ toon: 0.2, rim: 1.2, spec: 0.7, tint: [1, 1, 1] }));
      this.prisms = D.crystals.map((c, i) => ({ n: put(new Node(a.cached(key('prism'), () => buildPrism()), this.prismGlow[i]), c.x, Y, c.z, 0, mirrors), c, k: 0 }));
      this.rayMat = new Material({ unlit: true, transparent: true, additive: true, depthWrite: false, castShadow: false, receiveShadow: false, alpha: 0.85, cull: false });
      this.rays = Array.from({ length: 8 }, () => { const n = put(new Node(a.cached(key('ray'), buildRay), this.rayMat), 0, 0, 0, 0, mirrors); n.visible = false; n.order = 3; return n; });
    });
    // the ballroom
    this.dancers = []; for (let k = 0; k < 3; k++) job(() => { for (let i = k; i < DANCERS; i += 3) this.dancers.push({ n: put(new Node(sculpt('dancers' + k, () => buildDancers(k), 0.8), this.iceChar), 0, Y, 0, 0, waltz), i, bump: new Spring(90, 0.3), b: 0 }); });
    job(() => {
      this.dancers.sort((p, q) => p.i - q.i); const b = D.boilers[0]; this.box = put(new Node(geo('box', buildMusicBox), mat), b.x, Y, b.z, 0, waltz); this.crank = put(new Node(geo('crank', buildCrank), mat), 0.78, 0.5, 0, 0, this.box); this.twirl = put(new Node(sculpt('twirler', buildTwirler), this.char), 0, 0.97, -0.05, 0, this.box);
      // what's painted on things: the banner nobody has ever read, and what's left of the letter's top
      const F = D.looks.find((q) => q.id === 'frame'); this.board(table, 0, Y + 6.12, 105.7, Math.PI, 5.2, 0.98, 'WELCOME, EVERYBODY!', '#3a4fa8', '#ffe6a0', '#26357a'); this.board(table, F.x, Y + 1.95, 105.62, Math.PI, 1.5, 0.96, 'Dear Jack Frost,', '#f7ecd2', '#5a3a24', null, true);
    });
    this.buildGiant(throne, job);
    // the heap of snow, the way home
    job(() => { this.heap = put(new Node(geo('heap', buildHeap, 70), mat), D.heap.x, Y, D.heap.z, 0, throne); this.heap.visible = false; V.lift.setPos(D.lift[0], Y + 0.26, D.lift[1]); V.lift.setRot(0, -2.2, 0); V.lift.add(new Node(sleighGeo(a), this.char)); V.liftSpin = false; });
    this.heapK = this.doorK = this.boxK = 0; this.bits = null; this.pals = []; this.cols = []; this.rise = 1; this.fall = -1; this.chunks = []; this.waves = []; this.marks = []; this.toss = [];
  }
  // the next bit of it, or (all) everything that's left
  make(all) { while (this.jobs.length) { this.jobs.shift()(); if (!all) break; } if (!this.jobs.length && !this.ready) { this.ready = true; this.apply(this.dv.st[this.D.id], null, true); } }

  // lettering: a painted cloth, or (torn) a scrap of old paper with cocoa all over it
  board(parent, x, y, z, ry, w, h, text, bg, fg, line, torn) {
    const cv = document.createElement('canvas'); cv.width = torn ? 512 : 1024; cv.height = Math.round((cv.width * h) / w); const c = cv.getContext('2d'), W = cv.width, H = cv.height;
    if (torn) { // (a ragged bottom edge: everything outside it is cut away)
      c.beginPath(); c.moveTo(14, 12); c.lineTo(W - 12, 18); c.lineTo(W - 18, H * 0.62); for (let k = 0; k <= 16; k++) c.lineTo(W - 18 - (k / 16) * (W - 34), H * (0.7 + 0.14 * Math.sin(k * 2.3) + (k % 2) * 0.06)); c.closePath(); c.clip(); }
    c.fillStyle = bg; c.fillRect(0, 0, W, H); if (line) { c.strokeStyle = fg; c.lineWidth = H * 0.05; c.strokeRect(H * 0.09, H * 0.09, W - H * 0.18, H * 0.82); }
    let px = H * (torn ? 0.3 : 0.6); const F = () => { c.font = torn ? `italic 700 ${px}px Georgia, "Times New Roman", serif` : `700 ${px}px Fredoka, "Trebuchet MS", system-ui, sans-serif`; }; F(); while (c.measureText(text).width > W * (torn ? 0.88 : 0.88)) { px -= 2; F(); }
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = fg; if (line) { c.lineJoin = 'round'; c.lineWidth = px * 0.16; c.strokeStyle = line; c.strokeText(text, W / 2, H * 0.53); } c.fillText(text, W / 2, H * (torn ? 0.26 : 0.53));
    if (torn) { c.fillStyle = 'rgba(110,62,28,.92)'; for (const [u, v, q] of [[0.52, 0.62, 0.21], [0.4, 0.56, 0.13], [0.66, 0.6, 0.14], [0.56, 0.45, 0.07], [0.8, 0.5, 0.05], [0.24, 0.62, 0.06], [0.72, 0.42, 0.03], [0.32, 0.44, 0.035]]) { c.beginPath(); c.ellipse(W * u, H * v, H * q * 1.35, H * q, 0.2, 0, 7); c.fill(); } }
    const q = new GB(); q.quad([-w / 2, -h / 2, 0], [w / 2, -h / 2, 0], [w / 2, h / 2, 0], [-w / 2, h / 2, 0], [1, 1, 1], 0, [[0, 1], [1, 1], [1, 0], [0, 0]]);
    const n = new Node(this.g.r ? this.g.r.geometry(q.pack()) : this.g.app.renderer.geometry(q.pack()), new Material({ tex: this.g.app.renderer.makeTexture(cv), castShadow: false, receiveShadow: false, toon: 0, rim: 0, amb: 1.3 })); return this.put(n, x, y, z, ry, parent);
  }

  // ------------------------------------------------------------------ the giant
  buildGiant(room, job) {
    const G = this.G = { hands: [], sway: 0, lean: 0, on: false }; job(() => {
    const P = () => (this.gp ||= withQuality({ bevel: 0, seg: 1.5, detail: 1, minR: 0.2, jit: 0 }, giantParts)), a = this.a, key = this.key;
    G.root = new Node(); G.root.setPos(0, Y + GWAIST, GIANT.z - 1.8); G.root.setScale(GSCALE); room.add(G.root); G.root.visible = false;
    G.body = new Node(a.cached(key('gbody'), () => P().body.smoothNormals(70)), this.iceChar); G.root.add(G.body);
    G.head = new Node(a.cached(key('ghead'), () => P().head.smoothNormals(70)), this.iceChar); G.head.setPos(0, 0.7, 0.02); G.root.add(G.head); this.gp = null;
    G.body.setScale(1.5, 1, 1.4); G.head.setScale(1.14); G.base = this.put(new Node(this.geo('gbase', buildBase, 40), this.dv.mat), 0, Y + 0.8, GIANT.z - 1.8, 0, room); G.base.visible = false;
    G.heart = this.put(new Node(this.geo('heart', buildHeart), this.dv.mat), 0, 0, 0, Math.PI, room); G.heart.setPos(...GIANT.heart); G.heart.visible = false;
    G.hglow = new Node(a.cached(key('heartGlow'), buildHeartGlow), this.M.flame.clone()); G.heart.add(G.hglow);
    G.arms = new Node(); room.add(G.arms); G.arms.visible = false;
    }); job(() => { const a = this.a, key = this.key;
    for (const s of [-1, 1]) {
      const up = new Node(this.sculpt('armU', () => buildArm(true)), this.iceChar), lo = new Node(this.sculpt('armL', () => buildArm(false)), this.iceChar), cuff = new Node(this.sculpt('cuff', buildCuff), this.iceChar), fist = new Node(this.sculpt('fist' + s, () => buildFist(s)), this.iceChar), gem = new Node(a.cached(key('gem'), () => buildGem(0.62)), this.M.flame.clone());
      gem.setPos(0, 0.92, 0); fist.add(gem); G.arms.add(up, lo, cuff, fist);
      const rest = [s * GIANT.rest[0], GIANT.rest[1], GIANT.rest[2]];
      G.hands.push({ s, up, lo, cuff, fist, gem, rest, p: [...rest], from: [...rest], mode: 'rest', t: 0, k: 1, yaw: Math.PI, hit: 0 });
    }
    // where a fist will land, where an arm will sweep, and where it's safe to hide
    this.mark = this.put(new Node(this.V.markGeo, this.dv.mat), 0, 0, 0, 0, room); this.mark.visible = false;
    this.lane = this.put(new Node(a.cached(key('lane'), () => { const q = new GB(); q.box(0, 0, 0, 1, 0.012, 1, '#ff9a6a', { jitter: 0, bevel: 0 }); for (const z of [-0.5, 0.5]) q.box(0, 0.004, z, 1, 0.016, 0.05, '#ffd9b0', { jitter: 0, bevel: 0 }); return q; }), new Material({ unlit: true, transparent: true, depthWrite: false, castShadow: false, receiveShadow: false, alpha: 0 })), 0, Y + 0.02, 0, 0, room); this.lane.visible = false; this.lane.order = 2;
    this.safeMat = new Material({ unlit: true, transparent: true, additive: true, depthWrite: false, castShadow: false, receiveShadow: false, alpha: 0, cull: false });
    this.safe = this.D.pillars.map((p) => { const dx = p.x, dz = p.z - GIANT.z, l = Math.hypot(dx, dz), n = this.put(new Node(a.cached(key('safe'), () => { const q = new GB(); q.cyl(0, 0, 0, 1.25, 1.25, 0.02, 26, [0.5, 0.38, 0.12], { jitter: 0, bevel: 0 }); q.torus(0, 0.02, 0, 1.25, 0.07, 30, 4, [1, 0.8, 0.35], { jitter: 0, bevel: 0 }); return q; }), this.safeMat), p.x + (dx / l) * 2.35, Y + 0.02, p.z + (dz / l) * 2.35, 0, room); n.visible = false; n.order = 2; return n; });
    // the hole in the roof, once somebody's come through it (a patch of starry night up in the ceiling)
    this.hole = this.put(new Node(a.cached(key('hole'), () => { const q = new GB(), N = 15, P0 = []; for (let i = 0; i < N; i++) { const an = (i / N) * 6.2832, r = 5.2 + ((i * 7) % 5) * 0.5; P0.push([Math.sin(an) * r, 0, Math.cos(an) * r]); } for (let i = 0; i < N; i++) { const A = P0[i], B = P0[(i + 1) % N]; q.tri([0, 0, 0], B, A, [0.035, 0.05, 0.16], 0); q.tri([0, 0, 0], A, B, [0.035, 0.05, 0.16], 0); } for (let k = 0; k < 26; k++) { const an = k * 2.4, r = 0.6 + ((k * 37) % 41) / 10; q.sphere(Math.sin(an) * r, -0.05, Math.cos(an) * r, 0.05 + (k % 3) * 0.02, [1, 1, 0.9], { detail: 0, jitter: 0 }); } return q; }), this.M.flame), -3, roomTop(roomOf(this.D, 'throne')) - 0.4, 124, 0, room); this.hole.visible = false;
    });
  }
  // the giant's shoulder just now (the palace's own coordinates)
  shoulder(s) { const r = this.G.root; m4.compose(this.m ||= m4.create(), r.pos[0], r.pos[1], r.pos[2], r.rot[0], r.rot[1], r.rot[2], r.scale[0], r.scale[1], r.scale[2]); const M = this.m, x = s * 0.345, y = 0.565, z = 0; return [M[0] * x + M[4] * y + M[8] * z + M[12], M[1] * x + M[5] * y + M[9] * z + M[13], M[2] * x + M[6] * y + M[10] * z + M[14]]; }
  // an arm from the shoulder to the hand, always joined up: elbow out and up, the ice stretching if it has to
  poseArm(H) {
    const A = this.shoulder(H.s), W = [H.p[0], H.p[1] + 0.25, H.p[2]], d = [W[0] - A[0], W[1] - A[1], W[2] - A[2]], L = Math.hypot(...d) || 1, l = Math.max(GIANT.bone, L * 0.54), h = Math.sqrt(Math.max(0.01, l * l - (L * L) / 4)), u = d.map((v) => v / L);
    let P = [H.s * 0.75, 0.8, 0.1]; const dot = P[0] * u[0] + P[1] * u[1] + P[2] * u[2]; P = P.map((v, i) => v - u[i] * dot); const pl = Math.hypot(...P) || 1;
    const E = [0, 1, 2].map((i) => A[i] + d[i] / 2 + (P[i] / pl) * h), f = [W[0] - E[0], W[1] - E[1], W[2] - E[2]], cut = H.k < 1 ? mix(0.42, 1, H.k) : 1;
    H.up.setPos(...A); along(H.up, E[0] - A[0], E[1] - A[1], E[2] - A[2]); H.up.setScale(1, l / GIANT.bone, 1);
    H.lo.setPos(...E); along(H.lo, ...f); H.lo.setScale(1, (l / GIANT.bone) * cut, 1);
    H.cuff.setPos(E[0] + f[0] * cut * 0.94, E[1] + f[1] * cut * 0.94, E[2] + f[2] * cut * 0.94); along(H.cuff, ...f);
    H.elbow = E; H.fist.visible = H.k > 0.02; H.fist.setPos(...H.p); H.fist.setScale(Math.max(0.01, H.k));
    const want = Math.atan2(H.p[0] - A[0], H.p[2] - A[2]); H.yaw += Math.atan2(Math.sin(want - H.yaw), Math.cos(want - H.yaw)) * 0.3; H.fist.setRot(H.tip || 0, H.yaw, H.roll || 0);
  }

  // ------------------------------------------------------------------ where things stand
  apply(s, prev, instant) {
    if (!this.ready) return; const now = instant || !prev;
    if (now) { this.doorK = s.o.includes('g1') ? 1 : 0; this.boxK = s.b & 1 ? 1 : 0; }
    // mirrors: every hit turns one the same way round
    const mi = s.mi === undefined ? null : s.mi; if (mi !== null) { this.mirrors.forEach((q, i) => { const on = (mi >> i) & 1; if (q.q === null || now) { q.q = on ? 1 : 0; q.sp.set(this.mirrorYaw(q)); } else if ((q.q & 1) !== on) q.q++; }); this.bits = mi; this.light = traceLight(mi); }
    const G = this.G, on = !!s.bs && !s.w;
    if (on && !G.on) { G.on = true; this.rise = now ? 1 : 0; this.fall = -1; for (const H of G.hands) { H.k = 1; H.mode = 'rest'; } G.open = 0; }
    if (!s.bs && !s.w) { G.on = false; this.fall = -1; this.friendsOff(); this.heap.visible = false; this.heapK = 0; this.hole.visible = false; for (const q of this.chunks) q.n.parent && q.n.parent.remove(q.n); this.chunks.length = 0; }
    if (now) {
      if (s.w) { G.on = false; this.heap.visible = true; this.heapK = 1; }
      if (on && s.gh) G.hands.forEach((H, i) => { H.k = s.ph >= 3 || s.gh[i] > 0 ? 1 : 0; });
      if (s.ph === 3 || s.w) { this.hole.visible = true; this.friendT = 99; if (s.ph === 3) { G.open = 1; G.hands.forEach((H) => this.pin(H)); } }
    }
    this.gave = !!s.gv; this.V.lift.visible = this.gave;
  }
  mirrorYaw(q) { return Math.PI / 4 + q.q * (Math.PI / 2); } // (0: "\", 1: "/")
  pin(H) { H.mode = 'pin'; H.t = 0; H.from = [...H.p]; }
  at(x, y, z) { return dw(this.D, x, y, z); }
  jack() { return this.g.players.get(this.dv.st[this.D.id].bs); }

  // ------------------------------------------------------------------ one-off moments
  fx(m, here) {
    if (!this.ready) return true; const g = this.g, E = g.effects, A = g.audio, D = this.D, dv = this.dv, G = this.G, me = g.me && g.me.id, H = G.hands[m.h];
    switch (m.k) {
      case 'gate': {
        const g0 = D.gates[m.g], p = this.at(0, Y + 1.7, g0.z);
        if (m.g === 'g1') { A.play('rumble', { pos: p, vol: 0.9 }); A.play('chime', { pos: p, vol: 0.8 }); if (here) { dv.callout(D, 'The great doors swing open!'); g.kick(0.3); } return true; }
        E.shatter(p[0], p[1] - 1.6, p[2], 3.4); for (let i = 0; i < 30; i++) E.glow.add(p[0] + (R() - 0.5) * 3, p[1] + (R() - 0.5) * 3, p[2], (R() - 0.5) * 4, R() * 3, (R() - 0.5) * 4, 0.8, 0.08, m.g === 'g2' ? GOLD : ICE, { grav: 3, drag: 1.5 }); A.play('shatter', { pos: p, vol: 0.9 });
        if (here && m.g === 'g2') dv.callout(D, 'The light melted the way through!'); if (here && m.g === 'g4') dv.callout(D, 'The way to the throne room is open'); return true;
      }
      case 'mirror': { const q = this.mirrors[m.i]; if (!q) return true; const p = this.at(q.m.x, Y + 1.5, q.m.z); q.sh.kick(3); A.play('tink', { pos: p, vol: 0.8, pitch: 0.9 + m.i * 0.08 }); A.play('whoosh', { pos: p, vol: 0.35, pitch: 1.6 }); E.sparkle(p[0], p[1], p[2], ICE, 12, 0.8); return true; }
      case 'bump': { const q = this.dancers[m.i]; if (!q) return true; q.bump.kick(4); const n = q.n.pos, p = this.at(n[0], Y + 2.1, n[2]); A.play('boing', { pos: p, vol: 0.6, pitch: 1.5 }); if (here) { g.ui.float(['Pardon me!', 'So sorry!', 'Oopsie!', 'Mind the gown!'][m.i % 4], p[0], p[1], p[2], '#dcecff'); if (m.id === me && dv.once('bump')) dv.callout(D, 'Watch the dancers go round, and step through the gaps', 'bad'); } return true; }
      case 'boiler': this.wind(); return true;
      case 'look': if (m.by !== me && m.i === 2) A.play('discover', { vol: 0.4 }); return true;
      case 'slam': if (H) { H.mode = 'raise'; H.t = 0; H.in = m.in; H.from = [...H.p]; H.to = [m.x, m.z]; this.mark.visible = true; this.mark.setPos(m.x, Y + 0.03, m.z); this.markT = 0; this.markIn = m.in; A.play('whoosh', { pos: this.at(m.x, Y + 6, m.z), vol: 0.7, pitch: 0.55 }); if (here && dv.once('slam')) dv.callout(D, 'Get off the shadow!', 'bad'); } return true;
      case 'thud': if (H) { H.mode = 'stuck'; H.t = 0; H.dur = m.dur; H.p = [m.x, Y + 0.75, m.z]; this.mark.visible = false; const p = this.at(m.x, Y, m.z); E.puff(p[0], p[1] + 0.3, p[2], 2.6, 40); E.chips(p[0], p[1], p[2], 10); A.play('boomph', { pos: p, vol: 1, pitch: 0.7 }); A.play('thump', { pos: p, vol: 1, pitch: 0.6 }); this.ringAt(m.x, m.z); if (here) { g.kick(0.75); if (dv.once('stuck5')) g.ui.banner('Its hand is stuck!', 'Snowball the glowing crystal on the back of it'); } } return true;
      case 'sweep': if (H) { H.mode = 'sweepUp'; H.t = 0; H.in = m.in; H.ft = m.ft; H.dir = m.dir; H.z = m.z; H.from = [...H.p]; this.lane.visible = true; this.lane.setPos(0, Y + 0.02, m.z); this.lane.setScale(29, 1, 3.4); this.laneT = m.in + m.ft; this.laneD = this.laneT; A.play('gust', { pos: this.at(-m.dir * 11, Y + 1, m.z), vol: 0.7 }); if (here && dv.once('sweep')) dv.callout(D, 'A big sweep! JUMP over the arm', 'bad'); } return true;
      case 'swept': if (H) { H.mode = 'stuck'; H.t = 0; H.dur = m.dur; H.p = [m.x, Y + 0.75, m.z]; const p = this.at(m.x, Y + 0.6, m.z); E.puff(p[0], p[1], p[2], 1.8, 24); A.play('boomph', { pos: p, vol: 0.8, pitch: 0.9 }); if (here) g.kick(0.35); } return true;
      case 'lift': if (H) { H.mode = 'back'; H.t = 0; H.from = [...H.p]; A.play('crunch', { pos: this.at(...H.p), vol: 0.6, pitch: 0.7 }); } return true;
      case 'gem': this.gem(m, here); return true;
      case 'tink': A.play('tink', { pos: [m.x, m.y, m.z], vol: 0.5, pitch: 0.8 }); E.sparkle(m.x, m.y, m.z, ICE, 6, 0.4); if (here && dv.once('tink')) dv.callout(D, 'Too thick! Wait for a glowing crystal'); return true;
      case 'friends': this.mark.visible = this.lane.visible = false; this.friendT = 0; this.regrow = 0; for (const h of G.hands) { h.mode = 'grow'; h.t = 0; h.from = [...h.p]; } A.play('rumble', { vol: 0.8 }); A.play('chime', { vol: 0.6, pitch: 0.6 }); return true;
      case 'heart': { G.open = 0.01; const p = this.at(...GIANT.heart); E.shatter(p[0], p[1] - 1, p[2] - 0.5, 3.2); A.play('shatter', { pos: p, vol: 1 }); A.play('twinkle', { vol: 0.9 }); if (here) { g.ui.banner('Now! The crystal in the middle!', 'Pick up the Giant Snowballs and let fly'); g.kick(0.3); } return true; }
      case 'toss': this.tossAt(m.x, m.z); return true;
      case 'inhale': this.breath = { t: 0, in: m.in, ft: 0 }; A.play('gust', { pos: this.at(0, Y + 10, 131), vol: 0.9, pitch: 1.5 }); if (here) dv.callout(D, 'A deep breath... hide behind a pillar!', 'bad'); return true;
      case 'blow': this.breath = { t: 0, in: 0, ft: m.ft }; A.play('gust', { pos: this.at(0, Y + 9, 129), vol: 1, pitch: 0.7 }); return true;
      case 'topple': this.topple(m.in, here); return true;
      case 'sulk': { const p = this.at(D.heap.x, Y + 0.6, D.heap.z); E.puff(p[0], p[1], p[2], 1.6, 24); A.play('thump', { pos: p, vol: 0.7 }); return true; }
      case 'letter': this.letter(m, here); return true;
    }
    return false;
  }
  ringAt(x, z) { const n = this.put(new Node(this.V.ringGeo, this.dv.mat), x, Y + 0.05, z, 0, this.rooms[4]); n.setScale(0.3, 22, 0.3); this.waves.push({ n, x, z, t: 0 }); }
  wind() {
    const g = this.g, b = this.D.boilers[0], p = this.at(b.x, Y + 1.3, b.z); g.audio.play('jingle', { pos: p, vol: 1 }); g.audio.play('chime', { pos: p, vol: 0.8 }); this.windT = 1.6;
    g.effects.confetti(p[0], p[1] + 0.5, p[2], [[1, 0.36, 0.5], [0.24, 0.86, 0.52], [1, 0.79, 0.24], [0.24, 0.6, 1]], 40, 3, 6); if (this.dv.inside(this.D)) g.ui.banner('A party tune!', 'The dancers take a bow, and clear the floor for you');
  }
  // a snowball on a glowing crystal: the number, the flash; and the last one smashes the hand (or the whole show)
  gem(m, here) {
    const g = this.g, E = g.effects, A = g.audio, G = this.G, mine = g.me && m.by === g.me.id, H = G.hands[m.i], J = this.jack(); if (J) J.warmth = m.w || J.warmth;
    E.sparkle(m.x, m.y, m.z, GOLD, 16, 1.1); E.snowImpact(m.x, m.y, m.z, {}); A.play('tink', { pos: [m.x, m.y, m.z], vol: 0.9, pitch: 1.3 }); A.play('crunch', { pos: [m.x, m.y, m.z], vol: 0.6, pitch: 1.5 });
    if (mine) { g.ui.hitmarker('heavy'); g.audio.play('hit', { vol: 0.5 }); } if (here) g.ui.float(String(m.d), m.x + (R() - 0.5) * 0.8, m.y + 0.9, m.z, mine ? '#ffe08a' : '#ffffff', mine && m.d >= 25 ? 'crit' : '');
    if (H) H.hit = 1; else G.hit = 1;
    if (!m.brk) return;
    if (H) {
      const p = this.at(...H.p); E.shatter(p[0], p[1] - 0.4, p[2], 4); E.puff(p[0], p[1], p[2], 2.6, 46); for (let i = 0; i < 30; i++) E.glow.add(p[0], p[1] + 0.6, p[2], (R() - 0.5) * 9, 2 + R() * 6, (R() - 0.5) * 9, 1, 0.12, GOLD, { grav: 8, drag: 0.6 });
      this.burst(H.p[0], Y + 0.8, H.p[2], 7, 0.6); A.play('shatter', { pos: p, vol: 1 }); A.play('fanfare', { vol: 0.5 }); H.k = 0; H.mode = 'stump'; H.t = 0; H.from = [...H.p]; this.mark.visible = false; if (here) { g.kick(0.7); this.dv.callout(this.D, 'SMASH! One icy mitten down!'); }
    }
  }
  // big lumps of ice, flying and tumbling, then melting away
  burst(x, y, z, n, s) {
    const geo = this.a.cached(this.key('lump'), () => { const q = new GB(); q.sphere(0, 0, 0, 1, '#cfe9fb', { detail: 1, noise: 0.35, jitter: 0.08 }); return q; });
    for (let i = 0; i < n; i++) { const q = new Node(geo, this.iceLump ||= new Material({ toon: 0.1, rim: 1, spec: 0.5 })), a = R() * 6.28, v = 2 + R() * 6; this.put(q, x + (R() - 0.5) * s, y + (R() - 0.5) * s, z + (R() - 0.5) * s, 0, this.rooms[4]); this.chunks.push({ n: q, v: [Math.sin(a) * v, 3 + R() * 6, Math.cos(a) * v * 0.8 - 1.5], r: s * (0.35 + R() * 0.65), w: [R() * 8 - 4, R() * 8 - 4], t: 0, life: 2.6 + R() * 1.6 }); }
  }
  // a Giant Snowball, handed down by the Waddle Gang from their seats
  tossAt(x, z) {
    const q = GANG[Math.floor(R() * GANG.length)], n = new Node(this.a.cached('delve:slide', () => { const w = new GB(); w.sphere(0, 0, 0, 1, '#ffffff', { detail: 2, noise: 0.18, jitter: 0.03 }); return w.smoothNormals(70); }), this.dv.mat); this.put(n, q[0], Y + 1.6, q[1], 0, this.rooms[4]); this.toss.push({ n, a: [q[0], Y + 1.7, q[1]], b: [x, Y + 0.45, z], t: 0 });
    this.g.audio.play('whee', { pos: this.at(q[0], Y + 1, q[1]), vol: 0.5, pitch: 1.4 }); const v = this.pals.find((f) => f.gang && f.x === q[0] && f.z === q[1]); if (v) v.v.playEmote(0);
  }

  // ------------------------------------------------------------------ the friends
  // (their models are made ready one at a time while you're looking round the table next door, so nobody drops a frame
  // when they all come crashing in)
  friend(i) {
    const f = this.pals[i]; if (f) return f; const g = this.g, n = FRIENDS.length, npc = (model, look) => { const v = new CharacterView(g, { char: 'jingle' }, { npc: { model, look } }); g.scene.add(v.root); v.root.visible = false; return v; };
    let q = null;
    if (i < n) { const [model, look, x, z, yaw, at] = FRIENDS[i]; q = { v: npc(model, look), x, z, yaw, at, y0: 16, model }; }
    else if (i < n + GANG.length) { const [x, z] = GANG[i - n]; q = { v: npc('penguin', i - n), x, z, yaw: x > 0 ? -1.3 : 1.3, at: 3.3 + (i - n) * 0.22, y0: 4, gang: true, seat: 0.56 }; }
    else { const nd = new Node(this.a.cached(this.key('pip'), () => withQuality({ bevel: 0, seg: 0.9, detail: 0, jit: 0 }, () => deerWhole('pip').smoothNormals(60))), new Material({ toon: 0, rim: 1, spec: 0.12, char: 1 })); this.put(nd, PIP[0], Y, PIP[1], 0, this.rooms[4]); nd.visible = false; q = { pip: nd, x: PIP[0], z: PIP[1], yaw: 0.7, at: 4.5, y0: 14 }; }
    q.p = [q.x, Y, q.z]; return (this.pals[i] = q);
  }
  get crew() { return FRIENDS.length + GANG.length + 1; }
  friendsOff() { for (const f of this.pals) if (f) { if (f.v) f.v.root.visible = false; if (f.pip) f.pip.visible = false; f.landed = false; } this.friendT = undefined; for (const c of this.cols) this.g.world.removeDynamic(c.id); this.cols.length = 0; if (this.santa) this.santa.root.visible = false; }
  dispose() { this.friendsOff(); for (const f of this.pals) if (f && f.v) f.v.dispose(); if (this.santa) this.santa.dispose(); this.pals.length = 0; }
  tickFriends(dt, vis, s) {
    const g = this.g, E = g.effects, A = g.audio, [ox, oy, oz] = this.D.origin; if (this.friendT === undefined) return;
    const t0 = this.friendT; this.friendT += dt; const t = this.friendT, J = this.jack(), me = g.me && g.me.m;
    const say = (at, i, name, line) => { if (t0 < at && t >= at) { this.friend(i); if (vis) { g.ui.bossLine(name, name + ': ' + SHOW_LINES[line]); g.audio.play('talk', { pitch: i === 0 ? 0.5 : i === 1 ? 0.75 : i === 2 ? 0.65 : 1.6 }); } } };
    if (t < 12) { say(2.7, 0, 'Thunderpaw', 't_help'); say(4.5, 1, 'Big Bjorn', 'b_help'); say(6.3, 2, 'Captain Grumbleton', 'g_help'); say(8.1, this.crew - 1, 'Pip', 'p_help'); if (t0 < 6.3 && t >= 6.3) A.play('foghorn', { vol: 0.9 }); }
    if (t0 < 2.05 && t >= 2.05) { this.hole.visible = true; const p = this.at(-3, roomTop(roomOf(this.D, 'throne')) - 1, 124); A.play('crumble', { vol: 1 }); A.play('boomph', { vol: 1 }); if (vis) g.kick(0.8); for (let i = 0; i < 26; i++) E.soft.add(p[0] + (R() - 0.5) * 9, p[1], p[2] + (R() - 0.5) * 9, (R() - 0.5) * 2, -2 - R() * 4, (R() - 0.5) * 2, 2, 0.3 + R() * 0.3, SNOWC, { grav: 9, drag: 0.3, a: 0.9 }); }
    for (let i = 0; i < this.crew; i++) {
      const f = this.friend(i); if (t < f.at) { if (f.v) f.v.root.visible = false; else f.pip.visible = false; continue; }
      const u = clamp((t - f.at) / 0.5, 0, 1), y = Y + (f.seat || 0) + f.y0 * (1 - u * u), down = u >= 1;
      if (down && !f.landed) {
        f.landed = true; const p = this.at(f.x, Y + (f.seat || 0), f.z), big = f.model === 'thunderpaw';
        if (vis && t < 12) { E.puff(p[0], p[1] + 0.2, p[2], big ? 3 : f.gang ? 0.5 : 1.4, big ? 50 : 14); A.play(big ? 'boomph' : f.gang ? 'pop' : 'thump', { pos: p, vol: f.gang ? 0.6 : 1, pitch: big ? 0.6 : 1 }); if (big) g.kick(0.9); if (f.pip) { A.play('boing', { pos: p, vol: 0.9 }); f.flop = 1; } }
        if (!f.gang) { const c = circle(p[0], p[2], big ? 1.7 : f.pip ? 0.5 : 0.8, p[1] - 1, p[1] + 2.4, { soft: true }); g.world.addDynamic(c); this.cols.push(c); }
        if (f.v) f.v.playEmote(0);
      }
      const jl = J && s.w ? [J.x, J.y + 1, J.z] : J ? [J.x, J.y, J.z] : null;
      if (f.v) {
        f.v.root.visible = vis; if (!vis) continue;
        let yaw = f.yaw; if (s.w && J) yaw = Math.atan2(J.x - ox - f.x, J.z - oz - f.z); f.yw = f.yw === undefined ? yaw : f.yw + Math.atan2(Math.sin(yaw - f.yw), Math.cos(yaw - f.yw)) * Math.min(1, dt * 3);
        if (R() < dt * (f.gang ? 0.22 : 0.05) && down && (!s.w || this.gave)) f.v.playEmote(0);
        f.v.update(dt, { look: s.w || i !== 0 ? jl : [ox - 8, oy + Y + 3, oz + 129], x: ox + f.x, y: oy + y, z: oz + f.z, yaw: f.yw, pitch: 0, speed: 0, grounded: down, vy: down ? 0 : -12, anim: down ? ANIM.idle : ANIM.air, flags: 0, warmth: 1 });
        // (the two on the arms hold on tight)
        if (down && !s.w && i < 2 && this.G.on) { const v = f.v, k = Math.sin(this.t * 9 + i) * 0.06; v.armL.setRot(-1.45 + k, 0, 0.35); v.armR.setRot(-1.45 - k, 0, -0.35); v.body.setRot(0.12 + k * 0.4, 0, 0); }
      } else {
        const n = f.pip; n.visible = vis; if (!vis) continue; f.flop = Math.max(0, (f.flop || 0) - dt * 0.45); const k = f.flop > 0 ? smooth(Math.min(1, f.flop * 2.4)) : 0, hop = Math.abs(Math.sin(this.t * 6)) * (this.gave ? 0.22 : 0.05) * (1 - k);
        n.setPos(f.x, y + hop + k * 0.42, f.z); n.setRot(-u * 0, f.yaw + (s.w ? -0.6 : 0), k * 2.6 + (u < 1 ? (1 - u) * 5 : 0));
      }
    }
    void me;
  }
  // Santa, come to say it himself (he steps off the sleigh while everybody's reading)
  // (out on the steps he minds the sleigh; once Jack's read his letter, he's in the throne room beside it)
  landed() { const g = this.g; if (this.dv.once('landed')) { setTimeout(() => this.dv.inside(this.D) && this.santa && (this.say(this.santa, this.sp, 'Here we are! In you go, I\'ll mind the sleigh. The Eight are having a carrot round the back.'), this.santa.playEmote(0)), 900); setTimeout(() => this.dv.inside(this.D) && g.ui.toast('"Is that... VISITORS? At MY palace? Doors! Somebody get the DOORS!"', 'tip'), 5200); } }
  tickSanta(dt, vis0, out) {
    const vis = this.gave ? vis0 : out, g = this.g, [ox, oy, oz] = this.D.origin; if (!vis) { if (this.santa) this.santa.root.visible = false; return; }
    if (!this.santa) { this.santa = new CharacterView(g, { char: 'jingle' }, { npc: { model: 'santa', look: 0 } }); g.scene.add(this.santa.root); }
    this.sp = this.gave ? [ox + 8.4, oy + Y, oz + 115.4] : [ox - 4.6, oy, oz + 2.6];
    const v = this.santa, J = this.gave ? this.jack() : null, m = g.me && g.me.m; v.root.visible = !g.flight.on; if (g.flight.on) return; const to = J ? [J.x, J.z] : m ? [m.x, m.z] : [ox, oz + 124];
    v.update(dt, { look: J ? [J.x, J.y + 1, J.z] : m ? [m.x, m.y + 1.3, m.z] : null, x: this.sp[0], y: this.sp[1], z: this.sp[2], yaw: Math.atan2(to[0] - this.sp[0], to[1] - this.sp[2]), pitch: 0, speed: 0, grounded: true, anim: ANIM.idle, flags: 0, warmth: 1 });
  }
  // what's worth throwing at just now: a hand that's stuck, or the heart of him
  crystals(s) {
    const G = this.G, out = [], add = (i, x, y, z, h) => { const q = (this.gems ||= [])[i] || (this.gems[i] = { id: 'gem' + i, gem: 1, frozen: false, flags: 0, anim: 0, info: { imp: true, name: '' }, view: { root: { visible: true }, height: h } }); const p = this.at(x, y, z); q.x = p[0]; q.y = p[1] - 0.95; q.z = p[2]; out.push(q); };
    if (s.ph === 3) { if (G.open > 0) add(2, ...GIANT.heart, 1.75); } else G.hands.forEach((H, i) => { if (H.mode === 'stuck' && H.k > 0.5) add(i, H.p[0], Y + 1.35, H.p[2], 1.75); }); return out;
  }
  say(v, at, line) { this.g.ui.bubble({ id: 'santa', talker: true, x: at[0], y: at[1], z: at[2], view: { height: 1.7 } }, null, line, true); }
  // whose line it is, if it isn't Jack's
  speaker(k) { return k.startsWith('s_') && this.santa ? { name: 'Santa', at: this.sp, v: this.santa } : null; }

  // ------------------------------------------------------------------ the end of the show
  topple(dur, here) {
    this.fall = 0; this.fallD = dur; this.breath = null; this.lane.visible = this.mark.visible = false; const g = this.g, A = g.audio; for (const H of this.G.hands) { H.mode = 'drop'; H.t = 0; H.from = [...H.p]; }
    A.play('crumble', { vol: 1 }); A.play('rumble', { vol: 1 }); const p = this.at(...GIANT.heart); g.effects.shatter(p[0], p[1] - 1, p[2] - 1, 4); A.play('shatter', { pos: p, vol: 1 }); if (here) { g.ui.banner(this.D.text.escaped[0], this.D.text.escaped[1]); g.kick(0.8); }
  }
  letter(m, here) {
    const g = this.g; this.gave = true; g.audio.play('twinkle', { vol: 1 }); const J = this.jack(), p = g.players.get(m.by); if (p && J) for (let i = 0; i < 40; i++) { const k = R(); g.effects.glow.add(mix(p.x, J.x, k), mix(p.y + 1.2, J.y + 1.2, k) + Math.sin(k * 3.14) * 1.2, mix(p.z, J.z, k), 0, 0.3, 0, 1 + k, 0.1, GOLD, { grav: -0.1, drag: 1 }); }
    if (here && g.ui.letter) setTimeout(() => { if (g.alive !== false) g.ui.letter(g); }, 700);
  }

  // ------------------------------------------------------------------ every frame
  update(dt, s, vis, lit) {
    const g = this.g, E = g.effects, D = this.D, [ox, oy, oz] = D.origin, me = g.me && g.me.m, cam = g.cam.pos, cz = cam[2] - oz, V = this.V; this.t += dt;
    if (!this.ready) { if (this.dv.inside(D)) this.make(true); else { if (--this.wait <= 0) { this.wait = 4; this.make(); } return; } } const t = this.t;
    // which rooms can be seen
    let ci = D.rooms.findIndex((r) => cz < r.z1); if (ci < 0) ci = D.rooms.length - 1; const open = (i) => { const G = V.gates['g' + i]; return !!G && (G.open || G.k < 1); }; // (gate i is between room i - 1 and room i)
    if (vis) this.rooms.forEach((n, i) => { let v = i === ci; if (i === ci + 1) v = open(i); if (i === ci - 1) v = open(ci); if (i === ci + 2) v = open(ci + 1) && open(ci + 2) && ci < 3; if (i === ci - 2) v = open(ci) && open(ci - 1) && ci > 1; n.visible = v; });
    const out = vis && ci === 0; this.out = out; this.sky.visible = vis && (out || (ci === 1 && open(1))); this.walls.visible = !out || open(1); this.face.visible = out; // (from indoors you'd be looking at the back of it)
    // the doors swing in
    const wantD = s.o.includes('g1') ? 1 : 0; this.doorK += (wantD - this.doorK) * Math.min(1, dt * 1.6); const da = smooth(this.doorK) * 1.72; this.doors[0].setRot(0, -da, 0); this.doors[1].setRot(0, da, 0);
    if (vis) { if (ci <= 1) this.updateMirrors(dt, s, lit); else { lit.crystal0 = lit.crystal1 = 1; } if (ci >= 1 && ci <= 3) this.updateWaltz(dt, s, lit); }
    // the giant and friends
    if (vis && me && me.z - oz > 86 && this.pals.filter(Boolean).length < this.crew && !s.w) { this.warmT = (this.warmT || 0) - dt; if (this.warmT <= 0) { this.warmT = 0.35; let i = 0; while (this.pals[i]) i++; this.friend(i); } }
    // (Jack, in his heap of snow: arms round his knees, looking at his boots, till somebody gives him something to read)
    const J = this.jack(); this.sulk = (this.sulk || 0) + ((s.w && !this.gave && this.fall < 0 ? 1 : 0) - (this.sulk || 0)) * Math.min(1, dt * 3); if (J && s.w && J.anim === ANIM.sled) { const v = J.view, k = this.sulk, h = this.gave ? Math.sin(this.t * 1.3) * 0.05 : 0; v.armL.setRot(mix(-1.5, -1.25, k) + h, 0, mix(0.12, 0.42, k)); v.armR.setRot(mix(-1.5, -1.25, k) - h, 0, mix(-0.12, -0.42, k)); v.body.setRot(mix(-0.05, 0.3, k), 0, 0); v.head.setRot(mix(0.22, 0.5, k), v.head.rot[1] * (1 - k), 0); }
    this.updateGiant(dt, s, vis && ci >= 3, lit); this.tickFriends(dt, vis && ci >= 3, s); this.tickSanta(dt, vis && ci >= 3, out); this.sleigh.visible = !g.flight.on;
    this.heapK += ((s.w && this.fall < 0 ? 1 : this.fall > this.fallD * 0.72 ? 1 : 0) - this.heapK) * Math.min(1, dt * 5); this.heap.visible = this.heapK > 0.03; if (this.heap.visible) this.heap.setScale(this.heapK, Math.max(0.02, this.heapK), this.heapK);
    lit.ride = this.gave ? 1 : 0;
    // out on the steps: a little diamond dust in the air
    if (out && R() < dt * 14) { const p = [cam[0] + (R() - 0.5) * 16, cam[1] + R() * 5, cam[2] + R() * 14]; if (Math.hypot(p[0] - cam[0], p[2] - cam[2]) > 3) E.glow.add(p[0], p[1], p[2], 0.3, -0.35, 0.1, 2.4, 0.045, ICE, { grav: 0, drag: 0.2, a: 0.8 }); }
    if (this.gave && vis && R() < dt * 5) { const p = this.at(D.lift[0] + (R() - 0.5) * 3, Y + 0.4 + R() * 1.6, D.lift[1] + (R() - 0.5) * 3); E.glow.add(p[0], p[1], p[2], 0, 0.4, 0, 1.2, 0.08, GOLD, { grav: 0, drag: 1 }); }
    this.tune(s, vis, me ? me.z - oz : 0);
  }
  // what's playing: the lonely waltz as far as the music box, the party tune once it's wound
  tune(s, vis, z) {
    const g = this.g, here = vis && this.dv.inside(this.D), want = !here ? null : s.bs && !s.w ? null : z > 26 ? (s.b & 1 ? 'party' : 'waltz') : 'sky'; if (want === this.song) return;
    this.song = want; if (want) g.audio.music(want); else if (!this.dv.bossMusic && !(s.bs && !s.w && here)) g.audio.music('village');
  }
  updateMirrors(dt, s, lit) {
    const g = this.g, E = g.effects, D = this.D, t = this.t; let turning = 0;
    for (const q of this.mirrors) { if (q.q === null) continue; const w = this.mirrorYaw(q), a = q.sp.step(w, dt); turning = Math.max(turning, Math.abs(w - a)); q.n.setRot(q.sh.step(0, dt) * 0.12, a, 0); }
    const L = this.light || { pts: [], lit: [], used: [] }, k = clamp(1 - turning * 2.2, 0, 1), y = D.beamY; // (the beam goes out while a mirror's turning, and jumps to where it goes next)
    this.rayMat.alpha = (0.72 + 0.12 * Math.sin(t * 5)) * k;
    this.rays.forEach((n, i) => { const a = L.pts[i], b = L.pts[i + 1]; n.visible = !!b && k > 0.02; if (!n.visible) return; const x0 = i ? a[0] : a[0] + 0.72, dx = b[0] - x0, dz = b[1] - a[1], l = Math.hypot(dx, dz); n.setPos(x0, y, a[1]); n.setRot(0, Math.atan2(dx, dz), 0); n.setScale(1, 1, l); if (R() < dt * 5 && k > 0.8) { const u = R(), p = this.at(x0 + dx * u, y + (R() - 0.5) * 0.15, a[1] + dz * u); E.glow.add(p[0], p[1], p[2], (R() - 0.5) * 0.2, 0.12, (R() - 0.5) * 0.2, 1.1, 0.06, GOLD, { grav: 0, drag: 0.6 }); } });
    const e = L.pts[L.pts.length - 1]; if (e && k > 0.8 && R() < dt * 9) { const p = this.at(e[0], y, e[1]); E.glow.add(p[0], p[1], p[2], (R() - 0.5) * 0.8, R() * 0.6, (R() - 0.5) * 0.8, 0.5, 0.12, GOLD, { grav: 1, drag: 1 }); }
    this.prisms.forEach((q, i) => {
      const on = L.lit.includes(i); if (on && !q.on && q.was !== undefined) { const p = this.at(q.c.x, Y + 1.4, q.c.z); g.audio.play('chime', { pos: p, vol: 0.9, pitch: 1 + i * 0.25 }); E.sparkle(p[0], p[1], p[2], GOLD, 30, 1.4); } q.on = on; q.was = 1; q.k += ((on ? 1 : 0) - q.k) * Math.min(1, dt * 5);
      const m = this.prismGlow[i], f = q.k * (0.85 + 0.15 * Math.sin(t * 4 + i)); m.tint = [1, 1 - 0.08 * f, 1 - 0.42 * f]; m.emissive = [0.75 * f, 0.5 * f, 0.12 * f]; q.n.setRot(0, q.k * t * 0.5, 0); lit['crystal' + i] = 0.1 + 0.9 * q.k;
    });
  }
  updateWaltz(dt, s, lit) {
    const g = this.g, E = g.effects, t = this.t, now = g.now, stop = s.dt || 0; this.boxK += ((s.b & 1 ? 1 : 0) - this.boxK) * Math.min(1, dt * 2);
    for (const q of this.dancers) {
      let [x, z, , tw] = dancerAt(q.i, stop ? stop : now); q.b = stop ? clamp((now - stop) / 2.6, 0, 1) : 0; const b = q.bump.step(0, dt);
      if (stop) { const B = bowAt(q.i), k = smooth(q.b); x = mix(x, B[0], k); z = mix(z, B[1], k); tw += Math.atan2(Math.sin(B[2] + Math.PI / 2 - tw), Math.cos(B[2] + Math.PI / 2 - tw)) * k; } // (side on, so each of them faces the way through, and a bow)
      const bow = stop && q.b >= 1 ? Math.max(0, Math.sin(clamp((now - stop - 2.6 - q.i * 0.12) / 2.2, 0, 1) * Math.PI)) * 0.42 : 0, bob = stop ? (q.b >= 1 ? Math.abs(Math.sin(t * 3.6 + q.i)) * 0.03 : 0) : Math.abs(Math.sin(now * 2.3 + q.i)) * 0.06;
      q.n.setPos(x, Y + bob, z); q.n.setRot(0, tw, (bow || 0) + b * 0.12);
      if (!stop && R() < dt * 0.9) { const p = this.at(x + (R() - 0.5), Y + 0.1, z + (R() - 0.5)); E.glow.add(p[0], p[1], p[2], 0, 0.3, 0, 1, 0.06, ICE, { grav: 0, drag: 1 }); }
    }
    this.windT = Math.max(0, (this.windT || 0) - dt); this.crank.setRot(t * 0.7 + (this.windT > 0 ? (1.6 - this.windT) * 14 : 0) + this.boxK * t * 1.6, 0, 0); this.twirl.setRot(0, t * (1.2 + this.boxK * 2.4), 0); this.twirl.setPos(0, 0.97 + this.boxK * Math.abs(Math.sin(t * 5)) * 0.05, -0.05);
    if (this.boxK > 0.5 && R() < dt * 3) { const b = this.D.boilers[0], p = this.at(b.x + (R() - 0.5), Y + 1.6, b.z); E.glow.add(p[0], p[1], p[2], (R() - 0.5) * 0.6, 0.9, -0.3, 1.8, 0.11, R() < 0.5 ? GOLD : [1, 0.6, 0.8], { grav: -0.1, drag: 0.4 }); }
    lit.boiler0 = 0.25 + 0.75 * this.boxK;
  }
  updateGiant(dt, s, vis, lit) {
    const g = this.g, E = g.effects, A = g.audio, G = this.G, t = this.t, D = this.D, J = this.jack(), me = g.me && g.me.m, [ox, , oz] = D.origin, falling = this.fall >= 0;
    G.on = (!!s.bs && !s.w) || (falling && this.fall < this.fallD * 0.62); const show = vis && G.on; G.root.visible = G.arms.visible = show; G.heart.visible = show; lit.heart = 0; const bk = this.baseK = (this.baseK || 0) + ((G.on ? 1 : 0) - (this.baseK || 0)) * Math.min(1, dt * (falling ? 4 : 1.4)); G.base.visible = vis && bk > 0.03; if (G.base.visible) G.base.setScale(1, bk, 1);
    if (this.rise < 1 && G.on) { this.rise = Math.min(1, this.rise + dt / (SHOW.rise - 0.5)); if (vis) { if (R() < dt * 40) { const a = R() * 6.28, p = this.at(Math.sin(a) * 4, Y + 0.9, GIANT.z - 1.8 + Math.cos(a) * 2.4); E.soft.add(p[0], p[1], p[2], (R() - 0.5) * 2, 3 + R() * 5, -R() * 2, 1.4, 0.35 + R() * 0.3, SNOWC, { grav: 5, drag: 0.8, grow: 1.4, a: 0.7 }); } if (!this.riseS) { this.riseS = 1; A.play('rumble', { vol: 1 }); g.kick(0.5); } } if (this.rise >= 1) { this.riseS = 0; if (vis) { A.play('boomph', { vol: 0.9, pitch: 0.7 }); g.kick(0.6); } } }
    // debris, rings, tossed snowballs carry on whatever he's doing
    this.chunks = this.chunks.filter((q) => { q.t += dt; q.v[1] -= 16 * dt; const n = q.n; let y = n.pos[1] + q.v[1] * dt; if (y < Y + q.r * 0.6) { y = Y + q.r * 0.6; q.v[1] = Math.abs(q.v[1]) * 0.35; q.v[0] *= 0.7; q.v[2] *= 0.7; q.w[0] *= 0.6; q.w[1] *= 0.6; } n.setPos(clamp(n.pos[0] + q.v[0] * dt, -16.4, 16.4), y, clamp(n.pos[2] + q.v[2] * dt, 106.6, 141.4)); n.setRot(n.rot[0] + q.w[0] * dt, n.rot[1] + q.w[1] * dt, 0); const k = Math.min(1, (q.life - q.t) * 2); if (k <= 0) { n.parent.remove(n); return false; } n.setScale(q.r * k); return true; });
    this.waves = this.waves.filter((W) => { W.t += dt; const r = W.t * SHOW.ring.speed; if (r > SHOW.ring.r) { W.n.parent.remove(W.n); return false; } W.n.setScale(Math.max(0.3, r), 22 * (1 - 0.6 * (r / SHOW.ring.r)), Math.max(0.3, r)); if (vis) { const a = R() * 6.28, p = this.at(W.x + Math.cos(a) * r, Y + 0.15, W.z + Math.sin(a) * r); E.soft.add(p[0], p[1], p[2], Math.cos(a) * 1.2, 1 + R(), Math.sin(a) * 1.2, 0.5, 0.18 + R() * 0.12, SNOWC, { grav: 4, drag: 1.5, grow: 1.3, a: 0.55 }); } return true; });
    this.toss = this.toss.filter((q) => { q.t += dt / 0.85; if (q.t >= 1) { q.n.parent.remove(q.n); if (vis) { const p = this.at(...q.b); E.puff(p[0], p[1], p[2], 0.8, 12); A.play('thump', { pos: p, vol: 0.6 }); } return false; } const p = V3(q.a, q.b, q.t); q.n.setPos(p[0], p[1] + Math.sin(q.t * Math.PI) * 4.2, p[2]); q.n.setRot(q.t * 6, 0, 0); q.n.setScale(0.5); return true; });
    if (this.lane.visible) { this.laneT -= dt; const k = this.laneT / this.laneD; this.lane.visible = this.laneT > 0 && show; this.lane.mat.alpha = 0.42 * Math.min(1, (1 - k) * 8) * Math.min(1, this.laneT * 4) * (0.75 + 0.25 * Math.sin(t * 20)); }
    if (this.mark.visible) { this.markT += dt; const k = clamp(this.markT / this.markIn, 0, 1), q = SHOW.slam.r * (1.75 - 0.75 * k); this.mark.setScale(q, 1, q); if (!show || this.markT > this.markIn + 0.3) this.mark.visible = false; }
    const br = this.breath; if (br) { br.t += dt; if (br.t > (br.in || br.ft) + 0.1) this.breath = null; }
    const hide = br ? 1 : 0; this.safeK = (this.safeK || 0) + (hide - (this.safeK || 0)) * Math.min(1, dt * 6); this.safeMat.alpha = this.safeK * (0.6 + 0.3 * Math.sin(t * 8)); for (const n of this.safe) n.visible = show && this.safeK > 0.03;
    if (falling) this.tickFall(dt, vis);
    if (!G.on) return;
    // he breathes, leans, and watches whoever's nearest; a hit on the heart rocks him back
    G.hit = Math.max(0, (G.hit || 0) - dt * 2.5); const up = smooth(this.rise), look = me ? clamp(Math.atan2(me.x - ox, GIANT.z - (me.z - oz)), -0.7, 0.7) : 0; G.look = (G.look || 0) + (look - (G.look || 0)) * Math.min(1, dt * 2.5);
    const inh = br && br.in ? smooth(br.t / br.in) : 0, blow = br && br.ft ? Math.min(1, br.t * 5) : 0, pinned = s.ph === 3, f = falling ? clamp(this.fall / (this.fallD * 0.62), 0, 1) : 0, fe = f * f;
    G.sway = Math.sin(t * 1.1) * 0.025 + (pinned ? Math.sin(t * 7) * 0.02 : 0) + (falling ? Math.sin(t * 34) * 0.03 * (1 - f) : 0);
    G.root.setPos(0, Y + GWAIST - (1 - up) * 15 - fe * 3.4 + Math.sin(t * 1.6) * 0.06, GIANT.z - 1.8); G.root.setRot(0.05 - inh * 0.13 + blow * 0.12 - G.hit * 0.05 + fe * 0.85, Math.PI + G.look * -0.18, G.sway); G.head.setRot(0.18 - inh * 0.4 + blow * 0.2, -G.look * 0.55, G.sway * 1.6);
    // the crystal in his chest: dark till it's bare, then burning gold
    if (G.open > 0) G.open = Math.min(1, G.open + dt * 2); const hk = G.open || 0, pul = 0.8 + 0.2 * Math.sin(t * 6), M = this.shoulder(1), N = this.shoulder(-1), hx = (M[0] + N[0]) / 2, hy = (M[1] + N[1]) / 2, hz = (M[2] + N[2]) / 2;
    G.heart.setPos(hx * 0.5, hy - 2.1 - (falling ? fe : 0), hz - 2.3 - fe * 2); G.heart.setRot(G.root.rot[0] * 0.8, Math.PI, 0); const q = 1 + G.hit * 0.15 + hk * 0.06 * Math.sin(t * 6); G.heart.setScale(q);
    G.hglow.mat.tint = hk > 0 ? [mix(0.3, 1, hk) * (pul + G.hit * 0.6), mix(0.42, 0.95, hk) * (pul + G.hit * 0.6), mix(0.6, 0.75, hk) * pul] : [0.3, 0.42, 0.6]; lit.heart = hk * pul;
    // (hanging back by the door? Nothing will ever get stuck back there)
    if (vis && me && s.ph < 3 && !falling && this.rise >= 1 && me.z - oz < 117.8) { this.farT = (this.farT || 0) + dt; if (this.farT > 7) { this.farT = -14; this.dv.callout(D, 'Step up closer! It can\'t reach you back here'); } } else this.farT = 0;
    // the hands
    for (const H of G.hands) this.tickHand(H, dt, s, up, vis);
    // the blizzard: out of his mouth and all over the floor, except behind the pillars
    if (vis && br && br.ft) for (let i = 0; i < 5; i++) {
      const a = (R() - 0.5) * 2.1 + Math.PI, p = this.at(Math.sin(a) * 1.5, Y + 9.6 - 0.8, GIANT.z - 3.6), v = 15 + R() * 6, fl = 8.8 / (17 / v * 1.05); E.soft.add(p[0], p[1], p[2], Math.sin(a) * v, -fl * (0.55 + R() * 0.6), Math.cos(a) * v, 1.25, 0.26 + R() * 0.25, SNOWC, { grav: 0, drag: 0.15, grow: 2.2, a: 0.5 });
    } else if (vis && br && br.in && R() < dt * 50) { const a = (R() - 0.5) * 2.4 + Math.PI, r = 5 + R() * 5, p = this.at(Math.sin(a) * r, Y + 6 + R() * 4, GIANT.z - 2 + Math.cos(a) * r), to = this.at(0, Y + 9, GIANT.z - 3.4); E.soft.add(p[0], p[1], p[2], (to[0] - p[0]) * 1.6, (to[1] - p[1]) * 1.6, (to[2] - p[2]) * 1.6, 0.55, 0.12, SNOWC, { grav: 0, drag: 0, a: 0.7 }); }
    void J;
  }
  tickHand(H, dt, s, up, vis) {
    const t = this.t, G = this.G, s0 = H.s; H.t += dt; H.hit = Math.max(0, H.hit - dt * 4); H.tip = 0; H.roll = 0; const R0 = [H.rest[0], H.rest[1] + Math.sin(t * 1.6 + s0) * 0.18 - (1 - up) * 12, H.rest[2]], glide = (to, k) => { H.p = V3(H.p, to, Math.min(1, dt * k)); };
    if (H.mode === 'rest') glide(R0, 5);
    else if (H.mode === 'back') { const k = smooth(H.t / 0.7), p = V3(H.from, R0, k); p[1] += Math.sin(k * Math.PI) * 2.6; H.p = p; if (H.t >= 0.7) H.mode = 'rest'; }
    else if (H.mode === 'raise') { // up over your head, a wobble, and down
      const T = [H.to[0], Y + 8.2, H.to[1]], a = Math.min(0.62, H.in * 0.5), fall = 0.17; if (H.t < H.in - fall) { const k = smooth(H.t / a), p = V3(H.from, T, k); p[1] += Math.sin(k * Math.PI) * 1.2 + (k >= 1 ? 0.5 * smooth((H.t - a) / 0.3) : 0); p[0] += k >= 1 ? Math.sin(t * 40) * 0.05 : 0; H.p = p; H.tip = -0.5 * k; } else { const k = clamp((H.t - H.in + fall) / fall, 0, 1); H.p = [T[0], mix(T[1] + 0.5, Y + 0.75, k * k), T[2]]; }
    } else if (H.mode === 'stuck') { const w = H.t > H.dur - 0.7 ? 1 : 0.35; H.roll = Math.sin(t * 22) * 0.05 * w; H.p[1] = Y + 0.75 + (w === 1 ? Math.abs(Math.sin(t * 16)) * 0.08 : 0); }
    else if (H.mode === 'sweepUp') { const a = [-H.dir * SHOW.sweep.x, Y + 0.85, H.z], k = smooth(H.t / (H.in * 0.8)), p = V3(H.from, a, k); p[1] += Math.sin(k * Math.PI) * 3; if (H.t >= H.in) { const u = clamp((H.t - H.in) / H.ft, 0, 1); p[0] = -H.dir * SHOW.sweep.x + H.dir * 2 * SHOW.sweep.x * u; p[1] = Y + 0.85; p[2] = H.z; if (vis) { const q = this.at(p[0], Y + 0.2, p[2] + (R() - 0.5) * 2.6); this.g.effects.soft.add(q[0], q[1], q[2], -H.dir * 2, 1.5 + R() * 2, (R() - 0.5) * 2, 0.7, 0.3, SNOWC, { grav: 4, drag: 1, grow: 1.4, a: 0.6 }); if (!H.wh) { H.wh = 1; this.g.audio.play('gust', { pos: q, vol: 1, pitch: 0.8 }); } } } else H.wh = 0; H.p = p; }
    else if (H.mode === 'stump') { const to = [H.rest[0] * 0.95, Y + 4.6 + Math.sin(t * 6) * 0.15, H.rest[2] - 0.5]; H.p = V3(H.from, to, smooth(H.t / 0.6)); }
    else if (H.mode === 'grow') { const to = [s0 * 6.4, Y + 11.4, 129.6], k = smooth(H.t / 1.2); H.p = V3(H.from, to, k); H.k = Math.max(H.k, smooth((H.t - 0.6) / 1.1)); H.p[0] += Math.sin(t * 30) * 0.05; if (H.t > 0.6 && H.t < 1.7 && vis && R() < dt * 30) { const q = this.at(...H.p); this.g.effects.glow.add(q[0] + (R() - 0.5) * 3, q[1] + (R() - 0.5) * 3, q[2] + (R() - 0.5) * 3, 0, 0, 0, 0.5, 0.14, ICE, { grav: 0, drag: 1 }); } if (H.t > (s0 < 0 ? 2.75 : 3.35)) this.pin(H); }
    else if (H.mode === 'pin') { H.k = 1; const to = [s0 < 0 ? -9.2 : 9.1, Y + (s0 < 0 ? 2.2 : 1.5), 127.6], k = smooth(H.t / 0.35); H.p = V3(H.from, to, k); if (k >= 1) { H.p[0] += Math.sin(t * 23 + s0) * 0.05; H.p[1] += Math.abs(Math.sin(t * 5 + s0)) * 0.14; } if (H.t - dt < 0.35 && H.t >= 0.35 && vis) { const q = this.at(...to); this.g.effects.puff(q[0], q[1], q[2], 1.4, 20); this.g.audio.play('thump', { pos: q, vol: 0.9 }); } }
    else if (H.mode === 'drop') { const k = clamp(H.t / 1.1, 0, 1); H.p = [H.from[0] * (1 - k * 0.2), mix(H.from[1], Y + 0.8, k * k), H.from[2] - k]; }
    const hot = H.mode === 'stuck' ? 1 : 0; H.gk = (H.gk || 0) + (hot - (H.gk || 0)) * Math.min(1, dt * 10); const p = 0.82 + 0.18 * Math.sin(t * 9); H.gem.mat.tint = [mix(0.42, 1.0, H.gk) * p + H.hit * 0.5, mix(0.5, 0.95, H.gk) * p + H.hit * 0.5, mix(0.72, 0.8, H.gk) * p + H.hit * 0.4]; H.gem.setScale(1 + H.gk * (0.22 + 0.1 * Math.sin(t * 9)) + H.hit * 0.3); if (hot && vis && R() < dt * 10) { const q = this.at(H.p[0] + (R() - 0.5) * 1.6, H.p[1] + 1.1, H.p[2] + (R() - 0.5) * 1.6); this.g.effects.glow.add(q[0], q[1], q[2], 0, 1, 0, 0.7, 0.12, GOLD, { grav: 0, drag: 1 }); }
    H.p[0] = clamp(H.p[0], -15.8, 15.8); this.poseArm(H); void G;
  }
  tickFall(dt, vis) {
    const t0 = this.fall, d = this.fallD, g = this.g, E = g.effects; this.fall += dt; const at = (k) => t0 < d * k && this.fall >= d * k;
    if (vis && this.fall < d * 0.62 && R() < dt * 16) { const p = this.at((R() - 0.5) * 6, Y + 3 + R() * 9, GIANT.z - 3); E.chips(p[0], p[1], p[2], 4); g.audio.play('crunch', { pos: p, vol: 0.5, pitch: 0.7 + R() * 0.5 }); }
    if (at(0.62)) { // and that's that: it comes down in a hundred pieces
      for (const [x, y, z, n, s] of [[0, 8, 129, 10, 1.7], [0, 4, 131, 10, 1.5], [-7, 2, 128, 5, 1], [7, 2, 128, 5, 1]]) this.burst(x, Y + y, z, n, s); const p = this.at(0, Y + 1.5, 128); E.puff(p[0], p[1], p[2], 6, 90); E.puff(p[0], p[1] + 3, p[2], 4, 50); E.shatter(p[0], p[1], p[2], 7); g.audio.play('boomph', { vol: 1, pitch: 0.55 }); g.audio.play('shatter', { vol: 1 }); g.audio.play('crumble', { vol: 1 }); if (vis) g.kick(1);
    }
    if (at(1.15)) g.audio.play('fanfare', { vol: 0.8 }); if (this.fall > d * 1.4) this.fall = -1;
  }

  // ------------------------------------------------------------------ prompts
  prompts(opts, at, s, send) {
    if (!this.ready) return;
    const g = this.g, D = this.D, col = g.profile.data.collected || [];
    D.looks.forEach((L, i) => { const d = Math.hypot(at.lx - L.x, at.lz - L.z); if (d < L.r) opts.push({ d: d * (L.gate ? 0.6 : 1), label: { cards: 'Look at the name cards', chair: 'Look at the big chair', frame: 'Look at the golden frame' }[L.id], icon: 'look', act: () => { send('look', { i }); g.ui.dialog(g, { title: LOOK[L.id][0], lines: LOOK[L.id][1] }); } }); });
    if (s.w && !s.gv && this.fall < 0) { const d = Math.hypot(at.lx - D.heap.x, at.lz - D.heap.z); if (d < 4.4) opts.push({ d: d * 0.3, label: [1, 2, 3, 4].every((k) => col.includes('scrap_' + k)) ? 'Give Jack his invitation' : 'Sit with Jack for a bit', icon: 'letter', act: () => send('give') }); }
  }
  // what the boss bar says under his name, and what the camera looks at when he makes his entrance
  info(s, i) { i.kind = SHOW.kind; const n = (s.gh || []).slice(0, 2).filter((h) => h > 0).length; i.sub = s.ph === 3 ? 'Go for the middle!' : n === 1 ? 'one hand to go' : 'two hands to go'; const [x, y, z] = this.at(0, Y, GIANT.z - 1.6); i.cam = { info: i.p.info, x, y, z, view: { height: 13.5 } }; return i; }
}
// a closer look
const LOOK = {
  cards: ['Name cards', ['A card at every place, in the neatest frosty handwriting. "Santa." "Mrs. Claus." "Big Bjorn." "Captain Grumbleton." "Thunderpaw (extra big chair)."', '"The Waddle Gang." "All eight reindeer." A hundred names, and a party hat for everybody, all of it under a hundred winters of frost.', 'Nobody has ever sat here.']],
  chair: ['The big chair', ['The best chair, at the top of the table, with a star on it. The card just says "Me."', 'There\'s a party hat on the seat. It\'s never been worn.']],
  frame: ['The golden frame', ['It\'s been polished every single day. It even has its own little lamp.', 'Inside is one torn scrap of paper: "Dear Jack Frost," it says, in Santa\'s curly writing. And then an enormous splat of cocoa.', 'The top of the invitation! So he DID get his piece. It\'s the only bit he could ever read, and he\'s kept it safe for a hundred winters.', 'You\'ve got the rest of it in your pocket. Somebody ought to give it to him.']],
};
