// Building rules, shared by the client (live preview) and the server (decides).
// Pieces snap to a 1.2 m grid and turn in quarter turns. A piece either rests on something
// (snow, the castle, another piece) or attaches to the side of another piece, so you can stack
// blocks, bridge across with floors and climb with ramps. When a piece breaks, anything that
// was only held up by it crumbles too.
import { BUILD_PIECES } from '../content/items.js';
import { box, ramp, circle, topAt, toLocal } from '../world/colliders.js';
import { SMART, smartCollider, smartShape } from './smart.js';

export const CELL = 1.2;
export const BUILD_REACH = 7.5;     // how far from you a piece can go
export const BUILD_MAX_UP = 9;      // how high above the snow you can build
const QT = Math.PI / 2;

export const snapRot = (r) => { const q = ((Math.round(r / QT) % 4) + 4) % 4; return q * QT; };
export function snapXZ(k, x, z, r) {
  const [fw, fd] = (BUILD_PIECES[k] && BUILD_PIECES[k].cells) || [1, 1], q = Math.round(r / QT) & 1;
  const ex = q ? fd : fw, ez = q ? fw : fd;
  const sn = (v, n) => (n % 2 ? (Math.floor(v / CELL) + 0.5) * CELL : Math.round(v / CELL) * CELL);
  return [sn(x, ex), sn(z, ez)];
}

// The collider for a piece (identical on server and client). Pieces resting on the snow reach a
// little below it (`sink`) so there's never a gap on bumpy ground.
export function pieceCollider(k, x, y, z, r, extra = {}, a = 0, b = 0) {
  if (SMART[k]) { const { sink, ...info } = extra; void sink; return smartCollider(k, x, y, z, r, a, b, info); }
  const B = BUILD_PIECES[k], y0 = k === 'floor' ? y : y - (extra.sink ? 0.4 : 0);
  const info = { ...extra, bY: y, bTop: y + B.h, piece: k };
  if (k === 'ramp') return ramp(x, z, B.w, B.d, y0, y, y + B.h, r, info);
  if (k === 'snowman') return circle(x, z, 0.5, y0, y + B.h, info);
  return box(x, z, B.w, B.d, y0, y + B.h, r, info);
}

// ---- 2D footprint tests ----
const rectOf = (x, z, hw, hd, r) => ({ x, z, hw, hd, r });
function proj(R, ax, az) {
  const c = Math.cos(R.r), s = Math.sin(R.r), m = R.x * ax + R.z * az;
  const e = R.hw * Math.abs(c * ax - s * az) + R.hd * Math.abs(s * ax + c * az);
  return [m - e, m + e];
}
function rectsOverlap(A, B) {
  for (const R of [A, B]) {
    const c = Math.cos(R.r), s = Math.sin(R.r);
    for (const [ax, az] of [[c, -s], [s, c]]) { const a = proj(A, ax, az), b = proj(B, ax, az); if (a[1] <= b[0] || b[1] <= a[0]) return false; }
  }
  return true;
}
function rectCircle(R, cx, cz, rr) {
  const dx = cx - R.x, dz = cz - R.z, c = Math.cos(R.r), s = Math.sin(R.r);
  const lx = dx * c - dz * s, lz = dx * s + dz * c;
  const px = Math.max(-R.hw, Math.min(R.hw, lx)), pz = Math.max(-R.hd, Math.min(R.hd, lz));
  return Math.hypot(lx - px, lz - pz) < rr;
}
const colFoot = (c, grow = 0) => (c.t === 'c' ? null : rectOf(c.x, c.z, c.hw + grow, c.hd + grow, c.rot || 0));
function footOverlaps(R, c, grow = 0) { return c.t === 'c' ? rectCircle(R, c.x, c.z, c.r + grow) : rectsOverlap(R, colFoot(c, grow)); }
const colTop = (c) => (c.t === 'r' ? Math.max(c.y1a, c.y1b) : c.y1);

// Highest surface (snow, castle, pieces) under (x,z) that is no higher than `probe`.
function surfaceAt(world, x, z, probe, skipBuild) {
  let best = world.T.heightAt(x, z);
  for (const c of world.query(x, z, 0.05)) {
    if (c.roof || (skipBuild && c.build)) continue;
    const t = topAt(c, x, z, 0.02);
    if (t > best && t <= probe) best = t;
  }
  return best;
}
// Where a piece would sit: the highest surface under its footprint (centre and corners).
export function supportY(world, k, x, z, r, probe, skipBuild) {
  const B = BUILD_PIECES[k], hw = Math.max(0.1, B.w / 2 - 0.12), hd = Math.max(0.1, B.d / 2 - 0.12), c = Math.cos(r), s = Math.sin(r);
  let y = -Infinity;
  for (const [lx, lz] of [[0, 0], [hw, hd], [-hw, hd], [hw, -hd], [-hw, -hd]]) y = Math.max(y, surfaceAt(world, x + lx * c + lz * s, z - lx * s + lz * c, probe, skipBuild));
  return y;
}

