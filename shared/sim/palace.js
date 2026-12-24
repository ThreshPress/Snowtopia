// The Frost Palace's rules (v0.34; layout and sums in shared/world/palace.js). The Room decides all of it: which way
// the mirrors face, who bumps into a dancer, the giant's fists, and when the letter's delivered.
//
// The last fight is Jack's grand finale: a giant ice statue of himself, and him up on its shoulder, conducting.
//   slam    a shadow on the floor, then a fist. It sticks: the crystal on the back of the hand is the thing to hit.
//   sweep   (once one hand's gone, or now and then) an arm swept low across the floor: jump it.
// With both hands gone he grows them back, for the biggest finish of all, and everybody you've helped comes through
// the roof: Thunderpaw and Big Bjorn hold his arms, and the crystal in his chest is wide open. He blows blizzards:
// duck behind a pillar. Last crystal gone, the statue falls to bits and there's Jack, sitting in a heap of snow.
// He isn't frozen or chased off. Somebody gives him his letter.
import { PALACE, PALACE_Y, GIANT, giantReach, inCover, traceLight, mirrorsAtStart, dancerAt, DANCERS } from '../world/palace.js';
import { dw } from '../world/delves.js';
import { ANIM } from '../constants.js';

const r2 = (v) => Math.round(v * 100) / 100;
export const SHOW = {
  name: 'Jack Frost', kind: 'The Grand Finale', char: 'jack', hit: [2.0, 0.6],
  warmth: 400, perExtra: 0,                     // (the bar is the three crystals together: hp + more for each extra person)
  hp: [140, 150, 420], more: [85, 90, 250],    // (the middle one takes a few of his blizzards)
  rise: 3.4, wait: [0, 1.5, 1.15], warn: [0, 1.45, 1.2], stuck: [0, 3.7, 3.3], hurt: 1.5,
  slam: { r: 2.5, dmg: 14, kick: 7.5 }, ring: { speed: 7.5, r: 8.5, band: 0.75, dmg: 6, kick: 4.5 },
  sweep: { warn: 1.3, dur: 1.25, x: 12.5, r: 1.7, dmg: 12, kick: 9 },
  friends: 5.6, breath: { rest: 3.4, inhale: 1.7, blow: 2.7, every: 0.55, dmg: 4, kick: 6.5 },
  heaps: 3, heapEvery: 4.6, big: 2,             // Giant Snowballs, handed down by the Waddle Gang (they count double)
  fall: 3.2,
};
export const SHOW_LINES = {
  j_intro: 'Brrr-illiant! An audience! Welcome to my GRAND FINALE!',
  j_encore: 'You came BACK? For another show? Oh, brrr-illiant!',
  j_hand1: 'Hey! I spent a WEEK on that hand!',
  j_hand2: 'No matter! The show must go ON!',
  j_grow: 'And NOW... the BIGGEST finish the North has EVER seen!',
  j_taunt1: 'A hundred winters of practice! Do you like it?',
  j_taunt2: 'Look at it! It\'s got my nose and everything!',
  j_taunt3: 'Nobody EVER comes to see my work. You\'re the first!',
  j_who: 'What? Who... why are they helping YOU?',
  j_brr: 'Deep breath... and...',
  j_heart: 'Not the heart! It took me AGES!',
  j_fall: 'Oh... oh no... no no no... TIMBERRR!',
  j_sulk: 'All right. Show\'s over. You can go home now. Everybody always goes home.',
  j_read1: '"Dear Jack Frost..." That\'s me. That\'s my piece. It only ever said my name.',
  j_read2: '"You are invited..." ...Invited? ME?',
  j_read3: 'It was all cocoa. I thought somebody was being mean. A hundred winters, and it was an INVITATION.',
  s_seat: 'We kept your seat, Jack. Every single year. It\'s the one with the best view of the tree.',
  j_party: '...Is there cake? THERE\'S CAKE? What are we WAITING for? To the sleigh!',
  j_again: 'Best show yet! Same time tomorrow? I\'ll build him TALLER.',
  t_help: 'HRRRMMM! Snowballs? I INVENTED snowballs!',
  b_help: 'TIMBERRR-RIFIC! I\'ve got this arm! Go for the middle!',
  g_help: 'Keep it DOWN in here! HWOOOONK!',
  p_help: 'WATCH THIS! ...oof. Did you SEE that?',
};

