import { describe, expect, it } from 'vitest';
import data from '../../../assets/sprites/sprites.json';
import {
  classNames,
  createSimulation,
  findMerge,
  type GameEvent,
  gladeMap,
  type HeroClass,
  heroClasses,
  HIGHEST_LEVEL,
  type Simulation,
  type SimulationOptions,
  STEP_SECONDS,
  type TowerKind,
  towerKinds,
  towers,
} from '../../sim';
import { createEffects, type Effects } from '../effects';
import { colorCode, EMPTY, glowCode, type Ramp } from '../palette';
import { createPicture } from '../picture';
import { createTowerPlaces } from '../places';
import { readSprites } from '../test-sprites';
import { elementTones } from './flashes';

const single = towerKinds.filter((kind) => towers[kind].parts.length === 1);
/** Every tower that exists: the single ones, and the pairs that merge. */
const pairs = single.flatMap((a, index) => single.slice(index).map((b): [TowerKind, TowerKind] => [a, b]));

type Look = (effects: ReturnType<typeof createEffects>, painted: number) => void;

/** Starts a game with a busy wave and hands every picture of it to `look`. */
function start(options: SimulationOptions, look: Look) {
  const effects = createEffects(readSprites(), createTowerPlaces(gladeMap));
  const groups = [
    { enemy: 'hollow', count: 30, gap: 0.7, delay: 0 },
    { enemy: 'hound', count: 30, gap: 0.7, delay: 1 },
  ] as const;
  const simulation = createSimulation(3, { waves: [{ strength: 4, bonus: 0, groups }], onEvent: effects.handle, ...options });
  const { state } = simulation;
  const picture = createPicture(640, 360);

  let steps = 0;

  /** Draws the effects alone and counts their pixels. */
  const show = (): number => {
    picture.pixels.fill(EMPTY);
    effects.drawBelow(picture);
    for (const thing of effects.things()) thing.draw(picture);
    effects.drawAbove(picture);
    let painted = 0;
    for (let index = 0; index < picture.pixels.length; index += 1) if (picture.pixels[index] !== EMPTY) painted += 1;
    return painted;
  };
  const run = (time: number): void => {
    for (let passed = 0; passed < time; passed += STEP_SECONDS) {
      simulation.step();
      effects.update(STEP_SECONDS, state, 1);
      steps += 1;
      look(effects, steps % 5 === 0 ? show() : 0);
    }
  };
  return { simulation, state, show, run };
}

/** Plays a busy wave with all towers. */
function play(seconds: number, look: Look) {
  const { simulation, state, show, run } = start({ motes: 10_000 }, look);

  single.forEach((tower, index) => simulation.send({ type: 'place-tower', tower, square: index * 4 }));
  pairs.forEach(([a, b], index) => {
    simulation.send({ type: 'place-tower', tower: a, square: 12 + index * 4 });
    simulation.send({ type: 'place-tower', tower: b, square: 13 + index * 4 });
  });
  run(0.2);
  const on = (square: number): number => state.towers.find(({ squares }) => squares.includes(square))?.id ?? 0;
  pairs.forEach((_, index) => simulation.send({ type: 'merge-towers', towers: [on(12 + index * 4), on(13 + index * 4)] }));
  // The highest levels have the largest effects.
  for (const { id, parts } of state.towers) {
    parts.forEach((_, part) => {
      for (let level = 1; level < HIGHEST_LEVEL; level += 1) simulation.send({ type: 'upgrade-part', tower: id, part });
    });
  }
  run(1);
  simulation.send({ type: 'start-wave' });
  run(seconds);
  return { simulation, state, show };
}

/** Plays a wave without towers, in which a fox and a bear of this class cast their spells. */
function cast(heroClass: HeroClass, look: Look = () => undefined) {
  const game = start({ heroes: [{ race: 'fox', heroClass }, { race: 'bear', heroClass }] }, look);
  const { simulation, state, show, run } = game;
  simulation.send({ type: 'start-wave' });
  // Until the wind of the new wave has settled.
  run(6);
  expect(show()).toBe(0);
  const [first, second] = [state.enemies[0], state.enemies.at(-4)];
  if (!first || !second) throw new Error('There are no enemies');
  [first, second].forEach(({ x, z }, hero) => simulation.send({ type: 'cast-spell', hero, x, z }));
  run(STEP_SECONDS);
  expect(state.spells.map((spell) => spell.heroClass)).toEqual([heroClass, heroClass]);
  return game;
}

