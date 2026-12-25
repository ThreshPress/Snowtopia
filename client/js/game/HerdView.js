// The round-up on your screen (v0.32): Santa's eight reindeer out in the world, each with a little game of their own
// (the Room runs those: shared/sim/Herd.js), then home in their stalls for good; and Pip, who runs along with you and
// has another go at flying every time somebody gives him a tip. Which reindeer you've found is yours alone, so each
// person sees their own stables. The flight itself is SkyView.js.
import { Node, Material, Instanced } from '../engine/scene.js';
import { GB, EMIT, withQuality } from '../engine/geometry.js';
import { m4 } from '../engine/math3d.js';
import { DEER, deerById, deerKey, herdCount, stallAt, barnAt, BARN, PADDOCK, PIP_SPOT, PIP_SPRING, LOFT_SCRAP, danceAt, BUSHES, COMET, COOKIES, STOMP, FLASH, VIXEN, HECKLERS } from '../../../shared/world/herd.js';
import { PRANCER_Y } from '../../../shared/sim/Herd.js';
import { DeerRig, HerdLegs } from './DeerRig.js';
import { buildBush, NAMEPLATES } from '../assets/procedural/stables.js';
import { scrapGeo } from './DelveView.js';
import { circle } from '../../../shared/world/colliders.js';

const R = Math.random, TAU = Math.PI * 2, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), pick = (q) => q[Math.floor(R() * q.length)];
const CONF = [[1, 0.36, 0.5], [0.24, 0.86, 0.52], [1, 0.79, 0.24], [0.24, 0.6, 1]], STARC = [1, 0.92, 0.55];
// what Pip says when he comes up out of the snow, getting nearer all the time
const OOFS = ['OOF. Did you see?', 'I was UP there! For a bit!', 'That was a whole SECOND!', 'The snow came up really fast.', 'Two seconds! I counted!', 'Nearly! NEARLY!', 'I looked at the sky and it looked at ME.', 'I could see the ROOFS!'];

export class HerdView {
  constructor(game) {
    this.g = game; this.on = false; this.t = 0; this.root = new Node(); game.scene.add(this.root); this.rigs = {}; this.games = {}; this.away = {}; this.told = {}; this.bar = false; this.m = m4.create();
    this.pip = { x: PIP_SPOT[0], z: PIP_SPOT[1], y: 0, yaw: BARN.rot, v: 0, st: 'stay', t: 0, vy: 0, next: 9, tip: null, vis: false };
    this.cookies = []; this.waves = []; this.sky = 0;
  }
  welcome() { this.on = !this.g.mode || this.g.mode.id === 'freeRoam'; this.games = {}; this.away = {}; if (this.bar) { this.bar = false; this.g.ui.bossBar(null); } }
  has(id) { return (this.g.profile.data.collected || []).includes(id); }
  quest() { return (this.g.quests || {}).herd; }
  looking() { const q = this.quest(); return !!q && !q.done && q.step === 0; }
  wants(id) { return this.looking() && !this.has(deerKey(id)); }
  once(k) { if (this.told[k]) return false; this.told[k] = 1; return true; }
  rig(id) { let r = this.rigs[id]; if (!r) { r = this.rigs[id] = new DeerRig(this.g, id); this.g.scene.add(r.root); r.hide(); } return r; }
  legs() { return this.leg || (this.leg = new HerdLegs(this.g, 14)); }
  ground(x, z, y = 900) { return this.g.world.groundAt(x, z, y).y; }
  flying() { return !!(this.g.sky && this.g.aloft); }
  // a word from one of them: a bubble over their head on a computer; on a phone or tablet it goes at the side with the
  // other messages, so the middle stays clear. (small: only worth a word on a big screen)
  say(id, text, small) {
    const r = this.rigs[id], U = this.g.ui; if (!r || !this.on) return;
    if (U.side) { if (!small) U.toast(`${id === 'pip' ? 'Pip' : deerById[id].name}: "${text}"`, 'tip'); return; }
    U.bubble({ id: 'deer_' + id, talker: true, x: r.x, y: r.y, z: r.z, get src() { return r; }, view: { height: 1.55 * r.size } }, 0, text);
  }
  // is Pip over by his springboard (to talk to, or fly with)?
  pipHome() { return this.on && !this.flying() && !this.looking(); }

  // ------------------------------------------------------------------ things that only need making once
  build() {
    if (this.built) return; this.built = true;
    const g = this.g, a = g.assets, flat = this.flat = new Material({ toon: 0, rim: 0.5, spec: 0.12 });
    // the name over every stall: one picture, one draw
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 72 * NAMEPLATES.length; const x = cv.getContext('2d');
    NAMEPLATES.forEach((n, i) => { const y = i * 72; x.fillStyle = i === 8 ? '#b8323c' : '#8a5634'; x.fillRect(0, y, 512, 72); x.fillStyle = 'rgba(0,0,0,.13)'; x.fillRect(0, y + 22, 512, 3); x.fillRect(0, y + 48, 512, 3); x.font = '700 54px Fredoka, "Trebuchet MS", system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round'; x.lineWidth = 10; x.strokeStyle = '#3c2212'; x.strokeText(n.text, 256, y + 38); x.fillStyle = '#fff6df'; x.fillText(n.text, 256, y + 38); });
    const q = new GB(), N = NAMEPLATES.length, z = BARN.d / 2 + 0.29;
    NAMEPLATES.forEach((n, i) => { const w = i === 8 ? 0.72 : 0.66, h = w * 72 / 512 * 2, v0 = i / N, v1 = (i + 1) / N; q.quad([n.x - w, n.y, z], [n.x + w, n.y, z], [n.x + w, n.y + h, z], [n.x - w, n.y + h, z], [1, 1, 1], 0, [[0, v1], [1, v1], [1, v0], [0, v0]]); });
    const tex = g.app.renderer.makeTexture(cv), names = new Node(a.cached('herd:names', () => q), new Material({ tex, castShadow: false, receiveShadow: false, toon: 0, rim: 0, amb: 1.3 }));
    names.setPos(BARN.x, BARN.y, BARN.z); names.setRot(0, BARN.rot, 0); names.maxDist = 60; this.root.add(names);
    // rings on the snow where cookies will land, the cookies, Donder's waves of snow, Vixen's bushes
    const ring = () => { const b = new GB(); b.torus(0, 0.03, 0, 1, 0.07, 36, 5, '#ffffff', { jitter: 0, e: EMIT.GLOW }); return b; };
    this.markMat = new Material({ unlit: true, castShadow: false, transparent: true, alpha: 0.9, depthWrite: false });
    this.marks = new Instanced(a.cached('herd:mark', ring), this.markMat, 8);
    this.cook = new Instanced(a.cached('herd:cookie', () => { const b = new GB(); for (const s of [-1, 1]) { b.pushT(s * 0.115, 0.04, 0, 0, Math.PI / 2); b.cyl(0, -0.05, 0, 0.19, 0.2, 0.1, 14, '#d08a4a', { jitter: 0.02 }); b.pop(); } b.pushT(0, -0.12, 0, 0, 0, Math.PI / 4); b.box(0, -0.16, 0, 0.32, 0.32, 0.1, '#d08a4a', { jitter: 0.02 }); b.pop(); for (const s of [-1, 1]) for (const zz of [-1, 1]) for (let i = 0; i < 4; i++) b.sphere(s * (0.05 + i * 0.055), 0.12 - i * 0.055 + (i === 0 ? -0.05 : 0), zz * 0.056, 0.026, i % 2 ? '#ff5d7a' : '#fff6ea', { detail: 0, jitter: 0 }); return b; }), flat, 8);
    this.waveMesh = new Instanced(a.cached('herd:wave', () => { const b = new GB(); b.torus(0, 0, 0, 1, 0.035, 48, 6, '#f3f9ff', { jitter: 0 }); return b; }), new Material({ toon: 0, rim: 0.8, castShadow: false, receiveShadow: false }), 4);
    this.bush = new Instanced(a.cached('herd:bush', () => { const b = new GB(); withQuality({ bevel: 0 }, () => buildBush(b)); return b.smoothNormals(40); }), new Material({ toon: 0.06, rim: 0.4, snow: 0.6 }), BUSHES.length);
    this.root.add(this.marks, this.cook, this.waveMesh, this.bush);
    // the scrap of paper up in the loft
    const sc = this.scrapN = new Node(scrapGeo(g), g.mats.flat); sc.setScale(1.5); sc.visible = false; this.root.add(sc);
    // Holly's two calves, pottering about the paddock
    this.calves = [0, 1].map((i) => { const r = new DeerRig(g, 'calf'); g.scene.add(r.root); const [cx, cz] = barnAt(i ? 6.4 : -7.2, i ? 7.4 : 6.0); return { r, x: cx, z: cz, yaw: R() * 6, v: 0, t: R() * 4, go: null, k: 1 - i * 0.12 }; });
  }

