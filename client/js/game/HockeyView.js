// Snow hockey on your screen (v0.49). The Room decides who's got the puck, what's saved and what's in
// (shared/sim/Hockey.js); you skate yourself, with the puck on your own stick at once, and in between the Room's messages
// a loose puck slides by the very same steps (shared/world/hockey.js). The Waddle Gang are drawn in a handful of calls:
// everybody's body in one, everybody's flippers in another. When nobody's playing they're out there practising.
import { Node, Material, Instanced } from '../engine/scene.js';
import { GB, EMIT, withQuality } from '../engine/geometry.js';
import { m4 } from '../engine/math3d.js';
import { ICE_Y } from '../../../shared/world/aurora.js';
import { RINK, GOAL, PUCK, HOCKEY as H, TEAMS, NAMES, BENCH, SCORE_AT, towards, spotOf, worth, boards, stepPuck, atStick } from '../../../shared/world/hockey.js';
import { skaterGeo, stickGeo, puckGeo, puckRing, digits, hatGeo, goalieGeo, flipperGeo } from '../assets/procedural/hockey.js';

const R = Math.random, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), hyp = Math.hypot, Y = ICE_Y + 0.02;
const COL = [[0.95, 0.28, 0.36], [0.25, 0.6, 1]], PARTY = [[1, 0.36, 0.5], [0.24, 0.86, 0.52], [1, 0.79, 0.24], [0.24, 0.6, 1]], S = 1.32, SHOULDER = [0.27, 0.62, 0];
const GO = ['Up the Peppermints!', 'Go, Icicles!'];

export class HockeyView {
  constructor(game) {
    this.g = game; this.root = new Node(); game.scene.add(this.root); this.t = 0; this.s = null; this.on = false; this.my = -1; this.m = m4.create(); this.f = m4.create(); this.o = m4.create(); this.puck = { x: RINK.x, z: RINK.z, vx: 0, vz: 0, r: PUCK.r0 }; this.who = -1; this.hats = []; this.hudT = 0; this.lamp = [0, 0]; this.swing = new Map(); this.sent = -9; this.told = {}; this.wasSkating = false;
    this.men = Array.from({ length: 6 }, (_, k) => ({ k, team: k % 2, x: RINK.x, z: RINK.z, yaw: 0, tx: 0, tz: 0, tyaw: 0, vx: 0, vz: 0, down: 0, lie: 0, spin: 0, ph: k, set: false })); this.keep = [0, 1].map((team) => ({ team, z: 0, tz: 0, down: 0, lie: 0, v: 0, cheer: 0 }));
  }
  welcome(m) { this.enabled = this.g.mode.id === 'freeRoam'; this.stop(); if (m && this.enabled) this.game(m); }
  get mine() { return this.on && this.s && this.s.k === 'play' && this.who === this.my; }           // the puck's on your stick
  near(d = 95) { const c = this.g.cam.pos; return c[1] < 60 && hyp(c[0] - RINK.x, c[2] - RINK.z) < d; }
  name(k) { const id = this.s && this.s.who[k], p = id && this.g.players.get(id); return p ? (p.isMe ? 'You' : p.info.name) : null; }

