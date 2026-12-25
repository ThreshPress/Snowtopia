// The Room's side of what's just ahead of you (v0.42, shared/content/road.js): it pays out for levels, hands over
// Santa's twelve gifts, and keeps treasure chains going.
import { COSMETICS } from '../content/items.js';
import { ACH, dayKey } from '../content/progression.js';
import { GIFTS, levelOf, levelCoins, sanitizeGifts, CHAIN, chainBonus } from '../content/road.js';

export class Road {
  constructor(room) { this.room = room; }
  // hello: xp (all of it), paid (the last level that's been paid for), gifts { n, day }
  join(p, hello) {
    if (this.room.mode.loot !== 'world' || typeof hello.xp !== 'number' || !(hello.xp >= 0)) return;
    p.road = { xp: Math.min(9e6, hello.xp | 0), paid: Math.max(1, Math.min(50, (hello.paid | 0) || 1)), ach: new Set(), gifts: sanitizeGifts(hello.gifts) };
    this.pay(p);
    // (a few seconds in, once you've found your feet)
    if (this.room.mode.id === 'freeRoam') this.room.later(7, () => { if (this.room.players.get(p.id) === p) this.gift(p); });
  }
  gift(p) {
    const g = p.road && p.road.gifts, day = dayKey(); if (!g || g.n >= GIFTS.length || day <= g.day) return;
    g.n++; g.day = day; this.room.send(p.id, { t: 'gift', n: g.n, day }); this.room.reward(p, { ...GIFTS[g.n - 1], quiet: 1 }, '');
  }
  xp(p, n) { if (p.road && n > 0) { p.road.xp += n; this.pay(p); } }
  // an achievement's XP is added on the player's own device: it counts here too, once
  achieved(p, id) { const a = typeof id === 'string' && ACH[id], q = p.road; if (a && q && !q.ach.has(id)) { q.ach.add(id); this.xp(p, a.reward.xp | 0); } }
  pay(p) {
    const q = p.road, to = levelOf(q.xp); if (to <= q.paid) return; const from = q.paid + 1; let coins = 0;
    for (let l = from; l <= to; l++) { coins += levelCoins(l); for (const c of Object.values(COSMETICS)) if (c.level === l && !c.price) p.cosOwned.add(c.id); }
    q.paid = to; this.room.send(p.id, { t: 'road', n: to });
    // (one level at a time, the card that says so says this too; several at once is somebody back from before there were any)
    this.room.reward(p, to > from ? { coins } : { coins, quiet: 1 }, to > from ? `Rewards for levels ${from} to ${to}` : 'Level ' + to);
  }
  // how long this chain is now, and the extra XP that brings
  chain(p, r, why) {
    if (this.room.mode.loot !== 'world' || !why || r.quiet || !(r.xp >= CHAIN.from && r.xp <= CHAIN.upTo)) return null;
    const t = this.room.time; p.chainN = t - (p.chainT ?? -99) < CHAIN.gap ? p.chainN + 1 : 1; p.chainT = t;
    return p.chainN > 1 ? { n: p.chainN, xp: chainBonus(p.chainN, r.xp) } : null;
  }
}
