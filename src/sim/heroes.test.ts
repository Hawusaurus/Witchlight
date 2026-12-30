import { describe, expect, it } from 'vitest';
import {
  classNames,
  type HeroChoice,
  heroClasses,
  HIGHEST_RANK,
  raceNames,
  raceOf,
  races,
  type Skill,
  skillGains,
  skillNames,
  spellOf,
} from './data/heroes';
import { towers } from './data/towers';
import { gladeNights, type Wave } from './data/waves';
import { distanceBetween } from './geometry';
import { gladeMap } from './maps/glade';
import { createPath } from './path';
import { createSimulation, FULL_LIGHT, type Simulation, type SimulationOptions, STEP_SECONDS } from './simulation';
import type { GameEvent, Hero } from './state';

const path = createPath(gladeMap.path);
/** Enemies that are too strong to fall, close behind each other. */
const crowd: Wave = { strength: 1000, bonus: 0, groups: [{ enemy: 'hollow', count: 6, gap: 0.4, delay: 0 }] };

function start(hero: HeroChoice, options: SimulationOptions = {}) {
  const events: GameEvent[] = [];
  const simulation = createSimulation(1, {
    motes: 10_000,
    waves: [crowd],
    heroes: [hero],
    ...options,
    onEvent: (event) => events.push(event),
  });
  return { simulation, state: simulation.state, events };
}

const run = (simulation: Simulation, seconds: number): void => {
  for (let step = 0; step < seconds / STEP_SECONDS; step += 1) simulation.step();
};
/** Starts the wave, waits until everybody is on the map, and casts at the first enemy. */
function castAtFirst(simulation: Simulation): void {
  simulation.send({ type: 'start-wave' });
  run(simulation, 6);
  const { x = 0, z = 0 } = simulation.state.enemies[0] ?? {};
  simulation.send({ type: 'cast-spell', hero: 0, x, z });
  simulation.step();
}
const distances = ({ state }: Simulation): readonly number[] => state.enemies.map(({ distance }) => distance);

describe('choosing heroes', () => {
  it('works until the first tower stands', () => {
    const { simulation, state } = start({ race: 'fox', heroClass: 'witch' });
    simulation.send({ type: 'choose-heroes', heroes: [{ race: 'otter', heroClass: 'druid' }] });
    simulation.step();
    expect(state.heroes).toMatchObject([{ race: 'otter', heroClass: 'druid', wait: 0 }]);
    simulation.send({ type: 'place-tower', tower: 'thorn', square: 0 });
    simulation.send({ type: 'choose-heroes', heroes: [{ race: 'bear', heroClass: 'witch' }] });
    simulation.step();
    expect(state.heroes).toMatchObject([{ race: 'otter' }]);
  });

  it('is still valid after a restart, and can be changed then', () => {
    const { simulation, state } = start({ race: 'bear', heroClass: 'hunter' });
    castAtFirst(simulation);
    expect(state.heroes[0]?.wait).toBeGreaterThan(0);
    simulation.send({ type: 'restart' });
    simulation.step();
    expect(state.heroes).toMatchObject([{ race: 'bear', heroClass: 'hunter', wait: 0 }]);
    expect(state.light).toBe(FULL_LIGHT + races.bear.light);
    expect(state.spells).toEqual([]);
    simulation.send({ type: 'choose-heroes', heroes: [{ race: 'fox', heroClass: 'witch' }] });
    simulation.step();
    expect(state.light).toBe(FULL_LIGHT);
  });
});

