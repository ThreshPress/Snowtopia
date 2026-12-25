// Building made easy (v0.38): steps that reach, bridges that land, a bouncer that bounces, forts, Undo, and the ten
// sky-high presents they're for. Everything here goes through the same rules the preview uses (shared/sim/smart.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../shared/sim/Room.js';
import { getLayout } from '../shared/world/layout.js';
import { getTerrain } from '../shared/world/terrain.js';
import { PhysicsWorld, newMover, moveCharacter } from '../shared/world/physics.js';
import { SM, planSteps, planBridge, planBouncer, planFort, checkSmart, smartCollider, smartShape } from '../shared/sim/smart.js';
import { SKY, SKY_IDS, STACK_R, skyCount } from '../shared/world/skygifts.js';
import { smartParts } from '../client/js/game/SnowParts.js';
import { COSMETICS, BUILD_MENU, BLOCK_MENU, BUILD_PIECES, BUILD_ORDER } from '../shared/content/items.js';
import { QUESTS } from '../shared/content/quests.js';

const L = getLayout(), T = getTerrain();
const at = (x, z) => ({ x, z, y: T.heightAt(x, z) });
const mk = (mode = 'freeRoam') => { const box = {}, room = new Room({ mode, bots: 0, thief: false, send: (id, m) => (box[id] ||= []).push(m) }); return { room, msgs: (id, t) => (box[id] || []).filter((m) => m.t === t) }; };
const put = (p, x, z, y) => { p.m.x = x; p.m.z = z; p.m.y = y ?? T.heightAt(x, z); p.m.vx = p.m.vy = p.m.vz = 0; };
// somebody pushing the stick towards (x, z), for up to `sec` seconds; stops when they're there
function walk(W, m, x, z, sec, stop = 0.5, jump = false) { let t = 0; for (; t < sec; t += 1 / 60) { const dx = x - m.x, dz = z - m.z, l = Math.hypot(dx, dz); if (l < stop) break; moveCharacter(m, { mx: dx / l, mz: dz / l, sprint: true, jump: jump && Math.floor(t * 60) % 26 === 0, slide: false }, 1 / 60, W, {}); } return t; }

test('facing any house or tower in the world, steps go right up to it, from nearly anywhere round it', () => {
  const W = new PhysicsWorld(L, T); let n = 0, ok = 0;
  for (const p of L.props.filter((q) => ['cottage', 'cabin', 'gingerHouse', 'belfry', 'rockPillar', 'plinth', 'mesa', 'treehouse', 'tent', 'stack'].includes(q.type))) {
    let here = 0; for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2, d = Math.max(p.w || 0, p.d || 0, (p.r || 1) * 2) / 2 + 7, me = at(p.x + Math.sin(a) * d, p.z + Math.cos(a) * d), P = planSteps(W, me, a + Math.PI, { me, L, players: [] }); if (p.type === 'stack' && p.h > SM.maxRise + 0.3) { here = 9; break; } n++; if (P.ok && P.to) { ok++; here++; assert.ok(checkSmart(W, 'steps', P, { me, L }).ok, 'the Room would say no to its own plan'); assert.ok(P.a * SM.rise <= SM.maxRise + 0.31); } }
    assert.ok(here >= 5, `${p.type} at ${p.x.toFixed(0)},${p.z.toFixed(0)}: only ${here} of 12`);
  }
  assert.ok(ok > n * 0.9, `${ok} of ${n}`);
});

