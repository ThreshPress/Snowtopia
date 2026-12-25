// The Big Delivery on your screen (v0.40). shared/world/delivery.js works out the round, the flying, where presents
// land and the score (the same sums the Room checks); this is everything you see, hear and touch. Left thumb steers;
// a tap on the right lets one go. A ring shows where it would come down this moment: over a chimney it turns green,
// then gold. It's always the middle of a clear night while you're up, till the last present's down and the sun comes up.
import { Node, Material, Instanced } from '../engine/scene.js';
import { withQuality, GB } from '../engine/geometry.js';
import { m4 } from '../engine/math3d.js';
import { FLAG } from '../../../shared/constants.js';
import { getRound, rideAt, ridePoint, newSleigh, stepSleigh, letGo, fallTo, fallAt, missBy, gradeOf, nextStop, newScore, scoreDrop, scoreMiss, scoreGrab, multOf, DROP, SLEIGH_AT } from '../../../shared/world/delivery.js';
import { nightNo } from '../../../shared/sim/Delivery.js';
import { DEER, deerKey } from '../../../shared/world/herd.js';
import { buildCookie, buildCloud, buildBeam, buildHalo, buildReins } from '../assets/procedural/roundbits.js';
import { buildRing, buildBalloon, buildSkyImp } from '../assets/procedural/skybits.js';
import { buildPresent } from '../assets/procedural/items.js';
import { DECK as SIT } from '../assets/procedural/sled.js';
import { DeerRig, HerdLegs } from './DeerRig.js';
import { sleighGeo } from './PalaceView.js';

const R = Math.random, TAU = Math.PI * 2, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), sm = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const GOLD = [1, 0.85, 0.4], CONF = [[1, 0.36, 0.5], [0.24, 0.86, 0.52], [1, 0.79, 0.24], [0.24, 0.6, 1]], KINDS = ['santa', 'uncommon', 'rare'], el = (h) => { const t = document.createElement('template'); t.innerHTML = h.trim(); return t.content.firstChild; };
// what they shout up as you go over (once each a night; the rest just wave)
const THANKS = {
  igloo: 'Captain Grumbleton: "Hmph! A present. For ME? ...Hmph."', imps: 'The Frost Imps: "For US? Really? REALLY?"', bjorn: 'Big Bjorn: "HO HO HO YOURSELF! RIGHT DOWN THE PIPE!"', stables: 'Holly: "Straight in the hay! They\'ll have it open by midnight."',
  tree: 'Somebody up the tree: "Hoo. Thank HOO."', forest: '(The old cabin\'s lights blink twice. Somebody\'s home after all.)', shop: 'Tinker Tock: "A toy for the TOYMAKER? Oh, my."', cabin: 'You\'ve just been Santa to yourself. Well, why not.', h0: 'Old Floe: "Mind the ice! And thank you kindly!"',
};

export class DeliveryView {
  constructor(game) { this.g = game; this.on = false; this.night = 0; this.dawn = 0; this.r = null; this.root = new Node(); this.root.visible = false; game.scene.add(this.root); this.m = m4.create(); this.M = m4.create(); this.falls = []; this.up = new Set(); this.others = new Map(); this.t = 0; }
  welcome() { this.up.clear(); this.stop(); }
  uses(id) { return this.on && this.crew && this.crew.includes(id); }

