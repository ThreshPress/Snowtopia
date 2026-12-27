// The title screen's picture (v0.38): the gang in the village square on a clear winter's night, the Great Tree lit
// up behind them. It's the real game, not a painting: they breathe, look at you, wave, hop about, and every so often
// somebody lobs a snowball at the glass. The screen's shape decides who stands where and what the camera frames.
import { Node, Material } from '../engine/scene.js';
import { GB } from '../engine/geometry.js';
import { CharacterView } from './CharacterView.js';
import { C } from '../assets/palette.js';
import { ANIM } from '../../../shared/constants.js';

const TAU = Math.PI * 2, lerp = (a, b, k) => a + (b - a) * k, ease = (k) => k * k * (3 - 2 * k);
export const STAGE = { a: 5.08, r: 16.4 };          // where they stand: this way and this far from the Great Tree
// who stands where: `x` to the right of the middle, `z` towards you, both in metres; `turn` away from facing you.
// The first place is the star of the show, and that's you: whoever you play as swaps places with Jingle.
const WIDE = [
  { x: -1.0, z: 1.15, turn: -0.12, do: 'ball' }, { x: 0.1, z: 0.1, turn: -0.04, do: 'wave2' }, { x: 0.92, z: -1.6, turn: 0.05, do: 'cheer' },
  { x: 1.2, z: 1.3, turn: 0.3, do: 'hop' }, { x: 2.35, z: -0.1, turn: 0.34, do: 'idle' }, { x: -2.1, z: 0.05, turn: -0.36, do: 'wave' },
];
const TALL = [
  { x: -0.72, z: 1.1, turn: -0.14, do: 'ball' }, { x: -0.05, z: -0.1, turn: -0.04, do: 'wave2' }, { x: 0.72, z: -1.7, turn: 0.04, do: 'cheer' },
  { x: 0.92, z: 1.25, turn: 0.26, do: 'hop' }, { x: 1.75, z: -0.35, turn: 0.3, do: 'idle' }, { x: -1.62, z: -0.1, turn: -0.34, do: 'wave' },
];
const GANG = ['jingle', 'frosty', 'flurry', 'waddles', 'sprinkles', 'gingersnap'];

