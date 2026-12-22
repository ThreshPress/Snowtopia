// Small animation helpers for the character view (v0.21): springs for follow-through, overlap and wobble, and
// a few easing curves. Purely visual.

// A damped spring pulled towards a target. kick() adds speed (an impulse), so a hit or a landing makes it dip,
// overshoot and settle. k: stiffness, damp: 1 = no overshoot, lower = bouncier.
export class Spring {
  constructor(k = 120, damp = 0.7, x = 0) { this.k = k; this.damp = damp; this.x = x; this.v = 0; }
  step(target, dt) {
    // fixed little sub-steps, so it behaves the same at 30, 60 or 120 frames a second and never blows up
    let t = Math.min(dt, 0.1);
    const c = 2 * Math.sqrt(this.k) * this.damp;
    while (t > 1e-6) {
      const h = Math.min(t, 1 / 120);
      this.v += ((target - this.x) * this.k - this.v * c) * h;
      this.x += this.v * h;
      t -= h;
    }
    return this.x;
  }
  kick(v) { this.v += v; return this; }
  set(x) { this.x = x; this.v = 0; return this; }
}

export const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const smooth = (x) => { x = clamp01(x); return x * x * (3 - 2 * x); };
export const easeOut = (x) => 1 - Math.pow(1 - clamp01(x), 3);
// up and back down within 0..1 (a soft hump), for moves that go out and come back
export const hump = (x) => (x <= 0 || x >= 1 ? 0 : Math.sin(x * Math.PI));
// in quickly, hold, out softly: an envelope for fidgets (a = fade-in share, b = fade-out share)
export const envelope = (x, a = 0.2, b = 0.3) => (x <= 0 || x >= 1 ? 0 : x < a ? smooth(x / a) : x > 1 - b ? smooth((1 - x) / b) : 1);
export const wrapA = (a) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };
