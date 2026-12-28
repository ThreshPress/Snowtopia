// "What's around that corner?" (v0.11): everything on the client that makes exploring feel magical.
//  - beacons: every secret still waiting for you glows from afar (a soft column of light), sparkles more and more as
//    you get closer, and plays a faint music box when you're near
//  - discovery moments when you find one
//  - toys: springboards that squash and boing, the geyser's rumble and eruption, the belfry bell
//  - the world's changes: the wonder of the day, the night trail of wisps, the starlit ice bridge, Santa's visits
//  - cooperative room events (Snowball Star, Snowman Parade, Lantern Lights) and their group finales
// The server decides everything that matters (rewards, event progress, when things happen); this only shows it.
import { Node, Material, Points } from '../engine/scene.js';
import { GB, EMIT } from '../engine/geometry.js';
import { geyserErupting } from '../../../shared/world/physics.js';
import { bridgeState, wonderInfo, ROOM_EVENTS, dayPhase, isNight, nightClock } from '../../../shared/content/explore.js';
import { dayKey } from '../../../shared/content/progression.js';
import { buildBell, star } from '../assets/procedural/items.js';
import { C } from '../assets/palette.js';

const TAU = Math.PI * 2, R = Math.random;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const GOLD = [1, 0.84, 0.32], SHARD = [1, 0.95, 0.55], STASH = [0.86, 0.52, 1], MOON = [0.66, 0.82, 1], PARTY = [1, 0.55, 0.85];
const TIER_COL = { santa: [1, 0.45, 0.42], bell: [1, 0.86, 0.25], moon: MOON, party: PARTY };
const CHEST_COL = { wood: [1, 0.74, 0.42], gold: [1, 0.8, 0.3], crystal: [0.6, 0.9, 1], stash: STASH };
const EVENT_ICON = { star: 'star', parade: 'pSnowman', lanterns: 'lantern' };

const QUIET = { banner() {}, toast() {}, feed() {} }; // (news of the world, for somebody who's only just got here: Game.newHere)

export class ExploreView {
  constructor(game) {
    this.g = game; this.L = game.L;
    this.on = false;
    this.wonder = null; this.night = false; this.trail = -1; this.litTillDawn = false; this.ev = null;
    this.bridgeUp = false; this.bridgeK = 0;
    this.targets = []; this.scanT = 0; this.noteT = 0; this.noteI = 0; this.hintT = -99; this.hinted = new Set();
    this.timers = []; this.t = 0;
    this.root = new Node(); game.scene.add(this.root);
    // two sprite layers: additive glow (shines against sky and at night) and a normally blended tint (shows on snow)
    this.glow = new Points(2600, { additive: true, order: 3 }); this.glow.dynamic = true;
    this.tint = new Points(2200, { additive: false, order: 2 }); this.tint.dynamic = true;
    game.scene.add(this.tint, this.glow);
    this.build();
  }

  // ------------------------------------------------------------------ set pieces
  geo(g) { return this.g.r.geometry(g.pack()); }
  build() {
    const L = this.L, mats = this.g.mats;
    const solid = mats.flat || new Material({ toon: 0.06, rim: 0.4 });
    const small = solid.clone({ castShadow: false }); // little things: no shadow pass needed
    this.glowMat = new Material({ unlit: true, castShadow: false });
    // the belfry bell
    const b = L.props.find((p) => p.type === 'belfry');
    if (b) {
      const g = new GB(); g.pushT(0, -1.45, 0); buildBell(g, 0.62, false); g.pop(); g.cyl(0, -0.25, 0, 0.05, 0.05, 0.25, 6, C.iron, { jitter: 0 }); g.smoothNormals(70);
      this.bell = { n: new Node(this.geo(g), solid), a: 0, v: 0, p: b };
      this.bell.n.setPos(b.x, b.y + b.h + 2.35, b.z); this.bell.n.setRot(0, b.rot || 0, 0); this.bell.n.maxDist = 150;
      this.root.add(this.bell.n);
    }
    // springboards: a coil and a candy-striped top that squashes
    const sg = new GB();
    for (let i = 0; i < 4; i++) sg.torus(0, 0.05 + i * 0.06, 0, 0.55, 0.035, 14, 4, '#c9ced9', { jitter: 0 });
    sg.cyl(0, 0.26, 0, 1.0, 1.0, 0.12, 20, C.red, { jitter: 0 });
    sg.cyl(0, 0.27, 0, 0.72, 0.72, 0.12, 20, C.white, { jitter: 0 });
    sg.cyl(0, 0.28, 0, 0.44, 0.44, 0.12, 20, C.red, { jitter: 0 });
    sg.pushT(0, 0.41, 0, 0, 0, 0); star(sg, 0.26, 0.04, C.gold, EMIT.GLOW); sg.pop();
    const springGeo = this.geo(sg.smoothNormals(40));
    this.springs = L.props.filter((p) => p.type === 'spring').map((p) => {
      const n = new Node(springGeo, small); n.setPos(p.x, p.y, p.z); n.setScale(p.r); n.maxDist = 90; this.root.add(n);
      return { p, n, sq: 0, v: 0 };
    });
    // geysers: a soft plume column shown while erupting
    const pg = new GB();
    pg.cyl(0, 0, 0, 0.55, 0.9, 1, 12, '#ffffff', { caps: false, jitter: 0 });
    pg.cyl(0, 0, 0, 0.32, 0.55, 1.08, 10, '#f2fbff', { caps: false, jitter: 0, e: EMIT.GLOW });
    const plumeMat = new Material({ transparent: true, alpha: 0.5, depthWrite: false, castShadow: false, cull: false, toon: 0, rim: 0.6, unlit: true });
    this.geysers = L.props.filter((p) => p.type === 'geyser').map((p) => {
      const n = new Node(this.geo(pg), plumeMat); n.setPos(p.x, p.y + 0.1, p.z); n.visible = false; n.maxDist = 160; this.root.add(n);
      return { p, P: { cyc: p.cyc }, n, was: false, rum: false, h: 0 };
    });
    // lake lanterns: a flame that's lit (or not)
    const fg = new GB();
    fg.sphere(0, 0, 0, 0.13, '#ffd27a', { detail: 1, sy: 1.5, e: EMIT.GLOW, jitter: 0 });
    fg.box(0, -0.2, 0, 0.3, 0.4, 0.3, '#ffe9b8', { e: EMIT.WINDOW, jitter: 0 });
    const dg = new GB(); dg.box(0, -0.2, 0, 0.3, 0.4, 0.3, '#3a4766', { jitter: 0 });
    const flameGeo = this.geo(fg), darkGeo = this.geo(dg);
    this.lanterns = L.lanterns.map((l, i) => {
      const dark = new Node(darkGeo, small); dark.setPos(l.x, l.y + 1.96, l.z);
      const lit = new Node(flameGeo, this.glowMat); lit.setPos(l.x, l.y + 1.96, l.z); lit.visible = false; dark.maxDist = 90; lit.maxDist = 160;
      this.root.add(dark, lit);
      return { l, i, dark, lit, k: 0 };
    });
    // the starlit ice bridge: grows out from the ridge towards the plateau
    const B = L.iceBridge;
    if (B) {
      const g = new GB(), len = B.len + 0.4;
      g.box(0, -0.35, len / 2, B.w, 0.35, len, '#bfe9ff', { top: '#e8f8ff', jitter: 0.03 });
      for (const sd of [-1, 1]) {
        g.box(sd * 1.35, 0, len / 2, 0.18, 0.12, len, '#d9f6ff', { jitter: 0 });
        g.box(sd * 1.35, 0.8, len / 2, 0.16, 0.1, len, '#e9fbff', { jitter: 0, e: EMIT.GLOW });
        for (let z = 0.4; z < len; z += 1.6) { g.box(sd * 1.35, 0, z, 0.14, 0.85, 0.14, '#cdeffd', { jitter: 0 }); g.sphere(sd * 1.35, 0.92, z, 0.09, '#fff6c8', { detail: 0, e: EMIT.GLOW }); }
      }
      for (let z = 0.8; z < len; z += 1.2) g.sphere(((z * 7.3) % 1.6) - 0.8, -0.02, z, 0.05, '#ffffff', { detail: 0, e: EMIT.GLOW });
      const ice = new Material({ spec: 0.6, sparkle: 0.5, transparent: true, alpha: 0.86, toon: 0.05, rim: 0.6, castShadow: false, tint: [0.96, 1.02, 1.12] });
      // node sits at the ridge end, local +Z pointing at the plateau
      const ux = B.to[0] - B.from[0], uz = B.to[1] - B.from[1], ul = Math.hypot(ux, uz);
      const sx = B.x + (ux / ul) * (-B.len / 2 - 0.2), sz = B.z + (uz / ul) * (-B.len / 2 - 0.2);
      this.bridge = { n: new Node(this.geo(g), ice), sx, sz, ux: ux / ul, uz: uz / ul, len, y: B.y, formed: false };
      this.bridge.n.setPos(sx, B.y, sz); this.bridge.n.setRot(0, Math.atan2(ux, uz), 0); this.bridge.n.visible = false;
      this.root.add(this.bridge.n);
    }
    // the Jolly Star (Snowball Star event)
    const st = new GB();
    st.pushT(0, 0, 0, 0, Math.PI / 2); star(st, 2.4, 0.75, '#ffd23f', EMIT.GLOW); st.pop();
    st.pushT(0, 0, 0.02, 0, Math.PI / 2); star(st, 1.5, 0.82, '#fff3b0', EMIT.GLOW); st.pop();
    for (const sx of [-0.45, 0.45]) { st.sphere(sx, 0.35, 0.72, 0.16, '#2b2140', { detail: 0, sz: 0.5 }); st.sphere(sx + 0.05, 0.42, 0.78, 0.05, '#ffffff', { detail: 0 }); }
    st.torus(0, -0.15, 0.68, 0.36, 0.06, 10, 4, '#c0392b', { a0: Math.PI * 0.15, a1: Math.PI * 0.85 });
    for (const sx of [-0.85, 0.85]) st.sphere(sx, -0.02, 0.62, 0.17, '#ff8fb0', { detail: 0, sz: 0.4 });
    this.star = { n: new Node(this.geo(st), this.glowMat), pop: 0, wob: 0 };
    this.star.n.visible = false; this.root.add(this.star.n);
    // night trail wisps
    this.wisps = [];
  }

