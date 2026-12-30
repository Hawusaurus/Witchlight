import type { Enemy } from '../../sim';
import { colorCode, glowCode, glowing, lighter } from '../palette';
import { ENEMY_CHEST, ENEMY_FEET, type Spot, spotOf } from '../places';
import type { Sprites } from '../sprites';
import { flash, shockRing } from './flashes';
import { clamp, createBlobs, easeOut, type Layers, star, TURN } from './shapes';
import type { Stage } from './stage';

const SHADE: Layers = [
  [1.2, glowCode('plum', 1)],
  [0.2, colorCode('dusk', 0)],
  [-1.6, colorCode('dusk', 1)],
  [-3, colorCode('dusk', 2)],
];
const SMOKE: Layers = [
  [1.2, colorCode('dusk', 0)],
  [0, colorCode('dusk', 2)],
  [-2.5, colorCode('dusk', 3)],
  [-5, colorCode('stone', 2)],
];
const blobs = createBlobs();

/** The enemy bursts into shreds of darkness. */
export function dissolve(stage: Stage, enemy: Enemy): void {
  const { x, y } = spotOf(enemy);
  const middle = { x, y: y + ENEMY_CHEST };
  const puffs = Array.from(
    { length: 7 },
    (_, index) => ({
      angle: (index / 7) * TURN + stage.between(-0.3, 0.3),
      size: stage.between(4, 6.5),
      far: stage.between(9, 15),
    }),
  );
  flash(stage, middle, 13, 6, [glowCode('plum', 1), glowCode('plum', 4), glowCode('gold', 3)], 0.12);
  stage.play({
    layer: 'above',
    life: 0.42,
    delay: 0.03,
    draw(picture, t) {
      const out = easeOut(t);
      puffs.forEach(({ angle, size, far }) => {
        // Every puff drags a thin tail behind it.
        for (let part = 0; part < 4; part += 1) {
          const way = far * out * (1 - part * 0.16);
          const turn = angle + out * 1.1 - part * 0.16;
          blobs.add(
            middle.x + Math.cos(turn) * way,
            middle.y + Math.sin(turn) * way * 0.8 - t * 9,
            size * (1 - t) ** 0.8 * (1 - part * 0.24),
          );
        }
      });
      blobs.draw(picture, SHADE);
    },
  });
  const foot = { x, y: y + ENEMY_FEET, height: 12 };
  stage.later(
    0.08,
    () => stage.spray(foot, { kind: 'shade', count: 5, speed: [20, 45], rise: [20, 60], life: [0.5, 0.9], spread: 9 }),
  );
}

/** The dark splashes against the Witchlight. */
export function hurtLight(stage: Stage, flame: Spot, ground: Spot): void {
  const drops = Array.from(
    { length: 10 },
    (_, index) => ({
      angle: (index / 10) * TURN + stage.between(-0.25, 0.25),
      far: stage.between(18, 30),
      size: stage.between(3.5, 6),
    }),
  );
  flash(stage, flame, 26, 8, [glowCode('blood', 0), glowCode('blood', 2), glowCode('pink', 1)], 0.16);
  stage.play({
    layer: 'above',
    life: 0.5,
    delay: 0.04,
    draw(picture, t) {
      const out = easeOut(clamp(t * 1.3));
      blobs.add(flame.x, flame.y, 9 * (1 - t * 1.7));
      for (const { angle, far, size } of drops) {
        for (let part = 0; part < 4; part += 1) {
          const way = far * out * (1 - part * 0.2 * (1 - t));
          blobs.add(
            flame.x + Math.cos(angle) * way,
            flame.y + Math.sin(angle) * way * 0.8 + t * t * 14,
            size * (1 - t) ** 0.7 * (1 - part * 0.2),
          );
        }
      }
      blobs.draw(picture, SHADE);
    },
  });
  shockRing(stage, ground, 52, 6, [glowCode('blood', 0), glowCode('blood', 2)], 0.45, 0.03);
  stage.spray({ ...ground, height: ground.y - flame.y }, {
    kind: 'mintStar',
    count: 12,
    speed: [60, 130],
    rise: [30, 110],
    life: [0.5, 1],
  });
  stage.spray({ ...ground, height: ground.y - flame.y }, {
    kind: 'drop',
    count: 9,
    speed: [50, 110],
    rise: [60, 140],
    life: [0.4, 0.7],
    spread: 12,
  });
  stage.shake(3, 'moment');
}

/** Wind that can be seen: a thin streak that makes a loop on its way. */
function windStreak(stage: Stage, x: number, y: number, delay: number): void {
  const [straight, radius, long] = [stage.between(50, 80), stage.between(6, 9), 70];
  const loop = TURN * radius;
  const placeAt = (way: number): Spot => {
    const turn = clamp((way - straight) / loop) * TURN;
    const ahead = Math.min(way, straight) + Math.max(0, way - straight - loop);
    return { x: x + ahead + Math.sin(turn) * radius, y: y + Math.sin(ahead * 0.035) * 5 - (1 - Math.cos(turn)) * radius };
  };
  stage.play({
    layer: 'above',
    life: 1.1,
    delay,
    draw(picture, t) {
      const front = t * (straight * 2 + loop + long);
      for (let way = Math.max(0, front - long); way < Math.min(front, straight * 2 + loop); way += 1) {
        const spot = placeAt(way);
        picture.dot(spot.x, spot.y, glowCode('gold', 3));
      }
    },
  });
}

