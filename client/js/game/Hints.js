// A nudge when you're stuck (v0.36). Every step of every quest has a few hints here, from a small clue to exactly what
// to do. Two places use them:
//   on screen: if nothing's moved on for a while (no imp frozen, no closer to the marker...), one drifts in at the side,
//     in the voice of whoever's helping you, and a plainer one later on. Doing anything useful starts the wait again
//   in the menu: the Quests list says what to do right now and how (UI.questSheet), and so does the top of the menu
// Settings → "Quest helper" switches the on-screen ones off along with the gold marker.
import { QUESTS } from '../../../shared/content/quests.js';
import { POCKET_MIN_Y, delveAt } from '../../../shared/world/delves.js';
import { FINDS, runName } from '../../../shared/world/whoosh.js';
import { deerById } from '../../../shared/world/herd.js';

// seconds without getting anywhere before each hint: in a delve or a fight, and out in the world (where wandering off
// is half the fun, so there's no hurry)
export const WAITS = { delve: [40, 85, 140], boss: [50, 105, 170], world: [150, 330, 540], again: 120 };
const WHO = { workshop: 'Tinsel', hollow: 'Big Bjorn', lighthouse: 'Grumbleton', palace: 'Santa' };

// down in a delve: matched against the helper's line for where you've got to (Guide.inDelve)
export const DELVE_HINTS = {
  workshop: [
    [/Imps on the belts/, 'Look up! Imps love sitting on top of the shelves.', 'The belts carry you along. Stand between them, in the middle, to aim.', 'Point the circle at an imp, hold your throw to pack it, then let go. Freeze all three and the ice wall melts.'],
    [/ribbon cannon/, 'That cannon by the wall is frozen solid. What melts ice down here? Snowballs do!', 'Keep throwing at the icy cannon. It takes about ten good hits.', 'Stand close to the cannon, under the gold marker, and throw till it goes BOOM. It clears the doorway for you.'],
    [/three boilers/, 'Three cold boilers, and it\'s chilly in here. They all want lighting.', 'Walk right up to a boiler, then {do:Light the boiler}.', 'There\'s one on each side of the room and one at the back, by the icy door. Light all three and the ice melts.'],
    [/Clockwork Hall/, 'The way\'s open. Straight on through the big doorway!'],
    [/Hit him when he stops to pose/, 'He can\'t resist showing off. When he stops to pose, that\'s your chance!', 'Keep moving while he skates, throw when he stops.', 'Look right at him so your aim sticks to him, pack a snowball, and let go the moment he poses. Cold? The glowing vents in the corners warm you up.'],
    [/real Jack/, 'Only one of them is really Jack. Watch the floor behind them.', 'The real one leaves sparkly footprints. Snowball that one!', 'If a snowball breaks one, it was only ice. Try the next!'],
    [/glowing vents/, 'Slippy! Small steps work better than big ones.', 'The floor by the glowing vents never freezes. Stand there and throw.'],
    [/paper scrap/, 'He dropped something. Look for the bit of paper under the gold marker.', 'Walk up to the scrap, then {do:Pick up the paper scrap}.'],
    [/lift/, 'All done down here! The lift under the gold marker takes you back up.'],
  ],
  hollow: [
    [/Into the gorge/, 'On you go, through the gap in the rocks. I\'m right behind you!'],
    [/across the gap/, 'They\'re only just over the gap. A snowball will get there!', 'Point the circle at an imp. When the red corners close round him, throw!', 'Stand on the snowy edge by my big pine, point at an imp, hold your throw to pack it, then let go. Freeze all three and I\'ll drop the tree across.'],
    [/out of the pit/, 'Fell in? There\'s a snowy ramp out, along the side wall.'],
    [/log bridge/, 'TIMBER! There\'s your bridge. Walk along the log, nice and steady.', 'Line up with the log first, then push straight ahead. If you slip off, a ramp brings you back up.'],
    [/Cliff Kickers/, 'Those cheeky goats kick the snow down at you. One snowball and they\'ll hop it!', 'They\'re up on the rock shelves, one each side. Look up and point the circle right at one.', 'Or just time it: wait for a snowslide to go by, then run up that side.'],
    [/springboards/, 'I built those springy boards myself. Hop on one!', 'Walk right onto the middle of the board and it throws you up to the next ledge.', 'Push towards the ledge while you\'re in the air. Missed? Just get back on.'],
    [/icy ledge/, 'Ice underfoot! Small steps.', 'Go straight along the middle and don\'t stop to look down. If you fall, the boards bring you back up.'],
    [/Steamspring/, 'Go on in. He\'s not mean, he\'s just cold...'],
    [/boulders, grab/, 'See the ring on the floor? That\'s where his boulder will land. Don\'t be there!', 'Broken boulders leave heaps of snow. Walk over one and your next snowballs are GIANT!', 'Step out of the ring, wait for the crash, then throw at his big tummy while he picks up another.'],
    [/snow waves/, 'When he stomps, the snow comes at you in a ring. Jump it!', '{jump} just as the wave gets to you, then throw.'],
    [/ice plugs/, 'He\'s worn out, poor lad. He needs his hot spring back! See the glowing ice plugs?', 'A soft snowball won\'t do it. Hold your throw till it\'s packed, then let go at a plug.', 'Two packed snowballs for each plug, and there are three of them. Follow the gold marker.'],
    [/paper scrap/, 'Something floated up in the warm water. Fish it out!', 'Walk up to the scrap, then {do:Pick up the paper scrap}.'],
    [/ice chute/, 'There\'s a quicker way home: the ice chute, under the gold marker.'],
  ],
  lighthouse: [
    [/over the door/, 'Three bells to ring, and one\'s right over the far door. Throw something at it!', 'Look up, point the circle right at the bell, and throw.'],
    [/Bop Seal/, 'Some bells you can\'t see from here. My seals know where they are.', 'Throw a snowball AT a seal. It\'ll bop it on to the bell for you.', 'Stand in front of the seal under the gold marker and throw right at it. Listen for the ding!'],
    [/spiral stairs/, 'Door\'s open. Up you go, and mind my barrels.'],
    [/imps at the top/, 'Imps. In my lighthouse! Knock them off my landing.', 'One\'s hiding behind a biscuit, I expect. Keep hitting the cookie till it crumbles, or get round behind him.'],
    [/Climb the spiral/, 'Barrels roll, and you can jump. Work it out.', 'Jump just before a barrel reaches you, or burst it with a snowball.', 'Wait on a landing for a barrel to go by, then run up to the next one.'],
    [/keeper's den/, 'My den\'s at the top of the stairs. Wipe your feet.'],
    [/stove/, 'Brrr. Somebody ought to light my stove.', 'Walk up to the stove, then {do:Light the stove}. The last of the ice will melt.'],
    [/last steps/, 'Up the last few steps to the gallery. Hold on to your hat.'],
    [/when he dives/, 'He lines himself up before he dives. See the stripe on the deck? Get off it!', 'His beak sticks in the deck when he misses. That\'s when you let him have it.', 'Stand still till the stripe shows, step sideways, then throw everything you\'ve got while he\'s stuck.'],
    [/lamp behind you/, 'He\'s so cross he won\'t stop for anything... except something hard.', 'Stand with the lamp right behind you. When he dives, jump aside. CLANG!', 'Three good clangs on the lamp and the ice is off. Put it between you and him each time.'],
    [/guarding it/, 'Go on. Have a closer look at the lamp.'],
    [/basket/, 'Lamp\'s lit. Hmph. Good. The basket will take you down.'],
  ],
  palace: [
    [/doormen/, 'Two of those doormen have cookie shields. Tricky!', 'Keep hitting the cookie till it crumbles, or nip round behind them.'],
    [/great doors|doors are open/, 'The doors are open! In you go. Ho ho... quietly.'],
    [/star lamp/, 'Follow the beam of light from the lamp. Where does it go wrong?', 'A snowball turns a mirror. Throw one at the mirror under the gold marker.', 'Keep turning the mirrors the marker shows you till the light goes through both crystals.'],
    [/into the ballroom/, 'Oh, well done! On into the ballroom.'],
    [/music box/, 'They\'ve been dancing for a hundred winters. Slip through when there\'s a gap.', 'Watch one couple go by, step in behind them, then wait for the next.', 'The music box is at the far end, under the gold marker. Walk up to it, then {do:Wind the music box}.'],
    [/dance floor's clear/, 'They\'ve made way for you! Through the far door.'],
    [/expecting guests/, 'So many places laid. And look, name cards...', 'Walk up to the golden frame, then {do:Look at the golden frame}.'],
    [/throne room/, 'Straight on. Whatever he\'s built in there, it\'s only ice.'],
    [/can't reach you back there/, 'It only gets stuck when it reaches for you. Go a little closer!'],
    [/Its hand is stuck/, 'Now! That glowing crystal on its hand!'],
    [/giant's hands/, 'See the shadow on the floor? That\'s where its hand is coming down. Hop off it!', 'When it sweeps along the floor, jump. When it gets stuck, throw at the glowing crystal.', 'Shadow: step away. Sweep: jump. Stuck: snowballs! Do both hands.'],
    [/crystal in the middle/, 'Everybody\'s holding it still for you. Throw at the crystal in the middle of its chest!', 'A deep breath means a blizzard\'s coming. Get behind a pillar till it\'s blown out.'],
    [/invitation|heap of snow/, 'Poor lad. Go and sit with him.', 'Walk up to Jack in his heap of snow, then {do:Give Jack his invitation}.'],
    [/sleigh/, 'Home time! Everybody into my sleigh.'],
  ],
};

// out in the world: by quest and step (0 is the first)
export const STEP_HINTS = {
  'welcome:0': ['The practice snowmen are just by the Great Tree. Follow the gold marker.', 'Point at a snowman and {throw}.'],
  'welcome:1': ['The gold marker is over the nearest wrapped present. Any one out in the snow will do!', 'Just walk into a wrapped present and it opens by itself. The piles by the tree are only for show.'],
  'cocoa:0': ['Three thirsty people! The gold marker points to the nearest.', 'Old Floe is by the lake, Tinker Tock in front of the Toy Works, Holly by the stables. Walk up to each one and talk.'],
  'reindeer:0': ['One\'s in the forest, one\'s up the mountain, one\'s out past the lake.', 'Follow the gold marker to each calf and walk right up to it.'],
  'imps:0': ['The imps have moved into Glacier Keep, the big castle south of the village.', 'Look right at an imp so your aim sticks to it. A few snowballs and it\'s frozen!'],
  'rascals:0': ['Cookie Knights hide behind a big gingerbread cookie. You can\'t hit what you can\'t see...', 'Keep hitting the cookie till it crumbles, or run round behind him.'],
  'rascals:1': ['Molehill Meadow. If a heap of snow is moving, somebody\'s under it.', 'Jump on a moving heap to pop the mole out, then snowball it.'],
  'cabin:0': ['Look for the sign that says Family Cabin, on the way to the Toy Works. In through the front door!', 'Stand by a piece of furniture, {do:Change...}, and pick something you like.'],
  'star:0': ['Star shards shine through the snow. There are five of them, and everybody\'s finds count.', 'The gold marker goes to the nearest one. Walk into it to pick it up.'],
  'star:1': ['Back to the middle of the village, right under the Great Tree. Then {do:Light the Great Tree!}'],
  'flakes:0': ['Golden snowflakes hide up on roofs, behind waterfalls and round corners. Look for a gold glow.', 'Can\'t reach one? {build}, look up at the roof it\'s on, and build steps.'],
  'humbug:0': ['Up the chairlift to Snowcap Summit, then keep walking north, away from the village.', 'Past the summit campfire there\'s a sign, and a line of little flags. They go over the pass and down to Base Camp.'],
  'humbug:1': ['The road starts on the right of the mountain\'s foot. {jump}, then once more in the air to get further.', 'If a ledge is just out of reach, keep pushing towards it. You\'ll catch hold and pull yourself up.', 'There\'s another way. The glacier has a canyon in it, and the canyon has a door in it...', 'Fell off? Once you\'ve got to a camp there\'s a rope back up to it: {do:Back up to Camp One}.'],
  'humbug:2': ['Keep going round and up. Slabs that ride on the steam come down again: wait for one, then step on.', 'Shelves of loose snow shake before they drop. Don\'t stop on one!', 'Nearly at the top the road runs out. Look for the ledges going round.'],
  'humbug:3': ['Open your wing and glide! Bjorn\'s camp is south, beside the chairlift.', 'The gold marker shows the way to Big Bjorn.'],
  'builder:0': ['The golden presents are up on tall stacks, with a beam of light over them. The nearest one\'s by the Belfry, right in the village.', 'Stand by the stack and {build}. Pick Steps, look up at the present, and they fit themselves to the top.'],
  'builder:1': ['{build}, pick the snowman, and put it down wherever you like.', 'If the bar goes red, turn a little or step back.'],
  'builder:2': ['Follow the gold marker to the nearest one. You can see their beams of light from miles away.', 'Two stacks next to each other? Steps up the short one first, then pick Bridge and look across.'],
  'icebound:0': ['The frosted door is at the back of Santa\'s Toy Works. Tinsel\'s standing right by it.', 'Go into the Toy Works, up to the frosted door, then {do:Go down to the machine floor}.'],
  'footprints:0': ['Have you seen the size of those footprints? They start by the camp.', 'Follow the prints up the hill to the cave, then {do:Follow the footprints into the cave}.'],
  'beacon:0': ['It\'s only a frame just now. It wants packing. With snow. You see where this is going.', 'Stand near the igloo and throw snowballs at it. About a dozen does it.'],
  'beacon:1': ['The ice boat is hanging on the railing, along from the igloo.', 'Walk up to the ice boat, then {do:Take the ice boat to the lighthouse}.'],
  'beacon:2': ['Torpedo is the penguin with the goggles, by the telescope. He never says no to a race.', 'Steer over the arrows to go faster, and round the heaps of snow. Come first and the foghorn\'s yours.'],
  'herd:0': [], // (each reindeer has a clue of its own)
  'herd:1': ['Pip\'s waiting at his springboard by the stables. Walk up, then {do:Fly with Pip!}', 'Steer side to side, and up and down too. Catch as much starlight as you can.'],
  'herd:2': ['Something\'s up in the hay loft, over Pip\'s stall.', 'Jump on the springboard by his stall and push towards the loft while you\'re in the air.'],
  'santarun:0': ['Santa\'s sleigh is by the road between the village and the Toy Works.', 'Walk up to it, then {do:Fly tonight\'s round}. When the ring on the ground goes gold, that\'s the moment!'],
  'whoosh:0': [], // (says which caverns still have something in them)
  'downhill:0': ['Mount Marzipan is out past Aurora Lake, to the east. Follow the sign after the bridge, or Menu, Go to, "The slopes".', 'Step up to the lift with the pink roof, then {do:Ride the Gumdrop Express}. At the top, the pink gate is Marshmallow Mile.'],
  'downhill:1': ['The trail map by the lift shows all four, and takes you straight to the one you pick.', 'Candy Cane Alley is lovely on a board. Gumdrop Gully is lovely on skis.'],
  'downhill:2': ['Each slope has medals for time, for tricks, and one for finding all four letters: S, N, O and W.', 'For tricks, jump off everything and turn while you\'re up there. For time, push up on the stick and hit the blue arrows.'],
  'skyglass:0': ['The path starts at the east shore of the lake, just past the last fishing hut. Look for the sign and the lanterns.', 'Feeling springy? Hop up the shelves of ice beside the falls instead. Each one\'s only a jump from the last.'],
  'skyglass:1': ['The falls froze a little way out from the rock. Go round their right-hand side, at the bottom, and squeeze in behind.', 'In the room behind them, walk up to the stone in the middle and {do:Ask the falls to sing}. Then ring the ice in the same order: snowballs work, or {do:Ring the ice}.'],
  'skyglass:2': ['Waddle Gardens is the rink on the south side of the lake, with all the lights.', 'Walk up to the red bench or the blue one, then {do:Play hockey for the Peppermints} or the Icicles. With the puck, a throw is a shot!'],
  'palace:0': ['Santa\'s sleigh is by the road down to the village.', 'Walk up to the sleigh, then climb in.'],
  'palace:2': ['Listen for the party! The table is right under the Great Tree.', 'Jack\'s in the big chair. Go and say hello.'],
};
// how to get to each of the Whoosh's caverns
const WAY = { falls: 'Hop in at the Summit or the Forest.', roots: 'Hop in at the Hamlet or by the Keep.', lake: 'Hop in at the Village or the Lake.', lost: 'Go in at the Village and lean right, or from the Summit and lean left.', carousel: 'Go in at the Forest and lean right, or from the Hamlet and lean left.', ship: 'Go in at the Village and lean left, or by the Keep and lean right.' };
const TALK = (who) => [`${who} is waiting for you, under the gold marker.`, `Walk right up to ${who}, then {do:Talk to ${who}}.`];
const SCRAP = ['There\'s a scrap of paper left behind down there. Go back in the way you came.', 'Follow the gold marker right up to the scrap, then pick it up.'];

// the same hint for a finger or for a keyboard: {do:Open the door} is the button that comes up when you're near
export function say(text, touch) {
  return text.replace(/\{do:([^}]+)\}/g, (_, l) => (touch ? `tap "${l}"` : `press E: "${l}"`)).replace('{jump}', touch ? 'Swipe up' : 'Press Space').replace('{throw}', touch ? 'tap on the right side of the screen to throw' : 'click to throw').replace('{build}', touch ? 'Tap the hammer at the bottom of the screen' : 'Press B to build');
}

