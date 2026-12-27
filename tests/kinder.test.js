// The end of a battle, and who's on your side at the start of your career (v0.45)
import test from 'node:test';
import assert from 'node:assert/strict';
import { endWords } from '../client/js/ui/battle.js';
import { helping, EARLY, makeBrain, updateBot } from '../shared/sim/bots.js';
import { Room } from '../shared/sim/Room.js';
import { rng } from '../shared/math.js';

const row = (froze, thaws, frozen, caps = 0, helped = 0) => ['me', froze, thaws, frozen, 0, caps, helped];
test('nobody reads "Defeat": how close it was, and what you did', () => {
  const lost = (a, b, r, m) => endWords({ winner: 'frost', sc: { peppermint: a, frost: b } }, 'peppermint', r, m);
  const w = lost(9, 12, row(5, 1, 1)); assert.equal(w.title, 'So close!'); assert.equal(w.you, 'You froze 5 and thawed a friend, and only got frozen once!'); assert.equal(w.col, '#ffd98a');
  assert.equal(lost(3, 12, row(5, 0, 1)).title, 'Great throwing!'); assert.equal(lost(2, 12, row(1, 0, 6)).title, 'Good try!'); assert.equal(lost(2, 12, row(0, 0, 6)).you, 'Every snowball fight makes you a better thrower.'); assert.equal(lost(1, 12, row(1, 0, 6), 1).title, 'Great throwing!', 'a medal\'s a medal');
  assert.equal(lost(5, 12, row(3, 2, 0, 1)).you, 'You brought home a present, froze 3 and thawed 2 friends, and nobody froze you!'); assert.equal(lost(5, 12, row(0, 0, 4, 0, 2)).you, 'You helped with 2 freezes!'); assert.equal(lost(5, 12, undefined).title, 'Good try!');
  for (let a = 0; a < 12; a++) for (const r of [row(0, 0, 9), row(9, 9, 0), undefined]) { const w = lost(a, 12, r); assert.doesNotMatch(w.title + ' ' + w.you, /defeat|\blos[et]\b/i); }
  const won = endWords({ winner: 'peppermint', sc: { peppermint: 12, frost: 4 } }, 'peppermint', row(5, 0, 2)); assert.equal(won.title, 'Victory!'); assert.match(won.you, /froze 5, and only got frozen twice/); assert.equal(endWords({ winner: 'tie', sc: {} }, 'frost', row(1, 0, 1)).title, 'Draw!');
});

const mk = (o = {}) => { const room = new Room({ mode: 'teamBattle', bots: 8, oneMatch: true, send() {}, ...o }); return room; };
test('in your first battles the bots beside you are sharper; it wears off; and nobody gets help against their own family', () => {
  const k = (games, sc, o) => { const r = mk(o); r.join('a', { name: 'Kid', char: 'jingle', team: 'peppermint', games }); Object.assign(r.scores, sc || {}); const h = helping(r); return h && (assert.equal(h.team, 'peppermint'), h.k); };
  assert.equal(k(0), EARLY[0]); assert.ok(k(5) < k(0) && k(5) > 0); assert.equal(k(40), 0); assert.ok(k(40, { peppermint: 2, frost: 7 }) > 0.3, 'well behind: they dig in'); assert.equal(k(0, { peppermint: 8, frost: 2 }), 0, 'well ahead: they ease off'); assert.equal(k(undefined), 0, 'an old copy of the game: as before'); assert.equal(k(0, null, { botLevel: 'hard' }), null, 'you asked for hard');
  const r = mk(); r.join('a', { name: 'Ann', char: 'jingle', team: 'peppermint', games: 0 }); r.join('b', { name: 'Ben', char: 'frosty', team: 'frost', games: 0 }); assert.equal(helping(r), null); const s = mk(); s.join('a', { name: 'Ann', char: 'jingle', team: 'frost', games: 0 }); s.join('b', { name: 'Ben', char: 'frosty', team: 'frost', games: 60 }); assert.equal(helping(s).k, EARLY[0], 'whoever\'s newest'); assert.equal(helping(new Room({ mode: 'freeRoam', bots: 0, send() {} })), null);
});

test('a small player\'s first battles, played out: mostly won, never a walkover', () => {
  let won = 0, gap = 0; const N = 8;
  for (let n = 0; n < N; n++) { const R = rng(n * 77 + 5); let end = null; const room = mk({ rand: R, send: (id, m) => { if (m.t === 'end') end = m; } }); room.join('a', { name: 'Kid', char: 'jingle', team: 'peppermint', games: 0 }); const p = room.players.get('a'); p.brain = makeBrain(room, p, R); p.brain.skill = 0.45; p.brain.perch = false; for (let t = 0, was = 0; !end && t < 420; t += 0.05) { if (!p.frozen) { updateBot(room, p, 0.05); if (p.brain.throwT > was + 0.3) p.brain.throwT *= 2; was = p.brain.throwT; } room.tick(0.05); } assert.ok(end); if (end.winner === 'peppermint') won++; gap += end.sc.peppermint - end.sc.frost; }
  assert.ok(won >= N - 2, `won ${won} of ${N}`); assert.ok(gap / N < 9, 'by ' + gap / N);
});
