// Snowball School: a hands-on tutorial. Each step asks for one move and waits until you actually do it (touch
// gestures on phones, keys and mouse on computers). On phones an animated finger shows the gesture on the pad
// it belongs to. Skippable; it starts by itself the first time you enter Adventure, and any time from
// How to play. Finishing it earns the "Snowball Scholar" achievement (a title and some XP).
//
// Game hooks feed it: Game.update → look(dx, dy) and update(dt); the throw → event('throw', charge);
// movement → 'jump', 'roll', 'slide'; useAbility → 'power'; toggleSled → 'sled'; a snowball of yours
// hitting a practice target (Snowballs) → 'target'.
import { icon } from './icons.js';

const el = (h) => { const t = document.createElement('template'); t.innerHTML = h.trim(); return t.content.firstChild; };
const K = (k) => `<kbd>${k}</kbd>`;

export const SCHOOL_STEPS = [
  { id: 'walk', pad: 'L', hint: 'drag', touch: 'Drag the <b>left pad</b> to walk. Push further to run.', keys: `${K('W')}${K('A')}${K('S')}${K('D')} to walk, hold ${K('Shift')} to run.` },
  { id: 'look', pad: 'C', hint: 'look', touch: '<b>Swipe in the middle</b> of the screen to look around.', keys: 'Move the <b>mouse</b> to look around (click the game first).' },
  { id: 'throw', pad: 'R', hint: 'tap', touch: '<b>Tap the right pad</b> to throw a snowball.', keys: '<b>Click</b> to throw a snowball.' },
  { id: 'pack', pad: 'R', hint: 'hold', touch: '<b>Hold the right pad</b> to pack a big one... then let go!', keys: '<b>Hold the click</b> to pack a big one... then let go!' },
  { id: 'jump', pad: 'R', hint: 'up', touch: '<b>Swipe up</b> on the right pad to jump.', keys: `${K('Space')} to jump (press it again in the air to flip).` },
  { id: 'roll', pad: 'R', hint: 'side', touch: '<b>Swipe sideways</b> on the right pad to roll. Rolls dodge snowballs!', keys: `<b>Double-tap</b> ${K('A')} or ${K('D')} to roll. Rolls dodge snowballs!` },
  { id: 'slide', pad: 'R', hint: 'down', touch: 'Walk, then <b>swipe down</b> on the right pad to slide.', keys: `Walk, then press ${K('Ctrl')} to slide.` },
  { id: 'power', pad: 'L', hint: 'dbl', touch: '<b>Double-tap the left pad</b> for your special power.', keys: `${K('Q')} for your special power.` },
  { id: 'target', pad: null, hint: null, touch: 'Last one: hit a <b>practice target</b> by the Great Tree!', keys: 'Last one: hit a <b>practice target</b> by the Great Tree!' },
];
const PRAISE = ['Nice!', 'Great!', 'You got it!', 'Perfect!', 'Awesome!', 'Super!', 'Brilliant!', 'Yes!'];
const WALK_M = 6, LOOK_RAD = 1.3;
// the three swipes (v0.44.1): which way each wants to go, and what to say to a thumb that nearly did it
const SWIPES = { jump: ['U', 'up', 'jump'], roll: ['LR', 'sideways', 'roll'], slide: ['D', 'down', 'slide'] };
const NEARLY = { slow: 'Almost! Try a quicker flick!', short: 'Almost! Make it a longer swipe.', held: 'Almost! Try a quicker flick, without holding first!', place: 'Good swipe! Now do it down on the round pad.', block: 'That\'s a block! Swipe down and let go to slide.' };
const WAS = { throw: 'a throw', jump: 'a jump', roll: 'a roll', slide: 'a slide' };

