// Snowball Kingdom client entry: boots the engine, builds the world, runs menus and game sessions.
import { Renderer } from './engine/renderer.js';
import { Node, Material, Camera } from './engine/scene.js';
import { AssetManager } from './assets/AssetManager.js';
import { WorldView } from './world/WorldView.js';
import { computeEnv, WEATHER } from './world/Sky.js';
import { pickLights } from './world/lights.js';
import { Effects } from './game/Effects.js';
import { Input } from './game/Input.js';
import { Game } from './game/Game.js';
import { NPCs } from './game/NPCs.js';
import { CharacterView, makePetNode } from './game/CharacterView.js';
import { AudioEngine } from './audio/Audio.js';
import { UI } from './ui/UI.js';
import { Profile, Settings } from './profile.js';
import { LocalTransport, WsTransport, serverUrl } from './net/transports.js';
import { at } from './net/home.js';
import { Counts } from './net/counts.js';
import { Worlds } from './keep.js';
import { SantaSleigh } from './game/SantaSleigh.js';
import { TitleScene } from './game/TitleScene.js';
import { getTerrain } from '../../shared/world/terrain.js';
import { getLayout } from '../../shared/world/layout.js';
import { PhysicsWorld } from '../../shared/world/physics.js';
import { ANIM, VERSION } from '../../shared/constants.js';
import { MODES } from '../../shared/content/modes.js';
import { isFamilyCode, normFamilyCode, randomFamilyCode } from '../../shared/content/family.js';
import { C } from './assets/palette.js';
import { paceFrame } from './engine/pacing.js';
import { Governor, TEST_STEPS, isTouchDevice, PIXEL_BUDGET, MIN_BUDGET_DPR, screenRate } from './engine/governor.js';

// Installing as an app (v0.20). Chrome and Edge offer to install once the page qualifies (a manifest, icons,
// https); the offer can come before the game has loaded, so it's kept here for our own Install button.
let installEvt = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; if (window.__snowtopia) window.__snowtopia.ui.refreshInstall(); });
window.addEventListener('appinstalled', () => { installEvt = null; const a = window.__snowtopia; if (a) { a.ui.refreshInstall(); a.ui.toast('Snowball Kingdom is on your home screen!', 'good'); } });

