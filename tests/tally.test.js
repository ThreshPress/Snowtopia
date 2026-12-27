// Anonymous counts and problem notes (v0.47): only words on the list, only totals, nothing about who; kept through a nap; and a
// note about a problem never carries an address, a code or a save.
import test from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import { COUNTS, countDay, scrub } from '../shared/tally.js';
import { Tally } from '../server/tally.js';
import { KV } from '../server/kv.js';
import { QUESTS } from '../shared/content/quests.js';
import { visitWords, device } from '../client/js/net/counts.js';

const T0 = Date.parse('2026-12-27T18:00:00Z');
const make = (env = {}, o = {}) => { const said = [], t = new Tally(env, { now: () => T0, log: (s) => said.push(s), ...o }); clearInterval(t.timer); t.said = said; return t; };
const ask = (t, url, { method = 'POST', body = '', ip = '1.1.1.1' } = {}) => new Promise((ok) => {
  const on = {}, req = { url, method, setEncoding() {}, on: (k, f) => { on[k] = f; return req; }, destroy() {} }, res = { writeHead(st, h) { this.st = st; this.h = h; }, end(b) { ok({ st: this.st, h: this.h, body: b ? b.toString() : '' }); } };
  if (!t.handle(req, res, ip, () => 'body{}')) return ok(null); if (on.data) on.data(body); if (on.end) on.end();
});

test('a count is a word on the list, and all that comes of it is a total', async () => {
  const t = make(); assert.equal((await ask(t, '/api/count', { body: 'open first phone play play' })).st, 204); assert.equal((await ask(t, '/api/count', { body: 'open', ip: '2.2.2.2' })).st, 204);
  assert.deepEqual(t.day('2026-12-27'), { open: 2, first: 1, phone: 1, play: 1 }); assert.equal((await ask(t, '/api/count', { body: 'Ava constructor __proto__ toString {"id":7}' })).st, 400); assert.deepEqual(Object.keys(t.day()), ['open', 'first', 'phone', 'play']);
  t.tell(); assert.match(t.said.at(-1), /open 2, first 1, play 1, phone 1/); assert.ok(!t.said.join().includes('2.2.2.2'), 'no addresses in the log'); assert.ok(!JSON.stringify([...t.days]).includes('1.1'), 'nor in what is kept');
  for (const q of Object.keys(QUESTS)) assert.ok(COUNTS['q_' + q], q); for (const [k, v] of Object.entries(COUNTS)) { assert.match(k, /^\w{1,20}$/); assert.ok(v.length < 60, v); }
  let st = 0; for (let i = 0; i < 100; i++) st = (await ask(t, '/api/count', { body: 'open', ip: '3.3.3.3' })).st; assert.equal(st, 429, 'and nobody can flood it');
});

test('a problem note: the same one twice is one with a 2, and what could be somebody\'s is taken out', async () => {
  const t = make(), body = JSON.stringify({ v: '0.47.0', m: 'Cannot read x of null at https://snow.example/?join=ABCD', s: 'TypeError\n  at a (https://snow.example/app.js?v=12:1:4567)\n  at b (https://snow.example/app.js?v=12:1:99)', w: 'title', d: 'iOS 26, Safari 26', name: 'Ava' });
  for (let i = 0; i < 2; i++) assert.equal((await ask(t, '/api/oops', { body })).st, 204); assert.equal(t.oops.size, 1); const e = [...t.oops.values()][0]; assert.equal(e.n, 2); assert.ok(!/ABCD|snow\.example|Ava/.test(JSON.stringify(e)), JSON.stringify(e)); assert.match(e.s, /app\.js:1:4567/);
  assert.equal(t.said.filter((s) => s.startsWith('[report]')).length, 1, 'in the log once'); assert.equal((await ask(t, '/api/oops', { body: 'nonsense' })).st, 400);
  assert.ok(!/SNOW-AB/i.test(scrub('code SNOW-ABCD-EFGH-JKMN-PQRS here', 200))); assert.equal(scrub('x'.repeat(500), 160).includes('x'.repeat(41)), false); assert.equal(scrub('blob:https://a.b/123 broke', 99), '[link] broke');
  for (let i = 0; i < 300; i++) t.note({ m: 'problem ' + i }); assert.ok(t.oops.size <= 100);
});

