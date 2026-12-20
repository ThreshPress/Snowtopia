// Touch controls: two thumb pads plus a free camera area.
//   MOVE PAD (bottom left)   - drag: move; speed follows how far you push (a creep near the centre, a run at the edge)
//                              · tap: talk / open · double-tap: special power
//                              hold still: crouch (like clicking in a stick); keep holding and drag to sneak;
//                              let go, or run at the edge for a moment, to stand up
//   ACTION PAD (bottom right) - tap: throw · hold: pack it harder, release to throw (drag while holding aims)
//                              swipe up: jump (again: flip) · swipe down: slide · swipe left/right: dodge roll
//                              swipe down and keep holding: block (raise your mittens) until you let go
//   EVERYWHERE ELSE (middle and top) - swipe to turn the camera any way · tap an enemy to lock on to them
//                              · pinch with two fingers: camera in and out (pinch all the way in for first person)
// While frozen, a tap anywhere wiggles you out of the ice.
// Settings → "Swap thumbs" mirrors the pads.

import { stickSpeed } from '../game/Input.js';
import { CAM_DIST } from '../game/CameraRig.js';

const PINCH_R = 260, PINCH_CAM_MS = 400, PINCH_PAD_MS = 180;
const TAP_MS = 230, HOLD_MS = 200, FLICK_MS = 420, MOVE_PX = 12, FLICK_PX = 36, DOUBLE_MS = 300, PEND_MS = 170, CROUCH_MS = 300, STANDUP_MS = 350, BLOCK_MS = 260;

