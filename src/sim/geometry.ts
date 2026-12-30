import type { GroundPoint } from './maps/glade';

export function distanceBetween(a: GroundPoint, b: GroundPoint): number {
  return Math.sqrt((a.x - b.x) ** 2 + (a.z - b.z) ** 2);
}

/** Distance from a spot to the straight line that ends at `a` and `b`. */
export function distanceToLine(spot: GroundPoint, a: GroundPoint, b: GroundPoint): number {
  const [alongX, alongZ] = [b.x - a.x, b.z - a.z];
  const length = alongX ** 2 + alongZ ** 2;
  const share = length === 0 ? 0 : ((spot.x - a.x) * alongX + (spot.z - a.z) * alongZ) / length;
  const nearest = Math.min(1, Math.max(0, share));
  return distanceBetween(spot, { x: a.x + alongX * nearest, z: a.z + alongZ * nearest });
}
