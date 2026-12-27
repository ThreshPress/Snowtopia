// "Imps 3/6" (v0.45): the chip beside the warmth bar, for every step of every quest
import test from 'node:test';
import assert from 'node:assert/strict';
import { chipOf } from '../client/js/ui/questchip.js';
import { icon } from '../client/js/ui/icons.js';
import { QUESTS } from '../shared/content/quests.js';
import { getLayout } from '../shared/world/layout.js';

const mk = (quests, more = {}) => ({ L: getLayout(), mode: { id: 'freeRoam' }, quests, profile: { data: {} }, guide: { obj: null, line: '' }, delve: { pocket: false }, ...more });
test('every step says something short, with a real picture, and counts when there\'s something to count', () => {
  for (const [id, Q] of Object.entries(QUESTS)) Q.steps.forEach((s, i) => { const c = chipOf(mk({ [id]: { step: i, n: 1, done: false, got: [] } })); assert.ok(c && c.label && c.label.length <= 23, `${id}:${i} "${c && c.label}"`); assert.ok(c.ic === 'ball' || icon(c.ic) !== icon('nonsense'), `${id}:${i} has no picture: ${c.ic}`); if ((s.count | 0) > 1) assert.deepEqual([c.n, c.of], [1, s.count]); else if (s.type !== 'deliver') assert.equal(c.of, 0); });
  const imps = chipOf(mk({ imps: { step: 0, n: 3, done: false, got: [] } })); assert.deepEqual([imps.label, imps.n, imps.of], ['Imps', 3, 6]); assert.deepEqual([chipOf(mk({ cocoa: { step: 0, n: 0, done: false, got: ['fisher'] } })).n], [1]);
});
test('which quest: the one you follow, then the one the gold marker\'s on; none in a battle, on a ride or with nothing to do; and down in a delve, what\'s next', () => {
  const two = { imps: { step: 0, n: 3, done: false }, flakes: { step: 0, n: 2, done: false } }; assert.equal(chipOf(mk(two)).label, 'Imps'); assert.equal(chipOf(mk(two, { guide: { obj: { q: 'flakes' } } })).label, 'Snowflakes'); assert.equal(chipOf(mk(two, { guide: { obj: { q: 'imps' } }, profile: { data: { track: 'flakes' } } })).label, 'Snowflakes');
  assert.equal(chipOf(mk({})), null); assert.equal(chipOf(mk({ imps: { step: 2, done: true } })), null); assert.equal(chipOf(mk(two, { mode: { id: 'teamBattle' } })), null); assert.equal(chipOf(mk(two, { rails: {} })), null);
  const d = (line, label) => { const c = chipOf(mk(two, { delve: { pocket: true }, guide: { line, obj: { label, icon: 'lantern' } } })); return [c.label, c.n, c.of]; };
  assert.deepEqual(d('Light the three boilers (1/3)', 'Boiler'), ['Boiler', 1, 3]); assert.deepEqual(d('Freeze the Frost Imps on the belts (2 left)', 'Frost Imp'), ['Frost Imp', '2 left', 0]); assert.deepEqual(d('Thaw the ribbon cannon with snowballs (43%)', 'Ribbon cannon'), ['Ribbon cannon', '43%', 0]);
});
