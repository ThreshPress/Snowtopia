// What the band should be playing (v0.35). Looks at what's going on a few times a second (where you are, what time it
// is, who's throwing snow at you, how the boss fight's going) and tells the conductor: this tune, this lively. The
// notes are in client/js/audio/score.js; how it gets from one to the next is Conductor.js.
import { inCave } from '../../../shared/world/caverns.js';
import { BARN } from '../../../shared/world/herd.js';
import { FEAST } from '../../../shared/world/palace.js';
import { POCKET_MIN_Y, delveAt } from '../../../shared/world/delves.js';

const BOSS_CUE = { workshop: 'boss_jack', hollow: 'boss_paw', lighthouse: 'boss_gull', palace: 'boss_show' };
const ROOM_CUE = { workshop: { '*': 'sneak', hall: 'sneak' }, hollow: { '*': 'hollow' }, lighthouse: { '*': 'sea', stair: 'sneak' }, palace: { '*': 'waltz', steps: 'sky', table: 'table' } };
const AFTER = { workshop: 'toys', hollow: 'hollow', lighthouse: 'sea', palace: 'waltz' }; // (once the fight's won)
const ZONE_CUE = { gardens: 'lake', skyglass: 'stars', village: 'home', workshop: 'toys', forest: 'wild', falls: 'stars', lake: 'lake', mountains: 'wild', camp: 'camp', castle: 'castle', overlook: 'sea', high: 'stars', humbug: 'wild', glacier: 'stars', candles: 'wild', meadow: 'wild', hamlet: 'hamlet' };
const INDOOR = { in_home: 'night', in_cabin: 'night', in_workshop: 'toys', in_shop: 'hamlet' };
const AFTER_DARK = { home: 'night', wild: 'stars' };
const C = (v) => Math.max(0, Math.min(1, v));

// s: what's going on (see read()). Gives { cue, e: how lively (0 to 3), how (see Conductor.play), now: don't wait }
export function choose(s) {
  const quick = { when: 'beat', via: 'drum' }, soft = { when: 'bar', via: 'harp' };
  if (s.theEnd) return { cue: 'end', e: 1, how: soft, now: 1 };
  if (s.boss) return { cue: BOSS_CUE[s.boss.d] || 'boss_jack', e: s.boss.t < 3.2 ? 0.4 : s.boss.open ? 3 : Math.min(3, 1.5 + 0.5 * Math.max(1, s.boss.ph || 1) + (s.boss.k < 0.3 ? 0.5 : 0)), how: { when: 'beat', via: 'drum', open: !!s.boss.open }, now: 1 };
  if (s.gave && s.d === 'palace') return { cue: 'letter', e: 0.5, how: soft, now: 1 };
  if (s.race) return { cue: 'race', e: s.race.on ? 2 + C((s.race.sp - 14) / 10) : 1, how: quick, now: 1 };
  if (s.hockey) return { cue: s.hockey.over ? (s.hockey.won ? 'party' : 'lake') : 'race', e: s.hockey.over ? 1 : s.hockey.wait ? 1 : s.hockey.hot ? 3 : 1.7 + C((s.sp - 5) / 7), how: quick, now: 1 }; // (Waddle Gardens: v0.49)
  if (s.ski) return { cue: 'slopes', e: s.ski.lift ? 0.7 : s.ski.wait ? 1 : s.ski.big ? 3 : 1.3 + 1.5 * C((s.ski.sp - 12) / 14), how: quick, now: 1 }; // (Mount Marzipan: v0.44)
  if (s.slide) return { cue: 'whoosh', e: s.slide.big ? 3 : 1.2 + 1.6 * C((s.slide.sp - 16) / 14), how: quick, now: 1 }; // (down the penguins' underground)
  if (s.fly) return { cue: 'sky', e: s.fly.run === undefined ? 1 + 2 * C((s.fly.sp - 16) / 6) : s.fly.end ? 3 : 1.2 + Math.min(1.8, s.fly.run * 0.2), how: soft, now: 1 };
  if (s.teams) {
    if (s.over) return { cue: s.won ? 'party' : 'home', e: s.won ? 1 : 0, how: soft, now: 1 };
    return { cue: 'battle', e: s.last ? 3 : 1.1 + 1.6 * C(s.heat), how: quick, now: 1 };
  }
  if (s.d) {
    const room = ROOM_CUE[s.d], cue = s.dwon && AFTER[s.d] ? AFTER[s.d] : (s.d === 'palace' && s.wound && s.room === 'waltz' ? 'party' : (room && (room[s.room] || room['*'])) || 'sneak');
    if (s.fight && cue !== 'sneak') return { cue: 'scuffle', e: 1.4 + 1.6 * C(s.heat / 2), how: quick, now: 1 };
    return { cue, e: cue === 'sneak' ? (s.fight ? 1.5 + 1.5 * C(s.heat / 2) : 0.4 + 0.5 * s.move) : cue === 'party' ? 1 : 0.7 * s.move, how: soft, now: 1 };
  }
  if (s.fight) return { cue: 'scuffle', e: 1.4 + 1.6 * C(s.heat / 2), how: quick, now: 1 };
  if (s.sled) return { cue: 'sled', e: 1 + 2 * C((s.sp - 11) / 13), how: quick, now: 1 };
  if (s.zip) return { cue: 'sky', e: 1, how: soft, now: 1 };
  if (s.halls) return { cue: 'hollow', e: 0.35 + 0.6 * s.move, how: soft, now: 1 }; // (the Blue Halls)
  if (s.party) return { cue: 'party', e: 1, how: soft };
  if (s.game) return { cue: 'stables', e: 1.6, how: soft };
  if (s.inside) return { cue: INDOOR[s.inside] || 'night', e: s.inside === 'in_workshop' ? 0.6 : 0.15, how: soft };
  let cue = s.barn ? 'stables' : ZONE_CUE[s.zone] || 'wild'; if (s.night) cue = AFTER_DARK[cue] || cue;
  return { cue, e: (s.night ? 0.55 : 1) * (0.3 + 0.7 * s.move), how: soft };
}

