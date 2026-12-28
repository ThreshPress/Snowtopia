// Aurora Lake, the Falls and Skyglass (v0.49): every way up climbed with the real movement code, the ice chimes, the
// icicles, the glass fish, and the new ground.
import test from 'node:test';
import assert from 'node:assert/strict';
import { climber } from '../tools/climber.mjs';
import { loose } from '../tools/loose.mjs';
import { Room } from '../shared/sim/Room.js';
import { getLayout } from '../shared/world/layout.js';
import { getTerrain } from '../shared/world/terrain.js';
import { circle } from '../shared/world/colliders.js';
import { CHARACTERS, PLAYABLE } from '../shared/content/characters.js';
import { COSMETICS } from '../shared/content/items.js';
import { QUESTS } from '../shared/content/quests.js';
import { LAKE, lakeDist, shorePt, TOP_Y, FLOOR_Y, CLIFF, SHELVES, NOOK, CAVE, TRAIL, NEST, BROW, ICICLES, ICICLE, CHIMES, TUNES, SINGER, CHIME, FISH_IDS, FISH_MILESTONES, SEEN, SUNG, TARN, OUTLET, FALLS, behindFalls, onTopland, onTarn, tarnDist, trailDist } from '../shared/world/aurora.js';
import { icicleCol } from '../shared/sim/Falls.js';
import { withQuality, GB } from '../client/js/engine/geometry.js';
import * as M from '../client/js/assets/procedural/aurora.js';

const L = getLayout(), T = getTerrain(), S = Object.fromEntries(SHELVES.map((s) => [s.id, { x: s.x, z: s.z, y: s.y, r: 0.8, n: s.id }]));
const weakest = Math.min(...PLAYABLE.map((c) => CHARACTERS[c].stats.jump)), fish = L.collectibles.filter((c) => c.kind === 'fish').map((c) => ({ ...c, y: c.y - 1 })) /* (they float a metre up) */, F = (id) => fish.find((f) => f.id === id);
const all = (C, list) => { for (const q of list) if (!C.go({ r: 0.9, ...q }, 14)) assert.fail(`stuck on the way to ${q.n || [q.x, q.y, q.z]}: at ${[C.s.x, C.s.y, C.s.z].map((v) => v.toFixed(1))}`); };
const mk = (o = {}) => { const inbox = [], room = new Room({ mode: 'freeRoam', bots: 0, thief: false, send: (to, m) => inbox.push({ to, m }), ...o }); return { room, inbox, msgs: (id, t) => inbox.filter((x) => x.to === id && x.m.t === t).map((x) => x.m) }; };
const put = (p, x, z, y) => { p.m.x = x; p.m.z = z; p.m.y = y ?? T.heightAt(x, z); p.m.vx = p.m.vy = p.m.vz = 0; };
const sheet = (g) => g.p || g.pos || (g.data && g.data.p) || (g.attribs && g.attribs.p);
const ticks = (room, s, dt = 0.05) => { for (let i = 0; i < s / dt; i++) room.tick(dt); };

test('the bigger lake: one shore all the way round, flat ice inside it, and the village end is where it was', () => {
  for (let k = 0; k < 120; k++) { const a = k / 120 * Math.PI * 2, [x, z] = shorePt(a, 1); assert.ok(Math.abs(lakeDist(x, z) - 1) < 0.01); for (let f = 0.1; f < 0.94; f += 0.1) { const px = LAKE.x + (x - LAKE.x) * f, pz = LAKE.z + (z - LAKE.z) * f; assert.ok(lakeDist(px, pz) < 1, 'the shore can be seen from the middle'); } }
  assert.ok(shorePt(Math.PI / 2, 1)[1] > 70, 'a wide bay to the south'); assert.ok(Math.abs(shorePt(Math.PI, 1)[0] - 50) < 1, 'the village shore hasn\'t moved');
  assert.equal(T.surfaceAt(94, 57), 'ice'); assert.equal(T.surfaceAt(94, 85), 'snow'); assert.equal(T.zoneAt(94, 57).id, 'gardens');
});

