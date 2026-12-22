// Changing your outfit mid-game (v0.23): the Backpack's Outfit tab sends 'cos'; the Room only lets you wear
// what you own, keeps your colours as you joined, and tells everyone (npm test).
import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../shared/sim/Room.js';
import { rng } from '../shared/math.js';

function mkRoom() {
  const inbox = [];
  const room = new Room({ mode: 'freeRoam', bots: 0, send: (to, m) => inbox.push({ to, m: JSON.parse(JSON.stringify(m)) }), rand: rng(3) });
  return { room, inbox, msgs: (to, t) => inbox.filter((x) => x.to === to && x.m.t === t).map((x) => x.m) };
}

test('outfit: you can wear what you own, and everyone sees it', () => {
  const { room, msgs } = mkRoom();
  const a = room.join('a', { name: 'Alice', char: 'jingle', cos: { hat: 'hat_beanie', palette: 1 }, cosmetics: ['hat_tophat', 'trail_stars'] });
  room.join('b', { name: 'Bob', char: 'jingle' });
  room.time += 1;
  room.message('a', { t: 'cos', cos: { hat: 'hat_tophat', scarf: 'scarf_green', trail: 'trail_stars', palette: 2 }, pet: null });
  assert.equal(a.cos.hat, 'hat_tophat');
  assert.equal(a.cos.scarf, 'scarf_green'); // a starter scarf
  assert.equal(a.cos.trail, 'trail_stars');
  assert.equal(a.cos.palette, 1, 'colours stay as you joined');
  const seen = msgs('b', 'cos').pop();
  assert.ok(seen && seen.id === 'a' && seen.cos.hat === 'hat_tophat', 'the other player is told');
});

test('outfit: things you have not found are refused, and it is rate limited', () => {
  const { room } = mkRoom();
  const a = room.join('a', { name: 'Alice', char: 'jingle', cos: { hat: 'hat_beanie' } });
  room.time += 1;
  room.message('a', { t: 'cos', cos: { hat: 'hat_champ', title: 'title_legend' } });
  assert.notEqual(a.cos.hat, 'hat_champ');
  assert.equal(a.cos.title, undefined);
  room.time += 1;
  room.message('a', { t: 'cos', cos: { hat: 'hat_beanie' } });
  room.message('a', { t: 'cos', cos: { hat: 'hat_default' } }); // too soon after the last one
  assert.equal(a.cos.hat, 'hat_beanie');
  room.time += 1;
  room.message('a', { t: 'cos', pet: '__proto__' });
  assert.equal(a.pet, null, 'no made-up pets');
  room.message('a', { t: 'cos', cos: 'nonsense' });
  assert.equal(typeof a.cos, 'object');
});
