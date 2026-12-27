// AI for bot players (clearly labelled "Bot ...") and Snow Imps. Bots use exactly the
// same movement physics and throw validation path as humans, so they never cheat.
import { CHARACTERS, ABILITIES } from '../content/characters.js';
import { LAUNCHERS, RARITIES, launcherRange } from '../content/items.js';
import { moveCharacter } from '../world/physics.js';
import { topAt, pushCircle } from '../world/colliders.js';
import { ballistic, TAU } from '../math.js';
import { ANIM, FLAG } from '../constants.js';
import { ballStats, throwCooldown } from './rules.js';
import { getNav, NAV_LEVEL } from './nav.js';
import { snapRot, snapXZ, supportY, checkPlace } from './build.js';
import { BUILD_PIECES } from '../content/items.js';

export function makeBrain(room, p, rand) {
  return {
    rand, thinkT: rand() * 0.5, goal: null, target: null, seenT: 0, strafe: rand() < 0.5 ? 1 : -1, strafeT: 2,
    stuckT: 0, lastX: p.m.x, lastZ: p.m.z, jump: false, impulse: null, wanderT: 0, role: rand() < 0.55 ? 'attack' : 'defend',
    prefer: p.imp ? 9 + rand() * 4 : 11 + rand() * 7, throwT: 0, side: rand() < 0.5 ? 1 : -1, sideT: 0, skill: p.imp ? 0.55 : 0.75 + rand() * 0.2,
    // likes the high ground (wall-walks, the keep roof) in the arena: about one bot in four, at least one per team
    crouchy: !p.imp && rand() < 0.7, // ducks down while reloading
    perch: !p.imp && ([...room.players.values()].filter((q) => q.bot && !q.imp && q.team === p.team && q !== p).length % 4 === 1 || rand() < 0.12),
  };
}

// 0 = very gentle, 1 = sharp. Only changes how bots treat people; bot-vs-bot fights stay lively.
export const lvl = (room) => room.botLevel ?? 0.5;
const lerp = (a, b, t) => a + (b - a) * t;
// Good company (v0.45). In your first few battles the bots on your side are a good deal sharper than the ones on the other, and
// it wears off as you get the hang of it (`EARLY`: battles played already, how much). Later on they still dig in a little when your
// side's behind. Only with everybody on one side (a family that's split up has each other to beat), and only on Auto.
export const EARLY = [0.38, 0.38, 0.34, 0.3, 0.25, 0.18, 0.12, 0.06];
export function helping(room) {
  if (!room.mode.teams || room.botMode !== 'auto') return null; let team = null, games = Infinity;
  for (const p of room.players.values()) { if (p.bot || p.imp || !p.connected) continue; if (team && p.team !== team) return null; team = p.team; games = Math.min(games, p.games | 0); }
  if (!team) return null; const s = room.scores || {}, behind = (s[team === 'peppermint' ? 'frost' : 'peppermint'] | 0) - (s[team] | 0);
  // (and they ease right off when you're well ahead: a walkover's no fun, and it's you who should be doing the freezing)
  return { team, k: Math.max(0, Math.min(0.9, (EARLY[games] || 0) + Math.max(0, Math.min(0.4, (behind - 1) * 0.12)) - Math.max(0, (-behind - 2) * 0.16))) };
}
// -1.2..1.2 for one bot: how much sharper (or dozier) than usual
const edge = (room, p) => { const h = room.help; return h && p.bot && !p.imp ? (p.team === h.team ? h.k : -h.k) : 0; };

const q = [];
function los(room, p, t) {
  const ox = p.m.x, oy = p.m.y + 1.4, oz = p.m.z;
  const dx = t.m.x - ox, dy = t.m.y + 1.0 - oy, dz = t.m.z - oz, d = Math.hypot(dx, dy, dz);
  if (d < 1) return true;
  const r = room.world.raycast(ox, oy, oz, dx / d, dy / d, dz / d, d, 0.6, true);
  return r.t >= d - 1.2;
}

