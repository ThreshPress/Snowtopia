// Generates PWA icons from an SVG (uses `sharp` if available: `npm i -D sharp`).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const svg = (pad) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a5bd0"/><stop offset="1" stop-color="#14204a"/></linearGradient></defs>
<rect width="512" height="512" rx="${pad ? 0 : 110}" fill="url(#g)"/>
<g transform="translate(256 262) scale(${pad ? 0.72 : 0.9})">
<circle r="150" fill="#f4f8ff"/><circle r="150" fill="none" stroke="#bfe0ff" stroke-width="14"/>
<path d="M-60 -40c30-26 70-26 100 4M-80 50c40 30 100 30 140-10" stroke="#cfe2fb" stroke-width="18" fill="none" stroke-linecap="round"/>
<g stroke="#ff4d6d" stroke-width="22" stroke-linecap="round"><path d="M0 -205v-30M0 205v30M-205 0h-30M205 0h30"/></g>
<circle cx="-45" cy="-20" r="16" fill="#1d2433"/><circle cx="45" cy="-20" r="16" fill="#1d2433"/>
<path d="M-48 40q48 38 96 0" stroke="#1d2433" stroke-width="14" fill="none" stroke-linecap="round"/>
<circle cx="-85" cy="22" r="18" fill="#ff9fb4"/><circle cx="85" cy="22" r="18" fill="#ff9fb4"/>
</g></svg>`;
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
let sharp;
try { sharp = require(fs.existsSync('/opt/npm-tools/node_modules/sharp') ? '/opt/npm-tools/node_modules/sharp' : 'sharp'); } catch (e) { console.log('sharp not installed: writing SVG only'); }
const out = path.join(ROOT, 'client/icons');
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, 'icon.svg'), svg(false));
if (sharp) {
  await sharp(Buffer.from(svg(false))).resize(192, 192).png().toFile(path.join(out, 'icon-192.png'));
  await sharp(Buffer.from(svg(false))).resize(512, 512).png().toFile(path.join(out, 'icon-512.png'));
  await sharp(Buffer.from(svg(true))).resize(512, 512).png().toFile(path.join(out, 'icon-maskable-512.png'));
  console.log('icons written to client/icons');
}
