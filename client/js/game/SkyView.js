// Starlight Night on your screen (v0.32): the flight over Snowball Kingdom on Pip's back (shared/world/skyride.js works out
// the flying, the same sums the Room checks). Left thumb steers, up and down as well as side to side; tap to throw a
// snowball at the nearest balloon ahead; swipe up for a twirl. One by one Santa's eight join in round you. The sky is
// always the clearest night of the year while you're up, whatever time it is for everyone else.
import { inWorld } from '../../../shared/constants.js';
import { Node, Material, Instanced } from '../engine/scene.js';
import { withQuality } from '../engine/geometry.js';
import { m4 } from '../engine/math3d.js';
import { FLAG } from '../../../shared/constants.js';
import { getRide, rideAt, ridePoint, newFlyer, stepFlyer, FLY, IMP_STARS } from '../../../shared/world/skyride.js';
import { BARN, barnAt, DEER, deerKey } from '../../../shared/world/herd.js';
import { buildStar, buildRing, buildBoard, buildBalloon, buildSkyImp, buildFloe, buildPalace } from '../assets/procedural/skybits.js';
import { CharacterView } from './CharacterView.js';
import { ANIM } from '../../../shared/constants.js';
import { LOOKS } from '../assets/procedural/deer.js';

const R = Math.random, TAU = Math.PI * 2, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), sm = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const GOLD = [1, 0.9, 0.5], CONF = [[1, 0.36, 0.5], [0.24, 0.86, 0.52], [1, 0.79, 0.24], [0.24, 0.6, 1]];
// where each of the eight flies once they've joined you: [ahead (m), right, up]
const PLACE = { dancer: [4.5, 4.0, 0.5], cupid: [4.5, -4.0, 0.3], donder: [1.5, 7.6, -0.9], dasher: [12, 5.2, 1.8], comet: [12, -5.2, 2.0], vixen: [1.5, -7.2, -0.6], prancer: [17, 6.6, 3.4], blitzen: [17, -6.6, 3.2] };
import { DECK as SIT } from '../assets/procedural/sled.js'; // (how far under the seat a sitting character's feet are)
export { SIT };

export class SkyView {
  constructor(game) { this.g = game; this.on = false; this.root = new Node(); this.root.visible = false; game.scene.add(this.root); this.m = m4.create(); this.t = 0; this.night = 0; this.r = null; this.team = {}; this.others = new Map(); this.cp = null; }
  welcome() { this.stop(); }
  uses(id) { return id === 'pip' || !!this.team[id]; }

