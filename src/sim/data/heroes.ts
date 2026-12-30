/** A toy on the path. Enemies stop to play with it, each of them once. */
export interface DecoyData {
  /** How long it stays. */
  readonly seconds: number;
  /** Enemies this close see it, in tiles. */
  readonly range: number;
  /** How long an enemy plays with it. */
  readonly play: number;
}

/** What heroes can learn after a night, each of them up to the highest rank. */
export const skillNames = ['spell', 'haste', 'animal', 'pockets', 'tools'] as const;
export type Skill = (typeof skillNames)[number];
export const HIGHEST_RANK = 3;

/** What an animal is good for, whatever its class is. */
export interface RaceData {
  /** Light that the Witchlight has on top. */
  readonly light?: number;
  /** Share of the price of a merge that players still pay. */
  readonly mergeShare?: number;
  /** Left behind where the spell lands. */
  readonly decoy?: DecoyData;
  /** What every rank of the skill `animal` adds. */
  readonly gain: { readonly light?: number; readonly mergeShare?: number; readonly seconds?: number; readonly play?: number };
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
  /** What every rank of the skill `spell` adds. */
  readonly gain: { readonly harm?: number; readonly seconds?: number };
}

export const races = {
  /** Its toy stops enemies wherever it casts. */
  fox: { decoy: { seconds: 6, range: 0.8, play: 1.6 }, gain: { seconds: 1, play: 0.5 } },
  /** It guards the Witchlight. */
  bear: { light: 6, gain: { light: 4 } },
  /** Otters hold hands, so merging is easy for them. */
  otter: { mergeShare: 0.7, gain: { mergeShare: -0.1 } },
} as const satisfies Record<string, RaceData>;

export const heroClasses = {
  /** A hex: everything in it takes more damage. */
  witch: { reload: 16, seconds: 6, radius: 2.4, harm: 1.6, gain: { harm: 0.35 } },
  /** A mark that all towers aim at. It jumps on when its prey falls. */
  hunter: { reload: 15, seconds: 7, harm: 1.8, jump: 4, gain: { harm: 0.45 } },
  /** Roots that hold everything in their circle. */
  druid: { reload: 16, seconds: 3.2, radius: 2.3, holds: true, gain: { seconds: 0.8 } },
} as const satisfies Record<string, SpellData>;

export type Race = keyof typeof races;
export type HeroClass = keyof typeof heroClasses;
export const raceNames = Object.keys(races) as readonly Race[];
export const classNames = Object.keys(heroClasses) as readonly HeroClass[];

/** The character of a player. Any animal can have any class. */
export interface HeroChoice {
  readonly race: Race;
  readonly heroClass: HeroClass;
  /** Everything it has learned. A skill that is in here twice has rank 2. */
  readonly skills?: readonly Skill[];
}

/** What every rank of the skills for all heroes does. */
export const skillGains = {
  /** Share of the time that a spell needs until it is ready again. */
  haste: 0.15,
  /** Motes that the players have on top when the night begins. */
  pockets: 40,
  /** Share of the price of an upgrade. */
  tools: 0.15,
} as const;

export const rankOf = ({ skills = [] }: HeroChoice, skill: Skill): number =>
  Math.min(HIGHEST_RANK, skills.filter((own) => own === skill).length);

/** What this hero is good for as an animal, with everything it has learned. */
export function raceOf(hero: HeroChoice): RaceData {
  const data: RaceData = races[hero.race];
  const { light, mergeShare, decoy, gain } = data;
  const rank = rankOf(hero, 'animal');
  return {
    ...data,
    ...(light !== undefined && { light: light + rank * (gain.light ?? 0) }),
    ...(mergeShare !== undefined && { mergeShare: mergeShare + rank * (gain.mergeShare ?? 0) }),
    ...(decoy && {
      decoy: { ...decoy, seconds: decoy.seconds + rank * (gain.seconds ?? 0), play: decoy.play + rank * (gain.play ?? 0) },
    }),
  };
}

/** The spell of this hero, with everything it has learned. */
export function spellOf(hero: HeroChoice): SpellData {
  const data: SpellData = heroClasses[hero.heroClass];
  const { reload, seconds, harm, gain } = data;
  const rank = rankOf(hero, 'spell');
  return {
    ...data,
    reload: reload * (1 - rankOf(hero, 'haste') * skillGains.haste),
    seconds: seconds + rank * (gain.seconds ?? 0),
    ...(harm !== undefined && { harm: harm + rank * (gain.harm ?? 0) }),
  };
}

/** Motes that this hero brings along when the night begins. */
export const motesOf = (hero: HeroChoice): number => rankOf(hero, 'pockets') * skillGains.pockets;
/** Share of the price of an upgrade that players pay with this hero. */
export const upgradeShareOf = (hero: HeroChoice): number => 1 - rankOf(hero, 'tools') * skillGains.tools;