  // ------------------------------------------------------------------ state from the server
  welcome(ex) {
    const g = this.g;
    this.on = g.mode.id === 'freeRoam';
    if (!ex || !this.on) { this.wonder = null; this.night = false; this.trail = -1; this.setEvent(null); return; }
    this.wonder = ex.wonder; this.night = !!ex.night; this.litTillDawn = !!ex.lit;
    this.setTrail(ex.trail);
    this.setEvent(ex.ev, true);
    // the wonder of the day: announced once a day
    const day = dayKey();
    if (g.profile.data.wonderDay !== day) {
      g.profile.data.wonderDay = day; g.profile.save();
      this.later(2.4, () => g.afterFirst(() => { const W = wonderInfo(this.wonder); g.ui.banner("Today's wonder: " + W.name, W.desc); g.audio.play('chime'); }));
    }
  }
  wonderLine() { if (!this.on || !this.wonder) return ''; const W = wonderInfo(this.wonder); return W.name + ': ' + W.desc; }
  later(sec, fn) { this.timers.push({ t: this.t + sec, fn }); }

  onEv(m) {
    const g = this.g, ui = g.newHere ? QUIET : g.ui;
    switch (m.k) {
      case 'wonder': { this.wonder = m.w; const W = wonderInfo(m.w); ui.banner("Today's wonder: " + W.name, W.desc); g.audio.play('chime'); break; }
      case 'night':
        this.night = !!m.on;
        if (m.on) {
          this.setTrail(m.d);
          const T = this.L.nightTrails[m.d];
          ui.toast('Night falls. A trail of moonlight wisps leads to ' + T.name + '...', 'quest');
          g.audio.play('chime', { pitch: 0.8 });
        } else { this.setTrail(-1); this.litTillDawn = false; ui.toast('The sun comes up over the Kingdom', 'tip'); }
        break;
      case 'santaSoon':
        ui.toast('Sleigh bells in the distance... Santa is on his way!', 'quest');
        g.audio.play('sleigh', { vol: 0.35 });
        break;
      case 'refill': if (m.n > 0) { ui.toast('Santa wrapped up every present in the Kingdom again!', 'good'); g.audio.play('jingle'); } break;
      case 'bellFound': {
        const p = g.players.get(m.by);
        ui.feed((p ? (p.isMe ? 'You' : p.info.name) : 'Someone') + " found Santa's golden sleigh bell!", p && p.isMe ? 'good' : '');
        break;
      }
      case 'starfall': this.starfall(14); break;
    }
  }
  onBell(m) {
    const b = this.bell; if (!b) return;
    b.v += 3.2;
    const top = [b.p.x, b.p.y + b.p.h + 1.6, b.p.z];
    this.g.audio.play('bigbell', { pos: top, vol: 1 });
    this.later(0.9, () => this.g.audio.play('bigbell', { pos: top, vol: 0.55, pitch: 1.0 }));
    for (let i = 0; i < 3; i++) this.later(i * 0.25, () => this.g.effects.ring(top[0], top[1] - 0.6, top[2], 2 + i, [1, 0.9, 0.5]));
    this.g.effects.sparkle(top[0], top[1], top[2], [1, 0.9, 0.5], 30, 1.6);
    const by = this.g.players.get(m.by);
    if (by && by.isMe) this.g.track('bells');
  }

