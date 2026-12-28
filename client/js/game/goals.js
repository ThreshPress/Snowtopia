// Where your quests want you to go: each active quest step that has a place, as points in the world (with a
// height, so the on-screen helper can sit over them). Used by the map's quest marks and by the Guide.
import { QUESTS } from '../../../shared/content/quests.js';
import { DELVES } from '../../../shared/world/delves.js';
import { BARN, LOFT_SCRAP } from '../../../shared/world/herd.js';
import { SLEIGH_AT } from '../../../shared/world/delivery.js';
import { SLOPES, SLOPE_IDS, getSlope, slopePoint, skiKey, LIFT, TOP } from '../../../shared/world/slopes.js';
import { FINDS, holes } from '../../../shared/world/whoosh.js';
import { CAMPS, SUMMIT, HUMBUG, HILL_Z } from '../../../shared/world/humbug.js';
import { TRAIL, TOP_Y, FLOOR_Y, SINGER, behindFalls } from '../../../shared/world/aurora.js';
import { TEAMS, BENCH } from '../../../shared/world/hockey.js';
import { peakKey } from '../../../shared/sim/Peak.js';
import { OPEN, toWorld } from '../../../shared/world/interiors.js';

export function questGoals(game, only) {
  const g = game, out = [], L = g.L, T = g.world.T;
  const col = new Set(g.profile.data.collected || []);
  for (const [qid, st] of Object.entries(g.quests || {})) {
    if (only && qid !== only) continue;
    const Q = QUESTS[qid]; if (!Q || st.done) continue;
    const step = Q.steps[st.step]; if (!step) continue;
    const add = (x, y, z, icon, label, mi, npc, inside) => out.push({ x, y, z, icon, label, mi: mi || 'star', q: qid, qn: Q.name, npc, inside }); // (mi: the map's icon)
    if (step.type === 'talk') { const n = L.npcs.find((q) => q.id === step.npc); if (n) add(n.x, n.y + (n.tagH || 2.3), n.z, 'talk', n.name, 'star', true, n.inside); }
    if (step.type === 'deliver') for (const id of step.npcs) if (!(st.got || []).includes(id)) { const n = L.npcs.find((q) => q.id === id); if (n) add(n.x, n.y + (n.tagH || 2.3), n.z, 'cocoa', n.name, 'mug', true, n.inside); }
    if (step.type === 'rescue') for (const c of L.collectibles) if (c.kind === 'calf' && !col.has(c.id)) add(c.x, c.y + 1.6, c.z, 'star', 'Lost calf', 'calf');
    if (step.type === 'collect' && step.kind === 'shard') for (const c of L.collectibles) if (c.kind === 'shard' && !(g.shards && g.shards.has(c.id))) add(c.x, c.y + 0.8, c.z, 'star', 'Star shard', 'gem');
    if (step.type === 'collect' && step.kind === 'snowflake') for (const c of L.collectibles) if (c.kind === 'snowflake' && !col.has(c.id)) add(c.x, c.y + 0.8, c.z, 'snowflake', 'Golden snowflake', 'flake');
    if (step.type === 'lightTree') add(0, T.heightAt(0, 0) + 7, 0, 'star', 'The Great Tree');
    if (step.type === 'hitTarget') for (const t of L.targets || []) add(t.x, (t.y ?? T.heightAt(t.x, t.z)) + 2, t.z, 'ball', 'Practice snowman');
    // a wrapped present (v0.44.1): the nearest one that's there right now (or a gift from the sky, if one's closer). Only
    // these count: the piles by the Great Tree are for show (Things.js says so)
    if (step.type === 'openPresent') { const c = nearestPresent(g); if (c) add(c.x, c.y + 1.5, c.z, 'gift', 'Wrapped present', 'star'); }
    if (step.type === 'freezeImp') for (const zz of L.impZones || []) add(zz.x, T.heightAt(zz.x, zz.z) + 1.6, zz.z, 'ball', 'Snow imps', 'bolt');
    // Cookie Knights and Snow Moles: where they live
    if (step.type === 'mob') for (const zz of L.impZones || []) if (zz[step.kind + 's']) add(zz.x, T.heightAt(zz.x, zz.z) + 1.6, zz.z, 'ball', step.kind === 'knight' ? 'Cookie Knights' : 'Molehill Meadow', 'bolt');
    // the lighthouse (v0.31): Grumbleton's igloo, and Torpedo, who'll race you for the foghorn
    if (step.type === 'pack' && L.igloo) add(L.igloo.x, L.igloo.y + L.igloo.h + 0.8, L.igloo.z, 'ball', 'The igloo', 'star');
    if (step.type === 'race') { const n = L.npcs.find((q) => q.id === 'torpedo'); if (n) add(n.x, n.y + 2.1, n.z, 'flag', 'Torpedo', 'star'); }
    // Santa's reindeer (v0.32), each where they're hiding; then Pip's springboard, and the loft over his stall
    if (step.type === 'deer' && g.herd) for (const v of g.herd.places()) { add(v.x, v.y, v.z, 'star', v.name, 'star'); out[out.length - 1].play = v.play; } // (play: you're in the middle of their game)
    // the Whoosh (v0.37): any hole will do, as long as there's something left to find down there
    if (step.type === 'lost' && FINDS.some((f) => !col.has(f.id))) for (const h of holes()) add(h.x, h.y + 2.6, h.z, 'star', 'The Whoosh: ' + h.name, 'star');
    // Mount Humbug (v0.43): over the pass first, then one camp at a time (the next one up), then the bell
    if (step.type === 'peak') {
      const m = g.me && g.me.m, c = m && m.z > HILL_Z + 6 && m.y < 900 ? null : CAMPS.find((q) => !col.has(peakKey(q.id)));
      if (!c && m && m.z > HILL_Z + 6) add(-9, T.heightAt(-9, -147) + 2.6, -147, 'flag', 'Over the pass', 'star');
      else if (c) add(c.x, T.heightAt(c.x, c.z) + 2.8, c.z, 'flag', c.name, 'star');
      else add(SUMMIT.bell[0], HUMBUG.top + 3.8, SUMMIT.bell[1], 'star', 'The bell', 'star');
    }
    // Mount Marzipan (v0.44): the lift; and up at the top, the gates you haven't been through (or any of them, for a medal)
    if (step.type === 'ski' || step.type === 'slopes' || step.type === 'medals') {
      const m = g.me && g.me.m; if (m && m.x > 200) { for (const id of SLOPE_IDS) if (step.type === 'medals' || (step.type === 'ski' ? step.id === id : !col.has(skiKey(id, 'd')))) { const [x, , z] = slopePoint(getSlope(id), 2, 0, 0); add(x, TOP.y + 6.2, z, 'flag', SLOPES[id].name, 'star'); } }
      else add(LIFT.a[0], T.heightAt(...LIFT.a) + 3.4, LIFT.a[1], 'lift', 'The Gumdrop Express', 'star');
    }
    // Aurora Lake (v0.49): up the path to Skyglass, in behind the falls, and the benches at Waddle Gardens
    if (step.type === 'skyglass') { const m = g.me && g.me.m, i = m && m.x > 126 && m.z > 4 && m.z < 34 ? TRAIL.findIndex((q) => q[2] > m.y + 1.2) : 0, q = i < 0 ? [136, 40, TOP_Y] : TRAIL[Math.max(0, i)]; add(q[0], q[2] + 2.6, q[1], 'flag', 'The path up to Skyglass', 'star'); }
    if (step.type === 'chimes') { const m = g.me && g.me.m, inn = m && behindFalls(m.x, m.y, m.z), near = m && m.y < 6 && Math.hypot(m.x - 121.2, m.z - 46.4) < 3; if (inn && m.x > 123.6) add(SINGER.x, FLOOR_Y + 2.2, SINGER.z, 'star', 'The singing stone', 'star'); else if (inn || near) add(123.4, FLOOR_Y + 1.8, 39.3, 'star', 'In here', 'star'); else add(121.2, FLOOR_Y + 2.4, 46.4, 'star', 'Behind the falls', 'star'); }
    if (step.type === 'hockey') for (const t of TEAMS) add(BENCH[t].x, -1 + 3.4, BENCH[t].z, 'hockey', 'Waddle Gardens', 'star');
    // sky-high presents (v0.38): the nearest ones you haven't got
    if (step.type === 'sky') for (const s of L.sky || []) if (!col.has(s.id)) add(s.x, s.y + 2, s.z, 'star', 'Sky-high present', 'star');
    if (step.type === 'santarun') add(SLEIGH_AT[0], T.heightAt(...SLEIGH_AT) + 2.9, SLEIGH_AT[1], 'gift', "Santa's sleigh", 'star');
    if (step.type === 'fly') { const n = L.npcs.find((q) => q.id === 'pip'); if (n) add(n.x, n.y + n.tagH, n.z, 'star', 'Fly with Pip', 'star', true); }
    if (step.type === 'collect' && step.kind === 'scrap' && step.item === 4) add(LOFT_SCRAP[0], BARN.y + LOFT_SCRAP[2] + 1.6, LOFT_SCRAP[1], 'star', 'The hay loft', 'star');
    // the family cabin: its door (or, inside, the sofa: anything you choose will do)
    if (step.type === 'home') { const b = L.props.find((q) => q.open === 'cabin'); if (b) add(b.x, b.y + 2.2, b.z, 'star', 'The Family Cabin', 'star', false, 'cabin'); }
    // a delve: its way in (the scrap is waiting down there too: the delve whose scrap it is)
    if (step.type === 'delve' || (step.type === 'collect' && step.kind === 'scrap')) {
      const D = step.type === 'delve' ? DELVES[step.id] : Object.values(DELVES).find((q) => q.scrap === (step.item || 1));
      const d = D && L.delves && L.delves[D.id];
      if (d) add(d.door.x, d.door.y + 2.4, d.door.z, 'star', D.door.kind === 'sleigh' ? "Santa's sleigh" : step.type === 'delve' ? (D.door.open ? 'The frosted door' : D.door.kind === 'boat' ? 'The ice boat' : 'The cave') : 'Back down for the scrap', 'star', false, D.door.open);
    }
  }
  return out.map((v) => (v.inside ? viaDoor(g, v) : v));
}