  // ---- making it (a little at a time while you walk up to the sleigh, so nothing hitches when you're off)
  geo(k, fn, sn = 40) { return this.g.assets.cached('round:' + k, () => withQuality({ bevel: 0 }, () => (sn ? fn().smoothNormals(sn) : fn()))); }
  jobs() {
    const g = this.g, a = g.assets, home = new Set(g.profile.data.collected || []), all = DEER.every((d) => home.has(deerKey(d.id))); this.crew = all ? DEER.map((d) => d.id) : ['calf', 'calf', 'calf', 'calf'];
    return [() => (this.F0 = getRound(this.no ?? nightNo())), () => sleighGeo(a), () => this.geo('cookie', buildCookie, 0), () => this.geo('cloud', buildCloud), () => this.geo('halo', buildHalo), () => this.geo('beam', buildBeam, 0), () => a.cached('sky:ring', () => withQuality({ bevel: 0 }, () => buildRing())), () => a.cached('sky:balloon', () => withQuality({ bevel: 0 }, () => buildBalloon().smoothNormals(40))), () => a.cached('sky:imp', () => withQuality({ bevel: 0 }, () => buildSkyImp().smoothNormals(40))),
      ...KINDS.map((k) => () => this.gift(k)), ...(all ? DEER.map((d) => () => g.herd.rig(d.id)) : [0, 1, 2, 3].map((i) => () => { (this.calves ||= [])[i] ||= (() => { const q = new DeerRig(g, 'calf'); g.scene.add(q.root); q.hide(); return q; })(); }))];
  }
  gift(k) { return this.geo('gift:' + k, () => { const g = new GB(); g.pushT(0, -0.4, 0, 0, 0, 0, 1.25); buildPresent(g, k); g.pop(); return g; }); }
  warm() { if (!this.todo) this.todo = this.jobs(); const j = this.todo.shift(); if (j) j(); return !this.todo.length; }
  build() {
    while (!this.warm()) { /* (all of it, if you got here in a hurry) */ } if (this.built) return; this.built = true; const g = this.g, a = g.assets;
    const glow = new Material({ unlit: true, castShadow: false, receiveShadow: false }), flat = new Material({ toon: 0, rim: 0.6, spec: 0.2, castShadow: false, receiveShadow: false }), beam = new Material({ transparent: true, additive: true, alpha: 0.2, depthWrite: false, unlit: true, castShadow: false, cull: false }), c = (k) => a.cached(k);
    this.cookies = new Instanced(this.geo('cookie'), new Material({ unlit: true, castShadow: false, receiveShadow: false, tint: [1.25, 1.12, 1] }), 40); this.clouds = new Instanced(this.geo('cloud'), flat, 6); this.rings = new Instanced(c('sky:ring'), glow, 4); this.balloons = new Instanced(c('sky:balloon'), flat, 4); this.imps = new Instanced(c('sky:imp'), flat, 6);
    this.halos = new Instanced(this.geo('halo'), glow, 14); this.beams = new Instanced(this.geo('beam'), beam, 14); this.gifts = KINDS.map((k) => new Instanced(this.gift(k), flat, 8)); this.sets = [this.cookies, this.clouds, this.rings, this.balloons, this.imps, this.halos, this.beams, ...this.gifts]; this.root.add(...this.sets);
    this.body = new Node(sleighGeo(a), new Material({ toon: 0, rim: 1, spec: 0.3, char: 1, emissive: [0.13, 0.1, 0.11] })); this.root.add(this.body);
  }
  dom() {
    if (this.ringEl) return; const T = this.g.ui.tagsEl; if (!T) return; this.ringEl = el('<div class="dropring" aria-hidden="true"><i></i></div>'); this.nameEl = el('<div class="dropname" aria-hidden="true"></div>'); T.append(this.ringEl, this.nameEl);
  }

  // ---- the Room says
  on_santarun(m) {
    const g = this.g, me = g.me; if (m.k === 'up') { if (m.on) this.up.add(m.id); else this.up.delete(m.id); return; } if (!me) return;
    if (m.k === 'on') {
      this.no = m.night; this.build(); const F = this.F = getRound(m.night); this.on = true; this.r = newSleigh(F); this.t0 = m.t0; this.S = newScore(); this.got = new Map(); this.past = 0; this.falls = []; this.popped = new Set(); this.tumble = []; this.end = null; this.cp = null; this.roll = 0; this.tilt = 0; this.beep = 4; this.dawn = 0; this.said = new Set(); this.fireT = -9; this.swayT = 0; this.fell = 0;
      this.root.visible = true; if (g.delve && g.delve.parked) g.delve.parked.visible = false; me.m.sled = false; me.m.vx = me.m.vy = me.m.vz = 0; me.building && g.cancelBuild(); g.endScope && g.endScope(); this.dom(); this.pad(true); this.place(0); g.audio.play('sleigh', { vol: 0.8 });
      const rows = this.crew.length / 2, calf = this.crew[0] === 'calf'; this.gap = calf ? 1.75 : 2.25; if (this.reins) this.body.remove(this.reins); this.reins = new Node(this.geo('reins' + rows, () => buildReins(rows, this.gap, calf ? 0.56 : 0.64)), this.body.mat); this.body.add(this.reins);
      if (!g.profile.data.tips.santarun) { g.profile.data.tips.santarun = 1; g.profile.save(); g.ui.toast(g.ui.isTouch ? 'Left thumb steers. Tap on the right to drop a present!' : 'Steer with W A S D. Click to drop a present!', 'tip'); g.ui.toast('Santa: "Line up with the chimney, and let go just BEFORE it. When the ring goes gold!"', 'tip'); } else g.ui.toast(`Tonight's round: ${F.stops.length} homes. Off we go!`, 'tip');
    } else if (m.k === 'end') this.finish(m);
    else if (m.k === 'over') g.ui.toast('It\'s nearly morning! Santa will do the rest.', 'tip');
    else if (m.k === 'off') { const e = this.end; this.stop(); g.ui.irisIn && g.ui.fancy && g.ui.irisIn(); if (e && e.stars === 3) { const [x, z] = SLEIGH_AT, y = g.world.T.heightAt(x, z); g.effects.confetti(x, y + 3, z, CONF, 60, 6, 7); g.audio.play('fanfare', { vol: 0.7 }); } }
  }
  // (the right pad says what it does)
  pad(on) { const b = document.querySelector('#touch .pad-b'); document.body.classList.toggle('dropping', on); if (b) b.textContent = on ? 'Drop!' : 'Build'; }
  finish(m) {
    const g = this.g, d = g.profile.data; this.end = m; this.pad(false); this.S.n = m.n; const best = d.santaBest || 0; if (m.n > best) d.santaBest = m.n; d.santaNight = { night: m.night, stars: Math.max(m.stars, d.santaNight && d.santaNight.night === m.night ? d.santaNight.stars : 0) }; g.profile.save(); if (m.given) g.track('gifts', m.given); if (m.stars === 3) g.track('gift3');
    const all = m.given === m.of; g.audio.play(m.stars >= 2 ? 'eventWin' : 'fanfare', { vol: 0.9 }); g.audio.play('sleigh', { vol: 0.7 }); g.ui.banner('★'.repeat(m.stars) + '☆'.repeat(3 - m.stars) + (all ? ' Every single one!' : ` ${m.given} of ${m.of} homes`), `${m.n.toLocaleString()} points${m.n > best ? (best ? ', your best yet!' : '') : `, best ${best.toLocaleString()}`}`);
    setTimeout(() => { if (this.on && this.end === m && g.ui.fancy) g.ui.irisOut(() => {}); }, 2150);
  }
  stop() {
    this.pad(false); if (this.ringEl) { this.ringEl.remove(); this.nameEl.remove(); this.ringEl = this.nameEl = null; } if (!this.on) return; const g = this.g; this.on = false; this.r = null; this.root.visible = false; if (g.delve && g.delve.parked) g.delve.parked.visible = true; for (const q of this.calves || []) q.hide(); g.ui.raceBar && g.ui.raceBar(null); if (g.cam) g.cam.roll = 0; g.env.shadows = undefined; g.app.renderer.viewMul = 1; this.cp = null; this.todo = null;
  }

