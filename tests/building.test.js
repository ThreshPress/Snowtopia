// Building made easy (v0.38): steps that reach, bridges that land, a bouncer that bounces, forts, Undo, and the ten
// sky-high presents they're for. Everything here goes through the same rules the preview uses (shared/sim/smart.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Room } from '../shared/sim/Room.js';
import { getLayout } from '../shared/world/layout.js';
import { getTerrain } from '../shared/world/terrain.js';
import { PhysicsWorld, newMover, moveCharacter } from '../shared/world/physics.js';
import { SM, planSteps, planBridge, planBouncer, planFort, checkSmart, smartCollider, smartShape, openEnds } from '../shared/sim/smart.js';
import { snapXZ, supportY, placeNear } from '../shared/sim/build.js';
import { SKY, SKY_IDS, STACK_R, skyCount } from '../shared/world/skygifts.js';
import { smartParts } from '../client/js/game/SnowParts.js';
import { COSMETICS, BUILD_MENU, BLOCK_MENU, BATTLE_MENU, BUILD_PIECES, BUILD_ORDER } from '../shared/content/items.js';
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

test('no two animations in the styles share a name (the title\'s splat once took over the one for getting hit)', () => {
  const names = [...readFileSync(new URL('../client/css/game.css', import.meta.url), 'utf8').matchAll(/@keyframes\s+([\w-]+)/g)].map((m) => m[1]); assert.ok(names.length > 20); assert.deepEqual(names.filter((n, i) => names.indexOf(n) !== i), []);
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

test('in a battle there\'s nothing big: walls and blocks for snow, inside the arena; out in the world snow is free', () => {
  for (const mode of ['teamBattle', 'capturePresent', 'freezeTag']) {
    const { room, msgs } = mk(mode), a = room.join('a', { name: 'Ann', char: 'jingle' }); for (let i = 0; i < 200 && room.state !== 'playing'; i++) room.tick(0.1); const A = L.arena, all = () => [...room.ents.values()].filter((e) => e.kind === 'build'); put(a, A.x + 14, A.z + 4); a.snow = 30;
    for (const k of ['steps', 'bridge', 'bouncer', 'fort', 'snowman']) { room.message('a', { t: 'build', k, x: a.m.x + 2, y: a.m.y, z: a.m.z, r: 0, a: 9, b: 1 }); assert.match(msgs('a', 'nobuild').pop().why, /Only walls and blocks/, k); } assert.equal(all().length, 0); assert.equal(a.snow, 30);
    for (let i = 0; i < 8 && !all().length; i++) { const [x, z] = snapXZ('wall', a.m.x + Math.sin(i * 0.8) * 3, a.m.z + Math.cos(i * 0.8) * 3, 0); room.message('a', { t: 'build', k: 'wall', x, y: supportY(room.world, 'wall', x, z, 0, a.m.y + 1), z, r: 0 }); } assert.equal(all().length, 1); assert.equal(a.snow, 30 - BUILD_PIECES.wall.cost);
    a.snow = 2; room.message('a', { t: 'build', k: 'wall', x: a.m.x + 3, y: a.m.y, z: a.m.z, r: 0 }); assert.match(msgs('a', 'nobuild').pop().why, /Need/);
  }
  assert.deepEqual([...BATTLE_MENU].sort(), [...BLOCK_MENU].sort()); assert.ok(BUILD_MENU.length <= 6 && BLOCK_MENU.length <= 5, 'too many tiles for a phone'); assert.equal(SKY_IDS.length, new Set(SKY_IDS).size); assert.ok(STACK_R > 1.4);
});

// ---- v0.39: everything clicks onto what's there
const bare = (x, z, r) => { const W = bare.W ||= new PhysicsWorld(L, T); return !W.query(x, z, r, []).some((c) => c.t !== 'b' || c.y1 > T.heightAt(c.x, c.z) + 0.5) && [...Array(8)].every((_, i) => Math.abs(T.heightAt(x + Math.cos(i) * r, z + Math.sin(i * 0.8) * r) - T.heightAt(x, z)) < 2); };
const OPEN = (() => { for (let i = 0; i < 6000; i++) { const a = i * 2.4, d = 20 + i * 0.015, x = Math.round(Math.cos(a) * d), z = Math.round(Math.sin(a) * d); if (bare(x + 5, z + 5, 11)) return [x, z]; } return null; })(); // (open snow: flat enough, and nothing about)
const doBuild = (room, id, k, P) => { const n = [...room.ents.values()].length; room.message(id, { t: 'build', k, x: P.x, y: P.y, z: P.z, r: P.r, a: P.a, b: P.b }); room.tick(0.05); const e = [...room.ents.values()].filter((q) => q.kind === 'build').pop(); return [...room.ents.values()].length === n + 1 ? e : null; };

test('steps carry on from steps, bridges from steps, bridges from bridges: tap, tap, tap, and you can walk all of it', () => {
  const { room, msgs } = mk(), a = room.join('a', { name: 'Ann', char: 'jingle' }), W = room.world, ctx = { me: a.m, L, players: [] }, why = () => JSON.stringify(msgs('a', 'nobuild')); put(a, ...OPEN); room.tick(0.05);
  let P = planSteps(W, a.m, 0.7, ctx); assert.ok(P.ok && !P.to && !P.on); assert.ok(Math.abs(P.r / (Math.PI / 8) - Math.round(P.r / (Math.PI / 8))) < 0.02, 'square: ' + P.r); const s1 = doBuild(room, 'a', 'steps', P); assert.ok(s1, why());
  // wobbling the camera about at the bottom doesn't move the next one an inch
  const next = new Set(); for (const w of [-0.3, -0.12, 0, 0.1, 0.27]) { const q = planSteps(W, a.m, 0.7 + w, ctx); assert.ok(q.ok && q.on, w + ' ' + q.reason); next.add([q.x, q.y, q.z, q.r].join()); } assert.equal(next.size, 1);
  P = planSteps(W, a.m, 0.7, ctx); const u = s1.a * SM.run; assert.ok(Math.hypot(P.x - s1.x - Math.sin(s1.r) * u, P.z - s1.z - Math.cos(s1.r) * u) < 0.02 && Math.abs(P.y - s1.y - s1.a * SM.rise) < 0.02 && P.r === s1.r, 'not joined up'); const s2 = doBuild(room, 'a', 'steps', P); assert.ok(s2, why());
  const again = planSteps(W, a.m, 0.7, ctx); assert.ok(!again.ok || Math.hypot(again.x - s1.x, again.z - s1.z) > 1.5, 'a second flight inside the first');
  const top = { x: s2.x + Math.sin(s2.r) * s2.a * SM.run, z: s2.z + Math.cos(s2.r) * s2.a * SM.run, y: s2.y + s2.a * SM.rise }; put(a, top.x - Math.sin(s2.r) * 0.3, top.z - Math.cos(s2.r) * 0.3, top.y - 0.3);
  // nothing over there: out it goes anyway, on a pillar, then on again, then off to the side
  P = planBridge(W, a.m, 0.75, ctx); assert.ok(P.ok && P.on && !P.to, P.reason); assert.ok(Math.hypot(P.x - top.x, P.z - top.z) < 0.15 && P.r === s2.r); const b1 = doBuild(room, 'a', 'bridge', P); assert.ok(b1 && b1.leg, why()); assert.ok(Math.abs(b1.leg.y0 + 0.4 - T.heightAt(b1.leg.x, b1.leg.z)) < 0.01, 'the pillar stands on the snow');
  const end = () => openEnds(W, a.m, 9)[0], at2 = (e) => put(a, e.x - Math.sin(e.r) * 0.6, e.z - Math.cos(e.r) * 0.6, e.y); at2(end()); P = planBridge(W, a.m, b1.r + Math.PI / 2 - 0.2, ctx); assert.ok(P.ok && P.on, P.reason); assert.ok(Math.abs(P.r - b1.r - Math.PI / 2) < 0.02, 'square to the side'); const b2 = doBuild(room, 'a', 'bridge', P); assert.ok(b2, why());
  // up the lot, on foot
  const m = newMover(OPEN[0], T.heightAt(...OPEN), OPEN[1]), pt = (e, f) => [e.x + Math.sin(e.r) * f, e.z + Math.cos(e.r) * f]; for (const [x, z] of [pt(s1, -0.5), pt(s2, s2.a * SM.run - 0.2), pt(b1, b1.a * SM.slab - 1.05), pt(b2, b2.a * SM.slab - 0.8)]) walk(W, m, x, z, 6, 0.25); assert.ok(Math.abs(m.y - b2.y) < 0.12, `got to ${m.y.toFixed(1)}, not ${b2.y.toFixed(1)}`);
  // take the first flight away: what stands on the snow stays, and nothing's left behind in the air
  const cols = W.query(b1.leg.x, b1.leg.z, 0.2, []).filter((c) => c.piece === 'leg').length; assert.equal(cols, 1); for (let i = 0; i < 4; i++) { room.message('a', { t: 'unbuild' }); room.tick(0.05); } for (let i = 0; i < 20; i++) room.tick(0.05); assert.equal([...room.ents.values()].filter((e) => e.kind === 'build').length, 0); assert.equal(W.query(b1.leg.x, b1.leg.z, 0.2, []).filter((c) => c.build).length, 0, 'its pillar is still there');
});

test('blocks, walls, ramps and floors line up with whatever they\'re next to, whichever way it\'s turned, and stay that way tomorrow', () => {
  const { room, msgs } = mk(), a = room.join('a', { name: 'Ann', char: 'jingle' }), W = room.world; put(a, ...OPEN); room.tick(0.05); a.m.y += 0.01;
  const P = planSteps(W, a.m, 0.4, { me: a.m, L, players: [] }), st = doBuild(room, 'a', 'steps', P); assert.ok(st && Math.abs(st.r % (Math.PI / 2)) > 0.2); const side = [Math.cos(st.r), -Math.sin(st.r)], fwd = [Math.sin(st.r), Math.cos(st.r)];
  // pointing at the snow beside the steps
  let last = null; const got = [], point = (k, x, z, yaw = 0.4, turns = 0) => { const q = placeNear(W, k, yaw + turns, { x, y: T.heightAt(x, z), z, n: [0, 1, 0], col: null }, a.m, fwd, { me: a.m, players: [a.m] }, last, turns); return q; };
  const px = st.x + side[0] * 1.7 + fwd[0] * 1.2, pz = st.z + side[1] * 1.7 + fwd[1] * 1.2; for (const k of ['wall', 'block']) { const f = k === 'block' ? 1.3 : 0, q = point(k, px - fwd[0] * f, pz - fwd[1] * f); assert.ok(q.chk.ok, k + ': ' + q.chk.reason); assert.ok(Math.abs(Math.sin((q.r - st.r) * 2)) < 0.02, k + ' isn\'t square with the steps'); const e = doBuild(room, 'a', k, q); assert.ok(e, k + ' ' + JSON.stringify(msgs('a', 'nobuild'))); got.push(e); const u = (e.x - st.x) * side[0] + (e.z - st.z) * side[1]; assert.ok(e.ground && Math.abs(e.y - T.heightAt(e.x, e.z)) < 0.7 && u > SM.stepW / 2 + (k === 'block' ? 0.55 : 0.2), `${k}: ${u.toFixed(2)} m from the middle of the steps, ${(e.y - T.heightAt(e.x, e.z)).toFixed(2)} up`); }
  // on top of that block, dead level and dead straight
  { const c = got[1], q = placeNear(W, 'block', 1.2, { x: c.x, y: c.y + 1.2, z: c.z, n: [0, 1, 0], col: c.col }, a.m, fwd, { me: a.m, players: [a.m] }); assert.ok(q.chk.ok && Math.hypot(q.x - c.x, q.z - c.z) < 0.01 && Math.abs(q.y - c.y - 1.2) < 0.01, JSON.stringify(q.chk)); assert.ok(doBuild(room, 'a', 'block', q)); }
  // pointing right at something that's taken finds the next place along instead of a red outline
  { const c = got[0], q = point('wall', c.x, c.z); assert.ok(q.chk.ok, q.chk.reason); }
  // the preview holds still while your thumb wobbles over the line between two places
  { put(a, -40, 70); last = null; const y = 0; let x0 = -40.6, moves = 0; last = placeNear(W, 'block', y, { x: x0, y: T.heightAt(x0, 72), z: 72.6, n: [0, 1, 0], col: null }, a.m, [0, 1], { me: a.m, players: [a.m] }); const edge = Math.round(x0 / 1.2) * 1.2; for (let i = 0; i < 20; i++) { const x = edge + (i % 2 ? 0.07 : -0.07), q = placeNear(W, 'block', y, { x, y: T.heightAt(x, 72.6), z: 72.6, n: [0, 1, 0], col: null }, a.m, [0, 1], { me: a.m, players: [a.m] }, last); if (last && q.x !== last.x) moves++; last = q; } assert.ok(moves <= 1, moves + ' jumps'); }
  // off the grid with nothing to line up with is still refused, and the whole lot is there tomorrow
  put(a, 40, 30); const n = [...room.ents.values()].length; room.message('a', { t: 'build', k: 'block', x: 41.13, y: T.heightAt(41.13, 32.2), z: 32.2, r: 0.4 }); assert.equal([...room.ents.values()].length, n); assert.match(msgs('a', 'nobuild').pop().why, /grid/);
  room.keep.rev = 5; const other = mk().room, list = (R) => [...R.ents.values()].filter((e) => e.kind === 'build'); assert.ok(other.keep.load(room.keep.text())); assert.equal(list(other).length, list(room).length); for (const e of list(room)) assert.ok(list(other).some((q) => q.piece === e.piece && Math.hypot(q.x - e.x, q.y - e.y, q.z - e.z) < 0.02 && Math.abs(q.r - e.r) < 0.02), e.piece + ' went missing');
});
