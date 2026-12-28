// The RPG layer: launcher perks and stars, critical hits, perfect dodges, freeze streaks, achievements,
// titles, character mastery and Adventure bounties. Pure data and small pure helpers, shared by the
// server Room (which decides crits, dodges, streaks and bounty progress) and the client (which shows
// them and keeps achievements in the local profile).

// ---------- combat ----------
export const CRIT = {
  headFrac: 0.8,       // a hit above 80% of the target's height is a head bonk
  mult: 1.5,           // critical hits deal x1.5
  counterWindow: 3,    // seconds after a perfect dodge in which your next throw is a counter-crit
  counterMult: 1.6,
  maxMult: 2.2,        // crits never stack past this
};
// Perfect dodge: a snowball that would have hit you (or flew within this distance) during a slide/roll's dodge window.
export const PERFECT_DODGE = { nearMiss: 1.5, warmth: 6 };

// Streaks: freezes in a row without being frozen. Names are announced to the room.
export const STREAKS = [[3, 'On a Roll'], [5, 'Unstoppable'], [7, 'Snowstorm'], [10, 'Legendary']];
export function streakName(n) { let s = null; for (const [k, name] of STREAKS) if (n >= k) s = name; return s; }
export function isStreakStep(n) { return STREAKS.some(([k]) => k === n) || (n > 10 && n % 5 === 0); }

// Launcher stars (Adventure): finding a launcher you already own powers it up.
export const STARS = { max: 5, dmg: 0.08 };
export function starMult(stars) { return 1 + STARS.dmg * Math.max(0, Math.min(STARS.max, stars | 0)); }

// One signature perk per launcher. The Room applies them; the UI shows them on item cards.
export const PERKS = {
  snowball: { name: 'Packed Tight', desc: 'A fully charged throw is always a critical hit.' },
  slingshot: { name: 'Long Shot', desc: 'Hits from more than 18 m away deal 30% more.' },
  bauble: { name: 'Lucky Bounce', desc: 'A hit after a bounce is a critical hit.' },
  popper: { name: 'Brain Freeze', desc: 'Every 6th pellet that hits is a critical hit.' },
  candycane: { name: 'Sugar Rush', desc: 'Direct hits give you a quick burst of speed.' },
  blizzard: { name: 'Whiteout', desc: 'Direct hits chill the target and slow them down.' },
  precision: { name: 'Sharpshooter', desc: 'Head bonks deal double damage instead of x1.5.' },
  cannon: { name: 'Avalanche', desc: 'Its splash knocks everyone nearby back.' },
  golden: { name: 'Midas Touch', desc: 'Freezing someone with it shakes loose bonus coins.' },
  santa: { name: 'Jolly Spirit', desc: 'Every hit warms you up a little.' },
  // v0.19
  goo: { name: 'Gooey Combo', desc: 'Hitting someone whose boots are already sticky is a critical hit.' },
  puck: { name: 'Skip Shot', desc: 'A hit after two or more skips is a critical hit.' },
  boomerang: { name: 'Return Trip', desc: 'A hit on the way back is a critical hit.' },
  fan: { name: 'Big Gust', desc: 'Blows straight through a block: someone blocking is pushed twice as far.' },
  roller: { name: 'Snowball Effect', desc: 'The farther it rolls, the bigger it gets: up to three times the size and twice the punch.' },
  globe: { name: 'Shatter', desc: 'A direct hit with the globe itself is a critical hit.' },
  comet: { name: 'Northern Lights', desc: 'It hits 25% harder for every person it has already flown through.' },
  // v0.21
  blower: { name: 'Snowed In', desc: 'Keep someone in the spray for a second and they get snowed in: slowed right down for a moment.' },
};
// Names for each kind of critical hit (shown as the big floating word).
export const CRIT_WORDS = { head: 'BONK!', counter: 'COUNTER!', packed: 'PACKED!', bounce: 'BANK SHOT!', brain: 'BRAIN FREEZE!', skip: 'SKIP SHOT!', boom: 'RETURN TRIP!', goo: 'GOOEY!', globe: 'SMASH!', sneak: 'SNEAKY!', dizzy: 'WHOOPSIE!' };

// ---------- character mastery ----------
// XP earned while playing a character also counts toward that character's mastery.
export const MASTERY = [0, 400, 1200, 2600, 5000];
export function masteryLevel(xp) { let l = 1; for (let i = 1; i < MASTERY.length; i++) if ((xp | 0) >= MASTERY[i]) l = i + 1; return l; }
export const MASTERY_REWARDS = { 2: 'pal', 3: 'pro', 5: 'legend' }; // aurora colours, then two titles