  build() {
    if (this.built) return; this.built = true;
    const F = this.F = getRide(), g = this.g, a = g.assets, glow = new Material({ unlit: true, castShadow: false, receiveShadow: false }), flat = new Material({ toon: 0, rim: 0.6, spec: 0.2, castShadow: false, receiveShadow: false });
    const c = (k, fn, sn = 40) => a.cached('sky:' + k, () => withQuality({ bevel: 0 }, () => (sn ? fn().smoothNormals(sn) : fn())));
    this.stars = new Instanced(c('star', buildStar, 0), glow, 96); this.rings = new Instanced(c('ring', buildRing, 0), glow, 6); this.balloons = new Instanced(c('balloon', buildBalloon), flat, 8); this.imps = new Instanced(c('imp', buildSkyImp), flat, 10);
    this.balls = new Instanced(a.cached('sky:ball', () => { const b = buildBoard(); void b; const q = new (b.constructor)(); q.sphere(0, 0, 0, 0.2, '#ffffff', { detail: 1, jitter: 0 }); return q; }), flat, 8);
    this.boards = F.boards.map((s) => { const [x, y, z, yaw] = ridePoint(F, s), n = new Node(c('board', buildBoard), flat); n.setPos(x, y, z); n.setRot(0, yaw, 0); this.root.add(n); return n; });
    // out over the fjord: a floe with somebody on it, and what's on the horizon behind him
    this.jackS = F.near(14, 230, 760, 1010); const jx = 8, jz = 218.5; this.jackAt = [jx, -25.75, jz]; // (the open ice in the middle of the bend: you fly right round him)
    this.floe = new Node(c('floe', buildFloe), new Material({ toon: 0, rim: 0.5, spec: 0.5, snow: 0.3, castShadow: false })); this.floe.setPos(jx, -25.75, jz); this.floe.setRot(0, Math.atan2(-jx, -jz), 0);
    this.palace = new Node(c('palace', buildPalace, 0), new Material({ unlit: true, castShadow: false, receiveShadow: false, tint: [1.8, 2.4, 3.3] })); this.palace.setPos(-44, -27, 404); this.palace.setRot(0, Math.PI, 0);
    this.root.add(this.stars, this.rings, this.balloons, this.imps, this.balls, this.floe, this.palace);
    this.cues = this.script();
  }
  // who says what, and where on the way. first: only on Pip's very first flight
  script() {
    const F = this.F, N = F.near, up = F.up, S = (x, z, a, b) => N(x, z, a, b), q = [];
    const say = (s, who, text, first) => q.push({ s, who, text, first }), join = (s, id, side, text) => q.push({ s, join: id, side, text });
    say(F.boards[0] + 7, 'Pip', 'OOF. Okay! That one was practice.', 1); say(F.boards[1] + 6, 'Pip', 'Higher! Did you feel that? HIGHER!', 1); say(F.shower[0] + 8, 'Pip', 'The starfall! It\'s all WARM! Catch it!', 1);
    say(up - 8, 'Pip', 'WATCH THIIIIS!'); say(up + 26, 'Pip', 'I\'m... I\'m FLYING! I\'M FLYING!', 1);
    join(S(66, 16, up, up + 170), 'cupid', -1, 'Told you! Be nice to yourself AND fly!'); join(S(84, 3, up, up + 190), 'dancer', 1, 'Lean into it, Pip. Beautiful!');
    say(S(53, -78, 200, 420), 'Big Bjorn', 'TIMBERRR-RIFIC! LOOK AT HIM GO!'); join(S(47, -84, 200, 420), 'donder', 1, 'HO! THAT\'S HOW YOU PUSH OFF!');
    join(S(20, -117, 260, 460), 'dasher', 1, 'NOW it\'s a race!'); join(S(-14, -131, 300, 500), 'comet', -1, 'See that star? Fly at it!');
    say(S(-48, -110, 340, 540), 'Pip', 'I can see EVERYTHING! I can see my HOUSE!', 1); join(S(-97, -30, 440, 660), 'vixen', -1, 'Found you! Don\'t look down!');
    say(S(-78, 68, 560, 760), 'Pip', 'Somebody down there\'s baking. I can smell it from HERE!', 1); join(S(-24, 104, 620, 800), 'prancer', 1, 'Chin up! They\'re all watching!');
    say(S(10, 142, 660, 840), 'Captain Grumbleton', 'Keep it DOWN up there! ...Hmph. Nice flying.');
    join(S(34, 186, 700, 900), 'blitzen', -1, 'Quick enough for you?'); q.push({ s: S(38, 206, 740, 940), who: 'Pip', text: 'Whoa. Look, way out there. A palace made of ICE!', first: 1 });
    q.push({ s: this.jackS - 34, who: 'Pip', text: 'Is that... Jack Frost? Sitting all by himself?', first: 1 }); q.push({ s: this.jackS + 40, who: 'Pip', text: 'He was watching the village. He looked sort of... sad.', first: 1 });
    say(S(-34, 116, 900, 1100), 'Pip', 'We\'re IN the northern lights! They TICKLE!', 1); say(S(33, 30, 1020, 1240), 'Pip', 'There\'s the Great Tree! There\'s HOME!', 1);
    say(F.land - 60, 'Pip', 'Um. How do I LAND? How do I LAAAAND?', 1); say(F.land - 40, 'Pip', 'Coming in! Mind the haaaay!', 0);
    return q.sort((a, b) => a.s - b.s);
  }

