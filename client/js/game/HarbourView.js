// The harbour on your screen (v0.31): Captain Grumbleton's igloo growing as you pack it, the lighthouse shining over
// the fjord once you've lit it, and the race down the Fjord Run against the Waddle Gang. In a race you slide your own
// racer (stepRacer, the same sums the Room checks), the gang's penguins follow the race worked out for them, and
// anyone racing with you is drawn like any other player. The run is built the first time you come near the Overlook.
import { Node, Material, Instanced } from '../engine/scene.js';
import { withQuality } from '../engine/geometry.js';
import { m4 } from '../engine/math3d.js';
import { ANIM } from '../../../shared/constants.js';
import { getRun, runAt, runPoint, newRacer, stepRacer, gangRun, gangAt, RACE, GANG } from '../../../shared/world/fjord.js';
import { buildIglooSnow, buildRunPart, buildRunBits, buildHeap, buildCoin, RUN_PARTS } from '../assets/procedural/fjordrun.js';
import { GB, EMIT } from '../engine/geometry.js';
import { CharacterView } from './CharacterView.js';
import { penguinGeo } from './RollView.js';

const R = Math.random, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ORD = (n) => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
export const raceTime = (t) => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0') + '.' + Math.floor((t % 1) * 10);
// (Torpedo has something to say about everything)
const SAYS = {
  grid: ['Fastest belly on the fjord. Try and keep up!', 'Great-uncle Barnacle says slow down. HA!', 'Last one down smells of herring!', 'Goggles on, gang!'],
  won: ['WHAT? Nobody beats Torpedo! ...Again?', 'All right, all right. You\'re quick. For someone with knees.', 'Must\'ve been the wind. Definitely the wind.'],
  lost: ['Too slow! Hit the blue arrows, that\'s my tip.', 'Zoom! Better luck next time, snowflake.', 'You steer like my grandpa. He\'s good, though. Go again?'],
};
const CONF = [[1, 0.36, 0.5], [0.24, 0.86, 0.52], [1, 0.79, 0.24], [0.24, 0.6, 1]];

export class HarbourView {
  constructor(game) { this.g = game; this.on = false; this.t = 0; this.race = null; this.root = new Node(); game.scene.add(this.root); this.iglooN = -1; this.told = {}; this.hornT = 20; this.m = m4.create(); }
  welcome() { this.on = !this.g.mode || this.g.mode.id === 'freeRoam'; this.stop(); }
  has(id) { return (this.g.profile.data.collected || []).includes(id); }

  // ------------------------------------------------------------------ the igloo
  packed() { const q = (this.g.quests || {}).beacon; return !q ? 0 : q.done || q.step > 0 ? 12 : Math.min(12, q.n | 0); }
  updateIgloo() {
    const n = this.packed(), I = this.g.L.igloo; if (!I || n === this.iglooN) return;
    this.iglooN = n;
    if (this.snow) { this.root.remove(this.snow); this.snow = null; }
    if (!n) return;
    this.snow = new Node(this.g.assets.cached('igloo:' + n, () => withQuality({ bevel: this.g.world_view.soft }, () => buildIglooSnow(n).smoothNormals(35))), this.g.world_view.mats.props);
    this.snow.setPos(I.x, I.y, I.z); this.snow.setRot(0, -Math.PI / 2, 0); this.snow.maxDist = 160; this.root.add(this.snow);
  }
  on_igloo(m) {
    const g = this.g, E = g.effects, mine = g.me && m.id === g.me.id;
    E.puff(m.x, m.y, m.z, 0.6, 10); if (!m.n) { if (mine && !this.packed() && this.once('ig')) g.ui.toast('Captain Grumbleton\'s igloo, or it will be. Ask him about it!', 'tip'); return; }
    g.audio.play('scoop', { pos: [m.x, m.y, m.z], vol: 0.8, pitch: 0.9 + m.n * 0.03 }); g.audio.play('thump', { pos: [m.x, m.y, m.z], vol: 0.5, pitch: 1.2 });
    if (!mine) return;
    this.bump = 1;
    // (one count at a time: thrown quickly, the numbers used to pile up on each other)
    if (this.packT) this.packT.remove();
    if (m.n < 12) this.packT = g.ui.float(`Pack! ${m.n}/12`, m.x, m.y + 0.8, m.z, '#dff3ff');
    else {
      const I = g.L.igloo; E.confetti(I.x, I.y + 2, I.z, [[1, 1, 1], [0.8, 0.92, 1], [1, 0.85, 0.35]], 40, 3, 6); E.puff(I.x, I.y + 1, I.z, 2, 34); g.audio.play('rescue', { vol: 0.8 });
      g.ui.banner('The igloo is ready!', 'Zzzzz... The ice boat to the lighthouse is yours to borrow');
    }
  }
  once(k) { if (this.told[k]) return false; this.told[k] = 1; return true; }

