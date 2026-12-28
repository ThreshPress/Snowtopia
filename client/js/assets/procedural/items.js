// Procedural models for equipment, cosmetics, loot, collectibles and pets.
import { GB, GQ, EMIT, withQuality } from '../../engine/geometry.js';
import { C } from '../palette.js';
import { COSMETICS, LAUNCHERS, RARITIES } from '../../../../shared/content/items.js';
import { stripedPole, bulb, pole } from './props.js';
import { panHat, cookieHat, minerHat, towerHat, copilotHat, driverHat, stationHat } from './hats.js';
import { houseHat, mugHat, trainHat, drumHat, gingerPup, owlet } from './familypack.js';
import { blob, blobZ, eye, mouth, tube, SURF } from './sculpt.js';
import { deerWhole } from './deer.js';

// ---- hats (built at the hat anchor; r = head radius) ----
// a band from ear to ear over the crown, lying close to the hair
function headBand(g, r, col) { const n = 14, at = (i) => { const a = (i / n) * Math.PI; return [Math.cos(a) * 0.282, -0.14 + Math.sin(a) ** 0.85 * 0.255]; }; for (let i = 0; i < n; i++) { const [x, y] = at(i), [X, Y] = at(i + 1); pole(g, x, y, 0, X, Y, 0, r, r, 7, col, { jitter: 0, bevel: 0 }); } }
export function buildHat(g, id, r = 0.25, pal = {}) {
  const k = r / 0.25;
  g.pushT(0, 0, 0, 0, 0, 0, k);
  switch (id) {
    case 'hat_beanie':
      g.sphere(0, -0.06, 0, 0.27, pal.accent || C.red, { detail: 1, sy: 0.7, cut: 0, smooth: true });
      g.cyl(0, -0.08, 0, 0.28, 0.28, 0.09, 12, C.white, { jitter: 0 });
      break;
    case 'hat_pompom':
      g.sphere(0, -0.06, 0, 0.27, '#3d9bff', { detail: 2, sy: 0.9, cut: 0, smooth: true });
      for (let i = 0; i < 3; i++) { const y = 0.03 + i * 0.065, r = (h) => 0.276 * Math.sqrt(1 - ((h + 0.06) / 0.25) ** 2); g.cyl(0, y, 0, r(y + 0.03), r(y), 0.03, 24, C.white, { jitter: 0, caps: false, bevel: 0 }); } // (stripes that follow the cap's round top)
      g.cyl(0, -0.08, 0, 0.28, 0.28, 0.09, 12, C.red, { jitter: 0 });
      g.sphere(0, 0.25, 0, 0.11, C.white, { detail: 1, noise: 0.25 });
      break;
    case 'hat_earmuffs':
      headBand(g, 0.026, '#b56bff'); // (it goes over the top of your head)
      for (const s of [-1, 1]) { g.sphere(s * 0.27, -0.2, 0, 0.115, '#ff8fd8', { detail: 2, sx: 0.8, noise: 0.08 }); }
      break;
    case 'hat_santa':
      g.torus(0, -0.035, 0, 0.255, 0.056, 22, 9, C.white, { jitter: 0.02 });
      // (one soft shape: up off the band, then flopping over at the back)
      tube(g, [[0, -0.05, 0], [0, 0.07, -0.005], [0, 0.2, -0.05], [0, 0.29, -0.15], [0, 0.27, -0.28], [0, 0.16, -0.35]], (t) => 0.232 * (1 - t) ** 0.72 + 0.022, { seg: 16, sub: 4, col: C.red, e: SURF.FABRIC, caps: 'none' });
      g.sphere(0, 0.12, -0.36, 0.075, C.white, { detail: 1 });
      break;
    case 'hat_tophat':
      g.cyl(0, -0.02, 0, 0.36, 0.36, 0.04, 14, '#2a2a3a', { jitter: 0 });
      g.cyl(0, 0.02, 0, 0.21, 0.22, 0.42, 14, '#2a2a3a', { jitter: 0, smooth: true });
      g.cyl(0, 0.05, 0, 0.225, 0.225, 0.08, 14, C.redDark, { jitter: 0, caps: false });
      g.sphere(0.15, 0.12, 0.14, 0.05, C.pine, { detail: 0 }); g.sphere(0.18, 0.1, 0.1, 0.03, C.red, { detail: 0 });
      break;
    case 'hat_antlers':
      headBand(g, 0.02, '#8a5a3c');
      for (const s of [-1, 1]) {
        g.pushT(s * 0.17, 0.02, 0, 0, 0, -s * 0.35);
        g.cyl(0, 0, 0, 0.02, 0.03, 0.3, 5, '#d9b07a');
        g.pushT(0, 0.18, 0, 0, 0, -s * 0.9).cyl(0, 0, 0, 0.015, 0.02, 0.14, 4, '#d9b07a').pop();
        bulb(g, 0, 0.32, 0, 0.035); g.pop();
      }
      break;
    case 'hat_crown':
      // a band of clear ice, eight points, a glowing tip on every other one, blue stones round the band
      g.cyl(0, -0.06, 0, 0.285, 0.275, 0.1, 20, '#a9dcf7', { e: SURF.GLOSS, jitter: 0 });
      for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, h = 0.15 + (i % 2) * 0.09; g.cone(Math.cos(a) * 0.245, 0.02, Math.sin(a) * 0.245, 0.062, h, 5, i % 2 ? '#d6f0fd' : '#bfe6fa', { e: SURF.GLOSS, jitter: 0 }); if (i % 2) g.sphere(Math.cos(a) * 0.245, 0.02 + h, Math.sin(a) * 0.245, 0.02, '#e6f8ff', { detail: 1, e: EMIT.GLOW, jitter: 0 }); else g.sphere(Math.cos(a) * 0.272, -0.01, Math.sin(a) * 0.272, 0.028, '#2f7fd8', { detail: 1, e: SURF.GLOSS, jitter: 0 }); }
      break;
    case 'hat_party': {
      g.pushT(0, -0.04, 0, 0, -0.12);
      g.cone(0, 0, 0, 0.2, 0.5, 14, '#ff5c8a', { smooth: true });
      for (let i = 0; i < 4; i++) g.cyl(0, 0.08 + i * 0.1, 0, 0.17 - i * 0.04, 0.18 - i * 0.04, 0.035, 14, ['#ffd23f', '#3ddc84', '#4dabff', '#ffffff'][i], { jitter: 0, caps: false });
      g.sphere(0, 0.52, 0, 0.065, C.gold, { detail: 1, noise: 0.25 });
      g.pop();
      g.torus(0, -0.06, 0, 0.13, 0.008, 16, 3, '#ffffff', { jitter: 0 });
      break;
    }
    case 'hat_propeller':
      g.sphere(0, -0.06, 0, 0.27, '#ffd23f', { detail: 1, sy: 0.72, cut: 0, smooth: true });
      for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2; g.pushT(0, -0.06, 0, a).sphere(0, 0, 0.0, 0.272, ['#e8364f', '#3d9bff'][i % 2], { detail: 1, sx: 0.4, sy: 0.725, cut: 0, smooth: true, jitter: 0 }).pop(); }
      g.cyl(0, 0.13, 0, 0.018, 0.018, 0.12, 6, '#666e80', { jitter: 0 });
      g.sphere(0, 0.25, 0, 0.035, '#e8364f', { detail: 1 });
      for (const sgn of [-1, 1]) g.pushT(sgn * 0.13, 0.25, 0, 0, 0, sgn * 0.12).box(0, 0, 0, 0.24, 0.015, 0.07, sgn < 0 ? '#3d9bff' : '#e8364f', { jitter: 0 }).pop();
      g.box(0, -0.04, 0.24, 0.26, 0.025, 0.14, '#ffd23f', { jitter: 0 });
      break;
    case 'hat_wizard': {
      g.cyl(0, -0.05, 0, 0.42, 0.44, 0.04, 20, '#3a2a7a', { jitter: 0, smooth: true });
      g.pushT(0, -0.02, 0, 0, -0.35);
      g.cone(0, 0, 0, 0.25, 0.62, 16, '#3a2a7a', { smooth: true });
      g.pop();
      g.cyl(0, -0.01, 0, 0.255, 0.26, 0.07, 18, '#7dffd4', { jitter: 0, caps: false });
      for (let i = 0; i < 6; i++) { const a = i * 1.7, h = 0.1 + i * 0.07; g.sphere(Math.cos(a) * (0.235 - h * 0.39), h * 0.94, Math.sin(a) * (0.235 - h * 0.39) - h * 0.34, 0.03, i % 2 ? '#ffd23f' : '#ffffff', { detail: 0, e: EMIT.GLOW }); }
      break;
    }
    case 'hat_champ':
      g.cyl(0, -0.04, 0, 0.27, 0.27, 0.12, 16, C.gold, { jitter: 0, smooth: true, e: 0 });
      for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; g.cone(Math.cos(a) * 0.245, 0.08, Math.sin(a) * 0.245, 0.06, 0.16, 6, C.gold, { smooth: true }); g.sphere(Math.cos(a) * 0.245, 0.25, Math.sin(a) * 0.245, 0.032, C.gold, { detail: 1 }); }
      for (let i = 0; i < 6; i++) { const a = (i / 6 + 1 / 12) * Math.PI * 2; g.sphere(Math.cos(a) * 0.275, 0.02, Math.sin(a) * 0.275, 0.035, ['#e8364f', '#3d9bff', '#3ddc84'][i % 3], { detail: 1, e: EMIT.WINDOW }); }
      g.sphere(0, 0.02, 0, 0.255, '#b8263c', { detail: 1, sy: 0.55, cut: 0, smooth: true });
      break;
    case 'hat_fishbowl': // a glass bowl with a goldfish in it, the right way up, held on with a very serious strap (v0.49)
      g.cyl(0, -0.04, 0, 0.3, 0.32, 0.09, 18, '#2a5fb0', { jitter: 0 }); g.sphere(0, 0.27, 0, 0.3, (x, y) => (y > 0.52 ? '#eafcff' : y > 0.4 ? '#c8f2fb' : y < -0.55 ? '#e8c98a' : '#8fdcf2'), { detail: 3, sy: 0.92, jitter: 0 }); g.torus(0, 0.52, 0, 0.155, 0.028, 16, 5, '#f2fdff', { jitter: 0 });
      for (const s of [-1, 1]) { g.sphere(s * 0.03, 0.27, 0.27, 0.085, '#ff8c2b', { detail: 1, sx: 1.25, sy: 0.85, sz: 0.5, jitter: 0 }); } g.pushT(-0.12, 0.27, 0.26, 0, 0, 0.78); g.box(0, -0.05, 0, 0.09, 0.1, 0.04, '#ff6a1f', { jitter: 0 }); g.pop(); g.sphere(0.085, 0.29, 0.305, 0.017, '#1d2433', { detail: 1, jitter: 0 });
      for (const [x, y, z, r] of [[0.13, 0.4, 0.22, 0.02], [0.17, 0.45, 0.17, 0.015], [-0.08, 0.1, 0.24, 0.03]]) g.sphere(x, y, z, r, y < 0.2 ? '#ff7da0' : '#ffffff', { detail: 1, jitter: 0 }); break;
    case 'hat_hockey': // the Waddle Gang's own (v0.49)
      g.sphere(0, 0.04, -0.01, 0.34, (x) => (Math.abs(x) < 0.17 ? '#ffffff' : '#e8364f'), { detail: 3, sy: 0.88, jitter: 0, cut: 0 }); g.torus(0, 0.05, -0.01, 0.335, 0.032, 20, 5, '#b8263c', { jitter: 0 }); for (const s of [-1, 1]) { g.sphere(s * 0.325, 0.0, 0.0, 0.085, '#26324f', { detail: 1, sx: 0.55, jitter: 0 }); g.box(s * 0.1, 0.3, -0.02, 0.035, 0.05, 0.3, '#b8263c', { jitter: 0 }); } g.box(0, 0.12, 0.335, 0.17, 0.09, 0.03, '#ffd23f', { jitter: 0 }); break;
    case 'hat_climber': // striped like a humbug, a lamp on the front, goggles pushed up
      g.sphere(0, -0.05, 0, 0.286, (v) => (Math.floor(((Math.atan2(v[0], v[2]) / (Math.PI * 2) + 1 + v[1] * 0.16) % 1) * 10) % 2 ? '#fff3df' : '#4a3560'), { detail: 3, sy: 0.88, cut: 0, smooth: true, jitter: 0 });
      g.cyl(0, -0.075, 0, 0.305, 0.305, 0.04, 26, '#3b2a4a', { jitter: 0, smooth: true }); g.cyl(0, 0.0, 0, 0.292, 0.297, 0.03, 26, '#ff8a3d', { jitter: 0, smooth: true });
      for (const q of [-1, 1]) { g.pushT(q * 0.085, 0.05, 0.262, 0, Math.PI / 2 - 0.2); g.cyl(0, -0.02, 0, 0.075, 0.08, 0.05, 16, '#2e3a55', { jitter: 0, smooth: true }); g.cyl(0, 0.024, 0, 0.058, 0.058, 0.012, 16, '#8fe3ff', { jitter: 0 }); g.pop(); }
      g.pushT(0, 0.17, 0.2, 0, Math.PI / 2 - 0.75); g.cyl(0, -0.03, 0, 0.06, 0.07, 0.07, 14, '#ffc93c', { jitter: 0, smooth: true }); g.cyl(0, 0.036, 0, 0.045, 0.045, 0.012, 14, '#fffbe0', { e: EMIT.GLOW, jitter: 0 }); g.pop();
      break;
    case 'hat_goldhat':
      g.sphere(0, -0.05, 0, 0.285, '#ffd84a', { detail: 3, sy: 0.88, cut: 0, smooth: true, jitter: 0 }); g.cyl(0, -0.06, 0, 0.35, 0.35, 0.035, 26, '#ffc62e', { jitter: 0, smooth: true });
      for (const x of [-0.11, 0, 0.11]) g.box(x, 0.08 - Math.abs(x) * 0.3, 0, 0.035, 0.3, 0.47 - Math.abs(x), '#fff0a8', { jitter: 0 });
      g.pushT(0, 0.07, 0.262, 0, Math.PI / 2 - 0.35); star(g, 0.1, 0.035, '#ffffff', SURF.GLOSS); g.pop();
      break;
    case 'hat_hardhat':
      g.sphere(0, -0.05, 0, 0.28, '#ffb000', { detail: 2, sy: 0.85, cut: 0, smooth: true, jitter: 0 });
      g.cyl(0, -0.06, 0, 0.33, 0.33, 0.03, 20, '#ffb000', { jitter: 0, smooth: true });
      g.box(0, 0.1, 0, 0.06, 0.3, 0.5, '#ffc93c', { jitter: 0 });
      g.box(0, -0.0, 0.26, 0.14, 0.06, 0.02, '#ffffff', { jitter: 0 });
      break;
    case 'hat_tiara':
      g.torus(0, 0.0, 0, 0.24, 0.018, 18, 4, '#dff6ff', { arc: Math.PI * 1.1, a0: -0.05, jitter: 0 });
      g.pushT(0, 0.1, 0.235, 0, Math.PI / 2); star(g, 0.09, 0.03, '#dff6ff', SURF.GLOSS); g.pop(); g.sphere(0, 0.1, 0.27, 0.022, '#ffffff', { detail: 1, e: EMIT.GLOW, jitter: 0 });
      for (const sgn of [-1, 1]) { g.pushT(sgn * 0.13, 0.05, 0.205, 0, Math.PI / 2); star(g, 0.05, 0.02, '#bfe9ff', SURF.GLOSS); g.pop(); }
      break;
    case 'hat_bells': // Tinsel's hat: a green felt cap, a red band studded with twelve little gold bells, a pompom
      g.sphere(0, -0.06, 0, 0.27, '#2fa45a', { detail: 1, sy: 0.82, cut: 0, smooth: true });
      g.cyl(0, -0.09, 0, 0.285, 0.29, 0.11, 18, '#e8364f', { jitter: 0 });
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2, x = Math.sin(a) * 0.3, z = Math.cos(a) * 0.3;
        g.sphere(x, -0.035, z, 0.034, C.gold, { detail: 1 });
        g.sphere(x * 1.08, -0.05, z * 1.08, 0.009, '#6a4a10', { detail: 0, jitter: 0 });
      }
      g.sphere(0, 0.2, 0, 0.075, '#ffd23f', { detail: 1, noise: 0.25 });
      break;
    case 'hat_trapper': { // Bjorn's spare trapper hat: buffalo check, a rolled fleece brim, a flap turned up in front, two over the ears
      const red = '#c8283c', dk = '#7a1622', wool = '#f3e8d4', chk = (x, y, z) => ((Math.floor((Math.atan2(z, x) + 4) * 3.2) + Math.floor((y + 1) * 9)) % 2 ? red : dk);
      g.sphere(0, -0.05, 0, 0.272, chk, { detail: 3, sy: 0.85, cut: 0, smooth: true, jitter: 0 });
      g.torus(0, -0.045, 0, 0.262, 0.05, 24, 9, wool, { jitter: 0.02 });
      for (let i = -3; i <= 3; i++) { const a = i * 0.17; g.pushT(Math.sin(a) * 0.268, 0.045, Math.cos(a) * 0.268, a); blob(g, { r: [0.05, 0.085 - Math.abs(i) * 0.008, 0.034], seg: 12, rings: 8, col: wool, e: SURF.FABRIC }); g.pop(); }
      for (const s of [-1, 1]) { blob(g, { c: [s * 0.274, -0.16, -0.01], r: [0.036, 0.13, 0.1], seg: 16, rings: 12, col: red, e: SURF.FABRIC }); blob(g, { c: [s * 0.258, -0.165, -0.01], r: [0.036, 0.145, 0.113], seg: 16, rings: 12, col: wool, e: SURF.FABRIC }); }
      g.sphere(0, 0.185, 0, 0.03, wool, { detail: 1, jitter: 0 });
      break;
    }
    case 'hat_pan': panHat(g); break;
    case 'hat_cookie': cookieHat(g); break;
    case 'hat_miner': minerHat(g); break;
    case 'hat_copilot': copilotHat(g); break;
    case 'hat_driver': driverHat(g); break;
    case 'hat_station': stationHat(g); break;
    case 'hat_tower': towerHat(g); break;
    case 'hat_gingerhouse': houseHat(g); break; // (the Family Pack's, v0.46)
    case 'hat_mug': mugHat(g); break;
    case 'hat_train': trainHat(g); break;
    case 'hat_drum': drumHat(g); break;
    case 'hat_bobble':
      g.sphere(0, -0.06, 0, 0.28, '#3ddc84', { detail: 2, sy: 1.05, cut: 0, smooth: true });
      for (let i = 0; i < 3; i++) { const y = 0.04 + i * 0.07, r = (h) => 0.287 * Math.sqrt(1 - ((h + 0.06) / 0.302) ** 2); g.cyl(0, y, 0, r(y + 0.03), r(y), 0.03, 24, C.white, { jitter: 0, caps: false, bevel: 0 }); }
      g.cyl(0, -0.08, 0, 0.29, 0.29, 0.1, 14, '#e8364f', { jitter: 0 });
      g.sphere(0, 0.36, 0, 0.17, C.white, { detail: 1, noise: 0.3 });
      break;
    case 'hat_star':
      g.cyl(0, -0.03, 0, 0.26, 0.26, 0.05, 12, C.gold, { jitter: 0 });
      g.sphere(0, 0.0, 0, 0.255, '#3d9bff', { detail: 1, sy: 0.75, cut: 0, smooth: true }); g.cyl(0, 0.15, 0, 0.018, 0.022, 0.2, 6, C.gold, { jitter: 0 }); // (a cap for it to stand on)
      g.pushT(0, 0.36, 0, 0, Math.PI / 2); star(g, 0.17, 0.07, C.gold, EMIT.GLOW); g.pop();
      break;
  }
  g.pop();
}