  // ------------------------------------------------------------------ the Room says
  on_fly(m) {
    const g = this.g, me = g.me; if (!me) return;
    if (m.k === 'on') {
      this.build(); this.on = true; this.r = newFlyer(this.F); this.t0 = m.t0; this.first = !!m.first; this.cue = 0; this.team = {}; this.shots = []; this.falls = []; this.popped = new Set(); this.pops = 0; this.end = null; this.cp = null; this.crash = 0; this.roll = 0; this.beep = 4; this.jack = null;
      this.root.visible = true; me.m.sled = false; me.m.vx = me.m.vy = me.m.vz = 0; me.building && g.cancelBuild && g.cancelBuild(); g.endScope && g.endScope(); this.place(0); g.audio.play('sleigh', { vol: 0.6 });
      if (g.herd.once('fly')) g.ui.toast(g.ui.isTouch ? 'Left thumb steers: side to side, up and down. Catch the starlight!' : 'Steer with W A S D. Catch the starlight!', 'tip');
      g.ui.toast('Pip: "' + (this.first ? 'Hold on tight. Tighter! Okay. Here goes...' : 'Hop on, co-pilot!') + '"', 'tip');
      if (this.first || !this.jackV) this.makeJack();
    } else if (m.k === 'pop') this.pop(m.i);
    else if (m.k === 'end') this.done(m);
    else if (m.k === 'over') g.ui.toast('Pip\'s worn out! Back down for a rest.', 'tip');
    else if (m.k === 'off') { const f = this.first, e = this.end; this.stop(); if (e) this.party(f, e); }
  }
  makeJack() { if (this.jackV) return; const v = this.jackV = new CharacterView(this.g, { id: 'jk', char: 'jack', imp: true }); v.root.visible = false; this.g.scene.add(v.root); }
  done(m) {
    const g = this.g, d = g.profile.data; this.end = m; m.n = Math.min(m.n, Math.max(1, this.caught || m.n)); /* (what the counter said: the Room's a little more generous) */ const best = d.bestSky, rec = !best || m.n > best; if (rec) { d.bestSky = m.n; g.profile.save(); }
    const sub = `Starlight: ${m.n} of ${m.of}` + (rec && best ? ', your best yet!' : best && !rec ? ` (best ${best})` : '');
    g.audio.play('eventWin', { vol: 0.9 }); g.ui.banner(m.first ? 'Pip can FLY!' : 'What a ride!', sub);
  }
  // back on your feet in the paddock, everybody cheering
  party(first, e) {
    const g = this.g, [x, z] = barnAt(0, 3), H = g.herd; void e;
    H.pip.st = 'stuck'; H.pip.t = 0; [H.pip.x, H.pip.z] = barnAt(-1.9, 8.2); H.pip.y = undefined; H.pip.yaw = BARN.rot + Math.PI * 0.9; H.pip.vis = true; H.pip.next = 30;
    for (const d of DEER) if (H.has(deerKey(d.id)) && H.rigs[d.id]) H.rigs[d.id].play('cheer', 3 + R());
    g.effects.confetti(x, BARN.y + 3, z, CONF, 60, 6, 7); g.audio.play('fanfare', { vol: 0.8 });
    if (!first) return;
    for (let i = 0; i < 6; i++) setTimeout(() => { if (g.alive === false) return; g.effects.fireworks(x + (R() - 0.5) * 16, BARN.y + 13 + R() * 6, z + (R() - 0.5) * 12, 1); g.audio.play('firework', { vol: 0.6 }); }, 300 + i * 650);
    setTimeout(() => g.alive !== false && g.ui.toast('Santa: "Ho, ho... oh YES!"', 'good'), 1500);
    setTimeout(() => { if (g.alive === false) return; g.ui.toast('Something fluttered down in the hay loft over Pip\'s stall...', 'quest'); g.audio.play('magic', { vol: 0.5 }); }, 5200);
  }
  stop() {
    if (!this.on) return; const g = this.g; this.on = false; this.r = null; this.team = {}; this.root.visible = false; if (this.jackV) this.jackV.root.visible = false; g.ui.raceBar && g.ui.raceBar(null); if (g.cam) g.cam.roll = 0; g.env.shadows = undefined; g.app.renderer.viewMul = 1;
    const id = g.me && g.me.view; void id; this.cp = null;
  }

