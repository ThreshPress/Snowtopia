// Chapter 5 (v0.34), the end of the story: the Frost Palace, the giant, the letter, and the festival table (npm test).
import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../shared/sim/Room.js';
import { getLayout } from '../shared/world/layout.js';
import { getTerrain } from '../shared/world/terrain.js';
import { PhysicsWorld, newMover, moveCharacter } from '../shared/world/physics.js';
import { DELVES, delveAt, dw, roomOf, deepestZ } from '../shared/world/delves.js';
import { BOSS_LINES } from '../shared/sim/delve.js';
import { SHOW, SHOW_LINES, openCrystals } from '../shared/sim/palace.js';
import { PALACE_Y as Y, FEAST, GIANT, DANCERS, dancerAt, bowAt, traceLight, mirrorsAtStart, mirrorsRight, inCover, giantReach } from '../shared/world/palace.js';
import { QUESTS } from '../shared/content/quests.js';
import { PLAYABLE, CHARACTERS, ABILITIES } from '../shared/content/characters.js';
import { COSMETICS, LAUNCHERS } from '../shared/content/items.js';
import { WORLD_HALF } from '../shared/constants.js';
import { rng } from '../shared/math.js';

const D = DELVES.palace, SCRAPS = ['scrap_1', 'scrap_2', 'scrap_3', 'scrap_4'];
function mkRoom(o = {}) {
  const inbox = [];
  const room = new Room({ mode: 'freeRoam', bots: 0, thief: false, send: (to, m) => inbox.push({ to, m: JSON.parse(JSON.stringify(m)) }), rand: rng(11), ...o });
  return { room, inbox, msgs: (to, t) => inbox.filter((x) => x.to === to && (!t || x.m.t === t)).map((x) => x.m), clear: () => { inbox.length = 0; } };
}
const put = (p, x, y, z) => { p.m = newMover(x, y, z); }, putL = (p, lx, ly, lz) => put(p, ...dw(D, lx, ly + 0.02, lz)), st = (room) => room.delve.st.palace;
const ticks = (room, n, dt = 0.05, each) => { for (let i = 0; i < n; i++) { if (each) each(i); room.tick(dt); } };
const done = () => ({ step: 9, n: 0, done: true, got: [] });
function join(room, id = 'a', name = 'Alice', char = 'jingle') { const p = room.join(id, { name, char }); for (const q of ['welcome', 'icebound', 'hollow', 'beacon', 'herd']) p.quests[q] = done(); for (const k of [...SCRAPS, 'letter_4']) p.collected.add(k); return p; }
function enter(room, p) { const d = room.L.delves.palace.door; put(p, d.out[0], d.out[1], d.out[2]); room.message(p.id, { t: 'dlv', a: 'enter', d: 'palace' }); }
function ready(room, id = 'a', name = 'Alice') { const p = join(room, id, name); p.quests.palace = { step: 0, n: 0, done: false, got: [] }; enter(room, p); p.invuln = 0; return p; }
// a real snowball at a point (the palace's own coordinates)
function throwAt(room, p, x, y, z, c = 0) { const [tx, ty, tz] = dw(D, x, y, z), ox = p.m.x, oy = p.m.y + 1.3, oz = p.m.z, d = Math.hypot(tx - ox, tz - oz), sp = 17, t = d / sp, g = 12; p.ammo.snowball = 12; p.reloadT = 0; p.lastThrow = -9; room.message(p.id, { t: 'throw', w: 'snowball', o: [ox, oy, oz], v: [(tx - ox) / t, (ty - oy) / t + (g * t) / 2, (tz - oz) / t], c, s: ++p.seq }); }
function freeze(room, set, by = 'a') { for (const id of [...set]) { const q = room.players.get(id); q.invuln = 0; room.damage(q, 999, by, null, { x: q.m.x, y: q.m.y + 1, z: q.m.z }); } ticks(room, 34); }
function toBoss(room, p, at = [3, 121]) { const s = st(room); for (const g of ['g1', 'g2', 'g3', 'g4']) room.delve.openGate(D, g); putL(p, at[0], Y, at[1]); ticks(room, 2); return room.players.get(s.boss); }

