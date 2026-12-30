import { type Element, type TowerKind, towers } from '../sim';
import { glowCode, glowing } from '../render/palette';
import type { Picture } from '../render/picture';
import type { SpriteName, Sprites } from '../render/sprites';
import type { Lettering } from './lettering';
import { towerTexts } from './texts';

export interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export const isInside = ({ x, y, width, height }: Box, atX: number, atY: number): boolean =>
  atX >= x && atX < x + width && atY >= y && atY < y + height;

/** The corners of a frame are 8 pixels wide. Its edges and its middle repeat. */
const CORNER = 8;

const elementIcons: Readonly<Record<Element, SpriteName>> = { sun: 'icon-sun', nature: 'icon-nature', moon: 'icon-moon' };

export const ink = { dark: glowCode('wood', 0), soft: glowCode('wood', 2), light: glowCode('gold', 3), alarm: glowCode('blood', 1) };

export interface AboutOptions {
  /** `card` has the most room, `name` leaves out what the tower does. */
  readonly size?: 'card' | 'tower' | 'name';
  /** What merging costs. */
  readonly price?: number;
}

export interface Panels {
  /** Draws a part of the interface. It keeps its colours at night. */
  put(picture: Picture, sprite: SpriteName, x: number, y: number, frame?: number): void;
  frame(picture: Picture, sprite: SpriteName, box: Box): void;
  /** A little window about a tower, with its tip at this spot. */
  about(picture: Picture, kind: TowerKind, tipX: number, tipY: number, options?: AboutOptions): void;
  /** One line in a bubble. */
  say(picture: Picture, text: string, tipX: number, tipY: number): void;
}

export function createPanels(sprites: Sprites, lettering: Lettering): Panels {
  const put: Panels['put'] = (picture, sprite, x, y, frame = 0) =>
    picture.stamp(sprites[sprite], frame, x, y, { recolor: glowing });

  const frame: Panels['frame'] = (picture, name, { x, y, width, height }) => {
    const { width: size, frames } = sprites[name];
    const source = frames[0];
    if (!source) return;
    const middle = size - 2 * CORNER;
    const pick = (at: number, length: number): number => {
      if (at < CORNER) return at;
      if (at >= length - CORNER) return size - (length - at);
      return CORNER + ((at - CORNER) % middle);
    };
    for (let row = 0; row < height; row += 1) {
      const from = pick(row, height) * size;
      for (let column = 0; column < width; column += 1) {
        const code = source[from + pick(column, width)];
        if (code !== undefined && code !== 255) picture.dot(x + column, y + row, glowing[code] ?? code);
      }
    }
  };

  /** Places a bubble above its tip, or below if there is no room, and always inside the picture. */
  const bubble = (picture: Picture, tipX: number, tipY: number, width: number, height: number): Box => {
    const tail = 5;
    const above = tipY - tail - height >= picture.top + 2;
    const x = Math.round(Math.min(picture.left + picture.width - width - 3, Math.max(picture.left + 3, tipX - width / 2)));
    const y = Math.round(above ? tipY - tail - height : tipY + 46);
    const box = { x, y, width, height };
    frame(picture, 'bubble', box);
    const tailX = Math.round(Math.min(x + width - 18, Math.max(x + 9, tipX - 4)));
    if (above) put(picture, 'bubble-tail', tailX, y + height - 1);
    return box;
  };

  return {
    put,
    frame,

    about(picture, kind, tipX, tipY, { size = 'tower', price } = {}) {
      const { name, about } = towerTexts[kind];
      const { parts } = towers[kind];
      const font = size === 'card' ? 'font-big' : 'font';
      const lines = size === 'name' ? [] : lettering.wrap(about, size === 'card' ? 160 : 124);
      const cost = price === undefined ? '' : String(price);
      const titleWidth = lettering.measure(name, font) + parts.length * 13 + 3 + (cost ? 18 + lettering.measure(cost) : 0);
      const width = Math.max(titleWidth, ...lines.map((line) => lettering.measure(line))) + 15;
      const titleHeight = size === 'card' ? 19 : 13;
      const { x, y } = bubble(picture, tipX, tipY, width, titleHeight + lines.length * 11 + 9);
      lettering.write(picture, name, x + 8, y + 6, ink.dark, font);
      const iconY = y + (size === 'card' ? 8 : 4);
      const iconsX = x + 8 + lettering.measure(name, font) + 3;
      parts.forEach((part, index) => put(picture, elementIcons[part], iconsX + index * 13, iconY));
      lines.forEach((line, index) => {
        lettering.write(picture, line, x + 8, y + titleHeight + 6 + index * 11, ink.soft);
      });
      if (!cost) return;
      const costX = x + width - 7 - lettering.measure(cost);
      put(picture, 'icon-mote', costX - 14, iconY);
      lettering.write(picture, cost, costX, y + 6, ink.dark);
    },

    say(picture, text, tipX, tipY) {
      const { x, y } = bubble(picture, tipX, tipY, lettering.measure(text) + 15, 21);
      lettering.write(picture, text, x + 8, y + 6, ink.dark);
    },
  };
}
