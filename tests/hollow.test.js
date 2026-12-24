// Chapter 2 (v0.24): Big Bjorn's lumber camp and Thunderpaw's Hollow (npm test).
import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../shared/sim/Room.js';
import { getTerrain } from '../shared/world/terrain.js';
import { getLayout } from '../shared/world/layout.js';
import { PhysicsWorld, newMover, moveCharacter } from '../shared/world/physics.js';
import { DELVES, POCKET_Y, delveAt, dw, roomOf, floorAt, padLaunch, deepestZ } from '../shared/world/delves.js';
import { BOSS, BOSS_LINES } from '../shared/sim/delve.js';
import { QUESTS, NPC_CHATTER } from '../shared/content/quests.js';
import { CHARACTERS, PLAYABLE } from '../shared/content/characters.js';
import { LAUNCHERS, COSMETICS } from '../shared/content/items.js';
import { rng, ballistic } from '../shared/math.js';
import { ballStats } from '../shared/sim/rules.js';

const H = DELVES.hollow, W = DELVES.workshop;
function mkRoom(o = {}) {
  const inbox = [];
  const room = new Room({ mode: 'freeRoam', bots: 0, send: (to, m) => inbox.push({ to, m: JSON.parse(JSON.stringify(m)) }), rand: rng(11), ...o });
  return { room, inbox, msgs: (to, t) => inbox.filter((x) => x.to === to && (!t || x.m.t === t)).map((x) => x.m), clear: () => { inbox.length = 0; } };
}
const put = (p, x, y, z) => { p.m = newMover(x, y, z); };
const putL = (p, lx, lz, ly) => { const r = delveRoom(lz); const [x, y, z] = dw(H, lx, (ly ?? floorAt(r, lx, lz)) + 0.02, lz); put(p, x, y, z); };
const delveRoom = (lz) => H.rooms.find((r) => lz >= r.z0 && lz <= r.z1) || H.rooms[0];
const st = (room) => room.delve.st.hollow;
const ticks = (room, n, dt = 0.05) => { for (let i = 0; i < n; i++) room.tick(dt); };
// someone who has done chapter 1 and taken Bjorn's quest
function questReady(room, id = 'a', name = 'Alice') {
  const p = room.join(id, { name, char: 'jingle' });
  p.quests.welcome = { step: 3, n: 0, done: true, got: [] };
  p.quests.icebound = { step: 3, n: 0, done: true, got: [] };
  const b = room.L.npcs.find((n) => n.id === 'bjorn');
  put(p, b.x + 1.4, b.y, b.z);
  room.message(id, { t: 'talk', npc: 'bjorn' });
  room.message(id, { t: 'accept', q: 'footprints' });
  return p;
}
function enter(room, p) {
  const d = room.L.delves.hollow.door;
  put(p, d.out[0], d.out[1], d.out[2]);
  room.message(p.id, { t: 'dlv', a: 'enter', d: 'hollow' });
}
// freeze the gorge's imps (the bridge goes down)
function bridge(room, by = 'a') {
  for (const id of [...st(room).imps[0]]) { const q = room.players.get(id); q.invuln = 0; room.damage(q, 999, by, null, { x: q.m.x, y: q.m.y + 1, z: q.m.z }); }
  ticks(room, 34); // (a frozen imp poofs after a moment)
}
// a snowball (thrown by p) that has reached a collider of the delve
const ballAt = (p, c = 0, extra = {}) => ({ owner: p.id, w: 'snowball', c, ...extra });

