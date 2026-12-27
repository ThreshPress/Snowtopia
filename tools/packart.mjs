// Takes the Family Pack's picture (client/img/pack.jpg) from the real models, in the real village. Run it with the server up
// (node server/index.js) whenever a hat, a pet or a character changes:
//   node tools/packart.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), require = createRequire(import.meta.url);
let pw; for (const p of ['playwright', '/opt/npm-tools/node_modules/playwright']) { try { pw = require(p); break; } catch (e) { /* next */ } }
if (!pw) { console.error('Install Playwright first'); process.exit(1); }
const opts = { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }; if (fs.existsSync('/usr/bin/google-chrome')) opts.executablePath = '/usr/bin/google-chrome';
const b = await pw.chromium.launch(opts), p = await (await b.newContext({ viewport: { width: 1440, height: 1080 } })).newPage(); p.on('pageerror', (e) => console.log('ERR', e.message));
await p.addInitScript(() => Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 8 }));
await p.goto((process.argv[2] || 'http://localhost:3000') + '/?test&solo&ph=' + (process.argv[3] || '0.8')); await p.waitForFunction(() => window.__snowtopia, null, { timeout: 180000 });
await p.evaluate(async () => {
  const a = window.__snowtopia, { CharacterView, makePetNode } = await import('/js/game/CharacterView.js'), { ANIM } = await import('/shared/constants.js'); a.hold = true; a.renderer.scale = 1; document.getElementById('ui').style.display = 'none'; a.menuView('none'); a.menuPhase = +(new URLSearchParams(location.search).get('ph') || 0.8); a.titleScene.show = () => {}; a.titleScene.update = () => {}; a.titleScene.hide();
  const O = [-0.9, 19.5], put = (n, x, z, r) => { const X = O[0] + x, Z = O[1] + z; n.setPos(X, a.world.groundAt(X, Z, 60).y, Z); n.setRot(0, r, 0); }, cast = [];
  for (const [char, hat, scarf, x, z, r, pal] of [['jingle', 'hat_gingerhouse', 'scarf_ginger', -0.52, 0.1, 0.1, 0], ['waddles', 'hat_train', 'scarf_toymaker', 0.62, 0.05, -0.12, 0], ['frosty', 'hat_mug', 'scarf_toymaker', -1.72, -0.55, 0.36, 0], ['gingersnap', 'hat_drum', 'scarf_ginger', 1.78, -0.45, -0.4, 0]]) { const v = new CharacterView(a, { char, cos: { hat, scarf, palette: pal } }); v.loBuild = null; a.scene.add(v.root); cast.push([v, O[0] + x, O[1] + z, r]); }
  for (const [id, x, z, r] of [['crumb', 0.02, 1.15, 0.25], ['truffle', 1.32, 0.95, -0.35]]) { const n = makePetNode(a, id); a.scene.add(n); put(n, x, z, r); }
  const y = a.world.groundAt(O[0], O[1], 60).y, r0 = a.render.bind(a); a.render = (e) => { a.cam.pos = [O[0] + 0.05, y + 1.35, O[1] + 6.4]; a.cam.target = [O[0] + 0.05, y + 1.2, O[1]]; a.cam.fov = 0.56; r0(e); };
  for (let i = 0; i < 12; i++) { for (const [v, X, Z, r] of cast) { v.express('grin', 'wide', 1, 9); v.update(0.05, { look: [O[0], y + 1.4, O[1] + 5.6], x: X, y: a.world.groundAt(X, Z, 60).y, z: Z, yaw: r, pitch: 0, speed: 0, grounded: true, anim: ANIM.idle, flags: 0, warmth: 1 }); } a.stepFrames(1, 0.05); }
});
const png = (await p.screenshot()).toString('base64');
const out = await p.evaluate(async (png) => { const i = new Image(); i.src = 'data:image/png;base64,' + png; await i.decode(); const c = document.createElement('canvas'); c.width = 960; c.height = 720; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(i, 0, 0, 960, 720); return c.toDataURL('image/jpeg', 0.8).split(',')[1]; }, png);
fs.writeFileSync(path.join(ROOT, 'client/img/pack.jpg'), Buffer.from(out, 'base64')); console.log('wrote client/img/pack.jpg', (out.length * 0.75 / 1024).toFixed(0) + ' KB'); await b.close();
