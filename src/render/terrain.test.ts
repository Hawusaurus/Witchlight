import { describe, expect, it } from 'vitest';
import { gladeMap } from '../sim';
import { createTerrain, smoothPath } from './terrain';

describe('createTerrain', () => {
  const terrain = createTerrain(gladeMap);

  it('keeps the whole path on open ground', () => {
    for (const { x, z } of smoothPath(gladeMap.path)) {
      expect(terrain.pathDistance(x, z)).toBeCloseTo(0, 5);
      expect(terrain.forestDistance(x, z)).toBeLessThan(0);
    }
  });

  it('is level where the altar stands', () => {
    const { x, z } = gladeMap.witchlight;
    for (let angle = 0; angle < 6; angle += 0.5) {
      expect(terrain.height(x + Math.cos(angle) * 2.5, z + Math.sin(angle) * 2.5)).toBeCloseTo(0, 5);
    }
  });

  it('has forest far away from the path', () => {
    expect(terrain.forestDistance(0, -30)).toBeGreaterThan(5);
  });
});
