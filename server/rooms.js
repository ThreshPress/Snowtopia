// Room lifecycle on the server: family worlds, castle battles, joining, reconnection, rate limits.
//
// v0.18: there is no public matchmaking. Every household has a private Adventure world opened with its picture
// code ({t:'world', code}: join it if it's open, otherwise open it). Family join with {t:'join', code}, which
// only finds a world that's already open. Battles start from the castle circles inside a world: the world's
// Room asks for a battle room (onMatch) and gets single-use tickets for the people on the circles; a battle
// room can't be joined without one, so nobody outside your world can wander in. A world stays open while
// anyone is in it, or in a battle that started from it.
import { Room } from '../shared/sim/Room.js';
import { MODES } from '../shared/content/modes.js';
import { normFamilyCode } from '../shared/content/family.js';
import { TICK_RATE, MAX_PLAYERS, PROTOCOL } from '../shared/constants.js';

// codes for battle rooms and custom rooms: 6 lowercase characters, so they can never be a family code
const MATCH_CHARS = 'abcdefghjkmnpqrstuvwxyz23456789';
const MAX_ROOMS = +process.env.MAX_ROOMS || 200;
const MAX_PER_IP = +process.env.MAX_CONNECTIONS_PER_IP || 16;
const BUSY = +process.env.MAX_LOAD || 0.7; // the share of its time a server may spend on worlds before it takes no more of them
const EMPTY_ROOM_TTL = 60; // seconds a room with no connected humans survives
const HELLO_MAX = 24000;   // the longest first message we'll read (later ones: 4 KB)
const TRIES_PER_MIN = +process.env.MAX_TRIES_PER_MIN || 12;  // world/join attempts per network per minute (codes can't be guessed by brute force)
const randToken = () => Math.random().toString(36).slice(2, 12) + Math.random().toString(36).slice(2, 8);

export class RoomManager {
  constructor(o = {}) {
    this.shop = o.shop || null; // (says whether a Family Pack code is a real one: ./shop.js)
    this.rooms = new Map();
    this.conns = new Set();
    this.byIp = new Map();
    this.tries = new Map(); // ip -> recent attempt times
    this.nextId = 1; this.seen = new Set(); // (mistakes already in the log)
    this.load = 0; // (how much of the time goes on running the worlds, 0 to 1: see `full`)
    const dt = 1 / TICK_RATE;
    let last = performance.now(), acc = 0;
    this.timer = setInterval(() => {
      const now = performance.now(), gap = Math.max(1, now - last); acc += Math.min(0.5, gap / 1000); last = now;
      while (acc >= dt) { acc -= dt; this.tick(dt); }
      const k = Math.min(1, gap / 5000); this.load += (Math.min(2, (performance.now() - now + Math.max(0, gap - 1000 / TICK_RATE)) / Math.max(gap, 1000 / TICK_RATE / 2)) - this.load) * k; // (work done, and time lost waiting for a turn, over the last five seconds or so)
    }, 1000 / TICK_RATE / 2);
    this.pinger = setInterval(() => { for (const c of this.conns) { if (!c.alive) { c.close(1001, 'timeout'); continue; } c.ping(); } }, 15000);
  }
  stop() { clearInterval(this.timer); clearInterval(this.pinger); for (const c of this.conns) c.close(1001, 'server restarting'); }

  // Is there room for another world? (v0.47) However big the machine is, it says so itself: once running the worlds takes most of
  // its time, new ones play on their own device instead (the game does that by itself, and says so) and nobody's already here slows down.
  full() { return this.rooms.size >= MAX_ROOMS || (this.rooms.size > 1 && this.load > BUSY); }

  stats() {
    let players = 0, worlds = 0, battles = 0;
    for (const r of this.rooms.values()) { players += r.room.humanCount(); if (r.kind === 'world') worlds++; else if (r.kind === 'match') battles++; }
    return { rooms: this.rooms.size, players, worlds, battles, busy: this.full() || undefined };
  }

  matchCode() {
    for (let k = 0; k < 50; k++) {
      let c = '';
      for (let i = 0; i < 6; i++) c += MATCH_CHARS[Math.floor(Math.random() * MATCH_CHARS.length)];
      if (!this.rooms.has(c)) return c;
    }
    return null;
  }

