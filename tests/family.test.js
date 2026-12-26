// Family worlds and castle battles (v0.18): picture codes, the team circles outside Glacier Keep (countdown,
// teams, the game picked, the battle horn), going to a friend or the castle, coming back from a battle, and
// battle rooms that play one match and send everyone home.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../shared/sim/Room.js';
import { COUNT, ALL_ON, HORN_CD, WAIT_MAX } from '../shared/sim/castle.js';
import { FLAG } from '../shared/constants.js';
import { CIRCLES, CASTLE_SPOT, circleAt } from '../shared/world/castle.js';
import { PICS, isFamilyCode, normFamilyCode, randomFamilyCode, codePics, codeWords } from '../shared/content/family.js';
import { rng } from '../shared/math.js';

const mkRoom = (opts = {}) => {
  const inbox = [];
  const room = new Room({ mode: 'freeRoam', bots: 0, rand: rng(11), send: (to, m) => inbox.push({ to, m }), ...opts });
  const msgs = (id, t) => inbox.filter((x) => x.to === id && x.m.t === t).map((x) => x.m);
  return { room, inbox, msgs };
};
const stand = (room, p, x, z) => { p.m.x = x; p.m.z = z; p.m.y = room.T.heightAt(x, z); };
const run = (room, secs) => { for (let i = 0; i < secs * 30; i++) room.tick(1 / 30); };

test('family codes are four pictures a child can read out, and survive being typed or pasted', () => {
  assert.equal(PICS.length, 20);
  assert.equal(new Set(PICS.map((p) => p[0])).size, 20, 'one letter per picture');
  assert.equal(new Set(PICS.map((p) => p[2])).size, 20, 'every picture has its own name');
  const r = rng(3), seen = new Set();
  for (let i = 0; i < 200; i++) { const c = randomFamilyCode(r); assert.ok(isFamilyCode(c)); seen.add(c); }
  assert.ok(seen.size > 190, 'codes differ');
  assert.equal(normFamilyCode('bc-df '), 'BCDF');
  assert.equal(normFamilyCode('BCDA'), null, 'A is not a picture');
  assert.equal(normFamilyCode('BCD'), null);
  assert.deepEqual(codePics('BCDF').map((p) => p.name), ['Penguin', 'Star', 'Mitten', 'Moon']);
  assert.equal(codeWords('BCDF'), 'Penguin · Star · Mitten · Moon');
});

test('the team circles: stand in one and a countdown starts; everyone on makes it short; stepping off stops it', () => {
  const { room, msgs } = mkRoom();
  const a = room.join('a', { name: 'Alice', char: 'jingle' }), b = room.join('b', { name: 'Bob', char: 'waddles' });
  assert.equal(circleAt(CIRCLES.frost.x, CIRCLES.frost.z), 'frost');
  stand(room, a, CIRCLES.peppermint.x, CIRCLES.peppermint.z); stand(room, b, 0, 0);
  run(room, 1);
  const cb = msgs('b', 'cb').at(-1);
  assert.ok(cb.n > COUNT - 2 && cb.n <= COUNT, `a long countdown while family can still come: ${cb.n}`);
  assert.deepEqual(cb.on, [['a', 'peppermint']]);
  stand(room, b, CIRCLES.frost.x + 0.5, CIRCLES.frost.z);
  run(room, 0.5);
  assert.ok(msgs('a', 'cb').at(-1).n <= ALL_ON, 'everyone in the world is on a circle: it starts soon');
  // both step off: it stops
  stand(room, a, 0, 0); stand(room, b, 0, 0);
  run(room, 0.2);
  assert.equal(msgs('a', 'cb').at(-1).n, 0);
  run(room, ALL_ON + 1);
  assert.equal(msgs('a', 'match').length, 0, 'no battle without anyone on the circles');
});

