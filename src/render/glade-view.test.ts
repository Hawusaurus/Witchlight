import { describe, expect, it } from 'vitest';
import data from '../../assets/sprites/sprites.json';
import { classNames, createSimulation, raceNames } from '../sim';
import { createGladeView } from './glade-view';
import { colorCode, glowCode, type Ramp } from './palette';
import { createPicture } from './picture';
import { readSprites } from './test-sprites';

const STEP = 1 / 30;
const colors = new Set(
  Object.entries(data.ramps).flatMap(([ramp, steps]) =>
    steps.flatMap((_, step) => [colorCode(ramp as Ramp, step), glowCode(ramp as Ramp, step)]),
  ),
);

describe('createGladeView', () => {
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
