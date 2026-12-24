// The score (v0.35): every bar adds up, everybody has an instrument, recordings are in tune, the conductor changes tune
// on the beat and makes room for the little moments, and the director picks the right piece for what's going on.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CUES, STINGS, PEOPLE, HOMEKEY, ENERGY, line, chords, section, sting, midi } from '../client/js/audio/score.js';
import { INSTR, RATE, pick, sample, speed, making, made } from '../client/js/audio/instruments.js';
import { Conductor } from '../client/js/audio/Conductor.js';
import { choose } from '../client/js/game/ScoreDirector.js';

test('every bar of every tune has the right number of beats, over the same number of bars of chords', () => {
  const seen = new Set();
  for (const [c, C] of Object.entries(CUES)) for (const F of [...C.form, ...(C.open || [])]) {
    const B = C.b[F.b]; assert.ok(B, c + ' has no ' + F.b); if (seen.has(B)) continue; seen.add(B); const bt = B.bt || C.bt, ch = chords(B.ch, bt);
    ch.bars.forEach((b, i) => assert.ok(Math.abs(b - bt) < 1e-6, `${c} ${F.b} chords, bar ${i + 1}: ${b}`));
    for (const [k, v] of Object.entries(B)) { if (k === 'ch' || k === 'bt') continue; const l = line(v); l.bars.forEach((b, i) => assert.ok(Math.abs(b - bt) < 1e-6, `${c} ${F.b} ${k}, bar ${i + 1}: ${b} of ${bt}`)); assert.equal(l.bars.length, ch.bars.length, `${c} ${F.b} ${k}`); }
  }
  assert.ok(seen.size > 25);
});

test('no tune leans on a note a half step above the chord (a sour note) for longer than a passing beat', () => {
  for (const [c, C] of Object.entries(CUES)) for (const F of [...C.form, ...(C.open || [])]) { const B = C.b[F.b], bt = B.bt || C.bt, ch = chords(B.ch, bt); for (const k of ['mel', 'ctr', 'call', 'ans', 'far', 'glide']) if (B[k]) for (const n of line(B[k])) for (const q of ch) { const both = Math.min(n.t + n.d, q.t + q.d) - Math.max(n.t, q.t); if (both > 1.01 && !q.c.pcs.includes(n.m % 12)) assert.ok(!q.c.pcs.some((p) => (n.m - p + 1200) % 12 === 1), `${c} ${F.b} ${k} at beat ${n.t} over ${q.c.name}`); } }
});

test('every part is played by somebody, within reach of their instrument, and every piece has a key', () => {
  const look = (s, w) => { assert.ok(s.parts.length); for (const p of s.parts) { const I = INSTR[p.i]; assert.ok(I, w + ' ' + p.i); assert.ok(p.l in ENERGY, w); assert.ok(p.ev.length, `${w}: ${p.i} never plays`); for (const [t, m, d, v] of p.ev) { assert.ok(t >= 0 && t < s.beats && d > 0 && v > 0 && v < 1.4, w); if (!I.drum) { const [q] = pick(p.i, m); assert.ok(Math.abs(q - m) <= 7, `${w}: ${p.i} plays ${m}, nearest recording ${q}`); } } } };
  for (const c of Object.keys(CUES)) { assert.ok(c in HOMEKEY, c); CUES[c].form.forEach((_, k) => look(section(c, k), c + '/' + k)); (CUES[c].open || []).forEach((_, k) => look(section(c, k, true), c + '!')); }
  for (const n of [...Object.keys(STINGS), ...Object.keys(PEOPLE)]) look(sting(n), n);
});