  // ------------------------------------------------------------------ the run
  build() {
    if (this.run) return;
    const run = this.run = getRun(), g = this.g, a = g.assets, soft = g.world_view.soft;
    this.course = new Node(); this.root.add(this.course);
    const mat = this.mat = new Material({ toon: 0, rim: 0.35, spec: 0.3, sparkle: 0.35, castShadow: false, receiveShadow: false }), flat = new Material({ toon: 0, rim: 0.4, spec: 0.15, castShadow: false, receiveShadow: false });
    for (let k = 0; k < RUN_PARTS; k++) { const n = new Node(a.cached('run:' + k, () => withQuality({ bevel: 0 }, () => buildRunPart(run, k).smoothNormals(40))), mat); n.maxDist = 2000; n.static = true; this.course.add(n); }
    const bits = a.has && a.has('run:bits') ? null : withQuality({ bevel: soft }, () => buildRunBits(run));
    for (const [k, m] of [['g', flat], ['gl', g.world_view.mats.flame]]) { const n = new Node(a.cached('run:bits' + k, () => (k === 'g' ? bits.g.smoothNormals(40) : bits.gl)), m); n.maxDist = 2000; n.static = true; this.course.add(n); }
    // what comes and goes: heaps, coins, and the crowd at the finish
    this.heaps = new Instanced(a.cached('run:heap', () => buildHeap().smoothNormals(70)), flat, run.heaps.length); this.coins = new Instanced(a.cached('run:coin', () => buildCoin()), new Material({ toon: 0, rim: 0.6, spec: 0.8, emissive: [0.22, 0.15, 0.02], castShadow: false, receiveShadow: false }), run.coins.length);
    this.crowd = [];
    for (let i = 0; i < 26; i++) { const sd = i % 2 ? 1 : -1, s = i < 20 ? run.finish - 14 + Math.floor(i / 2) * 3.1 : [80, 210, 330][Math.floor((i - 20) / 2)] + (i % 2) * 1.4, q = runPoint(run, s, sd * (RACE.W + 1.25 + (i % 3) * 0.28)), c = runAt(run, s); this.crowd.push({ x: q[0], y: c.y + 1.3, z: q[2], yaw: c.yaw - sd * Math.PI / 2 * -1 + Math.PI, p: i * 1.7, sd }); }
    for (const q of this.crowd) { const c = runAt(run, this.nearS(q)); q.yaw = Math.atan2(c.x - q.x, c.z - q.z); }
    this.fans = new Instanced(a.cached('roll:penguin', () => withQuality({ bevel: 0, detail: 0 }, penguinGeo)), new Material({ toon: 0, rim: 0.7, spec: 0.25, castShadow: false, receiveShadow: false }), this.crowd.length);
    this.course.add(this.heaps, this.coins, this.fans);
    // the start gate's three lamps
    this.lamps = [0, 1, 2].map((i) => { const [x, , z, yaw] = runPoint(run, run.start + 1.45, 0), y = runAt(run, run.start).y + 3.85, u = (i - 1) * 1.0, n = new Node(a.cached('run:lamp', () => { const q = new GB(); q.sphere(0, 0, 0, 0.34, '#ffffff', { detail: 2, e: EMIT.GLOW, jitter: 0 }); return q; }), new Material({ unlit: true, castShadow: false, tint: [0.25, 0.1, 0.12] })); n.setPos(x - Math.cos(yaw) * u, y, z + Math.sin(yaw) * u); this.course.add(n); return n; });
    this.setItems();
  }
  nearS(q) { let b = 0, bd = 1e9; const r = this.run; for (let i = 0; i < r.n; i += 2) { const d = (r.x[i] - q.x) ** 2 + (r.z[i] - q.z) ** 2; if (d < bd) { bd = d; b = i; } } return b * 1.5; }
  setItems() {
    const run = this.run, r = this.race && this.race.r, t = this.t;
    run.heaps.forEach((q, i) => { const p = runPoint(run, q.s, q.u), gone = r && r.hits[i], s = gone ? 0.001 : q.r * 1.05; m4.compose(this.m, p[0], p[1] - 0.04, p[2], 0, p[3] + i, 0, s, gone ? 0.001 : q.r, s); this.heaps.set(i, this.m); }); this.heaps.count = run.heaps.length;
    this.placeCoins(t);
  }
  placeCoins(t) {
    const run = this.run, r = this.race && this.race.r;
    run.coins.forEach((q, i) => { if (r && r.got[i]) { m4.compose(this.m, 0, -900, 0, 0, 0, 0, 0.001, 0.001, 0.001); this.coins.set(i, this.m); return; } const p = q.p || (q.p = runPoint(run, q.s, q.u, 0.85 + (this.lift(q) || 0))); m4.compose(this.m, p[0], p[1] + Math.sin(t * 3 + i) * 0.06, p[2], 0, t * 3 + i * 0.4, 0, 1, 1, 1); this.coins.set(i, this.m); }); this.coins.count = run.coins.length;
  }
  // coins after a kicker hang along the arc you'll fly
  lift(q) { const k = this.run.kicks.find((c) => q.s > c.s && q.s < c.s + 15 && Math.abs(q.u - c.u) < 0.6); if (!k) return 0; const t = (q.s - k.s) / 18; return Math.max(0, RACE.kick * t - RACE.g * t * t / 2); }