  // ---- flying (Game.updateMe)
  drive(dt, inp, jump) {
    const g = this.g, r = this.r, F = this.F, t = g.now - this.t0, A = g.audio, E = g.effects, m = g.me.m, inv = g.settings.get('invertFly') ? -1 : 1; void jump;
    if (inp.pressed.has('padDown') || inp.pressed.has('tapThrow') || inp.pressed.has('throw') || (inp.throwHeld && !this.held)) this.drop(); this.held = inp.throwHeld;
    if (t < 0) { const k = Math.ceil(-t); if (k < this.beep && k <= 3) { this.beep = k; A.play('raceBeep', { vol: 0.5 }); g.ui.float(String(k), m.x + Math.sin(g.me.yaw) * 5, m.y + 2.4, m.z + Math.cos(g.me.yaw) * 5, '#ffe06a', true); } } else if (this.beep > 0) { this.beep = 0; A.play('raceGo', { vol: 0.6 }); A.play('jingle', { vol: 0.8 }); A.play('whee', { vol: 0.5 }); E.puff(m.x, m.y, m.z, 1.8, 30); g.kick(0.4); }
    let left = Math.min(dt, 0.1);
    while (left > 1e-5) {
      const h = Math.min(left, 1 / 60); left -= h; if (r.s >= F.L - 2) break; stepSleigh(r, { x: clamp(inp.mx, -1, 1), y: clamp(inp.mz, -1, 1) * inv }, h, F, t >= 0); const e = r.ev;
      if (r.cookie >= 0) { this.crumbs = g.now - (this.crumbT || -9) < 0.8 ? Math.min(12, (this.crumbs || 0) + 1) : 0; this.crumbT = g.now; scoreGrab(this.S, 'cookie'); A.play('starHit', { vol: 0.24, pitch: 0.85 + this.crumbs * 0.05 }); const q = F.cookies[r.cookie], p = ridePoint(F, q.s, q.u, q.h + 0.7); for (let k = 0; k < 6; k++) E.soft.add(p[0], p[1], p[2], (R() - 0.5) * 4, R() * 3, (R() - 0.5) * 4, 0.5, 0.08, k % 2 ? [0.8, 0.5, 0.25] : [1, 0.95, 0.85], { grav: 6, drag: 1 }); }
      if (e === 'ring') { scoreGrab(this.S, 'ring'); A.play('zoom', { vol: 0.6 }); A.play('chime', { vol: 0.5, pitch: 1.1 }); g.kick(0.3); g.ui.float('Zoom! +25', m.x, m.y + 3, m.z, '#8fe9ff', true); }
      else if (e === 'imp') this.bump(r.i); else if (e === 'cold') { A.play('freeze', { vol: 0.5, pitch: 1.3 }); A.play('gust', { vol: 0.5 }); g.kick(0.5); E.puff(m.x, m.y + 1, m.z, 2.2, 40); g.ui.float('BRRR!', m.x, m.y + 3, m.z, '#bfe9ff', true); }
      if (r.gust && !this.blown) { this.blown = true; A.play('gust', { vol: 0.8 }); } else if (!r.gust) this.blown = false;
      while (this.past < F.stops.length && F.stops[this.past].s + 4 < r.s) { const i = this.past++; if (!this.got.has(i)) { const had = this.S.run; scoreMiss(this.S); this.got.set(i, 'missed'); A.play('nope', { vol: 0.35 }); const q = F.stops[i]; g.ui.float(had >= 3 ? 'Missed! Combo gone' : 'Missed!', q.x, q.y + 1.5, q.z, '#ffb3b3', false); } }
    }
    this.place(dt);
  }
  bump(i) { const g = this.g, E = g.effects, q = this.impAt(i, {}); this.popped.add(i); scoreGrab(this.S, 'imp'); g.audio.play('pop', { vol: 1 }); g.audio.play('giggle', { vol: 0.6 }); E.puff(q.x, q.y + 3, q.z, 1.4, 20); E.confetti(q.x, q.y + 3, q.z, CONF, 26, 3, 3); g.ui.float('Got it back! +40', q.x, q.y + 2.6, q.z, '#ffe06a', true); this.tumble.push({ ...q, t: 0, vx: (R() - 0.5) * 5 }); }
  impAt(i, o) { const q = this.F.imps[i], p = ridePoint(this.F, q.s, q.u, q.h + Math.sin(this.g.now * 1.3 + i * 2) * 0.15 - 0.4); o.x = p[0]; o.y = p[1]; o.z = p[2]; o.yaw = p[3] + Math.PI; return o; }
  // let one go
  drop() {
    const g = this.g, r = this.r, F = this.F, t = g.now - this.t0; if (!r || this.end || t < 0 || g.now - this.fireT < DROP.gap) return; this.fireT = g.now; const q3 = (v) => Math.round(v * 1000) / 1000, s = q3(r.s), u = q3(r.u), h = q3(r.h), v = q3(r.v), vu = q3(r.vu);
    let best = -1, bd = 1e9; F.stops.forEach((c, i) => { if (this.got.has(i) || c.s < s - 6 || c.s > s + 50) return; const d = missBy(F, i, s, u, h, v, vu); if (d < bd) { bd = d; best = i; } }); const gr = best >= 0 ? gradeOf(bd) : null, d = letGo(F, s, u, h, v, vu);
    if (gr) this.got.set(best, 'on its way'); const pts = scoreDrop(this.S, gr), T = gr ? fallTo(d, F.stops[best].y) : this.floorT(d); this.falls.push({ d, t: 0, T, i: gr ? best : -1, g: gr, pts, run: this.S.run, k: this.falls.length % 3 ? Math.floor(R() * 3) : 0, a: R() * 6, w: 3 + R() * 3 }); if (this.falls.length > 8) this.falls.shift();
    g.send({ t: 'santarun', a: 'drop', s, u, h, v, vu }); g.audio.play('throw', { vol: 0.6, pitch: 0.85 }); this.lob = 1; g.me.view.onThrow && g.me.view.onThrow(0.4);
  }
  // when would it hit the ground (or a roof) out there?
  floorT(d) { let y = d.y - 9, T = fallTo(d, y); for (let k = 0; k < 2; k++) { const p = fallAt(d, T); y = Math.abs(p[2]) < 151 ? this.g.world.groundAt(p[0], p[2], d.y - 1).y : 0; T = fallTo(d, y); } return T; }
  land(f) {
    const g = this.g, E = g.effects, A = g.audio;
    if (f.i < 0) { const p = fallAt(f.d, f.T); E.puff(p[0], p[1] + 0.3, p[2], 1.1, 16); A.play('poof', { vol: 0.5, pos: p }); g.ui.float(R() < 0.5 ? 'Oops!' : 'In the snow!', p[0], p[1] + 1.2, p[2], '#dbe9ff', false); return; }
    const q = this.F.stops[f.i], mult = multOf(f.run), best = f.g === 'perfect'; this.got.set(f.i, f.g); const step = Math.min(14, f.run);
    A.play('unwrap', { vol: 0.45 }); if (f.g !== 'ok') { A.play('streak', { vol: 0.5, pitch: 0.9 + step * 0.035 }); A.play('jingle', { vol: 0.45 }); } else A.play('coin', { vol: 0.5 });
    for (let k = 0; k < (best ? 34 : 18); k++) { const a = R() * TAU, w = R() * (best ? 2.2 : 1.6); E.glow.add(q.x, q.y + 0.3, q.z, Math.cos(a) * w, 5 + R() * (best ? 9 : 5), Math.sin(a) * w, 1.3 + R() * 0.6, 0.2, R() < 0.7 ? GOLD : [1, 1, 1], { grav: 5, drag: 0.7 }); } if (best) { E.confetti(q.x, q.y + 1.5, q.z, CONF, 30, 4, 6); if (this.g.ui.isTouch && navigator.vibrate) try { navigator.vibrate(14); } catch (e) { /* ignore */ } } E.puff(q.x, q.y + 0.4, q.z, 0.9, 10);
    g.ui.float(`${best ? 'Perfect!' : f.g === 'good' ? 'Good!' : 'On the roof!'} +${f.pts}${mult > 1 && f.g !== 'ok' ? ` (×${mult})` : ''}`, q.x, q.y + 2.2, q.z, best ? '#ffd84a' : f.g === 'good' ? '#9df5b8' : '#dbe9ff', best ? 'crit' : true);
    if (THANKS[q.id] && !this.said.has(q.id)) { this.said.add(q.id); g.ui.toast(THANKS[q.id], 'tip'); }
  }
  place(dt) {
    const r = this.r, F = this.F, g = this.g, q = rideAt(F, r.s), q2 = rideAt(F, Math.min(F.L, r.s + 5)), p = ridePoint(F, r.s, r.u, r.h), m = g.me.m, cy = Math.cos(q.yaw), sy = Math.sin(q.yaw);
    m.x = p[0]; m.y = p[1]; m.z = p[2]; m.vx = sy * r.v - cy * r.vu; m.vz = cy * r.v + sy * r.vu; m.vy = Math.sin(q.tilt) * r.v + r.vh; m.grounded = r.s < 6; m.airT = 0; m.coyote = 0; m.jumps = 0; m.landed = 0; m.bump = null; m.sled = false;
    const k = (n) => (dt ? Math.min(1, dt * n) : 1), want = q2.yaw - clamp(r.vu / Math.max(8, r.v), -0.5, 0.5) * 0.55; g.me.yaw += wrap(want - g.me.yaw) * k(7); this.tilt += (q.tilt * 0.75 + r.vh * 0.03 - this.tilt) * k(5); this.roll += (clamp(r.vu * 0.04 + q.k * r.v * 0.16, -0.42, 0.42) - this.roll) * k(4.5); this.lob = Math.max(0, (this.lob || 0) - dt * 3);
    const bob = r.s > 5 ? Math.sin(g.now * 1.9) * 0.1 : 0; m4.compose(this.M, m.x, m.y + 0.25 + bob, m.z, -this.tilt + Math.sin(this.lob * 6) * 0.02, g.me.yaw, this.roll, 1, 1, 1); this.at3 = [m.x, m.y + 0.25 + bob, m.z];
  }
  speed() { return this.r ? this.r.v : 0; }
  // a point of the sleigh's own, out in the world
  pt(x, y, z) { const M = this.M; return [M[0] * x + M[4] * y + M[8] * z + M[12], M[1] * x + M[5] * y + M[9] * z + M[13], M[2] * x + M[6] * y + M[10] * z + M[14]]; }
  mySeat() { const s = this.pt(0, 1.16, 0.2); return [s[0], s[1] - SIT, s[2]]; }