export const freshPalace = () => ({ mirrors: mirrorsAtStart, lit: 0, danceStop: 0, bump: {}, g: null, given: false, heapT: 0, heapN: 0, sulkT: 0 });
export function pubPalace(s) {
  const q = s.pal, o = { mi: q.mirrors, dt: q.danceStop ? r2(q.danceStop) : 0, gv: q.given ? 1 : 0 };
  if (q.g) o.gh = q.g.hp.map((h, i) => r2(Math.max(0, h) / q.g.max[i]));
  return o;
}

// a snowball turned a mirror (once the way's open they stay put)
export function mirrorHit(dv, D, i, owner) {
  const s = dv.st[D.id], q = s.pal; if (i === undefined || !D.mirrors[i]) return;
  if (s.open[D.mirrorGate]) return;
  q.mirrors ^= 1 << i;
  const T = traceLight(q.mirrors), was = q.lit; q.lit = T.lit.length;
  dv.fx(D, 'mirror', { i, by: owner.id, n: q.lit });
  if (q.lit > was) dv.room.reward(owner, { xp: 15 }, q.lit === D.crystals.length ? 'Light everywhere!' : 'A crystal lit up!');
  if (q.lit === D.crystals.length) dv.openGate(D, D.mirrorGate); else dv.sync(D);
}

export function tickPalace(dv, D, inside) {
  const R = dv.room, s = dv.st[D.id], q = s.pal, [ox, oy, oz] = D.origin;
  // the dancers don't look where they're going (they haven't had to, for a hundred winters)
  if (!s.boilers[0]) {
    const people = inside.filter(({ at }) => at.room.id === 'waltz');
    if (people.length) for (let i = 0; i < DANCERS; i++) {
      const [x, z] = dancerAt(i, R.time);
      for (const { p } of people) {
        if (p.frozen || p.invuln > 0 || (q.bump[p.id] || 0) > R.time) continue;
        const dx = p.m.x - ox - x, dz = p.m.z - oz - z, d = Math.hypot(dx, dz);
        if (d > D.dance.hit || p.m.y - oy > PALACE_Y + 2.6) continue;
        q.bump[p.id] = R.time + 1.1;
        const chill = Math.max(0, Math.min(D.dance.chill, p.warmth - 12));
        if (chill > 0) R.damage(p, chill, null, null, { x: p.m.x, y: p.m.y + 1, z: p.m.z });
        R.knock(p, (dx / (d || 1)) * D.dance.kick, 3.4, (dz / (d || 1)) * D.dance.kick);
        dv.fx(D, 'bump', { i, id: p.id });
      }
    }
  } else if (!q.danceStop) { q.danceStop = R.time; dv.sync(D); }
  if (s.boss) dv.tickChunks(D, inside);
}

// a closer look at something; the golden frame opens the way to the throne room
export function look(dv, p, at, i) {
  const D = at.D, L = (D.looks || [])[i]; if (!L || Math.hypot(at.lx - L.x, at.lz - L.z) > L.r + 0.8) return;
  dv.fx(D, 'look', { i, by: p.id });
  if (L.gate) dv.openGate(D, L.gate);
}

// ---------------------------------------------------------------- the grand finale
export function startShow(dv, D, p, n, encore) {
  const s = dv.st[D.id], max = SHOW.hp.map((h, i) => h + SHOW.more[i] * (Math.min(4, n) - 1));
  s.pal.g = { hp: [...max], max, mode: 'rise', t: 0, wait: 1, last: '', hand: 0, waves: [], tauntT: 14, volley: 0, encore };
  p.maxWarmth = p.warmth = max.reduce((a, b) => a + b, 0); p.invuln = 1e6;
  perch(D, p); p.m.vx = p.m.vy = p.m.vz = 0;
}
function perch(D, p) { const [x, y, z] = dw(D, ...GIANT.jack); p.m.x = x; p.m.y = y; p.m.z = z; p.m.grounded = true; }
const alive = (g) => [0, 1].filter((k) => g.hp[k] > 0);

