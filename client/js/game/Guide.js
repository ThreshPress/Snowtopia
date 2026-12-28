// The quest helper (v0.23): one gold marker on screen showing where to head next (the tracked quest's nearest
// step, or a villager with a new quest when there's nothing else), with the distance, sliding to the edge of the
// screen with an arrow when it's behind you or off to the side. Down in a delve it walks you through the delve
// step by step (the imps, the cannon, the boilers, the hall, Jack, the scrap, the lift).
// Your own map marker (hold a spot on the map) is a second, blue marker, cleared when you get there.
// Settings → "Quest helper" turns the gold one off; Adventure only.
import { questGoals, questGivers } from './goals.js';
import { SLOPES, SLOPE_IDS, getSlope, slopePoint, TOP } from '../../../shared/world/slopes.js';
import { POCKET_MIN_Y, delveAt, dw, roomY, roomOf, alongPath } from '../../../shared/world/delves.js';
import { BOSS } from '../../../shared/sim/delve.js';
import { inCave, CAVE_UP, HALLS, MOUTHS } from '../../../shared/world/caverns.js';
import { peakKey } from '../../../shared/sim/Peak.js';
import { QUESTS } from '../../../shared/content/quests.js';
import { traceLight, PALACE_Y, GIANT } from '../../../shared/world/palace.js';

// through the mountain: [x, z, floor, what it's called]
const hall = (id) => HALLS.find((h) => h.id === id), CHIM = hall('chimney'), PATH_UP = [[-50, -276, 34, 'The Hall of Columns'], [-24, -289, 44, 'The Crystal Garden'], [CHIM.x + 1, CHIM.z - 5, 44.5, 'The Chimney'], [CHIM.x - 0.6, CHIM.z + 4.6, 54, 'Up the Chimney'], [CHIM.x + 1.6, CHIM.z - 4, 61.4, 'Up the Chimney'], [MOUTHS.high.in[0], MOUTHS.high.in[2], 67, 'Daylight']];
const near = (m, g) => Math.hypot(g.x - m.x, (g.y - 1.5) - m.y, g.z - m.z);

export class Guide {
  constructor(game) { this.g = game; this.t = 0; this.obj = null; this.line = ''; this.lastLine = null; }
  on() { const g = this.g; return g.mode && g.mode.id === 'freeRoam' && g.settings.get('guide') !== false; }

  update(dt) {
    this.t -= dt;
    if (this.t > 0) return;
    this.t = 0.25;
    const g = this.g, me = g.me;
    if (!me || !me.m) return;
    this.line = '';
    this.obj = g.mode && g.mode.id === 'freeRoam' ? this.pick(me.m) : null;
    if (!this.on()) this.obj = null; // (the delve's line in the quest box stays)
    if (this.line !== this.lastLine) { this.lastLine = this.line; g.ui.quests(g); }
    // your map marker: done when you get there
    const pin = this.pin();
    if (pin && me.m.y < POCKET_MIN_Y && Math.hypot(me.m.x - pin.x, me.m.z - pin.z) < 6) {
      this.clearPin();
      g.ui.toast('You made it to your marker!', 'good');
      g.audio.play('chime', { vol: 0.8 });
    }
  }

  // ---------------------------------------------------------------- what to head for
  pick(m) {
    const g = this.g;
    if (g.hockey && g.hockey.on) return g.hockey.goal2(); // (playing hockey: the puck, then the goal)
    if ((g.harbour && g.harbour.race) || (g.sky && g.aloft) || (g.whoosh && g.whoosh.on) || (g.ski && g.ski.on)) return null; // (out on the Fjord Run: the way is down)
    if (inCave(m.y)) { // (the Blue Halls: the way through, one hall at a time, until you've been to Camp Two)
      for (let i = PATH_UP.length - 1; i >= (this.upTo || 0); i--) { const q = PATH_UP[i]; if (Math.hypot(q[0] - m.x, q[1] - m.z) < 6 && Math.abs(q[2] + CAVE_UP - m.y) < 5) { this.upTo = i + 1; break; } }
      const q = PATH_UP[Math.min(this.upTo || 0, PATH_UP.length - 1)]; return g.peak.has(peakKey('c2')) ? null : { x: q[0], y: q[2] + CAVE_UP + 2, z: q[1], icon: 'star', label: q[3] };
    }
    this.upTo = 0;
    if (m.y > POCKET_MIN_Y) return this.inDelve(m);
    // first things first: somebody's running off with your hat
    const thief = g.mobs.myThief(); if (thief) return { ref: thief, dy: 2.3, icon: 'crown', label: 'Your hat!', x: thief.x, y: thief.y, z: thief.z };
    const track = g.profile.data.track, Q = track && g.quests && g.quests[track] && !g.quests[track].done ? track : null;
    let goals = questGoals(g, Q);
    if (!goals.length && Q) goals = questGoals(g);
    // (a new quest only when you haven't one on the go: a step with no place of its own must never send you to somebody else)
    if (!goals.length && !Object.entries(g.quests || {}).some(([id, st]) => QUESTS[id] && !st.done)) goals = questGivers(g).map((v) => ({ ...v, label: 'New quest: ' + v.label }));
    // up on top of Mount Marzipan: only what's up there, or the way down (any gate will do)
    if (m.x > 200) { goals = goals.filter((v) => v.x > 200); if (!goals.length) goals = SLOPE_IDS.map((id) => { const [x, , z] = slopePoint(getSlope(id), 2, 0, 0); return { x, y: TOP.y + 6.2, z, icon: 'flag', label: 'The way down: ' + SLOPES[id].name }; }); }
    if (!goals.length) return null;
    let best = null, bd = Infinity;
    for (const v of goals) { const d = near(m, v); if (d < bd) { bd = d; best = v; } }
    return best;
  }

