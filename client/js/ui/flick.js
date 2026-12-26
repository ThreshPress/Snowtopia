// What a thumb meant on the right pad (v0.44.1): a swipe, a hold or turning the camera. Only sums in here, no screen, so
// tests/flick.test.js can try hundreds of thumbs, from a grown-up's flick to a four-year-old's slow, wobbly push.
//
// A touch that starts on the pad (or near enough: `near`) is meant for the pad. There, going up or down is a swipe
// however slowly it's done (up to `slowMs`), and it counts the moment it's far enough, without waiting for the thumb to
// lift. Meanwhile the camera keeps still. Sideways has to be a bit quicker, because that's also how people nudge their
// aim; with "Easy swipes" on (Settings, or by itself when Snowball School sees somebody who needs it) slow ones count too.
// Off the pad the rules are the old, strict ones: over there a drag is nearly always the camera.
export const FLICK = {
  near: 100,                      // px from the middle of the pad
  px: 28, slowMs: 900,            // up and down, on the pad
  sideMs: 520, sideV: 0.2,        // sideways, on the pad: within this long, and at least this fast (px a ms)
  shortPx: 20, shortMs: 260,      // a tiny quick flick, on the pad
  farPx: 36, farMs: 420, farV: 0.3, // off the pad
  pendMs: 170, movePx: 12,        // when a drag turns into the camera
};
const F = FLICK, abs = Math.abs;

// while the thumb's still down: has this become a swipe up or down already?
export function pull(dx, dy, ms, pad) {
  const ax = abs(dx), ay = abs(dy);
  if (pad) return ay >= F.px && ay >= ax * 1.2 && ms <= F.slowMs ? (dy < 0 ? 'U' : 'D') : null;
  return dy > F.farPx * 0.8 && dy > ax * 1.3 && ms < F.farMs ? 'D' : null; // (up, off the pad, waits for the thumb to lift)
}

// while the thumb's still down: is it time to give up on a swipe and turn the camera?
export function isLook(dx, dy, ms, moved, pad, easy) {
  if (moved <= F.movePx || ms <= F.pendMs) return false;
  return !(pad && ms <= F.slowMs && (easy || abs(dy) >= abs(dx)));
}

// the thumb has lifted: which way did it swipe, if it did? (`look`: the camera was already turning)
export function flick(dx, dy, ms, { look = false, pad = false, easy = false } = {}) {
  const ax = abs(dx), ay = abs(dy), l = Math.max(ax, ay), v = l / Math.max(1, ms);
  const way = ay > ax * 1.1 ? (dy < 0 ? 'U' : 'D') : ax > ay * 1.1 ? (dx < 0 ? 'L' : 'R') : null;
  if (!way) return null;
  if (ms < F.farMs && l > F.farPx && (!look || v > F.farV)) return way;
  if (!pad) return null;
  if (l >= F.px && (ms < F.sideMs && v > F.sideV || easy && ms <= F.slowMs)) return way;
  return l >= F.shortPx && ms < F.shortMs && l > Math.min(ax, ay) * 1.5 ? way : null;
}

// the thumb has lifted, and it wasn't a swipe. Was it meant to be? { dir, why: 'slow' | 'short' | 'held' }, or null
// (`crept`: the thumb was on its way before the snowball started to pack, only very slowly)
export function missed(dx, dy, ms, mode, pad, crept) {
  const ax = abs(dx), ay = abs(dy), l = Math.max(ax, ay);
  if (!pad || l < Math.min(ax, ay) * 1.2) return null;
  const dir = ay > ax ? (dy < 0 ? 'U' : 'D') : dx < 0 ? 'L' : 'R';
  if (mode === 'charge') return l >= 30 && ms < 3000 ? { dir, why: crept ? 'slow' : 'held' } : null;
  if (l <= F.movePx) return null;
  if (l < F.px) return ms < F.slowMs ? { dir, why: 'short' } : null;
  return ms < 3000 ? { dir, why: 'slow' } : null;
}