/** A gust of wind that carries leaves over the glade. */
export function gust(stage: Stage, width: number, height: number): void {
  for (let index = 0; index < 5; index += 1) {
    windStreak(
      stage,
      stage.between(0.02, 0.62) * width,
      stage.between(0.12 + index * 0.16, 0.2 + index * 0.16) * height,
      stage.between(0, 0.6),
    );
  }
  stage.play({
    layer: 'above',
    life: 1.3,
    update(seconds) {
      for (let left = stage.often(17, seconds); left > 0; left -= 1) {
        const kind = stage.between(0, 1) < 0.65 ? 'windLeaf' : 'windAutumnLeaf';
        stage.throwOne(kind, {
          x: stage.between(-30, width * 0.45),
          y: stage.between(0.05, 0.95) * height,
          height: 10,
          speedX: stage.between(150, 240),
          speedY: stage.between(8, 26),
          life: stage.between(1.2, 1.9),
        });
      }
      for (let left = stage.often(12, seconds); left > 0; left -= 1) {
        stage.throwOne('firefly', {
          x: stage.between(0, width),
          y: stage.between(0, height),
          height: 8,
          speedX: stage.between(10, 40),
          life: stage.between(1, 1.8),
        });
      }
    },
  });
}

/** A soft wave of light runs out from the Witchlight. */
export function breatheOut(stage: Stage, ground: Spot): void {
  shockRing(stage, ground, 90, 4, [glowCode('mint', 0), glowCode('mint', 2)], 0.9);
  stage.spray({ ...ground, height: 20 }, { kind: 'mintStar', count: 14, speed: [60, 200], rise: [10, 60], life: [0.7, 1.3] });
}

/** The night is over: golden petals fall and light rises everywhere. */
export function celebrate(stage: Stage, flame: Spot, ground: Spot, width: number, height: number): void {
  const tones = [glowCode('mint', 1), glowCode('gold', 1), glowCode('gold', 3)] as const;
  flash(stage, flame, 60, 12, tones, 0.5);
  shockRing(stage, ground, 130, 9, [tones[0], tones[1]], 1);
  shockRing(stage, ground, 240, 6, [tones[0], tones[1]], 1.6, 0.25);
  stage.play({
    layer: 'below',
    life: 7,
    draw(picture, t, age) {
      // Rays of light turn slowly around the flame.
      const size = 170 * easeOut(clamp(age)) * Math.min(1, (1 - t) * 4);
      if (size > 12) star(picture, flame.x, flame.y + 8, 9, size, 10 + size * 0.13, age * 0.22, lighter);
    },
    update(seconds, t) {
      const strength = Math.min(1, (1 - t) * 2.5);
      for (let left = stage.often(38 * strength, seconds); left > 0; left -= 1) {
        stage.throwOne('goldPetal', {
          x: stage.between(-10, width),
          y: stage.between(-10, height * 0.6),
          height: 0,
          speedX: stage.between(6, 26),
          speedY: stage.between(30, 52),
          life: stage.between(3, 4.6),
        });
      }
      for (let left = stage.often(34 * strength, seconds); left > 0; left -= 1) {
        const kind = stage.between(0, 1) < 0.5 ? 'goldStar' : 'firefly';
        stage.throwOne(kind, {
          x: stage.between(0, width),
          y: stage.between(20, height),
          rise: stage.between(25, 60),
          life: stage.between(0.9, 1.9),
        });
      }
    },
  });
}

/** The flame shrinks, goes out and leaves smoke behind. */
export function goOut(stage: Stage, sprites: Sprites, flame: Spot, ground: Spot): void {
  const foot = ground.y - 17;
  stage.play({
    layer: 'above',
    life: 0.8,
    draw(picture, t, age) {
      const size = 0.65 * (1 - t) * (1 + 0.2 * Math.sin(age * 40));
      picture.glow(flame.x, flame.y + 6, 40 * (1 - t), 34 * (1 - t), glowing);
      if (size > 0.08) picture.stamp(sprites.witchlight, age * 14, flame.x, foot, {
        stretch: [size, size * 1.25],
        recolor: glowing,
      });
    },
  });
  const puffs = Array.from(
    { length: 26 },
    (_, index) => ({
      delay: index * 0.13,
      size: stage.between(5, 9),
      lean: stage.between(-5, 5),
      phase: stage.between(0, TURN),
    }),
  );
  stage.play({
    layer: 'above',
    life: 5.6,
    delay: 0.6,
    draw(picture, _t, age) {
      for (const { delay, size, lean, phase } of puffs) {
        const own = (age - delay) / 2.1;
        if (own <= 0 || own >= 1) continue;
        const wide = size * Math.min(1, own * 5) * (1 - own ** 2);
        blobs.add(flame.x + lean * own + Math.sin(own * 5 + phase * 0.3) * 6 * own + own * 9, foot - 3 - own * 62, wide);
      }
      blobs.draw(picture, SMOKE);
    },
  });
  stage.later(
    0.78,
    () => stage.spray({ ...ground, height: 20 }, {
      kind: 'mintStar',
      count: 10,
      speed: [30, 80],
      rise: [40, 90],
      life: [0.6, 1.2],
    }),
  );
  shockRing(stage, ground, 110, 7, [glowCode('plum', 0), glowCode('dusk', 2)], 0.8, 0.7);
  stage.shake(3, 'moment');
}
