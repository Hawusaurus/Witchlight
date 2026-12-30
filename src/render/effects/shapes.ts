import type { Paint, Picture } from '../picture';

export const TURN = Math.PI * 2;
export const easeOut = (t: number): number => 1 - (1 - t) ** 3;
export const clamp = (value: number): number => Math.min(1, Math.max(0, value));

/** Works something out only once for every key. */
export function once<Key, Value>(make: (key: Key) => Value): (key: Key) => Value {
  const known = new Map<Key, Value>();
  return (key) => {
    const old = known.get(key);
    if (old !== undefined) return old;
    const value = make(key);
    known.set(key, value);
    return value;
  };
}

/** The order in which the dots of a square of 4x4 go when something fades. */
const PATTERN = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
/** Whether a dot is still there when only this share of all dots is left. */
export const isLeft = (x: number, y: number, share: number): boolean =>
  share >= 1 || (PATTERN[(y & 3) * 4 + (x & 3)] ?? 0) < share * 16;

/** Every layer is painted over the ones before it, this many pixels larger or smaller than the shape. */
export type Layers = readonly (readonly [grow: number, paint: Paint])[];

/** Circles that melt into one shape, because each layer is painted for all of them at once. */
export interface Blobs {
  add(x: number, y: number, radius: number): void;
  /** Paints all circles and forgets them. `soft` ones fade out at their edge in a pattern of dots. */
  draw(picture: Picture, layers: Layers, soft?: boolean): void;
}

export function createBlobs(): Blobs {
  // Hundreds of them for every picture, so nothing new is made for each.
  const blobs: number[] = [];
  let count = 0;
  return {
    add(x, y, radius) {
      if (radius <= 0) return;
      blobs[count] = x;
      blobs[count + 1] = y;
      blobs[count + 2] = radius;
      count += 3;
    },
    draw(picture, layers, soft = false) {
      for (const [grow, paint] of layers) {
        for (let index = 0; index < count; index += 3) {
          const [x, y, size] = [blobs[index] ?? 0, blobs[index + 1] ?? 0, (blobs[index + 2] ?? 0) + grow];
          if (size <= 0.4) continue;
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
  fillCorners(picture, corners, y - outer, y + outer, paint);
}

/** Fills the shape between the first `corners` corners. */
function fillCorners(picture: Picture, corners: number, top: number, bottom: number, paint: Paint): void {
  for (let line = Math.floor(top); line <= bottom; line += 1) {
    const middle = line + 0.5;
    let count = 0;
    let [ax, ay] = [cornersX[corners - 1] ?? 0, cornersY[corners - 1] ?? 0];
    for (let corner = 0; corner < corners; corner += 1) {
      const [bx, by] = [cornersX[corner] ?? 0, cornersY[corner] ?? 0];
      if (ay > middle !== by > middle) {
        const crossing = ax + ((middle - ay) / (by - ay)) * (bx - ax);
        // They are few, so each one goes straight to its place from left to right.
        let place = count;
        for (; place > 0 && (crossings[place - 1] ?? 0) > crossing; place -= 1) crossings[place] = crossings[place - 1] ?? 0;
        crossings[place] = crossing;
        count += 1;
      }
      [ax, ay] = [bx, by];
    }
    for (let index = 0; index + 1 < count; index += 2) {
      const from = crossings[index] ?? 0;
      picture.box(from, line, (crossings[index + 1] ?? 0) - from, 1, paint);
    }
  }
}

/** The head of an arrow that points in this direction. Its tip is at x, y. */
export function arrowHead(
  picture: Picture,
  x: number,
  y: number,
  angle: number,
  length: number,
  half: number,
  paint: Paint,
): void {
  const [dirX, dirY] = [Math.cos(angle), Math.sin(angle)];
  const [backX, backY] = [x - dirX * length, y - dirY * length];
  [cornersX[0], cornersX[1], cornersX[2]] = [x, backX - dirY * half, backX + dirY * half];
  [cornersY[0], cornersY[1], cornersY[2]] = [y, backY + dirX * half, backY - dirX * half];
  fillCorners(picture, 3, y - length - half, y + length + half, paint);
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
