// Launcher personalities you can see and hear: how each launcher's throw sounds, what its snowballs look
// like in the air, the trail they leave, how they bounce and how they burst. Purely cosmetic; what a launcher
// actually does (bounces, spread, splash, magic) is decided by the server from shared/content/items.js.
import { HEAVY } from '../../../shared/constants.js';

const R = Math.random;
const RED = [1, 0.25, 0.35], WHITE = [1, 1, 1], GOLD = [1, 0.82, 0.25], GREEN = [0.3, 0.95, 0.45], ICE = [0.65, 0.88, 1];
const PINK = [1, 0.55, 0.75], SNOW = [1.22, 1.24, 1.3], ICECHIP = [0.95, 1.12, 1.32];
const BLOW = [0.72, 0.83, 1.0]; // the Snow Blower's powder: a touch of cold blue, so the spray reads against white snow

// Which ball mesh a launcher's snowballs use (see Snowballs). Blizzard mixes snowballs and ice chips.
export function ballStyle(w, k = 0) {
  switch (w) {
    case 'goo': return 'gumdrop';
    case 'puck': return 'puck';
    case 'boomerang': return 'flake';
    case 'fan': case 'blower': return 'puff';
    case 'globe': return 'globe';
    case 'comet': return 'comet';
    case 'roller': return 'roller';
    case 'candycane': return 'mint';
    case 'santa': return 'ornament';
    case 'golden': return 'gold';
    case 'bauble': return 'bauble';
    case 'precision': case 'icicle': return 'shard';
    case 'blizzard': return k % 2 ? 'shard' : 'plain';
    default: return 'plain';
  }
}

// A ball's tint: gumdrops come in five flavours, one per throw; everything else in its launcher's colour.
const GUM = [[0.44, 0.84, 0.35], [1, 0.36, 0.54], [1, 0.7, 0.23], [0.63, 0.42, 1], [1, 0.88, 0.3]];
export function ballCol(w, col, seq = 0, k = 0) { return w === 'goo' ? GUM[Math.abs((seq | 0) + k) % GUM.length] : col; }

