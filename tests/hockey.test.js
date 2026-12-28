// Snow puck hockey at Waddle Gardens (v0.49): coming and going, the puck, goals, saves, the big puck, golden goals,
// snowballs, family on either side, and whether it's a good game.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../shared/sim/Room.js';
import { getLayout } from '../shared/world/layout.js';
import { getTerrain } from '../shared/world/terrain.js';
import { rng } from '../shared/math.js';
import { RINK, GOAL, PUCK, HOCKEY as H, BENCH, NAMES, TEAMS, towards, spotOf, worth, boards, stepPuck, aimShot, atStick } from '../shared/world/hockey.js';
import { CHARACTERS, PLAYABLE } from '../shared/content/characters.js';
import { ANIM } from '../shared/constants.js';
import { loose } from '../tools/loose.mjs';
import { GB } from '../client/js/engine/geometry.js';
import * as M from '../client/js/assets/procedural/hockey.js';

const L = getLayout(), T = getTerrain(), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const mk = (seed = 3) => { const inbox = [], room = new Room({ mode: 'freeRoam', bots: 0, thief: false, rand: rng(seed), send: (to, m) => inbox.push({ to, m }) }); return { room, inbox, msgs: (id, t, k) => inbox.filter((x) => x.to === id && x.m.t === t && (!k || x.m.k === k)).map((x) => x.m) }; };
const at = (p, x, z, y = -1) => { p.m.x = x; p.m.z = z; p.m.y = y; p.m.vx = p.m.vy = p.m.vz = 0; };
const ticks = (room, s, dt = 0.05) => { for (let i = 0; i < s / dt; i++) room.tick(dt); };
const sit = (room, id, team) => { const p = room.players.get(id), B = BENCH[team]; at(p, B.x, B.z + 1); room.message(id, { t: 'hk', a: 'join', team, w: 0 }); return p; };
const someone = (room, id, name) => { const p = room.join(id, { name, char: 'jingle' }); room.tick(0.05); return p; };
const go = (room) => { for (let i = 0; i < 400 && room.hockey.g && room.hockey.g.k !== 'play'; i++) room.tick(0.05); assert.equal(room.hockey.g.k, 'play'); };
// clear the ice: every penguin and goalie out of the way, so one thing can be tried at a time
const empty = (g) => { for (const m of g.men) if (!m.id) { m.down = 99; m.x = RINK.x; m.z = RINK.z + RINK.hd - 1; m.vx = m.vz = 0; } for (const K of g.keep) { K.down = 99; K.z = RINK.z + (K.z > RINK.z ? 1.4 : -1.4); } };
const give = (g, m) => { g.who = m.k; g.last = m.k; m.safe = 9; };

test('the rink: flat ice, a goal at each end, a way in from the village side, and its place is its own', () => {
  for (let x = -RINK.hw; x <= RINK.hw; x += 2) for (let z = -RINK.hd; z <= RINK.hd; z += 2) { assert.equal(T.surfaceAt(RINK.x + x, RINK.z + z), 'ice'); assert.ok(Math.abs(T.heightAt(RINK.x + x, RINK.z + z) + 1) < 0.02); }
  const on = (q) => Math.abs(q.x - RINK.x) < RINK.hw - 1 && Math.abs(q.z - RINK.z) < RINK.hd - 1; for (const q of [...L.chests, ...L.npcs, ...L.presents, ...L.stations, ...L.collectibles]) assert.ok(!on(q) || (q.y ?? 0) > 5, `${q.id || q.name || q.kind} is on the ice`);
  for (const p of L.props) assert.ok(!on(p) || ['rinkLines', 'rinkBoards'].includes(p.type), p.type + ' is on the ice');
  for (const t of TEAMS) { const B = BENCH[t]; assert.ok(Math.hypot(B.x - RINK.x, B.z - RINK.z) < 18); assert.ok(NAMES[t]); }
});

