export interface TowerData {
  /** Price in motes of light. */
  readonly cost: number;
  /** Space it takes up on the ground. */
  readonly radius: number;
  readonly range: number;
  readonly damage: number;
  /** Seconds between two shots. */
  readonly reload: number;
  /** Units per second. */
  readonly shotSpeed: number;
}

export const towers = {
  /** Throws burning light from the Witchlight. */
  lantern: { cost: 60, radius: 0.9, range: 6.5, damage: 14, reload: 0.8, shotSpeed: 13 },
} as const satisfies Record<string, TowerData>;

export type TowerKind = keyof typeof towers;
