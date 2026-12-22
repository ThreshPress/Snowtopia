# Notes for Claude (and other contributors)

Snowtopia is a browser 3D multiplayer snowball game for children and families. Read this before changing anything.

## Golden rules

1. **Kid-safe always.** No violence imagery, no free text chat, no personal data, no gambling-like or paid randomness, no matchmaking with strangers (people meet only through a family code or a battle ticket). Bots must stay labelled as bots.
2. **The server decides.** Anything that affects other players or rewards (hits, freezes, loot, quest rewards, building, scores) is decided in `shared/sim/Room.js`. Clients send intents; the Room validates.
3. **One simulation everywhere.** The same `Room` runs on the Node server (online), in the browser (solo, `LocalTransport`). Never fork game rules into client-only code.
4. **Zero runtime dependencies.** Server and client run without `npm install`. Dev tools (esbuild, Playwright, sharp) are optional.
5. **Gameplay never touches models.** Visuals come from `client/js/assets/AssetManager.js` by stable keys; procedural builders are the fallback. Keep it that way so real art can be dropped in.
6. **Mobile first, buttons last.** Test at 844x390, 740x300 (Claude app landscape) and 390x844. Touch play uses two thumb pads plus a camera area (`client/js/ui/touch.js`): don't add on-screen buttons for actions; add a gesture on a pad or a tile in the touch menu (`UI.toggleTouchMenu`). Touch zones live under the HUD (`#touch` z-index 1, `#hud` z-index 2); visual-only touch elements must be `pointer-events:none`.

## Where things live

