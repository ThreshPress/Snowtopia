// Gullible, the boss at the top of the lighthouse (v0.31). Jack Frost told a very gullible seagull that the frozen
// lamp was the biggest frozen fish in the North, and that it was his if he guarded it till spring; a splash of frost
// paint made him as big as a sleigh. The Room moves him:
//   circle  round the gallery on the wing, a good target the whole way
//   aim     he hovers and stares at someone (wings up): get ready to move
//   dive    straight down through where they were standing. Step aside and he sticks his beak in the deck (stuck: the
//           moment to pelt him); get the lamp behind you and he flies slap into it (bonk)
//   drops   (from two thirds) a pass right over the deck, dropping big soft snow plops
// At a third he's too cross to feel snowballs: only the lamp's ice stops him. Three bonks crack it, the lamp blazes
// up, the frost paint melts off, and a small, sheepish seagull finds out what he's been guarding.
import { dw, roomOf, roomY } from '../world/delves.js';
import { ANIM } from '../constants.js';

const r2 = (v) => Math.round(v * 100) / 100, TAU = Math.PI * 2;
const wrap = (a) => { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; };

export const GULL = {
  name: 'Gullible', warmth: 380, perExtra: 230, hit: [3.1, 1.5], scale: 2.5,
  drops: 0.67, cross: 0.34,           // the bar: the snow plops start, then only the lamp stops him
  r: 12.2, up: 5.0, turn: [0, 0.5, 0.58, 0.7], // his circle, how high, how fast round it (radians a second)
  wait: [0, 2.3, 2.1, 1.5], aim: [0, 1.35, 1.2, 1.15], lock: 0.42, speed: 19, over: 5.5,
  stuck: [0, 2.9, 2.6, 1.7], bonk: 3.2, soft: 1.5,   // seconds on the deck; snowballs count this much more then
  dmg: 14, reach: 1.55, kick: 7,
  plops: { n: 6, every: 0.24, ft: 0.95, r: 1.55, dmg: 8, speed: 11 },
  bonks: 3,
};
export const GULL_LINES = {
  g_intro: 'SKRAAAWK! Get your own fish! This one\'s MINE!',
  g_drops: 'Flippers off my fish! Bombs away!',
  g_cross: 'Nobody. Thaws. My FISH!',
  g_taunt1: 'It\'s a very SHINY fish, all right?',
  g_taunt2: 'Biggest frozen fish in the North! Jack said so!',
  g_taunt3: 'I\'ve named him Gerald!',
  g_stuck: 'Mmmf! My beak! Mmmmf!',
  g_crack1: 'Ow! ...Is Gerald glowing?',
  g_crack2: 'Since when do fish HUM?',
  g_lit: '...That is not a fish.',
  g_lamp: 'It\'s a LAMP? Ooh, that frosty fibber!',
  g_bye: 'Sorry about the diving. Got any ACTUAL fish?',
};
const TAUNTS = ['g_taunt1', 'g_taunt2', 'g_taunt3'];

const ay = (D) => roomY(roomOf(D, D.arena.room));
// a spot on his circle, in the world
export function onCircle(D, a, up = GULL.up) { return dw(D, D.arena.cx + Math.sin(a) * GULL.r, ay(D) + up, D.arena.cz + Math.cos(a) * GULL.r); }

export function startGull(D, p, R) {
  const [x, y, z] = onCircle(D, 0);
  p.m.x = x; p.m.y = y; p.m.z = z; p.m.grounded = false; p.yaw = Math.PI; p.invuln = 2.4;
  p.brain = { ...p.brain, mode: 'circle', t: 0, wait: 2.6, ang: 0, dir: 1, tauntT: 12, crossed: 0, bonks: 0, happy: null, rnd: R.rand() };
}

// where a dive ends: on through the target for a few metres, unless the lamp's in the way (then it's a bonk there)
export function divePath(D, sx, sz, tx, tz, over = GULL.over) {
  const A = D.arena, l = D.lamp, dx = tx - sx, dz = tz - sz, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d;
  let end = d + over;
  // (not past the railing: he starts inside it, so there's one way out ahead)
  const ox = sx - A.cx, oz = sz - A.cz, b = ox * ux + oz * uz, c = ox * ox + oz * oz - 13.2 * 13.2;
  end = Math.min(end, -b + Math.sqrt(Math.max(0, b * b - c)));
  // the lamp: the first point on the way within reach of its housing
  const lx = sx - l.x, lz = sz - l.z, R = l.r + 1.0, b2 = lx * ux + lz * uz, c2 = lx * lx + lz * lz - R * R, q = b2 * b2 - c2;
  let bonk = false;
  if (q > 0) { const t = -b2 - Math.sqrt(q); if (t > 0 && t < end + 1.5) { end = t; bonk = true; } }
  return { ux, uz, d, end, bonk };
}

