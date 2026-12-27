// Third/first-person camera with collision, smoothing, shake and speed FOV.
import { clamp } from '../../../shared/math.js';

// How far behind you the third-person camera sits (metres). Settings → Camera distance picks a preset; a two-finger
// pinch in game (Ctrl + mouse wheel or a trackpad pinch on a computer) fine-tunes between min and max, and pinching
// in past min switches to first person.
export const CAM_DIST = { close: 5.2, normal: 7, far: 9.6, min: 3.6, max: 11.5 };
export const camPreset = (d) => { for (const k of ['close', 'normal', 'far']) if (Math.abs(d - CAM_DIST[k]) < 0.4) return k; return ''; };

// Tight spots (v0.45). With your back to a wall, or a roof between you and the camera, it used to end up in the back of your
// head. Now it looks for a better place: first a bit higher, looking down over whatever's in the way (`LIFTS`, in radians),
// and if there's really no room it comes up over your head and takes in a wider view, so you can always see where you're going.
// tests/camera.test.js stands in every street of the map and looks every way.
const LIFTS = [0.17, 0.34, 0.52, 0.72], CLEAR = 0.3;

export class CameraRig {
  constructor(cam, world) {
    this.cam = cam; this.world = world;
    this.yaw = 0; this.pitch = -0.12; this.dist = CAM_DIST.normal; this.curDist = CAM_DIST.normal; this.fp = false;
    this.shakeT = 0; this.shakeA = 0; this.fov = 62; this.zoom = 0;
    this.f = [0, 0, 1]; this.right = [-1, 0, 0]; this.side = 0.55;
    // view kick: a springy nudge of where the camera looks (aim is untouched), and a quick FOV punch
    this.ko = [0, 0]; this.kv = [0, 0]; this.fovP = 0; this.chg = 0;
    this.lift = 0; this.liftTo = 0; this.near = 0; // (how far the camera's swung up out of the way, and 0..1: how short of room it is)
  }
  // p: pitch impulse (+ looks up), y: yaw impulse; both in radians per second
  kick(p, y = 0) { this.kv[0] += p * 1.8; this.kv[1] += y * 1.8; }
  punch(deg) { this.fovP = Math.max(-8, Math.min(10, this.fovP + deg)); }
  look(dx, dy) {
    this.yaw -= dx;
    this.pitch = clamp(this.pitch - dy, -1.25, 1.1);
  }
  shake(a, t = 0.25) { this.shakeA = Math.max(this.shakeA, a); this.shakeT = Math.max(this.shakeT, t); }
  update(dt, p, height, speed, opts = {}) {
    // (over snow banks and up steps the view glides rather than jolting: v0.43. A real drop or a teleport it follows at once)
    if (this.ey === undefined || Math.abs(p[1] - this.ey) > 1.6 || opts.scope) this.ey = p[1]; else this.ey += (p[1] - this.ey) * (1 - Math.exp(-dt * (opts.grounded === false ? 30 : 15)));
    p = [p[0], this.ey, p[2]];
    const cy = Math.cos(this.pitch), sy = Math.sin(this.pitch);
    const f = [Math.sin(this.yaw) * cy, sy, Math.cos(this.yaw) * cy];
    const right = [-Math.cos(this.yaw), 0, Math.sin(this.yaw)];
    this.f = f; this.right = right;
    const cam = this.cam;
    let px, py, pz, tilt = 0;
    if (opts.scope) {
      // looking through a telescope: the view is at the eyepiece
      px = opts.scope[0]; py = opts.scope[1]; pz = opts.scope[2];
    } else if (this.fp) {
      px = p[0] + Math.sin(this.yaw) * 0.15; py = p[1] + height * 0.92; pz = p[2] + Math.cos(this.yaw) * 0.15;
    } else {
      // over-the-shoulder: shift further aside in a fight so the character never hides the target.
      // opts.side: +1 right shoulder (the usual), -1 left shoulder (peeking out round the left of cover)
      // further back, the camera also rises a little (so you see over your own head to paths and friends) and
      // moves a touch further aside (so you never cover what's under the crosshair)
      const far = clamp((this.dist - CAM_DIST.close) / (CAM_DIST.max - CAM_DIST.close), 0, 1);
      this.side += ((opts.side ?? 1) * (opts.combat ? 0.95 : 0.55) * (1 + far * 0.3) - this.side) * Math.min(1, dt * 4);
      const W = this.world, see = (x, y, z, dx, dy, dz, l, st = 0.25) => (opts.noClip ? l : W.raycast(x, y, z, dx, dy, dz, l, st, 'cam').t), chest = p[1] + height * 0.72, head = p[1] + height * 0.85;
      // up from your chest, then out over your shoulder, as far as there's room (a low roof or a wall beside you)
      let up = p[1] + height * 0.95 + 0.35 + far * 1.0 + this.near * 0.5 - chest; { const h = see(p[0], chest, p[2], 0, 1, 0, up + CLEAR, 0.15); if (h < up + CLEAR) up = Math.max(0.12, h - CLEAR); }
      let sd = Math.abs(this.side) * (1 - this.near * 0.45), sg = this.side < 0 ? -1 : 1; { const h = see(p[0], chest + up, p[2], right[0] * sg, 0, right[2] * sg, sd + CLEAR, 0.12); if (h < sd + CLEAR) sd = Math.max(0, h - CLEAR); }
      const pivot = [p[0] + right[0] * sg * sd, chest + up, p[2] + right[2] * sg * sd];
      // indoors (opts.ceil: the room's ceiling height) the camera stays under the ceiling
      if (opts.ceil !== undefined) pivot[1] = Math.min(pivot[1], opts.ceil - 0.35);
      // packing a snowball draws the camera in a touch, like pulling back a bowstring
      this.chg += ((opts.charge || 0) - this.chg) * Math.min(1, dt * 6);
      // on a sled the camera sits further back, and drifts back a little more as you pick up speed
      const sledBack = opts.sled ? clamp((speed - 10) * 0.07, 0, 1.3) : 0;
      this.sledBack = (this.sledBack || 0) + (sledBack - (this.sledBack || 0)) * Math.min(1, dt * 2);
      let want = (opts.sled ? Math.max(6.6, this.dist * 1.12) + this.sledBack : this.dist) * (1 - this.zoom * 0.45) * (1 - this.chg * 0.07);
      // opts.noClip: riding the zipline, the camera passes through the lookout's rails rather than snapping in
      // how far back it can go along a line that's `a` higher than the one you're looking along (and under the ceiling, indoors), with
      // nothing between it and your shoulder, nor between it and you
      const back = (a) => {
        const e = clamp(this.pitch - a, -1.35, 1.2), c = Math.cos(e), s = Math.sin(e), bx = -Math.sin(this.yaw) * c, bz = -Math.cos(this.yaw) * c;
        let r = Math.min(want, see(pivot[0], pivot[1], pivot[2], bx, -s, bz, want + CLEAR) - CLEAR);
        if (r > 1) {
          // can it see you from there? If not, as far back as it still can (under the eaves, say, rather than right up against you)
          let cut = 1; const sees = (r) => { const x = pivot[0] + bx * r - p[0], y = pivot[1] - s * r - head, z = pivot[2] + bz * r - p[2], l = Math.hypot(x, y, z), t = see(p[0], head, p[2], x / l, y / l, z / l, l); cut = t / l; return t >= l - 0.05; };
          if (!sees(r)) { let lo = Math.max(0.55, r * cut - 0.1), hi = r; for (let k = 0; k < 4; k++) { const m = (lo + hi) / 2; if (sees(m)) lo = m; else hi = m; } r = lo; }
        }
        if (opts.ceil !== undefined && s < -0.02) r = Math.min(r, Math.max(0.6, (opts.ceil - 0.22 - pivot[1]) / -s));
        return Math.min(want, r);
      };
      const straight = back(0);
      if (straight >= Math.min(want * 0.86, this.liftTo ? 4 : 3.4) || opts.noClip) this.liftTo = 0; // (room enough: a close view from behind beats a far one from the rooftops)
      else {
        // (what it can see from there, less a little for every bit it has to swing; and it sticks with what it's got unless something's clearly better)
        const worth = (a, r) => Math.min(r, 4.6) - a * 2.6 + (a === this.liftTo ? 0.7 : 0); let b = 0, bs = worth(0, straight); for (const a of LIFTS) { if (this.pitch - a < -1.2) break; const s = worth(a, back(a)); if (s > bs + 0.05) { bs = s; b = a; } } this.liftTo = b;
      }
      this.lift += (this.liftTo - this.lift) * (1 - Math.exp(-dt * (this.liftTo > this.lift ? 7 : 3))); if (this.lift < 0.004 && !this.liftTo) this.lift = 0;
      const d = clamp(this.lift ? back(this.lift) : straight, 0.55, want), be = clamp(this.pitch - this.lift, -1.35, 1.2), bc = Math.cos(be), bs = Math.sin(be);
      // in quickly (two or three frames, so a corner going by is a glide and not a cut: what it passes through dissolves), out gently
      this.curDist += (d - this.curDist) * (d < this.curDist ? 1 - Math.exp(-dt * 24) : Math.min(1, dt * 4));
      this.near += (clamp((2.5 - this.curDist) / 1.5, 0, 1) - this.near) * (1 - Math.exp(-dt * 6));
      px = pivot[0] - Math.sin(this.yaw) * bc * this.curDist; py = pivot[1] - bs * this.curDist; pz = pivot[2] - Math.cos(this.yaw) * bc * this.curDist;
      // it looks down a little to keep you in the picture; in a fight what you're aiming at stays right in the middle
      tilt = -(this.lift * 0.62 + this.near * 0.1) * (opts.combat ? 0.25 : 1);
      const ground = this.world.land(px, pz, py) + 0.35;
      if (py < ground) py = ground;
      if (opts.ceil !== undefined && py > opts.ceil - 0.22) py = opts.ceil - 0.22;
      // and never right up against a wall at the side (the edge of the view would see through it)
      if (!opts.noClip && this.world.pushOut) [px, pz] = this.world.pushOut(px, py, pz, 0.4);
    }
    // a light rumble from the runners near top speed (off with reduced motion)
    if (opts.sled && opts.grounded && !opts.calm && !this.fp && speed > 16) {
      const a = Math.min(0.05, (speed - 16) * 0.004);
      this.rumT = (this.rumT || 0) + dt * 31;
      px += Math.sin(this.rumT * 1.7) * a * 0.6; py += Math.sin(this.rumT) * a + Math.sin(this.rumT * 2.3) * a * 0.5;
    }
    if (this.shakeT > 0) {
      this.shakeT -= dt;
      const a = this.shakeA * Math.max(0, this.shakeT) * 4;
      px += (Math.random() - 0.5) * a; py += (Math.random() - 0.5) * a; pz += (Math.random() - 0.5) * a;
      if (this.shakeT <= 0) this.shakeA = 0;
    }
    // kick spring (a little bouncy, settles in about a quarter of a second); small fixed steps so it feels the
    // same at any frame rate
    const ns = Math.max(1, Math.ceil(Math.min(dt, 0.1) * 120)), kd = Math.min(dt, 0.1) / ns;
    for (let k = 0; k < ns; k++) for (let i = 0; i < 2; i++) { this.kv[i] += (-300 * this.ko[i] - 14 * this.kv[i]) * kd; this.ko[i] += this.kv[i] * kd; }
    this.fovP *= Math.exp(-dt * 9);
    let lf = f;
    if (tilt) { const e = clamp(this.pitch + tilt, -1.4, 1.2), c = Math.cos(e); lf = this.f = [Math.sin(this.yaw) * c, Math.sin(e), Math.cos(this.yaw) * c]; } // (and the aim goes where the picture goes)
    if (Math.abs(this.ko[0]) + Math.abs(this.ko[1]) > 1e-4) {
      const kp = clamp(this.pitch + tilt + this.ko[0], -1.4, 1.3), ky = this.yaw + this.ko[1], ckp = Math.cos(kp);
      lf = [Math.sin(ky) * ckp, Math.sin(kp), Math.cos(ky) * ckp];
    }
    cam.pos[0] = px; cam.pos[1] = py; cam.pos[2] = pz;
    cam.target[0] = px + lf[0] * 10; cam.target[1] = py + lf[1] * 10; cam.target[2] = pz + lf[2] * 10;
    // speed widens the view: a little when you sprint, a lot when you're flying down a hill on a sled
    // (gentler with reduced motion)
    const rush = opts.sled ? clamp((speed - 6) * 0.7, 0, 12) : clamp((speed - 7) * 0.6, 0, 9);
    const targetFov = opts.scope ? opts.scopeFov || 14 : (this.fp ? 70 : 62 + this.near * 9) + rush * (opts.calm ? 0.4 : 1) - this.zoom * 26 - this.chg * 4;
    this.fov += (targetFov - this.fov) * Math.min(1, dt * (opts.scope ? 7 : 5));
    cam.fov = (this.fov + this.fovP) * Math.PI / 180;
  }
}