  build() {
    if (this.puckN) return; const a = this.g.assets, r = this.root, c = (k, f, sn = 60) => a.cached('hockey:' + k, () => withQuality({ bevel: 0 }, () => { const q = f(); return sn ? q.smoothNormals(sn) : q; })), mat = (o) => new Material({ toon: 0, rim: 0.7, spec: 0.25, ...o });
    this.skin = [0, 1].map((t) => new Instanced(c('sk' + t, () => skaterGeo(GB, TEAMS[t])), mat(), 3)); this.big = [0, 1].map((t) => new Instanced(c('gk' + t, () => goalieGeo(GB, TEAMS[t])), mat(), 1)); this.wing = new Instanced(c('wing', () => flipperGeo(GB)), mat({ castShadow: false }), 16); this.sticks = [0, 1].map((t) => new Instanced(c('st' + t, () => stickGeo(GB, TEAMS[t]), 0), mat({ castShadow: false }), 4)); r.add(...this.skin, ...this.big, this.wing, ...this.sticks);
    this.puckN = new Node(c('puck', () => puckGeo(GB), 40), mat({ rim: 0.3 })); this.ringMat = new Material({ unlit: true, glow: 0, transparent: true, alpha: 0.75, depthWrite: false, castShadow: false, receiveShadow: false, cull: false }); this.ring = new Node(c('ring', () => puckRing(GB), 0), this.ringMat); r.add(this.puckN, this.ring);
    this.digitMat = new Material({ unlit: true, glow: 0.35, castShadow: false, receiveShadow: false }); this.score = new Node(null, this.digitMat); this.score.setPos(SCORE_AT.x, ICE_Y, SCORE_AT.z); this.score.setRot(0, Math.PI, 0); this.score.maxDist = 130; r.add(this.score); this.drawn = '';
    this.hatN = new Instanced(c('hat', () => hatGeo(GB)), mat(), 18); r.add(this.hatN); this.hatN.count = 0;
  }
  // ---------------------------------------------------------------- from the Room
  game(m) {
    const was = this.s; this.s = { k: m.st || (m.k === 'game' ? 'join' : m.k), score: m.s || [0, 0], left: m.l ?? H.time, pt: m.pt || 0, gold: !!m.gold, who: m.who || [], at: this.g.now }; const id = this.g.me ? this.g.me.id : this.g.myId; this.my = this.s.who.indexOf(id); this.on = this.my >= 0; if (!was) for (const q of this.men) q.set = false;
  }
  on_hk(m) {
    if (!this.enabled) return; const g = this.g, A = g.audio, E = g.effects, near = this.near(80), ui = g.ui;
    if (m.k === 'game') {
      const was = this.on; this.game(m); if (this.on && !was) this.begin();
      else if (m.new && m.new !== (g.me && g.me.id) && this.on) { const p = g.players.get(m.new); ui.toast((p ? p.info.name : 'Somebody') + ' is playing for the ' + NAMES[TEAMS[this.s.who.indexOf(m.new) % 2]] + '!', 'good', undefined, true); } return;
    }
    if (m.k === 'full') { ui.toast('That side has three of you already. Try the other bench!', 'tip'); return; }
    if (m.k === 'off') { const was = this.on; this.stop(m); if (was) { ui.hkBar(null); ui.hkEnd(null); ui.hush(false); } return; }
    if (!this.s) return; const s = this.s;
    if (m.k === 'face') { Object.assign(s, { k: 'face', score: m.s, left: m.l, gold: !!m.gold }); this.who = -1; Object.assign(this.puck, { x: RINK.x, z: RINK.z, vx: 0, vz: 0, r: m.gold ? PUCK.big + 0.02 : PUCK.r0 }); if (this.on) { ui.hkEnd(null); ui.hush(true); A.play('whistle', { vol: 0.6 }); ui.callout('Face-off!', 'good'); } }
    else if (m.k === 'drop') { s.k = 'play'; if (near) { A.play('whistle', { vol: 0.5, pitch: 1.2 }); E.puff(RINK.x, Y + 0.2, RINK.z, 0.5, 10); } if (this.on && !this.told.go) { this.told.go = 1; ui.toast(ui.isTouch ? 'Skate over the puck to pick it up. Then a throw is a shot!' : 'Skate over the puck to pick it up. Then throw to shoot!', 'tip', undefined, true); } }
    else if (m.k === 'take') { const old = this.who; this.who = m.m; if (near) A.play('stick', { pos: [this.puck.x, Y, this.puck.z], vol: m.m === this.my ? 0.8 : 0.4 }); if (m.m === this.my) { this.got = g.now; if (navigator.vibrate && ui.isTouch) try { navigator.vibrate(10); } catch (e) { /* fine */ } } void old; }
    else if (m.k === 'nick') { if (m.o === this.my) { ui.pop('Pinched!', 'dodge'); if (!this.told.bowl) { this.told.bowl = 1; ui.toast('Get it back: bowl them over with a snowball and the puck comes loose!', 'tip', undefined, true); } } else if (m.m === this.my) ui.pop('Got it!', 'crit'); }
    else if (m.k === 'shot') { const P = this.puck; this.who = -1; if (!(m.m === this.my && g.now - this.sent < 0.6)) { P.vx = Math.sin(m.a) * m.v; P.vz = Math.cos(m.a) * m.v; this.swing.set(m.m, 0.35); if (near) A.play('slap', { pos: [P.x, Y, P.z], vol: 0.7, pitch: m.p ? 1.25 : 1 }); } if (near && !m.p) E.puff(P.x, Y + 0.15, P.z, 0.35, 8); }
    else if (m.k === 'save') { const K = this.keep[m.g]; K.cheer = 0.8; if (near) { A.play('thump', { pos: [this.puck.x, Y, this.puck.z], vol: 0.8 }); E.puff(this.puck.x, Y + 0.4, this.puck.z, 0.5, 14); } if (this.on && m.m === this.my) ui.pop('Saved!', 'dodge'); }
    else if (m.k === 'post') { if (near) { A.play('knock', { pos: [m.x, Y, m.z], vol: Math.min(0.8, m.v / 18) }); E.puff(m.x, Y + 0.2, m.z, 0.3, 6); } }
    else if (m.k === 'down') { const q = m.m !== undefined ? this.men[m.m] : this.keep[m.g]; q.spin = 1; if (near) { const x = m.m !== undefined ? q.x : this.keepX(q), z = m.m !== undefined ? q.z : q.z; A.play('bonk', { pos: [x, Y, z], vol: 0.7, pitch: 1.2 }); if (m.m !== undefined) A.play('whee', { pos: [x, Y, z], vol: 0.35, pitch: 1.5 }); E.puff(x, Y + 0.5, z, 0.7, 16); } if (m.by === this.my) { ui.pop(m.m !== undefined ? 'Bowled over!' : 'Dizzy goalie!', 'crit'); g.track('hkbowl'); } else if (m.m === this.my) { ui.pop('Oof! Lost it', 'dodge'); g.rig.shake(0.2, 0.15); } }
    else if (m.k === 'gold') { s.gold = true; s.left = 0; if (this.on) { this.shout('Next goal wins!', 'And it\'s a big one'); A.play('horn', { vol: 0.5 }); } }
    else if (m.k === 'puffed') { if (this.on) ui.toast('The goalies are getting puffed...', 'good', undefined, true); }
    else if (m.k === 'goal') this.goal(m, near);
    else if (m.k === 'over') this.over(m, near);
  }
  on_hks(m) {
    if (!this.enabled) return; if (!this.s) this.s = { k: 'play', score: [0, 0], left: m.c, pt: 0, gold: false, who: [], at: this.g.now }; const P = this.puck, s = this.s; s.left = m.c;
    const [x, z, vx, vz, r, who] = m.p; if (who !== this.who && !(this.my >= 0 && who === this.my && this.g.now - this.sent < 0.5)) this.who = who; P.r += (r - P.r) * 0.5;
    if (this.who < 0) { const far = hyp(x - P.x, z - P.z) > 3; if (this.g.now - this.sent > 0.35 || far) { const k = far ? 1 : 0.4; P.x += (x - P.x) * k; P.z += (z - P.z) * k; P.vx += (vx - P.vx) * (far ? 1 : 0.7); P.vz += (vz - P.vz) * (far ? 1 : 0.7); } }
    m.m.forEach((q, k) => { const v = this.men[k]; if (!q) { v.set = false; return; } [v.tx, v.tz, v.tyaw, v.down] = q; if (!v.set || hyp(v.tx - v.x, v.tz - v.z) > 5) { v.x = v.tx; v.z = v.tz; v.yaw = v.tyaw; v.set = true; } }); m.k.forEach((q, i) => { this.keep[i].tz = q[0] - RINK.z; this.keep[i].down = q[1]; });
  }
  // our own news gets through while everything else out there waits (UI.hush)
  shout(a, b) { const ui = this.g.ui, h = ui.held; ui.held = null; ui.banner(a, b); ui.held = h; }
  begin() {
    const g = this.g, d = towards(this.my % 2), t = TEAMS[this.my % 2]; this.build(); g.me.m.sled = false; if (g.me.building) g.toggleBuild(); g.rig.yaw = d * Math.PI / 2; g.rig.pitch = -0.2; g.audio.play('bell', { vol: 0.5 }); g.ui.hush(true); this.shout(NAMES[t], 'Three a side. First to ' + H.goals + ' wins'); this.wasSkating = true;
  }
  stop() { this.s = null; this.on = false; this.my = -1; this.who = -1; if (this.wasSkating) { this.wasSkating = false; for (const v of [this.g.me && this.g.me.view]) if (v) this.bare(v); } }
  goal(m, near) {
    const g = this.g, s = this.s, E = g.effects, us = this.on && this.my % 2 === m.team, who = m.by >= 0 ? this.name(m.by) : null, t = NAMES[TEAMS[m.team]], net = 1 - m.team, x = RINK.x + (net ? 1 : -1) * (RINK.hw + 0.4); s.k = 'goal'; s.score = m.s; this.who = -1; this.lamp[net] = 4; this.puck.gone = true; for (const q of this.keep) if (q.team === m.team) q.cheer = 3;
    if (near) { E.shatter(m.x, ICE_Y, m.z, m.r * 1.4); E.puff(m.x, Y + 0.5, m.z, 1.2, 34); E.confetti(x, Y + 1.8, RINK.z, PARTY, 26, 4, 6); g.audio.play('horn', { vol: this.on ? 0.75 : 0.4 }); g.audio.play('cheer', { vol: this.on ? 0.8 : 0.4 }); }
    if (!this.on) return; const mine = m.by === this.my, line = m.own ? 'It went in off somebody\'s flipper' : mine ? (m.n > 1 ? 'You scored a big one!' : m.as >= 0 && !this.name(m.as) ? 'Lovely pass, that' : 'You scored!') : who ? who + ' scored for the ' + t : us ? 'The Waddle Gang are on your side today' : 'Never mind. Straight back at them!';
    this.shout(us ? (m.n > 1 ? 'GOAL! It counts double!' : 'GOAL!') : 'Goal for the ' + t, line); if (us) { g.kick(0.35); if (this.g.ui.fancy) E.fireworks(x, Y + 3, RINK.z, 2); }
    if (mine) { g.track('hkgoals'); g.profile.save(); g.celebrate && g.celebrate('#ffd86a'); if (m.h === 3) { g.track('hktrick', 3, true); setTimeout(() => { if (g.alive === false) return; this.hatsOff(); this.shout('HAT TRICK!', 'Three goals! And that\'s what everybody\'s hats are for'); g.audio.play('victory', { vol: 0.7 }); }, 2100); } }
  }
  over(m, near) {
    const g = this.g, s = this.s; s.k = 'over'; s.score = m.s; if (near) g.audio.play('whistle', { vol: 0.7 }); if (!this.on) return; const won = m.win === this.my % 2; g.audio.play(won ? 'victory' : 'quest', { vol: 0.8 }); if (won) { g.track('hkwins'); g.profile.save(); g.effects.fireworks(RINK.x, Y + 4, RINK.z, 4); } this.last = m; setTimeout(() => { if (g.alive !== false && this.s && this.s.k === 'over' && this.on) g.ui.hkEnd(g, m, this.my, this.s.who.map((_, k) => this.name(k))); }, 1500);
  }
  hatsOff() { const d = RINK; this.build(); for (let i = 0; i < 18; i++) this.hats.push({ x: d.x + (R() - 0.5) * 26, z: d.z + (R() - 0.5) * 15, y: Y + 7 + R() * 7, v: 0, a: R() * 6, s: (R() - 0.5) * 9, r: R() * 6, t: 0, c: 0 }); if (this.hats.length > 18) this.hats.splice(0, this.hats.length - 18); }

