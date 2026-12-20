// Visual avatar: builds the rig nodes and animates them procedurally from gameplay state.
import { Node, Material } from '../engine/scene.js';
import { GB, EMIT, SURF, withQuality } from '../engine/geometry.js';
import { ANIM, FLAG } from '../../../shared/constants.js';
import { CHARACTERS } from '../../../shared/content/characters.js';
import { COSMETICS } from '../../../shared/content/items.js';
import { buildHat, buildScarf, buildPresent, cosmeticColor, buildPet } from '../assets/procedural/items.js';
import { buildNpcRig } from '../assets/procedural/characters.js';
import { C } from '../assets/palette.js';
import { clamp } from '../../../shared/math.js';
import { ZIP_HANG } from '../../../shared/world/zipline.js';

// Funny ice-block poses (the server picks one per freeze). Each sets the limbs and a small tip of the whole
// body; c is the character view, t the time. Arm x-rotation: 0 hanging, + back and up, PI straight up,
// - forward. armL is the character's right arm; for it, - z raises the arm out sideways (armR: + z).
const FREEZE_POSE = [
  // 0 "Whoa!": arms flung up, head back
  (c) => { c.armL.setRot(-0.3, 0, -2.4); c.armR.setRot(-0.3, 0, 2.4); c.head.setRot(-0.25, 0, 0); },
  // 1 frozen mid-throw: arm cocked back, the other pointing, back leg lifted
  (c) => { c.armL.setRot(2.6, 0, -0.35); c.armR.setRot(-1.4, 0, 0.25); c.body.setRot(-0.08, -0.45, 0); c.head.setRot(0, 0.35, 0); c.legL.setRot(-0.35, 0, 0); c.legR.setRot(0.6, 0, 0); },
  // 2 ballerina: arms in an arch overhead, one leg out to the side, a little tilt
  (c) => { c.armL.setRot(0, 0, -2.85); c.armR.setRot(0, 0, 2.85); c.legR.setRot(0, 0, 0.75); c.body.setRot(0, 0, 0.12); c.head.setRot(-0.1, 0, -0.2); c.tilt = [0, 0, -0.08]; },
  // 3 toppling backwards: arms windmilling forward, one foot kicked up
  (c) => { c.armL.setRot(-2.5, 0, -0.5); c.armR.setRot(-2.0, 0, 0.6); c.legL.setRot(-1.0, 0, 0); c.head.setRot(-0.4, 0, 0.1); c.tilt = [-0.22, 0, 0]; },
  // 4 mid-sneeze: leaning back, hands at the face
  (c) => { c.armL.setRot(-2.1, 0, 0.55); c.armR.setRot(-2.1, 0, -0.55); c.head.setRot(-0.55, 0, 0); c.body.setRot(-0.18, 0, 0); c.legL.setRot(0, 0, 0.06); c.legR.setRot(0, 0, -0.06); },
  // 5 oops, slipping sideways: arms flailing, a leg out
  (c) => { c.armL.setRot(0.3, 0, -1.0); c.armR.setRot(-0.2, 0, 2.6); c.legR.setRot(0, 0, 0.7); c.head.setRot(0.1, 0, -0.3); c.tilt = [0, 0, 0.2]; },
  // 6 shivery hug: arms wrapped round, hunched, knees together (and a tiny shiver inside the ice)
  (c, t) => { c.armL.setRot(-1.25, 0, 0.95); c.armR.setRot(-1.25, 0, -0.95); c.body.setRot(0.22, 0, Math.sin(t * 40) * 0.015); c.head.setRot(0.25, 0, 0); c.legL.setRot(0, 0, 0.08); c.legR.setRot(0, 0, -0.08); },
];
const easeBack = (x) => { const c1 = 1.9, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };

const shared = {};
// give plain (non-glowing) vertices a surface type for the character shader: felt hats, knitted scarves, snow
function surf(g, code) { const C = g.c; for (let i = 3; i < C.length; i += 4) if (C[i] < 0.05) C[i] = code; return g; }
const HARD_HATS = new Set(['hat_crown', 'hat_tiara', 'hat_hardhat', 'hat_champ', 'hat_propeller', 'hat_star', 'hat_antlers']);
function sharedGeo(assets, key, fn) { return assets.cached('cv:' + key, fn); }

// Characters get extra tessellation and almost no colour noise: smooth, rounded, toy-like.
export const CHAR_Q = { seg: 2, detail: 1, minR: 0.2, jit: 0 };
// Far away the same character is drawn from a lighter build (about a sixth of the triangles): same shapes
// and colours, fewer segments. Swapped by distance with a little hysteresis so it never flickers.
export const CHAR_LO = { seg: 0.75, detail: 0, cap: 1, minR: 0.2, jit: 0 };
const LOD_FAR = 21, LOD_NEAR = 17;
const PARTS = ['legL', 'legR', 'body', 'head', 'armL', 'armR'];