test('the mountain: the lumber camp by the chairlift, the footprints, the cave mouth, the Hollow up in its pocket', () => {
  const L = getLayout(), T = getTerrain();
  // the camp: Bjorn, his cabin and fire (a warm-up spot), Maple, the footprints up to the cave
  const bj = L.npcs.find((n) => n.id === 'bjorn');
  assert.ok(bj && Math.hypot(bj.x - L.lift.base[0], bj.z - L.lift.base[1]) < 30, 'Bjorn is beside the chairlift');
  for (const t of ['logCabin', 'logPile', 'moose', 'logSled', 'chopBlock', 'caveMouth']) assert.ok(L.props.some((p) => p.type === t), t);
  assert.ok(L.stations.some((s) => Math.hypot(s.x - bj.x, s.z - bj.z) < 8), 'a campfire to warm up at');
  const prints = L.props.filter((p) => p.type === 'yetiPrint');
  assert.ok(prints.length >= 4);
  const door = L.delves.hollow.door;
  assert.ok(Math.hypot(prints[prints.length - 1].x - door.x, prints[prints.length - 1].z - door.z) < 4.5, 'the prints lead to the cave');
  assert.ok(Math.abs(door.y - T.heightAt(door.out[0], door.out[2])) < 0.01, 'you stand on the hillside in front of the mouth');
  // the camp sits on open ground: nothing new stands in an old tree
  for (const p of L.props.filter((q) => ['logCabin', 'logPile', 'sawhorse', 'chopBlock', 'armStump', 'logSled', 'moose'].includes(q.type))) {
    for (const t of L.props.filter((q) => q.type === 'pine' || q.type === 'rock')) assert.ok(Math.hypot(t.x - p.x, t.z - p.z) > 2.6, p.type + ' clear of a ' + t.type);
  }
  // the Hollow: in the world's bounds, clear of the Workshop, every room an interior
  for (const r of H.rooms) for (const [lx, lz] of [[r.x0, r.z0], [r.x1, r.z1]]) { const [x, , z] = dw(H, lx, 0, lz); assert.ok(Math.abs(x) < 148 && Math.abs(z) < 148); }
  const wx = [W.origin[0] - 16, W.origin[0] + 16], hx = [H.origin[0] - 16, H.origin[0] + 16];
  assert.ok(hx[0] > wx[1] + 60, 'far from the Workshop');
  const ins = L.interiors.filter((i) => i.kind === 'delve' && i.delve === 'hollow');
  assert.equal(ins.length, H.rooms.length);
  // it climbs: each room's floor is higher than the last
  const ys = H.rooms.map((r) => r.y || 0);
  assert.ok(ys.every((y, i) => i === 0 || y >= ys[i - 1]) && ys[ys.length - 1] > 12);
  // the quest, the cast, the boss and the reward hang together
  const Q = QUESTS.footprints;
  assert.equal(Q.giver, 'bjorn'); assert.equal(Q.requires, 'icebound'); assert.equal(Q.steps[0].id, 'hollow'); assert.equal(Q.steps[1].item, 2);
  assert.ok(COSMETICS[Q.reward.cosmetic] && COSMETICS.hat_trapper);
  assert.equal(H.quest, 'footprints'); assert.equal(H.boss, 'thunderpaw');
  assert.ok(CHARACTERS.thunderpaw.hidden && !PLAYABLE.includes('thunderpaw') && LAUNCHERS.boulder.hidden);
  for (const id of ['bjorn', 'bjorn_gorge', 'bjorn_spring', 'thunderpaw']) assert.ok(NPC_CHATTER[id] && NPC_CHATTER[id].length, id + ' has lines');
  for (const k of ['p_intro', 'p_waves', 'p_tired', 'p_ahh', 'p_hug', 'p_laugh']) assert.ok(BOSS_LINES[k]);
  // nobody bumps into the Thunderpaw at the camp before they've met him (he only shows afterwards)
  assert.ok(!L.colliders.some((c) => c.npc === 'thunderpaw') && !L.colliders.some((c) => c.npc === 'bjorn_spring'));
});

