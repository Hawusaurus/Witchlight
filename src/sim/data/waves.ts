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
  { strength: 1, bonus: 50, groups: [{ enemy: 'hollow', count: 7, gap: 2.4, delay: 0 }] },
  { strength: 1.4, bonus: 60, groups: [{ enemy: 'hollow', count: 11, gap: 1.8, delay: 0 }] },
  { strength: 1.9, bonus: 70, groups: [{ enemy: 'hound', count: 14, gap: 1.2, delay: 0 }] },
  {
    strength: 2.8,
    bonus: 80,
    groups: [
      { enemy: 'hollow', count: 12, gap: 1.6, delay: 0 },
      { enemy: 'hound', count: 10, gap: 1.1, delay: 12 },
    ],
  },
  { strength: 4.6, bonus: 90, groups: [{ enemy: 'hollow', count: 20, gap: 1.1, delay: 0 }] },
  { strength: 7, bonus: 100, groups: [{ enemy: 'hound', count: 26, gap: 0.7, delay: 0 }] },
  {
    strength: 10.5,
    bonus: 120,
    groups: [
      { enemy: 'hollow', count: 18, gap: 1.2, delay: 0 },
      { enemy: 'hound', count: 18, gap: 0.8, delay: 12 },
    ],
  },
  {
    strength: 16,
    bonus: 0,
    groups: [
      { enemy: 'hollow', count: 28, gap: 0.9, delay: 0 },
      { enemy: 'hound', count: 24, gap: 0.7, delay: 14 },
    ],
  },
];
