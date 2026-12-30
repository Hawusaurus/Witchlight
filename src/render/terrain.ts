import type { GameMap, GroundPoint } from '../sim';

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

/** Rounds the corners of a path (Catmull-Rom). */
export function smoothPath(corners: readonly GroundPoint[], steps = 10): GroundPoint[] {
  const at = (index: number): GroundPoint => {
    const point = corners[Math.min(corners.length - 1, Math.max(0, index))];
    if (!point) throw new Error('A path needs at least one corner');
    return point;
  };
  const curve = (a: number, b: number, c: number, d: number, t: number): number =>
    0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (3 * b - a - 3 * c + d) * t ** 3);
  const points: GroundPoint[] = [];
  for (let i = 0; i < corners.length - 1; i += 1) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let s = 0; s < steps; s += 1) {
      const t = s / steps;
      points.push({ x: curve(a.x, b.x, c.x, d.x, t), z: curve(a.z, b.z, c.z, d.z, t) });
    }
  }
  points.push(at(corners.length - 1));
  return points;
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
  const path = smoothPath(map.path);

  function pathDistance(x: number, z: number): number {
    let best = Infinity;
    for (let i = 1; i < path.length; i += 1) {
      const a = path[i - 1];
      const b = path[i];
      if (!a || !b) continue;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const length = dx * dx + dz * dz;
      const t = length === 0 ? 0 : Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / length));
      best = Math.min(best, (x - a.x - dx * t) ** 2 + (z - a.z - dz * t) ** 2);
    }
    return Math.sqrt(best);
  }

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
