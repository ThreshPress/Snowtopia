// Quests are data-driven. Step types understood by the Room's quest engine:
//  talk(npc) · hitTarget(count) · openPresent(count) · deliver(npcs) · rescue(count)
//  collect(kind,count) · mob(kind,count): crumble a cookie or outfox its knight, pop a mole · freezeImp(count) · lightTree · build(piece,count) · sky(count): sky-high presents reached · delve(id): beat that delve's boss
//  pack(count): snowballs packed on to Grumbleton's igloo · race(id): beat the Waddle Gang down the Fjord Run
//  ski(id): that slope ridden to the bottom · slopes(count): different slopes ridden · medals(count): medals won on Mount Marzipan
//  deer(count): Santa's reindeer rounded up · fly: fly with Pip on Starlight Night
//  (a step's `nag`: what the quest's giver says if you ask again before it's done)
//
// v0.22: The Melted Invitation. Long ago Jack Frost's invitation to the very first festival rode north in a sleigh
// driver's mitten, right beside the cocoa urn, and arrived as a soggy blob. Nobody ever knew. He tore it into five
// pieces, flung them into a blizzard, and has crashed the festival every year since. Chapter 1 is below; each
// chapter ends with a scrap of that invitation.
export const QUESTS = {
  welcome: {
    id: 'welcome', name: 'Welcome to the Kingdom!', giver: 'mayor',
    intro: ["Well hello there, new neighbour! I'm Mayor Marzipan.", "Every good villager can throw a snowball. Show those practice snowmen what you've got!"],
    steps: [
      { type: 'hitTarget', count: 3, text: 'Hit the practice snowmen' },
      { type: 'openPresent', count: 1, text: 'Open a wrapped present out in the snow' },
      { type: 'talk', npc: 'mayor', text: 'Return to Mayor Marzipan' },
    ],
    outro: ['Splendid! You are officially part of Snowball Kingdom. Take this hat, it suits you!'],
    reward: { xp: 150, coins: 40, cosmetic: 'hat_pompom' },
  },
  cocoa: {
    id: 'cocoa', name: 'Cocoa Run', giver: 'auntie', requires: 'welcome',
    intro: ['Oh, my paws are full! Could you carry some hot cocoa to my friends?', 'Old Floe fishes on Aurora Lake, Tinker Tock is at the Toy Works, and Holly minds the reindeer.'],
    steps: [
      { type: 'deliver', npcs: ['fisher', 'tinker', 'keeper'], text: 'Deliver cocoa to Floe, Tinker Tock and Holly' },
      { type: 'talk', npc: 'auntie', text: 'Return to Auntie Cocoa' },
    ],
    outro: ['You are a treasure! This little chick has been following my cocoa around. I think it likes you.'],
    reward: { xp: 200, coins: 60, consumable: 'cocoa', qty: 3, pet: 'chick' },
  },
  reindeer: {
    id: 'reindeer', name: 'Runaway Reindeer', giver: 'keeper', requires: 'welcome',
    intro: ['Three of my reindeer calves wandered off during the last blizzard!', "One's in Frostpine Forest, one up the mountain, one by the penguins at the lake."],
    steps: [
      { type: 'rescue', count: 3, text: 'Find the lost reindeer calves' },
      { type: 'talk', npc: 'keeper', text: 'Return to Holly the Herder' },
    ],
    outro: ['All home safe! Button here refuses to leave your side. Will you look after him?'],
    reward: { xp: 250, coins: 80, pet: 'calf' },
  },
  imps: {
    id: 'imps', name: 'Imp Mischief', giver: 'sergeant',
    intro: ['Halt! Er, hello. Snow imps have taken over Glacier Keep and the forest camp.', 'Freeze six of the little rascals and the keep is ours again.'],
    steps: [
      { type: 'freezeImp', count: 6, text: 'Freeze snow imps' },
      { type: 'talk', npc: 'sergeant', text: 'Report to Sergeant Sleet' },
    ],
    outro: ['Outstanding throwing, recruit! Take the Blizzard Blaster from our armoury.'],
    reward: { xp: 250, coins: 60, launcher: 'blizzard' },
  },
  // the three creatures with tricks of their own (v0.29)
  rascals: {
    id: 'rascals', name: 'New Faces in the Snow', giver: 'sergeant', requires: 'imps',
    intro: [
      'Good timing, recruit. There are new faces out there, and they don\'t play like imps.',
      'Two of them at the Keep are hiding behind cookies. COOKIES! Get round behind them, or pack your snowballs big and crumble those shields.',
      'And something is swimming about under Molehill Meadow, over between the Keep and the lake. See a heap of snow moving? Jump on it!',
    ],
    steps: [
      { type: 'mob', kind: 'knight', count: 2, text: 'Beat Cookie Knights: crumble the cookie, or get behind it' },
      { type: 'mob', kind: 'mole', count: 3, text: 'Pop Snow Moles out of Molehill Meadow (jump on the moving heaps!)' },
      { type: 'talk', npc: 'sergeant', text: 'Report to Sergeant Sleet' },
    ],
    outro: [
      'Crumbs on your scarf and snow in your boots. That\'s how you know it was a good day! Have my spare helmet. It\'s a saucepan. It\'s a very good saucepan.',
      'One more thing: hold on to your hat out in the wilds. Someone with a stripy tail has been collecting them.',
    ],
    reward: { xp: 350, coins: 120, cosmetic: 'hat_pan' },
  },
  cabin: {
    id: 'cabin', name: 'A Place of Your Own', giver: 'mayor', requires: 'welcome',
    intro: [
      'You\'ve settled in so nicely that the village had a whip-round. See the big cabin on the road to the Toy Works? It\'s your family\'s now!',
      'It\'s a little plain. Go in and choose something new for it. Whatever you pick stays, for the whole family.',
    ],
    steps: [
      { type: 'home', count: 1, text: 'Go into the Family Cabin and pick something new for it' },
      { type: 'talk', npc: 'mayor', text: 'Tell the Mayor how it looks' },
    ],
    outro: ['Splendid! It already looks like somebody lives there.', 'Build a snow fort outside while you\'re at it. It\'ll still be standing next time you visit.'],
    reward: { xp: 200, coins: 80 },
  },
  star: {
    id: 'star', name: 'Light the Great Tree', giver: 'mayor', requires: 'welcome',
    intro: ['The star on our Great Tree shattered into five glowing shards!', 'They landed in the grotto, on the summit, atop Glacier Keep, on the lake island and in the Gingerbread Hamlet. Everyone can help collect them!'],
    steps: [
      { type: 'collect', kind: 'shard', count: 5, shared: true, text: 'Find the star shards (shared with everyone here)' },
      { type: 'lightTree', text: 'Light the Great Tree in the village plaza' },
    ],
    outro: ['Look at it SHINE! The whole Kingdom thanks you!'],
    reward: { xp: 400, coins: 100, cosmetic: 'hat_star' },
  },
  flakes: {
    id: 'flakes', name: 'Golden Snowflakes', giver: 'crumbs',
    intro: ['Psst. Twenty golden snowflakes are hidden around the Kingdom. On rooftops, in caves, up towers...', 'Find ten and I will bake you something VERY special. Well, a launcher. A golden one.'],
    steps: [
      { type: 'collect', kind: 'snowflake', count: 10, text: 'Collect golden snowflakes' },
      { type: 'talk', npc: 'crumbs', text: 'Visit Crumbs in the Gingerbread Hamlet' },
    ],
    outro: ['Ten! You have sharp eyes. One Golden Snowball launcher, fresh from the oven.'],
    reward: { xp: 300, coins: 50, launcher: 'golden' },
  },
  builder: {
    id: 'builder', name: 'Snow Architect', giver: 'tinker', requires: 'welcome',
    intro: ['Santa\'s sleigh went over a bump on the way in, and ten golden presents fell out the back!', 'And where did they land? On top of the ten tallest, silliest things in the Kingdom. Far too high to jump.', 'But snow is just steps that haven\'t been built yet! Walk up to a stack and build yourself a way up.'],
    steps: [
      { type: 'sky', count: 1, text: 'Build your way up to a sky-high present', nag: ['See the gold light by the Belfry? Stand at the bottom, and build!'] },
      { type: 'build', piece: 'snowman', count: 1, text: 'Build a snowman to celebrate' },
      { type: 'sky', count: 3, text: 'Reach three sky-high presents' },
      { type: 'talk', npc: 'tinker', text: 'Show Tinker Tock' },
    ],
    outro: ['Marvellous engineering! Steps, bridges, the lot!', 'Here, a Bauble Bouncer from the toy line. There are more presents up there, if you\'ve a head for heights.'],
    reward: { xp: 180, coins: 40, launcher: 'bauble' },
  },
  // Chapter 1 of The Melted Invitation
  icebound: {
    id: 'icebound', name: 'The Icebound Workshop', giver: 'tinsel', requires: 'welcome',
    intro: [
      'This is NOT on the schedule! Four days to Christmas Eve, and Jack Frost has frozen every toy machine under the Toy Works solid!',
      'The way down is the frosted door behind me. Thaw the machine floor, room by room, and find that frost-painting rascal.',
      'Be careful down there. And be back by tea time. That is also on the schedule.',
    ],
    steps: [
      { type: 'delve', id: 'workshop', count: 1, short: 'The Workshop', text: 'Thaw the Icebound Workshop and beat Jack Frost' },
      { type: 'collect', kind: 'scrap', item: 1, count: 1, text: 'Pick up the paper scrap Jack dropped' },
      { type: 'talk', npc: 'nutmeg', text: 'Show the scrap to Nutmeg at her workbench' },
    ],
    outro: [
      'Ooh, let me see. "...vited." Old paper. Very old. And it smells like cocoa!',
      'That swirly writing is Santa\'s. Why would Jack be carrying something Santa wrote? I\'ll pin it above my workbench till we find out.',
      'Oh! Tinsel left you this. His spare hat, all twelve bells. He counted them twice.',
      'And Big Bjorn sent word from his lumber camp by the chairlift: something enormous is stomping about up on the mountain. He could use a hand!',
    ],
    reward: { xp: 500, coins: 120, cosmetic: 'hat_bells' },
  },
  // Chapter 2 (v0.24): Big Bjorn Bramblebeard and the yeti of the mountain
  footprints: {
    id: 'footprints', name: 'Footprints in the Snow', giver: 'bjorn', requires: 'icebound',
    intro: [
      'TIMBERRR-RIFIC! A visitor! Mind the snow. That\'s the third avalanche on my camp this week.',
      'And look at THOSE. Footprints the size of sleds, all the way up to the old steam caves. Thirty years I\'ve chased the yeti of the mountain. He\'s real. And he\'s GRUMPY.',
      'Follow the prints into the cave. I\'ll be right behind you with my axe, and if there\'s a gap, I\'ll chop you a bridge!',
    ],
    steps: [
      { type: 'delve', id: 'hollow', count: 1, short: 'Thunderpaw', text: 'Follow the footprints into Thunderpaw\'s Hollow and cheer up the grumpy yeti' },
      { type: 'collect', kind: 'scrap', item: 2, count: 1, text: 'Fish the paper scrap out of the Steamspring' },
      { type: 'talk', npc: 'bjorn', text: 'Tell Big Bjorn about Thunderpaw, back at the lumber camp' },
    ],
    outro: [
      'He\'s REAL? And he HUGGED you? TIMBERRR-RIFIC! (The chickadees in his beard pop out and cheer.)',
      'Another scrap of that old letter, eh? "...the very first Snowball Fest..." A party invitation! Nutmeg will want to pin this one up next to the first.',
      'Here, my spare trapper hat. Warm as a hug from a yeti. Well. Nearly.',
      'And if you\'re off exploring: the old lighthouse has gone dark. Captain Grumbleton\'s stamping about on the Overlook behind Glacier Keep. Louder than ME, he is!',
    ],
    reward: { xp: 600, coins: 150, cosmetic: 'hat_trapper' },
  },
  // Chapter 3 (v0.31): the Frostwatch lighthouse
  beacon: {
    id: 'beacon', name: 'The Lighthouse Keeper', giver: 'grumbleton', requires: 'icebound',
    intro: [
      'Keep it DOWN out there! Hmph. Four snowball battles before lunch, and not one wink of sleep. Captain Barnacle Grumbleton. I keep the lighthouse. Or I did.',
      'Jack Frost froze my lamp solid. No light, no foghorn, and Santa\'s sleigh flies home through this fog on Christmas Eve! I\'d row out and see to it myself, if I weren\'t so TIRED.',
      'You want to help? Then help me nap. There\'s the frame of an igloo. Pack it thick with snowballs, so thick I can\'t hear that racket, and you can borrow my ice boat.',
    ],
    steps: [
      { type: 'pack', count: 12, text: 'Throw snowballs at the igloo frame to pack it thick', nag: ['Hmph. I can still hear them. Thicker! Throw your snowballs right at the frame.'] },
      { type: 'delve', id: 'lighthouse', count: 1, short: 'The lighthouse', text: 'Take the ice boat to the lighthouse and thaw the lamp', nag: ['Lovely and quiet in there. The ice boat\'s hanging at the railing. Mind the seals in my cellar. And don\'t touch my knit... my TOOLS. Don\'t touch my tools.'] },
      { type: 'race', id: 'fjord', count: 1, text: 'Beat the Waddle Gang down the frozen fjord and win back the foghorn', nag: ['You lit my lamp! Hmph. Good. But where\'s my foghorn? Torpedo\'s got it. That penguin by the telescope with the goggles. The only thing that lot respects is SPEED.'] },
      { type: 'talk', npc: 'grumbleton', text: 'Bring Captain Grumbleton his foghorn' },
    ],
    outro: [
      'My foghorn! HWOOOOOONK! Ahh. Still works. Wait, what\'s this rolled up inside? "...we saved you the best seat..." An old invitation. Saved WHO the best seat?',
      'Take it to Nutmeg, she\'s collecting those. As for you... hmph. ...Thank you.',
      'Here. It\'s a scarf. I didn\'t KNIT it. I found it. In my knitting basket. Which isn\'t mine. Keep it DOWN about that, would you?',
    ],
    reward: { xp: 700, coins: 180, cosmetic: 'scarf_keeper' },
  },
  // Chapter 4 (v0.32): Pip, and Santa's eight reindeer
  herd: {
    id: 'herd', name: 'Round Up the Reindeer', giver: 'pip', requires: 'icebound',
    intro: [
      'Watch this! ...OOF. Did you see? I was in the air for AGES. I\'m Pip! Fastest reindeer in the whole North! On the ground.',
      'Jack Frost\'s blizzard blew Santa\'s reindeer all over the Kingdom. All EIGHT of them! No reindeer, no sleigh. No sleigh, no Christmas Eve!',
      'I\'d fly up and look for them, only... I can\'t. Yet. So we\'ll RUN! Every one of them\'s hiding somewhere they like. Come on, I\'m right behind you. In front of you. WATCH THIS!',
    ],
    steps: [
      { type: 'deer', count: 8, text: 'Round up Santa\'s reindeer', nag: ['Still some empty stalls! Dasher can\'t stand still, Dancer loves ice, and Comet\'s ALWAYS looking at the sky. Think like a reindeer!'] },
      { type: 'fly', count: 1, text: 'It\'s Starlight Night! Meet Pip at his springboard', nag: ['Tonight\'s the night! Hop on!'] },
      { type: 'collect', kind: 'scrap', item: 4, count: 1, text: 'Something fell in the hay. Bounce up to the loft over Pip\'s stall', nag: ['There\'s something in the hay up in my loft! Use my springboard. It\'s SO good.'] },
      { type: 'talk', npc: 'pip', text: 'Show Pip what you found' },
    ],
    outro: [
      'It says "...it just won\'t be the same without you..." Aww! Who\'s it for?',
      'My loft window\'s been stuck open for a hundred winters. This used to be Old Juniper\'s stall. She pulled the very first festival sleigh! With the cocoa urn in it!',
      'Nutmeg collects those, right? Take it to her! And... thanks. I kept falling down, and you kept coming back.',
      'Here! Co-pilot\'s goggles. Because you ARE. Come and find me any time you want to go up. WATCH THIS!',
    ],
    reward: { xp: 900, coins: 220, cosmetic: 'hat_copilot' },
  },
  // Chapter 5 (v0.34), the end of the story: the Frost Palace. (needs: something you must have found first)
  // ---------- the Whoosh (v0.37): everything anybody's ever lost in the snow ends up down there ----------
  whoosh: {
    id: 'whoosh', name: 'Lost Property', giver: 'flapjack', requires: 'welcome',
    intro: ['Mind the gap! Oh, you\'re not a penguin. Never mind, all welcome. Stationmaster Flapjack. This is the WHOOSH: the penguins\' underground!',
      'How did you think we got about? WADDLED? Old Thunderpaw\'s snores melt new tunnels every winter, they freeze smooth as glass, and off we slide. Six holes, all joined up.',
      'Trouble is, everything anybody ever loses in the snow slides down there too. There are six things with names on, one in each cavern. Grab them on your way past, would you?'],
    steps: [
      { type: 'lost', count: 6, text: 'Find the six lost things down the Whoosh, one in each cavern', nag: ['Sit down, hold on, and lean the way you want to go. They\'re stuck to the walls, mostly. Grab them on the way past!'] },
      { type: 'talk', npc: 'flapjack', text: 'Take them back to Stationmaster Flapjack' },
    ],
    outro: ['A bugle, a spoon, a lure, a watch, a key AND a rolling pin! Do you know how long that rolling pin\'s been down there? I\'ve been using it as a bench.',
      'They\'ll all be home by the next whoosh. You should have seen the Mayor, he\'s been late for ELEVEN YEARS.',
      'Here. Official Whoosh crew. There are only two of these caps in the world, and I\'m wearing the other one.'],
    reward: { xp: 600, coins: 160, cosmetic: 'hat_station' }, unlock: 'whoosh_crew',
  },
  // ---------- Mount Marzipan (v0.44): four slopes, two ways to ride them (shared/world/slopes.js) ----------
  downhill: {
    id: 'downhill', name: 'Downhill From Here', giver: 'ziggy', requires: 'welcome',
    intro: ['HEY! You made it! Ziggy. Ski teacher, board teacher, lift tester, and three-time winner of Most Snow In One Hat.',
      'That up there is Mount Marzipan. Four ways down, and every single one ends right HERE, next to the lift. I checked. A lot.',
      'Take the Gumdrop Express to the top and have a go at Marshmallow Mile. Soft as a pillow. If you fall over, fall over with STYLE.'],
    steps: [
      { type: 'ski', id: 'mile', count: 1, short: 'Marshmallow Mile', text: 'Take the Gumdrop Express up Mount Marzipan and ride Marshmallow Mile', nag: ['Up the lift, out through the pink gate, and point your toes at the bottom. The mountain does the rest!'] },
      { type: 'slopes', count: 4, text: 'Ride all four slopes, on a board or on skis', nag: ['Candy canes to slide on, gumdrops to bounce over, and a jump over a river of cocoa. You have to see ALL of it!'] },
      { type: 'medals', count: 8, text: 'Win eight medals on Mount Marzipan', nag: ['There are medals for being quick, medals for tricks, and one for finding all four letters of S-N-O-W. Nobody gets them all first go. I didn\'t!'] },
      { type: 'talk', npc: 'ziggy', text: 'Show Ziggy your medals at the bottom of the lift' },
    ],
    outro: ['EIGHT! Let me see, let me see. Ooh, they\'re HEAVY. How did you even jump with these on?',
      'Right. Official business. Hold out your hands and close your eyes. No peeking. Okay, peek.',
      'My own design. Zig on one side, zag on the other. There\'s only one other like it, and I\'m not telling you how it broke.'],
    reward: { xp: 600, coins: 160, cosmetic: 'ride_zigzag' }, unlock: 'slope_star',
  },
  // ---------- Aurora Lake, both of them (v0.49: shared/world/aurora.js) ----------
  skyglass: {
    id: 'skyglass', name: 'The Lake Above the Lake', giver: 'fisher', requires: 'welcome',
    intro: ['Shh. Hear that? No? Come closer. ...There. The falls. They HUM.',
      'My old gran used to say there was another lake, up on top of this one. Flat as a window, and so clear you could read a book through it. Skyglass, she called it. We all said, "Yes, Gran."',
      'I\'m too round for climbing. You aren\'t. There\'s a path round the north side, or up those shelves of ice if you\'re feeling springy.'],
    steps: [
      { type: 'skyglass', count: 1, short: 'Skyglass', text: 'Climb up past the frozen falls to Skyglass', nag: ['Round the north side of the falls there\'s a path, with lanterns. Or hop up the ice. I\'d only break it.'] },
      { type: 'chimes', count: 1, short: 'The falls\' tune', text: 'Find where the humming comes from, behind the falls', nag: ['It comes from BEHIND the ice. There\'s a gap at the side, down at the bottom. I got my hat stuck in it once.'] },
      { type: 'hockey', count: 1, short: 'Play hockey', text: 'Play a game of hockey at Waddle Gardens', nag: ['Those penguins have been a player short since Tuesday. Walk up to either bench. Red or blue, they don\'t mind.'] },
      { type: 'talk', npc: 'fisher', text: 'Tell Old Floe what you found' },
    ],
    outro: ['It\'s THERE? And there\'s a fish in it as long as a SLEIGH? ...Gran, I\'m sorry I said "Yes, Gran" like that.',
      'And you played them their tune! That\'s hers, you know. She used to hum it to me when I couldn\'t sleep.',
      'Here. My best scarf. It\'s been to the bottom of this lake twice, and it only smells a bit.'],
    reward: { xp: 450, coins: 110, cosmetic: 'scarf_floe' }, unlock: 'skyglass_done',
  },
  // ---------- Mount Humbug (v0.43): the mountain that says no (shared/world/humbug.js) ----------
  humbug: {
    id: 'humbug', name: 'The Mountain That Says No', giver: 'bjorn', requires: 'footprints',
    intro: ['You see the stripy one? Behind Snowcap? That\'s Mount Humbug. I\'ve climbed EVERYTHING in the North. I even climbed Maple once. But that one says NO.',
      'Planks break. Ledges crumble. Pillars look at my boots and SIGH. It wants somebody lighter than me. That\'s everybody!',
      'There\'s a bell on the very top. Ring it, and I\'ll hear it all the way down here. The penguins sent an expedition up years ago. Follow their flags over the pass. And if you meet a Gerald, tell him lunch is ready.'],
    steps: [
      { type: 'peak', id: 'base', count: 1, short: 'Base Camp', text: 'Go over the pass behind Snowcap Summit and find Base Camp', nag: ['Take the chairlift up to Snowcap Summit, then keep going north, past the campfire. Follow the little flags!'] },
      { type: 'peak', id: 'c2', count: 1, short: 'Camp Two', text: 'Climb Mount Humbug as far as Camp Two', nag: ['Two ways up, they say. Round the outside, or in through the blue ice and up the middle. The mountain doesn\'t like either.'] },
      { type: 'peak', id: 'top', count: 1, short: 'The top', text: 'Climb to the very top of Mount Humbug and ring the bell', nag: ['Not to the top yet? Keep your nerve and don\'t look at your boots. I\'ve got my good ear pointed at that mountain.'] },
      { type: 'talk', npc: 'bjorn', text: 'Tell Big Bjorn you did it, back at the lumber camp' },
    ],
    outro: ['DONG! I HEARD it! The WHOLE CAMP heard it! Maple stood up! She NEVER stands up!',
      'Thirty years that mountain\'s said no to me. And it said yes to you. TIMBERRR-RIFIC!',
      'Here, my good climbing rope. I knitted it into a scarf, so you\'ll never be without it. And how\'s Gerald? ..."Fine"? Ha! That\'s Gerald.'],
    reward: { xp: 700, coins: 200, cosmetic: 'scarf_rope' },
  },
  // ---------- the Big Delivery (v0.40): a different round every night (shared/world/delivery.js) ----------
  santarun: {
    id: 'santarun', name: 'The Big Delivery', giver: 'santa', requires: 'welcome',
    intro: ['Ho, ho... OW. Four hundred years of chimneys, and tonight of ALL nights I pull something reaching for a mince pie.',
      'The sleigh\'s packed. The reindeer are raring to go. All it needs is somebody with a steady hand and a head for heights. You\'ve got a head! And TWO hands!',
      'Line up with the chimney, and let go just before it. Not over it. BEFORE it. That took me a hundred years to learn, so there\'s a hundred years I\'ve saved you.'],
    steps: [
      { type: 'santarun', count: 10, text: 'Fly Santa\'s round and deliver 10 presents', nag: ['The sleigh\'s down the road, by the sign that says Tonight\'s Round. Hop in, and mind the paint!'] },
      { type: 'talk', npc: 'santa', text: 'Tell Santa how it went' },
    ],
    outro: ['Straight down the chimney, every one? Not one in a gutter? I put ONE in a gutter in 1823. They still bring it up.',
      'Here. My spare driving cap. It\'s seen every rooftop in the world, that cap.',
      'There\'s a different round every night, you know. And I\'ve a feeling this shoulder\'s going to be sore for AGES.'],
    reward: { xp: 500, coins: 120, cosmetic: 'hat_driver' },
  },
  palace: {
    id: 'palace', name: 'The Last Guest', giver: 'santa', requires: 'herd', needs: 'letter_4',
    intro: [
      'Ho, ho... oh dear. This came down the chimney. In FROST. "TONIGHT! Jack Frost\'s GRAND FINALE! A hundred winters of crashing your party, and nobody will EVER forget this one! P.S. You don\'t have to come. Nobody ever does."',
      'And Nutmeg\'s been through my old guest list. A hundred and one names, every one ticked. All but one. And somebody spilled COCOA on that one, too.',
      'Pip says he saw a palace of ice, as far north as north goes. The Eight are harnessed, and my sleigh\'s down the road. Bring those four scraps with you. I\'ve got a feeling about that palace.',
    ],
    steps: [
      { type: 'delve', id: 'palace', count: 1, short: 'The Frost Palace', text: 'Fly to the Frost Palace and stop Jack Frost\'s grand finale', nag: ['My sleigh\'s by the road down to the village. Hop in, and hold on to your hat!'] },
      { type: 'collect', kind: 'scrap', item: 5, count: 1, short: 'The invitation', text: 'Give Jack Frost his invitation', nag: ['You\'ve still got the letter? Then somebody\'s still waiting for it. My sleigh\'s ready when you are.'] },
      { type: 'talk', npc: 'jack_home', text: 'Find Jack at the festival table, under the Great Tree', nag: ['Go on, you\'ll miss the cake! The table\'s right under the Great Tree.'] },
    ],
    outro: [
      'You came! Everybody came! Look at them all! (He\'s wearing two party hats.)',
      'They saved me a seat. This one. For a HUNDRED WINTERS. And do you know, it really is the best one. You can see the whole tree.',
      'I did your windows, by the way. All of them. Ferns, mostly. A few swans. You\'re WELCOME.',
      'I\'ve never had anybody to play with before. So... if you ever need another pair of cold hands? I throw a very good icicle.',
      'Now. Somebody said there\'d be SNOWBALLS.',
    ],
    reward: { xp: 2000, coins: 500, cosmetic: 'title_guest' }, unlock: 'jack_friend',
  },
};

