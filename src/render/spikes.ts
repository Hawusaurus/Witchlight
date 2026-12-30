import { Euler, type Group, Matrix4, Quaternion, Vector3 } from 'three/webgpu';
import type { GroundPoint } from '../sim';
import { createCrowd } from './crowd';
import { createMatteMaterial, type MatteOptions } from './materials';
import type { ModelLibrary } from './models';
import type { Terrain } from './terrain';

const CAPACITY = 128;
/** Seconds that thorns need to shoot up, stay, and sink back. */
const UP = 0.09;
const STAY = 0.16;
const DOWN = 0.32;
/** They come up a little in front of the enemy, so that its body does not hide them. */
const AHEAD = 0.4;
const SIZE = 1.3;

export interface SpikesView {
  readonly object: Group;
  /** Lets thorns shoot out of the ground here. */
  shoot(spot: GroundPoint): void;
  update(now: number): void;
}

/** The thorns that a Thorn tower drives through the ground. */
export function createSpikes(terrain: Terrain, models: ModelLibrary, options: MatteOptions): SpikesView {
  const parts = models.get('thorn_spikes');
  if (!parts) throw new Error('The model files have no "thorn_spikes"');
  const crowd = createCrowd(parts, createMatteMaterial(options), { capacity: CAPACITY });
  let growing: (GroundPoint & { readonly turn: number; readonly since: number })[] = [];
  let last = 0;
  let shot = 0;
  const place = new Matrix4();
  const spot = new Vector3();
  const turn = new Quaternion();
  const size = new Vector3();
  const angles = new Euler();

  return {
    object: crowd.object,
    shoot({ x, z }) {
      shot += 1;
      growing.push({ x, z, turn: shot * 2.4, since: last });
    },
    update(now) {
      last = now;
      growing = growing.filter(({ since }) => now - since < UP + STAY + DOWN);
      crowd.begin();
      for (const { x, z, turn: facing, since } of growing) {
        const age = now - since;
        const up = Math.min(1, age / UP);
        const down = Math.max(0, (age - UP - STAY) / DOWN);
        const height = Math.max(0.01, up * (1 - down ** 2));
        spot.set(x, terrain.height(x, z), z + AHEAD);
        size.set(0.55 + 0.45 * height, height, 0.55 + 0.45 * height).multiplyScalar(SIZE);
        crowd.add(place.compose(spot, turn.setFromEuler(angles.set(0, facing, 0)), size));
      }
      crowd.end();
    },
  };
}