  // kind: 'world' (a family's Adventure world, code = its picture code), 'match' (a battle from the castle
  // circles: one match, tickets only) or 'custom' (a private room made with {t:'create'})
  create(mode, kind = 'custom', opts = {}) {
    if (this.rooms.size >= MAX_ROOMS) { if (!this.toldFull) { this.toldFull = true; console.log(`[room] full: ${MAX_ROOMS} rooms`); } return null; }
    const code = opts.code || this.matchCode();
    if (!code || this.rooms.has(code)) return null;
    const rec = { code, kind, players: new Map(), emptyT: 0, links: new Set(), tickets: kind === 'match' ? new Map() : null, home: opts.home || null };
    let lastMsg = null, lastStr = '';
    const room = {
      mode: MODES[mode] ? mode : 'freeRoam', code, isPublic: false, lean: true, oneMatch: kind === 'match',
      bots: typeof opts.bots === 'number' ? Math.max(0, Math.min(MAX_PLAYERS, opts.bots | 0)) : undefined, botLevel: typeof opts.botLevel === 'string' ? opts.botLevel : undefined,
      send: (to, msg) => {
        const c = rec.players.get(to);
        if (!c || !c.open) return;
        if (msg !== lastMsg) { lastMsg = msg; lastStr = JSON.stringify(msg); }
        c.send(lastStr);
      },
    };
    if (kind === 'world') {
      room.onMatch = (m, entries) => this.startMatch(rec, m, entries);
      room.onMatchJoin = (mcode, team) => this.ticketFor(mcode, team);
    }
    rec.room = new Room(room);
    this.rooms.set(code, rec);
    console.log(`[room] ${code} opened (${kind}, ${rec.room.mode.id})`);
    return rec;
  }

  // a battle for the people on a world's castle circles: its own room, a ticket each
  startMatch(world, mode, entries) {
    const rec = this.create(MODES[mode] && MODES[mode].teams ? mode : 'teamBattle', 'match', { bots: 8, home: world.code });
    if (!rec) return null;
    world.links.add(rec.code);
    const tickets = {};
    for (const e of entries) { const t = randToken(); rec.tickets.set(t, e.team); tickets[e.id] = t; }
    return { code: rec.code, tickets };
  }
  ticketFor(code, team) {
    const rec = this.rooms.get(code);
    if (!rec || rec.kind !== 'match' || rec.room.state === 'ended' || rec.room.isFull()) return null;
    const t = randToken(); rec.tickets.set(t, team === 'frost' ? 'frost' : 'peppermint');
    return t;
  }

  // too many attempts from one network in the last minute?
  limited(ip) {
    const now = Date.now(), a = (this.tries.get(ip) || []).filter((t) => now - t < 60000);
    a.push(now); this.tries.set(ip, a);
    return a.length > TRIES_PER_MIN;
  }

  connect(c) {
    const n = (this.byIp.get(c.ip) || 0) + 1;
    if (n > MAX_PER_IP) { c.send(JSON.stringify({ t: 'err', msg: 'Too many connections from this network' })); c.close(1008, 'limit'); return; }
    this.byIp.set(c.ip, n);
    this.conns.add(c);
    c.bucket = 120; c.lastRefill = Date.now(); c.strikes = 0;
    c.on('message', (data) => { try { this.onMessage(c, data); } catch (e) { this.oops(c.rec || { code: '-' }, 'coming in', e); } });
    c.on('close', () => {
      this.conns.delete(c);
      this.byIp.set(c.ip, Math.max(0, (this.byIp.get(c.ip) || 1) - 1));
      if (c.rec && c.pid) { c.rec.players.delete(c.pid); c.rec.room.disconnect(c.pid); }
    });
  }

