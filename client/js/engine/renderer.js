// Snowtopia's small WebGL2 renderer: stylised lit shading with vertex colours, PCF shadows,
// exponential fog, a procedural sky (sun, moon, stars, aurora), particles and instancing.
import { m4 } from './math3d.js';
import { sphereVisible } from './scene.js';
import { bakeNoiseLevels, encodeLevels } from './noise.js';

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
uniform mat4 uModel, uVP, uLVP;
out vec3 vN; out vec4 vC; out vec3 vW; out vec4 vS;
void main(){
  mat4 M = uModel; vec4 col = aCol;
#ifdef INST
  M = M * mat4(aI0, aI1, aI2, aI3); col.rgb *= aIC.rgb; col.a = max(col.a, aIC.a);
#endif
  vec4 w = M * vec4(aPos, 1.0);
  vec3 n = normalize(mat3(M) * aNrm);
  vW = w.xyz; vN = n; vC = col; vS = uLVP * (w + vec4(n * 0.07, 0.0));
#ifdef TEX
  vUV = aUV;
#endif
  gl_Position = uVP * w;
}`;

const LIT_FS = `
precision highp float; precision highp sampler2DShadow;
in vec3 vN; in vec4 vC; in vec3 vW; in vec4 vS;
#ifdef TEX
in vec2 vUV; uniform sampler2D uTex;
#endif
uniform vec3 uSunDir, uSunCol, uSky, uGround, uFog, uCam, uTint, uEmis, uShade;
uniform float uFadeD;
uniform float uFogD, uGlow, uTime, uAlpha, uSpec, uSparkle, uUnlit, uShadow, uTexel, uToon, uRim, uSnow, uFresh, uExpo, uBlocks, uChar, uNear, uGlowK, uAmb;
uniform vec2 uWind;
uniform vec4 uIce; // lake and sea ice (Material.ice): x cells per metre, y surface frost, z on, w detail (0 on Low)
// nearby lamps and fires: xyz position, w radius; colour already multiplied by intensity
uniform vec4 uPL[6]; uniform vec3 uPLC[6]; uniform int uPLN; uniform int uTaps;
uniform sampler2DShadow uSM;
uniform sampler2D uNoise; // baked tileable gradient noise (engine/noise.js): r the noise, gb its slope (8-bit encoded); 32 cells across
out vec4 o;
float hash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
// Hashes without sin(): sin() of big numbers is imprecise on many phone GPUs, which turns noise into
// visible stripes and grids. (Dave Hoskins' hash: plain multiply/fract arithmetic.)
float h2(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec2 h22(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz) * p3.zy) * 2.0 - 1.0; }
// value noise: only for colour mottling (never for bumps)
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), u.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + vec2(1.0, 1.0)), u.x), u.y); }
// gradient noise (about -0.7..0.7): its slope is never forced flat along the lattice lines the way value
// noise's is, so bump shading made from it has no grid
float gn(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float a = dot(h22(i), f), b = dot(h22(i + vec2(1.0, 0.0)), f - vec2(1.0, 0.0));
  float c = dot(h22(i + vec2(0.0, 1.0)), f - vec2(0.0, 1.0)), d = dot(h22(i + vec2(1.0, 1.0)), f - vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y); }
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
// soft shadows: 8 filtered taps on a rotated Poisson disc (rotation varies per pixel, so edges blur instead of stepping)
const vec2 PD[8] = vec2[8](vec2(-0.613, 0.617), vec2(0.170, -0.040), vec2(-0.299, -0.791), vec2(0.645, 0.493), vec2(-0.651, -0.135), vec2(0.421, -0.656), vec2(-0.05, 0.98), vec2(0.94, -0.03));
float shadowF(){
  vec3 p = vS.xyz / vS.w * 0.5 + 0.5;
  if (p.x < 0.001 || p.x > 0.999 || p.y < 0.001 || p.y > 0.999 || p.z > 1.0) return 1.0;
  float z = p.z - 0.0012, r = uTexel * 1.9;
  float a = h2(gl_FragCoord.xy) * 6.2831853; float ca = cos(a), sa = sin(a);
  float s = 0.0;
  for (int i = 0; i < 8; i++) { if (i >= uTaps) break; vec2 q = PD[i]; s += texture(uSM, vec3(p.xy + vec2(q.x * ca - q.y * sa, q.x * sa + q.y * ca) * r, z)); }
  vec2 e = abs(p.xy - 0.5) * 2.0; float edge = smoothstep(0.85, 1.0, max(e.x, e.y));
  return mix(s / float(uTaps), 1.0, edge);
}
#ifdef ICE
// ---- clear ice with its cracks inside it ----
// distance to the nearest border between Voronoi cells (exact, two passes), and a hash for the pair of cells
// either side of that border (the same from both sides), used to leave some borders uncracked
vec2 iceEdge(vec2 p){
  vec2 i = floor(p), f = fract(p), mg = vec2(0.0), mr = vec2(0.0); float md = 8.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(float(x), float(y)), r = g + 0.5 + 0.42 * h22(i + g) - f;
    float d = dot(r, r); if (d < md) { md = d; mr = r; mg = g; }
  }
  float ed = 8.0, id = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = mg + vec2(float(x), float(y)), r = g + 0.5 + 0.42 * h22(i + g) - f, dr = r - mr;
    if (dot(dr, dr) > 0.0001) { float e = dot(0.5 * (mr + r), normalize(dr)); if (e < ed) { ed = e; id = h2(i * 2.0 + mg + g + 17.0); } }
  }
  return vec2(ed, id);
}
// a crack network at one depth: jagged (warped) cell borders, thin and sharp, with a faint fractured halo;
// keep: the share of borders that are cracked. Fades out where it would be finer than a pixel (no shimmer).
vec2 iceCrack(vec2 q, float w, float keep){
  float mw = gn(q * 5.3);
  vec2 qw = q + vec2(gn(q * 0.8), gn(q * 0.8 + 5.2)) * 0.34 + vec2(mw, -mw) * 0.045;
  vec2 e = iceEdge(qw);
  float fw = fwidth(e.x) + 0.0001, on = step(1.0 - keep, e.y), fade = smoothstep(0.4, 0.1, length(fwidth(q)));
  // a crack runs out partway along a border rather than outlining whole cells
  float run = smoothstep(-0.12, 0.22, gn(qw * 1.6 + e.y * 23.0));
  return vec2(1.0 - smoothstep(w, w + fw * 1.5, e.x), 1.0 - smoothstep(0.0, 0.09, e.x)) * on * fade * run;
}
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
  vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n;
  vec3 base = vC.rgb * uTint;
