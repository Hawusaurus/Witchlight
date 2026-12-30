import { describe, expect, it } from 'vitest';
import { enemies } from './data/enemies';
import { towers } from './data/towers';
import { gladeMap } from './maps/glade';
import { createPath } from './path';
import {
  type Command,
  createSimulation,
  FULL_LIGHT,
  type GameEvent,
  type Simulation,
  START_MOTES,
  STEP_SECONDS,
} from './simulation';

const MINUTE = 60 / STEP_SECONDS;
/** Beside the first bend of the path. */
const SPOT = { x: -11, z: 0 };
const place = (x: number, z: number): Command => ({ type: 'place-tower', tower: 'lantern', x, z });

function run(simulation: Simulation, steps: number, until?: () => boolean): void {
  for (let i = 0; i < steps && !until?.(); i += 1) simulation.step();
}

/** Plays a whole night and spends every mote on the spots that see the most of the path. */
function playNight(seed: number, choose: (rank: number, count: number) => boolean) {
  const simulation = createSimulation(seed);
  const { state } = simulation;
  const path = createPath(gladeMap.path);
  const { range, cost } = towers.lantern;
  const spots: { x: number; z: number; view: number }[] = [];
  for (let x = -22; x <= 22; x += 1) {
    for (let z = -13; z <= 13; z += 1) {
      let view = 0;
      for (let along = 0; along < path.length; along += 0.5) {
        const at = path.at(along);
        if (Math.hypot(at.x - x, at.z - z) <= range) view += 1;
      }
      if (!simulation.findPlacementProblem('lantern', x, z)) spots.push({ x, z, view });
    }
  }
  spots.sort((a, b) => b.view - a.view);
  const wanted = spots.filter((_, rank) => choose(rank, spots.length));
  run(simulation, 30 * MINUTE, () => {
    while (state.motes >= cost && state.phase !== 'won' && state.phase !== 'lost') {
      const spot = wanted.find(({ x, z }) => !simulation.findPlacementProblem('lantern', x, z));
      if (!spot) break;
      simulation.send(place(spot.x, spot.z));
      simulation.step();
    }
    if (state.phase === 'building') simulation.send({ type: 'start-wave' });
    return state.phase === 'won' || state.phase === 'lost';
  });
  return state;
}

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
      shots: [],
    });
  });
});

describe('fairness of the night', () => {
  it('always goes the same way for the same seed and commands', () => {
    const night = () => JSON.stringify(playNight(7, (rank) => rank % 3 === 0));
    expect(night()).toBe(night());
  });

  it.each([1, 2, 3])('can be won with well placed towers (seed %i)', (seed) => {
    expect(playNight(seed, () => true).phase).toBe('won');
  });

  it.each([1, 2, 3])('does not go by without a loss when the towers are only so-so (seed %i)', (seed) => {
    const { phase, light } = playNight(seed, (rank, count) => rank > count * 0.6);
    expect(phase).toBe('won');
    expect(light).toBeLessThan(FULL_LIGHT);
  });

  it.each([1, 2, 3])('is lost with badly placed towers (seed %i)', (seed) => {
    expect(playNight(seed, (rank, count) => rank > count * 0.8).phase).toBe('lost');
  });
});
