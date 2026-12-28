// One play session: local player prediction, remote interpolation, combat feedback,
// interactions, building, sledding, and the bridge to whichever transport is in use.
import { Node, Material } from '../engine/scene.js';
import { GB } from '../engine/geometry.js';
import { m4, hexToRgb } from '../engine/math3d.js';
import { CharacterView, makePetNode } from './CharacterView.js';
import { Snowballs } from './Snowballs.js';
import { CameraRig, CAM_DIST } from './CameraRig.js';
import { buildPresent, buildPickupRing, buildPet } from '../assets/procedural/items.js';
import { buildPiece, buildCracks } from '../assets/procedural/props.js';
import { SMART, planSteps, planBridge, planBouncer, planFort, smartKey, legCollider } from '../../../shared/sim/smart.js';
import { castBuild, placeNear, pieceCollider, pieceKey, BUILD_REACH } from '../../../shared/sim/build.js';
import { newMover, moveCharacter } from '../../../shared/world/physics.js';
import { ANIM, FLAG, CLIENT_SEND_RATE, DAY_LENGTH, CHARGE_TIME, TEAMS, TRUCE_RADIUS, WORLD_HALF, STAMINA, BLOCK, HEAVY, THAW } from '../../../shared/constants.js';
import { throwFx } from './LauncherFX.js';
import { ExploreView } from './ExploreView.js';
import { DelveView, scrapGeo } from './DelveView.js';
import { RollView } from './RollView.js';
import { HarbourView } from './HarbourView.js';
import { ScoreDirector } from './ScoreDirector.js';
import { Things } from './Things.js';
import { Hints } from './Hints.js';
import { HerdView } from './HerdView.js';
import { DeliveryView } from './DeliveryView.js';
import { WhooshView } from './WhooshView.js';
import { SkyView } from './SkyView.js';
import { MobView } from './MobView.js';
import { HomeView } from './HomeView.js';
import { BuildBatch } from './BuildBatch.js';
import { Worlds } from '../keep.js';
import { isFamilyCode } from '../../../shared/content/family.js';
import { buildChunk } from '../assets/procedural/hollow.js';
import { Guide } from './Guide.js';
import { POCKET_MIN_Y, delveAt } from '../../../shared/world/delves.js';
// where to aim at someone: lower when they're crouching
const sp1 = (m) => Math.hypot(m.vx, m.vz);
const aimY = (p, k = 0.95) => p.anim === ANIM.under ? p.y + 0.3 : p.y + (p.flags & FLAG.crouch ? k * 0.6 : k);
import { CHARACTERS, ABILITIES } from '../../../shared/content/characters.js';
import { LAUNCHERS, CONSUMABLES, BUILD_PIECES, BUILD_MENU, BLOCK_MENU, BATTLE_MENU, FORT, RARITIES, MAX_SNOW, COSMETICS } from '../../../shared/content/items.js';
import { CRIT, CRIT_WORDS, streakName, dayKey } from '../../../shared/content/progression.js';
import { GIFTS, giftText } from '../../../shared/content/road.js';
import { foundFeet } from '../../../shared/content/explore.js';
import { MODES } from '../../../shared/content/modes.js';
import { QUESTS } from '../../../shared/content/quests.js';
import { ballStats, throwCooldown, LAUNCHER_IDS, POWERS, reloadTime, respawnDelay } from '../../../shared/sim/rules.js';
import { BOT_LINES } from '../../../shared/content/quests.js';
import { ballistic, clamp, wrapAngle } from '../../../shared/math.js';
import { getLayout, clampArena } from '../../../shared/world/layout.js';
import { FEAST } from '../../../shared/world/palace.js';
import { PeakView } from './PeakView.js';
import { NORTH } from '../../../shared/constants.js';
import { inCave } from '../../../shared/world/caverns.js';
import { SlopeView } from './SlopeView.js';
import { HockeyView } from './HockeyView.js';
import { AuroraView } from './AuroraView.js';
import { WHOOSH_Y } from '../../../shared/world/whoosh.js';
import { PalaceFlight } from './PalaceFlight.js';
const AT_PARTY = new Set(['santa', 'mrsclaus', 'bjorn', 'grumbleton', 'thunderpaw']);
import { zipPoint, zipLength, ZIP_HANG } from '../../../shared/world/zipline.js';
import { CIRCLES } from '../../../shared/world/castle.js';
import { computeEnv, blendWeather } from '../world/Sky.js';
import { CHAIR } from '../world/WorldView.js';
import { pickLights } from '../world/lights.js';
import { scoreCallouts } from '../ui/battle.js';

const LIFT_SPEED = 7.5; // (the old chairlift up to Snowcap Summit: nearly three times as fast since v0.44)
const pieceGeo = (game, k, grounded) => game.assets.cached('piece:' + k + (grounded ? ':g' : ''), () => { const g = new GB(); buildPiece(g, k, grounded); return g.smoothNormals(60); });

export class Game {
  constructor(app) {
    Object.assign(this, { app, r: app.renderer, assets: app.assets, audio: app.audio, ui: app.ui, profile: app.profile, settings: app.settings, input: app.input, scene: app.scene, cam: app.cam, world: app.physics, world_view: app.worldView, mats: app.mats, effects: app.effects, npcs: app.npcs });
    this.L = getLayout();
    this.snowballs = new Snowballs(this);
    this.rig = new CameraRig(this.cam, this.world);
    this.rig.fp = !!this.settings.get('firstPerson');
    this.setCamDist(this.settings.get('camDist'), false);
    this.players = new Map(); this.ents = new Map(); this.objViews = {};
    this.me = null; this.mode = MODES.freeRoam; this.code = ''; this.state = 'playing';
    this.serverTime = 0; this.timeAt = performance.now(); this.dayOffset = 0; this.weather = 'snow';
    this.scores = { peppermint: 0, frost: 0 }; this.timeLeft = 0; this.board = [];
    this.shards = new Set(); this.treeLit = false; this.quests = {};
    this.sendT = 0; this.env = {}; this.ping = 0; this.pingT = 0;
    this.openTried = new Map(); this.prompt = null; this.aimTarget = null;
    this.alive = true; this.ended = false;
    this.ghostMat = new Material({ transparent: true, alpha: 0.55, castShadow: false, depthWrite: false, toon: 0, rim: 1 });
    this.explore = new ExploreView(this);
    this.delve = new DelveView(this); this.flight = new PalaceFlight(this);
    this.guide = new Guide(this); this.hints = new Hints(this); this.saved = []; this.savedT = 0;
    this.roll = new RollView(this);
    this.mobs = new MobView(this);
    this.harbour = new HarbourView(this);
    this.herd = new HerdView(this); this.sky = new SkyView(this); this.whoosh = new WhooshView(this); this.delivery = new DeliveryView(this); this.score = new ScoreDirector(this); this.things = new Things(this); this.peak = new PeakView(this); this.ski = new SlopeView(this); this.hockey = new HockeyView(this); this.falls = new AuroraView(this); this.home = new HomeView(this);
    this.batch = new BuildBatch(this, (k, g) => pieceGeo(this, k, g));
  }

  start(transport, info) {
    this.transport = transport; this.connInfo = info || {};
    transport.onMessage = (m) => this.onMessage(m);
    transport.onStatus = (s) => {
      this.ui.connection(s);
      if ((s.state === 'closed' || s.state === 'error') && !this.me) this.failed('Could not reach the server.');
    };
  }
  // couldn't get in: your own world falls back to playing on this device, a battle sends you back to your
  // world, anything else back to the title
  failed(msg) {
    if (this.failedOnce) return; this.failedOnce = true;
    const info = this.connInfo, app = this.app;
    if (info.fallbackSolo) { this.ui.toast(msg + ' Playing on this device for now.', 'bad'); app.later(() => app.startSolo('freeRoam', 0, info.back ? { at: 'castle' } : {})); }
    else if (info.match) { this.ui.toast(msg, 'bad'); app.later(() => app.backToWorld()); }
    else { this.ui.toast(msg, 'bad'); app.later(() => app.leaveGame()); }
  }

  send(m) { if (this.transport) this.transport.send(m); }
  get now() { return this.serverTime + (performance.now() - this.timeAt) / 1000; }

  // ---------------- messages ----------------
  onMessage(m) {
    const h = this['on_' + m.t];
    if (h) h.call(this, m);
  }

  on_welcome(m) {
    for (const id of [...this.players.keys()]) this.removePlayer(id);
    for (const id of [...this.ents.keys()]) this.removeEnt(id);
    this.mode = MODES[m.mode] || MODES.freeRoam; this.code = m.code; this.state = m.state;
    this.world.setArena(!!this.mode.arena); this.world_view.setArena(!!this.mode.arena); this.overtime = !!m.ot;
    this.serverTime = m.time; this.timeAt = performance.now(); this.dayOffset = m.day; this.weather = m.weather;
    this.effects.setWeather(m.weather);
    this.scores = m.scores; this.timeLeft = m.timeLeft; this.round = m.round;
    for (const p of m.players) this.addPlayer(p, p.id === m.you);
    this.me = this.players.get(m.you);
    this.me.isMe = true;
    this.me.m = newMover(m.pos[0], m.pos[1], m.pos[2]);
    this.me.yaw = m.yaw; this.rig.yaw = m.yaw;
    Object.assign(this.me, { charge: 0, lastThrow: -9, seq: 0, reloadT: 0, abilityCd: 0, eff: {}, sendT: 0, building: null, riding: null, zip: null, scoopT: 0, snowPred: 0, slideT: 0, knock: null });
    this.applyInv(m.inv);
    for (const e of m.ents) { this.addEnt(e); const r = this.ents.get(e.id); if (r) r.t = 9; } // (what's already there doesn't build itself again)
    for (const c of this.L.chests) this.world_view.setChestOpen(c.id, m.chests.includes(c.id), true);
    this.things.welcome(m);
    for (const p of this.L.presents) this.world_view.setPresentAlive(p.id, !m.presents.includes(p.id) && this.mode.loot === 'world');
    this.shards = new Set(m.shards); this.treeLit = m.treeLit; this.world_view.setTreeLit(m.treeLit);
    this.refreshCollectibles();
    this.setObjectives(m.obj || []);
    this.explore.welcome(m.ex);
    this.delve.welcome(m.dv);
    this.roll.welcome(m.ro); this.harbour.welcome(); this.herd.welcome(); this.sky.welcome(); this.whoosh.welcome(); this.delivery.welcome(); this.ski.welcome(); this.hockey.welcome(m.hk); this.falls.welcome(m.au);
    this.home.welcome(m.ho);
    this.ui.irisIn();
    this.ui.onWelcome(this, m);
    if (m.token) this.app.sessionToken = { code: m.code, token: m.token, id: m.you };
    this.score.welcome();
  }

  addPlayer(p, isMe) {
    if (this.players.has(p.id)) this.removePlayer(p.id);
    const view = new CharacterView(this, p);
    this.scene.add(view.root);
    const rec = { info: p, id: p.id, view, buf: [], x: 0, y: 0, z: 0, yaw: 0, pitch: 0, anim: 0, flags: 0, warmth: p.warmth, max: p.max, frozen: p.frozen, weapon: p.weapon, speed: 0, team: p.team, isMe };
    view.setLauncher(p.weapon || 'snowball');
    if (p.ps !== undefined) view.setFreezePose(p.ps);
    if (p.pet) { rec.pet = makePetNode(this, p.pet); this.scene.add(rec.pet); rec.petPos = [0, 0, 0]; }
    this.players.set(p.id, rec);
    this.ui.playerAdded(rec);
    return rec;
  }
  removePlayer(id) {
    const p = this.players.get(id);
    if (!p) return;
    p.view.dispose(); if (p.pet) this.scene.remove(p.pet);
    this.players.delete(id); this.ui.playerRemoved(p);
  }
  // someone changed their outfit (the Backpack): new hat, scarf, trail, finisher, title or pet
  on_cos(m) {
    const p = this.players.get(m.id); if (!p) return;
    p.info.cos = m.cos || {};
    if (!p.info.chief) p.view.setCosmetics(p.info.cos, p.team);
    if ((p.info.pet || null) !== (m.pet || null)) {
      if (p.pet) { this.scene.remove(p.pet); p.pet = null; }
      p.info.pet = m.pet || null;
      if (m.pet) { p.pet = makePetNode(this, m.pet); this.scene.add(p.pet); p.petPos = [p.x, p.y, p.z]; }
    }
    if (!p.isMe) { this.ui.playerRemoved(p); this.ui.playerAdded(p); }
  }
  // ask the server to wear something else (it checks you own it)
  setOutfit(cos, pet) { this.send({ t: 'cos', cos, pet }); }
  on_pj(m) { this.addPlayer(m.p, false); if (!m.p.bot && !m.p.imp) this.ui.feed(m.p.name + ' joined'); }
  on_pl(m) { const p = this.players.get(m.id); if (p && !p.info.bot && !p.info.imp) this.ui.feed(p.info.name + ' left'); this.removePlayer(m.id); }

  on_s(m) {
    this.serverTime = m.tm; this.timeAt = performance.now();
    if (m.tl !== undefined) this.timeLeft = m.tl;
    if (m.sc) this.scores = m.sc;
    for (const row of m.p) {
      const p = this.players.get(row[0]);
      if (!p) continue;
      const wasFrozen = p.frozen;
      p.warmth = row[8];
      p.flags = row[7];
      if (p.isMe) {
        // frozen/thawed/respawn events are authoritative for me; the snapshot only repairs a missed event
        const sv = row[6] === ANIM.frozen;
        if (sv !== p.frozen) { p.frzMismatch = (p.frzMismatch || 0) + 1; if (p.frzMismatch >= 3) { p.frozen = sv; this.ui.frozen(sv); p.frzMismatch = 0; } }
        else p.frzMismatch = 0;
        if (wasFrozen && !p.frozen) this.me.m.vy = 0;
        continue;
      }
      { const last = p.buf[p.buf.length - 1], g = last ? m.tm - last[9] : 0; if (g > 0 && g < 1.5) p.gap = p.gap === undefined ? g : p.gap + (g - p.gap) * (g > p.gap ? 0.7 : 0.25); } // (how often we hear about them: somebody far off, less often)
      p.buf.push(row.slice(1).concat(m.tm));
      if (p.buf.length > 30) p.buf.shift();
      p.frozen = row[6] === ANIM.frozen;
      const w = LAUNCHER_IDS[row[9]];
      if (w && w !== p.weapon) { p.weapon = w; p.view.setLauncher(w); }
    }
  }

  on_th(m) {
    const p = this.players.get(m.id);
    if (!p) return;
    this.snowballs.spawn(m.id, p.info.char, m.s, m.w, m.o, m.v, m.c, m.pw);
    p.view.onThrow(m.h === -1 ? -1 : 1, m.c);
    throwFx(this, m.w, m.o, m.v, +m.c || 0, false);
    if (LAUNCHERS[m.w] && LAUNCHERS[m.w].stream) p.sprayAt = this.now; // (its roar: blowerSound)
  }

  // The Snow Blower's roar: one loop, as loud as the nearest one spraying (yours at full volume).
  blowerSound() {
    let lv = this.now - (this.mySprayAt ?? -9) < 0.15 ? 1 : 0;
    const me = this.me && this.me.m;
    if (me) for (const p of this.players.values()) {
      if (p.isMe || !(this.now - (p.sprayAt ?? -9) < 0.2)) continue;
      lv = Math.max(lv, 0.75 * clamp(1 - Math.hypot(p.x - me.x, p.z - me.z) / 28, 0, 1));
    }
    this.audio.blower(lv);
  }

  // Game feel helpers. A kick is a quick nudge of the view (it springs back); punch widens (+) or narrows (-)
  // the view for a moment. Both are off with Reduced Motion.
  kick(p = 0.5, y = 0, fov = 0) { if (this.app.settings.get('reducedMotion')) return; this.rig.kick(p, y); if (fov) this.rig.punch(fov); }
  // Every snowball burst lands here: big ones close to you shake the camera a little.
  onImpact(x, y, z, size, b) {
    const me = this.me; if (!me || !me.m || !size) return;
    const d = Math.hypot(x - me.m.x, y - me.m.y, z - me.m.z);
    if (size >= 1.5 && d < 10 && !this.app.settings.get('reducedMotion')) this.rig.shake(0.05 * size * (1 - d / 10), 0.18);
  }
  // Who a character looks at (v0.21): the nearest other person within 9 m who isn't right behind them (their
  // head height), or null. You look where you're aiming while you aim.
  lookFor(p, x, z, yaw) {
    let best = null, bd = 9;
    for (const q of this.players.values()) {
      if (q === p) continue;
      const qp = this.posOf(q), d = Math.hypot(qp[0] - x, qp[2] - z);
      if (d < bd && Math.abs(wrapAngle(Math.atan2(qp[0] - x, qp[2] - z) - yaw)) < 2.0) { bd = d; best = [qp[0], qp[1] + (q.view.height || 1.5) * 0.9, qp[2]]; }
    }
    return best;
  }
  // where a player is right now (you: your predicted position)
  posOf(p) { return p.isMe && this.me && this.me.m ? [this.me.m.x, this.me.m.y, this.me.m.z] : [p.x, p.y, p.z]; }
  headOf(p) { if (!p || !this.players.has(p.id)) return null; const q = this.posOf(p); q[1] += (p.view.height || 1.5) + 0.12; return q; }

  on_hit(m) {
    const ball = this.snowballs.balls.get(m.b) || this.snowballs.recent.get(m.b);
    const heavy = !!(ball && ball.c >= HEAVY.charge && ball.w !== 'popper');
    if (m.f !== 'parry') this.snowballs.pop(m.b, m.x, m.y, m.z, true);
    const v = this.players.get(m.id);
    if (v) {
      // the hit pushes the body the way the snowball was flying (v0.21); a stream only buffets
      if (m.d > 0 || m.f === 'block' || m.f === 'guardbreak') {
        let fx = ball ? ball.vx : 0, fz = ball ? ball.vz : 0;
        if (!ball) { const by = this.players.get(m.by), q = this.posOf(v); if (by) { const bp = this.posOf(by); fx = q[0] - bp[0]; fz = q[2] - bp[2]; } }
        v.view.onHit(fx, fz, m.cr ? 1.5 : heavy ? 1.4 : m.d >= 26 ? 1.15 : 1, !!m.s);
      }
      if (m.wa !== undefined) v.warmth = m.wa;
    }
    const meHit = this.me && m.id === this.me.id, byMe = this.me && m.by === this.me.id; if (meHit || byMe) this.score.hit(m, meHit);
    if (m.f === 'cookie' || m.f === 'mound') { this.mobs.onHit(m, v, byMe, ball); return; }
    if (v && m.d > 0) v.hurt = true;
    if (m.s) { this.streamHitFx(m, v, meHit, byMe); return; }
    if (m.st !== undefined && meHit) this.me.stamina = m.st;
    if (m.f === 'block' || m.f === 'guardbreak' || m.f === 'parry') { this.onBlockHit(m, v, meHit, byMe, ball); return; }
    // head bonks: cartoon stars circle the bonked head (everyone sees them)
    if (m.d > 0 && m.cr === 'head' && v) this.effects.stars.orbit(() => this.headOf(v), 4, [1, 0.85, 0.3], 1.5, 0.38, 0.1);
    if (meHit) {
      if (m.d > 0) {
        this.rig.shake(m.cr ? 0.4 : heavy ? 0.35 : 0.25, 0.25); this.ui.hurt(m); this.ui.splat(m); this.audio.play('ouch', { vol: 0.8, char: this.me.info.char });
        // the view flinches away from where the snowball came from
        const by = this.players.get(m.by); let side = 0;
        if (by) side = Math.sin(wrapAngle(Math.atan2(by.x - this.me.m.x, by.z - this.me.m.z) - this.rig.yaw));
        this.kick(m.cr || heavy ? 0.9 : 0.5, -side * (m.cr || heavy ? 0.9 : 0.5), m.cr ? -3 : 0);
        if (m.cr) { this.ui.float(m.cr === 'head' ? 'Bonked!' : 'Ouch!', m.x, m.y + 0.8, m.z, '#ffb3b3'); this.audio.play(m.cr === 'head' ? 'bonk' : 'crit', { vol: 0.6, pitch: 0.8 }); }
      }
      else if (m.f === 'dodge') { if (!(this.lastPdT > performance.now() - 1500)) this.ui.pop('Dodged!', 'dodge'); this.audio.play('jump2', { vol: 0.4 }); }
      else if (m.f === 'truce') this.ui.float('Cocoa Truce Zone', m.x, m.y + 1.2, m.z, '#ffd27a');
      else if (m.f === 'shield') this.ui.float('Blocked!', m.x, m.y + 1, m.z, '#ffb3d9');
    }
    if (byMe && v) {
      if (m.d > 0) {
        // combo: quick hits in a row ring higher and higher
        this.combo = this.now - (this.lastHitT || -9) < 2.6 ? (this.combo || 0) + 1 : 1; this.lastHitT = this.now;
        const big = m.d >= 26 || heavy;
        if (m.cr) {
          // critical hit: a split-second freeze-frame, the view punches in, a gold flash round the screen,
          // chunky 3D stars burst out, a big stamped word, and a layered "BONK!"
          this.ui.hitmarker('crit');
          this.ui.float((CRIT_WORDS[m.cr] || 'CRIT!') + ' -' + m.d, m.x, m.y + 0.7, m.z, m.cr === 'counter' ? '#9ef0ff' : '#ffd23f', 'crit');
          this.audio.play(m.cr === 'head' ? 'bonk' : m.cr === 'counter' ? 'counter' : 'crit', { vol: 0.8, pitch: 1 + Math.min(0.4, (this.combo - 1) * 0.06) });
          if (m.cr === 'head') this.audio.play('crit', { vol: 0.45, pitch: 1.1 });
          const cc = m.cr === 'counter' ? [[0.6, 0.92, 1], [1, 1, 1]] : [[1, 0.82, 0.25], [1, 0.95, 0.6]];
          this.effects.critBurst(m.x, m.y, m.z, cc[0]);
          this.effects.starBurst(m.x, m.y + 0.2, m.z, cc, 8, 6.5, 0.15, 0.7);
          this.ui.flash(m.cr === 'counter' ? 'pdodge' : 'crit');
          this.rig.shake(0.18, 0.18); this.hitStop(0.1); this.kick(0.9, 0, -4);
          if (navigator.vibrate && this.ui.isTouch) try { navigator.vibrate([12, 30, 18]); } catch (e) { /* ignore */ }
          this.track('crits'); if (m.cr === 'head') this.track('bonks'); if (m.cr === 'counter') this.track('counters');
        } else {
          this.ui.hitmarker(heavy ? 'heavy' : big);
          this.ui.float((heavy ? 'WHUMP! ' : big ? 'SPLAT! ' : '') + '-' + m.d, m.x, m.y + 0.6, m.z, big ? '#ffe27a' : '#ffffff', big);
          this.audio.play('ding', { vol: 0.5, pitch: 1 + Math.min(0.6, (this.combo - 1) * 0.09) });
          if (heavy) { this.hitStop(0.06); this.kick(0.8, 0, -2.5); this.rig.shake(0.12, 0.14); }
          else { if (!ball || ball.w !== 'popper') this.kick(big ? 0.45 : 0.25, 0, big ? -1.2 : -0.6); if (big) this.rig.shake(0.08, 0.12); }
          this.effects.sparkle(m.x, m.y, m.z, [1, 1, 1], big ? 18 : 8, big ? 1.2 : 0.7);
        }
        if (this.combo >= 3) this.ui.float('Combo x' + this.combo, m.x, m.y + 1.6, m.z, '#9ef0ff', true);
      }
      else if (m.f === 'dodge') this.ui.float('Dodged', m.x, m.y + 1.2, m.z, '#9ef0ff');
      else if (m.f === 'truce') this.ui.float('Truce zone', m.x, m.y + 1.2, m.z, '#ffd27a');
      else if (m.f === 'friend') this.ui.float('Teammate!', m.x, m.y + 1.2, m.z, '#a8e6ff');
      else if (m.f === 'shield') this.ui.float('Blocked', m.x, m.y + 1.2, m.z, '#ffb3d9');
    }
    if (m.d > 0) this.audio.play('splat', { pos: [m.x, m.y, m.z], vol: 0.55 });
  }