  // ------------------------------------------------------------------ what the Room says
  on_deer(m) {
    if (!this.on) return; const d = deerById[m.id]; if (!d) return;
    const g = this.g, E = g.effects, A = g.audio, me = g.me, mine = this.wants(m.id), near = me && me.m && Math.hypot(me.m.x - d.spot[0], me.m.z - d.spot[1]) < d.stay + 20;
    if (m.k === 'off') { delete this.games[m.id]; return; }
    if (m.k === 'won') { this.won(d, m); return; }
    const first = !this.games[m.id], G = this.games[m.id] || (this.games[m.id] = { t: 0, k: 0, n: 0, t0: g.now });
    if (m.k === 'on') { G.t0 = m.t0; G.at = m.at; G.t = 0; G.hi = 0; }
    else if (first && m.k !== 'on') G.hi = 1;
    if (m.k === 'bar') { G.k = m.v; G.n = m.n; }
    if (m.n !== undefined) G.n = m.n;
    if (!mine || !near) { if (m.k === 'at') Object.assign(G, { px: m.x, pz: m.z, pyaw: m.yaw, pv: m.v }); if (m.k === 'found' || m.k === 'here') G.at = m.at; return; }
    const at = (x, z, h = 1) => [x, this.ground(x, z) + h, z];
    if (m.k === 'at') { Object.assign(G, { px: m.x, pz: m.z, pyaw: m.yaw, pv: m.v }); if (G.x === undefined) { G.x = m.x; G.z = m.z; } }
    else if (m.k === 'n') { A.play('starHit', { vol: 0.6 }); g.ui.float(`${m.n}/${HECKLERS}`, me.m.x, me.m.y + 2.2, me.m.z, '#ffd23f'); this.rig('prancer').play('bow', 1.5); if (m.n < HECKLERS) this.say('prancer', m.n === 1 ? 'Better. Who else?' : 'One more! Shh!'); }
    else if (m.k === 'found') {
      const [bx, bz] = BUSHES[m.from]; G.at = m.at; G.t = 0; this.pop(bx, bz); A.play('giggle', { pos: at(bx, bz), vol: 1, pitch: 1.15 }); g.ui.float(`Found! ${m.n}/${VIXEN.find}`, bx, this.ground(bx, bz) + 2.4, bz, '#7dffb0');
      G.dash = { x: bx, z: bz, tx: BUSHES[m.at][0], tz: BUSHES[m.at][1], t: 0 }; this.say('vixen', m.n === 1 ? 'Hee hee! Again!' : 'Ooh, you\'re good. ONE more!');
    } else if (m.k === 'nope') { const [bx, bz] = BUSHES[m.i]; this.pop(bx, bz); A.play('poof', { pos: at(bx, bz), vol: 0.6 }); g.ui.float('Not here!', bx, this.ground(bx, bz) + 2.2, bz, '#dff3ff'); }
    else if (m.k === 'star') { this.gotStar(m.i, m.n); }
    else if (m.k === 'toss') { this.cookies.push({ i: m.i, x: m.x, y: m.y, z: m.z, at: m.at, t0: g.now }); this.rig('cupid').play('stomp', 0.7); A.play('pop', { pos: at(...COOKIES.oven, 1.4), vol: 0.6, pitch: 0.8 }); E.puff(COOKIES.oven[0], this.ground(...COOKIES.oven) + 1.2, COOKIES.oven[1], 0.5, 6); }
    else if (m.k === 'catch') { const c = this.cookies.find((q) => q.i === m.i); this.cookies = this.cookies.filter((q) => q.i !== m.i); if (c) { E.sparkle(c.x, c.y + 1.2, c.z, [1, 0.8, 0.5], 14, 0.7); g.ui.float(m.by === me.id ? `Yum! ${m.n}/${COOKIES.need}` : `${m.n}/${COOKIES.need}`, c.x, c.y + 2, c.z, '#ffd9a0'); } A.play('catch', { vol: 0.7, pitch: 1 + m.n * 0.04 }); }
    else if (m.k === 'miss') { const c = this.cookies.find((q) => q.i === m.i); this.cookies = this.cookies.filter((q) => q.i !== m.i); if (c) { E.puff(c.x, c.y, c.z, 0.5, 8); E.chips(c.x, c.y + 0.1, c.z, 3); A.play('cookiebreak', { pos: [c.x, c.y, c.z], vol: 0.45 }); } }
    else if (m.k === 'stomp') { this.waves.push({ at: m.at, x: d.spot[0], z: d.spot[1], hit: false }); }
    else if (m.k === 'jump') { if (m.by === me.id) { A.play('streak', { vol: 0.6, pitch: 0.9 + m.n * 0.08 }); g.ui.float(m.n >= STOMP.need ? 'HO!' : `${pick(['Boing!', 'Hop!', 'Over it!'])} ${m.n}/${STOMP.need}`, me.m.x, me.m.y + 2.1, me.m.z, '#7dffe0'); } }
    else if (m.k === 'oof') { const q = m.by === me.id ? me.m : g.players.get(m.by); if (q) E.puff(q.x, q.y, q.z, 1.1, 18); A.play('boomph', { vol: 0.6 }); if (m.by === me.id) g.ui.float('Oof! Jump it!', me.m.x, me.m.y + 2, me.m.z, '#ffb3b3'); }
    else if (m.k === 'here') { G.at = m.at; const [x, z] = FLASH.spots[m.at], p = at(x, z); E.flash(p[0], p[1], p[2], 2.4, [0.8, 0.95, 1]); E.sparkle(p[0], p[1], p[2], [0.7, 0.92, 1], 16, 1); A.play('zoom', { pos: p, vol: 0.55, pitch: 1.5 }); G.show = g.now; }
    else if (m.k === 'zip') { this.zip(m.from); G.at = -1; }
    else if (m.k === 'tag') { const [x, z] = FLASH.spots[m.at], p = at(x, z); E.starBurst(p[0], p[1], p[2], [[1, 1, 1], [1, 0.9, 0.4]], 10, 5); A.play('bonk', { vol: 0.7 }); A.play('ding', { vol: 0.6 }); g.ui.float(`Tag! ${m.n}/${FLASH.need}`, p[0], p[1] + 1.4, p[2], '#ffe06a', true); if (m.n < FLASH.need) { this.zip(m.at); G.at = -1; } }
    if (!G.hi && (m.k === 'on')) { G.hi = 1; this.hello(d); }
  }
  hello(d) {
    const g = this.g; this.rig(d.id); setTimeout(() => g.alive !== false && this.wants(d.id) && this.say(d.id, d.hi), 60); g.audio.play('jingle', { vol: 0.6 });
    const T = g.ui.isTouch, how = { dasher: T ? 'Swipe down to hop on your sled!' : 'Press G to hop on your sled!', dancer: 'Stay in her circle of light. She\'s not fast!', prancer: 'The imps in the courtyard are heckling. Freeze three!', vixen: 'One of these bushes has antlers...', comet: 'Look through the telescope, and point it at the twinkling stars', cupid: 'Stand on the gold rings to catch the cookies', donder: T ? 'Swipe up on the right to jump each wave of snow' : 'Space to jump each wave of snow', blitzen: 'Watch for the flash, and throw!' }[d.id];
    if (this.once('how' + d.id)) g.ui.toast(how, 'tip');
  }
  zip(i) { const g = this.g, [x, z] = FLASH.spots[i], y = this.ground(x, z) + 1; for (let k = 0; k < 16; k++) { const a = R() * TAU; g.effects.glow.add(x, y + (R() - 0.5), z, Math.cos(a) * 7, (R() - 0.3) * 3, Math.sin(a) * 7, 0.3, 0.14, [0.75, 0.92, 1], { grav: 0, drag: 4 }); } g.audio.play('zoom', { pos: [x, y, z], vol: 0.35, pitch: 2 }); }
  pop(x, z) { const g = this.g, y = this.ground(x, z); g.effects.puff(x, y + 0.6, z, 1.4, 26); this.shake = { x, z, t: 0 }; for (let i = 0; i < 12; i++) g.effects.soft.add(x + (R() - 0.5) * 1.4, y + 1 + R() * 0.8, z + (R() - 0.5) * 1.4, (R() - 0.5) * 3, 1.5 + R() * 2, (R() - 0.5) * 3, 0.9, 0.12, [1, 1, 1], { grav: 7, drag: 1 }); }