export function nearestPresent(g) {
  const m = g.me && g.me.m; if (!m) return null; let best = null, bd = Infinity; const look = (x, y, z) => { const d = Math.hypot(x - m.x, z - m.z); if (d < bd) { bd = d; best = { x, y, z, d }; } };
  for (const p of g.L.presents) if (g.world_view.presentAlive.get(p.id)) look(p.x, p.y, p.z);
  for (const r of g.ents.values()) if (r.e && r.e.k === 'gift' && r.e.y < 60) look(r.e.x, r.e.y, r.e.z);
  return best;
}

// A place inside a walk-in building (Tinsel, the frosted door in the Toy Works): until you're in there too, the
// helper points at the building's doorway, so it never leads you to the outside of a wall.
function viaDoor(game, v) {
  const b = game.L.props.find((q) => q.open === v.inside), S = OPEN[v.inside], m = game.me && game.me.m;
  if (!b || !S || !m) return v;
  const In = game.interiorAt && game.interiorAt(m.x, m.z, m.y);
  if (In && In.id === 'in_' + v.inside) return v;
  const [x, z] = toWorld(b, 0, b.d / 2 + 1.4);
  return { ...v, x, z, y: b.y + S.doorH + 0.9, label: S.name + ': ' + v.label, npc: false, door: true };
}

// villagers with a new quest for you (the gold ! over their heads)
export function questGivers(game) {
  return game.L.npcs.filter((n) => game.ui.npcMarker(game, n.id) === '!').map((n) => ({ x: n.x, y: n.y + (n.tagH || 2.3), z: n.z, icon: 'talk', label: n.name, giver: true, npc: true, inside: n.inside })).map((v) => (v.inside ? viaDoor(game, v) : v));
}
