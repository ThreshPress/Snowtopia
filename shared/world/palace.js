// The Frost Palace (v0.34), chapter 5 and the end of The Melted Invitation. Santa's sleigh sets you down on the
// front steps. Inside: the Hall of Mirrors (snowballs turn the ice mirrors; bounce the star lamp's light through
// both crystals and the frost on the door melts), the Midnight Waltz (ice dancers going round and round on a
// polished floor; reach the music box), the Hundred-Winter Table (a party for a hundred guests that nobody ever
// came to, and a torn scrap of paper in a golden frame), and the Throne Room, where Jack Frost puts on his grand
// finale with a giant ice statue of himself.
//
// This is the layout and the sums everybody shares (the Room, the screens, the tests). Rules: shared/sim/palace.js.
const Y = 2.4; // the palace floor, up at the top of the steps

export const PALACE = {
  id: 'palace', name: 'The Frost Palace', boss: 'show', scrap: 5, quest: 'palace', style: 'palace',
  bossGate: 'g4', boilerGate: 'g3', mirrorGate: 'g2',
  // the way in: Santa's sleigh, by the road up to the Toy Works (world x, z)
  door: { kind: 'sleigh', x: -9, z: -37.4, face: Math.PI / 2, out: [-6.7, -36.8] },
  text: {
    enter: 'Fly to the Frost Palace', locked: "Look at Santa's sleigh", shut: "Santa's sleigh, all polished up. He'll be needing somebody to ride with him... soon.",
    exit: "Fly home in Santa's sleigh", lift: 'Fly home to the party', escaped: ['The giant came tumbling down!', 'Jack Frost is sitting in a heap of snow'],
    boiler: 'Wind the music box', lit: 'A party tune!',
  },
  spawn: [0, 5], spawnYaw: 0,
  rooms: [
    { id: 'steps', name: 'The Palace Steps', sub: 'As far north as north goes', x0: -11, x1: 11, z0: 0, z1: 26, h: 26, open: true, cp: [0, 5], floors: [{ z0: 0, z1: 11, y: 0 }, { z0: 11, z1: 18, ramp: [0, Y] }, { z0: 18, z1: 26, y: Y }] },
    { id: 'mirrors', name: 'The Hall of Mirrors', sub: 'Snowball a mirror to turn it', x0: -11, x1: 11, z0: 26, z1: 54, y: Y, h: 9, door: 3.4, cp: [0, 28.6] },
    { id: 'waltz', name: 'The Midnight Waltz', sub: 'They have been dancing for a hundred winters', x0: -14, x1: 14, z0: 54, z1: 84, y: Y, h: 12, door: 3.4, cp: [0, 56], slippy: true },
    { id: 'table', name: 'The Hundred-Winter Table', sub: 'Somebody has been expecting guests', x0: -8, x1: 8, z0: 84, z1: 106, y: Y, h: 7.5, door: 3.4, cp: [0, 86] },
    { id: 'throne', name: 'The Throne Room', sub: "Jack Frost's grand finale", x0: -17, x1: 17, z0: 106, z1: 142, y: Y, h: 22, door: 4, cp: [0, 109] },
  ],
  gates: { g1: { kind: 'ice', look: 'doors', z: 26, y: Y, w: 3.4 }, g2: { kind: 'ice', z: 54, y: Y, w: 3.4 }, g3: { kind: 'ice', z: 84, y: Y, w: 3.4 }, g4: { kind: 'ice', z: 106, y: Y, w: 4 } },
  imps: [
    { room: 'steps', x: 0, z: 21.6, y: Y, r: 5, n: 4, knights: 2, gate: 'g1' },
    { room: 'mirrors', x: 1.5, z: 43, y: Y, r: 6, n: 2 },
  ],
  // (the edge of the ice you land on: it stops people, never snowballs)
  fences: [
    { x0: -11.3, x1: -11, z0: 0, z1: 26, y0: 0, y1: 9 }, { x0: 11, x1: 11.3, z0: 0, z1: 26, y0: 0, y1: 9 }, { x0: -11, x1: 11, z0: -0.3, z1: 0, y0: 0, y1: 9 },
  ],
  props: [
    { k: 'sleigh', x: -6.4, z: 4.4, w: 1.9, d: 4.2, h: 1.5 },
    { k: 'swan', x: -8.8, z: 21.8, y: Y, w: 1.8, d: 2.4, h: 2.6 }, { k: 'swan', x: 8.8, z: 21.8, y: Y, w: 1.8, d: 2.4, h: 2.6 },
    { k: 'lampstand', x: -9.9, z: 31, y: Y, w: 1.2, d: 1.2, h: 2.2 },
    // the long table, laid for a hundred
    { k: 'table', x: 0, z: 94, y: Y, w: 2.3, d: 11.4, h: 0.92 },
    { k: 'stage', x: 0, z: 138, y: Y, w: 24, d: 8, h: 0.8 },
  ],
  // the star lamp shines along +x; a mirror is one of two ways round (1 is "/", 0 is "\", seen from above with z up)
  // and every snowball turns it. Light goes on through a crystal; both lit melts the way out.
  star: { x: -9.9, z: 31, dx: 1, dz: 0 }, beamY: Y + 1.45,
  mirrors: [{ x: -7, z: 31, s: 0, ok: 1 }, { x: -7, z: 47.5, s: 0, ok: 1 }, { x: -2.6, z: 47.5, s: 1, ok: 0 }, { x: -2.6, z: 34.5, s: 0, ok: 0 }, { x: 6, z: 34.5, s: 0, ok: 1 }],
  crystals: [{ x: -7, z: 39.5 }, { x: 6, z: 45.5 }],
  // two rings of dancers, one each way
  dance: { cx: 0, cz: 69, rings: [{ r: 4.4, n: 2, w: 0.62, a: 0 }, { r: 10.2, n: 5, w: -0.34, a: 0.5 }], hit: 1.2, kick: 7, chill: 4 },
  boilers: [{ x: 0, z: 81.3, y: Y, r: 0.9, h: 1.7 }], // the music box
  // things worth a closer look (gate: what looking at it opens)
  looks: [{ id: 'cards', x: 0, z: 87.4, r: 2.6 }, { id: 'chair', x: 0, z: 100.6, r: 2.2 }, { id: 'frame', x: 4.6, z: 104.3, r: 3, gate: 'g4' }],
  pillars: [{ x: -7.5, z: 119, r: 1.15 }, { x: 7.5, z: 119, r: 1.15 }],
  arena: { room: 'throne', cx: 0, cz: 121, rx: 13, rz: 12 },
  heap: { x: 0, z: 124.5, h: 0.55 }, // the snow he lands in
  lift: [10.5, 113], liftGiven: true, // (the sleigh home comes once he's had his letter)
  home: [-10.3, 5.6, -1.08], // and it sets you down at the festival table (world x, z, yaw)
  exits: [{ x: -4.4, z: 4.4 }],
  lights: [
    { x: -6, y: 3.4, z: 8, r: 13, c: [1.0, 0.82, 0.55], k: 1.6 }, { x: 0, y: 6.4, z: 22, r: 13, c: [0.6, 0.82, 1.0], k: 2.0 },
    { x: -9, y: Y + 2, z: 31, r: 11, c: [1.0, 0.84, 0.5], k: 2.4 }, { x: 0, y: Y + 6.5, z: 40, r: 18, c: [0.72, 0.86, 1.0], k: 1.9 },
    { x: -7, y: Y + 2.2, z: 39.5, r: 8, c: [1.0, 0.86, 0.5], k: 2.2, dyn: 'crystal0' }, { x: 6, y: Y + 2.2, z: 45.5, r: 9, c: [1.0, 0.86, 0.5], k: 2.4, dyn: 'crystal1' },
    { x: 0, y: Y + 8.4, z: 69, r: 22, c: [0.86, 0.84, 1.0], k: 2.4 }, { x: 0, y: Y + 2.4, z: 80.6, r: 8, c: [1.0, 0.8, 0.5], k: 1.8, dyn: 'boiler0' },
    { x: 0, y: Y + 5, z: 91, r: 12, c: [1.0, 0.82, 0.56], k: 2.1 }, { x: 0, y: Y + 5, z: 100, r: 12, c: [1.0, 0.82, 0.56], k: 2.1 },
    { x: 0, y: Y + 8.5, z: 113, r: 26, c: [1.0, 0.8, 0.56], k: 3.4 }, { x: 0, y: Y + 11, z: 125.5, r: 19, c: [1.0, 0.94, 0.84], k: 3 },
    { x: 0, y: Y + 6, z: 129.5, r: 12, c: [1.0, 0.72, 0.4], k: 2.4, dyn: 'heart' }, { x: 10, y: Y + 3, z: 112, r: 9, c: [1.0, 0.8, 0.5], k: 1.8, dyn: 'ride' },
  ],
};
export const PALACE_Y = Y;

