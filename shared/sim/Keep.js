// What a family's world remembers (v0.28): everything built in it, and the cabin. The server has no database, so
// the family's own devices hold the memory. The Room hands everyone in the world a small copy whenever it changes;
// each device keeps the latest (client/js/keep.js). When a world opens empty (the server slept, or you're playing
// on this device only), whoever arrives with a newer copy than the Room has is asked for it. The Room checks every
// piece against the ordinary building rules before it goes back, so a copy can't put in anything you couldn't build.
//   in:  hello.kr (the number of your copy), {t:'keep', i, n, d} (its parts), {t:'home', i: item} (furnish)
//   out: {t:'keepq'} (send me yours), {t:'keep', w} (the latest copy), {t:'home', ...} (the cabin changed)
// A copy is one line with no quotes in it: number|owned items|items in place|pieces (kind,x,y,z,quarter turns)
import { BUILD_PIECES, BUILD_ORDER } from '../content/items.js';
import { checkPlace, snapRot, onGrid } from './build.js';
import { SMART, checkSmart } from './smart.js';
import { HOME_SPOTS, HOME_ITEMS, homeDefault } from '../content/home.js';
import { toWorld } from '../world/interiors.js';

export const KEEP = { max: 120, perPerson: 48, part: 3000, parts: 4, delay: 1.2 };
const r2 = (v) => Math.round(v * 100) / 100;