  // somebody's going home: they say their tip and take off for the Stables
  won(d, m) {
    const g = this.g, me = g.me, mine = m.who.includes(me.id), G = this.games[d.id]; delete this.games[d.id];
    if (d.id === 'cupid') this.cookies = []; if (d.id === 'donder') this.waves = [];
    if (!me || !me.m || Math.hypot(me.m.x - m.x, me.m.z - m.z) > 140) return;
    const r = this.rig(d.id); this.away[d.id] = { t: -2.6, x: m.x, y: m.y, z: m.z, yaw: G && G.yaw !== undefined ? G.yaw : r.yaw || 0, mine };
    r.x = m.x; r.y = m.y; r.z = m.z; r.play('cheer', 2.2);
    g.effects.confetti(m.x, m.y + 2, m.z, CONF, 46, 3.5, 6); g.audio.play('rescue', { vol: 0.8 }); g.audio.play('jingle', { vol: 0.7 });
    if (!mine) return;
    if (this.bar) { this.bar = false; g.ui.bossBar(null); }
    this.say(d.id, d.win);
    const n = herdCount((k) => this.has(k) || k === deerKey(d.id));
    setTimeout(() => { if (g.alive === false) return; g.ui.toast(`${d.name}'s flying tip: "${d.tip}"`, 'good'); this.pip.tip = d; this.pip.next = 1.6; }, 2700);
    if (n >= 8) setTimeout(() => g.alive !== false && g.ui.banner('All eight are home!', 'The clearest night of the year. Pip\'s waiting at his springboard'), 6200);
    if (d.id === 'comet' && g.scope) setTimeout(() => g.scope && g.endScope(), 2300);
  }

  // ------------------------------------------------------------------ Comet's stars (through the telescope)
  starDir(i) { const s = COMET.stars[i], y = this.scopeLook - s[0], p = s[1]; return [Math.sin(y) * Math.cos(p), Math.sin(p), Math.cos(y) * Math.cos(p)]; }
  gotStar(i, n) { const S = this.scopeN; if (!S) return; S.got.add(i); this.g.audio.play('chime', { vol: 0.7, pitch: 0.9 + n * 0.09 }); this.g.audio.play('starHit', { vol: 0.4 }); this.g.kick && this.g.kick(0.1); if (this.g.scopeEl) this.g.scopeEl.querySelector('p').textContent = n >= COMET.stars.length ? 'The Great Sleigh!' : `Star ${n} of ${COMET.stars.length}. Look for the next twinkle!`; }
  stars(dt) {
    const g = this.g, sc = g.scope, on = !!sc && sc.tp.name === 'Overlook telescope' && (this.wants('comet') || (this.scopeN && this.scopeN.left > 0));
    this.sky += ((on ? 1 : 0) - this.sky) * Math.min(1, dt * 3.5); if (!on && this.sky < 0.02) this.sky = 0;
    if (!on) { if (this.scopeN) { g.scene.remove(this.scopeN.root); this.scopeN = null; } return; }
    let S = this.scopeN;
    if (!S) {
      this.scopeLook = sc.look; const a = g.assets, root = new Node(); g.scene.add(root);
      const star = a.cached('herd:star', () => { const b = new GB(); for (let k = 0; k < 4; k++) { b.pushT(0, 0, 0, 0, 0, k * Math.PI / 4); const l = k % 2 ? 0.55 : 1; b.tri([-0.07, 0, 0], [0.07, 0, 0], [0, l, 0], [1, 1, 1], EMIT.GLOW); b.tri([0.07, 0, 0], [-0.07, 0, 0], [0, -l, 0], [1, 1, 1], EMIT.GLOW); b.pop(); } b.sphere(0, 0, 0, 0.16, '#ffffff', { detail: 1, e: EMIT.GLOW, jitter: 0 }); return b; });
      const line = a.cached('herd:line', () => { const b = new GB(); b.quad([-0.5, -0.06, 0], [0.5, -0.06, 0], [0.5, 0.06, 0], [-0.5, 0.06, 0], [1, 1, 1], EMIT.GLOW); return b; });
      const mat = () => new Material({ unlit: true, castShadow: false, receiveShadow: false, transparent: true, additive: true, depthWrite: false, cull: false, tint: [1, 0.9, 0.55] });
      S = this.scopeN = { root, got: new Set(), hold: 0, at: -1, left: 2.6, stars: COMET.stars.map(() => { const n = new Node(star, mat()); root.add(n); return n; }), lines: COMET.lines.map(() => { const n = new Node(line, mat()); n.visible = false; root.add(n); return n; }) };
      if (g.scopeEl) g.scopeEl.querySelector('p').textContent = g.ui.isTouch ? 'Swipe to point it at each twinkling star' : 'Point it at each twinkling star';
    }
    if (!this.wants('comet')) S.left -= dt;
    // a wider view than the telescope's usual one, and wide enough at the end to see the whole sleigh
    const all = S.got.size >= COMET.stars.length; { const k = Math.max(1, innerHeight / Math.max(1, innerWidth)), f = (all ? 44 : 23) * Math.PI / 360; sc.fov = 2 * Math.atan(Math.tan(f) * k) * 180 / Math.PI; } /* (the same patch of sky however the phone's held) */ if (all) { g.rig.yaw += wrap(this.scopeLook - g.rig.yaw) * Math.min(1, dt * 3); g.rig.pitch += (0.17 - g.rig.pitch) * Math.min(1, dt * 3); }
    const D = 36, eye = sc.eye, f = g.rig.f; let best = -1, bd = COMET.aim;
    COMET.stars.forEach((s, i) => { const d = this.starDir(i), got = S.got.has(i), a = Math.acos(clamp(d[0] * f[0] + d[1] * f[1] + d[2] * f[2], -1, 1)); if (!got && a < bd) { bd = a; best = i; } const k = got ? 1.15 : 0.7 + 0.3 * Math.sin(this.t * 5 + i * 2) + (S.at === i ? S.hold / COMET.hold : 0) * 0.9, n = S.stars[i]; n.setPos(eye[0] + d[0] * D, eye[1] + d[1] * D, eye[2] + d[2] * D); n.setRot(-Math.asin(d[1]) * -1, Math.atan2(d[0], d[2]) + Math.PI, Math.sin(this.t + i) * 0.2); n.setScale(0.62 * k); n.mat.tint = got ? [1, 0.86, 0.45] : [0.85, 0.95, 1]; });
    COMET.lines.forEach(([i, j], k) => { const n = S.lines[k], on2 = S.got.has(i) && S.got.has(j); n.visible = on2; if (!on2) return; const A = this.starDir(i), B = this.starDir(j), M = [0, 1, 2].map((q) => (A[q] + B[q]) / 2 * (D + 1)), si = COMET.stars[i], sj = COMET.stars[j], dx = sj[0] - si[0], dy = sj[1] - si[1]; n.setPos(eye[0] + M[0], eye[1] + M[1], eye[2] + M[2]); n.setRot(Math.asin(clamp(M[1] / (D + 1), -1, 1)), Math.atan2(M[0], M[2]) + Math.PI, Math.atan2(dy, dx)); n.setScale(Math.hypot(dx, dy) * D * 0.95, 0.8, 1); n.mat.alpha = 0.6; });
    if (best !== S.at) { S.at = best; S.hold = 0; }
    if (best >= 0) { S.hold += dt; if (S.hold >= COMET.hold) { g.send({ t: 'deer', a: 'star', i: best }); S.hold = COMET.hold * 0.4; } }
  }

