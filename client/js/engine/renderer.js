// Snowball Kingdom's small WebGL2 renderer: stylised lit shading with vertex colours, PCF shadows,
// exponential fog, a procedural sky (sun, moon, stars, aurora), particles and instancing.
import { m4 } from './math3d.js';
import { sphereVisible } from './scene.js';
import { bakeNoiseLevels, encodeLevels } from './noise.js';
import { weld } from './weld.js';

const LIT_VS = `
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNrm;
layout(location=2) in vec4 aCol;
#ifdef INST
layout(location=3) in vec4 aI0; layout(location=4) in vec4 aI1; layout(location=5) in vec4 aI2; layout(location=6) in vec4 aI3;
layout(location=7) in vec4 aIC;
#endif
#ifdef TEX
layout(location=8) in vec2 aUV; out vec2 vUV;
#endif
uniform mat4 uModel, uVP;
out vec3 vN; out vec4 vC; out vec3 vW;
void main(){
  mat4 M = uModel; vec4 col = aCol;
#ifdef INST
  M = M * mat4(aI0, aI1, aI2, aI3); col.rgb *= aIC.rgb; col.a = max(col.a, aIC.a);
#endif
  vec4 w = M * vec4(aPos, 1.0);
  vec3 n = normalize(mat3(M) * aNrm);
  vW = w.xyz; vN = n; vC = col;
#ifdef TEX
  vUV = aUV;
#endif
  gl_Position = uVP * w;
}`;