  // ---- every frame
  update(dt) {
    const g = this.g; this.t += dt; this.night += ((this.on ? 1 : 0) - this.night) * (this.on ? 1 : Math.min(1, dt * 0.9)); if (!this.on && this.night < 0.01) { this.night = 0; this.dawn = 0; }
    if (!this.on && g.me && g.me.m && g.mode && g.mode.id === 'freeRoam' && Math.hypot(g.me.m.x - SLEIGH_AT[0], g.me.m.z - SLEIGH_AT[1]) < 16) { this.wt = (this.wt || 0) - dt; if (this.wt <= 0) { this.wt = 0.16; this.warm(); } }
    this.riders(dt); if (!this.on || !this.r) return; const r = this.r, F = this.F, now = g.now, E = g.effects, m = this.m;
    const last = F.stops[F.stops.length - 1].s; this.dawn = sm((r.s - last - 4) / Math.max(20, F.L - 20 - last));
    // the sleigh and whoever's pulling it
    this.body.setPos(...this.at3); this.body.setRot(-this.tilt + Math.sin(this.lob * 6) * 0.02, g.me.yaw, this.roll); const legs = g.herd.legs(), calf = this.crew[0] === 'calf', go = now >= this.t0; legs.begin();
    this.crew.forEach((id, i) => { const rig = calf ? this.calves[i] : g.herd.rig(id), side = i % 2 ? 1 : -1, row = Math.floor(i / 2), a = this.pt(side * (calf ? 0.56 : 0.64), -0.34, 3.0 + row * this.gap); rig.update(dt, { x: a[0], y: a[1] + (go ? Math.sin(now * 9 + i * 1.7) * 0.05 : 0), z: a[2], yaw: g.me.yaw, pitch: this.tilt, roll: this.roll, speed: go ? r.v : 0, mode: r.s > 5 ? 'fly' : '', beat: 1.5 + r.v * 0.025 + (i % 3) * 0.06, glad: this.S.run > 5 || !!this.end, look: null, scale: calf ? 0.95 : 0.92 }, legs); }); legs.end();
    if (go) for (let i = 0; i < 2; i++) if (R() < dt * 45) { const a = this.pt((R() - 0.5) * 1.5, -0.3, -1.5 + R() * 9); E.glow.add(a[0], a[1], a[2], (R() - 0.5), -0.5, (R() - 0.5), 1.5, 0.14 + R() * 0.08, GOLD, { grav: 0.3, drag: 0.6 }); } if (go && R() < dt * 1.6) g.audio.play('tink', { vol: 0.22, pitch: 1.5 + R() * 0.5 });
    this.sky(dt, m, r, F, now); this.homes(m, r, F, now); this.falling(dt, m); for (const s of this.sets) s.visible = s.count > 0;
    this.aim(r, F, now); const mult = multOf(this.S.run); g.ui.raceBar && g.ui.raceBar({ place: this.S.n.toLocaleString(), time: mult > 1 ? '×' + mult : '', me: clamp(r.s / F.end, 0, 1), heads: F.stops.map((q, i) => { const v = this.got.get(i); return { k: q.s / F.end, c: v === 'missed' ? '#7c86b8' : v && v !== 'on its way' ? '#ffd23f' : '#ffffff' }; }) });
    if (this.end && R() < dt * 2.4) { const a = ridePoint(F, Math.min(F.L, r.s + 34), (R() - 0.5) * 40, (R() - 0.3) * 12); E.fireworks(a[0], a[1], a[2], 1); g.audio.play('firework', { vol: 0.45 }); }
  }
  sky(dt, M, r, F, now) {
    const g = this.g; let n = 0; for (let i = 0; i < F.cookies.length && n < 40; i++) { const q = F.cookies[i], ds = q.s - r.s; if (r.got[i] || ds < -3 || ds > 70) continue; const k = clamp((71 - ds) / 12, 0, 1), p = ridePoint(F, q.s, q.u, q.h + 0.7 + Math.sin(now * 2.2 + i) * 0.08); m4.compose(M, p[0], p[1], p[2], 0, p[3] + Math.sin(now * 1.6 + i * 0.6) * 0.7, 0, k, k, k); this.cookies.set(n++, M); } this.cookies.count = n;
    n = 0; F.rings.forEach((q, i) => { const ds = q.s - r.s; if (ds < -3 || ds > 95 || n >= 4) return; const p = ridePoint(F, q.s, q.u, q.h + 0.7), k = clamp((97 - ds) / 16, 0, 1) * (r.rung[i] === 1 ? 1.25 : 1); m4.compose(M, p[0], p[1], p[2], -p[4], p[3], now * 0.7 + i, k, k, k); this.rings.set(n++, M); }); this.rings.count = n;
    n = 0; const o = {}; F.imps.forEach((q, i) => { const ds = q.s - r.s; if (this.popped.has(i) || ds < -8 || ds > 95 || n >= 4) return; const a = this.impAt(i, o), k = clamp((97 - ds) / 16, 0, 1) * 1.15; m4.compose(M, a.x, a.y, a.z, 0, a.yaw + Math.sin(now + i) * 0.3, Math.sin(now * 1.5 + i) * 0.08, k, k, k); this.balloons.set(n, M); this.imps.set(n++, M); }); this.balloons.count = n;
    this.tumble = this.tumble.filter((f) => { f.t += dt; if (f.t > 2 || n >= 6) return false; f.y -= (1 + f.t * 7) * dt; f.x += f.vx * dt; m4.compose(M, f.x, f.y, f.z, f.t * 6, f.yaw, f.t * 4, 1.15, 1.15, 1.15); this.imps.set(n++, M); return true; }); this.imps.count = n;
    n = 0; F.clouds.forEach((q, i) => { const ds = q.s - r.s; if (ds < -6 || ds > 90 || n >= 6) return; const p = ridePoint(F, q.s, q.u + Math.sin(now * 0.6 + i) * 0.3, q.h + 0.8 + Math.sin(now * 0.9 + i * 2) * 0.15), k = q.r * clamp((92 - ds) / 14, 0, 1) * (r.cold[i] === 1 ? 0.6 : 1); m4.compose(M, p[0], p[1], p[2], 0, p[3] + i, 0, k, k, k); this.clouds.set(n++, M); if (ds < 45 && R() < dt * 9) g.effects.soft.add(p[0] + (R() - 0.5) * 2, p[1] - 0.7, p[2] + (R() - 0.5) * 2, 0, -1.4, 0, 1.2, 0.07, [0.85, 0.95, 1], { grav: 1, drag: 0.6 }); }); this.clouds.count = n;
    // the wind: long streaks of snow, all going the way it'll push you
    for (const q of F.gusts) { const ds = q.s0 - r.s; if (ds > 34 || r.s > q.s1) continue; for (let k = 0; k < 2; k++) if (R() < dt * 55) { const s = Math.max(r.s + 1, q.s0) + R() * (q.s1 - Math.max(r.s + 1, q.s0)), p = ridePoint(F, clamp(s, 0, F.L), -q.d * (3 + R() * 4), (R() - 0.3) * 4), c = rideAt(F, clamp(s, 0, F.L)), w = 15 * q.d; g.effects.soft.add(p[0], p[1] + 0.6, p[2], -Math.cos(c.yaw) * w, (R() - 0.5), Math.sin(c.yaw) * w, 0.6, 0.12, [0.92, 0.97, 1], { grav: 0, drag: 0.3, a: 0.75 }); } }
  }
  // a light over everybody who's still waiting: the next one gold, the rest blue
  homes(M, r, F, now) {
    const next = nextStop(F, r.s, this.got, 200); let n = 0; for (let i = 0; i < F.stops.length && n < 14; i++) { const q = F.stops[i], ds = q.s - r.s; if (this.got.has(i) || ds < -5 || ds > 170) continue; const gold = i === next, k = clamp((172 - ds) / 30, 0, 1), b = gold ? 1 + Math.sin(now * 6) * 0.08 : 0.85, c = gold ? [1, 0.82, 0.3] : [0.45, 0.72, 1]; m4.compose(M, q.x, q.y + 0.55 + Math.sin(now * 2 + i) * 0.1, q.z, 0, now * 1.4 + i, 0, b * k, b * k, b * k); this.halos.set(n, M, ...c); m4.compose(M, q.x, q.y + 0.1, q.z, 0, 0, 0, b * k, k, b * k); this.beams.set(n++, M, ...c.map((v) => v * (gold ? 1.5 : 0.8))); } this.halos.count = this.beams.count = n; this.next = next;
  }
  falling(dt, M) {
    for (const q of this.gifts) q.count = 0;
    this.falls = this.falls.filter((f) => { f.t += dt; if (f.t >= f.T) { this.land(f); return false; } const p = fallAt(f.d, f.t); if (f.i >= 0) { const q = this.F.stops[f.i], k = sm((f.t / f.T - 0.35) / 0.65), x = f.g === 'ok' ? 0.55 : 1; p[0] += (q.x - p[0]) * k * x; p[2] += (q.z - p[2]) * k * x; } const s = this.gifts[f.k]; if (s.count < 8) { const g0 = 1 - 0.35 * sm((f.t / f.T - 0.8) / 0.2); m4.compose(M, p[0], p[1], p[2], Math.sin(f.t * f.w) * 0.6, f.a + f.t * f.w, Math.cos(f.t * f.w * 0.8) * 0.5, g0, g0, g0); s.set(s.count++, M); } if (R() < dt * 40) this.g.effects.glow.add(p[0], p[1], p[2], 0, 0.6, 0, 0.7, 0.12, GOLD, { grav: 0, drag: 1 }); return true; });
  }
  // the ring: where it'd land if you let go right now. And whose chimney that is.
  aim(r, F, now) {
    const g = this.g, R1 = this.ringEl, N = this.nameEl; if (!R1) return; const i = this.next >= 0 && F.stops[this.next].s - r.s < 60 ? this.next : -1, q = i >= 0 ? F.stops[i] : null, off = this.end || now < this.t0 || r.s < 18 || r.s > F.end; const W = innerWidth, H = innerHeight;
    let cls = '', scr = null; if (!off) { const d = letGo(F, r.s, r.u, r.h, r.v, r.vu), close = q && q.s - r.s < 30, T = close ? fallTo(d, q.y) : this.floorT(d), p = fallAt(d, T); if (close) { const miss = missBy(F, i, r.s, r.u, r.h, r.v, r.vu), gr = gradeOf(miss); cls = gr === 'perfect' ? 'gold' : gr === 'good' ? 'green' : ''; } scr = g.cam.project(p[0], p[1] + 0.1, p[2], W, H, this.o1 || (this.o1 = [0, 0, 0])); }
    R1.style.display = scr ? 'block' : 'none'; if (scr) { R1.style.transform = `translate(${scr[0].toFixed(1)}px,${scr[1].toFixed(1)}px) translate(-50%,-50%)`; if (R1.className !== 'dropring ' + cls) { R1.className = 'dropring ' + cls; if (cls === 'gold') g.audio.play('tink', { vol: 0.3, pitch: 1.4 }); } }
    const s2 = q && !off ? g.cam.project(q.x, q.y + 3.4, q.z, W, H, this.o2 || (this.o2 = [0, 0, 0])) : null; N.style.display = s2 ? 'block' : 'none'; if (s2) { if (N.textContent !== q.name) N.textContent = q.name; const half = (N.offsetWidth || 120) / 2 + 8; N.style.transform = `translate(${clamp(s2[0], half, W - half).toFixed(1)}px,${Math.max(70, s2[1]).toFixed(1)}px) translate(-50%,-100%)`; }
  }

