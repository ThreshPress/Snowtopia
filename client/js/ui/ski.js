// Mount Marzipan's part of the screen (v0.44): your score and sugar down the right-hand side, what you're in the middle of
// down the left (never across the middle, where the slope is), the slope picker, and how you did at the bottom.
import { icon } from './icons.js';
import { SLOPES, SLOPE_IDS, getSlope, MEDALS, MEDAL_GIFTS, skiKey, medalsOf } from '../../../shared/world/slopes.js';
import { COSMETICS } from '../../../shared/content/items.js';
import { RIDE_LOOKS } from '../assets/procedural/slopes.js';
import { paintTrailMap } from './trailmap.js';

const el = (h) => { const t = document.createElement('template'); t.innerHTML = h.trim(); return t.content.firstChild; };
const clock = (t) => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0') + '.' + Math.floor((t % 1) * 10), num = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const METAL = ['', 'bronze', 'silver', 'gold'], pips = (n) => `<i class="mds" aria-label="${n} of 3 medals">${[1, 2, 3].map((i) => `<i class="md ${i <= n ? METAL[i] : ''}"></i>`).join('')}</i>`;
const level = (n) => `<i class="lvl" title="${['', 'Easy', 'Medium', 'Hard'][n]}">${'◆'.repeat(n)}</i>`;
const design = (id) => { const [a, b, p] = RIDE_LOOKS[id] || RIDE_LOOKS['']; return `background:linear-gradient(90deg,${b} 0 9%,${a} 9% 91%,${b} 91%),${a};background:linear-gradient(90deg,${b} 0 9%,${p.map((c, i) => { const m = 16 + (i + 0.5) * 68 / p.length; return `${a} ${m - 5}%,${c} ${m - 5}% ${m + 5}%,${a} ${m + 5}%`; }).join(',')},${a} 91%,${b} 91%)`; };

