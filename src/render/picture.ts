import { type ColorTable, EMPTY } from './palette';
import type { Sprite } from './sprites';

/** A colour to draw with, or a table that changes the pixels that are already there. */
export type Paint = number | ColorTable;

export interface StampOptions {
  readonly mirrored?: boolean;
  /** Changes the colours of the sprite on the way. */
  readonly recolor?: ColorTable;
  /** Width and height compared to the sprite. It stretches from the pixel that stands on the ground. */
  readonly stretch?: readonly [number, number];
}

/** Pixels to draw on. Everything outside of them is cut off. */
export interface Picture {
  readonly width: number;
  readonly height: number;
  /** The coordinates of the top left pixel. */
  readonly left: number;
  readonly top: number;
  readonly pixels: Uint8Array;
  /** The same pixels, but the top left one has these coordinates. */
  from(left: number, top: number): Picture;
  dot(x: number, y: number, paint: Paint): void;
  box(x: number, y: number, width: number, height: number, paint: Paint): void;
  ellipse(x: number, y: number, radiusX: number, radiusY: number, paint: Paint): void;
  /** An ellipse that fades out at its edge in a pattern of dots. */
  glow(x: number, y: number, radiusX: number, radiusY: number, paint: Paint): void;
  line(fromX: number, fromY: number, toX: number, toY: number, thickness: number, paint: Paint): void;
  /** Draws a sprite with its ground pixel at x, y. */
  stamp(sprite: Sprite, frame: number, x: number, y: number, options?: StampOptions): void;
  /** Copies everything from a picture that is at least as large. */
  copy(source: Picture): void;
}

/** The first pixel of a row whose middle is less than this share (squared) of the radius away from x. */
const firstWithin = (share: number, x: number, radius: number): number =>
  share > 0 ? Math.floor(x - 0.5 - Math.sqrt(share) * radius) + 1 : Infinity;
const lastWithin = (share: number, x: number, radius: number): number =>
  share > 0 ? Math.ceil(x - 0.5 + Math.sqrt(share) * radius) - 1 : -Infinity;

const spansOfFrames = new WeakMap<Uint8Array, Uint16Array>();

/** For every row of a picture where its pixels begin and end. */
function spansOf(frame: Uint8Array, width: number): Uint16Array {
  const known = spansOfFrames.get(frame);
  if (known) return known;
  const spans = new Uint16Array((frame.length / width) * 2);
  for (let line = 0; line * width < frame.length; line += 1) {
    const row = frame.subarray(line * width, (line + 1) * width);
    const first = row.findIndex((code) => code !== EMPTY);
    if (first >= 0) spans.set([first, row.findLastIndex((code) => code !== EMPTY) + 1], line * 2);
  }
  spansOfFrames.set(frame, spans);
  return spans;
}

