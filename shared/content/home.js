// The family cabin (v0.28): what can stand where, and what it costs. Coins only ever come from playing; nothing
// here costs real money and nothing changes how strong anyone is. The first of each spot's choices is free and
// already there. Spots sit in the cabin's own coordinates (shared/world/interiors.js, OPEN.cabin has the same
// footprints for bumping into); the models are in client/js/assets/procedural/furniture.js, by the same ids.
export const HOME_SPOTS = [
  { id: 'rug', name: 'Rug', x: 0, z: -1.3, r: 1.7, items: ['rug_red', 'rug_flake', 'rug_rainbow', 'rug_paw'] },
  { id: 'sofa', name: 'Sofa', x: 0, z: 0.9, w: 2.6, d: 1.0, h: 0.8, rot: Math.PI, items: ['sofa_plain', 'sofa_candy', 'sofa_cloud'] },
  { id: 'bed', name: 'Bed', x: -3.55, z: -2.5, w: 2.4, d: 1.7, h: 0.7, items: ['bed_quilt', 'bed_sleigh', 'bed_igloo'] },
  { id: 'corner', name: 'Corner', x: 3.85, z: -2.8, r: 0.8, h: 2.3, items: ['corner_tree', 'corner_globe', 'corner_penguin'] },
  { id: 'table', name: 'Table', x: 3.6, z: 1.3, r: 0.85, h: 0.8, items: ['table_plain', 'table_craft', 'table_feast'] },
  { id: 'play', name: 'Play corner', x: -3.6, z: 1.7, w: 2.0, d: 1.6, h: 0.5, items: ['play_blocks', 'play_train', 'play_slide'] },
  { id: 'wall', name: 'Wall', x: 2.35, z: -3.84, y: 1.75, items: ['wall_wreath', 'wall_maple', 'wall_aurora'] },
  { id: 'light', name: 'Lights', x: 0, z: 0, y: 3.0, items: ['light_lamp', 'light_stars', 'light_disco'] },
  { id: 'yard', name: 'Front yard', x: 3.7, z: 6.0, r: 0.8, h: 1.4, out: true, items: ['yard_mailbox', 'yard_snowfam', 'yard_deer'] },
];
const I = (id, name, price, desc) => [id, { id, name, price, desc, spot: HOME_SPOTS.find((s) => s.items.includes(id)).id }];
export const HOME_ITEMS = Object.fromEntries([
  I('rug_red', 'Cosy Red Rug', 0, 'It was here when you moved in'), I('rug_flake', 'Snowflake Rug', 60, 'Soft as fresh snow'), I('rug_rainbow', 'Aurora Rug', 120, 'All the colours of the night sky'), I('rug_paw', 'Yeti Paw Rug', 200, 'Thunderpaw stood still for ages for this'),
  I('sofa_plain', 'Comfy Sofa', 0, 'A bit squashy in the middle'), I('sofa_candy', 'Candy Cane Sofa', 140, 'Please don\'t lick it'), I('sofa_cloud', 'Cloud Sofa', 280, 'You may never get up again'),
  I('bed_quilt', 'Patchwork Bed', 0, 'With an extra blanket'), I('bed_sleigh', 'Sleigh Bed', 180, 'Dreams go faster in this one'), I('bed_igloo', 'Igloo Bed', 380, 'Surprisingly warm inside'),
  I('corner_tree', 'Little Tree', 0, 'Every cabin needs one'), I('corner_globe', 'Giant Snow Globe', 160, 'It\'s always snowing in there'), I('corner_penguin', 'Golden Penguin', 240, 'For champions of the lake'),
  I('table_plain', 'Cocoa Table', 0, 'Two mugs, always warm'), I('table_craft', 'Toymaker\'s Bench', 120, 'Nutmeg says goggles on'), I('table_feast', 'Gingerbread Feast', 220, 'The roof is the best bit'),
  I('play_blocks', 'Toy Box', 0, 'Blocks, mostly'), I('play_train', 'Toy Train', 200, 'It really goes round'), I('play_slide', 'Snow Slide', 260, 'Indoor sledding. Sort of'),
  I('wall_wreath', 'Holly Wreath', 0, 'Smells of pine'), I('wall_maple', 'Portrait of Maple', 90, 'She asked for her good side'), I('wall_aurora', 'Aurora Window', 300, 'The lights, day or night'),
  I('light_lamp', 'Iron Lantern', 0, 'Bjorn made it'), I('light_stars', 'Paper Stars', 130, 'Folded by the elves'), I('light_disco', 'Disco Snowball', 320, 'Everybody dance'),
  I('yard_mailbox', 'Mailbox', 0, 'For letters to Santa'), I('yard_snowfam', 'Snow Family', 110, 'They look a bit like you'), I('yard_deer', 'Light-up Reindeer', 240, 'You can see it from the green'),
]);
// where pets nap (cabin coordinates), and the five pieces of the old invitation over the fireplace
export const PET_BEDS = [[-1.75, -2.3, 0.7], [1.75, -2.3, -0.7], [-2.0, -0.6, 1.2], [2.0, -0.6, -1.2]];
export const homeDefault = () => Object.fromEntries(HOME_SPOTS.map((s) => [s.id, s.items[0]]));