export function gullTick(dv, D, p, dt) {
  const R = dv.room, s = dv.st[D.id], G = GULL, B = p.brain, [ox, oy, oz] = D.origin, fy = oy + ay(D), ph = s.phase || 1;
  if (B.happy) return gullHappy(dv, D, p, dt);
  const k = p.warmth / p.maxWarmth;
  if (ph === 1 && k < G.drops) { s.phase = 2; dv.say(p, 'g_drops'); dv.sync(D); }
  else if (ph === 2 && k <= G.cross + 1e-6) { s.phase = 3; dv.say(p, 'g_cross'); dv.fx(D, 'cross'); dv.sync(D); }
  B.tauntT -= dt;
  if (B.tauntT <= 0 && B.mode === 'circle' && s.phase < 3) { B.tauntT = 13 + R.rand() * 6; dv.say(p, TAUNTS[Math.floor(R.rand() * TAUNTS.length)]); }
  const inside = dv.humansIn(D), targets = dv.targetsIn(D).filter((q) => q.m.y > fy - 2);
  const m = p.m, x0 = m.x, z0 = m.z;
  B.t += dt;
  p.anim = ANIM.idle; p.flags = 0; // (flags: 1 hovering, about to dive; 2048 diving; 1024 beak stuck; 4 on the deck)
  if (B.mode === 'circle') {
    // round and round; once he's cross he swings round to the far side of whoever he's after, so the lamp's behind them
    const want = s.phase === 3 && targets.length ? dv.nearest(p, targets) : null;
    if (want) { const a = Math.atan2(want.m.x - ox - D.arena.cx, want.m.z - oz - D.arena.cz), d = wrap(a - B.ang); B.ang += Math.max(-1.5 * dt, Math.min(1.5 * dt, d)); }
    else B.ang += G.turn[s.phase] * B.dir * dt;
    const [x, y, z] = onCircle(D, B.ang, G.up + Math.sin(R.time * 1.7) * 0.45);
    const f = Math.min(1, dt * 3.2);
    m.x += (x - m.x) * f; m.y += (y - m.y) * f; m.z += (z - m.z) * f;
    const vx = (m.x - x0) / dt, vz = (m.z - z0) / dt;
    if (Math.hypot(vx, vz) > 1.5) p.yaw += wrap(Math.atan2(vx, vz) - p.yaw) * Math.min(1, dt * 5);
    if (targets.length && p.invuln <= 0.5) B.wait -= dt;
    if (B.wait <= 0 && targets.length) {
      const t = want || targets[Math.floor(R.rand() * targets.length)];
      if (s.phase === 2 && B.last !== 'drops' && R.rand() < 0.55) {
        // straight across the deck over someone's head, plops falling all the way
        const dx = t.m.x - m.x, dz = t.m.z - m.z, d = Math.hypot(dx, dz) || 1;
        Object.assign(B, { mode: 'drops', last: 'drops', t: 0, n: 0, ux: dx / d, uz: dz / d });
        dv.fx(D, 'screech', { id: p.id });
      } else { Object.assign(B, { mode: 'aim', last: 'dive', t: 0, to: t.id, lock: null }); dv.fx(D, 'aim', { id: p.id, to: t.id }); }
    }
  } else if (B.mode === 'aim') {
    const T = G.aim[s.phase], t = R.players.get(B.to);
    m.y += (fy + G.up + 0.6 - m.y) * Math.min(1, dt * 3);
    if (!B.lock && (!t || t.frozen || !inside.some((h) => h.p === t))) { B.mode = 'circle'; B.wait = 1; return; }
    if (!B.lock) p.yaw += wrap(Math.atan2(t.m.x - m.x, t.m.z - m.z) - p.yaw) * Math.min(1, dt * 9);
    p.flags = 1;
    if (!B.lock && B.t >= T - G.lock) {
      // that's where he's going, and it's drawn on the deck: time to be somewhere else
      const q = divePath(D, m.x - ox, m.z - oz, t.m.x - ox, t.m.z - oz);
      B.lock = { ...q, sx: m.x, sy: 0, sz: m.z, ty: t.m.y };
      dv.fx(D, 'dive', { id: p.id, x0: r2(m.x), z0: r2(m.z), x1: r2(m.x + q.ux * q.end), z1: r2(m.z + q.uz * q.end), y: r2(fy), in: G.lock, ft: r2(q.end / G.speed), b: q.bonk ? 1 : 0 });
    }
    if (B.t >= T) { B.mode = 'dive'; B.t = 0; B.hit = new Set(); B.go = 0; B.lock.sy = m.y; }
  } else if (B.mode === 'dive') {
    const q = B.lock; B.go = Math.min(q.end, B.go + G.speed * dt);
    // down in a swoop that levels out at knee height just before the target
    const u = Math.min(1, B.go / Math.max(1, q.d * 0.86)), e = u * u * (3 - 2 * u);
    m.x = q.sx + q.ux * B.go; m.z = q.sz + q.uz * B.go; m.y = q.sy + (fy + 0.15 - q.sy) * e;
    p.yaw = Math.atan2(q.ux, q.uz); p.flags = 2048;
    for (const { p: h } of inside) {
      if (B.hit.has(h.id) || h.frozen || h.invuln > 0) continue;
      if (Math.hypot(h.m.x - m.x, h.m.z - m.z) > G.reach || h.m.y > m.y + 3 || h.m.y + 1.6 < m.y) continue;
      B.hit.add(h.id);
      if (h.dodgeT > 0) { if (!h.pdRoll) R.perfectDodge(h, { owner: p.id }); continue; }
      R.damage(h, G.dmg, p.id, null, { x: h.m.x, y: h.m.y + 1, z: h.m.z });
      // bowled over sideways, out of his way
      const side = Math.sign((h.m.x - m.x) * q.uz - (h.m.z - m.z) * q.ux) || 1;
      if (!h.frozen) R.knock(h, q.uz * side * G.kick, 5, -q.ux * side * G.kick);
    }
    if (B.go >= q.end - 1e-6) {
      if (q.bonk) bonk(dv, D, p); else { B.mode = 'stuck'; B.dur = G.stuck[s.phase]; dv.fx(D, 'stuck', { id: p.id, x: r2(m.x + q.ux), y: r2(fy), z: r2(m.z + q.uz) }); if (!B.saidStuck) { B.saidStuck = 1; dv.say(p, 'g_stuck'); } }
      B.t = 0;
    }
  } else if (B.mode === 'stuck') {
    m.y += (fy - m.y) * Math.min(1, dt * 14); p.flags = 4 | 1024;
    if (B.t >= B.dur) { B.mode = 'circle'; B.t = 0; B.ang = Math.atan2(m.x - ox - D.arena.cx, m.z - oz - D.arena.cz); B.dir = R.rand() < 0.5 ? -1 : 1; B.wait = G.wait[s.phase] + R.rand() * 0.8; dv.fx(D, 'free', { id: p.id }); }
  } else if (B.mode === 'drops') {
    const Q = G.plops;
    m.x += B.ux * Q.speed * dt; m.z += B.uz * Q.speed * dt; m.y += (fy + G.up + 0.8 - m.y) * Math.min(1, dt * 3);
    p.yaw += wrap(Math.atan2(B.ux, B.uz) - p.yaw) * Math.min(1, dt * 8);
    if (B.n < Q.n && B.t > 0.45 + B.n * Q.every) {
      B.n++;
      const lx = m.x - ox + B.ux * 1.6, lz = m.z - oz + B.uz * 1.6;
      if (Math.hypot(lx - D.arena.cx, lz - D.arena.cz) < D.arena.rx - 0.5) { s.plops.push({ at: R.time + Q.ft, x: ox + lx, z: oz + lz }); dv.fx(D, 'plop', { x: r2(ox + lx), y: r2(fy), z: r2(oz + lz), h: r2(m.y), ft: Q.ft }); }
    }
    if (Math.hypot(m.x - ox - D.arena.cx, m.z - oz - D.arena.cz) > G.r + 0.8 && B.t > 1) { B.mode = 'circle'; B.t = 0; B.ang = Math.atan2(m.x - ox - D.arena.cx, m.z - oz - D.arena.cz); B.wait = G.wait[s.phase]; }
  }
  m.vx = (m.x - x0) / dt; m.vz = (m.z - z0) / dt; m.vy = 0; m.grounded = B.mode === 'stuck';
}

