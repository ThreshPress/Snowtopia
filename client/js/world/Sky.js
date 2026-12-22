// Day/night cycle + weather -> lighting environment for the renderer.
import { hexToRgb, mixRgb, scaleRgb } from '../engine/math3d.js';

const K = [
  [0.0, { zen: '#0a1134', hor: '#22306a', fog: '#1d2858', sun: '#7f97ff', sunI: 0.42, sky: '#3a4a8c', gnd: '#202a52', glow: 1, aur: 1 }],
  [0.2, { zen: '#141f55', hor: '#3d3f80', fog: '#33386e', sun: '#8a9dff', sunI: 0.36, sky: '#4a5596', gnd: '#262c58', glow: 1, aur: 0.7 }],
  [0.26, { zen: '#4d74c4', hor: '#ffa98a', fog: '#d8b0b0', sun: '#ffc79a', sunI: 0.8, sky: '#9fb2e6', gnd: '#6f6a90', glow: 0.55, aur: 0 }],
  [0.33, { zen: '#2f7ce6', hor: '#b4d8fb', fog: '#92bcec', sun: '#ffeccb', sunI: 1.16, sky: '#8fb4ee', gnd: '#7186c0', glow: 0.12, aur: 0 }],
  [0.5, { zen: '#2474e4', hor: '#b2d8fc', fog: '#8fbcf0', sun: '#fff4e0', sunI: 1.17, sky: '#8db4f0', gnd: '#7388c6', glow: 0.05, aur: 0 }],
  [0.67, { zen: '#3a7fdc', hor: '#dcd6ee', fog: '#a9bbe6', sun: '#ffdcac', sunI: 1.14, sky: '#97b0e8', gnd: '#7c88be', glow: 0.12, aur: 0 }],
  [0.74, { zen: '#4b5aa8', hor: '#ff9268', fog: '#e7a08e', sun: '#ffab72', sunI: 0.85, sky: '#a69ad0', gnd: '#6e5f8a', glow: 0.6, aur: 0 }],
  [0.8, { zen: '#1f2a6e', hor: '#7e5598', fog: '#463f7c', sun: '#a58cff', sunI: 0.45, sky: '#5a5aa0', gnd: '#2d2a5a', glow: 0.95, aur: 0.5 }],
  [1.0, { zen: '#0a1134', hor: '#22306a', fog: '#1d2858', sun: '#7f97ff', sunI: 0.42, sky: '#3a4a8c', gnd: '#202a52', glow: 1, aur: 1 }],
];
const parsed = K.map(([t, o]) => [t, { ...o, zen: hexToRgb(o.zen), hor: hexToRgb(o.hor), fog: hexToRgb(o.fog), sun: hexToRgb(o.sun), sky: hexToRgb(o.sky), gnd: hexToRgb(o.gnd) }]);

// Weather looks. The client blends between them over a few seconds, so changes roll in instead of popping.
export const WEATHER = {
  clear:    { fog: 0.0062, grey: 0.0,  sunI: 1.06, clouds: 0.22, fall: 1.2, density: 0.0,  wind: [0.3, 0.15], fresh: 0.15, aurora: 1.0, gusts: 0.0, dust: 0 },
  sparkle:  { fog: 0.0066, grey: 0.0,  sunI: 1.08, clouds: 0.12, fall: 0.35, density: 0.0, wind: [0.2, 0.1], fresh: 0.3, aurora: 1.0, gusts: 0.0, dust: 1 },
  flurries: { fog: 0.0074, grey: 0.07, sunI: 1.0,  clouds: 0.45, fall: 1.1, density: 0.3,  wind: [0.7, 0.3], fresh: 0.45, aurora: 0.9, gusts: 0.1, dust: 0 },
  snow:     { fog: 0.0105, grey: 0.24, sunI: 0.84, clouds: 0.72, fall: 1.5, density: 0.7,  wind: [0.9, 0.4], fresh: 0.85, aurora: 0.6, gusts: 0.2, dust: 0 },
  windy:    { fog: 0.0084, grey: 0.1,  sunI: 0.98, clouds: 0.5,  fall: 1.3, density: 0.38, wind: [6.0, 2.2], fresh: 0.35, aurora: 0.8, gusts: 1.0, dust: 0 },
  blizzard: { fog: 0.024,  grey: 0.55, sunI: 0.6,  clouds: 0.92, fall: 3.0, density: 1.0,  wind: [6.5, 2.8], fresh: 1.0, aurora: 0.2, gusts: 1.0, dust: 0 },
};
export function blendWeather(cur, target, dt) {
  const T = WEATHER[target] || WEATHER.snow;
  if (!cur) return JSON.parse(JSON.stringify(T));
  const k = Math.min(1, dt / 7);
  for (const key in T) {
    if (Array.isArray(T[key])) { cur[key][0] += (T[key][0] - cur[key][0]) * k; cur[key][1] += (T[key][1] - cur[key][1]) * k; }
    else cur[key] += (T[key] - cur[key]) * k;
  }
  return cur;
}

