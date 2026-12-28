// Visual avatar: builds the rig nodes and animates them procedurally from gameplay state.
import { Node, Material } from '../engine/scene.js';
import { GB, EMIT, SURF, withQuality } from '../engine/geometry.js';
import { ANIM, FLAG, TEAMS } from '../../../shared/constants.js';
import { hexToRgb } from '../engine/math3d.js';
import { CHARACTERS } from '../../../shared/content/characters.js';
import { MOBS } from '../../../shared/content/mobs.js';
import { COSMETICS, LAUNCHERS } from '../../../shared/content/items.js';
import { buildHat, buildScarf, buildPresent, cosmeticColor, buildPet } from '../assets/procedural/items.js';
import { buildNpcRig } from '../assets/procedural/characters.js';
import { sled, DECK } from '../assets/procedural/sled.js';
import { LID_STATES, MOUTH_SHAPES } from '../assets/procedural/sculpt.js';
import { Spring, smooth, hump, envelope, wrapA, easeOut } from './anim.js';
import { C } from '../assets/palette.js';
import { clamp } from '../../../shared/math.js';
import { MobRig } from './MobRig.js';
import { GullRig } from './GullRig.js';
import { ZIP_HANG } from '../../../shared/world/zipline.js';
import { wingNode, wingOn } from './PeakView.js';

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
// How everybody sits (sled, chairlift, reindeer): body and leg = how far above the seat the body and the hips are,
// hip = how wide apart the legs are, out = how far in front of the body they start, up = how the legs point (about
// -1.5 is straight ahead), back = where on the sled. Round ones with little feet sit on their bottoms, soles showing.
const SITS = {
  jingle: { body: 0.15, leg: 0.09, hip: 0.12, out: 0.06, up: -1.5, back: -0.2 }, frosty: { body: -0.06, leg: 0.12, hip: 0.19, out: 0.4, up: -1.25, back: -0.22 },
  flurry: { body: 0.1, leg: 0.17, hip: 0.22, out: 0.16, up: -1.38, back: -0.26 }, waddles: { body: 0.07, leg: 0.12, hip: 0.15, out: 0.2, up: -1.15, back: -0.16 },
  gingersnap: { body: 0.13, leg: 0.12, hip: 0.15, out: 0.04, up: -1.46, back: -0.12 }, sprinkles: { body: 0.12, leg: 0.11, hip: 0.13, out: 0.06, up: -1.48, back: -0.2 },
  jack: { body: 0.36, leg: 0.12, hip: 0.11, out: 0.04, up: -1.3, back: -0.1 }, jackfrost: { body: 0.36, leg: 0.12, hip: 0.11, out: 0.04, up: -1.3, back: -0.1 }, any: { body: 0.14, leg: 0.1, hip: 0.14, out: 0.06, up: -1.46, back: -0.2 },
};
const easeBack = (x) => { const c1 = 1.9, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };

const shared = {};
// give plain (non-glowing) vertices a surface type for the character shader: felt hats, knitted scarves, snow
function surf(g, code) { const C = g.c; for (let i = 3; i < C.length; i += 4) if (C[i] < 0.05) C[i] = code; return g; }
const HARD_HATS = new Set(['hat_station', 'hat_crown', 'hat_tiara', 'hat_hardhat', 'hat_goldhat', 'hat_climber', 'hat_fishbowl', 'hat_hockey', 'hat_champ', 'hat_propeller', 'hat_star', 'hat_antlers', 'hat_pan', 'hat_cookie', 'hat_miner', 'hat_tower', 'hat_copilot', 'hat_driver', 'hat_gingerhouse', 'hat_mug', 'hat_train', 'hat_drum']);
function sharedGeo(assets, key, fn) { return assets.cached('cv:' + key, fn); }

// Characters get extra tessellation and almost no colour noise: smooth, rounded, toy-like.
export const CHAR_Q = { seg: 2, detail: 1, minR: 0.2, jit: 0 };
// Far away the same character is drawn from a lighter build (about a sixth of the triangles): same shapes
// and colours, fewer segments. Swapped by distance with a little hysteresis so it never flickers.
export const CHAR_LO = { seg: 0.75, detail: 0, cap: 1, minR: 0.2, jit: 0 };
const LOD_FAR = 21, LOD_NEAR = 17;
const TAU = Math.PI * 2;

// One leg through a stride (u: 0..1). For the first D of it the foot is planted: it sweeps from the front to
// the back under the hip with its distance from the hip changing at an even rate (sin of the angle linear in
// time), so when the stride rate matches the ground speed it stays put on the snow. Then it lifts and swings
// through: on past the back (the kick-up of a run), forward to a reach and a little way back to plant (m sets
// how fast it leaves the back, matching the planted sweep as far as that looks natural).
function strideLeg(o, u, D, sA, A, m, liftH) {
  if (u < D) { const p = u / D; o.th = Math.asin(sA * (2 * p - 1)); o.lift = 0; o.p = p; return o; }
  const v = (u - D) / (1 - D);
  o.th = A * Math.cos(Math.PI * v) + (m / TAU) * Math.sin(TAU * v);
  o.lift = liftH * Math.pow(Math.sin(Math.PI * v), 0.7); o.p = -1;
  return o;
}
// how far out somebody's front is at (x, y), measured from their scarf (for its ends to lie on)
function chestOf(rig) {
  const p = rig.parts.body.p, near = []; for (let i = 0; i < p.length; i += 3) if (p[i + 2] > 0 && Math.abs(p[i]) < 0.36 && p[i + 1] < rig.scarfY + 0.12 && p[i + 1] > rig.scarfY - 0.6) near.push(p[i], p[i + 1] - rig.scarfY, p[i + 2]);
  return (x, y) => { let z = 0; for (let i = 0; i < near.length; i += 3) if (Math.abs(near[i] - x) < 0.085 && Math.abs(near[i + 1] - y) < 0.075 && near[i + 2] > z) z = near[i + 2]; return z; };
}
const PARTS = ['legL', 'legR', 'body', 'head', 'armL', 'armR'];

// The edge round everybody (v0.45): in a battle, all round in your team's colour; anywhere else, a soft blue one that only
// shows where they're white (a polar bear on snow).
const PALE_EDGE = [0.2, 0.36, 0.72, 0.9];
export const teamRgb = (game, team) => (TEAMS[team] ? hexToRgb(game.settings && game.settings.get('colorblind') ? TEAMS[team].alt : TEAMS[team].color) : null);
const edgeOf = (game, team) => { const c = teamRgb(game, team); return c ? [...c, 1] : PALE_EDGE; };

