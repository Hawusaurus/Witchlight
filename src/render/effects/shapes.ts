import type { Paint, Picture } from '../picture';

export const TURN = Math.PI * 2;
export const easeOut = (t: number): number => 1 - (1 - t) ** 3;
export const clamp = (value: number): number => Math.min(1, Math.max(0, value));

/** Every layer is painted over the ones before it, this many pixels larger or smaller than the shape. */
export type Layers = readonly (readonly [grow: number, paint: Paint])[];

/** Circles that melt into one shape, because each layer is painted for all of them at once. */
export interface Blobs {
  add(x: number, y: number, radius: number): void;
  /** Paints all circles and forgets them. `soft` ones fade out at their edge in a pattern of dots. */
  draw(picture: Picture, layers: Layers, soft?: boolean): void;
}

export function createBlobs(): Blobs {
  const blobs: { x: number; y: number; radius: number }[] = [];
  let count = 0;
  return {
    add(x, y, radius) {
      const blob = (blobs[count] ??= { x, y, radius });
      Object.assign(blob, { x, y, radius });
      count += 1;
    },
    draw(picture, layers, soft = false) {
      for (const [grow, paint] of layers) {
        for (let index = 0; index < count; index += 1) {
          const { x = 0, y = 0, radius = 0 } = blobs[index] ?? {};
          const size = radius + grow;
          if (radius <= 0 || size <= 0.4) continue;
          if (soft) picture.glow(x, y, size, size, paint);
          else picture.ellipse(x, y, Math.max(0.6, size), Math.max(0.6, size), paint);
        }
      }
      count = 0;
    },
  };
}

/** A flat ring. `flat` is its height compared to its width: 0.7 lies on the ground. */
export function ring(
  picture: Picture,
  x: number,
  y: number,
  radius: number,
  thickness: number,
  flat: number,
  paint: Paint,
): void {
  const [tall, holeWide, holeTall] = [radius * flat, radius - thickness, (radius - thickness) * flat];
  for (let line = Math.floor(y - tall); line <= y + tall; line += 1) {
    const down = line + 0.5 - y;
    const outside = 1 - (down / tall) ** 2;
    if (outside <= 0) continue;
    const half = Math.sqrt(outside) * radius;
    const inside = holeTall > 0 ? 1 - (down / holeTall) ** 2 : 0;
    if (inside <= 0) {
      picture.box(x - half, line, half * 2, 1, paint);
      continue;
    }
    const hole = Math.sqrt(inside) * holeWide;
    picture.box(x - half, line, half - hole, 1, paint);
    picture.box(x + hole, line, half - hole, 1, paint);
  }
}

const cornersX: number[] = [];
const cornersY: number[] = [];
const crossings: number[] = [];

/** A star with pointed rays. Every second ray is shorter. */
export function star(
  picture: Picture,
  x: number,
  y: number,
  rays: number,
  outer: number,
  inner: number,
  turn: number,
  paint: Paint,
): void {
  const corners = rays * 2;
  for (let corner = 0; corner < corners; corner += 1) {
    const far = corner % 2 === 1 ? inner : corner % 4 === 0 ? outer : inner + (outer - inner) * 0.55;
    cornersX[corner] = x + Math.cos(turn + (corner / corners) * TURN) * far;
    cornersY[corner] = y + Math.sin(turn + (corner / corners) * TURN) * far;
  }
  for (let line = Math.floor(y - outer); line <= y + outer; line += 1) {
    const middle = line + 0.5;
    crossings.length = 0;
    for (let corner = 0; corner < corners; corner += 1) {
      const next = (corner + 1) % corners;
      const [ax = 0, ay = 0, bx = 0, by = 0] = [cornersX[corner], cornersY[corner], cornersX[next], cornersY[next]];
      if (ay > middle !== by > middle) crossings.push(ax + ((middle - ay) / (by - ay)) * (bx - ax));
    }
    crossings.sort((a, b) => a - b);
    for (let index = 0; index + 1 < crossings.length; index += 2) {
      const [from = 0, to = 0] = [crossings[index], crossings[index + 1]];
      picture.box(from, line, to - from, 1, paint);
    }
  }
}

/** The same star in several colours, from the outline to the bright core. */
export function brightStar(
  picture: Picture,
  x: number,
  y: number,
  rays: number,
  size: number,
  turn: number,
  [edge, body, core]: readonly [Paint, Paint, Paint],
): void {
  if (size < 1.5) return;
  star(picture, x, y, rays, size + 2.4, size * 0.42 + 1.4, turn, edge);
  star(picture, x, y, rays, size, size * 0.42, turn, body);
  star(picture, x, y, rays, size * 0.62, size * 0.3, turn, core);
}
