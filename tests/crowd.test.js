// What a family's world costs to serve (v0.47): people far from everybody are mentioned less often, nothing that matters is late, and
// a server that's had enough says so before anybody already playing slows down.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../shared/sim/Room.js';
import { TICK_RATE } from '../shared/constants.js';

const world = (n = 1) => { const got = [], r = new Room({ mode: 'freeRoam', code: 'T', bots: 0, lean: true, thief: false, send: (to, m) => { if (to === 'p0' && m.t === 's') got.push(m); } }); for (let i = 0; i < n; i++) r.join('p' + i, { name: 'A', char: 'jingle', quests: {}, collected: [] }); return { r, got, me: r.players.get('p0') }; };
const seen = (got, id) => got.filter((m) => m.p.some((q) => q[0] === id)).length;

test('near: every time. Further off: less often. Out of sight: once a second. And nobody\'s forgotten', () => {
  const { r, got } = world(1), imps = [...r.players.values()].filter((p) => p.bot); assert.ok(imps.length >= 6); const at = [10, 50, 100, 220]; for (let t = 0; t < TICK_RATE * 4; t++) { imps.slice(0, 4).forEach((p, i) => { p.m.x = r.players.get('p0').m.x + at[i]; p.m.z = r.players.get('p0').m.z; p.frozen = false; }); r.snapshot(); r.tickN++; }
  const n = imps.slice(0, 4).map((p) => seen(got, p.id) / 4); assert.deepEqual(n, [20, 10, 4, 1]); assert.equal(seen(got, 'p0') / 4, 4, 'and you hear about yourself often enough to put right a missed freeze');
});
test('two of you: always, wherever you are together; and being frozen is said at once, however far off', () => {
  const { r, got, me } = world(2), q = r.players.get('p1'); q.m.x = me.m.x + 5; q.m.z = me.m.z; for (let i = 0; i < 20; i++) { r.snapshot(); r.tickN++; } assert.equal(seen(got, 'p1'), 20);
  q.m.x = me.m.x + 120; got.length = 0; r.tickN = 1; r.snapshot(); assert.equal(seen(got, 'p1'), 0); q.frozen = true; r.tickN = 2; r.snapshot(); assert.equal(seen(got, 'p1'), 1); r.tickN = 3; r.snapshot(); assert.equal(seen(got, 'p1'), 1); q.frozen = false; r.tickN = 4; r.snapshot(); assert.equal(seen(got, 'p1'), 2);
});
test('a player on their own costs under 5 KB a second to serve (it was 11)', () => {
  let n = 0; const r = new Room({ mode: 'freeRoam', code: 'T', bots: 0, lean: true, send: (to, m) => { n += JSON.stringify(m).length; } }); r.join('p0', { name: 'A', char: 'jingle', quests: {}, collected: [] }); n = 0; for (let i = 0; i < TICK_RATE * 20; i++) r.tick(1 / TICK_RATE); assert.ok(n / 20 < 5120, (n / 20 / 1024).toFixed(1) + ' KB/s');
});
test('a server with too much to do takes no more worlds, but always one', async () => {
  const { RoomManager } = await import('../server/rooms.js'), R = new RoomManager(); clearInterval(R.timer); clearInterval(R.pinger); const log = console.log; console.log = () => {};
  const join = (code) => { const said = [], c = { ip: '1.' + code, open: true, rec: null, bucket: 99, lastRefill: Date.now(), send: (s) => said.push(JSON.parse(s)) }; R.onMessage(c, JSON.stringify({ t: 'world', code, hello: {} })); return said[0]; };
  try { const { randomFamilyCode } = await import('../shared/content/family.js'); R.load = 0.95; const codes = [...new Set(Array.from({ length: 9 }, randomFamilyCode))]; assert.equal(join(codes[0]).t, 'welcome'); assert.equal(join(codes[1]).t, 'welcome'); assert.match(join(codes[2]).msg, /busy/); assert.equal(join(codes[0]).t, 'welcome', 'family can still join a world that\'s open'); assert.equal(R.stats().busy, true); R.load = 0.3; assert.equal(join(codes[2]).t, 'welcome'); } finally { console.log = log; R.stop(); }
});
