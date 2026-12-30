import { glowCode, glowing } from '../palette';
import type { Picture } from '../picture';
import type { Spot } from '../places';
import { clamp, createBlobs, type Layers } from './shapes';
import type { Stage } from './stage';

const MOTE: Layers = [
  [1, glowCode('fox', 2)],
  [0, glowCode('gold', 1)],
  [-1, glowCode('gold', 3)],
];
const MOST = 60;
const SECONDS = 1.35;
/** Seconds that the tail is long. */
const TAIL = 0.045;

interface Mote {
  /** Starts below 0, so that they fly one after another. */
  age: number;
  readonly from: Spot;
  /** Two spots that pull the way into a curve. */
  readonly lift: Spot;
  readonly swing: Spot;
}

export interface Motes {
  /** Sends the light home that an enemy had stolen. */
  release(from: Spot, count: number): void;
  update(seconds: number): void;
  draw(picture: Picture): void;
  clear(): void;
}

export function createMotes(stage: Stage, home: Spot): Motes {
  let motes: Mote[] = [];
  const blobs = createBlobs();

  /** Floats up slowly, then races home. */
  function placeAt({ from, lift, swing }: Mote, age: number): Spot {
    const t = clamp(age / SECONDS);
    const way = 0.42 * t * (1 - t) + t ** 2.3;
    const back = 1 - way;
    const mix = (axis: 'x' | 'y'): number =>
      from[axis] * back ** 3 + 3 * lift[axis] * back ** 2 * way + 3 * swing[axis] * back * way ** 2 + home[axis] * way ** 3;
    return { x: mix('x'), y: mix('y') };
  }

  return {
    release(from, count) {
      for (let index = 0; index < count && motes.length < MOST; index += 1) {
        const side = stage.between(-1, 1);
        motes.push({
          // The enemy bursts first.
          age: -0.12 - index * 0.1,
          from: { x: from.x + stage.between(-5, 5), y: from.y + stage.between(-5, 5) },
          lift: { x: from.x + side * 45, y: Math.max(8, from.y - stage.between(45, 75)) },
          swing: { x: (from.x + home.x) / 2 + side * 50, y: Math.max(8, Math.min(from.y, home.y) - stage.between(10, 50)) },
        });
      }
    },
    update(seconds) {
      for (const mote of motes) mote.age += seconds;
      const arrived = motes.filter(({ age }) => age >= SECONDS);
      if (arrived.length === 0) return;
      motes = motes.filter(({ age }) => age < SECONDS);
      for (let index = 0; index < Math.min(3, arrived.length); index += 1) {
        stage.spray({ x: home.x, y: home.y + 16, height: 16 }, {
          kind: 'mintStar',
          count: 3,
          speed: [30, 60],
          rise: [10, 50],
          life: [0.3, 0.5],
        });
      }
    },
    draw(picture) {
      for (const mote of motes) {
        if (mote.age < 0) continue;
        const size = 2.4 * Math.min(1, mote.age * 8);
        const [head, end] = [placeAt(mote, mote.age), placeAt(mote, mote.age - TAIL)];
        const steps = Math.min(24, Math.ceil(Math.hypot(head.x - end.x, head.y - end.y) / 2) + 1);
        for (let step = 1; step <= steps; step += 1) {
          const { x, y } = placeAt(mote, mote.age - TAIL * (1 - step / steps));
          blobs.add(x, y, size * (step / steps) ** 1.4);
        }
        picture.glow(head.x, head.y, 7, 7, glowing);
      }
      blobs.draw(picture, MOTE);
    },
    clear() {
      motes = [];
    },
  };
}