  // A puff of a Snow Blower's spray landed (m.s). It hits many times a second, so it doesn't get a snowball's
  // fanfare each time: the damage numbers add up and show a few times a second, the ding and the hit marker
  // come once a burst (and the combo counts a burst as one hit), and being sprayed is a squint and a shove.
  streamHitFx(m, v, meHit, byMe) {
    if (!v) return;
    const now = this.now, S = (v.spray ||= { d: 0, t: -9, at: -9, burst: -9 });
    if (now - S.at > 0.45) S.burst = now; // a new burst on this person
    S.at = now;
    if (m.st !== undefined && meHit) this.me.stamina = m.st;
    if (m.d > 0) S.d += m.d;
    if (meHit && m.d > 0) {
      if (S.burst === now) { this.audio.play('ouch', { vol: 0.55, char: this.me.info.char }); this.ui.hurt(m); }
      if (Math.random() < 0.25) this.rig.shake(0.05, 0.1);
    }
    if (meHit && m.f === 'guardbreak') { this.ui.pop('Guard broken!', 'dodge'); this.rig.shake(0.3, 0.25); this.me.guardBreakUntil = performance.now() / 1000 + BLOCK.breakT; this.audio.play('crumble', { vol: 0.6 }); }
    if (byMe && m.d > 0 && S.burst === now) {
      this.combo = now - (this.lastHitT || -9) < 2.6 ? (this.combo || 0) + 1 : 1;
      this.ui.hitmarker(false);
      this.audio.play('ding', { vol: 0.4, pitch: 1 + Math.min(0.6, (this.combo - 1) * 0.09) });
      if (this.combo >= 3) this.ui.float('Combo x' + this.combo, m.x, m.y + 1.6, m.z, '#9ef0ff', true);
    }
    if (byMe && m.d > 0) this.lastHitT = now;
    // the numbers: what's piled up since the last one, every 0.4 s (yours to see, or when you're the one in it)
    if ((byMe || meHit) && S.d > 0 && now - S.t > 0.4) {
      this.ui.float((m.f === 'block' ? 'Blocked -' : '-') + S.d, m.x, m.y + 0.6, m.z, meHit ? '#ffb3b3' : m.f === 'block' ? '#b9c6ea' : '#ffffff');
      S.d = 0; S.t = now;
    }
    if (byMe && !(m.d > 0) && m.f && now - (S.f || -9) > 1.2) {
      S.f = now;
      const txt = { dodge: 'Dodged', truce: 'Truce zone', friend: 'Teammate!', shield: 'Blocked' }[m.f];
      if (txt) this.ui.float(txt, m.x, m.y + 1.2, m.z, m.f === 'friend' ? '#a8e6ff' : '#9ef0ff');
    }
    if (m.d > 0 && now - (S.snd || -9) > 0.22) { S.snd = now; this.audio.play('poof', { pos: [m.x, m.y, m.z], vol: 0.3, pitch: 1.1 + Math.random() * 0.3 }); }
  }

  // A snowball met raised mittens: a block (a little chip damage, some stamina), a guard break, or a perfect block.
  onBlockHit(m, v, meHit, byMe, ball) {
    const pos = [m.x, m.y, m.z];
    if (m.f === 'parry') {
      // a perfect block swats the snowball away: it bursts into a spray of ice that flies back the way it came
      this.snowballs.balls.delete(m.b);
      const bx = ball ? -ball.vx : 0, bz = ball ? -ball.vz : 0, bl = Math.hypot(bx, bz) || 1, floor = this.effects.floorAt(m.x, m.y, m.z);
      for (let i = 0; i < 14; i++) this.effects.chunks.add(m.x, m.y, m.z, (bx / bl) * (3 + Math.random() * 4) + (Math.random() - 0.5) * 3, 1.5 + Math.random() * 3, (bz / bl) * (3 + Math.random() * 4) + (Math.random() - 0.5) * 3, 0.05 + Math.random() * 0.05, [0.85, 0.95, 1.05], { floor, stretch: 1.4 });
      this.effects.starBurst(m.x, m.y, m.z, [[0.6, 0.92, 1], [1, 1, 1]], 6, 5, 0.12, 0.55);
      this.effects.flash(m.x, m.y, m.z, 1.4, [0.75, 0.93, 1]);
      this.audio.play('clink', { pos, vol: 0.9 });
    } else {
      this.snowballs.pop(m.b, m.x, m.y, m.z, true);
      this.audio.play('thump', { pos, vol: 0.8 });
    }
    if (meHit) {
      if (m.f === 'parry') {
        this.ui.pop('PERFECT BLOCK!', 'pdodge'); this.ui.flash('pdodge'); this.audio.play('pdodge', { vol: 0.7, pitch: 1.2 });
        this.counterUntil = this.now + 3; this.slowMo(0.3); this.track('parries'); this.lastPdT = performance.now();
        this.effects.critBurst(m.x, m.y, m.z, [0.7, 0.95, 1]); this.kick(0.5, 0, -2);
      } else if (m.f === 'guardbreak') {
        this.ui.pop('Guard broken!', 'dodge'); this.rig.shake(0.3, 0.25); this.me.guardBreakUntil = performance.now() / 1000 + BLOCK.breakT;
        this.audio.play('crumble', { vol: 0.6 });
      } else { this.ui.pop('Blocked!', 'dodge'); this.rig.shake(0.1, 0.12); this.track('blocks'); }
      if (navigator.vibrate && this.ui.isTouch) try { navigator.vibrate(15); } catch (e) { /* ignore */ }
    }
    if (byMe && v) {
      this.ui.float(m.f === 'parry' ? 'Parried!' : m.f === 'guardbreak' ? 'Guard broken! -' + m.d : 'Blocked -' + m.d, m.x, m.y + 0.9, m.z, m.f === 'guardbreak' ? '#ffe27a' : '#b9c6ea');
      this.ui.hitmarker(false);
    }
  }
  on_sta(m) {
    if (!this.me) return;
    this.me.stamina = m.v;
    if (m.tired && performance.now() - (this.tiredT || 0) > 1800) { this.tiredT = performance.now(); this.ui.pop('Too tired to dodge!', 'dodge'); this.ui.staminaFlash(); }
  }

  on_frz(m) {
    const v = this.players.get(m.id), by = this.players.get(m.by);
    if (!v) return;
    v.frozen = true; v.thawV = 0; v.wigs = 0; v.frozenAt = performance.now();
    if (m.ps !== undefined) v.view.setFreezePose(m.ps);
    const vp = this.posOf(v);
    this.audio.play('freeze', { pos: vp }); this.audio.play('crackle', { pos: vp, vol: 0.7 });
    this.effects.frostBurst(vp[0], vp[1], vp[2], v.view.height || 1.6);
    // the freezer's finisher (cosmetic) plays over the frozen player
    const fin = by && by.info.cos && COSMETICS[by.info.cos.fin];
    this.effects.finisher(fin ? fin.fx : null, v.isMe ? this.me.m.x : v.x, v.isMe ? this.me.m.y : v.y, v.isMe ? this.me.m.z : v.z);
    if (v.isMe) this.myStreak = 0;
    if (v.info.chief) this.ui.banner('Imp Chief frozen!', by ? (by.isMe ? 'You did it! Grab the treasure' : by.info.name + ' did it!') : '');
    if (by && by.isMe && !v.isMe) {
      this.myStreak = (this.myStreak || 0) + 1; this.track('bestStreak', this.myStreak, true);
      if (v.info.chief) { this.track('chiefs'); this.track('imps'); } else if (v.info.char === 'imp' || v.info.char === 'knight') this.track('imps'); else if (!v.info.imp) this.track('freezes');
    }
    if (!v.info.imp || (by && by.isMe)) this.ui.feed((by ? by.info.name : 'The cold') + ' ❄ ' + v.info.name, by && by.isMe ? 'good' : v.isMe ? 'bad' : '');
    if (this.mode.teams) this.ui.kfeed(by, v);
    if (v.isMe) { this.endScope(); if (this.me.zip) { this.me.zip = null; if (this.world_view.trolley) this.world_view.trolley.visible = true; } this.me.m.sled = false; this.me.riding = null; this.me.wiggles = 0; this.me.charge = 0; this.cancelBuild(); this.ui.frozen(true, this.mode.respawn); }
    if (by && by.isMe && !v.isMe) {
      this.streak = this.now - (this.lastFreezeT || -99) < 8 ? (this.streak || 0) + 1 : 1; this.lastFreezeT = this.now;
      const words = ['', 'Frozen!', 'Double freeze!', 'Triple freeze!', 'Super freeze!', 'Blizzard!'];
      this.ui.pop(words[Math.min(this.streak, 5)], this.streak > 1 ? 'streak' : 'freeze');
      this.effects.sparkle(v.x, v.y + 1.2, v.z, [0.6, 0.9, 1], 24, 2.2);
      if (navigator.vibrate && this.ui.isTouch) try { navigator.vibrate([20, 40, 30]); } catch (e) { /* ignore */ }
    }
  }
  on_wg(m) {
    const v = this.players.get(m.id); if (!v || !v.view) return;
    v.view.wiggle(); v.wigs = (v.wigs || 0) + 1;
    if (v.wigs % 2 === 0 && Math.hypot(v.x - this.cam.pos[0], v.z - this.cam.pos[2]) < 40) { this.effects.chips(v.x, v.y, v.z, 2); this.audio.play('crunch', { pos: [v.x, v.y, v.z], vol: 0.3, pitch: 1.5 + Math.random() * 0.3 }); }
  }
  // how a thaw is going (0..100), straight from the server
  on_thp(m) { const v = this.players.get(m.id); if (v) { v.thawV = m.v / 100; v.thawAt = performance.now(); } }
  on_thw(m) {
    const v = this.players.get(m.id), by = this.players.get(m.by);
    if (!v) return;
    v.frozen = false; v.thawV = 0;
    const vp = this.posOf(v), h = v.view.height || 1.6;
    // the ice shatters, and the freed player shakes it off with a happy hop
    this.effects.shatter(vp[0], vp[1], vp[2], h);
    this.audio.play('shatter', { pos: vp }); this.audio.play('thaw', { pos: vp, vol: 0.7 });
    v.view.playEmote(6);
    if (!by) { if (v.isMe) this.ui.frozen(false); return; }
    // friends who did it: a little celebration (a cheer, confetti), and everyone who helped shares the credit
    const helpers = (m.hs || [m.by]).map((id) => this.players.get(id)).filter(Boolean);
    const team = helpers.length > 1, iHelped = helpers.some((q) => q.isMe);
    for (const q of helpers) { if (!q.isMe || !(this.me.m && Math.hypot(this.me.m.vx, this.me.m.vz) > 1)) q.view.playEmote(4); }
    this.effects.confetti(vp[0], vp[1] + h + 0.3, vp[2], [[1, 0.55, 0.3], [1, 0.85, 0.3], [1, 0.4, 0.5], [0.5, 0.85, 1]], team ? 34 : 22, 2.5, 4);
    this.effects.starBurst(vp[0], vp[1] + h * 0.6, vp[2], [[1, 0.75, 0.3], [1, 0.9, 0.5]], team ? 8 : 5, 4, 0.12, 0.8);
    const names = helpers.map((q) => (q.isMe ? 'You' : q.info.name));
    this.ui.feed((names.length > 1 ? names.slice(0, -1).join(', ') + ' & ' + names[names.length - 1] : names[0]) + ' thawed ' + (v.isMe ? 'you' : v.info.name), iHelped || v.isMe ? 'good' : '');
    if (iHelped && !v.isMe) {
      this.track('thaws'); if (team) this.track('teamThaws');
      this.ui.pop(team ? 'TEAM RESCUE!' : 'RESCUE!', 'rescue'); this.audio.play('rescue', { vol: 0.8 });
      if (navigator.vibrate && this.ui.isTouch) try { navigator.vibrate([10, 30, 10]); } catch (e) { /* ignore */ }
    }
    if (v.isMe) {
      this.ui.frozen(false); this.ui.pop('FREE!', 'free'); this.ui.flash('warm');
      this.ui.banner(names.join(' & ') + (names.length > 1 ? ' saved you!' : ' saved you!'), 'Snowball friends forever');
      this.audio.play('rescue', { vol: 0.6, pitch: 1.12 });
    }
  }
  on_spn(m) {
    const v = this.players.get(m.id);
    if (!v) return;
    // waited it out: the ice bursts where they stood, and they pop back in at base
    if (v.frozen) { const q = this.posOf(v); this.effects.shatter(q[0], q[1], q[2], v.view.height || 1.6); this.audio.play('shatter', { pos: q, vol: 0.7 }); }
    v.frozen = false; v.warmth = m.w; v.thawV = 0;
    if (v.isMe) { this.me.m = newMover(m.p[0], m.p[1], m.p[2]); this.ui.frozen(false); this.effects.sparkle(m.p[0], m.p[1] + 1, m.p[2], [1, 1, 1], 20); }
    else { v.buf = []; v.x = m.p[0]; v.y = m.p[1]; v.z = m.p[2]; }
  }
  on_cor(m) { if (this.me) { this.me.m.x = m.p[0]; this.me.m.y = m.p[1]; this.me.m.z = m.p[2]; this.me.m.vx = this.me.m.vz = 0; } }
  on_kb(m) {
    if (!this.me) return;
    // a Snow Blower's push: blown along a little, feet still on the snow (the server sends one every 0.15 s)
    if (m.s) { if (this.me.m && !this.me.frozen) { this.me.m.vx += m.v[0]; this.me.m.vz += m.v[2]; } return; }
    this.me.knock = m.v; this.rig.shake(0.4, 0.3);
  }
  on_inv(m) { this.applyInv(m); }
  applyInv(m) {
    const me = this.me; if (!me || !m) return;
    me.weapon = m.w; me.weapons = m.ws; me.ammo = { ...m.ammo }; me.cons = m.cons; me.snow = m.snow; me.coins = m.coins; me.snowPred = 0;
    me.view.setLauncher(me.weapon);
    if (this.mode.loot === 'world') this.profile.syncInventory(m);
  }
  on_snow(m) { if (this.me) { this.me.snow = m.n; this.me.snowPred = 0; } }
  on_ab(m) { if (this.me) { this.me.abilityCd = m.cd; this.me.abilityMax = m.cd; } }
  on_eff(m) {
    const v = this.players.get(m.id); if (!v) return;
    if (m.wa !== undefined) v.warmth = m.wa;
    const pos = v.isMe ? [this.me.m.x, this.me.m.y, this.me.m.z] : [v.x, v.y, v.z];
    if (m.k === 'cocoa') { this.effects.sparkle(pos[0], pos[1] + 1.2, pos[2], [1, 0.75, 0.5], 14, 0.6); this.audio.play('slurp', { pos }); }
    if (m.k === 'candy') { this.effects.sparkle(pos[0], pos[1] + 1, pos[2], [1, 0.3, 0.4], 18); this.audio.play('zoom', { pos }); }
    if (m.k === 'mallow') this.audio.play('boing', { pos });
    if (m.k === 'frenzy' || m.k === 'leap' || m.k === 'slide' || m.k === 'trap' || m.k === 'fort' || m.k === 'icefan') this.audio.play('ability', { pos, pitch: { frenzy: 1.2, leap: 1.0, slide: 0.9, trap: 0.8, fort: 0.7 }[m.k] });
    if (m.k === 'slow' && m.src === 'drift') {
      // snowed in: powder heaps up round their boots
      this.effects.puff(pos[0], pos[1] + 0.1, pos[2], 0.7, 10);
      for (let i = 0; i < 8; i++) { const a = Math.random() * 6.28, r = 0.25 + Math.random() * 0.25; this.effects.chunks.add(pos[0] + Math.cos(a) * r, pos[1] + 0.3, pos[2] + Math.sin(a) * r, Math.cos(a) * 0.5, 0.5 + Math.random(), Math.sin(a) * 0.5, 0.06 + Math.random() * 0.05, [1.15, 1.18, 1.25], { floor: pos[1], life: 1.2 }); }
      if (v.isMe && performance.now() - (this.driftToastT || 0) > 4000) { this.driftToastT = performance.now(); this.ui.toast('Snowed in! Get out of the spray', 'bad'); }
    }
    else if (m.k === 'slow' && v.isMe) this.ui.toast(m.src === 'chill' ? 'Whiteout! Chilled and slowed' : m.src === 'goo' ? 'Gooey! Sticky boots for a moment' : 'Sticky frosting! Slowed down', 'bad', m.src === 'goo' ? 'gooTip' : undefined);
    if (m.k === 'slow' && m.src === 'goo') {
      // sticky gumdrop goo round their boots
      const gc = [[0.44, 0.84, 0.35], [1, 0.36, 0.54], [1, 0.7, 0.23]][(Math.random() * 3) | 0];
      for (let i = 0; i < 10; i++) { const a = Math.random() * 6.28, r = 0.2 + Math.random() * 0.3; this.effects.chunks.add(pos[0] + Math.cos(a) * r, pos[1] + 0.15, pos[2] + Math.sin(a) * r, Math.cos(a) * 0.8, 1 + Math.random(), Math.sin(a) * 0.8, 0.05 + Math.random() * 0.04, gc, { floor: pos[1], life: 1.4 }); }
      this.effects.decals.add(pos[0], pos[1], pos[2], pos[1] > POCKET_MIN_Y ? [0, 1, 0] : this.world.T.normalAt(pos[0], pos[2]), 0.7, gc.map((c) => 0.7 + c * 0.35), 3);
      this.audio.play('squish', { pos, vol: 0.6, pitch: 0.7 });
    }
    if (v.isMe) { this.me.eff[m.k] = m.d; if (m.k === 'leap') { const f = ABILITIES.leap; this.me.m.vx = Math.sin(this.rig.yaw) * f.fwd; this.me.m.vz = Math.cos(this.rig.yaw) * f.fwd; this.me.m.vy = f.up; this.me.m.grounded = false; } if (m.k === 'slide') this.me.slideT = ABILITIES.slide.dur; }
  }
  // a power-up was grabbed
  on_pow(m) {
    const v = this.players.get(m.id); if (!v) return;
    const P = POWERS[m.k]; if (!P) return;
    const pos = v.isMe ? [this.me.m.x, this.me.m.y, this.me.m.z] : [v.x, v.y, v.z];
    if (m.wa !== undefined) v.warmth = m.wa;
    this.effects.sparkle(pos[0], pos[1] + 1.1, pos[2], hexToRgb(P.color), 30, 1.6);
    this.audio.play('ability', { pos, pitch: 1.3 });
    if (v.isMe) {
      const me = this.me;
      if (m.k === 'shield') { me.eff.shield = m.d; }
      else if (m.k === 'giant') me.eff.giant = m.d;
      else if (m.k !== 'warm') me.eff[m.k] = m.d;
      if (m.k === 'frenzy') me.reloadT = 0;
      this.ui.pop(P.name + '!', 'power');
      if (navigator.vibrate && this.ui.isTouch) try { navigator.vibrate(30); } catch (e) { /* ignore */ }
    } else this.ui.float(P.name, pos[0], pos[1] + 2.2, pos[2], P.color);
  }
  on_pwth() {}
  // v0.19: a Snow Globe shattered; a boomerang was caught
  on_spl(m) { this.snowballs.split(m.k, m.id, m.o); }
  on_catch(m) { this.snowballs.caught(m.b, m.id); }
  ['on_pow-'](m) { if (this.me) this.me.eff[m.k] = 0; }
  on_fx(m) {
    if (m.k === 'slam') { this.effects.puff(m.x, m.y, m.z, 3, 60); this.effects.ring(m.x, m.y, m.z, 6, [1, 1, 1]); this.audio.play('slam', { pos: [m.x, m.y, m.z] }); if (this.me && Math.hypot(this.me.m.x - m.x, this.me.m.z - m.z) < 14) this.rig.shake(0.6, 0.4); }
    if (m.k === 'poof') { this.effects.puff(m.x, m.y, m.z, 1, 26); this.effects.sparkle(m.x, m.y + 0.6, m.z, [0.6, 0.9, 1], 16); this.audio.play('poof', { pos: [m.x, m.y, m.z] }); }
    if (m.k === 'target') this.world_view.wobbleTarget(m.id);
    if (m.k === 'jolly') {
      // Santa's magic warms friends near the burst
      for (const id of m.ids || []) {
        const p = this.players.get(id); if (!p) continue;
        const q = this.posOf(p);
        this.effects.sparkle(q[0], q[1] + 1, q[2], [1, 0.65, 0.3], 12, 0.6);
        this.effects.stars.fly(q[0], q[1] + 1.4, q[2], 0, 2.2, 0, 0.08, [1, 0.8, 0.35], 0.8, { grav: 0, drag: 1.5 });
        this.ui.float('+4 warmth', q[0], q[1] + 2, q[2], '#ffc27a');
        if (p.isMe) this.audio.play('ding', { vol: 0.35, pitch: 1.4 });
      }
    }
  }

