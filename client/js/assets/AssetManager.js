// Central asset registry. Everything visual is requested through here by a stable key.
// If the manifest (assets/manifest.json) lists an external GLB for a key and it loads, it is
// used; otherwise the procedural builder is the fallback. Gameplay never touches models.
import { buildRig } from './procedural/characters.js';
import { buildLauncher } from './procedural/items.js';
import { withQuality } from '../engine/geometry.js';
import { parseGLB, glbToBuilder, glbToRig } from './gltf.js';
import { m4 } from '../engine/math3d.js';

export const DEFAULT_MANIFEST = { version: 1, characters: {}, launchers: {}, props: {}, audio: {} };

export class AssetManager {
  constructor(renderer) {
    this.r = renderer;
    this.manifest = DEFAULT_MANIFEST;
    this.glb = new Map(); // url -> parsed glb
    this.geo = new Map(); // key -> uploaded geometry
    this.base = 'assets/';
  }

  async loadManifest(url = 'assets/manifest.json') {
    try {
      // (the joined-up website has it inside already, tools/build-web.mjs: one less thing to wait for)
      const res = typeof __ASSETS__ === 'undefined' ? await fetch(url, { cache: 'no-cache' }) : null;
      if (res && !res.ok) return;
      const m = res ? await res.json() : __ASSETS__;
      this.manifest = { ...DEFAULT_MANIFEST, ...m };
      const urls = new Set();
      for (const group of ['characters', 'launchers', 'props']) for (const e of Object.values(this.manifest[group] || {})) if (e && e.url && e.enabled !== false) urls.add(e.url);
      await Promise.all([...urls].map((u) => this.loadGLB(u)));
    } catch (e) { /* offline or no manifest: procedural only */ }
  }

  async loadGLB(url) {
    if (this.glb.has(url)) return this.glb.get(url);
    try {
      const res = await fetch(this.base + url);
      if (!res.ok) throw new Error(res.status);
      const g = parseGLB(await res.arrayBuffer());
      this.glb.set(url, g);
      return g;
    } catch (e) { console.warn('[assets] could not load', url, '- using procedural fallback'); this.glb.set(url, null); return null; }
  }

  xf(e) {
    const s = e.scale ?? 1, r = e.rotate || [0, e.rotateY || 0, 0], o = e.offset || [0, 0, 0];
    return m4.compose(m4.create(), o[0], o[1], o[2], r[0], r[1], r[2], s, s, s);
  }

  // Character rig: GLB with named nodes or procedural.
  rig(charId, palette, opts) {
    const e = this.manifest.characters?.[charId];
    const g = e && e.enabled !== false && this.glb.get(e.url);
    if (g) {
      try {
        const R = glbToRig(g, e.nodes || { body: 'body', head: 'head', armL: 'armL', armR: 'armR', legL: 'legL', legR: 'legR' }, this.xf(e));
        const fallback = buildRig(charId, palette, opts);
        return { ...fallback, parts: { ...fallback.parts, ...R.parts }, pivots: R.pivots, hand: e.hand || fallback.hand, hatY: e.hatY ?? fallback.hatY, external: true };
      } catch (err) { console.warn('[assets] bad character GLB for', charId, err); }
    }
    return buildRig(charId, palette, opts);
  }

  launcher(id) {
    const key = 'launcher:' + id;
    if (this.geo.has(key)) return this.geo.get(key);
    const e = this.manifest.launchers?.[id];
    const g = e && e.enabled !== false && this.glb.get(e.url);
    const gb = g ? glbToBuilder(g, this.xf(e)) : withQuality({ seg: 1.6, detail: 1, minR: 0.12, jit: 0.4 }, () => buildLauncher(id).smoothNormals(60));
    const geo = this.r.geometry(gb.pack());
    this.geo.set(key, geo);
    return geo;
  }

  // Static props merged into world chunks.
  propOverride(type) {
    const e = this.manifest.props?.[type];
    const g = e && e.enabled !== false && this.glb.get(e.url);
    if (!g) return null;
    const key = 'prop:' + type;
    if (!this.geo.has(key)) this.geo.set(key, glbToBuilder(g, this.xf(e)));
    return this.geo.get(key);
  }

  // The same character model again (an imp coming back, a second bot): sculpting one takes 50 to 150 ms, so only the
  // measurements are kept and its triangles, which are on the graphics card by then, are only made again if asked for.
  rigOnce(charId, palette, opts = {}) {
    const key = charId + ':' + palette + ':' + (opts.face ? 'f' : ''); let e = (this.rigs ||= new Map()).get(key);
    if (e) return e;
    const R = this.rig(charId, palette, opts);
    if (R.external) return R;
    let full = null; const again = () => full || (setTimeout(() => { full = null; }, 0), full = this.rig(charId, palette, opts));
    const lazy = (o, get) => { const q = {}; for (const k of Object.keys(o)) Object.defineProperty(q, k, { enumerable: true, get: () => get(k) }); return q; };
    e = { ...R, parts: lazy(R.parts, (k) => again().parts[k]) };
    if (R.face) e.face = { ...R.face, eyes: R.face.eyes.map((q, i) => { const { geo, ...rest } = q; void geo; return Object.defineProperty(rest, 'geo', { get: () => again().face.eyes[i].geo }); }), lids: lazy(R.face.lids, (k) => again().face.lids[k]), mouths: R.face.mouths ? lazy(R.face.mouths, (k) => again().face.mouths[k]) : R.face.mouths };
    this.rigs.set(key, e);
    return R;
  }

  cached(key, build) {
    if (this.geo.has(key)) return this.geo.get(key);
    const geo = this.r.geometry(build().pack());
    this.geo.set(key, geo);
    return geo;
  }

  audioUrl(key) { const u = this.manifest.audio?.[key]; return u ? this.base + u : null; }
}