  // ------------------------------------------------------------------ room events
  setEvent(e, fromWelcome) {
    if (!e) { this.ev = null; this.star.n.visible = false; this.g.ui.eventCard(null); return; }
    this.ev = { ...e, until: this.g.now + e.t, lit: new Set(e.lit || []) };
    this.star.n.visible = e.id === 'star';
    if (e.id === 'star') this.star.n.setPos(e.x, e.y, e.z);
    if (!fromWelcome) return;
    this.g.ui.eventCard(this.cardInfo());
  }
  cardInfo() {
    const e = this.ev; if (!e || this.g.newHere || (this.g.delve && this.g.delve.pocket)) return null; // (down in a delve you've got enough on: it's up in the village, and will still be there after)
    const E = ROOM_EVENTS[e.id];
    return { icon: EVENT_ICON[e.id] || 'star', name: E.name, how: E.how.replace('{place}', e.place || 'the village'), p: e.p, goal: e.goal, t: Math.max(0, Math.ceil(e.until - this.g.now)) };
  }
  onRev(m) {
    const g = this.g;
    if (m.k === 'start') {
      this.setEvent(m.e, true);
      const E = ROOM_EVENTS[m.e.id];
      if (!(g.delve && g.delve.pocket) && !g.newHere) { g.ui.banner(E.name + '!', E.how.replace('{place}', m.e.place || 'the village')); g.audio.play('eventStart'); }
      if (m.e.id === 'star') { this.star.pop = 1; g.effects.sparkle(m.e.x, m.e.y, m.e.z, GOLD, 60, 3); }
      return;
    }
    const e = this.ev;
    if (m.k === 'prog' && e) {
      e.p = m.p;
      if (e.id === 'star' && m.hx !== undefined) {
        this.star.pop = Math.min(1.2, this.star.pop + 0.35); this.star.wob = 1;
        g.effects.sparkle(m.hx, m.hy, m.hz, GOLD, 14, 0.8);
        g.effects.starBurst(m.hx, m.hy, m.hz, [[1, 0.9, 0.4], [1, 1, 1]], 4, 4, 0.12, 0.5);
        g.audio.play('starHit', { pos: [e.x, e.y, e.z], pitch: 0.85 + (e.p / e.goal) * 0.6 });
        if (m.b) g.snowballs.pop(m.b, m.hx, m.hy, m.hz, false);
      }
      if (e.id === 'lanterns' && m.lit !== undefined) {
        e.lit.add(m.lit);
        const l = this.L.lanterns[m.lit];
        g.effects.sparkle(l.x, l.y + 2, l.z, [1, 0.75, 0.35], 30, 1.2); g.effects.ring(l.x, l.y + 0.2, l.z, 2.2, [1, 0.7, 0.3]);
        g.audio.play('lanternLit', { pos: [l.x, l.y + 2, l.z], pitch: 0.9 + e.lit.size * 0.06 });
        const by = g.players.get(m.by);
        g.ui.feed((by ? (by.isMe ? 'You' : by.info.name) : 'Someone') + ' lit a lantern (' + e.lit.size + '/6)', by && by.isMe ? 'good' : '');
      }
      if (e.id === 'parade' && m.made !== undefined) {
        const r = g.ents.get(m.made);
        if (r) { g.effects.confetti(r.e.x, r.e.y + 1.8, r.e.z, [[1, 0.4, 0.6], [1, 0.85, 0.3], [0.4, 0.8, 1]], 18, 2, 4); g.ui.float('Joined the parade!', r.e.x, r.e.y + 2.4, r.e.z, '#ffd23f'); }
        g.audio.play('chime', { pitch: 0.9 + e.p * 0.05 });
      }
      g.ui.eventCard(this.cardInfo());
      return;
    }
    if (m.k === 'end') {
      const id = m.id, E = ROOM_EVENTS[id];
      this.ev = null; g.ui.eventCard(null);
      if (!m.ok) { this.star.n.visible = false; if ((g.delve && g.delve.pocket) || g.newHere) return; g.ui.toast(E.name + ': not this time! It will be back soon.', 'tip'); g.audio.play('eventFail'); return; }
      g.audio.play('eventWin');
      this.discoverAt = performance.now(); // let the finale play before reward toasts and level-ups
      g.ui.banner('We did it! ' + E.name, m.top ? 'Biggest helper: ' + m.top + '. Party gifts for everyone!' : 'Party gifts for everyone!');
      g.ui.flash('secret');
      if (id === 'star') this.starFinale(m);
      if (id === 'parade') this.paradeFinale(m);
      if (id === 'lanterns') this.lanternFinale(m);
    }
  }
  starFinale(m) {
    const g = this.g, s = this.star;
    s.pop = 2;
    this.later(0.35, () => {
      s.n.visible = false;
      g.effects.fireworks(m.x, m.y - 2, m.z, 6);
      g.effects.confetti(m.x, m.y, m.z, [[1, 0.85, 0.3], [1, 0.4, 0.6], [0.4, 0.8, 1], [0.5, 1, 0.6]], 90, 9, 8);
      g.effects.starBurst(m.x, m.y, m.z, [[1, 0.9, 0.4], [1, 1, 1], [1, 0.7, 0.3]], 26, 9, 0.22, 1.2);
      for (let i = 0; i < 40; i++) g.effects.glow.add(m.x, m.y, m.z, (R() - 0.5) * 16, 4 + R() * 10, (R() - 0.5) * 16, 1.4 + R(), 0.3, GOLD, { grav: 6, drag: 0.6 });
      g.rig.shake(0.35, 0.3);
    });
    this.starfall(6);
  }
  paradeFinale(m) {
    const g = this.g;
    const ids = m.made && m.made.length ? m.made : [...g.ents.values()].filter((r) => r.e.k === 'build' && r.e.p === 'snowman' && Math.hypot(r.e.x, r.e.z) < 18).map((r) => r.e.id);
    this.dancers = { ids, t: 0, dur: 9 };
    for (const id of ids) { const r = g.ents.get(id); if (r) g.effects.confetti(r.e.x, r.e.y + 2, r.e.z, [[1, 0.4, 0.6], [1, 0.85, 0.3], [0.4, 0.8, 1]], 30, 3, 6); }
    g.effects.fireworks(0, 2, 0, 5);
  }
  lanternFinale() {
    const g = this.g;
    this.litTillDawn = this.night;
    // sky lanterns drift up from every lantern, and the aurora brightens over the lake
    this.skyLanterns = this.L.lanterns.flatMap((l) => [0, 1, 2].map((k) => ({ x: l.x + (R() - 0.5) * 2, y: l.y + 2.2, z: l.z + (R() - 0.5) * 2, vy: 1.2 + R() * 0.8, sw: R() * TAU, d: k * 0.8 })));
    this.auroraBoost = 1;
    for (const l of this.L.lanterns) g.effects.sparkle(l.x, l.y + 2, l.z, [1, 0.75, 0.35], 26, 1.4);
  }
  starfall(dur) { this.falling = { t: 0, dur, next: 0 }; this.g.audio.play('shoot', { vol: 0.6 }); }

