import { type Element, HIGHEST_LEVEL, type Part, type TowerKind, towers } from '../sim';
import { glowCode, glowing } from '../render/palette';
import type { Picture } from '../render/picture';
import type { SpriteName, Sprites } from '../render/sprites';
import type { Lettering } from './lettering';
import { partTexts, texts, towerTexts } from './texts';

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

/** The window for upgrades: where it is, and a row to click for every part. */
export interface UpgradeLayout {
  readonly box: Box;
  readonly rows: readonly Box[];
  /** Whether it is above its tip, which then points at the tower. */
  readonly isAbove: boolean;
}

export interface UpgradeOptions {
  /** The row at the mouse. */
  readonly hovered: number | undefined;
  /** The part that the key takes next. */
  readonly next: number | undefined;
  readonly motes: number;
  /** What the next level of a part costs, or undefined if there is none. */
  costOf(part: Part): number | undefined;
}

export interface Panels {
  /** Draws a part of the interface. It keeps its colours at night. */
  put(picture: Picture, sprite: SpriteName, x: number, y: number, frame?: number): void;
  frame(picture: Picture, sprite: SpriteName, box: Box): void;
  /** A little window about a tower, with its tip at this spot. */
  about(picture: Picture, kind: TowerKind, tipX: number, tipY: number, options?: AboutOptions): void;
  layoutUpgrades(bounds: Box, kind: TowerKind, tipX: number, tipY: number): UpgradeLayout;
  /** The levels of all parts of a tower, and what the next ones cost. */
  upgrades(
    picture: Picture,
    layout: UpgradeLayout,
    tower: { readonly kind: TowerKind; readonly parts: readonly Part[] },
    tipX: number,
    options: UpgradeOptions,
  ): void;
  /** A title with some lines below, in a bubble. */
  tell(picture: Picture, title: string, about: string, tipX: number, tipY: number): void;
  /** One line in a bubble. */
  say(picture: Picture, text: string, tipX: number, tipY: number): void;
}

