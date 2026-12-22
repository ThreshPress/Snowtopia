// Villagers, reacting snowmen and ambient wildlife (all client-side visuals).
import { CharacterView } from './CharacterView.js';
import { getLayout } from '../../../shared/world/layout.js';
import { LAKE } from '../../../shared/world/terrain.js';
import { Node } from '../engine/scene.js';
import { buildPet } from '../assets/procedural/items.js';
import { withQuality } from '../engine/geometry.js';
import { CHAR_Q } from './CharacterView.js';
import { ANIM } from '../../../shared/constants.js';
import { circle } from '../../../shared/world/colliders.js';

export class NPCs {
  constructor(game) {
    this.game = game;
    const L = getLayout();
    this.list = [];
    for (const n of L.npcs) {
      const v = new CharacterView(game, { char: n.model === 'snowman' ? 'frosty' : n.model === 'bear' ? 'flurry' : n.model === 'ginger' ? 'gingersnap' : 'jingle' }, { npc: { model: n.model, look: n.look } });
      game.scene.add(v.root);
      this.list.push({ def: n, v, yaw: n.rot, kind: 'npc' });
    }
    // reacting decorative snowmen
    for (const p of L.props.filter((q) => q.type === 'snowman' && q.react)) {
      const v = new CharacterView(game, { char: 'frosty', cos: { palette: p.v % 3, hat: ['hat_beanie', null, 'hat_santa', 'hat_tophat'][p.v % 4] } });
      game.scene.add(v.root);
      this.list.push({ def: { x: p.x, y: p.y, z: p.z, rot: p.rot, name: null }, v, yaw: p.rot, kind: 'snowman' });
    }
    // penguins that waddle up a hill and slide down to the lake
    this.penguins = [];
    for (let i = 0; i < 4; i++) {
      const v = new CharacterView(game, { char: 'waddles', cos: { palette: i % 3, hat: i === 2 ? 'hat_santa' : null } });
      v.root.setScale(0.55); game.scene.add(v.root);
      this.penguins.push({ v, t: i * 2.6 });
    }
    // reindeer in the pen
    this.deer = [];
    const deerGeo = game.assets.cached('pet:calf', () => withQuality(CHAR_Q, () => buildPet('calf').smoothNormals(70)));
    for (let i = 0; i < 2; i++) { const n = new Node(deerGeo, game.mats.flat); n.setScale(2.1); game.scene.add(n); this.deer.push({ n, a: i * 3, t: 0 }); }
  }

  // (this.game is the app; the session is this.game.game)
  shown(d) { const G = this.game.game; return !d.show || !!(G && G.npcShown(d)); }
  // someone talked to a villager: Big Bjorn's chickadees pop out of his beard and chirp
  talked(id) {
    const e = this.list.find((q) => q.kind === 'npc' && q.def.id === id);
    if (!e || e.def.model !== 'bjorn') return;
    const d = e.def, E = this.game.effects, fx = Math.sin(e.yaw), fz = Math.cos(e.yaw);
    for (let i = 0; i < 2; i++) {
      const sx = i ? 0.25 : -0.3, x = d.x + fx * 0.45 + Math.cos(e.yaw) * sx, y = d.y + 1.95 - i * 0.18, z = d.z + fz * 0.45 - Math.sin(e.yaw) * sx;
      for (let k = 0; k < 7; k++) E.glow.add(x, y, z, (Math.random() - 0.5) * 0.8 + fx * 0.6, 0.8 + Math.random() * 0.9, (Math.random() - 0.5) * 0.8 + fz * 0.6, 0.9, 0.05, k % 2 ? [1, 0.95, 0.7] : [1, 1, 1], { grav: 1.2, drag: 1.5 });
      setTimeout(() => this.game.game && this.game.audio.play('tink', { pos: [x, y, z], vol: 0.45, pitch: 2.1 + i * 0.25 }), 120 + i * 180);
      setTimeout(() => this.game.game && this.game.audio.play('tink', { pos: [x, y, z], vol: 0.35, pitch: 2.4 + i * 0.2 }), 260 + i * 180);
    }
  }
  dispose() { for (const e of this.list) if (e.col) { this.game.world.removeDynamic(e.col.id); e.col = null; } }

