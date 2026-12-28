# Deployment (GitHub + Render) and installing on phones

The game and the multiplayer server are one Node process with **no dependencies**, so a deploy is just "copy the files and run `node server/index.js`". Render runs it for free from a GitHub repository.

## 1. Put the code on GitHub
Pick one:
- **With Claude:** connect GitHub to Claude (claude.ai → Settings → Connectors), create an empty repository on github.com (say `snowtopia`, no README), and ask Claude to push the project there.
- **From a computer with git:** unzip the project, then in its folder:
  ```bash
  git init && git add . && git commit -m "Snowball Kingdom"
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

Changed the code? `npm run build:web` first (it joins it into `client/pack/`, which is what visitors get), then push.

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
| `CONTACT` | not set | An address (or an https page with a form) for grown-ups to write to. It's shown in Settings, For grown-ups, and on the privacy page, so not your personal one |
| `OWNER_KEY` | not set | A password of your own, ten letters or more, for `/counts`. (`SHOP_OWNER` works too) |
| `KV_URL` | not set | The *internal* address of a Render Key Value (a free one will do), so the counts outlast a nap |
| `SITE_URL` | not set | Where the pages are, if they're not on this server: see below |
| `MAX_LOAD` | 0.7 | How busy the server may get before new worlds play on their own device instead |
| `SHOP_...`, `STRIPE_KEY` | not set | The Family Pack, off until they are: [SELLING.md](SELLING.md) |

## Notes on Render's free plan
- Free services **sleep after about 15 minutes with nobody playing**; the next visit takes up to a minute to wake it (the loading screen waits). Family worlds and battles live in memory, so they start fresh after a sleep or a deploy. Everyone's progress (levels, launchers, trophies) is kept on their own device, so nothing important is lost. A paid instance ($7/month at the time of writing) stays awake.
- WebSockets (`/ws`) work on Render web services out of the box, over `wss://`.
- **How many can play?** `node tools/crowd.mjs` measures it. On our test machine a tenth of a processor (what the free plan gives) had room for about 14 families at once and half of one ($7 a month) for about 75; Render's machines will differ. When it's had enough, new worlds play on their own device, and `/api/status` says `busy`.
- **Bandwidth** is the other limit: 5 GB a month comes with a Hobby workspace, and more costs $0.15 a GB (December 2026). A player on their own uses about 8 MB an hour, one of a family of three about 23 MB.

## Pages that never sleep
**This is set up** (27 December 2026): the static site `snowballkingdom` serves https://snowballkingdom.onrender.com and the web service `snowtopia` runs the worlds, with `SITE_URL` set to it. A release needs both deployed, **the web service first, then the static site**. How it was done:

A free web service sleeps, so somebody's very first visit can wait a minute before anything shows (after that their device has its own copy). A Render **static site** doesn't sleep. Put the pages there and only playing together waits for the server:
1. New → **Static Site**, the same repository. Build command `node tools/site.mjs https://snowtopia.onrender.com`, publish directory `site`.
2. On the snowtopia web service, set `SITE_URL` to the static site's address.
3. Share the static site's address from then on. **Progress is saved for each address**, so do this before many people are playing, and move your own with Settings, Move my progress (the old address offers a button that does it).

## Counting visits
Render's log has a line like `[tally] 2026-12-27: open 37, first 12, play 31` every ten minutes when something's changed, and `[report]` lines when the game broke for somebody. For a page with tables, set `OWNER_KEY` and open `/counts`. Without `KV_URL` the totals start again whenever the server sleeps.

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