// Can piece k go at (x,y,z) turned r? ctx: { me: {x,y,z}, players: [{x,y,z}], arena, spawns: [[x,z]], pending: Set }
// Returns { ok, reason, ground } (ground: resting on the snow or the castle rather than on other pieces).
export function checkPlace(world, k, x, y, z, r, ctx = {}) {
  const B = BUILD_PIECES[k];
  if (!B) return { ok: false, reason: 'Unknown piece' };
  const T = world.T, top = y + B.h, R = rectOf(x, z, B.w / 2 - 0.04, B.d / 2 - 0.04, r);
  if (ctx.me) {
    if (Math.hypot(ctx.me.x - x, ctx.me.z - z) > BUILD_REACH || Math.abs(ctx.me.y - y) > 6) return { ok: false, reason: 'Too far away' };
  }
  if (top > T.heightAt(x, z) + BUILD_MAX_UP) return { ok: false, reason: 'Too high' };
  const A = ctx.arena;
  if (A && (Math.abs(x - A.x) > A.hx - B.w / 2 || Math.abs(z - A.z) > A.hz - B.w / 2)) return { ok: false, reason: 'Outside the arena' };
  for (const [sx, sz] of ctx.spawns || []) if (Math.hypot(sx - x, sz - z) < 5) return { ok: false, reason: 'Too close to a base' };
  // nothing solid in the way (support underneath and things overhead don't count)
  let attach = false;
  for (const c of world.query(x, z, Math.max(B.w, B.d) / 2 + 0.6)) {
    if (c.roof) continue;
    if (c.pad) { if (footOverlaps(R, c, 1.2)) return { ok: false, reason: 'Keep the geyser clear' }; continue; }
    const ct = colTop(c);
    if (footOverlaps(R, c) && ct > y + 0.04 && c.y0 < top - 0.04) {
      // a ramp only blocks where its slope is actually higher than our base
      if (c.t === 'r') { const hi = Math.max(topAt(c, x, z, 0), ...[[1, 1], [-1, 1], [1, -1], [-1, -1]].map(([a, b]) => topAt(c, x + a * R.hw * 0.9, z + b * R.hd * 0.9, 0))); if (hi <= y + 0.04) continue; }
      return { ok: false, reason: "Something's in the way" };
    }
    // touching the side of another piece counts as support (bridges, overhangs)
    if (c.build && !attach && footOverlaps(R, c, 0.14) && c.bY < top - 0.1 && c.bTop > y + 0.1) attach = true;
  }
  for (const key of ctx.pending || []) if (key === pieceKey(k, x, y, z)) return { ok: false, reason: "Something's in the way" };
  // never box a player in: only fine if they're standing on top of where it goes (jump + place = pillar up)
  for (const p of ctx.players || []) {
    if (p.y >= top - 0.12 || p.y + 1.7 <= y) continue;
    if (k === 'snowman' ? Math.hypot(p.x - x, p.z - z) < 0.95 : rectCircle(R, p.x, p.z, 0.5)) return { ok: false, reason: 'Someone is standing there' };
  }
  const under = supportY(world, k, x, z, r, y + 0.06);
  const resting = under >= y - 0.08;
  if (!resting && !attach) return { ok: false, reason: 'Needs something to rest on' };
  const ground = resting && supportY(world, k, x, z, r, y + 0.06, true) >= y - 0.08;
  return { ok: true, ground };
}
export const pieceKey = (k, x, y, z) => k + ':' + Math.round(x * 10) + ':' + Math.round(y * 10) + ':' + Math.round(z * 10);

// Which pieces fall when support is gone: everything not connected (through touching pieces)
// to one that rests on the snow or the castle. builds: [{ id, k, x, y, z, r, ground }]
export function unsupported(builds) {
  // (steps, bridges and bouncers are as big as they are: [middle x, middle z, width, length, bottom, top])
  const size = (e) => { if (e.q) return e.q; const B = BUILD_PIECES[e.k]; if (!SMART[e.k]) return (e.q = [e.x, e.z, B.w, B.d, e.y, e.y + B.h]); const S = smartShape(e.k, e.x, e.y, e.z, e.r || 0, e.a, e.b); return (e.q = [S.cx, S.cz, S.w, S.d, S.y0, S.top]); };
  const foot = (e) => { const q = size(e); return rectOf(q[0], q[1], q[2] / 2 + 0.07, q[3] / 2 + 0.07, e.r || 0); };
  const touch = (a, b) => { const p = size(a), q = size(b); return p[4] <= q[5] + 0.08 && q[4] <= p[5] + 0.08 && rectsOverlap(foot(a), foot(b)); };
  const held = new Set(), queue = builds.filter((e) => e.ground);
  for (const e of queue) held.add(e.id);
  while (queue.length) {
    const a = queue.pop();
    for (const b of builds) if (!held.has(b.id) && touch(a, b)) { held.add(b.id); queue.push(b); }
  }
  return builds.filter((e) => !held.has(e.id));
}

