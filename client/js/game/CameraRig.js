// Third/first-person camera with collision, smoothing, shake and speed FOV.
import { clamp } from '../../../shared/math.js';

// How far behind you the third-person camera sits (metres). Settings → Camera distance picks a preset; a two-finger
// pinch in game (Ctrl + mouse wheel or a trackpad pinch on a computer) fine-tunes between min and max, and pinching
// in past min switches to first person.
export const CAM_DIST = { close: 5.2, normal: 7, far: 9.6, min: 3.6, max: 11.5 };
export const camPreset = (d) => { for (const k of ['close', 'normal', 'far']) if (Math.abs(d - CAM_DIST[k]) < 0.4) return k; return ''; };

export class CameraRig {
  constructor(cam, world) {
    this.cam = cam; this.world = world;
    this.yaw = 0; this.pitch = -0.12; this.dist = CAM_DIST.normal; this.curDist = CAM_DIST.normal; this.fp = false;
    this.shakeT = 0; this.shakeA = 0; this.fov = 62; this.zoom = 0;
    this.f = [0, 0, 1]; this.right = [-1, 0, 0]; this.side = 0.55;
    // view kick: a springy nudge of where the camera looks (aim is untouched), and a quick FOV punch
    this.ko = [0, 0]; this.kv = [0, 0]; this.fovP = 0; this.chg = 0;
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
    let px, py, pz;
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
      const pivot = [p[0] + right[0] * this.side, p[1] + height * 0.95 + 0.35 + far * 1.0, p[2] + right[2] * this.side];
      // indoors (opts.ceil: the room's ceiling height) the camera stays under the ceiling
      if (opts.ceil !== undefined) pivot[1] = Math.min(pivot[1], opts.ceil - 0.35);
      // packing a snowball draws the camera in a touch, like pulling back a bowstring
      this.chg += ((opts.charge || 0) - this.chg) * Math.min(1, dt * 6);
      // on a sled the camera sits further back, and drifts back a little more as you pick up speed
      const sledBack = opts.sled ? clamp((speed - 10) * 0.07, 0, 1.3) : 0;
      this.sledBack = (this.sledBack || 0) + (sledBack - (this.sledBack || 0)) * Math.min(1, dt * 2);
      let want = (opts.sled ? Math.max(6.6, this.dist * 1.12) + this.sledBack : this.dist) * (1 - this.zoom * 0.45) * (1 - this.chg * 0.07);
      // opts.noClip: riding the zipline, the camera passes through the lookout's rails rather than snapping in
      const r = opts.noClip ? { t: want + 0.3 } : this.world.raycast(pivot[0], pivot[1], pivot[2], -f[0], -f[1], -f[2], want + 0.3, 0.25, true);
      const d = clamp(r.t - 0.3, 0.6, want);
      this.curDist = d < this.curDist ? d : this.curDist + (d - this.curDist) * Math.min(1, dt * 4);
      px = pivot[0] - f[0] * this.curDist; py = pivot[1] - f[1] * this.curDist; pz = pivot[2] - f[2] * this.curDist;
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
    if (Math.abs(this.ko[0]) + Math.abs(this.ko[1]) > 1e-4) {
      const kp = clamp(this.pitch + this.ko[0], -1.4, 1.3), ky = this.yaw + this.ko[1], ckp = Math.cos(kp);
      lf = [Math.sin(ky) * ckp, Math.sin(kp), Math.cos(ky) * ckp];
    }
    cam.pos[0] = px; cam.pos[1] = py; cam.pos[2] = pz;
    cam.target[0] = px + lf[0] * 10; cam.target[1] = py + lf[1] * 10; cam.target[2] = pz + lf[2] * 10;
    // speed widens the view: a little when you sprint, a lot when you're flying down a hill on a sled
    // (gentler with reduced motion)
    const rush = opts.sled ? clamp((speed - 6) * 0.7, 0, 12) : clamp((speed - 7) * 0.6, 0, 9);
    const targetFov = opts.scope ? opts.scopeFov || 14 : (this.fp ? 70 : 62) + rush * (opts.calm ? 0.4 : 1) - this.zoom * 26 - this.chg * 4;
    this.fov += (targetFov - this.fov) * Math.min(1, dt * (opts.scope ? 7 : 5));
    cam.fov = (this.fov + this.fovP) * Math.PI / 180;
  }
}
