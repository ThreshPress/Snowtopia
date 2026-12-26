// Snow building made easy (v0.38). You say what you want (steps, a bridge, a bouncer, a fort) and where you're
// looking; these work out where it goes and how big it has to be, so one tap makes a staircase that really does reach
// the roof. The client uses the same sums for the see-through preview that the Room uses to check what it's asked for.
//   steps:   (x, y, z) is the middle of the bottom edge, r the way they climb, a how many treads, b how deep the body
//            goes below the bottom edge (half metres)
//   bridge:  (x, y, z) is the middle of the near edge of its deck, r the way it goes, a how many slabs, b how much
//            higher the far end is (tenths of a metre)
//   bouncer: a springy drum: hop on and you fly
import { box, ramp, circle, topAt, toLocal, pushCircle } from '../world/colliders.js';
import { CELL, snapRot, snapXZ, supportY, checkPlace } from './build.js';

export const SM = {
  rise: 0.3, run: 0.3, stepW: 1.9, minRise: 1.45, maxRise: 9.3, free: 9, // (free: how many treads when there's nothing to climb up to)
  slab: 0.6, bridgeW: 2.1, thick: 0.34, minGap: 1.6, maxSpan: 19.2, tilt: 0.36,
  bounceR: 0.95, bounceH: 0.45, spring: { base: 18.6, max: 24 }, // (6.6 m up in one, over 10 m if you jump just as you land)
  reach: 9.5, look: 12, tallest: 16,
  pier: 8, legR: 0.36, // (nothing to land on: this many slabs out, with a pillar of snow under the far end)
};
export const SMART = { steps: 1, bridge: 1, bouncer: 1 };
const r2 = (v) => Math.round(v * 100) / 100, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), dir = (r) => [Math.sin(r), Math.cos(r)];

// ---- shapes
// the middle, size and heights of a piece, for its collider and for anything that asks how much room it takes
export function smartShape(k, x, y, z, r, a = 0, b = 0) {
  const [dx, dz] = dir(r);
  if (k === 'steps') { const run = a * SM.run, rise = a * SM.rise; return { cx: x + dx * run / 2, cz: z + dz * run / 2, w: SM.stepW, d: run, y0: y - b * 0.5, ya: y, yb: y + rise, top: y + rise }; }
  if (k === 'bridge') { const L = a * SM.slab, up = b * 0.1; return { cx: x + dx * L / 2, cz: z + dz * L / 2, w: SM.bridgeW, d: L, y0: Math.min(y, y + up) - SM.thick, ya: y, yb: y + up, top: Math.max(y, y + up) }; }
  return { cx: x, cz: z, w: SM.bounceR * 2, d: SM.bounceR * 2, y0: y - 0.5, ya: y + SM.bounceH, yb: y + SM.bounceH, top: y + SM.bounceH };
}
export function smartCollider(k, x, y, z, r, a, b, extra = {}) {
  const S = smartShape(k, x, y, z, r, a, b), info = { ...extra, bY: y, bTop: S.top, piece: k };
  if (k === 'bouncer') return circle(x, z, SM.bounceR, S.y0, S.top, { ...info, spring: SM.spring });
  return Math.abs(S.ya - S.yb) < 0.01 ? box(S.cx, S.cz, S.w, S.d, S.y0, S.top, r, info) : ramp(S.cx, S.cz, S.w, S.d, S.y0, S.ya, S.yb, r, info);
}

// The pillar under a bridge's far end, if there's only air there (whatever's been built doesn't count: that can be
// taken away again). Worked out from the world alone, so everybody draws and bumps into the same one.
export function bridgeLeg(world, x, y, z, r, a, b) {
  const [dx, dz] = dir(r), u = a * SM.slab - 0.5, lx = x + dx * u, lz = z + dz * u, y1 = y + b * 0.1 - SM.thick; let y0 = world.T.heightAt(lx, lz);
  for (const c of world.query(lx, lz, 0.05, Q)) { if (c.build || c.roof || c.ceiling || c.npc || c.soft) continue; const t = topAt(c, lx, lz, 0); if (t > y0 && t <= y1 + 0.8) y0 = t; }
  return y1 - y0 > 0.55 ? { x: lx, z: lz, y0, y1 } : null;
}
export function legCollider(world, x, y, z, r, a, b, extra = {}) {
  const g = bridgeLeg(world, x, y, z, r, a, b); return g ? circle(g.x, g.z, SM.legR, g.y0 - 0.4, g.y1, { ...extra, bY: g.y0, bTop: g.y1, piece: 'leg' }) : null;
}

