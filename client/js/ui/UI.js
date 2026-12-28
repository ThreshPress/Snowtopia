// All DOM UI: loading, menus, HUD, touch controls, overlays and modals.
import { inCave, hallAt } from '../../../shared/world/caverns.js';
import { HOME_SPOTS, HOME_ITEMS } from '../../../shared/content/home.js';
import { levelForXp } from '../../../shared/content/items.js';
import { press } from './press.js';
import { stepHints, say } from '../game/Hints.js';
import { saveCode, saveLink, readSave, applySave } from '../keep.js';
import { SkiUI } from './ski.js';
import { behindFalls } from '../../../shared/world/aurora.js';
import { HockeyUI } from './hockey.js';
import { QuestChip } from './questchip.js';
import { PlacesUI } from './places.js';
import { ShopUI } from './shop.js';
import { icon } from './icons.js';
import { CAM_DIST, camPreset } from '../game/CameraRig.js';
import { Coach } from './tutorial.js';
import { CHARACTERS, ABILITIES, PLAYABLE, PETS } from '../../../shared/content/characters.js';
import { LAUNCHERS, LAUNCHER_TIPS, CONSUMABLES, COSMETICS, RARITIES, BUILD_PIECES, BUILD_MENU, BLOCK_MENU, BATTLE_MENU, FORT, MAX_SNOW } from '../../../shared/content/items.js';
import { MODES } from '../../../shared/content/modes.js';
import { showLetter, showEnd, flightCard } from './ending.js';
import { QUESTS, questReady } from '../../../shared/content/quests.js';
import { NORTH, TEAMS, VERSION } from '../../../shared/constants.js';
import { randomName } from '../../../shared/names.js';
import { respawnDelay } from '../../../shared/sim/rules.js';
import { getLayout } from '../../../shared/world/layout.js';
import { getTerrain, ZONES, LAKE, RIVER, PATHS } from '../../../shared/world/terrain.js';
import { timeLabel } from '../world/Sky.js';
import { setupTouch } from './touch.js';
import { MapScreen, paintStatic, bakeRelief } from './MapScreen.js';
import { ScoreBar, teamTables, endScreenHtml, statKey } from './battle.js';
import { itemCardHtml, trophiesHtml, achievementBanner, streakBanner, starsHtml, todayLine } from './rpg.js';
import { roadNames, nextOnRoad, levelCoins } from '../../../shared/content/road.js';
import { PERKS, BOUNTIES, masteryLevel } from '../../../shared/content/progression.js';
import { PICS, codePics, codeWords, isFamilyCode, randomFamilyCode } from '../../../shared/content/family.js';
import { DEER, deerById, deerKey } from '../../../shared/world/herd.js';
import { CASTLE_SPOT, BATTLE_MODES, circleAt } from '../../../shared/world/castle.js';
import { delveAt, POCKET_MIN_Y } from '../../../shared/world/delves.js';
import { isTouchDevice } from '../engine/governor.js';
import { fsActive, toggleFullscreen, fsHelp, onFsChange } from './fullscreen.js';
import { LOGO_SVG } from './brand.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const el = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
// a family code as pictures (with their names underneath, unless small)
export const picsHtml = (code, small) => `<span class="pics${small ? ' small' : ''}">${codePics(code).map((p) => `<span class="pic"><i>${p.emoji}</i>${small ? '' : `<small>${p.name}</small>`}</span>`).join('')}</span>`;
const MODE_ART = { teamBattle: ['#ff4d6d', '#3d9bff', 'ball'], capturePresent: ['#ffc93c', '#ff4d6d', 'chest'], freezeTag: ['#7fd4ff', '#b56bff', 'snowflake'] };
const LOADING_TIPS = ['Hold a snowball a little longer and it packs harder.', 'Frozen friends thaw faster when you stand next to them.', 'Lean left or right in the Whoosh to choose your slide.', 'Swipe up twice for a double jump.', 'See something shiny up high? Build your way there.', 'Penguins never say no to a race.', 'Look up now and then. Somebody left presents in odd places.', 'Golden snowflakes hide up on roofs and behind waterfalls.'];
const me_snow = (me) => (me.snow | 0) + (me.snowPred | 0);
const FACES = ['jingle', 'frosty', 'flurry', 'waddles', 'gingersnap', 'sprinkles', 'jackfrost'], FACE_BG = { jingle: '#ff6f61', frosty: '#4b86f0', flurry: '#3f63d8', waddles: '#ffb84d', gingersnap: '#5cc48a', sprinkles: '#7c6bf0', jackfrost: '#38589f' };
export const PHRASES = ['Hi!', 'Nice throw!', 'Follow me!', 'Over here!', 'Help, thaw me!', 'Good game!', "Let's build!", 'Thank you!', 'Watch out!', 'Treasure here!'];
const EMOTES = ['Wave', 'Dance', 'Snow angel', 'Laugh', 'Cheer', 'Point'];
// (a picture for each, v0.45, on the button and in the bubble over your head: plenty of players can't read yet)
const EMOTE_PICS = ['👋', '💃', '👼', '😂', '🎉', '👉'], PHRASE_PICS = ['😀', '🎯', '🏃', '🙋', '🥶', '🏆', '🔨', '💛', '⚠️', '🎁'];
const CHAR_COLORS = { jingle: '#2fa45a', frosty: '#e6f2ff', flurry: '#9fb3ff', waddles: '#2a3456', gingersnap: '#b86b35', sprinkles: '#9a5b34', jackfrost: '#a8dcff' };

// Words on the screen, only when they've changed: writing the same ones again still makes the page lay itself out
const put = (e, t) => { t = String(t); if (e.textContent !== t) e.textContent = t; };

export class UI {
  constructor(app) {
    this.app = app; this.root = document.getElementById('ui');
    this.tagsEl = document.getElementById('tags');
    this.toastsEl = document.getElementById('toasts');
    // phones and tablets: messages live down the sides of the screen, so the middle stays clear (v0.30, see sideOn)
    const mc = (q) => document.querySelector('#msgs .mcol' + q);
    this.msg = { l: mc('.l'), r: mc('.r'), fixL: mc('.l .fix'), fixR: mc('.r .fix'), news: document.getElementById('news'), rects: [] };
    this.tags = new Map(); this.floats = []; this.bubbles = [];
    this.modalEl = null; this.dlgEl = null; this.hudT = 0; this.mapT = 0;
    this.last = {};
    this.isTouch = isTouchDevice() || 'ontouchstart' in window;
    document.body.classList.toggle('touch', this.isTouch);
    // every full-screen button shows expand or shrink to match (v0.18.1)
    onFsChange(() => document.querySelectorAll('.fs-btn').forEach((b) => this.paintFs(b)));
    this.applySettings();
    app.settings.on(() => this.applySettings());
  }
  applySettings() {
    const s = this.app.settings;
    document.body.classList.toggle('lefty', !!s.get('leftHanded'));
    document.body.classList.toggle('cb', !!s.get('colorblind'));
    document.body.classList.toggle('noanim', !!s.get('reducedMotion'));
    document.documentElement.style.setProperty('--bs', s.get('buttonScale') || 1);
  }

  // ---------------- loading ----------------
  loading(p, text) {
    const L = document.getElementById('loading');
    if (!L) return;
    const tip = L.querySelector('.tip'); if (tip && !tip.textContent) tip.textContent = 'Tip: ' + LOADING_TIPS[Math.floor(Math.random() * LOADING_TIPS.length)];
    L.querySelector('.bar i').style.width = Math.round(p * 100) + '%';
    if (text) L.querySelector('.msg').textContent = text;
  }
  // a snowball at the glass on the title screen: splat, slide, melt
  lensSplat(side = 1) {
    const s = document.getElementById('title'); if (!s) return; this.app.audio.play('splat', { vol: 0.5 });
    const R = (a, b) => a + Math.random() * (b - a), blob = []; for (let i = 0; i < 15; i++) { const a = (i / 15) * Math.PI * 2 + R(-0.15, 0.15), r = R(24, 45); blob.push(`<circle cx="${(50 + Math.cos(a) * r * 0.72).toFixed(1)}" cy="${(50 + Math.sin(a) * r * 0.72).toFixed(1)}" r="${R(6, 13).toFixed(1)}"/>`); }
    for (let i = 0; i < 9; i++) { const a = R(0, 6.28), r = R(38, 47); blob.push(`<circle cx="${(50 + Math.cos(a) * r).toFixed(1)}" cy="${(50 + Math.sin(a) * r).toFixed(1)}" r="${R(1.2, 3.4).toFixed(1)}"/>`); }
    const d = el(`<div class="lens" aria-hidden="true" style="margin-left:${side * 7}vw"><svg viewBox="0 0 100 100"><g fill="#cfe2f8"><circle cx="50" cy="51.5" r="29"/>${blob.join('')}</g><g fill="#fff" transform="translate(-1.2 -1.8)"><circle cx="50" cy="50" r="28"/>${blob.join('')}</g><g fill="#dcebfb"><circle cx="42" cy="58" r="5"/><circle cx="60" cy="44" r="4"/><circle cx="56" cy="62" r="3"/></g></svg></div>`);
    s.prepend(d); setTimeout(() => d.remove(), 2700);
  }
  hideLoading() { const L = document.getElementById('loading'); if (L) { L.style.transition = 'opacity .5s'; L.style.opacity = 0; setTimeout(() => L.remove(), 520); } }
  fatal(msg, again) {
    const L = document.getElementById('loading'); this.saidFatal = true; clearTimeout(window.__late);
    if (L) { L.querySelector('.msg').textContent = msg; L.querySelector('.bar').style.display = 'none'; if (again) { const o = L.querySelector('.again'); if (o) o.remove(); const b = el('<button class="again">Try again</button>'); b.onclick = () => location.reload(); L.querySelector('.lbox').appendChild(b); } }
  }

  // ---------------- menus ----------------
  clearScreens() { this.root.querySelectorAll('.screen').forEach((s) => s.remove()); }
  screen(html, cls = '') { this.clearScreens(); const s = el(`<div class="screen ${cls}">${html}</div>`); this.root.appendChild(s); return s; }

