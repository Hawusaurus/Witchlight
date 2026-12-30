import { describe, expect, it } from 'vitest';
import { enemies, type EnemyKind } from './data/enemies';
import { HIGHEST_LEVEL, type Part, statsOf, upgradeCostOf } from './data/levels';
import { type Element, findMerge, type TowerKind, towerKinds, towers } from './data/towers';
import type { Wave } from './data/waves';
import { gladeMap } from './maps/glade';
import { createPath } from './path';
import {
  AWAKE_SECONDS,
  createSimulation,
  FULL_LIGHT,
  type Simulation,
  type SimulationOptions,
  START_MOTES,
  STEP_SECONDS,
} from './simulation';
import { listSquares } from './squares';
import type { Command, GameEvent } from './state';

const RICH = 10_000;
/** A plot between two legs of the path. */
const [A, B, C, D] = [0, 1, 2, 3];
const place = (tower: TowerKind, square: number): Command => ({ type: 'place-tower', tower, square });

function run(simulation: Simulation, seconds: number, until?: () => boolean): void {
  for (let i = 0; i < seconds / STEP_SECONDS && !until?.(); i += 1) simulation.step();
}

/** A wave of enemies that are too strong to fall. */
const practice = (enemy: EnemyKind, count: number): Wave => ({
  strength: 100,
  bonus: 0,
  groups: [{ enemy, count, gap: 1, delay: 0 }],
});

const idOn = ({ state }: Simulation, square: number): number =>
  state.towers.find(({ squares }) => squares.includes(square))?.id ?? -1;

const singles: readonly TowerKind[] = towerKinds.filter((kind) => towers[kind].parts.length === 1);
const singleOf = (element: Element): TowerKind => singles.find((kind) => towers[kind].parts[0] === element) ?? 'lantern';

/** Places the parts of a merged tower on the first squares and merges them one after the other. */
function buildUp(simulation: Simulation, kind: TowerKind): void {
  towers[kind].parts.forEach((element, square) => simulation.send(place(singleOf(element), square)));
  simulation.step();
  for (let square = 1; square < towers[kind].parts.length; square += 1) {
    simulation.send({ type: 'merge-towers', towers: [idOn(simulation, A), idOn(simulation, square)] });
    simulation.step();
  }
}

/** Places two towers on the first two squares and merges them. */
function mergePair(simulation: Simulation, first: TowerKind, second: TowerKind): void {
  simulation.send(place(first, A));
  simulation.send(place(second, B));
  simulation.step();
  simulation.send({ type: 'merge-towers', towers: [idOn(simulation, A), idOn(simulation, B)] });
  simulation.step();
}

/** Lets practice enemies walk past one tower and collects what happens. */
function watch(kind: TowerKind, options: SimulationOptions = {}) {
  const events: GameEvent[] = [];
  const simulation = createSimulation(1, {
    motes: RICH,
    waves: [practice('hollow', 3)],
    ...options,
    onEvent: (event) => events.push(event),
  });
  buildUp(simulation, kind);
  run(simulation, 2);
  simulation.send({ type: 'start-wave' });
  return { simulation, events };
}

describe('building', () => {
  it('places a tower on a square for its price', () => {
    const simulation = createSimulation(1);
    simulation.send(place('lantern', A));
    expect(simulation.state.towers).toHaveLength(0);
    simulation.step();
    const { x, z } = listSquares(gladeMap)[A] ?? {};
    expect(simulation.state.towers).toMatchObject([{ kind: 'lantern', squares: [A], x, z }]);
    expect(simulation.state.motes).toBe(START_MOTES - towers.lantern.cost);
  });

  it('explains why a tower cannot stand somewhere', () => {
    const simulation = createSimulation(1);
    expect(simulation.findPlacementProblem('lantern', A)).toBeUndefined();
    expect(simulation.findPlacementProblem('eclipse', A)).toBe('kind');
    expect(simulation.findPlacementProblem('lantern', gladeMap.plots.length * 4)).toBe('taken');
    simulation.send(place('lantern', A));
    simulation.step();
    expect(simulation.findPlacementProblem('lantern', A)).toBe('taken');
  });

  it('refuses towers nobody can pay for', () => {
    const simulation = createSimulation(1);
    for (let square = 0; square < 10; square += 1) simulation.send(place('lantern', square));
    simulation.step();
    expect(simulation.state.towers).toHaveLength(Math.floor(START_MOTES / towers.lantern.cost));
    expect(simulation.findPlacementProblem('lantern', 20)).toBe('motes');
  });
});