// ---- places that have to stay clear: people, chests, fires, doors, the Whoosh's holes, the castle's circles
const CLEAR = new WeakMap();
export function clearSpots(L) {
  let C = CLEAR.get(L); if (C) return C; C = []; const add = (x, z, r, y, why) => C.push([x, z, r, y, why]);
  for (const n of L.npcs || []) add(n.x, n.z, 1.7, n.y, 'Too close to somebody');
  for (const c of L.chests || []) add(c.x, c.z, 1.3, c.y, 'That would bury some treasure');
  for (const s of L.stations || []) add(s.x, s.z, 1.7, s.y, 'Not on the campfire!');
  for (const p of L.props || []) {
    if (p.type === 'skiArch') { for (let i = 0; i < 4; i++) add(p.x + 5 - i * 9, p.z, 8, p.y, 'Keep the slopes clear'); continue; } if (p.type === 'skiLift') { add(p.x, p.z, 6.5, p.y, 'Keep the lift clear'); continue; }
    if (p.type === 'whooshHole') add(p.x, p.z, 2.6, p.y, 'Keep the Whoosh clear'); else if (p.type === 'teamCircle') add(p.x, p.z, (p.r || 2) + 0.6, p.y, 'Keep the circles clear');
    else if (p.type === 'spring' || p.type === 'geyser' || p.type === 'pad') add(p.x, p.z, 2, p.y, 'Keep the springs clear');
    else if (p.open && p.d) { const [dx, dz] = dir(p.rot || 0); add(p.x + dx * (p.d / 2 + 1), p.z + dz * (p.d / 2 + 1), 1.8, p.y, 'Keep the door clear'); }
  }
  for (const d of Object.values(L.delves || {})) add(d.door.x, d.door.z, 2, d.door.y, 'Keep the door clear');
  if (L.lift) for (const q of [L.lift.a, L.lift.b, L.lift.bottom, L.lift.top]) if (q) add(q.x ?? q[0], q.z ?? q[q.length - 1], 2.5, null, 'Keep the chairlift clear');
  CLEAR.set(L, C); return C;
}

// the highest place you could stand at (x, z), up to `max`
const Q = [], thin = (c) => (c.t === 'c' ? c.r < 0.85 && c.piece !== 'snowman' : Math.min(c.hw, c.hd) < 0.3 && !c.para);
export function standAt(world, x, z, max = Infinity, wide = false) { // (wide: not on top of a tree or a lamp post)
  let y = world.T.heightAt(x, z), col = null;
  for (const c of world.query(x, z, 0.05, Q)) { if (c.roof || c.ceiling || c.npc || c.soft || (wide && thin(c))) continue; const t = topAt(c, x, z, 0); if (t > y && t <= max) { y = t; col = c; } }
  return { y, col };
}

