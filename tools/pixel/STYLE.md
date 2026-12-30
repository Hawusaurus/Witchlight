# Pixel style

Cute graphics with the charm of a cozy farming game: round, simple, warm, hand-made.
Still a little spooky, because this is a witches' forest. All art is our own. Never
copy or trace sprites, characters or tiles from another game.

- The game draws 640x360 pixels on a grid of 16x16 tiles and shows them three times
  as large in 1920x1080. Few pixels, so every pixel counts.
- Only the colours from `style.py`. No half-transparent pixels and no blur.
- Shapes are chunky and round, with big clear silhouettes. Three tones for each
  material, four at most. Leave out detail.
- Outlines are one pixel wide, in a dark tone of the object's own colour or in `line`,
  the dark plum. Never black.
- Light comes from the top left.
- Characters are small with big heads and dot eyes. The dark creatures are
  mischievous but cute: people should want a plush toy of them.
- The ground is seen from above, objects and people from the front.
- Sprites have no shadow on the ground. The game adds it.

## How it works

- `pix.py` has the drawing tools (`Art`) and `Sprite`: frames of one size, and the
  pixel in them that stands on the ground.
- `nature.py`, the three `towers` files, `people.py` and `ui.py` each have a function
  `sprites()` that returns all their sprites by name. `later.py` keeps towers for elements that
  are not in the game yet.
- `npm run sprites` packs them into `assets/sprites/`. With `-- sheet` it also saves
  an enlarged picture to `tools/pixel/sheet.png`. Look at it after every change.
