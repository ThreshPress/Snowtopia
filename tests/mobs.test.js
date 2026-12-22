// The Cookie Knight, the Snow Mole and the Hat Bandit (v0.29, npm test).
import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../shared/sim/Room.js';
import { newMover, PhysicsWorld } from '../shared/world/physics.js';
import { MOBS } from '../shared/content/mobs.js';
import { ANIM, FLAG } from '../shared/constants.js';
import { CHARACTERS, PLAYABLE } from '../shared/content/characters.js';
import { QUESTS } from '../shared/content/quests.js';
import { COSMETICS } from '../shared/content/items.js';
import { ACHIEVEMENTS, BOUNTIES, CRIT_WORDS } from '../shared/content/progression.js';
import { MEADOW } from '../shared/world/terrain.js';
import { DELVES } from '../shared/world/delves.js';
import { rng } from '../shared/math.js';

const { knight: K, mole: M, bandit: H } = MOBS;
function mk(o = {}) {
  const out = [], room = new Room({ mode: 'freeRoam', bots: 0, thief: false, send: (to, m) => out.push({ to, m: JSON.parse(JSON.stringify(m)) }), rand: rng(o.seed || 7), ...o });
  return { room, out, msgs: (t, k) => out.filter((q) => q.m.t === t && (!k || q.m.k === k)).map((q) => q.m), clear: () => { out.length = 0; } };
}
const all = (room, mob) => [...room.players.values()].filter((p) => p.mob === mob);
// put someone somewhere (standing still, looking along yaw)
function put(room, p, x, z, yaw = 0) { p.m = newMover(x, room.world.groundAt(x, z, 60).y, z); p.yaw = yaw; p.anim = ANIM.idle; p.flags = FLAG.grounded; p.allowT = 3; }
// just one creature and one person in the world
function duel(mob, o = {}) {
  const k = mk(o), { room } = k; const c = all(room, mob)[0];
  for (const p of [...room.players.values()]) if (p !== c) room.players.delete(p.id);
  const a = room.join('a', { name: 'Al', char: 'jingle' }); a.maxWarmth = a.warmth = 1e4; c.invuln = 0;
  return { ...k, c, a };
}
// throw a snowball from (x, z) that lands on the creature's chest right away
function lob(room, a, c, fromYaw, opt = {}) {
  const d = 2.2, x = c.m.x + Math.sin(fromYaw) * d, z = c.m.z + Math.cos(fromYaw) * d, y = c.m.y + (opt.y ?? 0.7);
  a.ammo.snowball = 9; a.lastThrow = -99; a.reloadT = 0;
  const v = 26, w = opt.w || 'snowball'; a.weapons.add(w); a.ammo[w] = 9;
  room.doThrow(a, w, [x, y, z], [-Math.sin(fromYaw) * v, 1.2, -Math.cos(fromYaw) * v], opt.c || 0, ++a.seq);
  for (let i = 0; i < 4; i++) room.tickBalls(0.05);
}
const quiet = (room, sec, keep) => { for (let t = 0; t < sec; t += 0.05) { if (keep) keep(); room.tick(0.05); } };

test('who lives where: knights at the Keep and the camp, moles in the meadow, none in battles; hidden from the character menu', () => {
  const { room } = mk();
  assert.equal(all(room, 'knight').length, 3); assert.equal(all(room, 'mole').length, 3); assert.equal(all(room, 'bandit').length, 0);
  assert.equal([...room.players.values()].filter((p) => p.chief).length, 1, 'one Imp Chief');
  for (const p of all(room, 'mole')) assert.ok(Math.hypot(p.m.x - MEADOW.x, p.m.z - MEADOW.z) < MEADOW.r);
  for (const id of Object.keys(MOBS)) { assert.ok(CHARACTERS[id] && CHARACTERS[id].hidden && !PLAYABLE.includes(id)); assert.equal(CHARACTERS[id].stats.warmth, MOBS[id].warmth); }
  assert.equal(room.join('x', { name: 'X', char: 'bandit' }).char === 'bandit', false, 'nobody can join as one');
  const b = new Room({ mode: 'teamBattle', bots: 4, send: () => {}, rand: rng(1) }); for (let i = 0; i < 40; i++) b.tick(0.05);
  assert.equal([...b.players.values()].filter((p) => p.mob).length, 0);
});

