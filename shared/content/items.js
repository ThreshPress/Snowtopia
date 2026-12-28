// Equipment, consumables, cosmetics and loot tables. Pure data, safe to extend.
import { CHARACTERS, PLAYABLE } from './characters.js';

export const RARITIES = {
  common: { id: 'common', name: 'Common', color: '#cfd9e6', rank: 0 },
  uncommon: { id: 'uncommon', name: 'Uncommon', color: '#5fd068', rank: 1 },
  rare: { id: 'rare', name: 'Rare', color: '#3fa9ff', rank: 2 },
  epic: { id: 'epic', name: 'Epic', color: '#b56bff', rank: 3 },
  legendary: { id: 'legendary', name: 'Legendary', color: '#ffb627', rank: 4 },
  mythic: { id: 'mythic', name: 'Mythic', color: '#ff4fa3', rank: 5 },
};

// dmg: warmth removed per hit. speed: m/s. grav: gravity on the snowball.
// cd: seconds between throws. clip: throws before scooping more snow.
// r: snowball radius. splash: area radius (half damage). count/spread: multi-shot.
// bounce: number of bounces. knock: push strength on hit.
export const LAUNCHERS = {
  snowball: { id: 'snowball', name: 'Hand-Packed Snowball', rarity: 'common', dmg: 18, speed: 27, grav: 15, cd: 0.42, clip: 6, reload: 1.0, r: 0.16, color: '#ffffff',
    desc: 'The classic. Hold to pack it tighter for a harder throw.' },
  slingshot: { id: 'slingshot', name: 'Snowball Slingshot', rarity: 'uncommon', dmg: 22, speed: 38, grav: 11, cd: 0.7, clip: 5, reload: 1.2, r: 0.15, color: '#ffffff',
    desc: 'Long range and a flatter arc. Great from rooftops.' },
  bauble: { id: 'bauble', name: 'Bauble Bouncer', rarity: 'uncommon', dmg: 16, speed: 23, grav: 19, cd: 0.55, clip: 6, reload: 1.1, r: 0.2, bounce: 2, color: '#ff5c8a',
    desc: 'Shiny snow baubles that bounce twice before they burst.' },
  popper: { id: 'popper', name: 'Frost Popper', rarity: 'rare', dmg: 8, speed: 36, grav: 9, cd: 0.11, clip: 22, reload: 1.5, r: 0.1, spread: 2.2, color: '#c8f0ff',
    desc: 'A rattling toy that sprays tiny snow pellets.' },
  candycane: { id: 'candycane', name: 'Candy Cane Launcher', rarity: 'rare', dmg: 24, speed: 24, grav: 18, cd: 0.9, clip: 4, reload: 1.4, r: 0.22, splash: 2.6, bounce: 2, hop: true, color: '#ffffff', trail: '#ff4d6d',
    desc: 'Lobs springy peppermint snowballs that boing along the ground twice, then burst in a sweet splash.' },
  blizzard: { id: 'blizzard', name: 'Blizzard Blaster', rarity: 'epic', dmg: 10, speed: 29, grav: 13, cd: 0.75, clip: 5, reload: 1.5, r: 0.13, count: 6, spread: 9, chaos: true, color: '#e6f7ff',
    desc: 'A whirling storm of six snowballs and ice chips. Wild, wobbly and very hard to dodge.' },
  precision: { id: 'precision', name: 'Polar Precision Launcher', rarity: 'epic', dmg: 36, speed: 62, grav: 4, cd: 1.15, clip: 3, reload: 1.7, r: 0.12, color: '#bfe9ff', trail: '#7fd4ff',
    desc: 'Lightning-fast, nearly straight shots for sharp-eyed throwers.' },
  cannon: { id: 'cannon', name: 'Snowball Cannon', rarity: 'epic', dmg: 40, speed: 21, grav: 21, cd: 1.6, clip: 2, reload: 1.9, r: 0.42, splash: 3.6, knock: 7, color: '#ffffff',
    desc: 'BOOMPH. Enormous snowballs with a big fluffy splash.' },
  golden: { id: 'golden', name: 'Golden Snowball', rarity: 'legendary', dmg: 28, speed: 33, grav: 12, cd: 0.45, clip: 8, reload: 1.1, r: 0.19, splash: 1.6, color: '#ffd44d', trail: '#ffe58a', glow: true,
    desc: 'Sparkles all the way to the target. Said to be packed by moonlight.' },
  // v0.19: seven new launchers, each with its own trick (see shared/world/physics.js stepBall and the Room)
  // sticky: seconds of sticky boots (slowed) on a direct hit. skim: skips low along the snow (bounce = skips).
  // boom: loops out and back (BOOM in rules.js). life: seconds before it melts away (short range).
  // roll: lands and rolls along the ground, growing. lob: thrown on a high arc. split: shatters into that many
  // little snowballs (the hidden globebit launcher). pierce: flies on through that many people.
  // range: how far bots throw it from (and the Range bar on its card) when the arc alone would mislead.
  goo: { id: 'goo', name: 'Gumdrop Goo Blaster', rarity: 'uncommon', dmg: 12, speed: 28, grav: 14, cd: 0.5, clip: 6, reload: 1.2, r: 0.15, sticky: 1.6, color: '#6fd65a',
    desc: 'Fires squishy gumdrops. A hit gives your target sticky boots for a moment, so they slow right down.' },
  puck: { id: 'puck', name: 'Ice Puck Skipper', rarity: 'uncommon', dmg: 17, speed: 30, grav: 16, cd: 0.6, clip: 5, reload: 1.2, r: 0.17, bounce: 5, skim: true, color: '#cfeeff',
    desc: 'Flat ice pucks that skip along the snow like stones across a pond. Tricky to jump over!' },
  boomerang: { id: 'boomerang', name: 'Snowflake Boomerang', rarity: 'rare', dmg: 20, speed: 24, grav: 14, cd: 0.8, clip: 3, reload: 1.3, r: 0.2, boom: true, range: 16, color: '#e8f7ff', trail: '#9fdcff',
    desc: 'A spinning snowflake that swoops out in a loop and comes back. Catch it to keep your throw!' },
  fan: { id: 'fan', name: 'Gusty Fan', rarity: 'rare', dmg: 4, speed: 20, grav: 2, cd: 0.9, clip: 4, reload: 1.4, r: 0.24, count: 7, spread: 7, life: 0.42, knock: 2.4, range: 7, color: '#f2f9ff',
    desc: 'A big whoosh of powder that pushes everyone in front of you back. Short range, great near ledges.' },
  roller: { id: 'roller', name: 'Avalanche Roller', rarity: 'epic', dmg: 16, speed: 17, grav: 18, cd: 1.3, clip: 2, reload: 1.7, r: 0.26, splash: 1.2, knock: 3, roll: true, range: 22, color: '#ffffff',
    desc: 'Lands and rolls along the ground, growing bigger as it goes and faster downhill. Jump over it!' },
  globe: { id: 'globe', name: 'Snow Globe Lobber', rarity: 'epic', dmg: 22, speed: 19, grav: 20, cd: 1.2, clip: 2, reload: 1.6, r: 0.24, splash: 1.4, lob: true, split: 6, range: 20, color: '#bfe6ff',
    desc: 'Lobs a snow globe high over walls. It shatters into six little snowballs that hop out in a ring.' },
  // v0.21: stream: fires a steady spray while held (tiny damage per puff, crits never, a soft push instead of a
  // knock-back; Room.streamHit). Puffs melt away after life seconds.
  blower: { id: 'blower', name: 'Snow Blower', rarity: 'epic', dmg: 3, speed: 20, grav: 3, cd: 0.1, clip: 36, reload: 1.6, r: 0.3, spread: 5, life: 0.38, range: 7, stream: true, color: '#eef8ff',
    desc: 'Hold it down and it roars out a gusty cone of powder, pushing back anyone in front of you. Keep someone in it and they get snowed in. Short range!' },
  comet: { id: 'comet', name: 'Aurora Comet', rarity: 'legendary', dmg: 30, speed: 46, grav: 5, cd: 0.9, clip: 4, reload: 1.5, r: 0.18, pierce: 2, color: '#7dffd4', trail: '#b56bff',
    desc: 'A shimmering comet that flies straight through the first two people it hits and keeps on going.' },
  santa: { id: 'santa', name: "Santa's Secret Launcher", rarity: 'mythic', dmg: 26, speed: 31, grav: 14, cd: 0.34, clip: 12, reload: 0.9, r: 0.23, splash: 2.2, bounce: 1, magic: true, color: '#ffffff', trail: '#ff4d6d', glow: true,
    desc: 'Nobody knows how it got out of the workshop. Rapid, bouncy, splashy, and its magic sparkles warm up your friends.' },
  // the six little snowballs a Snow Globe shatters into (never held, never found)
  // Jack Frost's own (the boss of the Icebound Workshop; never found or owned): frost-paint snowballs in a glittering ice shell
  boulder: { id: 'boulder', name: 'Yeti Boulder', rarity: 'common', dmg: 16, speed: 21, grav: 14, cd: 0.1, clip: 999, reload: 1, r: 0.78, splash: 2.4, knock: 5, hidden: true, color: '#f4f8ff', desc: '' },
  icicle: { id: 'icicle', name: 'Frost Flick', rarity: 'common', dmg: 9, speed: 28, grav: 8, cd: 0.1, clip: 999, reload: 1, r: 0.17, hidden: true, color: '#bfe9ff', trail: '#8fd8ff', desc: '' },
  globebit: { id: 'globebit', name: 'Snow Globe Shard', rarity: 'common', dmg: 9, speed: 8, grav: 16, cd: 1, clip: 1, reload: 1, r: 0.11, bounce: 1, hop: true, hidden: true, color: '#e6f6ff', desc: '' },
};
// Launchers you can find, by rarity (loot tables can ask for 'a rare one'; see resolveLoot in the Room).
export const POOLS = {};
for (const W of Object.values(LAUNCHERS)) if (!W.hidden && W.id !== 'snowball') (POOLS[W.rarity] ||= []).push(W.id);
// How far a launcher really reaches (bots and item cards): its own range if it has one, else the arc's.
export function launcherRange(W) { return W.range || Math.min(36, (W.speed * W.speed) / Math.max(W.grav, 4) * 0.8); }

