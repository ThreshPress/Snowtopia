// Sharing corners (v0.41). Builders make every triangle with three corners of its own; most of them are the same
// corner as a neighbour's. A graphics chip works each corner out once if it's told they're shared, so shapes go to it
// as a list of different corners and an index. The shadow only cares where a corner is, not which way it faces or what
// colour it is, so it gets an index of its own that shares far more (about five times fewer corners).
// Plain number work, no WebGL in here: tests/weld.test.js runs it in Node.

const MUL = 0x9e3779b1;
let table = new Int32Array(1 << 12), stamp = 1, marks = new Int32Array(1 << 12);
function room(n) { let c = table.length; while (c < n * 2) c *= 2; if (c !== table.length) { table = new Int32Array(c); marks = new Int32Array(c); stamp = 1; } else if (++stamp > 2e9) { marks.fill(0); stamp = 1; } return table.length - 1; }

// packed: GB.pack()'s 20-byte corners (position f32x3, normal i8x4, colour u8x4).
// -> { buf, n, idx, pos }: n different corners, the triangles over them, and the triangles over places only
export function weld(buf, count) {
  const src = new Uint32Array(buf, 0, count * 5), out = new Uint32Array(count * 5), all = new Uint32Array(count); let n = 0, mask = room(count);
  for (let i = 0, o = 0; i < count; i++, o += 5) {
    const a = src[o], b = src[o + 1], c = src[o + 2], d = src[o + 3], e = src[o + 4];
    let h = Math.imul(a ^ Math.imul(b, 0x85ebca6b) ^ Math.imul(c, 0xc2b2ae35) ^ Math.imul(d, 0x27d4eb2f) ^ Math.imul(e, 0x165667b1), MUL); h ^= h >>> 15; h &= mask;
    for (;;) {
      if (marks[h] !== stamp) { marks[h] = stamp; table[h] = n; const q = n * 5; out[q] = a; out[q + 1] = b; out[q + 2] = c; out[q + 3] = d; out[q + 4] = e; all[i] = n++; break; }
      const v = table[h], q = v * 5; if (out[q] === a && out[q + 1] === b && out[q + 2] === c && out[q + 3] === d && out[q + 4] === e) { all[i] = v; break; }
      h = (h + 1) & mask;
    }
  }
  // the same again, by place alone: every corner points at the first one there
  const first = new Uint32Array(n); mask = room(n);
  for (let i = 0, o = 0; i < n; i++, o += 5) {
    const a = out[o], b = out[o + 1], c = out[o + 2]; let h = Math.imul(a ^ Math.imul(b, 0x85ebca6b) ^ Math.imul(c, 0xc2b2ae35), MUL); h ^= h >>> 15; h &= mask;
    for (;;) {
      if (marks[h] !== stamp) { marks[h] = stamp; table[h] = i; first[i] = i; break; }
      const v = table[h], q = v * 5; if (out[q] === a && out[q + 1] === b && out[q + 2] === c) { first[i] = v; break; }
      h = (h + 1) & mask;
    }
  }
  const Ix = n < 65535 ? Uint16Array : Uint32Array, idx = new Ix(count), pos = new Ix(count); let k = 0;
  for (let i = 0; i < count; i++) idx[i] = all[i];
  for (let i = 0; i + 2 < count; i += 3) { const a = first[all[i]], b = first[all[i + 1]], c = first[all[i + 2]]; if (a === b || b === c || a === c) continue; pos[k++] = a; pos[k++] = b; pos[k++] = c; }
  return { buf: out.buffer.byteLength === n * 20 ? out.buffer : out.slice(0, n * 5).buffer, n, idx, pos: k === count ? pos : pos.slice(0, k) };
}

// For seeing from far off: leaves out whole little pieces (buttons, bulbs, icicles, nails) smaller than `min` metres.
// Whole pieces only, never part of one, so nothing gets a hole in it. Works on a GeometryBuilder.
export function dropSmall(g, min, from = 0) {
  const P = g.p, n = P.length / 3, m = n - from; if (m <= 0) return g;
  const id = new Int32Array(m), par = new Int32Array(m), at = new Int32Array(m * 3), mask = room(m); let u = 0;
  const find = (a) => { while (par[a] !== a) a = par[a] = par[par[a]]; return a; };
  for (let i = 0; i < m; i++) {
    const o = (from + i) * 3, x = Math.round(P[o] * 500), y = Math.round(P[o + 1] * 500), z = Math.round(P[o + 2] * 500);
    let h = Math.imul(Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791), MUL); h = (h ^ (h >>> 15)) & mask;
    for (;;) {
      if (marks[h] !== stamp) { marks[h] = stamp; table[h] = u; const q = u * 3; at[q] = x; at[q + 1] = y; at[q + 2] = z; par[u] = u; id[i] = u++; break; }
      const v = table[h], q = v * 3; if (at[q] === x && at[q + 1] === y && at[q + 2] === z) { id[i] = v; break; }
      h = (h + 1) & mask;
    }
  }
  for (let i = 0; i + 2 < id.length; i += 3) { const a = find(id[i]); par[find(id[i + 1])] = a; par[find(id[i + 2])] = a; }
  const box = new Float64Array(u * 6); for (let i = 0; i < u; i++) { box[i * 6] = box[i * 6 + 1] = box[i * 6 + 2] = 1e9; box[i * 6 + 3] = box[i * 6 + 4] = box[i * 6 + 5] = -1e9; }
  for (let i = from; i < n; i++) { const b = find(id[i - from]) * 6; for (let k = 0; k < 3; k++) { const v = P[i * 3 + k]; if (v < box[b + k]) box[b + k] = v; if (v > box[b + 3 + k]) box[b + 3 + k] = v; } }
  let w = from; const N = g.n, C = g.c, I = g.pids;
  for (let i = from; i + 2 < n; i += 3) {
    const b = find(id[i - from]) * 6; if (Math.max(box[b + 3] - box[b], box[b + 4] - box[b + 1], box[b + 5] - box[b + 2]) < min) continue;
    if (w !== i) for (let j = 0; j < 3; j++) { const s = i + j, d = w + j; for (let k = 0; k < 3; k++) { P[d * 3 + k] = P[s * 3 + k]; N[d * 3 + k] = N[s * 3 + k]; } for (let k = 0; k < 4; k++) C[d * 4 + k] = C[s * 4 + k]; I[d] = I[s]; }
    w += 3;
  }
  P.length = w * 3; N.length = w * 3; C.length = w * 4; I.length = w;
  return g;
}
