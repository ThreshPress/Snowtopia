// Turns the shared layout into renderable chunks, animated set pieces and loot visuals.
import { falls, rockFace, lid, room, skyglass, tarnPt, glassFish } from '../assets/procedural/aurora.js';
import { TOP_Y, onOutlet } from '../../../shared/world/aurora.js';
import { sweetGeo } from '../assets/procedural/humbug.js';
import { GB, EMIT, GQ, withQuality } from '../engine/geometry.js';
import { Node, Material, Instanced } from '../engine/scene.js';
import { DECK } from '../assets/procedural/sled.js';
import { settle } from '../assets/procedural/settle.js';
import { m4, hexToRgb } from '../engine/math3d.js';
import { dropSmall } from '../engine/weld.js';
import { getTerrain, LAKE, shorePt, ISLAND, ICE_Y, RIVER, outerHeight, edgeDist, FJORD } from '../../../shared/world/terrain.js';
import { zipPoint } from '../../../shared/world/zipline.js';
import { zipTrolley } from '../game/CharacterView.js';
import { getLayout } from '../../../shared/world/layout.js';
import { WORLD_HALF, NORTH } from '../../../shared/constants.js';
import { landBlock, BLOCKS, pineSpots, pineMid, pineFar, pineClump } from '../assets/procedural/slopes.js';
import { EAST, resortK } from '../../../shared/world/slopes.js';
import { buildTerrainChunk, CHUNKS, CHUNKS_Z, buildOuterTerrain } from './terrainMesh.js';
import { rng } from '../../../shared/math.js';
import { pole, BUILDERS, lightsAlong, pineTier, tierShape, stripedPole } from '../assets/procedural/props.js';
import { tube } from '../assets/procedural/sculpt.js';
import { buildPresent, buildChest, buildSnowflake, buildShard, buildPet, skyPresent, star } from '../assets/procedural/items.js';
import { C } from '../assets/palette.js';

const TAU = Math.PI * 2;
// crease angles: higher = rounder. Boxes (90 deg edges) stay crisp under 80.
const SMOOTH = { hbPillar: 42, hbRock: 42, hbCandle: 42, hbBridge: 60, moose: 70, caveMouth: 70, yetiPrint: 60, logPile: 55, bank: 85, drift: 85, lump: 85, burrow: 60, tuft: 20, pebbles: 40, pine: 80, rock: 42, snowman: 80, candyCane: 70, lollipop: 70, crystal: 30, presentPile: 40, campfire: 60, treehouse: 60, cave: 42, rockPillar: 42, mesa: 42, plateau: 42, plinth: 42, geyser: 50, belfry: 40 };
const yieldFrame = () => new Promise((r) => setTimeout(r, 0));
// how far under the cable somebody on the chairlift is (their feet; the seat is DECK above that)
export const CHAIR = 1.55 + DECK;

// the village in squares of 30 metres (v0.41; they were 60): fewer things drawn that aren't in view, and each square
// changes to its lighter build on its own
const PATCHES = 10, PATCH = (WORLD_HALF * 2) / PATCHES, ROWS = Math.round((WORLD_HALF - NORTH) / PATCH), inPatch = (v, o, n) => Math.max(0, Math.min(n - 1, Math.floor((v - o) / PATCH)));
const patchAt = (x, z) => inPatch(z, NORTH, ROWS) * PATCHES + inPatch(x, -WORLD_HALF, PATCHES), newLayers = () => ({ main: new GB(), ice: new GB(), cave: new GB(), inside: new GB() });

const WEST = 60; // (this side of here, most of Mount Marzipan is drawn in one go: buildMarzipan)
export class WorldView {
  constructor(renderer, assets, quality = 'medium', soft) {
    this.r = renderer; this.assets = assets; this.quality = quality;
    this.soft = soft ?? (quality === 'low' ? 0 : 1); // bevelled, rounded scenery to match the characters (App.softWorld)
    this.T = getTerrain(); this.L = getLayout();
    this.root = new Node();
    this.mats = {
      terrain: new Material({ sparkle: 0.7, castShadow: false, toon: 0, rim: 0.1, snow: 1, ground: true, noFade: true }), // the ground never dissolves near the camera
      props: new Material({ toon: 0.06, rim: 0.4, snow: 0.6 }),
      ice: new Material({ spec: 0.4, sparkle: 0.3, toon: 0.05, rim: 0.4, blocks: 1, tint: [0.76, 0.88, 1.0] }), // packed ice: solid, not glowing
      cave: new Material({ cull: false, toon: 0.05, noFade: true }),
      inside: new Material({ amb: 0.42, toon: 0.03, rim: 0.2, spec: 0.12, noFade: true }), // the camera is often close to a wall or ceiling indoors
      lake: new Material({ spec: 0.7, sparkle: 0.45, transparent: true, alpha: 0.82, castShadow: false, depthWrite: true, ice: [0.3, 0.12] }), // cracks inside the ice (see Material.ice)
      flame: new Material({ unlit: true, castShadow: false }),
      far: new Material({ castShadow: false, receiveShadow: false }),
      barrier: new Material({ transparent: true, alpha: 0.4, spec: 0.5, castShadow: false, depthWrite: false, cull: false, toon: 0, rim: 0.5 }),
    };
    this.chests = new Map(); this.presentIdx = new Map(); this.collectibles = new Map();
    this.fires = []; this.smoke = []; this.fish = []; this.time = 0;
    this.treeLit = false; this.arena = null;
  }

  geo(gb, o) { return this.r.geometry(gb.pack(), o); }
  setArena(on) { if (this.barriers) this.barriers.visible = !!on; }
  node(gb, mat, parent = this.root) { if (!gb.count) return null; const n = new Node(this.geo(gb, { shadow: mat.castShadow }), mat); n.static = true; parent.add(n); return n; }

  // One prop onto its patch's layers. far: the lighter build (no bevels, fewer sides, nothing smaller than a hand).
  putProp(Ls, p, far, parts) {
    const b = BUILDERS[p.type], ext = this.assets && this.assets.propOverride(p.type, p), st = {};
    for (const k in Ls) { st[k] = Ls[k].count; Ls[k].pushT(p.x, p.y, p.z, p.rot || 0); }
    // soft world: bevelled boxes and rims, thick rounded roofs, branchy pines (not on Graphics: Low)
    if (ext) Ls.main.merge(ext); else withQuality(far ? { bevel: 0, seg: 0.65, far: 1 } : { bevel: this.soft }, () => b(Ls, p));
    for (const k in Ls) Ls[k].pop();
    // snow piles are height maps above a flat base: drape them onto the real ground so every edge meets it
    if (!ext) { settle(Ls.main, st.main, p, this.T); settle(Ls.ice, st.ice, p, this.T); }
    if (far) for (const k in Ls) dropSmall(Ls[k], 0.2, st[k]);
    Ls.main.smoothNormals(SMOOTH[p.type] ?? 50, st.main); for (const k of ['ice', 'inside']) if (Ls[k].count > st[k]) Ls[k].smoothNormals(50, st[k]);
    if (parts) { // (the box round it, so only what's really beside the camera has to dissolve out of its way)
      const B = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; for (const k in Ls) { const P = Ls[k].p; for (let i = st[k] * 3; i < P.length; i += 3) for (let j = 0; j < 3; j++) { const v = P[i + j]; if (v < B[j]) B[j] = v; if (v > B[j + 3]) B[j + 3] = v; } }
      if (B[0] < 1e9) parts.push(...B);
    }
  }
  // How far things are drawn, and from how far off the lighter build will do, at each Graphics setting
  setQuality(q) {
    this.quality = q; const lo = q === 'low', hi = q === 'high';
    // (the ice-block castle is a landmark: drawn far enough that the fog has it before it dissolves, v0.19; and the rooms
    // of the walk-in buildings far enough that you never see through an open doorway)
    const D = { main: lo ? 110 : hi ? 175 : 145, ice: 330, cave: 140, inside: lo ? 55 : 80 };
    for (const Q of this.patches) for (const k in Q.nodes) { Q.nodes[k].maxDist = D[k]; Q.nodes[k].loAt = lo ? 14 : hi ? 36 : 28; }
  }
  // Graphics went up from a plainer setting while playing: the village gets its soft, rounded build after all, a patch at
  // a time and a few thousandths of a second a frame, nearest to the camera first. (Until v0.41 that waited for a restart:
  // an iPad set to High kept its plain trees.)
  async soften() {
    if (this.soft || this.softening) return; this.softening = true; this.soft = 1;
    const rest = this.patches.map((Q, k) => ({ Q, x: -WORLD_HALF + (k % PATCHES + 0.5) * PATCH, z: NORTH + (Math.floor(k / PATCHES) + 0.5) * PATCH })).filter((e) => e.Q.props.length);
    while (rest.length) {
      const c = this.eye || [0, 0, 0]; rest.sort((a, b) => Math.hypot(b.x - c[0], b.z - c[2]) - Math.hypot(a.x - c[0], a.z - c[2])); const { Q } = rest.pop(), near = newLayers(); let t = performance.now();
      for (const p of Q.props) { this.putProp(near, p, false); if (performance.now() - t > 5) { await new Promise((r) => requestAnimationFrame(r)); t = performance.now(); } }
      for (const k in Q.nodes) { if (!near[k].count) continue; await new Promise((r) => requestAnimationFrame(r)); const n = Q.nodes[k], old = n.geo; n.geo = this.geo(near[k]); this.r.deleteGeometry(old); }
    }
    this.softening = false;
  }