export const CONSUMABLES = {
  cocoa: { id: 'cocoa', name: 'Hot Cocoa', desc: 'Restores 60 warmth.', heal: 60, max: 5, price: 12 },
  candy: { id: 'candy', name: 'Candy Cane', desc: 'Zoom! Run 40% faster for 6 seconds.', dur: 6, max: 5, price: 10 },
  mallow: { id: 'mallow', name: 'Marshmallow Shield', desc: 'A squishy shield blocks the next 3 hits for 8 seconds.', dur: 8, hits: 3, max: 3, price: 16 },
};

// Cosmetics: hats are rendered procedurally (client/js/assets/procedural/cosmetics.js)
export const COSMETICS = {
  hat_default: { id: 'hat_default', slot: 'hat', name: 'Signature Look', unlock: 'start' },
  hat_beanie: { id: 'hat_beanie', slot: 'hat', name: 'Cozy Beanie', unlock: 'start' },
  hat_pompom: { id: 'hat_pompom', slot: 'hat', name: 'Pom-Pom Hat', unlock: 'Welcome quest' },
  hat_earmuffs: { id: 'hat_earmuffs', slot: 'hat', name: 'Fluffy Earmuffs', unlock: 'Level 2', level: 2 },
  hat_santa: { id: 'hat_santa', slot: 'hat', name: 'Red Holiday Hat', unlock: 'Level 3', level: 3 },
  hat_tophat: { id: 'hat_tophat', slot: 'hat', name: 'Dapper Top Hat', unlock: 'Level 4', level: 4, price: 120 },
  hat_antlers: { id: 'hat_antlers', slot: 'hat', name: 'Twinkle Antlers', unlock: 'Toy shop', price: 150 },
  hat_crown: { id: 'hat_crown', slot: 'hat', name: 'Icicle Crown', unlock: 'Level 6', level: 6 },
  hat_bells: { id: 'hat_bells', slot: 'hat', name: "Tinsel's Twelve-Bell Hat", unlock: 'Quest: The Icebound Workshop' },
  hat_trapper: { id: 'hat_trapper', slot: 'hat', name: "Bjorn's Trapper Hat", unlock: 'Quest: Footprints in the Snow' },
  hat_pan: { id: 'hat_pan', slot: 'hat', name: 'Saucepan Helmet', unlock: 'Quest: New Faces in the Snow' },
  hat_star: { id: 'hat_star', slot: 'hat', name: 'Star of the Great Tree', unlock: 'Light the Great Tree' },
  scarf_red: { id: 'scarf_red', slot: 'scarf', name: 'Cranberry Scarf', color: '#e8364f', unlock: 'start' },
  scarf_green: { id: 'scarf_green', slot: 'scarf', name: 'Pine Scarf', color: '#2fa45a', unlock: 'start' },
  scarf_blue: { id: 'scarf_blue', slot: 'scarf', name: 'Glacier Scarf', color: '#3d9bff', unlock: 'start' },
  scarf_gold: { id: 'scarf_gold', slot: 'scarf', name: 'Tinsel Scarf', color: '#ffc93c', unlock: 'Level 3', level: 3 },
  scarf_rainbow: { id: 'scarf_rainbow', slot: 'scarf', name: 'Aurora Scarf', color: '#b56bff', unlock: 'Level 5', level: 5, price: 90 },
  // earned through achievements (shared/content/progression.js) or bought with coins earned by playing
  hat_party: { id: 'hat_party', slot: 'hat', name: 'Party Hat', unlock: 'Achievement: Cold Front' },
  hat_propeller: { id: 'hat_propeller', slot: 'hat', name: 'Propeller Beanie', unlock: 'Achievement: Bonk!' },
  hat_wizard: { id: 'hat_wizard', slot: 'hat', name: 'Snow Wizard Hat', unlock: 'Achievement: Streak Breaker' },
  hat_champ: { id: 'hat_champ', slot: 'hat', name: "Champion's Crown", unlock: 'Achievement: Champion' },
  hat_fishbowl: { id: 'hat_fishbowl', slot: 'hat', name: 'Fishbowl Hat', unlock: 'Find all 8 glass fish' },
  hat_hockey: { id: 'hat_hockey', slot: 'hat', name: 'Hockey Helmet', unlock: 'Achievement: Waddle Gardens Champion' },
  hat_climber: { id: 'hat_climber', slot: 'hat', name: 'Climber\'s Helmet', unlock: 'Find all 12 giant humbugs' },
  hat_goldhat: { id: 'hat_goldhat', slot: 'hat', name: 'Golden Builder Helmet', unlock: 'Find all 10 sky-high presents' },
  hat_hardhat: { id: 'hat_hardhat', slot: 'hat', name: 'Builder Helmet', unlock: 'Achievement: Architect' },
  hat_cookie: { id: 'hat_cookie', slot: 'hat', name: 'Cookie Beret', unlock: 'Achievement: Cookie Crumbler' },
  hat_miner: { id: 'hat_miner', slot: 'hat', name: "Mole Miner's Lamp", unlock: 'Achievement: Boop!' },
  hat_tower: { id: 'hat_tower', slot: 'hat', name: 'Tower of Hats', unlock: 'Achievement: Hold On to Your Hats' },
  hat_tiara: { id: 'hat_tiara', slot: 'hat', name: 'Snowflake Tiara', unlock: 'Achievement: Treasure Hunter' },
  hat_bobble: { id: 'hat_bobble', slot: 'hat', name: 'Giant Bobble Hat', unlock: 'Achievement: Snow Veteran' },
  scarf_candy: { id: 'scarf_candy', slot: 'scarf', name: 'Candy Stripe Scarf', color: '#ff4d6d', stripe: '#ffffff', unlock: 'Achievement: On a Roll' },
  scarf_mint: { id: 'scarf_mint', slot: 'scarf', name: 'Peppermint Scarf', color: '#3ddc97', stripe: '#ffffff', unlock: 'Achievement: Warm Heart' },
  scarf_aurora: { id: 'scarf_aurora', slot: 'scarf', name: 'Northern Lights Scarf', color: '#7dffd4', stripe: '#b56bff', unlock: 'Achievement: Star Player' },
  scarf_midnight: { id: 'scarf_midnight', slot: 'scarf', name: 'Midnight Scarf', color: '#2b2f6b', stripe: '#ffd23f', unlock: 'Toy shop', price: 70 },
  scarf_skyglass: { id: 'scarf_skyglass', slot: 'scarf', name: 'Skyglass Scarf', color: '#1f5f7a', stripe: '#7ff0c8', unlock: 'Find 3 glass fish' },
  scarf_floe: { id: 'scarf_floe', slot: 'scarf', name: 'Old Floe\'s Best Scarf', color: '#2a5fb0', stripe: '#ffb45e', unlock: 'Quest: The Lake Above the Lake' },
  scarf_humbug: { id: 'scarf_humbug', slot: 'scarf', name: 'Humbug Scarf', color: '#3b2a4a', stripe: '#fff3df', unlock: 'Find 4 giant humbugs' },
  scarf_rope: { id: 'scarf_rope', slot: 'scarf', name: 'Climbing Rope Scarf', color: '#ff8a3d', stripe: '#ffe08a', unlock: 'Quest: The Mountain That Says No' },
  scarf_sky: { id: 'scarf_sky', slot: 'scarf', name: 'Sky-High Scarf', color: '#58c4ff', stripe: '#ffffff', unlock: 'Find 6 sky-high presents' },
  scarf_flake: { id: 'scarf_flake', slot: 'scarf', name: 'Snowflake Scarf', color: '#ffe08a', stripe: '#ffffff', unlock: 'Find 15 golden snowflakes' },
  scarf_explorer: { id: 'scarf_explorer', slot: 'scarf', name: 'Explorer Scarf', color: '#2f8f6a', stripe: '#ffd23f', unlock: 'Achievement: Off the Beaten Path' },
  scarf_lantern: { id: 'scarf_lantern', slot: 'scarf', name: 'Lantern Scarf', color: '#ff9e3d', stripe: '#ffe7a3', unlock: 'Achievement: Team Spirit' },
  hat_station: { id: 'hat_station', slot: 'hat', name: 'Whoosh Crew Cap', unlock: 'Quest: Lost Property' },
  hat_copilot: { id: 'hat_copilot', slot: 'hat', name: "Co-Pilot's Goggles", unlock: 'Quest: Round Up the Reindeer' },
  hat_driver: { id: 'hat_driver', slot: 'hat', name: "Santa's Spare Driving Cap", unlock: 'Quest: The Big Delivery' },
  scarf_sleigh: { id: 'scarf_sleigh', slot: 'scarf', name: 'Sleigh Driver Scarf', color: '#c8303f', stripe: '#f3bd3a', unlock: 'Achievement: Every House in the Kingdom' },
  scarf_keeper: { id: 'scarf_keeper', slot: 'scarf', name: "Grumbleton's Knitted Scarf", color: '#24427c', stripe: '#f6ecd6', unlock: 'Quest: The Lighthouse Keeper' },
  // the road (v0.42): something new to wear all the way up to level 30 (shared/content/road.js), and Santa's twelve gifts
  scarf_plum: { id: 'scarf_plum', slot: 'scarf', name: 'Sugarplum Scarf', color: '#a04be0', stripe: '#ffd9f5', unlock: 'Level 7', level: 7 },
  scarf_ember: { id: 'scarf_ember', slot: 'scarf', name: 'Fireside Scarf', color: '#ff7a3d', stripe: '#ffd23f', unlock: 'Level 12', level: 12 },
  scarf_frost: { id: 'scarf_frost', slot: 'scarf', name: 'Frostweave Scarf', color: '#bfe9ff', stripe: '#3d7bff', unlock: 'Level 16', level: 16 },
  scarf_comet: { id: 'scarf_comet', slot: 'scarf', name: 'Comet Scarf', color: '#22336f', stripe: '#7fd4ff', unlock: 'Level 22', level: 22 },
  scarf_legend: { id: 'scarf_legend', slot: 'scarf', name: 'Scarf of Legends', color: '#ffc93c', stripe: '#ffffff', unlock: 'Level 28', level: 28 },
  scarf_gift: { id: 'scarf_gift', slot: 'scarf', name: 'Twelve Nights Scarf', color: '#1f6f4a', stripe: '#e8364f', unlock: "Santa's 8th gift" },
  // snowball trails: colours the sparkles your snowballs leave behind
  trail_ember: { id: 'trail_ember', slot: 'trail', name: 'Fireside Trail', colors: ['#ff9e3d', '#ffd23f', '#ff6b4d'], unlock: 'Level 8', level: 8 },
  trail_mint: { id: 'trail_mint', slot: 'trail', name: 'Spearmint Trail', colors: ['#3ddc97', '#ffffff', '#9ff5d0'], unlock: 'Level 10', level: 10 },
  trail_plum: { id: 'trail_plum', slot: 'trail', name: 'Sugarplum Trail', colors: ['#c67bff', '#ff8fd0', '#ffffff'], unlock: 'Level 15', level: 15 },
  trail_comet: { id: 'trail_comet', slot: 'trail', name: 'Comet Trail', colors: ['#ffffff', '#7fd4ff', '#4d6bff'], unlock: 'Level 20', level: 20 },
  trail_aurora: { id: 'trail_aurora', slot: 'trail', name: 'Northern Lights Trail', colors: ['#7dffd4', '#b56bff', '#4dabff'], unlock: 'Level 25', level: 25 },
  trail_gift: { id: 'trail_gift', slot: 'trail', name: 'Wrapping Paper Trail', colors: ['#e8364f', '#2fa45a', '#ffffff'], unlock: "Santa's 4th gift" },
  trail_skyglass: { id: 'trail_skyglass', slot: 'trail', name: 'Glass Fish Trail', colors: ['#7ff0e0', '#ff9f5a', '#d8f6ff'], unlock: 'Find 5 glass fish' },
  trail_humbug: { id: 'trail_humbug', slot: 'trail', name: 'Peppermint Trail', colors: ['#fff3df', '#5b3f73', '#9fe8d8'], unlock: 'Find 8 giant humbugs' },
  trail_sparkle: { id: 'trail_sparkle', slot: 'trail', name: 'Twinkle Trail', colors: ['#fff6c8', '#ffffff'], unlock: 'Toy shop', price: 100 },
  trail_stars: { id: 'trail_stars', slot: 'trail', name: 'Starlight Trail', colors: ['#ffd23f', '#fff1a8'], unlock: 'Achievement: Critical Mass' },
  trail_rainbow: { id: 'trail_rainbow', slot: 'trail', name: 'Rainbow Trail', colors: ['#ff4d6d', '#ffd23f', '#3ddc84', '#4dabff', '#b56bff'], unlock: 'Achievement: Decorated' },
  trail_frost: { id: 'trail_frost', slot: 'trail', name: 'Frost Trail', colors: ['#7fd4ff', '#e6f7ff'], unlock: 'Achievement: Regular' },
  trail_candy: { id: 'trail_candy', slot: 'trail', name: 'Candy Cane Trail', colors: ['#ff4d6d', '#ffffff'], unlock: 'Achievement: Maxed Out' },
  trail_glitter: { id: 'trail_glitter', slot: 'trail', name: 'Golden Glitter Trail', colors: ['#ffd23f', '#ffe9a6', '#ffffff'], unlock: 'Find 5 golden snowflakes' },
  trail_sleigh: { id: 'trail_sleigh', slot: 'trail', name: 'Sleigh Dust Trail', colors: ['#ffd23f', '#ff6b7d', '#fff6d8'], unlock: 'Achievement: Three Star Night' },
  // boards and skis (v0.44): won with medals on Mount Marzipan (looks only: client/js/assets/procedural/slopes.js)
  ride_peppermint: { id: 'ride_peppermint', slot: 'ride', name: 'Peppermint Stripe', unlock: '3 medals on Mount Marzipan' },
  ride_aurora: { id: 'ride_aurora', slot: 'ride', name: 'Northern Lights', unlock: '7 medals on Mount Marzipan' },
  ride_cocoa: { id: 'ride_cocoa', slot: 'ride', name: 'Hot Cocoa', unlock: '12 medals on Mount Marzipan' },
  ride_comet: { id: 'ride_comet', slot: 'ride', name: 'Comet', unlock: '18 medals on Mount Marzipan' },
  ride_humbug: { id: 'ride_humbug', slot: 'ride', name: 'Humbug', unlock: '24 medals on Mount Marzipan' },
  ride_gold: { id: 'ride_gold', slot: 'ride', name: 'Solid Gold', unlock: 'All 28 medals on Mount Marzipan' },
  ride_zigzag: { id: 'ride_zigzag', slot: 'ride', name: 'Ziggy Special', unlock: "Quest: Downhill From Here" },
  // The Family Pack (v0.46, pack.js): the one thing that's sold. Looks only, like everything else here
  hat_gingerhouse: { id: 'hat_gingerhouse', slot: 'hat', name: 'Gingerbread House Hat', unlock: 'Family Pack', pack: 'family' },
  hat_mug: { id: 'hat_mug', slot: 'hat', name: 'Cocoa Mug Hat', unlock: 'Family Pack', pack: 'family' },
  hat_train: { id: 'hat_train', slot: 'hat', name: 'Toy Train Hat', unlock: 'Family Pack', pack: 'family' },
  hat_drum: { id: 'hat_drum', slot: 'hat', name: 'Drum Major Hat', unlock: 'Family Pack', pack: 'family' },
  scarf_ginger: { id: 'scarf_ginger', slot: 'scarf', name: 'Gingerbread Scarf', color: '#b8652c', stripe: '#fff4e2', unlock: 'Family Pack', pack: 'family' },
  scarf_toymaker: { id: 'scarf_toymaker', slot: 'scarf', name: "Toymaker's Scarf", color: '#177a78', stripe: '#ffcf4a', unlock: 'Family Pack', pack: 'family' },
  trail_gumdrop: { id: 'trail_gumdrop', slot: 'trail', name: 'Gumdrop Trail', colors: ['#ff5d7a', '#ffb03a', '#5fd68a', '#58b8ff', '#c78bff'], unlock: 'Family Pack', pack: 'family' },
  trail_crumbs: { id: 'trail_crumbs', slot: 'trail', name: 'Cookie Crumb Trail', colors: ['#e39a4c', '#fff1d6', '#b8652c'], unlock: 'Family Pack', pack: 'family' },
  fin_gumdrops: { id: 'fin_gumdrops', slot: 'fin', name: 'Gumdrop Shower', fx: 'gumdrops', unlock: 'Family Pack', pack: 'family' },
  ride_ginger: { id: 'ride_ginger', slot: 'ride', name: 'Iced Gingerbread', unlock: 'Family Pack', pack: 'family' },
  ride_toymaker: { id: 'ride_toymaker', slot: 'ride', name: "Toymaker's Own", unlock: 'Family Pack', pack: 'family' },
  title_toymaker: { id: 'title_toymaker', slot: 'title', name: 'Toymaker', unlock: 'Family Pack', pack: 'family' },
  trail_moon: { id: 'trail_moon', slot: 'trail', name: 'Moonbeam Trail', colors: ['#bcd6ff', '#f2f7ff', '#8fb4ff'], unlock: 'Moonlight gifts (night trail)' },
  // freeze finishers: the burst that plays when you freeze someone
  fin_confetti: { id: 'fin_confetti', slot: 'fin', name: 'Confetti Pop', fx: 'confetti', unlock: 'Achievement: Payback' },
  fin_fireworks: { id: 'fin_fireworks', slot: 'fin', name: 'Mini Fireworks', fx: 'fireworks', unlock: 'Achievement: Unstoppable' },
  fin_aurora: { id: 'fin_aurora', slot: 'fin', name: 'Aurora Swirl', fx: 'aurora', unlock: 'Achievement: Chief Chiller' },
  fin_snowglobe: { id: 'fin_snowglobe', slot: 'fin', name: 'Snow Globe', fx: 'globe', unlock: 'Toy shop', price: 140 },
  // titles: shown under your name
  title_snow: { id: 'title_snow', slot: 'title', name: 'Royal Snowballer', unlock: 'Level 9', level: 9 },
  title_captain: { id: 'title_captain', slot: 'title', name: 'Snowball Captain', unlock: 'Level 13', level: 13 },
  title_knight: { id: 'title_knight', slot: 'title', name: 'Frost Knight', unlock: 'Level 18', level: 18 },
  title_wizard: { id: 'title_wizard', slot: 'title', name: 'Winter Wizard', unlock: 'Level 24', level: 24 },
  title_living: { id: 'title_living', slot: 'title', name: 'Legend of the Kingdom', unlock: 'Level 30', level: 30 },
  title_gift: { id: 'title_gift', slot: 'title', name: 'Twelve Nights', unlock: "Santa's 12th gift" },
  title_rookie: { id: 'title_rookie', slot: 'title', name: 'Rookie', unlock: 'Achievement: Brr-illiant!' },
  title_scholar: { id: 'title_scholar', slot: 'title', name: 'Snowball Scholar', unlock: 'Achievement: Snowball Scholar' },
  title_iceage: { id: 'title_iceage', slot: 'title', name: 'Ice Age', unlock: 'Achievement: Ice Age' },
  title_sharp: { id: 'title_sharp', slot: 'title', name: 'Sharpshooter', unlock: 'Achievement: Sharpshooter' },
  title_untouch: { id: 'title_untouch', slot: 'title', name: 'Untouchable', unlock: 'Achievement: Untouchable' },
  title_storm: { id: 'title_storm', slot: 'title', name: 'Snowstorm', unlock: 'Achievement: Snowstorm' },
  title_cocoa: { id: 'title_cocoa', slot: 'title', name: 'Cocoa Hero', unlock: 'Achievement: Cocoa Hero' },
  title_wrangler: { id: 'title_wrangler', slot: 'title', name: 'Imp Wrangler', unlock: 'Achievement: Imp Wrangler' },
  title_lucky: { id: 'title_lucky', slot: 'title', name: 'Lucky Star', unlock: 'Achievement: Lucky Star' },
  title_bounty: { id: 'title_bounty', slot: 'title', name: 'Bounty Hunter', unlock: 'Achievement: Bounty Hunter' },
  title_mittens: { id: 'title_mittens', slot: 'title', name: 'Iron Mittens', unlock: 'Achievement: Iron Mittens' },
  title_rescue: { id: 'title_rescue', slot: 'title', name: 'Rescue Squad', unlock: 'Achievement: Rescue Squad' },
  title_top: { id: 'title_top', slot: 'title', name: 'Top of the World', unlock: 'Ring the bell on Mount Humbug' },
  title_glide: { id: 'title_glide', slot: 'title', name: 'Look, No Sled', unlock: 'Achievement: The Scenic Route' },
  title_powder: { id: 'title_powder', slot: 'title', name: 'Powder Hound', unlock: 'Achievement: First Tracks' },
  title_hat: { id: 'title_hat', slot: 'title', name: 'Hat-Trick Hero', unlock: 'Achievement: Hats Off' },
  title_goalie: { id: 'title_goalie', slot: 'title', name: 'Goalie\'s Nightmare', unlock: 'Achievement: Top of the Net' },
  title_trick: { id: 'title_trick', slot: 'title', name: 'Trickster', unlock: 'Achievement: Showing Off' },
  title_deep: { id: 'title_deep', slot: 'title', name: 'Cave Dweller', unlock: 'Achievement: Mind Your Head' },
  title_builder: { id: 'title_builder', slot: 'title', name: 'Snow Architect', unlock: 'Find 3 sky-high presents' },
  title_flakes: { id: 'title_flakes', slot: 'title', name: 'Snowflake Seeker', unlock: 'Find all 20 golden snowflakes' },
  title_secret: { id: 'title_secret', slot: 'title', name: 'Secret Keeper', unlock: 'Find all 6 secret spots' },
  title_bounce: { id: 'title_bounce', slot: 'title', name: 'Sky Bouncer', unlock: 'Achievement: Sky High' },
  title_star: { id: 'title_star', slot: 'title', name: 'Star Catcher', unlock: 'Achievement: Magic Together' },
  title_guest: { id: 'title_guest', slot: 'title', name: 'Guest of Honour', unlock: 'Quest: The Last Guest' },
  title_santa: { id: 'title_santa', slot: 'title', name: "Santa's Right Hand", unlock: 'Achievement: Right Down the Chimney' },
  title_night: { id: 'title_night', slot: 'title', name: 'Night Owl', unlock: 'Achievement: Moonlit Wanderer' },
};
// Character mastery rewards: an Aurora colour set and two titles per character.
for (const c of PLAYABLE) {
  const n = CHARACTERS[c].name;
  COSMETICS['pal_' + c] = { id: 'pal_' + c, slot: 'pal', char: c, name: n + ' Aurora colours', unlock: n + ' mastery 2' };
  COSMETICS['title_pro_' + c] = { id: 'title_pro_' + c, slot: 'title', name: n + ' Pro', unlock: n + ' mastery 3' };
  COSMETICS['title_legend_' + c] = { id: 'title_legend_' + c, slot: 'title', name: n + ' Legend', unlock: n + ' mastery 5' };
}

