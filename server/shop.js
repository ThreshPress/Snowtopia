// The Family Pack's shop (v0.46), the server's side. It's OFF until the owner sets it up (docs/SELLING.md): with nothing set,
// the game doesn't mention a shop at all.
//
// How it works, and why there's so little of it:
//   - The money never comes near us. "Buy" opens the owner's own payment page (a Stripe Payment Link, itch.io, Ko-fi...).
//   - What a grown-up gets is a code, SNOW-XXXX-XXXX-XXXX-XXXX. A code proves itself: it's a number and a seal made from it with
//     the owner's secret, so there's no list of buyers, no accounts and no database, and nothing about anybody is kept.
//   - After a Stripe payment the thank-you page asks Stripe "was this one paid?" and works the code out from the payment, so
//     the same page always shows the same code. For other shops the owner makes a batch of codes (/shopkeeper) and
//     uploads them.
//   - A code works on every device in the family. That's on purpose.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { PACK, packList, tidyCode, CODE_ABC } from '../shared/content/pack.js';

const PAGES = path.join(path.dirname(fileURLToPath(import.meta.url)), 'pages');
const LIVE = 1, TRIAL = 2; // (a code made while Stripe's test key is in is only good while it still is)
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const same = (a, b) => { const A = crypto.createHash('sha256').update(String(a)).digest(), B = crypto.createHash('sha256').update(String(b)).digest(); return crypto.timingSafeEqual(A, B); };
const HEAD = { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'x-frame-options': 'DENY', 'permissions-policy': 'camera=(), microphone=(), geolocation=()', 'content-security-policy': "default-src 'none'; img-src 'self'; font-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" };

// bytes to letters and back, five bits at a time
const enc = (u8) => { let n = 0n, s = ''; for (const b of u8) n = (n << 8n) | BigInt(b); for (let i = 0; i < 16; i++) { s = CODE_ABC[Number(n & 31n)] + s; n >>= 5n; } return s; };
const dec = (s) => { let n = 0n; for (const c of s) n = (n << 5n) | BigInt(CODE_ABC.indexOf(c)); const u = Buffer.alloc(10); for (let i = 9; i >= 0; i--) { u[i] = Number(n & 255n); n >>= 8n; } return u; };