// ---------- achievements ----------
// stat: a lifetime counter in the local profile (profile.data.life). best: true = highest value, not a sum.
// reward: cosmetic id (hat_/scarf_/trail_/fin_/title_) and/or xp.
export const ACHIEVEMENTS = [
  { id: 'school', name: 'Snowball Scholar', desc: 'Finish Snowball School (try every move once)', stat: 'school', goal: 1, icon: 'snowflake', reward: { cos: 'title_scholar', xp: 100 } },
  { id: 'first_freeze', name: 'Brr-illiant!', desc: 'Freeze another player for the first time', stat: 'freezes', goal: 1, icon: 'snowflake', reward: { cos: 'title_rookie', xp: 50 } },
  { id: 'freeze_25', name: 'Cold Front', desc: 'Freeze 25 players', stat: 'freezes', goal: 25, icon: 'snowflake', reward: { cos: 'hat_party', xp: 150 } },
  { id: 'freeze_150', name: 'Ice Age', desc: 'Freeze 150 players', stat: 'freezes', goal: 150, icon: 'blizzard', reward: { cos: 'title_iceage', xp: 400 } },
  { id: 'bonk_10', name: 'Bonk!', desc: 'Land 10 head bonks', stat: 'bonks', goal: 10, icon: 'precision', reward: { cos: 'hat_propeller', xp: 120 } },
  { id: 'bonk_75', name: 'Sharpshooter', desc: 'Land 75 head bonks', stat: 'bonks', goal: 75, icon: 'precision', reward: { cos: 'title_sharp', xp: 300 } },
  { id: 'crit_200', name: 'Critical Mass', desc: 'Land 200 critical hits', stat: 'crits', goal: 200, icon: 'star', reward: { cos: 'trail_stars', xp: 300 } },
  { id: 'dodge_1', name: 'Whoosh!', desc: 'Perfect-dodge a snowball (slide just as it arrives)', stat: 'pdodges', goal: 1, icon: 'slide', reward: { xp: 60 } },
  { id: 'dodge_30', name: 'Untouchable', desc: 'Perfect-dodge 30 snowballs', stat: 'pdodges', goal: 30, icon: 'slide', reward: { cos: 'title_untouch', xp: 300 } },
  { id: 'block_40', name: 'Snow Wall', desc: 'Block 40 snowballs', stat: 'blocks', goal: 40, icon: 'shield', reward: { xp: 200 } },
  { id: 'parry_12', name: 'Iron Mittens', desc: 'Land 12 Perfect Blocks (block just as a snowball arrives)', stat: 'parries', goal: 12, icon: 'shield', reward: { cos: 'title_mittens', xp: 300 } },
  { id: 'counter_10', name: 'Payback', desc: 'Land 10 counter-crits right after perfect dodges or blocks', stat: 'counters', goal: 10, icon: 'frenzy', reward: { cos: 'fin_confetti', xp: 200 } },
  { id: 'streak_3', name: 'On a Roll', desc: 'Freeze 3 players in a row without being frozen', stat: 'bestStreak', best: true, goal: 3, icon: 'trophy', reward: { cos: 'scarf_candy', xp: 100 } },
  { id: 'streak_5', name: 'Unstoppable', desc: 'Reach a streak of 5', stat: 'bestStreak', best: true, goal: 5, icon: 'trophy', reward: { cos: 'fin_fireworks', xp: 250 } },
  { id: 'streak_8', name: 'Snowstorm', desc: 'Reach a streak of 8', stat: 'bestStreak', best: true, goal: 8, icon: 'blizzard', reward: { cos: 'title_storm', xp: 400 } },
  { id: 'shutdown_5', name: 'Streak Breaker', desc: 'End 5 streaks of 3 or more', stat: 'shutdowns', goal: 5, icon: 'shield', reward: { cos: 'hat_wizard', xp: 200 } },
  { id: 'thaw_10', name: 'Warm Heart', desc: 'Thaw 10 frozen teammates', stat: 'thaws', goal: 10, icon: 'cocoa', reward: { cos: 'scarf_mint', xp: 120 } },
  { id: 'thaw_60', name: 'Cocoa Hero', desc: 'Thaw 60 frozen teammates', stat: 'thaws', goal: 60, icon: 'cocoa', reward: { cos: 'title_cocoa', xp: 300 } },
  { id: 'teamthaw_8', name: 'Rescue Squad', desc: 'Thaw a friend together with another teammate 8 times', stat: 'teamThaws', goal: 8, icon: 'cocoa', reward: { cos: 'title_rescue', xp: 200 } },
  { id: 'win_1', name: 'First Victory', desc: 'Win a team battle', stat: 'wins', goal: 1, icon: 'trophy', reward: { xp: 100 } },
  { id: 'win_15', name: 'Champion', desc: 'Win 15 team battles', stat: 'wins', goal: 15, icon: 'trophy', reward: { cos: 'hat_champ', xp: 400 } },
  { id: 'mvp_3', name: 'Star Player', desc: 'Be MVP of 3 matches', stat: 'mvps', goal: 3, icon: 'star', reward: { cos: 'scarf_aurora', xp: 250 } },
  { id: 'medal_25', name: 'Decorated', desc: 'Earn 25 end-of-match medals', stat: 'medals', goal: 25, icon: 'trophy', reward: { cos: 'trail_rainbow', xp: 300 } },
  { id: 'games_10', name: 'Regular', desc: 'Play 10 matches', stat: 'games', goal: 10, icon: 'people', reward: { cos: 'trail_frost', xp: 150 } },
  { id: 'build_40', name: 'Architect', desc: 'Place 40 snow build pieces', stat: 'builds', goal: 40, icon: 'pBlock', reward: { cos: 'hat_hardhat', xp: 150 } },
  { id: 'imps_40', name: 'Imp Wrangler', desc: 'Freeze 40 snow imps', stat: 'imps', goal: 40, icon: 'snowflake', reward: { cos: 'title_wrangler', xp: 250 } },
  { id: 'chief_1', name: 'Chief Chiller', desc: 'Freeze an Imp Chief', stat: 'chiefs', goal: 1, icon: 'crown', reward: { cos: 'fin_aurora', xp: 300 } },
  // the creatures with tricks of their own (v0.29)
  { id: 'cookie_12', name: 'Cookie Crumbler', desc: 'Crumble 12 Cookie Knight shields', stat: 'cookies', goal: 12, icon: 'shield', reward: { cos: 'hat_cookie', xp: 200 } },
  { id: 'mole_15', name: 'Boop!', desc: 'Pop 15 Snow Moles out of the snow', stat: 'boops', goal: 15, icon: 'spring', reward: { cos: 'hat_miner', xp: 200 } },
  { id: 'hats_3', name: 'Hold On to Your Hats', desc: 'Get 3 hats back from the Hat Bandit', stat: 'hatsback', goal: 3, icon: 'crown', reward: { cos: 'hat_tower', xp: 250 } },
  { id: 'chest_10', name: 'Treasure Hunter', desc: 'Open 10 treasure chests', stat: 'chests', goal: 10, icon: 'chest', reward: { cos: 'hat_tiara', xp: 200 } },
  { id: 'legend_1', name: 'Lucky Star', desc: 'Find a legendary or mythic launcher', stat: 'legendaries', goal: 1, icon: 'golden', reward: { cos: 'title_lucky', xp: 300 } },
  { id: 'stars_5', name: 'Maxed Out', desc: 'Power a launcher up to 5 stars', stat: 'maxStars', best: true, goal: 5, icon: 'star', reward: { cos: 'trail_candy', xp: 300 } },
  { id: 'bounty_10', name: 'Bounty Hunter', desc: 'Complete 10 Adventure bounties', stat: 'bounties', goal: 10, icon: 'map', reward: { cos: 'title_bounty', xp: 300 } },
  { id: 'level_10', name: 'Snow Veteran', desc: 'Reach level 10', stat: 'level', best: true, goal: 10, icon: 'star', reward: { cos: 'hat_bobble', xp: 0 } },
  // exploring (v0.11)
  { id: 'hideout_3', name: 'Off the Beaten Path', desc: 'Find 3 secret spots', stat: 'hideouts', best: true, goal: 3, icon: 'compass', reward: { cos: 'scarf_explorer', xp: 200 } },
  { id: 'bounce_8', name: 'Sky High', desc: 'Bounce 8 m high on a springboard', stat: 'bounce', best: true, goal: 8, icon: 'spring', reward: { cos: 'title_bounce', xp: 150 } },
  { id: 'event_1', name: 'Magic Together', desc: 'Finish a room event with everyone', stat: 'events', goal: 1, icon: 'star', reward: { cos: 'title_star', xp: 150 } },
  { id: 'event_5', name: 'Team Spirit', desc: 'Finish 5 room events', stat: 'events', goal: 5, icon: 'lantern', reward: { cos: 'scarf_lantern', xp: 300 } },
  { id: 'moon_3', name: 'Moonlit Wanderer', desc: 'Open 3 moonlight gifts at the end of the night trail', stat: 'moons', goal: 3, icon: 'moon', reward: { cos: 'title_night', xp: 200 } },
  // Mount Humbug and the Blue Halls (v0.43)
  { id: 'halls_6', name: 'Mind Your Head', desc: 'See all six of the Blue Halls under Mount Humbug', stat: 'halls', best: true, goal: 6, icon: 'gem', reward: { cos: 'title_deep', xp: 250 } },
  { id: 'glide_1000', name: 'The Scenic Route', desc: 'Glide a kilometre, all told', stat: 'glide', goal: 1000, icon: 'compass', reward: { cos: 'title_glide', xp: 250 } },
  // Mount Marzipan (v0.44)
  { id: 'ski_10', name: 'First Tracks', desc: 'Ride ten runs down Mount Marzipan', stat: 'runs', goal: 10, icon: 'slope', reward: { cos: 'title_powder', xp: 200 } },
  { id: 'ski_combo', name: 'Showing Off', desc: 'Land one combo worth 5,000 points on the slopes', stat: 'skicombo', best: true, goal: 5000, icon: 'star', reward: { cos: 'title_trick', xp: 300 } },
  // snow hockey (v0.49)
  { id: 'hockey_win', name: 'Waddle Gardens Champion', desc: 'Win a game of snow hockey', stat: 'hkwins', goal: 1, icon: 'hockey', reward: { cos: 'hat_hockey', xp: 200 } },
  { id: 'hockey_25', name: 'Top of the Net', desc: 'Score 25 goals at Waddle Gardens', stat: 'hkgoals', goal: 25, icon: 'hockey', reward: { cos: 'title_goalie', xp: 300 } },
  { id: 'hockey_hat', name: 'Hats Off', desc: 'Score three goals in one game of hockey', stat: 'hktrick', best: true, goal: 3, icon: 'crown', reward: { cos: 'title_hat', xp: 250 } },
  // the Big Delivery (v0.40)
  { id: 'gifts_50', name: 'Right Down the Chimney', desc: 'Deliver 50 presents on Santa\'s round', stat: 'gifts', goal: 50, icon: 'gift', reward: { cos: 'title_santa', xp: 200 } },
  { id: 'gifts_250', name: 'Every House in the Kingdom', desc: 'Deliver 250 presents on Santa\'s round', stat: 'gifts', goal: 250, icon: 'sleigh', reward: { cos: 'scarf_sleigh', xp: 400 } },
  { id: 'round_3', name: 'Three Star Night', desc: 'Finish Santa\'s round with three stars, on three goes', stat: 'gift3', goal: 3, icon: 'star', reward: { cos: 'trail_sleigh', xp: 300 } },
];
export const ACH = Object.fromEntries(ACHIEVEMENTS.map((a) => [a.id, a]));
export function achReward(a) { return a.reward.cos || null; }