test('up the cliff by the shelves, up the falls\' own way to the nook, in behind them, and round by the trail: whoever jumps least, and whoever jumps most', () => {
  for (const jump of [weakest, 1, 1.28]) {
    const C = climber({ jump, speed: Math.min(1, jump) });
    C.at(116, -0.9, 48); all(C, [S.a1, S.a2, S.a3, S.a4, F('gf2'), S.a5, S.a6, S.a7, { x: 126, z: 76, y: TOP_Y, n: 'the top' }, { x: 135, z: 60, y: TOP_Y }, F('gf4')]);
    C.at(116, -0.9, 48); all(C, [S.a1, S.a2, S.n1, S.n2, { x: 121.3, z: 42.2, y: NOOK.y, r: 0.6, n: 'the nook' }, { x: 121.3, z: 38.5, y: NOOK.y }]);
    C.at(116, -0.9, 48); all(C, [{ x: 121.2, z: 46.8, y: FLOOR_Y }, { x: 121.2, z: 43, y: FLOOR_Y, r: 0.6 }, { ...F('gf1'), n: 'the fish behind the falls' }, { x: 121.3, z: 39.3, y: FLOOR_Y, r: 0.6 }, { x: 124.6, z: 39.3, y: FLOOR_Y, r: 0.6, n: 'the room' }, { x: 129.5, z: 42.5, y: FLOOR_Y }]);
    C.at(125, -0.9, 2); all(C, [...TRAIL.map(([x, z, y]) => ({ x, z, y, r: 1.2, n: 'the trail' })), { x: 135, z: 45, y: TOP_Y }, { x: 121.5, z: 39.2, y: TOP_Y, n: 'the lip' }, { ...F('gf7'), r: 1 }]);
    for (const q of ICICLES) C.W.insert(circle(q.x, q.z, q.r, TOP_Y - 1, q.y));
    C.at(139, TOP_Y, 44); all(C, [...ICICLES.map((q, i) => ({ ...q, r: 0.8, n: 'icicle ' + i })), { x: 143.5, z: 60.5, y: NEST.y, n: 'the nest' }, F('gf5'), { x: 146, z: 56.4, y: BROW.y1, n: 'the brow' }, F('gf8')]);
  }
});

test('the secret things are secret: the cliff can\'t be run up, and the ledge over Skyglass wants its icicles', () => {
  const C = climber({ jump: 1.28 });
  for (const [z, x] of [[52, 114], [60, 114], [68, 115], [77, 118]]) { C.at(x, T.heightAt(x, z), z); let top = -9; for (let i = 0; i < 900; i++) { C.step({ mx: 1, mz: Math.sin(i / 80) * 0.25, sprint: true, jump: i % 21 === 0 }); if (Math.abs(C.s.z - z) > 5) break; if (C.s.grounded && !SHELVES.some((s) => Math.hypot(s.x - C.s.x, s.z - C.s.z) < s.r + 0.6)) top = Math.max(top, C.s.y); } assert.ok(top < 4, `z ${z}: somebody ran up ${top.toFixed(1)} m of cliff`); }
  // (nothing standing under the brow: you can't get up there, whatever you try)
  C.at(139, TOP_Y, 50); let top = 0; for (let i = 0; i < 2400; i++) { C.step({ mx: 1, mz: Math.sin(i / 90), sprint: true, jump: i % 19 === 0 }); if (C.s.grounded) top = Math.max(top, C.s.y); } assert.ok(top < 15.5, 'up to ' + top.toFixed(1) + ' without the icicles');
  for (const c of [F('gf5'), F('gf8')]) assert.ok(c.y > 18);
});

test('two layers in one place: the ice up top holds you, there\'s a room underneath, and nothing leaks through', () => {
  const W = climber().W; for (let x = OUTLET.x1; x < 142; x += 1.5) for (let z = 36; z < 78; z += 1.5) if (tarnDist(x, z) < 0.9) { const g = W.groundAt(x, z, TOP_Y + 1, 0.3); assert.ok(Math.abs(g.y - TOP_Y) < 0.15, `a hole in Skyglass at ${x},${z}: ${g.y}`); assert.equal(T.surfaceAt(x, z, TOP_Y), 'ice'); }
  for (let x = CAVE.x0 + 0.6; x < CAVE.x1 - 0.4; x += 1) for (let z = CAVE.z0 + 0.8; z < CAVE.z1 - 0.6; z += 1) { const g = W.groundAt(x, z, FLOOR_Y + 1.2, 0.3); assert.ok(Math.abs(g.y - FLOOR_Y) < 0.25 || g.y > FLOOR_Y, `no floor at ${x},${z}`); assert.ok(behindFalls(x, FLOOR_Y, z)); assert.equal(T.surfaceAt(x, z, FLOOR_Y), 'snow'); }
  assert.ok(!behindFalls(130, TOP_Y, 40)); assert.ok(onTopland(135, 57) && onTarn(TARN.x, TARN.z)); assert.equal(T.zoneAt(TARN.x, TARN.z, TOP_Y).id, 'skyglass'); assert.notEqual((T.zoneAt(128, 40, FLOOR_Y) || {}).id, 'skyglass', 'the room underneath isn\'t Skyglass');
  // and it stays a sled run, not a cliff: nowhere on the trail steeper than you can slide
  for (let i = 0; i < TRAIL.length - 1; i++) { const a = TRAIL[i], b = TRAIL[i + 1]; assert.ok((b[2] - a[2]) / Math.hypot(b[0] - a[0], b[1] - a[1]) < 0.62); } assert.ok(trailDist(TRAIL[1][0], TRAIL[1][1]) < 0.01); assert.ok(FALLS.x1 < CLIFF[4].a[0]);
});