export function setupTouch(ui, game) {
  const input = ui.app.input;
  const root = document.createElement('div');
  root.id = 'touch';
  root.innerHTML = `
    <div class="zone" id="tz"></div>
    <div class="pad move"><i class="knob"></i></div>
    <div class="pad act"><b class="fill"></b><span class="chev u"></span><span class="chev d"></span><span class="chev l"></span><span class="chev r"></span><i class="knob"></i></div>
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
  const layout = () => {
    const W = innerWidth, H = innerHeight, portrait = H > W * 1.05;
    let lx, rx, y;
    if (portrait) { lx = W * 0.25; rx = W * 0.75; y = H - Math.max(110, H * 0.15); }
    else { const m = Math.max(72, Math.min(W * 0.13, 120)); lx = m; rx = W - m; y = H - Math.max(72, Math.min(H * 0.3, 130)); }
    if (lefty()) [lx, rx] = [rx, lx];
    home.L = [lx, y]; home.R = [rx, y];
    place(padM, home.L); place(padA, home.R);
  };
  const place = (el, [x, y]) => { el.style.left = x + 'px'; el.style.top = y + 'px'; };
  const regionOf = (x, y) => {
    const W = innerWidth, H = innerHeight, portrait = H > W * 1.05;
    let side = 'C';
    if (portrait) { if (y > H * 0.58) side = x < W / 2 ? 'L' : 'R'; }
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
    const portrait = innerHeight > innerWidth * 1.05;
    for (const q of ptrs.values()) {
      if (Math.hypot(q.x - x, q.y - y) > PINCH_R) continue;
      const gap = ts - q.ts;
      if (q.mode === 'cam' && gap < PINCH_CAM_MS && q.moved < 30) return q;
      if ((side === 'C' || !portrait) && (q.mode === 'move' || (q.mode === 'pending' && q.side === 'R')) && gap < PINCH_PAD_MS && q.moved < MOVE_PX && !q.crouch && !q.dbl) return q;
    }
    return null;
  };
  const startPinch = (q, p) => {
    // the first finger may have just started a pad: undo that quietly
    clearTimeout(q.holdTimer); clearTimeout(q.crouchTimer); clearTimeout(q.blockTimer);
    if (q.mode === 'move') { moveId = null; padM.classList.remove('on', 'run', 'crouch'); place(padM, home.L); knobM.style.transform = ''; input.touchMove[0] = input.touchMove[1] = 0; }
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
        if (ptrs.get(p.id) === p && p.moved < MOVE_PX && !(game.me && game.me.frozen)) { p.crouch = true; input.hold('crouch', true); padM.classList.add('crouch'); flash('Crouch', p.ax, p.ay - 70); }
      }, CROUCH_MS);
    } else if (side === 'R') {
      actId = e.pointerId; padA.classList.add('on');
      p.holdTimer = setTimeout(() => {
        if (p.mode === 'pending' && p.moved < MOVE_PX) { p.mode = 'charge'; input.hold('throw', true); padA.classList.add('charging'); }
      }, HOLD_MS);
    } else p.mode = 'cam';
  };

  const move = (e) => {
    const p = ptrs.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    p.moved = Math.max(p.moved, Math.hypot(p.x - p.x0, p.y - p.y0));
    if (p.mode === 'pinch') { if (pinch && (pinch.a === p || pinch.b === p)) applyPinch(); return; }
    if (p.mode === 'idle') return;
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
    // pending: hold early motion back so a quick swipe doesn't also jerk the camera
    p.buf[0] += dx; p.buf[1] += dy;
    // a quick pull down that stays pressed turns into a block (a quick pull down that lets go is still a slide)
    if (!p.downFlick && oy > FLICK_PX * 0.8 && oy > Math.abs(ox) * 1.3 && performance.now() - p.t0 < FLICK_MS) {
      p.downFlick = true; clearTimeout(p.holdTimer);
      p.blockTimer = setTimeout(() => {
        if (ptrs.get(p.id) !== p || (game.me && game.me.frozen)) return;
        p.mode = 'block'; input.hold('block', true); padA.classList.add('blocking'); flash('Block', home.R[0], home.R[1] - 40);
      }, BLOCK_MS);
    }
    if (p.downFlick) return;
    if (p.moved > MOVE_PX && performance.now() - p.t0 > PEND_MS) {
      p.mode = 'look'; clearTimeout(p.holdTimer);
      input.addLook(p.buf[0] * sens(), p.buf[1] * sens()); p.buf = [0, 0];
    }
  };

  const up = (e) => {
    const p = ptrs.get(e.pointerId);
    if (!p) return;
    ptrs.delete(e.pointerId);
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
      if (p.crouch) { input.hold('crouch', false); return; }
      input.touchMove[0] = 0; input.touchMove[1] = 0;
      if (dt < TAP_MS && p.moved < MOVE_PX) {
        if (p.dbl) { input.press('ability'); flash('Power!', p.x, p.y); lastLeftTap = 0; }
        else { lastLeftTap = performance.now(); lastLeftTapX = p.x; lastLeftTapY = p.y; if (game.prompt) input.press('interact'); }
      }
      return;
    }
    if (p.mode === 'cam') { if (dt < TAP_MS && p.moved < MOVE_PX) pickTarget(p.x, p.y); return; }
    // action pad
    actId = null; padA.classList.remove('on', 'charging', 'blocking'); knobA.style.transform = '';
    if (p.mode === 'charge') { input.hold('throw', false); return; }
    if (p.mode === 'block') { input.hold('block', false); return; }
    const ax = Math.abs(dxT), ay = Math.abs(dyT);
    const flick = dt < FLICK_MS && Math.max(ax, ay) > FLICK_PX && (p.mode === 'pending' || Math.max(ax, ay) / dt > 0.3);
    if (flick) {
      const fy = home.R[1] - 40;
      if (ay > ax * 1.1) {
        if (dyT < 0) { input.press('jump'); flash('Jump', home.R[0], fy); }
        else {
          input.press('swipeDown');
          const m = game.me && game.me.m;
          flash(!m ? '' : m.sled ? 'Hop off' : (Math.hypot(m.vx, m.vz) > 1.2 || game.mode.teams || Math.hypot(input.touchMove[0], input.touchMove[1]) > 0.2) ? 'Slide' : 'Sled', home.R[0], fy);
        }
      } else if (ax > ay * 1.1) { input.press(dxT < 0 ? 'rollL' : 'rollR'); flash('Roll', home.R[0], fy); }
      return;
    }
    if (p.mode === 'pending' && dt < TAP_MS + 120 && p.moved < MOVE_PX) input.press('tapThrow');
  };

  zone.addEventListener('pointerdown', down);
  // moves and releases are tracked on the window so a finger that slides over anything still ends cleanly
  addEventListener('pointermove', move);
  addEventListener('pointerup', up);
  addEventListener('pointercancel', up);
  return {
    remove() {
      removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up);
      removeEventListener('resize', layout);
      if (ptrs.size) { input.hold('throw', false); input.hold('crouch', false); input.hold('block', false); }
      root.remove(); input.touchMove[0] = input.touchMove[1] = 0; input.held.clear();
    },
    layout,
    update(g) {
      if (lefty() !== lastLefty) { lastLefty = lefty(); layout(); }
      const ch = g.me ? g.me.charge || 0 : 0;
      fillA.style.background = ch > 0 ? `conic-gradient(${ch >= 1 ? '#ffe27a' : '#fff'} ${(ch * 360).toFixed(0)}deg, transparent 0)` : 'none';
      root.classList.toggle('frozen', !!(g.me && g.me.frozen));
    },
  };
}