const LIT_FS = `
precision highp float; precision highp sampler2DShadow;
in vec3 vN; in vec4 vC; in vec3 vW;
#ifdef TEX
in vec2 vUV; uniform sampler2D uTex;
#endif
uniform vec3 uSunDir, uSunCol, uSky, uGround, uFog, uCam, uTint, uEmis, uShade;
uniform float uFadeD, uMix; uniform vec4 uEdge;
uniform float uFogD, uGlow, uTime, uAlpha, uSpec, uSparkle, uShadow, uTexel, uToon, uRim, uSnow, uFresh, uExpo, uBlocks, uChar, uNear, uGlowK, uAmb, uPix;
uniform vec2 uWind;
uniform vec4 uIce; // lake and sea ice (Material.ice): x cells per metre, y surface frost, z on, w detail (0 on Low)
// nearby lamps and fires: xyz position, w radius; colour already multiplied by intensity
// (vec4, not vec3: WebGL on Apple's Metal copies whole arrays of vec3 for every pixel, bugs.webkit.org 232271)
uniform vec4 uPL[6]; uniform vec4 uPLC[6]; uniform int uPLN;
// shadows (v0.41): where a point is on the shadow map (three rows, straight to 0..1), and how the small map of
// everything that moves sits inside the big one of everything that doesn't (offset xy, scale z, texel w)
uniform vec4 uS0, uS1, uS2, uDyn;
uniform sampler2DShadow uSM, uSD;
uniform sampler2D uNoise; // baked tileable gradient noise (engine/noise.js): r the noise, gb its slope (8-bit encoded); 32 cells across
out vec4 o;
float hash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
// Hashes without sin(): sin() of big numbers is imprecise on many phone GPUs, which turns noise into
// visible stripes and grids. (Dave Hoskins' hash: plain multiply/fract arithmetic.)
float h2(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec2 h22(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz) * p3.zy) * 2.0 - 1.0; }
// the snow surface detail: soft dunes, small lumps and wind ripples (sastrugi); octaves are turned against each
// other so nothing lines up with the world axes (snowHG below)
const mat2 ROT1 = mat2(0.8, -0.6, 0.6, 0.8), ROT2 = mat2(0.36, -0.93, 0.93, 0.36);
// The same kind of snow surface from the baked noise (v0.20.2): the height and its slope (d/dx, d/dz) from three
// texture reads instead of twelve noise calls. Each term is gn(M p s + c); its slope is s * (slope(q) * M).
vec4 gnT4(vec2 q){ vec4 t = texture(uNoise, q * (1.0 / 32.0)) - 0.5; return vec4(t.x * 1.5, t.yz * 4.0, t.w * 1.5); } // (8-bit, see noise.js)
vec3 gnT(vec2 q){ return gnT4(q).xyz; }
vec3 snowHG(vec2 p){
  vec3 a = gnT(ROT1 * p * 0.32), b = gnT(ROT2 * p * 1.3 + 7.1);
  vec4 c = gnT4(p * 0.45); // (alpha: the slow ripple mask, an independent noise at a quarter of this frequency)
  float h = a.x * 0.75 + 0.43 + b.x * 0.33;
  vec2 dh = (a.yz * ROT1) * (0.32 * 0.75) + (b.yz * ROT2) * (1.3 * 0.33);
  // wind ripples (sastrugi): sin(phase) faded in and out by a slow noise
  vec2 wd = normalize(uWind + vec2(0.0001));
  float ph = dot(p, wd) * 2.7 + c.x * 9.0;
  vec2 dph = wd * 2.7 + c.yz * (9.0 * 0.45);
  float t = clamp((c.w + 0.15) / 0.45, 0.0, 1.0), sm = t * t * (3.0 - 2.0 * t);
  // (the mask changes over tens of metres, so its own slope is left out of the ripples' slope)
  float sp = sin(ph), cp = cos(ph);
  return vec3(h + sp * 0.07 * sm, dh + 0.07 * cp * dph * sm);
}
// noise at a chosen level of detail: for reads inside branches, where the GPU can't work the level out itself
vec4 gnL(vec2 q, float lod){ vec4 t = textureLod(uNoise, q * (1.0 / 32.0), lod) - 0.5; return vec4(t.x * 1.5, t.yz * 4.0, t.w * 1.5); }
// soft shadows: a few filtered taps on a turned disc (the turn varies per pixel, so edges blur instead of stepping)
#define TAP(X, Y) s += texture(uSM, vec3(p.xy + vec2(X * ca - Y * sa, X * sa + Y * ca) * r, z));
#define TAPD(X, Y) k += texture(uSD, vec3(q + vec2(X * ca - Y * sa, X * sa + Y * ca) * uDyn.w, z));
float shadowF(vec3 at, vec3 n){
  vec4 w = vec4(at + n * 0.07, 1.0); vec3 p = vec3(dot(uS0, w), dot(uS1, w), dot(uS2, w));
  if (p.x < 0.001 || p.x > 0.999 || p.y < 0.001 || p.y > 0.999 || p.z > 1.0) return 1.0;
  float z = p.z - 0.0012, r = uTexel * 1.9;
  float a = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2831853, ca = cos(a), sa = sin(a);
  float s = 0.0;
  TAP(-0.613, 0.617) TAP(0.170, -0.040) TAP(-0.299, -0.791) TAP(0.645, 0.493)
#if TAPS > 4
  TAP(0.62, -0.60)
#endif
#if TAPS > 5
  TAP(-0.80, -0.135) TAP(-0.05, 0.98) TAP(0.94, -0.03)
#endif
  s *= 1.0 / float(TAPS);
  // (people, creatures and anything else that moves: a small sharp map of their own, close by)
  if (uDyn.z > 0.0) {
    vec2 q = p.xy * uDyn.z + uDyn.xy, m = abs(q - 0.5);
    if (max(m.x, m.y) < 0.49) { float k = 0.0; TAPD(-0.6, 0.6) TAPD(0.7, 0.5) TAPD(-0.5, -0.75) TAPD(0.5, -0.6) s = min(s, mix(1.0, k * 0.25, smoothstep(0.49, 0.42, max(m.x, m.y)))); }
  }
  vec2 e = abs(p.xy - 0.5) * 2.0;
  return mix(s, 1.0, smoothstep(0.85, 1.0, max(e.x, e.y)));
}
#ifdef ICE
// ---- clear ice with its cracks inside it ----
// The cracks, bubbles and skate trails were worked out from scratch for every pixel of the lake (some two thousand sums
// each, the dearest thing in the game). They're painted into a texture once now (ICE_FS below), as distances to the
// nearest crack rather than as pictures of them, so their edges stay sharp however close you stand.
uniform sampler2D uIceT;
#endif
vec3 lin(vec3 c){ return c * c; }
// filmic tone curve (ACES fit): highlights roll off like a camera instead of clipping
vec3 aces(vec3 x){ return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
void main(){
#ifdef NEAR
  // a prop or character that ends up right next to the third-person camera dissolves (a fine screen-door
  // dither) instead of blocking the view; only objects near the camera use this variant (see render())
  { float t = smoothstep(uNear * 0.45, uNear, length(vW - uCam)); float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); if (ign > t) discard; }
#endif
#ifdef FAR
  // draw-distance dissolve (v0.19): a group of props thins out with the same fine dither over the last quarter
  // of its draw distance and is gone by the time it's culled, so whole clusters of trees and houses no longer
  // blink in and out at the edge of view; only groups that reach that far use this variant (see render())
  { float t = smoothstep(uFadeD * 0.75, uFadeD, length(vW.xz - uCam.xz)); float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); if (ign < t) discard; }
#endif
#ifdef MIX
  // scenery changing between its full and its lighter build: one comes as the other goes, dot for dot
  { float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); if (uMix > 0.0 ? ign > uMix : ign <= -uMix) discard; }
#endif
  vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n;
  vec3 base = vC.rgb * uTint;
#ifdef TEX
  vec4 tx = texture(uTex, vUV); base *= tx.rgb; if (tx.a < 0.4) discard;
#endif
  // procedural snow surface: only on white, unsaturated surfaces (fields, roofs, drifts)
  float snowy = 0.0, relief = 0.0;
#ifdef SNOW
  {
    float mn = min(base.r, min(base.g, base.b)), mx = max(base.r, max(base.g, base.b));
    snowy = uSnow * smoothstep(0.74, 0.88, mn) * smoothstep(0.18, 0.07, mx - mn);
    vec2 p = vW.xz;
#ifdef GROUND
    // (the ground is nearly all snow: read outside the branch, where every pixel takes the same path, so the texture's
    // mip level comes out right at the edges of snowy patches too)
    vec3 hg = snowHG(p);
    float grain = gnT(ROT1 * p * 6.5).x * 0.5 + 0.5; // (one fine octave: the finer one only showed nose-to-the-snow)
#endif
    if (snowy > 0.001) {
      float dn = length(vW - uCam), near = smoothstep(95.0, 10.0, dn);
#ifndef GROUND
      // (roofs, branches and window sills: most of a house or a tree isn't snow, so it's only read where there is some)
      float lod = log2(max(dn * uPix * 8.0 / max(abs(dot(n, (uCam - vW) / dn)), 0.12), 0.02));
      vec4 A = gnL(ROT1 * p * 0.32, lod - 1.64), B = gnL(ROT2 * p * 1.3 + 7.1, lod + 0.38);
      vec3 hg = vec3(A.x * 0.75 + 0.43 + B.x * 0.33, (A.yz * ROT1) * (0.32 * 0.75) + (B.yz * ROT2) * (1.3 * 0.33));
      float grain = gnL(ROT1 * p * 6.5, lod + 2.7).x * 0.5 + 0.5;
#endif
      vec3 g = vec3(-hg.y, 0.0, -hg.z);
      vec3 np = normalize(n + g * 0.9 * snowy * near * (1.0 - uFresh * 0.4));
      // relief shading: lit sides of bumps and ripples brighter, far sides darker (independent of the cel bands)
      // treat the light as low for this term, so the snow keeps its texture even at noon
      vec3 rl = normalize(vec3(uSunDir.x, 0.45, uSunDir.z) + vec3(0.0001));
      relief = clamp(dot(np, rl) - dot(n, rl), -0.6, 0.6) + (np.y - n.y) * 0.5;
      n = normalize(mix(n, np, 0.35));
      base *= mix(1.0, 0.91 + 0.09 * grain, snowy * near);
      base = mix(base, base * vec3(0.84, 0.91, 1.03), snowy * smoothstep(0.62, 0.22, hg.x) * 0.55);
      base *= mix(1.0, 0.9 + uFresh * 0.06, snowy); // a little less glare (fresh snow is brighter)
    }
  }
  // scenery isn't perfectly uniform: a little world-space mottling breaks up flat, computer-clean colours
#ifdef GROUND
  // Mount Humbug (v0.43) is striped like the sweet: level bands of cream and plum all the way round, the same sum as
  // stripe() in procedural/humbug.js. Only where the ground is bare rock (its colour says so), and only that mountain.
  if (vW.z < -165.0) {
    float rk = smoothstep(0.84, 0.70, base.b) * smoothstep(0.40, 0.46, base.r) * smoothstep(84.0, 66.0, length(vW.xz - vec2(14.0, -248.0)));
    if (rk > 0.0) {
      float t = fract((vW.y + 0.9 * sin(vW.x * 0.09 + 1.0) + 0.7 * sin(vW.z * 0.11) + (snowHG(vec2(vW.x + vW.z, vW.y * 1.4)).x - 0.5) * 0.5) / 6.4), a = smoothstep(0.03, 0.07, t) * (1.0 - smoothstep(0.40, 0.44, t)), b = smoothstep(0.60, 0.62, t) * (1.0 - smoothstep(0.67, 0.69, t));
      vec3 st = mix(mix(vec3(0.80, 0.83, 0.90), vec3(0.31, 0.27, 0.43), a), vec3(0.42, 0.55, 0.66), b * 0.8);
      // rock, not wallpaper: it bulges and cracks, there's a shadow under every lip, and snow lies along the top of the dark bands
      vec2 side = normalize(vec2(-n.z, n.x) + 0.0001); float ax = smoothstep(0.38, 0.62, abs(n.x) / (abs(n.x) + abs(n.z) + 0.001)); // (read along whichever way the face runs)
      vec3 r1 = mix(gnT(vec2(vW.x * 0.42, vW.y * 0.30)), gnT(vec2(vW.z * 0.42 + 9.0, vW.y * 0.30)), ax), r2 = mix(gnT(vec2(vW.x * 1.3 + 5.0, vW.y * 0.9)), gnT(vec2(vW.z * 1.3, vW.y * 0.9)), ax);
      n = normalize(mix(n, n - (vec3(side.x, 0.0, side.y) * (r1.y * 0.55 + r2.y * 0.4) + vec3(0.0, 1.0, 0.0) * (r1.z * 0.4 + r2.z * 0.35)), rk));
      float lip = smoothstep(0.37, 0.43, t) * (1.0 - smoothstep(0.43, 0.56, t)), under = smoothstep(0.90, 1.0, t) + (1.0 - smoothstep(0.0, 0.035, t)), sn = smoothstep(0.62, 0.86, r1.x * 0.8 + r2.x * 0.5 + lip * 0.75 + 0.18);
      st *= (0.84 + 0.34 * (r1.x + 0.5) * (0.6 + r2.x)) * (1.0 - 0.28 * clamp(under, 0.0, 1.0));
      base = mix(base, mix(st, vec3(0.93, 0.95, 1.0), sn), rk);
    }
  }
#endif
  if (snowy < 0.5) {
    float lod = log2(max(length(vW - uCam) * uPix * 24.0, 1.0));
    float m = clamp(0.5 + gnL(vW.xz * 1.9 + vW.y * 1.4, lod).x * 0.72 + gnL(vW.xy * 5.8 + vW.z * 2.6, lod + 1.6).x * 0.48, 0.0, 1.0);
    // foliage gets stronger, finer variation (needle clumps); everything else just a little
    float green = smoothstep(0.02, 0.12, base.g - max(base.r, base.b));
    float m2 = green > 0.0 ? clamp(0.5 + gnL(vec2(vW.x * 7.5 + vW.z * 3.3, vW.y * 11.5), lod + 2.0).x * 1.2, 0.0, 1.0) : 0.5;
    base *= mix(0.9 + 0.17 * m, 0.72 + 0.22 * m + 0.2 * m2, green);
  }
#endif
#ifdef BLOCKS
  // packed snow-and-ice blocks on castle walls and forts: staggered courses with soft grooves
  if (abs(n.y) < 0.6) {
    float along = dot(vW.xz, normalize(vec2(-n.z, n.x) + vec2(0.0001)));
    float row = floor(vW.y / 0.65), off = mod(row, 2.0) * 0.6;
    float bu = fract((along + off) / 1.2), bv = fract(vW.y / 0.65);
    float edge = min(min(bu, 1.0 - bu) * 1.2, min(bv, 1.0 - bv) * 0.65);
    // the mortar lines are filtered by how much wall one pixel covers: a few metres away they're crisp, farther
    // off they soften, and once they'd be thinner than a pixel they fade to the wall's average shade instead of
    // breaking into flickering dots (v0.19)
    float fw = fwidth(edge);
    float groove = 1.0 - smoothstep(0.012, 0.05 + fw * 1.5, edge);
    groove = mix(groove, 0.09, smoothstep(0.02, 0.06, fw));
    float id = h2(vec2(floor((along + off) / 1.2), row));
    base *= (0.92 + 0.12 * id) * (1.0 - groove * 0.16 * uBlocks);
    base = mix(base, base * vec3(1.06, 1.03, 0.98), smoothstep(0.7, 0.98, bv) * 0.5); // frosty top of each block
  }
#endif
  // lake and sea ice (Material.ice): the cracks, bubbles and fracture planes are inside the ice, so they
  // shift against the surface as you move (looking into ice with a refractive index of about 1.31); only
  // skate trails and blown snow lie on top. Clear patches are dark (black ice), others milky.
  float iceMatte = 0.0;
#ifdef ICE
  {
    vec3 vv = normalize(uCam - vW);
    vec2 par = -vv.xz / max(vv.y, 0.22) * 0.76, at = vW.xz;
    float dist = length(vW - uCam);
    // (what's under and on the ice, read from the painted texture and the snow's noise: seven reads in all)
    vec4 N1 = gnT4(ROT1 * at * 0.05), T1 = texture(uIceT, (at + par * 0.06) * uIce.x * (1.0 / 12.0));
    vec2 deepAt = ((at + par * 0.45) * uIce.x * 0.45 + 11.0) * (1.0 / 12.0); float T2 = texture(uIceT, deepAt).g, bub = texture(uIceT, (at + par * 0.3) * 0.1).a;
    float D1 = gnT(ROT1 * at * 0.11 + 1.3).x, D2 = gnT(ROT2 * at * 0.5).x, N2 = gnT(ROT2 * at * 0.21).x;
    float d1 = T1.r * 0.1, f1 = fwidth(d1) + 0.0004, d2 = T2 * 0.1, f2 = fwidth(d2) + 0.0004, tr = T1.b * 0.06, f3 = fwidth(tr) + 0.0002;
    float milk = smoothstep(-0.25, 0.45, N1.x + N2 * 0.45);
    base = mix(base * vec3(0.7, 0.85, 1.0), base * vec3(1.05, 1.05, 1.03), milk * 0.75);
    // deep fracture planes (about 45 cm down): big, soft and blue; trapped air bubbles (about 30 cm down), in clusters
    float deep = ((1.0 - smoothstep(0.03, 0.03 + f2 * 1.5, d2)) * 0.5 + (1.0 - smoothstep(0.0, 0.09, d2)) * 0.45) * smoothstep(45.0, 28.0, dist) * uIce.w;
    bub *= smoothstep(0.05, 0.35, -N1.w + D1 * 0.4) * smoothstep(38.0, 10.0, dist) * uIce.w;
    // fresh cracks just under the surface: thin, sharp and white. Where they'd be finer than a pixel they fade out
    float fade = smoothstep(0.4, 0.1, length(fwidth(at)) * uIce.x), shallow = (1.0 - smoothstep(0.010, 0.010 + f1 * 1.5, d1)) * fade;
    // the fracture's own shadow: a slightly darker band either side of the bright line, which is what makes
    // it read as a plane in the ice rather than paint on it
    base *= 1.0 - (1.0 - smoothstep(0.0, 0.09, d1)) * fade * 0.12;
    // skate trails: thin curving scratches on the very top
    float trail = (1.0 - smoothstep(0.0, 0.004 + f3 * 1.2, tr)) * smoothstep(0.1, 0.35, N1.w) * smoothstep(60.0, 15.0, dist);
    base = mix(base, vec3(0.66, 0.82, 0.96), clamp(deep, 0.0, 1.0) * 0.5);
    base = mix(base, vec3(0.9, 0.95, 1.0), clamp(shallow * 0.75 + bub * 0.7, 0.0, 1.0));
    base = mix(base, vec3(0.86, 0.92, 0.98), trail * 0.45);
    // snow dust blown across the top in drifts (much more on the open sea)
    float fr = smoothstep(0.5 - uIce.y, 0.95 - uIce.y * 0.6, D1 * 0.7 + D2 * 0.3 + 0.5);
    base = mix(base, vec3(0.95, 0.97, 1.0), fr * 0.85);
    iceMatte = clamp(fr + shallow * 0.5 + trail * 0.3, 0.0, 1.0);
  }
#endif
  vec3 col; float glowOut = 0.0, hdrL = 0.0;
  vec3 v = normalize(uCam - vW);
#ifdef UNLIT
  col = base; glowOut = 0.6;
#else
  {
    // ---- lighting in linear space ----
    vec3 alb = lin(base), sunC = lin(uSunCol) * 1.2, skyC = lin(uSky), grdC = lin(uGround);
    float ndl = dot(n, uSunDir), nv = max(dot(n, v), 0.0);
    float sh = uShadow > 0.5 ? shadowF(vW, normalize(vN)) : 1.0;
    // sky light from above, bounce light from the snow below; faces pointing down see less sky
    // (snow reflects most of the light that hits it, so the bounce from below is strong and slightly warm in daylight)
    vec3 bounce = grdC * 1.15 + sunC * 0.12 * max(uSunDir.y, 0.0);
    vec3 hemi = mix(bounce, skyC, n.y * 0.5 + 0.5) * (0.8 + 0.2 * clamp(n.y * 0.5 + 0.5, 0.0, 1.0));
    vec3 hv = normalize(uSunDir + v);
    float fres = pow(1.0 - nv, 5.0), F = 0.04 + 0.96 * fres;
#ifdef CHAR
    if (uChar > 0.5 && vC.a < 0.44) {
      // ---- characters: soft, smooth, film-like shading (surface type in the vertex alpha) ----
      float code = vC.a;
      float gl = step(0.05, code) * step(code, 0.15), fa = step(0.15, code) * step(code, 0.24), sk = step(0.24, code) * step(code, 0.31);
      float fu = step(0.31, code) * step(code, 0.37), sn = step(0.37, code), pl = 1.0 - gl - fa - sk - fu - sn;
      // light wraps softly round the form; skin and snow let it bleed further
      float w = 0.3 * pl + 0.2 * gl + 0.45 * fa + 0.6 * sk + 0.5 * fu + 0.6 * sn;
      float lam = clamp(ndl, 0.0, 1.0), wr = clamp((ndl + w) / (1.0 + w), 0.0, 1.0);
      col = alb * (sunC * wr * sh + hemi * 0.95 + lin(uShade) * 0.5);
      // subsurface: warm red light at the edge of skin's shadow, cool blue in snow, a little in fur and felt
      vec3 sss = sk * vec3(1.0, 0.36, 0.22) + sn * vec3(0.4, 0.62, 1.0) + (fu + fa) * vec3(0.55) + pl * vec3(0.25);
      col += alb * sunC * sss * clamp(wr - lam, 0.0, 1.0) * 0.75 * (0.35 + 0.65 * sh);
      // highlights: sharp and bright on glossy things (eyes, candy, beaks), soft on skin, almost none on felt
      float shin = 90.0 * pl + 900.0 * gl + 14.0 * fa + 42.0 * sk + 22.0 * fu + 60.0 * sn;
      float ks = 0.4 * pl + 3.2 * gl + 0.03 * fa + 0.2 * sk + 0.06 * fu + 0.22 * sn;
      col += sunC * pow(max(dot(n, hv), 0.0), shin) * ks * sh * lam;
      col += skyC * F * (0.25 * pl + 1.1 * gl + 0.04 * fa + 0.12 * sk + 0.06 * fu + 0.2 * sn);
      // rim: a soft bright edge that lifts the shape off the background; felt and fur get a velvety sheen
      float rim = pow(1.0 - nv, 2.4);
      vec3 rimC = skyC * 0.6 + sunC * 0.3 * (0.5 + 0.5 * dot(-v, uSunDir));
      col += rimC * rim * (0.32 * pl + 0.18 * gl + 0.6 * fa + 0.26 * sk + 0.65 * fu + 0.4 * sn) * mix(alb * 1.6, vec3(1.0), 0.35) * (0.6 + 0.4 * sh) * uRim;
    } else
#endif
    {
    // diffuse: gently wrapped (light bleeds a little round the edge, more so in snow), optional cartoon step
    float wrap = 0.1 + snowy * 0.2;
    float dif = clamp((ndl + wrap) / (1.0 + wrap), 0.0, 1.0);
    dif = mix(dif, smoothstep(0.0, 0.07, ndl), uToon);
    // uAmb < 1: indoors (Material.amb), less sky and sun get in, so lamps and fires make warm pools of light
    vec3 light = sunC * dif * sh * (0.3 + 0.7 * uAmb) + hemi * 0.95 * uAmb + lin(uShade) * 0.5;
    // snowpack scatters blue light into its shadows
#ifdef SNOW
    light += skyC * vec3(0.5, 0.72, 1.0) * 0.22 * snowy * (1.0 - sh * clamp(ndl, 0.0, 1.0));
#endif
    col = alb * light * (1.0 + relief * 0.35 * snowy);
    // specular highlight (normalised Blinn-Phong) and Fresnel sky reflection
    float gloss = mix(18.0, 260.0, clamp(uSpec, 0.0, 1.0));
    float spec = pow(max(dot(n, hv), 0.0), gloss) * (gloss + 8.0) / 25.1 * F;
    col += sunC * spec * sh * max(ndl, 0.0) * (0.2 + uSpec * 0.8 + snowy * 0.3) * (1.0 - iceMatte * 0.8);
    col += skyC * F * (0.06 + uSpec * 0.5) * uAmb * (1.0 - iceMatte * 0.6);
    // snow glows a little when you look across it toward the sun (forward scattering)
#ifdef SNOW
    if (snowy > 0.0) col += sunC * snowy * pow(max(dot(-v, uSunDir), 0.0), 5.0) * (1.0 - nv) * 0.22 * sh;
#endif
    // subtle back-light on silhouettes
    col += sunC * pow(1.0 - nv, 3.0) * max(dot(-v, uSunDir), 0.0) * 0.18 * uRim;
    }
    // lamps and campfires
    for (int i = 0; i < 6; i++) {
      if (i >= uPLN) break;
      vec3 lv = uPL[i].xyz - vW; float dl = length(lv), rr = uPL[i].w;
      if (dl > rr) continue;
      float att = 1.0 - dl / rr; att = att * att / (1.0 + dl * dl * 0.06);
      float nl = clamp(dot(n, lv / dl) * 0.8 + 0.2, 0.0, 1.0);
      col += alb * uPLC[i].rgb * att * nl;
      col += uPLC[i].rgb * att * pow(max(dot(n, normalize(lv / dl + v)), 0.0), 40.0) * (0.15 + uSpec) * 0.6;
    }
#ifndef GROUND
    // an edge round the shape (Material.edge, v0.45), so white fur, white snowballs and white snow don't run together: up to
    // 1.0, only where the surface itself is pale; 1.0, all round (a team's colour); 2.0, a deeper shade of its own colour.
    // It's wider further off, where a thin one would be less than a pixel
    if (uEdge.a > 0.0) {
      float far = clamp(length(vW - uCam) * uPix * 11.0, 0.0, 1.0), lo = mix(0.44, 0.26, far), ed = smoothstep(lo, lo + mix(0.2, 0.28, far), 1.0 - nv);
      float pale = smoothstep(0.42, 0.78, dot(base, vec3(0.3, 0.45, 0.25)));
      vec3 ec = uEdge.a > 1.5 ? clamp(base - (1.0 - base) * 3.5, 0.0, 1.0) : uEdge.rgb;
      // (a team's colour is as bright at night; a plain edge gets dark along with everything else)
      float lit = uEdge.a > 0.99 && uEdge.a < 1.5 ? 1.0 : clamp(0.22 + dot(col, vec3(0.3, 0.5, 0.2)) * 1.3, 0.22, 1.0);
      col = mix(col, lin(ec) * 0.8 * lit, ed * (uEdge.a > 0.99 ? 0.92 : pale * uEdge.a));
    }
#endif
    if (uSparkle > 0.0 && dot(vW - uCam, vW - uCam) < 3600.0) { vec3 cell = floor(vW * 16.0); float s = hash(cell); vec3 f = fract(vW * 16.0) - 0.5; float pt = smoothstep(0.32, 0.05, length(f.xz)); float tw = step(0.993, s) * pt * (0.4 + 0.6 * sin(uTime * 3.5 + s * 60.0)); float sp = tw * uSparkle * clamp(n.y, 0.0, 1.0) * smoothstep(60.0, 8.0, length(vW - uCam)); col += (sunC * sh + 0.15) * sp * 2.5; glowOut += sp; }
    float e = vC.a;
    if (e > 0.515 && e < 0.545) {
      // window glass (EMIT.GLASS): by day you see the sky reflected over a dim, warm room (more reflection at a
      // glancing angle, a sharp glint of sun); as night falls the room behind it glows (alb is the room's light)
      vec3 rv = reflect(-v, n);
      vec3 refl = mix(grdC * 0.85, skyC * 1.2, smoothstep(-0.3, 0.5, rv.y));
      float glint = pow(max(dot(rv, uSunDir), 0.0), 400.0) * sh;
      vec3 day = alb * 0.2 + refl * (0.18 + 0.62 * F) + sunC * glint * 3.0;
      float gn = smoothstep(0.06, 0.75, uGlow);
      col = mix(day, alb * (1.7 + 1.5 * uGlow) + refl * 0.08, gn);
      glowOut = max(glowOut, gn * 0.7);
    } else if (e > 0.545 && e < 0.6) {
      // a window seen from inside (EMIT.SKY): bright daylight by day, deep blue at night
      float gn = smoothstep(0.06, 0.75, uGlow);
      col = mix(skyC * 1.6 + vec3(0.2, 0.22, 0.25), vec3(0.025, 0.04, 0.11), gn);
      glowOut = max(glowOut, (1.0 - gn) * 0.35);
    } else if (e > 0.44) {
      float g = e < 0.6 ? uGlow : 1.0, soft = e < 0.485 ? 1.0 : 0.0; // soft (EMIT.SOFT): ice, a faint night glow
      float tw = e > 0.86 ? 0.45 + 0.55 * (0.5 + 0.5 * sin(uTime * 2.4 + hash(floor(vW * 4.0)) * 40.0)) : 1.0;
      col = mix(col, alb * (1.8 + 1.5 * g) * tw, clamp(g, 0.0, 1.0) * (1.0 - soft * 0.6));
      glowOut = max(glowOut, g * tw * (e < 0.6 ? 0.8 : 1.0) * (1.0 - soft * 0.7));
    }
    col += lin(uEmis) * 2.0;
    // exposure, then the film curve, then back to display space
    col *= uExpo;
    hdrL = dot(col, vec3(0.2126, 0.7152, 0.0722));
    col = sqrt(aces(col));
  }
#endif
  float d = length(vW - uCam);
  float f = clamp(1.0 - exp(-d * d * uFogD * uFogD), 0.0, 1.0);
  // height haze: low valleys gather a little more mist
  f = max(f, clamp((1.0 - exp(-d * uFogD * 0.35)) * smoothstep(8.0, -2.0, vW.y) * 0.35, 0.0, 1.0));
  // (the clearer the air, the more of a far mountain, the castle or the Great Tree still shows through it)
  f = min(f, 0.77 + uFogD * 10.0);
  col = mix(col, uFog, f);
  glowOut = max(glowOut, clamp((hdrL - 1.6) * 0.35, 0.0, 0.7));
  // frosted and cracked ice is less see-through than clear ice
#ifdef ICE
  float aOut = uAlpha < 0.999 ? min(0.97, mix(uAlpha, 1.0, iceMatte * 0.75)) : uAlpha;
#else
  float aOut = uAlpha;
#endif
  o = vec4(col, aOut < 0.999 ? aOut : glowOut * (1.0 - f) * uGlowK);
}`;