test('the climb: floors, the pit and its slope, the log bridge, the Kicker Slope, the springboards and the ice walkway', () => {
  const T = getTerrain(), L = getLayout(), Wd = new PhysicsWorld(L, T);
  for (const g of Object.values(L.delves.hollow.gates)) Wd.addDynamic(g);
  for (const c of L.delves.hollow.extra.g1) Wd.addDynamic(c);
  const settle = (m, n = 40) => { for (let i = 0; i < n; i++) moveCharacter(m, { mx: 0, mz: 0 }, 1 / 60, Wd, { speed: 1 }); };
  const at = (lx, lz, ly) => { const r = delveRoom(lz); const [x, y, z] = dw(H, lx, (ly ?? floorAt(r, lx, lz)) + 0.3, lz); return newMover(x, y, z); };
  // standing on each room's floor
  for (const [lx, lz, want] of [[0, 5, 0], [0, 17, 0], [0, 25, -2.5], [0, 34, 1.4], [0, 39.5, 1.4], [0, 60, 7.4], [0, 64, 7.4], [0, 90, 15.4]]) {
    const m = at(lx, lz); settle(m);
    assert.ok(m.grounded && Math.abs(m.y - POCKET_Y - want) < 0.05, `floor at ${lx},${lz}: ${(m.y - POCKET_Y).toFixed(2)} (want ${want})`);
  }
  // the Kicker Slope is a ramp you can walk up
  { const m = at(0, 42); settle(m, 10); const y0 = m.y; for (let i = 0; i < 300; i++) moveCharacter(m, { mx: 0, mz: 1 }, 1 / 60, Wd, { speed: 1 }); assert.ok(m.y > y0 + 4 && m.z - H.origin[2] > 55, 'walked up the slope to ' + (m.z - H.origin[2]).toFixed(1)); }
  // fall into the gorge's pit and walk back out up the snowy slope on its right
  {
    const m = at(5.6, 27.6); settle(m, 30);
    assert.ok(m.y - POCKET_Y < -1.5, 'down in the pit');
    for (let i = 0; i < 300; i++) moveCharacter(m, { mx: 0.25, mz: -1 }, 1 / 60, Wd, { speed: 1 });
    assert.ok(m.y - POCKET_Y > -0.1 && m.z - H.origin[2] < 22, 'back up on the near side: ' + (m.y - POCKET_Y).toFixed(2) + ' at z ' + (m.z - H.origin[2]).toFixed(1));
  }
  // the far ledge is out of reach while the bridge is up: a running jump from the edge doesn't make it
  {
    const m = at(-2.5, 19.5); settle(m, 10);
    for (let i = 0; i < 160; i++) moveCharacter(m, { mx: 0, mz: 1, sprint: true, jump: i === 38 || i === 52 }, 1 / 60, Wd, { speed: 1, jump: 1.15 });
    assert.ok(m.z - H.origin[2] < 28.6, 'stopped short of the far ledge: z ' + (m.z - H.origin[2]).toFixed(2));
  }
  // with the log down (blockers gone, the deck in), walk across it
  for (const c of L.delves.hollow.extra.g1) Wd.removeDynamic(c.id);
  Wd.removeDynamic(L.delves.hollow.gates.g1.id); Wd.addDynamic(L.delves.hollow.decks.g1);
  {
    const m = at(-2.5, 19.5); settle(m, 10);
    for (let i = 0; i < 260; i++) moveCharacter(m, { mx: 0, mz: 1 }, 1 / 60, Wd, { speed: 1 });
    assert.ok(m.z - H.origin[2] > 30 && Math.abs(m.y - POCKET_Y - 1.4) < 0.1, 'across the log onto the far ledge: z ' + (m.z - H.origin[2]).toFixed(2) + ' y ' + (m.y - POCKET_Y).toFixed(2));
  }
  // the springboards: the first throws you onto the right-hand ledge, the second onto the high left one
  const ride = (P, want) => {
    const [x, y, z] = dw(H, P.x, P.y + 0.6, P.z), m = newMover(x, y, z);
    for (let i = 0; i < 150; i++) moveCharacter(m, { mx: 0, mz: 0 }, 1 / 60, Wd, { speed: 1 });
    assert.ok(m.grounded && Math.abs(m.y - POCKET_Y - want[2]) < 0.1 && Math.hypot(m.x - H.origin[0] - want[0], m.z - H.origin[2] - want[1]) < 1.2, `landed at ${(m.x - H.origin[0]).toFixed(1)},${(m.y - POCKET_Y).toFixed(1)},${(m.z - H.origin[2]).toFixed(1)}`);
  };
  for (const P of H.pads) { assert.ok(padLaunch(H, P).up > 0); ride(P, P.to); }
  // the walkway is slippery ice; the back ledge beyond it leads to the Steamspring
  { const m = at(-5.6, 75, 15.4); settle(m, 10); assert.equal(m.surface, 'ice'); }
  { const m = at(0, 80, 15.4); settle(m, 10); for (let i = 0; i < 200; i++) moveCharacter(m, { mx: 0, mz: 1 }, 1 / 60, Wd, { speed: 1 }); assert.equal(delveAt(m.x, m.y, m.z).room.id, 'spring', 'through the doorway into the Steamspring'); }
});

