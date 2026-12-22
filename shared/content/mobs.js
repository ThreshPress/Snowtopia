// The three creatures that make you play differently (v0.29). Snow Imps just throw; these ask for something else:
//   knight  Cookie Knight: hides behind a giant gingerbread cookie. Get behind him, wait for him to lower it to
//           throw, or crumble it with packed snowballs.
//   mole    Snow Mole: swims about under the snow as a moving heap. Jump on the heap (or slide into it, or pack a
//           big one at it) and out he pops, dizzy; or wait for him to come up and throw.
//   bandit  Hat Bandit: sneaks up behind you (stands stock still when you look), whips your hat off and runs for
//           it. One hit and he drops it. Your hat always comes back, whatever happens: nothing you own is ever lost.
// Their rules are in shared/sim/Mobs.js; how they look and move is in client/js/game/MobView.js and MobPoses.js.
// hit: [height, radius] of what a snowball has to touch. Speeds are m/s, turns radians/s, times seconds.
export const MOBS = {
  knight: {
    name: 'Cookie Knight', hit: [1.4, 0.66], warmth: 62,
    cookie: 72,          // what the cookie can take (a snowball does 18, a fully packed one 29 and half as much again)
    packed: 1.5, cone: 0.2, // hits from within about 78 degrees of where he's facing land on the cookie
    sneak: 1.6,          // a snowball in the back is a crit
    turn: 1.35, walk: 3.4, creep: 1.7, near: 6,
    wind: 0.62, after: 0.55, throwEvery: [2.6, 3.8], range: 17,
    bump: { reach: 2.1, wind: 0.42, go: 0.24, after: 0.95, cd: 3, dmg: 10, push: 7.5 },
    dizzy: 1.5, panic: 2.6, run: 6.2, crumbs: 10,
    respawn: 24,
    tip: 'Cookie Knight! Get round behind him, or pack big snowballs to crumble his cookie',
  },
  mole: {
    name: 'Snow Mole', hit: [1.12, 0.64], mound: [0.6, 0.92], warmth: 50,
    dig: 5.6, stroll: 1.8, thump: 26, // (what it takes to knock on his roof: one packed snowball or two quick ones)
    rise: 0.7, up: 3.5, aim: 0.45, shoot: 0.95, dive: 0.4, dizzy: 3.4, dizzyMult: 1.5,
    under: [1.3, 6.5], spot: [5, 7.5], range: 20,
    stomp: { r: 1.6, drop: 0.45, hop: 7.4 },
    respawn: 26,
    tip: 'Snow Mole! Jump on the moving heap of snow to pop him out',
  },
  bandit: {
    name: 'Hat Bandit', hit: [1.25, 0.62], warmth: 54,
    first: [110, 170], again: [210, 330], retry: 6, // seconds outdoors before he turns up, and between visits
    from: [17, 25], sneak: 3.1, trot: 7.4, dash: 8.6, statue: 3.2, patience: 42,
    grab: 1.45, flee: 7.7, bolt: 8.4, chase: 27, taunt: 1.25, tauntEvery: [3.2, 4.6], stumble: 1.1,
    village: 44, edge: 132, coins: 30, xp: 60, caughtCoins: 30,
    tip: 'The Hat Bandit has your hat! Hit him with a snowball and he will drop it',
  },
};
export const MOB_IDS = Object.keys(MOBS);
