// The game's pages on their own, in a folder any plain web host can serve (v0.47): `node tools/site.mjs https://the-server.example`
// writes them to site/. Plain hosting never sleeps, so nobody's first visit waits for the game's server to wake: the game opens at
// once, and playing together joins in when the server's up. The server needs SITE_URL set to wherever this ends up.
// No dependencies, so a host with Node can run it as its build step (docs/DEPLOYMENT.md, "Pages that never sleep").
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { ROOT, Pack } from '../server/pack.js';

const home = String(process.argv[2] || process.env.GAME_SERVER || '').replace(/\/+$/, ''), OUT = path.join(ROOT, process.argv[3] || 'site');
if (!/^https?:\/\/[^\s"'<>]+$/.test(home)) { console.error('Where\'s the game\'s server? node tools/site.mjs https://snowtopia.onrender.com'); process.exit(1); }
const pack = new Pack(); if (!pack.on) { console.error('client/pack is out of date: run npm run build:web first'); process.exit(1); }
const mine = String(process.env.RENDER_EXTERNAL_URL || process.env.SITE_URL || '').replace(/\/+$/, '');
fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(path.join(OUT, 'css'), { recursive: true });
for (const d of ['img', 'fonts', 'icons']) fs.cpSync(path.join(ROOT, 'client', d), path.join(OUT, d), { recursive: true });
fs.copyFileSync(path.join(ROOT, 'client/manifest.webmanifest'), path.join(OUT, 'manifest.webmanifest'));
if (fs.existsSync(path.join(ROOT, 'assets'))) fs.cpSync(path.join(ROOT, 'assets'), path.join(OUT, 'assets'), { recursive: true, filter: (f) => !/brand/.test(path.relative(ROOT, f)) });
fs.writeFileSync(path.join(OUT, 'app.js'), zlib.brotliDecompressSync(pack.br['app.js'])); fs.writeFileSync(path.join(OUT, 'css/pack.css'), zlib.brotliDecompressSync(pack.br['game.css']));
let html = pack.page(fs.readFileSync(path.join(ROOT, 'client/index.html'), 'utf8')).replace('<meta name="application-name"', `<meta name="game-server" content="${home}">\n<link rel="preconnect" href="${home}">\n<meta name="application-name"`);
if (mine) html = html.replace('content="icons/social.jpg"', `content="${mine}/icons/social.jpg"`);
fs.writeFileSync(path.join(OUT, 'index.html'), html); fs.writeFileSync(path.join(OUT, 'sw.js'), pack.worker(fs.readFileSync(path.join(ROOT, 'client/sw.js'), 'utf8'), html));
console.log('wrote ' + path.relative(ROOT, OUT) + '/, playing on ' + home);
