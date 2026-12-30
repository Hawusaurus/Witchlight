import { classNames, type HeroChoice, raceNames } from './data/heroes';
import { HIGHEST_LEVEL } from './data/levels';
import { type Element, type TowerKind, towerKinds, towers as towerData } from './data/towers';
import { distanceBetween } from './geometry';
import { gladeMap, type GroundPoint } from './maps/glade';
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
function viewFrom(spot: GroundPoint | undefined, range: number): number {
  let view = 0;
  for (let along = 0; spot && along < path.length; along += 0.25) {
    if (distanceBetween(path.at(along), spot) <= range) view += 0.25;
  }
  return view;
}

/** All squares, the ones where this tower sees the most of the path first. */
export function rankSquares(kind: TowerKind): readonly number[] {
  const { range } = towerData[kind];
  const view = new Map(squares.map((square) => [square.id, viewFrom(square, range)]));
  return squares.map(({ id }) => id).sort((a, b) => (view.get(b) ?? 0) - (view.get(a) ?? 0) || a - b);
}

/** Pairs of neighbouring squares, two for every plot, the best view first. */
export function rankPairs(range: number): readonly (readonly [number, number])[] {
  const pairs = gladeMap.plots.flatMap((_, plot) => [[plot * 4, plot * 4 + 1] as const, [plot * 4 + 2, plot * 4 + 3] as const]);
  const view = ([a, b]: readonly [number, number]): number => viewFrom(squares[a], range) + viewFrom(squares[b], range);
  return pairs.sort((a, b) => view(b) - view(a) || a[0] - b[0]);
}

/** All plots, the ones where a tower on the whole plot sees the most of the path first. */
export function rankPlots(range: number): readonly number[] {
  const views = gladeMap.plots.map(({ x, z }) => viewFrom({ x: x + 1, z: z + 1 }, range));
  return views.map((_, plot) => plot).sort((a, b) => (views[b] ?? 0) - (views[a] ?? 0) || a - b);
}

/** The plots where towers see a good part of the path, leaving out this share of the best ones. */
export function plotsFrom(share: number): readonly number[] {
  const plots = rankPlots(4.5);
  return plots.slice(Math.floor(plots.length * share));
}

/** All towers with this many parts. */
export const kindsOf = (parts: number): readonly TowerKind[] => towerKinds.filter((kind) => towerData[kind].parts.length === parts);
/** Players take turns through these towers, in another order every night. */
export const mix = (kinds: readonly TowerKind[], night: number) => (index: number): TowerKind =>
  kinds[(index * 3 + night * 2) % kinds.length] ?? 'lantern';
/** All nine of them. */
export const heroes: readonly HeroChoice[] = raceNames.flatMap((race) => classNames.map((heroClass) => ({ race, heroClass })));

/**
 * Builds one merged tower on each of these plots: first pairs, then the whole towers, then their upgrades.
 * Players start on `together` plots at once. The best ones finish one tower after the other.
 */
export function growTowers(
  plots: readonly number[],
  choose: (index: number) => TowerKind,
  isUpgraded: boolean,
  together = 3,
): readonly Wish[] {
  const singleOf = (element: Element): TowerKind =>
    towerKinds.find((kind) => towerData[kind].parts.length === 1 && towerData[kind].parts[0] === element) ?? 'lantern';
  /** Adds the parts from `first` to `last` and merges each with the tower that is already there. */
  const grow = (index: number, first: number, last: number): readonly Wish[] =>
    towerData[choose(index)].parts.slice(first, last).flatMap((element, offset): readonly Wish[] => {
      const [part, corner] = [first + offset, (plots[index] ?? 0) * 4];
      const build: Wish = { build: singleOf(element), on: corner + part };
      // The third part stands below the first one, and the fourth one below the second.
      return part === 0 ? [build] : [build, { merge: [corner + (part === 3 ? 1 : 0), corner + part] }];
    });
  const upgrade = (index: number): readonly Wish[] =>
    Array.from({ length: isUpgraded ? HIGHEST_LEVEL - 1 : 0 }).flatMap(() =>
      towerData[choose(index)].parts.map((_, part): Wish => ({ upgrade: (plots[index] ?? 0) * 4, part })),
    );
  const [first, rest] = [plots.slice(0, together).map((_, index) => index), plots.slice(together)];
  return [
    ...first.flatMap((index) => grow(index, 0, 2)),
    ...first.flatMap((index) => grow(index, 2, 4)),
    ...first.flatMap(upgrade),
    ...rest.flatMap((_, offset) => [...grow(together + offset, 0, 4), ...upgrade(together + offset)]),
  ];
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
