// The conductor (v0.35): plays the score (score.js) on the instruments (instruments.js), live. It keeps the beat, adds
// and drops layers as things heat up and calm down, changes tune on a bar line rather than in the middle of a note,
// and leaves room for the little moments (a quest done, a new place found). What to play when is ScoreDirector's job.
import { INSTR, RATE, pick, sample, speed, making, made, forget, hall } from './instruments.js';
import { CUES, HOMEKEY, STINGS, PEOPLE, ENERGY, section, sting } from './score.js';

const AHEAD = 0.32; // how far ahead notes get booked (so a slow frame never makes the band stumble)
const RANK = { win: 5, questDone: 4, levelUp: 4, aww: 4, questStart: 3, found: 3, thaw: 2 };
const wants = (cue, o = {}) => { // the recordings a cue needs, soonest first
  const C = CUES[cue], out = new Set(); (o.open ? C.open || [] : C.form).forEach((_, k) => { if (o.first && k !== (o.from || 0) % C.form.length) return; for (const p of section(cue, k, o.open).parts) for (const e of p.ev) out.add(p.i + ':' + pick(p.i, e[1])[0]); }); return [...out];
};
const wantsSting = (n) => { const out = new Set(); for (const p of sting(n).parts) for (const e of p.ev) for (const k of [-5, 0, 2, 5]) out.add(p.i + ':' + pick(p.i, INSTR[p.i].drum ? e[1] : e[1] + k)[0]); return [...out]; };

export class Conductor {
  constructor() {
    this.ctx = null; this.cue = null; this.open = false; this.next = null; this.energy = 0; this.talking = false; this.cold = 0; this.pos = {}; // (which section each cue's up to, so coming home doesn't always start the tune again)
    this.jobs = []; this.queued = new Set(); this.buf = new Map(); this.voices = []; this.chans = new Map(); this.seats = new Map(); this.levels = {}; this.hold = { k: 1, until: 0, rank: 0 }; this.booked = 0; this.stingEnd = this.stingRank = 0; this.after = null;
  }
  // -- the instruments get made a little at a time, before anybody needs them
  want(ids, front = false) { const fresh = ids.filter((id) => !this.queued.has(id)); for (const id of fresh) this.queued.add(id); if (front) { const rest = this.jobs.filter((j) => !ids.includes(j.id)), now = this.jobs.filter((j) => ids.includes(j.id)); this.jobs = [...now, ...fresh.map((id) => ({ id })), ...rest]; } else this.jobs.push(...fresh.map((id) => ({ id }))); }
  prepare(cue, front) { if (!CUES[cue]) return; if (front) this.want(wants(cue, { first: true, from: this.pos[cue] || 0 }), true); this.want(wants(cue)); if (CUES[cue].open) this.want(wants(cue, { open: true })); }
  prepareSting(...names) { for (const n of names) this.want(wantsSting(n)); }
  // spend up to ms on it; true when there's nothing left to do
  make(ms) { const t = performance.now(); while (this.jobs.length) { const j = this.jobs[0]; if (!j.m) { const [k, m] = j.id.split(':'); j.m = making(k, +m); } if (j.m.step()) this.jobs.shift(); if (performance.now() - t > ms) return false; } return true; }
  ready(cue, o = {}) { return wants(cue, { first: !o.open, from: this.pos[cue] || 0, open: o.open }).every((id) => { const [k, m] = id.split(':'); return this.buf.has(id) || made(k, +m); }); }

