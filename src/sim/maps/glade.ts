/** A spot on the ground. x runs to the right, z towards the player. */
export interface GroundPoint {
  readonly x: number;
  readonly z: number;
}

export interface GameMap {
  /** Size of the playable area, centred on the origin. */
  readonly width: number;
  readonly depth: number;
  /** What the players defend. The path ends here. */
  readonly witchlight: GroundPoint;
  /** Radius around the Witchlight that is always free of forest. */
  readonly gladeRadius: number;
  /** Space around the Witchlight that its altar takes up. */
  readonly altarRadius: number;
  /** How far from the middle of the path towers can stand. */
  readonly buildReach: number;
  /** Corners of the enemy path, from the forest edge to the Witchlight. */
  readonly path: readonly GroundPoint[];
  readonly pathWidth: number;
}

export const gladeMap: GameMap = {
  width: 48,
  depth: 28,
  witchlight: { x: 11, z: 1.5 },
  gladeRadius: 8.5,
  altarRadius: 3.1,
  buildReach: 4,
  path: [
    { x: -27, z: -8.5 },
    { x: -19, z: -8 },
    { x: -13.5, z: -3.5 },
    { x: -15, z: 3.5 },
    { x: -9, z: 7.5 },
    { x: -2.5, z: 4.5 },
    { x: -2, z: -3 },
    { x: 3, z: -8 },
    { x: 11, z: -8.5 },
    { x: 14.5, z: -4.5 },
    { x: 11, z: 1.5 },
  ],
  pathWidth: 2.4,
};
