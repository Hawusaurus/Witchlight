import { describe, expect, it } from 'vitest';
import { createPath, gladeMap } from '../sim';
import { createGround } from './ground';
import { colorCode } from './palette';
import { TILE } from './places';
import { createScenery } from './scenery';
import { readSprites } from './test-sprites';

describe('createGround', () => {
  it('has earth under the whole way of the enemies', () => {
    const { pixels, width, left, top } = createGround(gladeMap, readSprites(), createScenery(gladeMap));
    const path = createPath(gladeMap.path);
    const earth = colorCode('dirt', 0);
    for (let along = 1.5; along < path.length; along += 0.25) {
      const { x, z } = path.at(along);
      const code = pixels[(Math.round(z * TILE) - top) * width + Math.round(x * TILE) - left] ?? 0;
      expect(code >= earth && code < earth + 8, `at ${x}, ${z}`).toBe(true);
    }
  });
});
