// What's always just ahead of you (v0.42): something at every level, Santa's twelve gifts, and treasure chains.
// Pure data and small sums, shared by the Room (which pays out: shared/sim/Road.js) and the client (which shows it).
// Rules we keep: nothing here is bought, nothing's a gamble (every reward is on show beforehand), and nothing is ever
// lost by not playing. No streaks to break: a gift waits until you're back, be it tomorrow or next winter.
import { COSMETICS, levelForXp } from './items.js';

export const ROAD_MAX = 50;
// coins at every level, more at every fifth
export const levelCoins = (l) => (l % 5 ? 20 + l * 4 : 60 + l * 8);
// what a level brings: { coins, cos: [cosmetics], pet }
export function roadFor(l) { return { coins: levelCoins(l), cos: Object.values(COSMETICS).filter((c) => c.level === l && !c.price), pet: l === 5 ? 'Ember the Snow Fox' : null }; }
export const roadNames = (l) => { const r = roadFor(l); return [...r.cos.map((c) => c.name), ...(r.pet ? [r.pet] : [])]; };
// the next level after this one that brings something to wear (or a friend): { level, name } or null
export function nextOnRoad(level) { for (let l = level + 1; l <= ROAD_MAX; l++) { const n = roadNames(l); if (n.length) return { level: l, name: n[0] }; } return null; }
export const levelOf = (xp) => Math.min(ROAD_MAX, levelForXp(xp).level);

// Santa's twelve gifts: one for each day you play, in this order, whenever that is
export const GIFTS = [
  { coins: 40, consumable: 'cocoa', qty: 1 }, { consumable: 'candy', qty: 2, coins: 10 }, { coins: 60 }, { cosmetic: 'trail_gift' },
  { coins: 50, consumable: 'mallow', qty: 1 }, { consumable: 'cocoa', qty: 3, coins: 20 }, { coins: 90 }, { cosmetic: 'scarf_gift' },
  { coins: 70, consumable: 'mallow', qty: 2 }, { consumable: 'candy', qty: 3, coins: 40 }, { coins: 130 }, { cosmetic: 'title_gift', coins: 250 },
];
const CONS = { cocoa: 'hot cocoa', candy: 'candy canes', mallow: 'marshmallows' };
export const giftText = (g) => [g.cosmetic && COSMETICS[g.cosmetic].name, g.consumable && (g.qty > 1 ? g.qty + ' × ' : '') + CONS[g.consumable], g.coins && g.coins + ' coins'].filter(Boolean).join(' + ');
export const sanitizeGifts = (g) => ({ n: Math.max(0, Math.min(GIFTS.length, (g && g.n) | 0)), day: Math.max(0, (g && g.day) | 0) });

// Treasure chains: good things close together (a chest, an imp, a present, a rescue) are each worth a bit more XP
export const CHAIN = { gap: 15, per: 0.1, max: 5, cap: 50, from: 5, upTo: 250 };
export const chainBonus = (n, xp) => Math.min(CHAIN.cap, Math.round(xp * CHAIN.per * Math.min(CHAIN.max, n - 1)));
