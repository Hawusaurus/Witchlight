import type { GroundPoint } from './maps/glade';

export function distanceBetween(a: GroundPoint, b: GroundPoint): number {
  return Math.sqrt((a.x - b.x) ** 2 + (a.z - b.z) ** 2);
}