test('the recordings are finite, never too loud, and the same whether made at once or a little at a time', () => {
  for (const [k, m] of [['vln', 72], ['cel', 79], ['slb', 1], ['hrn', 61]]) {
    const j = making(k, m); let n = 0; while (!j.step()) n++; assert.ok(n > 3, k + ' made in slices'); assert.ok(made(k, m)); const s = sample(k, m); let p = 0; for (const v of s.data) { assert.ok(Number.isFinite(v)); p = Math.max(p, Math.abs(v)); } assert.ok(p > 0.2 && p <= 1, k + ' ' + p);
    if (!INSTR[k].drum) assert.ok(Math.abs(speed(k, m, m) - 1) < 0.02);
  }
  // in tune: listen for the note we asked for against its neighbours a quarter tone away
  const s = sample('vln', 72), f = 440 * 2 ** (3 / 12), at = (hz) => { let a = 0, b = 0; for (let i = 0; i < s.data.length; i++) { const w = (i / RATE) * Math.PI * 2 * hz; a += s.data[i] * Math.cos(w); b += s.data[i] * Math.sin(w); } return Math.hypot(a, b); }; assert.ok(at(s.hz) > 4 * at(f * 2 ** (0.5 / 12)));
});

// a pretend sound card with a clock we turn by hand
function card() {
  const P = (v = 0) => ({ value: v, setValueAtTime(x) { this.value = x; }, setTargetAtTime(x) { this.value = x; }, cancelScheduledValues() {} }), N = (o = {}) => ({ connect(q) { return q; }, disconnect() {}, ...o });
  const c = { currentTime: 0, sampleRate: 48000, played: [], createGain: () => N({ gain: P(1) }), createBiquadFilter: () => N({ frequency: P(), Q: P() }), createOscillator: () => N({ frequency: P(), start() {} }), createStereoPanner: () => N({ pan: P() }), createConvolver: null, createBuffer: (n, len) => { const d = new Float32Array(len); return { length: len, getChannelData: () => d }; }, createBufferSource: () => N({ playbackRate: P(1), start(t) { c.played.push(t); }, stop() {} }) }; return c;
}
const spin = (B, c, secs) => { for (let t = 0; t < secs; t += 0.05) { c.currentTime += 0.05; B.make(1e9); B.tick(); } };

test('the conductor changes tune on a bar line, quick for a fight, and carries on where a tune left off', () => {
  const c = card(), B = new Conductor(); B.start(c, { connect() {} }); B.energy = 1; B.play('home'); B.make(1e9); spin(B, c, 12); assert.equal(B.cue, 'home'); assert.ok(c.played.length > 60);
  const bar = 4 * 60 / CUES.home.bpm, t0 = B.t0; B.play('wild', { when: 'bar', via: 'harp' }); B.make(1e9); let was = 0; for (let i = 0; i < 80 && B.cue !== 'wild'; i++) { if (B.next && B.next.at) was = B.next.at; spin(B, c, 0.05); } assert.equal(B.cue, 'wild'); assert.ok(Math.abs(((was - t0) / bar) - Math.round((was - t0) / bar)) < 1e-6, 'on a bar line');
  B.play('scuffle', { when: 'beat', via: 'drum' }); const t = c.currentTime; for (let i = 0; i < 60 && B.cue !== 'scuffle'; i++) spin(B, c, 0.05); assert.ok(c.currentTime - t < 1.2, 'a fight starts within about a beat');
  B.pos.home = 2; B.play('home'); for (let i = 0; i < 80 && B.cue !== 'home'; i++) spin(B, c, 0.05); assert.equal(B.k, 2, 'the village carries on where it was');
  B.play(null); spin(B, c, 4); assert.equal(B.cue, null); const n = c.played.length; spin(B, c, 2); assert.equal(c.played.length, n, 'silence');
});

test('it never books a note in the past, or stumbles when the page was asleep', () => {
  const c = card(), B = new Conductor(); let bad = 0; B.start(c, { connect() {} }); B.energy = 2; B.play('scuffle'); B.make(1e9); const mk = c.createBufferSource; c.createBufferSource = () => { const s = mk(), st = s.start; s.start = (t) => { if (t < c.currentTime - 1e-6) bad++; st(t); }; return s; };
  spin(B, c, 6); c.currentTime += 30; const n = c.played.length; B.tick(); assert.ok(c.played.length - n < 40, 'no pile-up'); spin(B, c, 3); assert.equal(bad, 0); assert.ok(B.voices.length < 90);
});

