import { enemies as enemyData, type EnemyKind } from './data/enemies';
import { type Part, statsOf, upgradeCostOf } from './data/levels';
import { type BurnData, findMerge, type ShotData, type TowerData, type TowerKind, towers as towerData } from './data/towers';
import { gladeWaves, type Wave } from './data/waves';
import { distanceBetween } from './geometry';
import { type GameMap, gladeMap } from './maps/glade';
import { createPath } from './path';
import { createRandom } from './random';
import { areNeighbours, listSquares, type Square } from './squares';
import type {
  Command,
  Enemy,
  GameEvent,
  MergeProblem,
  PlacementProblem,
  Shot,
  SimulationState,
  Tower,
  UpgradeProblem,
} from './state';

export const STEP_SECONDS = 1 / 30;

/** A new tower grows this long before it can fire. */
export const GROWTH_SECONDS = 0.9;

/** Seconds that an enemy stays awake after it has slept, however much pollen there is. */
export const AWAKE_SECONDS = 3;

export const START_MOTES = 150;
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
  /** Why this tower cannot stand on this square, or undefined if it can. */
  findPlacementProblem(tower: TowerKind, square: number): PlacementProblem | undefined;
  /** Why these towers cannot merge, or undefined if they can. */
  findMergeProblem(first: number, second: number): MergeProblem | undefined;
  /** Why this part of a tower cannot get its next level, or undefined if it can. */
  findUpgradeProblem(tower: number, part: number): UpgradeProblem | undefined;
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
  /** Seconds until pollen works on it again. */
  awake: number;
}
interface Shooter extends Writable<Tower> {
  /** What it can do with the levels of its parts. */
  stats: TowerData;
  /** Seconds until it has finished growing. */
  growing: number;
  /** Seconds until it can shoot or strike again. */
  wait: number;
  /** Seconds until it can bloom again. */
  pollenWait: number;
  /** How many shots it has fired. */
  fired: number;
}
interface Flight extends Writable<Shot> {
  readonly targetId: number;
  readonly data: ShotData;
}

/** How far from the middle of the path enemies walk at most. */
const WIDEST_LANE = 0.35;
/** Every enemy is up to this much faster or slower than its kind. */
const SPEED_SPREAD = 0.07;

