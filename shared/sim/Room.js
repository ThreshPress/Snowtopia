// The authoritative game simulation for one room. Pure JS with no DOM or Node APIs:
// it runs on the Node server, inside the browser for solo play, and on the host
// peer for artifact rooms. Clients send intents; the Room validates and decides.
import { inWorld, TICK_RATE, MAX_PLAYERS, TRUCE_RADIUS, PLAYER_HEIGHT, RECONNECT_GRACE, DAY_LENGTH, BASE_SPEED, ANIM, FLAG, CROUCH, STAMINA, BLOCK, HEAVY, STREAM, THAW, FREEZE_POSES, CHEST } from '../constants.js';
import { CHARACTERS, ABILITIES, PLAYABLE, PETS } from '../content/characters.js';
import { PACK_LOOKS } from '../content/pack.js';
import { LAUNCHERS, CONSUMABLES, COSMETICS, STARTER, BUILD_PIECES, BATTLE_MENU, FORT, MAX_SNOW, rollLoot, POOLS, launcherRange } from '../content/items.js';
import { QUESTS, questReady, NPC_CHATTER, BOT_LINE_GROUPS, LETTER, NPC_AFTER } from '../content/quests.js';
import { MODES } from '../content/modes.js';
import { getTerrain } from '../world/terrain.js';
import { getLayout, inArena, clampArena } from '../world/layout.js';
import { PhysicsWorld, stepBall, segCapsuleHit, newMover } from '../world/physics.js';
import { box, ramp, circle, topAt } from '../world/colliders.js';
import { safeName, randomName } from '../names.js';
import { ballStats, throwCooldown, expandThrow, numId, LAUNCHER_IDS, POWERS, powerBall, respawnDelay, reloadTime, ballInit, splitVel, BOOM } from './rules.js';
import { Explore } from './Explore.js';
import { Roll } from './Roll.js';
import { Keep, KEEP } from './Keep.js';
import { Castle } from './castle.js';
import { Mobs } from './Mobs.js';
import { MOBS } from '../content/mobs.js';
import { Delves, BOSS } from './delve.js';
import { Race } from './Race.js';
import { Herd } from './Herd.js';
import { Flight, FLY_KEY } from './Flight.js';
import { Delivery } from './Delivery.js';
import { Whoosh, lostCount } from './Whoosh.js';
import { herdCount } from '../world/herd.js';
import { POCKET_MIN_Y } from '../world/delves.js';
import { updateBot, makeBrain, helping } from './bots.js';
import { FEET } from '../content/explore.js';
import { snapRot, snapXZ, checkPlace, pieceCollider, unsupported, onGrid } from './build.js';
import { SMART, checkSmart, planFort, legCollider } from './smart.js';
import { SlopesRoom, slopesDone } from './Slopes.js';
import { Hockey } from './Hockey.js';
import { Falls, PLAYED } from './Falls.js';
import { SEEN, SUNG } from '../world/aurora.js';
import { onTop, medalsOf, skiKey } from '../world/slopes.js';
import { Peak, peakKey } from './Peak.js';
import { inCave } from '../world/caverns.js';
import { HILL_Z } from '../world/humbug.js';
import { SKY_IDS, SKY_MILESTONES, SKY_REWARD, skyCount } from '../world/skygifts.js';
import { TAU, rng } from '../math.js';
import { CRIT, PERFECT_DODGE, isStreakStep, starMult, STARS, BOUNTIES, BOUNTY_SET, bountiesFor, dayKey } from '../content/progression.js';
import { Road } from './Road.js';

const r2 = (v) => Math.round(v * 100) / 100;
const newStats = () => ({ freezes: 0, thaws: 0, frozen: 0, hits: 0, throws: 0, assists: 0, dmg: 0, presents: 0, caps: 0, score: 0, xp: 0, crits: 0, bonks: 0, pdodges: 0, bestStreak: 0, shutdowns: 0, blocks: 0, parries: 0, teamThaws: 0 });
// rarity of a rolled loot reward (for the light beam over a gift)
const lootRarity = (l) => (l.launcher ? LAUNCHERS[l.launcher].rarity : l.pool ? l.pool : l.pet ? 'legendary' : l.cosmetic ? 'epic' : l.coins >= 40 ? 'rare' : 'common');
// shortest distance from point (px,py,pz) to segment a->b
function segDist(ax, ay, az, bx, by, bz, px, py, pz) {
  const dx = bx - ax, dy = by - ay, dz = bz - az, l2 = dx * dx + dy * dy + dz * dz;
  const t = l2 > 1e-9 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy + (pz - az) * dz) / l2)) : 0;
  return Math.hypot(ax + dx * t - px, ay + dy * t - py, az + dz * t - pz);
}
const BOT_NAMES = ['Bot Biscuit', 'Bot Pudding', 'Bot Sprocket', 'Bot Noodle', 'Bot Muffin', 'Bot Pickle', 'Bot Gumdrop', 'Bot Waffle', 'Bot Twinkle', 'Bot Pebble'];

const WEATHER_LEN = { clear: [90, 80], sparkle: [50, 40], flurries: [80, 70], snow: [100, 70], windy: [60, 40], blizzard: [40, 15] };
const WIGGLE_SEC = 0.3, WIGGLE_FLOOR = 0.45, SLIDE_DODGE = 0.38, SLIDE_DODGE_CD = 0.8;

// messages that wait while someone's in a race on the fjord
const NOT_SKATING = new Set(['ability', 'open', 'talk', 'accept', 'buy', 'home', 'build', 'unbuild', 'scoop', 'light', 'horn', 'cmode', 'dlv', 'deer', 'peak', 'ski', 'whoosh', 'santarun', 'fly', 'race', 'au']);
const NOT_RACING = new Set(['throw', 'ability', 'use', 'open', 'collect', 'talk', 'accept', 'buy', 'home', 'build', 'unbuild', 'scoop', 'light', 'ring', 'sl', 'horn', 'cmode', 'goto', 'dlv', 'deer', 'peak']);

export class Room {
  constructor(opts = {}) {
    this.mode = MODES[opts.mode] || MODES.freeRoam;
    this.opts = opts;
    // a battle started from the castle circles (v0.18): one match, then everyone goes back to their world
    this.oneMatch = !!opts.oneMatch;
    this.code = opts.code || 'SOLO';
    this.send = opts.send || (() => {});
    this.rand = opts.rand || Math.random;
    this.botTarget = opts.bots ?? this.mode.botDefault;
    // Bot difficulty: easy / normal / hard, or auto (starts gentle and adapts to how the people in the room are doing)
    this.botMode = ['easy', 'normal', 'hard', 'auto'].includes(opts.botLevel) ? opts.botLevel : 'auto';
    this.botLevel = { easy: 0.15, normal: 0.5, hard: 0.85, auto: 0.3 }[this.botMode];
    this.isPublic = !!opts.isPublic;
    this.T = getTerrain();
    this.L = getLayout();
    this.world = new PhysicsWorld(this.L, this.T);
    if (this.mode.arena) this.world.setArena(true); // seal the arena gates
    this.overtime = false;
    this.players = new Map();
    this.balls = [];
    this.ents = new Map();
    this.nextId = 1;
    this.time = 0;
    this.tickN = 0;
    this.dayOffset = opts.dayOffset ?? DAY_LENGTH * (0.30 + this.rand() * 0.25);
    this.weather = 'flurries';
    this.weatherT = 70 + this.rand() * 60;
    this.santaT = 70 + this.rand() * 60;
    this.chests = new Map(this.L.chests.map((c) => [c.id, { open: false, t: 0 }]));
    this.presents = new Map(this.L.presents.map((p) => [p.id, { alive: true, t: 0 }]));
    this.shards = new Set();
    this.treeLit = false;
    this.scores = { peppermint: 0, frost: 0 };
    this.state = 'playing';
    this.stateT = 0;
    this.timeLeft = this.mode.timeLimit;
    this.round = 1;
    this.objectives = {};
    this.targetsHit = new Map();
    this.emptyT = 0;
    this.explore = new Explore(this, opts);
    this.road = new Road(this);
    this.buildGrp = 0; // (what was built in one go comes down in one go)
    this.keep = new Keep(this); // what the family's world remembers: builds and the cabin
    this.roll = new Roll(this); // giant snowballs and Penguin Bowling
    this.castle = new Castle(this);
    this.delve = new Delves(this); this.race = new Race(this); this.herd = new Herd(this); this.flight = new Flight(this); this.santaRun = new Delivery(this); this.whoosh = new Whoosh(this); this.peak = new Peak(this); this.slopes = new SlopesRoom(this); this.hockey = new Hockey(this); this.falls = new Falls(this); // (Aurora Lake: v0.49)
    this.mobs = new Mobs(this, opts); // Cookie Knights, Snow Moles and the Hat Bandit
    this.setupMode();
  }

  // ---------- lifecycle ----------
  setupMode() {
    if (this.mode.objective === 'present') {
      for (const team of ['peppermint', 'frost']) {
        const b = this.L.arena.bases[team];
        this.objectives[team] = { team, st: 'home', by: null, x: b.x, y: this.T.heightAt(b.x, b.z), z: b.z, t: 0 };
      }
    }
    if (this.mode.loot === 'arena') this.armPickups();
    if (this.mode.imps) this.mobs.populate();
    this.fillBots();
  }

  humanCount() { let n = 0; for (const p of this.players.values()) if (!p.bot && !p.imp) n++; return n; }
  isFull() { return this.humanCount() >= MAX_PLAYERS; }

  join(id, hello = {}) {
    if (this.isFull()) { this.send(id, { t: 'err', msg: 'Room is full' }); return null; }
    // (Jack Frost only for someone who's made friends with him)
    const C0 = PLAYABLE.includes(hello.char) ? CHARACTERS[hello.char] : null, char = C0 && (!C0.unlock || (Array.isArray(hello.collected) && hello.collected.includes(C0.unlock))) ? hello.char : 'jingle';
    // in a battle from the castle circles you're on the team of the circle you stood on
    const team = this.mode.teams ? (hello.team === 'peppermint' || hello.team === 'frost' ? hello.team : this.pickTeam()) : 'explorers';
    const p = this.makePlayer(id, { name: safeName(hello.name, this.rand), char, team, bot: false });
    p.token = hello.token || Math.random().toString(36).slice(2, 12);
    // (the Family Pack's looks go by `pack`, which the server works out from the code: a list that claims them doesn't count)
    p.pack = hello.pack === true;
    p.cosOwned = new Set([...STARTER.cosmetics, ...(Array.isArray(hello.cosmetics) ? hello.cosmetics.filter((c) => typeof c === 'string' && own(COSMETICS, c) && !COSMETICS[c].pack).slice(0, 300) : []), ...(p.pack ? PACK_LOOKS : [])]);
    p.cos = sanitizeCos(hello.cos, p.cosOwned, char);
    p.pet = petOk(hello.pet, p.pack);
    p.level = Math.max(1, Math.min(99, hello.level | 0)); if (typeof hello.games === 'number') p.games = Math.max(0, Math.min(999, hello.games | 0));
    if (this.mode.loot === 'world') {
      const owned = Array.isArray(hello.launchers) ? hello.launchers.filter((w) => LAUNCHERS[w] && !LAUNCHERS[w].hidden) : [];
      for (const w of owned) p.weapons.add(w);
      for (const k of Object.keys(CONSUMABLES)) p.cons[k] = Math.max(0, Math.min(CONSUMABLES[k].max, (hello.consumables || {})[k] | 0));
      p.coins = Math.max(0, Math.min(999999, hello.coins | 0));
      p.collected = new Set(Array.isArray(hello.collected) ? hello.collected.filter((s) => typeof s === 'string' && s.length < 40).slice(0, 500) : []);
      p.quests = sanitizeQuests(hello.quests);
      p.stars = {};
      if (hello.stars && typeof hello.stars === 'object') for (const w of p.weapons) p.stars[w] = Math.max(0, Math.min(STARS.max, hello.stars[w] | 0));
      p.bounty = sanitizeBounty(hello.bounty);
      if (typeof hello.weapon === 'string' && p.weapons.has(hello.weapon)) p.weapon = hello.weapon;
    }
    for (const w of p.weapons) p.ammo[w] = LAUNCHERS[w].clip;
    this.players.set(id, p);
    this.spawnAt(p);
    // back from a battle: you arrive at the castle circles, not the village
    if (!this.mode.teams && hello.at === 'castle') { const [x, z] = this.castle.spawnSpot(); p.m = newMover(x, this.world.groundAt(x, z, 5).y, z); p.yaw = 0; }
    this.send(id, this.welcome(p));
    this.keep.join(p, hello);
    this.broadcast({ t: 'pj', p: this.pub(p) }, id);
    this.fillBots();
    this.syncQuests(p);
    if (this.castle.active) this.send(id, this.castle.state());
    if (p.bounty) this.send(id, { t: 'bty', b: p.bounty });
    this.road.join(p, hello);
    return p;
  }

  resume(id, token, oldId) {
    const p = this.players.get(oldId);
    if (!p || p.token !== token || p.bot) return null;
    this.players.delete(oldId);
    p.id = id; p.connected = true; p.away = 0;
    this.players.set(id, p);
    this.broadcast({ t: 'pl', id: oldId }, id);
    this.broadcast({ t: 'pj', p: this.pub(p) }, id);
    this.send(id, this.welcome(p));
    this.syncQuests(p);
    if (p.bounty) this.send(id, { t: 'bty', b: p.bounty });
    return p;
  }

  disconnect(id) {
    const p = this.players.get(id);
    if (!p) return;
    p.connected = false; p.away = 0;
  }

  leave(id) {
    const p = this.players.get(id);
    if (!p) return;
    this.dropObjective(p);
    this.players.delete(id);
    for (const [eid, e] of this.ents) if (e.owner === id && e.kind === 'build' && this.mode.id !== 'freeRoam') this.removeEnt(eid, 'crumble');
    this.broadcast({ t: 'pl', id });
    this.fillBots();
  }

  makePlayer(id, o) {
    const ch = CHARACTERS[o.char];
    const p = {
      id, name: o.name, char: o.char, team: o.team, bot: o.bot || false, imp: o.imp || false, brain: null,
      connected: true, away: 0, token: null,
      m: newMover(0, 0, 0), yaw: 0, pitch: 0, anim: 0, flags: 0,
      warmth: ch.stats.warmth, maxWarmth: ch.stats.warmth, frozen: false, frozenT: 0, frozenBy: null, thaw: 0, invuln: 0, lastHit: -99, wiggle: 0, lastWig: -9, dodgeT: 0, slideCdS: 0,
      weapon: 'snowball', weapons: new Set(STARTER.launchers), ammo: {}, reloadT: 0, lastThrow: -99, seq: 0,
      abilityCd: 0, abilityT: 0, slideHit: new Set(),
      cons: { cocoa: 1, candy: 1, mallow: 0 }, eff: { speed: 0, shield: 0, shieldHits: 0, slow: 0, frenzy: 0, triple: 0, giant: 0 },
      snow: 12, lastScoop: 0, stats: newStats(), hitters: {},
      coins: 0, collected: new Set(), quests: {}, cosOwned: new Set(), cos: {}, pet: null, level: 1,
      lastStateT: 0, allowT: 0, allowY: 0, carrying: null, builds: [], lastChat: 0, home: null, spawnT: 0,
      streak: 0, counterT: -99, pdRoll: false, popN: 0, chief: false, stars: null, bounty: null,
      stamina: STAMINA.max, staminaT: -99, blocking: false, blockSince: -99, guardBreakT: -99, staSent: STAMINA.max,
      pose: 0, thawers: {}, thawSent: 0,
      games: 99, // (battles played already: hello.games, for bots.js helping)
    };
    return p;
  }

  pickTeam() {
    let a = 0, b = 0;
    for (const p of this.players.values()) { if (p.bot || p.imp) continue; if (p.team === 'peppermint') a++; else if (p.team === 'frost') b++; }
    return a <= b ? 'peppermint' : 'frost';
  }

