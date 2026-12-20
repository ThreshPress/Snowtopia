// Transports all speak the same message protocol to a Room.
//  LocalTransport  - runs the authoritative Room in this browser tab (solo play, offline).
//  WsTransport     - talks to the Node server over WebSocket (online rooms, room codes).
import { Room } from '../../../shared/sim/Room.js';
import { TICK_RATE } from '../../../shared/constants.js';

export class LocalTransport {
  constructor({ mode, bots, hello, botLevel, oneMatch }) {
    this.kind = 'local';
    this.inbox = []; this.outbox = []; this.acc = 0;
    this.room = new Room({ mode, bots, botLevel, oneMatch, code: 'SOLO', send: (to, msg) => { if (to === 'me') this.inbox.push(JSON.stringify(msg)); } });
    this.room.join('me', hello);
    this.onMessage = () => {}; this.onStatus = () => {};
  }
  send(m) { this.outbox.push(JSON.stringify(m)); }
  update(dt) {
    for (const m of this.outbox) this.room.message('me', JSON.parse(m));
    this.outbox.length = 0;
    this.acc += Math.min(dt, 0.25);
    const step = 1 / TICK_RATE;
    while (this.acc >= step) { this.room.tick(step); this.acc -= step; }
    const box = this.inbox; this.inbox = [];
    for (const m of box) this.onMessage(JSON.parse(m));
  }
  close() {}
}

export class WsTransport {
  constructor(url, first) {
    this.kind = 'ws';
    this.url = url; this.first = first;
    this.queue = []; this.inbox = [];
    this.onMessage = () => {}; this.onStatus = () => {};
    this.resume = null; this.closed = false; this.retries = 0;
    this.connect(first);
  }
  connect(msg) {
    let ws;
    try { ws = new WebSocket(this.url); } catch (e) { this.onStatus({ state: 'error', msg: 'Could not connect' }); return; }
    this.ws = ws;
    ws.onopen = () => { this.retries = 0; ws.send(JSON.stringify(msg)); for (const q of this.queue) ws.send(q); this.queue = []; this.onStatus({ state: 'open' }); };
    ws.onmessage = (e) => {
      let m; try { m = JSON.parse(e.data); } catch (err) { return; }
      if (m.t === 'welcome') this.resume = { t: 'resume', code: m.code, token: m.token, id: m.you };
      this.inbox.push(m);
    };
    ws.onclose = () => {
      if (this.closed) return;
      if (this.resume && this.retries < 12) {
        this.retries++;
        this.onStatus({ state: 'reconnecting', n: this.retries });
        setTimeout(() => { if (!this.closed) this.connect(this.resume); }, Math.min(4000, 500 * this.retries));
      } else this.onStatus({ state: 'closed' });
    };
    ws.onerror = () => {};
  }
  send(m) {
    const s = JSON.stringify(m);
    if (this.ws && this.ws.readyState === 1) this.ws.send(s);
    else if (m.t !== 'st' && this.queue.length < 50) this.queue.push(s);
  }
  update() { const box = this.inbox; this.inbox = []; for (const m of box) this.onMessage(m); }
  close() { this.closed = true; try { this.ws && this.ws.close(); } catch (e) { /* ignore */ } }
}

export function serverUrl() {
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  return proto + '//' + location.host + '/ws';
}
