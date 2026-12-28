# Roadmap

## Done in v0.1 (phases 1–2 plus much of 3 and 4)
- Playable foundation: menus, character select and customisation, a large winter world with 8 areas, movement (sprint, double jump, slide, ice skating, sledding, chairlift), 3rd/1st-person cameras, two-thumb gesture touch controls (v0.2), keyboard/gamepad controls, cel-shaded look with outlines and bloom (v0.2), replaced by natural lighting in v0.5, snowball combat, warmth and freezing, bots, loot, sound and music, day/night, weather.
- Multiplayer foundation: authoritative Node server, WebSocket rooms with codes, team play (quick play removed in v0.18), reconnection, scoreboards, Render config.
- Adventure/RPG: 10 launchers with rarities, inventory, XP/levels, NPCs, 7 quests, cosmetics, pets, collectibles, hidden locations.
- Sandbox: building, Santa world events, 4 modes.

## Done in v0.8: "Feel powerful"
- Character models rebuilt (faces, mittens and boots, tufted yeti, baked soft shading, bouncy ears/tails/hat tips).
- RPG combat: critical hits, launcher perks, perfect dodges with counters, freeze streaks and streak breakers.
- Achievements (28), character mastery with Aurora colours and titles, snowball trails, freeze finishers, titles, new hats and striped scarves, MVP gifts.
- Adventure: launcher stars, daily bounties, the Imp Chief, rarity light beams over loot.

## Done in v0.49: the lake above the lake
- **Aurora Lake is over a third bigger**, with a wide bay to the south called Waddle Gardens.
- **Aurora Falls**: a waterfall frozen solid, over a cliff at the lake's east end, that glows at night.
- **Skyglass**, a second lake up on top of the cliff, so clear you can see the fish under it. Three ways up: hop up the shelves of ice, walk round by the lanterns, or build. The walk round is a sled run on the way down.
- **Secrets**: a way in behind the falls; five ice chimes in there that sing you a tune (play it back with snowballs, three times, and the back wall opens); a hidden shelf between the ice and the rock; four great icicles over Skyglass that come down when a snowball hits them, and stand there to be climbed; a ledge up above; and eight glass fish, for a scarf, a trail and a fishbowl hat.
- **Snow puck hockey**: three a side and a goalie each. Walk up to a bench to play; the Waddle Gang make up the numbers, and family can play together or against each other. With the puck, a throw's a shot. Without it, a snowball bowls over whoever has. The puck's made of snow, so it grows as it goes, and a big one counts double. Three minutes, first to five, next goal wins if it's level. Three goals and everybody throws their hats on the ice.
- **Old Floe's quest**, "The Lake Above the Lake", takes you round all of it.
- While you play, news from everywhere else waits till you've finished.
- Next: a proper roll-and-stack snowman, and outrunning an avalanche on a snowboard.

## Done in v0.48: Snowball Kingdom
- **The game has a new name**: Snowball Kingdom, everywhere anybody reads it, on the logo, on the shop's pages and in what villagers say. Under an app's icon it says "Snowball" (phones cut longer names short).
- **A new logo**: SNOWBALL over KINGDOM, with a gold crown that has a snowball on every point. One shape for every screen.
- **The yeti is called Tumble**, Thunderpaw's grandcub. The Flurry Fan is the Gusty Fan, and his special is the Fastball Frenzy.
- **Nobody loses anything**: save names, family codes, pack codes and the web address stay as they were (`tests/names.test.js` keeps it that way).
- **A new address (v0.48.1)**: https://snowballkingdom.onrender.com, a free static site that never sleeps. The game itself is still played on snowtopia.onrender.com, which works as before, and Settings, Move my progress there takes yours to the new one in a tap.

## Done in v0.47: ready for people we don't know
- **Opens about twice as fast.** The website's code comes as one file instead of 170, the villagers are made behind the title screen instead of before it, and the shapes and shaders are worked out quicker. On a phone's fast 4G: 7.6 seconds to 4.7 the first time, 5.9 to 3.3 after that (measured on our test machine, before and after).
- **Doesn't wait for the server.** The game keeps a copy of itself on the device and opens from that, even with the server asleep or no signal: 46 seconds became 5. A new version arrives behind the scenes and takes over by itself. "Family play is waking up..." till the server's there.
- **A start that goes wrong says so**, with a Try again button. It used to sit on the loading picture for ever.
- **Anonymous counts**: plain totals for each day (opened, pressed Play, finished the first quest, came back), with nothing about who. An owner's page, `/counts`.
- **Problem notes**: when the game breaks, we hear what and where in the code, with addresses, codes and names taken out.
- **For grown-ups**, in Settings: what the game knows and doesn't, a way to write to us, and a switch for the counts. The privacy page is there for everybody.
- **A crowd test.** A world with one player costs a fifth of what it did to serve, one with three about half. The server says when it's had enough and new worlds play on their own device, so nobody already playing slows down.
- The pages can go on free hosting that never sleeps ([docs/DEPLOYMENT.md](DEPLOYMENT.md)), so not even a first visit waits.

## Done in v0.46: a way to pay for it
- **The Family Pack**: 14 new looks for one payment. Crumb the Gingerbread Pup and Truffle the Snowy Owlet, a gingerbread house, a mug of cocoa, a toy train and a drum to wear on your head, two scarves, two trails, a burst of gumdrops, two board designs and a title. Looks only, nothing random, and the game's whole without it.
- **Off until it's set up** ([docs/SELLING.md](SELLING.md)). The game never sees money or who paid: the owner's payment page takes it, and the thank-you page gives a code that proves itself, so there are no accounts and no list of buyers.
- **Never sold to children**: one small "For grown-ups" button on the title screen and on The End, with a question behind it. Nothing in play or in the Backpack points at it.
- A sales page, privacy, terms and refunds, and an owner's page for making gift codes.
- Fixed on the way: somebody who'd found nearly everything couldn't join their family (their hello was longer than the server would read). Names children type no longer go in the server's log.

## Done in v0.45: easier to follow, kinder to lose
- **A quiet start.** No room events, no Santa flyover, no Hat Bandit and no news until the first quest is done. Then the good news that waited comes one thing at a time, and the first big event three quarters of a minute or so after that at the earliest. (Somebody who never does the first quest gets the events anyway at level 5, or after twenty minutes.) A newcomer in a friend's world isn't told about an event that's already on.
- **"Imps 3/6" on phones.** A little chip beside the warmth bar: a picture, a word or two, and how far along you are. It hops when the number goes up, turns green when a step's done, and opens the quest when you tap it. Every step of every quest has one.
- **White on white.** Pale characters and snowballs have a soft blue edge against the snow, castle walls are a deeper blue, and in a battle everybody has an edge in their team's colour, all the way round. Their snowballs and trails are in that colour too. (Colour-blind friendly colours count here as well.)
- **"So close!"** Nobody reads "Defeat" any more. A lost battle is "So close!", "Great throwing!" or "Good try!" in gold, and says what you did: "You froze 5 and thawed a friend, and only got frozen once!" In your first eight battles the bots on your side are sharper, less so each time, and they ease off once you're well ahead.
- **Go to.** Its own tile in the menu: the village, the slopes, the castle and your cabin, each with a big picture.
- **Emotes for people who can't read yet.** A picture on every one (and in the bubble over your head), and a cross to close it.
- **The camera in tight spots.** With your back to a wall it comes up over your head and looks down, instead of pressing into the wall; it slides round corners rather than jumping, and lamp posts don't push it about.

