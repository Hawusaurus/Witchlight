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

/** All waves from dusk to dawn. */
export type Night = readonly Wave[];

const firstNight: Night = [
  { strength: 1, bonus: 50, groups: [{ enemy: 'hollow', count: 7, gap: 2.4, delay: 0 }] },
  { strength: 1.4, bonus: 60, groups: [{ enemy: 'hollow', count: 11, gap: 1.8, delay: 0 }] },
  { strength: 1.9, bonus: 70, groups: [{ enemy: 'hound', count: 14, gap: 1.2, delay: 0 }] },
  {
    strength: 2.9,
    bonus: 80,
    groups: [
      { enemy: 'hollow', count: 12, gap: 1.6, delay: 0 },
      { enemy: 'hound', count: 10, gap: 1.1, delay: 12 },
    ],
  },
  { strength: 5, bonus: 90, groups: [{ enemy: 'hollow', count: 20, gap: 1.1, delay: 0 }] },
  { strength: 10, bonus: 100, groups: [{ enemy: 'hound', count: 26, gap: 0.7, delay: 0 }] },
  {
    strength: 20,
    bonus: 120,
    groups: [
      { enemy: 'hollow', count: 18, gap: 1.2, delay: 0 },
      { enemy: 'hound', count: 18, gap: 0.8, delay: 12 },
    ],
  },
  {
    strength: 42,
    bonus: 0,
    groups: [
      { enemy: 'hollow', count: 28, gap: 0.9, delay: 0 },
      { enemy: 'hound', count: 24, gap: 0.7, delay: 14 },
    ],
  },
];

/** Many hounds, close behind each other. */
const hounds: Night = [
  { strength: 1.2, bonus: 50, groups: [{ enemy: 'hound', count: 8, gap: 1.8, delay: 0 }] },
  { strength: 1.7, bonus: 60, groups: [{ enemy: 'hound', count: 13, gap: 1.2, delay: 0 }] },
  { strength: 2.3, bonus: 70, groups: [{ enemy: 'hollow', count: 13, gap: 1.5, delay: 0 }] },
  { strength: 4, bonus: 80, groups: [{ enemy: 'hound', count: 24, gap: 0.8, delay: 0 }] },
  {
    strength: 7.5,
    bonus: 90,
    groups: [
      { enemy: 'hound', count: 14, gap: 0.8, delay: 0 },
      { enemy: 'hollow', count: 10, gap: 1.4, delay: 5 },
    ],
  },
  { strength: 15, bonus: 100, groups: [{ enemy: 'hound', count: 32, gap: 0.6, delay: 0 }] },
  {
    strength: 30,
    bonus: 120,
    groups: [
      { enemy: 'hollow', count: 14, gap: 1.2, delay: 0 },
      { enemy: 'hound', count: 26, gap: 0.6, delay: 8 },
    ],
  },
  { strength: 65, bonus: 0, groups: [{ enemy: 'hound', count: 54, gap: 0.45, delay: 0 }] },
];

/** Long rows of slow and tough enemies. */
const march: Night = [
  { strength: 1.4, bonus: 50, groups: [{ enemy: 'hollow', count: 8, gap: 2, delay: 0 }] },
  { strength: 2, bonus: 60, groups: [{ enemy: 'hollow', count: 13, gap: 1.5, delay: 0 }] },
  { strength: 2.9, bonus: 70, groups: [{ enemy: 'hollow', count: 16, gap: 1.2, delay: 0 }] },
  { strength: 5.1, bonus: 80, groups: [{ enemy: 'hollow', count: 20, gap: 1, delay: 0 }] },
  { strength: 10, bonus: 90, groups: [{ enemy: 'hound', count: 28, gap: 0.7, delay: 0 }] },
  { strength: 22, bonus: 100, groups: [{ enemy: 'hollow', count: 26, gap: 0.8, delay: 0 }] },
  { strength: 41, bonus: 110, groups: [{ enemy: 'hollow', count: 30, gap: 0.8, delay: 0 }] },
  {
    strength: 70,
    bonus: 120,
    groups: [
      { enemy: 'hollow', count: 26, gap: 0.9, delay: 0 },
      { enemy: 'hound', count: 10, gap: 0.8, delay: 16 },
    ],
  },
  { strength: 125, bonus: 0, groups: [{ enemy: 'hollow', count: 44, gap: 0.7, delay: 0 }] },
];

