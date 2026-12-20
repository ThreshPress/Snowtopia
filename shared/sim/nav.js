// Waypoint navigation for bots inside the battle arena (Glacier Keep). Built once from the
// layout: a grid of ground points that aren't inside anything solid, points up on the
// wall-walks, bastions and keep roof, and links between them along the ramps and from the
// snow geysers. Bots ask for a path, then steer from waypoint to waypoint; their usual
// local obstacle avoidance still handles snow walls that players build mid-match.
import { topAt, pushCircle } from '../world/colliders.js';

const GROUND = 0, WALL = 1, ROOF = 2;
const q = [];

// Is a body of radius r standing at (x, y, z) clear of solid things?
function clear(world, x, y, z, r, allowPad) {
  for (const c of world.query(x, z, r + 0.1, q)) {
    if (c.roof || (c.pad && allowPad)) continue;
    if (c.pad) { if (Math.hypot(x - c.x, z - c.z) < c.r + r) return false; continue; } // don't wander onto a geyser by accident
    if (c.y0 > y + 1.8) continue;
    const top = c.t === 'r' ? topAt(c, x, z, r) : c.y1;
    if (top !== -Infinity && top <= y + 0.55) continue; // something you step onto
    if (pushCircle(c, x, z, r)) return false;
  }
  return true;
}
// ground height under (x,z) for something standing at about height y
const surf = (world, x, z, y) => world.groundAt(x, z, y + 0.3, 0.3).y;

