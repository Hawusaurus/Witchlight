import { describe, expect, it } from 'vitest';
import data from '../../assets/sprites/sprites.json';
import {
  classNames,
  createSimulation,
  findMerge,
  type GameEvent,
  HIGHEST_LEVEL,
  raceNames,
  type TowerKind,
  towerKinds,
  towers,
} from '../sim';
import { createGladeView } from './glade-view';
import { colorCode, glowCode, type Ramp } from './palette';
import { createPicture } from './picture';
import { readSprites } from './test-sprites';

const STEP = 1 / 30;
const singles = towerKinds.filter((kind) => towers[kind].parts.length === 1);
const colors = new Set(
  Object.entries(data.ramps).flatMap(([ramp, steps]) =>
    steps.flatMap((_, step) => [colorCode(ramp as Ramp, step), glowCode(ramp as Ramp, step)]),
  ),
);

describe('createGladeView', () => {
  it('draws a whole night with every tower, using only the shared colours', { timeout: 30_000 }, () => {
    const seen = new Set<GameEvent['type']>();
    const view = createGladeView(readSprites());
    const strong = { strength: 6, bonus: 0, groups: [{ enemy: 'hollow', count: 12, gap: 0.7, delay: 0 }] } as const;
    const simulation = createSimulation(1, {
      motes: 10_000,
      heroes: [
        { race: 'fox', heroClass: 'hunter' },
        { race: 'bear', heroClass: 'witch' },
      ],
      waves: [strong, { ...strong, strength: 400, groups: [{ enemy: 'hound', count: 30, gap: 0.2, delay: 0 }] }],
      onEvent: (event) => {
        seen.add(event.type);
        view.handle(event);
      },
    });
    const { state } = simulation;
    const picture = createPicture(640, 360);
    const step = (): void => {
      simulation.step();
      view.update(STEP, state, 1);
      if (state.tick % 10 > 0) return;
      view.draw(picture, state, 1);
      const wrong = picture.pixels.findIndex((code) => !colors.has(code));
      expect(wrong, `pixel ${wrong} in step ${state.tick}`).toBe(-1);
    };

    // One plot for every pair of elements, next to single towers that stay as they are.
    const pairs = singles.flatMap((a, index) => singles.slice(index).map((b) => [a, b] as const));
    pairs.forEach(([a, b], plot) => {
      simulation.send({ type: 'place-tower', tower: a, square: plot * 4 + 2 });
      simulation.send({ type: 'place-tower', tower: b, square: plot * 4 + 3 });
      simulation.send({ type: 'place-tower', tower: singles[plot % 3] as TowerKind, square: plot * 4 });
    });
    step();
    const idOn = (square: number): number => state.towers.find(({ squares }) => squares.includes(square))?.id ?? -1;
    pairs.forEach((_, plot) => simulation.send({ type: 'merge-towers', towers: [idOn(plot * 4 + 2), idOn(plot * 4 + 3)] }));
    step();
    expect(new Set(state.towers.map(({ kind }) => kind))).toEqual(new Set([...singles, ...pairs.map(([a, b]) => findMerge(a, b))]));

    for (const { id, parts } of state.towers) {
      parts.forEach((_, part) => {
        for (let level = 1; level < HIGHEST_LEVEL; level += 1) simulation.send({ type: 'upgrade-part', tower: id, part });
      });
    }
    step();
    expect(state.towers.flatMap(({ parts }) => parts.map(({ level }) => level)).every((level) => level === HIGHEST_LEVEL)).toBe(true);

    for (let count = 0; count < 6000 && state.phase !== 'lost'; count += 1) {
      if (state.phase === 'building') simulation.send({ type: 'start-wave' });
      // Casts as often as possible, at the enemies that are about to fall.
      const [weakest] = state.enemies.toSorted((a, b) => a.health / a.fullHealth - b.health / b.fullHealth);
      state.heroes.forEach(({ wait }, hero) => {
        if (weakest && weakest.health < weakest.fullHealth && wait === 0) {
          simulation.send({ type: 'cast-spell', hero, x: weakest.x, z: weakest.z });
        }
      });
      step();
    }
    expect(state.phase).toBe('lost');
    simulation.send({ type: 'restart' });
    for (let count = 0; count < 30; count += 1) step();

    const all: readonly GameEvent['type'][] = [
      'heroes-chosen',
      'spell-cast',
      'spell-jumped',
      'decoy-placed',
      'decoy-gone',
      'tower-placed',
      'towers-merged',
      'part-upgraded',
      'tower-fired',
      'shot-landed',
      'tower-struck',
      'tower-bloomed',
      'enemy-fell',
      'light-hurt',
      'wave-started',
      'wave-survived',
      'lost',
      'restarted',
    ];
    expect([...seen].sort()).toEqual([...all].sort());
  });

  it.each(raceNames.flatMap((race) => classNames.map((heroClass) => ({ race, heroClass }))))(
    'shows a $race $heroClass, at rest and while it casts',
    (hero) => {
      const view = createGladeView(readSprites());
      const simulation = createSimulation(1, { heroes: [hero], onEvent: (event) => view.handle(event) });
      const { state } = simulation;
      const shoot = (): Uint8Array => {
        const picture = createPicture(640, 360);
        view.draw(picture, state, 1);
        expect(picture.pixels.every((code) => colors.has(code))).toBe(true);
        return picture.pixels.slice();
      };
      const wait = (steps: number): void => {
        for (let count = 0; count < steps; count += 1) {
          simulation.step();
          view.update(STEP, state, 1);
        }
      };
      /** Pixels around the first hero that are different. */
      const changes = (a: Uint8Array, b: Uint8Array): number =>
        a.reduce((sum, code, at) => sum + Number(code !== b[at] && Math.hypot((at % 640) - 403, Math.floor(at / 640) - 255) < 22), 0);

      wait(60);
      const atRest = shoot();
      simulation.send({ type: 'start-wave' });
      wait(120);
      const [enemy] = state.enemies;
      simulation.send({ type: 'cast-spell', hero: 0, x: enemy?.x ?? 0, z: enemy?.z ?? 0 });
      wait(8);
      expect(state.spells).toHaveLength(1);
      expect(changes(atRest, shoot())).toBeGreaterThan(60);
    },
  );
});
