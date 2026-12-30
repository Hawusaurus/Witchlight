import data from '../../assets/sprites/sprites.json';
import sheetUrl from '../../assets/sprites/sprites.png';
import type { HeroChoice, TowerKind } from '../sim';
import { codeOfColor, EMPTY } from './palette';
import type { Spot } from './places';

export type SpriteName = keyof typeof data.sprites;

export interface Sprite {
  readonly width: number;
  readonly height: number;
  /** The pixel that stands on the ground. */
  readonly anchorX: number;
  readonly anchorY: number;
  /** The codes of all pixels, row by row. */
  readonly frames: readonly Uint8Array[];
}

export type Sprites = Readonly<Record<SpriteName, Sprite>>;

/** Where the attacks of a tower start, counted from the pixel it stands on. */
export function heartOf(kind: TowerKind): Spot {
  const [x = 0, y = 0] = data.hearts[kind];
  return { x, y };
}

/** Where the spell of a hero starts, counted from the pixel it stands on. */
export function handOf({ race, heroClass }: HeroChoice): Spot {
  const [x = 0, y = 0] = data.hands[`${race}-${heroClass}`];
  return { x, y };
}

/** Cuts the sprites out of the pixels of the sheet. */
export function cutSprites(sheet: { readonly width: number; readonly data: Uint8ClampedArray }): Sprites {
  const cut = ({ x, y, w, h, frames, anchor: [anchorX = 0, anchorY = 0] }: (typeof data.sprites)[SpriteName]): Sprite => ({
    width: w,
    height: h,
    anchorX,
    anchorY,
    frames: Array.from({ length: frames }, (_, frame) => {
      const codes = new Uint8Array(w * h).fill(EMPTY);
      for (let index = 0; index < codes.length; index += 1) {
        const at = ((y + Math.floor(index / w)) * sheet.width + x + frame * w + (index % w)) * 4;
        const [red = 0, green = 0, blue = 0, alpha = 0] = sheet.data.subarray(at, at + 4);
        if (alpha > 0) codes[index] = codeOfColor.get((red << 16) | (green << 8) | blue) ?? EMPTY;
      }
      return codes;
    }),
  });
  return Object.fromEntries(Object.entries(data.sprites).map(([name, place]) => [name, cut(place)])) as Sprites;
}

export async function loadSprites(): Promise<Sprites> {
  const image = new Image();
  image.src = sheetUrl;
  await image.decode();
  const canvas = new OffscreenCanvas(image.width, image.height);
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('This computer cannot draw pictures');
  context.drawImage(image, 0, 0);
  return cutSprites(context.getImageData(0, 0, image.width, image.height));
}