export function think(room, p, B) {
  const me = p.m;
  const ch = CHARACTERS[p.char];
  const L = lvl(room);
  const aggro = p.imp ? 24 : lerp(30, 42, L);
  // how many bots may gang up on one person at once
  const limit = L < 0.4 ? 1 : L < 0.75 ? 2 : 3;
  let best = null, bd = Infinity;
  for (const t of room.players.values()) {
    if (t === p || t.frozen || !t.connected || !room.canHurt(p.team, p.imp, t) || t.invuln > 0.8) continue;
    if (!t.bot && !p.imp && (B.calmT || 0) > 0) continue; // just froze someone: celebrating, not hunting people
    if (p.imp && Math.hypot(t.m.x, t.m.z) < 36 && t.m.y < 900) continue; // imps leave the village alone
    if (Math.abs(t.m.y - me.y) > 40) continue; // (someone up in a delve, or down on the ground from one)
    const d = Math.hypot(t.m.x - me.x, t.m.z - me.z);
    if (d > aggro) continue;
    if (p.imp && Math.hypot(t.m.x - p.home.x, t.m.z - p.home.z) > p.home.r + 22) continue;
    let score = d - (t.carrying ? 25 : 0);
    if (!t.bot && !p.imp) {
      let n = 0; for (const o of room.players.values()) if (o !== p && o.bot && o.brain && o.brain.target === t.id) n++;
      if (n >= limit) continue;
      score += (1 - L) * 12; // at low levels bots would rather pick on other bots
    }
    if (score < bd && los(room, p, t)) { bd = score; best = t; }
  }
  if (best && (!B.target || B.target !== best.id)) B.seenT = 0;
  B.target = best ? best.id : null;

  // goal selection
  B.goal = null; B.chase = false;
  const friends = [...room.players.values()].filter((t) => t !== p && !t.imp && !p.imp && (room.mode.teams ? t.team === p.team : true));
  const enemyNear = best && bd < 9;
  const frozenFriend = friends.filter((t) => t.frozen).sort((a, b) => dist(a, me) - dist(b, me))[0];
  if (frozenFriend && dist(frozenFriend, me) < 28 && !enemyNear) { B.goal = [frozenFriend.m.x, frozenFriend.m.z, frozenFriend.m.y]; return; }
  if (p.warmth < p.maxWarmth * 0.35 && !p.imp) {
    if (p.cons.cocoa > 0) room.useItem(p, 'cocoa');
    let st = null, sd = 60;
    for (const s of room.L.stations) { const d = Math.hypot(s.x - me.x, s.z - me.z); if (d < sd && (!s.team || s.team === p.team)) { sd = d; st = s; } }
    if (st && !enemyNear) { B.goal = [st.x, st.z]; return; }
  }
  // power-up drops are worth a detour when nobody is in your face
  if (!p.imp && !enemyNear) {
    let pk = null, pd = 16;
    for (const e of room.ents.values()) if (e.kind === 'power') { const d = Math.hypot(e.x - me.x, e.z - me.z); if (d < pd) { pd = d; pk = e; } }
    if (pk) { B.goal = [pk.x, pk.z]; return; }
  }
  if (room.mode.objective === 'present') {
    const mine = room.objectives[p.team], theirs = room.objectives[p.team === 'peppermint' ? 'frost' : 'peppermint'];
    if (p.carrying) { const b = room.L.arena.bases[p.team]; B.goal = [b.x, b.z]; return; }
    if (mine && mine.st !== 'home') { B.goal = [mine.x, mine.z]; const c = room.players.get(mine.by); if (c) B.target = c.id; return; }
    if ((B.role === 'attack' || edge(room, p) > 0.2 && B.prefer > 14) && theirs && theirs.st !== 'carried') { B.goal = [theirs.x, theirs.z]; return; }
    if (B.role === 'defend' && !best) { const b = room.L.arena.bases[p.team]; B.goal = [b.x + (B.rand() - 0.5) * 16, b.z + (p.team === 'peppermint' ? 10 : -10)]; return; }
  }
  const nav = room.mode.arena && !p.imp ? getNav(room) : null;
  const high = nav && nav.levelAt(me.x, me.y, me.z) !== NAV_LEVEL.GROUND;
  // high-ground bots climb to a wall-walk or the keep roof (throwing at anyone they see on the way),
  // then hold their spot and throw down
  if (nav && B.perch) {
    if (best && high) { B.goal = null; return; }
    if (!B.perchSpot || (B.perchT -= 0.5) <= 0) { const n = nav.perch(B.rand, B.rand() < 0.3 ? NAV_LEVEL.ROOF : NAV_LEVEL.WALL); B.perchSpot = n ? [n.x, n.z, n.y] : null; B.perchT = 20 + B.rand() * 16; }
    if (B.perchSpot) { B.goal = B.perchSpot; return; }
  }
  if (best) { B.goal = [best.m.x, best.m.z, best.m.y]; B.chase = true; return; }
  // hunt: head toward the nearest opponent's area even without line of sight
  if (!p.imp && room.mode.teams && B.rand() < 0.75) {
    let hunt = null, hd = Infinity;
    for (const t of room.players.values()) { if (t.frozen || !room.canHurt(p.team, p.imp, t)) continue; const d = dist(t, me); if (d < hd) { hd = d; hunt = t; } }
    if (hunt) { B.goal = [hunt.m.x + (B.rand() - 0.5) * 8, hunt.m.z + (B.rand() - 0.5) * 8, hunt.m.y]; return; }
  }
  // wander
  B.wanderT -= 0.5;
  if (!B.wanderGoal || B.wanderT <= 0 || Math.hypot(B.wanderGoal[0] - me.x, B.wanderGoal[1] - me.z) < 3) {
    B.wanderT = 6 + B.rand() * 8;
    if (p.imp) { const a = B.rand() * TAU, d = B.rand() * p.home.r; B.wanderGoal = [p.home.x + Math.cos(a) * d, p.home.z + Math.sin(a) * d]; }
    else if (room.mode.arena) { const A = room.L.arena; B.wanderGoal = [A.x + (B.rand() * 2 - 1) * (A.hx - 3), A.z + (B.rand() * 2 - 1) * (A.hz - 12)]; }
    else {
      const human = [...room.players.values()].find((t) => !t.bot && !t.imp && t.m.y < 900);
      if (human) B.wanderGoal = [human.m.x + (B.rand() - 0.5) * 14, human.m.z + (B.rand() - 0.5) * 14];
      else { const a = B.rand() * TAU; B.wanderGoal = [Math.cos(a) * 30, Math.sin(a) * 30]; }
    }
  }
  B.goal = B.wanderGoal;
  void ch;
}