// The throw itself: sound, a flourish at the hand, and a little kick for the thrower.
export function throwFx(G, w, o, v, c, isMe) {
  const E = G.effects, A = G.audio, heavy = c >= HEAVY.charge && w !== 'popper';
  const pos = o, vol = isMe ? 0.8 : 0.6;
  const sp = Math.hypot(v[0], v[1], v[2]) || 1, fx = v[0] / sp, fy = v[1] / sp, fz = v[2] / sp;
  switch (w) {
    case 'cannon':
      A.play('cannon', { pos, vol });
      for (let i = 0; i < 9; i++) E.soft.add(o[0] + fx * 0.4, o[1] + fy * 0.4, o[2] + fz * 0.4, fx * (2 + R() * 3) + (R() - 0.5), fy * 2 + R(), fz * (2 + R() * 3) + (R() - 0.5), 0.8 + R() * 0.5, 0.35 + R() * 0.3, [0.95, 0.96, 1], { grav: -0.2, drag: 2.5, grow: 2, a: 0.6 });
      E.flash(o[0] + fx * 0.3, o[1] + fy * 0.3, o[2] + fz * 0.3, 1.2);
      if (isMe) { G.kick(0.9, 0, 3); G.rig.shake(0.22, 0.18); }
      break;
    case 'popper': A.play('pop', { pos, vol: vol * 0.8, pitch: 0.9 + R() * 0.4 }); break;
    case 'slingshot': A.play('twang', { pos, vol, pitch: 0.95 + R() * 0.1 }); break;
    case 'candycane':
      A.play('throw', { pos, vol, pitch: 1.1 }); A.play('pop', { pos, vol: vol * 0.5, pitch: 1.5 });
      E.sparkle(o[0], o[1], o[2], [1, 0.45, 0.6], 10, 0.6);
      break;
    case 'blizzard':
      A.play('whirl', { pos, vol });
      // a cloud of snow bursts out of the blaster and swirls away
      for (let i = 0; i < 12; i++) { const s = 2 + R() * 4; E.soft.add(o[0], o[1], o[2], fx * s + (R() - 0.5) * 2.5, fy * s + (R() - 0.5) * 1.5, fz * s + (R() - 0.5) * 2.5, 0.5 + R() * 0.4, 0.22 + R() * 0.25, [0.95, 0.98, 1], { grav: 0.5, drag: 3, grow: 1.6, a: 0.6 }); }
      for (let i = 0; i < 10; i++) E.glow.add(o[0], o[1], o[2], fx * 5 + (R() - 0.5) * 4, fy * 5 + (R() - 0.5) * 3, fz * 5 + (R() - 0.5) * 4, 0.4 + R() * 0.3, 0.05 + R() * 0.04, ICE, { grav: 2, drag: 3 });
      if (isMe) G.kick(0.45, (R() - 0.5) * 0.5, 1.5);
      break;
    case 'santa':
      A.play('magic', { pos, vol });
      // a ring of little golden stars pops out around the hand
      for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.28 + R(); E.stars.fly(o[0], o[1], o[2], Math.cos(a) * 2.6 + fx * 1.5, Math.sin(a) * 2 + 1.2, Math.sin(a + 1) * 2.6 + fz * 1.5, 0.06, i % 2 ? GOLD : [1, 0.95, 0.6], 0.5); }
      E.sparkle(o[0], o[1], o[2], GOLD, 12, 0.8);
      break;
    case 'golden': A.play('throw', { pos, vol, pitch: 1.05 }); A.play('ding', { pos, vol: vol * 0.25, pitch: 1.3 }); E.sparkle(o[0], o[1], o[2], GOLD, 8, 0.5); break;
    case 'icicle': A.play('throw', { pos, vol, pitch: 1.25 }); A.play('tink', { pos, vol: vol * 0.4, pitch: 1.8 }); E.sparkle(o[0], o[1], o[2], ICE, 6, 0.4); break;
    case 'boulder': A.play('heavy', { pos, vol: 1, pitch: 0.6 }); A.play('whoosh', { pos, vol: 0.8, pitch: 0.45 }); E.puff(o[0], o[1], o[2], 1.2, 18); break; // Thunderpaw heaves a boulder
    case 'precision': A.play('ping', { pos, vol }); E.flash(o[0] + fx * 0.3, o[1] + fy * 0.3, o[2] + fz * 0.3, 0.6, ICE); if (isMe) G.kick(0.35, 0, 1); break;
    case 'bauble': A.play('throw', { pos, vol, pitch: 1.15 }); A.play('tink', { pos, vol: vol * 0.4 }); break;
    // v0.19 launchers
    case 'goo': A.play('squish', { pos, vol: vol * 0.7, pitch: 1.25 + R() * 0.2 }); break;
    case 'puck': A.play('throw', { pos, vol, pitch: 1.3 }); A.play('tink', { pos, vol: vol * 0.35, pitch: 0.8 }); break;
    case 'boomerang': A.play('whirl', { pos, vol: vol * 0.7, pitch: 1.6 }); E.sparkle(o[0], o[1], o[2], ICE, 8, 0.5); break;
    case 'fan':
      A.play('gust', { pos, vol });
      // a cone of powder bursts out of the fan
      for (let i = 0; i < 16; i++) { const s = 4 + R() * 6; E.soft.add(o[0], o[1], o[2], fx * s + (R() - 0.5) * 4, fy * s + (R() - 0.5) * 2, fz * s + (R() - 0.5) * 4, 0.35 + R() * 0.3, 0.2 + R() * 0.25, [0.96, 0.98, 1], { grav: 0.5, drag: 3, grow: 1.8, a: 0.7 }); }
      if (isMe) G.kick(0.4, 0, 1.5);
      break;
    case 'blower':
      // each puff of the spray: a gust of powder out of the nozzle (the roar is one loop: Audio.blower), and
      // a faint shudder of the view in your hands
      for (let i = 0; i < 3; i++) { const s = 1.5 + R() * 4; E.soft.add(o[0] + fx * 0.1, o[1] + fy * 0.1, o[2] + fz * 0.1, fx * s + (R() - 0.5) * 1.4, fy * s + (R() - 0.5) * 0.9, fz * s + (R() - 0.5) * 1.4, 0.22 + R() * 0.12, 0.17 + R() * 0.12, BLOW, { grav: 0, drag: 4, grow: 2.2, a: 0.78 }); }
      // grains of snow streaming out with it (lit little bits read against bright snow where soft puffs can't)
      for (let i = 0; i < 3; i++) { const s = 10 + R() * 8; E.chunks.add(o[0], o[1], o[2], fx * s + (R() - 0.5) * 3, fy * s + (R() - 0.5) * 1.8 + 0.6, fz * s + (R() - 0.5) * 3, 0.026 + R() * 0.026, SNOW, { life: 0.3 + R() * 0.18, grav: 4, drag: 1.2, stretch: 1.8 }); }
      if (R() < 0.5) E.glow.add(o[0], o[1], o[2], fx * 4 + (R() - 0.5), fy * 4, fz * 4 + (R() - 0.5), 0.18, 0.04, ICE, { grav: 0, drag: 3 });
      if (isMe) G.kick(0.05, (R() - 0.5) * 0.06, 0);
      break;
    case 'roller': A.play('throw', { pos, vol, pitch: 0.75 }); A.play('heavy', { pos, vol: vol * 0.5 }); if (isMe) G.kick(0.5, 0, 2); break;
    case 'globe': A.play('throw', { pos, vol, pitch: 0.95 }); A.play('ding', { pos, vol: vol * 0.25, pitch: 1.6 }); E.sparkle(o[0], o[1], o[2], [0.8, 0.94, 1], 8, 0.5); break;
    case 'comet':
      A.play('magic', { pos, vol, pitch: 1.35 }); A.play('ping', { pos, vol: vol * 0.5, pitch: 0.7 });
      E.flash(o[0] + fx * 0.3, o[1] + fy * 0.3, o[2] + fz * 0.3, 0.9, [0.5, 1, 0.85]);
      if (isMe) G.kick(0.4, 0, 1.2);
      break;
    default: A.play('throw', { pos, vol, pitch: 1 - c * 0.25 + R() * 0.1 });
  }
  if (heavy) {
    // a fully packed throw: a deep whoosh, a burst of frost off the hand, and a shove of the camera
    A.play('heavy', { pos, vol: isMe ? 0.9 : 0.6 });
    for (let i = 0; i < 8; i++) E.glow.add(o[0], o[1], o[2], fx * 3 + (R() - 0.5) * 2.5, fy * 3 + (R() - 0.5) * 2, fz * 3 + (R() - 0.5) * 2.5, 0.35, 0.09, [0.8, 0.95, 1], { grav: 0, drag: 4 });
    E.flash(o[0], o[1], o[2], 0.9, [0.85, 0.96, 1]);
    if (isMe) G.kick(0.75, 0, 3.5);
  }
}