  on_chest(m) {
    this.world_view.setChestOpen(m.id, m.open); this.things.on(m);
    const c = this.L.chests.find((q) => q.id === m.id);
    if (c && m.open) { this.effects.sparkle(c.x, c.y + 0.8, c.z, c.tier === 'crystal' ? [0.6, 0.9, 1] : [1, 0.85, 0.3], 40, 1.4); this.audio.play('chest', { pos: [c.x, c.y, c.z] }); }
  }
  on_pres(m) {
    this.world_view.setPresentAlive(m.id, m.alive);
    const p = this.L.presents.find((q) => q.id === m.id);
    if (p && !m.alive) { this.effects.sparkle(p.x, p.y + 0.5, p.z, [1, 0.5, 0.6], 18); this.effects.splash(p.x, p.y + 0.3, p.z, 0.8, [1, 0.4, 0.5]); this.audio.play('unwrap', { pos: [p.x, p.y, p.z] }); }
  }
  on_loot(m) { for (const it of m.items) this.ui.lootReveal(m.refill ? { ...it, refill: 1 } : it, m.temp); }

  on_reward(m) {
    this.lvSeen ??= this.profile.level();
    this.profile.applyReward(m, this.mode.loot === 'world'); const leveled = this.profile.level() > this.lvSeen;
    const bits = [];
    if (m.xp) bits.push('+' + m.xp + ' XP');
    if (m.coins) bits.push((m.coins > 0 ? '+' : '') + m.coins + ' coins');
    // a secret spot gets its own big card (see ExploreView.discover); anything else waits until that moment has played
    const busy = this.explore.busyFor() || (m.hideout ? 1900 : 0);
    if ((m.why || bits.length) && !m.quiet && !m.hideout) { if (busy) setTimeout(() => this.alive && this.ui.reward(m.why || '', bits.join('  '), m.ch), busy); else this.ui.reward(m.why || '', bits.join('  '), m.ch); }
    // (a chain climbs a note at a time)
    if (m.ch > 1) this.audio.play('coin', { vol: 0.42, pitch: 0.92 + Math.min(m.ch, 9) * 0.075 });
    // right after a big discovery, let the moment play before the treasure card pops up
    if (m.loot || m.launcher || m.cosmetic || m.pet || m.consumable) { const wait = this.explore.busyFor(); if (wait > 0) setTimeout(() => this.alive && this.ui.lootReveal(m, false, !m.loot), wait); else this.ui.lootReveal(m, false, !m.loot); }
    this.levelCheck(busy ? busy + 1200 : 0);
    if (m.masteryUp) setTimeout(() => this.ui.banner(CHARACTERS[this.profile.data.char].name + ' mastery ' + m.masteryUp + '!', m.masteryUp === 2 ? 'Aurora colours unlocked in Characters' : m.masteryUp === 3 ? 'New title: ' + CHARACTERS[this.profile.data.char].name + ' Pro' : m.masteryUp === 5 ? 'New title: ' + CHARACTERS[this.profile.data.char].name + ' Legend' : 'Keep it up!'), leveled ? 3600 : 0);
    for (const a of m.achieved || []) { this.ui.achievement(a); this.send({ t: 'ach', id: a.id }); }
    // exploring: secret spots, events finished together
    if (m.hideout) {
      const h = this.L.hideouts.find((q) => q.id === m.hideout);
      if (h) this.explore.discover(h.name, 'Secret spot ' + m.found + ' of ' + m.of + '  ·  +' + (m.xp | 0) + ' XP  +' + (m.coins | 0) + ' coins', h.x, h.y, h.z);
      this.track('hideouts', m.found, true);
    }
    if (m.event) this.track('events');
  }
  // lifetime stats for achievements (local profile)
  track(stat, n = 1, best = false) { this.lvSeen ??= this.profile.level(); const got = this.profile.bump(stat, n, best); for (const a of got) { this.ui.achievement(a); this.send({ t: 'ach', id: a.id }); } if (got.length) { this.profile.levelGifts(); this.levelCheck(1200); } }
  // gone up a level? Say so, with what it brought and what's next
  levelCheck(wait = 0) {
    const lv = this.profile.level(); if (lv <= this.lvSeen) return; this.lvSeen = lv;
    setTimeout(() => { if (!this.alive || !this.me || !this.me.m) return; this.ui.levelUp(lv, this.mode.loot === 'world'); this.audio.play('levelup'); this.effects.fireworks(this.me.m.x, this.me.m.y, this.me.m.z, lv % 5 ? 3 : 7); }, wait);
  }
  on_road(m) { this.profile.data.paid = m.n; this.profile.save(); }
  // one of Santa's twelve gifts (road.js): one for each day you play, no rush
  // Brand new here (v0.45)? Until the first quest's done, only what they're doing right now gets on the screen. Good news worth
  // hearing (`afterFirst`) waits, and turns up one at a time once they've found their feet.
  get newHere() { return !!this.mode && this.mode.id === 'freeRoam' && !foundFeet(this.quests, this.profile.data.xp, this.now - (this.hereT ??= this.now)); }
  afterFirst(f) { if (this.newHere) { if (this.saved.length < 4) this.saved.push(f); this.savedT = Infinity; } else f(); }
  tellSaved() { if (!this.saved.length || this.newHere) return; if (this.savedT === Infinity) this.savedT = this.now + 10; if (this.now > this.savedT && !this.ui.busy) { this.savedT = this.now + 8; this.saved.shift()(); } }
  on_gift(m) {
    this.profile.data.gifts = { n: m.n, day: m.day }; this.profile.save(); const last = m.n >= GIFTS.length;
    this.afterFirst(() => this.ui.banner(`Santa's gift ${m.n} of ${GIFTS.length}`, giftText(GIFTS[m.n - 1]) + (last ? '. That was the last one. Merry everything!' : '. The next one keeps till you\'re back another day'), 7500));
    this.audio.play('jingle', { vol: 0.8 }); if (this.me && this.me.m) this.effects.fireworks(this.me.m.x, this.me.m.y, this.me.m.z, last ? 8 : 2);
  }
  hitStop(t) { if (!this.app.settings.get('reducedMotion')) this.hitStopT = Math.max(this.hitStopT || 0, t); }
  slowMo(t) { if (!this.app.settings.get('reducedMotion')) this.slowT = Math.max(this.slowT || 0, t); }
  // Perfect dodge: slow-motion swirl, and your next throw is a counter-crit
  on_pd(m) {
    const v = this.players.get(m.id); if (!v) return;
    if (m.wa !== undefined) v.warmth = m.wa;
    const pos = v.isMe ? [this.me.m.x, this.me.m.y, this.me.m.z] : [v.x, v.y, v.z];
    if (v.isMe && m.st !== undefined) this.me.stamina = m.st;
    this.effects.dodgeSwirl(pos[0], pos[1], pos[2]);
    // afterimages: icy copies of the dodge left behind one after another (see ghostTrail)
    v.ghostN = 4; v.ghostT = 0;
    this.effects.starBurst(pos[0], pos[1] + 1, pos[2], [[0.6, 0.92, 1], [1, 1, 1]], 5, 3.5, 0.09, 0.6);
    if (v.isMe) {
      this.ui.pop('PERFECT DODGE!', 'pdodge'); this.ui.flash('pdodge'); this.ui.flash('speed'); this.audio.play('slowmo', { vol: 0.8 }); this.audio.play('pdodge', { vol: 0.8 }); this.lastPdT = performance.now();
      this.slowMo(0.55); this.counterUntil = this.now + CRIT.counterWindow; this.kick(0, 0, 5);
      setTimeout(() => { if (this.counterUntil > this.now) this.ui.toast('Counter ready: your next throw is a critical hit!', 'good', 'tipCounter'); }, 600);
      this.track('pdodges');
      if (navigator.vibrate && this.ui.isTouch) try { navigator.vibrate([15, 30, 15]); } catch (e) { /* ignore */ }
    } else { this.ui.float('Perfect dodge!', pos[0], pos[1] + 2.1, pos[2], '#9ef0ff'); this.audio.play('pdodge', { pos, vol: 0.45 }); }
  }
  // Freeze streaks ("On a Roll", "Unstoppable"...) and streak breakers
  on_stk(m) {
    const p = this.players.get(m.id), mine = !!(p && p.isMe), name = p ? (mine ? 'You' : p.info.name) : 'Someone';
    if (m.end) {
      const v = this.players.get(m.end), vn = v ? (v.isMe ? 'your' : v.info.name + "'s") : 'a';
      if (mine) { this.ui.pop('STREAK BREAKER!', 'streak'); this.audio.play('streak', { pitch: 0.85 }); this.track('shutdowns'); }
      this.ui.feed(name + ' ended ' + vn + ' ' + m.was + '-freeze streak', mine ? 'good' : v && v.isMe ? 'bad' : '');
      return;
    }
    const nm = streakName(m.n) || 'Streak';
    if (mine) { this.ui.streak(nm, m.n); this.audio.play('streak'); if (this.me) this.effects.finisher('confetti', this.me.m.x, this.me.m.y, this.me.m.z); }
    else { this.ui.feed(name + ': ' + nm + '! (' + m.n + ' in a row)', ''); if (this.mode.teams) this.ui.callout(name + ' is ' + (nm === 'On a Roll' ? 'on a roll' : nm.toLowerCase()) + '!', p && this.me && p.team === this.me.team ? 'up' : 'down'); }
  }
  on_bty(m) { this.profile.data.bounty = m.b; this.profile.save(); this.ui.quests(this); }
  on_opened(m) { if (m.k === 'chest') this.track('chests'); if (m.k === 'moon') this.track('moons'); }
  on_quests(m) { this.quests = m.q || {}; this.app.counts.quests(this.quests); this.profile.data.quests = JSON.parse(JSON.stringify(this.quests)); this.profile.save(); this.ui.quests(this); }
  on_qstart(m) { this.ui.toast('New quest: ' + QUESTS[m.q].name, 'quest'); this.audio.play('quest'); }
  on_qdone() { this.audio.play('fanfare'); }
  on_dialog(m) { this.ui.dialog(this, m); this.audio.play('talk', { pitch: 0.9 + Math.random() * 0.3 }); this.npcs.talked && this.npcs.talked(m.npc); this.score.meet(m.npc); }
  // Is a villager there for you? Some only turn up once you've done something: Thunderpaw comes down to the
  // lumber camp after you've cheered him up; Bjorn waits by the Steamspring once it's flowing again (v0.24)
  // is everybody still at the festival table? From when Jack gets his letter till ten minutes after he's told you about
  // his chair (or as long as you're standing there)
  partyOn() { const q = this.quests && this.quests.palace; if (q && !q.done) return true; const m = this.me && this.me.m; return performance.now() < (this.partyTill || 0) || (!!this.partyTill && !!m && Math.hypot(m.x - FEAST.x, m.z - FEAST.z) < 40); }
  npcShown(n) {
    if (n.herd) return this.herd.pipHome(); // (Pip's off looking for the others with you, or up in the air)
    // (nobody's in two places at once: while the party's on, that's where they all are)
    if (AT_PARTY.has(n.id) && (this.profile.data.collected || []).includes('scrap_5') && this.partyOn()) return false;
    if (!n.show) return true;
    if (n.show === 'won') { const s = this.delve && this.delve.st[n.delve]; return !!(s && s.w); }
    const have = this.profile.data.collected || [];
    // the party (v0.34): Jack's at the festival table for good; the others stay till it's over
    if (n.show === 'friend') return have.includes('scrap_5') && !(this.me && this.me.info.char === 'jackfrost'); // (unless you're being him yourself)
    if (n.show === 'party') return have.includes('scrap_5') && this.partyOn();
    return have.includes('delve_' + n.show);
  }
  on_col(m) {
    this.profile.addCollected(m.id);
    this.world_view.setCollectibleVisible(m.id, false);
    const c = this.L.collectibles.find((q) => q.id === m.id);
    if (c) { this.effects.sparkle(c.x, c.y, c.z, c.kind === 'calf' ? [1, 1, 1] : [1, 0.85, 0.3], 34, 1.4); this.audio.play(c.kind === 'calf' ? 'jingle' : 'collect', { pos: [c.x, c.y, c.z] }); }
    if (c && c.kind === 'snowflake') { const n = this.L.collectibles.filter((q) => q.kind === 'snowflake' && this.profile.data.collected.includes(q.id)).length; this.explore.smallFind(n + ' / 20', c.x, c.y, c.z); }
    if (c && c.kind === 'humbug') { const n = this.L.sweets.filter((q) => this.profile.data.collected.includes(q.id)).length; this.explore.smallFind('Giant humbug! ' + n + ' / ' + this.L.sweets.length, c.x, c.y, c.z); this.effects.starBurst(c.x, c.y, c.z, [[1, 0.95, 0.85], [0.45, 0.3, 0.62], [0.6, 0.95, 0.85]], 20, 6, 0.15, 0.9); }
    if (c && c.kind === 'fish') { const n = this.L.glassfish.filter((q) => this.profile.data.collected.includes(q.id)).length; this.explore.smallFind('Glass fish! ' + n + ' / ' + this.L.glassfish.length, c.x, c.y, c.z); this.effects.starBurst(c.x, c.y, c.z, [[1, 0.65, 0.35], [0.5, 0.95, 0.9], [1, 1, 1]], 20, 6, 0.14, 0.9); this.audio.play('icechime', { pos: [c.x, c.y, c.z], vol: 0.7, semi: 12 }); }
    if (c && c.kind === 'sky') { const n = this.L.sky.filter((q) => this.profile.data.collected.includes(q.id)).length; this.explore.smallFind('Sky-high! ' + n + ' / 10', c.x, c.y, c.z); this.effects.starBurst(c.x, c.y, c.z, [[1, 0.85, 0.35], [1, 1, 1], [1, 0.4, 0.5]], 22, 7, 0.16, 0.9); this.audio.play('chest', { pos: [c.x, c.y, c.z] }); }
    if (m.id.startsWith && m.id.startsWith('c:')) { const ch = this.L.chests.find((q) => 'c:' + q.id === m.id); if (ch) this.explore.smallFind('New treasure spot!', ch.x, ch.y + 0.6, ch.z); }
  }
  on_shard(m) {
    this.shards.add(m.id);
    this.world_view.setCollectibleVisible(m.id, false);
    const c = this.L.collectibles.find((q) => q.id === m.id), by = this.players.get(m.by);
    if (c) { this.effects.sparkle(c.x, c.y, c.z, [1, 0.95, 0.5], 50, 2); this.audio.play('collect', { pos: [c.x, c.y, c.z], pitch: 0.8 }); }
    this.ui.toast((by ? by.info.name : 'Someone') + ' found a star shard! (' + m.n + '/5)' + (m.n >= 5 ? ' Light the Great Tree!' : ''), 'quest');
  }
  on_tree() {
    this.treeLit = true; this.world_view.setTreeLit(true);
    this.effects.fireworks(0, 0, 0, 9);
    this.effects.sparkle(0, 18.7, 0, [1, 0.95, 0.5], 80, 3);
    this.ui.banner('The Great Tree is lit!', 'The Kingdom shines brighter than ever');
    this.audio.play('fanfare');
  }
  on_emote(m) { const p = this.players.get(m.id); if (p) { p.view.playEmote(m.e); if (m.e === 2) { const pos = p.isMe ? this.me.m : p; this.effects.puff(pos.x, pos.y, pos.z, 0.6, 10); } } }
  on_say(m) { const p = this.players.get(m.id); if (p) this.ui.bubble(p, m.s, m.b !== undefined ? BOT_LINES[m.b] : null); }
  on_ev(m) {
    if (m.k === 'weather') {
      this.weather = m.w; this.effects.setWeather(m.w);
      const say = { blizzard: 'A magical blizzard rolls in!', snow: 'Big fluffy snowflakes start to fall', flurries: 'A few snowflakes drift down', windy: 'The wind picks up! Watch the snow blow', clear: 'The clouds part. Blue skies!', sparkle: 'Diamond dust! The air is full of glitter' }[m.w];
      if (say && !this.aloft && !this.delve.pocket && !this.newHere) this.ui.toast(say, m.w === 'blizzard' ? 'quest' : 'tip');
    }
    if (m.k === 'santa' && !this.delivery.on) { // (unless you've got his sleigh)
      this.app.santa.fly(m.from, m.to, m.dur); if (!this.newHere) this.ui.toast("Santa's sleigh is flying over! Look for his gifts, and his golden bell!", 'quest'); this.audio.play('sleigh'); this.score.meet('santa'); }
    this.explore.onEv(m);
  }
  on_bell(m) { this.explore.onBell(m); }
  // delves (v0.22)
  on_dv(m) { this.delve.on_dv(m); }
  on_dfx(m) { this.delve.on_dfx(m); }
  // the world's memory: this device keeps the latest copy, and gives it back when the world has forgotten
  worldKey() { return this.mode.id !== 'freeRoam' ? null : this.transport.kind === 'local' ? this.app.familyCode() : isFamilyCode(this.code) ? this.code : null; }
  on_keep(m) { Worlds.set(this.worldKey(), m.w); }
  on_keepq() { const k = this.worldKey(); if (k) for (const part of Worlds.parts(k)) this.send(part); }
  on_home(m) { this.home.on_home(m); }
  on_mob(m) { this.mobs.onMsg(m); }
  on_rb(m) { this.roll.on_rb(m); }
  on_rbx(m) { this.roll.on_rbx(m); }
  on_rh(m) { this.roll.on_rh(m); }
  on_pg(m) { this.roll.on_pg(m); }
  on_pgr(m) { this.roll.on_pgr(m); }
  on_bowl(m) { this.roll.on_bowl(m); }
  on_igloo(m) { this.harbour.on_igloo(m); }
  on_race(m) { this.harbour.on_race(m); }
  // the reindeer round-up and the flight (v0.32)
  on_deer(m) { this.herd.on_deer(m); }
  on_fly(m) { this.sky.on_fly(m); }
  on_santarun(m) { this.delivery.on_santarun(m); }
  get aloft() { return this.sky.on || this.delivery.on; } // (up in the air with reindeer, one way or the other)
  // down the Whoosh, the penguins' underground (v0.37)
  on_whoosh(m) { this.whoosh.on_whoosh(m); }
  on_peak(m) { this.peak.on_peak(m); }
  on_ski(m) { this.ski.on_ski(m); }
  on_hk(m) { this.hockey.on_hk(m); }
  on_hks(m) { this.hockey.on_hks(m); }
  on_au(m) { this.falls.on_au(m); }
  // out on the Fjord Run or up in the sky with Pip: something else is doing the driving
  get rails() { return this.harbour.race ? this.harbour : this.sky.on ? this.sky : this.whoosh.on ? this.whoosh : this.delivery.on ? this.delivery : this.ski.on ? this.ski : null; }
  on_bsay(m) { this.delve.on_bsay(m); }
  // where something is on the map: someone up in a delve shows at its door
  mapXZ(x, y, z) {
    if (x > 150) return [148, clamp(z * 0.12 - 50, -90, -22)]; // (up on Mount Marzipan: off the edge of the map, that way)
    if (inCave(y)) return [x, z]; // (the Blue Halls really are under the mountain, right where you are)
    if (y > POCKET_MIN_Y) { const at = delveAt(x, y, z); if (at) { const d = this.L.delves[at.D.id].door; return [d.x, d.z]; } }
    return [x, z];
  }
  on_rev(m) { this.explore.onRev(m); }
  on_sc(m) {
    const prev = this.calloutSc || this.scores;
    this.scores = m.sc; this.calloutSc = { ...m.sc };
    scoreCallouts(this.ui, this, prev, m.sc, m.by);
  }
  on_ot(m) { this.overtime = true; this.timeLeft = m.tl; this.ui.banner('Overtime!', this.mode.objective === 'present' ? 'Tied at the buzzer. Next capture wins!' : 'Tied at the buzzer. Next freeze wins!'); this.audio.play('whistle'); }
  on_board(m) { this.board = m.rows; this.scores = m.sc; this.timeLeft = m.tl; this.overtime = !!m.ot; this.ui.board(this); }
  on_end(m) {
    this.state = 'ended'; this.overtime = false; this.board = m.rows; this.ui.endScreen(this, m);
    const won = !!(this.me && m.winner === this.me.team);
    this.score.won = won; this.audio.play(won ? 'victory' : 'gameover');
    if (won) this.effects.fireworks(this.me.m.x, this.me.m.y, this.me.m.z, 6);
    const d = this.profile.data; d.stats.games++; if (won) d.stats.wins++;
    this.track('games');
    if (won && this.mode.teams) this.track('wins');
    const mine = (m.medals || []).filter((x) => this.me && x[0] === this.me.id);
    if (mine.length) this.track('medals', mine.length);
    if (mine.some((x) => x[1] === 'mvp')) this.track('mvps');
    // first win of the day: a bonus kept in your own profile
    const day = dayKey();
    if (won && d.lastWinDay !== day) { d.lastWinDay = day; this.profile.applyReward({ xp: 150 }); setTimeout(() => this.ui.reward('First win of the day!', '+150 XP'), 1500); }
    this.profile.save();
  }
  on_reset(m) { this.state = 'playing'; this.overtime = false; this.calloutSc = null; this.scores = m.sc; this.timeLeft = m.tl; this.ui.endScreen(this, null); this.setObjectives(m.obj || []); this.ui.toast('New match - go go go!', 'good'); }
  on_round(m) { this.scores = m.sc; this.ui.banner(m.winner ? TEAMS[m.winner].name + ' wins round ' + m.n + '!' : 'Round ' + m.n + ' is a draw', ''); this.audio.play('whistle'); }
  on_rstart(m) { this.timeLeft = m.tl; this.ui.toast('Round ' + m.n + '!', 'good'); }
  on_cap(m) { this.scores = m.sc; const p = this.players.get(m.id); this.ui.banner((p ? p.info.name : 'Someone') + ' captured the present!', TEAMS[m.team].name + ' scores'); this.audio.play('fanfare'); }
  on_obj(m) { this.setObjectives([m.o]); }
  on_toast(m) { this.ui.toast(m.text); }
  on_err(m) { if (!this.me) this.failed(m.msg); else this.ui.toast(m.msg, 'bad'); }

