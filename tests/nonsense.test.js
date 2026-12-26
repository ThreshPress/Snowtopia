// Anything can arrive over a wire: an old copy of the game, a half-finished message, somebody being clever. Whatever it
// is, the Room shrugs. (Written after "Go to the slopes" stopped the whole server in v0.44, before anybody saw it.)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Room } from '../shared/sim/Room.js';
import { rng } from '../shared/math.js';
import { RoomManager } from '../server/rooms.js';

const dir = new URL('../shared/sim/', import.meta.url), src = fs.readdirSync(dir).filter((f) => f.endsWith('.js')).map((f) => fs.readFileSync(new URL(f, dir), 'utf8')).join('\n');
const room0 = fs.readFileSync(new URL('Room.js', dir), 'utf8'), KINDS = [...new Set([...room0.slice(room0.indexOf('  message(id, m) {')).split('\n  }\n')[0].matchAll(/case '(\w+)'/g)].map((m) => m[1]))], KEYS = [...new Set([...src.matchAll(/\bm\.([a-z]\w{0,5})\b/g)].map((m) => m[1]))].filter((k) => k !== 't');
const WORDS = [...new Set([...src.matchAll(/'([a-zA-Z_]{1,14})'/g)].map((m) => m[1]))];

for (const mode of ['freeRoam', 'teamBattle']) test('forty thousand messages of nonsense: ' + mode, () => {
  const R = rng(mode.length * 7 + 5), pick = (l) => l[Math.floor(R() * l.length)], room = new Room({ mode, bots: mode === 'freeRoam' ? 0 : 4, send() {} }), L = room.L, ids = [...L.props.map((p) => p.id), ...(L.npcs || []).map((n) => n.id), ...(L.collectibles || []).map((c) => c.id), ...(L.chests || []).map((c) => c.id)].filter((x) => x !== undefined);
  room.join('a', { name: 'Ann', char: 'jingle' }); room.join('b', { name: 'Ben', char: 'frosty' }); const places = [[0, 0, 0], ...L.props.filter((_, i) => i % 9 === 0).map((p) => [p.x, p.y ?? 0, p.z]), ...(L.npcs || []).map((n) => [n.x, n.y ?? 0, n.z]), ...Object.values(L.delves || {}).map((d) => d.start || d.spawn || [d.x || 0, d.y || 1200, d.z || 0])].map((p) => p.map(Number)).filter((p) => p.length === 3 && p.every(Number.isFinite) && (mode === 'freeRoam' || p[1] < 100)); // (battles have no delves)
  const val = (d = 0) => { const k = Math.floor(R() * 12); return k < 4 ? pick(WORDS) : k === 4 ? pick(ids) : k === 5 ? Math.floor(R() * 12) : k === 6 ? (R() - 0.5) * 300 : k === 7 ? pick([null, undefined, true, false, '', -1, 1e12, NaN, '__proto__', 'constructor', 'a', 'b', 'x'.repeat(300)]) : k === 8 && d < 2 ? Array.from({ length: Math.floor(R() * 11) }, () => val(d + 1)) : k === 9 && d < 2 ? { [pick(KEYS)]: val(d + 1), x: val(2), y: val(2), z: val(2) } : k === 10 ? [(R() - 0.5) * 200, R() * 20, (R() - 0.5) * 200] : pick(WORDS); };
  for (let i = 0; i < 40000; i++) {
    const id = R() < 0.7 ? 'a' : 'b', p = room.players.get(id); if (i % 23 === 0 && p.m) { const [x, y, z] = pick(places); p.m.x = x + 1; p.m.y = y > 100 ? y : room.T.heightAt(x + 1, z); p.m.z = z; p.race = R() < 0.7 ? null : p.race; }
    const m = { t: pick(KINDS) }; if (m.t === 'goto') m.to = pick(['castle', 'slopes', 'home', 'a', 'b', pick(WORDS)]); if (R() < 0.6) m.a = pick(WORDS); if (R() < 0.4) m.k = pick(WORDS); if (R() < 0.4) m.id = R() < 0.5 ? pick(ids) : val(); for (let n = Math.floor(R() * 5); n > 0; n--) m[pick(KEYS)] = val();
    const said = JSON.stringify(m); try { room.message(id, JSON.parse(said)); if (i % 6 === 0) room.tick(1 / 20); } catch (e) { assert.fail(`${said.slice(0, 300)}\n${e.stack.split('\n').slice(0, 5).join('\n')}`); }
    assert.ok(Number.isFinite(p.m.x + p.m.y + p.m.z), 'lost: ' + said.slice(0, 300));
  }
});

test('and if one world does trip up, it goes in the log, and the others never notice', () => {
  const M = new RoomManager(); try {
    const A = M.create('freeRoam', 'world', { code: 'AAAA', bots: 0 }), B = M.create('freeRoam', 'world', { code: 'BBBB', bots: 0 }), said = [], was = console.error; console.error = (...x) => said.push(x.join(' '));
    try { A.room.tick = () => { throw new Error('oh no'); }; A.links.add('BBBB'); B.links.add('AAAA'); const t0 = B.room.time; for (let i = 0; i < 40; i++) M.tick(0.05); assert.ok(B.room.time > t0 + 1.9); assert.equal(said.length, 1, 'said once'); for (let i = 0; i < 200; i++) M.tick(0.05); assert.ok(!M.rooms.has('AAAA')); const c = { ip: '1', on(k, f) { this[k] = f; }, send() {}, close() {} }; M.connect(c); c.rec = B; c.pid = 'x'; B.room.message = () => { throw new Error('dear me'); }; c.message(JSON.stringify({ t: 'talk' })); assert.match(said.join(), /dear me/); } finally { console.error = was; }
  } finally { M.stop(); }
});
