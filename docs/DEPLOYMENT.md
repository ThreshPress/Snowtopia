# Deployment (GitHub + Render) and installing on phones

The game and the multiplayer server are one Node process with **no dependencies**, so a deploy is just "copy the files and run `node server/index.js`". Render runs it for free from a GitHub repository.

## 1. Put the code on GitHub
Pick one:
- **With Claude:** connect GitHub to Claude (claude.ai → Settings → Connectors), create an empty repository on github.com (say `snowtopia`, no README), and ask Claude to push the project there.
- **From a computer with git:** unzip the project, then in its folder:
  ```bash
  git init && git add . && git commit -m "Snowtopia"
  git branch -M main
  git remote add origin https://github.com/YOUR-NAME/snowtopia.git
  git push -u origin main
  ```
- **In the browser:** create the repository, then **Add file → Upload files** and drag in the unzipped folder's contents. GitHub takes 100 files per upload and the project has about 120, so do it in two goes (for example `client` and `shared` first, then everything else).

`node_modules/`, `dist/` and test output are left out by `.gitignore`.

## 2. Create the Render service
1. Sign in at [render.com](https://render.com) with your GitHub account.
2. **New → Blueprint**, pick the repository, **Apply**. Render reads `render.yaml` and creates the `snowtopia` web service on the free plan. Or, with the Render connector in Claude, ask Claude to create it.
   - By hand instead: New → Web Service, Runtime *Node*, Build command `echo 'No build needed'`, Start command `node server/index.js`, Health check path `/healthz`, plan Free.
3. Wait for **Live** (a minute or two) and open the address it shows, like `https://snowtopia.onrender.com`.
4. Check it: `https://…onrender.com/api/status` shows the version; tap **Play** and you're in your family world (Menu → Family shows its four pictures). Open the same address on a second device, tap **Join family**, tap the pictures: you're together.

Every push to the repository's main branch redeploys automatically (`autoDeploy: true`).

## 3. Install it as an app
- **Android (Chrome, Edge, Samsung Internet):** open the address and tap **Get the app** on the title screen, then **Install**. (Or the browser menu → *Install app* / *Add to Home screen*.)
- **iPhone and iPad (Safari):** tap **Get the app** for the steps: **Share** → **Add to Home Screen** → **Add**.
- **Computers (Chrome, Edge):** the install icon in the address bar, or **Get the app**.

Opened from the home screen it runs full screen in landscape with its own icon, starts faster, and solo play works without a connection. Updates arrive by themselves: the next launch after a deploy picks up the new version.

## Environment variables
| Variable | Default | Meaning |
|---|---|---|
| `PORT` | 3000 (Render sets it) | HTTP port |
| `MAX_ROOMS` | 200 | Room cap |
| `MAX_CONNECTIONS_PER_IP` | 16 | Abuse guard; raise for schools or big households on one Wi-Fi |
| `SHOP_...`, `STRIPE_KEY` | not set | The Family Pack, off until they are: [SELLING.md](SELLING.md) |

## Notes on Render's free plan
- Free services **sleep after about 15 minutes with nobody playing**; the next visit takes up to a minute to wake it (the loading screen waits). Family worlds and battles live in memory, so they start fresh after a sleep or a deploy. Everyone's progress (levels, launchers, trophies) is kept on their own device, so nothing important is lost. A paid instance ($7/month at the time of writing) stays awake.
- WebSockets (`/ws`) work on Render web services out of the box, over `wss://`.
- One instance handles many rooms: a room with 8 players and bots costs about 0.15 ms per tick at 20 Hz in our tests.

## Health and monitoring
- `GET /healthz` → `ok` (Render's health check)
- `GET /api/status` → `{ ok, version, rooms, players, worlds, battles }`
- Logs show rooms opening, joins, reconnects and closures.

## Custom domain
Render → the service → Settings → Custom Domains. Add the domain, then the DNS record Render shows. HTTPS is automatic. Installed apps keep working on the old address; reinstall from the new one to move over.

## App stores (later)
The installed web app is the app. To list it in Google Play, [PWABuilder](https://www.pwabuilder.com) can wrap the Render address into an Android package (a Trusted Web Activity); it needs a Google Play developer account. The App Store needs a native wrapper and an Apple developer account. Neither is needed to play.

## The logo and icons
`python3 tools/brand.py` draws the logo, icon and link-preview art as SVG (`assets/brand/`) and writes the title screen's copy (`client/js/ui/brand.js`) and the loading screen's (in `client/index.html`). `node tools/brand-png.mjs` renders the PNG icons in `client/icons/` (needs Playwright). `assets/brand/icon-1024.png` is the large icon for store listings.

Phones only fetch an installed app's icon again when its **address** changes (Chrome 144 and later never compares the pictures), so each icon's address ends in a stamp made from the picture (`icons/icon-192.png?v=3e25b6e6`). `brand-png.mjs` updates the stamps in the manifest, the page and the service worker; `node tools/stamp-icons.mjs` does only that, and `tests/icons.test.js` fails if one is out of date. On Android a new icon arrives as "Review app update" in Chrome's menu. iPhones and iPads never change the icon of an installed web app: remove it and add it again (Settings, Move my progress first).

## Single-file build (optional)
`npm i -D esbuild && npm run build:single` writes `dist/snowtopia.html`, a self-contained solo/offline version (no server, so no family worlds).