  fillBots() {
    if (!this.mode.teams && !this.botTarget) {
      for (const p of [...this.players.values()]) if (p.bot && !p.imp) this.leaveBot(p);
      return;
    }
    const humans = [...this.players.values()].filter((p) => !p.bot && !p.imp);
    const bots = [...this.players.values()].filter((p) => p.bot && !p.imp);
    // team modes: botTarget is the total roster size; Adventure: number of bot buddies
    const target = Math.min(MAX_PLAYERS, this.mode.teams ? Math.max(humans.length, this.botTarget) : humans.length + this.botTarget);
    let need = target - humans.length - bots.length;
    while (need < 0 && bots.length) { this.leaveBot(bots.pop()); need++; }
    while (need > 0) { this.addBot(); need--; }
    if (this.mode.teams) {
      // rebalance bots so teams are even
      const count = (t) => [...this.players.values()].filter((p) => !p.imp && p.team === t).length;
      let guard = 8;
      while (Math.abs(count('peppermint') - count('frost')) > 1 && guard-- > 0) {
        const big = count('peppermint') > count('frost') ? 'peppermint' : 'frost';
        const bot = [...this.players.values()].find((p) => p.bot && !p.imp && p.team === big);
        if (!bot) break;
        bot.team = big === 'peppermint' ? 'frost' : 'peppermint';
        this.spawnAt(bot);
        this.broadcast({ t: 'pl', id: bot.id }); this.broadcast({ t: 'pj', p: this.pub(bot) });
      }
    }
  }

  addBot() {
    const id = 'b' + this.nextId++;
    const taken = new Set([...this.players.values()].map((p) => p.name));
    const name = BOT_NAMES.find((n) => !taken.has(n)) || 'Bot ' + this.nextId;
    let team = 'explorers';
    if (this.mode.teams) {
      let a = 0, b = 0;
      for (const p of this.players.values()) { if (p.imp) continue; if (p.team === 'peppermint') a++; else if (p.team === 'frost') b++; }
      team = a <= b ? 'peppermint' : 'frost';
    }
    const cast = PLAYABLE.filter((c) => !CHARACTERS[c].unlock), char = cast[Math.floor(this.rand() * cast.length)];
    const p = this.makePlayer(id, { name, char, team, bot: true });
    p.brain = makeBrain(this, p, this.rand);
    p.cos = { palette: Math.floor(this.rand() * 3), scarf: ['scarf_red', 'scarf_green', 'scarf_blue'][Math.floor(this.rand() * 3)] };
    if (this.mode.loot === 'world') { p.weapons.add(POOLS.uncommon[Math.floor(this.rand() * POOLS.uncommon.length)]); }
    for (const w of p.weapons) p.ammo[w] = LAUNCHERS[w].clip;
    this.players.set(id, p);
    this.spawnAt(p);
    this.broadcast({ t: 'pj', p: this.pub(p) });
  }

  leaveBot(p) { this.dropObjective(p); this.players.delete(p.id); this.broadcast({ t: 'pl', id: p.id }); }

  // an imp, their chief, or (mob) one of the creatures in content/mobs.js; returns it
  addImp(zone, chief = false, mob = null) {
    const id = 'i' + this.nextId++;
    const p = this.makePlayer(id, { name: mob ? MOBS[mob].name : chief ? 'Imp Chief' : zone.delve ? 'Frost Imp' : 'Snow Imp', char: mob || 'imp', team: 'imps', bot: true, imp: true });
    p.home = zone;
    // an Imp Chief: a big, tough imp with heavy snowballs and a guaranteed good drop
    if (chief) { p.chief = true; p.maxWarmth = p.warmth = 260; }
    p.brain = makeBrain(this, p, this.rand);
    for (const w of p.weapons) p.ammo[w] = LAUNCHERS[w].clip;
    if (mob) this.mobs.init(p, mob);
    this.players.set(id, p);
    this.spawnAt(p);
    this.broadcast({ t: 'pj', p: this.pub(p) });
    return p;
  }

  // where someone (re)appears: [x, z] on the ground, or [x, z, y] up in a delve
  spawnPoint(p) {
    if (p.imp) {
      const z = p.home; const a = this.rand() * TAU, d = this.rand() * z.r * 0.8;
      return [z.x + Math.cos(a) * d, z.z + Math.sin(a) * d, z.y];
    }
    // frozen in a delve: back at the furthest room you'd reached
    const cp = !p.bot && this.delve.checkpoint(p);
    if (cp) return cp;
    if (this.mode.teams) {
      const list = this.L.spawns[p.team];
      return list[Math.floor(this.rand() * list.length)].map((v) => v + (this.rand() - 0.5) * 1.5);
    }
    const list = this.L.spawns.freeRoam;
    return list[Math.floor(this.rand() * list.length)];
  }

  spawnAt(p) {
    const [x, z, y] = this.spawnPoint(p);
    const g = this.world.groundAt(x, z, y !== undefined ? y + 2 : 50);
    p.m = newMover(x, g.y, z);
    p.yaw = this.mode.teams ? (p.team === 'peppermint' ? 0 : Math.PI) : g.y > POCKET_MIN_Y ? 0 : Math.atan2(-x, -z); // (in a delve: facing on in)
    p.warmth = p.maxWarmth; p.frozen = false; p.thaw = 0; p.invuln = 1.5; p.spawnT = this.time; p.anim = ANIM.idle;
    p.allowT = 1; p.lastStateT = this.time; p.stamina = STAMINA.max; p.blocking = false; p.guardBreakT = -99;
    return [x, g.y, z];
  }

  welcome(p) {
    const ents = [...this.ents.values()].map((e) => this.pubEnt(e));
    return {
      t: 'welcome', you: p.id, token: p.token, code: this.code, mode: this.mode.id, time: r2(this.time), day: this.dayOffset, weather: this.weather,
      players: [...this.players.values()].map((q) => this.pub(q)), ents,
      chests: [...this.chests].filter(([, c]) => c.open).map(([id]) => id), refill: Object.fromEntries([...this.chests].filter(([, c]) => c.open).map(([id, c]) => [id, Math.ceil(c.t - this.time)])), // (refill: seconds till each fills up again)
      presents: [...this.presents].filter(([, c]) => !c.alive).map(([id]) => id),
      shards: [...this.shards], treeLit: this.treeLit, scores: this.scores, timeLeft: Math.ceil(this.timeLeft), state: this.state, ot: this.overtime,
      obj: Object.values(this.objectives), inv: this.inv(p), pos: [r2(p.m.x), r2(p.m.y), r2(p.m.z)], yaw: p.yaw, round: this.round,
      ex: this.explore.pub(), dv: this.delve.pubAll(), ro: this.roll.pub(), hk: this.hockey.pub(), au: this.falls.pub(), ho: this.keep.pub(),
    };
  }

  pub(p) {
    const o = { id: p.id, name: p.name, char: p.char, team: p.team, bot: p.bot, imp: p.imp, cos: p.cos, pet: p.pet, level: p.level, max: p.maxWarmth, warmth: p.warmth, frozen: p.frozen, weapon: p.weapon };
    if (p.chief) o.chief = 1;
    if (p.mob) Object.assign(o, this.mobs.pub(p));
    if (p.boss) o.boss = p.boss;
    if (p.decoy) o.dc = 1;
    if (p.frozen) o.ps = p.pose;
    return o;
  }
  pubEnt(e) { const o = { id: e.id, k: e.kind, x: r2(e.x), y: r2(e.y), z: r2(e.z) }; if (e.r) o.r = r2(e.r); if (e.piece) o.p = e.piece; if (e.a) o.a = e.a; if (e.b) o.b = e.b; if (e.ground) o.g = 1; if (e.team) o.tm = e.team; if (e.item) o.it = e.item; if (e.tier) o.tr = e.tier; if (e.hp) o.hp = e.hp; if (e.owner) o.o = e.owner; if (e.rr) o.rr = e.rr; return o; }
  inv(p) { return { t: 'inv', w: p.weapon, ws: [...p.weapons], ammo: p.ammo, cons: p.cons, snow: p.snow, coins: p.coins }; }

  broadcast(msg, except) {
    for (const p of this.players.values()) if (!p.bot && p.connected && p.id !== except) this.send(p.id, msg);
  }

  // ---------- messages from clients ----------
  message(id, m) {
    const p = this.players.get(id);
    if (!p || !m || typeof m.t !== 'string') return;
    if (p.race && NOT_RACING.has(m.t)) return; // (out on the Fjord Run there's only the race)
    if (p.hk && NOT_SKATING.has(m.t)) return; // (and on the rink there's only the hockey)
    switch (m.t) {
      case 'st': return this.onState(p, m.s);
      case 'throw': return this.onThrow(p, m);
      case 'reload': return this.startReload(p);
      case 'equip': if (p.weapons.has(m.w)) { p.weapon = m.w; this.send(p.id, this.inv(p)); } return;
      case 'ability': return this.useAbility(p, m);
      case 'use': return this.useItem(p, m.i);
      case 'open': return this.onOpen(p, m.id);
      case 'collect': return this.onCollect(p, m.id);
      case 'talk': return this.onTalk(p, m.npc);
      case 'accept': return this.onAccept(p, m.q);
      case 'buy': return this.onBuy(p, m.item);
      case 'home': return this.keep.furnish(p, m.i);
      case 'keep': return this.keep.onKeep(p, m);
      case 'cos': return this.onCos(p, m);
      case 'build': return this.onBuild(p, m);
      case 'unbuild': return this.onUnbuild(p);
      case 'scoop': return this.onScoop(p);
      case 'light': return this.onLight(p);
      case 'ring': return this.explore.ring(p);
      case 'ach': this.road.achieved(p, m.id); break;
      case 'emote': if (this.time - p.lastChat > 0.8 && typeof m.e === 'number') { p.lastChat = this.time; this.broadcast({ t: 'emote', id: p.id, e: m.e | 0 }); } return;
      case 'say': if (this.time - p.lastChat > 0.8 && typeof m.s === 'number') { p.lastChat = this.time; this.broadcast({ t: 'say', id: p.id, s: m.s | 0 }); } return;
      case 'move': p.allowT = Math.max(p.allowT, 1.2); return; // client announces sled/lift/leap movement
      case 'wig': return this.onWiggle(p);
      case 'sl': return this.onSlide(p);
      case 'ping': return this.send(p.id, { t: 'pong', c: m.c, s: r2(this.time) });
      case 'board': return this.send(p.id, this.board());
      // castle battles and family (v0.18)
      case 'horn': return this.castle.horn(p);
      case 'cmode': return this.castle.pick(p, m.mode);
      case 'goto': return this.castle.teleport(p, typeof m.to === 'string' ? m.to : '');
      // delves (v0.22): in through a door, out up the stairs, lighting a boiler
      case 'dlv': return this.delve.message(p, m);
      // the race down the Fjord Run (v0.31): on to the start line, or giving up
      case 'race': return this.race.message(p, m);
      // the reindeer round-up and the flight on Starlight Night (v0.32)
      case 'deer': return this.herd.message(p, m);
      case 'fly': return this.flight.message(p, m);
      case 'santarun': return this.santaRun.message(p, m); // (the Big Delivery, v0.40)
      // the Whoosh, the penguins' underground (v0.37): in at a hole
      case 'whoosh': return this.whoosh.message(p, m);
      case 'peak': return this.peak.message(p, m); // (Mount Humbug: v0.43)
      case 'ski': return this.slopes.message(p, m); // (Mount Marzipan: v0.44)
      case 'hk': return this.hockey.message(p, m); // (snow hockey: v0.49)
      case 'au': return this.falls.message(p, m); // (Aurora Falls and Skyglass)
    }
  }

  onState(p, s) {
    if (!Array.isArray(s) || s.length < 10 || p.frozen) return;
    for (let i = 0; i < 10; i++) if (typeof s[i] !== 'number' || !isFinite(s[i])) return;
    const [x, y, z, vx, vy, vz, yaw, pitch, anim, flags] = s;
    const dt = Math.max(0.05, this.time - p.lastStateT);
    const ch = CHARACTERS[p.char].stats;
    let maxV = BASE_SPEED * ch.speed * 1.45 * 1.45 * 1.35 + 2;
    if (flags & FLAG.carrying) maxV *= 1;
    if (anim === ANIM.sled || anim === ANIM.slide || anim === ANIM.roll || p.allowT > 0 || p.eff.speed > 0) maxV = 32;
    const d = Math.hypot(x - p.m.x, z - p.m.z);
    // racing (v0.31): out on the fjord, past the edge of the world, only along the run (Race.moved)
    if (p.race) {
      if ((p.race.fly ? this.flight : p.race.gift ? this.santaRun : p.race.whoosh ? this.whoosh : p.race.ski ? this.slopes : this.race).moved(p, x, y, z)) { p.m.x = x; p.m.y = y; p.m.z = z; p.m.vx = vx; p.m.vy = vy; p.m.vz = vz; p.yaw = yaw; p.pitch = pitch; p.anim = anim === ANIM.slide ? ANIM.slide : ANIM.sled; p.flags = 4 | (p.race.fly || p.race.gift ? FLAG.ride : p.race.ski ? (p.race.lift ? FLAG.cab : FLAG.ski | (p.race.g === 'ski' ? FLAG.skis : 0)) : 0); p.blocking = false; }
      p.lastStateT = this.time;
      return;
    }
    if (d > maxV * dt + 2.5 || !(inWorld(x, z, -2) || (onTop(x, z, -2) && onTop(p.m.x, p.m.z, -2))) || y < this.T.heightAt(x, z) - 3) {
      this.send(p.id, { t: 'cor', p: [r2(p.m.x), r2(p.m.y), r2(p.m.z)] });
      p.lastStateT = this.time;
      return;
    }
    if (this.mode.arena && !inArena(this.L.arena, x, z, 2.5)) { this.send(p.id, { t: 'cor', p: [r2(p.m.x), r2(p.m.y), r2(p.m.z)] }); p.lastStateT = this.time; return; }
    // delves: only the Room moves you between the ground and a delve (through its door), and in one you can't
    // be past a gate that's still shut
    if ((y > POCKET_MIN_Y) !== (p.m.y > POCKET_MIN_Y) || (y > POCKET_MIN_Y && !(inCave(y) ? this.peak.allowed(x, y, z) : this.delve.allowed(x, y, z)))) {
      this.send(p.id, { t: 'cor', p: [r2(p.m.x), r2(p.m.y), r2(p.m.z)] }); p.lastStateT = this.time; return;
    }
    p.m.x = x; p.m.y = y; p.m.z = z; p.m.vx = vx; p.m.vy = vy; p.m.vz = vz;
    if (anim === ANIM.air) p.lastAirT = this.time; // (jumping clears a snow wave)
    p.yaw = yaw; p.pitch = pitch; p.anim = anim === ANIM.frozen || anim > ANIM.zip || anim < 0 ? ANIM.idle : anim | 0; p.flags = (flags | 0) & ~(FLAG.shield | FLAG.slowed | FLAG.frenzy | FLAG.carrying | FLAG.ride | FLAG.ski | FLAG.skis | FLAG.cab);
    // crouch only counts on your feet and at crouching speed (otherwise it would just be a smaller hitbox)
    const crouchMax = BASE_SPEED * ch.speed * CROUCH.speed * 1.4 * 1.3 + 1;
    if ((p.flags & FLAG.crouch) && (anim === ANIM.air || anim === ANIM.run || anim === ANIM.slide || anim === ANIM.roll || anim === ANIM.sled || d > crouchMax * dt + 0.6)) p.flags &= ~FLAG.crouch;
    // blocking: on your feet, not mid-dodge, with some stamina, and not while your guard is broken
    const blk = !!(p.flags & FLAG.block) && anim !== ANIM.air && anim !== ANIM.slide && anim !== ANIM.roll && anim !== ANIM.sled && p.stamina > 0 && this.time > p.guardBreakT;
    if (blk && !p.blocking) p.blockSince = this.time;
    p.blocking = blk;
    if (!blk) p.flags &= ~FLAG.block;
    p.lastStateT = this.time;
  }

  canThrow(p, w) {
    if (p.frozen || p.race || this.state !== 'playing' || !p.weapons.has(w) || p.blocking) return false;
    if (p.hk && this.hockey.g && this.hockey.g.who === p.hk.k) return false; // (that's a hockey stick you've got there)
    if (p.reloadT > 0 && !(p.eff.frenzy > 0)) return false;
    const cd = throwCooldown(p.char, w, p.eff.frenzy > 0);
    if (this.time - p.lastThrow < cd * 0.7) return false;
    if (!(p.eff.frenzy > 0) && (p.ammo[w] | 0) <= 0) return false;
    return true;
  }