test('little moments: the band makes room, a bigger one takes over, an equal one waits, and it is played in the key of the music', () => {
  const c = card(), B = new Conductor(); B.start(c, { connect() {} }); B.energy = 1; B.play('home'); B.make(1e9); spin(B, c, 2); assert.equal(B.key, 5); assert.equal(B.level('tune'), 1);
  assert.ok(B.sting('questDone')); assert.ok(B.level('tune') < 0.2); B.sting('levelUp'); assert.equal(B.after, 'levelUp'); spin(B, c, 7); assert.equal(B.stingName, 'levelUp'); B.sting('win'); assert.equal(B.stingName, 'win'); B.sting('found'); assert.equal(B.stingName, 'win'); assert.equal(B.after, null); spin(B, c, 9); assert.equal(B.level('tune'), 1); assert.equal(B.sting('nothing'), false);
});

test('layers come in as things heat up', () => {
  const B = new Conductor(); B.energy = 0; assert.deepEqual(['bed', 'tune', 'beat', 'drive', 'blaze'].map((l) => B.level(l)), [1, 1, 0, 0, 0]); B.energy = 2; assert.deepEqual(['beat', 'drive', 'blaze'].map((l) => B.level(l)), [1, 1, 0]); B.energy = 3; assert.equal(B.level('blaze'), 1); B.talk(true); assert.ok(B.level('tune') < 0.5 && B.level('bed') === 1);
});

test('the director: what plays where', () => {
  const is = (s, cue, lo = 0, hi = 3) => { const W = choose({ heat: 0, move: 0, ...s }); assert.equal(W.cue, cue, JSON.stringify(s)); assert.ok(W.e >= lo && W.e <= hi, `${cue} energy ${W.e}`); assert.ok(CUES[W.cue]); return W; };
  is({ zone: 'village', move: 1 }, 'home', 0.9, 1); is({ zone: 'village', night: true }, 'night', 0, 0.3); is({ zone: 'lake' }, 'lake'); is({ zone: 'forest' }, 'wild'); is({ zone: null, night: true }, 'stars'); is({ zone: 'camp' }, 'camp'); is({ zone: 'castle' }, 'castle'); is({ zone: 'hamlet' }, 'hamlet'); is({ zone: 'overlook' }, 'sea'); is({ inside: 'in_workshop', zone: 'workshop' }, 'toys'); is({ inside: 'in_cabin', zone: 'village' }, 'night'); is({ zone: 'village', barn: true }, 'stables');
  assert.equal(is({ zone: 'forest', fight: true, heat: 1 }, 'scuffle', 1.4, 3).how.when, 'beat'); is({ sled: true, sp: 24, zone: 'mountains' }, 'sled', 2.9, 3); is({ race: { on: true, sp: 26 } }, 'race', 2, 3); is({ slide: { sp: 20 } }, 'whoosh', 1.2, 2); is({ slide: { sp: 34 } }, 'whoosh', 2.5, 3); is({ slide: { sp: 20, big: true } }, 'whoosh', 3, 3); is({ fly: { sp: 16 } }, 'sky', 1, 1); is({ fly: { sp: 23 } }, 'sky', 2.5, 3);
  is({ teams: true, heat: 0 }, 'battle', 1, 1.3); is({ teams: true, last: true }, 'battle', 3, 3); is({ teams: true, over: true, won: true }, 'party'); is({ teams: true, over: true, won: false }, 'home', 0, 0);
  // the delves, their bosses, and afterwards
  is({ d: 'workshop', room: 'belts' }, 'sneak', 0, 1); is({ d: 'workshop', room: 'belts', fight: true, heat: 2 }, 'sneak', 2, 3); is({ d: 'hollow', room: 'gorge' }, 'hollow'); is({ d: 'lighthouse', room: 'cellar' }, 'sea'); is({ d: 'lighthouse', room: 'cellar', fight: true, heat: 1 }, 'scuffle');
  for (const [d, cue] of [['workshop', 'boss_jack'], ['hollow', 'boss_paw'], ['lighthouse', 'boss_gull'], ['palace', 'boss_show']]) { const early = is({ d, boss: { d, t: 1, k: 1, ph: 1 } }, cue, 0, 1), on = is({ d, boss: { d, t: 9, k: 0.9, ph: 1 } }, cue, 1.9, 2.1), late = is({ d, boss: { d, t: 60, k: 0.2, ph: 3 } }, cue, 3, 3); assert.ok(early.e < on.e && on.e < late.e); assert.ok(is({ d, boss: { d, t: 30, k: 0.5, ph: 2, open: true } }, cue, 3, 3).how.open); assert.ok(CUES[cue].open); }
  is({ d: 'workshop', room: 'hall', dwon: true }, 'toys'); is({ d: 'hollow', room: 'spring', dwon: true }, 'hollow'); is({ d: 'palace', room: 'waltz' }, 'waltz'); is({ d: 'palace', room: 'waltz', wound: true }, 'party'); is({ d: 'palace', room: 'table', wound: true }, 'table'); is({ d: 'palace', room: 'throne', dwon: true }, 'waltz', 0, 1); is({ d: 'palace', room: 'throne', dwon: true, gave: true }, 'letter', 0, 1); is({ theEnd: true }, 'end'); is({ party: true, zone: 'village' }, 'party');
});