// a sky-high present (its middle at y 0): gold paper, a red ribbon, a bow and a star
export function skyPresent() {
  const g = new GB(), R = '#ff3f5e';
  g.box(0, -0.62, 0, 1.12, 1.0, 1.12, '#ffcf3d', { round: 0.12, jitter: 0, e: EMIT.SOFT }); g.box(0, 0.3, 0, 1.24, 0.26, 1.24, '#ffdd63', { round: 0.1, jitter: 0, e: EMIT.SOFT });
  for (const q of [0, Math.PI / 2]) { g.pushT(0, 0, 0, q); g.box(0, -0.63, 0, 0.25, 1.02, 1.15, R, { jitter: 0, bevel: 0 }); g.box(0, 0.29, 0, 0.26, 0.285, 1.265, R, { jitter: 0, bevel: 0 }); g.pop(); }
  for (const s of [-1, 1]) { g.pushT(s * 0.25, 0.74, 0, 0, 0, -s * 0.55).torus(0, 0, 0, 0.21, 0.075, 16, 8, R, { jitter: 0 }).pop(); g.pushT(s * 0.16, 0.56, 0.05, 0, 0, s * 0.9).box(0, -0.1, 0, 0.13, 0.4, 0.05, R, { jitter: 0 }).pop(); }
  g.pushT(0, 0.68, 0.07, 0, Math.PI / 2); star(g, 0.24, 0.08, '#fff2a0', EMIT.GLOW); g.pop();
  return g.smoothNormals(40);
}
export function star(g, R, depth, col, e = 0) {
  const pts = [];
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 - Math.PI / 2, r = i % 2 ? R * 0.45 : R; pts.push([Math.cos(a) * r, Math.sin(a) * r]); }
  for (let i = 0; i < 10; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % 10];
    g.tri([0, depth, 0], [bx, 0, bz], [ax, 0, az], hexRgb(col), e);
    g.tri([0, -depth, 0], [ax, 0, az], [bx, 0, bz], hexRgb(col), e);
  }
}
function hexRgb(h) { const n = parseInt(h.slice(1), 16); return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; }

