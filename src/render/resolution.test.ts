import { describe, expect, it } from 'vitest';
import { createResolutionControl } from './resolution';

/** Plays for a while on a pretend computer that needs this many seconds per frame at a given scale. */
function play(
  seconds: number,
  frameTime: (scale: number, now: number) => number,
  workTime: (scale: number) => number | undefined = () => undefined,
) {
  let scale = 1;
  const changes: number[] = [];
  const control = createResolutionControl((next) => {
    scale = next;
    changes.push(next);
  });
  for (let now = 0; now < seconds; ) {
    const frame = frameTime(scale, now);
    control(frame, workTime(scale));
    now += frame;
  }
  return { scale, changes };
}

/** A screen with 60 Hz shows every picture for at least a sixtieth of a second. */
const at60Hz = (work: number): number => Math.max(1 / 60, work);

describe('createResolutionControl', () => {
  it('keeps the full resolution while the game runs smoothly', () => {
    expect(play(60, () => 1 / 60).changes).toEqual([]);
  });

  it('goes down until the game runs smoothly', () => {
    const { changes } = play(10, (scale) => at60Hz(0.03 * scale * scale));
    expect(changes).toEqual([0.85, 0.72]);
  });

  it('returns to the full resolution once the computer has time again', () => {
    const { scale } = play(120, (scale, now) => at60Hz((now < 10 ? 0.026 : 0.012) * scale * scale));
    expect(scale).toBe(1);
  });

  it('tries a higher resolution less and less often when it is too much', () => {
    const { changes } = play(300, (scale) => at60Hz(0.022 * scale * scale));
    expect(changes.length).toBeLessThan(12);
  });

  it('keeps the full resolution when a lower one does not help', () => {
    const { scale, changes } = play(60, () => 1 / 30);
    expect(changes).toEqual([0.85, 1]);
    expect(scale).toBe(1);
  });

  it('keeps the full resolution when pictures are late but the graphics chip has time', () => {
    const late = (_: number, now: number): number => (Math.floor(now / 3) % 2 === 0 ? 1 / 60 : 1 / 40);
    expect(play(120, late, () => 0.008).changes).toEqual([]);
  });

  it('goes down when the graphics chip itself is overloaded', () => {
    const work = (scale: number): number => 0.03 * scale * scale;
    expect(play(10, (scale) => at60Hz(work(scale)), work).changes).toEqual([0.85, 0.72]);
  });

  it('ignores the time while the window was hidden', () => {
    const { changes } = play(120, (_, now) => (Math.floor(now) % 5 === 0 ? 0.9 : 1 / 60));
    expect(changes).toEqual([]);
  });
});