// ---- the ice of the Whoosh (v0.37, Material.glacier): walls you slide past at sixty miles an hour ----
// A small shader of its own: no shadows, no snow, no sun to speak of, just ice with depth in it. The uv runs along the
// slide and round it (metres), so scratches streak the way you're going; two layers under the surface slide against it
// as you move (looking into ice), and lamps shine a little way through. Vertex alpha: frost (0 to 0.4), or a glow code.
const GLACIER_FS = `
precision highp float;
in vec3 vN; in vec4 vC; in vec3 vW; in vec2 vUV;
uniform vec3 uSky, uGround, uFog, uCam, uTint, uEmis; uniform float uFogD, uTime, uAlpha, uExpo, uSpec, uGlowK, uSnow;
uniform vec4 uPL[6]; uniform vec4 uPLC[6]; uniform int uPLN; uniform sampler2D uNoise;
out vec4 o;
vec3 aces(vec3 x){ return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
vec4 gt(vec2 q){ vec4 t = texture(uNoise, q * (1.0 / 32.0)) - 0.5; return vec4(t.x * 1.5, t.yz * 4.0, t.w * 1.5); }
void main(){
  vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n;
  vec3 e = uCam - vW; float d = length(e); vec3 v = e / d;
  // which way the uv runs across the surface here
  vec3 dp1 = dFdx(vW), dp2 = dFdy(vW); vec2 du1 = dFdx(vUV), du2 = dFdy(vUV);
  vec3 a1 = cross(dp2, n), a2 = cross(n, dp1), T = a1 * du1.x + a2 * du2.x, B = a1 * du1.y + a2 * du2.y;
  float im = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-12)); T *= im; B *= im;
  float nv = max(dot(n, v), 0.0); vec2 vt = vec2(dot(v, T), dot(v, B)), par = -vt * 0.76 / sqrt(1.0 - 0.58 * min(dot(vt, vt), 1.0)); // (bent on the way in, as ice does)
  float far = smoothstep(70.0, 16.0, d), glow = vC.a > 0.44 ? 1.0 : 0.0, frost = glow > 0.5 ? 0.0 : clamp(vC.a * 2.5, 0.0, 1.0);
  // the surface: long scratches along it (uSnow: how strongly), and gentle dents
  vec4 s1 = gt(vUV * vec2(0.55, 7.0)), s2 = gt(vUV * vec2(1.1, 1.3) + 3.7);
  vec3 nb = normalize(n - (B * s1.z * 0.11 * uSnow + (T * s2.y + B * s2.z) * (0.10 + frost * 0.16)) * (0.35 + 0.65 * far));
  // under it: big soft clouds of milk and blue, and thin white cracks nearer the top
  float deep = gt((vUV + par * 0.8) * 0.21 + 9.0).x + gt((vUV + par * 0.5) * 0.55 + 1.7).x * 0.5;
  // (cracks: long fracture planes, nearly straight, that come and go)
  vec2 q = vUV + par * 0.18; vec4 c1 = gt(q * 0.42 + 21.0); vec2 l = vec2(dot(q, vec2(0.165, 0.085)) + c1.x * 0.13, dot(q, vec2(-0.06, 0.19)) + c1.x * 0.16 + 0.3), fw = fwidth(l) * 0.9 + 0.0010, k2 = abs(fract(l) - 0.5);
  float crack = max((1.0 - smoothstep(fw.x * 0.5, fw.x * 1.6, k2.x)) * smoothstep(0.02, 0.2, c1.w), (1.0 - smoothstep(fw.y * 0.5, fw.y * 1.6, k2.y)) * smoothstep(0.0, -0.2, c1.w)) * far;
  vec3 base = vC.rgb * vC.rgb * uTint, ice = mix(base * vec3(0.22, 0.42, 0.72), base * vec3(1.35, 1.35, 1.24) + 0.012, smoothstep(-0.4, 0.55, deep * min(1.0, 0.25 + uSnow * 0.75)));
  ice = mix(ice, vec3(0.62, 0.86, 1.0) * (0.35 + 0.65 * max(base.b, max(base.r, base.g))), crack * 0.34 * (1.0 - frost));
  vec3 snow = mix(vec3(0.66, 0.78, 0.95), base, 0.22); float fk = smoothstep(0.12, 0.75, frost + s2.x * 0.45 * step(0.02, frost)); vec3 alb = mix(ice, snow, fk);
  vec3 hemi = mix(uGround, uSky, nb.y * 0.5 + 0.5); hemi *= hemi;
  vec3 col = alb * hemi * 1.2;
  // (a soft light from high up, so lumps, columns and crystals have a bright side and a dark one)
  float key = dot(nb, vec3(0.52, 0.66, 0.54)); col += alb * uSky * (max(key, 0.0) * 0.75 + max(-key, 0.0) * 0.12);
  float gloss = mix(90.0, 9.0, fk), ks = mix(0.75 + uSpec, 0.06, fk);
  for (int i = 0; i < 6; i++) {
    if (i >= uPLN) break;
    vec3 lv = uPL[i].xyz - vW; float dl = length(lv), rr = uPL[i].w; if (dl > rr) continue; lv /= dl;
    float at = 1.0 - dl / rr; at = at * at / (1.0 + dl * dl * 0.03);
    // (some of a lamp's light goes into the ice and comes out all round: that's the 0.42 however it's facing)
    col += alb * uPLC[i].rgb * at * (max(dot(nb, lv), 0.0) * 0.85 + mix(0.42, 0.12, fk) * (0.6 + 0.8 * max(deep, 0.0)));
    col += uPLC[i].rgb * at * pow(max(dot(nb, normalize(lv + v)), 0.0), gloss) * ks * 0.55;
  }
  // looking along it, ice turns into a mirror: here, a cool sheen
  float fr = pow(1.0 - max(dot(nb, v), 0.0), 4.0); col += uSky * uSky * fr * mix(0.9, 0.25, fk);
  if (glow > 0.5) col = mix(col, base * (2.1 + 0.5 * sin(uTime * 1.7 + vUV.x * 0.4)), 0.85);
  col += uEmis * uEmis * 2.0 * base; col *= uExpo;
  float hot = clamp((dot(col, vec3(0.21, 0.72, 0.07)) - 1.1) * 0.5, 0.0, 0.6);
  col = sqrt(aces(col));
  float f = 1.0 - exp(-d * d * uFogD * uFogD); col = mix(col, uFog, f);
  o = vec4(col, uAlpha < 0.999 ? mix(uAlpha, 1.0, max(fk * 0.8, fr * 0.6)) : max(glow * 0.8, hot) * (1.0 - f) * uGlowK);
}`;

