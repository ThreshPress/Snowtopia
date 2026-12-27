// Minimal RFC 6455 WebSocket server (text frames, ping/pong, close, fragmentation).
// Zero dependencies so deploys are fast and nothing needs installing.
import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const MAX_FRAME = 64 * 1024;

export class WsConnection extends EventEmitter {
  constructor(socket, ip) {
    super();
    this.socket = socket; this.ip = ip; this.buf = Buffer.alloc(0); this.frag = null; this.open = true; this.alive = true;
    socket.setNoDelay(true);
    socket.on('data', (d) => this.onData(d));
    socket.on('close', () => this.closed());
    socket.on('error', () => this.closed());
  }
  onData(d) {
    this.buf = this.buf.length ? Buffer.concat([this.buf, d]) : d;
    if (this.buf.length > MAX_FRAME * 2) return this.close(1009, 'too big');
    while (this.open) {
      if (this.buf.length < 2) return;
      const b0 = this.buf[0], b1 = this.buf[1];
      const fin = (b0 & 0x80) !== 0, op = b0 & 0x0f, masked = (b1 & 0x80) !== 0;
      let len = b1 & 0x7f, off = 2;
      if (len === 126) { if (this.buf.length < 4) return; len = this.buf.readUInt16BE(2); off = 4; }
      else if (len === 127) { if (this.buf.length < 10) return; const hi = this.buf.readUInt32BE(2); len = this.buf.readUInt32BE(6); if (hi) return this.close(1009, 'too big'); off = 10; }
      if (len > MAX_FRAME) return this.close(1009, 'too big');
      if (!masked) return this.close(1002, 'unmasked');
      if (this.buf.length < off + 4 + len) return;
      const mask = this.buf.subarray(off, off + 4);
      const payload = Buffer.from(this.buf.subarray(off + 4, off + 4 + len));
      for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i & 3];
      this.buf = this.buf.subarray(off + 4 + len);
      if (op === 0x8) { this.close(1000); return; }
      if (op === 0x9) { this.frame(0xA, payload); continue; }
      if (op === 0xA) { this.alive = true; continue; }
      if (op === 0x1 || op === 0x2) { if (fin) this.emit('message', payload.toString('utf8')); else this.frag = [payload]; continue; }
      if (op === 0x0 && this.frag) { this.frag.push(payload); if (fin) { const all = Buffer.concat(this.frag); this.frag = null; if (all.length > MAX_FRAME) return this.close(1009); this.emit('message', all.toString('utf8')); } continue; }
    }
  }
  frame(op, data) {
    if (!this.open) return;
    if (this.socket.writableLength > 1 << 20) { this.open = false; this.socket.destroy(); this.finish(); return; } // (a megabyte behind: they've gone, and only the memory's left. The game joins again by itself)
    const len = data.length;
    let head;
    if (len < 126) head = Buffer.from([0x80 | op, len]);
    else if (len < 65536) { head = Buffer.alloc(4); head[0] = 0x80 | op; head[1] = 126; head.writeUInt16BE(len, 2); }
    else { head = Buffer.alloc(10); head[0] = 0x80 | op; head[1] = 127; head.writeUInt32BE(0, 2); head.writeUInt32BE(len, 6); }
    try { this.socket.write(Buffer.concat([head, data])); } catch (e) { this.closed(); }
  }
  send(str) { this.frame(0x1, Buffer.from(str, 'utf8')); }
  ping() { this.alive = false; this.frame(0x9, Buffer.alloc(0)); }
  close(code = 1000, reason = '') {
    if (!this.open) return;
    const b = Buffer.alloc(2 + Buffer.byteLength(reason)); b.writeUInt16BE(code, 0); b.write(reason, 2);
    this.frame(0x8, b);
    this.open = false;
    setTimeout(() => { try { this.socket.destroy(); } catch (e) { /* ignore */ } }, 100);
    this.finish();
  }
  closed() { this.open = false; this.finish(); }
  finish() { if (this._emitted) return; this._emitted = true; this.emit('close'); }
}

// Perform the HTTP upgrade handshake. Returns a WsConnection or null.
export function acceptUpgrade(req, socket, head) {
  const key = req.headers['sec-websocket-key'];
  if (!key || (req.headers.upgrade || '').toLowerCase() !== 'websocket') { socket.destroy(); return null; }
  const accept = crypto.createHash('sha1').update(key + GUID).digest('base64');
  socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + accept + '\r\n\r\n');
  const ip = (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket.remoteAddress;
  const c = new WsConnection(socket, ip);
  if (head && head.length) c.onData(head);
  return c;
}
