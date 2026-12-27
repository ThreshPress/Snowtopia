// Anonymous counts and problem notes (v0.47). Words from the list in shared/tally.js go to our own server, which adds them up;
// nothing is sent that says who or which device, nothing goes to anybody else, and the switch in the grown-ups' corner stops it all.
// (Whether you've been here before is worked out on the device from two dates that never leave it.)
import { at } from './home.js';
import { countDay, scrub } from '../../../shared/tally.js';
import { VERSION } from '../../../shared/constants.js';
import { isTouchDevice } from '../engine/governor.js';

const post = (path, body) => { try { if (!(navigator.sendBeacon && navigator.sendBeacon(at(path), body))) fetch(at(path), { method: 'POST', body, keepalive: true }).catch(() => {}); } catch (e) { /* (never the player's problem) */ } };
const q = typeof location === 'undefined' ? '' : location.search;
export const DAYS = 'snowtopia.days';

// (kind of browser and system, by its big number only)
export function device(ua = navigator.userAgent) {
  const v = (r) => { const m = r.exec(ua); return m ? m[1] : ''; }, ios = v(/OS (\d+)[_\d]* like Mac/), an = v(/Android (\d+)/);
  const os = ios ? 'iOS ' + ios : an ? 'Android ' + an : /Macintosh/.test(ua) ? (navigator.maxTouchPoints > 1 ? 'iPad' : 'Mac') : /CrOS/.test(ua) ? 'ChromeOS' : /Windows/.test(ua) ? 'Windows' : 'other';
  const b = v(/Edg\/(\d+)/) ? 'Edge ' + v(/Edg\/(\d+)/) : v(/SamsungBrowser\/(\d+)/) ? 'Samsung ' + v(/SamsungBrowser\/(\d+)/) : v(/Firefox\/(\d+)/) ? 'Firefox ' + v(/Firefox\/(\d+)/) : v(/Chrome\/(\d+)/) ? 'Chrome ' + v(/Chrome\/(\d+)/) : v(/Version\/(\d+)/) ? 'Safari ' + v(/Version\/(\d+)/) : 'other';
  return os + ', ' + b;
}

// which words a visit starts with, going by the two dates kept here (pure: tests/tally.test.js). Saves today as the last one.
export function visitWords(kept, today) {
  const n = (d) => Math.round(Date.parse(d + 'T00:00:00Z') / 864e5), ok = kept && /^\d{4}-\d\d-\d\d$/.test(kept.f) && /^\d{4}-\d\d-\d\d$/.test(kept.l), out = [];
  if (!ok) return { words: ['first'], keep: { f: today, l: today } };
  if (kept.l !== today) { out.push('back'); const days = n(today) - n(kept.f); if (days === 1) out.push('d1'); if (days >= 7 && !kept.w) { out.push('d7'); kept = { ...kept, w: 1 }; } }
  return { words: out, keep: { ...kept, l: today } };
}

export class Counts {
  constructor(app) { this.app = app; this.q = []; this.once = new Set(); this.played = 0; this.notes = new Set(); addEventListener('pagehide', () => this.flush()); document.addEventListener('visibilitychange', () => { if (document.hidden) this.flush(); }); }
  // is this a copy of the game with a server behind it? (the one-file copy isn't)
  get home() { return !window.__SNOWTOPIA_SINGLE_FILE__ && /^https?:$/.test(location.protocol); }
  // (test pages only when they ask, `&count`; never the one-file copy, which has no server; and a browser that says "don't" is listened to)
  get on() { return this.home && (!/[?&]test/.test(q) || /[?&]count/.test(q)) && !navigator.globalPrivacyControl && this.app.settings.get('counts') !== false; }
  add(k, once) { if (!this.on || (once && this.once.has(k))) return; this.once.add(k); this.q.push(k); clearTimeout(this.t); this.t = setTimeout(() => this.flush(), 5000); }
  flush() { if (!this.q.length) return; const s = this.q.splice(0, 60).join(' '); post('/api/count', s); }
  // the title's up
  ready(isNew) {
    if (!this.on) return; // (switched off means nothing's worked out or written down, either)
    const ms = performance.now(); let kept = null; try { kept = JSON.parse(localStorage.getItem(DAYS) || 'null'); } catch (e) { kept = null; }
    if (!kept && !isNew) kept = { f: '2026-01-01', l: '2026-01-01', w: 1 }; // (somebody who was playing before there were any counts)
    const v = visitWords(kept, countDay()); try { localStorage.setItem(DAYS, JSON.stringify(v.keep)); } catch (e) { /* (private window) */ }
    for (const k of ['open', ...v.words, isTouchDevice() ? (Math.min(innerWidth, innerHeight) >= 600 ? 'tablet' : 'phone') : 'computer', ms < 5000 ? 'quick' : ms < 12000 ? 'fair' : 'slow', ...(this.app.isApp() ? ['app'] : [])]) this.add(k, true);
  }
  // a frame of playing went by
  tick(dt, fps) {
    const a = this.played; this.played += dt; for (const m of [1, 5, 15, 30, 60]) if (a < m * 60 && this.played >= m * 60) { this.add('m' + m, true); if (m === 5) this.add(this.low > 60 ? 'choppy' : 'smooth', true); }
    if (fps < 40) this.low = (this.low || 0) + dt;
  }
  quests(now) { const d = Object.keys(now || {}).filter((k) => now[k] && now[k].done); if (this.done) for (const k of d) if (!this.done.has(k)) this.add('q_' + k, true); this.done = new Set(d); }

  // something of ours went wrong: what and where in the code, once each, three to a visit
  note(what, stack, where) {
    if (!this.on || this.notes.size >= 3 || !what || /ResizeObserver|^Script error\.?$|AbortError|extension:\/\//.test(what + stack)) return;
    const m = scrub(what, 160), s = scrub(stack, 700).split('\n').filter((l) => /:\d+/.test(l)).slice(0, 5).join('\n'); if (this.notes.has(m)) return; this.notes.add(m);
    const g = this.app.game; post('/api/oops', JSON.stringify({ v: VERSION, m, s, w: where || (g ? (g.mode && g.mode.id) || 'game' : this.app.ready ? 'title' : 'loading'), d: device() }));
  }
  listen() {
    addEventListener('error', (e) => { if (e.message) this.note(e.message, e.error && e.error.stack); });
    addEventListener('unhandledrejection', (e) => { const r = e.reason; this.note('Promise: ' + (r && r.message ? r.message : r), r && r.stack); });
  }
}