  // ------------------------------------------------------------------ every frame
  update(dt) {
    if (!this.on) return;
    const g = this.g, me = g.me; this.t += dt; if (!me || !me.m) return;
    const m = me.m, ground = m.y < 900, legs = this.legs();
    if (this.flying()) { this.root.visible = true; this.build(); for (const k in this.rigs) if (!(g.sky.on ? g.sky : g.delivery).uses(k)) this.rigs[k].hide(); for (const c of this.calves) c.r.hide(); if (this.bar) { this.bar = false; g.ui.bossBar(null); } return; } // (SkyView has them)
    legs.begin();
    this.stars(dt);
    if (!ground) { for (const k in this.rigs) this.rigs[k].hide(); for (const c of this.calves || []) c.r.hide(); this.root.visible = false; legs.end(); return; }
    this.root.visible = true; this.build();
    const bd = Math.hypot(m.x - BARN.x, m.z - BARN.z), look = [m.x, m.y + 1.3, m.z], cam = g.cam.pos, cd = (x, z) => Math.hypot(x - cam[0], z - cam[2]);
    // the eight
    let nearG = null, nd = 1e9, made = 0;
    DEER.forEach((d, i) => {
      const home = this.has(deerKey(d.id)), G = this.games[d.id], W = this.away[d.id];
      if (W) { this.leave(d, W, dt, legs); return; }
      if (home) { if (!this.rigs[d.id] && (bd > 56 || made++)) return; this.stall(d, i, dt, bd, look, legs); return; } // (one new reindeer is made a frame at most)
      if (!this.wants(d.id)) { this.rigs[d.id] && this.rigs[d.id].hide(); return; }
      const D = Math.hypot(m.x - d.spot[0], m.z - d.spot[1]); if (G && D < d.stay + 6 && D < nd) { nd = D; nearG = [d, G]; }
      if (cd(...d.spot) > 130 && !(G && G.x !== undefined && cd(G.x, G.z) < 130)) { this.rigs[d.id] && this.rigs[d.id].hide(); return; }
      if (!this.rigs[d.id] && made++) return;
      if (G) G.t += dt; this[d.id](d, G, dt, legs, look, D);
    });
    this.updatePip(dt, legs, look, m, !!nearG);
    if (bd < 62) this.paddock(dt, legs, look); else for (const c of this.calves) c.r.hide();
    legs.end();
    this.bits(dt, m);
    // the bar at the top: whose game it is, what to do, how it's going
    if (nearG && !g.delve.pocket) {
      const [d, G] = nearG, of = { prancer: HECKLERS, vixen: VIXEN.find, comet: COMET.stars.length, cupid: COOKIES.need, donder: STOMP.need, blitzen: FLASH.need }[d.id], k = of ? (G.n | 0) / of : G.k;
      this.bk = (this.bk || 0) + (k - (this.bk || 0)) * Math.min(1, dt * 7); this.bar = true; g.ui.bossBar({ name: d.name, sub: d.bar + (of ? ` ${Math.min(of, G.n | 0)}/${of}` : ''), k: clamp(this.bk, 0, 1), warm: true });
    } else if (this.bar) { this.bar = false; this.bk = 0; g.ui.bossBar(null); }
  }

