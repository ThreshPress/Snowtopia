// The grown-ups' corner (v0.46): the only place in the game that mentions money, and only when the owner has set a shop up
// (server/shop.js; `app.shop()` is null otherwise and none of this shows). Mixed into UI. The rules, please keep them:
//   - a question for a grown-up comes first (`gate`), every time it's opened;
//   - it's never opened by the game: a small button on the title screen, and one on "The End", that's all;
//   - no countdowns, no "only today", no crossed-out prices, no nudges on the child's side, nothing hidden about what you get.
import { icon } from './icons.js';
import { at } from '../net/home.js';
import { device } from '../net/counts.js';
import { VERSION } from '../../../shared/constants.js';
import { PACK_OUTFIT, PACK_PET, packList, tidyCode } from '../../../shared/content/pack.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const NUM = ['', '', '', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
const post = async (what, o) => { const r = await fetch(at('/api/shop/') + what, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(o) }); return r.json(); };
const seen = (k) => { post('seen', { k }).catch(() => {}); }; // (adds one to a tally. It says nothing about who)
export const gateSum = (r = Math.random) => { const a = 6 + Math.floor(r() * 4), b = 3 + Math.floor(r() * 7); return { ask: `${NUM[a]} times ${NUM[b]}`, is: a * b }; };

