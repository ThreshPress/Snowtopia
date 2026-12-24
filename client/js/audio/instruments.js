// The little chip-orchestra (v0.35). Every instrument is a handful of short recordings the game makes itself, out of
// sums, the first time they're wanted (no audio files): warm strings, a soft horn, celesta, harp, sleigh bells, and a
// couple of friendly old-console voices. Playing a recording costs a phone next to nothing, so a whole score can run
// under a fight. No WebAudio in here: just numbers in, Float32Arrays out, so Node can play it too (tools/score-render.mjs).
export const RATE = 32000;
const TAU = Math.PI * 2, hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
// the same "random" every time
function dice(seed) { let s = (seed * 2654435761) >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }

// ------------------------------------------------------------------ held notes
// Built the other way round: say how much of every pitch there should be, and turn that into a wave. Spreading each
// harmonic a little (cents) is what makes one note sound like a room full of players; and it loops without a seam.
// (all of the making is written so it can stop for breath: "yield" every millisecond or so, and carry on next frame)
function* ifft(re, im) {
  const n = re.length; for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } if ((i & 16383) === 0) yield; }
  for (let len = 2; len <= n; len <<= 1) {
    yield; const a = TAU / len, wr = Math.cos(a), wi = Math.sin(a), h = len >> 1;
    for (let i = 0; i < n; i += len) { if (i === n >> 1) yield; let cr = 1, ci = 0; for (let k = 0; k < h; k++) { const p = i + k, q = p + h, xr = re[q] * cr - im[q] * ci, xi = re[q] * ci + im[q] * cr; re[q] = re[p] - xr; im[q] = im[p] - xi; re[p] += xr; im[p] += xi; const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t; } }
  }
}
// amp(n, f): how loud harmonic n (at f Hz) is; cents: how far each one's spread; pure: how much stays dead centre
function* held(midi, { N = 32768, amp, cents = 0, pure = 0, breath = 0, seed = 1 }) {
  const re = new Float64Array(N), im = new Float64Array(N), r = dice(seed * 131 + midi), f0 = hz(midi), bin = RATE / N, k0 = Math.max(1, Math.round(f0 / bin));
  for (let n = 1; n < 60; n++) {
    const c = k0 * n, f = c * bin; if (f > RATE * 0.44) break; const a = amp(n, f); if (a < 1e-4) continue;
    if (n < 12 || n % 3 === 0) yield;
    if (cents > 0) {
      const w = Math.max(0.6, ((Math.pow(2, cents / 1200) - 1) * f) / bin), R = Math.ceil(w * 2.6); let s = 0; for (let k = -R; k <= R; k++) s += Math.exp(-(k * k) / (w * w)) ** 2; const g = (a * Math.sqrt(1 - pure)) / Math.sqrt(s);
      for (let k = -R; k <= R; k++) { const i = c + k; if (i < 1 || i >= N / 2) continue; const m = g * Math.exp(-(k * k) / (w * w)), p = r() * TAU; re[i] += m * Math.cos(p); im[i] += m * Math.sin(p); }
      if (pure > 0) { const p = r() * TAU; re[c] += a * Math.sqrt(pure) * Math.cos(p); im[c] += a * Math.sqrt(pure) * Math.sin(p); }
    } else im[c] -= a; // (all in step: the sharp-edged, chippy kind of wave)
  }
  if (breath > 0) { const lo = Math.round((f0 * 1.5) / bin), hi = Math.min(N / 2 - 1, Math.round(5200 / bin)); for (let i = lo; i < hi; i += 3) { const m = (breath * 0.02) / Math.sqrt(1 + (i - lo) * bin * 0.002), p = r() * TAU; re[i] += m * Math.cos(p); im[i] += m * Math.sin(p); } }
  yield* ifft(re, im); yield; return { data: level(Float32Array.from(re), 0.2), loop: true, hz: k0 * bin };
}
// to a set loudness (rms), never past full scale
function level(d, rms) { let s = 0, p = 0; for (let i = 0; i < d.length; i++) { s += d[i] * d[i]; p = Math.max(p, Math.abs(d[i])); } const g = Math.min(rms / (Math.sqrt(s / d.length) || 1), 0.98 / (p || 1)); for (let i = 0; i < d.length; i++) d[i] *= g; return d; }
function peak(d, v) { let p = 0; for (let i = 0; i < d.length; i++) p = Math.max(p, Math.abs(d[i])); const g = v / (p || 1); for (let i = 0; i < d.length; i++) d[i] *= g; return d; }