// may this quest be offered? (the one before it done, and anything it needs found)
export const questReady = (Q, quests, have) => (!Q.requires || !!(quests[Q.requires] && quests[Q.requires].done)) && (!Q.needs || have.has(Q.needs));

// All four scraps found (v0.32): Nutmeg lays them side by side. Once each.
export const LETTER = [
  'Four scraps! Hold still, hold still, there\'s frost-proof glue here somewhere. There. Now LOOK.',
  '"...vited to... the very first Snowball Fest... we saved you the best seat... it just won\'t be the same without you."',
  'It\'s an invitation! It got soaked in cocoa, and hardly a word came through. Somebody opened this and never knew what it said. They never came.',
  'There\'s only one piece missing. The very top. The bit with the NAME on it.',
  'Leave it with me. Somebody\'s been left out in the cold for a hundred winters, and I\'m going to find out who.',
];
// what a villager says once something's happened (a key in your collection), as well as their usual lines
export const NPC_AFTER = {
  // everybody's got their lost things back (v0.37)
  flapjack: ['whoosh_crew', ['Crew! Good to see you. The next whoosh is in... oh, whenever you like.', 'Lean left for left, lean right for right. That\'s the whole job, really.']],
  sergeant: ['whoosh_crew', ['TOOT! My bugle! Did you hear that? I have been shouting "toot" for six years.']],
  auntie: ['whoosh_crew', ['My silver spoon! No wonder the cocoa\'s been lumpy.']],
  fisher: ['whoosh_crew', ['My lucky lure. You saw HIM, didn\'t you? Down there. Big as a barn, and smiling. Aye. That\'s him.']],
  mayor: ['whoosh_crew', ['I am on time! For the first time in ELEVEN YEARS! ...What was I on time for?']],
  tinker: ['whoosh_crew', ['My winding key! Everything in here ticks again. Even the soup.']],
  crumbs: ['whoosh_crew', ['My rolling pin! It smells of penguin. I don\'t mind.']],
  santa: ['pip_flies', ['Ho, ho... oh YES! All eight home, and a ninth who won\'t come down!', 'Did you see him go over the Great Tree? I had something in my eye. Snow, I expect.']],
  mrsclaus: ['pip_flies', ['That little one flew right past my kitchen window. Twice. Upside down.']],
  keeper: ['pip_flies', ['Nine reindeer, nine full stalls, and nobody\'s slept a wink. Isn\'t it lovely?', 'Pip\'s Pip-landings are getting better. He nearly missed the haystack yesterday.']],
  jack_home: ['jack_friend', ['Best seat in the house. Have you SEEN this tree?', 'I painted the Mayor\'s windows. He cried. The good kind, he said.', 'Thunderpaw taught me to make a cannonball. I\'m VERY good at cannonballs.', 'I still do shows, you know. Up at the palace. Bring everybody! The sleigh knows the way.', 'That\'s my third slice of cake. I\'m catching up on a hundred years.']],
  nutmeg: ['letter_4', ['Whose name goes at the top? That\'s all I can think about.', 'Everybody in the North was invited. Santa wrote every single one himself. So who never came?']],
};