  // ---------------------------------------------------------------- you
  join(team) { this.g.send({ t: 'hk', a: 'join', team, w: Math.min(12, (this.g.profile.data.stats.hkwins | 0)) }); }
  leave() { this.g.ui.closeModal(); this.g.send({ t: 'hk', a: 'leave' }); }
  again() { this.g.ui.hkEnd(null); this.g.ui.hush(4); /* (some of what you missed, while everybody lines up) */ this.g.send({ t: 'hk', a: 'again' }); }
  // with the puck, a throw's a shot (Game.fire asks first)
  shoot() {
    const g = this.g, me = g.me, yaw = g.rig.yaw; if (!this.mine) return false; if (g.now - this.sent < 0.25) return true; this.sent = g.now; const r2 = (v) => Math.round(v * 100) / 100, m = me.m; me.yaw = yaw;
    g.send({ t: 'st', s: [r2(m.x), r2(m.y), r2(m.z), r2(m.vx), r2(m.vy), r2(m.vz), r2(yaw), r2(g.rig.pitch), me.anim, me.flagsOut || 0] }); g.send({ t: 'hk', a: 'shoot', y: r2(yaw) }); const P = this.puck; [P.x, P.z] = atStick(m.x, m.z, yaw, P.r); P.vx = Math.sin(yaw) * H.shot; P.vz = Math.cos(yaw) * H.shot; this.who = -1; this.swing.set(this.my, 0.35); g.audio.play('slap', { vol: 0.9 }); g.effects.puff(P.x, Y + 0.15, P.z, 0.4, 10); me.lastThrow = performance.now() / 1000; g.yawLockT = 0.4; g.kick(0.12); return true;
  }
  // skates on: grip, and the boards
  mods(o) { if (this.on) { o.iceGrip = true; o.mult *= H.pace; if (this.mine) o.mult *= H.carry; } }
  confine(m) { if (!this.on || m.y > 20) return; const q = { x: m.x, z: m.z, vx: m.vx, vz: m.vz }, hit = boards(q, 0.45, 0.15); m.x = q.x; m.z = q.z; m.vx = q.vx; m.vz = q.vz; for (const K of this.keep) { const x = this.keepX(K), z = RINK.z + K.z, dx = m.x - x, dz = m.z - z, d = hyp(dx, dz) || 1e-3; if (d < 0.95) { m.x = x + dx / d * 0.95; m.z = z + dz / d * 0.95; } } if (hit > 6) { this.g.audio.play('knock', { vol: 0.4 }); this.g.effects.puff(m.x, m.y + 0.4, m.z, 0.4, 8); } }
  // who your snowballs go for when you haven't got the puck: whoever has, then whoever's nearest in front of you
  target(fx, fz) {
    if (!this.on || this.mine || !this.s || this.s.k === 'over') return null; const m = this.g.me.m; let best = null, bs = 9; for (const q of this.men) { if (q.team === this.my % 2 || q.down || !q.set) continue; const dx = q.x - m.x, dz = q.z - m.z, d = hyp(dx, dz) || 1, a = Math.acos(clamp((dx * fx + dz * fz) / d, -1, 1)); if (d > 24 || a > 0.7) continue; const w = a + d * 0.03 - (q.k === this.who ? 0.6 : 0); if (w < bs) { bs = w; best = q; } } if (!best) return null; const o = this.aimed ||= { gem: 1, frozen: false, flags: 0, anim: 0, info: { imp: true, name: '' }, view: { root: { visible: true }, height: 1.5 } }; o.id = 'hk' + best.k; o.x = best.x; o.y = Y - 0.25; o.z = best.z; o.svx = best.vx; o.svz = best.vz; return o;
  }
  // what the helper points at: the puck (or the goal, once you've got it)
  goal2() { if (!this.on || !this.s || (this.s.k !== 'play' && this.s.k !== 'face')) return null; const d = towards(this.my % 2); return this.mine ? { x: RINK.x + d * (RINK.hw + 1), y: Y + 2.9, z: RINK.z, icon: 'flag', label: 'Shoot!' } : { x: this.puck.x, y: Y + 1.5, z: this.puck.z, icon: 'ball', label: 'Puck' }; }
  prompts(opts, m) {
    if (!this.enabled || m.y > 4 || hyp(m.x - RINK.x, m.z - RINK.z) > 40) return;
    if (this.on) return; if (this.s && this.s.k === 'over') return;
    for (const t of TEAMS) { const B = BENCH[t], d = hyp(m.x - B.x, m.z - B.z - 0.6); if (d < 3.4) opts.push({ d: d * 0.6, x: B.x, z: B.z, label: 'Play hockey for the ' + NAMES[t], icon: 'hockey', act: () => this.join(t) }); }
  }
  get busy() { return this.on; }