test("Jack's waltz turns into Silent Night: the same shape, the half step made whole", () => {
  const J = line(CUES.waltz.b.A.mel).slice(0, 4).map((n) => n.m), S = line(CUES.night.b.SN.mel).slice(0, 4).map((n) => n.m); assert.deepEqual([J[1] - J[0], J[2] - J[0]], [1, 0]); assert.deepEqual([S[1] - S[0], S[2] - S[0]], [2, 0]); assert.ok(J[3] < J[0] && S[3] < S[0]); assert.equal(CUES.letter.form[0].b, 'ASK'); assert.equal(CUES.letter.form[1].b, 'SN'); assert.equal(midi('A4'), 69);
});

test('a fight starts when it should: one on you or two on them, and never just after a boss has gone', async () => {
  const { ScoreDirector } = await import('../client/js/game/ScoreDirector.js'); const P = new Map([['i', { id: 'i', x: 2, y: 0, z: 0 }], ['f', { id: 'f', x: 1, y: 0, z: 0 }]]);
  const g = { now: 10, players: P, isEnemy: (p) => p.id === 'i', me: { m: { x: 0, y: 0, z: 0, vx: 0, vz: 0 } }, mode: { teams: true }, state: 'playing' }, on = (f) => { const D = new ScoreDirector(g); f(D); D.read(0.05); return D.fight; };
  assert.equal(on((D) => D.hit({ by: 'i', id: 'me' }, true)), true); assert.equal(on((D) => D.hit({ by: 'me', id: 'i' }, false)), false); assert.equal(on((D) => { D.hit({ by: 'me', id: 'i' }, false); D.hit({ by: 'me', id: 'i' }, false); }), true);
  assert.equal(on((D) => { for (let k = 0; k < 5; k++) D.hit({ by: 'me', id: 'f' }, false); }), false, 'not with friends'); assert.equal(on((D) => { D.truce = 14; for (let k = 0; k < 5; k++) D.hit({ by: 'i', id: 'me' }, true); }), false, 'not in the peace after a boss');
  const D = new ScoreDirector(g); D.hit({ by: 'i', id: 'me' }, true); D.read(0.05); assert.ok(D.fight); P.get('i').x = 90; for (let k = 0; k < 40; k++) D.read(0.2); assert.equal(D.fight, false, 'and it is over once you have got away');
});