export class CharacterView {
  constructor(game, info, opts = {}) { withQuality(CHAR_Q, () => this.init(game, info, opts)); }
  // what a character's shapes are filed under, and how they're finished off
  static recipe(rig, info, opts) {
    const key = opts.npc ? 'npc:' + opts.npc.model + opts.npc.look : info.char + ':' + ((info.cos && info.cos.palette) | 0) + (rig.external ? ':ext' : '');
    // baked soft shading in the creases, then smooth normals (GLB parts arrive already shaded)
    return { key, finish: (g) => (rig.external ? g : g.bakeAO(rig.ao || {})).smoothNormals(72) };
  }
  // The same character, made a little at a time (v0.47): a few milliseconds of work between each `yield`, the finished
  // view at the end. It only makes ready the shapes `init` is about to ask for.
  static *bitByBit(game, info, opts = {}) {
    const q = (f) => withQuality(CHAR_Q, f), A = game.assets, rig = q(() => (opts.npc ? buildNpcRig(opts.npc.model, opts.npc.look, { face: true }) : A.rigOnce(info.char, (info.cos && info.cos.palette) | 0, { face: true }))); yield;
    const { key, finish } = CharacterView.recipe(rig, info, opts); for (const part of PARTS) { q(() => A.cached(key + ':' + part, () => finish(rig.parts[part]))); yield; }
    const F = rig.face, fin = (g) => g.smoothNormals(72); if (F && !rig.external) { for (const k of LID_STATES) q(() => A.cached(key + ':lid:' + k, () => fin(F.lids[k]))); yield; if (F.mouths && 'smile' in F.mouths) { for (const k of MOUTH_SHAPES) q(() => A.cached(key + ':mouth:' + k, () => fin(F.mouths[k]))); yield; } }
    return new CharacterView(game, info, { ...opts, rig });
  }
  init(game, info, opts) {
    this.game = game;
    const assets = game.assets;
    this.info = info;
    this.char = info.char;
    this.root = new Node(); this.root.live = !opts.npc; // (hidden in first person, but the snowball still leaves from the hand)
    const palIdx = (info.cos && info.cos.palette) | 0;
    // (the close-up build keeps its eyes, lids and mouth as their own pieces, so they can move: see buildFace)
    const rig = opts.rig || (opts.npc ? buildNpcRig(opts.npc.model, opts.npc.look, { face: true }) : assets.rigOnce(info.char, palIdx, { face: true }));
    this.rig = rig;
    // the character shader: soft film-like light, surface types from the model (glossy eyes, felt, skin...)
    this.mat = new Material({ toon: 0, rim: 1, spec: 0.12, edge: edgeOf(game, info.team), ...(rig.mat || {}), char: 1 });
    this.style = rig.style || {};
    const { key, finish } = CharacterView.recipe(rig, info, opts);
    this.npcKey = opts.npc ? opts.npc.model + opts.npc.look : null; // (each villager's own default hat)
    const mk = (part) => new Node(assets.cached(key + ':' + part, () => finish(rig.parts[part])), this.mat);
    // level of detail: the light build is made the first time this character is seen from far away
    this.lod = 0; this.hiGeo = {};
    this.loBuild = rig.external ? null : (part) => assets.cached(key + ':lo:' + part, () => withQuality(CHAR_LO, () => {
      const lr = this.loRig || (this.loRig = opts.npc ? buildNpcRig(opts.npc.model, opts.npc.look) : assets.rig(info.char, palIdx, {}));
      return finish(lr.parts[part]);
    }));
    this.legL = mk('legL'); this.legR = mk('legR'); this.body = mk('body'); this.head = mk('head'); this.armL = mk('armL'); this.armR = mk('armR');
    for (const pt of PARTS) this.hiGeo[pt] = this[pt].geo;
    this.face = null;
    if (rig.face && !rig.external) this.buildFace(rig.face, key);
    const P = rig.pivots;
    this.base = {};
    for (const k of ['legL', 'legR', 'body', 'head', 'armL', 'armR']) { this[k].setPos(...P[k]); this.base[k] = [...P[k]]; }
    this.root.add(this.legL, this.legR, this.body);
    this.body.add(this.head, this.armL, this.armR);
    const chibi = opts.npc ? 1.1 : info.char === 'imp' || MOBS[info.char] ? 1.05 : 1.16;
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
    this.gL = { th: 0, lift: 0, p: 0 }; this.gR = { th: 0, lift: 0, p: 0 }; this.gait = { D: 0.6, sA: 0.35, A: 0.36, m: 0, lift: 0, comp: 0, fly: 0, e: 0, lf: 0 };
    // ---- life (v0.21): springs for follow-through and wobble, the face, fidgets ----
    this.sq = new Spring(170, 0.42);       // landing squash (dips, overshoots, settles)
    this.leanS = new Spring(60, 0.85);     // leaning into speed and acceleration
    this.bankS = new Spring(50, 0.8);      // leaning into turns
    this.hitP = new Spring(140, 0.38);     // knocked back by a hit: forward/back
    this.hitR = new Spring(140, 0.38);     //   and sideways
    this.headY = new Spring(45, 0.9); this.headP = new Spring(45, 0.9); // the head turning to look at something
    this.recoil = new Spring(220, 0.5);    // a launcher kicking back
    this.vyEst = 0; this.prevY = null; this.prevFwd = 0; this.accF = 0; this.turnR = 0; this.prevYaw = null;
    this.wasG = true; this.airVy = 0; this.takeoffT = 9; this.landK = 0; this.hitArmT = 9;
    this.idleT = 0; this.fid = null; this.fidT = 0; this.nextFid = 3 + Math.random() * 4;
    this.blinkT = 1 + Math.random() * 3; this.blinkP = -1; this.gazeT = 0.5; this.gaze = [0, 0]; this.gazeS = [new Spring(260, 0.85), new Spring(260, 0.85)];
    this.ex = null; this.sprayT = 9;
    this.throwT = 9; this.charge = 0; this.hitT = 0; this.emote = null; this.emoteT = 0; this.landT = 0;
    this.lastStep = 0;
    this.height = rig.height + 0.1;
    // the Imp Chief is a giant imp; Thunderpaw is as tall as a cottage (rig.scale)
    if (info.chief) { this.root.setScale(1.65); this.height *= 1.65; }
    else if (rig.scale) { this.root.setScale(rig.scale); this.height *= rig.scale; }
    this.mob = opts.npc ? null : MOBS[info.char] ? new MobRig(this, info) : info.char === 'gull' ? new GullRig(this) : null; // (the creatures with tricks of their own)
  }