// Where the crosshair ray first touches something: snow, the castle or a piece. Returns
// { x, y, z, n: [nx, ny, nz], col } or null. (The ray starts near the player, not at the camera.)
export function castBuild(world, ox, oy, oz, dx, dy, dz, maxT) {
  const T = world.T, step = 0.08;
  const solidAt = (x, y, z) => {
    if (y < T.heightAt(x, z)) return 'ground';
    for (const c of world.query(x, z, 0.02)) {
      if (c.roof || c.pad || c.npc) continue;
      if (c.t === 'c') { if (Math.hypot(x - c.x, z - c.z) < c.r && y >= c.y0 && y <= c.y1) return c; continue; }
      const [lx, lz] = toLocal(c, x, z);
      if (Math.abs(lx) > c.hw || Math.abs(lz) > c.hd || y < c.y0) continue;
      if (y <= (c.t === 'r' ? topAt(c, x, z, 0) : c.y1)) return c;
    }
    return null;
  };
  for (let t = step; t <= maxT; t += step) {
    const hit = solidAt(ox + dx * t, oy + dy * t, oz + dz * t);
    if (!hit) continue;
    let lo = t - step, hi = t;
    for (let i = 0; i < 7; i++) { const m = (lo + hi) / 2; if (solidAt(ox + dx * m, oy + dy * m, oz + dz * m)) hi = m; else lo = m; }
    const x = ox + dx * lo, y = oy + dy * lo, z = oz + dz * lo;
    if (hit === 'ground') return { x, y, z, n: T.normalAt(x, z), col: null };
    const c = hit;
    let n;
    if (c.t === 'c') {
      if (y >= c.y1 - 0.12) n = [0, 1, 0];
      else { const ddx = x - c.x, ddz = z - c.z, l = Math.hypot(ddx, ddz) || 1; n = [ddx / l, 0, ddz / l]; }
    } else {
      const [lx, lz] = toLocal(c, x, z), topY = c.t === 'r' ? topAt(c, x, z, 0) : c.y1;
      const fx = c.hw - Math.abs(lx), fz = c.hd - Math.abs(lz), ft = Math.abs(topY - y), fb = Math.abs(y - c.y0);
      const m = Math.min(fx, fz, ft, fb);
      if (m === ft) n = [0, 1, 0];
      else if (m === fb) n = [0, -1, 0];
      else {
        const cs = Math.cos(c.rot || 0), sn = Math.sin(c.rot || 0);
        const [ax, az] = m === fx ? [Math.sign(lx), 0] : [0, Math.sign(lz)];
        n = [ax * cs + az * sn, 0, -ax * sn + az * cs];
      }
    }
    return { x, y, z, n, col: c };
  }
  return null;
}

// Turn a crosshair hit into a snapped spot for piece k (client preview; the server re-checks it).
export function aimPlacement(world, k, r, hit, me, fwd) {
  const B = BUILD_PIECES[k];
  let tx, tz, y;
  // aiming at the top edge of a piece's side means "on top of it"
  if (hit && hit.col && hit.col.build && Math.abs(hit.n[1]) < 0.5 && hit.y > hit.col.bTop - 0.28 && k !== 'floor') {
    const [x, z] = snapXZ(k, hit.x - hit.n[0] * 0.15, hit.z - hit.n[2] * 0.15, r);
    return { x, y: supportY(world, k, x, z, r, hit.col.bTop + 0.35), z, r };
  }
  if (hit && hit.col && hit.col.build && Math.abs(hit.n[1]) < 0.5) {
    // the side of a piece: put the new one right next to it, level with it (floors line up with its top)
    tx = hit.x + hit.n[0] * CELL * 0.55; tz = hit.z + hit.n[2] * CELL * 0.55;
    const [x, z] = snapXZ(k, tx, tz, r);
    y = k === 'floor' ? hit.col.bTop - B.h : hit.col.bY;
    const rest = supportY(world, k, x, z, r, y + 0.06);
    if (rest >= y - 0.08 && rest > y) y = rest;
    return { x, y, z, r };
  }
  if (hit && hit.n[1] < 0.5) { tx = hit.x + hit.n[0] * 0.7; tz = hit.z + hit.n[2] * 0.7; } // a castle wall: just in front of it
  else if (hit) { tx = hit.x + hit.n[0] * 0.05; tz = hit.z + hit.n[2] * 0.05; }
  else { tx = me.x + fwd[0] * 3; tz = me.z + fwd[1] * 3; }
  const [x, z] = snapXZ(k, tx, tz, r);
  y = supportY(world, k, x, z, r, (hit ? hit.y : me.y) + 0.35);
  return { x, y, z, r };
}