  // -- the room and the seats
  start(ctx, out, { echo = true } = {}) {
    this.ctx = ctx; this.sum = ctx.createGain(); this.lid = ctx.createBiquadFilter(); this.lid.type = 'lowpass'; this.lid.frequency.value = 19000; this.lid.Q.value = 0.3; this.sum.connect(this.lid).connect(out);
    this.lfo = ctx.createOscillator(); this.lfo.frequency.value = 5.1; this.lfo.start(); this.echoOn = echo && !!ctx.createConvolver; if (this.echoOn) this.hallJob = hall(ctx.sampleRate, 1.4); // (the least able phones do without the echo: it's the dearest part)
  }
  // (the echo's made in slices too, and plugged in when it's done)
  hallStep() { if (!this.hallJob) return; const q = this.hallJob.next(); if (!q.done) return; this.hallJob = null; const c = this.ctx, [l, r] = q.value, b = c.createBuffer(2, l.length, c.sampleRate); b.getChannelData(0).set(l); b.getChannelData(1).set(r); this.rev = c.createConvolver(); this.rev.normalize = false; this.rev.buffer = b; this.rev.connect(this.sum); for (const s of this.seats.values()) s.send.connect(this.rev); }
  echo(on) { if (on === this.echoOn) return; if (!this.rev) { if (!on) { this.echoOn = false; this.hallJob = null; } return; } this.echoOn = on; for (const s of this.seats.values()) { try { if (on) s.send.connect(this.rev); else s.send.disconnect(); } catch { /* already */ } } }
  seat(i) {
    let s = this.seats.get(i); if (s) return s; const c = this.ctx, I = INSTR[i], p = c.createStereoPanner ? c.createStereoPanner() : c.createGain(); if (p.pan) p.pan.value = I.pan || 0; const send = c.createGain(); send.gain.value = I.wet || 0; p.connect(this.sum); p.connect(send); if (this.rev && this.echoOn) send.connect(this.rev);
    s = { p, send, vib: null }; if (I.vib) { s.vib = c.createGain(); s.vib.gain.value = I.vib; this.lfo.connect(s.vib); } this.seats.set(i, s); return s;
  }
  chan(i, l) { const id = i + l; let g = this.chans.get(id); if (!g) { g = this.ctx.createGain(); g.gain.value = this.level(l); g.l = l; g.connect(this.seat(i).p); this.chans.set(id, g); } return g; }
  // how loud a layer should be just now
  level(l) { if (l === '*') return 1; const e = ENERGY[l]; let k = e === 0 ? 1 : Math.sqrt(Math.max(0, Math.min(1, this.energy - e + 1))); if (l === 'tune' && this.talking) k *= 0.42; return k * this.hold.k; }
  levelsNow(now) { for (const l of ['bed', 'fig', 'tune', 'beat', 'drive', 'blaze']) { const k = this.level(l), w = this.levels[l]; if (w !== undefined && Math.abs(w - k) < 0.015) continue; this.levels[l] = k; const tc = this.hold.k < 1 && w > k ? 0.07 : k > (w || 0) ? 0.28 : 0.8; for (const g of this.chans.values()) if (g.l === l) { g.gain.cancelScheduledValues(now); g.gain.setTargetAtTime(k, now, tc); } } }

  buffer(i, m) {
    const id = i + ':' + m; let b = this.buf.get(id); if (b) return b;
    if (!made(i, m)) { // (not made yet: the nearest one that is, or wait)
      this.want([id], true); if (INSTR[i].drum) return null; let best = null, bd = 99; for (const q of INSTR[i].at) if ((this.buf.has(i + ':' + q) || made(i, q)) && Math.abs(q - m) < bd) { bd = Math.abs(q - m); best = q; } if (best === null || bd > 13) return null; return { ...this.buffer(i, best), near: 1 };
    }
    const s = sample(i, m), a = this.ctx.createBuffer(1, s.data.length, RATE); a.getChannelData(0).set(s.data); b = { a, m, secs: s.data.length / RATE }; this.buf.set(id, b); forget(i, m); return b;
  }
  // one note
  note(t, i, l, midi, d, v, now, trim = 1) {
    const I = INSTR[i], [m] = pick(i, midi), b = this.buffer(i, m); if (!b) return; const c = this.ctx, s = c.createBufferSource(), g = c.createGain(), r = (this.booked * 0.618034) % 1, amp = (v * v * 0.6 + v * 0.4) * I.gain * trim * (this.echoOn ? 1 : 1.3) * (0.94 + 0.12 * r), T = Math.max(t + (I.drum ? 0.004 : 0.012) * ((r * 7.3) % 1), now + 0.005), rate = speed(i, b.m, midi);
    s.buffer = b.a; s.playbackRate.value = rate; let end;
    if (I.held) { s.loop = true; g.gain.setValueAtTime(0, T); g.gain.setTargetAtTime(amp, T, I.a / 3); g.gain.setTargetAtTime(0, T + d, I.r / 3); end = T + d + I.r * 1.7; if (I.vib && d > 0.45) this.seat(i).vib.connect(s.playbackRate); s.start(T, (this.booked * 0.137) % 0.9); s.stop(end); }
    // (struck and plucked notes ring on, but not for ever: a run of quick ones needn't keep a dozen going)
    else { const whole = b.secs / rate, ring = Math.max(0.95, d * 3.5); g.gain.setValueAtTime(amp, now); s.start(T); if (ring < whole - 0.2) { end = T + ring + 0.2; g.gain.setTargetAtTime(0, T + ring - 0.1, 0.07); s.stop(end); } else end = T + whole; }
    s.connect(g).connect(this.chan(i, l)); this.voices.push({ s, g, t: T, end, l }); this.booked++;
  }
  // everything still sounding stops for a new tune, gently
  cut(at, tc, only) { for (const o of this.voices) { if (only ? o.l !== only : o.l === '*') continue; if (o.end <= at) continue; try { o.g.gain.cancelScheduledValues(Math.max(at, o.t)); if (o.t >= at - 0.004) { o.g.gain.setValueAtTime(0, o.t); o.s.stop(o.t + 0.01); } else { o.g.gain.setTargetAtTime(0, at, tc); o.s.stop(at + tc * 5); } } catch { /* finished */ } o.end = Math.min(o.end, at + tc * 5); } }

