// The automatic quality governor (client/js/engine/governor.js): steps down while frames are slow, faster when
// very slow, earns looks back when there's room, backs off a step up that didn't hold, and ignores pauses.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Governor, STEPS, GOV } from '../client/js/engine/governor.js';

const fake = () => ({ scale: 1, post: true, postAO: 1, noShadows: false, distMul: 1 });
const make = () => { const r = fake(), g = new Governor(r); g.setBase(fake()); return { r, g }; };
const run = (g, ms, secs) => { let n = Math.round((secs * 1000) / ms); while (n-- > 0) g.update(ms); };

test('a fast device stays at full looks', () => {
  const { r, g } = make();
  run(g, 16.7, 30);
  assert.equal(g.level, 0); assert.equal(r.scale, 1); assert.equal(r.post, true);
});

test('slow frames step down one level at a time, in order', () => {
  const { r, g } = make();
  run(g, 30, 2.8); assert.equal(g.level, 1, 'one step after ~1.5 s'); assert.equal(r.scale, 0.85);
  run(g, 30, 2.6); assert.equal(g.level, 2); assert.equal(r.postAO, 0);
  run(g, 30, 30); assert.equal(g.level, STEPS.length, 'all the way down when it stays slow');
  assert.equal(r.scale, 0.5); assert.equal(r.post, false); assert.equal(r.noShadows, true); assert.equal(r.distMul, 0.75);
});

test('very slow frames (a struggling iPad) step down much faster', () => {
  const a = make().g; run(a, 30, 6);
  const b = make().g; run(b, 66, 6);
  assert.ok(b.level > a.level, 'very slow: ' + b.level + ' vs slow: ' + a.level);
  assert.ok(b.level >= 3, 'past the glow pass within 6 seconds: ' + b.level);
});

test('looks come back when there is room again', () => {
  const { r, g } = make();
  run(g, 45, 6); const low = g.level; assert.ok(low >= 2, 'stepped down: ' + low);
  run(g, 16.7, (GOV.upAfter + GOV.settle + 0.5) * (low + 1) + 2); // (+1: it may have been about to step down once more)
  assert.equal(g.level, 0, 'back to full'); assert.equal(r.scale, 1); assert.equal(r.post, true);
});

test('a step up that turns out slow is undone and not retried for a while', () => {
  const { g } = make();
  run(g, 30, 3); assert.equal(g.level, 1);
  run(g, 16.7, GOV.upAfter + 1.5); assert.equal(g.level, 0, 'tried full looks');
  run(g, 30, 3); assert.equal(g.level, 1, 'too slow again: back down');
  run(g, 16.7, 30); assert.equal(g.level, 1, 'not retried within ' + GOV.retryAfter + ' s');
  run(g, 16.7, GOV.retryAfter); assert.equal(g.level, 0, 'retried later');
});

test('pauses (app in the background) are not slow frames', () => {
  const { g } = make();
  for (let i = 0; i < 40; i++) { g.update(16.7); g.update(3000); }
  for (let i = 0; i < 40; i++) { g.update(16.7); g.pause(); g.update(900); }
  assert.equal(g.level, 0);
});

test('a single hitch does not step down on its own', () => {
  const { g } = make();
  for (let i = 0; i < 20; i++) { run(g, 16.7, 3); g.update(600); }
  assert.equal(g.level, 0);
});

test('a device at 3 fps still steps down, and the counter shows it', () => {
  const { g } = make();
  run(g, 330, 5); assert.ok(g.level >= 2, 'level ' + g.level); assert.ok(g.fps() < 6, 'fps ' + g.fps().toFixed(1));
});

test('a new Graphics choice keeps the savings on top of its own values', () => {
  const { r, g } = make();
  run(g, 45, 4); const lv = g.level; assert.ok(lv >= 1);
  g.setBase({ scale: 1, post: false, postAO: 0, noShadows: false, distMul: 1 }); // Low
  assert.equal(r.post, false); assert.equal(g.level, lv); assert.ok(r.scale < 1);
});

test('a device without the glow pass never gets it switched back on', () => {
  const r = fake(); r.postBroken = true; const g = new Governor(r); g.setBase(fake());
  assert.equal(r.post, false);
});
