// Keeps the frame rate up on weaker devices (big tablets especially) by trading looks for speed, one step at a
// time, and earning them back when there is room again.
//
// It watches the real time between drawn frames (not the clamped game step). When frames stay slow it moves
// down the ladder below; very slow frames move it faster and further. When frames stay quick for a while it tries one
// level up, and if that turns out slow again it goes back and leaves that level alone for a while.
//
// Each level is "base settings plus the first N savings", so the base (the Graphics setting) can change at any
// time and the current savings are simply re-applied on top.
//
// v0.41: the finishing pass (smooth edges, sharpening, colour) stays on all the way down and the picture never gets smaller
// than about half, because it's drawn up to full size there. Before, an old iPad ended up at a quarter of the pixels with nothing
// to smooth them, looked like building blocks, and was no faster for it: it was the number of things that held it up.
// So what's cheap to look at goes first, and the things that cost the picture most go last.

export const STEPS = [
  { id: 'res88', label: 'res 88%', apply: (r) => { r.scale = 0.88; } },
  { id: 'near', label: 'lighter scenery', apply: (r) => { r.lodMul = 0.6; } },
  { id: 'ao', label: 'no contact shading', apply: (r) => { r.postAO = 0; } },
  { id: 'res77', label: 'res 77%', apply: (r) => { r.scale = 0.77; } },
  { id: 'view', label: 'shorter view', apply: (r) => { r.distMul = 0.75; r.lodMul = 0.4; } },
  { id: 'glow', label: 'no glow', apply: (r) => { r.postBloom = 0; } },
  { id: 'res66', label: 'res 66%', apply: (r) => { r.scale = 0.66; } },
  { id: 'shadow', label: 'no shadows', apply: (r) => { r.noShadows = true; } },
  { id: 'res56', label: 'res 56%', apply: (r) => { r.scale = 0.56; r.distMul = 0.6; } },
  { id: 'out', label: 'smaller picture', apply: (r) => { r.outMul = 0.8; r.scale = 0.66; } }, // (the finishing pass itself, for the very slowest)
];

// Test pages (?test) only change resolution and AO, as before v0.20.1, so screenshots keep their look.
export const TEST_STEPS = STEPS.filter((s) => ['res88', 'ao', 'res77', 'res66'].includes(s.id));

export const GOV = {
  slowMs: 19.6, // slower than ~51 fps: some frames are missing the screen's turn (it used to settle for 41)
  verySlowMs: 28, // slower than ~36 fps: much too slow, two steps at once
  awfulMs: 40, // slower than 25 fps: three
  fastMs: 18, // quicker than ~55 fps: room to spare (at the 60 fps cap a fine device sits at 16.7)
  downAfter: 1.2, downAfterVerySlow: 0.6, // seconds of slow frames before stepping down
  upAfter: 8, // seconds of quick frames before trying a step up
  settle: 0.8, // seconds to ignore after a change (a new picture size makes a hitch)
  retryAfter: 90, // a step up that turned out too slow is not tried again for this long (and twice as long each time)
  gapMs: 2000, // longer gaps are pauses, not slow frames (and pause() skips the frame after the app was hidden)
  hitchMs: 250, // one long frame counts at most this much, so a single hitch can't step down on its own
};

export class Governor {
  constructor(renderer, steps = STEPS) {
    this.r = renderer; this.steps = steps;
    this.level = 0; this.avg = 16.7; this.slowT = 0; this.fastT = 0; this.settleT = 0;
    this.t = 0; this.minLevel = 0; this.minUntil = 0; this.upAt = -1; this.fails = 0;
    this.k = 1; // (a screen that's held to fewer than 60 frames a second, see screenRate: everything's judged against that)
    this.base = { scale: 1, post: renderer.post, postAO: renderer.postAO, postBloom: renderer.postBloom, noShadows: false, distMul: 1, lodMul: 1, outMul: 1 };
  }

  // The Graphics setting's own values; current savings go back on top.
  setBase(b) { Object.assign(this.base, b); this.apply(); }

  apply() {
    const r = this.r;
    Object.assign(r, this.base); r.scale = 1;
    for (let i = 0; i < this.level; i++) this.steps[i].apply(r);
    r.scale *= this.base.scale; // (Medium's own picture is a bit smaller to begin with)
    if (r.postBroken) r.post = false; // this device can't do the finishing pass at all
  }

  setLevel(l) {
    l = Math.max(0, Math.min(this.steps.length, l));
    if (l === this.level) return;
    this.level = l; this.apply();
    this.slowT = 0; this.fastT = 0; this.settleT = GOV.settle; this.sinceT = 0;
  }

  // How often the screen itself asks for a picture when there's nothing to draw (screenRate). An iPad in Low Power Mode
  // only asks 30 times a second: making the picture worse can't help that, so it's no reason to.
  setScreen(ms) { this.screenMs = ms; this.k = Math.max(1, Math.min(4, ms / 16.7)); }
  get capped() { return this.k > 1.5; }

  // ms: real time since the previous drawn frame. Returns true when the level changed.
  update(ms) {
    if (!(ms > 0)) return false;
    if (this.skip) { this.skip = false; return false; }
    if (ms > GOV.gapMs) return false;
    this.t += ms / 1000;
    const m = Math.min(ms, GOV.hitchMs), s = m / 1000, K = this.k; // (a long frame counts as at most a quarter second)
    this.avg = this.avg * 0.9 + m * 0.1;
    if (this.settleT > 0) { this.settleT -= ms / 1000; if (this.settleT <= 0) this.avg = Math.min(this.avg, 250); return false; }
    const before = this.level; this.sinceT = (this.sinceT || 0) + s;
    if (this.avg > GOV.slowMs * K) {
      this.fastT = 0;
      this.slowT += s * (this.avg > GOV.verySlowMs * K ? GOV.downAfter / GOV.downAfterVerySlow : 1);
      if (this.slowT >= GOV.downAfter && this.level < this.steps.length) {
        // a step up that we just tried was too much: go back and don't try it again for a while
        const back = this.upAt >= 0 && this.t - this.upAt < 6;
        if (back) { this.minLevel = this.level + 1; this.minUntil = this.t + GOV.retryAfter * 2 ** Math.min(4, this.fails++); }
        this.upAt = -1;
        this.setLevel(this.level + (back ? 1 : this.avg > GOV.awfulMs * K ? 3 : this.avg > GOV.verySlowMs * K ? 2 : 1));
      }
    } else if (this.avg < GOV.fastMs * K) {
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

// How many thousandths of a second the screen leaves between pictures when there's nothing to draw: the middle one of a
// few. (16.7 is the usual; an iPhone or iPad in Low Power Mode holds every web page to 33.)
export async function screenRate(n = 9) {
  const T = []; let last = await new Promise((r) => requestAnimationFrame(r));
  for (let i = 0; i < n; i++) { const t = await new Promise((r) => requestAnimationFrame(r)); T.push(t - last); last = t; }
  return T.sort((a, b) => a - b)[n >> 1];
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
// (the finished picture; at Medium the scene inside it is drawn at 0.8 of that each way, see QUALITY in main.js)
export const PIXEL_BUDGET = { low: 0.55e6, medium: 1.5e6, high: 1.7e6 };
export const MIN_BUDGET_DPR = 0.7;
