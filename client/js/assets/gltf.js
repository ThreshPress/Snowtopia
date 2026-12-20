// Minimal GLB (binary glTF 2.0) reader for static meshes and rigid-part characters.
// Supports: node hierarchy with TRS/matrix, triangle primitives, POSITION, NORMAL, COLOR_0,
// indices, and material baseColorFactor. Textures/skins/animations are not used yet
// (see docs/ASSET_GUIDE.md for the roadmap); meshes are converted into GeometryBuilders.
import { GB } from '../engine/geometry.js';
import { m4 } from '../engine/math3d.js';

const COMP = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const SIZE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
const NORM = { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 };

export function parseGLB(buffer) {
  const dv = new DataView(buffer);
  if (dv.getUint32(0, true) !== 0x46546c67) throw new Error('Not a GLB file');
  let off = 12, json = null, bin = null;
  while (off < buffer.byteLength) {
    const len = dv.getUint32(off, true), type = dv.getUint32(off + 4, true);
    const data = buffer.slice(off + 8, off + 8 + len);
    if (type === 0x4e4f534a) json = JSON.parse(new TextDecoder().decode(data));
    else if (type === 0x004e4942) bin = data;
    off += 8 + len;
  }
  if (!json) throw new Error('GLB has no JSON chunk');
  return { json, bin };
}

function accessor(g, idx) {
  const a = g.json.accessors[idx], bv = g.json.bufferViews[a.bufferView];
  const T = COMP[a.componentType], n = SIZE[a.type];
  const stride = bv.byteStride || n * T.BYTES_PER_ELEMENT;
  const base = (bv.byteOffset || 0) + (a.byteOffset || 0);
  const out = new Float32Array(a.count * n);
  const dv = new DataView(g.bin);
  const read = { 5120: 'getInt8', 5121: 'getUint8', 5122: 'getInt16', 5123: 'getUint16', 5125: 'getUint32', 5126: 'getFloat32' }[a.componentType];
  for (let i = 0; i < a.count; i++) for (let k = 0; k < n; k++) {
    let v = dv[read](base + i * stride + k * T.BYTES_PER_ELEMENT, true);
    if (a.normalized && NORM[a.componentType]) v /= NORM[a.componentType];
    out[i * n + k] = v;
  }
  return { data: out, n, count: a.count };
}

function nodeMatrix(node) {
  if (node.matrix) return Float32Array.from(node.matrix);
  const [tx, ty, tz] = node.translation || [0, 0, 0], [x, y, z, w] = node.rotation || [0, 0, 0, 1], [sx, sy, sz] = node.scale || [1, 1, 1];
  const o = new Float32Array(16);
  o[0] = (1 - 2 * (y * y + z * z)) * sx; o[1] = 2 * (x * y + z * w) * sx; o[2] = 2 * (x * z - y * w) * sx;
  o[4] = 2 * (x * y - z * w) * sy; o[5] = (1 - 2 * (x * x + z * z)) * sy; o[6] = 2 * (y * z + x * w) * sy;
  o[8] = 2 * (x * z + y * w) * sz; o[9] = 2 * (y * z - x * w) * sz; o[10] = (1 - 2 * (x * x + y * y)) * sz;
  o[12] = tx; o[13] = ty; o[14] = tz; o[15] = 1;
  return o;
}

