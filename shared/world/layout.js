// The hand-designed Snowball Kingdom map plus seeded scatter (trees, presents, lamps).
// Produces plain data used by: renderer (visuals), physics (colliders), server
// (loot, quests, bots). Deterministic: identical on every machine.
import { SKY, STACK_R } from './skygifts.js';
import { HUMBUG, SUMMIT, CAMPS, CLIMB, climbSpot, onHumbug, BLOW, CANDLES, SWEETS, SLOT, canyonDist, glacierK } from './humbug.js';
import { CAVE_UP, CAVE_CHESTS, CAVE_SWEETS, INSIDE, MOUTHS, getCave } from './caverns.js';
import { moundsOf } from './mounds.js';
import { SLOPE_IDS, getSlope, slopePoint, LIFT, LODGE, SKI_PATH, TOP, SQUARE } from './slopes.js';
import { HOLES } from './whoosh.js';
import { WORLD_SEED, WORLD_HALF } from '../constants.js';
import { rng, polylineDist, TAU, smoothstep } from '../math.js';
import { CLIFF, ROOF, CAVE, FALLS, NOOK, BROW, NEST, SHELVES, TOP_Y, FLOOR_Y, RINK, FISH, TRAIL, CHIMES, SINGER, TARN, onTopland, trailDist, shorePt, nearFalls } from './aurora.js';
import { GOAL, GATE, BENCH, SCORE_AT, REF_AT } from './hockey.js';
import { getTerrain, PATHS, RIVER, SLED_RUN, LAKE, ISLAND, lakeDist, pathDist, RINKS, VILLAGE_RING, OVERLOOK, MEADOW } from './terrain.js';
import { ZIP, zipPoint } from './zipline.js';
import { CIRCLES } from './castle.js';
import { circle, box, ramp, topAt } from './colliders.js';
import { BARN, BARN_W, PADDOCK, PIP_SPRING, PIP_SPOT, COOKIES, barnAt } from './herd.js';
import { OPEN, toWorld } from './interiors.js';
import { DELVES, delveColliders, delveInteriors } from './delves.js';
import { FEAST } from './palace.js';

const off = (p, lx, lz) => {
  const c = Math.cos(p.rot || 0), s = Math.sin(p.rot || 0);
  return [p.x + lx * c + lz * s, p.z - lx * s + lz * c];
};
const faceTo = (x, z, tx, tz) => Math.atan2(tx - x, tz - z);

// ---------- collider generators per prop type ----------
function roofRamps(p, W, D, wallTop, roofH, col) {
  const [ax, az] = off(p, 0, -D / 4), [bx, bz] = off(p, 0, D / 4);
  col.push(ramp(ax, az, W, D / 2, wallTop - 0.2, wallTop, wallTop + roofH, p.rot));
  col.push(ramp(bx, bz, W, D / 2, wallTop - 0.2, wallTop + roofH, wallTop, p.rot));
}

// A building you can walk into (OPEN in interiors.js): a floor, four walls with a doorway in the front one and a
// lintel over it, a ceiling (so you bump your head and the camera stays inside), and the furniture.
function openHouse(p, col) {
  const S = OPEN[p.open], r = p.rot || 0, w = p.w, d = p.d, H = p.wallH, t = S.t, F = S.floor, dw = S.door, dh = S.doorH;
  const bx = (lx, lz, bw, bd, y0, y1, extra, rot = 0) => { const [x, z] = toWorld(p, lx, lz); col.push(box(x, z, bw, bd, p.y + y0, p.y + y1, r + rot, extra)); };
  bx(0, 0, w, d, -1, F);
  bx(0, -d / 2 + t / 2, w, t, F, H);
  bx(-w / 2 + t / 2, 0, t, d, F, H); bx(w / 2 - t / 2, 0, t, d, F, H);
  const sw = (w - dw) / 2;
  bx(-(dw / 2 + sw / 2), d / 2 - t / 2, sw, t, F, H); bx(dw / 2 + sw / 2, d / 2 - t / 2, sw, t, F, H);
  bx(0, d / 2 - t / 2, dw, t, F + dh, H);
  bx(0, 0, w - t * 2, d - t * 2, H - 0.15, H, { ceiling: 1 });
  // a hinged front door stands open against the inside of the wall, beside the doorway
  if (S.swing) bx(-dw / 2 - 0.05, d / 2 - t - (dw - 0.05) / 2, 0.09, dw - 0.05, F, F + dh - 0.05);
  // a stone step outside the door, half way up to the floor
  bx(0, d / 2 + 0.25, dw + 0.5, 0.5, -1, F * 0.5);
  for (const it of S.items) {
    if (it.solid === false) continue;
    if (it.r) { const [x, z] = toWorld(p, it.x, it.z); col.push(circle(x, z, it.r, p.y + F - 0.5, p.y + F + it.h)); }
    else bx(it.x, it.z, it.w, it.d, F - 0.5, F + it.h, undefined, it.rot || 0);
  }
}

