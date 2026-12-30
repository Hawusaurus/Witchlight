import type { Decoy, SimulationState } from '../../sim';
import { paintShadow } from '../ground';
import { colorCode, glowCode } from '../palette';
import type { Picture } from '../picture';
import { ENEMY_FEET, spotOf, type Thing } from '../places';
import type { Sprites } from '../sprites';
import { letters } from './art';
import type { HeadRoom, Sign } from './headroom';
import { flash } from './flashes';
import { clamp, createBlobs, easeOut, type Layers, TURN } from './shapes';
import type { Stage } from './stage';

const HOP = 0.42;
const DUST: Layers = [
  [1, colorCode('dirt', 1)],
  [0, colorCode('dirt', 3)],
  [-1.4, colorCode('dirt', 4)],
];
const STUFFING: Layers = [
  [1.1, glowCode('bone', 0)],
  [0, glowCode('bone', 1)],
  [-1.3, glowCode('bone', 2)],
];
const blobs = createBlobs();

const heart = letters(
  ['.hh.hh/hllhhhh/hlhhhhd/hhhhhhd/.hhhhd/..hhd/...d'],
  { h: glowCode('pink', 0), l: glowCode('pink', 1), d: glowCode('blood', 2) },
  glowCode('blood', 0),
);
const note = letters(
  ['..nnnn/..n..n/..n..n/..n..n/.nn.nn/nnnnnn/.n..n'],
  { n: glowCode('gold', 1) },
  glowCode('fox', 0),
);

interface Toy extends Thing {
  readonly id: number;
  readonly x: number;
  age: number;
}

export interface Decoys {
  place(decoy: Decoy): void;
  /** It bursts, and its stuffing flies. */
  burst(decoy: Decoy): void;
  /** Every toy bursts. */
  end(): void;
  update(seconds: number, state: SimulationState): void;
  drawBelow(picture: Picture): void;
  things(): readonly Thing[];
  drawAbove(picture: Picture): void;
  clear(): void;
}

/** A toy that stands on the path, and how much fun the enemies have with it. */
export function createDecoys(stage: Stage, sprites: Sprites, room: HeadRoom): Decoys {
  let toys: Toy[] = [];
  /** What rises above every enemy that plays. */
  const joys = new Map<number, Sign>();
  let time = 0;

  /** Pixels above the ground: it falls out of the air and hops once more. */
  const heightOf = (age: number): number => {
    const t = age / HOP;
    if (t >= 1) return 0;
    return t < 0.45 ? 26 * (1 - (t / 0.45) ** 2) : 9 * Math.sin((Math.PI * (t - 0.45)) / 0.55);
  };

  function puff({ x, y }: Toy, layers: Layers, count: number, reach: number, rise: number): void {
    const puffs = Array.from({ length: count }, (_, index) => ({
      angle: (index / count) * TURN + stage.between(-0.25, 0.25),
      size: stage.between(2.4, 4.4),
    }));
    stage.play({
      layer: 'among',
      y: y + 1,
      life: 0.45,
      draw(picture, t) {
        const way = 4 + (reach - 4) * easeOut(t);
        for (const { angle, size } of puffs) {
          blobs.add(x + Math.cos(angle) * way, y - rise + Math.sin(angle) * way * 0.5 - t * 5, size * (1 - t * t));
        }
        blobs.draw(picture, layers);
      },
    });
  }

  function pop(toy: Toy): void {
    const { x, y } = toy;
    flash(stage, { x, y: y - 14 }, 17, 8, [glowCode('fox', 1), glowCode('gold', 2), glowCode('gold', 3)], 0.18);
    puff(toy, STUFFING, 10, 19, 13);
    stage.spray({ x, y, height: 14 }, { kind: 'goldStar', count: 8, speed: [50, 100], rise: [20, 80], life: [0.4, 0.8] });
  }

  function createToy(decoy: Decoy): Toy {
    const spot = spotOf(decoy);
    const [x, y] = [spot.x, spot.y + ENEMY_FEET];
    const toy: Toy = {
      id: decoy.id,
      x,
      y,
      age: 0,
      draw(picture) {
        const { age } = toy;
        const squash = (since: number): number => Math.sin(Math.PI * clamp((age - since) / 0.14));
        const tall = 1 - 0.26 * (squash(HOP * 0.4) + 0.5 * squash(HOP));
        picture.stamp(sprites.decoy, age * 7, x, y - heightOf(age), { stretch: [2 - tall, tall] });
      },
    };
    return toy;
  }

  return {
    place(decoy) {
      const toy = createToy(decoy);
      toys.push(toy);
      stage.later(HOP * 0.42, () => puff(toy, DUST, 9, 18, 0));
      stage.later(HOP * 0.42, () => {
        stage.spray({ ...toy, height: 2 }, { kind: 'crumb', count: 6, speed: [25, 60], rise: [50, 100], life: [0.3, 0.5] });
      });
    },
    burst({ id }) {
      for (const toy of toys) if (toy.id === id) pop(toy);
      toys = toys.filter((toy) => toy.id !== id);
    },
    end() {
      toys.forEach(pop);
      toys = [];
    },
    update(seconds, { phase, enemies }) {
      time += seconds;
      for (const toy of toys) toy.age += seconds;
      // After the night everything stands still, and nobody plays any more.
      const players = phase === 'wave' ? enemies.filter(({ playing }) => playing > 0) : [];
      for (const enemy of players) {
        const joy = joys.get(enemy.id) ?? { x: 0, y: 0, size: 0 };
        const top = room.topOf(enemy);
        room.place(joy, top.x + 12, top.y - 5, seconds);
        joys.set(enemy.id, joy);
      }
      for (const id of joys.keys()) if (!players.some((enemy) => enemy.id === id)) joys.delete(id);
    },
    drawBelow(picture) {
      for (const { x, y, age } of toys) paintShadow(picture, x, y, 8 - heightOf(age) * 0.16);
    },
    things: () => toys,
    drawAbove(picture) {
      for (const [id, { x, y, size }] of joys) {
        // One after another comes up while it plays.
        const beat = time * 1.4 + id * 0.37;
        const t = beat % 1;
        const pop = Math.min(size, t * 7, (1 - t) * 7);
        if (pop < 0.2) continue;
        const sprite = (Math.floor(beat) + id) % 2 === 0 ? heart : note;
        picture.stamp(sprite, 0, x + Math.sin(t * 7), y + 2 - t * 5, { stretch: [pop, pop] });
      }
    },
    clear() {
      toys = [];
      joys.clear();
    },
  };
}
