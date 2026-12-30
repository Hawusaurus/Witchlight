import { type PerspectiveCamera, Vector3 } from 'three/webgpu';
import type { GroundPoint } from '../sim';
import type { Terrain } from './terrain';

/** Finds the spot on the ground under a point of the picture. x and y run from -1 to 1. */
export function pickGround(camera: PerspectiveCamera, terrain: Terrain, x: number, y: number): GroundPoint | undefined {
  const eye = camera.getWorldPosition(new Vector3());
  const direction = new Vector3(x, y, 0.5).unproject(camera).sub(eye).normalize();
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
