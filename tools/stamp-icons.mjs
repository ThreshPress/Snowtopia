// Phones only fetch an installed app's icon again when its address changes (Chrome 144 and later never looks at the
// picture itself), so every icon's address carries a stamp made from the picture: icons/icon-192.png?v=1a2b3c4d.
// Run by tools/brand-png.mjs; tests/icons.test.js fails if a picture changed and its stamp didn't.
//   node tools/stamp-icons.mjs
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
const CLIENT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../client');
export const FILES = ['manifest.webmanifest', 'index.html', 'sw.js'];
export const stampOf = (name) => createHash('sha256').update(fs.readFileSync(path.join(CLIENT, 'icons', name))).digest('hex').slice(0, 8);
export const stamped = (text) => text.replace(/icons\/((?:icon|apple|favicon)[\w-]*\.(?:png|svg))(?:\?v=\w+)?/g, (_, f) => `icons/${f}?v=${stampOf(f)}`);
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const f of FILES) {
    const p = path.join(CLIENT, f), was = fs.readFileSync(p, 'utf8'), now = stamped(was);
    if (now !== was) { fs.writeFileSync(p, now); console.log('stamped the icons in client/' + f); }
  }
}
