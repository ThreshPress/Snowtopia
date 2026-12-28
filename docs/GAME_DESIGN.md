# Game design

**Pitch:** the excitement of waking up on a snow day, inside a Christmas village where everything is a little magical. Snowball fights are the heartbeat, but you can play a whole session exploring, building and collecting without ever competing.

## Pillars
1. **Snow-day joy:** satisfying, arcing, splashy snowballs; sledding; skating; building snowmen.
2. **Curiosity is rewarded:** something to find behind every building, inside caves, on rooftops and towers.
3. **Friendly competition:** nobody is hurt or eliminated; you freeze into a cartoon ice block and friends thaw you. Thawing gives as much XP as freezing.
4. **Readable and reachable for kids:** two-thumb gestures instead of a wall of buttons (left thumb walks, right thumb looks and throws; tap, hold, swipe, double-tap), a first-play gesture guide, aim assist on touch, preset messages only.

## Core loop
Tap Play → explore → find presents/chests/secrets → get launchers, coins, cosmetics → take on quests and imps → step on a team circle at Glacier Keep for a battle with family → back to the snow → level up → unlock looks and pets → explore further.

## One button to start, family worlds, battles from the world (v0.18)
The old start (a list of modes, Play with friends, room codes, quick play) asked a child to understand the whole game before playing it. Now:
- **One Play button.** It goes straight into Adventure. A new player gets a random character (the name chip on the title changes it) and Snowball School. Building stays hidden until school is done, so the first minute has fewer buttons and no tip pop-ups during the lessons. Trophies, Family and character choice moved into the game menu.
- **Family worlds.** Each device keeps a family code of four pictures out of 20 (Penguin, Star, Mitten, Moon...). Children can read pictures before letters and say them aloud ("penguin, star, mitten, moon"). Play opens that world on the server. Join family is a picture keypad, and remembers the last four families joined. Share sends an invite link (`?join=CODE`). The world stays open while anyone is in it; a family code that nobody is playing says "Ask them to tap Play first" rather than creating an empty world. Guessing codes is rate-limited (12 tries a minute per address). There is no matchmaking with strangers at all.
- **Find my family.** Menu → Family lists who's here; Go to puts you safely next to them (never inside a wall, not while frozen or carrying a present).
- **Battles from the world.** A red and a blue circle stand in front of Glacier Keep. Standing in one starts a 20 s countdown, cut to 4 s once everyone in the world is on a circle; stepping off cancels it. Anyone near the castle picks the game from three pictures (Battle, Capture, Freeze Tag). **Call everyone** blows a battle horn (once every 20 s): everyone else gets a card with Go! (to the circles) or Not now. When the countdown ends, everyone on the circles goes to a private battle room on their circle's team, under a short sledding card. Labelled bots fill the empty spots. The room lets in only people holding a ticket from the circles; a late arrival who steps on a circle while it's on gets a ticket too. When it ends, "Back to the snow" puts everyone back at the circles in the family world, which stayed open for anyone who didn't go.
- **On one device** (no server, or the single-file build) Play opens a world on the device and the circles start a battle there against bots, with the same return.

## Warmth (health)
- Characters have 90–130 warmth. A basic snowball removes 18 (29 fully charged).
- Snow visibly piles up on you as warmth drops; below 33% you shiver; the screen frosts over.
- At 0 you freeze in an ice block. Teammates (or anyone in Adventure) thaw you by standing next to you for 1.6 s. Otherwise you respawn after the mode's timer; in Freeze Tag you pop out in place after 16 s.
- **Wiggle free:** while frozen, every tap (any key on desktop) shaves 0.3 s off the wait, down to 45% of it. Being frozen is a mini-game, never a dead end.

## Battles that stay fun (v0.4)
- **Bot difficulty:** Auto (default), Easy, Normal or Hard, on the Play screen and in Settings. Auto starts gentle (level 0.3 of 1) and moves with the people in the room: down 0.06 each time a bot freezes a person, up 0.025 each time a person freezes a bot. The level sets how many bots may target one person at once (1, 2 or 3), how often bots throw (cooldown ×3.0 at 0, ×1.6 at 1), their aim error (×2.6 to ×1), how much they lead, how fast they react, their wind-up (0.55 s to 0.32 s) and how often they dodge. Bot-vs-bot fights always run sharp so the arena feels busy.
- **Pacing:** in team modes people's snowballs hit 25% harder and bot-vs-bot hits 50% harder; bot hits on people are unchanged. Bots that freeze someone celebrate (emote, preset line) for 3 s instead of chasing the next person.
- **Power-up drops:** every 13-21 s a glowing present falls into the arena (max 3 at once): Triple Shot (10 s), Giant Snowballs (4 throws, bigger, harder, splash), Zoomy Boots (8 s), Marshmallow Shield (3 hits / 12 s), Snowball Frenzy (6 s), Toasty Warm (full warmth). Bots go for them too. Freezing three in a row without being frozen grants a Frenzy.
- **Bot personality:** preset speech bubbles ("Gotcha!", "Missed me!", "Ooh, shiny!"), rate-limited, friendly teasing only.

## The battle arena (v0.6)
Glacier Keep is a concentric ice castle and every team mode is played inside it. The layout is point-symmetric about the keep, so neither side has an advantage.
- **Enclosed:** an outer curtain wall (too tall to climb) surrounds the whole arena. Its gates are open in Adventure and sealed with glowing ice in battles, so nobody wanders out of the match. The server also corrects anyone who ends up outside.
- **Zones:** each team's base yard (spawn, two warming campfires, a defensive line of snow forts); two flank lanes between the inner and outer walls with staggered cover; the inner ward with the keep, ice pillars, forts and two slippery rinks.
- **Three lanes:** the middle route goes through the inner ward's north and south gates; side gates in the middle of the east and west walls link the flank lanes to the ward.
- **High ground:** the inner wall-walk runs all the way round (round corner bastions join the walls) with battlements you can hide behind or hop over. Six packed-snow stairs lead up (two inside by the gates, two inside by the bastions, one from each base yard), each ending on a flat landing beside a gap in the battlements. The keep roof (the highest point, with a launcher pickup) has one stair from each team's side. Four snow geysers in the flank lanes launch you onto the side wall-walks.
- **Bots** use a waypoint map of the arena (ground, walkways, stairs, geysers): they route through gates instead of hugging walls, and about one bot in four per team heads for the walls or the keep roof and throws from there.

