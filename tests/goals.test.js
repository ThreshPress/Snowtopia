// Where the gold marker goes (v0.44.1): every quest step points at the thing itself, and never at somebody who has nothing
// to do with it. (The very first quest said "Open a wrapped present" and pointed at another villager.)
import test from 'node:test';
import assert from 'node:assert/strict';
import { getLayout } from '../shared/world/layout.js';
import { getTerrain } from '../shared/world/terrain.js';
import { PhysicsWorld } from '../shared/world/physics.js';
import { QUESTS } from '../shared/content/quests.js';
import { questGoals } from '../client/js/game/goals.js';
import { Guide } from '../client/js/game/Guide.js';
import { Things } from '../client/js/game/Things.js';

const L = getLayout(), T = getTerrain();
const mk = (quests, at = [-4.5, 7]) => { const m = { x: at[0], y: T.heightAt(...at), z: at[1] }; const g = { L, world: { T }, now: 100, mode: { id: 'freeRoam', loot: 'none' }, me: { m }, quests, profile: { data: { collected: [] } }, ents: new Map(), settings: { get: () => undefined }, shards: new Set(), players: new Map(),
  world_view: { presentAlive: new Map(L.presents.map((p) => [p.id, true])) }, herd: { places: () => [{ x: 1, y: 2, z: 3, name: 'Dasher' }] }, mobs: { myThief: () => null }, ui: { npcMarker: (_, id) => (id === 'auntie' ? '!' : '') } }; g.guide = new Guide(g); return g; };
const step = (qid, n) => ({ [qid]: { step: n, n: 0, done: false, got: [] } });

test('"Open a wrapped present": the marker is over the nearest real one, and moves on when that one\'s gone', () => {
  const g = mk(step('welcome', 1)), m = g.me.m, by = [...L.presents].sort((p, q) => Math.hypot(p.x - m.x, p.z - m.z) - Math.hypot(q.x - m.x, q.z - m.z));
  let v = g.guide.pick(m); assert.equal(v.label, 'Wrapped present'); assert.deepEqual([v.x, v.z], [by[0].x, by[0].z]); assert.ok(Math.hypot(v.x - m.x, v.z - m.z) < 25, 'and it\'s close to the Mayor'); assert.equal(questGoals(g).length, 1, 'one, not fifty');
  g.world_view.presentAlive.set(by[0].id, false); v = g.guide.pick(m); assert.deepEqual([v.x, v.z], [by[1].x, by[1].z]);
  g.ents.set('e1', { e: { k: 'gift', x: m.x + 3, y: m.y, z: m.z } }); assert.equal(g.guide.pick(m).x, m.x + 3, 'one of Santa\'s, dropped close by, counts too');
  for (const p of L.props.filter((q) => q.type === 'presentPile')) assert.ok(!L.presents.some((q) => Math.hypot(p.x - q.x, p.z - q.z) < 3), 'no muddling the pile by the tree with a real one');
});

test('while somebody\'s after a present, the piles by the Great Tree say they\'re only for show', () => {
  const pile = L.props.find((q) => q.type === 'presentPile'), at = [pile.x + 1.5, pile.z], ask = (q) => { const g = mk(q, at), o = []; new Things(g).prompts(o, g.me.m); return o; };
  const a = ask(step('welcome', 1)); assert.ok(a.length && a.every((o) => o.note && /just for show/.test(o.label) && /gold marker/.test(o.label)), JSON.stringify(a)); assert.ok(ask({}).some((o) => o.label === 'Shake a present' && o.act), 'any other time you can shake them');
});

test('every step of every quest has a place to point at, or no marker at all: never somebody else\'s quest', () => {
  const nowhere = [];
  for (const [qid, Q] of Object.entries(QUESTS)) Q.steps.forEach((s, i) => {
    const g = mk(step(qid, i)), v = g.guide.pick(g.me.m), goals = questGoals(g); if (!goals.length) { nowhere.push(s.type); assert.equal(v, null, `${qid}:${i} points at ${v && v.label}`); } else assert.equal(v.q, qid, `${qid}:${i} points at ${v.label}`);
    assert.ok(goals.every((q) => [q.x, q.y, q.z].every(Number.isFinite)));
  });
  assert.deepEqual([...new Set(nowhere)], ['build'], 'a snowman can go anywhere; everything else is somewhere');
  const g = mk({}); assert.equal(g.guide.pick(g.me.m).label, 'New quest: Auntie Cocoa', 'with nothing on the go, whoever has a quest for you');
});
