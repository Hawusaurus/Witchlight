/** What a tower is made of. Every element has its own way of fighting. */
export type Element = 'sun' | 'nature' | 'moon';

/** Fire that keeps hurting an enemy after the hit. */
export interface BurnData {
  /** Damage per second. */
  readonly damage: number;
  readonly seconds: number;
}

/** Sent at one enemy after another. */
export interface ShotData {
  readonly damage: number;
  /** Seconds until the next shot. */
  readonly reload: number;
  /** Tiles per second. A beam is there at once. */
  readonly speed: number;
  readonly burn?: BurnData;
  /** Everything this close to the hit is hurt as well. */
  readonly splash?: number;
  /** Extra share of damage for every wave of the night that is over. */
  readonly rise?: number;
}

/** Thorns that shoot out of the ground under every enemy in range. */
export interface ThornData {
  readonly damage: number;
  /** Seconds between two strikes. */
  readonly reload: number;
  /** Share of their speed that enemies keep while they are in range. */
  readonly pace: number;
  readonly burn?: BurnData;
}

/** Pollen that puts the enemies closest to the Witchlight to sleep. */
export interface PollenData {
  readonly reload: number;
  /** How many fall asleep at once. */
  readonly count: number;
  readonly seconds: number;
  /** Extra seconds for every wave of the night that is over. */
  readonly rise: number;
}

export interface TowerData {
  /** One element for a tower that players place, two for a merged one. */
  readonly parts: readonly Element[];
  /** Price in motes of light, for placing the tower or for merging its parts. */
  readonly cost: number;
  /** In tiles. */
  readonly range: number;
  /** Taken in turns. */
  readonly shots?: readonly ShotData[];
  readonly thorns?: ThornData;
  readonly pollen?: PollenData;
}

const data = {
  /** Sets enemies on fire. */
  lantern: {
    parts: ['sun'],
    cost: 60,
    range: 4.4,
    shots: [{ damage: 8, reload: 0.9, speed: 11, burn: { damage: 5, seconds: 2 } }],
  },
  /** Slows and scratches everything that comes close. */
  thorn: { parts: ['nature'], cost: 50, range: 2.7, thorns: { damage: 6, reload: 1.3, pace: 0.65 } },
  /** Gets stronger with every wave of the night. */
  crescent: { parts: ['moon'], cost: 70, range: 5.5, shots: [{ damage: 11, reload: 1.1, speed: 9, rise: 0.18 }] },

  /** Comets that burst into sparks. */
  'midsummer-lamp': {
    parts: ['sun', 'sun'],
    cost: 40,
    range: 5,
    shots: [{ damage: 31, reload: 0.9, speed: 11, burn: { damage: 18, seconds: 2.5 }, splash: 1.5 }],
  },
  /** Vines that hardly let anything through. */
  'thorn-thicket': {
    parts: ['nature', 'nature'],
    cost: 40,
    range: 3.4,
    thorns: { damage: 11, reload: 1.1, pace: 0.54 },
  },
  /** Sees the furthest, and ends the night as the strongest of all. */
  'half-moon': {
    parts: ['moon', 'moon'],
    cost: 50,
    range: 7,
    shots: [{ damage: 36, reload: 1, speed: 10, rise: 0.25 }],
  },
  /** Everything it scratches keeps burning. */
  'burning-bramble': {
    parts: ['sun', 'nature'],
    cost: 40,
    range: 3,
    thorns: { damage: 8, reload: 1.2, pace: 0.6, burn: { damage: 9, seconds: 2.5 } },
  },
  /** A burning beam by day and a strong one by night, in turns. */
  eclipse: {
    parts: ['sun', 'moon'],
    cost: 50,
    range: 5.5,
    shots: [
      { damage: 36, reload: 0.9, speed: Infinity, burn: { damage: 20, seconds: 2.5 } },
      { damage: 54, reload: 0.9, speed: Infinity, rise: 0.2 },
    ],
  },
  /** Its pollen puts enemies to sleep, longer with every wave. */
  nightbloom: {
    parts: ['nature', 'moon'],
    cost: 40,
    range: 3.4,
    thorns: { damage: 13, reload: 1.2, pace: 0.6 },
    pollen: { reload: 4.5, count: 4, seconds: 1.8, rise: 0.15 },
  },
} as const satisfies Record<string, TowerData>;

export type TowerKind = keyof typeof data;
export const towers: Readonly<Record<TowerKind, TowerData>> = data;
export const towerKinds = Object.keys(data) as readonly TowerKind[];

/** What two towers become when they merge. The order does not matter. */
export function findMerge(a: TowerKind, b: TowerKind): TowerKind | undefined {
  const mix = (parts: readonly Element[]): string => [...parts].sort().join();
  const wanted = mix([...towers[a].parts, ...towers[b].parts]);
  return towerKinds.find((kind) => mix(towers[kind].parts) === wanted);
}