// ---- may it go there? The same answer on both sides. ctx: { me, players, arena, spawns, L }
export function checkSmart(world, k, s, ctx = {}) {
  const no = (reason) => ({ ok: false, reason }), { x, y, z } = s, r = +s.r || 0, a = s.a | 0, b = s.b | 0, T = world.T;
  if (!SMART[k] || ![x, y, z, r].every(Number.isFinite)) return no('Unknown piece');
  if (k === 'steps' && !(a >= 4 && a * SM.rise <= SM.maxRise + 0.31 && b >= 0 && b <= 30)) return no('Too high for one flight');
  if (k === 'bridge' && !(a >= 3 && a * SM.slab <= SM.maxSpan + 0.61 && Math.abs(b * 0.1) <= a * SM.slab * SM.tilt + 0.05)) return no('Too far across');
  const S = smartShape(k, x, y, z, r, a, b), [dx, dz] = dir(r), len = k === 'bouncer' ? 0 : S.d;
  if (Math.abs(x) > 148 || Math.abs(z) > 148 || Math.abs(x + dx * len) > 148 || Math.abs(z + dz * len) > 148) return no('Too close to the edge of the world');
  if (ctx.me) {
    const m = ctx.me, u = clamp((m.x - x) * dx + (m.z - z) * dz, 0, len);
    if (Math.hypot(m.x - x - dx * u, m.z - z - dz * u) > SM.reach || m.y < Math.min(S.ya, S.yb) - 5 || m.y > S.top + 5) return no('Too far away');
  }
  if (S.top > T.heightAt(S.cx, S.cz) + SM.tallest) return no('Too high');
  const A = ctx.arena; if (A) for (const u of [0, len]) if (Math.abs(x + dx * u - A.x) > A.hx - 1 || Math.abs(z + dz * u - A.z) > A.hz - 1) return no('Outside the arena');
  for (const [sx, sz] of ctx.spawns || []) if (Math.hypot(sx - S.cx, sz - S.cz) < 5 + len / 2) return no('Too close to a base');
  const lineY = (u) => S.ya + (S.yb - S.ya) * (len ? u / len : 0);
  // it has to stand on something: snow, a roof, another piece
  if (k === 'bridge') { const e = standAt(world, x + dx * (len - 0.1), z + dz * (len - 0.1), S.yb + 0.4), f = Math.max(...[0.05, -0.12].map((u) => standAt(world, x + dx * u, z + dz * u, S.ya + 0.4).y)); if (f < S.ya - 0.7) return no('It needs something to start from'); if (e.y < S.yb - 0.7 && (a > SM.pier + 2 || Math.abs(b) > 3)) return no('It needs something to land on'); }
  else if (standAt(world, x, z, y + 0.4).y < y - (k === 'steps' ? b * 0.5 + 0.05 : 0.6)) return no('It needs something to stand on');
  // nothing poking up through it, and room to walk along it
  const R = Math.hypot(S.w, S.d) / 2 + 0.4, near = world.query(S.cx, S.cz, R, []);
  for (const c of near) {
    if (c.roof || c.t === 'c' && c.br < 0.03) continue;
    if ((c.pad || c.spring) && lineDist(c.x - x, c.z - z, dx, dz, len) < c.br + S.w / 2) return no('Keep the springs clear');
    for (let u = k === 'bouncer' ? -0.7 : 0.05; u <= (k === 'bouncer' ? 0.7 : len); u += 0.3) for (const v of k === 'bouncer' ? [-0.6, 0, 0.6] : [-0.85, 0, 0.85]) {
      const px = x + dx * u + dz * v, pz = z + dz * u - dx * v, t = topAt(c, px, pz, 0.02); if (t === -Infinity) continue;
      const ly = k === 'bouncer' ? S.top : lineY(u), end = k !== 'bouncer' && len - u < 0.45, start = k === 'bridge' && u < 0.75;
      if (c.npc) return no('Somebody is standing there');
      if (t > ly + (end || start ? 0.52 : 0.24) && c.y0 < ly + 1.7) return no("Something's in the way");
    }
  }
  // (there's one here already)
  if (len) { let n = 0, on = 0; for (let u = 0.2; u < len; u += 0.3) { n++; const px = x + dx * u, pz = z + dz * u; for (const c of near) if ((c.piece === 'steps' || c.piece === 'bridge') && Math.abs(topAt(c, px, pz, 0) - lineY(u)) < 0.45) { on++; break; } } if (on > n * 0.45) return no(k === 'steps' ? 'There are steps here already' : "There's a bridge here already"); }
  if (k === 'bridge') for (let u = 0.6; u < len - 0.6; u += 0.6) if (T.heightAt(x + dx * u, z + dz * u) > lineY(u) + 0.25) return no("There's a hill in the way");
  if (k === 'bouncer') for (const [ox, oz] of [[0.7, 0], [-0.7, 0], [0, 0.7], [0, -0.7]]) if (Math.abs(T.heightAt(x + ox, z + oz) - T.heightAt(x, z)) > 0.55 && standAt(world, x, z, y + 0.4).col === null) return no('It needs flatter ground');
  if (ctx.L) for (const [cx, cz, cr, cy, why] of clearSpots(ctx.L)) {
    const u = clamp((cx - x) * dx + (cz - z) * dz, 0, len); if (Math.hypot(cx - x - dx * u, cz - z - dz * u) > cr + (k === 'bouncer' ? 0.6 : 0.4)) continue;
    if (cy === null || cy === undefined || (cy < S.top + 1 && cy > S.y0 - 1 && !(k === 'bridge' && cy < lineY(u) - 2.4))) return no(why);
  }
  const leg = k === 'bridge' ? bridgeLeg(world, x, y, z, r, a, b) : null;
  if (leg) {
    if (ctx.L) for (const [cx, cz, cr, cy, why] of clearSpots(ctx.L)) if (Math.hypot(cx - leg.x, cz - leg.z) < cr + 0.3 && (cy === null || cy === undefined || (cy > leg.y0 - 1.5 && cy < leg.y1))) return no(why);
    for (const p of ctx.players || []) if (Math.hypot(p.x - leg.x, p.z - leg.z) < 0.9 && p.y < leg.y1 && p.y + 1.7 > leg.y0) return no('Somebody is standing there');
  }
  for (const p of ctx.players || []) {
    if (p === ctx.me) continue; const u = (p.x - x) * dx + (p.z - z) * dz, v = (p.x - x) * dz - (p.z - z) * dx;
    if (u < -0.5 || u > len + 0.5 || Math.abs(v) > S.w / 2 + 0.4) continue;
    const ly = lineY(clamp(u, 0, len)); if (p.y < ly - 0.5 && p.y + 1.7 > (k === 'bridge' ? ly - SM.thick : S.y0)) return no('Somebody is standing there');
  }
  // a bridge holds itself up if one end's on something that was always there, or it has its pillar; between two things
  // you built, it comes down when they do
  const own = (u, yy) => { const px = x + dx * u, pz = z + dz * u; if (T.heightAt(px, pz) > yy - 0.7) return true; return world.query(px, pz, 0.05, []).some((c) => !c.build && !c.roof && !c.npc && !c.soft && topAt(c, px, pz, 0) > yy - 0.7 && topAt(c, px, pz, 0) < yy + 0.6); };
  return { ok: true, ground: k !== 'bridge' || !!leg || own(0.05, S.ya) || own(-0.12, S.ya) || own(len - 0.1, S.yb) };
}
// (how far something is from a piece's middle line)
function lineDist(ox, oz, dx, dz, len) { const u = clamp(ox * dx + oz * dz, 0, len); return Math.hypot(ox - dx * u, oz - dz * u); }

