import type { EnemyKind } from './enemies';

export interface WaveGroup {
  readonly enemy: EnemyKind;
  readonly count: number;
  /** Seconds between two of them. */
  readonly gap: number;
  /** Seconds from the start of the wave to the first one. */
  readonly delay: number;
}

export interface Wave {
  readonly groups: readonly WaveGroup[];
  /** Multiplies the health of every enemy in the wave. */
  readonly strength: number;
  /** Motes for getting through the wave. */
  readonly bonus: number;
}

/** The night in the glade. */
export const gladeWaves: readonly Wave[] = [
  { strength: 1, bonus: 25, groups: [{ enemy: 'hollow', count: 6, gap: 2.6, delay: 0 }] },
  { strength: 1.2, bonus: 30, groups: [{ enemy: 'hollow', count: 10, gap: 2, delay: 0 }] },
  { strength: 1.35, bonus: 30, groups: [{ enemy: 'hound', count: 10, gap: 1.3, delay: 0 }] },
  {
    strength: 1.7,
    bonus: 35,
    groups: [
      { enemy: 'hollow', count: 10, gap: 1.8, delay: 0 },
      { enemy: 'hound', count: 8, gap: 1.2, delay: 10 },
    ],
  },
  { strength: 2.1, bonus: 40, groups: [{ enemy: 'hollow', count: 18, gap: 1.2, delay: 0 }] },
  { strength: 2.4, bonus: 45, groups: [{ enemy: 'hound', count: 22, gap: 0.7, delay: 0 }] },
  {
    strength: 2.9,
    bonus: 50,
    groups: [
      { enemy: 'hollow', count: 16, gap: 1.3, delay: 0 },
      { enemy: 'hound', count: 16, gap: 0.9, delay: 8 },
    ],
  },
  {
    strength: 3.6,
    bonus: 0,
    groups: [
      { enemy: 'hollow', count: 26, gap: 1, delay: 0 },
      { enemy: 'hound', count: 20, gap: 0.8, delay: 12 },
    ],
  },
];