  update(dt, player) {
    const T = this.game.world.T;
    const px = player ? player.x : 0, pz = player ? player.z : 0, py = player ? player.y : 0;
    for (const e of this.list) {
      const d = e.def;
      const dx = px - d.x, dz = pz - d.z, dist = Math.hypot(dx, dz);
      // (villagers inside a building only show from close by: from further off the walls hide them anyway; and
      // nobody on the ground shows to someone up in a delve)
      const shown = e.kind !== 'npc' || this.shown(d);
      const vis = shown && dist < (d.inside ? 24 : d.tagH > 4 ? 120 : 90) && Math.abs(py - d.y) < 60;
      e.v.root.visible = vis;
      // a villager who only turns up later (d.noCol) is solid only once they're there for you
      if (d.noCol && e.kind === 'npc' && !!e.col !== shown) {
        if (shown) { e.col = circle(d.x, d.z, d.tagH > 4 ? 1.6 : 0.75, d.y - 1, d.y + (d.tagH || 2.3), { npc: d.id }); this.game.world.addDynamic(e.col); }
        else { this.game.world.removeDynamic(e.col.id); e.col = null; }
      }
      if (!vis) continue;
      let want = d.rot;
      if (dist < 7) want = Math.atan2(dx, dz);
      let dy = want - e.yaw; while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2;
      e.yaw += dy * Math.min(1, dt * 3);
      if (e.kind === 'snowman' && dist < 6 && !e.waved) { e.v.playEmote(0); e.waved = true; }
      if (dist > 10) e.waved = false;
      // (they watch you go by: head and eyes follow you while you're close)
      e.v.update(dt, { look: dist < 10 && player ? [px, (player.y || d.y) + 1.3, pz] : null, x: d.x, y: d.y, z: d.z, yaw: e.yaw, pitch: 0, speed: 0, grounded: true, anim: ANIM.idle, flags: 0, warmth: 1 });
    }
    // penguins: path from hill top to lake
    const top = [130, -16], bottom = [108, -6];
    for (const p of this.penguins) {
      p.t += dt;
      const cyc = (p.t % 12) / 12;
      let x, z, anim, yaw, speed;
      if (cyc < 0.65) { const u = cyc / 0.65; x = bottom[0] + (top[0] - bottom[0]) * u; z = bottom[1] + (top[1] - bottom[1]) * u; anim = ANIM.walk; speed = 2.5; yaw = Math.atan2(top[0] - bottom[0], top[1] - bottom[1]); }
      else { const u = (cyc - 0.65) / 0.35; x = top[0] + (bottom[0] - top[0]) * u; z = top[1] + (bottom[1] - top[1]) * u; anim = ANIM.slide; speed = 8; yaw = Math.atan2(bottom[0] - top[0], bottom[1] - top[1]); }
      x += Math.sin(p.t * 0.3 + p.v.phase) * 2;
      p.v.root.visible = Math.hypot(px - x, pz - z) < 80;
      if (p.v.root.visible) p.v.update(dt, { x, y: T.heightAt(x, z), z, yaw, pitch: 0, speed, grounded: true, anim, flags: 0, warmth: 1 });
    }
    for (const d of this.deer) {
      d.t += dt; d.a += dt * 0.25;
      const x = 32 + Math.cos(d.a) * 3.2, z = -30 + Math.sin(d.a) * 3.2;
      d.n.setPos(x, T.heightAt(x, z) + Math.abs(Math.sin(d.t * 4)) * 0.05, z);
      d.n.setRot(0, Math.atan2(-Math.sin(d.a), Math.cos(d.a)), 0);
    }
    void LAKE;
  }
}
