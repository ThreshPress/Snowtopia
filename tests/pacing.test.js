// Battery saver frame pacing (client/js/engine/pacing.js): 60 frames a second on 60, 90, 120 and 144 Hz screens.
import test from 'node:test';
import assert from 'node:assert/strict';
import { paceFrame } from '../client/js/engine/pacing.js';

const drawn = (hz, ms = 2000, jitter = 0) => {
  let due = 0, n = 0;
  for (let i = 0, t = 0; t < ms; i++, t = i * (1000 / hz) + (jitter ? Math.sin(i * 7.3) * jitter : 0)) {
    const d = paceFrame(t, due, 60); if (d >= 0) { due = d; n++; }
  }
  return n / (ms / 1000);
};

test('battery saver draws about 60 frames a second whatever the screen', () => {
  for (const hz of [60, 90, 120, 144]) {
    const f = drawn(hz);
    assert.ok(f > 57 && f < 63, `${hz} Hz -> ${f} fps`);
  }
});
test('timestamp jitter does not drop a 60 Hz screen below 60', () => {
  const f = drawn(60, 2000, 1.5);
  assert.ok(f > 58, `${f} fps`);
});
test('120 Hz: exactly every other refresh', () => {
  let due = 0; const out = [];
  for (let i = 0; i < 8; i++) { const d = paceFrame(i * 1000 / 120, due, 60); out.push(d >= 0 ? 1 : 0); if (d >= 0) due = d; }
  assert.deepEqual(out, [1, 0, 1, 0, 1, 0, 1, 0]);
});
test('after a long stall it draws at once and does not burst to catch up', () => {
  let due = paceFrame(0, 0, 60);
  due = paceFrame(500, due, 60); // half a second stall: drawn
  assert.ok(due > 500);
  assert.equal(paceFrame(500 + 1000 / 120, due, 60), -1); // the very next 120 Hz refresh is skipped
});
