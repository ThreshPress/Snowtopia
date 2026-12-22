// How the Cookie Knight, the Snow Mole and the Hat Bandit move (v0.29), on top of the ordinary character animation in
// CharacterView: base() poses the ones that aren't walking (popped out of the snow, seeing stars, pretending to be a
// bush...), over() adds to whatever pose there is (the cookie held up, tiptoeing, running in a panic). It also owns the
// things they carry: the cookie, the heap of snow, the twigs, the stolen hat. What happens is decided in shared/sim/Mobs.js.
import { Node, Material } from '../engine/scene.js';
import { GB, withQuality } from '../engine/geometry.js';
import { ANIM } from '../../../shared/constants.js';
import { buildCookie, buildHeap, buildTwig } from '../assets/procedural/mobs.js';
import { Spring, smooth, envelope } from './anim.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, k) => a + (b - a) * k;
const HI = { seg: 2, detail: 1, minR: 0.2, jit: 0 }, LO = { seg: 0.75, detail: 0, cap: 1, minR: 0.2, jit: 0 };
let heapMat = null;

export class MobRig {
  constructor(view, info) {
    this.v = view; this.kind = info.char; this.A = view.game.assets;
    this.t = Math.random() * 9; this.ev = ''; this.evT = 9;
    if (this.kind === 'knight') {
      this.ck = info.ck | 0; this.up = 1; this.wob = new Spring(210, 0.22); this.cookie = new Node(null, view.mat); view.body.add(this.cookie); this.setCookie(this.ck);
    } else if (this.kind === 'mole') {
      heapMat ||= new Material({ toon: 0, rim: 0.7, spec: 0.14, char: 1 });
      this.sink = new Spring(150, 0.42, 1); this.pop = new Spring(190, 0.3); this.open = false; this.dist = 0; this.grow = 0;
      this.heap = new Node(this.geo('heap0', (g) => buildHeap(g, false)), heapMat); this.heap.visible = false; view.game.scene.add(this.heap);
      this.geo('heap1', (g) => buildHeap(g, true));
    } else {
      this.twigs = [view.armL, view.armR].map((arm, i) => { const n = new Node(this.geo('twig', buildTwig), view.mat); n.setPos(...view.rig.hand); n.setRot(Math.PI - 0.15, i ? 0.5 : -0.5, 0); n.visible = false; arm.add(n); return n; });
      this.stack = new Node(); this.stack.setPos(0.05, view.rig.stackY, -0.01); this.stack.setRot(0, 0, 0.13); this.stack.setScale(0.82); view.hatNode.add(this.stack);
      this.stackS = new Spring(120, 0.25);
    }
  }
  geo(key, build, lo) { return this.A.cached('mob:' + key + (lo ? ':lo' : ''), () => withQuality(lo ? LO : HI, () => { const g = new GB(); build(g); return g.bakeAO({ grad: 0 }).smoothNormals(62); })); }
  dispose() { if (this.heap) this.v.game.scene.remove(this.heap); }
  event(k) { this.ev = k; this.evT = 0; }

  // ---- the cookie: 0 whole .. 3 nearly gone, 4 crumbs
  setCookie(n) {
    this.ck = n; const c = this.cookie; if (n >= 4) { c.visible = false; return; }
    this.cookLo = !!this.v.lod; c.visible = true; c.geo = this.geo('cookie' + n, (g) => buildCookie(g, n), this.cookLo);
  }
  thud(k = 1) { this.wob && this.wob.kick(7 * k); }
  // ---- a hat to carry (the nodes of the hat it was, borrowed from the head it came off)
  wear(nodes) { for (const c of [...this.stack.children]) this.stack.remove(c); for (const n of nodes || []) { const q = new Node(n.geo, n.mat); q.setPos(...n.pos); q.setRot(...n.rot); q.setScale(...n.scale); this.stack.add(q); } if (nodes) this.stackS.kick(9); }

