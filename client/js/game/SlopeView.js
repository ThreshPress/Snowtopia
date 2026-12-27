// Mount Marzipan on your screen (v0.44): the lift, the four slopes, and riding them on a board or on skis. The riding is
// shared/world/slopes.js (the same sums the Room checks); this draws it. Left thumb steers, forward tucks, back brakes.
// Swipe up to jump (at the very lip of a jump it's a Perfect Pop), and in the air swipe left or right to spin, up or down
// to flip, and hold to grab. Everything a slope's made of is built a stretch at a time, while you're on the lift.
import { Node, Material, Instanced } from '../engine/scene.js';
import { GB, withQuality } from '../engine/geometry.js';
import { m4 } from '../engine/math3d.js';
import { SLOPES, SLOPE_IDS, SKI, getSlope, slopeAt, slopePoint, groundAt, across, mogulAt, newRider, stepRider, autoInput, locateOn, trickName, comboWorth, skiKey, medalsOf, LIFT, TOP, SQUARE, FOOT, PIPE_LIP, onTop, liftAt, cableAt, pylons, bumpAt } from '../../../shared/world/slopes.js';
import { FLAG } from '../../../shared/constants.js';
import { atResort } from '../../../shared/sim/Slopes.js';
import { slopeChunk, slopeSet, chunksOf, CHUNK, sweet, letterGeo, gatePole, littleMan, buildBoard, buildSki, buildPole, gondola, pylon, summitSet, skiLift, skiRack, skiMap } from '../assets/procedural/slopes.js';
import { buildPad } from '../assets/procedural/whooshset.js';
import { penguinGeo } from './RollView.js';
import { paintTrailMap } from '../ui/trailmap.js';

const R = Math.random, PI = Math.PI, TAU = PI * 2, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t, sm = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const CONF = [[1, 0.36, 0.5], [0.24, 0.86, 0.52], [1, 0.79, 0.24], [0.24, 0.6, 1]], GOLD = [1, 0.85, 0.35], pick = (a) => a[Math.floor(R() * a.length)];
const ORD = (n) => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
export const skiTime = (t) => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0') + '.' + Math.floor((t % 1) * 10);
const SEE = 330, CABS = 16; // how far down the slope is built and drawn; how many gondolas there are
const GANG = [['#e8364f', 0.62], ['#2fa45a', 0.5], ['#3d9bff', 0.38]]; // the Waddle Gang out for a run: colour, how good

export class SlopeView {
  constructor(game) {
    this.g = game; this.root = new Node(); game.scene.add(this.root); this.t = 0; this.m = m4.create(); this.B = m4.create(); this.me = m4.create(); this.M2 = m4.create();
    this.run = null; this.ride = null; this.sets = {}; this.told = {}; this.rides = new Map(); this.c = {}; this.enabled = false; this.gear = (game.profile.data.ski || {}).gear || 'board';
  }
  get on() { return !!(this.run || this.ride); }
  welcome() { this.enabled = this.g.mode.id === 'freeRoam'; this.stop(); this.root.visible = this.enabled; }
  has(id) { return (this.g.profile.data.collected || []).includes(id); }
  medals() { return medalsOf((k) => this.has(k)); }
  best() { const d = this.g.profile.data; return d.ski || (d.ski = { gear: 'board', best: {} }); }
  low() { return this.g.app.quality === 'low'; }
  geo(k, fn, sn = 0, bevel = 0) { return this.g.assets.cached('ski:' + k, () => withQuality({ bevel }, () => (sn ? fn().smoothNormals(sn) : fn()))); }