// the hints for a quest's step (st: { step, n, got }), g only for things that depend on what you've found
export function stepHints(qid, st, g) {
  const Q = QUESTS[qid], step = Q && Q.steps[st.step]; if (!step) return [];
  const own = STEP_HINTS[qid + ':' + st.step]; if (own && own.length) return own;
  if (step.type === 'lost') { const left = FINDS.filter((f) => !(g && g.whoosh && g.whoosh.has(f.id))), f = left[0]; return f ? [`Still down there: ${left.map((q) => q.name).join(', ')}.`, `${f.name[0].toUpperCase() + f.name.slice(1)} is in ${runName(f.run).replace(/^The /, 'the ')}. ${WAY[f.run]}`, 'They\'re stuck up the side of the slide. Lean towards the gold glow as you go by.'] : ['That\'s all six! Back to the stationmaster.']; }
  if (step.type === 'deer') { const next = g && g.herd && g.herd.places()[0], d = next && Object.values(deerById).find((q) => q.name === next.name); return d ? [d.name + ': ' + d.hint] : ['Each reindeer has a favourite place. Open Quests in the menu and tap a name for a clue.']; }
  if (step.type === 'talk') { const n = g && g.L.npcs.find((q) => q.id === step.npc); return TALK(n ? n.name : 'them'); }
  if (step.type === 'collect' && step.kind === 'scrap') return SCRAP;
  return [];
}
export function delveHints(id, line) { const row = (DELVE_HINTS[id] || []).find(([re]) => re.test(line)); return row ? row.slice(1) : []; }

