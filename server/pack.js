// The website in one piece (v0.47). The game is about 170 small files of code; asking for them one after another took a phone
// longer than anything else did. `npm run build:web` joins them up into client/pack/ (squeezed already, so the server never
// has to: Render's free machine would need half a minute). The result is kept in git, because the server has no build step.
//
// It can't go stale: pack.json holds a stamp of every source file it was made from, and if the stamp doesn't match (you've
// changed something since) the server quietly serves the separate files instead. So does any page opened with ?test.
//
// The saved copy (client/sw.js): everything the title screen needs, under a name made from what's in it. A changed file
// means a new name, which is how a phone finds out there's something newer; there's no number to remember to change.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DIR = path.join(ROOT, 'client/pack');
const sha = (b, n = 10) => crypto.createHash('sha1').update(b).digest('hex').slice(0, n);
const JS = '<script type="module" src="js/main.js"></script>', CSS = '<link rel="stylesheet" href="css/game.css">';
// what the title screen needs besides the page, the code and the styles
const ALSO = ['fonts/fredoka.woff2', 'img/title-wide.jpg', 'img/title-tall.jpg', 'img/faces.webp', 'manifest.webmanifest', 'icons/favicon.svg'];

// a stamp of all the code and the styles, as they are now
export function stamp() {
  const h = crypto.createHash('sha1');
  const walk = (dir) => { for (const e of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) { const p = dir + '/' + e.name; if (e.isDirectory()) walk(p); else if (/\.(js|css)$/.test(e.name)) h.update(p + '\n').update(fs.readFileSync(path.join(ROOT, p))); } };
  walk('client/js'); walk('client/css'); walk('shared'); h.update(fs.readFileSync(path.join(ROOT, 'assets/manifest.json'))); return h.digest('hex').slice(0, 16);
}

export class Pack {
  constructor() {
    this.on = false; try { const m = JSON.parse(fs.readFileSync(path.join(DIR, 'pack.json'), 'utf8')); if (m.stamp !== stamp()) return; this.v = m.v; this.br = { 'app.js': fs.readFileSync(path.join(DIR, 'app.js.br')), 'game.css': fs.readFileSync(path.join(DIR, 'game.css.br')) }; this.on = true; } catch (e) { /* (not built: the separate files do) */ }
  }
  // the page, asking for the joined-up files by names that change when they do (so a browser may keep them for good)
  page(html) {
    const js = 'app.js?v=' + this.v['app.js'], css = 'css/pack.css?v=' + this.v['game.css'];
    return html.replace(CSS, `<link rel="modulepreload" href="${js}">\n<link rel="stylesheet" href="${css}">`).replace(JS, `<script type="module" src="${js}"></script>`);
  }
  // one of ours? -> { ext, br, etag }
  file(p) { const k = p === '/app.js' ? 'app.js' : p === '/css/pack.css' ? 'game.css' : null; return k && this.on ? { ext: path.extname(k), br: this.br[k], etag: '"' + this.v[k] + '"', keep: true, get body() { return zlib.brotliDecompressSync(this.br); } } : null; }
  // the service worker, told what to save (html: the page exactly as it goes out)
  worker(js, html) {
    const read = (f) => fs.readFileSync(path.join(ROOT, 'client', f)), named = (f) => { const m = new RegExp(f.replace(/[.]/g, '\\.') + '\\?v=[0-9a-f]+').exec(html); return m ? m[0] : f; };
    const shell = ['./', 'app.js?v=' + this.v['app.js'], 'css/pack.css?v=' + this.v['game.css'], ...ALSO.map(named)], h = crypto.createHash('sha1').update(html).update(js); for (const f of ALSO) h.update(read(f));
    return js.replace("const CACHE = 'snowtopia', SHELL = null;", () => `const CACHE = 'snowtopia-${h.digest('hex').slice(0, 12)}', SHELL = ${JSON.stringify(shell)};`);
  }
}
export { sha };
