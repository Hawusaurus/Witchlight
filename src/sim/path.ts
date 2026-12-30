import { distanceBetween } from './geometry';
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
  /** The spot on the path that is closest to a spot on the ground. */
  nearest(x: number, z: number): PathSpot;
  /** Distance from a spot on the ground to the middle of the path. */
  distanceTo(x: number, z: number): number;
}

/** How far before and after a corner enemies start to turn, in tiles. */
const TURN = 0.8;

/** Replaces every corner with a small curve, so that enemies turn instead of jumping to the side. */
export function roundCorners(corners: readonly GroundPoint[], steps = 6): GroundPoint[] {
  return corners.flatMap((corner, index) => {
    const [before, after] = [corners[index - 1], corners[index + 1]];
    if (!before || !after) return [corner];
    const towards = (end: GroundPoint): GroundPoint => {
      const share = Math.min(0.5, TURN / distanceBetween(corner, end));
      return { x: corner.x + (end.x - corner.x) * share, z: corner.z + (end.z - corner.z) * share };
    };
    const [from, to] = [towards(before), towards(after)];
    return Array.from({ length: steps + 1 }, (_, step) => {
      const t = step / steps;
      const mix = (a: number, b: number, c: number): number => (1 - t) ** 2 * a + 2 * t * (1 - t) * b + t ** 2 * c;
      return { x: mix(from.x, corner.x, to.x), z: mix(from.z, corner.z, to.z) };
    });
  });
}

export function createPath(corners: readonly GroundPoint[]): Path {
  const points = roundCorners(corners);
  const pieces: { from: GroundPoint; dirX: number; dirZ: number; start: number; length: number }[] = [];
  let length = 0;
  points.forEach((to, index) => {
    const from = points[index - 1];
    if (!from) return;
    const piece = distanceBetween(from, to);
    if (piece === 0) return;
    pieces.push({ from, dirX: (to.x - from.x) / piece, dirZ: (to.z - from.z) / piece, start: length, length: piece });
    length += piece;
  });

  return {
    points,
    length,
    at(distance) {
      const wanted = Math.min(length, Math.max(0, distance));
      // Halves the pieces that are left until only the right one is. Enemies ask for this in every step.
      let [low, high] = [0, pieces.length - 1];
      while (low < high) {
        const middle = Math.ceil((low + high) / 2);
        if ((pieces[middle]?.start ?? 0) <= wanted) low = middle;
        else high = middle - 1;
      }
      const piece = pieces[low];
      if (!piece) throw new Error('A path needs at least two different corners');
      const { from, dirX, dirZ, start } = piece;
      return { x: from.x + dirX * (wanted - start), z: from.z + dirZ * (wanted - start), dirX, dirZ };
    },
    nearest(x, z) {
      let nearest: PathSpot = { x, z, dirX: 0, dirZ: 0 };
      let best = Infinity;
      for (const { from, dirX, dirZ, length: piece } of pieces) {
        const along = Math.min(piece, Math.max(0, (x - from.x) * dirX + (z - from.z) * dirZ));
        const spot = { x: from.x + dirX * along, z: from.z + dirZ * along, dirX, dirZ };
        const far = distanceBetween(spot, { x, z });
        if (far < best) [nearest, best] = [spot, far];
      }
      return nearest;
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
