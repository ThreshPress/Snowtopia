// Snowball Kingdom server: serves the game and hosts authoritative multiplayer rooms.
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
import { Pack } from './pack.js';
import { Tally } from './tally.js';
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
  if (COMPRESS.has(ext) && body.length > 512) squeeze(entry);
  cache.set(file, entry);
  return entry;
}

// (a light squeeze: these are small, and a full one takes a free machine seconds. The big files come squeezed already: pack.js)
function squeeze(e) { e.br = zlib.brotliCompressSync(e.body, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 } }); e.gz = zlib.gzipSync(e.body); return e; }
const tag = (b) => '"' + crypto.createHash('sha1').update(b).digest('base64').slice(0, 16) + '"';

// index.html as it goes out: og:image made absolute for the address it was asked for (Render sets x-forwarded-proto), and
// the code in one piece (pack.js) unless it's a test page. sw.js, told what to save.
const hosted = new Map();
function withHost(e, req, raw) {
  const host = String(req.headers.host || 'localhost').replace(/[^a-zA-Z0-9.:-]/g, ''), proto = req.headers['x-forwarded-proto'] === 'https' ? 'https' : 'http';
  const key = proto + '://' + host + '|' + e.etag + raw;
  let h = hosted.get(key);
  if (!h) {
    let html = e.body.toString('utf8').replace('content="icons/social.jpg"', `content="${proto}://${host}/icons/social.jpg"`);
    if (pack.on && !raw) html = pack.page(html);
    const body = Buffer.from(html);
    h = squeeze({ ...e, body, etag: tag(body) });
    if (hosted.size > 16) hosted.clear();
    hosted.set(key, h);
  }
  return h;
}
function worker(e, req) { if (!pack.on) return e; const page = withHost(load(path.join(ROOT, 'client/index.html')), req, false), k = 'sw|' + page.etag + e.etag; let h = hosted.get(k); if (!h) { const body = Buffer.from(pack.worker(e.body.toString('utf8'), page.body.toString('utf8'))); hosted.set(k, h = squeeze({ ...e, body, etag: tag(body) })); } return h; }

const tally = new Tally();
const shop = new Shop(); // (off unless it's been set up: docs/SELLING.md)
const rooms = new RoomManager({ shop });
const pack = new Pack(); if (!pack.on) console.log('[pack] serving the separate files (npm run build:web joins them up)');

// The pages can live somewhere else, somewhere that never sleeps (tools/site.mjs, docs/DEPLOYMENT.md): SITE_URL says where, and that
// address, and no other, may ask this server things from there.
const SITE = /^https?:\/\/[^\s"'<>]+$/.test(process.env.SITE_URL || '') ? new URL(process.env.SITE_URL).origin : '';
const cors = (req) => (SITE && req.headers.origin === SITE ? { 'access-control-allow-origin': SITE, 'access-control-allow-headers': 'content-type', 'access-control-allow-methods': 'GET, POST', 'access-control-max-age': '86400', vary: 'origin' } : {});

const server = http.createServer((req, res) => {
  const url = req.url || '/';
  if (url === '/healthz') { res.writeHead(200, { 'content-type': 'text/plain' }); return res.end('ok'); }
  if (url.startsWith('/api/status')) {
    res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store', ...cors(req) });
    return res.end(JSON.stringify({ ok: true, version: VERSION, ...rooms.stats(), shop: shop.info(), contact: shop.contact || undefined, site: SITE || undefined }));
  }
  const ip = (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket.remoteAddress;
  if (SITE && url.startsWith('/api/')) { for (const [k, v] of Object.entries(cors(req))) res.setHeader(k, v); if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); } }
  if (tally.handle(req, res, ip, () => shop.style()) || shop.handle(req, res, ip)) return;
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
  const joined = pack.file(url.split('?')[0]), file = joined ? null : resolveFile(url);
  if (!joined && (!file || !fs.existsSync(file) || fs.statSync(file).isDirectory())) { res.writeHead(404, { 'content-type': 'text/plain' }); return res.end('Not found'); }
  let e;
  try { e = joined || load(file); if (!joined && file.endsWith('index.html')) e = withHost(e, req, /[?&]test/.test(url)); else if (!joined && file === path.join(ROOT, 'client/sw.js')) e = worker(e, req); } catch (err) { console.error(err); res.writeHead(500); return res.end(); }
  const headers = {
    'content-type': TYPES[e.ext] || 'application/octet-stream', etag: e.etag, 'cache-control': e.keep && /[?&]v=/.test(url) ? 'public, max-age=31536000, immutable' : 'no-cache',
    'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'permissions-policy': 'camera=(), microphone=(), geolocation=()',
  };
  if (req.headers['if-none-match'] === e.etag) { res.writeHead(304, headers); return res.end(); }
  const ae = req.headers['accept-encoding'] || '';
  let body;
  if (e.br && /\bbr\b/.test(ae)) { body = e.br; headers['content-encoding'] = 'br'; }
  else if (e.gz && /\bgzip\b/.test(ae)) { body = e.gz; headers['content-encoding'] = 'gzip'; }
  else body = e.body;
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
server.listen(PORT, () => console.log(`Snowball Kingdom v${VERSION} listening on http://localhost:${PORT}`));

const shutdown = () => { console.log('Shutting down'); rooms.stop(); shop.stop(); tally.stop().then(() => server.close(() => process.exit(0))); setTimeout(() => process.exit(0), 3000).unref(); };
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

export { server, rooms, shop, tally };