  // ------------------------------------------------------------------ night trail
  setTrail(i) {
    this.trail = i;
    this.wisps = [];
    if (i < 0 || !this.L.nightTrails[i]) return;
    const W = this.g.world, T = this.L.nightTrails[i], pts = T.pts;
    let carry = 0;
    for (let k = 0; k < pts.length - 1; k++) {
      const [ax, az] = pts[k], [bx, bz] = pts[k + 1], len = Math.hypot(bx - ax, bz - az);
      for (let s = carry; s < len; s += 2.0) {
        const x = ax + (bx - ax) * (s / len), z = az + (bz - az) * (s / len);
        const gy = W.groundAt(x, z, 80).y, ty = this.g.world.T ? this.g.world.T.heightAt(x, z) : gy;
        if (gy - ty > 1.2) continue; // skip spots on top of houses and rocks
        this.wisps.push({ x, z, y: gy + 0.9, i: this.wisps.length });
      }
      carry = 2.0 - ((len - carry) % 2.0);
    }
  }

  // ------------------------------------------------------------------ prompts and pads
  prompts(opts, m) {
    const b = this.bell;
    if (b && this.on && Math.hypot(m.x - b.p.x, m.z - b.p.z) < 2.4 && m.y > b.p.y + b.p.h - 0.4 && m.y < b.p.y + b.p.h + 6) opts.push({ d: 0.5, label: 'Ring the bell!', icon: 'bell', act: () => this.g.send({ t: 'ring' }) });
  }
  // the local player just bounced or launched (moveCharacter set m.padded)
  onPad(m) {
    const g = this.g;
    if (m.padded === 2 || m.padded === 3) {
      const h = (m.vy * m.vy) / (2 * 26), perfect = m.padded === 3;
      const near = this.springs.reduce((a, s) => (Math.hypot(s.p.x - m.x, s.p.z - m.z) < Math.hypot(a.p.x - m.x, a.p.z - m.z) ? s : a), this.springs[0]);
      if (near && Math.hypot(near.p.x - m.x, near.p.z - m.z) < 2.5) near.v -= 4 + h * 0.4;
      for (const r of g.ents.values()) if (r.e.p === 'bouncer' && Math.hypot(r.e.x - m.x, r.e.z - m.z) < 1.5) { r.boing = 0.3; r.popping = true; }
      g.audio.play('springboard', { pitch: 0.8 + Math.min(1.2, h / 9), perfect });
      g.effects.puff(m.x, m.y + 0.2, m.z, 0.6, 10);
      g.ui.float((perfect ? 'Perfect! ' : 'Boing! ') + h.toFixed(1) + ' m', m.x, m.y + 2.2, m.z, perfect ? '#ffd23f' : '#bfe8ff', perfect ? 'big' : false);
      if (perfect) { g.effects.starBurst(m.x, m.y + 0.5, m.z, [[1, 0.9, 0.4], [1, 1, 1]], 5, 4, 0.12, 0.5); if (h > 8) g.ui.pop('SKY HIGH!', 'secret'); }
      if (h > 1) g.track('bounce', Math.floor(h), true);
      if (!this.springTipped && !perfect) { this.springTipped = true; g.ui.toast('Tap jump just as you land on a springboard to bounce higher each time!', 'tip', 'tipSpring'); }
      if (h > 4) g.send({ t: 'move' });
    } else if (m.padded === 1) {
      const big = this.geysers.some((q) => Math.hypot(q.p.x - m.x, q.p.z - m.z) < 2);
      g.effects.puff(m.x, m.y + 0.2, m.z, 1.3, 26); g.rig.shake(0.15, 0.15); g.send({ t: 'move' });
      if (big) { g.audio.play('geyser', { vol: 0.8 }); g.audio.play('whee', { vol: 0.6 }); g.ui.float('Wheee!', m.x, m.y + 2, m.z, '#bfe8ff', 'big'); }
      else { g.audio.play('whoosh', { vol: 0.8 }); g.audio.play('jump2', { vol: 0.5, pitch: 0.7 }); }
    } else if (m.padded === 4) {
      g.effects.puff(m.x, m.y + 0.1, m.z, 0.5, 8); g.audio.play('bounce', { pitch: 0.7, vol: 0.5 });
      if (!this.geyserTipped) { this.geyserTipped = true; g.ui.toast('This geyser is resting. Wait for it to erupt!', 'tip', 'tipGeyser'); }
    }
  }

  // ------------------------------------------------------------------ discoveries
  // big moment for a secret spot (or any special find): a rising light, stars, coins and a sting
  discover(title, sub, x, y, z, col = STASH) {
    const g = this.g, fx = g.effects;
    this.discoverAt = performance.now();
    g.ui.discovery(title, sub); g.ui.flash('secret');
    g.audio.play('discover');
    for (let i = 0; i < 46; i++) { const a = R() * TAU, r = R() * 0.6; fx.glow.add(x + Math.cos(a) * r, y + 0.3, z + Math.sin(a) * r, Math.cos(a) * 0.4, 5 + R() * 7, Math.sin(a) * 0.4, 1.1 + R() * 0.8, 0.22 + R() * 0.12, i % 3 ? col : GOLD, { grav: 1.5, drag: 0.6 }); }
    fx.starBurst(x, y + 1, z, [col, GOLD, [1, 1, 1]], 14, 6, 0.18, 1.0);
    fx.confetti(x, y + 1, z, [[1, 0.85, 0.3], col, [1, 1, 1]], 40, 4, 6);
    for (let i = 0; i < 12; i++) { const a = R() * TAU; fx.stars.fly(x, y + 0.8, z, Math.cos(a) * 2.5, 6 + R() * 4, Math.sin(a) * 2.5, 0.16, [1, 0.82, 0.25], 1.1, { spin: 8 }); }
    if (navigator.vibrate && g.ui.isTouch) try { navigator.vibrate([20, 40, 20, 40, 60]); } catch (e) { /* ignore */ }
  }
  // how long (ms) a loot card should wait so it doesn't cover a discovery moment
  busyFor() { return this.discoverAt ? Math.max(0, 1900 - (performance.now() - this.discoverAt)) : 0; }
  // a smaller sparkle-pop for golden snowflakes and new treasure spots
  smallFind(text, x, y, z, col = GOLD) {
    const g = this.g;
    g.ui.float(text, x, y + 1.4, z, '#ffd23f', 'big');
    g.effects.starBurst(x, y, z, [col, [1, 1, 1]], 8, 5, 0.14, 0.8);
    for (let i = 0; i < 6; i++) { const a = R() * TAU; g.effects.stars.fly(x, y, z, Math.cos(a) * 2, 5 + R() * 3, Math.sin(a) * 2, 0.13, [1, 0.82, 0.25], 0.9, { spin: 8 }); }
    g.audio.play('coin', { pos: [x, y, z] });
  }

