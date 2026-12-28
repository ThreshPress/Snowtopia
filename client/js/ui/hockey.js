// Snow hockey's part of the screen (v0.49): the score along the top while you play, and how it went at the end.
import { icon } from './icons.js';
import { TEAMS, NAMES } from '../../../shared/world/hockey.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const el = (h) => { const t = document.createElement('template'); t.innerHTML = h.trim(); return t.content.firstChild; }, clock = (t) => Math.floor(Math.ceil(t) / 60) + ':' + String(Math.ceil(t) % 60).padStart(2, '0');

export const HockeyUI = {
  // null puts it away
  hkBar(o) {
    let e = this.hkEl; if (!o) { if (e) { e.remove(); this.hkEl = null; document.body.classList.remove('hockey'); } return; }
    if (!e || !e.isConnected) { e = this.hkEl = el(`<div id="hkbar" role="status"><span class="hk-t p"><i>${NAMES.peppermint}</i><b>0</b></span><span class="hk-c"><b></b><i></i></span><span class="hk-t f"><b>0</b><i>${NAMES.frost}</i></span></div>`); (this.hud || document.body).appendChild(e); document.body.classList.add('hockey'); e.q = { p: e.querySelector('.p b'), f: e.querySelector('.f b'), c: e.querySelector('.hk-c b'), n: e.querySelector('.hk-c i') }; }
    const q = e.q, set = (n, t) => { if (n.textContent !== t) { n.textContent = t; return true; } return false; }, bump = (n) => { n.style.animation = 'none'; void n.offsetWidth; n.style.animation = ''; };
    if (set(q.p, String(o.s[0])) && o.s[0]) bump(q.p); if (set(q.f, String(o.s[1])) && o.s[1]) bump(q.f); set(q.c, o.gold ? 'Next goal wins' : clock(o.left)); set(q.n, o.k === 'join' ? 'Starting soon' : o.gold ? 'and it\'s a big puck' : o.big ? 'Big puck: 2 points!' : 'First to ' + o.need); e.classList.toggle('big', !!o.big); e.classList.toggle('me-p', o.my === 0); e.classList.toggle('me-f', o.my === 1); e.querySelector('.p').classList.toggle('has', o.has === 0); e.querySelector('.f').classList.toggle('has', o.has === 1);
  },
  // how it went. m: the Room's `over`; names: who was a person (null: one of the Waddle Gang)
  hkEnd(game, m, my, names) {
    if (!game) { if (this.modalEl && this.modalEl.dataset.k === 'hockey') this.closeModal(); return; } const H = game.hockey, us = my % 2, won = m.win === us, tight = Math.abs(m.s[0] - m.s[1]) <= 2, rows = names.map((n, k) => ({ n, k, g: m.goals[k] })).filter((r) => r.n || r.g).sort((a, b) => b.g - a.g).slice(0, 4), gang = ['Torpedo', 'Biscuit\'s cousin', 'Slapshot', 'Wobbles', 'Zoom', 'Pudding'];
    const d = this.modal(`<div class="hkend ${won ? 'won' : ''}"><h2>${won ? 'You won!' : tight ? 'So close!' : 'Good game!'}</h2><div class="hk-score"><span class="p">${m.s[0]}</span><i>${NAMES[TEAMS[0]]}</i><u></u><i>${NAMES[TEAMS[1]]}</i><span class="f">${m.s[1]}</span></div>
      <div class="hk-rows">${rows.map((r) => `<div class="hk-row ${r.k % 2 ? 'f' : 'p'}"><b>${esc(r.n || gang[r.k])}${r.n ? '' : ' <small>penguin</small>'}</b><span>${r.g} ${r.g === 1 ? 'goal' : 'goals'}</span></div>`).join('')}</div>
      <p class="muted">${won ? 'The Waddle Gang want a rematch. They always want a rematch.' : 'The Waddle Gang shook your hand. All of them. Twice.'}</p><div class="row" style="gap:10px;justify-content:center"><button class="btn gold" id="hk-again">${icon('hockey')}Play again</button><button class="btn ghost" id="hk-done">Done</button></div></div>`);
    d.dataset.k = 'hockey'; d.querySelector('#hk-again').onclick = () => H.again(); d.querySelector('#hk-done').onclick = () => H.leave();
  },
};