// Per-frame trail for a snowball in flight. b has x,y,z,vx,vy,vz,age,c (charge),w and an optional k.
export function trailFx(E, b, dt) {
  const heavy = b.c >= HEAVY.charge && b.w !== 'popper', packed = b.c >= 0.6 && b.w !== 'popper';
  if (packed) {
    // packed snowballs leave a frosty streak; fully packed ones become a glowing comet
    const n = heavy ? 3 : 1;
    for (let i = 0; i < n; i++) { const t = R() * 0.02; E.soft.add(b.x - b.vx * t, b.y - b.vy * t, b.z - b.vz * t, (R() - 0.5) * 0.4, (R() - 0.5) * 0.3, (R() - 0.5) * 0.4, 0.28 + R() * 0.15, b.r * (heavy ? 1.6 : 1.1), [0.94, 0.98, 1], { grav: 0, drag: 2, grow: 0.6, a: heavy ? 0.7 : 0.45 }); }
    if (heavy) { E.glow.add(b.x, b.y, b.z, 0, 0, 0, 0.16, b.r * 2.2, [0.65, 0.88, 1], { grav: 0, drag: 0, a: 0.55 }); if (R() < 0.35) E.glow.add(b.x, b.y, b.z, (R() - 0.5) * 2, (R() - 0.5) * 2, (R() - 0.5) * 2, 0.45, 0.05, WHITE, { grav: 1, drag: 2 }); }
  }
  switch (b.w) {
    case 'candycane': {
      // a red-and-white peppermint helix
      const sp = Math.hypot(b.vx, b.vy, b.vz) || 1, ux = b.vx / sp, uy = b.vy / sp, uz = b.vz / sp;
      let sx = uz, sz = -ux; const sl = Math.hypot(sx, sz) || 1; sx /= sl; sz /= sl;
      const upx = uy * sz, upy = uz * sx - ux * sz, upz = -uy * sx;
      const ph = b.age * 24, rr = 0.2;
      for (const k of [0, Math.PI]) {
        const c = Math.cos(ph + k) * rr, s = Math.sin(ph + k) * rr;
        const x = b.x + sx * c + upx * s, y = b.y + upy * s, z = b.z + sz * c + upz * s;
        E.soft.add(x, y, z, 0, 0, 0, 0.4, 0.11, k ? WHITE : [0.95, 0.12, 0.25], { grav: 0, drag: 0, a: 0.95 });
      }
      break;
    }
    case 'blizzard':
      if (R() < 0.8) E.soft.add(b.x, b.y, b.z, (R() - 0.5) * 1.5, (R() - 0.5) * 1.2, (R() - 0.5) * 1.5, 0.35 + R() * 0.2, 0.05 + R() * 0.05, WHITE, { grav: 1, drag: 2, a: 0.8 });
      if (R() < 0.25) E.glow.add(b.x, b.y, b.z, 0, 0, 0, 0.25, 0.06, ICE, { grav: 0, drag: 0 });
      break;
    case 'santa': {
      // stardust in Christmas colours, and now and then a tiny spinning star left twinkling behind
      const cols = [RED, GREEN, GOLD];
      // (alpha-blended so the colours show against bright snow too, plus a few additive twinkles)
      for (let i = 0; i < 2; i++) E.soft.add(b.x + (R() - 0.5) * 0.25, b.y + (R() - 0.5) * 0.25, b.z + (R() - 0.5) * 0.25, (R() - 0.5) * 0.6, -0.2 - R() * 0.4, (R() - 0.5) * 0.6, 0.55 + R() * 0.35, 0.07 + R() * 0.05, [[0.95, 0.15, 0.25], [0.15, 0.75, 0.3], [1, 0.75, 0.1]][(R() * 3) | 0], { grav: 0.6, drag: 1.2, a: 0.95 });
      if (R() < 0.6) E.glow.add(b.x, b.y, b.z, (R() - 0.5) * 0.4, 0, (R() - 0.5) * 0.4, 0.5, 0.08, cols[(R() * 3) | 0], { grav: 0, drag: 1 });
      b.starT = (b.starT || 0) - dt;
      if (b.starT <= 0) { b.starT = 0.09; E.stars.fly(b.x, b.y, b.z, (R() - 0.5) * 0.8, 0.3, (R() - 0.5) * 0.8, 0.05, R() < 0.5 ? GOLD : [1, 0.95, 0.7], 0.55, { grav: 0.5, drag: 1 }); }
      break;
    }
    case 'golden':
      if (R() < 0.8) E.glow.add(b.x, b.y, b.z, (R() - 0.5) * 0.5, 0.2, (R() - 0.5) * 0.5, 0.4, 0.09, [1, 0.9, 0.55], { grav: 0, drag: 1 });
      if (R() < 0.3) E.glow.add(b.x, b.y, b.z, (R() - 0.5) * 1.5, R() * 1.5, (R() - 0.5) * 1.5, 0.5, 0.05, WHITE, { grav: 2, drag: 1.5 });
      break;
    case 'boulder':
      // a great tumbling snowball shedding powder as it flies
      if (R() < 0.9) E.soft.add(b.x + (R() - 0.5) * b.r, b.y + (R() - 0.5) * b.r, b.z + (R() - 0.5) * b.r, (R() - 0.5) * 0.8, 0.2, (R() - 0.5) * 0.8, 0.7 + R() * 0.4, b.r * 0.9, [0.96, 0.97, 1], { grav: 0.5, drag: 1.2, grow: 1.4, a: 0.5 });
      break;
    case 'icicle':
      // Jack's frost paint: a glittering pale-blue sparkle trail
      if (R() < 0.9) E.glow.add(b.x, b.y, b.z, (R() - 0.5) * 0.6, (R() - 0.5) * 0.4, (R() - 0.5) * 0.6, 0.35, 0.07, [0.62, 0.86, 1], { grav: 0, drag: 1.5, a: 0.9 });
      if (R() < 0.5) E.soft.add(b.x, b.y, b.z, (R() - 0.5) * 0.3, 0.1, (R() - 0.5) * 0.3, 0.3, 0.12, [0.72, 0.88, 1], { grav: 0, drag: 2, grow: 0.8, a: 0.55 });
      break;
    case 'precision':
      // a long, thin, straight streak
      for (let i = 0; i < 3; i++) { const t = (i / 3) * dt; E.glow.add(b.x - b.vx * t, b.y - b.vy * t, b.z - b.vz * t, 0, 0, 0, 0.22, 0.05, [0.6, 0.85, 1], { grav: 0, drag: 0, a: 0.9 }); }
      break;
    case 'cannon':
      if (R() < 0.6) E.soft.add(b.x, b.y, b.z, (R() - 0.5) * 0.6, 0.3, (R() - 0.5) * 0.6, 0.6 + R() * 0.3, b.r * 1.3, [0.96, 0.97, 1], { grav: -0.2, drag: 1.5, grow: 1.2, a: 0.45 });
      break;
    case 'bauble':
      if (R() < 0.5) E.glow.add(b.x, b.y, b.z, 0, 0.1, 0, 0.3, 0.07, PINK, { grav: 0, drag: 1 });
      break;
    // v0.19 launchers
    case 'fan': {
      // the puff itself: soft billows of powder that swell and thin out as they melt away
      const life = b.life || 0.4, k = Math.min(1, (b.lt || 0) / life);
      for (let i = 0; i < 2; i++) E.soft.add(b.x + (R() - 0.5) * 0.3, b.y + (R() - 0.5) * 0.3, b.z + (R() - 0.5) * 0.3, b.vx * 0.3 + (R() - 0.5), b.vy * 0.3 + (R() - 0.5) * 0.6, b.vz * 0.3 + (R() - 0.5), 0.3 + R() * 0.15, b.r * (1.2 + k * 1.6), [0.97, 0.98, 1], { grav: 0, drag: 2.5, grow: 1.4, a: 0.55 * (1 - k * 0.6) });
      break;
    }
    case 'blower': {
      // a billow of powder that swells and thins as it flies, so the puffs run together into one gusty cone
      if (R() > (E.mul || 1)) break; // (fewer on Low graphics)
      const life = b.life || 0.38, k = Math.min(1, (b.lt || 0) / life);
      // (they keep only a little of the puff's speed, so the cone stays filled right back to the nozzle)
      for (let i = 0; i < 2; i++) E.soft.add(b.x + (R() - 0.5) * 0.2 * (1 + k), b.y + (R() - 0.5) * 0.2 * (1 + k), b.z + (R() - 0.5) * 0.2 * (1 + k), b.vx * 0.14 + (R() - 0.5) * 1.1, b.vy * 0.14 + (R() - 0.5) * 0.6 + 0.25, b.vz * 0.14 + (R() - 0.5) * 1.1, 0.24 + R() * 0.12, b.r * (0.55 + k * 2.3), BLOW, { grav: -0.1, drag: 2.5, grow: 1.3, a: 0.68 * (1 - k * 0.45) });
      if (R() < 0.12) E.glow.add(b.x, b.y, b.z, (R() - 0.5) * 1.5, (R() - 0.5), (R() - 0.5) * 1.5, 0.35, 0.035, WHITE, { grav: 0.5, drag: 2 });
      break;
    }
    case 'roller':
      if (b.rolling) {
        // snow sprays off it, and it leaves a track pressed into the snow
        if (R() < 0.7) E.soft.add(b.x - b.vx * 0.04, b.y - b.r * 0.7, b.z - b.vz * 0.04, (R() - 0.5) * 2, 1 + R() * 1.5, (R() - 0.5) * 2, 0.45 + R() * 0.25, b.r * (0.4 + R() * 0.4), SNOW, { grav: 2, drag: 2, a: 0.7 });
        b.trk = (b.trk || 0) + Math.hypot(b.vx, b.vz) * dt;
        if (b.trk > 0.7) { b.trk = 0; const W = E.game && E.game.world; E.decals.add(b.x, b.y - b.r, b.z, W && b.y < 900 ? W.T.normalAt(b.x, b.z) : [0, 1, 0], b.r * 1.3, [0.92, 0.95, 1], 10); }
        b.rum = (b.rum || 0) - dt;
        if (b.rum <= 0 && E.game) { b.rum = 0.28; E.game.audio.play('rollrum', { pos: [b.x, b.y, b.z], vol: Math.min(0.8, 0.25 + b.r) }); }
      }
      break;
    case 'boomerang':
      if (R() < 0.8) E.glow.add(b.x, b.y, b.z, (R() - 0.5) * 0.3, 0, (R() - 0.5) * 0.3, 0.35, 0.06, [0.7, 0.9, 1], { grav: 0, drag: 1 });
      break;
    case 'comet': {
      // an aurora ribbon: green and violet light streaming behind, with a few twinkles
      // (starting a little behind the ball and fairly faint, so the colours don't pile up into plain white)
      for (let i = 0; i < 2; i++) { const t = 0.012 + (i / 2) * dt; E.glow.add(b.x - b.vx * t, b.y - b.vy * t, b.z - b.vz * t, (R() - 0.5) * 0.5, (R() - 0.5) * 0.5, (R() - 0.5) * 0.5, 0.4, 0.09, i % 2 ? [0.25, 0.9, 0.6] : [0.6, 0.3, 0.95], { grav: 0, drag: 1.5, a: 0.55 }); }
      b.starT = (b.starT || 0) - dt;
      if (b.starT <= 0) { b.starT = 0.07; E.stars.fly(b.x, b.y, b.z, (R() - 0.5) * 0.8, 0.2, (R() - 0.5) * 0.8, 0.04, [0.6, 1, 0.85], 0.5, { grav: 0.3, drag: 1 }); }
      break;
    }
    case 'goo':
      if (R() < 0.3) E.soft.add(b.x, b.y - b.r, b.z, 0, -1, 0, 0.3, b.r * 0.35, b.col || GREEN, { grav: 6, drag: 0.5, a: 0.9 });
      break;
    case 'globe':
      if (R() < 0.6) E.glow.add(b.x + (R() - 0.5) * 0.4, b.y + (R() - 0.5) * 0.4, b.z + (R() - 0.5) * 0.4, (R() - 0.5) * 0.6, -0.3, (R() - 0.5) * 0.6, 0.6, 0.05, WHITE, { grav: 0.6, drag: 1 });
      break;
  }
}