  // ------------------------------------------------------------------ what's always there: the lift, and the square at the top
  build() {
    if (this.built) return; this.built = true; const g = this.g, T = g.world.T, W = g.world_view; pylons((x, z) => T.heightAt(x, z));
    this.snow = W.mats.terrain; this.solid = new Material({ toon: 0.04, rim: 0.35, spec: 0.2, castShadow: true }); this.plain = new Material({ toon: 0, rim: 0.4, spec: 0.25, castShadow: false, receiveShadow: false }); this.glow = new Material({ unlit: true, castShadow: false, receiveShadow: false });
    const P = pylons(), yaw = Math.atan2(LIFT.b[0] - LIFT.a[0], LIFT.b[2 - 1] - LIFT.a[1]); this.liftYaw = yaw; this.across = [Math.cos(yaw), -Math.sin(yaw)];
    for (let i = 1; i < P.length - 1; i++) { const h = P[i][1] - T.heightAt(P[i][0], P[i][2]), n = new Node(this.geo('pylon' + Math.round(h), () => pylon(Math.round(h)), 40, 1), this.solid); n.setPos(P[i][0], P[i][1] - Math.round(h) - 0.16, P[i][2]); n.setRot(0, yaw, 0); n.static = true; n.maxDist = 900; this.root.add(n); }
    // the two cables, a thin box each from pylon to pylon, sagging a little
    { const q = new GB(), N = 96, pt = (k, s) => { const c = cableAt(k); return [c[0] + this.across[0] * s * LIFT.side, c[1] + 0.08, c[2] + this.across[1] * s * LIFT.side]; }; for (const s of [-1, 1]) for (let i = 0; i < N; i++) { const a = pt(i / N, s), b = pt((i + 1) / N, s), w = 0.05; for (const [dx, dy] of [[w, 0], [0, w]]) { const o = [this.across[0] * dx, dy, this.across[1] * dx], A = a.map((v, k) => v - o[k]), B = a.map((v, k) => v + o[k]), C = b.map((v, k) => v + o[k]), D = b.map((v, k) => v - o[k]); q.quad(A, B, C, D, [0.2, 0.24, 0.34]); q.quad(D, C, B, A, [0.2, 0.24, 0.34]); } } const n = new Node(g.assets.r.geometry(q.pack()), this.plain); n.maxDist = 900; n.cull = false; this.root.add(n); }
    this.cabs = new Instanced(this.geo('gondola', () => gondola('#ffffff'), 45), this.solid, CABS + 8); this.cabsFar = new Instanced(this.geo('gondolaFar', () => gondola('#ffffff', 1)), this.plain, CABS); this.root.add(this.cabs, this.cabsFar);
    // the top
    this.top = new Node(); this.root.add(this.top); const cs = SLOPE_IDS.map((id) => { const [x, , z, w] = slopePoint(getSlope(id), 3, 0, 0); return [x - TOP.x, z - TOP.z, w, id]; }), S = withQuality({ bevel: W.soft }, () => summitSet(cs)); for (const [q, m] of [[S.g, this.solid], [S.gl, this.glow]]) { const n = new Node(g.assets.r.geometry((q === S.g ? q.smoothNormals(45) : q).pack()), m); n.setPos(TOP.x, TOP.y, TOP.z); n.maxDist = q === S.g ? 420 : 900; n.static = true; this.top.add(n); }
    const put = (k, fn, x, z, rot, p = {}) => { const L = { main: new GB(), ice: new GB(), inside: new GB(), cave: new GB() }; withQuality({ bevel: W.soft }, () => fn(L, p)); const n = new Node(g.assets.r.geometry(L.main.smoothNormals(50).pack()), this.solid); n.setPos(x, TOP.y, z); n.setRot(0, rot, 0); n.maxDist = 420; n.static = true; this.top.add(n); return n; };
    put('lift', skiLift, LIFT.b[0], LIFT.b[1], yaw + PI, { y1: LIFT.yb - TOP.y }); put('rack', skiRack, SQUARE.rack[0], SQUARE.rack[1], SQUARE.rack[2] + PI, { v: 1 }); put('map', skiMap, SQUARE.map[0], SQUARE.map[1], SQUARE.map[2]);
    // the names over the gates, and the trail map on both boards
    for (const [x, z, w, id] of cs) { const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 160; const c = cv.getContext('2d'); c.font = '700 112px Fredoka, "Trebuchet MS", system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.fillStyle = SLOPES[id].col; c.fillRect(0, 0, 1024, 160); c.lineWidth = 16; c.strokeStyle = 'rgba(40,20,50,.75)'; c.strokeText(SLOPES[id].name, 512, 86, 980); c.fillStyle = '#fff'; c.fillText(SLOPES[id].name, 512, 86, 980); const q = new GB(), hw = 5.4 * 0.74; q.quad([hw, 0, 0], [-hw, 0, 0], [-hw, 1.26, 0], [hw, 1.26, 0], [1, 1, 1], 0.5, [[0, 1], [1, 1], [1, 0], [0, 0]]); const n = new Node(g.assets.r.geometry(q.pack()), new Material({ tex: g.assets.r.makeTexture(cv), castShadow: false, receiveShadow: false, toon: 0, rim: 0, amb: 1.4 })); n.setPos(TOP.x + x + Math.sin(w) * -0.62, TOP.y + 4.22, TOP.z + z + Math.cos(w) * -0.62); n.setRot(0, w, 0); n.maxDist = 160; this.top.add(n); }
    const tex = g.assets.r.makeTexture(paintTrailMap(1024, 563)), board = this.g.L.props.find((p) => p.id === 'skiMap'), mat = new Material({ tex, castShadow: false, receiveShadow: false, toon: 0, rim: 0, amb: 1.3 }), mq = new GB(); mq.quad([-2.38, 1.06, 0.1], [2.38, 1.06, 0.1], [2.38, 3.6, 0.1], [-2.38, 3.6, 0.1], [1, 1, 1], 0.5, [[0, 1], [1, 1], [1, 0], [0, 0]]); const mg = g.assets.r.geometry(mq.pack());
    for (const [x, y, z, r] of [[SQUARE.map[0], TOP.y, SQUARE.map[1], SQUARE.map[2]], [board.x, board.y, board.z, board.rot]]) { const n = new Node(mg, mat); n.setPos(x, y, z); n.setRot(0, r, 0); n.maxDist = 90; this.root.add(n); }
    // what a slope's little things are made of
    this.sweets = new Instanced(this.geo('sweet', sweet), new Material({ toon: 0, rim: 0.6, spec: 0.8, emissive: [0.1, 0.06, 0.07], castShadow: false, receiveShadow: false }), 96); this.men = new Instanced(this.geo('man', littleMan, 60), this.plain, 40); this.poles = new Instanced(this.geo('gate', gatePole, 30), new Material({ toon: 0, rim: 0.3, spec: 0.2, castShadow: false, receiveShadow: false }), 48); this.pads = new Instanced(this.geo('pad', buildPad), this.glow, 16);
    this.pengs = new Instanced(g.assets.cached('roll:penguin', () => withQuality({ bevel: 0, detail: 0 }, penguinGeo)), new Material({ toon: 0, rim: 0.7, spec: 0.25, castShadow: false, receiveShadow: false }), 40); this.pboards = new Instanced(this.geo('pboard', () => buildBoard('')), this.plain, 6); this.letters = {}; for (const c of 'SNOW') { const n = new Node(this.geo('L' + c, () => letterGeo(c)), this.glow); n.visible = false; n.cull = false; this.letters[c] = n; this.root.add(n); }
    this.root.add(this.sweets, this.men, this.poles, this.pads, this.pengs, this.pboards); for (const n of [this.sweets, this.men, this.poles, this.pads, this.pboards]) n.visible = false;
    // penguins watching: at the bottom by the arches, and at the top
    this.crowd = []; for (let i = 0; i < 22; i++) { const up = i >= 16; if (up) { const a = 2.2 + (i - 16) * 0.23, x = TOP.x + Math.sin(a) * (TOP.r - 3.4), z = TOP.z + Math.cos(a) * (TOP.r - 3.4); this.crowd.push({ x, y: TOP.y, z, yaw: a + PI, p: i * 1.7, up }); } else { const s = i % 2 ? 1 : -1, x = 121 + Math.floor(i / 2) * 3.1, z = s > 0 ? -23.6 - (i % 3) * 0.8 : -81.2 + (i % 3) * 0.8; this.crowd.push({ x, y: T.heightAt(x, z), z, yaw: s > 0 ? PI : 0, p: i * 1.7, up }); } }
  }

  // ------------------------------------------------------------------ building a slope, a stretch at a time
  set(id) { return this.sets[id] || (this.sets[id] = { id, C: getSlope(id), chunks: [], used: this.t }); }
  chunk(S, k) {
    if (S.chunks[k]) return S.chunks[k]; const r = this.g.assets.r, T = this.g.world.T, c = { nodes: [], s0: k * CHUNK, s1: (k + 1) * CHUNK, box: null }, main = new Node(r.geometry(slopeChunk(S.C, k, T).pack()), this.snow); main.order = -1; c.nodes.push(main);
    const q = withQuality({ bevel: 0 }, () => slopeSet(S.C, k, T)); if (q.g.count) c.nodes.push(new Node(r.geometry(q.g.smoothNormals(38).pack()), this.solid)); if (q.gl.count) c.nodes.push(new Node(r.geometry(q.gl.pack()), this.glow)); for (const n of c.nodes) { n.static = true; n.maxDist = 2000; this.root.add(n); } return (S.chunks[k] = c);
  }
  // make what's needed: how: at most n stretches now. from: how far down you are. Says whether there was anything to do.
  want(id, from, n) { const S = this.set(id), N = chunksOf(S.C), k0 = Math.max(0, Math.floor((from - 30) / CHUNK)), k1 = Math.min(N - 1, Math.floor((from + SEE) / CHUNK)); S.used = this.t; let made = 0; for (let k = k0; k <= k1 && made < n; k++) if (!S.chunks[k]) { this.chunk(S, k); made++; } return made; }
  drop(id) { const S = this.sets[id]; if (!S) return; for (const c of S.chunks) if (c) for (const n of c.nodes) { this.root.remove(n); this.g.assets.r.deleteGeometry(n.geo); } delete this.sets[id]; }
  show() {
    const p = this.g.cam.pos, me = this.run; for (const id in this.sets) { const S = this.sets[id], mine = me && me.id === id; S.chunks.forEach((c) => { if (!c) return; let v; if (mine) v = c.s1 > me.r.s - 60 && c.s0 < me.r.s + SEE + 30; else { const m = slopeAt(S.C, (c.s0 + c.s1) / 2, this.c); v = Math.hypot(m.x - p[0], m.z - p[2]) < (this.run ? 150 : 330); } for (const n of c.nodes) n.visible = v; }); }
  }

  // ------------------------------------------------------------------ the Room says
  on_ski(m) {
    const g = this.g, me = g.me; if (!me || !this.enabled) return; const mine = m.id === undefined || m.id === me.id;
    if (m.k === 'lift') { this.build(); this.stop(); this.ride = { up: !!m.up, t0: m.t0 }; me.m.sled = false; this.busy(); g.rig.yaw = this.liftYaw + (m.up ? 0 : PI); g.rig.pitch = -0.1; this.placeLift(0); g.audio.play('bell', { vol: 0.5 }); g.audio.play('whee', { vol: 0.4 }); if (this.once('skilift')) g.ui.toast('The Gumdrop Express! Have a look round on the way up', 'tip', undefined, true); }
    else if (m.k === 'top' || m.k === 'foot') { this.stop(); g.audio.play('ding', { vol: 0.6 }); if (m.k === 'top' && this.once('skitop')) g.ui.toast('Four gates, four slopes. Pick one and drop in!', 'tip', undefined, true); }
    else if (m.k === 'grid') this.begin(m);
    else if (m.k === 'tr') { const p = g.players.get(m.id); if (p) p.skiT = { w: m.w, t: 0 }; }
    else if (m.k === 'end') { if (mine) this.finished(m); else { const p = g.players.get(m.id); if (p) g.ui.feed && g.ui.feed(`${p.info.name}: ${SLOPES[m.slope].name} in ${skiTime(m.time)}, ${m.score} points`, ''); } }
    else if (m.k === 'over') g.ui.toast('Time for a hot chocolate! Have another go whenever you like', 'tip', undefined, true);
    else if (m.k === 'off') this.stop();
  }
  once(k) { const d = this.g.profile.data, t = d.tips || (d.tips = {}); if (t[k]) return false; t[k] = 1; this.g.profile.save(); return true; }
  busy() { const g = this.g; g.endScope && g.endScope(); if (g.me.building) g.cancelBuild ? g.cancelBuild() : g.toggleBuild(); g.ui.closeModal && g.ui.closeModal(); }

  begin(m) {
    const g = this.g, me = g.me; this.build(); const row = m.who.find((q) => q[0] === me.id) || [me.id, 0, this.gear]; if (this.run && this.run.h === m.h) { this.run.who = m.who; return; } this.stop(true);
    const C = getSlope(m.id), r = newRider(row[2], row[1]); this.gear = row[2]; this.best().gear = row[2]; this.want(m.id, 0, 12); for (const id in this.sets) if (id !== m.id && this.t - this.sets[id].used > 20) this.drop(id);
    this.run = { h: m.h, id: m.id, C, t0: m.t0, who: m.who, r, beep: 4, end: null, streak: 0, combo: [], shown: 0, splits: [], cam: null, squash: 0, spin: 0, flip: 0, tum: 0, up: [0, 1, 0], air: 0, heading: 0, bob: 0, got: 0 };
    this.gang(m); me.m.sled = false; this.busy(); this.fill(); this.place(0); this.camera(0, true); g.ui.skiHud && g.ui.skiHud(this.hud()); if (g.ui.irisIn) g.ui.irisIn(); g.ui.hush(2); if (this.once('ski_' + m.id)) { const h = g.ui.held; g.ui.held = null; g.ui.banner(SLOPES[m.id].name, SLOPES[m.id].say); g.ui.held = h; } g.ui.hush(true);
    const T = g.ui.isTouch; if (this.once('ski1')) setTimeout(() => this.run && g.ui.toast(T ? 'Left thumb steers. Push up to go faster!' : 'A and D steer, W to go faster, S to brake', 'tip', undefined, true), 900);
  }
  stop(soft) {
    const g = this.g; if (!this.on) return; const v = g.me && g.me.view; this.run = null; this.ride = null; this.cab = null; g.cam.up = null; g.cam.roll = 0; if (v) { v.root.frame = null; v.root.dirty = true; this.ungear(v); }
    if (this.built) { for (const n of [this.sweets, this.men, this.poles, this.pads, this.pboards]) n.visible = false; for (const c in this.letters) this.letters[c].visible = false; } this.pals = null; g.env.nearFade = 1.4; if (!soft) { g.ui.hush && g.ui.hush(false); g.ui.raceBar && g.ui.raceBar(null); g.ui.skiHud && g.ui.skiHud(null); }
  }
  // three of the Waddle Gang come along if you're on your own (just for fun: they're not in the medals)
  gang(m) { const n = m.who.length > 1 ? 0 : this.low() ? 2 : 3; this.pals = []; const used = new Set(m.who.map((q) => q[1])); let slot = 0; for (let i = 0; i < n; i++) { while (used.has(slot)) slot++; used.add(slot); this.pals.push({ r: newRider('board', slot), skill: GANG[i][1], c: GANG[i][0], M: m4.create(), up: [0, 1, 0], spin: 0, flip: 0, seed: R() * 9, acc: 0 }); } }

  // sweets, gates, arrows, snowmen and letters for this slope
  fill() {
    const { C, r } = this.run, M = this.m; const put = (N, list, fn) => { let i = 0; for (const o of list) { if (i >= N.max) break; fn(o, i); i++; } N.count = i; N.visible = i > 0; };
    put(this.poles, C.gates.flatMap((q, k) => [[q, k, -1], [q, k, 1]]), ([q, k, s], i) => { const [x, y, z, w] = slopePoint(C, q.s, q.q + s * (q.w / 2 + 0.2), 0); m4.compose(M, x, y, z, 0, w + PI, 0, 1, 1, 1); const c = k % 2 ? [0.3, 0.62, 1.25] : [1.25, 0.32, 0.4]; this.poles.set(i, M, ...c); });
    put(this.pads, C.zooms, (q, i) => { const n = this.lay(C, q.s, q.q, 0.05); m4.copy(M, n); this.pads.set(i, M); });
    this.placeMen(); this.placeSweets(); for (const l of C.letters) { const n = this.letters[l.c], [x, y, z, w] = slopePoint(C, l.s, l.q, l.h); n.setPos(x, y, z); n.setRot(0, w + PI, 0); n.visible = true; } void r;
  }
  placeMen() { const { C, r } = this.run, M = this.m; C.men.forEach((q, i) => { const p = q.p || (q.p = slopePoint(C, q.s, q.q, 0)), s = r.men[i] ? 0.001 : 1; m4.compose(M, p[0], p[1] - (r.men[i] ? 50 : 0.05), p[2], 0, p[3] + (i % 5 - 2) * 0.2, 0, s, s, s); this.men.set(i, M); }); this.men.count = C.men.length; this.men.visible = C.men.length > 0; }
  placeSweets() { const { C, r } = this.run, M = this.m, t = this.t; let n = 0; for (let i = 0; i < C.candies.length && n < 96; i++) { const q = C.candies[i]; if (r.got[i] || q.s < r.s - 6 || q.s > r.s + 170) continue; const p = q.p || (q.p = slopePoint(C, q.s, q.q, q.h)); m4.compose(M, p[0], p[1] + Math.sin(t * 3 + i) * 0.06, p[2], 0, t * 2.6 + i * 0.5, 0, 1.25, 1.25, 1.25); this.sweets.set(n++, M); } this.sweets.count = n; this.sweets.visible = n > 0; }
  // a frame lying on the snow at (s, q), pointing down the slope
  lay(C, s, q, up = 0, o = this.B) { const a = slopePoint(C, s - 0.8, q, 0), b = slopePoint(C, s + 0.8, q, 0), c = slopePoint(C, s, q - 0.6, 0), d = slopePoint(C, s, q + 0.6, 0), p = slopePoint(C, s, q, up); return this.frame(o, p, [b[0] - a[0], b[1] - a[1], b[2] - a[2]], cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - d[0], c[1] - d[1], c[2] - d[2]])); }
  // a 4x4 from a place, which way is forward and which way is up
  frame(o, p, f, u) { const X = norm(cross(u, f)), Y = norm(u), Z = cross(X, Y); for (let k = 0; k < 3; k++) { o[k] = X[k]; o[4 + k] = Y[k]; o[8 + k] = Z[k]; o[12 + k] = p[k]; } o[3] = o[7] = o[11] = 0; o[15] = 1; return o; }

  // ------------------------------------------------------------------ riding (Game.updateMe)
  drive(dt, inp, jump) {
    if (this.ride) return this.placeLift(dt); const g = this.g, Q = this.run, r = Q.r, C = Q.C, A = g.audio, E = g.effects, m = g.me.m, t = g.now - Q.t0, P = inp.pressed;
    const n = t < -3 ? 3 : t < 0 ? Math.ceil(-t) : 0; if (n !== Q.beep) { if (n < 3 || Q.beep === 4) A.play(n ? 'raceBeep' : 'raceGo', { vol: 0.8 }); Q.beep = n; if (!n) { A.play('whee', { vol: 0.6 }); E.confetti(m.x, m.y + 4, m.z, CONF, 26, 3, 6); } }
    const hold = !!(inp.throwHeld || inp.block); this.hold = hold; this.mz = inp.mz; let trick = null; if (P.has('rollL')) trick = 'L'; else if (P.has('rollR')) trick = 'R'; else if (P.has('swipeDown')) trick = 'D'; const flying = r.air && !(r.lipT < SKI.popT && !r.wall); if (jump && flying) { trick = 'U'; jump = false; }
    // (on a keyboard: hold A or D and press Space in the air to spin, W or S to flip)
    if (trick === 'U' && !g.ui.isTouch) trick = inp.mx < -0.4 ? 'L' : inp.mx > 0.4 ? 'R' : inp.mz < -0.4 ? 'D' : 'U';
    if (trick && !r.air && r.rail < 0 && trick !== 'U') { if (trick === 'D') trick = null; else if (!this.near(r, C)) trick = null; }
    let left = Math.min(dt, 0.1); while (left > 1e-5) { const h = Math.min(left, 1 / 90); left -= h; stepRider(r, { x: clamp(inp.mx, -1, 1), y: clamp(inp.mz, -1, 1), jump, trick, grab: hold && r.air > 0, soak: hold }, h, C, t >= 0); jump = false; trick = null; if (r.ev.length) { for (const e of r.ev) this.event(e); r.ev.length = 0; } }
    // how you did against your best run, five times on the way down
    { const k = Math.floor(clamp(r.s / C.finish, 0, 1) * 10), b = (this.best().best[Q.id] || {}).g; if (k > Q.splits.length && k < 10) { Q.splits.push(Math.round(t * 100) / 100); if (b && b[k - 1] && k % 2 === 0) { const d = t - b[k - 1]; g.ui.skiSplit && g.ui.skiSplit(d); } } }
    if (r.rail >= 0) { if (R() < dt * 70) E.glow.add(m.x, m.y + 0.05, m.z, m.vx * 0.5 + (R() - 0.5) * 5, 1 + R() * 3, m.vz * 0.5 + (R() - 0.5) * 5, 0.35, 0.07, pick([GOLD, [1, 1, 1], [1, 0.5, 0.6]]), { grav: 9, drag: 0.6 }); if (this.t - (this.grindT || -9) > 0.16) { this.grindT = this.t; A.play('skate', { vol: 0.5, pitch: 1.5 }); } }
    if (r.rush > 0) for (let i = 0; i < 2; i++) if (R() < dt * 45) E.glow.add(m.x + (R() - 0.5) * 0.8, m.y + R() * 1.4, m.z + (R() - 0.5) * 0.8, m.vx * 0.35, 0.6, m.vz * 0.35, 0.6, 0.13, pick([[1, 0.45, 0.75], GOLD, [0.5, 0.9, 1]]), { grav: -0.5, drag: 1 });
    // what comes off the edges: a rooster tail when you carve, a fine cloud when you're flat out
    if (!r.air && r.rail < 0 && r.v > 7) { const hard = clamp(Math.abs(r.vq) / 11 + (inp.mz < -0.45 && r.s < C.finish ? 0.8 : 0) + (r.done ? clamp(r.v / 14, 0, 1) : 0), 0, 1.4), c = slopeAt(C, r.s, this.c), sx = -Math.cos(c.yaw), sz = Math.sin(c.yaw), sg = Math.sign(r.vq) || 1; if (R() < dt * (18 + 95 * hard)) for (let i = 0; i < 1 + hard * 2; i++) E.soft.add(m.x - m.vx * 0.02 + (R() - 0.5) * 0.4, m.y + 0.06, m.z - m.vz * 0.02 + (R() - 0.5) * 0.4, m.vx * 0.42 - sx * sg * hard * (3 + R() * 4), 1.1 + hard * (1.4 + R() * 2.4), m.vz * 0.42 - sz * sg * hard * (3 + R() * 4), 0.45 + hard * 0.3, 0.13 + hard * 0.12, [0.93, 0.97, 1], { grav: 7, drag: 1.1, grow: 1.3, a: 0.62 }); if (hard > 0.55 && this.t - (this.carveT || -9) > 0.3) { this.carveT = this.t; A.play('skate', { vol: 0.32, pitch: 0.75 + R() * 0.15 }); } }
    this.pack(dt, t); this.place(dt); if (g.ui.skiHud) g.ui.skiHud(this.hud());
  }
  // about to leave the snow? Then a spin can be asked for a moment early
  near(r, C) { return C.kicks.some((k) => r.s > k.s - k.len - r.v * 0.25 && r.s < k.s && Math.abs(r.q - k.q) < k.w + 0.5) || (slopeAt(C, r.s, this.c).pipe > 0.5 && Math.abs(r.q) > 7); }
  // little coloured flecks thrown off you (not glowing ones: over bright snow those go white)
  fleck(x, y, z, cols, n, v) { const E = this.g.effects, m = this.g.me.m; for (let i = 0; i < n; i++) { const a = R() * TAU, u = v * (0.35 + R() * 0.65); E.soft.add(x, y, z, m.vx * 0.72 + Math.cos(a) * u, 1 + R() * v, m.vz * 0.72 + Math.sin(a) * u, 0.5 + R() * 0.3, 0.07 + R() * 0.06, cols[i % cols.length], { grav: 8, drag: 0.8, a: 1 }); } }
  jolt(k) { if (!this.g.app.settings.get('reducedMotion')) this.jo = Math.min(1.2, (this.jo || 0) + k); }
  event(e) {
    const g = this.g, Q = this.run, r = Q.r, A = g.audio, E = g.effects, m = g.me.m, T = g.ui.isTouch, at = [m.x, m.y + 2, m.z];
    switch (e.k) {
      case 'hop': A.play('jump', { vol: 0.5, char: g.me.info.char }); break;
      case 'off': A.play('jump2', { vol: 0.7 }); A.play('whee', { vol: 0.7, pitch: 0.95 + R() * 0.2 }); this.fleck(m.x, m.y, m.z, [[1, 1, 1], [0.86, 0.93, 1]], 14, 3); this.jolt(0.3); this.whee = 1; if (this.once('ski2')) g.ui.toast(T ? 'In the air, swipe left or right to spin, up or down to flip!' : 'In the air: Space to flip, with A or D to spin', 'tip', undefined, true); else if (this.once('ski3')) g.ui.toast(T ? 'Hold your right thumb down in the air to grab your board!' : 'Hold the mouse button in the air to grab!', 'tip', undefined, true); break;
      case 'start': A.play('jump2', { vol: 0.35, pitch: 1.35 + R() * 0.2 }); g.send({ t: 'ski', a: 'tr', k: e.d }); break;
      case 'turn': A.play('twinkle', { vol: 0.35, pitch: 0.9 + e.n * 0.16 }); if (e.n > 1) g.ui.float(e.what === 'spin' ? String(e.n * 360) + '!' : ['', '', 'Double!', 'Triple!', 'Quad!'][Math.min(4, e.n)], ...at, '#7dffe0'); break;
      case 'trick': { const w = trickName(e.t); Q.combo.push(w); if (e.t[0] === 'pop') { A.play('spring', { vol: 0.5, pitch: 1.2 }); g.ui.float('Perfect pop!', ...at, '#ffe08a'); this.fleck(m.x, m.y + 0.2, m.z, [[1, 0.72, 0.1], [1, 0.9, 0.5]], 16, 3.4); } else if (e.t[0] === 'grab') this.grabT = 0.2; break; }
      case 'bank': g.send({ t: 'ski', a: 'bank', l: e.list, r: e.rush ? 1 : 0 }); g.ui.skiBank && g.ui.skiBank(e, this.words(e.list)); Q.combo = []; A.play(e.total > 2500 ? 'achieve' : e.total > 700 ? 'streak' : 'coin', { vol: e.total > 700 ? 0.6 : 0.4 }); if (e.total > 1500) { this.fleck(m.x, m.y + 0.8, m.z, [[1, 0.72, 0.1], [1, 0.36, 0.5], [0.3, 0.7, 1]], 30, 5); this.jolt(0.25); } break;
      case 'rail': A.play('tink', { vol: 0.8, pitch: 0.8 }); A.play('zoom', { vol: 0.35 }); this.fleck(m.x, m.y + 0.1, m.z, [[1, 0.72, 0.1], [1, 0.9, 0.6]], 12, 3); break;
      case 'offrail': A.play('jump', { vol: 0.35, char: g.me.info.char }); break;
      case 'land': { const h = clamp((e.hard - 2) / 14, 0, 1); A.play('land', { vol: 0.4 + h * 0.4 }); if (e.air > 0.5) { E.puff(m.x, m.y, m.z, 0.5 + h * 0.6, 6 + h * 14); this.fleck(m.x, m.y + 0.1, m.z, [[1, 1, 1], [0.86, 0.93, 1]], 12 + h * 18, 4 + h * 3); this.jolt(0.2 + h * 0.4); Q.squash = 0.4 + h * 0.6; } if (e.did) { A.play('zoom', { vol: 0.5, pitch: 1.2 }); this.fleck(m.x, m.y + 0.3, m.z, [[0.1, 0.8, 0.7], [0.5, 1, 0.9]], 16, 4); } break; }
      case 'tumble': A.play('boomph', { vol: 0.8 }); A.play('bonk', { vol: 0.6 }); E.puff(m.x, m.y, m.z, 1.5, 40); E.starBurst && E.starBurst(m.x, m.y + 1, m.z, [[1, 0.85, 0.35], [1, 1, 1]], 12, 4, 0.14, 0.8); g.ui.float(pick(['Oof!', 'Snow angel!', 'Wipeout!', 'Pfff!']), ...at, '#dff3ff', true); Q.tum = 1; Q.combo = []; g.ui.skiLost && g.ui.skiLost(); break;
      case 'zoom': A.play('zoom', { vol: 0.65 }); this.jolt(0.3); this.fleck(m.x, m.y + 0.3, m.z, [[0.1, 0.6, 1], [0.4, 0.95, 1]], 18, 4); this.whee = Math.max(this.whee || 0, 0.7); break;
      case 'rush': A.play('fanfare', { vol: 0.5 }); A.play('zoom', { vol: 0.8, pitch: 0.8 }); this.jolt(0.5); this.fleck(m.x, m.y + 0.8, m.z, [[1, 0.35, 0.65], [1, 0.8, 0.2], [0.4, 0.8, 1]], 40, 6); g.ui.toast('SUGAR RUSH! Everything\'s worth double', 'good', undefined, true); break;
      case 'candy': Q.streak = this.t - (Q.candyT || -9) < 0.7 ? Math.min(14, Q.streak + 1) : 0; Q.candyT = this.t; Q.got++; A.play('coin', { vol: 0.34, pitch: 0.95 + Q.streak * 0.05 }); { const p = Q.C.candies[e.i].p || [m.x, m.y + 0.9, m.z]; this.fleck(p[0], p[1], p[2], [[1, 0.2, 0.36], [1, 1, 1], [1, 0.55, 0.68]], 9, 2.6); } break;
      case 'letter': A.play('achieve', { vol: 0.6, pitch: 0.9 + Object.keys(r.letters).length * 0.08 }); this.letters[e.c].visible = false; this.fleck(m.x, m.y + 1, m.z, [[1, 0.2, 0.36], [1, 1, 1], [1, 0.8, 0.2]], 26, 5); g.ui.float(e.c + '!', ...at, '#ff8fb0', true); break;
      case 'gate': { const o = Q.C.gates[e.i]; if (e.yes) { A.play('ding', { vol: 0.45, pitch: 0.8 + Math.min(10, e.n) * 0.07 }); this.tint(e.i, 0.35, 1.25, 0.45); if (e.every) { A.play('streak', { vol: 0.7 }); g.ui.float('Every gate!', ...at, '#8dffb0', true); } } else this.tint(e.i, 0.4, 0.42, 0.5); void o; break; }
      case 'man': { const p = Q.C.men[e.i].p; A.play('poof', { vol: 0.6 }); A.play('giggle', { vol: 0.35 }); E.puff(p[0], p[1] + 0.6, p[2], 0.9, 22); E.chips(p[0], p[1] + 0.5, p[2], 5); g.ui.float(pick(['Pardon me!', 'Whoops!', 'Poof!', 'Sorry!']), p[0], p[1] + 1.8, p[2], '#dff3ff'); this.placeMen(); break; }
      case 'soak': A.play('bounce', { vol: 0.22, pitch: 1 + Math.min(12, e.n) * 0.06 }); Q.squash = Math.max(Q.squash, 0.5); if (e.n === 4) g.ui.float('Smooth!', ...at, '#8dffb0'); break;
      case 'bump': A.play('bounce', { vol: 0.4, pitch: 0.7 }); this.jolt(0.22); if (this.once('ski4')) g.ui.toast(T ? 'Gumdrops! Push up (or hold your right thumb) to soak them up' : 'Gumdrops! Hold W to soak them up', 'tip', undefined, true); break;
      case 'finish': A.play('eventWin', { vol: 0.8 }); for (let i = 0; i < 3; i++) E.confetti(m.x + (R() - 0.5) * 5, m.y + 4, m.z + (R() - 0.5) * 5, CONF, 30, 4, 7); this.cheer = this.t + 6; break;
    }
  }
  tint(i, ...c) { for (const s of [0, 1]) { const o = (i * 2 + s) * 20; this.poles.data[o + 16] = c[0]; this.poles.data[o + 17] = c[1]; this.poles.data[o + 18] = c[2]; } this.poles.needsUpload = true; }
  words(list) { const o = []; for (const t of list) { const w = trickName(t); if (w) o.push(w); } return o; }
  hud() { const Q = this.run, r = Q.r, c = r.combo, w = c ? comboWorth(c.list, c.rush) : null; return { score: r.score, let: r.letters, sugar: r.rush > 0 ? r.rush / SKI.rushT : r.sugar, rush: r.rush > 0, col: SLOPES[Q.id].col, combo: w && w.total ? { words: this.words(c.list), pts: w.pts, mult: w.mult * (c.rush ? 2 : 1), t: clamp(c.t / SKI.link, 0, 1) } : null }; }

  // where you are, for everything else in the game, and which way up
  place(dt) {
    const g = this.g, Q = this.run, r = Q.r, C = Q.C, m = g.me.m, c = slopeAt(C, r.s, this.c), o = across(c, r.q, [0, 0]), x = c.x - Math.cos(c.yaw) * o[0], z = c.z + Math.sin(c.yaw) * o[0], y = r.y ?? groundAt(C, r.s, r.q);
    const bump = r.air || r.rail >= 0 ? 0 : mogulAt(C, r.s, r.q); Q.bob += (bump - Q.bob) * Math.min(1, dt * 30 || 1); m.x = x; m.y = y + Q.bob; m.z = z; const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw), sx = -fz, sz = fx, slide = r.vq * (c.pipe > 0.5 && !r.air ? Math.cos(clamp((Math.abs(r.q) - 4.2) / 6, 0, 1.4)) : 1);
    m.vx = fx * r.v + sx * slide; m.vz = fz * r.v + sz * slide; m.vy = r.vy; m.grounded = !r.air; m.airT = 0; m.coyote = 0; m.jumps = 0; m.landed = 0; m.bump = null; m.carve = 0; m.sled = false; g.me.yaw = Math.atan2(m.vx, m.vz) || c.yaw; if (r.v < 0.5) g.me.yaw = c.yaw;
  }
  // what a rider's body is standing on: the snow's own tilt on the ground, easing to straight up in the air
  basis(r, C, S, dt, p) {
    const c = slopeAt(C, r.s, this.c), e = 0.6; let n; if (r.wall) n = [Math.cos(c.yaw) * Math.sign(r.wall) * 0.75, 0.66, -Math.sin(c.yaw) * Math.sign(r.wall) * 0.75]; else if (r.air) n = [0, 1, 0]; else { const a = slopePoint(C, r.s - e, r.q, 0), b = slopePoint(C, r.s + e, r.q, 0), l = slopePoint(C, r.s, r.q - e, 0), q = slopePoint(C, r.s, r.q + e, 0); n = norm(cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [l[0] - q[0], l[1] - q[1], l[2] - q[2]])); if (n[1] < 0) n = n.map((v) => -v); if (r.rail >= 0) n = [0, 1, 0]; }
    const k = dt ? Math.min(1, dt * (r.air ? 4 : 16)) : 1; for (let i = 0; i < 3; i++) S.up[i] += (n[i] - S.up[i]) * k; const v = Math.max(4, r.v), sl = clamp(r.vq / v, -1.1, 1.1), sx = -Math.cos(c.yaw), sz = Math.sin(c.yaw), fx = Math.sin(c.yaw), fz = Math.cos(c.yaw); let f = [fx + sx * sl, r.air ? clamp(r.vy / v * 0.35, -0.5, 0.5) : c.gy, fz + sz * sl]; if (r.wall) f = [fx + sx * r.wall * 0.001, r.vy > 0 ? 0.55 : -0.55, fz]; else if (c.pipe > 0.5 && !r.air) { const a = slopePoint(C, r.s, r.q, 0), b = slopePoint(C, r.s + r.v * 0.04, r.q + r.vq * 0.04, 0); f = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; if (Math.hypot(...f) < 0.01) f = [fx, 0, fz]; }
    S.f = S.f || f; const fl = Math.hypot(...f) || 1; for (let i = 0; i < 3; i++) S.f[i] += (f[i] / fl - S.f[i]) * (dt ? Math.min(1, dt * 14) : 1); return this.frame(S.M || (S.M = m4.create()), p, S.f, S.up);
  }

  // ------------------------------------------------------------------ boards, skis, and standing on them
  gearFor(view, gear, look) {
    const k = gear + ':' + (look || ''); if (view.skiK === k) return view.skiN; this.ungear(view); view.skiK = k; const mat = this.plain || (this.plain = new Material({ toon: 0, rim: 0.4, spec: 0.25, castShadow: false, receiveShadow: false })), N = (view.skiN = { gear, root: [], own: [] });
    const shadow = this.solid || mat; if (gear === 'board') { const b = new Node(this.geo('board' + look, () => buildBoard(look)), shadow); view.root.add(b); N.board = b; N.own.push([view.root, b]); }
    else { for (const s of [1, -1]) { const b = new Node(this.geo('ski' + look, () => buildSki(look)), shadow); view.root.add(b); N[s > 0 ? 'L' : 'R'] = b; N.own.push([view.root, b]); } for (const [arm, s] of [[view.armL, 1], [view.armR, -1]]) { const p = new Node(this.geo('pole', buildPole), mat), h = view.rig.hand || [0, -0.35, 0]; p.setPos(Math.abs(h[0]) * (h[0] < 0 ? -1 : 1) * s, h[1], h[2]); arm.add(p); N.own.push([arm, p]); N['P' + (s > 0 ? 'L' : 'R')] = p; } }
    view.hand.visible = false; return N;
  }
  ungear(view) { if (!view.skiN) return; for (const [p, n] of view.skiN.own) p.remove(n); view.skiN = null; view.skiK = null; view.hand.visible = true; for (const k of ['legL', 'legR']) { view[k].scale[1] = 1; view[k].dirty = true; } }
  // pose somebody: M is where their board is and which way it points; o: { crouch, lean, spin, flip, grab, air, whee, tumble, sway }
  stand(view, M, gear, look, o) {
    const N = this.gearFor(view, gear, look), b = view.base, n = view.root, board = gear === 'board', hip = Math.max(0.12, b.legL[1]), cr = clamp(o.crouch, 0, 1), legK = 1 - 0.52 * cr, lift = 0.075, tuckUp = (o.grab ? 0.16 : 0) + 0.06 * o.air, drop = hip * 0.52 * cr;
    // round your middle for spins and flips, and the board edge-on into a turn
    const F = this.F || (this.F = m4.create()), G = this.G || (this.G = m4.create()), h = 0.62; m4.compose(F, 0, h, 0, o.flip || 0, 0, 0, 1, 1, 1); m4.compose(G, 0, -h, 0, 0, 0, 0, 1, 1, 1); m4.mul(this.M2, F, G); const X = this.X || (this.X = m4.create()); m4.compose(F, 0, 0, 0, 0, o.spin || 0, 0, 1, 1, 1); m4.mul(X, this.M2, F); m4.compose(F, 0, 0, 0, 0, 0, (o.lean || 0) * -0.42 + (o.tumble || 0), 1, 1, 1); m4.mul(this.M2, F, X); n.frame = n.frame || m4.create(); m4.mul(n.frame, M, this.M2); n.setPos(0, 0, 0); n.setRot(0, board ? -PI / 2 : 0, 0); n.dirty = true;
    const L = (v, x, y, z) => { v.rot[0] = x; v.rot[1] = y; v.rot[2] = z; v.dirty = true; }, sw = Math.sin(this.t * 5 + (o.sway || 0)) * 0.05;
    for (const k of ['legL', 'legR']) { const v = view[k], s = k === 'legL' ? -1 : 1; v.scale[1] = legK; v.pos[0] = b[k][0] + (board ? s * 0.07 : 0); v.pos[1] = b[k][1] + lift - drop + tuckUp; v.pos[2] = b[k][2] + (board ? 0.02 : 0); L(v, board ? -0.12 * cr : -0.16 * cr, 0, board ? s * 0.3 : 0); }
    const B = view.body; B.pos[0] = b.body[0]; B.pos[1] = b.body[1] + lift - drop; B.pos[2] = b.body[2] + (board ? -0.03 : -0.05) * cr; B.scale[0] = B.scale[1] = B.scale[2] = 1;
    if (board) { L(B, 0.16 + 0.34 * cr + (o.grab ? 0.3 : 0), 0.35 + (o.lean || 0) * 0.25, 0); L(view.head, -0.12 - 0.2 * cr, 0.85, 0); const up = o.whee; L(view.armL, lerp(-0.25, -0.5, cr) - up * 0.5, 0, -1.02 - 0.25 * cr - sw - up * 1.1); L(view.armR, lerp(-0.2, -0.4, cr) - up * 0.5, 0, 0.98 + 0.25 * cr + sw + up * 1.1); if (o.grab) { const nose = o.grab === 'nose', tail = o.grab === 'tail', me = o.grab === 'method'; L(nose || me ? view.armR : view.armL, me ? 0.7 : -0.75, 0, nose || me ? 0.35 : tail ? -0.55 : 0.2); L(nose || me ? view.armL : view.armR, -0.6, 0, nose || me ? -2.0 : 2.0); } }
    else { L(B, 0.12 + 0.5 * cr + (o.grab ? 0.25 : 0), (o.lean || 0) * -0.1, 0); L(view.head, -0.1 - 0.42 * cr, 0, 0); const up = o.whee; L(view.armL, -0.55 + 0.25 * cr - up * 1.4, 0, -0.42 - up * 0.7 - sw); L(view.armR, -0.55 + 0.25 * cr - up * 1.4, 0, 0.42 + up * 0.7 + sw); for (const k of ['PL', 'PR']) { const p = N[k]; p.rot[0] = 0.85 + 0.5 * cr; p.dirty = true; } if (o.grab) { L(view.armL, -0.9, 0, 0.25); L(view.armR, -0.9, 0, -0.25); } }
    if (o.dance) { L(view.armL, -2.7 + Math.sin(this.t * 9) * 0.2, 0, -0.35); L(view.armR, -2.7 - Math.sin(this.t * 9) * 0.2, 0, 0.35); }
    if (board) { N.board.setPos(0, tuckUp * 0.9, 0.02); N.board.setRot(0, PI / 2, 0); if (o.grab === 'tail' || o.grab === 'nose') N.board.setRot(0, PI / 2, o.grab === 'nose' ? 0.25 : -0.25); } else { const cx = o.grab === 'cross' ? 0.5 : 0; N.L.setPos(b.legR[0], tuckUp * 0.9, 0.06); N.L.setRot(0, -cx, 0); N.R.setPos(b.legL[0], tuckUp * 0.9 + (cx ? 0.06 : 0), 0.06); N.R.setRot(0, cx, 0); }
  }
  // you (after CharacterView.update has posed you)
  pose(view) {
    if (this.ride) { view.root.frame = null; return; } const g = this.g, Q = this.run, r = Q.r, dt = this.lastDt || 0.016, m = g.me.m, M = this.basis(r, Q.C, Q, dt, [m.x, m.y, m.z]), tuck = Math.max(0, clamp(this.mz || 0, 0, 1));
    Q.squash = Math.max(0, Q.squash - dt * 2.6); this.whee = Math.max(0, (this.whee || 0) - dt * 0.9); Q.cr = (Q.cr || 0) + ((r.air ? 0.35 : 0.3 + 0.55 * tuck + 0.2 * Math.min(1, Math.abs(r.vq) / 10) + (this.hold ? 0.5 : 0)) - (Q.cr || 0)) * Math.min(1, dt * 9); if (Q.tum > 0) Q.tum = Math.max(0, Q.tum - dt * 1.15); const S = this.turn(r, Q, dt), done = r.done && r.v < 1.2;
    this.stand(view, M, r.gear, (g.me.info.cos || {}).ride || '', { crouch: done ? 0.05 + 0.15 * Math.abs(Math.sin(this.t * 6)) : clamp(Q.cr + Math.sin(Q.squash * PI) * 0.6 + Q.bob * 0.5, 0, 1), lean: r.air ? 0 : clamp((r.lean * 0.6 + r.vq / 14) * (r.v / 18), -1, 1), spin: S.spin + (r.rail >= 0 ? 0.5 : 0), flip: S.flip, grab: r.grab && r.grab.t > 0.06 ? r.grab.k : null, air: r.air ? 1 : 0, whee: r.air && !r.grab ? this.whee : 0, tumble: Q.tum > 0 ? sm(1 - Q.tum) * TAU : 0, dance: done && Q.end });
  }
  // how far round you are, smoothly (a turn's angle comes from its clock)
  turn(r, S, dt) { const t = r.trick, u = t ? t.t / t.T : 0, e = u * u * (3 - 2 * u) * 0.35 + u * 0.65; const spin = t && t.k === 'spin' ? -t.d * e * TAU : 0, flip = t && t.k === 'flip' ? t.d * e * TAU : 0; if (!t) { S.spin *= Math.exp(-dt * 16); S.flip *= Math.exp(-dt * 16); if (Math.abs(S.spin) > PI) S.spin -= Math.sign(S.spin) * TAU; if (Math.abs(S.flip) > PI) S.flip -= Math.sign(S.flip) * TAU; } else { S.spin = spin; S.flip = flip; } return S; }

  // the Waddle Gang, out for a run beside you
  pack(dt, t) {
    if (!this.pals) return; const Q = this.run, C = Q.C, me = Q.r; let ahead = 0, i = 0; for (const p of this.pals) {
      // (they wait for you a bit, and hurry up a bit: it's more fun close together)
      const gap = p.r.s - me.s, k = gap > 34 ? 0.86 : gap < -34 && t > 6 ? 1.12 : gap < -0.8 && gap > -13 && t > 5 ? 0.9 : 1; p.acc += dt; if (p.acc > 1 / 45 && p.r.s < C.L - 4) { const h = Math.min(p.acc, 0.05); p.acc = 0; const I = autoInput(p.r, C, p.skill); if (gap > 34) I.y = 0; stepRider(p.r, I, h * k, C, t >= 0); if (p.r.s < C.finish) { const dq = p.r.q - me.q; if (gap < 3.5 && gap > -9 && Math.abs(dq) < 2.6 && p.r.rail < 0) p.r.vq += (Math.sign(dq) || (i % 2 ? 1 : -1)) * 26 * h; if (Math.abs(gap) < 1.8 && Math.abs(dq) < 1.1 && !p.r.air && !me.air && t > 1) { p.r.vq += (Math.sign(dq) || 1) * 3; if (this.t - (this.nudge || -9) > 1.2) { this.nudge = this.t; me.vq -= (Math.sign(dq) || 1) * 1.6; this.g.audio.play('giggle', { vol: 0.4, pitch: 1.2 }); } } } p.r.ev.length = 0; p.r.combo = null; }
      if (p.r.s > me.s) ahead++; { const c0 = this.g.cam.pos, at = slopePoint(C, p.r.s, p.r.q, 0, p.r.y ?? undefined); p.hide = Math.hypot(at[0] - c0[0], at[1] + 0.6 - c0[1], at[2] - c0[2]) < 3.6; } // (never right in front of the lens)
      const r = p.r, c = slopePoint(C, r.s, r.q, 0, r.y ?? undefined), S = this.turn(r, p, dt), M = this.basis(r, C, p, dt, c); m4.compose(this.F || (this.F = m4.create()), 0, 0.5, 0, S.flip, S.spin, clamp(r.vq / 14, -0.6, 0.6) * -0.5, ...(p.hide ? [0.001, 0.001, 0.001] : [0.92, 0.92, 0.92])); m4.mul(this.M2, M, this.F); m4.compose(this.G || (this.G = m4.create()), 0, -0.46, 0, 0, -PI / 2, 0, 1, 1, 1); m4.mul(this.m, this.M2, this.G); this.pals[i].at = i; const rgb = [1, 1, 1]; this.gangM = this.gangM || []; this.gangM[i] = m4.copy(this.gangM[i] || m4.create(), this.m); void rgb; m4.compose(this.G, 0, -0.5, 0, 0, 0, 0, 0.8, 1, 0.8); m4.mul(this.m, this.M2, this.G); this.pboards.set(i, this.m, ...[[1.1, 0.5, 0.55], [0.45, 1.1, 0.6], [0.5, 0.8, 1.3]][i]); i++;
      if (!r.air && r.v > 8 && R() < dt * 16 && Math.abs(gap) < 45) this.g.effects.soft.add(c[0], c[1] + 0.05, c[2], (R() - 0.5) * 2, 1 + R(), (R() - 0.5) * 2, 0.45, 0.14, [0.93, 0.97, 1], { grav: 6, drag: 1, grow: 1, a: 0.55 });
    } this.pboards.count = i; this.pboards.visible = i > 0; this.ahead = ahead;
  }

  // ------------------------------------------------------------------ other people out here
  other(p, dt) {
    const y = p.y, on = this.enabled && !!(p.flags & FLAG.ski), v = p.view; if (!on) { if (p.sk) { p.sk = null; v.root.frame = null; v.root.dirty = true; this.ungear(v); } return false; }
    const S = p.sk || (p.sk = { id: null, r: { ...newRider('board'), y: 0 }, up: [0, 1, 0], spin: 0, flip: 0, cr: 0.3 }), r = S.r; r.gear = p.flags & FLAG.skis ? 'ski' : 'board';
    let at = S.id && locateOn(getSlope(S.id), p.x, p.z, r.s, 90, 20); if (!at) { let bd = 900; for (const id of SLOPE_IDS) { const C = getSlope(id); for (let i = 0; i < C.n; i += 8) { const d = (C.x[i] - p.x) ** 2 + (C.z[i] - p.z) ** 2 + (C.y[i] - y) ** 2 * 0.3; if (d < bd) { bd = d; S.id = id; r.s = i * C.STEP; } } } at = S.id && locateOn(getSlope(S.id), p.x, p.z, r.s, 30, 30); } if (!at) return false;
    const C = getSlope(S.id), q0 = r.q; r.s = at.s; r.q = at.q; r.v = Math.min(30, p.speed); r.vq += ((at.q - q0) / Math.max(dt, 0.004) - r.vq) * Math.min(1, dt * 6); r.vq = clamp(r.vq, -13, 13); const up = y - groundAt(C, r.s, r.q); r.air = up > 0.45 ? 1 : 0; r.vy = 0; r.lean = r.vq / 10;
    if (p.skiT) { p.skiT.t += dt; const f = p.skiT.w === 'U' || p.skiT.w === 'D', T = f ? SKI.flipT : SKI.spinT; if (p.skiT.t > T) { p.skiT = null; r.trick = null; } else r.trick = { k: f ? 'flip' : 'spin', d: p.skiT.w === 'L' || p.skiT.w === 'D' ? -1 : 1, t: p.skiT.t, T }; } else r.trick = null;
    const M = this.basis(r, C, S, dt, [p.x, p.y, p.z]), Z = this.turn(r, S, dt); this.stand(v, M, r.gear, (p.info.cos || {}).ride || '', { crouch: 0.4, lean: clamp(r.vq / 12, -1, 1), spin: Z.spin, flip: Z.flip, grab: null, air: r.air, whee: r.air * 0.5, tumble: 0, sway: 2 }); return true;
  }

  // ------------------------------------------------------------------ the Gumdrop Express
  placeLift(dt) {
    const g = this.g, L = this.ride, m = g.me.m, k = clamp((g.now - L.t0) / LIFT.time, 0, 1), c = liftAt(L.up ? k : 1 - k), s = L.up ? -1 : 1, x = c[0] + this.across[0] * s * LIFT.side, z = c[2] + this.across[1] * s * LIFT.side, y = c[1] - LIFT.cab + 0.13; m.vx = dt ? (x - m.x) / dt : 0; m.vz = dt ? (z - m.z) / dt : 0; m.vy = 0; m.x = x; m.y = y; m.z = z; m.grounded = true; m.airT = 0; m.coyote = 0; m.jumps = 0; m.landed = 0; m.sled = false; m.bump = null; this.cab = [x, c[1], z];
    if (L.up) { const id = this.last || 'mile'; if (!this.want(id, 0, 1)) for (const o of SLOPE_IDS) if (this.want(o, 0, 1)) break; }
  }
  cabins(dt) {
    const g = this.g, M = this.m, yaw = this.liftYaw, cam = g.cam.pos; void dt; let n = 0, f = 0; const T = 46, t = g.now / T, cols = [[1, 0.42, 0.62], [0.42, 0.82, 1], [1, 0.78, 0.3], [0.55, 0.9, 0.5], [0.78, 0.6, 1]];
    for (let i = 0; i < CABS; i++) { const u = (t + i / CABS) % 1, up = u < 0.5, k = up ? u * 2 : 2 - u * 2, c = cableAt(k), s = up ? -1 : 1; if (k < 0.004 || k > 0.996) continue; const x = c[0] + this.across[0] * s * LIFT.side, z = c[2] + this.across[1] * s * LIFT.side; if (this.cab && this.ride && Math.hypot(x - this.cab[0], z - this.cab[2]) < 7) continue; m4.compose(M, x, c[1], z, 0, yaw, Math.sin(g.now * 1.3 + i) * 0.03, 1, 1, 1); if (Math.hypot(x - cam[0], z - cam[2]) > 95) this.cabsFar.set(f++, M, ...cols[i % 5]); else this.cabs.set(n++, M, ...cols[i % 5]); } this.cabsFar.count = f; this.cabsFar.visible = f > 0;
    const mine = (x, y, z) => { m4.compose(M, x, y, z, 0, yaw, Math.sin(g.now * 1.3) * 0.025, 1, 1, 1); this.cabs.set(n++, M, 1, 0.42, 0.62); }; if (this.ride && this.cab) mine(...this.cab); for (const p of g.players.values()) if (!p.isMe && n < CABS + 8 && p.flags & FLAG.cab) mine(p.x, p.y + LIFT.cab - 0.13, p.z); this.cabs.count = n; this.cabs.visible = n > 0;
  }

  // ------------------------------------------------------------------ every frame, after everything has moved
  update(dt) {
    if (!this.enabled) return; const g = this.g, me = g.me; this.t += dt; this.lastDt = dt; if (!me || !me.m) return; const m = me.m, ground = m.y < 900; this.root.visible = ground && !(g.delve && g.delve.pocket); if (!this.root.visible) return;
    if (!this.built) { if (this.t > 0.6) this.build(); else return; } const up = m.x > 200 || this.on; this.cabins(dt); this.top.visible = g.cam.pos[0] > 520;
    // (once, for somebody who knew the village before the mountain opened)
    if (!(g.quests && g.quests.welcome && g.quests.welcome.done)) this.waitT = this.t + 45; // (let the first quest's own good news have its moment)
    if (this.t > Math.max(16, this.waitT || 0) && !this.on && g.quests && g.quests.welcome && g.quests.welcome.done && !g.ui.modalEl && !g.ui.dlgEl && !this.told.open) { this.told.open = 1; if (this.once('marzipan') && !up && !atResort(m.x, m.y, m.z)) g.ui.toast('Look east! Mount Marzipan is open: four slopes, a fast lift, boards and skis. Follow the sign past the bridge, or Menu, Go to, The slopes.', 'tip'); }
    { let n = 0; const M = this.m, cam = g.cam.pos, wild = this.t < (this.cheer || 0) || (this.run && this.run.r.done); if (this.pals && this.run) for (let i = 0; i < this.pals.length; i++) this.pengs.set(n++, this.gangM && this.gangM[i] ? this.gangM[i] : m4.compose(M, 0, -900, 0, 0, 0, 0, 1, 1, 1)); for (const q of this.crowd) { if (Math.hypot(q.x - cam[0], q.z - cam[2]) > 120) continue; const hop = Math.max(0, Math.sin(this.t * (wild ? 8 : 2.2) + q.p)) * (wild ? 0.4 : 0.07); m4.compose(M, q.x, q.y + hop, q.z, 0, q.yaw + Math.sin(this.t * 1.3 + q.p) * 0.25, Math.sin(this.t * 5 + q.p) * 0.07, 0.95, 0.95, 0.95); this.pengs.set(n++, M); } this.pengs.count = n; this.pengs.visible = n > 0; }
    if (this.run) { this.want(this.run.id, this.run.r.s, this.run.r.v > 20 ? 1 : 1); if (this.run.C.letters) for (const l of this.run.C.letters) { const n = this.letters[l.c]; if (n.visible) { n.setRot(0, n.rot[1], Math.sin(this.t * 2 + l.s) * 0.08); const k = 1 + 0.06 * Math.sin(this.t * 4); n.setScale(k); } } this.placeSweets(); this.bar(); }
    else if (up && !this.ride) { if (this.t > (this.jobT || 0)) { this.jobT = this.t + 0.05; for (const id of SLOPE_IDS) { const S = this.set(id); if (S.chunks.filter(Boolean).length < 7 && this.want(id, 0, 1)) break; } } } else if (!up && this.t > (this.dropT || 0)) { this.dropT = this.t + 5; for (const id in this.sets) if (this.t - this.sets[id].used > 25) this.drop(id); }
    this.show();
  }
  bar() {
    const g = this.g, Q = this.run, r = Q.r, t = g.now - Q.t0, C = Q.C, heads = []; (this.pals || []).forEach((p, i) => heads.push({ k: clamp(p.r.s / C.finish, 0, 1), c: GANG[i][0] })); let ahead = this.pals && this.pals.length ? this.ahead || 0 : 0; for (const [id] of Q.who) { if (id === g.me.id) continue; const p = g.players.get(id); if (!p) continue; const at = locateOn(C, p.x, p.z, Q['s' + id] || 0, 200, 60); if (at) Q['s' + id] = at.s; const s = Q['s' + id] || 0; if (s > r.s) ahead++; heads.push({ k: clamp(s / C.finish, 0, 1), c: '#ffc93c' }); } const b = this.best().best[Q.id]; if (b && b.g && t > 0) { let k = 0; while (k < b.g.length && b.g[k] < t) k++; const t0 = k ? b.g[k - 1] : 0, t1 = b.g[k] ?? b.t; heads.push({ k: clamp((k + clamp((t - t0) / Math.max(0.1, t1 - t0), 0, 1)) / 10, 0, 1), c: 'rgba(255,255,255,.55)' }); }
    if (r.done && !Q.pl) Q.pl = ahead + 1; g.ui.raceBar && g.ui.raceBar({ place: t < 0 ? (t < -3 ? 'Ready?' : String(Math.ceil(-t))) : t < 0.9 ? 'GO!' : heads.length > (b && b.g ? 1 : 0) ? ORD(Q.pl || ahead + 1) : skiTime(Math.max(0, t)), time: skiTime(Q.end ? Q.end.time : r.done ? (Q.tEnd = Q.tEnd || t) : Math.max(0, t)), me: clamp(r.s / C.finish, 0, 1), heads });
  }
  finished(m) {
    const g = this.g, Q = this.run; if (!Q) return; Q.end = m; const B = this.best().best, b = B[m.slope] || (B[m.slope] = { t: null, p: 0 }), rec = { t: b.t === null || m.time < b.t, p: m.score > b.p }; if (rec.t) { if (b.t !== null) m.was = b.t; b.t = m.time; b.g = [...Q.splits]; } if (rec.p) b.p = m.score; g.profile.save(); this.last = m.slope; g.track('runs'); g.track('skicombo', m.best, true);
    setTimeout(() => { if (g.alive !== false && this.run === Q) g.ui.skiResult && g.ui.skiResult(g, m, rec); }, 1100);
  }
  go(id, gear = this.gear) { const g = this.g; if (g.now - (this.askT || -9) < 0.8) return; this.askT = g.now; this.gear = gear; this.last = id; g.ui.closeModal(); g.audio.play('click'); this.build(); const f = () => g.send({ t: 'ski', a: 'go', id, g: gear }); if (g.ui.fancy && g.ui.irisOut) g.ui.irisOut(f); else f(); }
  leave() { const g = this.g; g.ui.closeModal(); g.send({ t: 'ski', a: 'leave' }); }

  // what there is to press: the lift, the boards with the map on, the four gates
  prompts(opts, m) {
    if (!this.enabled || m.y > 900) return; const g = this.g, add = (x, z, reach, label, icon, act, k = 0) => { const d = Math.hypot(m.x - x, m.z - z); if (d < reach) opts.push({ d: d + k, x, z, label, icon, act }); };
    if (onTop(m.x, m.z, -2)) { this.build(); for (const id of SLOPE_IDS) { const [x, , z] = slopePoint(getSlope(id), 1, 0, 0); add(x, z, 5.6, `${this.gear === 'ski' ? 'Ski' : 'Ride'} ${SLOPES[id].name}`, 'slope', () => this.go(id)); } add(SQUARE.map[0] + 0.3, SQUARE.map[1] + 1.6, 3.4, 'Trail map', 'map', () => g.ui.slopeSheet(g)); add(SQUARE.rack[0], SQUARE.rack[1] + 1, 2.8, 'Board or skis?', 'slope', () => g.ui.slopeSheet(g)); add(LIFT.b[0], LIFT.b[1], 7.5, 'Ride back down', 'lift', () => g.send({ t: 'ski', a: 'down' }), 2); }
    else if (atResort(m.x, m.y, m.z)) { const b = g.L.props.find((p) => p.id === 'skiMap'); add(b.x, b.z, 4, 'Trail map', 'map', () => g.ui.slopeSheet(g)); for (const p of g.L.props) if (p.type === 'skiRack') add(p.x, p.z, 2.8, 'Board or skis?', 'slope', () => g.ui.slopeSheet(g)); add(LIFT.a[0], LIFT.a[1], 7.5, 'Ride the Gumdrop Express', 'lift', () => g.send({ t: 'ski', a: 'lift' }), 1); }
  }

  // night riding: the snow a good deal brighter than in the village, a lamp that comes along with you, and one on each
  // jump, rail and letter coming up
  env(e) {
    const m = this.g.me && this.g.me.m; if (!this.enabled || !m || !(this.on || (m.x > 200 && m.y < 900))) return; const n = e.night || 0; if (n < 0.05) return; e.exposure = 0.8 + 0.5 * n + 0.42 * n; const L = e.lights; if (!L) return; let i = 0;
    const put = (x, y, z, r, c, k) => { if (i > 5) return; L.pos.set([x, y, z, r], i * 4); L.col.set(c.map((v) => v * k * n), i * 3); i++; };
    if (this.run) { const Q = this.run, r = Q.r, C = Q.C, c = slopeAt(C, r.s, this.c); put(m.x + Math.sin(c.yaw) * 3, m.y + 5.5, m.z + Math.cos(c.yaw) * 3, 26, [1.25, 1.15, 0.95], 1.5); const next = []; for (const o of C.kicks) next.push([o.s - 3, o.q, 5.5]); for (const o of C.rails) next.push([o.s0 + 2, o.q0, 4.5]); for (const o of C.letters) if (!r.letters[o.c]) next.push([o.s, o.q, o.h + 1]); next.sort((a, b) => a[0] - b[0]); for (const o of next) { if (o[0] < r.s - 6 || o[0] > r.s + 130) continue; const p = slopePoint(C, o[0], o[1], o[2]); put(p[0], p[1], p[2], 15, [1.3, 0.95, 0.6], 1.5 * clamp((130 - o[0] + r.s) / 30, 0, 1)); } }
    else if (m.x > 200) for (const [x, z, c] of [[SQUARE.pole[0], SQUARE.pole[1], [1.3, 1.1, 0.7]], [LIFT.b[0] - 3, LIFT.b[1], [1.3, 0.8, 1]], [SQUARE.map[0], SQUARE.map[1] + 2, [1.2, 1.1, 0.8]], [TOP.x - 18, TOP.z - 6, [1.2, 0.9, 0.7]], [TOP.x - 14, TOP.z + 14, [0.8, 1, 1.3]]]) put(x, TOP.y + 4.5, z, 16, c, 1.4); if (i) L.count = i;
  }

  // ------------------------------------------------------------------ the camera
  // a point down the slope (or a bit past either end of it)
  along(C, s, q, up) { const t = clamp(s, 0, C.L - 1), p = slopePoint(C, t, q, up), d = s - t; if (d) { p[0] += Math.sin(p[3]) * d; p[2] += Math.cos(p[3]) * d; } return p; }
  camera(dt, snap) {
    const g = this.g, cam = g.cam; if (this.ride) { cam.roll = 0; return; } const Q = this.run, r = Q.r, C = Q.C, calm = !!g.app.settings.get('reducedMotion'), tall = innerHeight > innerWidth * 1.15 ? 1 : 0, K = Q.cam || (Q.cam = { q: r.q, u: 0, v: 0, l: 0, h: 0, e: 0 }), k = (n) => (snap ? 1 : Math.min(1, dt * n)), c = slopeAt(C, r.s, this.c), pipe = c.pipe;
    const flat = groundAt(C, r.s, r.q), up = Math.max(0, r.y - flat); K.q += (r.q * (pipe > 0.4 ? 0.64 + tall * 0.2 : 0.86 + tall * 0.08) - K.q) * k(6); K.u += (up - K.u) * k(up > K.u ? 4.5 : 7); K.v += (r.v - K.v) * k(3); K.l += (r.vq * 0.16 - K.l) * k(3.5); K.e += ((r.done ? 1 : 0) - K.e) * k(1.1);
    const back = 5.0 + clamp((K.v - 12) * 0.09, 0, 1.6) + tall * 1.6 + K.u * 0.16 + pipe * 1.4, hi = 2.75 + tall * 0.6 + pipe * 0.9 + clamp((K.v - 12) * 0.02, 0, 0.4), look = 8 + clamp(K.v * 0.25, 0, 7); const a = this.along(C, r.s - back, K.q, 0), b = this.along(C, r.s + look, K.q * 0.8 + K.l, 0), base = groundAt(C, Math.max(0, r.s - back), K.q) - 0; void base;
    // (it stays a little over the snow behind you, comes up with you off a jump, and never dips into a ramp)
    let py = a[1] + hi + K.u * 0.9, ty = lerp(b[1], r.y - (r.s < 0 ? 0 : c.gy * -0), 0.42) + 0.25 + K.u * 0.5; const lo = C.dips.some((o) => r.s > o.s0 && r.s - back < o.s1 + 6) ? slopeAt(C, r.s, {}).y + 7.2 : -1e9; if (r.s - back < C.L && py < lo && up > 1) py = lerp(py, lo, 0.6); K.y = snap || K.y === undefined ? py : K.y + (py - K.y) * k(12); K.t = snap || K.t === undefined ? ty : K.t + (ty - K.t) * k(12); const P = [a[0], Math.max(K.y, a[1] + 1.15), a[2]], T = [b[0], K.t, b[2]];
    // done: it swings round to the front of you for your moment
    if (K.e > 0.01) { const m = g.me.m, w = c.yaw + PI * 0.80 * sm(K.e), d = 5.2 + tall * 1.2, e = sm(K.e), F = [m.x - Math.sin(w) * d, m.y + 1.9, m.z - Math.cos(w) * d], G = [m.x, m.y + 0.95, m.z]; for (let i = 0; i < 3; i++) { P[i] = lerp(P[i], F[i], e); T[i] = lerp(T[i], G[i], e); } }
    this.jo = (this.jo || 0) * Math.exp(-dt * 7); const sh = this.jo; cam.pos[0] = P[0] + (R() - 0.5) * sh * 0.16; cam.pos[1] = P[1] - sh * 0.14 + (R() - 0.5) * sh * 0.1; cam.pos[2] = P[2]; cam.target[0] = T[0]; cam.target[1] = T[1]; cam.target[2] = T[2]; cam.up = null; const roll = calm || K.e > 0.3 ? 0 : clamp(-r.vq * 0.006 - c.k * 1.6, -0.09, 0.09); cam.roll = (cam.roll || 0) + (roll - (cam.roll || 0)) * k(4);
    const fov = ((calm ? 64 : 64 + clamp(K.v - 14, 0, 16) * 0.75 + (r.zoom > 0 ? 3 : 0)) + tall * 7) * PI / 180; Q.fv = snap ? fov : (Q.fv || fov) + (fov - (Q.fv || fov)) * k(3); cam.fov = Q.fv; const dx = T[0] - P[0], dy = T[1] - P[1], dz = T[2] - P[2]; g.rig.yaw = Math.atan2(dx, dz); g.rig.pitch = Math.atan2(dy, Math.hypot(dx, dz)); g.rig.curDist = back;
  }
  dispose() { this.stop(); for (const id in this.sets) this.drop(id); this.g.scene.remove(this.root); }
}
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
void bumpAt; void skiKey; void FOOT; void PIPE_LIP;