const dist = (t, m) => Math.hypot(t.m.x - m.x, t.m.z - m.z);

const q2 = [];
export function blocked(room, m, ux, uz) {
  for (const st of [1.0, 2.2, 3.6]) {
    const x = m.x + ux * st, z = m.z + uz * st;
    if (room.T.heightAt(x, z) - m.y > 0.9 * st + 0.5) return true;
    for (const c of room.world.query(x, z, 0.6, q2)) {
      if (c.roof || c.y0 > m.y + 1.6) continue;
      const top = topAt(c, x, z, 0.45);
      if (top === -Infinity || top < m.y + 0.6) continue;
      if (pushCircle(c, x, z, 0.45)) return true;
    }
  }
  return false;
}

// Heading (dx, dz), with something in the way: swing around it, sticking to one side for a while. Returns the new heading.
export function steerClear(room, m, B, dx, dz, dt) {
  const l0 = Math.hypot(dx, dz) || 1, ux = dx / l0, uz = dz / l0, mag = Math.min(1, l0);
  B.sideT -= dt;
  if (!blocked(room, m, ux, uz)) return [dx, dz];
  for (const k of [0.5, 0.9, 1.3, 1.75, 2.3]) {
    for (const sgn of [B.side, -B.side]) {
      const a = k * sgn, c = Math.cos(a), s2 = Math.sin(a);
      const rx = ux * c + uz * s2, rz = -ux * s2 + uz * c;
      if (!blocked(room, m, rx, rz)) { if (sgn !== B.side && B.sideT <= 0) { B.side = sgn; B.sideT = 2.5; } return [rx * mag, rz * mag]; }
    }
  }
  return [-ux * 0.5, -uz * 0.5];
}

// Next point to walk to along a waypoint path toward B.goal (re-planned when the goal moves).
function navSteer(room, nav, p, B) {
  const m = p.m, g = B.goal, gy = g[2] ?? room.T.heightAt(g[0], g[1]);
  const moved = !B.navTo || Math.hypot(B.navTo[0] - g[0], B.navTo[1] - g[1]) > 3 || Math.abs(B.navTo[2] - gy) > 2;
  if (moved || B.navAge > 3 || (B.path === null && B.navAge > 1)) {
    B.path = nav.path({ x: m.x, y: m.y, z: m.z }, { x: g[0], y: gy, z: g[1] }); B.pi = 0; B.navTo = [g[0], g[1], gy]; B.navAge = 0;
  }
  if (!B.path) return g;
  while (B.pi < B.path.length) {
    const w = B.path[B.pi];
    if (Math.hypot(w.x - m.x, w.z - m.z) < (w.pad ? 0.45 : 1.4) && Math.abs(w.y - m.y) < 2.2) B.pi++; else break;
  }
  if (B.pi >= B.path.length) return g;
  const w = B.path[B.pi];
  return [w.x, w.z];
}