describe('animals', () => {
  it('a bear gives the Witchlight more light', () => {
    const { state } = start({ race: 'bear', heroClass: 'witch' });
    expect([state.light, state.fullLight]).toEqual([FULL_LIGHT + races.bear.light, FULL_LIGHT + races.bear.light]);
  });

  it('an otter merges for less', () => {
    const { simulation, state } = start({ race: 'otter', heroClass: 'witch' });
    simulation.send({ type: 'place-tower', tower: 'lantern', square: 0 });
    simulation.send({ type: 'place-tower', tower: 'crescent', square: 1 });
    simulation.step();
    const before = state.motes;
    const [a, b] = state.towers.map(({ id }) => id);
    simulation.send({ type: 'merge-towers', towers: [a ?? 0, b ?? 0] });
    simulation.step();
    expect(before - state.motes).toBe(simulation.mergeCostOf('eclipse'));
    expect(simulation.mergeCostOf('eclipse')).toBe(Math.round(towers.eclipse.cost * races.otter.mergeShare));
  });

  it('a fox leaves a toy that every enemy plays with once', () => {
    const { simulation, state, events } = start({ race: 'fox', heroClass: 'witch' });
    castAtFirst(simulation);
    expect(state.decoys).toHaveLength(1);
    const { range, play, seconds } = races.fox.decoy;
    const starts = new Map<number, number>();
    for (let step = 0; step * STEP_SECONDS < seconds + 1; step += 1) {
      const before = new Map(state.enemies.map(({ id, playing }) => [id, playing]));
      simulation.step();
      for (const { id, playing } of state.enemies) {
        if (playing > (before.get(id) ?? 0)) starts.set(id, (starts.get(id) ?? 0) + 1);
        expect(playing).toBeLessThanOrEqual(play);
      }
    }
    expect(starts.size).toBeGreaterThanOrEqual(3);
    expect([...starts.values()].every((count) => count === 1)).toBe(true);
    expect(range).toBeLessThan(gladeMap.pathWidth);
    expect(state.decoys).toEqual([]);
    expect(events.filter(({ type }) => type.startsWith('decoy')).map(({ type }) => type)).toEqual(['decoy-placed', 'decoy-gone']);
  });

  it('only a fox leaves toys', () => {
    for (const race of raceNames) {
      const { simulation, state } = start({ race, heroClass: 'druid' });
      castAtFirst(simulation);
      expect(state.decoys).toHaveLength(race === 'fox' ? 1 : 0);
    }
  });
});