// `front(x, y)`: how far out the chest is there (measured from the scarf's own middle), so the two ends hang down over
// it, whoever's wearing it, instead of going through (until v0.38 only the white fringe stuck out of round tummies).
export function buildScarf(g, r, color, stripe, front) {
  g.torus(0, 0, 0, r, 0.06, stripe ? 16 : 12, 5, color, stripe ? { stripe } : {});
  const at = (x, y) => Math.max(front ? front(x, y) : 0, Math.sqrt(Math.max(0, r * r - x * x))) + 0.034, kx = r * 0.38;
  g.sphere(kx, -0.02, Math.sqrt(r * r - kx * kx) + 0.035, 0.072, color, { detail: 1, sy: 0.92, jitter: 0 });
  for (const [dir, len, n] of [[1, 0.3, 4], [-0.35, 0.2, 3]]) {
    let x = kx, y = -0.05, z = at(x, y); const st = len / n;
    for (let i = 0; i <= n; i++) { // (the last little bit is the fringe)
      const h = i < n ? st : 0.045, nx = x + dir * h * 0.32, ny = y - h, nz = Math.max(at(nx, ny), z - 0.02), L = Math.hypot(ny - y, nz - z);
      g.pushT((x + nx) / 2, (y + ny) / 2, (z + nz) / 2, 0, -Math.atan2(nz - z, y - ny), dir * 0.32).box(0, -L / 2 - 0.012, 0, 0.12, L + 0.024, 0.036, i === n ? stripe || C.white : stripe && i % 2 ? stripe : color, { jitter: 0 }).pop();
      x = nx; y = ny; z = nz;
    }
  }
}