#ifdef TEX
  vec4 tx = texture(uTex, vUV); base *= tx.rgb; if (tx.a < 0.4) discard;
#endif
  // procedural snow surface: only on white, unsaturated surfaces (fields, roofs, drifts)
  float snowy = 0.0, hollow = 0.0, relief = 0.0;
  if (uSnow > 0.0) {
    float mn = min(base.r, min(base.g, base.b)), mx = max(base.r, max(base.g, base.b));
    snowy = uSnow * smoothstep(0.74, 0.88, mn) * smoothstep(0.18, 0.07, mx - mn);
    // the baked noise is read here, where every pixel of this material takes the same path, so the texture's
    // mip level comes out right at the edges of snowy patches too
    vec2 p = vW.xz;
    vec3 hg = snowHG(p);
    float grain = gnT(ROT1 * p * 6.5).x * 0.5 + 0.5; // (one fine octave: the finer one only showed nose-to-the-snow)
    if (snowy > 0.001) {
      float near = smoothstep(95.0, 10.0, length(vW - uCam));
      float h0 = hg.x;
      vec3 g = vec3(-hg.y, 0.0, -hg.z);
      vec3 np = normalize(n + g * 0.9 * snowy * near * (1.0 - uFresh * 0.4));
      // relief shading: lit sides of bumps and ripples brighter, far sides darker (independent of the cel bands)
      // treat the light as low for this term, so the snow keeps its texture even at noon
      vec3 rl = normalize(vec3(uSunDir.x, 0.45, uSunDir.z) + vec3(0.0001));
      relief = clamp(dot(np, rl) - dot(n, rl), -0.6, 0.6) + (np.y - n.y) * 0.5;
      n = normalize(mix(n, np, 0.35));
      hollow = smoothstep(0.62, 0.22, h0);
      base *= mix(1.0, 0.91 + 0.09 * grain, snowy * near);
      base = mix(base, base * vec3(0.84, 0.91, 1.03), snowy * hollow * 0.55);
      base *= mix(1.0, 0.9 + uFresh * 0.06, snowy); // a little less glare (fresh snow is brighter)
    }
  }
  // scenery isn't perfectly uniform: a little world-space mottling breaks up flat, computer-clean colours
  if (uSnow > 0.0 && snowy < 0.5) {
    float m = vn(vW.xz * 2.3 + vW.y * 1.7) * 0.6 + vn(vW.xy * 7.0 + vW.z * 3.1) * 0.4;
    // foliage gets stronger, finer variation (needle clumps); everything else just a little
    float green = smoothstep(0.02, 0.12, base.g - max(base.r, base.b));
    float m2 = vn(vec2(vW.x * 9.0 + vW.z * 4.0, vW.y * 14.0));
    base *= mix(0.9 + 0.17 * m, 0.72 + 0.22 * m + 0.2 * m2, green);
  }
  // packed snow-and-ice blocks on castle walls and forts: staggered courses with soft grooves
  if (uBlocks > 0.0 && abs(n.y) < 0.6) {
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
  // lake and sea ice (Material.ice): the cracks, bubbles and fracture planes are inside the ice, so they
  // shift against the surface as you move (looking into ice with a refractive index of about 1.31); only
  // skate trails and blown snow lie on top. Clear patches are dark (black ice), others milky.
  float iceMatte = 0.0;
#ifdef ICE
  if (uIce.z > 0.5) {
    vec3 vv = normalize(uCam - vW);
    vec2 par = -vv.xz / max(vv.y, 0.22) * 0.76;
    float dist = length(vW - uCam);
    float milk = smoothstep(-0.25, 0.45, gn(ROT1 * vW.xz * 0.05) + gn(ROT2 * vW.xz * 0.21) * 0.45);
    base = mix(base * vec3(0.7, 0.85, 1.0), base * vec3(1.05, 1.05, 1.03), milk * 0.75);
    float deep = 0.0, bub = 0.0;
    // (each layer is only worked out as close as it can be seen: the deep one fades out by ~40 m)
    if (uIce.w > 0.5 && dist < 45.0) {
      // deep fracture planes (about 45 cm down): big, soft and blue
      vec2 c = iceCrack((vW.xz + par * 0.45) * uIce.x * 0.45 + 11.0, 0.03, 0.85);
      deep = (c.x * 0.5 + c.y * 0.45) * smoothstep(45.0, 28.0, dist);
      // trapped air bubbles (about 30 cm down), in clusters
      vec2 bq = (vW.xz + par * 0.3) * 2.2, bi = floor(bq), bf = fract(bq) - 0.5 - 0.33 * h22(bi + 3.0);
      float br = 0.05 + 0.08 * h2(bi + 9.0);
      bub = (1.0 - smoothstep(br * 0.55, br, length(bf))) * step(0.55, h2(bi)) * smoothstep(0.05, 0.35, gn(vW.xz * 0.12 + 4.0)) * smoothstep(38.0, 10.0, dist);
    }
    // fresh cracks just under the surface: thin, sharp and white
    vec2 c1 = dist < 110.0 ? iceCrack((vW.xz + par * 0.06) * uIce.x, 0.008, 0.5) : vec2(0.0);
    float shallow = c1.x;
    // the fracture's own shadow: a slightly darker band either side of the bright line, which is what makes
    // it read as a plane in the ice rather than paint on it
    base *= 1.0 - c1.y * 0.12;
    // skate trails: thin curving scratches on the very top (the zero lines of a smooth noise)
    float tr = abs(gn(ROT2 * vW.xz * 0.07 + 2.0));
    float trail = dist < 60.0 ? (1.0 - smoothstep(0.0, 0.004 + fwidth(tr) * 1.2, tr)) * smoothstep(0.15, 0.4, gn(vW.xz * 0.025 + 8.0)) * smoothstep(60.0, 15.0, dist) : 0.0;
    base = mix(base, vec3(0.66, 0.82, 0.96), clamp(deep, 0.0, 1.0) * 0.5);
    base = mix(base, vec3(0.9, 0.95, 1.0), clamp(shallow * 0.75 + bub * 0.7, 0.0, 1.0));
    base = mix(base, vec3(0.86, 0.92, 0.98), trail * 0.45);
    // snow dust blown across the top in drifts (much more on the open sea)
    float fr = smoothstep(0.5 - uIce.y, 0.95 - uIce.y * 0.6, gn(ROT1 * vW.xz * 0.11 + 1.3) * 0.7 + gn(ROT2 * vW.xz * 0.5) * 0.3 + 0.5);
    base = mix(base, vec3(0.95, 0.97, 1.0), fr * 0.85);
    iceMatte = clamp(fr + shallow * 0.5 + trail * 0.3, 0.0, 1.0);
  }
#endif
  vec3 col; float glowOut = 0.0, hdrL = 0.0;
  vec3 v = normalize(uCam - vW);
  if (uUnlit > 0.5) { col = base; glowOut = 0.6; }
  else {
    // ---- lighting in linear space ----
    vec3 alb = lin(base), sunC = lin(uSunCol) * 1.2, skyC = lin(uSky), grdC = lin(uGround);
    float ndl = dot(n, uSunDir), nv = max(dot(n, v), 0.0);
    float sh = uShadow > 0.5 ? shadowF() : 1.0;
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
    if (snowy > 0.0) light += skyC * vec3(0.5, 0.72, 1.0) * 0.22 * snowy * (1.0 - sh * clamp(ndl, 0.0, 1.0));
    col = alb * light;
    if (snowy > 0.0) col *= 1.0 + relief * 0.35 * snowy;
    // specular highlight (normalised Blinn-Phong) and Fresnel sky reflection
    float gloss = mix(18.0, 260.0, clamp(uSpec, 0.0, 1.0));
    float spec = pow(max(dot(n, hv), 0.0), gloss) * (gloss + 8.0) / 25.1 * F;
    col += sunC * spec * sh * max(ndl, 0.0) * (0.2 + uSpec * 0.8 + snowy * 0.3) * (1.0 - iceMatte * 0.8);
    col += skyC * F * (0.06 + uSpec * 0.5) * uAmb * (1.0 - iceMatte * 0.6);
    // snow glows a little when you look across it toward the sun (forward scattering)
    if (snowy > 0.0) col += sunC * snowy * pow(max(dot(-v, uSunDir), 0.0), 5.0) * (1.0 - nv) * 0.22 * sh;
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
      col += alb * uPLC[i] * att * nl;
      col += uPLC[i] * att * pow(max(dot(n, normalize(lv / dl + v)), 0.0), 40.0) * (0.15 + uSpec) * 0.6;
    }
    if (uSparkle > 0.0) { vec3 cell = floor(vW * 16.0); float s = hash(cell); vec3 f = fract(vW * 16.0) - 0.5; float pt = smoothstep(0.32, 0.05, length(f.xz)); float tw = step(0.993, s) * pt * (0.4 + 0.6 * sin(uTime * 3.5 + s * 60.0)); float sp = tw * uSparkle * clamp(n.y, 0.0, 1.0) * smoothstep(60.0, 8.0, length(vW - uCam)); col += (sunC * sh + 0.15) * sp * 2.5; glowOut += sp; }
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
  float d = length(vW - uCam);
  float f = clamp(1.0 - exp(-d * d * uFogD * uFogD), 0.0, 1.0);
  // height haze: low valleys gather a little more mist
  f = max(f, clamp((1.0 - exp(-d * uFogD * 0.35)) * smoothstep(8.0, -2.0, vW.y) * 0.35, 0.0, 1.0));
  // (the clearer the air, the more of a far mountain, the castle or the Great Tree still shows through it)
  f = min(f, 0.77 + uFogD * 10.0);
  col = mix(col, uFog, f);
  glowOut = max(glowOut, clamp((hdrL - 1.6) * 0.35, 0.0, 0.7));
  // frosted and cracked ice is less see-through than clear ice
  float aOut = uIce.z > 0.5 && uAlpha < 0.999 ? min(0.97, mix(uAlpha, 1.0, iceMatte * 0.75)) : uAlpha;
  o = vec4(col, aOut < 0.999 ? aOut : glowOut * (1.0 - f) * uGlowK);
}`;

// ---- the ice of the Whoosh (v0.37, Material.glacier): walls you slide past at sixty miles an hour ----
// A small shader of its own: no shadows, no snow, no sun to speak of, just ice with depth in it. The uv runs along the
// slide and round it (metres), so scratches streak the way you're going; two layers under the surface slide against it
// as you move (looking into ice), and lamps shine a little way through. Vertex alpha: frost (0 to 0.4), or a glow code.
const GLACIER_FS = `
precision highp float;
in vec3 vN; in vec4 vC; in vec3 vW; in vec4 vS; in vec2 vUV;
uniform vec3 uSky, uGround, uFog, uCam, uTint, uEmis; uniform float uFogD, uTime, uAlpha, uExpo, uSpec, uGlowK, uSnow;
uniform vec4 uPL[6]; uniform vec3 uPLC[6]; uniform int uPLN; uniform sampler2D uNoise;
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
    col += alb * uPLC[i] * at * (max(dot(nb, lv), 0.0) * 0.85 + mix(0.42, 0.12, fk) * (0.6 + 0.8 * max(deep, 0.0)));
    col += uPLC[i] * at * pow(max(dot(nb, normalize(lv + v)), 0.0), gloss) * ks * 0.55;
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
uniform mat4 uInv; uniform vec3 uCam, uZen, uHor, uFog, uSunDir, uSunCol; uniform float uNight, uAurora, uTime, uCloud;
float hash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  float a = hash(vec3(i, 1.0)), b = hash(vec3(i + vec2(1, 0), 1.0)), c = hash(vec3(i + vec2(0, 1), 1.0)), d = hash(vec3(i + 1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y); }
float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += n2(p) * a; p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; } return s; }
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
  vec3 sp = dir * 160.0; float s = hash(floor(sp));
  col += step(0.9968, s) * uNight * smoothstep(0.02, 0.25, y) * (0.55 + 0.45 * sin(uTime * 2.0 + s * 90.0));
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
  if (uCloud > 0.0 && y > -0.05) {
    // painterly cumulus: dense near the horizon, lit from the sun side
    vec2 cq = dir.xz / (y + 0.18) * 0.55 + vec2(uTime * 0.004, uTime * 0.0015);
    float dens = fbm(cq);
    float cov = mix(0.62, 0.42, uCloud);
    float c = smoothstep(cov, cov + 0.16, dens) * smoothstep(-0.02, 0.12, y) * (1.0 - smoothstep(0.55, 0.9, y));
    float lightSide = fbm(cq + uSunDir.xz * 0.06) - dens;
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
  vec2 d = gl_PointCoord - 0.5; float r = length(d); if (r > 0.5) discard;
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
const COMP_FS = `
precision highp float; in vec2 vUV; out vec4 o;
uniform sampler2D uCol, uDepth, uBloom; uniform vec2 uTexel; uniform float uNear, uFar, uOutline, uBloomK, uSat, uVig, uAO, uProj, uTime, uRush;
float hh(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float lin(float d){ float z = d * 2.0 - 1.0; return 2.0 * uNear * uFar / (uFar + uNear - z * (uFar - uNear)); }
vec3 fxaa(vec2 uv){
  vec3 nw = texture(uCol, uv + vec2(-1.0, -1.0) * uTexel).rgb, ne = texture(uCol, uv + vec2(1.0, -1.0) * uTexel).rgb;
  vec3 sw = texture(uCol, uv + vec2(-1.0, 1.0) * uTexel).rgb, se = texture(uCol, uv + vec2(1.0, 1.0) * uTexel).rgb, m = texture(uCol, uv).rgb;
  vec3 L = vec3(0.299, 0.587, 0.114);
  float lnw = dot(nw, L), lne = dot(ne, L), lsw = dot(sw, L), lse = dot(se, L), lm = dot(m, L);
  float mn = min(lm, min(min(lnw, lne), min(lsw, lse))), mx = max(lm, max(max(lnw, lne), max(lsw, lse)));
  if (mx - mn < max(0.04, mx * 0.12)) return m;
  vec2 dir = vec2(-((lnw + lne) - (lsw + lse)), ((lnw + lsw) - (lne + lse)));
  float red = max((lnw + lne + lsw + lse) * 0.03125, 0.0078);
  float rcp = 1.0 / (min(abs(dir.x), abs(dir.y)) + red);
  dir = clamp(dir * rcp, -8.0, 8.0) * uTexel;
  vec3 a = 0.5 * (texture(uCol, uv + dir * (1.0 / 3.0 - 0.5)).rgb + texture(uCol, uv + dir * (2.0 / 3.0 - 0.5)).rgb);
  vec3 b = a * 0.5 + 0.25 * (texture(uCol, uv - dir * 0.5).rgb + texture(uCol, uv + dir * 0.5).rgb);
  float lb = dot(b, L);
  return (lb < mn || lb > mx) ? a : b;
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
  float dc = lin(texture(uDepth, vUV).r);
  // soft contact shading: where the surroundings bend towards you on both sides (the foot of a wall,
  // where feet meet snow, inside corners) the pixel gets a little darker. Pairs of opposite samples,
  // so flat ground at any angle gets nothing; big depth jumps (silhouettes) are ignored, so no halos or lines.
  if (uAO > 0.0 && dc < 70.0) {
    // fixed directions and two radii (no random noise); weights fade smoothly near the depth limit
    float rad = clamp(0.7 * uProj / dc, 2.5, 30.0), occ = 0.0, wsum = 0.0;
    for (int i = 0; i < 4; i++) {
      float a = float(i) * 0.7853982 + 0.39;
      vec2 dir = vec2(cos(a), sin(a)) * uTexel;
      for (int k = 0; k < 2; k++) {
        float rr = rad * (k == 0 ? 1.0 : 0.5);
        float d1 = lin(texture(uDepth, vUV + dir * rr).r), d2 = lin(texture(uDepth, vUV - dir * rr).r);
        float w = (1.0 - smoothstep(0.22, 0.6, abs(d1 - dc))) * (1.0 - smoothstep(0.22, 0.6, abs(d2 - dc)));
        // gentle folds in the ground (a few cm at the sample radius) are not contact: they must not draw lines
        float dd = dc - 0.5 * (d1 + d2), lo = 0.05 + dc * 0.006;
        occ += smoothstep(lo, lo + 0.18 + dc * 0.02, dd) * w;
        wsum += 1.0;
      }
    }
    c *= 1.0 - (occ / wsum) * 0.45 * uAO * (1.0 - smoothstep(35.0, 70.0, dc));
  }
  c += texture(uBloom, vUV).rgb * uBloomK;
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
    this.programs = {};
    this.shadowSize = opts.shadowSize ?? 2048;
    this.dprCap = opts.dprCap ?? 2;
    this.scale = 1; // dynamic resolution multiplier (engine/governor.js)
    this.pixelBudget = 0; // most pixels a frame may have before the scale (0: no limit; touch devices get one)
    this.distMul = 1; this.noShadows = false; // governor savings: shorter draw distances, shadows off
    this.post = opts.post !== false; this.postBloom = opts.bloom ?? 0.9; this.postFbo = null;
    this.stats = { calls: 0, tris: 0 };
    this.lvp = m4.create();
    this.tmpM = m4.create();
    this.identity = m4.create();
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.enable(gl.CULL_FACE);
    this.initShadow();
    this.dummyShadow = this.depthTex(1);
    this.skyVao = this.quadVao();
    this.white = this.makeTexture(null);
    this.noiseTex = this.makeNoiseTexture();
    this.lost = false;
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; });
    canvas.addEventListener('webglcontextrestored', () => location.reload());
  }

  prog(name, vs, fs, defs = []) {
    const key = name + defs.join(',');
    if (this.programs[key]) return this.programs[key];
    const gl = this.gl;
    const head = '#version 300 es\n' + defs.map((d) => '#define ' + d + '\n').join('');
    const mk = (type, src) => {
      const s = gl.createShader(type); gl.shaderSource(s, head + src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('Shader error (' + key + '): ' + gl.getShaderInfoLog(s));
      return s;
    };
    const p = gl.createProgram();
    gl.attachShader(p, mk(gl.VERTEX_SHADER, vs)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('Link error (' + key + '): ' + gl.getProgramInfoLog(p));
    const u = {};
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const info = gl.getActiveUniform(p, i); u[info.name.replace(/\[0\]$/, "")] = gl.getUniformLocation(p, info.name); }
    return (this.programs[key] = { p, u });
  }

  depthTex(size) {
    const gl = this.gl, t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, size, size);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    return t;
  }
  initShadow() {
    const gl = this.gl;
    if (!this.shadowSize) { this.shadowTex = null; return; }
    this.shadowTex = this.depthTex(this.shadowSize);
    this.shadowFbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.shadowTex, 0);
    gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    // dummy depth texture to bind when shadows are off (sampler must be valid)
  }
  setShadowSize(size) {
    const gl = this.gl;
    if (this.shadowTex) { gl.deleteTexture(this.shadowTex); gl.deleteFramebuffer(this.shadowFbo); }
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
    if (P) { for (const t of [P.col, P.dep, P.b1, P.b2]) gl.deleteTexture(t); for (const f of [P.fbo, P.f1, P.f2]) gl.deleteFramebuffer(f); }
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
    const bw = Math.max(1, w >> 2), bh = Math.max(1, h >> 2);
    const b1 = this.colorTex(bw, bh, gl.LINEAR), b2 = this.colorTex(bw, bh, gl.LINEAR);
    const mk = (t) => { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return f; };
    const f1 = mk(b1), f2 = mk(b2);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (!ok) { this.post = false; this.postBroken = true; console.warn('[renderer] post-processing unavailable'); }
    return (this.postFbo = { w, h, col, dep, fbo, b1, b2, f1, f2, bw, bh });
  }
  postPasses(cam, env, w, h) {
    const gl = this.gl, P = this.postFbo, Q = this.skyVao;
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.depthMask(false);
    gl.bindVertexArray(Q);
    const bind = (unit, tex) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex); };
    // bright pass + downsample
    let pr = this.prog('bright', POST_VS, BRIGHT_FS);
    gl.useProgram(pr.p); gl.bindFramebuffer(gl.FRAMEBUFFER, P.f1); gl.viewport(0, 0, P.bw, P.bh);
    bind(0, P.col); gl.uniform1i(pr.u.uCol, 0); gl.uniform2f(pr.u.uTexel, 1 / w, 1 / h);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    pr = this.prog('blur', POST_VS, BLUR_FS); gl.useProgram(pr.p); gl.uniform1i(pr.u.uCol, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, P.f2); bind(0, P.b1); gl.uniform2f(pr.u.uDir, 1.6 / P.bw, 0); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, P.f1); bind(0, P.b2); gl.uniform2f(pr.u.uDir, 0, 1.6 / P.bh); gl.drawArrays(gl.TRIANGLES, 0, 3);
    // composite
    pr = this.prog('comp', POST_VS, COMP_FS); gl.useProgram(pr.p);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, w, h);
    bind(0, P.col); bind(1, P.dep); bind(2, P.b1);
    gl.uniform1i(pr.u.uCol, 0); gl.uniform1i(pr.u.uDepth, 1); gl.uniform1i(pr.u.uBloom, 2);
    gl.uniform2f(pr.u.uTexel, 1 / w, 1 / h); gl.uniform1f(pr.u.uNear, cam.near); gl.uniform1f(pr.u.uFar, cam.far);
    gl.uniform1f(pr.u.uOutline, env.outline ?? 1); gl.uniform1f(pr.u.uBloomK, this.postBloom * (env.bloom ?? 1));
    gl.uniform1f(pr.u.uSat, env.saturation ?? 1.05); gl.uniform1f(pr.u.uVig, env.vignette ?? 0.2);
    gl.uniform1f(pr.u.uAO, this.postAO ?? 1); gl.uniform1f(pr.u.uProj, h / (2 * Math.tan(cam.fov / 2))); gl.uniform1f(pr.u.uTime, env.time || 0); gl.uniform1f(pr.u.uRush, env.rush || 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, null); gl.activeTexture(gl.TEXTURE0);
    this.stats.calls += 4;
  }

  quadVao() {
    const gl = this.gl, vao = gl.createVertexArray(), b = gl.createBuffer();
    gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    return vao;
  }

  // Upload a packed GeometryBuilder result.
  geometry(packed) {
    const gl = this.gl, vao = gl.createVertexArray(), vbo = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, packed.buf, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 20, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.BYTE, true, 20, 12);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, 20, 16);
    let uvbo = null;
    if (packed.uv) {
      uvbo = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, uvbo); gl.bufferData(gl.ARRAY_BUFFER, packed.uv, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(8); gl.vertexAttribPointer(8, 2, gl.FLOAT, false, 8, 0);
    }
    gl.bindVertexArray(null);
    return { vao, vbo, uvbo, count: packed.count, bounds: packed.bounds, hasUV: !!packed.uv };
  }
  deleteGeometry(g) { if (!g) return; const gl = this.gl; gl.deleteVertexArray(g.vao); gl.deleteBuffer(g.vbo); if (g.uvbo) gl.deleteBuffer(g.uvbo); }

  // Compiles every version of the lit shader the world can ask for, while the loading screen is up, so none is
  // compiled mid-game (each one stalls a frame, for a good fraction of a second on older iPads). The order of the
  // defines matches setup() in render(), so these are the very programs it will look up.
  warmPrograms() {
    const t0 = performance.now(), sets = [];
    for (const inst of [false, true]) for (const d of ['', 'NEAR', 'FAR']) for (const f of ['', 'CHAR', 'ICE']) {
      if (f === 'ICE' && (inst || d === 'NEAR')) continue; // the lake and sea are single meshes, never by the camera
      const defs = []; if (inst) defs.push('INST'); if (d) defs.push(d); if (f) defs.push(f);
      sets.push(defs);
    }
    for (const defs of sets) { try { this.prog('lit', LIT_VS, LIT_FS, defs); } catch (e) { console.warn(e.message); } }
    try { this.prog('glacier', LIT_VS, GLACIER_FS, ['TEX']); } catch (e) { console.warn(e.message); }
    this.prog('sky', SKY_VS, SKY_FS);
    return { programs: sets.length + 1, ms: Math.round(performance.now() - t0) };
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

  instVao(node) {
    const gl = this.gl, g = node.geo;
    node.ibuf = gl.createBuffer();
    node.ivao = gl.createVertexArray();
    gl.bindVertexArray(node.ivao);
    gl.bindBuffer(gl.ARRAY_BUFFER, g.vbo);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 20, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.BYTE, true, 20, 12);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, 20, 16);
    gl.bindBuffer(gl.ARRAY_BUFFER, node.ibuf);
    gl.bufferData(gl.ARRAY_BUFFER, node.data.byteLength, gl.DYNAMIC_DRAW);
    for (let i = 0; i < 5; i++) { gl.enableVertexAttribArray(3 + i); gl.vertexAttribPointer(3 + i, 4, gl.FLOAT, false, 80, i * 16); gl.vertexAttribDivisor(3 + i, 1); }
    gl.bindVertexArray(null);
  }

  pointsVao(node) {
    const gl = this.gl;
    node.buf = gl.createBuffer(); node.vao = gl.createVertexArray();
    gl.bindVertexArray(node.vao); gl.bindBuffer(gl.ARRAY_BUFFER, node.buf);
    gl.bufferData(gl.ARRAY_BUFFER, node.data.byteLength, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 32, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 32, 12);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 32, 16);
    gl.bindVertexArray(null);
  }

  // the draw distance after the governor's savings (the far sea and icebergs keep theirs)
  maxDistOf(n) { return n.maxDist < 1000 ? n.maxDist * (this.distMul || 1) * (this.viewMul || 1) : n.maxDist; } // (viewMul: high over the village with Pip you'd see all of it at once)

  resize() {
    const cw = this.canvas.clientWidth, ch = this.canvas.clientHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, this.dprCap);
    // big tablet screens: keep the frame within the budget (an iPad at 1.4x would draw 1.9 million pixels)
    if (this.pixelBudget > 0 && cw * ch * dpr * dpr > this.pixelBudget) dpr = Math.max(this.minBudgetDpr || 0.7, Math.sqrt(this.pixelBudget / (cw * ch)));
    dpr *= this.scale;
    this.dprUsed = dpr;
    const w = Math.max(1, Math.round(cw * dpr)), h = Math.max(1, Math.round(ch * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
    return [w, h];
  }

  collect(node, list, cam) {
    if (!node.visible) return;
    if (node.points) list.points.push(node);
    else if (node.geo) {
      let vis = true, far = false;
      if (node.cull && !node.instanced) {
        const b = node.geo.bounds, w = node.world;
        const cx = w[0] * b.c[0] + w[4] * b.c[1] + w[8] * b.c[2] + w[12], cy = w[1] * b.c[0] + w[5] * b.c[1] + w[9] * b.c[2] + w[13], cz = w[2] * b.c[0] + w[6] * b.c[1] + w[10] * b.c[2] + w[14];
        const r = b.r * m4.maxScale(w);
        node._c = [cx, cy, cz, r];
        // past its draw distance a node neither draws nor casts a shadow
        if (node.maxDist) far = Math.hypot(cx - cam.pos[0], cz - cam.pos[2]) - r >= this.maxDistOf(node) - (this.cullBias || 0); // (cullBias: tests only)
        vis = !far && sphereVisible(cam.planes, cx, cy, cz, r);
      }
      if (vis && (!node.instanced || node.count > 0)) (node.mat.transparent ? list.trans : list.opaque).push(node);
      if (!far && node.mat.castShadow && !node.mat.transparent && (!node.instanced || node.count > 0)) list.casters.push(node);
    }
    for (const c of node.children) this.collect(c, list, cam);
  }

  render(scene, cam, env) {
    const gl = this.gl;
    if (this.lost) return;
    const [w, h] = this.resize();
    cam.aspect = w / h;
    cam.update();
    scene.updateWorld(null, false);
    const list = { opaque: [], trans: [], points: [], casters: [] };
    this.collect(scene, list, cam);
    this.stats.calls = 0; this.stats.tris = 0;
    const shadowsOn = !!(this.shadowTex && !this.noShadows && env.shadows !== false && env.sunDir[1] > 0.05);

    // ---- shadow pass ----
    if (shadowsOn) {
      const S = env.shadowSize || 38, c = env.shadowCenter;
      const sd = env.sunDir;
      const view = m4.lookAt(m4.create(), c[0] + sd[0] * 120, c[1] + sd[1] * 120, c[2] + sd[2] * 120, c[0], c[1], c[2], 0, 1, 0);
      // snap to texel grid to stop shimmering
      const texel = (2 * S) / this.shadowSize;
      view[12] = Math.round(view[12] / texel) * texel; view[13] = Math.round(view[13] / texel) * texel;
      const proj = m4.ortho(m4.create(), -S, S, -S, S, 20, 260);
      m4.mul(this.lvp, proj, view);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFbo);
      gl.viewport(0, 0, this.shadowSize, this.shadowSize);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 3);
      gl.disable(gl.CULL_FACE);
      for (const n of list.casters) {
        if (!n.instanced && n._c) { const dx = n._c[0] - c[0], dz = n._c[2] - c[2]; if (Math.abs(dx) > S * 1.6 + n._c[3] || Math.abs(dz) > S * 1.6 + n._c[3]) continue; }
        else if (!n.instanced && n.geo) {
          const b = n.geo.bounds, wm = n.world; const cx = wm[0] * b.c[0] + wm[4] * b.c[1] + wm[8] * b.c[2] + wm[12], cz = wm[2] * b.c[0] + wm[6] * b.c[1] + wm[10] * b.c[2] + wm[14];
          if (Math.abs(cx - c[0]) > S * 1.6 + b.r || Math.abs(cz - c[2]) > S * 1.6 + b.r) continue;
        }
        const P = this.prog('depth', DEPTH_VS, DEPTH_FS, n.instanced ? ['INST'] : []);
        gl.useProgram(P.p);
        gl.uniformMatrix4fv(P.u.uLVP, false, this.lvp);
        this.drawNode(n, P);
      }
      gl.disable(gl.POLYGON_OFFSET_FILL);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }

    // ---- main pass ----
    const post = this.post && !this.lost;
    if (post) { this.ensurePost(w, h); gl.bindFramebuffer(gl.FRAMEBUFFER, this.post ? this.postFbo.fbo : null); }
    gl.viewport(0, 0, w, h);
    const fog = env.fogColor;
    gl.clearColor(fog[0], fog[1], fog[2], 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.CULL_FACE);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    // env.nearFade (metres, third person only): opaque objects whose bounds reach that close to the camera draw
    // with the dissolving NEAR variant; everything else keeps the plain shader (no discard, so early depth
    // testing stays on for the bulk of the scene on mobile GPUs)
    const nf = env.nearFade || 0, cp0 = cam.pos;
    for (const n of list.opaque) {
      const c = n._c;
      n._near = nf > 0 && n.cull && !n.instanced && !n.mat.noFade && c ? Math.hypot(c[0] - cp0[0], c[1] - cp0[1], c[2] - cp0[2]) - c[3] < nf : false;
      // groups with a draw distance that reach into its last quarter dissolve there (FAR variant)
      n._far = !n._near && !this.noDistFade && n.maxDist > 0 && n.maxDist < 1000 && c ? Math.hypot(c[0] - cp0[0], c[2] - cp0[2]) + c[3] > this.maxDistOf(n) * 0.75 : false;
    }
    const feat = (m) => (m.glacier ? 3 : m.ice ? 2 : m.char ? 1 : 0);
    list.opaque.sort((a, b) => (a.order - b.order) || ((a.instanced ? 1 : 0) - (b.instanced ? 1 : 0)) || ((a._near ? 1 : 0) - (b._near ? 1 : 0)) || ((a._far ? 1 : 0) - (b._far ? 1 : 0)) || (feat(a.mat) - feat(b.mat)));
    let lastKey = null, P = null;
    const setup = (n) => {
      const defs = [];
      if (n.mat.glacier) { // (the Whoosh's ice: a shader of its own)
        if (lastKey !== 'glacier') { P = this.prog('glacier', LIT_VS, GLACIER_FS, ['TEX']); gl.useProgram(P.p); this.litUniforms(P, cam, env, shadowsOn); lastKey = 'glacier'; }
        return P;
      }
      if (n.instanced) defs.push('INST');
      if (n.geo.hasUV && n.mat.tex) defs.push('TEX');
      if (n._near && !n.mat.transparent) defs.push('NEAR');
      else if (n._far && !n.mat.transparent) defs.push('FAR');
      // (v0.20.2) the ice and character shading are compiled only into the programs of materials that use
      // them: one big shader with every path made each pixel slower, most of all on Apple's GPUs
      const m = n.mat;
      if (m.ice) defs.push('ICE'); else if (m.char) defs.push('CHAR');
      const key = defs.join(',');
      if (key !== lastKey) {
        P = this.prog('lit', LIT_VS, LIT_FS, defs);
        gl.useProgram(P.p);
        this.litUniforms(P, cam, env, shadowsOn);
        lastKey = key;
      }
      return P;
    };
    for (const n of list.opaque) { const p = setup(n); this.matUniforms(p, n.mat, shadowsOn); this.drawNode(n, p); }

    // sky
    const S = this.prog('sky', SKY_VS, SKY_FS);
    gl.useProgram(S.p);
    gl.uniformMatrix4fv(S.u.uInv, false, cam.inv);
    gl.uniform3fv(S.u.uCam, cam.pos); gl.uniform3fv(S.u.uZen, env.zenith); gl.uniform3fv(S.u.uHor, env.horizon); gl.uniform3fv(S.u.uFog, fog);
    gl.uniform3fv(S.u.uSunDir, env.skySunDir || env.sunDir); gl.uniform3fv(S.u.uSunCol, env.sunGlow || env.sunColor);
    gl.uniform1f(S.u.uNight, env.night); gl.uniform1f(S.u.uAurora, env.aurora); gl.uniform1f(S.u.uTime, env.time); gl.uniform1f(S.u.uCloud, env.clouds ?? 0.5);
    gl.depthMask(false);
    gl.bindVertexArray(this.skyVao); gl.drawArrays(gl.TRIANGLES, 0, 3); this.stats.calls++;

    // transparent
    if (list.trans.length) {
      gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
      const cp = cam.pos;
      list.trans.sort((a, b) => dist2(b, cp) - dist2(a, cp));
      lastKey = null;
      for (const n of list.trans) {
        const p = setup(n);
        gl.depthMask(!!n.mat.depthWrite);
        if (n.mat.additive) gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE, gl.ONE, gl.ONE); else gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
        this.matUniforms(p, n.mat, shadowsOn); this.drawNode(n, p);
      }
    }

    // points
    if (list.points.length) {
      gl.enable(gl.BLEND); gl.depthMask(false);
      list.points.sort((a, b) => a.order - b.order);
      for (const n of list.points) {
        if (!n.count) continue;
        const Pp = this.prog('pts', PT_VS, PT_FS, n.snow ? ['SNOW'] : []);
        gl.useProgram(Pp.p);
        gl.uniformMatrix4fv(Pp.u.uVP, false, cam.vp);
        gl.uniform1f(Pp.u.uScale, h / (2 * Math.tan(cam.fov / 2)));
        gl.uniform3fv(Pp.u.uCam, cam.pos); gl.uniform3fv(Pp.u.uFog, fog); gl.uniform1f(Pp.u.uFogD, env.fogDensity);
        gl.uniform1f(Pp.u.uAdd, n.additive ? 1 : 0);
        if (n.snow) { gl.uniform1f(Pp.u.uTime, env.time); gl.uniform3fv(Pp.u.uBox, n.box); gl.uniform2fv(Pp.u.uWind, env.wind || [0.6, 0.3]); gl.uniform1f(Pp.u.uFall, env.snowFall || 1.6); gl.uniform3fv(Pp.u.uDrift, env.drift || [env.time * 0.6, env.time * 1.5, env.time * 0.3]); }
        if (n.additive) gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE, gl.ONE, gl.ONE); else gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
        if (!n.vao) this.pointsVao(n);
        gl.bindVertexArray(n.vao);
        if (n.needsUpload) { gl.bindBuffer(gl.ARRAY_BUFFER, n.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, n.data, 0, n.count * 8); n.needsUpload = !!n.dynamic; }
        gl.drawArrays(gl.POINTS, 0, n.count); this.stats.calls++;
      }
      gl.depthMask(true); gl.disable(gl.BLEND);
    }
    if (post && this.post) this.postPasses(cam, env, w, h);
    gl.bindVertexArray(null);
  }

  litUniforms(P, cam, env, shadowsOn) {
    const gl = this.gl, u = P.u;
    gl.uniformMatrix4fv(u.uVP, false, cam.vp);
    gl.uniformMatrix4fv(u.uLVP, false, this.lvp);
    gl.uniform3fv(u.uSunDir, env.sunDir); gl.uniform3fv(u.uSunCol, env.sunColor);
    gl.uniform3fv(u.uSky, env.skyColor); gl.uniform3fv(u.uGround, env.groundColor); gl.uniform3fv(u.uShade, env.shadeColor || [0.04, 0.06, 0.14]); gl.uniform2fv(u.uWind, env.wind || [0.8, 0.3]); gl.uniform1f(u.uFresh, env.fresh || 0);
    gl.uniform3fv(u.uFog, env.fogColor); gl.uniform1f(u.uFogD, env.fogDensity);
    gl.uniform3fv(u.uCam, cam.pos); gl.uniform1f(u.uGlow, env.glow); gl.uniform1f(u.uTime, env.time);
    gl.uniform1f(u.uTexel, 1 / (this.shadowSize || 1));
    if (u.uNear) gl.uniform1f(u.uNear, env.nearFade || 0);
    gl.uniform1i(u.uTaps, this.shadowTaps || 8); gl.uniform1f(u.uExpo, env.exposure ?? (0.8 + (env.night || 0) * 0.5));
    const L = env.lights, n = L ? Math.min(6, L.count || 0) : 0;
    if (u.uPLN) gl.uniform1i(u.uPLN, n);
    if (n && u.uPL) { gl.uniform4fv(u.uPL, L.pos); gl.uniform3fv(u.uPLC, L.col); }
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, shadowsOn ? this.shadowTex : this.dummyShadow);
    if (u.uSM) gl.uniform1i(u.uSM, 1);
    if (u.uTex) gl.uniform1i(u.uTex, 0);
    if (u.uNoise) { gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.noiseTex); gl.uniform1i(u.uNoise, 2); gl.activeTexture(gl.TEXTURE0); }
  }
  matUniforms(P, m, shadowsOn) {
    const gl = this.gl, u = P.u;
    gl.uniform3fv(u.uTint, m.tint); gl.uniform3fv(u.uEmis, m.emissive);
    gl.uniform1f(u.uAlpha, m.alpha); gl.uniform1f(u.uSpec, m.spec); gl.uniform1f(u.uSparkle, m.sparkle); gl.uniform1f(u.uSnow, m.snow || 0);
    gl.uniform1f(u.uUnlit, m.unlit ? 1 : 0); gl.uniform1f(u.uBlocks, m.blocks || 0); gl.uniform1f(u.uToon, m.toon ?? 1); gl.uniform1f(u.uRim, m.rim ?? 1); gl.uniform1f(u.uChar, m.char ? 1 : 0); gl.uniform1f(u.uGlowK, m.glow ?? 1); gl.uniform1f(u.uAmb, m.amb ?? 1); if (u.uIce) { const ic = m.ice; if (ic) gl.uniform4f(u.uIce, ic[0], ic[1], 1, (this.iceDetail ?? 1) * (ic[2] ?? 1)); else gl.uniform4f(u.uIce, 0, 0, 0, 0); } gl.uniform1f(u.uShadow, shadowsOn && m.receiveShadow ? 1 : 0);
    if (m.cull) gl.enable(gl.CULL_FACE); else gl.disable(gl.CULL_FACE);
    if (u.uTex) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, m.tex || this.white); }
  }
  drawNode(n, P) {
    const gl = this.gl;
    gl.uniformMatrix4fv(P.u.uModel, false, n.world);
    if (n._far && P.u.uFadeD) gl.uniform1f(P.u.uFadeD, this.maxDistOf(n)); // (the FAR dissolve; noDistFade turns it off for tests)
    if (n.instanced) {
      if (!n.ivao) this.instVao(n);
      gl.bindVertexArray(n.ivao);
      if (n.needsUpload) { gl.bindBuffer(gl.ARRAY_BUFFER, n.ibuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, n.data, 0, n.count * 20); n.needsUpload = false; }
      gl.drawArraysInstanced(gl.TRIANGLES, 0, n.geo.count, n.count);
      this.stats.tris += (n.geo.count / 3) * n.count;
    } else {
      gl.bindVertexArray(n.geo.vao);
      gl.drawArrays(gl.TRIANGLES, 0, n.geo.count);
      this.stats.tris += n.geo.count / 3;
    }
    this.stats.calls++;
  }
}

function dist2(n, p) {
  const w = n.world; const dx = w[12] - p[0], dy = w[13] - p[1], dz = w[14] - p[2];
  return dx * dx + dy * dy + dz * dz;
}
