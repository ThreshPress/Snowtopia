// The automatic quality governor (client/js/engine/governor.js): steps down while frames are slow, faster when
// very slow, earns looks back when there's room, backs off a step up that didn't hold, and ignores pauses.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Governor, STEPS, GOV } from '../client/js/engine/governor.js';

const fake = () => ({ scale: 1, post: true, postAO: 1, postBloom: 0.9, noShadows: false, distMul: 1, lodMul: 1, outMul: 1 });
const make = () => { const r = fake(), g = new Governor(r); g.setBase(fake()); return { r, g }; };
const run = (g, ms, secs) => { let n = Math.round((secs * 1000) / ms); while (n-- > 0) g.update(ms); };

test('a fast device stays at full looks', () => {
  const { r, g } = make();
  run(g, 16.7, 30);
  assert.equal(g.level, 0); assert.equal(r.scale, 1); assert.equal(r.post, true);
});

test('slow frames step down one level at a time, in order, and the finishing pass stays on to the end', () => {
  const { r, g } = make();
  run(g, 24, 2); assert.equal(g.level, 1, 'one step after a second or so'); assert.equal(r.scale, 0.88);
  run(g, 24, 4.2); assert.equal(g.level, 3); assert.equal(r.postAO, 0); assert.ok(r.lodMul < 1, 'lighter scenery');
  run(g, 24, 40); assert.equal(g.level, STEPS.length, 'all the way down when it stays slow');
  assert.ok(r.scale * r.outMul > 0.5 && r.outMul >= 0.8, 'never blocks: ' + r.scale); assert.equal(r.post, true, 'edges stay smooth'); assert.equal(r.noShadows, true); assert.ok(r.distMul < 1);
});

test('a frame rate in the forties is not good enough', () => {
  const { g } = make(); run(g, 22, 3); assert.ok(g.level >= 1, 'level ' + g.level);
});

test('very slow frames (a struggling iPad) step down much faster', () => {
  const a = make().g; run(a, 24, 4);
  const b = make().g; run(b, 45, 4);
  assert.ok(b.level > a.level, 'very slow: ' + b.level + ' vs slow: ' + a.level);
  assert.ok(b.level >= 6, 'most of the way within 4 seconds: ' + b.level);
});

test('a screen held to 30 pictures a second (Low Power Mode) is no reason to look worse', () => {
  const { r, g } = make(); g.setScreen(33.3); assert.ok(g.capped);
  run(g, 33.3, 30); assert.equal(g.level, 0); assert.equal(r.scale, 1);
  run(g, 50, 6); assert.ok(g.level >= 1, 'but slower than that still counts');
  const b = make().g; b.setScreen(16.7); assert.ok(!b.capped); b.setScreen(8.3); run(b, 16.7, 10); assert.equal(b.level, 0, 'a 120 Hz screen is still judged by 60');
});

test('looks come back when there is room again', () => {
  const { r, g } = make();
  run(g, 30, 3); const low = g.level; assert.ok(low >= 2, 'stepped down: ' + low);
  run(g, 16.7, (GOV.upAfter + GOV.settle + 0.5) * (low + 1) + 2); // (+1: it may have been about to step down once more)
  assert.equal(g.level, 0, 'back to full'); assert.equal(r.scale, 1); assert.equal(r.post, true);
});

test('a step up that turns out slow is undone and not retried for a while', () => {
  const { g } = make();
  run(g, 23, 2.2); assert.equal(g.level, 1);
  run(g, 16.7, GOV.upAfter + 1.5); assert.equal(g.level, 0, 'tried full looks');
  run(g, 30, 1.5); assert.equal(g.level, 1, 'too slow again: back down, one step');
  run(g, 16.7, 30); assert.equal(g.level, 1, 'not retried within ' + GOV.retryAfter + ' s');
  for (let i = 0; i < 9000 && g.level; i++) g.update(16.7); assert.equal(g.level, 0, 'retried later');
  run(g, 30, 1.5); assert.equal(g.level, 1); run(g, 16.7, GOV.retryAfter * 1.5); assert.equal(g.level, 1, 'and it waits twice as long the next time');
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

test('a device without the finishing pass never gets it switched back on', () => {
  const r = fake(); r.postBroken = true; const g = new Governor(r); g.setBase(fake());
  assert.equal(r.post, false);
});
