import { describe, expect, it } from 'vitest';
import { createSimulation, findMerge, gladeMap, HIGHEST_LEVEL, STEP_SECONDS, type TowerKind, towerKinds, towers } from '../../sim';
import { createEffects } from '../effects';
import { EMPTY } from '../palette';
import { createPicture } from '../picture';
import { createTowerPlaces } from '../places';
import { readSprites } from '../test-sprites';

const single = towerKinds.filter((kind) => towers[kind].parts.length === 1);
/** Every tower that exists: the single ones, and the pairs that merge. */
const pairs = single.flatMap((a, index) => single.slice(index).map((b): [TowerKind, TowerKind] => [a, b]));

/** Plays a busy wave with all towers and hands every picture of it to `look`. */
function play(seconds: number, look: (effects: ReturnType<typeof createEffects>, painted: number) => void) {
  const effects = createEffects(readSprites(), createTowerPlaces(gladeMap));
  const groups = [
    { enemy: 'hollow', count: 30, gap: 0.7, delay: 0 },
    { enemy: 'hound', count: 30, gap: 0.7, delay: 1 },
  ] as const;
  const simulation = createSimulation(3, {
    motes: 10_000,
    waves: [{ strength: 4, bonus: 0, groups }],
    onEvent: effects.handle,
  });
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

describe('createEffects', () => {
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

  it('forgets everything when the game starts again', () => {
    const { simulation, show } = play(6, () => undefined);
    expect(show()).toBeGreaterThan(0);
    simulation.send({ type: 'restart' });
    simulation.step();
    expect(show()).toBe(0);
  });
});
