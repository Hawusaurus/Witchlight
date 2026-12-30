import { Vector3 } from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import { gladeMap } from '../sim';
import { createCamera, frameMap } from './camera';
import { pickGround, pickTower } from './picking';
import { createTerrain } from './terrain';

describe('pickGround', () => {
  const terrain = createTerrain(gladeMap);

  it.each([16 / 9, 21 / 9, 4 / 3])('finds the spot that is drawn under the mouse (window shape %f)', (aspect) => {
    const camera = createCamera();
    frameMap(camera, gladeMap, aspect);
    camera.updateMatrixWorld();
    for (const [x, z] of [[-20, -8], [0, 0], [11, 1.5], [18, 10]] as const) {
      const shown = new Vector3(x, terrain.height(x, z), z).project(camera);
      const picked = pickGround(camera, terrain, shown.x, shown.y);
      expect(picked?.x).toBeCloseTo(x, 1);
      expect(picked?.z).toBeCloseTo(z, 1);
    }
  });

  it('finds nothing in the sky', () => {
    const camera = createCamera();
    camera.updateMatrixWorld();
    expect(pickGround(camera, terrain, 0, 0.9)).toBeUndefined();
  });
});

describe('pickTower', () => {
  const terrain = createTerrain(gladeMap);
  const camera = createCamera();
  frameMap(camera, gladeMap, 16 / 9);
  camera.updateMatrixWorld();
  const [front, behind] = [{ x: 0, z: 2 }, { x: 0, z: 0 }];
  const pickAt = (x: number, height: number, z: number) => {
    const shown = new Vector3(x, terrain.height(x, z) + height, z).project(camera);
    return pickTower(camera, terrain, [front, behind], shown.x, shown.y);
  };

  it('finds a tower by its foot and by its top', () => {
    expect(pickAt(0, 0, 2)).toBe(front);
    expect(pickAt(0, 2.2, 0)).toBe(behind);
  });

  it('finds nothing next to a tower', () => {
    expect(pickAt(2, 0, 2)).toBeUndefined();
  });
});
