// Touch controls: two thumb pads plus a free camera area.
//   MOVE PAD (bottom left)   - drag: move; speed follows how far you push (a creep near the centre, a run at the edge)
//                              · tap: talk / open · double-tap: special power
//                              hold still: crouch (like clicking in a stick); keep holding and drag to sneak;
//                              let go, or run at the edge for a moment, to stand up
//   ACTION PAD (bottom right) - tap: throw · hold: pack it harder, release to throw (drag while holding aims)
//                              swipe up: jump (again: flip) · swipe down: slide · swipe left/right: dodge roll
//                              swipe down and keep holding: block (raise your mittens) until you let go
//                              (what counts as a swipe, slow ones too: ui/flick.js)
//   EVERYWHERE ELSE (middle and top) - swipe to turn the camera any way · tap an enemy to lock on to them
//                              · pinch with two fingers: camera in and out (pinch all the way in for first person)
// While frozen, a tap anywhere wiggles you out of the ice.
// Settings → "Swap thumbs" mirrors the pads.

import { stickSpeed } from '../game/Input.js';
import { CAM_DIST } from '../game/CameraRig.js';
import { FLICK, pull, isLook, flick, missed } from './flick.js';

const PINCH_R = 260, PINCH_CAM_MS = 400, PINCH_PAD_MS = 180;
// tablets (v0.20.2): a pinch that starts with the fingers spread wide (to zoom in) is normal on a big screen, and
// the two fingers land less in sync; the thumb pads own a circle round each pad instead of the whole lower part
const TABLET_MIN = 600, TAB_PINCH_K = 0.9, TAB_PINCH_MS = 1500, TAB_PAD_K = 0.24;
const isTablet = () => Math.min(innerWidth, innerHeight) >= TABLET_MIN;
const TAP_MS = 230, HOLD_MS = 200, MOVE_PX = 12, DOUBLE_MS = 300, CROUCH_MS = 300, STANDUP_MS = 350, BLOCK_MS = 260;

