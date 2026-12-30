import { describe, expect, it } from 'vitest';
import { bindings } from './data/bindings';
import { enemies, type EnemyKind } from './data/enemies';
import { towers } from './data/towers';
import type { Wave } from './data/waves';
import { gladeMap } from './maps/glade';
import { createPath } from './path';
import {
  BINDING_GROWTH_SECONDS,
  createSimulation,
  FULL_LIGHT,
  type Simulation,
  type SimulationOptions,
  START_MOTES,
  STEP_SECONDS,
} from './simulation';
import type { Command, GameEvent } from './state';
import { acrossPath, findSpots, playNight, type Wish } from './test-player';

const MINUTE = 60 / STEP_SECONDS;
/** Beside the first bend of the path. */
const SPOT = { x: -11, z: 0 };
const place = (x: number, z: number): Command => ({ type: 'place-tower', tower: 'lantern', x, z });

function run(simulation: Simulation, steps: number, until?: () => boolean): void {
  for (let i = 0; i < steps && !until?.(); i += 1) simulation.step();
}

/** A quiet stretch of the path, and one spot on each side of it. */
const CROSSING = 22;
const [LEFT, RIGHT] = acrossPath(CROSSING);

/** A wave of enemies that are too strong to fall. */
const practice = (enemy: EnemyKind, count: number): Wave => ({
  strength: 100,
  bonus: 0,
  groups: [{ enemy, count, gap: 1, delay: 0 }],
});

/** A simulation with a Lantern and a Thorn on both sides of the path, and the motes to bind them. */
function createPair(options: SimulationOptions = {}): Simulation {
  const simulation = createSimulation(1, { motes: 1000, ...options });
  simulation.send({ type: 'place-tower', tower: 'lantern', ...LEFT });
  simulation.send({ type: 'place-tower', tower: 'thorn', ...RIGHT });
  simulation.step();
  return simulation;
}
const idsOf = ({ state }: Simulation): readonly [number, number] => {
  const [a, b] = state.towers;
  return [a?.id ?? -1, b?.id ?? -1];
};

describe('building', () => {
  it('places a tower for its price', () => {
    const simulation = createSimulation(1);
    simulation.send(place(SPOT.x, SPOT.z));
    expect(simulation.state.towers).toHaveLength(0);
    simulation.step();
    expect(simulation.state.towers).toMatchObject([{ kind: 'lantern', ...SPOT }]);
    expect(simulation.state.motes).toBe(START_MOTES - towers.lantern.cost);
  });

  it('explains why a tower cannot stand somewhere', () => {
    const simulation = createSimulation(1);
    const problem = (x: number, z: number) => simulation.findPlacementProblem('lantern', x, z);
    const onPath = createPath(gladeMap.path).at(30);
    expect(problem(SPOT.x, SPOT.z)).toBeUndefined();
    expect(problem(onPath.x, onPath.z)).toBe('path');
    expect(problem(gladeMap.witchlight.x, gladeMap.witchlight.z)).toBe('altar');
    expect(problem(0, 13)).toBe('forest');
    simulation.send(place(SPOT.x, SPOT.z));
    simulation.step();
    expect(problem(SPOT.x + 1, SPOT.z)).toBe('tower');
  });

  it('refuses towers nobody can pay for', () => {
    const simulation = createSimulation(1);
    const spots = [SPOT, { x: 0, z: 0 }, { x: 5, z: -4 }, { x: 5, z: 2 }];
    for (const { x, z } of spots) simulation.send(place(x, z));
    simulation.step();
    expect(simulation.state.towers).toHaveLength(Math.floor(START_MOTES / towers.lantern.cost));
    expect(simulation.state.motes).toBeGreaterThanOrEqual(0);
  });
});

