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
// A room's floor is at `y` (0 if not given) unless it lists `floors` (flat pieces and ramps: a climb, a pit);
// `lo` is its lowest floor (walls reach down to it), and its doorway starts at its `y`. Ledges, launch pads
// and ice walkways are colliders too (v0.24, Thunderpaw's Hollow).
import { box, circle, ramp } from './colliders.js';
import { GRAVITY } from '../constants.js';
import { PALACE } from './palace.js';

export const POCKET_Y = 1200;
export const POCKET_MIN_Y = 900;   // anyone above this is inside a delve
export const DOOR_H = 3.8;         // height of the doorways between rooms
const WALL = 0.5;
export const SEAL = { r: 1.1, h: 2.2, speed: 15 }; // Bop Seals: how big (generous: small thumbs), and how fast a bopped snowball goes
export const BELL_R = 0.75;

export const DELVES = {
  // Chapter 1 of The Melted Invitation: Jack Frost froze the toy machines under Santa's Toy Works.
  workshop: {
    id: 'workshop', name: 'The Icebound Workshop', boss: 'jack', scrap: 1, quest: 'icebound',
    origin: [-104, POCKET_Y, -110],
    // which gate the boss waits behind, which gates the cannon and the boilers open, and the words on the prompts
    bossGate: 'g3', cannonGate: 'g2', boilerGate: 'g3',
    text: {
      enter: 'Go down to the machine floor', locked: 'Try the frosted door', shut: 'The door is frozen shut. Tinsel might know why...',
      exit: 'Climb back up to the Toy Works', lift: 'Ride the lift up', escaped: ['Jack Frost escaped!', 'He dropped something... and the lift is working again'],
    },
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
      { room: 'wrap', x: 0, z: 47, r: 6, n: 2, knights: 1 },
      { room: 'boiler', x: 0, z: 69.5, r: 6, n: 3, knights: 1 },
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

  // Chapter 2 (v0.24): Thunderpaw's Hollow. Jack froze the Steamspring, the hot spring that keeps the mountain's
  // snow soft; Thunderpaw, the oldest yeti in the North, is cold, cranky and stomping, and his stomping sets off the
  // avalanches on Big Bjorn's lumber camp. A climb through steam caves: a gorge Bjorn bridges with a pine once the
  // Frost Imps are frozen, a slope where Cliff Kickers kick snowslides down, a shaft of springboards and an ice
  // walkway, and the Steamspring itself.
  hollow: {
    id: 'hollow', name: "Thunderpaw's Hollow", boss: 'thunderpaw', scrap: 2, quest: 'footprints', style: 'cave',
    origin: [60, POCKET_Y, -110],
    bossGate: null,
    // the way in: a cave mouth up the mountain from the lumber camp (world x, z; it faces +z, down the hill)
    door: { kind: 'cave', x: 48.5, z: -100.6, face: 0, out: [48.5, -97.6] },
    text: {
      enter: 'Follow the footprints into the cave', locked: 'Peek into the cave', shut: 'Brrr. Something very big lives in there. Big Bjorn at the lumber camp might know what.',
      exit: 'Climb back out of the cave', lift: 'Slide down the ice chute', escaped: ['The Steamspring is flowing again!', 'Thunderpaw is happy... and something floated up in the water'],
    },
    spawn: [0, 3.5], spawnYaw: 0,
    rooms: [
      { id: 'mouth', name: 'The Steam Caves', sub: 'Warm air from somewhere deep inside', x0: -6, x1: 6, z0: 0, z1: 14, h: 7, cp: [0, 4] },
      { id: 'gorge', name: 'Timber Gorge', sub: 'Mind the gap!', x0: -8, x1: 8, z0: 14, z1: 38, h: 12, lo: -2.5, door: 3.4, cp: [2, 17],
        // the near side, the pit (soft snow, with a snowy slope up out of it on the right), the far ledge
        floors: [{ z0: 14, z1: 22, y: 0 }, { z0: 22, z1: 28.5, y: -2.5 }, { z0: 28.5, z1: 38, y: 1.4 }, { x0: 4.6, x1: 8, z0: 22, z1: 28.5, ramp: [0, -2.5] }] },
      { id: 'slopes', name: 'Kicker Slopes', sub: 'Watch out for the Cliff Kickers', x0: -7, x1: 7, z0: 38, z1: 62, y: 1.4, h: 13, door: 3.4, cp: [0, 40],
        floors: [{ z0: 38, z1: 41, y: 1.4 }, { z0: 41, z1: 58, ramp: [1.4, 7.4] }, { z0: 58, z1: 62, y: 7.4 }] },
      { id: 'shaft', name: 'Springboard Shaft', sub: 'Boing your way up', x0: -8, x1: 8, z0: 62, z1: 82, y: 7.4, h: 17, door: 3.4, cp: [0, 64.5] },
      { id: 'spring', name: 'The Steamspring', sub: "Thunderpaw's hot spring, frozen solid", x0: -15, x1: 15, z0: 82, z1: 112, y: 15.4, h: 18, door: 4, cp: [0, 84.5] },
    ],
    // the log bridge: until the gorge's Frost Imps are frozen, a frozen pine stands at the near edge (and the gap
    // is closed off); then Bjorn fells it across the gap (a sloping log from near to far)
    gates: {
      g1: { kind: 'bridge', z: 28.5, y: 1.4, x0: -3.6, x1: -1.4, near: 21.6, nearY: 0, tree: [-2.5, 21.0] },
    },
    imps: [{ room: 'gorge', x: 0, z: 33.2, y: 1.4, r: 3.6, n: 3, gate: 'g1' }],
    // rock shelves (tops at y): the goats' perches on the slope, the shaft's two ledges and its back ledge
    ledges: [
      { x0: -7, x1: -5.2, z0: 54, z1: 58, y: 10.4 }, { x0: 5.2, x1: 7, z0: 49, z1: 53, y: 9.0 },
      { x0: 2.4, x1: 8, z0: 67.5, z1: 73.5, y: 11.4 }, { x0: -8, x1: -2.6, z0: 64.5, z1: 71.5, y: 15.4 }, { x0: -8, x1: 8, z0: 78, z1: 82, y: 15.4 },
    ],
    // a walkway of slippery ice from the high ledge to the back ledge
    walks: [{ x0: -6.6, x1: -4.6, z0: 71.5, z1: 78, y: 15.4, ice: true }],
    // Bjorn's springboards: land on one and it throws you up onto the next ledge (y: the board's base)
    pads: [{ x: 5.0, z: 65.0, y: 7.4, to: [5.2, 70.6, 11.4], t: 0.95 }, { x: 3.6, z: 72.0, y: 11.4, to: [-5.4, 67.6, 15.4], t: 1.1 }],
    // Cliff Kickers on their perches: each kicks a snowslide down its lane every few seconds
    goats: [{ x: -5.65, z: 56, y: 10.4, lane: -3.2, every: 3.0, phase: 0 }, { x: 5.65, z: 51, y: 9.0, lane: 2.4, every: 3.0, phase: 1.5 }],
    slides: { speed: 7, r: 0.9, z1: 38.6, scare: 12 },
    // the boss: Thunderpaw at the back of the cavern, the frozen pool in the middle, three steam vents with ice plugs
    arena: { room: 'spring', cx: 0, cz: 97, rx: 13, rz: 13 },
    paw: [0, 107.5],
    pool: { x: 0, z: 99, r: 4.6 },
    plugs: [{ x: 0, z: 88.5 }, { x: -10.5, z: 99 }, { x: 10.5, z: 99 }],
    ventR: 2.6,
    lift: [12, 108.6],
    exits: [{ x: 0, z: 1.3 }],
    lights: [
      { x: 0, y: 4.2, z: 6.5, r: 12, c: [1.0, 0.78, 0.5], k: 1.7 },
      { x: -4, y: 7, z: 20, r: 14, c: [0.85, 0.92, 1.0], k: 1.6 }, { x: 2, y: 8, z: 33, r: 14, c: [1.0, 0.82, 0.58], k: 1.6 },
      { x: 0, y: 8.5, z: 44, r: 14, c: [0.9, 0.95, 1.0], k: 1.6 }, { x: 0, y: 12, z: 56, r: 13, c: [1.0, 0.85, 0.62], k: 1.6 },
      { x: 2, y: 13, z: 67, r: 15, c: [1.0, 0.8, 0.55], k: 1.7 }, { x: -3, y: 19.5, z: 76, r: 14, c: [0.8, 0.9, 1.0], k: 1.6 },
      { x: 0, y: 25, z: 97, r: 26, c: [0.92, 0.94, 1.0], k: 2.2 },
      { x: 0, y: 16.6, z: 99, r: 9, c: [0.55, 0.85, 1.0], k: 1.2, dyn: 'pool' },
      { x: 0, y: 16.6, z: 88.5, r: 6, c: [1.0, 0.62, 0.3], k: 1.8, fire: true, dyn: 'plug0' },
      { x: -10.5, y: 16.6, z: 99, r: 6, c: [1.0, 0.62, 0.3], k: 1.8, fire: true, dyn: 'plug1' },
      { x: 10.5, y: 16.6, z: 99, r: 6, c: [1.0, 0.62, 0.3], k: 1.8, fire: true, dyn: 'plug2' },
    ],
  },
  // Chapter 3 (v0.31): the Frostwatch lighthouse. Jack froze its lamp, and told a very gullible seagull that it was the
  // biggest frozen fish in the North, his to guard. Up from the boathouse cellar (Bop Seals knock your snowballs on
  // to bells you can't see), round the spiral stairs (Frost Imps shove Grumbleton's barrels of confiscated
  // snowballs down at you), through the keeper's den (light the stove and the last ice wall melts) and out on top.
  lighthouse: {
    id: 'lighthouse', name: 'The Lighthouse Climb', boss: 'gull', scrap: 3, quest: 'beacon', needStep: 1, style: 'tower',
    origin: [112, POCKET_Y, -110],
    bossGate: 'g3', boilerGate: 'g3', bellGate: 'g1',
    // the way in: Grumbleton's ice boat, hanging at the railing of Frostwatch Overlook (world x, z; you face the sea)
    door: { kind: 'boat', x: 22.9, z: 147.6, face: Math.PI, out: [22.9, 146.3] },
    text: {
      enter: 'Take the ice boat to the lighthouse', locked: 'Look at the ice boat', shut: 'It\'s Captain Grumbleton\'s ice boat. He\'s not letting anyone borrow it... yet.',
      exit: 'Row back to the Overlook', lift: 'Ride the basket down', escaped: ['The lighthouse shines again!', 'But the foghorn is gone... and there are penguin tracks everywhere'],
      boiler: 'Light the stove', lit: 'Lit the stove!',
    },
    spawn: [0, 3.5], spawnYaw: 0,
    rooms: [
      { id: 'cellar', name: 'The Boathouse Cellar', sub: 'The Bop Seals have moved in', x0: -11, x1: 11, z0: 0, z1: 28, h: 7, cp: [0, 4] },
      { id: 'stair', name: 'The Frozen Spiral', sub: 'Mind the runaway barrels!', x0: -8, x1: 8, z0: 28, z1: 44, h: 16, door: 3.4, cp: [0, 31.5] },
      { id: 'den', name: "The Keeper's Den", sub: 'Somebody has been knitting...', x0: -7, x1: 7, z0: 44, z1: 56, y: 10.4, h: 6, door: 3, cp: [0, 46] },
      { id: 'steps', name: 'The Last Steps', sub: 'You can hear flapping', x0: -2.2, x1: 2.2, z0: 56, z1: 65, y: 10.4, h: 9.2, door: 3, cp: [0, 57],
        floors: [{ z0: 56, z1: 57.5, y: 10.4 }, { z0: 57.5, z1: 64, ramp: [10.4, 15.4] }, { z0: 64, z1: 65, y: 15.4 }] },
      // open to the sky: a round deck (deck: its middle and radius) with a railing, and a walkway from the stairs
      { id: 'gallery', name: 'The Lamp Gallery', sub: 'The top of the lighthouse', x0: -17, x1: 17, z0: 65, z1: 99, y: 15.4, h: 24, door: 3, cp: [0, 67.6], open: true, deck: { x: 0, z: 82, r: 14.2, gap: 1.9 } },
    ],
    gates: {
      g1: { kind: 'ice', z: 28, w: 3.4 },
      g2: { kind: 'ice', z: 44, y: 10.4, w: 3 },
      g3: { kind: 'ice', z: 56, y: 10.4, w: 3 },
    },
    // the spiral: flights of stairs round the walls (dir: which way they climb) with landings between
    flights: [
      { x0: -5, x1: 5, z0: 41, z1: 44, dir: 'x-', y: [0, 2.6] }, { x0: -8, x1: -5, z0: 31, z1: 41, dir: 'z-', y: [2.6, 5.2] },
      { x0: -5, x1: 5, z0: 28, z1: 31, dir: 'x+', y: [5.2, 7.8] }, { x0: 5, x1: 8, z0: 31, z1: 41, dir: 'z+', y: [7.8, 10.4] },
    ],
    landings: [
      { x0: -8, x1: -5, z0: 41, z1: 44, y: 2.6 }, { x0: -8, x1: -5, z0: 28, z1: 31, y: 5.2 }, { x0: 5, x1: 8, z0: 28, z1: 31, y: 7.8 },
      { x0: -3.2, x1: 8, z0: 41, z1: 44, y: 10.4 },
    ],
    // railings and rope: they stop people (never snowballs, never the camera)
    fences: [
      { x0: -5.9, x1: -5.5, z0: 2, z1: 28, y0: 0, y1: 5 }, { x0: 5.5, x1: 5.9, z0: 2, z1: 28, y0: 0, y1: 5 }, // the cellar's water
      { x0: -11, x1: -5.5, z0: 1.8, z1: 2.2, y0: 0, y1: 5 }, { x0: 5.5, x1: 11, z0: 1.8, z1: 2.2, y0: 0, y1: 5 },
      { x0: -5, x1: 5, z0: 40.7, z1: 41, y0: 0, y1: 5.4 }, { x0: -5, x1: -4.7, z0: 31, z1: 41, y0: 2.7, y1: 8 }, // the spiral's inner edge
      { x0: -5, x1: 5, z0: 31, z1: 31.3, y0: 5.4, y1: 10.8 }, { x0: 4.7, x1: 5, z0: 31, z1: 41, y0: 8, y1: 13.2 },
      { x0: -3.5, x1: 5, z0: 40.7, z1: 41, y0: 10.5, y1: 13.6 }, { x0: -3.5, x1: -3.2, z0: 41, z1: 44, y0: 10.5, y1: 13.6 },
    ],
    // stone screens in the cellar's water: what's behind them you can't hit from the walkway
    screens: [{ x0: -6.7, x1: -6.2, z0: 4, z1: 13.4, h: 5 }, { x0: -7.8, x1: -6.7, z0: 13, z1: 13.4, h: 5 }, { x0: 6.2, x1: 6.7, z0: 14, z1: 28, h: 5 }, { x0: 6.7, x1: 7.9, z0: 14, z1: 14.4, h: 5 }],
    // Bop Seals: a snowball that hits one is bopped on to `to` (local x, y, z). Ship's bells: ring all three
    seals: [{ x: -8.4, z: 17.5, to: [-8.6, 2.7, 8] }, { x: 8.5, z: 9.6, to: [8.8, 1.2, 21.4] }, { x: 8.8, z: 21.4, to: [7.6, 3.3, 16] }],
    bells: [{ x: 0, y: 5.2, z: 27.0 }, { x: -8.6, y: 2.7, z: 8 }, { x: 7.6, y: 3.3, z: 16 }],
    imps: [
      { room: 'stair', x: 0, z: 36.5, y: 0, r: 3.4, n: 2 },
      { room: 'stair', x: 2.4, z: 42.5, y: 10.4, r: 1.8, n: 3, knights: 1, gate: 'g2' },
    ],
    // barrels of confiscated snowballs, shoved down the spiral by the imps at the top (until they're beaten)
    barrels: {
      room: 'stair', every: 4.6, speed: 5, r: 0.55, zone: 1,
      path: [[2, 10.4, 42.5], [6.5, 10.4, 42.5], [6.5, 10.4, 41], [6.5, 7.8, 31], [6.5, 7.8, 29.5], [5, 7.8, 29.5], [-5, 5.2, 29.5], [-6.5, 5.2, 29.5], [-6.5, 5.2, 31], [-6.5, 2.6, 41], [-6.5, 2.6, 42.5], [-5, 2.6, 42.5], [5, 0, 42.5], [6.6, 0, 42.4], [6.6, 0, 37]],
    },
    boilers: [{ x: -5.4, z: 52.6, y: 10.4, r: 0.85, h: 2.2, warm: 3.4 }],
    props: [
      { k: 'chair', x: -4.6, z: 48.6, y: 10.4, w: 1.5, d: 1.4, h: 1.0 }, { k: 'yarn', x: 5.4, z: 47.2, y: 10.4, w: 2.2, d: 1.1, h: 0.9 },
      { k: 'bed', x: 5.5, z: 53.2, y: 10.4, w: 2.4, d: 3.6, h: 0.75 },
    ],
    arena: { room: 'gallery', cx: 0, cz: 82, rx: 14, rz: 14 },
    lamp: { x: 0, z: 82, r: 2.35, h: 5.4 },
    lift: [10.2, 74.4],
    exits: [{ x: 0, z: 1.4 }],
    lights: [
      { x: 0, y: 4.6, z: 6, r: 15, c: [1.0, 0.78, 0.48], k: 2.9 }, { x: 0, y: 4.6, z: 14, r: 14, c: [1.0, 0.78, 0.48], k: 2.6 }, { x: 0, y: 4.6, z: 22, r: 15, c: [1.0, 0.78, 0.48], k: 2.9 },
      { x: -7.6, y: 3.0, z: 16, r: 8, c: [0.95, 0.92, 0.85], k: 1.9 }, { x: 7.6, y: 3.0, z: 9.4, r: 8, c: [0.95, 0.92, 0.85], k: 1.9 },
      { x: 0, y: 4.0, z: 36, r: 14, c: [1.0, 0.8, 0.52], k: 2.6 }, { x: 0, y: 11.5, z: 36, r: 14, c: [1.0, 0.82, 0.58], k: 2.4 },
      { x: 0, y: 14.6, z: 49, r: 12, c: [1.0, 0.78, 0.5], k: 1.6 }, { x: -5.0, y: 11.4, z: 51.4, r: 7, c: [1.0, 0.52, 0.2], k: 2.4, fire: true, dyn: 'boiler0' },
      { x: 0, y: 17.6, z: 61, r: 9, c: [0.8, 0.9, 1.0], k: 1.5 },
      { x: 0, y: 19.2, z: 82, r: 24, c: [1.0, 0.86, 0.55], k: 2.4, dyn: 'lamp' },
      { x: -10, y: 17.6, z: 72.4, r: 9, c: [1.0, 0.75, 0.42], k: 1.5 }, { x: 10, y: 17.6, z: 91.6, r: 9, c: [1.0, 0.75, 0.42], k: 1.5 },
      { x: -10, y: 17.6, z: 91.6, r: 9, c: [1.0, 0.75, 0.42], k: 1.5 }, { x: 10, y: 17.6, z: 72.4, r: 9, c: [1.0, 0.75, 0.42], k: 1.5 },
    ],
  },
  // Chapter 5 (v0.34), the end of the story: see palace.js
  palace: { ...PALACE, origin: [-22, POCKET_Y, -110] },
};

// local → world
export function dw(D, lx, ly, lz) { return [D.origin[0] + lx, D.origin[1] + ly, D.origin[2] + lz]; }
export function inPocket(y) { return y > POCKET_MIN_Y; }
export function roomOf(D, id) { return D.rooms.find((r) => r.id === id); }

// a room's floor height (its main floor), and the lowest it goes (pits)
export const roomY = (r) => r.y || 0;
export const roomLo = (r) => (r.lo !== undefined ? r.lo : roomY(r));
export const roomTop = (r) => roomY(r) + r.h;
// the floor's height at a local spot of a room (its floors and ramps; the highest one there), for things placed
// on it (imps, slides, the boss, effects)
export function floorAt(r, lx, lz) {
  if (!r.floors) return roomY(r);
  let best = -Infinity;
  for (const f of r.floors) {
    const x0 = f.x0 ?? r.x0, x1 = f.x1 ?? r.x1;
    if (lx < x0 - 1e-6 || lx > x1 + 1e-6 || lz < f.z0 - 1e-6 || lz > f.z1 + 1e-6) continue;
    const y = f.ramp ? f.ramp[0] + (f.ramp[1] - f.ramp[0]) * Math.min(1, Math.max(0, (lz - f.z0) / (f.z1 - f.z0))) : f.y;
    if (y > best) best = y;
  }
  return best === -Infinity ? roomY(r) : best;
}
// the launch speed for a springboard: up and across so the flight lands on its target spot in t seconds
export function padLaunch(D, P) {
  const [ox, oy, oz] = D.origin, dh = P.to[2] - (P.y + 0.25);
  return { up: (dh + (GRAVITY * P.t * P.t) / 2) / P.t, tx: ox + P.to[0], tz: oz + P.to[1], t: P.t };
}

// The delve (and its room) at a world position, or null.
export function delveAt(x, y, z) {
  if (!(y > POCKET_MIN_Y)) return null;
  for (const D of Object.values(DELVES)) {
    const lx = x - D.origin[0], ly = y - D.origin[1], lz = z - D.origin[2];
    for (const r of D.rooms) {
      if (ly < roomLo(r) - 3 || ly > roomTop(r) + 1) continue;
      if (lx >= r.x0 - 0.3 && lx <= r.x1 + 0.3 && lz >= r.z0 - 0.3 && lz <= r.z1 + 0.3) return { D, room: r, lx, ly, lz };
    }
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
// tiles are listed too, so whoever owns the world can freeze and thaw them. A bridge gate has its blockers (the
// standing tree: `extra`) and its deck (the fallen log, only there once it's open: `decks`).
export function delveColliders(D) {
  const col = [], tiles = [], gates = {}, extra = {}, decks = {};
  const [ox, oy, oz] = D.origin;
  const bx = (x0, x1, z0, z1, y0, y1, more) => { const c = box(ox + (x0 + x1) / 2, oz + (z0 + z1) / 2, x1 - x0, z1 - z0, oy + y0, oy + y1, 0, { delve: D.id, ...more }); col.push(c); return c; };
  const rp = (x0, x1, z0, z1, ya, yb, more) => ramp(ox + (x0 + x1) / 2, oz + (z0 + z1) / 2, x1 - x0, z1 - z0, oy + Math.min(ya, yb) - 1.5, oy + ya, oy + yb, 0, { delve: D.id, ...more });
  const R = D.rooms;
  R.forEach((r, i) => {
    const y = roomY(r), lo = roomLo(r), top = roomTop(r);
    // the floor (or the rink's tiles, or its pieces and ramps), the ceiling, the two side walls
    if (r.tiles) for (const [x0, z0, x1, z1] of tileGrid(r)) { const c = bx(x0, x1, z0, z1, y - 1, y, { tile: tiles.length }); tiles.push(c); }
    else if (r.floors) for (const f of r.floors) {
      const x0 = f.x0 ?? r.x0, x1 = f.x1 ?? r.x1;
      if (f.ramp) col.push(rp(x0, x1, f.z0, f.z1, f.ramp[0], f.ramp[1]));
      else bx(x0, x1, f.z0, f.z1, lo - 1, f.y);
    }
    else if (r.deck) {
      // a round deck under the open sky: its boards, the walkway onto it, and a railing round the edge that only
      // stops people (gap: half the way in)
      const d = r.deck, n = 24, a0 = Math.asin(d.gap / d.r);
      col.push(circle(ox + d.x, oz + d.z, d.r + 0.2, oy + y - 1, oy + y, { delve: D.id }));
      bx(-d.gap, d.gap, r.z0, d.z - d.r * 0.8, y - 1, y);
      for (let k = 0; k < n; k++) {
        const w = (Math.PI * 2 - a0 * 2) / n, a = Math.PI + a0 + (k + 0.5) * w; // (from one side of the way in round to the other)
        col.push(box(ox + d.x + Math.sin(a) * d.r, oz + d.z + Math.cos(a) * d.r, 2 * d.r * Math.tan(w / 2) + 0.1, 0.3, oy + y, oy + y + 8, a, { delve: D.id, soft: 1 }));
      }
      for (const s of [-1, 1]) bx(s < 0 ? -d.gap - 0.3 : d.gap, s < 0 ? -d.gap : d.gap + 0.3, r.z0, d.z - Math.cos(a0) * d.r + 0.2, y, y + 8, { soft: 1 });
    }
    else bx(r.x0, r.x1, r.z0, r.z1, y - 1, y, r.slippy ? { ice: true } : null);
    if (!r.open) {
      bx(r.x0, r.x1, r.z0, r.z1, top - 0.3, top + 0.3, { ceiling: 1 });
      bx(r.x0 - WALL, r.x0, r.z0, r.z1, lo, top);
      bx(r.x1, r.x1 + WALL, r.z0, r.z1, lo, top);
    }
    // the wall at its start: solid for the first room, a doorway into it otherwise (starting at this room's floor)
    if (i === 0) { if (!r.open) bx(r.x0 - WALL, r.x1 + WALL, r.z0 - WALL, r.z0, lo, top); }
    else {
      const p = R[i - 1], X0 = (r.open ? p.x0 : Math.min(p.x0, r.x0)) - WALL, X1 = (r.open ? p.x1 : Math.max(p.x1, r.x1)) + WALL, H = r.open ? roomTop(p) : Math.max(roomTop(p), top), L0 = Math.min(roomLo(p), lo), hw = r.door / 2, z = r.z0;
      bx(X0, -hw, z - WALL / 2, z + WALL / 2, L0, H); bx(hw, X1, z - WALL / 2, z + WALL / 2, L0, H);
      bx(-hw, hw, z - WALL / 2, z + WALL / 2, y + DOOR_H, H);
      if (y > L0 + 0.01) bx(-hw, hw, z - WALL / 2, z + WALL / 2, L0, y);
    }
    if (i === R.length - 1 && !r.open) bx(r.x0 - WALL, r.x1 + WALL, r.z1, r.z1 + WALL, lo, top);
  });
  for (const c of D.conveyors || []) col.push(box(ox + c.x, oz + (c.z0 + c.z1) / 2, c.w, c.z1 - c.z0, oy - 1, oy + c.h, c.dir < 0 ? Math.PI : 0, { delve: D.id, conveyor: c.speed }));
  if (D.stair) { const s = D.stair; bx(s.x - s.w / 2, s.x + s.w / 2, R[0].z0, R[0].z0 + s.d, -1, R[0].h); }
  for (const p of D.props || []) bx(p.x - p.w / 2, p.x + p.w / 2, p.z - p.d / 2, p.z + p.d / 2, (p.y || 0) - 1, (p.y || 0) + p.h);
  for (const p of D.pillars || []) col.push(circle(ox + p.x, oz + p.z, p.r, oy - 1, oy + roomTop(roomAt(D, p.z)), { delve: D.id }));
  for (const l of D.ledges || []) { const r = roomAt(D, (l.z0 + l.z1) / 2); const k = (D.goats || []).findIndex((q) => q.x > l.x0 && q.x < l.x1 && q.z > l.z0 && q.z < l.z1); bx(l.x0, l.x1, l.z0, l.z1, roomLo(r) - 1, l.y, k >= 0 ? { perch: k } : undefined); } // (perch: whose shelf it is)
  for (const w of D.walks || []) bx(w.x0, w.x1, w.z0, w.z1, w.y - 0.4, w.y, w.ice ? { ice: true } : null);
  for (const P of D.pads || []) col.push(circle(ox + P.x, oz + P.z, 0.95, oy + P.y - 1, oy + P.y + 0.25, { delve: D.id, pad: padLaunch(D, P), board: 1 }));
  for (const [i, g] of (D.goats || []).entries()) col.push(circle(ox + g.x, oz + g.z, 1.1, oy + g.y - 1.4, oy + g.y + 1.9, { delve: D.id, dtarget: 'goat', i })); // (generous: thrown from below, half of the good shots used to thump into the rock under its hooves. Those count too now: see perch)
  for (const [i, pl] of (D.plugs || []).entries()) { const y = roomY(roomOf(D, D.arena.room)); col.push(circle(ox + pl.x, oz + pl.z, 0.85, oy + y, oy + y + 1.1, { delve: D.id, dtarget: 'plug', i })); }
  if (D.cannon) { const c = D.cannon; col.push(circle(ox + c.x, oz + c.z, c.r, oy - 1, oy + c.h, { delve: D.id, dtarget: 'cannon' })); }
  // the lighthouse: the spiral's flights and landings, railings, screens, the seals (bop: where they knock a ball to),
  // the bells, and the lamp in the middle of the gallery
  const TURN = { 'z+': 0, 'x+': Math.PI / 2, 'z-': Math.PI, 'x-': -Math.PI / 2 };
  for (const f of D.flights || []) {
    const alongX = f.dir[0] === 'x', w = f.x1 - f.x0, d = f.z1 - f.z0;
    col.push(ramp(ox + (f.x0 + f.x1) / 2, oz + (f.z0 + f.z1) / 2, alongX ? d : w, alongX ? w : d, oy + f.y[0] - 0.5, oy + f.y[0], oy + f.y[1], TURN[f.dir], { delve: D.id }));
  }
  for (const l of D.landings || []) bx(l.x0, l.x1, l.z0, l.z1, l.y - 0.5, l.y);
  for (const f of D.fences || []) bx(f.x0, f.x1, f.z0, f.z1, f.y0, f.y1, { soft: 1 });
  for (const w of D.screens || []) bx(w.x0, w.x1, w.z0, w.z1, -1, w.h);
  for (const [i, q] of (D.seals || []).entries()) col.push(circle(ox + q.x, oz + q.z, SEAL.r, oy, oy + SEAL.h, { delve: D.id, dtarget: 'seal', i, bop: [ox + q.to[0], oy + q.to[1], oz + q.to[2]] }));
  for (const [i, q] of (D.bells || []).entries()) col.push(circle(ox + q.x, oz + q.z, BELL_R, oy + q.y - 0.6, oy + q.y + 0.6, { delve: D.id, dtarget: 'bell', i }));
  // the palace's mirrors (a snowball turns one) and crystals
  for (const [i, q] of (D.mirrors || []).entries()) { const y = roomY(roomAt(D, q.z)); col.push(circle(ox + q.x, oz + q.z, 0.85, oy + y - 1, oy + y + 2.7, { delve: D.id, dtarget: 'mirror', i })); }
  for (const q of D.crystals || []) { const y = roomY(roomAt(D, q.z)); col.push(circle(ox + q.x, oz + q.z, 0.6, oy + y - 1, oy + y + 2.2, { delve: D.id })); }
  if (D.lamp) { const l = D.lamp, y = roomY(roomOf(D, D.arena.room)); col.push(circle(ox + l.x, oz + l.z, l.r, oy + y - 1, oy + y + l.h, { delve: D.id })); }
  for (const [i, b] of (D.boilers || []).entries()) col.push(circle(ox + b.x, oz + b.z, b.r, oy + (b.y || 0) - 1, oy + (b.y || 0) + b.h, { delve: D.id, boiler: i }));
  for (const [id, g] of Object.entries(D.gates || {})) {
    const more = { delve: D.id, gate: id }, gy = g.y || 0;
    if (g.kind === 'ice') gates[id] = box(ox, oz + g.z, g.w + 0.2, WALL + 0.3, oy + gy - 0.5, oy + gy + DOOR_H + 0.05, 0, more);
    else if (g.kind === 'bridge') {
      // shut: a wall of air at the far lip (nobody gets across till the log is down) and the standing tree;
      // open: the log, from the near edge up to the far ledge
      const r = roomAt(D, g.z);
      gates[id] = box(ox + (r.x0 + r.x1) / 2, oz + g.z + 0.3, r.x1 - r.x0, 0.6, oy + gy, oy + gy + 6, 0, { ...more, soft: 1 }); // (soft: it stops people, never snowballs. You have to be able to hit the imps over there!)
      extra[id] = [circle(ox + g.tree[0], oz + g.tree[1], 0.45, oy + (g.nearY || 0) - 0.5, oy + (g.nearY || 0) + 7, { ...more, trunk: 1 })];
      decks[id] = rp(g.x0, g.x1, g.near, g.z + 0.5, (g.nearY || 0) + 0.12, gy + 0.08, { deck: id });
    }
    else gates[id] = box(ox + (g.x0 + g.x1) / 2, oz + (g.z0 + g.z1) / 2, g.x1 - g.x0, g.z1 - g.z0, oy - 0.5, oy + g.h, 0, more);
    gates[id].id = 'dg_' + D.id + '_' + id; // a stable id: both the Room's world and yours add and remove it by name
    (extra[id] || []).forEach((c, k) => { c.id = 'dg_' + D.id + '_' + id + '_x' + k; });
    if (decks[id]) decks[id].id = 'dd_' + D.id + '_' + id;
  }
  return { col, tiles, gates, extra, decks };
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
  for (const [id, g] of Object.entries(D.gates || {})) if (!open[id]) return (g.kind === 'ice' || g.kind === 'bridge' ? g.z : g.z1 + 0.4) - 0.2;
  return Infinity;
}

// Somewhere along a path of [x, y, z] points, d metres from its start: [x, y, z, dx, dz] (dx, dz: which way it's
// heading there), or null past its end. The barrels rolling down the lighthouse's spiral.
export function alongPath(path, d) {
  for (let i = 0; i < path.length - 1; i++) {
    const a = path[i], b = path[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    if (d <= l) { const k = d / l, h = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1; return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k, (b[0] - a[0]) / h, (b[2] - a[2]) / h]; }
    d -= l;
  }
  return null;
}

export function roomAt(D, lz) { return D.rooms.find((r) => lz >= r.z0 && lz <= r.z1) || D.rooms[0]; }

// The rooms as interiors (Game.interiorAt, the "you found it" names, no snow, the camera's ceiling).
export function delveInteriors(D) {
  return D.rooms.map((r) => ({ id: 'dv_' + D.id + '_' + r.id, kind: 'delve', delve: D.id, room: r.id, name: r.name, sub: r.sub, x: D.origin[0] + (r.x0 + r.x1) / 2, z: D.origin[2] + (r.z0 + r.z1) / 2, y: D.origin[1] + roomLo(r), rot: 0, hw: (r.x1 - r.x0) / 2, hd: (r.z1 - r.z0) / 2, h: roomTop(r) - roomLo(r) - 0.15 }));
// (h: so the camera's ceiling, h - 0.15, is the underside of the ceiling slab, which hangs 0.3 below the top)
}
