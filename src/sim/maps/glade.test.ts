import { describe, expect, it } from 'vitest';
import { distanceBetween } from '../geometry';
import { createPath } from '../path';
import { listSquares } from '../squares';
import { gladeMap } from './glade';

const { path: corners, pathWidth, plots, width, depth, witchlight } = gladeMap;
const path = createPath(corners);
const squares = listSquares(gladeMap);

describe('gladeMap', () => {
  it('leads from outside the map to the steps of the Witchlight', () => {
    expect(corners[0]?.x).toBeLessThan(0);
    expect(distanceBetween(corners.at(-1) ?? { x: 0, z: 0 }, witchlight)).toBeLessThan(2);
    for (const { x, z } of corners.slice(1)) {
      expect(x).toBeGreaterThan(pathWidth / 2);
      expect(x).toBeLessThan(width - pathWidth / 2);
      expect(z).toBeGreaterThan(pathWidth / 2);
      expect(z).toBeLessThan(depth - pathWidth / 2);
    }
  });

  it('turns at right angles only', () => {
    corners.slice(1).forEach(({ x, z }, index) => {
      const before = corners[index];
      expect(x === before?.x || z === before?.z).toBe(true);
    });
  });

  it('keeps every building square off the path and away from the Witchlight', () => {
    for (const { x, z, id } of squares) {
      expect(path.distanceTo(x, z), `square ${id}`).toBeGreaterThanOrEqual(pathWidth / 2 + 0.5);
      expect(distanceBetween({ x, z }, witchlight), `square ${id}`).toBeGreaterThan(2);
    }
  });

  it('keeps the plots apart', () => {
    plots.forEach((a, index) => {
      for (const b of plots.slice(index + 1)) {
        expect(Math.max(Math.abs(a.x - b.x), Math.abs(a.z - b.z))).toBeGreaterThan(2);
      }
    });
  });
});