test('the falls sing and you answer with snowballs: three goes, the back wall opens for whoever\'s in there, and a wrong note costs nothing', () => {
  const { room, msgs, inbox } = mk(), a = room.join('a', { name: 'Ann', char: 'jingle' }), b = room.join('b', { name: 'Ben', char: 'jingle' }); room.tick(0.05);
  put(b, 0, 10); put(a, 0, 10); room.message('a', { t: 'au', a: 'sing' }); room.tick(0.05); assert.equal(msgs('a', 'au').length, 0, 'not from the village');
  const stand = () => put(a, SINGER.x + 1.2, SINGER.z, FLOOR_Y); stand(); room.message('a', { t: 'au', a: 'sing' }); assert.equal(msgs('a', 'au').pop().k, 'sing');
  // a snowball at a chime, as the Room flies it
  const hit = (i) => { const c = CHIMES[i]; room.balls.push({ key: 'a:' + Math.random(), owner: 'a', team: a.team, w: 'snowball', x: c.x - 1.5, y: c.top - c.len + 0.3, z: c.z, vx: 24, vy: 0, vz: 0, r: 0.16, g: 0.1, bounce: 0, dmg: 1, splash: 0, knock: 0, age: 0 }); ticks(room, 0.4); };
  const wait = (n) => ticks(room, CHIME.sent + n * CHIME.gap + 0.1);
  wait(TUNES[0].length); hit(TUNES[0][0]); assert.equal(msgs('a', 'au').filter((m) => m.k === 'ring').pop().ok, 1); hit(0); assert.equal(msgs('a', 'au').filter((m) => m.k === 'ring').pop().ok, -1, 'that wasn\'t it');
  ticks(room, 2); assert.equal(room.falls.song.r, 0, 'the same bit again'); assert.equal(msgs('a', 'au').filter((m) => m.k === 'sing').length, 2, 'it sings again by itself');
  for (let r = 0; r < TUNES.length; r++) { stand(); wait(TUNES[r].length); for (const i of TUNES[r]) hit(i); ticks(room, 1.7); }
  ticks(room, 1); assert.ok(a.collected.has(SUNG)); assert.ok(!b.collected.has(SUNG), 'you have to be there'); assert.ok(inbox.some((x) => x.to === 'a' && x.m.t === 'au' && x.m.k === 'open')); assert.ok(msgs('a', 'reward').some((m) => /tune/.test(m.why || '')));
  assert.equal(room.falls.song.k, 'idle'); for (const T2 of TUNES.slice(1)) assert.ok(TUNES[TUNES.indexOf(T2) - 1].every((n, i) => n === T2[i]), 'the same tune, a little longer');
  // left alone in the middle of it, it forgets about it kindly
  stand(); room.message('a', { t: 'au', a: 'sing' }); ticks(room, CHIME.wait + 6); assert.equal(room.falls.song.k, 'idle');
});

