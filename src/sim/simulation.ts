export const STEP_SECONDS = 1 / 30;

export interface SimulationState {
  readonly tick: number;
}

export interface Simulation {
  readonly state: SimulationState;
  /** Moves the game forward by STEP_SECONDS. */
  step(): void;
}

/** The seed has no effect until the first random game rule exists. */
export function createSimulation(_seed: number): Simulation {
  const state = { tick: 0 };

  return {
    state,
    step() {
      state.tick += 1;
    },
  };
}