  onThrow(p, m) {
    const w = m.w;
    if (!LAUNCHERS[w] || !Array.isArray(m.o) || !Array.isArray(m.v)) return;
    if (![...m.o, ...m.v].every((n) => typeof n === 'number' && isFinite(n))) return;
    if (!this.canThrow(p, w)) { this.send(p.id, this.inv(p)); return; }
    const c = Math.max(0, Math.min(1, +m.c || 0));
    const bs = ballStats(p.char, w, c);
    const sp = Math.hypot(m.v[0], m.v[1], m.v[2]);
    if (sp > bs.maxSpeed * 1.1) return;
    const od = Math.hypot(m.o[0] - p.m.x, m.o[1] - (p.m.y + 1.3), m.o[2] - p.m.z);
    if (od > 4.5) return;
    this.doThrow(p, w, m.o, m.v, c, (m.s | 0) || ++p.seq, m.h === -1 ? -1 : 1);
  }

  doThrow(p, w, o, v, c, seq, hand = 1) {
    // a stream (Snow Blower) counts as one throw per burst of spray, not one per puff
    const stream = !!LAUNCHERS[w].stream;
    if (!stream || this.time - p.lastThrow > STREAM.burst) { p.stats.throws++; if (stream) p.burst = (p.burst | 0) + 1; }
    p.lastThrow = this.time;
    p.seq = seq;
    if (!(p.eff.frenzy > 0)) {
      p.ammo[w] = (p.ammo[w] | 0) - 1;
      if (p.ammo[w] <= 0) this.startReload(p);
    }
    let pw = '';
    if (p.eff.triple > 0) pw += 't';
    if (p.eff.giant > 0) { pw += 'g'; p.eff.giant--; if (p.eff.giant <= 0) this.send(p.id, { t: 'pow-', k: 'giant' }); }
    const bs = powerBall(ballStats(p.char, w, c), pw);
    if (this.mode.loot === 'world' && p.stars) bs.dmg *= starMult(p.stars[w]);   // launcher stars (Adventure)
    if (p.chief) { bs.dmg *= 1.35; bs.r *= 1.35; }
    // the throw right after a perfect dodge is a counter: every snowball in it crits
    const ctr = this.time < p.counterT;
    if (ctr) p.counterT = -99;
    const on = numId(p.id);
    for (const b of expandThrow(on, seq, w, v, pw)) {
      const r = bs.r * (b.rs || 1);
      this.balls.push({
        key: p.id + ':' + seq + ':' + b.k, owner: p.id, team: p.team, imp: p.imp, w,
        x: o[0], y: o[1], z: o[2], vx: b.vx, vy: b.vy, vz: b.vz, r, g: bs.g, bounce: bs.bounce, dmg: bs.dmg, splash: bs.splash, knock: bs.knock, age: 0,
        c, ox: o[0], oz: o[2], b0: bs.bounce, ctr, wob: b.wob || null, ...ballInit(w, b.vx, b.vz, r, bs.dmg, bs.splash, bs.knock),
        ...(stream ? { bu: p.burst } : null), ...(pw ? { pw } : null),
      });
    }
    const th = { t: 'th', id: p.id, s: seq, w, c: r2(c), o: o.map(r2), v: v.map(r2) };
    if (hand === -1) th.h = -1; // thrown with the left hand (peeking left round cover)
    if (pw) th.pw = pw;
    this.broadcast(th, p.bot ? undefined : p.id);
    if (pw && !p.bot) this.send(p.id, { t: 'pwth', s: seq, pw }); // the thrower's own client already drew its ball(s)
  }

  startReload(p) {
    const W = LAUNCHERS[p.weapon];
    if (!W || p.reloadT > 0 || (p.ammo[p.weapon] | 0) >= W.clip) return;
    p.reloadT = reloadTime(p.weapon);
  }

  // ---------- simulation ----------
  tick(dt = 1 / TICK_RATE) {
    this.time += dt; this.tickN++;
    if (this.state === 'ended') {
      this.stateT -= dt;
      // a castle battle doesn't start again: everyone's sent back to their world
      if (this.stateT <= 0) { if (!this.oneMatch) this.reset(); else if (!this.backSent) { this.backSent = true; this.broadcast({ t: 'back' }); } }
    } else if (this.state === 'roundEnd') {
      this.stateT -= dt;
      if (this.stateT <= 0) this.newRound();
    } else if (this.mode.timeLimit) {
      this.timeLeft -= dt;
      if (this.timeLeft <= 0) this.timeUp();
    }
    this.explore.tick(dt);
    this.castle.tick(dt);
    this.delve.tick(dt); this.race.tick(); this.herd.tick(dt); this.flight.tick(); this.santaRun.tick(); this.whoosh.tick(); this.peak.tick(dt); this.slopes.tick(); this.falls.tick(dt); this.hockey.tick(dt); this.world.bob(this.time);
    this.mobs.tick(dt);
    for (const p of [...this.players.values()]) this.tickPlayer(p, dt);
    this.roll.tick(dt);
    this.keep.tick(dt);
    this.tickBalls(dt);
    this.tickEnts(dt);
    this.tickDrops(dt);
    this.tickObjectives();
    this.tickWorld(dt);
    if (this.tickN % 1 === 0) this.snapshot();
    if (this.tickN % (TICK_RATE * 2) === 0) this.broadcast(this.board());
  }

  tickPlayer(p, dt) {
    if (!p.connected) {
      p.away += dt;
      if (p.away > RECONNECT_GRACE) { this.leave(p.id); return; }
    }
    if (p.allowT > 0) p.allowT -= dt;
    if (p.invuln > 0) p.invuln -= dt;
    if (p.dodgeT > 0) p.dodgeT -= dt;
    if (p.slideCdS > 0) p.slideCdS -= dt;
    // stamina: a little drain while holding a block, otherwise it comes back by itself after a short pause
    if (p.blocking) p.stamina = Math.max(0, p.stamina - STAMINA.blockHold * dt);
    else if (this.time - p.staminaT > STAMINA.delay) p.stamina = Math.min(STAMINA.max, p.stamina + STAMINA.regen * dt);
    if (!p.bot && this.tickN % 10 === 0 && Math.abs(p.stamina - p.staSent) >= 1) { p.staSent = p.stamina; this.send(p.id, { t: 'sta', v: Math.round(p.stamina) }); }
    if (p.abilityCd > 0) p.abilityCd -= dt;
    if (p.abilityT > 0) { p.abilityT -= dt; if (CHARACTERS[p.char].ability === 'slide') this.slideBonk(p); }
    for (const k of ['speed', 'shield', 'slow', 'frenzy', 'triple']) if (p.eff[k] > 0) p.eff[k] = Math.max(0, p.eff[k] - dt);
    if (p.reloadT > 0) {
      p.reloadT -= dt;
      if (p.reloadT <= 0) { p.reloadT = 0; p.ammo[p.weapon] = LAUNCHERS[p.weapon].clip; if (!p.bot) this.send(p.id, this.inv(p)); }
    }
    if (p.bot) { if (this.mode.teams && !(this.time < this.helpT)) { this.helpT = this.time + 1; this.help = helping(this); } if (this.state === 'playing' || this.state === 'ended') { if (p.boss) this.delve.bossTick(p, dt); else if (!(p.mob && this.mobs.tickMob(p, dt))) updateBot(this, p, dt); if (!this.players.has(p.id)) return; } }
    if (p.frozen) {
      p.anim = ANIM.frozen;
      const sinceFrozen = this.time - p.frozenT;
      if (p.imp && sinceFrozen > 1.4) { this.impPoof(p); return; }
      // thawing by friends: everyone standing close helps (and remembers that they helped)
      let helpers = 0, helper = null;
      for (const q of this.players.values()) {
        if (q === p || q.frozen || q.imp || !q.connected) continue;
        const friendly = this.mode.thawAnyone ? !p.imp : q.team === p.team;
        if (!friendly) continue;
        if (Math.hypot(q.m.x - p.m.x, q.m.z - p.m.z) < THAW.radius && Math.abs(q.m.y - p.m.y) < 2) { helpers++; helper = q; p.thawers[q.id] = this.time; }
      }
      if (helpers) p.thaw += dt * (1 + 0.5 * (helpers - 1));
      else p.thaw = Math.max(0, p.thaw - dt * 0.5);
      // tell everyone how the thaw is going (a few times a second, only while it's moving), so the ice can glow
      // warmer and the frozen friend's tag can fill up
      const thp = Math.round((p.thaw / THAW.need) * 100);
      if (thp !== p.thawSent && (this.tickN % 4 === 0 || thp === 0) && p.thaw < THAW.need) { p.thawSent = thp; this.broadcast({ t: 'thp', id: p.id, v: Math.min(100, thp) }); }
      if (helpers && p.thaw >= THAW.need) this.thaw(p, helper);
      if (p.bot && !p.imp) p.wiggle += dt * 2.2; // bots wiggle too
      const need = this.unfreezeIn(p);
      if (p.frozen && need > 0 && sinceFrozen >= need && this.state === 'playing') {
        if (this.mode.respawn > 0) this.respawn(p); else this.thaw(p, null);
      }
      return;
    }
    // warmth regen
    const since = this.time - p.lastHit;
    let regen = since > 4 ? 5 : 0;
    for (const s of this.L.stations) if (Math.hypot(s.x - p.m.x, s.z - p.m.z) < s.r && Math.abs(s.y - p.m.y) < 4) { regen = Math.max(regen, 24); break; }
    if (!this.mode.teams && Math.hypot(p.m.x, p.m.z) < TRUCE_RADIUS && p.m.y < POCKET_MIN_Y && since > 1.5) regen = Math.max(regen, 12);
    // the warm vents in a delve's boss hall
    if (p.m.y > POCKET_MIN_Y && !p.imp && this.delve.ventNear(p)) regen = Math.max(regen, 18);
    if (regen && p.warmth < p.maxWarmth && !p.decoy) p.warmth = Math.min(p.maxWarmth, p.warmth + regen * dt);
    // passive snow gathering for building
    if (this.tickN % Math.round(TICK_RATE * 1.4) === 0 && p.snow < MAX_SNOW) p.snow++;
    // arena confinement for bots (humans are validated in onState)
    if (this.mode.arena && p.bot) clampArena(this.L.arena, p.m);
  }

  tickBalls(dt) {
    const keep = [];
    for (const b of this.balls) {
      b.age += dt;
      const sx = b.x, sy = b.y, sz = b.z;
      const hit = stepBall(b, dt, this.world);
      const ex = hit ? hit.x : b.x, ey = hit ? hit.y : b.y, ez = hit ? hit.z : b.z;
      if (this.explore.ev && this.explore.ballHit(b, sx, sy, sz, ex, ey, ez)) continue;
      if (this.roll.ballHit(b, sx, sy, sz, ex, ey, ez)) continue;
      if (this.delve.hitBarrel(b, sx, sy, sz, ex, ey, ez)) continue;
      if (this.herd.ballHit(b, sx, sy, sz, ex, ey, ez)) continue;
      if (this.hockey.g && this.hockey.ballHit(b, sx, sy, sz, ex, ey, ez)) continue;
      if (this.falls.ballHit(b, sx, sy, sz, ex, ey, ez)) continue;
      let victim = null, at = null;
      let head = false;
      for (const p of this.players.values()) {
        if (p.id === b.owner || !p.connected || (b.hits && b.hits.includes(p.id))) continue;
        if (Math.hypot(p.m.x - ex, p.m.z - ez) > 8 && Math.hypot(p.m.x - sx, p.m.z - sz) > 8) continue;
        // crouching players are a smaller target
        const cr = !p.imp && !p.frozen && (p.flags & FLAG.crouch);
        const box = p.boss ? BOSS[p.boss].hit : p.mob ? this.mobs.hitBox(p) : null;
        const hh = box ? box[0] : p.chief ? 1.7 : p.imp ? 1.0 : cr ? CROUCH.hitH : CROUCH.standH;
        const h = segCapsuleHit(sx, sy, sz, ex, ey, ez, p.m.x, p.m.y, p.m.z, hh, (box ? box[1] : p.chief ? 0.85 : cr ? CROUCH.hitR : CROUCH.standR) + b.r);
        if (h) { victim = p; at = h; head = h.y - p.m.y >= hh * CRIT.headFrac; break; }
        // a snowball whooshing right past someone mid-dodge is a perfect dodge too
        if (p.dodgeT > 0 && !p.pdRoll && !p.frozen && this.state === 'playing' && this.canHurt(b.team, b.imp, p) &&
          segDist(sx, sy, sz, ex, ey, ez, p.m.x, p.m.y + 0.8, p.m.z) < PERFECT_DODGE.nearMiss) this.perfectDodge(p, b);
      }
      if (victim) {
        this.ballHitsPlayer(b, victim, at, head);
        // the Aurora Comet flies on through, hitting harder for each person it passes (Northern Lights)
        if (b.pierce > 0) { b.pierce--; (b.hits ||= []).push(victim.id); b.dmg *= 1.25; keep.push(b); continue; }
        this.splash(b, at.x, at.y, at.z, victim);
        if (LAUNCHERS[b.w].split) this.splitBall(b, at.x, at.y, at.z);
        if (b.w === 'boulder') this.delve.boulderLanded(b, at.x, victim.m.y, at.z);
        continue;
      }
      if (hit) {
        if (hit.kind === 'col') this.ballHitsCollider(b, hit.col);
        if (hit.kind !== 'gone') { this.splash(b, hit.x, hit.y, hit.z, null); if (LAUNCHERS[b.w].split) this.splitBall(b, hit.x, hit.y, hit.z); }
        if (b.w === 'boulder' && hit.kind !== 'gone') this.delve.boulderLanded(b, hit.x, hit.y, hit.z);
        continue;
      }
      // a boomerang coming home: catch it and you get the throw back
      if (b.boom && b.bt > b.boom[6] * 0.6) {
        const o = this.players.get(b.owner);
        if (o && !o.frozen && Math.hypot(o.m.x - b.x, o.m.y + 1.1 - b.y, o.m.z - b.z) < BOOM.catchR) {
          const W = LAUNCHERS[b.w];
          if (o.weapons.has(b.w)) { o.ammo[b.w] = Math.min(W.clip, (o.ammo[b.w] | 0) + 1); if (o.reloadT > 0 && o.weapon === b.w) o.reloadT = 0; }
          this.broadcast({ t: 'catch', b: b.key, id: o.id });
          if (!o.bot) this.send(o.id, this.inv(o));
          continue;
        }
      }
      if (b.age < 6) keep.push(b);
    }
    this.balls = keep;
  }

  // A Snow Globe shatters: six little snowballs hop out in a ring from where it burst. Everyone is told where,
  // and makes the same ring (splitVel), so their little snowballs fly where the Room's do.
  splitBall(b, x, y, z) {
    const W = LAUNCHERS[b.w], bit = LAUNCHERS.globebit, o = [x, y + 0.35, z];
    splitVel(b.key, W.split).forEach((v, k) => this.balls.push({
      key: b.key + 's' + k, owner: b.owner, team: b.team, imp: b.imp, w: 'globebit',
      x: o[0], y: o[1], z: o[2], vx: v[0], vy: v[1], vz: v[2], r: bit.r, g: bit.grav, bounce: bit.bounce, dmg: bit.dmg, splash: 0, knock: 0, age: 0,
      c: 0, ox: o[0], oz: o[2], b0: bit.bounce, ctr: false, wob: null, ...ballInit('globebit', v[0], v[2], bit.r, bit.dmg, 0, 0),
    }));
    this.broadcast({ t: 'spl', k: b.key, id: b.owner, o: o.map(r2) });
  }

  canHurt(attackerTeam, attackerImp, victim) {
    if (victim.imp && attackerImp) return false;
    if (this.mode.teams) return attackerTeam !== victim.team;
    if (!victim.imp && !attackerImp && !this.mode.pvp) return false;
    return true;
  }

  ballHitsPlayer(b, v, at, head) {
    if (!this.canHurt(b.team, b.imp, v) || this.state !== 'playing') { this.broadcast({ t: 'hit', id: v.id, by: b.owner, b: b.key, d: 0, x: r2(at.x), y: r2(at.y), z: r2(at.z), f: 'friend' }); return; }
    this.damage(v, b.dmg, b.owner, b, at, head);
  }