  // the next thing to do down in a delve, and a line for the quest box saying what it is
  inDelve(m) {
    const g = this.g, at = delveAt(m.x, m.y, m.z);
    if (!at) return null;
    const D = at.D, s = g.delve.st[D.id] || {}, open = new Set(s.o || []);
    const col = new Set(g.profile.data.collected || []);
    const P = (lx, ly, lz, icon, label, line) => { const [x, y, z] = dw(D, lx, ly, lz); this.line = line; return { x, y, z, icon, label, delve: true }; };
    if (D.id === 'palace') return this.inPalace(D, s, open, at, P);
    if (s.w) {
      const sc = [...g.ents.values()].find((r) => r.e.k === 'scrap' && r.e.it === D.scrap);
      if (sc && col.has('delve_' + D.id) && !col.has('scrap_' + sc.e.it)) { this.line = D.id === 'hollow' ? 'Pick up the paper scrap that floated up in the spring' : 'Pick up the paper scrap Jack dropped'; return { x: sc.e.x, y: sc.e.y + 0.9, z: sc.e.z, icon: 'star', label: 'Paper scrap', delve: true }; }
      if (D.id === 'lighthouse') return P(D.lift[0], roomY(roomOf(D, D.arena.room)) + 2.6, D.lift[1], 'lift', 'The basket', 'Ride the basket down. Somebody\'s got the foghorn...');
      if (D.id === 'hollow') { const ay = roomY(roomOf(D, D.arena.room)); return P(D.lift[0], ay + 2.4, D.lift[1], 'lift', 'The ice chute', 'Slide down the ice chute back out to the camp'); }
      return P(D.lift[0], 2.4, D.lift[1], 'lift', 'The lift', 'Ride the lift back up to the Toy Works');
    }
    if (D.id === 'hollow') return this.inHollow(D, s, open, at, P);
    if (D.id === 'lighthouse') return this.inTower(D, s, open, at, P);
    if (s.bs) {
      const J = g.players.get(s.bs);
      if (s.ph === 2) return P(D.arena.cx, 1.6, D.arena.cz, 'snowflake', 'Jack Frost', 'Find the real Jack: only he leaves sparkly footprints!');
      if (J) { this.line = s.ph === 3 ? 'Out-snowball Jack! Warm up on the glowing vents' : 'Out-snowball Jack Frost! Hit him when he stops to pose'; return { ref: J, dy: 2.9, icon: 'snowflake', label: 'Jack Frost', delve: true }; }
    }
    if (!open.has('g1')) {
      const belts = D.rooms.find((r) => r.id === 'belts'), imps = [];
      for (const p of g.players.values()) {
        if (!p.info.imp || p.info.boss || p.frozen || p.y < POCKET_MIN_Y) continue;
        const a = delveAt(p.x, p.y, p.z);
        if (a && a.D === D && a.room === belts) imps.push(p);
      }
      const n = imps.length;
      if (n) { let best = imps[0]; for (const p of imps) if (Math.hypot(p.x - m.x, p.z - m.z) < Math.hypot(best.x - m.x, best.z - m.z)) best = p; this.line = `Freeze the Frost Imps on the belts (${n} left)`; return { ref: best, dy: 1.9, icon: 'ball', label: 'Frost Imp', delve: true }; }
      return P(0, 2.4, D.gates.g1.z, 'star', 'Ice wall', 'The ice wall is melting...');
    }
    if (!open.has('g2')) return P(D.cannon.x, 2.6, D.cannon.z, 'cannon', 'Ribbon cannon', `Thaw the ribbon cannon with snowballs (${Math.min(100, Math.round(s.c || 0))}%)`);
    if (!open.has('g3')) {
      let best = null, bd = Infinity, lit = 0;
      (D.boilers || []).forEach((b, i) => { if (s.b & (1 << i)) { lit++; return; } const [x, , z] = dw(D, b.x, 0, b.z), d = Math.hypot(x - m.x, z - m.z); if (d < bd) { bd = d; best = b; } });
      if (best) return P(best.x, best.h + 1.0, best.z, 'lantern', 'Boiler', `Light the three boilers (${lit}/3)`);
    }
    return P(0, 2.6, D.arena.cz - D.arena.rz + 3, 'snowflake', 'The Clockwork Hall', 'Into the Clockwork Hall... someone is waiting');
  }