export class Keep {
  constructor(room) {
    this.room = room; this.on = room.mode.id === 'freeRoam'; this.rev = 0; this.touched = false; this.t = 0;
    this.own = new Set(); this.put = homeDefault(); this.cabin = room.L.props.find((p) => p.open === 'cabin');
  }
  pub() { return this.on ? { own: [...this.own], put: { ...this.put } } : null; }
  builds() { return [...this.room.ents.values()].filter((e) => e.kind === 'build'); }
  text() {
    const D = homeDefault(), q = Math.PI / 2;
    return [this.rev, [...this.own].join(), Object.entries(this.put).filter(([s, i]) => D[s] !== i).map(([, i]) => i).join(),
      this.builds().slice(-KEEP.max).map((e) => [BUILD_ORDER.indexOf(e.piece), r2(e.x), r2(e.y), r2(e.z), ...(SMART[e.piece] ? [Math.round(e.r * 100), e.a | 0, e.b | 0] : Math.abs(e.r / q - Math.round(e.r / q)) < 0.01 ? [Math.round(e.r / q) & 3] : [0, Math.round(e.r * 1000)])].join()).join(';')].join('|');
  }
  // something changed: everyone's copy is brought up to date a moment later
  touch() { if (!this.on || this.loading) return; this.touched = true; if (this.t <= 0) this.t = KEEP.delay; }
  tick(dt) { if (this.t > 0 && (this.t -= dt) <= 0) { this.rev++; this.room.broadcast({ t: 'keep', w: this.text() }); } }
  join(p, hello) {
    if (!this.on || p.bot) return;
    const kr = Number.isInteger(hello.kr) && hello.kr > 0 && hello.kr < 1e9 ? hello.kr : 0;
    if (kr > this.rev) { p.keepIn = []; this.room.send(p.id, { t: 'keepq' }); }
    else if (this.rev > 0) this.room.send(p.id, { t: 'keep', w: this.text() });
  }
  onKeep(p, m) {
    if (!this.on || !p.keepIn || typeof m.d !== 'string' || m.d.length > KEEP.part + 10 || !(m.n >= 1 && m.n <= KEEP.parts) || m.i !== p.keepIn.length) return;
    p.keepIn.push(m.d);
    if (p.keepIn.length === m.n) { const w = p.keepIn.join(''); p.keepIn = null; this.load(w); }
  }
  // put a copy back. If people have already been building here since the world opened, it's added around what they
  // did (never over it); otherwise it simply becomes the world.
  load(w) {
    const R = this.room, [rev, own = '', put = '', pieces = ''] = String(w).split('|');
    if (!(+rev > this.rev && +rev < 1e9)) return false;
    this.loading = true;
    for (const id of own.split(',')) if (HOME_ITEMS[id]) this.own.add(id);
    for (const id of put.split(',')) { const it = HOME_ITEMS[id]; if (it && (!it.price || this.own.has(id)) && !(this.touched && this.put[it.spot] !== homeDefault()[it.spot])) this.put[it.spot] = id; }
    if (!this.touched) for (const e of this.builds()) R.removeEnt(e.id, 'quiet');
    let todo = pieces.split(';').slice(0, KEEP.max).map((s) => { const [k, x, y, z, q, a, b] = s.split(',').map(Number), kind = BUILD_ORDER[k]; return SMART[kind] ? { k: kind, x, y, z, r: r2((q || 0) / 100), a: a | 0, b: b | 0 } : { k: kind, x, y, z, r: a ? a / 1000 : snapRot(q * Math.PI / 2) }; })
      .filter((b) => BUILD_PIECES[b.k] && [b.x, b.y, b.z].every(Number.isFinite) && Math.abs(b.x) < 150 && Math.abs(b.z) < 150 && b.y > -30 && b.y < 100)
      .filter((b) => { if (SMART[b.k]) return true; return Number.isFinite(b.r) && Math.abs(b.r) < 7; }).sort((a, b) => a.y - b.y);
    const ctx = { players: [...R.players.values()].filter((q) => q.connected && !q.imp).map((q) => q.m) };
    // (lowest first, and again for bridges that hang on a neighbour that goes in later)
    for (let pass = 0; pass < 5 && todo.length; pass++) {
      const left = [];
      for (const b of todo) {
        const c = this.builds().length < KEEP.max ? (SMART[b.k] ? checkSmart(R.world, b.k, b, { ...ctx, L: R.L }) : onGrid(R.world, b.k, b.x, b.z, b.r) ? checkPlace(R.world, b.k, b.x, b.y, b.z, b.r, ctx) : { ok: false }) : { ok: false }; // (off the grid only next to what it lines up with)
        if (c.ok) R.addEnt({ kind: 'build', piece: b.k, x: b.x, y: b.y, z: b.z, r: b.r, a: b.a | 0, b: b.b | 0, owner: '', hp: BUILD_PIECES[b.k].hp, ttl: 0, ground: !!c.ground }); else left.push(b);
      }
      if (left.length === todo.length) break; todo = left;
    }
    this.rev = +rev; this.loading = false;
    R.broadcast({ t: 'home', ...this.pub() });
    if (this.touched) this.touch(); else R.broadcast({ t: 'keep', w: this.text() });
    return true;
  }
  // choosing something for the cabin: free if the family has it, otherwise bought with your coins, for everyone
  furnish(p, id) {
    const it = HOME_ITEMS[id], R = this.room; if (!this.on || !it || !this.cabin || p.frozen) return;
    if (Math.hypot(p.m.x - this.cabin.x, p.m.z - this.cabin.z) > 11 || p.m.y > 900) return;
    const has = !it.price || this.own.has(id);
    if (!has && p.coins < it.price) { R.send(p.id, { t: 'toast', text: 'You need ' + (it.price - p.coins) + ' more coins for that' }); return; }
    if (has && this.put[it.spot] === id) return;
    if (!has) { this.own.add(id); R.reward(p, { coins: -it.price, xp: 25 }, 'New for the cabin: ' + it.name); }
    this.put[it.spot] = id; this.touch();
    R.broadcast({ t: 'home', ...this.pub(), at: it.spot, by: p.id, name: p.name, nw: has ? 0 : 1 });
    R.questEvent(p, 'home', { item: id });
  }
}
// a spot of the cabin in the world: [x, z, yaw]
export function spotAt(cabin, s) { const [x, z] = toWorld(cabin, s.x, s.z); return [x, z, (cabin.rot || 0) + (s.rot || 0)]; }
void HOME_SPOTS;