  async build(progress = () => {}) {
    const T = this.T, L = this.L;
    // terrain chunks
    for (let cj = 0; cj < CHUNKS_Z; cj++) for (let ci = 0; ci < CHUNKS; ci++) {
      const n = this.node(buildTerrainChunk(T, ci, cj), this.mats.terrain);
      if (n) { n.order = -1; n.fixed = true; }
    }
    progress(0.12, 'Shaping snowdrifts'); await yieldFrame();
    this.buildLake(); this.buildShores(); this.buildAurora(); this.buildFar(); this.buildFjord(); this.buildZipline();
    // props merged per patch + layer, twice over: as they look close by, and lighter for further off
    const layers = this.patches = []; const special = new Set(['giantTree', 'snowman', 'target', 'barrier']);
    for (let k = 0; k < PATCHES * ROWS; k++) layers.push({ props: [], near: null, far: newLayers(), nodes: {} });
    for (const p of L.props) if (BUILDERS[p.type] && !(special.has(p.type) && (p.type !== 'snowman' || p.react))) layers[patchAt(p.x, p.z)].props.push(p);
    let done = 0;
    for (const Q of layers) {
      Q.near = newLayers(); Q.parts = [];
      for (const p of Q.props) {
        this.putProp(Q.near, p, false, Q.parts); this.putProp(Q.far, p, true);
        if (p.type === 'campfire') this.fires.push(p);
        if ((p.type === 'cottage' || p.type === 'gingerHouse') && p.lit !== false && !p.old) {
          const cx = p.w * 0.22, cz = -p.d * 0.18, c = Math.cos(p.rot), s = Math.sin(p.rot);
          if (p.type === 'cottage') this.smoke.push([p.x + cx * c + cz * s, p.y + p.wallH + p.roofH * 1.15 + 0.6, p.z - cx * s + cz * c]);
        }
        if (p.type === 'logCabin') { const cx = -p.w * 0.26, cz = -p.d * 0.15, c = Math.cos(p.rot), s = Math.sin(p.rot); this.smoke.push([p.x + cx * c + cz * s, p.y + p.wallH + p.roofH * 1.15 + 1.1, p.z - cx * s + cz * c]); }
        if (p.type === 'workshop') { for (const sx of [-1, 1]) { const lx = sx * p.w * 0.3, lz = -p.d * 0.2, c = Math.cos(p.rot), s = Math.sin(p.rot); this.smoke.push([p.x + lx * c + lz * s, p.y + p.wallH + p.roofH * 1.3 + 1.5, p.z - lx * s + lz * c]); } }
        if (++done % 60 === 0) { progress(0.12 + 0.6 * (done / L.props.length), 'Building the village'); await yieldFrame(); }
      }
    }
    // chairlift cables
    const lift = L.lift, home = layers[patchAt(...lift.base)], lcs = [home.near.main, home.far.main];
    this.liftPath = [];
    const pts = [[lift.base[0] + 2.2, lift.y0 + 3.4, lift.base[1]], ...lift.towers.map((t) => [t.x, t.y + 8.9, t.z]), [lift.top[0] + 2.2, lift.y1 + 3.4, lift.top[1]]];
    for (const side of [-1.6, 1.6]) {
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1];
        const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], len = Math.hypot(dx, dy, dz);
        const mid = [(a[0] + b[0]) / 2 + side, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
        const yaw = Math.atan2(dx, dz), pitch = -Math.asin(dy / len);
        for (const lc of lcs) { lc.pushT(mid[0], mid[1], mid[2], yaw, pitch); lc.box(0, -0.02, 0, 0.04, 0.04, len, C.iron, { jitter: 0 }); lc.pop(); }
      }
    }
    this.liftPts = pts; this.riders = [];
    layers.forEach((Q, k) => {
      const x0 = -WORLD_HALF + (k % PATCHES) * PATCH, z0 = NORTH + Math.floor(k / PATCHES) * PATCH;
      // (inside the walk-in buildings: the indoor material, less sky light; the inner walls are in there too)
      for (const [name, mat] of [['main', this.mats.props], ['ice', this.mats.ice], ['cave', this.mats.cave], ['inside', this.mats.inside]]) {
        const n = this.node(Q.near[name], mat); if (!n) continue; Q.nodes[name] = n; n.fixed = true; n.parts = Float32Array.from(Q.parts);
        if (Q.far[name].count) { n.lo = this.geo(Q.far[name]); n.box = [x0, z0, x0 + PATCH, z0 + PATCH]; }
      }
      Q.near = Q.far = null; // (over on the graphics chip now)
    });
    this.setQuality(this.quality);
    // ice curtains that seal the arena gates: shown in battles only
    this.barriers = new Node(); this.barriers.visible = false; this.root.add(this.barriers);
    const bg = new GB();
    for (const p of L.props) if (p.type === 'barrier') { bg.pushT(p.x, p.y, p.z, p.rot || 0); BUILDERS.barrier({ main: bg }, p); bg.pop(); }
    this.node(bg, this.mats.barrier, this.barriers);
    progress(0.78, 'Decorating the Great Tree'); await yieldFrame();
    withQuality({ bevel: this.soft }, () => { this.buildTree(); this.buildDynamic(); this.buildLoot(); this.buildSigns(); });
    progress(0.9, 'Wrapping presents'); await yieldFrame();
    // (from the top of Mount Marzipan the village is a kilometre off: none of its odds and ends need drawing from there)
    for (const n of this.root.children) if (!n.maxDist && n.mat && n.mat !== this.mats.terrain && !(this.woods && this.woods.all.has(n))) n.maxDist = 620;
  }

  buildLake() {
    const g = new GB(), bed = new GB(), seg = 112;
    const pt = (a, k, y) => { const [x, z] = shorePt(a, k); return [x, y, z]; };
    // the ice: clear in the middle, frostier toward the shore (rings, so the colour fades smoothly; one colour
    // per ring, since alternating wedges showed as pie slices). Its cracks, bubbles and skate trails are drawn
    // inside it by the ice shading (Material.ice), so they sit in the ice rather than on it.
    const rings = [[0, [0.4, 0.64, 0.8]], [0.5, [0.42, 0.66, 0.81]], [0.8, [0.47, 0.7, 0.84]], [0.92, [0.66, 0.82, 0.92]], [0.965, [0.86, 0.93, 0.98]], [0.99, [0.88, 0.94, 0.98]]];
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * TAU, b = ((i + 1) / seg) * TAU, y = ICE_Y + 0.025;
      for (let r = 0; r < rings.length - 1; r++) {
        const [k0, c0] = rings[r], [k1, c1] = rings[r + 1];
        if (k0 === 0) { g.vert(LAKE.x, y, LAKE.z, 0, 1, 0, ...c0); g.vert(...pt(b, k1, y), 0, 1, 0, ...c1); g.vert(...pt(a, k1, y), 0, 1, 0, ...c1); continue; }
        const A0 = pt(a, k0, y), B0 = pt(b, k0, y), A1 = pt(a, k1, y), B1 = pt(b, k1, y);
        g.vert(...A0, 0, 1, 0, ...c0); g.vert(...B0, 0, 1, 0, ...c0); g.vert(...B1, 0, 1, 0, ...c1);
        g.vert(...A0, 0, 1, 0, ...c0); g.vert(...B1, 0, 1, 0, ...c1); g.vert(...A1, 0, 1, 0, ...c1);
      }
      bed.tri([LAKE.x, ICE_Y - 1.3, LAKE.z], pt(b, 0.955, ICE_Y - 1.0), pt(a, 0.955, ICE_Y - 1.0), [0.12, 0.34, 0.5]);
      bed.quad(pt(a, 0.955, ICE_Y - 1.0), pt(b, 0.955, ICE_Y - 1.0), pt(b, 0.985, ICE_Y + 0.015), pt(a, 0.985, ICE_Y + 0.015), [0.2, 0.45, 0.6]);
    }
    skyglass(this.tarnG = new GB(), bed); // (and Skyglass's, up on its cliff: one bed for the two of them)
    // the bed is unlit (it sits under the ice) but must not glow: unlit surfaces feed the bloom by default
    const bedN = this.node(bed, new Material({ unlit: true, castShadow: false, receiveShadow: false, glow: 0 }));
    if (bedN) bedN.order = -2;
    const ln = this.node(g, this.mats.lake);
    void ln;
    // fish under the ice
    const fg = new GB();
    fg.sphere(0, 0, 0, 0.3, '#ff9f43', { detail: 0, sx: 0.5, sy: 0.7, sz: 1.3 });
    fg.pushT(0, 0, -0.42, 0, 0, Math.PI / 4).box(0, -0.12, 0, 0.04, 0.24, 0.24, '#ff7f2a', { jitter: 0 }).pop();
    this.fishMesh = new Instanced(this.geo(fg), new Material({ castShadow: false, receiveShadow: false }), 16);
    this.fishMesh.count = 14;
    for (let i = 0; i < 14; i++) this.fish.push({ r: 0.15 + (i * 0.37) % 0.65, a: i * 0.9, sp: 0.15 + (i % 4) * 0.05, y: ICE_Y - 0.45 - (i % 3) * 0.18, col: [[1, 0.6, 0.25], [1, 0.85, 0.3], [0.5, 0.75, 1], [1, 0.45, 0.6]][i % 4] });
    this.root.add(this.fishMesh);
    void RIVER;
  }

  // Snow blown up along the edge of the lake and round its island (v0.41). The ground is made of triangles two and a half
  // metres long, so where it dipped under the ice the shore was a row of dark blue teeth. A soft, wandering bank a few
  // centimetres deep lies over that now: up on the ground on one side, tucked under the ice on the other.
  buildShores() {
    const T = this.T, col = [hexToRgb(C.snowShade), hexToRgb(C.snow), hexToRgb(C.snow)], wob = (a, k) => Math.sin(a * 5 + k) * 0.5 + Math.sin(a * 11 + k * 2.3) * 0.3 + Math.sin(a * 23 + k * 4.1) * 0.2;
    // at(a, t, w): the point t of the way from the ice (0) to the ground (1) at angle a, on a bank w times as wide
    const all = new GB(), bank = (n, rows, at, over = false, ICE_Y = -1, T = this.T) => { // (over: right up and over the top, for the island)
      const g = new GB(), P = [], ang = (i) => (i / n) * TAU, W = [];
      // where a stream runs in there's no bank: it narrows to nothing either side. Where a hillside comes down it stays low
      const open = Array.from({ length: n }, (_, i) => { const q = at(ang(i), 1, 1); return T.surfaceAt(...q) === 'ice' || T.heightAt(...q) < ICE_Y - 0.1; });
      const high = Array.from({ length: n }, (_, i) => { let t = over ? 1 : 0.45; while (t < 1 && T.heightAt(...at(ang(i), t, 1)) < ICE_Y + 0.45) t += 0.05; return Math.min(1, t); });
      for (let i = 0; i < n; i++) { let far = 5; for (let k = -5; k <= 5; k++) if (open[(i + k + n) % n]) far = Math.min(far, Math.abs(k)); const w = Math.min(1, far / 5); W.push({ w: w * w * (3 - 2 * w), h: Math.min(...[-2, -1, 0, 1, 2].map((k) => high[(i + k + n) % n])) }); }
      for (let i = 0; i <= n; i++) { const a = ang(i), { w, h: top } = W[i % n], R = []; for (let j = 0; j <= rows; j++) { const t = (j / rows) * top, [x, z] = at(a, t, w), h = T.heightAt(x, z); R.push([x, j === 0 ? ICE_Y - 0.03 : j === rows ? h - 0.05 : Math.max(h, ICE_Y + 0.02) + 0.07 * w, z]); } R.free = w > 0.01; P.push(R); }
      for (let i = 0; i < n; i++) { const A = P[i], B = P[i + 1]; if (!A.free && !B.free) continue; for (let j = 0; j < rows; j++) { const c0 = col[Math.min(2, j)], c1 = col[Math.min(2, j + 1)]; g.tri3(A[j], A[j + 1], B[j], c0, c1, c0); g.tri3(B[j], A[j + 1], B[j + 1], c0, c1, c1); } }
      for (let i = 0; i < g.n.length; i += 9) if (g.n[i + 1] < 0) { for (const V of [g.p, g.n]) for (let k = 0; k < 3; k++) { const v = V[i + 3 + k]; V[i + 3 + k] = V[i + 6 + k]; V[i + 6 + k] = v; } for (let k = 0; k < 4; k++) { const o = (i / 3) * 4, v = g.c[o + 4 + k]; g.c[o + 4 + k] = g.c[o + 8 + k]; g.c[o + 8 + k] = v; } for (let k = 0; k < 9; k++) g.n[i + k] = -g.n[i + k]; }
      g.smoothNormals(80); for (const k of ['p', 'n', 'c']) for (const v of g[k]) all[k].push(v); // (all three banks in one go)
    };
    bank(210, 5, (a, t, w) => { const k = 0.96 + (-0.055 + 0.014 * wob(a, 1) + t * (0.135 + 0.012 * wob(a, 2))) * w; return shorePt(a, k); });
    // (and Skyglass's, up over the falls: there the ground is level with the ice, so it's a low rim of drifted snow)
    bank(120, 4, (a, t, w) => tarnPt(a, 0.93 + 0.012 * wob(a, 6) + t * (0.17 + 0.03 * wob(a, 7)) * w), true, TOP_Y - 0.02, { surfaceAt: (x, z) => (onOutlet(x, z) ? 'ice' : 'snow'), heightAt: () => TOP_Y + 0.03 });
    bank(48, 5, (a, t) => { const r = 8.3 + 0.5 * wob(a, 3) - t * 4; return [ISLAND.x + Math.cos(a) * r, ISLAND.z + Math.sin(a) * r]; }, true);
    const m = this.node(all, this.mats.terrain); if (m) m.fixed = true;
  }

  // The east end of the lake (v0.49): the cliff, the frozen falls, Skyglass on top and the room behind the ice
  // (assets/procedural/aurora.js). Each is one mesh with a lighter one for further off.
  buildAurora() {
    const both = (f) => withQuality({ bevel: this.soft }, () => f(1)), far = (f) => withQuality({ bevel: 0, seg: 0.65, far: 1 }, () => f(0)), add = (geo, lo, mat, o = {}) => { const n = new Node(geo, mat); n.static = true; n.fixed = true; if (lo) { n.lo = lo; n.box = [118, 25, 150, 86]; n.loAt = 40; } /* (the lighter build from across the lake) */ Object.assign(n, o); this.root.add(n); return n; };
    this.mats.falls = new Material({ glacier: true, snow: 0.3, spec: 0.8, receiveShadow: false });
    const rock = (k) => { const g = new GB(); rockFace(g, k); return this.geo(g.smoothNormals(50)); }, snow = (k) => { const g = new GB(); lid(g, k); return this.geo(g.smoothNormals(70)); }, at = [119, 5, 48], ice = (S) => this.r.geometry(S.pack(at));
    this.aurora = { rock: add(both(rock), far(rock), this.mats.cliff = this.mats.props.clone({ noFade: true })), lid: add(both(snow), far(snow), this.mats.terrain), falls: add(ice(falls(1)), ice(falls(0)), this.mats.falls, { loAt: 50 }), room: add(ice(room()), null, new Material({ glacier: true, snow: 0.35, spec: 0.8, castShadow: false, receiveShadow: false }), { maxDist: 46 }) };
    this.aurora.falls.setPos(...at); this.aurora.room.setPos(...at);
    this.mats.tarn = this.mats.lake.clone({ alpha: 0.78, ice: [0.24, 0.02] }); this.node(this.tarnG, this.mats.tarn); this.tarnG = null;
  }

  // The land beyond the playable edge: the same snowfields, drifts and mountain range carry on into the haze,
  // with a forest just past the edge thinning out up the far slopes. Seen, never walked on.
  buildFar() {
    for (const g of buildOuterTerrain(this.T)) { const n = this.node(g, this.mats.terrain); if (n) { n.order = -1; n.fixed = true; } }
    // forest: instanced low-poly pines (two levels of detail), placed deterministically
    const near = new GB(), far = new GB();
    // three levels of detail: the tree line right at the edge looks like the pines inside (about 120 triangles),
    // then about 50, then 12 far up the slopes
    const edge = new GB();
    edge.cyl(0, 0, 0, 0.22, 0.36, 1.5, 6, C.bark, { caps: false });
    edge.lathe(0, 1.0, 0, [[0, 0.2], [2.05, 0]], 7, C.pine);
    [[1.0, 2.05, 2.1, C.pine], [2.35, 1.65, 1.9, C.pineLight], [3.6, 1.22, 1.7, C.pineTeal], [4.7, 0.78, 1.5, C.pine]].forEach(([y, r, h, col], i) => {
      edge.lathe(0, y, 0, [[r, 0], [r * 0.78, h * 0.28], [r * 0.38, h * 0.68], [0, h]], 7, col, { a0: i * 0.45 });
      if (i !== 1) edge.lathe(0, y + h * 0.34, 0, [[r * 0.7, 0.07], [r * 0.34, h * 0.4], [0, h * 0.68]], 7, C.snow);
    });
    edge.smoothNormals(70);
    near.cyl(0, 0, 0, 0.25, 0.4, 1.6, 5, C.bark, { caps: false });
    near.lathe(0, 1.1, 0, [[0, 0.25], [2.2, 0]], 7, C.pine);
    [[1.1, 2.2, 2.6, C.pine], [2.9, 1.65, 2.3, C.pineTeal], [4.5, 1.05, 2.1, C.pineLight]].forEach(([y, r, h, col], i) => {
      near.lathe(0, y, 0, [[r, 0], [0, h]], 7, col);
      if (i !== 1) near.lathe(0, y + h * 0.4, 0, [[r * 0.5, 0.06], [0, h * 0.62]], 7, C.snow);
    });
    far.lathe(0, 0.4, 0, [[2.0, 0], [0, 6.8]], 6, C.pine); far.lathe(0, 3.6, 0, [[1.05, 0.05], [0, 3.65]], 6, C.snow);
    near.smoothNormals(60); far.smoothNormals(60);
    const mat = this.mats.farTrees || (this.mats.farTrees = new Material({ toon: 0.06, rim: 0.4, snow: 0.5, castShadow: false }));
    const lowQ = this.quality === 'low', rand = rng(9071), spots = [[], [], []];
    const E = WORLD_HALF, EZ = (WORLD_HALF - NORTH) / 2, CZ = (WORLD_HALF + NORTH) / 2, M = new Float32Array(16);
    // walk outward in rings; dense right past the edge (the forest edge you can't get through), sparse and far up the slopes
    for (let d = 7; d < 260; d += d < 45 ? 8 : 13) {
      const step = d < 45 ? 8.5 : 15 + d * 0.05;
      for (let side = 0; side < 4; side++) {
        const o = (side % 2 ? EZ : E) + d, far2 = (side % 2 ? E : EZ) + d;
        for (let w = -o; w < o; w += step * (lowQ ? 1.6 : 1)) {
          const jw = w + (rand() - 0.5) * step * 0.8, jd = far2 + (rand() - 0.5) * (d < 50 ? 5 : 10);
          const [x, z] = side === 0 ? [jw, CZ + jd] : side === 1 ? [jd, CZ - jw] : side === 2 ? [-jw, CZ - jd] : [-jd, CZ + jw];
          const ed = edgeDist(x, z);
          if (ed < 6 || rand() < (d < 45 ? 0.15 : 0.25 + d / 600)) continue;
          const y = outerHeight(x, z), e = 3, sl = Math.hypot(outerHeight(x + e, z) - outerHeight(x - e, z), outerHeight(x, z + e) - outerHeight(x, z - e)) / (2 * e);
          if (sl > 0.55 || y > 95 || y < FJORD.sea + 9 || (x > 150 && resortK(x, z) > 0) || (x > 178 && z > EAST.z0 && z < EAST.z1)) continue; // bare cliffs and peaks, and not out on the fjord
          spots[d < 20 ? 2 : d < 50 ? 0 : 1].push([x, y - 0.3, z, 0.8 + rand() * 0.7, rand() * TAU, 0.85 + rand() * 0.3]);
        }
      }
    }
    spots.forEach((list, li) => {
      if (!list.length) return;
      // (in twelve wedges round the village, so the ones behind you aren't drawn)
      const geo = this.geo(li === 2 ? edge : li ? far : near, { shadow: false }), W = Array.from({ length: 12 }, () => []); for (const t of list) W[Math.floor(((Math.atan2(t[2], t[0]) / TAU + 1) % 1) * 12)].push(t);
      for (const w of W) {
        if (!w.length) continue; const inst = new Instanced(geo, mat, w.length), B = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
        w.forEach(([x, y, z, sc, ry, tint], i) => { m4.compose(M, x, y, z, 0, ry, 0, sc, sc * (0.9 + tint * 0.2), sc); inst.set(i, M, tint, tint, tint, 0); [x, y, z].forEach((v, k) => { B[k] = Math.min(B[k], v); B[k + 3] = Math.max(B[k + 3], v); }); });
        inst.count = w.length; inst.static = inst.fixed = true; inst.ball = { c: [(B[0] + B[3]) / 2, (B[1] + B[4]) / 2 + 4, (B[2] + B[5]) / 2], r: Math.hypot(B[3] - B[0], B[4] - B[1], B[5] - B[2]) / 2 + 10 };
        this.root.add(inst);
      }
    });
    this.buildMarzipan(); this.farTreeCount = spots[0].length + spots[1].length + spots[2].length;
  }

  // Mount Marzipan, east of the edge (v0.44: shared/world/slopes.js): its own ground, and its woods. Near you the pines are
  // proper ones; further off lighter ones; right across the valley, a little clump stands for four of them.
  buildMarzipan() {
    this.land = [];
    for (let j = 0; j < BLOCKS; j++) for (let i = 0; i < BLOCKS; i++) { const n = this.node(landBlock(i, j), this.mats.terrain); if (!n) continue; n.order = -1; n.fixed = true; const x = EAST.x0 + (EAST.x1 - EAST.x0) * (i + 0.5) / BLOCKS, z = EAST.z0 + (EAST.z1 - EAST.z0) * (j + 0.5) / BLOCKS; this.land.push({ n, x, z, near: n.geo, away: this.geo(landBlock(i, j, 1)) }); }
    const spots = pineSpots(this.T), lo = this.quality === 'low', CELL = 64, cells = new Map(), M = new Float32Array(16), K = (x, z, c) => Math.floor((x - EAST.x0) / c) * 1000 + Math.floor((z - EAST.z0) / c); this.woods = { cells: [], far: [], all: new Set() };
    const make = (list, geo, sc = 1, mat = this.mats.farTrees) => { const inst = new Instanced(geo, mat, list.length), B = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; list.forEach(([x, y, z, s, r, t], i) => { m4.compose(M, x, y, z, 0, r, 0, s * sc, s * sc * (0.9 + t * 0.2), s * sc); inst.set(i, M, t, t, t, 0); [x, y, z].forEach((v, k) => { B[k] = Math.min(B[k], v); B[k + 3] = Math.max(B[k + 3], v); }); }); inst.count = list.length; inst.static = inst.fixed = true; inst.ball = { c: [(B[0] + B[3]) / 2, (B[1] + B[4]) / 2 + 3, (B[2] + B[5]) / 2], r: Math.hypot(B[3] - B[0], B[4] - B[1], B[5] - B[2]) / 2 + 7 }; inst.visible = false; this.root.add(inst); this.woods.all.add(inst); return inst; };
    const geos = [this.geo(pineMid().smoothNormals(70), { shadow: false }), this.geo(pineFar().smoothNormals(60), { shadow: false }), this.geo(pineClump().smoothNormals(60), { shadow: false })]; const blocks = new Map();
    for (const s of spots) { const k = K(s[0], s[2], CELL); (cells.get(k) || cells.set(k, []).get(k)).push(s); const b = K(s[0], s[2], CELL * 4); (blocks.get(b) || blocks.set(b, []).get(b)).push(s); }
    for (const [, list] of cells) { const c = [0, 0]; for (const s of list) { c[0] += s[0] / list.length; c[1] += s[2] / list.length; } const b = Math.floor((c[0] - EAST.x0) / CELL / 4) * 1000 + Math.floor((c[1] - EAST.z0) / CELL / 4); this.woods.cells.push({ x: c[0], z: c[1], b, near: make(list, geos[lo ? 1 : 0]), far: make(list, geos[1]) }); }
    for (const [k, list] of blocks) { let x = 0, z = 0; for (const s of list) { x += s[0] / list.length; z += s[2] / list.length; } this.woods.far.push({ k, x, z, n: make(list.filter((_, i) => i % 4 === 0), geos[2], 1.05), list, mid: make(list, geos[1]), r: Math.max(...list.map((s) => Math.hypot(s[0] - x, s[2] - z))) }); }
    this.pineCount = spots.length;
    // from the old world (anywhere west of WEST) most of the mountain is always a long way off: that part of it in two pieces of
    // land and one of trees, rather than a couple of dozen (v0.44.1)
    const half = (a, b) => { let g = null; for (let j = a; j < b; j++) for (let i = 1; i < BLOCKS; i++) { const q = landBlock(i, j, 1); if (g) g.merge(q); else g = q; } const n = this.node(g, this.mats.terrain); n.order = -1; n.fixed = true; n.visible = false; return n; }; this.landWest = [half(0, BLOCKS / 2), half(BLOCKS / 2, BLOCKS)];
    const beyond = this.woods.far.filter((f) => f.x - f.r > WEST + 440); for (const f of beyond) f.beyond = true; this.woods.beyond = make(beyond.flatMap((f) => f.list.filter((_, i) => i % 4 === 0)), geos[2], 1.05); for (const f of this.woods.far) f.list = null;
  }
  // which trees of the mountain's woods to draw, from where the camera is
  woodsAt(p) {
    const W = this.woods; if (!W) return; const q = W.at || (W.at = [1e9, 0]); if (Math.hypot(p[0] - q[0], p[2] - q[1]) < 5) return; q[0] = p[0]; q[1] = p[2]; const lo = this.quality === 'low'; if (this.tree) this.tree.visible = Math.hypot(p[0], p[2]) < 620; const A = lo ? 60 : 105, B = lo ? 260 : 380, shut = new Set(), west = p[0] < WEST; for (const n of this.landWest) n.visible = west; W.beyond.visible = west; for (const b of this.land) { b.n.visible = !(west && b.x > EAST.x0 + (EAST.x1 - EAST.x0) / BLOCKS); b.n.geo = Math.hypot(b.x - p[0], b.z - p[2]) > 430 ? b.away : b.near; } for (const f of W.far) { if (west && f.beyond) { f.n.visible = f.mid.visible = false; shut.add(f.k); continue; } const d = Math.hypot(f.x - p[0], f.z - p[2]), v = d > B + 60; f.n.visible = v; f.mid.visible = !v && d > A + 45 + f.r; if (v || f.mid.visible) shut.add(f.k); } // (a whole block at once, once it's far enough off)
    for (const c of W.cells) { const d = Math.hypot(c.x - p[0], c.z - p[2]), on = !shut.has(c.b); c.near.visible = on && d < A; c.far.visible = on && d >= A && d < B + 140; }
  }

  // The frozen fjord north of Glacier Keep (v0.17), the view from Frostwatch Overlook: sea ice out to the far
  // mountains (cracked into plates and drifted with snow by the ice shading), icebergs locked into it, floes,
  // and a lighthouse on a rocky islet far out whose lamp lights up and sweeps its beam round at night.
  buildFjord() {
    const sea = new GB(), Y = FJORD.sea, E = WORLD_HALF, n = 8, x0 = -520, x1 = 520, z1 = 760;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const xa = x0 + (x1 - x0) * i / n, xb = x0 + (x1 - x0) * (i + 1) / n, za = E + (z1 - E) * j / n, zb = E + (z1 - E) * (j + 1) / n;
      sea.quad([xa, Y, zb], [xb, Y, zb], [xb, Y, za], [xa, Y, za], [0.62, 0.78, 0.9]);
    }
    this.mats.sea = new Material({ spec: 0.45, sparkle: 0.2, castShadow: false, receiveShadow: false, cull: false, ice: [0.055, 0.5, 0] }); // no deep layer: too far to see
    const sn = this.node(sea, this.mats.sea); if (sn) { sn.maxDist = 2000; sn.order = -1; }
    const bergs = new GB(), rand = rng(4417);
    const berg = (x, z, s) => {
      const tilt = rand() * TAU;
      bergs.cyl(x, Y - 0.5, z, 7.2 * s, 7.8 * s, 0.75, 11, C.iceDeep, { jitter: 0.12 }); // the blue rim where it meets the sea ice
      bergs.sphere(x, Y + 1.4 * s, z, 6.2 * s, C.iceLight, { detail: 1, sx: 1.35, sy: 0.75, sz: 1.0, jitter: 0.2 });
      bergs.sphere(x + Math.cos(tilt) * 2.4 * s, Y + 5.2 * s, z + Math.sin(tilt) * 2.4 * s, 3.6 * s, C.ice, { detail: 1, sx: 0.85, sy: 1.9, sz: 0.8, jitter: 0.26 });
      bergs.sphere(x - Math.cos(tilt) * 1.5 * s, Y + 4.3 * s, z - Math.sin(tilt) * 1.5 * s, 3.4 * s, C.snow, { detail: 1, sx: 1.2, sy: 0.55, sz: 1.1, jitter: 0.15 });
    };
    [[-16, 171, 0.6], [24, 183, 0.85], [-44, 200, 1.1], [58, 214, 1.3], [-82, 262, 2.0], [138, 286, 1.7], [-10, 330, 2.6], [150, 410, 3.0], [-150, 390, 2.8], [60, 470, 3.6], [-60, 520, 4.2]].forEach(([x, z, s]) => berg(x, z, s));
    // floes and pressure ridges of piled-up slabs
    for (let k = 0; k < 46; k++) {
      const d = 8 + Math.pow(rand(), 1.6) * 260, x = (rand() - 0.5) * (90 + d * 1.6), z = E + 6 + d;
      if (Math.abs(x) > 40 + (z - E) * 0.85) continue;
      const r = 1.2 + rand() * 3.5;
      bergs.pushT(x, Y, z, rand() * TAU, (rand() - 0.5) * 0.25, (rand() - 0.5) * 0.25);
      bergs.cyl(0, -0.15, 0, r, r * 1.08, 0.45, 7, k % 3 ? C.snow : C.iceLight, { jitter: 0.22 });
      bergs.pop();
    }
    // the lighthouse: a snowy rock islet, a red-and-white tower, a gallery and a lamp room that glows at night
    const lx = 112, lz = 352;
    bergs.sphere(lx, Y - 3, lz, 15, C.rock, { detail: 1, sx: 1.5, sy: 0.55, sz: 1.2, jitter: 0.22 });
    bergs.sphere(lx - 2, Y + 1.2, lz + 1, 11, C.snow, { detail: 1, sx: 1.45, sy: 0.38, sz: 1.15, jitter: 0.12 });
    stripedPole(bergs, lx, Y + 3.5, lz, 1.7, 19, C.red, C.white, 3.2);
    bergs.cyl(lx, Y + 22.4, lz, 2.4, 2.4, 0.35, 12, C.iron);
    bergs.cyl(lx, Y + 22.75, lz, 1.35, 1.35, 2.3, 10, '#ffe9a8', { e: EMIT.WINDOW });
    bergs.lathe(lx, Y + 25.05, lz, [[1.9, 0], [0, 2.4]], 10, C.red);
    bergs.sphere(lx, Y + 27.6, lz, 0.3, C.gold, { detail: 0 });
    const bm = new Material({ spec: 0.35, toon: 0.05, rim: 0.5, castShadow: false, receiveShadow: false });
    const bn = this.node(bergs, bm); if (bn) bn.maxDist = 2000;
    // the beam: a long faint cone of light that sweeps round after dark
    const beam = new GB();
    beam.pushT(0, 0, 0, 0, Math.PI / 2 - 0.05); beam.lathe(0, 0, 0, [[0.3, 0], [7, 140]], 10, [1, 0.94, 0.75]); beam.pop();
    this.beam = new Node(this.geo(beam), new Material({ unlit: true, transparent: true, additive: true, depthWrite: false, castShadow: false, receiveShadow: false, alpha: 0.18, cull: false, tint: [0.5, 0.47, 0.38] }));
    this.beam.setPos(lx, Y + 23.9, lz); this.beam.visible = false; this.beam.cull = false;
    this.root.add(this.beam);
  }
  // The Frostwatch Zipline's cable (sagging gently between the gantry and the end post) and its trolley, which
  // waits at the deck; while you ride, Game moves it along with you
  buildZipline() {
    const Z = this.L.zip; if (!Z) return;
    const g = new GB(), pts = [];
    for (let i = 0; i <= 24; i++) pts.push(zipPoint(Z, i / 24));
    tube(g, pts, 0.035, { raw: true, seg: 5, caps: 'none', col: C.iron });
    this.node(g, this.mats.props);
    this.trolley = new Node(this.geo(zipTrolley()), this.mats.props);
    this.root.add(this.trolley);
    this.setTrolley(Z.t0);
  }
  // put the trolley at t along the cable, turned to run along it
  setTrolley(t) {
    const Z = this.L.zip; if (!this.trolley || !Z) return;
    const p = zipPoint(Z, t);
    this.trolley.setPos(p[0], p[1], p[2]);
    this.trolley.setRot(0, Math.atan2(Z.b[0] - Z.a[0], Z.b[2] - Z.a[2]), 0);
  }

  buildTree() {
    if (!GQ.bevel) return this.buildTreePlain();
    // The Great Tree, decorated properly: everything sits on the real branch tiers (tierShape), so nothing floats.
    // It's 18 m tall, so the decorations are big enough to read from across the square:
    //  - snow resting on every branch tip
    //  - glass ornaments hanging from the tips (shiny material), each with a gold cap and a thread
    //  - a gold tinsel garland swagging along every tier, dipping into each scallop
    //  - a strand of big coloured bulbs along each tier's rim: they always glow; when the room lights the tree
    //    (the Light the Great Tree quest) they twinkle and the star blazes
    //  - warm fairy lights woven across the branches
    const base = new GB(), dim = new GB(), lit = new GB(), shiny = new GB(), fairy = new GB();
    base.cyl(0, 0, 0, 0.8, 1.2, 3, 8, C.bark);
    const tiers = 9, orn = [C.red, C.gold, '#3d9bff', '#b56bff', '#e8f4ff', '#ff6fa8'], gold = hexToRgb(C.gold), silver = hexToRgb('#dfe8f5');
    let bulbN = 0;
    for (let i = 0; i < tiers; i++) {
      const t = i / tiers, y = 1.5 + i * 1.75, r = 6.4 * (1 - t * 0.86), h = 3.2, a0 = i * 0.4;
      pineTier(base, y, r, h, [C.pine, C.pineLight, C.pineTeal][i % 3], C.snow, 16, a0);
      const S = tierShape(y, r, h, 16, a0);
      const out = (p, a, d, up = 0) => [p[0] + Math.cos(a) * d, p[1] + up, p[2] + Math.sin(a) * d];
      for (let j = 0; j < S.lobes; j++) {
        const a = S.tipAngle(j);
        // snow on the tip: half sunk into the branch
        const sp = S.at(a, 0.16);
        base.sphere(sp[0], sp[1] + 0.03, sp[2], 0.14 + r * 0.03, C.snow, { detail: 0, sy: 0.4, jitter: 0.02 }); // smoothed below
        // an ornament hanging under every other tip (all of them on the small top tiers)
        if (j % 2 === 0 || r < 2.4) {
          const tp = S.rim(2 * j), orR = 0.17 + r * 0.034, hang = [tp[0] * 0.97, tp[1] - orR - 0.16, tp[2] * 0.97];
          shiny.sphere(hang[0], hang[1], hang[2], orR, orn[(j + i * 2) % orn.length], { detail: 1, jitter: 0 });
          shiny.cyl(hang[0], hang[1] + orR * 0.82, hang[2], orR * 0.28, orR * 0.32, orR * 0.4, 6, C.gold, { jitter: 0, bevel: 0 });
          shiny.cyl(hang[0], hang[1] + orR * 1.2, hang[2], 0.015, 0.015, Math.max(0.03, tp[1] - hang[1] - orR * 1.2), 3, '#c9b37a', { jitter: 0, bevel: 0 });
        }
      }
      // gold (or silver) tinsel swagging along the tier, high over each tip and dipping into each scallop
      const gp = [];
      for (let j = 0; j <= S.lobes; j++) {
        const at = S.tipAngle(j), av = S.valleyAngle(j);
        gp.push(out(S.at(at, 0.34), at, 0.06, 0.04)); if (j < S.lobes) gp.push(out(S.at(av, 0.2), av, 0.06, -0.1));
      }
      tube(shiny, gp, 0.05 + r * 0.006, { seg: 6, sub: 2, caps: 'none', col: i % 2 ? silver : gold });
      // big coloured bulbs along the rim, following the scallops, just above the edge
      const nb = Math.round(Math.max(10, Math.min(36, (TAU * r) / 1.0))), br = 0.09 + r * 0.013;
      // deep, saturated glass: a glowing bulb multiplies its colour, so pale colours would wash out to white
      const BULB = ['#e0203f', '#f0a800', '#12b04e', '#1a6ee0', '#d83ab0'];
      for (let k = 0; k < nb; k++) {
        const a = a0 + (k / nb) * TAU + 0.07, p = out(S.at(a, 0.06), a, br * 0.6, br * 0.5), col = BULB[bulbN++ % BULB.length];
        dim.sphere(p[0], p[1], p[2], br, col, { detail: 0, sy: 1.25, e: EMIT.GLOW, jitter: 0 });
        lit.sphere(p[0], p[1], p[2], br * 1.12, col, { detail: 0, sy: 1.25, e: EMIT.TWINKLE, jitter: 0 });
      }
      // warm fairy lights woven across the branches (they dip into each scallop and rise over each tip)
      const nf = Math.round(Math.max(10, (TAU * r) / 0.6)), fr = 0.065 + r * 0.007;
      for (let k = 0; k < nf; k++) {
        const a = a0 + (k / nf) * TAU, f = 0.5 + 0.26 * Math.sin(a * 3 + i * 1.7), p = out(S.at(a, f), a, fr, fr);
        fairy.sphere(p[0], p[1], p[2], fr, k % 3 ? '#fff1c8' : '#ffe0a0', { detail: 0, e: EMIT.GLOW, jitter: 0 });
      }
    }
    const starDim = new GB(), starLit = new GB();
    starDim.pushT(0, 19.1, 0, 0, Math.PI / 2); star(starDim, 1.8, 0.42, C.gold); starDim.pop();
    starLit.pushT(0, 19.1, 0, 0, Math.PI / 2); star(starLit, 2.1, 0.5, '#ffe066', EMIT.GLOW); starLit.pop();
    this.tree = new Node(); this.tree.setPos(0, this.T.heightAt(0, 0), 0); this.root.add(this.tree);
    base.smoothNormals(65); lit.smoothNormals(80); dim.smoothNormals(80); shiny.smoothNormals(70);
    const glassMat = this.mats.ornament || (this.mats.ornament = new Material({ spec: 0.95, toon: 0, rim: 0.9 }));
    this.tree.add(new Node(this.geo(base), this.mats.props), new Node(this.geo(shiny), glassMat), new Node(this.geo(fairy), this.mats.props));
    this.treeDim = new Node(this.geo(dim), this.mats.props); this.treeLitN = new Node(this.geo(lit), this.mats.props);
    this.starDim = new Node(this.geo(starDim), glassMat); this.starLit = new Node(this.geo(starLit), this.mats.flame);
    this.tree.add(this.treeDim, this.treeLitN, this.starDim, this.starLit);
    this.setTreeLit(false);
  }
  // Graphics: Low (and low-end phones on Auto): the original, lighter tree
  buildTreePlain() {
    const base = new GB(), dim = new GB(), lit = new GB();
    base.cyl(0, 0, 0, 0.8, 1.2, 3, 8, C.bark);
    const tiers = 9;
    for (let i = 0; i < tiers; i++) {
      const t = i / tiers, y = 1.5 + i * 1.75, r = 6.4 * (1 - t * 0.86), h = 3.2;
      pineTier(base, y, r, h, [C.pine, C.pineLight, C.pineTeal][i % 3], C.snow, 16, i * 0.4);
      for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2 + i * 0.7; base.sphere(Math.cos(a) * r * 0.93, y + 0.12, Math.sin(a) * r * 0.93, 0.16 + r * 0.012, C.snow, { detail: 1, sy: 0.32, jitter: 0.02 }); }
      for (let k = 0; k < 9 - i; k++) {
        const a = k * 2.1 + i, rr = r * 0.82, oy = y + 0.5;
        base.sphere(Math.cos(a) * rr, oy, Math.sin(a) * rr, 0.24 - i * 0.015, [C.red, C.gold, '#3d9bff', '#b56bff', C.white][(k + i) % 5], { detail: 1, smooth: true, jitter: 0 });
      }
    }
    for (let k = 0; k < 160; k++) {
      const t = k / 160, a = t * TAU * 6, y = 2.0 + t * 14.5, r = 6.2 * (1 - (y - 1.5) / 15.4 * 0.86) * 0.9 + 0.2;
      const x = Math.cos(a) * r, z = Math.sin(a) * r, col = C.lights[k % 5];
      dim.sphere(x, y, z, 0.11, ['#f2d6dc', '#f5ecc8', '#d6f2e0', '#d6e4f7', '#f2d9ee'][k % 5], { detail: 0, jitter: 0 });
      lit.sphere(x, y, z, 0.13, col, { detail: 0, e: EMIT.TWINKLE, jitter: 0 });
    }
    const starDim = new GB(), starLit = new GB();
    starDim.pushT(0, 19.0, 0, 0, Math.PI / 2); star(starDim, 1.7, 0.4, '#8a7a4a'); starDim.pop();
    starLit.pushT(0, 19.0, 0, 0, Math.PI / 2); star(starLit, 2.0, 0.5, '#ffe066', EMIT.GLOW); starLit.pop();
    this.tree = new Node(); this.tree.setPos(0, this.T.heightAt(0, 0), 0); this.root.add(this.tree);
    base.smoothNormals(65); lit.smoothNormals(80);
    this.tree.add(new Node(this.geo(base), this.mats.props));
    this.treeDim = new Node(this.geo(dim), this.mats.props); this.treeLitN = new Node(this.geo(lit), this.mats.props);
    this.starDim = new Node(this.geo(starDim), this.mats.props); this.starLit = new Node(this.geo(starLit), this.mats.flame);
    this.tree.add(this.treeDim, this.treeLitN, this.starDim, this.starLit);
    this.setTreeLit(false);
  }
  // Move vertices [start..] of g from a flat base at baseY onto the terrain below each vertex.
  // is that someone sitting on the chairlift? (Everyone else just hears "sitting down", a long way off the ground.)
  onLift(x, y, z) {
    const P = this.liftPts; for (let k = 0; k < P.length - 1; k++) { const a = P[k], b = P[k + 1], u = (z - a[2]) / (b[2] - a[2] || 1); if (u >= 0 && u <= 1) return Math.abs(a[0] + (b[0] - a[0]) * u - 1.6 - x) < 1.1 && Math.abs(a[1] + (b[1] - a[1]) * u - CHAIR - y) < 1.1; }
    return false;
  }
  setTreeLit(on) { this.treeLit = on; this.treeDim.visible = !on; this.treeLitN.visible = on; this.starDim.visible = !on; this.starLit.visible = on; }

  buildDynamic() {
    // campfire flames
    const flame = (cols) => {
      const fg = new GB();
      const tongues = [[0, 0, 0.3, 0.95, 0], [0.16, 0.08, 0.17, 0.62, 1], [-0.15, 0.1, 0.18, 0.7, 2], [0.05, -0.17, 0.16, 0.58, 1], [-0.06, -0.02, 0.13, 1.15, 2]];
      for (const [x, z, r, h, c] of tongues) {
        fg.pushT(x, 0, z, x * 3, x * 0.4, z * 0.4);
        fg.sphere(0, r * 0.7, 0, r, cols[c], { detail: 0, e: EMIT.GLOW, jitter: 0 });
        fg.cone(0, r * 0.75, 0, r * 0.95, h, 5, cols[c], { e: EMIT.GLOW, caps: false, jitter: 0 });
        fg.pop();
      }
      return this.geo(fg);
    };
    const flameGeo = flame(['#ff6a1a', '#ff9d2e', '#ffd56a']);
    const impGeo = flame(['#4fb6ff', '#8fd8ff', '#e6f7ff']);
    const flameMat = new Material({ unlit: true, castShadow: false, transparent: true, additive: true, alpha: 0.85, depthWrite: false, cull: false });
    for (const f of this.fires) {
      const n = new Node(f.imp ? impGeo : flameGeo, flameMat);
      n.setPos(f.x, f.y + 0.1, f.z); n.cast = false; this.root.add(n); f.node = n;
    }
    // conveyor presents
    const pg = new GB(); buildPresent(pg, 'common');
    this.convey = new Instanced(this.geo(pg), this.mats.props, 16);
    this.conveyors = this.L.props.filter((p) => p.type === 'conveyor');
    this.root.add(this.convey);
    // chairlift chairs
    const cg = new GB();
    // (a grip on the cable, a bar down behind the seat, a slatted bench with a back and arm rests, a bar for your feet)
    const ir = { jitter: 0, bevel: 0, caps: false }, sl = { jitter: 0.02, bevel: 0 }, bar = (x, y, z, X, Y, Z, r) => pole(cg, x, y, z, X, Y, Z, r, r, 4, C.iron, ir);
    cg.box(0, -0.1, 0, 0.12, 0.2, 0.26, C.iron, { jitter: 0, bevel: 0 });
    bar(0, 0, 0, 0, -0.56, -0.36, 0.035); bar(0, -0.54, -0.36, 0, -1.62, -0.36, 0.035);
    for (let i = 0; i < 4; i++) cg.box(0, -1.6, -0.25 + i * 0.17, 1.3, 0.06, 0.15, '#d14b4b', sl);
    for (let i = 0; i < 3; i++) cg.box(0, -1.46 + i * 0.19, -0.33, 1.3, 0.16, 0.05, '#d14b4b', sl);
    for (const s of [-1, 1]) { bar(s * 0.62, -1.0, -0.33, s * 0.62, -1.28, 0.3, 0.03); bar(s * 0.62, -1.27, 0.29, s * 0.62, -1.62, 0.3, 0.03); bar(s * 0.5, -1.58, 0.28, s * 0.42, -2.06, 0.5, 0.026); }
    bar(-0.55, -2.05, 0.5, 0.55, -2.05, 0.5, 0.032);
    this.chairs = new Instanced(this.geo(cg), this.mats.props, 24);
    this.root.add(this.chairs);
    this.targets = new Map();
    for (const p of this.L.props.filter((q) => q.type === 'target')) {
      const g = new GB(); BUILDERS.target({ main: g }, p); g.smoothNormals(60);
      const n = new Node(this.geo(g), this.mats.props); n.setPos(p.x, p.y, p.z); n.setRot(0, p.rot, 0);
      this.root.add(n); this.targets.set(p.id, { n, t: 0, rot: p.rot });
    }
  }

  buildLoot() {
    // world presents: one instanced mesh
    const pg = new GB(); buildPresent(pg, 'common');
    this.presents = new Instanced(this.geo(pg), this.mats.props, this.L.presents.length + 2);
    this.presentAlive = new Map(this.L.presents.map((p) => [p.id, true]));
    this.root.add(this.presents); this.refreshPresents();
    // chests
    const geos = {};
    for (const c of this.L.chests) {
      if (!geos[c.tier]) { const b = buildChest(c.tier); geos[c.tier] = { base: this.geo(b.base), lid: this.geo(b.lid), fill: this.geo(b.fill), pivot: b.lidPivot }; }
      const G = geos[c.tier];
      const n = new Node(G.base, this.mats.props); n.setPos(c.x, c.y, c.z); n.setRot(0, c.rot, 0);
      const lid = new Node(G.lid, this.mats.props); lid.setPos(...G.pivot);
      const fill = new Node(G.fill, this.mats.props);
      n.maxDist = lid.maxDist = fill.maxDist = 110; // far away their beacon shows where they are
      n.add(lid); n.add(fill); this.root.add(n);
      this.chests.set(c.id, { n, lid, fill, open: false, ang: 0, c, t: 0 });
    }
    // collectibles
    const sf = new GB(); buildSnowflake(sf);
    const sh = new GB(); buildShard(sh);
    this.flakeMesh = new Instanced(this.geo(sf), this.mats.flame, 24);
    this.shardMesh = new Instanced(this.geo(sh), this.mats.flame, 8);
    this.root.add(this.flakeMesh, this.shardMesh);
    const calfGeo = this.geo(buildPet('calf').smoothNormals(70)), calfMat = new Material({ toon: 0, rim: 1, spec: 0.12, char: 1 });
    // (the sky-high presents: gold, with a big bow, turning on top of their stacks)
    const skyGeo = this.geo(skyPresent()), sweet = this.geo(sweetGeo(GB).smoothNormals(50));
    for (const c of this.L.collectibles) {
      const rec = { c, vis: c.kind !== 'calf' };
      if (c.kind === 'sky') { rec.n = new Node(skyGeo, this.mats.props); rec.n.setPos(c.x, c.y, c.z); this.root.add(rec.n); }
      if (c.kind === 'fish') { rec.n = new Node(this.fishGeo ||= this.geo(glassFish(GB).smoothNormals(50)), this.mats.glass ||= new Material({ toon: 0, rim: 1, spec: 1, sparkle: 0.6, castShadow: false })); rec.n.setPos(c.x, c.y, c.z); rec.n.setScale(1.25); rec.n.maxDist = 90; this.root.add(rec.n); }
      if (c.kind === 'humbug') { rec.n = new Node(sweet, this.mats.props); rec.n.setPos(c.x, c.y, c.z); rec.n.maxDist = 120; this.root.add(rec.n); }
      if (c.kind === 'calf') { rec.n = new Node(calfGeo, calfMat); rec.n.setPos(c.x, c.y, c.z); rec.n.setScale(1.35); rec.n.visible = false; this.root.add(rec.n); }
      this.collectibles.set(c.id, rec);
    }
  }

  buildSigns() {
    for (const p of this.L.props.filter((q) => q.type === 'sign' && q.text)) {
      const cv = document.createElement('canvas'); cv.width = 512; cv.height = 128;
      const x = cv.getContext('2d');
      x.fillStyle = '#8a5634'; x.fillRect(0, 0, 512, 128);
      x.fillStyle = 'rgba(0,0,0,0.14)'; for (let i = 0; i < 3; i++) x.fillRect(0, i * 42 + 40, 512, 4);
      // (as big as the board allows, cream with a dark edge: readable from across the green on a phone)
      const F = (px) => `700 ${px}px Fredoka, "Trebuchet MS", system-ui, sans-serif`; let px = 84; x.font = F(px); while (px > 40 && x.measureText(p.text).width > 476) x.font = F(px -= 2);
      x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round'; x.lineWidth = 12; x.strokeStyle = '#3c2212'; x.strokeText(p.text, 256, 68, 484);
      x.fillStyle = '#fff6df'; x.fillText(p.text, 256, 68, 484);
      const tex = this.r.makeTexture(cv);
      const g = new GB(), T = [[0, 1], [1, 1], [1, 0], [0, 0]];
      g.quad([-1.22, 1.53, 0.145], [1.22, 1.53, 0.145], [1.22, 2.15, 0.145], [-1.22, 2.15, 0.145], [1, 1, 1], 0, T);
      g.quad([1.22, 1.53, 0.015], [-1.22, 1.53, 0.015], [-1.22, 2.15, 0.015], [1.22, 2.15, 0.015], [1, 1, 1], 0, T);
      const n = new Node(this.geo(g), new Material({ tex, castShadow: false, receiveShadow: false, toon: 0, rim: 0, amb: 1.5 })); // (readable with the sun behind it)
      n.setPos(p.x, p.y, p.z); n.setRot(0, p.rot, 0); n.maxDist = 60; this.root.add(n);
    }
    // the big painted boards over the Toy Works and the toy shop: gold letters on red, lit up at night
    for (const p of this.L.props) {
      const B = p.id === 'workshop' ? ["SANTA'S TOY WORKS", 6.5, 1.05, p.wallH + 1.25, p.d / 2 + 0.915] : p.id === 'shop' ? ['TOY SHOP', 2.8, 0.66, p.wallH + 0.63, p.d / 2 + 0.765] : null; if (!B) continue;
      const [text, w, h, y, z] = B, cv = document.createElement('canvas'); cv.width = 1024; cv.height = Math.round(1024 * h / w); const x = cv.getContext('2d'), H = cv.height;
      x.fillStyle = '#b3283a'; x.fillRect(0, 0, 1024, H); x.strokeStyle = '#ffd76a'; x.lineWidth = H * 0.04; x.strokeRect(H * 0.08, H * 0.08, 1024 - H * 0.16, H * 0.84);
      let px = H * 0.74; const F = () => { x.font = `700 ${px}px Fredoka, "Trebuchet MS", system-ui, sans-serif`; }; F(); while (x.measureText(text).width > 1024 - H * 0.6) { px -= 2; F(); }
      x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round'; x.lineWidth = px * 0.16; x.strokeStyle = '#6e1420'; x.strokeText(text, 512, H * 0.54); x.fillStyle = '#ffe6a0'; x.fillText(text, 512, H * 0.54);
      const g = new GB(); g.quad([-w / 2, y - h / 2, z], [w / 2, y - h / 2, z], [w / 2, y + h / 2, z], [-w / 2, y + h / 2, z], [1, 1, 1], EMIT.WINDOW, [[0, 1], [1, 1], [1, 0], [0, 0]]);
      const n = new Node(this.geo(g), new Material({ tex: this.r.makeTexture(cv), castShadow: false, receiveShadow: false, toon: 0, rim: 0, amb: 1.35 })); n.setPos(p.x, p.y, p.z); n.setRot(0, p.rot || 0, 0); n.maxDist = 110; this.root.add(n);
    }
  }

  refreshPresents() {
    const M = m4.create(); let i = 0;
    const cols = [[1, 1, 1], [0.35, 0.75, 1.3], [0.4, 1.2, 0.6], [1.3, 1.05, 0.3], [1.0, 0.55, 1.3]];
    for (const p of this.L.presents) {
      if (!this.presentAlive.get(p.id)) continue;
      m4.compose(M, p.x, p.y - 0.02, p.z, 0, (p.x * 13.1) % TAU, 0, 1, 1, 1);
      const c = cols[Math.abs(Math.round(p.x * 7 + p.z)) % cols.length];
      this.presents.set(i++, M, c[0], c[1], c[2], 0);
      this.presentIdx.set(p.id, i - 1);
    }
    this.presents.count = i;
  }
  setPresentAlive(id, alive) { if (this.presentAlive.get(id) === alive) return; this.presentAlive.set(id, alive); this.refreshPresents(); }
  // (just: it was already open when you got here, so there's nothing left in it to see)
  setChestOpen(id, open, just) { const c = this.chests.get(id); if (c) { if (open !== c.open) c.t = just ? 9 : 0; c.open = open; if (!open) { c.fill.visible = true; c.fill.setPos(0, 0, 0); } } }
  // (a battle has no treasure of its own: chests standing about that never open would only be in the way)
  showChests(on) { for (const c of this.chests.values()) c.n.visible = !!on; }
  setCollectibleVisible(id, vis) { const r = this.collectibles.get(id); if (!r) return; r.vis = vis; if (r.n) r.n.visible = vis; }
  wobbleTarget(id) { const t = this.targets.get(id); if (t) t.t = 1; }

  update(dt, env, effects) {
    this.eye = env.shadowCenter;
    this.woodsAt(this.eye);
    this.time += dt;
    const t = this.time;
    // the lighthouse beam sweeps round after dark
    if (this.beam) { const on = env && env.glow > 0.25 && !!this.lampLit; this.beam.visible = on; // (once you've lit it: chapter 3)
      if (on) this.beam.setRot(0, t * 0.55, 0); }
    // snow geysers puff a little plume so you can spot them
    if (effects && effects.soft && effects.game && effects.game.cam) {
      const cp = effects.game.cam.pos;
      this.pads ||= this.L.props.filter((p) => p.type === 'pad');
      for (const p of this.pads) {
        if (Math.hypot(p.x - cp[0], p.z - cp[2]) > 45 || Math.random() > dt * 14) continue;
        const a = Math.random() * TAU, r = Math.random() * p.r;
        effects.soft.add(p.x + Math.sin(a) * r, p.y + 0.25, p.z + Math.cos(a) * r, (Math.random() - 0.5) * 0.4, 2.4 + Math.random() * 1.6, (Math.random() - 0.5) * 0.4, 0.9 + Math.random() * 0.5, 0.12 + Math.random() * 0.1, [0.92, 0.98, 1], { grav: 1.5, drag: 0.6 });
      }
    }
    for (const f of this.fires) {
      if (!f.node) continue;
      const k = 1 + Math.sin(t * 13 + f.x) * 0.08 + Math.sin(t * 7.3 + f.z) * 0.06;
      f.node.setScale(1 + Math.sin(t * 9 + f.z) * 0.05, k, 1 + Math.cos(t * 8 + f.x) * 0.05);
      f.node.setRot(Math.sin(t * 5 + f.x) * 0.05, t * 0.8, Math.cos(t * 4.4) * 0.05);
    }
    // conveyor presents
    const M = m4.create(); let i = 0;
    for (const c of this.conveyors) {
      for (let k = 0; k < 5; k++) {
        const u = ((t * 1.8 / c.len + k / 5) % 1) - 0.5, lz = u * c.len, cs = Math.cos(c.rot), sn = Math.sin(c.rot);
        m4.compose(M, c.x + lz * sn, c.y + 0.82, c.z + lz * cs, 0, c.rot + k, 0, 0.75, 0.75, 0.75);
        const col = [[1, 1, 1], [0.4, 0.8, 1.4], [0.4, 1.3, 0.6], [1.3, 1.1, 0.3], [1.1, 0.5, 1.3]][k];
        this.convey.set(i++, M, col[0], col[1], col[2], 0);
      }
    }
    this.convey.count = i;
    // chairs along lift loop
    i = 0;
    const P = this.liftPts, segs = [];
    let total = 0;
    for (let k = 0; k < P.length - 1; k++) { const l = Math.hypot(P[k + 1][0] - P[k][0], P[k + 1][1] - P[k][1], P[k + 1][2] - P[k][2]); segs.push(l); total += l; }
    for (let k = 0; k < 20; k++) {
      const side = k % 2 ? 1.6 : -1.6, dir = k % 2 ? -1 : 1; // (up on the side you ride, down on the other)
      let d = (((t * 7.5 * dir + (k / 20) * total) % total) + total) % total;
      let s = 0; while (s < segs.length - 1 && d > segs[s]) { d -= segs[s]; s++; }
      const a = P[s], b = P[s + 1], u = d / segs[s];
      const yaw = Math.atan2(b[0] - a[0], b[2] - a[2]), cz = a[2] + (b[2] - a[2]) * u;
      if (side < 0 && this.riders.some((q) => Math.abs(q[2] - cz) < 2.4)) continue; // (somebody's own chair is there)
      m4.compose(M, a[0] + (b[0] - a[0]) * u + side, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u, 0, yaw + (dir < 0 ? Math.PI : 0), Math.sin(t + k) * 0.05, 1, 1, 1);
      this.chairs.set(i++, M);
    }
    for (const [x, y, z, yaw] of this.riders) { if (i >= 24) break; m4.compose(M, x, y + CHAIR, z, 0, yaw, 0, 1, 1, 1); this.chairs.set(i++, M); } // (a chair under everyone who's riding)
    this.chairs.count = i; this.riders.length = 0;
    // fish
    i = 0;
    for (const f of this.fish) {
      f.a += f.sp * dt;
      const x = LAKE.x + Math.cos(f.a) * LAKE.rx * f.r, z = LAKE.z + Math.sin(f.a) * LAKE.rz * f.r;
      m4.compose(M, x, f.y + Math.sin(t * 2 + f.a * 3) * 0.05, z, 0, Math.atan2(-Math.sin(f.a) * LAKE.rx, Math.cos(f.a) * LAKE.rz) + Math.sin(t * 6 + f.a) * 0.2, 0, 1, 1, 1);
      this.fishMesh.set(i++, M, f.col[0], f.col[1], f.col[2], 0);
    }
    // collectibles spin & bob
    let fi = 0, si = 0;
    for (const r of this.collectibles.values()) {
      if (!r.vis) continue;
      const c = r.c, bob = Math.sin(t * 2 + c.x) * 0.15;
      if (c.kind === 'snowflake') { m4.compose(M, c.x, c.y + bob, c.z, 0, t * 1.5 + c.z, 0, 1, 1, 1); this.flakeMesh.set(fi++, M); }
      else if (c.kind === 'shard') { m4.compose(M, c.x, c.y + bob, c.z, 0.3, t * 2 + c.x, 0.2, 1, 1, 1); this.shardMesh.set(si++, M); }
      else if (c.kind === 'fish') { r.n.setRot(0, t * 0.9 + c.x, Math.sin(t * 2.4 + c.z) * 0.18); r.n.setPos(c.x, c.y + bob, c.z); }
      else if (c.kind === 'humbug') { r.n.setRot(0, t * 1.1 + c.x, 0.35); r.n.setPos(c.x, c.y + bob, c.z); }
      else if (c.kind === 'sky') { r.n.setRot(0, t * 0.8 + c.x, Math.sin(t * 1.7 + c.z) * 0.06); r.n.setPos(c.x, c.y + bob * 0.8, c.z); }
      else if (r.n) { r.n.setRot(0, Math.sin(t * 0.7 + c.x) * 1.2, 0); r.n.setPos(c.x, c.y + Math.abs(Math.sin(t * 3 + c.z)) * 0.12, c.z); }
    }
    this.flakeMesh.count = fi; this.shardMesh.count = si;
    // chests
    for (const ch of this.chests.values()) {
      const want = ch.open ? -1.9 : 0;
      if (Math.abs(ch.ang - want) > 0.001) { ch.ang += (want - ch.ang) * Math.min(1, dt * 6); ch.lid.setRot(ch.ang, 0, 0); }
      // the treasure's yours: the glow in the box sinks away, and an open box looks empty
      if (ch.open && ch.fill.visible) { ch.t += dt; const k = Math.max(0, 1 - Math.max(0, ch.t - 0.9) / 0.7); if (k <= 0) ch.fill.visible = false; else ch.fill.setPos(0, (k - 1) * 0.3, 0); }
    }
    for (const tg of this.targets.values()) {
      if (tg.t > 0) { tg.t = Math.max(0, tg.t - dt * 1.5); tg.n.setRot(Math.sin(tg.t * 20) * tg.t * 0.3, tg.rot, Math.cos(tg.t * 17) * tg.t * 0.2); }
    }
    if (effects) effects.ambient(this, env, dt);
  }
}