test('Cookie Knight: snowballs from in front only chip the cookie; it cracks in stages and crumbles, with warm crumbs for you', () => {
  const { room, c, a, msgs } = duel('knight');
  put(room, c, 64, 86, 0); put(room, a, 64, 96, Math.PI); c.shieldUp = true; a.warmth = 50; a.maxWarmth = 100;
  const w0 = c.warmth; let n = 0;
  while (c.ck < 4 && n < 12) { c.yaw = 0; lob(room, a, c, 0); n++; }
  assert.equal(n, 4, 'four snowballs'); assert.equal(c.warmth, w0, 'he never felt a thing');
  const st = msgs('hit').filter((m) => m.f === 'cookie'); assert.deepEqual(st.map((m) => m.ck), [1, 2, 3, 4]); assert.ok(st.every((m) => m.d === 0));
  assert.equal(msgs('mob', 'broke').length, 1); assert.equal(a.warmth, 50 + K.crumbs); assert.equal(c.shieldUp, false);
  lob(room, a, c, 0); assert.ok(c.warmth < w0, 'now they land');
});
test('two fully packed snowballs crumble it; a hit in the back is a sneaky crit; while he throws, the front is open', () => {
  const { room, c, a, msgs, clear } = duel('knight'); put(room, c, 64, 86, 0); put(room, a, 64, 96, Math.PI);
  let n = 0; while (c.ck < 4 && n < 9) { c.yaw = 0; lob(room, a, c, 0, { c: 1 }); n++; } assert.equal(n, 2);
  const e = duel('knight', { seed: 9 }); put(e.room, e.c, 64, 86, 0); put(e.room, e.a, 64, 96, Math.PI); const w0 = e.c.warmth;
  lob(e.room, e.a, e.c, Math.PI); const h = e.msgs('hit').at(-1); assert.equal(h.cr, 'sneak'); assert.equal(h.d, Math.round(18 * K.sneak)); assert.equal(e.c.ck, 0); assert.ok(e.c.warmth < w0);
  e.room.mobs.go(e.c, 'wind'); e.c.shieldUp = false; lob(e.room, e.a, e.c, 0); assert.ok(e.msgs('hit').at(-1).d > 0, 'cookie down: got him');
  void msgs; void clear;
});
test('he turns slowly enough to run round, lowers the cookie before every throw, and shoves you if you hug him', () => {
  const { room, c, a, msgs } = duel('knight'); put(room, c, 64, 86, 0);
  // circling at a jog, 4.5 m out: after a few seconds you are behind him
  let ang = 0, behind = 0; c.brain.throwT = 99; c.brain.bumpT = 99;
  quiet(room, 6, () => { ang += (6.6 / 4.5) * 0.05; put(room, a, c.m.x + Math.sin(ang) * 4.5, c.m.z + Math.cos(ang) * 4.5); const w = Math.atan2(a.m.x - c.m.x, a.m.z - c.m.z) - c.yaw; if (Math.cos(w) < 0) behind++; });
  assert.ok(behind > 10, 'got behind him (' + behind + ' ticks)');
  // throwing: the shield is down for a good moment around every throw
  c.brain.throwT = 0; let down = 0; const thrown = msgs('th').length;
  quiet(room, 9, () => { put(room, a, c.m.x + Math.sin(c.yaw) * 8, c.m.z + Math.cos(c.yaw) * 8); if (!c.shieldUp) down += 0.05; });
  const th = msgs('th').length - thrown; assert.ok(th >= 2, 'threw ' + th); assert.ok(down / th > 0.9, 'open for ' + (down / th).toFixed(2) + ' s a throw');
  // hugging him: a warning, then a shove (never a freeze by itself), then he's wide open
  c.brain.throwT = 99; c.brain.bumpT = 0; const w0 = a.warmth;
  quiet(room, 2, () => { if (c.ms.k === 'guard' || c.ms.k === 'bumpw') put(room, a, c.m.x + Math.sin(c.yaw) * 1.4, c.m.z + Math.cos(c.yaw) * 1.4); });
  assert.ok(msgs('mob', 'bumpw').length >= 1 && msgs('mob', 'bump').length >= 1 && msgs('kb').length >= 1); assert.ok(w0 - a.warmth >= K.bump.dmg && w0 - a.warmth <= K.bump.dmg * 2);
});
test('without his cookie: stars, a panic, then he throws like any imp; frozen, he poofs and a new one comes', () => {
  const { room, c, a } = duel('knight'); put(room, c, 64, 86, 0); put(room, a, 64, 92, Math.PI);
  room.mobs.crumble(c, a); room.tick(0.05); assert.equal(c.anim, ANIM.dizzy); quiet(room, K.dizzy); assert.equal(c.anim, ANIM.panic);
  const d0 = Math.hypot(c.m.x - a.m.x, c.m.z - a.m.z); quiet(room, 1.2); assert.ok(Math.hypot(c.m.x - a.m.x, c.m.z - a.m.z) > d0 + 2, 'ran away');
  quiet(room, K.panic); assert.equal(c.ms.k, 'imp');
  c.invuln = 0; room.damage(c, 999, 'a', null, { x: 0, y: 0, z: 0 }); assert.ok(c.frozen); quiet(room, 2); assert.equal(all(room, 'knight').length, 0);
  quiet(room, K.respawn + 1); const n = all(room, 'knight'); assert.equal(n.length, 1); assert.equal(n[0].ck, 0);
});