  // Critical hits: head bonks, counters after a perfect dodge and launcher perks. Returns [mult, kind].
  // Bots never land crits on people (keeps difficulty steady); people and bot-vs-bot scraps get them all.
  critFor(b, by, head, v) {
    if (by.bot && v && !v.bot) return [1, null];
    if (LAUNCHERS[b.w].stream) return [1, null]; // a spray of powder never crits
    const k = [];
    if (b.ctr) k.push(['counter', CRIT.counterMult]);
    if (head) k.push(['head', b.w === 'precision' ? 2 : CRIT.mult]);
    if (b.w === 'snowball' && b.c >= 0.95) k.push(['packed', CRIT.mult]);
    if (b.w === 'bauble' && b.bounce < b.b0) k.push(['bounce', CRIT.mult]);
    if (b.w === 'popper' && by && ++by.popN % 6 === 0) k.push(['brain', CRIT.mult]);
    if (b.w === 'puck' && b.b0 - b.bounce >= 2) k.push(['skip', CRIT.mult]);                          // Skip Shot
    if (b.w === 'boomerang' && b.boom && (b.bt || 0) > b.boom[6] * 0.5) k.push(['boom', CRIT.mult]);  // Return Trip
    if (b.w === 'goo' && v && v.eff && v.eff.slow > 0) k.push(['goo', CRIT.mult]);                  // Gooey Combo
    const mc = v && v.mob && this.mobs.crit(b, v); if (mc) k.push(mc);                                // in the back of a Cookie Knight, a dizzy Snow Mole
    if (b.w === 'globe') k.push(['globe', CRIT.mult]);                                                // Shatter
    if (!k.length) return [1, null];
    k.sort((x, y) => y[1] - x[1]);
    return [Math.min(CRIT.maxMult, k[0][1] + 0.25 * (k.length - 1)), k[0][0]];
  }

  // Sliding just as a snowball arrives: it misses, you warm up a little and your next throw is a counter.
  perfectDodge(p, b) {
    p.pdRoll = true; p.counterT = this.time + CRIT.counterWindow;
    p.warmth = Math.min(p.maxWarmth, p.warmth + PERFECT_DODGE.warmth);
    p.stamina = Math.min(STAMINA.max, p.stamina + STAMINA.perfectDodge); // skill gives some stamina back
    p.stats.pdodges++;
    this.broadcast({ t: 'pd', id: p.id, by: b ? b.owner : null, x: r2(p.m.x), y: r2(p.m.y), z: r2(p.m.z), wa: Math.round(p.warmth), st: Math.round(p.stamina) });
    this.bountyEvent(p, 'dodges');
    if (p.bot) this.botSay(p, 'dodge', 0.6);
  }

  damage(v, dmg, byId, b, at, head) {
    const by = this.players.get(byId);
    const base = { t: 'hit', id: v.id, by: byId, b: b ? b.key : null, x: r2(at.x), y: r2(at.y), z: r2(at.z) };
    const stream = !!(b && LAUNCHERS[b.w] && LAUNCHERS[b.w].stream);
    if (stream) base.s = 1; // (clients go easy on the fanfare for a spray: it hits many times a second)
    if (v.frozen || v.invuln > 0) { this.broadcast({ ...base, d: 0, f: 'ice' }); return; }
    // one of Jack Frost's ice copies: any hit at all shatters it
    if (v.decoy) { this.broadcast({ ...base, d: 0, f: 'ice' }); this.delve.decoyHit(v); return; }
    if (v.dodgeT > 0 && b) { if (!v.pdRoll) this.perfectDodge(v, b); this.broadcast({ ...base, d: 0, f: 'dodge' }); return; }
    // a Cookie Knight's cookie takes it, a mole under the snow only hears a thump (Mobs.onDamage)
    if (v.mob && this.mobs.onDamage(v, dmg, by && by.id ? by : null, b, base)) return;
    // blocking: snowballs from in front are mostly soaked up; just-in-time blocks are perfect
    let blocked = null;
    if (v.blocking && v.stamina > 0 && !v.frozen) {
      if (!b) dmg *= BLOCK.splash;
      else {
        const bl = Math.hypot(b.vx, b.vz) || 1, facing = -(b.vx * Math.sin(v.yaw) + b.vz * Math.cos(v.yaw)) / bl;
        if (facing > BLOCK.cone && stream) {
          // mittens up against a spray: it's soaked up for a sliver of stamina a puff (no perfect blocks off it)
          v.stamina -= STAMINA.block * STREAM.blockCost; v.staminaT = this.time;
          blocked = 'block';
          if (v.stamina <= 0) { v.stamina = 0; v.guardBreakT = this.time + BLOCK.breakT; v.blocking = false; v.flags &= ~FLAG.block; blocked = 'guardbreak'; }
          dmg *= BLOCK.chip;
        } else if (facing > BLOCK.cone) {
          if (this.time - v.blockSince < BLOCK.parryWindow) {
            v.stamina = Math.min(STAMINA.max, v.stamina + STAMINA.parry); v.counterT = this.time + CRIT.counterWindow; v.stats.parries++;
            this.broadcast({ ...base, d: 0, f: 'parry', st: Math.round(v.stamina) });
            if (v.bot) this.botSay(v, 'dodge', 0.6);
            return;
          }
          v.stamina -= STAMINA.block; v.staminaT = this.time; v.stats.blocks++;
          blocked = 'block';
          if (v.stamina <= 0) { v.stamina = 0; v.guardBreakT = this.time + BLOCK.breakT; v.blocking = false; v.flags &= ~FLAG.block; blocked = 'guardbreak'; }
          dmg *= BLOCK.chip;
        }
      }
    }
    if (v.eff.shield > 0 && v.eff.shieldHits > 0) {
      v.eff.shieldHits--; if (v.eff.shieldHits <= 0) v.eff.shield = 0;
      this.broadcast({ ...base, d: 0, f: 'shield' }); return;
    }
    const truce = !this.mode.teams && !v.imp && !(by && by.imp) && Math.hypot(v.m.x, v.m.z) < TRUCE_RADIUS && v.m.y < POCKET_MIN_Y;
    if (truce) { this.broadcast({ ...base, d: 0, f: 'truce' }); return; }
    // pacing in battles: people's snowballs pack a little more punch, and bot-vs-bot scraps resolve faster,
    // so the arena stays lively without bots being tougher on people
    if (this.mode.teams && by && !by.imp) dmg = Math.round(dmg * (!by.bot ? 1.25 : v.bot ? 1.5 : 1));
    // crits and launcher perks (direct hits only)
    let cr = null;
    if (b && by && b.c !== undefined && !blocked) {
      const [mult, kind] = this.critFor(b, by, head, v);
      if (kind) {
        dmg *= mult; cr = kind; by.stats.crits++;
        if (kind === 'head') { by.stats.bonks++; this.bountyEvent(by, 'bonks'); }
        this.bountyEvent(by, 'crits');
      }
      if (b.w === 'slingshot' && Math.hypot(at.x - b.ox, at.z - b.oz) > 18) dmg *= 1.3;            // Long Shot
      if (b.w === 'candycane' && !by.bot) { this.send(by.id, { t: 'eff', id: by.id, k: 'candy', d: 1.5, src: 'perk' }); by.allowT = Math.max(by.allowT, 1.8); } // Sugar Rush
      if (b.w === 'blizzard' && v.warmth - dmg > 0) { v.eff.slow = Math.max(v.eff.slow, 1.2); this.broadcast({ t: 'eff', id: v.id, k: 'slow', d: 1.2, src: 'chill' }); } // Whiteout
      if (b.w === 'goo' && v.warmth - dmg > 0) { const d = LAUNCHERS.goo.sticky; v.eff.slow = Math.max(v.eff.slow, d); this.broadcast({ t: 'eff', id: v.id, k: 'slow', d, src: 'goo' }); } // sticky boots
      if (b.w === 'santa') by.warmth = Math.min(by.maxWarmth, by.warmth + 4);                         // Jolly Spirit
      v.lastW = b.w;
    }
    dmg = Math.round(dmg);
    if (v.boss) dmg = this.delve.bossCap(v, dmg); // (Thunderpaw's bar stops at "worn out": the ice plugs do the rest)
    v.warmth -= dmg; v.lastHit = this.time;
    if (by) {
      // (a stream counts one hit per person per burst)
      if (!stream || (by.streamHits ||= {})[v.id] !== b.bu) { by.stats.hits++; if (stream) by.streamHits[v.id] = b.bu; }
      by.stats.dmg += Math.min(dmg, Math.max(0, v.warmth + dmg)); if (v.hitters) v.hitters[by.id] = this.time;
    }
    const hm = { ...base, d: Math.round(dmg), wa: Math.max(0, Math.round(v.warmth)) }; // (rounded: a boss's cap can leave a fraction)
    if (cr) hm.cr = cr;
    if (blocked) { hm.f = blocked; hm.st = Math.round(v.stamina); }
    this.broadcast(hm);
    // a fully packed throw gives a little shove even from launchers that don't normally push
    const kn = b && !stream ? Math.max(b.knock || 0, b.c >= HEAVY.charge ? HEAVY.knock : 0) : 0;
    if (stream) this.streamHit(v, b, blocked, dmg);
    else if (kn) {
      const l = Math.hypot(b.vx, b.vz) || 1;
      const kk = blocked ? (b.w === 'fan' ? 2 : 0.4) : 1; // braced behind your mittens you barely budge (a Gusty Fan's Big Gust blows you back twice as far)
      this.knock(v, (b.vx / l) * kn * kk, (b.knock ? 4 : 2.5) * kk, (b.vz / l) * kn * kk);
    }
    if (v.bot && by && !by.bot && v.warmth > 0) this.botSay(v, 'ouch', stream ? 0.015 : 0.12);
    if (v.warmth <= 0) this.freeze(v, by);
  }

  // Caught in a Snow Blower's spray (after the puff's damage): a soft push the way the spray is blowing, at most
  // every STREAM.every seconds (sideways only, so you keep your feet: a stream would otherwise bounce you), and
  // Snowed In: a second in the spray slows you down for a moment.
  streamHit(v, b, blocked, dmg) {
    if (this.time - (v.pushT ?? -9) >= STREAM.every) {
      v.pushT = this.time;
      const l = Math.hypot(b.vx, b.vz) || 1, k = STREAM.push * (blocked ? 0.5 : 1), x = (b.vx / l) * k, z = (b.vz / l) * k;
      if (v.bot) { v.m.vx += x; v.m.vz += z; } else this.send(v.id, { t: 'kb', v: [r2(x), 0, r2(z)], s: 1 });
    }
    const gap = this.time - (v.snowLast ?? -9);
    v.snowLast = this.time;
    v.snowT = gap > STREAM.gap ? 0 : (v.snowT || 0) + gap;
    if (v.snowT >= STREAM.snowed && !blocked && v.warmth > 0) {
      v.snowT = 0;
      v.eff.slow = Math.max(v.eff.slow, STREAM.slow);
      this.broadcast({ t: 'eff', id: v.id, k: 'slow', d: STREAM.slow, src: 'drift' });
    }
  }

  knock(v, x, y, z) {
    if (v.bot) { v.brain.impulse = [x, y, z]; return; }
    this.send(v.id, { t: 'kb', v: [r2(x), r2(y), r2(z)] });
    v.allowT = Math.max(v.allowT, 1.5);
  }

  splash(b, x, y, z, direct) {
    if (!b.splash) return;
    if (LAUNCHERS[b.w] && LAUNCHERS[b.w].magic && !b.imp) this.jolly(b, x, y, z);
    for (const p of this.players.values()) {
      if (p === direct || p.id === b.owner || p.frozen || !p.connected) continue;
      const d = Math.hypot(p.m.x - x, p.m.y + (p.flags & FLAG.crouch ? 0.5 : 0.8) - y, p.m.z - z);
      if (d < b.splash && this.canHurt(b.team, b.imp, p) && this.state === 'playing') {
        this.damage(p, b.dmg * 0.5, b.owner, null, { x: p.m.x, y: p.m.y + 1, z: p.m.z });
        if (b.w === 'cannon' && !p.frozen) { const dx = p.m.x - x, dz = p.m.z - z, l = Math.hypot(dx, dz) || 1; this.knock(p, (dx / l) * 6, 4, (dz / l) * 6); } // Avalanche
      }
    }
  }

  // Santa's Secret Launcher: wherever its snowball bursts, the magic sparkles warm up the thrower's friends
  // (never the other team, never the thrower: Jolly Spirit already warms them on a hit).
  jolly(b, x, y, z) {
    if (this.state !== 'playing') return;
    const ids = [];
    for (const p of this.players.values()) {
      if (p.id === b.owner || p.frozen || p.imp || !p.connected || p.warmth >= p.maxWarmth) continue;
      if (this.mode.teams ? p.team !== b.team : false) continue;
      if (Math.hypot(p.m.x - x, p.m.y + 0.8 - y, p.m.z - z) > b.splash + 0.6) continue;
      p.warmth = Math.min(p.maxWarmth, p.warmth + 4); ids.push(p.id);
    }
    if (ids.length) this.broadcast({ t: 'fx', k: 'jolly', ids, x: r2(x), y: r2(y), z: r2(z) });
  }

  ballHitsCollider(b, c) {
    if (c.dtarget || c.perch !== undefined) this.delve.ballHit(b, c);
    if (c.target) {
      const owner = this.players.get(b.owner);
      this.broadcast({ t: 'fx', k: 'target', id: c.target });
      if (owner && !owner.bot) this.questEvent(owner, 'hitTarget', {});
    }
    if (c.build) {
      const e = this.ents.get(c.build);
      if (e) {
        e.hp -= b.w === 'cannon' ? 3 : 1;
        if (e.hp <= 0) this.removeEnt(e.id, 'crumble'); else this.broadcast({ t: 'ent~', id: e.id, hp: e.hp });
      }
    }
  }

  // Seconds of being frozen before you pop free by yourself (shortened by wiggling). 0 = never.
  unfreezeIn(p) {
    const base = respawnDelay(this.mode, this.scores, p.team);
    if (!base) return 0;
    return Math.max(base * WIGGLE_FLOOR, base - p.wiggle * WIGGLE_SEC);
  }
  onWiggle(p) {
    if (!p.frozen || p.imp || this.time - p.lastWig < 0.08) return;
    p.lastWig = this.time; p.wiggle++;
    this.broadcast({ t: 'wg', id: p.id }, p.id);
  }
  // Starting a slide gives a short dodge window: snowballs that arrive during it miss.
  // Starting a slide or roll opens a short dodge window, if you have the stamina for it. Too tired: you still
  // slide or roll (the move is yours), it just doesn't dodge.
  onSlide(p) {
    if (p.frozen || p.slideCdS > 0) return;
    p.allowT = Math.max(p.allowT, 1);
    if (p.stamina < STAMINA.tired) { p.slideCdS = 0.25; if (!p.bot) this.send(p.id, { t: 'sta', v: Math.round(p.stamina), tired: 1 }); return; }
    p.stamina = Math.max(0, p.stamina - STAMINA.dodge); p.staminaT = this.time;
    p.slideCdS = SLIDE_DODGE_CD; p.dodgeT = SLIDE_DODGE; p.pdRoll = false;
  }

  // auto difficulty: bots ease off when they keep freezing people, and sharpen up when people keep winning
  adaptBots(v, by) {
    if (this.botMode !== 'auto' || !by) return;
    if (!v.bot && by.bot && !by.imp) this.botLevel = Math.max(0.1, this.botLevel - 0.06);
    else if (v.bot && !v.imp && !by.bot) this.botLevel = Math.min(0.8, this.botLevel + 0.025);
  }

  // bots chat a little (preset lines only), never more than once every few seconds
  botSay(p, group, chance = 0.6) {
    if (!p || !p.bot || p.imp || this.time - (p.lastSay || -99) < 4 || this.rand() > chance) return;
    const g = BOT_LINE_GROUPS[group]; if (!g) return;
    p.lastSay = this.time;
    this.broadcast({ t: 'say', id: p.id, b: g[Math.floor(this.rand() * g.length)] });
  }