describe('waves', () => {
  it('waits until the players start it', () => {
    const simulation = createSimulation(1);
    run(simulation, MINUTE);
    expect(simulation.state).toMatchObject({ phase: 'building', wave: 1, enemies: [] });
    simulation.send({ type: 'start-wave' });
    run(simulation, 10);
    expect(simulation.state.phase).toBe('wave');
    expect(simulation.state.enemies.length).toBeGreaterThan(0);
  });

  it('walks enemies along the path at their speed', () => {
    const simulation = createSimulation(3);
    const path = createPath(gladeMap.path);
    simulation.send({ type: 'start-wave' });
    run(simulation, 10 / STEP_SECONDS);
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
    run(simulation, 30 * MINUTE, () => {
      if (state.phase === 'building') simulation.send({ type: 'start-wave' });
      return state.phase === 'lost';
    });
    expect(state).toMatchObject({ phase: 'lost', light: 0 });
    expect(events.filter((type) => type === 'light-hurt')).toHaveLength(FULL_LIGHT);
    expect(events.at(-1)).toBe('lost');
  });
});

describe('towers', () => {
  it('hit enemies in range and earn motes when they fall', () => {
    const fallen: GameEvent[] = [];
    const simulation = createSimulation(1, {
      waves: [{ strength: 1, bonus: 0, groups: [{ enemy: 'hound', count: 1, gap: 0, delay: 0 }] }],
      onEvent: (event) => event.type === 'enemy-fell' && fallen.push(event),
    });
    simulation.send(place(SPOT.x, SPOT.z));
    simulation.send({ type: 'start-wave' });
    run(simulation, 2 * MINUTE, () => simulation.state.phase === 'won');
    expect(fallen).toHaveLength(1);
    expect(simulation.state).toMatchObject({ phase: 'won', light: FULL_LIGHT, enemies: [], shots: [] });
    expect(simulation.state.motes).toBe(START_MOTES - towers.lantern.cost + enemies.hound.motes);
  });
});

describe('the Thorn', () => {
  it('scratches everything that comes close, and slows it down', () => {
    const struck: number[] = [];
    const walk = (tower: Command | undefined) => {
      const simulation = createSimulation(1, {
        waves: [practice('hollow', 3)],
        onEvent: (event) => event.type === 'tower-struck' && struck.push(event.enemies.length),
      });
      if (tower) simulation.send(tower);
      simulation.send({ type: 'start-wave' });
      run(simulation, 22 / STEP_SECONDS);
      return simulation.state.enemies[0];
    };
    const free = walk(undefined);
    const slowed = walk({ type: 'place-tower', tower: 'thorn', ...LEFT });
    expect(Math.max(...struck)).toBe(3);
    expect(slowed?.health).toBeLessThan(free?.health ?? 0);
    expect(slowed?.distance).toBeLessThan((free?.distance ?? 0) - 1);
  });
});

