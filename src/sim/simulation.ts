import { enemies as enemyData, type EnemyKind } from './data/enemies';
import { type TowerKind, towers as towerData } from './data/towers';
import { gladeWaves, type Wave } from './data/waves';
import { type GameMap, gladeMap } from './maps/glade';
import { createPath } from './path';
import { createRandom } from './random';

export const STEP_SECONDS = 1 / 30;

/** A new tower grows this long before it can fire. */
export const GROWTH_SECONDS = 0.9;

export const START_MOTES = 130;
export const FULL_LIGHT = 20;

/** Something that moves. The previous spot is where it was one step earlier. */
export interface Mover {
  readonly id: number;
  readonly x: number;
  readonly z: number;
  readonly previousX: number;
  readonly previousZ: number;
}

export interface Enemy extends Mover {
  readonly kind: EnemyKind;
  readonly health: number;
  readonly fullHealth: number;
  /** How far it has come along the path. */
  readonly distance: number;
  /** The direction it walks in. */
  readonly dirX: number;
  readonly dirZ: number;
}

export interface Tower {
  readonly id: number;
  readonly kind: TowerKind;
  readonly x: number;
  readonly z: number;
}

/** A burning light on its way to an enemy. */
export interface Shot extends Mover {
  readonly towerId: number;
  readonly targetId: number;
}

/**
 * - `building`: the dark waits until the players start the next wave.
 * - `wave`: enemies are on their way.
 * - `won`: the night is over.
 * - `lost`: the Witchlight has gone out.
 */
export type Phase = 'building' | 'wave' | 'won' | 'lost';

export interface SimulationState {
  readonly tick: number;
  readonly phase: Phase;
  /** The running wave, or the next one while building. Starts at 1. */
  readonly wave: number;
  readonly waveCount: number;
  /** What is left of the Witchlight. */
  readonly light: number;
  readonly fullLight: number;
  /** Motes of light, which pay for towers. */
  readonly motes: number;
  readonly enemies: readonly Enemy[];
  readonly towers: readonly Tower[];
  readonly shots: readonly Shot[];
}

/** The only way for players to change the game. */
export type Command =
  | { readonly type: 'place-tower'; readonly tower: TowerKind; readonly x: number; readonly z: number }
  | { readonly type: 'start-wave' }
  | { readonly type: 'restart' };

/** Why a tower cannot stand somewhere. */
export type PlacementProblem = 'path' | 'forest' | 'altar' | 'tower' | 'motes' | 'over';

/** Things that happen in a single step, for effects and sound. */
export type GameEvent =
  | { readonly type: 'tower-placed'; readonly tower: Tower }
  | { readonly type: 'tower-fired'; readonly tower: Tower; readonly shot: Shot }
  | { readonly type: 'enemy-hit'; readonly enemy: Enemy; readonly shot: Shot }
  | { readonly type: 'enemy-fell'; readonly enemy: Enemy }
  | { readonly type: 'light-hurt'; readonly enemy: Enemy }
  | { readonly type: 'wave-started' }
  | { readonly type: 'wave-survived' }
  | { readonly type: 'won' }
  | { readonly type: 'lost' }
  | { readonly type: 'restarted' };

export interface SimulationOptions {
  readonly map?: GameMap;
  readonly waves?: readonly Wave[];
  readonly onEvent?: (event: GameEvent) => void;
}

export interface Simulation {
  readonly state: SimulationState;
  /** Queues a command. It takes effect in the next step. */
  send(command: Command): void;
  /** Why this tower cannot be placed here, or undefined if it can. */
  findPlacementProblem(tower: TowerKind, x: number, z: number): PlacementProblem | undefined;
  /** Moves the game forward by STEP_SECONDS. */
  step(): void;
}

type Writable<T> = { -readonly [K in keyof T]: T[K] };
interface Walker extends Writable<Enemy> {
  /** Distance to the middle of the path, to the right of the walking direction. */
  readonly lane: number;
  readonly speed: number;
}
interface Shooter extends Tower {
  /** Seconds until the next shot. */
  wait: number;
}