export const STARTER = {
  launchers: ['snowball'],
  consumables: { cocoa: 1, candy: 1, mallow: 0 },
  cosmetics: ['hat_default', 'hat_beanie', 'scarf_red', 'scarf_green', 'scarf_blue'],
};

// Weighted loot tables. Entries: [weight, reward]
// reward: {launcher}|{pool}|{consumable, qty}|{coins}|{cosmetic}|{pet}
// {pool: 'rare'} is "a rare launcher": the Room picks one you haven't got yet when it can (resolveLoot), so
// the same few launchers don't keep turning up (v0.19). Presents give launchers less often than they used to.
export const LOOT = {
  present: [
    [34, { coins: 8 }], [24, { consumable: 'cocoa', qty: 1 }], [18, { consumable: 'candy', qty: 1 }], [10, { consumable: 'mallow', qty: 1 }],
    [9, { pool: 'uncommon' }], [5, { pool: 'rare' }],
  ],
  chest_wood: [
    [30, { coins: 25 }], [30, { pool: 'uncommon' }], [28, { pool: 'rare' }], [12, { pool: 'epic' }],
  ],
  chest_gold: [
    [26, { coins: 60 }], [26, { pool: 'rare' }], [34, { pool: 'epic' }], [12, { pool: 'legendary' }], [2, { pet: 'miniyeti' }],
  ],
  chest_crystal: [
    [30, { pool: 'epic' }], [28, { pool: 'legendary' }], [16, { coins: 120 }], [12, { pet: 'miniyeti' }], [6, { launcher: 'santa' }], [4, { cosmetic: 'hat_crown' }],
  ],
  // an Imp Chief always drops something good
  chief: [
    [44, { pool: 'epic' }], [16, { coins: 80 }], [14, { pool: 'legendary' }], [6, { launcher: 'santa' }],
  ],
  // the MVP gift at the end of a battle (earned, free; duplicate cosmetics turn into coins)
  mvp: [
    [40, { coins: 40 }], [15, { cosmetic: 'trail_sparkle' }], [15, { cosmetic: 'scarf_midnight' }], [15, { cosmetic: 'fin_snowglobe' }], [15, { coins: 60 }],
  ],
  imp: [
    [40, { coins: 6 }], [25, { consumable: 'cocoa', qty: 1 }], [15, { consumable: 'candy', qty: 1 }], [20, { pool: 'uncommon' }],
  ],
  // exploring (v0.11): hideout stashes are the best treasure in the world, so climbing up is worth it
  chest_stash: [
    [22, { coins: 90 }], [24, { pool: 'epic' }], [22, { pool: 'legendary' }], [12, { pet: 'miniyeti' }],
    [10, { consumable: 'mallow', qty: 2 }], [8, { launcher: 'santa' }],
  ],
  // Santa's golden sleigh bell: one per flyover, somewhere along the gift trail
  bell: [
    [40, { launcher: 'santa' }], [28, { coins: 150 }], [20, { pet: 'miniyeti' }], [12, { cosmetic: 'hat_crown' }],
  ],
  // the moonlight gift at the end of the night trail
  moon: [
    [30, { coins: 45 }], [26, { cosmetic: 'trail_moon' }], [16, { consumable: 'mallow', qty: 2 }], [28, { pool: 'epic' }],
  ],
  // party gifts that rain down when the room finishes an event together
  party: [
    [34, { coins: 15 }], [24, { consumable: 'cocoa', qty: 1 }], [18, { consumable: 'candy', qty: 1 }], [12, { consumable: 'mallow', qty: 1 }], [12, { pool: 'uncommon' }],
  ],
};