test('when the countdown ends, everyone on the circles goes to the battle on their circle\'s team (locally: no ticket)', () => {
  const { room, msgs } = mkRoom();
  const a = room.join('a', { name: 'Alice', char: 'jingle' });
  room.message('a', { t: 'cmode', mode: 'freezeTag' }); // too far from the castle to choose
  stand(room, a, CIRCLES.frost.x, CIRCLES.frost.z);
  room.message('a', { t: 'cmode', mode: 'capturePresent' });
  room.message('a', { t: 'cmode', mode: 'freeRoam' }); // not a battle
  run(room, ALL_ON + 0.5);
  const m = msgs('a', 'match');
  assert.equal(m.length, 1);
  assert.deepEqual({ mode: m[0].mode, team: m[0].team, local: m[0].local, code: m[0].code }, { mode: 'capturePresent', team: 'frost', local: 1, code: null });
  assert.equal(msgs('a', 'cb').at(-1).n, 0, 'the circles are free again');
});

test('a frozen player on a circle doesn\'t count, and nor does anyone who has dropped out', () => {
  const { room, msgs } = mkRoom();
  const a = room.join('a', { name: 'Alice', char: 'jingle' }), b = room.join('b', { name: 'Bob', char: 'waddles' });
  stand(room, a, CIRCLES.frost.x, CIRCLES.frost.z); a.frozen = true;
  run(room, 0.3);
  assert.equal(msgs('b', 'cb').at(-1).n, 0);
  a.frozen = false; room.disconnect('b');
  run(room, 0.3);
  assert.ok(msgs('a', 'cb').at(-1).n <= ALL_ON, 'Bob dropped out, so Alice is "everyone"');
});

test('online: the world asks for a battle room and hands out tickets; late arrivals join the battle that\'s on', () => {
  const asked = [], late = [];
  const { room, msgs } = mkRoom({
    onMatch: (mode, entries) => { asked.push({ mode, entries }); return { code: 'abc234', tickets: Object.fromEntries(entries.map((e) => [e.id, 'tk-' + e.id])) }; },
    onMatchJoin: (code, team) => { late.push([code, team]); return 'tk-late'; },
  });
  const a = room.join('a', { name: 'Alice', char: 'jingle' }), b = room.join('b', { name: 'Bob', char: 'waddles' });
  stand(room, a, CIRCLES.peppermint.x, CIRCLES.peppermint.z); stand(room, b, CIRCLES.frost.x, CIRCLES.frost.z);
  run(room, ALL_ON + 0.5);
  assert.equal(asked.length, 1);
  assert.deepEqual(asked[0].entries.map((e) => e.team).sort(), ['frost', 'peppermint']);
  assert.deepEqual(msgs('a', 'match')[0], { t: 'match', mode: 'teamBattle', team: 'peppermint', code: 'abc234', ticket: 'tk-a', local: 0 });
  assert.equal(msgs('b', 'match')[0].ticket, 'tk-b');
  assert.ok(msgs('a', 'cb').at(-1).live, 'everyone can see a battle is on');
  // Cleo arrives and steps on a circle: straight into the battle that's on (no new countdown)
  const c = room.join('c', { name: 'Cleo', char: 'flurry' });
  stand(room, c, CIRCLES.frost.x, CIRCLES.frost.z);
  run(room, 0.3);
  assert.deepEqual(late, [['abc234', 'frost']]);
  assert.equal(msgs('c', 'match')[0].ticket, 'tk-late');
  assert.equal(msgs('c', 'match')[0].late, 1);
  // the battle finishes: the circles open again
  room.castle.matchOver();
  assert.equal(msgs('c', 'cb').at(-1).live, null);
});

test('nobody to talk to and nothing to pick up is within reach of a battle circle (Sergeant Sleet used to stand in one)', () => {
  const { room } = mkRoom(), L = room.L, clear = (q, reach, what) => { for (const team of ['peppermint', 'frost']) { const c = CIRCLES[team], d = Math.hypot(q.x - c.x, q.z - c.z); assert.ok(q.delve || d > CIRCLES.r + reach + 0.5, `${what} ${q.id} is ${d.toFixed(1)} m from the ${team} circle`); } };
  for (const n of L.npcs) if (n.y < 100) clear(n, n.talkR || 3.6, 'villager');
  for (const c of L.chests) clear(c, 3.05, 'chest'); for (const c of L.presents) clear(c, 1.7, 'present'); for (const c of L.collectibles) clear(c, 2, 'collectible');
  const s = L.npcs.find((n) => n.id === 'sergeant'); assert.ok(Math.hypot(s.x - CASTLE_SPOT.x, s.z - CASTLE_SPOT.z) > 2.3, 'and nobody arrives on top of him');
  // straight up the path from the village to him, and on to the Keep: never through a circle
  for (let z = 20; z < 47; z += 0.25) for (const x of [-1, 0, 1]) assert.equal(circleAt(x, z), null);
});

