// Delves (v0.22): short co-op dungeons for a family, each ending with a boss.
//
// A delve is a set of enclosed rooms built in a "pocket" high above the world (POCKET_Y). Up there it is far past
// the camera's far plane from anywhere on the ground (and the ground from it), so the same Room, physics,
// lighting and renderer run it with nothing new underneath: floors, walls and ceilings are colliders, every room
// is an interior (no snow, the camera stays under the ceiling, its name shows), and the way in is a door in the
// world that the Room teleports you through. The world's 2-D checks (villages, campfires, treasure) skip anyone
// in a pocket (Room.near, inPocket).
//
// Local coordinates: origin at the entry, +z deeper in, x across, y up from the floor. Rooms sit one after
// another along z; the wall between two rooms has a doorway in its middle (the second room's `door` wide).
import { box, circle } from './colliders.js';

export const POCKET_Y = 1200;
export const POCKET_MIN_Y = 900;   // anyone above this is inside a delve
export const DOOR_H = 3.8;         // height of the doorways between rooms
const WALL = 0.5;

export const DELVES = {
  // Chapter 1 of The Melted Invitation: Jack Frost froze the toy machines under Santa's Toy Works.
  workshop: {
    id: 'workshop', name: 'The Icebound Workshop', boss: 'jack', scrap: 1, quest: 'icebound',
    origin: [-104, POCKET_Y, -110],
    // the way in: a frosted door in the east wall of Santa's Toy Works (building-local, the building's open key)
    door: { open: 'workshop', lx: 10.45, lz: 1.05, face: -Math.PI / 2, out: [9.3, 1.05] },
    spawn: [0, 5], spawnYaw: 0,
    rooms: [
      { id: 'stairs', name: 'The Machine Stairs', sub: 'Down under the Toy Works', x0: -5, x1: 5, z0: 0, z1: 9, h: 5.5, cp: [0, 5] },
      { id: 'belts', name: 'The Conveyor Freeze', sub: 'The belts are ice slides now', x0: -7, x1: 7, z0: 9, z1: 38, h: 7, door: 3.2, cp: [0, 11] },
      { id: 'wrap', name: 'The Wrapping Room', sub: 'Thaw the ribbon cannon to get through', x0: -9, x1: 9, z0: 38, z1: 60, h: 7.5, door: 3.2, cp: [0, 40.5] },
      { id: 'boiler', name: 'The Boiler Room', sub: 'Fire up all three boilers', x0: -9, x1: 9, z0: 60, z1: 78, h: 7, door: 3.2, cp: [0, 62.5] },
      { id: 'hall', name: 'The Clockwork Hall', sub: 'Jack Frost is waiting', x0: -15, x1: 15, z0: 78, z1: 108, h: 12, door: 4, cp: [0, 81], tiles: 3 },
    ],
    // ice walls in the doorways: g1 melts when the belt room's imps are frozen, g3 when the boilers are lit;
    // g2 is a heap of frozen ribbon rolls in front of the Wrapping Room's far door that the ribbon cannon blasts
    gates: {
      g1: { kind: 'ice', z: 38, w: 3.2 },
      g2: { kind: 'rolls', x0: -3.3, x1: 3.3, z0: 56.6, z1: 59.6, h: 4.6 },
      g3: { kind: 'ice', z: 78, w: 4 },
    },
    // where the Frost Imps start (one zone per room; they stay near it)
    imps: [
      { room: 'belts', x: 0, z: 25, r: 8, n: 3, gate: 'g1' },
      { room: 'wrap', x: 0, z: 47, r: 6, n: 2 },
      { room: 'boiler', x: 0, z: 69.5, r: 6, n: 3 },
    ],
    // the frozen belts still run: the left one carries you on in, the right one back out (dir: +1 deeper, -1 back)
    conveyors: [{ x: -3.3, z0: 11, z1: 35, w: 2.1, h: 0.45, speed: 4.6, dir: 1 }, { x: 3.3, z0: 11, z1: 35, w: 2.1, h: 0.45, speed: 4.6, dir: -1 }],
    // the staircase you came down, up against the back wall (you can't climb it: "Climb back up" takes you out)
    stair: { x: 0, w: 3.2, d: 2.4 },
    // things to stand on or hide behind: k = kind (the look), w/d/h = size
    props: [
      // belt room: shelves along the walls (imps like to perch up there) and crates between the belts
      { k: 'shelf', x: -6.15, z: 19, w: 1.7, d: 6, h: 1.5 }, { k: 'shelf', x: 6.15, z: 26, w: 1.7, d: 6, h: 1.5 }, { k: 'shelf', x: -6.15, z: 32, w: 1.7, d: 4, h: 1.5 },
      { k: 'crate', x: 0, z: 15.5, w: 1.4, d: 1.4, h: 1.25 }, { k: 'crate', x: 0.5, z: 24.5, w: 1.3, d: 1.3, h: 1.1 }, { k: 'crate', x: -0.4, z: 30.5, w: 1.5, d: 1.2, h: 1.3 },
      // wrapping room: wrapping tables and towers of presents
      { k: 'table', x: -5.6, z: 43.5, w: 3.2, d: 1.5, h: 1.0 }, { k: 'table', x: -5.6, z: 51.5, w: 3.2, d: 1.5, h: 1.0 },
      { k: 'gifts', x: 2.2, z: 45, w: 1.6, d: 1.6, h: 1.7 }, { k: 'gifts', x: -1.8, z: 49.5, w: 1.4, d: 1.4, h: 1.4 },
      // boiler room: coal crates
      { k: 'coal', x: -3.2, z: 72.5, w: 1.5, d: 1.2, h: 1.0 }, { k: 'coal', x: 3.4, z: 71.5, w: 1.3, d: 1.3, h: 1.0 },
    ],
    pillars: [{ x: -6.5, z: 93, r: 1.05 }, { x: 6.5, z: 93, r: 1.05 }],
    cannon: { x: 6.6, z: 50, r: 1.05, h: 1.7, need: 100, perHit: 10 },
    boilers: [{ x: -6.2, z: 66, r: 1.3, h: 3.4 }, { x: 6.2, z: 66, r: 1.3, h: 3.4 }, { x: 0, z: 75.2, r: 1.3, h: 3.4 }],
    // the warm vents in the hall: they warm you up, and keep their floor from freezing into the rink
    vents: [{ x: -10.5, z: 83.5 }, { x: 10.5, z: 83.5 }, { x: -10.5, z: 102.5 }, { x: 10.5, z: 102.5 }],
    ventR: 3.3,
    // the boss: Jack skates round this ellipse in the hall; the lift out appears at `lift` once he's beaten
    arena: { room: 'hall', cx: 0, cz: 93, rx: 10.8, rz: 10.8 },
    lift: [0, 104],
    exits: [{ x: 0, z: 2.9 }],
    lights: [
      { x: 0, y: 4.4, z: 4.5, r: 11, c: [1.0, 0.8, 0.55], k: 1.8 },
      { x: 0, y: 5.6, z: 17, r: 14, c: [1.0, 0.82, 0.6], k: 1.9 }, { x: 0, y: 5.6, z: 30, r: 14, c: [1.0, 0.82, 0.6], k: 1.9 },
      { x: 0, y: 6.0, z: 49, r: 15, c: [1.0, 0.82, 0.6], k: 2.0 },
      { x: -6.2, y: 1.6, z: 67.4, r: 7, c: [1.0, 0.5, 0.18], k: 2.6, fire: true, dyn: 'boiler0' }, { x: 6.2, y: 1.6, z: 67.4, r: 7, c: [1.0, 0.5, 0.18], k: 2.6, fire: true, dyn: 'boiler1' },
      { x: 0, y: 1.6, z: 76.6, r: 7, c: [1.0, 0.5, 0.18], k: 2.6, fire: true, dyn: 'boiler2' }, { x: 0, y: 5.6, z: 66, r: 13, c: [0.75, 0.85, 1.0], k: 1.3 },
      { x: 0, y: 10, z: 93, r: 24, c: [0.8, 0.9, 1.0], k: 2.0 },
      { x: -10.5, y: 1.2, z: 83.5, r: 6, c: [1.0, 0.55, 0.22], k: 1.8, fire: true }, { x: 10.5, y: 1.2, z: 83.5, r: 6, c: [1.0, 0.55, 0.22], k: 1.8, fire: true },
      { x: -10.5, y: 1.2, z: 102.5, r: 6, c: [1.0, 0.55, 0.22], k: 1.8, fire: true }, { x: 10.5, y: 1.2, z: 102.5, r: 6, c: [1.0, 0.55, 0.22], k: 1.8, fire: true },
    ],
  },
};

