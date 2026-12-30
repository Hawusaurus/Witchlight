import { colorCode, EMPTY, glowCode, type Ramp } from '../palette';
import { createPicture, type Picture } from '../picture';
import type { Sprite } from '../sprites';

/** Paints the pixels around everything that is there already. */
export function outline({ width, height, pixels }: Picture, code: number): void {
  const isFilled = pixels.map((old) => (old === EMPTY ? 0 : 1));
  for (let index = 0; index < pixels.length; index += 1) {
    if (isFilled[index]) continue;
    const column = index % width;
    const touches =
      (column > 0 && isFilled[index - 1]) ||
      (column < width - 1 && isFilled[index + 1]) ||
      isFilled[index - width] ||
      (index + width < width * height && isFilled[index + width]);
    if (touches) pixels[index] = code;
  }
}

/** Draws every frame on a small picture whose middle is 0, 0, or whose ground is, when `foot` is given. */
export function paintFrames(
  width: number,
  height: number,
  frames: number,
  paint: (picture: Picture, frame: number) => void,
  foot?: number,
): Sprite {
  const [anchorX, anchorY] = [Math.floor(width / 2), foot === undefined ? Math.floor(height / 2) : height - foot];
  return {
    width,
    height,
    anchorX,
    anchorY,
    frames: Array.from({ length: frames }, (_, frame) => {
      const picture = createPicture(width, height, -anchorX, -anchorY);
      paint(picture, frame);
      return picture.pixels;
    }),
  };
}

/** Draws a sprite from letters. Each one stands for a colour, anything else for nothing. */
export function letters(frames: readonly string[], colors: Readonly<Record<string, number>>, edge?: number): Sprite {
  const rows = frames.map((frame) => frame.split('/'));
  const border = edge === undefined ? 0 : 1;
  const [wide, tall] = [Math.max(...rows.flat().map((row) => row.length)), Math.max(...rows.map((frame) => frame.length))];
  return paintFrames(wide + 2 * border, tall + 2 * border, frames.length, (picture, frame) => {
    rows[frame]?.forEach((row, down) =>
      [...row].forEach((letter, across) => {
        const code = colors[letter];
        if (code !== undefined) picture.dot(picture.left + border + across, picture.top + border + down, code);
      }),
    );
    if (edge !== undefined) outline(picture, edge);
  });
}

/** Four sizes of a twinkling star. */
const twinkle = (ramp: Ramp, step: number, core = glowCode('gold', 3)): Sprite =>
  letters(
    [
      '......./......./......./...c',
      '......./......./...e/..ece/...e',
      '......./...e/...c/.eccce/...c/...e',
      '...e/...e/..ece/eecccee/..ece/...e/...e',
    ],
    { e: glowCode(ramp, step), c: core },
  );

export const stars = {
  silver: twinkle('blue', 3),
  blue: twinkle('blue', 2),
  gold: twinkle('gold', 1),
  mint: twinkle('mint', 1),
  plum: twinkle('plum', 3),
} as const;

/** They are carried by the wind and seen on their own. */
const BIG_LEAF = [
  '....ddd/..ddlld/.dlllmd/dllmmd/dmmmd/dddd',
  '...../.dddddd/dlllllmd/dmmmmd/.dddd',
  '.ddd/dlld/dlmd/dlmd/dmmd/.dmd/..d',
  'ddd/dllddd/dmlllmd/.dmmmmd/..dddd',
];
const BIG_PETAL = [
  '.dddd/dlllld/dllmmd/dmmmd/.ddd',
  '....../.ddddd/dllllmd/.dmmmd',
  '..ddd/.dllmd/dllmmd/dlmmd/.ddd',
  '.dd/dlld/dllmd/.dmmd/..dd',
];
const LEAF = ['...dd/..dld/.dlmd/dlmd/dd', '...../.ddd/dlmmd/.ddd', '..d/.dld/.dmd/.dmd/..d', 'dd/dld/.dlmd/..dld/...dd'];
const PETAL = ['.dd/dlld/dlmmd/.dmmd/..dd', '...../.dddd/dllmmd/.dddd', '..dd/.dmmd/dlmd/dlld/.dd', '.dd/.dld/.dld/.dmd/..d'];

