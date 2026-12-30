/** What a tower is made of. Every element has its own way of fighting. */
export type Element = 'sun' | 'nature' | 'moon';

/** Fire that keeps hurting an enemy after the hit. */
export interface BurnData {
  /** Damage per second. */
  readonly damage: number;
  readonly seconds: number;
}

/** A shot that goes on from the enemy it has hit to the next one close by. */
export interface JumpData {
  /** How often it goes on. */
  readonly count: number;
  /** How far away the next enemy can be, in tiles. */
  readonly reach: number;
  /** Share of its damage that is left after every jump. */
  readonly share: number;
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
  /** How many are sent at once, each at another enemy if there are enough. */
  readonly count?: number;
  readonly jumps?: JumpData;
}

/** Vines that take hold of enemies, which cannot move until they let go. */
export interface GripData {
  /** Only one of this many strikes takes hold. */
  readonly every: number;
  readonly seconds: number;
}

/** Thorns that shoot out of the ground under every enemy in range. */
export interface ThornData {
  readonly damage: number;
  /** Seconds between two strikes. */
  readonly reload: number;
  /** Share of their speed that enemies keep while they are in range. */
  readonly pace: number;
  readonly burn?: BurnData;
  readonly grip?: GripData;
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
  /** One element for a tower that players place, two to four for a merged one. */
  readonly parts: readonly Element[];
  /** Price in motes of light, for placing the tower or for merging its parts. */
  readonly cost: number;
  /** In tiles. */
  readonly range: number;
  /** Taken in turns. */
  readonly shots?: readonly ShotData[];
  readonly thorns?: ThornData;
  readonly pollen?: PollenData;
  /** Everything in range catches fire, even without a hit. */
  readonly heat?: BurnData;
  /** Its hits on sleeping enemies count this many times. */
  readonly dream?: number;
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
    thorns: { damage: 11, reload: 1.2, pace: 0.6 },
    pollen: { reload: 4.5, count: 3, seconds: 1.6, rise: 0.15 },
  },

  /** Throws three comets at once. */
  'bonfire-king': {
    parts: ['sun', 'sun', 'sun'],
    cost: 60,
    range: 5.3,
    shots: [{ damage: 24, reload: 0.95, speed: 11, burn: { damage: 28, seconds: 3 }, splash: 1.1, count: 3 }],
  },
  /** Bites, and every third time it does not let go at once. */
  'briar-beast': {
    parts: ['nature', 'nature', 'nature'],
    cost: 60,
    range: 3.8,
    thorns: { damage: 18, reload: 1.1, pace: 0.52, grip: { every: 3, seconds: 0.8 } },
  },
  /** Its blade jumps from enemy to enemy. */
  'full-moon': {
    parts: ['moon', 'moon', 'moon'],
    cost: 70,
    range: 7.5,
    shots: [{ damage: 48, reload: 1, speed: 11, rise: 0.28, jumps: { count: 2, reach: 2.6, share: 0.75 } }],
  },
  /** Burning thorns, pollen, comets and blades. What sleeps in it is hurt the most. */
  'twilight-garden': {
    parts: ['sun', 'nature', 'moon'],
    cost: 60,
    range: 4,
    shots: [
      { damage: 20, reload: 1, speed: 11, burn: { damage: 10, seconds: 2.5 } },
      { damage: 24, reload: 1, speed: 10, rise: 0.2 },
    ],
    thorns: { damage: 9, reload: 1.2, pace: 0.58, burn: { damage: 9, seconds: 2.5 } },
    pollen: { reload: 4.5, count: 4, seconds: 1.8, rise: 0.15 },
    dream: 1.5,
  },
  /** Has comets again next to its burning thorns. */
  'blazing-bramble': {
    parts: ['sun', 'sun', 'nature'],
    cost: 60,
    range: 3.5,
    shots: [{ damage: 24, reload: 1, speed: 11, burn: { damage: 15, seconds: 2.5 }, splash: 1.1 }],
    thorns: { damage: 9, reload: 1.2, pace: 0.6, burn: { damage: 15, seconds: 2.5 } },
  },
  /** Burning vines that take hold. */
  'wild-bramble': {
    parts: ['sun', 'nature', 'nature'],
    cost: 60,
    range: 3.7,
    thorns: { damage: 10, reload: 1.1, pace: 0.54, burn: { damage: 9, seconds: 2.5 }, grip: { every: 3, seconds: 0.7 } },
  },
  /** Two bursting beams of day for every beam of night. */
  'blazing-eclipse': {
    parts: ['sun', 'sun', 'moon'],
    cost: 70,
    range: 5.8,
    shots: [
      { damage: 70, reload: 0.85, speed: Infinity, burn: { damage: 42, seconds: 2.5 }, splash: 1.1 },
      { damage: 70, reload: 0.85, speed: Infinity, burn: { damage: 42, seconds: 2.5 }, splash: 1.1 },
      { damage: 96, reload: 0.85, speed: Infinity, rise: 0.2 },
    ],
  },
  /** Two jumping beams of night for every beam of day. */
  'silver-eclipse': {
    parts: ['sun', 'moon', 'moon'],
    cost: 70,
    range: 6.3,
    shots: [
      { damage: 58, reload: 0.9, speed: Infinity, burn: { damage: 28, seconds: 2.5 } },
      { damage: 72, reload: 0.9, speed: Infinity, rise: 0.23, jumps: { count: 2, reach: 2.4, share: 0.7 } },
      { damage: 72, reload: 0.9, speed: Infinity, rise: 0.23, jumps: { count: 2, reach: 2.4, share: 0.7 } },
    ],
  },
  /** Pollen for the ones that its vines do not hold. */
  'wild-nightbloom': {
    parts: ['nature', 'nature', 'moon'],
    cost: 60,
    range: 3.8,
    thorns: { damage: 17, reload: 1.1, pace: 0.56, grip: { every: 3, seconds: 0.6 } },
    pollen: { reload: 4.5, count: 4, seconds: 1.7, rise: 0.15 },
  },
  /** Has silver blades again next to its pollen. */
  'silver-nightbloom': {
    parts: ['nature', 'moon', 'moon'],
    cost: 60,
    range: 4.2,
    shots: [{ damage: 34, reload: 1.1, speed: 10, rise: 0.25 }],
    thorns: { damage: 14, reload: 1.2, pace: 0.6 },
    pollen: { reload: 4.5, count: 5, seconds: 2, rise: 0.18 },
  },

  /** So hot that everything around it burns, and its comets are little suns. */
  'captured-sun': {
    parts: ['sun', 'sun', 'sun', 'sun'],
    cost: 80,
    range: 5.6,
    shots: [{ damage: 88, reload: 1, speed: 9, burn: { damage: 44, seconds: 3 }, splash: 2.2 }],
    heat: { damage: 24, seconds: 1 },
  },
  /** The whole ground comes alive and holds on for long. */
  'old-forest': {
    parts: ['nature', 'nature', 'nature', 'nature'],
    cost: 80,
    range: 4.4,
    thorns: { damage: 21, reload: 1.05, pace: 0.45, grip: { every: 3, seconds: 1.2 } },
  },
  /** Her blade goes through the whole crowd. */
  'moon-queen': {
    parts: ['moon', 'moon', 'moon', 'moon'],
    cost: 90,
    range: 8.4,
    shots: [{ damage: 92, reload: 1, speed: 12, rise: 0.3, jumps: { count: 4, reach: 3, share: 0.82 } }],
  },
  /** Two comets at once, and thorns that burn like them. */
  'grand-blazing-bramble': {
    parts: ['sun', 'sun', 'sun', 'nature'],
    cost: 80,
    range: 4.3,
    shots: [{ damage: 28, reload: 0.95, speed: 11, burn: { damage: 28, seconds: 3 }, splash: 1.2, count: 2 }],
    thorns: { damage: 14, reload: 1.2, pace: 0.58, burn: { damage: 28, seconds: 3 } },
  },
  /** Burning vines that hold on for long. */
  'grand-wild-bramble': {
    parts: ['sun', 'nature', 'nature', 'nature'],
    cost: 80,
    range: 4.2,
    thorns: { damage: 16, reload: 1.05, pace: 0.48, burn: { damage: 14, seconds: 3 }, grip: { every: 3, seconds: 1.1 } },
  },
  /** Comets for what its burning vines hold. */
  'twin-bramble': {
    parts: ['sun', 'sun', 'nature', 'nature'],
    cost: 80,
    range: 4.2,
    shots: [{ damage: 30, reload: 1, speed: 11, burn: { damage: 19, seconds: 3 }, splash: 1.2 }],
    thorns: { damage: 13, reload: 1.1, pace: 0.52, burn: { damage: 19, seconds: 3 }, grip: { every: 3, seconds: 0.9 } },
  },
  /** Three bursting beams of day for every beam of night. */
  'grand-blazing-eclipse': {
    parts: ['sun', 'sun', 'sun', 'moon'],
    cost: 90,
    range: 6.2,
    shots: [
      { damage: 140, reload: 0.8, speed: Infinity, burn: { damage: 64, seconds: 3 }, splash: 1.4 },
      { damage: 140, reload: 0.8, speed: Infinity, burn: { damage: 64, seconds: 3 }, splash: 1.4 },
      { damage: 140, reload: 0.8, speed: Infinity, burn: { damage: 64, seconds: 3 }, splash: 1.4 },
      { damage: 190, reload: 0.8, speed: Infinity, rise: 0.22 },
    ],
  },
  /** Three beams of night for every beam of day. They jump through the crowd. */
  'grand-silver-eclipse': {
    parts: ['sun', 'moon', 'moon', 'moon'],
    cost: 90,
    range: 7,
    shots: [
      { damage: 100, reload: 0.85, speed: Infinity, burn: { damage: 40, seconds: 3 } },
      { damage: 112, reload: 0.85, speed: Infinity, rise: 0.25, jumps: { count: 3, reach: 2.6, share: 0.75 } },
      { damage: 112, reload: 0.85, speed: Infinity, rise: 0.25, jumps: { count: 3, reach: 2.6, share: 0.75 } },
      { damage: 112, reload: 0.85, speed: Infinity, rise: 0.25, jumps: { count: 3, reach: 2.6, share: 0.75 } },
    ],
  },
  /** Two beams at once. */
  'twin-eclipse': {
    parts: ['sun', 'sun', 'moon', 'moon'],
    cost: 90,
    range: 6.6,
    shots: [
      { damage: 94, reload: 0.85, speed: Infinity, burn: { damage: 52, seconds: 3 }, count: 2 },
      { damage: 116, reload: 0.85, speed: Infinity, rise: 0.22, count: 2 },
    ],
  },
  /** Its vines hold the first ones, its pollen the next. */
  'grand-wild-nightbloom': {
    parts: ['nature', 'nature', 'nature', 'moon'],
    cost: 80,
    range: 4.3,
    thorns: { damage: 22, reload: 1.05, pace: 0.48, grip: { every: 3, seconds: 1 } },
    pollen: { reload: 4.5, count: 6, seconds: 2, rise: 0.15 },
  },
  /** Puts whole crowds to sleep, and its blades jump. */
  'grand-silver-nightbloom': {
    parts: ['nature', 'moon', 'moon', 'moon'],
    cost: 80,
    range: 5,
    shots: [{ damage: 44, reload: 1, speed: 11, rise: 0.28, jumps: { count: 2, reach: 2.6, share: 0.75 } }],
    thorns: { damage: 16, reload: 1.2, pace: 0.58 },
    pollen: { reload: 4.2, count: 9, seconds: 2.2, rise: 0.2 },
  },
  /** Holds, sleeps and cuts. */
  'twin-nightbloom': {
    parts: ['nature', 'nature', 'moon', 'moon'],
    cost: 80,
    range: 4.5,
    shots: [{ damage: 40, reload: 1.1, speed: 10, rise: 0.25 }],
    thorns: { damage: 19, reload: 1.1, pace: 0.52, grip: { every: 3, seconds: 0.9 } },
    pollen: { reload: 4.2, count: 7, seconds: 2, rise: 0.18 },
  },
  /** A Twilight Garden with bursting comets. */
  'blazing-garden': {
    parts: ['sun', 'sun', 'nature', 'moon'],
    cost: 80,
    range: 4.5,
    shots: [
      { damage: 36, reload: 0.85, speed: 11, burn: { damage: 19, seconds: 3 }, splash: 1.3 },
      { damage: 40, reload: 0.85, speed: 10, rise: 0.2 },
    ],
    thorns: { damage: 12, reload: 1.2, pace: 0.56, burn: { damage: 19, seconds: 3 } },
    pollen: { reload: 4.5, count: 6, seconds: 1.9, rise: 0.15 },
    dream: 1.7,
  },
  /** A Twilight Garden with vines that take hold. */
  'wild-garden': {
    parts: ['sun', 'nature', 'nature', 'moon'],
    cost: 80,
    range: 4.4,
    shots: [
      { damage: 28, reload: 1, speed: 11, burn: { damage: 15, seconds: 3 } },
      { damage: 32, reload: 1, speed: 10, rise: 0.2 },
    ],
    thorns: { damage: 14, reload: 1.1, pace: 0.5, burn: { damage: 15, seconds: 3 }, grip: { every: 3, seconds: 0.7 } },
    pollen: { reload: 4.5, count: 5, seconds: 1.9, rise: 0.15 },
    dream: 1.7,
  },
  /** A Twilight Garden with jumping blades. */
  'silver-garden': {
    parts: ['sun', 'nature', 'moon', 'moon'],
    cost: 80,
    range: 4.9,
    shots: [
      { damage: 34, reload: 0.95, speed: 11, burn: { damage: 16, seconds: 3 } },
      { damage: 40, reload: 0.95, speed: 11, rise: 0.25, jumps: { count: 2, reach: 2.6, share: 0.75 } },
    ],
    thorns: { damage: 13, reload: 1.2, pace: 0.56, burn: { damage: 16, seconds: 3 } },
    pollen: { reload: 4.3, count: 7, seconds: 2, rise: 0.18 },
    dream: 1.7,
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
