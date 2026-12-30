import data from '../../assets/sprites/sprites.json';
import { type ColorTable, EMPTY, onlyColor } from '../render/palette';
import type { Picture } from '../render/picture';
import type { Sprites } from '../render/sprites';

export type Font = keyof typeof data.letters.advance;

export interface Lettering {
  /** How wide a text is, in pixels. */
  measure(text: string, font?: Font): number;
  /** Breaks a text into lines that are at most this wide. */
  wrap(text: string, width: number, font?: Font): readonly string[];
  /** Writes a line. x and y are its top left corner. */
  write(picture: Picture, text: string, x: number, y: number, color: number, font?: Font): void;
}

const { characters, advance } = data.letters;

export function createLettering(sprites: Sprites): Lettering {
  const widthsOf = (font: Font): readonly number[] => {
    const { width, frames } = sprites[font];
    return frames.map((pixels, index) => {
      if (characters[index] === ' ') return advance[font].space;
      const last = pixels.reduce((most, code, at) => (code === EMPTY ? most : Math.max(most, at % width)), 0);
      return last + 1 + advance[font].gap;
    });
  };
  const widths: Readonly<Record<Font, readonly number[]>> = { font: widthsOf('font'), 'font-big': widthsOf('font-big') };
  const inks = new Map<number, ColorTable>();
  const inkOf = (color: number): ColorTable => {
    const ink = inks.get(color) ?? onlyColor(color);
    inks.set(color, ink);
    return ink;
  };
  const widthOf = (character: string, font: Font): number => widths[font][characters.indexOf(character)] ?? 0;
  const measure = (text: string, font: Font = 'font'): number =>
    [...text].reduce((sum, character) => sum + widthOf(character, font), 0);

  return {
    measure,
    wrap(text, width, font) {
      const lines: string[] = [];
      for (const word of text.split(' ')) {
        const longer = lines.length > 0 ? `${lines.at(-1)} ${word}` : word;
        if (lines.length > 0 && measure(longer, font) <= width) lines[lines.length - 1] = longer;
        else lines.push(word);
      }
      return lines;
    },
    write(picture, text, x, y, color, font = 'font') {
      let at = x;
      for (const character of text) {
        const frame = characters.indexOf(character);
        if (frame >= 0) picture.stamp(sprites[font], frame, at, y, { recolor: inkOf(color) });
        at += widthOf(character, font);
      }
    },
  };
}