  // Thunderpaw's Hollow: the gorge (imps, then Bjorn's log bridge), the goats' slope, the springboards up the shaft,
  // the icy ledge, the Steamspring, and Thunderpaw himself
  inHollow(D, s, open, at, P) {
    const g = this.g, m = this.g.me.m, ay = roomY(roomOf(D, D.arena.room));
    if (s.bs) {
      const T = g.players.get(s.bs);
      if (s.ph === 3) {
        const need = BOSS.thunderpaw.plugHits;
        let best = null, bd = Infinity, n = 0;
        D.plugs.forEach((pl, i) => { if (((s.pl || [])[i] | 0) >= need) { n++; return; } const [x, , z] = dw(D, pl.x, 0, pl.z), d = Math.hypot(x - m.x, z - m.z); if (d < bd) { bd = d; best = pl; } });
        if (best) return P(best.x, ay + 2.0, best.z, 'snowflake', 'Ice plug', `He's worn out! Hit the glowing ice plugs with packed snowballs (${n}/${D.plugs.length})`);
      }
      if (T) { this.line = s.ph === 2 ? 'Jump his snow waves, grab the snowball heaps and hit Thunderpaw!' : 'Dodge his boulders, grab the snowball heaps, and hit Thunderpaw!'; return { ref: T, dy: 7.4, icon: 'snowflake', label: 'Thunderpaw', delve: true }; }
    }
    const room = at.room.id, ly = at.ly, lz = at.lz;
    if (!open.has('g1')) {
      const imps = [];
      for (const p of g.players.values()) {
        if (!p.info.imp || p.info.boss || p.frozen || p.y < POCKET_MIN_Y) continue;
        const a = delveAt(p.x, p.y, p.z);
        if (a && a.D === D && a.room.id === 'gorge') imps.push(p);
      }
      if (imps.length) { let best = imps[0]; for (const p of imps) if (Math.hypot(p.x - m.x, p.z - m.z) < Math.hypot(best.x - m.x, best.z - m.z)) best = p; this.line = `Freeze the Frost Imps across the gap (${imps.length} left)`; return { ref: best, dy: 1.9, icon: 'ball', label: 'Frost Imp', delve: true }; }
      return P(D.gates.g1.tree[0], 2.6, D.gates.g1.tree[1], 'star', 'Big Bjorn', 'Into the gorge: Big Bjorn needs a hand');
    }
    if (room === 'mouth' || (room === 'gorge' && lz < D.gates.g1.z + 0.6)) {
      if (ly < -1) return P(6.3, 1.4, 21.4, 'star', 'The ramp', 'Climb back out of the pit up the ramp');
      return P(-2.5, 2.8, D.gates.g1.z + 1.5, 'star', 'Log bridge', "Cross Bjorn's log bridge");
    }
    if (room === 'gorge' || (room === 'slopes' && lz < 57)) return P(0, 9.6, 59.5, 'star', 'Top of the slope', 'Climb the slope. Snowball the Cliff Kickers to shoo them!');
    if (room === 'slopes' || room === 'shaft') {
      if (ly < 10.8) return P(D.pads[0].x, 9.6, D.pads[0].z, 'star', 'Springboard', 'Bounce up the springboards');
      if (ly < 14.8) return P(D.pads[1].x, 13.6, D.pads[1].z, 'star', 'Springboard', 'Bounce up the springboards');
      if (lz < 77.6) return P(-5.6, 17.6, 78.6, 'star', 'Icy ledge', 'Careful along the icy ledge!');
      return P(0, 17.6, 82.6, 'star', 'The Steamspring', 'On into the Steamspring');
    }
    return P(D.pool.x, ay + 3, D.pool.z - D.pool.r - 1, 'snowflake', 'The Steamspring', 'The frozen Steamspring... something very big lives here');
  }