/** How far from the middle of the path enemies walk at most. */
const WIDEST_LANE = 0.7;
/** Every enemy is up to this much faster or slower than its kind. */
const SPEED_SPREAD = 0.07;

const gap = (a: { x: number; z: number }, b: { x: number; z: number }): number =>
  Math.sqrt((a.x - b.x) ** 2 + (a.z - b.z) ** 2);

export function createSimulation(seed: number, options: SimulationOptions = {}): Simulation {
  const { map = gladeMap, waves = gladeWaves, onEvent } = options;
  const random = createRandom(seed);
  const path = createPath(map.path);
  /** Enemies reach the Witchlight at the edge of its altar. */
  const goal = path.length - map.altarRadius * 0.8;

  const walkers: Walker[] = [];
  const shooters: Shooter[] = [];
  const shots: Writable<Shot>[] = [];
  const commands: Command[] = [];
  /** Enemies of the running wave that are still to come, next one last. */
  let coming: { readonly enemy: EnemyKind; readonly at: number }[] = [];
  let waveTime = 0;
  let lastId = 0;

  const state: Writable<SimulationState> = {
    tick: 0,
    phase: 'building',
    wave: 1,
    waveCount: waves.length,
    light: FULL_LIGHT,
    fullLight: FULL_LIGHT,
    motes: START_MOTES,
    enemies: walkers,
    towers: shooters,
    shots,
  };

  const nextId = (): number => (lastId += 1);

  function findPlacementProblem(kind: TowerKind, x: number, z: number): PlacementProblem | undefined {
    if (state.phase === 'won' || state.phase === 'lost') return 'over';
    const { radius, cost } = towerData[kind];
    const toPath = path.distanceTo(x, z);
    const toLight = gap({ x, z }, map.witchlight);
    if (toLight < map.altarRadius + radius) return 'altar';
    if (toPath < map.pathWidth / 2 + radius) return 'path';
    if (toPath > map.buildReach && toLight > map.gladeRadius - radius) return 'forest';
    if (Math.abs(x) > map.width / 2 - radius || Math.abs(z) > map.depth / 2 - radius) return 'forest';
    if (shooters.some((other) => gap(other, { x, z }) < radius + towerData[other.kind].radius)) return 'tower';
    return state.motes < cost ? 'motes' : undefined;
  }

  function startWave(): void {
    const wave = waves[state.wave - 1];
    if (state.phase !== 'building' || !wave) return;
    state.phase = 'wave';
    waveTime = 0;
    coming = wave.groups
      .flatMap(({ enemy, count, gap: pause, delay }) =>
        Array.from({ length: count }, (_, index) => ({ enemy, at: delay + index * pause })),
      )
      .sort((a, b) => b.at - a.at);
    onEvent?.({ type: 'wave-started' });
  }

  function restart(): void {
    walkers.length = 0;
    shooters.length = 0;
    shots.length = 0;
    coming = [];
    Object.assign(state, { phase: 'building', wave: 1, light: FULL_LIGHT, motes: START_MOTES });
    onEvent?.({ type: 'restarted' });
  }

  function run(command: Command): void {
    switch (command.type) {
      case 'place-tower': {
        const { tower: kind, x, z } = command;
        if (findPlacementProblem(kind, x, z)) return;
        state.motes -= towerData[kind].cost;
        const tower: Shooter = { id: nextId(), kind, x, z, wait: GROWTH_SECONDS };
        shooters.push(tower);
        onEvent?.({ type: 'tower-placed', tower });
        return;
      }
      case 'start-wave':
        return startWave();
      case 'restart':
        return restart();
    }
  }

  function place(walker: Walker): void {
    const spot = path.at(walker.distance);
    walker.previousX = walker.x;
    walker.previousZ = walker.z;
    walker.x = spot.x - spot.dirZ * walker.lane;
    walker.z = spot.z + spot.dirX * walker.lane;
    walker.dirX = spot.dirX;
    walker.dirZ = spot.dirZ;
  }

  function sendIn(kind: EnemyKind): void {
    const { health, speed } = enemyData[kind];
    const fullHealth = Math.round(health * (waves[state.wave - 1]?.strength ?? 1));
    const walker: Walker = {
      id: nextId(),
      kind,
      health: fullHealth,
      fullHealth,
      distance: 0,
      lane: (random.next() * 2 - 1) * WIDEST_LANE,
      speed: speed * (1 + (random.next() * 2 - 1) * SPEED_SPREAD),
      x: 0,
      z: 0,
      previousX: 0,
      previousZ: 0,
      dirX: 0,
      dirZ: 0,
    };
    place(walker);
    walker.previousX = walker.x;
    walker.previousZ = walker.z;
    walkers.push(walker);
  }

  function moveEnemies(): void {
    waveTime += STEP_SECONDS;
    for (let next = coming.at(-1); next && next.at <= waveTime; next = coming.at(-1)) {
      coming.pop();
      sendIn(next.enemy);
    }
    for (const walker of [...walkers]) {
      walker.distance += walker.speed * STEP_SECONDS;
      place(walker);
      if (walker.distance < goal) continue;
      walkers.splice(walkers.indexOf(walker), 1);
      state.light = Math.max(0, state.light - enemyData[walker.kind].harm);
      onEvent?.({ type: 'light-hurt', enemy: walker });
    }
  }

  function fireTowers(): void {
    for (const tower of shooters) {
      const { range, reload } = towerData[tower.kind];
      tower.wait = Math.max(0, tower.wait - STEP_SECONDS);
      if (tower.wait > 0) continue;
      // The enemy that is closest to the Witchlight comes first.
      let target: Walker | undefined;
      for (const walker of walkers) {
        if (gap(walker, tower) <= range && walker.distance > (target?.distance ?? -1)) target = walker;
      }
      if (!target) continue;
      tower.wait = reload;
      const { x, z } = tower;
      const shot = { id: nextId(), towerId: tower.id, targetId: target.id, x, z, previousX: x, previousZ: z };
      shots.push(shot);
      onEvent?.({ type: 'tower-fired', tower, shot });
    }
  }

  function moveShots(): void {
    for (const shot of [...shots]) {
      const target = walkers.find(({ id }) => id === shot.targetId);
      const tower = shooters.find(({ id }) => id === shot.towerId);
      if (!target || !tower) {
        shots.splice(shots.indexOf(shot), 1);
        continue;
      }
      const { damage, shotSpeed } = towerData[tower.kind];
      const reach = shotSpeed * STEP_SECONDS;
      const left = gap(shot, target);
      shot.previousX = shot.x;
      shot.previousZ = shot.z;
      if (left > reach) {
        shot.x += ((target.x - shot.x) / left) * reach;
        shot.z += ((target.z - shot.z) / left) * reach;
        continue;
      }
      shots.splice(shots.indexOf(shot), 1);
      target.health = Math.max(0, target.health - damage);
      onEvent?.({ type: 'enemy-hit', enemy: target, shot });
      if (target.health > 0) continue;
      walkers.splice(walkers.indexOf(target), 1);
      state.motes += enemyData[target.kind].motes;
      onEvent?.({ type: 'enemy-fell', enemy: target });
    }
  }

  function endWave(): void {
    if (state.light <= 0) {
      state.phase = 'lost';
      onEvent?.({ type: 'lost' });
      return;
    }
    if (coming.length > 0 || walkers.length > 0) return;
    state.motes += waves[state.wave - 1]?.bonus ?? 0;
    onEvent?.({ type: 'wave-survived' });
    if (state.wave === waves.length) {
      state.phase = 'won';
      onEvent?.({ type: 'won' });
      return;
    }
    state.wave += 1;
    state.phase = 'building';
  }

  return {
    state,
    send: (command) => void commands.push(command),
    findPlacementProblem,
    step() {
      state.tick += 1;
      for (const command of commands.splice(0)) run(command);
      if (state.phase === 'lost') return;
      if (state.phase === 'wave') moveEnemies();
      fireTowers();
      moveShots();
      if (state.phase === 'wave') endWave();
    },
  };
}
