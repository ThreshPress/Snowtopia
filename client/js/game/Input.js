// Unified input: keyboard + mouse, touch (fed by ui/TouchControls) and gamepads.

// Analog sticks (touch pad and gamepad): how far the stick is pushed (0..1) -> speed as a share of a full
// run. Small dead zone, then a slow creep, a walk around the middle and a full run at the edge: one smooth
// curve with no step where "running" kicks in.
export const STICK = { dead: 0.1, full: 0.94, min: 0.14 };
export function stickSpeed(t) {
  if (t <= STICK.dead) return 0;
  const k = Math.min(1, (t - STICK.dead) / (STICK.full - STICK.dead));
  return STICK.min + (1 - STICK.min) * Math.pow(k, 1.25);
}

export class Input {
  constructor(canvas, settings) {
    this.canvas = canvas; this.settings = settings;
    this.keys = new Set();
    this.move = [0, 0]; this.touchMove = [0, 0];
    this.lookDx = 0; this.lookDy = 0;
    this.held = new Set(); this.pressed = new Set();
    this.locked = false; this.dragLook = false; this.lastPointerType = 'mouse';
    this.enabled = true; this.uiOpen = false;
    this.gpPrev = {};
    const kd = (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
      if (!this.enabled) return;
      const k = e.code;
      if (['Space', 'Tab', 'ArrowUp', 'ArrowDown'].includes(k)) e.preventDefault();
      if (!this.keys.has(k)) {
        this.onKeyDown(k);
        // double-tap A or D = dodge roll
        if (k === 'KeyA' || k === 'KeyD') { const now = performance.now(); if (this.lastSideKey === k && now - this.lastSideT < 260) { this.press(k === 'KeyA' ? 'rollL' : 'rollR'); this.lastSideT = 0; } else { this.lastSideKey = k; this.lastSideT = now; } }
      }
      this.keys.add(k);
    };
    window.addEventListener('keydown', kd);
    window.addEventListener('keyup', (e) => { this.keys.delete(e.code); this.onKeyUp(e.code); });
    window.addEventListener('blur', () => { this.keys.clear(); this.held.clear(); });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('pointerdown', (e) => {
      this.lastPointerType = e.pointerType;
      if (e.pointerType !== 'mouse' || !this.enabled || this.uiOpen) return;
      if (!this.locked && this.settings.get('pointerLock') !== false && e.button === 0) {
        try { const p = canvas.requestPointerLock && canvas.requestPointerLock(); if (p && p.catch) p.catch(() => { this.lockFailed = true; }); } catch (err) { this.lockFailed = true; }
      }
      if (e.button === 0) this.held.add('throw');
      if (e.button === 2 || e.button === 1 || (e.button === 0 && !this.locked && this.lockFailed && e.altKey)) { this.dragLook = true; this.dragX = e.clientX; this.dragY = e.clientY; }
      if (e.button === 2) this.held.add('aim');
    });
    window.addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse') return; if (e.button === 0) this.held.delete('throw'); if (e.button === 2) this.held.delete('aim'); this.dragLook = false; });
    window.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      if (this.locked) { this.lookDx += e.movementX; this.lookDy += e.movementY; }
      else if (this.dragLook) { this.lookDx += e.clientX - this.dragX; this.lookDy += e.clientY - this.dragY; this.dragX = e.clientX; this.dragY = e.clientY; }
    });
    canvas.addEventListener('wheel', (e) => {
      if (!this.enabled) return;
      // Ctrl + wheel (and a trackpad pinch, which browsers send as Ctrl + wheel) moves the camera in and out;
      // the plain wheel still switches equipment
      if (e.ctrlKey) this.zoomWheel = (this.zoomWheel || 0) + e.deltaY;
      else this.wheel = (this.wheel || 0) + Math.sign(e.deltaY);
      e.preventDefault();
    }, { passive: false });
    document.addEventListener('pointerlockchange', () => { this.locked = document.pointerLockElement === canvas; if (!this.locked) this.held.delete('throw'); });
  }

  onKeyDown(k) {
    const map = { Space: 'jump', KeyQ: 'ability', KeyE: 'interact', KeyR: 'reload', KeyB: 'build', KeyG: 'sled', KeyV: 'camera', KeyT: 'chat', Tab: 'board', Escape: 'pause', ControlLeft: 'slide', KeyX: 'rotate', KeyM: 'map',
      Digit1: 'slot1', Digit2: 'slot2', Digit3: 'slot3', Digit4: 'slot4', Digit5: 'slot5', Digit6: 'cocoa', Digit7: 'candy', Digit8: 'mallow', KeyZ: 'cocoa', KeyI: 'inventory' };
    if (map[k]) this.pressed.add(map[k]);
    if (k === 'KeyR') this.held.add('reload');
    if (k === 'Enter') this.held.add('throw');
  }
  onKeyUp(k) { if (k === 'KeyR') this.held.delete('reload'); if (k === 'Enter') this.held.delete('throw'); }

  press(name) { this.pressed.add(name); }
  hold(name, on) { if (on) this.held.add(name); else this.held.delete(name); }
  addLook(dx, dy) { this.lookDx += dx; this.lookDy += dy; }
  unlock() { if (this.locked) document.exitPointerLock(); }

  // Gather one frame of input. Edge-triggered actions are consumed.
  poll(dt) {
    const k = this.keys;
    let mx = (k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0);
    let mz = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0);
    let turn = (k.has('ArrowRight') ? 1 : 0) - (k.has('ArrowLeft') ? 1 : 0);
    const l = Math.hypot(mx, mz); if (l > 1) { mx /= l; mz /= l; }
    // analog input already holds the speed (a share of a full run), so it moves on the run scale
    let analog = false;
    if (Math.abs(this.touchMove[0]) + Math.abs(this.touchMove[1]) > 0.01) { mx = this.touchMove[0]; mz = this.touchMove[1]; analog = true; }
    let sprint = k.has('ShiftLeft') || k.has('ShiftRight') || this.held.has('sprint');
    // crouch: hold C (keyboard), hold still on the move pad (touch), click in the left stick (gamepad, toggles)
    let crouch = k.has('KeyC') || this.held.has('crouch');
    // block (raise your mittens): hold F, hold the left trigger, or on touch swipe down on the action pad and keep holding
    let block = k.has('KeyF') || this.held.has('block');
    const sens = this.settings.get('sensitivity') ?? 1;
    let lookX = this.lookDx * 0.0026 * sens + turn * dt * 2.4;
    let lookY = this.lookDy * 0.0026 * sens * (this.settings.get('invertY') ? -1 : 1);
    this.lookDx = 0; this.lookDy = 0;
    // gamepad
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const gp = pads && [...pads].find((p) => p && p.connected);
    let throwHeld = this.held.has('throw');
    if (gp) {
      const dz = (v) => (Math.abs(v) < 0.15 ? 0 : v);
      const ax0 = gp.axes[0] || 0, ay0 = gp.axes[1] || 0, rx = dz(gp.axes[2] || 0), ry = dz(gp.axes[3] || 0);
      const tilt0 = Math.min(1, Math.hypot(ax0, ay0)), sp = stickSpeed(tilt0);
      const ax = sp ? ax0 : 0, ay = sp ? ay0 : 0;
      if (sp) { mx = (ax0 / tilt0) * sp; mz = (-ay0 / tilt0) * sp; analog = true; }
      lookX += rx * dt * 3.2 * sens; lookY += ry * dt * 2.4 * sens;
      const b = (i) => !!(gp.buttons[i] && gp.buttons[i].pressed);
      const edge = (i, name) => { const v = b(i); if (v && !this.gpPrev[i]) this.pressed.add(name); this.gpPrev[i] = v; };
      edge(0, 'jump'); edge(1, 'slide'); edge(2, 'interact'); edge(3, 'ability'); edge(4, 'prevSlot'); edge(5, 'nextSlot'); edge(9, 'pause'); edge(8, 'board'); edge(12, 'build'); edge(13, 'sled'); edge(14, 'cocoa'); edge(11, 'camera');
      if (b(7) || (gp.buttons[7] && gp.buttons[7].value > 0.4)) throwHeld = true;
      // left stick click toggles crouch; pushing the stick all the way for a moment stands you up to run
      if (b(10) && !this.gpPrev[10]) this.padCrouch = !this.padCrouch;
      this.gpPrev[10] = b(10);
      const tilt = Math.hypot(ax, ay);
      this.padRunT = tilt > 0.95 ? (this.padRunT || 0) + dt : 0;
      if (this.padRunT > 0.35) this.padCrouch = false;
      if (b(6) || (gp.buttons[6] && gp.buttons[6].value > 0.4)) block = true;
      if (this.padCrouch) crouch = true;
      if (b(2)) this.held.add('reloadPad'); else this.held.delete('reloadPad');
    }
    if (this.wheel) { this.pressed.add(this.wheel > 0 ? 'nextSlot' : 'prevSlot'); this.wheel = 0; }
    // analog speeds are already on the run scale; "run" (for the sprint flag) means pushed most of the way
    const run = analog ? Math.hypot(mx, mz) > 0.8 : sprint;
    if (analog) sprint = true;
    const out = {
      mx, mz, sprint, run, analog, crouch, block, lookX, lookY, throwHeld, aim: this.held.has('aim'), reload: this.held.has('reload') || this.held.has('reloadPad'),
      pressed: this.pressed,
    };
    this.pressed = new Set();
    if (!this.enabled) { out.mx = 0; out.mz = 0; out.throwHeld = false; out.crouch = false; out.block = false; out.pressed = new Set(); }
    return out;
  }
}
