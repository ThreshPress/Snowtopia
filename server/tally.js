// Counting, and hearing about problems (v0.47), the server's side.
//
//   - POST /api/count: words from the list in shared/tally.js. They're added to the day's totals and forgotten: not who, not from
//     where, not even whether two came from the same place. (The internet address is only used, like everywhere, to stop floods.)
//   - POST /api/oops: "this went wrong, at this line". The same problem twice is one problem with a 2 next to it.
//   - Totals go in the log every ten minutes when they've changed, and when the server stops. With KV_URL set (a free Render Key
//     Value will do) they're kept there too, day by day, so a nap doesn't lose them.
//   - /counts shows them to whoever knows OWNER_KEY (or SHOP_OWNER). With neither set there's no such page.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { COUNTS, countDay, scrub } from '../shared/tally.js';
import { KV } from './kv.js';

const PAGES = path.join(path.dirname(fileURLToPath(import.meta.url)), 'pages');
const same = (a, b) => crypto.timingSafeEqual(crypto.createHash('sha256').update(String(a)).digest(), crypto.createHash('sha256').update(String(b)).digest());
const KEEP = 60, MANY = 100; // days kept in memory; different problems remembered

export class Tally {
  constructor(env = process.env, o = {}) {
    this.now = o.now || (() => Date.now()); this.log = o.log || console.log; this.days = new Map(); this.new = new Map(); this.oops = new Map(); this.tries = new Map(); this.dirty = false;
    this.key = String(env.OWNER_KEY || env.SHOP_OWNER || '').trim(); if (this.key && this.key.length < 10) { this.log('[tally] OWNER_KEY needs ten letters or more: no /counts page'); this.key = ''; }
    if (o.kv) this.kv = o.kv; else if (/^rediss?:\/\//.test(env.KV_URL || '')) this.kv = new KV(env.KV_URL, { log: this.log });
    if (this.kv) { this.kv.onup = () => this.recall(); if (this.kv.up) this.recall(); }
    this.timer = setInterval(() => this.tell(), o.every || 600000); this.timer.unref();
  }
  day(d = countDay(this.now())) { let m = this.days.get(d); if (!m) { this.days.set(d, m = {}); if (this.days.size > KEEP) this.days.delete([...this.days.keys()].sort()[0]); } return m; }
  add(k, n = 1) { if (!Object.hasOwn(COUNTS, k)) return false; const d = countDay(this.now()), m = this.day(d); m[k] = (m[k] | 0) + n; this.dirty = true; const N = this.new.get(d) || {}; N[k] = (N[k] | 0) + n; this.new.set(d, N); this.soon(); return true; }
  note(o) {
    const v = scrub(o.v, 12), m = scrub(o.m, 160), s = scrub(o.s, 700), w = scrub(o.w, 20), d = scrub(o.d, 40); if (!m) return false;
    const id = crypto.createHash('sha1').update(v + m + (s.split('\n')[0] || '')).digest('hex').slice(0, 10); let e = this.oops.get(id);
    if (!e) { if (this.oops.size >= MANY) return false; e = { id, v, m, s, w, d, n: 0, day: countDay(this.now()) }; this.oops.set(id, e); this.log(`[report] ${id} v${v} ${w} (${d}): ${m}${s ? ' | ' + s.replace(/\n\s*/g, ' < ') : ''}`); }
    e.n++; e.fresh = (e.fresh | 0) + 1; this.dirty = true; this.soon(); return true;
  }
  // over to the store, a few seconds after something's changed. Only what's new: two servers can't undo each other
  soon() { if (!this.kv || this.t) return; this.t = setTimeout(() => { this.t = null; this.push(); }, 4000); this.t.unref(); }
  async push() {
    if (!this.kv || !this.kv.up || !this.ready) return; const N = this.new, W = []; this.new = new Map();
    for (const [d, m] of N) { const back = (e) => { const q = this.new.get(d) || {}; q[e] = (q[e] | 0) + m[e]; this.new.set(d, q); }; for (const k in m) W.push(this.kv.raw(['HINCRBY', 'snow:' + d, k, m[k]]).catch(() => back(k))); W.push(this.kv.raw(['EXPIRE', 'snow:' + d, 34560000]).catch(() => {})); }
    for (const e of this.oops.values()) if (e.fresh) { const n = e.fresh; e.fresh = 0; const { id, v, m, s, w, d, day } = e; W.push(this.kv.raw(['HINCRBY', 'snow:oops:n', id, n]).catch(() => { e.fresh += n; }), this.kv.raw(['HSETNX', 'snow:oops', id, JSON.stringify({ v, m, s, w, d, day })]).catch(() => {})); }
    await Promise.all(W);
  }
  // what the store remembers, on starting up
  async recall() {
    if (this.ready) { this.push(); return; } if (this.asking) return; this.asking = true;
    try {
      for (let i = 0; i < 30; i++) { const d = countDay(this.now() - i * 864e5), h = await this.kv.hash('snow:' + d), keys = Object.keys(h).filter((k) => Object.hasOwn(COUNTS, k)); if (!keys.length) continue; const m = this.day(d), N = this.new.get(d) || {}; for (const k of keys) m[k] = (+h[k] | 0) + (N[k] | 0); }
      const n = await this.kv.hash('snow:oops:n'), o = await this.kv.hash('snow:oops'); for (const id of Object.keys(o).slice(-MANY)) { let q; try { q = JSON.parse(o[id]); } catch (e) { continue; } const have = this.oops.get(id); if (have) have.n += +n[id] | 0; else this.oops.set(id, { id, ...q, n: +n[id] | 0, fresh: 0 }); }
      const L = [...this.days.keys()].sort().slice(-7); if (L.length) this.log('[tally] the last few days: ' + L.map((d) => this.line(d)).join(' || ')); this.ready = true;
    } catch (e) { this.log('[tally] store: ' + e.message); this.ready = e.message !== 'closed' && e.message !== 'not connected'; } this.asking = false; if (this.ready) this.push();
  }
  line(d) { const m = this.days.get(d) || {}; return d + ': ' + (Object.keys(COUNTS).filter((k) => m[k]).map((k) => k + ' ' + m[k]).join(', ') || 'nobody yet'); }
  tell() { if (!this.dirty) return; this.dirty = false; this.log('[tally] ' + this.line(countDay(this.now()))); const o = [...this.oops.values()].filter((e) => e.n > 1); if (o.length) this.log('[report] so far: ' + o.map((e) => e.id + ' ×' + e.n).join(', ')); }
  limited(k, max) { const now = this.now(), a = (this.tries.get(k) || []).filter((t) => now - t < 600000); a.push(now); this.tries.set(k, a.slice(-200)); if (this.tries.size > 5000) for (const [q, v] of this.tries) if (now - v[v.length - 1] > 600000) this.tries.delete(q); return a.length > max; }

  // takes a request if it's one of ours (returns true)
  handle(req, res, ip, style) {
    const p = String(req.url || '/').split('?')[0], H = { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }, json = (st, o) => { const b = Buffer.from(JSON.stringify(o)); res.writeHead(st, { ...H, 'content-type': 'application/json', 'content-length': b.length }); res.end(b); };
    if (p === '/counts' && this.key && (req.method === 'GET' || req.method === 'HEAD')) { const b = Buffer.from(fs.readFileSync(path.join(PAGES, 'counts.html'), 'utf8').replace('{{style}}', () => style())); res.writeHead(200, { ...H, 'content-type': 'text/html; charset=utf-8', 'content-length': b.length, 'x-robots-tag': 'noindex', 'referrer-policy': 'no-referrer', 'x-frame-options': 'DENY', 'content-security-policy': "default-src 'none'; img-src 'self'; font-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" }); res.end(req.method === 'HEAD' ? undefined : b); return true; }
    if (req.method !== 'POST' || !['/api/count', '/api/oops', '/api/counts'].includes(p)) return false;
    let s = '', dead = false; req.setEncoding('utf8'); req.on('data', (d) => { if (dead) return; s += d; if (s.length > 2000) { dead = true; json(413, { ok: false }); req.destroy(); } });
    req.on('end', () => {
      if (dead) return; const none = (st = 204) => { res.writeHead(st, H); res.end(); };
      if (p === '/api/count') { if (this.limited('c' + ip, 90)) return none(429); let n = 0; for (const k of new Set(s.split(/\s+/).slice(0, 60))) if (this.add(k)) n++; return none(n ? 204 : 400); }
      let m = null; try { m = JSON.parse(s); } catch (e) { m = null; } if (!m || typeof m !== 'object') return none(400);
      if (p === '/api/oops') { if (this.limited('o' + ip, 12) || this.limited('o all', 180)) return none(429); return none(this.note(m) ? 204 : 400); }
      if (!this.key) return none(404); if (this.limited('k' + ip, 10) || this.limited('k all', 60)) return json(429, { ok: false, slow: true }); if (typeof m.key !== 'string' || !same(m.key, this.key)) return json(403, { ok: false }); this.tries.delete('k' + ip); this.tries.delete('k all');
      const D = [...this.days.keys()].sort().reverse().slice(0, 31); json(200, { ok: true, names: COUNTS, days: D.map((d) => [d, this.days.get(d)]), oops: [...this.oops.values()].sort((a, b) => b.n - a.n).slice(0, 30).map(({ id, v, m: q, s: t, w, d, n, day }) => ({ id, v, m: q, s: t, w, d, n, day })), kept: !!(this.kv && this.kv.up) });
    });
    return true;
  }
  stop() { clearInterval(this.timer); this.tell(); return this.push().catch(() => {}).then(() => this.kv && this.kv.stop()); }
}
