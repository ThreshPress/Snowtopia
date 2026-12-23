// How Gullible moves (v0.31), on top of CharacterView: on the wing (a few strong flaps, then a glide, banking into
// his circle), hovering with his wings up before a dive, the dive itself, stuck in the deck by the beak with his feet
// paddling the air, and, once the lamp's lit, small and sheepish. The Room decides which (shared/sim/gull.js), through
// his flags: 1 hovering, 2048 diving, 1024 stuck, 4 standing about.
import { Spring, smooth } from './anim.js';

const mix = (a, b, k) => a + (b - a) * k, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const SMALL = 0.36; // his real size, next to the frosted-up one

export class GullRig {
  constructor(view) {
    this.v = view; this.kind = 'gull'; this.t = 0; this.w = 0; this.bank = 0; this.k = { fly: 1, hover: 0, dive: 0, stuck: 0, stand: 0 };
    this.size = 1; this.shrink = false; this.shake = new Spring(260, 0.18); this.full = view.rig.scale; this.h0 = view.height; this.ev = ''; this.evT = 9;
    this.crest = view.jig[0] && view.jig[0].n; // (the icicles on his head melt with the rest of the frost paint)
  }
  event(k) { this.ev = k; this.evT = 0; if (k === 'bonk') this.shake.kick(9); }
  dispose() {}
  base(dt, s) {
    const v = this.v, r = v.root, f = s.flags | 0, K = this.k; this.t += dt; this.evT += dt;
    const mode = f & 1024 ? 'stuck' : f & 2048 ? 'dive' : f & 4 ? 'stand' : f & 1 ? 'hover' : 'fly';
    for (const m in K) K[m] += ((m === mode ? 1 : 0) - K[m]) * Math.min(1, dt * (m === 'dive' || mode === 'dive' ? 12 : 8));
    // how big he is (the frost paint melting off him)
    this.size += ((this.shrink ? SMALL : 1) - this.size) * Math.min(1, dt * (this.shrink ? 2.2 : 20));
    const S = this.full * this.size; r.setScale(S); v.height = this.h0 * this.size;
    if (this.crest) this.crest.visible = !this.shrink;
    // wingbeats: hard while he hovers, lazy on the wing (four flaps and a glide)
    const lazy = 0.5 + 0.5 * Math.sin(this.t * 0.9), rate = 6.2 * K.hover + (3.6 + 2 * lazy) * K.fly + 11 * K.stuck + 2 * K.dive;
    this.w += dt * rate * (this.shrink ? 1.8 : 1);
    const beat = Math.sin(this.w * 1.6), glide = smooth(clamp((lazy - 0.35) * 2, 0, 1));
    this.bank += (clamp(-v.turnR * 0.55, -0.55, 0.55) - this.bank) * Math.min(1, dt * 4);
    const air = K.fly + K.hover + K.dive;
    // the wings: out (0 folded at his sides .. 1.57 level .. more is up), swept (back along his body), turned
    const out = 1.5 * K.fly + 1.75 * K.hover + 1.25 * K.dive + 1.15 * K.stuck + 0.16 * K.stand + beat * (0.5 * K.fly * (0.35 + 0.65 * glide) + 0.72 * K.hover + 0.06 * K.dive + 0.5 * K.stuck);
    const sweep = 0.12 * K.fly + 0.95 * K.dive + 0.25 * K.stuck + 0.08 * K.stand, flapTilt = Math.cos(this.w * 1.6) * (0.22 * K.hover + 0.14 * K.fly);
    // (a shrug when he works out what he's been guarding)
    const shrug = this.ev === 'shrug' ? Math.sin(clamp(this.evT / 1.6, 0, 1) * Math.PI) : 0;
    v.armL.setRot(flapTilt, -sweep, -(out + shrug * 0.9)); v.armR.setRot(flapTilt, sweep, out + shrug * 0.9);
    // the whole bird: nose up to hover, nose down in the dive (levelling out as he gets low), beak in the planks
    const down = clamp(-(v.vyEst || 0) / 14, 0, 1);
    const pitch = 0.16 * K.fly - 0.42 * K.hover + (0.25 + 0.75 * down) * K.dive + 1.2 * K.stuck, c = 0.52 * S;
    const bob = (Math.sin(this.w * 1.6 + 1.2) * 0.1 * K.hover - beat * 0.06 * K.fly) * S, yw = s.yaw, sh = this.shake.step(0, dt);
    r.rot[0] += pitch; r.rot[2] += this.bank * K.fly + sh * 0.06 + Math.sin(this.t * 23) * 0.05 * K.stuck;
    const fwd = -Math.sin(pitch) * c + 0.1 * S * K.stuck; // (turning about his middle, not his feet)
    r.pos[0] += Math.sin(yw) * fwd; r.pos[2] += Math.cos(yw) * fwd; r.pos[1] += c * (1 - Math.cos(pitch)) + bob + 0.13 * S * K.stuck;
    // feet: tucked back in flight, paddling when he's stuck, planted (and waddling) when he's down
    const pad = Math.sin(this.t * 15) * 0.7 * K.stuck, step = s.speed > 0.4 ? Math.sin(this.t * 14) * 0.5 * K.stand : 0;
    v.legL.setRot(1.25 * air - 0.4 * K.stuck + pad + step, 0, 0); v.legR.setRot(1.25 * air - 0.4 * K.stuck - pad - step, 0, 0);
    if (K.stand > 0.3 && s.speed > 0.4) r.rot[2] += Math.sin(this.t * 14) * 0.1;
    // the head: level however he's pitched, darting about like a bird's; tugging when it's stuck
    const dart = Math.round(Math.sin(this.t * 0.9) * 1.6) * 0.22 * K.stand, tug = Math.max(0, Math.sin(this.t * 7)) * K.stuck;
    this.dart = (this.dart || 0) + (dart - (this.dart || 0)) * Math.min(1, dt * 16);
    v.head.setRot(-pitch * 0.75 * (1 - K.stuck) - 0.12 * K.stuck + tug * 0.1, this.dart, shrug * 0.35 + Math.sin(this.t * 1.3) * 0.03);
    v.body.setRot(-tug * 0.12 * K.stuck, 0, 0);
    v.body.setScale(1 + 0.02 * beat * air, 1 - 0.03 * beat * air, 1);
    return true;
  }
  over() {}
}
void mix;
