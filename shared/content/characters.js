// Playable characters. Pure data: models live in client/js/assets/procedural/characters.js
// and can be swapped for GLB files via the asset manifest without touching this file.

export const CHARACTERS = {
  jingle: {
    id: 'jingle', name: 'Jingle', kind: 'The Elf',
    blurb: 'Quick on her toes and quicker with a snowball.',
    stats: { speed: 1.12, jump: 1.0, warmth: 90, throwRate: 1.18, ballSize: 1.0, damage: 1.0 },
    ability: 'frenzy',
    palettes: [
      { main: '#2fa45a', trim: '#f4c542', skin: '#f6c7a4', accent: '#e8364f' },
      { main: '#8a5cf6', trim: '#ffd166', skin: '#c98d6a', accent: '#29c7ac' },
      { main: '#e8364f', trim: '#ffffff', skin: '#8d5a3b', accent: '#2fa45a' },
      { main: '#3a2a7a', trim: '#7dffd4', skin: '#f6c7a4', accent: '#ff7ae0', shiny: true, name: 'Aurora' },
    ],
  },
  frosty: {
    id: 'frosty', name: 'Snowby', kind: 'The Snowman', // (the id stays 'frosty' so saved profiles keep their character)
    blurb: 'Sturdy, cheerful and impossible to chill. Builds instant snow forts.',
    stats: { speed: 0.92, jump: 0.9, warmth: 130, throwRate: 0.95, ballSize: 1.05, damage: 1.0 },
    ability: 'fort',
    palettes: [
      { main: '#f7fbff', trim: '#e8364f', skin: '#ff8c2b', accent: '#1d2433' },
      { main: '#f7fbff', trim: '#2f80ed', skin: '#ff8c2b', accent: '#5b3a1e' },
      { main: '#fff7f0', trim: '#2fa45a', skin: '#ff8c2b', accent: '#7a1f3d' },
      { main: '#e6f4ff', trim: '#8a5cf6', skin: '#7dffd4', accent: '#3a2a7a', shiny: true, name: 'Aurora' },
    ],
  },
  flurry: {
    id: 'flurry', name: 'Tumble', kind: 'The Yeti',
    blurb: 'A big fluffy hugger who throws big fluffy snowballs. Ground-slams make snow puffs.',
    stats: { speed: 0.95, jump: 1.0, warmth: 120, throwRate: 0.85, ballSize: 1.4, damage: 1.12 },
    ability: 'slam',
    palettes: [
      { main: '#f3f6ff', trim: '#7c8dd8', skin: '#9fb3ff', accent: '#ffcf5c' },
      { main: '#ffe9f3', trim: '#d56aa0', skin: '#f2a7cb', accent: '#7ad3ff' },
      { main: '#e9fff5', trim: '#4fb38a', skin: '#a6e8c9', accent: '#ff8f5c' },
      { main: '#d9ccff', trim: '#5a3fd0', skin: '#7dffd4', accent: '#ff7ae0', shiny: true, name: 'Aurora' },
    ],
  },
  waddles: {
    id: 'waddles', name: 'Waddles', kind: 'The Penguin',
    blurb: 'Glides over ice like it is nothing. Belly-blasts across the battlefield.',
    stats: { speed: 1.0, jump: 0.92, warmth: 100, throwRate: 1.0, ballSize: 1.0, damage: 1.0, iceGrip: true },
    ability: 'slide',
    palettes: [
      { main: '#1f2a44', trim: '#ff9f1c', skin: '#ffffff', accent: '#e8364f' },
      { main: '#2a2f4f', trim: '#ffcb47', skin: '#fff8e8', accent: '#3d9bff' },
      { main: '#3b2a4f', trim: '#ff9f1c', skin: '#ffffff', accent: '#2fa45a' },
      { main: '#2a1f5e', trim: '#7dffd4', skin: '#e6dcff', accent: '#ff7ae0', shiny: true, name: 'Aurora' },
    ],
  },
  gingersnap: {
    id: 'gingersnap', name: 'Gingersnap', kind: 'The Gingerbread Kid',
    blurb: 'Crunchy, cheeky and full of tricks. Drops sticky frosting traps.',
    stats: { speed: 1.08, jump: 1.05, warmth: 95, throwRate: 1.05, ballSize: 1.0, damage: 1.0 },
    ability: 'trap',
    palettes: [
      { main: '#b86b35', trim: '#ffffff', skin: '#ff5c8a', accent: '#3ec46d' },
      { main: '#8f4f24', trim: '#fff4c2', skin: '#5cc8ff', accent: '#ffcf33' },
      { main: '#c98a4b', trim: '#ffe0f0', skin: '#b06bff', accent: '#ff5c5c' },
      { main: '#d6a45e', trim: '#7dffd4', skin: '#ff7ae0', accent: '#8a5cf6', shiny: true, name: 'Aurora' },
    ],
  },
  sprinkles: {
    id: 'sprinkles', name: 'Sprinkles', kind: 'The Reindeer',
    blurb: 'Springy legs, sparkly antlers. Leaps over walls and onto rooftops.',
    stats: { speed: 1.05, jump: 1.28, warmth: 100, throwRate: 1.0, ballSize: 1.0, damage: 1.0 },
    ability: 'leap',
    palettes: [
      { main: '#9a5b34', trim: '#f3dcc0', skin: '#ff7fae', accent: '#ffcf33' },
      { main: '#6e4a3a', trim: '#efe3d3', skin: '#7fd4ff', accent: '#ff5c8a' },
      { main: '#c7a27c', trim: '#fff6ea', skin: '#ffb35c', accent: '#8a5cf6' },
      { main: '#4a3a8a', trim: '#d9fff2', skin: '#7dffd4', accent: '#ff7ae0', shiny: true, name: 'Aurora' },
    ],
  },
  // Jack Frost himself (v0.34), once the story's over and he's a friend (unlock: what you need to have). A bit
  // chilly to the touch: he can't take much heat, but he's quick and he throws beautifully.
  jackfrost: {
    id: 'jackfrost', name: 'Jack Frost', kind: 'The Guest of Honour', unlock: 'jack_friend', unlockText: 'Finish the story: bring Jack his invitation',
    blurb: 'A hundred winters of practice. Skates on anything, and flicks a fan of icicles.',
    stats: { speed: 1.08, jump: 1.06, warmth: 92, throwRate: 1.1, ballSize: 1.0, damage: 1.0, iceGrip: true },
    ability: 'icefan',
    palettes: [
      { main: '#f2faff', trim: '#8fd4ff', skin: '#cfe6fb', accent: '#2a55c0' },
      { main: '#f6f0ff', trim: '#c9a4ff', skin: '#e2d6fb', accent: '#5b3aa8' },
      { main: '#fff4f4', trim: '#ff9fb4', skin: '#fbdfe6', accent: '#a82a4a' },
      { main: '#e6fff8', trim: '#7dffd4', skin: '#cff7ec', accent: '#8a5cf6', shiny: true, name: 'Aurora' },
    ],
  },
  // Not selectable: mischievous snow imps that roam the wilds in Adventure.
  imp: {
    id: 'imp', name: 'Snow Imp', kind: 'Mischief-maker', hidden: true,
    stats: { speed: 0.9, jump: 1.0, warmth: 55, throwRate: 0.7, ballSize: 0.85, damage: 0.7 },
    ability: null,
    palettes: [{ main: '#8fd8ff', trim: '#e6f7ff', skin: '#ffe066', accent: '#5a7dff' }],
  },
  // Not selectable: the three creatures with tricks of their own (v0.29; see content/mobs.js for how they play)
  knight: {
    id: 'knight', name: 'Cookie Knight', kind: 'Crunchy Guard', hidden: true,
    stats: { speed: 0.9, jump: 1.0, warmth: 62, throwRate: 0.7, ballSize: 0.95, damage: 0.75 },
    ability: null,
    palettes: [{ main: '#8d9ee8', trim: '#fff6ea', skin: '#ffd76a', accent: '#4a55b8' }],
  },
  mole: {
    id: 'mole', name: 'Snow Mole', kind: 'Heap Hopper', hidden: true,
    stats: { speed: 0.9, jump: 1.0, warmth: 50, throwRate: 0.7, ballSize: 0.8, damage: 0.5 },
    ability: null,
    palettes: [{ main: '#6b6f9c', trim: '#ffc93c', skin: '#ffb3c4', accent: '#e8703a' }],
  },
  bandit: {
    id: 'bandit', name: 'Hat Bandit', kind: 'Borrower of Hats', hidden: true,
    stats: { speed: 1.0, jump: 1.0, warmth: 54, throwRate: 0.7, ballSize: 0.8, damage: 0.5 },
    ability: null,
    palettes: [{ main: '#a39cb4', trim: '#f6f1ff', skin: '#7fd98a', accent: '#3d3550' }],
  },
  // Not selectable: Jack Frost, the boss of the Icebound Workshop delve (moved by the Room: Delves.bossTick)
  jack: {
    id: 'jack', name: 'Jack Frost', kind: 'The Festival Crasher', hidden: true,
    stats: { speed: 1.1, jump: 1.0, warmth: 320, throwRate: 1, ballSize: 1, damage: 1 },
    ability: null,
    palettes: [{ main: '#f2faff', trim: '#8fd4ff', skin: '#cfe6fb', accent: '#2a55c0' }],
  },
  // the boss of Thunderpaw's Hollow (v0.24): the oldest yeti in the North, as tall as a cottage
  thunderpaw: {
    id: 'thunderpaw', name: 'Thunderpaw', kind: 'The Yeti of the Mountain', hidden: true,
    stats: { speed: 0.5, jump: 1.0, warmth: 420, throwRate: 1, ballSize: 1, damage: 1 },
    ability: null,
    palettes: [{ main: '#ccd6e6', trim: '#7b8ba8', skin: '#a3b3d2', accent: '#e6f5ff', iris: '#ffb347' }],
  },
  // the boss at the top of the lighthouse (v0.31): a very gullible seagull, frost-painted as big as a sleigh
  gull: {
    id: 'gull', name: 'Gullible', kind: 'Guardian of the Biggest Fish', hidden: true,
    stats: { speed: 1.0, jump: 1.0, warmth: 380, throwRate: 1, ballSize: 1, damage: 1 },
    ability: null,
    palettes: [{ main: '#f6f9fd', trim: '#93a9cc', skin: '#ffb52e', accent: '#1c2947', iris: '#3aa7d8' }],
  },
};

