// The Whoosh (v0.37), the penguins' underground: the slides themselves (they join up, never run into each other, and
// every hole leads somewhere), sliding down them (nobody can fall out, get stuck or go the wrong way), and the Room.
import test from 'node:test';
import assert from 'node:assert/strict';
import { getWhoosh, newSlider, stepSlider, frameAt, laneAt, slidePoint, whereabouts, onward, inRoom, isOpen, forkSigns, holes, HOLES, FINDS, FIND_IDS, RUN_IDS, WH, WHOOSH_Y } from '../shared/world/whoosh.js';
import { score } from '../tools/whoosh-layout.mjs';
import { Room } from '../shared/sim/Room.js';
import { getLayout } from '../shared/world/layout.js';
import { getTerrain } from '../shared/world/terrain.js';
import { PhysicsWorld } from '../shared/world/physics.js';
import { POCKET_Y } from '../shared/world/delves.js';

const N = getWhoosh(), hyp = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const at = (q, M, i) => [q[M][i * 3], q[M][i * 3 + 1], q[M][i * 3 + 2]];
// slide from a hole, steering by a rule, until you come out: { out, t, path, r }
function ride(hole, steer, { dt = 1 / 60, jump = () => false, y = 0 } = {}) {
  const r = newSlider('in:' + hole), path = [r.seg], ev = {}; let t = 0, last = null, big = 0, up = 0;
  while (t < 120) { const q = N.segs[r.seg]; stepSlider(r, { x: steer(r, q, t), y, jump: jump(r, q) }, dt, N); t += dt; if (r.ev) ev[r.ev] = (ev[r.ev] || 0) + 1; if (r.seg !== path.at(-1)) path.push(r.seg);
    const p = slidePoint(N.segs[r.seg], r.s, r.a, r.h, r.side); if (last) big = Math.max(big, hyp(p, last) - r.v * dt); last = p; up = Math.max(up, r.h); assert.ok(p.every(Number.isFinite) && Number.isFinite(r.v), 'a number went wrong'); if (r.ev === 'out') return { out: N.segs[r.seg].hole, t, path, r, ev, big, up }; }
  assert.fail('never came out: ' + path.join(' > ') + ' at ' + r.s.toFixed(0));
}
const lean = (turns) => (r, q) => { if (!(q.next && q.next.length === 2) || r.s < q.L - 70) return 0; const k = path0(q) ? turns[0] : turns[1]; return r.side ? (k === 'R' ? 0.2 : -0.2) : k === 'R' ? 0.9 : -0.9; }, path0 = (q) => ['falls', 'roots', 'lake'].includes(q.id);

test('the slides: six ways in, twelve to choose from, six ways out, and each piece starts exactly where the last one stopped', () => {
  assert.equal(N.list.length, 24); assert.equal(HOLES.length, 6);
  for (const h of HOLES) { assert.ok(N.segs['in:' + h.id], h.id); assert.ok(N.segs['out:' + h.id], h.id); }
  for (const q of N.list) {
    if (!q.next) { assert.equal(q.way, 'out'); continue; }
    q.next.forEach(([to, lane], i) => { const c = N.segs[to], side = q.next.length === 2 ? (i ? 1 : -1) : 0, a = slidePoint(q, q.L, 0, 0, side), b = slidePoint(c, 0, 0, 0, lane); assert.ok(hyp(a, b) < 0.12, `${q.id} > ${to}: a step of ${hyp(a, b).toFixed(2)} m`); const t = at(q, 'T', q.n - 1), u = at(c, 'T', 0); assert.ok(t[0] * u[0] + t[1] * u[1] + t[2] * u[2] > 0.995, `${q.id} > ${to}: a kink`); });
  }
  for (const id of RUN_IDS) { const into = N.list.filter((q) => q.next && q.next.some(([t]) => t === id)).flatMap((q) => q.next.filter(([t]) => t === id).map(([, l]) => l)); assert.deepEqual(into.sort(), [-1, 1], id + ': one from each side'); }
});