// ---------------------------------------------------------------- the light and the mirrors
// The light's path for a set of mirrors (bits: mirror i is "/" when bit i is set): its corners [x, z]..., which
// crystals it lights, and which mirrors it touches. It stops at a wall, or if it ever goes round in a circle.
export const mirrorsAtStart = PALACE.mirrors.reduce((m, q, i) => m | (q.s << i), 0);
export const mirrorsRight = PALACE.mirrors.reduce((m, q, i) => m | (q.ok << i), 0);
export function traceLight(bits, D = PALACE) {
  const r = D.rooms.find((q) => q.id === 'mirrors'), pts = [[D.star.x, D.star.z]], lit = [], used = [];
  let { x, z, dx, dz } = D.star;
  for (let step = 0; step < 24; step++) {
    // the next mirror straight ahead, or the wall
    let best = null, bd = dx > 0 ? r.x1 - x : dx < 0 ? x - r.x0 : dz > 0 ? r.z1 - 0.4 - z : z - r.z0 - 0.4;
    D.mirrors.forEach((m, i) => { const a = (m.x - x) * dx + (m.z - z) * dz, off = Math.abs((m.x - x) * dz) + Math.abs((m.z - z) * dx); if (a > 0.1 && off < 0.05 && a < bd) { bd = a; best = i; } });
    D.crystals.forEach((c, i) => { const a = (c.x - x) * dx + (c.z - z) * dz, off = Math.abs((c.x - x) * dz) + Math.abs((c.z - z) * dx); if (a > 0.1 && off < 0.05 && a < bd && !lit.includes(i)) lit.push(i); });
    x += dx * bd; z += dz * bd; pts.push([x, z]);
    if (best === null) break;
    used.push(best); const slash = (bits >> best) & 1; [dx, dz] = slash ? [dz, dx] : [-dz, -dx];
  }
  return { pts, lit, used };
}