export function drawButton(
  picture: Picture,
  panels: Panels,
  lettering: Lettering,
  box: Box,
  text: string,
  isHovered: boolean,
  big = false,
): void {
  panels.frame(picture, isHovered ? 'button-hover' : 'button', box);
  lettering.write(picture, text, box.x + (big ? 13 : 10), box.y + (big ? 6 : 7), ink.dark, big ? 'font-big' : 'font');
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

  /** Finds a place above a tip, or `drop` pixels below if there is no room, and always inside the picture. */
  const findPlace = (
    bounds: Box,
    tipX: number,
    tipY: number,
    width: number,
    height: number,
    drop = 46,
  ): Omit<UpgradeLayout, 'rows'> => {
    const tail = 5;
    const isAbove = tipY - tail - height >= bounds.y + 2;
    const x = Math.round(Math.min(bounds.x + bounds.width - width - 3, Math.max(bounds.x + 3, tipX - width / 2)));
    const y = Math.round(isAbove ? tipY - tail - height : tipY + drop);
    return { box: { x, y, width, height }, isAbove };
  };
  const drawBubble = (picture: Picture, { box, isAbove }: Omit<UpgradeLayout, 'rows'>, tipX: number): void => {
    frame(picture, 'bubble', box);
    const tailX = Math.round(Math.min(box.x + box.width - 18, Math.max(box.x + 9, tipX - 4)));
    if (isAbove) put(picture, 'bubble-tail', tailX, box.y + box.height - 1);
  };
  const bubble = (picture: Picture, tipX: number, tipY: number, width: number, height: number): Box => {
    const bounds = { x: picture.left, y: picture.top, width: picture.width, height: picture.height };
    const place = findPlace(bounds, tipX, tipY, width, height);
    drawBubble(picture, place, tipX);
    return place.box;
  };

  const partWords = [texts.highest, ...Object.values(partTexts).map(({ better }) => better)];
  /** From the left edge of a row: the key, the element, the gems, the words and the price. */
  const row = { key: 5, icon: 13, gems: 28, words: 28 + HIGHEST_LEVEL * 8 + 3, height: 19, gap: 2 };
  const rowWidth = row.words + Math.max(...partWords.map((words) => lettering.measure(words))) + 38;

  return {
    put,
    frame,

    about(picture, kind, tipX, tipY, { size = 'tower', price } = {}) {
      const { name, about } = towerTexts[kind];
      const { parts } = towers[kind];
      const font = size === 'card' ? 'font-big' : 'font';
      const cost = price === undefined ? '' : String(price);
      const titleWidth = lettering.measure(name, font) + parts.length * 13 + 3 + (cost ? 18 + lettering.measure(cost) : 0);
      // The text uses the whole width of a long name.
      const lines = size === 'name' ? [] : lettering.wrap(about, Math.max(titleWidth, size === 'card' ? 160 : 124));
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

    layoutUpgrades(bounds, kind, tipX, tipY) {
      const { parts } = towers[kind];
      const width = Math.max(rowWidth, lettering.measure(towerTexts[kind].name)) + 14;
      const height = 18 + parts.length * (row.height + row.gap) + 6;
      const place = findPlace(bounds, tipX, tipY, width, height, sprites[kind].height);
      const { x, y } = place.box;
      const rows = parts.map((_, index) => ({
        x: x + 7,
        y: y + 18 + index * (row.height + row.gap),
        width: width - 14,
        height: row.height,
      }));
      return { ...place, rows };
    },

    upgrades(picture, layout, { kind, parts }, tipX, { hovered, next, motes, costOf }) {
      drawBubble(picture, layout, tipX);
      lettering.write(picture, towerTexts[kind].name, layout.box.x + 9, layout.box.y + 6, ink.dark);
      parts.forEach((part, index) => {
        const box = layout.rows[index];
        if (!box) return;
        const cost = costOf(part);
        const isOpen = cost !== undefined && motes >= cost;
        // A finished part is not a button any more.
        if (cost !== undefined) frame(picture, !isOpen ? 'card-disabled' : hovered === index ? 'card-selected' : 'card', box);
        if (next === index) lettering.write(picture, 'U', box.x + row.key, box.y + 5, ink.soft);
        put(picture, elementIcons[part.element], box.x + row.icon, box.y + 4);
        for (let level = 0; level < HIGHEST_LEVEL; level += 1) {
          put(picture, level < part.level ? `gem-${part.element}` : 'gem-empty', box.x + row.gems + level * 8, box.y + 6);
        }
        const words = cost === undefined ? texts.highest : partTexts[part.element].better;
        lettering.write(picture, words, box.x + row.words, box.y + 5, isOpen ? ink.dark : ink.soft);
        if (cost === undefined) return;
        const price = String(cost);
        const priceX = box.x + box.width - 5 - lettering.measure(price);
        put(picture, 'icon-mote', priceX - 14, box.y + 4);
        lettering.write(picture, price, priceX, box.y + 5, isOpen ? ink.dark : ink.alarm);
      });
    },

    tell(picture, title, about, tipX, tipY) {
      const lines = lettering.wrap(about, 160);
      const width = Math.max(lettering.measure(title, 'font-big'), ...lines.map((line) => lettering.measure(line))) + 15;
      const { x, y } = bubble(picture, tipX, tipY, width, 28 + lines.length * 11);
      lettering.write(picture, title, x + 8, y + 6, ink.dark, 'font-big');
      lines.forEach((line, index) => lettering.write(picture, line, x + 8, y + 25 + index * 11, ink.soft));
    },

    say(picture, text, tipX, tipY) {
      const { x, y } = bubble(picture, tipX, tipY, lettering.measure(text) + 15, 21);
      lettering.write(picture, text, x + 8, y + 6, ink.dark);
    },
  };
}
