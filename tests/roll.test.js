// Giant snowballs and Penguin Bowling (v0.25, npm test).
import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../shared/sim/Room.js';
import { newMover } from '../shared/world/physics.js';
import { ROLL_BALL, ROLL_HOMES, PINS, BOWL } from '../shared/world/roll.js';
import { rng } from '../shared/math.js';

function mk(mode = 'freeRoam') {
  const out = [], room = new Room({ mode, bots: 0, send: (to, m) => out.push({ to, m: JSON.parse(JSON.stringify(m)) }), rand: rng(5) });
  return { room, msgs: (t) => out.filter((q) => q.m.t === t).map((q) => q.m) };
}
// run a player into ball i along (ux, uz) at speed v for sec seconds (always right behind it), then let go
function push(room, p, b, ux, uz, v, sec) {
  for (let t = 0; t < sec; t += 0.05) { p.m = newMover(b.x - ux * (b.r + 0.25), room.world.T.heightAt(b.x, b.z), b.z - uz * (b.r + 0.25)); p.m.vx = ux * v; p.m.vz = uz * v; room.tick(0.05); }
  p.m = newMover(0, 0.2, 40);
}
test('a giant snowball waits where it starts, rolls where you push it, and grows on snow', () => {
  const { room } = mk(); const p = room.join('a', { name: 'Al', char: 'jingle' });
  p.m = newMover(0, 0.2, 40); for (let i = 0; i < 40; i++) room.tick(0.05);
  for (const b of room.roll.balls) assert.ok(Math.hypot(b.x - b.h.x, b.z - b.h.z) < 0.1, b.h.id + ' stays put');
  const g = room.roll.balls[1], x0 = g.x; push(room, p, g, -1, 0, 7, 1.5);
  assert.ok(g.x < x0 - 7 && Math.abs(g.z - g.h.z) < 1, 'rolled the way it was pushed'); assert.ok(g.r > ROLL_BALL.r0 + 0.2, 'grew');
});
test('down from the summit it becomes a monster (and never past the limit)', () => {
  const { room, msgs } = mk(); const p = room.join('a', { name: 'Al', char: 'jingle' }), b = room.roll.balls[2];
  push(room, p, b, 0.25, 0.97, 6, 1.4); let r = 0, v = 0;
  for (let i = 0; i < 400; i++) { room.tick(0.05); r = Math.max(r, b.r); v = Math.max(v, Math.hypot(b.vx, b.vz)); }
  assert.ok(r > 1.2 && r <= ROLL_BALL.rMax && v > 9 && v <= ROLL_BALL.vMax + 0.1, `r ${r} v ${v}`); assert.ok(msgs('rb').length > 20);
});
test('Penguin Bowling: a good push is a strike with a reward; penguins go back; a fresh ball comes', () => {
  const { room, msgs } = mk(); const p = room.join('a', { name: 'Al', char: 'jingle' }), b = room.roll.balls[0];
  assert.equal(PINS.length, 10); for (const q of PINS) assert.equal(room.world.T.surfaceAt(q.x, q.z), 'ice');
  push(room, p, b, 1, 0, 9, 1.8); for (let i = 0; i < 160; i++) room.tick(0.05);
  const s = msgs('bowl'); assert.equal(s.length, 1); assert.ok(s[0].n >= 7 && s[0].by === 'a', 'bowled ' + s[0].n);
  for (let i = 0; i < 120; i++) room.tick(0.05);
  assert.ok(msgs('pgr').length === 1 && room.roll.pins.every((q) => !q.down)); assert.ok(Math.hypot(b.x - b.h.x, b.z - b.h.z) < 0.1 && b.r === ROLL_BALL.r0);
});
test('it bowls people over (no freezing, never the pusher), a snowball sticks to it, battles have none', () => {
  const { room, msgs } = mk(); const p = room.join('a', { name: 'Al', char: 'jingle' }), q = room.join('b', { name: 'Bo', char: 'jingle' }), b = room.roll.balls[1];
  q.m = newMover(b.x - 7, 0.2, b.z); push(room, p, b, -1, 0, 9, 1.2);
  assert.ok(msgs('kb').length === 1 && !q.frozen && q.warmth === q.maxWarmth);
  const r = b.r; const y = room.world.T.heightAt(b.x, b.z) + b.r;
  assert.ok(room.roll.ballHit({ r: 0.16, vx: 1, vy: 0, vz: 0, key: 'k' }, b.x - 4, y, b.z, b.x, y, b.z) && b.r > r);
  assert.equal(mk('teamBattle').room.roll.pub(), null);
});