test('the palace sits inside the world and joins up: you can walk from the sleigh to the throne room', () => {
  const L = getLayout(), T = getTerrain(), w = new PhysicsWorld(L, T);
  for (const r of D.rooms) for (const [x, z] of [[r.x0, r.z0], [r.x1, r.z1]]) { const [wx, , wz] = dw(D, x, 0, z); assert.ok(Math.abs(wx) < WORLD_HALF - 2 && Math.abs(wz) < WORLD_HALF - 2, r.id + ' is inside the edge of the world'); }
  for (const o of Object.values(DELVES)) if (o !== D) { const a = [Math.min(...o.rooms.map((r) => r.x0)) + o.origin[0], Math.max(...o.rooms.map((r) => r.x1)) + o.origin[0]]; assert.ok(a[1] < D.origin[0] - 17.5 || a[0] > D.origin[0] + 17.5, 'clear of ' + o.id); }
  for (const c of Object.values(L.delves.palace.gates)) w.removeDynamic(c.id);
  const [sx, sy, sz] = dw(D, D.spawn[0], 0.05, D.spawn[1]), m = newMover(sx, sy, sz);
  for (const [tx, tz] of [[0, 24], [0, 30], [2, 40], [0, 57], [4, 80], [0, 88], [3, 92], [3, 101], [0, 108], [0, 120], [10.5, 115]]) {
    let n = 0; for (; n < 60 * 12; n++) { const [wx, , wz] = dw(D, tx, 0, tz), dx = wx - m.x, dz = wz - m.z, d = Math.hypot(dx, dz); if (d < 0.5) break; moveCharacter(m, { mx: dx / d, mz: dz / d }, 1 / 60, w, {}); }
    assert.ok(n < 60 * 12, `got to ${tx}, ${tz} (stopped at ${(m.x - D.origin[0]).toFixed(1)}, ${(m.z - D.origin[2]).toFixed(1)})`);
  }
  assert.ok(Math.abs(m.y - D.origin[1] - Y) < 0.1, 'up on the palace floor');
  // the edge of the ice you land on keeps you there
  const e = newMover(sx, sy, sz); for (let i = 0; i < 400; i++) moveCharacter(e, { mx: -1, mz: -0.4 }, 1 / 60, w, {}); assert.ok(e.x - D.origin[0] > -11 && Math.abs(e.y - D.origin[1]) < 0.1, 'nobody falls in the sea');
});

test('out in the world: the sleigh by the road, the festival table under the Great Tree with a seat for everybody, and room to stand', () => {
  const L = getLayout(), T = getTerrain(), w = new PhysicsWorld(L, T), door = L.delves.palace.door;
  assert.ok(L.props.some((p) => p.type === 'santaSleigh') && L.props.some((p) => p.type === 'feast'));
  const stands = (x, z, name) => { const y = T.heightAt(x, z), m = newMover(x, y + 0.05, z); for (let i = 0; i < 20; i++) moveCharacter(m, { mx: 0, mz: 0 }, 1 / 60, w, {}); assert.ok(Math.hypot(m.x - x, m.z - z) < 0.35 && m.y < y + 0.4, `${name}: room to stand (${m.x.toFixed(1)}, ${m.z.toFixed(1)})`); };
  stands(door.out[0], door.out[2], 'by the sleigh'); stands(D.home[0], D.home[1], 'home from the palace');
  assert.ok(Math.hypot(door.out[0] - door.x, door.out[2] - door.z) < 3.2, 'close enough to climb in');
  const guests = L.npcs.filter((n) => n.show === 'party' || n.show === 'friend'); assert.equal(guests.length, 6);
  for (const g of guests) assert.ok(Math.hypot(g.x - FEAST.x, g.z - FEAST.z) < 8, g.id + ' is at the table');
  // you can get close enough to Jack to talk to him, from the front of the table
  const j = guests.find((g) => g.id === 'jack_home'), a = FEAST.rot, x = FEAST.x + Math.sin(a) * 1.7, z = FEAST.z + Math.cos(a) * 1.7; stands(x, z, 'across the table'); assert.ok(Math.hypot(x - j.x, z - j.z) < j.talkR);
});