  // The title (v0.18): one big Play button into your family's world, your character (tap to change it) and a
  // gear. "Join family" is small underneath. An invite link replaces Play with "Join them".
  showTitle() {
    this.app.menuView('title');
    this.hideTransition();
    // (with no server there's nobody to join: this device's own world is all there is, so nothing on the title says otherwise)
    const can = this.app.canFamily(), p = this.app.profile, lv = p.levelInfo(), inv = can ? this.app.invite : null;
    const s = this.screen(`
      <div class="top">
        <button class="profilechip" id="pc" aria-label="Change your character">${this.avatar(p.data.char)}<div><b>${esc(p.data.name)}</b><span>Level ${lv.level}</span></div></button>
        <div class="row"><claude-people></claude-people><claude-share></claude-share><button class="ibtn fs-btn" id="b-fs"></button><button class="ibtn" id="snd" aria-label="Sound on or off">${icon('sound')}</button><button class="ibtn" id="b-settings" aria-label="Settings">${icon('gear')}</button></div>
      </div>
      <div class="hero">
        <div class="logo" role="img" aria-label="Snowball Kingdom">${LOGO_SVG}</div>
        <div class="menu-btns">
          ${inv ? `<div class="invite-card"><span>You're invited to play with family!</span>${picsHtml(inv)}</div>` : ''}
          <button class="bigplay" id="b-play">${icon('play')}<span>${inv ? 'Join them' : 'Play'}</span></button>
          ${inv || p.isNew ? '' : `<div class="todayline">${todayLine(p)}</div>`}
          <div class="two">${inv ? '<button class="glass" id="b-own">My own world</button>' : can ? `<button class="glass" id="b-join">${icon('people')}Join family</button>` : this.app.wakes() ? '<span class="waking">Family play is waking up...</span>' : ''}<button class="glass hidden" id="b-install">${icon('install')}<span>Get the app</span></button></div>
        </div>
      </div>
      <div class="foot"><span>No ads · ${this.app.shop() || p.data.pass ? 'Free to play' : 'No purchases'} · No strangers</span>${this.app.shop() || p.data.pass ? '<button class="gulink" id="b-gu">For grown-ups</button>' : ''}<span>v${VERSION}</span></div>`, '');
    { const g = s.querySelector('#b-gu'); if (g) { g.onclick = () => this.grownUps(); s.classList.add('shopon'); } }
    s.id = 'title'; if (!can) this.app.findServer().then((yes) => { if (yes && s.isConnected) this.showTitle(); });
    s.querySelector('#b-play').onclick = () => this.app.play();
    const j = s.querySelector('#b-join'); if (j) j.onclick = () => this.showJoin();
    const own = s.querySelector('#b-own'); if (own) own.onclick = () => { this.app.invite = null; this.app.play(); };
    s.querySelector('#pc').onclick = () => this.showChars();
    s.querySelector('#b-settings').onclick = () => this.showSettings(() => this.showTitle());
    this.fsButton(s.querySelector('#b-fs'));
    this.refreshInstall();
    const snd = s.querySelector('#snd');
    const upd = () => { snd.style.opacity = this.app.settings.get('muted') ? 0.45 : 1; };
    snd.onclick = () => { this.app.settings.set('muted', !this.app.settings.get('muted')); this.app.audio.applyVolumes(); upd(); };
    upd();
  }

  // Join family: tap the four pictures of their family code (or pick a family you've played with before)
  showJoin() {
    const app = this.app, can = app.canFamily(); if (!can) { this.showTitle(); return; }
    const recent = (app.settings.get('families') || []).filter((c) => isFamilyCode(c) && c !== app.familyCode()).slice(0, 4);
    let code = '';
    const s = this.screen(`<div class="sheet panel joinsheet">
      <header><button class="ibtn" id="back" aria-label="Back">${icon('back')}</button><h2>Join family</h2></header>
      <p class="muted">Tap the four pictures from their family code. They can find it in their game menu, under <b>Family</b>.</p>
      <div class="cslots"><span class="cslot"></span><span class="cslot"></span><span class="cslot"></span><span class="cslot"></span><button class="ibtn" id="bk" aria-label="Delete the last picture">${icon('back')}</button></div>
      <div class="padpics">${PICS.map(([l, e, n]) => `<button class="padpic" data-l="${l}" aria-label="${n}"><i>${e}</i><small>${n}</small></button>`).join('')}</div>
      <div class="row" style="justify-content:center;margin-top:12px"><button class="btn blue" id="join" disabled>${icon('people')}Join</button></div>
      ${recent.length ? `<h3 style="margin:16px 0 8px">Played together before</h3><div class="recent">${recent.map((c) => `<button class="recentbtn" data-code="${c}" aria-label="${esc(codeWords(c))}">${picsHtml(c, true)}</button>`).join('')}</div>` : ''}
    </div>`, 'center');
    s.querySelector('#back').onclick = () => this.showTitle();
    const slots = s.querySelectorAll(".cslot"), join = s.querySelector('#join');
    const sync = () => {
      const ps = codePics(code);
      slots.forEach((sl, i) => { sl.innerHTML = ps[i] ? `<i>${ps[i].emoji}</i>` : ''; sl.classList.toggle('on', !!ps[i]); });
      join.disabled = code.length !== 4;
    };
    s.querySelectorAll('.padpic').forEach((b) => (b.onclick = () => { if (code.length < 4) { code += b.dataset.l; this.app.audio.play('click', { vol: 0.5 }); sync(); } }));
    s.querySelector('#bk').onclick = () => { code = code.slice(0, -1); sync(); };
    join.onclick = () => { if (code.length === 4) app.joinFamily(code); };
    s.querySelectorAll('.recentbtn').forEach((b) => (b.onclick = () => app.joinFamily(b.dataset.code)));
    sync();
  }

  showTrophies(tab = 'ach') {
    this.app.profile.checkAchievements();
    const s = this.screen(`<div class="sheet panel trophies">${trophiesHtml(this.app.profile, tab)}</div>`, 'troph-screen');
    s.querySelector('#back').onclick = () => this.showTitle();
    s.querySelectorAll('[data-tab]').forEach((b) => (b.onclick = () => { this.app.audio.play('click'); this.showTrophies(b.dataset.tab); }));
  }
  // Trophies inside the game (they used to be on the title screen)
  trophiesModal(tab = 'ach') {
    this.app.profile.checkAchievements();
    const m = this.modal(`<div class="trophies">${trophiesHtml(this.app.profile, tab)}</div>`);
    m.classList.add('wide');
    const bk = m.querySelector('#back'); if (bk) bk.onclick = () => this.closeModal();
    m.querySelectorAll('[data-tab]').forEach((b) => (b.onclick = () => { this.app.audio.play('click'); this.trophiesModal(b.dataset.tab); }));
  }
  // a character you haven't made friends with yet (Jack Frost)
  charLocked(id) { const C = CHARACTERS[id]; return !!C.unlock && !(this.app.profile.data.collected || []).includes(C.unlock); }
  // a little round portrait (client/img/faces.webp, taken from the real models by tools/keyart.mjs)
  avatar(ch) { const k = FACES.indexOf(ch); return `<span class="av${k >= 0 ? ' pic' : ''}" style="--bg:${FACE_BG[ch] || '#e8364f'};${k >= 0 ? `background-position:${(k / (FACES.length - 1)) * 100}% 0,0 0` : ''}">${esc(CHARACTERS[ch].name[0])}</span>`; }



  showChars() {
    const p = this.app.profile, d = p.data;
    let ch = d.char;
    this.app.menuView('chars', ch, d.cos);
    const s = this.screen(`<div class="chars-stage"></div><div class="sheet panel" style="background:rgba(20,32,74,.8)">
      <header><button class="ibtn" id="back" aria-label="Back">${icon('back')}</button><h2>Characters</h2><button class="btn gold small" id="done">Done</button></header>
      <div class="charpanel">
        <div>
          <div class="chars" style="grid-template-columns:repeat(auto-fit,minmax(min(120px,46%),1fr))">${PLAYABLE.map((id) => { const no = this.charLocked(id); return `<button class="char ${no ? 'locked' : ''}" data-c="${id}" aria-pressed="${id === ch}">${this.avatar(id)}<b>${CHARACTERS[id].name}</b><span>${no ? CHARACTERS[id].unlockText : CHARACTERS[id].kind}</span></button>`; }).join('')}</div>
          <div class="field" style="margin-top:14px"><label for="nm">Your name</label><div class="row"><input type="text" id="nm" maxlength="16" value="${esc(d.name)}" autocomplete="off"><button class="ibtn" id="dice" aria-label="Random name">${icon('dice')}</button></div></div>
        </div>
        <div id="info"></div>
      </div></div>`, 'chars-screen');
    const info = s.querySelector('#info');
    const render = () => {
      const C = CHARACTERS[ch], A = ABILITIES[C.ability], st = C.stats;
      const bar = (lbl, v, max) => `<div class="stat">${lbl}<i><b style="width:${Math.round(Math.min(1, v / max) * 100)}%"></b></i></div>`;
      const owned = p.owned(), myPets = p.ownedPets(), all = p.offered(Object.values(COSMETICS));
      const hats = all.filter((c) => c.slot === 'hat'), scarves = all.filter((c) => c.slot === 'scarf');
      info.innerHTML = `<h3 style="font-size:28px">${C.name} <span style="color:var(--muted);font-size:16px">${C.kind}</span></h3>
        <p style="margin:6px 0;color:var(--muted)">${C.blurb}</p>
        <div class="stats">${bar('Speed', st.speed, 1.2)}${bar('Jump', st.jump, 1.3)}${bar('Warmth', st.warmth, 130)}${bar('Throw rate', st.throwRate, 1.2)}${bar('Snowball size', st.ballSize, 1.4)}</div>
        <div class="chip" style="background:rgba(255,201,60,.25)">${icon(A.icon, 'style="width:18px;height:18px"')} ${A.name}</div><p style="font-size:14px;margin:6px 0 12px">${A.desc}</p>
        <div class="chip mchip">Mastery ${masteryLevel(d.mastery[ch] | 0)}</div>
        <div class="field"><label>Colours</label><div class="swatches">${C.palettes.map((pl, i) => { const lock = pl.shiny && !owned.has('pal_' + ch); return `<button class="sw ${pl.shiny ? 'shiny' : ''} ${lock ? 'locked' : ''}" data-pal="${i}" aria-pressed="${(d.cos.palette | 0) === i}" style="background:linear-gradient(135deg,${pl.main} 50%,${pl.accent} 50%)" aria-label="${pl.name || 'Colour ' + (i + 1)}" title="${pl.shiny ? (lock ? 'Aurora colours: reach ' + C.name + ' mastery 2' : 'Aurora colours') : ''}"></button>`; }).join('')}</div></div>
        <div class="field" style="margin-top:10px"><label>Hat</label><div class="cosgrid">${hats.map((h) => `<button class="cos ${owned.has(h.id) ? '' : 'locked'}" data-hat="${h.id}" aria-pressed="${d.cos.hat === h.id}">${h.name}${owned.has(h.id) ? '' : `<small>${h.unlock}</small>`}</button>`).join('')}</div></div>
        <div class="field" style="margin-top:10px"><label>Scarf</label><div class="swatches">${scarves.map((c) => `<button class="sw ${owned.has(c.id) ? '' : 'locked'}" data-scarf="${c.id}" aria-pressed="${d.cos.scarf === c.id}" style="background:${c.color}" title="${c.name}${owned.has(c.id) ? '' : ' - ' + c.unlock}" aria-label="${c.name}"></button>`).join('')}</div></div>
        ${['trail', 'fin', 'title'].map((slot) => { const items = all.filter((c) => c.slot === slot); const none = { trail: 'No trail', fin: 'Classic sparkle', title: 'No title' }[slot]; return `<div class="field" style="margin-top:10px"><label>${{ trail: 'Snowball trail', fin: 'Freeze finisher', title: 'Title' }[slot]}</label><div class="cosgrid"><button class="cos" data-slot="${slot}" data-id="" aria-pressed="${!d.cos[slot]}">${none}</button>${items.map((c) => `<button class="cos ${owned.has(c.id) ? '' : 'locked'}" data-slot="${slot}" data-id="${c.id}" aria-pressed="${d.cos[slot] === c.id}">${esc(c.name)}${owned.has(c.id) ? '' : `<small>${esc(c.unlock)}</small>`}</button>`).join('')}</div></div>`; }).join('')}
        <div class="field" style="margin-top:10px"><label>Pet companion</label><div class="cosgrid"><button class="cos" data-pet="" aria-pressed="${!d.pet}">No pet</button>${p.offered(Object.values(PETS)).map((pt) => `<button class="cos ${myPets.includes(pt.id) ? '' : 'locked'}" data-pet="${pt.id}" aria-pressed="${d.pet === pt.id}">${pt.name.split(' the ')[0]}${myPets.includes(pt.id) ? '' : `<small>${pt.source}</small>`}</button>`).join('')}</div></div>`;
      info.querySelectorAll('[data-pal]').forEach((b) => (b.onclick = () => { if (b.classList.contains('locked')) { this.toast('Aurora colours: reach ' + C.name + ' mastery 2 (play as ' + C.name + ' to earn mastery)', 'tip'); return; } d.cos.palette = +b.dataset.pal; p.save(); render(); }));
      info.querySelectorAll('[data-slot]').forEach((b) => (b.onclick = () => { const id = b.dataset.id; if (id && !owned.has(id)) { this.toast('Unlock: ' + COSMETICS[id].unlock, 'tip'); return; } d.cos[b.dataset.slot] = id || null; p.save(); this.app.audio.play('click'); render(); }));
      info.querySelectorAll('[data-hat]').forEach((b) => (b.onclick = () => { if (!owned.has(b.dataset.hat)) { this.toast('Unlock: ' + COSMETICS[b.dataset.hat].unlock, 'tip'); return; } d.cos.hat = b.dataset.hat; p.save(); render(); }));
      info.querySelectorAll('[data-scarf]').forEach((b) => (b.onclick = () => { if (!owned.has(b.dataset.scarf)) { this.toast('Unlock: ' + COSMETICS[b.dataset.scarf].unlock, 'tip'); return; } d.cos.scarf = b.dataset.scarf; p.save(); render(); }));
      info.querySelectorAll('[data-pet]').forEach((b) => (b.onclick = () => { const id = b.dataset.pet; if (id && !myPets.includes(id)) { this.toast('Unlock: ' + PETS[id].source, 'tip'); return; } d.pet = id || null; p.save(); render(); }));
      this.app.menuView('chars', ch, d.cos);
    };
    s.querySelectorAll('.char').forEach((b) => (b.onclick = () => {
      if (this.charLocked(b.dataset.c)) { this.app.audio.play('nope', { vol: 0.5 }); this.toast(CHARACTERS[b.dataset.c].unlockText + '!', 'tip'); return; }
      ch = b.dataset.c; d.char = ch; d.cos.palette = 0; p.save();
      s.querySelectorAll('.char').forEach((x) => x.setAttribute('aria-pressed', x.dataset.c === ch));
      this.app.audio.play('click'); render();
    }));
    const nm = s.querySelector('#nm');
    nm.onchange = () => { if (!p.setName(nm.value)) { this.toast('Let\'s pick a different name', 'bad'); nm.value = d.name; } };
    s.querySelector('#dice').onclick = () => { nm.value = randomName(); p.setName(nm.value); };
    const done = () => { if (nm.value !== d.name) p.setName(nm.value); this.showTitle(); };
    s.querySelector('#back').onclick = done; s.querySelector('#done').onclick = done;
    render();
  }

  showSettings(back, inModal) {
    const st = this.app.settings;
    const html = `<header style="display:flex;align-items:center;gap:12px;margin-bottom:12px"><button class="ibtn" id="back" aria-label="Back">${icon('back')}</button><h2 style="flex:1">Settings</h2></header>
      <div class="settings-grid">
        <div>
          <div class="field"><label>Bot difficulty</label><div class="seg" id="blv">${[['auto', 'Auto'], ['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']].map(([k, n]) => `<button data-bl="${k}" aria-pressed="${(st.get('botLevel') || 'auto') === k}">${n}</button>`).join('')}</div><small style="color:var(--muted)">Auto starts gentle and adjusts to how you're doing.</small></div>
          <div class="field"><label>Graphics</label><div class="seg" id="q">${['auto', 'low', 'medium', 'high'].map((q) => `<button data-q="${q}" aria-pressed="${st.get('quality') === q}">${q[0].toUpperCase() + q.slice(1)}</button>`).join('')}</div><small style="color:var(--muted)">Lower settings run cooler on older phones. Some changes apply after reloading.</small></div>
          <div class="field"><label>Frame rate</label><div class="seg" id="fr">${[[true, '60 fps'], [false, '120 fps']].map(([k, n]) => `<button data-fr="${k ? 60 : 120}" aria-pressed="${!!st.get('batterySaver') === k}">${n}</button>`).join('')}</div><small style="color:var(--muted)">60 is the battery saver: cooler, and the battery lasts longer. 120 is smoothest on phones with a 120 Hz screen (most newer Android phones), but runs warmer.</small></div>
          <div class="field"><label>Camera distance</label><div class="seg" id="camd">${[['close', 'Close'], ['normal', 'Normal'], ['far', 'Far']].map(([k, n]) => `<button data-cd="${k}" aria-pressed="${!st.get('firstPerson') && camPreset(st.get('camDist')) === k}">${n}</button>`).join('')}</div><small style="color:var(--muted)" id="camd-note">${this.camNote()}</small></div>
          ${this.toggle('firstPerson', 'First-person camera')}
          ${this.slider('sensitivity', 'Look sensitivity', 0.3, 2.5, 0.05)}
          ${this.toggle('aimAssist', 'Lock-on aiming (snowballs aim at the target in the red brackets)')}
          ${this.toggle('autoCamera', 'Camera follows you and your target')}
          ${this.toggle('autoThrow', 'Auto-throw when aiming at someone')}
          ${this.toggle('invertY', 'Invert look up/down')}
          ${this.toggle('leftHanded', 'Swap thumbs (walk with the right thumb)')}
          ${this.isTouch ? this.toggle('easySwipes', 'Easy swipes: slow sideways swipes on the right pad roll too (good for small hands)') : ''}
          ${this.toggle('guide', 'Quest helper: a gold marker shows where to go, and a hint turns up if you\'re stuck')}
        </div>
        <div>
          ${this.slider('volMaster', 'Main volume', 0, 1, 0.05)}
          ${this.slider('volMusic', 'Music', 0, 1, 0.05)}
          ${this.slider('volSfx', 'Sound effects', 0, 1, 0.05)}
          ${this.toggle('reducedMotion', 'Reduce motion and camera shake')}
          ${this.toggle('colorblind', 'Colour-blind friendly team colours')}
          ${this.toggle('showFps', 'Show frame rate')}
          ${inModal && this.app.game ? '<div class="field"><button class="btn ghost small" id="spd">Speed check</button> <small id="spdt" style="color:var(--muted)">Five seconds: finds out what slows this device down.</small></div>' : ''}
          ${this.app.canFamily() ? `<div class="field" style="margin-top:12px"><label>Family code</label><div class="row" style="gap:10px;align-items:center">${picsHtml(this.app.familyCode(), true)}<button class="btn ghost small" id="newfam">New code</button></div><small style="color:var(--muted)">Family join your world with these pictures. A new code means old invites stop working.</small></div>` : ''}
          <div class="field" style="margin-top:12px"><label>Move my progress</label><div class="row" style="gap:10px"><button class="btn ghost small" id="svout">To another device</button><button class="btn ghost small" id="svin">Bring it in</button></div><small style="color:var(--muted)">Progress is saved on this device. New phone? Take it with you.</small></div>
          ${this.app.counts.home ? '<div class="field" style="margin-top:12px"><label>For grown-ups</label><button class="btn ghost small" id="gu">Privacy, and getting in touch</button></div>' : ''}
          <div class="field" style="margin-top:12px"><label>Controls</label><p style="margin:0 0 6px;font-size:14px;color:var(--muted)">Touch: the move pad (bottom left) drags to walk, taps to talk, double-taps for your power; hold your thumb still on it to crouch (keep holding and drag to sneak, let go to stand). The action pad (bottom right) taps to throw at the target in red brackets, holds to pack harder, swipes up to jump (again to flip), down to slide and sideways to roll; jump mid-slide for a long jump. Swipe anywhere else to turn the camera, or tap an enemy to lock on. Pinch with two fingers to move the camera in or out (all the way in is first person). Standing still in Adventure, swipe down hops on your sled. Tap the hammer to build: aim with the camera, tap the right side to place (hold to keep placing), jump and place to build up under yourself. Frozen? Tap fast to wiggle free.</p><p style="margin:0;font-size:14px;color:var(--muted)">Keyboard: WASD move · Mouse look · Click throw (hold to pack harder) · Space jump (twice to double jump) · Shift sprint · C crouch (hold; while running it slides) · Ctrl slide · Q ability · E interact · R reload or scoop snow · G sled · B build (aim + click to place, 1-5 pieces, X turns) · V first person · Ctrl + wheel (or trackpad pinch) camera distance · 1-5 equipment · Z cocoa · T emotes · Tab scores · M map · Esc menu. Controllers work too: click in the left stick to crouch.</p></div>
        </div>
      </div>`;
    let wrap;
    if (inModal) { wrap = this.modal(html); }
    else { wrap = this.screen(`<div class="sheet panel">${html}</div>`, 'center'); }
    wrap.querySelector('#back').onclick = () => { if (inModal) this.closeModal(); back && back(); };
    { const g = wrap.querySelector('#gu'); if (g) g.onclick = () => this.grownUps(); }
    wrap.querySelectorAll('[data-bl]').forEach((b) => (b.onclick = () => { st.set('botLevel', b.dataset.bl); wrap.querySelectorAll('[data-bl]').forEach((x) => x.setAttribute('aria-pressed', x.dataset.bl === b.dataset.bl)); }));
    const camSync = () => {
      const pre = st.get('firstPerson') ? '' : camPreset(st.get('camDist'));
      wrap.querySelectorAll('[data-cd]').forEach((x) => x.setAttribute('aria-pressed', x.dataset.cd === pre));
      const fpBox = wrap.querySelector('input[data-k=firstPerson]'); if (fpBox) fpBox.checked = !!st.get('firstPerson');
      wrap.querySelector('#camd-note').textContent = this.camNote();
    };
    wrap.querySelectorAll('[data-cd]').forEach((b) => (b.onclick = () => {
      // picking a distance means you want to see your character: leave first person
      st.set('camDist', CAM_DIST[b.dataset.cd]); st.set('firstPerson', false);
      const g = this.app.game; if (g) { g.setCamDist(CAM_DIST[b.dataset.cd], false); g.rig.fp = false; }
      camSync();
    }));
    const spd = wrap.querySelector('#spd');
    if (spd) spd.onclick = async () => {
      const t = wrap.querySelector('#spdt'); spd.disabled = true; t.textContent = 'Checking…'; const q = await this.app.speedCheck(); spd.disabled = false; if (!q) return; const n = (v) => v.toFixed(1);
      // (one line to photograph: it says what this device spends its time on)
      t.textContent = `Everything ${n(q.all)} ms at ${q.size.join('×')} (${q.draws} draws, ${q.tris}k). Tiny picture ${n(q.tiny)}, no shadows ${n(q.noShadows)}, plain finish ${n(q.plainFinish)}, no village ${n(q.noVillage)}, game code ${n(q.code)}. With savings (${q.level}) ${n(q.now)}. Under 16 is 60 fps. ${VERSION} · ${innerWidth}×${innerHeight} @${devicePixelRatio} · ${((navigator.userAgent.match(/(Version|Chrome|CriOS|Firefox)\/[\d.]+/) || [''])[0]).replace('Version/', 'Safari ')}`;
    };
    { const a = wrap.querySelector('#svout'), b = wrap.querySelector('#svin'); if (a) a.onclick = () => this.saveSheet(); if (b) b.onclick = () => this.loadSheet(); }
    const nf = wrap.querySelector('#newfam');
    if (nf) nf.onclick = () => { this.app.settings.set('familyCode', randomFamilyCode()); nf.previousElementSibling.outerHTML = picsHtml(this.app.familyCode(), true); this.toast('New family code: ' + codeWords(this.app.familyCode()), 'good'); };
    wrap.querySelectorAll('[data-fr]').forEach((b) => (b.onclick = () => { st.set('batterySaver', b.dataset.fr === '60'); wrap.querySelectorAll('[data-fr]').forEach((x) => x.setAttribute('aria-pressed', x.dataset.fr === b.dataset.fr)); }));
    wrap.querySelectorAll('[data-q]').forEach((b) => (b.onclick = () => { st.set('quality', b.dataset.q); wrap.querySelectorAll('[data-q]').forEach((x) => x.setAttribute('aria-pressed', x.dataset.q === b.dataset.q)); this.app.applyQuality(); }));
    wrap.querySelectorAll('input[data-k]').forEach((inp) => {
      inp.oninput = () => { const k = inp.dataset.k; st.set(k, inp.type === 'checkbox' ? inp.checked : +inp.value); if (k.startsWith('vol')) this.app.audio.applyVolumes(); if (k === 'firstPerson') { if (this.app.game) this.app.game.rig.fp = inp.checked; camSync(); } };
    });
  }
  camNote() {
    const st = this.app.settings;
    if (st.get('firstPerson')) return 'First person is on. Pick a distance to see your character again.';
    return (camPreset(st.get('camDist')) ? '' : 'Custom distance from pinching. ') + (this.isTouch ? 'In game, pinch with two fingers to fine-tune.' : 'In game, Ctrl + mouse wheel (or a trackpad pinch) fine-tunes it.');
  }
  slider(k, label, min, max, step) { const v = this.app.settings.get(k); return `<div class="field" style="margin:10px 0"><label for="s-${k}">${label}</label><input type="range" id="s-${k}" data-k="${k}" min="${min}" max="${max}" step="${step}" value="${v}"></div>`; }
  toggle(k, label) { return `<label class="toggle"><span>${label}</span><input type="checkbox" data-k="${k}" ${this.app.settings.get(k) ? 'checked' : ''}></label>`; }

  // ---------------- HUD ----------------
  showHud(game) {
    this.clearScreens();
    this.hideHud();
    const touch = this.isTouch;
    const hud = el(`<div id="hud">
      <div class="frost" id="frost"></div><div class="hurt" id="hurt"></div>
      <div class="hud-tl">
        <div class="warmth"><div class="lbl"><span>${icon('snowflake', 'style="width:14px;height:14px;vertical-align:-2px"')} Warmth</span><span id="wnum">100</span></div><div class="wbar" id="wbar"><i id="wfill" style="width:100%"></i></div><div class="sbar full" id="sbar" title="Stamina: dodging and blocking use it, it comes back by itself"><i id="sfill" style="width:100%"></i></div>
          <div class="xpline" style="margin-top:6px"><span id="lvl">Lv 1</span><i><b id="xpb"></b></i><span id="coins"></span></div></div>
        <div class="quest hidden" id="quest"></div>
      </div>
      <div class="hud-tc"><div class="scorebox hidden" id="score"></div><div class="callout" id="callout"></div><div class="kfeed" id="kfeed"></div><div class="zonechip" id="zone"></div><div class="evcard hidden" id="evcard"></div><div class="cpanel hidden" id="cpanel"></div><div class="bossbar hidden" id="bossbar"><b></b><div class="bb"><i></i><u style="left:66%"></u><u style="left:33%"></u></div><small></small></div><div class="racebar hidden" id="racebar"><b></b><div class="rb"></div><span></span></div></div>
      <div class="hud-tr">
        <div class="topbtns"><button class="ibtn" id="h-emote" aria-label="Emotes and messages">${icon('emote')}</button><button class="ibtn" id="h-bag" aria-label="Inventory">${icon('bag')}</button><button class="ibtn" id="h-board" aria-label="Scores">${icon('trophy')}</button><button class="ibtn" id="h-menu" aria-label="Menu">${icon('menu')}</button></div>
        <div class="minimap" id="mm"><canvas width="220" height="220"></canvas></div>
        <div class="feed" id="feed"></div>
      </div>
      <div class="crosshair" id="xh"><svg viewBox="-23 -23 46 46"><circle class="ring" r="16" fill="none" stroke="rgba(255,255,255,.35)" stroke-width="3"/><circle class="chg" r="16" fill="none" stroke="#fff" stroke-width="3.5" stroke-dasharray="0 101" transform="rotate(-90)"/><circle class="dot" r="3" fill="#fff"/></svg></div>
      <div class="hitmark" id="hm"></div>
      <div class="lock" id="lock"><i></i><i></i><i></i><i></i></div>
      <div class="splats" id="splats"></div>
      <div class="pop" id="pop"></div>
      <div class="powchips" id="powchips"></div>
      <div class="ammo" id="ammo"></div>
      <div class="hotbar" id="hotbar"></div>
      <button class="prompt hidden" id="prompt"></button>
      <div class="wtag" id="wtag" role="status"></div>
      <div class="frozenmsg hidden" id="frz"></div>
      <button class="ibtn t-menu" id="t-menu" aria-label="Menu">${icon('menu')}</button>
      <div class="t-gear"><button class="t-chip" id="t-weap" aria-label="Change snowball launcher"><span id="t-wi"></span><b id="t-wn"></b></button><span class="t-abil" id="t-abil"><span id="t-ai"></span><i id="t-acd"></i></span><button class="t-chip t-buildbtn" id="t-bld" aria-label="Build">${icon('hammer')}</button></div>
    </div>`);
    this.root.appendChild(hud);
    this.hud = hud;
    // new players start Adventure with fewer buttons: building turns up after Snowball School (battles always have it)
    document.body.classList.toggle('newbie', !this.app.profile.data.tips.school && !game.mode.teams);
    const $ = (id) => hud.querySelector('#' + id);
    this.qchip = touch ? new QuestChip(this, game, hud.querySelector('.warmth')) : null;
    this.h = { lock: $('lock'), splats: $('splats'), pop: $('pop'), pows: $('powchips'), frost: $('frost'), hurt: $('hurt'), wnum: $('wnum'), wbar: $('wbar'), wfill: $('wfill'), lvl: $('lvl'), xpb: $('xpb'), coins: $('coins'), quest: $('quest'), score: $('score'), callout: $('callout'), kfeed: $('kfeed'), zone: $('zone'), mm: $('mm').querySelector('canvas'), feed: $('feed'), xh: $('xh'), chg: $('xh').querySelector('.chg'), hm: $('hm'), ammo: $('ammo'), hotbar: $('hotbar'), prompt: $('prompt'), frz: $('frz'), sbar: $('sbar'), sfill: $('sfill'), evcard: $('evcard') };
    this.h.cpanel = $('cpanel');
    { const bb = $('bossbar'); this.h.boss = bb; this.h.bossName = bb.querySelector('b'); this.h.bossFill = bb.querySelector('.bb i'); this.h.bossLine = bb.querySelector('small'); }
    this.last = {}; // values last written to the page (update() writes only changes)
    $('h-menu').onclick = () => this.togglePause(game);
    $('h-board').onclick = () => this.toggleBoard(game);
    $('h-emote').onclick = () => this.toggleChat(game);
    $('h-bag').onclick = () => this.toggleInventory(game);
    $('mm').onclick = () => this.toggleMap(game);
    press(this.h.prompt, () => game.prompt && game.prompt.act());
    if (touch) {
      Object.assign(this.h, { wn: $('t-wn'), wi: $('t-wi'), abil: $('t-abil'), ai: $('t-ai'), acd: $('t-acd') });
      press($('t-menu'), () => this.toggleTouchMenu(game));
      // the launcher button: a tap is the next one (and says which), a hold opens the whole lot in the Backpack
      press($('t-weap'), () => { const ws = game.me.weapons || ['snowball'], w = ws[(ws.indexOf(game.me.weapon) + 1) % ws.length]; game.equip(w); this.updateTouchHud(game, LAUNCHERS[w]); this.weaponTag(game, w); }, () => this.toggleInventory(game, 'gear'));
      hud.querySelector('.warmth').onclick = () => { if ((game.me.cons?.cocoa | 0) > 0) game.useItem('cocoa'); else this.toast('Stand by a campfire to warm up', 'tip'); };
      press($('t-bld'), () => game.toggleBuild());
      this.zoneShowT = 0;
    }
    this.mapImg = this.isTouch ? null : this.makeMapImage(660);
    // phones have no minimap: prepare the map's relief while idle so opening the map is instant
    if (this.isTouch) (window.requestIdleCallback || ((f) => setTimeout(f, 3000)))(() => bakeRelief(), { timeout: 8000 });
    if (touch) { this.touch = setupTouch(this, game); this.sideOn(); }
    this.fpsT = 0; // the frame-rate pill (Settings → Show frame rate) is added and removed live in the HUD update
    this.hotbarKey = '';
    this.lastZone = null;
  }
  hideHud() {
    document.body.classList.remove('has-ev', 'building', 'has-q'); this.bldOn = undefined; this.sideOff();
    if (this.hud) this.hud.remove(); this.hud = null;
    if (this.touch) { this.touch.remove(); this.touch = null; }
    if (this.fpsEl) { this.fpsEl.remove(); this.fpsEl = null; }
    if (this.coach) { this.coach.remove(); this.coach = null; }
    this.closeModal(); this.closeDialog();
    for (const t of this.tags.values()) t.el.remove(); this.tags.clear();
    this.tagsEl.innerHTML = ''; this.floats = []; this.bubbles = [];
  }

  onWelcome(game, m) {
    if (!this.hud) this.showHud(game);
    this.hideTransition();
    this.quests(game);
    const M = game.mode;
    if (M.teams) this.banner(M.name, 'You are on ' + TEAMS[game.me.team].name + '! ' + (M.objective === 'present' ? 'Grab their present, bring it home.' : M.objective === 'freezeAll' ? 'Freeze the whole other team.' : `First team to freeze the other ${M.scoreLimit} times wins. Thaw your friends!`));
    else if (game.connInfo.back) this.banner('Back in the snow', 'Step on a circle for another battle');
    else this.banner('Welcome to Snowball Kingdom', game.connInfo.joined ? 'You joined your family\'s world' : 'Explore, find treasure, and say hi to the villagers');
    const tips = this.app.profile.data.tips;
    // first time in Adventure: Snowball School (hands-on); first time in a battle: the gesture cheat sheet
    if (!M.teams && !tips.school) { tips.gestures = 1; tips.controls = 1; this.app.profile.save(); setTimeout(() => this.startSchool(game), 1800); }
    else if (this.isTouch) { if (!tips.gestures) { tips.gestures = 1; this.app.profile.save(); setTimeout(() => this.gestureCoach(), 600); } }
    else if (!tips.controls) { tips.controls = 1; this.app.profile.save(); setTimeout(() => this.toast('WASD to move, mouse to look, hold click to pack a snowball and release to throw, hold C to crouch', 'tip'), 3500); }
    this.connection({ state: 'open' });
  }
  playerAdded(p) {
    if (p.isMe) return;
    const t = el(`<div class="tag ${p.info.bot && !p.info.imp ? 'bot' : ''} ${p.info.chief ? 'chief' : ''} t-${p.team}"><span class="nm"></span><span class="wb"><b></b></span></div>`);
    // bots carry a BOT badge, so their tag drops the "Bot " prefix from the name
    t.querySelector('.nm').textContent = p.info.chief ? 'Imp Chief' : p.info.imp ? p.info.name || 'Snow Imp' : p.info.bot ? p.info.name.replace(/^Bot\s+/, '') : p.info.name;
    const ttl = p.info.cos && COSMETICS[p.info.cos.title];
    if (ttl) { const e = el('<small class="ttl"></small>'); e.textContent = ttl.name; t.insertBefore(e, t.querySelector('.wb')); }
    const col = p.team === 'peppermint' ? '#ffb3c1' : p.team === 'frost' ? '#a8d8ff' : p.info.imp ? '#c8f0ff' : '#ffffff';
    t.style.color = col;
    this.tagsEl.appendChild(t);
    this.tags.set(p.id, { el: t, p, wb: t.querySelector('.wb b') });
  }
  playerRemoved(p) { const t = this.tags.get(p.id); if (t) { t.el.remove(); this.tags.delete(p.id); } }

  update(game, dt) {
    if (!this.hud || !game.me) return;
    const me = game.me, h = this.h;
    this.hudT -= dt;
    this.castlePanel(game);
    // fast: crosshair & overlays
    const ch = me.charge || 0;
    const set = (k, v, f) => { if (this.last[k] !== v) { this.last[k] = v; f(v); } }; // write only what changed
    set('chg', (ch * 100.5).toFixed(1), (v) => h.chg.setAttribute('stroke-dasharray', v + ' 101'));
    h.xh.classList.toggle('enemy', !!game.aimTarget);
    h.xh.classList.toggle('counter', (game.counterUntil || 0) > game.now);
    if (this.bldOn !== !!me.building) { this.bldOn = !!me.building; h.xh.classList.toggle('build', this.bldOn); this.hud.classList.toggle('building', this.bldOn); document.body.classList.toggle('building', this.bldOn); }
    this.updateLock(game);
    // active power-ups
    const E = me.eff || {}, act = [];
    if (E.triple > 0) act.push(['#5cc8ff', 'Triple', Math.ceil(E.triple) + 's']);
    if (E.giant > 0) act.push(['#ffffff', 'Giant', '×' + E.giant]);
    if (E.speed > 0) act.push(['#7be07b', 'Zoom', Math.ceil(E.speed) + 's']);
    if (E.shield > 0) act.push(['#ffb3d9', 'Shield', Math.ceil(E.shield) + 's']);
    if (E.frenzy > 0) act.push(['#ffcc4d', 'Frenzy', Math.ceil(E.frenzy) + 's']);
    const pk = act.map((a) => a.join()).join('|');
    if (h.pows.dataset.k !== pk) { h.pows.dataset.k = pk; h.pows.innerHTML = act.map(([c, n, t]) => `<span style="--pc:${c}"><b>${n}</b>${t}</span>`).join(''); }
    const wr = me.warmth / me.max;
    // stamina: a thin bar under warmth, faded out when full
    const sr = Math.max(0, Math.min(1, (me.stamina ?? 100) / 100));
    set('sfill', (sr * 100).toFixed(1), (v) => { h.sfill.style.width = v + '%'; });
    if (h.sbar.classList.contains('full') !== sr > 0.995) h.sbar.classList.toggle('full', sr > 0.995);
    if (h.sbar.classList.contains('low') !== sr < 0.26) h.sbar.classList.toggle('low', sr < 0.26);
    if (h.sbar.classList.contains('blk') !== !!me.blocking) h.sbar.classList.toggle('blk', !!me.blocking);
    set('frost', me.frozen ? '0.95' : Math.max(0, (0.45 - wr) * 2).toFixed(2), (v) => { h.frost.style.opacity = v; });
    this.updateTags(game);
    if (this.hudT > 0) return;
    this.hudT = 0.1;
    put(h.wnum, Math.max(0, Math.round(me.warmth)));
    h.wfill.style.width = Math.max(0, wr * 100).toFixed(1) + '%';
    h.wbar.classList.toggle('cold', wr < 0.3);
    const lv = this.app.profile.levelInfo();
    put(h.lvl, 'Lv ' + lv.level); h.xpb.style.width = Math.round((lv.into / lv.need) * 100) + '%';
    put(h.coins, (me.coins ?? this.app.profile.data.coins) + ' coins');
    // mode box
    const M = game.mode;
    if (this.hud.classList.contains('teams') !== !!M.teams) this.hud.classList.toggle('teams', !!M.teams);
    if (M.teams) {
      h.score.classList.remove('hidden');
      if (!this.scoreBar || this.scoreBar.root !== h.score) this.scoreBar = new ScoreBar(h.score);
      this.scoreBar.update(game);
      // clock callouts
      const tl = Math.max(0, game.timeLeft | 0), was = this.lastTl ?? tl;
      if (game.state === 'playing' && !game.overtime) {
        if (was > 60 && tl <= 60) this.callout('1 minute left!', 'even');
        if (tl <= 10 && tl < was && tl > 0) this.app.audio.play('click', { vol: 0.5 });
      }
      this.lastTl = tl;
    } else h.score.classList.add('hidden');
    // inside a walk-in building, that building is the place you're in (and a discovery of its own)
    const indoor = game.interiorAt ? game.interiorAt(me.m.x, me.m.z, me.m.y) : null;
    const cave = inCave(me.m.y) && hallAt(me.m.x, me.m.z), dv = me.m.y > POCKET_MIN_Y && !cave ? delveAt(me.m.x, me.m.y, me.m.z) : null;
    const zone = indoor ? { id: indoor.id, name: indoor.name, sub: indoor.sub } : cave ? { id: 'hall_' + cave.id, name: cave.name, quiet: true } : dv ? { id: 'dlv_' + dv.D.id + '_' + dv.room.id, name: dv.room.name || dv.D.name, quiet: true } : me.m.y > POCKET_MIN_Y ? this.lastZoneObj || null : me.m.x > 119 && behindFalls(me.m.x, me.m.y, me.m.z) ? { id: 'behindfalls', name: 'Behind the Falls', quiet: true } : game.world.T.zoneAt(me.m.x, me.m.z, me.m.y);
    if (zone) this.lastZoneObj = zone;
    const zname = zone ? zone.name : 'The Wilds';
    put(h.zone, (M.teams ? M.name : zname) + ' · ' + ((game.delve && game.delve.clock()) || timeLabel(game.env.phase || 0.5)) + (game.code && game.transport.kind !== 'local' ? (isFamilyCode(game.code) ? ' · ' + codePics(game.code).map((q) => q.emoji).join('') : M.teams ? '' : ' · Room ' + game.code) : ''));
    if (this.qchip) this.qchip.update();
    if (this.isTouch) { this.zoneShowT -= 0.1; h.zone.classList.toggle('show', this.zoneShowT > 0); }
    if (zone && zone.id !== this.lastZone && !M.teams && !(game.sky && game.aloft) && !(game.whoosh && game.whoosh.on) && !(game.ski && game.ski.on) && !me.m.glide) { // (flying over somewhere isn't visiting it)
      this.lastZone = zone.id; this.zoneShowT = 3.5;
      const disc = this.app.profile.data.discovered;
      if (!zone.quiet && !disc.includes(zone.id)) { disc.push(zone.id); this.app.profile.applyReward({ xp: 50 }); this.banner(zone.name, (zone.sub ? zone.sub + ' · ' : '') + 'New place discovered! +50 XP'); this.app.audio.play('discover'); }
    }
    // ammo + hotbar
    const W = LAUNCHERS[me.weapon] || LAUNCHERS.snowball;
    if (me.building) this.buildSay(game);
    else { const lbl = `<span class="rar-${W.rarity}">${W.name}</span> · ${me.eff.frenzy > 0 ? 'FRENZY!' : me.reloadT > 0 ? 'Scooping snow...' : (me.ammo[me.weapon] | 0) + '/' + W.clip}`; if (h.ammo.dataset.l !== lbl) { h.ammo.dataset.l = lbl; h.ammo.innerHTML = lbl; } }
    this.renderHotbar(game);
    if (this.isTouch) this.updateTouchHud(game, W);
    // prompt
    if (game.prompt && !me.building && !this.dlgEl && !this.modalEl) { h.prompt.classList.remove('hidden'); const pr = game.prompt, lbl = pr.note ? `<span class="tap">${icon(pr.icon)}</span>${esc(pr.label)}` : this.isTouch ? `<span class="tap">${icon(pr.icon || 'talk')}</span>${esc(pr.label)}` : `<kbd>E</kbd>${esc(pr.label)}`; if (h.prompt.dataset.l !== lbl) { h.prompt.dataset.l = lbl; h.prompt.innerHTML = lbl; h.prompt.classList.toggle('note', !!pr.note); this.promptR = null; } }
    else h.prompt.classList.add('hidden');
    if (this.touch) this.touch.update(game);
    if (me.frozen) {
      // mirrors Room.unfreezeIn: each wiggle shaves 0.3 s, down to 45% of the wait
      const base = respawnDelay(game.mode, game.scores, me.team);
      const need = base ? Math.max(base * 0.45, base - (me.wiggles || 0) * 0.3) : 0;
      const el2 = (performance.now() - (this.frozenAt || 0)) / 1000, pct = need ? Math.min(1, el2 / need) : 0;
      const who = game.mode.teams ? 'a teammate' : 'a friend';
      const tap = this.isTouch ? 'Tap tap tap' : 'Press any key';
      const tv = me.thawV || 0;
      const html = tv > 0.02
        ? `Thawing!<small>A friend is warming you up. Hang on!</small><span class="wbar2 warm"><b style="width:${(tv * 100).toFixed(0)}%"></b></span>`
        : `Frozen solid!<small>${tap} to wiggle free · or wait for ${who}</small><span class="wbar2"><b style="width:${(pct * 100).toFixed(0)}%"></b></span>`;
      if (h.frz.dataset.h !== html) { h.frz.dataset.h = html; h.frz.innerHTML = html; }
      h.frz.classList.toggle('thawing', tv > 0.02);
    }
    this.mapT -= 0.1;
    if (this.mapT <= 0 && this.mapImg) { this.mapT = 0.2; this.drawMinimap(game); }
    if (this.coach) this.coach.fitHud();
    // frame rate: follows the setting live (it can be switched on mid-match), sits under the warmth bar where
    // no thumb covers it, and refreshes four times a second so the numbers can be read
    const wantFps = !!this.app.settings.get('showFps');
    if (wantFps && !this.fpsEl) { const tl = document.querySelector('#hud .hud-tl'); if (tl) { this.fpsEl = el('<div class="fps" id="fps"></div>'); tl.appendChild(this.fpsEl); tl.classList.add('fpson'); this.fpsT = 0; } }
    else if (!wantFps && this.fpsEl) { this.fpsEl.parentNode.classList.remove('fpson'); this.fpsEl.remove(); this.fpsEl = null; }
    if (this.fpsEl && performance.now() - (this.fpsT || 0) > 250) {
      this.fpsT = performance.now();
      // the real frame rate (it can show below 20), the picture size, CPU time per frame and any automatic savings:
      // a screenshot of this line says where a slow device is struggling
      const app = this.app, r = game.r, gov = app.governor, sv = gov ? gov.label() : '';
      this.fpsEl.textContent = app.fps.toFixed(0) + ' fps' + (app.settings.get('batterySaver') ? ' (60 max)' : '') + ' · ' + (r.sceneW === r.canvas.width ? '' : r.sceneW + '×' + r.sceneH + ' → ') + r.canvas.width + '×' + r.canvas.height + ' · cpu ' + (app.cpuMs || 0).toFixed(1) + ' ms · ' + r.stats.calls + ' draws · ' + Math.round(r.stats.tris / 1000) + 'k tris' + (game.ping ? ' · ' + Math.round(game.ping) + ' ms ping' : '') + (sv ? ' · auto: ' + sv : '') + ' · ' + app.quality;
    }
  }

  // which launcher you've just switched to: its picture, its name, what it's good at and where it is in the bag. It
  // floats over the launcher button for a couple of seconds
  weaponTag(game, w) {
    const e = this.hud && this.hud.querySelector('#wtag'), W = LAUNCHERS[w], ws = game.me.weapons || []; if (!e || !W) return;
    e.style.setProperty('--rar', RARITIES[W.rarity].color);
    e.innerHTML = `<span class="ic">${icon(w)}</span><div><b>${esc(W.name)}</b><small>${esc(LAUNCHER_TIPS[w] || '')}</small></div>${ws.length > 1 ? `<i>${ws.indexOf(w) + 1}/${ws.length}</i>` : ''}`;
    e.classList.remove('on'); void e.offsetWidth; e.classList.add('on'); this.hud.classList.add('wt'); clearTimeout(this.wtagT); this.wtagT = setTimeout(() => { e.classList.remove('on'); this.hud && this.hud.classList.remove('wt'); }, 2300);
    const t = this.app.profile.data.tips; if (ws.length > 2 && !t.weapHold && (this.wtaps = (this.wtaps || 0) + 1) > 2) this.toast('Hold the launcher button to see them all', 'tip', 'weapHold');
  }
  updateTouchHud(game, W) {
    const me = game.me, h = this.h;
    const wkey = me.weapon + (me.weapons || []).length;
    if (h.wi.dataset.k !== wkey) { h.wi.dataset.k = wkey; h.wi.innerHTML = icon(me.weapon); h.wi.parentElement.classList.toggle('multi', (me.weapons || []).length > 1); h.wi.parentElement.style.setProperty('--rar', RARITIES[W.rarity].color); }
    put(h.wn, me.eff.frenzy > 0 ? '∞' : me.reloadT > 0 ? '…' : String(me.ammo[me.weapon] | 0));
    const ab = ABILITIES[CHARACTERS[me.info.char].ability];
    if (h.ai.dataset.k !== ab.id) { h.ai.dataset.k = ab.id; h.ai.innerHTML = icon(ab.id); }
    const frac = me.abilityMax ? Math.min(1, Math.max(0, me.abilityCd / me.abilityMax)) : 0;
    h.acd.style.height = (frac * 100).toFixed(0) + '%';
    h.abil.classList.toggle('ready', frac <= 0);
    this.hud.classList.toggle('delve', me.m.y > 900); // (no building in a delve: its button goes)
  }

  // the line over the build bar: what your tap would do, or why it can't go there (it shakes when a tap is refused)
  buildHint(text, flash) { if (flash && text) { this.bsay = { text, t: performance.now() + 1700 }; const e = this.h && this.h.hotbar.querySelector('.bb-say'); if (e) { e.classList.remove('shake'); void e.offsetWidth; e.classList.add('shake'); } } }
  buildSay(game) {
    const e = this.h.hotbar.querySelector('.bb-say'); if (!e) return; const b = game.me.building, P = b.plan, touch = this.isTouch, tap = touch ? 'Tap' : 'Click', now = performance.now();
    let t = '', bad = false; if (this.bsay && now < this.bsay.t) { t = this.bsay.text; bad = true; } else if (b.cheer && now < b.cheer[1]) t = b.cheer[0]; else if (!P && game.now < (b.restT || 0)) t = 'Up it goes!'; else if (b.why && !b.ok) { t = b.why; bad = true; }
    else if (b.piece === 'steps') t = P && P.to ? `${tap} to build steps up there!` : P && P.on ? `${tap} again to carry on up!` : P ? `Face something tall, or ${tap.toLowerCase()} for steps right here` : 'Look at somewhere high up';
    else if (b.piece === 'bridge') t = P && P.to ? `${tap} to build across!` : P ? `${tap}${P.on ? ' again to carry on out!' : ' to go out that way'}` : 'Look across a gap'; else if (b.piece === 'bouncer') t = `${tap}, then jump on it. Boing!`; else if (b.piece === 'fort') t = `${tap} for a fort all round you`;
    else if (b.piece === 'snowman') t = `${tap} to build a snowman`; else t = b.last && b.last.by && b.last.by.piece ? `Clicks on here! ${tap}` : touch ? 'Aim, then tap. Hold for more' : 'Click to place, hold for more, X turns';
    if (e.textContent !== t) e.textContent = t; e.classList.toggle('bad', bad);
    if (game.mode.teams) { const n = this.h.hotbar.querySelector('.bb-snow'), v = Math.max(0, me_snow(game.me)) + ''; if (n && n.lastChild.textContent !== v) n.lastChild.textContent = v; }
  }
  // The build bar (v0.38): six whole things to build, big enough for a thumb, and a line that says what will happen
  buildBar(game) {
    const b = game.me.building, PI = { steps: 'bSteps', bridge: 'bBridge', bouncer: 'bBouncer', fort: 'bFort', snowman: 'pSnowman', blocks: 'pBlock', block: 'pBlock', wall: 'pWall', ramp: 'pRamp', floor: 'pFloor' }, name = (k) => (k === 'blocks' ? 'Blocks' : k === 'fort' ? FORT.short : BUILD_PIECES[k].short);
    const war = game.mode.teams, list = war ? BATTLE_MENU : b.blocks ? BLOCK_MENU : BUILD_MENU, back = b.blocks && !war, key = 'build' + JSON.stringify([b.piece, b.blocks]); if (key === this.hotbarKey) return; this.hotbarKey = key;
    const tile = (k, i) => `<button class="bbt bt-${k} ${b.piece === k ? 'sel' : ''}" data-b="${k}" aria-pressed="${b.piece === k}" aria-label="${name(k)}"><i>${icon(PI[k])}</i><span>${name(k)}</span><kbd>${i + 1 + (back ? 1 : 0)}</kbd></button>`;
    this.h.hotbar.innerHTML = `<div class="bbar"><div class="bb-top">${game.mode.teams ? `<b class="bb-snow">${icon('snowflake')}<u></u></b>` : ''}<span class="bb-say" role="status"></span>${b.blocks || war ? `<button class="bb-x" data-b="turn">${icon('turn')}Turn</button>` : ''}<button class="bb-x" data-b="undo">${icon('undo')}Undo</button><button class="bb-x go" data-b="done">${icon('check')}Done</button></div>
      <div class="bb-row">${back ? `<button class="bbt bt-back" data-b="back" aria-label="Back"><i>${icon('back')}</i><span>Back</span><kbd>1</kbd></button>` : ''}${list.map(tile).join('')}</div></div>`;
    this.h.hotbar.querySelectorAll('[data-b]').forEach((e) => press(e, () => { const k = e.dataset.b; if (k === 'done') game.toggleBuild(); else if (k === 'undo') game.undoBuild(); else if (k === 'turn') game.turnPiece(); else game.pickBuild(k); }));
    this.buildSay(game);
  }

  // One menu for everything that isn't moment-to-moment play (touch).
  toggleTouchMenu(game) {
    if (this.modalEl && this.modalEl.dataset.k === 'tmenu') { this.closeModal(); return; }
    const online = game.transport.kind !== 'local';
    const run = game.ski && game.ski.run, tiles = [
      ...(run ? [['undo', 'Start again', () => game.ski.go(run.id)], ['slope', 'Another slope', () => { this.closeModal(); this.slopeSheet(game); }], ['back', 'Stop here', () => game.ski.leave()]] : []),
      ...(game.hockey && game.hockey.on ? [['hockey', 'Leave the hockey', () => game.hockey.leave()]] : []),
      ['bag', 'Backpack', () => this.toggleInventory(game)],
      ['emote', 'Wave & cheer', () => this.toggleChat(game)],
      ['map', 'Map', () => this.toggleMap(game)],
      ...(game.mode.teams ? [] : [['compass', 'Go to', () => this.goSheet(game)]]),
      ...(this.app.canFamily() || this.familyCode(game) ? [['people', 'Family', () => this.familySheet(game)]] : []),
      ['trophy', 'Scores', () => this.toggleBoard(game)],
      ['star', 'Quests', () => this.questSheet(game)],
      ['crown', 'Trophies', () => this.trophiesModal()],
      ['hammer', game.me && game.me.building ? 'Stop building' : 'Build', () => { this.closeModal(); game.toggleBuild(); }],
      ['sled', game.me && game.me.m.sled ? 'Hop off sled' : 'Sled', () => { this.closeModal(); game.toggleSled(); }],
      ['user', game.rig.fp ? 'Third person' : 'First person', () => { this.closeModal(); game.setFirstPerson(!game.rig.fp); }],
      ['gear', 'Settings', () => this.showSettings(() => {}, true)],
      ['snowflake', 'How to play', () => this.helpChooser(game)],
    ];
    const fam = this.familyCode(game);
    const now = game.mode.id === 'freeRoam' ? this.nowDo(game) : null;
    const m = this.modal(`<div class="tmenu-h"><h2>Menu</h2>${fam ? `<span class="code">${picsHtml(fam, true)}</span>` : ''}<button class="ibtn fs-btn" id="tm-fs"></button><button class="ibtn" id="tm-x" aria-label="Close">${icon('close')}</button></div>
      ${now ? `<button class="tm-now" id="tm-now">${icon('compass')}<span><small>What to do now</small><b>${esc(now.line)}</b></span><i>How?</i></button>` : ''}
      <div class="tiles${tiles.length > 12 ? ' many' : ''}">${tiles.map(([ic, l], i) => `<button class="tile" data-i="${i}"><i class="tb tb-${ic}">${icon(ic)}</i><span>${l}</span></button>`).join('')}</div>
      <button class="btn small ghost" id="tm-quit" style="margin-top:12px;width:100%">Leave game</button>`);
    m.dataset.k = 'tmenu'; m.classList.add('tmenu');
    m.querySelector('#tm-x').onclick = () => this.closeModal(); if (now) m.querySelector('#tm-now').onclick = () => this.questSheet(game);
    this.fsButton(m.querySelector('#tm-fs'));
    m.querySelectorAll('.tile').forEach((b) => (b.onclick = () => tiles[+b.dataset.i][2]()));
    m.querySelector('#tm-quit').onclick = () => { this.closeModal(); this.app.leaveGame(); };
  }
  questSheet(game) {
    const act = Object.entries(game.quests || {}).filter(([id, st]) => QUESTS[id] && !st.done);
    const done = Object.entries(game.quests || {}).filter(([id, st]) => QUESTS[id] && st.done).length;
    const now = game.mode.id === 'freeRoam' ? this.nowDo(game) : null;
    const rows = act.map(([id, st]) => {
      const Q = QUESTS[id], step = Q.steps[st.step];
      const prog = step && step.count ? ` (${Math.min(st.n, step.count)}/${step.count})` : step && step.type === 'deliver' ? ` (${(st.got || []).length}/${step.npcs.length})` : '';
      const on = this.app.profile.data.track === id;
      // (how to do it, under each one; the one you're on now has its own card at the top)
      const how = now && now.qid === id ? '' : stepHints(id, st, game).slice(0, 2).map((h) => `<li>${esc(say(h, this.isTouch))}</li>`).join('');
      return `<div class="qrow qfol"><div><b>${esc(Q.name)}</b><span>${esc(step ? step.text : '')}${prog}</span>${how ? `<ul class="qhow">${how}</ul>` : ''}</div><button class="btn small ${on ? 'gold' : 'ghost'}" data-tr="${id}" aria-pressed="${on}">${icon(on ? 'check' : 'compass')}${on ? 'Following' : 'Follow'}</button></div>${step && step.type === 'deer' ? this.herdRow() : ''}`;
    }).join('');
    const b = this.app.profile.data.bounty;
    const brows = b && b.ids ? b.ids.map((k) => { const B = BOUNTIES[k], n = Math.min(B.goal, (b.prog || {})[k] | 0), ok = (b.done || []).includes(k); return `<div class="qrow"><b>${esc(B.name)}${ok ? ' ✓' : ''}</b><span>${esc(B.desc)} (${n}/${B.goal}) · +${B.coins} coins</span></div>`; }).join('') : '';
    const m = this.modal(`<h2>Quests</h2>${now ? `<div class="qnow"><small>What to do now · ${esc(now.title)}</small><b>${esc(now.line)}</b>${now.how.length ? `<ul class="qhow">${now.how.map((h) => `<li>${esc(h)}</li>`).join('')}</ul>` : ''}</div>` : ''}${rows || '<p style="color:var(--muted)">No quests right now. Look for villagers with a <b style="color:var(--gold)">!</b> above their heads.</p>'}${done ? `<p style="color:var(--muted);font-size:13px">${done} finished</p>` : ''}${brows ? `<h3 style="margin:12px 0 6px">Today's bounties</h3>${brows}` : ''}${act.length && game.settings.get('guide') === false ? '<p style="color:var(--muted);font-size:13px">The quest helper is off (Settings).</p>' : ''}<button class="btn blue" id="ok" style="margin-top:10px">OK</button>`);
    m.dataset.k = 'quests'; m.querySelector('#ok').onclick = () => this.closeModal();
    // Follow: the gold marker on screen points to that quest's next step (tap again for "whichever is nearest")
    m.querySelectorAll('[data-deer]').forEach((b) => (b.onclick = () => { const d = deerById[b.dataset.deer]; this.app.audio.play('click'); m.querySelectorAll('[data-deer]').forEach((q) => q.classList.toggle('sel', q === b)); m.querySelector('#herd-hint').textContent = this.herdHint(d); }));
    m.querySelectorAll('[data-tr]').forEach((b) => (b.onclick = () => {
      const id = b.dataset.tr, on = this.app.profile.data.track === id;
      if (game.guide) game.guide.track(on ? null : id);
      this.app.audio.play('click'); this.quests(game); this.questSheet(game);
    }));
  }

  // Santa's reindeer in the quest list: who's home, and (tap a name) a clue about the ones still out there
  herdHint(d) { return (this.app.profile.data.collected || []).includes(deerKey(d.id)) ? `${d.name} is home! "${d.tip}"` : `${d.name}: ${d.hint}`; }
  herdRow() {
    const col = new Set(this.app.profile.data.collected || []), left = DEER.filter((d) => !col.has(deerKey(d.id))), at = left[0] || DEER[0];
    return `<div class="herd-row">${DEER.map((d) => { const ok = col.has(deerKey(d.id)); return `<button class="herd-c ${ok ? 'ok' : ''} ${d === at ? 'sel' : ''}" data-deer="${d.id}">${ok ? icon('check') : ''}${d.name}</button>`; }).join('')}<p id="herd-hint">${esc(this.herdHint(at))}</p></div>`;
  }

  // Snowball School (client/js/ui/tutorial.js): Adventure only, so nobody is pelting you while you learn
  startSchool(game) {
    if (!game || this.app.game !== game || !game.me) return;
    if (game.mode.teams) { this.toast('Snowball School runs in Adventure. Start Adventure to practise the moves.', 'tip'); return; }
    if (game.coach) game.coach.remove();
    if (this.coachEl) { this.coachEl.remove(); this.coachEl = null; this.app.input.uiOpen = !!(this.modalEl || this.dlgEl); }
    this.coach = game.coach = new Coach(this, game);
  }
  // How to play: practise the moves, or the cheat sheet (touch) / full guide
  helpChooser(game) {
    const m = this.modal(`<h2>How to play</h2>
      <div style="display:grid;gap:10px;margin-top:8px">
        <button class="btn blue" id="hp-school">${icon('snowflake')}Snowball School: practise the moves</button>
        ${this.isTouch ? `<button class="btn ghost" id="hp-sheet">${icon('star')}Gesture cheat sheet</button>` : ''}
        <button class="btn ghost" id="hp-guide">${icon('compass')}Everything else (warmth, launchers, building...)</button>
      </div>
      ${game.mode.teams ? '<p style="margin:10px 0 0;font-size:14px;color:var(--muted)">Snowball School runs in Adventure.</p>' : ''}`);
    m.querySelector('#hp-school').onclick = () => { this.closeModal(); this.startSchool(game); };
    const sh = m.querySelector('#hp-sheet'); if (sh) sh.onclick = () => { this.closeModal(); this.gestureCoach(); };
    m.querySelector('#hp-guide').onclick = () => this.howTo();
  }
  // First-play overlay that teaches the two-thumb gestures.
  gestureCoach() {
    if (this.coachEl) this.coachEl.remove();
    const swap = !!this.app.settings.get('leftHanded');
    const L = `<div class="coach-side ${swap ? 'right' : 'left'}"><div class="coach-pad"></div><h3>Move pad</h3><ul><li><b>Drag</b> to move: push further to go faster</li><li><b>Tap</b> to talk or open things</li><li><b>Double-tap</b> for your special power</li><li><b>Hold still</b> to crouch (drag to sneak)</li></ul></div>`;
    const C = `<div class="coach-side mid"><div class="coach-ico">⟲</div><h3>Middle and top</h3><ul><li><b>Swipe</b> to turn the camera any way</li><li><b>Tap an enemy</b> to lock on to them</li></ul></div>`;
    const R = `<div class="coach-side ${swap ? 'left' : 'right'}"><div class="coach-pad act"></div><h3>Action pad</h3><ul><li><b>Tap</b> to throw at the <span style="color:#ff7a90">red brackets</span></li><li><b>Hold</b> to pack it harder, let go to throw</li><li><b>Swipe up</b> jump (again to flip)</li><li><b>Swipe down</b> slide · <b>sideways</b> roll</li><li><b>Swipe down and hold</b> to block</li></ul></div>`;
    const c = el(`<div class="coach">${swap ? R + C + L : L + C + R}<div class="coach-go">Frozen? Tap fast to wiggle free! · Tap anywhere to play</div></div>`);
    c.addEventListener('pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); c.remove(); this.coachEl = null; this.app.input.uiOpen = !!(this.modalEl || this.dlgEl); });
    document.body.appendChild(c);
    this.coachEl = c; this.app.input.uiOpen = true;
  }

  renderHotbar(game) {
    const me = game.me;
    let items;
    this.h.hotbar.classList.toggle('bb', !!me.building); if (me.building) return this.buildBar(game);
    items = (me.weapons || ['snowball']).slice(0, 5).map((w, i) => ({ k: w, label: LAUNCHERS[w].name, icon: w, n: me.weapon === w ? '' : '', sel: me.weapon === w, key: i + 1, rar: LAUNCHERS[w].rarity, act: () => game.equip(w) }));
    const cons = ['cocoa', 'candy', 'mallow'].map((c, i) => ({ k: c, icon: c, n: me.cons ? me.cons[c] | 0 : 0, cons: true, key: ['Z', '7', '8'][i], act: () => game.useItem(c) }));
    const key = JSON.stringify([items.map((i) => [i.k, i.sel, i.n, i.dim]), cons.map((c) => c.n), 0]);
    if (key === this.hotbarKey) return;
    this.hotbarKey = key;
    const hb = this.h.hotbar;
    hb.innerHTML = '';
    for (const it of [...items, ...cons]) {
      const b = el(`<button class="slot ${it.sel ? 'sel' : ''} ${it.cons ? 'cons' : ''} ${it.tool ? 'tool' : ''} ${it.done ? 'done' : ''} ${it.name ? 'piece' : ''}" aria-label="${esc(it.label || it.k)}">${icon(it.icon)}<span class="k">${it.key}</span>${it.n !== '' ? `<span class="n">${it.n}</span>` : ''}${it.name ? `<span class="pn">${it.name}</span>` : ''}${it.rar ? `<span class="rb" style="background:${RARITIES[it.rar].color}"></span>` : ''}</button>`);
      if (it.dim) b.classList.add('dim');
      if (it.cons && !it.n) b.style.opacity = 0.45;
      press(b, () => it.act());
      hb.appendChild(b);
    }
  }

  updateTags(game) {
    const cam = game.cam, w = innerWidth, hgt = innerHeight, out = [0, 0, 0];
    const me = game.me;
    // project, then place nearest first; a tag that would overlap one already placed is lifted
    // above it, and if there is still no room it is hidden (so names never pile on top of each other)
    const vis = [];
    for (const t of this.tags.values()) {
      const p = t.p;
      const d = Math.hypot(p.x - me.m.x, p.z - me.m.z);
      const scr = d < (p.info.chief ? 46 : p.info.imp ? 26 : this.isTouch ? 30 : 42) && p.view.root.visible && !game.mobs.sneaking(p) ? cam.project(p.x, p.y + p.view.height + 0.45, p.z, w, hgt, out) : null;
      if (scr) vis.push({ t, d, x: scr[0], y: scr[1] }); else if (t.vis !== false) { t.el.style.display = 'none'; t.vis = false; }
    }
    vis.sort((a, b) => a.d - b.d);
    const placed = [];
    for (const v of vis) {
      const t = v.t, p = t.p;
      if (t.vis !== true) { t.el.style.display = ''; t.vis = true; t.w = 0; }
      if (!t.w) { t.w = t.el.offsetWidth || 80; t.h = t.el.offsetHeight || 22; }
      let y = v.y, ok = false;
      for (let k = 0; k < 3 && !ok; k++) {
        const hit = placed.find((r) => Math.abs(r.x - v.x) < (r.w + t.w) / 2 + 2 && y > r.y - r.h - 1 && y - t.h < r.y + 1);
        if (!hit) ok = true; else y = hit.y - hit.h - 2;
      }
      if (!ok) { t.el.style.display = 'none'; t.vis = false; continue; }
      placed.push({ x: v.x, y, w: t.w, h: t.h });
      t.el.style.transform = `translate(${v.x.toFixed(0)}px,${y.toFixed(0)}px) translate(-50%,-100%)`;
      t.el.style.opacity = y < v.y - 1 ? 0.85 : 1;
      const pct = Math.max(0, Math.min(1, p.warmth / (p.max || 100)));
      const friend = p.frozen && !p.info.imp && (game.mode.teams ? p.team === me.team : !!game.mode.thawAnyone);
      const fz = p.frozen ? (friend ? 'friend' : 'foe') : '';
      if (t.fz !== fz) { t.fz = fz; t.el.classList.toggle('frz', !!fz); t.el.classList.toggle('thawme', fz === 'friend'); t.w = 0; }
      if (p.frozen) {
        const tv = p.thawV || 0;
        t.wb.style.width = (friend ? Math.max(4, tv * 100) : 100).toFixed(0) + '%';
        t.wb.style.background = friend ? 'linear-gradient(90deg,#ffb347,#ffe08a)' : '#ffffff';
      } else {
        t.wb.style.width = (pct * 100).toFixed(0) + '%';
        t.wb.style.background = pct < 0.3 ? '#ff6b6b' : '#7fd4ff';
      }
    }
    // NPC quest markers
    if (!this.npcTags) {
      this.npcTags = getLayout().npcs.map((n) => { const e = el(`<div class="tag" style="color:#fff"><span class="mk"></span><span class="nm"></span></div>`); e.querySelector('.nm').textContent = n.name; this.tagsEl.appendChild(e); return { n, e, mk: e.querySelector('.mk') }; });
    }
    for (const t of this.npcTags) {
      const n = t.n, d = Math.hypot(n.x - me.m.x, n.z - me.m.z);
      const scr = d < (n.tagH > 4 ? 45 : 30) && Math.abs(me.m.y - n.y) < 30 && !(game.sky && game.aloft) && !(game.whoosh && game.whoosh.on) && game.npcShown(n) ? cam.project(n.x, n.y + (n.tagH || 2.3), n.z, w, hgt, out) : null;
      if (!scr || game.mode.id !== 'freeRoam') { t.e.style.display = 'none'; continue; }
      t.e.style.display = '';
      t.e.style.transform = `translate(${scr[0].toFixed(0)}px,${scr[1].toFixed(0)}px) translate(-50%,-100%)`;
      put(t.mk, this.npcMarker(game, n.id));
      t.e.style.opacity = d < 14 ? 1 : 0.6;
    }
    // bubbles & floats
    const now = performance.now();
    this.bubbles = this.bubbles.filter((b) => {
      if (now > b.until || (!b.p.talker && !game.players.has(b.p.id))) { b.el.remove(); return false; }
      const p = b.p, src = p.isMe ? me.m : p.src || p; // (a talker: one of the reindeer, wherever they've got to)
      const scr = cam.project(src.x, src.y + p.view.height + 1.0, src.z, w, hgt, out);
      b.el.style.display = scr || b.keep ? '' : 'none';
      let x = scr ? scr[0] : w / 2, y = scr ? scr[1] : hgt * 0.24; if (b.keep) { const bw = (b.bw ||= b.el.offsetWidth) / 2 + 8, bh = (b.bh ||= b.el.offsetHeight) + 44; if (x < bw || x > w - bw || y > hgt * 0.7) { x = Math.max(bw, Math.min(w - bw, x)); y = Math.min(y, hgt * 0.4); } y = Math.max(bh, y); }
      if (scr || b.keep) b.el.style.transform = `translate(${x.toFixed(0)}px,${y.toFixed(0)}px) translate(-50%,-100%)`;
      return true;
    });
    this.floats = this.floats.filter((f) => {
      if (now > f.until) { f.el.remove(); return false; }
      const scr = cam.project(f.x, f.y, f.z, w, hgt, out);
      f.el.style.display = scr ? '' : 'none';
      if (scr) { f.el.style.left = scr[0].toFixed(0) + 'px'; f.el.style.top = scr[1].toFixed(0) + 'px'; }
      return true;
    });
    this.waypoints(game, w, hgt);
  }

  // The quest helper and your map marker (game.guide): a badge over the place, with how far it is. When the place
  // is off to the side or behind you, the badge waits at the edge of the screen with an arrow pointing the way
  // (behind you and dead ahead of the camera's back: at the bottom, "turn round").
  waypoints(game, w, hgt) {
    const G = game.guide, list = G && !game.coach && !game.scope && !this.modalEl ? G.goals() : [];
    if (!this.wps) this.wps = [];
    const m = game.me.m, M = game.cam.vp, cxs = w / 2, cys = hgt / 2;
    // the edge they wait at: an oval a little above the middle, clear of the corners (warmth, minimap), the
    // thumb pads and the hotbar
    const ecy = hgt * 0.44, rx = Math.max(60, w / 2 - 62), ry = Math.max(50, Math.min(ecy - 50, hgt - 92 - ecy));
    const hide = (e) => { if (e && e.on) { e.el.style.display = 'none'; e.on = false; } };
    for (let i = 0; i < Math.max(list.length, this.wps.length); i++) {
      const v = list[i];
      let e = this.wps[i];
      if (!v) { hide(e); continue; }
      if (!e) {
        const el2 = el(`<div class="wp"><div class="wp-b"><i class="wp-ar"></i><span class="wp-ic"></span></div><b class="wp-d"></b><small class="wp-l"></small></div>`);
        this.tagsEl.appendChild(el2);
        e = this.wps[i] = { el: el2, ic: el2.querySelector('.wp-ic'), d: el2.querySelector('.wp-d'), l: el2.querySelector('.wp-l'), ar: el2.querySelector('.wp-ar') };
      }
      const src = v.ref || v, x = src.x, y = v.ref ? v.ref.y + (v.dy || 2) : v.y, z = src.z;
      const dist = Math.hypot(x - m.x, y - 1.5 - m.y, z - m.z);
      if (dist < (v.pin ? 0 : v.npc ? 6 : 3.2)) { hide(e); continue; }
      // clip space: x and y say which way it is even when it's behind the camera
      const qx = M[0] * x + M[4] * y + M[8] * z + M[12], qy = M[1] * x + M[5] * y + M[9] * z + M[13], qw = M[3] * x + M[7] * y + M[11] * z + M[15];
      let sx = 0, sy = 0, edge = false;
      if (qw > 0.05) { sx = (qx / qw * 0.5 + 0.5) * w; sy = (1 - (qy / qw * 0.5 + 0.5)) * hgt; }
      if (qw <= 0.05 || sx < 34 || sx > w - 34 || sy < 46 || sy > hgt - 40) {
        let dx = qx * cxs, dy = -qy * cys;
        if (qw <= 0.05) { if (Math.abs(qx) < 0.25 * Math.abs(qw) + 0.3) { dx = 0; dy = 1; } else dy = 0; } // behind: to the side you'd turn, or straight back
        const k = 1 / Math.sqrt((dx * dx) / (rx * rx) + (dy * dy) / (ry * ry) || 1);
        sx = cxs + dx * k; sy = ecy + dy * k; edge = true;
        // a message is up where it would wait: it moves over, just inside the message
        for (const r of this.msg.rects) if (sx > r.l - 22 && sx < r.r + 22 && sy > r.t - 22 && sy < r.b + 40) sx = r.l > w / 2 ? r.l - 30 : r.r + 30;
        const a = Math.atan2(dy, dx).toFixed(2);
        if (e.a !== a) { e.a = a; e.ar.style.transform = `rotate(${a}rad) translateX(23px)`; }
      }
      // the "Talk to..." button keeps its place: a badge that would sit on it waits beside it
      if (list.length && !this.h.prompt.classList.contains('hidden')) {
        const r = this.promptR && this.promptR.w === w && this.promptR.h === hgt ? this.promptR.r : (this.promptR = { w, h: hgt, r: this.h.prompt.getBoundingClientRect() }).r; // (measured once per label)
        if (r.width && sx > r.left - 26 && sx < r.right + 26 && sy > r.top - 26 && sy < r.bottom + 44) sx = sx < (r.left + r.right) / 2 ? r.left - 30 : r.right + 30;
      }
      // close by and in view, the villager's own tag (with its ! or ?) and an imp's name are enough: the badge
      // sits above a villager's tag without the name, and leaves a nearby Frost Imp or Jack to his own tag
      // (and while a reindeer's game is on it only shows at the edge, when they're out of view: never over their head)
      if (!edge && (v.play || (v.ref && dist < 14))) { hide(e); continue; }
      const overTag = !edge && v.npc && dist < 30;
      if (overTag) sy -= 80;
      if (!e.on) { e.el.style.display = ''; e.on = true; }
      const key = (v.pin ? 'p' : 'g') + v.icon + '|' + v.label;
      if (e.key !== key) { e.key = key; e.el.classList.toggle('pin', !!v.pin); e.ic.innerHTML = icon(v.pin ? 'pin' : v.icon); e.l.textContent = v.label || ''; }
      const dt = dist < 1000 ? Math.round(dist) + ' m' : (dist / 1000).toFixed(1) + ' km';
      if (e.dt !== dt) { e.dt = dt; e.d.textContent = dt; }
      const cls = (edge ? 'edge ' : '') + (overTag || v.ref ? 'nolabel ' : '') + (!edge && Math.hypot(sx - cxs, sy - cys) < 80 ? 'faint' : '');
      if (e.cls !== cls) { e.cls = cls; e.el.classList.toggle('edge', edge); e.el.classList.toggle('nolabel', cls.includes('nolabel')); e.el.classList.toggle('faint', cls.includes('faint')); }
      e.el.style.transform = `translate(${sx.toFixed(0)}px,${sy.toFixed(0)}px)`;
    }
  }

  npcMarker(game, id) {
    const npc = game.L.npcs.find((n) => n.id === id);
    if (npc && game.npcShown && !game.npcShown(npc)) return '';
    // all four scraps of the invitation in hand: Nutmeg wants to see them side by side
    if (id === 'nutmeg') { const c = game.profile.data.collected || []; if (!c.includes('letter_4') && [1, 2, 3, 4].every((k) => c.includes('scrap_' + k))) return '!'; }
    for (const [qid, st] of Object.entries(game.quests)) {
      const Q = QUESTS[qid]; if (!Q || st.done) continue;
      const step = Q.steps[st.step];
      if (step && ((step.type === 'talk' && step.npc === id) || (step.type === 'deliver' && step.npcs.includes(id) && !(st.got || []).includes(id)))) return '?';
    }
    for (const Q of Object.values(QUESTS)) {
      if (Q.giver !== id || game.quests[Q.id]) continue;
      if (!questReady(Q, game.quests, new Set(game.profile.data.collected || []))) continue;
      return '!';
    }
    return '';
  }

  quests(game) {
    if (!this.h) return;
    const q = this.h.quest;
    let act = Object.entries(game.quests).filter(([id, st]) => QUESTS[id] && !st.done);
    // down in a delve: what to do next in there
    const dl = game.guide && game.guide.line, inD = game.delve && game.delve.pocket;
    if (inD && dl && game.mode.id === 'freeRoam') {
      const at = game.me && game.me.m && delveAt(game.me.m.x, game.me.m.y, game.me.m.z);
      q.classList.remove('hidden');
      q.innerHTML = `<b>${esc(at ? at.D.name : 'Delve').toUpperCase()}</b><span class="qnext">${esc(dl)}</span>`;
      return;
    }
    // the quest the helper is following comes first
    const tr = this.app.profile.data.track;
    if (tr) act = act.sort((a, b) => (b[0] === tr) - (a[0] === tr));
    if (!act.length || game.mode.id !== 'freeRoam') {
      q.classList.toggle('hidden', game.mode.id !== 'freeRoam');
      q.innerHTML = '<b>QUEST</b>Talk to villagers with a <span style="color:var(--gold)">!</span> above their head' + this.bountyLine();
      return;
    }
    q.classList.remove('hidden');
    q.innerHTML = act.slice(0, 2).map(([id, st]) => {
      const Q = QUESTS[id], step = Q.steps[st.step];
      const prog = step && step.count ? ` (${Math.min(st.n, step.count)}/${step.count})` : step && step.type === 'deliver' ? ` (${(st.got || []).length}/${step.npcs.length})` : '';
      return `<div><b>${id === tr ? '<span class="qtr">◆</span> ' : ''}${esc(Q.name).toUpperCase()}</b>${esc(step ? step.text : '')}${prog}</div>`;
    }).join('<div style="height:6px"></div>') + this.bountyLine();
  }
  // the room event card under the top bar: what to do together, how far along, time left (null hides it)
  eventCard(info) {
    const c = this.h && this.h.evcard; if (!c) return;
    document.body.classList.toggle('has-ev', !!info);
    if (!info) { c.classList.add('hidden'); c.dataset.k = ''; return; }
    const k = info.name + '|' + info.icon;
    if (c.dataset.k !== k) {
      c.dataset.k = k;
      c.innerHTML = `<div class="evtop"><span class="evi">${icon(info.icon)}</span><b></b><span class="evt"></span></div><div class="evbar"><i></i></div><div class="evhow"></div>`;
      c.querySelector('b').textContent = info.name; c.querySelector('.evhow').textContent = info.how;
      c.classList.remove('hidden'); c.classList.remove('in'); void c.offsetWidth; c.classList.add('in');
    }
    c.querySelector('.evt').textContent = info.p + '/' + info.goal + ' · ' + Math.floor(info.t / 60) + ':' + String(info.t % 60).padStart(2, '0');
    c.querySelector('.evbar i').style.width = Math.min(100, (info.p / Math.max(1, info.goal)) * 100) + '%';
  }
  // the first unfinished daily bounty, under the quests
  bountyLine() {
    const g = this.app.game, wl = g && g.explore ? g.explore.wonderLine() : '';
    return this.bountyText() + (wl ? `<div style="height:6px"></div><div><b class="wd">TODAY</b>${esc(wl)}</div>` : '');
  }
  bountyText() {
    const b = this.app.profile.data.bounty; if (!b || !b.ids) return '';
    // (the one you're nearest to finishing, and how many of the three are done: all three open a golden chest)
    const near = (id) => ((b.prog || {})[id] | 0) / BOUNTIES[id].goal, left = b.ids.filter((id) => !(b.done || []).includes(id)).sort((x, y) => near(y) - near(x)), k = left[0]; if (!k) return '<div style="height:6px"></div><div><b class="bt">BOUNTIES</b>All done for today!</div>';
    const B = BOUNTIES[k];
    return `<div style="height:6px"></div><div><b class="bt">BOUNTY ${b.ids.length - left.length + 1}/${b.ids.length} · ${esc(B.name).toUpperCase()}</b>${esc(B.desc)} (${Math.min(B.goal, (b.prog || {})[k] | 0)}/${B.goal})</div>`;
  }

  // ---------------- where messages go on phones and tablets (v0.30) ----------------
  // Two columns down the sides, over the thumb pads: quick notes (tips, rewards, pickups) on the left under the
  // warmth bar; news (new places, secrets, trophies, launchers) on the right under the menu button. Things that stay
  // up a while (a room event, the castle panel, "Frozen solid!") sit at the top of their column, so nothing ever lands
  // on top of anything else. A narrow phone held upright has one column. Computers keep messages in the middle.
  get side() { return document.body.classList.contains('side'); }
  sideOn() {
    const M = this.msg, h = this.h, tc = this.hud.querySelector('.hud-tc'), tl = this.hud.querySelector('.hud-tl');
    M.fixL.append(h.pows, h.frz); M.fixR.append(h.cpanel, h.evcard, h.kfeed, h.feed);
    document.body.classList.add('side');
    const fit = () => this.sideFit(tc, tl);
    M.fit = fit; M.obs = typeof ResizeObserver === 'function' ? new ResizeObserver(fit) : null;
    if (M.obs) for (const e of [M.fixL, M.fixR, M.news, this.toastsEl, tc, tl]) M.obs.observe(e);
    addEventListener('resize', fit); fit();
  }
  sideOff() {
    const M = this.msg; if (!this.side) return;
    if (M.obs) M.obs.disconnect(); removeEventListener('resize', M.fit); M.obs = null;
    document.body.classList.remove('side'); M.fixL.innerHTML = M.fixR.innerHTML = M.news.innerHTML = ''; M.rects = [];
  }
  // Keep the columns below what's above them and clear of the pads. When one runs out of room its oldest message goes;
  // and if a card still wouldn't fit on the screen, what's up for a while above it (the castle panel, a room event)
  // makes way until it's gone. Nothing is ever cut off.
  sideFit(tc, tl) {
    const M = this.msg, box = M.l.parentNode, W = innerWidth, H = innerHeight, one = W < 600 && H > W, T = this.toastsEl, N = M.news;
    // under the warmth bar and the menu button; and under the score or a boss's bar if that reaches over a column
    const c = tc.getBoundingClientRect(), under = Math.round(c.bottom) + 7, L = M.l.getBoundingClientRect(), Rr = M.r.getBoundingClientRect(), st = document.body.style;
    const top = Math.round(tl.getBoundingClientRect().bottom) + 7, on = c.height > 1;
    st.setProperty('--ml', (on && (one || c.left < L.right + 4) ? Math.max(top, under) : top) + 'px');
    st.setProperty('--mr', (on && !one && c.right > Rr.left - 4 ? under : 0) + 'px');
    const pad = one ? H * 0.35 : H > W * 1.05 ? H * 0.6 : H - Math.max(72, Math.min(H * 0.3, 130)) - 54; // (the pads' upper edge: touch.js)
    const low = (e) => e.getBoundingClientRect().bottom;
    box.classList.remove('tight', 'tight2');
    for (let i = 0; i < 8; i++) {
      const t = T.children, n = N.children;
      if (one) { if (low(box) <= pad || t.length + n.length < 2) break; (t.length > 1 || (t.length && n.length && low(box) > H * 0.5) ? t[0] : n.length > 1 ? n[n.length - 1] : t[0] || n[0]).remove(); }
      else if (low(M.l) > pad && (t.length > 1 || (t.length && M.fixL.querySelector('.school')))) t[0].remove(); // (the school's finger is on that pad)
      else if (low(M.r) > pad && n.length > 1) n[n.length - 1].remove();
      else break;
    }
    for (const k of ['tight', 'tight2']) if (low(one ? box : M.r) > (one ? H * 0.5 : H - 8)) box.classList.add(k); // (the room event first, then the castle panel)
    // (the quest marker at the edge of the screen steps aside for them: waypoints)
    M.rects = (one ? [box] : [M.l, M.r]).map((e) => e.getBoundingClientRect()).filter((r) => r.height > 4 && r.width > 4).map((r) => ({ l: r.left, r: r.right, t: r.top, b: r.bottom }));
  }
  // a piece of news: the right-hand column on a phone, its own place in the middle on a computer
  // on the slopes (v0.44) news and rewards wait till you've stopped: nothing slides in while you're steering.
  // hush(true): from now on; hush(n): let that many through now; hush(false): that's it, here's everything you missed
  hush(v) {
    if (v === true) { this.held = this.held || []; return; } const q = this.held || []; if (v === false) this.held = null; const out = q.splice(0, v === false ? 8 : v); out.forEach((f, i) => setTimeout(() => { const h = this.held; this.held = null; f(); this.held = h; }, 350 + i * 900));
  }
  news(e, ms, msSide = ms + 1400) {
    if (this.held) { if (this.held.length < 12) this.held.push(() => this.news(e, ms, msSide)); return; }
    if (this.side) this.msg.news.prepend(e); else document.body.appendChild(e);
    setTimeout(() => e.remove(), this.side ? msSide : ms);
  }

  // ---------------- feedback ----------------
  toast(text, kind = '', onceKey, now) {
    if (this.held && !now) { if (kind !== 'tip' && this.held.length < 12) this.held.push(() => this.toast(text, kind, onceKey)); return; }
    // during Snowball School only what matters right now gets through (world news and tips wait)
    if (this.coach && !this.coach.finished && !this.coach.away && (kind === '' || kind === 'tip' || kind === 'quest')) return;
    if (onceKey) { const t = this.app.profile.data.tips; if (t[onceKey]) return; t[onceKey] = 1; this.app.profile.save(); }
    const t = el(`<div class="toast ${kind}"></div>`); t.textContent = text;
    this.toastsEl.appendChild(t);
    while (this.toastsEl.children.length > (this.side ? 3 : 4)) this.toastsEl.firstChild.remove();
    setTimeout(() => t.remove(), 4600);
  }
  // a hint for somebody who's been stuck a while (game/Hints.js): it drifts in with the quick notes, stays long enough to
  // read, and nothing stops
  hint(text, who) {
    const t = el(`<div class="toast hintcard">${icon('bulb')}<div>${who ? `<b>${esc(who)}</b>` : ''}<span></span></div></div>`); t.querySelector('span').textContent = text;
    this.toastsEl.querySelectorAll('.hintcard').forEach((q) => q.remove()); this.toastsEl.appendChild(t); while (this.toastsEl.children.length > (this.side ? 3 : 4)) this.toastsEl.firstChild.remove();
    this.app.audio.play('chime', { vol: 0.35 }); setTimeout(() => t.remove(), 9000);
  }
  // what to do right now, for the top of the menu and the quest list: { title, line, how: [the first two hints] }
  nowDo(game) {
    const N = game.hints && game.hints.now(); if (!N) return null; const st = game.quests && game.quests[N.qid], step = st && QUESTS[N.qid] && QUESTS[N.qid].steps[st.step];
    const prog = N.kind === 'world' && step ? (step.count ? ` (${Math.min(st.n, step.count)}/${step.count})` : step.type === 'deliver' ? ` (${(st.got || []).length}/${step.npcs.length})` : '') : '';
    return { qid: N.qid, title: N.name, line: N.line + prog, how: N.list.slice(0, 2).map((h) => say(h, this.isTouch)), who: N.who };
  }
  reward(why, bits, chain) {
    if (this.held) { if (this.held.length < 12) this.held.push(() => this.reward(why, bits, chain)); return; }
    const t = el(`<div class="toast good"></div>`);
    t.innerHTML = esc(why) + (bits ? ' <b>' + esc(bits) + '</b>' : '') + (chain > 1 ? `<i class="chn">Chain ×${chain | 0}</i>` : '');
    this.toastsEl.appendChild(t);
    while (this.toastsEl.children.length > (this.side ? 3 : 4)) this.toastsEl.firstChild.remove();
    setTimeout(() => t.remove(), 4600);
  }
  // The iris: the screen closes to a circle on you and opens again somewhere else (doors, delves, joining a world).
  // irisOut(fn) closes it, then does fn; irisIn() opens it (from shut, if it wasn't). Off with Reduce motion, and in
  // test pages (?test) unless they ask for it (&cine).
  get fancy() { return !this.app.settings.get('reducedMotion') && !this.app.hold && (!/[?&]test/.test(location.search) || /[?&]cine/.test(location.search)); }
  irisEl() { if (!this.irisN) { this.irisN = el('<div class="iris" aria-hidden="true"><i></i></div>'); document.body.appendChild(this.irisN); } return this.irisN; }
  irisOut(fn) {
    if (!this.fancy) { fn(); return; }
    const n = this.irisEl(), c = n.firstChild; n.classList.add('on'); clearTimeout(this.irisT);
    this.app.audio.play('whoosh', { vol: 0.35, pitch: 0.8 });
    c.animate([{ width: '240vmax', height: '240vmax' }, { width: '0', height: '0' }], { duration: 260, easing: 'cubic-bezier(.5,0,.8,.6)', fill: 'forwards' });
    this.irisT = setTimeout(() => { fn(); this.irisT = setTimeout(() => this.irisIn(), 900); }, 270); // (it always opens again)
  }
  irisIn() {
    if (!this.fancy) { if (this.irisN) this.irisN.classList.remove('on'); return; }
    const n = this.irisEl(), c = n.firstChild; n.classList.add('on'); clearTimeout(this.irisT);
    c.animate([{ width: '0', height: '0' }, { width: '34vmin', height: '34vmin', offset: 0.35, easing: 'cubic-bezier(.6,0,.7,.4)' }, { width: '240vmax', height: '240vmax' }], { duration: 620, delay: 60, easing: 'cubic-bezier(.2,.9,.4,1)', fill: 'both' });
    this.irisT = setTimeout(() => n.classList.remove('on'), 720);
  }
  // a boss's entrance: bars top and bottom, the name big, what they are under it (the camera is Game.bossIntro's)
  bossCard(name, kind, ms, warm) {
    document.querySelectorAll('.bosscard').forEach((q) => q.remove());
    const c = el(`<div class="bosscard${warm ? ' warm' : ''}"><u></u><u></u><div><small></small><h2></h2></div></div>`);
    c.querySelector('h2').textContent = name; c.querySelector('small').textContent = kind; c.style.setProperty('--ms', ms + 'ms');
    document.body.appendChild(c); document.body.classList.add('cine');
    setTimeout(() => { c.remove(); document.body.classList.remove('cine'); }, ms);
  }
  // the end of the story (ending.js)
  letter(game) { return showLetter(this, game); }
  theEnd(game) { return showEnd(this, game); }
  flightCard(name, sub, ms) { return flightCard(name, sub, ms); }
  // a delve boss's warmth along the top of the screen (Jack Frost), and what he just said under it
  bossBar(info) {
    const h = this.h; if (!h || !h.boss) return;
    const on = !!info;
    if (on !== !h.boss.classList.contains('hidden')) { h.boss.classList.toggle('hidden', !on); this.hud.classList.toggle('boss', on); }
    if (!on) return;
    const w = Math.round(info.k * 1000) / 10 + '%';
    if (h.bossFill.style.width !== w) h.bossFill.style.width = w;
    const name = info.sub ? info.name + ' \u00b7 ' + info.sub : info.name;
    if (h.bossName.textContent !== name) h.bossName.textContent = name;
    if (h.boss.classList.contains('warm') !== !!info.warm) h.boss.classList.toggle('warm', !!info.warm);
  }
  // the race strip (v0.31): your place, everyone's heads along the run, the clock. null puts it away
  raceBar(info) {
    const e = document.getElementById('racebar'); if (!e) return;
    const on = !!info; if (on !== !e.classList.contains('hidden')) { e.classList.toggle('hidden', !on); this.hud && this.hud.classList.toggle('racing', on); e.querySelector('.rb').innerHTML = ''; }
    if (!on) return;
    const [b, rb, sp] = e.children; if (b.textContent !== info.place) { b.textContent = info.place; b.style.animation = 'none'; void b.offsetWidth; b.style.animation = ''; }
    if (sp.textContent !== info.time) sp.textContent = info.time;
    while (rb.children.length < info.heads.length + 1) rb.appendChild(document.createElement('i'));
    rb.style.display = info.me === null ? 'none' : ''; e.classList.toggle('slim', info.me === null); if (info.me === null) return; // (down the Whoosh there's no finishing line)
    info.heads.forEach((q, i) => { const n = rb.children[i]; n.style.background = q.c; n.style.left = (q.k * 100).toFixed(1) + '%'; });
    const n = rb.children[info.heads.length]; n.className = 'me'; n.style.left = (info.me * 100).toFixed(1) + '%';
  }
  // the Whoosh splits just ahead (v0.37): where left goes, and where right goes, at the sides. null puts them away
  forkSigns(info) {
    let e = document.getElementById('forks'); if (!info) { if (e && e.classList.contains('on')) e.classList.remove('on'); return; }
    if (!e) { e = el('<div id="forks" aria-live="polite"><div class="fk l"><i>\u25C0</i><b></b></div><div class="fk r"><b></b><i>\u25B6</i></div></div>'); (this.hud || document.body).appendChild(e); }
    const [l, r] = e.children, set = (n, t) => { const b = n.querySelector('b'); if (b.textContent !== t) b.textContent = t; }; set(l, info.left); set(r, info.right); l.classList.toggle('sel', info.side < 0); r.classList.toggle('sel', info.side > 0); e.classList.add('on');
  }
  bossLine(name, line) {
    const h = this.h; if (!h || !h.bossLine) return;
    h.bossLine.textContent = line; h.bossLine.classList.add('on');
    clearTimeout(this.bossLineT); this.bossLineT = setTimeout(() => h.bossLine.classList.remove('on'), 4200);
  }
  // a short line under the score bar ("Your team takes the lead!")
  callout(text, kind = '') {
    const c = this.h && this.h.callout; if (!c) return;
    c.textContent = text; c.className = 'callout show ' + kind;
    if (this.side) { // (a phone: with the quick notes, one at a time)
      this.toastsEl.querySelectorAll('.co').forEach((e) => e.remove());
      const t = el(`<div class="toast co ${{ up: 'good', down: 'bad', good: 'good' }[kind] || 'tip'}"></div>`); t.textContent = text;
      this.toastsEl.appendChild(t); setTimeout(() => t.remove(), 3600);
    }
    clearTimeout(this.calloutT); this.calloutT = setTimeout(() => { c.className = 'callout ' + kind; }, 2600);
    this.app.audio.play(kind === 'down' ? 'whistle' : 'quest', { vol: 0.5 });
  }
  // compact freeze feed under the score bar (team modes)
  kfeed(by, v) {
    const k = this.h && this.h.kfeed; if (!k) return;
    const col = (p) => (p && TEAMS[p.team] ? TEAMS[p.team].color : '#fff');
    const line = el(`<div class="kf"><b></b><i>${icon('snowflake')}</i><b></b></div>`);
    const [a, b] = line.querySelectorAll('b');
    a.textContent = by ? (by.isMe ? 'You' : by.info.name) : 'The cold'; a.style.color = col(by);
    b.textContent = v.isMe ? 'You' : v.info.name; b.style.color = col(v);
    if ((by && by.isMe) || v.isMe) line.classList.add(v.isMe ? 'bad' : 'good');
    k.prepend(line);
    while (k.children.length > 2) k.lastChild.remove();
    setTimeout(() => line.remove(), 4000);
  }
  banner(title, sub) {
    if (!this.side) document.querySelectorAll('.banner').forEach((b) => b.remove());
    const b = el(`<div class="banner"><h2></h2><p></p></div>`);
    // (the title lands a letter at a time, each with a little bounce; words stay whole when it wraps)
    let i = 0; const h = b.querySelector('h2'); h.setAttribute('aria-label', title);
    String(title).split(' ').forEach((w, k) => { if (k) h.append(' '); const s = document.createElement('span'); for (const c of w) { const l = document.createElement('i'); l.textContent = c; l.style.setProperty('--i', Math.min(i++, 26)); s.append(l); } h.append(s); });
    if (sub) b.querySelector('p').textContent = sub; else b.querySelector('p').remove();
    this.news(b, 3500);
  }
  feed(text, cls = '') {
    if (!this.h) return;
    const d = el(`<div class="${cls}"></div>`); d.textContent = text;
    this.h.feed.appendChild(d);
    while (this.h.feed.children.length > 5) this.h.feed.firstChild.remove();
    setTimeout(() => d.remove(), 5000);
  }
  float(text, x, y, z, color, big) {
    const e = el(`<div class="float${big ? ' big' : ''}${big === 'crit' ? ' crit' : ''}"></div>`); e.textContent = text; e.style.color = color || '#fff';
    this.tagsEl.appendChild(e); this.floats.push({ el: e, x, y, z, until: performance.now() + (big === 'crit' ? 1400 : 1000) });
    return e;
  }
  // (keep: a line of the story: it's never cut off by the edge of the screen, or lost because you're looking the other way)
  bubble(p, idx, text, keep) {
    const e = el(`<div class="bubble"></div>`); e.textContent = text || (PHRASES[idx] ? PHRASE_PICS[idx] + ' ' + PHRASES[idx] : '...');
    this.tagsEl.appendChild(e);
    this.bubbles = this.bubbles.filter((b) => { if (b.p.id === p.id) { b.el.remove(); return false; } return true; });
    const ms = keep ? Math.max(3800, 1400 + e.textContent.length * 52) : 3500; this.bubbles.push({ el: e, p, keep, until: performance.now() + ms });
    this.app.audio.play('talk', { pitch: 1.2 });
  }
  staminaFlash() { if (!this.h) return; const e = this.h.sbar; e.classList.remove('flash'); void e.offsetWidth; e.classList.add('flash'); }
  hitmarker(big) { if (!this.h) return; const e = this.h.hm; e.classList.remove('on'); e.classList.toggle('big', !!big); e.classList.toggle('crit', big === 'crit'); e.classList.toggle('heavy', big === 'heavy'); void e.offsetWidth; e.classList.add('on'); }
  // the crosshair pulses when a snowball is fully packed
  chargeFull() { if (!this.h) return; const e = this.h.xh; e.classList.remove('full'); void e.offsetWidth; e.classList.add('full'); }
  achievement(a) { achievementBanner(this, a); }
  streak(name, n) { streakBanner(this, name, n); }
  // a quick coloured flash around the screen edges (perfect dodge, crits)
  flash(kind) {
    if (this.app.settings.get('reducedMotion')) return;
    const f = el(`<div class="edgeflash ${kind}"></div>`); document.body.appendChild(f); setTimeout(() => f.remove(), kind === 'speed' ? 800 : 700);
  }
  // a secret spot found: a big card in the middle of the screen (down the side on a phone)
  discovery(name, sub) {
    document.querySelectorAll('.discovery').forEach((d) => d.remove());
    const d = el(`<div class="discovery"><i></i><small>Secret spot found!</small><h2></h2><p></p></div>`);
    d.querySelector('h2').textContent = name; d.querySelector('p').textContent = sub || '';
    this.news(d, 3300, 5200);
  }
  // Big centred word ("Frozen!", "Double freeze!", "Dodged!")
  pop(text, kind = '') {
    if (!this.h) return;
    const e = this.h.pop; e.textContent = text; e.className = 'pop ' + kind; void e.offsetWidth; e.classList.add('on');
  }
  // A snowball splat stuck to the screen on the side the hit came from
  splat(m) {
    if (!this.h) return;
    const g = this.app.game; let side = 0;
    if (g && g.me) { const by = g.players.get(m.by); if (by) { const rel = Math.atan2(by.x - g.me.m.x, by.z - g.me.m.z) - g.rig.yaw; side = -Math.sin(rel); } }
    const d = document.createElement('i');
    const x = 50 + side * 32 + (Math.random() - 0.5) * 16, y = 35 + Math.random() * 35, sz = 70 + Math.random() * 60 + Math.min(60, (m.d || 10) * 2);
    d.style.cssText = `left:${x}%;top:${y}%;width:${sz}px;height:${sz}px;transform:translate(-50%,-50%) rotate(${(Math.random() * 360) | 0}deg)`;
    this.h.splats.appendChild(d);
    while (this.h.splats.children.length > 4) this.h.splats.firstChild.remove();
    setTimeout(() => d.remove(), 1600);
  }
  updateLock(game) {
    const L = this.h.lock, t = game.lockTarget, me = game.me;
    if (!t || me.building || me.frozen || !t.view.root.visible) { if (L.style.display !== 'none') L.style.display = 'none'; return; }
    const scr = game.cam.project(t.x, t.y + (t.view.height || 1.5) * 0.55, t.z, innerWidth, innerHeight, this.lockOut || (this.lockOut = [0, 0, 0]));
    if (!scr) { L.style.display = 'none'; return; }
    const d = Math.hypot(t.x - me.m.x, t.z - me.m.z), size = Math.max(34, Math.min(84, 900 / Math.max(d, 1)));
    const ch = me.charge || 0;
    L.style.display = 'block';
    L.style.transform = `translate(${scr[0].toFixed(0)}px,${scr[1].toFixed(0)}px) translate(-50%,-50%) scale(${(1 - ch * 0.35).toFixed(2)}) rotate(${(ch * 90).toFixed(0)}deg)`;
    L.style.width = L.style.height = size.toFixed(0) + 'px';
    L.classList.toggle('charged', ch > 0.95);
  }
  hurt(m) {
    if (!this.h) return;
    const g = this.app.game; let hx = 50;
    if (g && g.me) { const by = g.players.get(m.by); if (by) { const dx = by.x - g.me.m.x, dz = by.z - g.me.m.z; const rel = Math.atan2(dx, dz) - g.rig.yaw; hx = 50 - Math.sin(rel) * 40; } }
    this.h.hurt.style.setProperty('--hx', hx.toFixed(0) + '%');
    const e = this.h.hurt; e.classList.remove('on'); void e.offsetWidth; e.classList.add('on');
    if (navigator.vibrate && this.isTouch) try { navigator.vibrate(30); } catch (err) { /* ignore */ }
  }
  frozen(on) {
    if (!this.h) return;
    this.h.frz.classList.toggle('hidden', !on);
    if (on) this.frozenAt = performance.now();
  }
  levelUp(lv, coins = true) {
    const got = roadNames(lv), next = nextOnRoad(lv);
    this.banner('Level ' + lv + '!', [[...got, coins ? levelCoins(lv) + ' coins' : ''].filter(Boolean).join(' + '), next ? `Next: ${next.name} at level ${next.level}` : ''].filter(Boolean).join('. '), 6000);
  }
  connection(s) {
    let c = document.querySelector('.conn');
    if (s.state === 'open') { if (c) c.remove(); return; }
    if (!c) { c = el('<div class="conn"></div>'); document.body.appendChild(c); }
    c.textContent = s.state === 'reconnecting' ? 'Connection lost, reconnecting...' : s.state === 'closed' ? 'Disconnected from the room' : s.msg || 'Connection problem';
    if (s.state === 'closed') setTimeout(() => { if (c.isConnected) c.remove(); }, 6000);
  }
  lootReveal(it, temp, quiet) {
    if (it.launcher && !quiet) {
      // the big card only the first time you ever get a launcher; after that, a small chip that doesn't get in
      // the way (v0.19: running over the same launchers again and again kept covering the screen)
      const prof = this.app.profile.data, seen = (prof.seenL ||= []);
      if (seen.includes(it.launcher)) { this.lootChip(it, temp); return; }
      seen.push(it.launcher); this.app.profile.save();
      const st = it.star | 0, max = st >= 5 && it.coins;
      const tag = temp ? 'For this match' : it.star ? (max ? 'Maxed! +25 coins' : 'Powered up!') : 'New!';
      document.querySelectorAll('.loot').forEach((l) => l.remove());
      const l = el(`<div class="loot cardpop" style="--c:${RARITIES[LAUNCHERS[it.launcher].rarity].color}">${itemCardHtml(it.launcher, temp ? 0 : (it.star ?? prof.stars?.[it.launcher] ?? 0), { tag, noStars: temp })}</div>`);
      this.news(l, 3400, 5600); this.cardTill = performance.now() + (this.side ? 5600 : 3400);
      this.app.audio.play(RARITIES[LAUNCHERS[it.launcher].rarity].rank >= 3 ? 'fanfare' : 'collect');
      if (this.app.game) this.app.game.celebrate(RARITIES[LAUNCHERS[it.launcher].rarity].color);
      l.onclick = () => l.remove();
      return;
    }
    let name = '', rar = 'common', desc = '', ic = 'star';
    if (it.launcher) { const W = LAUNCHERS[it.launcher]; name = W.name; rar = W.rarity; desc = temp ? 'Yours for this match!' : W.desc; ic = it.launcher; }
    else if (it.cosmetic) { name = COSMETICS[it.cosmetic].name; rar = 'epic'; desc = 'New look unlocked! Wear it from your Backpack.'; ic = 'star'; }
    else if (it.pet) { name = PETS[it.pet].name; rar = 'legendary'; desc = 'A new friend will follow you around!'; ic = 'snowflake'; }
    else if (it.consumable && !quiet) { this.reward('Found', (it.qty || 1) + ' x ' + CONSUMABLES[it.consumable].name); return; }
    else return;
    if (quiet && !it.launcher && !it.cosmetic && !it.pet) return;
    document.querySelectorAll('.loot').forEach((l) => l.remove());
    const col = RARITIES[rar].color;
    if (this.app.game) this.app.game.celebrate(col);
    const l = el(`<div class="loot panel" style="--c:${col}"><div class="burst">${icon(ic)}</div><div class="rr" style="color:${col}">${RARITIES[rar].name.toUpperCase()}</div><h3></h3><p></p></div>`);
    l.querySelector('h3').textContent = name; l.querySelector('p').textContent = desc;
    this.news(l, 2600, 4600);
    this.app.audio.play(RARITIES[rar].rank >= 3 ? 'fanfare' : 'collect');
    l.onclick = () => l.remove();
  }

  // A small note near the bottom of the screen for a launcher you already know: its icon, name and what
  // happened (refilled, powered up, yours for this match). It never takes taps and is gone in two seconds.
  lootChip(it, temp) {
    const W = LAUNCHERS[it.launcher], R = RARITIES[W.rarity], st = it.star | 0;
    const tag = it.refill ? 'Refilled' : temp ? 'For this match' : st ? (st >= 5 && it.coins ? 'Maxed! +25 coins' : 'Powered up ' + '★'.repeat(st)) : 'Got it';
    document.querySelectorAll('.lootchip').forEach((l) => l.remove());
    const l = el(`<div class="lootchip" style="--c:${R.color}" role="status"><span class="lc-ic">${icon(it.launcher)}</span><span class="lc-t"><b></b><small></small></span></div>`);
    l.querySelector('b').textContent = W.name; l.querySelector('small').textContent = tag;
    (this.side ? this.toastsEl : document.body).appendChild(l);
    this.app.audio.play('collect', { vol: 0.45 });
    setTimeout(() => l.classList.add('out'), 1700); setTimeout(() => l.remove(), 2100);
  }

  // ---------------- modals ----------------
  // "Get the app" on the title screen (v0.20): the browser's own install where it has one; on an iPhone, the three
  // steps of Safari's Add to Home Screen. Hidden once it's installed and opened from the home screen.
  refreshInstall() {
    const b = document.querySelector('#b-install'); if (!b) return;
    const m = this.app.installMode();
    b.classList.toggle('hidden', !m);
    b.onclick = async () => {
      this.app.audio.play('click', { vol: 0.5 });
      if (m === 'prompt') { if (!(await this.app.install())) this.refreshInstall(); }
      else if (m === 'ios') this.iosInstall();
    };
  }
  iosInstall() {
    const m = this.modal(`<h2 style="margin-bottom:6px">Put Snowball Kingdom on your home screen</h2>
      <p class="muted" style="margin:0 0 12px">It opens full screen, like any other app, and starts up faster.</p>
      <ol class="steps"><li>Tap the <b>Share</b> button ${icon('share')} (at the bottom of Safari, or by the address bar)</li><li>Scroll down and tap <b>Add to Home Screen</b></li><li>Tap <b>Add</b>, then open Snowball Kingdom from your home screen</li></ol>
      <button class="btn blue" id="ok" style="width:100%;margin-top:14px">Got it</button>`);
    m.querySelector('#ok').onclick = () => this.closeModal();
  }

  // full screen: one helper for every button (title, touch menu, pause); iPhones and embedded copies get advice
  fsButton(b) {
    if (!b) return;
    // opened from the home screen it's already full screen, so there's no button
    if (this.app.isApp && this.app.isApp()) { b.classList.add('hidden'); return; }
    this.paintFs(b);
    b.onclick = async () => {
      this.app.audio.play('click', { vol: 0.5 });
      const r = await toggleFullscreen();
      if (r === 'no') this.dialogOk('Full screen', fsHelp());
      this.paintFs(b);
    };
  }
  paintFs(b) {
    const on = fsActive(), label = on ? 'Leave full screen' : 'Full screen';
    b.setAttribute('aria-label', label); b.title = label;
    b.innerHTML = icon(on ? 'shrink' : 'expand') + (b.classList.contains('wide') ? label : '');
  }
  dialogOk(title, text) {
    const m = this.modal(`<h2 style="margin-bottom:8px"></h2><p style="margin:0 0 16px;line-height:1.45"></p><button class="btn blue" id="ok" style="width:100%">OK</button>`);
    m.querySelector('h2').textContent = title; m.querySelector('p').textContent = text;
    m.querySelector('#ok').onclick = () => this.closeModal();
  }
  modal(html, onClose) {
    this.closeModal();
    const m = el(`<div class="modal"><div class="panel">${html}</div></div>`);
    m.addEventListener('pointerdown', (e) => { if (e.target === m) this.closeModal(); });
    document.body.appendChild(m);
    this.modalEl = m; this.modalClose = onClose;
    this.app.input.uiOpen = true; this.app.input.unlock();
    return m;
  }
  closeModal() { if (this.modalEl) { this.modalEl.remove(); this.modalEl = null; this.app.input.uiOpen = !!this.dlgEl; if (this.modalClose) this.modalClose(); this.modalClose = null; } }

  togglePause(game) {
    if (this.modalEl) { this.closeModal(); return; }
    const online = game.transport.kind !== 'local';
    const m = this.modal(`<h2 style="margin-bottom:6px">Paused</h2>
      ${this.familyCode(game) ? `<p style="margin:0 0 14px;color:var(--muted)">Family code: ${picsHtml(this.familyCode(game), true)}</p>` : online ? `<p style="margin:0 0 14px;color:var(--muted)">A battle from the castle</p>` : `<p style="margin:0 0 14px;color:var(--muted)">${online ? '' : 'Solo game (the world keeps running while this menu is open)'}</p>`}
      <div style="display:grid;gap:10px"><button class="btn blue" id="res">${icon('play')}Resume</button>${game.ski && game.ski.run ? `<button class="btn ghost" id="skiagain">${icon('undo')}Start again</button><button class="btn ghost" id="skistop">${icon('back')}Stop here</button>` : ''}${game.mode.teams ? '' : `<button class="btn ghost" id="goto">${icon('compass')}Go to</button>`}${this.app.canFamily() || this.familyCode(game) ? `<button class="btn ghost" id="fam">${icon('people')}Family</button>` : ''}<button class="btn ghost" id="tro">${icon('crown')}Trophies</button><button class="btn ghost" id="set">${icon('gear')}Settings</button><button class="btn ghost fs-btn wide" id="p-fs"></button><button class="btn ghost" id="help">How to play</button><button class="btn" id="quit">Leave game</button></div>`);
    m.querySelector('#res').onclick = () => this.closeModal();
    if (m.querySelector('#skiagain')) { m.querySelector('#skiagain').onclick = () => game.ski.go(game.ski.run.id); m.querySelector('#skistop').onclick = () => game.ski.leave(); }
    { const f = m.querySelector('#fam'), gt = m.querySelector('#goto'); if (f) f.onclick = () => this.familySheet(game); if (gt) gt.onclick = () => this.goSheet(game); }
    m.querySelector('#tro').onclick = () => this.trophiesModal();
    m.querySelector('#set').onclick = () => this.showSettings(() => {}, true);
    this.fsButton(m.querySelector('#p-fs'));
    m.querySelector('#help').onclick = () => this.helpChooser(game);
    m.querySelector('#quit').onclick = () => { this.closeModal(); this.app.leaveGame(); };
  }

  // ---------------- family (v0.18) ----------------
  // the family code of the world you're in (null when you're playing on this device only, or in a battle)
  familyCode(game) { return game && game.transport && game.transport.kind !== 'local' && isFamilyCode(game.code) ? game.code : null; }
  // Family: your world's picture code and an invite link, everyone who's here (with Go to), and the castle. (Places to go: "Go to" in the menu, ./places.js)
  familySheet(game) {
    const fam = this.familyCode(game), battle = game.mode.teams;
    const others = [...game.players.values()].filter((p) => !p.isMe && !p.info.bot && !p.info.imp), m = this.modal(`<h2>Family</h2>
      ${fam ? `<p class="muted" style="margin:0 0 8px">Your family code. To play together, family tap <b>Join family</b> and these four pictures:</p>
        <div class="famcode">${picsHtml(fam)}</div>
        <div class="row" style="justify-content:center;margin:10px 0 4px"><button class="btn ghost small" id="share">${icon('copy')}Send an invite link</button></div>`
      : `<p class="muted" style="margin:0 0 8px">${battle ? 'You\'re in a battle. Your family code is back in your world.' : 'This world is on this device only. Leave and tap Play to open your family world.'}</p>`}
      ${battle ? '' : `<h3 style="margin:14px 0 6px">Who's here</h3>
      ${others.length ? `<div class="famlist">${others.map((p) => `<div class="famrow">${this.avatar(p.info.char)}<b>${esc(p.info.name)}</b><button class="btn small blue" data-go="${esc(p.id)}">Go to</button></div>`).join('')}</div>` : '<p class="muted" style="margin:0">Nobody else is here yet.</p>'}
      <button class="btn" id="tocastle" style="width:100%;margin-top:12px">${icon('ball')}Battle at Glacier Keep</button>`}
      <button class="btn ghost small" id="fx" style="width:100%;margin-top:8px">Close</button>`);
    m.querySelector('#fx').onclick = () => this.closeModal();
    m.querySelectorAll('[data-go]').forEach((b) => (b.onclick = () => { game.send({ t: 'goto', to: b.dataset.go }); this.closeModal(); }));
    const tc = m.querySelector('#tocastle'); if (tc) tc.onclick = () => { game.send({ t: 'goto', to: 'castle' }); this.closeModal(); };
    const sh = m.querySelector('#share');
    if (sh) sh.onclick = () => {
      const url = location.origin + location.pathname + '?join=' + fam, text = 'Come and play Snowball Kingdom with us! Our family code is ' + codeWords(fam) + '.';
      if (navigator.share) navigator.share({ title: 'Snowball Kingdom', text, url }).catch(() => {});
      else { try { navigator.clipboard.writeText(text + ' ' + url).then(() => this.toast('Invite link copied: paste it in a message to family', 'good'), () => this.toast(url)); } catch (e) { this.toast(url); } }
    };
  }
  // the castle battle panel: shown near the circles (and whenever a battle countdown is on and you're on one)
  castlePanel(game) {
    const el2 = this.h && this.h.cpanel; if (!el2) return;
    const me = game.me, cb = game.castle;
    const near = !game.mode.teams && me.m.y < 900 && Math.hypot(me.m.x - CASTLE_SPOT.x, me.m.z - CASTLE_SPOT.z) < 16; // (not when you're sliding along underneath it)
    const mine = cb && cb.on ? (cb.on.find((e) => e[0] === me.id) || [])[1] : null;
    if (!cb || (!near && !mine)) { if (el2.dataset.k !== 'off') { el2.dataset.k = 'off'; el2.classList.add('hidden'); document.body.classList.remove('has-cp'); } return; }
    const name = (id) => { const p = game.players.get(id); return p ? (p.isMe ? 'You' : p.info.name) : '?'; };
    const red = cb.on.filter((e) => e[1] === 'peppermint').map((e) => name(e[0])), blue = cb.on.filter((e) => e[1] === 'frost').map((e) => name(e[0]));
    const key = [cb.n, cb.mode, red.join(), blue.join(), cb.live ? cb.live.mode : '', !!mine, (cb.w || []).join()].join('|');
    if (el2.dataset.k === key) return;
    el2.dataset.k = key; el2.classList.remove('hidden');
    const head = cb.live ? `A ${MODES[cb.live.mode].name} battle is on! Step on a circle to join in.`
      : cb.w && cb.w.length ? (cb.w.includes(me.id) ? 'No rush! The battle waits till you\'re ready' : `Waiting for ${esc(cb.w.map(name).join(' and '))} to be ready`)
      : cb.n > 0 ? `${MODES[cb.mode].name} starts in <b>${cb.n}</b>`
      : 'Stand in the <span style="color:#ff6b81">red</span> or <span style="color:#6fb6ff">blue</span> circle to start a battle';
    el2.innerHTML = `<div class="cp-h">${head}</div>
      ${cb.n > 0 ? `<div class="cp-teams"><span class="r">${red.length ? red.map(esc).join(', ') : '<em>bots</em>'}</span><i>vs</i><span class="b">${blue.length ? blue.map(esc).join(', ') : '<em>bots</em>'}</span><small>· bots fill the rest</small></div>` : ''}
      ${cb.live ? '' : `<div class="cp-modes">${BATTLE_MODES.map((id) => { const a = MODE_ART[id]; return `<button data-cm="${id}" aria-label="${MODES[id].name}" aria-pressed="${cb.mode === id}" style="--a:${a[0]};--b:${a[1]}">${icon(a[2])}<span>${MODES[id].short}</span></button>`; }).join('')}<button class="cp-horn" id="cp-horn" aria-label="Call everyone">${icon('horn')}<span>Call everyone</span></button></div>`}
      ${cb.live ? `<div class="cp-modes"><button class="cp-horn" id="cp-horn">${icon('horn')}Call everyone</button></div>` : ''}`;
    el2.querySelectorAll('[data-cm]').forEach((b) => (b.onclick = () => { game.send({ t: 'cmode', mode: b.dataset.cm }); this.app.audio.play('click', { vol: 0.5 }); }));
    el2.querySelector('#cp-horn').onclick = () => game.send({ t: 'horn' });
    // toasts and banners step down below the panel instead of covering it
    const r = el2.getBoundingClientRect();
    document.body.style.setProperty('--cpb', Math.round(r.bottom) + 'px'); document.body.classList.add('has-cp');
  }
  // someone blew the battle horn: an invitation card with one-tap Go
  hornInvite(game, m) {
    document.querySelectorAll('.horncard').forEach((e) => e.remove());
    const c = el(`<div class="horncard"><div>${icon('horn')}<span><b></b> is calling everyone to a battle at Glacier Keep!<small></small></span></div><div class="row"><button class="btn small" id="hc-go">Go!</button><button class="btn ghost small" id="hc-no">Not now</button></div></div>`);
    c.querySelector('b').textContent = m.by; c.querySelector('small').textContent = MODES[m.mode] ? MODES[m.mode].name : '';
    if (this.side) this.msg.fixR.prepend(c); else document.body.appendChild(c);
    const close = () => { c.remove(); };
    c.querySelector('#hc-go').onclick = () => { game.send({ t: 'goto', to: 'castle' }); close(); };
    c.querySelector('#hc-no').onclick = close;
    setTimeout(close, 15000);
    this.app.audio.play('horn', { vol: 0.8 });
  }
  // a short full-screen card while you sled off to a battle (or back), covering the switch
  transition(title, sub) {
    this.hideTransition();
    const t = el('<div class="transit"><div class="tr-sled">🛷</div><h2></h2><p></p></div>');
    t.querySelector('h2').textContent = title; t.querySelector('p').textContent = sub || '';
    document.body.appendChild(t); this.transitEl = t;
    this.transitT = setTimeout(() => this.hideTransition(), 9000);
  }
  hideTransition() {
    clearTimeout(this.transitT);
    if (!this.transitEl) return;
    const t = this.transitEl; this.transitEl = null;
    t.classList.add('out'); setTimeout(() => t.remove(), 450);
  }
  howTo() {
    this.modal(`<h2>How to play</h2>
      <p><b>Throw snowballs:</b> ${this.isTouch ? 'tap the right side of the screen to throw. Hold it to pack a snowball tighter, then let go.' : 'click to throw. Hold to pack a snowball tighter, let go to throw.'} Snowballs fly in an arc toward your crosshair.</p>
      <p><b>Warmth:</b> every hit chills you. At zero you freeze into an ice block (in a funny pose). Friends can thaw you by standing next to you: a warm ring on the snow fills up, and everyone who helps earns XP (more when you rescue someone together). Or ${this.isTouch ? 'tap fast' : 'press keys fast'} to wiggle free sooner. Campfires and hot cocoa warm you up.</p>
      <p><b>Launchers:</b> each one plays differently. Candy canes boing along the ground before they burst, the Blizzard Blaster throws a wild storm, and Santa's secret launcher sprinkles magic that warms your friends. A fully packed snowball flies like a comet and hits with a shove.</p>
      <p><b>Dodge:</b> ${this.isTouch ? 'swipe down' : 'press Ctrl'} to slide: snowballs that arrive just as you start sliding miss you. Time it right for a <b>Perfect Dodge</b>: everything slows down, you warm up a little and your next throw is a <b>counter</b> critical hit. Jump during a slide for a long jump.</p>
      <p><b>Block:</b> ${this.isTouch ? 'swipe down on the action pad and keep holding' : 'hold F (controller: left trigger)'}. Snowballs from in front only chill you a little. Raise the block just as one arrives for a <b>Perfect Block</b>: no chill and a counter-crit.</p>
      <p><b>Stamina:</b> the thin bar under your warmth. Dodging (slide or roll) and blocking hits use it, and it fills back up by itself in a few seconds. Out of stamina you still slide and roll, you just don't dodge, and a block can break.</p>
      <p><b>Throwing hand:</b> you throw with the hand nearest the crosshair, normally your right. Behind cover, peek out round the left side and the camera swaps to your left shoulder and you throw left-handed; if you need to, you lean out round the edge.</p>
      <p><b>Critical hits:</b> bonk someone on the head, land a counter, or use your launcher's signature perk (a fully packed snowball always crits). Freeze several in a row without being frozen for a streak: On a Roll, Unstoppable, Snowstorm!</p>
      <p><b>Grow stronger:</b> finding a launcher you already own in Adventure powers it up with a star (+8% damage each, up to 5). Earn achievements, character mastery and daily bounties for hats, scarves, snowball trails, freeze finishers and titles. Look for the Imp Chief out in the wilds: it always drops treasure.</p>
      <p><b>Explore:</b> wrapped presents, chests and golden snowflakes are hidden everywhere: rooftops, caves, towers, islands. Anything you haven't found yet glows from far away, sparkles more the closer you get, and a little music box plays when you're near. Villagers with a <b style="color:var(--gold)">!</b> have quests.</p>
      <p><b>Secret spots:</b> six hideouts are just too high to jump to (the Belfry, Owl's Nook, Crystal Hollow, the Toy Works rooftop, Aurora Perch, Starfall Plateau). Build steps up, or find the trick: a springboard (${this.isTouch ? 'swipe up' : 'press jump'} just as you land to bounce higher each time), a geyser that erupts every few seconds, or the ice bridge that freezes at night. Each has a treasure box with the best loot.</p>
      <p><b>Climbing (Mount Humbug, north of Snowcap Summit):</b> ${this.isTouch ? 'swipe up to jump, and again in the air to flip' : 'Space to jump, and again in the air to flip'}. Just missed a ledge? Keep pushing towards it and you'll pull yourself up. Fall off, and there's a rope back up to your last camp. Ring the bell on top for the <b>Humbug Wing</b>: jump, flip, then ${this.isTouch ? 'swipe up' : 'press Space'} once more to glide.</p>
      <p><b>Something new every day:</b> each real day has a wonder (Present Day, Ice Bridge Day, Aurora Night, Bouncy Day, Glitter Day). At night a trail of moonlight wisps leads to a moonlight gift. Santa's sleigh flies over now and then: listen for the bells, catch his gifts and his golden bell, and every present in the world gets wrapped up again.</p>
      <p><b>Room events:</b> every few minutes in Adventure the whole room can join in: pelt a giant Snowball Star, build snowmen for the Snowman Parade, or light the lanterns round Aurora Lake at night. Finish together for a big celebration and party gifts for everyone. Lighting the Great Tree ends in a starfall.</p>
      <p><b>Build:</b> ${this.isTouch ? 'tap the hammer' : 'press B'}, pick something, look where you want it, and ${this.isTouch ? 'tap' : 'click'}. <b>Steps</b> run themselves up to whatever tall thing you're facing: roofs, rocks, castle walls. A <b>Bridge</b> goes across the gap you're looking over, a <b>Bouncer</b> sends you flying, a <b>Fort</b> goes up all round you, and <b>Blocks</b> are for making your own thing. Everything clicks together: ${this.isTouch ? 'tap' : 'click'} again and steps carry on up, bridges carry on out, and blocks line up with whatever they're next to. Undo takes the last one down. Out here snow is free. In a battle it isn't, and there it's only walls and blocks to duck behind.</p>
      <p><b>Sky-high presents:</b> ten golden presents landed on top of things much too tall to jump on. Look for the gold light, stand at the bottom, and build your way up. <b>The Big Delivery:</b> Santa's sleigh is parked by the road to the Toy Works, and there's a new round every night. Steer over the rooftops and let go of each present just before the chimney, when the ring goes gold. Three in a row and they count double. <b>Sled</b> down any slope. Ride the chairlift up Snowcap.</p>
      <p><b>Snow hockey (Waddle Gardens, on Aurora Lake):</b> walk up to a team's bench to play. Skate over the puck to pick it up; then a throw is a shot, and a throw while you look at a friend is a pass. Haven't got it? Bowl over whoever has with a snowball. The puck picks up snow as it goes, and a really big one counts double. Family can play on either side.</p>
      <p><b>Be kind:</b> the village plaza is a Cocoa Truce Zone where snowballs don't chill anyone.</p>
      <button class="btn blue" id="ok">Got it</button>`).querySelector('#ok').onclick = () => this.closeModal();
  }
  toggleBoard(game) {
    if (this.modalEl && this.modalEl.dataset.k === 'board') { this.closeModal(); return; }
    const m = this.modal('<div id="bd"></div>');
    m.dataset.k = 'board';
    this.board(game);
    game.send({ t: 'board' });
  }
  board(game) {
    const bd = this.modalEl && this.modalEl.querySelector('#bd');
    if (!bd) return;
    if (game.mode.teams) {
      bd.innerHTML = `<h2 style="margin-bottom:8px">Scores</h2><div class="end-tables">${teamTables(game, game.board || [])}</div>${statKey(game.mode)}<button class="btn ghost small" id="cl" style="margin-top:12px">Close</button>`;
      bd.querySelector('#cl').onclick = () => this.closeModal();
      return;
    }
    const rows = (game.board || []).map((r) => ({ r, p: game.players.get(r[0]) })).filter((x) => x.p).sort((a, b) => b.r[4] - a.r[4]);
    bd.innerHTML = `<h2 style="margin-bottom:10px">${game.mode.teams ? `<span style="color:${TEAMS.peppermint.color}">${game.scores.peppermint}</span> : <span style="color:${TEAMS.frost.color}">${game.scores.frost}</span>` : 'Players'}</h2>
      <table class="board"><tr><th>Name</th><th>Freezes</th><th>Thaws</th><th>Frozen</th>${game.mode.objective === 'present' ? '<th>Caps</th>' : ''}</tr>
      ${rows.map(({ r, p }) => `<tr class="${p.isMe ? 'me' : ''}"><td>${p.team !== 'explorers' ? `<span class="teamdot" style="background:${TEAMS[p.team]?.color || '#fff'}"></span>` : ''}${esc(p.info.name)}${p.info.bot ? ' <small style="color:var(--muted)">bot</small>' : ''}</td><td>${r[1]}</td><td>${r[2]}</td><td>${r[3]}</td>${game.mode.objective === 'present' ? `<td>${r[5]}</td>` : ''}</tr>`).join('')}</table>
      <button class="btn ghost small" id="cl" style="margin-top:12px">Close</button>`;
    bd.querySelector('#cl').onclick = () => this.closeModal();
  }
  toggleChat(game) {
    if (this.modalEl && this.modalEl.dataset.k === 'chat') { this.closeModal(); return; }
    const pic = (e, t) => `<i aria-hidden="true">${e}</i><span>${esc(t)}</span>`, m = this.modal(`<div class="tmenu-h"><h2>Wave &amp; cheer</h2><button class="ibtn" id="cx" aria-label="Close">${icon('close')}</button></div>
      <div class="emotes">${EMOTES.map((e, i) => `<button data-e="${i}">${pic(EMOTE_PICS[i], e)}</button>`).join('')}</div>
      <h3>Say something</h3><div class="emotes say">${PHRASES.map((p, i) => `<button data-s="${i}">${pic(PHRASE_PICS[i], p)}</button>`).join('')}</div>`);
    m.dataset.k = 'chat'; m.classList.add('tmenu'); m.querySelector('#cx').onclick = () => this.closeModal();
    m.querySelectorAll('[data-e]').forEach((b) => (b.onclick = () => { game.emote(+b.dataset.e); this.closeModal(); }));
    m.querySelectorAll('[data-s]').forEach((b) => (b.onclick = () => { game.say(+b.dataset.s); this.closeModal(); }));
  }
  toggleInventory(game, tab) {
    if (!tab && this.modalEl && this.modalEl.dataset.k === 'inv') { this.closeModal(); return; }
    tab = tab || this.bagTab || 'gear';
    this.bagTab = tab;
    const me = game.me, p = this.app.profile.data;
    const st = (W) => { const b = (l, v, max) => `<div>${l}<i><b style="width:${Math.min(100, (v / max) * 100).toFixed(0)}%"></b></i></div>`; return `<div class="mini-stats">${b('Power', W.stream ? (W.dmg / W.cd) * 0.5 : W.dmg * (W.count || 1), 60)}${b('Speed', W.speed, 62)}${b('Rate', 1 / W.cd, 9)}${b('Splash', W.splash || 0, 3.6)}</div>`; };
    const flakes = p.collected.filter((c) => c.startsWith('f')).length;
    const tabs = `<div class="tabs bagtabs" role="tablist">${[['gear', 'Launchers', 'ball'], ['look', 'Outfit', 'shirt']].map(([k, n, ic]) => `<button role="tab" data-bt="${k}" aria-selected="${tab === k}">${icon(ic)}${n}</button>`).join('')}</div>`;
    const gear = `<div class="invgrid">${(me.weapons || []).map((w) => { const W = LAUNCHERS[w], sn = game.mode.loot === 'world' ? (p.stars || {})[w] | 0 : -1; return `<button class="inv ${me.weapon === w ? 'sel' : ''}" data-w="${w}" style="--rar:${RARITIES[W.rarity].color}"><span class="invh"><span class="ic">${icon(w)}</span><span><b class="rar-${W.rarity}">${W.name}</b><small>${RARITIES[W.rarity].name}${sn >= 0 ? ' ' + starsHtml(sn) : ''}</small></span></span><small class="wtip">${esc(LAUNCHER_TIPS[w] || '')}</small>${st(W)}${PERKS[w] ? `<small class="perk">${icon('star')} ${esc(PERKS[w].name)}: ${esc(PERKS[w].desc)}</small>` : ''}</button>`; }).join('')}</div>
      <p style="color:var(--muted);font-size:14px">Tap to equip. ${game.mode.loot === 'arena' ? 'In battles everyone starts equal: launchers found in the arena last for the match.' : 'Launchers you find are kept forever. Finding one you already have powers it up: +8% damage per star, up to 5 stars.'}</p>
      <h3 style="margin:14px 0 8px">Collection</h3>
      <div class="row"><span class="chip">${icon('snowflake', 'style="width:16px;height:16px"')} Golden snowflakes ${flakes}/20</span><span class="chip">${icon('chest', 'style="width:16px;height:16px"')} Sky-high presents ${p.collected.filter((c) => c.startsWith('sky_')).length}/10</span><span class="chip">${icon('star', 'style="width:16px;height:16px"')} Launchers ${p.launchers.filter((w) => LAUNCHERS[w] && !LAUNCHERS[w].hidden).length}/${Object.values(LAUNCHERS).filter((W) => !W.hidden).length}</span><span class="chip">Places ${p.discovered.filter((id) => ZONES.some((zn) => zn.id === id)).length}/${ZONES.length}</span><span class="chip">Quests done ${Object.values(p.quests || {}).filter((q) => q.done).length}/${Object.keys(QUESTS).length}</span></div>`;
    const m = this.modal(`<h2 style="margin-bottom:10px">Backpack</h2>${tabs}<div class="bagbody">${tab === 'look' ? this.outfitHtml(game) : gear}</div>
      <button class="btn ghost small" id="cl" style="margin-top:14px">Close</button>`);
    m.dataset.k = 'inv';
    m.querySelector('.panel').classList.add('bag');
    m.querySelectorAll('[data-bt]').forEach((b) => (b.onclick = () => { if (b.dataset.bt !== tab) { this.app.audio.play('click'); this.toggleInventory(game, b.dataset.bt); } }));
    m.querySelectorAll('[data-w]').forEach((b) => (b.onclick = () => { game.equip(b.dataset.w); if (game.mode.loot === 'world') { this.app.profile.data.weapon = b.dataset.w; this.app.profile.save(); } this.closeModal(); }));
    if (tab === 'look') this.bindOutfit(game, m);
    m.querySelector('#cl').onclick = () => this.closeModal();
  }
  // The Backpack's Outfit tab (v0.23): everything you've found to wear, put on right here mid-game.
  // Looks only: no hat or scarf changes how you play (a kid with the starter beanie is never behind).
  outfitHtml(game) {
    const P = this.app.profile, d = P.data, owned = P.owned(), cos = d.cos || {};
    const SLOTS = [['hat', 'Hats', null], ['scarf', 'Scarves', null], ['trail', 'Snowball trails', 'No trail'], ['fin', 'Freeze finishers', 'Classic sparkle'], ['title', 'Titles', 'No title'], ['ride', 'Boards and skis', 'Classic']];
    const sec = (label, have, total, tiles) => `<div class="field outfit"><label>${label}<small>${have}/${total} found</small></label><div class="cosgrid">${tiles}</div></div>`;
    const more = (n) => (n > 0 ? `<button class="cos more" data-more="1">+${n}<small>still to find</small></button>` : '');
    let html = `<p class="outfit-note">${icon('star', 'style="width:15px;height:15px;vertical-align:-2px"')} Looks only: outfits never change how strong you are.${game.mode.teams ? ' (In battles your scarf shows your team colour.)' : ''}</p>`;
    for (const [slot, label, none] of SLOTS) {
      const all = P.offered(Object.values(COSMETICS)).filter((c) => c.slot === slot), mine = all.filter((c) => owned.has(c.id));
      const cur = slot === 'hat' ? cos.hat || 'hat_default' : cos[slot] || '';
      const tiles = (none ? `<button class="cos" data-slot="${slot}" data-id="" aria-pressed="${!cur}">${none}</button>` : '')
        + mine.map((c) => `<button class="cos" data-slot="${slot}" data-id="${c.id}" aria-pressed="${cur === c.id}">${slot === 'scarf' ? `<i class="cdot" style="background:${c.color}"></i>` : ''}${esc(c.name)}</button>`).join('')
        + more(all.length - mine.length);
      html += sec(label, mine.length, all.length, tiles);
    }
    const pets = P.offered(Object.values(PETS)), myPets = pets.filter((pt) => P.ownedPets().includes(pt.id));
    html += sec('Pet companion', myPets.length, pets.length, `<button class="cos" data-pet="" aria-pressed="${!d.pet}">No pet</button>${myPets.map((pt) => `<button class="cos" data-pet="${pt.id}" aria-pressed="${d.pet === pt.id}">${esc(pt.name.split(' the ')[0])}</button>`).join('')}${more(pets.length - myPets.length)}`);
    html += `<p style="color:var(--muted);font-size:13px;margin:4px 0 0">Colours are picked in Characters, on the title screen.</p>`;
    return html;
  }
  bindOutfit(game, m) {
    const p = this.app.profile, d = p.data;
    const wear = () => { p.save(); const c = d.cos || {}; game.setOutfit({ hat: c.hat, scarf: c.scarf, trail: c.trail, fin: c.fin, title: c.title, ride: c.ride }, d.pet || null); this.app.audio.play('click'); const sc = m.querySelector('.panel').scrollTop; this.toggleInventory(game, 'look'); if (this.modalEl) this.modalEl.querySelector('.panel').scrollTop = sc; };
    m.querySelectorAll('[data-slot]').forEach((b) => (b.onclick = () => { d.cos[b.dataset.slot] = b.dataset.id || null; wear(); }));
    m.querySelectorAll('[data-pet]').forEach((b) => (b.onclick = () => { d.pet = b.dataset.pet || null; wear(); }));
    m.querySelectorAll('[data-more]').forEach((b) => (b.onclick = () => this.toast('Find more on quests, in treasure chests, by levelling up and from trophies!', 'tip')));
  }
  toggleMap(game) {
    if (this.modalEl && this.modalEl.dataset.k === 'map') { this.closeModal(); return; }
    this.closeModal();
    const ms = this.lastMap = new MapScreen(this, game);
    ms.el.dataset.k = 'map';
    this.modalEl = ms.el; this.modalClose = () => ms.destroy();
    this.app.input.uiOpen = true; this.app.input.unlock();
  }
  // in the middle of something: talking, in a menu, or looking at a launcher you've just been given. A castle battle waits
  // for you till you're done (shared/sim/castle.js)
  get busy() { return !!this.dlgEl || !!this.modalEl || performance.now() < (this.cardTill || 0); }
  dialog(game, m) {
    this.closeDialog();
    const npc = getLayout().npcs.find((n) => n.id === m.npc);
    const lines = m.lines || [];
    let i = 0;
    const d = el(`<div class="dialog panel"><h3></h3><p></p><div class="row"></div></div>`);
    d.querySelector('h3').textContent = npc ? npc.name : m.title || '';
    const next = () => {
      d.querySelector('p').textContent = lines[i];
      const row = d.querySelector('.row'); row.innerHTML = '';
      const btn = (label, cls, fn) => { const b = el(`<button class="btn small ${cls}"></button>`); b.textContent = label; b.onclick = fn; row.appendChild(b); };
      if (i < lines.length - 1) btn('Next', 'blue', () => { i++; next(); });
      else {
        if (m.offer) { btn('Not now', 'ghost', () => this.closeDialog()); btn('Accept quest', 'gold', () => { game.send({ t: 'accept', q: m.offer }); this.closeDialog(); }); }
        else if (m.shop) { btn('Bye!', 'ghost', () => this.closeDialog()); btn('Shop', 'gold', () => { this.closeDialog(); this.shop(game, m.shop); }); }
        else btn('OK', 'blue', () => this.closeDialog());
      }
    };
    next();
    document.body.appendChild(d);
    this.dlgEl = d; this.app.input.uiOpen = true; this.app.input.unlock();
  }
  closeDialog() { if (this.dlgEl) { this.dlgEl.remove(); this.dlgEl = null; this.app.input.uiOpen = !!this.modalEl; } }
  // ---------------- the family cabin and saves (v0.28) ----------------
  flakeCount() { const c = this.app.profile.data.collected || []; return c.filter((id) => /^(flake|sf|f)_?\d+$/.test(id)).length; }
  // choose what stands at a spot. What the family has is free to swap; anything else is bought once, for everyone.
  homeSheet(game, spot) {
    let cur = HOME_SPOTS.find((q) => q.id === spot) || HOME_SPOTS[0], sure = null;
    const m = this.modal(`<div class="homehead"><h2>The Family Cabin</h2><span class="chip">${icon('star', 'style="width:16px;height:16px"')} <b id="hcoins"></b> coins</span></div><div class="homespots"></div><div class="homegrid"></div><small class="muted" style="display:block">Coins come from playing. Nothing here costs real money, and it's just for looks.</small><button class="btn ghost small" id="cl" style="margin-top:12px">Close</button>`);
    m.querySelector('.panel').classList.add('homesheet');
    const draw = () => {
      const H = game.home; m.querySelector('#hcoins').textContent = game.me.coins | 0;
      m.querySelector('.homespots').innerHTML = HOME_SPOTS.map((q) => `<button class="hs${q === cur ? ' on' : ''}" data-s="${q.id}">${q.name}</button>`).join('');
      m.querySelector('.homegrid').innerHTML = cur.items.map((id) => { const I = HOME_ITEMS[id], has = !I.price || H.own.has(id), here = H.put[cur.id] === id, can = (game.me.coins | 0) >= I.price; return `<button class="hi${here ? ' here' : ''}${!has && !can ? ' poor' : ''}" data-i="${id}"><b>${I.name}</b><small>${I.desc}</small><em>${here ? 'In the cabin' : has ? 'Put it here' : sure === id ? 'Tap again to buy' : I.price + ' coins'}</em></button>`; }).join('');
      m.querySelectorAll('[data-s]').forEach((b) => (b.onclick = () => { cur = HOME_SPOTS.find((q) => q.id === b.dataset.s); sure = null; this.app.audio.play('click', { vol: 0.5 }); draw(); }));
      m.querySelectorAll('[data-i]').forEach((b) => (b.onclick = () => {
        const id = b.dataset.i, I = HOME_ITEMS[id], has = !I.price || H.own.has(id);
        if (H.put[cur.id] === id) { this.closeModal(); return; }
        if (!has && (game.me.coins | 0) < I.price) { this.app.audio.play('nope'); this.toast('You need ' + (I.price - (game.me.coins | 0)) + ' more coins for that'); return; }
        if (!has && sure !== id) { sure = id; this.app.audio.play('click'); draw(); return; }
        game.send({ t: 'home', i: id }); this.closeModal(); // (close, so you see it arrive)
      }));
    };
    draw(); m.querySelector('#cl').onclick = () => this.closeModal();
  }
  // Settings → Move my progress: a link (or a code) with everything you've earned in it, to open on another device
  async saveSheet() {
    const code = await saveCode(this.app.profile, this.app.familyCode()), here = saveLink(code), url = here !== code, to = url && this.app.newHome, link = to ? to + '/#save=' + code : here;
    const m = this.modal(`<h2>Move my progress</h2>${to ? `<p>Snowball Kingdom has a new address: <b>${esc(to.replace(/^https?:\/\//, ''))}</b>. It opens right away. This one still works, but progress is kept at each address, so bring yours along.</p><a class="btn small gold" id="mv" href="${esc(link)}" target="_blank" rel="noopener" style="display:inline-flex;margin:10px 0 4px;text-decoration:none">Take it to the new address</a><p style="margin-top:8px"><b>Another device?</b></p>` : ''}<p>This ${url ? 'link' : 'code'} holds everything ${esc(this.app.profile.data.name)} has earned, and your family's world. ${url ? 'Send it to yourself and open it on the other device.' : 'Copy it, then paste it into Settings on the other device.'}</p><textarea class="savebox" id="sv" readonly rows="3"></textarea><div class="row" style="gap:10px;flex-wrap:wrap;margin-top:10px"><button class="btn small" id="cp">${icon('copy')}Copy</button>${navigator.share && url ? `<button class="btn small" id="sh">${icon('share')}Send</button>` : ''}<button class="btn ghost small" id="cl">Close</button></div><small class="muted" style="display:block;margin-top:10px">It's a snapshot: make a new one whenever you want to move again. Anyone who opens it gets a copy of your progress and your family code, so only send it to family.</small>`);
    const t = m.querySelector('#sv'); t.value = link;
    m.querySelector('#cp').onclick = async () => { try { await navigator.clipboard.writeText(link); this.toast('Copied!', 'good'); } catch (e) { t.focus(); t.select(); try { document.execCommand('copy'); this.toast('Copied!', 'good'); } catch (e2) { this.toast('Hold the text to copy it'); } } };
    const sh = m.querySelector('#sh'); if (sh) sh.onclick = () => navigator.share({ title: 'My Snowball Kingdom progress', url: link }).catch(() => {});
    m.querySelector('#cl').onclick = () => this.closeModal();
  }
  async loadSheet(text) {
    if (text === undefined) {
      const m = this.modal(`<h2>Bring in progress</h2><p>Paste the link or code from your other device.</p><textarea class="savebox" id="sv" rows="3" placeholder="SNOW1..."></textarea><div class="row" style="gap:10px;margin-top:10px"><button class="btn small" id="go">Next</button><button class="btn ghost small" id="cl">Cancel</button></div>`);
      m.querySelector('#go').onclick = () => this.loadSheet(m.querySelector('#sv').value); m.querySelector('#cl').onclick = () => this.closeModal(); return;
    }
    const s = await readSave(text, this.app.profile), now = this.app.profile.data;
    if (!s) { this.closeModal(); this.toast('That doesn\'t look like a Snowball Kingdom save. Copy the whole thing and try again.', 'bad'); return; }
    const line = (d, w) => `<div class="savecmp"><small>${w}</small><b>${esc(d.name)}</b><span>Level ${levelForXp(d.xp | 0).level} · ${d.coins | 0} coins · ${Object.values(d.quests || {}).filter((q) => q && q.done).length} quests done</span></div>`;
    const m = this.modal(`<h2>Bring in this progress?</h2>${line(s.p, 'From the other device')}${line(now, 'On this device now (this will be replaced)')}<div class="row" style="gap:10px;margin-top:12px"><button class="btn small" id="yes">Bring it in</button><button class="btn ghost small" id="cl">Keep what's here</button></div>`);
    m.querySelector('#yes').onclick = () => { applySave(s, this.app); this.closeModal(); this.showTitle(); this.toast('Welcome back, ' + s.p.name + '!', 'good'); this.app.audio.play('fanfare'); };
    m.querySelector('#cl').onclick = () => this.closeModal();
  }
  shop(game, kind) {
    const items = kind === 'cocoa' ? ['cocoa'] : ['cocoa', 'candy', 'mallow', ...Object.values(COSMETICS).filter((c) => c.price).map((c) => c.id)];
    const m = this.modal(`<h2>${kind === 'cocoa' ? "Auntie Cocoa's stand" : 'The Toy Shop'}</h2><p style="color:var(--muted);margin-top:4px">You have <b id="cc">${game.me.coins}</b> coins. Coins are earned by playing. Nothing here costs real money.</p>
      <div class="invgrid">${items.map((id) => { const C = CONSUMABLES[id] || COSMETICS[id]; return `<button class="inv" data-buy="${id}"><b>${C.name}</b><small>${C.desc || 'Cosmetic'}</small><div style="margin-top:6px;font-weight:700;color:var(--gold)">${C.price} coins</div></button>`; }).join('')}</div>
      <button class="btn ghost small" id="cl" style="margin-top:14px">Close</button>`);
    m.querySelectorAll('[data-buy]').forEach((b) => (b.onclick = () => { game.send({ t: 'buy', item: b.dataset.buy }); this.app.audio.play('click'); setTimeout(() => { const c = m.querySelector('#cc'); if (c) c.textContent = game.me.coins; }, 300); }));
    m.querySelector('#cl').onclick = () => this.closeModal();
  }
  endScreen(game, msg) {
    clearInterval(this.endTimer);
    if (!msg) { if (this.modalEl && this.modalEl.dataset.k === 'end') this.closeModal(); return; }
    const m = this.modal(endScreenHtml(game, msg));
    m.dataset.k = 'end'; m.classList.add('wide');
    let n = msg.next || 15;
    this.endTimer = setInterval(() => { n = Math.max(0, n - 1); const e = m.querySelector('#endn'); if (e) e.textContent = n; if (!n || !this.modalEl) clearInterval(this.endTimer); }, 1000);
    const st = m.querySelector('#stay'); if (st) st.onclick = () => this.closeModal();
    const lv = m.querySelector('#leave'); if (lv) lv.onclick = () => { this.closeModal(); this.app.leaveGame(); };
    const bk = m.querySelector('#back-now'); if (bk) bk.onclick = () => { this.closeModal(); this.app.backToWorld(); };
  }

  // ---------------- maps ----------------
  // the minimap uses the same painted map as the big map screen (without labels)
  makeMapImage(size) {
    const cv = document.createElement('canvas'), k = size / 300, tall = Math.round((150 - NORTH) * k); cv.width = size; cv.height = tall;
    paintStatic(cv.getContext('2d'), { s: k, ox: size / 2, oy: -NORTH * k, w: size, h: tall }, { noLabels: true });
    return cv;
  }
  drawMinimap(game) {
    const cv = this.h.mm, x = cv.getContext('2d'), S = cv.width, me = game.me;
    const zoom = 2.2, scale = (S / 300) * zoom;
    x.save(); x.fillStyle = '#e6eef9'; x.fillRect(0, 0, S, S);
    x.translate(S / 2, S / 2); x.rotate(Math.PI + game.rig.yaw);
    const [meX, meZ] = game.mapXZ(me.m.x, me.m.y, me.m.z);
    x.translate(-(meX + 150) * scale, -(meZ - NORTH) * scale);
    x.drawImage(this.mapImg, 0, 0, this.mapImg.width, this.mapImg.height, 0, 0, 300 * scale, (150 - NORTH) * scale);
    const dot = (wx, wz, col, r = 4) => { x.fillStyle = col; x.beginPath(); x.arc((wx + 150) * scale, (wz - NORTH) * scale, r, 0, Math.PI * 2); x.fill(); };
    if (game.mode.arena) { const A = game.L.arena; x.strokeStyle = 'rgba(255,77,109,.6)'; x.lineWidth = 3; x.strokeRect((A.x - A.hx + 150) * scale, (A.z - A.hz - NORTH) * scale, A.hx * 2 * scale, A.hz * 2 * scale); }
    for (const o of Object.values(game.objViews)) if (o.obj) dot(o.obj.x, o.obj.z, TEAMS[o.obj.team].color, 7);
    if (game.mode.id === 'freeRoam') {
      for (const n of game.L.npcs) { const mk = this.npcMarker(game, n.id); if (mk) dot(n.x, n.z, '#ffc93c', 5); }
      if (game.shards.size >= 5 && !game.treeLit) dot(0, 0, '#ffe066', 7);
      if (game.explore) for (const mk of game.explore.markers()) dot(mk.x, mk.z, mk.col, 6);
    }
    for (const p of game.players.values()) {
      if (p.isMe || (p.y > 900 && p.info.imp) || game.mobs.sneaking(p)) continue;
      const friend = !game.isEnemy(p);
      if (!friend && (Math.hypot(p.x - me.m.x, p.z - me.m.z) > 45 || Math.abs(p.y - me.m.y) > 60)) continue;
      const [px, pz] = game.mapXZ(p.x, p.y, p.z);
      dot(px, pz, p.info.imp ? '#7fd4ff' : friend ? '#3ddc84' : '#ff4d6d', 4);
    }
    x.restore();
    // the quest helper's place and your own marker: held at the rim when they're further than the minimap shows
    if (game.guide && game.mode.id === 'freeRoam' && me.m.y < 900) {
      const a = Math.PI + game.rig.yaw, ca = Math.cos(a), sa = Math.sin(a);
      const rim = (wx, wz, col, r) => {
        const dx = (wx - meX) * scale, dz = (wz - meZ) * scale;
        let px = dx * ca - dz * sa, py = dx * sa + dz * ca;
        const R = S / 2 - r - 4, L = Math.hypot(px, py); if (L > R) { px *= R / L; py *= R / L; }
        x.fillStyle = col; x.strokeStyle = '#fff'; x.lineWidth = 2.5; x.beginPath(); x.arc(S / 2 + px, S / 2 + py, r, 0, Math.PI * 2); x.fill(); x.stroke();
      };
      const o = game.guide.obj, pin = game.guide.pin();
      if (o && !o.delve) rim(o.x, o.z, '#f0a500', 7);
      if (pin) rim(pin.x, pin.z, '#2f7de1', 7);
    }
    x.fillStyle = '#ff4d6d'; x.beginPath(); x.moveTo(S / 2, S / 2 - 9); x.lineTo(S / 2 - 6, S / 2 + 6); x.lineTo(S / 2 + 6, S / 2 + 6); x.closePath(); x.fill();
    x.strokeStyle = '#fff'; x.lineWidth = 2; x.stroke();
  }
}
Object.assign(UI.prototype, SkiUI); // (Mount Marzipan's: ./ski.js)
Object.assign(UI.prototype, HockeyUI); // (Waddle Gardens': ./hockey.js)
Object.assign(UI.prototype, ShopUI); // (the grown-ups' corner: ./shop.js)
Object.assign(UI.prototype, PlacesUI); // (Go to: ./places.js)