export class Coach {
  constructor(ui, game) {
    this.ui = ui; this.game = game; this.touch = ui.isTouch;
    this.i = 0; this.doneT = 0; this.walked = 0; this.looked = 0; this.last = null; this.finished = false;
    this.card = el(`<div class="school" role="status" aria-live="polite">
      <div class="school-h">${icon('snowflake', 'style="width:15px;height:15px"')}<span>Snowball School</span><span class="school-n"></span><button class="school-skip" aria-label="Skip the tutorial">Skip</button></div>
      <div class="school-t"></div><div class="school-sub"></div><div class="school-dots">${SCHOOL_STEPS.map(() => '<i></i>').join('')}</div></div>`);
    this.hint = el('<div class="school-hint"><i class="dot"></i><i class="ring"></i></div>');
    this.mark = el(`<div class="school-mark">${icon('star', 'style="width:16px;height:16px"')}<span>Target</span></div>`);
    this.card.querySelector('.school-skip').addEventListener('pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); this.skip(); });
    if (ui.side) ui.msg.fixL.prepend(this.card); else document.body.append(this.card); // (a phone: with the messages, down the side)
    document.body.append(this.hint, this.mark);
    this.show();
  }
  get step() { return SCHOOL_STEPS[this.i]; }

  show() {
    const s = this.step;
    this.card.classList.remove('ok', 'nudge');
    this.card.querySelector('.school-t').innerHTML = this.touch ? s.touch : s.keys;
    this.card.querySelector('.school-sub').textContent = '';
    this.card.querySelector('.school-n').textContent = `${this.i + 1}/${SCHOOL_STEPS.length}`;
    this.card.querySelectorAll('.school-dots i').forEach((d, k) => { d.className = k < this.i ? 'done' : k === this.i ? 'now' : ''; });
    this.hint.className = 'school-hint' + (this.touch && s.hint ? ' on h-' + s.hint : '');
    this.placeHint();
    this.walked = 0; this.looked = 0; this.sledTold = false; this.powerTold = false; this.waitT = 0;
  }
  sub(t) { this.card.querySelector('.school-sub').textContent = t; }

  // where the animated finger goes: on the pad the step uses (pads follow Swap thumbs), or the middle
  placeHint() {
    const s = this.step;
    if (!this.touch || !s.hint) return;
    let x = innerWidth / 2, y = innerHeight * 0.5;
    const pad = s.pad === 'L' ? document.querySelector('#touch .pad.move') : s.pad === 'R' ? document.querySelector('#touch .pad.act') : null;
    if (pad && !pad.classList.contains('on')) { const r = pad.getBoundingClientRect(); if (r.width) { x = r.left + r.width / 2; y = r.top + r.height / 2; } }
    if (!pad || !pad.classList.contains('on')) { this.hint.style.left = x + 'px'; this.hint.style.top = y + 'px'; }
  }

  // is this step waiting for a swipe that way?
  wants(dir) { const S = SWIPES[this.step && this.step.id]; return !!S && !this.doneT && !this.finished && !this.away && S[0].includes(dir); }
  // a thumb that nearly swiped (ui/touch.js, ui/flick.js): say what to try, once you've had a look at it
  miss(dir, why) {
    const S = SWIPES[this.step && this.step.id]; if (!S || this.doneT || this.finished || this.away) return;
    const right = S[0].includes(dir); if (!right && (why === 'place' || why === 'block')) return;
    this.sub(right ? NEARLY[why] : `Nearly! This one goes ${S[1]}.`); this.waitT = 0;
    this.card.classList.remove('nudge'); void this.card.offsetWidth; this.card.classList.add('nudge'); this.game.audio.play('chime', { vol: 0.3 });
  }

  // ---- what the game reports
  look(dx, dy) { if (!this.finished && !this.away && !this.doneT && this.step.id === 'look') { this.looked += Math.abs(dx) + Math.abs(dy) * 0.5; if (this.looked >= LOOK_RAD) this.pass(); } }
  event(name, v) {
    if (this.doneT || this.finished || this.away) return;
    const id = this.step.id;
    if (name === 'sled' && id === 'slide' && !this.sledTold) { this.sledTold = true; this.sub(this.touch ? "That's your sled! Swipe down again to hop off, then walk and swipe down." : "That's your sled! Press G to hop off, then walk and press Ctrl."); return; }
    if (id === 'throw' && name === 'throw') return this.pass();
    if (id === 'pack' && name === 'throw') { if (v >= 0.85) return this.pass(); this.sub('Hold it a bit longer, until the snowball glows, then let go.'); return; }
    if ((id === 'jump' && name === 'jump') || (id === 'roll' && name === 'roll') || (id === 'slide' && name === 'slide') || (id === 'power' && name === 'power') || (id === 'target' && name === 'target')) return this.pass();
    const S = SWIPES[id]; if (this.touch && S && WAS[name]) { this.sub(`That was ${WAS[name]}! Swipe ${S[1]} on the round pad to ${S[2]}.`); this.waitT = 0; }
  }

  pass() {
    this.doneT = 0.9;
    this.card.classList.add('ok');
    this.card.querySelector('.school-t').innerHTML = `${icon('check', 'style="width:18px;height:18px;vertical-align:-3px"')} ${PRAISE[this.i % PRAISE.length]}`;
    this.card.querySelector('.school-sub').textContent = '';
    this.hint.className = 'school-hint';
    this.game.audio.play('ding', { vol: 0.6, pitch: 1 + this.i * 0.05 });
  }

  update(dt) {
    if (this.finished) { this.endT -= dt; if (this.endT <= 0) this.remove(); return; }
    const g = this.game, me = g.me;
    if (!me || !me.m) return;
    // recess: down the Whoosh, in a race or up in the sky there's nothing to practise, so the card waits till you're back on your feet
    if (!!g.rails !== !!this.away) { this.away = !!g.rails; for (const e of [this.card, this.hint, this.mark]) e.style.display = this.away ? 'none' : ''; this.fitHud(); }
    if (this.away) { this.last = null; return; }
    if (this.doneT > 0) { this.doneT -= dt; if (this.doneT <= 0) { this.doneT = 0; this.i++; if (this.i >= SCHOOL_STEPS.length) this.graduate(); else this.show(); } return; }
    const s = this.step, m = me.m;
    if (s.id === 'walk') {
      if (this.last && m.grounded && !m.sled) this.walked += Math.min(0.5, Math.hypot(m.x - this.last[0], m.z - this.last[1]));
      if (this.walked >= WALK_M) this.pass();
    }
    this.last = [m.x, m.z];
    // stuck on a swipe for a while: say it another way
    const S = this.touch && SWIPES[s.id]; if (S && (this.waitT += dt) > 9) { this.waitT = -20; this.sub(`Put your thumb on the round pad and flick it ${S[1]}, quick as a snowflake!`); }
    if (s.id === 'power' && me.abilityCd > 0.2 && !this.powerTold) { this.powerTold = true; this.sub('Your power is charging: watch the ring fill up, then try again.'); }
    if (s.id === 'power' && this.powerTold && me.abilityCd <= 0.2) { this.powerTold = false; this.sub('Ready now!'); }
    this.placeHint();
    this.updateMark();
  }

  // a marker over the nearest practice target (clamped to the screen edge when it's out of view)
  updateMark() {
    const g = this.game, T = (g.L && g.L.targets) || [];
    if (this.step.id !== 'target' || this.doneT || !T.length) { this.mark.classList.remove('on'); return; }
    const me = g.me.m; let best = T[0], bd = 1e9;
    for (const t of T) { const d = Math.hypot(t.x - me.x, t.z - me.z); if (d < bd) { bd = d; best = t; } }
    const y = (best.y ?? g.world.T.heightAt(best.x, best.z)) + 2.1;
    const W = innerWidth, H = innerHeight, p = g.cam.project(best.x, y, best.z, W, H);
    let x, yy, edge = false;
    if (p && p[0] > 24 && p[0] < W - 24 && p[1] > 70 && p[1] < H - 60) { x = p[0]; yy = p[1]; }
    else {
      // off screen or behind: point from the middle towards it
      const f = g.rig.f, rt = g.rig.right, dx = best.x - me.x, dz = best.z - me.z;
      const sx = dx * rt[0] + dz * rt[2], sz = dx * f[0] + dz * f[2]; // rig.right is screen-right
      const a = Math.atan2(sx, sz), r = Math.min(W, H) * 0.36;
      x = W / 2 + Math.sin(a) * r * 1.4; yy = H * 0.45 - Math.cos(a) * r * 0.8; edge = true;
      x = Math.max(40, Math.min(W - 40, x)); yy = Math.max(80, Math.min(H - 70, yy));
    }
    this.mark.style.left = x + 'px'; this.mark.style.top = yy + 'px';
    this.mark.querySelector('span').textContent = edge ? 'Target this way' : Math.round(bd) + ' m';
    this.mark.classList.add('on');
  }

  graduate() {
    this.finished = true; this.endT = 4.5;
    this.card.classList.add('ok', 'grad');
    const sk = this.card.querySelector('.school-skip'); sk.textContent = 'Close'; sk.setAttribute('aria-label', 'Close');
    this.card.querySelectorAll('.school-dots i').forEach((d) => (d.className = 'done'));
    this.card.querySelector('.school-n').textContent = '';
    this.card.querySelector('.school-t').innerHTML = `${icon('star', 'style="width:18px;height:18px;vertical-align:-3px"')} You graduated Snowball School!`;
    this.card.querySelector('.school-sub').textContent = 'Now go explore. Block, crouch and building are in How to play.';
    this.hint.className = 'school-hint'; this.mark.classList.remove('on');
    this.game.audio.play('fanfare', { vol: 0.7 });
    const P = this.ui.app.profile; P.data.tips.school = 1;
    for (const a of P.bump('school', 1)) this.ui.achievement(a);
    P.save();
    this.unlock();
  }
  skip() {
    if (this.finished) return this.remove();
    this.game.audio.play('click', { vol: 0.5 });
    this.ui.app.profile.data.tips.school = 1; this.ui.app.profile.save();
    this.remove();
    this.ui.toast('Practise any time: Menu → How to play → Snowball School', 'tip');
    this.unlock();
  }
  // new players get the build button once school's done (v0.18)
  unlock() {
    if (!document.body.classList.contains('newbie')) return;
    document.body.classList.remove('newbie');
    if (this.touch) setTimeout(() => this.game.alive !== false && this.game.afterFirst(() => this.ui.toast('New: you can build now! Look at a roof, tap the hammer, and tap again. Up you go!', 'good')), 5000);
  }
  // In portrait the banner sits across the top, where the place name, the event card and the castle's battle
  // panel also go: while it shows, that stack moves down below it (v0.20.2; they used to overlap on iPads).
  fitHud() {
    const tc = document.querySelector('#hud .hud-tc'); if (!tc || this.ui.side) return; // (on a phone the card is down the side, out of its way)
    const portrait = innerHeight > innerWidth * 1.05;
    let m = 0;
    if (portrait && this.card.isConnected) {
      const prev = tc.style.marginTop; tc.style.marginTop = '';
      const cb = this.card.getBoundingClientRect(), tt = tc.getBoundingClientRect().top;
      m = Math.max(0, Math.round(cb.bottom + 8 - tt));
      tc.style.marginTop = prev;
    }
    const v = m ? m + 'px' : '';
    if (tc.style.marginTop !== v) tc.style.marginTop = v;
  }
  remove() {
    this.card.remove(); this.hint.remove(); this.mark.remove();
    this.fitHud();
    if (this.game.coach === this) this.game.coach = null;
    if (this.ui.coach === this) this.ui.coach = null;
  }
}