export function createPicture(width: number, height: number, left = 0, top = 0, pixels?: Uint8Array): Picture {
  const data = pixels ?? new Uint8Array(width * height).fill(EMPTY);

  const paintAt = (index: number, paint: Paint): void => {
    data[index] = typeof paint === 'number' ? paint : (paint[data[index] ?? EMPTY] ?? EMPTY);
  };

  /** Paints a row from one x to another, the last one left out. */
  const row = (fromX: number, toX: number, y: number, paint: Paint): void => {
    const line = Math.round(y) - top;
    if (line < 0 || line >= height) return;
    const start = Math.max(0, Math.round(fromX) - left);
    const end = Math.min(width, Math.round(toX) - left);
    for (let index = line * width + start; index < line * width + end; index += 1) paintAt(index, paint);
  };

  /** Paints every second pixel from one x to another, the last one too. They are even on even lines. */
  const dots = (start: number, fromX: number, toX: number, line: number, paint: Paint): void => {
    const from = Math.max(left, fromX);
    const end = Math.min(left + width - 1, toX);
    for (let column = from + (Math.abs(from + line) % 2); column <= end; column += 2) paintAt(start + column, paint);
  };

  return {
    width,
    height,
    left,
    top,
    pixels: data,
    from: (newLeft, newTop) => createPicture(width, height, newLeft, newTop, data),
    dot(x, y, paint) {
      // Effects draw thousands of dots for every picture, so this takes the shortest way.
      const [column, line] = [Math.floor(x) - left, Math.floor(y) - top];
      if (column >= 0 && column < width && line >= 0 && line < height) paintAt(line * width + column, paint);
    },
    box(x, y, boxWidth, boxHeight, paint) {
      for (let line = 0; line < boxHeight; line += 1) row(x, x + boxWidth, y + line, paint);
    },
    ellipse(x, y, radiusX, radiusY, paint) {
      for (let line = Math.floor(y - radiusY); line <= y + radiusY; line += 1) {
        const inside = 1 - ((line + 0.5 - y) / radiusY) ** 2;
        if (inside <= 0) continue;
        const half = Math.sqrt(inside) * radiusX;
        row(x - half, x + half, line, paint);
      }
    },
    glow(x, y, radiusX, radiusY, paint) {
      if (radiusX <= 0 || radiusY <= 0) return;
      const toY = Math.min(top + height, Math.ceil(y + radiusY));
      for (let line = Math.max(top, Math.floor(y - radiusY)); line < toY; line += 1) {
        const down = ((line + 0.5 - y) / radiusY) ** 2;
        const start = (line - top) * width - left;
        const [first, last] = [firstWithin(1 - down, x, radiusX), lastWithin(1 - down, x, radiusX)];
        const [firstDense, lastDense] = [firstWithin(0.8 - down, x, radiusX), lastWithin(0.8 - down, x, radiusX)];
        const [firstFull, lastFull] = [firstWithin(0.58 - down, x, radiusX), lastWithin(0.58 - down, x, radiusX)];
        // From the outside to the middle: every fourth pixel, every second one, all of them.
        if (line % 2 === 0) {
          dots(start, first, Math.min(last, firstDense - 1), 0, paint);
          dots(start, Math.max(first, lastDense + 1, firstDense), last, 0, paint);
        }
        dots(start, firstDense, Math.min(lastDense, firstFull - 1), line, paint);
        dots(start, Math.max(firstDense, lastFull + 1, firstFull), lastDense, line, paint);
        const end = start + Math.min(left + width - 1, lastFull);
        if (typeof paint === 'number') data.fill(paint, start + Math.max(left, firstFull), Math.max(start + left, end + 1));
        else for (let index = start + Math.max(left, firstFull); index <= end; index += 1) data[index] = paint[data[index] ?? EMPTY] ?? EMPTY;
      }
    },
    line(fromX, fromY, toX, toY, thickness, paint) {
      const steps = Math.max(1, Math.ceil(Math.max(Math.abs(toX - fromX), Math.abs(toY - fromY))));
      const half = thickness / 2;
      let [lastX, lastY] = [NaN, NaN];
      for (let step = 0; step <= steps; step += 1) {
        const x = Math.round(fromX + ((toX - fromX) * step) / steps - half);
        const y = Math.round(fromY + ((toY - fromY) * step) / steps - half);
        if (x === lastX && y === lastY) continue;
        [lastX, lastY] = [x, y];
        for (let down = 0; down < Math.max(1, thickness); down += 1) row(x, x + Math.max(1, thickness), y + down, paint);
      }
    },
    stamp(sprite, frame, x, y, { mirrored = false, recolor, stretch } = {}) {
      const source = sprite.frames[((Math.floor(frame) % sprite.frames.length) + sprite.frames.length) % sprite.frames.length];
      if (!source) return;
      const [wide, tall] = stretch ?? [1, 1];
      if (wide <= 0 || tall <= 0) return;
      const anchorX = mirrored ? sprite.width - 1 - sprite.anchorX : sprite.anchorX;
      const startX = Math.round(x) - Math.round(anchorX * wide) - left;
      const startY = Math.round(y) - Math.round(sprite.anchorY * tall) - top;
      if (wide === 1 && tall === 1) {
        // Most sprites keep their size. Only the part of each row that holds pixels is looked at.
        const spans = spansOf(source, sprite.width);
        const step = mirrored ? -1 : 1;
        for (let line = Math.max(0, -startY); line < Math.min(sprite.height, height - startY); line += 1) {
          const [from, to] = [spans[line * 2] ?? 0, spans[line * 2 + 1] ?? 0];
          const first = Math.max(0, -startX, mirrored ? sprite.width - to : from);
          const last = Math.min(width - startX, mirrored ? sprite.width - from : to);
          let index = line * sprite.width + (mirrored ? sprite.width - 1 - first : first);
          const target = (startY + line) * width + startX;
          for (let column = first; column < last; column += 1, index += step) {
            const code = source[index] ?? EMPTY;
            if (code !== EMPTY) data[target + column] = recolor ? (recolor[code] ?? EMPTY) : code;
          }
        }
        return;
      }
      const [columns, lines] = [Math.round(sprite.width * wide), Math.round(sprite.height * tall)];
      for (let line = Math.max(0, -startY); line < Math.min(lines, height - startY); line += 1) {
        const sourceRow = Math.floor(line / tall) * sprite.width;
        const targetRow = (startY + line) * width + startX;
        for (let column = Math.max(0, -startX); column < Math.min(columns, width - startX); column += 1) {
          const across = Math.floor(column / wide);
          const code = source[sourceRow + (mirrored ? sprite.width - 1 - across : across)] ?? EMPTY;
          if (code !== EMPTY) data[targetRow + column] = recolor ? (recolor[code] ?? EMPTY) : code;
        }
      }
    },
    copy(source) {
      const [offsetX, offsetY] = [left - source.left, top - source.top];
      for (let line = 0; line < height; line += 1) {
        const start = (line + offsetY) * source.width + offsetX;
        data.set(source.pixels.subarray(start, start + width), line * width);
      }
    },
  };
}