// ---- launchers (held in the right hand; barrel points +Z) ----
export function buildLauncher(id) {
  const g = new GB();
  const W = LAUNCHERS[id] || LAUNCHERS.snowball;
  switch (id) {
    case 'snowball': g.sphere(0, 0.02, 0.05, 0.12, C.snow, { detail: 1 }); break;
    case 'boulder': g.sphere(0, 0.05, 0.1, 0.3, C.snow, { detail: 2, noise: 0.12 }); break; // (in Thunderpaw's paw, scaled up with him)
    case 'slingshot':
      g.cyl(0, -0.12, 0, 0.03, 0.035, 0.18, 5, C.wood);
      for (const s of [-1, 1]) g.pushT(0, 0.05, 0, 0, 0, s * 0.45).cyl(0, 0, 0, 0.025, 0.03, 0.16, 5, C.wood).pop();
      g.box(0, 0.16, -0.02, 0.24, 0.02, 0.02, '#ff5c8a', { jitter: 0 });
      break;
    case 'bauble':
      g.cyl(0, -0.12, -0.05, 0.035, 0.035, 0.16, 6, C.gold);
      g.sphere(0, 0.06, 0.08, 0.13, '#ff5c8a', { detail: 1, smooth: true });
      g.cyl(0, 0.06, 0.2, 0.06, 0.06, 0.05, 8, C.gold).pushT(0, 0.06, 0.2, 0, Math.PI / 2).cyl(0, 0, 0, 0.05, 0.05, 0.12, 8, C.gold).pop();
      break;
    case 'popper':
      g.box(0, -0.1, -0.02, 0.06, 0.16, 0.08, C.redDark);
      g.box(0, 0.02, 0.05, 0.12, 0.12, 0.3, C.red);
      for (let i = 0; i < 3; i++) g.box(0, 0.08, -0.06 + i * 0.1, 0.125, 0.03, 0.04, C.white, { jitter: 0 });
      g.pushT(0, 0.07, 0.17, 0, Math.PI / 2).cyl(0, 0, 0, 0.035, 0.04, 0.19, 8, C.iceLight).pop();
      break;
    case 'candycane':
      g.pushT(0, 0.05, -0.1, 0, Math.PI / 2); stripedPole(g, 0, 0, 0, 0.055, 0.5, C.red, C.white, 0.07); g.pop();
      g.pushT(0, 0.02, -0.02, 0, 0.2).cyl(0, -0.18, 0, 0.03, 0.035, 0.18, 6, C.white).pop();
      break;
    case 'blizzard':
      g.box(0, -0.1, -0.02, 0.07, 0.16, 0.09, '#2a4f8a');
      g.box(0, 0.03, 0.02, 0.24, 0.12, 0.26, '#3d9bff');
      for (let i = 0; i < 5; i++) g.pushT(-0.1 + i * 0.05, 0.05, 0.16, (i - 2) * 0.12, Math.PI / 2).cyl(0, 0, 0, 0.022, 0.026, 0.14, 6, C.iceLight).pop();
      g.box(0, 0.1, 0.0, 0.1, 0.04, 0.12, C.white, { e: EMIT.GLOW });
      break;
    case 'precision':
      g.box(0, -0.1, -0.06, 0.06, 0.16, 0.08, '#2a4f8a');
      g.pushT(0, 0.04, -0.15, 0, Math.PI / 2).cyl(0, 0, 0, 0.05, 0.045, 0.62, 8, C.white).pop();
      g.pushT(0, 0.12, -0.05, 0, Math.PI / 2).cyl(0, 0, 0, 0.03, 0.03, 0.2, 8, '#3a3f4f').pop();
      g.sphere(0, 0.12, 0.16, 0.025, '#7fd4ff', { detail: 0, e: EMIT.GLOW });
      break;
    case 'cannon':
      g.box(0, -0.12, -0.08, 0.07, 0.16, 0.1, '#3a3f4f');
      g.pushT(0, 0.06, -0.15, 0, Math.PI / 2).cyl(0, 0, 0, 0.13, 0.15, 0.5, 10, '#2c3e70').pop();
      g.pushT(0, 0.06, 0.32, 0, Math.PI / 2).torus(0, 0, 0, 0.15, 0.04, 10, 4, C.gold).pop();
      break;
    case 'golden':
      g.sphere(0, 0.02, 0.05, 0.14, C.gold, { detail: 1, e: EMIT.GLOW, smooth: true });
      g.torus(0, 0.02, 0.05, 0.17, 0.02, 12, 4, '#fff2b0', { e: EMIT.GLOW });
      break;
    case 'santa':
      g.box(0, -0.1, -0.04, 0.07, 0.16, 0.09, C.redDark);
      g.box(0, 0.03, 0.04, 0.18, 0.16, 0.34, C.red);
      g.box(0, 0.12, 0.04, 0.2, 0.05, 0.36, C.white);
      g.pushT(0, 0.05, 0.22, 0, Math.PI / 2).cyl(0, 0, 0, 0.06, 0.07, 0.12, 8, C.gold).pop();
      g.sphere(0.1, 0.14, -0.08, 0.035, C.gold, { detail: 0, e: EMIT.GLOW }); g.sphere(-0.1, 0.14, -0.08, 0.035, C.gold, { detail: 0, e: EMIT.GLOW });
      break;
    // v0.19 launchers
    case 'goo': // a candy blaster with a little dome full of gumdrops
      g.box(0, -0.1, -0.03, 0.06, 0.16, 0.08, '#7a3fa0');
      g.box(0, 0.02, 0.04, 0.13, 0.12, 0.3, '#ff6fa8');
      g.pushT(0, 0.06, 0.17, 0, Math.PI / 2).cyl(0, 0, 0, 0.04, 0.05, 0.17, 10, '#6fd65a').pop();
      g.sphere(0, 0.13, 0.0, 0.085, '#e9f6ff', { detail: 1, smooth: true });
      [['#6fd65a', -0.03, 0.02], ['#ff5c8a', 0.03, -0.01], ['#ffb43a', 0, 0.04], ['#a06bff', 0.01, -0.04]].forEach(([c, x, z]) => g.sphere(x, 0.12, z, 0.028, c, { detail: 0 }));
      break;
    case 'puck': // a flat puck launcher with a puck loaded on top
      g.box(0, -0.1, -0.04, 0.06, 0.16, 0.08, '#2a4f8a');
      g.box(0, 0.0, 0.05, 0.22, 0.07, 0.3, '#3d9bff');
      g.cyl(0, 0.035, 0.02, 0.09, 0.09, 0.05, 12, '#cdeeff', { e: EMIT.SOFT });
      g.box(0, 0.0, 0.22, 0.25, 0.035, 0.06, '#f4fbff', { jitter: 0 });
      break;
    case 'boomerang': // a snowflake held flat, ready to fling
      for (let k = 0; k < 3; k++) g.pushT(0, 0.04, 0.07, (k / 3) * Math.PI).box(0, 0, 0, 0.36, 0.03, 0.05, '#eaf8ff', { e: EMIT.SOFT, jitter: 0 }).pop();
      g.cyl(0, 0.035, 0.07, 0.05, 0.05, 0.045, 6, '#ffffff', { e: EMIT.SOFT, jitter: 0 });
      break;
    case 'fan': // a folding fan, open, facing forward
      g.box(0, -0.12, 0.045, 0.05, 0.18, 0.05, C.wood); g.sphere(0, 0.06, 0.06, 0.04, C.gold, { detail: 1, jitter: 0 });
      for (let i = 0; i < 7; i++) g.pushT(0, -0.04, 0.06, 0, 0, (i - 3) * 0.26).box(0, 0.13, 0, 0.055, 0.28, 0.015, i % 2 ? '#bfe9ff' : '#ffffff', { jitter: 0 }).pop();
      break;
    case 'roller': // a big packed snowball with a red carrying strap
      g.sphere(0, 0.04, 0.07, 0.16, C.snow, { detail: 1, noise: 0.1 });
      g.pushT(0, 0.04, 0.07, 0, 0, Math.PI / 2).torus(0, 0, 0, 0.165, 0.02, 12, 4, '#c8323f').pop();
      break;
    case 'globe': // a little snow globe
      g.cyl(0, -0.07, 0.05, 0.08, 0.09, 0.06, 10, '#c8323f');
      g.sphere(0, 0.06, 0.05, 0.1, '#d8f1ff', { detail: 1, e: EMIT.SOFT, smooth: true });
      g.cyl(0, 0.0, 0.05, 0.015, 0.045, 0.08, 5, '#2f9e5a');
      break;
    case 'blower': // a chunky toy snow blower: snow hopper on top, fan grill at the back, flared nozzle
      g.box(0, -0.1, -0.05, 0.06, 0.16, 0.08, '#2a4f8a');
      g.sphere(0, 0.05, -0.1, 0.13, '#3d9bff', { detail: 1, smooth: true, sy: 0.85, sz: 1.15 });
      g.cyl(0, 0.13, -0.11, 0.07, 0.08, 0.1, 10, '#dff2ff', { e: EMIT.SOFT });
      g.sphere(0, 0.23, -0.11, 0.072, C.snow, { detail: 1, noise: 0.08 });
      g.pushT(0, 0.05, -0.27, 0, Math.PI / 2).cyl(0, 0, 0, 0.1, 0.1, 0.035, 12, '#2a4f8a').pop();
      for (let k = 0; k < 3; k++) g.pushT(0, 0.05, -0.285, 0, 0, (k / 3) * Math.PI).box(0, 0, 0, 0.17, 0.02, 0.012, '#bfe9ff', { jitter: 0 }).pop();
      g.pushT(0, 0.03, 0.0, 0, Math.PI / 2).cyl(0, 0, 0, 0.05, 0.055, 0.3, 10, C.white).pop();
      g.pushT(0, 0.03, 0.2, 0, Math.PI / 2).torus(0, 0, 0, 0.056, 0.014, 10, 4, '#ff5c8a').pop();
      g.pushT(0, 0.03, 0.29, 0, Math.PI / 2).cyl(0, 0, 0, 0.055, 0.095, 0.09, 12, '#ff5c8a').pop();
      g.sphere(0.125, 0.06, -0.1, 0.022, '#7fd4ff', { detail: 0, e: EMIT.GLOW }); g.sphere(-0.125, 0.06, -0.1, 0.022, '#7fd4ff', { detail: 0, e: EMIT.GLOW });
      break;
    case 'icicle': // Jack Frost's icicle paintbrush: a long pale handle, a silver ferrule and a frosty brush dipped in frost paint
      g.box(0, -0.1, -0.06, 0.05, 0.15, 0.06, '#3a6fd8');
      g.pushT(0, 0.03, -0.12, 0, Math.PI / 2).cyl(0, 0, 0, 0.026, 0.03, 0.5, 8, '#eaf6ff').pop();
      for (const z of [0.0, 0.22]) g.pushT(0, 0.03, z, 0, Math.PI / 2).torus(0, 0, 0, 0.029, 0.008, 10, 4, '#7fc8ff', { e: EMIT.GLOW }).pop();
      g.pushT(0, 0.03, 0.38, 0, Math.PI / 2).cyl(0, 0, 0, 0.034, 0.04, 0.07, 10, '#d6e2ee').pop();
      g.pushT(0, 0.03, 0.45, 0, Math.PI / 2).cone(0, 0, 0, 0.05, 0.2, 10, '#bfe9ff', { e: EMIT.GLOW, smooth: true }).pop();
      g.sphere(0, 0.03, 0.47, 0.045, '#dff6ff', { detail: 1, e: EMIT.GLOW });
      break;
    case 'comet': // a starry wand with an orb of aurora light
      g.box(0, -0.1, -0.04, 0.06, 0.16, 0.08, '#3a2f6b');
      g.pushT(0, 0.04, -0.08, 0, Math.PI / 2).cyl(0, 0, 0, 0.045, 0.03, 0.4, 8, '#5b4aa8').pop();
      g.sphere(0, 0.04, 0.34, 0.075, '#a8ffe6', { detail: 1, e: EMIT.GLOW });
      g.pushT(0, 0.04, 0.22, 0, Math.PI / 2).torus(0, 0, 0, 0.06, 0.012, 10, 4, '#b56bff', { e: EMIT.GLOW }).pop();
      break;
    default: g.sphere(0, 0, 0, 0.1, W.color || C.white, { detail: 1 });
  }
  return g;
}

