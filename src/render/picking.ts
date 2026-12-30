import { type PerspectiveCamera, Ray, Vector3 } from 'three/webgpu';
import type { GroundPoint } from '../sim';
import type { Terrain } from './terrain';

/** How close to the middle line of a tower the mouse has to be, and how tall that line is. */
const TOWER_REACH = 0.95;
const TOWER_HEIGHT = 2.4;

/** The line of sight through a point of the picture. x and y run from -1 to 1. */
function lookThrough(camera: PerspectiveCamera, x: number, y: number): Ray {
  const eye = camera.getWorldPosition(new Vector3());
  return new Ray(eye, new Vector3(x, y, 0.5).unproject(camera).sub(eye).normalize());
}

/** Finds the tower under a point of the picture. */
export function pickTower<T extends GroundPoint>(
  camera: PerspectiveCamera,
  terrain: Terrain,
  towers: readonly T[],
  x: number,
  y: number,
): T | undefined {
  const sight = lookThrough(camera, x, y);
  let closest = TOWER_REACH ** 2;
  let found: T | undefined;
  for (const tower of towers) {
    const foot = new Vector3(tower.x, terrain.height(tower.x, tower.z), tower.z);
    const top = foot.clone().setY(foot.y + TOWER_HEIGHT);
    const away = sight.distanceSqToSegment(foot, top);
    if (away >= closest) continue;
    closest = away;
    found = tower;
  }
  return found;
}

/** Finds the spot on the ground under a point of the picture. x and y run from -1 to 1. */
export function pickGround(camera: PerspectiveCamera, terrain: Terrain, x: number, y: number): GroundPoint | undefined {
  const { origin: eye, direction } = lookThrough(camera, x, y);
  if (direction.y >= 0) return undefined;
  let height = 0;
  let spot = { x: 0, z: 0 };
  // The ground is gentle, so a few corrections land on it.
  for (let i = 0; i < 5; i += 1) {
    const reach = (height - eye.y) / direction.y;
    spot = { x: eye.x + direction.x * reach, z: eye.z + direction.z * reach };
    height = terrain.height(spot.x, spot.z);
  }
  return spot;
}
