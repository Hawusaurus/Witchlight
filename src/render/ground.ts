import { createRandom, type GameMap, listSquares } from '../sim';
import { colorCode, darker, lighter, type Ramp } from './palette';
import { createPicture, type Picture } from './picture';
import { FOREST_DEPTH, FOREST_WIDTH, type Pond, type Scenery } from './scenery';
import type { Sprites } from './sprites';
import { TILE } from './places';

/** Small marks in the grass, as pixels. */
const TUFTS = [
  [[0, 0], [1, 1], [2, 0], [1, 2]],
  [[0, 1], [1, 0], [2, 1], [3, 0]],
  [[0, 0], [0, 1], [2, 1], [3, 0]],
] as const;

/** How far the trodden middle of the path wobbles. */
const treadAt = (x: number, y: number): number =>
  5.6 +
  1.5 * Math.sin(x * 0.16 + 1.3 * Math.sin(y * 0.05)) +
  1.2 * Math.sin(y * 0.21 + x * 0.04) +
  0.8 * Math.sin(x * 0.43 - y * 0.37);

/** Where grass grows over the edge of the path. */
const isOvergrown = (x: number, y: number): boolean =>
  Math.sin(x * 0.9 + y * 0.31) + Math.sin(y * 1.1 - x * 0.23) + Math.sin(x * 0.37 + 2) + Math.sin(y * 0.41) > 1.35;

