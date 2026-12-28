// The little quest chip beside the warmth bar on phones and tablets (v0.45): a picture and how far along you are, "Imps 3/6".
// It hops when the number goes up and turns green when a step's done. Tap it for the whole quest. Computers have the quest box.
import { icon } from './icons.js';
import { press } from './press.js';
import { QUESTS } from '../../../shared/content/quests.js';

// by the kind of step: [picture, a word or two]. A step's own `short` wins
const KIND = {
  hitTarget: ['ball', 'Snowmen'], openPresent: ['gift', 'Find a present'], deliver: ['cocoa', 'Cocoa'], rescue: ['bell', 'Calves'], freezeImp: ['snowflake', 'Imps'], home: ['hammer', 'Your cabin'], lightTree: ['star', 'Light the tree'],
  sky: ['gift', 'Sky presents'], build: ['snowman', 'Build a snowman'], delve: ['compass', ''], pack: ['ball', 'Igloo'], race: ['flag', 'The race'], deer: ['sleigh', 'Reindeer'], fly: ['star', 'Fly with Pip'], lost: ['compass', 'Lost things'],
  ski: ['slope', 'One slope'], slopes: ['slope', 'Slopes'], medals: ['trophy', 'Medals'], peak: ['flag', ''], santarun: ['sleigh', 'Presents'],
  skyglass: ['flag', 'Skyglass'], chimes: ['star', 'The tune'], hockey: ['hockey', 'Play hockey'],
};
const MOB = { knight: ['shield', 'Knights'], mole: ['snowman', 'Moles'] }, FIND = { shard: ['star', 'Star shards'], snowflake: ['snowflake', 'Snowflakes'], scrap: ['letter', 'Paper scrap'] };

// what to show: { q, ic, label, n, of } or null. (A plain function of the game, so tests can go through every step of every quest)
export function chipOf(game) {
  if (!game.mode || game.mode.id !== 'freeRoam' || game.rails) return null;
  const G = game.guide, obj = G && G.obj;
  if (game.delve && game.delve.pocket) { // down in a delve: what's next, with the number out of the helper's line
    if (!G || !G.line) return null; const m = G.line.match(/\((\d+)\/(\d+)\)|\((\d+) left\)|\((\d+)%\)/), label = (obj && obj.label) || 'Keep going';
    return { q: 'delve:' + label, ic: (obj && obj.icon) || 'compass', label, n: m ? (m[1] !== undefined ? +m[1] : m[4] !== undefined ? m[4] + '%' : m[3] + ' left') : null, of: m && m[2] ? +m[2] : 0 };
  }
  const on = (id) => id && QUESTS[id] && game.quests && game.quests[id] && !game.quests[id].done, track = game.profile.data.track;
  const id = on(track) ? track : obj && on(obj.q) ? obj.q : Object.keys(game.quests || {}).find(on); if (!id) return null;
  const st = game.quests[id], s = QUESTS[id].steps[st.step]; if (!s) return null;
  let [ic, label] = (s.type === 'mob' ? MOB[s.kind] : s.type === 'collect' ? FIND[s.kind] : KIND[s.type]) || ['star', ''];
  if (s.type === 'talk') { const n = game.L.npcs.find((v) => v.id === s.npc); ic = 'talk'; label = n ? n.name : 'Talk'; }
  if (s.short) label = s.short; const many = s.type === 'deliver' ? s.npcs.length : s.count | 0;
  return { q: id + ':' + st.step, ic, label: label || QUESTS[id].name, n: many > 1 ? Math.min(many, s.type === 'deliver' ? (st.got || []).length : st.n | 0) : null, of: many > 1 ? many : 0 };
}

export class QuestChip {
  constructor(ui, game, after) {
    this.ui = ui; this.game = game; this.k = ''; this.last = null;
    const b = (this.el = document.createElement('button')); b.className = 'qchip hidden'; b.setAttribute('aria-label', 'Your quest'); b.innerHTML = '<i></i><span></span><b></b><u></u>'; after.after(b);
    press(b, () => ui.questSheet(game));
  }
  update() {
    const c = chipOf(this.game), e = this.el, k = c ? [c.q, c.label, c.n, c.of].join('|') : ''; if (k === this.k) return; this.k = k;
    document.body.classList.toggle('has-q', !!c); e.classList.toggle('hidden', !c); if (!c) { this.last = null; return; }
    e.children[0].innerHTML = icon(c.ic); e.children[1].textContent = c.label; e.children[2].textContent = c.of ? `${c.n}/${c.of}` : c.n ?? ''; e.children[3].style.width = c.of ? (c.n / c.of) * 100 + '%' : '0';
    const L = this.last, up = L && (L.q === c.q ? c.n !== L.n && c.n !== null : true); this.last = c; if (!up) return;
    e.classList.remove('up', 'next'); void e.offsetWidth; e.classList.add(L.q === c.q ? 'up' : 'next');
  }
}