describe('merging', () => {
  it('has one tower for every mix of two, three and four parts', () => {
    const elements = singles.flatMap((kind) => towers[kind].parts);
    const mixes = (size: number, from = 0): readonly (readonly Element[])[] =>
      size === 0
        ? [[]]
        : elements.slice(from).flatMap((element, index) => mixes(size - 1, from + index).map((rest) => [element, ...rest]));
    const kindOf = (parts: readonly Element[]): TowerKind | undefined =>
      parts.map((element): TowerKind | undefined => singleOf(element)).reduce((a, b) => a && b && findMerge(a, b));
    const merged = [2, 3, 4].flatMap((size) => mixes(size).map(kindOf));
    expect(merged).toHaveLength(6 + 10 + 15);
    expect(merged).not.toContain(undefined);
    expect(new Set(merged).size).toBe(merged.length);
    expect(towerKinds).toHaveLength(singles.length + merged.length);
  });

  it('comes to the same tower in any order, and never to more than four parts', () => {
    for (const a of towerKinds) {
      for (const b of towerKinds) {
        const kind = findMerge(a, b);
        const count = towers[a].parts.length + towers[b].parts.length;
        expect(kind).toBe(findMerge(b, a));
        expect(kind && towers[kind].parts.length).toBe(count > 4 ? undefined : count);
      }
    }
  });

  it('turns two neighbours into one tower on both squares', () => {
    const simulation = createSimulation(1, { motes: RICH });
    mergePair(simulation, 'lantern', 'thorn');
    const [a, b] = [listSquares(gladeMap)[A], listSquares(gladeMap)[B]];
    expect(simulation.state.towers).toHaveLength(1);
    expect(simulation.state.towers).toMatchObject([
      { kind: 'burning-bramble', squares: [A, B], x: ((a?.x ?? 0) + (b?.x ?? 0)) / 2, z: a?.z },
    ]);
    const price = towers.lantern.cost + towers.thorn.cost + towers['burning-bramble'].cost;
    expect(simulation.state.motes).toBe(RICH - price);
    expect(simulation.findPlacementProblem('lantern', B)).toBe('taken');
  });

  it('explains why towers cannot merge', () => {
    const problem = (motes: number, first: number, second: number) => {
      const simulation = createSimulation(1, { motes });
      simulation.send(place('lantern', first));
      simulation.send(place('lantern', second));
      simulation.step();
      return simulation.findMergeProblem(idOn(simulation, first), idOn(simulation, second));
    };
    expect(problem(RICH, A, B)).toBeUndefined();
    expect(problem(RICH, A, C)).toBeUndefined();
    expect(problem(RICH, A, D)).toBe('apart');
    expect(problem(RICH, B, 4)).toBe('apart');
    expect(problem(2 * towers.lantern.cost, A, B)).toBe('motes');
  });

  it('takes in more neighbours, up to the whole plot', () => {
    const simulation = createSimulation(1, { motes: RICH });
    mergePair(simulation, 'lantern', 'lantern');
    simulation.send(place('thorn', C));
    simulation.send(place('crescent', D));
    simulation.step();
    expect(simulation.findMergeProblem(idOn(simulation, A), idOn(simulation, C))).toBeUndefined();
    simulation.send({ type: 'merge-towers', towers: [idOn(simulation, C), idOn(simulation, B)] });
    simulation.step();
    expect(simulation.state.towers).toMatchObject([{ kind: 'crescent' }, { kind: 'blazing-bramble', squares: [A, B, C] }]);
    simulation.send({ type: 'merge-towers', towers: [idOn(simulation, D), idOn(simulation, A)] });
    simulation.step();
    const spots = listSquares(gladeMap).slice(0, 4);
    expect(simulation.state.towers).toMatchObject([
      {
        kind: 'blazing-garden',
        squares: [A, B, C, D],
        x: spots.reduce((sum, { x }) => sum + x, 0) / 4,
        z: spots.reduce((sum, { z }) => sum + z, 0) / 4,
      },
    ]);
    expect(simulation.state.towers[0]?.parts.map(({ element }) => element)).toEqual(towers['blazing-garden'].parts);
  });

  it('merges two merged towers', () => {
    const simulation = createSimulation(1, { motes: RICH });
    mergePair(simulation, 'lantern', 'crescent');
    simulation.send(place('crescent', C));
    simulation.send(place('lantern', D));
    simulation.step();
    simulation.send({ type: 'merge-towers', towers: [idOn(simulation, C), idOn(simulation, D)] });
    simulation.step();
    simulation.send({ type: 'merge-towers', towers: [idOn(simulation, A), idOn(simulation, D)] });
    simulation.step();
    expect(simulation.state.towers).toMatchObject([{ kind: 'twin-eclipse', squares: [A, B, C, D] }]);
  });
});

