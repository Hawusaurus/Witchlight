import { describe, expect, it } from 'vitest';
import { createSimulation } from './simulation';

describe('createSimulation', () => {
  it('counts one tick per step', () => {
    const simulation = createSimulation(1);
    expect(simulation.state.tick).toBe(0);
    simulation.step();
    simulation.step();
    expect(simulation.state.tick).toBe(2);
  });
});