test('the cave mouth only lets in those Bjorn sent (or who have been); the Frost Imps on the far ledge; Bjorn fells the bridge', () => {
  const { room, msgs } = mkRoom();
  const a = room.join('a', { name: 'Alice', char: 'jingle' });
  enter(room, a);
  assert.ok(a.m.y < 900 && msgs('a', 'toast').some((m) => /Bjorn/.test(m.text)), 'turned away with a hint');
  // Bjorn's quest needs chapter 1 done
  const b = room.L.npcs.find((n) => n.id === 'bjorn');
  put(a, b.x + 1.4, b.y, b.z);
  room.message('a', { t: 'accept', q: 'footprints' });
  assert.ok(!a.quests.footprints, 'not before the Icebound Workshop');
  a.quests.icebound = { step: 3, n: 0, done: true, got: [] };
  room.message('a', { t: 'talk', npc: 'bjorn' });
  assert.ok(msgs('a', 'dialog').some((m) => m.offer === 'footprints'));
  room.message('a', { t: 'accept', q: 'footprints' });
  assert.ok(a.quests.footprints && !a.quests.footprints.done);
  enter(room, a);
  const at0 = delveAt(a.m.x, a.m.y, a.m.z);
  assert.ok(at0 && at0.D === H && at0.room.id === 'mouth', 'inside the Steam Caves');
  room.tick(0.05);
  // three Frost Imps on the far side of the gorge, on its ledge
  const imps = [...st(room).imps[0]].map((id) => room.players.get(id));
  assert.equal(imps.length, 3);
  for (const q of imps) { const at = delveAt(q.m.x, q.m.y, q.m.z); assert.ok(at && at.room.id === 'gorge' && at.lz > 28.5 && Math.abs(q.m.y - POCKET_Y - 1.4) < 0.2, 'on the far ledge'); }
  // talking to Bjorn down here works (he's in the pocket with you)
  putL(a, -4.2, 18.6); room.message('a', { t: 'talk', npc: 'bjorn_gorge' });
  assert.ok(msgs('a', 'dialog').some((m) => m.npc === 'bjorn_gorge'), 'Bjorn answers from the gorge');
  // nobody gets across before the bridge is down, even by claiming to be there
  assert.ok(!room.delve.allowed(...dw(H, 0, 1.42, 32)));
  assert.equal(deepestZ(H, {}), 28.3);
  // freeze them: the tree falls across the gap (the log's in the Room's world, the blockers are gone)
  bridge(room); ticks(room, 2);
  assert.ok(st(room).open.g1);
  const L = room.L.delves.hollow;
  assert.ok(room.world.dynamic.has(L.decks.g1.id) && !room.world.dynamic.has(L.gates.g1.id) && !room.world.dynamic.has(L.extra.g1[0].id));
  assert.ok(msgs('a', 'dfx').some((m) => m.k === 'gate' && m.g === 'g1'));
  assert.ok(room.delve.allowed(...dw(H, 0, 1.42, 32)));
});