export const PLAYABLE = Object.values(CHARACTERS).filter((c) => !c.hidden).map((c) => c.id);
// The 4th palette of each playable character is its legendary Aurora look (unlocked by mastery).
export const AURORA_PAL = 3;

export const ABILITIES = {
  frenzy: { id: 'frenzy', name: 'Fastball Frenzy', icon: 'frenzy', cd: 14, dur: 4, desc: 'Throw three times faster with no reloading for 4 seconds.' },
  fort: { id: 'fort', name: 'Instant Fort', icon: 'fort', cd: 16, desc: 'Pop up a curved snow wall in front of you.' },
  slam: { id: 'slam', name: 'Puff Slam', icon: 'slam', cd: 12, radius: 6, dmg: 22, knock: 9, desc: 'Slam the ground and blast everyone nearby with a snow puff.' },
  slide: { id: 'slide', name: 'Belly Blast', icon: 'slide', cd: 8, dur: 1.4, speed: 2.3, desc: 'Rocket forward on your belly, bonking anyone in the way.' },
  trap: { id: 'trap', name: 'Frosting Trap', icon: 'trap', cd: 12, dur: 25, slow: 3, desc: 'Drop a sticky frosting puddle that slows opponents.' },
  icefan: { id: 'icefan', name: 'Icicle Fan', icon: 'icefan', cd: 11, n: 5, spread: 0.17, desc: 'Strike a pose and flick five icicles in a wide fan.' },
  leap: { id: 'leap', name: 'Reindeer Leap', icon: 'leap', cd: 7, up: 13, fwd: 13, desc: 'A mighty leap forward, high enough to clear walls.' },
};

// Pets follow their owner around and are purely cosmetic (no combat advantage).
export const PETS = {
  calf: { id: 'calf', name: 'Button the Reindeer Calf', source: 'Runaway Reindeer quest' },
  chick: { id: 'chick', name: 'Peep the Penguin Chick', source: 'Cocoa Run quest' },
  miniyeti: { id: 'miniyeti', name: 'Mini Yeti', source: 'Rare find in crystal chests' },
  fox: { id: 'fox', name: 'Ember the Snow Fox', source: 'Reach level 5' },
  crumb: { id: 'crumb', name: 'Crumb the Gingerbread Pup', source: 'Family Pack', pack: 'family' }, // (v0.46: pack.js)
  truffle: { id: 'truffle', name: 'Truffle the Snowy Owlet', source: 'Family Pack', pack: 'family' },
};