test('the quest: only once the herd is home and the letter is laid out; no quest, no flight', () => {
  const { room } = mkRoom(), p = room.join('a', { name: 'Alice', char: 'jingle' }), s = room.L.npcs.find((n) => n.id === 'santa'), ask = () => { put(p, s.x + 1, s.y, s.z + 1); room.message('a', { t: 'talk', npc: 'santa' }); room.message('a', { t: 'accept', q: 'palace' }); };
  for (const q of ['welcome', 'icebound', 'hollow', 'beacon']) p.quests[q] = done();
  ask(); assert.ok(!p.quests.palace, 'not before chapter 4');
  p.quests.herd = done(); ask(); assert.ok(!p.quests.palace, 'not before Nutmeg has laid the four scraps out');
  enter(room, p); assert.ok(p.m.y < 100, 'the sleigh waits');
  p.collected.add('letter_4'); ask(); assert.ok(p.quests.palace && p.quests.palace.step === 0, 'the last chapter');
  enter(room, p); const at = delveAt(p.m.x, p.m.y, p.m.z); assert.equal(at && at.room.id, 'steps'); assert.ok(p.invuln > 10, 'nobody bothers you while you\'re landing');
});

test('the mirrors: real snowballs turn them, the light finds both crystals, and the way melts', () => {
  assert.equal(traceLight(mirrorsAtStart).lit.length, 0, 'dark to begin with'); assert.equal(traceLight(mirrorsRight).lit.length, 2);
  const { room, msgs } = mkRoom(), p = ready(room), s = st(room);
  assert.equal(s.imps[0].size, 4); freeze(room, s.imps[0]); assert.ok(s.open.g1, 'the doormen give up and the doors open');
  freeze(room, s.imps[1]); let throws = 0;
  // (do what the quest helper says: hit the first mirror the light reaches that's the wrong way round)
  for (; throws < 8 && !s.open.g2; throws++) {
    const T = traceLight(s.pal.mirrors), i = T.used.find((k) => ((s.pal.mirrors >> k) & 1) !== D.mirrors[k].ok), q = D.mirrors[i], was = s.pal.mirrors; assert.ok(q, 'there is always a next mirror');
    putL(p, q.x + (q.x < 0 ? 3 : -3), Y, q.z - 3.4); throwAt(room, p, q.x, Y + 1.5, q.z); ticks(room, 24); assert.notEqual(s.pal.mirrors, was, 'mirror ' + i + ' turned');
  }
  assert.equal(throws, 4, 'four mirrors to turn'); assert.ok(s.open.g2); assert.ok(msgs('a', 'dfx').some((m) => m.k === 'mirror' && m.n === 2));
  const m = s.pal.mirrors, q = D.mirrors[0]; putL(p, q.x + 3, Y, q.z - 3); throwAt(room, p, q.x, Y + 1.5, q.z); ticks(room, 24); assert.equal(s.pal.mirrors, m, 'solved: they stay put');
  // from any muddle, there's a way to put it right
  for (let b = 0; b < 32; b++) { let v = b, n = 0; for (; n < 12 && traceLight(v).lit.length < 2; n++) { const i = traceLight(v).used.find((k) => ((v >> k) & 1) !== D.mirrors[k].ok); if (i === undefined) break; v ^= 1 << i; } assert.equal(traceLight(v).lit.length, 2, 'from ' + b.toString(2)); }
});