## Done in v0.44.1: first impressions
- **Nobody gets pulled into a battle mid-sentence.** Sergeant Sleet used to stand inside a battle circle; now he's beside the path. And wherever you are, the countdown waits while anyone on a circle is talking, in a menu or looking at a new launcher (if a friend's standing ready, for half a minute at most: then they go, and you hop in when you're done).
- **The first quest points at a present.** "Open a wrapped present" has its marker over the nearest real one, the piles by the Great Tree say they're just for show, and the marker never points at a villager who has nothing to do with your quest.
- **Swipes for small hands.** Slow swipes up and down count (nearly a second), a jump goes the moment the swipe's far enough, and the camera keeps still meanwhile. Snowball School says what to try when a swipe nearly worked. Slow sideways swipes count too with Easy swipes, which turns itself on for whoever needs it.
- **No dead ends.** With no server to play on there's no Join family button, and nothing about servers anywhere. If the server was only napping, the button turns up by itself.

## Done in v0.44: Mount Marzipan
A ski mountain in a place of its own: past Aurora Lake, through the gap in the hills, and up. You can see its peak from the village.
- **Four slopes, about a minute each**, on a snowboard or on skis. *Marshmallow Mile* is wide and soft. *Candy Cane Alley* is a park: candy canes, chocolate bars and rainbows to grind, and a half-pipe. *Gumdrop Gully* has fields of giant gumdrops to soak up and gates to weave through. *Icicle Canyon* is steep, runs between walls of ice, and jumps three rivers of hot cocoa.
- **Tricks with two thumbs.** Swipe up at the lip for a Perfect Pop; in the air, swipe to spin or flip and hold to grab. Land it and carry on into the next thing and it all multiplies. Tricks fill you up with sugar, and a full tank goes off by itself: a Sugar Rush, everything worth double. Come down half way round and you roll over and get up again.
- **A board and skis aren't the same.** Skis hold a turn and don't mind bumps; a board likes rails and the pipe.
- **Every slope ends in the same place**, side by side, next to the lift and the lodge. "Again!" puts you straight back at the top.
- **The Gumdrop Express**: 900 metres in 24 seconds, in a gumdrop. (The old chairlift up to Snowcap Summit is nearly three times as fast too.)
- **Medals** for time, for tricks, and for finding S, N, O and W: 28 in all, with seven designs for your board and skis along the way. Your best run is the pale dot on the strip at the top. Friends who pick the same slope within a few seconds race you down it; on your own, three of the Waddle Gang come along.
- Ziggy teaches it, has a quest, and is very proud of where the slopes finish.
- One world tripping over a mistake can no longer stop the server for everybody else.
- Nothing else slides in while you're riding: news and rewards wait till you've stopped.