  put(id, dt, x, z, yaw, o, legs, y) { const r = this.rig(id), G = this.games[id]; if (G) G.yaw = yaw; r.update(dt, { x, y: y ?? this.ground(x, z), z, yaw, speed: 0, ...o }, legs); return r; }
  // out in the world, waiting for you or in the middle of their game
  dasher(d, G, dt, legs, look, D) {
    if (G && G.px !== undefined) {
      const k = Math.min(1, dt * 9), px = G.x ?? G.px, pz = G.z ?? G.pz; G.x = px + (G.px + Math.sin(G.pyaw) * G.pv * 0.08 - px) * k; G.z = pz + (G.pz + Math.cos(G.pyaw) * G.pv * 0.08 - pz) * k; G.ry = (G.ry ?? G.pyaw) + wrap(G.pyaw - (G.ry ?? G.pyaw)) * k;
      const y0 = this.ground(G.x, G.z), y1 = this.ground(G.x + Math.sin(G.ry) * 1.2, G.z + Math.cos(G.ry) * 1.2);
      // off the end of a kicker: a proper leap (and he can't resist kicking his heels up)
      if (G.y === undefined || Math.abs(G.y - y0) > 7) { G.y = y0; G.vy = 0; } G.vy -= 17 * dt; G.y += G.vy * dt; if (G.y <= y0) { if (G.air > 0.25) this.g.effects.puff(G.x, y0, G.z, 0.7, 10); G.vy = clamp((y0 - (G.gy ?? y0)) / Math.max(dt, 0.008), -14, 6); G.y = y0; G.air = 0; } else G.air = (G.air || 0) + dt; G.gy = y0;
      const up = G.air > 0.12; this.put('dasher', dt, G.x, G.z, G.ry, { speed: G.pv, mode: up ? 'fly' : '', beat: 2.4, glad: up, pitch: up ? clamp(G.vy * 0.06, -0.5, 0.45) : clamp(Math.atan2(y1 - y0, 1.2), -0.6, 0.5), look: G.pv < 6 ? look : null }, legs, G.y);
      if (G.pv > 5 && R() < dt * 30) this.g.effects.soft.add(G.x - Math.sin(G.ry) * 0.8, y0 + 0.1, G.z - Math.cos(G.ry) * 0.8, (R() - 0.5) * 3, 1.4 + R() * 1.6, (R() - 0.5) * 3, 0.55, 0.15, [0.95, 0.98, 1], { grav: 5, drag: 1, a: 0.8 });
      return;
    }
    // (can't stand still: jogging on the spot, now and then a skip)
    const a = Math.atan2(look[0] - d.spot[0], look[2] - d.spot[1]), r = this.put('dasher', dt, ...d.spot, D < 30 ? Math.PI * 0.05 + 0.1 : a, { speed: 3.4, look }, legs); if (!r.act && R() < dt * 0.35) r.play('cheer', 1.2);
  }
  dancer(d, G, dt, legs, look) {
    const t = G ? this.g.now - G.t0 : 0, mv = G && t > 1.2; let [x, z, yaw] = mv ? danceAt(t) : [...danceAt(0).slice(0, 2), this.t * 0.7]; if (G && !mv) yaw = Math.atan2(look[0] - x, look[2] - z);
    const y = this.ground(x, z) + 0.02, me = this.g.me.m, near = mv && Math.hypot(me.x - x, me.z - z) < 5; const [x2, z2, y2] = mv ? danceAt(t + 0.3) : [x, z, yaw];
    void x2; void z2; this.put('dancer', dt, x, z, yaw, { mode: 'skate', speed: 4, roll: clamp(wrap(y2 - yaw) * 0.5, -0.25, 0.25), look: near ? look : null, glad: near }, legs, y);
    if (!mv) return;
    // her circle of light, and a ribbon of sparkles where she's been
    this.ringAt = { x, y, z, r: 5, near }; if (R() < dt * (near ? 34 : 14)) this.g.effects.glow.add(x + (R() - 0.5) * 0.6, y + 0.1 + R() * 0.3, z + (R() - 0.5) * 0.6, 0, 0.5 + R() * 0.5, 0, 1.3, 0.1, near ? [1, 0.75, 0.95] : [0.75, 0.9, 1], { grav: 0.2, drag: 1 });
    if (near && this.g.now - (G.noteT || 0) > 0.42) { G.noteT = this.g.now; const N = [0, 4, 7, 12, 11, 7, 4, 2, 5, 9, 12, 14]; G.note = ((G.note ?? -1) + 1) % N.length; this.g.audio.play('chime', { vol: 0.28, pitch: Math.pow(2, N[G.note] / 12) * 0.8 }); }
  }
  prancer(d, G, dt, legs, look) { const y = PRANCER_Y, yaw = Math.atan2(look[0] - d.spot[0], look[2] - d.spot[1]), r = this.rig('prancer'); if (!r.act && R() < dt * 0.5) r.play(pick(['rear', 'bow', 'rear']), 1.8); this.put('prancer', dt, d.spot[0], d.spot[1], yaw + Math.sin(this.t * 0.6) * 0.7, { look }, legs, y); if (R() < dt * 5) this.g.effects.glow.add(d.spot[0] + (R() - 0.5) * 2, y + R() * 2.4, d.spot[1] + (R() - 0.5) * 2, 0, 0.5, 0, 0.9, 0.12, [1, 0.85, 0.5], { grav: 0, drag: 1 }); }
  vixen(d, G, dt, legs, look) {
    const g = this.g; if (!G) { const a = this.t * 0.55, x = d.spot[0] + Math.sin(a) * 2.6, z = d.spot[1] + Math.cos(a) * 2.6; this.put('vixen', dt, x, z, a + Math.PI / 2, { speed: 1.4, look }, legs); if (g.now - (this.vfT || 0) > 0.4) { this.vfT = g.now; g.effects.footprint(x, this.ground(x, z), z, a + Math.PI / 2, (this.vs = -(this.vs || 1))); } return; }
    if (G.dash) { // a streak from one bush to the next (too quick to follow... quite)
      const q = G.dash; q.t += dt; const l = Math.hypot(q.tx - q.x, q.tz - q.z), s = q.t * 26 - 6; if (q.t < 0.35) { this.put('vixen', dt, q.x, q.z, Math.atan2(q.tx - q.x, q.tz - q.z), { glad: true }, legs).play('cheer', 0.5); return; }
      const k = (s - 3) / l; if (k < 0.55) { const x = q.x + (q.tx - q.x) * Math.max(0, k), z = q.z + (q.tz - q.z) * Math.max(0, k); this.put('vixen', dt, x, z, Math.atan2(q.tx - q.x, q.tz - q.z), { speed: 15 }, legs); g.effects.puff(x, this.ground(x, z), z, 0.5, 4); return; } g.effects.puff(q.x + (q.tx - q.x) * 0.55, this.ground(q.x, q.z) + 0.8, q.z + (q.tz - q.z) * 0.55, 1.6, 26); G.dash = null;
    }
    // hiding: only the tips of her antlers and her ears over the top, and a giggle now and then
    const b = BUSHES[G.at ?? 0], yaw = Math.atan2(look[0] - b[0], look[2] - b[1]), dd = Math.hypot(look[0] - b[0], look[2] - b[1]), peek = clamp(Math.sin(this.t * 0.9) * 3 - 1.6, 0, 1); this.put('vixen', dt, b[0] - Math.sin(yaw) * 0.55, b[1] - Math.cos(yaw) * 0.55, yaw, { look, speed: 0 }, legs, this.ground(...b) - 0.86 + peek * 0.34);
    this.gigT = (this.gigT ?? 2) - dt; if (this.gigT <= 0) { this.gigT = 3.4 + R() * 2; g.audio.play('giggle', { pos: [b[0], this.ground(...b) + 1, b[1]], vol: clamp(1.3 - dd / 60, 0.25, 1), pitch: 1.15 }); this.shake = { x: b[0], z: b[1], t: 0 }; }
  }
  comet(d, G, dt, legs, look) { const g = this.g, r = this.put('comet', dt, d.spot[0], d.spot[1], g.scope ? 0.3 : Math.atan2(look[0] - d.spot[0], look[2] - d.spot[1]) * 0.6 + 0.2, { look: G && !g.scope ? look : [d.spot[0] + 4, 40, d.spot[1] + 20] }, legs); void r; if (g.scope) r.hide(); }
  cupid(d, G, dt, legs, look) { const r = this.put('cupid', dt, d.spot[0], d.spot[1], G ? Math.atan2(COOKIES.x - d.spot[0], COOKIES.z - d.spot[1]) + Math.sin(this.t * 1.4) * 0.2 : Math.atan2(COOKIES.oven[0] - d.spot[0], COOKIES.oven[1] - d.spot[1]), { look: G ? look : null, glad: !!G && Math.sin(this.t) > 0 }, legs); if (!G && !r.act && R() < dt * 0.3) r.play('nibble', 1.6); if (R() < dt * 4) this.g.effects.soft.add(COOKIES.oven[0] + 0.35, this.ground(...COOKIES.oven) + 2.8, COOKIES.oven[1] - 0.45, (R() - 0.5) * 0.3, 1, (R() - 0.5) * 0.3, 2.2, 0.3, [0.92, 0.94, 0.98], { grav: -0.2, drag: 0.6, grow: 0.8, a: 0.4 }); }
  donder(d, G, dt, legs, look) {
    const g = this.g, w = G && this.waves.find((q) => !q.hit), left = w ? w.at - g.now : 9, r = this.put('donder', dt, d.spot[0], d.spot[1], Math.atan2(look[0] - d.spot[0], look[2] - d.spot[1]), { look, wind: w ? clamp(1 - left / STOMP.wind, 0, 1) * (left > 0.05 ? 1 : 0) : 0 }, legs);
    if (w && left <= 0) { w.hit = true; w.t = 0; const y = this.ground(w.x, w.z); r.sq.kick(4); g.effects.puff(w.x, y, w.z, 2, 40); g.audio.play('slam', { pos: [w.x, y, w.z], vol: 1 }); g.audio.play('boomph', { pos: [w.x, y, w.z], vol: 0.7 }); if (Math.hypot(look[0] - w.x, look[2] - w.z) < 22) { g.kick && g.kick(0.5); if (!g.app.settings.get('reducedMotion')) g.rig.shake(0.25, 0.2); } }
    else if (!G && !r.act && R() < dt * 0.4) { r.play('stomp', 1.1); setTimeout(() => { if (this.wants('donder')) g.audio.play('thump', { pos: [d.spot[0], 1, d.spot[1]], vol: 1, pitch: 0.7 }); }, 720); }
  }
  blitzen(d, G, dt, legs, look) {
    const at = G && G.at >= 0 ? FLASH.spots[G.at] : null;
    if (!G) { const s = FLASH.spots[Math.floor(this.t / 1.3) % 6], q = this.t % 1.3; if (q < dt && Math.hypot(look[0] - s[0], look[2] - s[1]) < 70) this.g.effects.flash(s[0], this.ground(...s) + 1, s[1], 2, [0.8, 0.95, 1]); if (q < 1.0) this.put('blitzen', dt, s[0], s[1], Math.atan2(look[0] - s[0], look[2] - s[1]), { look }, legs); else this.rig('blitzen').hide(); return; }
    if (!at) { this.rig('blitzen').hide(); return; }
    this.put('blitzen', dt, at[0], at[1], Math.atan2(look[0] - at[0], look[2] - at[1]), { look, speed: 0, scale: clamp((this.g.now - (G.show || 0)) * 9, 0.2, 1) }, legs); if (R() < dt * 9) this.g.effects.glow.add(at[0] + (R() - 0.5), this.ground(...at) + R() * 2, at[1] + (R() - 0.5), 0, 1, 0, 0.35, 0.1, [0.8, 0.95, 1], { grav: 0, drag: 0 });
  }