export class ScoreDirector {
  constructor(game) { this.g = game; this.t = 0; this.heat = 0; this.fight = false; this.calmT = 0; this.move = 0; this.sledT = 0; this.night = null; this.e = 0; this.cue = null; this.want = null; this.wantT = 0; this.age = 0; this.boss = null; this.met = {}; this.cold = 0; this.wasFrozen = false; this.ready = false; }
  get audio() { return this.g.audio; }
  welcome() { // (the fights and the little moments get their instruments made early, so they never have to wait)
    const b = this.audio.band; if (!b || this.ready) return; this.ready = true; this.update(1, true); b.prepare(this.g.mode && this.g.mode.teams ? 'battle' : 'scuffle'); b.prepareSting('questStart', 'questDone', 'levelUp', 'found', 'win', 'thaw');
  }
  // somebody got a snowball: you, or a foe of yours (one on you, or two on them, is a fight)
  hit(m, meHit) { const g = this.g, p = g.players.get(meHit ? m.by : m.id); if (!p || p.isMe || !g.isEnemy(p) || g.now < (this.truce || 0)) return; this.heat = Math.min(3, this.heat + (meHit ? 1 : 0.8) * (m.s ? 0.25 : 1)); }
  // a few notes for whoever you're talking to (not every time)
  meet(id) { const t = this.g.now, a = this.audio; if (!(this.met[id] > t - 100) && this.cue !== 'party' && !this.fight) { this.met[id] = t; if (a.playing) a.band.sting(id); } }
  read(dt) {
    const g = this.g, me = g.me, m = me && me.m, s = { heat: this.heat, fight: this.fight, move: this.move }; if (!m) return s;
    const sp = Math.hypot(m.vx, m.vz), T = g.mode && g.mode.teams; s.sp = sp; s.theEnd = !!g.theEnd; this.move += (Math.min(1, sp / 3) - this.move) * Math.min(1, dt * (sp > 1 ? 0.8 : 0.22)); s.move = this.move;
    let foes = 0; if (this.heat > 0.05) for (const p of g.players.values()) if (!p.isMe && !p.frozen && g.isEnemy(p) && Math.hypot(p.x - m.x, p.z - m.z) < 24 && Math.abs(p.y - m.y) < 9) foes++;
    this.heat = Math.max(0, this.heat - dt * (foes ? 0.16 : 0.55)); if (this.heat > 0.85) { this.fight = true; this.calmT = 0; } else if (this.fight && (this.heat <= 0.02 || !foes)) { this.calmT += dt; if (this.calmT > 2.5) this.fight = false; }
    s.heat = this.heat; s.fight = this.fight;
    if (T) { s.teams = true; s.over = g.state === 'ended'; s.won = s.over && this.won; s.last = !!g.overtime || (g.timeLeft > 0 && g.timeLeft < 31); return s; }
    const dv = g.delve, inPocket = m.y > POCKET_MIN_Y, at = inPocket ? delveAt(m.x, m.y, m.z) : null, bi = dv && dv.bossInfo && dv.bossInfo();
    if (at) { const st = dv.st[at.D.id] || {}, pal = dv.v && dv.v.palace && dv.v.palace.palace; s.d = at.D.id; s.room = at.room.id; s.dwon = !!st.w; s.wound = !!(st.b & 1); s.gave = !!(pal && pal.gave && st.w); if (bi) { s.boss = this.watchBoss(at.D.id, st, bi, dt); this.heat = 0; this.fight = s.fight = false; this.truce = g.now + 5; /* (so it isn't still fighting music once they've gone) */ } else this.boss = null; } else this.boss = null;
    if (g.flight && g.flight.on) s.fly = { sp: 16 }; else if (g.sky && g.sky.on && g.sky.r) s.fly = { sp: g.sky.r.v };
    const DL = g.delivery; if (DL && DL.on && DL.r) s.fly = { sp: DL.r.v, run: DL.S.run, end: !!DL.end };
    const W = g.whoosh; if (W && W.on && W.r) s.slide = { sp: W.r.v, big: W.big() };
    const K = g.ski; if (K && K.run) s.ski = { sp: K.run.r.v, wait: g.now < K.run.t0, big: K.run.r.rush > 0 || (K.run.r.air && K.run.r.airT > 0.35) }; else if (K && (K.ride || m.x > 200)) s.ski = { lift: 1, sp: 0 };
    const HK = g.hockey; if (HK && HK.on && HK.s) s.hockey = { over: HK.s.k === 'over', won: HK.last && HK.last.win === HK.my % 2, wait: HK.s.k !== 'play', hot: HK.s.gold || (HK.s.left < 31 && HK.s.k === 'play') };
    const R = g.harbour && g.harbour.race; if (R) s.race = { on: g.now > R.t0, sp: (R.r && R.r.v) || 0 };
    this.sledT = m.sled && sp > 8 ? Math.min(3.2, this.sledT + dt) : Math.max(0, this.sledT - dt); s.sled = this.sledT > (this.cue === 'sled' ? 0.1 : 1); s.zip = !!me.zip || !!m.glide; s.halls = inCave(m.y);
    s.party = !inPocket && Math.hypot(m.x - FEAST.x, m.z - FEAST.z) < 24 && ((g.profile && g.profile.data.collected) || []).includes('scrap_5') && g.partyOn();
    s.game = !!(g.herd && g.herd.bar); s.barn = Math.hypot(m.x - BARN.x, m.z - BARN.z) < 13; const it = !inPocket && g.interiorAt(m.x, m.z, m.y); s.inside = it ? it.id : null;
    const Z = !inPocket && g.world.T.zoneAt(m.x, m.z); s.zone = Z ? Z.id : null; const n = (g.env && g.env.night) || 0; s.night = this.night === null ? n > 0.5 : this.night ? n > 0.4 : n > 0.6; return s;
  }
  // is it going well? A few good hits close together, a new phase, or nearly there: the sun comes out in the music
  watchBoss(d, st, bi, dt) {
    let B = this.boss; const n = (st.pl || []).reduce((a, b) => a + b, 0) + (st.lh || 0) * 3 + (bi.ph || 0) * 2; if (!B || B.d !== d) B = this.boss = { d, t: 0, k: bi.k, n, go: 0, open: false, openT: 0 };
    B.t += dt; if (bi.k < B.k - 0.001) B.go += (B.k - bi.k) * 14; if (n > B.n) B.go += 0.8; B.k = bi.k; B.n = n; B.ph = bi.ph; B.go = Math.max(0, Math.min(2.4, B.go - dt * 0.14)); B.openT += dt;
    if (!B.open && B.t > 12 && B.openT > 9 && (B.go > 1.2 || (bi.k < 0.18 && bi.k > 0))) { B.open = true; B.openT = 0; } else if (B.open && B.openT > 8.5 && B.go < 0.4 && bi.k >= 0.18) { B.open = false; B.openT = 0; } return B;
  }
  update(dt, force) {
    this.t += dt; this.age += dt; const g = this.g, a = this.audio, b = a.band; if (this.t < 0.2 && !force) return; const step = Math.min(this.t, 1); this.t = 0; const s = this.read(step), W = choose(s), me = g.me;
    // the church bell, as it gets dark and as it gets light
    if (this.night !== null && s.night !== undefined && s.night !== this.night && !s.d && !s.teams && (s.zone === 'village' || s.zone === 'hamlet') && !s.fight) a.sting('bell'); if (s.night !== undefined) this.night = s.night;
    const id = W.cue + (W.how.open ? '!' : ''), was = this.cue + (this.open ? '!' : '');
    if (id !== was) {
      if (this.want !== id) { this.want = id; this.wantT = 0; } this.wantT += step; // (wandering along the edge of somewhere doesn't keep changing the tune)
      if (force || this.cue === null || W.now || this.special || (this.wantT > 1.3 && this.age > 9)) { this.cue = W.cue; this.open = !!W.how.open; this.special = !!W.now; this.age = 0; this.want = null; a.music(W.cue, W.how); }
    } else this.want = null;
    const k = W.e > this.e ? 2.2 : 0.3; this.e += Math.max(-k * step, Math.min(k * step, W.e - this.e)); if (force) this.e = W.e; b.energy = this.e;
    b.talk(!!(g.ui && g.ui.dlgEl));
    const fz = !!(me && me.frozen); b.muffle(fz ? 0.8 : 0); if (this.wasFrozen && !fz && !s.over) a.sting('thaw'); this.wasFrozen = fz;
  }
}