test('the dancers: you can slip through; a bump shoves you and never freezes you; the music box clears the floor', () => {
  const { room, msgs, clear } = mkRoom(), p = ready(room), s = st(room); for (const g of ['g1', 'g2']) room.delve.openGate(D, g);
  // running straight across from the door, plenty of moments get you there without a bump
  let ok = 0; for (let k = 0; k < 40; k++) { let hit = false; for (let t = 0; t < 4.6; t += 0.05) { const z = 56 + t * 5.2; for (let i = 0; i < DANCERS; i++) { const [x, dz] = dancerAt(i, k * 0.8 + t); if (Math.hypot(x, dz - z) < D.dance.hit) hit = true; } } if (!hit) ok++; } assert.ok(ok >= 4 && ok <= 34, `a few good moments, not all of them (${ok} of 40)`);
  // stand in the way of the outer ring for half a minute
  p.warmth = 14; let bumps = 0; for (let i = 0; i < 600; i++) { putL(p, 10.2, Y, 69); p.invuln = 0; room.tick(0.05); } bumps = msgs('a', 'dfx').filter((m) => m.k === 'bump').length; assert.ok(bumps >= 4, bumps + ' bumps'); assert.ok(!p.frozen && p.warmth >= 11.9, 'they never freeze you');
  putL(p, 0, Y, 74); room.message('a', { t: 'dlv', a: 'boiler', i: 0 }); assert.ok(!s.boilers[0], 'too far from the music box');
  putL(p, 0, Y, 79.6); room.message('a', { t: 'dlv', a: 'boiler', i: 0 }); assert.ok(s.boilers[0] && s.open.g3); ticks(room, 4); clear();
  for (let i = 0; i < 200; i++) { putL(p, 10.2, Y, 69); room.tick(0.05); } assert.ok(!msgs('a', 'dfx').some((m) => m.k === 'bump'), 'the floor is clear');
  const r = roomOf(D, 'waltz'); for (let i = 0; i < DANCERS; i++) { const [x, z] = bowAt(i); assert.ok(x > r.x0 + 1 && x < r.x1 - 1 && z > r.z0 + 2 && z < r.z1 - 2 && Math.abs(x) > 8, 'bowing out of the way'); }
});

test('the golden frame opens the throne room, close up only', () => {
  const { room } = mkRoom(), p = ready(room), s = st(room); for (const g of ['g1', 'g2', 'g3']) room.delve.openGate(D, g);
  putL(p, 0, Y, 86.5); room.message('a', { t: 'dlv', a: 'look', i: 2 }); assert.ok(!s.open.g4); room.message('a', { t: 'dlv', a: 'look', i: 0 }); assert.ok(!s.open.g4, 'the cards are only cards');
  putL(p, 4.6, Y, 103); room.message('a', { t: 'dlv', a: 'look', i: 2 }); assert.ok(s.open.g4); room.message('a', { t: 'dlv', a: 'look', i: 99 }); room.message('a', { t: 'dlv', a: 'look', i: 'x' });
});

test('the giant: stand still and you get squashed, step off the shadow and you don\'t; its hands only hurt when they\'re stuck', () => {
  const { room, msgs } = mkRoom(), p = ready(room), J = toBoss(room, p), s = st(room), g = s.pal.g; assert.ok(J && J.boss === 'show' && J.name === 'Jack Frost', 'Jack\'s up there'); assert.ok(J.m.y - D.origin[1] > Y + 8, 'on its shoulder');
  assert.equal(openCrystals(s).length, 0, 'nothing to hit while it rises');
  let slams = 0, hurt = 0, dodged = 0, home = [3, 121];
  for (let i = 0; i < 20 * 150 && slams < 12; i++) {
    p.warmth = 100; p.invuln = 0; const w0 = p.warmth, mode = g.mode; if (slams % 2 && g.mode === 'slam') putL(p, g.x > 0 ? g.x - 4.4 : g.x + 4.4, Y, g.z); else putL(p, home[0], Y, home[1]);
    room.tick(0.05); if (mode === 'slam' && g.mode === 'stuck') { if (slams % 2) { if (p.warmth === w0) dodged++; } else if (p.warmth < w0) hurt++; slams++; }
  }
  assert.ok(slams >= 12); assert.ok(hurt >= 5, `standing still hurts (${hurt} of 6)`); assert.ok(dodged >= 5, `stepping off the shadow doesn't (${dodged} of 6)`); assert.ok(msgs('a', 'dfx').some((m) => m.k === 'slam' && m.in >= 1.1), 'and there\'s time to see it coming');
});