test('Cliff Kickers kick snowslides down the slope while you are on it; a slide bowls you back but never freezes you; a snowball shoos a goat', () => {
  const { room, msgs, clear } = mkRoom();
  const a = questReady(room); enter(room, a); room.tick(0.05); bridge(room); ticks(room, 2);
  // nobody on the slope: no slides
  putL(a, 0, 34); ticks(room, 80);
  assert.equal(st(room).slides.length, 0);
  // on the slope: slides come down both lanes
  putL(a, 5.5, 44); clear(); ticks(room, 80);
  assert.ok(msgs('a', 'dfx').filter((m) => m.k === 'kick').length >= 2, 'kicked');
  // stand in a lane in front of one: bowled back down the slope, chilled a little
  a.warmth = 12; a.invuln = 0;
  const G = H.goats[0];
  putL(a, G.lane, 46); clear();
  let hit = false;
  for (let i = 0; i < 120 && !hit; i++) { a.invuln = 0; room.tick(0.05); hit = msgs('a', 'kb').length > 0; putL(a, G.lane, 46); }
  assert.ok(hit, 'a slide got me');
  assert.ok(msgs('a', 'kb').some((m) => m.v[2] < -5 && m.v[1] > 3), 'knocked back down the slope');
  assert.ok(a.warmth >= 10 && !a.frozen, 'chilly, never frozen: ' + a.warmth);
  // jumping it: it rolls under you
  putL(a, G.lane, 46, floorAt(roomOf(H, 'slopes'), G.lane, 46) + 2.2); clear();
  for (let i = 0; i < 60; i++) { room.tick(0.05); putL(a, G.lane, 46, floorAt(roomOf(H, 'slopes'), G.lane, 46) + 2.2); }
  assert.equal(msgs('a', 'kb').length, 0, 'jumped clear');
  // a snowball on a goat sends it off (no more slides in its lane for a while), then it comes back
  const c = room.world.query(H.origin[0] + G.x, H.origin[2] + G.z, 1, []).find((q) => q.dtarget === 'goat' && q.i === 0);
  room.ballHitsCollider(ballAt(a), c);
  assert.ok(st(room).goats[0].scared > room.time && msgs('a', 'dfx').some((m) => m.k === 'goat' && m.i === 0 && m.sc === 1));
  putL(a, 5.5, 44); clear(); ticks(room, 100);
  assert.ok(!msgs('a', 'dfx').some((m) => m.k === 'kick' && m.i === 0), 'that goat is off scampering');
  ticks(room, 200);
  assert.ok(msgs('a', 'dfx').some((m) => m.k === 'goat' && m.i === 0 && m.sc === 0), 'and back again');
});

