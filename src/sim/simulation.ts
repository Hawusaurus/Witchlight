import { bindings as bindingData, findBinding } from './data/bindings';
import { enemies as enemyData, type EnemyKind } from './data/enemies';
import { type TowerKind, towers as towerData } from './data/towers';
import { gladeWaves, type Wave } from './data/waves';
import { distanceBetween, distanceToLine } from './geometry';
import { type GameMap, gladeMap } from './maps/glade';
import { createPath } from './path';
import { createRandom } from './random';
import type {
  Binding,
  BindingProblem,
  Command,
  Enemy,
  GameEvent,
  PlacementProblem,
  Shot,
  SimulationState,
  Tower,
} from './state';

export const STEP_SECONDS = 1 / 30;

/** A new tower grows this long before it can fire. */
export const GROWTH_SECONDS = 0.9;

/** The hedge between two bound towers grows this long before it catches anyone. */
export const BINDING_GROWTH_SECONDS = 1.4;

export const START_MOTES = 130;
export const FULL_LIGHT = 20;

export interface SimulationOptions {
  readonly map?: GameMap;
  readonly waves?: readonly Wave[];
  /** Motes the players start with. */
  readonly motes?: number;
  readonly onEvent?: (event: GameEvent) => void;
}

export interface Simulation {
  readonly state: SimulationState;
  /** Queues a command. It takes effect in the next step. */
  send(command: Command): void;
  /** Why this tower cannot be placed here, or undefined if it can. */
  findPlacementProblem(tower: TowerKind, x: number, z: number): PlacementProblem | undefined;
  /** Why these towers cannot be bound, or undefined if they can. */
  findBindingProblem(from: number, to: number): BindingProblem | undefined;
  /** Moves the game forward by STEP_SECONDS. */
  step(): void;
}

type Writable<T> = { -readonly [K in keyof T]: T[K] };
interface Walker extends Writable<Enemy> {
  /** Distance to the middle of the path, to the right of the walking direction. */
  readonly lane: number;
  readonly speed: number;
  /** Damage per second while it burns. */
  burn: number;
}
interface Shooter extends Tower {
  /** Seconds until it has finished growing. */
  growing: number;
  /** Seconds until it can shoot or strike again. */
  wait: number;
}
interface Hedge extends Binding {
  growing: number;
}

/** How far from the middle of the path enemies walk at most. */
const WIDEST_LANE = 0.7;
/** Every enemy is up to this much faster or slower than its kind. */
const SPEED_SPREAD = 0.07;

/** A hedge has to come this close to the middle of the path to count as growing across it. */
const CROSSING = 0.3;

