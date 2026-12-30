/** Shares of the full resolution that the scene can be drawn at. */
export const RESOLUTION_STEPS = [1, 0.85, 0.72, 0.6] as const;
/** Slower than this counts as too slow, in seconds per frame. */
const SLOW_FRAME = 1 / 52;
/** With less work than this per frame, the graphics chip is not what makes the game slow. */
const BUSY = 0.012;
/** A longer gap means that the window was hidden, not that the game is slow. */
const PAUSE = 0.25;
const FRAMES_PER_CHECK = 60;
/** Checks to skip after the start, while the graphics driver is still preparing. */
const SETTLING_CHECKS = 2;
/** Seconds of smooth play before a higher resolution gets another try. */
const FIRST_WAIT = 15;
const LONGEST_WAIT = 240;
/** A lower resolution has to speed the game up by at least this share, or it is not worth it. */
const WORTHWHILE = 0.06;

/**
 * Lowers the resolution of the scene while the graphics chip cannot keep up, and
 * raises it again later. Call the returned function once per frame with the
 * seconds since the last one, and with the seconds the graphics chip worked on a
 * recent frame if they are known. Frames can also be late for other reasons, such
 * as a screen connected by USB, and a softer picture would not help then.
 */
export function createResolutionControl(apply: (scale: number) => void): (seconds: number, work?: number) => void {
  let step = 0;
  let settling: number = SETTLING_CHECKS;
  let frames = 0;
  let total = 0;
  let worked = 0;
  let measured = 0;
  let smoothTime = 0;
  let wait = FIRST_WAIT;
  /** Seconds per frame before the last step down, until that step has been judged. */
  let before: number | undefined;

  const change = (next: number): void => {
    step = next;
    smoothTime = 0;
    apply(RESOLUTION_STEPS[step] ?? 1);
  };

  const startOver = (): void => {
    frames = 0;
    total = 0;
    worked = 0;
    measured = 0;
  };

  return (seconds, work) => {
    if (seconds > PAUSE) {
      startOver();
      return;
    }
    frames += 1;
    total += seconds;
    if (work !== undefined) {
      worked += work;
      measured += 1;
    }
    if (frames < FRAMES_PER_CHECK) return;
    const average = total / frames;
    const elapsed = total;
    const overloaded = average > SLOW_FRAME && (measured === 0 || worked / measured > BUSY);
    startOver();
    if (settling > 0) {
      settling -= 1;
      return;
    }

    if (before !== undefined && average > before * (1 - WORTHWHILE)) {
      // Something else is slow, such as the processor or a 30 Hz screen.
      before = undefined;
      wait = LONGEST_WAIT;
      change(step - 1);
      smoothTime = -LONGEST_WAIT;
      return;
    }
    before = undefined;
    if (overloaded) {
      if (step === RESOLUTION_STEPS.length - 1 || smoothTime < 0) {
        smoothTime = Math.min(0, smoothTime + elapsed);
        return;
      }
      before = average;
      change(step + 1);
      return;
    }
    smoothTime += elapsed;
    if (step > 0 && smoothTime >= wait) {
      // If this turns out to be too much, the next try comes later.
      wait = Math.min(LONGEST_WAIT, wait * 2);
      change(step - 1);
    }
  };
}