export class CharacterView {
  constructor(game, info, opts = {}) { withQuality(CHAR_Q, () => this.init(game, info, opts)); }
  init(game, info, opts) {
    this.game = game;
    const assets = game.assets;
    this.info = info;
    this.char = info.char;
    this.root = new Node();
    const palIdx = (info.cos && info.cos.palette) | 0;
    const rig = opts.npc ? buildNpcRig(opts.npc.model, opts.npc.look) : assets.rig(info.char, palIdx, {});
    this.rig = rig;
    // the character shader: soft film-like light, surface types from the model (glossy eyes, felt, skin...)
    this.mat = new Material({ toon: 0, rim: 1, spec: 0.12, ...(rig.mat || {}), char: 1 });
    this.style = rig.style || {};
    const key = opts.npc ? 'npc:' + opts.npc.model + opts.npc.look : info.char + ':' + palIdx + (rig.external ? ':ext' : '');
    // baked soft shading in the creases, then smooth normals (GLB parts arrive already shaded)
    const finish = (g) => (rig.external ? g : g.bakeAO(rig.ao || {})).smoothNormals(72);
    const mk = (part) => new Node(assets.cached(key + ':' + part, () => finish(rig.parts[part])), this.mat);
    // level of detail: the light build is made the first time this character is seen from far away
    this.lod = 0; this.hiGeo = {};
    this.loBuild = rig.external ? null : (part) => assets.cached(key + ':lo:' + part, () => withQuality(CHAR_LO, () => {
      const lr = this.loRig || (this.loRig = opts.npc ? buildNpcRig(opts.npc.model, opts.npc.look) : assets.rig(info.char, palIdx, {}));
      return finish(lr.parts[part]);
    }));
    this.legL = mk('legL'); this.legR = mk('legR'); this.body = mk('body'); this.head = mk('head'); this.armL = mk('armL'); this.armR = mk('armR');
    for (const pt of PARTS) this.hiGeo[pt] = this[pt].geo;
    const P = rig.pivots;
    this.base = {};
    for (const k of ['legL', 'legR', 'body', 'head', 'armL', 'armR']) { this[k].setPos(...P[k]); this.base[k] = [...P[k]]; }
    this.root.add(this.legL, this.legR, this.body);
    this.body.add(this.head, this.armL, this.armR);
    const chibi = opts.npc ? 1.1 : info.char === 'imp' ? 1.05 : 1.16;
    this.head.setScale(chibi);
    // The throwing hand. The rig's arms are named by screen side when seen from behind: armL is the
    // character's own RIGHT arm (it sits at -x, which is screen-right). Hand +1 = right (the usual: nearest
    // the crosshair with the camera over the right shoulder), -1 = left.
    this.hand = new Node(); this.hand.setPos(...rig.hand); this.armL.add(this.hand); this.handSide = 1;
    this.leanK = 0; this.blockK = 0;
    this.hatNode = new Node(); this.hatNode.setPos(0, rig.hatY, 0); this.head.add(this.hatNode);
    this.scarfNode = new Node(); this.scarfNode.setPos(0, rig.scarfY, 0); this.body.add(this.scarfNode);
    // bouncy bits (ears, tails, scarf ends) on little springs
    this.jig = [];
    (rig.extras || []).forEach((x, i) => {
      const n = new Node(assets.cached(key + ':x' + i, () => { const g = new GB(); x.build(g); return finish(g); }), this.mat);
      n.setPos(...x.pivot); this[x.part].add(n);
      this.jig.push({ n, x, a: 0, v: 0, i });
    });
    this.hatJig = null;
    this.lastYaw = null; this.lastVy = 0;
    this.setCosmetics(opts.npc ? { hat: rig.npcHat } : info.chief ? { hat: 'hat_crown' } : info.cos || {}, info.team);
    // effects nodes
    this.ice = new Node(sharedGeo(assets, 'iceblock', () => { const g = new GB(); g.box(0, -0.05, 0, 1.15, 1, 1.0, C.iceLight, { jitter: 0.04, top: '#ffffff' }); g.box(0.42, 0.65, 0.51, 0.08, 0.3, 0.02, C.white, { e: EMIT.GLOW, jitter: 0 }); return g; }), game.mats.iceBlock);
    this.ice.visible = false; this.ice.setScale(1, rig.height + 0.25, 1); this.root.add(this.ice);
    this.iceMat = game.mats.iceBlock.clone(); this.ice.mat = this.iceMat; this.iceH = rig.height + 0.25;
    // cracks spread through the ice as the frozen player wiggles (or the wait runs out)
    this.cracks = [0, 1].map((lvl) => {
      const n = new Node(sharedGeo(assets, 'icecrack' + lvl, () => {
        const g = new GB(), col = '#eaf8ff';
        const lines = lvl ? [[0.25, 0.7, 0.9], [-0.3, 0.35, -1.1], [0.05, 0.15, 0.3], [-0.15, 0.85, 2.2]] : [[-0.2, 0.55, 0.6], [0.28, 0.3, -0.8]];
        for (const s of [-1, 1]) for (const [x, y, a] of lines) {
          g.pushT(x, y, s * 0.505, 0, 0, a).box(0, 0, 0, 0.035, 0.32, 0.015, col, { e: EMIT.GLOW, jitter: 0 }).pop();
          g.pushT(s * 0.58, y * 0.9, x * 0.8, Math.PI / 2, 0, a + 0.4).box(0, 0, 0, 0.035, 0.28, 0.015, col, { e: EMIT.GLOW, jitter: 0 }).pop();
        }
        return g;
      }), game.mats.flat);
      n.visible = false; this.ice.add(n); return n;
    });
    this.pose = 0; this.iceT = 9; this.wasFrozen = false; this.crackK = 0; this.thawK = 0; this.idleWobT = 1 + Math.random() * 2; this.tilt = null; this.throwPow = 0;
    this.shield = new Node(sharedGeo(assets, 'shield', () => { const g = new GB(); g.sphere(0, 0, 0, 1, '#ffe6f2', { detail: 1, smooth: true }); return g; }), game.mats.shield);
    this.shield.visible = false; this.shield.setPos(0, rig.height * 0.5, 0); this.shield.setScale(rig.height * 0.6); this.root.add(this.shield);
    this.snowBits = [];
    const blob = sharedGeo(assets, 'snowblob2', () => { const g = new GB(); g.sphere(0, 0, 0, 0.13, C.snow, { detail: 1, noise: 0.2, smooth: true, jitter: 0 }); return surf(g, SURF.SNOW); });
    const spots = [[this.body, 0.12, 0.25, 0.22], [this.body, -0.16, 0.1, 0.2], [this.head, 0.1, rig.hatY * 0.7, 0.12], [this.body, 0, 0.4, -0.2], [this.armL, 0, -0.25, 0.05], [this.armR, 0, -0.2, 0.06], [this.head, -0.12, rig.hatY * 0.5, 0.1]];
    for (const [parent, x, y, z] of spots) { const n = new Node(blob, this.mat); n.setPos(x, y, z); n.visible = false; parent.add(n); this.snowBits.push(n); }
    this.ring = null;
    if (info.team && info.team !== 'explorers' && info.team !== 'imps') {
      const col = info.team === 'peppermint' ? '#ff4d6d' : '#3d9bff';
      this.ring = new Node(sharedGeo(assets, 'ring:' + info.team, () => { const g = new GB(); g.torus(0, 0.04, 0, 0.55, 0.05, 20, 3, col, { e: EMIT.GLOW }); return g; }), game.mats.flat);
      this.root.add(this.ring);
    }
    this.carry = null;
    this.sled = null;
    this.launcherId = null;
    this.phase = Math.random() * 6; this.t = Math.random() * 10;
    this.throwT = 9; this.charge = 0; this.hitT = 0; this.emote = null; this.emoteT = 0; this.landT = 0;
    this.lastStep = 0;
    this.height = rig.height + 0.1;
    // the Imp Chief is a giant imp
    if (info.chief) { this.root.setScale(1.65); this.height *= 1.65; }
  }