  // up, up and away home, with a trail of stars
  leave(d, W, dt, legs) {
    const g = this.g, r = this.rig(d.id); W.t += dt; const u = W.t;
    if (u < 0) { this.put(d.id, dt, W.x, W.z, W.yaw + wrap(Math.atan2(g.me.m.x - W.x, g.me.m.z - W.z) - W.yaw) * Math.min(1, dt * 4), { glad: true, look: [g.me.m.x, g.me.m.y + 1.3, g.me.m.z] }, legs, W.y); W.yaw = r.yaw; return; }
    const home = Math.atan2(BARN.x - W.x, BARN.z - W.z); W.yaw += wrap(home - W.yaw) * Math.min(1, dt * 2.6); W.v = Math.min(19, (W.v || 3) + dt * 12);
    const nx = W.x + Math.sin(W.yaw) * W.v * dt, nz = W.z + Math.cos(W.yaw) * W.v * dt, lift = clamp((u - 0.75) / 1.4, 0, 1), gy = this.ground(nx, nz); W.x = nx; W.z = nz; W.y = u < 0.75 ? Math.max(gy, W.y - dt * 14) : Math.max(gy, W.y + lift * 11 * dt);
    const f = u > 0.7; if (f && !W.up) { W.up = 1; g.audio.play('whee', { pos: [W.x, W.y, W.z], vol: 0.6 }); g.audio.play('sleigh', { pos: [W.x, W.y, W.z], vol: 0.8 }); g.effects.puff(W.x, W.y, W.z, 1.2, 20); }
    this.put(d.id, dt, W.x, W.z, W.yaw, { mode: f ? 'fly' : '', speed: W.v, pitch: f ? lift * 0.5 : 0, glad: true }, legs, W.y);
    if (f) for (let i = 0; i < 2; i++) if (R() < dt * 40) g.effects.glow.add(W.x + (R() - 0.5), W.y + 0.6 + R() * 0.5, W.z + (R() - 0.5), 0, -0.4, 0, 1.4, 0.16, STARC, { grav: 0.4, drag: 0.6 });
    if (u > 5) { delete this.away[d.id]; r.hide(); }
  }
  // home: munching, dozing, looking out as you go by
  stall(d, i, dt, bd, look, legs) {
    const [x, z, yaw] = stallAt(i), r = this.rig(d.id); if (bd > 56 || this.g.delve.pocket) { r.hide(); this.solid(i, false); return; }
    this.solid(i, true); const near = Math.hypot(look[0] - x, look[2] - z) < 9; if (!r.act && R() < dt * 0.12) r.play(pick(near ? ['cheer', 'shake', 'bow'] : ['nibble', 'nibble', 'shake']));
    this.put(d.id, dt, x, z, yaw + Math.sin(this.t * 0.21 + i) * 0.12, { look: near ? look : null, inside: true, glad: near && Math.sin(this.t * 0.7 + i) > 0.55 }, legs, BARN.y + 0.04);
    if (near && this.g.now - (this.hiT || -99) > 24 && Math.hypot(look[0] - x, look[2] - z) < 4) { this.hiT = this.g.now; this.say(d.id, this.has('pip_flies') ? pick(['Lovely to be home!', 'Pip hasn\'t come down since.', 'Hello again, co-pilot!', d.id === 'donder' ? 'HO! IT\'S THE JUMPER!' : 'Is it Christmas Eve yet?']) : pick(['Home at last. Thank you!', 'How\'s Pip getting on?', 'Ooh, fresh hay!'])); }
  }
  solid(i, on) { const c = this.cols ||= {}; if (on && !c[i]) { const [x, z] = stallAt(i); c[i] = this.g.world.addDynamic(circle(x, z, 0.5, BARN.y - 1, BARN.y + 1.7, { npc: 'deer' + i })); } else if (!on && c[i]) { this.g.world.removeDynamic(c[i].id); delete c[i]; } }
  paddock(dt, legs, look) {
    for (const c of this.calves) {
      c.t -= dt; if (c.t <= 0) { c.t = 3 + R() * 5; if (R() < 0.45) { c.go = null; c.r.play('nibble', 2.4); } else { const a = R() * Math.PI, k = Math.sqrt(R()) * 0.8; const q = barnAt(Math.cos(a) * PADDOCK.rx * k, PADDOCK.cz + 1.6 + Math.sin(a) * (PADDOCK.rz - 2.4) * k); c.go = Math.hypot(q[0] - PIP_SPRING[0], q[1] - PIP_SPRING[1]) > 2 && Math.hypot(q[0] - PIP_SPOT[0], q[1] - PIP_SPOT[1]) > 2 ? q : null; } }
      let v = 0; if (c.go) { const dx = c.go[0] - c.x, dz = c.go[1] - c.z, l = Math.hypot(dx, dz), hop = Math.hypot(look[0] - c.x, look[2] - c.z) < 3; if (l < 0.5) c.go = null; else { c.yaw += wrap(Math.atan2(dx, dz) - c.yaw) * Math.min(1, dt * 3); v = hop ? 3.4 : 1.5; const [nx, nz] = this.g.world.pushOut(c.x + Math.sin(c.yaw) * v * dt, BARN.y + 0.6, c.z + Math.cos(c.yaw) * v * dt, 0.6); c.x = nx; c.z = nz; } }
      c.r.update(dt, { x: c.x, y: this.ground(c.x, c.z, BARN.y + 0.6), z: c.z, yaw: c.yaw, speed: v, scale: c.k, look: Math.hypot(look[0] - c.x, look[2] - c.z) < 7 ? look : null }, legs);
    }
  }