  // ------------------------------------------------------------------ flying (Game.updateMe): inp.mx, inp.mz, taps
  drive(dt, inp, jump) {
    const g = this.g, r = this.r, F = this.F, t = g.now - this.t0, A = g.audio, E = g.effects, m = g.me.m, inv = g.settings.get('invertFly') ? -1 : 1;
    if (inp.pressed.has('tapThrow') || inp.throwHeld || inp.pressed.has('throw')) this.fire();
    let left = Math.min(dt, 0.1);
    while (left > 1e-5) {
      const h = Math.min(left, 1 / 60); left -= h; const inX = clamp(inp.mx, -1, 1), inY = clamp(inp.mz, -1, 1) * inv; if (r.s >= F.land) break;
      stepFlyer(r, { x: inX, y: inY, trick: jump }, h, F, t >= 0); jump = false; const e = r.ev;
      if (e === 'hop') { const i = r.hop - 1; this.boards[i].sq = 1; A.play('springboard', { vol: 0.7 }); A.play('jump2', { vol: 0.5, pitch: 1.2 }); E.puff(m.x, m.y, m.z, 0.8, 12); g.kick(0.3); }
      else if (e === 'land') { A.play('poof', { vol: 0.8 }); A.play('thump', { vol: 0.5 }); E.puff(m.x, m.y, m.z, 1.8, 36); g.kick(0.7); r.v *= 0.72; const P = g.herd.rigs.pip; if (P) { P.sq.kick(6); P.nod.kick(5); } g.ui.float('OOF!', m.x, m.y + 2.2, m.z, '#ffffff', true); }
      else if (e === 'fly') { this.boards[2].sq = 1; A.play('springboard', { vol: 0.9 }); A.play('whee', { vol: 0.9 }); A.play('eventStart', { vol: 0.5 }); g.kick(0.6); for (let k = 0; k < 40; k++) { const a = R() * TAU; E.glow.add(m.x, m.y + 0.8, m.z, Math.cos(a) * 6 * R(), 2 + R() * 5, Math.sin(a) * 6 * R(), 1.2, 0.18, GOLD, { grav: 3, drag: 1 }); } if (this.first) g.ui.banner('Starlight Night', 'Up, up and AWAY!'); }
      else if (e === 'ring') { A.play('zoom', { vol: 0.55 }); A.play('chime', { vol: 0.5, pitch: 1.1 }); g.kick(0.25); const q = F.rings[r.ring], p = ridePoint(F, q.s, q.u, q.h + 0.9); for (let k = 0; k < 22; k++) { const a = R() * TAU; E.glow.add(p[0], p[1], p[2], Math.cos(a) * 5, Math.sin(a) * 5, (R() - 0.5) * 5, 0.8, 0.16, [0.6, 0.95, 1], { grav: 0, drag: 2 }); } }
      else if (e === 'trick') { this.twirl = 1; A.play('whoosh', { vol: 0.6, pitch: 1.2 }); }
      if (r.star >= 0) { this.streak = g.now - (this.starT || -9) < 0.9 ? Math.min(14, (this.streak || 0) + 1) : 0; this.starT = g.now; A.play('starHit', { vol: 0.28, pitch: 0.9 + this.streak * 0.05 }); const q = F.stars[r.star], p = ridePoint(F, q.s, q.u, q.h + 0.9); for (let k = 0; k < 5; k++) E.glow.add(p[0], p[1], p[2], (R() - 0.5) * 3, (R() - 0.2) * 3, (R() - 0.5) * 3, 0.5, 0.13, GOLD, { grav: 1, drag: 1 }); }
    }
    if (r.s >= F.land - 1.6 && !this.crash) { this.crash = 0.001; E.puff(m.x, m.y, m.z, 2.4, 60); for (let k = 0; k < 40; k++) E.soft.add(m.x + (R() - 0.5) * 2, m.y + 0.6, m.z + (R() - 0.5) * 2, (R() - 0.5) * 7, 3 + R() * 5, (R() - 0.5) * 7, 1.4, 0.13, k % 3 ? [0.93, 0.78, 0.42] : [1, 1, 1], { grav: 8, drag: 0.8 }); A.play('poof', { vol: 1 }); A.play('boomph', { vol: 0.8 }); g.kick(1); g.ui.float('Pip-landing!', m.x, m.y + 2.6, m.z, '#ffe06a', true); }
    this.place(dt); this.pipFly(dt);
  }
  place(dt) {
    const r = this.r, F = this.F, q = rideAt(F, r.s), p = ridePoint(F, r.s, r.u, r.h), m = this.g.me.m, cy = Math.cos(q.yaw), sy = Math.sin(q.yaw), cp = Math.cos(q.tilt);
    m.x = p[0]; m.y = p[1]; m.z = p[2]; m.vx = sy * r.v * cp - cy * r.vu; m.vz = cy * r.v * cp + sy * r.vu; m.vy = Math.sin(q.tilt) * r.v + r.vh; m.grounded = !r.air; m.airT = 0; m.coyote = 0; m.jumps = 0; m.landed = 0; m.bump = null; m.sled = false;
    const want = q.yaw - clamp(r.vu / Math.max(8, r.v), -0.5, 0.5) * 0.7; this.g.me.yaw += wrap(want - this.g.me.yaw) * (dt ? Math.min(1, dt * 9) : 1); this.tilt = (this.tilt || 0) + ((r.s >= F.up ? q.tilt * 0.8 + r.vh * 0.035 : r.air ? r.vh * 0.07 : q.tilt) - (this.tilt || 0)) * (dt ? Math.min(1, dt * 7) : 1);
    this.roll += (clamp(r.vu * 0.055 + q.k * r.v * 0.16, -0.55, 0.55) - this.roll) * (dt ? Math.min(1, dt * 5) : 1);
    if (this.twirl > 0) this.twirl = Math.max(0, this.twirl - dt / FLY.trickT);
  }
  speed() { return this.r ? this.r.v : 0; }