  // The Lighthouse Climb: the bells in the cellar (one you can hit, two only the seals can), up the spiral past the
  // barrels, the stove in the den, up the last steps, and Gullible
  inTower(D, s, open, at, P) {
    const g = this.g, m = g.me.m, room = at.room.id, [ox, oy, oz] = D.origin;
    if (s.bs) {
      const G = g.players.get(s.bs);
      if (s.ph === 3) return P(D.lamp.x, 15.4 + 4.6, D.lamp.z, 'lantern', 'The lamp', `Get the lamp behind you, then dodge: let him crack the ice (${s.lh || 0}/${BOSS.gull.bonks})`);
      if (G) { this.line = 'Step out of his way when he dives. Pelt him while his beak is stuck!'; return { ref: G, dy: 3.7, icon: 'snowflake', label: 'Gullible', delve: true }; }
    }
    if (!open.has('g1')) {
      const n = D.bells.filter((_, i) => (s.bl || 0) & (1 << i)).length, on = (i) => (s.bl || 0) & (1 << i), line = (t) => `Ring the three ship's bells (${n}/3). ${t}`;
      if (!on(0)) return P(D.bells[0].x, D.bells[0].y + 0.9, D.bells[0].z, 'ball', 'A bell', line('Hit the one over the door!'));
      const k = !on(1) ? 0 : 1; // (which seal to throw at)
      return P(D.seals[k].x, 2.6, D.seals[k].z, 'ball', 'Bop Seal', line('Throw a snowball at a Bop Seal!'));
    }
    if (room === 'cellar') return P(0, 2.6, 28.6, 'star', 'The stairs', 'On up the spiral stairs');
    if (room === 'stair' && !open.has('g2')) {
      const imps = [...g.players.values()].filter((p) => p.info.imp && !p.info.boss && !p.frozen && p.y - oy > 9 && p.z - oz < 46 && p.z - oz > 27 && Math.abs(p.x - ox) < 9);
      if (at.ly > 8.6 && imps.length) { const best = imps.reduce((a, b) => (Math.hypot(b.x - m.x, b.z - m.z) < Math.hypot(a.x - m.x, a.z - m.z) ? b : a)); this.line = `Freeze the imps at the top (${imps.length} left)`; return { ref: best, dy: 1.9, icon: 'ball', label: best.info.name || 'Frost Imp', delve: true }; }
      // a few steps further up the spiral than you are (the way up is the barrels' way down)
      const path = [...D.barrels.path].reverse(); let bd = Infinity, bs = 0;
      for (let d = 0; d < 80; d += 1) { const q = alongPath(path, d); if (!q) break; const e = Math.hypot(q[0] - at.lx, (q[1] - at.ly) * 2.5, q[2] - at.lz); if (e < bd) { bd = e; bs = d; } }
      const q = alongPath(path, Math.max(8, bs + 6)) || path[path.length - 1];
      return P(q[0], q[1] + 1.8, q[2], 'star', 'Up the stairs', 'Climb the spiral. Jump the barrels, or burst them with a snowball!');
    }
    if (room === 'stair') return P(0, 12.8, 44.6, 'star', "The keeper's den", "Into the keeper's den");
    if (!open.has('g3')) { const b = D.boilers[0]; return P(b.x, b.y + b.h + 0.9, b.z, 'lantern', 'The stove', 'Light the stove to melt the ice'); }
    if (room === 'den' || room === 'steps') return P(0, 18.0, 65.6, 'star', 'The lamp gallery', 'Up the last steps. What IS that flapping?');
    return P(D.lamp.x, 20.4, D.lamp.z, 'lantern', 'The lamp', 'The lamp, frozen solid. And something is guarding it...');
  }

