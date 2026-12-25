// Sky-high presents (v0.38). Santa's sleigh went over a bump on the way in and ten golden presents fell out, and every
// one of them landed on top of something much too tall to jump on. They're what building is for: stand at the bottom,
// tap, and steps build themselves to the top. Three of them are too tall even for that, so there's a lower stack next
// door (`via`): steps up to that one, then a bridge across.
//   h: how tall the stack is (a double jump gets about 4.5 m), v: 0 giant sweets, 1 giant snowballs, 2 rock
export const STACK_R = 1.7;
export const SKY = [
  { id: 'sky_shop', name: 'the Toy Shop sweets', x: 40.5, z: 13, h: 6.0, v: 0 },
  { id: 'sky_path', name: 'the Forest Road snowballs', x: -46, z: -14.5, h: 6.6, v: 1 },
  { id: 'sky_forest', name: 'the Two Towers', x: -62, z: -38, h: 10.2, v: 2, via: { x: -52.5, z: -40.5, h: 7.8, v: 2 } },
  { id: 'sky_pines', name: 'the Deep Pines sweets', x: -98, z: 48, h: 7.8, v: 0 },
  { id: 'sky_hamlet', name: 'the Hamlet snowballs', x: -53.5, z: 46.5, h: 6.3, v: 1 },
  { id: 'sky_meadow', name: 'the Meadow Towers', x: 112, z: 78, h: 10.2, v: 1, via: { x: 102.5, z: 81, h: 8.3, v: 1 } },
  { id: 'sky_lake', name: 'the Lakeside sweets', x: 104, z: 40, h: 8.4, v: 0 },
  { id: 'sky_road', name: 'the Keep Road rock', x: 62, z: 71, h: 9.0, v: 2 },
  { id: 'sky_south', name: 'the Far South sweets', x: -61.5, z: 117.5, h: 10.2, v: 0, via: { x: -71, z: 115, h: 9.0, v: 0 } },
  { id: 'sky_north', name: 'the North Rock', x: 87.5, z: -74, h: 8.8, v: 2 },
];
export const SKY_IDS = SKY.map((s) => s.id);
export const skyCount = (has) => SKY_IDS.reduce((n, id) => n + (has(id) ? 1 : 0), 0);
export const SKY_REWARD = { xp: 70, coins: 25 };
export const SKY_MILESTONES = {
  3: { cosmetic: 'title_builder', xp: 60, why: 'Three sky-high presents! Title: Snow Architect' },
  6: { cosmetic: 'scarf_sky', xp: 120, why: 'Six sky-high presents! Sky-High Scarf' },
  10: { cosmetic: 'hat_goldhat', xp: 300, why: 'Every sky-high present! Golden Builder Helmet' },
};