  // ------------------------------------------------------------------ racing
  on_race(m) {
    const g = this.g, me = g.me; if (!me) return;
    if (m.k === 'grid') {
      this.build(); const slot = (m.who.find((q) => q[0] === me.id) || [0, 0])[1];
      if (this.race && this.race.h === m.h) { this.race.who = m.who; this.race.gang = gangRun(m.e); return; }
      this.race = { h: m.h, t0: m.t0, who: m.who, gang: gangRun(m.e), r: newRacer(slot), run: this.run, beep: 4, end: null, place: 0, bumpT: 0 };
      me.m.sled = false; me.m.vx = me.m.vy = me.m.vz = 0; g.endScope && g.endScope(); g.cancelBuild && g.cancelBuild();
      this.say('grid'); this.gang(); this.setItems(); this.place(0); g.rig.yaw = runAt(this.run, 8).yaw; g.rig.pitch = -0.2; g.audio.music('battle');
      if (this.once('race')) g.ui.toast(g.ui.isTouch ? 'Slide your left thumb to steer. Swipe up to hop!' : 'Steer with A and D, hop with Space', 'tip');
    } else if (m.k === 'end') {
      const mine = m.id === me.id;
      if (!mine) { const p = g.players.get(m.id); if (p && this.race) g.ui.feed(`${p.info.name} finished ${ORD(m.place)}, ${raceTime(m.time)}`, ''); return; }
      if (this.race) this.race.end = m;
      const d = g.profile.data, best = d.bestRun, rec = !best || m.time < best; if (rec) { d.bestRun = m.time; g.profile.save(); }
      const sub = raceTime(m.time) + (rec && best ? ', your best yet!' : best && !rec ? ` (best ${raceTime(Math.min(best, m.time))})` : '');
      setTimeout(() => g.alive && this.say(m.won ? 'won' : 'lost'), 2600);
      if (m.won) {
        this.cheer(60); g.audio.play('eventWin', { vol: 0.9 }); g.celebrate && 0;
        if (m.first) { g.audio.play('foghorn', { vol: 1 }); g.ui.banner('You won back the foghorn!', 'And there\'s something rolled up inside: a scrap of that old invitation!'); setTimeout(() => g.alive && g.ui.toast('1st place! ' + sub, 'good'), 900); }
        else g.ui.banner('1st place!', sub);
      } else { this.cheer(20); g.audio.play('quest', { vol: 0.8 }); g.ui.banner(ORD(m.gang) + ' place!', sub + '. Torpedo says best of... well, have another go!'); }
    } else if (m.k === 'over') g.ui.toast('That race is over. Have another go!', 'tip');
    else if (m.k === 'back') this.stop();
  }
  say(k) { const q = SAYS[k]; this.g.ui.toast('Torpedo: "' + q[Math.floor(R() * q.length)] + '"', 'tip'); }
  cheer(n) { const E = this.g.effects, m = this.g.me.m; for (let i = 0; i < 3; i++) E.confetti(m.x + (R() - 0.5) * 6, m.y + 3 + R() * 2, m.z + (R() - 0.5) * 6, CONF, n, 4, 7); }
  // the gang on the ice: modelled once (one a frame while you're chatting to Torpedo, so the race starts without a
  // hitch), then only on show in a race
  oneMore() { const all = this.cast ||= []; if (all.length >= GANG.length) return false; const v = new CharacterView(this.g, { char: 'waddles' }, { npc: { model: 'penguin', look: all.length } }); v.root.visible = false; this.g.scene.add(v.root); all.push({ v }); return true; }
  gang() { while (this.oneMore()); this.peng = this.cast; for (const q of this.peng) { q.v.root.visible = true; q.won = 0; } }
  dropGang() { for (const q of this.peng || []) q.v.root.visible = false; this.peng = null; }
  stop() { if (!this.race) return; this.race = null; this.dropGang(); if (this.run) this.setItems(); this.g.ui.raceBar && this.g.ui.raceBar(null); this.g.audio.music('village'); }