// Is the game's server there? Asked before anything else, so the answer's usually in by the time the village is built.
const NOBODY = { available: false, server: false }, SOLO_FILE = !!window.__SNOWTOPIA_SINGLE_FILE__ || location.protocol === 'file:';
const askServer = () => (SOLO_FILE ? Promise.resolve(null) : fetch(at('/api/status'), { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).catch(() => null));
let asked = askServer();

const TITLE_SKY = { ...WEATHER.clear, clouds: 0.04, fog: 0.0056, fall: 0.8, density: 0.12, aurora: 1.15 }; // (a clear, still night for the title screen)
const QUALITY = {
  low: { shadow: 0, dpr: 1, aa: false, post: false },
  // (scene: how big the 3D scene is drawn next to the finished picture. It's smoothed, brought up to size and sharpened by
  // the finishing pass, so this looks like 1.75 times and costs what 1.4 did)
  medium: { shadow: 1536, dpr: 1.75, scene: 0.8, aa: false, post: true, bloom: 0.8, taps: 4, ao: 1 },
  high: { shadow: 2048, dpr: 2, aa: false, post: true, bloom: 0.9, taps: 8, ao: 1 },
};
// (phones and tablets: five soft taps for a shadow's edge instead of eight; on a screen that sharp you can't tell)
const tapsOf = (Q) => (isTouchDevice() ? Math.min(5, Q.taps || 4) : Q.taps || 4);

class App {
  async boot() {
    this.profile = new Profile();
    this.settings = new Settings(this.profile);
    this.pending = []; this.counts = new Counts(this); this.counts.listen(); this.watchForNewer();
    // ?solo plays on this device only (and keeps test scripts off the server); ?join=CODE is a family invite link
    const q = new URLSearchParams(location.search);
    this.forceSolo = q.has('solo');
    this.invite = normFamilyCode(q.get('join') || '');
    this.familyCode();
    this.ui = new UI(this);
    const canvas = document.getElementById('gl');
    this.quality = this.pickQuality();
    const Q = QUALITY[this.quality];
    try {
      this.renderer = new Renderer(canvas, { shadowSize: Q.shadow, dprCap: Q.dpr, antialias: Q.aa, post: Q.post, bloom: Q.bloom, preserve: /[?&]test/.test(location.search) });
    } catch (e) {
      this.ui.fatal('Your browser needs WebGL 2 to run Snowball Kingdom. Try the latest Chrome, Safari, Firefox or Edge.');
      throw e;
    }
    this.renderer.setTaps(tapsOf(Q)); this.renderer.postAO = Q.ao || 0; this.renderer.iceDetail = this.quality === 'low' ? 0 : 1; // deep cracks and bubbles in lake ice
    this.r = this.renderer; this.renderer.askPrograms();
    // keeps big tablets and older phones smooth: lower resolution and fewer effects while frames are slow
    this.governor = new Governor(this.renderer, /[?&]test/.test(location.search) && !/[?&]gov/.test(location.search) ? TEST_STEPS : undefined);
    this.setQualityBase(Q);
    this.scene = new Node();
    this.cam = new Camera();
    this.mats = { flat: new Material({ toon: 0.12, rim: 0.6 }), iceBlock: new Material({ transparent: true, alpha: 0.55, spec: 1.2, castShadow: false, depthWrite: false }), shield: new Material({ transparent: true, alpha: 0.28, spec: 1, castShadow: false, depthWrite: false, emissive: [0.25, 0.1, 0.2] }) };
    this.ui.loading(0.03, 'Unpacking mittens');
    this.assets = new AssetManager(this.renderer);
    if (!window.__SNOWTOPIA_SINGLE_FILE__) await this.assets.loadManifest();
    this.audio = new AudioEngine(this.settings, this.assets);
    this.input = new Input(canvas, this.settings);
    // (Safari only lets sound start inside a finger lifting or a click, so all of these are listened for)
    const unlock = () => this.audio.unlock();
    for (const ev of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) window.addEventListener(ev, unlock, { capture: true, passive: true });
    await new Promise((r) => setTimeout(r, 0));
    this.T = getTerrain(); this.L = getLayout();
    this.physics = new PhysicsWorld(this.L, this.T);
    this.world = this.physics;
    this.ui.loading(0.08, 'Shaping snowdrifts');
    this.worldView = new WorldView(this.renderer, this.assets, this.quality, this.softWorld());
    await this.worldView.build((p, msg) => this.ui.loading(0.08 + p * 0.85, msg));
    this.scene.add(this.worldView.root);
    this.effects = new Effects(this, this.quality);
    this.effects.setHalos(this.halos());
    this.npcs = new NPCs(this);
    this.santa = new SantaSleigh(this);
    // (a server that's having a nap takes a minute to wake: the title doesn't wait for it, it finds it later, `findServer`)
    this.online = await Promise.race([this.detectOnline(), new Promise((r) => setTimeout(() => r(NOBODY), 1500))]);
    // every version of the main shader now, on the loading screen, rather than one stall at a time mid-game
    this.ui.loading(0.96, 'Polishing icicles');
    await new Promise((r) => setTimeout(r, 0));
    this.warm = this.renderer.warmPrograms();
    this.ui.loading(1, 'Ready!');
    this.menuEnv = {}; this.menuT = 0; this.game = null; this.fps = 60;
    clearTimeout(window.__late); this.ui.hideLoading();
    this.audio.music('title'); this.audio.band.prepare('home'); // (waits for the first tap: phones only let sound start then)
    this.ui.showTitle();
    // opened from a save link (Settings → Move my progress): ask before bringing it in
    if (/^#save=/.test(location.hash)) { const t = location.hash.slice(6); history.replaceState(null, '', location.pathname + location.search); this.ui.loadSheet(t); }
    // ...or from the Family Pack's thank-you page
    { const m = /^#pass=([\w-]{16,40})$/.exec(location.hash); if (m) { history.replaceState(null, '', location.pathname + location.search); this.ui.codeSheet(m[1]); } }
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); // (please don't clear this game's saves to make room)
    if (this.keepsCopy) navigator.serviceWorker.register('sw.js').catch(() => {});
    window.__snowtopia = this; this.ready = true; this.counts.ready(this.profile.isNew);
    this.rememberSavings();
    this.listen();
    let last = performance.now(), due = 0;
    const loop = (t) => {
      requestAnimationFrame(loop);
      // Settings → Battery saver (on by default on phones): at most 60 frames a second, less heat and battery
      if (this.settings.get('batterySaver')) { const d = paceFrame(t, due, 60); if (d < 0) return; due = d; }
      const ms = t - last; last = t;
      const dt = Math.min(0.05, Math.max(0.001, ms / 1000)); // the game step is capped; the real time isn't
      this.audio.tune(this.game ? 2 : 5); // (the band's instruments, made a little at a time)
      if (this.hold || this.listening) return; // test scripts can hold the clock and step frames themselves (stepFrames)
      this.frame(dt);
      if (this.governor.update(ms)) this.savingsT = t; else if (this.savingsT && t - this.savingsT > 12000) { this.savingsT = 0; this.saveSavings(); }
      if (this.governor.level > 6) this.audio.band.echo(false); // (a device that's struggling does without the hall's echo)
      this.fps = this.governor.fps();
    };
    requestAnimationFrame(loop);
    let away = 0;
    document.addEventListener('visibilitychange', () => { this.governor.pause(); if (document.hidden) away = performance.now(); else if (away && performance.now() - away > 4000) this.listen(); // (Low Power Mode may have been switched since)
      if (document.hidden && this.audio.ctx) this.audio.ctx.suspend(); else if (this.audio.ctx) this.audio.ctx.resume(); });
  }

  // An iPad that needs some savings needs them tomorrow too: it starts with the ones it had settled on (less one, in case
  // things have got better) instead of crawling through the first ten seconds of every visit. Kept with this version of the game and this Graphics choice.
  rememberSavings() {
    if (/[?&]test/.test(location.search)) return;
    try { const q = JSON.parse(localStorage.getItem('snowtopia.savings') || 'null'); if (q && q.v === VERSION && q.q === this.quality && q.n > 1) this.governor.setLevel(q.n - 1); } catch (e) { /* (private window) */ }
  }
  saveSavings() { try { localStorage.setItem('snowtopia.savings', JSON.stringify({ v: VERSION, q: this.quality, n: this.governor.level })); } catch (e) { /* (private window) */ } }
  // how often does the screen ask for a picture when there's nothing to draw? (governor.js; a sixth of a second)
  async listen() {
    if (this.listening || /[?&]test/.test(location.search)) return; this.listening = true; let ms = 16.7;
    try { ms = await screenRate(); if (ms > 25) ms = Math.min(ms, await screenRate(15)); } finally { this.listening = false; this.governor.pause(); }
    this.governor.setScreen(ms);
    if (this.governor.capped && isTouchDevice() && !this.toldCap) { this.toldCap = true; this.ui.toast('This ' + (/iPad|Macintosh/.test(navigator.userAgent) ? 'iPad' : 'device') + ' is saving power, which holds games to ' + Math.round(1000 / ms) + ' frames a second. For smoother play, turn off Low Power Mode in Settings, Battery.', '', 'lowpower'); }
  }
  // Settings → Speed check: what a frame costs, in thousandths of a second, with one thing at a time left out. Each is
  // drawn a few times over with the graphics chip made to finish before the clock stops, so it isn't held to the
  // screen's 60 a second. A photo of the line says what's holding a device up.
  async speedCheck() {
    if (!this.game || this.checking) return null; this.checking = this.hold = true;
    const r = this.renderer, G = this.governor, gl = r.gl, px = new Uint8Array(4), lv = G.level, env = this.game.env, world = this.worldView.root, out = {};
    const wait = () => new Promise((q) => requestAnimationFrame(q));
    const time = async (n = 7) => { const T = []; for (let i = 0; i < n + 2; i++) { await wait(); const t = performance.now(); r.render(this.scene, this.cam, env); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); T.push(performance.now() - t); } return T.slice(2).sort((a, b) => a - b)[n >> 1]; };
    try {
      G.level = 0; G.apply(); out.all = await time(); out.size = [r.sceneW, r.sceneH]; out.draws = r.stats.calls; out.tris = Math.round(r.stats.tris / 1000);
      r.scale = 0.2; out.tiny = await time(); G.apply(); r.noShadows = true; out.noShadows = await time(); G.apply(); r.postAO = 0; r.postBloom = 0; out.plainFinish = await time(); G.apply(); world.visible = false; out.noVillage = await time(); world.visible = true;
      { const T = []; for (let i = 0; i < 30; i++) { const t = performance.now(), keep = this.render; this.render = () => {}; this.frame(1 / 60); this.render = keep; T.push(performance.now() - t); } out.code = T.sort((a, b) => a - b)[15]; }
      G.level = lv; G.apply(); out.now = await time(); out.level = lv;
    } finally { world.visible = true; G.level = lv; G.apply(); this.checking = this.hold = false; G.pause(); }
    return out;
  }

  // Test hook: advance the game by n frames of dt seconds each (with the normal loop held), e.g. to film a
  // snowball's flight frame by frame on a slow software renderer.
  stepFrames(n = 1, dt = 1 / 60) { for (let i = 0; i < n; i++) this.frame(dt); }

  // The soft world (bevelled, rounded scenery) costs about a fifth more triangles in view. Graphics: Low never
  // uses it; on Auto, clearly low-end phones (3 GB of memory or less, or 4 cores or fewer) keep the plain one.
  softWorld() {
    if (this.quality === 'low') return 0;
    if (this.settings.get('quality') !== 'auto' || !isTouchDevice()) return 1;
    const mem = navigator.deviceMemory || 8, cores = navigator.hardwareConcurrency || 8;
    return mem <= 3 || cores <= 4 ? 0 : 1;
  }
  pickQuality() {
    const q = this.settings.get('quality');
    if (q && q !== 'auto' && QUALITY[q]) return q;
    // phones and tablets (iPads included, even with a keyboard attached) start at Medium
    return isTouchDevice() ? 'medium' : 'high';
  }
  applyQuality() {
    this.quality = this.pickQuality();
    const Q = QUALITY[this.quality];
    this.renderer.dprCap = Q.dpr; this.renderer.postBloom = Q.bloom || 0;
    this.renderer.setTaps(tapsOf(Q)); this.renderer.iceDetail = this.quality === 'low' ? 0 : 1; // deep cracks and bubbles in lake ice
    if ((this.renderer.shadowSize || 0) !== Q.shadow) this.renderer.setShadowSize(Q.shadow);
    this.worldView.setQuality(this.quality); if (this.softWorld()) this.worldView.soften(); // (the village's soft, rounded build, if it started out plain)
    this.governor.setLevel(0); // a new Graphics choice starts from its own full look
    this.setQualityBase(Q);
  }
  // What the Graphics level asks for; the governor's savings (if any) go on top.
  setQualityBase(Q) {
    const r = this.renderer;
    r.pixelBudget = isTouchDevice() ? PIXEL_BUDGET[this.quality] || 0 : 0; r.minBudgetDpr = MIN_BUDGET_DPR;
    this.governor.setBase({ scale: Q.scene || 1, post: !!Q.post, postAO: Q.ao || 0, noShadows: false, distMul: 1, lodMul: 1, outMul: 1, postBloom: Q.bloom || 0 });
  }

  halos() {
    const out = [];
    for (const p of this.L.props) {
      if (p.type === 'lamp') { const c = Math.cos(p.rot || 0), s = Math.sin(p.rot || 0); const lx = p.v === 'cane' ? 0.6 : 0; out.push([p.x + lx * c, p.y + (p.v === 'cane' ? 2.62 : 3.15), p.z - lx * s, 2.4, [1, 0.85, 0.55]]); }
      if (p.type === 'campfire') out.push([p.x, p.y + 0.8, p.z, 4.5, p.imp ? [0.5, 0.85, 1] : [1, 0.55, 0.2], 1]);
    }
    out.push([0, this.T.heightAt(0, 0) + 18.7, 0, 6, [1, 0.9, 0.5]]);
    return out.slice(0, 400);
  }

  async detectOnline() {
    const s = await (asked ||= askServer()); asked = null; if (!s || !s.ok) return NOBODY;
    this.newHome = /^https?:\/\/[\w.:-]+$/.test(s.site || '') && s.site !== location.origin ? s.site : ''; // (the game's pages have moved, and this is the old address: Settings, Move my progress)
    if (s.version !== VERSION && this.newer(s.version)) return { ...NOBODY, server: true, contact: s.contact };
    return { available: true, quick: true, publicRooms: true, server: true, rooms: s.rooms, contact: s.contact, shop: s.shop && /^https:\/\//.test(s.shop.link) ? s.shop : null };
  }

  // The saved copy (v0.47, client/sw.js) opens the game at once, so now and then it's an old one: the server says it's on a newer
  // version than we are. The new one's already being saved behind the scenes; as soon as it's all here, start again with it. Never
  // in the middle of playing (this visit plays on this device instead, and changes over on the way back to the title), and never
  // round in circles: once for each version, then we carry on as we are.
  get keepsCopy() { return 'serviceWorker' in navigator && !SOLO_FILE && (!/[?&]test/.test(location.search) || /[?&]copy/.test(location.search)); }
  watchForNewer() { if (!this.keepsCopy) return; const had = !!navigator.serviceWorker.controller; navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) { this.arrived = true; this.changeOver(); } }); }
  newer(v) {
    if (!this.keepsCopy || !navigator.serviceWorker.controller) return false;
    if (!this.stale) {
      try { if (sessionStorage.getItem('snowtopia.newer') === v) return false; } catch (e) { return false; }
      this.stale = v; navigator.serviceWorker.getRegistration().then((r) => r && r.update()).catch(() => {});
      // (it never came? Throw the saved copy away and fetch everything afresh)
      setTimeout(async () => { if (this.arrived) return; this.arrived = true; try { const r = await navigator.serviceWorker.getRegistration(); if (r) await r.unregister(); for (const k of await caches.keys()) if (k.startsWith('snowtopia')) await caches.delete(k); } catch (e) { /* (as we are, then) */ } this.changeOver(); }, 30000);
      this.changeOver();
    }
    return true;
  }
  changeOver() { if (!this.stale || !this.arrived || this.game || (this.ui && this.ui.modalEl)) return; try { sessionStorage.setItem('snowtopia.newer', this.stale); } catch (e) { return; } location.reload(); }

  // The server wasn't there when the game started (no signal, or it was having a nap)? The title asks again, and again
  // every so often while it's up, so Join family turns up by itself. The one-file copy never has one.
  async findServer() {
    if (SOLO_FILE || this.forceSolo || this.canFamily()) return false;
    const n = (this.seek = (this.seek || 0) + 1);
    while (n === this.seek && !this.game) { if (this.stale) { this.changeOver(); await new Promise((r) => setTimeout(r, 1000)); continue; } const o = await this.detectOnline(); if (o.available) { this.online = o; return true; } await new Promise((r) => { const t = setTimeout(r, 15000); addEventListener('online', () => { clearTimeout(t); r(); }, { once: true }); }); }
    return false;
  }

  // ---------- menus ----------
  menuView(kind, ch, cos) {
    this.menuKind = kind; if (kind === 'none' && this.titleScene) this.titleScene.hide();
    if (kind === 'chars') {
      const key = ch + JSON.stringify(cos || {});
      if (this.previewKey !== key) {
        if (this.preview) this.preview.dispose();
        this.preview = new CharacterView(this, { char: ch, cos });
        this.scene.add(this.preview.root);
        this.previewKey = key;
        if (this.previewPet) { this.scene.remove(this.previewPet); this.previewPet = null; }
        if (this.profile.data.pet) { this.previewPet = makePetNode(this, this.profile.data.pet); this.scene.add(this.previewPet); }
        this.preview.playEmote(4);
      }
    } else if (this.preview) { this.preview.dispose(); this.preview = null; this.previewKey = null; if (this.previewPet) { this.scene.remove(this.previewPet); this.previewPet = null; } }
  }

  frame(dt) {
    const t0 = performance.now();
    if (this.game) { this.game.update(dt); if (this.game && this.game.me) this.counts.tick(dt, this.fps); }
    else this.menuFrame(dt);
    // switches between your world and a castle battle wait until the frame is done (not mid-message)
    if (this.pending.length) { const a = this.pending; this.pending = []; for (const f of a) f(); }
    // (frame rate and the automatic quality steps: the loop in boot() and engine/governor.js)
    this.lastFrameMs = performance.now() - t0; // time spent preparing this frame on the CPU (the counter shows it)
    this.cpuMs = (this.cpuMs ?? this.lastFrameMs) * 0.9 + this.lastFrameMs * 0.1;
  }

  menuFrame(dt) {
    this.menuT += dt;
    const env = computeEnv(this.menuPhase ?? 0.9, TITLE_SKY, this.menuT, this.menuEnv);
    pickLights(this.L, env, this.cam, this.menuT);
    const cam = this.cam, T = this.T;
    this.titleScene ||= new TitleScene(this);
    if (this.menuKind === 'chars' && this.preview) {
      this.titleScene.hide(); this.titleScene.solo(dt, env, this.preview, this.previewPet);
    } else {
      this.titleScene.show(); this.titleScene.update(dt, env);
    }
    this.npcs.update(dt, { x: cam.pos[0], z: cam.pos[2] }); if (!this.titleScene.queue.length) this.npcs.fill(5);
    if (this.menuHook) this.menuHook(dt, env); // test scripts (character lineups) hook in here
    this.worldView.update(dt, env, this.effects);
    this.effects.update(dt, env);
    this.santa.update(dt);
    this.render(env);
  }

  render(env) { this.renderer.render(this.scene, this.cam, env); }

  // ---------- sessions ----------
  beginGame(transport, info) {
    if (this.game) this.leaveGame(true);
    this.menuView('none');
    this.audio.unlock();
    this.game = new Game(this);
    this.game.start(transport, info);
    this.ui.showHud(this.game);
    this.effects.setWeather('snow');
  }
  startSolo(mode, bots, extra = {}) { this.counts.add('solo', true); this.beginGame(new LocalTransport({ mode, bots, botLevel: this.settings.get('botLevel') || 'auto', hello: { ...this.hello(this.familyCode()), ...extra } }), { solo: true }); }
  // what we tell a world about ourselves: who we are, and the number of our copy of that world (shared/sim/Keep.js)
  hello(code) { return { ...this.profile.hello(), kr: Worlds.rev(code) }; }

  // ---------- family worlds and castle battles (v0.18) ----------
  // this device's family code (made the first time; Settings → Family code → New code makes another)
  familyCode() {
    let c = this.settings.get('familyCode');
    if (!isFamilyCode(c)) { c = randomFamilyCode(); this.settings.set('familyCode', c); }
    return c;
  }
  // The grown-ups' corner (v0.46, ui/shop.js): null unless the owner has set a shop up. `?shop=preview` shows it early on
  // this device only; `?app=store` (the address an app-store version opens) has no Buy button: those stores want their own.
  shop() {
    const s = this.online && this.online.shop, q = location.search; if (window.__SNOWTOPIA_SINGLE_FILE__) return null;
    if (s) return { ...s, hide: /[?&]app=store/.test(q) }; return this.online && this.online.server && /[?&]shop=preview/.test(q) ? { draft: true, price: '', link: '' } : null;
  }
  tryPack() { this.profile.trial = true; this.forceSolo = true; } // (this device only, this visit only)
  // (a free server that nobody's used for a while takes up to a minute to get going)
  wakes() { return !SOLO_FILE && !this.forceSolo && navigator.onLine !== false && !this.canFamily(); }
  canFamily() { return !!(this.online && this.online.available) && !this.forceSolo; }
  // The one Play button: your family's world. With the game's server there it's a private world on the
  // server under your family code, so family can join you; otherwise the same world on this device only.
  // Opened from the home screen (installed)?
  isApp() { return matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches || navigator.standalone === true; }
  // How this device can install the game: 'prompt' (the browser's own install), 'ios' (Safari's Add to Home
  // Screen, which only the player can do), or null (already installed, or this copy can't be installed, like
  // the one-file version).
  installMode() {
    if (this.isApp() || !this.online || !this.online.server) return null;
    if (installEvt) return 'prompt';
    const ua = navigator.userAgent, ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
    return ios ? 'ios' : null;
  }
  async install() {
    if (!installEvt) return false;
    const e = installEvt; installEvt = null;
    e.prompt();
    let ok = false; try { ok = (await e.userChoice).outcome === 'accepted'; } catch (err) { /* closed */ }
    this.ui.refreshInstall();
    return ok;
  }

  play() {
    this.counts.add('play', true);
    if (this.invite && this.canFamily()) { const c = this.invite; this.invite = null; return this.joinFamily(c); }
    if (this.canFamily()) return this.playWorld(this.familyCode());
    this.startSolo('freeRoam', 0);
  }
  playWorld(code, at) { this.beginGame(new WsTransport(serverUrl(), { t: 'world', code, at, hello: this.hello(code) }), { online: true, world: code, fallbackSolo: true, back: at === 'castle' }); }
  joinFamily(code) {
    this.counts.add('play', true); this.counts.add('family', true);
    // remember families you've played with (for one-tap rejoining)
    const list = (this.settings.get('families') || []).filter((c) => c !== code);
    this.settings.set('families', [code, ...list].slice(0, 4));
    this.beginGame(new WsTransport(serverUrl(), { t: 'join', code, hello: this.hello(code) }), { online: true, world: code, joined: true });
  }
  // off to a battle from the castle circles: online with the ticket the world handed us, or locally with bots
  startMatch(m) {
    const g = this.game; if (!g) return; this.counts.add('battle', true);
    const home = g.connInfo.match ? g.connInfo.match.home : { kind: g.transport.kind, code: g.transport.kind === 'local' ? null : g.code, joined: !!g.connInfo.joined };
    this.ui.transition('Off to Glacier Keep!', (MODES[m.mode] ? MODES[m.mode].name : '') + (m.team ? ' · Team ' + (m.team === 'frost' ? 'Frost' : 'Peppermint') : ''));
    const hello = { ...this.profile.hello(), team: m.team };
    if (m.local || !m.code || home.kind === 'local') this.beginGame(new LocalTransport({ mode: m.mode, bots: 8, botLevel: this.settings.get('botLevel') || 'auto', hello, oneMatch: true }), { solo: true, match: { home: { kind: 'local' } } });
    else this.beginGame(new WsTransport(serverUrl(), { t: 'join', code: m.code, ticket: m.ticket, hello }), { online: true, match: { home } });
  }
  // after a castle battle: back to the circles in the world you came from
  backToWorld() {
    const g = this.game, home = g && g.connInfo.match && g.connInfo.match.home;
    if (!home) return this.leaveGame();
    this.ui.transition('Back to the snow!', '');
    if (home.kind === 'local' || !home.code) this.beginGame(new LocalTransport({ mode: 'freeRoam', bots: 0, botLevel: this.settings.get('botLevel') || 'auto', hello: { ...this.profile.hello(), at: 'castle' } }), { solo: true, back: true });
    else this.playWorld(home.code, 'castle');
  }
  later(f) { this.pending.push(f); }
  leaveGame(silent) {
    if (!this.game) return;
    if (this.game.me && this.game.mode.loot === 'world' && this.game.me.cons) this.profile.syncInventory({ cons: this.game.me.cons, coins: this.game.me.coins });
    this.game.dispose();
    this.game = null;
    this.physics.setArena(false); this.worldView.setArena(false);
    this.input.unlock();
    this.ui.hideHud();
    this.audio.music('title');
    document.querySelectorAll('.horncard').forEach((e) => e.remove());
    if (!silent) { this.ui.showTitle(); this.changeOver(); }
  }
}

const app = new App();
app.boot().catch((e) => {
  console.error(e); if (app.counts) app.counts.note('Starting: ' + (e && e.message), e && e.stack, 'loading');
  // (it used to sit on the loading screen for ever)
  if (app.ui && !app.ui.saidFatal) app.ui.fatal('Something slipped on the ice while the game was starting.', true);
});