// A bounce (Bauble Bouncer, Santa's launcher, and the candy cane's springy boings).
export function bounceFx(G, b) {
  const E = G.effects, A = G.audio, pos = [b.x, b.y, b.z];
  b.sq = 0.16; // squash
  b.nb = (b.nb || 0) + 1;
  if (b.w === 'candycane') {
    A.play('boing', { pos, vol: 0.7, pitch: 0.95 + b.nb * 0.18 });
    const floor = b.y - b.r;
    for (let i = 0; i < 10; i++) { const a = R() * 6.28, v = 1.5 + R() * 2; E.chunks.add(b.x, floor + 0.05, b.z, Math.cos(a) * v, 2 + R() * 2.5, Math.sin(a) * v, 0.045 + R() * 0.04, i % 2 ? [1.1, 0.2, 0.3] : SNOW, { floor, life: 0.9 }); }
    for (let i = 0; i < 14; i++) { const a = (i / 14) * 6.28; E.glow.add(b.x, floor + 0.1, b.z, Math.cos(a) * 3, 0.4, Math.sin(a) * 3, 0.3, 0.08, i % 2 ? [1, 0.5, 0.65] : WHITE, { grav: 0, drag: 4 }); }
    E.puff(b.x, floor, b.z, 0.4, 6);
    const W = G.world; E.decals.add(b.x, floor, b.z, W && W.T && b.y < 900 ? W.T.normalAt(b.x, b.z) : [0, 1, 0], 0.32, [1, 0.8, 0.86], 8);
  } else if (b.w === 'santa') {
    A.play('tink', { pos, vol: 0.5, pitch: 1.2 }); E.sparkle(b.x, b.y, b.z, GOLD, 12, 1);
  } else if (b.w === 'puck') {
    // a skip: a bright tick that rises with each skip and a spray of ice dust
    A.play('skip', { pos, vol: 0.6, pitch: 0.9 + b.nb * 0.12 });
    const floor = b.y - b.r;
    for (let i = 0; i < 8; i++) { const a = R() * 6.28, v = 1 + R() * 2; E.glow.add(b.x, floor + 0.05, b.z, Math.cos(a) * v + b.vx * 0.15, 0.8 + R(), Math.sin(a) * v + b.vz * 0.15, 0.3, 0.05, ICE, { grav: 4, drag: 2 }); }
    E.puff(b.x, floor, b.z, 0.25, 4);
  } else if (b.w === 'roller') {
    // touchdown: it lands with a thump and starts to roll
    A.play('thump', { pos, vol: 0.7 }); E.puff(b.x, b.y - b.r, b.z, 0.7, 10);
  } else if (b.w === 'globebit') {
    A.play('tink', { pos, vol: 0.3, pitch: 1.6 + R() * 0.3 }); E.puff(b.x, b.y - b.r, b.z, 0.2, 3);
  } else {
    A.play(b.w === 'bauble' ? 'tink' : 'bounce', { pos, vol: 0.5 }); E.splash(b.x, b.y, b.z, 0.4, b.col || WHITE);
  }
}

