// Nothing hangs in the air (v0.33): every piece of every model touches the rest of it, and everything in the world
// touches the ground it stands on. tools/loose.mjs does the looking; run a failing builder through it to see where.
import * as Palace from '../client/js/assets/procedural/palace.js';
import { DELVES } from '../shared/world/delves.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loose, pieces } from '../tools/loose.mjs';
import { GB, withQuality } from '../client/js/engine/geometry.js';
import { BUILDERS } from '../client/js/assets/procedural/props.js';
import { settle } from '../client/js/assets/procedural/settle.js';
import { buildLauncher, buildHat, buildPresent, buildChest, buildPet } from '../client/js/assets/procedural/items.js';
import { FURNITURE, TROPHIES, shelf, frame } from '../client/js/assets/procedural/furniture.js';
import { mooseBody, mooseHead } from '../client/js/assets/procedural/moose.js';
import { sled } from '../client/js/assets/procedural/sled.js';
import { LAUNCHERS, COSMETICS } from '../shared/content/items.js';
import { PETS } from '../shared/content/characters.js';
import { getLayout } from '../shared/world/layout.js';
import { getTerrain } from '../shared/world/terrain.js';
import { TOP_Y, onTopland } from '../shared/world/aurora.js';

const L = getLayout(), T = getTerrain(), GAP = 0.02; // (closer than two centimetres reads as touching)
const say = (name, F) => F.map((f) => `${name}: ${f.col} at ${f.at}, ${f.gap} m from the rest`);
// hung on a wall or standing on another prop, so the ground isn't what holds them up
const HELD = new Set(['zipEnd', 'cave:hollow', 'rinkLines']); // (and what's painted on the ice)
const up = (p) => (p.y > TOP_Y - 0.5 && onTopland(p.x, p.z) ? () => TOP_Y : null); // (what stands above Aurora Falls stands on the cliff's top, not on the ground in the caves underneath)

function inWorld(p, bevel) {
  const Ls = { main: new GB(), ice: new GB(), cave: new GB(), inside: new GB() };
  for (const g of Object.values(Ls)) g.pushT(p.x, p.y, p.z, p.rot || 0);
  withQuality({ bevel }, () => BUILDERS[p.type](Ls, p));
  for (const g of Object.values(Ls)) g.pop();
  settle(Ls.main, 0, p, T); settle(Ls.ice, 0, p, T);
  for (const k of ['ice', 'cave', 'inside']) for (const f of ['p', 'n', 'c']) for (const v of Ls[k][f]) Ls.main[f].push(v);
  return Ls.main;
}
const kinds = () => { // one of each kind of prop (by its settings, not its place)
  const seen = new Set(); return L.props.filter((p) => { if (!BUILDERS[p.type] || HELD.has(p.type) || HELD.has(p.type + ':' + p.id)) return false; const { x, y, z, rot, id, name, ...rest } = p, k = p.type + JSON.stringify(Object.fromEntries(Object.entries(rest).map(([a, v]) => [a, typeof v === 'number' ? Math.round(v * 2) / 2 : v]))); if (seen.has(k)) return false; seen.add(k); return true; });
};

test('nothing in the world has a piece hanging in the air (full and plain looks)', () => {
  const bad = []; let n = 0;
  for (const bevel of [1, 0]) for (const p of kinds()) { n++; bad.push(...say(`${p.type} ${p.id || ''}${bevel ? '' : ' (low)'}`, loose(inWorld(p, bevel), { ground: up(p) || ((x, z) => T.bareAt(x, z)), lift: 0.03, eps: GAP }))); }
  assert.ok(n > 150, 'checked ' + n); assert.deepEqual(bad, []);
});