// ---- what clicks onto what (v0.39)
const turnTo = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
// The open ends of the steps and bridges round here: { x, y, z, r (the way it carries on) }
export function openEnds(world, me, range = 7) {
  const out = [];
  for (const c of world.query(me.x, me.z, range, [])) {
    if (c.piece !== 'steps' && c.piece !== 'bridge') continue; const hi = c.t === 'r' ? c.y1b : c.y1, lo = c.t === 'r' ? c.y1a : c.y1;
    out.push({ x: c.x + c.sin * c.hd, z: c.z + c.cos * c.hd, y: hi, r: c.rot, k: c.piece }); if (c.piece === 'bridge') out.push({ x: c.x - c.sin * c.hd, z: c.z - c.cos * c.hd, y: lo, r: c.rot + Math.PI, k: 'bridge' });
  }
  return out.filter((e) => { const [dx, dz] = dir(e.r); return [0.3, 0.6].every((u) => standAt(world, e.x + dx * u, e.z + dz * u, e.y + 1.6).y < e.y - 0.6); }); // (joined up already? then it isn't open)
}
// ...and the one you mean: you're on it, or looking at it, and looking roughly the way it goes
export function pickEnd(world, me, yaw, wide = 1.2, range = 7) {
  let best = null, bs = Infinity;
  for (const e of openEnds(world, me, range)) {
    const d = Math.hypot(e.x - me.x, e.z - me.z), off = d < 1.7 ? 0 : Math.abs(turnTo(yaw, Math.atan2(e.x - me.x, e.z - me.z))), way = Math.abs(turnTo(yaw, e.r));
    if (d > range || way > wide || off > 0.55 || Math.abs(e.y - me.y) > 6) continue; const s = d + off * 4 + way * 1.5; if (s < bs) { bs = s; best = e; e.on = d < 1.7 && Math.abs(e.y - me.y) < 1; }
  }
  return best;
}
// Square with whatever's next to it if you're nearly there already; otherwise the nearest of sixteen ways round
export function squareTo(world, x, z, yaw, near = 4.5) {
  let best = null, bd = 0.34;
  for (const c of world.query(x, z, near, [])) { if (c.t === 'c' || c.roof || c.npc || c.soft || c.piece === 'leg') continue; const d = Math.abs(turnTo(yaw, (c.rot || 0) + Math.round((yaw - (c.rot || 0)) / (Math.PI / 2)) * Math.PI / 2)) + (c.build ? 0 : 0.08); if (d < bd) { bd = d; best = (c.rot || 0) + Math.round((yaw - (c.rot || 0)) / (Math.PI / 2)) * Math.PI / 2; } }
  return best ?? Math.round(yaw / (Math.PI / 8)) * (Math.PI / 8);
}
// where along a wall steps like to go: the middle if it's short, or every half metre from the middle, never off the end
function alongWall(col, x, z, nx, nz, tx, tz) {
  if (col.t === 'c') return 0; const [lx, lz] = toLocal(col, x, z), n = Math.abs(nx * col.cos - nz * col.sin) > Math.abs(nx * col.sin + nz * col.cos), at = n ? lz : lx, half = n ? col.hd : col.hw, room = Math.max(0, half - SM.stepW / 2);
  const to = clamp(Math.round(at / 0.5) * 0.5, -room, room), ax = n ? [col.sin, col.cos] : [col.cos, -col.sin]; return (to - at) * Math.sign(ax[0] * tx + ax[1] * tz || 1);
}