## Building (v0.7)
- **Start:** the hammer button beside your snowball and power (B on a keyboard). The bottom bar turns into the build bar: Turn · Block · Wall · Ramp · Floor · Snowman (snow cost on each) · Done.
- **Place:** a see-through piece shows where it will go, at the crosshair: green means it fits, red says why not ("Too far away", "Something's in the way", "Needs something to rest on", "Need 4 snow"...). Tap the right side to place; hold it and sweep the camera to keep placing. Jump while looking down and place to build under yourself (a pillar to climb).
- **Grid:** pieces snap to a 1.2 m grid and turn in quarter turns. Block 1×1 cell (1.2 m cube, 2 snow, 4 hits). Wall 2×1, 1.8 m tall (4 snow, 8 hits): crouch behind it to hide, stand to throw over. Ramp 2×2, climbs exactly one block (4 snow, 6 hits). Floor 2×2, 0.3 m thick (3 snow, 5 hits): bridges, ledges and roofs. Snowman (6 snow, 5 hits): a decoy.
- **Stacking and attaching:** aiming at the top of something stacks on it (aiming at the top edge of a piece's side counts too); aiming at the side of a piece puts the new one beside it at the same level (floors line up with the top), so you can bridge out over thin air.
- **Solid for everyone:** pieces block movement and snowballs, and you can stand on them, on every screen (the client uses the same colliders as the server). Each snowball knocks off a hit (cannon shots 3); damaged pieces crack, and broken ones crumble. Anything that was only held up by a broken piece crumbles too.
- **Limits:** up to 24 pieces each (the oldest crumbles), 9 m above the snow, 7.5 m from you. In battles pieces melt after 75 s, can't go within 5 m of a team's spawn, outside the arena or on a snow geyser.
- **Bots** sometimes throw up a snow wall between themselves and whoever they're fighting when they're getting cold.

## Crouch (v0.6.1)
- **How:** on touch, hold your thumb still on the move pad for a moment (like clicking in a stick); keep holding and drag to sneak, let go to stand. The pad turns blue with a down arrow. Running at the edge of the pad for a moment stands you up. Keyboard: hold C (starting a crouch while running turns into a slide that ends crouched). Controller: click in the left stick (toggles; pushing the stick all the way stands you up).
- **Effect:** you move at 55% speed and can't sprint, the camera dips, and you're a smaller target: the snowball hit shape is 0.95 m tall and 0.47 m wide instead of 1.4 m and 0.55 m, so high throws sail over you and near misses miss. Crouching behind battlements (1 m) or snow forts gives real cover. Only on your feet: not while jumping, sliding, rolling or sledding.
- **Fair play:** the server only counts a crouch while you move at crouching speed; otherwise it ignores it. Bots duck while reloading and between throws on the high ground, and aim lower at crouching players.

## Who's winning (v0.6)
- **Score bar:** your team is always on the left. Each side shows the score and a bar filling toward the target, the clock sits in the middle with the rule ("First to 12 freezes wins"), and a line underneath says who leads ("Your team leads by 2", "Frost leads by 1", "Tied!", or "Next freeze wins!" in overtime).
- **Callouts:** lead changes, "3 more freezes to win!", "1 minute left!", overtime; a short freeze feed under the score bar shows who froze whom in team colours.
- **Catch-up:** a team 3 or more freezes behind respawns 30% sooner, a team 3 or more ahead 20% later, so matches rarely turn into a rout.
- **End of match:** Victory, Draw, or for the side that lost "So close!", "Great throwing!" or "Good try!" with what you did in words (never "Defeat"), with the final score and why it ended (for example "Frost got frozen 12 times" or "Time ran out: Frost got frozen the most"), your medals and rewards, and both teams' stats (freezes, assists, thaws, times frozen, score), with a countdown to the next match.
- **Score:** freeze 10, assist 5 (you hit them in the 6 s before someone else froze them), thaw 6, capture 30.
- **Medals:** MVP (top score), Snowstorm (most freezes), Warm Heart (most thaws), Team Player (most assists, 2+), Sharpshooter (best hit rate, 8+ throws), Toasty (frozen the fewest times). Each medal adds 15 XP and 5 coins.

## Weather (v0.4)
Rooms drift between clear, diamond dust (glittering air), flurries, snowfall, windy (snow blowing along the ground) and, in Adventure only, a short blizzard. Changes blend over about 7 s: fog, cloud cover, sunlight, snowfall density, wind direction and how fresh (smooth and bright) the snow looks.

## Walk-in buildings (v0.15)
- Three buildings have open doors you can walk through: **Holly Cottage** (the red cottage south-east of the Great Tree: a fireplace with stockings and a crackling fire, armchairs on a rug, a little decorated tree, a bookshelf, a bed, pictures, a hanging lamp), **Tinker's Toy Shop** (east of the tree: toy shelves, a counter with candy jars and a till, a display table with a big teddy and a toy castle, a rocking horse, a wood stove; Pepper stands beside the door), and **Santa's Toy Works** (the big red hall at the end of the south road, both doors swung open: workbenches with toys being made, tall toy shelves, Santa's desk with the Nice List and his big red chair, sacks of toys, a toy train on its track, a decorated tree, hanging lamps).
- Stepping inside names the place at the top of the screen, and the first time counts as a discovery (a banner and +50 XP). Each has a chest on the floor (the Toy Works one is golden). Indoors the snow stops falling, the rooms are lit by their fires and lamps (dimmer than outside, so the light pools warmly), the windows show daylight by day and deep blue at night, and the camera stays under the ceiling.
- Everything you see inside is solid where it looks solid (walls, furniture, the open door), and the server uses the very same layout, so nobody can walk through a wall.

## The Great Tree, decorated (v0.15)
- Every decoration sits on the real branch tiers: big glass bulbs strung along each scalloped tier (always glowing; when the room lights the tree they twinkle and the star blazes), glass ornaments hanging from the branch tips on gold caps, gold and silver tinsel swagging tier by tier, warm fairy lights woven across the branches, snow resting on every tip.

## Snow piles and windows (v0.15)
- Snowbanks along the paths, drifts against the houses and mounds in the open are shaped from height maps that start at zero on their rim and are draped over the real ground, so they meet it on every slope instead of sitting on it like eggs: plowed banks are ridges of shovelled clumps, drifts are steep against the wall with a long gentle tail and faint wind ripples (cut off at the wall), mounds have a wind tail.
- Windows are glass: by day the sky reflects in them over a dim, warm room, with a sharp glint of sun; as night falls the room behind glows (brighter in the middle, like a lamp), the curtains drawn to the sides glow softly, and a warm light spills onto the snow in front of each lit house.

## Snowball School (v0.14)
- The first time you enter Adventure, a coach card at the top of the screen teaches the moves one at a time, and each step only passes when you actually do it: walk (6 m), look around, throw, pack a big one (a quick tap tells you to hold longer), jump, roll, slide (standing still, swipe down is your sled: the coach explains how to hop off and slide instead), your special power (it says so if it's still charging), and finally hit a practice target by the Great Tree (a bobbing marker points the way). On phones an animated finger shows each gesture on the pad it belongs to (following Swap thumbs); on computers the steps name the keys.
- Graduating plays a fanfare and earns the **Snowball Scholar** achievement (a title and 100 XP). Skip any time; it remembers, and Menu → How to play → Snowball School runs it again (Adventure only, so nobody pelts you while you learn). A first battle still shows the one-page gesture cheat sheet, which is also in How to play.

## Frame rate: 60 (battery saver) or 120 (v0.14, clearer in v0.16.1)
- Settings → Frame rate, right under Graphics: **60 fps** (the battery saver) or **120 fps**. 60 is the default on phones (fast 90 and 120 Hz screens would otherwise draw up to twice as many frames, heating the phone and draining the battery); 120 is the default on computers. 120 means "no cap": the game draws as fast as the screen refreshes (120 on most newer Android phones). With Show frame rate on, the pill says "(60 max)" while the cap is on, so it's clear why a 120 Hz phone reads 60.

## A softer world (v0.14)
- The scenery now matches the sculpted characters: every box and capped cylinder in the world is built with softly bevelled edges that catch the light (walls, castle blocks, merlons, window frames, benches, signs, logs, posts, chimneys), roofs are thick slabs under a pillowy blanket of snow, snow caps and eave lumps are soft and round, and pines have full, scalloped tiers with drooping branch tips and snow resting on top.
- Costs about a third more scenery triangles (about a fifth more in view). Graphics: Low keeps the plain world, and so does Auto on clearly low-end phones (3 GB of memory or less, or 4 cores or fewer).

## Ice that looks like ice (v0.13.1)
- Clear ice (the frozen lake, rinks, the river) is darker and bluer than snow, with a gentle sky reflection instead of a glare; the castle's packed ice is solid cyan blocks, not pastel and glowing.
- **Ice with its cracks inside it (v0.17):** Aurora Lake's cracks used to be thin sticks lying on top of the ice. Now the ice shading draws them in the ice: thin, jagged fresh cracks just under the surface (each with a faint darker band either side, which is what makes a crack read as a plane in the ice), big soft blue fracture planes about 45 cm down, clusters of trapped air bubbles, curving skate trails scratched into the top and snow dust blown across it in drifts. The deeper layers shift against the surface as you move (as when you look into ice, refractive index about 1.31). Clear patches are dark black ice, others milky; the shore is frostier. The ground under the see-through ice round the island and at the shore is coloured as lakebed, so it no longer shows through as pale squares. The deep layer and bubbles are skipped at Graphics: Low.
- Nothing icy glows in daylight. As night falls, ice crystals, the frozen waterfall, the castle's ice panes and the gate curtains' stripes glow faintly (a softer glow than house windows); jump pads and lamps still glow as markers.

## Camera distance (v0.13)
- **Settings → Camera distance:** Close (5.2 m behind you, about the old view), Normal (7 m, the default) or Far (9.6 m). Further back, the camera also rises a little (up to about 1 m) so you see over your own head to paths, buildings and friends, and sits a touch further aside so your character never covers the crosshair. Picking a distance leaves first person; the first-person switch sits right under it. Walls still pull the camera in when they're behind you.
- **Pinch in game:** two fingers close together (they can land anywhere in landscape; in portrait one must be in the upper part of the screen) move the camera between 3.6 m and 11.5 m. Fingers twice as far apart is about 0.6 times the distance, so one big spread doesn't jump straight into first person; from the closest distance, a further spread switches to first person, and pinching back out returns. The pinch never turns the camera or walks you, and it's saved when the fingers lift (Settings then shows "Custom distance"). Both thumbs pressing the pads at once, or walking while turning the camera, never count as a pinch. On a computer: Ctrl + wheel or a trackpad pinch.
- **Nothing blocks the view:** a lamp post, tree or friend that ends up within about 3 m of the third-person camera dissolves in a fine dither (more room the further back the camera is), so a Far camera never stares into a post. The ground never dissolves, and nothing does in first person.

## Combat feel (v0.3)
- **Lock-on (touch default):** the enemy nearest the middle of the view, within throwing range and in sight, gets red brackets; taps and charged throws lead it. Brackets tighten and turn gold at full charge. The camera keeps the target in view and moves over the shoulder so your character never hides it.
- **Dodge:** swipe sideways on the action pad for a dodge roll (a tucked tumble), or swipe down to slide. Either opens a 0.38 s dodge window on the server (1 s cooldown): balls arriving then miss ("Dodged!"). Swipe down slides from any speed; jumping mid-slide is a long jump.
- **Readable bots:** bots wind up (arm back) for about a third of a second before every throw and sometimes hop or slide away from incoming balls, so dodging and out-playing them works.
- **Feedback:** hit numbers, gold "SPLAT!" for charged hits, rising combo chimes, "Frozen!/Double freeze!" streak words, snow splats on your screen from the side you were hit, double-jump flips, phone vibration.
- Warmth returns after 4 s without hits, quickly at campfires, and in the village **Cocoa Truce Zone** where player snowballs don't chill.

## Exploring: "what's around that corner?" (v0.11)
Exploring should always pay off, and a returning player should always find something new.
- **Secrets you can see coming:** everything still waiting for you glows from afar as a soft column of light in its own colour (golden snowflakes about 60 m, treasure chests 45 m, secret-spot stashes 75 m in purple, star shards 135 m, Santa's golden bell and the moonlight gift 140 m). By day the colour comes from a tinted layer that shows on snow; at night it glows. Within 30 m a ring of sparkles pulses on the snow, glints rise faster and faster, and a faint music box plays from the secret (louder and quicker as you close in). The first time you get near one, a hint pops up ("You hear a music box... Look up!"), at most every 25 s. Chests you've already opened once get a much smaller glow.
- **More rewarding finds:** golden snowflakes give 10 coins (was 5), with prizes at 5 (Golden Glitter Trail), 15 (Snowflake Scarf) and all 20 (title: Snowflake Seeker). The first time you open each treasure chest there's a +25 coin bonus. Every find gets a sparkle-pop and a count ("7 / 20").
- **Secret spots (hideouts):** six places just out of jumping reach, each with a plum treasure box tied with a glowing ribbon (its own loot table: Golden Snowball, Polar Precision, the Snowball Cannon, Santa's launcher, the mini yeti, double marshmallows, 90 coins). Reaching one opens it by itself, with a big "Secret spot found!" card, a rising column of light, stars, coins and a sparkling sting; the first find of each spot pays +80 XP and +40 coins; all six give the title **Secret Keeper**.
  - *The Belfry* (village, 5.2 m): a snow-brick bell tower with a little stack of bricks by the door as a hint. Two snow blocks and a double jump get most characters up. Up top: "Ring the bell!" rings a deep bell everyone in the room hears (a small reward the first time).
  - *Owl's Nook* (Frostpine Forest, 5.3 m): a rock stack with an owl on a twig nest.
  - *Crystal Hollow* (river side, 5.45 m): a rock shelf with a little glowing crystal cave on top.
  - *Toy Works Rooftop* (9.4 m): a springboard by the workshop wall; three bounces in time, lean onto the roof, walk up to the ridge.
  - *Aurora Perch* (lake shore, 8.5 m): a craggy mesa whose geyser erupts every 5 s for 1.4 s; step on while it erupts and it throws you onto the top (between eruptions it just burbles you up a little).
  - *Starfall Plateau* (below the summit, level with the ridge): reached by the starlit ice bridge at night (or by building up).
  - Heights were checked against every character: even the bounciest double jump tops out about 0.25 m short, two stacked blocks are enough for most characters from at least one side (heavier ones need three), and Sprinkles' leap is the skilled way up.
- **Environment toys:**
  - *Springboards* (Toy Works and village plaza): land to bounce (about 2.3 m). Jump just as you land (a 0.24 s window) to go higher each time: about 4.6 m, 8.9 m, then 10.2 m at most. Each bounce shows its height ("Perfect! 8.9 m"), with a rising boing and stars for a perfect one; the top squashes under you. Achievement **Sky High** (bounce 8 m; title Sky Bouncer).
  - *The geyser* rumbles for a second before it erupts (puffs, a shaking glow, a low rumble), then blasts a plume of snow about 10 m high with a roar.
  - *The belfry bell* swings and rings for everyone.
- **The world changes:**
  - *Wonder of the day* (the same for everyone each real day, announced once a day and shown in the quest panel): Present Day (presents come back twice as fast, Santa visits more often), Ice Bridge Day (the bridge holds all day), Aurora Night (two moonlight gifts), Bouncy Day (geysers twice as often, springboards 12% higher), Glitter Day (double coins from snowflakes and chests).
  - *Night* (the last and first fifth of the 12-minute day): a trail of moonlight wisps (a wave of light flows along it towards the end) leads from the village to one of six places (Whisperfall, the Treehouse Glade, Gingerbread Hamlet, the frozen lake, the Reindeer Pen, the foot of Snowcap), a different one each night, where a moonlight gift waits (coins, the Moonbeam Trail, marshmallows, a launcher). It fades at dawn. Achievement **Moonlit Wanderer** (3 moonlight gifts; title Night Owl).
  - *The starlit ice bridge* freezes from the summit ridge out to Starfall Plateau over 4 s when night falls (crystal tinkles, sparkles along the growing tip) and melts at dawn, with a warning if you're on it.
  - *Santa's visits:* sleigh bells and a warning 14 s before; then 8 gifts fall along his path, one of them his **golden sleigh bell** (Santa's launcher, 150 coins, the mini yeti or the crown); when he has passed, every present in the world is wrapped up again.
- **Room events (cooperative):** in Adventure, one starts every 3 to 5 minutes while people are in the room (the first after 1 to 2 minutes). They wait until somebody in the world has done their first quest, and somebody who hasn't isn't told about them (v0.45). An event card under the top bar shows what to do, the shared progress and the time left; there's a beacon and a map marker.
  - *Snowball Star* (3 min): a giant smiling star floats over the plaza, the hamlet or the lake shore. Everyone pelts it (packed snowballs count double) until it bursts: fireworks, confetti, a star shower and shooting stars. Goal 30, +15 per extra person.
  - *Snowman Parade* (3.5 min): build snowmen inside the ring of party lights in the plaza (2 plus one per person); when they're done, they dance.
  - *Lantern Lights* (4 min, dusk to dawn): light the six lanterns round Aurora Lake by walking up to them or hitting them with a snowball; at the end sky lanterns float up over the lake and they stay lit till dawn.
  - *Light the Great Tree* now ends in a starfall over the village and a shower of party gifts.
  - Finishing together: a big fanfare, "We did it!" with the biggest helper named, party gifts raining down for everyone. Helpers get 60 to 70 XP and 15 to 20 coins; everyone else in the room still gets half the XP. If time runs out, nobody loses anything and it comes back later. Achievements **Magic Together** (first event; title Star Catcher) and **Team Spirit** (5 events; Lantern Scarf). Bots don't count towards events.
- **Other new rewards:** Explorer Scarf (achievement Off the Beaten Path: find 3 secret spots).

## Legendary snowballs (v0.10)
Every throw should feel good to land and good to watch, and kids should *feel* skilled.
- **Impacts with weight:** a burst throws out real 3D snow chunks that arc, bounce once, sit on the snow for a moment and melt away, plus a fine spray, a soft puff, a quick flash and a few glints. Snowballs leave splat marks on the ground and on walls for about 14 seconds (pink for candy canes, gold for Golden and Santa's). A layered impact sound (thump, crunch, fluff) gets deeper with bigger balls. Landing a hit gives the camera a small kick (springy, settles in a quarter of a second); getting hit flinches the view away from the thrower.
- **Fully packed throws are heavy:** while packing, frost swirls round your hand, the snowball in your hand grows, and the camera draws in a little like a bowstring. At full pack: a crunchy "packed" sound, a sparkle, a crosshair pulse and a short buzz. Releasing gives a bigger wind-up with a hop forward, a deep whoosh, a camera shove, and the ball flies as a glowing frosty comet. It bursts with a deep BOOMPH, twice the chunks and a ring, a brief hit-stop on a hit, and (server rule) a small shove on whoever it hits, even from launchers that don't normally push (charge 0.95 or more).
- **Launchers you can tell apart in play:**
  - *Candy Cane Launcher:* peppermint-swirl balls with a red-and-white helix trail that **boing** along the ground twice (springy hops that keep heading for the target, squashing on each landing with a rising "boi-oing"), then burst in a sweet splash of peppermint chunks and confetti. Walls burst them straight away; roofs and wall-walks boing them like the ground.
  - *Blizzard Blaster:* a whirling flurry of six snowballs and ice chips, each with its own direction, speed, size and sideways flutter, after a burst of snow out of the blaster and a gust of wind. The first ball always goes close to your aim. Same total punch as before (6 × 10).
  - *Santa's Secret Launcher:* a ring of little gold stars and sleigh bells on every throw; the ball is a red Christmas ornament with a gold ribbon that sways along a magic spiral, trailing stardust and tiny twinkling stars; it bursts like a present opening (gift-wrap confetti, a burst of 3D stars, a glittery chime) and its magic warms friends near the burst (+4 warmth each, server rule; never the other team).
  - The others have their own voices too: a slingshot twang, a cannon's boom with muzzle smoke and recoil, the Popper's pops, Polar Precision's ping and thin streak, Golden's coin ting and gold glints, the Bauble's glass tinkle.
- **Crits feel like crits:** a split-second freeze-frame, the view punches in, a gold flash round the screen edge, chunky 3D stars burst out, a stamped glowing word and a layered sound (a cartoon "bonk" for head bonks, a swish and power chord for counters). Head bonks leave dizzy stars circling the bonked head for 1.5 s, which everyone can see.
- **Perfect dodges:** time slows (with a deep whoomp), speed lines rush in from the edges, the "PERFECT DODGE!" word shimmers, and icy see-through afterimages of your dodge are left behind. While a counter is ready, icy sparkles swirl round you and your character shimmers blue. A Perfect Block swats the snowball back in a spray of ice with a ringing clink.

## Freezing and thawing (v0.10)
- **Funny ice-block poses:** each freeze, the server picks one of seven poses that everyone sees: Whoa! (arms flung up), frozen mid-throw, ballerina, toppling backwards, mid-sneeze, slipping sideways, and the shivery hug. The ice block pops into place with a squash and a crackle. Frozen players struggle by themselves every couple of seconds; wiggling jiggles the ice and knocks chips off it, and cracks spread through the ice as the wait runs out.
- **Thaws you can see:** while friends stand close, a ring on the snow fills up in warm orange (everyone sees it, so the other team knows when to break it up), the ice glows warm, drips and steams, and the frozen player's name tag shows the progress with "Thaw me!" for their teammates. The frozen player's own screen says a friend is warming them up.
- **A rewarding thaw:** the ice shatters into chunks, the freed player shakes it off with a happy hop, the rescuers cheer, confetti and stars pop, and everyone hears a little fanfare. Everyone who was helping at the end shares the credit: each gets the full thaw XP (25), plus a team bonus (+10) when two or more did it together, and a little warmth back (+15). Rescuers see "RESCUE!" or "TEAM RESCUE!"; the freed player sees "FREE!" and who saved them. Bots say thanks when people thaw them. New achievement: **Rescue Squad** (thaw a friend together with another teammate 8 times; title reward).

## Hands, cover, blocking and stamina (v0.9)
- **Throwing hand:** the camera sits over your right shoulder, so you appear left of the crosshair and throw right-handed (the hand nearest the crosshair). Each throw also checks where you're aiming: well across your body (more than about 50 degrees to the side you're facing), the other hand throws.
- **Peeking round cover:** only while you're throwing (packing, tapping, or the throw itself), just after a throw, or locked on, the game checks (the moment you start a throw, then every tenth of a second) for a clear line from each shoulder to what you're aiming at (your target, or past the cover your crosshair rests on; only cover within 5 m counts). If only the left side is clear, the camera swaps to your left shoulder and you throw left-handed; if neither shoulder is clear but leaning out 0.95 m to one side is, you lean that way for that throw only (body tilts and shifts, the snowball leaves from the leaned-out hand), then settle back upright. Walking, running or standing never leans. A wall right beside the camera's shoulder also swaps it. Out in the open, it drifts back to the right shoulder after 1.5 s. Other players see your hand and lean.
- **Blocking:** touch: swipe down on the action pad and keep holding (a quick swipe down that lets go is still a slide). Keyboard: hold F. Controller: hold the left trigger. Mittens up: you move at 55% speed and can't throw. Snowballs from in front (about 160 degrees) do a fifth of their damage and knock you back less; splash does half. Each blocked snowball costs 14 stamina; holding a block drains 3 a second. Raise the block 0.3 s or less before a snowball arrives for a **Perfect Block**: no damage, 10 stamina back, and your next throw is a counter-crit. Run out of stamina while blocking and your guard breaks for a second.
- **Stamina (100):** dodging with a slide or roll costs 26; a Perfect Dodge gives 12 back; it refills at 34 a second after half a second of rest (empty to full in about 3.5 s). With less than 13 you still slide and roll, they just don't dodge ("Too tired to dodge!"). Bots use the same stamina for their dodges. Running and jumping never cost stamina.
- **Faster combat:** base speed 6.6 m/s (was 6.2), full run 9.9 m/s (was 9.0); throws 10% quicker, reloads 12% quicker, snowballs fly 5% faster; the dodge cooldown is 0.8 s (was 1 s).

## Analog movement (v0.8.1)
- On the touch move pad and a controller stick, speed follows how far you push: a small dead zone, then a slow creep (14% of a run), a walk around the middle and a full run at the edge, on one smooth curve with no sudden "now you're running" step. Keyboard: WASD walks, Shift runs.
- **Sledding (v0.16: the fast way around):** the stick is the throttle, and a comfortable push (about two thirds of the way to the edge of the pad) is already full throttle. You shove off hard and paddle: past a sprint (9.9 m/s) within a second, cruising at 15 m/s on the flat (half again as fast as a sprint). Slopes carry you faster still, up to 30 m/s down the summit (kept under the server's 32 m/s check); above cruise speed you coast and only hills add speed. As the stick comes back toward the middle you dig your heels in, so letting go slows you down. Hopping on while running keeps your speed plus a shove. The sled stays on the snow over the brow of a slope at any frame rate (kickers and roof edges still launch you). Skating on ice follows the stick the same way as walking.
- **How speed feels on a sled:** the view widens with speed (up to 12° more), the camera drifts a little further back, swings round behind you faster and tips down to look along the hill; past about 10 m/s the edges of the view smear outward and thin rays of rushing air flicker in from the sides (the middle stays sharp), wind streaks whip past, powder sprays up behind the runners and fans out off the outside edge when you carve, a low wind roar rises with speed, the runners rumble the camera near top speed, and your character tucks down over the front and leans into turns. Hitting a wall or rock at speed gives a thump, a burst of powder and a jolt (trees still knock you off). Reduced motion turns off the smear, the rays, the streaks and the rumble, and keeps the widening small.

## Frostwatch Overlook: behind Glacier Keep (v0.17)
- Glacier Keep's north gate used to open onto a strip 4 m deep, a steep bank and then the invisible edge of the world. Now it opens onto **Frostwatch Overlook**: a level terrace on top of a real sea cliff, with a carved-ice balustrade along the edge (the railing, not an invisible wall, is what stops you), lanterns, snowflake banners either side of the gate, benches facing the view, and a discovery (+50 XP) of its own.
- **The view:** past the railing the land drops about 30 m into a frozen fjord that opens out to sea: sea ice cracked into plates and drifted with snow, icebergs locked in it, floes, far mountains rising out of the sea, and a red-and-white lighthouse on a rocky islet whose lamp lights up and sweeps its beam round after dark. Snowballs thrown over the railing arc out over the fjord.
- **The telescope** (and the summit one, which now works too): look through it and the view moves to the eyepiece and zooms right in (about 14°), in a round brass-rimmed view that sees through the haze; swipe to look around, push the stick or jump to step back. The overlook's is trained on the lighthouse; the summit's on the village.
- **The Frostwatch Zipline:** a snow ramp climbs to a wooden lookout deck 10 m up (with a golden chest at the top). Ride the zipline from its gantry: you hang from a trolley and whizz down the cable at up to 15 m/s, over the north curtain wall and the Frost yard, brake at the end and drop onto the inner north wall-walk. Jump to let go early (not over the deck or the wall). The camera swings in behind you and the speed blur and wind streaks show; other players see you hanging from your trolley. In battles the north gate is sealed as before, so the overlook and the zipline are Adventure only.

## The edge of the world (v0.8.1)
- The playable square is 300 m across, but the land doesn't stop there: the same hills, river valley and mountain range carry on, with a drift bank and a forest just past the edge and mountain ranges rising into the haze (rendered out to about 900 m).
- The boundary stays: past the tree line the snow is "too deep". Walk into it and you get a puff of snow and, at most every 30 s, a friendly hint to turn back. Stray snowballs fly on and land out there instead of vanishing.

## The RPG layer (v0.8)
The goal: items that make you feel powerful, dodging that's worth timing, combat that pays off, and Adventure that keeps giving.
- **Critical hits** (decided by the server): a **head bonk** (the top 20% of the target) deals x1.5; the throw right after a Perfect Dodge is a **counter** (x1.6); each launcher's **signature perk** can crit too. Several at once stack to at most x2.2. A gold "BONK!/COUNTER!/PACKED!" number, a starburst, a meaty sound and a 75 ms hit-stop sell it. Bots never land crits on people (difficulty stays where auto-difficulty puts it); bot-vs-bot and people get them all.
- **Signature perks:** Snowball *Packed Tight* (full charge always crits), Slingshot *Long Shot* (+30% beyond 18 m), Bauble *Lucky Bounce* (hits after a bounce crit), Popper *Brain Freeze* (every 6th pellet crits), Candy Cane *Sugar Rush* (hits give you a speed burst), Blizzard *Whiteout* (hits chill and slow), Precision *Sharpshooter* (head bonks x2), Cannon *Avalanche* (splash knocks back), Golden *Midas Touch* (freezes drop coins), Santa's *Jolly Spirit* (hits warm you up).
- **Perfect Dodge:** slide or roll so a snowball arrives in the 0.38 s dodge window, or whooshes within 1.5 m of you mid-dodge. You get +6 warmth, a slow-motion swirl and an edge flash, and your next throw within 3 s is a counter-crit (the crosshair turns gold). Once per slide.
- **Streaks:** freezes in a row without being frozen. 3 On a Roll, 5 Unstoppable, 7 Snowstorm, 10 Legendary (then every 5) are announced to everyone with a little XP. Ending someone's streak of 3+ is a **Streak Breaker** (+5 score). Three in a row in a battle still gives people a short Snowball Frenzy.
- **Launcher stars (Adventure):** finding a launcher you own adds a star, up to 5 (+8% damage each); after that it pays 25 coins. Item cards show rarity, stars, stats and the perk. Battles stay fair: everyone starts with the basic snowball and arena pickups have no stars.
- **Achievements:** 28, from first freeze to Ice Age, Bonk!, Untouchable, Payback (counters), Streak Breaker, Champion, Architect, Imp Wrangler, Chief Chiller, Treasure Hunter, Lucky Star, Maxed Out, Bounty Hunter and Snow Veteran. Rewards are cosmetics and XP (never coins), so they can't be farmed into anything that matters in a fight.
- **Cosmetics:** hats (16), scarves including striped ones (9), snowball trails (5), freeze finishers (4: confetti, mini fireworks, aurora swirl, snow globe), titles shown under your name, and each character's Aurora colour set.
- **Character mastery:** XP earned while playing a character also counts as that character's mastery. Mastery 2 unlocks its Aurora colours, 3 a "<Name> Pro" title, 5 a "<Name> Legend" title.
- **Match rewards:** each end-of-match medal is worth +25 XP and +8 coins; the MVP also gets an **MVP gift** (coins or a cosmetic; duplicates become coins). First win of the day: +150 XP.
- **Adventure:** three **daily bounties** (same for everyone that day: imps, presents, chests, the Imp Chief, bonks, perfect dodges, building, crits) tracked by the server like quests and paid in coins and XP. An **Imp Chief** (a giant imp with 260 warmth and heavy snowballs) roams the big imp camp, always drops treasure (rare or better) and returns 2 minutes later. Gifts and arena pickups glow with a **light beam** in their rarity colour.
- **No gambling:** nothing is bought; presents, chests, imp gifts and MVP gifts are earned by playing and their contents are visible on item cards.

## Characters
| | Speed | Jump | Warmth | Throw rate | Ability |
|---|---|---|---|---|---|
| Jingle (elf) | 1.12 | 1.0 | 90 | 1.18 | Fastball Frenzy: triple fire rate, no reloads |
| Snowby (snowman) | 0.92 | 0.9 | 130 | 0.95 | Instant Fort: three snow walls |
| Tumble (yeti) | 0.95 | 1.0 | 120 | 0.85 (big balls) | Puff Slam: area knockback |
| Waddles (penguin) | 1.0 | 0.92 | 100 | 1.0 (ice grip) | Belly Blast: rocket slide, bonks |
| Gingersnap (gingerbread) | 1.08 | 1.05 | 95 | 1.05 | Frosting Trap: sticky slow puddle |
| Sprinkles (reindeer) | 1.05 | 1.28 | 100 | 1.0 | Reindeer Leap: clears walls, reaches roofs |

Balance intent: every character trades something; none dominates. Numbers live in `shared/content/characters.js`.

### How they look (v0.12)
Smooth, soft and appealing, like characters modelled in Blender for an animated film, not stuck-together clay balls.
- **Sculpted, smooth shapes:** heads, bodies, tunics, hats and limbs are single smooth surfaces (pushed and pulled ellipsoids, turned profiles, tubes along curves) with soft colour gradients baked into them: rosy cheeks, toasted cookie edges, a cream muzzle, a cool blue underside on snow.
- **Eyes that look alive:** a real eyeball with a pupil, an iris that is darker at the rim and lighter in the middle, two catch-lights, and skin eyelids with a lash line (wide open and friendly; the imps' are a little mischievous). Brows, mouths (teeth, tongue, dimples), freckles and blush sit flush on the face.
- **Materials:** glossy eyes, candy, beaks, buttons and bells; soft skin that glows warm at the edge of its shadow; velvety felt and knits; plush fur; snow that scatters cool light. A soft rim of light lifts every character off the background.
- **Tumble the yeti is a cuddly plush,** not a monster: no horns or fangs, round ears, a soft blue face, big friendly eyes, a heart nose and a big smile, soft round fluff instead of spikes.
- Each character's look: Jingle (freckles, sculpted swept hair, leaf-shaped ears, pointy-hemmed tunic, curly bell shoes, floppy hat), Snowby (snowy eyelids, carrot nose with growth rings, a smile, glossy coal buttons, twig arms), Waddles (a crisp white tummy and heart-shaped face, glossy beak), Gingersnap (toasted edges, glossy icing, gumdrop buttons, a candy-cane clip with twisting stripes), Sprinkles (one head with a soft muzzle, lashes, a glowing nose, smooth antlers with lights, puffy cuffs), the snow imps (cheeky grin, ice-crystal crown).
- Village NPCs (elves, the polar bear with her apron, snowmen, the gingerbread baker) use the same models.

## Launchers and rarity
Common Hand-Packed Snowball → Uncommon Slingshot, Bauble Bouncer, Gumdrop Goo Blaster, Ice Puck Skipper → Rare Frost Popper, Candy Cane Launcher, Snowflake Boomerang, Gusty Fan → Epic Blizzard Blaster, Polar Precision, Snowball Cannon, Avalanche Roller, Snow Globe Lobber → Legendary Golden Snowball, Aurora Comet → Mythic Santa's Secret Launcher. Each differs in damage, speed, arc, cooldown, clip, splash, bounces and multishot. Since v0.10 each also looks and sounds different in the air and when it bursts (see Legendary snowballs).

**Fairness:** in battle modes everyone starts with the basic snowball; launchers found in the arena last for that match only. Your permanent collection is used in Adventure.

## Seven new launchers, and less of the same (v0.19)
Families said the launchers you find were repetitive, turned up too often, and the big card covered the screen every time you ran over one. Now:
- **Seven new launchers, each with its own trick** (not just different numbers):
  - *Gumdrop Goo Blaster* (uncommon): gumdrops in five flavours; a hit gives sticky boots (slowed 1.6 s). Perk Gooey Combo: hitting sticky boots is a crit.
  - *Ice Puck Skipper* (uncommon): flat pucks that skip low along the snow up to five times. Perk Skip Shot: a hit after two skips is a crit.
  - *Snowflake Boomerang* (rare): loops out to where you aimed (about 16 m) and back, gliding at chest height; catch it and you get the throw back. Perk Return Trip: hits on the way home crit.
  - *Gusty Fan* (rare): a short whoosh of seven powder puffs (about 7 m) that pushes people back; someone blocking is pushed twice as far.
  - *Avalanche Roller* (epic): lands and rolls on, growing up to three times its size and twice its punch, faster downhill, leaving a track in the snow. Jump over it.
  - *Snow Globe Lobber* (epic): lobbed high over walls to land where you aim, then shatters into six little snowballs that hop out in a ring. A direct hit with the globe is a crit.
  - *Aurora Comet* (legendary): flies through the first two people it hits, 25% harder for each.
- **Less of the same.** Launcher drops name a rarity ("a rare launcher") instead of a launcher; in Adventure you get one you haven't got yet, and only once you've got them all do repeats come (they power up the one with fewest stars). Presents give launchers 14% of the time instead of 24%.
- **Battles:** two mirrored pairs (the same launcher on both teams' sides) plus something rare on top of the keep, out of nine spots (it used to be all nine, back every 22 s). A pair comes back 38-52 s after both are taken, maybe somewhere else; the top one after 45-60 s. They come off a shuffled deck holding every launcher (uncommon three times, rare twice, epic once), so all of them come round before any repeats much. A launcher you already hold with a full clip is left for someone else. Your battle loadout is the snowball and three launchers; a fourth takes the place of the one you've had longest. Bots pick launchers up too.
- **The big card only once.** The first time you ever get a launcher you see its card. After that, picking it up again shows a small chip between your thumbs for two seconds (Refilled, For this match, Powered up ★★), which never takes taps.

## Fewer flickers (v0.19)
Families saw blinking and "stitching" in places. Found with a scan that renders hundreds of viewpoints twice with the camera moved 2 mm and flags surface pixels that flip:
- Groups of trees and houses past their draw distance popped in and out (fog only hides about 60% at that distance on a clear day). They now dissolve over the last quarter of their draw distance and are gone by the time they're culled. The ice castle draws much farther.
- At night only 6 lamps can light the snow at once; a lamp switched off at full strength when a 7th came nearer. Now the last ones fade out as the next one approaches.
- Floorboards indoors and on the lookout deck had 1.5-4 cm gaps that broke into dashed lines as you moved: the boards now sit edge to edge.
- The ice castle's mortar lines sparkled once they were thinner than a pixel: they now soften with distance.
- Insides of walk-in buildings stayed drawn only within 28 m, so you could see through an open door from further away. Now 80 m.
- The camera's near limit moved from 15 to 22 cm, which makes depth 45% finer everywhere.

## The world
| Area | Things to find |
|---|---|
| Christmas Village | Great Tree, plaza practice snowmen, cocoa stand, toy shop, quest board, skating rink, reindeer pen |
| Santa's Toy Works | conveyor belts you can ride, toy machines, a hidden alley chest |
| Frostpine Forest | abandoned cabin, treehouse, imp camp, Whisperfall frozen waterfall + hidden crystal grotto |
| Aurora Lake | see-through ice with fish, fishing huts, island chest, penguins sliding down a hill |
| Waddle Gardens (v0.49) | the lake's south bay: the Waddle Gang's hockey rink, two benches, a scoreboard, Biscuit to tell you how it's played |
| Aurora Falls and Skyglass (v0.49) | a frozen waterfall over a cliff, and a second lake on top of it; the singing cave behind the ice, shelves, icicles, a ledge, glass fish |
| Snowcap Mountains | chairlift, summit lookout with golden chest, sled run with kickers, Glimmer Cave |
| Glacier Keep | concentric ice castle: walkable wall-walks and bastions, keep roof, snow geysers; the enclosed battle arena |
| Gingerbread Hamlet | gingerbread houses, candy cane grove, Crumbs the baker |

Secrets: 20 golden snowflakes (roofs, towers, caves, island, mid-air above a sled kicker), 5 star shards (light the Great Tree together), 3 runaway reindeer calves, 13 chests.

## Snow hockey: why it's like this (v0.49)
- **No new controls.** You already know how to skate and how to throw, so that's all it asks for. With the puck, a throw is a shot; look at a friend and it's a pass. Without it a throw is a snowball, and a snowball bowls over whoever has the puck.
- **It helps a little.** A shot that nearly points at the goal goes just inside the post, and never anywhere you weren't looking. Skating right up to a goalie doesn't work: he comes out to meet you. Shoot from further off, or bowl him over first.
- **The puck grows.** It's packed snow on a snowy lake. The longer nobody scores, the bigger, slower and easier to hit it gets, and a really big one counts double: the longest stalemate ends in the most excitement.
- **Nobody sits out.** Penguins fill every empty place, yours are always decent, theirs start gentle and get better as you win, and they ease off when they're well ahead. A child who can only just steer wins about half their games.
- **Nobody freezes**, nobody's sent off, and losing says "So close!".
- **It always ends.** Level after three minutes, the next goal wins, with a giant puck, and the goalies get more and more puffed.

## Quests
Welcome to Snowball Kingdom · Cocoa Run · Runaway Reindeer · Imp Mischief · Light the Great Tree (shared by everyone in the room, ends in fireworks) · Golden Snowflakes · Snow Architect.

## Modes
- **Adventure:** open world, quests, imps, loot, Santa flyovers, friendly fights outside the truce zone.
- **Snowball Battle (4v4 deathmatch):** freeze the other team 12 times to win. If the 5 minutes run out, the team that got frozen the most loses; a tie goes to 60 s of overtime where the next freeze wins (still tied after that: a draw).
- **Capture the Present:** steal the other team's giant present; first to 3.
- **Freeze Tag:** no respawns; frozen players wait for a teammate or wiggle free (16 s max); freeze the whole team to win a round; best of 5.

## Safety and kindness
Preset phrases and emotes only; generated fun names by default; custom names are filtered; no strangers: people meet only through a family code (shared by someone who knows you) or a battle ticket from the circles in that family's world; no quick play or public rooms; bots labelled; no ads or purchases; coins are only earned by playing.
