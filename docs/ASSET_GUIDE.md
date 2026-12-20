# Replacing procedural art with real assets

Every visual is requested by a **stable key** through `client/js/assets/AssetManager.js`. If `assets/manifest.json` maps that key to a file that loads, the file is used; otherwise the built-in procedural model is used. Gameplay code never knows the difference.

## Conventions
- Units: metres. Up: +Y. Forward: **+Z** (glTF default). Origin: centre of the feet / base on the ground.
- Character height: 1.25–1.95 m. Props: real-world scale (a cottage is about 6 × 5 m).
- Colour: vertex colours (`COLOR_0`) or material `baseColorFactor`. Emissive materials (`emissiveFactor` above 0.3) glow at night.

## Manifest format (`assets/manifest.json`)
```json
{
  "characters": {
    "jingle": {
      "url": "models/jingle.glb", "scale": 1, "rotateY": 0, "offset": [0, 0, 0],
      "nodes": { "body": "Body", "head": "Head", "armL": "ArmL", "armR": "ArmR", "legL": "LegL", "legR": "LegR" },
      "hand": [0, -0.45, 0.07], "hatY": 0.38
    }
  },
  "launchers": { "slingshot": { "url": "models/slingshot.glb", "scale": 1 } },
  "props": { "pine": { "url": "models/pine.glb", "scale": 1 } },
  "audio": { "sfx.throw": "audio/throw.ogg", "music.village": "audio/village.mp3" }
}
```
Add `"enabled": false` to keep an entry without using it.

## Characters (rigid-part rig)
The procedural animator rotates six parts at their pivots. Name nodes in your GLB like this (or map names in `nodes`):

| Node | Pivot (node origin) | Animated by |
|---|---|---|
| `body` | hips | bob, lean, breathing |
| `head` (child of body) | neck | look around, emotes |
| `armL`, `armR` (children of body) | shoulders | swing, throw, wave |
| `legL`, `legR` | hips | walk cycle |

`hand` is the launcher attach point relative to `armR`. `hatY` is where hats sit relative to `head`. The built-in procedural characters are sculpted with `client/js/assets/procedural/sculpt.js` (smooth surfaces, per-vertex colour, eyes with lids); GLB parts replace them with whatever shading the file brings, rendered with the standard lit material. Skinned meshes and baked animation clips are not used yet (see the roadmap); rigid-part models animate immediately.

## Props
Static props (`pine`, `rock`, `cottage`, `lamp`, `fence`, `tower` ...; see the keys in `client/js/assets/procedural/props.js` → `BUILDERS`) are merged into world chunks for speed. Colliders come from `shared/world/layout.js`, not the model, so keep the footprint similar or adjust the collider generator.

## Launchers
Held in the right hand: origin at the grip, barrel along +Z, about 0.3–0.6 m long.

## Audio
Any synthesised sound can be replaced with a sample: key `sfx.<name>` where name is one of `throw, pop, cannon, splat, bounce, ding, ouch, freeze, thaw, jump, jump2, land, step, crunch, skate, scoop, chest, unwrap, collect, levelup, fanfare, gameover, quest, talk, click, nope, build, crumble, slurp, zoom, boing, ability, slam, poof, firework, jingle, sleigh, whistle, thump, sledon`. Music keys are reserved (`music.menu|village|explore|battle`); wiring samples for music is on the roadmap.

## Limitations today
Textures are ignored when merging props; skins and animation clips are ignored. Both are roadmap items.