  // ---------------------------------------------------------------- every frame
  keepX(K) { return RINK.x - towards(K.team) * (RINK.hw - 1.0); }
  update(dt) {
    if (!this.enabled) return; const g = this.g, near = this.near(); this.t += dt; this.root.visible = near;
    if (this.t > 45 && !this.told.lake && !this.on && g.quests && g.quests.welcome && g.quests.welcome.done && !g.newHere && !g.ui.modalEl && !g.ui.dlgEl && !g.ui.held) { this.told.lake = 1; const t = g.profile.data.tips; if (!t.lake49) { t.lake49 = 1; g.profile.save(); if (!near && g.me.m.y < 200) g.ui.toast('Aurora Lake has grown! There\'s snow hockey to play, and something is humming behind the frozen falls. Menu, Go to, The lake.', 'tip'); } } if (!near) { if (this.on) g.ui.hkBar(null); return; } this.build();
    const s = this.s, P = this.puck, t = this.t; if (s) { if (s.k === 'play' && s.left > 0) s.left = Math.max(0, s.left - dt); if (s.k === 'face') P.gone = false; }
    // the penguins: to where the Room says, or round and round, practising
    for (const v of this.men) {
      if (!s) { const a = t * (0.5 + v.k * 0.03) * (v.team ? -1 : 1) + v.k * 1.05, r = 5.2 + (v.k % 3) * 1.5, c = RINK.x + (v.team ? 8.5 : -8.5), x = c + Math.sin(a) * r, z = RINK.z + Math.sin(a * 2) * r * 0.62; v.tx = x; v.tz = z; v.tyaw = Math.atan2(x - v.x, z - v.z); v.down = 0; if (!v.set) { v.x = x; v.z = z; v.set = true; } }
      if (!v.set) continue; const ox = v.x, oz = v.z, k = 1 - Math.exp(-dt * (s ? 11 : 6)); v.x += (v.tx - v.x) * k; v.z += (v.tz - v.z) * k; v.yaw += wrap(v.tyaw - v.yaw) * (1 - Math.exp(-dt * 12)); const q = Math.min(1, dt * 8); v.vx += ((v.x - ox) / Math.max(dt, 1e-3) - v.vx) * q; v.vz += ((v.z - oz) / Math.max(dt, 1e-3) - v.vz) * q; v.lie += ((v.down ? 1 : 0) - v.lie) * Math.min(1, dt * 10); v.ph += dt * (3 + hyp(v.vx, v.vz) * 1.1);
      if (v.down) { v.yaw += dt * 9; if (R() < dt * 20) g.effects.soft.add(v.x, Y + 0.1, v.z, (R() - 0.5) * 2, 1, (R() - 0.5) * 2, 0.4, 0.16, [1, 1, 1], { grav: 4 }); } else if (hyp(v.vx, v.vz) > 5 && R() < dt * 5) g.effects.soft.add(v.x, Y + 0.05, v.z, -v.vx * 0.1, 0.9, -v.vz * 0.1, 0.35, 0.1, [1, 1, 1], { grav: 4 });
    }
    for (const K of this.keep) { const want = s ? K.tz : Math.sin(t * 0.8 + K.team * 2) * 1.1; const o = K.z; K.z += (want - K.z) * (1 - Math.exp(-dt * 12)); K.v += ((K.z - o) / Math.max(dt, 1e-3) - K.v) * Math.min(1, dt * 8); K.lie += ((K.down ? 1 : 0) - K.lie) * Math.min(1, dt * 9); K.cheer = Math.max(0, K.cheer - dt); }
    this.movePuck(dt); this.draw(dt); this.people(dt); this.hatFall(dt); this.board(); for (let i = 0; i < 2; i++) if (this.lamp[i] > 0) { this.lamp[i] -= dt; if (R() < dt * 14) g.effects.glow.add(RINK.x + (i ? 1 : -1) * (RINK.hw + 0.05), Y + GOAL.h + 0.8, RINK.z, (R() - 0.5) * 2, R() * 1.5, (R() - 0.5) * 2, 0.4, 0.5, i ? [0.5, 0.8, 1] : [1, 0.45, 0.5], { grav: 0 }); }
    this.hudT -= dt; if (this.on && s && this.hudT <= 0) { this.hudT = 0.1; g.ui.hkBar({ s: s.score, left: s.left, gold: s.gold, big: worth(P.r) > 1 && s.k === 'play', k: s.k, my: this.my % 2, has: this.who >= 0 ? this.who % 2 : -1, need: H.goals }); }
  }
  movePuck(dt) {
    const g = this.g, s = this.s, P = this.puck; this.puckN.visible = this.ring.visible = !!s && !P.gone && s.k !== 'over' && s.k !== 'join'; if (!s) return; const w = this.who;
    if (s.k === 'play' && w >= 0) {
      const id = s.who[w], p = id && g.players.get(id), mine = p && p.isMe, x = mine ? g.me.m.x : p ? p.x : this.men[w].x, z = mine ? g.me.m.z : p ? p.z : this.men[w].z, yaw = mine ? g.me.yaw : p ? p.yaw : this.men[w].yaw, sway = Math.sin(this.t * 6) * 0.16 * Math.min(1, hyp(P.vx, P.vz) / 5), [ax, az] = atStick(x, z, yaw + sway, P.r), c = { x: ax, z: az, vx: 0, vz: 0 }; boards(c, P.r * 0.9, 0, true); const k = 1 - Math.exp(-dt * 22), ox = P.x, oz = P.z; P.x += (c.x - P.x) * k; P.z += (c.z - P.z) * k; P.vx = (P.x - ox) / Math.max(dt, 1e-3); P.vz = (P.z - oz) / Math.max(dt, 1e-3);
    } else if (s.k === 'play') { const q = stepPuck(P, dt); if (q.goal !== null) { P.vx = P.vz = 0; } }
    const big = P.r >= PUCK.big, face = s.k === 'face', drop = face ? Math.max(0, Math.sin(this.t * 3)) * 0.06 : 0; this.spin = (this.spin || 0) + dt * hyp(P.vx, P.vz) * 0.5; this.puckN.setPos(P.x, Y + drop, P.z); this.puckN.setRot(0, this.spin, 0); this.puckN.setScale(P.r * 1.12, P.r * 0.95, P.r * 1.12);
    // a ring on the ice in the colours of whoever had it last, so your eye never loses it
    const tm = w >= 0 ? w % 2 : -1, c = big ? [1, 0.82, 0.25] : tm >= 0 ? COL[tm] : [0.16, 0.24, 0.5]; for (let i = 0; i < 3; i++) this.ringMat.tint[i] += (c[i] - this.ringMat.tint[i]) * Math.min(1, dt * 10); const pul = P.r * (1.75 + 0.14 * Math.sin(this.t * (big ? 9 : 5))); this.ring.setPos(P.x, Y + 0.075, P.z); this.ring.setScale(pul, 1, pul); this.ring.setRot(0, this.t * 0.8, 0);
    const sp = hyp(P.vx, P.vz); if (sp > 9 && R() < dt * 45) g.effects.soft.add(P.x, Y + 0.12, P.z, (R() - 0.5), 0.6, (R() - 0.5), 0.35, 0.13 + P.r * 0.1, big ? [1, 0.9, 0.55] : [1, 1, 1], { grav: 2, grow: 0.8 }); if (big && R() < dt * 9) g.effects.sparkle(P.x, Y + 0.4, P.z, [1, 0.85, 0.3], 1, 0.5);
  }
  draw() {
    const n = [0, 0], st = [0, 0]; let w = 0; const s = this.s, wing = (x, y, z, lie, yaw, roll, sc, flap) => { m4.compose(this.m, x, y, z, lie * Math.PI / 2, yaw, roll, sc, sc, sc); for (const sd of [-1, 1]) { m4.compose(this.f, sd * SHOULDER[0], SHOULDER[1], 0, 0, 0, sd * flap, 1, 1, 1); m4.mul(this.o, this.m, this.f); this.wing.set(w++, this.o); } m4.compose(this.m, x, y, z, lie * Math.PI / 2, yaw, roll, sc, sc, sc); };
    const stick = (t, x, y, z, yaw, sc, swing, side = 1) => { m4.compose(this.f, 0.3 * side, 0.62, 0.3, -0.5 - swing * 1.3, swing * 0.9 * side, 0.1 * side, 1 / 1, 1, 1); m4.compose(this.o, x, y, z, 0, yaw, 0, sc, sc, sc); const q = m4.mul(m4.create(), this.o, this.f); this.sticks[t].set(st[t]++, q); };
    for (const v of this.men) {
      if (!v.set || (s && s.who[v.k])) continue; const sp = hyp(v.vx, v.vz), sk = Math.sin(v.ph) * Math.min(1, sp / 4), party = s && s.k === 'goal' && this.lamp[1 - v.team] > 0, hop = party ? Math.abs(Math.sin(this.t * 7 + v.k)) * 0.4 : 0, sw = this.swing.get(v.k) || 0; wing(v.x, Y + hop + v.lie * 0.36, v.z, v.lie + (sp > 3 ? 0.12 : 0) * (1 - v.lie), v.yaw + sk * 0.16, sk * 0.14, S, party || v.down ? 1.4 + Math.sin(this.t * 24 + v.k) * 0.6 : 0.5 + Math.abs(sk) * 0.3); this.skin[v.team].set(n[v.team]++, this.m); if (v.lie < 0.5) stick(v.team, v.x, Y + hop, v.z, v.yaw, S, Math.sin(Math.min(1, sw / 0.35) * Math.PI));
    }
    this.skin.forEach((q, i) => { q.count = n[i]; }); this.keep.forEach((K, i) => { const x = this.keepX(K), d = towards(K.team), hop = K.cheer > 0 ? Math.abs(Math.sin(this.t * 9)) * 0.35 : 0, yaw = d * Math.PI / 2 + (K.down ? Math.sin(this.t * 9) * 0.6 : clamp(K.v * -d * 0.06, -0.3, 0.3)); wing(x, Y + hop, RINK.z + K.z, 0, yaw, clamp(-K.v * 0.06, -0.3, 0.3) * d + K.lie * Math.sin(this.t * 7) * 0.3, S * 1.38, K.cheer > 0 ? 1.8 + Math.sin(this.t * 24) * 0.6 : 0.95 + Math.sin(this.t * 3 + i) * 0.1); this.big[i].set(0, this.m); this.big[i].count = 1; if (!K.down) stick(K.team, x, Y + hop, RINK.z + K.z, yaw, S * 1.1, 0); }); this.wing.count = w; this.sticks.forEach((q, i) => { q.count = st[i]; });
    for (const [k, v] of this.swing) { const q = v - 1 / 60; if (q <= 0) this.swing.delete(k); else this.swing.set(k, q); }
  }
  // everybody who's playing: a candy-cane stick instead of their launcher (which comes out for a snowball)
  people() {
    const g = this.g, s = this.s; if (!s) return; s.who.forEach((id, k) => {
      const p = id && g.players.get(id), v = p && p.view; if (!v || !v.armL) return; if (!v.hkStick) { v.hkStick = new Node(g.assets.cached('hockey:st' + (k % 2), () => stickGeo(GB, TEAMS[k % 2])), this.sticks[k % 2].mat); v.root.add(v.hkStick); }
      const throwing = !(this.who === k) && v.throwT !== undefined && v.throwT < 0.45, sw = Math.sin(Math.min(1, (this.swing.get(k) || 0) / 0.35) * Math.PI); v.hkStick.visible = !throwing; if (v.hand) v.hand.visible = throwing; if (throwing) return; const h = (v.height || 1.5) / 1.5; v.hkStick.setPos(-0.16, 0.92 * h, 0.42); v.hkStick.setRot(-0.52 - sw * 1.1, sw * 0.9, 0.08); v.hkStick.setScale(1.12 * h); v.armL.setRot(-0.95 - sw * 0.5, 0, 0.3 + sw * 0.3); v.armR.setRot(-0.8 - sw * 0.5, 0, -0.45);
    });
    for (const p of g.players.values()) if (p.view && p.view.hkStick && !s.who.includes(p.info ? p.info.id ?? p.id : p.id) && !s.who.includes(p.id)) this.bare(p.view);
  }
  bare(v) { if (v.hkStick) { v.root.remove(v.hkStick); v.hkStick = null; } if (v.hand) v.hand.visible = true; }
  hatFall(dt) { let n = 0; for (const h of this.hats) { h.t += dt; if (h.y > Y + 0.02) { h.v -= 9 * dt; h.v = Math.max(h.v, -5.5); h.y = Math.max(Y + 0.02, h.y + h.v * dt); h.a += h.s * dt; if (h.y <= Y + 0.02) { h.a = 0; this.g.effects.puff(h.x, Y + 0.1, h.z, 0.25, 4); } } const k = clamp((9 - h.t) * 2, 0, 1); if (k <= 0) continue; m4.compose(this.m, h.x, h.y, h.z, h.a, h.r, h.a * 0.4, k, k, k); this.hatN.set(n++, this.m); } this.hatN.count = n; if (this.hats.length && this.hats.every((h) => h.t > 9)) this.hats = []; }
  board() { const s = this.s, key = s ? s.score.join('-') + '|' + Math.ceil(s.left) + (s.gold ? 'g' : '') : 'idle'; if (key === this.drawn) return; this.drawn = key; const r = this.g.assets.r, old = this.score.geo, q = new GB(); digits(q, s ? s.score[0] : 0, s ? s.score[1] : 0, s ? Math.ceil(s.left) : H.time, s && s.gold); this.score.geo = r.geometry(q.pack()); if (old) r.deleteGeometry(old); }
  dispose() { if (this.on) { this.g.ui.hkBar(null); this.g.ui.held = null; } const S = this.g.scene; if (S.remove) S.remove(this.root); }
}
void EMIT; void spotOf; void GO;