// ------------------------------------------------------------------ struck and plucked notes
// parts: [times the pitch, how loud, how long it rings (seconds)]; click: a little knock at the start
function* struck(midi, len, parts, { click = 0, bright = 0, seed = 1 } = {}) {
  const n = Math.round(len * RATE), d = new Float32Array(n), f0 = hz(midi), r = dice(seed * 77 + midi);
  for (const [m, v, t60] of parts) { yield; const f = f0 * m; if (f > RATE * 0.45) continue; const w = (TAU * f) / RATE, c = Math.cos(w), s = Math.sin(w), k = Math.exp(-6.9 / (t60 * RATE)); let x = 0, y = v; const p = r() * 0.6; { const q = Math.cos(p) * y; x = Math.sin(p) * y; y = q; } for (let i = 0; i < n; i++) { if ((i & 16383) === 16383) yield; d[i] += x; const t = (x * c + y * s) * k; y = (y * c - x * s) * k; x = t; } }
  if (click) { let lp = 0; const m = Math.round(0.012 * RATE); for (let i = 0; i < m; i++) { lp += ((r() * 2 - 1) - lp) * (0.25 + bright); d[i] += lp * click * (1 - i / m) ** 2; } }
  yield; for (let i = 0; i < 40; i++) d[i] *= i / 40; for (let i = 0, e = Math.min(n, 1600); i < e; i++) d[n - 1 - i] *= i / e; return { data: peak(d, 0.8), hz: f0 };
}
// noise through a simple filter pair, shaped by env(t)
function* hush(len, lo, hi, env, seed) { const n = Math.round(len * RATE), d = new Float32Array(n), r = dice(seed), a = 1 - Math.exp((-TAU * hi) / RATE), b = 1 - Math.exp((-TAU * lo) / RATE); let x = 0, x2 = 0, y = 0; for (let i = 0; i < n; i++) { if (i % 9000 === 8999) yield; x += ((r() * 2 - 1) - x) * a; x2 += (x - x2) * a; y += (x2 - y) * b; d[i] = (x2 - y) * env(i / RATE); } return d; }

const roll = (f, at, slope) => 1 / (1 + Math.pow(f / at, slope)), hump = (f, c, w) => Math.exp(-(((f - c) / w) ** 2));
const SPAN = (a, b, st) => { const o = []; for (let m = a; m <= b; m += st) o.push(m); return o; };