  // a snowball at the nearest balloon ahead (it finds its own way: this is a flight, not a sharpshooting test)
  fire() {
    const g = this.g, r = this.r, F = this.F; if (!r || r.s < F.up || g.now - (this.fireT || -9) < 0.36) return; this.fireT = g.now;
    let best = -1, bd = 1e9; F.imps.forEach((q, i) => { if (this.popped.has(i) || this.shots.some((s) => s.i === i)) return; const ds = q.s - r.s; if (ds < 2 || ds > FLY.popAhead) return; const d = ds + Math.abs(q.u - r.u) * 1.5; if (d < bd) { bd = d; best = i; } });
    const m = g.me.m, from = [m.x, m.y + 2.2, m.z]; g.audio.play('throw', { vol: 0.6 }); g.me.view.onThrow && g.me.view.onThrow(0.4);
    const q = rideAt(F, r.s + 30), to = best >= 0 ? null : [q.x + (R() - 0.5) * 4, q.y + 1, q.z + (R() - 0.5) * 4]; this.shots.push({ i: best, t: 0, T: best >= 0 ? 0.25 + bd / 90 : 0.7, from, to }); if (this.shots.length > 7) this.shots.shift();
  }
  impAt(i, out = {}) { const q = this.F.imps[i], b = Math.sin(this.g.now * 1.3 + i * 2) * 0.35, p = ridePoint(this.F, q.s, q.u + Math.sin(this.g.now * 0.7 + i) * 0.5, q.h + b); out.x = p[0]; out.y = p[1]; out.z = p[2]; out.yaw = p[3] + Math.PI; return out; }
  pop(i) {
    if (this.popped.has(i)) return; const g = this.g, E = g.effects, q = this.impAt(i); this.popped.add(i); this.pops++;
    g.audio.play('pop', { vol: 1 }); g.audio.play('giggle', { vol: 0.6 }); E.puff(q.x, q.y + 3, q.z, 1.4, 20); E.confetti(q.x, q.y + 3, q.z, CONF, 26, 3, 3); E.starBurst(q.x, q.y + 1.5, q.z, [GOLD, [1, 1, 1]], 8, 5); g.ui.float(`Pop! +${IMP_STARS}`, q.x, q.y + 2.4, q.z, '#ffe06a', true); this.falls.push({ x: q.x, y: q.y, z: q.z, yaw: q.yaw, t: 0, vx: (R() - 0.5) * 3 }); this.streakN = 0; this.extra = (this.extra || 0);
  }

  // Pip, and you on his back (moved along with you, so you never slide about on him)
  pipFly(dt) {
    const g = this.g, r = this.r, F = this.F, E = g.effects, legs = g.herd.legs(), m = g.me.m, go = g.now >= this.t0; legs.begin();
    const P = g.herd.rig('pip'), fly = r.s >= F.up || r.air, tw = this.twirl > 0 ? sm(1 - this.twirl) * TAU * (r.vu >= 0 ? 1 : -1) : 0;
    P.update(dt, { x: m.x, y: m.y, z: m.z, yaw: g.me.yaw, pitch: this.tilt, roll: this.roll + tw, speed: go && !this.crash ? r.v : 0, mode: this.crash ? 'stuck' : fly ? 'fly' : '', beat: 1.5 + r.v * 0.03, glad: r.s > F.up + 20 || !go, look: null }, legs);
    if (this.crash) this.crash += dt; else if (r.s >= F.up) for (let i = 0; i < 2; i++) if (R() < dt * 38) E.glow.add(m.x + (R() - 0.5) * 0.7, m.y + 0.3 + R() * 0.4, m.z + (R() - 0.5) * 0.7, 0, -0.3, 0, 1.5, 0.13 + R() * 0.07, GOLD, { grav: 0.3, drag: 0.5 });
  }
  // ------------------------------------------------------------------ every frame, after everything has moved
  update(dt) {
    const g = this.g; this.t += dt; this.night += ((this.on ? 1 : 0) - this.night) * (this.on ? 1 : Math.min(1, dt * 0.6)); if (!this.on && this.night < 0.01) this.night = 0;
    this.riders(dt);
    if (!this.on || !this.r) return;
    const r = this.r, F = this.F, now = g.now, E = g.effects, legs = g.herd.legs();
    // starlight to catch, rings, balloons
    let n = 0; for (let i = 0; i < F.stars.length && n < 96; i++) { const q = F.stars[i], ds = q.s - r.s; if (r.got[i] || ds < -4 || ds > 95) continue; const near = ds < 9 && Math.abs(q.u - r.u) < FLY.pull && Math.abs(q.h - r.h) < FLY.pull ? sm((9 - ds) / 9) * 0.7 : 0, gr = q.s < F.up, fall = gr ? Math.max(0, ds - 12) * 0.35 : 0, p = ridePoint(F, q.s, q.u + (r.u - q.u) * near, q.h + (r.h - q.h) * near + 0.9 + fall + Math.sin(now * 2 + i) * 0.1), k = (0.95 + Math.sin(now * 5 + i * 1.7) * 0.15) * clamp((96 - ds) / 14, 0, 1); m4.compose(this.m, p[0], p[1], p[2], 0, p[3] + now * 0.8 + i, 0, k, k, k); this.stars.set(n++, this.m); } this.stars.count = n;
    n = 0; F.rings.forEach((q, i) => { const ds = q.s - r.s; if (ds < -3 || ds > 110 || n >= 6) return; const p = ridePoint(F, q.s, q.u, q.h + 0.9), k = clamp((112 - ds) / 16, 0, 1) * (r.rung[i] === 1 ? 1.3 : 1); m4.compose(this.m, p[0], p[1], p[2], -p[4], p[3], now * 0.7 + i, k, k, k); this.rings.set(n++, this.m); }); this.rings.count = n;
    n = 0; const q0 = {}; F.imps.forEach((q, i) => { const ds = q.s - r.s; if (this.popped.has(i) || ds < -8 || ds > 120 || n >= 6) return; const a = this.impAt(i, q0), k = clamp((122 - ds) / 16, 0, 1) * 1.15; m4.compose(this.m, a.x, a.y, a.z, 0, a.yaw + Math.sin(now + i) * 0.3, Math.sin(now * 1.5 + i) * 0.08, k, k, k); this.balloons.set(n, this.m); this.imps.set(n++, this.m); }); this.balloons.count = n;
    // (let go of their balloons they tumble off into the soft snow, giggling)
    this.falls = this.falls.filter((f) => { f.t += dt; if (f.t > 2 || n >= 10) return false; f.y -= (1 + f.t * 7) * dt; f.x += f.vx * dt; m4.compose(this.m, f.x, f.y, f.z, f.t * 6, f.yaw, f.t * 4, 1.15, 1.15, 1.15); this.imps.set(n++, this.m); return true; }); this.imps.count = n;
    n = 0; this.shots = this.shots.filter((s) => { s.t += dt; const u = s.t / s.T, to = s.i >= 0 ? (() => { const a = this.impAt(s.i); return [a.x, a.y + 2.6, a.z]; })() : s.to; if (u >= 1) { if (s.i >= 0) { g.send({ t: 'fly', a: 'pop', i: s.i }); E.puff(to[0], to[1], to[2], 0.6, 8); } return false; } const x = s.from[0] + (to[0] - s.from[0]) * u, y = s.from[1] + (to[1] - s.from[1]) * u + Math.sin(u * Math.PI) * 1.4, z = s.from[2] + (to[2] - s.from[2]) * u; m4.compose(this.m, x, y, z, s.t * 9, 0, 0, 1, 1, 1); if (n < 8) this.balls.set(n++, this.m); E.soft.add(x, y, z, 0, 0, 0, 0.3, 0.12, [1, 1, 1], { grav: 0, drag: 1, a: 0.6 }); return true; }); this.balls.count = n;
    for (const q of [this.stars, this.rings, this.balloons, this.imps, this.balls]) q.visible = q.count > 0;
    for (const b of this.boards) { b.sq = Math.max(0, (b.sq || 0) - dt * 2.2); const k = Math.sin(b.sq * 14) * b.sq * 0.4; b.setScale(1, 1 - k, 1); b.visible = r.s < F.up + 40; }
    // the words along the way
    while (this.cue < this.cues.length && this.cues[this.cue].s <= r.s) { const c = this.cues[this.cue++]; if (c.join) this.join(c); if (c.text && !(c.first && !this.first) && !(c.join && !this.first && R() < 0.5)) g.ui.toast(`${c.join ? c.join[0].toUpperCase() + c.join.slice(1) : c.who}: "${c.text}"`, 'tip'); if (c.who === 'Captain Grumbleton') g.audio.play('foghorn', { vol: 0.5 }); if (c.who === 'Big Bjorn') g.audio.play('horn', { vol: 0.25 }); }
    this.fly8(dt, legs, r);
    this.jackScene(dt, r);
    legs.end();
    const caught = this.caught = this.end ? this.end.n : r.n + this.pops * IMP_STARS; /* (landed: the Room's count, the same as on the card) */ g.ui.raceBar && g.ui.raceBar({ place: '★ ' + caught, time: r.s < F.up ? '' : Math.round(clamp(r.s / F.land, 0, 1) * 100) + '%', me: clamp(r.s / F.land, 0, 1), heads: [] });
  }