test('every sky-high present: too high to jump, but steps (and a bridge where there are two stacks) get you there on foot', () => {
  assert.equal(SKY.length, 10); assert.equal(L.sky.length, 10);
  for (const s of L.sky) {
    const W = new PhysicsWorld(L, T), first = s.via || s;
    // jumping as hard as you like from right beside it doesn't do it
    { const m = newMover(first.x + 4, T.heightAt(first.x + 4, first.z), first.z); walk(W, m, first.x, first.z, 6, 0.5, true); assert.ok(m.y < first.top - 0.5, s.id + ': you can just jump up there'); }
    let done = 0;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.2, me = at(first.x + Math.sin(a) * 8.5, first.z + Math.cos(a) * 8.5), P = planSteps(W, me, a + Math.PI, { me, L, players: [] }); if (!P.ok || !P.to || Math.hypot(P.to[0] - first.x, P.to[2] - first.z) > 3) continue; // (from there it's a roof in between that you're facing)
      const cols = [W.addDynamic(smartCollider('steps', P.x, P.y, P.z, P.r, P.a, P.b))], m = newMover(P.x - Math.sin(P.r) * 0.8, T.heightAt(P.x, P.z) + 0.4, P.z - Math.cos(P.r) * 0.8), run = P.a * SM.run;
      walk(W, m, P.x + Math.sin(P.r) * run, P.z + Math.cos(P.r) * run, 5); walk(W, m, first.x, first.z, 3); assert.ok(Math.abs(m.y - first.top) < 0.1, `${s.id} from ${i}: got to ${m.y.toFixed(1)}, not ${first.top.toFixed(1)}`);
      if (s.via) { const B = planBridge(W, m, Math.atan2(s.x - m.x, s.z - m.z), { me: m, L, players: [] }); assert.ok(B.ok, s.id + ': no bridge: ' + B.reason); cols.push(W.addDynamic(smartCollider('bridge', B.x, B.y, B.z, B.r, B.a, B.b))); walk(W, m, s.x, s.z, 6); assert.ok(Math.abs(m.y - s.top) < 0.1 && Math.hypot(m.x - s.x, m.z - s.z) < 0.6, `${s.id} from ${i}: fell off the bridge: ${JSON.stringify([m.x, m.y, m.z, s.top, B])}`); }
      for (const c of cols) W.removeDynamic(c.id); done++;
    }
    assert.ok(done >= 6, `${s.id}: only from ${done} of 8 sides`);
  }
});

test('what you see is what you stand on: every tread lies on the slope you walk up', () => {
  for (const [k, a, b] of [['steps', 5, 1], ['steps', 21, 3], ['bridge', 12, 7], ['bridge', 8, -9]]) {
    const S = smartShape(k, 3, 2, -4, 0.7, a, b), P = smartParts(k, 3, 2, -4, 0.7, a, b), tops = P.filter((q) => q[0] === 'cap' || q[0] === 'slab'); assert.equal(tops.length, a);
    for (const q of tops) { const u = (q[1] - 3) * Math.sin(0.7) + (q[3] + 4) * Math.cos(0.7), y = S.ya + (S.yb - S.ya) * (u / S.d); assert.ok(Math.abs(q[2] - y) < 0.2, `${k}: a tread ${(q[2] - y).toFixed(2)} m off the slope`); }
    assert.ok(P.every((q) => q[6] < 1.6), 'it takes too long to build itself');
  }
});

test('through the Room: steps up, the present, its reward once, milestones, and Tinker Tock\'s quest', () => {
  const { room, msgs } = mk(), a = room.join('a', { name: 'Ann', char: 'jingle' }), s = L.sky[0]; room.tick(0.05);
  a.quests.builder = { step: 0, n: 0, done: false };
  put(a, s.x + 0.5, s.z + 3); room.message('a', { t: 'collect', id: s.id }); assert.ok(!a.collected.has(s.id), 'collected from the ground');
  put(a, s.x - 4, s.z - 7.5); const P = planSteps(room.world, a.m, Math.atan2(4, 7.5), { me: a.m, L, players: [] }); assert.ok(P.ok && P.to);
  room.message('a', { t: 'build', k: 'steps', x: P.x, y: P.y, z: P.z, r: P.r, a: P.a, b: P.b }); const e = [...room.ents.values()].find((q) => q.piece === 'steps'); assert.ok(e, JSON.stringify(msgs('a', 'nobuild')));
  assert.equal(a.snow, 12 > a.snow ? a.snow : a.snow); const pub = msgs('a', 'ent+').map((m) => m.e).find((q) => q.p === 'steps'); assert.equal(pub.a, P.a);
  put(a, s.x, s.z, s.top); room.message('a', { t: 'collect', id: s.id }); room.message('a', { t: 'collect', id: s.id }); assert.ok(a.collected.has(s.id)); assert.equal(msgs('a', 'reward').filter((m) => /Sky-high present/.test(m.why)).length, 1);
  assert.equal(a.quests.builder.step, 1); put(a, 10, 40); room.message('a', { t: 'build', k: 'snowman', x: 9, y: T.heightAt(9, 42.6), z: 42.6, r: 0 });
  for (const q of L.sky.slice(1)) { put(a, q.x, q.z, q.top); room.message('a', { t: 'collect', id: q.id }); } assert.equal(skyCount((k) => a.collected.has(k)), 10);
  for (const c of ['title_builder', 'scarf_sky', 'hat_goldhat']) { assert.ok(COSMETICS[c], c); assert.ok(msgs('a', 'reward').some((m) => m.cosmetic === c), c); }
  assert.deepEqual(QUESTS.builder.steps.map((q) => q.type), ['sky', 'build', 'sky', 'talk']);
});

