// Keeps the frame rate up on weaker devices (big tablets especially) by trading looks for speed, one step at a
// time, and earning them back when there is room again.
//
// It watches the real time between drawn frames (not the clamped game step). When frames stay slow it moves one
// level down the ladder below; very slow frames move it faster. When frames stay quick for a while it tries one
// level up, and if that turns out slow again it goes back and leaves that level alone for a while.
//
// Each level is "base settings plus the first N savings", so the base (the Graphics setting) can change at any
// time and the current savings are simply re-applied on top.

export const STEPS = [
  { id: 'res85', label: 'res 85%', apply: (r) => { r.scale = 0.85; } },
  { id: 'ao', label: 'no AO', apply: (r) => { r.postAO = 0; } },
  { id: 'res72', label: 'res 72%', apply: (r) => { r.scale = 0.72; } },
  { id: 'post', label: 'no glow pass', apply: (r) => { r.post = false; } },
  { id: 'res60', label: 'res 60%', apply: (r) => { r.scale = 0.6; } },
  { id: 'shadow', label: 'no shadows', apply: (r) => { r.noShadows = true; } },
  { id: 'res50', label: 'res 50%', apply: (r) => { r.scale = 0.5; } },
  { id: 'near', label: 'shorter view', apply: (r) => { r.distMul = 0.75; } },
];

// Test pages (?test) only change resolution and AO, as before v0.20.1, so screenshots keep their look.
export const TEST_STEPS = STEPS.filter((s) => ['res85', 'ao', 'res72', 'res60'].includes(s.id));

export const GOV = {
  slowMs: 24, // slower than ~41 fps: too slow
  verySlowMs: 40, // slower than 25 fps: much too slow
  fastMs: 18.5, // quicker than ~54 fps: room to spare (at the 60 fps cap a fine device sits at 16.7)
  downAfter: 1.5, downAfterVerySlow: 0.6, // seconds of slow frames before stepping down
  upAfter: 8, // seconds of quick frames before trying a step up
  settle: 1, // seconds to ignore after a change (a new canvas size makes a hitch)
  retryAfter: 90, // a step up that turned out too slow is not tried again for this long
  gapMs: 2000, // longer gaps are pauses, not slow frames (and pause() skips the frame after the app was hidden)
  hitchMs: 250, // one long frame counts at most this much, so a single hitch can't step down on its own
};

export class Governor {
  constructor(renderer, steps = STEPS) {
    this.r = renderer; this.steps = steps;
    this.level = 0; this.avg = 16.7; this.slowT = 0; this.fastT = 0; this.settleT = 0;
    this.t = 0; this.minLevel = 0; this.minUntil = 0; this.upAt = -1;
    this.base = { scale: 1, post: renderer.post, postAO: renderer.postAO, noShadows: false, distMul: 1 };
  }

  // The Graphics setting's own values; current savings go back on top.
  setBase(b) { Object.assign(this.base, b); this.apply(); }

  apply() {
    const r = this.r;
    Object.assign(r, this.base);
    for (let i = 0; i < this.level; i++) this.steps[i].apply(r);
    if (r.postBroken) r.post = false; // this device can't do the glow pass at all
  }

  setLevel(l) {
    l = Math.max(0, Math.min(this.steps.length, l));
    if (l === this.level) return;
    this.level = l; this.apply();
    this.slowT = 0; this.fastT = 0; this.settleT = GOV.settle;
  }

  // ms: real time since the previous drawn frame. Returns true when the level changed.
  update(ms) {
    if (!(ms > 0)) return false;
    if (this.skip) { this.skip = false; return false; }
    if (ms > GOV.gapMs) return false;
    this.t += ms / 1000;
    const m = Math.min(ms, GOV.hitchMs), s = m / 1000; // (a long frame counts as at most a quarter second)
    this.avg = this.avg * 0.9 + m * 0.1;
    if (this.settleT > 0) { this.settleT -= ms / 1000; return false; }
    const before = this.level;
    if (this.avg > GOV.slowMs) {
      this.fastT = 0;
      this.slowT += s * (this.avg > GOV.verySlowMs ? GOV.downAfter / GOV.downAfterVerySlow : 1);
      if (this.slowT >= GOV.downAfter && this.level < this.steps.length) {
        // a step up that we just tried was too much: go back and don't try it again for a while
        if (this.upAt >= 0 && this.t - this.upAt < 6) { this.minLevel = this.level + 1; this.minUntil = this.t + GOV.retryAfter; }
        this.upAt = -1;
        this.setLevel(this.level + 1);
      }
    } else if (this.avg < GOV.fastMs) {
      this.slowT = Math.max(0, this.slowT - s);
      this.fastT += s;
      const blocked = this.t < this.minUntil && this.level - 1 < this.minLevel;
      if (this.fastT >= GOV.upAfter && this.level > 0 && !blocked) { this.setLevel(this.level - 1); this.upAt = this.t; }
    } else { this.slowT = Math.max(0, this.slowT - s); this.fastT = 0; }
    return this.level !== before;
  }

  // the app went to the background: the next gap is a pause, whatever its length
  pause() { this.skip = true; }

  fps() { return 1000 / this.avg; }
  label() { return this.level ? this.steps[this.level - 1].label : ''; }
}

// Tablets and phones (and iPads, which can say "Macintosh" and a fine pointer when a keyboard is attached).
export function isTouchDevice() {
  if (typeof navigator === 'undefined') return false;
  const coarse = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
  const ipad = navigator.maxTouchPoints > 1 && /Macintosh|iPad/.test(navigator.userAgent || '');
  return coarse || ipad || /iPhone|iPad|Android/.test(navigator.userAgent || '');
}

// How many pixels a touch device draws at each Graphics level. Phones fit well inside these; big tablets would
// otherwise draw three or four times what a phone does (an iPad at 1.4x is 1.9 million pixels a frame).
export const PIXEL_BUDGET = { low: 0.55e6, medium: 1.0e6, high: 1.7e6 };
export const MIN_BUDGET_DPR = 0.7;
