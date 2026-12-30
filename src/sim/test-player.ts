import { type TowerKind, towers as towerData } from './data/towers';
import { distanceBetween } from './geometry';
import { gladeMap, type GroundPoint } from './maps/glade';
import { createPath } from './path';
import { createSimulation, STEP_SECONDS, type SimulationOptions } from './simulation';
import type { SimulationState } from './state';

/** One thing a computer player saves up for. */
export type Wish =
  | { readonly build: TowerKind; readonly at: GroundPoint }
  /** Binds the towers at these two spots. */
  | { readonly bind: readonly [GroundPoint, GroundPoint] };

const HOUR = 3600 / STEP_SECONDS;
const path = createPath(gladeMap.path);

/** Every spot where a tower can stand, the ones that see the most of the path first. */
export function findSpots(kind: TowerKind): readonly GroundPoint[] {
  const simulation = createSimulation(1);
  const spots: (GroundPoint & { readonly view: number })[] = [];
  for (let x = -22; x <= 22; x += 1) {
    for (let z = -13; z <= 13; z += 1) {
      if (simulation.findPlacementProblem(kind, x, z)) continue;
      let view = 0;
      for (let along = 0; along < path.length; along += 0.5) {
        if (distanceBetween(path.at(along), { x, z }) <= towerData[kind].range) view += 1;
      }
      spots.push({ x, z, view });
    }
  }
  return spots.sort((a, b) => b.view - a.view);
}

/** Two spots on both sides of the path, this far along it. */
export function acrossPath(along: number): readonly [GroundPoint, GroundPoint] {
  const { x, z, dirX, dirZ } = path.at(along);
  const away = gladeMap.pathWidth / 2 + 1.1;
  return [
    { x: x - dirZ * away, z: z + dirX * away },
    { x: x + dirZ * away, z: z - dirX * away },
  ];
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
  const towerAt = (spot: GroundPoint): number =>
    state.towers.find((tower) => distanceBetween(tower, spot) < 0.01)?.id ?? -1;
  let next = 0;

  for (let step = 0; step < HOUR && state.phase !== 'won' && state.phase !== 'lost'; step += 1) {
    for (let wish = wishes[next]; wish; wish = wishes[next]) {
      const problem =
        'build' in wish
          ? simulation.findPlacementProblem(wish.build, wish.at.x, wish.at.z)
          : simulation.findBindingProblem(towerAt(wish.bind[0]), towerAt(wish.bind[1]));
      if (problem === 'motes') break;
      next += 1;
      if (problem) continue;
      if ('build' in wish) simulation.send({ type: 'place-tower', tower: wish.build, x: wish.at.x, z: wish.at.z });
      else simulation.send({ type: 'bind-towers', from: towerAt(wish.bind[0]), to: towerAt(wish.bind[1]) });
      break;
    }
    if (state.phase === 'building') {
      onWave?.(state);
      simulation.send({ type: 'start-wave' });
    }
    simulation.step();
  }
  return state;
}