export function computeEnv(phase, weather, time, out = {}) {
  const W = typeof weather === 'string' ? (WEATHER[weather] || WEATHER.snow) : weather;
  phase = ((phase % 1) + 1) % 1;
  let i = 0; while (i < parsed.length - 2 && parsed[i + 1][0] <= phase) i++;
  const [t0, a] = parsed[i], [t1, b] = parsed[i + 1];
  const k = (phase - t0) / (t1 - t0 || 1), s = k * k * (3 - 2 * k);
  const mix = (p) => mixRgb(a[p], b[p], s), num = (p) => a[p] + (b[p] - a[p]) * s;
  const ang = (phase - 0.25) * Math.PI * 2;
  let sd = [Math.cos(ang) * 0.75, Math.sin(ang), 0.5];
  let l = Math.hypot(...sd); sd = sd.map((v) => v / l);
  const night = sd[1] < 0.02;
  // at night the moon (opposite the sun) lights the world
  const lightDir = night ? sd.map((v) => -v) : sd;
  const elev = Math.max(0.12, lightDir[1]);
  const ld = [lightDir[0], elev, lightDir[2]]; l = Math.hypot(...ld);
  const wfog = W.fog, wmix = W.grey;
  let fog = mix('fog');
  const zen = mix('zen'), hor = mix('hor');
  const grey = mixRgb(fog, [0.74, 0.82, 0.93], 0.5 * (1 - num('glow') * 0.8));
  fog = mixRgb(fog, grey, wmix);
  out.sunDir = ld.map((v) => v / l);
  out.skySunDir = sd;
  out.sunColor = scaleRgb(mix('sun'), num('sunI') * W.sunI);
  out.sunGlow = mix('sun');
  out.skyColor = scaleRgb(mix('sky'), 0.62);
  out.groundColor = scaleRgb(mix('gnd'), 0.55);
  out.shadeColor = mixRgb([0.06, 0.11, 0.3], [0.02, 0.04, 0.12], Math.max(0, Math.min(1, (0.1 - sd[1]) / 0.25)));
  out.saturation = 1.1; out.outline = 0; out.vignette = 0.18;
  out.fogColor = fog;
  out.fogDensity = wfog;
  out.zenith = mixRgb(zen, fog, wmix * 0.8);
  out.horizon = mixRgb(hor, fog, wmix);
  out.glow = num('glow');
  out.night = Math.max(0, Math.min(1, (0.12 - sd[1]) / 0.25));
  out.aurora = num('aur') * W.aurora;
  out.clouds = W.clouds;
  out.time = time;
  out.phase = phase;
  out.snowFall = W.fall;
  out.wind = W.wind;
  out.fresh = W.fresh; out.gusts = W.gusts; out.dust = W.dust; out.snowDensity = W.density;
  // snowflakes drift by the integral of wind and fall speed (so changing them never makes flakes jump)
  const dtw = out.lastT === undefined ? 0 : Math.max(0, Math.min(0.1, time - out.lastT)); out.lastT = time;
  out.drift = out.drift || [0, 0, 0];
  out.drift[0] += W.wind[0] * dtw; out.drift[1] += W.fall * dtw; out.drift[2] += W.wind[1] * dtw;
  return out;
}

export function timeLabel(phase) {
  const h = Math.floor(phase * 24), m = Math.floor((phase * 24 - h) * 60);
  return (h % 12 || 12) + ':' + String(m).padStart(2, '0') + (h < 12 ? ' am' : ' pm');
}