  // The face (v0.21): each eyeball is its own node (it turns to look around), the two upper lids share a node
  // whose shape is swapped between five positions (wide, open, relaxed, half shut, closed: blinks and squints),
  // and the mouth is swapped between five shapes (smile, grin, shout, flat, wince). Only the close-up build has
  // these; far away the light build has its face baked in.
  buildFace(F, key) {
    const A = this.game.assets, fin = (g) => g.smoothNormals(72);
    const eyes = F.eyes.map((e, i) => {
      const n = new Node(A.cached(key + ':eye' + i, () => fin(e.geo)), this.mat);
      n.noCast = true; n.setPos(...e.pos); n.setRot(...e.rot); n.setScale(...e.scale); this.head.add(n); // (an eye has no shadow of its own to speak of)
      return { n, rot: e.rot, side: e.side };
    });
    const lids = {}; for (const k of LID_STATES) lids[k] = A.cached(key + ':lid:' + k, () => fin(F.lids[k]));
    const lidN = new Node(lids.open, this.mat); lidN.noCast = true; this.head.add(lidN);
    let mouths = null, mouthN = null;
    if (F.mouths && 'smile' in F.mouths) {
      mouths = {}; for (const k of MOUTH_SHAPES) mouths[k] = A.cached(key + ':mouth:' + k, () => fin(F.mouths[k]));
      mouthN = new Node(mouths.smile, this.mat); mouthN.noCast = true; this.head.add(mouthN);
    }
    this.face = { eyes, lids, lidN, mouths, mouthN, lid: 'open', mouth: 'smile' };
  }
  // A passing expression: a mouth shape and a lid position for a while. Higher priority wins; when it runs out
  // the face goes back to what fits the moment (see faceBase).
  express(mouth, lid, hold = 0.4, prio = 1) {
    if (this.ex && this.ex.t > 0 && this.ex.p > prio) return;
    this.ex = { m: mouth, l: lid, t: hold, p: prio };
  }
  blink() { if (this.blinkP < 0) this.blinkP = 0; }

  setCosmetics(cos, team) { withQuality(CHAR_Q, () => this.applyCosmetics(cos || {}, team)); }
  applyCosmetics(cos, team) {
    const assets = this.game.assets, rig = this.rig;
    for (const c of [...this.hatNode.children]) this.hatNode.remove(c);
    for (const c of [...this.scarfNode.children]) this.scarfNode.remove(c);
    const hat = cos.hat && cos.hat !== 'hat_default' ? cos.hat : null;
    const pal = rig.npcPal || (CHARACTERS[this.char] || CHARACTERS.jingle).palettes[(cos.palette | 0)] || {};
    // (a hat from the backpack sits lower than the one they came in, where the head is as wide as the hat is: rig.fit)
    const [fy, fr] = rig.fit || [rig.hatY, rig.hatR]; this.hatNode.setPos(0, hat ? fy : rig.hatY, 0);
    if (hat) this.hatNode.add(new Node(assets.cached('hat:' + hat + ':' + fr.toFixed(3), () => { const g = new GB(); buildHat(g, hat, fr, pal); if (!HARD_HATS.has(hat)) surf(g, SURF.FABRIC); return g.smoothNormals(70); }), this.mat));
    else if (rig.defaultHat) {
      const dk = 'dhat:' + (this.npcKey ? 'npc:' + this.npcKey : this.char + ':' + (cos.palette | 0));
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
    if (col) this.scarfNode.add(new Node(assets.cached('scarf:' + col + (stripe || '') + (this.npcKey || this.char), () => { const g = new GB(); buildScarf(g, rig.scarfR, col, stripe, rig.external ? null : chestOf(rig)); return surf(g, SURF.FABRIC).smoothNormals(70); }), this.mat));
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
      this.sled = new Node(this.game.assets.cached('sled', () => withQuality({ bevel: 0, seg: 1.4, detail: 0, jit: 0 }, () => sled(new GB()).smoothNormals(50))), this.mat);
      this.root.add(this.sled);
    } else { this.root.remove(this.sled); this.sled = null; }
  }

  throwArm(side = this.handSide) { return side < 0 ? this.armR : this.armL; }
  setHand(side) {
    side = side < 0 ? -1 : 1;
    if (side === this.handSide) return;
    this.handSide = side; this.throwArm(side).add(this.hand);
  }
  onThrow(side, power = 0) {
    if (side) this.setHand(side);
    const stream = this.launcherId && LAUNCHERS[this.launcherId] && LAUNCHERS[this.launcherId].stream;
    if (stream) { this.sprayT = 0; this.recoil.kick(-1.2); return; } // a stream: the hose shudders, no throw swing
    this.throwT = 0; this.throwFrom = this.throwArm().rot[0]; this.cockT = undefined; this.throwPow = clamp(+power || 0, 0, 1);
    this.recoil.kick(-(5 + this.throwPow * 4));
    // a shout as it goes (louder for a fully packed one), eyes wide
    this.express('shout', 'wide', 0.2 + this.throwPow * 0.2, 2);
  }
  windUp() { this.cockT = 0; this.express('flat', 'relax', 0.25, 1); }
  wiggle() { this.wigT = 0.22; }
  setFreezePose(ps) { this.pose = ((ps | 0) % FREEZE_POSE.length + FREEZE_POSE.length) % FREEZE_POSE.length; }
  flip() { this.flipT = 0; }
  // catching a ledge (v0.43): both hands shoot up, then push down as you swing over it
  reach() { this.reachT = 0; this.flipT = 9; }
  // Hit by a snowball. fx, fz: the way it was flying (the push); power about 1 for a normal hit, more for big
  // ones. A spray (the Snow Blower's stream) only buffets: no flash, no squash, just a squint and a shove.
  onHit(fx = 0, fz = 0, power = 1, spray = false) {
    const l = Math.hypot(fx, fz);
    if (l > 1e-3 && this.lastYawS !== undefined) {
      const y = this.lastYawS, f = (fx * Math.sin(y) + fz * Math.cos(y)) / l, sd = (fx * Math.cos(y) - fz * Math.sin(y)) / l;
      const k = spray ? 0.6 : 5 + 3 * Math.min(1.5, power);
      this.hitP.kick(f * k); this.hitR.kick(-sd * k);
    }
    if (spray) { this.sprayHitT = 0.3; this.express('wince', 'half', 0.3, 2); return; }
    this.hitT = 0.18; this.hitArmT = 0;
    this.express('wince', 'closed', 0.22, 3);
    this.blinkP = -1;
  }
  playEmote(e) { this.emote = e; this.emoteT = 0; this.express(e === 3 ? 'wince' : e === 5 ? 'flat' : 'grin', e === 4 || e === 6 ? 'relax' : 'open', e === 2 ? 4 : 2.2, 2); }