test('the sweep: a jump clears it; so does being off its line', () => {
  for (const jump of [false, true]) {
    const { room } = mkRoom(), p = ready(room); toBoss(room, p); const s = st(room), g = s.pal.g; let n = 0, hits = 0;
    for (let i = 0; i < 20 * 240 && n < 4; i++) { p.warmth = 100; p.invuln = 0; const was = g.mode; putL(p, 3, Y, 121); if (jump && g.mode === 'sweep' && g.t > SHOW.sweep.warn) p.m.y += 1.1; const w = p.warmth; room.tick(0.05); if (was === 'sweep' && p.warmth < w - 6) hits++; if (was === 'sweep' && g.mode !== 'sweep') n++; }
    assert.ok(n >= 4, 'it sweeps now and then'); if (jump) assert.equal(hits, 0, 'jumped them all'); else assert.ok(hits >= 3, `standing there gets you bowled over (${hits} of ${n})`);
  }
});

// plays the whole finale with real snowballs; returns how long it took
function finale(room, p, { stand = [0, 121] } = {}) {
  const s = st(room), g = s.pal.g, t0 = room.time; let cd = 0;
  for (let i = 0; i < 20 * 300 && !s.won; i++) {
    p.warmth = 100; p.invuln = 0; cd -= 0.05;
    // (off the shadow and a few steps back, like anybody would; in the last part, out in the middle)
    if ((g.mode === 'slam' || g.mode === 'stuck') && s.phase < 3) putL(p, g.x + (g.x > 0 ? -4.6 : 4.6), Y, Math.max(110, g.z - 2)); else putL(p, stand[0], Y, stand[1]);
    const c = openCrystals(s)[0]; if (c && cd <= 0) { throwAt(room, p, c[1], c[2], c[3]); cd = 0.55; } room.tick(0.05);
  }
  return room.time - t0;
}

test('the whole finale with plain snowballs: one hand, the other, everybody through the roof, the crystal in the middle, and down it comes', () => {
  const { room, msgs } = mkRoom(), p = ready(room); toBoss(room, p); const s = st(room), sec = finale(room, p), fx = msgs('a', 'dfx').map((m) => m.k);
  assert.ok(s.won, 'won'); assert.ok(sec > 45 && sec < 120, `a proper fight, not a slog (${sec.toFixed(0)} s)`);
  for (const k of ['slam', 'thud', 'gem', 'friends', 'heart', 'inhale', 'blow', 'toss', 'topple']) assert.ok(fx.includes(k), k);
  assert.equal(msgs('a', 'dfx').filter((m) => m.k === 'gem' && m.brk).length, 3); assert.ok(p.collected.has('delve_palace')); assert.equal(p.quests.palace.step, 1);
  assert.ok(!p.collected.has('scrap_5'), 'the letter isn\'t delivered yet'); assert.ok(room.players.get(s.boss) && !room.players.get(s.boss).frozen, 'Jack\'s still here, and nobody froze him');
  // no going home yet; then Jack, his letter, everybody's lines, and the sleigh home to the table
  ticks(room, 90); putL(p, D.lift[0], Y, D.lift[1]); room.message('a', { t: 'dlv', a: 'exit' }); assert.ok(p.m.y > 100, 'the sleigh comes once he\'s had his letter');
  putL(p, 0, Y, 115); room.message('a', { t: 'dlv', a: 'give' }); assert.ok(!s.pal.given, 'too far away');
  putL(p, 0, Y, 121.6); room.message('a', { t: 'dlv', a: 'give' }); assert.ok(s.pal.given); assert.ok(p.collected.has('scrap_5')); assert.equal(p.quests.palace.step, 2);
  ticks(room, 20 * 33); const said = msgs('a', 'bsay').map((m) => m.k); for (const k of ['j_intro', 'j_hand1', 'j_grow', 'j_fall', 'j_sulk', 'j_read1', 'j_read3', 's_seat', 'j_party']) assert.ok(said.includes(k), k); for (const k of said) assert.ok(BOSS_LINES[k], k);
  putL(p, D.lift[0], Y, D.lift[1]); room.message('a', { t: 'dlv', a: 'exit' }); assert.ok(p.m.y < 100 && Math.hypot(p.m.x - D.home[0], p.m.z - D.home[1]) < 1, 'home, by the table');
  const j = room.L.npcs.find((n) => n.id === 'jack_home'); put(p, FEAST.x + Math.sin(FEAST.rot) * 1.7, j.y, FEAST.z + Math.cos(FEAST.rot) * 1.7); room.message('a', { t: 'talk', npc: 'jack_home' });
  assert.ok(p.quests.palace.done, 'the end'); assert.ok(p.collected.has('jack_friend') && p.cosOwned.has('title_guest')); assert.ok(msgs('a', 'theend').length === 1);
});

