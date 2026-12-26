// The painted trail map of Mount Marzipan (v0.44): on the boards at the bottom and the top, and behind the slope picker.
// It's drawn from the slopes themselves, looking up at the mountain from the village, so it's always right.
import { SLOPES, SLOPE_IDS, getSlope, LIFT } from '../../../shared/world/slopes.js';

export const mapAt = (w, h) => (x, z) => [w * (0.5 + (z + 5) / 900), h * (0.93 - ((x - 100) / 900) * 0.76)];
let cache = null;
export function paintTrailMap(w = 1024, h = 563) {
  if (cache && cache.width === w) return cache; const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const c = cv.getContext('2d'), at = mapAt(w, h), u = w / 1024;
  const sky = c.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, '#5aa7e8'); sky.addColorStop(0.55, '#bfe3fb'); sky.addColorStop(1, '#eaf6ff'); c.fillStyle = sky; c.fillRect(0, 0, w, h);
  const hill = (pts, f) => { c.fillStyle = f; c.beginPath(); c.moveTo(0, h); pts.forEach(([x, y], i) => c.lineTo(x * w, y * h)); c.lineTo(w, h); c.fill(); };
  hill([[0, 0.5], [0.1, 0.32], [0.17, 0.4], [0.28, 0.17], [0.36, 0.27], [0.5, 0.02], [0.63, 0.24], [0.72, 0.13], [0.84, 0.38], [0.92, 0.28], [1, 0.46]], '#9cbde2'); hill([[0, 0.66], [0.08, 0.5], [0.2, 0.36], [0.34, 0.2], [0.44, 0.11], [0.56, 0.11], [0.68, 0.2], [0.8, 0.36], [0.93, 0.5], [1, 0.64]], '#f7fbff');
  // woods: little pines everywhere there isn't a slope
  let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, L = SLOPE_IDS.map((id) => { const C = getSlope(id), o = []; for (let i = 0; i < C.n; i += 10) o.push(at(C.x[i], C.z[i])); o.push(at(C.x[C.n - 1], C.z[C.n - 1])); return o; });
  const spots = []; for (let i = 0; i < 900; i++) { const x = rnd() * w, y = h * (0.2 + rnd() * 0.78), e = Math.abs(x / w - 0.5); if (y / h < 0.12 + e * 1.0 || L.some((p) => p.some(([a, b]) => Math.hypot(a - x, (b - y) * 1.2) < 25 * u))) continue; spots.push([x, y]); } spots.sort((a, b) => a[1] - b[1]);
  for (const [x, y] of spots) { const k = (5 + y / h * 7) * u; c.fillStyle = '#2d7a68'; c.beginPath(); c.moveTo(x - k * 0.6, y); c.lineTo(x, y - k * 1.9); c.lineTo(x + k * 0.6, y); c.fill(); c.fillStyle = '#eef6ff'; c.beginPath(); c.moveTo(x - k * 0.26, y - k * 1.07); c.lineTo(x, y - k * 1.95); c.lineTo(x + k * 0.26, y - k * 1.07); c.fill(); }
  // the lift, then the slopes over it
  { const a = at(LIFT.a[0], LIFT.a[1]), b = at(LIFT.b[0], LIFT.b[1]); c.strokeStyle = '#39415a'; c.lineWidth = 3 * u; c.setLineDash([9 * u, 6 * u]); c.beginPath(); c.moveTo(...a); c.lineTo(...b); c.stroke(); c.setLineDash([]); for (let i = 1; i < 7; i++) { const x = a[0] + (b[0] - a[0]) * i / 7, y = a[1] + (b[1] - a[1]) * i / 7; c.fillStyle = '#ff6b9d'; c.beginPath(); c.arc(x, y + 5 * u, 6 * u, 0, 7); c.fill(); } }
  SLOPE_IDS.forEach((id, i) => { const p = L[i], D = SLOPES[id]; for (const [lw, st] of [[22, '#ffffff'], [13, D.col]]) { c.strokeStyle = st; c.lineWidth = lw * u; c.lineJoin = c.lineCap = 'round'; c.beginPath(); p.forEach(([x, y], k) => (k ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke(); } });
  const label = (t, x, y, col, px, al = 'center') => { c.font = `700 ${px * u}px Fredoka, "Trebuchet MS", system-ui, sans-serif`; c.textAlign = al; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.lineWidth = px * 0.26 * u; c.strokeStyle = '#ffffff'; c.strokeText(t, x, y); c.fillStyle = col; c.fillText(t, x, y); };
  const dark = { mile: '#c23f7c', cane: '#c41f38', gum: '#3f8a1e', icicle: '#1b74bd' }, spot = { mile: [560, -330], cane: [470, -150], gum: [505, 150], icicle: [560, 335] };
  for (const id of SLOPE_IDS) { const [x, y] = at(...spot[id]); label(SLOPES[id].name, Math.max(128 * u, Math.min(w - 128 * u, x)), y, dark[id], 27); }
  label('MOUNT MARZIPAN', w / 2, h * 0.065, '#5b2a86', 44); const [ix, iy] = at(100, -30); label('The Snowed Inn', ix, iy + 10 * u, '#7a4326', 24); return (cache = cv);
}