// ---------- Adventure bounties ----------
// Three a day (same three for everyone that day). Progress is tracked by the Room, like quests.
export const BOUNTIES = {
  imps: { name: 'Imp Patrol', desc: 'Freeze 8 snow imps', goal: 8, coins: 40, xp: 120 },
  presents: { name: 'Gift Run', desc: 'Open 5 presents', goal: 5, coins: 30, xp: 90 },
  chest: { name: 'Treasure Map', desc: 'Open 2 treasure chests', goal: 2, coins: 50, xp: 120 },
  cookies: { name: 'Snack Break', desc: 'Beat 3 Cookie Knights', goal: 3, coins: 45, xp: 130 },
  moles: { name: 'Mole Patrol', desc: 'Pop 4 Snow Moles', goal: 4, coins: 40, xp: 120 },
  chief: { name: 'Big Chill', desc: 'Freeze an Imp Chief', goal: 1, coins: 80, xp: 200 },
  bonks: { name: 'Bonk Squad', desc: 'Land 8 head bonks', goal: 8, coins: 40, xp: 110 },
  dodges: { name: 'Slippery', desc: 'Perfect-dodge 4 snowballs', goal: 4, coins: 40, xp: 110 },
  builds: { name: 'Snow Builder', desc: 'Place 10 build pieces', goal: 10, coins: 30, xp: 90 },
  crits: { name: 'Critical Thinking', desc: 'Land 15 critical hits', goal: 15, coins: 40, xp: 120 },
};
// A new day starts at 10:00 UTC (v0.42): the small hours of the morning across North America. It was midnight UTC, which is
// teatime there: today's bounties changed halfway through the evening.
export const dayKey = (now = Date.now()) => Math.floor((now - 36e6) / 864e5);
// finishing all three of a day's bounties opens this chest
export const BOUNTY_SET = { table: 'chest_gold', xp: 150 };
export function bountiesFor(day) {
  const ids = Object.keys(BOUNTIES).sort();
  let s = (day * 2654435761) >>> 0;
  const rnd = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; }
  return ids.slice(0, 3);
}