  // other people out on a round of their own: a sleigh and two calves
  riders(dt) {
    const g = this.g; let legs = null; for (const id of this.up) {
      const p = g.players.get(id); if (!p || !p.view || !(p.flags & FLAG.ride)) continue; let o = this.others.get(id); if (!o) { const n = new Node(sleighGeo(g.assets), new Material({ toon: 0, rim: 1, spec: 0.3, char: 1 })); g.scene.add(n); o = { n, d: [0, 1].map(() => { const q = new DeerRig(g, 'calf'); g.scene.add(q.root); return q; }), y: p.y, tilt: 0 }; this.others.set(id, o); }
      if (!legs) { legs = this.oLegs || (this.oLegs = new HerdLegs(g, 6)); legs.begin(); } o.tilt += (clamp(((p.y - o.y) / Math.max(dt, 0.001)) * 0.05, -0.6, 0.6) - o.tilt) * Math.min(1, dt * 4); o.y = p.y; o.n.setPos(p.x, p.y + 0.25, p.z); o.n.setRot(-o.tilt, p.yaw, 0); const c = Math.cos(p.yaw), s = Math.sin(p.yaw); o.d.forEach((q, i) => { const x = i ? 0.56 : -0.56, z = 3; q.update(dt, { x: p.x + x * c + z * s, y: p.y - 0.1 + Math.sin(o.tilt) * 3, z: p.z - x * s + z * c, yaw: p.yaw, pitch: o.tilt, speed: p.speed, mode: 'fly', glad: true }, legs); }); p.ridden = { size: 0.45 }; if (R() < dt * 16) g.effects.glow.add(p.x, p.y, p.z, 0, -0.2, 0, 1.2, 0.13, GOLD, { grav: 0.2, drag: 0.5 });
    }
    if (legs) legs.end(); else if (this.oLegs) { this.oLegs.begin(); this.oLegs.end(); }
    for (const [id, o] of this.others) if (!this.up.has(id) || !g.players.get(id)) { g.scene.remove(o.n); for (const q of o.d) q.dispose(); this.others.delete(id); const p = g.players.get(id); if (p) p.ridden = null; }
  }