/** For every code whether it is one of the shared colours. */
const isColor = new Uint8Array(256);
for (const [ramp, steps] of Object.entries(data.ramps)) {
  steps.forEach((_, step) => {
    for (const code of [colorCode(ramp as Ramp, step), glowCode(ramp as Ramp, step)]) isColor[code] = 1;
  });
}
isColor[EMPTY] = 1;

const sprites = readSprites();
const newEffects = (): Effects => createEffects(sprites, createTowerPlaces(gladeMap));

/** Draws the effects alone. */
function paint(effects: Effects): Uint8Array {
  const picture = createPicture(640, 360);
  effects.drawBelow(picture);
  for (const thing of effects.things()) thing.draw(picture);
  effects.drawAbove(picture);
  let wrong = 0;
  for (const code of picture.pixels) if (isColor[code] !== 1) wrong += 1;
  expect(wrong).toBe(0);
  return picture.pixels;
}

const nothing = new Uint8Array(640 * 360).fill(EMPTY);
/** How many pixels are different. */
function countPixels(pixels: Uint8Array, others: Uint8Array = nothing): number {
  let count = 0;
  for (let index = 0; index < pixels.length; index += 1) if (pixels[index] !== others[index]) count += 1;
  return count;
}

const PLOT = 3;
/** Places single towers on one plot and merges them, the last merge comes in a step of its own. */
function build(simulation: Simulation, kind: TowerKind, step: () => void): void {
  const { state } = simulation;
  const { parts } = towers[kind];
  const idOn = (part: number): number => state.towers.find(({ squares }) => squares.includes(PLOT * 4 + part))?.id ?? -1;
  parts.forEach((element, part) => {
    const tower = single.find((other) => towers[other].parts[0] === element) ?? 'lantern';
    simulation.send({ type: 'place-tower', tower, square: PLOT * 4 + part });
  });
  step();
  for (let part = 1; part < parts.length; part += 1) {
    // What came before has to be over.
    for (let passed = 0; passed < 5; passed += STEP_SECONDS) step();
    simulation.send({ type: 'merge-towers', towers: [idOn(0), idOn(part)] });
    step();
  }
  expect(state.towers.map((tower) => tower.kind)).toEqual([kind]);
}

/** A crowd that no tower can hurt, and a second wave, so that the night goes on after it. */
const crowd = { strength: 100_000, bonus: 0, groups: [{ enemy: 'hound', count: 24, gap: 0.3, delay: 0 }] } as const;
const crowds: SimulationOptions = { motes: 100_000, waves: [crowd, crowd] };

/** Every attack that a tower can have, and the events that belong to it. */
const attacks = {
  shots: ['tower-fired', 'shot-landed', 'shot-jumped'],
  thorns: ['tower-struck'],
  pollen: ['tower-bloomed'],
} as const satisfies Record<string, readonly GameEvent['type'][]>;
type Attack = keyof typeof attacks;