describe('spells', () => {
  it('explains why a hero cannot cast', () => {
    const { simulation, state } = start({ race: 'bear', heroClass: 'hunter' });
    const problem = (hero = 0) => simulation.findSpellProblem(hero, state.enemies[0]?.x ?? 0, state.enemies[0]?.z ?? 0);
    expect(problem(1)).toBe('gone');
    expect(problem()).toBe('calm');
    simulation.send({ type: 'start-wave' });
    run(simulation, 3);
    expect(simulation.findSpellProblem(0, 30, 20)).toBe('nobody');
    expect(problem()).toBeUndefined();
    castAtFirst(simulation);
    expect(problem()).toBe('wait');
  });

  it.each(classNames)('can be cast again after a while (%s)', (heroClass) => {
    const { simulation, state } = start({ race: 'bear', heroClass });
    castAtFirst(simulation);
    const { reload } = heroClasses[heroClass];
    run(simulation, reload - 0.2);
    expect(state.heroes[0]?.wait).toBeGreaterThan(0);
    run(simulation, 0.3);
    expect(state.heroes[0]?.wait).toBe(0);
  });

  it('puts circles on the path, wherever the player clicks', () => {
    const { simulation } = start({ race: 'bear', heroClass: 'witch' });
    for (const [x, z] of [[20, 1], [3, 20], [26, 14]] as const) {
      const aim = simulation.findSpellAim(0, x, z);
      expect(aim).toBeDefined();
      expect(path.distanceTo(aim?.x ?? 0, aim?.z ?? 0)).toBeCloseTo(0);
      expect(distanceBetween(aim ?? { x: 0, z: 0 }, { x, z })).toBeCloseTo(path.distanceTo(x, z));
    }
  });

  it('a hex makes everything in its circle take more damage', () => {
    /** What thorns take from the first enemy in one strike. */
    const damage = (isHexed: boolean): number => {
      const { simulation, state, events } = start({ race: 'bear', heroClass: 'witch' }, { waves: [{ ...crowd, groups: [{ enemy: 'hollow', count: 1, gap: 1, delay: 0 }] }] });
      simulation.send({ type: 'place-tower', tower: 'thorn', square: 0 });
      simulation.send({ type: 'start-wave' });
      while (!events.some(({ type }) => type === 'tower-struck')) simulation.step();
      const [enemy] = state.enemies;
      if (isHexed) simulation.send({ type: 'cast-spell', hero: 0, x: enemy?.x ?? 0, z: enemy?.z ?? 0 });
      const before = enemy?.health ?? 0;
      run(simulation, (towers.thorn.thorns?.reload ?? 0) + 0.1);
      return before - (enemy?.health ?? 0);
    };
    expect(damage(false)).toBeGreaterThan(0);
    expect(damage(true)).toBeCloseTo(damage(false) * heroClasses.witch.harm);
  });

  it('roots hold everything in their circle, and let go again', () => {
    const { simulation, state } = start({ race: 'bear', heroClass: 'druid' });
    castAtFirst(simulation);
    const [spell] = state.spells;
    const caught = state.enemies.map((enemy) => distanceBetween(enemy, spell ?? enemy) <= heroClasses.druid.radius);
    expect(caught.filter(Boolean).length).toBeGreaterThanOrEqual(2);
    const before = distances(simulation);
    run(simulation, 1);
    distances(simulation).forEach((distance, index) => {
      if (caught[index]) expect(distance).toBe(before[index]);
      else expect(distance).toBeGreaterThan(before[index] ?? 0);
    });
    run(simulation, heroClasses.druid.seconds);
    expect(state.spells).toEqual([]);
    distances(simulation).forEach((distance, index) => expect(distance).toBeGreaterThan(before[index] ?? 0));
  });

  it('towers aim at a marked enemy first, and the mark jumps on when it falls', () => {
    const weak: Wave = { strength: 0.6, bonus: 0, groups: [{ enemy: 'hollow', count: 6, gap: 0.4, delay: 0 }] };
    const { simulation, state, events } = start({ race: 'bear', heroClass: 'hunter' }, { waves: [weak] });
    simulation.send({ type: 'place-tower', tower: 'crescent', square: 0 });
    simulation.send({ type: 'start-wave' });
    while (!events.some(({ type }) => type === 'tower-fired')) simulation.step();
    // The last one is not the enemy that towers would choose.
    const last = state.enemies.at(-1);
    simulation.send({ type: 'cast-spell', hero: 0, x: last?.x ?? 0, z: last?.z ?? 0 });
    simulation.step();
    expect(state.spells).toMatchObject([{ heroClass: 'hunter', targetId: last?.id }]);
    const isOver = () => state.spells.length === 0;
    const from = events.length;
    for (let step = 0; step < 600 && !isOver(); step += 1) simulation.step();
    const landed = events.slice(from).flatMap((event) => (event.type === 'shot-landed' ? event.enemies.map(({ id }) => id) : []));
    expect(landed).toContain(last?.id);
    const jump = events.find((event) => event.type === 'spell-jumped');
    expect(jump).toBeDefined();
    expect(events.findIndex(({ type }) => type === 'enemy-fell')).toBeLessThan(events.findIndex(({ type }) => type === 'spell-jumped'));
  });

  it('tells which hero has cast', () => {
    const { simulation, events } = start({ race: 'otter', heroClass: 'druid' });
    castAtFirst(simulation);
    const cast = events.find((event) => event.type === 'spell-cast');
    const hero: Partial<Hero> = { race: 'otter', heroClass: 'druid' };
    expect(cast).toMatchObject({ hero, spell: { hero: 0, heroClass: 'druid' } });
    expect(cast?.type === 'spell-cast' && cast.enemies.length).toBeGreaterThanOrEqual(2);
  });
});