  // ---- castle battles and family (v0.18) ----
  on_cb(m) {
    const prev = this.castle; this.castle = m;
    // each second of the countdown the occupied circles pulse, and the last three tick for whoever's on one
    if (m.n > 0 && (!prev || prev.n !== m.n)) {
      for (const team of ['peppermint', 'frost']) if (m.on.some((e) => e[1] === team)) { const c = CIRCLES[team]; this.effects.ring(c.x, this.world.T.heightAt(c.x, c.z), c.z, CIRCLES.r * 0.7, team === 'frost' ? [0.35, 0.65, 1] : [1, 0.35, 0.45]); }
      if (this.me && m.n <= 3 && m.on.some((e) => e[0] === this.me.id)) this.audio.play('tink', { vol: 0.7 });
    }
  }
  // off to the battle (switching rooms waits until this frame is done)
  on_match(m) { if (this.switching) return; this.switching = true; this.audio.play('horn', { vol: 0.6 }); this.app.later(() => this.app.startMatch(m)); }
  // the castle battle is over: back to the world (unless you already went)
  on_back() { if (this.switching || !this.connInfo.match) return; this.switching = true; this.app.later(() => this.app.backToWorld()); }
  on_horn(m) { if (!this.mode.teams) this.ui.hornInvite(this, m); }
  // the Room moved you (to a friend, or to the castle circles)
  on_tp(m) {
    const me = this.me; if (!me) return;
    this.effects.puff(me.m.x, me.m.y, me.m.z, 0.8, 18); const wasY = me.m.y;
    me.m = newMover(m.p[0], m.p[1], m.p[2]); me.yaw = m.yaw; me.riding = null; me.zip = null; me.m.sled = false; this.harbour.stop();
    this.endScope && this.endScope();
    this.rig.yaw = m.yaw; this.rig.pitch = -0.12;
    this.effects.puff(m.p[0], m.p[1], m.p[2], 0.8, 18); this.audio.play('poof', { vol: 0.6 });
    if (this.world_view.trolley) this.world_view.trolley.visible = true;
    this.ui.irisIn();
    // (Santa's sleigh: the ride there, if you like that sort of thing)
    const at = delveAt(m.p[0], m.p[1], m.p[2]); if (at && at.D.door.kind === 'sleigh' && at.lz < 12 && this.ui.fancy && wasY < POCKET_MIN_Y) this.flight.start(at.D); else if (at && at.D.door.kind === 'sleigh' && at.lz < 12) this.delve.landed();
  }
  // the very end of the story: once Jack's said his piece, the last card (with the tree behind it); everybody in this
  // world gets the shooting stars (the Room sends those)
  on_theend(m) {
    this.app.counts.add('end', true); this.partyTill = performance.now() + 600000; this.audio.play('fanfare', { vol: 0.7 }); if (!this.me || m.id !== this.me.id) return;
    const wait = () => { if (this.alive === false) return; if (this.ui.dlgEl) return setTimeout(wait, 300); if (this.ui.fancy) this.cine = { orbit: 1, t: 0, dur: 1e9 }; this.ui.theEnd(this); }; setTimeout(wait, 900);
  }
  // A boss walks on: the camera swings over to them for a couple of seconds with their name up, then comes back to
  // you. (They can't throw or be hurt yet: the Room gives them a moment.) A tap skips it.
  bossIntro(p, name, kind, warm) {
    if (!this.ui.fancy) return;
    const dur = 2.5; this.cine = { p, t: 0, dur };
    this.ui.bossCard(name, kind, dur * 1000, warm); this.audio.play(warm ? 'rumble' : 'twinkle', { vol: 0.8 });
    const skip = () => { if (this.cine) this.cine.t = Math.max(this.cine.t, dur - 0.4); document.querySelectorAll('.bosscard').forEach((q) => q.remove()); document.body.classList.remove('cine'); };
    setTimeout(() => { if (this.cine) addEventListener('pointerdown', skip, { once: true }); setTimeout(() => removeEventListener('pointerdown', skip), dur * 1000); }, 500);
  }
  cineCam(dt) {
    const c = this.cine, b = c.p, cam = this.cam, me = this.me.m; c.t += dt;
    if (c.fly) { c.fly.camera(dt, cam); return; }
    if (c.orbit) { const a = FEAST.rot + Math.sin(c.t * 0.13 + 0.6) * 0.55, r = 8.2 - Math.sin(c.t * 0.09) * 0.8, x = FEAST.x + Math.sin(a) * r, z = FEAST.z + Math.cos(a) * r, y = this.world.T.heightAt(x, z) + 2.7; cam.pos.splice(0, 3, x, y, z); cam.target.splice(0, 3, FEAST.x, this.world.T.heightAt(FEAST.x, FEAST.z) + (innerWidth > innerHeight ? -0.9 : 0.2), FEAST.z); cam.fov = 1.05; this.env.shadowCenter = [FEAST.x, me.y, FEAST.z]; return; }
    if (c.t >= c.dur || !this.players.has(b.info.id)) { this.cine = null; return; }
    const S = (v) => { v = clamp(v, 0, 1); return v * v * (3 - 2 * v); }, k = Math.min(S(c.t / 0.55), S((c.dur - c.t) / 0.45)), h = b.view.height || 1.8;
    const dx = me.x - b.x, dz = me.z - b.z, d = Math.hypot(dx, dz) || 1, a = Math.atan2(dx, dz) + 0.35 - c.t * 0.12;
    const D = Math.min(h * (1.7 - c.t * 0.1) + 1.6, Math.max(d - 1, h + 1)), to = [b.x + Math.sin(a) * D, b.y + h * 0.42 + 0.3, b.z + Math.cos(a) * D], at = [b.x, b.y + h * 0.6, b.z];
    for (let i = 0; i < 3; i++) { cam.pos[i] += (to[i] - cam.pos[i]) * k; cam.target[i] += (at[i] - cam.target[i]) * k; }
    if (k > 0.5) this.env.shadowCenter = [b.x, b.y, b.z];
    c.hide = k > 0.3 && Math.hypot(cam.pos[0] - me.x, cam.pos[2] - me.z) < 3.2; // (you, if you're in the way of the shot)
  }
  // something new to keep: a little cheer from your character, sparkles in its colour (never mid-battle)
  celebrate(hex) {
    const me = this.me; if (!me || !me.m || !me.view || this.mode.teams || me.frozen) return;
    me.view.playEmote(0); const c = hexToRgb(hex || '#ffd23f');
    this.effects.sparkle(me.m.x, me.m.y + 1.9, me.m.z, c, 26, 1.1); this.effects.confetti(me.m.x, me.m.y + 1.6, me.m.z, [c, [1, 1, 1], [1, 0.85, 0.35]], 16, 2.6, 5);
  }
  on_pong(m) { this.ping = performance.now() - m.c; }

  // ---------------- entities ----------------
  on_ent_add(e) { this.addEnt(e); }
  addEnt(e) {
    if (this.ents.has(e.id)) this.removeEnt(e.id);
    const node = new Node();
    node.setPos(e.x, e.y, e.z); node.setRot(0, e.r || 0, 0);
    const beamMat = () => this.mats.beam || (this.mats.beam = new Material({ transparent: true, additive: true, alpha: 0.22, depthWrite: false, unlit: true, castShadow: false, cull: false }));
    // loot glows in its rarity colour, with a column of light for the good stuff
    const lootBeam = (rar) => {
      const rk = RARITIES[rar] ? RARITIES[rar].rank : 0; if (rk < 1) return;
      const col = RARITIES[rar].color, h = 3 + rk * 2.2;
      node.add(new Node(this.assets.cached('lbeam:' + rar, () => { const g = new GB(); g.cyl(0, 0, 0, 0.22 + rk * 0.04, 0.42 + rk * 0.05, h, 10, col, { e: 1, caps: false }); return g; }), beamMat()));
      node.beamCol = hexToRgb(col); node.beamRank = rk;
    };
    if (e.k === 'gift') { const look = e.rr && e.rr !== 'common' ? e.rr : e.tr || 'common'; node.add(new Node(this.assets.cached('present:' + look, () => { const g = new GB(); buildPresent(g, look); return g; }), this.mats.flat)); if (e.rr) lootBeam(e.rr); }
    if (e.k === 'pickup') {
      node.add(new Node(this.assets.cached('ring:' + e.tr, () => { const g = new GB(); buildPickupRing(g, e.tr); return g; }), this.mats.flat));
      const l = new Node(this.assets.launcher(e.it), this.mats.flat); l.setScale(2.2); l.setPos(0, 1.1, 0); node.add(l); node.spin = l;
      lootBeam(e.tr);
    }
    if (e.k === 'power') {
      const P = POWERS[e.it] || POWERS.triple;
      const gift = new Node(this.assets.cached('power:' + e.it, () => { const g = new GB(); g.pushT(0, 0, 0, 0, 0, 0, 0.8); buildPresent(g, 'epic'); g.pop(); g.torus(0, 0.06, 0, 0.95, 0.07, 20, 6, P.color, { e: 1 }); return g; }), this.mats.flat);
      gift.setPos(0, 0.6, 0); node.add(gift); node.spin = gift; node.spinY = 0.6;
      const beam = new Node(this.assets.cached('beam:' + e.it, () => { const g = new GB(); g.cyl(0, 0, 0, 0.35, 0.6, 14, 10, P.color, { e: 1, caps: false }); return g; }), this.mats.beam || (this.mats.beam = new Material({ transparent: true, additive: true, alpha: 0.22, depthWrite: false, unlit: true, castShadow: false, cull: false })));
      node.add(beam);
      this.audio.play('whoosh', { pos: [e.x, e.y, e.z], vol: 0.6 });
    }
    let col = null, parts = null, leg = null;
    if (e.k === 'build') {
      // (drawn by BuildBatch: this node is only where it stands)
      // the same collider the server uses, so you bump into (and stand on) what you and others build
      col = this.world.addDynamic(pieceCollider(e.p, e.x, e.y, e.z, e.r || 0, { build: e.id, sink: !!e.g }, e.a | 0, e.b | 0));
      if (e.p === 'bridge') { const g = legCollider(this.world, e.x, e.y, e.z, e.r || 0, e.a | 0, e.b | 0, { build: e.id }); if (g) leg = this.world.addDynamic(g); }
      if (this.me && this.me.building && this.me.building.pending) this.me.building.pending.delete(pieceKey(e.p, e.x, e.y, e.z));
      if (SMART[e.p]) parts = this.batch.partsOf(e); // (pops up a step at a time, with a note for each: updateEnts)
      else { this.effects.puff(e.x, e.y + 0.4, e.z, 0.8, 14); this.audio.play('build', { pos: [e.x, e.y, e.z] }); }
      if (this.me && e.o === this.me.id) this.track('builds');
    }
    if (e.k === 'scrap') {
      // a scrap of the old invitation, turning slowly in a column of gold light
      const sc = new Node(scrapGeo(this), this.mats.flat); sc.setScale(1.6); node.add(sc); node.spin = sc; node.spinY = 0.2;
      lootBeam('legendary');
    }
    if (e.k === 'chunk') {
      // a heap of snowballs from one of Thunderpaw's boulders: walk over it for Giant Snowballs
      node.add(new Node(this.assets.cached('chunk', () => buildChunk().smoothNormals(60)), this.mats.flat));
      this.effects.puff(e.x, e.y + 0.3, e.z, 0.9, 14);
    }
    if (e.k === 'trap') {
      node.add(new Node(this.assets.cached('trap', () => { const g = new GB(); g.cyl(0, 0, 0, 1.5, 1.6, 0.06, 14, '#ff9fd0', { jitter: 0.05 }); for (let i = 0; i < 9; i++) g.sphere(Math.cos(i * 2.4) * 1.0, 0.06, Math.sin(i * 2.4) * 1.0, 0.16, ['#ff5c8a', '#ffffff', '#5cc8ff'][i % 3], { detail: 0, sy: 0.5 }); return g; }), this.mats.flat));
    }
    this.scene.add(node);
    this.ents.set(e.id, { e, node, hp: e.hp, t: 0, col, leg, parts, popped: 0 });
  }
  removeEnt(id, fx) {
    const r = this.ents.get(id); if (!r) return;
    this.scene.remove(r.node); this.ents.delete(id);
    if (r.col) this.world.removeDynamic(r.col.id); if (r.leg) this.world.removeDynamic(r.leg.id);
    if (r.e.k === 'build') this.batch.dirty = true;
    if (fx === 'crumble' && r.parts) { const n = r.parts.length, st = Math.max(1, Math.floor(n / 7)); for (let i = 0; i < n; i += st) this.effects.puff(r.parts[i][1], r.parts[i][2] - 0.2, r.parts[i][3], 0.9, 9); this.audio.play('crumble', { pos: [r.e.x, r.e.y, r.e.z] }); }
    else if (fx === 'crumble') { this.effects.puff(r.e.x, r.e.y + 0.6, r.e.z, 1.2, 30); this.audio.play('crumble', { pos: [r.e.x, r.e.y, r.e.z] }); }
    if (fx === 'open' && r.e.k === 'chunk') { this.effects.puff(r.e.x, r.e.y + 0.4, r.e.z, 0.9, 16); this.effects.sparkle(r.e.x, r.e.y + 0.6, r.e.z, [0.85, 0.95, 1], 20); this.audio.play('scoop', { pos: [r.e.x, r.e.y, r.e.z] }); }
    else if (fx === 'open') { this.effects.sparkle(r.e.x, r.e.y + 0.6, r.e.z, [1, 0.85, 0.4], 26); this.audio.play('unwrap', { pos: [r.e.x, r.e.y, r.e.z] }); }
  }

  setObjectives(list) {
    for (const o of list) {
      let v = this.objViews[o.team];
      if (!v) {
        v = new Node(this.assets.cached('bigpresent:' + o.team, () => { const g = new GB(); g.pushT(0, 0, 0, 0, 0, 0, 1.3); buildPresent(g, o.team === 'peppermint' ? 'santa' : 'rare'); g.pop(); return g; }), this.mats.flat);
        v.setScale(1.6); this.scene.add(v); this.objViews[o.team] = v;
      }
      v.obj = o;
      v.visible = o.st !== 'carried';
      v.setPos(o.x, o.y + (o.st === 'home' ? 0.45 : 0), o.z);
    }
  }

  refreshCollectibles() {
    const col = new Set(this.profile.data.collected || []);
    const calfQuest = this.quests.reindeer && !this.quests.reindeer.done;
    for (const c of this.L.collectibles) {
      let vis = this.mode.id === 'freeRoam';
      if (c.kind === 'snowflake' || c.kind === 'sky' || c.kind === 'humbug' || c.kind === 'fish') vis = vis && !col.has(c.id);
      if (c.kind === 'shard') vis = vis && !this.shards.has(c.id);
      if (c.kind === 'calf') vis = vis && calfQuest && !col.has(c.id);
      this.world_view.setCollectibleVisible(c.id, vis);
    }
  }

  // ---------------- per-frame ----------------
  update(dt) {
    const me = this.me;
    this.vs = (this.hitStopT || 0) > 0 ? 0.05 : (this.slowT || 0) > 0 ? 0.3 : 1;
    if (this.hitStopT > 0) this.hitStopT -= dt; else if (this.slowT > 0) this.slowT -= dt;
    const inp = this.input.poll(dt);
    if (this.transport) this.transport.update(dt);
    if (!me || !me.m) { this.renderFrame(dt); return; }
    if (Math.abs(inp.lookX) + Math.abs(inp.lookY) > 1e-4) this.lastLookT = this.now;
    { const k = this.scope ? 0.25 : 1; this.rig.look(inp.lookX * k, inp.lookY * k); } // a telescope's narrow view turns slowly
    if (this.coach) this.coach.look(inp.lookX, inp.lookY);
    this.handleActions(inp);
    if (this.coach) this.coach.update(dt);
    this.explore.clock();
    this.updateMe(dt, inp);
    this.autoCamera(dt, inp);
    this.updateRemotes(dt);
    this.updateEnts(dt);
    this.explore.update(dt);
    this.delve.update(dt); this.flight.update(dt);
    this.roll.update(dt); this.mobs.update(dt); this.harbour.update(dt); this.herd.update(dt); this.sky.update(dt); this.whoosh.update(dt); this.delivery.update(dt); this.peak.update(dt); this.ski.update(dt); this.hockey.update(dt); this.falls.update(dt);
    this.home.update(dt);
    this.batch.update(this.ents);
    this.guide.update(dt); this.hints.update(dt); this.tellSaved();
    this.snowballs.update(dt);
    this.npcs.update(dt, me.m); if (this.npcs.jobs.length) this.npcs.fill(3);
    this.app.santa.update(dt);
    // network send
    me.sendT -= dt;
    if (me.sendT <= 0) {
      me.sendT = 1 / CLIENT_SEND_RATE;
      const m = me.m, r2 = (v) => Math.round(v * 100) / 100;
      this.send({ t: 'st', s: [r2(m.x), r2(m.y), r2(m.z), r2(m.vx), r2(m.vy), r2(m.vz), r2(me.yaw), r2(this.rig.pitch), me.anim, me.flagsOut] });
    }
    this.pingT -= dt;
    if (this.pingT <= 0 && this.transport.kind !== 'local') { this.pingT = 3; this.send({ t: 'ping', c: performance.now() }); }
    this.renderFrame(dt);
  }

  renderFrame(dt) {
    // (down in a delve it's always lamplight: the same light whatever the time of day up top)
    let phase = this.delve && this.delve.pocket ? this.delve.phase() : ((this.now + this.dayOffset) / DAY_LENGTH) % 1;
    this.wx = blendWeather(this.wx, this.weather, dt);
    // Starlight Night (up with Pip), and looking for Comet's stars: the clearest night of the year, just for you
    const starlit = Math.max(this.sky.night, this.herd.sky, this.delivery.night); if (starlit > 0) { const away = ((phase + 0.5) % 1) - 0.5; phase = (1 + away * (1 - starlit) + (this.delivery.on ? this.delivery.dawn * 0.262 : 0)) % 1; } // (the last present's down, and here comes the sun)
    computeEnv(phase, starlit > 0.5 ? 'clear' : this.wx, this.now, this.env);
    if (starlit > 0) { this.env.snowDensity *= 1 - starlit; this.env.gusts *= 1 - starlit; this.env.clouds *= 1 - starlit * 0.8; this.env.aurora = Math.max(this.env.aurora, 1.25 * starlit); }
    // no snow falling indoors (the camera inside a walk-in building)
    { const cp = this.cam.pos; if (this.interiorAt(cp[0], cp[2], cp[1])) { this.env.snowDensity = 0; this.env.gusts = 0; } }
    // a telescope sees through the haze (that's what it's for)
    if (this.scope) { this.env.fogDensity *= 0.3; this.env.snowDensity *= 0.3; }
    // down in a delve: no snow falling and only a little haze (the big caverns would look washed out in the day's fog)
    if (this.delve && this.delve.pocket && this.delve.starry()) this.env.aurora = Math.max(this.env.aurora, 1.25);
    this.env.exposure = this.delve && this.delve.pocket ? (this.delve.starry() ? 1.3 : this.delve.outdoors() ? 1.12 : 0.98) : starlit > 0.5 ? 1.32 - 0.26 * this.delivery.dawn : undefined; // (lamplight, a little brighter than outdoors)
    if (this.delve && this.delve.pocket) { this.env.fogDensity *= 0.35; this.env.snowDensity = 0; this.env.gusts = 0; }
    // (out on the lighthouse's gallery the last of the light comes from high up, so shadows fall right under whoever's
    // flying over; the sunset stays where it is in the sky)
    if (this.delve && this.delve.pocket && this.delve.outdoors()) this.env.sunDir = [0.2, 0.96, 0.196];
    // high up on Mount Humbug the haze drops away below you, and you can see all the way home (v0.43)
    { const y = this.cam.pos[1], k = y < POCKET_MIN_Y ? clamp((y - 62) / 48, 0, 1) : 0; this.env.fogDensity *= 1 - 0.62 * k; this.peak.far = k; }
    pickLights(this.L, this.env, this.cam, this.now);
    if (this.sky.on) this.sky.glow(this.env.lights); if (this.delivery.on) this.delivery.glow(this.env.lights);
    if (this.whoosh.on) this.whoosh.env(this.env); else if (this.peak.inside) this.peak.env(this.env); this.ski.env(this.env); this.falls.env(this.env);
    if (!this.env.shadowCenter) this.env.shadowCenter = [0, 0, 0];
    const me = this.me;
    if (me && me.m) {
      const sp = Math.hypot(me.m.vx, me.m.vz);
      const room = this.interiorAt(me.m.x, me.m.z, me.m.y);
      // speed blur at the edges of the view when you're flying along on a sled (off with reduced motion)
      const rush = (me.m.sled || me.zip || this.rails) && !this.rig.fp && !this.app.settings.get('reducedMotion') ? clamp((sp - (this.rails ? 15 : 10)) / 16, 0, 1) : 0;
      this.rushK = (this.rushK || 0) + (rush - (this.rushK || 0)) * Math.min(1, dt * 4);
      this.env.rush = this.rushK * (this.whoosh.on ? 0.2 : this.ski.on ? 0.42 : 0.85); // (the Whoosh has plenty rushing past already)
      if (this.scope) { const s = this.scope; this.rig.yaw = s.look + clamp(wrapAngle(this.rig.yaw - s.look), -1.3, 1.3); this.rig.pitch = clamp(this.rig.pitch, -0.6, 0.35); }
      this.rig.update(dt, [me.m.x, me.m.y, me.m.z], me.view.height * (1 - 0.26 * (me.view.crouchK || 0)), sp, { scope: this.scope ? this.scope.eye : null, scopeFov: this.scope ? this.scope.fov : 0, noClip: !!me.zip || !!this.rails, sled: me.m.sled || !!me.zip || !!this.rails, calm: !!this.app.settings.get('reducedMotion'), grounded: me.m.grounded, combat: !!this.lockTarget, side: this.side || 1, charge: this.app.settings.get('reducedMotion') ? 0 : me.charge || 0, ceil: room ? room.y + room.h - 0.15 : undefined });
      this.env.shadowCenter = [me.m.x + this.rig.f[0] * 12, me.m.y, me.m.z + this.rig.f[2] * 12];
      if (this.sky.on) this.sky.camera(dt); else if (this.whoosh.on) this.whoosh.camera(dt); else if (this.delivery.on) this.delivery.camera(dt); else if (this.ski.run) this.ski.camera(dt);
      if (this.cine) this.cineCam(dt);
      // props right beside the third-person camera dissolve instead of blocking the view (more room when it's further back)
      this.env.nearFade = this.rig.fp ? 0 : clamp(this.rig.curDist * 0.33, 1.4, 3);
      me.view.root.visible = (!this.rig.fp || me.m.sled || this.whoosh.on || !!this.ski.run) && !this.scope && !(this.cine && this.cine.hide);
      // your own character only dissolves when the camera is practically inside it (tight rooms pull it close)
      me.view.mat.noFade = this.rig.curDist > 0.85;
    }
    this.world_view.update(dt, this.env, this.effects);
    this.effects.update(dt * (this.vs ?? 1), this.env);
    this.audio.listener(this.cam.pos, this.rig.yaw);
    this.audio.ambience(this.env, me && me.m ? me.m : null, this.weather); this.score.update(dt);
    this.app.render(this.env);
    this.ui.update(this, dt);
  }