test('the page: only with a password set, and only for somebody who knows it', async () => {
  assert.equal(await ask(make(), '/counts', { method: 'GET' }), null); assert.equal((await ask(make(), '/api/counts', { body: '{"key":""}' })).st, 404); assert.equal(make({ OWNER_KEY: 'short' }).key, '');
  const t = make({ OWNER_KEY: 'a-long-password' }); t.add('open'); const p = await ask(t, '/counts', { method: 'GET' }); assert.equal(p.st, 200); assert.ok(!/\{\{/.test(p.body)); assert.equal(p.h['x-robots-tag'], 'noindex');
  assert.equal((await ask(t, '/api/counts', { body: '{"key":"wrong-password"}' })).st, 403); const r = JSON.parse((await ask(t, '/api/counts', { body: '{"key":"a-long-password"}' })).body); assert.deepEqual(r.days, [['2026-12-27', { open: 1 }]]); assert.equal(r.kept, false);
  let last; for (let i = 0; i < 12; i++) last = await ask(t, '/api/counts', { body: '{"key":"guess' + i + '"}', ip: '9.9.9.9' }); assert.equal(last.st, 429); assert.equal((await ask(make({ SHOP_OWNER: 'the-shop-password' }), '/counts', { method: 'GET' })).st, 200);
});

// a pretend Redis: enough of one to keep things in
const pretend = () => new Promise((ok) => {
  const H = {}, s = net.createServer((c) => { let b = ''; c.on('error', () => {}); c.on('data', (d) => { b += d; for (;;) { const m = /^\*(\d+)\r\n/.exec(b); if (!m) return; let i = m[0].length; const a = []; for (let k = 0; k < +m[1]; k++) { const q = /^\$(\d+)\r\n/.exec(b.slice(i)); if (!q || b.length < i + q[0].length + +q[1] + 2) return; i += q[0].length; a.push(b.slice(i, i + +q[1])); i += +q[1] + 2; } b = b.slice(i); const [op, key, f, v] = a, h = (H[key] ||= {});
    if (op === 'HINCRBY') { h[f] = String((+h[f] || 0) + +v); c.write(':' + h[f] + '\r\n'); } else if (op === 'HSETNX') { const n = f in h ? 0 : 1; if (n) h[f] = v; c.write(':' + n + '\r\n'); } else if (op === 'HGETALL') { const e = Object.entries(h).flat(); const o = '*' + e.length + '\r\n' + e.map((x) => '$' + Buffer.byteLength(x) + '\r\n' + x + '\r\n').join(''); c.write(o.slice(0, 9)); setTimeout(() => c.write(o.slice(9)), 2); if (o.length <= 9) c.write(''); } else c.write(op === 'EXPIRE' ? ':1\r\n' : '-ERR what?\r\n'); } }); });
  s.listen(0, () => ok({ H, url: 'redis://127.0.0.1:' + s.address().port, stop: () => s.close() }));
});
const until = async (f, ms = 3000) => { const t = Date.now(); while (!f()) { if (Date.now() - t > ms) throw new Error('waited too long: ' + f); await new Promise((r) => setTimeout(r, 10)); } };

test('with a store, a nap loses nothing: yesterday, today so far and the problems are all there after it', async () => {
  const R = await pretend(), one = make({}, { kv: new KV(R.url, { log: () => {} }) }); one.add('open'); one.add('play'); one.note({ v: '1', m: 'Oh no', s: 'at app.js:1:2' }); await until(() => one.ready); one.add('open'); await one.push();
  await until(() => R.H['snow:2026-12-27'] && R.H['snow:2026-12-27'].open === '2'); R.H['snow:2026-12-26'] = { open: '5', nonsense: '9' }; await one.stop();
  const two = make({}, { kv: new KV(R.url, { log: () => {} }) }); two.add('open'); await until(() => two.ready); assert.deepEqual(two.day('2026-12-27'), { open: 3, play: 1 }); assert.deepEqual(two.day('2026-12-26'), { open: 5 }); assert.equal([...two.oops.values()][0].n, 1); assert.match(two.said.join(), /last few days: 2026-12-26: open 5/);
  await until(() => R.H['snow:2026-12-27'].open === '3'); await two.stop(); R.stop();
  // and with the store gone, counting carries on
  const lost = make({}, { kv: new KV('redis://127.0.0.1:1', { log: () => {} }) }); assert.ok(lost.add('open')); await new Promise((r) => setTimeout(r, 50)); await lost.push(); assert.equal(lost.day().open, 1); await lost.stop();
});

test('"came back" is worked out on the device, from two dates', () => {
  const a = visitWords(null, '2026-12-20'); assert.deepEqual(a, { words: ['first'], keep: { f: '2026-12-20', l: '2026-12-20' } }); assert.deepEqual(visitWords(a.keep, '2026-12-20').words, []);
  const b = visitWords(a.keep, '2026-12-21'); assert.deepEqual(b.words, ['back', 'd1']); const c = visitWords(b.keep, '2026-12-28'); assert.deepEqual(c.words, ['back', 'd7']); assert.deepEqual(visitWords(c.keep, '2027-01-09').words, ['back'], 'a week is only counted once'); assert.deepEqual(visitWords({ f: 'x', l: {} }, '2026-12-20').words, ['first']);
  assert.equal(countDay(Date.parse('2026-12-28T09:59:00Z')), '2026-12-27'); assert.equal(countDay(Date.parse('2026-12-28T10:01:00Z')), '2026-12-28');
  assert.equal(device('Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1'), 'iOS 26, Safari 26'); assert.equal(device('Mozilla/5.0 (Linux; Android 16; SM-S938U) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36'), 'Android 16, Chrome 143', 'the model of the phone isn\'t sent');
});