describe('upgrading', () => {
  const upgrade = (simulation: Simulation, square: number, part = 0): void => {
    simulation.send({ type: 'upgrade-part', tower: idOn(simulation, square), part });
    simulation.step();
  };
  const levelsOn = ({ state }: Simulation, square: number) =>
    state.towers.find(({ squares }) => squares.includes(square))?.parts.map(({ element, level }) => [element, level]);

  it('brings a part to its next level for its price, up to the highest', () => {
    const events: GameEvent[] = [];
    const simulation = createSimulation(1, { motes: RICH, onEvent: (event) => events.push(event) });
    simulation.send(place('lantern', A));
    simulation.step();
    let paid: number = towers.lantern.cost;
    for (let level = 1; level < HIGHEST_LEVEL; level += 1) {
      expect(levelsOn(simulation, A)).toEqual([['sun', level]]);
      paid += upgradeCostOf({ element: 'sun', level }) ?? 0;
      upgrade(simulation, A);
      expect(simulation.state.motes).toBe(RICH - paid);
      expect(events.at(-1)).toMatchObject({ type: 'part-upgraded', part: { element: 'sun', level: level + 1 } });
    }
    expect(simulation.findUpgradeProblem(idOn(simulation, A), 0)).toBe('highest');
    upgrade(simulation, A);
    expect(simulation.state.motes).toBe(RICH - paid);
  });

  it('explains why a part cannot be upgraded', () => {
    const simulation = createSimulation(1, { motes: towers.lantern.cost });
    expect(simulation.findUpgradeProblem(99, 0)).toBe('gone');
    simulation.send(place('lantern', A));
    simulation.step();
    expect(simulation.findUpgradeProblem(idOn(simulation, A), 0)).toBe('motes');
    expect(simulation.findUpgradeProblem(idOn(simulation, A), 1)).toBe('gone');
  });

  it.each([
    ['crescent', 'lantern'],
    ['lantern', 'crescent'],
  ] as const)('keeps all levels when towers merge (%s and %s)', (first, second) => {
    const simulation = createSimulation(1, { motes: RICH });
    simulation.send(place(first, A));
    simulation.send(place(second, B));
    simulation.step();
    const moon = first === 'crescent' ? A : B;
    upgrade(simulation, moon);
    upgrade(simulation, moon);
    upgrade(simulation, moon === A ? B : A);
    simulation.send({ type: 'merge-towers', towers: [idOn(simulation, B), idOn(simulation, A)] });
    simulation.step();
    expect(levelsOn(simulation, A)).toEqual([['sun', 2], ['moon', 3]]);
    upgrade(simulation, B, 0);
    expect(levelsOn(simulation, A)).toEqual([['sun', 3], ['moon', 3]]);
  });

  it('gives the same tower, whether the parts are upgraded before or after merging', () => {
    const health = (before: boolean): number => {
      const simulation = createSimulation(1, { motes: RICH, waves: [practice('hollow', 2)] });
      simulation.send(place('thorn', A));
      simulation.send(place('thorn', B));
      simulation.step();
      if (before) upgrade(simulation, B);
      simulation.send({ type: 'merge-towers', towers: [idOn(simulation, A), idOn(simulation, B)] });
      simulation.step();
      if (!before) upgrade(simulation, B, 1);
      else simulation.step();
      simulation.send({ type: 'start-wave' });
      run(simulation, 9);
      return simulation.state.enemies.reduce((sum, enemy) => sum + enemy.health, 0);
    };
    expect(health(true)).toBe(health(false));
  });

  it('makes every tower stronger with every level of every part', () => {
    /** Everything about a tower that should grow, as one list. */
    const strengths = (kind: TowerKind, parts: readonly Part[]): readonly number[] => {
      const { shots = [], thorns, pollen, heat } = statsOf(kind, parts);
      return [
        ...shots.flatMap(({ damage, burn, rise }) => [damage, burn?.damage ?? 0, rise ?? 0]),
        ...(thorns ? [thorns.damage, 1 - thorns.pace, thorns.burn?.damage ?? 0, thorns.grip?.seconds ?? 0] : []),
        ...(pollen ? [pollen.seconds, pollen.rise] : []),
        heat?.damage ?? 0,
      ];
    };
    for (const kind of towerKinds) {
      const fresh = towers[kind].parts.map((element): Part => ({ element, level: 1 }));
      expect(statsOf(kind, fresh)).toEqual(towers[kind]);
      fresh.forEach((part, index) => {
        let before = strengths(kind, fresh);
        for (let level = 2; level <= HIGHEST_LEVEL; level += 1) {
          const after = strengths(kind, fresh.with(index, { ...part, level }));
          expect(after.every((value, at) => value >= (before[at] ?? 0))).toBe(true);
          expect(after.some((value, at) => value > (before[at] ?? 0))).toBe(true);
          before = after;
        }
      });
      const { thorns } = statsOf(kind, fresh.map((part) => ({ ...part, level: HIGHEST_LEVEL })));
      if (thorns) expect(thorns.pace).toBeGreaterThan(0.2);
    }
  });

  it('upgrades the Sun of an Eclipse for its fire, and the Moon for its growth', () => {
    const [plain, sun, moon] = [[1, 1], [3, 1], [1, 3]].map(([a = 1, b = 1]) =>
      statsOf('eclipse', [{ element: 'sun', level: a }, { element: 'moon', level: b }]).shots,
    );
    expect(sun?.[0]?.burn?.damage).toBeGreaterThan(plain?.[0]?.burn?.damage ?? 0);
    expect(sun?.[1]?.rise).toBe(plain?.[1]?.rise);
    expect(moon?.[0]?.burn?.damage).toBe(plain?.[0]?.burn?.damage);
    expect(moon?.[1]?.rise).toBeGreaterThan(plain?.[1]?.rise ?? 0);
  });
});