// slap into the lamp. Once he's cross, that's what cracks its ice
function bonk(dv, D, p) {
  const s = dv.st[D.id], G = GULL, B = p.brain;
  B.mode = 'stuck'; B.dur = G.bonk;
  if (s.phase === 3) { s.lh = Math.min(G.bonks, s.lh + 1); p.warmth = Math.max(1, p.maxWarmth * G.cross * (1 - s.lh / G.bonks)); }
  dv.fx(D, 'bonk', { id: p.id, n: s.lh, x: r2(p.m.x), y: r2(p.m.y + 1.4), z: r2(p.m.z), w: Math.round(p.warmth) });
  if (s.phase !== 3) return;
  dv.sync(D);
  if (s.lh >= G.bonks) lampLit(dv, D, p); else dv.say(p, s.lh === 1 ? 'g_crack1' : 'g_crack2');
}

// the ice bursts off the lamp: the beam sweeps out over the fog, and the frost paint melts off him
export function lampLit(dv, D, p) {
  const R = dv.room, s = dv.st[D.id];
  if (s.won) return;
  s.won = true; s.phase = 4; s.wonT = R.time; s.plops = [];
  if (p) { p.brain.happy = { t: 0, said: 0, x: p.m.x, z: p.m.z }; p.invuln = 99; p.flags = 4 | 1024; }
  dv.fx(D, 'lamp', { id: p ? p.id : null });
  dv.winFor(D);
  dv.sync(D);
}