test('the puck: slides true, comes off the boards slower, never gets out, picks snow up as it goes, and goes in the goal', () => {
  const r = rng(11);
  for (let i = 0; i < 400; i++) { const a = r() * 6.3, v = 6 + r() * 19, p = { x: RINK.x + (r() - 0.5) * 34, z: RINK.z + (r() - 0.5) * 18, vx: Math.cos(a) * v, vz: Math.sin(a) * v, r: PUCK.r0 + r() * 0.5 }, r0 = p.r; let goal = null; for (let k = 0; k < 200 && goal === null; k++) { goal = stepPuck(p, 0.05).goal; assert.ok(Math.abs(p.x - RINK.x) <= RINK.hw + 0.9 && Math.abs(p.z - RINK.z) <= RINK.hd + 0.01, 'out of the rink'); if (goal !== null) { assert.ok(Math.abs(p.z - RINK.z) < GOAL.w / 2); assert.equal(goal, p.x < RINK.x ? 0 : 1); } } assert.ok(p.r > r0 && p.r <= PUCK.r1); if (goal === null) assert.ok(Math.hypot(p.vx, p.vz) < 1.5, 'it stops in the end'); }
  const s = { x: RINK.x + RINK.hw + 3, z: RINK.z + RINK.hd + 3, vx: 1, vz: 1 }; boards(s, 0.4); assert.ok(Math.abs(s.x - RINK.x) < RINK.hw && Math.abs(s.z - RINK.z) < RINK.hd, 'the corners are round');
  assert.equal(worth(PUCK.r0), 1); assert.equal(worth(PUCK.big), 2);
});

test('a throw is a shot: straight if you meant it, helped a little if you nearly did, a pass if you\'re looking at a friend, and never turned round', () => {
  const gx = RINK.x + RINK.hw, x = RINK.x + 8, z = RINK.z + 3, mid = Math.atan2(gx - x, RINK.z - z);
  const s = aimShot(x, z, mid + 0.02, 0, []); assert.equal(s.a, mid + 0.02); assert.equal(s.v, H.shot);
  const crosses = (a) => z + Math.cos(a) / Math.sin(a) * (gx - x) - RINK.z; const near = aimShot(x, z, mid + 0.3, 0, []); assert.ok(Math.abs(crosses(near.a)) < GOAL.w / 2, 'pulled inside the post'); const far = aimShot(x, z, mid + 0.9, 0, []); assert.equal(far.a, mid + 0.9, 'that wasn\'t at the goal');
  const f = { x: x - 6, z: z - 7, vx: 0, vz: 0 }, p = aimShot(x, z, Math.atan2(f.x - x, f.z - z) + 0.15, 0, [f]); assert.equal(p.pass, 0); assert.ok(p.v < H.shot); assert.ok(Math.abs(wrap(p.a - Math.atan2(f.x - x, f.z - z))) < 0.02);
  for (let i = 0; i < 300; i++) { const y = Math.random() * 6.28 - 3.14, q = aimShot(RINK.x + Math.random() * 30 - 15, RINK.z + Math.random() * 18 - 9, y, i % 2, [f]); assert.ok(Math.abs(wrap(q.a - y)) < 0.7, 'not where you were looking'); }
  const [sx, sz] = atStick(0, 0, 0); assert.ok(sx === 0 && sz > H.stick);
});

test('walk up to a bench and you\'re in: penguins make up the numbers, three people a side, and leaving gives the place back', () => {
  const { room, msgs } = mk(), a = someone(room, 'a', 'Ann'); at(a, 0, 10); room.message('a', { t: 'hk', a: 'join', team: 'peppermint' }); assert.ok(!a.hk && !room.hockey.g, 'not from the village');
  sit(room, 'a', 'peppermint'); assert.deepEqual(a.hk, { k: 0, team: 0 }); const g = room.hockey.g; assert.equal(g.k, 'join'); assert.equal(msgs('a', 'hk', 'game').length, 1); assert.equal(g.men.filter((m) => !m.id).length, 5); assert.ok(Math.abs(a.m.x - spotOf(0, 0)[0]) < 0.1, 'and on your spot');
  room.message('a', { t: 'hk', a: 'join', team: 'frost' }); assert.equal(a.hk.team, 0, 'one side at a time');
  for (const [id, n] of [['b', 'Ben'], ['c', 'Cat'], ['d', 'Dot'], ['e', 'Eve']]) someone(room, id, n); sit(room, 'b', 'peppermint'); sit(room, 'c', 'peppermint'); const d = sit(room, 'd', 'peppermint'); assert.ok(!d.hk); assert.equal(msgs('d', 'hk', 'full').length, 1); sit(room, 'd', 'frost'); assert.equal(d.hk.team, 1, 'there\'s room on the other side');
  assert.equal(msgs('e', 'hk').length, 0, 'nobody in the village is bothered'); at(room.players.get('e'), RINK.x, RINK.z - 16); ticks(room, 0.5); const news = msgs('e', 'hk', 'game'); assert.equal(news.length, 1, 'somebody who walks up hears the score, once'); assert.deepEqual(news[0].s, [0, 0]); assert.equal(news[0].st, g.k); assert.ok(msgs('e', 'hks').length > 2, 'and can watch');
  room.message('b', { t: 'hk', a: 'leave' }); assert.ok(!room.players.get('b').hk); assert.equal(g.men.filter((m) => !m.id).length, 3); assert.equal(msgs('b', 'hk', 'off').length, 1);
  at(room.players.get('c'), 40, 40); ticks(room, 0.2); assert.ok(!room.players.get('c').hk, 'wandered off'); room.leave('d'); room.message('a', { t: 'hk', a: 'leave' }); ticks(room, 0.2); assert.equal(room.hockey.g, null, 'nobody left, so it\'s over');
});

