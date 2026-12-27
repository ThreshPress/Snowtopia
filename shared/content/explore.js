// Exploration content (v0.11): the wonder of the day, the night and the ice bridge, rewards for secrets, and the
// cooperative room events. Rules that use these live in shared/sim/Explore.js (server-authoritative).
import { DAY_LENGTH } from '../constants.js';
import { levelForXp } from './items.js';

// One "wonder" a real day, the same for everyone, so coming back tomorrow always finds something different.
export const WONDERS = [
  { id: 'gifts', name: 'Present Day', desc: 'Presents pop back twice as fast and Santa flies over more often.' },
  { id: 'bridge', name: 'Ice Bridge Day', desc: 'The starlit ice bridge to Starfall Plateau holds all day long.' },
  { id: 'aurora', name: 'Aurora Night', desc: 'The aurora dances all night, and the night trail leads to two moonlight gifts.' },
  { id: 'geysers', name: 'Bouncy Day', desc: 'Geysers erupt twice as often and springboards bounce higher.' },
  { id: 'glitter', name: 'Glitter Day', desc: 'Golden snowflakes and treasure chests give double coins.' },
];
export const wonderFor = (day) => WONDERS[((day % WONDERS.length) + WONDERS.length) % WONDERS.length].id;
export const wonderInfo = (id) => WONDERS.find((w) => w.id === id) || WONDERS[0];

// The game day (12 minutes) runs on the room clock. Night is the last fifth and the first fifth of it.
export const NIGHT = { start: 0.8, end: 0.2 };
export const dayPhase = (time, offset) => ((((time + offset) / DAY_LENGTH) % 1) + 1) % 1;
export const isNight = (phase) => phase >= NIGHT.start || phase < NIGHT.end;
// seconds since night began / until it ends (only meaningful at night)
export function nightClock(phase) {
  const since = (phase >= NIGHT.start ? phase - NIGHT.start : phase + 1 - NIGHT.start) * DAY_LENGTH;
  const until = (phase >= NIGHT.start ? 1 - phase + NIGHT.end : NIGHT.end - phase) * DAY_LENGTH;
  return { since, until };
}

// The ice bridge to Starfall Plateau: it freezes over FORM seconds when night falls and melts away at dawn
// (all day on Ice Bridge Day). `up` is when it can be walked on; `k` is how formed it looks (0..1).
export const BRIDGE = { form: 4 };
export function bridgeState(time, offset, wonder) {
  if (wonder === 'bridge') return { up: true, k: 1 };
  const ph = dayPhase(time, offset);
  if (!isNight(ph)) return { up: false, k: 0 };
  const { since, until } = nightClock(ph);
  return { up: since >= BRIDGE.form && until >= BRIDGE.form * 0.5, k: Math.max(0, Math.min(1, since / BRIDGE.form, until / BRIDGE.form)) };
}

// Secrets: golden snowflake milestones, hideout stashes, first visits to each treasure chest.
export const FLAKE_MILESTONES = {
  5: { cosmetic: 'trail_glitter', xp: 60, why: 'Five golden snowflakes! Golden Glitter Trail' },
  15: { cosmetic: 'scarf_flake', xp: 120, why: 'Fifteen golden snowflakes! Snowflake Scarf' },
  20: { cosmetic: 'title_flakes', xp: 250, why: 'Every golden snowflake! Title: Snowflake Seeker' },
};
export const STASH = { xp: 110, firstXp: 80, firstCoins: 40, all: { cosmetic: 'title_secret', xp: 300 } };
export const FIRST_CHEST = { coins: 25 };

// Cooperative room events in Adventure. One runs every few minutes when people are around; everyone in the room
// can join in, and finishing it together is a big, magical moment for the whole room.
export const ROOM_EVENTS = {
  star: {
    id: 'star', name: 'Snowball Star', icon: 'star', dur: 180, xp: 60, coins: 15, r: 2.4,
    how: 'A giant Jolly Star floats over {place}! Pelt it with snowballs together until it bursts.',
    goal: (n) => 30 + 15 * Math.max(0, n - 1),
  },
  parade: {
    id: 'parade', name: 'Snowman Parade', icon: 'snowman', dur: 210, xp: 60, coins: 15,
    how: 'Build snowmen in the village plaza for the parade! (The hammer, then Snowman.)',
    goal: (n) => 2 + Math.max(1, n),
  },
  lanterns: {
    id: 'lanterns', name: 'Lantern Lights', icon: 'lantern', dur: 240, xp: 70, coins: 20, dusk: true,
    how: 'Light all six lanterns round Aurora Lake: walk right up to one, or hit it with a snowball.',
    goal: () => 6,
  },
};
export const EVENT_ORDER = ['star', 'parade', 'lanterns'];
// Has somebody found their feet (v0.45)? Until they've done their first quest the world leaves them to it: no Snowball Star, no
// parade, no Santa flying over, no Hat Bandit, and no news about any of it. (Somebody at level 5, or who's been playing for twenty
// minutes, plainly doesn't need the Mayor.) Both sides ask: the Room for what it starts, your screen for what it tells you.
export const FEET = { level: 5, secs: 1200, gap: 45 };
export const foundFeet = (quests, xp = 0, secs = 0) => Object.values(quests || {}).some((q) => q && q.done) || secs > FEET.secs || levelForXp(xp).level >= FEET.level;
export const EVENT_GAP = [190, 110]; // seconds between events: base + up to this much more
export const isDusk = (phase) => phase >= 0.7 || phase < 0.18;
