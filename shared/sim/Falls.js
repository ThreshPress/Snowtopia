// Aurora Falls and Skyglass (v0.49), the Room's side: the ice chimes behind the falls (they sing, you answer), the four
// great icicles over Skyglass (a snowball brings one down, and it stands there to be climbed), and the eight glass fish.
// Where everything is: shared/world/aurora.js.
//   out: au  { k: 'sing' | 'ring' | 'wrong' | 'open' | 'drop' | 'grow' }
import { CHIMES, TUNES, SINGER, CHIME, ICICLES, ICICLE, BROW, TOP_Y, FLOOR_Y, SEEN, SUNG, FISH_IDS, FISH_REWARD, FISH_MILESTONES, fishCount, behindFalls, onTopland } from '../world/aurora.js';
import { circle } from '../world/colliders.js';
import { segPointDist } from './Explore.js';

const r2 = (v) => Math.round(v * 100) / 100;
export const PLAYED = 'au_hockey'; // (kept with your other finds: you've finished a game of hockey)
export const icicleCol = (i) => { const q = ICICLES[i]; return circle(q.x, q.z, q.r * 0.96, TOP_Y - 1, q.y, { icicle: i + 1 }); };

export class Falls {
  constructor(room) { this.room = room; this.on = room.mode.id === 'freeRoam'; this.t = 0; this.song = { k: 'idle', r: 0, i: 0, at: 0, bad: 0 }; this.ice = ICICLES.map(() => ({ down: 0, col: null })); }
  pub() { return this.on ? { ic: this.ice.map((q) => (q.down ? 1 : 0)) } : null; }
  tell(m) { this.room.broadcast({ t: 'au', ...m }); }
  tick(dt) {
    if (!this.on) return; const R = this.room, S = this.song;
    // (it sings again by itself: the next bit when you've got one right, the same bit when you haven't)
    if (S.k === 'soon' && R.time >= S.at) this.sing(); else if (S.k === 'listen' && R.time > S.at + CHIME.wait) Object.assign(S, { k: 'idle', r: 0, i: 0, bad: 0 });
    for (const q of this.ice) if (q.down && !q.col && R.time > q.down + ICICLE.fall) { q.col = icicleCol(this.ice.indexOf(q)); R.world.insert(q.col); }
    this.t += dt; if (this.t < 0.4) return; this.t = 0; const people = [...R.players.values()].filter((p) => !p.bot && p.connected && p.m && !p.race);
    for (const p of people) if (p.m.y > TOP_Y - 0.6 && p.m.y < 40 && p.m.x > 118 && onTopland(p.m.x, p.m.z) && !p.collected.has(SEEN)) { p.collected.add(SEEN); R.send(p.id, { t: 'col', id: SEEN }); R.questEvent(p, 'skyglass', {}); }
    this.ice.forEach((q, i) => { if (q.col && R.time > q.down + ICICLE.back && !people.some((p) => Math.hypot(p.m.x - ICICLES[i].x, p.m.z - ICICLES[i].z) < ICICLE.near && p.m.y > TOP_Y - 2)) { R.world.remove(q.col); q.col = null; q.down = 0; this.tell({ k: 'grow', i }); } });
  }
  message(p, m) {
    if (!this.on || p.frozen || p.race || p.hk || typeof m.a !== 'string') return; const h = p.m;
    if (m.a === 'sing') { if (Math.hypot(h.x - SINGER.x, h.z - SINGER.z) < 3.4 && Math.abs(h.y - FLOOR_Y) < 3 && this.song.k !== 'sing' && this.song.k !== 'soon') this.sing(); }
    else if (m.a === 'ring') { const c = CHIMES[m.i | 0]; if (c && Math.hypot(h.x - c.x, h.z - c.z) < 3 && Math.abs(h.y - FLOOR_Y) < 3 && this.room.time - (p.rangT || -9) > 0.18) { p.rangT = this.room.time; this.ring(c.i, p); } }
  }
  sing() { const S = this.song, R = this.room, n = TUNES[S.r].length; S.k = 'listen'; S.i = 0; S.at = R.time + CHIME.sent + n * CHIME.gap; S.from = S.at; this.tell({ k: 'sing', r: S.r, t0: r2(R.time + CHIME.sent), slow: S.bad > 1 ? 1 : 0 }); }
  ring(i, p) {
    const S = this.song, R = this.room; let ok = 0;
    if (S.k === 'listen' && R.time > S.from - 0.35) {
      const T = TUNES[S.r];
      if (T[S.i] === i) { ok = 1; S.i++; S.at = R.time; if (S.i === T.length) { ok = 2; S.bad = 0; if (S.r === TUNES.length - 1) { ok = 3; Object.assign(S, { k: 'idle', r: 0, i: 0 }); } else { S.r++; S.i = 0; S.k = 'soon'; S.at = R.time + 1.5; } } }
      else { ok = -1; S.bad++; S.i = 0; S.k = 'soon'; S.at = R.time + 1.7; }
    }
    this.tell({ k: 'ring', i, ok, id: p ? p.id : 0 }); if (ok === 3) R.later(0.7, () => this.solved());
  }
  solved() {
    const R = this.room; this.tell({ k: 'open' });
    for (const p of R.players.values()) { if (p.bot || !p.connected || !behindFalls(p.m.x, p.m.y, p.m.z)) continue; const first = !p.collected.has(SUNG); if (first) { p.collected.add(SUNG); R.send(p.id, { t: 'col', id: SUNG }); } R.reward(p, first ? { xp: 180, coins: 35 } : { xp: 20, coins: 3 }, 'You played the falls their tune!'); R.questEvent(p, 'chimes', {}); }
  }
  ballHit(b, sx, sy, sz, ex, ey, ez) {
    if (!this.on || ex < 118) return false; const R = this.room, along = (x, z, y0, y1, r) => { const n = Math.max(1, Math.ceil((y1 - y0) / 0.5)); for (let i = 0; i <= n; i++) if (segPointDist(sx, sy, sz, ex, ey, ez, x, y0 + (y1 - y0) * i / n, z) < r + b.r) return true; return false; }, pop = () => { R.broadcast({ t: 'rh', b: b.key, i: -1, x: r2(ex), y: r2(ey), z: r2(ez) }); return true; };
    if (behindFalls(ex, ey, ez)) { for (const c of CHIMES) if (along(c.x, c.z, c.top - c.len, c.top, c.r + 0.16)) { this.ring(c.i, R.players.get(b.owner)); return pop(); } return false; }
    if (ey > TOP_Y) for (const [i, q] of ICICLES.entries()) { if (this.ice[i].down || !along(q.x, q.z, BROW.y0 - (q.y - TOP_Y), BROW.y0, q.r * 0.8)) continue; this.ice[i].down = R.time; this.tell({ k: 'drop', i }); return pop(); }
    return false;
  }
  fish(p, c) {
    const R = this.room; if (!this.on || p.collected.has(c.id) || !FISH_IDS.includes(c.id)) return; p.collected.add(c.id); R.send(p.id, { t: 'col', id: c.id }); const n = fishCount((k) => p.collected.has(k)), M = FISH_MILESTONES[n];
    R.reward(p, { xp: FISH_REWARD.xp, coins: FISH_REWARD.coins * R.explore.coinMult() }, 'Glass fish ' + n + '/' + FISH_IDS.length); if (M) R.reward(p, { cosmetic: M.cosmetic, xp: M.xp }, M.why);
  }
}