// the rarest launcher with snow in it that reaches the target (a fan is no use 20 m away; v0.19)
function bestWeapon(p, dist = 0) {
  let best = 'snowball', rank = -1;
  for (const w of p.weapons) {
    const W = LAUNCHERS[w], r = RARITIES[W.rarity].rank;
    if (r > rank && (p.ammo[w] > 0 || p.reloadT > 0) && (w === 'snowball' || launcherRange(W) >= dist * 0.9)) { rank = r; best = w; }
  }
  return best;
}

export function updateBot(room, p, dt) {
  if (p.brain && p.brain.calmT > 0) p.brain.calmT -= dt;
  const B = p.brain, m = p.m, ch = CHARACTERS[p.char].stats;
  if (p.frozen) {
    moveCharacter(m, { mx: 0, mz: 0 }, dt, room.world, { speed: 0 });
    m.vx *= 0.8; m.vz *= 0.8;
    return;
  }
  B.thinkT -= dt;
  if (B.thinkT <= 0) { think(room, p, B); B.thinkT = 0.45 + B.rand() * 0.3; }
  const target = B.target ? room.players.get(B.target) : null;
  if (target) B.seenT += dt;

  // --- steering ---
  let dx = 0, dz = 0;
  if (target && B.chase) B.goal = [target.m.x, target.m.z, target.m.y];
  // in the arena, route round walls with the waypoint graph unless the target is right there in the open
  const nav = room.mode.arena && !p.imp ? getNav(room) : null;
  let direct = !nav;
  if (nav && B.goal && target && B.chase) direct = nav.levelAt(m.x, m.y, m.z) === nav.levelAt(target.m.x, target.m.y, target.m.z) && B.seenT > 0 && Math.hypot(B.goal[0] - m.x, B.goal[1] - m.z) < B.prefer + 8;
  B.navAge = (B.navAge || 0) + dt;
  if (B.goal && !direct) {
    const w = navSteer(room, nav, p, B);
    dx = w[0] - m.x; dz = w[1] - m.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.25) { dx = 0; dz = 0; } else { dx /= d; dz /= d; }
  } else if (B.goal) {
    dx = B.goal[0] - m.x; dz = B.goal[1] - m.z;
    const d = Math.hypot(dx, dz);
    if (target && B.chase) {
      // keep preferred distance and strafe
      const toward = d > B.prefer + 3 ? 1 : d < B.prefer - 3 ? -0.8 : 0;
      B.strafeT -= dt; if (B.strafeT <= 0) { B.strafe = -B.strafe; B.strafeT = 1.2 + B.rand() * 2; }
      const nx = dx / (d || 1), nz = dz / (d || 1);
      dx = nx * toward + -nz * B.strafe * 0.8; dz = nz * toward + nx * B.strafe * 0.8;
    } else if (d < 1.5) { dx = 0; dz = 0; }
    else { dx /= d; dz /= d; }
  }
  // obstacle avoidance: probe ahead, swing around blockers, stick to one side for a while
  if (dx || dz) [dx, dz] = steerClear(room, m, B, dx, dz, dt);
  // stuck detection
  B.stuckT += dt;
  let jump = false;
  if (B.stuckT > 1.2) {
    const moved = Math.hypot(m.x - B.lastX, m.z - B.lastZ);
    if (moved < 0.8 && (dx || dz)) { jump = true; B.strafe = -B.strafe; B.wanderT = 0; B.navAge = 99; if (B.rand() < 0.4) B.wanderGoal = null; }
    B.stuckT = 0; B.lastX = m.x; B.lastZ = m.z;
  }
  if (!jump && m.grounded && B.rand() < dt * 0.15 && target) jump = true;
  // spot snowballs about to hit and sometimes hop or slide out of the way (readable, beatable reactions)
  if (!p.imp && m.grounded) {
    for (const b of room.balls) {
      if (b.team === p.team && room.mode.teams) continue;
      if (b.owner === p.id || (B.seenBalls && B.seenBalls.has(b.key))) continue;
      const rx = m.x - b.x, rz = m.z - b.z, vv = b.vx * b.vx + b.vz * b.vz;
      if (vv < 1) continue;
      const tc = (rx * b.vx + rz * b.vz) / vv;
      if (tc < 0.15 || tc > 0.7) continue;
      const cx = b.x + b.vx * tc - m.x, cz = b.z + b.vz * tc - m.z;
      if (cx * cx + cz * cz > 1.6) continue;
      (B.seenBalls ||= new Set()).add(b.key);
      if (B.seenBalls.size > 40) B.seenBalls = new Set([b.key]);
      if (B.rand() > B.skill * 0.42 * lerp(0.45, 1, lvl(room)) * (1 + 0.8 * edge(room, p))) continue;
      const l = Math.sqrt(vv), sx = -b.vz / l, sz = b.vx / l, side = (cx * sx + cz * sz) > 0 ? -1 : 1;
      const r = B.rand();
      if (r < 0.35) { jump = true; B.impulse = [sx * side * 5, 0, sz * side * 5]; }
      else if (r < 0.75) { B.rollDir = [sx * side, sz * side]; room.onSlide(p); }
      else { B.impulse = [sx * side * 9, 0, sz * side * 9]; B.slideNow = true; room.onSlide(p); }
      break;
    }
  }
  const mods = { speed: ch.speed * (p.imp ? 0.95 : 0.93 * (1 + 0.1 * edge(room, p))), jump: ch.jump, iceGrip: ch.iceGrip, slowed: p.eff.slow > 0, mult: p.eff.speed > 0 ? 1.4 : 1, impulse: B.impulse };
  const sprint = !target && B.goal && Math.hypot(B.goal[0] - m.x, B.goal[1] - m.z) > 14;
  // duck while reloading, and between throws when holding the high ground (battlements become cover)
  const crouch = !p.imp && !jump && ((B.crouchy && p.reloadT > 0) || (B.perch && !B.goal && target && !(B.windup > 0) && B.throwT > 0.35));
  moveCharacter(m, { mx: dx, mz: dz, sprint, jump, slide: !!B.slideNow, roll: B.rollDir || null, crouch }, dt, room.world, mods);
  B.slideNow = false; B.rollDir = null;
  B.impulse = mods.impulse;

  // facing + animation
  let wantYaw = p.yaw;
  if (target) wantYaw = Math.atan2(target.m.x - m.x, target.m.z - m.z);
  else if (Math.hypot(m.vx, m.vz) > 0.5) wantYaw = Math.atan2(m.vx, m.vz);
  let dy = wantYaw - p.yaw; while (dy > Math.PI) dy -= TAU; while (dy < -Math.PI) dy += TAU;
  p.yaw += dy * Math.min(1, dt * 8);
  const sp = Math.hypot(m.vx, m.vz);
  p.anim = m.rollT > 0 ? ANIM.roll : m.slideT > 0 ? ANIM.slide : !m.grounded ? ANIM.air : m.surface === 'ice' && sp > 1 ? ANIM.skate : sp > 7.5 ? ANIM.run : sp > 0.6 ? ANIM.walk : ANIM.idle;
  p.flags = (m.grounded ? 4 : 0) | (sprint ? 2 : 0) | (B.windup > 0 ? FLAG.charging : 0) | (m.crouch ? FLAG.crouch : 0);

  if (room.state !== 'playing' || !target) return;
  // --- building: under fire in a battle, throw up a snow wall between you and them ---
  B.buildCd = (B.buildCd ?? 10 + B.rand() * 10) - dt;
  if (room.mode.teams && !p.imp && B.buildCd <= 0 && m.grounded && p.snow >= BUILD_PIECES.wall.cost && p.warmth < p.maxWarmth * 0.6) {
    const tdx = target.m.x - m.x, tdz = target.m.z - m.z, td0 = Math.hypot(tdx, tdz);
    if (td0 > 7 && td0 < 24) {
      B.buildCd = 3;
      const ux = tdx / td0, uz = tdz / td0, r = snapRot(Math.atan2(ux, uz));
      const [x, z] = snapXZ('wall', m.x + ux * 1.9, m.z + uz * 1.9, r), y = supportY(room.world, 'wall', x, z, r, m.y + 0.6);
      const chk = checkPlace(room.world, 'wall', x, y, z, r, room.buildCtx(p));
      if (chk.ok) { p.snow -= BUILD_PIECES.wall.cost; room.placePiece(p, 'wall', x, y, z, r, room.mode.buildDecay || 0, false, chk.ground); B.buildCd = 22 + B.rand() * 14; }
    }
  }
  // --- abilities ---
  const ab = ABILITIES[CHARACTERS[p.char].ability];
  const td = Math.hypot(target.m.x - m.x, target.m.z - m.z);
  if (ab && p.abilityCd <= 0 && B.seenT > 1) {
    const use = (ab.id === 'frenzy' && td < 22) || (ab.id === 'slam' && td < 5) || (ab.id === 'fort' && room.time - p.lastHit < 1.5) ||
      (ab.id === 'slide' && td > 5 && td < 12) || (ab.id === 'trap' && td < 14) || (ab.id === 'leap' && (td > 14 || jump));
    if (use && B.rand() < 0.5) room.useAbility(p, { yaw: p.yaw });
  }
  // --- throwing ---
  B.throwT -= dt;
  const w = bestWeapon(p, td);
  if (p.weapon !== w) p.weapon = w;
  const W = LAUNCHERS[w];
  const range = launcherRange(W); // (a fan only reaches a few metres, a boomerang turns round at ~16 m)
  const E = edge(room, p), L = target.bot ? Math.min(1, 0.9 + (E < 0 ? E * 0.6 : E * 0.1)) : Math.max(0, lvl(room) + Math.min(0, E * 0.15));
  if (B.sprayT > 0) {
    // a Snow Blower is sprayed in bursts: one wind-up, a second or two of spray (it stops early if they get
    // out of reach or the snow runs out), then a breather before the next
    B.sprayT -= dt;
    if (!W.stream || B.sprayT <= 0 || td > range * 1.2 || p.reloadT > 0) { B.sprayT = 0; B.throwT = lerp(1.5, 0.8, L) + B.rand() * 0.6; return; }
    if (!room.canThrow(p, w)) return;
  } else {
    if (B.windup > 0) { B.windup -= dt; if (B.windup > 0) return; }
    else {
      if (B.seenT < lerp(1.3, 0.55, L) || td > range || B.throwT > 0 || !room.canThrow(p, w)) return;
      // visible wind-up (arm back) before every throw, so players can react
      B.windup = p.eff.frenzy > 0 ? 0.05 : lerp(0.55, 0.32, L) + B.rand() * 0.12;
      return;
    }
    B.windup = 0;
    if (td > range * 1.15 || !room.canThrow(p, w)) return;
    if (W.stream) B.sprayT = lerp(1.1, 1.8, L) + B.rand() * 0.5;
    else B.throwT = throwCooldown(p.char, w, p.eff.frenzy > 0) * (p.imp ? 2.4 : lerp(3.0, 1.6, L)) + B.rand() * 0.4;
  }
  const charge = td > 18 && B.rand() < 0.5 && !W.stream ? 0.6 : 0;
  const bs = ballStats(p.char, w, charge);
  const speed = bs.maxSpeed * 0.97;
  const ox = m.x + Math.sin(p.yaw + 0.5) * 0.4, oy = m.y + 1.35, oz = m.z + Math.cos(p.yaw + 0.5) * 0.4;
  const flight = td / (speed * 0.9);
  const lead = B.skill * 0.8 * lerp(0.3, 1, L);
  let tx = target.m.x + target.m.vx * flight * lead, tz = target.m.z + target.m.vz * flight * lead, ty = target.m.y + (target.flags & FLAG.crouch ? 0.55 : 0.9);
  const err = (1.15 - B.skill) * (0.6 + td * 0.06) * lerp(2.6, 1, L) * (1 - 0.4 * Math.max(0, E));
  tx += (B.rand() - 0.5) * 2 * err; tz += (B.rand() - 0.5) * 2 * err; ty += (B.rand() - 0.5) * err * 0.6;
  // a boomerang is thrown straight at where it should turn; a snow globe is lobbed
  const v = ballistic(ox, oy, oz, tx, ty, tz, speed, W.boom ? 0 : bs.g, !!W.lob);
  if (!v) return;
  room.doThrow(p, w, [ox, oy, oz], v, charge, ++p.seq);
}