  // ------------------------------------------------------------------ per frame
  // The shared physics needs the room clock (geysers) and the wonder (bouncy days), before anyone moves.
  clock() {
    const g = this.g, W = g.world;
    W.time = g.now; W.bob(g.now); W.fastGeysers = this.wonder === 'geysers'; W.springBoost = this.wonder === 'geysers' ? 1.12 : 1;
    // the ice bridge is solid at exactly the same moments as on the server
    const bs = this.on ? bridgeState(g.now, g.dayOffset, this.wonder) : { up: false, k: 0 };
    if (bs.up !== this.bridgeUp && this.L.iceBridge) {
      this.bridgeUp = bs.up;
      for (const c of this.L.iceBridge.cols) { if (bs.up) W.addDynamic(c); else W.removeDynamic(c.id); }
    }
    this.bridgeK = bs.k;
  }

  update(dt) {
    this.t += dt;
    for (let i = this.timers.length - 1; i >= 0; i--) if (this.timers[i].t <= this.t) { const f = this.timers[i].fn; this.timers.splice(i, 1); f(); }
    const g = this.g, me = g.me; if (!me || !me.m) return;
    this.glow.count = 0; this.tint.count = 0;
    const cam = g.cam.pos, now = g.now;
    this.updateBell(dt);
    this.updateSprings(dt);
    if (this.on) {
      this.updateGeysers(dt, cam, now);
      this.updateBridge(dt, cam, now);
      this.updateLanterns(dt, now);
      this.updateTrail(dt, cam, now);
      this.updateEvent(dt, now);
      this.updateBeacons(dt, cam, me.m);
      this.updateSky(dt);
    }
    this.glow.needsUpload = true; this.tint.needsUpload = true;
  }
  addGlow(x, y, z, s, c, a) { const P = this.glow; if (P.count < P.max) P.setPoint(P.count++, x, y, z, s, c[0], c[1], c[2], a); }
  addTint(x, y, z, s, c, a) { const P = this.tint; if (P.count < P.max) P.setPoint(P.count++, x, y, z, s, c[0], c[1], c[2], a); }

