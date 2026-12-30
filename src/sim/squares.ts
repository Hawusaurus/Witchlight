import type { GameMap, GroundPoint } from './maps/glade';

/** One building square, a tile wide. x and z are its middle. */
export interface Square extends GroundPoint {
  readonly id: number;
  /** Which plot it belongs to. */
  readonly plot: number;
  readonly column: number;
  readonly row: number;
}

/** All building squares of a map. The ID of a square is its place in this list. */
export function listSquares({ plots }: GameMap): readonly Square[] {
  return plots.flatMap(({ x, z }, plot) =>
    [0, 1, 2, 3].map((cell) => {
      const [column, row] = [cell % 2, Math.floor(cell / 2)];
      return { id: plot * 4 + cell, plot, column, row, x: x + column + 0.5, z: z + row + 0.5 };
    }),
  );
}

/** Whether two squares of the same plot share an edge. */
export function areNeighbours(a: Square, b: Square): boolean {
  return a.plot === b.plot && Math.abs(a.column - b.column) + Math.abs(a.row - b.row) === 1;
}