  join(c) { const id = c.join, side = c.side, r = this.r; this.team[id] = { t: 0, side }; const H = this.g.herd; H.rig(id); this.g.audio.play('sleigh', { vol: 0.45 }); this.g.audio.play('jingle', { vol: 0.4 }); void r; }
  // Santa's eight, flying with you
  fly8(dt, legs, r) {
    const F = this.F, g = this.g, now = g.now, low = g.app.quality === 'low';
    for (const id in this.team) {
      const T = this.team[id], q = PLACE[id], rig = g.herd.rig(id), i = q[1] + q[0]; T.t += dt; const k = sm(T.t / 2.8), near = r.s > F.land - 70 ? sm((r.s - (F.land - 70)) / 45) : 0;
      // (they come up from below and out to the side, and peel off again before the landing)
      const s = r.s + q[0] * k - (1 - k) * 14 + near * 10, u = r.u * 0.45 + q[1] + T.side * (1 - k) * 16 + near * q[1] * 5, shy = q[1] > 0 ? sm(1 - Math.abs(r.s - this.jackS + 14) / 62) * 6.5 : 0, h = Math.max(rideAt(F, s).low + 0.6, r.h * 0.4 + q[2] + Math.sin(now * 1.1 + i) * 0.35 - (1 - k) * 7) + near * 12 + shy; // (they lift out of the way as you go round Jack)
      if (near > 0.98) { rig.hide(); continue; }
      const p = ridePoint(F, clamp(s, 0, F.L), u, h), w = 1 - Math.exp(-dt * 7); if (T.x === undefined) { [T.x, T.y, T.z] = p; T.yaw = p[3]; } const vx = T.x, vz = T.z; T.x += (p[0] - T.x) * w; T.y += (p[1] - T.y) * w; T.z += (p[2] - T.z) * w; T.yaw += wrap(p[3] - T.yaw) * Math.min(1, dt * 5); void vx; void vz;
      rig.update(dt, { x: T.x, y: T.y, z: T.z, yaw: T.yaw, pitch: p[4] * 0.8, roll: clamp(rideAt(F, clamp(s, 0, F.L)).k * r.v * 0.2, -0.5, 0.5) + Math.sin(now * 0.8 + i) * 0.06, speed: r.v, mode: 'fly', beat: 1.5 + (Math.abs(i) % 3) * 0.12, glad: Math.sin(now * 0.5 + i) > 0.4, look: Math.sin(now * 0.4 + i * 2) > 0.3 ? [g.me.m.x, g.me.m.y + 1.5, g.me.m.z] : null }, legs);
      if (!low && R() < dt * 13) g.effects.glow.add(T.x + (R() - 0.5) * 0.6, T.y + 0.5, T.z + (R() - 0.5) * 0.6, 0, -0.2, 0, 1.2, 0.12, [0.95, 0.95, 1], { grav: 0.2, drag: 0.5 });
    }
  }
  // Jack Frost, alone on a floe, watching. He looks round as you go by, and turns away again.
  jackScene(dt, r) {
    const near = r.s > this.jackS - 170 && r.s < this.jackS + 130; this.floe.visible = near; this.palace.visible = r.s > this.jackS - 150 && r.s < this.jackS + 260;
    const v = this.jackV; if (!v) return; v.root.visible = near && this.first !== undefined; if (!v.root.visible) return;
    const [x, y, z] = this.jackAt, m = this.g.me.m, face = Math.atan2(m.x - x, m.z - z), away = r.s > this.jackS + 9, home = Math.atan2(-x, -z); this.jy = (this.jy ?? home) + wrap((away ? home + Math.PI * 0.8 : home) - (this.jy ?? home)) * Math.min(1, dt * 2.2);
    v.update(dt, { x: x + Math.sin(home) * -0.3, y: y + 1.04 - SIT, z: z + Math.cos(home) * -0.3, yaw: this.jy, pitch: 0, speed: 0, vy: 0, grounded: true, anim: ANIM.sled, ride: true, flags: 0, warmth: 1, look: !away && Math.abs(wrap(face - home)) < 1.6 ? [m.x, m.y + 1, m.z] : null });
  }
  // other people up on reindeer of their own (Pip's yours: they get one of the eight, by who they are)
  riders(dt) {
    const g = this.g, seen = this.seen || (this.seen = new Set()); seen.clear(); let legs = null;
    for (const p of g.players.values()) {
      if (p.isMe || !(p.flags & FLAG.ride) || !p.view || g.delivery.up.has(p.id)) continue; // (out in the sleigh: DeliveryView) seen.add(p.id); const ids = Object.keys(PLACE), id = ids[[...String(p.id)].reduce((s, c) => s + c.charCodeAt(0), 0) % 8]; let o = this.others.get(p.id);
      if (!o) { const D = g.herd.rig('pip').constructor; o = { r: new D(g, id), x: p.x, y: p.y, z: p.z, yaw: p.yaw }; g.scene.add(o.r.root); this.others.set(p.id, o); }
      legs = legs || this.oLegs || (this.oLegs = new (g.herd.legs().constructor)(g, 6)); if (seen.size === 1) legs.begin(); const vy = (p.y - o.y) / Math.max(dt, 0.001); o.y = p.y; o.tilt = (o.tilt || 0) + (clamp(vy * 0.05, -0.6, 0.6) - (o.tilt || 0)) * Math.min(1, dt * 4);
      o.r.update(dt, { x: p.x, y: p.y, z: p.z, yaw: p.yaw, pitch: o.tilt, speed: p.speed, mode: 'fly', glad: true }, legs); p.ridden = o.r; if (R() < dt * 16) g.effects.glow.add(p.x, p.y + 0.4, p.z, 0, -0.2, 0, 1.2, 0.13, GOLD, { grav: 0.2, drag: 0.5 });
    }
    if (this.oLegs) { if (!seen.size) this.oLegs.begin(); this.oLegs.end(); }
    for (const [id, o] of this.others) if (!seen.has(id)) { o.r.dispose(); this.others.delete(id); const p = g.players.get(id); if (p && !g.delivery.up.has(id)) p.ridden = null; }
  }
  // how much higher than their hooves a rider sits
  seatOf(size) { return 1.36 * size - SIT; }
  mySeat() { const P = this.g.herd.rigs.pip; if (!P || !P.bm) return [this.g.me.m.x, this.g.me.m.y + this.seatOf(LOOKS.pip.size), this.g.me.m.z]; const s = P.seat(this.sv || (this.sv = [0, 0, 0])); return [s[0], s[1] - SIT, s[2]]; }