  // ------------------------------------------------------------------ Pip
  updatePip(dt, legs, look, m, busy) {
    const g = this.g, P = this.pip, follow = this.looking() && !this.g.delve.pocket, r = this.rig('pip'), me = g.me; P.t += dt;
    if (!follow) {
      // at home: beside his springboard; every so often he can't resist
      if (P.st !== 'stay' && P.st !== 'air' && P.st !== 'stuck' && P.st !== 'up' && P.st !== 'lap') { P.st = 'stay'; [P.x, P.z] = PIP_SPOT; P.yaw = BARN.rot; }
      if (Math.hypot(m.x - PIP_SPOT[0], m.z - PIP_SPOT[1]) > 90) { r.hide(); P.vis = false; if (P.st !== 'stay') { P.st = 'stay'; [P.x, P.z] = PIP_SPOT; } return; }
    }
    const ice = () => this.ground(P.x, P.z, (P.gy ?? m.y) + 1.4), n = herdCount((k) => this.has(k)), dMe = Math.hypot(m.x - P.x, m.z - P.z);
    const o = { speed: 0, look: dMe < 9 ? look : null };
    if (P.st === 'stay' || P.st === 'follow') {
      if (follow) {
        P.st = 'follow'; const hid = me.riding || me.zip || g.harbour.race || g.scope || g.interiorAt(m.x, m.z, m.y) || (m.y - this.g.world.T.heightAt(m.x, m.z) > 3.5 && m.grounded);
        if (hid) { if (P.vis) { P.vis = false; g.effects.puff(P.x, P.y, P.z, 0.7, 10); } r.hide(); P.x = m.x; P.z = m.z; return; }
        // trots along off your shoulder, and flat out beside your sled (nobody's faster on the ground)
        const fx = Math.sin(g.rig.yaw), fz = Math.cos(g.rig.yaw), sp = Math.hypot(m.vx, m.vz), hx = sp > 1 ? m.vx / sp : fx, hz = sp > 1 ? m.vz / sp : fz, sd = -1, back = m.sled ? -2.2 : -1.1, // (ahead of you a little and to the left, out of the camera's way)
          tx = m.x - hx * back - hz * 2.5 * sd, tz = m.z - hz * back + hx * 2.5 * sd, dx = tx - P.x, dz = tz - P.z, l = Math.hypot(dx, dz);
        P.lag = l > 6.5 ? (P.lag || 0) + dt : 0; // (stuck behind a fence: he finds his own way round)
        if (l > 26 || P.lag > 1.3 || !P.vis || Math.abs((P.y || 0) - m.y) > 9) { if (P.vis) g.effects.puff(P.x, P.y, P.z, 0.7, 10); P.x = m.x - fx * 6 - fz * 2; P.z = m.z - fz * 6 + fx * 2; P.gy = m.y + 1; P.y = this.ground(P.x, P.z, m.y + 2); P.vis = true; P.v = sp; g.effects.puff(P.x, P.y, P.z, 0.7, 10); }
        const want = l < (sp > 1 ? 0.5 : 1.6) ? 0 : clamp(l * 2.4, 0, Math.max(9, sp + 7)); P.v += clamp(want - P.v, -40 * dt, 30 * dt);
        if (P.v > 0.3) { P.yaw += wrap(Math.atan2(dx, dz) - P.yaw) * Math.min(1, dt * 8); const k = Math.min(l, P.v * dt), ux = dx / (l || 1), uz = dz / (l || 1);
          // (something in the way? if it's only a fence, he's a reindeer: over he goes)
          if (P.hop > 0) { P.hop = Math.max(0, P.hop - dt); P.x += ux * Math.max(k, 5.5 * dt); P.z += uz * Math.max(k, 5.5 * dt); }
          else { const q = g.world.pushOut(P.x + ux * k, (P.y || m.y) + 0.8, P.z + uz * k, 0.6), got = Math.hypot(q[0] - P.x, q[1] - P.z); P.x = q[0]; P.z = q[1]; P.stop = got < k * 0.45 && l > 2.5 ? (P.stop || 0) + dt : 0; if (P.stop > 0.12 && g.world.raycast(P.x, P.y + 1.9, P.z, ux, 0, uz, 3, 0.3, true).t > 2.9) { P.hop = 0.62; P.stop = 0; g.audio.play('jump', { pos: [P.x, P.y, P.z], vol: 0.4, pitch: 1.3 }); } } } else P.yaw += wrap(Math.atan2(m.x - P.x, m.z - P.z) * 1 - P.yaw) * Math.min(1, dt * 2);
        o.speed = P.v; if (P.v > 9 && R() < dt * 16) g.effects.soft.add(P.x, P.y + 0.1, P.z, (R() - 0.5) * 2, 1 + R(), (R() - 0.5) * 2, 0.5, 0.12, [0.95, 0.98, 1], { grav: 5, drag: 1 });
      } else { P.vis = true; [P.x, P.z] = PIP_SPOT; o.look = dMe < 11 ? look : null; if (dMe < 11) P.yaw += wrap(Math.atan2(m.x - P.x, m.z - P.z) - P.yaw) * Math.min(1, dt * 3); if (!r.act && R() < dt * 0.2) r.play(pick(['shake', 'cheer', 'nibble'])); }
      const y = ice(); P.y = P.y === undefined || Math.abs(y - P.y) > 3 ? y : P.y + (y - P.y) * Math.min(1, dt * 14); P.gy = P.y;
      // WATCH THIS!
      P.next -= dt * (busy && !P.tip ? 0 : 1); const calm = !m.sled && !me.frozen && dMe < 14 && (follow || dMe > 5 || P.tip);
      if (P.next <= 0 && calm && (!this.has('pip_flies'))) {
        const yaw = follow ? g.rig.yaw - 0.3 : BARN.rot + 0.25; P.st = 'run'; P.t = 0; P.dir = yaw; P.from = [P.x, P.z]; P.v = Math.max(P.v, 5); P.tipD = P.tip; P.tip = null; P.next = 26 + R() * 16;
        this.say('pip', P.tipD ? (g.ui.side ? 'Got it. WATCH THIS!' : `"${P.tipD.tip.replace(/[.!]$/, '')}." Got it. WATCH THIS!`) : pick(['Watch this!', 'WATCH THIS!', 'Okay okay. Watch THIS!']), !P.tipD); if (!P.tipD && g.ui.side) g.ui.float('Watch this!', P.x, P.y + 1.9, P.z, '#ffe9b0');
      }
      // (and once he can: a lap over the paddock now and then, just because)
      else if (P.next <= 0 && !follow && !me.frozen && dMe > 5 && dMe < 42) { P.st = 'lap'; P.t = 0; P.next = 20 + R() * 16; g.effects.puff(P.x, P.y, P.z, 0.7, 12); g.audio.play('jump2', { pos: [P.x, P.y, P.z], vol: 0.5, pitch: 1.3 }); g.audio.play('jingle', { pos: [P.x, P.y, P.z], vol: 0.4 }); if (!g.ui.side) this.say('pip', pick(['Wheee!', 'Still flying!', 'Look! No springboard!'])); }
    } else if (P.st === 'lap') {
      const T = 8.5, u = Math.min(1, P.t / T), e = u * u * (3 - 2 * u), a = e * TAU, rr = 4.6, f = [Math.sin(BARN.rot), Math.cos(BARN.rot)], c = [PIP_SPOT[0] + f[0] * rr, PIP_SPOT[1] + f[1] * rr], q = (w) => [c[0] - f[0] * Math.cos(w) * rr + f[1] * Math.sin(w) * rr * 1.25, c[1] - f[1] * Math.cos(w) * rr - f[0] * Math.sin(w) * rr * 1.25], h = (w) => 2.9 * Math.pow(Math.sin(Math.min(1, w) * Math.PI), 0.7) + 0.35 * Math.sin(w * TAU * 3) * Math.sin(w * Math.PI), y0 = this.ground(...PIP_SPOT, BARN.y + 1);
      const [x, z] = q(a), [x2, z2] = q(a + 0.05); P.x = x; P.z = z; P.y = y0 + h(u); const to = Math.atan2(x2 - x, z2 - z); P.yaw += wrap((u > 0.96 ? BARN.rot : to) - P.yaw) * Math.min(1, dt * 7);
      Object.assign(o, { mode: u < 0.97 ? 'fly' : '', beat: 1.5, pitch: clamp((h(u + 0.02) - h(u)) * 1.6, -0.4, 0.5), roll: 0.2 * Math.sin(u * Math.PI), glad: true, look: null }); if (R() < dt * 14) g.effects.glow.add(P.x + (R() - 0.5) * 0.5, P.y + 0.5, P.z + (R() - 0.5) * 0.5, 0, -0.3, 0, 0.9, 0.1, STARC, { grav: 0.4, drag: 1 });
      if (u >= 1) { P.st = 'stay'; P.t = 0; [P.x, P.z] = PIP_SPOT; P.y = y0; r.sq.kick(3); g.effects.puff(P.x, P.y, P.z, 0.7, 10); }
    } else if (P.st === 'run') {
      P.v = Math.min(11, P.v + dt * 14); P.yaw += wrap(P.dir - P.yaw) * Math.min(1, dt * 9); const q = g.world.pushOut(P.x + Math.sin(P.yaw) * P.v * dt, P.y + 0.8, P.z + Math.cos(P.yaw) * P.v * dt, 0.6); P.x = q[0]; P.z = q[1]; const y = ice(); P.y += (y - P.y) * Math.min(1, dt * 14); o.speed = P.v; o.look = null;
      if (P.t > 0.85) { P.st = 'air'; P.t = 0; P.vy = 5.4 + Math.min(8, n) * 0.62; r.sq.kick(-3); g.audio.play('jump2', { pos: [P.x, P.y, P.z], vol: 0.6, pitch: 1.3 }); g.audio.play('jingle', { pos: [P.x, P.y, P.z], vol: 0.4 }); g.effects.puff(P.x, P.y, P.z, 0.7, 12); }
    } else if (P.st === 'air') {
      // up (a bit higher every time), legs going like mad, and... down
      P.vy -= 12.5 * dt; P.v = Math.max(3.4, P.v - dt * 3); const q = g.world.pushOut(P.x + Math.sin(P.yaw) * P.v * dt, P.y + 0.8, P.z + Math.cos(P.yaw) * P.v * dt, 0.5); P.x = q[0]; P.z = q[1]; P.y += P.vy * dt; const y = this.ground(P.x, P.z, P.y + 0.4);
      Object.assign(o, { mode: 'fly', beat: 3.4, pitch: clamp(P.vy * 0.085, -1.1, 0.5), roll: Math.sin(P.t * 13) * 0.14, look: null, glad: P.vy > 0 }); if (n > 3 && R() < dt * 12) g.effects.glow.add(P.x, P.y + 0.5, P.z, 0, -0.3, 0, 0.7, 0.1, STARC, { grav: 0.4, drag: 1 });
      if (P.y <= y && P.vy < 0) { P.y = y; P.st = 'stuck'; P.t = 0; g.effects.puff(P.x, y, P.z, 1.7, 36); g.audio.play('poof', { pos: [P.x, y, P.z], vol: 0.9 }); g.audio.play('thump', { pos: [P.x, y, P.z], vol: 0.6 }); g.ui.float('OOF!', P.x, y + 1.9, P.z, '#ffffff', true); }
    } else if (P.st === 'stuck') { o.mode = 'stuck'; o.look = null; P.y = ice(); if (R() < dt * 14) g.effects.soft.add(P.x + (R() - 0.5), P.y + 0.3, P.z + (R() - 0.5), (R() - 0.5) * 2, 2 + R() * 2, (R() - 0.5) * 2, 0.5, 0.1, [1, 1, 1], { grav: 8, drag: 1 }); if (P.t > 1.7) { P.st = 'up'; P.t = 0; g.effects.puff(P.x, P.y, P.z, 1, 18); g.audio.play('popup', { pos: [P.x, P.y, P.z], vol: 0.6 }); r.play('shake', 0.9); } }
    else if (P.st === 'up') { P.y = ice(); o.look = look; P.yaw += wrap(Math.atan2(m.x - P.x, m.z - P.z) - P.yaw) * Math.min(1, dt * 6); if (P.t > 0.8 && !P.said) { P.said = 1; this.say('pip', this.has('pip_flies') ? pick(['I FLEW! Did you SEE?', 'Again! AGAIN!', 'I meant to land like that.']) : this.looking() || n < 8 ? OOFS[Math.min(OOFS.length - 1, P.tipD ? n - 1 : Math.floor(R() * (n + 1)))] || OOFS[0] : pick(OOFS), !P.tipD); } if (P.t > 1.9) { P.st = 'follow'; P.said = 0; P.v = 0; if (!follow) { P.st = 'stay'; g.effects.puff(P.x, P.y, P.z, 0.7, 10); [P.x, P.z] = PIP_SPOT; P.y = undefined; } } }
    if (P.y === undefined) P.y = ice();
    if (P.hop > 0) { const u = 1 - P.hop / 0.62; o.mode = 'fly'; o.pitch = Math.cos(u * Math.PI) * 0.45; o.lift = Math.sin(u * Math.PI) * 1.35; }
    r.update(dt, { x: P.x, z: P.z, yaw: P.yaw, ...o, y: P.y + (o.lift || 0) }, legs);
  }