test('nothing runs into anything else, and no bend is tighter than you could slide', () => {
  const s = score(N, 'quiet'); assert.deepEqual(s.hit, {}, 'something is too close to something');
  for (const q of N.list) { for (let i = 2; i < q.n - 2; i++) { const F = [at(q, 'T', i), at(q, 'U', i), at(q, 'R', i)]; for (const v of F) assert.ok(Math.abs(Math.hypot(...v) - 1) < 1e-6); assert.ok(Math.abs(F[0][0] * F[1][0] + F[0][1] * F[1][1] + F[0][2] * F[1][2]) < 1e-6, 'up leans'); const k = Math.hypot(...at(q, 'K', i)); assert.ok(1 / k > (q.stick[i] ? 5 : 11), `${q.id} at ${i}: a bend of ${(1 / k).toFixed(1)} m`); if (i > 2) { const u = at(q, 'U', i), w = at(q, 'U', i - 1); assert.ok(u[0] * w[0] + u[1] * w[1] + u[2] * w[2] > 0.93, q.id + ': it twists too fast at ' + i); } } }
  for (const q of N.list) for (let i = 0; i < q.n; i++) assert.ok(q.P[i * 3 + 1] > WHOOSH_Y + 5 && WHOOSH_Y > POCKET_Y + 150, 'too near the delves');
});

test('each cavern: the slide goes in and out through its walls away from the joins, with room for your head', () => {
  for (const id of RUN_IDS) { const q = N.segs[id], O = q.room; assert.ok(O.s0 > WH.split + 4 && O.s1 < q.L - WH.split - 4, id + ': the wall is at a join'); for (let s = O.s0 + 2; s < O.s1 - 2; s += 2) { const F = frameAt(q, s), top = [0, 1, 2].map((k) => F.P[k] + F.U[k] * 2.6); assert.ok(inRoom(O, ...F.P) < 1, `${id} at ${s}: outside`); if (s > O.s0 + 9 && s < O.s1 - 9) assert.ok(inRoom(O, ...top) < 0.985, `${id} at ${s}: your head's in the roof`); } assert.ok(isOpen(q, (O.s0 + O.s1) / 2)); }
  assert.ok(N.segs.falls.marks.some((m) => m.kind === 'loop') && N.segs.ship.marks.some((m) => m.kind === 'loop'), 'loops'); assert.ok(N.segs.lost.marks.some((m) => m.kind === 'cork') && N.segs.carousel.marks.some((m) => m.kind === 'cork'), 'corkscrews');
  // upside down at the top of a loop, and in the middle of a corkscrew
  for (const id of RUN_IDS) for (const m of N.segs[id].marks) if (m.kind === 'loop' || m.kind === 'cork') { let lo = 1; for (let s = m.s0; s < m.s1; s += 0.5) lo = Math.min(lo, frameAt(N.segs[id], s).U[1]); assert.ok(lo < -0.97, `${id}: the ${m.kind} never goes right over (${lo.toFixed(2)})`); }
});

test('two leans take you from any hole to any of four, one of them never where you started, and all six can be reached', () => {
  const all = new Set();
  for (const h of HOLES) { const out = new Set(); for (const t of ['LL', 'LR', 'RL', 'RR']) { const q = ride(h.id, lean(t)); out.add(q.out); all.add(q.out); assert.equal(q.path.length, 5); assert.ok(q.t > 26 && q.t < 62, `${h.id} ${t}: ${q.t.toFixed(0)} s`); } assert.equal(out.size, 4, h.id + ' leads to ' + [...out]); }
  assert.equal(all.size, 6);
  for (const id of RUN_IDS) { const S = forkSigns(N, N.segs[id]); assert.ok(S.left && S.right && S.left !== S.right); }
});