test('Snow Mole: under the snow nothing hurts him; he comes to you, pops up, throws three and dives again', () => {
  const { room, c, a, msgs } = duel('mole'); put(room, a, MEADOW.x, MEADOW.z); put(room, c, MEADOW.x + 9, MEADOW.z + 9);
  const w0 = c.warmth, seen = new Set(); let far = 0, sp = 0;
  room.tick(0.05);
  quiet(room, 26, () => { put(room, a, MEADOW.x, MEADOW.z); seen.add(c.ms.k); far = Math.max(far, Math.hypot(c.m.x - MEADOW.x, c.m.z - MEADOW.z)); sp = Math.max(sp, Math.hypot(c.m.vx, c.m.vz)); assert.equal(c.anim === ANIM.under, c.under); });
  for (const s of ['under', 'rise', 'up', 'dive']) assert.ok(seen.has(s), s); assert.ok(sp < 7 && far < MEADOW.r + 6, `sp ${sp} far ${far}`);
  const ups = msgs('mob', 'up').length; assert.ok(ups >= 2, 'came up ' + ups); assert.ok(msgs('th').some((m) => m.pw === 't'), 'three at once'); assert.equal(c.warmth, w0);
  assert.ok(msgs('mob', 'rise').length >= ups - 1, 'always a warning first');
});
test('jump on the heap: boop! He is dizzy, you bounce, it counts; standing on it or strolling over does nothing', () => {
  const { room, c, a, msgs } = duel('mole'); put(room, c, MEADOW.x, MEADOW.z); room.mobs.go(c, 'under'); c.under = true; c.brain.stunT = 99;
  put(room, a, c.m.x + 0.5, c.m.z); quiet(room, 0.3, () => put(room, a, c.m.x + 0.5, c.m.z)); assert.equal(msgs('mob', 'boop').length, 0, 'just standing there');
  a.anim = ANIM.air; a.flags = 0; a.m.y = c.m.y + 1.2; room.tick(0.05); assert.equal(msgs('mob', 'boop').length, 0, 'not while you are up in the air');
  put(room, a, c.m.x + 0.9, c.m.z); room.tick(0.05);
  const b = msgs('mob', 'boop'); assert.equal(b.length, 1); assert.equal(b[0].by, 'a'); assert.equal(b[0].h, 'stomp'); assert.equal(c.ms.k, 'dizzy'); assert.equal(c.under, false);
  assert.ok(msgs('kb').some((m) => m.v[1] === M.stomp.hop), 'up you go again');
  c.invuln = 0; lob(room, a, c, 1); assert.equal(msgs('hit').at(-1).cr, 'dizzy');
  quiet(room, M.dizzy + 0.6); assert.ok(c.under, 'and back under');
  // sliding into it works too
  c.brain.stunT = 99; room.mobs.go(c, 'under'); put(room, a, c.m.x + 0.8, c.m.z); a.anim = ANIM.slide; room.tick(0.05); assert.equal(msgs('mob', 'boop').at(-1).h, 'slide');
});
test('snowballs on the heap: one packed or two quick ones knock him out; splashes and big rolling snowballs do too', () => {
  const { room, c, a, msgs } = duel('mole'); put(room, a, MEADOW.x, MEADOW.z + 12);
  const down = () => { room.mobs.go(c, 'under'); c.under = true; c.thump = 0; c.brain.stunT = 99; put(room, c, MEADOW.x, MEADOW.z); c.invuln = 0; };
  down(); lob(room, a, c, 0, { y: 0.35 }); assert.equal(msgs('hit').at(-1).f, 'mound'); assert.ok(c.under, 'one: thump'); lob(room, a, c, 0, { y: 0.35 }); assert.equal(c.ms.k, 'dizzy');
  down(); lob(room, a, c, 0, { y: 0.35, c: 1 }); assert.equal(c.ms.k, 'dizzy');
  down(); room.damage(c, 5, 'a', null, { x: 0, y: 0, z: 0 }); assert.equal(c.ms.k, 'dizzy');
  down(); const G = room.roll.balls[1]; Object.assign(G, { x: c.m.x + 1, z: c.m.z, y: c.m.y, vx: -5, vz: 0, r: 1, by: 'a', byT: room.time }); G.hit.clear(); room.roll.bowlOver(G, 5, c.m.y, [c]); assert.equal(c.ms.k, 'dizzy'); assert.equal(c.frozen, false);
  assert.equal(c.warmth, c.maxWarmth, 'none of that hurt');
});