  // -- what to play. when: 'beat' (quick: a fight) or 'bar'; via: how to get there ('harp', 'drum' or nothing)
  play(cue, { when = 'bar', via = null, open = false } = {}) {
    if (cue && !CUES[cue]) return; open = !!open && !!(cue && CUES[cue].open); const to = this.next || this; if (to.cue === cue && to.open === open) return; if (this.next && this.cue === cue && this.open === open) { this.next = null; return; }
    if (cue) this.prepare(cue, true); this.next = { cue, open, when, via, at: 0, asked: this.ctx ? this.ctx.currentTime : 0 };
  }
  get spb() { return 60 / CUES[this.cue].bpm; }
  get key() { const k = HOMEKEY[this.cue] ?? 0; return ((k + 6) % 12) - 6; }
  begin(cue, open, at) { this.cue = cue; this.open = open; if (!cue) { this.sec = null; return; } const F = open ? CUES[cue].open : CUES[cue].form; this.k = open ? 0 : (this.pos[cue] || 0) % F.length; this.load(at); }
  load(at) { const s = section(this.cue, this.k, this.open); if (!s.flat) s.flat = s.parts.flatMap((p) => p.ev.map((e) => [e[0], p.i, p.l, e[1], e[2], e[3]])).sort((a, b) => a[0] - b[0]); this.sec = s; this.t0 = at; this.e = 0; }
  // book everything up to time H
  book(H, now) {
    while (this.sec && this.cue) {
      const spb = this.spb, F = this.sec.flat; while (this.e < F.length) { const q = F[this.e], t = this.t0 + q[0] * spb; if (t >= H - 1e-4) return; this.e++; if (t < now - 0.12) continue; if (this.level(q[2]) > 0.02 || this.hold.k < 0.5) this.note(t, q[1], q[2], q[3], q[4] * spb, q[5], now, CUES[this.cue].g || 1); }
      const end = this.t0 + this.sec.beats * spb; if (end >= H) return; const n = (this.open ? CUES[this.cue].open : CUES[this.cue].form).length; this.k = (this.k + 1) % n; if (!this.open) this.pos[this.cue] = this.k; this.load(end);
    }
  }
  tick(ahead = AHEAD) {
    const c = this.ctx; if (!c) return; const now = c.currentTime, H = now + ahead; this.hallStep(); if (this.after && now > this.stingEnd - 0.2) this.sting(this.after); if (this.hold.k < 1 && now > this.hold.until) this.hold = { k: 1, until: 0, rank: 0 }; this.levelsNow(now);
    if (this.voices.length > 24 || this.voices.length && !this.next) this.voices = this.voices.filter((o) => o.end > now);
    if (this.sec && now > this.t0 + (this.sec.flat[this.e] ? this.sec.flat[this.e][0] : this.sec.beats) * this.spb + 0.4) { const late = now - (this.t0 + (this.sec.flat[this.e] ? this.sec.flat[this.e][0] : this.sec.beats) * this.spb); this.t0 += late + 0.05; } // (the page was asleep: carry on from the same place)
    let lim = H; const N = this.next;
    if (N) {
      if (!N.at && (!N.cue || this.ready(N.cue, N) || now - N.asked > 4)) { const lead = N.via === 'harp' ? 0.5 : 0.1; if (!this.sec) N.at = now + 0.12; else { const spb = this.spb, unit = (N.when === 'beat' ? 1 : this.sec.bt) * spb, k = Math.ceil((now + lead - this.t0) / unit - 1e-3); N.at = this.t0 + k * unit; } this.pickup(N, now); }
      if (N.at) lim = Math.min(H, N.at);
    }
    this.book(lim, now);
    if (N && N.at && H >= N.at) { const at = N.at; this.cut(at, N.via === 'drum' ? 0.09 : N.cue ? 0.22 : 0.6); this.next = null; this.begin(N.cue, N.open, at); this.book(H, now); }
  }
  // the bar before: a run up the harp into the new key, or a rattle of the drum
  pickup(N, now) {
    if (!N.cue || !this.sec) return; const key = HOMEKEY[N.cue];
    if (N.via === 'harp') { const n = 11, up = [0, 2, 4, 7, 9]; for (let k = 0; k < n; k++) this.note(N.at - 0.5 + (k * 0.5) / n, 'hrp', '*', 53 + ((key - 5 + 12) % 12) + 12 * Math.floor(k / 5) + up[k % 5], 0.4, 0.22 + k * 0.022, now); }
    else if (N.via === 'drum') { const s = 60 / CUES[N.cue].bpm; for (const [b, v] of [[0.5, 0.4], [0.25, 0.55]]) if (N.at - b * s > now) this.note(N.at - b * s, 'sdr', '*', 1, 0.2, v, now); this.note(N.at, 'tmp', '*', 36 + (key % 12) + (key % 12 < 2 ? 12 : 0), 1, 0.7, now); this.note(N.at, 'tap', '*', 0, 1, 0.5, now); }
  }
  // -- a little moment, in whatever key we're in. The band makes room, then comes back
  sting(name) {
    const c = this.ctx, S = sting(name); if (!c || !S) return false; const now = c.currentTime, rank = RANK[name] || 1;
    // (one at a time: something bigger takes over, something as big waits its turn, the rest let it finish)
    if (now < this.stingEnd - 0.25 && rank <= this.stingRank) { if (rank > 2 && this.stingRank < 5 && !this.after && this.stingEnd - now < 6 && name !== this.stingName) this.after = name; return true; }
    this.after = null; this.stingName = name;
    this.cut(now + 0.02, 0.06, '*'); const spb = 60 / S.bpm, key = this.next && this.next.at ? ((HOMEKEY[this.next.cue] ?? 0) + 6) % 12 - 6 : this.key, t0 = now + 0.05; for (const p of S.parts) for (const [b, m, d, v] of p.ev) this.note(t0 + b * spb, p.i, '*', INSTR[p.i].drum ? m : m + key, d * spb, v, now, 1.35);
    const len = S.beats * spb; this.stingEnd = t0 + len; this.stingRank = rank; this.stingAt = now; if (S.hold) { this.hold = { k: 1 - 0.9 * S.hold, until: t0 + len * 0.86, rank }; this.levelsNow(now); } return true;
  }
  talk(on) { this.talking = on; }
  // frozen: the whole band's on the other side of the ice. k: 0 (not at all) to 1
  muffle(k) { if (!this.ctx || Math.abs(k - this.cold) < 0.02) return; const thaw = k < this.cold; this.cold = k; this.lid.frequency.setTargetAtTime(19000 * Math.pow(0.026, k), this.ctx.currentTime, thaw ? 0.18 : 0.12); }
}