export function rollLoot(table, rand) {
  const t = LOOT[table];
  const total = t.reduce((s, e) => s + e[0], 0);
  let r = rand() * total;
  for (const [w, reward] of t) { if ((r -= w) <= 0) return { ...reward }; }
  return { ...t[0][1] };
}

// Build pieces snap to a 1.2 m grid (see shared/sim/build.js). w = width (local x), d = depth (local z),
// cells = footprint in grid cells [along x, along z]. A wall hides you when you crouch and leaves your head
// out when you stand to throw; a ramp climbs exactly one block.
export const BUILD_PIECES = {
  block: { id: 'block', name: 'Snow Block', short: 'Block', cost: 2, hp: 4, w: 1.2, h: 1.2, d: 1.2, cells: [1, 1] },
  wall: { id: 'wall', name: 'Snow Wall', short: 'Wall', cost: 4, hp: 8, w: 2.4, h: 1.8, d: 0.5, cells: [2, 1] },
  ramp: { id: 'ramp', name: 'Snow Ramp', short: 'Ramp', cost: 4, hp: 6, w: 2.4, h: 1.2, d: 2.4, cells: [2, 2] },
  floor: { id: 'floor', name: 'Snow Floor', short: 'Floor', cost: 3, hp: 5, w: 2.4, h: 0.3, d: 2.4, cells: [2, 2] },
  snowman: { id: 'snowman', name: 'Snowman', short: 'Snowman', cost: 6, hp: 5, w: 0.9, h: 1.9, d: 0.9, cells: [1, 1] },
  // (v0.38: these three size themselves, see shared/sim/smart.js; w, h and d here are only typical)
  steps: { id: 'steps', name: 'Snow Steps', short: 'Steps', cost: 6, hp: 12, w: 1.9, h: 2.7, d: 2.7, cells: [1, 1] },
  bridge: { id: 'bridge', name: 'Snow Bridge', short: 'Bridge', cost: 6, hp: 12, w: 2.1, h: 0.34, d: 6, cells: [1, 1] },
  bouncer: { id: 'bouncer', name: 'Bouncer', short: 'Bouncer', cost: 8, hp: 8, w: 1.9, h: 0.45, d: 1.9, cells: [1, 1] },
};
// (saved worlds keep a piece as its place in this list, so new ones go on the end)
export const BUILD_ORDER = ['block', 'wall', 'ramp', 'floor', 'snowman', 'steps', 'bridge', 'bouncer'];
// what the build bar offers: whole things first, and the single pieces behind "Blocks"
export const BUILD_MENU = ['steps', 'bridge', 'bouncer', 'fort', 'snowman', 'blocks'], BLOCK_MENU = ['block', 'wall', 'ramp', 'floor'];
// in a battle: something to duck behind, nothing big (the Room checks)
export const BATTLE_MENU = ['wall', 'block', 'ramp', 'floor'];
export const FORT = { id: 'fort', name: 'Snow Fort', short: 'Fort', cost: 14 };
export const MAX_SNOW = 30;

export function levelForXp(xp) {
  let lvl = 1, need = 120;
  while (xp >= need && lvl < 50) { xp -= need; lvl++; need = 120 + (lvl - 1) * 70; }
  return { level: lvl, into: xp, need };
}
// what each launcher's good at, in a few words (under its name when you switch to it, and in the Backpack)
export const LAUNCHER_TIPS = {
  snowball: 'Hold to pack it harder', slingshot: 'Long range, flat and straight', bauble: 'Bounces twice', popper: 'Sprays tiny pellets', candycane: 'Boings along, then bursts',
  blizzard: 'Six wild snowballs at once', precision: 'Fast and dead straight', cannon: 'Enormous, with a big splash', golden: 'Hits hard and sparkles', goo: 'Sticky: slows them right down',
  puck: 'Skips along the snow', boomerang: 'Comes back: catch it!', fan: 'Whoosh! Pushes everyone back', roller: 'Rolls along and grows', globe: 'Over walls, then pops into six',
  blower: 'Hold for a cone of powder', comet: 'Flies on through two people', santa: 'Rapid, bouncy, warms friends',
};