  // standing poses; true = this one's handled
  base(dt, s) {
    const v = this.v, t = v.t, a = s.anim;
    this.t += dt; this.evT += dt;
    const aL = v.armL, aR = v.armR, b = v.body, h = v.head, r = v.root;
    if (this.kind === 'mole') {
      const deep = this.under(s) ? 1 : 0;
      this.depth = this.sink.step(deep, dt);
      r.pos[1] -= (0.2 + 1.15 * clamp(this.depth, -0.22, 1.05)) * v.rig.scale;
      const hide = this.depth > 0.96 && deep; b.visible = v.legL.visible = v.legR.visible = !hide;
      if (a === ANIM.up || a === ANIM.under) {
        // elbows on the edge of his heap, having a good look round; out with a flourish first
        const ta = envelope(this.evT / 0.75, 0.18, 0.4) * (this.ev === 'up' ? 1 : 0), look = Math.sin(t * 1.7) * 0.32 * (1 - ta);
        aL.setRot(mix(-1.2, -2.75, ta), 0, mix(-0.62, -0.75, ta) + Math.sin(t * 13) * 0.18 * ta); aR.setRot(mix(-1.2, -2.75, ta), 0, mix(0.62, 0.75, ta) - Math.sin(t * 13) * 0.18 * ta);
        b.setRot(0.06 - 0.16 * ta, look * 0.6, Math.sin(t * 2.4) * 0.035); h.setRot(-0.05 - 0.2 * ta, look, Math.sin(t * 2.1) * 0.05);
        // after the throw: a chuckle, shoulders going
        if (this.ev === 'up' && this.evT > 1.5) { const c = Math.abs(Math.sin(t * 9)) * 0.045; b.setScale(1 + c * 0.4, 1 - c, 1 + c * 0.4); h.setRot(h.rot[0] - 0.12, h.rot[1], h.rot[2]); v.express('grin', 'half', 0.15, 1); }
        return true;
      }
    }
    if (a === ANIM.dizzy) {
      // round and round it goes
      const k = Math.min(1, this.evT * 3), w = t * 5.2;
      b.setRot(Math.sin(w) * 0.17 * k, 0, Math.cos(w) * 0.17 * k); h.setRot(Math.sin(w - 0.7) * 0.24, 0, Math.cos(w - 0.7) * 0.24);
      aL.setRot(0.1 + Math.sin(w) * 0.25, 0, -0.75 - Math.cos(w) * 0.2); aR.setRot(0.1 + Math.cos(w) * 0.25, 0, 0.75 + Math.sin(w) * 0.2);
      if (this.kind !== 'mole') { v.legL.setRot(0.05, 0, -0.14); v.legR.setRot(-0.05, 0, 0.14); r.pos[1] -= 0.012; }
      v.express('wince', Math.sin(w * 0.5) > 0 ? 'half' : 'wide', 0.12, 4);
      return true;
    }
    if (a === ANIM.statue) {
      // a bush. A small, perfectly ordinary bush, standing on one leg.
      const q = Math.sin(t * 31) * 0.006, sway = Math.sin(t * 1.1) * 0.02;
      aL.setRot(-0.25 + q, 0, -2.25); aR.setRot(-0.25 - q, 0, 2.45); v.legR.setRot(-0.95, 0, 0.12); v.legL.setRot(0, 0, 0.05);
      b.setRot(-0.04, 0, 0.07 + sway); h.setRot(0.04, 0, -0.06 - sway * 0.5); r.rot[2] += 0.03 + q;
      v.express('flat', 'wide', 0.12, 4);
      return true;
    }
    if (a === ANIM.taunt) {
      // look what I've got! Two hops and a wiggle, tipping the hat
      const hop = Math.abs(Math.sin(t * 8.5)), sw = Math.sin(t * 8.5);
      r.pos[1] += hop * 0.13; b.setRot(-0.06, sw * 0.28, sw * 0.13); h.setRot(-0.1, -sw * 0.2, -sw * 0.1);
      aL.setRot(-2.75 + hop * 0.3, 0, -0.5); aR.setRot(-0.6, 0, 1.15 + sw * 0.3); v.legL.setRot(-0.25 * hop, 0, -0.1); v.legR.setRot(-0.25 * (1 - hop), 0, 0.1);
      b.setScale(1 + (1 - hop) * 0.05, 1 - (1 - hop) * 0.07, 1 + (1 - hop) * 0.05);
      v.express('grin', 'relax', 0.12, 4);
      return true;
    }
    if (a === ANIM.bump) {
      // (the lunge itself is in over(): feet apart, set)
      v.legL.setRot(-0.4, 0, -0.08); v.legR.setRot(0.4, 0, 0.08); b.setRot(0.05, 0, 0);
      return true;
    }
    return false;
  }
  under(s) { return s.anim === ANIM.under; }

  // on top of whatever pose there is
  over(dt, s, frozen) {
    const v = this.v, t = v.t, aL = v.armL, aR = v.armR, b = v.body, h = v.head;
    if (this.kind === 'knight') this.shield(dt, s, frozen);
    if (this.kind === 'mole') this.heapMove(dt, s);
    if (frozen) { if (this.twigs) for (const n of this.twigs) n.visible = false; return; }
    if (s.anim === ANIM.panic) {
      // arms in the air, head back, knees going
      aL.setRot(-2.75 + Math.sin(t * 19) * 0.4, 0, -0.35); aR.setRot(-2.75 + Math.cos(t * 19) * 0.4, 0, 0.35);
      b.setRot(b.rot[0] - 0.12, b.rot[1], b.rot[2] + Math.sin(t * 12) * 0.08); h.setRot(-0.18, Math.sin(t * 7) * 0.25, 0); v.express('shout', 'wide', 0.12, 4);
    } else if (s.anim === ANIM.tiptoe) {
      // hunched right over, elbows up, paws dangling, and a knee held high at every step
      const st = Math.sin(v.phase);
      b.setRot(b.rot[0] + 0.42, b.rot[1], b.rot[2] + st * 0.05); h.setRot(h.rot[0] - 0.36, h.rot[1], h.rot[2]);
      aL.setRot(-1.35 + st * 0.16, 0, -0.5); aR.setRot(-1.35 - st * 0.16, 0, 0.5);
      v.root.pos[1] += Math.abs(Math.cos(v.phase)) * 0.045;
      v.express('grin', 'half', 0.12, 3);
    } else if (this.kind === 'bandit' && this.stack.children.length && s.anim !== ANIM.taunt && s.anim !== ANIM.dizzy) {
      // running with somebody's hat: one hand keeps it on
      aR.setRot(-2.95, 0, 0.55); h.setRot(h.rot[0] - 0.05, h.rot[1], h.rot[2]); v.express('grin', 'open', 0.12, 3);
    }
    if (this.twigs) { const on = s.anim === ANIM.statue; for (const n of this.twigs) n.visible = on; const w = this.stackS.step(0, dt); this.stack.setRot(w * 0.12, 0, 0.13 + w * 0.2); }
  }