test('the blizzard: behind a pillar nothing touches you; out in the open it does, but it never freezes you', () => {
  const back = (() => { const c = D.pillars[1], dx = c.x, dz = c.z - GIANT.z, l = Math.hypot(dx, dz); return [c.x + (dx / l) * 2.35, c.z + (dz / l) * 2.35]; })(); assert.ok(inCover(...back)); assert.ok(!inCover(0, 121)); assert.ok(!inCover(7.5, 126), 'not in front of it');
  for (const [spot, safe] of [[back, true], [[0, 121], false]]) {
    const { room } = mkRoom(), p = ready(room); toBoss(room, p); const s = st(room), g = s.pal.g; g.hp[0] = g.hp[1] = 0; s.phase = 3; g.mode = 'rest'; g.t = 0; p.warmth = 60; let blew = 0, lost = 0; for (let i = 0; i < 20 * 20; i++) { putL(p, spot[0], Y, spot[1]); p.invuln = 0; const w = p.warmth; room.tick(0.05); lost += Math.max(0, w - p.warmth); if (g.mode === 'blow') blew++; } assert.ok(blew > 40); if (safe) assert.equal(lost, 0, 'snug'); else assert.ok(lost > 20 && p.warmth >= 11.9 && !p.frozen, 'chilly: ' + lost);
  }
});

test('Giant Snowballs count double on the middle crystal; hands can be reached from the floor; a family gets a bigger bar', () => {
  const { room } = mkRoom(), p = ready(room); toBoss(room, p); const s = st(room), g = s.pal.g, one = g.hp.reduce((a, b) => a + b, 0); assert.equal(one, SHOW.hp.reduce((a, b) => a + b, 0)); for (const [x, z] of [[0, 120], [10, 124], [-12, 126]]) assert.ok(giantReach(x, z));
  const B = mkRoom(), a = ready(B.room), b = ready(B.room, 'b', 'Ben'); assert.ok(b); for (const q of ['g1', 'g2', 'g3', 'g4']) B.room.delve.openGate(D, q); putL(a, 3, Y, 121); putL(b, -3, Y, 121); ticks(B.room, 2); const two = st(B.room).pal.g.hp.reduce((x, y) => x + y, 0); assert.ok(two > one * 1.4 && two < one * 2, `${one} for one, ${two} for two`);
  // everybody inside gets the credit, and one letter does for all of them
  const S = st(B.room); for (let i = 0; i < 20 * 400 && !S.won; i++) { for (const [q, x] of [[a, 3], [b, -3]]) { q.warmth = 100; q.invuln = 0; const G = S.pal.g; if ((G.mode === 'slam' || G.mode === 'stuck') && S.phase < 3) putL(q, G.x + (G.x > 0 ? -4.6 : 4.6), Y, Math.max(110, G.z - 2 + x * 0.3)); else putL(q, x, Y, 121); const c = openCrystals(S)[0]; if (c && i % 11 === (q === a ? 0 : 5)) throwAt(B.room, q, c[1], c[2], c[3]); } B.room.tick(0.05); }
  assert.ok(S.won); assert.ok(a.collected.has('delve_palace') && b.collected.has('delve_palace')); ticks(B.room, 90); putL(a, 0, Y, 122); putL(b, 6, Y, 118); B.room.message('a', { t: 'dlv', a: 'give' }); assert.ok(a.collected.has('scrap_5') && b.collected.has('scrap_5'));
});