// local → world
export function dw(D, lx, ly, lz) { return [D.origin[0] + lx, D.origin[1] + ly, D.origin[2] + lz]; }
export function inPocket(y) { return y > POCKET_MIN_Y; }
export function roomOf(D, id) { return D.rooms.find((r) => r.id === id); }

// The delve (and its room) at a world position, or null.
export function delveAt(x, y, z) {
  if (!(y > POCKET_MIN_Y)) return null;
  for (const D of Object.values(DELVES)) {
    const lx = x - D.origin[0], ly = y - D.origin[1], lz = z - D.origin[2];
    if (ly < -3 || ly > 20) continue;
    for (const r of D.rooms) if (lx >= r.x0 - 0.3 && lx <= r.x1 + 0.3 && lz >= r.z0 - 0.3 && lz <= r.z1 + 0.3) return { D, room: r, lx, lz };
  }
  return null;
}

// The rink tiles of a room (a grid of `tiles`-metre squares instead of one floor slab): [x0, z0, x1, z1] each.
export function tileGrid(r) {
  const s = r.tiles, out = [];
  for (let z = r.z0; z < r.z1 - 1e-6; z += s) for (let x = r.x0; x < r.x1 - 1e-6; x += s) out.push([x, z, Math.min(r.x1, x + s), Math.min(r.z1, z + s)]);
  return out;
}