  freeze(v, by) {
    // a delve's boss never freezes: an ice copy shatters, and the real one is beaten (Delves.bossBeaten)
    if (v.boss) { if (v.decoy) this.delve.decoyHit(v); else this.delve.bossBeaten(v); return; }
    this.adaptBots(v, by && by.id ? by : null);
    if (by && by.bot && !by.imp && by.brain) {
      by.brain.calmT = 3; // celebrate instead of chasing the next person straight away
      this.botSay(by, 'gotcha', 0.75);
      if (this.rand() < 0.5) this.broadcast({ t: 'emote', id: by.id, e: this.rand() < 0.5 ? 1 : 4 });
    }
    if (v.bot) this.botSay(v, 'frozen', 0.5);
    // streaks: freezes in a row without being frozen. Three in a row in a battle earns a short Snowball Frenzy (people only).
    const was = v.streak || 0;
    v.streak = 0;
    if (by && by.id && by !== v && !by.imp) {
      by.streak = (by.streak || 0) + 1; by.stats.bestStreak = Math.max(by.stats.bestStreak, by.streak);
      if (!by.bot && this.mode.teams && by.streak % 3 === 0) this.applyPower(by, 'frenzy');
      if (isStreakStep(by.streak)) { this.broadcast({ t: 'stk', id: by.id, n: by.streak }); if (!by.bot) this.reward(by, { xp: by.streak * 5, quiet: 1 }, 'Streak x' + by.streak); }
      if (was >= 3) { by.stats.shutdowns++; by.stats.score += 5; this.broadcast({ t: 'stk', id: by.id, n: by.streak, end: v.id, was }); }
    }
    v.frozen = true; v.frozenT = this.time; v.frozenBy = by ? by.id : null; v.warmth = 0; v.thaw = 0; v.wiggle = 0; v.dodgeT = 0;
    v.pose = Math.floor(this.rand() * FREEZE_POSES) % FREEZE_POSES; v.thawers = {}; v.thawSent = 0;
    v.stats.frozen++;
    this.dropObjective(v);
    this.broadcast({ t: 'frz', id: v.id, by: by ? by.id : null, ps: v.pose });
    // everyone else who hit them in the last few seconds gets an assist
    for (const [id, t] of Object.entries(v.hitters || {})) {
      const a = this.players.get(+id) || this.players.get(id);
      if (a && a !== by && a !== v && this.time - t < 6 && (!this.mode.teams || a.team !== v.team)) { a.stats.assists++; a.stats.score += 5; }
    }
    v.hitters = {};
    if (by && by !== v) {
      by.stats.freezes++;
      if (this.mode.teams && by.team !== v.team) by.stats.score += 10;
      if (this.mode.id === 'teamBattle' && this.mode.teams && by.team !== v.team && this.state === 'playing') {
        this.scores[by.team]++;
        this.broadcast({ t: 'sc', sc: this.scores, by: by.team });
        if (this.overtime) this.later(0.01, () => this.endMatch(by.team, 'overtime'));
      }
      if (!by.bot) {
        if (v.chief) { this.reward(by, { xp: 150 }, 'Froze the Imp Chief!'); this.questEvent(by, 'freezeImp', {}); this.bountyEvent(by, 'chief'); this.bountyEvent(by, 'imps'); }
        else if (v.mob) this.mobs.frozen(v, by);
        else if (v.imp) { this.reward(by, { xp: 25 }, 'Froze a snow imp'); this.questEvent(by, 'freezeImp', {}); this.bountyEvent(by, 'imps'); }
        else this.reward(by, { xp: 20 }, 'Froze ' + v.name);
        if (v.lastW === 'golden') this.reward(by, { coins: 5 }, 'Midas Touch');
      }
    }
    this.checkWin();
  }

  // Free again. When friends did it, everyone who was helping at the end shares the credit: each gets the
  // full thaw XP (plus a team bonus when two or more worked together) and a little warmth back.
  thaw(p, by) {
    p.frozen = false; p.thaw = 0; p.warmth = p.maxWarmth * 0.45; p.invuln = 1.2; p.lastHit = this.time; p.anim = ANIM.idle;
    const hs = [];
    if (by) {
      for (const [id, t] of Object.entries(p.thawers || {})) {
        const q = this.players.get(id) || this.players.get(+id);
        if (q && q !== p && !q.frozen && this.time - t < 1.0 && !hs.includes(q)) hs.push(q);
      }
      if (!hs.includes(by)) hs.unshift(by);
    }
    p.thawers = {}; p.thawSent = 0;
    const msg = { t: 'thw', id: p.id, by: by ? by.id : null };
    if (hs.length > 1) msg.hs = hs.map((q) => q.id);
    this.broadcast(msg);
    const team = hs.length > 1;
    for (const q of hs) {
      q.stats.thaws++; q.stats.score += 6; if (team) q.stats.teamThaws++;
      q.warmth = Math.min(q.maxWarmth, q.warmth + THAW.warmGift);
      if (!q.bot) this.reward(q, { xp: THAW.xp + (team ? THAW.teamBonus : 0) }, (team ? 'Team rescue! Thawed ' : 'Thawed ') + p.name);
    }
    if (p.bot && hs.some((q) => !q.bot)) this.botSay(p, 'thanks', 0.85);
    else if (!p.bot) { const bot = hs.find((q) => q.bot && !q.imp); if (bot) { this.botSay(bot, 'rescue', 0.7); if (this.rand() < 0.5) this.broadcast({ t: 'emote', id: bot.id, e: 4 }); } }
  }

  respawn(p) {
    const pos = this.spawnAt(p);
    this.broadcast({ t: 'spn', id: p.id, p: pos.map(r2), w: p.warmth });
  }

  impPoof(p) {
    this.broadcast({ t: 'fx', k: 'poof', x: r2(p.m.x), y: r2(p.m.y), z: r2(p.m.z) });
    if (p.chief || p.mob === 'bandit' || this.rand() < 0.65) {
      const tier = p.chief ? 'chief' : 'imp', loot = rollLoot(tier, this.rand);
      this.addEnt({ kind: 'gift', tier, x: p.m.x, y: p.m.y, z: p.m.z, ttl: p.chief ? 180 : 90, loot, rr: lootRarity(loot) });
    }
    const zone = p.home, chief = p.chief;
    this.players.delete(p.id);
    this.broadcast({ t: 'pl', id: p.id });
    // (a delve's imps don't come back by themselves: the delve puts them back when it resets)
    if (zone && zone.delve) this.delve.impGone(p);
    // (nor does the Hat Bandit: he turns up when he feels like it)
    else if (!zone.once) this.later(chief ? 120 : p.mob ? MOBS[p.mob].respawn : 22, () => { if (this.mode.imps) this.addImp(zone, chief, p.mob); });
  }

  later(sec, fn) { (this.timers || (this.timers = [])).push({ at: this.time + sec, fn }); }

  slideBonk(p) {
    for (const q of this.players.values()) {
      if (q === p || q.frozen || p.slideHit.has(q.id) || !this.canHurt(p.team, p.imp, q)) continue;
      if (Math.hypot(q.m.x - p.m.x, q.m.z - p.m.z) < 1.4 && Math.abs(q.m.y - p.m.y) < 1.5) {
        p.slideHit.add(q.id);
        const dx = q.m.x - p.m.x, dz = q.m.z - p.m.z, l = Math.hypot(dx, dz) || 1;
        this.damage(q, 12, p.id, null, { x: q.m.x, y: q.m.y + 1, z: q.m.z });
        this.knock(q, (dx / l) * 8, 5, (dz / l) * 8);
      }
    }
  }

  useAbility(p, m) {
    const ab = ABILITIES[CHARACTERS[p.char].ability];
    if (!ab || p.frozen || p.abilityCd > 0 || this.state !== 'playing') return;
    p.abilityCd = ab.cd;
    const yaw = typeof m?.yaw === 'number' ? m.yaw : p.yaw;
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    switch (ab.id) {
      case 'frenzy': p.eff.frenzy = ab.dur; p.reloadT = 0; break;
      case 'icefan': { // Jack Frost's own trick: icicles, five of them, all at once
        const up = Math.max(-0.5, Math.min(0.7, typeof m?.pitch === 'number' && isFinite(m.pitch) ? m.pitch : 0)) + 0.05, W = LAUNCHERS.icicle, o = [p.m.x + fx * 0.5, p.m.y + 1.45, p.m.z + fz * 0.5], was = p.ammo.icicle;
        for (let i = 0; i < ab.n; i++) {
          const a = yaw + (i - (ab.n - 1) / 2) * ab.spread, v = [Math.sin(a) * Math.cos(up) * W.speed, Math.sin(up) * W.speed, Math.cos(a) * Math.cos(up) * W.speed], seq = 500000 + (p.fanN = ((p.fanN | 0) + 1) % 400000);
          p.ammo.icicle = 99; const n0 = this.balls.length, s0 = p.seq; this.doThrow(p, 'icicle', o, v, 0, seq); p.seq = s0;
          for (const b of this.balls.slice(n0)) b.dmg *= 1.6;
          if (!p.bot) this.send(p.id, { t: 'th', id: p.id, s: seq, w: 'icicle', c: 0, o: o.map(r2), v: v.map(r2) }); // (these are the Room's snowballs: your own screen hasn't drawn them)
        }
        p.ammo.icicle = was; break;
      }
      case 'fort':
        for (const a of [-0.75, 0, 0.75]) {
          const ang = yaw + a, x = p.m.x + Math.sin(ang) * 2.8, z = p.m.z + Math.cos(ang) * 2.8;
          this.placePiece(p, 'wall', x, this.world.groundAt(x, z, p.m.y + 1.2).y, z, ang, 22, true, true);
        }
        break;
      case 'slam':
        this.broadcast({ t: 'fx', k: 'slam', id: p.id, x: r2(p.m.x), y: r2(p.m.y), z: r2(p.m.z) });
        for (const q of this.players.values()) {
          if (q === p || q.frozen || !this.canHurt(p.team, p.imp, q)) continue;
          const dx = q.m.x - p.m.x, dz = q.m.z - p.m.z, d = Math.hypot(dx, dz);
          if (d < ab.radius && Math.abs(q.m.y - p.m.y) < 3) {
            this.damage(q, ab.dmg * (1 - d / ab.radius * 0.5), p.id, null, { x: q.m.x, y: q.m.y + 1, z: q.m.z });
            this.knock(q, (dx / (d || 1)) * ab.knock, 6, (dz / (d || 1)) * ab.knock);
          }
        }
        break;
      case 'slide': p.abilityT = ab.dur; p.slideHit.clear(); p.allowT = ab.dur + 1; if (p.bot) p.brain.impulse = [fx * 14, 0.5, fz * 14]; break;
      case 'trap': this.addEnt({ kind: 'trap', x: p.m.x, y: p.m.y, z: p.m.z, team: p.team, owner: p.id, ttl: ab.dur, imp: p.imp }); break;
      case 'leap': p.allowT = 2.2; if (p.bot) p.brain.impulse = [fx * ab.fwd, ab.up, fz * ab.fwd]; break;
    }
    this.broadcast({ t: 'eff', id: p.id, k: ab.id, d: ab.dur || 0.6 });
    if (!p.bot) this.send(p.id, { t: 'ab', cd: ab.cd });
  }

  useItem(p, i) {
    const C = CONSUMABLES[i];
    if (!C || p.frozen || (p.cons[i] | 0) <= 0) return;
    p.cons[i]--;
    if (i === 'cocoa') p.warmth = Math.min(p.maxWarmth, p.warmth + C.heal);
    if (i === 'candy') { p.eff.speed = C.dur; p.allowT = C.dur; }
    if (i === 'mallow') { p.eff.shield = C.dur; p.eff.shieldHits = C.hits; }
    this.broadcast({ t: 'eff', id: p.id, k: i, d: C.dur || 1, wa: Math.round(p.warmth) });
    if (!p.bot) this.send(p.id, this.inv(p));
  }

  // ---------- loot ----------
  // (someone up in a delve is never near anything on the ground: things given without a height are on the ground)
  near(p, x, z, d, y) { return Math.hypot(p.m.x - x, p.m.z - z) <= d && (y === undefined ? p.m.y < POCKET_MIN_Y : Math.abs(p.m.y - y) < 3.5); }

  // The Room moves someone (into or out of a delve): they're told, and their next few moves aren't questioned.
  teleport(p, x, y, z, yaw) {
    p.m = newMover(x, y, z); p.yaw = yaw; p.allowT = Math.max(p.allowT, 2); p.lastStateT = this.time; p.lastTp = this.time;
    this.send(p.id, { t: 'tp', p: [r2(x), r2(y), r2(z)], yaw: r2(yaw) });
  }

  onOpen(p, id) {
    if (p.frozen || typeof id !== 'string' && typeof id !== 'number') return;
    if (this.chests.has(id)) {
      const st = this.chests.get(id), c = this.L.chests.find((q) => q.id === id);
      if (st.open || this.mode.loot !== 'world') return;
      // a hideout stash opens only once you're really up there with it (a sloping roof puts you a little below or above it)
      if (c.tier === 'stash' ? !(this.near(p, c.x, c.z, 3.3) && Math.abs(p.m.y - c.y) < (c.low || 1.3) + 0.25) : !this.near(p, c.x, c.z, 3.6, c.y)) return;
      st.open = true; st.t = this.time + CHEST.refill;
      this.broadcast({ t: 'chest', id, open: true, by: p.id, left: CHEST.refill });
      if (c.tier === 'stash') this.explore.openStash(p, c);
      else {
        const loot = rollLoot('chest_' + c.tier, this.rand);
        if (loot.coins) loot.coins *= this.explore.coinMult();
        this.grantLoot(p, loot, { xp: c.tier === 'crystal' ? 120 : c.tier === 'gold' ? 70 : 35 }, 'Opened a ' + c.tier + ' chest');
        this.explore.firstChest(p, c);
      }
      this.send(p.id, { t: 'opened', k: 'chest', tier: c.tier });
      this.bountyEvent(p, 'chest');
      return;
    }
    if (this.presents.has(id)) {
      const st = this.presents.get(id), c = this.L.presents.find((q) => q.id === id);
      if (!st.alive || !this.near(p, c.x, c.z, 3.0, c.y) || this.mode.loot !== 'world') return;
      st.alive = false; st.t = this.time + (75 + this.rand() * 60) * (this.explore.wonder === 'gifts' ? 0.5 : 1);
      this.broadcast({ t: 'pres', id, alive: false, by: p.id });
      p.stats.presents++;
      this.grantLoot(p, rollLoot('present', this.rand), { xp: 10 }, 'Opened a present');
      this.questEvent(p, 'openPresent', {});
      this.bountyEvent(p, 'presents');
      return;
    }
    const e = this.ents.get(id);
    if (!e || !this.near(p, e.x, e.z, 3.0, e.y)) return;
    if (e.kind === 'gift') {
      this.removeEnt(e.id, 'open');
      const G = GIFT_TIERS[e.tier] || GIFT_TIERS.plain;
      this.grantLoot(p, e.loot || rollLoot(G.table, this.rand), { xp: G.xp }, G.why);
      if (e.tier === 'bell') this.broadcast({ t: 'ev', k: 'bellFound', by: p.id });
      if (e.tier === 'moon') this.send(p.id, { t: 'opened', k: 'moon' });
      this.questEvent(p, 'openPresent', {});
      this.bountyEvent(p, 'presents');
    } else if (e.kind === 'power') {
      this.removeEnt(e.id, 'open');
      this.applyPower(p, e.item);
    } else if (e.kind === 'pickup') this.grabPickup(p, e);
    else if (e.kind === 'scrap') this.delve.takeScrap(p, e);
  }