  // s: {x,y,z,yaw,pitch,speed,vy,grounded,anim,flags,warmth (0..1),charge}
  setLod(lo) {
    if (this.lod === lo || !this.loBuild) return;
    this.lod = lo;
    if (lo) this.loRig = null;
    for (const pt of PARTS) this[pt].geo = lo ? this.loBuild(pt) : this.hiGeo[pt];
    this.loRig = null;
    if (this.face) { for (const e of this.face.eyes) e.n.visible = !lo; this.face.lidN.visible = !lo; if (this.face.mouthN) this.face.mouthN.visible = !lo; }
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
    // ---- motion signals (v0.21) ----
    const dtc = Math.max(1e-4, Math.min(dt, 0.05));
    // vertical speed: yours comes with the state; for everyone else it's worked out from their height
    if (this.prevY !== null && dt > 0) this.vyEst += ((s.y - this.prevY) / dtc - this.vyEst) * Math.min(1, dtc * 12);
    this.prevY = s.y;
    const vy = Math.abs(s.vy || 0) > 1e-6 ? s.vy : this.vyEst;
    const fwd = (s.vx || 0) * Math.sin(s.yaw) + (s.vz || 0) * Math.cos(s.yaw);
    this.accF += (clamp((fwd - this.prevFwd) / dtc, -40, 40) - this.accF) * Math.min(1, dtc * 8); this.prevFwd = fwd;
    if (this.prevYaw !== null && dt > 0) this.turnR += (clamp(wrapA(s.yaw - this.prevYaw) / dtc, -12, 12) - this.turnR) * Math.min(1, dtc * 10);
    this.prevYaw = s.yaw; this.lastYawS = s.yaw;
    // The gait: steps come from the ground actually covered, so planted feet don't slide (see strideLeg). The
    // step rate rises gently with speed (little legs scurry); from it follows the share of each stride a foot
    // is down: over half at a walk (both feet down for a moment), under half from a jog up (a flight between
    // steps, which grows into a bouncy run). Phase advances one full stride per 2 pi, a footfall every pi.
    const legLen = Math.max(0.12, this.base.legL[1]);
    const runK = clamp((sp - 3.5) / 5, 0, 1);
    const G = this.gait;
    if (this.style.hop) this.phase += Math.PI * sp / (0.62 + sp * 0.05) * dt / 0.9 + dt * 0.4;
    else if (this.style.waddle) this.phase += Math.PI * clamp(2.2 + sp * 0.6, 2.2, 7) * dt;
    else {
      G.A = clamp(0.3 + 0.06 * sp, 0.32, 0.52); G.sA = Math.sin(G.A);
      const cad = (2.8 + 0.24 * sp) * Math.sqrt(0.6 / legLen); // footfalls a second
      G.D = clamp(cad * legLen * G.sA / Math.max(sp, 0.3), 0.14, 0.62);
      G.fly = clamp((0.55 - G.D) / 0.3, 0, 1); // 0 walking .. 1 running
      // leaving the back as fast as the planted sweep, up to a natural kick-up (wider when sprinting)
      G.m = Math.min(2 * G.sA * (1 - G.D) / (G.D * Math.cos(G.A)), 2.2 + 0.08 * sp);
      G.lift = legLen * (0.08 + 0.12 * G.fly); G.comp = legLen * 0.12 * G.fly;
      G.e = smooth(clamp((sp - 0.3) / 0.9, 0, 1)); // eases in from a standstill
      G.lf = -0.05 - 0.06 * G.fly; // where in the stride the leg reaches furthest forward
      this.phase += sp > 0.05 ? Math.PI * G.D * sp / (legLen * G.sA) * dt : dt * 0.5;
    }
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
    } else if (this.mob && this.mob.base(dt, s)) {
      // (posed)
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
      // (sitting on the deck, or the seat: legs out in front from the hips; astride if it's a reindeer)
      const q = SITS[this.char] || SITS.any, y0 = DECK, zb = q.back + 0.04 * e;
      for (const [L, n] of [[this.legL, -1], [this.legR, 1]]) { L.setPos(n * q.hip * (s.ride ? 1.15 : 1), y0 + q.leg, zb + q.out); if (s.ride) L.setRot(-0.62, 0, n * 0.5); else L.setRot(q.up, 0, n * 0.05); }
      this.body.setPos(B.body[0], y0 + q.body - 0.03 * e, zb); this.body.setRot(-0.12 + 0.5 * e, 0, -this.sledLean * 0.5);
      this.head.setRot(-0.38 * e, 0, this.sledLean * 0.3);
      this.armL.setRot(-1.1 + 0.55 * e, 0, -0.2 - 0.35 * e); this.armR.setRot(-1.1 + 0.55 * e, 0, 0.2 + 0.35 * e);
      r.rot[2] -= this.sledLean;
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
      // going up: knees tucked, arms out; coming down: legs reach for the snow, arms up for balance
      const k = clamp(vy / 6, -1, 1), up = Math.max(0, k), dn = Math.max(0, -k);
      this.legL.setRot(-0.6 - 0.35 * up + 0.3 * dn, 0, 0.05 * dn); this.legR.setRot(0.35 - 0.55 * up - 0.15 * dn, 0, -0.05 * dn);
      this.armL.setRot(-0.4 - 0.5 * dn, 0, -0.9 - 0.35 * dn + Math.sin(t * 9) * 0.08 * dn); this.armR.setRot(-0.4 - 0.5 * dn, 0, 0.9 + 0.35 * dn - Math.sin(t * 9) * 0.08 * dn);
      this.head.setRot(-0.12 * up + 0.12 * dn, 0, 0);
      if (vy > 0) this.body.setScale(0.96, 1.05, 0.96);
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
      const sw = Math.sin(ph), cw = Math.cos(ph), wk = Math.min(1, walk);
      if (this.style.hop) {
        // Snowby bounces along: a squash as he lands, a stretch as he springs up
        const u = Math.abs(Math.sin(ph * 0.9)), hop = u * (0.16 + 0.06 * runK) * wk;
        this.body.pos[1] += hop; this.legL.pos[1] += hop; this.legR.pos[1] += hop;
        this.body.setRot(0.08 * walk, 0, sw * 0.05);
        const st = (u - 0.35) * wk; this.body.setScale(1 - st * 0.04, 1 + st * 0.07, 1 - st * 0.04);
      } else if (this.style.waddle) {
        this.legL.setRot(-sw * 0.35 * walk, 0, 0); this.legR.setRot(sw * 0.35 * walk, 0, 0);
        this.body.pos[1] += Math.abs(cw) * 0.05 * walk;
        this.body.setRot(0.06 * walk, 0, 0);
      } else {
        const uL = ((ph / TAU) % 1 + 1) % 1, e = G.e;
        const gl = strideLeg(this.gL, uL, G.D, G.sA, G.A, G.m, G.lift), gr = strideLeg(this.gR, (uL + 0.5) % 1, G.D, G.sA, G.A, G.m, G.lift);
        this.legL.setRot(gl.th * e, 0, 0.03); this.legR.setRot(gr.th * e, 0, -0.03);
        // The hips ride exactly as high as the planted leg allows (highest as it passes under, lowest as the
        // legs part), so the planted foot stays on the snow. Running, the planted leg also gives a little (no
        // knees, so it slides up into the body while the hips drop by the same amount: the foot stays put) and
        // the body arcs up through the flight between footfalls.
        let hip = -1e9, give = 0;
        for (const g of [gl, gr]) if (g.p >= 0) { const c = G.comp * Math.sin(Math.PI * g.p), hh = -legLen * (1 - Math.cos(g.th)) - c; if (hh > hip) { hip = hh; give = c; } }
        if (hip < -1e8) { const u2 = uL % 0.5, f = (u2 - G.D) / (0.5 - G.D); hip = -legLen * (1 - Math.cos(G.A)) + legLen * 0.11 * G.fly * 4 * f * (1 - f); }
        r.pos[1] += hip * e;
        // the swinging leg tucks up (as if its knee bent) so its foot clears the snow; the planted one gives
        this.legL.pos[1] += (gl.lift + (gl.p >= 0 ? G.comp * Math.sin(Math.PI * gl.p) : 0)) * e;
        this.legR.pos[1] += (gr.lift + (gr.p >= 0 ? G.comp * Math.sin(Math.PI * gr.p) : 0)) * e;
        // squashed as the planted leg gives, stretched in the flight
        const st = G.fly * (give > 0 ? -give / Math.max(1e-3, G.comp) : hip > -legLen * (1 - Math.cos(G.A)) ? clamp((hip + legLen * (1 - Math.cos(G.A))) / (legLen * 0.11), 0, 1) : 0) * e;
        this.body.setScale(1 - st * 0.03, 1 + st * 0.05, 1 - st * 0.03);
        // swing basis for the upper body: +1 as the right leg (legL) reaches furthest forward
        const sb = Math.cos(TAU * (uL - G.lf));
        // shoulders turn against the hips; the head keeps looking ahead
        this.body.setRot(0, -sb * (0.1 + 0.06 * runK) * wk, 0);
        this.head.setRot(G.fly * 0.03 * runK, sb * 0.08 * wk, 0);
      }
      if (this.style.waddle) r.rot[2] = sw * 0.16 * Math.min(1, walk);
      // arms swing against the legs, a beat behind (overlap), and out wider when running
      const as = this.style.hop || this.style.waddle ? Math.sin(ph - 0.3) : Math.cos(TAU * (((ph / TAU) % 1 + 1) % 1 - G.lf) - 0.3), aa = 0.55 * wk + 0.35 * runK;
      this.armL.setRot(as * aa, 0, -0.18 - 0.14 * runK); this.armR.setRot(-as * aa, 0, 0.18 + 0.14 * runK);
    } else {
      const br = Math.sin(t * 2.1) * 0.015;
      this.body.setScale(1 + br * 0.4, 1 + br, 1 + br * 0.4);
      this.armL.setRot(Math.sin(t * 2.1) * 0.04, 0, -0.14); this.armR.setRot(-Math.sin(t * 2.1) * 0.04, 0, 0.14);
      this.fidget(dt, s);
    }
    if (!(walk <= 0.05 && s.grounded && s.anim === ANIM.idle && this.emote === null && !frozen && !(s.charge > 0) && !s.block)) { this.idleT = 0; this.fid = null; this.fidLook = null; }