describe.each(towerKinds)('the effects of %s', (kind) => {
  const { parts, shots = [], thorns, heat } = towers[kind];

  it('show each of its attacks, and are gone at the end', () => {
    const own = (Object.keys(attacks) as Attack[]).filter((attack) => towers[kind][attack]);
    // Each of these sees only one attack. The bare ones see none, but the same burning and sleeping enemies.
    const [all, bare] = [newEffects(), newEffects()];
    const apart = own.map((attack) => ({ attack, effects: newEffects(), most: 0 }));
    /** What has to happen until the end. */
    const missing = new Set<string>([
      ...own.map((attack) => attacks[attack][0]),
      ...(shots.length > 0 ? ['shot-landed'] : []),
      ...(shots.some(({ jumps }) => jumps) ? ['shot-jumped'] : []),
      ...(thorns?.grip ? ['grips'] : []),
    ]);
    const simulation = createSimulation(5, {
      ...crowds,
      onEvent(event) {
        missing.delete(event.type);
        if (event.type === 'tower-struck' && event.grips) missing.delete('grips');
        all.handle(event);
        for (const { attack, effects } of apart) {
          if ((attacks[attack] as readonly string[]).includes(event.type)) effects.handle(event);
        }
      },
    });
    const { state } = simulation;
    let steps = 0;
    const step = (): void => {
      simulation.step();
      for (const effects of [all, bare, ...apart.map((one) => one.effects)]) effects.update(STEP_SECONDS, state, 1);
      steps += 1;
    };

    build(simulation, kind, step);
    simulation.send({ type: 'start-wave' });
    let most = 0;
    // Goes on for a moment after everything has happened once.
    for (let left = 1.5; left > 0 && steps < 1800; left -= missing.size > 0 ? 0 : STEP_SECONDS) {
      step();
      if (missing.has(attacks[own[0] ?? 'shots'][0]) || steps % 6 > 0) continue;
      most = Math.max(most, countPixels(paint(all)));
      const plain = paint(bare);
      for (const one of apart) one.most = Math.max(one.most, countPixels(paint(one.effects), plain));
      // The ring of heat needs no event.
      if (heat) expect(countPixels(plain)).toBeGreaterThan(200);
    }
    expect([...missing]).toEqual([]);
    for (const one of apart) expect(one.most, one.attack).toBeGreaterThan(150);
    // The enemies and the next tower have to stay readable.
    expect(most).toBeLessThan(640 * 360 * 0.12);

    for (let count = 0; count < 600 && state.phase === 'wave'; count += 1) {
      for (const enemy of state.enemies) Object.assign(enemy, { burning: 1, burn: 1e9 });
      step();
    }
    expect(state.phase).toBe('building');
    for (let passed = 0; passed < 6; passed += STEP_SECONDS) step();
    expect(countPixels(paint(all))).toBe(0);
  });

  it.runIf(parts.length > 1)('show all its elements when it is merged', () => {
    const effects = newEffects();
    const simulation = createSimulation(5, { ...crowds, onEvent: effects.handle });
    const step = (): void => {
      simulation.step();
      effects.update(STEP_SECONDS, simulation.state, 1);
    };
    build(simulation, kind, step);
    const seen = new Set<number>();
    for (let passed = 0; passed < 1.6; passed += STEP_SECONDS) {
      step();
      for (const code of paint(effects)) seen.add(code);
    }
    for (const element of parts) for (const code of elementTones[element]) expect(seen, element).toContain(code);
    for (let passed = 0; passed < 5; passed += STEP_SECONDS) step();
    expect(countPixels(paint(effects))).toBe(0);
  });
});