  applyPower(p, k) {
    const P = POWERS[k]; if (!P) return;
    if (k === 'triple') p.eff.triple = P.dur;
    if (k === 'giant') p.eff.giant = P.shots;
    if (k === 'speed') { p.eff.speed = P.dur; p.allowT = Math.max(p.allowT, P.dur); }
    if (k === 'shield') { p.eff.shield = P.dur; p.eff.shieldHits = P.hits; }
    if (k === 'frenzy') { p.eff.frenzy = P.dur; p.reloadT = 0; }
    if (k === 'warm') p.warmth = p.maxWarmth;
    this.broadcast({ t: 'pow', id: p.id, k, d: P.dur || P.shots || 0, wa: Math.round(p.warmth) });
    this.botSay(p, 'power', 0.5);
  }
  // Every so often a glowing power-up drops into the arena (battles only)
  tickDrops(dt) {
    if (this.mode.loot !== 'arena' || this.state !== 'playing') return;
    // bots grab drops by walking over them (people's clients ask with 'open')
    for (const e of [...this.ents.values()]) {
      if (e.kind !== 'power') continue;
      for (const p of this.players.values()) if (p.bot && !p.imp && !p.frozen && Math.hypot(p.m.x - e.x, p.m.z - e.z) < 1.5) { this.removeEnt(e.id, 'open'); this.applyPower(p, e.item); break; }
    }
    // ...and launchers too, so bots throw the new toys as well (v0.19)
    for (const e of [...this.ents.values()]) {
      if (e.kind !== 'pickup') continue;
      for (const p of this.players.values()) if (p.bot && !p.imp && !p.frozen && Math.hypot(p.m.x - e.x, p.m.z - e.z) < 1.5 && Math.abs(p.m.y - e.y) < 1.5 && this.grabPickup(p, e)) break;
    }
    this.dropT = (this.dropT ?? 8) - dt;
    if (this.dropT > 0) return;
    this.dropT = 13 + this.rand() * 8;
    let n = 0; for (const e of this.ents.values()) if (e.kind === 'power') n++;
    if (n >= 3) return;
    const A = this.L.arena, keys = Object.keys(POWERS);
    for (let tries = 0; tries < 12; tries++) {
      const x = A.x + (this.rand() * 2 - 1) * (A.hx - 2.5), z = A.z + (this.rand() * 2 - 1) * (A.hz - 24);
      if (this.world.query(x, z, 1.5, []).some((c) => !c.roof && topAt(c, x, z, 1.0) !== -Infinity)) continue;
      const gy = this.T.heightAt(x, z);
      this.addEnt({ kind: 'power', x, y: gy, z, item: keys[Math.floor(this.rand() * keys.length)] });
      this.broadcast({ t: 'ev', k: 'drop', x: r2(x), z: r2(z) });
      return;
    }
  }

  // Launchers lying about the arena (v0.19). The spots come in mirrored pairs, one on each team's side, and the
  // two of a pair always hold the same launcher. Two pairs are out at a time (out of four) plus one on top of the
  // keep, which holds something rarer. What turns up comes off a shuffled deck holding every launcher (the
  // uncommon ones three times, rare twice, epic once), so the same few don't keep coming round. A pair comes
  // back 38-52 s after both are taken, at a spot picked at random; the top one 45-60 s after it's taken.
  armPickups() {
    const A = this.L.arena.pickups, pairs = [];
    for (let i = 0; i + 1 < A.length; i += 2) if (!A[i].top && !A[i + 1].top) pairs.push([i, i + 1]);
    this.pk = { slots: A.map(() => null), pairs, top: A.findIndex((q) => q.top), deck: [], topDeck: [], last: null };
    const order = pairs.slice().sort(() => this.rand() - 0.5);
    for (const pr of order.slice(0, 2)) this.spawnPair(pr);
    if (this.pk.top >= 0) this.spawnPickupAt(this.pk.top, this.nextPick(true));
  }
  nextPick(top) {
    const K = this.pk, deck = top ? K.topDeck : K.deck;
    if (!deck.length) {
      const fill = top ? [...POOLS.epic, ...POOLS.legendary] : [...POOLS.uncommon, ...POOLS.uncommon, ...POOLS.uncommon, ...POOLS.rare, ...POOLS.rare, ...POOLS.epic];
      for (let i = fill.length - 1; i > 0; i--) { const j = Math.floor(this.rand() * (i + 1)); [fill[i], fill[j]] = [fill[j], fill[i]]; }
      // a fresh deck never starts with the launcher that just came up
      if (!top && fill[fill.length - 1] === K.last) fill.unshift(fill.pop());
      deck.push(...fill);
    }
    const w = deck.pop();
    if (!top) K.last = w;
    return w;
  }
  spawnPair(pr) { const w = this.nextPick(false); for (const i of pr) this.spawnPickupAt(i, w); }
  spawnPickupAt(i, w) {
    const pk = this.L.arena.pickups[i];
    if (!pk) return;
    const e = this.addEnt({ kind: 'pickup', x: pk.x, y: pk.y, z: pk.z, item: w, slot: i, tier: LAUNCHERS[w].rarity });
    this.pk.slots[i] = e.id;
  }
  // Picking one up. Returns false if it was left where it lay (you already have that launcher with a full clip).
  // A battle loadout is your snowball and up to 3 launchers: a 4th takes the place of the one you've had longest.
  grabPickup(p, e) {
    const w = e.item, W = LAUNCHERS[w], had = p.weapons.has(w);
    if (had && (p.ammo[w] | 0) >= W.clip) return false;
    this.removeEnt(e.id, 'open');
    if (!had) {
      const extra = [...p.weapons].filter((q) => q !== 'snowball');
      if (extra.length >= 3) { const drop = extra[0]; p.weapons.delete(drop); delete p.ammo[drop]; if (p.weapon === drop) p.weapon = 'snowball'; }
      p.weapons.add(w); p.weapon = w; p.reloadT = 0;
    }
    p.ammo[w] = W.clip;
    if (!p.bot) { this.send(p.id, { t: 'loot', items: [{ launcher: w }], temp: true, refill: had ? 1 : 0 }); this.send(p.id, this.inv(p)); }
    this.pickupTaken(e.slot);
    return true;
  }
  pickupTaken(slot) {
    const K = this.pk; if (!K) return;
    K.slots[slot] = null;
    const arena = () => this.mode.loot === 'arena' && this.pk === K;
    if (slot === K.top) { this.later(45 + this.rand() * 15, () => { if (arena() && !K.slots[K.top]) this.spawnPickupAt(K.top, this.nextPick(true)); }); return; }
    const pr = K.pairs.find((q) => q.includes(slot));
    if (!pr || pr.some((i) => K.slots[i])) return; // the other side's still there: the pair comes back once both are gone
    this.later(38 + this.rand() * 14, () => {
      if (!arena()) return;
      const out = K.pairs.filter((q) => q.some((i) => K.slots[i])).length, free = K.pairs.filter((q) => q.every((i) => !K.slots[i]));
      if (out < 2 && free.length) this.spawnPair(free[Math.floor(this.rand() * free.length)]);
    });
  }

  // "a rare launcher" from a loot table becomes a real one: in Adventure one you haven't got yet if there is one,
  // otherwise the one with the fewest stars (it powers up); in battles any of them (v0.19)
  resolveLoot(p, loot) {
    if (!loot.pool) return loot;
    const list = POOLS[loot.pool] || POOLS.uncommon, out = { ...loot }; delete out.pool;
    const pick = (a) => a[Math.floor(this.rand() * a.length)];
    if (this.mode.loot === 'world' && p.weapons) {
      const fresh = list.filter((w) => !p.weapons.has(w));
      if (fresh.length) out.launcher = pick(fresh);
      else { const st = (w) => (p.stars && p.stars[w]) | 0, low = Math.min(...list.map(st)); out.launcher = pick(list.filter((w) => st(w) === low)); }
    } else out.launcher = pick(list);
    return out;
  }

  grantLoot(p, loot, extra, why) {
    loot = this.resolveLoot(p, loot);
    const r = { ...extra };
    if (loot.coins) r.coins = (r.coins || 0) + loot.coins;
    if (loot.launcher) r.launcher = loot.launcher;
    if (loot.consumable) { r.consumable = loot.consumable; r.qty = loot.qty || 1; }
    if (loot.cosmetic) { if (p.cosOwned.has(loot.cosmetic)) r.coins = (r.coins || 0) + 30; else r.cosmetic = loot.cosmetic; }
    if (loot.pet) r.pet = loot.pet;
    this.reward(p, r, why, true);
  }

  // Grants rewards server-side and tells the player (their client updates its saved profile).
  reward(p, r, why, isLoot) {
    if (p.bot) return;
    // a launcher you already own powers up instead (Adventure): +1 star, coins once it's maxed out
    if (r.launcher && isLoot && this.mode.loot === 'world' && p.weapons.has(r.launcher) && p.stars) {
      const st = p.stars[r.launcher] | 0;
      if (st < STARS.max) r.star = p.stars[r.launcher] = st + 1; else { r.star = STARS.max; r.coins = (r.coins || 0) + 25; }
    }
    if (r.coins) p.coins = Math.max(0, p.coins + r.coins);
    if (r.launcher) { p.weapons.add(r.launcher); if (p.ammo[r.launcher] === undefined) p.ammo[r.launcher] = LAUNCHERS[r.launcher].clip; }
    if (r.consumable) p.cons[r.consumable] = Math.min(CONSUMABLES[r.consumable].max, (p.cons[r.consumable] | 0) + (r.qty || 1));
    if (r.cosmetic) p.cosOwned.add(r.cosmetic);
    // (good things close together: a treasure chain, a bit more XP each time)
    const ch = this.road.chain(p, r, why), xp = r.xp ? r.xp + (ch ? ch.xp : 0) : 0; if (xp) p.stats.xp += xp;
    this.send(p.id, { t: 'reward', ...r, ...(ch ? { xp, ch: ch.n } : {}), why, loot: !!isLoot });
    if (r.launcher || r.consumable || r.coins) this.send(p.id, this.inv(p));
    this.road.xp(p, xp);
  }

  // ---------- Adventure bounties (three a day, tracked here like quests) ----------
  bountyEvent(p, kind, n = 1) {
    if (!p || p.bot || !p.bounty || this.mode.loot !== 'world') return;
    let b = p.bounty;
    if (b.day !== dayKey()) b = p.bounty = sanitizeBounty(null);
    const B = BOUNTIES[kind];
    if (!B || !b.ids.includes(kind) || b.done.includes(kind)) return;
    b.prog[kind] = Math.min(B.goal, (b.prog[kind] | 0) + n);
    if (b.prog[kind] >= B.goal) { b.done.push(kind); this.reward(p, { xp: B.xp, coins: B.coins, bounty: kind }, 'Bounty complete: ' + B.name); }
    if (b.done.length === b.ids.length && !b.all) { b.all = 1; this.later(1.6, () => { if (this.players.get(p.id) === p) this.grantLoot(p, rollLoot(BOUNTY_SET.table, this.rand), { xp: BOUNTY_SET.xp }, "All of today's bounties!"); }); }
    this.send(p.id, { t: 'bty', b });
  }

  onCollect(p, id) {
    const c = this.L.collectibles.find((q) => q.id === id);
    if (!c || p.frozen || !this.near(p, c.x, c.z, 3.2, c.y - 1)) return;
    if (c.kind === 'snowflake') {
      if (p.collected.has(id)) return;
      p.collected.add(id);
      this.send(p.id, { t: 'col', id });
      const nf = this.countKind(p, 'snowflake');
      this.reward(p, { xp: 40, coins: 10 * this.explore.coinMult(), flakes: nf }, 'Golden snowflake ' + nf + '/20');
      this.explore.flakeMilestone(p, nf);
      this.questEvent(p, 'collect', { kind: 'snowflake' });
    } else if (c.kind === 'sky') { // (a sky-high present: v0.38)
      if (p.collected.has(id) || this.mode.id !== 'freeRoam') return;
      p.collected.add(id); this.send(p.id, { t: 'col', id }); const n = skyCount((k) => p.collected.has(k)), M = SKY_MILESTONES[n];
      this.reward(p, { xp: SKY_REWARD.xp, coins: SKY_REWARD.coins * this.explore.coinMult() }, 'Sky-high present ' + n + '/' + SKY_IDS.length);
      if (M) this.reward(p, { cosmetic: M.cosmetic, xp: M.xp }, M.why);
      this.questEvent(p, 'sky', {});
    } else if (c.kind === 'humbug') { this.peak.sweet(p, c);
    } else if (c.kind === 'fish') { this.falls.fish(p, c);
    } else if (c.kind === 'shard') {
      if (this.shards.has(id) || this.mode.id !== 'freeRoam') return;
      this.shards.add(id);
      this.broadcast({ t: 'shard', id, n: this.shards.size, by: p.id });
      this.reward(p, { xp: 60 }, 'Star shard ' + this.shards.size + '/5');
      for (const q of this.players.values()) if (!q.bot) this.questEvent(q, 'collect', { kind: 'shard' });
    } else if (c.kind === 'calf') {
      const st = p.quests.reindeer;
      if (!st || st.done || p.collected.has(id)) return;
      p.collected.add(id);
      this.send(p.id, { t: 'col', id });
      this.reward(p, { xp: 50 }, 'Rescued a reindeer calf!');
      this.questEvent(p, 'rescue', {});
    }
  }

  countKind(p, kind) {
    let n = 0;
    for (const c of this.L.collectibles) if (c.kind === kind && p.collected.has(c.id)) n++;
    return n;
  }

  // ---------- quests ----------
  syncQuests(p) { if (!p.bot && this.mode.quests) this.send(p.id, { t: 'quests', q: p.quests, shards: this.shards.size }); }

  questProgressFor(p, step) {
    if (step.type === 'delve') return p.collected.has('delve_' + step.id) ? 1 : 0;
    if (step.type === 'race') return p.collected.has('foghorn') ? 1 : 0;
    if (step.type === 'deer') return herdCount((k) => p.collected.has(k));
    if (step.type === 'fly') return p.collected.has(FLY_KEY) ? 1 : 0;
    if (step.type === 'peak') return p.collected.has(peakKey(step.id)) ? 1 : 0;
    if (step.type === 'slopes') return slopesDone((k) => p.collected.has(k));
    if (step.type === 'medals') return medalsOf((k) => p.collected.has(k));
    if (step.type === 'ski' && step.id !== 'top') return p.collected.has(skiKey(step.id, 'd')) ? 1 : 0;
    if (step.type === 'sky') return skyCount((k) => p.collected.has(k));
    if (step.type === 'skyglass' || step.type === 'chimes' || step.type === 'hockey') return p.collected.has(step.type === 'skyglass' ? SEEN : step.type === 'chimes' ? SUNG : PLAYED) ? 1 : 0;
    if (step.type === 'lost') return lostCount((k) => p.collected.has(k));
    if (step.type === 'collect' && step.kind === 'scrap') { if (step.item) return p.collected.has('scrap_' + step.item) ? 1 : 0; let n = 0; for (const c of p.collected) if (c.startsWith('scrap_')) n++; return n; }
    if (step.type === 'collect') return step.kind === 'shard' ? this.shards.size : this.countKind(p, step.kind);
    if (step.type === 'rescue') return this.countKind(p, 'calf');
    return null;
  }

  questEvent(p, type, data) {
    if (!this.mode.quests || p.bot) return;
    if (type === 'freezeImp') this.herd.impFrozen(p); // (Prancer's hecklers)
    let changed = false;
    for (const [qid, st] of Object.entries(p.quests)) {
      const Q = QUESTS[qid];
      if (!Q || st.done) continue;
      const step = Q.steps[st.step];
      if (!step || step.type !== type) continue;
      if (type === 'collect' && (step.kind !== data.kind || (step.item && step.item !== data.item))) continue;
      if ((type === 'delve' || type === 'race' || type === 'peak' || type === 'ski') && step.id !== data.id) continue;
      if (type === 'mob' && step.kind !== data.kind) continue;
      if (type === 'build' && step.piece !== data.piece) continue;
      const fixed = this.questProgressFor(p, step);
      st.n = fixed !== null ? fixed : st.n + ((data && data.n) || 1);
      changed = true;
      if (step.count && st.n >= step.count) this.advanceQuest(p, qid);
    }
    if (changed) this.syncQuests(p);
  }

  // a snowball landed on the frame of Captain Grumbleton's igloo (v0.31): if you're helping him, it sticks
  packIgloo(b) {
    const p = this.players.get(b.owner); if (!p || p.bot) return;
    const st = p.quests.beacon, on = st && !st.done && st.step === 0;
    // (a spray counts now and then, not every puff)
    if (LAUNCHERS[b.w].stream && this.time - (p.packT ?? -9) < 0.5) return;
    p.packT = this.time;
    this.broadcast({ t: 'igloo', id: p.id, n: on ? st.n + 1 : 0, x: r2(b.x), y: r2(b.y), z: r2(b.z) });
    if (!on) return;
    this.questEvent(p, 'pack', {});
    if (st.step > 0) this.reward(p, { xp: 60 }, 'The igloo is ready!');
  }

  advanceQuest(p, qid) {
    const Q = QUESTS[qid], st = p.quests[qid];
    st.step++; st.n = 0; st.got = [];
    const next = Q.steps[st.step];
    if (!next) { this.completeQuest(p, qid); return; }
    const fixed = this.questProgressFor(p, next);
    if (fixed !== null) { st.n = fixed; if (next.count && st.n >= next.count) this.advanceQuest(p, qid); }
    if (qid === 'star' && next && next.type === 'lightTree' && this.treeLit) this.advanceQuest(p, qid);
  }