describe('waves', () => {
  it('waits until the players start it', () => {
    const simulation = createSimulation(1);
    run(simulation, 60);
    expect(simulation.state).toMatchObject({ phase: 'building', wave: 1, enemies: [] });
    simulation.send({ type: 'start-wave' });
    run(simulation, 1);
    expect(simulation.state.phase).toBe('wave');
    expect(simulation.state.enemies.length).toBeGreaterThan(0);
  });

  it('walks enemies along the path at their speed', () => {
    const simulation = createSimulation(3);
    const path = createPath(gladeMap.path);
    simulation.send({ type: 'start-wave' });
    run(simulation, 10);
    const [first] = simulation.state.enemies;
    expect(first?.distance).toBeGreaterThan(enemies.hollow.speed * 9);
    expect(first?.distance).toBeLessThan(enemies.hollow.speed * 11);
    for (const { x, z } of simulation.state.enemies) {
      expect(path.distanceTo(x, z)).toBeLessThan(gladeMap.pathWidth / 2);
    }
  });

  it('puts out the Witchlight when nobody defends it', () => {
    const events: GameEvent['type'][] = [];
    const simulation = createSimulation(1, { onEvent: ({ type }) => events.push(type) });
    const { state } = simulation;
    run(simulation, 1800, () => {
      if (state.phase === 'building') simulation.send({ type: 'start-wave' });
      return state.phase === 'lost';
    });
    expect(state).toMatchObject({ phase: 'lost', light: 0 });
    expect(events.filter((type) => type === 'light-hurt')).toHaveLength(FULL_LIGHT);
    expect(events.at(-1)).toBe('lost');
  });

  it('pays for every enemy that falls', () => {
    const wave: Wave = { strength: 0.1, bonus: 7, groups: [{ enemy: 'hound', count: 2, gap: 1, delay: 0 }] };
    const simulation = createSimulation(1, { waves: [wave] });
    simulation.send(place('lantern', A));
    simulation.send({ type: 'start-wave' });
    run(simulation, 60, () => simulation.state.phase === 'won');
    expect(simulation.state).toMatchObject({ phase: 'won', light: FULL_LIGHT, enemies: [] });
    expect(simulation.state.motes).toBe(START_MOTES - towers.lantern.cost + 2 * enemies.hound.motes + 7);
  });
});

