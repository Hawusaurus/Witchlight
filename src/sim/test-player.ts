import { type TowerKind, towers as towerData } from './data/towers';
import { distanceBetween } from './geometry';
import { gladeMap } from './maps/glade';
import { createPath } from './path';
import { createSimulation, type Simulation, STEP_SECONDS, type SimulationOptions } from './simulation';
import { listSquares } from './squares';
import type { Enemy, SimulationState } from './state';

/** One thing a computer player saves up for. */
export type Wish =
  | { readonly build: TowerKind; readonly on: number }
  /** Merges the towers on these two squares. */
  | { readonly merge: readonly [number, number] }
  /** Upgrades this part of the tower on a square. */
  | { readonly upgrade: number; readonly part: number };

const HOUR = 3600 / STEP_SECONDS;
const path = createPath(gladeMap.path);
const squares = listSquares(gladeMap);

/** How much of the path a tower sees from here, in tiles. */
function viewFrom(square: number, range: number): number {
  const spot = squares[square];
  let view = 0;
  for (let along = 0; spot && along < path.length; along += 0.25) {
    if (distanceBetween(path.at(along), spot) <= range) view += 0.25;
  }
  return view;
}

/** All squares, the ones where this tower sees the most of the path first. */
export function rankSquares(kind: TowerKind): readonly number[] {
  const { range } = towerData[kind];
  const view = new Map(squares.map(({ id }) => [id, viewFrom(id, range)]));
  return squares.map(({ id }) => id).sort((a, b) => (view.get(b) ?? 0) - (view.get(a) ?? 0) || a - b);
}

/** Pairs of neighbouring squares, two for every plot, the best view first. */
export function rankPairs(range: number): readonly (readonly [number, number])[] {
  const pairs = gladeMap.plots.flatMap((_, plot) => [[plot * 4, plot * 4 + 1] as const, [plot * 4 + 2, plot * 4 + 3] as const]);
  const view = ([a, b]: readonly [number, number]): number => viewFrom(a, range) + viewFrom(b, range);
  return pairs.sort((a, b) => view(b) - view(a) || a[0] - b[0]);
}

/** Enemies this close together count as a crowd, in tiles. */
const CROWD = 2.3;

/** Casts every spell as soon as it is ready, on the largest crowd that a tower can reach. */
function castSpells({ state, send, findSpellProblem }: Simulation): void {
  state.heroes.forEach(({ wait }, hero) => {
    if (wait > 0 || state.phase !== 'wave') return;
    const isReached = (enemy: Enemy): boolean =>
      state.towers.some((tower) => distanceBetween(tower, enemy) <= towerData[tower.kind].range);
    const crowdAt = (enemy: Enemy): number => state.enemies.filter((other) => distanceBetween(other, enemy) <= CROWD).length;
    const [best] = state.enemies
      .filter(isReached)
      .map((enemy) => ({ enemy, crowd: crowdAt(enemy) }))
      .sort((a, b) => b.crowd - a.crowd || b.enemy.distance - a.enemy.distance);
    if (!best || best.crowd < 2) return;
    const { x, z } = best.enemy;
    if (!findSpellProblem(hero, x, z)) send({ type: 'cast-spell', hero, x, z });
  });
}

/**
 * Plays a whole night. The player fulfils one wish after the other, skips what
 * is not possible, and starts every wave at once.
 */
export function playNight(
  seed: number,
  wishes: readonly Wish[],
  options: SimulationOptions = {},
  onWave?: (state: SimulationState) => void,
): SimulationState {
  const simulation = createSimulation(seed, options);
  const { state } = simulation;
  const towerOn = (square: number): number => state.towers.find(({ squares: own }) => own.includes(square))?.id ?? -1;
  let next = 0;

  for (let step = 0; step < HOUR && state.phase !== 'won' && state.phase !== 'lost'; step += 1) {
    for (let wish = wishes[next]; wish; wish = wishes[next]) {
      const pair = 'merge' in wish ? ([towerOn(wish.merge[0]), towerOn(wish.merge[1])] as const) : undefined;
      const problem =
        'build' in wish
          ? simulation.findPlacementProblem(wish.build, wish.on)
          : 'upgrade' in wish
            ? simulation.findUpgradeProblem(towerOn(wish.upgrade), wish.part)
            : simulation.findMergeProblem(pair?.[0] ?? -1, pair?.[1] ?? -1);
      if (problem === 'motes') break;
      next += 1;
      if (problem) continue;
      if ('build' in wish) simulation.send({ type: 'place-tower', tower: wish.build, square: wish.on });
      else if ('upgrade' in wish) simulation.send({ type: 'upgrade-part', tower: towerOn(wish.upgrade), part: wish.part });
      else if (pair) simulation.send({ type: 'merge-towers', towers: pair });
      break;
    }
    if (state.phase === 'building') {
      onWave?.(state);
      simulation.send({ type: 'start-wave' });
    }
    castSpells(simulation);
    simulation.step();
  }
  return state;
}
