import { Color, Euler, Group, Matrix4, Quaternion, Vector3 } from 'three/webgpu';
import { type Binding, BINDING_GROWTH_SECONDS, distanceBetween, type GroundPoint, towers as towerData } from '../sim';
import { createCrowd } from './crowd';
import type { Flame } from './effects';
import type { Lamp } from './lamp-light';
import { createMatteMaterial, type MatteOptions } from './materials';
import type { ModelLibrary } from './models';
import { palette } from './palette';
import type { Terrain } from './terrain';

const MODELS = ['hedge_a', 'hedge_b', 'hedge_c'] as const;
const CAPACITY = 96;
/** Units between two pieces. */
const PACE = 0.8;
/** Seconds that a single piece needs to shoot up. */
const SPROUT = 0.45;
/** Seconds after its start until a piece catches fire. */
const KINDLE = 0.35;
const FIRE_LIGHT = new Color(palette.mint).lerp(new Color(palette.core), 0.35);

interface Piece extends GroundPoint {
  readonly model: number;
  readonly turn: number;
  readonly size: number;
  /** Seconds after the binding was made. */
  readonly start: number;
}

interface Hedge {
  readonly since: number;
  readonly pieces: readonly Piece[];
  settled: boolean;
}

export interface HedgesView {
  readonly object: Group;
  /** The spots a binding covers. */
  cover(binding: Binding): readonly GroundPoint[];
  /** Tells whether the light of the fire changed, and whether finished hedges came or went. */
  update(bindings: readonly Binding[], now: number): { readonly lampsChanged: boolean; readonly standingChanged: boolean };
  readonly flames: readonly Flame[];
  readonly lamps: readonly Lamp[];
}

/** A number from 0 to 1 that always stays the same for the same piece. */
const chance = (seed: number): number => {
  const value = Math.sin(seed * 127.1) * 43758.5453;
  return value - Math.floor(value);
};

/** Rows of burning brambles between bound towers. They grow from both towers until they meet. */
export function createHedges(terrain: Terrain, models: ModelLibrary, options: MatteOptions): HedgesView {
  const object = new Group();
  object.name = 'Hedges';
  const matte = createMatteMaterial({ ...options, lamps: options.lamps.mul(0.25) });
  const crowds = MODELS.map((name) => {
    const parts = models.get(name);
    if (!parts) throw new Error(`The model files have no "${name}"`);
    const crowd = createCrowd(parts, matte, { capacity: CAPACITY, castShadow: true });
    object.add(crowd.object);
    return crowd;
  });

  const layOut = ({ id, towers: [a, b] }: Binding): readonly Piece[] => {
    const length = distanceBetween(a, b);
    const start = towerData[a.kind].radius;
    const room = length - start - towerData[b.kind].radius;
    const count = Math.max(1, Math.round(room / PACE) + 1);
    const along = Math.atan2(-(b.z - a.z), b.x - a.x);
    return Array.from({ length: count }, (_, index) => {
      const seed = id * 31 + index;
      const share = (start + (count === 1 ? room / 2 : (index / (count - 1)) * room)) / length;
      const aside = (chance(seed + 0.3) - 0.5) * 0.22;
      return {
        x: a.x + (b.x - a.x) * share + Math.sin(along) * aside,
        z: a.z + (b.z - a.z) * share + Math.cos(along) * aside,
        // Never the same piece twice in a row.
        model: (index * 2 + Math.floor(chance(id) * 3)) % MODELS.length,
        turn: along + (chance(seed) < 0.5 ? Math.PI : 0) + (chance(seed + 0.6) - 0.5) * 0.4,
        size: 0.92 + chance(seed + 0.9) * 0.22,
        start: (0.5 - Math.abs(share - 0.5)) * 2 * (BINDING_GROWTH_SECONDS - SPROUT),
      };
    });
  };

  const hedges = new Map<number, Hedge>();
  let flames: Flame[] = [];
  let lamps: Lamp[] = [];
  const place = new Matrix4();
  const spot = new Vector3();
  const turn = new Quaternion();
  const angles = new Euler();
  const size = new Vector3();

  return {
    object,
    get flames() {
      return flames;
    },
    get lamps() {
      return lamps;
    },
    cover: layOut,
    update(bindings, now) {
      let standingChanged = bindings.length < hedges.size;
      let lampsChanged = standingChanged;
      if (standingChanged) {
        const alive = new Set(bindings.map(({ id }) => id));
        for (const id of hedges.keys()) if (!alive.has(id)) hedges.delete(id);
      }
      flames = [];
      lamps = [];
      for (const crowd of crowds) crowd.begin();
      for (const binding of bindings) {
        const hedge = hedges.get(binding.id) ?? { since: now, pieces: layOut(binding), settled: false };
        hedges.set(binding.id, hedge);
        const age = now - hedge.since;
        if (!hedge.settled) {
          lampsChanged = true;
          standingChanged ||= hedge.settled = age >= BINDING_GROWTH_SECONDS + KINDLE;
        }
        hedge.pieces.forEach(({ x, z, model, turn: facing, size: scale, start }, index) => {
          const t = Math.min(1, Math.max(0, (age - start) / SPROUT)) - 1;
          const grown = 1 + 2.4 * t ** 3 + 1.4 * t ** 2;
          const y = terrain.height(x, z);
          const wind = Math.sin(now * 1.9 + x + z * 2) * 0.03;
          place.compose(
            spot.set(x, y - (1 - Math.min(1, grown)) * 0.5, z),
            turn.setFromEuler(angles.set(wind, facing, wind)),
            size.set(scale * (0.5 + 0.5 * grown), scale * Math.max(0.01, grown), scale * (0.5 + 0.5 * grown)),
          );
          crowds[model]?.add(place);
          const strength = Math.min(1, Math.max(0, (age - start - KINDLE) / 0.5));
          if (strength === 0) return;
          flames.push({ id: binding.id + index / 32, x, y, z, size: 1.7 + chance(binding.id + index) * 0.6, strength });
          lamps.push({ x, z, strength: strength * 0.2, color: FIRE_LIGHT });
        });
      }
      for (const crowd of crowds) crowd.end();
      return { lampsChanged, standingChanged };
    },
  };
}