/** Everybody comes at once. */
const hunt: Night = [
  {
    strength: 1.2,
    bonus: 50,
    groups: [
      { enemy: 'hollow', count: 5, gap: 1.6, delay: 0 },
      { enemy: 'hound', count: 5, gap: 1.2, delay: 5 },
    ],
  },
  {
    strength: 1.8,
    bonus: 60,
    groups: [
      { enemy: 'hollow', count: 8, gap: 1.4, delay: 0 },
      { enemy: 'hound', count: 8, gap: 1, delay: 5 },
    ],
  },
  { strength: 2.7, bonus: 70, groups: [{ enemy: 'hound', count: 22, gap: 0.6, delay: 0 }] },
  {
    strength: 5,
    bonus: 80,
    groups: [
      { enemy: 'hollow', count: 14, gap: 1, delay: 0 },
      { enemy: 'hound', count: 14, gap: 0.7, delay: 7 },
    ],
  },
  { strength: 12, bonus: 90, groups: [{ enemy: 'hollow', count: 28, gap: 0.6, delay: 0 }] },
  { strength: 26, bonus: 100, groups: [{ enemy: 'hound', count: 38, gap: 0.45, delay: 0 }] },
  {
    strength: 50,
    bonus: 110,
    groups: [
      { enemy: 'hollow', count: 20, gap: 0.8, delay: 0 },
      { enemy: 'hound', count: 22, gap: 0.5, delay: 8 },
    ],
  },
  { strength: 88, bonus: 120, groups: [{ enemy: 'hollow', count: 38, gap: 0.55, delay: 0 }] },
  {
    strength: 150,
    bonus: 0,
    groups: [
      { enemy: 'hollow', count: 28, gap: 0.7, delay: 0 },
      { enemy: 'hound', count: 28, gap: 0.5, delay: 10 },
    ],
  },
];

/** Ten waves until dawn. */
const longest: Night = [
  { strength: 1.5, bonus: 50, groups: [{ enemy: 'hollow', count: 9, gap: 1.6, delay: 0 }] },
  { strength: 2.3, bonus: 60, groups: [{ enemy: 'hound', count: 16, gap: 0.9, delay: 0 }] },
  { strength: 3.4, bonus: 70, groups: [{ enemy: 'hollow', count: 18, gap: 1, delay: 0 }] },
  {
    strength: 6,
    bonus: 80,
    groups: [
      { enemy: 'hollow', count: 14, gap: 1, delay: 0 },
      { enemy: 'hound', count: 16, gap: 0.6, delay: 7 },
    ],
  },
  { strength: 13.5, bonus: 90, groups: [{ enemy: 'hound', count: 34, gap: 0.5, delay: 0 }] },
  { strength: 30, bonus: 100, groups: [{ enemy: 'hollow', count: 32, gap: 0.6, delay: 0 }] },
  {
    strength: 53,
    bonus: 110,
    groups: [
      { enemy: 'hollow', count: 22, gap: 0.8, delay: 0 },
      { enemy: 'hound', count: 22, gap: 0.5, delay: 8 },
    ],
  },
  { strength: 88, bonus: 120, groups: [{ enemy: 'hound', count: 48, gap: 0.4, delay: 0 }] },
  { strength: 140, bonus: 130, groups: [{ enemy: 'hollow', count: 44, gap: 0.5, delay: 0 }] },
  {
    strength: 225,
    bonus: 0,
    groups: [
      { enemy: 'hollow', count: 30, gap: 0.7, delay: 0 },
      { enemy: 'hound', count: 30, gap: 0.5, delay: 8 },
    ],
  },
];

/** The nights in the glade, each harder than the one before. */
export const gladeNights: readonly Night[] = [firstNight, hounds, march, hunt, longest];
