// Buildings you can walk into (v0.15). One description per interior, shared by the colliders (layout.js), the
// visuals (client props.js), the lights (client lights.js) and the "you found it" zones, so what you bump into
// is exactly what you see.
//
// Local coordinates: origin at the building's centre on the ground, +z out through the front door, x across,
// y up from the ground (the floor is at `floor`). Items: k = kind (the visual), x/z = centre, w/d = footprint,
// h = height, rot = local yaw (0: the item's front faces +z, towards the door), solid = gets a collider
// (default true), r = radius for round things. Width runs along the item's own x, depth along its z.
// backWindow: false when furniture covers the back window from inside (no indoor pane there).

import { HOME_SPOTS } from '../content/home.js';

export const OPEN = {
  // the family's own cabin (v0.28), on the road to the Toy Works. Its furniture is chosen by the family: the spots
  // here only say where it stands (client HomeView.js draws it)
  cabin: {
    name: 'The Family Cabin', sub: 'Yours to fill',
    door: 1.5, doorH: 2.4, floor: 0.35, t: 0.3, backWindow: false, swing: true,
    inside: '#f0dcb8', trim: '#8a4b2a', floorCol: '#b07f52', ceiling: '#83583a',
    items: [
      { k: 'fireplace', x: 0, z: -3.55, w: 2.2, d: 0.7, h: 1.5 },
      { k: 'trophies', x: 4.65, z: -0.6, w: 1.7, d: 0.45, h: 1.9, rot: -Math.PI / 2 },
      ...HOME_SPOTS.map((s) => ({ k: 'spot', ...s, solid: !!s.h })),
    ],
    lights: [{ x: 0, y: 0.95, z: -3.0, r: 8.5, c: [1.0, 0.55, 0.22], k: 2.8, fire: true }, { x: 0, y: 2.6, z: 1.0, r: 9, c: [1.0, 0.82, 0.56], k: 1.7 }],
    chest: { x: -4.3, z: 3.35, rot: Math.PI / 2 },
  },

  // the red cottage facing the Great Tree, south-east of it
  home: {
    name: 'Holly Cottage', sub: 'A cosy fireside and a stocking full of surprises',
    door: 1.1, doorH: 2.15, floor: 0.35, t: 0.25, backWindow: false, swing: true,
    inside: '#e9d6b8', trim: '#8a5a3a', floorCol: '#a8754a', ceiling: '#7a5238',
    items: [
      { k: 'fireplace', x: 0, z: -2.05, w: 1.9, d: 0.6, h: 1.45 },
      { k: 'rug', x: 0, z: -0.55, r: 1.15, solid: false },
      { k: 'armchair', x: -1.15, z: -0.6, w: 0.9, d: 0.85, h: 1.0, rot: Math.PI + 0.35, col: '#b23a48' },
      { k: 'armchair', x: 1.15, z: -0.6, w: 0.9, d: 0.85, h: 1.0, rot: Math.PI - 0.35, col: '#3f7d5a' },
      { k: 'sidetable', x: 0, z: 0.05, r: 0.38, h: 0.55 },
      { k: 'bookshelf', x: -2.5, z: 1.4, w: 1.6, d: 0.4, h: 2.1, rot: Math.PI / 2 },
      { k: 'minitree', x: 2.2, z: -1.8, r: 0.55, h: 1.9 },
      { k: 'bed', x: 2.15, z: 1.2, w: 2.0, d: 1.1, h: 0.55, rot: -Math.PI / 2 },
      { k: 'lamp', x: 0, z: 0, y: 2.45, solid: false },
      { k: 'pictures', solid: false },
    ],
    lights: [{ x: 0, y: 0.95, z: -1.7, r: 6.5, c: [1.0, 0.55, 0.22], k: 2.6, fire: true }, { x: 0, y: 2.3, z: 0.4, r: 6, c: [1.0, 0.78, 0.5], k: 1.3 }],
    chest: { x: -2.05, z: -1.85, rot: Math.PI / 2 },
  },
  // the toy shop with the train on its sign, east of the tree
  shop: {
    name: "Tinker's Toy Shop", sub: 'Every toy in the Kingdom started on these shelves',
    door: 1.3, doorH: 2.3, floor: 0.35, t: 0.25, backWindow: false, swing: true,
    inside: '#f1dfc0', trim: '#7a3b2c', floorCol: '#9c6a44', ceiling: '#6e4a33',
    items: [
      { k: 'counter', x: 0.8, z: -1.0, w: 4.2, d: 0.7, h: 1.05 },
      { k: 'toyshelf', x: -0.6, z: -2.6, w: 6.2, d: 0.45, h: 2.6 },
      { k: 'toyshelf', x: -3.76, z: 1.75, w: 2.1, d: 0.45, h: 2.2, rot: Math.PI / 2 },
      { k: 'display', x: -1.5, z: 1.25, w: 1.6, d: 1.0, h: 0.8 },
      { k: 'rockinghorse', x: 2.6, z: 1.5, w: 0.5, d: 1.2, h: 1.1, rot: -0.5 },
      { k: 'stove', x: 3.4, z: -2.3, r: 0.45, h: 1.4 },
      { k: 'lamp', x: -1.6, z: 0, y: 2.85, solid: false },
      { k: 'lamp', x: 1.8, z: 0, y: 2.85, solid: false },
    ],
    lights: [{ x: 3.4, y: 0.8, z: -1.8, r: 5.5, c: [1.0, 0.5, 0.2], k: 2.2, fire: true }, { x: -1.6, y: 2.7, z: 0.2, r: 6.5, c: [1.0, 0.8, 0.55], k: 1.4 }, { x: 1.8, y: 2.7, z: 0.2, r: 6.5, c: [1.0, 0.8, 0.55], k: 1.4 }],
    chest: { x: 0.2, z: -1.85, rot: 0 },
  },
  // Santa's Toy Works: the big red hall at the end of the south road
  workshop: {
    name: "Santa's Toy Works", sub: 'Where the elves build every toy for the big night',
    door: 4.0, doorH: 3.9, floor: 0.4, t: 0.35,
    inside: '#c9a77a', trim: '#6b3a26', floorCol: '#9a6b45', ceiling: '#5e3d2a',
    items: [
      { k: 'workbench', x: -6.4, z: 0.4, w: 4.0, d: 1.2, h: 0.95 },
      { k: 'workbench', x: 6.4, z: 0.4, w: 4.0, d: 1.2, h: 0.95 },
      { k: 'toyshelf', x: -6.0, z: -3.3, w: 8.0, d: 0.6, h: 3.6 },
      { k: 'toyshelf', x: 6.0, z: -3.3, w: 8.0, d: 0.6, h: 3.6 },
      { k: 'santadesk', x: 0, z: -2.45, w: 2.6, d: 1.1, h: 0.95 },
      { k: 'sacks', x: -2.4, z: -2.7, r: 0.8, h: 1.1 },
      { k: 'traintrack', x: 0, z: 1.3, w: 5.2, d: 2.4, solid: false },
      { k: 'minitree', x: -9.6, z: 2.7, r: 0.8, h: 3.0 },
      { k: 'lamp', x: -7, z: 0.2, y: 4.8, solid: false }, { k: 'lamp', x: -2.5, z: 0.2, y: 4.8, solid: false },
      { k: 'lamp', x: 2.5, z: 0.2, y: 4.8, solid: false }, { k: 'lamp', x: 7, z: 0.2, y: 4.8, solid: false },
      // the two big doors stand open out into the yard (drawn with the building; listed here for their colliders)
      { k: 'doorleaf', x: -2.1, z: 5.05, w: 0.16, d: 2.05, h: 3.85 }, { k: 'doorleaf', x: 2.1, z: 5.05, w: 0.16, d: 2.05, h: 3.85 },
    ],
    lights: [{ x: -5, y: 4.5, z: 0.2, r: 9, c: [1.0, 0.82, 0.58], k: 1.6 }, { x: 5, y: 4.5, z: 0.2, r: 9, c: [1.0, 0.82, 0.58], k: 1.6 }, { x: 0, y: 2.2, z: -2.2, r: 5, c: [1.0, 0.7, 0.4], k: 1.2 }],
    chest: { x: 9.5, z: -2.5, rot: -Math.PI / 2 },
  },
};

// local (x, z) of building p → world (x, z). Local +X maps to (cos rot, -sin rot), +Z to (sin rot, cos rot).
export function toWorld(p, lx, lz) {
  const r = p.rot || 0, c = Math.cos(r), s = Math.sin(r);
  return [p.x + lx * c + lz * s, p.z - lx * s + lz * c];
}