export const bits = {
  leaf: letters(LEAF, { d: colorCode('leaf', 1), l: colorCode('leaf', 4), m: colorCode('leaf', 3) }),
  windLeaf: letters(BIG_LEAF, { d: colorCode('leaf', 0), l: colorCode('leaf', 4), m: colorCode('leaf', 3) }),
  autumnLeaf: letters(BIG_LEAF, { d: colorCode('fox', 0), l: colorCode('fox', 3), m: colorCode('fox', 2) }),
  petal: letters(PETAL, { d: colorCode('plum', 1), l: colorCode('plum', 4), m: colorCode('plum', 3) }),
  pinkPetal: letters(PETAL, { d: glowCode('pink', 0), l: glowCode('plum', 4), m: glowCode('pink', 1) }),
  goldPetal: letters(BIG_PETAL, { d: glowCode('fox', 2), l: glowCode('gold', 2), m: glowCode('gold', 1) }),
} as const;

/** The letter z in three sizes. */
export const sleepLetters: readonly Sprite[] = [
  'zzzz/..z/.z/zzzz',
  'zzzzz/...zz/..zz/.zz/zzzzz',
  'zzzzzzz/zzzzzzz/....zz/...zz/..zz/zzzzzzz/zzzzzzz',
].map((rows) =>
  letters([rows], { z: glowCode('blue', 3) }, glowCode('blue', 0)),
);

export const CRESCENT_FRAMES = 16;
const crescents = new Map<number, Sprite>();

/** A spinning crescent of this radius. */
export function crescentOf(radius: number): Sprite {
  const known = crescents.get(radius);
  if (known) return known;
  const [white, light, shade] = [glowCode('gold', 3), glowCode('blue', 3), glowCode('blue', 2)];
  const size = 2 * radius + 5;
  const sprite = paintFrames(size, size, CRESCENT_FRAMES, (picture, frame) => {
    const angle = (frame / CRESCENT_FRAMES) * Math.PI * 2;
    const [awayX, awayY] = [Math.cos(angle) * radius * 0.5, Math.sin(angle) * radius * 0.5];
    for (let y = -radius; y <= radius; y += 1) {
      for (let x = -radius; x <= radius; x += 1) {
        const [far, bite] = [Math.hypot(x, y), Math.hypot(x - awayX, y - awayY)];
        if (far > radius + 0.3 || bite < radius * 0.78) continue;
        picture.dot(x, y, bite < radius * 0.78 + 1 ? shade : far > radius - 0.9 ? light : white);
      }
    }
    outline(picture, glowCode('blue', 0));
  });
  crescents.set(radius, sprite);
  return sprite;
}

export const FLAME_FRAMES = 6;

/** A dancing flame: a drop with a pointed tip that sways, and a small second tongue. */
function flame(
  width: number,
  height: number,
  [edge, body, middle, core]: readonly [edge: number, body: number, middle: number, core: number],
): Sprite {
  return paintFrames(2 * width + 9, height + 7, FLAME_FRAMES, (picture, frame) => {
    const beat = (frame / FLAME_FRAMES) * Math.PI * 2;
    const tongue = (size: number, code: number, x = 0, lag = 0): void => {
      const tall = height * size * (1 + 0.16 * Math.sin(beat + lag));
      for (let up = 0; up < tall; up += 1) {
        const t = (up + 0.5) / tall;
        const half = (width / 2) * size * (t < 0.25 ? Math.sqrt(1 - ((0.25 - t) / 0.32) ** 2) : (1 - (t - 0.25) / 0.75) ** 0.7);
        const sway = Math.sin(beat - t * 3 + lag) * t * t * width * 0.36;
        const from = Math.round(x + sway - half);
        picture.box(from, -1 - up, Math.max(1, Math.round(x + sway + half) - from), 1, code);
      }
    };
    const side = frame < FLAME_FRAMES / 2 ? 1 : -1;
    tongue(0.6, body, side * width * 0.42, 2);
    tongue(1, body);
    tongue(0.66, middle);
    tongue(0.36, core);
    outline(picture, edge);
  }, 3);
}

const SUN_TONES = [glowCode('fox', 0), glowCode('fox', 2), glowCode('gold', 0), glowCode('gold', 2)] as const;
/** From small to large. */
export const flames: readonly Sprite[] = [flame(4, 7, SUN_TONES), flame(6, 12, SUN_TONES), flame(9, 17, SUN_TONES)];
