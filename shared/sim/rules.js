// Small pure helpers used by both the Room (authority) and clients (visual prediction),
// so a throw produces exactly the same snowballs everywhere.
import { LAUNCHERS } from '../content/items.js';
import { CHARACTERS } from '../content/characters.js';
import { hash2 } from '../math.js';
export { ROLL } from '../constants.js';

export const LAUNCHER_IDS = Object.keys(LAUNCHERS);

// v0.19 launcher tricks, set on each snowball when it's thrown (the Room and every client do the same, so the
// shared stepBall flies it the same way everywhere). r/dmg/splash/knock: the ball's starting values.
// Boomerang: a loop T seconds long that heads out to the aim point (D metres away, set by how hard it's thrown)
// and back, swinging side * D to one side on the way out and the other on the way home.
export const BOOM = { T: 2.2, side: 0.28, catchR: 1.7 };
export function boomPath(vx, vz) {
  const hs = Math.hypot(vx, vz) || 1, ax = vx / hs, az = vz / hs;
  const D = (hs * BOOM.T) / (Math.PI * Math.hypot(1, 2 * BOOM.side));
  return [ax, az, -az, ax, D, D * BOOM.side, BOOM.T];
}
export function ballInit(w, vx, vz, r, dmg, splash, knock) {
  const W = LAUNCHERS[w] || LAUNCHERS.snowball, o = {};
  if (W.hop) o.hop = true;
  if (W.skim) o.skim = true;
  if (W.life) o.life = W.life;
  if (W.roll) { o.roll = true; o.r0 = r; o.dmg0 = dmg; o.spl0 = splash; o.kn0 = knock; }
  if (W.boom) o.boom = boomPath(vx, vz);
  if (W.pierce) o.pierce = W.pierce;
  return o;
}
// A Snow Globe shattering: the velocities of its little snowballs, a ring turned by the ball's key (so every
// machine agrees where each one goes).
export function splitVel(key, n) {
  const a0 = (numId(key) & 1023) / 1023 * Math.PI * 2, out = [];
  for (let k = 0; k < n; k++) { const a = a0 + (k / n) * Math.PI * 2; out.push([Math.cos(a) * 4.6, 5.4, Math.sin(a) * 4.6]); }
  return out;
}

export function ballStats(charId, wId, charge) {
  const W = LAUNCHERS[wId] || LAUNCHERS.snowball;
  const st = (CHARACTERS[charId] || CHARACTERS.jingle).stats;
  const c = Math.max(0, Math.min(1, charge || 0));
  return {
    r: W.r * (st.ballSize || 1) * (1 + 0.4 * c),
    dmg: W.dmg * (st.damage || 1) * (1 + 0.6 * c),
    g: W.grav, splash: W.splash || 0, knock: W.knock || 0, bounce: W.bounce || 0,
    maxSpeed: W.speed * 1.05 * (1 + 0.45 * c), // v0.9: snowballs fly 5% faster
  };
}

export function throwCooldown(charId, wId, frenzy) {
  const W = LAUNCHERS[wId] || LAUNCHERS.snowball;
  const st = (CHARACTERS[charId] || CHARACTERS.jingle).stats;
  return (W.cd / (st.throwRate || 1)) * (frenzy ? 0.34 : 1) * 0.9; // v0.9: 10% quicker throws
}

// Scooping more snow (reloading) is a touch quicker too.
export function reloadTime(wId) { return (LAUNCHERS[wId] || LAUNCHERS.snowball).reload * 0.88; }

