// The score (v0.35). All of Snowball Kingdom's music, written down: no sound in here, just who plays what and when.
//
// Three tunes of our own run through everything:
//   HOME       the village, the title, the very end. Up through the chord to the top of the stairs, a lean, and gently down, like walking in the door
//   ADVENTURE  out in the snow, in the air, and whenever things are going right in a fight
//   JACK       a lonely waltz: up a half step and back. Raise that half step to a whole one and it turns into the
//              start of Silent Night, which is exactly what happens when he reads his letter
// and old carols (all long out of copyright) are woven into the places: Silent Night over the village at night, O
// Christmas Tree for skating, Good King Wenceslas at the Keep, Three Ships at the harbour, Jingle Bells on a sled, Ding Dong Merrily on High on the slopes, God
// Rest Ye Merry when the imps turn up, In the Bleak Midwinter out in the wild at night, Auld Lang Syne at the table
// nobody came to, and Leontovych's Shchedryk (1916, the tune people know as Carol of the Bells; this is our own
// arrangement of it) for the big fights.
//
// How it's written: a line is notes and how long they last in beats: "C5 F5/1.5 E5/.5 -/2 |" (no length: one beat;
// "-": a rest; "'": short; "^": leaned on). Bar lines are checked by tests/score.test.js. Chords: "Dm7 C7sus:2 F/A:2 |".
// A block is a stretch of music (chords and lines); a section says who plays it; a cue is a run of
// sections (g: a little louder or softer than written, so nothing jumps out).