// ---- loot ----
export function buildPresent(g, tier) {
  const cols = { common: ['#e8364f', C.gold], uncommon: ['#2fa45a', C.white], rare: ['#3d9bff', C.white], epic: ['#b56bff', C.gold], legendary: [C.gold, C.red], santa: ['#e8364f', C.white], imp: ['#8fd8ff', '#ffffff'],
    moon: ['#3b4f9e', '#dff2ff'], party: ['#ff6fb5', '#fff3a8'] }[tier] || ['#e8364f', C.gold];
  if (tier === 'bell') return buildBell(g, 0.5, true);
  const s = tier === 'santa' ? 0.75 : 0.6, glow = tier === 'legendary' || tier === 'moon' || tier === 'party' ? EMIT.GLOW : 0;
  g.box(0, 0, 0, s, s, s, cols[0], { jitter: 0.02 });
  g.box(0, 0, 0, s + 0.02, s + 0.01, 0.1, cols[1], { jitter: 0, e: glow });
  if (tier === 'moon') { g.pushT(0, s * 0.5, s * 0.5 + 0.02, 0, Math.PI / 2).cyl(0, 0, 0, 0.16, 0.16, 0.02, 10, '#fff6c8', { e: EMIT.GLOW, jitter: 0 }).pop(); g.pushT(0.06, s * 0.52, s * 0.5 + 0.03, 0, Math.PI / 2).cyl(0, 0, 0, 0.13, 0.13, 0.02, 10, cols[0], { jitter: 0 }).pop(); }
  g.box(0, 0, 0, 0.1, s + 0.01, s + 0.02, cols[1], { jitter: 0 });
  g.box(0, s, 0, s + 0.06, 0.08, s + 0.06, cols[0], { jitter: 0 });
  for (const sgn of [-1, 1]) g.pushT(sgn * 0.08, s + 0.1, 0, 0, 0, sgn * 0.6).sphere(0, 0, 0, 0.09, cols[1], { detail: 0, sx: 1.5 }).pop();
}
// a golden sleigh bell (Santa's golden bell gift; also the belfry bell, bigger and not glowing)
export function buildBell(g, s = 0.5, gift = false) {
  const col = gift ? C.gold : '#d9a63a', e = gift ? EMIT.GLOW : 0;
  g.lathe(0, 0, 0, [[0, 0.02], [0.6, 0.0], [0.56, 0.08], [0.42, 0.3], [0.36, 0.6], [0.3, 0.86], [0.18, 0.98], [0, 1.0]].map(([r, y]) => [r * s * 1.6, y * s * 1.6]), 14, col, { e });
  g.torus(0, 1.0 * s * 1.6 + 0.04 * s, 0, 0.1 * s, 0.035 * s, 10, 5, col, { e });
  g.sphere(0, -0.08 * s, 0, 0.14 * s, gift ? '#fff3b0' : '#8a6a2a', { detail: 0, e });
  if (gift) { g.box(0, 0.62 * s * 1.6, 0, 0.98 * s, 0.1 * s, 0.1 * s, C.red, { jitter: 0 }); g.sphere(0, 0.66 * s * 1.6, 0.06 * s, 0.11 * s, C.red, { detail: 0, sx: 1.6 }); }
}
export function buildChest(tier) {
  const base = new GB(), lid = new GB();
  if (tier === 'stash') return buildStash(base, lid);
  const body = tier === 'crystal' ? C.iceDeep : tier === 'gold' ? '#c7902c' : C.wood;
  const trim = tier === 'crystal' ? C.iceLight : tier === 'gold' ? '#fff2b0' : C.gold;
  const e = tier === 'wood' ? 0 : EMIT.GLOW;
  base.box(0, 0, 0, 1.1, 0.55, 0.7, body, { top: tier === 'crystal' ? '#1d3f63' : '#32241a' }); // (dark inside, once the treasure's gone)
  for (const x of [-0.45, 0.45]) base.box(x, 0, 0, 0.09, 0.54, 0.73, trim, { jitter: 0, e: tier === 'crystal' ? e : 0 });
  base.box(0, 0.25, 0.36, 0.16, 0.18, 0.04, trim, { jitter: 0, e });
  const fill = treasure('#ffe48a', '#ffc93c'); // (the treasure: it sinks away once it's been opened)
  // the lid: a rounded one, seven boards bent over the box from front to back, with straps, two rounded ends and a latch.
  // It turns on the back top edge (z = -0.35, y = 0.55). (Until v0.36 it was a barrel lying crossways: a shut chest
  // looked broken, or already open)
  const R = 0.35, n = 7, arc = (x, r, w, t, col, o) => { for (let k = 0; k < n; k++) { const th = ((k + 0.5) / n) * Math.PI; lid.pushT(x, Math.sin(th) * r, 0.35 + Math.cos(th) * r, 0, Math.PI / 2 - th).box(0, -t, 0, w, t, 2 * r * Math.tan(Math.PI / 2 / n) + 0.012, col, { bevel: 0, ...o }).pop(); } };
  arc(0, R, 1.1, 0.05, body, { jitter: 0.03 });
  for (const x of [-0.45, 0.45]) arc(x, R + 0.02, 0.09, 0.05, trim, { jitter: 0, e: tier === 'crystal' ? e : 0 });
  for (const x of [-0.525, 0.525]) for (const [y, h, d] of [[0, 0.14, 0.64], [0.13, 0.11, 0.53], [0.23, 0.09, 0.32]]) lid.box(x, y, 0.35, 0.045, h, d, body, { bevel: 0, jitter: 0 });
  lid.box(0, -0.04, 0.705, 0.14, 0.13, 0.05, trim, { jitter: 0, e });
  return { base, lid, fill, lidPivot: [0, 0.55, -0.35] };
}
// a heap of something shiny, to go in the top of a chest
function treasure(glow, coin) {
  const g = new GB(); g.box(0, 0.5, 0, 0.92, 0.12, 0.54, glow, { e: EMIT.GLOW, jitter: 0 });
  for (const [x, y, z, r] of [[-0.24, 0.62, 0.06, 0.13], [0.2, 0.62, -0.05, 0.15], [0.02, 0.63, 0.12, 0.11], [0.36, 0.61, 0.12, 0.09], [-0.36, 0.61, -0.12, 0.09]]) g.sphere(x, y, z, r, coin, { detail: 0, sy: 0.7, jitter: 0.04, e: EMIT.GLOW });
  return g;
}
// a hideout stash: a plum treasure box tied up with a glowing gold ribbon and a star on top
function buildStash(base, lid) {
  const body = '#6d3a9c', trim = '#ffd75a';
  base.box(0, 0, 0, 1.0, 0.6, 0.72, body, { top: '#24123a' });
  for (const z of [-0.36, 0.36]) base.box(0, 0, z, 0.14, 0.6, 0.03, trim, { jitter: 0, e: EMIT.GLOW });
  for (const x of [-0.5, 0.5]) base.box(x, 0, 0, 0.03, 0.6, 0.12, trim, { jitter: 0, e: EMIT.GLOW });
  const fill = treasure('#fff2b0', '#ffd75a');
  lid.box(0, 0, 0.36, 1.06, 0.2, 0.78, body, { jitter: 0 });
  lid.box(0, 0.002, 0.36, 0.15, 0.21, 0.8, trim, { jitter: 0, e: EMIT.GLOW });
  for (const sgn of [-1, 1]) lid.pushT(sgn * 0.12, 0.28, 0.36, 0, 0, sgn * 0.7).sphere(0, 0, 0, 0.11, trim, { detail: 0, sx: 1.7, e: EMIT.GLOW }).pop();
  lid.pushT(0, 0.5, 0.36, 0, Math.PI / 2); star(lid, 0.17, 0.06, trim, EMIT.GLOW); lid.pop();
  return { base, lid, fill, lidPivot: [0, 0.6, -0.36] };
}
export function buildSnowflake(g, col = C.gold, r = 0.42) {
  for (let i = 0; i < 6; i++) {
    g.pushT(0, 0, 0, 0, 0, (i / 6) * Math.PI * 2);
    g.box(0, 0, 0, 0.06, r, 0.06, col, { e: EMIT.GLOW, jitter: 0 });
    g.pushT(0, r * 0.62, 0, 0, 0, 0.7).box(0, 0, 0, 0.045, r * 0.32, 0.045, col, { e: EMIT.GLOW, jitter: 0 }).pop();
    g.pushT(0, r * 0.62, 0, 0, 0, -0.7).box(0, 0, 0, 0.045, r * 0.32, 0.045, col, { e: EMIT.GLOW, jitter: 0 }).pop();
    g.pop();
  }
  g.sphere(0, 0, 0, 0.08, '#fff6c8', { detail: 0, e: EMIT.GLOW });
}
export function buildShard(g) {
  g.cone(0, 0, 0, 0.22, 0.5, 5, '#fff2a0', { e: EMIT.GLOW });
  g.cyl(0, -0.4, 0, 0.22, 0, 0.4, 5, C.gold, { e: EMIT.GLOW });
}
export function buildPickupRing(g, rarity) {
  const col = (RARITIES[rarity] || RARITIES.common).color;
  g.torus(0, 0.05, 0, 0.75, 0.06, 18, 4, col, { e: EMIT.GLOW });
  g.cyl(0, 0, 0, 0.6, 0.65, 0.05, 14, C.iceLight, { e: EMIT.WINDOW });
}