describe('binding', () => {
  it('ties a Thorn and a Lantern together, from either end', () => {
    for (const turned of [false, true]) {
      const simulation = createPair();
      const [lantern, thorn] = idsOf(simulation);
      const { motes } = simulation.state;
      simulation.send({ type: 'bind-towers', from: turned ? thorn : lantern, to: turned ? lantern : thorn });
      simulation.step();
      expect(simulation.state.bindings).toMatchObject([{ kind: 'brambles', towers: [{ id: thorn }, { id: lantern }] }]);
      expect(simulation.state.motes).toBe(motes - bindings.brambles.cost);
    }
  });

  it('explains why towers cannot be bound', () => {
    const problemOf = (first: Command, second: Command, motes = 1000) => {
      const simulation = createSimulation(1, { motes });
      simulation.send(first);
      simulation.send(second);
      simulation.step();
      expect(simulation.state.towers).toHaveLength(2);
      return simulation.findBindingProblem(...idsOf(simulation));
    };
    const build = (tower: 'lantern' | 'thorn', { x, z }: { x: number; z: number }): Command => ({
      type: 'place-tower',
      tower,
      x,
      z,
    });
    const far = acrossPath(34);
    expect(problemOf(build('lantern', LEFT), build('thorn', RIGHT))).toBeUndefined();
    expect(problemOf(build('lantern', LEFT), build('lantern', RIGHT))).toBe('kind');
    expect(problemOf(build('lantern', LEFT), build('thorn', far[1]))).toBe('far');
    expect(problemOf(build('lantern', LEFT), build('thorn', acrossPath(CROSSING + 2.5)[0]))).toBe('path');
    expect(problemOf(build('lantern', LEFT), build('thorn', RIGHT), 120)).toBe('motes');
  });

  it('ties every tower only once', () => {
    const simulation = createPair();
    const [lantern, thorn] = idsOf(simulation);
    simulation.send({ type: 'bind-towers', from: lantern, to: thorn });
    simulation.send({ type: 'bind-towers', from: thorn, to: lantern });
    simulation.step();
    expect(simulation.state.bindings).toHaveLength(1);
    expect(simulation.findBindingProblem(lantern, thorn)).toBe('bound');
  });

  it('burns and slows everything that pushes through the brambles', () => {
    const waves = [practice('hollow', 1)];
    const walk = (bound: boolean) => {
      const simulation = createPair({ waves });
      const [from, to] = idsOf(simulation);
      if (bound) simulation.send({ type: 'bind-towers', from, to });
      run(simulation, BINDING_GROWTH_SECONDS / STEP_SECONDS + 2);
      simulation.send({ type: 'start-wave' });
      let burned = 0;
      let steps = 0;
      run(simulation, MINUTE, () => {
        const [enemy] = simulation.state.enemies;
        if (enemy && enemy.burning > 0) burned += STEP_SECONDS;
        steps += 1;
        return (enemy?.distance ?? 0) > CROSSING + 8;
      });
      return { burned, steps, health: simulation.state.enemies[0]?.health ?? 0 };
    };
    const [free, caught] = [walk(false), walk(true)];
    const { wall } = bindings.brambles;
    expect(free.burned).toBe(0);
    expect(caught.burned).toBeGreaterThan(wall.afterburn);
    expect(caught.steps).toBeGreaterThan(free.steps);
    expect(free.health - caught.health).toBeGreaterThan(wall.burn * wall.afterburn);
  });
});

describe('restart', () => {
  it('starts the night over', () => {
    const simulation = createSimulation(1);
    simulation.send(place(SPOT.x, SPOT.z));
    simulation.send({ type: 'start-wave' });
    run(simulation, MINUTE);
    simulation.send({ type: 'restart' });
    simulation.step();
    expect(simulation.state).toMatchObject({
      phase: 'building',
      wave: 1,
      light: FULL_LIGHT,
      motes: START_MOTES,
      enemies: [],
      towers: [],
      bindings: [],
      shots: [],
    });
  });
});

describe('fairness of the night', () => {
  const spots = findSpots('lantern');
  /** Builds Lanterns only, on the spots from this share of the ranking on. */
  const lanterns = (from: number): readonly Wish[] =>
    spots.slice(Math.floor(spots.length * from)).map((at) => ({ build: 'lantern', at }));
  const bound: readonly Wish[] = [
    { build: 'lantern', at: LEFT },
    { build: 'thorn', at: RIGHT },
    { bind: [LEFT, RIGHT] },
  ];

  it('always goes the same way for the same seed and commands', () => {
    const night = () => JSON.stringify(playNight(7, [...bound, ...lanterns(0.3)]));
    expect(night()).toBe(night());
  });

  it.each([1, 2, 3])('can be won with well placed Lanterns, but not without a loss (seed %i)', (seed) => {
    const { phase, light } = playNight(seed, lanterns(0));
    expect(phase).toBe('won');
    expect(light).toBeLessThan(FULL_LIGHT);
  });

  it.each([1, 2, 3])('is lost with so-so Lanterns, and won when one of them is bound (seed %i)', (seed) => {
    expect(playNight(seed, lanterns(0.35)).phase).toBe('lost');
    expect(playNight(seed, [...bound, ...lanterns(0.35)]).phase).toBe('won');
  });
});