  // The walk-in building (layout interiors) that contains (x, z) and, if given, height y; null outside.
  interiorAt(x, z, y) {
    for (const it of (this.L && this.L.interiors) || []) {
      const dx = x - it.x, dz = z - it.z, c = Math.cos(it.rot), s = Math.sin(it.rot);
      const lx = dx * c - dz * s, lz = dx * s + dz * c;
      if (Math.abs(lx) < it.hw && Math.abs(lz) < it.hd && (y === undefined || (y > it.y - 0.6 && y < it.y + it.h))) return it;
    }
    return null;
  }
  // camera distance (metres behind you); save=false while a pinch is still moving (saved once it ends)
  setCamDist(d, save = true) {
    this.rig.dist = clamp(+d || CAM_DIST.normal, CAM_DIST.min, CAM_DIST.max);
    if (save) this.settings.set('camDist', Math.round(this.rig.dist * 100) / 100);
  }
  setFirstPerson(on) { this.rig.fp = !!on; this.settings.set('firstPerson', this.rig.fp); }
  handleActions(inp) {
    const me = this.me, P = inp.pressed;
    if (P.has('pause')) this.ui.togglePause(this);
    if (P.has('board')) this.ui.toggleBoard(this);
    if (P.has('chat')) this.ui.toggleChat(this);
    if (P.has('inventory')) this.ui.toggleInventory(this);
    if (P.has('camera')) this.setFirstPerson(!this.rig.fp);
    if (this.input.zoomWheel) {
      // Ctrl + wheel / trackpad pinch: in past the closest distance goes first person, out of first person comes back
      const z = this.input.zoomWheel; this.input.zoomWheel = 0;
      if (this.rig.fp) { if (z > 0) { this.setFirstPerson(false); this.setCamDist(CAM_DIST.min); } }
      else if (z < 0 && this.rig.dist <= CAM_DIST.min + 0.01) this.setFirstPerson(true);
      else this.setCamDist(this.rig.dist * Math.exp(clamp(z, -60, 60) * 0.0025));
    }
    if (P.has('map')) this.ui.toggleMap(this);
    const throwEdge = inp.throwHeld && !this.prevThrowHeld; this.prevThrowHeld = inp.throwHeld;
    if (me.frozen && !this.input.uiOpen && (P.has('wiggle') || P.has('jump') || P.has('tapThrow') || P.has('interact') || P.has('slide') || P.has('swipeDown') || throwEdge)) this.wiggle();
    if (me.frozen || this.input.uiOpen || this.rails) return; // (in a race there's only steering and hopping: HarbourView.drive)
    if (P.has('build')) this.toggleBuild();
    if (me.building) {
      const b = me.building, list = this.mode.teams ? BATTLE_MENU : b.blocks ? ['back', ...BLOCK_MENU] : BUILD_MENU, at = list.indexOf(b.piece);
      for (let i = 0; i < list.length; i++) if (P.has('slot' + (i + 1))) this.pickBuild(list[i]);
      if (P.has('nextSlot')) this.pickBuild(list[(at + 1) % list.length]); if (P.has('prevSlot')) this.pickBuild(list[(at + list.length - 1) % list.length]);
      if (P.has('reload') && !this.mode.teams) this.undoBuild();
      if (P.has('rotate')) this.turnPiece();
    } else {
      const ws = me.weapons || ['snowball'];
      for (let i = 0; i < 5; i++) if (P.has('slot' + (i + 1)) && ws[i]) this.equip(ws[i]);
      if (P.has('nextSlot') || P.has('prevSlot')) { const i = ws.indexOf(me.weapon); this.equip(ws[(i + (P.has('nextSlot') ? 1 : ws.length - 1)) % ws.length]); }
    }
    for (const c of ['cocoa', 'candy', 'mallow']) if (P.has(c)) this.useItem(c);
    if (P.has('ability')) this.useAbility();
    if (P.has('sled')) this.toggleSled();
    if ((P.has('rollL') || P.has('rollR')) && !me.m.sled) {
      // dodge roll to the side of the camera (keyboard: double-tap A or D)
      const yaw = this.rig.yaw, s = P.has('rollR') ? 1 : -1;
      this.wantRoll = [-Math.cos(yaw) * s, Math.sin(yaw) * s];
    }
    if (P.has('swipeDown')) {
      // one gesture: hop off the sled; dodge-slide when moving (or in battles); otherwise hop on the sled
      const m = me.m, sp = Math.hypot(m.vx, m.vz), stick = Math.hypot(inp.mx, inp.mz);
      if (m.sled) this.toggleSled();
      else if (m.grounded && (sp > 1.2 || stick > 0.2 || this.mode.teams)) this.dodgeSlide(inp);
      else this.toggleSled();
    }
    if (P.has('interact') && this.prompt) this.prompt.act();
    if (P.has('emote0') || P.has('emote')) this.emote(0);
  }

  // Slide in the stick direction (or backwards when standing still). The server gives a short dodge window.
  dodgeSlide(inp) {
    const me = this.me, m = me.m;
    if (m.slideCd > 0 || !m.grounded) return;
    const yaw = this.rig.yaw, fx = Math.sin(yaw), fz = Math.cos(yaw), rx = -Math.cos(yaw), rz = Math.sin(yaw);
    let dx = fx * inp.mz + rx * inp.mx, dz = fz * inp.mz + rz * inp.mx;
    const l = Math.hypot(dx, dz);
    if (l > 0.15) { dx /= l; dz /= l; }
    else { const sp = Math.hypot(m.vx, m.vz); if (sp > 1) { dx = m.vx / sp; dz = m.vz / sp; } else { dx = -fx; dz = -fz; } }
    m.vx = dx * 6.5; m.vz = dz * 6.5;
    this.wantSlide = true;
  }
  wiggle() {
    const me = this.me;
    if (this.now - (me.lastWig || 0) < 0.085) return;
    me.lastWig = this.now; me.wiggles = (me.wiggles || 0) + 1;
    this.send({ t: 'wig' });
    me.view.wiggle();
    this.audio.play('crunch', { vol: 0.45, pitch: 1.3 + Math.random() * 0.3 });
    if (me.wiggles % 2 === 0) this.effects.chips(me.m.x, me.m.y, me.m.z, 2);
    if (me.wiggles % 3 === 0) this.effects.sparkle(me.m.x, me.m.y + 1, me.m.z, [0.8, 0.95, 1], 6, 0.8);
    if (me.wiggles % 6 === 0) this.kick(0.25, (Math.random() - 0.5) * 0.6);
  }
  // Camera help for thumbs: keeps a locked-on target in view, otherwise swings gently behind you as you run.
  autoCamera(dt, inp) {
    const me = this.me;
    if (!me || !me.m || me.frozen || me.building || this.rig.fp || this.input.uiOpen) return;
    if (!(this.settings.get('autoCamera') ?? this.ui.isTouch)) return;
    if (this.now - (this.lastLookT || -9) < 0.8) return;
    const m = me.m, t = this.lockTarget;
    if (me.zip) {
      // on the zipline the camera swings in behind you and looks a little down the line
      const Z = this.L.zip;
      this.rig.yaw += wrapAngle(Math.atan2(Z.b[0] - Z.a[0], Z.b[2] - Z.a[2]) - this.rig.yaw) * Math.min(1, dt * 2.5);
      this.rig.pitch += (-0.3 - this.rig.pitch) * Math.min(1, dt * 1.5);
      return;
    }
    if (this.harbour.race) { // racing: look down the run
      this.rig.yaw += wrapAngle(this.harbour.look() - this.rig.yaw) * Math.min(1, dt * 4.5); this.rig.pitch += (-0.24 - this.rig.pitch) * Math.min(1, dt * 2);
      return;
    }
    if (this.scope || this.aloft || this.whoosh.on || this.ski.on) return;
    if (t) {
      const d = wrapAngle(Math.atan2(t.x - m.x, t.z - m.z) - this.rig.yaw);
      if (Math.abs(d) > 0.05) this.rig.yaw += clamp(d, -0.9, 0.9) * Math.min(1, dt * 2.4);
      return;
    }
    // (the giant: keep it in view between its goes, unless you're looking round yourself)
    const big = this.delve.watch(); if (big) { const d = wrapAngle(Math.atan2(big[0] - m.x, big[1] - m.z) - this.rig.yaw); this.rig.yaw += clamp(d, -1.2, 1.2) * Math.min(1, dt * 1.7); this.rig.pitch += (0.02 - this.rig.pitch) * Math.min(1, dt * 1.2); return; }
    const mag = Math.hypot(inp.mx, inp.mz), sp = Math.hypot(m.vx, m.vz);
    if (mag > 0.2 && sp > 1 && !m.sled) {
      const d = wrapAngle(Math.atan2(m.vx, m.vz) - this.rig.yaw);
      if (Math.abs(d) < 2.5) this.rig.yaw += Math.sin(d) * Math.min(1, dt * 0.8 * mag);
      this.rig.pitch += (-0.16 - this.rig.pitch) * Math.min(1, dt * 0.8);
    } else if (m.sled && sp > 3) {
      // the camera swings round behind you quicker the faster you go, and dips a touch to show the run ahead
      this.rig.yaw += wrapAngle(Math.atan2(m.vx, m.vz) - this.rig.yaw) * Math.min(1, dt * (1.6 + Math.min(1.6, sp * 0.06)));
      // ...and tips down to look along the hill you're flying down (which also keeps it clear of the slope behind)
      const n = this.world.T.normalAt(m.x, m.z), ux = m.vx / sp, uz = m.vz / sp;
      const desc = m.grounded ? clamp(Math.atan((n[0] * ux + n[2] * uz) / Math.max(0.3, n[1])), 0, 0.7) : this.sledDesc || 0;
      this.sledDesc = (this.sledDesc || 0) + (desc - (this.sledDesc || 0)) * Math.min(1, dt * 3);
      if (sp > 8) this.rig.pitch += (-0.2 - 0.75 * this.sledDesc - this.rig.pitch) * Math.min(1, dt * 1.5);
    }
  }

  equip(w) { if (!this.me || !w || w === this.me.weapon) return; this.me.weapon = w; this.me.view.setLauncher(w); this.send({ t: 'equip', w }); this.audio.play('click'); this.me.charge = 0; }
  useItem(i) { const me = this.me; if ((me.cons?.[i] | 0) <= 0) { this.ui.toast('No ' + CONSUMABLES[i].name + ' left', 'bad'); return; } this.send({ t: 'use', i }); }
  emote(e) { this.send({ t: 'emote', e }); }
  say(s) { this.send({ t: 'say', s }); }
  useAbility() {
    const me = this.me, ab = ABILITIES[CHARACTERS[me.info.char].ability];
    if (!ab || me.abilityCd > 0 || me.frozen || this.state !== 'playing') return;
    me.abilityCd = ab.cd; me.abilityMax = ab.cd;
    this.send({ t: 'ability', yaw: this.rig.yaw, pitch: Math.round(this.rig.pitch * 100) / 100 });
    if (this.coach) this.coach.event('power');
    if (ab.id === 'leap' || ab.id === 'slide') this.send({ t: 'move' });
    if (ab.id === 'leap') { me.m.vx = Math.sin(this.rig.yaw) * ab.fwd; me.m.vz = Math.cos(this.rig.yaw) * ab.fwd; me.m.vy = ab.up; me.m.grounded = false; me.m.sled = false; this.effects.puff(me.m.x, me.m.y, me.m.z, 0.8, 16); }
    if (ab.id === 'slide') { me.slideT = ab.dur; me.m.sled = false; }
    if (ab.id === 'slam') { me.m.vy = Math.min(me.m.vy, -4); }
    me.eff[ab.id] = ab.dur || 0.6;
  }
  toggleSled() {
    const me = this.me;
    if (me.riding) return;
    if (!me.m.sled && !me.m.grounded) return;
    me.m.sled = !me.m.sled;
    this.send({ t: 'move' });
    // hopping on while you're moving is a running dive onto the sled: you keep your speed plus a shove
    if (me.m.sled) {
      const sp = Math.hypot(me.m.vx, me.m.vz);
      if (sp > 2) { const k = Math.max(sp * 1.15, 8) / sp; me.m.vx *= k; me.m.vz *= k; }
      this.effects.puff(me.m.x, me.m.y, me.m.z, 0.5, 10);
    }
    this.audio.play(me.m.sled ? 'sledon' : 'click');
    if (me.m.sled && this.coach) this.coach.event('sled');
    if (me.m.sled) { this.cancelBuild(); this.ui.toast(this.ui.isTouch ? 'Sledding! Push your left thumb to go fast and steer. Swipe down to hop off' : 'Sledding! Hold W to go fast, A and D to steer. Hills are faster still', 'tip', 'sled'); }
  }
  toggleBuild() {
    const me = this.me;
    if (me.building) { this.cancelBuild(); return; }
    if (me.m.y < POCKET_MIN_Y && me.m.z < -158) { this.ui.toast('Too windy up here for building: this one\'s for climbing!', 'bad', 'windy'); this.audio.play('gust', { vol: 0.5 }); return; }
    if (me.m.y > POCKET_MIN_Y) { const at = delveAt(me.m.x, me.m.y, me.m.z); this.ui.toast(inCave(me.m.y) ? 'No building in here: this one\'s for climbing!' : at && at.D.id === 'palace' ? 'No building in here: Jack\'s only just polished the floor!' : at && at.D.id === 'hollow' ? 'No building in here: this is Thunderpaw\'s cave!' : 'No building down here: this is Santa\'s machine floor!', 'tip'); this.audio.play('nope'); return; }
    me.m.sled = false;
    const piece = this.mode.teams ? (BATTLE_MENU.includes(this.lastPiece) ? this.lastPiece : 'wall') : this.lastPiece || 'steps'; me.building = { piece, blocks: BLOCK_MENU.includes(piece), rot: 0, ghost: null, key: null, pending: new Map(), repeatT: 0, plan: null };
    this.audio.play('click');
  }
  // a tile in the build bar (or its number key)
  pickBuild(k) {
    const b = this.me && this.me.building; if (!b || (this.mode.teams && !BATTLE_MENU.includes(k))) return; this.audio.play('click', { vol: 0.4 });
    if (k === 'blocks') { b.blocks = true; k = 'block'; this.ui.toast('Jump, then place one: it goes under you. That\'s how you build a tower!', 'tip', 'pillar'); } else if (k === 'back') { b.blocks = false; k = 'steps'; }
    if (b.piece !== k) { b.piece = k; b.last = null; b.snapKey = null; b.cheer = null; b.plan = null; b.at = null; b.planT = -9; this.batch.preview(null); }
  }
  undoBuild() { this.send({ t: 'unbuild' }); this.audio.play('click', { vol: 0.5 }); }
  turnPiece() { if (this.me.building) { this.me.building.rot += Math.PI / 2; this.audio.play('click', { vol: 0.5 }); } }
  cancelBuild() { const me = this.me; if (me && me.building) { if (me.building.ghost) this.scene.remove(me.building.ghost); this.batch.preview(null); this.lastPiece = me.building.piece; me.building = null; this.ui.buildHint(''); } }

  computeAim() {
    const cam = this.cam, f = this.rig.f;
    const start = this.rig.fp ? 0.4 : this.rig.curDist + 0.5;
    const ox = cam.pos[0] + f[0] * start, oy = cam.pos[1] + f[1] * start, oz = cam.pos[2] + f[2] * start;
    const r = this.world.raycast(ox, oy, oz, f[0], f[1], f[2], 90, 0.45);
    let best = r.t, target = null;
    for (const p of this.players.values()) {
      if (p.isMe) continue;
      const cx = p.x, cy = aimY(p, 0.9), cz = p.z;
      const dx = cx - ox, dy = cy - oy, dz = cz - oz, t = dx * f[0] + dy * f[1] + dz * f[2];
      if (t < 0 || t > best) continue;
      const px = ox + f[0] * t - cx, py = oy + f[1] * t - cy, pz = oz + f[2] * t - cz;
      if (px * px + py * py * 0.4 + pz * pz < 0.55) { best = t; target = p; }
    }
    // lock-on (aim assist, default on for touch): pick the enemy nearest the middle of the view
    if (this.settings.get('aimAssist') && !this.me.building) {
      const lock = this.findLock(f);
      this.lockTarget = lock;
      if (lock) {
        // lead the target: where it will be when the ball arrives (remote players are drawn slightly in the past)
        const me = this.me, bs = ballStats(me.info.char, me.weapon, me.charge || 0.3);
        const lag = this.transport && this.transport.kind === 'local' ? 0.06 : 0.12, vx = lock.svx || 0, vz = lock.svz || 0;
        let tx = lock.x, tz = lock.z;
        for (let i = 0; i < 2; i++) {
          const d = Math.hypot(tx - me.m.x, tz - me.m.z), tf = d / (bs.maxSpeed * 0.9) + lag;
          tx = lock.x + vx * tf; tz = lock.z + vz * tf;
        }
        this.aimPoint = [tx, aimY(lock), tz];
        this.aimTarget = lock;
        return;
      }
    } else this.lockTarget = null;
    // gentle aim assist (default on for touch)
    if (!target && this.settings.get('aimAssist')) {
      let bestAng = 0.1;
      for (const p of this.players.values()) {
        if (p.isMe || p.frozen || !this.isEnemy(p)) continue;
        const dx = p.x - ox, dy = aimY(p, 0.9) - oy, dz = p.z - oz, d = Math.hypot(dx, dy, dz);
        if (d > 45 || d > best + 2) continue;
        const ang = Math.acos(clamp((dx * f[0] + dy * f[1] + dz * f[2]) / d, -1, 1));
        if (ang < bestAng) { bestAng = ang; target = p; best = d; }
      }
      if (target) { this.aimPoint = [target.x + (target.vx || 0) * 0.25, aimY(target), target.z + (target.vz || 0) * 0.25]; this.aimTarget = target; return; }
    }
    this.aimTarget = target && this.isEnemy(target) && !target.frozen ? target : null;
    this.aimPoint = [ox + f[0] * best, oy + f[1] * best, oz + f[2] * best];
  }
  findLock(f) {
    const me = this.me, W = LAUNCHERS[me.weapon] || LAUNCHERS.snowball;
    const range = Math.min(42, (W.speed * W.speed) / Math.max(W.grav, 4) * 0.85);
    const fh = Math.hypot(f[0], f[2]) || 1, fx = f[0] / fh, fz = f[2] / fh;
    // a target picked by tapping it stays locked while it's valid and in reach
    const pref = this.lockPref;
    if (pref) {
      const ok = this.players.get(pref.id) === pref && !pref.frozen && this.isEnemy(pref) && pref.view.root.visible && Math.hypot(pref.x - me.m.x, pref.z - me.m.z) < range * 1.25;
      if (ok) return pref;
      this.lockPref = null;
    }
    // the giant's glowing crystals (they aren't anybody, so they aren't in the list of players)
    for (const q of this.delve.crystals()) { const dx = q.x - me.m.x, dz = q.z - me.m.z, d = Math.hypot(dx, dz) || 1; if (d < 34 && Math.acos(clamp((dx * fx + dz * fz) / d, -1, 1)) < 1.05) return q; }
    // (the Waddle Gang, when there's hockey on; a chime or an icicle you're looking straight at)
    { const q = this.hockey.target(fx, fz) || this.falls.target(f); if (q || this.hockey.on) return q; }
    const prev = this.lockTarget && this.players.get(this.lockTarget.id) === this.lockTarget ? this.lockTarget : null;
    const cand = [];
    for (const p of this.players.values()) {
      if (p.isMe || p.frozen || !this.isEnemy(p) || !p.view.root.visible) continue;
      const dx = p.x - me.m.x, dz = p.z - me.m.z, d = Math.hypot(dx, dz);
      if (d < 0.6 || d > range * (p === prev ? 1.15 : 1)) continue;
      const ang = Math.acos(clamp((dx * fx + dz * fz) / d, -1, 1));
      if (ang > (p === prev ? 0.8 : 0.45)) continue;
      cand.push([ang + d * 0.012 - (p === prev ? 0.3 : 0), p]);
    }
    cand.sort((a, b) => a[0] - b[0]);
    for (let i = 0; i < Math.min(3, cand.length); i++) {
      const p = cand[i][1], ox = me.m.x, oy = me.m.y + 1.4, oz = me.m.z;
      const dx = p.x - ox, dy = p.y + 1 - oy, dz = p.z - oz, d = Math.hypot(dx, dy, dz);
      const r = this.world.raycast(ox, oy, oz, dx / d, dy / d, dz / d, d, 0.3, true);
      if (r.t >= d - 1) return p;
    }
    return null;
  }
  isEnemy(p) {
    if (!this.me || p.info.boss === 'show') return false; // (Jack, up on his giant's shoulder or down in his heap of snow: it's the crystals you aim at)
    if (p.info.imp) return true;
    if (this.mode.teams) return p.team !== this.me.team;
    return this.mode.pvp && Math.hypot(p.x, p.z) > TRUCE_RADIUS;
  }