test('nobody is pulled into a battle while they\'re talking, in a menu or looking at a reward: the countdown waits', () => {
  const { room, msgs } = mkRoom(), a = room.join('a', { name: 'Alice', char: 'jingle' }), c = CIRCLES.frost; stand(room, a, c.x, c.z);
  run(room, 1); assert.ok(room.castle.t > 0 && room.castle.t < ALL_ON); a.flags |= FLAG.busy; run(room, 60);
  assert.equal(msgs('a', 'match').length, 0, 'a whole minute of reading'); assert.deepEqual(msgs('a', 'cb').at(-1).w, ['a']); assert.equal(msgs('a', 'cb').at(-1).n, ALL_ON, 'and all of the time left after it');
  a.flags &= ~FLAG.busy; run(room, ALL_ON - 0.3); assert.equal(msgs('a', 'match').length, 0); assert.equal(msgs('a', 'cb').at(-1).w, undefined); run(room, 0.6); assert.equal(msgs('a', 'match').length, 1, 'then off you go');
  // busy before the countdown even starts; and from the very moment you say hello, before your screen has said anything
  const q = mkRoom(), b = q.room.join('b', { name: 'Bob', char: 'waddles' }); b.flags |= FLAG.busy; stand(q.room, b, c.x, c.z); run(q.room, 30); assert.equal(q.msgs('b', 'match').length, 0); assert.equal(q.room.castle.t, 0);
  b.flags &= ~FLAG.busy; run(q.room, ALL_ON - 0.2); const s = q.room.L.npcs.find((n) => n.id === 'sergeant'); stand(q.room, b, s.x + 1, s.z); q.room.message('b', { t: 'talk', npc: 'sergeant' }); assert.ok(q.msgs('b', 'dialog').length); stand(q.room, b, c.x, c.z); run(q.room, 0.6); assert.equal(q.msgs('b', 'match').length, 0);
});

test('but one person\'s menu can\'t hold everybody up for ever: they go without them, and they can hop in after', () => {
  const joined = [], { room, msgs } = mkRoom({ onMatch: (mode, es) => { joined.push(...es.map((e) => e.id)); return { code: 'ZZZZZ', tickets: Object.fromEntries(es.map((e) => [e.id, 't' + e.id])) }; }, onMatchJoin: () => 'late' });
  const a = room.join('a', { name: 'Alice', char: 'jingle' }), b = room.join('b', { name: 'Bob', char: 'waddles' }); stand(room, a, CIRCLES.frost.x, CIRCLES.frost.z); stand(room, b, CIRCLES.peppermint.x, CIRCLES.peppermint.z);
  b.flags |= FLAG.busy; run(room, WAIT_MAX - 1); assert.equal(joined.length, 0, 'waiting for Bob'); run(room, ALL_ON + 2); assert.deepEqual(joined, ['a']); run(room, 5); assert.equal(msgs('b', 'match').length, 0, 'still reading');
  b.flags &= ~FLAG.busy; run(room, 0.5); assert.equal(msgs('b', 'match').length, 1); assert.equal(msgs('b', 'match')[0].late, 1);
});

test('the battle horn calls everyone else in the world (and has to warm up again)', () => {
  const { room, msgs } = mkRoom();
  room.join('a', { name: 'Alice', char: 'jingle' }); room.join('b', { name: 'Bob', char: 'waddles' });
  room.message('a', { t: 'horn' });
  assert.equal(msgs('b', 'horn').length, 1);
  assert.equal(msgs('b', 'horn')[0].by, 'Alice');
  assert.equal(msgs('a', 'horn').length, 0, 'not to yourself');
  room.message('b', { t: 'horn' });
  assert.equal(msgs('a', 'horn').length, 0, 'still warming up');
  run(room, HORN_CD + 0.5);
  room.message('b', { t: 'horn' });
  assert.equal(msgs('a', 'horn').length, 1);
});

