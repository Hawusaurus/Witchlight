import { describe, expect, it } from 'vitest';
import data from '../../assets/sprites/sprites.json';
import { createSimulation, type GameEvent, HIGHEST_LEVEL, type TowerKind, towerKinds, towers } from '../sim';
import { createGladeView } from './glade-view';
import { colorCode, glowCode, type Ramp } from './palette';
import { createPicture } from './picture';
import { readSprites } from './test-sprites';

const STEP = 1 / 30;
/** For every code whether it is one of the shared colours. */
const isColor = new Uint8Array(256);
for (const [ramp, steps] of Object.entries(data.ramps)) {
  steps.forEach((_, step) => {
    for (const code of [colorCode(ramp as Ramp, step), glowCode(ramp as Ramp, step)]) isColor[code] = 1;
  });
}
const kindsOf = (parts: number): readonly TowerKind[] => towerKinds.filter((kind) => towers[kind].parts.length === parts);
const singleFor = (kind: TowerKind, part: number): TowerKind =>
  kindsOf(1).find((single) => towers[single].parts[0] === towers[kind].parts[part]) ?? 'lantern';

/** Plays a night with one plot for each of these towers, draws it and collects what happens. */
function drawNight(kinds: readonly TowerKind[]): ReadonlySet<GameEvent['type']> {
  const seen = new Set<GameEvent['type']>();
  const view = createGladeView(readSprites());
  const strong = { strength: 6, bonus: 0, groups: [{ enemy: 'hollow', count: 12, gap: 0.7, delay: 0 }] } as const;
  const simulation = createSimulation(1, {
    motes: 100_000,
    heroes: [
      { race: 'fox', heroClass: 'hunter' },
      { race: 'bear', heroClass: 'witch' },
    ],
    waves: [strong, { ...strong, strength: 4000, groups: [{ enemy: 'hound', count: 30, gap: 0.2, delay: 0 }] }],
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
    if (state.tick % 15 > 0) return;
    view.draw(picture, state, 1);
    let wrong = -1;
    for (let index = 0; index < picture.pixels.length; index += 1) if (isColor[picture.pixels[index] ?? 0] === 0) wrong = index;
    expect(wrong, `pixel ${wrong} in step ${state.tick}`).toBe(-1);
  };

  kinds.forEach((kind, plot) => {
    towers[kind].parts.forEach((_, part) => {
      simulation.send({ type: 'place-tower', tower: singleFor(kind, part), square: plot * 4 + part });
    });
  });
  step();
  const idOn = (square: number): number => state.towers.find(({ squares }) => squares.includes(square))?.id ?? -1;
  for (const part of [1, 2, 3]) {
    kinds.forEach((_, plot) => simulation.send({ type: 'merge-towers', towers: [idOn(plot * 4), idOn(plot * 4 + part)] }));
    step();
  }
  expect(state.towers.map(({ kind }) => kind).sort()).toEqual([...kinds].sort());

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
  return seen;
}

/** Whole nights take a while on a slow computer. */
const PATIENCE = 30_000;

describe('a night in the glade uses only the shared colours', () => {
  it('with small towers', { timeout: PATIENCE }, () => {
    expect([...drawNight([...kindsOf(1), ...kindsOf(2)])].sort()).toEqual(
      ([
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
      ] satisfies GameEvent['type'][]).sort(),
    );
  });

  it('with towers of three', { timeout: PATIENCE }, () => {
    expect(drawNight(kindsOf(3))).toContain('shot-jumped');
  });

  it('with towers of four', { timeout: PATIENCE }, () => {
    expect(drawNight(kindsOf(4))).toContain('shot-jumped');
  });
});
