import { describe, expect, it } from 'vitest';
import { createPath, gladeMap, listSquares } from '../sim';
import { TILE } from './places';
import { createScenery } from './scenery';
import { fitPicture } from './screen';
import { readSprites } from './test-sprites';

const sprites = readSprites();
const { props, flowers } = createScenery(gladeMap);

/** Whether a sprite standing at x, y has a pixel at this spot of the map. */
function covers({ sprite, x, y }: (typeof props)[number], spotX: number, spotY: number): boolean {
  const { width, height, anchorX, anchorY, frames } = sprites[sprite];
  const [column, row] = [Math.round(spotX - x + anchorX), Math.round(spotY - y + anchorY)];
  return column >= 0 && column < width && row >= 0 && row < height && frames[0]?.[row * width + column] !== 255;
}

describe('createScenery', () => {
  it('never hides the path', () => {
    const path = createPath(gladeMap.path);
    for (let along = 8; along < path.length; along += 0.25) {
      const { x, z } = path.at(along);
      const hidden = props.filter((prop) => covers(prop, x * TILE, z * TILE)).map(({ sprite }) => sprite);
      expect(hidden, `at ${x}, ${z}`).toEqual([]);
    }
  });

  it('never hides a building square', () => {
    for (const { x, z, id } of listSquares(gladeMap)) {
      const hidden = [...props, ...flowers].filter((prop) => covers(prop, x * TILE, z * TILE)).map(({ sprite }) => sprite);
      expect(hidden, `square ${id}`).toEqual([]);
    }
  });

  it('is the same every time', () => {
    expect(createScenery(gladeMap)).toEqual(createScenery(gladeMap));
  });
});

describe('fitPicture', () => {
  it.each([
    [1920, 1080, 3],
    [1280, 720, 2],
    [2560, 1440, 4],
    [1366, 768, 2],
  ])('uses whole pixels in %i x %i', (width, height, scale) => {
    expect(fitPicture(width, height, gladeMap).scale).toBe(scale);
  });

  it.each([
    [960, 540],
    [1000, 900],
    [3440, 1440],
    [5120, 1440],
    [500, 900],
  ])('always shows the whole map in %i x %i', (windowWidth, windowHeight) => {
    const { width, height, scale } = fitPicture(windowWidth, windowHeight, gladeMap);
    expect(width).toBeGreaterThanOrEqual(gladeMap.width * TILE);
    expect(height).toBeGreaterThanOrEqual(gladeMap.depth * TILE);
    expect(width * scale).toBeLessThanOrEqual(windowWidth + scale);
    expect(height * scale).toBeLessThanOrEqual(windowHeight + scale);
  });
});
