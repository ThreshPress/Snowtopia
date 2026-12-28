// "Go to" (v0.45): the shortcuts, with a tile of their own in the menu instead of hiding under Family. The Room moves you
// (shared/sim/castle.js: teleport). Mixed into UI.
import { icon } from './icons.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
// where to, its picture, what it's called, what's there, its colours
export const PLACES = [
  ['village', 'tree', 'The village', 'The Great Tree', '#4fd08a', '#1f8f5c'],
  ['slopes', 'slope', 'The slopes', 'Ski and snowboard', '#7fc6ff', '#2f7fe0'],
  ['hockey', 'hockey', 'The lake', 'Hockey and the falls', '#8fe3ff', '#2468c4'],
  ['castle', 'ball', 'The castle', 'Snowball battles', '#ff7d8f', '#d9365a'],
  ['home', 'house', 'Our cabin', 'Home sweet home', '#ffb45e', '#e07a1b'],
];

export const PlacesUI = {
  goSheet(game) {
    const others = [...game.players.values()].filter((p) => !p.isMe && !p.info.bot && !p.info.imp);
    const m = this.modal(`<div class="tmenu-h"><h2>Go to</h2><button class="ibtn" id="gx" aria-label="Close">${icon('close')}</button></div>
      <div class="places">${PLACES.map(([to, ic, name, sub, a, b]) => `<button class="place" data-to="${to}" id="go-${to}" style="--a:${a};--b:${b}"><i>${icon(ic)}</i><b>${name}</b><small>${sub}</small></button>`).join('')}</div>
      ${others.length ? `<div class="famlist" style="margin-top:12px">${others.map((p) => `<div class="famrow">${this.avatar(p.info.char)}<b>${esc(p.info.name)}</b><button class="btn small blue" data-to="${esc(p.id)}">Go to</button></div>`).join('')}</div>` : ''}`);
    m.dataset.k = 'places'; m.classList.add('tmenu'); m.querySelector('#gx').onclick = () => this.closeModal();
    m.querySelectorAll('[data-to]').forEach((b) => (b.onclick = () => { this.closeModal(); this.irisOut(() => game.send({ t: 'goto', to: b.dataset.to })); }));
  },
};