// ---- where does it go?
// can you get to the bottom step? (there has to be room for a person in front of it)
function foot(world, s) {
  const [dx, dz] = dir(s.r), x = s.x - dx * 0.75, z = s.z - dz * 0.75;
  for (const c of world.query(x, z, 0.6, [])) { if (c.roof || (c.t === 'r' ? Math.max(c.y1a, c.y1b) : c.y1) < s.y + 0.6 || c.y0 > s.y + 1.5) continue; if (pushCircle(c, x, z, 0.45)) return false; }
  return Math.abs(standAt(world, x, z, s.y + 0.9).y - s.y) < 1.1;
}
// Steps: look along the way you're facing for the first place that's higher than you can hop, and run a flight up to
// it: straight at it if there's room, along the wall if not. Nothing up there? Then a flight of its own, going up.
export function planSteps(world, me, yaw, ctx = {}, want = null) {
  const tries = []; let why = '';
  const flight = (topX, topZ, topY, r) => { // (a flight whose top edge is here, going back down to the snow)
    const [dx, dz] = dir(r); let best = null;
    for (let n = 5; n * SM.rise <= SM.maxRise; n++) { const x = topX - dx * n * SM.run, z = topZ - dz * n * SM.run, y = topY - n * SM.rise, g = standAt(world, x, z, topY - 1).y; if (g >= y - 0.02 && g <= y + SM.rise + 0.35) { best = { k: 'steps', x: r2(x), y: r2(y), z: r2(z), r: r2(r), a: n, b: depth(world, x, y, z, dx, dz, n) }; break; } if (g > y + SM.rise + 0.35) break; }
    return best;
  };
  // carrying on from the top of a flight (or the end of a bridge): as if it had been one all along
  const end = want ? null : pickEnd(world, me, yaw), on = () => {
    if (!end) return null; const [dx, dz] = dir(end.r);
    for (const n of [SM.free, 6]) { const q = { k: 'steps', x: r2(end.x), y: r2(end.y), z: r2(end.z), r: r2(end.r), a: n, b: depth(world, end.x, end.y, end.z, dx, dz, n) }, c = checkSmart(world, 'steps', q, ctx); if (c.ok) return { ok: true, ...q, to: null, on: true }; if (c.reason === 'Too far away') return { ok: false, reason: 'Go up them to carry on' }; why = why || c.reason; }
    return null;
  };
  if (end && end.on) { const q = on(); if (q) return q; }
  for (const off of want ? [0] : [0, 0.12, -0.12, 0.26, -0.26]) {
    const [dx, dz] = want ? [0, 0] : dir(yaw + off); let hit = null;
    if (want) hit = want;
    else for (let s = 0.7, py = me.y; s < SM.look; s += 0.2) {
      const x = me.x + dx * s, z = me.z + dz * s, q = standAt(world, x, z, me.y + 30); if (!q.col) { py = q.y; continue; }
      if (thin(q.col) || q.col.piece === 'steps') continue;
      if (q.y - Math.max(me.y, py) >= SM.minRise) { hit = { x, z, y: q.y, col: q.col, px: x - dx * 0.4, pz: z - dz * 0.4 }; break; } py = q.y;
    }
    if (!hit) continue;
    if (hit.y - me.y > SM.maxRise + 0.3) { why = why || "That's too high for one flight"; continue; }
    // which way does that wall face?
    const p = pushCircle(hit.col, hit.px, hit.pz, 0.9); let nx = hit.px - hit.x, nz = hit.pz - hit.z;
    if (p) { const ex = p[0] - hit.px, ez = p[1] - hit.pz, l = Math.hypot(ex, ez); if (l > 0.02) { nx = ex / l; nz = ez / l; } }
    { const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l; }
    // the edge itself: walk from inside it, out along the way it faces, till it drops away
    let ex = hit.x - nx * 0.5, ez = hit.z - nz * 0.5, ey = hit.y; for (let i = 0; i < 40; i++) { const qx = ex + nx * 0.06, qz = ez + nz * 0.06, q = standAt(world, qx, qz, hit.y + 1.2); if (q.y < hit.y - 0.7) break; ex = qx; ez = qz; ey = q.y; }
    if (ey - me.y > SM.maxRise + 0.3) { why = why || "That's too high for one flight"; continue; }
    const tx = nz, tz = -nx, into = Math.atan2(-nx, -nz);
    if (hit.col.t === 'c') for (const q of [0, 0.35, -0.35, 0.7, -0.7, 1.1, -1.1, 1.6, -1.6]) { // (round things: straight at the middle, from a little further round if need be)
      const c = Math.cos(q), s = Math.sin(q), mx = nx * c + nz * s, mz = nz * c - nx * s, R = hit.col.r - 0.03; tries.push([hit.col.x + mx * R, hit.col.z + mz * R, ey, Math.atan2(-mx, -mz)]);
    } else {
    const v0 = alongWall(hit.col, ex, ez, nx, nz, tx, tz);
    for (const v1 of [0, 0.5, -0.5, 1, -1, 1.5, -1.5, 2.5, -2.5, 4, -4]) { const v = v0 + v1; // straight at it, sliding along the wall till it fits
      const qx = ex + tx * v, qz = ez + tz * v, q = standAt(world, qx - nx * 0.15, qz - nz * 0.15, ey + 1); if (Math.abs(q.y - ey) > 0.5) continue; tries.push([qx, qz, q.y, into]);
    }
    for (const sg of [1, -1]) for (const v of [0, 1.5, -1.5, 3, -3]) { // or along it, to one side
      const qx = ex + tx * v + nx * (SM.stepW / 2 + 0.04), qz = ez + tz * v + nz * (SM.stepW / 2 + 0.04), q = standAt(world, ex + tx * v - nx * 0.15 - tx * sg * 0.5, ez + tz * v - nz * 0.15 - tz * sg * 0.5, ey + 1); if (Math.abs(q.y - ey) > 0.5) continue; tries.push([qx, qz, q.y, Math.atan2(tx * sg, tz * sg)]);
    }
    }
    for (const [qx, qz, qy, r] of tries) { const s = flight(qx, qz, qy, r); if (!s || !foot(world, s)) continue; const c = checkSmart(world, 'steps', s, ctx); if (c.ok) return { ok: true, ...s, to: [qx, qy, qz] }; why = why || c.reason; }
    tries.length = 0;
  }
  if (want) return { ok: false, reason: why || "It won't fit there" };
  { const q = on(); if (q) return q; }
  // nothing to climb up to: a flight of its own, from just in front of you (or from the very edge of what you're on)
  const yr = squareTo(world, me.x, me.z, yaw), [gx, gz] = dir(yr); let edge = 0;
  for (let u = 0.1, was = me.y; u < 1.9; u += 0.1) { const h = standAt(world, me.x + gx * u, me.z + gz * u, me.y + 0.7).y; if (h < was - 0.6) { edge = u - 0.08; break; } was = h; }
  for (const n of [SM.free, 6]) for (const u of edge ? [edge] : [1.1, 1.7]) {
    const x = me.x + gx * u, z = me.z + gz * u, g = standAt(world, edge ? x - gx * 0.1 : x, edge ? z - gz * 0.1 : z, me.y + 0.7).y, y = Math.max(g, me.y - 0.4), q = { k: 'steps', x: r2(x), y: r2(y), z: r2(z), r: r2(yr), a: n, b: depth(world, x, y, z, gx, gz, n) }, c = checkSmart(world, 'steps', q, ctx);
    if (c.ok) return { ok: true, ...q, to: null, why }; why = why || c.reason;
  }
  return { ok: false, reason: why || "It won't fit there" };
}
// how far down the body goes, so it's always in the snow
function depth(world, x, y, z, dx, dz, n) { let lo = y; for (let u = 0; u <= n * SM.run + 0.01; u += 0.45) for (const v of [-0.95, 0.95]) lo = Math.min(lo, world.T.heightAt(x + dx * u + dz * v, z + dz * u - dx * v)); return clamp(Math.ceil((y - lo + 0.35) / 0.5), 1, 30); }