test('skate into the puck and it\'s yours, throw and it\'s a shot; carrying it in counts; a goal is a goal', () => {
  const { room, msgs } = mk(), a = someone(room, 'a', 'Ann'); sit(room, 'a', 'peppermint'); go(room); const g = room.hockey.g, P = g.puck; empty(g); assert.ok(msgs('a', 'hk', 'face').length && msgs('a', 'hk', 'drop').length);
  P.x = RINK.x + 5; P.z = RINK.z; P.vx = P.vz = 0; g.who = -1; at(a, RINK.x + 3.4, RINK.z); a.yaw = Math.PI / 2; ticks(room, 0.1); assert.equal(g.who, 0); const [sx, sz] = atStick(a.m.x, a.m.z, a.yaw, P.r); ticks(room, 0.05); assert.ok(Math.hypot(P.x - sx, P.z - sz) < 0.1, 'on the end of your stick');
  // (what a throw does while you've got it is the client's business; the Room only takes a shot from whoever has the puck)
  room.message('a', { t: 'hk', a: 'shoot', y: 'x' }); assert.equal(g.who, 0); room.message('a', { t: 'hk', a: 'shoot', y: Math.PI / 2 }); assert.equal(g.who, -1); assert.ok(P.vx > 15); ticks(room, 1.2); assert.deepEqual(g.score, [1, 0]); const m = msgs('a', 'hk', 'goal').pop(); assert.equal(m.team, 0); assert.equal(m.by, 0); assert.equal(m.n, 1); assert.equal(m.h, 1); assert.ok(msgs('a', 'reward').some((q) => q.quiet));
  room.message('a', { t: 'hk', a: 'shoot', y: 1 }); assert.ok(g.k !== 'play', 'no shooting while everybody\'s dancing'); go(room); empty(g); give(g, g.men[0]); at(a, RINK.x + RINK.hw - 0.6, RINK.z + 0.2); a.yaw = Math.PI / 2; ticks(room, 0.1); assert.deepEqual(g.score, [2, 0], 'skated in with it');
});

test('a goalie in the way is a save, one that\'s been bowled over isn\'t; and a big puck counts double', () => {
  const { room, msgs } = mk(), a = someone(room, 'a', 'Ann'); sit(room, 'a', 'peppermint'); go(room); const g = room.hockey.g, P = g.puck, K = g.keep[1]; empty(g); K.down = 0; K.z = RINK.z;
  const shot = () => { give(g, g.men[0]); at(a, RINK.x + 10, RINK.z); a.yaw = Math.PI / 2; ticks(room, 0.05); room.message('a', { t: 'hk', a: 'shoot', y: Math.PI / 2 }); ticks(room, 1); };
  shot(); assert.deepEqual(g.score, [0, 0]); assert.equal(msgs('a', 'hk', 'save').length, 1); assert.equal(g.saves[1], 1);
  room.balls.push({ key: 'a:1', owner: 'a', team: a.team, w: 'snowball', x: K.x - 2, y: -0.3, z: K.z, vx: 22, vy: 0, vz: 0, r: 0.16, g: 0.1, bounce: 0, dmg: 1, splash: 0, knock: 0, age: 0 }); ticks(room, 0.15); assert.ok(K.down > 0); assert.equal(msgs('a', 'hk', 'down').pop().g, 1);
  P.r = PUCK.big + 0.05; K.down = 9; K.z = RINK.z + 1.7; shot(); assert.deepEqual(g.score, [2, 0]); assert.equal(msgs('a', 'hk', 'goal').pop().n, 2);
});