  setCosmetics(cos, team) { withQuality(CHAR_Q, () => this.applyCosmetics(cos || {}, team)); }
  applyCosmetics(cos, team) {
    const assets = this.game.assets, rig = this.rig;
    for (const c of [...this.hatNode.children]) this.hatNode.remove(c);
    for (const c of [...this.scarfNode.children]) this.scarfNode.remove(c);
    const hat = cos.hat && cos.hat !== 'hat_default' ? cos.hat : null;
    const pal = rig.npcPal || (CHARACTERS[this.char] || CHARACTERS.jingle).palettes[(cos.palette | 0)] || {};
    if (hat) this.hatNode.add(new Node(assets.cached('hat:' + hat + ':' + rig.hatR.toFixed(2), () => { const g = new GB(); buildHat(g, hat, rig.hatR, pal); if (!HARD_HATS.has(hat)) surf(g, SURF.FABRIC); return g.smoothNormals(70); }), this.mat));
    else if (rig.defaultHat) {
      const dk = 'dhat:' + this.char + ':' + (cos.palette | 0) + (rig.npcPal ? 'npc' : '');
      this.hatNode.add(new Node(assets.cached(dk, () => { const g = new GB(); rig.defaultHat(g); return g.bakeAO({ grad: 0 }).smoothNormals(70); }), this.mat));
      if (rig.hatExtra) {
        const x = rig.hatExtra, n = new Node(assets.cached(dk + ':tip', () => { const g = new GB(); x.build(g); return g.smoothNormals(70); }), this.mat);
        n.setPos(...x.pivot); this.hatNode.add(n);
        this.hatJig = { n, x: { stiff: 35, ...x }, a: 0, v: 0, i: 7 };
      }
    }
    if (!(rig.defaultHat && !hat && rig.hatExtra)) this.hatJig = null;
    let scarf = cos.scarf;
    if (team === 'peppermint') scarf = '#ff4d6d'; else if (team === 'frost') scarf = '#3d9bff';
    const col = scarf && scarf.startsWith('#') ? scarf : scarf ? cosmeticColor(scarf) : rig.scarfAlways ? (pal.trim || C.red) : null;
    const stripe = team !== 'peppermint' && team !== 'frost' && scarf && COSMETICS[scarf] ? COSMETICS[scarf].stripe : null;
    if (col) this.scarfNode.add(new Node(assets.cached('scarf:' + col + (stripe || '') + rig.scarfR.toFixed(2), () => { const g = new GB(); buildScarf(g, rig.scarfR, col, stripe); return surf(g, SURF.FABRIC).smoothNormals(70); }), this.mat));
  }

  setLauncher(id) {
    if (this.launcherId === id) return;
    this.launcherId = id;
    for (const c of [...this.hand.children]) this.hand.remove(c);
    if (id) this.hand.add(new Node(this.game.assets.launcher(id), this.mat));
  }

  setCarrying(team) {
    if (!!this.carry === !!team) return;
    if (team) {
      this.carry = new Node(this.game.assets.cached('bigpresent:' + team, () => { const g = new GB(); g.pushT(0, 0, 0, 0, 0, 0, 1.3); buildPresent(g, team === 'peppermint' ? 'santa' : 'rare'); g.pop(); return g; }), this.mat);
      this.carry.setPos(0, this.height + 0.25, 0); this.root.add(this.carry);
    } else { this.root.remove(this.carry); this.carry = null; }
  }

  setSled(on) {
    if (!!this.sled === on) return;
    if (on) {
      this.sled = new Node(this.game.assets.cached('sled', () => {
        const g = new GB();
        g.box(0, 0.12, 0, 0.75, 0.08, 1.5, '#d84a5a');
        for (const s of [-1, 1]) { g.box(s * 0.36, 0.12, 0, 0.06, 0.16, 1.5, '#d84a5a'); g.box(s * 0.3, 0, 0, 0.05, 0.05, 1.6, C.gold); g.pushT(s * 0.3, 0.12, 0.8, 0, Math.PI / 2).torus(0, 0, 0, 0.12, 0.025, 6, 3, C.gold, { arc: Math.PI, a0: -Math.PI / 2 }).pop(); }
        return g;
      }), this.game.mats.flat);
      this.root.add(this.sled);
    } else { this.root.remove(this.sled); this.sled = null; }
  }

  throwArm(side = this.handSide) { return side < 0 ? this.armR : this.armL; }
  setHand(side) {
    side = side < 0 ? -1 : 1;
    if (side === this.handSide) return;
    this.handSide = side; this.throwArm(side).add(this.hand);
  }
  onThrow(side, power = 0) { if (side) this.setHand(side); this.throwT = 0; this.throwFrom = this.throwArm().rot[0]; this.cockT = undefined; this.throwPow = clamp(+power || 0, 0, 1); }
  windUp() { this.cockT = 0; }
  wiggle() { this.wigT = 0.22; }
  setFreezePose(ps) { this.pose = ((ps | 0) % FREEZE_POSE.length + FREEZE_POSE.length) % FREEZE_POSE.length; }
  flip() { this.flipT = 0; }
  onHit() { this.hitT = 0.18; }
  playEmote(e) { this.emote = e; this.emoteT = 0; }