describe('elements', () => {
  it('Sun sets enemies on fire', () => {
    const { simulation, events } = watch('lantern');
    run(simulation, 20, () => simulation.state.enemies.some(({ burning }) => burning > 0));
    expect(events.some(({ type }) => type === 'shot-landed')).toBe(true);
    const [target] = simulation.state.enemies.filter(({ burning }) => burning > 0);
    const before = target?.health ?? 0;
    run(simulation, 0.5);
    expect(target?.health).toBeLessThan(before);
  });

  it('Nature slows and scratches everything that comes close', () => {
    const { simulation, events } = watch('thorn');
    const free = createSimulation(1, { waves: [practice('hollow', 3)] });
    free.send({ type: 'start-wave' });
    run(simulation, 8);
    run(free, 8);
    const struck = events.flatMap((event) => (event.type === 'tower-struck' ? [event.enemies.length] : []));
    expect(Math.max(...struck)).toBeGreaterThan(1);
    expect(simulation.state.enemies[0]?.distance).toBeLessThan((free.state.enemies[0]?.distance ?? 0) - 1);
  });

  it('Moon gets stronger with every wave', () => {
    const damageIn = (wave: number): number => {
      const waves = Array.from({ length: wave }, (_, index) =>
        index < wave - 1 ? { ...practice('hound', 0), groups: [] } : practice('hollow', 1),
      );
      const { simulation, events } = watch('crescent', { waves });
      run(simulation, 60, () => {
        if (simulation.state.phase === 'building') simulation.send({ type: 'start-wave' });
        return events.some(({ type }) => type === 'shot-landed');
      });
      const [enemy] = simulation.state.enemies;
      return (enemy?.fullHealth ?? 0) - (enemy?.health ?? 0);
    };
    expect(damageIn(1)).toBeGreaterThan(0);
    expect(damageIn(4)).toBeGreaterThan(damageIn(1) * 1.3);
  });

  it('a Midsummer Lamp also hurts what is close to its target', () => {
    const wave: Wave = { strength: 100, bonus: 0, groups: [{ enemy: 'hollow', count: 6, gap: 0.2, delay: 0 }] };
    const { simulation, events } = watch('midsummer-lamp', { waves: [wave] });
    run(simulation, 12);
    const hits = events.flatMap((event) => (event.type === 'shot-landed' ? [event.enemies.length] : []));
    expect(Math.max(...hits)).toBeGreaterThan(1);
  });

  it('an Eclipse takes its two beams in turns, and they are there at once', () => {
    const { simulation, events } = watch('eclipse');
    run(simulation, 10);
    const turns = events.flatMap((event) => (event.type === 'tower-fired' ? [event.shot.turn] : []));
    expect(turns.slice(0, 4)).toEqual([0, 1, 0, 1]);
    expect(simulation.state.shots.length).toBeLessThanOrEqual(1);
  });

  it('a Nightbloom puts enemies to sleep, but not over and over', () => {
    const { simulation, events } = watch('nightbloom', { waves: [practice('hollow', 1)] });
    run(simulation, 20, () => events.some(({ type }) => type === 'tower-bloomed'));
    const [enemy] = simulation.state.enemies;
    const { distance = 0, sleeping = 0 } = enemy ?? {};
    expect(sleeping).toBeGreaterThan(0);
    run(simulation, sleeping / 2);
    expect(enemy?.distance).toBe(distance);
    run(simulation, sleeping / 2 + 0.1);
    expect(enemy?.distance).toBeGreaterThan(distance);
    const blooms = (): number => events.filter(({ type }) => type === 'tower-bloomed').length;
    run(simulation, AWAKE_SECONDS - 0.3);
    expect(blooms()).toBe(1);
  });
});

