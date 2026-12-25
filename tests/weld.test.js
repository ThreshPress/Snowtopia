// Sharing corners and the lighter far-off scenery (v0.41): client/js/engine/weld.js, the scene's "has it moved?" check
// (engine/scene.js) and the far builds (WorldView.putProp, GQ.far).
import test from 'node:test';
import assert from 'node:assert/strict';
import { weld, dropSmall } from '../client/js/engine/weld.js';
import { GB, withQuality } from '../client/js/engine/geometry.js';
import { Node } from '../client/js/engine/scene.js';
import { BUILDERS } from '../client/js/assets/procedural/props.js';
import { getLayout } from '../shared/world/layout.js';

const both = (g) => ({ main: g, ice: g, cave: g, inside: g });

test('sharing corners changes nothing about the shape', () => {
  const g = new GB(); g.sphere(0, 1, 0, 1, '#ffffff', { detail: 2 }); g.box(2, 0, 0, 1, 1, 1, '#cc3344'); g.smoothNormals(60);
  const p = g.pack(), w = weld(p.buf, p.count), A = new Uint32Array(p.buf), B = new Uint32Array(w.buf);
  assert.ok(w.n < p.count * 0.6, w.n + ' corners from ' + p.count);
  for (let i = 0; i < p.count; i++) for (let k = 0; k < 5; k++) assert.equal(B[w.idx[i] * 5 + k], A[i * 5 + k]);
  // the shadow's own list: the same places in the same order
  const F = new Float32Array(w.buf); assert.equal(w.pos.length, p.count); assert.ok(new Set(w.pos).size < w.n, 'shares more still');
  for (let i = 0; i < p.count; i++) for (let k = 0; k < 3; k++) assert.equal(F[w.pos[i] * 5 + k], new Float32Array(p.buf)[i * 5 + k]);
  assert.ok(w.idx instanceof Uint16Array); assert.equal(w.buf.byteLength, w.n * 20);
});

test('more than 65535 corners get wide numbers', () => {
  const n = 66000 * 3, buf = new ArrayBuffer(n * 20), f = new Float32Array(buf); for (let i = 0; i < n; i++) f[i * 5] = i;
  const w = weld(buf, n); assert.ok(w.idx instanceof Uint32Array); assert.equal(w.n, n); assert.equal(w.idx[n - 1], n - 1);
});

test('leaving out little things takes whole pieces, and only little ones', () => {
  const g = new GB(); g.box(0, 0, 0, 2, 2, 2, '#aa8855'); const big = g.count; g.box(3, 0, 0, 0.1, 0.1, 0.1, '#ff0000'); g.box(5, 0, 0, 1, 1, 1, '#00ff00');
  dropSmall(g, 0.2); assert.equal(g.count, big * 2); assert.equal(g.c.length, g.count * 4); assert.equal(g.pids.length, g.count);
  for (let i = 0; i < g.p.length; i += 3) assert.ok(g.p[i] < 2 || g.p[i] > 4, 'the small one is gone');
  // (from: what was there before is left alone)
  const h = new GB(); h.box(0, 0, 0, 0.1, 0.1, 0.1, '#ff0000'); const s = h.count; h.box(1, 0, 0, 0.1, 0.1, 0.1, '#ff0000'); dropSmall(h, 0.2, s); assert.equal(h.count, s);
});

test('the far-off village: every kind of thing is still there, about the same size, for well under two thirds of the triangles', () => {
  const seen = new Set(); let near = 0, far = 0;
  for (const p of getLayout().props) {
    const b = BUILDERS[p.type]; if (!b || p.type === 'barrier' || p.type === 'giantTree') continue; const n = new GB(), f = new GB();
    withQuality({ bevel: 1 }, () => b(both(n), p)); withQuality({ bevel: 0, seg: 0.65, far: 1 }, () => b(both(f), p)); dropSmall(f, 0.2); near += n.count; far += f.count;
    if (seen.has(p.type)) continue; seen.add(p.type); const N = n.pack().bounds, F = f.count ? f.pack().bounds : null; if (N.r < 0.35) continue;
    assert.ok(F, p.type + ' is gone from far off'); assert.ok(Math.abs(F.r - N.r) < 0.25 + N.r * 0.22, `${p.type}: ${N.r.toFixed(2)} m across near, ${F.r.toFixed(2)} far`);
  }
  assert.ok(far < near * 0.6, Math.round((far / near) * 100) + '% of the triangles');
});

test('a thing that stays put is worked out once; moving it, or what it hangs from, is noticed', () => {
  const root = new Node(), arm = new Node(), hand = new Node(); root.add(arm); arm.add(hand); hand.setPos(0, 1, 0);
  root.updateWorld(null, false, 1); const n = hand.wv; root.updateWorld(null, false, 2); root.updateWorld(null, false, 3); assert.equal(hand.wv, n); assert.equal(hand.moved, -99);
  arm.pos[0] = 5; root.updateWorld(null, false, 4); assert.equal(hand.world[12], 5); assert.equal(hand.moved, 4); assert.equal(root.moved, -99);
  arm.rot[2] = 0.5; root.updateWorld(null, false, 5); assert.equal(hand.moved, 5);
  // hidden: not worked out, but right again the moment it's shown (even when nothing about it changed)
  hand.visible = false; arm.pos[0] = 9; root.updateWorld(null, false, 6); assert.equal(hand.moved, 5); hand.visible = true; arm.rot[2] = 0; root.updateWorld(null, false, 7); assert.equal(hand.world[12], 9);
  hand.visible = false; arm.pos[0] = 11; root.updateWorld(null, false, 8); hand.visible = true; root.updateWorld(null, false, 9); assert.equal(hand.world[12], 11);
});