export function showTick(dv, D, p, dt) {
  const R = dv.room, s = dv.st[D.id], q = s.pal, g = q.g, [ox, oy, oz] = D.origin; if (!g) return;
  p.m.vx = p.m.vy = p.m.vz = 0; p.flags = 4; g.t += dt;
  if (s.won) return after(dv, D, p, dt);
  perch(D, p); p.anim = ANIM.idle;
  const inside = dv.humansIn(D).filter(({ at }) => at.room.id === 'throne'), T = inside.map((h) => h.p).filter((v) => !v.frozen && v.invuln <= 0.8), near = dv.nearest(p, T);
  if (near) p.yaw = Math.atan2(near.m.x - p.m.x, near.m.z - p.m.z);
  const go = (mode, more) => { g.mode = mode; g.t = 0; Object.assign(g, more); }, ph = s.phase;
  tickRing(dv, D, inside);
  g.tauntT -= dt; if (g.tauntT <= 0 && ph < 3 && g.mode === 'idle') { g.tauntT = 15 + R.rand() * 6; dv.say(p, ['j_taunt1', 'j_taunt2', 'j_taunt3'][Math.floor(R.rand() * 3)]); }
  if (g.mode === 'rise') { if (g.t >= SHOW.rise) go('idle', { wait: 0.6 }); return; }
  if (g.mode === 'friends') { if (g.t >= SHOW.friends) { go('rest'); q.heapT = 0.4; dv.fx(D, 'heart'); } return; }
  if (ph === 3) return finish(dv, D, p, inside, T, dt, go);
  if (g.mode === 'idle') {
    if (!T.length) return;
    g.wait -= dt; if (g.wait > 0) return;
    const up = alive(g), by = T.filter((v) => giantReach(v.m.x - ox, v.m.z - oz));
    if (!by.length) {
      // nobody in reach: Jack flicks a few icicles your way himself, till somebody comes closer
      if (g.volley <= 0) g.volley = 3;
      g.volley--; dv.throwIcicle(p, T[Math.floor(R.rand() * T.length)], (g.volley - 1) * 0.2); g.wait = g.volley > 0 ? 0.28 : 2.2; return;
    }
    const t = by[Math.floor(R.rand() * by.length)], hand = up.length === 2 ? (t.m.x - ox < 0 ? 0 : 1) : up[0];
    if (g.last !== 'sweep' && g.last !== '' && R.rand() < (ph === 2 ? 0.45 : 0.28)) {
      const dir = hand ? -1 : 1, z = Math.max(118.5, Math.min(129.5, t.m.z - oz));
      go('sweep', { last: 'sweep', hand, dir, z, hit: new Set() }); dv.fx(D, 'sweep', { h: hand, z: r2(z), dir, in: SHOW.sweep.warn, ft: SHOW.sweep.dur });
    } else {
      // (where you'll be in a moment, if you keep going; never on the pillars)
      let x = Math.max(-14, Math.min(14, t.m.x - ox + t.m.vx * 0.35)), z = Math.max(110, Math.min(130.5, t.m.z - oz + t.m.vz * 0.35));
      if (!giantReach(x, z)) { x = t.m.x - ox; z = t.m.z - oz; }
      for (const c of D.pillars) { const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz) || 1; if (d < c.r + 1.7) { x = c.x + (dx / d) * (c.r + 1.7); z = c.z + (dz / d) * (c.r + 1.7); } }
      go('slam', { last: 'slam', hand, x, z }); dv.fx(D, 'slam', { h: hand, x: r2(x), z: r2(z), in: SHOW.warn[ph] });
    }
  } else if (g.mode === 'slam') {
    if (g.t < SHOW.warn[ph]) return;
    for (const { p: v } of inside) {
      const dx = v.m.x - ox - g.x, dz = v.m.z - oz - g.z, d = Math.hypot(dx, dz);
      if (d > SHOW.slam.r || v.m.y - oy > PALACE_Y + 3) continue;
      struck(dv, p, v, SHOW.slam.dmg, dx, dz, d, SHOW.slam.kick);
    }
    g.waves.push({ x: g.x, z: g.z, t0: R.time, hit: new Set(inside.filter(({ p: v }) => Math.hypot(v.m.x - ox - g.x, v.m.z - oz - g.z) <= SHOW.slam.r).map((h) => h.p.id)) });
    go('stuck', { dur: SHOW.stuck[ph] }); dv.fx(D, 'thud', { h: g.hand, x: r2(g.x), z: r2(g.z), dur: g.dur });
  } else if (g.mode === 'sweep') {
    const W = SHOW.sweep, u = (g.t - W.warn) / W.dur; if (u < 0) return;
    const x = g.dir * (-W.x + 2 * W.x * Math.min(1, u));
    for (const { p: v } of inside) {
      if (g.hit.has(v.id) || Math.abs(v.m.x - ox - x) > W.r || Math.abs(v.m.z - oz - g.z) > 1.75) continue;
      if (R.time - (v.lastAirT ?? -9) < 0.3 || v.m.y - oy > PALACE_Y + 0.7) { g.hit.add(v.id); continue; } // (jumped it)
      g.hit.add(v.id); struck(dv, p, v, W.dmg, g.dir, -0.35, 1, W.kick);
    }
    if (u >= 1) { g.x = g.dir * W.x; go('stuck', { dur: SHOW.stuck[ph] * 0.62 }); dv.fx(D, 'swept', { h: g.hand, x: r2(g.x), z: r2(g.z), dur: g.dur }); }
  } else if (g.mode === 'stuck') { if (g.t >= g.dur) { dv.fx(D, 'lift', { h: g.hand }); go('idle', { wait: SHOW.wait[ph] }); } }
  else if (g.mode === 'hurt') { if (g.t >= SHOW.hurt) go('idle', { wait: 0.7 }); }
}
// (a dodge gets you out of anything)
function struck(dv, p, v, dmg, dx, dz, d, kick) {
  const R = dv.room; if (v.frozen || v.invuln > 0) return;
  if (v.dodgeT > 0) { if (!v.pdRoll) R.perfectDodge(v, { owner: p.id }); return; }
  R.damage(v, dmg, null, null, { x: v.m.x, y: v.m.y + 1, z: v.m.z });
  if (!v.frozen) R.knock(v, (dx / (d || 1)) * kick, 5.2, (dz / (d || 1)) * kick);
}
// the little ring of snow a fist kicks up
function tickRing(dv, D, inside) {
  const R = dv.room, g = dv.st[D.id].pal.g, W = SHOW.ring, [ox, oy, oz] = D.origin;
  g.waves = g.waves.filter((w) => (R.time - w.t0) * W.speed < W.r);
  for (const w of g.waves) {
    const r = (R.time - w.t0) * W.speed;
    for (const { p } of inside) {
      if (w.hit.has(p.id) || p.frozen || p.invuln > 0) continue;
      const dx = p.m.x - ox - w.x, dz = p.m.z - oz - w.z, d = Math.hypot(dx, dz); if (Math.abs(d - r) > W.band) continue;
      w.hit.add(p.id); if (R.time - (p.lastAirT ?? -9) < 0.3 || p.m.y - oy > PALACE_Y + 0.6 || p.dodgeT > 0) continue;
      R.damage(p, W.dmg, null, null, { x: p.m.x, y: p.m.y + 0.4, z: p.m.z }); if (!p.frozen) R.knock(p, (dx / (d || 1)) * W.kick, 4.6, (dz / (d || 1)) * W.kick);
    }
  }
}
// his arms held, the crystal in his chest wide open: he blows blizzards at everybody
function finish(dv, D, p, inside, T, dt, go) {
  const R = dv.room, s = dv.st[D.id], q = s.pal, g = q.g, B = SHOW.breath, [ox, , oz] = D.origin;
  q.heapT -= dt;
  if (q.heapT <= 0 && s.chunks.length < SHOW.heaps && inside.length) {
    q.heapT = SHOW.heapEvery; const t = inside[Math.floor(R.rand() * inside.length)].p, a = R.rand() * 6.28, x = Math.max(-14.5, Math.min(14.5, t.m.x - ox + Math.sin(a) * 3.4)), z = Math.max(109, Math.min(129, t.m.z - oz + Math.cos(a) * 3.4)), [ex, ey, ez] = dw(D, x, PALACE_Y, z);
    dv.fx(D, 'toss', { x: r2(x), z: r2(z) }); R.later(0.85, () => { if (!s.won && dv.st[D.id] === s) s.chunks.push(R.addEnt({ kind: 'chunk', x: r2(ex), y: r2(ey), z: r2(ez), ttl: 16, delve: D.id, t0: R.time - 0.4 }).id); });
  }
  if (g.mode === 'rest') { if (g.t >= B.rest && T.length) { go('inhale'); dv.fx(D, 'inhale', { in: B.inhale }); if (!g.said) { g.said = 1; dv.say(p, 'j_brr'); } } }
  else if (g.mode === 'inhale') { if (g.t >= B.inhale) { go('blow', { puff: 0 }); dv.fx(D, 'blow', { ft: B.blow }); } }
  else if (g.mode === 'blow') {
    if (g.t >= g.puff) {
      g.puff += B.every;
      for (const { p: v } of inside) {
        const x = v.m.x - ox, z = v.m.z - oz; if (v.frozen || v.invuln > 0 || inCover(x, z)) continue;
        const dx = x, dz = z - GIANT.z, d = Math.hypot(dx, dz) || 1, chill = Math.max(0, Math.min(B.dmg, v.warmth - 12));
        if (chill > 0) R.damage(v, chill, null, null, { x: v.m.x, y: v.m.y + 1, z: v.m.z });
        R.knock(v, (dx / d) * B.kick * 0.5, 1.2, (dz / d) * B.kick);
      }
    }
    if (g.t >= B.blow) go('rest');
  } else go('rest');
}