// A bridge: from the edge you're on (or the end of what you've built) to the first thing across the gap that's about as
// high. Nothing over there? Then out that way as far as it'll go by itself, on a pillar, ready to be carried on.
export function planBridge(world, me, yaw, ctx = {}) {
  let why = 'Stand at the edge of a gap and look across', out = null;
  // from here (its edge is e metres on), that way: over to something if there is something
  const across = (ox, oz, y0, r, e, s0) => {
    const [dx, dz] = dir(r), at = (s) => standAt(world, ox + dx * s, oz + dz * s, y0 + 2.5, true); let far = -1, yf = 0, col = null;
    for (let s = e + SM.minGap; s <= SM.maxSpan + e; s += 0.15) { const q = at(s), h = q.y, h2 = at(s + 0.7).y; if (h - y0 > Math.min(2.6, (s - e) * SM.tilt) || h < y0 - Math.min(2.6, (s - e) * SM.tilt) || Math.abs(h2 - h) > 0.6) continue; far = s; yf = h; col = q.col; break; }
    if (far < 0) return null; const n = Math.ceil((far + 0.45 - s0) / SM.slab), q = { k: 'bridge', x: r2(ox + dx * s0), y: r2(y0 + 0.02), z: r2(oz + dz * s0), r: r2(r), a: n, b: Math.round((yf - y0) * 10) }; return { q, col, to: [ox + dx * far, yf, oz + dz * far] };
  };
  // (straight at the middle of a small thing, or at the open end of something you built)
  const aim = (ox, oz, r, to, col) => {
    let best = null, bd = 0.3; const see = (x, z) => { const q = Math.atan2(x - ox, z - oz), d = Math.abs(turnTo(r, q)); if (d < bd) { bd = d; best = q; } };
    for (const e of openEnds(world, { x: to[0], z: to[2] }, 1.8)) if (Math.abs(e.y - to[1]) < 1) see(e.x, e.z); if (best === null && col && (col.t === 'c' ? col.r < 4 : Math.max(col.hw, col.hd) < 2.2)) see(col.x, col.z); return best;
  };
  const go = (ox, oz, y0, r, e, s0) => {
    const A = across(ox, oz, y0, r, e, s0); if (!A) return null; const r1 = aim(ox, oz, r, A.to, A.col);
    for (const Z of r1 === null ? [A] : [across(ox, oz, y0, r1, e, s0), A]) { if (!Z) continue; const c = checkSmart(world, 'bridge', Z.q, ctx); if (c.ok) return { ok: true, ...Z.q, to: Z.to }; why = c.reason; }
    return null;
  };
  const pier = (ox, oz, y0, r, s0) => { const [dx, dz] = dir(r); for (const n of [SM.pier, 6, 4]) { const q = { k: 'bridge', x: r2(ox + dx * s0), y: r2(y0 + 0.02), z: r2(oz + dz * s0), r: r2(r), a: n, b: 0 }, c = checkSmart(world, 'bridge', q, ctx); if (c.ok) return { ok: true, ...q, to: null }; why = c.reason; } return null; };
  const end = pickEnd(world, me, yaw, 1.9);
  if (end) { // carry on from the end of it: dead straight if you're looking that way, or off to the side
    const [ex, ez] = dir(end.r), side = Math.round(turnTo(end.r, yaw) / (Math.PI / 2)) * Math.PI / 2, straight = !side || end.k === 'steps', back = straight ? 0 : SM.bridgeW / 2, ox = end.x - ex * back, oz = end.z - ez * back, s0 = straight ? 0 : SM.bridgeW / 2, y0 = end.y - 0.03; // (its edge just where the last one stops, and a hair lower: nothing to stub your toe on)
    for (const r of straight ? [end.r, end.r + clamp(turnTo(end.r, yaw), -0.6, 0.6)] : [end.r + side]) { const q = go(ox, oz, y0, r, s0 + 0.1, s0); if (q) return { ...q, on: true }; }
    out = pier(ox, oz, y0, straight ? end.r : end.r + side, s0); if (out) out.on = true; if (out && end.on) return out;
  }
  const sq = squareTo(world, me.x, me.z, yaw);
  for (const r of [yaw, yaw + 0.09, yaw - 0.09, yaw + 0.2, yaw - 0.2, yaw + 0.34, yaw - 0.34, sq]) {
    const [dx, dz] = dir(r), at = (s) => standAt(world, me.x + dx * s, me.z + dz * s, me.y + 2.5, true).y; let e = -1, y0 = me.y;
    for (let s = 0; s <= 4.5; s += 0.15) { // (a gentle slope is still the ground you're on; anything steeper is the edge)
      const h = at(s); if (h > y0 - 0.06 && h < y0 + 0.6) y0 = h; else if (h < y0 - 0.35 && at(s + 1.5) < y0 - 0.9) { e = s; break; } else if (h < y0 - 0.35) y0 = h;
    }
    if (e < 0) continue; const s0 = Math.max(0, e - 0.45), q = go(me.x, me.z, y0, r, e, s0); if (q) return q;
    if (r === sq && !out) out = pier(me.x, me.z, y0, r, s0);
  }
  return out || { ok: false, reason: why };
}

