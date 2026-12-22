// Where your quests want you to go: each active quest step that has a place, as points in the world (with a
// height, so the on-screen helper can sit over them). Used by the map's quest marks and by the Guide.
import { QUESTS } from '../../../shared/content/quests.js';

export function questGoals(game, only) {
  const g = game, out = [], L = g.L, T = g.world.T;
  const col = new Set(g.profile.data.collected || []);
  for (const [qid, st] of Object.entries(g.quests || {})) {
    if (only && qid !== only) continue;
    const Q = QUESTS[qid]; if (!Q || st.done) continue;
    const step = Q.steps[st.step]; if (!step) continue;
    const add = (x, y, z, icon, label, mi, npc) => out.push({ x, y, z, icon, label, mi: mi || 'star', q: qid, qn: Q.name, npc }); // (mi: the map's icon)
    if (step.type === 'talk') { const n = L.npcs.find((q) => q.id === step.npc); if (n) add(n.x, n.y + 2.3, n.z, 'talk', n.name, 'star', true); }
    if (step.type === 'deliver') for (const id of step.npcs) if (!(st.got || []).includes(id)) { const n = L.npcs.find((q) => q.id === id); if (n) add(n.x, n.y + 2.3, n.z, 'cocoa', n.name, 'mug', true); }
    if (step.type === 'rescue') for (const c of L.collectibles) if (c.kind === 'calf' && !col.has(c.id)) add(c.x, c.y + 1.6, c.z, 'star', 'Lost calf', 'calf');
    if (step.type === 'collect' && step.kind === 'shard') for (const c of L.collectibles) if (c.kind === 'shard' && !(g.shards && g.shards.has(c.id))) add(c.x, c.y + 0.8, c.z, 'star', 'Star shard', 'gem');
    if (step.type === 'collect' && step.kind === 'snowflake') for (const c of L.collectibles) if (c.kind === 'snowflake' && !col.has(c.id)) add(c.x, c.y + 0.8, c.z, 'snowflake', 'Golden snowflake', 'flake');
    if (step.type === 'lightTree') add(0, T.heightAt(0, 0) + 7, 0, 'star', 'The Great Tree');
    if (step.type === 'hitTarget') for (const t of L.targets || []) add(t.x, (t.y ?? T.heightAt(t.x, t.z)) + 2, t.z, 'ball', 'Practice snowman');
    if (step.type === 'freezeImp') for (const zz of L.impZones || []) add(zz.x, T.heightAt(zz.x, zz.z) + 1.6, zz.z, 'ball', 'Snow imps', 'bolt');
    // a delve: its door (the scrap is waiting down there too)
    if (step.type === 'delve' || (step.type === 'collect' && step.kind === 'scrap')) {
      const d = L.delves && L.delves[step.id || 'workshop'];
      if (d) add(d.door.x, d.door.y + 2.4, d.door.z, 'star', step.type === 'delve' ? 'The frosted door' : 'Back down for the scrap');
    }
  }
  return out;
}

// villagers with a new quest for you (the gold ! over their heads)
export function questGivers(game) {
  return game.L.npcs.filter((n) => game.ui.npcMarker(game, n.id) === '!').map((n) => ({ x: n.x, y: n.y + 2.3, z: n.z, icon: 'talk', label: n.name, giver: true, npc: true }));
}
