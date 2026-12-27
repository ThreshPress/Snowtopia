// Local player profile + settings (stored in this browser only; no account, no personal data).
import { CAM_DIST } from './game/CameraRig.js';
import { STARTER, COSMETICS, CONSUMABLES, LAUNCHERS, levelForXp } from '../../shared/content/items.js';
import { PLAYABLE, CHARACTERS } from '../../shared/content/characters.js';
import { randomName, cleanName } from '../../shared/names.js';
import { ACHIEVEMENTS, masteryLevel, MASTERY_REWARDS, STARS } from '../../shared/content/progression.js';
import { PACK_LOOKS, PACK_PETS } from '../../shared/content/pack.js';
import { isTouchDevice } from './engine/governor.js';

const FREE = PLAYABLE.filter((c) => !CHARACTERS[c].unlock); // (everybody you can start as)

const KEY = 'snowtopia.profile.v1';
const isTouch = isTouchDevice(); // phones and tablets, iPads with a keyboard too

export const DEFAULT_SETTINGS = {
  quality: 'auto', botLevel: 'auto', sensitivity: 1, invertY: false, aimAssist: isTouch, autoCamera: isTouch, autoThrow: false, leftHanded: false, easySwipes: false, buttonScale: 1,
  reducedMotion: typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches, colorblind: false,
  volMaster: 0.8, volMusic: 0.5, volSfx: 0.9, muted: false, showFps: false, firstPerson: false, pointerLock: true,
  batterySaver: isTouch, // at most 60 frames a second (fast phone screens would otherwise draw 90 or 120)
  camDist: CAM_DIST.normal, // metres behind you in third person (Settings → Camera distance, or pinch in game)
  counts: true, // anonymous totals and problem notes (net/counts.js; the switch is in the grown-ups' corner)
  guide: true, // the gold quest marker showing where to go next (v0.23)
};