describe('createEffects', () => {
  it('holds enemies with vines for as long as they cannot walk', () => {
    const [effects, bare] = [newEffects(), newEffects()];
    let isDeaf = false;
    const simulation = createSimulation(5, {
      ...crowds,
      onEvent(event) {
        if (isDeaf || event.type !== 'tower-struck' || !event.grips) return;
        effects.handle(event);
        isDeaf = true;
      },
    });
    const { state } = simulation;
    const step = (): void => {
      simulation.step();
      for (const each of [effects, bare]) each.update(STEP_SECONDS, state, 1);
    };
    const difference = (): number => countPixels(paint(effects), paint(bare));
    build(simulation, 'briar-beast', step);
    simulation.send({ type: 'start-wave' });
    for (let count = 0; count < 600 && !isDeaf; count += 1) step();
    const held = state.enemies.filter((enemy) => enemy.held > 0);
    expect(held.length).toBeGreaterThan(0);
    while (held.some((enemy) => enemy.held > 2 * STEP_SECONDS)) {
      step();
      expect(difference()).toBeGreaterThan(60);
    }
    for (let passed = 0; passed < 1.5; passed += STEP_SECONDS) step();
    expect(difference()).toBe(0);
  });

  it('shows every attack, and never shakes the picture by more than 3 pixels', () => {
    let [most, furthest] = [0, 0];
    const { state } = play(14, ({ shake }, painted) => {
      most = Math.max(most, painted);
      furthest = Math.max(furthest, ...shake.map(Math.abs));
    });
    expect(state.towers.map(({ kind }) => kind)).toEqual(expect.arrayContaining(pairs.map(([a, b]) => findMerge(a, b))));
    expect(most).toBeGreaterThan(1000);
    // The path and the towers have to stay readable.
    expect(most).toBeLessThan(640 * 360 * 0.2);
    expect(furthest).toBeGreaterThan(0);
    expect(furthest).toBeLessThanOrEqual(3);
  });

  // Rings of heat, chains of stars, vines that hold enemies, lightning and dreams.
  it.each(['captured-sun', 'moon-queen', 'old-forest', 'grand-silver-eclipse', 'silver-garden'] as const)(
    'forgets the attacks of %s when the game starts again',
    (kind) => {
      const effects = newEffects();
      let hits = 0;
      const simulation = createSimulation(5, {
        ...crowds,
        onEvent(event) {
          effects.handle(event);
          if (event.type === 'shot-jumped' || event.type === 'tower-struck' || event.type === 'shot-landed') hits += 1;
        },
      });
      const step = (): void => {
        simulation.step();
        effects.update(STEP_SECONDS, simulation.state, 1);
      };
      build(simulation, kind, step);
      simulation.send({ type: 'start-wave' });
      for (let count = 0; count < 1800 && hits < 12; count += 1) step();
      expect(countPixels(paint(effects))).toBeGreaterThan(0);
      simulation.send({ type: 'restart' });
      step();
      expect(countPixels(paint(effects))).toBe(0);
    },
  );

  it('forgets everything when the game starts again', () => {
    const { simulation, show } = play(6, () => undefined);
    expect(show()).toBeGreaterThan(0);
    simulation.send({ type: 'restart' });
    simulation.step();
    expect(show()).toBe(0);
  });

  describe.each(classNames)('with the spell of a %s', (heroClass) => {
    const { seconds } = heroClasses[heroClass];

    it('shows it at once and all the time, and leaves nothing behind', () => {
      let [most, furthest] = [0, 0];
      const { show, run } = cast(heroClass, ({ shake }, painted) => {
        most = Math.max(most, painted);
        furthest = Math.max(furthest, ...shake.map(Math.abs));
      });
      expect(show()).toBeGreaterThan(100);
      run(seconds - 0.2);
      expect(show()).toBeGreaterThan(100);
      expect(most).toBeLessThan(640 * 360 * 0.2);
      expect(furthest).toBeGreaterThan(0);
      expect(furthest).toBeLessThanOrEqual(3);
      // The toy of the fox stays for 6 seconds, whatever the spell is.
      run(Math.max(0, 6 - seconds) + 2.5);
      expect(show()).toBe(0);
    });

    it('forgets it when the game starts again', () => {
      const { simulation, show, run } = cast(heroClass);
      run(1);
      simulation.send({ type: 'restart' });
      simulation.step();
      expect(show()).toBe(0);
    });

    it('lets it fade when the Witchlight goes out', () => {
      const { state, show, run } = cast(heroClass);
      run(1);
      Object.assign(state, { light: 0 });
      // The smoke of the flame rises for a while.
      run(8);
      expect(state.phase).toBe('lost');
      expect(state.spells).not.toEqual([]);
      expect(show()).toBe(0);
    });
  });

  it('lets the mark jump to the next enemy', () => {
    const { state, show, run } = cast('hunter');
    run(1);
    const [spell] = state.spells;
    const target = state.enemies.find(({ id }) => id === spell?.targetId);
    if (!spell || !target) throw new Error('There is no mark');
    Object.assign(target, { burning: 1, burn: 1_000_000 });
    run(STEP_SECONDS);
    expect(spell.targetId).not.toBe(target.id);
    expect(show()).toBeGreaterThan(100);
  });
});
