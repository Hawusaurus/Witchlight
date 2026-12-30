import { type Enemy, type Tower, towers } from '../../sim';
import { glowCode, lighter } from '../palette';
import { ENEMY_CHEST, ENEMY_FEET, type Spot, type TowerPlaces } from '../places';
import { powerOf } from '../power';
import { heartOf } from '../sprites';
import { flash, shockRing } from './flashes';
import { clamp, createBlobs, easeOut, type Layers, TURN } from './shapes';
import type { Stage } from './stage';

const CLOUD: Layers = [
  [3.6, glowCode('blue', 1)],
  [1.6, glowCode('plum', 2)],
  [-1.2, glowCode('plum', 3)],
];
const BURST = [glowCode('plum', 1), glowCode('plum', 3), glowCode('gold', 3)] as const;
const FLIGHT = 0.5;
/** Puffs in the cloud of one enemy, and about so many for all together. In a crowd the enemies have to stay visible. */
const PUFFS = 9;
const MOST_PUFFS = 36;
const FEWEST_PUFFS = 3;
/** Seconds that a puff takes to settle on an enemy. */
const SETTLE = 0.36;
const PUFF_PAUSE = 0.028;
const blobs = createBlobs();

/** A cloud of pollen drifts from the flower to every enemy and settles on it. */
export function bloom(stage: Stage, places: TowerPlaces, tower: Tower, enemies: readonly Enemy[]): void {
  const [foot, heart] = [places.footOf(tower), heartOf(tower.kind)];
  const from: Spot = { x: foot.x + heart.x, y: foot.y + heart.y };
  const power = powerOf(tower);
  /** Parts that the tower has more than the smallest one with pollen. */
  const more = towers[tower.kind].parts.length - 2;
  flash(stage, from, 20 + more * 6, 8, BURST, 0.2 + more * 0.04);
  stage.spray({ ...from, y: foot.y, height: foot.y - from.y }, {
    kind: 'plumStar',
    count: 14 + more * 4 + Math.round(power * 8),
    speed: [100, 120 + more * 20],
    rise: [0, 40],
    life: [0.6, 1.1],
  });
  if (more > 0) {
    burst(stage, from, foot, 26 + more * 13 + power * 6);
    shockRing(stage, foot, 34 + more * 14, 4, [BURST[0], BURST[1]], 0.5, 0.04);
  }
  const puffs = Math.max(FEWEST_PUFFS, Math.min(PUFFS, Math.floor(MOST_PUFFS / enemies.length)));
  const size = 1 + more * 0.08;
  enemies.forEach((enemy, index) => drift(stage, from, enemy, index % 2 === 0 ? 1 : -1, puffs, size));
}

/** The flower of a large tower breathes out a ring of clouds. */
function burst(stage: Stage, { x, y }: Spot, foot: Spot, radius: number): void {
  const COUNT = 10;
  const turn = stage.between(0, TURN);
  stage.play({
    layer: 'above',
    life: 0.55,
    draw(picture, t) {
      const [out, size] = [easeOut(t), 6.5 * Math.min(1, t * 6) * (1 - t ** 2)];
      for (let index = 0; index < COUNT; index += 1) {
        const angle = turn + (index / COUNT) * TURN + out * 0.7;
        const way = radius * (0.25 + 0.75 * out) * (index % 2 === 0 ? 1 : 0.78);
        // It sinks from the flower to the ground.
        const down = y + (foot.y - 6 - y) * out * 0.7;
        blobs.add(x + Math.cos(angle) * way, down + Math.sin(angle) * way * 0.6, size * (index % 2 === 0 ? 1 : 0.7));
      }
      blobs.draw(picture, CLOUD, true);
    },
  });
}

function drift(stage: Stage, from: Spot, enemy: Enemy, side: number, count: number, large: number): void {
  const puffs = Array.from({ length: count }, (_, index) => ({
    delay: index * PUFF_PAUSE,
    size: stage.between(2.6, 6) * large,
    angle: (index / count) * TURN * 2,
    bend: side * stage.between(8, 22),
  }));
  const life = FLIGHT + count * PUFF_PAUSE + SETTLE;
  /** Where the middle of the stream is after a share of its way. */
  const placeOn = (share: number, bend: number): Spot => {
    const { x, y } = stage.whereIs(enemy);
    const out = Math.sin(Math.PI * share);
    return { x: from.x + (x - from.x) * share + out * bend, y: from.y + (y + ENEMY_CHEST - from.y) * share - out * 14 };
  };
  stage.play({
    layer: 'above',
    life,
    draw(picture, _t, age) {
      for (const { delay, size, angle, bend } of puffs) {
        const own = age - delay;
        if (own <= 0) continue;
        const share = 1 - (1 - clamp(own / FLIGHT)) ** 1.8;
        const { x, y } = placeOn(share, bend);
        // When they arrive, they circle around the enemy, sink to its feet and get smaller.
        const settled = clamp((own - FLIGHT) / SETTLE);
        const wide = 3 + 9 * easeOut(clamp(own / FLIGHT));
        const turn = angle + own * 5 * side;
        blobs.add(
          x + Math.cos(turn) * wide,
          y + Math.sin(turn) * wide * 0.55 + settled * 13,
          size * Math.min(1, own * 9) * (1 - settled),
        );
      }
      blobs.draw(picture, CLOUD, true);
    },
    update(seconds, t) {
      if (t < 0.1 || t > 0.75) return;
      for (let left = stage.often(15, seconds); left > 0; left -= 1) {
        const { x, y } = placeOn(clamp(t * 1.7 - stage.between(0, 0.3)), side * 14);
        stage.throwOne('silverStar', {
          x: x + stage.between(-9, 9),
          y: y + 16,
          height: 16 + stage.between(-7, 7),
          life: stage.between(0.35, 0.7),
        });
      }
    },
  });
  stage.play({
    layer: 'below',
    life,
    draw(picture, t) {
      const { x, y } = stage.whereIs(enemy);
      const size = 20 * Math.sin(Math.PI * t);
      if (size > 2) picture.glow(x, y + ENEMY_FEET, size, size * 0.6, lighter);
    },
  });
}
