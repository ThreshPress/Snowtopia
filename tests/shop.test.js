// The Family Pack's shop (v0.46): off unless it's set up; codes prove themselves; only a paid payment gets one; the server says
// who has a pack, whatever the game claims; and a child never meets any of it.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { Shop } from '../server/shop.js';
import { Room } from '../shared/sim/Room.js';
import { COSMETICS, LOOT, POOLS } from '../shared/content/items.js';
import { PETS } from '../shared/content/characters.js';
import { ACHIEVEMENTS } from '../shared/content/progression.js';
import { randomFamilyCode } from '../shared/content/family.js';
import { PACK_LOOKS, PACK_PETS, PACK_OUTFIT, PACK_PET, packList, tidyCode } from '../shared/content/pack.js';

const quiet = { log: () => {} }, ENV = { SHOP_SECRET: 'x'.repeat(40), SHOP_LINK: 'https://buy.stripe.com/abc123', SHOP_PRICE: '$6.99', SHOP_CONTACT: 'hello@example.com', SHOP_SELLER: 'Test <b>Seller</b>', SHOP_OWNER: 'a-long-password' };
const shop = (e = {}, o = {}) => { const s = new Shop({ ...ENV, ...e }, { ...quiet, ...o }); clearInterval(s.timer); return s; };
// asks a shop something without a network
const ask = (s, url, { method = 'GET', body, ip = '1.1.1.1' } = {}) => new Promise((ok) => {
  const on = {}, req = { url, method, on: (k, f) => { on[k] = f; return req; }, resume() {}, destroy() {} }, res = { writeHead(st, h) { this.st = st; this.h = h; }, end(b) { ok({ st: this.st, h: this.h, body: b ? b.toString() : '' }); } };
  if (!s.handle(req, res, ip)) return ok(null); if (body !== undefined && on.data) { on.data(typeof body === 'string' ? body : JSON.stringify(body)); } if (on.end) on.end();
});