  onMessage(c, data) {
    // token bucket: ~60 messages/second sustained
    const now = Date.now();
    c.bucket = Math.min(120, c.bucket + ((now - c.lastRefill) / 1000) * 60); c.lastRefill = now;
    if (c.bucket < 1) { if (++c.strikes > 200) c.close(1008, 'flood'); return; }
    c.bucket--;
    if (data.length > (c.rec ? 4096 : HELLO_MAX)) return; // (saying hello takes the most: somebody who's found nearly everything has a long list)
    let m;
    try { m = JSON.parse(data); } catch (e) { return; }
    if (!m || typeof m.t !== 'string') return;
    if (c.rec) { try { c.rec.room.message(c.pid, m); } catch (e) { this.oops(c.rec, 'message ' + String(m.t).slice(0, 12), e); } return; }
    const err = (msg) => { c.send(JSON.stringify({ t: 'err', msg })); };
    const busy = () => err('The server is very busy right now. Try again soon!');
    const pid = 'p' + this.nextId++;
    const hello = m.hello && typeof m.hello === 'object' ? { ...m.hello } : {};
    // who has a Family Pack is for us to say, going by the code, never by what the game claims (v0.46)
    hello.pack = !!(this.shop && this.shop.valid(hello.pass)); delete hello.pass;
    let rec = null;
    if (m.t === 'world') {
      // your family's world: open it, or join it if someone in the family already has
      const code = normFamilyCode(m.code);
      if (!code) return err('That family code doesn\'t look right');
      if (this.limited(c.ip)) return err('Too many tries. Wait a minute, then try again.');
      rec = this.rooms.get(code);
      if (rec && rec.kind !== 'world') return err('That code is busy. Try a new family code in Settings.');
      if (!rec && !this.full()) rec = this.create('freeRoam', 'world', { code, bots: 0 });
      if (!rec) return busy();
      hello.at = m.at === 'castle' ? 'castle' : undefined;
    } else if (m.t === 'join' || m.t === 'resume') {
      const raw = String(m.code || '').slice(0, 12), fam = normFamilyCode(raw);
      rec = (fam && this.rooms.get(fam)) || this.rooms.get(raw.toLowerCase()) || this.rooms.get(raw.toUpperCase()) || null;
      if (m.t === 'join') {
        if (!rec) {
          if (this.limited(c.ip)) return err('Too many tries. Wait a minute, then check the code.');
          return err(fam ? 'Nobody is playing in that world right now. Ask them to tap Play first!' : 'No room with that code. Check the code?');
        }
        if (rec.kind === 'match') {
          // a castle battle: only with the ticket you were given on the circle
          const team = rec.tickets.get(String(m.ticket || ''));
          if (!team) return err('That battle is just for the people who started it.');
          rec.tickets.delete(String(m.ticket));
          hello.team = team;
        }
      }
    } else if (m.t === 'create') {
      // a private room of any mode (no longer offered in the game's menus; kept for tools and tests)
      rec = this.create(m.mode, 'custom', { bots: m.bots, botLevel: m.botLevel });
      if (!rec) return busy();
    } else if (m.t === 'quick') {
      return err('Snowball Kingdom doesn\'t put you with strangers. Play with family using your family code!');
    } else return;
    if (m.t === 'resume') {
      if (!rec) return err('Could not rejoin, please join again with the code');
      rec.players.set(pid, c); c.rec = rec; c.pid = pid;
      const p = rec.room.resume(pid, m.token, m.id);
      if (!p) { rec.players.delete(pid); c.rec = null; c.pid = null; return err('Could not rejoin, please join again with the code'); }
      console.log(`[room] ${rec.code} somebody's back`); // (no names in the log: some are typed by children)
      return;
    }
    if (rec.room.isFull()) return err('That world is full (' + MAX_PLAYERS + ' players)');
    rec.players.set(pid, c);
    c.rec = rec; c.pid = pid;
    const p = rec.room.join(pid, hello);
    if (!p) { rec.players.delete(pid); c.rec = null; return; }
    console.log(`[room] ${rec.code} +1 (${rec.room.humanCount()} players)`);
    void PROTOCOL;
  }

  // A mistake of ours in one world mustn't put everybody else's lights out (v0.44): it goes in the log, once for each
  // kind, and the game goes on. A world that can't take a step for ten seconds together is closed.
  oops(rec, what, e) {
    const k = what + (e && e.stack ? e.stack.split('\n').slice(0, 2).join(' ') : e); if (!this.seen.has(k) && this.seen.size < 200) { this.seen.add(k); console.error(`[oops] ${rec.code} ${what}:`, e); }
  }

  tick(dt) {
    for (const [code, rec] of this.rooms) {
      try { rec.room.tick(dt); rec.stuck = 0; } catch (e) { this.oops(rec, 'tick', e); if ((rec.stuck = (rec.stuck || 0) + dt) > 10) { this.rooms.delete(code); console.error(`[oops] ${code} closed: stuck`); for (const c of [...this.conns]) if (c.rec === rec) c.close(1011, 'stuck'); } continue; }
      // a world whose battle has finished (or emptied) hears about it, so its circles open again
      if (rec.kind === 'world' && rec.room.castle.match) {
        const b = this.rooms.get(rec.room.castle.match.code);
        // (players take a moment to get across, so an empty battle only counts as over after a while)
        if (!b || b.room.state === 'ended' || (b.room.humanCount() === 0 && rec.room.time - rec.room.castle.match.at > 15)) rec.room.castle.matchOver();
      }
      for (const l of rec.links) if (!this.rooms.has(l)) rec.links.delete(l);
      const anyone = [...rec.room.players.values()].some((p) => !p.bot) || [...rec.links].some((l) => this.rooms.get(l).room.humanCount() > 0);
      if (!anyone) { rec.emptyT += dt; if (rec.emptyT > EMPTY_ROOM_TTL) { this.rooms.delete(code); console.log(`[room] ${code} closed`); } }
      else rec.emptyT = 0;
    }
  }
}
