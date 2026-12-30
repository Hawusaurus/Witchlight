/** Throws something at one enemy after another. */
export interface ShotData {
  readonly damage: number;
  /** Seconds between two shots. */
  readonly reload: number;
  /** Units per second. */
  readonly speed: number;
}

/** Thorns that shoot out of the ground under every enemy in range. */
export interface ThornData {
  readonly damage: number;
  /** Seconds between two strikes. */
  readonly reload: number;
  /** Share of their speed that enemies keep while they are in range. */
  readonly pace: number;
}

export interface TowerData {
  /** Price in motes of light. */
  readonly cost: number;
  /** Space it takes up on the ground. */
  readonly radius: number;
  readonly range: number;
  readonly shot?: ShotData;
  readonly thorns?: ThornData;
}

const data = {
  /** Throws burning light from the Witchlight. */
  lantern: { cost: 60, radius: 0.9, range: 6.5, shot: { damage: 14, reload: 0.8, speed: 13 } },
  /** Slows and scratches everything that comes close. */
  thorn: { cost: 50, radius: 0.9, range: 3.6, thorns: { damage: 4, reload: 1.2, pace: 0.65 } },
} as const satisfies Record<string, TowerData>;

export type TowerKind = keyof typeof data;
export const towers: Readonly<Record<TowerKind, TowerData>> = data;