## Done in v0.43: Mount Humbug
The world was flat, and its edge was a wall of white. Now there's somewhere to go up.
- **The high country.** North of Snowcap Summit the map goes on for another 180 metres: over the pass, down to a wide, quiet valley, and Mount Humbug in the middle of it, striped like the sweet, with its top against the sky from anywhere in the village. Nothing was added to the village itself.
- **A mountain to climb**: a road that winds up round it twice, and falls away whenever you're getting comfortable. Pillars, planks, a geyser, shelves of loose snow that drop, slabs that ride up and down on steam, ledges round the very top. You catch hold of a ledge you've only just missed. Three camps on the way; fall off and there's a rope back up to the last one.
- **The Blue Halls**: six ice caverns inside the mountain, in at the end of a canyon in the glacier, out half way up. Two halls you have to pass through, four with something in them worth finding.
- **What it's worth**: seven new treasure chests, twelve giant humbugs with something at four, eight and twelve, and a bell on the top that everybody in the world can hear. Ring it and **the wing** is yours: jump, flip, and once more to glide home over the whole of Snowball Kingdom.
- Big Bjorn has a quest for it (he can't get up there himself), and somebody called Gerald has been at the top all along.
- **Snow banks are solid.** Banks and drifts are part of the ground: you, your sled, snowballs and everybody else go over them, not through them.
- **No more nagging to build.** Walking up to something tall used to draw the steps for you and put up a button, every time. That's gone. The hammer's there when you want it.

## Done in v0.42: "What's next?"
There was plenty to do and nothing ahead of you: levels stopped bringing anything at level 6, an hour or two in.
- **Something at every level, all the way to 30**: coins each time, and new scarves, trails and titles never more than three levels apart. Going up says what you got and what's next, and so do the end of a battle and a new Levels page.
- **Santa's twelve gifts**: one for each day you play, all on show from the start. There's no streak to break: miss a week and the next one's still there.
- **Treasure chains**: a chest, an imp, a present or a rescue within fifteen seconds of the last one is worth more XP each time, and rings a note higher.
- **All three of today's bounties open a golden chest.** The quest box shows the one you're closest to finishing.
- **A new day starts in the small hours in America**, not at six in the evening.
- The title screen says what's waiting for you.

## Done in v0.41: "Smooth on old iPads"
A photo from an old iPad on High showed the trouble: 22 frames a second with the picture already shrunk to 763 by 557 and the shadows off. Shrinking the picture wasn't helping, it was only making it ugly.
- **Far less to draw for the same picture.** Shapes share their corners (about six times fewer for the graphics chip to work out in the village square), the village's shadows are drawn once and kept instead of every frame, scenery further off has a lighter build that melts into the full one as you get near, and what's behind you isn't drawn. The square went from 1.2 million triangles a frame to under half a million, the forest from 0.8 to a quarter of a million.
- **A quarter to a half of the instructions** to the graphics chip (each one costs a lot in Safari), and nothing sent over in the middle of a picture.
- **The lake's ice is painted once** instead of worked out for every pixel of every frame. Each surface only pays for what it is: snow, ice, wood, faces.
- **Always finished at full size.** When a device needs savings the scene is drawn a bit smaller, but its edges are smoothed and it's sharpened up to full size, so it never turns to blocks. The savings that show least go first, they aim for 60 (not 41), and a device starts next time with the ones it had settled on.
- **High means High straight away**: choosing it while playing brings in the full village, trees and all (it used to wait for a restart, so that iPad had the plain one).
- **A soft, snowy shore** round Aurora Lake and its island, where there was a row of dark teeth.
- Says so when Low Power Mode is what's holding the frame rate to 30. Settings → Speed check says what a frame costs on this device, in one line to photograph.

## Done in v0.40: the Big Delivery
- **Santa's pulled a shoulder, so you take the reins.** His sleigh's parked by the road to the Toy Works, with a sign: *Tonight's Round*. Hop in and it's a clear night: out round everybody who lives a long way off, then once round the village roofs, and home as the sun comes up. About a minute.
- **Presents down chimneys.** Line up, and let go just before. A ring shows where a present would land that very moment: white, green, then gold. Perfect, Good or On the Roof; three good ones in a row count double, then triple, up to five times.
- **A different round every night** (the same one for everybody): eleven to sixteen homes, either way round, with gingerbread to catch, star rings to zoom through, imps who've tied somebody's present to a balloon, gusts, and frosty clouds.
- **Everybody gets one**, even the Frost Imps. A few of them have something to say about it.
- Four calves in training pull it at first; bring Santa's eight home and it's their job. Friends see each other's sleighs go over.
- Santa's quest (*The Big Delivery*), his spare driving cap, a scarf, a trail, a title and three trophies.
- Lighter to draw than a walk through the village. The Room works out where every present lands for itself.

## Done in v0.39: "Click!" (building that joins up)
- **Everything clicks onto what's there.** Tap again and steps carry on up from the last flight (from the bottom, or standing on it), bridges carry on from steps and from other bridges, straight on or round a corner, and a floor makes a landing at the top.
- **Bridges go out over nothing**: no far side needed any more. The end stands on a pillar of packed snow, ready for the next piece.
- **Blocks, walls, ramps and floors line up with whatever they're next to**, whichever way it's turned. Off the end of a wall, another wall carries on the line. Point at a place that's taken and it finds the nearest one that works.
- **The preview holds still** while your thumb wobbles, clicks along a wall half a metre at a time, and ticks when it catches on something.
- **Battles are for snowballs**: no steps, bridges, bouncers, forts or snowmen in the castle, only walls, blocks, ramps and floors to duck behind.
- Fixed: getting hit splatted far too much snow on the screen since v0.38 (the title screen's splat had the same name). You can't build a second flight of steps inside the first.

## Done in v0.38: one name
- **The name** is Snowtopia. (No more "Snowball Showdown", anywhere.)
- **A proper front door**: a new logo (snow-topped letters with a gold star), a new app icon (Jingle, snowball ready), and a title screen that's a real scene: the whole gang in the square on a clear night, the Great Tree lit up behind them. They wave, hop, look at you, and now and then one of them throws a snowball at the glass. Whoever you play as stands at the front, in their own hat and scarf. The loading screen is the same picture, so the game seems to wake up.
- **The app looks like one thing**: our own copy of the font (it used to fall back to a plain one inside Claude and offline), real portraits for the characters, colourful menu tiles, proper switches and sliders, better light in the character picker.
- **Building is easy**: pick a whole thing, look where you want it, tap once. **Steps** size themselves to whatever tall thing you're facing, **Bridge** reaches across the gap, **Bouncer** throws you six metres up, **Fort** goes up all round you, plus Snowman and the old single Blocks. Everything's drawn in blue before you tap, builds itself a step at a time with a little tune, and Undo takes it down. Snow is free, except in battles.
- **Somewhere to build to**: ten **sky-high presents**, each on top of something too tall to jump on, under a beam of gold light. Walk up to one and the steps are already sketched in, with a button. Three need a bridge as well. Three presents: a title. Six: a scarf. All ten: the Golden Builder Helmet. Tinker Tock's quest is now about them.
- **The build bar fits every phone**, checked on nine sizes. On an upright phone the thumb pads move up out of its way.
- Fixed: scarves went through round tummies and left a loose white bit in mid-air (they hang properly on everybody now); Sprinkles' nose was a plain white disc at night; no outside website is asked for anything any more.

## Done in v0.37: "Mind the Gap" (the Whoosh)
- **The Whoosh, the penguins' underground**: a hole in the ice in six places (the Village, the Summit, Aurora Lake, the Forest, the Hamlet and the Keep), all joined up underneath by five and a half kilometres of ice slides. Hop in at any of them, slide on your behind (penguins go on their bellies), and the steam at the bottom blows you out of another one. A ride is about forty seconds.
- **You choose the way**: every ride splits twice, and you lean left or right where it does; signs say what's down each. Any hole leads to any of four others.
- **Loops, corkscrews, spirals and jumps**: you slide up the walls on the bends, right over in the loops, and across the gaps (you always land). Swipe up in the air for a trick and a push. Arrows, starlight to follow, sheets of ice to smash through, and a colony of penguins on their way to work.
- **Six caverns**, each under the place it belongs to: a waterfall frozen in mid-fall, the Great Tree's biggest root (somebody lives in it), the underside of Aurora Lake with somebody very large swimming along overhead, Lost Property (so THAT'S where your mittens went), a whole carousel, and the Good Ship Marmalade.
- **Lost Property**, a quest from Stationmaster Flapjack: one lost thing is stuck to the wall in each cavern. The reward is the only other Whoosh Crew Cap in the world.
- Slide with your family: everybody down there sees everybody else, the right way up or not. A new tune of its own. With Reduce motion you watch the loops from the side.
- Fixed: the castle's battle panel and the giant snowball's hint could show when you were nowhere near the ground.

## Done in v0.36: "Try the Lid" (fixes, hints and names)
- **Timber Gorge works**: an invisible wall that keeps you from walking over the gap was stopping snowballs too, so the imps on the other side couldn't be hit (nor hit you). Snowballs fly through it now, both ways. The goats on Kicker Slope are fairer targets as well: half of the good throws used to thump into the rock under their hooves.
- **Chests**: they open by themselves when you walk right up to them, like presents and hideout boxes. An opened one looks empty and says when it fills up again. Every shut chest had its lid on crossways, since the very beginning; it's a proper rounded lid now. Castle battles have no chests standing about that never open. The box on the Toy Works roof opens from anywhere on the ridge.
- **Buttons with a thumb on the stick**: phones ignore a tap from a second finger on an ordinary button, so "Open chest" or "Talk" could do nothing while you were still walking. All the buttons you use while playing work with two thumbs now. With two things in reach you get the one you're facing.
- **What to do**: the top of the menu says what to do right now, and the quest list says how. If you've been stuck a while a hint drifts in at the side, in the voice of whoever's helping you (Bjorn, Tinsel, Grumbleton, Santa): a clue first, plainer later. Off with the quest helper.
- **Launchers by name**: switching shows its picture, its name and what it's good at. Hold the button to see them all; the Backpack has the same pictures.
- The quest board in the plaza can be read, and the piles of presents by the Great Tree can be shaken. News from the village doesn't interrupt you down in a delve.

## Done in v0.35: "Home by Starlight" (the score)
- **A score of its own**: 28 pieces for a little chip-orchestra (strings, horn, celesta, harp, music box, sleigh bells, choir, a couple of friendly old-console voices), all played live from sums, no audio files. Three original tunes run through everything: *Home* (the village, the title, the very end), *Adventure* (the snow, the sky, a fight going well) and *Jack's waltz*. Old carols, all long out of copyright, belong to places: Silent Night over the village after dark, O Christmas Tree on the lake, Good King Wenceslas at the Keep, Three Ships at the harbour, Deck the Halls in the hamlet, Jingle Bells on a sled, God Rest Ye Merry for the imps, In the Bleak Midwinter out in the wild at night, Auld Lang Syne at the table nobody came to.
- **It follows you**: layers come in as you move, as snowballs start flying, as a boss changes tricks; drums arrive on the next beat of a fight and leave a few seconds after it's over; a new place comes in on a bar line, up a run on the harp. Each boss has a tune of their own over Leontovych's bells, and it turns to the major when you're winning. Frozen, you hear it through the ice.
- **Little moments** (a quest, a level, a secret, a win) are played by the band, in the key it's already in; so are coins and chests. Santa, Bjorn, Grumbleton, Pip and the rest each have a few notes for hello.
- **The letter**: Jack's waltz starts with a half step up. When he's read his invitation the half step is made whole, and it turns out to have been the start of Silent Night all along.

## Done in v0.34: "The Last Guest" (chapter 5, the end of The Melted Invitation)
- **Santa's sleigh** by the road down to the village: with the four scraps laid out, he flies you as far north as north goes. A ten-second ride with the Eight in harness and Pip doing corkscrews round them, the Frost Palace getting bigger under the northern lights (a tap skips it; off with Reduce motion).
- **The Frost Palace**: the steps and two Cookie Knights on the door; the Hall of Mirrors, where snowballs turn ice mirrors to carry a star lamp's light through two crystals; the Midnight Waltz, seven couples of ice dancers to slip between on the way to their music box; and the Hundred-Winter Table, a party laid for a hundred guests that nobody ever came to, with one scrap of paper in a golden frame.
- **Jack's grand finale**: a giant ice statue of himself, with arms that reach across the room. Step off the shadow, jump the sweep, and hit the crystal on the hand that's stuck. With both hands gone he grows them back, and everybody you've helped comes through the roof: Thunderpaw and Big Bjorn hold its arms, Grumbleton toots, the Waddle Gang take their seats and toss Giant Snowballs, and Pip lands on his head. Then the crystal in the middle, between blizzards.
- **The end of the story**: nobody's beaten. You give Jack his invitation, whole at last, and he reads it. The sleigh flies everybody home to the festival table under the Great Tree and the seat they kept for him. The End.
- **Jack Frost** is a friend from then on, and somebody you can play as (five icicles in a fan). He puts the show on again whenever you like.
- The lock-on goes for the glowing crystals, the camera keeps the giant in view, long speech bubbles wrap and never run off the screen, and the palace is made a little at a time while you walk to the sleigh, so nothing hitches.
- Next: nothing's promised. The story's told; what's left is listed below.

## Done in v0.33: "Nothing Hanging in the Air" (a polish pass over everything already there)
- **A checker that finds loose parts** (`tools/loose.mjs`): it takes every model apart, corner by corner, and lists pieces that touch neither the rest of it nor the ground. It started with 86 kinds of scenery on its list, and nothing is left on it; `tests/loose.test.js` keeps it that way, for scenery, hats, launchers, pets and furniture, in the full look and the plain one.
- **Things stand on the ground**: posts, trunks, stumps, footings and cabins reach down to it on every slope, logs and fires lie along it, and rocks tip with the hillside (`settle.js`).
- **Maple** is a proper moose now: sculpted, breathing, flicking her ears and turning to watch you, harnessed to a rebuilt log sled. Bjorn's belt, braces, axe and chickadees were refitted; so were Grumbleton's coat, Mrs. Claus' neck and the elves' collars.
- **Hats fit**: each character has a measured hat size and height, so nothing hovers over Gingersnap or Tumble any more. The earmuffs go over the top, and the Santa hat, Bjorn's trapper hat, the ice crown and the stripes on the bobble hats were remade.
- **Sledding**: everyone sits on a real sled (slats, runners, a rope), legs out in front, instead of standing through it.
- **The chairlift** goes up on the side you ride. There's a real chair under you now, and under anybody else who's riding.
- **Rock**: Crystal Hollow, the Aurora Perch, Starfall Summit, the owl's rock, the caves and every boulder are sculpted stone with snow on the ledges, instead of blocks and barrels. Whisperfall is a smooth frozen waterfall under a rocky lip.
- **Santa's Toy Works and the Toy Shop** have their names over the door, the Toy Works clock has a little gabled house to live in, and the shop's awning and the cocoa stand were rebuilt.
- **The delves**: garlands, organ pipes, lanterns and icicles hang from something.
- **On screen**: a quest badge no longer sits on the "Talk to..." button, and the room event's title stays on one line.

## Done in v0.32: "Starlight Night" (chapter 4 of The Melted Invitation)
- **The Stables**: a long red barn on the paddock behind the Great Tree, with eight named stalls, Pip's in the middle, a hay loft over it and his springboard out in front. Holly the Herder and her two calves have moved in.
- **Pip**, Santa's youngest reindeer: the fastest on the ground, and he can't fly. Yet. He runs along with you, hops fences, and has another go at flying (WATCH THIS!) every time somebody gives him a tip.
- **Round up the Eight**, in any order, each somewhere that suits them and each with a game of their own on the controls you already know: catch Dasher down the sled run, skate beside Dancer, quieten Prancer's hecklers, find Vixen's bush, point the telescope at Comet's stars, catch Cupid's cookies, jump Donder's stomps, tag Blitzen between flashes. Nobody can lose, and family nearby who are looking too share the win. Each flies home to their stall and passes on a flying tip.
- **Starlight Night**: with all eight home, ride Pip up the path, twice off a springboard (oof), through the shower under the Great Tree and off the third one, up over all of Snowball Kingdom: starlight to catch, star rings for speed, Frost Imps on balloons to pop, the Eight joining in one by one, a palace of ice on the horizon and somebody sitting on a floe all by himself. Then a Pip-landing. He'll take you up again any time, and flies laps of his own.
- **The fourth scrap** is in the hay loft; with four, Nutmeg lays them side by side and works out what they are. Rewards: Co-Pilot's Goggles (looks only) and a star in a jar for the cabin's trophy shelf.
- Santa's sleigh was rebuilt: Holly's calves pull it while the Eight are missing, and the Eight once they're home. The calf pet and the lost calves are proper little reindeer too. The penguin chick pet is called Peep now, so there's only one Pip.
- The quest list shows who's home, with a clue for each one still out.
- Fixed: on phones and tablets the gold notes (nightfall's moonlight trail, Santa's sleigh, a new quest) had never shown; and held upright, a boss's bar sat on top of the warmth bar.
- Next: the finale, the Frost Palace: scrap 5, who the invitation was for, and a seat that's been saved for a hundred winters.

## Done in v0.31: "The Lighthouse Climb" (chapter 3 of The Melted Invitation)
- **Captain Barnacle Grumbleton**, a huge old walrus, can't nap through the snowball battles next door. Pack his igloo with a dozen snowballs (it grows block by block) and his ice boat is yours to borrow. In any order with chapter 2, once chapter 1 is done.
- **The Lighthouse Climb** (delve 3): the boathouse cellar, where Bop Seals knock your snowballs on to bells you can't see; the frozen spiral, with imps shoving barrels of confiscated snowballs down at you; the keeper's den (what a lot of tiny scarves); and the lamp gallery, open to the evening sky above a sea of fog.
- **Gullible**, a seagull who believed Jack Frost when he said the frozen lamp was the biggest fish in the North. Step out of his dive and his beak sticks in the deck. Once he's cross, snowballs do nothing: get the lamp behind you and let him crack the ice himself, three times.
- **The Fjord Run**: a real course out on the fjord, seen from the Overlook's railing. Race Torpedo's Waddle Gang (and anyone in your world who joins in) for the foghorn, with the third scrap rolled up inside. Arrows, kickers and tricks, heaps of snow, coins, a best time to beat. The gang goes a little easier each time you lose.
- The lighthouse beam sweeps the fjord at night once you've lit it. Rewards: Grumbleton's Knitted Scarf (looks only) and a little lighthouse on the cabin's trophy shelf.
- Next: scrap 4 (Pip and the eight reindeer, Starlight Night), then the Frost Palace. On hold: things that take two people, a helper mode for the littlest players.

## Done in v0.30: "Clear view"
- **Messages live at the sides on phones and tablets**, so the middle of the screen stays clear for playing. Quick notes (tips, rewards, quest news, pickups, "Your team takes the lead!") slide in on the left under the warmth bar. News (new places, today's wonder, secret spots, trophies, new launchers and outfits) slides in on the right under the menu button. A phone held upright has one column at the top left.
- What used to sit in the middle for a while moved too: the room event, the castle's battle panel, the battle call, Snowball School and "Frozen solid!".
- Nothing lands on top of anything else any more: messages stack, the oldest makes way when a side is full, they keep off the score and clear of a notch, and the quest marker steps aside for them.
- Combat shout-outs (damage numbers, BONK!, "Perfect dodge!") stay where the action is; the big words are smaller and higher up on phones.
- Computers are unchanged.
- Next: things that take two people, a helper mode for the littlest players, then scraps 3 to 5 of the story.

## Done in v0.29: "New faces in the snow"
- **Cookie Knights** guard Glacier Keep, the forest camp and two rooms of the Icebound Workshop. A giant gingerbread cookie takes everything thrown at the front of them (it has a face, and gets more worried with every bite). They turn slowly, so run round behind and aim for the peppermint on their back; or wait for the cookie to come down as they throw; or crumble it with packed snowballs. Hug one and he shoves you.
- **Snow Moles** live in the new **Molehill Meadow**, between the Keep and the lake. They swim about under the snow as a moving heap with a little orange flag. Jump on the heap, slide into it or pack a big one at it and out he pops, dizzy; or wait for him to come up and throw three at once.
- **The Hat Bandit** finds you in the wilds every few minutes. He tiptoes up behind you, giggling; look round and he's a bush; look away and your hat's gone. One snowball and he drops it. The quest helper points at him, anyone in the family can save your hat (you both get something), and it always comes back, whatever happens.
- Quest **New Faces in the Snow** (Sergeant Sleet), two bounties, three achievements and four hats to earn: the Saucepan Helmet, the Cookie Beret, the Mole Miner's Lamp (it glows) and the Tower of Hats. Looks only, like every outfit.
- **No more stutter when an imp comes back.** Sculpting a character took 40 to 140 ms and was done again for every one that respawned; it's now done once (`AssetManager.rigOnce`), so a respawn takes well under a millisecond.

## Done in v0.28: "It's still there"
- **Your world remembers.** Everything built in a family's world stays built, and so does the cabin. The free server has no database, so the family's own devices hold the memory: the Room hands each one a small copy when something changes, and when a world opens empty, whoever arrives with the newest copy gives it back. The Room puts every piece through the ordinary building rules first, and never builds over what people have just made. Up to 48 pieces a person at a time and 120 in a world (the oldest crumbles past that). Playing on this device only works the same way.
- **The Family Cabin**, on the road to the Toy Works: nine spots (rug, sofa, bed, corner, table, play corner, wall, lights, front yard) with 28 things to put there, 19 of them bought with coins (3,750 in all; the toy shop's outfits came to 670). Bought once for the whole family, free to swap after. A trophy shelf, a frame with room for the invitation's five torn pieces, and your pets napping by the fire. The Mayor's new quest shows you in. Family → "Go to our cabin".
- **Move my progress** (Settings): a link, or a code to paste, with everything you've earned, your family code and your world in it. The other device asks before replacing anything. Nothing is stored on a server.
- Forts are drawn in one go per kind of piece, so a big one costs about the same as a single block.

## Done in v0.27: "Clear air"
- **Light and air.** Daytime haze turns blue with distance instead of white, so the mountains have shape and the summit looks out over the whole valley. A warmer sun, bluer shade on the snow, slightly richer colour. The clearer the weather, the more shows through the haze; a blizzard still closes in.
- **Thunderpaw's Hollow is rock now.** Each wall is one sculpted sheet of boulders and ledges with its shading baked in and snow lying on the ledges, in place of pebbles on a flat backing. It draws 30% fewer triangles (107,000 to 75,000).
- **Landmarks.** A gold star on the Toy Works' roof (lit at night), a bigger star on the Great Tree, taller spires with proper flags on two of the castle's towers.
- **Signs** have a bigger board and bigger outlined letters, and stay readable with the sun behind them.
- Frame cost on the test machine, eight views, GPU work forced to finish: about the same as v0.26 (1,509 ms against 1,579 ms in total, within its usual spread), with the same draw calls.

## Done in v0.26: "Finishing touches"
- **The iris.** Going through a delve's door, riding a lift or chute, Go to and joining a world close the screen to a circle and open it again where you arrive (it also covers the moment a delve is first built).
- **Boss entrances.** Thunderpaw and Jack Frost walk on with the camera on them, their name up and bars top and bottom, for 2.5 s; they can't be hurt or throw meanwhile, and a tap skips it.
- **Title cards** land a letter at a time, with the line under them on a ribbon you can read over snow. Your character cheers when you get something new to keep. Tiles and hotbar slots give a little when pressed.
- Fixed: two sounds shared names with older ones, so breaking out of ice played a snow globe's chime and deep rumbles played the Avalanche Roller's growl. A test now keeps names unique.
- All of it is CSS and one camera blend (nothing extra to draw in play), and all of it is off with Reduce motion.

## Done in v0.25: "Roll it!"
- **Giant snowballs you can roll.** Run into one and it rolls where you're heading (both hands on it, no new button). It grows on snow up to 4.6 m across, leaves a groove, picks up speed downhill, flattens Frost Imps, tumbles anyone in the way (never freezes them, never whoever's pushing) and bursts if it slams into something. Snowballs thrown at one stick to it. Three to find: by Aurora Lake, on the village green, at the top of the sled run. Left lying about, it crumbles and a fresh one turns up where it started.
- **Penguin Bowling** on Aurora Lake: ten penguins in scarves queue up in a triangle, flap when they see it coming, toboggan off on their tummies, knock each other over, and waddle back for more. A score each go, "STRIKE!" with fireworks for all ten, a little XP and coins (more for your first strike). On the map, with a sign by the shore.
- The Room decides all of it, so everyone in a family world pushes the same ball and sees the same strike; your own push is predicted with the same physics so it answers at once.
- Built light: three ball meshes, and the penguins and grooves in three instanced draws that switch off away from them (at most 6 more draw calls of about 250 on the lake shore, 0.03 ms of script a frame). None of it in battles.

## Done in v0.24: "The Melted Invitation, chapter 2"
- **Big Bjorn Bramblebeard's lumber camp**, up the mountain beside the chairlift: a log cabin with a smoking chimney, a campfire to warm up at, log piles, a sawhorse and chopping block, Maple the moose (knitted scarf) with Bjorn's log sled, an arm-wrestling stump, a sign, snowbanks from the avalanches, and yeti footprints the size of sleds leading up the slope to a cave mouth breathing steam. Bjorn himself: seven and a half feet of plaid flannel, a braided beard with chickadees in it (they pop out and chirp when you talk to him), tall tales and "TIMBERRR-RIFIC!". The camp is a new place to discover and is on the map, with the cave.
- **Footprints in the Snow** (Bjorn's quest, after the Workshop). The cave only lets in people Bjorn has sent (or who've been). The quest box and the gold marker point at the cave; a marker for someone inside a walk-in building now points at its doorway first (Tinsel, the frosted door).
- **Thunderpaw's Hollow**, the second delve: the Steam Caves (warm vents, giant prints going in); Timber Gorge, where Frost Imps on the far ledge pester Bjorn until you freeze them, and then he fells a pine across the gap ("TIMBERRR!") as a log bridge you walk over (a pit with a ramp out if you fall); the Kicker Slopes, where Cliff Kickers (mountain goats) kick snowslides down their lanes while you climb (jump them or dodge; a slide bowls you back down a bit but never freezes you; a snowball shoos a goat off for 12 s); the Springboard Shaft (Bjorn's red-and-white springboards up two ledges, then an icy ledge); and the Steamspring.
- **Thunderpaw**, the oldest yeti, as tall as a cottage (about 7 m), blue-grey fur, frost crystals on his shoulders and icicle eyebrows. He isn't a villain: Jack froze his hot spring and he's grumpy. He heaves boulders in high lobs (a glowing ring shows where each will land) that shatter into heaps of snowballs: walk over a heap for Giant Snowballs. At two thirds he stomps, and a snow wave rolls out across the floor (jump it). At a third he's worn out (his bar stops there: snowballs can't finish him) and the three steam vents' ice plugs glow: two packed snowballs (or Giant ones) crack and pop each plug, and a freed vent warms you like a campfire. The last one bursts the Steamspring back to life: he wades in with a happy sigh, sits in the warm water, gives the biggest hug in the North and laughs so hard snow shakes down from the roof. Everyone inside gets the win. The second scrap of the old invitation floats up in the spring ("...the very first Snowball Fest..."), an ice chute opens to slide back out, Bjorn turns up at the spring, and Thunderpaw visits the camp from then on (Bjorn and he arm-wrestle every evening). The reward is Bjorn's Trapper Hat.
- Delves are built only in your own world (never in a battle), each the first time it's wanted, so a 4v4 doesn't carry two caves it can't reach.
- In a delve the top label shows the room you're in (Timber Gorge, the Steamspring...), there's no snow falling and much less haze, and only the delve you're in is drawn. The boss bar can carry a line under the name ("Break the ice plugs: 1/3") and warm colours for a boss you cheer up rather than beat.
- Fixed: a boss's damage number could show a long decimal; the "no building down here" message named Santa's machine floor in any delve; the Places count on the Collection page counted rooms of buildings too.
- Next: the critters (penguins, Tumble Cubs, Drift Foxes...), the Lighthouse Climb, the reindeer roundup and Starlight Night, and the Frost Palace finale.