export function planBouncer(world, me, yaw, ctx = {}) {
  let why = '';
  for (const [s, off] of [[2.4, 0], [1.9, 0], [3.1, 0], [2.4, 0.4], [2.4, -0.4], [1.8, 0.7], [1.8, -0.7]]) {
    const [dx, dz] = dir(yaw + off), x = me.x + dx * s, z = me.z + dz * s, y = standAt(world, x, z, me.y + 0.9).y, q = { k: 'bouncer', x: r2(x), y: r2(y), z: r2(z), r: r2(yaw), a: 0, b: 0 }, c = checkSmart(world, 'bouncer', q, ctx);
    if (c.ok) return { ok: true, ...q }; why = why || c.reason;
  }
  return { ok: false, reason: why };
}

// A fort: a wall to duck behind and throw over, wrapped round where you're standing, with a little tower at each corner
export function planFort(world, me, yaw, ctx = {}) {
  const r = snapRot(yaw), [dx, dz] = dir(r), qx = dz, qz = -dx, c0 = (Math.floor(me.x / CELL) + 0.5) * CELL, c1 = (Math.floor(me.z / CELL) + 0.5) * CELL, out = [];
  const put = (f, s, tower) => {
    const [x, z] = snapXZ('block', c0 + (dx * f + qx * s) * CELL, c1 + (dz * f + qz * s) * CELL, r), y = supportY(world, 'block', x, z, r, me.y + 1.1); if (Math.abs(y - me.y) > 1.6) return;
    const c = checkPlace(world, 'block', x, y, z, r, ctx); if (!c.ok) return; out.push({ k: 'block', x, y, z, r, ground: c.ground });
    if (tower) { const t = checkPlace(world, 'block', x, y + CELL, z, r, ctx); if (t.ok || t.reason === 'Needs something to rest on') out.push({ k: 'block', x, y: y + CELL, z, r, ground: false }); }
  };
  for (const s of [0, -1, 1]) put(2, s); for (const s of [-2, 2]) put(2, s, true); for (const s of [-2, 2]) put(1, s);
  return out.length >= 5 ? { ok: true, k: 'fort', x: r2(me.x), y: r2(me.y), z: r2(me.z), r, parts: out } : { ok: false, reason: 'A fort needs a bit more room' };
}
export const smartKey = (s) => s.k + ':' + Math.round(s.x * 10) + ':' + Math.round(s.y * 10) + ':' + Math.round(s.z * 10) + ':' + Math.round((s.r || 0) * 30) + ':' + (s.a | 0) + ':' + (s.b | 0);