test('feet reach the ground: posts, trunks, footings and logs on every slope', () => {
  // what stands on the lake's ice, spans a gap or belongs to a wall has no foot to find; the pine's branches may brush a hillside
  const skip = new Set(['pine', 'waterfall', 'plateau', 'logCabin', 'balustrade', 'lakeLantern', 'caveMouth', 'rock', 'cave', 'plinth', 'mesa', 'crystal', 'treehouse', 'hbPlank', 'hbBridge', 'hbMouth', 'hbRock']), bad = [];
  for (const p of L.props) {
    if (!BUILDERS[p.type] || skip.has(p.type)) continue;
    for (const q of pieces(inWorld(p, 0))) { let lo = 9, hi = -9; for (let i = 0; i < q.tris.length; i += 3) { if (q.tris[i + 1] > q.min[1] + 0.05) continue; const h = q.tris[i + 1] - (up(p) ? TOP_Y : T.bareAt(q.tris[i], q.tris[i + 2])); lo = Math.min(lo, h); hi = Math.max(hi, h); } if (lo < 0.02 && hi > 0.12) bad.push(`${p.type} ${p.id || ''} at ${p.x.toFixed(0)},${p.z.toFixed(0)}: ${hi.toFixed(2)} m of air under it`); }
  }
  assert.deepEqual(bad, []);
});

test('hats, launchers, chests, pets, furniture, the sled and Maple hold together', () => {
  const into = (f) => { const g = new GB(); f(g); return g; }, bad = [], check = (name, f, o = {}) => { let g; withQuality({ bevel: 1 }, () => { g = f(); }); if (g && g.g) g = g.g; if (g && g.gb) g = g.gb; if (!g || !g.p) return; assert.ok(g.p.length > 0, name + ' is empty'); bad.push(...say(name, loose(g, { eps: GAP, ...o }))); };
  for (const id of Object.keys(LAUNCHERS)) check(id, () => buildLauncher(id));
  for (const id of Object.keys(COSMETICS)) if (id.startsWith('hat_') && id !== 'hat_default') check(id, () => into((g) => buildHat(g, id)));
  for (const t of [0, 1, 2]) { check('present ' + t, () => into((g) => buildPresent(g, t))); check('chest ' + t, () => buildChest(t)); }
  for (const id of Object.keys(PETS)) check('pet ' + id, () => buildPet(id));
  const floor = { ground: () => 0 }; // (corner_globe's snowflakes float in their globe; lights hang from the ceiling)
  for (const [k, f] of Object.entries(FURNITURE)) if (k !== 'corner_globe' && !k.startsWith('light_')) check(k, () => into((g) => f(g, g)), floor);
  for (const [k, f] of Object.entries(TROPHIES)) if (typeof f === 'function') check('trophy ' + k, () => into(f));
  check('shelf', () => into(shelf)); check('frame', () => into(frame)); check('sled', () => into(sled)); check('Maple', () => mooseBody()); check("Maple's head", () => mooseHead());
  assert.deepEqual(bad, []);
});

test('the checker itself: it finds a gap, and lets things touch', () => {
  const g = new GB(); g.box(0, 0, 0, 1, 1, 1, '#fff'); g.box(0, 1, 0, 0.5, 0.5, 0.5, '#f00'); assert.equal(loose(g).length, 0);
  g.box(0, 1.55, 0, 0.2, 0.2, 0.2, '#0f0'); const F = loose(g); assert.equal(F.length, 1); assert.ok(Math.abs(F[0].gap - 0.05) < 0.01, 'gap ' + F[0].gap);
});

test('the Frost Palace joins up: rooms, chandeliers, buntings, the palace outside, and every part that moves', () => {
  const D = DELVES.palace;
  for (const bevel of [1, 0]) withQuality({ bevel }, () => {
    const L = Palace.buildPalaceRooms(D), g = new GB(); g.merge(L.walls); g.merge(L.face); g.merge(L.sky); for (const r of Object.values(L.rooms)) { g.merge(r.main); g.merge(r.glow); }
    assert.deepEqual(loose(g, { ground: () => -4.6, eps: 0.03 }).map((f) => `${f.at.map((v) => v.toFixed(1))} gap ${f.gap.toFixed(2)} (${f.col})`), [], 'rooms' + (bevel ? '' : ' (low)'));
    for (const [n, f] of Object.entries({ door: () => Palace.buildDoor(1), mirror: Palace.buildMirror, prism: Palace.buildPrism, box: Palace.buildMusicBox, crank: Palace.buildCrank, twirler: Palace.buildTwirler, heap: Palace.buildHeap, base: Palace.buildBase, fist: () => Palace.buildFist(1), cuff: Palace.buildCuff, dancers: () => Palace.buildDancers(0), swan: Palace.swanBird })) assert.equal(loose(f(), { eps: 0.03 }).length, 0, n);
  });
});
