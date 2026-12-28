// Santa's eight reindeer (v0.32, chapter 4 of The Melted Invitation). Jack Frost's blizzard blew them all over
// Snowball Kingdom, and each one has turned up somewhere that suits them. This file says who they are, where they are, what
// each one's game is played on (the Room runs the games: shared/sim/Herd.js) and where the Stables stand.
// Names from the 1823 poem; how they look is in client/js/assets/procedural/deer.js.
const TAU = Math.PI * 2;

// `spot`: where they wait. `near`: how close starts their game, `stay`: how far off still counts as playing.
// `hint`: the quest list's clue. `hi`: what they call out, `bar`: what to do (the bar at the top), `tip`: what they
// teach Pip about flying.
export const DEER = [
  { id: 'dasher', name: 'Dasher', spot: [-4, -126], near: 9, stay: 90, where: 'the top of the sled run', hint: 'Can\'t stand still. Try the summit sled run.',
    hi: 'Bet you can\'t catch me!', bar: 'catch him!', win: 'Ha! You\'re FAST! Nobody\'s caught me since Tuesday.', tip: 'Take a really good run-up!' },
  { id: 'dancer', name: 'Dancer', spot: [84, 3], near: 13, stay: 45, where: 'Aurora Lake', hint: 'Never misses a chance to dance. Look out on the frozen lake.',
    hi: 'Oh, you skate! Dance with me.', bar: 'skate beside her', win: 'Beautiful! You have wonderful feet.', tip: 'Lean into your turns.' },
  { id: 'prancer', name: 'Prancer', spot: [0, 95], near: 27, stay: 48, where: 'the top of Glacier Keep', hint: 'Loves an audience. Check the tallest place in Glacier Keep.',
    hi: 'At last, an audience! But those imps keep HECKLING me.', bar: 'freeze the hecklers', win: 'Silence! Lovely. And now... my good side.', tip: 'Chin up, chest out. If you look like you can fly, you\'re halfway there.' },
  { id: 'vixen', name: 'Vixen', spot: [-92, -2], near: 22, stay: 60, where: 'Frostpine Forest', hint: 'Plays hide-and-seek. Her tracks go round in circles in the forest.',
    hi: 'Ready or not... find ME!', bar: 'find her bush', win: 'Three times! You\'re good at this.', tip: 'Don\'t look down. Nobody ever found anything good down there.' },
  { id: 'comet', name: 'Comet', spot: [13.9, 145.9], near: 7, stay: 16, where: 'the Overlook telescope', hint: 'A stargazer. Somebody\'s been hogging the telescope on the Overlook.',
    hi: 'Shh! They\'re coming out. Have a look through the telescope.', bar: 'find his stars', win: 'The Great Sleigh! You found every star in it.', tip: 'Pick a star, and fly at it.' },
  { id: 'cupid', name: 'Cupid', spot: [-81.8, 71.2], near: 9, stay: 26, where: 'the Gingerbread Hamlet', hint: 'The kind one. Something smells good in the Gingerbread Hamlet.',
    hi: 'Oh good, a helper! The oven won\'t stop. CATCH!', bar: 'catch the cookies', win: 'Not one crumb wasted! Well. A few crumbs.', tip: 'If you fall over, be nice to yourself about it. Then have a cookie.' },
  { id: 'donder', name: 'Donder', spot: [43, -63], near: 11, stay: 30, where: 'Bramblebeard Lumber Camp', hint: 'Big and booming. The ground\'s been shaking near Bjorn\'s camp.',
    hi: 'I JUST OUT-STOMPED A MOOSE! YOU\'RE NEXT!', bar: 'jump his stomps', win: 'HO! LIGHT AS A FEATHER! BEATEN BY A SNOWFLAKE!', tip: 'PUSH OFF LIKE YOU MEAN IT!' },
  { id: 'blitzen', name: 'Blitzen', spot: [-109, -58], near: 11, stay: 34, where: 'Whisperfall Pond', hint: 'Quick as a flash. Something keeps flickering by the grotto.',
    hi: 'Think you\'re quick? Tag me. Snowballs count.', bar: 'tag him with a snowball', win: 'Tagged! Okay. You\'re quick.', tip: 'Don\'t think about it. Just GO.' },
];
export const deerById = Object.fromEntries(DEER.map((d) => [d.id, d]));
export const deerKey = (id) => 'deer_' + id; // (what goes in your collection when one's home)
export const herdCount = (has) => DEER.reduce((n, d) => n + (has(deerKey(d.id)) ? 1 : 0), 0);

