# Witchlight

A cute, polished pixel art tower defense game with RPG elements. Dark forces attack
an enchanted glade, the last holding fort in the forest, and humanoid animals
defend it.

This file is the single source of project rules for every coding agent.
`CLAUDE.md` only imports it, so edit rules here.

## Status

The first map can be played alone: five nights, each harder than the one before, with
eight to ten waves of two kinds of enemies that walk through a square maze. The player places Sun, Nature and Moon towers on visible building
squares, merges up to four neighbours into 31 more towers and upgrades their parts. Before the
night, the player picks one of three animals and one of three classes. The hero stands
in the glade and casts one spell. It reaches a new level with every night it wins, and the
player picks what it learns. There are no other elements, sound or co-op yet. `src/net/` does not exist until something needs it.

## Fixed requirements

- Installable desktop game with a normal installer. Windows comes first.
- Classic tower defense seen from above: enemies follow paths and players place
  towers. Players do not walk a character around the map.
- RPG elements: the player picks a class and a race. The character stands in the glade
  and casts its spell where the player clicks.
- Races are humanoid animals, never humans. Races and classes are listed in
  `docs/design.md`.
- Co-op: two players play together, upgrade towers together, and merge towers
  together into stronger ones. The game is also playable alone.
- Towers stand on building squares that players can see. Neighbours merge, up to four,
  also of the same element. Every merge has a name and a tower of its own.
- Mazes have square corners and folded lanes. No soft, round loops.
- Six elements: Sun, Nature, Moon, Blood, Spirit and Void.
- Graphics are cute, cozy 2D pixel art, drawn for this game and copied from nowhere.
  Polished, nothing cheap. Attacks look spectacular.

## Still open

Do not build on these as if they were decided. Ask first.

- How co-op connects two installed games: a small online server or one player
  hosting.
- Everything `docs/design.md` marks as suggested or proposed.
- Which elements a class is best at. `docs/tower-proposal.md` has a proposal.

## Tech

- TypeScript in strict mode. The game draws every pixel itself, without a graphics
  library.
- Electron for the desktop app. It ships its own Chromium, so the graphics
  behave the same on every machine.
- Python with numpy and Pillow draws the sprites. Only people who change them need it.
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
| `npm run sprites` | Draw all sprites again. With `-- sheet` it also saves a large picture of them to `tools/pixel/sheet.png` |

## Structure

| Path | Contents |
|---|---|
| `index.html`, `src/main.ts` | Entry point that connects simulation and rendering |
| `src/sim/` | Game rules: waves, towers, merging, damage, levelling |
| `src/sim/data/` | Numbers for enemies, towers and waves |
| `src/sim/maps/` | Paths and plots |
| `src/render/` | Everything in the glade: ground, scenery, towers, enemies, effects |
| `src/ui/` | Menus and in-game interface |
| `src/net/` | Co-op connection and syncing |
| `src/desktop/` | Electron main process and preload |
| `assets/sprites/` | One sheet with all sprites and its list, built by `tools/pixel/`. Never edit them by hand |
| `tools/pixel/` | Python scripts that draw the sprites. `STYLE.md` has the rules for them |
| `build/` | App icon, made by `tools/pixel/icon.py` out of the sprites |
| `docs/` | Game design |

Rules that keep co-op possible without a rewrite:

- `src/sim/` never imports Electron, the DOM or anything from the other folders. It
  has to run in a plain Node test. `tsconfig.sim.json` and
  `src/sim/boundaries.test.ts` enforce this.
- The simulation runs in fixed time steps and takes its randomness from a seeded
  generator. No `Math.random()` or `Date.now()` in `src/sim/`.
- Players change the game only by sending commands to the simulation, in solo
  play too. Rendering and UI read its state and never write to it.
- Races, classes, towers, merges and enemies are data, not special cases spread
  through the code.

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

- The picture has 640x360 large pixels for the map of 40x22.5 tiles, and more around
  it when the window has another shape (`src/render/screen.ts`). Everything keeps to
  this one pixel size, the interface too. Nothing is turned, blurred or half
  transparent. Soft edges are patterns of dots.
- A pixel is not a colour but a code for a ramp and a step in it
  (`src/render/palette.ts`). Light and shadow move pixels along their ramp, and the
  time of day changes the whole picture at once. Colours exist only in
  `tools/pixel/style.py`.
- What shines on its own is drawn with `glowCode` or `glowing`, or it goes dark at
  night. That goes for the whole interface.
- Things in the scene are sorted by the row they stand on. Anything new that stands
  has to go through that list in `src/render/glade-view.ts`.
- Trees and flowers are placed by `src/render/scenery.ts`. Its tests make sure that
  nothing hides the path or a building square.
- Judge visual changes in the running game, not from the code alone.
- Every outside asset needs a license that allows shipping it in the game and
  storing it in this repository. Record its source and license in
  `assets/CREDITS.md` in the same commit.

## Sprites

- Sprites are Python scripts. Commit the script together with the sheet it builds.
- `tools/pixel/build.py` stops when a sprite uses a colour of its own.
- Every tower has four pictures at rest and four for its attack, all of one size.

## Speed

- The game has to run at 60 frames per second in 1920x1080 on a laptop with
  integrated graphics. The processor draws the picture, so what counts is the time
  for one picture: less than 8 ms in the last wave.
- The ground is painted once. Only what moves is drawn again.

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