## Done in v0.23: "Where do I go?"
- **Quest helper.** A gold marker floats over where to go next, with the distance: the villager to talk to, the lost calves, the snowflakes, the frosted door... (or, with no quest on, the nearest villager with a new one for you). Close by it sits above the villager's own tag so their ! or ? still shows. When the place is off to the side or behind you, the marker waits at the edge of the screen with an arrow, and straight behind you it sits at the bottom ("turn round"). It shows on the minimap rim too. "Follow" in the quest list picks which quest it follows (the followed one is marked ◆ in the quest box); Settings → "Quest helper" turns it off.
- **Down in a delve, step by step.** The quest box says what to do next in there (freeze the Frost Imps on the belts, 2 left; thaw the ribbon cannon, 60%; light the boilers, 1/3; into the Clockwork Hall; out-snowball Jack; find the real Jack by his sparkly footprints; pick up the scrap; ride the lift), and the marker points at it: the nearest imp, the cannon, the nearest cold boiler, the hall, the scrap, the lift.
- **Your own map marker.** Hold a spot on the map (or right-click on a computer) to drop a blue marker there. It shows in the world like the quest helper (blue, with the distance and an edge arrow) and on the minimap, so you can follow it without opening the map again. Tap it on the map to take it away; it clears itself when you get there. It's saved with your profile.
- **The Backpack's Outfit tab.** Everything you've found to wear (hats, scarves, snowball trails, freeze finishers, titles, pets) in one place, with how many of each you've found, and you can put it on right there in the middle of a game: everyone sees it straight away (the Room checks you own it). Looks only, on purpose: outfits never change how strong you are, so nobody is behind for wearing the starter beanie. Colours stay in Characters.
- **The Icebound Workshop looks like Santa's workshop.** Pine garlands with twinkling fairy lights swag along every wall and over every doorway; toy blueprints, paintings and notice boards hang between the posts; a wooden sign over each doorway shows what's through it (belts, a present, a flame, a cog); red carpet runners lead you through; candy-striped wallpaper in the Wrapping Room. The Clockwork Hall has red and gold pillars wound with lights, banners, organ pipes round the clock, giant baubles, a walnut and cream floor, and Jack's ice creeping in from the corners. (Graphics: Low gets plainer garlands.)