  // cookies in the air and the rings they'll land on, waves of snow, bushes, Dancer's circle, the scrap
  bits(dt, m) {
    const g = this.g, now = g.now; let i = 0;
    for (const c of this.cookies) { const u = clamp((now - c.t0) / Math.max(0.1, c.at - c.t0), 0, 1), [ox, oz] = COOKIES.oven, x = ox + (c.x - ox) * u, z = oz + (c.z - oz) * u, y = c.y + 1.4 * (1 - u) + 1.0 * u + Math.sin(u * Math.PI) * 4.2; m4.compose(this.m, x, y, z, now * 5 + c.i, now * 3, 0, 1.25, 1.25, 1.25); this.cook.set(i, this.m); const k = 1.9 - u * 0.75; m4.compose(this.m, c.x, c.y + 0.03, c.z, 0, 0, 0, k, 1, k); this.marks.set(i, this.m, 1, 0.78, 0.2); if (++i >= 7) break; }
    this.cook.count = i; let k = i;
    if (this.ringAt) { const q = this.ringAt; m4.compose(this.m, q.x, q.y + 0.04, q.z, 0, 0, 0, q.r, 1.2, q.r); this.marks.set(k++, this.m, q.near ? 1 : 0.45, q.near ? 0.5 : 0.75, q.near ? 0.85 : 1); this.ringAt = null; }
    this.marks.count = k; this.marks.visible = k > 0; this.cook.visible = i > 0;
    let w = 0; this.waves = this.waves.filter((q) => { if (!q.hit) return true; q.t += dt; const r = q.t * STOMP.speed; if (r > STOMP.r) return false; const y = this.ground(q.x, q.z); m4.compose(this.m, q.x, y + 0.05, q.z, 0, 0, 0, r, 14 * (1 - 0.5 * r / STOMP.r), r); if (w < 4) this.waveMesh.set(w++, this.m); for (let j = 0; j < 3; j++) { const a = R() * TAU, px = q.x + Math.cos(a) * r, pz = q.z + Math.sin(a) * r; g.effects.soft.add(px, this.ground(px, pz) + 0.2, pz, Math.cos(a) * 1.5, 1.2 + R(), Math.sin(a) * 1.5, 0.5, 0.2, [0.96, 0.98, 1], { grav: 4, drag: 1, grow: 0.8, a: 0.8 }); } return true; });
    this.waveMesh.count = w; this.waveMesh.visible = w > 0;
    const vx = this.wants('vixen') && Math.hypot(m.x + 92, m.z + 2) < 90; this.bush.visible = !!vx; if (this.shake) this.shake.t += dt;
    if (vx) { BUSHES.forEach(([x, z], j) => { const s = this.shake && this.shake.x === x && this.shake.t < 0.6 ? Math.sin(this.shake.t * 40) * 0.09 * (1 - this.shake.t / 0.6) : 0; m4.compose(this.m, x, this.ground(x, z) - 0.05, z, s, j * 1.3, s, 1, 1 - Math.abs(s), 1); this.bush.set(j, this.m); }); this.bush.count = BUSHES.length; }
    const q = this.quest(), up = !!q && !q.done && q.step === 2, S = this.scrapN; S.visible = up; if (up) { S.setPos(LOFT_SCRAP[0], BARN.y + LOFT_SCRAP[2] + 0.75 + Math.sin(this.t * 1.8) * 0.08, LOFT_SCRAP[1]); S.setRot(0.2, this.t * 1.1, 0); if (R() < dt * 8) g.effects.glow.add(LOFT_SCRAP[0] + (R() - 0.5) * 0.8, BARN.y + LOFT_SCRAP[2] + 0.2 + R(), LOFT_SCRAP[1] + (R() - 0.5) * 0.8, 0, 0.6, 0, 1, 0.09, STARC, { grav: 0, drag: 1 }); }
  }

  // ------------------------------------------------------------------ prompts, places, clean-up
  // ready for Pip to take you up? (when there's something to show him, that comes first)
  canFly() { const q = this.quest(); return this.pipHome() && ((!!q && !q.done && q.step === 1) || (this.has('pip_flies') && !(q && !q.done && q.step === 3))); }
  prompts(opts, m) {
    if (!this.on || this.flying()) return; const g = this.g, q = this.quest(), d = Math.hypot(m.x - PIP_SPOT[0], m.z - PIP_SPOT[1]);
    if (d < 3.8 && Math.abs(m.y - BARN.y) < 5 && this.canFly()) opts.push({ d: d * 0.5, label: 'Fly with Pip!', icon: 'star', act: () => g.ui.irisOut(() => g.send({ t: 'fly', a: 'join' })) });
    if (q && !q.done && q.step === 2) { const l = Math.hypot(m.x - LOFT_SCRAP[0], m.z - LOFT_SCRAP[1]); if (l < 2.6 && m.y > BARN.y + LOFT_SCRAP[2] - 0.6) opts.push({ d: l * 0.4, label: 'Pick up the paper scrap', icon: 'star', act: () => g.send({ t: 'fly', a: 'scrap' }) }); }
  }
  // where each one still out there is, for the quest helper and the map: { x, y, z, name }
  places() {
    if (!this.looking()) return [];
    const m = this.g.me.m;
    return DEER.filter((d) => !this.has(deerKey(d.id))).map((d) => { const G = this.games[d.id], play = !!G && Math.hypot(m.x - d.spot[0], m.z - d.spot[1]) < d.stay + 6, r = this.rigs[d.id], v = r && r.root.visible, y = d.id === 'prancer' ? PRANCER_Y : this.g.world.T.heightAt(...d.spot);
      // (Vixen's hiding: the helper only gives her away once you've been looking for a while)
      if (d.id === 'vixen' && G) { if (G.t < 16) return { id: d.id, play, name: 'Vixen, somewhere round here', x: d.spot[0], y: y + 3, z: d.spot[1] }; const b = BUSHES[G.at ?? 0]; return { id: d.id, name: 'Rustle, rustle...', x: b[0], y: this.ground(...b) + 2.6, z: b[1] }; }
      return { id: d.id, play, name: d.name, x: G && v ? r.x : d.spot[0], y: (G && v ? r.y : y) + 2.6 * (r ? r.size : 1), z: G && v ? r.z : d.spot[1] }; });
  }
  dispose() { for (const k in this.rigs) this.rigs[k].dispose(); for (const c of this.calves || []) c.r.dispose(); for (let i = 0; i < 8; i++) this.solid(i, false); if (this.leg) this.leg.dispose(); if (this.scopeN) this.g.scene.remove(this.scopeN.root); this.g.scene.remove(this.root); if (this.bar) this.g.ui.bossBar(null); }
}

