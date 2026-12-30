export interface EnemyData {
  readonly health: number;
  /** Units per second along the path. */
  readonly speed: number;
  /** How much of the Witchlight goes out when it gets there. */
  readonly harm: number;
  /** Motes of light it leaves behind when it falls. */
  readonly motes: number;
}

/** Fallen animals that the dark sends back, hollow. */
export const enemies = {
  /** A stag in a cloak of shadow. Slow and tough. */
  hollow: { health: 60, speed: 1.7, harm: 1, motes: 5 },
  /** A wolf that is little more than a skull and claws. Fast and frail. */
  hound: { health: 34, speed: 3.1, harm: 1, motes: 4 },
} as const satisfies Record<string, EnemyData>;

export type EnemyKind = keyof typeof enemies;