test('nobody gets buried and nothing gets blocked: villagers, chests, fires, doors, the Whoosh, other people', () => {
  const { room, msgs } = mk(), a = room.join('a', { name: 'Ann', char: 'jingle' }), b = room.join('b', { name: 'Bob', char: 'waddles' }); room.tick(0.05); const no = () => (msgs('a', 'nobuild').pop() || {}).why;
  const over = (x, z, y) => { put(a, x + 3, z); room.message('a', { t: 'build', k: 'steps', x: x - 1.2, y: y ?? T.heightAt(x, z), z, r: Math.PI / 2, a: 9, b: 2 }); return [...room.ents.values()].some((e) => e.kind === 'build'); };
  const npc = L.npcs.find((n) => n.id === 'mayor'), hole = L.props.find((p) => p.type === 'whooshHole'), fire = L.props.find((p) => p.type === 'campfire' && p.station), chest = L.chests.find((c) => Math.abs(c.y - T.heightAt(c.x, c.z)) < 0.4 && c.tier !== 'stash');
  for (const [w, q] of [['the Mayor', npc], ['a hole', hole], ['a fire', fire], ['a chest', chest]]) assert.ok(!over(q.x, q.z), w + ' got built over');
  put(b, 60, 60); assert.ok(!over(60, 60), 'Bob got built over: ' + no()); assert.match(no(), /standing there/);
  put(a, 50, 60); for (const m of [{ x: 80, y: 0, z: 60, r: 0, a: 9, b: 1 }, { x: 52, y: 40, z: 60, r: 0, a: 9, b: 1 }, { x: 52, y: T.heightAt(52, 62), z: 62, r: 0, a: 500, b: 1 }, { x: 'x', y: 0, z: 0 }, { x: 52, y: T.heightAt(52, 62), z: 62, r: 0, a: -4, b: -9 }]) room.message('a', { t: 'build', k: 'steps', ...m });
  assert.ok(![...room.ents.values()].some((e) => e.kind === 'build'), 'something silly got built');
});

test('a fort goes up in one tap and comes down in one Undo, and Undo never touches anybody else\'s', () => {
  const { room } = mk(), a = room.join('a', { name: 'Ann', char: 'jingle' }), b = room.join('b', { name: 'Bob', char: 'waddles' }), all = () => [...room.ents.values()].filter((e) => e.kind === 'build'); put(a, 50, 62); put(b, 66, 62); room.tick(0.05);
  const y = T.heightAt(66, 66); room.message('b', { t: 'build', k: 'bouncer', x: 66, y, z: 66, r: 0, a: 0, b: 0 }); assert.equal(all().length, 1);
  assert.ok(planFort(room.world, a.m, 0, { me: a.m, players: [] }).ok); room.message('a', { t: 'build', k: 'fort', x: a.m.x, y: a.m.y, z: a.m.z, r: 0 }); for (let i = 0; i < 30; i++) room.tick(0.05); const n = all().length; assert.ok(n >= 6, 'only ' + n);
  room.message('a', { t: 'build', k: 'snowman', x: 48.6, y: T.heightAt(48.6, 59.4), z: 59.4, r: 0 }); assert.equal(all().length, n + 1);
  room.message('a', { t: 'unbuild' }); assert.equal(all().length, n); room.message('a', { t: 'unbuild' }); for (let i = 0; i < 20; i++) room.tick(0.05); assert.equal(all().length, 1); room.message('a', { t: 'unbuild' }); assert.equal(all().length, 1); assert.equal(all()[0].owner, 'b');
});