export function createSimulation(seed: number, options: SimulationOptions = {}): Simulation {
  const { map = gladeMap, waves = gladeWaves, motes = START_MOTES, onEvent } = options;
  const random = createRandom(seed);
  const path = createPath(map.path);
  /** Enemies reach the Witchlight at the edge of its altar. */
  const goal = path.length - map.altarRadius * 0.8;
  /** The middle of the path, in steps small enough to notice every hedge that crosses it. */
  const middle = Array.from({ length: Math.ceil(goal / (CROSSING / 2)) }, (_, i) => path.at((i * CROSSING) / 2));

  const walkers: Walker[] = [];
  const shooters: Shooter[] = [];
  const hedges: Hedge[] = [];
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
    motes,
    enemies: walkers,
    towers: shooters,
    bindings: hedges,
    shots,
  };

  const nextId = (): number => (lastId += 1);

  function findPlacementProblem(kind: TowerKind, x: number, z: number): PlacementProblem | undefined {
    if (state.phase === 'won' || state.phase === 'lost') return 'over';
    const { radius, cost } = towerData[kind];
    const toPath = path.distanceTo(x, z);
    const toLight = distanceBetween({ x, z }, map.witchlight);
    if (toLight < map.altarRadius + radius) return 'altar';
    if (toPath < map.pathWidth / 2 + radius) return 'path';
    if (toPath > map.buildReach && toLight > map.gladeRadius - radius) return 'forest';
    if (Math.abs(x) > map.width / 2 - radius || Math.abs(z) > map.depth / 2 - radius) return 'forest';
    if (shooters.some((other) => distanceBetween(other, { x, z }) < radius + towerData[other.kind].radius)) return 'tower';
    return state.motes < cost ? 'motes' : undefined;
  }

  function findBindingProblem(from: number, to: number): BindingProblem | undefined {
    if (state.phase === 'won' || state.phase === 'lost') return 'over';
    const a = shooters.find(({ id }) => id === from);
    const b = shooters.find(({ id }) => id === to);
    if (hedges.some(({ towers }) => towers.some((tower) => tower === a || tower === b))) return 'bound';
    const kind = a && b && findBinding(a.kind, b.kind);
    if (!kind) return 'kind';
    const { span, cost } = bindingData[kind];
    if (distanceBetween(a, b) > span) return 'far';
    if (distanceToLine(map.witchlight, a, b) < map.altarRadius) return 'altar';
    if (!middle.some((spot) => distanceToLine(spot, a, b) < CROSSING)) return 'path';
    const blocked = shooters.some(
      (other) => other !== a && other !== b && distanceToLine(other, a, b) < towerData[other.kind].radius,
    );
    if (blocked) return 'tower';
    return state.motes < cost ? 'motes' : undefined;
  }

  function bind(from: number, to: number): void {
    if (findBindingProblem(from, to)) return;
    const a = shooters.find(({ id }) => id === from);
    const b = shooters.find(({ id }) => id === to);
    const kind = a && b && findBinding(a.kind, b.kind);
    if (!kind) return;
    state.motes -= bindingData[kind].cost;
    const towers = a.kind === bindingData[kind].towers[0] ? ([a, b] as const) : ([b, a] as const);
    const binding: Hedge = { id: nextId(), kind, towers, growing: BINDING_GROWTH_SECONDS };
    hedges.push(binding);
    onEvent?.({ type: 'towers-bound', binding });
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
    hedges.length = 0;
    shots.length = 0;
    coming = [];
    Object.assign(state, { phase: 'building', wave: 1, light: FULL_LIGHT, motes });
    onEvent?.({ type: 'restarted' });
  }

  function run(command: Command): void {
    switch (command.type) {
      case 'place-tower': {
        const { tower: kind, x, z } = command;
        if (findPlacementProblem(kind, x, z)) return;
        state.motes -= towerData[kind].cost;
        const tower: Shooter = { id: nextId(), kind, x, z, growing: GROWTH_SECONDS, wait: 0 };
        shooters.push(tower);
        onEvent?.({ type: 'tower-placed', tower });
        return;
      }
      case 'bind-towers':
        return bind(command.from, command.to);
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
      burning: 0,
      burn: 0,
    };
    place(walker);
    walker.previousX = walker.x;
    walker.previousZ = walker.z;
    walkers.push(walker);
  }

  /** Takes health from an enemy, and takes it out of the game when nothing is left. */
  function hurt(walker: Walker, damage: number): void {
    walker.health = Math.max(0, walker.health - damage);
    if (walker.health > 0) return;
    walkers.splice(walkers.indexOf(walker), 1);
    state.motes += enemyData[walker.kind].motes;
    onEvent?.({ type: 'enemy-fell', enemy: walker });
  }

  /** The share of its speed that an enemy keeps. Several towers do not add up: the strongest one counts. */
  function paceOf(walker: Walker): number {
    let pace = 1;
    for (const tower of shooters) {
      const { thorns, range } = towerData[tower.kind];
      if (thorns && tower.growing <= 0 && distanceBetween(walker, tower) <= range) pace = Math.min(pace, thorns.pace);
    }
    for (const { kind, growing, towers } of hedges) {
      const { wall } = bindingData[kind];
      if (growing <= 0 && distanceToLine(walker, ...towers) <= wall.reach) pace = Math.min(pace, wall.pace);
    }
    return pace;
  }

  function burnEnemies(): void {
    for (const hedge of hedges) {
      hedge.growing = Math.max(0, hedge.growing - STEP_SECONDS);
      if (hedge.growing > 0) continue;
      const { wall } = bindingData[hedge.kind];
      for (const walker of walkers) {
        if (distanceToLine(walker, ...hedge.towers) > wall.reach) continue;
        walker.burning = wall.afterburn;
        walker.burn = wall.burn;
      }
    }
    for (const walker of [...walkers]) {
      if (walker.burning <= 0) continue;
      walker.burning = Math.max(0, walker.burning - STEP_SECONDS);
      hurt(walker, walker.burn * STEP_SECONDS);
    }
  }

  function moveEnemies(): void {
    waveTime += STEP_SECONDS;
    for (let next = coming.at(-1); next && next.at <= waveTime; next = coming.at(-1)) {
      coming.pop();
      sendIn(next.enemy);
    }
    for (const walker of [...walkers]) {
      walker.distance += walker.speed * paceOf(walker) * STEP_SECONDS;
      place(walker);
      if (walker.distance < goal) continue;
      walkers.splice(walkers.indexOf(walker), 1);
      state.light = Math.max(0, state.light - enemyData[walker.kind].harm);
      onEvent?.({ type: 'light-hurt', enemy: walker });
    }
  }

  /** Aims at the enemy in range that is closest to the Witchlight. */
  function shoot(tower: Shooter, inRange: readonly Walker[]): void {
    const target = inRange.reduce((best, walker) => (walker.distance > best.distance ? walker : best));
    const { x, z } = tower;
    const shot = { id: nextId(), towerId: tower.id, targetId: target.id, x, z, previousX: x, previousZ: z };
    shots.push(shot);
    onEvent?.({ type: 'tower-fired', tower, shot });
  }

  function useTowers(): void {
    for (const tower of shooters) {
      tower.growing = Math.max(0, tower.growing - STEP_SECONDS);
      tower.wait = Math.max(0, tower.wait - STEP_SECONDS);
      if (tower.growing > 0 || tower.wait > 0) continue;
      const { range, shot, thorns } = towerData[tower.kind];
      const inRange = walkers.filter((walker) => distanceBetween(walker, tower) <= range);
      if (inRange.length === 0) continue;
      if (shot) {
        tower.wait = shot.reload;
        shoot(tower, inRange);
      }
      if (thorns) {
        tower.wait = thorns.reload;
        onEvent?.({ type: 'tower-struck', tower, enemies: inRange });
        for (const walker of inRange) hurt(walker, thorns.damage);
      }
    }
  }

  function moveShots(): void {
    for (const shot of [...shots]) {
      const target = walkers.find(({ id }) => id === shot.targetId);
      const tower = shooters.find(({ id }) => id === shot.towerId);
      const data = tower && towerData[tower.kind].shot;
      if (!target || !data) {
        shots.splice(shots.indexOf(shot), 1);
        continue;
      }
      const reach = data.speed * STEP_SECONDS;
      const left = distanceBetween(shot, target);
      shot.previousX = shot.x;
      shot.previousZ = shot.z;
      if (left > reach) {
        shot.x += ((target.x - shot.x) / left) * reach;
        shot.z += ((target.z - shot.z) / left) * reach;
        continue;
      }
      shots.splice(shots.indexOf(shot), 1);
      onEvent?.({ type: 'enemy-hit', enemy: target, shot });
      hurt(target, data.damage);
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
    findBindingProblem,
    step() {
      state.tick += 1;
      for (const command of commands.splice(0)) run(command);
      if (state.phase === 'lost') return;
      if (state.phase === 'wave') moveEnemies();
      burnEnemies();
      useTowers();
      moveShots();
      if (state.phase === 'wave') endWave();
    },
  };
}