    // ---- on top of every pose (v0.21) ----
    const special = frozen || this.emote !== null || s.anim === ANIM.zip || s.anim === ANIM.sled || s.anim === ANIM.roll || s.anim === ANIM.slide || (this.flipT !== undefined && this.flipT < 0.42);
    // take-off stretch, and a squash on landing that dips, overshoots and settles (harder landings, bigger squash)
    if (this.wasG && !s.grounded && vy > 1) this.takeoffT = 0;
    if (!this.wasG && s.grounded && !frozen) {
      const imp = clamp(-this.airVy / 13, 0, 1.2);
      if (imp > 0.12) { this.sq.kick(-(2.2 + imp * 7)); this.landK = imp; if (imp > 0.5) this.express('wince', 'half', 0.18, 1); else this.blink(); }
    }
    if (!s.grounded) this.airVy = vy;
    this.wasG = s.grounded;
    this.takeoffT += dt;
    const sq = this.sq.step(0, dt);
    if (!special) {
      if (this.takeoffT < 0.2) { const k = 1 - this.takeoffT / 0.2; this.body.setScale(this.body.scale[0] * (1 - 0.06 * k), this.body.scale[1] * (1 + 0.1 * k), this.body.scale[2] * (1 - 0.06 * k)); }
      if (Math.abs(sq) > 0.002) {
        const q = clamp(sq, -0.6, 0.4);
        this.body.setScale(this.body.scale[0] * (1 - q * 0.22), this.body.scale[1] * (1 + q * 0.34), this.body.scale[2] * (1 - q * 0.22));
        r.pos[1] += Math.min(0, q) * legLen * 0.35;
        this.armL.setRot(this.armL.rot[0], this.armL.rot[1], this.armL.rot[2] + q * 0.9); this.armR.setRot(this.armR.rot[0], this.armR.rot[1], this.armR.rot[2] - q * 0.9);
        this.head.setRot(this.head.rot[0] - q * 0.25, this.head.rot[1], this.head.rot[2]);
      }
    }
    // leaning into speed and acceleration (back when braking hard), and into turns
    const moving = !special && s.grounded && sp > 0.5;
    const leanT = moving ? clamp(0.03 * Math.min(1, walk) + 0.08 * runK + clamp(this.accF * 0.011, -0.16, 0.18), -0.18, 0.28) : 0;
    const lean = this.leanS.step(leanT, dt);
    const bank = this.bankS.step(moving && s.anim !== ANIM.skate ? clamp(-this.turnR * Math.min(sp, 10) * 0.016, -0.26, 0.26) : 0, dt);
    if (!special) { this.body.setRot(this.body.rot[0] + lean, this.body.rot[1], this.body.rot[2]); r.rot[2] += bank; }
    // knocked by a hit: the body tips the way the snowball pushed it, wobbles and rights itself; arms fly out
    const hp = this.hitP.step(0, dt), hr = this.hitR.step(0, dt);
    if (!frozen) {
      this.body.setRot(this.body.rot[0] + clamp(hp, -1, 1) * 0.32, this.body.rot[1], this.body.rot[2]);
      r.rot[2] += clamp(hr, -1, 1) * 0.2; r.rot[0] += clamp(hp, -1, 1) * 0.06;
      this.head.setRot(this.head.rot[0] - clamp(hp, -1, 1) * 0.3, this.head.rot[1], this.head.rot[2] + clamp(hr, -1, 1) * 0.25);
      this.hitArmT += dt;
      if (this.hitArmT < 0.35) { const k = hump(this.hitArmT / 0.35); this.armL.setRot(this.armL.rot[0] - 0.5 * k, 0, this.armL.rot[2] - 0.9 * k); this.armR.setRot(this.armR.rot[0] - 0.5 * k, 0, this.armR.rot[2] + 0.9 * k); }
    }
    // looking at things: the head turns towards someone nearby (or where you're aiming), within what a neck
    // can do; the eyes take the rest
    let wantY = 0, wantP = 0;
    if (s.look && !special) {
      const dx = s.look[0] - s.x, dz = s.look[2] - s.z, d = Math.hypot(dx, dz);
      if (d > 0.3) { wantY = clamp(wrapA(Math.atan2(dx, dz) - s.yaw), -1.0, 1.0); wantP = clamp(-Math.atan2(s.look[1] - (s.y + this.height * 0.9), d), -0.5, 0.5); }
    }
    if (this.fidLook) { wantY = this.fidLook[0]; wantP = this.fidLook[1]; }
    const hy = this.headY.step(wantY * 0.7, dt), hpp = this.headP.step(wantP * 0.6, dt);
    if (!special) this.head.setRot(this.head.rot[0] + hpp, this.head.rot[1] + hy, this.head.rot[2]);
    this.lookRest = [wantY - hy, wantP - hpp];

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
    const blocking = !!s.block && !frozen && !this.mob;
    this.sprayT += dt; this.sprayHitT = (this.sprayHitT || 0) - dt;
    const rc = this.recoil.step(0, dt);
    if (!frozen && !blocking && this.emote === null && s.anim !== ANIM.sled && s.anim !== ANIM.zip) {
      const holding = this.launcherId && this.launcherId !== 'snowball' && this.launcherId !== 'golden';
      const W = holding ? LAUNCHERS[this.launcherId] : null;
      const ch = s.charge || 0;
      if (W && W.stream) {
        // the Snow Blower: carried in both hands at the hip, nozzle forward; while it roars it shudders and
        // you brace against it (feet apart, leaning in)
        const on = this.sprayT < 0.2 ? 1 - this.sprayT / 0.2 : 0, aimP = s.pitch || 0;
        const sh = on ? Math.sin(t * 61) * 0.03 + Math.sin(t * 37) * 0.02 : 0;
        T.setRot(-1.15 - aimP * 0.8 + sh + rc * 0.04, 0, 0.12 * k);
        O.setRot(-1.05 - aimP * 0.7 - sh, 0, 0.5 * k); // (the other hand comes across to steady the nozzle)
        this.body.setRot(this.body.rot[0] + 0.1 * on, this.body.rot[1] + 0.12 * k, this.body.rot[2] + sh * 0.3);
        if (on && walk <= 0.05) { this.legL.setRot(this.legL.rot[0] - 0.2 * on, 0, this.legL.rot[2] + 0.06); this.legR.setRot(this.legR.rot[0] + 0.25 * on, 0, this.legR.rot[2] - 0.06); }
      } else if (holding && this.throwT < 0.28) {
        // a launcher kicks: the arm jumps up and the body rocks back, then springs forward again
        const q = this.throwT / 0.28;
        T.setRot(-1.5 - (s.pitch || 0) + (1 - q) * 0.5, 0, 0.15 * k);
        this.body.setRot(this.body.rot[0] + (1 - q) * 0.15 + rc * 0.012, (1 - q) * -0.3 * k, 0);
      } else if (!holding && this.throwT < 0.4) {
        // overhand throw: cock the ball up behind the head, whip it over the top, follow through
        // (arm x-rotation: 0 = hanging down, + swings back and up, PI = straight up, ~5 = forward and down)
        const q = this.throwT / 0.4, from = Math.max(0, this.throwFrom || 0);
        const ease = (x) => x * x * (3 - 2 * x);
        let th, tw, lean, lead;
        // (an arm already wound up whips straight over from where it is, so the ball and the arm leave together)
        const cocked = from >= 1.4, w0 = cocked ? Math.min(from, 2.9) : 2.7, ws = cocked ? 0 : 0.25;
        if (q < ws) { const a = ease(q / 0.25); th = from + (2.7 - from) * a; tw = -0.5 * a; lean = -0.1 * a; lead = a; }
        else if (q < 0.55) { const a = ease((q - ws) / (0.55 - ws)); th = w0 + (5.2 - w0) * a; tw = -0.5 + 0.85 * a; lean = -0.1 + 0.35 * a; lead = 1 - a; }
        else { const a = ease((q - 0.55) / 0.45); th = 5.2 + (Math.PI * 2 - 5.2) * a; tw = 0.35 * (1 - a); lean = 0.25 * (1 - a); lead = 0; }
        // a fully packed throw is a big one: more twist, more lean, and a little hop forward off the back foot
        const pw = 1 + this.throwPow * 0.7;
        T.setRot(th, 0, 0.35 * k);
        O.setRot(-1.3 * lead, 0, -0.25 * k);
        this.body.setRot(this.body.rot[0] + lean * pw, tw * k * pw, 0);
        // the whole body throws: a step forward on the other foot as the arm comes over, a stretch up the back
        // at release and a little squash as the weight lands on the front foot
        const rel = hump(clamp((q - 0.2) / 0.55, 0, 1)), land = hump(clamp((q - 0.5) / 0.5, 0, 1));
        if (s.grounded && walk <= 0.6) {
          const front = T === this.armL ? this.legR : this.legL, back = T === this.armL ? this.legL : this.legR;
          front.setRot(front.rot[0] - 0.42 * rel * pw, 0, front.rot[2]); back.setRot(back.rot[0] + 0.3 * rel * pw, 0, back.rot[2]);
          r.pos[1] -= 0.04 * land * pw;
        }
        this.body.setScale(this.body.scale[0] * (1 - 0.03 * rel + 0.03 * land), this.body.scale[1] * (1 + 0.06 * rel - 0.05 * land), this.body.scale[2] * (1 - 0.03 * rel + 0.03 * land));
        this.head.setRot(this.head.rot[0] + 0.12 * land, this.head.rot[1] - tw * k * 0.5, this.head.rot[2]);
        if (this.throwPow > 0.9) { const hop = Math.sin(Math.min(1, q / 0.8) * Math.PI); r.pos[1] += hop * 0.1; r.pos[0] += Math.sin(s.yaw) * hop * 0.12; r.pos[2] += Math.cos(s.yaw) * hop * 0.12; this.legR.setRot(this.legR.rot[0] + hop * 0.5, 0, this.legR.rot[2]); }
      } else if (!holding && this.cockT !== undefined && this.cockT < 0.15) {
        // quick cock before a tap throw
        this.cockT += dt; const a = Math.min(1, this.cockT / 0.08);
        T.setRot(2.7 * a, 0, 0.4 * a * k); O.setRot(-1.2 * a, 0, -0.2 * k); this.body.setRot(this.body.rot[0] - 0.1 * a, -0.45 * a * k, 0);
      } else if (ch > 0) {
        this.express('flat', ch > 0.9 ? 'half' : 'relax', 0.12, 1);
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
    if (this.mob) this.mob.over(dt, s, frozen);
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
    // a held launcher points where you're aiming while you use it, and about straight ahead otherwise, whatever
    // the arm is doing: the hand turns against the arm (v0.21; raising the arm to fire used to tip launchers up
    // at the sky). Its kick tips it up for a moment.
    if (held && this.launcherId !== 'snowball' && this.launcherId !== 'golden') {
      const Wl = LAUNCHERS[this.launcherId], use = !frozen && (this.throwT < 0.3 || (s.charge || 0) > 0 || blocking || (Wl && Wl.stream && this.sprayT < 0.3)) ? 1 : 0;
      this.useK = (this.useK || 0) + (use - (this.useK || 0)) * Math.min(1, dt * (use ? 20 : 6));
      const a = T.rot[0], u = this.useK, aim = blocking ? 0 : clamp(s.pitch || 0, -0.8, 0.8);
      this.hand.setRot(-a * (0.7 + 0.3 * u) - aim * u + clamp(rc, -0.5, 0.2) * 0.6, 0, 0);
    } else if (this.hand.rot[0] !== 0) this.hand.setRot(0, 0, 0);
    if (held) {
      const hs = this.launcherId === 'snowball' || this.launcherId === 'golden' ? 1 + Math.min(1, s.charge || 0) * 0.55 + (s.charge > 0.95 ? Math.sin(t * 38) * 0.04 : 0) : 1;
      if (Math.abs(held.scale[0] - hs) > 0.001) held.setScale(hs);
    }
    // shiver when cold
    if (!frozen && s.warmth < 0.33) r.pos[0] += Math.sin(t * 70) * 0.012 * (1 - s.warmth * 2);
    // hit squash
    if (this.hitT > 0) { this.hitT -= dt; const k = this.hitT / 0.18; this.body.setScale(1 + k * 0.08, 1 - k * 0.1, 1 + k * 0.08); }
    if (s.grounded) this.flipT = undefined;
    if (this.reachT !== undefined && this.reachT < 0.42 && !frozen) { this.reachT += dt; const q = clamp(this.reachT / 0.42, 0, 1), up = q < 0.25 ? q / 0.25 : 1 - (q - 0.25) / 0.75, a = -2.9 * up + 0.35 * Math.sin(q * Math.PI); this.armL.setRot(a, 0, -0.16); this.armR.setRot(a, 0, 0.16); this.legL.setRot(-0.9 * Math.sin(q * Math.PI), 0, 0.05); this.legR.setRot(0.35 * Math.sin(q * Math.PI), 0, -0.05); }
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
    this.updateFace(dt, s, frozen);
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
    this.setSled(s.anim === ANIM.sled && !s.chair && !s.ride); // (ride: on a reindeer's back)
    // on the zipline: the trolley and its handle ride above your hands (for everyone who can see you)
    { // the wing (v0.43): it unfurls over you, leans into turns and ripples a little
      const wing = wingOn(s.flags || 0); if (wing && !this.wingN) { this.wingN = wingNode(this.game.assets, this.game.mats.flat); this.wingK = 0; this.root.add(this.wingN); }
      if (this.wingN) { this.wingK = clamp(this.wingK + dt * (wing ? 4.5 : -7), 0, 1); const k = this.wingK, e = k * k * (3 - 2 * k), b = clamp((this.wingYaw === undefined ? 0 : Math.atan2(Math.sin(s.yaw - this.wingYaw), Math.cos(s.yaw - this.wingYaw)) / Math.max(dt, 0.004)) * 0.16, -0.5, 0.5); this.wingB = (this.wingB || 0) + (b - (this.wingB || 0)) * Math.min(1, dt * 5); this.wingN.setPos(0, ZIP_HANG, 0); this.wingN.setRot(-0.3 + Math.sin(t * 5) * 0.02, 0, -this.wingB); this.wingN.setScale(0.25 + 0.75 * e, 0.3 + 0.7 * e, 0.6 + 0.4 * e); if (k <= 0 && !wing) { this.root.remove(this.wingN); this.wingN = null; } }
      this.wingYaw = s.yaw;
    }
    if (!!this.zipN !== (s.anim === ANIM.zip && !wingOn(s.flags || 0))) {
      if (s.anim === ANIM.zip && !wingOn(s.flags || 0)) {
        this.zipN = new Node(this.game.assets.cached('ziptrolley', () => zipTrolley()), this.game.mats.flat);
        this.zipN.setPos(0, ZIP_HANG, 0); this.root.add(this.zipN);
      } else { this.root.remove(this.zipN); this.zipN = null; }
    }
    if (this.ring) this.ring.visible = !frozen;
    if (!frozen) { this.thawK = 0; this.crackK = 0; }
    r.visible = !(s.flags & FLAG.away) || Math.sin(t * 4) > 0;
  }

  // The face each frame: a passing expression if one is showing, else what fits the moment; blinks; and the
  // eyes taking whatever the head didn't turn to, with little glances now and then.
  updateFace(dt, s, frozen) {
    const F = this.face; if (!F || this.lod) return;
    if (this.ex) { this.ex.t -= dt; if (this.ex.t <= 0) this.ex = null; }
    let m = 'smile', l = 'open';
    const sp = s.speed || 0;
    if (frozen) { m = 'shout'; l = 'wide'; } // frozen mid-"whoa!", eyes wide
    else {
      if (s.anim === ANIM.zip || (s.anim === ANIM.sled && sp > 10)) { m = 'grin'; l = 'wide'; } // wheee
      else if (s.block) { m = 'flat'; l = 'relax'; }
      else if (s.warmth < 0.3) { m = Math.sin(this.t * 23) > 0 ? 'wince' : 'flat'; l = 'relax'; } // teeth chattering
      else if (this.sprayHitT > 0) { m = 'wince'; l = 'half'; }
      else if (sp > 7.5 && s.grounded) m = 'grin';
      else if (s.crouch) m = 'flat';
      if (this.ex) { m = this.ex.m; l = this.ex.l; }
    }
    // a blink every couple of seconds (now and then a double one); never while frozen in the ice
    if (!frozen && l !== 'closed') {
      this.blinkT -= dt;
      if (this.blinkT <= 0 && this.blinkP < 0) { this.blinkP = 0; this.blinkT = Math.random() < 0.18 ? 0.3 : 2 + Math.random() * 3.6; }
    } else this.blinkP = -1;
    if (this.blinkP >= 0) {
      this.blinkP += dt / 0.15;
      const p = this.blinkP;
      if (p >= 1) this.blinkP = -1;
      else l = p < 0.22 ? (l === 'wide' ? 'open' : 'half') : p < 0.62 ? 'closed' : 'half';
    }
    if (F.lid !== l) { F.lid = l; F.lidN.geo = F.lids[l]; }
    if (F.mouthN && F.mouth !== m) { F.mouth = m; F.mouthN.geo = F.mouths[m]; }
    this.gazeT -= dt;
    if (this.gazeT <= 0) { this.gazeT = 0.6 + Math.random() * 2.2; this.gaze = Math.random() < 0.6 ? [0, 0] : [(Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 0.2]; }
    const rest = this.lookRest || [0, 0];
    const gy = this.gazeS[0].step(frozen ? 0 : clamp(rest[0] + this.gaze[0], -0.4, 0.4), dt);
    const gp = this.gazeS[1].step(frozen ? 0 : clamp(rest[1] + this.gaze[1], -0.25, 0.25), dt);
    for (const e of F.eyes) e.n.setRot(e.rot[0] + gp, e.rot[1] + gy, e.rot[2]);
  }

  // Standing about: now and then a little something (a look round, a glance over the shoulder, a stretch,
  // kicking the snow, bouncing on the toes, rubbing cold hands, tapping a foot; penguins flap, snowmen sway),
  // so nobody stands like a statue.
  fidget(dt, s) {
    this.fidLook = null;
    if (s.charge > 0 || s.block || s.crouch || !s.grounded) return;
    this.idleT += dt;
    if (!this.fid) {
      if (this.idleT < this.nextFid) return;
      const list = ['look', 'look', 'glance', 'stretch', 'kick', 'bounce', s.warmth < 0.6 ? 'rub' : 'tap'];
      if (this.style.waddle) list.push('flap', 'flap');
      if (this.style.hop) list.push('sway', 'sway');
      this.fid = list[(Math.random() * list.length) | 0]; this.fidT = 0; this.fidSide = Math.random() < 0.5 ? -1 : 1; this.kicked = false;
      this.fidDur = { look: 2.2, glance: 1.4, stretch: 2.0, kick: 1.1, bounce: 1.3, rub: 2.2, tap: 1.6, flap: 1.2, sway: 1.8 }[this.fid];
    }
    this.fidT += dt;
    const u = this.fidT / this.fidDur, e = envelope(u, 0.18, 0.28), sd = this.fidSide, t = this.t, r = this.root;
    switch (this.fid) {
      case 'look': this.fidLook = [sd * 0.95 * e, -0.06 * e]; break;
      case 'glance': this.fidLook = [sd * 1.25 * e, 0.08 * e]; this.body.setRot(this.body.rot[0], this.body.rot[1] + sd * 0.35 * e, this.body.rot[2]); break;
      case 'stretch': { // arms up, up on the toes, a big yawn
        const k = envelope(u, 0.3, 0.35);
        this.armL.setRot(-2.7 * k, 0, -0.35 * k); this.armR.setRot(-2.7 * k, 0, 0.35 * k);
        this.body.setScale(this.body.scale[0] * (1 - 0.02 * k), this.body.scale[1] * (1 + 0.05 * k), this.body.scale[2] * (1 - 0.02 * k));
        this.head.setRot(this.head.rot[0] - 0.3 * k, this.head.rot[1], this.head.rot[2]); r.pos[1] += 0.03 * k;
        if (u > 0.3 && u < 0.75) this.express('shout', 'closed', 0.1, 1);
        break;
      }
      case 'kick': { // scuff the snow with one foot
        const leg = sd < 0 ? this.legL : this.legR, k = hump(Math.min(1, u * 1.4));
        leg.setRot(-0.95 * k + 0.25 * hump(Math.min(1, u * 2.8)), 0, 0);
        this.armL.setRot(this.armL.rot[0], 0, this.armL.rot[2] - 0.25 * k); this.armR.setRot(this.armR.rot[0], 0, this.armR.rot[2] + 0.25 * k);
        if (!this.kicked && u > 0.45) {
          this.kicked = true;
          const E = this.game.effects, ox = Math.sin(s.yaw) * 0.45 + Math.cos(s.yaw) * 0.12 * -sd, oz = Math.cos(s.yaw) * 0.45 - Math.sin(s.yaw) * 0.12 * -sd;
          if (E && E.puff && this.root.visible && !this.lod) E.puff(s.x + ox, s.y + 0.05, s.z + oz, 0.25, 5);
        }
        break;
      }
      case 'bounce': r.pos[1] += Math.abs(Math.sin(u * Math.PI * 6)) * 0.05 * e; this.armL.setRot(0.25 * e, 0, -0.2); this.armR.setRot(0.25 * e, 0, 0.2); break;
      case 'rub': { // cold hands, rubbed together in front
        const w = Math.sin(t * 18) * 0.1 * e;
        this.armL.setRot(-1.1 * e, 0, 0.55 * e + w); this.armR.setRot(-1.1 * e, 0, -0.55 * e + w);
        this.head.setRot(this.head.rot[0] + 0.15 * e, this.head.rot[1], this.head.rot[2]);
        this.express('flat', 'relax', 0.1, 1);
        break;
      }
      case 'tap': { const leg = sd < 0 ? this.legL : this.legR; leg.setRot(-0.22 * Math.abs(Math.sin(t * 9)) * e, 0, 0); break; }
      case 'flap': { const f = (0.5 + 0.5 * Math.abs(Math.sin(t * 15))) * e; this.armL.setRot(0, 0, -0.15 - 0.9 * f); this.armR.setRot(0, 0, 0.15 + 0.9 * f); r.pos[1] += 0.03 * f; break; }
      case 'sway': r.rot[2] += Math.sin(u * Math.PI * 2) * 0.1 * e; this.head.setRot(this.head.rot[0], this.head.rot[1], this.head.rot[2] - Math.sin(u * Math.PI * 2) * 0.08 * e); break;
    }
    if (u >= 1) { this.fid = null; this.fidLook = null; this.idleT = 0; this.nextFid = 3.5 + Math.random() * 5; }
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

  dispose() { if (this.root.parent) this.root.parent.remove(this.root); if (this.mob) this.mob.dispose(); }
}

let petMat = null;
export function makePetNode(game, id) {
  // pets share the character shader so sculpted ones (the mini yeti) get soft fur, skin and glossy eyes
  petMat ||= new Material({ toon: 0, rim: 1, spec: 0.12, char: 1, edge: PALE_EDGE });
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