// kind: 'held' notes loop for as long as they're wanted (a: how long they take to speak, r: to die away, vib: how much
// they sing); the rest are one-shots. at: which notes get made; anything between is the nearest one, sped up or
// slowed down. gain and pan: the seat in the band; wet: how much of the hall you hear with it
export const INSTR = {
  // -- the warm ones
  str: { held: 1, at: SPAN(33, 90, 5), make: (m) => held(m, { N: 65536, cents: 24, pure: 0.68, seed: 1, amp: (n, f) => Math.pow(n, -1.15) * roll(f, 2300, 3) * (0.75 + 0.5 * hump(f, 620, 420)) }), a: 0.22, r: 0.42, gain: 0.37, pan: 0, wet: 0.42 },
  vln: { held: 1, at: SPAN(52, 92, 5), make: (m) => held(m, { N: 65536, cents: 14, pure: 0.89, seed: 2, amp: (n, f) => Math.pow(n, -1.0) * roll(f, 3000, 3) * (0.7 + 0.5 * hump(f, 1100, 700)) }), a: 0.09, r: 0.26, vib: 0.0035, gain: 0.62, pan: -0.22, wet: 0.42 },
  cho: { held: 1, at: SPAN(48, 86, 6), make: (m) => held(m, { N: 65536, cents: 20, pure: 0.76, breath: 0.5, seed: 3, amp: (n, f) => Math.pow(n, -0.9) * (0.9 * hump(f, 520, 330) + 0.34 * hump(f, 980, 300) + 0.07 * hump(f, 2700, 600) + 0.1 * roll(f, 700, 2)) }), a: 0.3, r: 0.6, gain: 0.5, pan: 0.08, wet: 0.6 },
  hrn: { held: 1, at: SPAN(36, 80, 5), make: (m) => held(m, { cents: 5, pure: 0.8, seed: 4, amp: (n, f) => [0, 1, 0.82, 0.62, 0.36, 0.22, 0.13, 0.08, 0.05, 0.03][n] * roll(f, 1500, 2.5) || 0 }), a: 0.07, r: 0.2, vib: 0.0016, gain: 0.72, pan: 0.28, wet: 0.5 },
  flt: { held: 1, at: SPAN(57, 96, 5), make: (m) => held(m, { cents: 3, pure: 0.88, breath: 1, seed: 5, amp: (n) => [0, 1, 0.34, 0.12, 0.045, 0.02][n] || 0 }), a: 0.05, r: 0.13, vib: 0.0045, gain: 0.62, pan: -0.3, wet: 0.42 },
  // -- the friendly old-console voices, with the corners rounded off
  cla: { held: 1, at: SPAN(38, 92, 5), make: (m) => held(m, { cents: 2, pure: 0.85, seed: 6, amp: (n, f) => (n % 2 ? 1 / Math.pow(n, 1.18) : 0.05 / n) * roll(f, 2400, 3) }), a: 0.025, r: 0.09, vib: 0.0022, gain: 0.62, pan: 0.18, wet: 0.32 },
  tpt: { held: 1, at: SPAN(48, 88, 5), make: (m) => held(m, { cents: 3, pure: 0.85, seed: 7, amp: (n, f) => (Math.abs(Math.sin(n * Math.PI * 0.25)) / n) * roll(f, 2900, 3) }), a: 0.022, r: 0.1, vib: 0.002, gain: 0.72, pan: 0.34, wet: 0.42 },
  bss: { held: 1, at: SPAN(26, 56, 5), make: (m) => held(m, { cents: 3, pure: 0.7, seed: 8, amp: (n, f) => (n === 1 ? 1 : n === 2 ? 0.42 : (n % 2 ? 0.5 : 0.18) / n) * roll(f, 520, 2.4) }), a: 0.03, r: 0.12, gain: 0.78, pan: 0, wet: 0.14 },
  // -- struck and plucked
  cel: { at: SPAN(55, 103, 6), make: (m) => struck(m, 1.9, [[1, 1, 1.7], [2, 0.16, 1.0], [4, 0.2, 0.42], [6.4, 0.05, 0.16]], { click: 0.05, seed: 1 }), gain: 0.5, pan: 0.2, wet: 0.45 },
  glk: { at: SPAN(72, 108, 6), make: (m) => struck(m, 1.6, [[1, 1, 1.5], [2.76, 0.24, 0.5], [5.4, 0.09, 0.16]], { click: 0.08, bright: 0.4, seed: 2 }), gain: 0.7, pan: -0.32, wet: 0.5 },
  mbx: { at: SPAN(60, 102, 6), make: (m) => struck(m, 1.7, [[1, 1, 1.5], [2.005, 0.32, 0.9], [3.01, 0.14, 0.55], [5.93, 0.1, 0.18]], { click: 0.1, bright: 0.3, seed: 3 }), gain: 0.5, pan: 0.05, wet: 0.4 },
  hrp: { at: SPAN(36, 96, 6), make: (m) => struck(m, 2.0, [1, 2, 3, 4, 5, 6, 7].map((n) => [n * (1 + n * n * 0.00012), Math.pow(n, -1.35) * (n % 5 ? 1 : 0.4), 2.2 / Math.pow(n, 0.75)]), { click: 0.06, seed: 4 }), gain: 0.62, pan: -0.38, wet: 0.42 },
  piz: { at: SPAN(38, 86, 6), make: (m) => struck(m, 0.6, [1, 2, 3, 4, 5].map((n) => [n, Math.pow(n, -1.1), 0.5 / Math.pow(n, 0.8) * Math.pow(2, (60 - m) / 36)]), { click: 0.16, seed: 5 }), gain: 0.95, pan: 0.12, wet: 0.34 },
  tub: { at: SPAN(50, 80, 6), make: (m) => struck(m, 3.6, [[0.5, 0.22, 3.4], [1, 0.9, 3.2], [1.19, 0.16, 1.6], [1.5, 0.3, 1.9], [2, 0.7, 2.2], [2.52, 0.26, 1.1], [3.01, 0.22, 0.8], [4.1, 0.1, 0.4]], { click: 0.05, seed: 6 }), gain: 0.55, pan: -0.12, wet: 0.6 },
  tmp: { at: SPAN(36, 54, 6), make: (m) => struck(m, 1.3, [[1, 1, 1.0], [1.5, 0.5, 0.6], [1.99, 0.32, 0.45], [2.44, 0.15, 0.3]], { click: 0.5, seed: 7 }), gain: 0.7, pan: 0.05, wet: 0.45 },
  // -- things you shake and tap (one pitch each; the number picks a slightly different one, so no two shakes match)
  slb: { drum: 3, make: function* (k) { const n = Math.round(0.26 * RATE), d = new Float32Array(n), r = dice(900 + k); for (let b = 0; b < 16; b++) { if (b % 3 === 2) yield; const f = 4300 + r() * 7200, w = (TAU * f) / RATE, t = 0.05 + r() * 0.12, v = 0.4 + r() * 0.6, o = Math.floor(r() * 0.02 * RATE), kk = Math.exp(-5 / (t * RATE)); let e = v; for (let i = o; i < n; i++) { d[i] += Math.sin(w * (i - o)) * e; e *= kk; } } for (let i = 0; i < 60; i++) d[i] *= i / 60; return { data: peak(d, 0.6) }; }, gain: 1.0, pan: -0.15, wet: 0.24 },
  tri: { drum: 1, make: () => struck(96, 1.4, [[1, 0.5, 1.1], [2.3, 0.7, 1.2], [3.18, 0.6, 0.9], [4.1, 0.3, 0.5]], { seed: 8 }), gain: 0.42, pan: 0.42, wet: 0.5 },
  shk: { drum: 2, make: function* (k) { return { data: peak(yield* hush(0.11, 4200, 12000, (t) => Math.min(1, t / 0.012) * Math.exp(-t * 38), 31 + k), 0.6) }; }, gain: 0.6, pan: 0.3, wet: 0.16 },
  wdb: { drum: 2, make: (k) => struck(k ? 84 : 79, 0.16, [[1, 1, 0.09], [2.4, 0.4, 0.05]], { click: 0.3, seed: 9 }), gain: 1.1, pan: 0.36, wet: 0.24 },
  sdr: { drum: 2, make: function* (k) { const d = yield* hush(0.22, 900, 7600, (t) => Math.exp(-t * 24) + 0.25 * Math.exp(-t * 9), 51 + k), b = (yield* struck(55, 0.22, [[1, 1, 0.12], [1.6, 0.5, 0.08]], { seed: 10 })).data; peak(d, 0.6); for (let i = 0; i < d.length; i++) d[i] += b[i] * 0.3; return { data: peak(d, 0.7) }; }, gain: 0.85, pan: 0.02, wet: 0.3 },
  bdr: { drum: 1, make: function* () { const n = Math.round(0.5 * RATE), d = new Float32Array(n); let p = 0; for (let i = 0; i < n; i++) { const t = i / RATE; p += (TAU * (46 + 60 * Math.exp(-t * 26))) / RATE; d[i] = Math.sin(p) * Math.exp(-t * 9) * Math.min(1, t / 0.004); } return { data: peak(d, 0.85) }; }, gain: 0.62, pan: 0, wet: 0.24 },
  cym: { drum: 1, make: function* () { return { data: peak(yield* hush(2.6, 2600, 11000, (t) => (t < 1.5 ? (t / 1.5) ** 2.6 : Math.exp(-(t - 1.5) * 3.2)), 71), 0.5) }; }, gain: 0.3, pan: -0.05, wet: 0.45 },
  tap: { drum: 1, make: function* () { return { data: peak(yield* hush(1.4, 2300, 10000, (t) => Math.min(1, t / 0.004) * Math.exp(-t * 4.4), 81), 0.5) }; }, gain: 0.3, pan: -0.1, wet: 0.45 }, // (a cymbal, brushed)
};
export const isDrum = (k) => !!INSTR[k].drum;
// which recording plays this note, and how fast
export function pick(k, midi) { const I = INSTR[k]; if (I.drum) return [((midi % I.drum) + I.drum) % I.drum, 1]; let b = I.at[0]; for (const m of I.at) if (Math.abs(m - midi) < Math.abs(b - midi)) b = m; return [b, 0]; }