  // Which hand throws: the one on the camera's shoulder side (nearest the crosshair: right normally, left when
  // peeking out round the left of cover), unless you're aiming well across your body, then the other hand.
  throwHand() {
    const me = this.me; let hand = this.side || 1;
    const rel = wrapAngle(this.rig.yaw - me.yaw); // + = aiming to the character's left
    if (hand > 0 && rel > 0.9) hand = -1; else if (hand < 0 && rel < -0.9) hand = 1;
    return hand;
  }
  fire(charge) {
    if (this.hockey.mine) { this.hockey.shoot(); return; } // (you've the puck: that's a shot)
    const me = this.me, w = me.weapon;
    const bs = ballStats(me.info.char, w, charge);
    const hand = me.chargeHand || this.throwHand(); me.chargeHand = 0;
    me.view.setHand(hand);
    let o;
    if (this.rig.fp) { const c = this.cam.pos, f = this.rig.f, rt = this.rig.right; o = [c[0] + f[0] * 0.5 + rt[0] * 0.25 * hand, c[1] - 0.2 + f[1] * 0.5, c[2] + f[2] * 0.5 + rt[2] * 0.25 * hand]; }
    else {
      me.view.root.updateWorld(null, true); const hw = me.view.hand.world; o = [hw[12], hw[13] + 0.1, hw[14]];
      // leaning out for this throw but the body hasn't got all the way there yet: throw from the leaned-out spot
      if (this.leanWant && !this.rig.fp) { const miss = 0.34 * (1 - (me.view.leanK || 0)) * hand, yw = me.yaw; o[0] += -Math.cos(yw) * miss; o[2] += Math.sin(yw) * miss; this.lean = 1; }
      if (Math.hypot(o[0] - me.m.x, o[2] - me.m.z) > 2.2) o = [me.m.x, me.m.y + 1.3, me.m.z];
    }
    const a = this.aimPoint, W = LAUNCHERS[w] || LAUNCHERS.snowball;
    if (W.stream) {
      // the spray comes out of the nozzle, a little in front of the hands
      if (!this.rig.fp) { const dx = a[0] - o[0], dy = a[1] - o[1], dz = a[2] - o[2], l = Math.hypot(dx, dy, dz) || 1; o = [o[0] + (dx / l) * 0.45, o[1] + (dy / l) * 0.45, o[2] + (dz / l) * 0.45]; }
      this.mySprayAt = this.now;
    }
    const speed = bs.maxSpeed * 0.98;
    // a boomerang goes straight at where it'll turn round; a snow globe is lobbed high to land on the aim point
    let v = ballistic(o[0], o[1], o[2], a[0], a[1], a[2], speed, W.boom ? 0 : bs.g, !!W.lob);
    if (!v) { const f = this.rig.f, h = Math.hypot(f[0], f[2]) || 1, ang = 0.7; v = [f[0] / h * Math.cos(ang) * speed, Math.sin(ang) * speed, f[2] / h * Math.cos(ang) * speed]; }
    me.seq++;
    const r2 = (x) => Math.round(x * 100) / 100;
    let pw = '';
    if (me.eff.triple > 0) pw += 't';
    if (me.eff.giant > 0) { pw += 'g'; me.eff.giant--; }
    const tm = { t: 'throw', s: me.seq, w, c: r2(charge), o: o.map(r2), v: v.map(r2) };
    if (hand === -1) tm.h = -1;
    this.send(tm);
    if ((this.counterUntil || 0) > this.now) this.counterUntil = 0; // the counter rides on this throw
    this.snowballs.spawn(me.id, me.info.char, me.seq, w, o.map(r2), v.map(r2), r2(charge), pw);
    me.view.onThrow(hand, charge);
    me.lastThrow = performance.now() / 1000;
    if (this.coach) this.coach.event('throw', charge);
    if (!me.eff.frenzy) { me.ammo[w] = (me.ammo[w] | 0) - 1; if (me.ammo[w] <= 0) this.startReload(); }
    throwFx(this, w, o, v, charge, true);
    this.yawLockT = 0.5;
    if (!W.stream || this.now - (this.lastStreamT ?? -9) > 0.4) this.profile.data.stats.throws = (this.profile.data.stats.throws || 0) + 1; // (a burst of spray is one throw)
    if (W.stream) this.lastStreamT = this.now;
  }
  // a roll or slide: the server opens a dodge window if you have the stamina (predicted here for the bar)
  dodgeStart() {
    const me = this.me, now = performance.now() / 1000;
    this.send({ t: 'sl' });
    if (now - (me.lastDodgeT || -9) < 0.8) return; // still on the dodge cooldown: no window, no cost
    me.lastDodgeT = now;
    if (me.stamina >= STAMINA.tired) { me.stamina = Math.max(0, me.stamina - STAMINA.dodge); me.staminaT = now; me.dodgeT = 0.38; }
    else if (performance.now() - (this.tiredT || 0) > 1800) { this.tiredT = performance.now(); this.ui.pop('Too tired to dodge!', 'dodge'); this.ui.staminaFlash(); }
  }
  // Shoulder side and leaning. Normally the camera sits over the right shoulder and the right hand throws.
  // Only while you're throwing (or just threw / are locked on) does the game look at cover: if only the left
  // side has a clear line to where you're aiming, the camera swaps to the left shoulder and the left hand
  // throws; if neither shoulder is clear but leaning out round the edge is, you lean out for that throw only.
  // Just walking or running about never leans or swaps.
  coverCheck() {
    const me = this.me, m = me.m, W = this.world;
    const yaw = this.rig.yaw, rx = -Math.cos(yaw), rz = Math.sin(yaw);
    const cy = m.y + (m.crouch ? 0.85 : 1.25);
    // where you mean to throw: your target if you have one; otherwise along the crosshair, and if the
    // crosshair is resting on cover right in front of you, the point well beyond it
    const tg = this.lockTarget || this.aimTarget;
    let A = tg ? [tg.x, tg.y + 1, tg.z] : this.aimPoint;
    if (!A) return { want: this.side, lean: 0, open: true };
    if (!tg && Math.hypot(A[0] - m.x, A[2] - m.z) < 4.5) { const c = this.cam.pos, f = this.rig.f; A = [c[0] + f[0] * 22, c[1] + f[1] * 22, c[2] + f[2] * 22]; }
    // is there a clear line from this sideways offset to the aim point? (only cover within a few metres counts)
    const clear = (off) => {
      const a = Math.abs(off), sg = Math.sign(off);
      if (a > 0.5) { const s = W.raycast(m.x, cy, m.z, rx * sg, 0, rz * sg, a + 0.25, 0.2, true); if (s.t < a + 0.2) return false; }
      const ox = m.x + rx * off, oz = m.z + rz * off, dx = A[0] - ox, dy = A[1] - cy, dz = A[2] - oz, d = Math.hypot(dx, dy, dz);
      if (d < 1.2) return true;
      const look = Math.min(d - 0.8, 5);
      return W.raycast(ox, cy, oz, dx / d, dy / d, dz / d, look, 0.12, true).t >= look - 0.05;
    };
    const R0 = clear(0.42), L0 = clear(-0.42);
    if (R0 && L0) {
      // a wall right beside the camera's shoulder: look over the other one
      const near = W.raycast(m.x, cy + 0.2, m.z, rx * this.side, 0, rz * this.side, 1.1, 0.2, true);
      if (near.t < 0.85) { const far = W.raycast(m.x, cy + 0.2, m.z, -rx * this.side, 0, -rz * this.side, 1.1, 0.2, true); if (far.t >= 1.0) return { want: -this.side, lean: 0, open: false }; }
      return { want: this.side, lean: 0, open: true };
    }
    if (R0 && !L0) return { want: 1, lean: 0, open: false };
    if (L0 && !R0) return { want: -1, lean: 0, open: false };
    const R1 = clear(0.95), L1 = clear(-0.95);
    if (R1 && !L1) return { want: 1, lean: 1, open: false };
    if (L1 && !R1) return { want: -1, lean: 1, open: false };
    return { want: this.side, lean: R1 && L1 ? 1 : 0, open: false };
  }
  updateSide(dt, inp) {
    const me = this.me, m = me.m;
    if (!this.side) { this.side = 1; this.sideNow = 1; this.sideT = 0; this.lean = 0; this.leanWant = 0; this.openT = 0; }
    const busy = me.frozen || m.sled || me.building || me.riding || me.zip || this.scope || this.rig.fp || !this.aimPoint;
    const nowS = performance.now() / 1000;
    // throwing right now: holding to pack, the blink before a tap throw, or the throw itself
    const throwing = !busy && (inp.throwHeld || me.charge > 0 || me.tapDelay > 0 || me.view.throwT < 0.45);
    const startThrow = !busy && ((inp.throwHeld && !this.sideWasThrowing) || inp.pressed.has('tapThrow'));
    // in a fight: throwing, just threw, or locked on to someone
    const aiming = throwing || (nowS - (me.lastThrow || -9) < 1.5) || !!this.lockTarget;
    this.sideCheckT = (this.sideCheckT || 0) - dt;
    if (startThrow) {
      // the moment you start a throw: decide straight away, so even a quick tap goes round the corner
      const c = this.coverCheck(); this.side = this.sideNow = c.want; this.leanWant = c.lean; this.sideT = 0; this.openT = 0; this.sideCheckT = 0.1;
    } else if (aiming && this.sideCheckT <= 0) {
      this.sideCheckT = 0.1;
      const c = this.coverCheck();
      if (c.open) { this.openT += 0.1; this.sideNow = this.openT > 1.5 ? 1 : c.want; } else { this.openT = 0; this.sideNow = c.want; }
      this.leanWant = c.lean;
    } else if (!aiming) {
      // walking about: no leaning, and after a moment back to the usual right shoulder
      this.leanWant = 0; this.openT += dt; if (this.openT > 1.5) this.sideNow = 1;
    }
    this.sideWasThrowing = !!inp.throwHeld;
    if (this.sideNow !== this.side) { this.sideT += dt; if (this.sideT > 0.18 && !(me.charge > 0) && !(me.view.throwT < 0.45)) { this.side = this.sideNow; this.sideT = 0; } } else this.sideT = 0;
    // lean out only while actually throwing round cover; settle all the way back upright afterwards
    this.lean += ((throwing && this.leanWant ? 1 : 0) - this.lean) * Math.min(1, dt * 9);
    if (this.lean < 0.02) this.lean = 0;
    if (me.charge > 0 && !me.chargeHand) me.chargeHand = this.throwHand();
    if (!(me.charge > 0) && !me.tapDelay) me.chargeHand = 0;
    if (me.chargeHand) me.view.setHand(me.chargeHand); else if (!(me.view.throwT < 0.45)) me.view.setHand(this.side);
  }
  startReload() {
    const me = this.me, W = LAUNCHERS[me.weapon];
    if (me.reloadT > 0 || (me.ammo[me.weapon] | 0) >= W.clip) return;
    me.reloadT = reloadTime(me.weapon); me.reloadMax = me.reloadT;
    this.send({ t: 'reload' });
    this.audio.play('scoop');
  }

  updateMe(dt, inp) {
    const me = this.me, m = me.m, ch = CHARACTERS[me.info.char].stats;
    me.abilityCd = Math.max(0, me.abilityCd - dt);
    for (const k of Object.keys(me.eff)) if (k !== 'giant') me.eff[k] = Math.max(0, me.eff[k] - dt);
    if (me.reloadT > 0) { me.reloadT -= dt; if (me.reloadT <= 0) me.ammo[me.weapon] = LAUNCHERS[me.weapon].clip; }
    this.yawLockT = Math.max(0, (this.yawLockT || 0) - dt);
    const rails = this.rails, racing = !!rails, playing = this.state !== 'ended' && !racing;
    // movement input relative to camera
    const yaw = this.rig.yaw;
    const fx = Math.sin(yaw), fz = Math.cos(yaw), rx = -Math.cos(yaw), rz = Math.sin(yaw);
    let mx = (fx * inp.mz + rx * inp.mx), mz = (fz * inp.mz + rz * inp.mx);
    if (me.frozen || !playing) { mx = 0; mz = 0; }
    // at a telescope you stand still; pushing the stick (or jumping) steps you back from it
    if (this.scope) { if (Math.hypot(inp.mx, inp.mz) > 0.45 || inp.pressed.has('jump')) this.endScope(); mx = 0; mz = 0; }
    const P = inp.pressed;
    // stamina (predicted here, the server has the final say) and blocking
    const nowS0 = performance.now() / 1000;
    if (me.stamina === undefined) { me.stamina = STAMINA.max; me.staminaT = -99; }
    const wasBlocking = !!me.blocking;
    me.blocking = !!inp.block && !me.frozen && playing && !m.sled && !me.building && !me.riding && m.grounded && m.slideT <= 0 && m.rollT <= 0 && me.stamina > 0 && nowS0 > (me.guardBreakUntil || 0);
    if (me.blocking) { me.stamina = Math.max(0, me.stamina - STAMINA.blockHold * dt); me.charge = 0; me.queued = 0; me.tapDelay = 0; }
    else if (nowS0 - me.staminaT > STAMINA.delay) me.stamina = Math.min(STAMINA.max, me.stamina + STAMINA.regen * dt);
    if (me.blocking && !wasBlocking) { this.audio.play('step', { vol: 0.4, pitch: 0.7 }); this.ui.toast(this.ui.isTouch ? 'Blocking! Snowballs from the front barely chill you. Block right as one arrives for a Perfect Block' : 'Blocking (hold F). Block right as a snowball arrives for a Perfect Block', 'tip', 'tipBlock'); }
    const mods = { speed: ch.speed * (me.flags & FLAG.carrying ? 0.86 : 1), jump: ch.jump, iceGrip: ch.iceGrip, slowed: me.eff.slow > 0 || !!(me.flags & FLAG.slowed), mult: (me.eff.candy > 0 ? 1.4 : 1) * (me.blocking ? BLOCK.speed : 1), impulse: me.knock, glider: this.peak.canGlide && !me.building && !(me.flags & FLAG.carrying) };
    me.knock = null; this.hockey.mods(mods); if (this.hockey.on) m.sled = false;
    if (me.slideT > 0) {
      me.slideT -= dt;
      const sp0 = Math.hypot(m.vx, m.vz), dx = sp0 > 0.5 ? m.vx / sp0 : Math.sin(me.yaw), dz = sp0 > 0.5 ? m.vz / sp0 : Math.cos(me.yaw);
      if (sp0 < 14) { m.vx = dx * 14; m.vz = dz * 14; }
      m.slideT = Math.max(m.slideT, 0.1);
    }
    const jump = P.has('jump') && !me.frozen;
    if (me.riding) this.updateLift(dt);
    else if (me.zip) this.updateZip(dt, jump);
    else if (racing) rails.drive(dt, inp, jump);
    else {
      if (jump && m.sled && m.grounded && P.has('jump')) { /* hop on the sled */ }
      // crouch (hold): starting one while running fast turns into a slide that ends crouched
      const crouch = !!inp.crouch && !me.frozen && !me.building && playing;
      if (crouch && !this.crouchPrev && m.grounded && !m.sled && Math.hypot(m.vx, m.vz) > 7.2) this.wantSlide = true;
      if (crouch !== !!this.crouchPrev && m.grounded) this.audio.play('step', { vol: 0.35, pitch: crouch ? 0.8 : 1.1 });
      this.crouchPrev = crouch;
      const sl0 = m.slideT, wantSlide = (P.has('slide') || this.wantSlide) && !me.frozen;
      this.wantSlide = false;
      if (wantSlide && m.grounded && Math.hypot(m.vx, m.vz) < 3.2) { const sp0 = Math.hypot(m.vx, m.vz); const ux = sp0 > 0.3 ? m.vx / sp0 : Math.sin(me.yaw), uz = sp0 > 0.3 ? m.vz / sp0 : Math.cos(me.yaw); m.vx = ux * 6.5; m.vz = uz * 6.5; }
      this.wingWas = m.glide; const jumpsBefore = m.jumps, roll = this.wantRoll && !me.frozen ? this.wantRoll : null, roll0 = m.rollT;
      this.wantRoll = null;
      moveCharacter(m, { mx, mz, sprint: inp.sprint && !me.building, jump, slide: wantSlide, roll, crouch }, dt, this.world, mods);
      if (m.rollT > roll0 + 0.2) { this.dodgeStart(); this.effects.puff(m.x, m.y, m.z, 0.6, 10); this.audio.play('jump2', { vol: 0.35, pitch: 0.8 }); }
      if (m.slideT > sl0 + 0.3) { this.dodgeStart(); this.effects.puff(m.x, m.y, m.z, 0.7, 12); this.audio.play('skate', { vol: 0.6 }); }
      if (this.coach) { if (m.jumps > jumpsBefore) this.coach.event('jump'); if (m.rollT > roll0 + 0.2) this.coach.event('roll'); if (m.slideT > sl0 + 0.3) this.coach.event('slide'); }
      if (m.longJump) { m.longJump = false; this.effects.puff(m.x, m.y, m.z, 0.9, 14); this.ui.float('Long jump!', m.x, m.y + 2, m.z, '#bfe8ff'); }
      if (jump && m.jumps === 2 && jumpsBefore === 1) me.view.flip();
      if (this.mode.arena) clampArena(this.L.arena, m); this.hockey.confine(m);
      // the edge of the world: the land goes on, but the drifts past the tree line are too deep to wade through
      const lim = WORLD_HALF - 1.3, push = (Math.abs(m.x) > lim && m.x * mx > 0) || (m.z > lim && mz > 0) || (m.z < NORTH + 1.3 && mz < 0);
      this.edgeT = push && Math.hypot(mx, mz) > 0.3 ? (this.edgeT || 0) + dt : 0;
      if (this.edgeT > 0.5) {
        this.edgeT = -2;
        this.effects.puff(m.x + Math.sign(mx) * 0.6, m.y + 0.3, m.z + Math.sign(mz) * 0.6, 0.7, 10);
        if (this.now - (this.edgeHintT || -99) > 30) { this.edgeHintT = this.now; this.ui.toast('The snow is too deep past the tree line. Turn back and explore!', 'tip'); }
      }
      if (m.padded) this.explore.onPad(m);
    }
    if (jump && !me.riding && !racing && !m.glide && !this.wingWas) this.audio.play(m.jumps === 2 ? 'jump2' : 'jump', { vol: 0.5, char: me.info.char });
    { // up onto a snow bank: a crunch and a scuff of powder (v0.43: they're solid now, you go over them)
      const bk = m.grounded && m.y < POCKET_MIN_Y && sp1(m) > 3 ? this.world.T.moundAt(m.x, m.z) : 0; if (bk > 0.26 && !this.onBank) { this.onBank = true; this.audio.play('crunch', { vol: 0.5, pitch: 0.85 }); this.effects.puff(m.x, m.y, m.z, 0.5, m.sled ? 22 : 11); } else if (bk < 0.08) this.onBank = false;
    }
    if (m.landed > 0.25) { this.audio.play('land', { vol: m.landed }); this.effects.puff(m.x, m.y, m.z, 0.4 + m.landed * 0.5, 8); if (m.landed > 0.7) this.rig.shake(0.2, 0.15); }
    // bumping trees knocks snow off them
    if (m.bump && m.bump.v > 3 && m.bump.c.t === 'c' && m.bump.c.r < 1 && m.bump.c.y1 - m.bump.c.y0 > 4) {
      const c = m.bump.c;
      for (let i = 0; i < 26; i++) this.effects.soft.add(c.x + (Math.random() - 0.5) * 2.5, m.y + 2.5 + Math.random() * 3, c.z + (Math.random() - 0.5) * 2.5, (Math.random() - 0.5), -1, (Math.random() - 0.5), 1.2, 0.18 + Math.random() * 0.12, [1, 1, 1], { grav: 9, drag: 1 });
      this.audio.play('thump', { pos: [c.x, m.y, c.z] });
      if (m.sled && m.bump.v > 9) { m.sled = false; this.effects.puff(m.x, m.y, m.z, 1.2, 25); this.rig.shake(0.5, 0.3); this.ui.toast(this.ui.isTouch ? 'Bonk! Swipe down to hop back on' : 'Bonk! Press G to hop back on', 'tip'); }
    }
    // sledding into a wall or a rock: a thump, a burst of powder and a jolt (you bounce off and keep your sled)
    if (m.sled && m.bump && m.bump.v > 7 && !(m.bump.c.t === 'c' && m.bump.c.r < 1 && m.bump.c.y1 - m.bump.c.y0 > 4)) {
      const v = m.bump.v;
      this.effects.puff(m.x, m.y, m.z, 0.5 + Math.min(0.8, v * 0.03), Math.round(8 + v));
      this.audio.play('thump', { vol: Math.min(1, 0.3 + v * 0.03) });
      if (!this.app.settings.get('reducedMotion')) this.rig.shake(Math.min(0.45, v * 0.018), 0.22);
    }
    // facing
    const sp = Math.hypot(m.vx, m.vz);
    const aiming = inp.throwHeld || this.yawLockT > 0 || this.rig.fp || inp.aim || !!me.building;
    let want = me.yaw;
    if (aiming) want = yaw;
    else if (sp > 0.6 && !m.sled) want = Math.atan2(m.vx, m.vz);
    else if (m.sled && sp > 0.5) want = Math.atan2(m.vx, m.vz);
    me.yaw += wrapAngle(want - me.yaw) * Math.min(1, dt * (aiming ? 18 : 10));
    // anim
    let anim = ANIM.idle;
    if (me.frozen) anim = ANIM.frozen;
    else if (me.zip || m.glide) anim = ANIM.zip;
    else if (this.ski.on) anim = this.ski.run ? ANIM.sled : ANIM.idle; // (SlopeView stands you on your board)
    else if (racing) anim = rails !== this.sky && rails !== this.delivery && me.info.char === 'waddles' ? (sp > 2 ? ANIM.slide : ANIM.idle) : ANIM.sled; // (penguins go on their bellies)
    else if (me.riding || m.sled) anim = ANIM.sled;
    else if (m.rollT > 0) anim = ANIM.roll;
    else if (me.slideT > 0 || m.slideT > 0) anim = ANIM.slide;
    else if (!m.grounded) anim = ANIM.air;
    else if (me.scooping) anim = ANIM.scoop;
    else if (m.surface === 'ice' && sp > 1) anim = ANIM.skate;
    else if (sp > 7.5) anim = ANIM.run;
    else if (sp > 0.5) anim = ANIM.walk;
    me.anim = anim;
    let flags = (m.glide ? FLAG.wing : 0) | (me.blocking ? FLAG.block : 0) | ((this.side || 1) < 0 ? FLAG.left : 0) | (this.lean > 0.5 ? FLAG.lean : 0) | (m.grounded ? FLAG.grounded : 0) | (inp.run && !m.crouch ? FLAG.sprint : 0) | (me.charge > 0 ? FLAG.charging : 0) | (me.building ? FLAG.build : 0) | (this.rig.fp ? FLAG.fp : 0) | (m.crouch && !me.riding ? FLAG.crouch : 0) | (this.ui.busy ? FLAG.busy : 0);
    me.flagsOut = flags;
    // combat
    this.computeAim();
    this.updateSide(dt, inp);
    const W = LAUNCHERS[me.weapon] || LAUNCHERS.snowball;
    const nowS = performance.now() / 1000;
    const cd = throwCooldown(me.info.char, me.weapon, me.eff.frenzy > 0);
    const canFire = !me.frozen && playing && !me.building && !me.blocking && nowS - me.lastThrow >= (this.hockey.mine ? 0.2 : cd) && (this.hockey.mine || me.eff.frenzy > 0 || ((me.ammo[me.weapon] | 0) > 0 && me.reloadT <= 0));
    let throwHeld = inp.throwHeld && !this.input.uiOpen;
    if (this.settings.get('autoThrow') && this.aimTarget && Math.hypot(this.aimTarget.x - m.x, this.aimTarget.z - m.z) < 30) throwHeld = true;
    const tap = inp.pressed.has('tapThrow') && !this.input.uiOpen;
    if (me.building) {
      const b = me.building;
      this.updateBuild(dt);
      // tap: place one; hold: keep placing as you sweep the aim (a new spot every 0.18 s)
      b.repeatT -= dt;
      if ((inp.throwHeld && !me.buildHeld) || tap) { this.placePiece(true); b.repeatT = 0.3; }
      else if (inp.throwHeld && b.repeatT <= 0 && b.ok && b.lastKey !== pieceKey(b.piece, b.x, b.y, b.z)) { this.placePiece(false); b.repeatT = 0.18; }
      me.buildHeld = inp.throwHeld;
    } else if (W.id === 'popper' || W.stream || me.eff.frenzy > 0) {
      // (a Snow Blower sprays for as long as it's held)
      if ((throwHeld || tap) && canFire) this.fire(0);
      me.charge = 0;
    } else if (throwHeld && !me.blocking) {
      if (!me.frozen) me.charge = Math.min(1, me.charge + dt / CHARGE_TIME);
      // fully packed: a crunchy squeeze, a sparkle at the hand and a buzz, so you know it's ready
      if (me.charge >= 1 && !me.packedCue) {
        me.packedCue = true;
        this.audio.play('packed', { vol: 0.7 });
        me.view.root.updateWorld(null, true); const hw = me.view.hand.world;
        this.effects.sparkle(hw[12], hw[13] + 0.1, hw[14], [0.75, 0.93, 1], 12, 0.5); this.effects.flash(hw[12], hw[13] + 0.1, hw[14], 0.7, [0.85, 0.96, 1]);
        this.ui.chargeFull();
        if (navigator.vibrate && this.ui.isTouch) try { navigator.vibrate(12); } catch (e) { /* ignore */ }
      }
    } else if (me.charge > 0) {
      if (canFire) this.fire(me.charge);
      else if (nowS - me.lastThrow < cd) me.queued = me.charge;
      me.charge = 0;
    } else if (tap && !me.frozen) {
      // quick tap: cock the arm for a blink (so the overhand throw reads), then a light throw
      const holding = W.id !== 'snowball' && W.id !== 'golden';
      if (canFire && !me.tapDelay) { if (holding) this.fire(0.3); else { me.tapDelay = 0.08; me.view.windUp(); } }
      else if (!canFire) me.queued = 0.3;
    } else if (me.tapDelay > 0) {
      me.tapDelay -= dt;
      if (me.tapDelay <= 0) { me.tapDelay = 0; if (canFire) this.fire(0.3); }
    } else if (me.queued && canFire) { this.fire(me.queued); me.queued = 0; }
    if (!(me.charge > 0)) me.packedCue = false;
    if ((me.ammo[me.weapon] | 0) <= 0 && me.reloadT <= 0 && !me.eff.frenzy) this.startReload();
    if (inp.reload && !me.building && (me.ammo[me.weapon] | 0) < W.clip && me.reloadT <= 0) this.startReload();
    // scooping snow for building
    me.scooping = false;
    const wantScoop = inp.reload && m.grounded && !me.frozen && !(me.building && !this.mode.teams) && (me.building || (me.ammo[me.weapon] | 0) >= W.clip) && m.surface !== 'ice';
    if (wantScoop && sp < 2.5) {
      me.scooping = true; me.scoopT -= dt;
      if (me.scoopT <= 0 && (me.snow + me.snowPred) < MAX_SNOW) { me.scoopT = 0.45; me.snowPred++; this.send({ t: 'scoop' }); this.audio.play('crunch', { vol: 0.5 }); this.effects.splash(m.x + Math.sin(me.yaw) * 0.6, m.y + 0.1, m.z + Math.cos(me.yaw) * 0.6, 0.5); }
    }
    // footsteps & footprints
    if (m.grounded && sp > 1.2 && !m.sled && anim !== ANIM.slide) {
      const step = Math.floor(me.view.phase / Math.PI);
      if (step !== me.lastStep) {
        me.lastStep = step;
        if (m.surface === 'ice') this.audio.play('skate', { vol: 0.35 });
        else { this.audio.play('step', { vol: 0.25 + Math.min(0.3, sp * 0.03) }); this.effects.footprint(m.x, m.y, m.z, me.yaw, step % 2 ? 1 : -1); }
      }
    }
    if ((anim === ANIM.slide || anim === ANIM.roll) && m.grounded && sp > 2 && Math.random() < dt * 30) this.effects.splash(m.x - m.vx * 0.04, m.y + 0.05, m.z - m.vz * 0.04, 0.3);
    this.audio.sled(m.sled || me.zip || (racing && !this.ski.ride) ? sp : 0, ((m.sled || racing) && m.grounded) || !!me.zip);
    this.blowerSound();
    if ((m.sled || (racing && !this.whoosh.on && !this.ski.on)) && m.grounded && sp > 2) this.effects.sledSpray(m, me.yaw, sp, m.carve || 0, dt);
    if (this.env.night > 0.5 && Math.random() < dt * 0.6) this.effects.breath(m.x + Math.sin(me.yaw) * 0.25, m.y + me.view.height * 0.85, m.z + Math.cos(me.yaw) * 0.25);
    // view
    me.x = m.x; me.y = m.y; me.z = m.z; me.vx = m.vx; me.vz = m.vz;
    const carryTeam = me.team === 'peppermint' ? 'frost' : 'peppermint';
    const counter = (this.counterUntil || 0) > this.now;
    const myLook = (aiming || me.charge > 0) && this.aimPoint ? this.aimPoint : this.lookFor(me, m.x, m.z, me.yaw);
    const fly = this.flight.on && this.flight.p, seat = this.sky.on ? this.sky.mySeat() : this.delivery.on ? this.delivery.mySeat() : fly ? this.flight.seat() : null; // (up on Pip's back, or in Santa's sleigh)
    if (me.riding) this.world_view.riders.push([m.x, m.y, m.z, me.yaw]);
    me.view.update(dt * (this.vs ?? 1), { look: fly ? null : myLook, ride: (!!seat && !fly) || this.whoosh.on || !!this.ski.run, x: seat ? seat[0] : m.x, y: seat ? seat[1] : m.y, z: seat ? seat[2] : m.z, vx: fly || this.ski.on ? 0 : m.vx, vz: fly || this.ski.on ? 0 : m.vz, yaw: fly ? this.flight.yaw : me.yaw, pitch: this.rig.pitch, speed: this.ski.on ? 0 : sp, vy: m.vy, grounded: m.grounded || !!fly || this.ski.on, anim: fly ? ANIM.sled : this.ski.on ? ANIM.idle : anim, flags: ((me.flags || 0) & ~FLAG.crouch) | flags, crouch: !!m.crouch && !me.riding, warmth: me.warmth / me.max, charge: me.charge, aiming, carryTeam, chair: !!me.riding || !!fly, side: this.side || 1, lean: this.lean || 0, block: !!me.blocking, counter });
    if (this.whoosh.on) this.whoosh.pose(me.view); else if (this.ski.on) this.ski.pose(me.view);
    this.frozenFx(me, dt); this.ghostTrail(me, dt * (this.vs ?? 1));
    // a counter ready to go: icy sparkles swirl round you until you throw it
    if (counter && !this.effects.auras.has('counter')) {
      this.effects.auras.set('counter', (A, t) => {
        if (!this.me || !this.me.m || !((this.counterUntil || 0) > this.now)) return false;
        const p = this.me.m, h = this.me.view.height || 1.5;
        for (let i = 0; i < 6; i++) { const a = t * 5 + (i / 6) * 6.28, y = p.y + 0.2 + ((t * 0.9 + i / 6) % 1) * h; A.add(p.x + Math.cos(a) * 0.6, y, p.z + Math.sin(a) * 0.6, 0.09 + 0.03 * Math.sin(t * 12 + i), [0.55, 0.88, 1], 0.9); }
        return true;
      });
    }
    // packing a snowball: frost gathers round the hand, faster and brighter the tighter it's packed
    if (me.charge > 0.15 && !this.rig.fp && !this.effects.auras.has('charge')) {
      this.effects.auras.set('charge', (A, t) => {
        const me2 = this.me; if (!me2 || !(me2.charge > 0.15) || me2.frozen) return false;
        const hw = me2.view.hand.world, c = me2.charge, n = c >= 1 ? 7 : 3 + Math.round(c * 3), rr = 0.32 - c * 0.12;
        for (let i = 0; i < n; i++) { const a = t * (6 + c * 8) + (i / n) * 6.28; A.add(hw[12] + Math.cos(a) * rr, hw[13] + 0.05 + Math.sin(a * 1.3) * rr * 0.6, hw[14] + Math.sin(a) * rr, 0.05 + c * 0.04, c >= 1 ? [0.75, 0.94, 1] : [0.9, 0.97, 1], 0.5 + c * 0.5); }
        if (c >= 1) A.add(hw[12], hw[13] + 0.05, hw[14], 0.32 + 0.06 * Math.sin(t * 20), [0.6, 0.85, 1], 0.45);
        return true;
      });
    }
    this.updatePet(me, dt);
    this.updateInteract(dt, P);
  }