  completeQuest(p, qid) {
    const Q = QUESTS[qid], st = p.quests[qid];
    st.done = true;
    this.reward(p, { ...Q.reward }, 'Quest complete: ' + Q.name);
    // the last page of the story: Jack Frost's a friend now (and he'll play as one of you), and the tree puts on a show
    if (Q.unlock && !p.collected.has(Q.unlock)) { p.collected.add(Q.unlock); this.send(p.id, { t: 'col', id: Q.unlock }); }
    if (qid === 'palace') { this.broadcast({ t: 'theend', id: p.id }); this.explore.treeFinale(); }
    this.send(p.id, { t: 'qdone', q: qid });
  }

  onTalk(p, npcId) {
    const npc = this.L.npcs.find((n) => n.id === npcId);
    if (!npc || !this.near(p, npc.x, npc.z, 4.5, npc.y > POCKET_MIN_Y ? npc.y : undefined)) return;
    p.talkT = this.time; // (a battle's countdown waits: castle.js)
    const say = (lines, extra) => this.send(p.id, { t: 'dialog', npc: npc.id, lines, ...extra });
    if (this.mode.quests) {
      for (const [qid, st] of Object.entries(p.quests)) {
        const Q = QUESTS[qid];
        if (!Q || st.done) continue;
        const step = Q.steps[st.step];
        if (step && step.type === 'talk' && step.npc === npc.id) {
          this.advanceQuest(p, qid); this.syncQuests(p);
          return say(Q.outro || ['Thank you!'], { done: qid });
        }
        if (step && step.type === 'deliver' && step.npcs.includes(npc.id)) {
          st.got = st.got || [];
          if (!st.got.includes(npc.id)) {
            st.got.push(npc.id); st.n = st.got.length;
            if (st.got.length >= step.npcs.length) this.advanceQuest(p, qid);
            this.syncQuests(p);
            return say(['Hot cocoa? For me? Oh, you are too kind! (' + st.got.length + '/' + step.npcs.length + ')']);
          }
        }
      }
      // all four scraps in hand: Nutmeg lays them side by side (v0.32)
      if (npc.id === 'nutmeg' && !p.collected.has('letter_4') && [1, 2, 3, 4].every((k) => p.collected.has('scrap_' + k))) {
        p.collected.add('letter_4'); this.send(p.id, { t: 'col', id: 'letter_4' });
        this.reward(p, { xp: 250, coins: 60 }, 'Four pieces of an old invitation!');
        return say(LETTER);
      }
      for (const Q of Object.values(QUESTS)) {
        if (Q.giver !== npc.id || p.quests[Q.id]) continue;
        if (!questReady(Q, p.quests, p.collected)) continue;
        return say(Q.intro, { offer: Q.id });
      }
      for (const [qid, st] of Object.entries(p.quests)) {
        const Q = QUESTS[qid];
        if (Q && !st.done && Q.giver === npc.id) return say(Q.steps[st.step]?.nag || [Q.steps[st.step]?.text ? 'Still working on it? ' + Q.steps[st.step].text + '.' : 'Good luck out there!']);
      }
    }
    // Tumble is Thunderpaw's grandcub
    if (npc.id === 'thunderpaw' && p.char === 'flurry' && this.rand() < 0.6) return say(['Tumble! My grandcub! Come here, you little fluffball. Hrrrm. Making friends down in the village? Good. Good.']);
    // Sprinkles is Pip's big sister
    if (npc.id === 'pip' && p.char === 'sprinkles' && this.rand() < 0.6) return say([p.collected.has(FLY_KEY) ? 'SIS! Race you to the lighthouse? In the AIR?' : 'Sis! SIS! Watch this! Were you watching? You weren\'t watching.']);
    const after = NPC_AFTER[npc.id], chatter = after && p.collected.has(after[0]) && this.rand() < 0.6 ? after[1] : NPC_CHATTER[npc.id] || ['Happy snow day!'];
    say([chatter[Math.floor(this.rand() * chatter.length)]], { shop: npc.shop ? 'toys' : npc.id === 'auntie' ? 'cocoa' : null });
  }

  onAccept(p, qid) {
    const Q = QUESTS[qid];
    if (!Q || !this.mode.quests || p.quests[qid]) return;
    if (!questReady(Q, p.quests, p.collected)) return;
    const npc = this.L.npcs.find((n) => n.id === Q.giver);
    if (!npc || !this.near(p, npc.x, npc.z, 6)) return;
    p.quests[qid] = { step: 0, n: 0, done: false, got: [] };
    const first = Q.steps[0], fixed = this.questProgressFor(p, first);
    if (fixed !== null) { p.quests[qid].n = fixed; if (first.count && fixed >= first.count) this.advanceQuest(p, qid); }
    this.syncQuests(p);
    this.send(p.id, { t: 'qstart', q: qid });
  }

  // changing your look in the middle of a game (the Backpack's Outfit tab, v0.23): looks only, never stats.
  // Only things you own (p.cosOwned); colours stay as you joined (they're baked into the character's model).
  onCos(p, m) {
    if (p.bot || !m || typeof m !== 'object') return;
    if (this.time - (p.cosT ?? -9) < 0.25) return;
    p.cosT = this.time;
    const want = m.cos && typeof m.cos === 'object' ? { ...m.cos, palette: p.cos.palette } : p.cos;
    p.cos = sanitizeCos(want, p.cosOwned, p.char);
    if ('pet' in m) p.pet = petOk(m.pet, p.pack);
    this.broadcast({ t: 'cos', id: p.id, cos: p.cos, pet: p.pet });
  }

  onBuy(p, item) {
    const nearShop = this.L.npcs.some((n) => (n.shop || n.id === 'auntie') && this.near(p, n.x, n.z, 6));
    if (!nearShop) return;
    let price = 0, r = null;
    if (CONSUMABLES[item]) { price = CONSUMABLES[item].price; if ((p.cons[item] | 0) >= CONSUMABLES[item].max) return; r = { consumable: item, qty: 1 }; }
    else if (COSMETICS[item] && COSMETICS[item].price) { price = COSMETICS[item].price; if (p.cosOwned.has(item)) return; r = { cosmetic: item }; }
    if (!r || p.coins < price) { this.send(p.id, { t: 'toast', text: 'Not enough coins yet!' }); return; }
    this.reward(p, { ...r, coins: -price }, 'Bought ' + (CONSUMABLES[item] || COSMETICS[item]).name);
  }

  onLight(p) {
    if (this.treeLit || this.shards.size < 5 || !this.near(p, 0, 0, 8) || !this.mode.quests) return;
    this.treeLit = true;
    this.broadcast({ t: 'tree', lit: true, by: p.id });
    this.explore.treeFinale();
    for (const q of this.players.values()) {
      if (q.bot) continue;
      const st = q.quests.star;
      if (st && !st.done && QUESTS.star.steps[st.step]?.type === 'lightTree') { this.advanceQuest(q, 'star'); this.syncQuests(q); }
      else this.reward(q, { xp: 50 }, 'The Great Tree is lit!');
    }
  }

  // ---------- building ----------
  onScoop(p) {
    if (p.frozen || this.time - p.lastScoop < 0.4 || p.snow >= MAX_SNOW) return;
    p.lastScoop = this.time; p.snow = Math.min(MAX_SNOW, p.snow + 1);
    if (p.snow % 3 === 0 || p.snow === MAX_SNOW) this.send(p.id, { t: 'snow', n: p.snow });
  }

  // the same rules the client previews with (shared/sim/build.js), so a green ghost means it will go there
  buildCtx(p) {
    const arena = this.mode.arena ? this.L.arena : null;
    return {
      me: p.m, arena, spawns: arena ? [...this.L.spawns.peppermint, ...this.L.spawns.frost] : [],
      players: [...this.players.values()].filter((q) => q.connected && !q.imp).map((q) => q.m),
    };
  }
  onBuild(p, m) {
    const B = m.k === 'fort' ? FORT : BUILD_PIECES[m.k];
    if (!B || p.frozen || this.state !== 'playing' || ![m.x, m.y, m.z].every((v) => typeof v === 'number' && isFinite(v))) return;
    if (p.m.y > POCKET_MIN_Y || m.y > POCKET_MIN_Y) { this.send(p.id, { t: 'nobuild', why: 'No building in here' }); return; } // (no snow-block stairs round a delve's gates)
    if (m.z < HILL_Z - 8 && p.m.y < POCKET_MIN_Y) { this.send(p.id, { t: 'nobuild', why: 'Too windy up here for building: this one\'s for climbing!' }); return; } // (Mount Humbug, v0.43)
    const no = (why) => { this.send(p.id, { t: 'nobuild', why }); this.send(p.id, { t: 'snow', n: p.snow }); };
    if (this.mode.teams && !BATTLE_MENU.includes(m.k)) return no('Only walls and blocks in a battle'); // (nobody steps over the castle, or bounces out of it)
    // snow is only something to run out of in a battle: out in the world there's plenty (v0.38)
    const cost = this.mode.teams ? B.cost : 0; if (p.snow < cost) return no('Need ' + cost + ' snow');
    const ctx = { ...this.buildCtx(p), L: this.L }, ttl = this.mode.buildDecay || 0, grp = ++this.buildGrp;
    if (m.k === 'fort') {
      if (Math.hypot(m.x - p.m.x, m.z - p.m.z) > 2.5 || Math.abs(m.y - p.m.y) > 2.5) return no('Too far away');
      const F = planFort(this.world, m, +m.r || 0, { ...ctx, me: { x: m.x, y: m.y, z: m.z } }); if (!F.ok) return no(F.reason);
      F.parts.forEach((q, i) => this.later(0.07 * i, () => this.placePiece(p, q.k, q.x, q.y, q.z, q.r, ttl, false, q.ground, 0, 0, grp))); // (thump, thump, thump)
    } else if (SMART[m.k]) {
      const q = { x: r2(m.x), y: r2(m.y), z: r2(m.z), r: r2(+m.r || 0), a: m.a | 0, b: m.b | 0 }, chk = checkSmart(this.world, m.k, q, ctx);
      if (!chk.ok) return no(chk.reason);
      this.placePiece(p, m.k, q.x, q.y, q.z, q.r, ttl, false, true, q.a, q.b, grp);
    } else {
      const at = onGrid(this.world, m.k, m.x, m.z, +m.r || 0); if (!at) return no('Not on the grid'); const [x, z, r] = at; // (or lined up with something next to it)
      const chk = checkPlace(this.world, m.k, x, m.y, z, r, ctx);
      if (!chk.ok) return no(chk.reason);
      this.placePiece(p, m.k, x, m.y, z, r, ttl, false, chk.ground, 0, 0, grp);
    }
    p.snow -= cost;
    this.send(p.id, { t: 'snow', n: p.snow });
    this.questEvent(p, 'build', { piece: m.k });
    this.bountyEvent(p, 'builds');
    if (m.k === 'snowman' && !p.bot && this.time - (p.lastSnowman ?? -99) > 20) { p.lastSnowman = this.time; this.reward(p, { xp: 15 }, 'Built a snowman'); }
  }
  // changed your mind: the last thing you built goes away (a whole fort if that's what it was)
  onUnbuild(p) {
    const last = this.ents.get(p.builds[p.builds.length - 1]); if (!last || p.frozen) return;
    for (const id of [...p.builds]) { const e = this.ents.get(id); if (e && e.grp === last.grp) this.removeEnt(id, 'crumble'); }
  }

  placePiece(p, k, x, y, z, rot, ttl, free, ground, a = 0, b = 0, grp = 0) {
    const B = BUILD_PIECES[k];
    const e = this.addEnt({ kind: 'build', piece: k, x, y, z, r: rot, owner: p.id, hp: B.hp, ttl: ttl || 0, ground: !!ground, a, b, grp });
    if (!free) { p.builds.push(e.id); if (p.builds.length > (this.keep.on ? KEEP.perPerson : 24)) this.removeEnt(p.builds.shift(), 'crumble'); }
    // (a world keeps its newest pieces: past the limit the oldest one crumbles)
    if (this.keep.on) { const all = this.keep.builds(); if (all.length > KEEP.max) this.removeEnt(all[0].id, 'crumble'); this.keep.touch(); }
    if (this.explore.ev) this.explore.onPlace(p, e);
    return e;
  }

  // after a piece breaks: anything no longer connected to the snow or the castle crumbles too,
  // nearest first, in quick succession
  settleBuilds(at) {
    if (this.settling) return;
    this.settling = true;
    this.later(0.12, () => {
      this.settling = false;
      const list = [...this.ents.values()].filter((e) => e.kind === 'build').map((e) => ({ id: e.id, k: e.piece, x: e.x, y: e.y, z: e.z, r: e.r, a: e.a, b: e.b, ground: e.ground }));
      const fall = unsupported(list).sort((a, b) => Math.hypot(a.x - at.x, a.y - at.y, a.z - at.z) - Math.hypot(b.x - at.x, b.y - at.y, b.z - at.z));
      fall.forEach((e, i) => this.later(0.06 * i, () => this.removeEnt(e.id, 'crumble')));
    });
  }

  addEnt(o) {
    const e = { id: 'e' + this.nextId++, ...o };
    if (e.kind === 'build') {
      e.col = this.world.addDynamic(pieceCollider(e.piece, e.x, e.y, e.z, e.r, { build: e.id, sink: e.ground }, e.a, e.b));
      if (e.piece === 'bridge') { const g = legCollider(this.world, e.x, e.y, e.z, e.r, e.a, e.b, { build: e.id }); if (g) e.leg = this.world.addDynamic(g); } // (the pillar under its far end)
    }
    this.ents.set(e.id, e);
    this.broadcast({ t: 'ent+', e: this.pubEnt(e) });
    return e;
  }

  removeEnt(id, fx) {
    const e = this.ents.get(id);
    if (!e) return;
    if (e.col) this.world.removeDynamic(e.col.id); if (e.leg) this.world.removeDynamic(e.leg.id);
    this.ents.delete(id);
    this.broadcast({ t: 'ent-', id, fx });
    if (e.kind === 'build') { this.keep.touch(); const o = this.players.get(e.owner); if (o) o.builds = o.builds.filter((b) => b !== id); this.settleBuilds(e); }
  }

  tickEnts(dt) {
    for (const e of [...this.ents.values()]) {
      if (e.ttl) { e.ttl -= dt; if (e.ttl <= 0) { this.removeEnt(e.id, e.kind === 'build' ? 'crumble' : 'fade'); continue; } }
      if (e.kind === 'trap') {
        for (const p of this.players.values()) {
          if (p.frozen || p.id === e.owner || !this.canHurt(e.team, e.imp, p)) continue;
          if (Math.hypot(p.m.x - e.x, p.m.z - e.z) < 1.7 && Math.abs(p.m.y - e.y) < 1.2 && p.eff.slow <= 0.5) {
            p.eff.slow = 3; this.broadcast({ t: 'eff', id: p.id, k: 'slow', d: 3 });
          }
        }
      }
    }
    if (this.timers) {
      const due = this.timers.filter((t) => t.at <= this.time);
      if (due.length) { this.timers = this.timers.filter((t) => t.at > this.time); for (const t of due) t.fn(); }
    }
  }

  // ---------- objectives / modes ----------
  dropObjective(p) {
    if (!p.carrying) return;
    const o = this.objectives[p.carrying];
    p.carrying = null;
    if (!o) return;
    o.st = 'dropped'; o.by = null; o.x = p.m.x; o.y = p.m.y; o.z = p.m.z; o.t = this.time;
    this.broadcast({ t: 'obj', o: this.pubObj(o) });
  }
  pubObj(o) { return { team: o.team, st: o.st, by: o.by, x: r2(o.x), y: r2(o.y), z: r2(o.z) }; }