test('an encore: once he\'s your friend he puts the show on again, and there\'s no letter to give', () => {
  const { room, msgs } = mkRoom(), p = ready(room); p.quests.palace = done(); for (const k of ['delve_palace', 'scrap_5', 'jack_friend']) p.collected.add(k);
  toBoss(room, p); const s = st(room); assert.ok(msgs('a', 'bsay').some((m) => m.k === 'j_encore')); finale(room, p); assert.ok(s.won && s.pal.given, 'the sleigh is waiting'); ticks(room, 90); assert.ok(msgs('a', 'bsay').some((m) => m.k === 'j_again')); putL(p, D.lift[0], Y, D.lift[1]); room.message('a', { t: 'dlv', a: 'exit' }); assert.ok(p.m.y < 100);
});

test('Jack Frost as a character: only once he\'s your friend; bots never; five icicles in a fan', () => {
  const C = CHARACTERS.jackfrost, A = ABILITIES[C.ability]; assert.ok(PLAYABLE.includes('jackfrost') && C.unlock === 'jack_friend' && A);
  const { room, msgs } = mkRoom(); assert.notEqual(room.join('x', { name: 'Xan', char: 'jackfrost' }).char, 'jackfrost', 'not yet');
  const p = room.join('a', { name: 'Alice', char: 'jackfrost', collected: ['jack_friend'] }); assert.equal(p.char, 'jackfrost'); put(p, 0, getTerrain().heightAt(0, 30) + 0.1, 30); ticks(room, 4); const ammo = p.ammo.icicle, seq = p.seq, n0 = room.balls.length;
  room.message('a', { t: 'ability', yaw: 0, pitch: 0.1 }); assert.equal(room.balls.length - n0, A.n); assert.equal(p.ammo.icicle, ammo, 'his own icicles, not yours'); assert.equal(p.seq, seq); assert.equal(msgs('a', 'th').length, A.n, 'you see them too'); room.message('a', { t: 'ability', yaw: 0, pitch: 'zz' }); assert.equal(room.balls.length - n0, A.n, 'and then he has to wait'); assert.ok(LAUNCHERS.icicle);
  for (let k = 0; k < 8; k++) { const R = new Room({ mode: 'teamBattle', bots: 8, send: () => {}, rand: rng(k + 1) }); for (const q of R.players.values()) assert.ok(!CHARACTERS[q.char].unlock, 'no Jack among the bots'); }
});

test('words and rewards: every line is there, kind and short; the quest pays out what it says', () => {
  for (const [k, v] of Object.entries(SHOW_LINES)) { assert.ok(v.length < 110, k + ' fits'); assert.ok(!/\b(kill|die|dead|blood|hate|stupid|idiot)\b/i.test(v), k); }
  const Q = QUESTS.palace; assert.ok(COSMETICS[Q.reward.cosmetic]); assert.equal(Q.steps.length, 3); assert.ok(deepestZ(D, []) < 27);
  for (const l of [...Q.intro, ...Q.outro]) assert.ok(l.length < 330, l.slice(0, 40));
});
