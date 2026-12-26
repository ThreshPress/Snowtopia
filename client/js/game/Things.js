// Everything lying about in the world that you can do something with (v0.36): treasure chests and hideout boxes (they
// open by themselves when you walk right up to them, like presents always have), a word about the ones that are empty
// just now, the quest board, and the piles of presents by the Great Tree. People, doors, rides and delves add their
// own prompts (Game.updateInteract, DelveView, HerdView, ExploreView).
import { CHEST } from '../../../shared/constants.js';
import { QUESTS } from '../../../shared/content/quests.js';

const NAMES = { crystal: 'crystal chest', gold: 'golden chest', stash: 'treasure box' };
const RATTLE = ['Something rattles inside!', 'It goes boing. Definitely a boing.', 'Soft and squishy. Socks. It\'s always socks.', 'This one smells of gingerbread.', 'It jingled first. You barely touched it!', 'Heavy! Either a big book or a small moose.', 'The label says "Do not shake". Oops.'];
const wait = (s) => (s > 90 ? Math.round(s / 60) + ' minutes' : s > 45 ? 'a minute' : 'a moment');

export class Things {
  constructor(game) { this.g = game; this.full = new Map(); this.opened = new Map(); this.shaken = -9; this.shakes = 0; }
  // (each chest's next filling-up, on this device's clock; seconds from the Room)
  welcome(m) { this.full.clear(); this.opened.clear(); for (const [id, s] of Object.entries(m.refill || {})) this.full.set(id, this.g.now + s); this.g.world_view.showChests(this.g.mode.loot === 'world'); }
  on(m) { if (m.open) { this.full.set(m.id, this.g.now + (m.left || CHEST.refill)); this.opened.set(m.id, this.g.now); } else this.full.delete(m.id); }
  prompts(opts, m) {
    const g = this.g; if (g.mode.loot === 'world') this.chests(opts, m); if (g.mode.id !== 'freeRoam' || m.y > 900) return;
    for (const p of (this.fixed ||= g.L.props.filter((q) => q.type === 'presentPile' || q.id === 'questboard'))) {
      const d = Math.hypot(m.x - p.x, m.z - p.z); if (d > 2.7 || Math.abs(m.y - p.y) > 2) continue;
      if (p.id === 'questboard') opts.push({ d, x: p.x, z: p.z, label: 'Read the quest board', icon: 'star', act: () => g.ui.questSheet(g) });
      else if (this.wanted()) opts.push({ d: d + 0.6, note: 1, label: 'These are just for show. ' + (g.guide.on() ? 'Follow the gold marker to a real one!' : 'Look for one out in the snow!'), icon: 'gift' }); // (v0.44.1)
      else if (g.now - this.shaken > 1.6) opts.push({ d: d + 0.6, x: p.x, z: p.z, label: 'Shake a present', icon: 'gift', act: () => this.shake(p) });
    }
  }
  // is somebody waiting for you to open a present? (the very first quest: the piles by the tree don't count, so don't tempt anybody)
  wanted() { return Object.entries(this.g.quests || {}).some(([id, st]) => !st.done && QUESTS[id] && (QUESTS[id].steps[st.step] || {}).type === 'openPresent'); }
  chests(opts, m) {
    const g = this.g;
    for (const c of g.L.chests) {
      const d = Math.hypot(m.x - c.x, m.z - c.z); if (d > 3.05) continue;
      const stash = c.tier === 'stash', dy = Math.abs(m.y - c.y); if (dy > (stash ? c.low || 1.3 : 3)) continue;
      const open = () => g.tryOpen(c.id);
      if (g.world_view.chests.get(c.id).open) {
        const left = (this.full.get(c.id) || 0) - g.now; if (d < 2.4 && g.now - (this.opened.get(c.id) ?? -99) > 4) opts.push({ d: 9, note: 1, label: 'Empty! It fills up again in ' + wait(left), icon: 'chest', act: () => g.audio.play('nope', { vol: 0.5 }) });
        continue;
      }
      // right up close it pops open by itself (a hideout box as soon as you're up there with it)
      if (d < (stash ? 2.9 : CHEST.auto) && (stash || dy < 1.8)) open();
      opts.push({ d: d * 0.7, x: c.x, z: c.z, label: 'Open ' + (NAMES[c.tier] || 'chest'), icon: 'chest', act: open });
    }
  }
  // a pile of presents that isn't for opening (not yet, anyway)
  shake(p) {
    const g = this.g, D = new Date(), xmas = D.getMonth() === 11 && D.getDate() === 25; this.shaken = g.now; this.shakes++;
    g.audio.play('jingle', { pos: [p.x, p.y + 0.6, p.z], vol: 0.8 }); g.audio.play('unwrap', { pos: [p.x, p.y + 0.6, p.z], vol: 0.35, pitch: 0.7 }); g.effects.sparkle(p.x, p.y + 0.9, p.z, [1, 0.88, 0.5], 14, 1.1);
    g.ui.toast(xmas ? 'Merry Christmas! These ones are for the elves.' : this.shakes % 5 === 0 ? 'No peeking till Christmas!' : RATTLE[(Math.random() * RATTLE.length) | 0], 'tip');
  }
}
