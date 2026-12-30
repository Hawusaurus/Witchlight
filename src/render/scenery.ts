import { createPath, createRandom, type GameMap } from '../sim';
import type { SpriteName } from './sprites';
import { TILE } from './places';

/** Something that never moves. */
export interface Prop {
  readonly sprite: SpriteName;
  readonly x: number;
  readonly y: number;
  /** Half the width of its shadow. Without one, it is flat on the ground. */
  readonly shadow?: number;
}

export interface Pond {
  readonly x: number;
  readonly y: number;
  readonly radiusX: number;
  readonly radiusY: number;
}

export interface Scenery {
  readonly props: readonly Prop[];
  readonly flowers: readonly Prop[];
  readonly pond: Pond;
}

/** How far the forest goes on around the map, in pixels. Wide and tall windows show it. */
export const FOREST_WIDTH = 112;
export const FOREST_DEPTH = 72;

const TREES: readonly SpriteName[] = ['tree-round', 'tree-tall', 'fir', 'fir-wide', 'tree-fruit', 'tree-plum'];
const FLOWERS: readonly SpriteName[] = ['flower-pink', 'flower-blue', 'flower-white', 'flower-gold'];

/** Chosen by hand, in tiles. */
const PLACED: readonly (readonly [sprite: SpriteName, x: number, z: number, shadow: number])[] = [
  ['cottage', 15, 8.4, 25],
  ['rock', 12.3, 11.6, 9],
  ['bush', 1.4, 9.4, 10],
  ['bush', 16.4, 14.8, 10],
  ['bush-berries', 28.6, 17.7, 10],
  ['rock', 21.9, 20.9, 9],
  ['stump', 29.6, 21.3, 9],
  ['stump', 20.6, 14.2, 9],
  ['mushroom', 1.7, 13.4, 5],
  ['mushroom', 29.6, 11.3, 5],
  ['mushroom-small', 13.3, 7.6, 3],
  ['mushroom-small', 13.7, 8.1, 3],
  ['mushroom-small', 12.4, 21, 3],
  ['mushroom-small', 34.4, 6.3, 3],
];

/** Fills the edge of the map with forest and the rest with small things. It is the same every time. */
export function createScenery(map: GameMap): Scenery {
  const random = createRandom(11);
  const between = (from: number, to: number): number => from + random.next() * (to - from);
  const pick = <T>(list: readonly T[]): T => list[random.int(0, list.length - 1)] as T;
  const path = createPath(map.path);
  const [width, depth] = [map.width * TILE, map.depth * TILE];
  const pond: Pond = { x: 18.9 * TILE, y: 17.3 * TILE, radiusX: 25, radiusY: 15 };

  const freeOfPath = (x: number, y: number, room: number): boolean =>
    path.distanceTo(x / TILE, y / TILE) > map.pathWidth / 2 + room / TILE;
  const freeOfPlots = (x: number, y: number, room: number): boolean =>
    map.plots.every((plot) => Math.abs(x / TILE - plot.x - 1) > 1 + room / TILE || Math.abs(y / TILE - plot.z - 1) > 1 + room / TILE);

  const trees: Prop[] = [];
  /** Trees never cover the path or a plot. The crown reaches up from the spot where a tree stands. */
  const plant = (x: number, y: number, sprite = pick(TREES)): void => {
    const covers = [0, 14, 30, 44].some((up) =>
      [-14, 0, 14].some((side) => !freeOfPath(x + side, y - up, 2) || !freeOfPlots(x + side, y - up, 3)),
    );
    const crowded = trees.some((tree) => Math.hypot(tree.x - x, (tree.y - y) * 1.5) < 21);
    if (!covers && !crowded) trees.push({ sprite, x, y, shadow: 13 });
  };
  for (let y = 26 - FOREST_DEPTH; y < depth + FOREST_DEPTH + 50; y += 19) {
    const shift = between(0, 23);
    for (let x = shift - FOREST_WIDTH; x < width + FOREST_WIDTH; x += 24) {
      const inside = x > 26 && x < width - 24 && y > 34 && y < depth - 2;
      if (!inside) plant(x + between(-4, 4), y + between(-4, 4));
    }
  }
  plant(66, 322, 'tree-plum');
  plant(104, 342, 'tree-fruit');
  plant(44, 338, 'fir-wide');
  plant(252, 344, 'tree-round');
  plant(336, 346, 'tree-plum');

  const placed = PLACED.map(([sprite, x, z, shadow]) => ({ sprite, x: x * TILE, y: z * TILE, shadow }));
  const flowers: Prop[] = [];
  const taken = [...trees, ...placed].map(({ x, y }) => ({ x, y }));
  for (let tries = 0; tries < 900 && flowers.length < 70; tries += 1) {
    const [x, y] = [between(4, width - 4), between(40, depth - 6)];
    const free =
      freeOfPath(x, y - 3, 7) &&
      freeOfPlots(x, y - 3, 6) &&
      Math.hypot((x - pond.x) / (pond.radiusX + 9), (y - pond.y) / (pond.radiusY + 7)) > 1 &&
      Math.hypot(x - map.witchlight.x * TILE, y - map.witchlight.z * TILE) > 38 &&
      taken.every((other) => Math.abs(other.x - x) > 12 || Math.abs(other.y - y) > 10);
    if (!free) continue;
    taken.push({ x, y });
    const sprite = pick(FLOWERS);
    for (let count = random.int(1, 3); count > 0; count -= 1) {
      flowers.push({ sprite, x: x + between(-7, 7), y: y + between(-3, 3) });
    }
  }
  return { props: [...trees, ...placed].sort((a, b) => a.y - b.y), flowers, pond };
}