  // The Frost Palace: the imps on the steps, the mirrors (the one the light's waiting on), the dance floor, the golden
  // frame, the giant's hands and then the middle of him, the letter, and the sleigh home
  inPalace(D, s, open, at, P) {
    const g = this.g, m = g.me.m, Y = PALACE_Y, room = at.room.id, V = g.delve.v.palace && g.delve.v.palace.palace, col = g.profile.data.collected || [];
    if (s.w) {
      if (!s.gv) { const has = [1, 2, 3, 4].every((k) => col.includes('scrap_' + k)); return P(D.heap.x, Y + 2.7, D.heap.z, 'letter', 'Jack Frost', has ? 'Give Jack Frost his invitation' : 'Jack\'s sitting in a heap of snow. Go and see him'); }
      return P(D.lift[0], Y + 2.8, D.lift[1], 'sleigh', "Santa's sleigh", 'Everybody into the sleigh! Fly home to the party');
    }
    if (s.bs) {
      if (s.ph === 3) return P(GIANT.heart[0], GIANT.heart[1] + 2, GIANT.heart[2], 'star', 'The middle!', 'Smash the crystal in the middle! Hide behind a pillar when he takes a deep breath');
      const H = V && V.G.hands.find((h) => h.mode === 'stuck'); if (H) return P(H.p[0], Y + 2.9, H.p[2], 'star', 'Now!', 'Its hand is stuck! Snowball the glowing crystal on it');
      if (room !== 'throne' || at.lz < 118.4) return P(0, Y + 2.6, 121.5, 'snowflake', 'Closer!', 'Step up to the giant! It can\'t reach you back there, so its hands won\'t get stuck');
      this.line = 'Dodge the giant\'s hands. When one gets stuck, hit the glowing crystal!'; return null;
    }
    if (!open.has('g1')) {
      const imps = [...g.players.values()].filter((p) => { if (!p.info.imp || p.info.boss || p.frozen || p.y < POCKET_MIN_Y) return false; const a = delveAt(p.x, p.y, p.z); return !!a && a.D === D && a.room.id === 'steps'; });
      if (imps.length) { const best = imps.reduce((a, b) => (Math.hypot(b.x - m.x, b.z - m.z) < Math.hypot(a.x - m.x, a.z - m.z) ? b : a)); this.line = `Freeze the doormen on the palace steps (${imps.length} left)`; return { ref: best, dy: 1.9, icon: 'ball', label: best.info.name || 'Frost Imp', delve: true }; }
      return P(0, Y + 3, 25, 'star', 'The great doors', 'Up the steps to the great doors');
    }
    if (room === 'steps') return P(0, Y + 3, 26.6, 'star', 'The great doors', 'The doors are open! In you go');
    if (!open.has('g2')) {
      const T = traceLight(s.mi | 0), i = T.used.find((k) => ((s.mi >> k) & 1) !== D.mirrors[k].ok), q = i === undefined ? D.crystals.find((_, k) => !T.lit.includes(k)) : D.mirrors[i];
      return P(q.x, Y + 3.1, q.z, 'ball', i === undefined ? 'A dark crystal' : 'This mirror', `Shine the star lamp through both crystals (${T.lit.length}/2). Snowballs turn the mirrors!`);
    }
    if (room === 'mirrors') return P(0, Y + 3, 54.6, 'star', 'The ballroom', 'The ice has melted! On into the ballroom');
    if (!open.has('g3')) { const b = D.boilers[0]; return P(b.x, Y + b.h + 1.1, b.z, 'star', 'Music box', 'Slip between the dancers and wind the music box'); }
    if (room === 'waltz') return P(0, Y + 3, 84.6, 'star', 'The next room', 'The dance floor\'s clear. On you go');
    if (!open.has('g4')) { const f = D.looks[2]; return P(f.x, Y + 3.2, f.z + 1, 'look', 'The golden frame', 'Somebody\'s been expecting guests. Have a look around'); }
    return P(0, Y + 3.2, room === 'table' ? 106.6 : 114, 'snowflake', 'The throne room', 'Into the throne room. The show\'s about to start...');
  }

  // ---------------------------------------------------------------- your map marker
  pin() { const p = this.g.profile.data.pin; return p && typeof p.x === 'number' && this.g.mode && this.g.mode.id === 'freeRoam' ? p : null; }
  setPin(x, z) { this.g.profile.data.pin = { x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10 }; this.g.profile.save(); }
  clearPin() { delete this.g.profile.data.pin; this.g.profile.save(); }

  // the markers to draw this frame
  goals() {
    const g = this.g, out = [], m = g.me && g.me.m;
    if (!m) return out;
    const pin = this.pin();
    if (pin && m.y < POCKET_MIN_Y) out.push({ x: pin.x, y: g.world.T.heightAt(pin.x, pin.z) + 2.2, z: pin.z, icon: 'pin', label: 'Your marker', pin: true });
    if (this.obj) out.push(this.obj);
    return out;
  }
  // which quest the helper follows (from the quest list), or null for "the nearest"
  track(qid) { const d = this.g.profile.data; if (qid && QUESTS[qid]) d.track = qid; else delete d.track; this.g.profile.save(); this.t = 0; }
}