test('Thunderpaw: boulders that shatter into Giant Snowballs, snow waves you jump, worn out at a third, the ice plugs, the Steamspring', () => {
  const { room, msgs, clear } = mkRoom();
  const a = questReady(room), b = questReady(room, 'b', 'Bob');
  enter(room, a); enter(room, b); room.tick(0.05); bridge(room); ticks(room, 2);
  // into the cavern: he turns round with a roar (tougher with two of you)
  putL(a, -3, 86); putL(b, 3, 86); room.tick(0.05);
  const P = room.players.get(st(room).boss);
  assert.ok(P && P.boss === 'thunderpaw' && P.char === 'thunderpaw' && P.bot && P.imp);
  assert.equal(P.maxWarmth, BOSS.thunderpaw.warmth + BOSS.thunderpaw.perExtra);
  assert.ok(msgs('a', 'bsay').some((m) => m.k === 'p_intro'));
  // he hurls boulders: you see where they'll land, and they shatter into a heap of snowballs
  clear(); ticks(room, 120);
  assert.ok(msgs('a', 'th').some((m) => m.w === 'boulder'), 'threw a boulder');
  assert.ok(msgs('a', 'dfx').some((m) => m.k === 'boulder' && m.ft > 1.2), 'with a landing spot, well over a second ahead');
  ticks(room, 60);
  const chunks = [...room.ents.values()].filter((e) => e.kind === 'chunk');
  assert.ok(chunks.length > 0, 'chunks on the floor');
  // walking over a heap: Giant Snowballs and a full handful
  const e = chunks[0]; a.ammo.snowball = 0; put(a, e.x, e.y + 0.02, e.z); room.tick(0.05);
  assert.ok(a.eff.giant > 0 && a.ammo.snowball > 0 && !room.ents.has(e.id), 'picked up');
  // the big hit capsule: snowballs hit him up high
  assert.ok(BOSS.thunderpaw.hit[0] > 4);
  // phase 2: he pounds the floor; the wave bowls over anyone on the ground, not anyone in the air
  P.invuln = 0;
  room.damage(P, P.maxWarmth * 0.36, 'a', null, { x: P.m.x, y: P.m.y + 2, z: P.m.z });
  room.tick(0.05);
  assert.equal(st(room).phase, 2);
  assert.ok(msgs('a', 'bsay').some((m) => m.k === 'p_waves'));
  a.warmth = a.maxWarmth; b.warmth = b.maxWarmth;
  clear();
  let wave = null;
  for (let i = 0; i < 400 && !wave; i++) { room.tick(0.05); wave = msgs('a', 'dfx').find((m) => m.k === 'wave'); if (!wave) { putL(a, -3, 92); putL(b, 3, 92); } }
  assert.ok(wave, 'a wave rolled out');
  assert.ok(msgs('a', 'dfx').some((m) => m.k === 'windup'), 'with a wind-up first');
  // Bob jumps it (he's in the air as it passes), Alice doesn't (no boulders meanwhile: only the wave can bowl you over)
  a.invuln = 0; b.invuln = 0; P.brain.throwT = 99; room.balls = room.balls.filter((bl) => bl.w !== 'boulder');
  for (let i = 0; i < 60; i++) { b.lastAirT = room.time; room.tick(0.05); }
  assert.ok(msgs('a', 'kb').length > 0 && a.warmth < a.maxWarmth, 'Alice was bowled over');
  assert.equal(msgs('b', 'kb').length, 0, 'Bob jumped it');
  // his bar stops at "worn out": snowballs can't finish him
  room.damage(P, 9999, 'a', null, { x: P.m.x, y: P.m.y + 2, z: P.m.z });
  assert.ok(Math.abs(P.warmth - P.maxWarmth * BOSS.thunderpaw.tired) < 1 && !P.frozen, 'worn out, not frozen');
  room.tick(0.05);
  assert.equal(st(room).phase, 3);
  assert.ok(msgs('a', 'bsay').some((m) => m.k === 'p_tired') && msgs('a', 'dfx').some((m) => m.k === 'plugs'));
  // the plugs: a soft throw does nothing (and you're told to pack it), packed throws crack them, two each
  const plug = (i) => room.world.query(H.origin[0] + H.plugs[i].x, H.origin[2] + H.plugs[i].z, 1, []).find((q) => q.dtarget === 'plug' && q.i === i);
  room.ballHitsCollider(ballAt(a, 0.2), plug(0));
  assert.equal(st(room).plugs[0], 0);
  assert.ok(msgs('a', 'toast').some((m) => /Pack it harder/.test(m.text)));
  room.ballHitsCollider(ballAt(a, 1), plug(0)); room.ballHitsCollider(ballAt(a, 1), plug(0));
  assert.equal(st(room).plugs[0], BOSS.thunderpaw.plugHits);
  assert.ok(msgs('a', 'bsay').some((m) => m.k === 'p_warm1'));
  // a freed vent warms you like a campfire
  putL(a, H.plugs[0].x + 0.5, H.plugs[0].z); a.warmth = 40; a.lastHit = room.time; ticks(room, 10);
  assert.ok(a.warmth > 40, 'warmed by the steam');
  // a Giant Snowball counts as packed
  room.ballHitsCollider(ballAt(b, 0, { pw: 'g' }), plug(1)); room.ballHitsCollider(ballAt(b, 0, { pw: 'g' }), plug(1));
  assert.equal(st(room).plugs[1], BOSS.thunderpaw.plugHits);
  // the last one: the Steamspring bursts, he wades in, everyone wins, the scrap floats up
  clear();
  room.ballHitsCollider(ballAt(a, 1), plug(2)); room.ballHitsCollider(ballAt(a, 1), plug(2));
  assert.ok(st(room).won && msgs('a', 'dfx').some((m) => m.k === 'spring'));
  assert.ok(a.collected.has('delve_hollow') && b.collected.has('delve_hollow'), 'both of us get the win');
  assert.equal(a.quests.footprints.step, 1, 'the quest moves on to the scrap');
  const scrap = [...room.ents.values()].find((q) => q.kind === 'scrap' && q.item === 2);
  assert.ok(scrap && delveAt(scrap.x, scrap.y, scrap.z).room.id === 'spring');
  ticks(room, 240);
  const pool = dw(H, H.pool.x, 0, H.pool.z);
  assert.ok(room.players.has(P.id) && Math.hypot(P.m.x - pool[0], P.m.z - pool[2]) < H.pool.r && P.m.y < POCKET_Y + 15.4, 'sitting in the warm spring');
  for (const k of ['p_ahh', 'p_hug', 'p_laugh']) assert.ok(msgs('a', 'bsay').some((m) => m.k === k), k);
  assert.ok(msgs('a', 'dfx').some((m) => m.k === 'hug' && (m.to === 'a' || m.to === 'b')));
  // no more boulders now
  const thrown = P.stats.throws; ticks(room, 100); assert.equal(P.stats.throws, thrown);
  // the scrap: the second piece (not the first one again), and Bjorn finishes the quest with the trapper hat
  put(a, scrap.x, scrap.y - 0.5, scrap.z);
  room.message('a', { t: 'open', id: scrap.id });
  assert.ok(a.collected.has('scrap_2') && a.quests.footprints.step === 2);
  // the ice chute out (only now)
  putL(a, H.lift[0], H.lift[1]); room.message('a', { t: 'dlv', a: 'exit' });
  assert.ok(a.m.y < 900, 'slid down and out');
  const bj = room.L.npcs.find((n) => n.id === 'bjorn');
  put(a, bj.x + 1.4, bj.y, bj.z); room.message('a', { t: 'talk', npc: 'bjorn' });
  assert.ok(a.quests.footprints.done && a.cosOwned.has('hat_trapper'), 'quest done, hat earned');
});

