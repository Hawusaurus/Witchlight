import { describe, expect, it } from 'vitest';
import { gladeMap } from './maps/glade';
import { areNeighbours, listSquares } from './squares';

const squares = listSquares(gladeMap);
const square = (id: number) => {
  const found = squares[id];
  if (!found) throw new Error(`There is no square ${id}`);
  return found;
};

describe('building squares', () => {
  it('come in plots of two by two', () => {
    expect(squares).toHaveLength(gladeMap.plots.length * 4);
    const [first] = gladeMap.plots;
    expect(square(0)).toMatchObject({ id: 0, plot: 0, x: (first?.x ?? 0) + 0.5, z: (first?.z ?? 0) + 0.5 });
    expect(square(3)).toMatchObject({ id: 3, plot: 0, x: (first?.x ?? 0) + 1.5, z: (first?.z ?? 0) + 1.5 });
  });

  it('are neighbours when they share an edge inside a plot', () => {
    expect(areNeighbours(square(0), square(1))).toBe(true);
    expect(areNeighbours(square(0), square(2))).toBe(true);
    expect(areNeighbours(square(0), square(3))).toBe(false);
    expect(areNeighbours(square(1), square(4))).toBe(false);
    expect(areNeighbours(square(1), square(1))).toBe(false);
  });
});
