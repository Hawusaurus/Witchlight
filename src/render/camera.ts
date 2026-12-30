import { PerspectiveCamera, Vector3 } from 'three/webgpu';
import type { GameMap } from '../sim';

/** Angle between the view and the ground. */
export const CAMERA_TILT = (50 * Math.PI) / 180;
const FIELD_OF_VIEW = 34;

export function createCamera(): PerspectiveCamera {
  return new PerspectiveCamera(FIELD_OF_VIEW, 16 / 9, 1, 160);
}

/** Moves the camera so that the whole map fits into a window of this shape. */
export function frameMap(camera: PerspectiveCamera, map: GameMap, aspect: number): void {
  const halfHeight = Math.tan((FIELD_OF_VIEW * Math.PI) / 360);
  const forWidth = map.width / 2 / (halfHeight * aspect);
  const forDepth = (map.depth / 2) * Math.sin(CAMERA_TILT) * 1.25 / halfHeight;
  const distance = Math.max(forWidth, forDepth);
  const target = new Vector3(0, 0, -0.5);
  camera.aspect = aspect;
  camera.position.set(0, Math.sin(CAMERA_TILT), Math.cos(CAMERA_TILT)).multiplyScalar(distance).add(target);
  camera.lookAt(target);
  camera.updateProjectionMatrix();
}