// ---------------------------------------------------------------- their games
// Dasher's way down: the sled run, across the bottom and round behind the toy shops
const DASH = [[-4, -126], [-1, -120], [3, -113], [9, -106], [13.4, -101], [11.6, -96], [9.2, -90], [13, -84], [18.8, -78.6], [20.8, -72], [21.5, -64], [21.5, -57]];
export const DASH_RING = { x: 25.7, z: -57, r: 4.2 }; // where he jogs round and round, out of puff, if you still haven't got him
let DP = null;
export function dashPath() {
  if (DP) return DP;
  const pts = [], P = (i) => DASH[Math.max(0, Math.min(DASH.length - 1, i))];
  for (let i = 0; i < DASH.length - 1; i++) for (let k = 0; k < 8; k++) {
    const [a, b, c, d] = [P(i - 1), P(i), P(i + 1), P(i + 2)], t = k / 8, t2 = t * t, t3 = t2 * t;
    pts.push([0, 1].map((m) => 0.5 * (2 * b[m] + (c[m] - a[m]) * t + (2 * a[m] - 5 * b[m] + 4 * c[m] - d[m]) * t2 + (3 * b[m] - a[m] - 3 * c[m] + d[m]) * t3)));
  }
  pts.push([...DASH[DASH.length - 1]]);
  const s = [0]; for (let i = 1; i < pts.length; i++) s.push(s[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return (DP = { pts, s, L: s[s.length - 1] });
}
export function dashAt(d) { // [x, z, yaw] so many metres down
  const P = dashPath();
  if (d >= P.L) { const a = Math.atan2(P.pts[P.pts.length - 1][0] - DASH_RING.x, P.pts[P.pts.length - 1][1] - DASH_RING.z) + (d - P.L) / DASH_RING.r; return [DASH_RING.x + Math.sin(a) * DASH_RING.r, DASH_RING.z + Math.cos(a) * DASH_RING.r, a + Math.PI / 2]; }
  let i = 1; while (i < P.s.length - 1 && P.s[i] < d) i++;
  const k = (Math.max(0, d) - P.s[i - 1]) / (P.s[i] - P.s[i - 1] || 1), a = P.pts[i - 1], b = P.pts[i];
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, Math.atan2(b[0] - a[0], b[1] - a[1])];
}
export function dashNear(x, z) { // how far down the path someone is
  const P = dashPath(); let best = 0, bd = 1e9;
  for (let i = 0; i < P.pts.length; i++) { const d = (P.pts[i][0] - x) ** 2 + (P.pts[i][1] - z) ** 2; if (d < bd) { bd = d; best = i; } }
  return P.s[best];
}

// Dancer's figure of eight on the ice (the same sums for everyone, from the moment she starts)
export const DANCE = { x: 84, z: 3, rx: 11, rz: 6.2, w: 0.4, near: 5, need: 9 };
export function danceAt(t) {
  const a = t * DANCE.w, x = DANCE.x + Math.sin(a) * DANCE.rx, z = DANCE.z + Math.sin(a * 2) * DANCE.rz;
  return [x, z, Math.atan2(Math.cos(a) * DANCE.rx, 2 * Math.cos(a * 2) * DANCE.rz)];
}
export const HECKLERS = 3;
// Vixen's hiding places: snowy bushes, one of them with antlers
export const BUSHES = [[-84, -14], [-106, 0], [-102, 19], [-79, 9], [-90, -21]];
export const VIXEN = { find: 3, r: 2.9, nope: 2.2 };
// Comet's stars, as the telescope sees them: [to the right, up] of where it points (radians), and which joins to which
export const COMET = { stars: [[-0.3, 0.24], [-0.25, 0.1], [0.08, 0.1], [0.3, 0.2], [0.03, 0.225]], lines: [[0, 1], [1, 2], [2, 3], [2, 4], [4, 0]], hold: 0.5, aim: 0.045 };
// Cupid's cookies: tossed out of the oven, each lands inside this circle
export const COOKIES = { x: -77.8, z: 72.1, r: 4.5, need: 8, every: 1.3, air: 1.75, catch: 1.7, oven: [-83.6, 69.6] };
export const STOMP = { need: 5, every: 2.7, wind: 0.75, speed: 7.2, r: 14, band: 0.85 };
// Blitzen's places round the pond, and how long each time (seconds)
export const FLASH = { spots: Array.from({ length: 6 }, (_, i) => { const a = (i / 6) * TAU + 0.35; return [-109 + Math.sin(a) * 6, -57.6 + Math.cos(a) * 5.6]; }), need: 3, show: [3.0, 2.5, 2.1], gap: 0.55, r: 1.3 };

// ---------------------------------------------------------------- the Stables
// A long barn at the back of the reindeer paddock: Pip's stall in the middle with the hay loft over it, four stalls
// either side. Local x along the front, +z out of the front.
export const BARN = { x: 38.2, z: -35.8, rot: Math.atan2(-38.2, 35.8), stall: 2.1, mid: 1.5, d: 4.6, wallH: 2.7, loft: 3.1, eave: 2.5, porch: 1.1, y: 0.3 };
export const barnAt = (lx, lz) => { const c = Math.cos(BARN.rot), s = Math.sin(BARN.rot); return [BARN.x + lx * c + lz * s, BARN.z - lx * s + lz * c]; };
export const barnLocal = (x, z) => { const c = Math.cos(BARN.rot), s = Math.sin(BARN.rot), dx = x - BARN.x, dz = z - BARN.z; return [dx * c - dz * s, dx * s + dz * c]; };
export const BARN_W = 2 * (BARN.mid + 4 * BARN.stall);
// stalls in pairs, as they pull the sleigh: the even ones on the left as you look at the barn, the odd ones on the right
export const stallX = (i) => (i % 2 ? 1 : -1) * (BARN.mid + BARN.stall * (Math.floor(i / 2) + 0.5));
export const stallAt = (i) => { const [x, z] = barnAt(stallX(i), 0.1); return [x, z, BARN.rot]; };
export const PADDOCK = { cz: 3.2, rx: 10.8, rz: 8.8 };
export const PIP_SPOT = barnAt(-2.9, 6.4), PIP_SPRING = barnAt(0, 6.0);
export const LOFT_SCRAP = [...barnAt(0.1, -0.9), BARN.loft]; // x, z, height above the barn's floor