test('not set up: there is no shop. Half set up: still none, and the log says what is missing', async () => {
  const none = shop({ SHOP_SECRET: '', SHOP_LINK: '', SHOP_PRICE: '', SHOP_CONTACT: '' }); assert.equal(none.on, false); assert.equal(none.info(), undefined);
  for (const u of ['/family-pack', '/terms', '/thanks?session_id=cs_live_abcdefgh', '/shopkeeper']) assert.equal(await ask(none, u), null, u);
  // (what the game knows about people is always there to read; the part about buying isn't)
  const pv = await ask(none, '/privacy'); assert.equal(pv.st, 200); assert.match(pv.body, /What we count/); assert.ok(!/Family Pack|\{\{|Draft/.test(pv.body)); assert.match((await ask(shop(), '/privacy')).body, /If a grown-up buys the Family Pack/); assert.match((await ask(shop(), '/privacy')).body, /hello@example\.com/);
  assert.equal((await ask(none, '/api/shop/redeem', { method: 'POST', body: { code: 'x' } })).st, 404);
  const said = []; const half = new Shop({ ...ENV, SHOP_PRICE: '' }, { log: (t) => said.push(t) }); assert.equal(half.on, false); assert.match(said[0], /SHOP_PRICE/); assert.ok(!said[0].includes('x'.repeat(10)), 'never the secret');
  assert.equal(shop({ SHOP_LINK: 'http://not-secure.example' }).on, false); assert.equal(shop({ SHOP_LINK: 'javascript:alert(1)' }).on, false); assert.equal(shop({ SHOP_SECRET: 'short' }).on, false);
  const d = await ask(none, '/family-pack?preview'); assert.equal(d.st, 200); assert.match(d.body, /Not on sale yet/); assert.equal(d.h['x-robots-tag'], 'noindex'); assert.ok(!/\{\{/.test(d.body), 'nothing left to fill in');
});

test('codes: every one made works, however it is typed; made-up, altered, other shops\' and cancelled ones don\'t', () => {
  const s = shop(), codes = s.make(300); assert.equal(new Set(codes).size, 300);
  for (const c of codes) { assert.match(c, /^SNOW(-[0-9A-HJKMNP-TV-Z]{4}){4}$/); assert.ok(s.valid(c)); }
  const c = codes[0], bare = c.slice(5).replace(/-/g, ''); for (const t of [c.toLowerCase(), ' ' + c.replace(/-/g, ' ') + ' ', bare, 'snow' + bare, c.replace(/0/g, 'O').replace(/1/g, 'l')]) assert.ok(s.valid(t), t);
  // any one character changed is no good
  for (let i = 0; i < 16; i++) for (const q of 'Z7') { const w = [...bare]; if (w[i] === q) continue; w[i] = q; assert.ok(!s.valid('SNOW-' + w.join('')), i + q); }
  let hit = 0; for (let i = 0; i < 20000; i++) { const w = Array.from({ length: 16 }, () => '0123456789ABCDEFGHJKMNPQRSTVWXYZ'[Math.floor(Math.random() * 32)]).join(''); if (s.valid(w)) hit++; } assert.equal(hit, 0);
  assert.ok(!shop({ SHOP_SECRET: 'y'.repeat(40) }).valid(c)); assert.ok(!shop({ SHOP_REVOKED: `${codes[1]}, ${c.toLowerCase()}` }).valid(c)); assert.ok(shop({ SHOP_REVOKED: codes[1] }).valid(c));
  for (const j of [null, undefined, 5, {}, [], '', 'SNOW', 'x'.repeat(5000), '💩'.repeat(8)]) assert.equal(s.valid(j), false);
  // a code made with test payments on stops when they go off
  const t = shop({ STRIPE_KEY: 'rk_test_1' }), tc = t.make(1)[0]; assert.ok(t.valid(tc)); assert.ok(!s.valid(tc)); assert.ok(t.valid(c), 'real ones always work');
});

test('the thank-you page: a code only for a payment Stripe says was made, always the same one, never a stack trace', async () => {
  const S = { cs_live_paidpaid1: { mode: 'payment', payment_status: 'paid', payment_link: 'plink_1' }, cs_live_freefree1: { mode: 'payment', payment_status: 'no_payment_required', payment_link: 'plink_1' }, cs_live_waiting11: { mode: 'payment', payment_status: 'unpaid', payment_link: 'plink_1' }, cs_live_othershop: { mode: 'payment', payment_status: 'paid', payment_link: 'plink_2' }, cs_live_subscribe: { mode: 'subscription', payment_status: 'paid' } }; let auth = '', down = false;
  const fake = async (u, o) => { if (down) throw new Error('no network'); auth = o.headers.authorization; const id = u.split('/').pop(); return S[id] ? { ok: true, status: 200, json: async () => ({ id, ...S[id] }) } : { ok: false, status: 404, json: async () => ({}) }; };
  const s = shop({ STRIPE_KEY: 'rk_live_k', SHOP_STRIPE_LINK_ID: 'plink_1' }, { fetch: fake }), at = (id) => ask(s, '/thanks?session_id=' + id);
  const a = await at('cs_live_paidpaid1'), code = /SNOW(-\w{4}){4}/.exec(a.body)[0]; assert.equal(auth, 'Bearer rk_live_k'); assert.ok(s.valid(code)); assert.equal(/SNOW(-\w{4}){4}/.exec((await at('cs_live_paidpaid1')).body)[0], code); assert.ok(a.body.includes('/#pass=' + code)); assert.equal(a.h['cache-control'], 'no-store'); assert.equal(s.count.paid, 1, 'opened twice, sold once');
  assert.ok(!a.body.includes('rk_live') && !a.body.includes('x'.repeat(10))); assert.notEqual(/SNOW(-\w{4}){4}/.exec((await at('cs_live_freefree1')).body)[0], code);
  for (const id of ['cs_live_waiting11', 'cs_live_othershop', 'cs_live_subscribe', 'cs_live_notthere1', '', '../../v1/customers', 'cs_live_a%2F..%2Fx', '<script>alert(1)</script>']) { const r = await at(id); assert.ok(!/SNOW-\w/.test(r.body), id); assert.ok(!r.body.includes('<script>alert'), id); }
  assert.match((await at('cs_live_waiting11')).body, /still going through/); down = true; const d = await at('cs_live_paidpaid1'); assert.equal(d.st, 503); assert.match(d.body, /payment is safe/); assert.ok(!/no network/.test(d.body));
  // the buyer sees who's selling, safely written
  assert.ok(a.body.includes('Test &lt;b&gt;Seller&lt;/b&gt;'));
});

test('using a code, the owner\'s page, and somebody trying lots', async () => {
  let now = 1e6; const s = shop({}, { now: () => now }), c = s.make(1)[0], post = (w, body, ip) => ask(s, '/api/shop/' + w, { method: 'POST', body, ip }).then((r) => ({ st: r.st, ...JSON.parse(r.body || '{}') }));
  assert.deepEqual(await post('redeem', { code: c.toLowerCase() }), { st: 200, ok: true, code: c }); assert.equal((await post('redeem', { code: 'SNOW-1111-1111-1111-1111' })).ok, false);
  for (const b of ['', '{', 'null', '[]', '"x"', '{"code":{"a":1}}']) assert.equal((await post('redeem', b, '2.2.2.' + b.length)).ok, false);
  for (let i = 0; i < 12; i++) await post('redeem', { code: 'no' }, '9.9.9.9'); const r = await post('redeem', { code: c }, '9.9.9.9'); assert.equal(r.st, 429); assert.ok(r.slow); now += 601000; assert.ok((await post('redeem', { code: c }, '9.9.9.9')).ok, 'and ten minutes later it\'s fine');
  const o = await post('codes', { key: ENV.SHOP_OWNER, n: 5 }, '3.3.3.3'); assert.equal(o.codes.length, 5); assert.ok(o.codes.every((q) => s.valid(q))); assert.equal(o.count.redeemed, 2); assert.equal((await post('codes', { key: ENV.SHOP_OWNER, n: 1e9 }, '3.3.3.3')).codes.length, 500);
  assert.equal((await post('codes', { key: 'guess', n: 5 }, '4.4.4.4')).st, 403); for (let i = 0; i < 40; i++) await post('codes', { key: 'guess' + i }, '5.5.5.' + i); assert.equal((await post('codes', { key: 'guess' }, '6.6.6.6')).st, 429, 'however many places they come from');
  assert.equal((await ask(shop({ SHOP_OWNER: '' }), '/api/shop/codes', { method: 'POST', body: { key: '', n: 5 } })).st, 404); assert.equal(await ask(shop({ SHOP_OWNER: '' }), '/shopkeeper'), null);
  assert.equal((await ask(s, '/api/shop/redeem', { method: 'POST', body: 'x'.repeat(2000) })).st, 413);
});

test('looks only, and nothing in it can be won, found or bought with coins', () => {
  assert.equal(packList().length, 14); assert.equal(PACK_LOOKS.length + PACK_PETS.length, 14); for (const id of PACK_LOOKS) { const c = COSMETICS[id]; assert.ok(['hat', 'scarf', 'trail', 'fin', 'ride', 'title'].includes(c.slot)); assert.ok(!c.price && !c.level, id); assert.deepEqual(Object.keys(c).filter((k) => !['id', 'slot', 'name', 'unlock', 'pack', 'color', 'stripe', 'colors', 'fx'].includes(k)), []); }
  for (const [k, id] of Object.entries(PACK_OUTFIT)) assert.equal(COSMETICS[id].slot, k); assert.ok(PETS[PACK_PET].pack);
  const text = JSON.stringify([LOOT, POOLS, ACHIEVEMENTS]); for (const id of [...PACK_LOOKS, ...PACK_PETS]) assert.ok(!text.includes(`"${id}"`), id);
});

test('the Room: a pack\'s looks only with a pack, whatever the hello says', () => {
  const wear = { hat: 'hat_gingerhouse', scarf: 'scarf_red', trail: 'trail_gumdrop', ride: 'ride_ginger', title: 'title_toymaker', fin: 'fin_gumdrops' }, join = (h) => { const r = new Room({ mode: 'freeRoam', bots: 0, send() {} }); return [r, r.join('a', { name: 'A', char: 'jingle', cos: wear, pet: 'crumb', cosmetics: [...PACK_LOOKS, 'hat_party'], ...h })]; };
  for (const h of [{}, { pack: 1 }, { pack: 'true' }, { pass: 'SNOW-1111-1111-1111-1111' }]) { const [r, p] = join(h); assert.deepEqual(p.cos, { scarf: 'scarf_red' }); assert.equal(p.pet, null); r.message('a', { t: 'cos', cos: { ...wear, hat: 'hat_party' }, pet: 'truffle' }); assert.equal(p.cos.trail, undefined); assert.equal(p.cos.hat, 'hat_party'); assert.equal(p.pet, null); }
  const [r, p] = join({ pack: true, cosmetics: [] }); assert.deepEqual(p.cos, wear); assert.equal(p.pet, 'crumb'); assert.ok(!JSON.stringify(r.welcome(p)).includes('SNOW-'), 'and the code itself goes no further');
  const [, q] = join({ pet: 'constructor', cosmetics: ['constructor', '__proto__', 5, null], cos: { hat: 'constructor' } }); assert.equal(q.pet, null); assert.deepEqual(q.cos, {});
});

test('a real server: a real code dresses you, a claimed one doesn\'t, and somebody who has found everything can still join', async () => {
  const port = 4300 + Math.floor(Math.random() * 300), maker = shop(), code = maker.make(1)[0], srv = spawn(process.execPath, ['server/index.js'], { env: { ...process.env, ...ENV, PORT: String(port) } }); let out = ''; srv.stdout.on('data', (d) => { out += d; });
  try {
    for (let i = 0; i < 60 && !/listening/.test(out); i++) await new Promise((r) => setTimeout(r, 100)); const u = `http://localhost:${port}`, st = await (await fetch(u + '/api/status')).json(); assert.deepEqual(st.shop, { price: '$6.99', link: ENV.SHOP_LINK });
    const every = { cosmetics: Object.keys(COSMETICS), collected: Array.from({ length: 400 }, (_, i) => 'thing_number_' + i), quests: Object.fromEntries(Array.from({ length: 18 }, (_, i) => ['q' + i, { step: 5, n: 0, done: true, got: [] }])) };
    const join = (hello) => new Promise((ok, no) => { const w = new WebSocket(`ws://localhost:${port}/ws`), t = setTimeout(() => { w.close(); no(new Error('no answer')); }, 4000); w.onopen = () => w.send(JSON.stringify({ t: 'world', code: randomFamilyCode(), hello: { name: 'Zebedee', char: 'jingle', cos: { hat: 'hat_mug' }, pet: 'truffle', ...hello } })); w.onmessage = (e) => { const m = JSON.parse(e.data); if (m.t === 'welcome') { clearTimeout(t); w.close(); ok(m); } if (m.t === 'err') { clearTimeout(t); w.close(); no(new Error(m.msg)); } }; });
    const hatOf = (m) => { const me = m.you && typeof m.you === 'object' ? m.you : m.players.find((p) => p.id === (m.id || m.you)); return [me.cos.hat, me.pet]; };
    assert.deepEqual(hatOf(await join({ pass: code, ...every })), ['hat_mug', 'truffle']); assert.deepEqual(hatOf(await join({ pack: true, pass: 'SNOW-1111-1111-1111-1111' })), [undefined, null]);
    for (const [p, n] of [['/family-pack', 200], ['/privacy', 200], ['/terms', 200], ['/shopkeeper', 200], ['/pages/thanks.html', 404], ['/server/shop.js', 404], ['/img/pack.jpg', 200]]) assert.equal((await fetch(u + p)).status, n, p);
    for (const f of ['/', '/manifest.webmanifest']) assert.ok(!/no purchases/i.test(await (await fetch(u + f)).text()), f + ' tells the truth');
    assert.ok(!out.includes('Zebedee'), 'no names in the log'); assert.ok(!out.includes(ENV.SHOP_SECRET) && !out.includes(ENV.SHOP_OWNER));
  } finally { srv.kill(); }
});

test('the promise: the only files that talk about paying are the grown-ups\' ones', () => {
  const all = []; const walk = (d) => { for (const f of fs.readdirSync(d, { withFileTypes: true })) f.isDirectory() ? walk(d + '/' + f.name) : /\.js$/.test(f.name) && all.push(d + '/' + f.name); }; walk('client/js'); walk('shared');
  for (const f of all) { if (/ui\/shop\.js$|content\/pack\.js$/.test(f)) continue; const t = fs.readFileSync(f, 'utf8').replace(/\/\/.*$/gm, ''); assert.ok(!/buy it|payment|checkout|subscri/i.test(t), f); }
  assert.equal(tidyCode('snow o1l2 3456 789a bcde'), 'SNOW-0112-3456-789A-BCDE');
});