const TALL_HATS = { hat_gingerhouse: 0.42, hat_mug: 0.36, hat_train: 0.32, hat_drum: 0.42, hat_tower: 0.36, hat_wizard: 0.36, hat_party: 0.28, hat_bobble: 0.3 }; // how far they stick up, in metres
export class TitleScene {
  constructor(app) {
    this.app = app; this.t = 0; this.cast = []; this.root = new Node(); this.queue = this.who(); this.toss = 7; this.ball = null;
    const g = new GB(); g.sphere(0, 0, 0, 1, C.snow, { detail: 4, jitter: 0.01 });
    this.snowGeo = app.assets.cached('title:ball', () => g.smoothNormals(80)); this.mat = new Material({ toon: 0.05, rim: 0.5 });
  }
  who() { const m = this.app.profile.data.char, g = [...GANG], k = g.indexOf(m); if (k > 0) { g[k] = g[0]; g[0] = m; } else if (k < 0) g[0] = m; this.n = 0; return g; }
  show() { if (!this.on) { this.on = true; this.app.scene.add(this.root); this.app.worldView.setTreeLit(true); } } // (the tree at its best; your own world says how it really is)
  hide() { if (this.on) { this.on = false; this.app.scene.remove(this.root); if (!this.app.game) this.app.worldView.setTreeLit(false); } }
  // (a character a frame, so the title screen never stops to think)
  build() {
    const id = this.queue.shift(); if (!id) return;
    const app = this.app, me = app.profile.data, mine = me.char === id, v = new CharacterView(app, { char: id, cos: mine ? me.cos : {} });
    const c = { id, v, i: this.n++, born: this.t, ph: this.cast.length * 1.7 }; this.root.add(v.root); this.cast.push(c);
    if (id === 'flurry') v.root.setScale(1.42); // (he IS a yeti)
  }
  refresh() { // (you changed your character or an outfit)
    for (const c of this.cast) { c.v.dispose(); } this.cast = []; this.queue = this.who();
  }
  // where the camera goes for this shape of screen: `dist` from the middle of the group, `h` off the snow, `up` and
  // `left` the way it's tipped and turned (degrees), and `side` how far it stands to one side. On a wide screen the
  // logo and the buttons have the left, so the gang's on the right; on a tall one they're above and below.
  frame() {
    const A = innerWidth / innerHeight, wide = A > 1.15;
    if (wide) { const k = Math.min(1, (A - 1.15) / 1); return { wide, dist: lerp(8.2, 7.0, k), h: 1.05, fov: lerp(56, 51, k), side: -lerp(1.2, 2.7, k), up: 13.5, left: 1 }; }
    const k = Math.min(1, Math.max(0, (A - 0.42) / 0.5)); // (a phone held upright .. an iPad held upright)
    return { wide, dist: lerp(7.9, 7.6, k), h: 1.2, fov: lerp(72, 62, k), side: 0, up: lerp(12.6, 12, k), left: 0 };
  }
  update(dt, env) {
    this.t += dt; const app = this.app, T = app.T, cam = app.cam, t = this.t; if (this.queue.length) this.build();
    const ca = Math.cos(STAGE.a), sa = Math.sin(STAGE.a), ox = ca * STAGE.r, oz = sa * STAGE.r;
    // towards you, and to the right as you see it
    const fx = ca, fz = sa, rx = fz, rz = -fx, F = this.frame();
    const sway = Math.sin(t * 0.16) * 0.35, bob = Math.sin(t * 0.23) * 0.08, gy = T.heightAt(ox, oz), up = F.up * Math.PI / 180, lf = F.left * Math.PI / 180 + sway * 0.05;
    cam.pos[0] = ox + fx * F.dist + rx * (F.side + sway); cam.pos[2] = oz + fz * F.dist + rz * (F.side + sway); cam.pos[1] = Math.max(T.heightAt(cam.pos[0], cam.pos[2]) + 0.6, gy + F.h + bob);
    const dx = -fx * Math.cos(lf) - rx * Math.sin(lf), dz = -fz * Math.cos(lf) - rz * Math.sin(lf);
    cam.target[0] = cam.pos[0] + dx * 10; cam.target[2] = cam.pos[2] + dz * 10; cam.target[1] = cam.pos[1] + Math.tan(up) * 10; cam.fov = F.fov * Math.PI / 180;
    const spots = F.wide ? WIDE : TALL, yaw0 = Math.atan2(fx, fz);
    for (const c of this.cast) {
      const s = spots[c.i], x = ox + rx * s.x + fx * s.z, z = oz + rz * s.x + fz * s.z, y = T.heightAt(x, z), v = c.v;
      const yaw = yaw0 + s.turn + Math.sin(t * 0.5 + c.ph) * 0.05; let hop = 0;
      if (s.do === 'hop') { const k = (t * 1.0 + c.ph) % 4.2; if (k < 0.9) hop = Math.abs(Math.sin(k / 0.45 * Math.PI)) * 0.26; }
      const at = { x, y: y + hop, z, yaw, pitch: 0, speed: 0, grounded: true, anim: ANIM.idle, flags: 0, warmth: 1, look: [cam.pos[0], cam.pos[1] + 0.1, cam.pos[2]] };
      v.express(c.i % 3 === 1 ? 'smile' : 'grin', 'wide', 0.5, 1); v.update(dt, at); this.pose(c, s, t, x, y, z, yaw, rx, rz);
    }
    this.throwBall(dt, cam, ox, gy, oz, fx, fz, rx, rz);
    env.shadowCenter = [ox, gy, oz]; this.light(env, ox, gy, oz, fx, fz, rx, rz, F);
  }
  // Choosing a character: just the one of them, on the same spot, in the part of the screen the panel leaves free
  solo(dt, env, v, pet) {
    this.t += dt; const app = this.app, T = app.T, cam = app.cam, t = this.t, fx = Math.cos(STAGE.a), fz = Math.sin(STAGE.a), rx = fz, rz = -fx, ox = fx * STAGE.r, oz = fz * STAGE.r, gy = T.heightAt(ox, oz), W = innerWidth, H = innerHeight, tall = W <= 760;
    const up = TALL_HATS[(v.info && v.info.cos && v.info.cos.hat) || (v.cos && v.cos.hat)] || 0; // (room at the top for a hat with a house on it)
    const panel = document.querySelector('.chars-screen .sheet'), b = panel && panel.getBoundingClientRect(), h = v.height + up, fov = (tall ? 46 : 40) * Math.PI / 180, dist = tall ? h * 2.9 + 1 : h * 1.55 + 1.6, k = Math.tan(fov / 2) * dist;
    const mx = tall || !b ? 0 : (Math.min(b.right, W * 0.86) + W) / 2 / W * 2 - 1, my = tall ? 1 - (b ? Math.max(120, Math.min(b.top, H * 0.42)) : H * 0.38) / H : 0; // (the middle of the free part, -1 to 1)
    const cy = gy + h * 0.52 - my * k, sx = -mx * k * W / H;
    cam.pos[0] = ox + fx * dist + rx * sx; cam.pos[2] = oz + fz * dist + rz * sx; cam.pos[1] = Math.max(T.heightAt(cam.pos[0], cam.pos[2]) + 0.3, cy); cam.target[0] = cam.pos[0] - fx * 10; cam.target[1] = cam.pos[1]; cam.target[2] = cam.pos[2] - fz * 10; cam.fov = fov;
    v.update(dt, { look: [cam.pos[0] - rx * sx * 0.9, cam.pos[1] + 0.2, cam.pos[2] - rz * sx * 0.9], x: ox, y: gy, z: oz, yaw: Math.atan2(fx, fz) + Math.sin(t * 0.6) * 0.4, pitch: 0, speed: 0, grounded: true, anim: ANIM.idle, flags: 0, warmth: 1 });
    // (the pet: beside you, and never off the edge of a small screen)
    if (pet) { const s0 = tall || !b ? 0.6 : Math.max(0.34, Math.min(0.72, k * W / H * Math.max(0.1, 1 - b.right / W) * 0.44)), M = -sx, q = (M + s0) * (1 - 0.7 / dist) - M, px = ox + rx * q + fx * 0.7, pz = oz + rz * q + fz * 0.7; pet.setPos(px, T.heightAt(px, pz), pz); pet.setRot(0, Math.atan2(fx, fz) - 0.3, 0); }
    env.shadowCenter = [ox, gy, oz]; this.light(env, ox, gy, oz, fx, fz, rx, rz, { wide: false });
  }
  // arms on top of the usual breathing and looking about
  pose(c, s, t, x, y, z, yaw, rx, rz) {
    const v = c.v, w = Math.sin(t * 7 + c.ph) * 0.3, on = (Math.sin(t * 0.55 + c.ph) > -0.35) ? 1 : 0; c.wk = (c.wk ?? 0) + ((on ? 1 : 0) - (c.wk ?? 0)) * 0.08;
    if (s.do === 'wave') v.armR.setRot(0, 0, lerp(0.35, 2.45 + w, c.wk));
    if (s.do === 'wave2') v.armL.setRot(0, 0, -lerp(0.35, 2.4 + w, c.wk));
    if (s.do === 'hop') { v.armL.setRot(0, 0, -0.7 - Math.abs(w) * 1.6); v.armR.setRot(0, 0, 0.7 + Math.abs(w) * 1.6); }
    if (s.do === 'ball' && !(this.ball && this.ball.t < 0.5)) { v.armL.setRot(-1.15 + Math.sin(t * 2.2) * 0.12, 0, -0.25); v.armR.setRot(-0.2, 0, 0.55); }
if (s.do === 'cheer') { const q = Math.sin(t * 3.1); v.armL.setRot(-0.2, 0, -2.35 - q * 0.22); v.armR.setRot(-0.2, 0, 2.35 - q * 0.22); }
  }
  // somebody can't resist: one at the glass every so often (Reduce motion: never)
  throwBall(dt, cam, ox, gy, oz, fx, fz, rx, rz) {
    this.toss -= dt; const j = this.cast[0];
    if (this.toss < 0 && !this.ball && j && !this.queue.length && this.app.ui.fancy) { this.toss = 16 + Math.random() * 12; j.v.onThrow(1, 0.8); const n = new Node(this.snowGeo, this.mat); n.setScale(0.14); this.root.add(n); this.ball = { n, t: -0.12, from: null, side: Math.random() < 0.5 ? -1 : 1 }; }
    const b = this.ball; if (!b) return; b.t += dt; if (b.t < 0) { b.n.visible = false; return; } b.n.visible = true;
    if (!b.from) { j.v.root.updateWorld(null, true); const w = j.v.hand.world; b.from = [w[12], w[13], w[14]]; }
    const u = Math.min(1, b.t / 0.62), to = [cam.pos[0] - fx * 0.5 + rx * b.side * 0.12, cam.pos[1] + 0.05, cam.pos[2] - fz * 0.5 + rz * b.side * 0.12];
    b.n.setPos(lerp(b.from[0], to[0], u), lerp(b.from[1], to[1], u) + Math.sin(u * Math.PI) * 0.7, lerp(b.from[2], to[2], u)); b.n.setRot(b.t * 9, b.t * 5, 0);
    if (u >= 1) { this.root.remove(b.n); this.ball = null; this.app.ui.lensSplat(b.side); }
  }
  // two lamps of its own: a warm one on their faces and a cold one behind that rims them against the night
  light(env, ox, gy, oz, fx, fz, rx, rz, F) {
    const L = env.lights; if (!L) return; const put = (i, x, y, z, r, c, k) => { L.pos[i * 4] = x; L.pos[i * 4 + 1] = y; L.pos[i * 4 + 2] = z; L.pos[i * 4 + 3] = r; for (let q = 0; q < 3; q++) L.col[i * 3 + q] = c[q] * k; };
    L.count = 6; const s = F.wide ? 1 : 0.7;
    put(4, ox + fx * 4.4 - rx * 2.6 * s, gy + 3.2, oz + fz * 4.4 - rz * 2.6 * s, 12, [1, 0.84, 0.66], 3.0);
    put(5, ox - fx * 3.2 + rx * 3.2 * s, gy + 3.4, oz - fz * 3.2 + rz * 3.2 * s, 9, [0.45, 0.72, 1], 2.6);
  }
}
void TAU;