function meshInto(g, meshIdx, gb, matrix) {
  const mesh = g.json.meshes[meshIdx];
  gb.push(matrix);
  for (const prim of mesh.primitives) {
    if (prim.mode !== undefined && prim.mode !== 4) continue;
    const pos = accessor(g, prim.attributes.POSITION);
    const nrm = prim.attributes.NORMAL !== undefined ? accessor(g, prim.attributes.NORMAL) : null;
    const col = prim.attributes.COLOR_0 !== undefined ? accessor(g, prim.attributes.COLOR_0) : null;
    const mat = prim.material !== undefined ? g.json.materials[prim.material] : null;
    const bc = (mat && mat.pbrMetallicRoughness && mat.pbrMetallicRoughness.baseColorFactor) || [1, 1, 1, 1];
    const em = mat && mat.emissiveFactor && Math.max(...mat.emissiveFactor) > 0.3 ? 0.75 : 0;
    const idx = prim.indices !== undefined ? accessor(g, prim.indices).data : null;
    const cnt = idx ? idx.length : pos.count;
    const P = (i) => [pos.data[i * 3], pos.data[i * 3 + 1], pos.data[i * 3 + 2]];
    const N = (i) => (nrm ? [nrm.data[i * 3], nrm.data[i * 3 + 1], nrm.data[i * 3 + 2]] : null);
    const Cc = (i) => (col ? [col.data[i * col.n] * bc[0], col.data[i * col.n + 1] * bc[1], col.data[i * col.n + 2] * bc[2]] : [bc[0], bc[1], bc[2]]);
    for (let k = 0; k + 2 < cnt; k += 3) {
      const a = idx ? idx[k] : k, b = idx ? idx[k + 1] : k + 1, c = idx ? idx[k + 2] : k + 2;
      const ca = Cc(a), cb = Cc(b), cc = Cc(c);
      gb.tri(P(a), P(b), P(c), [(ca[0] + cb[0] + cc[0]) / 3, (ca[1] + cb[1] + cc[1]) / 3, (ca[2] + cb[2] + cc[2]) / 3], em, N(a), N(b), N(c));
    }
  }
  gb.pop();
}

// Flatten a whole scene into one builder (props, launchers).
export function glbToBuilder(g, transform) {
  const gb = new GB();
  if (transform) gb.push(transform);
  const scene = g.json.scenes[g.json.scene || 0];
  const walk = (ni, parent) => {
    const node = g.json.nodes[ni], M = m4.mul(m4.create(), parent, nodeMatrix(node));
    if (node.mesh !== undefined) meshInto(g, node.mesh, gb, M);
    for (const c of node.children || []) walk(c, M);
  };
  for (const ni of scene.nodes) walk(ni, m4.create());
  if (transform) gb.pop();
  return gb;
}

// Character: map named nodes to rig parts. Each part's geometry is in that node's local space,
// and its pivot is the node's position relative to its rig parent.
export function glbToRig(g, map, transform) {
  const byName = new Map(g.json.nodes.map((n, i) => [n.name, i]));
  const parts = {}, pivots = {};
  const worldOf = (ni) => {
    const chain = [];
    let cur = ni;
    const parentOf = (i) => g.json.nodes.findIndex((n) => (n.children || []).includes(i));
    while (cur >= 0) { chain.unshift(cur); cur = parentOf(cur); }
    let M = transform ? m4.copy(m4.create(), transform) : m4.create();
    for (const c of chain) M = m4.mul(m4.create(), M, nodeMatrix(g.json.nodes[c]));
    return M;
  };
  for (const [part, nodeName] of Object.entries(map)) {
    const ni = byName.get(nodeName);
    const gb = new GB();
    if (ni !== undefined) {
      const W = worldOf(ni), inv = m4.invert(m4.create(), W);
      const walk = (i, M) => { const n = g.json.nodes[i]; if (n.mesh !== undefined) meshInto(g, n.mesh, gb, M); for (const c of n.children || []) { if (Object.values(map).includes(g.json.nodes[c].name)) continue; walk(c, m4.mul(m4.create(), M, nodeMatrix(g.json.nodes[c]))); } };
      walk(ni, m4.create());
      pivots[part] = [W[12], W[13], W[14]];
      void inv;
    }
    parts[part] = gb;
  }
  // convert absolute pivots to rig-relative
  const rel = (child, parent) => pivots[child] && pivots[parent] ? pivots[child].map((v, i) => v - pivots[parent][i]) : pivots[child] || [0, 0, 0];
  return {
    parts, pivots: {
      legL: pivots.legL || [-0.12, 0.6, 0], legR: pivots.legR || [0.12, 0.6, 0], body: pivots.body || [0, 0.6, 0],
      head: rel('head', 'body'), armL: rel('armL', 'body'), armR: rel('armR', 'body'),
    },
  };
}