  updateRemotes(dt) {
    const delay = this.transport && this.transport.kind === 'local' ? 0.06 : 0.12;
    for (const p of this.players.values()) {
      if (p.isMe) continue;
      const b = p.buf;
      if (!b.length) continue;
      // (drawn as they were a moment ago, so there's always somewhere to be going: longer ago for the ones we hear about less)
      const want = Math.max(delay, (p.gap || 0) > 0.09 ? p.gap * 1.3 : 0); p.delay = p.delay === undefined ? want : p.delay + (want - p.delay) * Math.min(1, dt * 3); const rt = this.now - p.delay;
      let a = b[0], c = b[b.length - 1];
      for (let i = 0; i < b.length - 1; i++) if (b[i][9] <= rt && b[i + 1][9] >= rt) { a = b[i]; c = b[i + 1]; break; }
      let k = c[9] > a[9] ? (rt - a[9]) / (c[9] - a[9]) : 1;
      k = clamp(k, 0, 1.5);
      if (rt > c[9]) { a = c; k = 0; }
      const px = p.x, pz = p.z;
      p.x = a[0] + (c[0] - a[0]) * k; p.y = a[1] + (c[1] - a[1]) * k; p.z = a[2] + (c[2] - a[2]) * k;
      p.yaw = a[3] + wrapAngle(c[3] - a[3]) * k; p.pitch = a[4];
      p.anim = (k < 0.5 ? a : c)[5];
      const spd = Math.hypot(p.x - px, p.z - pz) / Math.max(dt, 1e-3);
      p.speed = p.speed + (Math.min(spd, 30) - p.speed) * Math.min(1, dt * 8);
      p.vx = (p.x - px) / Math.max(dt, 1e-3); p.vz = (p.z - pz) / Math.max(dt, 1e-3);
      if (Math.hypot(p.x - px, p.z - pz) > 3) { p.svx = 0; p.svz = 0; } // respawn/teleport: no bogus velocity
      else { const kv = Math.min(1, dt * 8); p.svx = (p.svx || 0) + (clamp(p.vx, -30, 30) - (p.svx || 0)) * kv; p.svz = (p.svz || 0) + (clamp(p.vz, -30, 30) - (p.svz || 0)) * kv; }
      const carryTeam = p.team === 'peppermint' ? 'frost' : 'peppermint';
      const near = Math.hypot(p.x - this.cam.pos[0], p.z - this.cam.pos[2]) < 140;
      p.view.root.visible = near;
      // frozen/thawed come straight from the server's messages; the interpolated snapshots lag a moment behind
      const anim = p.frozen ? ANIM.frozen : p.anim === ANIM.frozen ? ANIM.idle : p.anim;
      const lift = p.anim === ANIM.sled && !p.ridden && this.world_view.onLift(p.x, p.y, p.z); if (lift && near) this.world_view.riders.push([p.x, p.y, p.z, p.yaw]);
      if (near) { p.view.update(dt * (this.vs ?? 1), { look: Math.hypot(p.x - this.cam.pos[0], p.z - this.cam.pos[2]) < 30 ? this.lookFor(p, p.x, p.z, p.yaw) : null, ride: !!p.ridden || p.y > WHOOSH_Y || !!(p.flags & (FLAG.ski | FLAG.cab)), chair: lift || p.info.boss === 'show', x: p.x, y: p.ridden ? p.y + this.sky.seatOf(p.ridden.size) : p.y, z: p.z, vx: p.svx || 0, vz: p.svz || 0, yaw: p.yaw, pitch: p.pitch, speed: p.flags & (FLAG.ski | FLAG.cab) ? 0 : p.speed, vy: 0, grounded: p.anim !== ANIM.air, anim: p.flags & (FLAG.ski | FLAG.cab) ? ANIM.idle : anim, flags: p.flags, crouch: !!(p.flags & FLAG.crouch), warmth: p.warmth / (p.max || 100), charge: p.flags & FLAG.charging ? 0.6 : 0, carryTeam, side: p.flags & FLAG.left ? -1 : 1, lean: p.flags & FLAG.lean ? 1 : 0, block: !!(p.flags & FLAG.block) }); if (p.slid || p.y > WHOOSH_Y) this.whoosh.other(p, dt); if (p.sk || p.flags & FLAG.ski) this.ski.other(p, dt); this.frozenFx(p, dt); this.ghostTrail(p, dt * (this.vs ?? 1)); }
      if (p.anim !== ANIM.air && p.anim !== ANIM.under && p.speed > 1.5 && p.anim !== ANIM.sled && !(p.flags & FLAG.cab) && near && Math.hypot(p.x - this.me.m.x, p.z - this.me.m.z) < 30) {
        const step = Math.floor(p.view.phase / Math.PI);
        if (step !== p.lastStep) { p.lastStep = step; this.effects.footprint(p.x, p.y, p.z, p.yaw, step % 2 ? 1 : -1); }
      }
      this.updatePet(p, dt);
    }
  }