export class Shop {
  constructor(env = process.env, o = {}) {
    const t = (k, n = 200) => String(env[k] || '').trim().slice(0, n);
    this.secret = t('SHOP_SECRET'); this.link = t('SHOP_LINK', 500); this.price = t('SHOP_PRICE', 24); this.contact = t('CONTACT', 120) || t('SHOP_CONTACT', 120); this.site = /^https?:\/\/[^\s"'<>]+$/.test(t('SITE_URL')) ? new URL(t('SITE_URL')).origin : ''; this.seller = t('SHOP_SELLER', 80) || 'the makers of Snowball Kingdom';
    this.stripe = t('STRIPE_KEY'); this.plink = t('SHOP_STRIPE_LINK_ID', 80); this.owner = t('SHOP_OWNER'); this.refund = Math.max(0, Math.min(365, parseInt(t('SHOP_REFUND_DAYS'), 10) || 14));
    this.off = new Set(t('SHOP_REVOKED', 20000).split(/[\s,;]+/).map(tidyCode).filter(Boolean));
    this.fetch = o.fetch || ((...a) => fetch(...a)); this.now = o.now || (() => Date.now()); this.log = o.log || console.log;
    this.kind = /^(sk|rk)_test_/.test(this.stripe) ? TRIAL : LIVE; this.tries = new Map(); this.count = { looked: 0, buy: 0, paid: 0, redeemed: 0 }; this.paid = new Map(); this.dirty = false; this.tpl = {};
    const want = { SHOP_SECRET: this.secret.length >= 16, SHOP_LINK: /^https:\/\/[^\s"'<>]+$/.test(this.link), SHOP_PRICE: !!this.price, SHOP_CONTACT: !!this.contact };
    this.missing = Object.keys(want).filter((k) => !want[k]); this.on = !this.missing.length;
    // (half set up is worth a word in the log; not set up at all isn't)
    if (!this.on && this.missing.length < 4) this.log(`[shop] still off: ${this.missing.join(', ')} ${this.missing.length > 1 ? 'need' : 'needs'} setting (docs/SELLING.md)`);
    if (this.on) { this.log(`[shop] open: ${PACK.name}, ${this.price}${this.kind === TRIAL ? ', TEST payments' : ''}`); this.timer = setInterval(() => this.tell(), 600000); this.timer.unref(); }
  }
  // what the game may know (in /api/status): that there's a shop, the price and where "Buy" goes
  info() { return this.on ? { price: this.price, link: this.link, test: this.kind === TRIAL || undefined } : undefined; }

  // ---- codes
  seal(head) { return crypto.createHmac('sha256', this.secret).update('snowtopia pack code v1:').update(head).digest().subarray(0, 5); }
  code(serial, kind = this.kind) { const h = Buffer.concat([Buffer.from([kind]), serial]); return 'SNOW-' + enc(Buffer.concat([h, this.seal(h)])).match(/.{4}/g).join('-'); }
  make(n) { return Array.from({ length: n }, () => this.code(crypto.randomBytes(4))); }
  fromPayment(id) { return this.code(crypto.createHmac('sha256', this.secret).update('snowtopia payment v1:' + id).digest().subarray(0, 4)); }
  valid(text) {
    if (this.secret.length < 16 || typeof text !== 'string' || text.length > 64) return false; const c = tidyCode(text); if (!c || this.off.has(c)) return false;
    const u = dec(c.slice(5).replace(/-/g, '')), h = u.subarray(0, 5); return (u[0] === LIVE || (u[0] === TRIAL && this.kind === TRIAL)) && crypto.timingSafeEqual(this.seal(h), u.subarray(5));
  }

  // ---- was it paid?
  async check(id) {
    if (!this.stripe || !/^cs_(test|live)_[A-Za-z0-9]{8,220}$/.test(id)) return { bad: 1 };
    const r = await this.fetch('https://api.stripe.com/v1/checkout/sessions/' + id, { headers: { authorization: 'Bearer ' + this.stripe }, signal: AbortSignal.timeout(9000) });
    if (r.status === 404 || r.status === 400) return { bad: 1 }; if (!r.ok) throw new Error('Stripe said ' + r.status);
    const s = await r.json(); if (s.id !== id || s.mode !== 'payment' || (this.plink && s.payment_link !== this.plink)) return { bad: 1 };
    return s.payment_status === 'paid' || s.payment_status === 'no_payment_required' ? { code: this.fromPayment(id) } : { wait: 1 };
  }

  // ---- odds and ends
  // (only ever a tally: who it was isn't known, let alone kept)
  add(k) { this.count[k]++; this.dirty = true; }
  tell() { if (!this.dirty) return; this.dirty = false; const c = this.count; this.log(`[shop] since starting: ${c.looked} looked, ${c.buy} went to pay, ${c.paid} thank-you pages, ${c.redeemed} codes used`); }
  limited(ip, max = 12) { const now = this.now(), k = String(ip), a = (this.tries.get(k) || []).filter((t) => now - t < 600000); a.push(now); this.tries.set(k, a.slice(-60)); if (this.tries.size > 5000) for (const [q, v] of this.tries) if (now - v[v.length - 1] > 600000) this.tries.delete(q); return a.length > max; }
  style() { return (this.tpl.style ||= fs.readFileSync(path.join(PAGES, 'style.css'), 'utf8')); }
  page(name, bits = {}, status = 200) {
    this.tpl[name] ||= fs.readFileSync(path.join(PAGES, name + '.html'), 'utf8'); 
    const list = packList().map(([k, n]) => `<li><b>${esc(n)}</b><span>${esc(k)}</span></li>`).join(''), ready = this.on, has = { shop: ready || bits.draft, noshop: !(ready || bits.draft), contact: !!this.contact || ready || bits.draft, nocontact: !this.contact && !ready && !bits.draft }, B = {
      style: this.style(), list, n: String(packList().length), price: esc(this.price || 'Price not set yet'), seller: esc(this.seller), contact: this.contact ? (this.contact.includes('@') ? `<a href="mailto:${esc(this.contact)}">${esc(this.contact)}</a>` : esc(this.contact)) : '<i>[your contact address goes here]</i>', days: String(this.refund),
      buy: ready ? `<a class="buy" id="buy" href="${esc(this.link)}" rel="noopener">Buy the Family Pack · ${esc(this.price)}</a>` : '<span class="buy off">Not on sale yet</span>', note: name === 'privacy' && !ready ? '' : ready ? (this.kind === TRIAL ? '<p class="draft">Test payments are on: no real money moves.</p>' : '') : '<p class="draft">Draft: this page isn\'t public. It opens when the shop is set up.</p>', ...bits };
    return [status, { ...HEAD, ...((ready && ['family-pack', 'terms'].includes(name)) || name === 'privacy' ? { 'cache-control': 'public, max-age=300' } : { 'x-robots-tag': 'noindex' }) }, this.tpl[name].replace(/\{\{#(\w+)\}\}([\s\S]*?)\{\{\/\1\}\}/g, (_, k, x) => (has[k] ? x : '')).replace(/\{\{(\w+)\}\}/g, (_, k) => B[k] ?? '').replace(/href="\/(#|")/g, (m, x) => `href="${this.site}/${x}`)];
  }

  // takes a request if it's one of ours (returns true)
  handle(req, res, ip) {
    const [p, qs = ''] = String(req.url || '/').split('?'), q = new URLSearchParams(qs.slice(0, 2000)), draft = q.has('preview');
    const send = ([st, h, body]) => { const b = Buffer.from(body); res.writeHead(st, { ...h, 'content-length': b.length }); res.end(req.method === 'HEAD' ? undefined : b); }, json = (st, o) => send([st, { 'content-type': 'application/json', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }, JSON.stringify(o)]);
    if (req.method === 'POST' && p.startsWith('/api/shop/')) {
      if (!this.on) { json(404, { ok: false }); req.resume(); return true; }
      let s = '', dead = false; req.on('data', (d) => { if (dead) return; s += d; if (s.length > 1000) { dead = true; json(413, { ok: false }); req.destroy(); } });
      req.on('end', () => { if (dead) return; let m = {}; try { m = JSON.parse(s || '{}') || {}; } catch (e) { m = {}; } try { this.post(p.slice(10), m, ip, json); } catch (e) { this.log('[shop] ' + e.message); json(500, { ok: false }); } }); return true;
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') return false;
    if (['/family-pack', '/privacy', '/terms'].includes(p)) { if (!this.on && !draft && p !== '/privacy') return false; // (what the game knows about people is there for anybody to read, shop or no shop)
      send(this.page(p.slice(1), draft && !this.on ? { draft: 1 } : {})); return true; }
    if (!this.on) return false;
    if (p === '/shopkeeper') { if (!this.owner) return false; send(this.page('shopkeeper')); return true; }
    if (p === '/thanks') {
      const id = String(q.get('session_id') || ''), show = (bits, st) => send(this.page('thanks', bits, st));
      if (this.limited('t' + ip, 40)) { show({ title: 'One moment', body: '<p>That\'s a lot of tries. Please wait ten minutes, then open this page again. Your payment is safe.</p>' }, 429); return true; }
      this.check(id).then((r) => {
        if (r.code) { if (!this.paid.has(id)) { if (this.paid.size > 2000) this.paid.clear(); this.paid.set(id, 1); this.add('paid'); } show({ title: 'Thank you!', body: `<p>The Family Pack is yours. Here's your family's code:</p><p class="code" id="code">${r.code}</p><div class="row"><a class="buy" href="/#pass=${r.code}">Open Snowball Kingdom with it</a><button class="plain" id="copy">Copy the code</button></div><p class="small">It works on every device in your family: in the game, tap <b>For grown-ups</b> on the title screen, then <b>I have a code</b>. <b>Take a screenshot or save this page</b>: it's the only place the code is written down, and opening this page again always shows the same one.</p><p class="small">Playing from an icon on your Home Screen? Copy the code and type it in there.</p>` }); }
        else if (r.wait) show({ title: 'Nearly there', body: '<p>Your payment is still going through. This page looks again by itself every ten seconds.</p><script>setTimeout(function(){location.reload()},10000)</script>' });
        else show({ title: 'Hmm', body: `<p>We couldn't find that payment. If you've just paid, open the link on your receipt page again, or write to us and we'll sort it out: ${this.contact.includes('@') ? `<a href="mailto:${esc(this.contact)}">${esc(this.contact)}</a>` : esc(this.contact)}</p>` }, 404);
      }).catch((e) => { this.log('[shop] ' + e.message); show({ title: 'One moment', body: '<p>We can\'t reach the payment company just now. <b>Your payment is safe.</b> Please open this page again in a minute.</p>' }, 503); });
      return true;
    }
    return false;
  }
  post(what, m, ip, json) {
    if (what === 'seen') { if (this.limited('s' + ip, 60)) return json(429, { ok: false }); if (m.k === 'looked' || m.k === 'buy') this.add(m.k); return json(200, { ok: true }); }
    if (what === 'redeem') { if (this.limited('r' + ip) || this.limited('r all', 59)) return json(429, { ok: false, slow: true }); if (!this.valid(m.code)) return json(200, { ok: false }); this.add('redeemed'); return json(200, { ok: true, code: tidyCode(m.code) }); }
    if (what === 'codes') {
      if (!this.owner || this.owner.length < 10) return json(404, { ok: false }); if (this.limited('o' + ip, 8) || this.limited('o all', 30)) return json(429, { ok: false, slow: true }); if (typeof m.key !== 'string' || !same(m.key, this.owner)) return json(403, { ok: false });
      this.tries.delete('o' + ip); this.tries.delete('o all'); const n = Math.max(0, Math.min(500, m.n | 0)); if (n) this.log(`[shop] ${n} codes made on the owner's page`); return json(200, { ok: true, codes: this.make(n), count: this.count, test: this.kind === TRIAL });
    }
    return json(404, { ok: false });
  }
  stop() { clearInterval(this.timer); this.tell(); }
}
