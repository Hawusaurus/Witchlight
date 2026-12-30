import type { GameMap, Random } from '../sim';
import { CAMERA_TILT } from './camera';
import type { Terrain } from './terrain';

export interface Placement {
  readonly x: number;
  readonly z: number;
  readonly turn: number;
  readonly size: number;
  /** Brightness of the vertex colours, around 1. */
  readonly tone: number;
  readonly lean: number;
}

/** What to scatter, from the edge of the open ground outwards. */
export interface Layer {
  readonly models: readonly string[];
  /** Models with a front, which they turn roughly towards the camera. */
  readonly facing?: readonly string[];
  readonly spacing: number;
  /** Chance that a free spot is used, by distance to the forest edge. */
  chance(forestDistance: number, pathDistance: number): number;
  readonly size: readonly [number, number];
  /** Height at size 1. Anything taller than the ground cover must not hide the open ground. */
  readonly height?: number;
  /** How much of the height is solid enough to hide something behind it. */
  readonly solid?: number;
  readonly lean?: number;
  readonly sway?: number;
  /** Trees stay when a tower is built next to them. Everything else makes room. */
  readonly tree?: boolean;
  readonly leafy?: boolean;
  readonly castShadow?: boolean;
  /** Free space kept to other models with a radius. */
  readonly radius?: number;
}

export const FOREST_LAYERS: readonly Layer[] = [
  {
    models: ['standing_stone_a', 'standing_stone_b'],
    // Their signs are carved into the front.
    facing: ['standing_stone_a', 'standing_stone_b'],
    spacing: 4.6,
    chance: (forest) => (forest > -2.2 && forest < 1.8 ? 0.6 : 0),
    size: [0.85, 1.15],
    height: 2.4,
    solid: 0.8,
    lean: 0.12,
    radius: 1.2,
  },
  {
    models: ['twisted_a', 'twisted_b', 'twisted_c'],
    tree: true,
    // Its hollow looks like a screaming mouth.
    facing: ['twisted_b'],
    spacing: 4.4,
    chance: (forest) => (forest > 0.6 && forest < 6 ? 0.8 : 0),
    size: [0.75, 1.15],
    height: 7.4,
    solid: 0.42,
    lean: 0.06,
    sway: 0.0012,
    radius: 1.7,
  },
  {
    models: ['fir_a', 'fir_b', 'fir_c'],
    tree: true,
    spacing: 2.9,
    chance: (forest) => (forest > 2 ? Math.min(0.92, 0.35 + forest * 0.12) : 0),
    size: [0.6, 1],
    height: 9,
    solid: 0.72,
    lean: 0.05,
    sway: 0.0016,
    radius: 1.15,
  },
  {
    models: ['sapling_a'],
    spacing: 3.4,
    chance: (forest) => (forest > -0.6 && forest < 5 ? 0.35 : 0),
    size: [0.7, 1.3],
    height: 2,
    solid: 0.3,
    lean: 0.12,
    sway: 0.01,
    radius: 0.5,
  },
  {
    models: ['rock_a', 'rock_b', 'rock_c'],
    spacing: 3.1,
    chance: (forest) => (forest > -1.6 && forest < 5 ? 0.42 : 0),
    size: [0.6, 1.3],
    lean: 0.15,
    radius: 0.9,
  },
  {
    models: ['stump_a'],
    spacing: 4.4,
    chance: (forest) => (forest > -1.8 && forest < 1.8 ? 0.45 : 0),
    size: [0.8, 1.2],
    lean: 0.08,
    radius: 0.9,
  },
  {
    models: ['bramble_a'],
    spacing: 2.7,
    chance: (forest) => (forest > -0.8 && forest < 4 ? 0.45 : 0),
    size: [0.8, 1.4],
    radius: 0.6,
  },
  {
    models: ['mushrooms_a', 'mushrooms_b'],
    spacing: 2.6,
    chance: (forest) => (forest > -1.6 && forest < 3.5 ? 0.3 : 0),
    size: [0.75, 1.35],
    lean: 0.06,
    radius: 0.4,
  },
  {
    models: ['fern_a'],
    spacing: 1.5,
    chance: (forest) => (forest > -2 && forest < 9 ? 0.5 : 0),
    size: [0.75, 1.5],
    sway: 0.05,
    leafy: true,
    castShadow: false,
  },
  {
    models: ['grass_a'],
    spacing: 0.42,
    chance: (forest, path) => {
      if (path < 1.35 || forest > 4) return 0;
      return Math.min(1, (path - 1.35) * 1.4) * (forest > 0 ? 1 - forest / 4 : 1);
    },
    size: [0.65, 1.25],
    sway: 0.16,
    leafy: true,
    castShadow: false,
  },
];

export interface TakenSpace {
  readonly x: number;
  readonly z: number;
  readonly radius: number;
}

const AREA = { left: -46, right: 46, back: -36, front: 19 } as const;
/** Space kept free around the Witchlight for its altar. */
const ALTAR_RADIUS = 4;

/** True when something this tall would cover open ground behind it, seen from the camera. */
function hidesOpenGround(terrain: Terrain, x: number, z: number, height: number): boolean {
  const reach = height / Math.tan(CAMERA_TILT);
  for (let step = 1; step <= 5; step += 1) {
    if (terrain.forestDistance(x, z - (reach * step) / 5) < -0.8) return true;
  }
  return false;
}

/** Finds spots for one layer. Fills `taken` with the space its models need. */
export function scatter(
  map: GameMap,
  terrain: Terrain,
  layer: Layer,
  random: Random,
  taken: TakenSpace[],
): Placement[] {
  const placements: Placement[] = [];
  const { spacing, height = 0, solid = 1, lean = 0, radius = 0 } = layer;
  for (let gridZ = AREA.back; gridZ < AREA.front; gridZ += spacing) {
    for (let gridX = AREA.left; gridX < AREA.right; gridX += spacing) {
      const x = gridX + random.next() * spacing;
      const z = gridZ + random.next() * spacing;
      const size = layer.size[0] + random.next() * (layer.size[1] - layer.size[0]);
      const roll = random.next();
      const placement: Placement = {
        x,
        z,
        size,
        turn: random.next() * Math.PI * 2,
        tone: 0.82 + random.next() * 0.36,
        lean: (random.next() - 0.5) * 2 * lean,
      };
      if (roll > layer.chance(terrain.forestDistance(x, z), terrain.pathDistance(x, z))) continue;
      if (Math.hypot(x - map.witchlight.x, z - map.witchlight.z) < ALTAR_RADIUS) continue;
      if (height > 0 && hidesOpenGround(terrain, x, z, height * size * solid)) continue;
      if (radius > 0) {
        const own = radius * size;
        if (taken.some((other) => Math.hypot(other.x - x, other.z - z) < other.radius + own)) continue;
        taken.push({ x, z, radius: own });
      }
      placements.push(placement);
    }
  }
  return placements;
}
