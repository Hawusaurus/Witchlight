/** A toy on the path. Enemies stop to play with it, each of them once. */
export interface DecoyData {
  /** How long it stays. */
  readonly seconds: number;
  /** Enemies this close see it, in tiles. */
  readonly range: number;
  /** How long an enemy plays with it. */
  readonly play: number;
}

/** What an animal is good for, whatever its class is. */
export interface RaceData {
  /** Light that the Witchlight has on top. */
  readonly light?: number;
  /** Share of the price of a merge that players still pay. */
  readonly mergeShare?: number;
  /** Left behind where the spell lands. */
  readonly decoy?: DecoyData;
}

/** A spell works on everything in its circle, or on a single enemy if it has none. */
export interface SpellData {
  /** Seconds until it can be cast again. */
  readonly reload: number;
  readonly seconds: number;
  /** In tiles. */
  readonly radius?: number;
  /** Multiplies all damage that its enemies take. */
  readonly harm?: number;
  /** Its enemies cannot walk. */
  readonly holds?: boolean;
  /** Towers aim at its enemy first. When it falls, the spell jumps to the next one this close, in tiles. */
  readonly jump?: number;
}

export const races = {
  /** Its toy stops enemies wherever it casts. */
  fox: { decoy: { seconds: 6, range: 0.8, play: 1.6 } },
  /** It guards the Witchlight. */
  bear: { light: 6 },
  /** Otters hold hands, so merging is easy for them. */
  otter: { mergeShare: 0.7 },
} as const satisfies Record<string, RaceData>;

export const heroClasses = {
  /** A hex: everything in it takes more damage. */
  witch: { reload: 16, seconds: 6, radius: 2.4, harm: 1.6 },
  /** A mark that all towers aim at. It jumps on when its prey falls. */
  hunter: { reload: 15, seconds: 7, harm: 1.8, jump: 4 },
  /** Roots that hold everything in their circle. */
  druid: { reload: 16, seconds: 3.2, radius: 2.3, holds: true },
} as const satisfies Record<string, SpellData>;

export type Race = keyof typeof races;
export type HeroClass = keyof typeof heroClasses;
export const raceNames = Object.keys(races) as readonly Race[];
export const classNames = Object.keys(heroClasses) as readonly HeroClass[];

/** The character of a player. Any animal can have any class. */
export interface HeroChoice {
  readonly race: Race;
  readonly heroClass: HeroClass;
}

export const raceOf = ({ race }: HeroChoice): RaceData => races[race];
export const spellOf = ({ heroClass }: HeroChoice): SpellData => heroClasses[heroClass];
