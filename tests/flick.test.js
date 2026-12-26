// Thumbs on the right pad (v0.44.1): the same sums the pads use (client/js/ui/flick.js), tried with the kind of swipes real
// people make. A grown-up's flicks, a small child's slow and wobbly ones, and the camera and aiming drags that must stay
// exactly that.
import test from 'node:test';
import assert from 'node:assert/strict';
import { FLICK, pull, isLook, flick, missed } from '../client/js/ui/flick.js';
import { rng } from '../shared/math.js';

// a thumb going (dx, dy) in `ms`, seen 60 times a second, the way touch.js sees it: what happened, and did the camera turn?
function thumb(dx, dy, ms, { pad = true, easy = false, wait = 0, wobble = 0, R = null } = {}) {
  let mode = 'pending', moved = 0, again = false, camera = 0, down = false, x = 0, y = 0; const total = wait + ms;
  for (let t = 16; ; t = Math.min(total, t + 16)) {
    const k = Math.max(0, Math.min(1, (t - wait) / ms)), w = wobble && k < 1 ? (R() - 0.5) * 2 * wobble : 0, l = Math.hypot(dx, dy) || 1; const nx = dx * k - (dy / l) * w, ny = dy * k + (dx / l) * w;
    if (mode === 'look' || mode === 'charge') camera += Math.hypot(nx - x, ny - y); x = nx; y = ny; moved = Math.max(moved, Math.hypot(x, y));
    if (mode === 'pending' && !down) {
      const p = pull(x, y, t, pad); if (p === 'U') return { way: 'U', at: t, camera }; if (p === 'D') down = true;
      else if (t >= (again ? 340 : 200) && moved < 12) { if (pad && moved >= 5 && !again) again = true; else mode = 'charge'; }
      else if (isLook(x, y, t, moved, pad, easy)) mode = 'look';
    }
    if (t >= total) break;
  }
  if (down) return { way: 'D', at: total, camera }; if (mode === 'charge') return { throws: true, camera, miss: missed(x, y, total, 'charge', pad, again) };
  const way = flick(x, y, total, { look: mode === 'look', pad, easy }); return { way, at: total, camera, miss: way ? null : missed(x, y, total, mode, pad) };
}

test('a grown-up\'s flicks, every way, on the pad and beside it', () => {
  for (const pad of [true, false]) for (const [w, x, y] of [['U', 6, -80], ['D', -5, 75], ['L', -80, 8], ['R', 82, -9]]) for (const ms of [60, 110, 180, 240]) assert.equal(thumb(x, y, ms, { pad }).way, w, `${w} in ${ms} ms, ${pad ? 'on' : 'off'} the pad`);
  assert.ok(thumb(0, -80, 160).at < 90, 'and up goes as soon as it\'s far enough, not when the thumb lifts');
});

test('a small child\'s swipes up and down: slow, wobbly, a bit crooked. They count, and the camera keeps still', () => {
  const R = rng(4); let n = 0;
  for (const y of [-1, 1]) for (const len of [45, 60, 90]) for (const ms of [450, 600, 800, 1000]) for (let i = 0; i < 12; i++) {
    const v = len / ms; if (v < 0.055) continue; const r = thumb((R() - 0.5) * len * 0.7, y * len, ms, { R, wobble: 3 }); n++;
    assert.equal(r.way, y < 0 ? 'U' : 'D', `${len} px in ${ms} ms: ${JSON.stringify(r)}`); assert.equal(r.camera, 0, 'the camera moved');
  }
  assert.ok(n > 150);
});

test('sideways: a bit slower than before for everybody, and as slow as you like with Easy swipes on', () => {
  assert.equal(thumb(60, 0, 280).way, 'R'); assert.equal(thumb(-95, 10, 470).way, 'L'); assert.equal(thumb(-60, 6, 800).way, null, 'that\'s somebody turning the camera');
  for (const ms of [450, 650, 850]) { const r = thumb(-60, 6, ms, { easy: true }); assert.equal(r.way, 'L'); assert.equal(r.camera, 0); }
});

test('what isn\'t a swipe stays what it was: aiming, turning, packing, tapping', () => {
  for (const x of [-1, 1]) for (const [len, ms] of [[60, 600], [140, 900], [200, 1200], [45, 700]]) { const r = thumb(x * len, len * 0.15, ms); assert.equal(r.way, null, `${len} px in ${ms} ms`); assert.ok(r.camera > len * 0.4, 'the camera turns'); }
  assert.ok(thumb(0, -120, 900, { pad: false }).camera > 60, 'looking up, away from the pad'); assert.equal(thumb(0, -120, 900, { pad: false }).way, null);
  const pack = thumb(30, -50, 700, { wait: 400 }); assert.ok(pack.throws && pack.camera > 30, 'hold, then aim'); assert.equal(thumb(3, -4, 90).way, null); assert.equal(flick(4, -6, 90, { pad: true }), null);
});

test('and when it nearly was one, it says what to try', () => {
  assert.deepEqual(thumb(0, -60, 2200).miss, { dir: 'U', why: 'slow' }); assert.deepEqual(thumb(0, -19, 330).miss, { dir: 'U', why: 'short' }); assert.deepEqual(thumb(0, -60, 300, { wait: 350 }).miss, { dir: 'U', why: 'held' });
  assert.deepEqual(thumb(-60, 0, 800).miss, { dir: 'L', why: 'slow' }); assert.equal(missed(50, 48, 300, 'look', true), null, 'which way was that?'); assert.equal(missed(0, -80, 700, 'look', false), null, 'that was the camera'); assert.equal(FLICK.slowMs, 900);
});