// ---- pets ----
export function buildPet(id) {
  const g = new GB();
  switch (id) {
    case 'calf': // (a little one of Santa's reindeer: the same model as Holly's calves, v0.32)
      withQuality({ ...GQ, seg: 0.6, detail: 0 }, () => { g.pushT(0, 0, 0, 0, 0, 0, 0.46); g.merge(deerWhole('calf')); g.pop(); });
      break;
    case 'chick':
      g.sphere(0, 0.18, 0, 0.17, '#9aa7b8', { detail: 1, sy: 1.1, noise: 0.08 }); g.sphere(0, 0.36, 0.02, 0.12, '#2a2f4f', { detail: 1, smooth: true });
      for (const s of [-1, 1]) g.sphere(s * 0.05, 0.38, 0.1, 0.03, C.white, { detail: 0 });
      g.pushT(0, 0.34, 0.13, 0, Math.PI / 2).cone(0, 0, 0, 0.03, 0.06, 4, C.orange).pop();
      for (const s of [-1, 1]) g.sphere(s * 0.06, 0.02, 0.05, 0.04, C.orange, { detail: 0, sy: 0.4 });
      break;
    case 'miniyeti': {
      // a tiny version of Tumble: a round plush with a soft blue face, big friendly eyes and round ears
      const face = '#b6c6ff';
      blob(g, { c: [0, 0.24, 0], r: [0.24, 0.235, 0.22], seg: 24, rings: 16, col: '#f3f6ff', e: SURF.FUR, cut: 0.02 });
      const fo = { c: [0, 0.27, 0.1], r: [0.175, 0.15, 0.13] };
      blob(g, { ...fo, seg: 20, rings: 14, col: face, e: SURF.SKIN });
      const zf = blobZ(fo);
      for (const s of [-1, 1]) eye(g, s * 0.064, 0.295, zf(s * 0.064, 0.295) - 0.022, 0.045, { side: s, iris: '#3aa0ff', lidCol: face, lash: '#3a3570', lid: 0.86, lower: 0.32 });
      blob(g, { c: [0, 0.248, zf(0, 0.248) - 0.002], r: [0.026, 0.019, 0.018], seg: 12, rings: 8, col: '#3a3570', e: SURF.GLOSS });
      mouth(g, zf, 0, 0.222, 0.044, 0.026, { open: 0.7, inside: '#3a1f4a', teeth: false });
      for (const s of [-1, 1]) { blob(g, { c: [s * 0.17, 0.42, -0.02], r: [0.06, 0.058, 0.035], seg: 12, rings: 8, col: '#f3f6ff', e: SURF.FUR }); blob(g, { c: [s * 0.15, 0.05, 0.08], r: [0.07, 0.04, 0.08], seg: 12, rings: 8, col: face, e: SURF.SKIN, cut: 0.02 }); }
      break;
    }
    case 'crumb': gingerPup(g); break;
    case 'truffle': owlet(g); break;
    case 'fox':
      g.sphere(0, 0.28, 0, 0.18, '#f3f6ff', { detail: 1, sz: 1.5, smooth: true });
      for (const [x, z] of [[-0.08, 0.15], [0.08, 0.15], [-0.08, -0.15], [0.08, -0.15]]) g.cyl(x, 0, z, 0.03, 0.035, 0.2, 4, '#dfe6f5');
      g.sphere(0, 0.42, 0.26, 0.13, '#f3f6ff', { detail: 1, smooth: true }); g.pushT(0, 0.38, 0.36, 0, Math.PI / 2).cone(0, 0, 0, 0.06, 0.12, 5, '#f3f6ff').pop();
      g.sphere(0, 0.38, 0.47, 0.025, C.black, { detail: 0 });
      for (const s of [-1, 1]) { g.cone(s * 0.07, 0.5, 0.24, 0.045, 0.12, 4, '#f3f6ff'); g.sphere(s * 0.05, 0.45, 0.35, 0.022, '#3a2a55', { detail: 0 }); }
      g.pushT(0, 0.3, -0.25, 0, 0.6).sphere(0, 0, -0.12, 0.1, '#f3f6ff', { detail: 1, sz: 2.0, smooth: true }).pop();
      g.sphere(0, 0.46, -0.48, 0.075, '#ff8f5c', { detail: 0, e: EMIT.WINDOW });
      break;
  }
  return g;
}

export function cosmeticColor(id) { return (COSMETICS[id] && COSMETICS[id].color) || C.red; }