test('a snowball brings an icicle down, it stands there to be climbed, and it grows back when nobody\'s about', () => {
  const { room, msgs } = mk(), a = room.join('a', { name: 'Ann', char: 'jingle' }); room.tick(0.05); put(a, 136, 47, TOP_Y); a.invuln = 0;
  const q = ICICLES[1], n0 = room.world.query(q.x, q.z, 0.5, []).length; room.balls.push({ key: 'a:1', owner: 'a', team: a.team, w: 'snowball', x: q.x - 2.5, y: BROW.y0 - 1.5, z: q.z, vx: 22, vy: 0, vz: 0, r: 0.16, g: 0.1, bounce: 0, dmg: 1, splash: 0, knock: 0, age: 0 });
  ticks(room, 0.3); assert.deepEqual(msgs('a', 'au').filter((m) => m.k === 'drop').map((m) => m.i), [1]); ticks(room, ICICLE.fall + 0.2); assert.equal(room.world.query(q.x, q.z, 0.5, []).length, n0 + 1); assert.ok(Math.abs(room.world.groundAt(q.x, q.z, 18, 0.2).y - q.y) < 0.02, 'something to stand on');
  assert.deepEqual(room.falls.pub().ic, [0, 1, 0, 0], 'and somebody who\'s just arrived is told'); ticks(room, ICICLE.back + 2, 0.1); assert.equal(room.falls.pub().ic[1], 1, 'not while you\'re there'); put(a, 0, 10); ticks(room, 2); assert.equal(room.falls.pub().ic[1], 0); assert.equal(room.world.query(q.x, q.z, 0.5, []).length, n0);
  const c = icicleCol(2); assert.equal(c.y1, ICICLES[2].y);
});

test('eight glass fish: all of them somewhere, none of them inside anything, and three things to wear for finding them', () => {
  assert.deepEqual(fish.map((f) => f.id).sort(), [...FISH_IDS].sort()); const W = climber().W;
  for (const f of fish) { const g = W.groundAt(f.x, f.z, f.y + 1.0, 0.3); assert.ok(Math.abs(g.y - f.y) < 0.75, `${f.id} at ${f.y.toFixed(1)}, but there's ${g.y.toFixed(1)} under it`); assert.ok(f.at.length > 8); }
  const { room, msgs } = mk(), a = room.join('a', { name: 'Ann', char: 'jingle' }); room.tick(0.05); fish.forEach((f) => { put(a, f.x, f.z, f.y); room.message('a', { t: 'collect', id: f.id }); ticks(room, 0.2); });
  assert.ok(FISH_IDS.every((id) => a.collected.has(id))); const got = msgs('a', 'reward').map((m) => m.cosmetic).filter(Boolean); for (const k in FISH_MILESTONES) { assert.ok(got.includes(FISH_MILESTONES[k].cosmetic)); const c = COSMETICS[FISH_MILESTONES[k].cosmetic]; assert.ok(c && !c.price && !c.pack, 'found, never sold'); }
  const n = msgs('a', 'reward').length; room.message('a', { t: 'collect', id: 'gf4' }); ticks(room, 0.3); assert.equal(msgs('a', 'reward').length, n, 'only once each');
});

test('Old Floe\'s quest goes all the way through', () => {
  const Q = QUESTS.skyglass, { room } = mk(), a = room.join('a', { name: 'Ann', char: 'jingle' }); room.tick(0.05); assert.equal(Q.giver, 'fisher'); assert.deepEqual(Q.steps.map((s) => s.t || s.type).slice(0, 3), ['skyglass', 'chimes', 'hockey']);
  put(a, 135, 45, TOP_Y); ticks(room, 1); assert.ok(a.collected.has(SEEN));
  for (const ch of ['c_chimes', 'c_curtain', 'c_nest']) { const c = L.chests.find((q) => q.id === ch); assert.ok(c, ch); }
});

test('the ice, the rock and the fish are all real shapes, near and far, and the glass fish is in one piece', () => {
  const ok = (n, p, least = 60) => { assert.ok(p && p.length > least, n + ' is empty'); assert.ok([...p].every(Number.isFinite), n + ' has a corner that isn\'t a number'); };
  for (const fine of [1, 0]) withQuality({ bevel: fine }, () => { for (const n of ['rockFace', 'lid']) { const g = new GB(); M[n](g, fine); ok(n, g.p); } ok('falls', sheet(M.falls(fine))); });
  { const g = new GB(), bed = new GB(); M.skyglass(g, bed); ok('skyglass', g.p); ok('its bed', bed.p); } ok('the room', sheet(M.room())); ok('a chime', sheet(M.chimeGeo(CHIMES[0]))); ok('the stone', sheet(M.singerGeo())); ok('the door', sheet(M.doorGeo())); ICICLES.forEach((q, i) => ok('an icicle', sheet(M.icicleGeo(q, i))));
  assert.deepEqual(loose(M.glassFish(GB), {}).map((f) => `${f.at.map((v) => v.toFixed(2))} gap ${f.gap.toFixed(2)} ${f.col}`), [], 'the glass fish'); assert.deepEqual(loose(M.bigFish(GB), {}).map((f) => `${f.at.map((v) => v.toFixed(2))} gap ${f.gap.toFixed(2)} ${f.col}`), [], 'the great big one');
});