// ---- the ice, painted once at start-up (v0.41) ----
// A tile twelve cells across that joins up with itself. Red: how far it is to the nearest fresh crack; green: the same
// for the deep fracture planes; blue: how far to the nearest skate trail; alpha: trapped bubbles (22 to a tile).
const ICE_FS = `
precision highp float; in vec2 vUV; out vec4 o;
float h2(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec2 h22(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz) * p3.zy) * 2.0 - 1.0; }
vec2 g2(vec2 i, float P){ return h22(mod(i, P) + 5.0); }
float gn(vec2 p, float P){ vec2 i = floor(p), f = fract(p), u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float a = dot(g2(i, P), f), b = dot(g2(i + vec2(1.0, 0.0), P), f - vec2(1.0, 0.0)), c = dot(g2(i + vec2(0.0, 1.0), P), f - vec2(0.0, 1.0)), d = dot(g2(i + 1.0, P), f - 1.0);
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y); }
// distance to the nearest border between Voronoi cells (exact, two passes), and a hash for the pair of cells
// either side of that border (the same from both sides), used to leave some borders uncracked
vec2 edge(vec2 p, float P){
  vec2 i = floor(p), f = fract(p), mg = vec2(0.0), mr = vec2(0.0); float md = 8.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(float(x), float(y)), r = g + 0.5 + 0.42 * g2(i + g, P) - f; float d = dot(r, r); if (d < md) { md = d; mr = r; mg = g; } }
  float ed = 8.0, id = 0.0;
  for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) {
    vec2 g = mg + vec2(float(x), float(y)), r = g + 0.5 + 0.42 * g2(i + g, P) - f, dr = r - mr;
    if (dot(dr, dr) > 0.0001) { float e = dot(0.5 * (mr + r), normalize(dr)); if (e < ed) { ed = e; vec2 A = mod(i + mg, P), B = mod(i + g, P); id = h2(min(A, B) * 3.0 + max(A, B) * 7.0 + A.x * B.y + A.y * B.x + 17.0); } }
  }
  return vec2(ed, id);
}
// a crack network: jagged (warped) cell borders; keep: the share of borders that are cracked; a crack runs out partway
// along a border rather than outlining whole cells. Where there's no crack, the distance says it's a long way off.
float crack(vec2 uv, float keep, float off){
  vec2 q = uv * 12.0; float mw = gn(uv * 60.0 + off, 60.0);
  vec2 qw = q + vec2(gn(uv * 10.0 + off, 10.0), gn(uv * 10.0 + 5.2 + off, 10.0)) * 0.34 + vec2(mw, -mw) * 0.045, e = edge(qw + off, 12.0);
  float run = smoothstep(-0.12, 0.22, gn(uv * 18.0 + floor(e.y * 23.0), 18.0));
  return e.x + (1.0 - step(1.0 - keep, e.y) * run) * 0.12;
}
void main(){
  vec2 bq = vUV * 22.0, bi = floor(bq), bf = fract(bq) - 0.5 - 0.33 * h22(bi + 3.0); float br = 0.05 + 0.08 * h2(bi + 9.0);
  o = vec4(clamp(crack(vUV, 0.5, 0.0) / 0.1, 0.0, 1.0), clamp(crack(vUV, 0.85, 3.0) / 0.1, 0.0, 1.0), clamp(abs(gn(vUV * 3.0 + 2.0, 3.0)) / 0.06, 0.0, 1.0),
    (1.0 - smoothstep(br * 0.55, br, length(bf))) * step(0.55, h2(bi)));
}`;

const DEPTH_VS = `
layout(location=0) in vec3 aPos;
#ifdef INST
layout(location=3) in vec4 aI0; layout(location=4) in vec4 aI1; layout(location=5) in vec4 aI2; layout(location=6) in vec4 aI3;
#endif
uniform mat4 uModel, uLVP;
void main(){
  mat4 M = uModel;
#ifdef INST
  M = M * mat4(aI0, aI1, aI2, aI3);
#endif
  gl_Position = uLVP * M * vec4(aPos, 1.0);
}`;
const DEPTH_FS = `precision mediump float; out vec4 o; void main(){ o = vec4(1.0); }`;

const SKY_VS = `
layout(location=0) in vec2 aP; out vec2 vP;
void main(){ vP = aP; gl_Position = vec4(aP, 1.0, 1.0); }`;
const SKY_FS = `
precision highp float;
in vec2 vP; out vec4 o;
uniform mat4 uInv; uniform vec3 uCam, uZen, uHor, uFog, uSunDir, uSunCol; uniform float uNight, uAurora, uTime, uCloud; uniform sampler2D uNoise;
float hash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
// (clouds and northern lights from the same baked noise as the snow, v0.41: they were fifty hashes a pixel)
float n2(vec2 p){ return textureLod(uNoise, p * (1.0 / 32.0) + 0.37, 0.0).x * 1.75 - 0.375; }
void main(){
  vec4 a = uInv * vec4(vP, 1.0, 1.0);
  vec3 dir = normalize(a.xyz / a.w - uCam);
  float y = dir.y;
  vec3 col = mix(uHor, uZen, pow(clamp(y, 0.0, 1.0), 0.5));
  float sd = max(dot(dir, uSunDir), 0.0);
  float glow = pow(sd, 900.0) * 4.0;
  col += uSunCol * (glow + pow(sd, 14.0) * 0.28 + pow(sd, 3.0) * 0.1) * (1.0 - uNight * 0.9);
  float md = dot(dir, -uSunDir);
  float moon = smoothstep(0.9988, 0.9993, md) * uNight;
  col += vec3(0.95, 0.97, 1.0) * moon * 1.2 + vec3(0.4, 0.5, 0.8) * pow(max(md, 0.0), 40.0) * uNight * 0.25;
  if (uNight > 0.01) { vec3 sp = dir * 160.0; float s = hash(floor(sp));
  col += step(0.9968, s) * uNight * smoothstep(0.02, 0.25, y) * (0.55 + 0.45 * sin(uTime * 2.0 + s * 90.0)); }
  if (uAurora > 0.01 && y > 0.04) {
    vec2 q = dir.xz / (y + 0.35);
    vec3 ac = vec3(0.0);
    for (int i = 0; i < 3; i++) {
      float fi = float(i);
      float w = sin(q.x * (0.9 + fi * 0.35) + uTime * (0.07 + fi * 0.03) + n2(q * 0.9 + fi * 3.0 + uTime * 0.05) * 3.0);
      float band = smoothstep(0.55, 1.0, w) * (0.6 + 0.4 * n2(vec2(q.y * 3.0 + fi, uTime * 0.2)));
      ac += band * mix(vec3(0.15, 1.0, 0.55), vec3(0.75, 0.35, 1.0), clamp(fi * 0.45 + 0.3 * sin(q.y + uTime * 0.1), 0.0, 1.0));
    }
    col += ac * smoothstep(0.04, 0.3, y) * (1.0 - smoothstep(0.55, 0.98, y)) * uAurora * 0.55;
    glow += length(ac) * uAurora * 0.25;
  }
  // (read before the branch, so the mip level comes out right: towards the horizon the clouds crowd together)
  vec2 cq = dir.xz / (max(y, -0.05) + 0.18) * 0.55 + vec2(uTime * 0.004, uTime * 0.0015);
  vec4 k1 = texture(uNoise, cq * (0.8 / 32.0) + 0.11) - 0.5, k2 = texture(uNoise, cq * (1.63 / 32.0) + 0.43) - 0.5, k3 = texture(uNoise, cq * (3.4 / 32.0) + 0.77) - 0.5, k4 = texture(uNoise, cq * (7.9 / 32.0) + 0.29) - 0.5;
  if (uCloud > 0.0 && y > -0.05) {
    // painterly cumulus: dense near the horizon, lit from the sun side
    float dens = 0.484 + (k1.x * 0.5 + k2.x * 0.27 + k3.x * 0.13 + k4.x * 0.07) * 1.78;
    float cov = mix(0.62, 0.42, uCloud);
    float c = smoothstep(cov, cov + 0.16, dens) * smoothstep(-0.02, 0.12, y) * (1.0 - smoothstep(0.55, 0.9, y));
    float lightSide = dot(k1.yz * 1.9 + k2.yz * 2.1 + k3.yz * 2.1 + k4.yz * 1.3, uSunDir.xz * 0.06); // (the slope towards the sun)
    vec3 cloudLit = mix(vec3(1.0), uSunCol * 1.05 + 0.1, 0.25) * (1.0 - uNight * 0.75);
    vec3 cloudShade = mix(uHor, uZen, 0.35) * mix(0.95, 0.55, uNight) + vec3(0.05, 0.05, 0.1);
    vec3 cc = mix(cloudShade, cloudLit, clamp(0.55 + lightSide * 3.0, 0.0, 1.0));
    cc += uSunCol * pow(sd, 6.0) * 0.5 * c;
    col = mix(col, cc, c * 0.92);
  }
  col = mix(uFog, col, smoothstep(-0.04, 0.2, y));
  o = vec4(col, clamp(glow * 0.5, 0.0, 1.0));
}`;

const PT_VS = `
layout(location=0) in vec3 aP; layout(location=1) in float aS; layout(location=2) in vec4 aC;
uniform mat4 uVP; uniform float uScale, uFogD; uniform vec3 uCam;
#ifdef SNOW
uniform float uTime; uniform vec3 uBox; uniform vec2 uWind; uniform float uFall; uniform vec3 uDrift;
#endif
out vec4 vC; out float vF;
void main(){
  vec3 p = aP;
#ifdef SNOW
  float sp = 0.6 + aS * 0.35;
  p += vec3(uDrift.x, -uDrift.y * sp, uDrift.z);
  p.x += sin(uTime * 1.3 + aP.y * 0.7) * 0.4; p.z += cos(uTime * 1.1 + aP.x * 0.5) * 0.4;
  p = mod(p - uCam + uBox * 0.5, uBox) + uCam - uBox * 0.5;
#endif
  gl_Position = uVP * vec4(p, 1.0);
  gl_PointSize = clamp(aS * uScale / gl_Position.w, 1.0, 256.0);
  float d = length(p - uCam); vF = clamp(1.0 - exp(-d * d * uFogD * uFogD), 0.0, 1.0);
  vC = aC;
}`;
const PT_FS = `
precision mediump float; in vec4 vC; in float vF; out vec4 o; uniform vec3 uFog; uniform float uAdd;
void main(){
  vec2 d = gl_PointCoord - 0.5; float r = length(d);
  float a = smoothstep(0.5, 0.1, r) * vC.a;
  vec3 c = uAdd > 0.5 ? vC.rgb : mix(vC.rgb, uFog, vF);
  o = vec4(c, a * (uAdd > 0.5 ? (1.0 - vF) : 1.0));
}`;