describe('skills', () => {
  const learned = (skills: readonly Skill[], hero: HeroChoice = { race: 'bear', heroClass: 'witch' }): HeroChoice => ({ ...hero, skills });

  it('make every spell and every animal better with each rank, up to the highest', () => {
    for (const race of raceNames) {
      for (const heroClass of classNames) {
        const strength = (skills: readonly Skill[]): number => {
          const hero = learned(skills, { race, heroClass });
          const { seconds, harm = 1, reload } = spellOf(hero);
          const { light = 0, mergeShare = 0, decoy } = raceOf(hero);
          return (seconds * harm) / reload + light - mergeShare + (decoy?.play ?? 0);
        };
        for (const skill of ['spell', 'haste', 'animal'] as const) {
          const ranks = Array.from({ length: HIGHEST_RANK + 2 }, (_, rank) => strength(Array.from({ length: rank }, () => skill)));
          for (let rank = 1; rank <= HIGHEST_RANK; rank += 1) expect(ranks[rank]).toBeGreaterThan(ranks[rank - 1] ?? 0);
          expect(ranks[HIGHEST_RANK + 1]).toBe(ranks[HIGHEST_RANK]);
        }
      }
    }
  });

  it('give more motes and light at dusk, also after a restart', () => {
    const { simulation, state } = start(learned(['pockets', 'pockets', 'animal']), { motes: 100 });
    const atDusk = { motes: 100 + 2 * skillGains.pockets, light: FULL_LIGHT + races.bear.light + races.bear.gain.light };
    expect(state).toMatchObject(atDusk);
    simulation.send({ type: 'place-tower', tower: 'lantern', square: 0 });
    simulation.send({ type: 'restart' });
    simulation.step();
    expect(state).toMatchObject(atDusk);
  });

  it('make upgrades cheaper', () => {
    const { simulation, state } = start(learned(['tools']));
    simulation.send({ type: 'place-tower', tower: 'lantern', square: 0 });
    simulation.step();
    const { motes } = state;
    simulation.send({ type: 'upgrade-part', tower: state.towers[0]?.id ?? 0, part: 0 });
    simulation.step();
    expect(motes - state.motes).toBe(Math.round(30 * (1 - skillGains.tools)));
    expect(simulation.upgradeCostOf({ element: 'sun', level: 3 })).toBeUndefined();
  });

  it('are used by the spell', () => {
    const { simulation, state } = start(learned(['haste', 'spell'], { race: 'fox', heroClass: 'druid' }));
    castAtFirst(simulation);
    expect(state.heroes[0]?.wait).toBeCloseTo(heroClasses.druid.reload * (1 - skillGains.haste) - STEP_SECONDS);
    expect(state.spells[0]?.left).toBeCloseTo(heroClasses.druid.seconds + heroClasses.druid.gain.seconds - STEP_SECONDS);
  });

  it('exist in ranks that no hero can fill in all nights', () => {
    expect(skillNames.length * HIGHEST_RANK).toBeGreaterThan(gladeNights.length);
  });
});

describe('choosing a night', () => {
  it('works until the first tower stands, and survives a restart', () => {
    const { simulation, state } = start({ race: 'fox', heroClass: 'witch' }, { waves: undefined, nights: gladeNights });
    expect(state).toMatchObject({ night: 1, nightCount: gladeNights.length, waveCount: gladeNights[0]?.length });
    const choose = (night: number): void => {
      simulation.send({ type: 'choose-night', night });
      simulation.step();
    };
    choose(5);
    expect(state).toMatchObject({ night: 5, waveCount: gladeNights[4]?.length });
    for (const odd of [0, 6, 1.5, Number.NaN]) choose(odd);
    expect(state.night).toBe(5);
    simulation.send({ type: 'place-tower', tower: 'thorn', square: 0 });
    choose(2);
    expect(state.night).toBe(5);
    simulation.send({ type: 'restart' });
    simulation.step();
    expect(state.night).toBe(5);
    choose(2);
    expect(state.night).toBe(2);
  });
});
