import { Vector3 } from 'three/webgpu';
import type { SimulationState } from '../sim';
import type { Bolt, Effects } from './effects';
import type { EnemiesView } from './enemies';
import type { TowersView } from './towers';

/** How far a shot rises above the straight line to its target. */
const ARC = 0.7;

interface Flight extends Bolt {
  /** From the foot of the tower to the lamp the shot came out of. */
  readonly offset: Vector3;
  readonly startX: number;
  readonly startZ: number;
  readonly startY: number;
  seen: number;
}

export interface ShotsView {
  /** Ends a flight that has hit its target. */
  land(id: number): void;
  update(state: SimulationState, alpha: number): void;
}

/** Turns the flat shots of the rules into curved flights from the lamp to the enemy's chest. */
export function createShots(towers: TowersView, enemies: EnemiesView, effects: Effects): ShotsView {
  const flights = new Map<number, Flight>();
  const goal = new Vector3();
  const before = new Vector3();
  let picture = 0;

  return {
    land: (id) => void flights.delete(id),
    update({ shots, enemies: walking, towers: standing }, alpha) {
      picture += 1;
      const bolts: Bolt[] = [];
      for (const shot of shots) {
        const target = walking.find(({ id }) => id === shot.targetId);
        const tower = standing.find(({ id }) => id === shot.towerId);
        if (!target || !tower) continue;
        let flight = flights.get(shot.id);
        if (!flight) {
          const start = towers.muzzle(tower, new Vector3());
          flight = {
            id: shot.id,
            position: start.clone(),
            direction: new Vector3(0, 1, 0),
            offset: start.clone().sub(new Vector3(tower.x, start.y, tower.z)),
            startX: tower.x,
            startZ: tower.z,
            startY: start.y,
            seen: picture,
          };
          flights.set(shot.id, flight);
        }
        flight.seen = picture;

        const x = shot.previousX + (shot.x - shot.previousX) * alpha;
        const z = shot.previousZ + (shot.z - shot.previousZ) * alpha;
        enemies.chest(target, alpha, goal);
        const flown = Math.hypot(x - flight.startX, z - flight.startZ);
        const left = Math.hypot(goal.x - x, goal.z - z);
        const progress = flown / Math.max(0.001, flown + left);
        before.copy(flight.position);
        flight.position.set(
          x + flight.offset.x * (1 - progress),
          flight.startY + (goal.y - flight.startY) * progress + Math.sin(progress * Math.PI) * ARC,
          z + flight.offset.z * (1 - progress),
        );
        before.subVectors(flight.position, before);
        if (before.lengthSq() > 1e-6) flight.direction.copy(before).normalize();
        bolts.push(flight);
      }
      for (const [id, { seen, position }] of flights) {
        if (seen === picture) continue;
        flights.delete(id);
        // Its target is gone, so the light goes out in the air.
        if (standing.length > 0) effects.fire(position);
      }
      effects.drawBolts(bolts);
    },
  };
}