test('go to the castle, or to a friend (beside them, on the same floor); the server moves you', () => {
  const { room, msgs } = mkRoom();
  const a = room.join('a', { name: 'Alice', char: 'jingle' }), b = room.join('b', { name: 'Bob', char: 'waddles' });
  room.message('a', { t: 'goto', to: 'castle' });
  const tp = msgs('a', 'tp')[0];
  assert.ok(tp && Math.hypot(tp.p[0] - CASTLE_SPOT.x, tp.p[2] - CASTLE_SPOT.z) < 2, 'at the castle circles');
  assert.ok(Math.abs(a.m.x - tp.p[0]) < 0.01 && a.allowT > 1, 'the server moved you and allows the jump');
  // Bob is up on the belfry walk? Put him on open snow by the lake shore and go to him
  stand(room, b, 60, 10); b.yaw = 0;
  run(room, TP_WAIT);
  room.message('a', { t: 'goto', to: 'b' });
  const tp2 = msgs('a', 'tp')[1];
  assert.ok(tp2, 'teleported');
  const d = Math.hypot(tp2.p[0] - 60, tp2.p[2] - 10);
  assert.ok(d > 1 && d < 2.2 && Math.abs(tp2.p[1] - b.m.y) < 0.6, `beside Bob: ${d.toFixed(2)} m away`);
  // no hopping about every frame, and not while frozen
  room.message('a', { t: 'goto', to: 'castle' });
  assert.equal(msgs('a', 'tp').length, 2);
  run(room, TP_WAIT); a.frozen = true;
  room.message('a', { t: 'goto', to: 'castle' });
  assert.equal(msgs('a', 'tp').length, 2);
});
const TP_WAIT = 2.2;

test('back from a battle you arrive at the castle circles; in a battle you\'re on your circle\'s team', () => {
  const { room } = mkRoom();
  const a = room.join('a', { name: 'Alice', char: 'jingle', at: 'castle' });
  assert.ok(Math.hypot(a.m.x - CASTLE_SPOT.x, a.m.z - CASTLE_SPOT.z) < 3, `arrived at ${a.m.x.toFixed(1)},${a.m.z.toFixed(1)}`);
  const { room: battle } = mkRoom({ mode: 'teamBattle', bots: 8, oneMatch: true });
  for (const [id, team] of [['x', 'frost'], ['y', 'frost'], ['z', 'frost']]) assert.equal(battle.join(id, { name: id, char: 'jingle', team }).team, team);
  const bots = [...battle.players.values()].filter((p) => p.bot);
  assert.equal(battle.players.size, 8, 'bots fill the teams');
  assert.ok(bots.every((p) => p.name.startsWith('Bot ')), 'and are labelled as bots');
  const count = (t) => [...battle.players.values()].filter((p) => p.team === t).length;
  assert.equal(count('frost'), 4); assert.equal(count('peppermint'), 4);
});

test('a castle battle plays one match, then sends everyone back (it doesn\'t start again)', () => {
  const { room, msgs } = mkRoom({ mode: 'teamBattle', bots: 4, oneMatch: true });
  room.join('a', { name: 'Alice', char: 'jingle', team: 'peppermint' });
  room.endMatch('peppermint', 'limit');
  const end = msgs('a', 'end')[0];
  assert.equal(end.back, 1);
  assert.equal(end.next, 12);
  run(room, 12.5);
  assert.equal(msgs('a', 'back').length, 1);
  assert.equal(room.state, 'ended', 'no new match');
  run(room, 5);
  assert.equal(msgs('a', 'back').length, 1, 'said once');
  // an ordinary battle room still goes round again
  const { room: r2, msgs: m2 } = mkRoom({ mode: 'teamBattle', bots: 4 });
  r2.join('a', { name: 'Alice', char: 'jingle' });
  r2.endMatch('frost', 'limit');
  assert.equal(m2('a', 'end')[0].back, 0);
  run(r2, 17);
  assert.equal(r2.state, 'playing');
});