const bank = new Map(), pitch = new Map(), keep = (id, s) => { bank.set(id, s); pitch.set(id, s.hz); return s; };
// one recording ({ data, loop, hz }), made the first time it's asked for
export function sample(k, m) { const id = k + ':' + m; let s = bank.get(id); if (!s) { const g = INSTR[k].make(m); let q; do q = g.next(); while (!q.done); s = keep(id, q.value); } return s; }
// the same, a little at a time: call step() until it says true
export function making(k, m) { const id = k + ':' + m; if (bank.has(id)) return { step: () => true }; const g = INSTR[k].make(m); return { step() { const q = g.next(); if (q.done && !bank.has(id)) keep(id, q.value); return q.done; } }; }
export const made = (k, m) => bank.has(k + ':' + m);
export const forget = (k, m) => bank.delete(k + ':' + m); // (once it's in the sound card's own memory)
// how fast to play recording m of instrument k to get this note
export function speed(k, m, midi) { if (INSTR[k].drum) return 1; const id = k + ':' + m; return hz(midi) / (pitch.get(id) || sample(k, m).hz); }

// the hall: a soft, dark, not very long echo (left and right a little different)
export function* hall(rate, len = 1.9) {
  const n = Math.round(len * rate), out = [];
  for (let c = 0; c < 2; c++) {
    const d = new Float32Array(n), r = dice(5000 + c); let lp = 0;
    for (let i = 0; i < n; i++) { if (i % 9000 === 8999) yield; const t = i / rate, e = Math.exp(-t * (6.2 / len)) * Math.min(1, t / 0.018), a = Math.max(0.05, 0.42 * Math.exp(-t * 1.5)); lp += ((r() * 2 - 1) - lp) * a; d[i] = (lp / Math.sqrt(a)) * e; }
    for (const [ms, v] of [[11, 0.5], [19, 0.36], [27, 0.3], [41, 0.2]]) d[Math.round(((ms + c * 3) / 1000) * rate)] += v * 0.8;
    let s = 0; for (const v of d) s += v * v; const g = 1 / Math.sqrt(s); for (let i = 0; i < n; i++) d[i] *= g; out.push(d);
  }
  return out;
}