  // Pip's full of starlight: it lights up you, him and whoever's flying close by
  glow(L) {
    // (high up there's a lot of village in view at once: nobody misses its shadows by starlight, and far-off things
    // fade a little sooner, so it's lighter to draw than walking through it)
    const hi = this.r ? sm((this.r.s - this.F.up - 14) / 30) * sm((this.F.land - 48 - this.r.s) / 30) : 0; this.g.env.shadows = hi < 0.6; this.g.app.renderer.viewMul = 1 - 0.25 * (this.r && this.r.s < this.F.up + 44 ? Math.max(hi, 0.8) : hi); // (off the ground or not, the whole village is in view on the way out)
    const m = this.g.me.m, r = this.r, k = !r || r.s < this.F.shower[0] ? 0 : sm((r.s - this.F.shower[0]) / 30); if (k <= 0) return;
    const i = L.count < 6 ? L.count++ : 5, q = this.g.me.yaw; L.pos.set([m.x - Math.sin(q) * 2.2, m.y + 3.0, m.z - Math.cos(q) * 2.2, 13], i * 4); L.col.set([1.5 * k, 1.2 * k, 0.75 * k], i * 3);
    if (this.floe && this.floe.visible && L.count < 6) { const j = L.count++, J = this.jackAt; L.pos.set([J[0] - 1, J[1] + 4, J[2] - 1.5, 12], j * 4); L.col.set([0.9, 1.7, 2.8], j * 3); } // (moonlight on the ice round Jack)
  }