export const SkiUI = {
  // ---- while you ride: null puts it away
  skiHud(o) {
    let e = this.skiEl; if (!o) { if (e) { e.remove(); this.skiEl = null; } return; }
    if (!e || !e.isConnected) { e = this.skiEl = el(`<div id="skihud" aria-hidden="true"><div class="sk-r"><b class="sk-score">0</b><div class="sk-let">${[...'SNOW'].map((c) => `<i data-c="${c}">${c}</i>`).join('')}</div><div class="sk-sugar"><u></u><em>Sugar</em></div><div class="sk-act"><div class="sk-combo"><span></span><b></b><i><u></u></i></div><div class="sk-bank"></div></div></div></div>`); (this.hud || document.body).appendChild(e); e.q = { combo: e.querySelector('.sk-combo'), words: e.querySelector('.sk-combo b'), pts: e.querySelector('.sk-combo span'), left: e.querySelector('.sk-combo u'), bank: e.querySelector('.sk-bank'), score: e.querySelector('.sk-score'), let: [...e.querySelectorAll('.sk-let i')], sugar: e.querySelector('.sk-sugar'), fill: e.querySelector('.sk-sugar u'), name: e.querySelector('.sk-sugar em') }; }
    const q = e.q, set = (n, t) => { if (n.textContent !== t) { n.textContent = t; return true; } return false; };
    if (set(q.score, num(o.score)) && o.score) { q.score.style.animation = 'none'; void q.score.offsetWidth; q.score.style.animation = ''; } for (const n of q.let) n.classList.toggle('on', !!o.let[n.dataset.c]);
    q.fill.style.transform = `scaleX(${o.sugar.toFixed(3)})`; q.sugar.classList.toggle('rush', o.rush); set(q.name, o.rush ? 'Sugar Rush x2' : 'Sugar'); const c = o.combo; q.combo.classList.toggle('on', !!c && !(performance.now() < (q.until || 0))); if (c) { const w = c.words.slice(-3), more = c.words.length - w.length; set(q.words, (more > 0 ? '… + ' : '') + w.join(' + ')); set(q.pts, num(c.pts) + (c.mult > 1 ? '  x' + c.mult : '')); q.left.style.transform = `scaleX(${c.t.toFixed(3)})`; }
  },
  skiBank(e) { const q = this.skiEl && this.skiEl.q; if (!q) return; const n = el(`<div class="bk${e.total > 2500 ? ' big' : ''}"></div>`); n.textContent = '+' + num(e.total) + (e.total > 6000 ? ' LEGENDARY!' : e.total > 2500 ? ' Wow!' : e.total > 900 ? ' Nice!' : ''); q.bank.replaceChildren(n); q.combo.classList.remove('on'); q.until = performance.now() + 1100; setTimeout(() => n.remove(), 1700); },
  skiLost() { const q = this.skiEl && this.skiEl.q; if (!q) return; const n = el('<div class="bk lost">Up you get!</div>'); q.bank.replaceChildren(n); setTimeout(() => n.remove(), 1400); },
  skiSplit(d) { const q = this.skiEl && this.skiEl.q; if (!q) return; const n = el(`<div class="bk split ${d < 0 ? 'up' : 'down'}"></div>`); n.textContent = (d < 0 ? '-' : '+') + Math.abs(d).toFixed(1) + 's ' + (d < 0 ? 'ahead of your best' : 'behind your best'); q.bank.replaceChildren(n); setTimeout(() => n.remove(), 1800); },

  // ---- choosing a slope, and what to ride
  slopeSheet(game) {
    const S = game.ski, B = S.best().best, has = (k) => S.has(k), n = medalsOf(has), next = Object.keys(MEDAL_GIFTS).map(Number).find((k) => k > n), d = this.app.profile.data, mine = this.app.profile.owned(), rides = Object.values(COSMETICS).filter((c) => c.slot === 'ride'), own = rides.filter((c) => mine.has(c.id)), bestOf = (id, k) => { let m = 0; for (let i = 1; i <= 3; i++) if (has(skiKey(id, k + i))) m = i; return m; };
    const m = this.modal(`<div class="skih"><h2>Mount Marzipan</h2><div class="seg" role="group" aria-label="What to ride">${[['board', 'Snowboard'], ['ski', 'Skis']].map(([k, l]) => `<button data-g="${k}" aria-pressed="${S.gear === k}">${l}</button>`).join('')}</div><button class="ibtn" data-x aria-label="Close">${icon('close')}</button></div>
      <div class="slopes">${SLOPE_IDS.map((id) => { const D = SLOPES[id], b = B[id]; return `<button class="slope" data-s="${id}" style="--c:${D.col}"><span class="sn"><b>${D.name}</b>${level(D.grade)}</span><small>${D.say}</small><span class="sb"><span>${icon('flag')} ${b && b.t ? clock(b.t) : '--'} ${pips(bestOf(id, 't'))}</span><span>${icon('star')} ${b && b.p ? num(b.p) : '--'} ${pips(bestOf(id, 'p'))}</span><span class="wd${has(skiKey(id, 'w')) ? ' on' : ''}">SNOW</span></span></button>`; }).join('')}</div>
      <div class="skif"><span class="medalline">${icon('trophy')} <b>${n}</b>/28 medals${next ? ` · a new design at ${next}` : ' · you\'ve got the lot!'}</span><div class="designs" role="group" aria-label="Design">${[{ id: '', name: 'Classic' }, ...own].map((c) => `<button class="dz" data-d="${c.id}" aria-label="${c.name}" title="${c.name}" aria-pressed="${((d.cos || {}).ride || '') === c.id}"><i style="${design(c.id)}"></i></button>`).join('')}</div></div>`);
    m.dataset.k = 'slopes'; m.classList.add('skisheet'); const all = (q) => m.querySelectorAll(q); m.querySelector('[data-x]').onclick = () => this.closeModal(); try { m.querySelector('.slopes').style.setProperty('--map', `url(${this.trailUrl || (this.trailUrl = paintTrailMap(1024, 563).toDataURL('image/jpeg', 0.8))})`); } catch (e) { /* (no picture behind it, then) */ }
    all('[data-g]').forEach((b) => (b.onclick = () => { S.gear = b.dataset.g; S.best().gear = S.gear; this.app.profile.save(); this.app.audio.play('click'); all('[data-g]').forEach((q) => q.setAttribute('aria-pressed', q === b)); })); all('[data-s]').forEach((b) => (b.onclick = () => S.go(b.dataset.s)));
    all('[data-d]').forEach((b) => (b.onclick = () => { d.cos.ride = b.dataset.d || null; this.app.profile.save(); const c = d.cos; game.setOutfit({ hat: c.hat, scarf: c.scarf, trail: c.trail, fin: c.fin, title: c.title, ride: c.ride }, d.pet || null); this.app.audio.play('click'); all('[data-d]').forEach((q) => q.setAttribute('aria-pressed', q === b)); }));
  },

  // ---- how you did
  skiResult(game, r, rec) {
    const S = game.ski, D = SLOPES[r.slope], M = MEDALS[r.slope], C = getSlope(r.slope), T = r.m[0], P = r.m[1], goal = (i, k) => (i >= 3 ? 'Gold!' : `${METAL[i + 1][0].toUpperCase() + METAL[i + 1].slice(1)}: ${k === 'time' ? clock(M.time[i]) : num(M.score[i])}`), next = Object.keys(MEDAL_GIFTS).map(Number).find((k) => k > r.n), others = SLOPE_IDS.filter((id) => id !== r.slope); void C;
    const won = r.got.length, m = this.modal(`<div class="skih" style="--c:${D.col}"><h2>${D.name}</h2>${won ? `<span class="newm">${won} new medal${won > 1 ? 's' : ''}!</span>` : ''}</div>
      <div class="res"><div class="rs"><small>Time${rec.t ? ' · your best!' : ''}</small><b>${clock(r.time)}</b>${pips(T)}<em>${goal(T, 'time')}</em></div><div class="rs"><small>Tricks${rec.p && r.score ? ' · your best!' : ''}</small><b>${num(r.score)}</b>${pips(P)}<em>${goal(P, 'score')}</em></div><div class="rs"><small>Letters</small><b class="lt">${[...'SNOW'].map((c) => `<i class="${r.let.includes(c) ? 'on' : ''}">${c}</i>`).join('')}</b><em>${r.candy} of ${r.of} sweets</em></div></div>
      ${r.gift ? `<div class="giftline"><i style="${design(r.gift)}"></i><span><small>New design!</small><b>${COSMETICS[r.gift].name}</b></span><button class="btn small" data-wear>Ride it</button></div>` : ''}
      <p class="medalline"><span>${icon('trophy')} <b>${r.n}</b>/28 medals${next ? ` · ${next - r.n} to go for a new design` : ''}</span><span>+${r.xp} XP · +${r.coins} coins</span></p>
      <div class="resb"><button class="btn" data-again>${icon('slope')} Again!</button><button class="btn ghost" data-map>Another slope</button><button class="btn ghost" data-done>Done</button></div>`);
    m.dataset.k = 'skires'; m.classList.add('skisheet', 'skires'); const w = m.querySelector('[data-wear]'); if (w) w.onclick = () => { const d = this.app.profile.data, c = d.cos; c.ride = r.gift; this.app.profile.save(); game.setOutfit({ hat: c.hat, scarf: c.scarf, trail: c.trail, fin: c.fin, title: c.title, ride: c.ride }, d.pet || null); this.app.audio.play('click'); w.textContent = 'Lovely!'; w.disabled = true; }; m.querySelector('[data-again]').onclick = () => S.go(r.slope); m.querySelector('[data-map]').onclick = () => { this.closeModal(); this.slopeSheet(game); }; m.querySelector('[data-done]').onclick = () => S.leave(); void others; if (won) this.app.audio.play('fanfare', { vol: 0.6 });
  },
};
