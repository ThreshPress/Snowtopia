// Takes the pictures of the gang from the real title screen: the loading screen's two backgrounds
// (client/img/title-wide.jpg and title-tall.jpg) and the one the link preview is made from (assets/brand/keyart-wide.jpg).
// Run it with the server up (node server/index.js), whenever the title scene changes:
// and everybody's portrait for the profile button and the family list (client/img/faces.webp, a row of 128 px squares).
//   node tools/keyart.mjs && python3 tools/brand.py && node tools/brand-png.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), require = createRequire(import.meta.url);
let pw; for (const p of ['playwright', '/opt/npm-tools/node_modules/playwright']) { try { pw = require(p); break; } catch (e) { /* next */ } }
if (!pw) { console.error('Install Playwright first'); process.exit(1); }
const opts = { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }; if (fs.existsSync('/usr/bin/google-chrome')) opts.executablePath = '/usr/bin/google-chrome';
const b = await pw.chromium.launch(opts); fs.mkdirSync(path.join(ROOT, 'client/img'), { recursive: true });
if (!process.argv.includes('--faces')) for (const [w, h, outs] of [[1600, 900, [['assets/brand/keyart-wide.jpg', 1600, 90], ['client/img/title-wide.jpg', 1280, 72]]], [900, 1600, [['client/img/title-tall.jpg', 760, 72]]]]) {
  const p = await (await b.newContext({ viewport: { width: w, height: h } })).newPage();
  await p.addInitScript(() => Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 8 }));
  await p.goto('http://localhost:3000' + '/?test&solo'); await p.waitForSelector('#title', { timeout: 180000 });
  await p.evaluate(() => { const a = window.__snowtopia; a.hold = true; a.renderer.scale = 1; document.getElementById('ui').style.display = 'none'; a.titleScene.t = 0; a.stepFrames(26, 0.05); });
  const png = (await p.screenshot()).toString('base64');
  for (const [out, ow, q] of outs) {
    const s = await p.evaluate(async ([png, ow, q]) => { const i = new Image(); i.src = 'data:image/png;base64,' + png; await i.decode(); const c = document.createElement('canvas'); c.width = ow; c.height = Math.round(ow * i.height / i.width); const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(i, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', q / 100).split(',')[1]; }, [png, ow, q]);
    fs.writeFileSync(path.join(ROOT, out), Buffer.from(s, 'base64')); console.log('wrote', out, (s.length * 0.75 / 1024).toFixed(0) + ' KB');
  }
  await p.close();
}
// the portraits: each drawn twice, on black and on white, which gives a clean cut-out
{
  const p = await (await b.newContext({ viewport: { width: 512, height: 512 } })).newPage();
  await p.addInitScript(() => Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 8 }));
  await p.goto('http://localhost:3000' + '/?test&solo'); await p.waitForSelector('#title', { timeout: 180000 });
  const url = await p.evaluate(async (ids) => {
    const a = window.__snowtopia, T = a.titleScene, S = 128; let bg = 0, H = 1; a.hold = true; a.renderer.scale = 1; a.effects.setHalos([]); a.effects.snow.visible = false; a.worldView.root.visible = false; if (a.npcs.root) a.npcs.root.visible = false; a.renderer.post = false; a.settings.set('reducedMotion', true);
    const r0 = a.render.bind(a); a.render = (env) => { env.zenith = env.horizon = env.fogColor = [bg, bg, bg]; Object.assign(env, { fogDensity: 0, aurora: 0, clouds: 0, night: 0, vignette: 0, sunColor: [1.12, 1.02, 0.9], skyColor: [0.42, 0.5, 0.74], groundColor: [0.36, 0.34, 0.55], shadeColor: [0.04, 0.06, 0.16], sunGlow: [0, 0, 0], skySunDir: [0, -1, 0] }); env.lights.count = 0;
      const c = a.cam, f = [c.target[0] - c.pos[0], c.target[2] - c.pos[2]], l = Math.hypot(...f), d = [-f[0] / l * 0.8 + f[1] / l * 0.4, 0.7, -f[1] / l * 0.8 - f[0] / l * 0.4], m = Math.hypot(...d); env.sunDir = d.map((v) => v / m); r0(env); };
    const out = document.createElement('canvas'); out.width = S * ids.length; out.height = S; const x = out.getContext('2d'); x.imageSmoothingQuality = 'high'; const big = document.createElement('canvas'); big.width = big.height = 512; const q = big.getContext('2d', { willReadFrequently: true });
    const grab = () => { q.clearRect(0, 0, 512, 512); q.drawImage(document.getElementById('gl'), 0, 0, 512, 512); return q.getImageData(0, 0, 512, 512); };
    for (let i = 0; i < ids.length; i++) {
      a.profile.data.char = ids[i]; T.refresh(); T.queue = [ids[i]]; T.n = 0; T.t = 1; const k = ids[i] === 'flurry' ? 1.42 : 1;
      T.frame = () => ({ wide: true, dist: 1.15 + 2.6 * k, side: -1.0, up: 1, left: 0, fov: 29, h: H }); T.pose = (c, s, t, X, Y, Z, yy) => { c.v.root.rot[1] = yy - s.turn - 0.32; c.v.root.dirty = true; c.v.head.setRot(0, 0.2, 0.05); c.v.express('grin', 'wide', 1, 9); };
      a.stepFrames(2, 0.05); H = T.cast[0].v.height * k * (ids[i] === 'frosty' ? 0.82 : ids[i] === 'jingle' ? 0.78 : 0.76); a.stepFrames(6, 0.05); bg = 0; a.stepFrames(1, 1e-5); const A = grab(); bg = 1; a.stepFrames(1, 1e-5); const B = grab();
      for (let n = 0; n < A.data.length; n += 4) { const al = 1 - Math.min(1, Math.max(0, (B.data[n] + B.data[n + 1] + B.data[n + 2] - A.data[n] - A.data[n + 1] - A.data[n + 2]) / 765)), z = al > 0.98 ? 1 : al; for (let c = 0; c < 3; c++) A.data[n + c] = z > 0.004 ? Math.min(255, A.data[n + c] / z) : 0; A.data[n + 3] = z * 255; }
      q.putImageData(A, 0, 0); x.drawImage(big, i * S, 0, S, S);
    }
    return out.toDataURL('image/webp', 0.86).split(',')[1];
  }, ['jingle', 'frosty', 'flurry', 'waddles', 'gingersnap', 'sprinkles', 'jackfrost']);
  fs.writeFileSync(path.join(ROOT, 'client/img/faces.webp'), Buffer.from(url, 'base64')); console.log('wrote client/img/faces.webp', (url.length * 0.75 / 1024).toFixed(0) + ' KB');
}
await b.close();