  shield(dt, s, frozen) {
    const v = this.v, c = this.cookie, w = this.wob.step(0, dt), aT = v.armL, aS = v.armR, b = v.body, ev = this.ev;
    if (this.ck >= 4) return;
    if (this.cookLo !== !!v.lod) this.setCookie(this.ck);
    const up = s.block || s.anim === ANIM.bump ? 1 : 0;
    if (!frozen) this.up += (up - this.up) * Math.min(1, dt * (up ? 15 : 11));
    const k = smooth(this.up);
    // drawn back before a bump, then right out in front
    const back = ev === 'bumpw' ? smooth(this.evT / 0.25) : 0, out = ev === 'bump' ? envelope(this.evT / 0.6, 0.12, 0.6) : 0;
    c.setPos(mix(0.56, 0.0, k), mix(0.1, 0.2, k) + back * 0.05, mix(0.1, 0.44, k) - back * 0.13 + out * 0.26);
    c.setRot(mix(0.1, 0.03, k) - back * 0.25 + w * 0.05 + out * 0.12, mix(1.15, 0, k), mix(-0.3, 0, k) + w * 0.11);
    if (frozen) return;
    if (!(v.throwT < 0.45) && !(s.charge > 0)) aT.setRot(mix(aT.rot[0], -1.15 + w * 0.1, k), 0, mix(aT.rot[2], 0.38, k));
    aS.setRot(mix(-0.45, -1.2 + w * 0.1, k), 0, mix(0.85, -0.38, k));
    b.setRot(b.rot[0] + 0.07 * k - back * 0.28 + out * 0.36, b.rot[1], b.rot[2] + w * 0.03);
    v.head.setRot(v.head.rot[0] - 0.05 * k - out * 0.2, v.head.rot[1], v.head.rot[2]);
    if (back) v.express('flat', 'half', 0.12, 4); else if (out) v.express('shout', 'wide', 0.2, 4);
  }

  heapMove(dt, s) {
    const n = this.heap, v = this.v, a = s.anim, T = v.game.world.T, under = this.under(s), sp = s.speed || 0;
    if (!v.root.visible) { n.visible = false; return; }
    n.visible = true;
    const open = !under; if (open !== this.open) { this.open = open; n.geo = this.geo(open ? 'heap1' : 'heap0', (g) => buildHeap(g, open)); this.pop.kick(open ? 9 : 5); }
    this.grow += (1 - this.grow) * Math.min(1, dt * 5);
    const p = this.pop.step(0, dt), rising = this.ev === 'rise' && under, mv = Math.min(1, sp / 4);
    // swimming along it humps up and down; about to come up it trembles, harder and harder
    const q = rising ? Math.min(1, this.evT / 0.7) : 0, wave = Math.sin(this.t * 11) * 0.06 * mv + Math.sin(this.t * 47) * 0.05 * q, base = this.grow * v.rig.scale * (0.96 + 0.2 * q + (this.knockT > 0 ? 0.12 * Math.sin(this.knockT * 40) : 0));
    this.knockT = (this.knockT || 0) - dt;
    n.setPos(s.x + (q ? Math.sin(this.t * 61) * 0.035 * q : 0), s.y - 0.02, s.z + (q ? Math.cos(this.t * 53) * 0.035 * q : 0));
    n.setScale(base * (1 - wave * 0.5 + p * 0.25), base * (1 + wave * 2 - p * 0.4 + 0.12 * mv * (under ? 1 : 0)), base * (1 - wave * 0.5 + p * 0.25 + 0.14 * mv * (under ? 1 : 0)));
    // lying on the slope
    if (s.y < 900) { const N = T.normalAt(s.x, s.z), c = Math.cos(s.yaw), si = Math.sin(s.yaw), f = N[0] * si + N[2] * c, l = N[0] * c - N[2] * si; n.setRot(Math.atan2(f, N[1]), s.yaw, -Math.atan2(l, N[1])); } else n.setRot(0, s.yaw, 0);
  }
}
