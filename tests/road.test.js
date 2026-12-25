// What's always just ahead of you (v0.42): shared/content/road.js, shared/sim/Road.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../shared/sim/Room.js';
import { COSMETICS, levelForXp } from '../shared/content/items.js';
import { ACHIEVEMENTS, dayKey } from '../shared/content/progression.js';
import { GIFTS, giftText, roadNames, nextOnRoad, levelCoins, CHAIN } from '../shared/content/road.js';

const join = (hello = {}, opts = {}) => { const out = [], r = new Room({ mode: 'freeRoam', bots: 0, thief: false, send: (id, m) => out.push(m), ...opts }), p = r.join('a', { name: 'A', char: 'jingle', ...hello }); return { r, p, out, of: (t) => out.filter((m) => m.t === t) }; };
const run = (r, s) => { for (let i = 0; i < s * 20; i++) r.tick(0.05); };

test('every level brings something, and never more than three go by without something new to wear', () => {
  for (let l = 2, dry = 0; l <= 30; l++) { assert.ok(levelCoins(l) >= 20); dry = roadNames(l).length ? 0 : dry + 1; assert.ok(dry <= 3, 'nothing new for a while at level ' + l); }
  assert.equal(nextOnRoad(6).level, 7); assert.equal(nextOnRoad(30), null);
  for (const g of GIFTS) { assert.ok(giftText(g).length > 4); if (g.cosmetic) assert.ok(COSMETICS[g.cosmetic]); }
});

test('going up a level pays once, whoever counts; levels passed before get paid on joining', () => {
  const { r, p, out, of } = join({ xp: 0, paid: 1 }), c = p.coins; assert.equal(of('road').length, 0);
  r.reward(p, { xp: 130 }, ''); assert.equal(of('road').at(-1).n, 2); assert.equal(p.coins, c + levelCoins(2));
  r.reward(p, { xp: 10 }, ''); assert.equal(of('road').length, 1, 'once');
  const a = ACHIEVEMENTS.find((q) => q.reward.xp); const x = p.road.xp; r.message('a', { t: 'ach', id: a.id }); r.message('a', { t: 'ach', id: a.id }); r.message('a', { t: 'ach', id: 'nope' }); assert.equal(p.road.xp, x + a.reward.xp, 'an achievement counts once');
  let need = 0, l = 1; while (l < 9) { need += 120 + (l - 1) * 70; l++; } assert.equal(levelForXp(need).level, 9);
  const b = join({ xp: need, coins: 10 }); let sum = 10; for (let k = 2; k <= 9; k++) sum += levelCoins(k); assert.equal(b.p.coins, sum); assert.match(b.of('reward').at(-1).why, /2 to 9/); assert.ok(b.p.cosOwned.has('scarf_plum'), 'and what you can wear is yours on the server too');
  assert.equal(join({ xp: need, paid: 9, coins: 10 }).p.coins, 10); assert.ok(!join({}).p.road, 'nothing for a hello that doesn\'t say'); out.length = 0;
});

test("Santa's gifts: one for each day you play, in order, and missing days costs nothing", () => {
  const day = dayKey(), a = join({ xp: 0, paid: 1, gifts: { n: 0, day: 0 } }); run(a.r, 9); assert.deepEqual(a.of('gift').map((m) => [m.n, m.day]), [[1, day]]);
  const b = join({ xp: 0, paid: 1, gifts: { n: 1, day } }); run(b.r, 9); assert.equal(b.of('gift').length, 0, 'not twice in a day');
  const c = join({ xp: 0, paid: 1, gifts: { n: 3, day: day - 200 } }); run(c.r, 9); assert.equal(c.of('gift')[0].n, 4, 'still the next one after months away'); assert.ok(c.p.cosOwned.has('trail_gift'));
  const d = join({ xp: 0, paid: 1, gifts: { n: 12, day: 1 } }); run(d.r, 9); assert.equal(d.of('gift').length, 0);
  // a new day starts in the small hours in America, not at teatime
  const at = (h) => dayKey(Date.UTC(2026, 11, 25, h)); assert.equal(at(11), at(23)); assert.equal(at(11), dayKey(Date.UTC(2026, 11, 26, 9))); assert.equal(at(9), at(11) - 1);
});

test('good things close together make a chain; it ends if you dawdle, and never in a battle', () => {
  const { r, p, of } = join({ xp: 0, paid: 40 }), last = () => of('reward').filter((m) => m.why === 'x').at(-1), go = (xp = 100) => { r.reward(p, { xp }, 'x'); return [last().ch, last().xp]; };
  assert.deepEqual(go(), [undefined, 100]); assert.deepEqual(go(), [2, 110]); assert.deepEqual(go(), [3, 120]); for (let i = 0; i < 9; i++) go(); assert.equal(last().xp, 100 + CHAIN.cap);
  run(r, CHAIN.gap + 1); assert.deepEqual(go(), [undefined, 100]);
  const n = p.chainN; r.reward(p, { xp: 100, quiet: 1 }, 'x'); r.reward(p, { xp: 2000 }, 'a whole quest'); assert.equal(p.chainN, n, 'quiet ones and quests stand outside it');
});

test("all three of today's bounties open a golden chest, once", () => {
  const { r, p, of } = join({ xp: 0, paid: 40 }); for (const k of p.bounty.ids) for (let i = 0; i < 20; i++) r.bountyEvent(p, k); run(r, 3);
  assert.equal(of('reward').filter((m) => /All of today/.test(m.why || '')).length, 1); assert.equal(p.bounty.all, 1);
  const q = join({ bounty: p.bounty }); assert.equal(q.p.bounty.all, 1, 'and it\'s remembered');
});
