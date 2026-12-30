import { describe, expect, it } from 'vitest';
import { createFixedStepper } from './fixed-step';

function createCountingStepper(stepSeconds: number) {
  let steps = 0;
  const stepper = createFixedStepper(stepSeconds, () => {
    steps += 1;
  });
  return { advance: stepper.advance, steps: () => steps };
}

describe('createFixedStepper', () => {
  it('waits for a whole step and reports the part that has passed', () => {
    const { advance, steps } = createCountingStepper(0.125);
    expect(advance(0.0625)).toBe(0.5);
    expect(steps()).toBe(0);
    expect(advance(0.0625)).toBe(0);
    expect(steps()).toBe(1);
  });

  it('runs several steps in one call and keeps the leftover', () => {
    const { advance, steps } = createCountingStepper(0.0625);
    expect(advance(0.21875)).toBe(0.5);
    expect(steps()).toBe(3);
  });

  it('loses no time over many frames that do not divide into steps', () => {
    const stepSeconds = 1 / 30;
    const frameSeconds = 1 / 144;
    const frames = 144 * 60;
    const { advance, steps } = createCountingStepper(stepSeconds);

    let leftover = 0;
    for (let frame = 0; frame < frames; frame += 1) {
      leftover = advance(frameSeconds);
      expect(leftover).toBeGreaterThanOrEqual(0);
      expect(leftover).toBeLessThan(1);
    }

    expect(steps() + leftover).toBeCloseTo((frames * frameSeconds) / stepSeconds, 6);
  });

  it('catches up on at most 0.25 seconds per call', () => {
    const { advance, steps } = createCountingStepper(0.0625);
    expect(advance(60)).toBe(0);
    expect(steps()).toBe(4);
  });
});