// small again: he hops over beside the basket and finds out what he's been guarding
function gullHappy(dv, D, p, dt) {
  const h = p.brain.happy, m = p.m, fy = D.origin[1] + ay(D);
  h.t += dt; p.invuln = 99;
  const [tx, , tz] = dw(D, D.lift[0] - 2.2, 0, D.lift[1] + 1.6), d = Math.hypot(tx - m.x, tz - m.z);
  m.y += (fy - m.y) * Math.min(1, dt * 8); m.grounded = true; m.vx = m.vz = 0; p.flags = 4; p.anim = ANIM.idle;
  if (h.t < 3) { p.flags = 4 | 1024; if (h.said === 0 && h.t > 1.6) { h.said = 1; dv.say(p, 'g_lit'); } return; }
  if (d > 0.3) {
    const sp = Math.min(4, d * 3); m.x += ((tx - m.x) / d) * sp * dt; m.z += ((tz - m.z) / d) * sp * dt; p.yaw = Math.atan2(tx - m.x, tz - m.z); p.anim = ANIM.walk;
    // (round the lamp, not through it)
    const lx = m.x - D.origin[0] - D.lamp.x, lz = m.z - D.origin[2] - D.lamp.z, l = Math.hypot(lx, lz), r = D.lamp.r + 0.7;
    if (l < r) { m.x += (lx / (l || 1)) * (r - l); m.z += (lz / (l || 1)) * (r - l); if (Math.abs(wrap(Math.atan2(tx - m.x, tz - m.z) - Math.atan2(-lx, -lz))) < 0.5) { m.x += lz / (l || 1) * 3 * dt; m.z -= lx / (l || 1) * 3 * dt; } }
  } else {
    const t = dv.nearest(p, dv.humansIn(D).map((q) => q.p));
    if (t) p.yaw = Math.atan2(t.m.x - m.x, t.m.z - m.z);
  }
  if (h.said === 1 && h.t > 5.5) { h.said = 2; dv.say(p, 'g_lamp'); }
  else if (h.said === 2 && h.t > 10) { h.said = 3; dv.say(p, 'g_bye'); }
}

// the snow plops coming down
export function tickPlops(dv, D, inside) {
  const R = dv.room, s = dv.st[D.id], Q = GULL.plops, fy = D.origin[1] + ay(D);
  if (!s.plops.length) return;
  s.plops = s.plops.filter((q) => {
    if (R.time < q.at) return true;
    for (const { p } of inside) {
      if (p.frozen || p.invuln > 0 || p.dodgeT > 0 || Math.hypot(p.m.x - q.x, p.m.z - q.z) > Q.r || p.m.y > fy + 2.4 || p.m.y < fy - 1) continue;
      R.damage(p, Q.dmg, s.boss, null, { x: p.m.x, y: p.m.y + 1.4, z: p.m.z });
    }
    return false;
  });
}