  // s: {x,y,z,yaw,pitch,speed,vy,grounded,anim,flags,warmth (0..1),charge}
  setLod(lo) {
    if (this.lod === lo || !this.loBuild) return;
    this.lod = lo;
    if (lo) this.loRig = null;
    for (const pt of PARTS) this[pt].geo = lo ? this.loBuild(pt) : this.hiGeo[pt];
    this.loRig = null;
  }
  update(dt, s) {
    this.t += dt; this.throwT += dt; this.emoteT += dt;
    const t = this.t, r = this.root;
    const cam = this.game.cam;
    if (cam && this.loBuild) {
      const d = Math.hypot(cam.pos[0] - s.x, cam.pos[1] - s.y, cam.pos[2] - s.z) / (this.root.scale[0] || 1);
      if (!this.lod && d > LOD_FAR) this.setLod(1); else if (this.lod && d < LOD_NEAR) this.setLod(0);
    }
    r.setPos(s.x, s.y, s.z);
    r.rot[0] = 0; r.rot[2] = 0; r.rot[1] = s.yaw; r.dirty = true;
    const sp = s.speed || 0;
    const walk = clamp(sp / 6, 0, 1.4);
    const frozen = s.anim === ANIM.frozen;
    this.phase += dt * (2.2 + sp * 1.25) * (this.style.hop ? 0.8 : 1);
    const ph = this.phase;
    // reset pose
    const B = this.base;
    this.legL.setPos(...B.legL); this.legR.setPos(...B.legR); this.body.setPos(...B.body); this.head.setPos(...B.head);
    this.legL.setRot(0, 0, 0); this.legR.setRot(0, 0, 0); this.body.setRot(0, 0, 0); this.head.setRot(0, 0, 0); this.armL.setRot(0, 0, 0.12); this.armR.setRot(0, 0, -0.12);
    this.body.setScale(1, 1, 1);
    if (this.emote !== null && (sp > 1.2 || !s.grounded || frozen || this.emoteT > (this.emote === 2 ? 4 : this.emote === 6 ? 1.1 : 2.6))) this.emote = null;

    if (frozen && !this.wasFrozen) { this.iceT = 0; this.idleWobT = 1.2 + Math.random(); }
    this.wasFrozen = frozen;
    let iceSq = 1, iceSy = 1;
    if (frozen) {
      this.tilt = null;
      FREEZE_POSE[this.pose](this, t);
      if (this.tilt) { r.rot[0] += this.tilt[0]; r.rot[2] += this.tilt[2]; }
      // the ice block pops into place with a squash and a little overshoot
      this.iceT += dt;
      if (this.iceT < 0.32) { const k = easeBack(Math.min(1, this.iceT / 0.32)); iceSq = 0.3 + 0.7 * k; iceSy = 0.15 + 0.85 * k; }
      // every so often a frozen player struggles a little all by themselves
      this.idleWobT -= dt;
      if (this.idleWobT <= 0) { this.idleWobT = 1.4 + Math.random() * 1.6; if (!(this.wigT > 0)) this.wigT = 0.16; }
      if (this.wigT > 0) {
        this.wigT -= dt;
        const k = this.wigT / 0.22, w = Math.sin(t * 55) * k;
        r.rot[2] += w * 0.1; r.pos[0] += Math.cos(s.yaw) * w * 0.06; r.pos[2] -= Math.sin(s.yaw) * w * 0.06;
        r.pos[1] += Math.abs(Math.sin(t * 27)) * 0.06 * k;
        this.body.setRot(this.body.rot[0], this.body.rot[1] + w * 0.25, this.body.rot[2]);
        iceSq *= 1 + 0.07 * k * Math.sin(t * 50); iceSy *= 1 - 0.05 * k * Math.sin(t * 50);
      }
      // a thaw in progress: the ice glows warm and melts down a little
      const melt = 1 - 0.14 * this.thawK;
      this.ice.setScale(1.08 * iceSq * melt, this.iceH * iceSy * (0.92 + 0.08 * melt), 1.08 * iceSq * melt);
      const tk = this.thawK, pulse = tk > 0.02 ? 0.85 + 0.15 * Math.sin(t * 8) : 1;
      this.iceMat.tint = [1 + 0.6 * tk, 1 + 0.1 * tk, 1 - 0.45 * tk];
      this.iceMat.emissive = [1.0 * tk * pulse, 0.45 * tk * pulse, 0.04 * tk];
      this.iceMat.alpha = 0.55 - 0.2 * tk;
      this.cracks[0].visible = this.crackK > 0.35; this.cracks[1].visible = this.crackK > 0.7;
    } else if (this.emote !== null) {
      this.animEmote(this.emote, this.emoteT);
    } else if (s.anim === ANIM.zip) {
      // hanging from the zipline trolley: both hands up on the handle, legs swinging a little with the wind,
      // the whole body swaying under the cable
      const sw = Math.sin(t * 2.3), sp2 = clamp(sp / 14, 0, 1);
      this.armL.setRot(-2.95, 0, -0.12); this.armR.setRot(-2.95, 0, 0.12);
      this.legL.setRot(-0.45 - 0.25 * sp2 + sw * 0.12, 0, 0.08); this.legR.setRot(-0.3 - 0.25 * sp2 - sw * 0.12, 0, -0.08);
      this.body.setRot(-0.1 - 0.12 * sp2, 0, 0); this.head.setRot(0.15, 0, 0);
      r.rot[0] = -0.12 * sp2; r.rot[2] = sw * 0.05;
    } else if (s.anim === ANIM.sled) {
      // sitting up at an easy pace; at speed you tuck down over the front, hold on to the sides and lean into turns
      const tk = clamp((sp - 7) / 12, 0, 1), e = tk * tk * (3 - 2 * tk);
      let yr = 0;
      if (this.sledYaw !== undefined && dt > 0) { let d = s.yaw - this.sledYaw; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; yr = d / dt; }
      this.sledYaw = s.yaw;
      this.sledLean = (this.sledLean || 0) + (clamp(yr * 0.09 * Math.min(1, sp / 12), -0.3, 0.3) - (this.sledLean || 0)) * Math.min(1, dt * 6);
      this.legL.setRot(-1.45, 0, 0.1); this.legR.setRot(-1.45, 0, -0.1);
      this.body.setPos(B.body[0], B.body[1] - 0.25 - 0.06 * e, B.body[2] - 0.1 + 0.08 * e); this.body.setRot(-0.15 + 0.5 * e, 0, -this.sledLean * 0.5);
      this.head.setRot(-0.38 * e, 0, this.sledLean * 0.3);
      this.armL.setRot(-1.1 + 0.55 * e, 0, -0.2 - 0.35 * e); this.armR.setRot(-1.1 + 0.55 * e, 0, 0.2 + 0.35 * e);
      r.rot[2] -= this.sledLean;
      r.pos[1] += 0.2;
    } else if (s.anim === ANIM.roll) {
      // dodge roll: tuck and tumble around the middle of the body, in the direction of travel
      if (this.lastAnim !== ANIM.roll) this.rollT = 0;
      this.rollT += dt;
      const a = Math.min(1, this.rollT / 0.42), th = (a * a * (3 - 2 * a)) * Math.PI * 2, hh = this.height * 0.42;
      const cy = Math.cos(s.yaw), sy = Math.sin(s.yaw);
      const fwd = (s.vx || 0) * sy + (s.vz || 0) * cy, lat = (s.vx || 0) * cy - (s.vz || 0) * sy;
      const c = Math.cos(th), sn = Math.sin(th);
      if (Math.abs(lat) > Math.abs(fwd)) {
        const ph2 = lat > 0 ? -th : th, s2 = Math.sin(ph2);
        r.rot[2] = ph2; r.pos[1] += hh * (1 - c); r.pos[0] += cy * hh * s2; r.pos[2] -= sy * hh * s2;
      } else {
        const ph2 = fwd >= 0 ? th : -th, s2 = Math.sin(ph2);
        r.rot[0] = ph2; r.pos[1] += hh * (1 - c); r.pos[0] -= sy * hh * s2; r.pos[2] -= cy * hh * s2;
      }
      const tuck = Math.sin(a * Math.PI);
      this.body.setScale(1 - tuck * 0.08, 1 - tuck * 0.12, 1 - tuck * 0.08);
      this.legL.setRot(-1.5 * tuck, 0, 0); this.legR.setRot(-1.5 * tuck, 0, 0);
      this.armL.setRot(-1.4 * tuck, 0, -0.3); this.armR.setRot(-1.4 * tuck, 0, 0.3);
      this.head.setRot(0.5 * tuck, 0, 0);
    } else if (s.anim === ANIM.slide) {
      const wob = Math.sin(t * 22) * 0.05;
      if (this.char === 'waddles' || this.char === 'imp') { r.rot[0] = 1.35; r.pos[1] += 0.3; r.rot[2] = wob; this.armL.setRot(0, 0, -1.2 + wob * 4); this.armR.setRot(0, 0, 1.2 - wob * 4); this.legL.setRot(0.4, 0, 0); this.legR.setRot(0.4, 0, 0); }
      else {
        // feet-first baseball slide: lean way back, front leg out, arms up for balance
        this.body.setRot(-0.85, 0, wob); this.head.setRot(0.55, 0, 0);
        this.legL.setRot(-1.45, 0, 0.05); this.legR.setRot(-0.55, 0, -0.1);
        this.armL.setRot(0.6, 0, -1.9 + wob * 3); this.armR.setRot(0.6, 0, 1.9 - wob * 3);
        r.pos[1] -= 0.3;
      }
    } else if (!s.grounded) {
      this.legL.setRot(-0.6, 0, 0); this.legR.setRot(0.35, 0, 0);
      this.armL.setRot(-0.4, 0, -0.9); this.armR.setRot(-0.4, 0, 0.9);
      if (s.vy > 0) this.body.setScale(0.96, 1.05, 0.96);
      // double-jump front flip, spinning around the middle of the body
      if (this.flipT !== undefined && this.flipT < 0.42) {
        this.flipT += dt;
        const a = Math.min(1, this.flipT / 0.42), th = (1 - Math.pow(1 - a, 2)) * Math.PI * 2, hh = this.height * 0.5;
        r.rot[0] = th;
        const c = Math.cos(th), sn = Math.sin(th);
        r.pos[1] += hh * (1 - c); r.pos[0] -= Math.sin(s.yaw) * hh * sn; r.pos[2] -= Math.cos(s.yaw) * hh * sn;
        this.legL.setRot(-1.3, 0, 0); this.legR.setRot(-1.3, 0, 0); this.armL.setRot(-1.2, 0, -0.4); this.armR.setRot(-1.2, 0, 0.4);
      }
    } else if (s.anim === ANIM.skate) {
      const st = Math.sin(ph * 0.55);
      this.legL.setRot(-0.15, 0, -Math.max(0, st) * 0.55); this.legR.setRot(-0.15, 0, Math.max(0, -st) * 0.55);
      r.rot[2] = st * 0.12; this.body.setRot(0.25, 0, 0);
      this.armL.setRot(st * 0.6, 0, -0.5); this.armR.setRot(-st * 0.6, 0, 0.5);
    } else if (s.anim === ANIM.scoop) {
      this.body.setRot(0.7, 0, 0); this.armL.setRot(-1.3 + Math.sin(t * 9) * 0.3, 0, -0.2); this.armR.setRot(-1.3 - Math.sin(t * 9) * 0.3, 0, 0.2);
      this.legL.setRot(-0.5, 0, 0); this.legR.setRot(-0.5, 0, 0); r.pos[1] -= 0.08;
    } else if (walk > 0.05) {
      const sw = Math.sin(ph);
      if (this.style.hop) {
        const hop = Math.abs(Math.sin(ph * 0.9)) * 0.16 * Math.min(1, walk);
        this.body.pos[1] += hop; this.legL.pos[1] += hop; this.legR.pos[1] += hop;
        this.body.setRot(0.08 * walk, 0, sw * 0.05);
      } else {
        const amp = this.style.waddle ? 0.35 : 0.75;
        this.legL.setRot(-sw * amp * walk, 0, 0); this.legR.setRot(sw * amp * walk, 0, 0);
        this.body.pos[1] += Math.abs(Math.cos(ph)) * 0.05 * walk;
        this.body.setRot(0.06 * walk, 0, 0);
      }
      if (this.style.waddle) r.rot[2] = sw * 0.16 * Math.min(1, walk);
      this.armL.setRot(sw * 0.6 * walk, 0, -0.18); this.armR.setRot(-sw * 0.6 * walk, 0, 0.18);
    } else {
      const br = Math.sin(t * 2.1) * 0.015;
      this.body.setScale(1 + br * 0.4, 1 + br, 1 + br * 0.4);
      this.head.setRot(Math.sin(t * 0.7) * 0.05, Math.sin(t * 0.43) * 0.35, 0);
      this.armL.setRot(Math.sin(t * 2.1) * 0.04, 0, -0.14); this.armR.setRot(-Math.sin(t * 2.1) * 0.04, 0, 0.14);
    }

    // crouch: knees bent, body low and leaning in, arms tucked; blends in and out smoothly
    const wantC = !frozen && !!s.crouch && s.grounded && this.emote === null && (s.anim === ANIM.idle || s.anim === ANIM.walk || s.anim === ANIM.run || s.anim === ANIM.skate);
    this.crouchK = (this.crouchK || 0) + ((wantC ? 1 : 0) - (this.crouchK || 0)) * Math.min(1, dt * 14);
    const ck = this.crouchK;
    if (ck > 0.01) {
      // legs have no knees, so "bent knees" = shorter legs (the body drops to keep the feet on the snow),
      // a staggered stance, the torso squashed a little and leaning in, head up to keep looking ahead
      const hip = B.legL[1], sw = walk > 0.05 ? Math.sin(ph) * 0.3 * Math.min(1, walk * 1.6) : 0, mix = (a, b) => a * (1 - ck) + b * ck;
      const legK = 1 - 0.42 * ck, squash = 1 - ck * clamp(0.24 - 0.2 * hip, 0.1, 0.22);
      r.pos[1] -= hip * 0.42 * ck;
      this.legL.setScale(1 + 0.08 * ck, legK, 1 + 0.08 * ck); this.legR.setScale(1 + 0.08 * ck, legK, 1 + 0.08 * ck);
      this.legL.setRot(mix(this.legL.rot[0], -0.38 + sw), 0, this.legL.rot[2] - 0.14 * ck);
      this.legR.setRot(mix(this.legR.rot[0], 0.22 - sw), 0, this.legR.rot[2] + 0.14 * ck);
      this.body.setRot(this.body.rot[0] + 0.36 * ck, this.body.rot[1], this.body.rot[2]);
      this.body.setScale(this.body.scale[0] * (1 + 0.05 * ck), this.body.scale[1] * squash, this.body.scale[2] * (1 + 0.05 * ck));
      this.head.setRot(this.head.rot[0] - 0.3 * ck, this.head.rot[1], this.head.rot[2]);
      this.armL.setRot(mix(this.armL.rot[0], -0.6 + sw * 0.5), 0, mix(this.armL.rot[2], -0.4));
      this.armR.setRot(mix(this.armR.rot[0], -0.6 - sw * 0.5), 0, mix(this.armR.rot[2], 0.4));
    } else { this.legL.setScale(1, 1, 1); this.legR.setScale(1, 1, 1); }

    // remote players: the hand they're using follows their shoulder side (unless mid-throw)
    if (s.side && this.throwT > 0.45 && !(s.charge > 0)) this.setHand(s.side);
    // aiming / throwing overlays on the throwing arm (T), mirrored for the left hand: k = +1 when the
    // thrower is armR (+x side), -1 for armL; outward arm swing (z) and body twist (y) flip with it
    const T = this.throwArm(), O = T === this.armR ? this.armL : this.armR, k = T === this.armR ? 1 : -1;
    const blocking = !!s.block && !frozen;
    if (!frozen && !blocking && this.emote === null && s.anim !== ANIM.sled && s.anim !== ANIM.zip) {
      const holding = this.launcherId && this.launcherId !== 'snowball' && this.launcherId !== 'golden';
      const ch = s.charge || 0;
      if (holding && this.throwT < 0.28) {
        const q = this.throwT / 0.28;
        T.setRot(-1.5 - (s.pitch || 0) + (1 - q) * 0.5, 0, 0.15 * k);
        this.body.setRot(this.body.rot[0] + (1 - q) * 0.15, (1 - q) * -0.3 * k, 0);
      } else if (!holding && this.throwT < 0.4) {
        // overhand throw: cock the ball up behind the head, whip it over the top, follow through
        // (arm x-rotation: 0 = hanging down, + swings back and up, PI = straight up, ~5 = forward and down)
        const q = this.throwT / 0.4, from = Math.max(0, this.throwFrom || 0);
        const ease = (x) => x * x * (3 - 2 * x);
        let th, tw, lean, lead;
        if (q < 0.25 && from < 2.3) { const a = ease(q / 0.25); th = from + (2.7 - from) * a; tw = -0.5 * a; lean = -0.1 * a; lead = a; }
        else if (q < 0.55) { const a = ease(Math.max(0, (q - (from < 2.3 ? 0.25 : 0)) / (from < 2.3 ? 0.3 : 0.55))); th = 2.7 + 2.5 * a; tw = -0.5 + 0.85 * a; lean = -0.1 + 0.35 * a; lead = 1 - a; }
        else { const a = ease((q - 0.55) / 0.45); th = 5.2 + (Math.PI * 2 - 5.2) * a; tw = 0.35 * (1 - a); lean = 0.25 * (1 - a); lead = 0; }
        // a fully packed throw is a big one: more twist, more lean, and a little hop forward off the back foot
        const pw = 1 + this.throwPow * 0.7;
        T.setRot(th, 0, 0.35 * k);
        O.setRot(-1.3 * lead, 0, -0.25 * k);
        this.body.setRot(this.body.rot[0] + lean * pw, tw * k * pw, 0);
        if (this.throwPow > 0.9) { const hop = Math.sin(Math.min(1, q / 0.8) * Math.PI); r.pos[1] += hop * 0.1; r.pos[0] += Math.sin(s.yaw) * hop * 0.12; r.pos[2] += Math.cos(s.yaw) * hop * 0.12; this.legR.setRot(this.legR.rot[0] + hop * 0.5, 0, this.legR.rot[2]); }
      } else if (!holding && this.cockT !== undefined && this.cockT < 0.15) {
        // quick cock before a tap throw
        this.cockT += dt; const a = Math.min(1, this.cockT / 0.08);
        T.setRot(2.7 * a, 0, 0.4 * a * k); O.setRot(-1.2 * a, 0, -0.2 * k); this.body.setRot(this.body.rot[0] - 0.1 * a, -0.45 * a * k, 0);
      } else if (ch > 0) {
        if (holding) { T.setRot(-1.45 - (s.pitch || 0), 0, 0.1 * k); if (ch > 0.95) T.setRot(T.rot[0] + Math.sin(t * 40) * 0.02, 0, T.rot[2]); }
        else {
          // wind-up: ball up behind the head, other arm points at the target, body turns away
          const c = Math.min(1, ch * 1.6);
          T.setRot(0.9 + c * 1.95, 0, 0.32 * k); O.setRot(-1.3 * c, 0, -0.2 * k);
          this.body.setRot(this.body.rot[0] - 0.12 * c, -0.5 * c * k, 0); this.head.setRot(0, 0.4 * c * k, 0);
        }
      } else if (holding && s.aiming) T.setRot(-1.3 - (s.pitch || 0) * 0.8, 0, 0.1 * k);
    }
    // blocking: both mittens up in front of the face, a little hunched; blends in and out
    this.blockK += ((blocking ? 1 : 0) - this.blockK) * Math.min(1, dt * 16);
    if (this.blockK > 0.01) {
      const b = this.blockK, mix = (x, y) => x * (1 - b) + y * b;
      this.armL.setRot(mix(this.armL.rot[0], -2.05), 0, mix(this.armL.rot[2], 0.62));
      this.armR.setRot(mix(this.armR.rot[0], -2.05), 0, mix(this.armR.rot[2], -0.62));
      this.body.setRot(this.body.rot[0] + 0.12 * b, this.body.rot[1] * (1 - b), this.body.rot[2]);
      this.head.setRot(this.head.rot[0] + 0.2 * b, this.head.rot[1] * (1 - b), this.head.rot[2]);
    }
    // leaning out round cover toward the throwing side: body tilts, and shifts a little that way
    // s.lean: 0..1 for you (eases in and out), 0 or 1 for other players (from their flags)
    this.leanK += (Math.min(1, Math.max(0, +s.lean || 0)) - this.leanK) * Math.min(1, dt * 9);
    if (this.leanK < (s.lean > 0 ? 0.01 : 0.05)) this.leanK = 0; // settle all the way upright
    if (this.leanK > 0 && !frozen) {
      const L = this.leanK * (this.handSide || 1), yw = s.yaw;
      r.pos[0] += -Math.cos(yw) * 0.34 * L; r.pos[2] += Math.sin(yw) * 0.34 * L;
      this.body.setRot(this.body.rot[0], this.body.rot[1], this.body.rot[2] + 0.3 * L);
      this.head.setRot(this.head.rot[0], this.head.rot[1], this.head.rot[2] - 0.18 * L);
    }
    // the snowball in your hand gets bigger and tighter as you pack it (and trembles when it's fully packed)
    const held = this.hand.children[0];
    if (held) {
      const hs = this.launcherId === 'snowball' || this.launcherId === 'golden' ? 1 + Math.min(1, s.charge || 0) * 0.55 + (s.charge > 0.95 ? Math.sin(t * 38) * 0.04 : 0) : 1;
      if (Math.abs(held.scale[0] - hs) > 0.001) held.setScale(hs);
    }
    // shiver when cold
    if (!frozen && s.warmth < 0.33) r.pos[0] += Math.sin(t * 70) * 0.012 * (1 - s.warmth * 2);
    // hit squash
    if (this.hitT > 0) { this.hitT -= dt; const k = this.hitT / 0.18; this.body.setScale(1 + k * 0.08, 1 - k * 0.1, 1 + k * 0.08); }
    if (s.grounded) this.flipT = undefined;
    // springy bits: driven by steps, turning and jumping/landing; they overshoot and settle
    if (this.jig.length || this.hatJig) {
      const turn = this.lastYaw === null ? 0 : Math.atan2(Math.sin(s.yaw - this.lastYaw), Math.cos(s.yaw - this.lastYaw)) / Math.max(dt, 1e-3);
      const vy = s.vy || 0, jolt = clamp((vy - this.lastVy) * 0.04, -0.6, 0.6);
      this.lastYaw = s.yaw; this.lastVy = vy;
      const step = (j) => {
        const x = j.x, k = x.stiff || 40, amp = x.amp || 0.5;
        const drive = frozen ? 0 : amp * (0.45 * walk * Math.sin(ph * 2 + j.i) + clamp(-vy * 0.06, -0.5, 0.5) + clamp(turn * 0.05, -0.5, 0.5) * (x.axis === 'z' ? 1 : 0.3));
        j.v += ((drive - j.a) * k - j.v * Math.sqrt(k) * 0.55) * Math.min(dt, 0.05) + (frozen ? 0 : jolt * amp);
        j.a += j.v * Math.min(dt, 0.05); j.a = clamp(j.a, -1.2, 1.2);
        const rest = x.rest || 0, a = frozen ? 0 : j.a;
        if (x.axis === 'z') j.n.setRot(0, 0, rest + a); else j.n.setRot(a, 0, rest);
      };
      for (const j of this.jig) step(j);
      if (this.hatJig) step(this.hatJig);
    }
    this.lastAnim = s.anim;
    this.mat.tint = frozen ? [0.62 + 0.3 * this.thawK, 0.82 + 0.08 * this.thawK, 1.15 - 0.15 * this.thawK] : this.hitT > 0 ? [1.5, 1.5, 1.5] : (s.flags & FLAG.slowed) ? [1.1, 0.95, 1.05] : [1, 1, 1];
    // a counter ready to go (after a perfect dodge or block): a cool blue shimmer
    const cg = s.counter ? 0.1 + 0.08 * Math.sin(t * 9) : 0;
    this.mat.emissive = (s.flags & FLAG.frenzy) ? [0.12, 0.08, 0.0] : cg ? [cg * 0.3, cg * 0.75, cg * 1.2] : [0, 0, 0];
    this.ice.visible = frozen;
    this.shield.visible = !!(s.flags & FLAG.shield);
    if (this.shield.visible) this.shield.setScale(this.height * (0.62 + Math.sin(t * 6) * 0.02));
    const cold = frozen ? 0 : Math.round((1 - clamp(s.warmth, 0, 1)) * this.snowBits.length * 1.05);
    this.snowBits.forEach((n, i) => { n.visible = i < cold; });
    this.setCarrying(s.flags & FLAG.carrying ? (s.carryTeam || 'frost') : null);
    this.setSled(s.anim === ANIM.sled && !s.chair);
    if (!!this.chairN !== !!s.chair) {
      if (s.chair) { this.chairN = new Node(this.game.assets.cached('liftchair', () => { const g = new GB(); g.box(0, -0.05, 0.05, 1.2, 0.08, 0.6, '#d14b4b'); g.box(0, -0.05, -0.25, 1.2, 0.6, 0.06, '#d14b4b'); g.box(0.55, 0.5, -0.1, 0.05, 1.8, 0.05, C.iron); return g; }), this.game.mats.flat); this.chairN.setPos(0, 0.25, 0); this.root.add(this.chairN); }
      else { this.root.remove(this.chairN); this.chairN = null; }
    }
    // on the zipline: the trolley and its handle ride above your hands (for everyone who can see you)
    if (!!this.zipN !== (s.anim === ANIM.zip)) {
      if (s.anim === ANIM.zip) {
        this.zipN = new Node(this.game.assets.cached('ziptrolley', () => zipTrolley()), this.game.mats.flat);
        this.zipN.setPos(0, ZIP_HANG, 0); this.root.add(this.zipN);
      } else { this.root.remove(this.zipN); this.zipN = null; }
    }
    if (this.ring) this.ring.visible = !frozen;
    if (!frozen) { this.thawK = 0; this.crackK = 0; }
    r.visible = !(s.flags & FLAG.away) || Math.sin(t * 4) > 0;
  }