  updateBell(dt) {
    const b = this.bell; if (!b) return;
    // a damped pendulum
    b.v += (-b.a * 18 - b.v * 1.1) * dt; b.a += b.v * dt;
    if (Math.abs(b.a) > 0.0005 || Math.abs(b.v) > 0.0005) b.n.setRot(b.a, b.p.rot || 0, 0);
  }
  updateSprings(dt) {
    const g = this.g;
    for (const s of this.springs) {
      // squash when someone stands on it, wobble back when they bounce off
      let press = 0;
      for (const p of g.players.values()) {
        const x = p.isMe ? g.me.m.x : p.x, y = p.isMe ? g.me.m.y : p.y, z = p.isMe ? g.me.m.z : p.z;
        const dy = y - (s.p.y + 0.35);
        if (Math.hypot(x - s.p.x, z - s.p.z) < s.p.r + 0.15 && dy > -0.1 && dy < 0.45) press = Math.max(press, 0.4 * (1 - dy / 0.45));
      }
      s.v += ((press - s.sq) * 320 - s.v * 11) * dt; s.sq = clamp(s.sq + s.v * dt, -0.35, 0.6);
      s.n.setScale(s.p.r * (1 + s.sq * 0.25), 1 - s.sq, s.p.r * (1 + s.sq * 0.25));
    }
  }
  updateGeysers(dt, cam, now) {
    const g = this.g, fx = g.effects, fast = this.wonder === 'geysers';
    for (const q of this.geysers) {
      const p = q.p, P = q.P, period = P.cyc[0] * (fast ? 0.5 : 1);
      const erupt = geyserErupting(P, now, fast);
      const u = (((now + P.cyc[2]) % period) + period) % period, toGo = period - u;
      const rumble = !erupt && toGo < 1.2;
      const d = Math.hypot(p.x - cam[0], p.z - cam[2]);
      if (d < 55) {
        if (rumble && !q.rum) g.audio.play('rumble', { pos: [p.x, p.y, p.z], vol: 0.7 });
        if (erupt && !q.was) g.audio.play('geyser', { pos: [p.x, p.y, p.z], vol: 0.9 });
      }
      q.rum = rumble; q.was = erupt;
      // plume column
      const tgt = erupt ? 1 : 0;
      q.h += (tgt - q.h) * Math.min(1, dt * (erupt ? 9 : 3));
      q.n.visible = q.h > 0.02 && d < 140;
      if (q.n.visible) { const H = (p.up * p.up) / (2 * 26) * 0.85; q.n.setScale(1 + Math.sin(now * 30) * 0.05, Math.max(0.05, H * q.h), 1 + Math.cos(now * 27) * 0.05); }
      if (d > 90) continue;
      if (erupt) {
        for (let i = 0; i < 4; i++) { const a = R() * TAU, r = R() * p.r * 0.7; fx.soft.add(p.x + Math.cos(a) * r, p.y + 0.3, p.z + Math.sin(a) * r, (R() - 0.5) * 1.5, 14 + R() * 10, (R() - 0.5) * 1.5, 1.2 + R() * 0.5, 0.3 + R() * 0.25, [0.95, 0.99, 1], { grav: 14, drag: 0.4, grow: 2 }); }
        if (R() < 0.5) fx.glow.add(p.x + (R() - 0.5), p.y + 2 + R() * 8, p.z + (R() - 0.5), (R() - 0.5) * 2, 3, (R() - 0.5) * 2, 0.8, 0.14, [0.8, 0.95, 1], { grav: 2, drag: 1 });
      } else if (rumble) {
        if (R() < dt * 30) { const a = R() * TAU; fx.soft.add(p.x + Math.cos(a) * p.r * 0.6, p.y + 0.2, p.z + Math.sin(a) * p.r * 0.6, 0, 1.5 + R() * 1.5, 0, 0.7, 0.18, [0.92, 0.98, 1], { grav: 1, drag: 1, grow: 1.5 }); }
        this.addTint(p.x, p.y + 0.25, p.z, p.r * 2.2 * (1 + Math.sin(now * 25) * 0.1), [0.75, 0.92, 1], 0.35);
      }
    }
  }
  updateBridge(dt, cam, now) {
    const B = this.bridge; if (!B) return;
    const k = this.bridgeK, g = this.g;
    B.n.visible = k > 0.001;
    if (!B.n.visible) { B.formed = false; return; }
    B.n.setScale(1, 1, Math.max(0.02, k));
    const d = Math.hypot(B.sx - cam[0], B.sz - cam[2]);
    if (!B.formed && k < 1 && d < 90 && !B.sound) { B.sound = true; g.audio.play('iceForm', { pos: [B.sx, B.y, B.sz], vol: 0.9 }); }
    if (k >= 1) B.sound = false;
    B.formed = k >= 1;
    if (d > 120) return;
    // the growing (or melting) tip sparkles; the whole span twinkles at night
    if (k < 1) { const tx = B.sx + B.ux * B.len * k, tz = B.sz + B.uz * B.len * k; for (let i = 0; i < 3; i++) g.effects.glow.add(tx + (R() - 0.5) * 2.4, B.y + R() * 0.6, tz + (R() - 0.5) * 2.4, (R() - 0.5), 1 + R(), (R() - 0.5), 0.7, 0.16, [0.75, 0.92, 1], { grav: 0, drag: 1 }); }
    for (let i = 0; i < 10; i++) {
      const f = ((i * 0.618 + now * 0.05) % 1) * k, x = B.sx + B.ux * B.len * f, z = B.sz + B.uz * B.len * f, sd = i % 2 ? 1.35 : -1.35;
      this.addGlow(x + B.uz * sd, B.y + 0.95, z - B.ux * sd, 0.35 + 0.2 * Math.sin(now * 3 + i), [0.8, 0.92, 1], 0.5);
    }
    // a warning before it melts at dawn
    if (this.wonder !== 'bridge' && this.night) {
      const ph = dayPhase(now, g.dayOffset), left = isNight(ph) ? nightClock(ph).until : 0;
      const me = g.me.m, on = Math.hypot(me.x - B.sx - B.ux * B.len / 2, me.z - B.sz - B.uz * B.len / 2) < B.len * 0.7;
      if (on && left < 20 && left > 2 && !this.meltWarned) { this.meltWarned = true; g.ui.toast('Dawn is coming: the ice bridge is starting to melt!', 'bad'); }
      if (left > 30) this.meltWarned = false;
    }
  }
  updateLanterns(dt, now) {
    const e = this.ev, g = this.g;
    for (const L of this.lanterns) {
      const lit = this.litTillDawn || (e && e.id === 'lanterns' && e.lit.has(L.i));
      L.k += ((lit ? 1 : 0) - L.k) * Math.min(1, dt * 4);
      L.lit.visible = L.k > 0.05; L.dark.visible = L.k < 0.95;
      if (L.lit.visible) {
        const f = 1 + Math.sin(now * 13 + L.i) * 0.08 + Math.sin(now * 7.1 + L.i * 2) * 0.05;
        L.lit.setScale(L.k * f, L.k * f * 1.05, L.k * f);
        this.addGlow(L.l.x, L.l.y + 1.95, L.l.z, 1.6 * L.k * f, [1, 0.7, 0.32], 0.55);
        if (R() < dt * 4 * L.k) g.effects.glow.add(L.l.x + (R() - 0.5) * 0.2, L.l.y + 2.2, L.l.z + (R() - 0.5) * 0.2, (R() - 0.5) * 0.3, 0.8, (R() - 0.5) * 0.3, 1.2, 0.07, [1, 0.7, 0.3], { grav: -0.2, drag: 0.8 });
      }
    }
    // sky lanterns after the Lantern Lights finale
    if (this.skyLanterns) {
      let alive = 0;
      for (const s of this.skyLanterns) {
        if (s.d > 0) { s.d -= dt; alive++; continue; }
        s.y += s.vy * dt; s.sw += dt; if (s.y > 70) continue;
        alive++;
        const x = s.x + Math.sin(s.sw * 0.7) * 1.5, z = s.z + Math.cos(s.sw * 0.5) * 1.5;
        this.addGlow(x, s.y, z, 1.4, [1, 0.62, 0.25], 0.7); this.addTint(x, s.y, z, 0.45, [1, 0.78, 0.45], 0.9);
      }
      if (!alive) this.skyLanterns = null;
    }
  }
  updateTrail(dt, cam, now) {
    if (!this.night || this.trail < 0) return;
    const n = this.wisps.length;
    for (const w of this.wisps) {
      const d = Math.hypot(w.x - cam[0], w.z - cam[2]); if (d > 85) continue;
      // a wave of light flows along the trail towards the gift (smaller and dimmer right next to the camera)
      const wave = 0.5 + 0.5 * Math.sin(now * 2.6 - w.i * 0.55), fade = clamp((85 - d) / 20, 0, 1) * clamp(d / 5, 0.3, 1), end = (w.i > n - 4 ? 1.5 : 1) * clamp(d / 9, 0.4, 1);
      const y = w.y + Math.sin(now * 1.7 + w.i) * 0.15;
      this.addGlow(w.x, y, w.z, (0.8 + 0.8 * wave) * end, [0.55 + wave * 0.45, 0.78 + wave * 0.17, 1 - wave * 0.25], (0.35 + 0.5 * wave) * fade);
      this.addTint(w.x, y, w.z, (0.2 + 0.1 * wave) * end, wave > 0.6 ? [1, 0.93, 0.7] : [0.7, 0.85, 1], 0.95 * fade);
      if (wave > 0.95 && R() < dt * 8) this.g.effects.glow.add(w.x, y, w.z, (R() - 0.5) * 0.6, 0.4 + R() * 0.5, (R() - 0.5) * 0.6, 1, 0.1, [1, 0.92, 0.7], { grav: 0, drag: 1 });
    }
  }
  updateEvent(dt, now) {
    const e = this.ev, g = this.g;
    if (e && Math.floor(e.until - now) !== this.cardT) { this.cardT = Math.floor(e.until - now); g.ui.eventCard(this.cardInfo()); }
    const s = this.star;
    if (s.n.visible) {
      const ev = e && e.id === 'star' ? e : null, x = ev ? ev.x : s.n.pos[0], y = ev ? ev.y : s.n.pos[1], z = ev ? ev.z : s.n.pos[2];
      s.pop = Math.max(0, s.pop - dt * 2.5); s.wob = Math.max(0, s.wob - dt * 2);
      const k = 1 + s.pop * 0.25, prog = ev ? ev.p / ev.goal : 1;
      s.n.setPos(x, y + Math.sin(now * 1.6) * 0.35, z);
      s.n.setRot(Math.sin(s.wob * 20) * s.wob * 0.25, now * 0.6, Math.cos(s.wob * 17) * s.wob * 0.2);
      s.n.setScale(k * (1 + prog * 0.15));
      const nk = clamp(g.env.night || 0, 0, 1);
      this.addGlow(x, y, z, 6 + Math.sin(now * 3) * 0.6 + prog * 2.5, [1, 0.82, 0.3], (0.1 + 0.28 * nk) + prog * 0.12);
      if (R() < dt * 10) g.effects.glow.add(x + (R() - 0.5) * 4, y + (R() - 0.5) * 4, z + (R() - 0.5) * 4, 0, -0.5, 0, 1.2, 0.16, GOLD, { grav: 0.5, drag: 0.5 });
    }
    if (e && e.id === 'parade') {
      const Z = this.L.eventSpots.parade;
      // a ring of bobbing party lights marks the plaza (ground heights worked out once)
      if (!this.ringY) this.ringY = Array.from({ length: 72 }, (_, i) => { const a = (i / 72) * TAU; return g.world.groundAt(Z.x + Math.cos(a) * Z.r, Z.z + Math.sin(a) * Z.r, 20).y; });
      for (let i = 0; i < 72; i++) {
        const a = (i / 72) * TAU, x = Z.x + Math.cos(a) * Z.r, z = Z.z + Math.sin(a) * Z.r, y = this.ringY[i] + 0.35 + Math.abs(Math.sin(now * 3 + i * 0.5)) * 0.3;
        const c = i % 3 === 0 ? [1, 0.45, 0.65] : i % 3 === 1 ? [1, 0.85, 0.3] : [0.45, 0.8, 1];
        this.addTint(x, y, z, 0.42, c, 0.95); this.addGlow(x, y, z, 0.9, c, 0.25);
      }
    }
    if (this.dancers) {
      const D = this.dancers; D.t += dt;
      for (const id of D.ids) {
        const r = g.ents.get(id); if (!r) continue;
        const k = D.t < D.dur ? 1 : 0, ph = D.t * 7 + id;
        r.node.setPos(r.e.x, r.e.y + Math.abs(Math.sin(ph)) * 0.45 * k, r.e.z);
        r.node.setRot(Math.sin(ph) * 0.12 * k, (r.e.r || 0) + D.t * 2.2 * k, Math.cos(ph) * 0.12 * k);
        if (k && R() < dt * 3) g.effects.confetti(r.e.x, r.e.y + 2.2, r.e.z, [[1, 0.4, 0.6], [1, 0.85, 0.3], [0.4, 0.8, 1]], 4, 1.5, 3);
      }
      if (D.t > D.dur) { for (const id of D.ids) { const r = g.ents.get(id); if (r) { r.node.setPos(r.e.x, r.e.y, r.e.z); r.node.setRot(0, r.e.r || 0, 0); } } this.dancers = null; }
    }
  }
  updateSky(dt) {
    const f = this.falling, g = this.g;
    if (this.auroraBoost > 0) this.auroraBoost = Math.max(0, this.auroraBoost - dt / 40);
    if (!f) return;
    f.t += dt; f.next -= dt;
    if (f.next <= 0) {
      f.next = 0.12 + R() * 0.25;
      // a shooting star streaking across the sky above the player
      const me = g.me.m, a = R() * TAU, x = me.x + Math.cos(a) * (20 + R() * 40), z = me.z + Math.sin(a) * (20 + R() * 40), y = me.y + 35 + R() * 25;
      const dir = R() * TAU, sp = 30 + R() * 25;
      for (let i = 0; i < 7; i++) g.effects.glow.add(x - Math.cos(dir) * i * 0.7, y + i * 0.2, z - Math.sin(dir) * i * 0.7, Math.cos(dir) * sp, -6, Math.sin(dir) * sp, 1.1 - i * 0.1, 0.9 - i * 0.1, i ? [1, 0.9, 0.6] : [1, 1, 1], { grav: 2, drag: 0.2 });
      if (R() < 0.3) g.audio.play('shoot', { vol: 0.25 });
    }
    if (f.t > f.dur) this.falling = null;
  }