export const COLLIDE = {
  cottage(p, col) { if (OPEN[p.open]) openHouse(p, col); else col.push(box(p.x, p.z, p.w, p.d, p.y - 1, p.y + p.wallH, p.rot)); roofRamps(p, p.w + 0.6, p.d + 0.9, p.y + p.wallH, p.roofH, col); },
  workshop(p, col) { if (OPEN[p.open]) openHouse(p, col); else col.push(box(p.x, p.z, p.w, p.d, p.y - 1, p.y + p.wallH, p.rot)); roofRamps(p, p.w + 0.6, p.d + 1, p.y + p.wallH, p.roofH, col); },
  cabin(p, col) { COLLIDE.cottage(p, col); },
  gingerHouse(p, col) { COLLIDE.cottage(p, col); },
  giantTree(p, col) { col.push(circle(p.x, p.z, 4.4, p.y - 1, p.y + 20)); },
  pine(p, col) { col.push(circle(p.x, p.z, 0.32 + 0.22 * p.s, p.y - 1, p.y + 7.5 * p.s)); },
  rock(p, col) { col.push(circle(p.x, p.z, 0.95 * p.s, p.y - 1, p.y + 1.1 * p.s)); },
  lamp(p, col) { col.push(circle(p.x, p.z, 0.18, p.y - 1, p.y + 3.6)); },
  fence(p, col) { col.push(box(p.x, p.z, 0.25, p.len, p.y - 1, p.y + 1.0, p.rot)); },
  stand(p, col) { col.push(box(p.x, p.z, 3.2, 2.0, p.y - 1, p.y + 2.8, p.rot)); },
  board(p, col) { col.push(box(p.x, p.z, 2.2, 0.4, p.y - 1, p.y + 2.4, p.rot)); },
  conveyor(p, col) { col.push(box(p.x, p.z, 1.5, p.len, p.y - 1, p.y + 0.85, p.rot, { conveyor: 1.8 })); },
  machine(p, col) { col.push(box(p.x, p.z, 2.2, 2.2, p.y - 1, p.y + 2.6, p.rot)); },
  campfire(p, col) { col.push(circle(p.x, p.z, 0.9, p.y - 1, p.y + 0.6)); },
  bench(p, col) { col.push(box(p.x, p.z, 1.9, 0.7, p.y - 1, p.y + 0.5, p.rot)); },
  snowman(p, col) { col.push(circle(p.x, p.z, 0.6, p.y - 1, p.y + 1.9)); },
  target(p, col) { col.push(circle(p.x, p.z, 0.6, p.y - 1, p.y + 1.9, { target: p.id })); },
  // Castle walls: `tall` walls (the outer curtain) can't be stood on; `walk` walls have a wall-walk with
  // battlements on both sides, broken by `gapsIn`/`gapsOut` where a ramp arrives.
  wall(p, col) {
    const top = p.y + p.h;
    col.push(box(p.x, p.z, p.len, p.thick, p.y - 2, p.tall ? p.y + 40 : top, p.rot));
    if (p.walk) for (const s of [-1, 1]) {
      const lz = s * (p.thick / 2 - PARA_T / 2), gaps = s === p.inner ? p.gapsIn : p.gapsOut;
      paraLine(p, col, top, -p.len / 2, lz, p.len / 2, lz, (gaps || []).map(([a, b]) => [a + p.len / 2, b + p.len / 2]));
    }
  },
  stack(p, col) { col.push(circle(p.x, p.z, p.r, p.y - 1.5, p.y + p.h)); }, // (a sky-high present's perch: skygifts.js)
  tower(p, col) { col.push(circle(p.x, p.z, p.r, p.y - 2, p.tall ? p.y + 40 : p.y + p.h)); },
  // round corner bastion: its top is level with the wall-walks, so the walkway runs all the way round
  bastion(p, col) {
    const top = p.y + p.h, { R, seg, angles } = bastionSegs(p), r0 = p.rot || 0;
    col.push(circle(p.x, p.z, p.r, p.y - 2, top));
    col.push(circle(p.x, p.z, 0.75, top, top + 6)); // ice spire
    for (const a0 of angles) { const a = a0 + r0; col.push(box(p.x + Math.sin(a) * R, p.z + Math.cos(a) * R, seg, PARA_T, top, top + PARA_H, a, { para: 1 })); }
  },
  keep(p, col) {
    const top = p.y + p.h, w = p.w / 2, i = PARA_T / 2, G = p.gaps || {}, sh = (g) => (g || []).map(([a, b]) => [a + w, b + w]);
    col.push(box(p.x, p.z, p.w, p.w, p.y - 1, top, p.rot));
    if (!p.walk) return;
    paraLine(p, col, top, -w, -w + i, w, -w + i, sh(G.s));
    paraLine(p, col, top, -w, w - i, w, w - i, sh(G.n));
    paraLine(p, col, top, -w + i, -w, -w + i, w, sh(G.w));
    paraLine(p, col, top, w - i, -w, w - i, w, sh(G.e));
  },
  pillar(p, col) { col.push(box(p.x, p.z, p.w, p.w, p.y - 1, p.y + p.h, p.rot)); },
  // snow geyser: stepping on it launches you to a landing spot (on a wall-walk)
  pad(p, col) { col.push(circle(p.x, p.z, p.r, p.y - 1, p.y + 0.16, { pad: { up: p.up, tx: p.tx, tz: p.tz, t: p.t } })); },
  // seals a gate during battles only (moved to layout.arenaColliders)
  barrier(p, col) { col.push(box(p.x, p.z, p.span, p.thick + 0.2, p.y - 2, p.y + 40, p.rot, { arenaOnly: 1 })); },
  // a ramp; `land` adds a flat landing at the top so you can step off sideways onto a walkway
  rampP(p, col) {
    const L = p.land || 0, [sx, sz] = off(p, 0, -L / 2);
    col.push(ramp(sx, sz, p.w, p.len - L, (p.y0 ?? p.y) - 1, p.ya ?? p.y, p.yb, p.rot));
    if (L > 0) { const [lx, lz] = off(p, 0, p.len / 2 - L / 2); col.push(box(lx, lz, p.w, L, (p.y0 ?? p.y) - 1, p.yb, p.rot)); }
  },
  gate(p, col) {
    const top = p.y + p.h, y1 = p.tall ? p.y + 40 : top;
    const [lx, lz] = off(p, -p.span / 2 - 0.7, 0), [rx, rz] = off(p, p.span / 2 + 0.7, 0);
    col.push(box(lx, lz, 1.4, p.thick + 0.3, p.y - 2, y1, p.rot), box(rx, rz, 1.4, p.thick + 0.3, p.y - 2, y1, p.rot));
    col.push(box(p.x, p.z, p.span + 2.8, p.thick, top - 1.7, y1, p.rot));
    if (p.walk) for (const s of [-1, 1]) { const L = p.span / 2 + 1.4, lz2 = s * (p.thick / 2 - PARA_T / 2); paraLine(p, col, top, -L, lz2, L, lz2, []); }
  },
  bridge(p, col) {
    col.push(box(p.x, p.z, 2.8, p.len, p.deck - 0.35, p.deck, p.rot));
    const [ax, az] = off(p, -1.5, 0), [bx, bz] = off(p, 1.5, 0);
    col.push(box(ax, az, 0.2, p.len, p.deck, p.deck + 1, p.rot), box(bx, bz, 0.2, p.len, p.deck, p.deck + 1, p.rot));
  },
  treehouse(p, col) {
    col.push(circle(p.x, p.z, 0.9, p.y - 1, p.y + 10));
    col.push(box(p.x, p.z, 6.4, 6.4, p.y + 4.5, p.y + 4.8, p.rot));
    const [hx, hz] = off(p, -0.8, 0.6);
    col.push(box(hx, hz, 3.4, 3.0, p.y + 4.8, p.y + 7.2, p.rot));
    const [rx, rz] = off(p, 2.4, -7.9);
    col.push(ramp(rx, rz, 1.6, 9.6, p.y - 1, p.y, p.y + 4.8, p.rot));
  },
  hut(p, col) { col.push(box(p.x, p.z, 2.8, 2.6, p.y - 1, p.y + 2.5, p.rot)); },
  // the Stables (v0.32): open along the front. Low boards between the stalls, a full wall either side of Pip's, a loft
  // over his with a porch to land on, and roofs you can walk on
  stables(p, col) {
    const y = p.y, W = p.w, D = p.d, B = BARN, put = (lx, lz, w, d, y0, y1, extra) => { const [x, z] = off(p, lx, lz); col.push(box(x, z, w, d, y + y0, y + y1, p.rot, extra)); };
    put(0, -D / 2, W + 0.3, 0.3, -1, B.wallH); put(0, -D / 2, B.mid * 2 + 0.3, 0.3, B.wallH, B.loft + B.eave);
    for (const s of [-1, 1]) {
      put(s * W / 2, 0, 0.3, D, -1, B.wallH); put(s * B.mid, 0, 0.24, D, -1, B.loft + B.eave);
      for (let i = 1; i < 4; i++) put(s * (B.mid + i * B.stall), -0.3, 0.16, D - 0.8, -1, 1.25);
      const [rx, rz] = off(p, s * (B.mid + 2 * B.stall), 0.1); col.push(ramp(rx, rz, 4 * B.stall + 0.3, D + 1.1, y + B.wallH - 0.1, y + B.wallH + 1.0, y + B.wallH + 0.25, p.rot));
    }
    put(0, B.porch / 2, B.mid * 2, D + B.porch, B.loft - 0.25, B.loft);
    // the loft's steep roof (its ridge runs front to back)
    { const [x, z] = off(p, 0, 0.32); roofRamps({ x, z, rot: p.rot + Math.PI / 2 }, D + 1.4, B.mid * 2 + 1.1, y + B.loft + B.eave, 1.72, col); }
  },
  oven(p, col) { col.push(circle(p.x, p.z, 1.4, p.y - 1, p.y + 2.2)); const [tx, tz] = off(p, 1.9, 0.55); col.push(box(tx, tz, 1.3, 0.8, p.y - 1, p.y + 0.85, (p.rot || 0) - 0.2)); },
  hay(p, col) { const [w, h, d] = [[2.0, 1.05, 1.2], [1.6, 0.9, 1.6], [1.2, 0.62, 0.9]][p.v % 3]; col.push(box(p.x, p.z, w, d, p.y - 1, p.y + h, p.rot)); },
  // Bramblebeard Lumber Camp (v0.24)
  logCabin(p, col) { col.push(box(p.x, p.z, p.w, p.d, p.y - 1, p.y + p.wallH, p.rot)); roofRamps(p, p.w + 0.8, p.d + 0.9, p.y + p.wallH, p.roofH, col); },
  logPile(p, col) { col.push(box(p.x, p.z, p.len, 1.5, p.y - 1, p.y + 1.15, p.rot)); },
  sawhorse(p, col) { col.push(box(p.x, p.z, 2.2, 0.8, p.y - 1, p.y + 1.1, p.rot)); },
  chopBlock(p, col) { col.push(circle(p.x, p.z, 0.5, p.y - 1, p.y + 0.75)); },
  armStump(p, col) { col.push(circle(p.x, p.z, 0.62, p.y - 1, p.y + 0.85)); },
  logSled(p, col) { col.push(box(p.x, p.z, 1.6, 3.4, p.y - 1, p.y + 1.2, p.rot)); },
  moose(p, col) { col.push(box(p.x, p.z, 1.1, 2.6, p.y - 1, p.y + 2.4, p.rot)); },
  // the festival table under the Great Tree (its chairs and guests are on the far side), and Santa's sleigh (v0.34)
  feast(p, col) {
    col.push(box(p.x, p.z, FEAST.len, 1.5, p.y - 1, p.y + 0.95, p.rot)); const [cx, cz] = off(p, 0, FEAST.seat); col.push(box(cx, cz, 1.15, 0.9, p.y - 1, p.y + 1.9, p.rot));
    for (const s of [-1, 1]) { const [x, z] = off(p, s * (FEAST.len / 2 + 0.9), FEAST.seat - 1.1); col.push(circle(x, z, 0.16, p.y - 1, p.y + 4)); }
  },
  santaSleigh(p, col) { col.push(box(p.x, p.z, 1.7, 3.6, p.y - 1, p.y + 1.7, p.rot)); },
  // the rocks either side of the Hollow's cave mouth and the arch over it (the mouth itself is the way in)
  caveMouth(p, col) {
    for (const s of [-1, 1]) { const [x, z] = off(p, s * 2.35, -0.4); col.push(box(x, z, 1.5, 2.6, p.y - 2, p.y + 4.2, p.rot)); }
    const [bx, bz] = off(p, 0, -1.4); col.push(box(bx, bz, 3.4, 1.0, p.y - 2, p.y + 4.6, p.rot));
  },
  candyCane(p, col) { col.push(circle(p.x, p.z, 0.3 * p.s, p.y - 1, p.y + 4 * p.s)); },
  lollipop(p, col) { col.push(circle(p.x, p.z, 0.15, p.y - 1, p.y + 3)); },
  cave(p, col) {
    const R = p.r, n = 12;
    for (let i = 0; i < n; i++) {
      const a = (i + 0.5) / n * TAU; // a=0 is local +Z (entrance)
      const lx = Math.sin(a) * R, lz = Math.cos(a) * R;
      if (Math.abs(lx) < 1.5 && lz > 0) continue; // doorway
      const [wx, wz] = off(p, lx, lz);
      col.push(box(wx, wz, (TAU * R) / n + 0.4, 1.0, p.y - 1, p.y + 3.8, (p.rot || 0) + a));
    }
    col.push(box(p.x, p.z, R * 2 + 1, R * 2 + 1, p.y + 3.4, p.y + 5.2, p.rot, { roof: 1 }));
  },
  kicker(p, col) { col.push(ramp(p.x, p.z, 4.2, 5, p.y - 2, p.ya, p.yb, p.rot)); },
  fort(p, col) { col.push(box(p.x, p.z, p.len, 0.9, p.y - 1, p.y + 1.45, p.rot)); },
  sign(p, col) { col.push(circle(p.x, p.z, 0.15, p.y - 1, p.y + 2.4)); },
  liftTower(p, col) { col.push(circle(p.x, p.z, 0.4, p.y - 1, p.y + 9)); },
  crystal(p, col) { col.push(circle(p.x, p.z, 0.55 * p.s, p.y - 1, p.y + 2.4 * p.s)); },
  presentPile(p, col) { col.push(circle(p.x, p.z, 1.0, p.y - 1, p.y + 1.2)); },
  tent(p, col) { col.push(box(p.x, p.z, 3, 3, p.y - 1, p.y + 2.4, p.rot)); },
  flagBase(p, col) { col.push(circle(p.x, p.z, 1.2, p.y - 1, p.y + 0.5)); },
  waterfall(p, col) { col.push(box(p.x, p.z, p.w, 1.6, p.y - 1, p.y + 11, p.rot)); },
  telescope(p, col) { col.push(circle(p.x, p.z, 0.35, p.y - 1, p.y + 1.6)); },
  // Frostwatch Overlook (v0.17). The carved-ice railing along the cliff: one box per span between posts (each
  // post stands on the ground, p.posts: [x, y] in order along the rail), about waist high
  balustrade(p, col) {
    for (let i = 0; i < p.posts.length - 1; i++) {
      const [x0, y0] = p.posts[i], [x1, y1] = p.posts[i + 1];
      col.push(box((x0 + x1) / 2, p.z, x1 - x0 + 0.12, 0.5, Math.min(y0, y1) - 1, Math.max(y0, y1) + 1.15));
    }
  },
  // the lookout deck the zipline leaves from: a walkable platform (p.h up) on posts, railed round, with gaps
  // where the ramp arrives (east) and where you ride off (south)
  lookout(p, col) {
    const top = p.y + p.h, hw = p.w / 2, hd = p.d / 2, R = top + 1.1;
    col.push(box(p.x, p.z, p.w, p.d, top - 0.35, top, 0, { deck: 1 }));
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) col.push(circle(p.x + sx * (hw - 0.2), p.z + sz * (hd - 0.2), 0.2, p.y - 1, top));
    col.push(box(p.x, p.z + hd - 0.05, p.w, 0.12, top, R)); // north
    col.push(box(p.x - hw + 0.05, p.z, 0.12, p.d, top, R)); // west
    const g0 = p.gapS[0], g1 = p.gapS[1]; // south, with the launch gap
    col.push(box((p.x - hw + g0) / 2, p.z - hd + 0.05, g0 - (p.x - hw), 0.12, top, R), box((g1 + p.x + hw) / 2, p.z - hd + 0.05, p.x + hw - g1, 0.12, top, R));
    const e0 = p.gapE[0], e1 = p.gapE[1]; // east, with the ramp gap
    col.push(box(p.x + hw - 0.05, (p.z - hd + e0) / 2, 0.12, e0 - (p.z - hd), top, R), box(p.x + hw - 0.05, (e1 + p.z + hd) / 2, 0.12, p.z + hd - e1, top, R));
    // the gantry that holds the cable
    for (const gx of [-1.1, 1.1]) col.push(circle(p.x + gx, ZIP.a[2], 0.14, top, top + 3.1));
  },
  zipEnd(p, col) { col.push(circle(p.x, p.z, 0.25, p.y - 1, p.y + 2.8)); },
  banner(p, col) { col.push(circle(p.x, p.z, 0.12, p.y - 1, p.y + 4.4)); },
  // the castle battle circles' pennant poles (the circle itself is flat snow)
  teamCircle(p, col) { for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI * 2 + Math.PI / 4; col.push(circle(p.x + Math.cos(a) * (p.r + 0.35), p.z + Math.sin(a) * (p.r + 0.35), 0.08, p.y - 1, p.y + 2)); } },
  // Mount Marzipan (v0.44)
  skiLodge(p, col) { col.push(box(p.x, p.z, p.w - 0.8, p.d - 1, p.y - 1, p.y + p.h, p.rot)); { const [x, z] = off(p, 0, p.d / 2 + 1.1); col.push(box(x, z, p.w * 0.72, 3.2, p.y - 1, p.y + 0.12, p.rot)); } for (const s of [-1, 1]) { const [x, z] = off(p, s * (1.5 + p.w * 0.35) / 2, p.d / 2 + 2.6); col.push(box(x, z, p.w * 0.35 - 1.4, 0.2, p.y - 1, p.y + 1.05, p.rot, { soft: 1 })); } },
  skiLift(p, col) { { const [x, z] = off(p, 0, -0.5); col.push(box(x, z, 9.2, 9.1, p.y - 1, p.y + 0.28, p.rot)); } { const [x, z] = off(p, 0, -2.2); col.push(circle(x, z, 0.5, p.y - 1, p.y + p.y1)); } for (const [lx, lz] of [[-4.1, -4.4], [4.1, -4.4], [-4.1, 2.8], [4.1, 2.8]]) { const [x, z] = off(p, lx, lz); col.push(circle(x, z, 0.25, p.y - 1, p.y + 6)); } },
  skiMap(p, col) { col.push(box(p.x, p.z, 5.2, 0.35, p.y - 1, p.y + 3.8, p.rot)); },
  skiRack(p, col) { col.push(box(p.x, p.z, 3, 0.7, p.y - 1, p.y + 1.1, p.rot)); },
  skiArch(p, col) { for (const s of [-1, 1]) { const [x, z] = off(p, s * p.w / 2, 0); col.push(circle(x, z, 0.32, p.y - 1, p.y + 4)); } },
  liftStation(p, col) { col.push(box(p.x, p.z, 4, 3, p.y - 1, p.y + 0.4, p.rot)); },
  pen(p) {},
  // ---- v0.11 exploration ----
  // a stone bell tower: its walls are sheer (the door is frozen shut), so the loft on top is for builders
  belfry(p, col) {
    const top = p.y + p.h, w = p.w;
    col.push(box(p.x, p.z, w, w, p.y - 1, top, p.rot));
    for (const [lx, lz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const [x, z] = off(p, lx * (w / 2 - 0.18), lz * (w / 2 - 0.18)); col.push(box(x, z, 0.32, 0.32, top, top + 2.5, p.rot)); }
    col.push(box(p.x, p.z, w + 0.6, w + 0.6, top + 2.5, top + 3.6, p.rot, { roof: 1 }));
  },
  // a tall natural rock column with a flat, snowy top (Owl's Nook)
  rockPillar(p, col) { col.push(circle(p.x, p.z, p.r, p.y - 1, p.y + p.h)); },
  // a raised rock shelf with a little cave on top (Crystal Hollow)
  plinth(p, col) { col.push(box(p.x, p.z, p.w, p.d, p.y - 1, p.y + p.h, p.rot)); },
  // a tall rock mesa (Aurora Perch) and the high plateau the ice bridge reaches (Starfall Plateau)
  mesa(p, col) { col.push(circle(p.x, p.z, p.r, p.y - 1, p.y + p.h)); },
  plateau(p, col) { col.push(circle(p.x, p.z, p.r, p.y - 2, p.top)); },
  // a candy-striped springboard: land on it to bounce; jump just as you land to bounce higher each time
  spring(p, col) { col.push(circle(p.x, p.z, p.r, p.y - 1, p.y + 0.35, { spring: { base: p.base, max: p.max } })); },
  // Mount Humbug (v0.43): pillars, boulders and planks to climb by (p.h: how tall; a plank's p.y is its top)
  hbPillar(p, col) { col.push(circle(p.x, p.z, p.r, p.y - p.base, p.y + p.h)); },
  hbRock(p, col) { col.push(circle(p.x, p.z, p.r, p.y - p.base, p.y + p.h)); },
  hbCandle(p, col) { col.push(circle(p.x, p.z, p.r, p.y - 2, p.y + p.h)); },
  hbPlank(p, col) { col.push(box(p.x, p.z, p.w, p.d, p.y - 0.34, p.y, p.rot)); },
  hbBridge(p, col) { col.push(ramp(p.x, p.z, p.w, p.len, Math.min(p.a, p.b) - 1.3, p.a, p.b, p.rot)); },
  hbTent(p, col) { col.push(circle(p.x, p.z, 1.05, p.y - 1, p.y + 1.5)); },
  hbMouth(p, col) { for (const s of [-1, 1]) { const [x, z] = off(p, s * 2.55, 0.1); col.push(circle(x, z, 0.8, p.y - 2, p.y + 4.4)); } },
  hbBell(p, col) { for (const s of [-1, 1]) { const [x, z] = off(p, s * 1.35, 0); col.push(circle(x, z, 0.22, p.y - 1, p.y + 3.4)); } },
  // an erupting snow geyser: a little hop between eruptions, a big launch to its landing spot while it erupts
  geyser(p, col) { col.push(circle(p.x, p.z, p.r, p.y - 1, p.y + 0.16, { pad: { up: p.up, tx: p.tx, tz: p.tz, t: p.t, cyc: p.cyc, hop: 8 } })); },
  lakeLantern(p, col) { col.push(circle(p.x, p.z, 0.25, p.y - 1, p.y + 2.2)); },
};

// Battlements: low walls along the edge of a walkway (local segment a->b of prop p), with gaps
// given as distance ranges from a. Players can hop over them but can't walk off by accident.
export const PARA_T = 0.35, PARA_H = 1.0;
// the solid stretches of [0, len] once the gaps are cut out (shared by colliders and visuals)
export function solidRuns(len, gaps) {
  const cuts = (gaps || []).map(([a, b]) => [Math.max(0, a), Math.min(len, b)]).filter(([a, b]) => b > a).sort((q, r) => q[0] - r[0]);
  const out = []; let t = 0;
  for (const [a, b] of [...cuts, [len, len]]) { if (a - t > 0.25) out.push([t, a]); t = Math.max(t, b); }
  return out;
}
// which parapet segments of a round bastion stand (the rest are openings where walls join)
export const BASTION_SEGS = 18;
export function bastionSegs(p) {
  const R = p.r - PARA_T / 2, half = Math.asin(Math.min(1, 1.75 / R)), out = [];
  for (let i = 0; i < BASTION_SEGS; i++) {
    const a = ((i + 0.5) / BASTION_SEGS) * TAU;
    if (!(p.open || []).some((o) => Math.abs(angDiff(a, o)) < half + Math.PI / BASTION_SEGS)) out.push(a);
  }
  return { R, seg: 2 * R * Math.sin(Math.PI / BASTION_SEGS) + 0.06, angles: out };
}
function paraLine(p, col, top, ax, az, bx, bz, gaps) {
  const len = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / len, uz = (bz - az) / len;
  const c = Math.cos(p.rot || 0), s = Math.sin(p.rot || 0), wdx = ux * c + uz * s, wdz = -ux * s + uz * c, rot = Math.atan2(-wdz, wdx);
  for (const [t0, t1] of solidRuns(len, gaps)) {
    const m = (t0 + t1) / 2, [wx, wz] = off(p, ax + ux * m, az + uz * m);
    col.push(box(wx, wz, t1 - t0, PARA_T, top, top + PARA_H, rot, { para: 1 }));
  }
}
const angDiff = (a, b) => { let d = (a - b) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };

// The walled battle arena around Glacier Keep (plus a margin): kept clear of random scatter.
export const KEEP_AREA = { x: 0, z: 95, hx: 39.2, hz: 49.2 };
export function inKeepArea(x, z, m = 0) { return Math.abs(x - KEEP_AREA.x) < KEEP_AREA.hx + m && Math.abs(z - KEEP_AREA.z) < KEEP_AREA.hz + m; }
// Battle-arena bounds helpers (rectangle inside the outer curtain wall)
export function inArena(A, x, z, m = 0) { return Math.abs(x - A.x) <= A.hx + m && Math.abs(z - A.z) <= A.hz + m; }
export function clampArena(A, s) {
  let hit = false;
  if (s.x < A.x - A.hx) { s.x = A.x - A.hx; s.vx = Math.max(0, s.vx || 0); hit = true; }
  if (s.x > A.x + A.hx) { s.x = A.x + A.hx; s.vx = Math.min(0, s.vx || 0); hit = true; }
  if (s.z < A.z - A.hz) { s.z = A.z - A.hz; s.vz = Math.max(0, s.vz || 0); hit = true; }
  if (s.z > A.z + A.hz) { s.z = A.z + A.hz; s.vz = Math.min(0, s.vz || 0); hit = true; }
  return hit;
}

let cached = null;
export function getLayout() { return cached || (cached = buildLayout()); }

