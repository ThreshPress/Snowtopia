// RPG UI pieces: launcher item cards, the Trophies screen (achievements, character mastery, bounties),
// achievement and streak banners. Kept apart from UI.js, which wires them in.
import { icon } from './icons.js';
import { CHARACTERS, PLAYABLE } from '../../../shared/content/characters.js';
import { LAUNCHERS, RARITIES, COSMETICS } from '../../../shared/content/items.js';
import { dayKey, PERKS, STARS, ACHIEVEMENTS, MASTERY, masteryLevel, BOUNTIES, starMult } from '../../../shared/content/progression.js';
import { GIFTS, giftText, roadNames, nextOnRoad, levelCoins, ROAD_MAX } from '../../../shared/content/road.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const el = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };

export const starsHtml = (n, max = STARS.max) => `<span class="stars" aria-label="${n | 0} of ${max} stars">${Array.from({ length: max }, (_, i) => `<i class="${i < (n | 0) ? 'on' : ''}">★</i>`).join('')}</span>`;

// A collectible-card view of a launcher: rarity frame, stars, stat bars, signature perk.
export function itemCardHtml(w, stars = 0, o = {}) {
  const W = LAUNCHERS[w], R = RARITIES[W.rarity], P = PERKS[w];
  // power: everything one throw can do (a roller at full size, a globe and its six little snowballs)
  // (a stream's power: what half a second of spray does)
  const pw = (W.stream ? (W.dmg / W.cd) * 0.5 : W.dmg * (W.count || 1) * (W.roll ? 2.3 : 1) + (W.split ? W.split * LAUNCHERS.globebit.dmg * 0.5 : 0)) * starMult(stars);
  const reach = W.range ? W.range * 1.6 : W.speed;
  const bar = (l, v, max) => `<div class="cs"><span>${l}</span><i><b style="width:${Math.min(100, (v / max) * 100).toFixed(0)}%"></b></i></div>`;
  return `<div class="icard r-${W.rarity}" style="--c:${R.color}">
    ${o.tag ? `<div class="ic-tag">${esc(o.tag)}</div>` : ''}
    <div class="ic-art">${icon(w)}</div>
    <div class="ic-rar">${R.name.toUpperCase()}</div>
    <h3>${esc(W.name)}</h3>
    ${o.noStars ? '' : starsHtml(stars)}
    <div class="ic-stats">${bar('Power', pw, 70)}${bar('Range', reach, 62)}${bar('Rate', 1 / W.cd, 9)}${bar('Splash', W.splash || 0, 3.6)}</div>
    ${P ? `<div class="ic-perk"><b>${icon('star')} ${esc(P.name)}</b><span>${esc(P.desc)}</span></div>` : ''}
    <p class="ic-desc">${esc(W.desc)}</p>
  </div>`;
}