  // ------------------------------------------------------------------ beacons
  scan(m) {
    const g = this.g, L = this.L, col = new Set(g.profile.data.collected || []), out = [];
    const WV = g.world_view;
    for (const c of L.collectibles) {
      const rec = WV.collectibles.get(c.id); if (!rec || !rec.vis) continue;
      if (c.y > 900 !== m.y > 900 || Math.abs(c.y - m.y) > 60) continue; // (up on a mountain, or down inside it)
      if (c.kind === 'humbug') out.push({ id: c.id, x: c.x, y: c.y - 0.8, z: c.z, col: [0.72, 0.95, 0.88], range: 60, h: c.y > 900 ? 2.5 : 8, s: 0.9, kind: 'flake' });
      else if (c.kind === 'snowflake') out.push({ id: c.id, x: c.x, y: c.y - 0.8, z: c.z, col: GOLD, range: 62, h: 9, s: 0.9, kind: 'flake' });
      else if (c.kind === 'shard') out.push({ id: c.id, x: c.x, y: c.y - 0.8, z: c.z, col: SHARD, range: 135, h: 20, s: 1.4, kind: 'shard' });
      else if (c.kind === 'sky') out.push({ id: c.id, x: c.x, y: c.y - 1, z: c.z, col: GOLD, range: 150, h: 26, s: 2, kind: 'sky' });
      else if (c.kind === 'calf') out.push({ id: c.id, x: c.x, y: c.y, z: c.z, col: [1, 1, 1], range: 40, h: 6, s: 0.8, kind: 'calf' });
    }
    if (g.mode.loot === 'world') for (const c of L.chests) {
      const ch = WV.chests.get(c.id); if (!ch || ch.open || c.y > 900 !== m.y > 900 || Math.abs(c.y - m.y) > 60) continue;
      if (c.tier === 'stash') { const found = col.has('h:' + c.hid); out.push({ id: c.id, x: c.x, y: c.y, z: c.z, col: STASH, range: found ? 30 : 78, h: found ? 5 : 15, s: found ? 0.7 : 1.2, kind: found ? 'old' : 'stash', name: c.name }); }
      else { const seen = col.has('c:' + c.id); out.push({ id: c.id, x: c.x, y: c.y, z: c.z, col: CHEST_COL[c.tier] || GOLD, range: seen ? 24 : 46, h: c.y > 900 ? 3 : seen ? 3.5 : 8, s: seen ? 0.6 : 1, kind: seen ? 'old' : 'chest' }); }
    }
    for (const r of g.ents.values()) {
      if (r.e.k !== 'gift' || !TIER_COL[r.e.tr]) continue;
      const big = r.e.tr === 'bell' || r.e.tr === 'moon';
      out.push({ id: 'e' + r.e.id, x: r.e.x, y: r.e.y, z: r.e.z, col: TIER_COL[r.e.tr], range: big ? 140 : r.e.tr === 'party' ? 50 : 85, h: big ? 22 : 11, s: big ? 1.5 : 1, kind: r.e.tr });
    }
    const e = this.ev;
    if (e) {
      if (e.id === 'star') out.push({ id: 'ev', x: e.x, y: g.world.groundAt(e.x, e.z, e.y).y, z: e.z, col: GOLD, range: 260, h: 34, s: 2.2, kind: 'event' });
      if (e.id === 'parade') out.push({ id: 'ev', x: 0, y: g.world.groundAt(0, 0, 20).y, z: 0, col: PARTY, range: 260, h: 30, s: 2, kind: 'event' });
      if (e.id === 'lanterns') L.lanterns.forEach((l, i) => { if (!e.lit.has(i)) out.push({ id: 'lan' + i, x: l.x, y: l.y, z: l.z, col: [1, 0.66, 0.3], range: 170, h: 14, s: 1.2, kind: 'event' }); });
    }
    this.targets = out;
    void m;
  }
  updateBeacons(dt, cam, m) {
    const g = this.g, now = g.now;
    this.scanT -= dt;
    if (this.scanT <= 0) { this.scanT = 0.3; this.scan(m); }
    let best = null, bestD = 1e9;
    this.ringed = [];
    const nightK = clamp(g.env.night || 0, 0, 1);
    for (const T of this.targets) {
      const d = Math.hypot(T.x - cam[0], T.y - cam[1], T.z - cam[2]);
      if (d > T.range) continue;
      const fade = clamp((T.range - d) / (T.range * 0.25), 0, 1);
      const near = clamp((d - 3) / 14, 0, 1), colA = (0.22 + 0.78 * near) * fade;
      // a soft column of light, wider far away so it still reads as a beacon. Sprites overlap a lot so it looks
      // like one shaft, not a string of beads. At night it glows; by day the tinted layer keeps its colour.
      const grow = 1 + d / 55, w0 = 0.9 * T.s * grow, n = clamp(Math.round(T.h / (w0 * 0.35)), 10, 30);
      for (let i = 0; i < n; i++) {
        const f = i / (n - 1), y = T.y + 0.5 + f * T.h, sh = 0.85 + 0.15 * Math.sin(now * 2.2 - f * 6 + T.x);
        const a = Math.pow(1 - f, 1.5) * colA * sh * (10 / n);
        if (a < 0.004) continue;
        const w = w0 * (0.75 + f * 0.9);
        this.addGlow(T.x, y, T.z, w * 1.3, T.col, a * (0.25 + 0.5 * nightK));
        this.addTint(T.x, y, T.z, w * 0.6, T.col, a * 0.6 * (1 - 0.55 * nightK));
      }
      // up close: a pulsing ring of sparkles that gets stronger the nearer you are
      const pd = Math.hypot(T.x - m.x, T.y - m.y, T.z - m.z), k = clamp(1 - pd / 30, 0, 1);
      if (k > 0) {
        this.ringed.push(T.id);
        const pr = 0.7 + ((now * 0.8) % 1) * 1.1, pa = (1 - ((now * 0.8) % 1)) * k * 0.7;
        for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + now * 0.6; this.addTint(T.x + Math.cos(a) * pr, T.y + 0.15, T.z + Math.sin(a) * pr, 0.16, T.col, pa); this.addGlow(T.x + Math.cos(a) * pr, T.y + 0.15, T.z + Math.sin(a) * pr, 0.32, T.col, pa); }
        if (R() < dt * (2 + 20 * k * k)) g.effects.glow.add(T.x + (R() - 0.5) * 1.6, T.y + R() * 1.6, T.z + (R() - 0.5) * 1.6, 0, 0.5 + R(), 0, 0.9, 0.1 + 0.1 * k, T.col, { grav: 0, drag: 1 });
        if (k > 0.55 && R() < dt * 2.5) g.effects.stars.fly(T.x + (R() - 0.5), T.y + 0.8 + R(), T.z + (R() - 0.5), 0, 1, 0, 0.1, T.col, 0.8, { spin: 5 });
      }
      if (T.kind !== 'event' && T.kind !== 'old' && T.kind !== 'party' && pd < bestD) { bestD = pd; best = T; }
    }
    // a faint music box plays near the closest secret
    this.nearest = best ? { id: best.id, d: bestD } : null;
    if (best && bestD < 32 && !(g.sky && g.aloft)) {
      const k = 1 - bestD / 32;
      this.noteT -= dt;
      if (this.noteT <= 0) { this.noteT = 0.36 + (1 - k) * 0.4; g.audio.play('twinkle', { pos: [best.x, best.y + 1, best.z], vol: 0.12 + 0.4 * k, note: this.noteI++ }); }
      if (g.newHere) this.hintT = now;
      if (!this.hinted.has(best.id) && bestD < 28 && !g.newHere) {
        this.hinted.add(best.id);
        if (now - this.hintT > 25) {
          this.hintT = now;
          const say = { stash: 'You hear a music box... a hidden treasure is close! Look up!', shard: 'A star shard twinkles somewhere near!', flake: 'Something golden glitters nearby...', chest: 'A treasure chest glints nearby...', bell: "Santa's golden bell is close!", moon: 'The moonlight gift is right around here!', santa: "One of Santa's gifts landed nearby!", calf: 'You hear a tiny jingle... a lost calf?' }[best.kind];
          if (say) g.ui.toast(say, 'tip');
        }
      }
    } else this.noteT = 0;
  }

  // does a snowball in flight hit the Jolly Star or an unlit lantern? (only people's snowballs count)
  catches(b) {
    const e = this.ev; if (!e || (e.id !== 'star' && e.id !== 'lanterns')) return false;
    const o = this.g.players.get(b.owner); if (!o || o.info.bot || o.info.imp) return false;
    if (e.id === 'star') return Math.hypot(b.x - e.x, b.y - e.y, b.z - e.z) < ROOM_EVENTS.star.r + b.r;
    return this.L.lanterns.some((l, i) => !e.lit.has(i) && Math.hypot(b.x - l.x, b.y - l.y - 1.9, b.z - l.z) < 0.8 + b.r);
  }
  // map markers for the live map (Adventure): the event, the moonlight gift and Santa's bell
  markers() {
    const out = [];
    if (!this.on) return out;
    if (this.ev) out.push({ x: this.ev.x, z: this.ev.z, icon: 'star', col: '#ff6fb5', label: ROOM_EVENTS[this.ev.id].name });
    for (const r of this.g.ents.values()) if (r.e.k === 'gift' && (r.e.tr === 'moon' || r.e.tr === 'bell')) out.push({ x: r.e.x, z: r.e.z, icon: r.e.tr === 'moon' ? 'star' : 'gift', col: r.e.tr === 'moon' ? '#8fb4ff' : '#f0a500', label: r.e.tr === 'moon' ? 'Moonlight gift' : "Santa's golden bell" });
    return out;
  }

  dispose() {
    const g = this.g;
    if (this.bridgeUp && this.L.iceBridge) for (const c of this.L.iceBridge.cols) g.world.removeDynamic(c.id);
    this.bridgeUp = false;
    g.world.fastGeysers = false; g.world.springBoost = 1;
    g.scene.remove(this.root); g.scene.remove(this.glow); g.scene.remove(this.tint);
    g.ui.eventCard(null);
  }
}