test('the second scrap is its own: having the first does not count; latecomers cannot take it; the Hollow resets when empty', () => {
  const { room, msgs } = mkRoom();
  const a = questReady(room);
  a.collected.add('scrap_1');
  room.questEvent(a, 'delve', { id: 'hollow' }); // (as if the boss was beaten)
  a.collected.add('delve_hollow');
  room.questEvent(a, 'delve', { id: 'hollow' });
  assert.equal(a.quests.footprints.step, 1, 'on the scrap step');
  room.questEvent(a, 'collect', { kind: 'scrap', item: 1 });
  assert.equal(a.quests.footprints.step, 1, 'the first scrap does not count');
  // a latecomer can't take the scrap
  const c = room.join('c', { name: 'Cat', char: 'jingle' }); c.quests.footprints = { step: 0, n: 0, done: false, got: [] };
  enter(room, c); room.tick(0.05);
  room.delve.calmed(H);
  const scrap = [...room.ents.values()].find((q) => q.kind === 'scrap' && q.item === 2);
  const late = room.join('d', { name: 'Dee', char: 'jingle' }); late.quests.footprints = { step: 0, n: 0, done: false, got: [] };
  enter(room, late); put(late, scrap.x, scrap.y - 0.5, scrap.z);
  room.message('d', { t: 'open', id: scrap.id });
  assert.ok(!late.collected.has('scrap_2') && msgs('d', 'toast').some((m) => /Thunderpaw/.test(m.text)));
  // empty for 40 s: back as it was (bridge up, imps back, no boss, plugs frozen)
  for (const p of [c, late]) { put(p, 0, 2, 0); }
  ticks(room, 900);
  assert.ok(!st(room).active && !st(room).won && !st(room).open.g1 && st(room).plugs.every((n) => n === 0));
  const L = room.L.delves.hollow;
  assert.ok(room.world.dynamic.has(L.gates.g1.id) && !room.world.dynamic.has(L.decks.g1.id), 'the bridge is up again');
});


