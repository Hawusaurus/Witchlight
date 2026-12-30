import { classNames, gladeNights, type HeroChoice, HIGHEST_RANK, raceNames, rankOf, type Skill, skillNames } from '../sim';

/** What one hero has reached. Every pair of an animal and a class is a hero of its own. */
export interface HeroProgress {
  readonly nightsWon: number;
  /** One for every night it has won. If one is missing, the player still has to choose it. */
  readonly skills: readonly Skill[];
}

/** The part of the storage of a browser that is needed here. */
export type Memory = Pick<Storage, 'getItem' | 'setItem'>;

/** What all heroes have reached. It is still there when the game starts again. */
export interface Progress {
  /** The hero of the last night. */
  readonly last: HeroChoice;
  of(hero: HeroChoice): HeroProgress;
  levelOf(hero: HeroChoice): number;
  /** The first night that this hero has not won yet, or the last one of all. */
  nextNightOf(hero: HeroChoice): number;
  /** Whether the hero may choose something to learn. */
  canLearn(hero: HeroChoice): boolean;
  play(hero: HeroChoice): void;
  win(hero: HeroChoice, night: number): void;
  learn(hero: HeroChoice, skill: Skill): void;
}

const KEY = 'witchlight-progress';
const nobody: HeroProgress = { nightsWon: 0, skills: [] };
const keyOf = ({ race, heroClass }: HeroChoice): string => `${race}-${heroClass}`;
const allHeroes: readonly HeroChoice[] = raceNames.flatMap((race) => classNames.map((heroClass) => ({ race, heroClass })));
const firstHero: HeroChoice = { race: 'fox', heroClass: 'witch' };

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> => typeof value === 'object' && value !== null;

/** Takes only what makes sense, so that a broken file never stops the game. */
function readHero(value: unknown): HeroProgress {
  if (!isRecord(value)) return nobody;
  const won = Number(value['nightsWon']);
  const nightsWon = Number.isInteger(won) ? Math.min(gladeNights.length, Math.max(0, won)) : 0;
  const listed: readonly unknown[] = Array.isArray(value['skills']) ? value['skills'] : [];
  const skills = listed
    .flatMap((name) => skillNames.find((skill) => skill === name) ?? [])
    .filter((skill, index, all) => all.slice(0, index).filter((other) => other === skill).length < HIGHEST_RANK);
  return { nightsWon, skills: skills.slice(0, nightsWon) };
}

export function createProgress(memory?: Memory): Progress {
  const heroes = new Map<string, HeroProgress>();
  let last = firstHero;

  function load(): void {
    const saved: unknown = JSON.parse(memory?.getItem(KEY) ?? 'null');
    if (!isRecord(saved)) return;
    const known = isRecord(saved['heroes']) ? saved['heroes'] : {};
    for (const hero of allHeroes) heroes.set(keyOf(hero), readHero(known[keyOf(hero)]));
    last = allHeroes.find((hero) => keyOf(hero) === saved['last']) ?? firstHero;
  }

  function save(): void {
    try {
      const played = [...heroes].filter(([, { nightsWon }]) => nightsWon > 0);
      memory?.setItem(KEY, JSON.stringify({ version: 1, last: keyOf(last), heroes: Object.fromEntries(played) }));
    } catch (error) {
      console.warn('Witchlight could not save the heroes', error);
    }
  }

  try {
    load();
  } catch (error) {
    console.warn('Witchlight could not read the saved heroes', error);
  }

  const of = (hero: HeroChoice): HeroProgress => heroes.get(keyOf(hero)) ?? nobody;
  const canLearn = (hero: HeroChoice): boolean => of(hero).skills.length < of(hero).nightsWon;

  return {
    get last() {
      return last;
    },
    of,
    levelOf: (hero) => 1 + of(hero).skills.length,
    nextNightOf: (hero) => Math.min(gladeNights.length, of(hero).nightsWon + 1),
    canLearn,

    play({ race, heroClass }) {
      last = { race, heroClass };
      save();
    },

    win(hero, night) {
      const { nightsWon, skills } = of(hero);
      heroes.set(keyOf(hero), { nightsWon: Math.max(nightsWon, night), skills });
      save();
    },

    learn(hero, skill) {
      const { nightsWon, skills } = of(hero);
      if (!canLearn(hero) || rankOf({ ...hero, skills }, skill) >= HIGHEST_RANK) return;
      heroes.set(keyOf(hero), { nightsWon, skills: [...skills, skill] });
      save();
    },
  };
}