  animEmote(e, et) {
    const r = this.root;
    switch (e) {
      case 0: this.armR.setRot(0, 0, 2.5 + Math.sin(et * 12) * 0.35); this.head.setRot(0, 0, Math.sin(et * 6) * 0.1); break;
      case 1: { const b = Math.abs(Math.sin(et * 7)); r.pos[1] += b * 0.25; r.rot[1] += et * 4; this.armL.setRot(0, 0, -2.4 + Math.sin(et * 7) * 0.5); this.armR.setRot(0, 0, 2.4 + Math.cos(et * 7) * 0.5); this.legL.setRot(-b * 0.5, 0, 0); break; }
      case 2: { r.rot[0] = -1.45; r.pos[1] += 0.25; const sweep = 0.3 + Math.abs(Math.sin(et * 4)) * 1.1; this.armL.setRot(0, 0, -sweep - 0.4); this.armR.setRot(0, 0, sweep + 0.4); this.legL.setRot(0, 0, -sweep * 0.4); this.legR.setRot(0, 0, sweep * 0.4); break; }
      case 3: this.body.setRot(-0.2 + Math.sin(et * 18) * 0.06, 0, 0); this.head.setRot(-0.4, 0, Math.sin(et * 9) * 0.1); this.armL.setRot(-0.8, 0, -0.5); this.armR.setRot(-0.8, 0, 0.5); break;
      case 4: { const j = Math.abs(Math.sin(et * 6)); r.pos[1] += j * 0.45; this.armL.setRot(0, 0, -2.8); this.armR.setRot(0, 0, 2.8); break; }
      case 5: this.body.setRot(0.5, 0, 0); this.armR.setRot(-1.6, 0, 0.3); this.armL.setRot(0.3, 0, -0.3); break;
      case 6: { // free again! a big shake-off and a happy hop with arms up
        const a = Math.min(1, et / 1.0), hop = Math.sin(Math.min(1, et / 0.45) * Math.PI);
        const sh = Math.sin(et * 46) * Math.max(0, 1 - et * 2.2);
        r.pos[1] += hop * 0.35; r.rot[1] += sh * 0.25; this.body.setRot(0, 0, sh * 0.2); this.head.setRot(-0.2 * hop, sh * 0.4, 0);
        const up = 2.6 * hop + 0.6 * (1 - a);
        this.armL.setRot(0, 0, -0.3 - up); this.armR.setRot(0, 0, 0.3 + up); this.legL.setRot(-0.4 * hop, 0, -0.1); this.legR.setRot(-0.2 * hop, 0, 0.1);
        break;
      }
    }
  }

