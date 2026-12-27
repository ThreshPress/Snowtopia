// Snowtopia server: serves the game and hosts authoritative multiplayer rooms.
// One Node process, zero npm dependencies. Start with `npm start` (PORT env var supported).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { acceptUpgrade } from './ws.js';
import { RoomManager } from './rooms.js';
import { Shop } from './shop.js';
import { VERSION } from '../shared/constants.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MOUNTS = [['/shared/', path.join(ROOT, 'shared')], ['/assets/', path.join(ROOT, 'assets')], ['/', path.join(ROOT, 'client')]];
const TYPES = { '.woff2': 'font/woff2', '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8' };
const COMPRESS = new Set(['.html', '.js', '.css', '.json', '.webmanifest', '.svg', '.txt', '.mjs', '.gltf']);
const cache = new Map();

function resolveFile(urlPath) {
  let p;
  try { p = decodeURIComponent(urlPath.split('?')[0]); } catch (e) { return null; }
  if (p.includes('\0')) return null;
  if (p === '/') p = '/index.html';
  for (const [prefix, dir] of MOUNTS) {
    if (!p.startsWith(prefix)) continue;
    const file = path.normalize(path.join(dir, p.slice(prefix.length)));
    if (!file.startsWith(dir)) return null;
    return file;
  }
  return null;
}

function load(file) {
  const st = fs.statSync(file);
  const hit = cache.get(file);
  if (hit && hit.mtime === st.mtimeMs) return hit;
  let body = fs.readFileSync(file);
  // (the link preview and the app's description say "no purchases": not once there's a Family Pack for sale)
  if (shop.on && /(index\.html|\.webmanifest)$/.test(file)) body = Buffer.from(body.toString('utf8').replace(/no purchases/gi, (m) => (m[0] === 'N' ? 'Free to play' : 'free to play')));
  const ext = path.extname(file).toLowerCase();
  const entry = { mtime: st.mtimeMs, body, ext, etag: '"' + crypto.createHash('sha1').update(body).digest('base64').slice(0, 16) + '"' };
  if (COMPRESS.has(ext) && body.length > 512) { entry.br = zlib.brotliCompressSync(body); entry.gz = zlib.gzipSync(body); }
  cache.set(file, entry);
  return entry;
}

// index.html with og:image made absolute for the address it was asked for (Render sets x-forwarded-proto)
const hosted = new Map();
function withHost(e, req) {
  const host = String(req.headers.host).replace(/[^a-zA-Z0-9.:-]/g, ''), proto = req.headers['x-forwarded-proto'] === 'https' ? 'https' : 'http';
  const key = proto + '://' + host + '|' + e.etag;
  let h = hosted.get(key);
  if (!h) {
    const html = e.body.toString('utf8');
    if (!html.includes('content="icons/social.jpg"')) return e;
    const body = Buffer.from(html.replace('content="icons/social.jpg"', `content="${proto}://${host}/icons/social.jpg"`));
    h = { ...e, body, etag: '"' + crypto.createHash('sha1').update(body).digest('base64').slice(0, 16) + '"', br: zlib.brotliCompressSync(body), gz: zlib.gzipSync(body) };
    if (hosted.size > 8) hosted.clear();
    hosted.set(key, h);
  }
  return h;
}

const shop = new Shop(); // (off unless it's been set up: docs/SELLING.md)
const rooms = new RoomManager({ shop });

const server = http.createServer((req, res) => {
  const url = req.url || '/';
  if (url === '/healthz') { res.writeHead(200, { 'content-type': 'text/plain' }); return res.end('ok'); }
  if (url.startsWith('/api/status')) {
    res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    return res.end(JSON.stringify({ ok: true, version: VERSION, ...rooms.stats(), shop: shop.info() }));
  }
  if (shop.handle(req, res, (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket.remoteAddress)) return;
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
  const file = resolveFile(url);
  if (!file || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404, { 'content-type': 'text/plain' }); return res.end('Not found'); }
  let e;
  try { e = load(file); } catch (err) { res.writeHead(500); return res.end(); }
  // the page's link-preview picture needs a full address (messaging apps don't follow relative ones)
  if (e.ext === '.html' && req.headers.host) e = withHost(e, req);
  const headers = {
    'content-type': TYPES[e.ext] || 'application/octet-stream', etag: e.etag, 'cache-control': 'no-cache',
    'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'permissions-policy': 'camera=(), microphone=(), geolocation=()',
  };
  if (req.headers['if-none-match'] === e.etag) { res.writeHead(304, headers); return res.end(); }
  const ae = req.headers['accept-encoding'] || '';
  let body = e.body;
  if (e.br && /\bbr\b/.test(ae)) { body = e.br; headers['content-encoding'] = 'br'; }
  else if (e.gz && /\bgzip\b/.test(ae)) { body = e.gz; headers['content-encoding'] = 'gzip'; }
  if (e.br) headers.vary = 'accept-encoding';
  headers['content-length'] = body.length;
  res.writeHead(200, headers);
  res.end(req.method === 'HEAD' ? undefined : body);
});

server.on('upgrade', (req, socket, head) => {
  if (!(req.url || '').startsWith('/ws')) { socket.destroy(); return; }
  const c = acceptUpgrade(req, socket, head);
  if (c) rooms.connect(c);
});

const PORT = +process.env.PORT || 3000;
server.listen(PORT, () => console.log(`Snowtopia v${VERSION} listening on http://localhost:${PORT}`));

const shutdown = () => { console.log('Shutting down'); rooms.stop(); shop.stop(); server.close(() => process.exit(0)); setTimeout(() => process.exit(0), 3000).unref(); };
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

export { server, rooms, shop };
