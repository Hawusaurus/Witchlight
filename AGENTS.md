# Witchlight

A spooky, polished tower defense game with RPG elements. Dark forces attack an
enchanted glade, the last holding fort in the forest, and humanoid animals
defend it.

This file is the single source of project rules for every coding agent.
`CLAUDE.md` only imports it, so edit rules here.

## Status

The first map can be played alone: eight waves of two kinds of enemies walk the
path, and the player places Lantern and Thorn towers with the mouse and binds them
into burning brambles. There are no characters, classes, other towers or bindings,
sound or co-op yet. `src/net/` does not exist until something needs it.

## Fixed requirements

- Installable desktop game with a normal installer. Windows comes first.
- Classic tower defense seen from above: enemies follow paths and players place
  towers. Players do not walk a character around the map.
- RPG elements: the player picks a class and a race.
- Races are humanoid animals, never humans. Races and classes are listed in
  `docs/design.md`.
- Co-op: two players play together, upgrade towers together, and bind towers
  together into stronger ones. The game is also playable alone.
- Graphics may be a bit cartoony, but spooky and polished. Nothing cheap.

## Still open

Do not build on these as if they were decided. Ask first.

- How the player's character appears in a match. Proposed: it stands in the glade
  and casts class spells where the player clicks.
- How co-op connects two installed games: a small online server or one player
  hosting.
- Everything `docs/design.md` marks as suggested or proposed.
- All towers and bindings besides the Thorn, the Lantern and their brambles.

## Tech

- TypeScript in strict mode, with Three.js for rendering.
- Electron for the desktop app. It ships its own Chromium, so the graphics
  behave the same on every machine.
- Three.js runs through `WebGPURenderer`, imported from `three/webgpu`. It falls
  back to WebGL 2 by itself.
- electron-vite for development and builds, electron-builder for the installer.
- Vitest for tests.
- npm as the package manager. Commit `package-lock.json`.

## Commands

| Command | What it does |
|---|---|
| `npm install` | Set up a fresh clone, with no manual steps after it |
| `npm run dev` | Start the game in a desktop window with live reload |
| `npm run check` | Type-check and run all tests |
| `npm run build` | Build the app without packaging it |
| `npm run dist` | Create the Windows installer in `release/` |
| `npm run models` | Rebuild the models with Blender. `-- trees` builds only one file |

## Structure

| Path | Contents |
|---|---|
| `index.html`, `src/main.ts` | Entry point that connects simulation and rendering |
| `src/sim/` | Game rules: waves, towers, bindings, damage, levelling |
| `src/sim/data/` | Numbers for enemies, towers, bindings and waves |
| `src/render/` | Three.js scenes, materials, effects, animation |
| `src/ui/` | Menus and in-game interface |
| `src/net/` | Co-op connection and syncing |
| `src/desktop/` | Electron main process and preload |
| `assets/models/` | Models as `.glb`, built by `tools/blender/`. Never edit them by hand |
| `tools/blender/` | One Python script per model file, and the shared `common.py` and `shapes.py` |
| `build/` | App icon. `icon.svg` is the source, and its `#small` view is used below 64 px |
| `docs/` | Game design |

Rules that keep co-op possible without a rewrite:

- `src/sim/` never imports Three.js, Electron, the DOM or anything from the
  other folders. It has to run in a plain Node test. `tsconfig.sim.json` and
  `src/sim/boundaries.test.ts` enforce this.
- The simulation runs in fixed time steps and takes its randomness from a seeded
  generator. No `Math.random()` or `Date.now()` in `src/sim/`.
- Players change the game only by sending commands to the simulation, in solo
  play too. Rendering and UI read its state and never write to it.
- Races, classes, towers, bindings and enemies are data, not special cases
  spread through the code.

## Desktop security

- Keep `contextIsolation` and `sandbox` on, and `nodeIntegration` off.
- The game reaches the system only through a small typed preload API.

## Windows installer

Smart App Control is on for the main development PC and blocks unsigned programs
it does not know. Until the game is signed:

- Ship an `.msi`. An unsigned `.exe` installer was tested and is blocked.
- Never change the Electron `.exe`, only rename it. That rules out an embedded
  icon, Electron fuses and asar integrity. The window, taskbar and shortcuts get
  the icon from `build/icon.ico` instead.
- Never suggest turning Smart App Control off.
- After changing Electron or the installer settings, install the result and start
  the game from there. Blocked programs show up as event 3077 in the Windows log
  `Microsoft-Windows-CodeIntegrity/Operational`.

## Graphics

- One shared visual style: near-black forest, fog, strong glowing light, clear
  silhouettes. Do not mix asset packs that look different.
- Judge visual changes in the running game, not from the code alone.
- Dispose of Three.js geometries, materials and textures that are no longer
  used. Use instancing for anything that appears in large numbers.
- Every outside asset needs a license that allows shipping it in the game and
  storing it in this repository. Record its source and license in
  `assets/CREDITS.md` in the same commit.

## Models

- Models are Blender scripts, tested with Blender 5.3. Commit the script and the
  `.glb` it builds together. `npm run models` finds Blender by itself.
- `tools/blender/common.py` sets the rules all models share: one unit is one game
  unit, the origin sits on the ground, colours are vertex colours from its
  palette, and there are only the materials "Matte" and "Glow".
- `tools/blender/shapes.py` has the shared ways to carve, bend and colour shapes.
- The game replaces both materials with its own from `src/render/materials.ts`,
  so that everything reacts to the Witchlight in the same way.
- Judge a model by its preview from the game's camera angle, 50 degrees.
- Anything drawn many times goes through `src/render/scatter.ts`. Its tests make
  sure that no tree hides the path.

## Speed

- The game has to run at 60 frames per second in 1920x1080 on a laptop with
  integrated graphics. Measure with the game window in front and nothing else
  using the graphics chip. Behind another window it can run several times slower.
- Multisampling stays off, because the grass makes it very expensive. The edges
  are smoothed afterwards with FXAA.
- `src/render/resolution.ts` lowers the resolution of the scene when the graphics
  chip cannot keep up. It goes by the chip's own working time, because frames can
  also be late for other reasons. Check a slow scene with it switched off.
- Shadows are drawn only when a tower has finished growing or is gone. Everything
  that walks gets a soft dark spot instead (`src/render/enemies.ts`). Never turn on
  `autoUpdate` for the whole forest.
- The ground, and the shadows on trees and stones, are painted once in
  `src/render/painting.ts`, just as the camera sees them. This works only because the
  camera never moves. Whatever changes the view or the standing shadows has to ask for
  a new painting (`repaint` in `src/render/glade-view.ts`).
- Three.js updates its lights only once per picture. Changing a light between two
  renderings of the same picture does nothing, so the painting works out its light
  with `nightLight` from `src/render/materials.ts`.
- Grass and ferns work out their light at their corners, not for every pixel.
- Towers have no real lights. `src/render/lamp-light.ts` draws their light into one
  small texture, so that twenty lamps cost as much as one.
- Things that move in large numbers go through `src/render/crowd.ts`.

## Commits

- One logical change per commit, small enough to review.
- Imperative subject line, at most 72 characters: `Add thorn tower targeting`.
  Use the body for the reason when it is not obvious.
- `npm run check` and `npm run build` pass before every commit that touches
  code. If something is broken or untested, say so instead of committing it as
  done.
- Never commit secrets, `node_modules`, build output or installers.
- Work directly on `main`, without pull requests. Push once a finished piece is
  committed and its checks pass. Never force-push.
- The repository is public. Commit with the GitHub noreply address, never with a
  real email address.