const POST_VS = `
layout(location=0) in vec2 aP; out vec2 vUV;
void main(){ vUV = aP * 0.5 + 0.5; gl_Position = vec4(aP, 0.0, 1.0); }`;
const BRIGHT_FS = `
precision mediump float; in vec2 vUV; out vec4 o; uniform sampler2D uCol; uniform vec2 uTexel;
void main(){
  vec4 c = (texture(uCol, vUV + vec2(-1.0, -1.0) * uTexel) + texture(uCol, vUV + vec2(1.0, -1.0) * uTexel) + texture(uCol, vUV + vec2(-1.0, 1.0) * uTexel) + texture(uCol, vUV + vec2(1.0, 1.0) * uTexel)) * 0.25;
  float l = dot(c.rgb, vec3(0.299, 0.587, 0.114));
  o = vec4(c.rgb * c.a + c.rgb * max(l - 0.985, 0.0) * 4.0, 1.0);
}`;
const BLUR_FS = `
precision mediump float; in vec2 vUV; out vec4 o; uniform sampler2D uCol; uniform vec2 uDir;
void main(){
  vec3 c = texture(uCol, vUV).rgb * 0.2270270270;
  c += (texture(uCol, vUV + uDir * 1.3846153846).rgb + texture(uCol, vUV - uDir * 1.3846153846).rgb) * 0.3162162162;
  c += (texture(uCol, vUV + uDir * 3.2307692308).rgb + texture(uCol, vUV - uDir * 3.2307692308).rgb) * 0.0702702703;
  o = vec4(c, 1.0);
}`;
// soft contact shading at half size (v0.41; it was the dearest part of the finishing pass at full size): where the
// surroundings bend towards you on both sides (the foot of a wall, where feet meet snow, inside corners) it gets a little
// darker. Pairs of opposite samples, so flat ground at any angle gets nothing; big depth jumps (silhouettes) are
// ignored, so no halos or lines.
const AO_FS = `
precision highp float; in vec2 vUV; out vec4 o; uniform sampler2D uDepth; uniform vec2 uTexel; uniform float uNear, uFar, uProj, uAO;
float lin(float d){ float z = d * 2.0 - 1.0; return 2.0 * uNear * uFar / (uFar + uNear - z * (uFar - uNear)); }
void main(){
  float dc = lin(texture(uDepth, vUV).r), occ = 0.0;
  if (dc < 70.0) {
    // fixed directions and two radii (no random noise); weights fade smoothly near the depth limit
    float rad = clamp(0.7 * uProj / dc, 2.5, 30.0), lo = 0.05 + dc * 0.006, hi = lo + 0.18 + dc * 0.02;
    for (int i = 0; i < 4; i++) {
      float a = float(i) * 0.7853982 + 0.39; vec2 dir = vec2(cos(a), sin(a)) * uTexel;
      for (int k = 0; k < 2; k++) {
        float rr = rad * (k == 0 ? 1.0 : 0.5), d1 = lin(texture(uDepth, vUV + dir * rr).r), d2 = lin(texture(uDepth, vUV - dir * rr).r);
        // gentle folds in the ground (a few cm at the sample radius) are not contact: they must not draw lines
        occ += smoothstep(lo, hi, dc - 0.5 * (d1 + d2)) * (1.0 - smoothstep(0.22, 0.6, abs(d1 - dc))) * (1.0 - smoothstep(0.22, 0.6, abs(d2 - dc)));
      }
    }
    occ *= 0.125 * 0.45 * uAO * (1.0 - smoothstep(35.0, 70.0, dc));
  }
  o = vec4(occ, occ, occ, 1.0);
}`;
// The finishing pass, always at the full size of the screen's picture. The scene itself may be drawn smaller (the
// automatic quality, governor.js): this smooths its edges, brings it up to size and sharpens it, so it stays crisp.
const COMP_FS = `
precision highp float; in vec2 vUV; out vec4 o;
uniform sampler2D uCol, uAOT, uBloom; uniform vec2 uTexel; uniform float uBloomK, uSat, uVig, uTime, uRush, uSharp;
float hh(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec3 fxaa(vec2 uv){
  vec3 nw = texture(uCol, uv + vec2(-1.0, -1.0) * uTexel).rgb, ne = texture(uCol, uv + vec2(1.0, -1.0) * uTexel).rgb;
  vec3 sw = texture(uCol, uv + vec2(-1.0, 1.0) * uTexel).rgb, se = texture(uCol, uv + vec2(1.0, 1.0) * uTexel).rgb, m = texture(uCol, uv).rgb;
  vec3 L = vec3(0.299, 0.587, 0.114), av = (nw + ne + sw + se) * 0.25;
  float lnw = dot(nw, L), lne = dot(ne, L), lsw = dot(sw, L), lse = dot(se, L), lm = dot(m, L);
  float mn = min(lm, min(min(lnw, lne), min(lsw, lse))), mx = max(lm, max(max(lnw, lne), max(lsw, lse)));
  // (sharpening: away from the average of what's round it, never past the brightest or darkest of it by much)
  if (mx - mn < max(0.04, mx * 0.12)) return m + clamp((m - av) * uSharp, -0.03, 0.03);
  vec2 dir = vec2(-((lnw + lne) - (lsw + lse)), ((lnw + lsw) - (lne + lse)));
  float red = max((lnw + lne + lsw + lse) * 0.03125, 0.0078);
  float rcp = 1.0 / (min(abs(dir.x), abs(dir.y)) + red);
  dir = clamp(dir * rcp, -8.0, 8.0) * uTexel;
  vec3 a = 0.5 * (texture(uCol, uv + dir * (1.0 / 3.0 - 0.5)).rgb + texture(uCol, uv + dir * (2.0 / 3.0 - 0.5)).rgb);
  vec3 b = a * 0.5 + 0.25 * (texture(uCol, uv - dir * 0.5).rgb + texture(uCol, uv + dir * 0.5).rgb);
  float lb = dot(b, L);
  vec3 r = (lb < mn || lb > mx) ? a : b;
  return clamp(r + (r - av) * uSharp, min(min(nw, ne), min(min(sw, se), r)), max(max(nw, ne), max(max(sw, se), r)));
}
void main(){
  vec3 c = fxaa(vUV);
  // speed (uRush 0..1, sledding fast): the edges of the view smear outward from the middle, and thin rays of
  // rushing air flicker in from the sides. The middle (you and where you're going) stays sharp.
  if (uRush > 0.01) {
    vec2 d = vUV - vec2(0.5, 0.47);
    float r = length(d * vec2(uTexel.y / uTexel.x, 1.0)), m = smoothstep(0.16, 0.6, r) * uRush;
    if (m > 0.003) {
      vec3 acc = c;
      float j = hh(gl_FragCoord.xy) - 0.5; // dithered sample spacing: a smooth smear instead of stepped copies
      for (int k = 1; k <= 5; k++) acc += texture(uCol, vUV - d * ((float(k) + j) * 0.016 * m)).rgb;
      c = acc / 6.0;
      float ang = atan(d.y, d.x) * 38.0, cell = floor(ang);
      float ray = step(0.86, hh(vec2(cell, floor(uTime * 10.0)))) * (1.0 - smoothstep(0.04, 0.2, abs(fract(ang) - 0.5)));
      c = mix(c, vec3(1.0), ray * smoothstep(0.3, 0.75, r) * uRush * 0.32);
    }
  }
#ifdef AO
  c *= 1.0 - texture(uAOT, vUV).r;
#endif
#ifdef BLOOM
  c += texture(uBloom, vUV).rgb * uBloomK;
#endif
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  c = mix(vec3(l), c, uSat);
  c = (c - 0.5) * 1.06 + 0.5;
  // gentle split tone: warm highlights, cool shadows
  c += vec3(0.012, 0.006, -0.008) * smoothstep(0.55, 1.0, l) + vec3(-0.008, 0.0, 0.02) * (1.0 - smoothstep(0.0, 0.45, l));
  c *= mix(1.0, 1.0 - uVig, smoothstep(0.42, 0.95, length((vUV - 0.5) * vec2(1.15, 1.0)) * 1.25));
  // a whisper of film grain hides banding in the sky and fog
  c += (hh(gl_FragCoord.xy + fract(uTime) * 91.7) - 0.5) * 0.014;
  o = vec4(clamp(c, 0.0, 1.0), 1.0);
}`;

