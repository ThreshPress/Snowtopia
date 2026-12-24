// Plays the score without a browser: node tools/score-render.mjs <cue|sting|all> [energy 0-3] [seconds] [out dir]
// A plain copy of what Conductor.js asks the sound card to do (same recordings, same mix), to WAV files, for measuring
// and listening. "--only str,vln" keeps just those instruments.
import fs from 'node:fs';
import { INSTR, RATE, pick, sample, speed, hall } from '../client/js/audio/instruments.js';
import { CUES, STINGS, PEOPLE, ENERGY, section, sting, writeOut } from '../client/js/audio/score.js';
const R = 44100, args = process.argv.slice(2), only = args.includes('--only') ? args[args.indexOf('--only') + 1].split(',') : null;
const run = (g) => { let q; do q = g.next(); while (!q.done); return q.value; };
export function mix(events, secs, { wet = 1 } = {}) {
  const n = Math.round(secs * R), dl = new Float32Array(n), dr = new Float32Array(n), wl = new Float32Array(n), wr = new Float32Array(n);
  for (const [t, i, m, d, v] of events) {
    if (only && !only.includes(i)) continue; const I = INSTR[i], [b] = pick(i, m), s = sample(i, b), rate = (speed(i, b, m) * RATE) / R, x = s.data, L = x.length, a = I.a || 0.001, rel = I.r || 0.05, g = v * v * 0.6 + v * 0.4, amp = g * I.gain;
    const ang = ((I.pan || 0) + 1) * Math.PI / 4, pl = Math.cos(ang) * amp, pr = Math.sin(ang) * amp, i0 = Math.round(t * R), len = I.held ? Math.round((d + rel * 1.8) * R) : Math.min(Math.floor((L - 2) / rate), I.cut ? Math.round((d + 0.3) * R) : 1e9), off = I.held ? (i0 * 7919) % L : 0; let e = 0;
    const ka = 1 - Math.exp(-1 / (R * a / 3)), kr = Math.exp(-1 / (R * rel / 3)), dn = Math.round(d * R); let ph = off, lfo = 0;
    for (let k = 0; k < len && i0 + k < n; k++) { if (I.held) { if (k < dn) e += (1 - e) * ka; else e *= kr; } else e = 1; const q = ph | 0, f = ph - q, y = (x[q] * (1 - f) + x[(q + 1) % L] * f) * e, j = i0 + k; if (j >= 0) { dl[j] += y * pl; dr[j] += y * pr; wl[j] += y * pl * I.wet; wr[j] += y * pr * I.wet; } const vib = I.vib && k > R * 0.22 ? 1 + I.vib * Math.sin((k / R) * TAU5) * Math.min(1, (k / R - 0.22) * 3) : 1; ph += rate * vib; if (ph >= L) { if (I.held) ph -= L; else break; } }
  }
  if (!wet) return [dl, dr]; const [hl, hr] = run(hall(R)); conv(wl, hl, dl, wet); conv(wr, hr, dr, wet); return [dl, dr];
}
const TAU5 = Math.PI * 2 * 5.1;
function fft(re, im, inv) { const n = re.length; for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } } for (let len = 2; len <= n; len <<= 1) { const a = ((inv ? 2 : -2) * Math.PI) / len, h = len >> 1, c = new Float64Array(h), s = new Float64Array(h); for (let k = 0; k < h; k++) { c[k] = Math.cos(a * k); s[k] = Math.sin(a * k); } for (let i = 0; i < n; i += len) for (let k = 0; k < h; k++) { const p = i + k, q = p + h, xr = re[q] * c[k] - im[q] * s[k], xi = re[q] * s[k] + im[q] * c[k]; re[q] = re[p] - xr; im[q] = im[p] - xi; re[p] += xr; im[p] += xi; } } }
function conv(x, h, out, g) { let N = 1; while (N < h.length * 2) N <<= 1; const B = N - h.length + 1, hr = new Float64Array(N), hi = new Float64Array(N); hr.set(h); fft(hr, hi); for (let o = 0; o < x.length; o += B) { const re = new Float64Array(N), im = new Float64Array(N); re.set(x.subarray(o, Math.min(x.length, o + B))); fft(re, im); for (let k = 0; k < N; k++) { const a = re[k] * hr[k] - im[k] * hi[k]; im[k] = re[k] * hi[k] + im[k] * hr[k]; re[k] = a; } fft(re, im, true); for (let k = 0; k < N && o + k < out.length; k++) out[o + k] += (re[k] / N) * g; } }
export function cueEvents(cue, energy, secs, { from = 0, open = false } = {}) { const C = CUES[cue], spb = 60 / C.bpm, ev = []; let t = 0.05, k = from; const form = open ? C.open : C.form; const marks = []; while (t < secs) { const s = section(cue, k % form.length, open); marks.push([t, s.name]); for (const p of s.parts) { const g = Math.max(0, Math.min(1, energy - (ENERGY[p.l] - 1))); if (g < 0.02) continue; for (const [b, m, d, v] of p.ev) ev.push([t + b * spb, p.i, m, d * spb, v * Math.sqrt(g)]); } t += s.beats * spb; k++; } ev.marks = marks; return ev; }
export function stingEvents(name, key = 0, t0 = 0.05) { const s = sting(name), spb = 60 / s.bpm, ev = []; for (const p of s.parts) for (const [b, m, d, v] of p.ev) ev.push([t0 + b * spb, p.i, INSTR[p.i].drum ? m : m + key, d * spb, v]); ev.len = s.beats * spb; return ev; }
export function wav(file, [l, r], g = 1) { const n = l.length, b = Buffer.alloc(44 + n * 4); b.write('RIFF', 0); b.writeUInt32LE(36 + n * 4, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22); b.writeUInt32LE(R, 24); b.writeUInt32LE(R * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 4, 40); for (let i = 0; i < n; i++) { b.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(l[i] * g * 32767))), 44 + i * 4); b.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(r[i] * g * 32767))), 46 + i * 4); } fs.writeFileSync(file, b); }
export const R_OUT = R;
if (process.argv[1] && process.argv[1].endsWith('score-render.mjs')) {
  const what = args[0] || 'all', e = args[1] != null && !isNaN(+args[1]) ? +args[1] : 1, secs = +args[2] || 40, dir = args[3] || '/tmp/score'; fs.mkdirSync(dir, { recursive: true });
  const names = what === 'all' ? [...Object.keys(CUES), ...Object.keys(STINGS), ...Object.keys(PEOPLE)] : what.split(',');
  for (const n of names) { let ev, len = secs; if (CUES[n]) ev = cueEvents(n, e, secs); else { ev = stingEvents(n); len = ev.len + 2; } const a = mix(ev, len); let p = 0, s = 0; for (let i = 0; i < a[0].length; i++) { p = Math.max(p, Math.abs(a[0][i]), Math.abs(a[1][i])); s += a[0][i] ** 2 + a[1][i] ** 2; } console.log(n.padEnd(12), 'peak', p.toFixed(2), 'rms', (10 * Math.log10(s / a[0].length / 2)).toFixed(1) + 'dB', ev.marks ? ev.marks.map((m) => m[1] + '@' + m[0].toFixed(0)).join(' ') : ''); wav(`${dir}/${n}.wav`, a, 0.5); }
}