/** Paints everything flat: grass, the path, the pond, the building squares and all shadows that never move. */
export function createGround(map: GameMap, sprites: Sprites, { props, flowers, pond }: Scenery): Picture {
  const width = Math.round(map.width * TILE) + 2 * FOREST_WIDTH;
  const height = Math.round(map.depth * TILE) + 2 * FOREST_DEPTH;
  const picture = createPicture(width, height, -FOREST_WIDTH, -FOREST_DEPTH);
  const { left, top } = picture;
  const random = createRandom(7);
  const between = (from: number, to: number): number => from + random.next() * (to - from);

  paintGrass();
  paintPath();
  paintPond(pond);
  for (const { x, z, id } of listSquares(map)) {
    picture.stamp(sprites.slab, id + Math.floor(id / 4), (x - 0.5) * TILE, (z - 0.5) * TILE);
  }
  for (const { sprite, x, y } of flowers) picture.stamp(sprites[sprite], 0, x, y);
  for (const { x, y, shadow } of props) if (shadow) paintShadow(picture, x, y, shadow);
  return picture;

  function paintGrass(): void {
    picture.box(left, top, width, height, colorCode('grass', 2));
    const meadow = colorCode('grass', 3);
    for (let count = 0; count < 58; count += 1) {
      const [x, y] = [between(left, left + width), between(top, top + height)];
      for (let part = 0; part < 5; part += 1) {
        picture.ellipse(x + between(-16, 16), y + between(-7, 7), between(7, 17), between(4, 9), meadow);
      }
    }
    for (let row = 0; row < height; row += 9) {
      for (let column = 0; column < width; column += 11) {
        if (random.next() > 0.62) continue;
        const [x, y] = [left + column + random.int(0, 8), top + row + random.int(0, 6)];
        const paint = random.next() < 0.6 ? darker : lighter;
        for (const [dx, dy] of TUFTS[random.int(0, TUFTS.length - 1)] ?? []) picture.dot(x + dx, y + dy, paint);
      }
    }
  }

  function paintPath(): void {
    const half = map.pathWidth * TILE * 0.5 - 1;
    const isPath = new Uint8Array(width * height);
    const isTrodden = new Uint8Array(width * height);
    map.path.slice(1).forEach((to, index) => {
      const from = map.path[index] ?? to;
      const [fromX, toX] = [Math.min(from.x, to.x), Math.max(from.x, to.x)].map((x) => Math.round(x * TILE)) as [number, number];
      const [fromY, toY] = [Math.min(from.z, to.z), Math.max(from.z, to.z)].map((z) => Math.round(z * TILE)) as [number, number];
      for (let y = Math.max(top, fromY - half); y < Math.min(top + height, toY + half); y += 1) {
        for (let x = Math.max(left, fromX - half); x < Math.min(left + width, toX + half); x += 1) {
          const [dx, dy] = [Math.max(fromX - x, x + 1 - toX, 0), Math.max(fromY - y, y + 1 - toY, 0)];
          // The corners stay square, but not sharp.
          const reach = Math.max(dx, dy, dx + dy - half + 2.5);
          const [column, row] = [x - left, y - top];
          if (reach > half || (reach > half - 1 && isOvergrown(column, row))) continue;
          isPath[row * width + column] = 1;
          if (Math.hypot(dx, dy) < treadAt(x, y)) isTrodden[row * width + column] = 1;
        }
      }
    });
    const at = (column: number, row: number): boolean => isPath[row * width + column] === 1;
    const set = (column: number, row: number, ramp: Ramp, step: number): void => {
      picture.pixels[row * width + column] = colorCode(ramp, step);
    };
    for (let row = 5; row < height - 2; row += 1) {
      for (let column = 1; column < width - 1; column += 1) {
        if (!at(column, row)) {
          // The grass ends in a dark rim, and above the lower edge in a bright one.
          if (at(column, row + 1)) set(column, row, 'grass', 4);
          else if (at(column, row + 2)) set(column, row, 'grass', 3);
          else if (at(column - 1, row) || at(column + 1, row) || at(column, row - 1)) set(column, row, 'grass', 1);
          continue;
        }
        const depth = [1, 2, 3, 4].find((up) => !at(column, row - up)) ?? 5;
        const atSide = !at(column - 1, row) || !at(column + 1, row) || !at(column, row + 1);
        if (depth === 1) set(column, row, 'dirt', 0);
        else if (depth <= 3) set(column, row, 'dirt', 1);
        else if (depth === 4 || atSide) set(column, row, 'dirt', 2);
        else set(column, row, 'dirt', isTrodden[row * width + column] ? 4 : 3);
      }
    }
    for (let count = 0; count < 420; count += 1) {
      const [column, row] = [random.int(0, width - 4), random.int(6, height - 6)];
      if (!at(column, row) || !at(column + 2, row + 1) || !at(column, row - 5) || !at(column, row + 3)) continue;
      const isStone = random.next() < 0.5;
      picture.box(left + column, top + row, 2, isStone ? 2 : 1, colorCode('dirt', 2));
      if (isStone) picture.dot(left + column, top + row, colorCode('bone', 2));
    }
  }

  function paintPond({ x, y, radiusX, radiusY }: Pond): void {
    const water = (grow: number, down: number, ramp: Ramp, step: number): void => {
      const code = colorCode(ramp, step);
      picture.ellipse(x, y + down, radiusX + grow, radiusY + grow, code);
      picture.ellipse(x - radiusX * 0.4, y + radiusY * 0.3 + down, radiusX * 0.7 + grow, radiusY * 0.8 + grow, code);
      picture.ellipse(x + radiusX * 0.4, y - radiusY * 0.2 + down, radiusX * 0.7 + grow, radiusY * 0.85 + grow, code);
    };
    water(1, 1, 'grass', 4);
    water(1, 0, 'dirt', 1);
    water(0, 0, 'blue', 0);
    water(-1.5, 2, 'blue', 1);
    picture.ellipse(x, y + radiusY * 0.55, radiusX * 0.8, radiusY * 0.45, colorCode('blue', 2));
    for (const [dx, dy, length] of [[-0.4, 0.5, 5], [0.25, 0.35, 7], [0.05, -0.2, 4], [-0.55, 0, 3]] as const) {
      picture.box(x + dx * radiusX, y + dy * radiusY, length, 1, colorCode('blue', 3));
    }
    for (const [dx, dy, size] of [[-0.3, -0.1, 4], [0.42, 0.1, 5], [0.12, 0.62, 4]] as const) {
      const [padX, padY] = [x + dx * radiusX, y + dy * radiusY];
      picture.ellipse(padX, padY + 1, size, size * 0.55, colorCode('blue', 0));
      picture.ellipse(padX, padY, size, size * 0.55, colorCode('leaf', 3));
      picture.ellipse(padX - 0.5, padY - 0.7, size * 0.7, size * 0.3, colorCode('leaf', 4));
    }
  }
}

export function paintShadow(picture: Picture, x: number, y: number, size: number): void {
  picture.ellipse(x + size * 0.18, y - 0.5, size, Math.max(2, size * 0.36), darker);
}
