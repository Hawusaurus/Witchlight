import type { Enemy, Tower } from '../../sim';
import { glowCode, lighter } from '../palette';
import { ENEMY_CHEST, ENEMY_FEET, type Spot, type TowerPlaces } from '../places';
import { powerOf } from '../power';
import { heartOf } from '../sprites';
import { flash } from './hits';
import { clamp, createBlobs, easeOut, type Layers, TURN } from './shapes';
import type { Stage } from './stage';

const CLOUD: Layers = [
  [3.6, glowCode('blue', 1)],
  [1.6, glowCode('plum', 2)],
  [-1.2, glowCode('plum', 3)],
];
const BURST = [glowCode('plum', 1), glowCode('plum', 3), glowCode('gold', 3)] as const;
const FLIGHT = 0.5;
const PUFFS = 9;
const blobs = createBlobs();

/** A cloud of pollen drifts from the flower to every enemy and settles on it. */
export function bloom(stage: Stage, places: TowerPlaces, tower: Tower, enemies: readonly Enemy[]): void {
  const [foot, heart] = [places.footOf(tower), heartOf(tower.kind)];
  const from: Spot = { x: foot.x + heart.x, y: foot.y + heart.y };
  flash(stage, from, 20, 8, BURST, 0.2);
  stage.spray({ ...from, y: foot.y, height: foot.y - from.y }, {
    kind: 'plumStar',
    count: 14 + Math.round(powerOf(tower) * 8),
    speed: [100, 120],
    rise: [0, 40],
    life: [0.6, 1.1],
  });
  enemies.forEach((enemy, index) => drift(stage, from, enemy, index % 2 === 0 ? 1 : -1));
}

function drift(stage: Stage, from: Spot, enemy: Enemy, side: number): void {
  const puffs = Array.from({ length: PUFFS }, (_, index) => ({
    delay: index * 0.028,
    size: stage.between(2.6, 6),
    angle: (index / PUFFS) * TURN * 2,
    bend: side * stage.between(8, 22),
  }));
  const life = FLIGHT + PUFFS * 0.028 + 0.45;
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
        // When they arrive, they circle around the enemy and get smaller.
        const settled = clamp((own - FLIGHT) / 0.45);
        const wide = 3 + 9 * easeOut(clamp(own / FLIGHT));
        const turn = angle + own * 5 * side;
        blobs.add(
          x + Math.cos(turn) * wide,
          y + Math.sin(turn) * wide * 0.55 + settled * 8,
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