const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export function midi(n) { const m = /^([A-G])(#|b)?(-?\d)$/.exec(n); if (!m) throw new Error('note? ' + n); return PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + (+m[3] + 1) * 12; }
const KIND = { '': [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], maj7: [0, 4, 7, 11], m7: [0, 3, 7, 10], 6: [0, 4, 7, 9], m6: [0, 3, 7, 9], sus: [0, 5, 7], '7sus': [0, 5, 7, 10], add9: [0, 2, 4, 7], 9: [0, 2, 4, 10], m9: [0, 2, 3, 7, 10], maj9: [0, 2, 4, 7, 11], m7b5: [0, 3, 6, 10] };
export function chord(s) { const m = /^([A-G](?:#|b)?)([^/]*)(?:\/([A-G](?:#|b)?))?$/.exec(s), k = m && KIND[m[2]]; if (!k) throw new Error('chord? ' + s); const r = midi(m[1] + '4') % 12, b = m[3] ? midi(m[3] + '4') % 12 : r; return { root: r, bass: b, pcs: k.map((q) => (q + r) % 12), name: s }; }
// a line of notes: [{ t, m (null: a rest), d, s (short), a (leaned on) }]
export function line(str) {
  const out = []; let t = 0; const bars = []; let from = 0;
  for (const w of str.trim().split(/\s+/)) { if (w === '|') { bars.push(t - from); from = t; continue; } const [n, d0] = w.split('/'), d = d0 ? +d0 : 1, s = n.includes("'"), a = n.includes('^'), q = n.replace(/['^]/g, ''); if (!(d > 0)) throw new Error('length? ' + w); if (q !== '-') out.push({ t, m: midi(q), d, s, a }); t += d; }
  if (t > from) bars.push(t - from); out.beats = t; out.bars = bars; return out;
}
export function chords(str, beats) {
  const out = []; let t = 0; const bars = []; let from = 0;
  for (const bar of str.split('|')) { const w = bar.trim().split(/\s+/).filter(Boolean); if (!w.length) continue; for (const q of w) { const [n, d] = q.split(':'), len = d ? +d : beats / w.length; out.push({ t, d: len, c: chord(n) }); t += len; } bars.push(t - from); from = t; }
  out.beats = t; out.bars = bars; return out;
}

// ------------------------------------------------------------------ who's playing (parts)
// L: a written line · P: held chords, moving as little as they can · A: broken chords (numbers climb the chord) · B: the
// bass (R the root, 5 the fifth, 8 the root up high) · K: little chords on the off-beats · D: things you tap and shake
// l (which layer): bed and fig always; tune goes quiet while somebody's talking; beat from energy 1 (you're moving, it's
// daytime, something's on), drive from 2 (danger, speed), blaze from 3 (the big moments)
const L = (i, ln, v = 0.8, o = {}) => ({ i, k: 'line', ln, v, l: 'tune', o: 0, ...o });
const P = (i, v = 0.5, lo = 53, hi = 72, o = {}) => ({ i, k: 'pad', v, lo, hi, l: 'bed', ...o });
const A = (i, pat, v = 0.4, lo = 60, o = {}) => ({ i, k: 'arp', pat: pat.split(' '), v, lo, st: 0.5, l: 'fig', ...o });
const B = (i, pat, v = 0.6, o = {}) => ({ i, k: 'bass', pat: pat.split(' '), v, st: 1, lo: 36, l: 'bed', ...o });
const K = (i, pat, v = 0.4, o = {}) => ({ i, k: 'stab', pat: pat.split(' '), v, st: 0.5, lo: 55, hi: 72, l: 'beat', ...o });
const D = (i, pat, v = 0.5, o = {}) => ({ i, k: 'drum', pat: pat.replace(/ /g, '').split(''), v, st: 0.5, l: 'beat', n: 0, ...o });
const S = (b, ...p) => ({ b, p: p.flat(9) });
const at = (l, ...p) => p.flat(9).map((q) => ({ ...q, l }));
const drive = (...p) => at('drive', ...p), blaze = (...p) => at('blaze', ...p), bed = (...p) => at('bed', ...p);

// ------------------------------------------------------------------ the tunes
const HOME = {
  A: { ch: 'F | Dm7 | Bbmaj7 | C7sus:2 C7:2 | A7/C#:2 Dm:2 | F/C | Gm7:2 C7:2 | F:2 Bb/F:1 F:1',
    mel: 'A4/.5 C5/.5 F5/2 E5 | D5/1.5 C5/.5 A4/2 | Bb4/.5 D5/.5 A5/2 G5 | F5/1.5 G5/.5 E5 C5 | A5/1.5 G5/.5 F5 D5 | C5 F5 A5/2 | Bb5 A5/.5 G5/.5 E5 G5 | F5/4',
    ctr: 'A3/2 C4/2 | F4/2 C4/2 | D4/2 F4/2 | Bb4/2 G4/2 | G4/2 F4/2 | A4/2 F4/2 | D4/2 E4/2 | C4/2 D4 C4' },
  // the same with the lights on: warmer chords underneath
  A2: { ch: 'F | D7/F# | Gm9 | C7sus:2 C7:2 | A7/C#:2 Dm:2 | Bbmaj7 | Gm7:2 C7:2 | F:2 Bb/F:1 F:1',
    mel: 'A4/.5 C5/.5 F5/2 E5 | D5/1.5 C5/.5 A4/2 | Bb4/.5 D5/.5 A5/2 G5 | F5/1.5 G5/.5 E5 C5 | A5/1.5 G5/.5 F5 D5 | C5 F5 A5/2 | Bb5 A5/.5 G5/.5 E5 G5 | F5/4',
    ctr: 'A3/2 C4/2 | F#4/2 D4/2 | Bb4/2 D4/2 | Bb4/2 G4/2 | G4/2 F4/2 | D4 F4 D4/2 | D4 F4 E4/2 | C4/2 D4 C4' },
  B: { ch: 'Bb | F/A | G7/B | C | Db | Eb | F/C | C9',
    mel: 'D5 F5 D5 Bb4 | C5/1.5 D5/.5 C5/2 | D5 G5 F5 D5 | E5/1.5 D5/.5 C5/2 | F5/1.5 Eb5/.5 Db5 Ab4 | G5/1.5 F5/.5 Eb5 Bb4 | A5/1.5 G5/.5 F5 C5 | D5 E5 G5/2',
    ctr: 'F4/4 | F4/2 A4/2 | G4/2 B4/2 | G4/2 E4/2 | F4/4 | G4/4 | A4/2 C5/2 | Bb4/4' },
  // a breath: bells far off (three notes everybody knows, hardly there)
  C: { ch: 'F | G/F | Bbmaj7 | Fadd9 | Dm7 | G7/B | Bbmaj7:2 C7sus:2 | F',
    far: 'A5 A5 A5/2 | A5 A5 A5/2 | A5 C6 F5/1.5 G5/.5 | A5/4 | -/4 | -/4 | D5/2 C5/2 | A4/4' },
  // in three, to go to sleep to
  LULL: { bt: 3, ch: 'F | Dm7 | Bbmaj7 | C7 | Dm7 | F/C | C7 | F', mel: 'A4/.5 C5/.5 F5/1.5 E5/.5 | D5/1.5 C5/.5 A4 | Bb4/.5 D5/.5 A5/1.5 G5/.5 | F5 E5 C5 | A5/1.5 G5/.5 F5 | C5 F5 A5 | Bb5 G5 E5 | F5/3', ctr: 'A3/2 C4 | F4/3 | D4/2 F4 | Bb4/2 G4 | F4/2 D4 | A4/3 | G4/2 Bb4 | A4/3' },
  // Silent Night (Gruber, 1818)
  SN: { bt: 3, ch: 'F | Fmaj7 | Dm7 | F | C7 | C/E | F | F7/Eb | Bb | Gm7 | F/A | Dm7 | Bb | G9/B | F/C | D7/F# | Gm9 | C7 | F | Dm7 | F/C | C7 | F | F',
    mel: 'C5/1.5 D5/.5 C5 | A4/3 | C5/1.5 D5/.5 C5 | A4/3 | G5/2 G5 | E5/3 | F5/2 F5 | C5/3 | D5/2 D5 | F5/1.5 E5/.5 D5 | C5/1.5 D5/.5 C5 | A4/3 | D5/2 D5 | F5/1.5 E5/.5 D5 | C5/1.5 D5/.5 C5 | A4/3 | G5/2 G5 | Bb5/1.5 G5/.5 E5 | F5/3 | A5/3 | F5 C5 A4 | C5/1.5 Bb4/.5 G4 | F4/3 | -/3',
    ctr: 'A4/3 | E4/3 | F4/3 | C4/3 | Bb4/3 | G4/3 | A4/3 | A4/3 | F4/3 | Bb4/3 | F4/3 | F4/3 | F4/3 | A4/2 B4 | A4/3 | F#4/3 | Bb4/2 A4 | Bb4/3 | A4/3 | C5/3 | A4/3 | E4/3 | C4/3 | -/3' },
  HUSH: { bt: 3, ch: 'Fadd9 | G/F | Fadd9 | Bbm6/F | Fadd9 | G/F | Bbmaj7 | C7sus' },
};
// the penguins' underground (v0.37)
const WHOOSH = {
  RUNS: { ch: 'G | G/B | C | D7 | Em7 | C | Am7:2 D7:2 | G',
    mel: "G4'/.5 B4'/.5 D5'/.5 G5/1.5 F#5/.5 D5/.5 | B4'/.5 D5'/.5 G5'/.5 B5/1.5 A5/.5 G5/.5 | E5'/.5 G5'/.5 C6/1.5 B5/.5 A5/.5 G5/.5 | F#5'/.5 A5'/.5 D5/2 D5'/.5 E5'/.5 | G5/1.5 F#5/.5 E5'/.5 B4'/.5 E5'/.5 G5'/.5 | E5/1.5 D5/.5 C5'/.5 G4'/.5 C5'/.5 E5'/.5 | C5'/.5 D5'/.5 E5'/.5 G5'/.5 F#5'/.5 E5'/.5 D5'/.5 A4'/.5 | G4'/.5 B4'/.5 D5'/.5 G5'/.5 G5' -",
    ctr: 'D4/2 B3/2 | D4/2 G4/2 | E4/2 G4/2 | F#4/2 A4/2 | B4/2 G4/2 | G4/2 E4/2 | E4/2 F#4/2 | D4/4' },
  SAIL: { ch: 'Eb | Bb/D | C | G/B | Ab | Eb/G | F | D7sus:2 D7:2',
    mel: 'Bb4/1.5 Eb5/.5 G5/2 | F5/1.5 D5/.5 Bb4/2 | G5/1.5 E5/.5 C5 E5 | D5/1.5 B4/.5 G4/2 | C5/1.5 Eb5/.5 Ab5/2 | G5/1.5 Eb5/.5 Bb4/2 | A5/1.5 F5/.5 C5 F5 | G5 A5 F#5 D5',
    ctr: 'G4/2 Eb4/2 | F4/2 D4/2 | E4/2 G4/2 | D4/2 G4/2 | Eb4/2 C4/2 | Bb3/2 Eb4/2 | F4/2 A4/2 | G4/2 F#4/2' },
};
const WILD = {
  T: { ch: 'D | D/F# | C | A7sus:2 A7:2 | Bm7 | Gmaj7 | Em7:2 A7:2 | D',
    mel: 'D5/1.5 A4/.5 D5 E5 | F#5/3 E5/.5 F#5/.5 | G5/1.5 E5/.5 C5 E5 | D5/2 C#5 A4 | D5/1.5 A4/.5 D5 F#5 | B5/3 A5 | G5 F#5/.5 E5/.5 C#5 E5 | D5/4',
    ctr: 'F#4/2 A4/2 | A4/2 D5/2 | E4/2 G4/2 | D4/2 E4/2 | F#4/2 A4/2 | D5/2 B4/2 | B4/2 A4/2 | A4/4' },
  // mostly sky: a horn calls, and something answers a long way off
  W: { ch: 'Dadd9 | C/D | G/D | Dadd9 | Dadd9 | C/D | Bbmaj7 | A7sus',
    call: 'A4 D5/2 E5 | D5/4 | B4 D5/2 G5 | F#5/4 | -/4 | -/4 | F5 D5/3 | E5/4', ans: '-/4 | -/2 G5 E5 | D5/4 | -/2 A5 F#5 | D5/4 | -/2 E5 G5 | F5/4 | -/4' },
  // In the Bleak Midwinter (Holst, 1906): its first two lines
  BLEAK: { ch: 'D | A/C#:2 Bm7:2 | Em7 | A7sus:2 A:2 | D/F# | Em7:2 Bm7:2 | A7sus | D',
    mel: 'F#4/1.5 G4/.5 A4 F#4 | E4/2 D4/2 | E4/1.5 F#4/.5 E4 B3 | E4/4 | F#4/1.5 G4/.5 A4 F#4 | E4/2 D4/2 | E4 F#4 E4/1.5 D4/.5 | D4/4', ctr: 'A4/4 | C#5/2 B4/2 | G4/4 | D5/2 C#5/2 | A4/4 | B4/4 | A4/4 | F#4/4' },
  STARS: { ch: 'Dadd9 | E/D | Dadd9 | E/D | Bm7 | E/D | Gmaj7 | A7sus', far: '-/4 | -/2 G#5 B5 | A5/4 | -/4 | -/2 F#5 D5 | E5/4 | -/2 B4 D5 | E5/4' },
};
const JACK = {
  A: { ch: 'Dm | Am | Bb | C | Dm/F | Gm | A7 | Dm', mel: 'A5/1.5 Bb5/.5 A5 | E5/2 - | F5/1.5 G5/.5 A5 | G5/3 | F5/1.5 E5/.5 F5 | D5/2 Bb4 | C#5/1.5 E5/.5 G5 | F5/3', ctr: 'F4/3 | C4/3 | D4/3 | E4/3 | A4/3 | Bb4/2 G4 | G4/3 | A4/3' },
  B: { ch: 'F | C/E | Dm | Bb | Gm | Dm/F | A7sus | A7', mel: 'C5 F5 A5 | G5/1.5 F5/.5 E5 | F5/2 D5 | D5/2 Bb4 | Bb4 D5 G5 | F5/1.5 E5/.5 D5 | E5/2 D5 | C#5/3', ctr: 'A4/3 | G4/3 | A4/3 | F4/3 | G4/3 | A4/3 | A4/3 | G4/3' },
  // before he's read it: he only ever had the first few words
  ASK: { ch: 'Dm | Am | Bbmaj7 | C7sus', mel: 'A4/1.5 Bb4/.5 A4 | E4/3 | A4/1.5 Bb4/.5 A4 | G4/3' },
};
// Shchedryk (Leontovych, 1916): the four bell notes that go round and round, with other tunes set against them
const BELLS = {
  O: { ch: 'Gm | Gm/F | Eb | Gm/D | Gm | Gm/F | Eb | D7', ost: 'Bb5 A5/.5 Bb5/.5 G5 | Bb5 A5/.5 Bb5/.5 G5 | Bb5 A5/.5 Bb5/.5 G5 | Bb5 A5/.5 Bb5/.5 G5 | Bb5 A5/.5 Bb5/.5 G5 | Bb5 A5/.5 Bb5/.5 G5 | Bb5 A5/.5 Bb5/.5 G5 | A5 G5/.5 A5/.5 F#5', low: 'G3/3 | F3/3 | Eb3/3 | D3/3 | G3/3 | F3/3 | Eb3/3 | D3/3' },
  JACK: { ch: 'Gm | Dm | Eb | F | Gm/Bb | Cm | D7 | Gm', ost: 'Bb5 A5/.5 Bb5/.5 G5 | A5 G5/.5 A5/.5 F5 | G5 F5/.5 G5/.5 Eb5 | A5 G5/.5 A5/.5 F5 | Bb5 A5/.5 Bb5/.5 G5 | G5 F5/.5 G5/.5 Eb5 | A5 G5/.5 A5/.5 F#5 | Bb5 A5/.5 Bb5/.5 G5',
    mel: 'D5/1.5 Eb5/.5 D5 | A4/2 - | Bb4/1.5 C5/.5 D5 | C5/3 | Bb4/1.5 A4/.5 Bb4 | G4/2 Eb4 | F#4/1.5 A4/.5 C5 | Bb4/3' },
  PAW: { ch: 'Gm | Eb | Cm | Bb | Gm | Eb | Cm:2 D7:1 | Gm', ost: 'Bb5 A5/.5 Bb5/.5 G5 | G5 F5/.5 G5/.5 Eb5 | G5 F5/.5 G5/.5 Eb5 | F5 Eb5/.5 F5/.5 D5 | Bb5 A5/.5 Bb5/.5 G5 | G5 F5/.5 G5/.5 Eb5 | G5 F5/.5 Eb5/.5 D5 | G5 A5/.5 Bb5/.5 G5',
    mel: 'G3/2 D4 | Eb4/1.5 D4/.5 Bb3 | C4/2 G4 | F4 Eb4 D4 | G3/2 D4 | G4/1.5 F4/.5 Eb4 | C4 Eb4 D4 | G3/3' },
  GULL: { ch: 'Gm | Gm:1.5 D7/F#:1.5 | Eb | D7 | Gm | Gm/Bb:1.5 D7:1.5 | Eb | D7:1.5 Gm:1.5', ost: 'Bb5 A5/.5 Bb5/.5 G5 | Bb5 A5/.5 A5/.5 F#5 | Bb5 A5/.5 Bb5/.5 G5 | A5 G5/.5 A5/.5 F#5 | Bb5 A5/.5 Bb5/.5 G5 | Bb5 A5/.5 A5/.5 F#5 | Bb5 A5/.5 Bb5/.5 G5 | A5 F#5/.5 G5/.5 G5',
    mel: 'G4 G4/.5 A4 Bb4/.5 | D5 Bb4/.5 A4 C5/.5 | Bb4 G4/.5 G4 Bb4/.5 | A4 F#4/.5 D4 D4/.5 | G4 G4/.5 A4 Bb4/.5 | D5 Bb4/.5 A4 C5/.5 | Bb4 G4/.5 G4/.5 A4/.5 Bb4/.5 | A4/1.5 G4/1.5' },
  // it's going well: the sun comes out, and the bells ring for you
  HERO: { ch: 'Bb | Bb/D | Ab | Bb | Gm7 | Ebmaj7 | F7 | Bb', ost: 'D6 C6/.5 D6/.5 Bb5 | D6 C6/.5 D6/.5 Bb5 | C6 Bb5/.5 C6/.5 Ab5 | D6 C6/.5 D6/.5 Bb5 | D6 C6/.5 D6/.5 Bb5 | G5 F5/.5 G5/.5 Eb5 | A5 G5/.5 A5/.5 F5 | D6 C6/.5 D6/.5 Bb5',
    mel: 'F4 Bb4 C5 | D5/2 C5/.5 D5/.5 | Eb5 C5 Ab4 | Bb4/2 F4 | F4 Bb4 D5 | G5/2 F5 | Eb5 D5/.5 C5/.5 A4 | Bb4/3', ctr: 'D4/3 | F4/3 | Ab4/2 Eb4 | D4/3 | D4/2 F4 | G4/2 Bb4 | A4/2 Eb4 | D4/3' },
};
const MERRY = { // God Rest Ye Merry, Gentlemen (traditional), and the imps' own tiptoe tune
  G: { ch: 'Dm | Bb:2 C:2 | Bb:2 Gm7:2 | Am | Dm | Bb:2 C:2 | Bb:2 Gm7:2 | Am | Gm | F:2 F/A:2 | Dm:2 Bb:2 | C | F | C:2 A7/C#:2 | Dm | C | F/A:2 Bb:2 | Dm/A:2 A7:2 | Dm | Dm',
    mel: 'D4 A4 A4 G4 | F4 E4 D4 C4 | D4 E4 F4 G4 | A4/3 D4 | D4 A4 A4 G4 | F4 E4 D4 C4 | D4 E4 F4 G4 | A4/3 A4 | Bb4 G4 A4 Bb4 | C5 D5 A4 G4 | F4 D4 E4 F4 | G4/2 F4 G4 | A4/2 Bb4 A4 | A4 G4 F4 E4 | D4/2 F4/.5 E4/.5 D4 | G4/2 F4 G4 | A4 Bb4 C5 D5 | A4 G4 F4 E4 | D4/4 | -/4',
    ctr: 'F4/4 | D4/2 E4/2 | Bb4/2 D5/2 | E4/4 | F4/4 | D4/2 E4/2 | Bb4/2 D5/2 | C5/4 | D5/4 | A4/2 C5/2 | A4/2 D5/2 | C5/4 | C5/4 | C5/2 C#5/2 | F4/4 | C5/4 | F4/2 F4/2 | A4/2 C#4/2 | A4/4 | F4/4' },
  M: { ch: 'Dm | A7/E | Dm:2 F:2 | A7 | Gm | Dm/F | Gm6:2 A7:2 | Dm',
    mel: "D4'/.5 -/.5 F4'/.5 -/.5 A4/.5 Ab4/.5 G4/.5 F4/.5 | E4'/.5 -/.5 G4'/.5 -/.5 Bb4 A4'/.5 -/.5 | D4'/.5 -/.5 F4'/.5 -/.5 A4/.5 Bb4/.5 B4/.5 C5/.5 | C#5 A4' -/2 | G4'/.5 -/.5 Bb4'/.5 -/.5 D5/.5 C#5/.5 C5/.5 Bb4/.5 | A4'/.5 -/.5 D5'/.5 -/.5 F5 E5/.5 D5/.5 | Bb4/.5 A4/.5 G4/.5 F4/.5 E4/.5 F4/.5 G4/.5 E4/.5 | D4' A4'/.5 -/.5 D4' -" },
};
// Mount Marzipan (v0.44): Ding Dong Merrily on High (a French dance tune from 1589), and a swoopy one of our own
const SLOPE = {
  DING: { ch: 'C:2 G/B:2 | Em7 | F:2 Gsus:1 G7:1 | C | C:2 G/B:2 | Em7 | F:2 Gsus:1 G7:1 | C | C | Dm | Am | G | F | Em | F:2 Gsus:1 G7:1 | C',
    mel: 'C5 C5 D5/.5 C5/.5 B4/.5 A4/.5 | G4/3 G4 | A4 C5 C5 B4 | C5/2 C5/2 | C5 C5 D5/.5 C5/.5 B4/.5 A4/.5 | G4/3 G4 | A4 C5 C5 B4 | C5/2 C5/2 | G5/1.5 F5/.5 E5/.5 F5/.5 G5/.5 E5/.5 | F5/1.5 E5/.5 D5/.5 E5/.5 F5/.5 D5/.5 | E5/1.5 D5/.5 C5/.5 D5/.5 E5/.5 C5/.5 | D5/1.5 C5/.5 B4/.5 C5/.5 D5/.5 B4/.5 | C5/1.5 B4/.5 A4/.5 B4/.5 C5/.5 A4/.5 | B4/1.5 A4/.5 G4 G4 | A4 C5 C5 B4 | C5/2 C5/2',
    ctr: 'E4/2 D4/2 | B3/2 E4/2 | F4/2 G4/2 | E4/4 | G4/2 G4/2 | E4/2 G4/2 | A4/2 G4/2 | G4/4 | E4/2 G4/2 | F4/2 A4/2 | E4/2 A4/2 | D4/2 G4/2 | C4/2 F4/2 | B3/2 E4/2 | F4/2 G4/2 | E4/4' },
  CARVE: { ch: 'F | C/E | Dm7 | G7 | F | Fm6 | C/G:2 A7:2 | Dm7:2 G7:2',
    mel: 'A5/1.5 G5/.5 F5/2 | G5/1.5 F5/.5 E5/2 | F5/1.5 E5/.5 D5 A4 | B4 D5 G5/2 | A5/1.5 G5/.5 F5 A5 | Ab5/1.5 G5/.5 F5 D5 | E5/1.5 G5/.5 C#5 E5 | D5 F5 B4/2',
    ctr: 'C5/2 A4/2 | C5/2 G4/2 | A4/2 F4/2 | G4/2 F4/2 | C5/2 A4/2 | C5/2 Ab4/2 | G4/2 G4/2 | A4/2 G4/2' },
};
const PLACE = {
  // O Christmas Tree (traditional), for skating to
  TREE: { bt: 3, ch: 'G | G/B | Am7:1 D7:2 | G | G | Em7 | Am7:1 D7:2 | G | G/B:1 C:2 | Am7 | D7 | G | G | Em7 | Am7:1 D7:2 | G',
    mel: 'G4/.75 G4/.25 G4/1.5 A4/.5 | B4/.75 B4/.25 B4/1.5 B4/.5 | A4/.5 B4/.5 C5 F#4 | A4 G4 -/.5 D4/.5 | G4/.75 G4/.25 G4/1.5 A4/.5 | B4/.75 B4/.25 B4/1.5 B4/.5 | A4/.5 B4/.5 C5 F#4 | A4 G4 -/.5 D5/.5 | D5/.75 B4/.25 E5/1.5 D5/.5 | D5/.75 C5/.25 C5/1.5 C5/.5 | C5/.75 A4/.25 D5/1.5 C5/.5 | C5/.75 B4/.25 B4/1.5 D4/.5 | G4/.75 G4/.25 G4/1.5 A4/.5 | B4/.75 B4/.25 B4/1.5 B4/.5 | A4/.5 B4/.5 C5 F#4 | A4 G4/2',
    glide: 'B5/3 | D5 G5 B5 | C6/2 A5 | B5/3 | G5 A5 B5 | E5 G5 B5 | C6/2 A5 | G5/3 | B5/1 G5/2 | E5 A5 C6 | F#5 A5 D6 | B5/3 | D5 G5 B5 | B5/3 | C6/2 F#5 | G5/3' },
  SKATE: { bt: 3, ch: 'G | Em7 | Cmaj7 | D7 | Bm7 | Em7 | Am7:2 D7:1 | G', mel: 'D5 G5/1.5 F#5/.5 | E5/1.5 D5/.5 B4 | C5 E5 G5 | A5/2 D5 | B5/1.5 A5/.5 F#5 | D5 G5 B5 | C6 A5 F#5 | G5/3', ctr: 'B4/3 | G4/3 | E4/2 G4 | F#4/3 | D5/3 | B4/3 | C5/2 C5 | B4/3' },
  // Good King Wenceslas (the tune's from 1582)
  KING: { ch: 'G | G/B:2 D:2 | C:2 D:2 | G | Em | Em:2 Bm:2 | C:2 D7:2 | G | G:2 D/F#:2 | G/D:2 Em:2 | C:2 D:2 | G | Bm:2 D:2 | Em:2 D:2 | G:2 D:2 | C | G | G',
    mel: 'G4 G4 G4 A4 | G4 G4 D4/2 | E4 D4 E4 F#4 | G4/2 G4/2 | G4 G4 G4 A4 | G4 G4 D4/2 | E4 D4 E4 F#4 | G4/2 G4/2 | D5 C5 B4 A4 | B4 A4 G4/2 | E4 D4 E4 F#4 | G4/2 G4/2 | D4 D4 E4 F#4 | G4 G4 A4/2 | D5 C5 B4 A4 | G4/2 C5/2 | G4/4 | -/4',
    ctr: 'B4/4 | D5/2 F#4/2 | G4/2 A4/2 | B4/4 | B4/4 | B4/2 F#4/2 | G4/2 C5/2 | B4/4 | G4/2 F#4/2 | D5/2 B4/2 | G4/2 A4/2 | D5/4 | F#4/2 A4/2 | B4/2 F#4/2 | G4/2 F#4/2 | E4/4 | D4/4 | D4 G4 D5/2' },
  // Big Bjorn's: something to swing an axe to
  LOG: { ch: 'C | F:2 C/E:2 | C | G | C | F | G7 | C', mel: 'G4/.5 C5/.5 C5 E5/.5 D5/.5 C5 | A4 C5 G4/2 | G4/.5 C5/.5 C5 E5/.5 F5/.5 G5 | E5/.5 D5/1.5 D5/2 | E5/.5 G5/.5 G5 E5/.5 D5/.5 C5 | A4 C5 A4 F4 | G4/.5 A4/.5 B4 D5/.5 C5/.5 B4 | C5/3 -', ctr: 'E4/2 G4/2 | F4/2 E4/2 | E4/2 G4/2 | B3/2 D4/2 | E4/2 G4/2 | F4/2 A3/2 | B3/2 D4/2 | E4/4' },
  LOG2: { ch: 'Am | Am:2 C/G:2 | F | G | Am | Dm7 | G7 | C', mel: 'A4 C5 E5/1.5 D5/.5 | C5 A4 G4/2 | F4 A4 C5/1.5 A4/.5 | G4/3 G4 | A4 C5 E5/1.5 G5/.5 | F5 D5 C5 A4 | G4 B4 D5 F5 | E5 D5 C5/2', ctr: 'C4/2 E4/2 | E4/2 E4/2 | A3/2 C4/2 | B3/2 D4/2 | C4/2 E4/2 | F4/4 | D4/2 B3/2 | C4/4' },
  // Deck the Halls (traditional)
  DECK: { ch: 'G:2 Em7:2 | Em7:2 G/B:2 | Am7:2 G/B:2 | D7sus:1 D7:1 G:2 | G:2 Bm7:2 | Cmaj7 | Am7:2 Em7:2 | D7sus:1 D7:1 G:2 | D7 | G:2 D/F#:2 | G:2 A7/C#:2 | D/A:1 A7:1 D7:2 | G:2 Em7:2 | Em7:2 G/B:2 | C:2 G/D:2 | G/D:1 D7:1 G:2',
    mel: 'D5/1.5 C5/.5 B4 A4 | G4 A4 B4 G4 | A4/.5 B4/.5 C5/.5 A4/.5 B4/1.5 A4/.5 | G4 F#4 G4/2 | D5/1.5 C5/.5 B4 A4 | G4 A4 B4 G4 | A4/.5 B4/.5 C5/.5 A4/.5 B4/1.5 A4/.5 | G4 F#4 G4/2 | A4/1.5 B4/.5 C5 A4 | B4/1.5 C5/.5 D5 A4 | B4/.5 C#5/.5 D5 E5/.5 F#5/.5 G5 | F#5 E5 D5/2 | D5/1.5 C5/.5 B4 A4 | G4 A4 B4 G4 | E5/.5 E5/.5 E5/.5 E5/.5 D5/1.5 C5/.5 | B4 A4 G4/2',
    ctr: 'B4/2 G4/2 | E4/2 D4/2 | E4/2 G4/2 | D4 C4 B3/2 | B4/2 F#4/2 | E4/4 | C4/2 E4/2 | D4 C4 B3/2 | F#4/2 D4/2 | D4/2 F#4/2 | G4/2 G4/2 | A4 G4 F#4/2 | B4/2 G4/2 | E4/2 D4/2 | G4/2 B4/2 | D4 C4 B3/2' },
  // Jingle Bells (Pierpont, 1857): the sleigh ride, and the bit everybody sings
  DASH: { ch: 'G | G | G | C | Am7 | D7 | D7 | G | G | G/B | G | C | Am7 | G/D | D7 | G:2 D7:2',
    mel: 'D4 B4 A4 G4 | D4/3 D4/.5 D4/.5 | D4 B4 A4 G4 | E4/4 | E4 C5 B4 A4 | F#4/4 | D5 D5 C5 A4 | B4/4 | D4 B4 A4 G4 | D4/4 | D4 B4 A4 G4 | E4/3 E4 | E4 C5 B4 A4 | D5 D5 D5 D5 | E5 D5 C5 A4 | G4/2 D5/2',
    ctr: 'B3/2 D4/2 | B3/2 G3/2 | B3/2 D4/2 | G4/2 E4/2 | C4/2 E4/2 | A4/2 D4/2 | F#4/2 A4/2 | G4/2 D4/2 | B3/2 D4/2 | D4/2 G3/2 | B3/2 D4/2 | G4/2 C4/2 | C4/2 E4/2 | B4/2 G4/2 | F#4/2 F#4/2 | B3/2 C4/2' },
  BELL: { ch: 'G | Em7 | G:2 Em7:2 | Gmaj7:2 G7/F:2 | C | C:1 G/B:3 | A7 | D7sus:2 D7:2 | G | Em7 | G:2 Em7:2 | Gmaj7:2 G7/F:2 | C:2 Cm6:2 | C:1 G/D:3 | D7 | G',
    mel: 'B4 B4 B4/2 | B4 B4 B4/2 | B4 D5 G4/1.5 A4/.5 | B4/4 | C5 C5 C5/1.5 C5/.5 | C5 B4 B4 B4/.5 B4/.5 | B4 A4 A4 B4 | A4/2 D5/2 | B4 B4 B4/2 | B4 B4 B4/2 | B4 D5 G4/1.5 A4/.5 | B4/4 | C5 C5 C5/1.5 C5/.5 | C5 B4 B4 B4/.5 B4/.5 | D5 D5 C5 A4 | G4/4',
    ctr: 'D4/2 G4/2 | G4/2 E4/2 | D4/2 E4/2 | F#4/2 F4/2 | E4/2 G4/2 | G4 D4/3 | C#4/2 E4/2 | G4/2 F#4/2 | D4/2 G4/2 | G4/2 E4/2 | D4/2 E4/2 | F#4/2 F4/2 | E4/2 Eb4/2 | E4 D4/3 | F#4/2 F#4/2 | D4/4' },
  // Jolly Old Saint Nicholas (1874), and a wind-up tune for the machines
  NICK: { ch: 'F | C/E | Dm7 | Am7 | Bb | F/A | G7 | C7 | F | C/E | Dm | A7/C# | Bb | F/C | C7 | F',
    mel: "A4 A4 A4 A4 | G4 G4 G4/2 | F4 F4 F4 F4 | A4/4 | D4 D4 D4 D4 | C4 C4 F4/2 | G4 F4 G4 A4 | G4/4 | A4 A4 A4 A4 | G4 G4 G4/2 | F4 F4 F4 F4 | A4/4 | D4 D4 D4 D4 | C4 C4 F4/2 | G4 F4 G4 A4 | F4/4",
    ctr: 'C5/2 A4/2 | C5/2 E4/2 | D5/2 A4/2 | C5/2 E5/2 | D5/2 Bb4/2 | A4/2 C5/2 | B4/2 D5/2 | E5/2 C5/2 | C5/2 F5/2 | E5/2 C5/2 | D5/2 A4/2 | C#5/2 E5/2 | F5/2 D5/2 | C5/2 A4/2 | Bb4/2 E5/2 | F5/4' },
  COGS: { ch: 'F | C7/E | Dm | C7 | Gm | F/A | C7 | F', mel: "C5/.5 A4/.5 F4/.5 A4/.5 C5/.5 D5/.5 C5' | Bb4/.5 G4/.5 E4/.5 G4/.5 Bb4/.5 C5/.5 Bb4' | A4/.5 F4/.5 D4/.5 F4/.5 A4/.5 Bb4/.5 A4' | G4' E4' C4' - | D5/.5 Bb4/.5 G4/.5 Bb4/.5 D5/.5 Eb5/.5 D5' | C5/.5 A4/.5 F4/.5 A4/.5 C5' F5' | E5/.5 D5/.5 C5/.5 Bb4/.5 A4/.5 G4/.5 F#4/.5 G4/.5 | F4' C5' F5' -" },
  // Thunderpaw: very big, very gentle
  PAW: { ch: 'G | Em7 | Cmaj7 | D | G/B | Em7 | Am7:2 D7:2 | G', mel: 'G3/2 D4/2 | E4/1.5 D4/.5 B3/2 | C4/2 G4/2 | F#4 E4 D4/2 | G3/2 D4/2 | G4/1.5 F#4/.5 E4/2 | C4 E4 D4 F#4 | G4/4', ctr: 'B4/4 | G4/2 B4/2 | E4/2 B4/2 | A4/4 | D5/4 | B4/4 | E4/2 C5/2 | B4/4' },
  DRIP: { ch: 'Gadd9 | A/G | Cmaj7 | Gadd9 | Em7 | A/G | Cmaj7 | D7sus', far: '-/2 D5 B4 | C#5/4 | -/4 | -/2 G4 A4 | B4/4 | -/2 E5 C#5 | B4/4 | -/4' },
  // I Saw Three Ships (traditional); and Captain Grumbleton's opinion of himself. Both in a rolling six
  SHIPS: { bt: 3, ch: 'G | G:1.5 D7/F#:1.5 | Em | D | G/B | G/D:1.5 Am7:1.5 | G:1.5 Em7:1.5 | D7:1.5 G:1.5', mel: 'G4 G4/.5 A4 B4/.5 | D5 B4/.5 A4 C5/.5 | B4 G4/.5 G4 B4/.5 | A4 F#4/.5 D4 D4/.5 | G4 G4/.5 A4 B4/.5 | D5 B4/.5 A4 C5/.5 | B4 G4/.5 G4/.5 A4/.5 B4/.5 | A4/1.5 G4 D4/.5', ctr: 'D4/1.5 G4/1.5 | G4/1.5 F#4/1.5 | G4/1.5 E4/1.5 | F#4/1.5 A3/1.5 | D4/1.5 G4/1.5 | B4/1.5 E4/1.5 | D4/1.5 E4/1.5 | C4/1.5 B3/1.5' },
  WALRUS: { bt: 3, ch: 'G | Em:1.5 G/D:1.5 | C | D | G/B | C:1.5 G/B:1.5 | Am7:1.5 D7:1.5 | G', mel: 'G4/1.5 B4 A4/.5 | G4 E4/.5 D4/1.5 | E4 G4/.5 C5 B4/.5 | A4/2.5 D4/.5 | G4/1.5 B4 D5/.5 | E5 D5/.5 B4/1.5 | C5 B4/.5 A4 F#4/.5 | G4/2.5 D4/.5', ctr: 'D4/3 | B3/1.5 B3/1.5 | C4/3 | F#4/3 | D4/3 | G4/1.5 G4/1.5 | E4/1.5 C4/1.5 | B3/3' },
  // Auld Lang Syne (Burns, 1788)
  SYNE: { ch: 'F | C7/E | F7/Eb | Bb | F/A | C7/G | Bb:2 C7:2 | F | F/A | G7 | F/C | Bb | F/C | C7 | Bb:2 C7sus:2 | F',
    mel: 'F4/1.5 F4/.5 F4 A4 | G4/1.5 F4/.5 G4 A4 | F4/1.5 F4/.5 A4 C5 | D5/3 D5 | C5/1.5 A4/.5 A4 F4 | G4/1.5 F4/.5 G4 A4 | F4/1.5 D4/.5 D4 C4 | F4/3 D5 | C5/1.5 A4/.5 A4 F4 | G4/1.5 F4/.5 G4 D5 | C5/1.5 A4/.5 A4 C5 | D5/3 D5 | C5/1.5 A4/.5 A4 F4 | G4/1.5 F4/.5 G4 A4 | F4/1.5 D4/.5 D4 C4 | F4/4',
    ctr: 'C5/4 | Bb4/2 C5/2 | A4/2 Eb5/2 | F4/2 Bb4/2 | F4/4 | E4/4 | D5/2 E5/2 | A4/4 | F4/4 | B4/4 | F4/4 | F4/2 Bb4/2 | A4/4 | Bb4/2 C5/2 | D5/2 Bb4/2 | A4/4' },
  // Joy to the World (Mason, 1839)
  JOY: { ch: 'F:2 F/A:2 | F/C:1 C7:1 F:2 | Bb:2 C:2 | F | F | F | F:2 C7:2 | C7:2 F:1 Bb:1 | F/C:3 C7:1 | F',
    mel: 'F5 E5/.75 D5/.25 C5/1.5 Bb4/.5 | A4 G4 F4/1.5 C5/.5 | D5/1.5 D5/.5 E5/1.5 E5/.5 | F5/1.5 F5/.5 F5/.5 E5/.5 D5/.5 C5/.5 | C5/.75 Bb4/.25 A4/.5 F5/.5 F5/.5 E5/.5 D5/.5 C5/.5 | C5/.75 Bb4/.25 A4/.5 A4/.5 A4/.5 A4/.5 A4/.5 A4/.25 Bb4/.25 | C5/1.5 Bb4/.25 A4/.25 G4/.5 G4/.5 G4/.5 G4/.25 A4/.25 | Bb4/1.5 A4/.25 G4/.25 F4/.5 F5 D5/.5 | C5/.75 Bb4/.25 A4/.5 Bb4/.5 A4 G4 | F4/4' },
};
// up on Pip's back: the adventure tune with all the room in the world, a climb, and the great long "Gloria" out of
// Angels We Have Heard on High (traditional)
const SKY = {
  S: { ch: 'C | C | C/E | C/E | Bb | Bb | G7sus | G7 | Am7 | Am7 | Fmaj7 | Fmaj7 | Dm7 | G7 | C | C', mel: 'C5/3 G4 | C5/2 D5/2 | E5/4 | -/2 D5 E5 | F5/3 D5 | Bb4/2 D5/2 | C5/4 | B4/2 G4/2 | C5/3 G4 | C5/2 E5/2 | A5/4 | G5/4 | F5/2 E5 D5 | B4/2 D5/2 | C5/4 | -/4', ctr: 'E4/4 | G4/4 | G4/4 | C5/4 | D4/4 | F4/4 | F4/4 | D4/2 F4/2 | E4/4 | G4/4 | C5/4 | A4/4 | A4/4 | F4/4 | E4/4 | G4/4' },
  UP: { ch: 'Ab | Ab | Bb | Bb | C/E | C/E | Dm7 | G7', mel: 'Eb5/3 C5 | Ab4/2 C5/2 | F5/3 D5 | Bb4/2 D5/2 | G5/3 E5 | C5/2 E5/2 | A5/2 G5 F5 | D5/2 G5/2', ctr: 'C4/4 | Eb4/4 | D4/4 | F4/4 | E4/4 | G4/4 | F4/2 A4/2 | B4/4' },
  GLORIA: { ch: 'C:2 C/E:2 | F:2 G:2 | C/E:2 Am:2 | G | Am7:2 F:2 | C/G:2 G7:2 | C:2 C/E:2 | F:2 G:2 | C/E:2 Am:2 | G | Am7:2 F:2 | C/G:2 G7:2 | C | C', mel: 'G5/2 A5/.5 G5/.5 F5/.5 E5/.5 | F5/2 G5/.5 F5/.5 E5/.5 D5/.5 | E5/2 F5/.5 E5/.5 D5/.5 C5/.5 | D5/1.5 G4/.5 G4/2 | C5 D5 E5 F5 | E5/2 D5/2 | G5/2 A5/.5 G5/.5 F5/.5 E5/.5 | F5/2 G5/.5 F5/.5 E5/.5 D5/.5 | E5/2 F5/.5 E5/.5 D5/.5 C5/.5 | D5/1.5 G4/.5 G4/2 | C5 D5 E5 F5 | E5/2 D5/2 | C5/4 | -/4', ctr: 'E4/2 G4/2 | A4/2 B4/2 | G4/2 E4/2 | B4/2 D4/2 | E4/2 A4/2 | G4/2 F4/2 | E4/2 G4/2 | A4/2 B4/2 | G4/2 E4/2 | B4/2 D4/2 | E4/2 A4/2 | G4/2 F4/2 | E4/4 | G4/4' },
};
const FIGHT = {
  T: { ch: 'Dm | Dm/F | C | Dm:2 Am:2 | Dm | Bbmaj7 | Gm7:2 A7:2 | Dm', mel: 'D5/1.5 A4/.5 D5 E5 | F5/3 E5/.5 F5/.5 | G5/1.5 E5/.5 C5 E5 | D5/2 A4/2 | D5/1.5 A4/.5 D5 F5 | Bb5/3 A5 | G5 F5/.5 E5/.5 C#5 E5 | D5/4', ctr: 'F4/2 A4/2 | A4/4 | G4/4 | F4/2 E4/2 | F4/4 | D5/4 | Bb4/2 A4/2 | F4/4' },
};

// ------------------------------------------------------------------ the arrangements
// the engine room of a fight: short low strings, a light drum, never anything nasty
const PULSE = [B('piz', 'R R 8 R 5 R 8 R', 0.46, { st: 0.5, l: 'bed' }), drive(A('vln', '0 1 0 2 0 1 0 2', 0.34, 57, { sh: 1 })), drive(D('bdr', 'x...x...', 0.7), D('sdr', '..x...x.', 0.55)), D('shk', 'x.xxx.xx', 0.6, { l: 'bed' })];
const PULSE3 = [B('piz', 'R . 5 . 8 .', 0.5, { st: 0.5, l: 'bed' }), drive(A('vln', '0 1 2 1 0 1', 0.3, 55, { sh: 1 })), drive(D('bdr', 'x.....', 0.75), D('sdr', '..x.x.', 0.42)), D('slb', 'x.x.x.', 0.5, { l: 'bed' })];
const BRASS = [blaze(P('hrn', 0.27, 50, 67), D('tmp', 'x.......', 0.7, { root: 1 }))];
const SLEIGH = D('slb', 'x.x.x.x.', 0.55), TROT = [D('slb', 'x.x.x.x.', 0.5), D('wdb', 'x..xx..x', 0.3)];
const RUN = [drive(D('shk', 'xxxxxxxx', 0.45), D('bdr', 'x...x...', 0.42)), drive(K('piz', '. x . x . x . x', 0.42))];
const RUN3 = [drive(D('shk', 'xxxxxx', 0.42), D('bdr', 'x.....', 0.42))];

export const CUES = {
  // -- the title, and the very end
  title: { bpm: 86, bt: 4, n: 'Home', form: [
    S('C', P('str', 0.34), A('hrp', '0 2 4 5 6 5 4 2', 0.42, 53), L('glk', 'far', 0.3, { l: 'fig' })),
    S('A', P('str', 0.3, 50, 69), A('hrp', '0 2 4 2 5 4 2 1', 0.36, 53), L('mbx', 'mel', 0.72), B('bss', 'R . . .', 0.3)),
    S('A2', P('str', 0.44), A('hrp', '0 2 4 5 6 5 4 2', 0.36, 53), L('vln', 'mel', 0.6), L('hrn', 'ctr', 0.36), B('bss', 'R . 5 .', 0.42), L('cel', 'mel', 0.3, { o: 12 })),
    S('B', P('str', 0.44), A('hrp', '0 1 2 3 4 3 2 1', 0.38, 53), L('flt', 'mel', 0.56), L('hrn', 'ctr', 0.36), P('cho', 0.22, 57, 74), B('bss', 'R . 5 .', 0.42)),
    S('A2', P('str', 0.5), P('cho', 0.26, 57, 76), A('hrp', '0 2 4 5 6 5 4 2', 0.38, 53), L('vln', 'mel', 0.66), L('hrn', 'ctr', 0.46), L('glk', 'mel', 0.34, { o: 12 }), B('bss', 'R . 5 .', 0.48), D('slb', 'x.x.x.x.', 0.34, { l: 'bed' }), D('tub', 'x...............', 0.34, { l: 'bed', root: 1 }))], b: HOME },
  end: { bpm: 84, bt: 4, n: 'Home, everybody', form: [
    S('A', P('str', 0.36), A('hrp', '0 2 4 5 6 5 4 2', 0.36, 53), L('cel', 'mel', 0.62), L('cla', 'ctr', 0.26), B('bss', 'R . . .', 0.36)),
    S('B', P('str', 0.46), P('cho', 0.26, 57, 74), A('hrp', '0 1 2 3 4 3 2 1', 0.38, 53), L('vln', 'mel', 0.62), L('hrn', 'ctr', 0.42), B('bss', 'R . 5 .', 0.44)),
    S('A2', P('str', 0.52), P('cho', 0.36, 57, 76), A('hrp', '0 2 4 5 6 5 4 2', 0.4, 53), L('vln', 'mel', 0.7), L('hrn', 'ctr', 0.5), L('tpt', 'mel', 0.2), L('glk', 'mel', 0.36, { o: 12 }), B('bss', 'R . 5 .', 0.52), D('slb', 'x.x.x.x.', 0.4, { l: 'bed' }), D('tub', 'x.......', 0.36, { l: 'bed', root: 1 }), D('tap', 'x...............................', 0.6, { l: 'bed' })),
    S('SYNE', P('str', 0.44), A('hrp', '0 2 4 5 6 5 4 2', 0.36, 53), L('hrn', 'mel', 0.46), L('vln', 'ctr', 0.36), L('cel', 'mel', 0.4, { o: 12 }), P('cho', 0.24, 57, 74), B('bss', 'R . 5 .', 0.44))], b: { ...HOME, SYNE: PLACE.SYNE } },
  // -- the village, by day and by night
  home: { bpm: 100, bt: 4, n: 'Christmas Village', form: [
    S('A', P('str', 0.3, 50, 69), A('hrp', '0 2 4 2 5 4 2 1', 0.32, 53), L('cel', 'mel', 0.66), B('piz', 'R . 5 .', 0.5), SLEIGH, RUN),
    S('A2', P('str', 0.4), A('hrp', '0 2 4 5 6 5 4 2', 0.3, 53), L('flt', 'mel', 0.56), L('hrn', 'ctr', 0.34), B('piz', 'R . 5 .', 0.55), SLEIGH, K('piz', '. x . x . x . x', 0.3), RUN),
    S('B', P('str', 0.42), A('hrp', '0 1 2 3 4 3 2 1', 0.34, 53), L('vln', 'mel', 0.56), L('hrn', 'ctr', 0.36), B('bss', 'R . 5 .', 0.4), SLEIGH, RUN),
    S('A2', P('str', 0.44), A('hrp', '0 2 4 5 6 5 4 2', 0.32, 53), L('vln', 'mel', 0.56), L('glk', 'mel', 0.3, { o: 12 }), L('cla', 'ctr', 0.3), B('bss', 'R . 5 .', 0.42), TROT, RUN),
    S('C', P('str', 0.34), A('cel', '0 2 4 5 6 5 4 2', 0.26, 65), L('glk', 'far', 0.26, { l: 'fig' }), B('piz', 'R . . .', 0.44), RUN),
    S('A', P('str', 0.26, 50, 69), L('cla', 'mel', 0.5), L('piz', 'ctr', 0.42), A('hrp', '. 2 . 4 . 5 . 4', 0.28, 53), B('piz', 'R . 5 .', 0.55), D('tri', 'x.......', 0.4), SLEIGH, RUN),
    S('C', P('str', 0.34), A('hrp', '0 . 2 . 4 . 5 .', 0.32, 53), B('bss', 'R . . .', 0.3), RUN)], b: HOME },
  night: { g: 1.2, bpm: 80, bt: 3, n: 'Silent Night', form: [
    S('SN', P('str', 0.3, 50, 69), A('hrp', '0 2 4 5 4 2', 0.28, 53), L('mbx', 'mel', 0.62), B('bss', 'R . .', 0.28), RUN3),
    S('HUSH', P('cho', 0.3, 55, 74), P('str', 0.26, 50, 67), A('cel', '0 2 4 6 4 2', 0.24, 65), B('bss', 'R . .', 0.28), RUN3),
    S('LULL', P('str', 0.34, 50, 69), A('hrp', '0 2 4 5 4 2', 0.28, 53), L('cla', 'mel', 0.4), B('bss', 'R . .', 0.32), RUN3),
    S('LULL', P('str', 0.36, 50, 69), P('cho', 0.2, 57, 74), A('hrp', '0 2 4 5 4 2', 0.28, 53), L('vln', 'mel', 0.44), L('cel', 'ctr', 0.34, { o: 12 }), B('bss', 'R . .', 0.34), RUN3),
    S('HUSH', P('cho', 0.3, 55, 74), P('str', 0.26, 50, 67), A('cel', '0 . 4 . 6 .', 0.24, 65), B('bss', 'R . .', 0.26), RUN3),
    S('SN', P('str', 0.4), P('cho', 0.24, 57, 74), A('hrp', '0 2 4 5 4 2', 0.3, 53), L('vln', 'mel', 0.46), L('hrn', 'ctr', 0.28), B('bss', 'R . .', 0.36), RUN3)], b: HOME },
  // -- out in the snow
  wild: { g: 1.1, bpm: 88, bt: 4, n: 'Out in the snow', form: [
    S('W', P('str', 0.34, 50, 69), A('hrp', '0 . 2 . 4 . 3 .', 0.3, 50), B('bss', 'R . . .', 0.32), D('slb', 'x...x...', 0.5), RUN),
    S('W', P('str', 0.36, 50, 69), L('hrn', 'call', 0.42), L('flt', 'ans', 0.36), A('hrp', '0 . 2 . 4 . 3 .', 0.28, 50), B('bss', 'R . . .', 0.34), D('slb', 'x...x...', 0.5), RUN),
    S('T', P('str', 0.36, 50, 71), L('flt', 'mel', 0.46), A('hrp', '0 2 4 5 4 2 1 2', 0.28, 50), B('bss', 'R . 5 .', 0.36), SLEIGH, RUN),
    S('W', P('cho', 0.24, 55, 74), P('str', 0.28, 50, 67), A('cel', '0 . . 4 . . 5 .', 0.24, 66), B('bss', 'R . . .', 0.3), RUN),
    S('T', P('str', 0.44, 50, 71), L('hrn', 'mel', 0.46, { o: -12 }), L('vln', 'ctr', 0.36), A('hrp', '0 2 4 5 4 2 1 2', 0.28, 50), B('bss', 'R . 5 .', 0.4), SLEIGH, RUN),
    S('W', P('str', 0.3, 50, 69), L('cla', 'ans', 0.3), B('bss', 'R . . .', 0.28), RUN)], b: WILD },
  stars: { g: 1.2, bpm: 70, bt: 4, n: 'In the bleak midwinter', form: [
    S('STARS', P('cho', 0.3, 55, 74), P('str', 0.26, 50, 67), A('cel', '0 . 3 . 5 . 4 .', 0.26, 66), L('glk', 'far', 0.26, { l: 'fig' }), B('bss', 'R . . .', 0.3), RUN),
    S('BLEAK', P('str', 0.38, 50, 69), L('hrn', 'mel', 0.42), A('hrp', '0 2 4 5 6 5 4 2', 0.24, 50), B('bss', 'R . . .', 0.36), RUN),
    S('STARS', P('cho', 0.3, 55, 74), P('str', 0.26, 50, 67), A('cel', '. 5 . 3 . 6 . 4', 0.22, 66), B('bss', 'R . . .', 0.28), RUN),
    S('BLEAK', P('str', 0.4, 50, 69), P('cho', 0.22, 57, 74), L('flt', 'mel', 0.4, { o: 12 }), L('vln', 'ctr', 0.3), A('hrp', '0 2 4 5 6 5 4 2', 0.24, 50), B('bss', 'R . 5 .', 0.36), RUN),
    S('STARS', P('str', 0.3, 50, 69), L('cel', 'far', 0.4, { l: 'fig' }), B('bss', 'R . . .', 0.28), RUN)], b: WILD },
  lake: { bpm: 132, bt: 3, n: 'Skating', form: [
    S('TREE', B('piz', 'R . .', 0.6), K('piz', '. . x . x .', 0.36, { l: 'fig' }), P('str', 0.28, 50, 69), L('cla', 'mel', 0.46), D('tri', 'x.....', 0.34), D('slb', 'x.x.x.', 0.46), RUN3),
    S('SKATE', B('bss', 'R . .', 0.42), A('hrp', '0 2 4 5 4 2', 0.32, 55), P('str', 0.36), L('vln', 'mel', 0.52), L('hrn', 'ctr', 0.28), D('slb', 'x.x.x.', 0.46), RUN3),
    S('TREE', B('bss', 'R . .', 0.42), K('piz', '. . x . x .', 0.34, { l: 'fig' }), P('str', 0.34, 50, 69), L('hrn', 'mel', 0.4), L('flt', 'glide', 0.32), D('slb', 'x.x.x.', 0.46), RUN3),
    S('SKATE', B('piz', 'R . .', 0.55), A('cel', '0 2 4 5 4 2', 0.24, 67), P('str', 0.3), D('tri', 'x.....', 0.34), RUN3),
    S('SKATE', B('bss', 'R . .', 0.42), A('hrp', '0 2 4 5 4 2', 0.32, 55), P('str', 0.36), L('flt', 'mel', 0.48), L('cla', 'ctr', 0.28), D('slb', 'x.x.x.', 0.46), RUN3)], b: PLACE },
  castle: { bpm: 104, bt: 4, n: 'The Keep', form: [
    S('KING', P('str', 0.38, 50, 69), L('hrn', 'mel', 0.52), B('bss', 'R . 5 .', 0.48), D('sdr', 'x..xx.x.', 0.24), D('tub', 'x...............', 0.26, { root: 1 }), RUN),
    S('KING', P('str', 0.4, 50, 69), L('tpt', 'mel', 0.34), L('hrn', 'ctr', 0.34), B('bss', 'R . 5 .', 0.48), A('hrp', '0 2 4 2 5 4 2 1', 0.3, 55), D('sdr', 'x..xx.x.', 0.26), D('bdr', 'x...x...', 0.4), RUN),
    S('KING', P('cho', 0.3, 55, 74), P('str', 0.3, 48, 67), L('cel', 'mel', 0.44, { o: 12 }), B('bss', 'R . . .', 0.38), RUN)], b: PLACE },
  camp: { bpm: 112, bt: 4, n: 'Big Bjorn', form: [
    S('LOG', B('piz', 'R . 5 .', 0.7), K('piz', '. x . x . x . x', 0.36, { l: 'fig' }), L('cla', 'mel', 0.5, { o: -12 }), D('wdb', 'x..xx.x.', 0.4, { l: 'bed' }), SLEIGH, RUN),
    S('LOG2', B('bss', 'R . 5 .', 0.48), P('str', 0.34, 48, 67), L('hrn', 'mel', 0.42), A('hrp', '0 2 1 2 0 2 1 2', 0.28, 55), D('wdb', 'x..xx.x.', 0.36, { l: 'bed' }), RUN),
    S('LOG', B('bss', 'R . 5 .', 0.5), K('piz', '. x . x . x . x', 0.38, { l: 'fig' }), P('str', 0.28, 50, 69), L('flt', 'mel', 0.44), L('cla', 'ctr', 0.34), D('wdb', 'x..xx.x.', 0.4, { l: 'bed' }), SLEIGH, RUN)], b: PLACE },
  hamlet: { bpm: 116, bt: 4, n: 'Gingerbread', form: [
    S('DECK', B('piz', 'R . 5 .', 0.6), K('piz', '. x . x . x . x', 0.34, { l: 'fig' }), L('cel', 'mel', 0.6), D('tri', 'x...x...', 0.34, { l: 'bed' }), SLEIGH, RUN),
    S('LOG2', B('bss', 'R . 5 .', 0.42), P('str', 0.34), L('flt', 'mel', 0.42), A('hrp', '0 2 4 2 5 4 2 1', 0.3, 53), D('tri', 'x.......', 0.34), RUN),
    S('DECK', B('bss', 'R . 5 .', 0.46), P('str', 0.36), L('cla', 'mel', 0.44), L('hrn', 'ctr', 0.3), L('glk', 'mel', 0.26, { o: 12 }), A('hrp', '0 2 4 2 5 4 2 1', 0.28, 55), SLEIGH, RUN)], b: PLACE },
  stables: { g: 1.2, bpm: 108, bt: 4, n: 'The Stables', form: [
    S('BELL', B('piz', 'R . 5 .', 0.6), K('piz', '. x . x . x . x', 0.34, { l: 'fig' }), L('cla', 'mel', 0.46), D('wdb', 'x..xx..x', 0.36, { l: 'bed' }), SLEIGH, RUN),
    S('DASH', B('bss', 'R . 5 .', 0.44), P('str', 0.32), A('hrp', '0 2 4 2 5 4 2 1', 0.3, 55), L('flt', 'mel', 0.42, { o: 12 }), L('hrn', 'ctr', 0.3), D('wdb', 'x..xx..x', 0.32, { l: 'bed' }), RUN),
    S('BELL', B('bss', 'R . 5 .', 0.46), P('str', 0.38), L('vln', 'mel', 0.42), L('cel', 'mel', 0.36, { o: 12 }), L('hrn', 'ctr', 0.3), SLEIGH, RUN)], b: PLACE },
  toys: { g: 1.3, bpm: 116, bt: 4, n: "Santa's Toy Works", form: [
    S('NICK', B('piz', 'R . 5 .', 0.6), L('mbx', 'mel', 0.56, { o: 12 }), L('piz', 'ctr', 0.4), D('wdb', 'x.x.x.x.', 0.22, { l: 'bed' }), D('tri', '....x...', 0.34, { l: 'bed' }), SLEIGH, RUN),
    S('COGS', B('bss', 'R . 5 .', 0.42), L('cla', 'mel', 0.42), K('piz', '. x . x . x . x', 0.36, { l: 'fig' }), D('wdb', 'xxx.xxx.', 0.24, { l: 'bed' }), RUN),
    S('NICK', B('bss', 'R . 5 .', 0.46), P('str', 0.34), L('flt', 'mel', 0.44, { o: 12 }), L('hrn', 'ctr', 0.26, { o: -12 }), A('hrp', '0 2 4 2 5 4 2 1', 0.28, 53), SLEIGH, RUN)], b: PLACE },
  // -- underground, and up to something
  sneak: { g: 1.5, bpm: 98, bt: 4, n: 'On tiptoe', form: [
    S('M', B('piz', 'R . 5 .', 0.6), L('cla', 'mel', 0.42, { o: -12 }), P('str', 0.2, 50, 65), A('cel', '. . . 4 . . . 5', 0.22, 74), D('shk', 'x...x...', 0.4, { l: 'bed' }), PULSE.slice(1, 3)),
    S('G', B('piz', 'R . 5 .', 0.58), P('str', 0.26, 50, 67), L('mbx', 'mel', 0.4, { o: 12 }), D('tri', '....x...', 0.24), PULSE.slice(1, 3)),
    S('M', B('piz', 'R . 5 .', 0.6), L('piz', 'mel', 0.5), P('str', 0.2, 50, 65), L('cla', 'mel', 0.24), D('wdb', '..x...x.', 0.24, { l: 'bed' }), PULSE.slice(1, 3))], b: MERRY },
  hollow: { g: 1.15, bpm: 74, bt: 4, n: "Thunderpaw's Hollow", form: [
    S('DRIP', P('str', 0.32, 48, 67), A('cel', '. 4 . . 6 . 5 .', 0.24, 67), L('glk', 'far', 0.22, { l: 'fig' }), B('bss', 'R . . .', 0.34), drive(D('bdr', 'x...x...', 0.5), D('shk', 'x.x.x.x.', 0.4))),
    S('PAW', P('str', 0.38, 48, 67), L('hrn', 'mel', 0.5), A('hrp', '0 2 4 5 6 5 4 2', 0.24, 55), B('bss', 'R . . .', 0.38), drive(D('bdr', 'x...x...', 0.5), D('shk', 'x.x.x.x.', 0.4))),
    S('DRIP', P('cho', 0.28, 55, 72), P('str', 0.24, 48, 65), A('hrp', '0 . 4 . 2 . 5 .', 0.24, 55), B('bss', 'R . . .', 0.3), drive(D('bdr', 'x...x...', 0.5))),
    S('PAW', P('str', 0.4, 48, 67), L('cla', 'mel', 0.36), L('vln', 'ctr', 0.3), A('hrp', '0 2 4 5 6 5 4 2', 0.24, 55), B('bss', 'R . 5 .', 0.38), drive(D('bdr', 'x...x...', 0.5), D('shk', 'x.x.x.x.', 0.4)))], b: PLACE },
  sea: { g: 1.1, bpm: 114, bt: 3, n: 'Three Ships', form: [
    S('SHIPS', B('piz', 'R . . 5 . .', 0.6, { st: 0.5 }), K('piz', '. . x . . x', 0.34, { l: 'fig' }), L('flt', 'mel', 0.46, { o: 12 }), D('shk', 'x.xx.x', 0.4), RUN3),
    S('WALRUS', B('bss', 'R . . 5 . .', 0.5, { st: 0.5 }), K('piz', '. . x . . x', 0.36, { l: 'fig' }), L('hrn', 'mel', 0.46, { o: -12 }), P('str', 0.28, 50, 69), D('bdr', 'x..x..', 0.36), RUN3),
    S('SHIPS', B('bss', 'R . . 5 . .', 0.48, { st: 0.5 }), A('hrp', '0 2 4 5 4 2', 0.32, 55), P('str', 0.36), L('cla', 'mel', 0.42), L('hrn', 'ctr', 0.3), D('slb', 'x..x..', 0.4), RUN3),
    S('WALRUS', B('bss', 'R . . 5 . .', 0.48, { st: 0.5 }), A('hrp', '0 2 4 5 4 2', 0.32, 55), P('str', 0.38), L('vln', 'mel', 0.44), L('cla', 'ctr', 0.3), RUN3)], b: PLACE },
  // -- going fast
  sled: { bpm: 164, bt: 4, n: 'Dashing', form: [
    S('BELL', B('bss', 'R . 5 .', 0.55), K('piz', '. x . x . x . x', 0.42, { l: 'fig' }), L('vln', 'mel', 0.5), L('glk', 'mel', 0.32, { o: 12 }), P('hrn', 0.18, 53, 69), bed(TROT, D('shk', 'x.xxx.xx', 0.5)), drive(D('bdr', 'x...x...', 0.62), D('sdr', '..x...x.', 0.42)), BRASS),
    S('DASH', B('bss', 'R . 5 .', 0.55), K('piz', '. x . x . x . x', 0.42, { l: 'fig' }), L('cla', 'mel', 0.46, { o: 12 }), L('hrn', 'ctr', 0.36), P('str', 0.32), bed(TROT), drive(D('bdr', 'x...x...', 0.6), D('sdr', '..x...x.', 0.4), A('vln', '0 1 2 3 4 3 2 1', 0.24, 60, { sh: 1 })), BRASS),
    S('BELL', B('bss', 'R . 5 .', 0.56), A('hrp', '0 2 4 5 6 5 4 2', 0.36, 55), L('flt', 'mel', 0.46, { o: 12 }), L('tpt', 'mel', 0.26), L('hrn', 'ctr', 0.36), P('str', 0.38), bed(TROT, D('shk', 'x.xxx.xx', 0.5)), drive(D('bdr', 'x...x...', 0.62), D('sdr', '..x...x.', 0.42)), BRASS)], b: PLACE },
  // down the Whoosh (v0.37): a galop for penguins. Quick little runs up the stairs and down again; and when the floor
  // drops away (B) the horns go sailing off through keys that have no business being next to each other
  whoosh: { bpm: 170, bt: 4, n: 'The Whoosh', form: [
    S('RUNS', B('piz', 'R . 5 .', 0.6), K('piz', '. x . x . x . x', 0.42, { l: 'fig' }), L('vln', 'mel', 0.48), L('cel', 'mel', 0.4, { o: 12 }), L('cla', 'ctr', 0.28), bed(TROT), drive(B('bss', 'R . 5 .', 0.5), D('bdr', 'x...x...', 0.58), D('sdr', '..x...x.', 0.38), D('shk', 'x.xxx.xx', 0.42)), BRASS),
    S('SAIL', B('bss', 'R . 5 .', 0.55), A('hrp', '0 2 4 5 6 5 4 2', 0.4, 55), L('hrn', 'mel', 0.5, { o: -12 }), L('vln', 'mel', 0.36), P('str', 0.4), bed(D('slb', 'x.x.x.x.', 0.5)), drive(A('flt', '0 1 2 3 4 3 2 1', 0.22, 67, { sh: 1 }), D('bdr', 'x...x...', 0.6), D('sdr', '..x...x.', 0.38)), BRASS),
    S('RUNS', B('bss', 'R . 5 .', 0.55), A('hrp', '0 2 4 2 5 4 2 1', 0.34, 55), L('flt', 'mel', 0.46, { o: 12 }), L('glk', 'mel', 0.28, { o: 12 }), L('hrn', 'ctr', 0.38), P('str', 0.36), bed(TROT, D('shk', 'x.xxx.xx', 0.42)), drive(D('bdr', 'x...x...', 0.6), D('sdr', '..x...x.', 0.4), A('vln', '0 1 2 3 4 3 2 1', 0.22, 60, { sh: 1 })), BRASS),
    S('SAIL', B('bss', 'R . 5 .', 0.56), A('hrp', '0 2 4 5 6 5 4 2', 0.38, 55), L('vln', 'mel', 0.5), L('tpt', 'mel', 0.26), L('hrn', 'ctr', 0.4), P('str', 0.42), P('cho', 0.2, 57, 74), bed(D('slb', 'x.x.x.x.', 0.5)), drive(D('bdr', 'x...x...', 0.6), D('sdr', '..x...x.', 0.4), D('shk', 'x.xxx.xx', 0.4)), BRASS)], b: WHOOSH },
  // down Mount Marzipan (v0.44)
  slopes: { bpm: 158, bt: 4, n: 'Downhill From Here', form: [
    S('DING', B('bss', 'R . 5 .', 0.56), K('piz', '. x . x . x . x', 0.42, { l: 'fig' }), L('vln', 'mel', 0.48), L('glk', 'mel', 0.28, { o: 12 }), L('hrn', 'ctr', 0.36), bed(TROT), drive(D('bdr', 'x...x...', 0.62), D('sdr', '..x...x.', 0.44), D('shk', 'x.xxx.xx', 0.42)), BRASS),
    S('CARVE', B('bss', 'R . 5 .', 0.55), A('hrp', '0 2 4 5 6 5 4 2', 0.4, 55), L('hrn', 'mel', 0.5, { o: -12 }), L('vln', 'mel', 0.4), L('cla', 'ctr', 0.3), P('str', 0.38), bed(D('slb', 'x.x.x.x.', 0.5)), drive(D('bdr', 'x...x...', 0.62), D('sdr', '..x...x.', 0.42), A('flt', '0 1 2 3 4 3 2 1', 0.22, 67, { sh: 1 })), BRASS),
    S('DING', B('bss', 'R . 5 .', 0.56), A('hrp', '0 2 4 2 5 4 2 1', 0.34, 55), L('flt', 'mel', 0.44, { o: 12 }), L('tpt', 'mel', 0.28), L('hrn', 'ctr', 0.4), P('str', 0.38), bed(TROT, D('shk', 'x.xxx.xx', 0.42)), drive(D('bdr', 'x...x...', 0.62), D('sdr', '..x...x.', 0.44), A('vln', '0 1 2 3 4 3 2 1', 0.24, 60, { sh: 1 })), BRASS),
    S('CARVE', B('bss', 'R . 5 .', 0.56), A('hrp', '0 2 4 5 6 5 4 2', 0.38, 55), L('vln', 'mel', 0.5), L('tpt', 'mel', 0.26), L('hrn', 'ctr', 0.4), P('str', 0.42), P('cho', 0.2, 57, 74), bed(D('slb', 'x.x.x.x.', 0.5)), drive(D('bdr', 'x...x...', 0.62), D('sdr', '..x...x.', 0.42), D('shk', 'x.xxx.xx', 0.4)), BRASS)], b: SLOPE },
  race: { bpm: 172, bt: 3, n: 'The Fjord Run', form: [
    S('SHIPS', B('bss', 'R . . 5 . .', 0.58, { st: 0.5 }), K('piz', '. . x . . x', 0.42, { l: 'fig' }), L('vln', 'mel', 0.48, { o: 12 }), L('hrn', 'ctr', 0.36), bed(D('slb', 'x.xx.x', 0.5), D('bdr', 'x..x..', 0.6)), drive(D('sdr', '..x..x', 0.42), A('vln', '0 1 2 3 2 1', 0.24, 60, { sh: 1 })), BRASS),
    S('WALRUS', B('bss', 'R . . 5 . .', 0.58, { st: 0.5 }), A('cla', '0 2 1 2 0 2', 0.24, 60, { sh: 1 }), L('tpt', 'mel', 0.32), L('hrn', 'mel', 0.36, { o: -12 }), P('str', 0.36), bed(D('slb', 'x.xx.x', 0.5), D('bdr', 'x..x..', 0.6)), drive(D('sdr', '..x..x', 0.42)), BRASS),
    S('SHIPS', B('bss', 'R . . 5 . .', 0.58, { st: 0.5 }), A('hrp', '0 2 4 5 4 2', 0.36, 55), L('flt', 'mel', 0.44, { o: 12 }), L('glk', 'mel', 0.28, { o: 12 }), P('str', 0.4), bed(D('slb', 'x.xx.x', 0.5), D('bdr', 'x..x..', 0.6)), drive(D('sdr', '..x..x', 0.42)), BRASS)], b: PLACE },
  sky: { g: 0.9, bpm: 150, bt: 4, n: 'Starlight Night', form: [
    S('S', P('str', 0.46), A('hrp', '0 2 4 5 6 5 4 2', 0.38, 55), L('vln', 'mel', 0.62), L('hrn', 'ctr', 0.36), B('bss', 'R . . .', 0.46), bed(D('slb', 'x.x.x.x.', 0.36)), blaze(L('tpt', 'mel', 0.26)), D('tap', 'x...............................................................', 0.6, { l: 'bed' })),
    S('UP', P('str', 0.5), P('cho', 0.28, 57, 76), A('hrp', '0 1 2 3 4 3 2 1', 0.38, 55), L('hrn', 'mel', 0.5, { o: -12 }), L('vln', 'mel', 0.4), B('bss', 'R . . .', 0.5), bed(D('slb', 'x.x.x.x.', 0.36))),
    S('GLORIA', P('str', 0.5), P('cho', 0.34, 57, 76), A('hrp', '0 2 4 5 6 5 4 2', 0.36, 55), L('flt', 'mel', 0.46), L('cel', 'mel', 0.42), L('hrn', 'ctr', 0.4), B('bss', 'R . 5 .', 0.5), bed(D('slb', 'x.x.x.x.', 0.36), D('tub', 'x...............', 0.3, { root: 1 }))),
    S('S', P('str', 0.4), P('cho', 0.3, 57, 76), A('cel', '0 2 4 5 6 5 4 2', 0.26, 67), L('flt', 'mel', 0.5), L('cla', 'ctr', 0.26), B('bss', 'R . . .', 0.42)),
    S('UP', P('str', 0.54), P('cho', 0.32, 57, 76), A('hrp', '0 1 2 3 4 3 2 1', 0.4, 55), L('vln', 'mel', 0.62), L('tpt', 'mel', 0.22), L('hrn', 'ctr', 0.42), B('bss', 'R . 5 .', 0.52), bed(D('slb', 'x.x.x.x.', 0.4), D('tmp', 'x.......', 0.4, { root: 1 })))], b: SKY },
  // -- the Frost Palace
  waltz: { g: 1.35, bpm: 96, bt: 3, n: "Jack's waltz", form: [
    S('A', B('piz', 'R . .', 0.5), K('piz', '. . x . x .', 0.26, { l: 'fig' }), L('mbx', 'mel', 0.6), P('cho', 0.14, 55, 72), RUN3),
    S('B', B('bss', 'R . .', 0.34), P('str', 0.3, 50, 69), A('hrp', '0 2 4 5 4 2', 0.26, 53), L('cel', 'mel', 0.46), L('cla', 'ctr', 0.22), RUN3),
    S('A', B('bss', 'R . .', 0.38), K('piz', '. . x . x .', 0.28, { l: 'fig' }), P('str', 0.32, 50, 69), L('vln', 'mel', 0.4, { o: -12 }), L('mbx', 'mel', 0.36), L('hrn', 'ctr', 0.24), RUN3)], b: JACK },
  table: { g: 1.7, bpm: 58, bt: 4, n: 'A table for a hundred', form: [
    S('SYNE', L('mbx', 'mel', 0.56, { o: 12 }), P('cho', 0.16, 55, 72), B('bss', 'R . . .', 0.2)),
    S('SYNE', L('mbx', 'mel', 0.5, { o: 12 }), P('str', 0.26, 50, 69), A('hrp', '0 . 2 . 4 . 2 .', 0.22, 53), L('cla', 'ctr', 0.2), B('bss', 'R . . .', 0.28))], b: PLACE },
  // what happens to his waltz when somebody finally gives him the rest of the letter
  letter: { g: 1.35, bpm: 72, bt: 3, n: 'The letter', form: [
    S('ASK', L('mbx', 'mel', 0.52, { o: 12 }), P('str', 0.18, 50, 67), B('bss', 'R . .', 0.18)),
    S('SN', P('str', 0.36, 50, 69), A('hrp', '0 2 4 5 4 2', 0.28, 53), L('mbx', 'mel', 0.34, { o: 12 }), L('hrn', 'mel', 0.32), B('bss', 'R . .', 0.34)),
    S('LULL', P('str', 0.46), P('cho', 0.28, 57, 74), A('hrp', '0 2 4 5 4 2', 0.32, 53), L('vln', 'mel', 0.56), L('hrn', 'ctr', 0.36), L('cel', 'mel', 0.3, { o: 12 }), B('bss', 'R . .', 0.42))], b: { ...HOME, ASK: JACK.ASK } },
  party: { bpm: 126, bt: 4, n: 'The party', form: [
    S('SYNE', B('bss', 'R . 5 .', 0.52), K('piz', '. x . x . x . x', 0.38, { l: 'fig' }), P('str', 0.34), L('vln', 'mel', 0.46, { o: 12 }), L('hrn', 'ctr', 0.36), bed(D('slb', 'x.x.x.x.', 0.46), D('bdr', 'x...x...', 0.44), D('sdr', '..x...x.', 0.24)), RUN),
    S('JOY', B('bss', 'R . 5 .', 0.54), K('piz', '. x . x . x . x', 0.38, { l: 'fig' }), P('str', 0.38), L('tpt', 'mel', 0.32), L('glk', 'mel', 0.3, { o: 12 }), P('hrn', 0.2, 50, 67), bed(D('slb', 'x.x.x.x.', 0.46), D('bdr', 'x...x...', 0.46), D('sdr', '..x...x.', 0.26), D('tub', 'x...............', 0.3, { root: 1 })), RUN),
    S('A2', B('bss', 'R . 5 .', 0.52), K('piz', '. x . x . x . x', 0.38, { l: 'fig' }), P('str', 0.38), L('flt', 'mel', 0.46), L('cel', 'mel', 0.34, { o: 12 }), L('hrn', 'ctr', 0.36), bed(TROT), RUN),
    S('B', B('bss', 'R . 5 .', 0.52), A('hrp', '0 1 2 3 4 3 2 1', 0.36, 55), P('str', 0.4), P('cho', 0.24, 57, 74), L('vln', 'mel', 0.54), L('hrn', 'ctr', 0.38), bed(TROT, D('bdr', 'x...x...', 0.44)), RUN)], b: { ...HOME, SYNE: PLACE.SYNE, JOY: PLACE.JOY } },
  // -- fights. Never nasty: everybody's laughing, including the imps
  scuffle: { bpm: 144, bt: 4, n: 'Imps!', form: [
    S('G', PULSE, L('cla', 'mel', 0.5), L('piz', 'ctr', 0.36), drive(L('vln', 'mel', 0.42, { o: 12 })), D('slb', 'x.x.x.x.', 0.4, { l: 'bed' }), BRASS),
    S('M', PULSE, L('piz', 'mel', 0.56), L('cla', 'mel', 0.36), P('str', 0.24, 50, 67), BRASS),
    S('T', PULSE, L('hrn', 'mel', 0.46, { o: -12 }), L('vln', 'ctr', 0.36), drive(L('tpt', 'mel', 0.28)), P('str', 0.3, 50, 69), BRASS)], b: { ...MERRY, ...FIGHT } },
  battle: { bpm: 138, bt: 4, n: 'Castle battle', form: [
    S('T', PULSE, L('hrn', 'mel', 0.5, { o: -12 }), drive(L('tpt', 'mel', 0.3)), P('str', 0.32, 50, 69), L('vln', 'ctr', 0.34), D('tmp', 'x.......', 0.5, { root: 1 }), BRASS),
    S('G', PULSE, L('vln', 'mel', 0.44, { o: 12 }), L('hrn', 'ctr', 0.36), P('str', 0.28, 50, 67), BRASS),
    S('HOPE', PULSE, L('tpt', 'mel', 0.34), L('hrn', 'ctr', 0.38), P('str', 0.4, 50, 71), L('glk', 'mel', 0.28, { o: 12 }), D('tub', 'x...............', 0.3, { root: 1, l: 'bed' }), BRASS)], b: { ...FIGHT, G: MERRY.G, HOPE: WILD.T } },
};
// the big fights: the bells go round and round, and whoever it is gets their own tune set against them. "open" is what
// plays the moment they're there for the taking
const RING = (v = 0.42) => [L('cel', 'ost', v, { l: 'fig' }), L('mbx', 'ost', v * 0.5, { l: 'fig' })];
const BOSS = (b, lead, n) => ({ bpm: 172, bt: 3, n, form: [
  S('O', RING(), B('bss', 'R . .', 0.42), P('str', 0.2, 50, 65), bed(D('slb', 'x.x.x.', 0.4)), drive(PULSE3.slice(1, 3).flat()), BRASS),
  S(b, RING(), PULSE3, lead, P('str', 0.3, 50, 67), BRASS),
  S('O', L('vln', 'ost', 0.36, { l: 'fig' }), L('glk', 'ost', 0.24, { l: 'fig' }), PULSE3, L('hrn', 'low', 0.36), P('cho', 0.24, 55, 72), BRASS),
  S(b, RING(0.36), PULSE3, lead, L('vln', 'mel', 0.36, { o: b === 'PAW' ? 24 : 12 }), P('str', 0.34, 50, 67), P('cho', 0.2, 55, 72), BRASS)],
  open: [S('HERO', RING(), PULSE3, L('hrn', 'ctr', 0.42), L('tpt', 'mel', 0.36), L('vln', 'mel', 0.46), P('str', 0.44), P('cho', 0.26, 57, 76), D('tub', 'x...........', 0.32, { root: 1, l: 'bed' }), BRASS)], b: BELLS });
CUES.boss_jack = BOSS('JACK', L('cla', 'mel', 0.46), 'Jack Frost');
CUES.boss_paw = BOSS('PAW', L('hrn', 'mel', 0.56), 'Thunderpaw');
CUES.boss_gull = BOSS('GULL', L('cla', 'mel', 0.48), 'Gullible');
CUES.boss_show = BOSS('JACK', L('hrn', 'mel', 0.48), 'The Grand Finale');

// ------------------------------------------------------------------ little moments (all written in C; played in
// whatever key the music's in just then). hold: the band leaves room for it
export const STINGS = {
  questStart: { bpm: 116, hold: 1, ch: 'C:3 G/B:1 | Am7:1 G7:1 C:2', p: [L('cel', 'E5/.5 G5/.5 C6/2 B5 | A5/.5 C6/.5 D6/.5 B5/.5 C6/2', 0.6), L('hrp', 'C4/.5 E4/.5 G4/.5 C5/.5 E5/.5 G4/.5 B4/.5 D5/.5 | A4/.5 E5/.5 G4/.5 B4/.5 C5/.5 E5/.5 G5/.5 C6/.5', 0.34), P('str', 0.34)] },
  questDone: { bpm: 126, hold: 1, ch: 'C:2 F/C:2 | Bb:2 G7sus:2 | C', p: [L('tpt', 'C5/.75 G4/.25 C5/.5 D5/.5 E5/1.5 F5/.5 | F5/1 D5/.5 Bb4/.5 D5/1 G5/1 | E5/3 -', 0.42), L('hrn', 'E4/2 A4/2 | F4/2 F4/2 | G4/3 -', 0.46), L('glk', 'C5/.75 G4/.25 C5/.5 D5/.5 E5/1.5 F5/.5 | F5/1 D5/.5 Bb4/.5 D5/1 G5/1 | C6/3 -', 0.34, { o: 12 }), P('str', 0.48), D('tmp', 'x.....xxx.....xxx.......', 0.5, { root: 1 }), D('cym', 'x', 0.6), D('tap', '................x.......', 0.7)] },
  levelUp: { bpm: 120, hold: 1, ch: 'C:2 Ab:1 Bb:1 | Cadd9', p: [L('hrp', 'C4/.25 E4/.25 G4/.25 C5/.25 E5/.25 G5/.25 C6/.25 E6/.25 Ab4/.25 C5/.25 Eb5/.25 Ab5/.25 Bb4/.25 D5/.25 F5/.25 Bb5/.25 | C6/2 -/2', 0.5), L('glk', 'G4 C5 Eb5 F5 | G5/2 -/2', 0.4, { o: 12 }), L('hrn', 'E4/2 Eb4 F4 | G4/3 -', 0.46), P('str', 0.46, 55, 76), P('cho', 0.3, 60, 78), D('tap', '........x.......', 0.6)] },
  found: { bpm: 92, hold: 1, ch: 'C:2 D/C:2 | Cadd9', p: [L('hrp', 'G4/.25 C5/.25 D5/.25 E5/.25 G5/.25 C6/.25 D6/.25 E6/.25 F#5/.25 A5/.25 D6/.25 F#6/.25 -/1 | -/4', 0.42), L('cel', '-/2 A5/1 F#5/1 | G5/3 -', 0.46), P('cho', 0.32, 57, 76), P('str', 0.34)] },
  win: { bpm: 132, hold: 1, ch: 'C:2 C/E:2 | C/G:1 G7:1 C:2 | F:2 G:2 | C', p: [L('tpt', 'C5 B4/.75 A4/.25 G4/1.5 F4/.5 | E4 D4 C4/1.5 G4/.5 | A4/1.5 A4/.5 B4/1.5 B4/.5 | C5/3 -', 0.42), L('glk', 'C5 B4/.75 A4/.25 G4/1.5 F4/.5 | E4 D4 C4/1.5 G4/.5 | A4/1.5 A4/.5 B4/1.5 B4/.5 | C5/3 -', 0.36, { o: 12 }), L('hrn', 'E4/2 C4/2 | C4 B3 G3/2 | F4/2 D4/2 | E4/3 -', 0.5), P('str', 0.5), P('cho', 0.34, 57, 76), B('bss', 'R . 5 .', 0.5), D('tmp', 'x...x...x...x...x.x.x.xxx.......', 0.55, { root: 1 }), D('slb', 'x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.', 0.5), D('tap', 'x.......................x.......', 0.7)] },
  aww: { bpm: 84, hold: 1, ch: 'C:2 Fm6/C:2 | C', p: [L('cla', 'E5/1.5 D5/.5 C5/2 | G4/3 -', 0.4), L('hrp', 'C4/.5 E4/.5 G4/.5 C5/.5 C4/.5 F4/.5 Ab4/.5 C5/.5 | C4/.5 G4/.5 C5/.5 E5/2.5', 0.34), P('str', 0.38)] },
  thaw: { bpm: 120, ch: 'Cadd9', p: [L('hrp', 'C4/.125 D4/.125 E4/.125 G4/.125 C5/.125 D5/.125 E5/.125 G5/.125 C6/.125 D6/.125 E6/.125 G6/.125 -/2.5', 0.4), L('glk', '-/1.5 G5/.5 C6/2', 0.3)] },
  bell: { bpm: 60, ch: 'C | C', p: [D('tub', 'x...x...x.......', 0.34, { root: 1 })] }, // (three from the church, as it gets dark and as it gets light)
};
// who's this, then? A few notes for each of them, the first time you stop to talk
const WHO = (ch, ...p) => ({ bpm: 104, hold: 0.6, ch, p });
export const PEOPLE = {
  santa: WHO('C | G/B', L('hrn', 'E4 E4 E4 E4 | D4 D4 D4/2', 0.42), L('glk', 'E5 E5 E5 E5 | D5 D5 D5/2', 0.24, { o: 12 }), P('str', 0.28)),
  mrsclaus: WHO('C | Am7', L('cla', 'G4 C5/1.5 B4/.5 G4 | A4/1.5 G4/.5 E4/2', 0.42), P('str', 0.28)),
  bjorn: WHO('C | F:2 C/E:2', L('cla', 'G4/.5 C5/.5 C5 E5/.5 D5/.5 C5 | A4 C5 G4/2', 0.46, { o: -12 }), B('piz', 'R . 5 .', 0.6), D('wdb', 'x..xx.x.', 0.36)),
  thunderpaw: WHO('C | Am7', L('hrn', 'C4/2 G4/2 | A4/1.5 G4/.5 E4/2', 0.5, { o: -12 }), P('str', 0.28, 50, 67)),
  grumbleton: { bpm: 114, hold: 0.6, bt: 3, ch: 'C | C:1.5 G7/B:1.5', p: [L('hrn', 'C4 C4/.5 D4 E4/.5 | G4 E4/.5 D4 F4/.5', 0.46), B('piz', 'R . . 5 . .', 0.6, { st: 0.5 })] },
  pip: { bpm: 132, hold: 0.6, bt: 3, ch: 'C | F/C | C', p: [L('flt', "G4'/.5 C5'/.5 E5'/.5 G5 E5'/.5 | A5 F5/.5 C5/1.5 | G5/2 -", 0.44), L('piz', "C4' - E4' | F4' - A4' | C5' - -", 0.4)] },
  jack: { bpm: 100, hold: 0.6, bt: 3, ch: 'Cm | Gm', p: [L('mbx', 'G5/1.5 Ab5/.5 G5 | D5/3', 0.5), L('cel', 'Eb4/3 | Bb3/3', 0.3)] },
  jackglad: { bpm: 92, hold: 0.6, bt: 3, ch: 'C | C | F:1.5 G7:1.5 | C', p: [L('mbx', 'G5/1.5 A5/.5 G5 | E5/3 | F5/1.5 D5/1.5 | C5/3', 0.5), P('str', 0.3)] },
  nutmeg: WHO('C | G7/B', L('mbx', "G4/.5 E4/.5 C4/.5 E4/.5 G4/.5 A4/.5 G4' | F4/.5 D4/.5 B3/.5 D4/.5 F4/.5 G4/.5 F4'", 0.46, { o: 12 }), B('piz', 'R . 5 .', 0.5)),
  auntie: WHO('C:2 Am7:2 | Am7:2 C/E:2', L('cla', 'G4/1.5 F4/.5 E4 D4 | C4 D4 E4 C4', 0.42), B('piz', 'R . 5 .', 0.5)),
  mayor: WHO('C | C/E:2 G:2', L('tpt', 'C4 C4 C4 D4 | C4 C4 G3/2', 0.32, { o: 12 }), B('piz', 'R . 5 .', 0.6)),
  fisher: { bpm: 126, hold: 0.6, bt: 3, ch: 'C | C/E', p: [L('cla', 'C4/.75 C4/.25 C4/1.5 D4/.5 | E4/.75 E4/.25 E4/2', 0.44), B('piz', 'R . .', 0.5)] },
};
PEOPLE.flapjack = { bpm: 150, hold: 0.6, ch: 'C | G7:2 C:2', p: [L('piz', "C4'/.5 E4'/.5 G4'/.5 C5'/.5 E5' C5' | D5'/.5 B4'/.5 G4'/.5 B4'/.5 C5' -", 0.6), L('cel', "-/2 E5 C5 | -/2 C5 -", 0.4, { o: 12 }), B('bss', 'R . 5 .', 0.4)] };
PEOPLE.tinsel = PEOPLE.tinker = PEOPLE.nutmeg; PEOPLE.crumbs = PEOPLE.auntie; PEOPLE.sergeant = PEOPLE.mayor; PEOPLE.bjorn_gorge = PEOPLE.bjorn_spring = PEOPLE.party_bjorn = PEOPLE.bjorn; PEOPLE.party_santa = PEOPLE.santa; PEOPLE.party_mrsclaus = PEOPLE.mrsclaus; PEOPLE.party_grumbleton = PEOPLE.grumbleton; PEOPLE.party_paw = PEOPLE.thunderpaw; PEOPLE.jack_home = PEOPLE.jackglad;

// ------------------------------------------------------------------ writing the parts out
// chord notes going up from lo: 0 the first one at or above it, 1 the next...
export function ladder(c, lo, n) { const o = []; for (let m = lo; o.length < n; m++) if (c.pcs.includes(m % 12)) o.push(m); return o; }
// held chords that move as little as they can: every way of sitting three or four notes in the range, and the one
// nearest to the last wins
const spread = new Map();
function voicing(c, lo, hi, last) {
  const key = c.pcs.join() + '|' + lo + '|' + hi; let all = spread.get(key);
  if (!all) {
    // (four notes at most: a big chord can do without its fifth)
    let pcs = [...new Set(c.pcs)]; if (pcs.length > 4) pcs = pcs.filter((q) => q !== (c.root + 7) % 12).slice(0, 4); all = [];
    const go = (i, v) => { if (i === pcs.length) { const s = [...v].sort((a, b) => a - b); for (let k = 1; k < s.length; k++) if (s[k] - s[k - 1] < (k === 1 ? 3 : 2) && s[k - 1] < 60) return; if (s[s.length - 1] - s[0] > 17) return; all.push(s); return; } for (let m = lo; m <= hi; m++) if (m % 12 === pcs[i]) go(i + 1, [...v, m]); };
    go(0, []); if (!all.length) all = [ladder(c, lo, pcs.length)]; spread.set(key, all);
  }
  const mid = (lo + hi) / 2; let best = all[0], bs = 1e9;
  for (const v of all) { let s = 0; const avg = v.reduce((a, b) => a + b, 0) / v.length; if (last) for (let k = 0; k < v.length; k++) { let d = 99; for (const q of last) d = Math.min(d, Math.abs(q - v[k])); s += d; } s += Math.abs(avg - mid) * (last ? 0.16 : 1); for (let k = 1; k < v.length; k++) if (v[k] - v[k - 1] === 1) s += 1.5; if (s < bs) { bs = s; best = v; } }
  return best;
}
const chAt = (ch, t) => { let c = ch[0]; for (const q of ch) if (q.t <= t + 1e-6) c = q; else break; return c.c; };
// one part of one block, as notes: [t, note, length, how hard]
function write(p, B0, bt) {
  const out = [], ch = B0.chords, T = ch.beats;
  if (p.k === 'line') { const src = /[A-G]\S*[ |]/.test(p.ln) || p.ln.includes('/') ? p.ln : B0[p.ln]; if (!src) throw new Error('no line ' + p.ln); const ln = typeof src === 'string' ? line(src) : src; for (const n of ln) out.push([n.t, n.m + (p.o || 0), n.s ? Math.min(0.22, n.d * 0.5) : n.d * 0.96, p.v * (n.a ? 1.25 : 1) * (n.t % bt === 0 ? 1.06 : n.t % 1 ? 0.9 : 0.97)]); }
  else if (p.k === 'pad') { let last = null, prev = null; for (const q of ch) { const v = voicing(q.c, p.lo, p.hi, last); last = v; if (prev && prev.v.join() === v.join()) { for (const e of prev.e) e[2] += q.d; continue; } const e = v.map((m) => [q.t, m, q.d, p.v / Math.sqrt(v.length / 3)]); out.push(...e); prev = { v, e }; } for (const e of out) e[2] = Math.min(e[2], T - e[0]); }
  else if (p.k === 'drum') { const n = Math.ceil(T / p.st); for (let i = 0; i < n; i++) if (p.pat[i % p.pat.length] === 'x') { const t = i * p.st; let m = i; if (p.root) { m = chAt(ch, t).bass + (p.i === 'tmp' ? 36 : 60); if (p.i === 'tmp' && m < 38) m += 12; if (p.i === 'tub' && m > 69) m -= 12; } out.push([t, m, 0.5, p.v * (t % bt === 0 ? 1.12 : t % 1 ? 0.72 : 0.95)]); } }
  else { // patterns along the chords
    const n = Math.ceil(T / p.st - 1e-6); for (let i = 0; i < n; i++) {
      const w = p.pat[i % p.pat.length]; if (w === '.') continue; const t = i * p.st, c = chAt(ch, t); let len = 1; while (i + len < n && len < p.pat.length && p.pat[(i + len) % p.pat.length] === '.') len++;
      const acc = t % bt === 0 ? 1.08 : t % 1 ? 0.88 : 0.97;
      if (p.k === 'arp') out.push([t, ladder(c, p.lo, +w + 1)[+w], p.sh ? p.st * 0.6 : p.st * len, p.v * acc]);
      else if (p.k === 'bass') { let r = c.bass; while (r < p.lo) r += 12; if (r - p.lo > 9) r -= 12; const five = c.pcs.includes((c.bass + 7) % 12) ? 7 : 12; out.push([t, w === 'R' ? r : w === '8' ? r + 12 : r + five - (r + five > p.lo + 15 ? 12 : 0), Math.min(p.st * len, bt - (t % bt)) * 0.92, p.v * acc]); }
      else if (p.k === 'stab') for (const m of voicing(c, p.lo, p.hi, null).slice(-3)) out.push([t, m, 0.2, p.v * 0.8 * acc]);
    }
  }
  return out;
}
const ready = new Map();
// a cue's section, written out: { beats, bars, bt, parts: [{ i, l, ev: [[t, note, length, how hard]...] }], chords }
export function section(cue, k, open) {
  const id = cue + (open ? '!' : ':') + k; let s = ready.get(id); if (s) return s; const C = CUES[cue], F = (open ? C.open : C.form)[k]; s = writeOut(C.b[F.b], F.p, C.bt); s.name = F.b; ready.set(id, s); return s;
}
export function writeOut(B0, parts, bt0) {
  const bt = B0.bt || bt0, b = { ...B0, chords: chords(B0.ch, bt) };
  return { beats: b.chords.beats, bt, bars: b.chords.beats / bt, chords: b.chords, parts: parts.map((p) => ({ i: p.i, l: p.l, k: p.k, ev: write(p, b, bt).sort((x, y) => x[0] - y[0]) })) };
}
export function sting(name) { const id = '*' + name; let s = ready.get(id); if (s) return s; const D0 = STINGS[name] || PEOPLE[name]; if (!D0) return null; s = writeOut({ ch: D0.ch }, D0.p, D0.bt || 4); s.bpm = D0.bpm; s.hold = D0.hold || 0; ready.set(id, s); return s; }
// what a cue's home note is (so the little moments can be played in the same key)
export const HOMEKEY = { title: 5, end: 5, home: 5, night: 5, wild: 2, stars: 2, lake: 7, castle: 7, camp: 0, hamlet: 7, stables: 7, toys: 5, sneak: 5, hollow: 7, sea: 7, sled: 7, race: 7, whoosh: 7, slopes: 5, sky: 0, waltz: 5, table: 5, letter: 5, party: 5, scuffle: 5, battle: 5, boss_jack: 10, boss_paw: 10, boss_gull: 10, boss_show: 10 };
export const ENERGY = { bed: 0, fig: 0, tune: 0, beat: 1, drive: 2, blaze: 3 };
