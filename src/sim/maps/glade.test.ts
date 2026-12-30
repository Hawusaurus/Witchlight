import { describe, expect, it } from 'vitest';
import { gladeMap } from './glade';

describe('gladeMap', () => {
  const { path, width, depth, witchlight } = gladeMap;

  it('leads from outside the map to the Witchlight', () => {
    expect(Math.abs(path[0]?.x ?? 0)).toBeGreaterThan(width / 2);
    expect(path.at(-1)).toEqual(witchlight);
  });

  it('keeps every other corner inside the map', () => {
    for (const point of path.slice(1)) {
      expect(Math.abs(point.x)).toBeLessThan(width / 2);
      expect(Math.abs(point.z)).toBeLessThan(depth / 2);
    }
  });
});
