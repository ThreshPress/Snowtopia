// This device's memory (v0.28): the latest copy of each family world you've been in (what's built, the cabin), and
// your progress as a link you can open on another device. Nothing goes to any server to be kept: a world's copy is
// only ever given back to that family's own world, and the save link goes wherever you send it.
import { PLAYABLE } from '../../shared/content/characters.js';
import { cleanName } from '../../shared/names.js';
import { isFamilyCode } from '../../shared/content/family.js';
import { KEEP } from '../../shared/sim/Keep.js';
import { tidyCode } from '../../shared/content/pack.js';

const KEY = 'snowtopia.worlds.v1', MAX = 4, TAG = 'SNOW1.';
const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; } };
export const Worlds = {
  get(code) { const w = read()[code]; return typeof (w && w.w) === 'string' ? w.w : ''; },
  rev(code) { return parseInt(this.get(code), 10) || 0; },
  set(code, w) {
    if (!code || typeof w !== 'string' || w.length > KEEP.part * KEEP.parts) return;
    const all = read(); all[code] = { w, t: Date.now() };
    for (const k of Object.keys(all).sort((a, b) => all[b].t - all[a].t).slice(MAX)) delete all[k];
    try { localStorage.setItem(KEY, JSON.stringify(all)); } catch (e) { /* private mode or full: the world lasts this session */ }
  },
  parts(code) { const w = this.get(code), n = Math.max(1, Math.ceil(w.length / KEEP.part)); return Array.from({ length: n }, (_, i) => ({ t: 'keep', i, n, d: w.slice(i * KEEP.part, (i + 1) * KEEP.part) })); },
};

const b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode(...u8.subarray(i, i + 8192)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const un64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const pipe = async (u8, T) => new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(T)).arrayBuffer());

// everything you've earned, your look, your family's code and its world, as one short piece of text
export async function saveCode(profile, code) {
  const d = profile.data, out = {}; for (const k of Object.keys(profile.defaults())) out[k] = d[k];
  const json = new TextEncoder().encode(JSON.stringify({ p: out, f: code, w: Worlds.get(code) }));
  return TAG + (typeof CompressionStream === 'function' ? 'z' + b64(await pipe(json, new CompressionStream('deflate-raw'))) : 'j' + b64(json));
}
export const saveLink = (code) => (/^https?:$/.test(location.protocol) && window.top === window ? location.origin + location.pathname + '#save=' + code : code);
// text from outside: only the fields a profile has, only the kinds of value they hold
function tidy(v, like, depth = 0) {
  if (typeof v === 'number') return Number.isFinite(v) ? Math.max(-1e12, Math.min(1e12, v)) : 0;
  if (typeof v === 'string') return /^[\w :.,'-]{0,48}$/.test(v) ? v : '';
  if (typeof v === 'boolean' || v === null) return v;
  if (depth > 4 || typeof v !== 'object') return undefined;
  if (Array.isArray(v)) return v.slice(0, 400).map((q) => tidy(q, 0, depth + 1)).filter((q) => q !== undefined);
  const o = {}; for (const k of Object.keys(v).slice(0, 400)) if (/^[\w-]{1,40}$/.test(k) && k !== '__proto__') { const q = tidy(v[k], 0, depth + 1); if (q !== undefined) o[k] = q; } return o;
}
export async function readSave(text, profile) {
  const m = /SNOW1\.([zj])([\w-]{20,60000})/.exec(String(text)); if (!m) return null;
  try {
    const raw = un64(m[2]), json = m[1] === 'z' ? await pipe(raw, new DecompressionStream('deflate-raw')) : raw; if (json.length > 400000) return null;
    const s = JSON.parse(new TextDecoder().decode(json)), D = profile.defaults(), p = {};
    if (!s || typeof s.p !== 'object' || !s.p) return null;
    for (const k of Object.keys(D)) { const v = s.p[k]; if (v === undefined || (D[k] !== null && (typeof v !== typeof D[k] || Array.isArray(v) !== Array.isArray(D[k]) || v === null))) continue; const t = tidy(v); if (t !== undefined) p[k] = t; }
    p.name = cleanName(p.name) || D.name; p.pass = tidyCode(p.pass); if (!PLAYABLE.includes(p.char)) p.char = D.char; p.xp = Math.max(0, p.xp | 0); p.coins = Math.max(0, Math.min(999999, p.coins | 0));
    return { p, f: isFamilyCode(s.f) ? s.f : null, w: typeof s.w === 'string' && /^[\w,|;.:-]*$/.test(s.w) ? s.w : '' };
  } catch (e) { return null; }
}
export function applySave(s, app) {
  const d = app.profile.data; Object.assign(d, app.profile.defaults(), s.p, { settings: d.settings, pass: s.p.pass || d.pass || null }); app.profile.unpack(); // (a Family Pack here stays here)
  if (s.f) { d.settings.familyCode = s.f; if (s.w && (parseInt(s.w, 10) || 0) > Worlds.rev(s.f)) Worlds.set(s.f, s.w); }
  app.profile.save();
}
