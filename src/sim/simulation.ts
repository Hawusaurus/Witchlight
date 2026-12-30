import { enemies as enemyData, type EnemyKind } from './data/enemies';
import { type DecoyData, type HeroChoice, motesOf, raceOf, type SpellData, spellOf, upgradeShareOf } from './data/heroes';
import { type Part, statsOf, upgradeCostOf } from './data/levels';
import {
  type BurnData,
  findMerge,
  type PollenData,
  type ShotData,
  type ThornData,
  type TowerData,
  type TowerKind,
  towers as towerData,
} from './data/towers';
import { gladeNights, type Night } from './data/waves';
import { distanceBetween } from './geometry';
import { type GameMap, gladeMap, type GroundPoint } from './maps/glade';
import { createPath } from './path';
import { createRandom } from './random';
import { areNeighbours, listSquares, type Square } from './squares';
import type {
  Command,
  Decoy,
  Enemy,
  GameEvent,
  Hero,
  MergeProblem,
  PlacementProblem,
  Shot,
  SimulationState,
  Spell,
  SpellAim,
  SpellProblem,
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
  readonly nights?: readonly Night[];
  /** Plays only this night. */
  readonly waves?: Night;
  /** Motes the players start with. */
  readonly motes?: number;
  readonly heroes?: readonly HeroChoice[];
  readonly onEvent?: (event: GameEvent) => void;
}

export interface Simulation {
  readonly state: SimulationState;
  /** Queues a command. It takes effect in the next step. */
  send(command: Command): void;
  /** Why this tower cannot stand on this square, or undefined if it can. */
  findPlacementProblem(tower: TowerKind, square: number): PlacementProblem | undefined;
  /** What these players pay for a merge into this tower. */
  mergeCostOf(kind: TowerKind): number;
  /** Why these towers cannot merge, or undefined if they can. */
  findMergeProblem(first: number, second: number): MergeProblem | undefined;
  /** What these players pay for the next level of a part, or undefined if there is none. */
  upgradeCostOf(part: Part): number | undefined;
  /** Why this part of a tower cannot get its next level, or undefined if it can. */
  findUpgradeProblem(tower: number, part: number): UpgradeProblem | undefined;
  /** Where the spell of a hero lands if a player clicks here, or undefined if there is no enemy that it needs. */
  findSpellAim(hero: number, x: number, z: number): SpellAim | undefined;
  /** Why a hero cannot cast its spell here, or undefined if it can. */
  findSpellProblem(hero: number, x: number, z: number): SpellProblem | undefined;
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
  /** Seconds until it can do each of these again. */
  readonly waits: { shots: number; thorns: number; pollen: number };
  /** How often it has shot, and how often its thorns have struck. */
  fired: number;
  struck: number;
}
interface Charm extends Writable<Spell> {
  readonly data: SpellData;
}
interface Toy extends Writable<Decoy> {
  readonly data: DecoyData;
  /** Enemies that have already played with it. */
  readonly known: Set<number>;
}
interface Flight extends Writable<Shot> {
  readonly tower: Shooter;
  readonly targetId: number;
  readonly data: ShotData;
  /** Share of its damage that is left after its jumps. */
  readonly share: number;
  /** The enemies it has jumped from. */
  readonly past: readonly number[];
}

/** How far from the middle of the path enemies walk at most. */
const WIDEST_LANE = 0.35;
/** Every enemy is up to this much faster or slower than its kind. */
const SPEED_SPREAD = 0.07;
/** Tiles that a jumping shot flies at least, if there is anyone that far away. */
const SHORTEST_JUMP = 1;
/** A spell for a single enemy takes the closest one, up to this many tiles from the click. */
const AIM_REACH = 3;