// (an address, or a page with a form)
const mailTo = (c) => (/^https:\/\//.test(c) ? c : 'mailto:' + c.replace(/[^\w.@+-]/g, '') + '?subject=' + encodeURIComponent('Snowball Kingdom') + '&body=' + encodeURIComponent('\n\n\n(Snowball Kingdom v' + VERSION + ', ' + device() + ')'));

export const ShopUI = {
  grownUps() {
    let q = gateSum();
    const m = this.modal(`<div class="tmenu-h"><h2>For grown-ups</h2><button class="ibtn" data-x aria-label="Close">${icon('close')}</button></div>
      <p>This part is for a grown-up. What is <b id="ask">${q.ask}</b>?</p>
      <form class="row gate"><input type="text" inputmode="numeric" pattern="[0-9]*" maxlength="3" id="ans" autocomplete="off" aria-label="Your answer"><button class="btn blue small" type="submit">Go on</button></form><p class="gmsg" role="status"></p>`);
    m.dataset.k = 'gate'; m.classList.add('gu'); m.querySelector('[data-x]').onclick = () => this.closeModal(); const i = m.querySelector('#ans');
    m.querySelector('form').onsubmit = (e) => { e.preventDefault(); if (+i.value === q.is && i.value.trim()) { i.blur(); this.corner(); return; } this.app.audio.play('nope', { vol: 0.5 }); q = gateSum(); m.querySelector('#ask').textContent = q.ask; i.value = ''; m.querySelector('.gmsg').textContent = 'Not quite. Here\'s another one.'; };
    if (!this.isTouch) i.focus();
  },

  // what's in it, what it costs, and the way to say "I've got one already"
  corner() {
    const app = this.app, S = app.shop(), mine = app.profile.data.pass, draft = S && S.draft, C = app.online && app.online.contact;
    const buy = !S || S.hide ? '' : draft ? '<button class="btn gold" id="buy">Buy (not on sale yet)</button>' : `<a class="btn gold" id="buy" href="${esc(S.link)}" target="_blank" rel="noopener">Buy it · ${esc(S.price)}</a>`;
    const m = this.modal(`<div class="tmenu-h"><h2>For grown-ups</h2><button class="ibtn" data-x aria-label="Close">${icon('close')}</button></div>
      ${draft ? '<p class="gdraft">Preview: only somebody with this link sees this, and nothing\'s on sale.</p>' : S && S.test ? '<p class="gdraft">Test payments are on: no real money moves.</p>' : ''}
      ${S || mine ? `<div class="gcols"><div class="gpic"><img src="img/pack.jpg" alt="Jingle in a gingerbread house hat, with a gingerbread puppy and a snowy owlet" width="960" height="720"></div>
      <div class="gtxt">${mine ? `<h3>You have the Family Pack. Thank you!</h3><p>This is your family's code. It works on every device you play on.</p><p class="gcode">${esc(mine)}</p><div class="row"><button class="btn gold small" id="on">Try it all on</button><button class="btn ghost small" id="copy">Copy the code</button></div>`
        : `<h3>The Family Pack${S.price && !S.hide ? ` <span>${esc(S.price)}</span>` : ''}</h3><p>All of Snowball Kingdom is free, with no ads. If your family loves it, this helps pay for more of it, and comes with ${packList().length} extra things to wear and look after.</p>
        <ul><li>One payment. No subscription, nothing to cancel.</li><li>One code for every device in your family.</li><li>Looks only: nobody gets stronger, and nobody without it misses any of the game.</li></ul>
        <div class="row">${buy}<button class="btn ghost" id="have">I have a code</button></div>${draft ? '<button class="btn blue small" id="try">Try it all on (just for this visit)</button>' : ''}`}</div></div>
      <details class="glist"><summary>Everything that's in it</summary><ul>${packList().map(([k, n]) => `<li><b>${esc(n)}</b><small>${esc(k)}</small></li>`).join('')}</ul></details>
      <p class="gsmall">Snowball Kingdom never asks your child to buy anything. This page is the only place it comes up. ${S ? `<a href="${at('/terms')}${draft ? '?preview' : ''}" target="_blank" rel="noopener">Terms and refunds</a>` : ''}</p>` : '<p>Snowball Kingdom is free, with no ads and nothing to buy. Nobody can join your family\'s world without its picture code, and players can\'t type messages to each other.</p>'}
      <div class="gabout">${C ? `<div><p><b>Something not working, or an idea?</b> Write to us. It opens your email with the version and the kind of device filled in, and you can take those out.</p><a class="btn ghost small" id="write" href="${esc(mailTo(C))}"${/@/.test(C) ? '' : ' target="_blank" rel="noopener"'}>Write to us</a></div>` : ''}
      <label class="toggle"><span>Send anonymous counts and problem notes. They\'re plain totals ("12 people pressed Play today") and never say who. <a href="${at('/privacy')}" target="_blank" rel="noopener">What we know, and what we don\'t</a></span><input type="checkbox" id="cnt" ${app.settings.get('counts') !== false ? 'checked' : ''}></label></div>`);
    m.dataset.k = 'corner'; m.classList.add('gu', 'wide'); if (!S && !mine) m.classList.add('noshop'); m.querySelector('#cnt').onchange = (e) => app.settings.set('counts', e.target.checked); const on = (q, f) => { const e = m.querySelector(q); if (e) e.onclick = f; }; if (S && !draft && !mine) seen('looked');
    on('[data-x]', () => this.closeModal()); on('#have', () => this.codeSheet()); on('#on', () => this.wearPack());
    on('#copy', async () => { try { await navigator.clipboard.writeText(mine); this.toast('Copied!', 'good'); } catch (e) { this.toast('Your code: ' + mine, 'tip'); } });
    on('#buy', () => { if (draft) { this.toast('This is a preview. Nothing\'s on sale yet!', 'tip'); return; } seen('buy'); setTimeout(() => { if (m.isConnected) this.codeSheet('', 'The payment page has opened in another tab. When you\'ve paid, it shows your family\'s code: type it in here, or tap "Open Snowball Kingdom with it" there.'); }, 400); });
    on('#try', () => { app.tryPack(); this.wearPack(); });
  },

  // a code, typed or pasted, or straight from the thank-you page (#pass=...)
  codeSheet(text = '', say = '') {
    const m = this.modal(`<div class="tmenu-h"><h2>Your Family Pack code</h2><button class="ibtn" data-x aria-label="Close">${icon('close')}</button></div>
      <p>${esc(say || 'It starts with SNOW. Small letters are fine, and you can leave out the dashes.')}</p>
      <form class="row gate"><input type="text" id="code" maxlength="40" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="SNOW-XXXX-XXXX-XXXX-XXXX" aria-label="Code" value="${esc(text)}"><button class="btn gold small" type="submit">Use it</button></form><p class="gmsg" role="status"></p>`);
    m.dataset.k = 'code'; m.classList.add('gu'); m.querySelector('[data-x]').onclick = () => this.closeModal(); const i = m.querySelector('#code'), say2 = (t) => { m.querySelector('.gmsg').textContent = t; }, b = m.querySelector('[type=submit]');
    const go = async () => {
      const c = tidyCode(i.value); if (!c) { say2('A code is SNOW and then sixteen letters and numbers. Is there one missing?'); return; }
      b.disabled = true; say2('Checking...'); let r = null; try { r = await post('redeem', { code: c }); } catch (e) { r = null; } b.disabled = false; if (!m.isConnected) return;
      if (!r) say2('We can\'t reach Snowball Kingdom just now. Your code is fine to use later.'); else if (r.slow) say2('That\'s a lot of tries. Please wait ten minutes and try again.'); else if (!r.ok) say2('That one doesn\'t match. Could an 8 be a B, or a 5 be an S?'); else { this.app.profile.data.pass = r.code; this.app.profile.save(); this.packWelcome(); }
    };
    m.querySelector('form').onsubmit = (e) => { e.preventDefault(); go(); }; if (text) go(); else if (!this.isTouch) i.focus();
  },
  packWelcome() {
    const m = this.modal(`<div class="gcols"><div class="gpic"><img src="img/pack.jpg" alt="" width="960" height="720"></div><div class="gtxt"><h2>It's yours. Thank you!</h2><p>${packList().length} new things: they're in your Backpack under Outfit, and in Characters.${this.app.game ? ' They\'ll be there the next time you press Play.' : ''}</p><div class="row"><button class="btn gold" id="on">Try it all on</button><button class="btn ghost" id="later">Later</button></div></div></div>`);
    m.dataset.k = 'packhi'; m.classList.add('gu', 'wide'); this.app.audio.play('fanfare'); m.querySelector('#on').onclick = () => this.wearPack(); m.querySelector('#later').onclick = () => { this.closeModal(); if (!this.app.game) this.showTitle(); };
  },
  wearPack() {
    const p = this.app.profile; Object.assign(p.data.cos, PACK_OUTFIT); p.data.pet = PACK_PET; p.save(); this.closeModal();
    if (this.app.game) { this.toast('All on! You\'ll be wearing it the next time you press Play.', 'good'); return; } this.app.audio.play('twinkle'); this.showChars();
  },
};
