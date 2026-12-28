# Snowball Kingdom

![Snowball Kingdom, a cosy snowball adventure for the whole family](assets/brand/social.png)

A cosy, kid-friendly 3D winter game for the browser. Explore a snowy Christmas village, a frosty forest with a hidden grotto, a frozen lake with fish under the ice, mountains with a sled run and a chairlift, an ice castle, and a gingerbread hamlet. Throw snowballs (nobody gets hurt: you just get chilly and turn into an ice block in a funny pose until a friend thaws you), find treasure, do quests, build snow forts, collect launchers, pets and hats, and play team battles with your family.

Everything you haven't found yet glows from far away and plays a little music box when you're close. Six secret spots wait just out of jumping reach: build up with snow, time your bounces on a springboard, ride an erupting geyser or cross the ice bridge that freezes at night. Each day has its own wonder, a trail of moonlight wisps leads somewhere new every night, Santa drops a golden bell, and every few minutes the whole room can team up for an event (a giant Snowball Star, a Snowman Parade, Lantern Lights) that ends in a big celebration.

Runs on phones, tablets and computers with touch, keyboard + mouse, or a gamepad. No download, no ads, no purchases in play, no free chat, no strangers. (There's one optional, looks-only Family Pack for grown-ups, switched off until you set it up: [docs/SELLING.md](docs/SELLING.md).)

**Play it now: <https://snowballkingdom.onrender.com>** (on a phone, tap **Get the app** on the title screen to put it on your home screen). The pages open right away. The free server that runs family worlds naps after 15 minutes without players, so playing together can take about a minute to wake up.

## Starting out

The title screen has one big **Play** button. Tap it and you're in Adventure, the open world, as a character picked for you (tap your name chip to choose another). Snowball School starts by itself; building turns up once it's done.

**Playing with family.** When the game is hosted on the server, Play opens your **family world**. Its code is four pictures (say, Penguin · Star · Mitten · Moon), shown in Menu → Family with a Share button for an invite link. Others tap **Join family** and tap the same four pictures, or open the link. The code stays the same on that device, so the family world is always in the same place; it stays open while anyone is in it. Menu → Family lists who's here, with **Go to** to hop next to them. There is no matchmaking with strangers.

**Battles start from the world.** In front of Glacier Keep there's a red and a blue circle. Stand in one: a 20-second countdown starts (4 seconds once everyone in the world is on a circle). The panel at the top picks the game (Battle, Capture, Freeze Tag) and has **Call everyone**, a battle horn that gives everyone a card with a one-tap Go. When the countdown ends, everyone on the circles goes to a private battle room on their circle's team; labelled bots fill the empty spots. When it ends you're back at the circles. Anyone who steps on a circle while a battle is on can join it.

## Controls

**Phones and tablets: two thumb pads, and the rest of the screen turns the camera.**

| | Move pad (bottom left) | Action pad (bottom right) | Middle and top of the screen |
|---|---|---|---|
| Drag / swipe | Move: the further you push, the faster you go (a creep near the centre, a run at the edge; on a sled a comfortable push is full speed, faster than a sprint) | Slow drag looks around | Turn the camera any way |
| Tap | Talk / open things | Throw (aims at the enemy in the red brackets) | Tap an enemy to lock on to them |
| Hold | | Pack it harder, let go to throw (drag while holding to aim) | |
| Double-tap | Special power | | |
| Swipe up | | Jump (again in the air: flip) | |
| Swipe down | | Slide (dodges snowballs as it starts; jump mid-slide for a long jump). Standing still in Adventure: hop on or off your sled | |
| Swipe down and hold | | Block (mittens up) until you let go | |
| Swipe left / right | | Dodge roll | |
| Pinch (two fingers) | | | Camera in or out (all the way in: first person; pinch back out to leave it) |
| While frozen | Tap fast anywhere to wiggle free sooner | | |

Some buildings have their doors open: walk into **Holly Cottage**, **Tinker's Toy Shop** and **Santa's Toy Works** (each has a chest inside).

New players get **Snowball School** the first time they enter Adventure: a coach teaches each gesture by having you do it (an animated finger shows where), ending with a target to hit; Menu → How to play runs it again. **Full screen:** the corner button on the title screen (and in the game menu's header, or the pause menu on a computer) hides the browser bars on Android phones, tablets and computers. iPhones don't allow it for web pages: Share → Add to Home Screen opens the game without the browser bars instead. Settings → **Frame rate** picks **60 fps** (the battery saver, the default on phones) or **120 fps** (smoothest on a 120 Hz screen).

Besides the two faint pads, the screen shows a slim warmth bar (tap: drink cocoa), a small launcher chip (tap: switch), a power-ready light, a quest chip ("Imps 3/6", tap: the whole quest) and one menu button (Go to, backpack, emotes, map, scores, quests, build, sled, camera, settings, how to play, leave). Settings → "Swap thumbs" mirrors the pads. The camera helps on touch: it keeps your locked-on target in view and swings behind you as you run (Settings → "Camera follows you"; "Lock-on aiming"). Settings → "Camera distance" picks Close, Normal (the default) or Far, and a pinch fine-tunes it in game; on a computer, Ctrl + mouse wheel or a trackpad pinch does the same.

**Keyboard + mouse:** WASD move · mouse look · click throw (hold to pack harder) · Space jump · Shift sprint · C crouch · Ctrl slide · F block (hold) · double-tap A/D dodge roll · Q power · E interact · R reload/scoop · G sled · B build · Tab scores · M map · Esc menu. Gamepads work too.

## Play it locally

```bash
node server/index.js        # or: npm start
# open http://localhost:3000
```

Requires Node 20+ and **no `npm install`**: the server, WebSocket layer and 3D engine are all dependency-free.

## Put it online (Render) and on your phone

1. Push this folder to a GitHub repository.
2. In Render: **New → Blueprint**, pick the repo, **Apply**. `render.yaml` creates one web service (the free plan works).
3. Open the service address. Play opens your family world; others join with its four pictures; the castle circles start online battles.
4. On a phone, tap **Get the app** on the title screen (Android: Install; iPhone: Share → Add to Home Screen). It opens full screen from its own icon.

Step by step, custom domains, the free plan's sleep, and app stores: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## What's in the game (v0.21)

| Area | Highlights |
|---|---|
| Modes | Adventure (free roam, quests, imps), Snowball Battle (4v4 deathmatch: freeze the other team 12 times, or have been frozen less when time runs out; overtime on a tie), Capture the Present, Freeze Tag |
| Movement | Walk, sprint, crouch (hold the move pad still; a smaller target), double jump with a flip, slide, dodge roll, long jump, sledding, ice skating |
| Battle arena | Glacier Keep, an enclosed concentric ice castle: base yards, flank lanes, inner ward, wall-walks with battlements, the keep roof, snow geysers; a clear score bar, callouts and an end-of-match scoreboard with medals |
| Characters | Jingle the Elf, Snowby the Snowman, Tumble the Yeti, Waddles the Penguin, Gingersnap the Gingerbread Kid, Sprinkles the Reindeer, each with stats and a special ability. v0.8 models: big glossy eyes, brows and smiles, mittens, curled elf shoes, a stylised tufted yeti, piped icing, baked soft shading in the creases, and bouncy ears, tails and hat tips. v0.21: planted feet and a bouncy run, whole-body throws, hits that rock them, blinks, eyes that look at you, expressions and idle fidgets |
| Combat | Throw with the hand nearest the crosshair (right normally, left when peeking round the left of cover, leaning out if needed); blocking with Perfect Blocks; stamina for dodges and blocks that refills by itself; arcing snowballs, hold-to-charge throws, splash, bounce, multi-shot, warmth meter, snow piling up on you, ice-block freezing, team thaws, campfires. **Critical hits** (head bonks, counters, launcher perks), **Perfect Dodge** (slow-mo, warmth, a counter-crit), **freeze streaks** (On a Roll, Unstoppable, Snowstorm, Legendary) and streak breakers |
| Gear | 18 launchers from Common to Mythic, each with a signature perk and an item card (v0.21 added the Snow Blower, a spray you hold down that pushes people back and snows them in; v0.19 added a gumdrop goo blaster, a skipping ice puck, a catchable snowflake boomerang, a pushing flurry fan, a growing avalanche roller, a shattering snow globe and a comet that flies through people); the big card shows only the first time you get each; in Adventure, duplicates power a launcher up to 5 stars (+8% damage each); rarity light beams over good loot; hot cocoa, candy canes, marshmallow shields |
| World | 12 areas in a world 300 m across and 480 m north to south, and the land carries on past the edge (drifts, a forest you can't get through, mountain ranges in the haze); 29 treasure chests, 57 respawning presents, 20 golden snowflakes, 5 star shards, Santa's gift-dropping flyovers, day/night with aurora, weather |
| Look | Natural lighting: filmic tone curve, soft shadows, snow that bounces light, lamps and campfires that light the ground at night, packed-ice block walls, contact shading |
| Story and delves (v0.22) | The Melted Invitation, chapter 1: Santa, Mrs. Claus, Tinsel and Nutmeg in the Toy Works; Tinsel's quest down through a frosted door into The Icebound Workshop (frozen belts, a ribbon cannon stuck in ice, three cold boilers) and a boss fight with Jack Frost (ice copies, a rink, warm vents), who escapes and drops a scrap of an old invitation |
| Story, chapter 2 (v0.24) | Big Bjorn Bramblebeard's lumber camp by the chairlift (Maple the moose, the cabin, sled-sized footprints to a steaming cave); his quest into Thunderpaw's Hollow: Frost Imps across a gorge until Bjorn fells a pine for a bridge, goats kicking snowslides down a slope, springboards up a shaft, an icy ledge; and Thunderpaw, a cottage-sized grumpy yeti who throws boulders that shatter into Giant Snowballs and stomps out snow waves, until you pop the ice plugs on his hot spring and he cheers up (the biggest hug in the North) |
| Story, chapter 3 (v0.31) | Captain Barnacle Grumbleton, a sleepy walrus, on Frostwatch Overlook: pack his igloo with snowballs and borrow his ice boat. The Lighthouse Climb: Bop Seals that knock your snowballs on to hidden bells, a spiral staircase of runaway barrels, his den full of tiny scarves, and Gullible, a giant frosted seagull who thinks the frozen lamp is a fish: let him crack the ice himself. Then race the Waddle Gang down the Fjord Run (with your family too) to win back the foghorn, and the third scrap of the invitation |
| Story, chapter 4 (v0.32) | Jack Frost's blizzard blew Santa's eight reindeer all over Snowball Kingdom, and Pip, the youngest, can't fly up to look for them. Round them up on foot, each with a game that suits them (chase Dasher down the sled run, skate with Dancer, find Vixen's bush, tag Blitzen between flashes...), then ride Pip through the starfall on Starlight Night, over the whole of Snowball Kingdom, on his very first flight. The Stables, the hay loft, the fourth scrap, and Nutmeg works out what the scraps are |
| Building made easy, and ten sky-high presents (v0.38) | Pick steps, a bridge, a bouncer or a fort, look where you want it, tap once: it sizes itself and builds itself. Ten golden presents sit on top of things too tall to jump on |
| The Whoosh, the penguins' underground (v0.37) | Six holes in the ice joined up by ice slides: loops, corkscrews, jumps and forks (lean left or right), six caverns to find, lost things to bring back, and a different hole to pop out of |
| Help when you're stuck (v0.36) | The menu says what to do now and how; a hint drifts in if you've been stuck a while, in the voice of whoever's helping you; launchers say their name and what they're good at when you switch |
| The score (v0.35) | Warm Christmas music written for the game and played live by a small chip-orchestra, so it changes with you: a home tune, an adventure tune, old carols woven through the places, drums that come in with a snowball fight, a theme for every boss that brightens when you're winning, and Silent Night over the village after dark. No audio files |
| Story, chapter 5 (v0.34) | The end of The Melted Invitation. Santa's sleigh to the Frost Palace: turn ice mirrors with snowballs to light the way, slip between waltzing ice dancers, find a table laid for a hundred guests who never came; Jack Frost's grand finale, a giant ice statue of himself, with everybody you've helped coming through the roof to help you; then the letter, a hundred winters late, and a party at the festival table under the Great Tree. Jack becomes a friend, and a character to play as |
| Polish (v0.33) | Every model and everything placed in the world was checked for loose and floating parts and fixed, with a test that keeps it so; Maple the moose, the sleds, the chairlift, the rocks and caves, Whisperfall and the Toy Works were rebuilt or refitted |
| Giant snowballs (v0.25) | Run into one to roll it: it grows as it goes, thunders down the sled run and flattens Frost Imps; Penguin Bowling on Aurora Lake, with ten penguins who love it |
| Creatures with tricks (v0.29) | Cookie Knights behind a giant gingerbread cookie, Snow Moles under a moving heap of snow in Molehill Meadow, and a Hat Bandit who creeps up and runs off with your hat (it always comes back) |
| A world that lasts (v0.28) | Family worlds remember what's built and how the Family Cabin is furnished (kept by the family's own devices, no accounts, no database); 28 things for the cabin bought with coins earned by playing; Settings → Move my progress makes a link for another device |
| Finding your way (v0.23) | A quest helper: a gold marker over where to go next with the distance (edge arrows when it's behind you; Follow picks the quest; step by step down in a delve); hold a spot on the map to drop your own blue marker to follow; the Backpack's Outfit tab to wear what you've found mid-game (looks only) |
| Progress | XP and levels, 14 quests, 28 achievements (Trophies screen), character mastery with Aurora colour sets and titles, 3 daily Adventure bounties, the Imp Chief (an elite imp with guaranteed treasure), MVP gifts, first-win-of-the-day bonus; cosmetics: 18 hats, 12 scarves, 7 snowball trails, 4 freeze finishers, titles, colours; 4 pets. Everything is earned by playing: no purchases, no paid randomness |
| Runs smoothly (v0.41) | Aims for 60 frames a second everywhere, old iPads included: draws a quarter to a half of what it did, keeps the village's shadows from frame to frame, and trades looks for speed only where it shows least |
| Aurora Falls, Skyglass and snow hockey (v0.49) | A bigger lake with a frozen waterfall at one end and a second lake on top of the cliff; shelves of ice to climb, a singing cave behind the falls, icicles to knock down and stand on, eight glass fish. Three-a-side hockey with a puck made of snow that grows as it goes: with the puck a throw's a shot, without it a snowball bowls over whoever has it |
| Mount Marzipan (v0.44) | A ski mountain east of the lake: four slopes of about a minute each, on a snowboard or skis, with jumps, a half-pipe, candy-cane rails, gumdrop moguls, gates, an ice canyon and rivers of cocoa. Spins, flips, grabs and combos with two thumbs; 28 medals and seven designs for your board; races with friends; a 900 m gondola ride up; and every slope finishes beside it |
| Mount Humbug and the Blue Halls (v0.43) | A striped mountain to climb over the pass north of the village: pillars, planks, crumbling snow, slabs riding on steam, three camps and a rope if you fall. Ice caverns inside it with crystal chests and giant humbugs. Ring the bell on top and glide home on your own wing |
| The Big Delivery (v0.40) | Take the reins of Santa's sleigh and drop presents down chimneys before sunrise. A different round every night, combos, stars, and a ring that goes gold at the right moment |
| Building that clicks together (v0.39) | Steps carry on from steps, bridges go out over nothing on pillars and round corners, blocks line up with whatever they're next to. Battles only have walls and blocks |
| Building | Aim-and-place on a 1.2 m grid: blocks that stack, walls, ramps, floors that bridge out, snowmen; solid for everyone, crack and crumble, unsupported pieces fall; jump + place to build up under yourself |
| Sandbox | Sledding anywhere (the fast way around: faster than a sprint on the flat, up to 30 m/s downhill); chairlift; the Frostwatch Zipline over Glacier Keep's wall; telescopes; ice skating; conveyor belts |
| Multiplayer | Authoritative Node server; family worlds with 4-picture codes and invite links (no strangers, no quick play); battles started from the team circles at Glacier Keep, in private rooms only the people on the circles can enter; bots fill battle teams (clearly labelled); reconnection; preset messages and emotes only |

## Project layout

```
shared/   game rules used by BOTH server and browser (world, physics, Room simulation, bots, content data)
client/   the browser game (WebGL2 engine, procedural art, UI, audio, input)
server/   Node HTTP + WebSocket server and room manager
assets/   optional external models/audio + manifest.json (procedural fallbacks are built in)
tests/    unit tests (node:test), server integration tests, browser end-to-end script
tools/    single-file build, icon generator
docs/     design, architecture, roadmap, assets, deployment, testing, known issues
```

## Tests

```bash
npm test               # 95 simulation + multiplayer server tests (no dependencies)
npm run test:e2e       # browser tests at 4 screen sizes + two-browser online room (needs Playwright)
npm run test:rpg       # browser checks for crits, perfect dodge, streaks, trophies, locker, Imp Chief, bounties, stars
npm run test:lean      # leaning happens only when throwing round cover
npm run test:juice     # game feel: impacts, packed throws, launcher personalities, crits, dodges, freeze poses, thaws
npm run test:family    # the Play button, family worlds, the battle horn and castle battles (two browsers)
npm run test:launchers # the seven v0.19 launchers in flight, the pickup chip and card, the flicker fixes
```

## Docs

- [Game design](docs/GAME_DESIGN.md) · [Architecture](docs/ARCHITECTURE.md) · [Roadmap](docs/ROADMAP.md)
- [Replacing procedural art with real models](docs/ASSET_GUIDE.md) · [Deployment](docs/DEPLOYMENT.md)
- [Testing](docs/TESTING.md) · [Known issues](docs/KNOWN_ISSUES.md) · [Notes for Claude](CLAUDE.md)
