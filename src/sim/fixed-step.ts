/** Without a cap, returning from a paused window would run a flood of steps. */
const MAX_CATCH_UP_SECONDS = 0.25;

export interface FixedStepper {
  /**
   * Runs every whole step that is due and returns the leftover time as a
   * fraction of a step, from 0 to below 1, for interpolating between steps.
   */
  advance(elapsedSeconds: number): number;
}

export function createFixedStepper(stepSeconds: number, onStep: () => void): FixedStepper {
  let pendingSeconds = 0;

  return {
    advance(elapsedSeconds) {
      pendingSeconds += Math.min(elapsedSeconds, MAX_CATCH_UP_SECONDS);
      while (pendingSeconds >= stepSeconds) {
        pendingSeconds -= stepSeconds;
        onStep();
      }
      return pendingSeconds / stepSeconds;
    },
  };
}