export const NPC_CHATTER = {
  flapjack: ['Mind the gap! There\'s always a gap. We\'re very proud of our gaps.', 'If you see somebody very large swimming about under the lake, give him a wave. He likes that.', 'No running, no pushing, and no going UP the slides. We\'ve all tried it.'],
  mayor: ['Have you seen the Great Tree? Well, of course you have, it is enormous.'],
  auntie: ['Cocoa is best with three marshmallows. Four if it has been a long day.', 'Stand near a campfire to warm up, dear.'],
  pepper: ['Welcome to the Toy Shop! Everything here is paid for in snowflake coins you earn by playing.', 'If it isn\'t fast, it\'s broken. That goes for sleighs AND sleds.', 'My great-great-grandpa drove the very first festival sleigh. He always kept the cocoa urn right beside him.'],
  // Santa's Workshop (v0.22)
  santa: ['Ho, ho... oh no. My toy machines!', 'Every year Jack Frost crashes our festival. Every single year. I never could work out why.', 'Mrs. Claus says I should eat more cookies. I say she is very wise.'],
  mrsclaus: ['A mug of Thaw-Strength Cocoa warms you right down to your toes. My own recipe!', 'I won the snowball contest at the very first festival, you know. My trophy is still up at Glacier Keep.', 'Santa worries too much. Here, have a gingersnap.', 'There\'s always one empty chair at the festival table, you know. Santa won\'t let anybody move it.'],
  // the party (v0.34)
  jack_home: ['Is that cake for ANYBODY?', 'They saved me a seat. ME!'],
  party_santa: ['A hundred and one names, and every one of them ticked. Ho, ho, HO!', 'I should have gone and knocked on his door myself, a long time ago. You did it for me. Thank you.'],
  party_mrsclaus: ['Jack\'s on his third slice. I shall have to bake another. How lovely.', 'I moved the cocoa urn right down the other end. Just in case.'],
  party_bjorn: ['TIMBERRR-RIFIC party! I arm-wrestled a STATUE today!', 'Did you see me and Thunderpaw? One arm EACH!'],
  party_grumbleton: ['It\'s much too LOUD. ...Pass the cake.', 'I made him a scarf. I mean I FOUND him a scarf. Keep it down about that.'],
  party_paw: ['Hrrrm. Cake. Warm toes. Good friends. Hrrrrm.', 'Little frost man makes good snowballs. Nearly as good as mine.'],
  tinsel: ['This is NOT on the schedule!', 'Twelve bells on my hat, and every one of them rings when something goes wrong. So they ring a lot.', 'Clipboard, whistle, schedule. A foreman never goes anywhere without them.'],
  nutmeg: ['I invented every launcher in the Toy Shop. It only exploded a little.', 'These goggles have saved my eyebrows nine times. Well. Most of my eyebrows.', 'The Snow Blower was an accident. A very good accident.'],
  keeper: ['Reindeer love lichen, carrots and a good scratch behind the antlers.', 'My little calves have been pulling Santa\'s sleigh while the big ones are missing. They mean well.', 'Pip practises off that springboard all day long. We\'ve moved the haystack four times.'],
  // Pip (v0.32), Santa's youngest reindeer
  pip: ['WATCH THIS!', 'Everybody says you just KNOW how to fly, one day. I\'d like it to be a Tuesday.', 'It\'s not falling. It\'s landing EARLY.', 'Sprinkles is my big sister. She can fly. She says she isn\'t showing off. She is.'],
  tinker: ['Careful on the conveyor belts! Or do not be careful, they are quite fun.'],
  fisher: ['There\'s eight little glass fish hidden round these lakes. My gran blew them herself. Hid them, too. She was like that.', 'Caught a fish this big once. Well. This medium. It was a boot.'],
  sergeant: [
    'The keep has ramps up to the walls. High ground wins snowball fights!',
    'A Cookie Knight turns slowly. Your feet don\'t. Work it out, recruit!',
    'If something giggles behind you out there, turn round. If it stands very still and looks like a bush, it is not a bush.',
  ],
  crumbs: ['Gingersnap is my cousin. Cheeky, that one.', 'Try the chairlift at the bottom of Snowcap. Then the sled run!'],
  // the mountain (v0.24)
  // the referee at Waddle Gardens (v0.49)
  biscuit: ['TWEEEET! Sorry. Force of habit. I\'m Biscuit. I drop the puck.', 'It\'s a snow puck, so it picks up more snow as it goes. Leave it long enough and it\'s the size of a pie. A big one\'s worth TWO!', 'No puck? Throw a snowball at whoever\'s got it. That\'s in the rules. I wrote the rules.', 'Three goals in one game and everybody throws their hat on the ice. I\'ve still got eleven of them.', 'Pick a bench, any bench. Red ones are Peppermints, blue ones are Icicles.'],
  ziggy: ['Swipe up right at the lip of a jump. RIGHT at the lip. Feel that? That\'s a Perfect Pop!', 'Tricks fill you up with sugar. Fill it right up, and WHEEE. Sugar Rush!', 'Board for the rails and the pipe. Skis for the gates and the gumdrops. Or do it the wrong way round! Who\'s going to stop you?', 'Fell over? Me too. Four times. Since breakfast.', 'All four slopes finish right here, by the lift. Isn\'t that the best idea anybody ever had? It was mine.'],
  // still up there, with his sandwiches (v0.43)
  gerald: ['Oh. Hello. Gerald. I\'m with the expedition. I AM the expedition, really.', 'The view? It\'s fine.', 'I came up for a bit of peace and quiet. Then somebody put a BELL up here.', 'Sandwich? They\'re only a few years old. They keep, up here.', 'The others gave up at Camp Three. Said it couldn\'t be done. I didn\'t like to say anything.', 'If you\'re going down, jump. If you\'ve got a wing. ...You HAVE got the wing? Do check.'],
  bjorn: ['TIMBERRR-RIFIC!', 'I once out-snored a blizzard. True story. Ask Maple.', 'Yodel-ay-ee-HOOOO! (Snow slides off every tree in the camp.)', 'Maple pulls my log sled. Strongest moose in the North, and the gentlest. She knitted that scarf herself. Well. I knitted it. She chose the colour.', 'The chickadees in my beard? Family. They pay rent in songs.'],
  bjorn_gorge: ['Freeze those pesky Frost Imps across the gap, and I\'ll fell this old pine for a bridge!', 'Stand back when I yell TIMBER. I mean it. TIMBERRR!', 'Thirty years I\'ve waited for this. Go on, I\'m right behind you!'],
  bjorn_spring: ['He\'s REAL! I KNEW it! Thirty years, and he\'s real!', 'Look at him in that hot spring. Happy as a moose in a mud puddle.', 'Arm-wrestle? Me and HIM? ...Tonight. At the camp. You\'re all invited.'],
  // the lighthouse (v0.31)
  grumbleton: ['Keep it DOWN out there!', 'Zzz... wha? I wasn\'t asleep. I was LISTENING. With my eyes shut.', 'Every loose snowball I find goes in the barrel. It says CONFISCATED on it. Can\'t you read?', 'Tiny scarves? What tiny scarves? I know nothing about any tiny scarves.', 'Ah... ah... HWOOOONK! Excuse me. That\'s just my sneeze.'],
  torpedo: ['Name\'s Torpedo. Fastest belly on the fjord. Fancy a race?'],
  thunderpaw: ['Hrrrm. Warm spring, warm toes, warm heart.', 'Bjorn says he won the arm-wrestle last night. Hrrm. I let him.', 'Sorry about the stomping. Cold toes make a yeti very cranky.', 'My grandcub Tumble came down to the village to make friends. Have you met?'],
};

// Short preset lines bots say in battles (shown as speech bubbles). Friendly teasing only.
export const BOT_LINES = [
  'Gotcha!', 'Snow-tastic throw!', 'Snow way!', 'Ice to meet you!', 'Chill out!', // 0-4 after freezing someone
  'Brrrr!', 'Ice cold!', 'Nooo, my toes!', 'Thaw me, team!', // 5-8 when frozen
  'Missed me!', 'Too slow!', 'Whoosh!', // 9-11 after a dodge
  'Ooh, shiny!', 'Power up!', // 12-13 grabbing a drop
  'Nice shot!', 'Hey, that\'s cold!', // 14-15 hit by a person
  'Thanks, buddy!', 'You\'re the best!', 'Toasty again!', // 16-18 thawed by a person
  'Got you, friend!', 'Back in the game!', // 19-20 after thawing a person
];
export const BOT_LINE_GROUPS = { gotcha: [0, 1, 2, 3, 4], frozen: [5, 6, 7, 8], dodge: [9, 10, 11], power: [12, 13], ouch: [14, 15], thanks: [16, 17, 18], rescue: [19, 20] };
