import { describe, expect, it } from 'vitest';
import { gladeMap } from './maps/glade';
import { createPath } from './path';

describe('createPath', () => {
  const corner = createPath([
    { x: 0, z: 0 },
    { x: 10, z: 0 },
  ]);

  it('measures a straight path', () => {
    expect(corner.length).toBeCloseTo(10, 6);
    expect(corner.at(4)).toMatchObject({ dirX: 1, dirZ: 0 });
    expect(corner.at(4).x).toBeCloseTo(4, 6);
    expect(corner.distanceTo(5, 3)).toBeCloseTo(3, 6);
  });

  it('stays on the path beyond its ends', () => {
    expect(corner.at(-5).x).toBe(0);
    expect(corner.at(99).x).toBeCloseTo(10, 6);
    expect(corner.distanceTo(13, 4)).toBeCloseTo(5, 6);
  });

  it('moves evenly along the winding path of the glade', () => {
    const path = createPath(gladeMap.path);
    for (let distance = 0; distance + 0.1 < path.length; distance += 0.1) {
      const from = path.at(distance);
      const to = path.at(distance + 0.1);
      expect(Math.hypot(to.x - from.x, to.z - from.z)).toBeGreaterThan(0.085);
      expect(path.distanceTo(from.x, from.z)).toBeCloseTo(0, 5);
    }
    const end = path.at(path.length);
    expect(end.x).toBeCloseTo(gladeMap.path.at(-1)?.x ?? 0, 6);
    expect(end.z).toBeCloseTo(gladeMap.path.at(-1)?.z ?? 0, 6);
  });
});