export function createSimulation(seed: number, options: SimulationOptions = {}): Simulation {
  const { map = gladeMap, waves: only, nights = only ? [only] : gladeNights, motes = START_MOTES, onEvent } = options;
  const random = createRandom(seed);
  const path = createPath(map.path);
  const squares = listSquares(map);

  const walkers: Walker[] = [];
  const shooters: Shooter[] = [];
  const shots: Flight[] = [];
  const heroes: Writable<Hero>[] = [];
  const charms: Charm[] = [];
  const toys: Toy[] = [];
  const commands: Command[] = [];
  let waves: Night = nights[0] ?? [];
  /** Enemies of the running wave that are still to come, next one last. */
  let coming: { readonly enemy: EnemyKind; readonly at: number }[] = [];
  let waveTime = 0;
  let lastId = 0;

  const state: Writable<SimulationState> = {
    tick: 0,
    phase: 'building',
    night: 1,
    nightCount: nights.length,
    wave: 1,
    waveCount: waves.length,
    light: FULL_LIGHT,
    fullLight: FULL_LIGHT,
    motes,
    enemies: walkers,
    towers: shooters,
    shots,
    heroes,
    spells: charms,
    decoys: toys,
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

  function mergeCostOf(kind: TowerKind): number {
    const share = Math.min(1, ...heroes.map((hero) => raceOf(hero).mergeShare ?? 1));
    return Math.round(towerData[kind].cost * share);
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
    return state.motes < mergeCostOf(kind) ? 'motes' : undefined;
  }

  function costOf(part: Part): number | undefined {
    const cost = upgradeCostOf(part);
    return cost && Math.round(cost * Math.min(1, ...heroes.map(upgradeShareOf)));
  }

  function findUpgradeProblem(id: number, index: number): UpgradeProblem | undefined {
    if (isOver()) return 'over';
    const part = findTower(id)?.parts[index];
    if (!part) return 'gone';
    const cost = costOf(part);
    if (cost === undefined) return 'highest';
    return state.motes < cost ? 'motes' : undefined;
  }

  /** Lets a tower grow on these squares. */
  function build(kind: TowerKind, on: readonly number[], parts: readonly Part[], cost: number): Shooter {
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
      waits: { shots: 0, thorns: 0, pollen: 0 },
      fired: 0,
      struck: 0,
    };
    state.motes -= cost;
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
    const tower = build(kind, [...a.squares, ...b.squares], parts, mergeCostOf(kind));
    onEvent?.({ type: 'towers-merged', parts: [a, b], tower });
  }

  function upgrade(id: number, index: number): void {
    const tower = findTower(id);
    const old = tower?.parts[index];
    if (!tower || !old || findUpgradeProblem(id, index)) return;
    const part: Part = { ...old, level: old.level + 1 };
    state.motes -= costOf(old) ?? 0;
    tower.parts = tower.parts.with(index, part);
    tower.stats = statsOf(tower.kind, tower.parts);
    onEvent?.({ type: 'part-upgraded', tower, part });
  }

  const hasBegun = (): boolean => state.phase !== 'building' || state.wave > 1 || shooters.length > 0;

  /** What the players have at dusk depends on their heroes. */
  function fillUp(): void {
    const sumOf = (own: (hero: Hero) => number): number => heroes.reduce((sum, hero) => sum + own(hero), 0);
    state.fullLight = FULL_LIGHT + sumOf((hero) => raceOf(hero).light ?? 0);
    state.light = state.fullLight;
    state.motes = motes + sumOf(motesOf);
  }

  /** Only a night that has not begun yet can get other heroes. */
  function chooseHeroes(choices: readonly HeroChoice[]): void {
    if (hasBegun()) return;
    const arrivals = choices.map(({ race, heroClass, skills = [] }) => ({ race, heroClass, skills: [...skills], wait: 0 }));
    heroes.splice(0, heroes.length, ...arrivals);
    fillUp();
    onEvent?.({ type: 'heroes-chosen' });
  }

  function chooseNight(night: number): void {
    const next = nights[night - 1];
    if (hasBegun() || !next) return;
    waves = next;
    Object.assign(state, { night, waveCount: waves.length });
    onEvent?.({ type: 'night-chosen' });
  }

  function findSpellAim(index: number, x: number, z: number): SpellAim | undefined {
    const hero = heroes[index];
    if (!hero) return undefined;
    // A circle always lies on the path, so that no spell is wasted.
    if (spellOf(hero).radius !== undefined) {
      const spot = path.nearest(x, z);
      return { x: spot.x, z: spot.z };
    }
    const target = closestTo({ x, z }, AIM_REACH);
    return target && { x: target.x, z: target.z, targetId: target.id };
  }

  function findSpellProblem(index: number, x: number, z: number): SpellProblem | undefined {
    if (isOver()) return 'over';
    const hero = heroes[index];
    if (!hero) return 'gone';
    if (state.phase !== 'wave') return 'calm';
    if (hero.wait > 0) return 'wait';
    return findSpellAim(index, x, z) ? undefined : 'nobody';
  }

  function cast(index: number, x: number, z: number): void {
    const [hero, aim] = [heroes[index], findSpellAim(index, x, z)];
    if (!hero || !aim || findSpellProblem(index, x, z)) return;
    const data = spellOf(hero);
    const spell: Charm = { id: nextId(), hero: index, heroClass: hero.heroClass, ...aim, left: data.seconds, data };
    hero.wait = data.reload;
    charms.push(spell);
    onEvent?.({ type: 'spell-cast', spell, hero, enemies: walkers.filter((walker) => isUnder(walker, spell)) });
    const { decoy } = raceOf(hero);
    if (!decoy) return;
    const { x: toyX, z: toyZ } = path.nearest(aim.x, aim.z);
    const toy: Toy = { id: nextId(), x: toyX, z: toyZ, left: decoy.seconds, data: decoy, known: new Set() };
    toys.push(toy);
    onEvent?.({ type: 'decoy-placed', decoy: toy });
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
    charms.length = 0;
    toys.length = 0;
    coming = [];
    for (const hero of heroes) hero.wait = 0;
    Object.assign(state, { phase: 'building', wave: 1 });
    fillUp();
    onEvent?.({ type: 'restarted' });
  }

  function run(command: Command): void {
    switch (command.type) {
      case 'choose-heroes':
        return chooseHeroes(command.heroes);
      case 'choose-night':
        return chooseNight(command.night);
      case 'cast-spell':
        return cast(command.hero, command.x, command.z);
      case 'place-tower': {
        if (findPlacementProblem(command.tower, command.square)) return;
        const parts = towerData[command.tower].parts.map((element): Part => ({ element, level: 1 }));
        const tower = build(command.tower, [command.square], parts, towerData[command.tower].cost);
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
      playing: 0,
      held: 0,
      awake: 0,
    };
    place(walker);
    walker.previousX = walker.x;
    walker.previousZ = walker.z;
    walkers.push(walker);
  }

  function closestTo(spot: GroundPoint, reach: number, isWanted = (_: Walker): boolean => true): Walker | undefined {
    let [closest, best]: [Walker | undefined, number] = [undefined, reach];
    for (const walker of walkers) {
      if (!isWanted(walker)) continue;
      const far = distanceBetween(walker, spot);
      if (far <= best) [closest, best] = [walker, far];
    }
    return closest;
  }

  const isUnder = (walker: Walker, { targetId, data: { radius }, ...spot }: Charm): boolean =>
    radius === undefined ? walker.id === targetId : distanceBetween(walker, spot) <= radius;

  /** Several spells do not add up: the strongest one counts. */
  function harmOn(walker: Walker): number {
    let harm = 1;
    for (const charm of charms) if (charm.data.harm && isUnder(walker, charm)) harm = Math.max(harm, charm.data.harm);
    return harm;
  }

  /** Takes an enemy out of the game. A spell that was on it jumps to the next one, or is over. */
  function takeOut(walker: Walker): void {
    walkers.splice(walkers.indexOf(walker), 1);
    for (const charm of charms.filter(({ targetId }) => targetId === walker.id)) {
      const next = closestTo(walker, charm.data.jump ?? 0);
      if (!next) {
        charms.splice(charms.indexOf(charm), 1);
        continue;
      }
      charm.targetId = next.id;
      onEvent?.({ type: 'spell-jumped', spell: charm, enemy: next });
    }
  }

  /** Sends a shot on its way to an enemy. */
  function launch(tower: Shooter, target: Walker, shot: Pick<Flight, 'turn' | 'data' | 'share' | 'past' | 'x' | 'z'>): Flight {
    const flight: Flight = {
      ...shot,
      id: nextId(),
      tower,
      towerId: tower.id,
      kind: tower.kind,
      targetId: target.id,
      previousX: shot.x,
      previousZ: shot.z,
      aimX: target.x,
      aimZ: target.z,
    };
    shots.push(flight);
    return flight;
  }

  /** How much more a tower hurts an enemy because it sleeps. */
  const dreamOn = ({ sleeping }: Walker, { dream = 1 }: TowerData): number => (sleeping > 0 ? dream : 1);

  /** Takes health from an enemy, and takes it out of the game when nothing is left. */
  function hurt(walker: Walker, damage: number): void {
    walker.health = Math.max(0, walker.health - damage * harmOn(walker));
    if (walker.health > 0) return;
    state.motes += enemyData[walker.kind].motes;
    onEvent?.({ type: 'enemy-fell', enemy: walker });
    takeOut(walker);
  }

  function runSpells(): void {
    for (const hero of heroes) hero.wait = Math.max(0, hero.wait - STEP_SECONDS);
    for (const charm of [...charms]) {
      const target = walkers.find(({ id }) => id === charm.targetId);
      if (target) Object.assign(charm, { x: target.x, z: target.z });
      charm.left -= STEP_SECONDS;
      if (charm.left <= 0) charms.splice(charms.indexOf(charm), 1);
    }
    for (const toy of [...toys]) {
      for (const walker of walkers) {
        if (toy.known.has(walker.id) || distanceBetween(walker, toy) > toy.data.range) continue;
        toy.known.add(walker.id);
        walker.playing = toy.data.play;
      }
      toy.left -= STEP_SECONDS;
      if (toy.left > 0) continue;
      toys.splice(toys.indexOf(toy), 1);
      onEvent?.({ type: 'decoy-gone', decoy: toy });
    }
  }

  /** The share of its speed that an enemy keeps. Several towers do not add up: the strongest one counts. */
  function paceOf(walker: Walker): number {
    if (walker.sleeping > 0 || walker.playing > 0 || walker.held > 0) return 0;
    if (charms.some((charm) => charm.data.holds && isUnder(walker, charm))) return 0;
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
      walker.playing = Math.max(0, walker.playing - STEP_SECONDS);
      walker.held = Math.max(0, walker.held - STEP_SECONDS);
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
      state.light = Math.max(0, state.light - enemyData[walker.kind].harm);
      onEvent?.({ type: 'light-hurt', enemy: walker });
      takeOut(walker);
    }
  }

  const closestToLight = (a: Walker, b: Walker): number => b.distance - a.distance;

  /** Aims at enemies in range that a hunter has marked, or else at the ones closest to the Witchlight. */
  function shoot(tower: Shooter, volley: readonly ShotData[], inRange: readonly Walker[]): void {
    const isMarked = ({ id }: Walker): boolean => charms.some(({ targetId }) => targetId === id);
    const targets = inRange.toSorted((a, b) => Number(isMarked(b)) - Number(isMarked(a)) || closestToLight(a, b));
    const turn = tower.fired % volley.length;
    const data = volley[turn];
    if (!data) return;
    tower.fired += 1;
    tower.waits.shots = data.reload;
    for (let index = 0; index < (data.count ?? 1); index += 1) {
      // Everything goes to a marked enemy, and to the only one that is there.
      const target = targets[0] && isMarked(targets[0]) ? targets[0] : targets[index % targets.length];
      if (!target) return;
      const shot = launch(tower, target, { turn, data, share: 1, past: [], x: tower.x, z: tower.z });
      onEvent?.({ type: 'tower-fired', tower, shot });
    }
  }

  function strike(tower: Shooter, { damage, reload, burn, grip }: ThornData, inRange: readonly Walker[]): void {
    tower.waits.thorns = reload;
    tower.struck += 1;
    const grips = grip !== undefined && tower.struck % grip.every === 0;
    if (grips) for (const walker of inRange) walker.held = Math.max(walker.held, grip.seconds);
    onEvent?.({ type: 'tower-struck', tower, enemies: inRange, grips });
    for (const walker of inRange) {
      if (burn) light(walker, burn);
      hurt(walker, damage * dreamOn(walker, tower.stats));
    }
  }

  function bloom(tower: Shooter, { reload, count, seconds, rise }: PollenData, inRange: readonly Walker[]): void {
    const tired = inRange.filter(({ sleeping, awake }) => sleeping <= 0 && awake <= 0);
    const sleepers = tired.sort(closestToLight).slice(0, count);
    if (sleepers.length === 0) return;
    const sleeping = seconds + rise * (state.wave - 1);
    for (const walker of sleepers) Object.assign(walker, { sleeping, awake: sleeping + AWAKE_SECONDS });
    tower.waits.pollen = reload;
    onEvent?.({ type: 'tower-bloomed', tower, enemies: sleepers });
  }

  function useTowers(): void {
    for (const tower of shooters) {
      const { waits, stats } = tower;
      const { range, shots: volley, thorns, pollen, heat } = stats;
      tower.growing = Math.max(0, tower.growing - STEP_SECONDS);
      for (const name of ['shots', 'thorns', 'pollen'] as const) waits[name] = Math.max(0, waits[name] - STEP_SECONDS);
      const isReady = (heat ?? (volley && waits.shots <= 0)) || (thorns && waits.thorns <= 0) || (pollen && waits.pollen <= 0);
      if (tower.growing > 0 || !isReady) continue;
      const inRange = walkers.filter((walker) => distanceBetween(walker, tower) <= range);
      if (inRange.length === 0) continue;
      if (heat) for (const walker of inRange) light(walker, heat);
      if (pollen && waits.pollen <= 0) bloom(tower, pollen, inRange);
      if (volley && waits.shots <= 0) shoot(tower, volley, inRange);
      if (thorns && waits.thorns <= 0) strike(tower, thorns, inRange);
    }
  }

  /** Sends a shot on from an enemy it has hit to the closest one that it has not hit yet. */
  function jump({ data, tower, turn, share, past, x, z }: Flight, from: Walker): void {
    const { jumps } = data;
    if (!jumps || past.length >= jumps.count) return;
    const known = [...past, from.id];
    const isNew = ({ id }: Walker): boolean => !known.includes(id);
    // A jump to someone in the same spot could hardly be seen, so it goes a little further when it can.
    const next =
      closestTo({ x, z }, jumps.reach, (walker) => isNew(walker) && distanceBetween(walker, { x, z }) >= SHORTEST_JUMP) ??
      closestTo({ x, z }, jumps.reach, isNew);
    if (!next) return;
    const shot = launch(tower, next, { turn, data, share: share * jumps.share, past: known, x, z });
    onEvent?.({ type: 'shot-jumped', tower, shot, from });
  }

  function land(shot: Flight): void {
    const { damage, rise = 0, burn, splash = 0 } = shot.data;
    const spot = { x: shot.x, z: shot.z };
    const target = walkers.find(({ id }) => id === shot.targetId);
    const hit = walkers.filter((walker) => walker === target || distanceBetween(walker, spot) <= splash);
    onEvent?.({ type: 'shot-landed', shot, enemies: hit });
    if (target) jump(shot, target);
    for (const walker of hit) {
      if (burn) light(walker, burn);
      hurt(walker, damage * shot.share * (1 + rise * (state.wave - 1)) * dreamOn(walker, shot.tower.stats));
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

  if (options.heroes) chooseHeroes(options.heroes);

  return {
    state,
    send: (command) => void commands.push(command),
    findPlacementProblem,
    mergeCostOf,
    findMergeProblem,
    upgradeCostOf: costOf,
    findUpgradeProblem,
    findSpellAim,
    findSpellProblem,
    step() {
      state.tick += 1;
      for (const command of commands.splice(0)) run(command);
      if (state.phase === 'lost') return;
      if (state.phase === 'wave') moveEnemies();
      runSpells();
      burnEnemies();
      useTowers();
      moveShots();
      if (state.phase === 'wave') endWave();
    },
  };
}
