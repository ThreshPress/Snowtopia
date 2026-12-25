import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { FILES, stamped } from '../tools/stamp-icons.mjs';

const read = (f) => fs.readFileSync(new URL('../client/' + f, import.meta.url), 'utf8');

test('icons: every address carries the stamp of the picture as it is now, so installed apps notice a new one', () => {
  for (const f of FILES) assert.equal(read(f), stamped(read(f)), `client/${f}: run node tools/stamp-icons.mjs`);
  const m = JSON.parse(read('manifest.webmanifest'));
  assert.ok(m.icons.length >= 4 && m.icons.every((i) => /\?v=[0-9a-f]{8}$/.test(i.src)), JSON.stringify(m.icons));
  assert.match(read('index.html'), /rel="apple-touch-icon" href="icons\/apple-touch-icon\.png\?v=[0-9a-f]{8}"/);
});