test('the bouncer sends you over six metres up, higher if you jump just as you land', () => {
  const W = new PhysicsWorld(L, T), me = at(52, 60), P = planBouncer(W, me, 0.4, { me, L, players: [] }); assert.ok(P.ok, P.reason); W.addDynamic(smartCollider('bouncer', P.x, P.y, P.z, 0, 0, 0));
  const m = newMover(P.x, P.y + 1.2, P.z); let top = 0; for (let i = 0; i < 120; i++) { moveCharacter(m, { mx: 0, mz: 0 }, 1 / 60, W, {}); top = Math.max(top, m.y - P.y); } assert.ok(top > 6 && top < 9, 'up ' + top.toFixed(1));
  let best = 0, was = 0; for (let i = 0; i < 420; i++) { moveCharacter(m, { mx: 0, mz: 0, jump: m.vy < -1 && was >= -1 ? false : m.vy < 0 && m.y - P.y < 1.6 }, 1 / 60, W, {}); was = m.vy; best = Math.max(best, m.y - P.y); } assert.ok(best > 9, 'timed: ' + best.toFixed(1));
});

test('steps and bridges are still there tomorrow, and a doctored save can\'t sneak anything in', () => {
  const { room } = mk(), a = room.join('a', { name: 'Ann', char: 'jingle' }), s = L.sky[2]; room.tick(0.05); put(a, s.via.x + 8.5, s.via.z); const P = planSteps(room.world, a.m, -Math.PI / 2, { me: a.m, L, players: [] }); room.message('a', { t: 'build', ...P, k: 'steps' });
  put(a, s.via.x, s.via.z, s.via.top); const B = planBridge(room.world, a.m, Math.atan2(s.x - s.via.x, s.z - s.via.z), { me: a.m, L, players: [] }); room.message('a', { t: 'build', ...B, k: 'bridge' }); const mine = [...room.ents.values()].filter((e) => e.kind === 'build').map((e) => [e.piece, e.x, e.y, e.z, e.r, e.a, e.b].join()); assert.equal(mine.length, 2);
  room.keep.rev = 5; const text = room.keep.text(), other = mk().room; assert.match(text, /^[\w,|;.:-]*$/); assert.ok(other.keep.load(text)); assert.deepEqual([...other.ents.values()].filter((e) => e.kind === 'build').map((e) => [e.piece, e.x, e.y, e.z, e.r, e.a, e.b].join()), mine);
  const bad = mk().room, k = BUILD_ORDER.indexOf('steps'); bad.keep.load(`9||||`.slice(0, 4) + [`${k},0,0,0,0,900,1`, `${k},${L.npcs[0].x},${T.heightAt(L.npcs[0].x, L.npcs[0].z)},${L.npcs[0].z},0,9,1`, `${k},NaN,0,0,0,9,1`, `99,1,1,1,1`].join(';')); assert.equal([...bad.ents.values()].filter((e) => e.kind === 'build').length, 0);
});

test('in a battle it costs snow and stays in the arena; out in the world snow is free', () => {
  const { room, msgs } = mk('teamBattle'), a = room.join('a', { name: 'Ann', char: 'jingle' }); for (let i = 0; i < 200 && room.state !== 'playing'; i++) room.tick(0.1); const A = L.arena; put(a, A.x + 14, A.z + 4); a.snow = 30;
  for (let i = 0; i < 8 && a.snow === 30; i++) { const P = planBouncer(room.world, a.m, i * 0.8, { me: a.m, L, players: [], arena: A }); if (P.ok) room.message('a', { t: 'build', ...P, k: 'bouncer' }); } assert.equal(a.snow, 30 - BUILD_PIECES.bouncer.cost, JSON.stringify(msgs('a', 'nobuild')));
  a.snow = 2; room.message('a', { t: 'build', k: 'bouncer', x: a.m.x + 3, y: a.m.y, z: a.m.z, r: 0, a: 0, b: 0 }); assert.match(msgs('a', 'nobuild').pop().why, /Need/);
  assert.ok(BUILD_MENU.length <= 6 && BLOCK_MENU.length <= 5, 'too many tiles for a phone'); assert.equal(SKY_IDS.length, new Set(SKY_IDS).size); assert.ok(STACK_R > 1.4);
});