function buildLayout() {
  const T = getTerrain();
  const R = rng(WORLD_SEED);
  const props = [], colliders = [];
  const groundY = (x, z) => T.heightAt(x, z);
  const add = (type, x, z, params = {}) => {
    const p = { type, x, z, rot: 0, ...params };
    if (p.y === undefined) p.y = groundY(x, z);
    props.push(p);
    const gen = COLLIDE[type];
    if (gen) gen(p, colliders);
    return p;
  };

  // ===== Christmas Village =====
  add('giantTree', 0, 0);
  const village = [];
  const COTTAGE_COLORS = ['#c94f4f', '#3f8f7a', '#e0a64a', '#5a79c9', '#a8678f', '#e07a4a', '#4a9fbf', '#86a83f', '#c97a9a'];
  [-72, 54, 72, 108, 155, 200, 225, 250].forEach((deg, i) => {
    const a = (deg * Math.PI) / 180, r = 29;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    // the first cottage (red, south-east of the tree) is Holly Cottage: you can go inside
    village.push(add('cottage', x, z, { rot: faceTo(x, z, 0, 0), w: 6 + (i % 3) * 0.6, d: 5.2, wallH: 3.0, roofH: 2.4, color: COTTAGE_COLORS[i], v: i, lit: true, ...(i === 0 ? { open: 'home', id: 'home' } : {}) }));
  });
  {
    const a = (10 * Math.PI) / 180, x = Math.cos(a) * 30, z = Math.sin(a) * 30;
    add('cottage', x, z, { rot: faceTo(x, z, 0, 0), w: 8.5, d: 6.2, wallH: 3.6, roofH: 2.8, color: '#d9485f', v: 20, shop: true, lit: true, id: 'shop', open: 'shop' });
  }
  add('stand', 9, 9, { rot: faceTo(9, 9, 0, 0), id: 'cocoa' });
  add('board', -9, 9, { rot: faceTo(-9, 9, 0, 0), id: 'questboard' });
  add('campfire', 8, -8, { station: true });
  [[0, -7.5], [7.5, 0], [0, 7.5], [-7.5, 0]].forEach(([x, z]) => add('bench', x, z, { rot: faceTo(x, z, 0, 0) }));
  const targets = [[-8.5, -7.5], [-11, -3.5], [-4, -11]].map(([x, z], i) => add('target', x, z, { rot: faceTo(x, z, 0, 0), id: 't' + i }));
  [[15, -17], [-17, 15], [-20, -14], [18, 20]].forEach(([x, z], i) => add('snowman', x, z, { rot: faceTo(x, z, 0, 0), react: true, v: i }));
  [[3.6, 3.4], [-3.8, 3.0], [3.2, -3.8], [-3.5, -3.4]].forEach(([x, z], i) => add('presentPile', x, z, { v: i }));
  add('rink', RINKS[0].x, RINKS[0].z, { r: RINKS[0].r, y: RINKS[0].y });

  // Santa's Toy Works (yard + workshop)
  add('cottage', 10.5, -38, { rot: -Math.PI / 2, w: 10.4, d: 8.4, wallH: 3.6, roofH: 3.0, color: '#a5563a', v: 21, lit: true, id: 'cabin', open: 'cabin' });
  add('sign', 4.0, -42.6, { text: 'Family Cabin', v: 12, rot: -Math.PI / 2 });
  add('workshop', 0, -63, { w: 22, d: 8, wallH: 6, roofH: 3.4, color: '#b83a3a', id: 'workshop', open: 'workshop' });
  const yardFence = [
    [-14, -56, Math.PI / 2 * 0, 18, 0], // west side, along z
    [14, -60, 0, 10, 0], // east side (north part)
  ];
  add('wall', -14, -55.5, { len: 0.8, thick: 17, h: 1.3, rot: 0, style: 'hedge' });
  add('wall', 14, -60, { len: 0.8, thick: 8, h: 1.3, rot: 0, style: 'hedge' });
  add('wall', 14, -47.5, { len: 0.8, thick: 3, h: 1.3, rot: 0, style: 'hedge' });
  add('wall', -8.75, -47, { len: 10.5, thick: 0.8, h: 1.3, rot: 0, style: 'hedge' });
  add('wall', 8.75, -47, { len: 10.5, thick: 0.8, h: 1.3, rot: 0, style: 'hedge' });
  void yardFence;
  add('conveyor', -6, -54, { len: 10, rot: Math.PI / 2 });
  add('conveyor', 5, -56.5, { len: 10, rot: -Math.PI / 2 });
  add('machine', -12, -54, { v: 0 });
  add('machine', 11.2, -56.5, { v: 1 });
  add('machine', 0, -52, { v: 2 });
  add('presentPile', -11, -64.5, { v: 4 });
  add('presentPile', 11, -51, { v: 5 });
  add('campfire', -8, -50, { station: true });

  // The Stables and the reindeer paddock (v0.32: shared/world/herd.js): a long barn at the back, a fence round the
  // front with a gap at the path from the village, hay bales, and Pip's springboard under the hay loft
  {
    add('stables', BARN.x, BARN.z, { rot: BARN.rot, w: BARN_W, d: BARN.d, id: 'stables' });
    const n = 13, at = (t) => barnAt(Math.cos(t) * PADDOCK.rx, PADDOCK.cz + Math.sin(t) * PADDOCK.rz);
    for (let i = 0; i < n; i++) {
      if (i === 6) continue; // (the way in)
      const [ax, az] = at((i / n) * Math.PI), [bx, bz] = at(((i + 1) / n) * Math.PI);
      add('fence', (ax + bx) / 2, (az + bz) / 2, { len: Math.hypot(bx - ax, bz - az) + 0.1, rot: Math.atan2(bx - ax, bz - az) });
    }
    for (const [lx, lz, v, r] of [[9.2, 4.6, 0, 0.3], [-9.4, 4.8, 1, -0.4], [7.9, 5.6, 2, 1.1]]) { const [x, z] = barnAt(lx, lz); add('hay', x, z, { v, rot: BARN.rot + r }); }
    // Cupid's oven out in the Hamlet's square
    add('oven', COOKIES.oven[0], COOKIES.oven[1], { rot: Math.atan2(COOKIES.x - COOKIES.oven[0], COOKIES.z - COOKIES.oven[1]), id: 'oven' });
    add('spring', PIP_SPRING[0], PIP_SPRING[1], { rot: BARN.rot, r: 1.0, base: 13.4, max: 17, id: 'springStable' });
  }

  // ===== Signposts =====
  [[17, -1, 'Aurora Lake', 0], [-17, -3, 'Frostpine Forest', 1], [3, -20, 'Toy Works & Snowcap', 2], [-14, 18, 'Gingerbread Hamlet', 3], [3, 22, 'Glacier Keep', 4], [16.8, -9, 'The Stables', 5]].forEach(([x, z, text, v]) => add('sign', x, z, { text, v, rot: faceTo(x, z, 0, 0) }));

  // ===== Frostpine Forest =====
  add('cabin', -88, -32, { rot: faceTo(-88, -32, -96, -28), w: 6, d: 5, wallH: 2.8, roofH: 2.2, color: '#6b4f3a', v: 30, old: true, id: 'cabin' });
  add('treehouse', -81, 34, { rot: 0, id: 'treehouse' });
  add('campfire', -70, -14, { station: true });
  // imp camp
  {
    const cx = -112, cz = 22;
    [0, 1, 2, 3].forEach((i) => { const a = i / 4 * TAU + 0.4; add('tent', cx + Math.cos(a) * 6.5, cz + Math.sin(a) * 6.5, { rot: faceTo(cx + Math.cos(a) * 6.5, cz + Math.sin(a) * 6.5, cx, cz), color: '#7fb8e6', imp: true }); });
    add('campfire', cx, cz, { imp: true });
  }
  // Whisperfall: frozen waterfall + pond + hidden grotto
  add('waterfall', -119.5, -58, { w: 9, rot: Math.PI / 2, y: groundY(-114, -58) });
  add('cave', -112, -72, { r: 4.3, rot: Math.PI / 2, id: 'grotto' });
  [[-108, -67.5, 1.4], [-107, -69, 1.0], [-108.5, -76, 1.2], [-106.5, -75, 0.8], [-110, -66, 0.9]].forEach(([x, z, s]) => add('crystal', x, z, { s }));

  // ===== Snowcap Mountains =====
  add('campfire', -10, -125, { station: true });
  add('telescope', -1, -134, { rot: Math.PI, look: 0, pitch: -0.22 }); // points down at the village
  add('flagBase', -6, -136, { flag: '#e8364f' });
  add('sign', 33.5, 11.4, { text: 'Penguin Bowling →', v: 11, rot: -Math.PI / 2 });
  add('sign', 0, -124, { text: 'Sled Run ↓', v: 6, rot: Math.PI });
  for (let i = 1; i < SLED_RUN.length - 1; i += 1) {
    if (i === 3) continue;
    const [ax, az] = SLED_RUN[i], [bx, bz] = SLED_RUN[i + 1];
    const t = 0.55, x = ax + (bx - ax) * t, z = az + (bz - az) * t;
    const kp = { x, z, rot: faceTo(ax, az, bx, bz) };
    const [ux, uz] = off(kp, 0, -2.5), [dx2, dz2] = off(kp, 0, 2.5);
    add('kicker', x, z, { rot: kp.rot, ya: groundY(ux, uz) - 0.15, yb: groundY(dx2, dz2) + 1.5 });
  }
  add('cave', 30, -108, { r: 4.3, rot: -Math.PI / 2, id: 'glimmer' });
  // chairlift
  const lift = { base: [27, -70], top: [-1, -122], towers: [] };
  for (let i = 1; i <= 4; i++) {
    const t = i / 5, x = lift.base[0] + (lift.top[0] - lift.base[0]) * t, z = lift.base[1] + (lift.top[1] - lift.base[1]) * t;
    lift.towers.push(add('liftTower', x + 2.2, z, { rot: faceTo(lift.base[0], lift.base[1], lift.top[0], lift.top[1]) }));
  }
  add('liftStation', lift.base[0] + 2.2, lift.base[1], { rot: faceTo(lift.base[0], lift.base[1], lift.top[0], lift.top[1]), id: 'liftBase' });
  add('liftStation', lift.top[0] + 2.2, lift.top[1], { rot: faceTo(lift.base[0], lift.base[1], lift.top[0], lift.top[1]), id: 'liftTop' });
  lift.y0 = groundY(...lift.base); lift.y1 = groundY(...lift.top);

  // ===== Aurora Lake =====
  [[76, 31], [98, -3], [113, 33]].forEach(([x, z], i) => add('hut', x, z, { rot: faceTo(x, z, LAKE.x, LAKE.z) + Math.PI, color: ['#e2574c', '#f2b134', '#3a9fd6'][i], v: i, id: 'hut' + i }));
  add('pine', ISLAND.x - 1.5, ISLAND.z - 1.5, { s: 1.2, v: 1 });
  add('campfire', 47, 24, { station: true });
  [[80, 12, 1.3], [70.5, 40.5, 1.0], [108, 8, 1.6], [70, 2, 0.9], [118, 20, 1.1]].forEach(([x, z, s]) => add('crystal', x, z, { s }));
  add('bench', 50, 20, { rot: faceTo(50, 20, LAKE.x, LAKE.z) });

  // ===== Glacier Keep: ice castle and battle arena =====
  // A concentric ice castle. The outer curtain wall encloses the whole arena: two base yards
  // (south: Peppermint, north: Frost), two flank lanes, and the inner ward around the keep.
  // The layout is point-symmetric about its centre, so neither team has an advantage.
  // Wall-walks, corner bastions and the keep roof are walkable with battlements; every ramp ends
  // on a walkway, and snow geysers in the lanes launch you up onto the walls. In battles the outer
  // gates are sealed with ice (arena-only colliders) so nobody wanders out of the match.
  const CX = 0, CZ = 95, Y0 = 0.4, H = 6.5, TH = 3, OH = 8, OTH = 2.4, RW = 2.4;
  const mir = (x, z) => [2 * CX - x, 2 * CZ - z];
  const both = (type, x, z, params = {}, mparams = {}) => {
    add(type, x, z, { ...params });
    const [mx, mz] = mir(x, z);
    add(type, mx, mz, { ...params, ...mparams, rot: (params.rot || 0) + Math.PI });
  };
  // a wall from (x0,z0) to (x1,z1); gaps are pairs of world points along it
  const wallBoth = (x0, z0, x1, z1, o) => {
    const dx = x1 - x0, dz = z1 - z0, len = Math.hypot(dx, dz), ux = dx / len, uz = dz / len;
    const rot = Math.atan2(-uz, ux), mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
    const inner = (CX - mx) * Math.sin(rot) + (CZ - mz) * Math.cos(rot) > 0 ? 1 : -1;
    const loc = ([px, pz]) => (px - mx) * ux + (pz - mz) * uz;
    const conv = (gs) => (gs || []).map(([a, b]) => [Math.min(loc(a), loc(b)), Math.max(loc(a), loc(b))]);
    both('wall', mx, mz, { len, thick: o.thick, h: o.h, rot, style: 'ice', y: Y0, walk: !!o.walk, tall: !!o.tall, inner, gapsIn: conv(o.gapsIn), gapsOut: conv(o.gapsOut) });
  };
  // packed-snow stairs: white against the blue ice so you can spot the way up
  const ramp = (x, z, len, rot, yb) => both('rampP', x, z, { len, w: RW, rot, ya: Y0, yb, y: Y0, style: 'snow', land: 2.8 });

  // inner ward: walls with wall-walks, gates on all four sides, round bastions at the corners
  const IR = 4, bEdge = Math.sqrt(IR * IR - (TH / 2) ** 2) - 0.3;
  wallBoth(-24 + bEdge, 71, -4.4, 71, { thick: TH, h: H, walk: true, gapsIn: [[[-9.2, 71], [-4.4, 71]]] });
  wallBoth(4.4, 71, 24 - bEdge, 71, { thick: TH, h: H, walk: true, gapsOut: [[[15.2, 71], [21, 71]]] });
  wallBoth(24, 71 + bEdge, 24, 90.6, { thick: TH, h: H, walk: true });
  wallBoth(24, 99.4, 24, 119 - bEdge, { thick: TH, h: H, walk: true, gapsIn: [[[24, 110.2], [24, 116]]] });
  both('gate', 0, 71, { span: 6, thick: TH, h: H, y: Y0, rot: 0, walk: true });
  both('gate', 24, 95, { span: 6, thick: TH, h: H, y: Y0, rot: Math.PI / 2, walk: true });
  both('bastion', 24, 71, { r: IR, h: H, y: Y0, open: [-Math.PI / 2, 0], v: 0 });
  both('bastion', -24, 71, { r: IR, h: H, y: Y0, open: [Math.PI / 2, 0], v: 1 });
  // the keep in the middle: the high ground, reached by one ramp from each team's side
  add('keep', CX, CZ, { w: 12, h: 8, y: Y0, walk: true, gaps: { w: [[1.6, 6]], e: [[-6, -1.6]] } });
  ramp(-6 - RW / 2, CZ - 2, 16, 0, Y0 + 8);
  // ramps up to the wall-walks: one inside by each gate, one inside by a bastion, one from each base yard
  ramp(-12.2, 71 + TH / 2 + RW / 2, 15, Math.PI / 2, Y0 + H);
  ramp(24 - TH / 2 - RW / 2, 107.5, 15, 0, Y0 + H);
  ramp(12.5, 71 - TH / 2 - RW / 2, 15, Math.PI / 2, Y0 + H);
  // snow geysers in the flank lanes launch you onto the side wall-walks
  both('pad', 28.2, 78, { r: 0.85, up: 21, tx: 23.6, tz: 78, t: 1.21, y: Y0 }, { tx: -23.6, tz: 112 });
  both('pad', 28.2, 112, { r: 0.85, up: 21, tx: 23.6, tz: 112, t: 1.21, y: Y0 }, { tx: -23.6, tz: 78 });

  // outer curtain: too tall to climb or stand on; gates open in Adventure, sealed in battles
  const TR = 4.2, tEdge = Math.sqrt(TR * TR - (OTH / 2) ** 2) - 0.3;
  wallBoth(-38 + tEdge, 47, -4.4, 47, { thick: OTH, h: OH, tall: true });
  wallBoth(4.4, 47, 38 - tEdge, 47, { thick: OTH, h: OH, tall: true });
  wallBoth(38, 47 + tEdge, 38, 90.6, { thick: OTH, h: OH, tall: true });
  wallBoth(38, 99.4, 38, 143 - tEdge, { thick: OTH, h: OH, tall: true });
  both('gate', 0, 47, { span: 6, thick: OTH, h: OH, y: Y0, rot: 0, tall: true });
  both('gate', 38, 95, { span: 6, thick: OTH, h: OH, y: Y0, rot: Math.PI / 2, tall: true });
  both('tower', 38, 47, { r: TR, h: 12, y: Y0, v: 0, tall: true });
  both('tower', -38, 47, { r: TR, h: 12, y: Y0, v: 1, tall: true });
  both('barrier', 0, 47, { span: 6.2, thick: OTH, y: Y0, rot: 0 });
  both('barrier', 38, 95, { span: 6.2, thick: OTH, y: Y0, rot: Math.PI / 2 });

  // base yards
  const arena = { x: CX, z: CZ, hx: 36.4, hz: 46.4, r: 59, bases: { peppermint: { x: 0, z: 57 }, frost: { x: 0, z: 133 } }, pickups: [] };
  both('flagBase', 0, 57, { team: 'peppermint' }, { team: 'frost' });
  both('campfire', -10, 54.5, { station: true, team: 'peppermint' }, { team: 'frost' });
  both('campfire', 10, 54.5, { station: true, team: 'peppermint' }, { team: 'frost' });
  both('tent', 17.5, 51.8, { rot: -Math.PI / 2, color: '#ff4d6d', team: 'peppermint' }, { color: '#3d9bff', team: 'frost' });
  both('fort', -11, 63, { len: 4.2, rot: 0.15 }); both('fort', 11, 63, { len: 4.2, rot: -0.15 }); both('fort', 0, 65.2, { len: 4.2 });
  both('fort', -28, 61.5, { len: 4.2, rot: 0.6 }); both('fort', 28, 61.5, { len: 4.2, rot: -0.6 });
  both('pine', -31, 53, { s: 1.05, v: 0 }); both('pine', 32, 55.5, { s: 0.95, v: 2 });
  // flank lanes: staggered cover so you can't be sniped from one end to the other
  both('fort', 30.5, 84, { len: 4.2 }); both('fort', 32.6, 95, { len: 4.2 }); both('fort', 30.5, 106, { len: 4.2 });
  // inner ward: cover around the keep, slippery rinks in two corners
  both('pillar', -11.5, 90, { w: 1.8, h: 3.4, y: Y0 }); both('pillar', 11.5, 90, { w: 1.8, h: 3.4, y: Y0 });
  both('fort', -14.5, 82, { len: 4.2, rot: 0.35 }); both('fort', 18, 95, { len: 4.2, rot: Math.PI / 2 });
  add('rink', RINKS[1].x, RINKS[1].z, { r: RINKS[1].r, y: Y0 }); add('rink', RINKS[3].x, RINKS[3].z, { r: RINKS[3].r, y: Y0 });
  // lamps light the arena at night
  for (const [x, z] of [[-5.6, 68.3], [-9.8, 84], [9.8, 84], [35.4, 72], [35.4, 118]]) both('lamp', x, z, { v: 'lantern' });
  arena.pickups = [[-20, 61], [20, 61], [33.5, 89], [0, 79.5]].flatMap(([x, z]) => [[x, z], mir(x, z)]).concat([[0, 95, 'top']]);

  // ===== Gingerbread Hamlet =====
  {
    const cx = -78, cz = 84;
    const GH = [[-10, -6], [9, -8], [12, 6], [-9, 9], [1, 14]];
    GH.forEach(([dx, dz], i) => add('gingerHouse', cx + dx, cz + dz, { rot: faceTo(cx + dx, cz + dz, cx, cz), w: 5, d: 4.4, wallH: 2.6, roofH: 2.1, v: i, lit: true }));
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU + 0.2, rr = 19 + (i % 2) * 2;
      add(i % 2 ? 'candyCane' : 'lollipop', cx + Math.cos(a) * rr, cz + Math.sin(a) * rr, { s: 1 + (i % 3) * 0.25, v: i, rot: a });
    }
    add('campfire', cx + 6, cz - 2, { station: true });
  }

  // ===== v0.11: places to explore =====
  // Hideouts: just out of jumping reach (about 5.4 m up, where a double jump tops out near 4.5 m for even the
  // bounciest character), so you build your way up (two stacked blocks and a jump), or find another way.
  const belfry = add('belfry', 27, -15, { rot: faceTo(27, -15, 0, 0), w: 3.0, h: 5.2, id: 'belfry' });
  add('sign', 24.4, -12.2, { text: 'Belfry: builders welcome!', v: 7, rot: faceTo(24.4, -12.2, 0, 0) });
  const owl = add('rockPillar', -98, 9, { r: 1.9, h: 5.25, id: 'owl' });
  add('sign', -95.2, 12.4, { text: "Owl's Nook ↑", v: 8, rot: faceTo(-95.2, 12.4, -80, 24) });
  const hol = add('plinth', 70, -62, { w: 7.6, d: 7.6, h: 5.45, rot: faceTo(70, -62, 52, -50), id: 'hollowBase' });
  add('cave', 70, -62, { r: 2.8, rot: hol.rot, y: hol.y + hol.h, id: 'hollow', small: true });
  { const [sx, sz] = off(hol, 2.6, 5.6); add('sign', sx, sz, { text: 'Crystal Hollow ↑', v: 9, rot: hol.rot }); }
  // Aurora Perch: a tall mesa on the lake's north shore; its geyser erupts every few seconds. Step on while it
  // erupts and it throws you up onto the top. (Flight: up 26 m/s for 1.6 s, over the edge with room to spare.)
  const perch = add('mesa', 79, -33, { r: 3.2, h: 8.5, id: 'perch' });
  {
    // the geyser stands a few steps from the mesa; the flight is the shortest one that clears the rim with room to
    // spare (checked along the whole arc, for a body 0.45 m wide) and lands in the middle of the top
    const dir = [0.21, 0.98], dl = Math.hypot(dir[0], dir[1]), gd = perch.r + 4.2;
    const gx = perch.x + (dir[0] / dl) * gd, gz = perch.z + (dir[1] / dl) * gd, gy = groundY(gx, gz), top = perch.y + perch.h;
    const tx = perch.x, tz = perch.z, D = Math.hypot(tx - gx, tz - gz);
    const upFor = (t) => (top + 0.05 - gy + 13 * t * t) / t;
    const clears = (t) => { const up = upFor(t); for (let k = 1; k <= 60; k++) { const tau = (k / 60) * t, rr = D - (tau / t) * D; if (rr < perch.r + 0.45 && rr > perch.r - 0.6 && gy + up * tau - 13 * tau * tau < top + 0.35) return false; } return true; };
    let t = 1.0; while (t < 2.4 && !clears(t)) t += 0.05;
    add('geyser', gx, gz, { r: 0.9, y: gy, tx, tz, t, up: upFor(t), cyc: [5, 1.4, 0], id: 'perchGeyser' });
  }
  // springboards: one at the Toy Works by the workshop wall (three bounces in time reach the roof),
  // one in the village just for fun
  add('spring', -6.5, -57.7, { r: 1.0, base: 11, max: 23, id: 'springWorks' });
  add('spring', 13, 15.5, { r: 1.0, base: 11, max: 23, id: 'springPlaza' });
  // Starfall Plateau: a rock tower below the summit ridge, its top level with the ridge 17 m away. At night (and
  // all day on Ice Bridge days) a bridge of starlit ice reaches it from the ridge.
  const SB = { x: 11, z: -125, a: 4.16, D: 17 };
  const SA = [SB.x + Math.cos(SB.a) * SB.D, SB.z + Math.sin(SB.a) * SB.D];
  const plat = add('plateau', SB.x, SB.z, { r: 3.6, top: groundY(SA[0], SA[1]) + 0.05, id: 'starfall' });
  const iceBridge = (() => {
    const ux = (SA[0] - SB.x) / SB.D, uz = (SA[1] - SB.z) / SB.D, s0 = plat.r - 0.6, s1 = SB.D - 0.6, len = s1 - s0;
    const cx = SB.x + ux * (s0 + len / 2), cz = SB.z + uz * (s0 + len / 2), rot = Math.atan2(ux, uz), y = plat.top;
    const cols = [box(cx, cz, 2.6, len, y - 0.35, y, rot, { iceBridge: 1 })];
    for (const sd of [-1, 1]) { const [rx, rz] = off({ x: cx, z: cz, rot }, sd * 1.35, 0); cols.push(box(rx, rz, 0.22, len, y, y + 0.9, rot, { iceBridge: 1 })); }
    return { x: cx, z: cz, rot, len, y, w: 2.6, from: [SA[0], SA[1]], to: [SB.x + ux * s0, SB.z + uz * s0], cols };
  })();
  // lanterns round Aurora Lake (lit together in the Lantern Lights room event)
  const lanterns = [];
  for (let k = 0; k < 6; k++) {
    for (let tries = 0; tries < 8 && lanterns.length === k; tries++) {
      const a = (k / 6) * TAU + 0.35 + tries * 0.09 * (tries % 2 ? 1 : -1), dd = 1.12 + (tries > 3 ? 0.05 : 0);
      const [x, z] = shorePt(a, dd);
      if (colliders.some((c) => Math.hypot(c.x - x, c.z - z) < c.br + 1.6)) continue;
      lanterns.push(add('lakeLantern', x, z, { v: k, rot: faceTo(x, z, LAKE.x, LAKE.z) }));
    }
  }

  // ===== Bridge where the lake path crosses the river =====
  const bridges = [];
  {
    const path = PATHS[2];
    let best = { d: Infinity };
    for (let i = 0; i < path.length - 1; i++) {
      const [ax, az] = path[i], [bx, bz] = path[i + 1], L = Math.hypot(bx - ax, bz - az);
      for (let s = 0; s <= L; s += 0.5) {
        const x = ax + (bx - ax) * (s / L), z = az + (bz - az) * (s / L);
        const d = polylineDist(x, z, RIVER);
        if (d < best.d) best = { d, x, z, rot: faceTo(ax, az, bx, bz) };
      }
    }
    const p = { x: best.x, z: best.z, rot: best.rot };
    const [ex, ez] = off(p, 0, 8.5), [fx, fz] = off(p, 0, -8.5);
    const deck = Math.max(groundY(ex, ez), groundY(fx, fz), -0.2) + 0.25;
    bridges.push(add('bridge', best.x, best.z, { rot: best.rot, len: 16, deck, y: deck }));
  }

  // ===== Lamps along paths =====
  const lampPts = [];
  for (let k = 0; k < 24; k++) {
    const a = (k / 24) * TAU + 0.13, r = VILLAGE_RING + 3.1;
    lampPts.push([Math.cos(a) * r, Math.sin(a) * r]);
  }
  PATHS.forEach((path) => {
    let side = 1, acc = 6;
    for (let i = 0; i < path.length - 1; i++) {
      const [ax, az] = path[i], [bx, bz] = path[i + 1], L = Math.hypot(bx - ax, bz - az);
      const nx = -(bz - az) / L, nz = (bx - ax) / L;
      for (let s = acc; s < L; s += 12) {
        const x = ax + (bx - ax) * (s / L) + nx * 3.1 * side, z = az + (bz - az) * (s / L) + nz * 3.1 * side;
        lampPts.push([x, z]); side = -side;
      }
      acc = 6;
    }
  });
  const nearCollider = (x, z, pad) => colliders.some((c) => Math.hypot(c.x - x, c.z - z) < c.br + pad);
  for (const [x, z] of lampPts) {
    if (Math.abs(x) > WORLD_HALF - 6 || Math.abs(z) > WORLD_HALF - 6) continue;
    if (T.surfaceAt(x, z) === 'ice' || lakeDist(x, z) < 1.05 || nearCollider(x, z, 1.4)) continue;
    if (inKeepArea(x, z, 6)) continue;
    add('lamp', x, z, { v: Math.hypot(x, z) < 50 || Math.hypot(x + 78, z - 84) < 30 ? 'cane' : 'lantern' });
  }

  // ===== Scatter: rocks & pines =====
  const notHere = (x, z) => {
    if (Math.abs(x) > WORLD_HALF - 3 || Math.abs(z) > WORLD_HALF - 3) return true;
    if (pathDist(x, z) < 4.5) return true;
    if (T.surfaceAt(x, z) === 'ice' || lakeDist(x, z) < 1.08) return true;
    if (nearFalls(x, z) && (onTopland(x, z) || trailDist(x, z) < 6 || (x > 116 && x < 132 && z > 26 && z < 84))) return true; // (the falls, and the way up them)
    if (polylineDist(x, z, RIVER) < 7) return true;
    if (polylineDist(x, z, SLED_RUN) < 7.5) return true;
    if (Math.hypot(x, z) < 38) return true;
    if (Math.hypot(x, z + 56) < 22) return true;
    if (Math.hypot(x + 78, z - 84) < 23) return true;
    if (inKeepArea(x, z, 7)) return true;
    if (Math.hypot(x - 32, z + 30) < 11) return true;
    if (polylineDist(x, z, [[29.2, -68], [1.2, -124]]) < 5.5) return true;
    return nearCollider(x, z, 2.2);
  };
  const density = (x, z) => {
    const h = T.heightAt(x, z);
    if (h > 34) return 0.04;
    let d = 0.22;
    d += smoothstep(-48, -75, x) * 0.62; // forest
    d += smoothstep(-70, -95, z) * 0.18 * (1 - smoothstep(20, 34, h)); // mountain foothills
    if (lakeDist(x, z) < 1.4) d = 0.16;
    if (x > 60 && z < -40) d += 0.15;
    return Math.min(0.9, d);
  };
  for (let gz = -WORLD_HALF + 4; gz < WORLD_HALF - 3; gz += 6.5) {
    for (let gx = -WORLD_HALF + 4; gx < WORLD_HALF - 3; gx += 6.5) {
      const x = gx + R.range(-2.6, 2.6), z = gz + R.range(-2.6, 2.6);
      const roll = R(), roll2 = R(), sizeRoll = R(), vRoll = R();
      if (notHere(x, z)) continue;
      const n = T.normalAt(x, z);
      if (n[1] < 0.72) { if (roll < 0.25) add('rock', x, z, { s: 0.8 + sizeRoll * 1.4, v: Math.floor(vRoll * 3), rot: roll2 * TAU }); continue; }
      if (roll < density(x, z)) add('pine', x, z, { s: 0.75 + sizeRoll * 0.75, v: Math.floor(vRoll * 3), rot: roll2 * TAU });
      else if (roll < density(x, z) + 0.035) add('rock', x, z, { s: 0.5 + sizeRoll * 1.0, v: Math.floor(vRoll * 3), rot: roll2 * TAU });
    }
  }
  // ---------- snow decoration (visual only, own random stream so nothing else moves) ----------
  const D = rng(WORLD_SEED + 991);
  // plowed snowbanks along both edges of every path
  for (const line of PATHS) {
    for (let k = 0; k < line.length - 1; k++) {
      const [ax, az] = line[k], [bx, bz] = line[k + 1], len = Math.hypot(bx - ax, bz - az);
      const ux = (bx - ax) / len, uz = (bz - az) / len, rot = Math.atan2(ux, uz);
      for (let t = 2; t < len - 1; t += 3.6 + D() * 1.2) {
        for (const side of [-1, 1]) {
          if (D() < 0.12) continue;
          const off = 3.3 + D() * 0.5, x = ax + ux * t - uz * off * side, z = az + uz * t + ux * off * side;
          if (Math.hypot(x, z) < 17 || inKeepArea(x, z, 3) || T.surfaceAt(x, z) === 'ice' || lakeDist(x, z) < 1.1 || nearCollider(x, z, 0.6)) continue;
          if (Math.abs(x) > WORLD_HALF - 4 || Math.abs(z) > WORLD_HALF - 4) continue;
          add('bank', x, z, { rot: rot + (D() - 0.5) * 0.25, s: 0.8 + D() * 0.5, v: Math.floor(D() * 3) });
        }
      }
    }
  }
  // wind-blown drifts piled against the back and one side of houses
  for (const h of props.filter((q) => q.type === 'cottage' || q.type === 'cabin' || q.type === 'gingerHouse')) {
    const fx = Math.sin(h.rot), fz = Math.cos(h.rot), rx = Math.cos(h.rot), rz = -Math.sin(h.rot), d = (h.d || 5) / 2, w = (h.w || 6) / 2;
    // wall: how far the house wall is from the drift's centre along its +z (the drift is cut off there)
    add('drift', h.x - fx * (d + 0.9), h.z - fz * (d + 0.9), { rot: h.rot, s: (h.w || 6) / 6, v: 0, wall: 0.9 });
    const sd = D() < 0.5 ? 1 : -1;
    add('drift', h.x + rx * (w + 0.8) * sd, h.z + rz * (w + 0.8) * sd, { rot: h.rot - sd * Math.PI / 2, s: (h.d || 5) / 6.5, v: 1, wall: 0.8 });
  }
  // lumps, dry grass poking through and pebbles scattered over open snow
  for (let gz = -WORLD_HALF + 3; gz < WORLD_HALF - 3; gz += 5) {
    for (let gx = -WORLD_HALF + 3; gx < WORLD_HALF - 3; gx += 5) {
      const x = gx + D.range(-2.2, 2.2), z = gz + D.range(-2.2, 2.2), r = D(), sz = D(), vr = D();
      if (Math.hypot(x, z) < 15 || inKeepArea(x, z, 2) || pathDist(x, z) < 3.8 || T.surfaceAt(x, z) === 'ice' || lakeDist(x, z) < 1.1 || nearCollider(x, z, 0.8)) continue;
      if (T.normalAt(x, z)[1] < 0.8 || (nearFalls(x, z) && (onTopland(x, z) || trailDist(x, z) < 4 || (x > 118 && z > 26 && z < 84)))) continue;
      if (r < 0.0) add('lump', x, z, { rot: vr * TAU, s: 0.6 + sz * 1.2, v: Math.floor(vr * 3) });
      else if (r < 0.08) add('tuft', x, z, { rot: vr * TAU, s: 0.7 + sz * 0.6, v: Math.floor(vr * 3) });
      else if (r < 0.11) add('pebbles', x, z, { rot: vr * TAU, s: 0.6 + sz * 0.6, v: Math.floor(vr * 3) });
    }
  }


  // ===== Frostwatch Overlook: behind Glacier Keep, where the land ends (v0.17) =====
  // The north gate used to open onto a slope that ran into the edge of the world. Now it opens onto a terrace
  // on top of a sea cliff, railed along the edge, looking out over a frozen fjord (seen, never walked on: the
  // railing is the edge). A lookout deck at the west end launches the Frostwatch Zipline back over the curtain
  // wall into the keep. Added after the scatter, so nothing random moves.
  {
    const TY = OVERLOOK.y, posts = [];
    for (let x = -46; x <= 46.01; x += 2) posts.push([x, T.heightAt(x, OVERLOOK.rail)]);
    add('balustrade', 0, OVERLOOK.rail, { posts, y: TY });
    const deck = { w: 7, d: 3.9, h: 10 }, dz = 146.35, rampZ = 146.3;
    add('lookout', ZIP.a[0], dz, { ...deck, y: TY, gz: ZIP.a[2], gapS: [-27.6, -26.0], gapE: [rampZ - 1.3, rampZ + 1.3] });
    add('rampP', -13.6, rampZ, { len: 20, w: 2.4, rot: -Math.PI / 2, ya: TY, yb: TY + deck.h, y: TY, style: 'snow', land: 2.8 });
    add('telescope', 11.5, 147.7, { y: TY, rot: Math.PI + 0.46, look: 0.46, pitch: -0.07, name: 'Overlook telescope' }); // trained on the lighthouse
    add('bench', 16.5, 147.35, { y: TY, rot: 0 }); add('bench', 25, 147.35, { y: TY, rot: 0 }); // facing the sea
    for (const x of [7.5, 20.8, 31.5]) add('lamp', x, 147.95, { y: TY, v: 'lantern' });
    for (const x of [-4.7, 4.7]) add('banner', x, 145.0, { y: TY });
    add('zipEnd', ZIP.b[0], ZIP.b[2], { y: 7.8 });
  }
  // Captain Grumbleton's corner of the Overlook (v0.31): the igloo he wants to nap in, his barrel of confiscated
  // snowballs, the ice boat hanging at the railing, and Torpedo's start flag
  const igloo = { x: 30.4, z: 146.05, r: 1.5, h: 1.75, y: OVERLOOK.y };
  add('igloo', igloo.x, igloo.z, { y: OVERLOOK.y, rot: -Math.PI / 2, id: 'igloo' });
  colliders.push(circle(igloo.x, igloo.z, igloo.r, OVERLOOK.y - 1, OVERLOOK.y + igloo.h, { dtarget: 'igloo' }));
  add('confiscated', 28.7, 144.7, { y: OVERLOOK.y, rot: 0.2 }); colliders.push(circle(28.7, 144.7, 0.5, OVERLOOK.y - 1, OVERLOOK.y + 1.1));
  add('iceBoat', DELVES.lighthouse.door.x, 149.7, { y: OVERLOOK.y });
  add('raceFlag', 18.9, 144.75, { y: OVERLOOK.y }); colliders.push(circle(18.9, 144.75, 0.2, OVERLOOK.y - 1, OVERLOOK.y + 3));
  const zip = { ...ZIP, deckY: OVERLOOK.y + 10, board: zipPoint(ZIP, ZIP.t0) };
  // ===== the castle battle circles (v0.18): stand in one to start a battle (shared/sim/castle.js) =====
  for (const team of ['peppermint', 'frost']) add('teamCircle', CIRCLES[team].x, CIRCLES[team].z, { team, r: CIRCLES.r });

  // ---------- helpers that need all colliders ----------
  const topY = (x, z) => {
    let y = T.heightAt(x, z);
    for (const c of colliders) {
      if (Math.abs(c.x - x) > c.br + 1 || Math.abs(c.z - z) > c.br + 1 || c.roof) continue;
      const t = topAt(c, x, z);
      if (t > y && t < 40) y = t;
    }
    return y;
  };

  // ===== Loot: chests (hand-placed secrets) =====
  const chests = [
    ['c_summit', -2, -128, 'gold'], ['c_island', 102.5, 24, 'gold'], ['c_grotto', -113.5, -72, 'crystal'], ['c_glimmer', 31.5, -108, 'gold'],
    ['c_treehouse', -83.4, 31.6, 'wood', 'top'], ['c_cabin', -92, -36, 'wood'], ['c_tower', 25.6, 69.4, 'gold', 'top'], ['c_keep', 3, 98.5, 'wood', 'top'],
    ['c_hamlet', -93, 90, 'wood'], ['c_workshop', -12, -61, 'wood'], ['c_falls', -114, -52, 'wood'], ['c_penguin', 132, -18, 'wood'], ['c_ridge', -58, -122, 'gold'],
  ].map(([id, x, z, tier, top]) => ({ id, x, z, y: top ? topY(x, z) : T.heightAt(x, z), tier, rot: R() * TAU }));
  // chests inside the buildings you can walk into (v0.15): on the floor, by hand, outside the R stream
  for (const b of props.filter((q) => OPEN[q.open])) {
    const S = OPEN[b.open], [x, z] = toWorld(b, S.chest.x, S.chest.z), id = b.open === 'workshop' ? 'c_workshop' : 'c_' + b.open;
    const c = { id, x, z, y: b.y + S.floor, tier: b.open === 'workshop' ? 'gold' : 'wood', rot: (b.rot || 0) + S.chest.rot, indoor: b.open };
    const i = chests.findIndex((q) => q.id === id);
    if (i >= 0) chests[i] = c; else chests.push(c);
  }
  // a golden chest at the top of the Frostwatch lookout (v0.17), for the climb
  chests.push({ id: 'c_lookout', x: ZIP.a[0] - 2.4, z: 147.45, y: zip.deckY, tier: 'gold', rot: Math.PI * 0.9 });
  // hideout stashes (v0.11): a ribboned treasure box at the top of each hard-to-reach place. `hid` names the
  // hideout for discovery tracking; they don't use the R stream, so nothing else moves.
  {
    const [bx, bz] = off(belfry, 0, -0.45), [hx, hz] = off(hol, 0, -1.4);
    [
      ['h_belfry', bx, bz, 'belfry', 'Belfry Loft'], ['h_owl', owl.x + 0.5, owl.z - 0.3, 'owl', "Owl's Nook"],
      ['h_hollow', hx, hz, 'hollow', 'Crystal Hollow'], ['h_perch', perch.x - 0.6, perch.z + 0.7, 'perch', 'Aurora Perch'],
      ['h_roof', 5, -63, 'roof', 'Toy Works Rooftop'], ['h_star', plat.x + 0.4, plat.z + 0.6, 'starfall', 'Starfall Plateau'],
    ].forEach(([id, x, z, hid, name], i) => chests.push({ id, x, z, y: topY(x, z), tier: 'stash', hid, name, rot: faceTo(x, z, 0, 0) + i * 0.3, ...(hid === 'roof' ? { low: 2.2 } : {}) })); // (low: how far below or above it you can be: the roof slopes away from it)
  }

  // ===== Presents (random, respawning) =====
  const presents = [];
  {
    const P = rng(WORLD_SEED + 7);
    for (let gz = -WORLD_HALF + 19; gz < WORLD_HALF - 10; gz += 38) {
      for (let gx = -WORLD_HALF + 19; gx < WORLD_HALF - 10; gx += 38) {
        for (let tries = 0; tries < 6; tries++) {
          const x = gx + P.range(-9, 9), z = gz + P.range(-9, 9);
          if (Math.abs(x) > WORLD_HALF - 8 || Math.abs(z) > WORLD_HALF - 8) continue;
          if (nearCollider(x, z, 0.8) || T.heightAt(x, z) > 36 || T.normalAt(x, z)[1] < 0.8) continue;
          presents.push({ id: 'p' + presents.length, x, z, y: T.heightAt(x, z) });
          break;
        }
      }
    }
  }

  // ===== Collectibles =====
  const roofTop = (p) => ({ x: p.x, z: p.z, top: true });
  const flakes = [
    roofTop(village[5]), roofTop(props.find((p) => p.id === 'shop')), { x: 0, z: -4.9 }, { x: 0, z: -52, top: true }, { x: barnAt(9.2, 4.6)[0], z: barnAt(9.2, 4.6)[1], top: true }, // (that one's on the hay)
    { x: -79, z: 37, top: true }, roofTop(props.find((p) => p.id === 'cabin')), { x: -107, z: -58 }, { x: -111, z: -71 }, { x: -112, z: 22.5, dy: 0.8 },
    { x: -136, z: 8 }, { x: -9, z: -133 }, { x: 13.5, z: -97, dy: 3.2 }, { x: 29, z: -108 }, { x: 99.5, z: 20 },
    { x: 98, z: -3, top: true }, { x: 86, z: 42 }, { x: 128, z: -15 }, { x: -25.6, z: 120.6, top: true }, { x: -3, z: 96, top: true },
  ].map((f, i) => ({ id: 'f' + i, kind: 'snowflake', x: f.x, z: f.z, y: (f.top ? topY(f.x, f.z) : T.heightAt(f.x, f.z)) + 1.1 + (f.dy || 0) }));
  const shards = [[-110.5, -73.5], [-5, -131], [-2, 99, 'top'], [100, 25.5], [-78, 70]]
    .map(([x, z, top], i) => ({ id: 's' + i, kind: 'shard', x, z, y: (top ? topY(x, z) : T.heightAt(x, z)) + 1.3 }));
  const calves = [[-92, 18], [18, -96], [119, -26]].map(([x, z], i) => ({ id: 'r' + i, kind: 'calf', x, z, y: T.heightAt(x, z) }));

  // ===== Night trails (v0.11): at night a trail of glowing lights leads from the plaza to a moonlight gift.
  // A different trail each night (see Room.tickWorld); the lights follow the paths, then strike off.
  const nightTrails = [
    { name: 'Whisperfall', pts: [[-6, 0], [-20, 0], [-50, -3], [-72, -7], [-92, -20], [-104, -46], [-104, -55]] },
    { name: 'the Treehouse Glade', pts: [[-6, 0], [-20, 0], [-50, -3], [-72, -7], [-80, 24], [-74, 30]] },
    { name: 'Gingerbread Hamlet', pts: [[-4, 5], [-14, 14], [-40, 42], [-64, 72], [-72, 80]] },
    { name: 'the frozen lake', pts: [[6, -1], [19, -4], [44, -8], [60, -14], [64, -11], [72, -4], [80, 4]] },
    { name: 'the Stables', pts: [[5, -5], [14, -14], [27, -25], [24, -36]] },
    { name: 'the foot of Snowcap', pts: [[0, -6], [0, -20], [0, -45], [14, -50], [19, -62], [22, -72], [16, -80]] },
  ].map((t) => { const [gx, gz] = t.pts[t.pts.length - 1]; return { ...t, gift: { x: gx, z: gz, y: T.heightAt(gx, gz) } }; });
  // where the room events happen
  const eventSpots = {
    star: [[0, 15, 'the village plaza'], [-78, 84, 'Gingerbread Hamlet'], [58, 26, 'the shore of Aurora Lake']].map(([x, z, place]) => ({ x, z, place, y: T.heightAt(x, z) + 6.5 })),
    parade: { x: 0, z: 0, r: 17, place: 'the village plaza' },
  };

  // ===== Molehill Meadow (v0.29): the open snow between the Keep and the lake. Old burrows (a heap with a dark
  // hole in it: only the plain heaps move!), the moles' own little signposts, and a sign. Nothing solid but the sign.
  {
    [[-6, 5, 1.1], [5, 8, 0.85], [9, -3, 1.2], [-9, -6, 0.9], [0, -10, 1.05], [-13, 2, 0.8], [13, 6, 0.75], [2, 1, 0.7]]
      .forEach(([dx, dz, s], i) => add('burrow', MEADOW.x + dx, MEADOW.z + dz, { s, v: i, rot: i * 2.4 }));
    add('sign', MEADOW.x - 16.5, MEADOW.z + 1, { text: 'Molehill Meadow', v: 3, rot: -Math.PI / 2 });
  }

  // ===== Bramblebeard Lumber Camp (v0.24): Big Bjorn's camp beside the chairlift, half buried by avalanches,
  // and the sled-sized footprints that lead up the mountain to the cave mouth of Thunderpaw's Hollow. (Placed
  // after everything else and without the random stream, so nothing that was already here moves.)
  const camp = { x: 46, z: -79 };
  {
    add('logCabin', 52.6, -83.8, { rot: faceTo(52.6, -83.8, 40, -74), w: 6.4, d: 5.0, wallH: 3.0, roofH: 2.1, id: 'bjornCabin' });
    add('campfire', 43.2, -76.4, { station: true, id: 'bjornFire' });
    add('logPile', 39.4, -83.8, { rot: 0.45, len: 3.6, id: 'logs1' });
    add('logPile', 50.6, -73.4, { rot: -0.35, len: 3.0, id: 'logs2' });
    add('sawhorse', 37.6, -78.2, { rot: 1.15 });
    add('chopBlock', 47.6, -82.6, { rot: 0.6 });
    add('armStump', 50.2, -78.6, { rot: faceTo(50.2, -78.6, 43.2, -76.4) });
    { const r = faceTo(36.4, -88.2, 31, -79), mx = 35.3, mz = -86.3, back = 3.32; // (Maple, and the sled just behind her on the end of her traces)
      add('moose', mx, mz, { rot: r, id: 'maple' }); add('logSled', mx - Math.sin(r) * back, mz - Math.cos(r) * back, { rot: r, id: 'mapleSled' }); }
    add('sign', 37.6, -72.2, { text: 'Bramblebeard Lumber Camp', v: 10, rot: faceTo(37.6, -72.2, 27, -70) });
    // the latest avalanche: snow heaped against the cabin, over a woodpile and across the yard
    add('bank', 57.4, -83.4, { s: 2.0, v: 3, rot: 1.2 });
    add('bank', 41.2, -88.6, { s: 1.7, v: 5, rot: 0.2 });
    add('bank', 50.8, -90.6, { s: 1.5, v: 6, rot: -0.4 });
    add('lump', 45.0, -86.4, { s: 1.4, v: 2 });
    // the footprints: up from the camp to the cave (left, right, left...), each the size of a sled
    const D2 = DELVES.hollow.door, from = [47.4, -85.6], to = [D2.x, D2.z + 2.8], n = 5;
    const fr = faceTo(from[0], from[1], to[0], to[1]), sx = Math.cos(fr), sz = -Math.sin(fr);
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1), side = i % 2 ? 1 : -1;
      const x = from[0] + (to[0] - from[0]) * t + sx * side * 0.8, z = from[1] + (to[1] - from[1]) * t + sz * side * 0.8;
      add('yetiPrint', x, z, { rot: fr + side * 0.06, side, v: i });
    }
    add('caveMouth', D2.x, D2.z - 0.6, { rot: D2.face, id: 'hollowMouth', y: groundY(D2.x, D2.z + 1.0) });
  }

  // the Whoosh (v0.37): a hole in the ice in six places (shared/world/whoosh.js). You hop over the rim to get in
  for (const h of HOLES) { add('whooshHole', h.x, h.z, { rot: h.rot, id: 'whoosh_' + h.id, line: h.line, hole: h.id }); const y = T.heightAt(h.x, h.z); colliders.push(circle(h.x, h.z, 1.3, y - 1, y + 0.95)); }

  // ===== NPCs =====
  const npcs = [
    { id: 'mayor', name: 'Mayor Marzipan', model: 'elf', look: 1, x: -4.5, z: 5.2 },
    { id: 'auntie', name: 'Auntie Cocoa', model: 'bear', look: 0, x: 10.8, z: 10.6 },
    { id: 'pepper', name: 'Pepper', model: 'elf', look: 2, x: 25.05, z: 6.43, shop: true }, // beside her shop door (you can walk in now)
    { id: 'keeper', name: 'Holly the Herder', model: 'elf', look: 3, x: barnAt(-5.4, 8.4)[0], z: barnAt(-5.4, 8.4)[1] },
    { id: 'tinker', name: 'Tinker Tock', model: 'elf', look: 4, x: 2, z: -54.5 },
    { id: 'fisher', name: 'Old Floe', model: 'snowman', look: 0, x: 73.5, z: 28.5 },
    { id: 'sergeant', name: 'Sergeant Sleet', model: 'snowman', look: 1, x: -2.1, z: 35.8 }, // beside the path to the Keep, well clear of both battle circles (v0.44.1: he used to stand inside one)
    { id: 'crumbs', name: 'Crumbs', model: 'ginger', look: 0, x: -75, z: 82 },
  ].map((n) => ({ ...n, y: T.heightAt(n.x, n.z), rot: faceTo(n.x, n.z, 0, 0) }));
  // Santa's Workshop (v0.22): inside the Toy Works (building-local spots; they stand on its floor)
  {
    const tw = props.find((p) => p.open === 'workshop'), fy = tw.y + OPEN.workshop.floor;
    for (const [id, name, model, look, lx, lz] of [['santa', 'Santa', 'santa', 0, 1.95, -2.35], ['mrsclaus', 'Mrs. Claus', 'mrsclaus', 0, -4.0, -1.8], ['tinsel', 'Tinsel', 'elf', 5, 9.6, 2.7], ['nutmeg', 'Nutmeg', 'elf', 6, 6.4, -0.8]]) {
      const [x, z] = toWorld(tw, lx, lz);
      npcs.push({ id, name, model, look, x, z, y: fy, rot: 0, inside: 'workshop' });
    }
  }
  // the mountain (v0.24): Big Bjorn at his camp; after the Hollow, Thunderpaw comes down to sit by the fire
  // (`show`: only for someone who has calmed him; `noCol`: nobody bumps into him before then). Bjorn is down in
  // the Hollow too, by the gap he bridges, and in the Steamspring once it flows again.
  {
    const y = (x, z) => T.heightAt(x, z), H = DELVES.hollow, [ox, oy, oz] = H.origin;
    npcs.push({ id: 'bjorn', name: 'Big Bjorn', model: 'bjorn', look: 0, x: 46.2, z: -80.2, y: y(46.2, -80.2), rot: 0, big: 1, tagH: 2.85 });
    npcs.push({ id: 'thunderpaw', name: 'Thunderpaw', model: 'thunderpaw', look: 0, x: 55.6, z: -75.6, y: y(55.6, -75.6), rot: Math.atan2(50.2 - 55.6, -78.6 + 75.6), show: 'hollow', noCol: true, tagH: 7.1, talkR: 5.2 });
    npcs.push({ id: 'bjorn_gorge', name: 'Big Bjorn', model: 'bjorn', look: 0, x: ox - 5.4, z: oz + 18.6, y: oy, rot: 0, delve: 'hollow', big: 1, tagH: 2.85 });
    npcs.push({ id: 'bjorn_spring', name: 'Big Bjorn', model: 'bjorn', look: 0, x: ox - 7.0, z: oz + 87.4, y: oy + 15.4, rot: 0, delve: 'hollow', show: 'won', noCol: true, tagH: 2.85 });
  }
  // the Whoosh's stationmaster (v0.37), beside the hole in the village
  { const h = HOLES[0], c = Math.cos(h.rot), s = Math.sin(h.rot), x = h.x + c * 2.5 + s * 0.9, z = h.z - s * 2.5 + c * 0.9; npcs.push({ id: 'flapjack', name: 'Stationmaster Flapjack', model: 'penguin', look: 4, x, z, y: T.heightAt(x, z), rot: h.rot - 0.35, tagH: 1.85 }); }
  // the lighthouse (v0.31): Captain Grumbleton by his igloo, and (once the lamp's lit) Torpedo, who has his foghorn
  npcs.push({ id: 'grumbleton', name: 'Captain Grumbleton', model: 'walrus', look: 0, x: 28.2, z: 147.35, y: OVERLOOK.y, rot: 0, big: 1, tagH: 2.6 });
  npcs.push({ id: 'torpedo', name: 'Torpedo', model: 'penguin', look: 0, x: 18.9, z: 146.0, y: OVERLOOK.y, rot: 0, show: 'lighthouse', noCol: true, tagH: 1.75, race: true });
  // Pip (v0.32), Santa's youngest reindeer, by his springboard at the Stables. HerdView draws him (four legs); once
  // he's off with you looking for the others, or up in the air, he isn't here (`herd`)
  npcs.push({ id: 'pip', name: 'Pip', model: 'pip', look: 0, x: PIP_SPOT[0], z: PIP_SPOT[1], y: T.heightAt(...PIP_SPOT), rot: 0, noCol: true, herd: true, tagH: 1.95 });
  const H0 = DELVES.hollow.origin;
  const face = { mayor: [-4.5, 20], tinker: [2, -40], fisher: [LAKE.x, LAKE.z], sergeant: [0, 20], crumbs: [-60, 60], santa: [1.5, -50], mrsclaus: [-1, -54], tinsel: [0, -60.8], nutmeg: [6.4, -50], bjorn: [36, -73], thunderpaw: [43.2, -76.4], bjorn_gorge: [H0[0] - 2.5, H0[2] + 26], bjorn_spring: [H0[0], H0[2] + 99], pip: barnAt(0, 14), grumbleton: [22, 144], torpedo: [24, 145] };
  for (const n of npcs) if (face[n.id]) n.rot = faceTo(n.x, n.z, face[n.id][0], face[n.id][1]);
  for (const n of npcs) if (!n.noCol) colliders.push(circle(n.x, n.z, n.big ? 0.75 : 0.55, n.y - 1, n.y + (n.big ? 2.3 : 1.8), { npc: n.id }));

  // the end of the story (v0.34): the table that's always had one empty chair, right under the Great Tree; Santa's
  // sleigh by the road; and once Jack's had his letter, everybody at the party (Jack for good: it's his chair)
  {
    const f = add('feast', FEAST.x, FEAST.z, { rot: FEAST.rot, id: 'feast' }), at = (lx, lz) => [f.x + lx * Math.cos(f.rot) + lz * Math.sin(f.rot), f.z - lx * Math.sin(f.rot) + lz * Math.cos(f.rot)];
    add('santaSleigh', DELVES.palace.door.x, DELVES.palace.door.z, { rot: Math.PI - 0.25, id: 'santaSleigh' });
    { const [x, z] = [-6.9, -41.2]; add('sign', x, z, { text: "Tonight's Round", v: 6, rot: faceTo(x, z, 1, -37), id: 'santaRun' }); } // (the Big Delivery, v0.40: shared/world/delivery.js)
    const guest = (id, name, model, lx, lz, more) => { const [x, z] = at(lx, lz); npcs.push({ id, name, model, look: 0, x, z, y: T.heightAt(x, z), rot: f.rot, noCol: true, show: 'party', ...more }); };
    guest('jack_home', 'Jack Frost', 'jack', 0, FEAST.seat + 0.12, { show: 'friend', sit: 0.56, tagH: 2.75, talkR: 4.2 });
    guest('party_santa', 'Santa', 'santa', 1.75, -1.55, { tagH: 2.55, talkR: 4 }); guest('party_mrsclaus', 'Mrs. Claus', 'mrsclaus', 3.2, -1.5, { tagH: 2.3, talkR: 4 });
    guest('party_bjorn', 'Big Bjorn', 'bjorn', -1.95, -1.6, { tagH: 2.85, talkR: 4, big: 1 }); guest('party_grumbleton', 'Captain Grumbleton', 'walrus', -3.75, -1.55, { tagH: 2.6, talkR: 4, big: 1 });
    guest('party_paw', 'Thunderpaw', 'thunderpaw', 1.2, -6.2, { tagH: 7.1, talkR: 5 });
  }

  // ten golden presents on top of things that are much too tall to jump on (v0.38): what building's for
  const sky = SKY.map((q) => { const p = add('stack', q.x, q.z, { r: STACK_R, h: q.h, v: q.v, id: q.id }), w = q.via && add('stack', q.via.x, q.via.z, { r: STACK_R, h: q.via.h, v: q.via.v }); return { id: q.id, kind: 'sky', name: q.name, x: q.x, z: q.z, y: p.y + q.h + 1.05, top: p.y + q.h, via: w ? { x: w.x, z: w.z, top: w.y + w.h } : null }; });

  // ===== The Snowed Inn (v0.44): the resort at the foot of Mount Marzipan (shared/world/slopes.js). The lodge, the lift,
  // and the four slopes' run-outs side by side, all in one small square. Whatever chance had put there moves out first.
  {
    const wild = new Set(['rock', 'pine', 'tuft', 'pebbles', 'lump', 'drift', 'bank']), taken = (x, z, m = 0) => (x > 113 - m && z > -82 - m && z < -23 + m) || Math.hypot(x - LODGE.x, z - LODGE.z) < 9.5 + m || Math.hypot(x - LIFT.a[0], z - LIFT.a[1]) < 9 + m || (x > 105 && Math.abs(z + 83) < 6 + m) || polylineDist(x, z, SKI_PATH) < 3.2 + m || (x > 104 && x < 118 && z > -80 && z < -24), steep = (p) => p.x > 100 && p.z < -92 && p.z > -128 && Math.hypot(T.bareAt(p.x + 2, p.z) - T.bareAt(p.x - 2, p.z), T.bareAt(p.x, p.z + 2) - T.bareAt(p.x, p.z - 2)) > 1.9;
    for (let i = props.length - 1; i >= 0; i--) { const p = props[i]; if (!wild.has(p.type) || p.x < 58 || p.z > -8 || !(taken(p.x, p.z, p.type === 'pine' ? 1.6 : 0.8) || steep(p))) continue; const own = []; if (COLLIDE[p.type]) COLLIDE[p.type](p, own); for (const c of own) { const k = colliders.findIndex((q) => q.x === c.x && q.z === c.z && q.t === c.t); if (k >= 0) colliders.splice(k, 1); } props.splice(i, 1); }
    let n = 0; for (const p of presents) if (p.x > 88 && taken(p.x, p.z, 0.5)) { [p.x, p.z] = [[106.5, -61], [118.5, -90.5], [97.5, -41]][n++ % 3]; p.y = T.heightAt(p.x, p.z); }
    const lift = faceTo(...LIFT.a, ...LIFT.b), gy = groundY(...LIFT.a);
    add('skiLodge', LODGE.x, LODGE.z, { rot: LODGE.rot, w: LODGE.w, d: LODGE.d, h: LODGE.h, id: 'lodge' }); add('skiLift', ...LIFT.a, { rot: lift, y1: LIFT.ya - gy, id: 'gumdropExpress' });
    add('skiMap', 116.6, -76.6, { rot: faceTo(116.6, -76.6, 113, -64), id: 'skiMap' }); add('skiRack', 109.6, -60.6, { rot: 1.9, v: 0 }); add('skiRack', 111.2, -40.4, { rot: 1.25, v: 3 });
    for (const id of SLOPE_IDS) { const C = getSlope(id), [x, , z, yaw] = slopePoint(C, C.L - 29, 0, 0); add('skiArch', x, z, { rot: yaw, w: 11.4, h: 6.4, col: C.D.col, slope: id }); }
    add('campfire', 116.4, -34, { station: true, id: 'skiFire' }); add('bench', 113.4, -32.6, { rot: faceTo(113.4, -32.6, 116.4, -34) }); add('bench', 117.6, -30.8, { rot: faceTo(117.6, -30.8, 116.4, -34) });
    for (const [x, z] of [[110.4, -70.4], [116.4, -52.4], [100, -36.2], [84, -28.6]]) add('lamp', x, z); add('sign', 72.6, -19.4, { text: 'Mount Marzipan', v: 7, rot: faceTo(72.6, -19.4, 62, -17) }); add('snowman', 112.2, -56.4, { rot: 1.4, react: true, v: 2 }); add('presentPile', 98.2, -59.4, { v: 3 });
    for (const [x, z, v] of [[96.5, -66, 1], [93.5, -57, 2], [97, -73.5, 3], [100.5, -90, 0], [95, -38.4 - 6, 2], [120.5, -92.5, 1], [128, -91, 3], [137, -92, 2], [124, -19.6, 0], [136, -21.5, 1]]) add('pine', x, z, { s: 1.0 + v * 0.13, v });
    // the square at the top: only its walls are here (SlopeView draws it). You can't walk anywhere else up there.
    const Y = TOP.y, up = (x, z, hw, hd, h, rot = 0) => colliders.push(box(x, z, hw * 2, hd * 2, Y - 1, Y + h, rot)); up(LIFT.b[0], LIFT.b[1], 0.5, 0.5, 5); colliders.push(circle(SQUARE.pole[0], SQUARE.pole[1], 1.75, Y - 1, Y + 0.5), circle(SQUARE.pole[0], SQUARE.pole[1], 0.25, Y, Y + 9)); up(SQUARE.map[0], SQUARE.map[1], 2.6, 0.2, 4, SQUARE.map[2]); up(SQUARE.rack[0], SQUARE.rack[1], 1.5, 0.3, 1.2, SQUARE.rack[2]);
    { const f = faceTo(LIFT.b[0], LIFT.b[1], LIFT.a[0], LIFT.a[1]); for (const [lx, lz] of [[-4.1, -4.4], [4.1, -4.4], [-4.1, 2.8], [4.1, 2.8]]) colliders.push(circle(LIFT.b[0] + lx * Math.cos(f) + lz * Math.sin(f), LIFT.b[1] - lx * Math.sin(f) + lz * Math.cos(f), 0.25, Y - 1, Y + 6)); up(LIFT.b[0] + 0.5 * -Math.sin(f), LIFT.b[1] + 0.5 * -Math.cos(f), 4.6, 4.55, 0.28, f); }
    for (const id of SLOPE_IDS) { const [x, , z, yaw] = slopePoint(getSlope(id), 3, 0, 0); for (const sd of [-1, 1]) up(x + sd * 5.4 * Math.cos(yaw), z - sd * 5.4 * Math.sin(yaw), 0.3, 1.2, 4, yaw); }
    npcs.push({ id: 'ziggy', name: 'Ziggy', model: 'elf', look: 7, x: 113.2, z: -70.6, y: T.heightAt(113.2, -70.6), rot: faceTo(113.2, -70.6, 114.5, -60) }); colliders.push(circle(113.2, -70.6, 0.55, -1, 3, { npc: 'ziggy' }));
  }

  const stations = props.filter((p) => p.type === 'campfire' && p.station).map((p) => ({ x: p.x, z: p.z, y: p.y, r: 5.5, team: p.team || null }));
  const spawns = { freeRoam: [], peppermint: [], frost: [] };
  const signs = props.filter((p) => p.type === 'sign');
  for (let i = 0; i < 24 && spawns.freeRoam.length < 12; i++) {
    const a = (i / 24) * TAU + 0.2, x = Math.cos(a) * 15.5, z = Math.sin(a) * 15.5;
    if (nearCollider(x, z, 2.2) || signs.some((s) => Math.hypot(s.x - x, s.z - z) < 7)) continue;
    spawns.freeRoam.push([x, z]);
  }
  for (let i = 0; i < 8; i++) {
    const dx = (i % 4) * 4 - 6, z = 51.2 + Math.floor(i / 4) * 2.6;
    spawns.peppermint.push([dx, z]); spawns.frost.push([-dx, 190 - z]);
  }
  arena.pickups = arena.pickups.map(([x, z, top]) => ({ x, z, y: top ? topY(x, z) : T.heightAt(x, z), ...(top ? { top: true } : {}) }));

  // ===== delves (v0.22): sets of rooms in pockets high above the world, reached through doors in the world =====
  const delves = {};
  for (const D of Object.values(DELVES)) {
    const { col, tiles, gates, extra, decks } = delveColliders(D);
    colliders.push(...col);
    if (D.door.open) {
      // a door in the wall of a building you can walk into (building-local spots)
      const b = props.find((q) => q.open === D.door.open), S = OPEN[D.door.open], y = b.y + S.floor;
      const [x, z] = toWorld(b, D.door.lx, D.door.lz), [ox, oz] = toWorld(b, D.door.out[0], D.door.out[1]);
      delves[D.id] = { D, tiles, gates, extra, decks, door: { x, y, z, rot: (b.rot || 0) + D.door.face, out: [ox, y, oz], outYaw: (b.rot || 0) + D.door.face } };
    } else {
      // a cave mouth out in the world: you stand on the ground in front of it
      const d = D.door, [ox, oz] = d.out, y = T.heightAt(ox, oz);
      delves[D.id] = { D, tiles, gates, extra, decks, door: { x: d.x, y, z: d.z, rot: d.face, out: [ox, y, oz], outYaw: d.face, kind: d.kind } };
    }
  }

  // ===== the high country (v0.43): north of Snowcap Summit. Placed last, without the random stream, so nothing in the
  // village has moved. What it's for and where is in humbug.js (the mountain) and caverns.js (the halls inside it). =====
  const lifts = [], sweets = [];
  {
    const at = (x, z) => T.heightAt(x, z), H2 = rng(WORLD_SEED + 4343);
    // a line of little flags over the pass from Snowcap Summit, down to Base Camp and on to the foot of the road
    add('sign', -10.5, -140.5, { text: 'Mount Humbug \u2191', v: 6, rot: Math.PI * 0.08 });
    for (const [x, z] of [[-9, -147], [-13, -155.5], [-11.5, -164], [-15.5, -171.5], [-13.4, -186], [-12.2, -193]]) add('hbFlag', x, z, { rot: 0.6 });
    const camp = CAMPS[0]; add('hbTent', camp.x - 6.4, camp.z - 2.6, { rot: 1.1, v: 0 }); add('hbTent', camp.x - 4.6, camp.z + 3.4, { rot: 2.1, v: 1 }); add('campfire', camp.x - 1.8, camp.z + 0.4, { station: true }); add('hbCrates', camp.x + 3.0, camp.z + 2.8, { rot: 0.5, v: 0 });
    // camps on the mountain: a tent against the cliff, crates, a flag you can see from the last one
    CAMPS.slice(1).forEach((c, i) => { const w = i === 1 ? -3.4 : -2.2, [x, z] = onHumbug(c.a + (i === 1 ? -7 : 6), w), [fx, fz] = onHumbug(c.a - 4, 2.2), [bx, bz] = onHumbug(c.a - 6, -1.6), rot = (c.a * Math.PI) / 180; add('hbTent', x, z, { rot, v: i + 2 }); add('hbFlag', fx, fz, { rot, big: 1 }); add('hbCrates', bx, bz, { rot: rot + 0.3, v: i + 1 }); });
    // the climb itself
    const crumbs = [], slabs = [];
    for (const c of CLIMB) {
      const [x, z] = climbSpot(c), rot = (c.a * Math.PI) / 180, y = at(x, z), base = y + 1 - Math.min(...[0, 1, 2, 3, 4, 5, 6, 7].map((k) => at(x + Math.sin(k * 0.785) * ((c.r || 1.45) + 0.9), z + Math.cos(k * 0.785) * ((c.r || 1.45) + 0.9)))); // (down into the ground on every side)
      if (c.t === 'pillar') add('hbPillar', x, z, { base, r: c.r, h: c.y - y, rot, v: Math.round(c.a) % 7 });
      else if (c.t === 'rock') add('hbRock', x, z, { base, r: c.r, h: c.y - y, rot, v: Math.round(c.a) % 7 });
      else if (c.t === 'ledge') add('hbRock', x, z, { base, r: 1.45, h: c.y - y, rot, v: Math.round(c.a) % 7 });
      else if (c.t === 'plank') add('hbPlank', x, z, { y: c.y, w: c.w, d: c.d, rot, v: Math.round(c.a) % 5 });
      else if (c.t === 'crumb') { const q = box(x, z, c.w, c.d, c.y - 0.7, c.y, rot, { crumb: crumbs.length + 1 }); crumbs.push(q); colliders.push(q); }
      else if (c.t === 'slab') { const q = circle(x, z, c.r, c.y - 0.9, c.y, { bob: c.bob, bobY: c.y, ice: 0 }); slabs.push(q); colliders.push(q); }
    }
    { const [x, z] = onHumbug(BLOW.a), [tx, tz] = onHumbug(BLOW.to), y = at(x, z), up = (BLOW.ty - y + 0.4 + 13 * BLOW.t * BLOW.t) / BLOW.t; add('geyser', x, z, { r: 1.0, y, tx, tz, t: BLOW.t, up, cyc: BLOW.cyc, id: 'blowhole' }); }
    // the top of the world
    const sy = at(SUMMIT.x, SUMMIT.z); add('hbBell', SUMMIT.bell[0], SUMMIT.bell[1], { rot: 0.25 }); add('telescope', SUMMIT.x + 3.6, SUMMIT.z + 3.4, { rot: Math.PI, look: 0, pitch: -0.3 }); add('hbFlag', SUMMIT.x - 4.6, SUMMIT.z + 1.2, { rot: 0.2, big: 2 }); add('hbPicnic', SUMMIT.x + 0.8, SUMMIT.z + 2.6, { rot: 0.4 });
    void sy;
    // the Candlesticks, the canyon's snow bridge, and one over the great crack
    CANDLES.forEach((c, i) => add('hbCandle', c.x, c.z, { r: c.r, h: HUMBUG.floor + c.h - at(c.x, c.z), v: i, rot: i * 1.3 }));
    const bridge = (ax, az, bx, bz, w) => { const x = (ax + bx) / 2, z = (az + bz) / 2, rot = Math.atan2(bx - ax, bz - az); add('hbBridge', x, z, { y: at(x, z), w, len: Math.hypot(bx - ax, bz - az), rot, a: at(ax, az) + 0.12, b: at(bx, bz) + 0.12 }); };
    bridge(-59.4, -207.1, -76.2, -218.7, 2.9); bridge(-78.8, SLOT.z + 4.6, -80.1, SLOT.z - 8.4, 2.6);
    // the two doors of the Blue Halls
    for (const k in MOUTHS) { const M = MOUTHS[k], y = at(M.out[0], M.out[1]); add('hbMouth', M.at[0], M.at[1], { y, rot: M.yaw, id: 'mouth_' + k, name: M.name }); }
    // warm air to ride up on, once you've something to ride it with
    for (const [x, z, top] of [[-36, -186, 124], [56, -184, 96]]) { add('hbVent', x, z, { r: 1.5 }); lifts.push({ x, z, r: 5.5, y0: at(x, z), y1: top }); }
    // a few old pines and boulders in the valley: it's wide open up here, and it should feel like it
    const free = (x, z, d) => !props.some((q) => q.z < -140 && Math.hypot(q.x - x, q.z - z) < d) && canyonDist(x, z) > 9 && glacierK(x, z) < 0.05 && Math.hypot(x - HUMBUG.x, z - HUMBUG.z) > 69 && Math.abs(x + 12) > 7;
    for (let i = 0, n = 0; i < 260 && n < 34; i++) { const x = H2.range(-104, 104), z = H2.range(-200, -158) - (Math.abs(x) > 72 ? H2.range(0, 96) : 0); if (z < -308 || !free(x, z, 7) || T.normalAt(x, z)[1] < 0.86) { H2(); continue; } n++; if (n % 5 === 0) add('rock', x, z, { s: 0.9 + H2() * 1.3, rot: H2() * TAU }); else add('pine', x, z, { s: 0.75 + H2() * 0.6, rot: H2() * TAU }); }
    npcs.push({ id: 'gerald', name: 'Gerald', model: 'penguin', look: 2, x: SUMMIT.x - 0.4, z: SUMMIT.z + 3.9, y: at(SUMMIT.x - 0.4, SUMMIT.z + 3.9), rot: 2.4, tagH: 1.7 });
    // treasure
    const C1 = CANDLES[CANDLES.length - 1];
    chests.push({ id: 'c_candles', x: C1.x, z: C1.z, y: HUMBUG.floor + C1.h, tier: 'gold', climb: 1, rot: -0.9 }, { id: 'c_crack', x: -91, z: SLOT.z + 0.2, y: at(-91, SLOT.z + 0.2), tier: 'gold', rot: -Math.PI / 2 }, { id: 'c_humbug', x: SUMMIT.x + 2.4, z: SUMMIT.z - 3.4, y: at(SUMMIT.x + 2.4, SUMMIT.z - 3.4), tier: 'crystal', rot: 0.2 });
    for (const c of CAVE_CHESTS) chests.push({ ...c, y: c.y + CAVE_UP });
    // the giant humbugs
    for (const q of SWEETS) { const [x, z] = q.a !== undefined ? onHumbug(q.a, q.dr || 0) : [q.x, q.z], y = q.y !== undefined ? q.y : q.dy !== undefined ? HUMBUG.floor + q.dy : at(x, z); sweets.push({ id: q.id, kind: 'humbug', x, z, y: y + 1.15, at: q.at }); }
    for (const q of CAVE_SWEETS) sweets.push({ id: q.id, kind: 'humbug', x: q.x, z: q.z, y: q.y + 1.15 + CAVE_UP - (q.id === 'hb12' ? 1 : 0), at: q.at });
    // inside: columns, crystals and slabs (drawn by CaveView)
    const cave = getCave();
    for (const q of INSIDE) { const y = q.y + CAVE_UP, b = Math.min(cave.floorAt(q.x, q.z), y - 1); colliders.push(circle(q.x, q.z, q.r, q.t === 'slab' ? y - 0.9 : b - 2, y, q.t === 'slab' ? { bob: q.bob, bobY: y } : {})); }
  }

  // ===== Aurora Lake, both of them (v0.49): the cliff, the falls and the room behind them, the ways up, Skyglass on top and
  // the hockey rink below. All the numbers are in aurora.js. Placed last and without the random stream, like the mountain. =====
  const fish = [];
  {
    const solid = (x0, z0, x1, z1, y0, y1, more) => { const c = box((x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0, y0, y1, 0, more); colliders.push(c); return c; };
    // the rock face: one block behind each stretch of it (they run into each other at the corners)
    for (const c of CLIFF) { const dx = c.b[0] - c.a[0], dz = c.b[1] - c.a[1], l = Math.hypot(dx, dz), nx = dz / l, nz = -dx / l; colliders.push(box((c.a[0] + c.b[0]) / 2 + nx * c.d / 2, (c.a[1] + c.b[1]) / 2 + nz * c.d / 2, c.d, l + (c.y0 !== undefined ? 0 : 0.5), c.y0 ?? -4, TOP_Y, Math.atan2(dx, dz))); }
    solid(ROOF.x0, ROOF.z0, ROOF.x1, ROOF.z1, ROOF.y0, TOP_Y);
    // the walls of the room behind the falls, and of the store room behind that
    const K = CAVE, B = K.back; solid(K.x0 - 2, K.z0 - 1.6, K.x1 + 1.2, K.z0, -4, 6); solid(K.x0 - 2, K.z1, K.x1 + 1.2, K.z1 + 1.6, -4, 6); solid(K.x1, K.z0, B.x0, K.door[0], -4, 6); solid(K.x1, K.door[1], B.x0, K.z1, -4, 6); solid(K.x1, K.door[0], B.x0, K.door[1], 3.0, 6);
    solid(B.x0, B.z0 - 1.4, B.x1 + 1.4, B.z0, -4, 6); solid(B.x0, B.z1, B.x1 + 1.4, B.z1 + 1.4, -4, 6); solid(B.x1, B.z0, B.x1 + 1.4, B.z1, -4, 6); solid(B.x0, B.z0, B.x1, B.z1, B.y, 6);
    solid(K.x1 + 0.3, K.door[0], B.x0 - 0.3, K.door[1], -4, 3.2, { secret: 1 }); // (the ice in its doorway: yours melts when you've played the falls their tune. AuroraView takes it out)
    colliders.push(circle(SINGER.x, SINGER.z, 0.62, -4, FLOOR_Y + 0.75, { singer: 1 }));
    // the falls: a curtain out in front of the rock, shut at one end, and the lip it hangs from
    const F = FALLS; solid(F.x0, F.z0, F.x1, F.z1, -4, F.y1); solid(F.x1 - 0.2, F.z0 - 0.4, 123, F.z0 + 1.0, -4, F.y1); solid(F.x1 - 0.2, F.z0, 123, F.z1, F.lip, F.y1); solid(NOOK.x0 - 0.3, NOOK.z0, NOOK.x1, NOOK.z1, NOOK.y - 0.5, NOOK.y);
    for (const s of SHELVES) colliders.push(circle(s.x, s.z, s.r, s.y - 0.55, s.y));
    solid(BROW.x0, BROW.z0, BROW.x1, BROW.z1, BROW.y0, BROW.y1); solid(NEST.x0, NEST.z0, NEST.x1, NEST.z1, NEST.y - 0.9, NEST.y);
    // Waddle Gardens: boards all the way round (low enough to hop over), a goal at each end, benches, and the scoreboard
    {
      const { x, z, hw, hd, r } = RINK, Y = -1, W = hw - r, D = hd - r, wallAt = (ax, az, bx, bz) => { const l = Math.hypot(bx - ax, bz - az), nx = (bz - az) / l, nz = -(bx - ax) / l; colliders.push(box(x + (ax + bx) / 2 + nx * 0.3, z + (az + bz) / 2 + nz * 0.3, 0.6, l + 0.2, Y - 1, Y + 0.86, Math.atan2(bx - ax, bz - az), { board: 1 })); };
      add('rinkBoards', x, z, { y: Y }); add('rinkLines', x, z, { y: Y });
      wallAt(W, hd, -W, hd); wallAt(-W, -hd, -GATE / 2, -hd); wallAt(GATE / 2, -hd, W, -hd); for (const s of [-1, 1]) { const a = GOAL.w / 2; if (s < 0) { wallAt(-hw, D, -hw, a); wallAt(-hw, -a, -hw, -D); } else { wallAt(hw, -D, hw, -a); wallAt(hw, a, hw, D); } }
      for (const [cx, cz, a0] of [[W, D, 0], [W, -D, 1], [-W, -D, 2], [-W, D, 3]]) for (let i = 0; i < 5; i++) { const a = (a0 + i / 5) * Math.PI / 2, b = (a0 + (i + 1) / 5) * Math.PI / 2; wallAt(cx + Math.sin(b) * r, cz + Math.cos(b) * r, cx + Math.sin(a) * r, cz + Math.cos(a) * r); }
      for (const s of [-1, 1]) { const gx = x + s * hw; add('rinkGoal', gx, z, { y: Y, rot: -s * Math.PI / 2, team: s < 0 ? 'peppermint' : 'frost', id: 'goal' + (s < 0 ? 0 : 1) }); colliders.push(circle(gx + s * 1.25, z, 1.5, Y - 1, Y + 2.2, { board: 1 })); for (const e of [-1, 1]) colliders.push(circle(gx + s * 0.6, z + e * (GOAL.w / 2 + 0.2), 0.5, Y - 1, Y + 1.4, { board: 1 })); }
      for (const team of ['peppermint', 'frost']) { const B = BENCH[team]; add('rinkBench', B.x, B.z, { y: Y, rot: 0, team, id: 'bench_' + team }); colliders.push(box(B.x, B.z - 0.78, 4, 0.3, Y - 1, Y + 1.4, 0), box(B.x, B.z - 0.35, 3.5, 0.5, Y - 1, Y + 0.54, 0)); for (const sx of [-1.88, 1.88]) colliders.push(circle(B.x + sx, B.z + 0.5, 0.1, Y - 1, Y + 2.2)); }
      add('rinkScore', SCORE_AT.x, SCORE_AT.z, { y: Y, rot: Math.PI }); for (const sx of [-2.5, 2.5]) colliders.push(circle(SCORE_AT.x + sx, SCORE_AT.z, 0.2, Y - 1, Y + 4.5));
      npcs.push({ id: 'biscuit', name: 'Biscuit', model: 'penguin', look: 3, x: REF_AT.x, z: REF_AT.z, y: Y, rot: faceTo(REF_AT.x, REF_AT.z, REF_AT.x + 2, REF_AT.z - 8), tagH: 1.75 }); colliders.push(circle(REF_AT.x, REF_AT.z, 0.5, Y - 1, Y + 1.6, { npc: 'biscuit' }));
    }
    // the way up: lanterns and a sign, so nobody has to find the cliff first
    { const y = (px, pz) => T.heightAt(px, pz); for (const [px, pz] of [[128.6, 13.6], [133.9, 14.4], [133.4, 22.6]]) add('lamp', px, pz, { v: 'lantern', y: y(px, pz) }); add('sign', 125.0, 1.4, { text: 'Skyglass \u2191', v: 9, rot: faceTo(125, 1.4, 112, 4) }); add('bench', 125.2, 63.4, { y: TOP_Y, rot: -Math.PI / 2 }); add('telescope', 125.0, 57.6, { y: TOP_Y, rot: Math.PI / 2 - 0.2, look: -Math.PI / 2 - 0.2, pitch: -0.16, name: 'Skyglass telescope' }); add('lamp', 125.2, 47.2, { v: 'lantern', y: TOP_Y }); add('lamp', 126.6, 76.0, { v: 'lantern', y: TOP_Y }); add('sign', 137.6, 33.2, { text: 'Skyglass', v: 9, y: TOP_Y, rot: faceTo(137.6, 33.2, 137.2, 24) }); }
    // treasure
    const Bx = (B.x0 + B.x1) / 2 + 0.5, Bz = (B.z0 + B.z1) / 2;
    chests.push({ id: 'c_chimes', x: Bx, z: Bz, y: FLOOR_Y, tier: 'crystal', rot: -Math.PI / 2 }, { id: 'c_curtain', x: 121.5, z: NOOK.z0 + 1.0, y: NOOK.y, tier: 'gold', climb: 1, rot: 0 }, { id: 'c_nest', x: 147.6, z: 60.4, y: NEST.y, tier: 'crystal', climb: 1, rot: -Math.PI / 2 });
    for (const p of presents) if (Math.abs(p.x - RINK.x) < RINK.hw + 4 && Math.abs(p.z - RINK.z) < RINK.hd + 4) { p.x = 82; p.z = 76.5; p.y = T.heightAt(p.x, p.z); } // (one had landed on the rink)
    for (const f of FISH) { let { x, z, y } = f; if (f.hut !== undefined) { const h = props.find((p) => p.id === 'hut' + f.hut); x = h.x; z = h.z; y = topY(x, z); } if (f.goal !== undefined) { x = RINK.x + RINK.hw + 1.5; z = RINK.z; y = topY(x, z); } fish.push({ id: f.id, kind: 'fish', x, z, y: y + 1.0, at: f.at }); }
  }

  // snow banks, drifts and lumps are ground from here on (v0.43): you go over them
  T.setMounds(moundsOf(props));

  // gate seals exist only in battles
  const arenaColliders = colliders.filter((c) => c.arenaOnly);
  for (let i = colliders.length - 1; i >= 0; i--) if (colliders[i].arenaOnly) colliders.splice(i, 1);

  return {
    // the walk-in buildings: their floor area, for the "you found it" banner and indoor effects
    interiors: [
      ...props.filter((q) => OPEN[q.open]).map((q) => ({ id: 'in_' + q.open, kind: q.open, name: OPEN[q.open].name, sub: OPEN[q.open].sub, x: q.x, z: q.z, y: q.y + OPEN[q.open].floor, rot: q.rot || 0, hw: q.w / 2 - OPEN[q.open].t, hd: q.d / 2 - OPEN[q.open].t, h: q.wallH - OPEN[q.open].floor })),
      ...Object.values(DELVES).flatMap(delveInteriors),
    ],
    delves,
    props, colliders, arenaColliders, chests, presents, collectibles: [...flakes, ...shards, ...calves, ...sky, ...sweets, ...fish], sky, sweets, glassfish: fish, lifts, npcs, stations, spawns, arena, bridges, lift, zip, igloo,
    iceBridge, nightTrails, eventSpots, lanterns: lanterns.map((l) => ({ x: l.x, z: l.z, y: l.y })),
    camp,
    hideouts: chests.filter((c) => c.tier === 'stash').map((c) => ({ id: c.hid, chest: c.id, name: c.name, x: c.x, y: c.y, z: c.z })),
    targets: targets.map((t) => ({ id: t.id, x: t.x, z: t.z, y: t.y })),
    // who lives where: snow imps (count), Cookie Knights, Snow Moles, and the Imp Chief at the Keep
    impZones: [
      { id: 'keep', x: 0, z: 95, r: 30, count: 3, knights: 2, chief: true },
      { id: 'camp', x: -112, z: 22, r: 14, count: 2, knights: 1 },
      { id: 'meadow', x: MEADOW.x, z: MEADOW.z, r: MEADOW.r - 6, count: 0, moles: 3 },
    ],
    safe: { x: 0, z: 0, r: 34 },
  };
}
