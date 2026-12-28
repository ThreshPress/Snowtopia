// The game is called Snowball Kingdom (since v0.48). The old name lives on only in places nobody sees (save keys, codes, the web address),
// and those must not change, or people would lose their progress.
import test from 'node:test'; import assert from 'node:assert'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import * as chars from '../shared/content/characters.js'; import * as items from '../shared/content/items.js'; import * as quests from '../shared/content/quests.js'; import * as prog from '../shared/content/progression.js';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const walk = (d) => fs.readdirSync(path.join(root, d), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(d + '/' + e.name) : [d + '/' + e.name]));

test('nothing anybody reads still has the old name, or the yeti\'s', () => {
  const said = JSON.stringify([chars, items, quests, prog], (k, v) => (v instanceof Set || v instanceof Map ? [...v] : typeof v === 'function' ? String(v) : v));
  assert.ok(!/Snowtopia|Flurr/.test(said), (said.match(/.{40}(Snowtopia|Flurr).{40}/) || [])[0]);
  for (const f of [...walk('client/js'), ...walk('shared'), ...walk('server'), 'client/index.html', 'client/manifest.webmanifest', 'client/css/game.css', 'client/sw.js']) {
    if (!/\.(js|html|css|webmanifest)$/.test(f)) continue;
    const t = read(f), m = t.match(/.{0,40}Snowtopian?\b.{0,40}/); assert.ok(!m, f + ': ' + (m && m[0]));
  }
  assert.match(read('client/index.html'), /<title>Snowball Kingdom<\/title>/);
  assert.equal(JSON.parse(read('client/manifest.webmanifest')).name, 'Snowball Kingdom'); assert.ok(JSON.parse(read('client/manifest.webmanifest')).short_name.length <= 12, 'fits under an icon');
});

test('but what keeps people\'s progress and codes is as it was', () => {
  const js = walk('client/js').filter((f) => f.endsWith('.js')).map(read).join('\n'), shop = read('server/shop.js');
  for (const k of ["'snowtopia.", 'SNOW1']) assert.ok(js.includes(k), k);
  for (const k of ['snowtopia pack code v1:', 'snowtopia payment v1:']) assert.ok(shop.includes(k), k);
  assert.ok(Object.values(chars.CHARACTERS).some((c) => c.id === 'flurry' && c.name === 'Tumble'), 'the yeti people already play as');
});