// Every collider of a delve, in world coordinates. Gates come back separately (they come and go), and the rink
// tiles are listed too, so whoever owns the world can freeze and thaw them.
export function delveColliders(D) {
  const col = [], tiles = [], gates = {};
  const [ox, oy, oz] = D.origin;
  const bx = (x0, x1, z0, z1, y0, y1, extra) => { const c = box(ox + (x0 + x1) / 2, oz + (z0 + z1) / 2, x1 - x0, z1 - z0, oy + y0, oy + y1, 0, { delve: D.id, ...extra }); col.push(c); return c; };
  const R = D.rooms;
  R.forEach((r, i) => {
    // the floor (or the rink's tiles), the ceiling, the two side walls
    if (r.tiles) for (const [x0, z0, x1, z1] of tileGrid(r)) { const c = bx(x0, x1, z0, z1, -1, 0, { tile: tiles.length }); tiles.push(c); }
    else bx(r.x0, r.x1, r.z0, r.z1, -1, 0);
    bx(r.x0, r.x1, r.z0, r.z1, r.h - 0.3, r.h + 0.3, { ceiling: 1 });
    bx(r.x0 - WALL, r.x0, r.z0, r.z1, 0, r.h);
    bx(r.x1, r.x1 + WALL, r.z0, r.z1, 0, r.h);
    // the wall at its start: solid for the first room, a doorway into it otherwise
    if (i === 0) bx(r.x0 - WALL, r.x1 + WALL, r.z0 - WALL, r.z0, 0, r.h);
    else {
      const p = R[i - 1], X0 = Math.min(p.x0, r.x0) - WALL, X1 = Math.max(p.x1, r.x1) + WALL, H = Math.max(p.h, r.h), hw = r.door / 2, z = r.z0;
      bx(X0, -hw, z - WALL / 2, z + WALL / 2, 0, H); bx(hw, X1, z - WALL / 2, z + WALL / 2, 0, H);
      bx(-hw, hw, z - WALL / 2, z + WALL / 2, DOOR_H, H);
    }
    if (i === R.length - 1) bx(r.x0 - WALL, r.x1 + WALL, r.z1, r.z1 + WALL, 0, r.h);
  });
  for (const c of D.conveyors || []) col.push(box(ox + c.x, oz + (c.z0 + c.z1) / 2, c.w, c.z1 - c.z0, oy - 1, oy + c.h, c.dir < 0 ? Math.PI : 0, { delve: D.id, conveyor: c.speed }));
  if (D.stair) { const s = D.stair; bx(s.x - s.w / 2, s.x + s.w / 2, R[0].z0, R[0].z0 + s.d, -1, R[0].h); }
  for (const p of D.props || []) bx(p.x - p.w / 2, p.x + p.w / 2, p.z - p.d / 2, p.z + p.d / 2, -1, p.h);
  for (const p of D.pillars || []) col.push(circle(ox + p.x, oz + p.z, p.r, oy - 1, oy + roomAt(D, p.z).h, { delve: D.id }));
  if (D.cannon) { const c = D.cannon; col.push(circle(ox + c.x, oz + c.z, c.r, oy - 1, oy + c.h, { delve: D.id, dtarget: 'cannon' })); }
  for (const [i, b] of (D.boilers || []).entries()) col.push(circle(ox + b.x, oz + b.z, b.r, oy - 1, oy + b.h, { delve: D.id, boiler: i }));
  for (const [id, g] of Object.entries(D.gates || {})) {
    const extra = { delve: D.id, gate: id };
    if (g.kind === 'ice') gates[id] = box(ox, oz + g.z, g.w + 0.2, WALL + 0.3, oy - 0.5, oy + DOOR_H + 0.05, 0, extra);
    else gates[id] = box(ox + (g.x0 + g.x1) / 2, oz + (g.z0 + g.z1) / 2, g.x1 - g.x0, g.z1 - g.z0, oy - 0.5, oy + g.h, 0, extra);
    gates[id].id = 'dg_' + D.id + '_' + id; // a stable id: both the Room's world and yours add and remove it by name
  }
  return { col, tiles, gates };
}
// The rink tiles belong to one world each (a Room's, or yours): the layout is shared by every Room on a server,
// so each world swaps the layout's tile colliders for its own copies before freezing any. Returns world.delveTiles.
export function ownDelveTiles(world, L) {
  if (world.delveTiles) return world.delveTiles;
  const out = {};
  for (const [id, d] of Object.entries(L.delves || {})) {
    out[id] = d.tiles.map((c) => { world.remove(c); const k = { ...c, ice: false }; world.insert(k); return k; });
  }
  return (world.delveTiles = out);
}

// How far into a delve someone may be, given which gates are open (the Room's movement check: no walking
// through ice). Returns the deepest local z allowed.
export function deepestZ(D, open) {
  for (const [id, g] of Object.entries(D.gates || {})) if (!open[id]) return (g.kind === 'ice' ? g.z : g.z1 + 0.4) - 0.2;
  return Infinity;
}

function roomAt(D, lz) { return D.rooms.find((r) => lz >= r.z0 && lz <= r.z1) || D.rooms[0]; }

// The rooms as interiors (Game.interiorAt, the "you found it" names, no snow, the camera's ceiling).
export function delveInteriors(D) {
  return D.rooms.map((r) => ({ id: 'dv_' + D.id + '_' + r.id, kind: 'delve', delve: D.id, room: r.id, name: r.name, sub: r.sub, x: D.origin[0] + (r.x0 + r.x1) / 2, z: D.origin[2] + (r.z0 + r.z1) / 2, y: D.origin[1], rot: 0, hw: (r.x1 - r.x0) / 2, hd: (r.z1 - r.z0) / 2, h: r.h - 0.15 }));
// (h: so the camera's ceiling, h - 0.15, is the underside of the ceiling slab, which hangs 0.3 below r.h)
}