// where the crystals that can be hit are just now: [which, x, y, z, how big] (the palace's own coordinates)
export function openCrystals(s) {
  const g = s.pal && s.pal.g; if (!g || s.won) return [];
  if (s.phase === 3) return g.mode === 'friends' ? [] : [[2, ...GIANT.heart, GIANT.heartR]];
  return g.mode === 'stuck' ? [[g.hand, g.x, PALACE_Y + GIANT.handUp, g.z, GIANT.handR]] : [];
}
// a snowball on its way past an open crystal
export function crystalHit(dv, b, sx, sy, sz, ex, ey, ez) {
  const D = dv.D5, s = dv.st[D.id], by = dv.room.players.get(b.owner); if (!s.pal.g || !by || by.bot) return false;
  const [ox, oy, oz] = D.origin, dx = ex - sx, dy = ey - sy, dz = ez - sz, l2 = dx * dx + dy * dy + dz * dz;
  for (const [k, cx, cy, cz, r] of openCrystals(s)) {
    const x = ox + cx, y = oy + cy, z = oz + cz, u = l2 > 0 ? Math.max(0, Math.min(1, ((x - sx) * dx + (y - sy) * dy + (z - sz) * dz) / l2)) : 0, hx = sx + dx * u, hy = sy + dy * u, hz = sz + dz * u;
    if (Math.hypot(hx - x, hy - y, hz - z) > r + b.r) continue;
    dv.room.broadcast({ t: 'rh', b: b.key, x: r2(hx), y: r2(hy), z: r2(hz) });
    hurtCrystal(dv, D, k, Math.round((b.dmg || 12) * (b.pw && k === 2 ? SHOW.big : 1) * ((b.c || 0) >= 0.8 ? 1.25 : 1)), by, hx, hy, hz);
    return true;
  }
  // (the rest of the statue: a snowball just bursts on it)
  const u = Math.max(0, Math.min(1, (oz + GIANT.z - 2.4 - sz) / (dz || 1e-6))), hx = sx + dx * u, hy = sy + dy * u, hz = sz + dz * u;
  if (!s.won && s.pal.g.mode !== 'rise' && dz > 0 && hz >= oz + GIANT.z - 2.6 && Math.abs(hx - ox) < 3.1 && hy < oy + PALACE_Y + 11 && hy > oy + PALACE_Y) { dv.room.broadcast({ t: 'rh', b: b.key, x: r2(hx), y: r2(hy), z: r2(hz) }); dv.fx(D, 'tink', { x: r2(hx), y: r2(hy), z: r2(hz) }); return true; }
  return false;
}
export function hurtCrystal(dv, D, k, dmg, by, x, y, z) {
  const R = dv.room, s = dv.st[D.id], g = s.pal.g, jack = R.players.get(s.boss); if (!g || g.hp[k] <= 0) return;
  g.hp[k] = Math.max(0, g.hp[k] - dmg); const broke = g.hp[k] <= 0;
  by.stats.hits++; by.stats.dmg += dmg;
  if (jack) { jack.warmth = Math.max(1, g.hp.reduce((a, b) => a + b, 0)); jack.lastHit = R.time; }
  dv.fx(D, 'gem', { i: k, d: dmg, by: by.id, x: r2(x), y: r2(y), z: r2(z), hp: r2(g.hp[k] / g.max[k]), brk: broke ? 1 : 0, w: jack ? Math.round(jack.warmth) : 0 });
  if (!broke) { if (k === 2 && !g.saidHeart && g.hp[2] < g.max[2] * 0.5) { g.saidHeart = 1; if (jack) dv.say(jack, 'j_heart'); } return; }
  R.reward(by, { xp: 40 }, k === 2 ? 'Right in the middle!' : 'Smashed a giant ice mitten!');
  if (k === 2) return topple(dv, D);
  g.t = 0; g.mode = 'hurt';
  if (g.hp[0] <= 0 && g.hp[1] <= 0) {
    s.phase = 3; g.mode = 'friends'; g.waves = []; if (jack) dv.say(jack, 'j_grow'); dv.fx(D, 'friends', { in: SHOW.friends });
    R.later(3.4, () => { if (jack && s.phase === 3 && !s.won) dv.say(jack, 'j_who'); });
  } else { s.phase = 2; if (jack) dv.say(jack, 'j_hand1'); R.later(2.4, () => { if (jack && s.phase === 2) dv.say(jack, 'j_hand2'); }); }
  dv.sync(D);
}
// down it comes: everybody inside gets the win, and Jack lands in a heap of snow
export function topple(dv, D) {
  const R = dv.room, s = dv.st[D.id], q = s.pal, jack = R.players.get(s.boss); if (s.won) return;
  s.won = true; s.phase = 4; s.wonT = R.time; q.g.t = 0; q.g.waves = [];
  for (const id of s.chunks) if (R.ents.has(id)) R.removeEnt(id); s.chunks = [];
  if (jack) { jack.warmth = 1; dv.say(jack, 'j_fall'); }
  dv.fx(D, 'topple', { in: SHOW.fall }); dv.winFor(D);
  // (played it before, and the letter's long since delivered: no need to read it again, and the sleigh's waiting)
  if (q.g.encore) q.given = true;
  dv.sync(D);
}
function after(dv, D, p, dt) {
  const s = dv.st[D.id], q = s.pal, g = q.g, H = D.heap; void dt;
  const [x, y, z] = dw(D, H.x, PALACE_Y + H.h, H.z), u = Math.min(1, g.t / SHOW.fall), [jx, jy, jz] = dw(D, ...GIANT.jack), e = u * u;
  // (off the shoulder in an arc as it goes, and down into the heap, sitting)
  p.m.x = jx + (x - jx) * u; p.m.z = jz + (z - jz) * u; p.m.y = u < 1 ? jy + (y - jy) * e + Math.sin(u * Math.PI) * 2.2 : y;
  p.anim = u < 1 ? ANIM.air : ANIM.sled; p.flags = u < 1 ? 0 : 4 | 1024; const n = dv.nearest(p, dv.humansIn(D).map((h) => h.p)); p.yaw = n && u >= 1 ? Math.atan2(n.m.x - p.m.x, n.m.z - p.m.z) : Math.PI;
  if (u >= 1 && !q.sulkT) { q.sulkT = 1; dv.say(p, q.given ? 'j_again' : 'j_sulk'); dv.fx(D, 'sulk'); }
}

