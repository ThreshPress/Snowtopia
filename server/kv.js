// A very small Redis client (v0.47), so the counts outlast a nap: Render's free machine forgets everything when it sleeps, and a
// free Render Key Value keeps the totals next door. Just what tally.js needs, no dependency, and it never throws: if the
// other end isn't there, the counts carry on in memory and it tries again.
import net from 'node:net';
import tls from 'node:tls';

export class KV {
  constructor(url, o = {}) { this.u = new URL(url); this.log = o.log || console.log; this.wait = []; this.buf = Buffer.alloc(0); this.up = false; this.dial = o.dial || ((u) => (u.protocol === 'rediss:' ? tls.connect({ host: u.hostname, port: +u.port || 6379, servername: u.hostname }) : net.connect(+u.port || 6379, u.hostname))); this.open(); }
  open() {
    if (this.shut) return; const s = this.s = this.dial(this.u); s.setTimeout && s.setTimeout(0);
    s.on(this.u.protocol === 'rediss:' ? 'secureConnect' : 'connect', () => { this.up = true; this.back = 1000; if (this.u.password) this.raw(['AUTH', ...(this.u.username ? [decodeURIComponent(this.u.username)] : []), decodeURIComponent(this.u.password)]).catch((e) => this.say(e)); if (this.onup) this.onup(); });
    s.on('data', (d) => { this.buf = this.buf.length ? Buffer.concat([this.buf, d]) : d; for (;;) { const r = this.read(0); if (!r) break; this.buf = this.buf.subarray(r[1]); const w = this.wait.shift(); if (w) (r[0] instanceof Error ? w[1] : w[0])(r[0]); } });
    s.on('error', (e) => this.say(e)); s.on('close', () => { this.up = false; this.buf = Buffer.alloc(0); for (const w of this.wait.splice(0)) w[1](new Error('closed')); if (!this.shut) { this.t = setTimeout(() => this.open(), this.back = Math.min(60000, (this.back || 1000) * 2)); this.t.unref && this.t.unref(); } });
    if (s.unref) s.unref();
  }
  say(e) { if (this.said !== e.message) { this.said = e.message; this.log('[tally] store: ' + e.message); } }
  // one answer from the front of what's arrived -> [value, where it ends], or null if it isn't all here
  read(i) {
    const B = this.buf, e = B.indexOf('\r\n', i); if (e < 0) return null; const k = B[i], line = B.toString('utf8', i + 1, e), n = +line; let p = e + 2;
    if (k === 43) return [line, p]; if (k === 45) return [new Error(line), p]; if (k === 58) return [n, p];
    if (k === 36) { if (n < 0) return [null, p]; if (B.length < p + n + 2) return null; return [B.toString('utf8', p, p + n), p + n + 2]; }
    if (k === 42) { const out = []; for (let j = 0; j < n; j++) { const r = this.read(p); if (!r) return null; out.push(r[0]); p = r[1]; } return [out, p]; }
    return [new Error('strange answer'), B.length];
  }
  raw(args) { return new Promise((ok, no) => { if (!this.up) return no(new Error('not connected')); this.wait.push([ok, no]); this.s.write('*' + args.length + '\r\n' + args.map((a) => { a = String(a); return '$' + Buffer.byteLength(a) + '\r\n' + a + '\r\n'; }).join('')); }); }
  async hash(key) { const a = await this.raw(['HGETALL', key]), o = {}; for (let i = 0; i + 1 < a.length; i += 2) o[a[i]] = a[i + 1]; return o; }
  stop() { this.shut = true; clearTimeout(this.t); if (this.s) this.s.end(); }
}