| Need to change... | Go to |
|---|---|
| Character animation (v0.21): stride, throws, hits, faces, fidgets | `client/js/game/CharacterView.js`: `strideLeg` (planted stride: the step rate comes from speed and leg length, so keep the phase advance and `strideLeg` together), `onThrow`/`onHit`/`express`/`blink`/`fidget`/`updateFace`, the "on top of every pose" layer (landing squash, lean, bank, hit wobble, look-at), held launchers levelled along the aim. Springs and easing are in `client/js/game/anim.js`. Face pieces (eyeballs, five lid states, five mouths) are captured by `faceBegin/faceEnd` in `sculpt.js` when a rig is built with `{ face: true }`. Who they look at: `Game.lookFor`. Check by filming stepped frames side-on (feet planted, no foot sliding) |
| Characters, abilities, pets | `shared/content/characters.js` (+ model in `client/js/assets/procedural/characters.js`, sculpted with the tools in `sculpt.js`: smooth blobs, tubes, lathes, eyes with lids, flush face decals; surface types `SURF` drive the character shader) |
| Launchers, consumables, cosmetics, loot tables, build pieces | `shared/content/items.js` |
| Stamina, blocking, throwing hand and leaning | rules `shared/constants.js` (STAMINA, BLOCK); server `Room.onState/onSlide/damage`; client `Game.updateSide/throwHand/dodgeStart`, `CharacterView.setHand` (rig armL = the character's right arm) |
| Game feel: impacts, chunks, splats, stars, afterimages, auras | `client/js/game/Juice.js` (pools), `Effects.snowImpact/shatter/...`; per-launcher look, trail, bounce and burst in `client/js/game/LauncherFX.js`; ball meshes in `Snowballs.js`; camera kick/punch in `CameraRig` via `Game.kick` (respects Reduced Motion) |
| Freeze poses and thawing | server `Room.freeze` (pose), `Room.tickPlayer` (thaw progress `thp`), `Room.thaw` (shared credit, `THAW` in constants); client `CharacterView` (`FREEZE_POSE`, ice, cracks, thaw glow), `Game.frozenFx/on_thw` |
| Exploring: secret beacons, hideouts, springboards, geysers, wonder of the day, night trail, ice bridge, Santa's visits, room events | rules `shared/content/explore.js` + `shared/sim/Explore.js` (`room.explore`); places in `layout.js` (props, `L.hideouts`, `L.iceBridge`, `L.nightTrails`, `L.eventSpots`); geyser/spring physics in `physics.js`; client `client/js/game/ExploreView.js` (`game.explore`) |
| Crits, perks, streaks, stars, achievements, mastery, bounties | `shared/content/progression.js` (rules in `Room.critFor/perfectDodge/freeze/bountyEvent`; UI in `client/js/ui/rpg.js`) |
| Quests and NPC lines | `shared/content/quests.js` |
| Game modes | `shared/content/modes.js` (+ rule hooks in `Room.js`) |
| Terrain, lake, river, paths, zones | `shared/world/terrain.js` |
| Map layout: buildings, chests, secrets, NPCs, spawns | `shared/world/layout.js` (+ prop visuals in `client/js/assets/procedural/props.js`) |
| Movement, collisions, snowball flight | `shared/world/physics.js`, `shared/world/colliders.js` |
| Bot AI | `shared/sim/bots.js`; arena waypoint map in `shared/sim/nav.js` |
| Battle arena | Glacier Keep section of `shared/world/layout.js` (point-symmetric via `both()`); battlement/bastion helpers shared with `client/js/assets/procedural/props.js`; gate seals via `PhysicsWorld.setArena` |
| Building rules | `shared/sim/build.js` (grid, stacking, attaching, checks, collapse; shared by client preview and server) |
| Battle HUD | `client/js/ui/battle.js` (score bar, callouts, scoreboard, end screen, medals) |
| Start, family worlds, castle battles (v0.18) | title and Play in `UI.title`/`App.play`; picture codes `shared/content/family.js`; circles `shared/world/castle.js` (+ `teamCircle` prop); countdown, mode pick, horn and Go to in `shared/sim/castle.js` (`room.castle`); world/battle rooms and tickets in `server/rooms.js` (`kind: world/match/custom`); switching sessions `App.startMatch/backToWorld`; panel `UI.castlePanel`, `UI.hornInvite`, `UI.familySheet`, keypad `UI.showJoin` |
| Logo and app (v0.20) | art in `tools/brand.py` (SVG; writes `assets/brand/`, `client/js/ui/brand.js` and the loading screen's logo in `client/index.html` between `<!--brand:logo-->` marks); PNGs by `tools/brand-png.mjs`; install in `App.installMode`/`install` (main.js) and `UI.refreshInstall`/`iosInstall`; manifest `client/manifest.webmanifest`; deploy steps `docs/DEPLOYMENT.md` |
| Launchers (v0.19) | data `shared/content/items.js` (`LAUNCHERS`, `POOLS`, `launcherRange`, `LOOT` with `{pool}`); tricks `ballInit`/`boomPath`/`splitVel` in `shared/sim/rules.js`, flight in `stepBall` (`shared/world/physics.js`), `ROLL` in `shared/constants.js`; Room: `resolveLoot`, `splitBall`, catch/pierce in `tickBalls`, perks in `critFor`; battle pickups `armPickups`…`pickupTaken`; client looks `Snowballs.js` (meshes) + `LauncherFX.js` (sounds, trails, impacts), models `assets/procedural/items.js`, icons `ui/icons.js`, perks `shared/content/progression.js`. A new launcher needs all of those plus a test in `tests/launchers.test.js` |
| Snow Blower (v0.21), a stream launcher | `LAUNCHERS.blower` (`stream: true`), `STREAM` in `shared/constants.js`. Room: `doThrow` (a burst is one throw), `critFor` (never crits), `damage` (blocked for a sliver of stamina, no parries, one hit per person per burst), `streamHit` (throttled flat push, Snowed In). Bots spray in bursts (`B.sprayT` in `bots.js`). Client: auto-fire with the popper in `Game`, `Game.streamHitFx` (rationed numbers, dings and sounds), `on_kb` with `s` (velocity, no hop), `blowerSound` + `Audio.blower` (one roar loop). Looks are in `LauncherFX` (`puff` style: particles only) and the model in `assets/procedural/items.js` |
| Flicker (v0.19) | far dissolve (`FAR` variant, `uFadeD`) and `cullBias`/`noDistFade` test knobs in `engine/renderer.js`; light handover in `world/lights.js` (`tests/lights.test.js`); keep layered surfaces at least a few cm apart and avoid sub-pixel gaps between boards |
| Frame rate and automatic quality (v0.20.1) | `client/js/engine/governor.js` (`STEPS` ladder, `GOV` timings, `PIXEL_BUDGET` for touch devices, `isTouchDevice` incl. iPads); wired in `App.boot` loop, `applyQuality`/`setQualityBase` (main.js); renderer knobs `pixelBudget`, `scale`, `post`, `postAO`, `noShadows`, `distMul` (`maxDistOf`); counter text in `UI` (Show frame rate). Test pages (`?test`) use `TEST_STEPS` (resolution and AO only); `?test&gov` gives them the full ladder. Unit tests `tests/governor.test.js` |
| Snow shading cost, shader versions (v0.20.2) | baked noise `client/js/engine/noise.js` (noise + slope, 8-bit, mips; alpha a quarter-frequency mask) read by `gnT`/`gnT4`/`snowHG` in the lit shader (`uNoise`, texture unit 2); `ICE` and `CHAR` defines compile those paths only for their materials (`setup()` in `render()`), and `Renderer.warmPrograms()` compiles every version on the loading screen: a new define needs adding there too. `tests/noise.test.js` |
| Touch safety and tablets (v0.20.2) | `client/js/ui/touch.js`: `releaseAll` (no fingers reported, blur, hidden, menu open), cancelled touches never tap or swipe; tablets (`isTablet`: shorter side ≥ 600 px) own a circle round each pad (`TAB_PAD_K`) and pinch by `TAB_PINCH_K`/`TAB_PINCH_MS`, second finger in the camera area; Safari `gesture*` events; `debug()` for tests. Sound start: `AudioEngine.unlock/kick` (Audio.js) on pointerup/touchend/click too. `npm run test:ipad`, `tests/audio.test.js` |
| Delves and bosses (v0.22): the Icebound Workshop, Jack Frost | layout (rooms, gates, imps, props, boilers, vents, lights) in `shared/world/delves.js` (`DELVES`; rooms sit in a pocket at `POCKET_Y`, far past the camera's reach from the ground; `delveColliders`/`delveInteriors` feed `layout.js`, which adds `L.delves[id]` with the door and gates); the Room's side in `shared/sim/delve.js` (`room.delve`: enter/exit/boiler intents, imps, gates, cannon, checkpoints, reset when empty, the boss `bossTick`/`bossBeaten`/`decoyHit`, the scrap); Room hooks: `near()` is false for pocket players on ground things, `onState` stops crossing into or out of a pocket and walking past a shut gate (`Delves.allowed`), `freeze` hands bosses to the delve, `spawnPoint` uses checkpoints, `impPoof` doesn't respawn delve imps, building is off. Rink tiles are per world (`ownDelveTiles`): never mutate the shared layout's colliders. Client: `client/js/game/DelveView.js` (rooms shown only in a pocket, the world hidden; gates in your own physics; prompts; boss bar via `UI.bossBar/bossLine`), visuals `client/js/assets/procedural/delves.js` (`dress()`: garlands, fairy lights, pictures, door signs, runners, the hall's decor; per-room wall colours `ROOM_WALL`), lights in `world/lights.js` (`pocket` lights, `setDelveLights`), maps place pocket players at the door (`Game.mapXZ`). Quest `icebound` in `quests.js` (step type `delve`); the cast (Santa, Mrs. Claus, Tinsel, Nutmeg) in `layout.js` NPCs (inside the Toy Works) and their rigs at the end of `assets/procedural/characters.js` (`buildSanta`, `buildMrsClaus`, `buildJack`, `elfKit`). Tests: `tests/delves.test.js`, `npm run test:delve` |
| Chapter 2 (v0.24): Big Bjorn's camp, Thunderpaw's Hollow, Thunderpaw | the camp in `shared/world/layout.js` (the `camp` block: cabin, fire, log piles, Maple, prints, the cave mouth; NPCs `bjorn`, `thunderpaw` with `show: 'hollow'`, `bjorn_gorge`, `bjorn_spring` with `show: 'won'`; `tagH`/`talkR`/`noCol` for big ones), their props in `assets/procedural/props.js`, rigs `buildBjorn`/`buildThunderpaw` (`R.scale`) in `assets/procedural/characters.js`; the delve `DELVES.hollow` in `shared/world/delves.js` (rooms with `floors`/ramps/`lo` pits, `ledges`, icy `walks`, springboard `pads`, `goats`/`slides`, the `bridge` gate with its blocker, trunk and deck, `plugs`, `pool`, `text` for its prompts); the Room's side in `shared/sim/delve.js` (`pawTick`, `throwBoulder`/`boulderLanded`/`tickChunks`, `startWave`/`tickWaves`, `plugHit`, `calmed`/`pawHappy`, `tickSlides`/`goatHit`, `bossCap`); client `DelveView` (per-delve builds, the pine falling, goats, slides, landing rings, wave crests, plugs, the pool, the chute, steam) with visuals in `assets/procedural/hollow.js` (`buildCave` and the moving parts), `Guide.inHollow`, chunk heaps in `Game.addEnt`, the boulder in `LauncherFX`. Sphere `cut` is in the sphere's own units (0 = its middle), not a world height. Tests `tests/hollow.test.js`, `npm run test:hollow` |
| Giant snowballs, Penguin Bowling (v0.25) | shared physics and places `shared/world/roll.js` (`stepRoll`, `pushRoll`, `ROLL_HOMES`, `PINS`, `BOWL`); rules, scores, rewards `shared/sim/Roll.js` (`room.roll`); client `client/js/game/RollView.js` (`game.roll`: prediction, looks, penguins as two `Instanced` draws, the groove ribbon). Tests `tests/roll.test.js`, `npm run test:roll` |
| Light, haze and colour (v0.27) | day keys `K`, `WEATHER`, `saturation` in `client/js/world/Sky.js`; the haze's cap (`f = min(f, 0.77 + uFogD * 10.0)`) and default exposure in `engine/renderer.js`; delves set `env.exposure` in `Game.renderFrame`. Cave walls: `rockFace`/`bulge` in `procedural/hollow.js`. Compare the same views before and after, by day, dusk and night |
| Lasting worlds, the family cabin, moving progress (v0.28) | the world's memory `shared/sim/Keep.js` (`room.keep`: `text`/`load`/`touch`, messages `keepq`/`keep`, `hello.kr`) and this device's copies plus save links `client/js/keep.js` (`Worlds`, `saveCode`, `readSave` sanitises). The cabin: catalogue `shared/content/home.js` (spots and items; footprints feed `OPEN.cabin` in `interiors.js`), models `procedural/furniture.js` (same ids), `client/js/game/HomeView.js`, sheet `UI.homeSheet`. Builds are drawn by `client/js/game/BuildBatch.js` (their nodes are transforms only). A new item needs the catalogue and a model. Tests `tests/keep.test.js`, `npm run test:home` |
| Finishing touches (v0.26) | `UI.irisOut/irisIn`, `UI.bossCard`, `UI.banner`; `Game.bossIntro/cineCam/celebrate`; CSS at the end of `game.css`. `UI.fancy` switches them off for Reduce motion and test pages (`?test` without `&cine`). `npm run test:polish` |
| Quest helper, map marker, Backpack outfits (v0.23) | the helper `client/js/game/Guide.js` (`game.guide`: `pick` for the ground, `inDelve` for a delve's next step and `line` for the quest box, the pin in `profile.data.pin`, `track` for Follow); where quest steps are `client/js/game/goals.js` (shared with the map's quest marks: add a new step type there); drawn by `UI.waypoints` (edge arrows, `pointer-events:none` in `#tags`) and the minimap rim; hold-to-pin and tap-to-remove in `MapScreen.bind/dropPin/tapInfo`; Follow in `UI.questSheet`; setting `guide`. Outfits: `UI.outfitHtml/bindOutfit` (Backpack tab `look`), `Game.setOutfit` sends `cos`, `Room.onCos` checks ownership (looks only, never stats), clients `Game.on_cos`. Tests `tests/outfit.test.js`, `npm run test:guide` |
| Full screen | `client/js/ui/fullscreen.js` (API, advice); `UI.fsButton` wires any `.fs-btn` (title `#b-fs`, menu `#tm-fs`, pause `#p-fs`) |
| Network protocol | message names in `Room.message()` (client to server) and `Game.on_*` handlers (server to client) |
| Rendering | `client/js/engine/` (custom WebGL2: renderer, geometry builder, scene graph); point lights picked in `client/js/world/lights.js`; no ink outlines since v0.5 (they drew dark lines on snow) |
| HUD, menus, touch | `client/js/ui/` |
| Sound and music (synthesised) | `client/js/audio/Audio.js` |

## Conventions

- Units are metres, Y is up, models face +Z. Yaw `a` means forward = `(sin a, 0, cos a)`.
- Character rigs are rigid parts named `body, head, armL, armR, legL, legR` (see `docs/ASSET_GUIDE.md`).
- Vertex colour alpha is an emissive code: 0 none, 0.5 window glow (stronger at night), 0.75 always glowing, 1.0 twinkling lights.
- World is deterministic: never use `Math.random()` in `shared/world/*`; use `rng(seed)`.
- Imports from `client/` to `shared/` use relative paths that work both on disk (esbuild) and over HTTP (the server mounts `shared/` at `/shared/`).

## How to verify a change

```bash
npm test                 # must stay green
node server/index.js     # then play at http://localhost:3000
npm run test:e2e         # if Playwright is available: screenshots in tests/e2e/out/
npm run test:rpg         # RPG layer checks (crits, dodges, streaks, trophies, chief, bounties)
npm run test:lean        # leaning only when throwing round cover
npm run test:juice       # game feel, stepped frame by frame (app.hold + app.stepFrames)
npm run test:explore     # exploring: beacons, belfry, springboard, geyser, night, ice bridge, a room event
npm run test:camera      # camera distance: settings presets, two-finger pinch, first person, near-camera dissolve
npm run test:school      # Snowball School (every step with real touches) and the battery saver default
npm run test:indoors     # walk-in buildings: through the door, discovery, no snow indoors, the chest
npm run test:sled        # sled speed: past a sprint in a second, the summit run, speed effects, server accepts it
npm run test:overlook    # Frostwatch Overlook: the gate, railing, telescope, zipline ride, lighthouse, ice shading
npm run test:family      # the Play button, family worlds (picture keypad), the battle horn, castle battles there and back
npm run test:launchers   # the seven v0.19 launchers in flight, the pickup chip/card, the workshop floor and far-dissolve flicker checks
npm run test:ipad        # iPad held upright: stuck-stick safety net, sneaking release, tablet pinches, pads, banner layout, sound
npm run test:delve       # the Icebound Workshop: Tinsel's quest, the door down, rooms, gates, cannon, boilers, Jack Frost, the scrap, the lift
npm run test:guide       # the quest helper (marker, edge arrow, Follow, off switch, delve steps), the map marker, the Backpack's Outfit tab
npm run test:roll        # giant snowballs and Penguin Bowling: push, strike, reset, the summit run, what it costs to draw
npm run test:polish      # the iris, boss entrances, title cards, Reduce motion
npm run test:home        # forts and the cabin that last, and moving progress to another device
npm run test:hollow      # chapter 2: Bjorn's camp, the cave, the log bridge, goats, springboards, Thunderpaw, the plugs, the Steamspring, the chute
```
Browser suites that drive the in-browser Room open the game with `?test&solo` (Play stays on the device even when the server is up); `?join=CODE` is an invite link. Start a battle directly with `app.startSolo('teamBattle', 8)`.
Family and castle rules: a battle room created by the castle only lets in people holding a ticket (single use, carries their circle's team), so keep that check in `server/rooms.js` if you add new ways in. `tests/family.test.js` and the castle test in `tests/server.test.js` cover the countdown, tickets, late join, the horn and Go to.
Walk-in buildings: describe the room once in `shared/world/interiors.js` (items with footprints, lights, chest); colliders, visuals and lights all read it, so keep new item kinds in `ITEMS` (`client/js/assets/procedural/interiors.js`) the size the spec says. `tests/interiors.test.js` walks a player through each door and into every wall.
Sled tuning lives in `SLED` (`shared/constants.js`): cruise and top speeds feed the server's sled speed check (32 m/s), so keep `top` under it; `tests/sim.test.js` runs a full-speed summit run through the server.
Frostwatch Overlook (v0.17): the terrace height and railing line are `OVERLOOK` in `shared/world/terrain.js` (the fjord past the edge is `FJORD` and `fjordK` in `outerHeight`); the zipline's anchors, sag and board/let-go points are `ZIP` in `shared/world/zipline.js` (`tests/overlook.test.js` checks the rider clears everything and lands on the wall-walk, so re-run it if you move the line or anything near it). Lake and sea ice are drawn by the `uIce` branch of the lit shader (`Material.ice`).

New scenery: build it from `GB` boxes, cylinders and roofs as usual; inside `WorldView` they come out bevelled and soft automatically (`GQ.bevel`). Pass `{ bevel: 0 }` for something that must stay crisp, `{ round: 0.45 }` for a pillowy snow shape, and check both looks (Graphics: Low builds the plain one). New moves or controls: add a Snowball School step (`client/js/ui/tutorial.js`) if a new player needs it.

Character models are best checked close up with the near build forced on (a preview camera can trip the distance switch to the far build): build a `CharacterView`, set `view.loBuild = null`, and screenshot.

Effects are best checked by looking: hold the clock (`app.hold = true`), step it (`app.stepFrames(n, dt)`), and screenshot. Over bright snow, additive (glowing) sprites vanish: colours that must show on snow go in normally blended layers (`Effects.soft`, `Auras.addSolid`).

Exploring tests: `new Room({ wonder: 'bridge' })` fixes the wonder; `room.explore.startEvent('star')` starts an event; set `room.dayOffset` (and `game.dayOffset`) to change the time of day.

Debug handle in the browser console: `window.__snowtopia` (app) and `window.__snowtopia.game` (session). Settings has a "Show frame rate" toggle with draw-call and triangle counts.

## Next milestone

See `docs/ROADMAP.md`. The most valuable next steps are persistence on the server (signed profiles or Postgres), real art via the asset manifest, and more content in the existing systems.