test('nobody can fall out, get stuck or be thrown about, whatever they do with their thumbs', () => {
  const R = (() => { let s = 7; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
  for (let k = 0; k < 60; k++) { let x = 0, until = 0; const h = HOLES[k % 6].id, q = ride(h, (r, c, t) => { if (t > until) { x = R() * 2.4 - 1.2; until = t + R() * 1.5; } return Math.max(-1, Math.min(1, x)); }, { jump: () => R() < 0.03, y: k % 3 - 1, dt: [1 / 120, 1 / 60, 1 / 30][k % 3] }); assert.ok(q.t < 70, 'it took ' + q.t.toFixed(0)); assert.ok(q.big < 1.1, `a jerk of ${q.big.toFixed(2)} m (${q.path.join(' > ')})`); assert.ok(q.up < 7.5, 'too high: ' + q.up.toFixed(1)); }
  // held hard over all the way, either way
  for (const x of [-1, 1]) for (const h of HOLES) { const q = ride(h.id, () => x); assert.ok(q.big < 1.1, h.id + ' ' + q.big.toFixed(2)); }
  // the same at any frame rate, near enough
  const a = ride('summit', lean('LR'), { dt: 1 / 120 }), b = ride('summit', lean('LR'), { dt: 1 / 30 }); assert.deepEqual(a.path, b.path); assert.ok(Math.abs(a.t - b.t) < 1.5, 'a different ride at 30 frames a second: ' + (a.t - b.t).toFixed(2));
});

test('jumps: you always come down on the far side; a trick in the air is a push when you land', () => {
  for (const id of RUN_IDS) for (const k of N.segs[id].kicks) for (const v of [14, 20, 28, 38]) { const r = newSlider(id, k.s - 1); r.v = v; let tr = 0; for (let i = 0; i < 400 && r.seg === id && !(r.s > k.s + k.gap + 1 && r.h === 0); i++) { stepSlider(r, { x: 0, y: 0, jump: r.h > 0.45 && !tr++ }, 1 / 60, N); if (r.s > k.s + 0.6 && r.s < k.s + k.gap) assert.ok(r.h > 0.15, `${id}: on the ice over the gap at ${v} m/s`); } assert.ok(r.boost > 0 && r.flips === 1, `${id} at ${v} m/s: no trick`); }
});

test('a swipe a little too early still does the trick, but a hop on its own is only a hop', () => {
  for (const id of RUN_IDS) for (const k of N.segs[id].kicks) for (const early of [-3, -1, 0.3, 1]) { const r = newSlider(id, k.s - 6); r.v = 20; let tr = 0; for (let i = 0; i < 400 && r.seg === id && !(r.s > k.s + k.gap + 1 && r.h === 0); i++) stepSlider(r, { x: 0, y: 0, jump: r.s > k.s + early && !tr++ }, 1 / 60, N); assert.equal(r.flips, 1, `${id}: swiped ${early} m from the edge`); }
  const r = newSlider('in:village', 12); let n = 0; for (let i = 0; i < 90; i++) stepSlider(r, { x: 0, y: 0, jump: !n++ }, 1 / 60, N); assert.equal(r.flips, 0); assert.equal(r.h, 0);
});

test('the starlight is where you can get at it, and following it gets you most of it', () => {
  let n = 0; for (const q of N.list) { n += q.glints.length; for (const g of q.glints) { assert.ok(Math.abs(g.a) < 1.2 && g.s > 0 && g.s < q.L); assert.equal(laneAt(q, g.s), 0, q.id + ': starlight where the slides part'); } for (const c of q.curtains) assert.ok(!isOpen(q, c.s) && laneAt(q, c.s) === 0); }
  assert.ok(n > 500, 'only ' + n);
  let got = 0, of = 0; const r = newSlider('in:hamlet'); for (let i = 0; i < 6000; i++) { const q = N.segs[r.seg], c = q.glints.find((g, k) => g.s > r.s + 2 && !r.got.has(k)); const s0 = r.seg; stepSlider(r, { x: c && c.s - r.s < 30 ? Math.max(-1, Math.min(1, (c.a - r.a) * 1.6 - r.w * 0.05)) : 0, y: 0 }, 1 / 60, N); if (r.seg !== s0) of += N.segs[s0].glints.length; if (r.ev === 'out') break; } got = r.n; assert.ok(got > of * 0.6, `${got} of ${of}`);
  assert.equal(FINDS.length, 6); for (const id of RUN_IDS) { const f = N.segs[id].find; assert.ok(f && FIND_IDS.includes(f.id), id); assert.ok(f.s > N.segs[id].room.s0 && f.s < N.segs[id].room.s1); assert.ok(!frameAt(N.segs[id], f.s).stick, id + ': upside down is no place for a rolling pin'); }
});

test('the Room can always tell which piece of slide somebody is on from where they are', () => {
  for (const q of N.list) for (let s = 1; s < q.L - 1; s += 7) for (const a of [-1.1, 0, 0.9]) { const side = laneAt(q, s) > 0 ? (a >= 0 ? 1 : -1) : 0, p = slidePoint(q, s, a, 0, side), w = whereabouts(N, ...p, q.id, Math.max(0, s - 6), 40); assert.ok(w, `${q.id} ${s}: lost`); const d = onward(N, q.id, s, w.seg, w.s); assert.ok(Math.abs(d) < 1.6 || Math.abs(d + 0) < 1.6, `${q.id} ${s}: ${w.seg} ${w.s}`); if (w.seg === q.id && laneAt(q, s) === 0) assert.ok(Math.abs(w.a - a) < 0.2, `${q.id} ${s} ${a}: ${w.a}`); }
  assert.equal(whereabouts(N, 0, 0, 0, 'falls', 10, 40), null);
});

test('up top: every hole stands on clear ground, you can walk up to it, and it throws you somewhere you can stand', () => {
  const L = getLayout(), T = getTerrain(), W = new PhysicsWorld(L, T);
  assert.equal(L.props.filter((p) => p.type === 'whooshHole').length, 6);
  for (const h of holes()) {
    let ways = 0; for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2, x = h.x + Math.sin(a) * 2.1, z = h.z + Math.cos(a) * 2.1, q = W.pushOut(x, T.heightAt(x, z) + 0.8, z, 0.4); if (Math.hypot(q[0] - x, q[1] - z) < 0.1 && Math.abs(T.heightAt(x, z) - h.y) < 0.8) ways++; } assert.ok(ways >= 10, `${h.id}: only ${ways} ways up to it`);
    for (const d of [4, 5, 6, 7]) { const x = h.x + Math.sin(h.rot) * d, z = h.z + Math.cos(h.rot) * d, q = W.pushOut(x, T.heightAt(x, z) + 0.8, z, 0.4); assert.ok(Math.hypot(q[0] - x, q[1] - z) < 0.6, `${h.id}: you'd land in something ${d} m out`); assert.ok(T.heightAt(x, z) > h.y - 2.5, `${h.id}: off a cliff`); }
  }
});

function join(over = {}) { const out = []; const room = new Room({ mode: 'freeRoam', bots: 0, thief: false, send: (id, m) => out.push([id, m]) }); room.join('a', { name: 'Ann', char: 'jingle', ...over }); return { room, out, p: room.players.get('a') }; }
const put = (p, x, z, y) => { p.m.x = x; p.m.z = z; p.m.y = y ?? getTerrain().heightAt(x, z); };

test('the Room: in at a hole, all the way down with the real moves, and out of another one', () => {
  const { room, out, p } = join(), h = holes()[0]; put(p, h.x + 30, h.z); room.message('a', { t: 'whoosh', a: 'in', h: 'village' }); assert.equal(p.race || null, null, 'from too far away');
  put(p, h.x + 2, h.z); room.message('a', { t: 'whoosh', a: 'in', h: 'nowhere' }); assert.equal(p.race || null, null); room.message('a', { t: 'whoosh', a: 'in', h: 'village' }); assert.ok(p.race && p.race.whoosh); assert.ok(p.m.y > WHOOSH_Y);
  const r = newSlider('in:village'), go = lean('RL'); let t = 0, acc = 0, seen = new Set();
  while (p.race && t < 90) { const dt = 1 / 60; t += dt; if (room.time >= p.race.t0) stepSlider(r, { x: go(r, N.segs[r.seg]), y: 0 }, dt, N); acc += dt; if (acc > 1 / 15) { acc = 0; const [x, y, z] = slidePoint(N.segs[r.seg], r.s, r.a, r.h, r.side); room.message('a', { t: 'st', s: [x, y, z, 0, 0, 0, 0, 0, 7, 0] }); if (p.race) { seen.add(p.race.seg); assert.ok(onward(N, p.race.seg, p.race.s, r.seg, r.s) < 2, `the Room lost them: ${p.race.seg} ${p.race.s.toFixed(0)}, really ${r.seg} ${r.s.toFixed(0)}`); } } room.tick(dt); }
  assert.ok(!p.race, 'still down there'); assert.equal(seen.size, 5); const end = out.filter(([, m]) => m.t === 'whoosh' && m.k === 'out').at(-1)[1]; assert.equal(end.h, N.segs[r.seg].hole); assert.ok(end.n >= r.n * 0.85 && end.n <= r.n * 1.1 + 5, `starlight: the Room says ${end.n}, you caught ${r.n}`);
  const H = holes().find((c) => c.id === end.h); assert.ok(Math.hypot(p.m.x - H.x, p.m.z - H.z) < 2 && p.m.y < 60); assert.ok(p.collected.has('whoosh_lake') && p.collected.has('whoosh_first'));
});

test('the Room: no jumping ahead, no going back up, no snowballs down there, and nobody is left behind', () => {
  const { room, p } = join(), h = holes()[1]; put(p, h.x + 2, h.z); room.message('a', { t: 'whoosh', a: 'in', h: 'summit' }); for (let i = 0; i < 70; i++) room.tick(1 / 60);
  const send = (seg, s) => { const [x, y, z] = slidePoint(N.segs[seg], s, 0); room.message('a', { t: 'st', s: [x, y, z, 0, 0, 0, 0, 0, 7, 0] }); };
  send('in:summit', 120); assert.ok(p.race.s < 10, 'a hundred metres in a moment'); send('lost', 60); assert.equal(p.race.seg, 'in:summit'); send('in:summit', 4); assert.ok(p.race.s > 3 && p.race.s < 5);
  room.message('a', { t: 'throw', w: 'snowball', d: [0, 0, 1], c: 0 }); assert.equal(room.balls ? [...(room.balls.values ? room.balls.values() : room.balls)].filter((b) => b.owner === 'a').length : 0, 0);
  for (let i = 0; i < 60 * 155; i++) room.tick(1 / 60); assert.ok(!p.race, 'stuck for ever'); assert.ok(Math.hypot(p.m.x - h.x, p.m.z - h.z) < 3);
  const f = join(); put(f.p, h.x + 2, h.z); f.p.frozen = true; f.room.message('a', { t: 'whoosh', a: 'in', h: 'summit' }); assert.ok(!f.p.race, 'frozen solid');
  const b = new Room({ mode: 'teamBattle', bots: 0, send() {} }); b.join('a', { name: 'Ann', char: 'jingle' }); const q = b.players.get('a'); put(q, h.x + 2, h.z); b.message('a', { t: 'whoosh', a: 'in', h: 'summit' }); assert.ok(!q.race, 'in the middle of a battle');
});

test('the lost things: picked up as you go by, once each, and Stationmaster Flapjack says thank you with a cap', () => {
  const { room, out, p } = join(), fl = getLayout().npcs.find((n) => n.id === 'flapjack'); p.quests.welcome = { step: 3, n: 0, done: true, got: [] };
  put(p, fl.x + 1, fl.z); room.message('a', { t: 'talk', npc: 'flapjack' }); assert.equal(out.at(-1)[1].offer, 'whoosh'); room.message('a', { t: 'accept', q: 'whoosh' }); assert.equal(p.quests.whoosh.step, 0);
  for (const f of FINDS) { const q = N.segs[f.run], S = q.find.s; p.race = { whoosh: true, from: 'summit', seg: f.run, s: S - 4, a: f.a, h: 0, side: 0, t: room.time - 0.3, t0: room.time - 5, n: 0, runs: [] }; const miss = slidePoint(q, S - 1.5, -f.a); assert.ok(room.whoosh.moved(p, ...miss)); const hit = slidePoint(q, S + 1, f.a); p.race.t -= 0.2; assert.ok(room.whoosh.moved(p, ...hit)); assert.ok(p.collected.has(f.id), f.name); }
  p.race = null; assert.equal(p.quests.whoosh.step, 1, 'all six'); put(p, fl.x + 1, fl.z); room.message('a', { t: 'talk', npc: 'flapjack' }); assert.ok(p.quests.whoosh.done); assert.ok(p.cosOwned.has('hat_station')); assert.ok(p.collected.has('whoosh_crew'));
  // sliding past the wrong side of it doesn't count
  const g = join(); const q = N.segs.falls, f = q.find; g.p.race = { whoosh: true, from: 'summit', seg: 'falls', s: f.s - 6, a: -f.a, h: 0, side: 0, t: g.room.time - 0.5, t0: 0, n: 0, runs: [] }; g.room.whoosh.moved(g.p, ...slidePoint(q, f.s + 4, -f.a)); assert.ok(!g.p.collected.has(f.id));
});