export class Nav {
  constructor(world, L, T) {
    this.world = world; this.A = L.arena;
    const A = this.A, nodes = (this.nodes = []), add = (x, z, y, lv) => { nodes.push({ x, z, y, lv, e: [] }); return nodes.length - 1; };
    const link = (a, b, cost, oneWay) => { const c = cost ?? Math.hypot(nodes[a].x - nodes[b].x, nodes[a].z - nodes[b].z); nodes[a].e.push([b, c]); if (!oneWay) nodes[b].e.push([a, c]); };
    const ground = T.heightAt(A.x, A.z);
    // ---- ground grid ----
    const GS = 2.6, gx0 = A.x - A.hx + 1, gz0 = A.z - A.hz + 1, nx = Math.floor((A.hx * 2 - 2) / GS) + 1, nz = Math.floor((A.hz * 2 - 2) / GS) + 1;
    const gidx = new Int32Array(nx * nz).fill(-1);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const x = gx0 + i * GS, z = gz0 + j * GS, y = T.heightAt(x, z);
      if (surf(world, x, z, y) > y + 0.6) continue; // on top of something (a fort, a ramp)
      if (clear(world, x, y, z, 0.6)) gidx[j * nx + i] = add(x, z, y, GROUND);
    }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const a = gidx[j * nx + i]; if (a < 0) continue;
      for (const [di, dj] of [[1, 0], [0, 1], [1, 1], [-1, 1]]) {
        const ii = i + di, jj = j + dj; if (ii < 0 || ii >= nx || jj >= nz) continue;
        const b = gidx[jj * nx + ii]; if (b >= 0 && this.segClear(nodes[a], nodes[b], 0.45)) link(a, b);
      }
    }
    // ---- walkways up high (wall-walks, bastions, keep roof) ----
    const ES = 1.25, ex = Math.floor((A.hx * 2) / ES) + 1, ez = Math.floor((A.hz * 2) / ES) + 1;
    const eidx = new Int32Array(ex * ez).fill(-1);
    for (let j = 0; j < ez; j++) for (let i = 0; i < ex; i++) {
      const x = A.x - A.hx + i * ES, z = A.z - A.hz + j * ES, gr = world.groundAt(x, z, 30.3, 0.3), y = gr.y, c = gr.col;
      if (y < ground + 5 || !c || c.para || c.t === 'r' || (c.t === 'c' ? c.r < 1.5 : Math.min(c.hw, c.hd) < 0.6)) continue;
      if (clear(world, x, y, z, 0.42)) eidx[j * ex + i] = add(x, z, y, y > ground + 7.5 ? ROOF : WALL);
    }
    for (let j = 0; j < ez; j++) for (let i = 0; i < ex; i++) {
      const a = eidx[j * ex + i]; if (a < 0) continue;
      for (const [di, dj] of [[1, 0], [0, 1], [1, 1], [-1, 1]]) {
        const ii = i + di, jj = j + dj; if (ii < 0 || ii >= ex || jj >= ez) continue;
        const b = eidx[jj * ex + ii]; if (b >= 0 && Math.abs(nodes[a].y - nodes[b].y) < 0.3 && this.segClear(nodes[a], nodes[b], 0.35)) link(a, b);
      }
    }
    const nearest = (x, z, lv, maxD, from) => {
      let best = -1, bd = maxD;
      for (let k = 0; k < nodes.length; k++) { const n = nodes[k]; if (n.lv !== lv) continue; const d = Math.hypot(n.x - x, n.z - z); if (d < bd && (!from || this.segClear(from, n, 0.35))) { bd = d; best = k; } }
      return best;
    };
    // ---- ramps: bottom (ground) <-> landing (walkway) ----
    for (const r of L.props) {
      if (r.type !== 'rampP' || !(Math.abs(r.x - A.x) < A.hx && Math.abs(r.z - A.z) < A.hz)) continue;
      const fx = Math.sin(r.rot), fz = Math.cos(r.rot), land = r.land || 0;
      const bx = r.x - fx * (r.len / 2 + 0.9), bz = r.z - fz * (r.len / 2 + 0.9), lx = r.x + fx * (r.len / 2 - land / 2), lz = r.z + fz * (r.len / 2 - land / 2);
      const bot = add(bx, bz, T.heightAt(bx, bz), GROUND), top = add(lx, lz, r.yb, r.yb > ground + 7.5 ? ROOF : WALL);
      nodes[bot].ramp = true; nodes[top].ramp = true;
      link(bot, top, r.len * 1.2);
      for (let k = 0; k < nodes.length; k++) {
        const n = nodes[k]; if (k === bot || k === top) continue;
        if (n.lv === GROUND && Math.hypot(n.x - bx, n.z - bz) < 3.8 && this.segClear(nodes[bot], n, 0.4)) link(bot, k);
        if (n.lv === nodes[top].lv && Math.hypot(n.x - lx, n.z - lz) < 3.2 && Math.abs(n.y - r.yb) < 0.3 && this.segClear(nodes[top], n, 0.3)) link(top, k);
      }
    }
    // ---- snow geysers: one-way from the pad up to where it lands you ----
    for (const p of L.props) {
      if (p.type !== 'pad') continue;
      const pad = add(p.x, p.z, p.y, GROUND); nodes[pad].pad = true;
      for (let k = 0; k < nodes.length; k++) { const n = nodes[k]; if (k !== pad && n.lv === GROUND && Math.hypot(n.x - p.x, n.z - p.z) < 3.8 && this.segClear(n, nodes[pad], 0.4, true)) link(k, pad, undefined, true); }
      const land = nearest(p.tx, p.tz, WALL, 2.5);
      if (land >= 0) link(pad, land, 6, true);
    }
    this.nearest = nearest;
  }

  // can a bot walk straight from a to b (same level)?
  segClear(a, b, r, allowPad) {
    const d = Math.hypot(b.x - a.x, b.z - a.z), n = Math.max(1, Math.ceil(d / 0.6));
    for (let i = 0; i <= n; i++) {
      const t = i / n, x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t, y = a.y + (b.y - a.y) * t;
      if (Math.abs(surf(this.world, x, z, y) - y) > 0.6) return false; // a drop, or something to climb
      if (!clear(this.world, x, y, z, r, allowPad)) return false;
    }
    return true;
  }

  levelAt(x, y, z) { const g = this.world.T.heightAt(x, z); return y > g + 7.5 ? ROOF : y > g + 4 ? WALL : GROUND; }

  // the closest node a body at (x,y,z) can walk to directly
  locate(x, y, z) {
    const lv = this.levelAt(x, y, z), here = { x, y, z };
    let best = -1, bd = Infinity, fallback = -1, fd = Infinity;
    for (let k = 0; k < this.nodes.length; k++) {
      const n = this.nodes[k]; if (n.lv !== lv) continue;
      const d = (n.x - x) ** 2 + (n.z - z) ** 2;
      if (d < fd) { fd = d; fallback = k; }
      if (d < bd && d < 49 && this.segClear(here, n, 0.3)) { bd = d; best = k; }
    }
    return best >= 0 ? best : fallback;
  }

  // A* from a position to a goal position; returns a smoothed list of [x, z, y] waypoints (or null)
  path(from, to) {
    const s = this.locate(from.x, from.y, from.z), g = this.locate(to.x, to.y ?? this.world.T.heightAt(to.x, to.z), to.z);
    if (s < 0 || g < 0) return null;
    const N = this.nodes, open = [s], came = new Map(), gs = new Map([[s, 0]]), fs = new Map([[s, 0]]), closed = new Set();
    const h = (k) => Math.hypot(N[k].x - N[g].x, N[k].z - N[g].z) + Math.abs(N[k].y - N[g].y);
    while (open.length) {
      let bi = 0; for (let i = 1; i < open.length; i++) if (fs.get(open[i]) < fs.get(open[bi])) bi = i;
      const cur = open[bi]; open[bi] = open[open.length - 1]; open.pop();
      if (cur === g) break;
      closed.add(cur);
      for (const [nb, c] of N[cur].e) {
        if (closed.has(nb)) continue;
        const t = gs.get(cur) + c;
        if (t < (gs.get(nb) ?? Infinity)) { came.set(nb, cur); gs.set(nb, t); fs.set(nb, t + h(nb)); if (!open.includes(nb)) open.push(nb); }
      }
    }
    if (s !== g && !came.has(g)) return null;
    const ids = [g]; while (ids[0] !== s) ids.unshift(came.get(ids[0]));
    // string-pulling: skip waypoints we can walk straight past (never across a ramp or geyser link)
    const out = [ids[0]]; let i = 0;
    while (i < ids.length - 1) {
      let j = ids.length - 1;
      while (j > i + 1 && (N[ids[i]].lv !== N[ids[j]].lv || this.special(ids, i, j) || !this.segClear(N[ids[i]], N[ids[j]], 0.4))) j--;
      out.push(ids[j]); i = j;
    }
    return out.map((k) => ({ x: N[k].x, z: N[k].z, y: N[k].y, lv: N[k].lv, pad: !!N[k].pad }));
  }
  special(ids, i, j) { for (let k = i; k <= j; k++) { const n = this.nodes[ids[k]]; if ((n.ramp || n.pad) && k !== i && k !== j) return true; } return false; }

  // a random walkway spot (for bots that like the high ground)
  perch(rand, lv = WALL) {
    const c = this.nodes.filter((n) => n.lv === lv && !n.ramp);
    return c.length ? c[Math.floor(rand() * c.length)] : null;
  }
}

let cache = null;
export function getNav(room) {
  if (!room.mode.arena) return null;
  if (!cache) cache = new Nav(room.world, room.L, room.T);
  return cache;
}
export const NAV_LEVEL = { GROUND, WALL, ROOF };