  // your slide this frame (Game.updateMe): inp.mx steers, inp.mz tucks or brakes, jump hops
  drive(dt, inp, jump) {
    const g = this.g, Q = this.race, r = Q.r, E = g.effects, A = g.audio, t = g.now - Q.t0, run = this.run, me = g.me, m = me.m;
    // the lamps: red, red, red... green
    const n = t < -3 ? 3 : t < 0 ? Math.ceil(-t) : 0;
    if (n !== Q.beep) { if (n < 3 || Q.beep === 4) A.play(n ? 'raceBeep' : 'raceGo', { vol: 0.8 }); Q.beep = n; this.lamps.forEach((l, i) => { l.mat.tint = !n ? [0.35, 1.5, 0.5] : i < 3 - n + 1 && t > -3.05 ? [1.7, 0.25, 0.25] : [0.25, 0.1, 0.12]; }); if (!n) { A.play('whee', { vol: 0.5 }); for (const s of [-1, 1]) { const p = runPoint(run, run.start + 1.6, s * (RACE.W + 1.4), 5); E.confetti(p[0], p[1], p[2], CONF, 26, 3, 6); } } }
    let left = Math.min(dt, 0.1);
    while (left > 1e-5) {
      const h = Math.min(left, 1 / 60); left -= h;
      stepRacer(r, { steer: clamp(inp.mx, -1, 1), tuck: clamp(inp.mz, -1, 1), jump }, h, run, t >= 0); jump = false;
      const e = r.ev, pos = [m.x, m.y, m.z];
      if (e === 'boost') { A.play('zoom', { vol: 0.7 }); A.play('whee', { vol: 0.35, pitch: 1.2 }); g.kick(0.3); E.sparkle(m.x, m.y + 0.5, m.z, [0.4, 0.95, 1], 22, 1.2); }
      else if (e === 'heap') { const q = run.heaps[r.heap], p = runPoint(run, q.s, q.u); E.puff(p[0], p[1] + 0.5, p[2], 1.8, 34); E.chips(p[0], p[1], p[2], 10); A.play('boomph', { pos, vol: 0.9 }); g.kick(0.7); this.setItems(); }
      else if (e === 'kick') { A.play('jump2', { vol: 0.7 }); if (this.once('trick')) g.ui.toast(g.ui.isTouch ? 'Swipe up in the air for a trick!' : 'Space in the air for a trick!', 'tip'); }
      else if (e === 'hop') A.play('jump', { vol: 0.5, char: me.info.char });
      else if (e === 'trick') { me.view.flip(); A.play('jump2', { vol: 0.6, pitch: 1.3 }); }
      else if (e === 'tricked') { g.ui.float('Trick! Zoom!', m.x, m.y + 2, m.z, '#7dffe0'); A.play('zoom', { vol: 0.6, pitch: 1.2 }); E.sparkle(m.x, m.y + 0.6, m.z, [0.5, 1, 0.9], 20, 1.1); }
      else if (e === 'land') { A.play('land', { vol: 0.5 }); E.puff(m.x, m.y, m.z, 0.8, 12); }
      if (r.coin !== undefined && r.coin !== Q.coin) { Q.coin = r.coin; Q.coinN = (Q.coinN || 0) + 1; A.play('coin', { vol: 0.45, pitch: 1 + Math.min(12, Q.streak = (g.now - (Q.coinT || -9) < 0.6 ? (Q.streak || 0) + 1 : 0)) * 0.05 }); Q.coinT = g.now; E.sparkle(m.x, m.y + 0.9, m.z, [1, 0.85, 0.35], 7, 0.5); }
    }
    if (r.scrape && r.v > 6) { if (R() < dt * 40) E.chips(m.x, m.y, m.z, 1); if (g.now - (Q.scrapeT || -9) > 0.35) { Q.scrapeT = g.now; A.play('skate', { vol: 0.45, pitch: 0.8 }); } }
    // a nudge when you and a penguin want the same bit of ice
    Q.bumpT -= dt;
    if (t > 0.5 && Q.bumpT <= 0 && r.h < 0.4) for (const T of Q.gang) { const q = gangAt(T, t); if (Math.abs(q.s - r.s) < 1.25 && Math.abs(q.u - r.u) < 0.95 && q.h < 0.4 && r.s < run.finish) { r.vu += (Math.sign(r.u - q.u) || 1) * 4.2; Q.bumpT = 0.7; A.play('bounce', { vol: 0.7, pitch: 0.9 }); A.play('giggle', { vol: 0.35 }); g.kick(0.25); break; } }
    this.place(dt);
  }
  // put your character where the racer is
  place(dt) {
    const Q = this.race, r = Q.r, m = this.g.me.m, p = runPoint(this.run, r.s, r.u, r.h), c = runAt(this.run, r.s), n = runAt(this.run, Math.min(this.run.L - 1, r.s + 1)), cy = Math.cos(c.yaw), sy = Math.sin(c.yaw);
    m.x = p[0]; m.y = p[1]; m.z = p[2]; m.vx = sy * r.v - cy * r.vu; m.vz = cy * r.v + sy * r.vu; m.vy = r.h > 0 ? r.vh : (n.y - c.y) * r.v; m.grounded = r.h <= 0.02; m.airT = 0; m.coyote = 0; m.jumps = 0; m.landed = 0; m.bump = null; m.carve = -r.vu * 0.25; m.sled = false;
    const want = c.yaw - clamp(r.vu / Math.max(8, r.v), -0.4, 0.4); this.g.me.yaw += Math.atan2(Math.sin(want - this.g.me.yaw), Math.cos(want - this.g.me.yaw)) * (dt ? Math.min(1, dt * 12) : 1);
  }
  // which way the camera should look while you race
  look() { const c = runAt(this.run, Math.min(this.run.L - 2, this.race.r.s + 9)); return c.yaw; }