  // Perfect-dodge afterimages: one icy copy of the pose every few hundredths of a second (game time, so they
  // spread out along the dodge even in slow motion).
  ghostTrail(p, dt) {
    if (!(p.ghostN > 0) || !p.view) return;
    p.ghostT -= dt;
    if (p.ghostT <= 0) { p.ghostT = 0.045; const k = 4 - p.ghostN; this.effects.ghosts.snap(p.view, k % 2 ? [0.4, 0.78, 1.35] : [0.7, 0.92, 1.4], 0.42, 0.62 - k * 0.1); p.ghostN--; }
  }
  // A frozen player's ice: cracks spread as the wait runs out (wiggling speeds it up), and while friends
  // thaw it, it glows warm, drips and steams.
  frozenFx(p, dt) {
    if (!p.frozen || !p.view) return;
    if (p.thawAt && performance.now() - p.thawAt > 600) p.thawV = Math.max(0, (p.thawV || 0) - dt * 0.3);
    const v = p.view;
    v.thawK += ((p.thawV || 0) - v.thawK) * Math.min(1, dt * 6);
    const base = respawnDelay(this.mode, this.scores, p.team || (p.info && p.info.team));
    const wigs = p.isMe ? this.me.wiggles || 0 : p.wigs || 0;
    const need = base ? Math.max(base * 0.45, base - wigs * 0.3) : 0;
    const el = (performance.now() - (p.frozenAt || performance.now())) / 1000;
    v.crackK = Math.max(need ? Math.min(1, el / need) : Math.min(0.69, wigs * 0.03), v.thawK);
    // a ring on the snow round a frozen friend fills up, warm orange, as they're thawed (everyone sees it)
    if (v.thawK > 0.02 && !this.effects.auras.has('thaw' + p.id)) {
      this.effects.auras.set('thaw' + p.id, (A, t) => {
        if (!p.frozen || !this.players.has(p.id) || !(p.view.thawK > 0.01)) return false;
        const q = this.posOf(p), k = p.view.thawK, N = 28, y = q[1] + 0.08;
        for (let i = 0; i < N; i++) {
          const a = (i / N) * Math.PI * 2 - Math.PI / 2, on = i / N < k;
          const x = q[0] + Math.cos(a) * 0.95, z = q[2] + Math.sin(a) * 0.95;
          if (on) { A.addSolid(x, y, z, 0.16 + 0.03 * Math.sin(t * 10 - i * 0.5), [1, 0.55, 0.12], 0.95); A.add(x, y + 0.02, z, 0.09, [1, 0.8, 0.4], 0.8); }
          else A.addSolid(x, y, z, 0.08, [0.55, 0.65, 0.85], 0.5);
        }
        return true;
      });
    }
    if (v.thawK > 0.05) {
      const q = this.posOf(p), h = v.height || 1.6;
      if (Math.random() < dt * 14 * v.thawK) this.effects.soft.add(q[0] + (Math.random() - 0.5) * 1.1, q[1] + 0.2 + Math.random() * h, q[2] + (Math.random() - 0.5) * 1.1, 0, -0.5, 0, 0.6, 0.06, [0.6, 0.85, 1], { grav: 9, drag: 0.2, a: 0.9 });
      if (Math.random() < dt * 6 * v.thawK) this.effects.soft.add(q[0] + (Math.random() - 0.5) * 0.8, q[1] + h, q[2] + (Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 0.3, 0.9, (Math.random() - 0.5) * 0.3, 1.4, 0.35, [1, 1, 1], { grav: -0.2, drag: 0.8, grow: 2, a: 0.35 });
      if (Math.random() < dt * 8 * v.thawK) this.effects.glow.add(q[0] + (Math.random() - 0.5) * 1.2, q[1] + Math.random() * h, q[2] + (Math.random() - 0.5) * 1.2, 0, 0.8, 0, 0.6, 0.07, [1, 0.7, 0.35], { grav: -0.5, drag: 1 });
      p.dripT = (p.dripT || 0) - dt;
      if (p.dripT <= 0) { p.dripT = 0.5 + Math.random() * 0.5; this.audio.play('drip', { pos: q, vol: 0.25 * v.thawK, pitch: 0.9 + Math.random() * 0.4 }); }
    }
  }

  updatePet(p, dt) {
    if (!p.pet) return;
    const yaw = p.yaw, tx = p.x - Math.sin(yaw) * 1.4 + Math.cos(yaw) * 0.9, tz = p.z - Math.cos(yaw) * 1.4 - Math.sin(yaw) * 0.9;
    const pp = p.petPos;
    if (Math.hypot(pp[0] - tx, pp[2] - tz) > 12) { pp[0] = tx; pp[2] = tz; }
    const dx = tx - pp[0], dz = tz - pp[2], d = Math.hypot(dx, dz);
    if (d > 0.3) { const s = Math.min(1, dt * 4); pp[0] += dx * s; pp[2] += dz * s; }
    pp[1] = this.world.groundAt(pp[0], pp[2], p.y + 1).y;
    const hop = d > 0.4 ? Math.abs(Math.sin(performance.now() / 120)) * 0.15 : 0;
    p.pet.setPos(pp[0], pp[1] + hop, pp[2]);
    p.pet.setRot(0, d > 0.3 ? Math.atan2(dx, dz) : yaw, 0);
  }

  updateEnts(dt) {
    for (const r of this.ents.values()) {
      r.t += dt;
      if (r.e.k === 'gift') { const fall = Math.max(0, 1 - r.t / 1.2); r.node.setPos(r.e.x, r.e.y + fall * 12, r.e.z); r.node.setRot(Math.sin(r.t * 3) * fall * 0.3, r.t * 0.5, 0); }
      if (r.e.k === 'power') { const fall = Math.max(0, 1 - r.t / 1.4); r.node.setPos(r.e.x, r.e.y + fall * fall * 18, r.e.z); }
      if (r.e.k === 'chunk' && Math.random() < dt * 4) this.effects.glow.add(r.e.x + (Math.random() - 0.5) * 0.8, r.e.y + 0.5 + Math.random() * 0.3, r.e.z + (Math.random() - 0.5) * 0.8, 0, 0.6, 0, 0.7, 0.06, [0.85, 0.95, 1], { grav: 0, drag: 1 });
      if (r.node.spin) { r.node.spin.setRot(0, r.t * 2, 0); r.node.spin.setPos(0, (r.node.spinY ?? 1.1) + Math.sin(r.t * 2.5) * 0.15, 0); }
      if (r.node.beamCol && Math.random() < 0.25 + r.node.beamRank * 0.1 && this.me && Math.hypot(r.e.x - this.me.m.x, r.e.z - this.me.m.z) < 60) this.effects.beam(r.e.x, r.e.y, r.e.z, r.node.beamCol);
      // a piece that just got hit wobbles (it doesn't move: its collider stays put)
      if (r.parts && r.t < 3) this.popParts(r); if (r.boing > 0) r.boing = Math.max(0, r.boing - dt);
      if (r.e.k === 'build') {
        if (r.t < 0.18 && !r.parts) { const k = r.t / 0.18, sq = 1 - (1 - k) * (1 - k); r.node.setScale(1, 0.6 + 0.4 * sq, 1); }
        else if (r.shake > 0) { r.shake -= dt; const w = Math.sin(r.shake * 70) * r.shake * 0.12; r.node.setPos(r.e.x + w, r.e.y, r.e.z - w); if (r.shake <= 0) r.node.setPos(r.e.x, r.e.y, r.e.z); }
        else if (r.node.scale[1] !== 1) r.node.setScale(1, 1, 1);
      }
    }
    for (const v of Object.values(this.objViews)) if (v.visible && v.obj) v.setRot(0, performance.now() / 1500, 0);
  }

  // each step or slab lands with a puff and a note, going up the scale
  popParts(r) {
    const N = [0, 2, 4, 7, 9]; let played = false;
    while (r.popped < r.parts.length && r.parts[r.popped][6] <= r.t) {
      const p = r.parts[r.popped++]; if (p[7] === undefined) continue;
      this.effects.puff(p[1], p[2], p[3], 0.4, 4); if (played) continue; played = true;
      const i = Math.min(14, p[7]); this.audio.play('stepup', { pitch: Math.pow(2, (Math.floor(i / 5) * 12 + N[i % 5]) / 12), pos: [p[1], p[2], p[3]] });
    }
  }

  // ---- building (v0.38): pick a whole thing, look where you want it, tap. The preview is worked out by the same rules
  // the Room uses (shared/sim/smart.js); single blocks (behind the Blocks tile) still go piece by piece on a grid.
  updateBuild(dt) {
    const b = this.me.building; if (BLOCK_MENU.includes(b.piece) || b.piece === 'snowman') return this.updateBlock(dt);
    const me = this.me, m = me.m, f = this.rig.f, yaw = Math.atan2(f[0], f[2]), now = this.now; b.x = undefined;
    if (b.ghost) { this.scene.remove(b.ghost); b.ghost = null; b.key = null; }
    const moved = !b.at || b.at[3] !== b.piece || Math.hypot(m.x - b.at[0], m.z - b.at[1]) > 0.18 || Math.abs(yaw - b.at[2]) > 0.025 || now - b.planT > 0.6;
    if (moved && now - (b.planT ?? -9) > 0.09 && now > (b.restT || 0)) {
      b.planT = now; b.at = [m.x, m.z, yaw, b.piece];
      const ctx = { ...this.buildCtx(), L: this.L }, at = { x: m.x, y: m.grounded ? m.y : this.world.groundAt(m.x, m.z, m.y, 0.3).y, z: m.z }, plan = { steps: planSteps, bridge: planBridge, bouncer: planBouncer, fort: planFort }[b.piece]; ctx.me = at; ctx.players = ctx.players.filter((q) => q !== m);
      b.plan = plan(this.world, at, yaw, ctx);
      this.batch.preview(!b.plan.ok ? null : b.piece === 'fort' ? b.plan.parts : [{ parts: this.batch.partsOf(b.plan, b.piece) }]);
      if (b.plan.ok) this.snapTick(b.plan.to || b.plan.on ? b.piece + Math.round(b.plan.x * 4) + ',' + Math.round(b.plan.z * 4) + ',' + Math.round(b.plan.r * 8) : null);
    }
    if (now < (b.restT || 0)) { b.plan = null; b.at = null; }
    const P = b.plan, cost = this.mode.teams ? (b.piece === 'fort' ? FORT : BUILD_PIECES[b.piece]).cost : 0, poor = me.snow + me.snowPred < cost;
    b.ok = !!P && P.ok && !poor; b.why = poor ? `Need ${cost} snow` : P && !P.ok ? P.reason : '';
    const pulse = 0.85 + Math.sin(performance.now() / 160) * 0.15; this.ghostMat.tint = poor ? [1.5, 0.55, 0.55] : [0.62 * pulse, 1.05 * pulse, 1.5 * pulse];
  }
  // it's just clicked onto something: a tick you can hear and feel (not a rattle: only so often)
  snapTick(key) {
    const b = this.me.building; if (key === b.snapKey) return; const first = !b.snapKey; b.snapKey = key; if (!key || first || this.now - (b.snapT || 0) < 0.22) return; b.snapT = this.now;
    this.audio.play('snap', { vol: 0.5 }); if (this.ui.isTouch && navigator.vibrate) try { navigator.vibrate(6); } catch (e) { /* ignore */ }
  }
  buildCtx() {
    const m = this.me.m, A = this.mode.arena;
    return { me: m, arena: A ? this.L.arena : null, spawns: A ? [...this.L.spawns.peppermint, ...this.L.spawns.frost] : [], players: [...this.players.values()].filter((q) => !q.info.imp).map((q) => (q.isMe ? m : { x: q.x, y: q.y, z: q.z })) };
  }
  placeSmart() {
    const me = this.me, b = me.building, P = b.plan, m = me.m, r = (v) => Math.round(v * 100) / 100; if (this.now < (b.restT || 0)) return;
    if (!b.ok) { this.ui.buildHint(b.why || 'Not there', true); this.audio.play('nope'); return; }
    this.send({ t: 'st', s: [r(m.x), r(m.y), r(m.z), r(m.vx), r(m.vy), r(m.vz), r(me.yaw), r(this.rig.pitch), me.anim, me.flagsOut] });
    this.send(b.piece === 'fort' ? { t: 'build', k: 'fort', x: P.x, y: P.y, z: P.z, r: P.r } : { t: 'build', k: b.piece, x: P.x, y: P.y, z: P.z, r: P.r, a: P.a, b: P.b });
    if (this.mode.teams) me.snowPred -= (b.piece === 'fort' ? FORT : BUILD_PIECES[b.piece]).cost;
    me.view.onThrow(); this.batch.preview(null); b.restT = this.now + 0.9; b.plan = null; b.cheer = [{ fort: 'Ta-daa! Duck behind it and throw over the top', bouncer: 'Jump on it! Boing!', steps: 'Up you go!', bridge: 'Mind the edge!' }[b.piece], performance.now() + (SMART[b.piece] && b.piece !== 'bouncer' ? 0 : 4500)]; // (steps and bridges say "tap again to carry on" straight away) if (this.ui.isTouch && navigator.vibrate) try { navigator.vibrate(18); } catch (e) { /* ignore */ }
    // steps up to somewhere, or a bridge across: you'll want to use it now, so the bar gets out of the way
    if (P.to && b.piece !== 'fort') { this.cancelBuild(); this.ui.toast(b.piece === 'steps' ? 'Up you go!' : 'Mind the edge!', 'good', 'built'); }
  }

  // Aim-to-place: the ghost goes where the crosshair meets the snow, the castle or another piece,
  // snapped to the grid; on top of something it stacks, against the side of a piece it attaches.
  updateBlock(dt) {
    const me = this.me, b = me.building, m = me.m, B = BUILD_PIECES[b.piece]; this.batch.preview(null); b.plan = null;
    const gk = b.piece + (b.ground === false ? '' : ':g');
    if (b.key !== gk) {
      const old = b.ghost;
      b.ghost = new Node(pieceGeo(this, b.piece, b.ground !== false), this.ghostMat);
      if (old) { b.ghost.setPos(...old.pos); this.scene.remove(old); }
      this.scene.add(b.ghost); b.key = gk;
    }
    const now = performance.now();
    for (const [k, t] of b.pending) if (now > t) b.pending.delete(k);
    const cam = this.cam, f = this.rig.f, start = this.rig.fp ? 0.3 : this.rig.curDist + 0.3;
    const ox = cam.pos[0] + f[0] * start, oy = cam.pos[1] + f[1] * start, oz = cam.pos[2] + f[2] * start;
    const hit = castBuild(this.world, ox, oy, oz, f[0], f[1], f[2], BUILD_REACH + 1.5);
    const fl = Math.hypot(f[0], f[2]) || 1, yaw = this.rig.yaw + b.rot, ctx = { ...this.buildCtx(), pending: b.pending.keys() }, cost = this.mode.teams ? B.cost : 0;
    // (it lines up with what's there, holds still till you point somewhere else, and finds the nearest place that works)
    ctx.pending = [...ctx.pending]; let spot = placeNear(this.world, b.piece, yaw, hit, m, [f[0] / fl, f[2] / fl], ctx, b.last, b.rot), chk = spot.chk;
    // in the air and looking down (or aiming right at your own feet): build under yourself
    if (!m.grounded && b.piece !== 'snowman' && (this.rig.pitch < -0.7 || Math.hypot(spot.x - m.x, spot.z - m.z) < 1.3)) {
      const q = placeNear(this.world, b.piece, yaw, { x: m.x, y: m.y - 0.4, z: m.z, n: [0, 1, 0], col: null }, m, [0, 0], ctx, null, b.rot); if (q.chk.ok && Math.hypot(q.x - m.x, q.z - m.z) < 1.3) { spot = q; chk = q.chk; }
    }
    if (!chk.ok && /standing there/.test(chk.reason)) chk = { ok: false, reason: 'Jump, then place: it goes under you' };
    b.last = chk.ok ? spot : null; this.snapTick(chk.ok && spot.by && spot.by.build ? b.piece + spot.x.toFixed(1) + ',' + spot.y.toFixed(1) + ',' + spot.z.toFixed(1) : null);
    const snow = me.snow + me.snowPred;
    b.x = spot.x; b.y = spot.y; b.z = spot.z; b.r = spot.r; if (chk.ok) b.ground = chk.ground;
    b.ok = chk.ok && snow >= cost;
    b.why = !chk.ok ? chk.reason : snow < cost ? `Need ${cost} snow (you have ${Math.max(0, snow)})` : '';
    // glide the ghost between grid spots so it feels responsive but not jumpy
    const gp = b.ghost.pos, k = gp[1] === 0 && gp[0] === 0 ? 1 : Math.min(1, dt * 22);
    b.ghost.setPos(gp[0] + (spot.x - gp[0]) * k, gp[1] + (spot.y - gp[1]) * k, gp[2] + (spot.z - gp[2]) * k);
    b.ghost.setRot(0, spot.r, 0);
    const pulse = 0.85 + Math.sin(now / 160) * 0.15;
    this.ghostMat.tint = b.ok ? [0.62 * pulse, 1.05 * pulse, 1.5 * pulse] : [1.5, 0.55, 0.55];
  }
  placePiece(first) {
    const me = this.me, b = me.building; if (!b) return; if (SMART[b.piece] || b.piece === 'fort') { if (first) this.placeSmart(); return; }
    if (b.x === undefined) return;
    if (!b.ok) { if (first) { this.ui.buildHint(b.why, true); this.audio.play('nope'); } return; }
    const B = BUILD_PIECES[b.piece], key = pieceKey(b.piece, b.x, b.y, b.z);
    // send where I am first, so the server sees me standing on top when I build under myself
    const m = me.m, r2 = (v) => Math.round(v * 100) / 100;
    this.send({ t: 'st', s: [r2(m.x), r2(m.y), r2(m.z), r2(m.vx), r2(m.vy), r2(m.vz), r2(me.yaw), r2(this.rig.pitch), me.anim, me.flagsOut] });
    this.send({ t: 'build', k: b.piece, x: b.x, y: b.y, z: b.z, r: b.r });
    b.pending.set(key, performance.now() + 1500); b.lastKey = key;
    if (this.mode.teams) me.snowPred -= B.cost;
    me.view.onThrow();
    if (this.ui.isTouch && navigator.vibrate) try { navigator.vibrate(12); } catch (e) { /* ignore */ }
  }

  updateLift(dt) {
    const me = this.me, R = me.riding, P = this.world_view.liftPts;
    let total = 0; const segs = [];
    for (let i = 0; i < P.length - 1; i++) { const l = Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1], P[i + 1][2] - P[i][2]); segs.push(l); total += l; }
    R.d += dt * LIFT_SPEED; R.sendT -= dt;
    if (R.sendT <= 0) { R.sendT = 0.8; this.send({ t: 'move' }); }
    if (R.d >= total) {
      const top = this.L.lift.top; me.riding = null;
      me.m.x = top[0] + 4.5; me.m.z = top[1] - 1; me.m.y = this.world.groundAt(me.m.x, me.m.z, 60).y; me.m.vx = me.m.vz = me.m.vy = 0;
      this.ui.toast('Welcome to the summit! Try the sled run down', 'tip', 'summit');
      return;
    }
    let d = R.d, s = 0; while (s < segs.length - 1 && d > segs[s]) { d -= segs[s]; s++; }
    const a = P[s], b = P[s + 1], u = d / segs[s];
    me.m.x = a[0] + (b[0] - a[0]) * u - 1.6; me.m.y = a[1] + (b[1] - a[1]) * u - CHAIR; me.m.z = a[2] + (b[2] - a[2]) * u;
    me.m.vx = (b[0] - a[0]) / segs[s] * LIFT_SPEED; me.m.vz = (b[2] - a[2]) / segs[s] * LIFT_SPEED; me.m.vy = 0; me.m.grounded = true;
    me.yaw = Math.atan2(b[0] - a[0], b[2] - a[2]);
  }

  // ---- the Frostwatch Zipline (v0.17) ----
  // You hang from the trolley and whizz down the cable, over the curtain wall, braking at the end and dropping
  // onto the inner wall-walk. Jump to let go early (not while you're over the deck or the wall).
  startZip() {
    const me = this.me, Z = this.L.zip;
    me.zip = { t: Z.t0, v: 2.5, sendT: 0 };
    me.m.sled = false; me.m.vx = me.m.vz = me.m.vy = 0;
    this.send({ t: 'move' });
    this.audio.play('jump', { vol: 0.5, char: me.info.char });
    if (this.world_view.trolley) this.world_view.trolley.visible = false;
    this.ui.toast(this.ui.isTouch ? 'Wheee! Swipe up to let go' : 'Wheee! Press Space to let go', 'tip', 'zipline');
  }
  updateZip(dt, jump) {
    const me = this.me, m = me.m, Z = this.L.zip, zp = me.zip, L = zipLength(Z);
    zp.sendT -= dt;
    if (zp.sendT <= 0) { zp.sendT = 0.6; this.send({ t: 'move' }); }
    // a running start, then gravity on the cable up to top speed; the brake at the end
    if (zp.t > Z.t1 - 3.2 / L) zp.v = Math.max(5, zp.v - 22 * dt);
    else zp.v = Math.min(Z.top, zp.v + (zp.v < 6 ? 10 : 6) * dt);
    zp.t = Math.min(Z.t1, zp.t + zp.v * dt / L);
    const p = zipPoint(Z, zp.t), q = zipPoint(Z, Math.min(1, zp.t + 0.01)), ux = (Z.b[0] - Z.a[0]) / L, uz = (Z.b[2] - Z.a[2]) / L;
    m.x = p[0]; m.z = p[2]; m.y = p[1] - ZIP_HANG;
    m.vx = ux * zp.v; m.vz = uz * zp.v; m.vy = (q[1] - p[1]) / (0.01 * L) * zp.v;
    m.grounded = false; m.airT = 0; m.coyote = 0;
    me.yaw = Math.atan2(ux, uz);
    // letting go early: only once you're clear of the deck and not over the wall (you'd land in it)
    const overWall = Math.abs(m.z - 143) < 2.6, canLet = zp.t > Z.t0 + 0.08 && !overWall;
    if (zp.t >= Z.t1 || (jump && canLet)) {
      const early = zp.t < Z.t1;
      me.zip = null;
      if (this.world_view.trolley) this.world_view.trolley.visible = true;
      m.vx *= early ? 1 : 0.4; m.vz *= early ? 1 : 0.4; m.vy = early ? 3.5 : 0;
      this.audio.play(early ? 'jump' : 'land', { vol: 0.5, char: me.info.char });
      this.send({ t: 'move' });
    }
  }

  // ---- telescopes ----
  // Look through one: the view moves to the eyepiece and zooms in (swipe to look around, push the stick or
  // jump to step back). The overlook telescope points out over the frozen fjord, the summit one at the village.
  startScope(tp) {
    const me = this.me;
    this.scope = { tp, eye: [tp.x, tp.y + 1.55, tp.z], look: tp.look ?? 0, saved: { yaw: this.rig.yaw, pitch: this.rig.pitch } };
    this.rig.yaw = this.scope.look; this.rig.pitch = tp.pitch ?? -0.05;
    me.m.vx = me.m.vz = 0;
    this.audio.play('click');
    if (!this.scopeEl) {
      this.scopeEl = document.createElement('div'); this.scopeEl.className = 'scope';
      this.scopeEl.innerHTML = '<i></i><p></p>';
      document.body.appendChild(this.scopeEl);
    }
    this.scopeEl.querySelector('p').textContent = this.ui.isTouch ? 'Swipe to look around · push your left thumb to step back' : 'Move the mouse to look around · press W to step back';
    this.scopeEl.classList.add('on');
  }
  endScope() {
    if (!this.scope) return;
    this.rig.yaw = this.scope.saved.yaw; this.rig.pitch = this.scope.saved.pitch;
    this.scope = null;
    if (this.scopeEl) this.scopeEl.classList.remove('on');
  }

  updateInteract(dt, P) {
    const me = this.me, m = me.m;
    this.prompt = null;
    if (me.frozen || me.riding || me.zip || this.rails || this.hockey.on) return;
    if (this.scope) { this.prompt = { d: 0, label: 'Step back', icon: 'scope', act: () => this.endScope() }; return; }
    const near = (x, z, d, y) => Math.hypot(m.x - x, m.z - z) < d && (y === undefined || Math.abs(m.y - y) < 3);
    const tryOpen = (id) => this.tryOpen(id);
    // automatic pickups
    if (this.mode.loot === 'world') for (const p of this.L.presents) if (this.world_view.presentAlive.get(p.id) && near(p.x, p.z, 1.7, p.y)) tryOpen(p.id);
    for (const r of this.ents.values()) if ((r.e.k === 'gift' && r.t > 1.2) || r.e.k === 'pickup' || (r.e.k === 'power' && r.t > 1.2)) if (near(r.e.x, r.e.z, 1.9, r.e.y)) tryOpen(r.e.id);
    for (const rec of this.world_view.collectibles.values()) if (rec.vis && near(rec.c.x, rec.c.z, 2.2, rec.c.y - 1)) this.collect(rec.c.id);
    // button prompts
    const opts = [];
    { const s = this.home.spotFor(m); if (s !== undefined) opts.push({ d: 1.7, label: s ? 'Change the ' + s.name.toLowerCase() : 'Decorate the cabin', icon: 'hammer', act: () => this.ui.homeSheet(this, s && s.id) }); }
    for (const n of this.L.npcs) if (!(n.herd && this.herd.canFly()) && near(n.x, n.z, n.talkR || 3.6) && Math.abs(m.y - n.y) < 6 && this.npcShown(n)) opts.push({ d: Math.hypot(m.x - n.x, m.z - n.z), x: n.x, z: n.z, label: n.race ? 'Race the Waddle Gang' : 'Talk to ' + n.name, icon: n.race ? 'sled' : 'talk', act: () => (n.race ? this.ui.irisOut(() => this.send({ t: 'race', a: 'join' })) : this.send({ t: 'talk', npc: n.id })) });
    this.things.prompts(opts, m);
    if (this.explore) this.explore.prompts(opts, m);
    if (this.delve) this.delve.prompts(opts, m);
    this.whoosh.prompts(opts, m); this.peak.prompts(opts, m); this.ski.prompts(opts, m); this.hockey.prompts(opts, m); this.falls.prompts(opts, m);
    this.herd.prompts(opts, m); this.delivery.prompts(opts, m);
    if (this.mode.quests && !this.treeLit && this.shards.size >= 5 && near(0, 0, 8)) opts.push({ d: 0, label: 'Light the Great Tree!', icon: 'star', act: () => this.send({ t: 'light' }) });
    if (this.mode.id === 'freeRoam' && near(this.L.lift.base[0] + 2.2, this.L.lift.base[1], 4.5)) opts.push({ d: 1, label: 'Ride the chairlift', icon: 'lift', act: () => { me.riding = { d: 0, sendT: 0 }; me.m.sled = false; this.send({ t: 'move' }); this.audio.play('click'); } });
    // Frostwatch Overlook (v0.17): the zipline from the lookout deck, and the telescopes (here and on the summit)
    if (!this.mode.arena && this.L.zip) {
      const Z = this.L.zip, [bx, , bz] = Z.board;
      if (near(bx, bz, 1.9) && Math.abs(m.y - Z.deckY) < 1.2) opts.push({ d: 0.5, label: 'Ride the zipline', icon: 'lift', act: () => this.startZip() });
    }
    for (const tp of (this.telescopes ||= this.L.props.filter((q) => q.type === 'telescope'))) {
      if (near(tp.x, tp.z, 2.2, tp.y)) opts.push({ d: Math.hypot(m.x - tp.x, m.z - tp.z), x: tp.x, z: tp.z, label: 'Look through the telescope', icon: 'scope', act: () => this.startScope(tp) });
    }
    // the nearest one, but what you're facing counts for more than what's behind you
    const fx = Math.sin(me.yaw), fz = Math.cos(me.yaw), far = (o) => { if (o.x === undefined) return o.d; const dx = o.x - m.x, dz = o.z - m.z, l = Math.hypot(dx, dz) || 1; return o.d * (1.25 - 0.45 * (dx * fx + dz * fz) / l); };
    let best = null, bs = Infinity; for (const o of opts) { const q = far(o); if (q < bs) { bs = q; best = o; } }
    this.prompt = best;
  }
  tryOpen(id) { const t = this.openTried.get(id) || 0; if (performance.now() - t > 1200) { this.openTried.set(id, performance.now()); this.send({ t: 'open', id }); } }
  collect(id) {
    const t = this.openTried.get('col:' + id) || 0;
    if (performance.now() - t < 1500) return;
    this.openTried.set('col:' + id, performance.now());
    this.send({ t: 'collect', id });
  }

  dispose() {
    this.flight.dispose();
    this.alive = false;
    this.cancelBuild();
    for (const id of [...this.players.keys()]) this.removePlayer(id);
    for (const id of [...this.ents.keys()]) this.removeEnt(id);
    for (const v of Object.values(this.objViews)) this.scene.remove(v);
    this.scene.remove(this.snowballs.mesh);
    this.world_view.setArena(false); this.world.setArena(false);
    this.explore.dispose(); this.roll.dispose(); this.mobs.dispose(); this.harbour.dispose(); this.herd.dispose(); this.sky.dispose(); this.whoosh.dispose(); this.peak.dispose(); this.ski.dispose(); this.hockey.dispose(); this.falls.dispose(); this.delivery.dispose(); this.home.dispose(); this.batch.dispose();
    this.delve.dispose();
    if (this.transport) this.transport.close();
    this.audio.sled(0); this.audio.blower(0);
  }
}

Game.prototype['on_ent+'] = function (m) { this.addEnt(m.e); };
Game.prototype['on_ent-'] = function (m) { this.removeEnt(m.id, m.fx); };
Game.prototype['on_ent~'] = function (m) {
  const r = this.ents.get(m.id); if (!r) return;
  r.hp = m.hp; r.shake = 0.25;
  const B = BUILD_PIECES[r.e.p];
  if (r.parts) { r.worn = m.hp <= B.hp / 2; r.node.dirty = true; }
  else if (B && m.hp <= B.hp / 2 && !r.cracks) { r.cracks = new Node(this.assets.cached('cracks:' + r.e.p, () => { const g = new GB(); buildCracks(g, r.e.p); return g; }), this.mats.flat); r.node.add(r.cracks); }
  this.effects.splash(r.e.x, r.e.y + (B ? B.h * 0.6 : 1), r.e.z, 0.5);
};
Game.prototype.on_nobuild = function (m) { this.ui.buildHint(m.why, true); this.audio.play('nope'); if (this.me && this.me.building) this.me.building.pending.clear(); };
void RARITIES; void m4; void TEAMS; void buildPet;
