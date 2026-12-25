// Building rules, shared by the client (live preview) and the server (decides).
// Pieces snap to a 1.2 m grid and turn in quarter turns. Next to something you've built they line up with that instead,
// whichever way it's turned (latticeOf, v0.39). A piece either rests on something
// (snow, the castle, another piece) or attaches to the side of another piece, so you can stack
// blocks, bridge across with floors and climb with ramps. When a piece breaks, anything that
// was only held up by it crumbles too.
import { BUILD_PIECES } from '../content/items.js';
import { box, ramp, circle, topAt, toLocal } from '../world/colliders.js';
import { SMART, smartCollider, smartShape, pickEnd } from './smart.js';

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
  if (k === 'snowman') return circle(x, z, 0.5, y0, y + B.h, { ...info, rot: r, cos: Math.cos(r), sin: Math.sin(r) });
  return box(x, z, B.w, B.d, y0, y + B.h, r, info);
}

// ---- lining up with what's there (v0.39)
// The grid a built thing carries round with it: { x, z: the middle of a cell, r }. Nothing for the ones that sit on the
// world's own grid anyway. Past the end of steps and bridges, pieces go in the middle of the way on.
const r3 = (v) => Math.round(v * 1000) / 1000, turned = (a, b) => { const d = (a - b) / QT; return Math.abs(d - Math.round(d)) * QT; };
export function latticeOf(c, x = c.x, z = c.z) {
  const k = c.piece, r = c.rot || 0; if (!k || k === 'leg' || k === 'bouncer') return null;
  if (SMART[k]) {
    const [lx, lz] = toLocal(c, x, z), s = k === 'bridge' && lz < 0 ? -1 : 1, to = (u, v) => ({ x: c.x + u * c.cos + v * c.sin, z: c.z - u * c.sin + v * c.cos, r });
    if (Math.abs(lz) < c.hd + 0.35 && Math.abs(lx) > c.hw - 0.3) return to(Math.sign(lx) * (c.hw + CELL / 2 + 0.01), CELL / 2 - c.hd); // (alongside: up against the side of them)
    return { x: c.x + c.sin * (c.hd + CELL / 2) * s, z: c.z + c.cos * (c.hd + CELL / 2) * s, r, mid: true };
  }
  if (!turned(r, 0) || turned(r, 0) < 0.01) { const [gx, gz] = snapXZ(k, c.x, c.z, snapRot(r)); if (Math.hypot(gx - c.x, gz - c.z) < 0.02) return null; }
  const [w, d] = BUILD_PIECES[k].cells, ox = w % 2 ? 0 : CELL / 2, oz = d % 2 ? 0 : CELL / 2;
  return { x: c.x + ox * c.cos + oz * c.sin, z: c.z - ox * c.sin + oz * c.cos, r };
}
export function snapOn(g, k, x, z, r) {
  const [fw, fd] = (BUILD_PIECES[k] && BUILD_PIECES[k].cells) || [1, 1], q = Math.round((r - g.r) / QT) & 1, ex = q ? fd : fw, ez = q ? fw : fd, c = Math.cos(g.r), s = Math.sin(g.r), dx = x - g.x, dz = z - g.z;
  const sn = (v, n) => (n % 2 ? Math.round(v / CELL) * CELL : (Math.floor(v / CELL) + 0.5) * CELL), lx = g.mid && ex % 2 === 0 ? Math.round((dx * c - dz * s) / CELL) * CELL : sn(dx * c - dz * s, ex), lz = sn(dx * s + dz * c, ez);
  return [r3(g.x + lx * c + lz * s), r3(g.z - lx * s + lz * c)];
}
// Is that a proper place for it: on the world's grid, or lined up with something next to it? [x, z, r] tidied up, or null
export function onGrid(world, k, x, z, r) {
  if (turned(r, 0) < 0.01) { const q = snapRot(r), [gx, gz] = snapXZ(k, x, z, q); if (Math.hypot(gx - x, gz - z) < 0.05) return [gx, gz, q]; }
  for (const c of world.query(x, z, 3, [])) { if (!c.build) continue; const g = latticeOf(c, x, z); if (!g || turned(r, g.r) > 0.02) continue; const [gx, gz] = snapOn(g, k, x, z, r); if (Math.hypot(gx - x, gz - z) < 0.05) return [gx, gz, r]; }
  return null;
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

// Turn a crosshair hit into a snapped spot for piece k (client preview; the server re-checks it). `yaw` is the way
// you're looking (and any quarter turns you've given it); the spot says which built thing it lined up with (`by`).
export function aimPlacement(world, k, yaw, hit, me, fwd, turns = 0) {
  const B = BUILD_PIECES[k]; let tx, tz, y, by = hit && hit.col && hit.col.build && hit.col.piece !== 'leg' ? hit.col : null;
  // a floor at the top of steps or the end of a bridge: a landing, level with it
  if (k === 'floor') { const e = pickEnd(world, me, yaw - turns, 1.2, 5); if (e && (e.on || (by && SMART[by.piece]))) return { x: r3(e.x + Math.sin(e.r) * CELL), y: e.y - B.h, z: r3(e.z + Math.cos(e.r) * CELL), r: e.r, by: { piece: e.k }, tx: e.x, tz: e.z }; }
  const px = hit ? hit.x : me.x + fwd[0] * 3, pz = hit ? hit.z : me.z + fwd[1] * 3;
  if (!by) { let bd = 1.5; for (const c of world.query(px, pz, 1.6, [])) { if (!c.build || c.piece === 'leg' || c.piece === 'bouncer' || Math.abs(c.bY - (hit ? hit.y : me.y)) > 1.4) continue; const [lx, lz] = c.t === 'c' ? [px - c.x, pz - c.z] : toLocal(c, px, pz), d = c.t === 'c' ? Math.hypot(lx, lz) - c.r : Math.hypot(Math.max(0, Math.abs(lx) - c.hw), Math.max(0, Math.abs(lz) - c.hd)); if (d < bd) { bd = d; by = c; } } }
  const g = by ? latticeOf(by, px, pz) : null; let r = g ? g.r + snapRot(yaw - g.r) : snapRot(yaw);
  // off the end of a wall, another wall carries on the line (Turn makes a corner)
  if (k === 'wall' && by && by.piece === 'wall') { const [lx, lz] = toLocal(by, px, pz); if (Math.abs(lx) > by.hw - 0.12 && Math.abs(lz) < 1.1) r = by.rot + snapRot(turns); }
  r = Math.atan2(Math.sin(r), Math.cos(r)); if (r < -0.001) r += Math.PI * 2; if (g) r = r3(r);
  const snap = (x, z) => (g ? snapOn(g, k, x, z, r) : snapXZ(k, x, z, r)), out = (x, y, z) => ({ x, y, z, r, by, tx, tz }), side = hit && hit.col && hit.col.build && Math.abs(hit.n[1]) < 0.5;
  // aiming at the top part of a piece's side means "on top of it"
  if (side && !SMART[by && by.piece] && hit.y > hit.col.bTop - 0.34 && k !== 'floor') { tx = hit.x - hit.n[0] * 0.15; tz = hit.z - hit.n[2] * 0.15; const [x, z] = snap(tx, tz); return out(x, supportY(world, k, x, z, r, hit.col.bTop + 0.35), z); }
  if (side) {
    // the side of a piece: put the new one right next to it, level with it (floors line up with its top)
    tx = hit.x + hit.n[0] * CELL * 0.55; tz = hit.z + hit.n[2] * CELL * 0.55; const [x, z] = snap(tx, tz); y = k === 'floor' ? hit.col.bTop - B.h : hit.col.bY;
    const rest = supportY(world, k, x, z, r, y + 0.06); if (rest >= y - 0.08 && rest > y) y = rest; else if (SMART[hit.col.piece] && k !== 'floor') y = supportY(world, k, x, z, r, hit.y + 0.35); return out(x, y, z);
  }
  if (hit && hit.n[1] < 0.5) { tx = hit.x + hit.n[0] * 0.7; tz = hit.z + hit.n[2] * 0.7; } // a castle wall: just in front of it
  else if (hit) { tx = hit.x + hit.n[0] * 0.05; tz = hit.z + hit.n[2] * 0.05; } else { tx = px; tz = pz; }
  const [x, z] = snap(tx, tz); return out(x, supportY(world, k, x, z, r, (hit ? hit.y : me.y) + 0.35), z);
}

// Where piece k goes, given where you're pointing: that spot, or if it won't go there the nearest one that will (on top,
// one along, one closer). `last` is where the preview is now: it stays put till you clearly point somewhere else.
export function placeNear(world, k, yaw, hit, me, fwd, ctx, last = null, turns = 0) {
  const off = (a, b) => { const d = Math.abs(a - b) % (Math.PI * 2); return Math.min(d, Math.PI * 2 - d); }; if (last && (last.k !== k || last.turns !== turns)) last = null;
  if (last && off(yaw, last.r) < QT / 2 + 0.12) yaw = last.r; // (nor does it flip round when you're looking half way between)
  const P = aimPlacement(world, k, yaw, hit, me, fwd, turns), slope = (q) => k !== 'floor' && world.query(q.x, q.z, 0.3, []).some((c) => c.piece === 'steps' && topAt(c, q.x, q.z, 0.3) > q.y - 1.6), test = (q) => (slope(q) ? { ok: false, reason: "Something's in the way" } : checkPlace(world, k, q.x, q.y, q.z, q.r, ctx)); // (nothing perched half way up a flight of steps)
  if (last && off(last.r, P.r) < 0.01 && (last.x !== P.x || last.z !== P.z) && Math.abs(last.y - P.y) < 0.35 && Math.hypot(P.tx - last.x, P.tz - last.z) < Math.hypot(P.tx - P.x, P.tz - P.z) + 0.2) { const c = test(last); if (c.ok) return { ...last, chk: c }; }
  let chk = test(P); if (chk.ok || !/in the way|standing there|rest on/.test(chk.reason)) return { ...P, k, turns, chk };
  const s = Math.sin(P.r), c = Math.cos(P.r), tries = []; if (/in the way|rest on/.test(chk.reason) && k !== 'floor' && !slope(P)) tries.push([0, 0]);
  const [fw, fd] = BUILD_PIECES[k].cells; for (const [i, j] of [[0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]]) tries.push([i * (fw > 1 && k === 'wall' && !j ? 2 : 1) * CELL, j * (fd > 1 ? 2 : 1) * CELL]);
  const opts = tries.map(([i, j]) => { const x = P.x + i * c + j * s, z = P.z - i * s + j * c, up = !i && !j; return { x: P.by && P.by.build && latticeOf(P.by) ? r3(x) : x, z: P.by && P.by.build && latticeOf(P.by) ? r3(z) : z, y: k === 'floor' ? P.y : supportY(world, k, x, z, P.r, P.y + (up ? 2.2 : 0.5)), d: up ? 0.5 : Math.hypot(P.tx - x, P.tz - z) + Math.hypot(me.x - x, me.z - z) * 0.05 }; }).sort((a, b) => a.d - b.d);
  for (const q of opts) { if (q.d > 2.7) break; const spot = { ...P, x: q.x, y: q.y, z: q.z }, t = test(spot); if (t.ok) return { ...spot, k, turns, near: true, chk: t }; }
  return { ...P, k, turns, chk };
}
