import { describe, expect, it } from 'vitest';
import { createRandom, gladeMap, smoothPath } from '../sim';
import { CAMERA_TILT } from './camera';
import { FOREST_LAYERS, scatter, type TakenSpace } from './scatter';
import { createTerrain } from './terrain';

const terrain = createTerrain(gladeMap);

function placeAll() {
  const random = createRandom(1307);
  const taken: TakenSpace[] = [];
  return FOREST_LAYERS.map((layer) => ({ layer, spots: scatter(gladeMap, terrain, layer, random, taken) }));
}

describe('forest placement', () => {
  const placed = placeAll();

  it('puts something of every layer on the map', () => {
    for (const { layer, spots } of placed) {
      expect(spots.length, layer.models[0]).toBeGreaterThan(0);
    }
  });

  it('is the same every time', () => {
    expect(placeAll().map(({ spots }) => spots)).toEqual(placed.map(({ spots }) => spots));
  });

  it('keeps the path itself free', () => {
    for (const { layer, spots } of placed) {
      for (const { x, z } of spots) {
        expect(terrain.pathDistance(x, z), layer.models[0]).toBeGreaterThan(gladeMap.pathWidth / 2);
      }
    }
  });

  it('never puts a tree where it would hide the path from the camera', () => {
    const path = smoothPath(gladeMap.path);
    for (const { layer, spots } of placed) {
      if (!layer.height) continue;
      for (const { x, z, size } of spots) {
        const hidden = (layer.height * size * (layer.solid ?? 1)) / Math.tan(CAMERA_TILT);
        const covers = path.some((point) => Math.abs(point.x - x) < 0.8 && point.z < z && point.z > z - hidden);
        expect(covers, `${layer.models[0]} at ${x.toFixed(1)}, ${z.toFixed(1)}`).toBe(false);
      }
    }
  });
});