// The burst. Returns how "big" it felt (for camera kicks near you).
export function impactFx(G, b, x, y, z, nrm, onPlayer) {
  const E = G.effects, A = G.audio, pos = [x, y, z];
  const w = b ? b.w : 'snowball', r = b ? b.r : 0.16, c = b ? b.c || 0 : 0;
  const heavy = c >= HEAVY.charge && w !== 'popper';
  const size = Math.max(0.5, r * 6);
  const base = { size, heavy, nrm, onPlayer };
  switch (w) {
    case 'candycane':
      E.snowImpact(x, y, z, { ...base, col: SNOW, col2: [1.1, 0.25, 0.33], decal: [1, 0.72, 0.8], glint: [1, 0.55, 0.7], flash: [1, 0.8, 0.88] });
      E.confetti(x, y + 0.2, z, [RED, WHITE, [1, 0.6, 0.7]], 18, 3, 4);
      E.sparkle(x, y + 0.3, z, [1, 0.45, 0.6], 16, 1.3);
      A.play('pop', { pos, vol: 0.7, pitch: 1.3 }); A.play('impact', { pos, vol: 0.8, size: 1.3 });
      return 1.2;
    case 'blizzard':
      E.snowImpact(x, y, z, { ...base, size: size * 0.8, col: SNOW, col2: ICECHIP, stretch: 1.6, mist: [0.85, 0.94, 1], decal: [0.92, 0.97, 1.02] });
      A.play('impact', { pos, vol: 0.45, size: 0.6, pitch: 1.2 + R() * 0.3 }); if (R() < 0.4) A.play('tink', { pos, vol: 0.25, pitch: 1.5 + R() * 0.5 });
      return 0.5;
    case 'santa':
      // a present pops open: gift-wrap confetti, a burst of stars and a glittery chime
      E.snowImpact(x, y, z, { ...base, col: SNOW, col2: [1.2, 0.95, 0.35], decal: [1, 0.9, 0.62], glint: GOLD, flash: [1, 0.92, 0.7] });
      E.confetti(x, y + 0.2, z, [RED, GREEN, GOLD, WHITE], 26, 3.5, 5);
      E.starBurst(x, y + 0.3, z, [GOLD, RED, GREEN], 7, 5, 0.12);
      for (let i = 0; i < 20; i++) { const a = (i / 20) * 6.28; E.glow.add(x, y + 0.2, z, Math.cos(a) * 4, 0.6, Math.sin(a) * 4, 0.45, 0.1, i % 3 === 0 ? RED : i % 3 === 1 ? GREEN : GOLD, { grav: 0, drag: 3.5 }); }
      A.play('present', { pos, vol: 0.8 });
      return 1.2;
    case 'golden':
      E.snowImpact(x, y, z, { ...base, col: [1.2, 0.95, 0.35], col2: SNOW, decal: [1, 0.86, 0.42], glint: GOLD, flash: [1, 0.9, 0.6] });
      E.sparkle(x, y + 0.3, z, GOLD, 18, 1.2);
      A.play('impact', { pos, vol: 0.7, size }); A.play('coin', { pos, vol: 0.5 });
      return 1;
    case 'bauble':
      E.snowImpact(x, y, z, { ...base, col: b && b.col ? b.col : PINK, col2: SNOW, stretch: 1.7, decal: [1, 0.78, 0.88], glint: PINK });
      A.play('tink', { pos, vol: 0.6, pitch: 1.4 }); A.play('impact', { pos, vol: 0.5, size: 0.8 });
      return 0.8;
    case 'boulder':
      // it shatters into a heap of snowballs (the Room drops them as a pickup)
      E.snowImpact(x, y, z, { ...base, size: 2.6, heavy: true });
      E.puff(x, y, z, 2.6, 46);
      A.play('boomph', { pos, vol: 1, pitch: 0.75 }); A.play('crumble', { pos, vol: 0.7 });
      if (G.me && G.me.m && Math.hypot(G.me.m.x - x, G.me.m.z - z) < 9) G.kick(0.45);
      return 1.6;
    case 'icicle':
      E.snowImpact(x, y, z, { ...base, col: [0.66, 0.85, 1], col2: SNOW, stretch: 1.2, decal: [0.78, 0.9, 1], glint: ICE, flash: [0.7, 0.9, 1] });
      A.play('tink', { pos, vol: 0.5, pitch: 1.6 }); A.play('impact', { pos, vol: 0.6, size: 0.8, pitch: 1.15 });
      return 0.8;
    case 'precision':
      E.snowImpact(x, y, z, { ...base, size: size * 0.9, col: ICECHIP, col2: SNOW, stretch: 1.4, glint: ICE, flash: [0.7, 0.9, 1] });
      A.play('impact', { pos, vol: 0.7, size: 0.8, pitch: 1.25 });
      return 0.9;
    case 'cannon':
      E.snowImpact(x, y, z, { ...base, size: size * 1.15, heavy: true });
      E.puff(x, y, z, 1.6, 30);
      A.play('boomph', { pos, vol: 0.95 });
      return 2.2;
    case 'popper':
      E.snowImpact(x, y, z, { ...base, size: 0.5, decal: false });
      A.play('impact', { pos, vol: 0.3, size: 0.4, pitch: 1.5 });
      return 0.3;
    // v0.19 launchers
    case 'goo': {
      const gc = (b && b.col) || GREEN;
      E.snowImpact(x, y, z, { ...base, size: size * 0.8, col: gc.map((v) => v * 1.15), col2: SNOW, decal: gc.map((v) => 0.75 + v * 0.3), glint: gc });
      for (let i = 0; i < 8; i++) { const a = R() * 6.28, v = 1.2 + R() * 1.8; E.chunks.add(x, y + 0.05, z, Math.cos(a) * v, 1.5 + R() * 2, Math.sin(a) * v, 0.04 + R() * 0.04, gc, { floor: y, life: 0.7 }); }
      A.play('squish', { pos, vol: 0.7, pitch: 0.9 + R() * 0.3 });
      return 0.7;
    }
    case 'puck':
      E.snowImpact(x, y, z, { ...base, size: size * 0.9, col: ICECHIP, col2: SNOW, stretch: 1.5, glint: ICE, flash: [0.75, 0.92, 1] });
      A.play('tink', { pos, vol: 0.6, pitch: 1.1 }); A.play('impact', { pos, vol: 0.5, size: 0.7, pitch: 1.3 });
      return 0.8;
    case 'boomerang':
      E.snowImpact(x, y, z, { ...base, col: SNOW, col2: ICECHIP, glint: ICE, flash: [0.8, 0.94, 1] });
      E.starBurst(x, y + 0.2, z, [ICE, WHITE], 5, 3.5, 0.08);
      A.play('impact', { pos, vol: 0.7, size: 0.9, pitch: 1.2 }); A.play('tink', { pos, vol: 0.4, pitch: 1.5 });
      return 0.9;
    case 'fan':
      // a gust only puffs: no splat, and only the middle puff of a fan makes a sound
      E.puff(x, y, z, 0.5, 5);
      if (!b || !b.k) A.play('poof', { pos, vol: 0.4, pitch: 1.3 });
      return 0.3;
    case 'blower':
      // a spray puff just puffs out (hits on people get their sound from Game.streamHitFx)
      E.puff(x, y, z, 0.35, 3);
      if (!onPlayer && R() < 0.12) A.play('poof', { pos, vol: 0.25, pitch: 1.3 + R() * 0.3 });
      return 0.2;
    case 'roller': {
      const s = r / ((b && b.r0) || 0.26);
      E.snowImpact(x, y, z, { ...base, size: size * 1.1, heavy: s > 1.8 });
      E.puff(x, y, z, 0.8 + s * 0.5, 14 + Math.round(s * 8));
      A.play('boomph', { pos, vol: Math.min(1, 0.55 + s * 0.15), pitch: 1.15 - s * 0.1 });
      return 1 + s * 0.5;
    }
    case 'globe':
      E.snowImpact(x, y, z, { ...base, col: [0.85, 0.95, 1.1], col2: SNOW, glint: ICE, flash: [0.8, 0.95, 1] });
      return 1.1;
    case 'globebit':
      E.snowImpact(x, y, z, { ...base, size: 0.55, decal: false });
      A.play('impact', { pos, vol: 0.35, size: 0.45, pitch: 1.4 });
      return 0.35;
    case 'comet':
      E.snowImpact(x, y, z, { ...base, col: [0.6, 1.15, 0.95], col2: [0.85, 0.6, 1.1], glint: [0.5, 1, 0.8], flash: [0.6, 1, 0.85] });
      E.starBurst(x, y + 0.3, z, [[0.5, 1, 0.8], [0.8, 0.5, 1]], 6, 4.5, 0.1);
      for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.28; E.glow.add(x, y + 0.2, z, Math.cos(a) * 3.5, 0.5, Math.sin(a) * 3.5, 0.45, 0.09, i % 2 ? [0.4, 1, 0.75] : [0.75, 0.45, 1], { grav: 0, drag: 3 }); }
      A.play('magic', { pos, vol: 0.6, pitch: 1.2 }); A.play('impact', { pos, vol: 0.6, size: 0.9 });
      return 1.1;
    default:
      E.snowImpact(x, y, z, { ...base });
      A.play(heavy ? 'boomph' : 'impact', { pos, vol: heavy ? 0.9 : 0.7, size });
      return heavy ? 1.8 : size;
  }
}
