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
      const [fromX, toX] = [Math.max(left, Math.floor(x - radiusX)), Math.min(left + width, Math.ceil(x + radiusX))];
      const [fromY, toY] = [Math.max(top, Math.floor(y - radiusY)), Math.min(top + height, Math.ceil(y + radiusY))];
      for (let line = fromY; line < toY; line += 1) {
        const down = ((line + 0.5 - y) / radiusY) ** 2;
        for (let column = fromX; column < toX; column += 1) {
          const across = (column + 0.5 - x) / radiusX;
          const far = across * across + down;
          const inside = far < 0.58 || (far < 0.8 && (column + line) % 2 === 0) || (far < 1 && column % 2 === 0 && line % 2 === 0);
          if (inside) paintAt((line - top) * width + column - left, paint);
        }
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