  dispose() { if (this.root.parent) this.root.parent.remove(this.root); }
}

let petMat = null;
export function makePetNode(game, id) {
  // pets share the character shader so sculpted ones (the mini yeti) get soft fur, skin and glossy eyes
  petMat ||= new Material({ toon: 0, rim: 1, spec: 0.12, char: 1 });
  return new Node(game.assets.cached('pet:' + id, () => withQuality(CHAR_Q, () => buildPet(id).smoothNormals(70))), petMat);
}
void shared;

// The zipline trolley: two wheels on the cable, a short hanger and a T-bar handle (the cable is at y 0)
export function zipTrolley() {
  const g = new GB();
  g.box(0, 0.02, 0, 0.16, 0.2, 0.42, C.red, { jitter: 0 });
  for (const z of [-0.13, 0.13]) g.pushT(0, 0.06, z, 0, 0, Math.PI / 2).cyl(0, -0.045, 0, 0.075, 0.075, 0.09, 8, C.iron).pop();
  g.cyl(0, -0.27, 0, 0.025, 0.025, 0.27, 4, C.iron);
  g.pushT(0, -0.3, 0, 0, 0, Math.PI / 2).cyl(0, -0.32, 0, 0.045, 0.045, 0.64, 6, '#1d2433').pop();
  return g;
}