// one line under Play for somebody who's been before: what's waiting today, or what's next
export function todayLine(profile) {
  const d = profile.data, g = d.gifts || {}, b = d.bounty, day = dayKey(), next = nextOnRoad(profile.level());
  if ((g.n | 0) < GIFTS.length && day > (g.day | 0)) return `${icon('gift')}<span>Santa's left you gift ${(g.n | 0) + 1} of ${GIFTS.length}</span>`;
  const left = b && b.day === day ? b.ids.length - (b.done || []).length : 3;
  if (left) return `${icon('map')}<span>${left === 1 ? 'One bounty' : left + ' bounties'} left for today's golden chest</span>`;
  return next ? `${icon('star')}<span>Next up: ${esc(next.name)}, level ${next.level}</span>` : '';
}
// how far along the level you are, and what's next (the end of a battle)
export function roadBar(profile) {
  const v = profile.levelInfo(), n = nextOnRoad(v.level);
  return `<div class="roadbar"><b>Level ${v.level}</b><i><b style="width:${Math.round((v.into / v.need) * 100)}%"></b></i><small>${n ? esc(n.name) + ' at level ' + n.level : v.need - v.into + ' XP to go'}</small></div>`;
}
function roadHtml(profile) {
  const d = profile.data, v = profile.levelInfo(), g = d.gifts || {}, n = g.n | 0, due = n < GIFTS.length && dayKey() > (g.day | 0), rows = [];
  for (let l = Math.max(2, v.level - 1); l <= ROAD_MAX && rows.length < 14; l++) { const names = roadNames(l); rows.push(`<div class="bty ${l <= v.level ? 'got' : ''}"><b>Level ${l}</b><span>${[...names.map(esc), levelCoins(l) + ' coins'].join(' · ')}</span></div>`); }
  return `${roadBar(profile)}<p class="sub">Santa's twelve gifts: one for each day you play. No rush, they'll wait for you.</p>
    <div class="gifts12">${GIFTS.map((q, i) => `<div class="g12 ${i < n ? 'got' : i === n && due ? 'due' : ''}" title="${esc(giftText(q))}">${icon('gift')}<b>${i + 1}</b><small>${esc(giftText(q))}</small></div>`).join('')}</div>
    <p class="sub">${v.need - v.into} XP to level ${v.level + 1}. Good things close together make a chain, and a chain is worth more XP.</p><div class="bounties">${rows.join('')}</div>`;
}
// Trophies: achievements with progress, character mastery and today's bounties.
export function trophiesHtml(profile, tab = 'ach') {
  const d = profile.data, L = d.life || {};
  const done = ACHIEVEMENTS.filter((a) => d.ach[a.id]).length;
  const tabs = `<div class="tabs" role="tablist">${[['road', 'Levels'], ['ach', 'Trophies'], ['mastery', 'Mastery'], ['bounty', 'Bounties']].map(([k, n]) => `<button role="tab" data-tab="${k}" aria-selected="${tab === k}">${n}</button>`).join('')}</div>`;
  let body = '';
  if (tab === 'ach') {
    body = `<p class="sub">${done} / ${ACHIEVEMENTS.length} unlocked</p><div class="achgrid">${ACHIEVEMENTS.map((a) => {
      const have = Math.min(a.goal, L[a.stat] | 0), got = !!d.ach[a.id], rw = a.reward.cos && COSMETICS[a.reward.cos];
      return `<div class="ach ${got ? 'got' : ''}"><div class="ai">${icon(a.icon)}</div><div class="at"><b>${esc(a.name)}</b><span>${esc(a.desc)}</span>
        <div class="ap"><i><b style="width:${((have / a.goal) * 100).toFixed(0)}%"></b></i><small>${got ? 'Unlocked' : have + ' / ' + a.goal}</small></div>
        ${rw || a.reward.xp ? `<small class="ar">${rw ? 'Reward: ' + esc(rw.name) + slotWord(rw.slot) : ''}${rw && a.reward.xp ? ' · ' : ''}${a.reward.xp ? '+' + a.reward.xp + ' XP' : ''}</small>` : ''}</div></div>`;
    }).join('')}</div>`;
  } else if (tab === 'road') body = roadHtml(profile);
  else if (tab === 'mastery') {
    body = `<p class="sub">XP you earn while playing a character also builds their mastery.</p><div class="mastery">${PLAYABLE.filter((c) => !CHARACTERS[c].unlock || (d.collected || []).includes(CHARACTERS[c].unlock)).map((c) => {
      const xp = d.mastery[c] | 0, lv = masteryLevel(xp), next = MASTERY[lv] ?? null, prev = MASTERY[lv - 1] | 0;
      const pct = next === null ? 100 : ((xp - prev) / (next - prev)) * 100;
      return `<div class="mrow"><b>${esc(CHARACTERS[c].name)}</b><span class="ml">Mastery ${lv}</span><i><b style="width:${pct.toFixed(0)}%"></b></i>
        <small>${next === null ? 'Max mastery!' : xp + ' / ' + next + ' XP'} · ${lv >= 2 ? 'Aurora colours ✓' : 'Mastery 2: Aurora colours'}${lv >= 3 ? ' · Pro title ✓' : ''}${lv >= 5 ? ' · Legend title ✓' : ''}</small></div>`;
    }).join('')}</div>`;
  } else {
    const b = d.bounty;
    const ids = b && b.ids ? b.ids : null;
    body = `<p class="sub">Three new bounties every day in Adventure. Finish all three and a golden chest opens too.</p>${ids ? `<div class="bounties">${ids.map((k) => {
      const B = BOUNTIES[k], n = Math.min(B.goal, (b.prog && b.prog[k]) | 0), ok = (b.done || []).includes(k);
      return `<div class="bty ${ok ? 'got' : ''}"><b>${esc(B.name)}</b><span>${esc(B.desc)}</span><div class="ap"><i><b style="width:${((n / B.goal) * 100).toFixed(0)}%"></b></i><small>${ok ? 'Done!' : n + ' / ' + B.goal}</small></div><small class="ar">+${B.coins} coins · +${B.xp} XP</small></div>`;
    }).join('')}</div>` : '<p style="color:var(--muted)">Play Adventure to see today\'s bounties.</p>'}`;
  }
  return `<header><button class="ibtn" id="back" aria-label="Back">${icon('back')}</button><h2>Trophies</h2><span></span></header>${tabs}<div class="tbody">${body}</div>`;
}
const slotWord = (slot) => ({ hat: ' (hat)', scarf: ' (scarf)', trail: ' (snowball trail)', fin: ' (freeze finisher)', title: ' (title)', pal: '' })[slot] || '';

// "Achievement unlocked" banner that slides in at the top; several queue up.
export function achievementBanner(ui, a) {
  const rw = a.reward.cos && COSMETICS[a.reward.cos];
  const b = el(`<div class="achbanner"><div class="ai">${icon(a.icon)}</div><div><small>ACHIEVEMENT UNLOCKED</small><b></b><span></span></div></div>`);
  b.querySelector('b').textContent = a.name;
  b.querySelector('span').textContent = rw ? 'Reward: ' + rw.name + slotWord(rw.slot) : a.reward.xp ? '+' + a.reward.xp + ' XP' : a.desc;
  ui.achQ = (ui.achQ || Promise.resolve()).then(() => new Promise((res) => {
    if (ui.side) ui.msg.news.prepend(b); else document.body.appendChild(b); ui.app.audio.play('achieve');
    setTimeout(() => { b.classList.add('out'); setTimeout(() => { b.remove(); res(); }, 400); }, 3200);
  }));
}

// Big streak call ("ON A ROLL! x3")
export function streakBanner(ui, name, n) {
  document.querySelectorAll('.streakban').forEach((e) => e.remove());
  if (ui.h && ui.h.pop) ui.h.pop.classList.remove('on'); // the streak call replaces the "Triple freeze!" pop
  const b = el(`<div class="streakban"><b></b><span></span></div>`);
  b.querySelector('b').textContent = (name || 'Streak').toUpperCase() + '!';
  b.querySelector('span').textContent = n + ' freezes in a row';
  document.body.appendChild(b); setTimeout(() => b.remove(), 2300);
}
