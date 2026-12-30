/** A spot on the ground in tiles. x runs to the right, z towards the player. */
export interface GroundPoint {
  readonly x: number;
  readonly z: number;
}

export interface GameMap {
  /** Size in tiles. The top left corner of the map is 0, 0. */
  readonly width: number;
  readonly depth: number;
  /** What the players defend. */
  readonly witchlight: GroundPoint;
  /** Corners of the enemy path, from outside of the map to the steps of the Witchlight. */
  readonly path: readonly GroundPoint[];
  readonly pathWidth: number;
  /** Top left corners of the plots. Every plot has four building squares, two by two. */
  readonly plots: readonly GroundPoint[];
}

export const gladeMap: GameMap = {
  width: 40,
  depth: 22.5,
  witchlight: { x: 26.5, z: 14 },
  path: [
    // Wide windows show some forest beside the map, so the path starts further out.
    { x: -8, z: 4 },
    { x: 12, z: 4 },
    { x: 12, z: 9 },
    { x: 4, z: 9 },
    { x: 4, z: 14 },
    { x: 9, z: 14 },
    { x: 9, z: 19 },
    { x: 14, z: 19 },
    { x: 14, z: 13 },
    { x: 18, z: 13 },
    { x: 18, z: 4 },
    { x: 36, z: 4 },
    { x: 36, z: 19 },
    { x: 23, z: 19 },
    { x: 23, z: 9 },
    { x: 31, z: 9 },
    { x: 31, z: 14 },
    { x: 28.3, z: 14 },
  ],
  pathWidth: 2,
  plots: [
    { x: 2, z: 5.5 },
    { x: 5, z: 5.5 },
    { x: 8, z: 5.5 },
    { x: 5.5, z: 10.5 },
    { x: 8.5, z: 10.5 },
    { x: 14, z: 9.6 },
    { x: 10.5, z: 15 },
    { x: 19.5, z: 5.5 },
    { x: 19.5, z: 10 },
    { x: 23, z: 5.5 },
    { x: 26.5, z: 5.5 },
    { x: 30, z: 5.5 },
    { x: 32.5, z: 9 },
    { x: 32.5, z: 12.5 },
    { x: 24.3, z: 10.4 },
    { x: 31, z: 15.6 },
  ],
};
