export interface EnemyData {
  readonly health: number;
  /** Tiles per second along the path. */
  readonly speed: number;
  /** How much of the Witchlight goes out when it gets there. */
  readonly harm: number;
  /** Motes of light it leaves behind when it falls. */
  readonly motes: number;
}

/** Lost forest spirits that the dark sends to the glade. */
export const enemies = {
  /** A small deer under a big skull mask. Slow and tough. */
  hollow: { health: 60, speed: 2.4, harm: 1, motes: 8 },
  /** A ghost puppy with a bone mask. Fast and frail. */
  hound: { health: 34, speed: 4.2, harm: 1, motes: 6 },
} as const satisfies Record<string, EnemyData>;

export type EnemyKind = keyof typeof enemies;
