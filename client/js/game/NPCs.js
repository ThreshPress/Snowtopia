// Villagers, reacting snowmen and ambient wildlife (all client-side visuals).
import { CharacterView } from './CharacterView.js';
import { getLayout } from '../../../shared/world/layout.js';
import { LAKE } from '../../../shared/world/terrain.js';
import { ANIM } from '../../../shared/constants.js';
import { circle } from '../../../shared/world/colliders.js';
import { Maple } from './Maple.js';
import { DECK } from '../assets/procedural/sled.js';

export class NPCs {
  constructor(game) {
    this.game = game;
    const L = getLayout(), here = (x, z) => Math.hypot(x, z - 10); // (the village square first)
    this.list = []; this.jobs = []; // (jobs: who's still to be made. Two dozen villagers were a third of the loading time: `fill`)
    const later = (e, info, opts, d) => { e.v = null; this.jobs.push({ e, info, opts, d }); return e; };
    for (const n of L.npcs) {
      if (n.herd) continue; // (Pip has four legs: HerdView draws him)
      this.list.push(later({ def: n, yaw: n.rot, kind: 'npc' }, { char: n.model === 'snowman' ? 'frosty' : n.model === 'bear' ? 'flurry' : n.model === 'ginger' ? 'gingersnap' : n.model === 'jack' ? 'jack' : 'jingle' }, { npc: { model: n.model, look: n.look } }, here(n.x, n.z) + (n.show ? 1000 : 0)));
    }
    // reacting decorative snowmen
    for (const p of L.props.filter((q) => q.type === 'snowman' && q.react)) {
      this.list.push(later({ def: { x: p.x, y: p.y, z: p.z, rot: p.rot, name: null }, yaw: p.rot, kind: 'snowman' }, { char: 'frosty', cos: { palette: p.v % 3, hat: ['hat_beanie', null, 'hat_santa', 'hat_tophat'][p.v % 4] } }, {}, here(p.x, p.z)));
    }
    const mp = L.props.find((q) => q.type === 'moose'); this.maple = mp ? new Maple(game, mp) : null; // (Bjorn's moose)
    // penguins that waddle up a hill and slide down to the lake
    this.penguins = [];
    for (let i = 0; i < 4; i++) {
      this.penguins.push(later({ t: i * 2.6, small: 0.55 }, { char: 'waddles', cos: { palette: i % 3, hat: i === 2 ? 'hat_santa' : null } }, {}, 120));
    }
    this.jobs.sort((a, b) => a.d - b.d); if (/[?&]test/.test(location.search) && !/[?&]slowly/.test(location.search)) this.fill(1e9); // (test scripts get everybody at once)
  }

  // Makes the rest of the villagers behind the scenes, a few milliseconds a frame, nearest the square first
  fill(ms) {
    const t0 = performance.now(); while (this.jobs.length) { const j = this.jobs[0]; j.it ||= CharacterView.bitByBit(this.game, j.info, j.opts); const r = j.it.next(); if (r.done) { this.jobs.shift(); this.arrive(j.e, r.value); } if (performance.now() - t0 >= ms) return; }
  }
  arrive(e, v) { e.v = v; if (e.small) v.root.setScale(e.small); v.root.visible = false; this.game.scene.add(v.root); }
  // (you're right by somebody who isn't made yet: now, then)
  now(e) { const i = this.jobs.findIndex((j) => j.e === e); if (i < 0) return; const [j] = this.jobs.splice(i, 1); let r = { done: false }; j.it ||= CharacterView.bitByBit(this.game, j.info, j.opts); while (!r.done) r = j.it.next(); this.arrive(e, r.value); }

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
    if (this.maple) this.maple.update(dt, px, py, pz);
    for (const e of this.list) {
      const d = e.def;
      const dx = px - d.x, dz = pz - d.z, dist = Math.hypot(dx, dz);
      // (villagers inside a building only show from close by: from further off the walls hide them anyway; and
      // nobody on the ground shows to someone up in a delve)
      const shown = e.kind !== 'npc' || this.shown(d);
      const vis = shown && dist < (d.inside ? 24 : d.tagH > 4 ? 120 : 90) && Math.abs(py - d.y) < 60;
      if (!e.v && vis && dist < 26 && this.game.game) this.now(e); if (e.v) e.v.root.visible = vis;
      // a villager who only turns up later (d.noCol) is solid only once they're there for you
      if (d.noCol && e.kind === 'npc' && !!e.col !== shown) {
        if (shown) { e.col = circle(d.x, d.z, d.tagH > 4 ? 1.6 : 0.75, d.y - 1, d.y + (d.tagH || 2.3), { npc: d.id }); this.game.world.addDynamic(e.col); }
        else { this.game.world.removeDynamic(e.col.id); e.col = null; }
      }
      if (!vis || !e.v) continue;
      let want = d.rot;
      if (dist < 7) want = Math.atan2(dx, dz);
      let dy = want - e.yaw; while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2;
      e.yaw += dy * Math.min(1, dt * 3);
      if (e.kind === 'snowman' && dist < 6 && !e.waved) { e.v.playEmote(0); e.waved = true; }
      if (dist > 10) e.waved = false;
      // (they watch you go by: head and eyes follow you while you're close)
      if (d.sit) { let o = e.yaw - d.rot; while (o > Math.PI) o -= Math.PI * 2; while (o < -Math.PI) o += Math.PI * 2; e.yaw = d.rot + Math.max(-0.5, Math.min(0.5, o)); } // (Jack, in his chair: he can't turn right round)
      e.v.update(dt, { look: dist < 10 && player ? [px, (player.y || d.y) + 1.3, pz] : null, x: d.x, y: d.y + (d.sit ? d.sit - DECK : 0), z: d.z, yaw: e.yaw, pitch: 0, speed: 0, grounded: true, chair: !!d.sit, anim: d.sit ? ANIM.sled : ANIM.idle, flags: 0, warmth: 1 });
    }
    // penguins: path from hill top to lake
    const top = [130, -16], bottom = [108, -6];
    for (const p of this.penguins) {
      p.t += dt; if (!p.v) continue;
      const cyc = (p.t % 12) / 12;
      let x, z, anim, yaw, speed;
      if (cyc < 0.65) { const u = cyc / 0.65; x = bottom[0] + (top[0] - bottom[0]) * u; z = bottom[1] + (top[1] - bottom[1]) * u; anim = ANIM.walk; speed = 2.5; yaw = Math.atan2(top[0] - bottom[0], top[1] - bottom[1]); }
      else { const u = (cyc - 0.65) / 0.35; x = top[0] + (bottom[0] - top[0]) * u; z = top[1] + (bottom[1] - top[1]) * u; anim = ANIM.slide; speed = 8; yaw = Math.atan2(bottom[0] - top[0], bottom[1] - top[1]); }
      x += Math.sin(p.t * 0.3 + p.v.phase) * 2;
      p.v.root.visible = Math.hypot(px - x, pz - z) < 80;
      if (p.v.root.visible) p.v.update(dt, { x, y: T.heightAt(x, z), z, yaw, pitch: 0, speed, grounded: true, anim, flags: 0, warmth: 1 });
    }
    void LAKE;
  }
}
