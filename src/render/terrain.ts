import { createPath, type GameMap } from '../sim';

/** How far the open ground reaches to each side of the path. */
const CLEARING_REACH = 5;

/** Answers questions about the ground of a map: distances and height. */
export interface Terrain {
  /** Distance to the middle of the enemy path. */
  pathDistance(x: number, z: number): number;
  /** Distance to the edge of the open ground: negative in the open, positive in the forest. */
  forestDistance(x: number, z: number): number;
  height(x: number, z: number): number;
}

function smoothstep(from: number, to: number, value: number): number {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
}

/** Soft rolling waves, enough to break up straight lines. */
function waves(x: number, z: number): number {
  return (
    Math.sin(x * 0.31 + z * 0.17) * 0.5 +
    Math.sin(x * -0.13 + z * 0.37 + 1.7) * 0.35 +
    Math.sin(x * 0.71 - z * 0.53 + 4.1) * 0.15
  );
}

export function createTerrain(map: GameMap): Terrain {
  const { distanceTo: pathDistance } = createPath(map.path);

  const lightDistance = (x: number, z: number): number =>
    Math.hypot(x - map.witchlight.x, z - map.witchlight.z);

  function forestDistance(x: number, z: number): number {
    const open = Math.min(pathDistance(x, z) - CLEARING_REACH, lightDistance(x, z) - map.gladeRadius);
    return open + waves(x * 1.9, z * 1.9) * 0.9;
  }

  return {
    pathDistance,
    forestDistance,
    height(x, z) {
      const flat = smoothstep(3.5, 8, lightDistance(x, z));
      const rolling = waves(x, z) * 0.28 * flat;
      const dip = (1 - smoothstep(map.pathWidth * 0.35, map.pathWidth * 0.8, pathDistance(x, z))) * 0.16 * flat;
      const rise = smoothstep(0, 14, forestDistance(x, z)) * 1.8;
      return rolling - dip + rise;
    },
  };
}