## Done in v0.22.1: snowballs in the delve
- Fixed: no snowball could fly in the Icebound Workshop. Ball flight dropped anything over 160 m up, and the delve sits at 1200 m, so every throw (yours, the Frost Imps', Jack's) vanished as it left the hand. Down there a snowball's ground is now the delve's floor, so throws fly, splat, bounce and roll as they do outside.
- Jack Frost is fairer to kids: he skates a little slower (slower than you walk at first) and stops to pose and throw every 4 to 5 seconds, the moment to hit him. Lock-on aim leads him as he skates.
- Tests now throw real snowballs down there (at a Frost Imp, at the ribbon cannon, Jack's at you), on the server and through the game's own aiming in the browser.

## Done in v0.22: "The Melted Invitation, chapter 1"
- The story begins. Long ago Jack Frost's invitation to the very first festival rode north in a sleigh driver's mitten, right beside the cocoa urn, and arrived as a soggy blob. Nobody ever knew. He tore it into five pieces, flung them into a blizzard, and has crashed the festival every year since. This year he froze the toy machines under Santa's Toy Works.
- Santa's Workshop moves in: Santa, Mrs. Claus, Tinsel the workshop foreman (twelve-bell hat, clipboard, whistle) and Nutmeg the toymaker (goggles, leather apron) stand inside the Toy Works, each with their own lines. Pepper (the toy shop) has some lore lines too.
- The first delve, **The Icebound Workshop** (Tinsel's quest). A frosted door in the Toy Works leads down to five rooms: the Machine Stairs; the Conveyor Freeze (frozen belts that still run, Frost Imps on the shelves, an ice wall that melts when they're frozen); the Wrapping Room (snowballs thaw a ribbon cannon out of a block of ice, and it blasts a heap of frozen ribbon rolls out of the doorway); the Boiler Room (light three boilers to melt the hall's ice); and the Clockwork Hall.
- The first boss, **Jack Frost**: he drops in through the skylight, skates round the hall flicking frost-paint snowballs and striking poses for a fan of three; at two thirds of his warmth he splits into three (the ice copies shatter at a touch, and only the real Jack leaves sparkling footprints); at a third he freezes the floor into a rink (the four warm vents keep a patch clear and warm you up). Out-snowballed, he never freezes: he bows ("Brrr-illiant... but this isn't over!"), escapes through the skylight and drops a scrap of an old invitation. Everyone inside gets the win, the scrap, and a lift back up. Nutmeg reads it ("...vited"), and Tinsel's spare twelve-bell hat is the reward.
- Delves are built high above the world in a "pocket" (far past the camera's view from the ground), so the same Room, physics, lighting and renderer run them. The Room decides everything: who may go in (the quest, or having been), the imps, the gates, the cannon, the boilers, the boss and the rewards; nobody can walk between the ground and a delve or past a shut gate by claiming to. A delve puts itself back as it was 40 s after the last person leaves, so a family can play it again (lighter rewards after the first time). Frozen down there, you come back at the furthest room you'd reached. Go to takes you to a family member down there too.
- Snowby the Snowman (the playable snowman's new name; saved characters keep it).
- The camera keeps clear of walls beside it (the edge of the view could see through a wall right next to it).
- Go to no longer puts you on the far side of a wall from your family member (its wall check never worked).
- Next: chapter 2 (Big Bjorn Bramblebeard's camp and Thunderpaw's Hollow), the critters (penguins, Tumble Cubs, Drift Foxes...), the Lighthouse Climb, the reindeer roundup and Starlight Night, and the Frost Palace finale.

## Done in v0.21: "Characters come alive"
- Feet stay put: each step comes from the ground actually covered. A planted foot sweeps back under the body at exactly the running speed, while the other one tucks up and swings through. Measured side-on, a planted foot now slides about 2% of the running speed (before: about as fast as the character moved). A walk rides up over each step with both feet down for a moment; from a jog up there's a flight between steps that turns into a bouncy run. Little legs take quicker steps.
- Throws use the whole body: a step onto the front foot, a stretch up the back and a squash as the weight lands, and a hop on a fully packed throw. An arm that's already wound up whips straight over, so the arm and the ball leave together. Launchers kick in the hands.
- Hits rock the body the way the snowball was flying, with flailing arms and a wince. Jumps stretch on take-off and squash on landing (harder landings squash more). Characters lean into speed, braking and turns.
- Faces: blinks (sometimes a double blink), eyes that dart about and look at what you aim at or at the nearest person, and expressions. A shout when throwing, a grin at speed, a wince when hit, squinting while packing a throw, chattering when cold.
- Standing still, each character fidgets in their own way. They glance round, stretch and yawn, kick at the snow, bounce on their toes, rub their mittens when cold or tap a foot. Waddles flaps and Snowby sways. NPCs and the character-select preview look at you.
- No more rosy cheeks on any character.
- A new epic launcher, the Snow Blower. Hold it down and it roars out a gusty cone of powder: a little warmth per puff, a gentle push that keeps your feet on the snow, and Snowed In (slowed) after a second in the spray. It never crits, and a burst counts as one throw. Blocking soaks it up for a sliver of stamina. Bots spray it in bursts.
- Held launchers point where you aim. Raising the arm to fire used to tip them up at the sky.
- Next: the same planted-foot stride for Snowby's hop and Waddles' waddle; feet that follow slopes (foot IK); a turn-on-the-spot shuffle.

## Done in v0.20.2: "iPad fixes"
- Cheaper snow: the snow's dunes, ripples and grain come from a small baked noise texture (`client/js/engine/noise.js`: the noise and its exact slope, 8-bit, with mip levels) read three or four times per pixel, instead of 14 noise calls (about 1,000 math operations, half of all the lighting work). The ice and character shading are compiled only into their own shader versions, and every version is compiled on the loading screen (`Renderer.warmPrograms`), so nothing stalls mid-game. Panels no longer blur the game behind them on phones and tablets.
- The character no longer walks on by itself: letting go of the move pad while sneaking left the stick pushed. A safety net also lets go of the pads whenever the screen reports no fingers, the app is hidden or loses focus, or a menu opens; a cancelled touch never throws or jumps; a finger that lands on the throw pad and lifts without moving always throws, even after a slow frame.
- Pinch on tablets: a circle round each pad belongs to the thumbs and the rest of the screen to the camera; pinches can start with the fingers spread wide, the second finger may land up to 1.5 s later, a re-grip carries on, and Safari's own pinch (a trackpad) zooms too.
- Sound on iPhones and iPads: it starts on a finger lifting or a click (Safari ignores a finger landing), comes back after the app was in the background ("interrupted"), and plays like a media app so Silent Mode doesn't mute it.
- Portrait: the Snowball School banner no longer covers the castle's battle panel (the top-centre stack moves below it).

## Done in v0.20.1: "Smooth on iPads too"
- Big screens draw a sensible number of pixels: on Auto, phones and tablets get a pixel budget (an iPad drew 1.9 million pixels a frame, about three times a phone; now about 1 million). Phones are unchanged.
- A stronger automatic quality governor (`client/js/engine/governor.js`): while frames stay slow it steps down one level at a time (resolution 85%, no AO, 72%, no glow pass, 60%, no shadows, 50%, shorter view), faster when very slow, and earns the looks back when there's room. iPads count as touch devices even with a keyboard attached.
- The frame-rate counter is honest: it used to stop at 20 (the game step is capped at 1/20 s); now it shows the real number, the picture size, CPU time a frame and any automatic savings.

## Done in v0.20: "Ready to share"
- A logo: the snowball buddy (a cheerful snowball in a red knit beanie) as the app icon, and the "Snowtopia" wordmark with the buddy as its o, on the loading and title screens. Icons for Android (including the round mask), iPhone, computers and browser tabs, and a link-preview picture.
- Get the app: the browser's install where it has one, Safari's Add to Home Screen steps on iPhones; opened from the home screen it's full screen with no install or full-screen buttons.
- Deploy: the server serves the new image types and gives link previews a full address; DEPLOYMENT.md walks through GitHub, Render and installing on phones.
- Next: a Google Play listing through PWABuilder, if wanted.

## Done in v0.19: "More toys, less flicker"
- Seven new launchers with their own tricks: Gumdrop Goo Blaster (sticky boots), Ice Puck Skipper (skips), Snowflake Boomerang (comes home, catch it), Gusty Fan (pushes), Avalanche Roller (rolls and grows), Snow Globe Lobber (lobs and shatters into six), Aurora Comet (flies through two people).
- Launcher loot by rarity, preferring launchers you haven't got; presents give launchers less often.
- Battles: fewer pickups at once, mirrored pairs, a rare one on the keep, a shuffled deck, longer respawns, a loadout of three, bots pick them up too.
- The big launcher card only the first time; a small chip after that.
- Flicker: far groups dissolve instead of popping, night lights hand over smoothly, floorboard gaps closed, castle mortar filtered, interiors drawn farther, a finer depth range.
- Next: a launcher collection page (all 17, which you've found), a "favourite launcher" to start Adventure with, and bots that go for the pickup on top of the keep.

- v0.18.1: a full-screen button on the title screen, in the game menu and in a computer's pause menu.
- One Play button straight into Adventure, a random first character, building after Snowball School, trophies and character choice inside the game, no tip pop-ups during school.
- Family worlds with 4-picture codes, a picture keypad, invite links, remembered families, Menu → Family with Go to; no quick play or strangers.
- Battles start from the red and blue circles at Glacier Keep: countdown, three game pictures, the battle horn, private ticketed battle rooms with labelled bots, and back to the circles at the end.
- Next: family codes that follow a household across devices (with server-side profiles), a "ready" tap so the countdown can start early with fewer people, and a co-op mode at the circles (everyone on one team against the Imp Chief).

## Done in v0.17: "Where the land ends"
- Frostwatch Overlook behind Glacier Keep: a railed terrace on a sea cliff over a frozen fjord (icebergs, a lighthouse with a sweeping beam), a working telescope (the summit one works too), a lookout deck with a golden chest, and the Frostwatch Zipline back over the curtain wall into the keep.
- Aurora Lake's ice: the cracks are inside the ice now (fresh cracks, deep fracture planes, bubbles, skate trails, drifted snow), and the lakebed no longer shows through as pale squares.
- Next: let the rinks and the river use the same in-ice shading; a second zipline (the summit to the village?).

## Done in v0.16: "Faster sleds"
- The sled is the fast way around: a comfortable thumb push is full throttle, past a sprint within a second, cruising at half again a sprint on the flat and up to 30 m/s downhill; speed shows through a wider view, an edge blur and air rays, wind streaks, powder spray, a wind roar, a tuck and lean, and the camera looking down the hill. Server checks still hold.
- Next for sleds: the Great Sled Race mode on the marked run, and a snowboard as a second ride.

## Done in v0.15: "Come inside"
- Three walk-in buildings (Holly Cottage, Tinker's Toy Shop, Santa's Toy Works) with furnished, lit interiors, chests and discoveries; the Great Tree properly decorated (everything on the branches, glowing bulbs, ornaments, tinsel, fairy lights); snow piles draped on the ground with natural shapes; real window glass (sky by day, warm rooms at night, light spill).
- Next for interiors: more buildings (the gingerbread houses, the old cabin), NPCs who live inside, and indoor lighting for characters.

## Done in v0.14: "Learn it, keep it cool, soften it"
- Snowball School (hands-on tutorial with an animated finger, Snowball Scholar achievement), Battery saver (60 fps, on by default on phones), a softer world (bevelled scenery, thick rounded roofs with snow blankets, round snow, branchy pines).

## Done in v0.13: "See more of the world"
- v0.13.2: Show frame rate works when switched on mid-match and is readable (a pill under the warmth bar; it used to be tiny white text at the bottom left, invisible on snow and under the thumb).
- v0.13.1: ice toned down (the lake no longer blooms, clear ice darker than snow, castle ice solid, icy glows soft and night only).
- Settings → Camera distance (Close / Normal / Far), a farther Normal default, two-finger pinch zoom (into first person and back), Ctrl + wheel on computers, and props beside the camera dissolve instead of blocking the view.

## Done in v0.12: "Animated-film characters"
- Every character re-sculpted with smooth surfaces, soft colour gradients, living eyes with lids, flush faces, and a character shader (glossy, skin, felt, fur, snow).
- Tumble the yeti made cuddly; the imps cheeky; NPCs share the new models. Near builds lighter than before.

## Done in v0.11: "What's around that corner?"
- Secrets glow from afar, sparkle more up close and play a faint music box; bigger, sequenced discovery moments.
- Six secret spots just out of jumping reach (build up, springboards, an erupting geyser, a night-time ice bridge) with their own treasure.
- Springboards with timed bounces, a geyser on a cycle, a belfry bell everyone hears.
- A wonder of the day, night trails to moonlight gifts, the starlit ice bridge, Santa's golden bell and present refills.
- Cooperative room events (Snowball Star, Snowman Parade, Lantern Lights) and a starfall finale for the Great Tree.

## Ideas for exploring next
- Seasonal wonders tied to the real calendar (a New Year's fireworks night, a snow-day blizzard event).
- More secret spots in the far corners, and a "secret map" item that marks one you haven't found.
- A room event against a friendly giant (a Snow Golem you pelt together) and a weekly event with a bigger cosmetic.

## Ideas for the RPG layer next
- Server-signed profiles so achievements, stars and coins can't be edited locally (pairs with the profile item below).
- A per-match "power curve" in Adventure: a choice of small perks when you level up during a session.
- More elites (a Snow Golem guarding the summit), a weekly bounty with a bigger cosmetic reward.

## Next milestone (v0.2): "Keep my progress safely"
1. Server-side profiles: HMAC-signed profile blobs (stateless, survives redeploys) or Render Postgres. Make online rewards tamper-proof.
2. Optional parent-set "family code" so public rooms can be limited to known players.
3. Spectate when frozen in Freeze Tag; join-in-progress camera.
4. Real-device performance pass on a mid-range Android phone and an older iPhone; tune presets from measurements.

## v0.3: "Bigger winter"
- Personal cabins (decorate, display trophies and pets), cooperative build areas that persist.
- Boss event: the Gingerbread Giant or a runaway toy robot.
- Great Sled Race mode (checkpoints on the existing sled run), Snow Fort Siege mode.
- Ice fishing mini-game at the huts; snow angel collection; more NPC quests.
- Vehicles: snowmobile, flying sleigh ride with Santa.

## v0.4: "Real art"
- Replace hero assets via the manifest: characters (rigid-part GLBs first, skinned later), launchers, cottages, trees.
- Developer asset previewer page (load GLB, scale/rotate, export manifest entry).
- Skeletal animation support in the GLB loader; texture support for merged props.
- Professional music and sound effects through `assets/manifest.json` `audio` keys.

## Ongoing
Accessibility (colour-blind icons on more UI, subtitles for audio cues), seasonal festivals beyond Christmas (Lantern Night, Spring Thaw), localisation.