// "Give Jack his invitation": the four pieces you've carried all this way, and the one he's kept
export function giveLetter(dv, p, at) {
  const D = at.D, R = dv.room, s = dv.st[D.id], q = s.pal, H = D.heap;
  if (!s.won || q.given || !q.sulkT || Math.hypot(at.lx - H.x, at.lz - H.z) > 4.6) return;
  if (![1, 2, 3, 4].every((k) => p.collected.has('scrap_' + k))) { R.send(p.id, { t: 'toast', text: 'You need all four scraps of the invitation. Somebody here might have them!' }); return; }
  q.given = true; dv.fx(D, 'letter', { by: p.id, id: s.boss });
  for (const { p: v } of dv.humansIn(D)) {
    if (!v.collected.has('delve_' + D.id)) continue;
    if (!v.collected.has('scrap_5')) { v.collected.add('scrap_5'); R.send(v.id, { t: 'col', id: 'scrap_5' }); R.reward(v, { xp: 300, coins: 100 }, 'Delivered: one invitation, a hundred winters late'); }
    R.questEvent(v, 'collect', { kind: 'scrap', item: 5 });
  }
  const say = (t, k) => R.later(t, () => { const j = R.players.get(s.boss); if (j && s.won) dv.say(j, k); });
  say(10.5, 'j_read1'); say(15.5, 'j_read2'); say(19.5, 'j_read3'); say(25, 's_seat'); say(30.5, 'j_party');
  dv.sync(D);
}