  // (high up there's a lot of village in view at once: the same savings as on Pip's back. And the lantern's light)
  glow(L) {
    const r = this.r; if (!r) return; const hi = sm((r.s - 16) / 24); this.g.env.shadows = hi < 0.6; this.g.app.renderer.viewMul = 1 - 0.22 * hi; const i = L.count < 6 ? L.count++ : 5, a = this.pt(0.5, 2.2, 0.6); L.pos.set([a[0], a[1], a[2], 11], i * 4); L.col.set([1.7, 1.25, 0.7], i * 3);
  }
  // from behind, above and a little to one side, so neither the sleigh nor the team hides the roofs you're aiming at
  camera(dt) {
    const g = this.g, r = this.r, F = this.F, cam = g.cam, calm = !!g.app.settings.get('reducedMotion'), k = sm((r.s - 2) / 22), tall = innerHeight > innerWidth * 1.15 ? 1 : 0, fast = clamp((r.v - 15) * 0.12, 0, 0.9), back = 7.4 + k * 1.4 + fast + tall * 3, side = (2.7 + 0.3 * k) * (tall ? 0.45 : 1), up = 3.7 + k * 1.8 + tall * 1.8;
    const b = ridePoint(F, Math.max(0, r.s - back), r.u * 0.8 + side, r.h * 0.8 + up), a = ridePoint(F, Math.min(F.L, r.s + 11 + k * 3), r.u * 0.55 + side * 0.35, r.h * 0.5 + 0.8 - k * (this.end ? 0 : 4.6)); if (r.s < back) { const q = rideAt(F, 0), d = back - r.s; b[0] -= Math.sin(q.yaw) * d; b[2] -= Math.cos(q.yaw) * d; }
    const C = this.cp || (this.cp = { p: b.slice(0, 3), t: a.slice(0, 3) }), k1 = 1 - Math.exp(-dt * 9), k2 = 1 - Math.exp(-dt * 7); for (let i = 0; i < 3; i++) { C.p[i] += (b[i] - C.p[i]) * k1; C.t[i] += (a[i] - C.t[i]) * k2; } const gy = Math.abs(C.p[2]) < 152 ? g.world.T.heightAt(C.p[0], C.p[2]) + 0.8 : -25; if (C.p[1] < gy) C.p[1] = gy;
    for (let i = 0; i < 3; i++) { cam.pos[i] = C.p[i]; cam.target[i] = C.t[i]; } this.cr = (this.cr || 0) + ((calm ? 0 : this.roll * 0.22) - (this.cr || 0)) * Math.min(1, dt * 4); cam.roll = this.cr; const fov = ((tall ? 70 : 62) + (calm ? 0 : clamp(r.v - 15, 0, 8) * 1.1)) * Math.PI / 180; this.fv = (this.fv || fov) + (fov - (this.fv || fov)) * Math.min(1, dt * 3); cam.fov = this.fv;
    const dx = cam.target[0] - cam.pos[0], dy = cam.target[1] - cam.pos[1], dz = cam.target[2] - cam.pos[2]; g.rig.yaw = Math.atan2(dx, dz); g.rig.pitch = Math.atan2(dy, Math.hypot(dx, dz)); g.rig.curDist = back;
  }

  // ---- hop in
  prompts(opts, m) {
    const g = this.g; if (!g.mode || g.mode.id !== 'freeRoam' || m.y > 300) return; const d = Math.hypot(m.x - SLEIGH_AT[0], m.z - SLEIGH_AT[1]), q = g.quests && g.quests.palace, busy = q && !q.done; // (while there's a palace to fly to, that comes first right by the sleigh)
    const P = this.board ||= g.L.props.find((p) => p.id === 'santaRun'), e = P ? Math.hypot(m.x - P.x, m.z - P.z) : 99; if (busy ? e < 2.6 : d < 4.2 || e < 2.8) opts.push({ d: busy ? e : Math.min(e, d * 0.6), label: 'Fly tonight\'s round', icon: 'gift', act: () => g.ui.irisOut(() => g.send({ t: 'santarun', a: 'join' })) });
  }
  dispose() { this.stop(); for (const o of this.others.values()) { this.g.scene.remove(o.n); for (const q of o.d) q.dispose(); } for (const q of this.calves || []) q.dispose(); if (this.oLegs) this.oLegs.dispose(); this.g.scene.remove(this.root); }
}
