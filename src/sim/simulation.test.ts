import { describe, expect, it } from 'vitest';
import { enemies, type EnemyKind } from './data/enemies';
import { findMerge, type TowerKind, towerKinds, towers } from './data/towers';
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
import { playNight, rankPairs, rankSquares, type Wish } from './test-player';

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
  const singles: readonly TowerKind[] = towerKinds.filter((other) => towers[other].parts.length === 1);
  const pair = singles.flatMap((a) => singles.map((b) => [a, b] as const)).find(([a, b]) => findMerge(a, b) === kind);
  if (pair) mergePair(simulation, ...pair);
  else simulation.send(place(kind, A));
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
  it('has one tower for every pair of elements', () => {
    const singles = towerKinds.filter((kind) => towers[kind].parts.length === 1);
    const merged = singles.flatMap((a) => singles.map((b) => findMerge(a, b)));
    expect(merged).not.toContain(undefined);
    expect(new Set(merged).size).toBe(towerKinds.length - singles.length);
    for (const a of singles) for (const b of singles) expect(findMerge(a, b)).toBe(findMerge(b, a));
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

  it('stops at two parts for now', () => {
    const simulation = createSimulation(1, { motes: RICH });
    mergePair(simulation, 'lantern', 'lantern');
    simulation.send(place('thorn', C));
    simulation.step();
    expect(simulation.findMergeProblem(idOn(simulation, A), idOn(simulation, C))).toBe('kind');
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

describe('fairness of the night', () => {
  const singles: readonly TowerKind[] = ['lantern', 'thorn', 'crescent'];
  /** Builds single towers only, on the squares with the best view. */
  const only = (kind: TowerKind): readonly Wish[] => rankSquares(kind).map((on) => ({ build: kind, on }));
  /** Merges every pair, leaving out this share of the best spots. */
  const pairs = (from: number, choose: (index: number) => readonly [TowerKind, TowerKind]): readonly Wish[] => {
    const spots = rankPairs(4);
    return spots.slice(Math.floor(spots.length * from)).flatMap((merge, index) => {
      const [a, b] = choose(index);
      return [{ build: a, on: merge[0] }, { build: b, on: merge[1] }, { merge }];
    });
  };
  const everyMerge = singles.flatMap((a, index) => singles.slice(index).map((b) => [a, b] as const));
  const variety = (index: number) => everyMerge[index % everyMerge.length] ?? (['lantern', 'thorn'] as const);

  it('always goes the same way for the same seed and commands', () => {
    const night = () => JSON.stringify(playNight(7, pairs(0.3, variety)));
    expect(night()).toBe(night());
  });

  it.each(singles)('is lost with nothing but single towers (%s)', (kind) => {
    const { phase, wave } = playNight(1, only(kind));
    expect(phase).toBe('lost');
    expect(wave).toBeGreaterThanOrEqual(5);
  });

  it.each(everyMerge)('can be won with one kind of merge (%s and %s)', (a, b) => {
    expect(playNight(2, pairs(0, () => [a, b])).phase).toBe('won');
  });

  it.each([0, 0.35, 0.6])('can be won with all merges, without the best %f of the spots', (from) => {
    expect(playNight(3, pairs(from, variety)).phase).toBe('won');
  });
});