// Expand one throw into its snowballs (multi-shot fans and jitter are deterministic).
// A 'chaos' launcher (the Blizzard Blaster) scatters its balls: each gets its own direction, speed, size
// (rs: radius scale) and sideways flutter (wob), all from a hash of the throw so every machine agrees.
// The first ball always flies close to the aim, so aiming still matters.
export function expandThrow(ownerNum, seq, wId, v, pw = '') {
  const W = LAUNCHERS[wId] || LAUNCHERS.snowball;
  const n = W.count || 1, spread = ((W.spread || 0) * Math.PI) / 180;
  const out = [];
  const sp = Math.hypot(v[0], v[1], v[2]) || 1;
  for (let k = 0; k < n; k++) {
    let yawOff = 0, pitchOff = 0, spd = 1, rs = 1, wob = null;
    if (n > 1 && W.chaos) {
      const H = (j) => hash2(seq, k * 13 + j, ownerNum);
      const wide = k === 0 ? 0.25 : 1;
      yawOff = (H(1) - 0.5) * spread * 2.2 * wide; pitchOff = (H(2) - 0.5) * spread * 1.1 * wide;
      spd = 0.86 + H(3) * 0.24; rs = 0.75 + H(4) * 0.6;
      wob = [(H(5) < 0.5 ? -1 : 1) * (8 + H(6) * 8), 7 + H(7) * 6, H(8) * Math.PI * 2];
    } else if (n > 1) yawOff = (k - (n - 1) / 2) * spread;
    else if (spread) { yawOff = (hash2(seq, k, ownerNum) - 0.5) * spread * 2; pitchOff = (hash2(seq, k + 7, ownerNum) - 0.5) * spread * 1.4; }
    let [vx, vy, vz] = v;
    if (yawOff) { const c = Math.cos(yawOff), s = Math.sin(yawOff); [vx, vz] = [vx * c + vz * s, -vx * s + vz * c]; }
    if (pitchOff) vy += pitchOff * sp;
    const b = { k, vx: vx * spd, vy: vy * spd, vz: vz * spd };
    if (rs !== 1) b.rs = rs;
    if (wob) b.wob = wob;
    out.push(b);
  }
  // Triple Shot power: two extra balls fanned out to the sides
  if (pw && pw.includes('t')) {
    const base = out.slice();
    for (const s of [-1, 1]) for (const b of base) {
      const a = s * 0.13, c = Math.cos(a), sn = Math.sin(a);
      out.push({ ...b, k: b.k + (s < 0 ? 20 : 40), vx: b.vx * c + b.vz * sn, vy: b.vy, vz: -b.vx * sn + b.vz * c });
    }
  }
  return out;
}

// Power-ups that drop into battles. Effects are server-side; clients mirror them for feel.
export const POWERS = {
  triple: { name: 'Triple Shot', dur: 10, color: '#5cc8ff' },
  giant: { name: 'Giant Snowballs', shots: 4, color: '#ffffff' },
  speed: { name: 'Zoomy Boots', dur: 8, color: '#7be07b' },
  shield: { name: 'Marshmallow Shield', dur: 12, hits: 3, color: '#ffb3d9' },
  frenzy: { name: 'Snowball Frenzy', dur: 6, color: '#ffcc4d' },
  warm: { name: 'Toasty Warm', color: '#ff7a4a' },
};
export function powerBall(bs, pw) {
  if (!pw || !pw.includes('g')) return bs;
  return { ...bs, r: bs.r * 2.3, dmg: Math.round(bs.dmg * 1.6), splash: Math.max(bs.splash || 0, 2.4), knock: (bs.knock || 0) + 4 };
}

export function numId(id) { let h = 7; for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0; return h; }

// Seconds a frozen player waits before popping back at base in battles. A team that's 3 or more
// freezes behind gets back into the fight a little sooner, and a team well ahead a little later,
// which keeps matches from snowballing into a rout.
export function respawnDelay(mode, scores, team) {
  const base = mode.respawn > 0 ? mode.respawn : mode.selfThaw || 0;
  if (!base || mode.id !== 'teamBattle' || !scores || !team) return base;
  const other = team === 'peppermint' ? 'frost' : 'peppermint', lead = (scores[team] || 0) - (scores[other] || 0);
  return lead <= -3 ? base * 0.7 : lead >= 3 ? base * 1.2 : base;
}