test('a snowball bowls over a penguin who\'s got the puck, never a friend; and nobody on the ice is ever frozen', () => {
  const { room, msgs } = mk(), a = someone(room, 'a', 'Ann'), b = someone(room, 'b', 'Ben'), c = someone(room, 'c', 'Cat'); sit(room, 'a', 'peppermint'); sit(room, 'b', 'frost'); go(room); const g = room.hockey.g, foe = g.men.find((m) => !m.id && m.team === 1), pal = g.men.find((m) => !m.id && m.team === 0);
  const ball = (o, t, n) => { room.balls.push({ key: o.id + ':' + n, owner: o.id, team: o.team, w: 'snowball', x: t.x - 1.6, y: -0.35, z: t.z, vx: 22, vy: 0, vz: 0, r: 0.16, g: 0.1, bounce: 0, dmg: 30, splash: 0, knock: 0, age: 0 }); ticks(room, 0.15); };
  empty(g); foe.down = 0; foe.x = RINK.x - 4; foe.z = RINK.z; give(g, foe); at(a, RINK.x - 14, RINK.z + 6); at(b, RINK.x + 14, RINK.z + 6); ball(a, foe, 1); assert.ok(foe.down > 0); assert.equal(g.who, -1, 'and the puck\'s loose'); assert.equal(msgs('a', 'hk', 'down').pop().m, foe.k);
  pal.down = 0; pal.x = RINK.x - 6; pal.z = RINK.z - 5; ball(a, pal, 2); assert.ok(!(pal.down > 0), 'not your own side');
  for (let i = 0; i < 30; i++) { ball(a, b.m, 10 + i); at(b, RINK.x + 14, RINK.z + 6); ball(c, b.m, 100 + i); at(b, RINK.x + 14, RINK.z + 6); if (room.hockey.g.k !== 'play') break; } assert.ok(!b.frozen && !a.frozen); assert.equal(b.anim === ANIM.frozen, false);
});

test('time runs out: whoever\'s ahead wins; level, and the next goal wins it; first to five is over at once; then again, or off', () => {
  const { room, msgs } = mk(), a = someone(room, 'a', 'Ann'); sit(room, 'a', 'peppermint'); go(room); const g = room.hockey.g, P = g.puck; g.left = 0.1; empty(g); P.x = RINK.x; P.z = RINK.z + 5; P.vx = P.vz = 0; g.who = -1; at(a, RINK.x - 10, RINK.z - 6); ticks(room, 0.3); assert.ok(g.gold && g.k === 'play'); assert.equal(msgs('a', 'hk', 'gold').length, 1); assert.equal(worth(P.r), 2, 'a giant puck for it');
  empty(g); give(g, g.men[0]); at(a, RINK.x + RINK.hw - 0.6, RINK.z); a.yaw = Math.PI / 2; ticks(room, 0.1); ticks(room, H.party); assert.equal(g.k, 'over'); const m = msgs('a', 'hk', 'over').pop(); assert.equal(m.win, 0); assert.equal(m.star, 0); ticks(room, 2.5); assert.ok(msgs('a', 'reward').some((q) => /won the hockey/.test(q.why || ''))); assert.ok(a.collected.has('au_hockey'));
  room.message('a', { t: 'hk', a: 'again' }); ticks(room, 0.1); assert.equal(g.k, 'face'); assert.deepEqual(g.score, [0, 0]); go(room); g.score = [0, 4]; empty(g); g.last = g.men.find((q) => q.team === 1).k; g.who = -1; P.x = RINK.x - RINK.hw + 1.5; P.z = RINK.z; P.vx = -20; P.vz = 0; ticks(room, 0.4); assert.equal(g.score[1], 5); ticks(room, H.party + 0.2); assert.equal(g.k, 'over'); assert.equal(msgs('a', 'hk', 'over').pop().win, 1); ticks(room, 2); assert.ok(msgs('a', 'reward').some((q) => /good game/.test(q.why || '')), 'something for playing, too');
  ticks(room, H.end + 0.5); assert.equal(room.hockey.g, null); assert.ok(!a.hk);
});