// ------------------------------------------------------------------ v0.36: played with real snowballs
test('the gorge: snowballs fly over the gap both ways before the tree comes down, but nobody can walk or jump across', () => {
  const { room } = mkRoom({ thief: false }), p = questReady(room); enter(room, p); ticks(room, 10); assert.ok(!st(room).open.g1);
  // straight at each imp, from the near edge, as the screen throws it
  const ids = [...st(room).imps[0]], bs = ballStats('jingle', 'snowball', 0); let hits = 0; assert.equal(ids.length, 3);
  for (const id of ids) { const q = room.players.get(id), home = { ...q.m }; for (let k = 0; k < 6 && q.warmth > 40; k++) { putL(p, 1, 20.5, 0); p.warmth = 100; p.frozen = false; q.m = { ...home }; q.invuln = 0; if (q.brain) q.brain.throwT = 9; const o = [p.m.x, p.m.y + 1.35, p.m.z], v = ballistic(...o, q.m.x, q.m.y + 0.7, q.m.z, bs.maxSpeed * 0.98, bs.g, false), w = q.warmth; room.doThrow(p, 'snowball', o, v, 0, 500 + k); for (let i = 0; i < 30; i++) { q.m.x = home.x; q.m.z = home.z; room.tick(0.033); } if (q.warmth < w || q.frozen) hits++; } }
  assert.ok(hits >= 3, 'hits: ' + hits);
  // but the wall of air still stops people: run and double-jump at it, in the world everyone shares
  const m = newMover(...dw(H, 0, 3.4, 25)); let far = -99; for (let i = 0; i < 240; i++) { moveCharacter(m, { mx: 0, mz: 1, jump: i % 14 === 1 }, 1 / 60, room.world, { speed: 1.4 }); if (i === 0) m.y = H.origin[1] + 3.2; far = Math.max(far, m.z - H.origin[2]); } assert.ok(far < H.gates.g1.z + 0.6, 'stopped at ' + far.toFixed(2));
});

test('the Cliff Kickers: anybody pointing right at one and throwing from the slope below makes it hop off', () => {
  const { room } = mkRoom({ thief: false }), p = questReady(room); enter(room, p); room.delve.openGate(H, 'g1'); const r = roomOf(H, 'slopes'), bs = ballStats('jingle', 'snowball', 0); let n = 0, ok = 0;
  H.goats.forEach((G, i) => { for (const lx of [-3.5, 0, 3.5]) for (const lz of [42, 47, 52]) { st(room).goats[i].scared = 0; const [x, y, z] = dw(H, lx, floorAt(r, lx, lz) + 0.02, lz); put(p, x, y, z); p.invuln = 9; p.warmth = 100; p.frozen = false; const o = [x, y + 1.35, z], v = ballistic(...o, H.origin[0] + G.x, H.origin[1] + G.y + 0.6, H.origin[2] + G.z, bs.maxSpeed * 0.98, bs.g, false); room.doThrow(p, 'snowball', o, v, 0, 900 + n); for (let k = 0; k < 40 && !(st(room).goats[i].scared > room.time); k++) room.tick(0.033); n++; if (st(room).goats[i].scared > room.time) ok++; } }); assert.equal(ok, n);
});