describe('tricks of the bigger towers', () => {
  /** Enemies that walk close behind each other. */
  const crowd = (count: number): Wave => ({ strength: 100, bonus: 0, groups: [{ enemy: 'hollow', count, gap: 0.3, delay: 0 }] });
  type Named<Type extends GameEvent['type']> = Extract<GameEvent, { type: Type }>;
  const only = <Type extends GameEvent['type']>(events: readonly GameEvent[], type: Type): readonly Named<Type>[] =>
    events.filter((event): event is Named<Type> => event.type === type);

  it('a Bonfire King throws three comets at once, at three enemies', () => {
    const { simulation, events } = watch('bonfire-king', { waves: [crowd(6)] });
    run(simulation, 9);
    const fired = only(events, 'tower-fired');
    expect(fired.length).toBeGreaterThan(5);
    expect(fired.length % 3).toBe(0);
    /** How many enemies the three comets of every volley are for. */
    const targets = fired.flatMap((_, index) =>
      index % 3 === 0 ? [new Set(fired.slice(index, index + 3).map(({ shot }) => (shot as { targetId?: number }).targetId)).size] : [],
    );
    expect(Math.max(...targets)).toBe(3);
  });

  it('the blade of a Full Moon jumps to enemies it has not hit yet, and gets weaker', () => {
    const { simulation, events } = watch('full-moon', { waves: [crowd(6)] });
    run(simulation, 12);
    const jumps = only(events, 'shot-jumped');
    expect(jumps.length).toBeGreaterThan(2);
    const shots = only(events, 'tower-fired').length;
    expect(jumps.length).toBeLessThanOrEqual(shots * 2);
    const landed = only(events, 'shot-landed');
    for (const { shot, from } of jumps) {
      const next = landed.find((event) => event.shot.id === shot.id)?.enemies[0];
      if (next) expect(next.id).not.toBe(from.id);
    }
  });

  it('every third bite of a Briar Beast holds everything in range', () => {
    const { simulation, events } = watch('briar-beast', { waves: [crowd(5)] });
    run(simulation, 60, () => only(events, 'tower-struck').some(({ grips }) => grips));
    const strikes = only(events, 'tower-struck');
    expect(strikes.map(({ grips }) => grips)).toEqual([false, false, true]);
    const [caught] = strikes.at(-1)?.enemies ?? [];
    const { distance = 0, held = 0 } = caught ?? {};
    expect(held).toBeGreaterThan(0);
    run(simulation, held / 2);
    expect(caught?.distance).toBe(distance);
    run(simulation, held / 2 + 0.2);
    expect(caught?.distance).toBeGreaterThan(distance);
  });

  it('everything close to a Captured Sun burns, before anything has hit it', () => {
    const { simulation, events } = watch('captured-sun', { waves: [crowd(3)] });
    run(simulation, 30, () => simulation.state.enemies.some(({ burning }) => burning > 0));
    expect(simulation.state.enemies.some(({ burning }) => burning > 0)).toBe(true);
    expect(only(events, 'shot-landed')).toHaveLength(0);
  });

  it('a Twilight Garden hurts sleeping enemies more', () => {
    const { simulation, events } = watch('twilight-garden', { waves: [practice('hollow', 1)] });
    /** What a strike takes away from the enemy at once. */
    const lost: { asleep: boolean; damage: number }[] = [];
    let [seen, before] = [0, 0];
    run(simulation, 14, () => {
      const [enemy] = simulation.state.enemies;
      const strikes = only(events, 'tower-struck').length;
      const others = events.filter(({ type }) => type === 'shot-landed').length;
      if (enemy && strikes + others > seen && strikes > 0) lost.push({ asleep: enemy.sleeping > 0, damage: before - enemy.health });
      seen = strikes + others;
      before = enemy?.health ?? 0;
      return false;
    });
    const least = (asleep: boolean): number => Math.min(...lost.filter((hit) => hit.asleep === asleep).map(({ damage }) => damage));
    expect(least(true)).toBeGreaterThan(least(false) * 1.3);
  });

  it('a garden shoots, strikes and blooms without waiting for one another', () => {
    const { simulation, events } = watch('silver-garden', { waves: [crowd(8)] });
    run(simulation, 14);
    const { shots, thorns } = towers['silver-garden'];
    const fired = only(events, 'tower-fired').length;
    const struck = only(events, 'tower-struck').length;
    expect(only(events, 'tower-bloomed').length).toBeGreaterThan(0);
    expect(fired / struck).toBeCloseTo((thorns?.reload ?? 0) / (shots?.[0]?.reload ?? 1), 0);
  });
});

describe('restart', () => {
  it('starts the night over', () => {
    const simulation = createSimulation(1);
    simulation.send(place('lantern', A));
    simulation.send({ type: 'start-wave' });
    run(simulation, 60);
    simulation.send({ type: 'restart' });
    simulation.step();
    expect(simulation.state).toMatchObject({
      phase: 'building',
      wave: 1,
      light: FULL_LIGHT,
      motes: START_MOTES,
      enemies: [],
      towers: [],
      shots: [],
    });
  });
});
