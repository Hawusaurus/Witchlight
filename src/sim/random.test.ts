import { describe, expect, it } from 'vitest';
import { createRandom } from './random';

function sequence(seed: number): number[] {
  const random = createRandom(seed);
  return Array.from({ length: 1000 }, () => random.next());
}

describe('createRandom', () => {
  it('gives the same sequence for the same seed', () => {
    expect(sequence(42)).toEqual(sequence(42));
  });

  it('gives different sequences for different seeds', () => {
    expect(sequence(1)).not.toEqual(sequence(2));
  });

  it('keeps next() from 0 to below 1', () => {
    for (const value of sequence(7)) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });

  it('reaches every whole number in the int() range, both ends included', () => {
    const random = createRandom(7);
    const seen = new Set(Array.from({ length: 1000 }, () => random.int(-2, 3)));
    expect([...seen].sort((a, b) => a - b)).toEqual([-2, -1, 0, 1, 2, 3]);
  });
});