  // the camera: behind and a little above, looking along the way you're going, leaning gently into the bends
  camera(dt) {
    const g = this.g, r = this.r, F = this.F, cam = g.cam, calm = !!g.app.settings.get('reducedMotion'), air = sm((r.s - F.up) / 26), up = innerHeight > innerWidth * 1.15 ? 1 : 0, back = 4.7 + air * 1.0 + clamp((r.v - 14) * 0.14, 0, 1.2) + up * 2.3, // (up: a phone held upright sees less to the sides, so it hangs back)
      b = ridePoint(F, Math.max(0, r.s - back), r.u * 0.86, r.h * 0.84 + 2.35 + air * 0.45 + up * 0.75), a = ridePoint(F, Math.min(F.L, r.s + 9 + air * 4), r.u * 0.62, r.h * 0.6 + 1.0 - air * 0.2);
    if (r.s < back) { const q = rideAt(F, 0), d = back - r.s; b[0] -= Math.sin(q.yaw) * d; b[2] -= Math.cos(q.yaw) * d; }
    if (this.crash) { b[1] += 0.6; const m = g.me.m; a[0] = m.x; a[1] = m.y + 0.7; a[2] = m.z; }
    const C = this.cp || (this.cp = { p: [...b.slice(0, 3)], t: [...a.slice(0, 3)] }), k1 = 1 - Math.exp(-dt * (this.crash ? 3 : 9)), k2 = 1 - Math.exp(-dt * (this.crash ? 5 : 8));
    for (let i = 0; i < 3; i++) { C.p[i] += (b[i] - C.p[i]) * k1; C.t[i] += (a[i] - C.t[i]) * k2; }
    const gy = inWorld(C.p[0], C.p[2], -2) ? g.world.T.heightAt(C.p[0], C.p[2]) + 0.6 : -25; if (C.p[1] < gy) C.p[1] = gy;
    for (let i = 0; i < 3; i++) { cam.pos[i] = C.p[i]; cam.target[i] = C.t[i]; }
    this.cr = (this.cr || 0) + ((calm ? 0 : this.roll * 0.26) - (this.cr || 0)) * Math.min(1, dt * 4); cam.roll = this.cr; const fov = (62 + (calm ? 0 : air * 5 + clamp(r.v - 14, 0, 10) * 0.9)) * Math.PI / 180; this.fv = (this.fv || fov) + (fov - (this.fv || fov)) * Math.min(1, dt * 3); cam.fov = this.fv;
    const dx = cam.target[0] - cam.pos[0], dy = cam.target[1] - cam.pos[1], dz = cam.target[2] - cam.pos[2]; g.rig.yaw = Math.atan2(dx, dz); g.rig.pitch = Math.atan2(dy, Math.hypot(dx, dz)); g.rig.curDist = back;
  }
  dispose() { this.stop(); for (const o of this.others.values()) o.r.dispose(); if (this.oLegs) this.oLegs.dispose(); if (this.jackV) { this.g.scene.remove(this.jackV.root); this.jackV.dispose(); } this.g.scene.remove(this.root); }
}