  // ------------------------------------------------------------------ every frame
  update(dt) {
    if (!this.on) return;
    const g = this.g, me = g.me; this.t += dt; if (!me || !me.m) return;
    const m = me.m, ground = m.y < 900;
    g.world_view.lampLit = this.has('delve_lighthouse');
    this.updateIgloo();
    if (this.snow && this.bump > 0) { this.bump = Math.max(0, this.bump - dt * 5); const k = Math.sin(this.bump * Math.PI) * 0.035; this.snow.setScale(1 + k, 1 - k, 1 + k); }
    // build the run when you're nearly there, and stop drawing it when you're nowhere near
    const near = ground && (m.z > 100 || !!this.race) && Math.abs(m.x) < 140;
    if (near && !this.run) this.build();
    else if (near && !this.race && m.z > 142 && Math.abs(m.x - 18.9) < 26 && this.has('delve_lighthouse') && (this.cast || []).length < GANG.length) this.oneMore();
    if (this.course) this.course.visible = ground && (m.z > 60 || !!this.race);
    if (this.run && this.course.visible) {
      if (this.race || m.z > 138) this.placeCoins(this.t); // (they only turn while you're close enough to see it)
      const go = !!this.race; this.crowd.forEach((q, i) => { const hop = Math.max(0, Math.sin(this.t * (go ? 7 : 2.2) + q.p)) * (go ? 0.35 : 0.1); m4.compose(this.m, q.x, q.y + hop, q.z, 0, q.yaw + Math.sin(this.t * 1.3 + q.p) * 0.2, Math.sin(this.t * 5 + q.p) * 0.08, 0.95, 0.95, 0.95); this.fans.set(i, this.m); }); this.fans.count = this.crowd.length;
    }
    if (this.race) this.updateRace(dt);
    // Grumbleton asleep in his igloo; the foghorn, once he's got it back, now and then across the water
    if (ground && this.packed() >= 12 && Math.hypot(m.x - g.L.igloo.x, m.z - g.L.igloo.z) < 13) { this.zT = (this.zT || 0) - dt; if (this.zT <= 0) { this.zT = 2.6; g.ui.float('z z', g.L.igloo.x - 0.4 + R() * 0.8, g.L.igloo.y + 2.3, g.L.igloo.z, '#dff3ff'); } }
    const q = (g.quests || {}).beacon; if (q && q.done && ground && m.z > 40) { this.hornT -= dt; if (this.hornT <= 0) { this.hornT = 55 + R() * 30; g.audio.play('foghorn', { pos: [28, 1, 146], vol: 0.55 }); } }
  }
  updateRace(dt) {
    const g = this.g, Q = this.race, t = g.now - Q.t0, run = this.run, r = Q.r, E = g.effects;
    let ahead = 0; const heads = [];
    Q.gang.forEach((T, i) => {
      const q = gangAt(T, t), P = this.peng[i], [x, y, z, yaw] = runPoint(run, q.s, q.u, q.h), q2 = gangAt(T, t + 0.05), sp = t < 0 ? 0 : (q2.s - q.s) / 0.05, done = q.s >= run.finish + 6 && sp < 2;
      if (T.fin !== null && Q.end ? T.fin < Q.end.time : q.s > r.s) ahead++;
      const lean = clamp((q2.u - q.u) / 0.05 / Math.max(8, sp), -0.4, 0.4);
      P.v.update(dt, { x, y, z, yaw: yaw - lean, pitch: 0, speed: sp, vy: 0, grounded: q.h < 0.05, anim: sp > 2 ? ANIM.slide : ANIM.idle, flags: 0, warmth: 1 });
      if (done && !P.won) { P.won = 1; P.v.playEmote(0); }
      const c = g.cam.pos, d = Math.hypot(x - c[0], z - c[2]); P.v.root.visible = d < 170;
      if (sp > 6 && q.h < 0.05 && d < 45 && R() < dt * 26) E.soft.add(x - Math.sin(yaw) * 0.6, y + 0.08, z - Math.cos(yaw) * 0.6, (R() - 0.5) * 2, 0.8 + R() * 1.4, (R() - 0.5) * 2, 0.5, 0.13, [0.92, 0.97, 1], { grav: 5, drag: 1, grow: 0.8, a: 0.7 });
      heads.push({ k: clamp(q.s / run.finish, 0, 1), c: ['#e8364f', '#2fa45a', '#3d9bff', '#b56bff'][i] });
    });
    for (const [id] of Q.who) { if (id === g.me.id) continue; const p = g.players.get(id); if (!p) continue; const s = this.nearS({ x: p.x, z: p.z }); if (s > r.s && !Q.end) ahead++; heads.push({ k: clamp(s / run.finish, 0, 1), c: '#ffc93c' }); }
    const place = Q.end ? Q.end.place : ahead + 1;
    if (place < Q.place && t > 2 && !Q.end) g.audio.play('streak', { vol: 0.35 }); Q.place = place;
    g.ui.raceBar && g.ui.raceBar({ place: t < 0 ? (t < -3 ? 'Ready?' : String(Math.ceil(-t))) : t < 0.9 && !Q.end ? 'GO!' : ORD(place), time: raceTime(Q.end ? Q.end.time : Math.max(0, t)), me: clamp(r.s / run.finish, 0, 1), heads });
  }
  dispose() { this.stop(); for (const q of this.cast || []) { this.g.scene.remove(q.v.root); q.v.dispose(); } this.g.scene.remove(this.root); this.g.world_view.lampLit = false; }
}