export class Hints {
  constructor(game) { this.g = game; this.t = 0; this.wait = 0; this.key = ''; this.n = 0; this.best = Infinity; this.last = null; }
  // where you've got to just now: { key (changes whenever anything's done), kind, who, list, qid, line }
  now() {
    const g = this.g, m = g.me && g.me.m; if (!m || !g.mode || g.mode.id !== 'freeRoam') return null;
    if (m.y > POCKET_MIN_Y) {
      const at = delveAt(m.x, m.y, m.z), line = g.guide.line; if (!at || !line) return null; const s = g.delve.st[at.D.id] || {}, B = s.bs && !s.w ? g.players.get(s.bs) : null;
      return { key: at.D.id + '|' + line + '|' + at.room.id + (B ? '|' + Math.ceil((B.warmth / (B.max || 1)) * 12) : ''), kind: B ? 'boss' : 'delve', who: WHO[at.D.id], list: delveHints(at.D.id, line), qid: at.D.quest, line, name: at.D.name };
    }
    const o = g.guide.obj, tr = g.profile.data.track, live = (q) => q && g.quests && g.quests[q] && !g.quests[q].done, qid = live(tr) ? tr : o && live(o.q) ? o.q : Object.keys(g.quests || {}).find((q) => QUESTS[q] && live(q)); if (!qid) return null;
    const st = g.quests[qid], step = QUESTS[qid].steps[st.step]; if (!step) return null;
    return { key: qid + '|' + st.step + '|' + (st.n | 0) + '|' + (st.got || []).length, kind: 'world', list: stepHints(qid, st, g), qid, line: step.text, name: QUESTS[qid].name, d: o && o.q === qid ? Math.hypot(o.x - m.x, o.z - m.z) : null };
  }
  update(dt) {
    this.t += dt; if (this.t < 0.5) return; const step = Math.min(this.t, 1); this.t = 0; const g = this.g, me = g.me, N = this.now(); this.last = N;
    if (!N) { this.key = ''; return; }
    if (N.key !== this.key) { this.key = N.key; this.wait = 0; this.n = 0; this.best = N.d ?? Infinity; }
    // getting closer to the marker counts as getting somewhere
    if (N.d !== null && N.d !== undefined && N.d < this.best - 7) { this.best = N.d; this.wait = Math.max(0, this.wait - 30); }
    // (the wait only runs while you're really playing: not in a menu, a chat, a game of somebody's, or frozen)
    if (g.settings.get('guide') === false || g.input.uiOpen || me.frozen || me.building || me.riding || me.zip || g.rails || g.cine || (g.flight && g.flight.on) || (g.sky && g.aloft) || (g.harbour && g.harbour.race) || (g.herd && g.herd.bar) || g.coach || !N.list.length) return;
    if (N.kind === 'world' && g.score && g.score.fight) return;
    this.wait += step; const W = WAITS[N.kind], i = Math.min(this.n, N.list.length - 1), due = this.n < N.list.length ? W[this.n] ?? W[W.length - 1] + WAITS.again : W[Math.min(N.list.length, W.length) - 1] + WAITS.again * (this.n - N.list.length + 1) * (N.kind === 'world' ? 2.5 : 1);
    if (this.wait >= due) { this.n++; g.ui.hint(say(N.list[i], g.ui.isTouch), N.who); }
  }
}
