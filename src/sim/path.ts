import type { GroundPoint } from './maps/glade';

/** A spot on the path and the direction it leads in there. */
export interface PathSpot extends GroundPoint {
  readonly dirX: number;
  readonly dirZ: number;
}

export interface Path {
  readonly points: readonly GroundPoint[];
  readonly length: number;
  /** The spot this far along the path. */
  at(distance: number): PathSpot;
  /** Distance from a spot on the ground to the middle of the path. */
  distanceTo(x: number, z: number): number;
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

export function createPath(corners: readonly GroundPoint[]): Path {
  const points = smoothPath(corners);
  const pieces: { from: GroundPoint; dirX: number; dirZ: number; start: number; length: number }[] = [];
  let length = 0;
  points.forEach((to, index) => {
    const from = points[index - 1];
    if (!from) return;
    const piece = Math.sqrt((to.x - from.x) ** 2 + (to.z - from.z) ** 2);
    if (piece === 0) return;
    pieces.push({ from, dirX: (to.x - from.x) / piece, dirZ: (to.z - from.z) / piece, start: length, length: piece });
    length += piece;
  });

  return {
    points,
    length,
    at(distance) {
      const wanted = Math.min(length, Math.max(0, distance));
      const piece = pieces.findLast(({ start }) => start <= wanted);
      if (!piece) throw new Error('A path needs at least two different corners');
      const { from, dirX, dirZ, start } = piece;
      return { x: from.x + dirX * (wanted - start), z: from.z + dirZ * (wanted - start), dirX, dirZ };
    },
    distanceTo(x, z) {
      let best = Infinity;
      for (const { from, dirX, dirZ, length: piece } of pieces) {
        const along = Math.min(piece, Math.max(0, (x - from.x) * dirX + (z - from.z) * dirZ));
        best = Math.min(best, (x - from.x - dirX * along) ** 2 + (z - from.z - dirZ * along) ** 2);
      }
      return Math.sqrt(best);
    },
  };
}