test('family on both sides, and penguins that suit whoever\'s playing: gentle at first, better as you win, kinder when you\'re behind', () => {
  const { room } = mk(), a = someone(room, 'a', 'Ann'); sit(room, 'a', 'peppermint'); const g = room.hockey.g, H2 = room.hockey; const first = H2.level(1); g.lv = 4; const last = H2.level(1); assert.ok(last.v > first.v && last.keep > first.keep && last.miss < first.miss && last.steal < first.steal); g.lv = 0; g.score = [0, 3]; assert.ok(H2.level(1).v < first.v, 'eases off'); g.score = [0, 0];
  someone(room, 'b', 'Ben'); sit(room, 'b', 'frost'); assert.deepEqual(H2.level(0), H2.level(1), 'fair, with people on both sides');
  const top = Math.max(...PLAYABLE.map((c) => CHARACTERS[c].stats.speed)); assert.ok(last.v < 12 * top, 'nobody out there is faster than a person');
});

test('a good game: somebody who can only just steer has a fair chance, and it\'s over in a few minutes', () => {
  const match = (skill, w, seed) => {
    const { room, msgs } = mk(seed), r = rng(seed * 7 + 1), a = someone(room, 'a', 'Ann'); at(a, BENCH.peppermint.x, BENCH.peppermint.z + 1); room.message('a', { t: 'hk', a: 'join', team: 'peppermint', w }); let t = 0, vx = 0, vz = 0, held = 0; const dt = 0.05;
    while (!msgs('a', 'hk', 'over').length && t < 500) { t += dt; const g = room.hockey.g, me = g.men[0], P = g.puck; let tx = RINK.x, tz = RINK.z; const sp = 8 * skill + 2; if (g.k === 'play') { if (g.who === 0) { held += dt; tx = RINK.x + RINK.hw - 6; tz = RINK.z + Math.sin(t) * 5; if (Math.hypot(RINK.x + RINK.hw - a.m.x, RINK.z - a.m.z) < 11 && held > 0.6 && r() < 0.08 + skill * 0.1) { room.message('a', { t: 'hk', a: 'shoot', y: Math.atan2(RINK.x + RINK.hw - a.m.x, RINK.z + (g.keep[1].z > RINK.z ? -1 : 1) * 1.4 * skill - a.m.z) + (r() - 0.5) * (0.5 - skill * 0.35) }); held = 0; } } else { held = 0; tx = P.x + P.vx * 0.2; tz = P.z + P.vz * 0.2; } }
      const d = Math.hypot(tx - a.m.x, tz - a.m.z) || 1, k = Math.min(1, dt * 4), v = sp * Math.min(1, d / 1.5); vx += ((tx - a.m.x) / d * v - vx) * k; vz += ((tz - a.m.z) / d * v - vz) * k; a.m.x += vx * dt; a.m.z += vz * dt; a.m.vx = vx; a.m.vz = vz; if (Math.hypot(vx, vz) > 0.5) a.yaw = Math.atan2(vx, vz); void me; room.tick(dt); }
    const m = msgs('a', 'hk', 'over').pop(); assert.ok(m, 'it never ended'); return { win: m.win === 0, s: m.s, t }; };
  const few = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((s) => match(0.25, 0, s)), won = few.filter((q) => q.win).length, goals = few.reduce((n, q) => n + q.s[0] + q.s[1], 0) / few.length, long = Math.max(...few.map((q) => q.t));
  assert.ok(won >= 3 && won <= 9, `a beginner won ${won} of 10`); assert.ok(goals > 2.5 && goals < 9, goals + ' goals a game'); assert.ok(long < 420, 'the longest took ' + long.toFixed(0) + ' s');
});

test('its models are all there and in one piece each: skaters, goalies, flippers, sticks, the puck, hats, the numbers', () => {
  const say = (n, g, eps) => assert.deepEqual(loose(g, { eps }).map((f) => `${n} ${f.at.map((v) => v.toFixed(2))} gap ${f.gap.toFixed(3)} ${f.col}`), [], n);
  for (const t of TEAMS) for (const n of ['skaterGeo', 'goalieGeo', 'stickGeo']) say(n + ' ' + t, M[n](GB, t)); for (const n of ['flipperGeo', 'puckGeo', 'hatGeo']) say(n, M[n](GB)); assert.ok(M.puckRing(GB).p.length > 100);
  for (const [a, b, l, gold] of [[0, 0, 180, false], [12, 3, 59, false], [4, 4, 0, true]]) { const g = new GB(); M.digits(g, a, b, l, gold); assert.ok(g.p.length > 100 && g.p.every(Number.isFinite)); }
});