  tickObjectives() {
    if (this.mode.objective !== 'present' || this.state !== 'playing') return;
    for (const o of Object.values(this.objectives)) {
      const base = this.L.arena.bases[o.team];
      if (o.st === 'carried') {
        const c = this.players.get(o.by);
        if (!c || c.frozen) { if (c) this.dropObjective(c); else { o.st = 'home'; o.x = base.x; o.z = base.z; o.y = this.T.heightAt(base.x, base.z); this.broadcast({ t: 'obj', o: this.pubObj(o) }); } continue; }
        o.x = c.m.x; o.y = c.m.y; o.z = c.m.z;
        const myBase = this.L.arena.bases[c.team], mine = this.objectives[c.team];
        if (Math.hypot(c.m.x - myBase.x, c.m.z - myBase.z) < 4.5 && mine.st === 'home') {
          this.scores[c.team]++; c.stats.caps++; c.stats.score += 30; c.carrying = null;
          o.st = 'home'; o.by = null; o.x = base.x; o.z = base.z; o.y = this.T.heightAt(base.x, base.z);
          this.broadcast({ t: 'cap', id: c.id, team: c.team, sc: this.scores });
          this.broadcast({ t: 'obj', o: this.pubObj(o) });
          if (!c.bot) this.reward(c, { xp: 60 }, 'Captured the present!');
          if (this.overtime) return this.endMatch(c.team, 'overtime');
          this.checkWin();
        }
        continue;
      }
      if (o.st === 'dropped' && this.time - o.t > 20) { o.st = 'home'; o.x = base.x; o.z = base.z; o.y = this.T.heightAt(base.x, base.z); this.broadcast({ t: 'obj', o: this.pubObj(o) }); continue; }
      for (const p of this.players.values()) {
        if (p.frozen || p.imp || !p.connected) continue;
        if (Math.hypot(p.m.x - o.x, p.m.z - o.z) > 2.3 || Math.abs(p.m.y - o.y) > 2.5) continue;
        if (p.team !== o.team && !p.carrying) { o.st = 'carried'; o.by = p.id; p.carrying = o.team; this.broadcast({ t: 'obj', o: this.pubObj(o) }); break; }
        if (p.team === o.team && o.st === 'dropped') { o.st = 'home'; o.x = base.x; o.z = base.z; o.y = this.T.heightAt(base.x, base.z); this.broadcast({ t: 'obj', o: this.pubObj(o), ret: p.id }); break; }
      }
    }
  }

  checkWin() {
    if (this.state !== 'playing' || !this.mode.teams) return;
    if (this.mode.objective === 'freezeAll') {
      for (const team of ['peppermint', 'frost']) {
        const members = [...this.players.values()].filter((p) => p.team === team && p.connected);
        if (members.length && members.every((p) => p.frozen)) {
          const winner = team === 'peppermint' ? 'frost' : 'peppermint';
          this.scores[winner]++;
          this.broadcast({ t: 'round', n: this.round, winner, sc: this.scores });
          if (this.scores[winner] >= this.mode.scoreLimit) return this.endMatch(winner);
          this.state = 'roundEnd'; this.stateT = 4;
          return;
        }
      }
      return;
    }
    for (const team of ['peppermint', 'frost']) if (this.scores[team] >= this.mode.scoreLimit) return this.endMatch(team, 'limit');
  }

  timeUp() {
    if (this.mode.objective === 'freezeAll') {
      // round timeout: team with more unfrozen players takes it
      const alive = (t) => [...this.players.values()].filter((p) => p.team === t && !p.frozen).length;
      const a = alive('peppermint'), b = alive('frost');
      const winner = a === b ? null : a > b ? 'peppermint' : 'frost';
      if (winner) this.scores[winner]++;
      this.broadcast({ t: 'round', n: this.round, winner, sc: this.scores });
      if (winner && this.scores[winner] >= this.mode.scoreLimit) return this.endMatch(winner);
      if (this.round >= this.mode.rounds) return this.endMatch(this.scores.peppermint === this.scores.frost ? 'tie' : this.scores.peppermint > this.scores.frost ? 'peppermint' : 'frost');
      this.state = 'roundEnd'; this.stateT = 4; return;
    }
    const { peppermint: a, frost: b } = this.scores;
    // a tie at the buzzer goes to overtime: the next freeze (or capture) wins
    if (a === b && this.mode.overtime && !this.overtime) {
      this.overtime = true; this.timeLeft = this.mode.overtime;
      this.broadcast({ t: 'ot', tl: Math.ceil(this.timeLeft) });
      return;
    }
    this.endMatch(a === b ? 'tie' : a > b ? 'peppermint' : 'frost', this.overtime ? 'overtime' : 'time');
  }

  newRound() {
    this.round++;
    if (this.round > (this.mode.rounds || 99)) {
      const { peppermint: a, frost: b } = this.scores;
      return this.endMatch(a === b ? 'tie' : a > b ? 'peppermint' : 'frost');
    }
    this.state = 'playing'; this.timeLeft = this.mode.timeLimit;
    for (const p of this.players.values()) { if (!p.imp) this.respawn(p); }
    this.broadcast({ t: 'rstart', n: this.round, tl: Math.ceil(this.timeLeft) });
  }

  endMatch(winner, reason = 'time') {
    if (this.state === 'ended') return;
    this.state = 'ended'; this.stateT = this.oneMatch ? 12 : 16; this.overtime = false;
    const board = this.board(), medals = this.medals();
    this.broadcast({ t: 'end', winner, reason, sc: this.scores, rows: board.rows, medals, limit: this.mode.scoreLimit, next: this.stateT, back: this.oneMatch ? 1 : 0 });
    for (const p of this.players.values()) {
      if (p.bot) continue;
      const won = winner === p.team, mine = medals.filter((m) => m[0] === p.id).length;
      this.reward(p, { xp: (won ? 120 : 60) + mine * 25, coins: (won ? 30 : 15) + mine * 8 }, won ? 'Victory!' : 'Good game!');
      if (medals.some((m) => m[0] === p.id && m[1] === 'mvp')) this.later(1.2, () => { if (this.players.has(p.id)) this.grantLoot(p, rollLoot('mvp', this.rand), { xp: 50 }, 'MVP gift!'); });
    }
  }

  // End-of-match medals: [playerId, medal]. Ties go to whoever has the higher score.
  medals() {
    const ps = [...this.players.values()].filter((p) => !p.imp && p.connected), out = [];
    const best = (key, val, ok) => {
      let b = null;
      for (const p of ps) if (ok(p) && (!b || val(p) > val(b) || (val(p) === val(b) && p.stats.score > b.stats.score))) b = p;
      if (b) out.push([b.id, key]);
    };
    best('mvp', (p) => p.stats.score, (p) => p.stats.score > 0);
    best('snowstorm', (p) => p.stats.freezes, (p) => p.stats.freezes > 0);
    best('warmHeart', (p) => p.stats.thaws, (p) => p.stats.thaws > 0);
    best('teamPlayer', (p) => p.stats.assists, (p) => p.stats.assists > 1);
    best('sharpshooter', (p) => p.stats.hits / p.stats.throws, (p) => p.stats.throws >= 8);
    best('toasty', (p) => -p.stats.frozen, (p) => p.stats.throws >= 5);
    return out;
  }

  reset() {
    this.state = 'playing'; this.scores = { peppermint: 0, frost: 0 }; this.timeLeft = this.mode.timeLimit; this.round = 1; this.overtime = false;
    for (const [id, e] of this.ents) if (e.kind !== 'gift') this.removeEnt(id, 'fade');
    this.balls = [];
    this.timers = [];
    this.objectives = {};
    if (this.mode.objective === 'present') this.setupModeObjectivesOnly();
    if (this.mode.loot === 'arena') this.armPickups();
    for (const p of this.players.values()) {
      if (this.mode.loot === 'arena') { p.weapons = new Set(STARTER.launchers); p.weapon = 'snowball'; p.ammo = { snowball: LAUNCHERS.snowball.clip }; }
      p.stats = newStats(); p.hitters = {}; p.streak = 0; p.counterT = -99; p.stamina = STAMINA.max; p.blocking = false;
      p.carrying = null; p.eff = { speed: 0, shield: 0, shieldHits: 0, slow: 0, frenzy: 0, triple: 0, giant: 0 }; p.abilityCd = 0;
      this.respawn(p);
      if (!p.bot) this.send(p.id, this.inv(p));
    }
    this.broadcast({ t: 'reset', sc: this.scores, tl: Math.ceil(this.timeLeft), obj: Object.values(this.objectives).map((o) => this.pubObj(o)) });
  }
  setupModeObjectivesOnly() {
    for (const team of ['peppermint', 'frost']) {
      const b = this.L.arena.bases[team];
      this.objectives[team] = { team, st: 'home', by: null, x: b.x, y: this.T.heightAt(b.x, b.z), z: b.z, t: 0 };
    }
  }

  board() {
    // rows: id, freezes, thaws, times frozen, score, captures, assists, hits, throws
    return { t: 'board', rows: [...this.players.values()].filter((p) => !p.imp).map((p) => [p.id, p.stats.freezes, p.stats.thaws, p.stats.frozen, p.stats.score, p.stats.caps, p.stats.assists, p.stats.hits, p.stats.throws]), sc: this.scores, tl: Math.ceil(this.timeLeft), st: this.state, ot: this.overtime };
  }

  // Weather follows a gentle random walk: mostly fair or snowy, now and then windy, rarely a blizzard
  // (battles skip blizzards so everyone can still see).
  nextWeather() {
    const w = this.weather, r = this.rand(), battle = this.mode.id !== 'freeRoam';
    const next = {
      clear: [['flurries', 0.45], ['sparkle', 0.2], ['windy', 0.2], ['snow', 0.15]],
      sparkle: [['clear', 0.6], ['flurries', 0.4]],
      flurries: [['snow', 0.45], ['clear', 0.3], ['windy', 0.25]],
      snow: [['flurries', 0.45], ['blizzard', 0.2], ['windy', 0.2], ['clear', 0.15]],
      windy: [['clear', 0.4], ['flurries', 0.35], ['snow', 0.25]],
      blizzard: [['snow', 0.7], ['windy', 0.3]],
    }[w] || [['flurries', 1]];
    let acc = 0;
    for (const [k, p] of next) { acc += p; if (r < acc) return battle && k === 'blizzard' ? 'snow' : k; }
    return next[0][0];
  }

  // ---------- world events (Adventure) ----------
  tickWorld(dt) {
    for (const [id, st] of this.chests) if (st.open && this.time > st.t) { st.open = false; this.broadcast({ t: 'chest', id, open: false }); }
    for (const [id, st] of this.presents) if (!st.alive && this.time > st.t) { st.alive = true; this.broadcast({ t: 'pres', id, alive: true }); }
    this.weatherT -= dt;
    if (this.weatherT <= 0) {
      this.weather = this.nextWeather();
      this.weatherT = WEATHER_LEN[this.weather][0] + this.rand() * WEATHER_LEN[this.weather][1];
      this.broadcast({ t: 'ev', k: 'weather', w: this.weather });
    }
    if (this.mode.id === 'freeRoam') {
      this.santaT -= dt;
      if (this.santaT <= 0 && !this.explore.ready()) this.santaT = FEET.gap + 25; // (not over the head of somebody who's just learning to walk)
      else if (this.santaT <= 0 && this.humanCount() > 0) {
        this.santaT = (200 + this.rand() * 120) * (this.explore.wonder === 'gifts' ? 0.55 : 1);
        this.explore.santa();
      }
    }
    if (this.humanCount() === 0) this.emptyT += dt; else this.emptyT = 0;
  }

  // Who's where, up to twenty times a second. (v0.47) How often somebody's mentioned goes by how far they are from the nearest player
  // who'd see them: always within 35 m, every other time within 70, four times a second further off, and once a second when they're
  // too far away to be drawn. From there you can't tell, the game smooths between (`Game.updateRemotes`), and a player on their own,
  // which is most of them, costs a fifth of what they did to serve. (Only on the server, `lean`: on your own device it costs nothing
  // to send, and hearing the time every step keeps things that move by the clock, like slabs on steam, exactly where the Room has them.)
  snapshot() {
    const rows = [], us = []; for (const p of this.players.values()) if (!p.bot && p.connected) us.push(p);
    for (const p of this.players.values()) {
      let d = 1e9; for (const q of us) if (q !== p) d = Math.min(d, Math.max(Math.abs(q.m.x - p.m.x), Math.abs(q.m.z - p.m.z)));
      const every = !this.opts.lean || d < 35 ? 1 : d < 70 ? 2 : d < 150 || !p.bot ? 5 : 20; if (this.tickN % every && p.frozen === !!p.toldIce) continue; p.toldIce = p.frozen; // (all of them in the same breath, and frozen or thawed is said straight away)
      if (!p.connected && !p.bot) { rows.push([p.id, r2(p.m.x), r2(p.m.y), r2(p.m.z), r2(p.yaw), 0, ANIM.idle, FLAG.away, Math.round(p.warmth), 0]); continue; }
      let flags = p.flags;
      if (p.eff.shield > 0) flags |= FLAG.shield;
      if (p.eff.slow > 0) flags |= FLAG.slowed;
      if (p.eff.frenzy > 0) flags |= FLAG.frenzy;
      if (p.carrying) flags |= FLAG.carrying;
      rows.push([p.id, r2(p.m.x), r2(p.m.y), r2(p.m.z), r2(p.yaw), r2(p.pitch), p.frozen ? ANIM.frozen : p.anim, flags, Math.round(p.warmth), LAUNCHER_IDS.indexOf(p.weapon)]);
    }
    const msg = { t: 's', tm: r2(this.time), p: rows };
    if (this.tickN % TICK_RATE === 0) { msg.tl = Math.ceil(this.timeLeft); msg.sc = this.scores; } else if (this.opts.lean && !rows.length && this.tickN % 5) return;
    this.broadcast(msg);
  }
}

// what each kind of gift holds (gift entities: Santa's, the Imp Chief's, moonlight gifts, party gifts...)
const GIFT_TIERS = {
  plain: { table: 'present', xp: 10, why: 'Opened a gift' },
  imp: { table: 'imp', xp: 10, why: 'Opened a gift' },
  chief: { table: 'chief', xp: 60, why: "Opened the Imp Chief's treasure" },
  santa: { table: 'chest_wood', xp: 30, why: "Found one of Santa's gifts" },
  bell: { table: 'bell', xp: 80, why: "Found Santa's golden sleigh bell!" },
  moon: { table: 'moon', xp: 50, why: 'Opened a moonlight gift' },
  party: { table: 'party', xp: 15, why: 'Opened a party gift' },
};

const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const petOk = (id, pack) => (typeof id === 'string' && own(PETS, id) && (!PETS[id].pack || pack) ? id : null);
function sanitizeCos(c, owned, char) {
  if (!c || typeof c !== 'object') return {};
  const o = {}, has = (id) => !owned || owned.has(id);
  const ok = (id, slot) => typeof id === 'string' && own(COSMETICS, id) && COSMETICS[id].slot === slot && has(id);
  if (ok(c.hat, 'hat')) o.hat = c.hat;
  if (ok(c.scarf, 'scarf')) o.scarf = c.scarf;
  if (ok(c.trail, 'trail')) o.trail = c.trail;
  if (ok(c.fin, 'fin')) o.fin = c.fin;
  if (ok(c.title, 'title')) o.title = c.title;
  if (ok(c.ride, 'ride')) o.ride = c.ride; // (the picture on your board and skis: v0.44)
  if (Number.isInteger(c.palette) && c.palette >= 0 && c.palette < 4 && (c.palette < 3 || has('pal_' + char))) o.palette = c.palette;
  return o;
}

function sanitizeBounty(b) {
  const day = dayKey(), ids = bountiesFor(day);
  const o = { day, ids, prog: {}, done: [] };
  if (b && typeof b === 'object' && b.day === day) {
    for (const k of ids) o.prog[k] = Math.max(0, Math.min(BOUNTIES[k].goal, (b.prog && b.prog[k]) | 0));
    if (Array.isArray(b.done)) o.done = ids.filter((k) => b.done.includes(k));
    if (b.all && o.done.length === ids.length) o.all = 1;
  }
  return o;
}

function sanitizeQuests(q) {
  const out = {};
  if (!q || typeof q !== 'object') return out;
  for (const [id, st] of Object.entries(q)) {
    if (!QUESTS[id] || !st || typeof st !== 'object') continue;
    out[id] = { step: Math.max(0, Math.min(QUESTS[id].steps.length, st.step | 0)), n: Math.max(0, st.n | 0), done: !!st.done, got: Array.isArray(st.got) ? st.got.filter((g) => typeof g === 'string').slice(0, 5) : [] };
  }
  return out;
}

export { randomName };