export function createSimulation(seed: number, options: SimulationOptions = {}): Simulation {
  const { map = gladeMap, waves = gladeWaves, motes = START_MOTES, onEvent } = options;
  const random = createRandom(seed);
  const path = createPath(map.path);
  const squares = listSquares(map);

  const walkers: Walker[] = [];
  const shooters: Shooter[] = [];
  const shots: Flight[] = [];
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
    shots,
  };

  const nextId = (): number => (lastId += 1);

  const isOver = (): boolean => state.phase === 'won' || state.phase === 'lost';
  const findTower = (id: number): Shooter | undefined => shooters.find((tower) => tower.id === id);

  function findPlacementProblem(kind: TowerKind, square: number): PlacementProblem | undefined {
    if (isOver()) return 'over';
    if (towerData[kind].parts.length > 1) return 'kind';
    if (!squares[square] || shooters.some((tower) => tower.squares.includes(square))) return 'taken';
    return state.motes < towerData[kind].cost ? 'motes' : undefined;
  }

  function squaresOf(tower: Tower): readonly Square[] {
    return squares.filter(({ id }) => tower.squares.includes(id));
  }

  function findMergeProblem(first: number, second: number): MergeProblem | undefined {
    if (isOver()) return 'over';
    const [a, b] = [findTower(first), findTower(second)];
    if (!a || !b || !squaresOf(a).some((own) => squaresOf(b).some((other) => areNeighbours(own, other)))) return 'apart';
    const kind = findMerge(a.kind, b.kind);
    if (!kind) return 'kind';
    return state.motes < towerData[kind].cost ? 'motes' : undefined;
  }

  function findUpgradeProblem(id: number, index: number): UpgradeProblem | undefined {
    if (isOver()) return 'over';
    const part = findTower(id)?.parts[index];
    if (!part) return 'gone';
    const cost = upgradeCostOf(part);
    if (cost === undefined) return 'highest';
    return state.motes < cost ? 'motes' : undefined;
  }

  /** Lets a tower grow on these squares. */
  function build(kind: TowerKind, on: readonly number[], parts: readonly Part[]): Shooter {
    const spots = squares.filter(({ id }) => on.includes(id));
    const middle = (axis: 'x' | 'z'): number => spots.reduce((sum, spot) => sum + spot[axis], 0) / spots.length;
    const tower: Shooter = {
      id: nextId(),
      kind,
      parts,
      stats: statsOf(kind, parts),
      squares: spots.map(({ id }) => id),
      x: middle('x'),
      z: middle('z'),
      growing: GROWTH_SECONDS,
      wait: 0,
      pollenWait: 0,
      fired: 0,
    };
    state.motes -= towerData[kind].cost;
    shooters.push(tower);
    return tower;
  }

  function merge(first: number, second: number): void {
    const [a, b] = [findTower(first), findTower(second)];
    const kind = a && b && findMerge(a.kind, b.kind);
    if (!kind || findMergeProblem(first, second)) return;
    for (const part of [a, b]) shooters.splice(shooters.indexOf(part), 1);
    const order = towerData[kind].parts;
    const parts = [a, b]
      .sort((one, other) => (one.squares[0] ?? 0) - (other.squares[0] ?? 0))
      .flatMap((tower) => tower.parts)
      .sort((one, other) => order.indexOf(one.element) - order.indexOf(other.element));
    const tower = build(kind, [...a.squares, ...b.squares], parts);
    onEvent?.({ type: 'towers-merged', parts: [a, b], tower });
  }

  function upgrade(id: number, index: number): void {
    const tower = findTower(id);
    const old = tower?.parts[index];
    if (!tower || !old || findUpgradeProblem(id, index)) return;
    const part: Part = { ...old, level: old.level + 1 };
    state.motes -= upgradeCostOf(old) ?? 0;
    tower.parts = tower.parts.with(index, part);
    tower.stats = statsOf(tower.kind, tower.parts);
    onEvent?.({ type: 'part-upgraded', tower, part });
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
    Object.assign(state, { phase: 'building', wave: 1, light: FULL_LIGHT, motes });
    onEvent?.({ type: 'restarted' });
  }

  function run(command: Command): void {
    switch (command.type) {
      case 'place-tower': {
        if (findPlacementProblem(command.tower, command.square)) return;
        const parts = towerData[command.tower].parts.map((element): Part => ({ element, level: 1 }));
        const tower = build(command.tower, [command.square], parts);
        onEvent?.({ type: 'tower-placed', tower });
        return;
      }
      case 'merge-towers':
        return merge(...command.towers);
      case 'upgrade-part':
        return upgrade(command.tower, command.part);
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
      sleeping: 0,
      awake: 0,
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
    if (walker.sleeping > 0) return 0;
    let pace = 1;
    for (const tower of shooters) {
      const { thorns, range } = tower.stats;
      if (thorns && tower.growing <= 0 && distanceBetween(walker, tower) <= range) pace = Math.min(pace, thorns.pace);
    }
    return pace;
  }

  /** Sets an enemy on fire. The hotter fire counts. */
  function light(walker: Walker, { damage, seconds }: BurnData): void {
    if (walker.burning > 0 && walker.burn > damage) return;
    walker.burn = damage;
    walker.burning = seconds;
  }

  function burnEnemies(): void {
    for (const walker of [...walkers]) {
      walker.awake = Math.max(0, walker.awake - STEP_SECONDS);
      walker.sleeping = Math.max(0, walker.sleeping - STEP_SECONDS);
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
      if (walker.distance < path.length) continue;
      walkers.splice(walkers.indexOf(walker), 1);
      state.light = Math.max(0, state.light - enemyData[walker.kind].harm);
      onEvent?.({ type: 'light-hurt', enemy: walker });
    }
  }

  const closestToLight = (a: Walker, b: Walker): number => b.distance - a.distance;

  /** Aims at the enemy in range that is closest to the Witchlight. */
  function shoot(tower: Shooter, volley: readonly ShotData[], inRange: readonly Walker[]): void {
    const [target] = inRange.toSorted(closestToLight);
    const turn = tower.fired % volley.length;
    const data = volley[turn];
    if (!target || !data) return;
    const { id: towerId, kind, x, z } = tower;
    const shot: Flight = {
      id: nextId(),
      towerId,
      kind,
      turn,
      targetId: target.id,
      data,
      x,
      z,
      previousX: x,
      previousZ: z,
      aimX: target.x,
      aimZ: target.z,
    };
    tower.fired += 1;
    tower.wait = data.reload;
    shots.push(shot);
    onEvent?.({ type: 'tower-fired', tower, shot });
  }

  function useTowers(): void {
    for (const tower of shooters) {
      tower.growing = Math.max(0, tower.growing - STEP_SECONDS);
      tower.wait = Math.max(0, tower.wait - STEP_SECONDS);
      tower.pollenWait = Math.max(0, tower.pollenWait - STEP_SECONDS);
      const { range, shots: volley, thorns, pollen } = tower.stats;
      if (tower.growing > 0 || (tower.wait > 0 && (!pollen || tower.pollenWait > 0))) continue;
      const inRange = walkers.filter((walker) => distanceBetween(walker, tower) <= range);
      if (pollen && tower.pollenWait <= 0) {
        const tired = inRange.filter(({ sleeping, awake }) => sleeping <= 0 && awake <= 0);
        const sleepers = tired.sort(closestToLight).slice(0, pollen.count);
        const seconds = pollen.seconds + pollen.rise * (state.wave - 1);
        for (const walker of sleepers) Object.assign(walker, { sleeping: seconds, awake: seconds + AWAKE_SECONDS });
        if (sleepers.length > 0) {
          tower.pollenWait = pollen.reload;
          onEvent?.({ type: 'tower-bloomed', tower, enemies: sleepers });
        }
      }
      if (inRange.length === 0 || tower.wait > 0) continue;
      if (volley) shoot(tower, volley, inRange);
      if (thorns) {
        tower.wait = thorns.reload;
        onEvent?.({ type: 'tower-struck', tower, enemies: inRange });
        for (const walker of inRange) {
          if (thorns.burn) light(walker, thorns.burn);
          hurt(walker, thorns.damage);
        }
      }
    }
  }

  function land(shot: Flight): void {
    const { damage, rise = 0, burn, splash = 0 } = shot.data;
    const spot = { x: shot.x, z: shot.z };
    const hit = walkers.filter((walker) => walker.id === shot.targetId || distanceBetween(walker, spot) <= splash);
    onEvent?.({ type: 'shot-landed', shot, enemies: hit });
    for (const walker of hit) {
      if (burn) light(walker, burn);
      hurt(walker, damage * (1 + rise * (state.wave - 1)));
    }
  }

  function moveShots(): void {
    for (const shot of [...shots]) {
      const target = walkers.find(({ id }) => id === shot.targetId);
      if (target) Object.assign(shot, { aimX: target.x, aimZ: target.z });
      const reach = shot.data.speed * STEP_SECONDS;
      const left = distanceBetween(shot, { x: shot.aimX, z: shot.aimZ });
      shot.previousX = shot.x;
      shot.previousZ = shot.z;
      if (left > reach) {
        shot.x += ((shot.aimX - shot.x) / left) * reach;
        shot.z += ((shot.aimZ - shot.z) / left) * reach;
        continue;
      }
      shot.x = shot.aimX;
      shot.z = shot.aimZ;
      shots.splice(shots.indexOf(shot), 1);
      land(shot);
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
    findMergeProblem,
    findUpgradeProblem,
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