// somebody standing out in open snow with the bandit on his way
function heist(seed = 5) {
  const k = mk({ seed }), { room } = k; for (const p of [...room.players.values()]) room.players.delete(p.id);
  const a = room.join('a', { name: 'Al', char: 'jingle' }); put(room, a, 60, 84, 0); const c = room.mobs.callBandit(a); assert.ok(c, 'found somewhere to come from');
  return { ...k, a, c };
}
test('Hat Bandit: he starts behind you and out of the way, creeps up and takes the hat; you hit him and it comes back with a reward', () => {
  const { room, a, c, msgs } = heist();
  const d = Math.hypot(c.m.x - a.m.x, c.m.z - a.m.z); assert.ok(d > H.from[0] - 1 && d < H.from[1] + 1); assert.ok(c.m.z < a.m.z, 'behind');
  let t = 0; while (!c.hat && t < 30) { put(room, a, 60, 84, 0); room.tick(0.05); t += 0.05; }
  assert.equal(c.hat, 'a', 'got it after ' + t.toFixed(1) + ' s'); assert.ok(t > 3, 'not in a flash'); assert.equal(msgs('mob', 'snatch')[0].v, 'a');
  assert.equal(room.welcome(a).players.find((p) => p.id === c.id).hv, 'a', 'someone joining sees it on his head');
  const d0 = Math.hypot(c.m.x - a.m.x, c.m.z - a.m.z); quiet(room, 2, () => put(room, a, 60, 84, 0)); assert.ok(Math.hypot(c.m.x - a.m.x, c.m.z - a.m.z) > d0 + 6, 'runs for it');
  const coins = a.coins; lob(room, a, c, 1); const hb = msgs('mob', 'hatback'); assert.equal(hb.length, 1); assert.deepEqual([hb[0].v, hb[0].w, hb[0].by], ['a', 'hit', 'a']); assert.equal(a.coins, coins + H.coins); assert.equal(c.hat, null); assert.equal(room.mobs.hats.size, 0);
  assert.equal(c.anim === ANIM.dizzy || c.ms.k === 'stumble', true); quiet(room, 12, () => put(room, a, 60, 84, 0)); assert.ok(!room.players.has(c.id), 'and off he goes');
});
test('look at him and he stands stock still; keep staring and he makes a dash for it; mittens up and he bounces off', () => {
  const { room, a, c, msgs } = heist(6); let still = 0;
  const stare = () => put(room, a, 60, 84, Math.atan2(c.m.x - 60, c.m.z - 84));
  for (let i = 0; i < 400 && !msgs('mob', 'dash').length; i++) { stare(); const x = c.m.x; room.tick(0.05); if (c.anim === ANIM.statue) { still += 0.05; assert.ok(Math.abs(c.m.x - x) < 0.2); } }
  assert.ok(msgs('mob', 'statue').length >= 1 && still > 2, 'stood still ' + still.toFixed(1)); assert.equal(msgs('mob', 'dash').length, 1);
  a.blocking = true; for (let i = 0; i < 200 && !msgs('mob', 'nope').length; i++) { stare(); a.blocking = true; a.stamina = 100; room.tick(0.05); } assert.equal(msgs('mob', 'nope').length, 1); assert.equal(c.hat, undefined);
});
test('your hat always comes back: he gets away, you leave, go home, or go down into a delve', () => {
  const back = (fn, why) => { const h = heist(8); const { room, a, c, msgs } = h; room.mobs.snatch(c, a); assert.equal(c.hat, 'a'); fn(h); assert.equal(msgs('mob', 'hatback').length, 1, why); assert.equal(msgs('mob', 'hatback')[0].w, why); assert.equal(room.mobs.hats.size, 0); };
  back(({ room, a }) => quiet(room, H.chase + 2, () => put(room, a, 60, 84, 0)), 'gone');
  back(({ room, a }) => { put(room, a, 0, 20); room.tick(0.05); }, 'home');
  back(({ room, a }) => { a.m.y = 1200; room.tick(0.05); }, 'home');
  back(({ room }) => { room.join('b', { name: 'Bo', char: 'flurry' }); room.leave('a'); room.tick(0.05); }, 'home'); // (Bo sees it vanish off his head)
});
test('a friend can save your hat, and you both get something', () => {
  const { room, a, c, msgs } = heist(9), b = room.join('b', { name: 'Bo', char: 'flurry' }); put(room, b, 62, 80, 0); room.mobs.snatch(c, a); lob(room, b, c, 2);
  const rw = msgs('reward'); assert.ok(rw.some((m) => /Al's hat back/.test(m.why || '')) && rw.some((m) => /Bo saved your hat/.test(m.why || '')), JSON.stringify(rw.map((m) => m.why)));
});
test('he only calls on people out in the wilds, one at a time, and not brand new players', () => {
  const { room, msgs } = mk({ thief: true, seed: 3 }); for (const p of [...room.players.values()]) if (p.imp) room.players.delete(p.id);
  const a = room.join('a', { name: 'Al', char: 'jingle' }); a.quests.welcome = { done: true };
  quiet(room, 200, () => put(room, a, 0, 24, 0)); assert.equal(all(room, 'bandit').length, 0, 'never in the village');
  quiet(room, 40, () => put(room, a, 60, 84, 0)); assert.ok(msgs('mob', 'snatch').length === 1 || all(room, 'bandit').length === 1); assert.ok(room.mobs.thiefT > 100);
  const n = mk({ thief: true, seed: 3 }); for (const p of [...n.room.players.values()]) if (p.imp) n.room.players.delete(p.id);
  const q = n.room.join('a', { name: 'Al', char: 'jingle' }); quiet(n.room, 225, () => put(n.room, q, 60, 84, 0)); assert.equal(all(n.room, 'bandit').length, 0, 'let them find their feet');
});
test('he can run about anywhere in the wilds for a chase without getting stuck, leaving the map or going into the village', () => {
  for (const [x, z, s] of [[60, 84, 1], [-90, 0, 2], [-70, 55, 3], [30, -95, 4], [108, 60, 5], [-60, -60, 6]]) {
    const { room } = mk({ seed: s }); for (const p of [...room.players.values()]) room.players.delete(p.id);
    const a = room.join('a', { name: 'Al', char: 'jingle' }); put(room, a, x, z, 0); let c = null; for (let i = 0; i < 6 && !c; i++) c = room.mobs.callBandit(a); if (!c) continue;
    room.mobs.snatch(c, a); let far = 0, stuck = 0, lx = c.m.x, lz = c.m.z;
    for (let t = 0; t < 20 && room.players.has(c.id); t += 0.05) { // a chaser a little slower than him
      const dx = c.m.x - a.m.x, dz = c.m.z - a.m.z, l = Math.hypot(dx, dz) || 1, st = Math.min(6.4 * 0.05, Math.max(0, l - 6)); put(room, a, a.m.x + (dx / l) * st, a.m.z + (dz / l) * st); room.tick(0.05);
      far = Math.max(far, Math.abs(c.m.x), Math.abs(c.m.z)); assert.ok(Math.hypot(c.m.x, c.m.z) > 36, 'kept out of the village'); if (c.ms.k === 'flee') { if (Math.hypot(c.m.x - lx, c.m.z - lz) < 0.05) stuck += 0.05; } lx = c.m.x; lz = c.m.z;
    }
    assert.ok(far < 150 && stuck < 3, `from ${x},${z}: far ${far.toFixed(0)}, stuck ${stuck.toFixed(1)} s`);
  }
});

test('the quest, the bounties, the achievements and their hats all hang together', () => {
  const { room, c, a } = duel('knight'); a.quests.rascals = { step: 0, n: 0, got: [] };
  put(room, c, 64, 86, 0); put(room, a, 64, 96, 0); room.mobs.crumble(c, a); assert.equal(a.quests.rascals.n, 1);
  c.invuln = 0; room.damage(c, 999, 'a', null, { x: 0, y: 0, z: 0 }); assert.equal(a.quests.rascals.n, 1, 'the same knight counts once');
  const o = room.addImp(room.L.impZones[0], false, 'knight'); o.invuln = 0; room.damage(o, 999, 'a', null, { x: 0, y: 0, z: 0 }); assert.equal(a.quests.rascals.step, 1, 'outfoxed counts too');
  const m = room.addImp(room.L.impZones[2], false, 'mole'); for (let i = 0; i < 3; i++) { m.under = true; room.mobs.boop(m, a, 'stomp'); } assert.equal(a.quests.rascals.step, 2);
  assert.ok(QUESTS.rascals.steps.every((s) => s.type !== 'mob' || MOBS[s.kind])); assert.ok(COSMETICS[QUESTS.rascals.reward.cosmetic]);
  for (const id of ['cookie_12', 'mole_15', 'hats_3']) assert.ok(COSMETICS[ACHIEVEMENTS.find((q) => q.id === id).reward.cos]); assert.ok(BOUNTIES.cookies && BOUNTIES.moles && CRIT_WORDS.sneak && CRIT_WORDS.dizzy);
});
test('a Cookie Knight each in the Wrapping Room and the Boiler Room of the Workshop; people cannot pretend to be creatures', () => {
  const z = DELVES.workshop.imps; assert.deepEqual(z.map((q) => q.knights || 0), [0, 1, 1]); assert.ok(z.every((q) => (q.knights || 0) < q.n));
  const { room, a } = duel('knight'); room.message('a', { t: 'st', s: [a.m.x, a.m.y, a.m.z, 0, 0, 0, 0, 0, ANIM.under, 4] }); assert.equal(a.anim, ANIM.idle);
  void PhysicsWorld;
});
