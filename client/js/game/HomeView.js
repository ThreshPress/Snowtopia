// The family cabin on your screen (v0.28): what the family has chosen, your trophies on the shelf, the torn pieces
// of the old invitation you've found so far (in a frame with room for five), and your pets napping by the fire. The
// Room says what's chosen (shared/sim/Keep.js); the shelf, the frame and the pets are your own. Built the first
// time you come near, and only drawn from close by.
import { Node, Material } from '../engine/scene.js';
import { GB, withQuality } from '../engine/geometry.js';
import { FURNITURE, TROPHIES, shelf, frame, scrap } from '../assets/procedural/furniture.js';
import { buildPet } from '../assets/procedural/items.js';
import { HOME_SPOTS, HOME_ITEMS, PET_BEDS } from '../../../shared/content/home.js';
import { OPEN } from '../../../shared/world/interiors.js';

export class HomeView {
  constructor(game) {
    this.g = game; this.on = false; this.put = {}; this.own = new Set(); this.nodes = {}; this.t = 0; this.pop = null; this.built = false;
    this.cabin = game.L.props.find((p) => p.open === 'cabin'); this.root = new Node(); game.scene.add(this.root);
    const c = this.cabin; this.root.setPos(c.x, c.y, c.z); this.root.setRot(0, c.rot || 0, 0); this.F = OPEN.cabin.floor;
  }
  welcome(m) { this.on = !!m; this.root.visible = this.on; if (m) this.set(m); }
  set(m) { this.own = new Set(m.own); this.put = m.put; if (this.built) this.sync(m.at); }
  on_home(m) {
    if (!this.on) return; this.set(m); if (!m.at) return;
    const g = this.g, it = HOME_ITEMS[m.put[m.at]], [x, y, z] = this.at(m.at);
    if (this.near(20)) { g.effects.sparkle(x, y + 0.7, z, [1, 0.85, 0.4], 22, 1); g.effects.puff(x, y + 0.2, z, 0.9, 10); g.audio.play(m.nw ? 'fanfare' : 'pop', { pos: [x, y, z], vol: 0.7 }); }
    if (m.nw && g.me && m.by !== g.me.id) g.ui.toast(m.name + ' got something new for the cabin: ' + it.name, 'good');
  }
  at(id) { const s = HOME_SPOTS.find((q) => q.id === id), c = this.cabin, a = c.rot || 0, C = Math.cos(a), S = Math.sin(a); return [c.x + s.x * C + s.z * S, c.y + (s.out ? 0 : this.F) + (s.y ? s.y - 1 : 0), c.z - s.x * S + s.z * C]; }
  local(m) { const c = this.cabin, a = c.rot || 0, dx = m.x - c.x, dz = m.z - c.z; return [dx * Math.cos(a) - dz * Math.sin(a), dx * Math.sin(a) + dz * Math.cos(a)]; }
  near(d) { const c = this.g.cam.pos; return c[1] < 900 && Math.hypot(c[0] - this.cabin.x, c[2] - this.cabin.z) < d; }
  // the spot you're standing at (or null for "anywhere in here"), undefined when you're not at the cabin at all
  spotFor(m) {
    if (!this.on || Math.abs(m.y - this.cabin.y - this.F) > 1.2) return undefined;
    const [x, z] = this.local(m), inside = Math.abs(x) < 5 && Math.abs(z) < 4; let best = null, bd = 9;
    for (const s of HOME_SPOTS) { if (!!s.out === inside) continue; const d = Math.hypot(s.x - x, (s.z) - z) - (s.r || (s.w || 0) / 2); if (d < (s.y ? 0.9 : 1.1) && d < bd) { bd = d; best = s; } }
    return best || (inside ? null : undefined);
  }
  geo(key, f) { return this.g.assets.cached('home:' + key, () => withQuality({ bevel: this.g.world_view.soft }, () => { const g = new GB(); f(g); return g.smoothNormals(55); })); }
  node(key, f, x, y, z, rot = 0, mat) { const n = new Node(this.geo(key, f), mat || this.mat); n.setPos(x, y, z); n.setRot(0, rot, 0); n.maxDist = mat ? 60 : 26; this.root.add(n); return n; }
  build() {
    this.built = true; this.mat = this.g.world_view.mats.inside.clone({ amb: 0.95, rim: 0.3, castShadow: false }); // (lamplight indoors: no sun shadows to draw)
    this.node('shelf', shelf, 4.86, this.F, -0.6, -Math.PI / 2); this.node('frame', frame, 0, this.F + 2.12, -3.2);
    this.mine = []; this.sync(); this.refresh();
  }
  sync(at) {
    for (const s of HOME_SPOTS) {
      const id = this.put[s.id], cur = this.nodes[s.id]; if (!FURNITURE[id] || (cur && cur.id === id)) continue;
      if (cur) { this.root.remove(cur.n); if (cur.spin) this.root.remove(cur.spin); }
      const y = s.out ? 0.02 : this.F + (s.y || 0), rot = s.rot || 0; let spinB = null;
      const n = this.node(id, (g) => { spinB = new GB(); FURNITURE[id](g, spinB); if (spinB.count || spinB.p.length) this.geo(id + ':spin', (q) => { FURNITURE[id](new GB(), q); }); }, s.x, y, s.z, rot, s.out ? this.g.world_view.mats.props : this.mat);
      const sg = this.g.assets.geo && this.g.assets.geo.has && this.g.assets.geo.has('home:' + id + ':spin'), spin = sg ? this.node(id + ':spin', () => {}, s.x, y, s.z, rot) : null;
      this.nodes[s.id] = { id, n, spin }; if (at === s.id) this.pop = { q: this.nodes[s.id], t: 0 };
    }
  }
  // your own things: called when you come near, and now and then while you're there
  refresh() {
    const d = this.g.profile.data, col = new Set(d.collected || []), F = this.F, sig = [...col].filter((c) => /^(delve|scrap)_/.test(c)).join() + (d.life.strikes ? 's' : '') + (d.pets || []).join() + d.pet + (this.g.ui.flakeCount ? this.g.ui.flakeCount() : '');
    if (sig === this.sig) return; this.sig = sig; for (const n of this.mine) this.root.remove(n); this.mine = [];
    for (let k = 1; k <= 5; k++) if (col.has('scrap_' + k)) this.mine.push(this.node('scrap' + k, (g) => scrap(g, k), 0, F + 2.12, -3.2));
    const won = [col.has('delve_workshop') && 'delve_workshop', col.has('delve_hollow') && 'delve_hollow', col.has('delve_lighthouse') && 'delve_lighthouse', d.life.strikes && 'strike', this.g.ui.flakeCount && this.g.ui.flakeCount() >= 10 && 'flakes'].filter(Boolean);
    won.forEach((id, i) => this.mine.push(this.node('trophy:' + id, TROPHIES[id], 4.66, F + (i < 3 ? 1.3 : 0.68), -0.6 + ((i % 3) - 1) * 0.42, -Math.PI / 2)));
    (d.pets || []).filter((p) => p !== d.pet).slice(0, PET_BEDS.length).forEach((id, i) => { const [x, z, r] = PET_BEDS[i], n = new Node(this.g.assets.cached('home:pet:' + id, () => buildPet(id).smoothNormals(70)), this.g.mats.flat); n.setPos(x, F + 0.02, z); n.setRot(0, r, 0); n.maxDist = 22; n.nap = i; this.root.add(n); this.mine.push(n); });
  }
  update(dt) {
    if (!this.on) return; const close = this.near(55); this.root.visible = close; if (!close) return;
    if (!this.built) this.build();
    this.t += dt; if ((this.rt = (this.rt || 0) - dt) <= 0) { this.rt = 1.5; this.refresh(); }
    for (const q of Object.values(this.nodes)) if (q.spin) q.spin.setRot(0, (HOME_ITEMS[q.id].spot === 'light' ? -0.5 : 0.9) * this.t, 0);
    for (const n of this.mine) if (n.nap !== undefined) n.setScale(1, 0.94 + Math.sin(this.t * 1.6 + n.nap) * 0.025, 1); // (breathing)
    if (this.put.light === 'light_disco' && this.near(14) && Math.random() < dt * 14) { const a = Math.random() * 6.28, r = 1 + Math.random() * 3.2, c = [[1, 0.6, 0.8], [0.6, 0.85, 1], [1, 0.9, 0.5]][Math.floor(Math.random() * 3)]; this.g.effects.glow.add(this.cabin.x + Math.cos(a) * r, this.cabin.y + this.F + 0.1 + Math.random() * 2.4, this.cabin.z + Math.sin(a) * r, -Math.sin(a) * 0.7, 0, Math.cos(a) * 0.7, 1.1, 0.1, c, { grav: 0, drag: 0.2 }); }
    if (this.pop) { const p = this.pop; p.t += dt; const k = Math.min(1, p.t / 0.45), s = k < 1 ? 1 + Math.sin(k * Math.PI * 2.2) * 0.22 * (1 - k) - (1 - k) * (1 - k) * 0.7 : 1; p.q.n.setScale(s); if (p.q.spin) p.q.spin.setScale(s); if (k >= 1) this.pop = null; }
  }
  dispose() { this.g.scene.remove(this.root); }
}
void Material;