export class Renderer {
  constructor(canvas, opts = {}) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', { antialias: !!opts.antialias, alpha: false, depth: true, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!opts.preserve });
    if (!gl) throw new Error('WebGL2 not available');
    this.gl = gl;
    this.programs = {}; this.asked = {};
    this.shadowSize = opts.shadowSize ?? 2048;
    this.dprCap = opts.dprCap ?? 2;
    this.scale = 1; // dynamic resolution multiplier (engine/governor.js)
    this.pixelBudget = 0; // most pixels a frame may have before the scale (0: no limit; touch devices get one)
    this.distMul = 1; this.noShadows = false; // governor savings: shorter draw distances, shadows off
    this.post = opts.post !== false; this.postBloom = opts.bloom ?? 0.9; this.postFbo = null;
    this.stats = { calls: 0, tris: 0 };
    this.lvp = m4.create();
    this.lit = []; this.frame = 0; this.cullOn = true; // (the lit programs by their key; see litProg)
    this.sharp = 0.14; // how much the finishing pass sharpens (more when the scene is drawn smaller)
    this.lodMul = 1; this.outMul = 1; // how far the full scenery reaches; how big the finished picture is (governor)
    this.list = { opaque: [], trans: [], points: [], movers: [], still: [], up: [] };
    this.sun = { S: 44, mat: m4.create(), dir: [0, 1, 0], c: [0, 0, 0], id: 0, nodes: [], at: 0, ok: false }; this.dyn = new Float32Array(4);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.enable(gl.CULL_FACE);
    this.initShadow();
    this.dummyShadow = this.depthTex(1);
    this.skyVao = this.quadVao();
    this.white = this.makeTexture(null);
    this.noiseTex = this.makeNoiseTexture();
    this.iceTex = this.paintIce(1536);
    this.lost = false;
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; });
    canvas.addEventListener('webglcontextrestored', () => location.reload());
  }

  // Asks for a program without waiting for it: the browser makes it on another thread while we get on with the village
  // (v0.47; asking how it's getting on is what makes everything wait, so that's left to `prog`)
  ask(name, vs, fs, defs = []) {
    const key = name + defs.join(','); if (this.programs[key] || this.asked[key]) return; const gl = this.gl;
    const head = '#version 300 es\n' + defs.map((d) => '#define ' + d + '\n').join('');
    const mk = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, head + src); gl.compileShader(s); return s; };
    const p = gl.createProgram(), v = mk(gl.VERTEX_SHADER, vs), f = mk(gl.FRAGMENT_SHADER, fs);
    gl.attachShader(p, v); gl.attachShader(p, f); gl.linkProgram(p); this.asked[key] = { p, v, f };
  }
  prog(name, vs, fs, defs = []) {
    const key = name + defs.join(',');
    if (this.programs[key]) return this.programs[key];
    const gl = this.gl; this.ask(name, vs, fs, defs); const { p, v, f } = this.asked[key]; delete this.asked[key];
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      for (const s of [v, f]) if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error('Shader error (' + key + '): ' + gl.getShaderInfoLog(s));
      throw new Error('Link error (' + key + '): ' + gl.getProgramInfoLog(p));
    }
    const u = {};
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const info = gl.getActiveUniform(p, i); u[info.name.replace(/\[0\]$/, "")] = gl.getUniformLocation(p, info.name); }
    return (this.programs[key] = { p, u, v: Object.create(null), m: null, mf: -1, f: -1 }); // (v: what each uniform holds now; m, mf: the last material and when)
  }

  depthTex(size) {
    const gl = this.gl, t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT16, size, size); // (16 bits are 4 mm here, and half the memory traffic)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    return t;
  }
  depthTarget(size) {
    const gl = this.gl, tex = this.depthTex(size), fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, tex, 0);
    gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { tex, fbo, size };
  }
  // Shadows (v0.41). The village doesn't move, so its shadows are drawn once onto a big map and kept: that used to be
  // half of everything drawn, every frame. A second big map is filled a little at a time when you've walked on or the
  // sun has, then the two swap. People, creatures and whatever else moves get a small map of their own each frame.
  initShadow() {
    this.shadowTex = null; this.maps = null; this.moverMap = null; this.baking = null; if (this.sun) this.sun.ok = false;
    if (!this.shadowSize) return;
    this.maps = [this.depthTarget(this.shadowSize), this.depthTarget(this.shadowSize)]; this.moverMap = this.depthTarget(1024);
    this.shadowTex = this.maps[0].tex;
  }
  setShadowSize(size) {
    const gl = this.gl;
    for (const m of [...(this.maps || []), this.moverMap]) if (m) { gl.deleteTexture(m.tex); gl.deleteFramebuffer(m.fbo); }
    this.shadowSize = size; this.initShadow();
  }

  colorTex(w, h, filter) {
    const gl = this.gl, t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }
  ensurePost(w, h) {
    const gl = this.gl, P = this.postFbo;
    if (P && P.w === w && P.h === h) return P;
    if (P) { for (const t of [P.col, P.dep, P.b1, P.b2, P.ao]) gl.deleteTexture(t); for (const f of [P.fbo, P.f1, P.f2, P.fa]) gl.deleteFramebuffer(f); }
    const col = this.colorTex(w, h, gl.LINEAR);
    const dep = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, dep);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, w, h, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, col, 0);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, dep, 0);
    const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    const bw = Math.max(1, w >> 2), bh = Math.max(1, h >> 2), aw = Math.max(1, w >> 1), ah = Math.max(1, h >> 1);
    const b1 = this.colorTex(bw, bh, gl.LINEAR), b2 = this.colorTex(bw, bh, gl.LINEAR), ao = this.colorTex(aw, ah, gl.LINEAR);
    const mk = (t) => { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return f; };
    const f1 = mk(b1), f2 = mk(b2), fa = mk(ao);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (!ok) { this.post = false; this.postBroken = true; console.warn('[renderer] post-processing unavailable'); }
    return (this.postFbo = { w, h, col, dep, fbo, b1, b2, f1, f2, bw, bh, ao, fa, aw, ah });
  }
  postPasses(cam, env, w, h, W, H) {
    const gl = this.gl, P = this.postFbo, Q = this.skyVao, ao = this.postAO > 0, bk = this.postBloom * (env.bloom ?? 1), bloom = bk > 0;
    if (!ao) gl.invalidateFramebuffer(gl.FRAMEBUFFER, [gl.DEPTH_ATTACHMENT]); // (nobody reads it: don't write it out)
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); this.cullOn = false; gl.depthMask(false);
    gl.bindVertexArray(Q);
    const bind = (unit, tex) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex); };
    let pr;
    if (ao) {
      pr = this.prog('ao', POST_VS, AO_FS); gl.useProgram(pr.p); gl.bindFramebuffer(gl.FRAMEBUFFER, P.fa); gl.viewport(0, 0, P.aw, P.ah);
      bind(0, P.dep); gl.uniform1i(pr.u.uDepth, 0); gl.uniform2f(pr.u.uTexel, 1 / w, 1 / h); gl.uniform1f(pr.u.uNear, cam.near); gl.uniform1f(pr.u.uFar, cam.far);
      gl.uniform1f(pr.u.uProj, h / (2 * Math.tan(cam.fov / 2))); gl.uniform1f(pr.u.uAO, this.postAO); gl.drawArrays(gl.TRIANGLES, 0, 3); this.stats.calls++;
    }
    if (bloom) { // bright pass + downsample, then a blur each way
      pr = this.prog('bright', POST_VS, BRIGHT_FS);
      gl.useProgram(pr.p); gl.bindFramebuffer(gl.FRAMEBUFFER, P.f1); gl.viewport(0, 0, P.bw, P.bh);
      bind(0, P.col); gl.uniform1i(pr.u.uCol, 0); gl.uniform2f(pr.u.uTexel, 1 / w, 1 / h);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      pr = this.prog('blur', POST_VS, BLUR_FS); gl.useProgram(pr.p); gl.uniform1i(pr.u.uCol, 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, P.f2); bind(0, P.b1); gl.uniform2f(pr.u.uDir, 1.6 / P.bw, 0); gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindFramebuffer(gl.FRAMEBUFFER, P.f1); bind(0, P.b2); gl.uniform2f(pr.u.uDir, 0, 1.6 / P.bh); gl.drawArrays(gl.TRIANGLES, 0, 3); this.stats.calls += 3;
    }
    // composite
    pr = this.prog('comp', POST_VS, COMP_FS, ao ? (bloom ? ['AO', 'BLOOM'] : ['AO']) : bloom ? ['BLOOM'] : []); gl.useProgram(pr.p);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H);
    bind(0, P.col); gl.uniform1i(pr.u.uCol, 0); if (ao) { bind(1, P.ao); gl.uniform1i(pr.u.uAOT, 1); } if (bloom) { bind(2, P.b1); gl.uniform1i(pr.u.uBloom, 2); gl.uniform1f(pr.u.uBloomK, bk); }
    gl.uniform2f(pr.u.uTexel, 1 / w, 1 / h); gl.uniform1f(pr.u.uSharp, this.sharp + Math.min(1, 1 - w / W) * 0.8);
    gl.uniform1f(pr.u.uSat, env.saturation ?? 1.05); gl.uniform1f(pr.u.uVig, env.vignette ?? 0.2);
    gl.uniform1f(pr.u.uTime, env.time || 0); gl.uniform1f(pr.u.uRush, env.rush || 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true); for (const k of [1, 2]) bind(k, null); gl.activeTexture(gl.TEXTURE0);
    this.stats.calls++;
  }

  quadVao() {
    const gl = this.gl, vao = gl.createVertexArray(), b = gl.createBuffer();
    gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    return vao;
  }

  // Upload a packed GeometryBuilder result: its different corners once each, the triangles over them, and a second list
  // of triangles for the shadow maps, which only care where things are (weld.js). Shapes with a uv keep their own corners.
  geometry(packed, o = {}) {
    const gl = this.gl, W = packed.uv ? null : weld(packed.buf, packed.count), g = { vao: gl.createVertexArray(), vbo: gl.createBuffer(), uvbo: null, ibo: null, pbo: null, pvao: null, type: 0, count: packed.count, pcount: packed.count, verts: W ? W.n : packed.count, bounds: packed.bounds, hasUV: !!packed.uv };
    gl.bindVertexArray(g.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, g.vbo); gl.bufferData(gl.ARRAY_BUFFER, W ? W.buf : packed.buf, gl.STATIC_DRAW);
    this.attribs();
    if (packed.uv) {
      g.uvbo = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, g.uvbo); gl.bufferData(gl.ARRAY_BUFFER, packed.uv, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(8); gl.vertexAttribPointer(8, 2, gl.FLOAT, false, 8, 0);
    }
    if (W) {
      g.type = W.idx.BYTES_PER_ELEMENT === 2 ? gl.UNSIGNED_SHORT : gl.UNSIGNED_INT;
      g.ibo = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, g.ibo); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, W.idx, gl.STATIC_DRAW);
      if (o.shadow !== false && W.pos.length) {
        g.pvao = gl.createVertexArray(); g.pbo = gl.createBuffer(); g.pcount = W.pos.length;
        gl.bindVertexArray(g.pvao); gl.bindBuffer(gl.ARRAY_BUFFER, g.vbo); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 20, 0);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, g.pbo); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, W.pos, gl.STATIC_DRAW);
      }
    }
    gl.bindVertexArray(null);
    return g;
  }
  attribs() {
    const gl = this.gl;
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 20, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.BYTE, true, 20, 12);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, 20, 16);
  }
  deleteGeometry(g) { if (!g) return; g.dead = true; const gl = this.gl; for (const v of [g.vao, g.pvao]) if (v) gl.deleteVertexArray(v); for (const b of [g.vbo, g.uvbo, g.ibo, g.pbo]) if (b) gl.deleteBuffer(b); }

  // The lit shader in the version a thing needs. A pixel only pays for what its material does: snow, ice blocks, clear
  // ice, characters, plain glowing colour. One number says which, so finding it costs nothing.
  //   1 instanced · 2 textured · 4 dissolves near the camera · 8 dissolves far off · then the kind of surface
  litKey(n, trans) {
    const m = n.mat; if (m.glacier) return 512;
    const kind = m.unlit ? 1 : m.ice ? 2 : m.char ? 3 : m.snow > 0 ? (m.ground ? 4 : 5) : m.blocks > 0 ? 6 : 0;
    return (n.instanced ? 1 : 0) | (m.tex && n._g.hasUV ? 2 : 0) | (trans ? 0 : n._mix ? 12 : n._near ? 4 : n._far ? 8 : 0) | (kind << 4);
  }
  litProg(key) { return this.lit[key] || (this.lit[key] = this.prog(...this.litSpec(key))); }
  litSpec(key) {
    if (key === 512) return ['glacier', LIT_VS, GLACIER_FS, ['TEX']];
    const d = ['TAPS ' + (this.shadowTaps || 8)]; if (key & 1) d.push('INST'); if (key & 2) d.push('TEX'); if ((key & 12) === 12) d.push('MIX'); else if (key & 4) d.push('NEAR'); else if (key & 8) d.push('FAR');
    d.push(...[[], ['UNLIT'], ['ICE'], ['CHAR'], ['SNOW', 'GROUND'], ['SNOW'], ['BLOCKS']][key >> 4]);
    return ['lit', LIT_VS, LIT_FS, d];
  }
  setTaps(n) { if (n !== this.shadowTaps) { this.shadowTaps = n; this.lit = []; } }

  // (every version of the lit shader the world can ask for)
  warmKeys() {
    const keys = [512]; for (const kind of [0, 1, 3, 5, 6]) for (const how of kind === 3 ? [0, 1, 4] : kind === 1 ? [0, 1, 2, 4, 8] : [0, 1, 4, 8]) keys.push((kind << 4) | how);
    keys.push(2 << 4, 4 << 4, 2, 10, (5 << 4) | 12, (6 << 4) | 12, 12); return keys;
  }
  others() {
    const L = [['sky', SKY_VS, SKY_FS], ['depth', DEPTH_VS, DEPTH_FS], ['depth', DEPTH_VS, DEPTH_FS, ['INST']], ['pts', PT_VS, PT_FS], ['pts', PT_VS, PT_FS, ['SNOW']]];
    if (this.post) L.push(['ao', POST_VS, AO_FS], ['bright', POST_VS, BRIGHT_FS], ['blur', POST_VS, BLUR_FS], ...[[], ['BLOOM'], ['AO', 'BLOOM']].map((d) => ['comp', POST_VS, COMP_FS, d])); return L;
  }
  // (the very first thing the game does: all of them on their way before the village is begun)
  askPrograms() { for (const k of this.warmKeys()) this.ask(...this.litSpec(k)); for (const o of this.others()) this.ask(...o); }
  // Makes every version of the lit shader the world can ask for, while the loading screen is up, so none is made
  // mid-game (each one stalls a frame, for a good fraction of a second on older iPads), and draws one speck with each:
  // Apple's chips put off the last of the work until something is first drawn.
  warmPrograms() {
    const t0 = performance.now(), gl = this.gl, keys = this.warmKeys(); let n = 0;
    const speck = this.geometry({ buf: new ArrayBuffer(60), count: 3, bounds: { c: [0, 0, 0], r: 0 }, uv: null });
    const inst = { geo: speck, _g: speck, data: new Float32Array(20), max: 1, count: 1, needsUpload: true }; this.upload(inst);
    const env = { sunDir: [0, 1, 0], sunColor: [1, 1, 1], skyColor: [1, 1, 1], groundColor: [1, 1, 1], fogColor: [1, 1, 1], fogDensity: 0, glow: 0, time: 0 }, cam = { vp: m4.create(), pos: [0, 0, 0], fov: 1 };
    // (onto the same kind of picture the game draws on, mixed in as see-through things are where they'll need to be: the
    // chip makes a separate version for each. All three corners are in one spot, so nothing shows.)
    if (this.post) { this.ensurePost(16, 16); gl.bindFramebuffer(gl.FRAMEBUFFER, this.postFbo.fbo); }
    for (const k of [...keys, 'b', 0, 1, 1 << 4, (1 << 4) | 1, 2 << 4, 512]) { if (k === 'b') { gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); for (const P of Object.values(this.programs)) P.f = -1; continue; } try { const P = this.litProg(k); gl.useProgram(P.p); this.litUniforms(P, cam, env, false, 1); gl.bindVertexArray(k & 1 && k < 512 ? inst.ivao : speck.vao); if (k & 1 && k < 512) gl.drawElementsInstanced(gl.TRIANGLES, 3, speck.type, 0, 1); else gl.drawElements(gl.TRIANGLES, 3, speck.type, 0); P.f = -1; n++; } catch (e) { console.warn(e.message); } }
    gl.disable(gl.BLEND); gl.bindVertexArray(null); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    for (const o of this.others()) this.prog(...o);
    return { programs: n, ms: Math.round(performance.now() - t0) };
  }
  // the lake's ice (ICE_FS), painted once
  paintIce(size) {
    const gl = this.gl, t = gl.createTexture(), P = this.prog('icepaint', POST_VS, ICE_FS), f = gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, Math.floor(Math.log2(size)) + 1, gl.RGBA8, size, size);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    const an = gl.getExtension('EXT_texture_filter_anisotropic'); if (an) gl.texParameteri(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(4, gl.getParameter(an.MAX_TEXTURE_MAX_ANISOTROPY_EXT))); // (seen along the lake, not from above)
    gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.viewport(0, 0, size, size);
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.useProgram(P.p); gl.bindVertexArray(this.skyVao); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null); gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(f);
    gl.bindTexture(gl.TEXTURE_2D, t); gl.generateMipmap(gl.TEXTURE_2D); gl.bindTexture(gl.TEXTURE_2D, null);
    return t;
  }

  // the baked snow noise (engine/noise.js): 8-bit RGBA with its own mip levels, repeating
  makeNoiseTexture() {
    const gl = this.gl, t = gl.createTexture(), lv = encodeLevels(bakeNoiseLevels());
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    lv.forEach((L, i) => gl.texImage2D(gl.TEXTURE_2D, i, gl.RGBA8, L.size, L.size, 0, gl.RGBA, gl.UNSIGNED_BYTE, L.data));
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    gl.bindTexture(gl.TEXTURE_2D, null);
    return t;
  }

  makeTexture(src, o = {}) {
    const gl = this.gl, t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    if (!src) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]));
    else { gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, !!o.flipY); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); }
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    const wrap = o.repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    return t;
  }

  // Things whose numbers change every frame (snowballs, sparkles, falling snow) keep three buffers and take turns, so a
  // buffer is never rewritten while the graphics chip may still be reading the last frame's from it. All of it goes over
  // before anything is drawn: sent halfway through, it makes Apple's chips stop, put the picture away and start again.
  upload(n) {
    const gl = this.gl;
    if (!n.ring) { n.ring = []; n.turn = -1; n.sent = 0; }
    if (n.needsUpload || !n.ring.length || n.ring[n.turn].g !== n.geo) {
      n.turn = n.sent++ ? (n.turn + 1) % 3 : 0; let q = n.ring[n.turn];
      if (!q || q.g !== n.geo) { if (q) { gl.deleteBuffer(q.buf); gl.deleteVertexArray(q.vao); if (q.pvao) gl.deleteVertexArray(q.pvao); } q = n.ring[n.turn] = n.points ? this.pointsVao(n) : this.instVao(n); }
      gl.bindBuffer(gl.ARRAY_BUFFER, q.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, n.data, 0, n.count * (n.points ? 8 : 20)); n.needsUpload = n.points ? !!n.dynamic : false;
    }
    const q = n.ring[n.turn]; if (n.points) n.vao = q.vao; else { n.ivao = q.vao; n.pvao = q.pvao; }
  }
  instVao(node) {
    const gl = this.gl, g = node.geo, buf = gl.createBuffer(), q = { buf, g, vao: null, pvao: null };
    gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, node.data.byteLength, gl.DYNAMIC_DRAW);
    const mk = (near) => {
      const vao = gl.createVertexArray(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, g.vbo);
      if (near) this.attribs(); else { gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 20, 0); }
      if (near ? g.ibo : g.pbo) gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, near ? g.ibo : g.pbo);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      for (let i = 0; i < (near ? 5 : 4); i++) { gl.enableVertexAttribArray(3 + i); gl.vertexAttribPointer(3 + i, 4, gl.FLOAT, false, 80, i * 16); gl.vertexAttribDivisor(3 + i, 1); }
      gl.bindVertexArray(null); return vao;
    };
    q.vao = mk(true); if (g.pbo) q.pvao = mk(false); return q;
  }
  pointsVao(node) {
    const gl = this.gl, buf = gl.createBuffer(), vao = gl.createVertexArray();
    gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, node.data.byteLength, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 32, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 32, 12);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 32, 16);
    gl.bindVertexArray(null); return { buf, vao, g: node.geo };
  }

  // the draw distance after the governor's savings (the far sea and icebergs keep theirs)
  maxDistOf(n) { return n.maxDist < 1000 ? n.maxDist * (this.distMul || 1) * (this.viewMul || 1) : n.maxDist; } // (viewMul: high over the village with Pip you'd see all of it at once)

  resize() {
    // (asking the page how big something is makes it lay itself out there and then: only when it's changed size)
    if (!this.watch) { this.watch = true; this.cw = 0; const again = () => { this.cw = 0; }; if (typeof ResizeObserver !== 'undefined') new ResizeObserver(again).observe(this.canvas); window.addEventListener('resize', again); }
    if (!this.cw || !this.ch || this.frame % 120 === 0) { this.cw = this.canvas.clientWidth; this.ch = this.canvas.clientHeight; }
    const cw = this.cw, ch = this.ch;
    let dpr = Math.min(window.devicePixelRatio || 1, this.dprCap);
    // big tablet screens: keep the frame within the budget (an iPad at 1.4x would draw 1.9 million pixels)
    if (this.pixelBudget > 0 && cw * ch * dpr * dpr > this.pixelBudget) dpr = Math.max(this.minBudgetDpr || 0.7, Math.sqrt(this.pixelBudget / (cw * ch)));
    // with the finishing pass on, saving pixels means drawing the scene smaller and bringing it up to size there; the
    // canvas itself keeps its full size, so the picture never turns to blocks
    const k = this.post ? this.outMul : this.scale, w = Math.max(1, Math.round(cw * dpr * k)), h = Math.max(1, Math.round(ch * dpr * k));
    this.dprUsed = dpr * k * (this.post ? this.scale : 1);
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
    return [w, h];
  }

  // Everything to draw this frame, sorted into lists. A node that hasn't moved keeps its place from last time.
  collect(node, list, cam) {
    if (!node.visible) return;
    if (node.points) { if (node.count) list.points.push(node); }
    else if (node.geo) {
      const inst = node.instanced;
      if (!inst || node.count > 0) {
        let vis = true, far = false, g = node.geo; const ball = inst ? node.ball : g.bounds; // (ball: round all of an Instanced's copies, for ones that stay put)
        if (ball && (node.cull || inst)) {
          let c = node._c; const w = node.world, b = ball;
          if (!c || node._wv !== node.wv || node._bg !== b) {
            c ||= node._c = [0, 0, 0, 0]; node._wv = node.wv; node._bg = b;
            c[0] = w[0] * b.c[0] + w[4] * b.c[1] + w[8] * b.c[2] + w[12]; c[1] = w[1] * b.c[0] + w[5] * b.c[1] + w[9] * b.c[2] + w[13]; c[2] = w[2] * b.c[0] + w[6] * b.c[1] + w[10] * b.c[2] + w[14]; c[3] = b.r * m4.maxScale(w);
          }
          // past its draw distance a node neither draws nor casts a shadow
          if (node.maxDist) { const x = c[0] - cam.pos[0], z = c[2] - cam.pos[2]; far = Math.sqrt(x * x + z * z) - c[3] >= this.maxDistOf(node) - (this.cullBias || 0); } // (cullBias: tests only)
          vis = !far && sphereVisible(cam.planes, c[0], c[1], c[2], c[3]);
        }
        // scenery has a lighter build for further off (WorldView): the full one close by, with a little slack so standing
        // on the line doesn't swap them back and forth
        if (node.lo) {
          const B = node.box, dx = Math.max(B[0] - cam.pos[0], 0, cam.pos[0] - B[2]), dz = Math.max(B[1] - cam.pos[2], 0, cam.pos[2] - B[3]), R = node.loAt * this.lodMul;
          const lo = Math.sqrt(dx * dx + dz * dz) > (node._lo ? R - 2 : R + 2);
          if (lo !== node._lo) { node._mx = node._lo === undefined || this.frame - node._seen > 2 ? 1 : 1 - (node._mx ?? 1); node._lo = lo; } node._seen = this.frame;
          if (lo) g = node.lo;
          // (one melts into the other over a third of a second: nothing jumps)
          if (node._mx < 1) { node._mx = Math.min(1, node._mx + this.dt * 3); if (vis && node._mx < 1 && !m0(node)) { const o = node._oth ||= Object.create(node); o._g = lo ? node.geo : node.lo; o._mix = -node._mx; list.opaque.push(o); node._mix = node._mx; } else node._mix = 0; } else node._mix = 0;
        }
        node._g = g; const m = node.mat;
        if (inst && (vis || m.castShadow) && !far) list.up.push(node);
        if (vis && g.count) (m.transparent ? list.trans : list.opaque).push(node);
        if (!far && m.castShadow && !m.transparent && !node.noCast) { if (!inst && this.frame - node.moved > 20) { node._st = this.frame; list.still.push(node); } else list.movers.push(node); }
      }
    }
    const ch = node.children; for (let i = 0; i < ch.length; i++) this.collect(ch[i], list, cam);
  }

  // ---- shadows ----
  // where the sun looks from: a square of ground 2S across, straight onto the map
  sunView(out, dir, c, S, size) {
    const view = m4.lookAt(m4.create(), c[0] + dir[0] * 120, c[1] + dir[1] * 120, c[2] + dir[2] * 120, c[0], c[1], c[2], 0, 1, 0);
    const texel = (2 * S) / size; // snap to the texel grid: no shimmering when the map moves along
    view[12] = Math.round(view[12] / texel) * texel; view[13] = Math.round(view[13] / texel) * texel;
    return m4.mul(out, m4.ortho(m4.create(), -S, S, -S, S, 20, 260), view);
  }
  inSun(M, n) { // is this node's ball (partly) on the map?
    const c = n._c; if (!c) return true;
    const x = M[0] * c[0] + M[4] * c[1] + M[8] * c[2] + M[12], y = M[1] * c[0] + M[5] * c[1] + M[9] * c[2] + M[13], r = c[3] / (this.sun.S || 44);
    return Math.abs(x) < 1 + r && Math.abs(y) < 1 + r;
  }
  depthPass(map, mat, nodes, from, to, clear) {
    const gl = this.gl; let last = null, P = null;
    gl.bindFramebuffer(gl.FRAMEBUFFER, map.fbo); gl.viewport(0, 0, map.size, map.size); if (clear) gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 3); this.cull(false);
    for (let i = from; i < to; i++) {
      const n = nodes[i], k = n.instanced ? 1 : 0;
      if (k !== last) { P = this.prog('depth', DEPTH_VS, DEPTH_FS, k ? ['INST'] : []); gl.useProgram(P.p); gl.uniformMatrix4fv(P.u.uLVP, false, mat); last = k; }
      const g = n.lo || n.geo; if (g.dead) continue; this.model(P, n.world);
      if (k) { gl.bindVertexArray(n.pvao || n.ivao); if (g.ibo) gl.drawElementsInstanced(gl.TRIANGLES, g.pcount, g.type, 0, n.count); else gl.drawArraysInstanced(gl.TRIANGLES, 0, g.count, n.count); }
      else { gl.bindVertexArray(g.pvao || g.vao); if (g.ibo) gl.drawElements(gl.TRIANGLES, g.pvao ? g.pcount : g.count, g.type, 0); else gl.drawArrays(gl.TRIANGLES, 0, g.count); }
      this.stats.calls++; this.stats.tris += (g.pcount / 3) * (k ? n.count : 1);
    }
    gl.disable(gl.POLYGON_OFFSET_FILL);
  }
  shadows(list, env) {
    const S = this.sun, c = env.shadowCenter, sd = env.sunDir, half = (env.shadowSize || 38) + 6, all = list.still, gl = this.gl;
    S.S = half;
    const off = Math.hypot(c[0] - S.c[0], (c[1] - S.c[1]) * 0.5, c[2] - S.c[2]), turn = S.dir[0] * sd[0] + S.dir[1] * sd[1] + S.dir[2] * sd[2];
    const fresh = !S.ok || off > half * 0.45 || turn < 0.9994, B = this.baking; // (too far gone to keep: all of it, now)
    // has anything that keeps still come, gone or moved after all? (a gate, a chest's lid, going down into a delve)
    let news = false;
    if (!fresh && !B && this.frame - S.at > 15) {
      for (const n of all) if ((n._bk !== S.id || n._bw !== n.wv || n._bo !== n.geo) && this.inSun(S.mat, n)) { news = true; break; }
      if (!news) for (const n of S.nodes) if (n._st !== this.frame && n._c && Math.hypot(n._c[0] - c[0], n._c[2] - c[2]) < 30) { news = true; break; }
    }
    if (fresh || (!B && (off > 5 || turn < 0.99996 || news))) {
      // look a little ahead of where you're heading, so the new map is in the right place when it's ready
      const v = this.lastC ? [c[0] - this.lastC[0], c[2] - this.lastC[2]] : [0, 0], k = fresh ? 0 : Math.min(10, 4 / (Math.hypot(...v) + 1e-6));
      const at = [c[0] + v[0] * k, c[1], c[2] + v[1] * k], mat = this.sunView(m4.create(), sd, at, half, this.shadowSize), nodes = all.filter((n) => this.inSun(mat, n)), id = ++this.bakes || (this.bakes = 1);
      for (const n of nodes) { n._bk = id; n._bw = n.wv; n._bo = n.geo; }
      this.baking = { map: this.maps.find((m) => m.tex !== this.shadowTex), mat, nodes, i: 0, dir: [...sd], c: at, id };
    }
    this.lastC = [c[0], c[1], c[2]];
    if (this.baking) {
      const b = this.baking; let to = b.i, w = 0; const most = fresh ? 1e9 : 45000;
      while (to < b.nodes.length && w < most) { const g = b.nodes[to].lo || b.nodes[to].geo; w += g.pcount / 3; to++; }
      this.depthPass(b.map, b.mat, b.nodes, b.i, to, b.i === 0); b.i = to;
      if (to >= b.nodes.length) { this.shadowTex = b.map.tex; S.mat = b.mat; S.dir = b.dir; S.c = b.c; S.id = b.id; S.nodes = b.nodes; S.at = this.frame; S.ok = true; this.baking = null; }
    }
    // everything that moves, on its small map: a square just big enough for whoever's within 28 m of the middle of the
    // view (the smaller it is, the sharper their shadows, and the fewer pixels have to ask it anything)
    const M = S.mat, mv = (this.mv ||= []), big = 28 / half, cx = M[0] * c[0] + M[4] * c[1] + M[8] * c[2] + M[12], cy = M[1] * c[0] + M[5] * c[1] + M[9] * c[2] + M[13], F = [9, 9, -9, -9]; mv.length = 0;
    const put = (x, y, z, r) => { const u = M[0] * x + M[4] * y + M[8] * z + M[12], v = M[1] * x + M[5] * y + M[9] * z + M[13], q = r / half; if (Math.abs(u - cx) > big + q || Math.abs(v - cy) > big + q) return false; if (u - q < F[0]) F[0] = u - q; if (v - q < F[1]) F[1] = v - q; if (u + q > F[2]) F[2] = u + q; if (v + q > F[3]) F[3] = v + q; return true; };
    for (const n of list.movers) {
      if (!n._g.count) continue; let on = false;
      if (n.instanced && !n.ball) { const d = n.data, R = n.geo.bounds.r; for (let i = 0, o = 0; i < n.count; i++, o += 20) if (put(d[o + 12], d[o + 13], d[o + 14], R * Math.hypot(d[o], d[o + 1], d[o + 2]))) on = true; }
      else { const q = n._c; on = q ? put(q[0], q[1], q[2], q[3]) : true; }
      if (on) mv.push(n);
    }
    const D = this.dyn; D[2] = 0;
    if (mv.length && F[2] > F[0]) {
      const need = Math.min(28, Math.max(F[2] - F[0], F[3] - F[1]) * 0.5 * half + 0.4); let i = 0; while (i < 3 && FITS[i] < need) i++;
      if (i >= (this.fit ?? 3)) { this.fit = i; this.fitT = 0; } else if ((this.fitT = (this.fitT || 0) + 1) > 40) { this.fit = i; this.fitT = 0; } // (bigger at once, smaller after a while: it doesn't pulse)
      const k = FITS[this.fit] / half, tx = (2 * k) / this.moverMap.size, mid = (a, b, w) => Math.max(w - big + k, Math.min(w + big - k, (Math.max(a, w - big) + Math.min(b, w + big)) / 2)), x = Math.round(mid(F[0], F[2], cx) / tx) * tx, y = Math.round(mid(F[1], F[3], cy) / tx) * tx;
      // (it lies inside the big one: same light, same depths, just moved over and scaled up)
      const z = 1 / k, L = m4.copy(this.lvp, M); for (let q = 0; q < 4; q++) { L[q * 4] = (M[q * 4] - (q === 3 ? x : 0)) * z; L[q * 4 + 1] = (M[q * 4 + 1] - (q === 3 ? y : 0)) * z; }
      mv.sort(insLast); this.depthPass(this.moverMap, L, mv, 0, mv.length, true);
      D[0] = 0.5 - 0.5 * z - x * z * 0.5; D[1] = 0.5 - 0.5 * z - y * z * 0.5; D[2] = z; D[3] = 0.045 / (2 * k * half); // (as soft as the big map's: 4 to 5 cm)
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  render(scene, cam, env) {
    const gl = this.gl;
    if (this.lost) return;
    const [W, H] = this.resize(), t = env.time || 0; this.frame++; this.dt = Math.min(0.1, Math.max(0, t - (this.lastT ?? t))); this.lastT = t;
    const post = this.post, w = post ? Math.max(1, Math.round(W * this.scale)) : W, h = post ? Math.max(1, Math.round(H * this.scale)) : H;
    this.sceneW = w; this.sceneH = h;
    cam.aspect = W / H;
    cam.update();
    scene.updateWorld(null, false, this.frame);
    const list = this.list; for (const k in list) list[k].length = 0;
    this.collect(scene, list, cam);
    this.stats.calls = 0; this.stats.tris = 0; this.stats.sets = 0;
    const shadowsOn = !!(this.maps && !this.noShadows && env.shadows !== false && env.sunDir[1] > 0.05);
    for (const n of list.up) this.upload(n);
    for (const n of list.points) this.upload(n);
    if (shadowsOn) this.shadows(list, env); else { this.sun.ok = false; this.baking = null; }

    // ---- main pass ----
    if (post) { this.ensurePost(w, h); gl.bindFramebuffer(gl.FRAMEBUFFER, this.post ? this.postFbo.fbo : null); }
    gl.viewport(0, 0, w, h);
    const fog = env.fogColor;
    gl.clearColor(fog[0], fog[1], fog[2], 0);
    gl.depthMask(true);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    this.cull(true);
    gl.disable(gl.BLEND);
    // env.nearFade (metres, third person only): opaque objects whose bounds reach that close to the camera draw
    // with the dissolving NEAR variant; everything else keeps the plain shader (no discard, so hidden pixels are
    // never shaded for the bulk of the scene on mobile GPUs)
    const nf = env.nearFade || 0, cp0 = cam.pos;
    for (const n of list.opaque) {
      const c = n._c;
      n._near = nf > 0 && n.cull && !n.instanced && !n.mat.noFade && c ? Math.hypot(c[0] - cp0[0], c[1] - cp0[1], c[2] - cp0[2]) - c[3] < nf && (!n.parts || partNear(n.parts, cp0, nf)) : false;
      // groups with a draw distance that reach into its last quarter dissolve there (FAR variant)
      n._far = !n._near && !this.noDistFade && n.maxDist > 0 && n.maxDist < 1000 && c ? Math.hypot(c[0] - cp0[0], c[2] - cp0[2]) + c[3] > this.maxDistOf(n) * 0.75 : false;
      const key = n._k = this.litKey(n, false);
      // the plain ones first, the ones that throw pixels away last; then by program and by material
      n._s = (n.order + 8) * 1e9 + (key & 12 ? 5e8 : 0) + key * 1e5 + (n.mat.uid ||= ++mats) % 1e5;
    }
    list.opaque.sort(byKey);
    this.pix = (2 * Math.tan(cam.fov / 2)) / h;
    let last = -1, P = null;
    for (const n of list.opaque) {
      if (n._k !== last) { P = this.litProg(n._k); gl.useProgram(P.p); this.litUniforms(P, cam, env, shadowsOn); last = n._k; }
      this.matUniforms(P, n.mat, shadowsOn); this.drawNode(n, P);
    }

    // sky
    const S = this.prog('sky', SKY_VS, SKY_FS);
    gl.useProgram(S.p);
    gl.uniformMatrix4fv(S.u.uInv, false, cam.inv);
    gl.uniform3fv(S.u.uCam, cam.pos); gl.uniform3fv(S.u.uZen, env.zenith); gl.uniform3fv(S.u.uHor, env.horizon); gl.uniform3fv(S.u.uFog, fog);
    gl.uniform3fv(S.u.uSunDir, env.skySunDir || env.sunDir); gl.uniform3fv(S.u.uSunCol, env.sunGlow || env.sunColor);
    gl.uniform1f(S.u.uNight, env.night); gl.uniform1f(S.u.uAurora, env.aurora); gl.uniform1f(S.u.uTime, env.time); gl.uniform1f(S.u.uCloud, env.clouds ?? 0.5);
    this.samplers(shadowsOn); gl.uniform1i(S.u.uNoise, 2);
    gl.depthMask(false);
    gl.bindVertexArray(this.skyVao); gl.drawArrays(gl.TRIANGLES, 0, 3); this.stats.calls++;

    // transparent
    if (list.trans.length) {
      gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
      const cp = cam.pos;
      for (const n of list.trans) n._s = -dist2(n, cp);
      list.trans.sort(byKey);
      last = -1;
      for (const n of list.trans) {
        const key = this.litKey(n, true);
        if (key !== last) { P = this.litProg(key); gl.useProgram(P.p); this.litUniforms(P, cam, env, shadowsOn); last = key; }
        gl.depthMask(!!n.mat.depthWrite);
        if (n.mat.additive) gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE, gl.ONE, gl.ONE); else gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
        n._far = false; this.matUniforms(P, n.mat, shadowsOn); this.drawNode(n, P);
      }
    }

    // points
    if (list.points.length) {
      gl.enable(gl.BLEND); gl.depthMask(false);
      list.points.sort((a, b) => a.order - b.order);
      for (const n of list.points) {
        const Pp = this.prog('pts', PT_VS, PT_FS, n.snow ? SNOWDEF : NODEF), u = Pp.u;
        gl.useProgram(Pp.p);
        if (Pp.f !== this.frame) {
          Pp.f = this.frame; gl.uniformMatrix4fv(u.uVP, false, cam.vp); gl.uniform1f(u.uScale, h / (2 * Math.tan(cam.fov / 2)));
          gl.uniform3fv(u.uCam, cam.pos); gl.uniform3fv(u.uFog, fog); gl.uniform1f(u.uFogD, env.fogDensity);
        }
        gl.uniform1f(u.uAdd, n.additive ? 1 : 0);
        if (n.snow) { gl.uniform1f(u.uTime, env.time); gl.uniform3fv(u.uBox, n.box); gl.uniform2fv(u.uWind, env.wind || [0.6, 0.3]); gl.uniform1f(u.uFall, env.snowFall || 1.6); gl.uniform3fv(u.uDrift, env.drift || [env.time * 0.6, env.time * 1.5, env.time * 0.3]); }
        if (n.additive) gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE, gl.ONE, gl.ONE); else gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
        gl.bindVertexArray(n.vao); gl.drawArrays(gl.POINTS, 0, n.count); this.stats.calls++;
      }
    }
    gl.depthMask(true); gl.disable(gl.BLEND);
    if (post && this.post) this.postPasses(cam, env, w, h, W, H);
    gl.bindVertexArray(null);
  }

  // Telling the graphics chip a number costs far more than checking whether it already has it (in Safari every one of
  // these crosses into another process), so each program remembers what it was last told.
  f1(P, k, v) { const l = P.u[k]; if (l && P.v[k] !== v) { P.v[k] = v; this.gl.uniform1f(l, v); this.stats.sets++; } }
  i1(P, k, v) { const l = P.u[k]; if (l && P.v[k] !== v) { P.v[k] = v; this.gl.uniform1i(l, v); this.stats.sets++; } }
  f3(P, k, a) { const l = P.u[k]; if (!l) return; const q = P.v[k] ||= [NaN, 0, 0]; if (q[0] !== a[0] || q[1] !== a[1] || q[2] !== a[2]) { q[0] = a[0]; q[1] = a[1]; q[2] = a[2]; this.gl.uniform3f(l, a[0], a[1], a[2]); this.stats.sets++; } }
  f4(P, k, x, y, z, w) { const l = P.u[k]; if (!l) return; const q = P.v[k] ||= [NaN, 0, 0, 0]; if (q[0] !== x || q[1] !== y || q[2] !== z || q[3] !== w) { q[0] = x; q[1] = y; q[2] = z; q[3] = w; this.gl.uniform4f(l, x, y, z, w); this.stats.sets++; } }
  model(P, m) {
    const q = P.wm ||= new Float32Array(16).fill(NaN); let i = 12; // (the place first: that's what differs)
    if (q[12] === m[12] && q[13] === m[13] && q[14] === m[14]) for (i = 0; i < 12 && q[i] === m[i]; i++);
    if (i === 12 && q[12] === m[12] && q[13] === m[13] && q[14] === m[14]) return;
    q.set(m); this.gl.uniformMatrix4fv(P.u.uModel, false, m); this.stats.sets++;
  }
  cull(on) { if (on !== this.cullOn) { this.cullOn = on; if (on) this.gl.enable(this.gl.CULL_FACE); else this.gl.disable(this.gl.CULL_FACE); } }
  // units: 0 a material's own picture, 1 the still shadows, 2 the noise, 3 the moving shadows, 4 the ice
  samplers(shadowsOn) {
    if (this.smp === this.frame) return; this.smp = this.frame; const gl = this.gl, b = (k, t) => { gl.activeTexture(gl.TEXTURE0 + k); gl.bindTexture(gl.TEXTURE_2D, t); };
    b(1, shadowsOn ? this.shadowTex : this.dummyShadow); b(2, this.noiseTex); b(3, shadowsOn ? this.moverMap.tex : this.dummyShadow); b(4, this.iceTex); gl.activeTexture(gl.TEXTURE0); this.tex0 = null;
  }

  litUniforms(P, cam, env, shadowsOn, frame = this.frame) {
    if (P.f === frame) return; P.f = frame; // (once a frame for each program)
    const gl = this.gl, u = P.u, M = this.sun.mat, D = this.dyn;
    gl.uniformMatrix4fv(u.uVP, false, cam.vp);
    if (u.uS0 && shadowsOn) { this.f4(P, 'uS0', M[0] * 0.5, M[4] * 0.5, M[8] * 0.5, M[12] * 0.5 + 0.5); this.f4(P, 'uS1', M[1] * 0.5, M[5] * 0.5, M[9] * 0.5, M[13] * 0.5 + 0.5); this.f4(P, 'uS2', M[2] * 0.5, M[6] * 0.5, M[10] * 0.5, M[14] * 0.5 + 0.5); this.f4(P, 'uDyn', D[0], D[1], D[2], D[3]); }
    this.f3(P, 'uSunDir', env.sunDir); this.f3(P, 'uSunCol', env.sunColor);
    this.f3(P, 'uSky', env.skyColor); this.f3(P, 'uGround', env.groundColor); this.f3(P, 'uShade', env.shadeColor || SHADE); if (u.uWind) gl.uniform2fv(u.uWind, env.wind || WIND); this.f1(P, 'uFresh', env.fresh || 0);
    this.f3(P, 'uFog', env.fogColor); this.f1(P, 'uFogD', env.fogDensity);
    this.f3(P, 'uCam', cam.pos); this.f1(P, 'uGlow', env.glow); this.f1(P, 'uTime', env.time);
    this.f1(P, 'uTexel', 1 / (this.shadowSize || 1)); this.f1(P, 'uPix', this.pix || 0.001);
    this.f1(P, 'uNear', env.nearFade || 0);
    this.f1(P, 'uExpo', env.exposure ?? (0.8 + (env.night || 0) * 0.5));
    const L = env.lights, n = L ? Math.min(6, L.count || 0) : 0;
    this.i1(P, 'uPLN', n);
    if (n && u.uPL) { const c = this.plc ||= new Float32Array(24); for (let i = 0; i < 6; i++) { c[i * 4] = L.col[i * 3]; c[i * 4 + 1] = L.col[i * 3 + 1]; c[i * 4 + 2] = L.col[i * 3 + 2]; } gl.uniform4fv(u.uPL, L.pos); gl.uniform4fv(u.uPLC, c); }
    this.samplers(shadowsOn);
    this.i1(P, 'uTex', 0); this.i1(P, 'uSM', 1); this.i1(P, 'uNoise', 2); this.i1(P, 'uSD', 3); this.i1(P, 'uIceT', 4);
  }
  matUniforms(P, m, shadowsOn) {
    if (m.cull !== this.cullOn) this.cull(m.cull);
    if (P.m === m && P.mf === this.frame) return; P.m = m; P.mf = this.frame;
    const gl = this.gl, u = P.u;
    this.f3(P, 'uTint', m.tint); this.f3(P, 'uEmis', m.emissive);
    this.f1(P, 'uAlpha', m.alpha); this.f1(P, 'uSpec', m.spec); this.f1(P, 'uSparkle', m.sparkle); this.f1(P, 'uSnow', m.snow || 0);
    this.f1(P, 'uBlocks', m.blocks || 0); this.f1(P, 'uToon', m.toon ?? 1); this.f1(P, 'uRim', m.rim ?? 1); this.f1(P, 'uChar', m.char ? 1 : 0); { const e = m.edge; if (e) this.f4(P, 'uEdge', e[0], e[1], e[2], e[3]); else this.f4(P, 'uEdge', 0, 0, 0, 0); } this.f1(P, 'uGlowK', m.glow ?? 1); this.f1(P, 'uAmb', m.amb ?? 1);
    if (u.uIce && m.ice) this.f4(P, 'uIce', m.ice[0], m.ice[1], 1, (this.iceDetail ?? 1) * (m.ice[2] ?? 1));
    this.f1(P, 'uShadow', shadowsOn && m.receiveShadow ? 1 : 0);
    if (u.uTex) { const t = m.tex || this.white; if (this.tex0 !== t) { gl.bindTexture(gl.TEXTURE_2D, t); this.tex0 = t; } }
  }
  drawNode(n, P) {
    const gl = this.gl, g = n._g;
    this.model(P, n.world);
    if (n._mix) this.f1(P, 'uMix', n._mix); else if (n._far) this.f1(P, 'uFadeD', this.maxDistOf(n)); // (the FAR dissolve; noDistFade turns it off for tests)
    if (n.instanced) {
      gl.bindVertexArray(n.ivao);
      if (g.ibo) gl.drawElementsInstanced(gl.TRIANGLES, g.count, g.type, 0, n.count); else gl.drawArraysInstanced(gl.TRIANGLES, 0, g.count, n.count);
      this.stats.tris += (g.count / 3) * n.count;
    } else {
      gl.bindVertexArray(g.vao);
      if (g.ibo) gl.drawElements(gl.TRIANGLES, g.count, g.type, 0); else gl.drawArrays(gl.TRIANGLES, 0, g.count);
      this.stats.tris += g.count / 3;
    }
    this.stats.calls++;
  }
}

let mats = 0;
const m0 = (n) => n.mat.transparent || n.mat.glacier; // (these can't melt: they just change over, a long way off)
const SNOWDEF = ['SNOW'], NODEF = [], SHADE = [0.04, 0.06, 0.14], WIND = [0.8, 0.3];
const byKey = (a, b) => a._s - b._s, insLast = (a, b) => (a.instanced ? 1 : 0) - (b.instanced ? 1 : 0), FITS = [6, 11, 18, 28];
// is any one thing in this patch of scenery that close to the camera? (parts: the box round each, low corner and high)
function partNear(P, c, r) { for (let i = 0; i < P.length; i += 6) { const x = Math.max(P[i] - c[0], 0, c[0] - P[i + 3]), y = Math.max(P[i + 1] - c[1], 0, c[1] - P[i + 4]), z = Math.max(P[i + 2] - c[2], 0, c[2] - P[i + 5]); if (x * x + y * y + z * z < r * r) return true; } return false; }

function dist2(n, p) {
  const w = n.world; const dx = w[12] - p[0], dy = w[13] - p[1], dz = w[14] - p[2];
  return dx * dx + dy * dy + dz * dz;
}
