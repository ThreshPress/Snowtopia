// Global tuning values shared by client, server and bots.
export const VERSION = '0.47.0';
export const PROTOCOL = 1;
export const WORLD_SEED = 1225;
export const WORLD_HALF = 150; // the world goes from -150 to 150 west to east, and as far as 150 to the south
export const NORTH = -330; // and this far north: past the old edge at -150 are the high valley and Mount Humbug (v0.43)
export const inWorld = (x, z, m = 0) => Math.abs(x) <= WORLD_HALF - m && z <= WORLD_HALF - m && z >= NORTH + m;
export const TICK_RATE = 20; // authoritative simulation steps per second
export const SNAP_RATE = 20; // snapshots per second
export const CLIENT_SEND_RATE = 15; // player state updates per second
export const MAX_PLAYERS = 8; // humans + bots per room
export const GRAVITY = 26;
export const PLAYER_RADIUS = 0.45;
export const PLAYER_HEIGHT = 1.6;
export const STEP_HEIGHT = 0.55;
export const BASE_SPEED = 6.6; // v0.9: a little quicker on your feet (was 6.2)
export const SPRINT_MULT = 1.5; // full run = 9.9 m/s for a speed-1.0 character (was 9.0)
// v0.16: the sled is the fast way around. A comfortable push of the stick is full throttle: you shove off and
// paddle up to a cruise half again as fast as a sprint on the flat (cruise), slopes carry you faster still (top,
// kept under the server's 32 m/s check), and letting the stick come back to the middle digs your heels in.
export const SLED = { cruise: 15, top: 30, push: 16, paddle: 7, fullAt: 0.68 };
export const JUMP_SPEED = 9;
export const CHARGE_TIME = 0.8;
export const RECONNECT_GRACE = 30; // seconds a disconnected player keeps their slot
export const DAY_LENGTH = 720; // seconds for a full day/night cycle
export const TRUCE_RADIUS = 34; // village centre: no warmth loss between players
export const TEAMS = {
  peppermint: { id: 'peppermint', name: 'Team Peppermint', color: '#ff4d6d', alt: '#ff9b54', icon: 'swirl' },
  frost: { id: 'frost', name: 'Team Frost', color: '#3d9bff', alt: '#3d9bff', icon: 'flake' },
};
// Animation state ids sent over the network.
export const ANIM = { idle: 0, walk: 1, run: 2, air: 3, slide: 4, sled: 5, frozen: 6, emote: 7, skate: 8, scoop: 9, roll: 10, zip: 11,
  // creatures only (v0.29; people can't send these): a mole under the snow and popped up, seeing stars, tiptoeing,
  // standing stock still, showing off, bumping with a cookie, running in a panic
  under: 12, up: 13, dizzy: 14, tiptoe: 15, statue: 16, taunt: 17, bump: 18, panic: 19 };
// Bit flags sent with player state.
export const FLAG = { charging: 1, sprint: 2, grounded: 4, carrying: 8, shield: 16, slowed: 32, frenzy: 64, build: 128, fp: 256, away: 512, crouch: 1024, left: 2048, lean: 4096, block: 8192, ride: 16384, wing: 32768, ski: 65536, skis: 131072, cab: 262144, busy: 524288 }; // (wing: gliding, v0.43; ski: on a slope, skis: on two of them, cab: in the gondola, v0.44; busy: talking to somebody, in a menu or looking at a reward, v0.44.1)
// Stamina: rolls and slides dodge snowballs, blocking soaks them up; both use stamina, which comes back by
// itself after a short pause. Tuned to be forgiving: three dodges in a row from full, full again in about 3 s.
export const STAMINA = { max: 100, regen: 34, delay: 0.5, dodge: 26, block: 14, blockHold: 3, parry: 10, perfectDodge: 12, tired: 13 };
// Blocking (raise your mittens): frontal snowballs do a fifth of their damage, splash half; blocking just as
// a snowball arrives is a Perfect Block (no damage, stamina back, your next throw is a counter-crit).
// Running out of stamina while blocking breaks your guard for a moment.
export const BLOCK = { cone: 0.2, chip: 0.2, splash: 0.5, parryWindow: 0.3, speed: 0.55, breakT: 1.0 };
// Crouching: slower on your feet, but a smaller target (snowball hit capsule height and radius).
export const CROUCH = { speed: 0.55, hitH: 0.95, hitR: 0.47, standH: 1.4, standR: 0.55 };
// Fully packed throws (charge at least 0.95) hit harder in feel too: a little shove on a direct hit.
export const HEAVY = { charge: 0.95, knock: 3 };
// The Snow Blower's stream (v0.21, Room.streamHit). Each person in it gets a soft push (m/s, sideways only, so
// they stay on their feet) at most every `every` seconds. A pause longer than `burst` starts a new burst: one
// throw and at most one hit per person for the stats. Snowed In: `snowed` seconds in the spray (gaps under
// `gap` don't reset it) slows you for `slow` seconds. Blocking soaks it up for a sliver of stamina per puff.
export const STREAM = { push: 2.4, every: 0.15, burst: 0.4, snowed: 1.0, gap: 0.3, slow: 1.0, blockCost: 0.12 };
// Thawing a frozen friend: stand close for THAW.need seconds (two friends thaw faster). Everyone who helped
// shares the reward; two or more together earn a team bonus, and each rescuer gets a little warmth back.
// treasure chests: they fill up again after this long; walk right up to one (auto) and it opens by itself
export const CHEST = { refill: 240, auto: 1.9 };
export const THAW = { need: 1.6, radius: 2.4, xp: 25, teamBonus: 10, warmGift: 15 };
// Number of funny ice-block poses; the server picks one per freeze so everyone sees the same one.
export const FREEZE_POSES = 7;
// Avalanche Roller (v0.19): rolls for ROLL.time seconds at most, growing to ROLL.grow times its size; pull is
// how hard slopes speed it up, drag how much the snow slows it, min/max its speed range while rolling.
export const ROLL = { grow: 3, time: 3.4, pull: 14, drag: 0.18, min: 3.5, max: 18 };
