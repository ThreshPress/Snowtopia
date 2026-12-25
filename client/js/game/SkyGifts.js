// The sky-high presents (v0.38, shared/world/skygifts.js), up close. When you walk up to one of their stacks, a
// glowing outline of the steps that would get you there appears by itself, with a button: "Build steps up!". One tap and
// they do. On a lower stack with a taller one next door it's a bridge. That's the whole idea of building, shown in
// one go; after that the hammer does the same thing anywhere.
import { planSteps, planBridge } from '../../../shared/sim/smart.js';
import { STACK_R } from '../../../shared/world/skygifts.js';
import { smartParts } from './SnowParts.js';

const NEAR = 10.5;
export class SkyGifts {
  constructor(g) { this.g = g; this.plan = null; this.t = 0; this.shown = false; }
  left() { const col = this.g.profile.data.collected || []; return (this.g.L.sky || []).filter((s) => !col.includes(s.id)); }
  update(dt) {
    const g = this.g, me = g.me; if (!me || !me.m || g.mode.id !== 'freeRoam') return; const m = me.m;
    if (me.building || me.frozen || g.rails || m.y > 900 || g.interiorAt(m.x, m.z, m.y)) { this.drop(!!me.building); return; }
    this.t -= dt; if (this.t > 0) return; this.t = 0.16;
    const s = this.nearest(m); if (!s) { this.drop(); return; }
    // already got a way up? (yours or anybody's) Then there's nothing to build
    const to = s.to, way = (x, z, y) => { for (const r of g.ents.values()) { const e = r.e; if (e.k !== 'build' || (e.p !== 'steps' && e.p !== 'bridge')) continue; const L = e.p === 'steps' ? e.a * 0.3 : e.a * 0.6, up = e.p === 'steps' ? e.a * 0.3 : (e.b || 0) * 0.1; if (Math.hypot(e.x + Math.sin(e.r || 0) * L - x, e.z + Math.cos(e.r || 0) * L - z) < STACK_R + 1.4 && Math.abs(e.y + up - y) < 0.9) return true; } return false; };
    if (way(to.x, to.z, to.top)) { this.drop(); return; }
    if (this.plan && this.key === s.gift.id + s.kind && Math.hypot(m.x - this.at[0], m.z - this.at[1]) < 0.9) return; // (you've hardly moved: the outline stays put)
    const dx = to.x - m.x, dz = to.z - m.z, yaw = Math.atan2(dx, dz), ctx = { ...g.buildCtx(), L: g.L, me: { x: m.x, y: m.y, z: m.z } }; ctx.players = ctx.players.filter((q) => q !== m);
    let P = null;
    if (s.kind === 'bridge') { P = planBridge(g.world, ctx.me, yaw, ctx); if (P.ok && Math.hypot(P.to[0] - to.x, P.to[2] - to.z) > STACK_R + 1) P = null; }
    else { const d = Math.hypot(dx, dz) || 1, wall = g.world.query(to.x, to.z, 0.3, []).find((c) => c.t === 'c' && Math.abs(c.r - STACK_R) < 0.01), ex = to.x - dx / d * (STACK_R - 0.05), ez = to.z - dz / d * (STACK_R - 0.05); if (wall) P = planSteps(g.world, ctx.me, yaw, ctx, { x: ex, z: ez, y: to.top, col: wall, px: ex - dx / d * 0.4, pz: ez - dz / d * 0.4 }); }
    if (!P || !P.ok) { this.drop(); return; }
    this.plan = P; this.kind = s.kind; this.key = s.gift.id + s.kind; this.at = [m.x, m.z]; this.shown = true;
    g.batch.preview([{ parts: smartParts(P.k, P.x, P.y, P.z, P.r, P.a, P.b) }]);
  }
  // the stack you're at the bottom of (or on, if it's the lower of two)
  nearest(m) {
    let best = null, bd = NEAR;
    for (const gift of this.left()) {
      const v = gift.via, d = Math.hypot(gift.x - m.x, gift.z - m.z), dv = v ? Math.hypot(v.x - m.x, v.z - m.z) : 99;
      if (v && dv < STACK_R + 0.6 && Math.abs(m.y - v.top) < 0.8) return { gift, kind: 'bridge', to: gift };
      const to = v || gift, q = v ? Math.min(dv, d) : d; if (!m.grounded || m.y > to.top - 1.6 || q > bd) continue; bd = q; best = { gift, kind: 'steps', to };
    }
    return best;
  }
  drop(quiet) { this.plan = null; if (this.shown) { this.shown = false; if (!quiet) this.g.batch.preview(null); } }
  glow(t) { if (this.shown) { const k = 0.85 + Math.sin(t * 4) * 0.15; this.g.ghostMat.tint = [0.62 * k, 1.05 * k, 1.5 * k]; } }
  prompts(opts) {
    if (!this.plan) return; // (anything else you could do right here comes first)
    const P = this.plan, steps = this.kind === 'steps';
    opts.push({ d: 4.5, label: steps ? 'Build steps up!' : 'Build a bridge!', icon: steps ? 'bSteps' : 'bBridge', act: () => this.build(P) });
  }
  build(P) {
    const g = this.g, m = g.me.m, r = (v) => Math.round(v * 100) / 100; this.drop(); this.t = 1.4;
    g.send({ t: 'st', s: [r(m.x), r(m.y), r(m.z), r(m.vx), r(m.vy), r(m.vz), r(g.me.yaw), r(g.rig.pitch), g.me.anim, g.me.flagsOut] });
    g.send({ t: 'build', k: P.k, x: P.x, y: P.y, z: P.z, r: P.r, a: P.a, b: P.b }); g.me.view.onThrow();
    const T = g.profile.data.tips; if (!T.anywhere) { T.anywhere = 1; g.profile.save(); setTimeout(() => { if (g.alive !== false) g.ui.toast(g.ui.isTouch ? 'You can do that anywhere: tap the hammer, look up at something, and tap!' : 'You can do that anywhere: press B, look up at something, and click!', 'good', 'anywhere'); }, 5200); document.body.classList.remove('newbie'); }
  }
  dispose() { this.drop(); }
}