// ---------------------------------------------------------------- the dancers
export const DANCERS = PALACE.dance.rings.reduce((n, q) => n + q.n, 0);
// where a couple is at time t: [x, z, which way they're going, how far they've twirled]
export function dancerAt(i, t, D = PALACE) {
  let k = i; for (const q of D.dance.rings) { if (k < q.n) { const a = q.a + (k / q.n) * Math.PI * 2 + t * q.w; return [D.dance.cx + Math.sin(a) * q.r, D.dance.cz + Math.cos(a) * q.r, a + (q.w > 0 ? Math.PI / 2 : -Math.PI / 2), t * 2.1 * Math.sign(q.w) + k]; } k -= q.n; }
  return null;
}
// and where each couple goes to take a bow once the music's changed: two lines down the sides, facing in
export function bowAt(i, D = PALACE) { const s = i % 2 ? 1 : -1, r = D.rooms.find((q) => q.id === 'waltz'); return [s * (r.x1 - 1.7), r.z0 + 7 + Math.floor(i / 2) * 5.2, -s * Math.PI / 2]; }

// ---------------------------------------------------------------- the giant
// Jack's masterpiece: a statue of himself, waist-deep in the stage at the back of the Throne Room. Its two arms reach
// a good way out over the floor; everything here is in the palace's own coordinates.
export const GIANT = {
  z: 136.4, shoulder: [2.8, Y + 8.1, 134.6], bone: 6.2, reach: 18.6, // (how far across the floor from his middle a fist can land)
  heart: [0, Y + 6.1, 132.6], heartR: 1.55, handR: 1.5, handUp: 1.0,
  rest: [6.2, Y + 1.9, 130.6], // where his fists rest (x: each side)
  jack: [2.35, Y + 9.02, 134.5], // Jack, up on his shoulder
};
export const giantReach = (x, z) => Math.hypot(x, z - GIANT.z) < GIANT.reach;
// is there a pillar between him and you?
export function inCover(x, z, D = PALACE) {
  return D.pillars.some((p) => { const gx = 0, gz = GIANT.z, dx = x - gx, dz = z - gz, l = Math.hypot(dx, dz) || 1, a = ((p.x - gx) * dx + (p.z - gz) * dz) / l; if (a < 0 || a > l) return false; return Math.abs((p.x - gx) * dz - (p.z - gz) * dx) / l < p.r + 0.75; });
}

// ---------------------------------------------------------------- the festival table
// Under the Great Tree: set for everybody, on its far side, so they all face the tree (and you, when you walk up).
// seat: how far behind the table's middle Jack's chair is
export const FEAST = { x: -14.2, z: 7.6, rot: 2.06, len: 7.4, seat: -1.45 };