export class Profile {
  constructor() {
    let d = null;
    try { d = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { d = null; }
    this.data = Object.assign(this.defaults(), d || {});
    this.data.settings = Object.assign({}, DEFAULT_SETTINGS, this.data.settings || {});
    this.data.stats = Object.assign({ games: 0, wins: 0, throws: 0 }, this.data.stats || {});
    for (const k of ['life', 'ach', 'mastery', 'stars']) if (!this.data[k] || typeof this.data[k] !== 'object') this.data[k] = {};
    if (!this.data.cos.trail) this.data.cos.trail = null;
    // launchers whose big "you found it!" card you've already seen (v0.19): after that, finding one again only
    // shows a small chip. Starts as the launchers you own.
    if (!Array.isArray(this.data.seenL)) this.data.seenL = [...(this.data.launchers || [])];
    // launchers that no longer exist (or are never held) drop out of old saves
    this.data.launchers = (this.data.launchers || []).filter((w) => LAUNCHERS[w] && !LAUNCHERS[w].hidden);
    if (!PLAYABLE.includes(this.data.char) || (CHARACTERS[this.data.char].unlock && !(this.data.collected || []).includes(CHARACTERS[this.data.char].unlock))) this.data.char = 'jingle';
    this.unpack(); this.levelGifts(); // (things added to the levels you've already passed)
    this.isNew = !d;
    // a new player starts as a random character (change it any time from the title screen)
    // (test pages always start as Jingle, or `&char=<id>`: how high and fast you go depends on who you are)
    if (this.isNew) {
      const q = new URLSearchParams(typeof location === 'undefined' ? '' : location.search), c = q.get('char');
      this.data.char = q.has('test') ? (PLAYABLE.includes(c) ? c : 'jingle') : FREE[Math.floor(Math.random() * FREE.length)]; this.save();
    }
  }
  defaults() {
    return {
      v: 1, name: randomName(), char: 'jingle', cos: { palette: 0, hat: 'hat_default', scarf: 'scarf_red' }, xp: 0, coins: 0,
      launchers: [...STARTER.launchers], consumables: { ...STARTER.consumables }, cosmetics: [...STARTER.cosmetics], pets: [], pet: null,
      collected: [], quests: {}, discovered: [], weapon: 'snowball', tips: {}, seenL: [...STARTER.launchers],
      life: {}, ach: {}, mastery: {}, stars: {}, bounty: null, lastWinDay: 0, paid: 1, gifts: { n: 0, day: 0 }, pass: null,
    };
  }
  // The Family Pack (v0.46, shared/content/pack.js): `pass` is your family's code (the server says whether it's a real one);
  // `trial` is a preview's, gone when you leave. Its looks are never written into your collection: they come with the code.
  hasPack() { return !!(this.data.pass || this.trial); }
  owned() { return new Set([...this.data.cosmetics, ...(this.hasPack() ? PACK_LOOKS : [])]); }
  ownedPets() { return [...this.data.pets, ...(this.hasPack() ? PACK_PETS : [])]; }
  offered(list) { return this.hasPack() ? list : list.filter((c) => !c.pack); } // (without a pack, nothing in the Backpack mentions there is one)
  unpack() { if (this.hasPack()) return; const d = this.data, c = d.cos || {}; for (const k of Object.keys(c)) if (PACK_LOOKS.includes(c[k])) c[k] = k === 'hat' ? 'hat_default' : k === 'scarf' ? 'scarf_red' : null; if (PACK_PETS.includes(d.pet)) d.pet = null; }
  save() { try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch (e) { /* private mode: progress lasts this session */ } }
  level() { return levelForXp(this.data.xp).level; }
  // what your level has earned you to wear
  levelGifts() { const d = this.data, l = this.level(); for (const c of Object.values(COSMETICS)) if (c.level && c.level <= l && !c.price && !d.cosmetics.includes(c.id)) d.cosmetics.push(c.id); if (l >= 5 && !d.pets.includes('fox')) d.pets.push('fox'); }
  levelInfo() { return levelForXp(this.data.xp); }
  setName(n) { const c = cleanName(n); if (c) { this.data.name = c; this.save(); } return !!c; }
  addCollected(id) { if (!this.data.collected.includes(id)) { this.data.collected.push(id); this.save(); } }
  // Lifetime counters drive achievements. Returns the achievements this change unlocked.
  bump(stat, n = 1, best = false) {
    const L = this.data.life;
    L[stat] = best ? Math.max(L[stat] | 0, n) : (L[stat] | 0) + n;
    return this.checkAchievements();
  }
  checkAchievements() {
    const d = this.data, out = [];
    d.life.level = Math.max(d.life.level | 0, this.level());
    for (const a of ACHIEVEMENTS) {
      if (d.ach[a.id] || (d.life[a.stat] | 0) < a.goal) continue;
      d.ach[a.id] = Date.now(); out.push(a);
      if (a.reward.cos && !d.cosmetics.includes(a.reward.cos)) d.cosmetics.push(a.reward.cos);
      if (a.reward.xp) d.xp += a.reward.xp;
    }
    if (out.length) this.save();
    return out;
  }
  mastery(char = this.data.char) { return masteryLevel(this.data.mastery[char] | 0); }
  applyReward(r) {
    const d = this.data, before = this.level(), mBefore = this.mastery();
    if (r.xp) { d.xp += r.xp; d.mastery[d.char] = (d.mastery[d.char] | 0) + r.xp; }
    // launcher stars: the server says how many stars it reached
    if (r.star && r.launcher) { d.stars[r.launcher] = Math.min(STARS.max, r.star | 0); d.life.maxStars = Math.max(d.life.maxStars | 0, d.stars[r.launcher]); }
    if (r.launcher && LAUNCHERS[r.launcher] && ['legendary', 'mythic'].includes(LAUNCHERS[r.launcher].rarity) && !d.launchers.includes(r.launcher)) d.life.legendaries = (d.life.legendaries | 0) + 1;
    if (r.bounty) d.life.bounties = (d.life.bounties | 0) + 1;
    if (r.coins) d.coins = Math.max(0, d.coins + r.coins);
    if (r.launcher && LAUNCHERS[r.launcher] && !d.launchers.includes(r.launcher)) d.launchers.push(r.launcher);
    if (r.consumable && CONSUMABLES[r.consumable]) d.consumables[r.consumable] = Math.min(CONSUMABLES[r.consumable].max, (d.consumables[r.consumable] | 0) + (r.qty || 1));
    if (r.cosmetic && !d.cosmetics.includes(r.cosmetic)) d.cosmetics.push(r.cosmetic);
    if (r.pet && !d.pets.includes(r.pet)) { d.pets.push(r.pet); if (!d.pet) d.pet = r.pet; }
    const after = this.level();
    if (after > before) this.levelGifts();
    // character mastery rewards
    const mAfter = this.mastery();
    r.masteryUp = null;
    if (mAfter > mBefore) {
      r.masteryUp = mAfter;
      for (let l = mBefore + 1; l <= mAfter; l++) {
        const k = MASTERY_REWARDS[l], id = k === 'pal' ? 'pal_' + d.char : k === 'pro' ? 'title_pro_' + d.char : k === 'legend' ? 'title_legend_' + d.char : null;
        if (id && COSMETICS[id] && !d.cosmetics.includes(id)) d.cosmetics.push(id);
      }
    }
    r.achieved = this.checkAchievements(); this.levelGifts();
    this.save();
  }
  syncInventory(inv) { if (!inv) return; this.data.consumables = { ...inv.cons }; this.data.coins = inv.coins; this.save(); }
  hello() {
    const d = this.data;
    return { name: d.name, char: d.char, cos: d.cos, pet: d.pet, level: this.level(), launchers: d.launchers, consumables: d.consumables, coins: d.coins, collected: d.collected, quests: d.quests, cosmetics: d.cosmetics, weapon: d.weapon, stars: d.stars, bounty: d.bounty, games: d.stats.games | 0, xp: d.xp, paid: d.paid, gifts: d.gifts, pass: d.pass || undefined, pack: this.hasPack() };
  }
}

export class Settings {
  constructor(profile) { this.p = profile; this.listeners = []; }
  get(k) { return this.p.data.settings[k]; }
  set(k, v) { this.p.data.settings[k] = v; this.p.save(); for (const f of this.listeners) f(k, v); }
  on(f) { this.listeners.push(f); }
}