export function setupTouch(ui, game) {
  const input = ui.app.input;
  const root = document.createElement('div');
  root.id = 'touch';
  root.innerHTML = `
    <div class="zone" id="tz"></div>
    <div class="pad move"><i class="knob"></i></div>
    <div class="pad act"><b class="fill"></b><span class="chev u"></span><span class="chev d"></span><span class="chev l"></span><span class="chev r"></span><i class="knob"></i><em class="pad-b">Build</em></div>
    <div class="swipefx"></div>`;
  ui.root.appendChild(root);
  const zone = root.querySelector('#tz');
  const padM = root.querySelector('.pad.move'), knobM = padM.querySelector('.knob');
  const padA = root.querySelector('.pad.act'), knobA = padA.querySelector('.knob'), fillA = padA.querySelector('.fill');
  const fx = root.querySelector('.swipefx');
  const lefty = () => !!ui.app.settings.get('leftHanded');
  const sens = () => 1.9; // the look sensitivity setting is applied again in Input.poll
  const R = 50, RA = 30;
  const ptrs = new Map();
  let lastLeftTap = 0, lastLeftTapX = 0, lastLeftTapY = 0;
  let moveId = null, actId = null;
  let pinch = null; // { a, b, span0, d0 } while two fingers are pinching the camera
  const home = { L: [0, 0], R: [0, 0] };

  // pad home positions and which part of the screen belongs to which thumb
  let raised = false;
  const layout = () => {
    const W = innerWidth, H = innerHeight, portrait = H > W * 1.05;
    let lx, rx, y;
    if (portrait) { lx = W * 0.25; rx = W * 0.75; y = H - Math.max(110, H * 0.15) - (raised ? (H < 760 ? 100 : 76) : 0); } // (up out of the way of the build bar)
    else { const m = Math.max(72, Math.min(W * 0.13, 120)); lx = m; rx = W - m; y = H - Math.max(72, Math.min(H * 0.3, 130)); }
    if (lefty()) [lx, rx] = [rx, lx];
    home.L = [lx, y]; home.R = [rx, y];
    place(padM, home.L); place(padA, home.R);
  };
  const place = (el, [x, y]) => { el.style.left = x + 'px'; el.style.top = y + 'px'; };
  const regionOf = (x, y) => {
    const W = innerWidth, H = innerHeight, portrait = H > W * 1.05;
    let side = 'C';
    if (isTablet()) {
      // a generous circle round each pad's home belongs to that thumb; the rest of the screen is the camera
      const r = Math.max(150, Math.min(W, H) * TAB_PAD_K), [L, Rr] = lefty() ? [home.R, home.L] : [home.L, home.R];
      if (Math.hypot(x - L[0], y - L[1]) < r) side = 'L'; else if (Math.hypot(x - Rr[0], y - Rr[1]) < r) side = 'R';
      return side;
    }
    if (portrait) { if (y > H * (raised ? 0.5 : 0.58)) side = x < W / 2 ? 'L' : 'R'; }
    else if (y > H * 0.22) { if (x < W * 0.4) side = 'L'; else if (x > W * 0.6) side = 'R'; }
    if (side !== 'C' && lefty()) side = side === 'L' ? 'R' : 'L';
    return side;
  };
  layout();
  let lastLefty = lefty();
  addEventListener('resize', layout);

  const flash = (txt, x, y) => {
    fx.textContent = txt; fx.style.left = x + 'px'; fx.style.top = y + 'px';
    fx.classList.remove('on'); void fx.offsetWidth; fx.classList.add('on');
  };
  // a swipe on the right pad does its thing
  const swipe = (way) => {
    const fy = home.R[1] - 40, skiing = game.ski && game.ski.run;
    if (way === 'U') { input.press('jump'); flash(skiing && skiing.r.air ? 'Flip' : 'Jump', home.R[0], fy); }
    else if (way === 'D') {
      input.press('swipeDown');
      const m = game.me && game.me.m;
      flash(!m ? '' : skiing ? 'Flip' : m.sled ? 'Hop off' : (Math.hypot(m.vx, m.vz) > 1.2 || game.mode.teams || Math.hypot(input.touchMove[0], input.touchMove[1]) > 0.2) ? 'Slide' : 'Sled', home.R[0], fy);
    } else { input.press(way === 'L' ? 'rollL' : 'rollR'); flash(skiing ? 'Spin' : 'Roll', home.R[0], fy); }
  };
  // slow sideways swipes count too: always while Snowball School's asking for one, and from then on for whoever needed it
  const easy = () => !!ui.app.settings.get('easySwipes') || !!(game.coach && game.coach.wants && game.coach.wants('L'));
  // nearly a swipe: Snowball School says what to try, and out in the world a word turns up now and then
  let slowN = 0, slowT = -1e9, toldT = -1e9;
  const nearly = (q) => {
    if (!q) return; if (game.coach && !game.coach.finished) { game.coach.miss(q.dir, q.why); return; }
    if (q.why !== 'slow' || (q.dir !== 'U' && q.dir !== 'D')) return;
    const now = performance.now(), tips = ui.app.profile.data.tips; slowN = now - slowT < 30000 ? slowN + 1 : 1; slowT = now;
    if (slowN >= 2 && now - toldT > 60000 && (tips.flick | 0) < 3) { toldT = now; slowN = 0; tips.flick = (tips.flick | 0) + 1; ui.app.profile.save(); ui.toast(q.dir === 'U' ? 'Try a quicker flick up to jump!' : 'Try a quicker flick down to slide!', 'tip', undefined, true); }
  };
  // how long a thumb's been down: by when things happened or by when a slow frame got round to them, whichever's kinder
  const age = (p, e) => Math.min((e.timeStamp || performance.now()) - p.ts, performance.now() - p.t0);
  const look = (p, dx, dy, k = 1) => {
    // look acceleration: slow drags are precise, quick swipes turn further
    const now = performance.now(), mdt = Math.max(4, now - (p.lt || now - 16)); p.lt = now;
    const gain = 1 + Math.min(0.9, Math.max(0, (Math.hypot(dx, dy) / mdt - 0.45) * 0.5));
    input.addLook(dx * sens() * gain * k, dy * sens() * gain * k);
  };
  // tap on an enemy in the camera area: lock on to that one
  const pickTarget = (x, y) => {
    let best = null, bd = 70;
    for (const q of game.players.values()) {
      if (q.isMe || q.frozen || !game.isEnemy(q) || !q.view.root.visible) continue;
      const s = game.cam.project(q.x, q.y + (q.view.height || 1.5) * 0.55, q.z, innerWidth, innerHeight);
      if (!s) continue;
      const d = Math.hypot(s[0] - x, s[1] - y);
      if (d < bd) { bd = d; best = q; }
    }
    if (best) { game.lockPref = best; flash('Target!', x, y); }
  };

  // Pinch: two fingers that land close together (under PINCH_R apart) at nearly the same moment. A finger already
  // swiping the camera, or a thumb already on a pad for more than a blink, never pairs up. Thumbs resting on the
  // two pads are much further apart than PINCH_R in landscape, so pressing both pads together, or walking while
  // you turn the camera, works exactly as before; in portrait the pads are closer, so there one finger must be
  // in the camera area (the upper part of the screen).
  // (timed from each touch's own timestamp, so a slow frame between the two touches doesn't break the pair)
  const pairFor = (x, y, side, ts) => {
    const portrait = innerHeight > innerWidth * 1.05, tab = isTablet();
    const pr = tab ? Math.max(PINCH_R, Math.min(innerWidth, innerHeight) * TAB_PINCH_K) : PINCH_R;
    for (const q of ptrs.values()) {
      if (Math.hypot(q.x - x, q.y - y) > pr) continue;
      const gap = ts - q.ts;
      // a finger still resting from the last pinch takes up a new pinch straight away (lift one finger, re-grip)
      if (q.mode === 'idle' && side === 'C') return q;
      // (on a tablet the second finger must be in the camera area too: a resting camera finger plus a tap on the
      // throw pad is a throw, not a pinch)
      if (q.mode === 'cam' && (tab ? side === 'C' && gap < TAB_PINCH_MS && q.moved < 60 : gap < PINCH_CAM_MS && q.moved < 30)) return q;
      if ((side === 'C' || !portrait) && (q.mode === 'move' || (q.mode === 'pending' && q.side === 'R')) && gap < PINCH_PAD_MS && q.moved < MOVE_PX && !q.crouch && !q.dbl) return q;
    }
    return null;
  };
  const startPinch = (q, p) => {
    // the first finger may have just started a pad: undo that quietly
    clearTimeout(q.holdTimer); clearTimeout(q.crouchTimer); clearTimeout(q.blockTimer);
    if (q.mode === 'move') { moveId = null; padM.classList.remove('on', 'run', 'crouch'); place(padM, home.L); knobM.style.transform = ''; input.touchMove[0] = input.touchMove[1] = 0; if (q.crouch) { q.crouch = false; input.hold('crouch', false); } }
    if (q.side === 'R' && q.mode === 'pending') { actId = null; padA.classList.remove('on'); knobA.style.transform = ''; }
    q.mode = p.mode = 'pinch';
    pinch = { a: q, b: p, span0: Math.max(24, Math.hypot(q.x - p.x, q.y - p.y)), d0: game.rig.dist };
  };
  const applyPinch = () => {
    const { a, b } = pinch, span = Math.max(24, Math.hypot(a.x - b.x, a.y - b.y)), r = pinch.span0 / span, rig = game.rig;
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    if (rig.fp) {
      // pinching out of first person comes back to the closest third-person view
      if (r > 1.25) { game.setFirstPerson(false); game.setCamDist(CAM_DIST.min, false); pinch.span0 = span; pinch.d0 = CAM_DIST.min; flash('Third person', mx, my - 50); }
      return;
    }
    // a softened response (fingers twice as far apart = about 0.6x the distance), so one big spread doesn't
    // fly straight into first person; from the closest distance a moderate spread does
    let d = pinch.d0 * Math.pow(r, 0.75);
    if (d < CAM_DIST.min * 0.7) { game.setFirstPerson(true); pinch.span0 = span; flash('First person', mx, my - 50); return; }
    if (d > CAM_DIST.max) { d = CAM_DIST.max; pinch.d0 = d; pinch.span0 = span; } // re-anchor, so pinching back responds at once
    game.setCamDist(d, false);
  };

  const down = (e) => {
    if (input.uiOpen) return;
    ui.app.audio.unlock();
    e.preventDefault();
    if (game.me && game.me.frozen) { input.press('wiggle'); return; } // tap anywhere to wiggle out of the ice
    let side = regionOf(e.clientX, e.clientY);
    if (side === 'L' && moveId !== null) side = 'C';
    if (side === 'R' && actId !== null) side = 'C';
    const ts = e.timeStamp || performance.now();
    const p = { id: e.pointerId, side, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, t0: performance.now(), ts, mode: 'pending', buf: [0, 0], moved: 0 };
    if (side === 'R') p.pad = Math.hypot(p.x0 - home.R[0], p.y0 - home.R[1]) <= (isTablet() ? Math.max(FLICK.near, Math.min(innerWidth, innerHeight) * TAB_PAD_K) : FLICK.near); // (it started on the pad)
    const mate = pinch ? null : pairFor(e.clientX, e.clientY, regionOf(e.clientX, e.clientY), ts);
    ptrs.set(e.pointerId, p);
    try { zone.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    if (mate) { startPinch(mate, p); return; }
    if (side === 'L') {
      moveId = e.pointerId; p.mode = 'move'; p.ax = e.clientX; p.ay = e.clientY;
      p.dbl = performance.now() - lastLeftTap < DOUBLE_MS && Math.hypot(e.clientX - lastLeftTapX, e.clientY - lastLeftTapY) < 70;
      place(padM, [p.ax, p.ay]); padM.classList.add('on'); knobM.style.transform = '';
      // a thumb held still on the move pad crouches you
      p.crouchTimer = setTimeout(() => {
        if (ptrs.get(p.id) === p && p.moved < MOVE_PX && !(game.me && game.me.frozen) && !game.rails) { p.crouch = true; input.hold('crouch', true); padM.classList.add('crouch'); flash('Crouch', p.ax, p.ay - 70); }
      }, CROUCH_MS);
    } else if (side === 'R') {
      actId = e.pointerId; padA.classList.add('on'); if (game.delivery && game.delivery.on) input.press('padDown'); // (a present goes the moment you touch it, not when you let go)
      const held = () => {
        if (p.mode !== 'pending' || p.moved >= MOVE_PX) return;
        if (p.pad && p.moved >= 5 && !p.again) { p.again = true; p.holdTimer = setTimeout(held, 140); return; } // (creeping already: this may be the start of a slow swipe)
        p.mode = 'charge'; input.hold('throw', true); padA.classList.add('charging');
      };
      p.holdTimer = setTimeout(held, HOLD_MS);
    } else { p.mode = 'cam'; if (game.delivery && game.delivery.on) input.press('padDown'); }
  };

  const move = (e) => {
    const p = ptrs.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY; if (Math.abs(dx) + Math.abs(dy) > 1) p.movT = performance.now();
    p.moved = Math.max(p.moved, Math.hypot(p.x - p.x0, p.y - p.y0));
    if (p.mode === 'pinch') { if (pinch && (pinch.a === p || pinch.b === p)) applyPinch(); return; }
    if (p.mode === 'idle' || p.mode === 'done') return;
    if (p.mode === 'move') {
      let vx = p.x - p.ax, vy = p.y - p.ay;
      const d = Math.hypot(vx, vy);
      if (d > R * 1.35) { const k = (d - R * 1.35) / d; p.ax += vx * k; p.ay += vy * k; vx = p.x - p.ax; vy = p.y - p.ay; place(padM, [p.ax, p.ay]); }
      const dd = Math.hypot(vx, vy), cl = Math.min(1, dd / R);
      const nx = dd ? vx / dd : 0, ny = dd ? vy / dd : 0;
      knobM.style.transform = `translate(${nx * cl * R}px,${ny * cl * R}px)`;
      // analog: speed follows how far the thumb is from the centre: a slow creep just past the small
      // dead zone, a walk around the middle, a full run at the edge (stickSpeed in Input.js)
      const out = stickSpeed(cl);
      input.touchMove[0] = nx * out; input.touchMove[1] = -ny * out;
      padM.classList.toggle('run', out >= 0.98);
      // running at the edge for a moment stands you back up
      if (p.crouch) {
        if (out >= 0.98) { p.runT = p.runT || performance.now(); if (performance.now() - p.runT > STANDUP_MS) { p.crouch = false; input.hold('crouch', false); padM.classList.remove('crouch'); } }
        else p.runT = 0;
      }
      return;
    }
    if (p.mode === 'cam') { look(p, dx, dy); return; }
    // action pad: the knob shows which way you're swiping
    const ox = p.x - p.x0, oy = p.y - p.y0, ol = Math.hypot(ox, oy), kk = ol > RA ? RA / ol : 1;
    knobA.style.transform = `translate(${ox * kk}px,${oy * kk}px)`;
    if (p.mode === 'charge') { look(p, dx, dy, 0.8); return; }
    if (p.mode === 'block') return;
    if (p.mode === 'look') { look(p, dx, dy); return; }
    // pending: hold early motion back so a swipe doesn't also jerk the camera
    p.buf[0] += dx; p.buf[1] += dy; if (p.downFlick) return;
    const ms = age(p, e), way = pull(ox, oy, ms, p.pad);
    if (way === 'U') { p.mode = 'done'; clearTimeout(p.holdTimer); swipe('U'); return; } // (up you go, the moment it's far enough)
    // a pull down that stays pressed turns into a block (a pull down that lets go is a slide). A slow one gets to finish first
    if (way === 'D') {
      p.downFlick = true; clearTimeout(p.holdTimer); const slow = ms > 260;
      const settle = () => {
        if (ptrs.get(p.id) !== p || (game.me && game.me.frozen)) return;
        if (slow && performance.now() - p.movT < 130 && performance.now() - p.t0 < 1800) { p.blockTimer = setTimeout(settle, 130); return; }
        p.mode = 'block'; input.hold('block', true); padA.classList.add('blocking'); flash('Block', home.R[0], home.R[1] - 40); if (game.coach) game.coach.miss('D', 'block');
      };
      p.blockTimer = setTimeout(settle, BLOCK_MS); return;
    }
    if (isLook(ox, oy, ms, p.moved, p.pad, easy())) {
      p.mode = 'look'; clearTimeout(p.holdTimer);
      if (ms < 400) input.addLook(p.buf[0] * sens(), p.buf[1] * sens()); p.buf = [0, 0]; // (after a long wait the camera starts from here, with no jump)
    }
  };

  const up = (e) => {
    const p = ptrs.get(e.pointerId);
    if (!p) return;
    ptrs.delete(e.pointerId);
    // a cancelled touch (the system took it, or the safety net below let it go) only lets go: no tap, no swipe
    const cancel = e.type === 'pointercancel' || !!e.cancel;
    clearTimeout(p.holdTimer); clearTimeout(p.crouchTimer); clearTimeout(p.blockTimer);
    const dt = performance.now() - p.t0, dxT = p.x - p.x0, dyT = p.y - p.y0;
    if (p.mode === 'pinch') {
      // the other finger rests until it lifts (so letting go one finger at a time doesn't spin the camera)
      if (pinch && (pinch.a === p || pinch.b === p)) { (pinch.a === p ? pinch.b : pinch.a).mode = 'idle'; pinch = null; game.setCamDist(game.rig.dist, true); }
      return;
    }
    if (p.mode === 'idle') return;
    if (p.mode === 'move') {
      moveId = null; padM.classList.remove('on', 'run', 'crouch'); place(padM, home.L); knobM.style.transform = '';
      // the stick always lets go first (v0.20.2: lifting the thumb while sneaking used to leave it pushed, so the
      // character carried on walking by itself)
      input.touchMove[0] = 0; input.touchMove[1] = 0;
      if (p.crouch) { input.hold('crouch', false); return; }
      if (cancel) return;
      if (dt < TAP_MS && p.moved < MOVE_PX) {
        if (p.dbl) { input.press('ability'); flash('Power!', p.x, p.y); lastLeftTap = 0; }
        else { lastLeftTap = performance.now(); lastLeftTapX = p.x; lastLeftTapY = p.y; if (game.prompt) input.press('interact'); }
      }
      return;
    }
    if (p.mode === 'cam') {
      if (cancel) return; if (dt < TAP_MS && p.moved < MOVE_PX) { if (game.me && game.me.building) input.press('tapThrow'); else pickTarget(p.x, p.y); return; }
      const w = game.coach && !game.coach.finished && dt < 900 && flick(dxT, dyT, Math.min(dt, 400)); if (w) game.coach.miss(w, 'place'); // (the right swipe, in the wrong place)
      return;
    }
    // action pad
    actId = null; padA.classList.remove('on', 'charging', 'blocking'); knobA.style.transform = '';
    const ms = age(p, e);
    if (p.mode === 'done') return;
    if (p.mode === 'charge') { input.hold('throw', false); if (!cancel && game.coach) nearly(missed(dxT, dyT, ms, 'charge', p.pad, p.again)); return; }
    if (p.mode === 'block') { input.hold('block', false); return; }
    if (cancel) return;
    const way = p.downFlick ? 'D' : flick(dxT, dyT, ms, { look: p.mode === 'look', pad: p.pad, easy: easy() });
    if (way) {
      swipe(way);
      // somebody small: it took the easy rules to see that roll, so they stay on (Settings has a switch)
      if ((way === 'L' || way === 'R') && !ui.app.settings.get('easySwipes') && !flick(dxT, dyT, ms, { look: ms > FLICK.pendMs, pad: p.pad })) ui.app.settings.set('easySwipes', true);
      return;
    }
    // a finger that never moved is a tap, however long it took: if a slow frame held up the hold timer, it
    // couldn't start packing, so it throws a normal snowball rather than doing nothing (v0.20.2)
    if (p.mode === 'pending' && p.moved < MOVE_PX) input.press('tapThrow');
    else if (p.pad) nearly(missed(dxT, dyT, ms, p.mode, true));
    else if (game.coach) { const w = flick(dxT, dyT, Math.min(ms, 400)); if (w) game.coach.miss(w, 'place'); }
  };

  // Safety net (v0.20.2): iPads sometimes never report a finger lifting (a system gesture, an app switch or a
  // pop-up took the touch), which left the stick pushed and the character walking on its own. Whenever the
  // screen says no fingers are down, the app is hidden or loses focus, or a menu opens, every pad lets go.
  const releaseAll = () => { for (const p of [...ptrs.values()]) up({ pointerId: p.id, cancel: true }); pinch = null; input.touchMove[0] = input.touchMove[1] = 0; };
  let touchesDown = 0, netT = 0;
  const onTouches = (e) => {
    touchesDown = e.touches ? e.touches.length : 0;
    // checked a moment later, so a real lift's own pointerup (which may come after this event) is handled first
    if (touchesDown === 0 && ptrs.size) { clearTimeout(netT); netT = setTimeout(() => { if (touchesDown === 0 && ptrs.size) releaseAll(); }, 120); }
  };
  const onHide = () => { if (ptrs.size) releaseAll(); };
  const onVis = () => { if (document.hidden) onHide(); };
  // Safari's own pinch (a trackpad, or a pinch it claims): stop the page zooming and use it for the camera
  let gD0 = 0;
  const gStart = (e) => { e.preventDefault(); gD0 = game.rig.dist; };
  const gChange = (e) => {
    e.preventDefault();
    if (pinch || ptrs.size >= 2 || game.rig.fp || !(e.scale > 0)) return; // finger pinches are handled above
    game.setCamDist(Math.max(CAM_DIST.min, Math.min(CAM_DIST.max, gD0 * Math.pow(1 / e.scale, 0.75))), false);
  };
  const gEnd = (e) => { e.preventDefault(); if (!pinch && ptrs.size < 2) game.setCamDist(game.rig.dist, true); };

  zone.addEventListener('pointerdown', down);
  // moves and releases are tracked on the window so a finger that slides over anything still ends cleanly
  addEventListener('pointermove', move);
  addEventListener('pointerup', up);
  addEventListener('pointercancel', up);
  addEventListener('touchstart', onTouches, { passive: true, capture: true });
  addEventListener('touchend', onTouches, { passive: true, capture: true });
  addEventListener('touchcancel', onTouches, { passive: true, capture: true });
  addEventListener('blur', onHide); addEventListener('pagehide', onHide); document.addEventListener('visibilitychange', onVis);
  addEventListener('gesturestart', gStart); addEventListener('gesturechange', gChange); addEventListener('gestureend', gEnd);
  return {
    remove() {
      removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up);
      removeEventListener('touchstart', onTouches, { capture: true }); removeEventListener('touchend', onTouches, { capture: true }); removeEventListener('touchcancel', onTouches, { capture: true });
      removeEventListener('blur', onHide); removeEventListener('pagehide', onHide); document.removeEventListener('visibilitychange', onVis);
      removeEventListener('gesturestart', gStart); removeEventListener('gesturechange', gChange); removeEventListener('gestureend', gEnd);
      clearTimeout(netT);
      removeEventListener('resize', layout);
      if (ptrs.size) { input.hold('throw', false); input.hold('crouch', false); input.hold('block', false); }
      root.remove(); input.touchMove[0] = input.touchMove[1] = 0; input.held.clear();
    },
    layout,
    releaseAll: () => releaseAll(),
    debug: () => ({ n: ptrs.size, modes: [...ptrs.values()].map((q) => q.mode + ':' + q.side), pinch: !!pinch, touchesDown }), // (tests)
    update(g) {
      if (lefty() !== lastLefty) { lastLefty = lefty(); layout(); }
      if (raised !== !!(g.me && g.me.building) && !ptrs.size) { raised = !raised; layout(); }
      if (input.uiOpen && ptrs.size) releaseAll(); // a menu or dialog opened under a thumb
      const ch = g.me ? g.me.charge || 0 : 0;
      fillA.style.background = ch > 0 ? `conic-gradient(${ch >= 1 ? '#ffe27a' : '#fff'} ${(ch * 360).toFixed(0)}deg, transparent 0)` : 'none';
      root.classList.toggle('frozen', !!(g.me && g.me.frozen));
    },
  };
}
