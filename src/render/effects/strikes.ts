import type { Enemy, Tower, TowerKind } from '../../sim';
import { colorCode, darker, glowCode, glowing, lighter } from '../palette';
import type { Picture } from '../picture';
import { ENEMY_FEET, type Spot, spotOf, type TowerPlaces } from '../places';
import { powerOf } from '../power';
import type { Sprite } from '../sprites';
import { FLAME_FRAMES, flames } from './art';
import { clamp, easeOut } from './shapes';
import type { Spray, Stage } from './stage';
import { humps, VINE_FRAMES, type VineShape, vineOf, type VineTones } from './vines';

/** One vine of the group that comes up under an enemy. Its spot is counted from the feet of the enemy. */
interface Sprout {
  readonly shape: VineShape;
  readonly x: number;
  readonly y: number;
  readonly mirrored?: boolean;
  readonly delay?: number;
}

interface Strike {
  readonly tones: VineTones;
  readonly sprouts: readonly Sprout[];
  /** Seconds that the vines stay up. */
  readonly stay: number;
  /** Seconds until the furthest ones come up. */
  readonly spread: number;
  /** Radius of the broken ground. */
  readonly crack: number;
  /** Pixels between two pieces of the vine that runs from the tower to the enemy. */
  readonly runner: number;
  readonly sprays: readonly Spray[];
  /** Flames on the vines, as places next to the feet and sizes. */
  readonly flames?: readonly (readonly [x: number, y: number, size: number])[];
  /** Radius of the light around it. */
  readonly light?: number;
}

const crumbs = (count: number): Spray => ({
  kind: 'crumb',
  count,
  speed: [25, 60],
  rise: [70, 130],
  life: [0.35, 0.6],
  spread: 6,
});

const strikes: Partial<Record<TowerKind, Strike>> = {
  thorn: {
    tones: 'green',
    sprouts: [
      { shape: 'tendril', x: -9, y: -4 },
      { shape: 'claw', x: 11, y: -3, mirrored: true, delay: 0.03 },
      { shape: 'claw', x: -10, y: 3, delay: 0.02 },
      { shape: 'claw', x: 8, y: 4, mirrored: true },
    ],
    stay: 0.3,
    spread: 0.05,
    crack: 13,
    runner: 11,
    sprays: [crumbs(6), { kind: 'leaf', count: 3, speed: [55, 90], rise: [60, 100], life: [0.5, 0.9], spread: 9 }],
  },
  'thorn-thicket': {
    tones: 'green',
    sprouts: [
      { shape: 'roseVine', x: -13, y: -5 },
      { shape: 'roseVine', x: 14, y: -3, mirrored: true, delay: 0.05 },
      { shape: 'bigClaw', x: -14, y: 4, delay: 0.03 },
      { shape: 'claw', x: 11, y: 5, mirrored: true },
    ],
    stay: 0.36,
    spread: 0.1,
    crack: 19,
    runner: 10,
    sprays: [crumbs(9), { kind: 'petal', count: 5, speed: [70, 110], rise: [70, 120], life: [0.6, 1.1], spread: 10 }],
  },
  'burning-bramble': {
    tones: 'charred',
    sprouts: [
      { shape: 'tendril', x: -10, y: -4 },
      { shape: 'tendril', x: 11, y: -4, mirrored: true, delay: 0.03 },
      { shape: 'claw', x: -10, y: 4, delay: 0.02 },
      { shape: 'claw', x: 9, y: 4, mirrored: true },
    ],
    stay: 0.36,
    spread: 0.08,
    crack: 15,
    runner: 11,
    sprays: [crumbs(4), { kind: 'ember', count: 6, speed: [15, 40], rise: [40, 90], life: [0.5, 1] }],
    flames: [[-12, -3, 2], [10, -2, 2], [-6, 4, 1], [5, 5, 1]],
    light: 24,
  },
  nightbloom: {
    tones: 'moonlit',
    sprouts: [
      { shape: 'tendril', x: -9, y: -4 },
      { shape: 'claw', x: 10, y: -3, mirrored: true, delay: 0.03 },
      { shape: 'claw', x: -9, y: 4, delay: 0.02 },
      { shape: 'claw', x: 8, y: 4, mirrored: true },
    ],
    stay: 0.34,
    spread: 0.08,
    crack: 0,
    runner: 11,
    sprays: [{ kind: 'silverStar', count: 4, speed: [60, 90], rise: [20, 60], life: [0.4, 0.7], spread: 9 }],
    light: 17,
  },
};

/** What comes up next to the others when a tower is upgraded: the first ones at half of its power. */
const MORE_SPROUTS: readonly Sprout[] = [
  { shape: 'claw', x: -17, y: 1, delay: 0.05 },
  { shape: 'claw', x: 18, y: 2, mirrored: true, delay: 0.06 },
  { shape: 'bigClaw', x: -5, y: 9, delay: 0.07 },
  { shape: 'bigClaw', x: 6, y: -9, mirrored: true, delay: 0.08 },
];

const RISE = 0.1;
const SINK = 0.18;
const RUN_STAY = 0.16;
/** So many enemies get their own vines at most, and so many a runner that leads to them. */
const MOST_GROUPS = 9;
const MOST_RUNNERS = 5;
/** Vines of several towers do not come up at the same enemy at the same time. */
const PAUSE = 0.35;
/** Enemies this close together share one group. */
const SHARED = 15;

export interface Strikes {
  strike(tower: Tower, enemies: readonly Enemy[]): void;
  update(seconds: number): void;
  clear(): void;
}

export function createStrikes(stage: Stage, places: TowerPlaces): Strikes {
  /** Seconds until vines may come up again at an enemy. */
  const pauses = new Map<number, number>();

  /** How far a vine is out of the ground. It shoots up and sinks back slowly. */
  function drawVine(
    picture: Picture,
    sprite: Sprite,
    x: number,
    y: number,
    age: number,
    stay: number,
    mirrored: boolean,
  ): void {
    const out = age < RISE ? easeOut(age / RISE) : 1 - clamp((age - RISE - stay) / SINK);
    if (out > 0) picture.stamp(sprite, Math.min(VINE_FRAMES - 1, Math.floor(out * VINE_FRAMES)), x, y, { mirrored });
  }

  function comeUp(look: Strike, { x, y }: Spot, delay: number, power: number): void {
    const life = RISE + look.stay + SINK;
    const more = MORE_SPROUTS.slice(0, Math.floor(power * 2) * 2);
    [...look.sprouts, ...more].forEach((sprout, index) => {
      const sprite = vineOf(sprout.shape, look.tones);
      const [left, foot] = [x + sprout.x + stage.between(-2, 2), y + sprout.y];
      const stay = look.stay - (sprout.delay ?? 0) - index * 0.015;
      stage.play({
        layer: 'among',
        y: foot,
        life,
        delay: delay + (sprout.delay ?? 0),
        draw: (picture, _t, age) => drawVine(picture, sprite, left, foot, age, stay, sprout.mirrored ?? false),
      });
    });
    for (const [offsetX, offsetY, size] of look.flames ?? []) {
      const phase = stage.between(0, FLAME_FRAMES);
      stage.play({
        layer: 'among',
        y: y + offsetY + 0.5,
        life: life + 0.1,
        delay: delay + 0.05,
        draw(picture, t, age) {
          const tall = Math.min(1, age * 14, (1 - t) * 3.5);
          const flame = flames[size];
          if (flame) picture.stamp(flame, phase + age * 14, x + offsetX, y + offsetY, { stretch: [0.5 + tall / 2, tall] });
        },
      });
    }
    breakGround(look, { x, y }, life, delay);
    stage.later(delay, () => {
      for (const spray of look.sprays) {
        stage.spray({ x, y: y + 1, height: 2 }, { ...spray, count: Math.round(spray.count * (1 + power)) });
      }
    });
  }

  function breakGround({ crack, light }: Strike, { x, y }: Spot, life: number, delay: number): void {
    stage.play({
      layer: 'below',
      life: life + 0.15,
      delay,
      draw(picture, t) {
        const size = Math.min(1, t * 9) * Math.min(1, (1 - t) * 4);
        if (light) picture.glow(x, y, light * size, light * 0.7 * size, lighter);
        if (crack === 0) return;
        const wide = crack * size;
        picture.ellipse(x, y + 1, wide, wide * 0.45, darker);
        picture.ellipse(x, y + 1, wide * 0.72, wide * 0.3, colorCode('dirt', 0));
        picture.ellipse(x, y + 1.5, wide * 0.5, wide * 0.2, colorCode('wood', 0));
      },
    });
    if (light) stage.play({
      layer: 'above',
      life,
      delay,
      draw: (picture, t) => picture.glow(x, y - 8, light * (1 - t ** 4), light * (1 - t ** 4), glowing),
    });
  }

  /** A vine that dives in and out of the ground on its way to the enemy. */
  function runTo(look: Strike, from: Spot, to: Spot, delay: number): void {
    const far = Math.hypot(to.x - from.x, to.y - from.y);
    const count = Math.floor((far - 24) / look.runner);
    if (count < 1) return;
    const [stepX, stepY] = [(to.x - from.x) / far, (to.y - from.y) / far];
    const sprite = humps[look.tones];
    stage.play({
      layer: 'below',
      life: delay + 0.1 + RUN_STAY + 0.1,
      draw(picture, _t, age) {
        for (let index = 0; index < count; index += 1) {
          const own = age - (index / count) * (delay + 0.04);
          if (own < 0 || own > RUN_STAY + 0.1) continue;
          const way = 15 + index * look.runner;
          const frame = own < RUN_STAY ? Math.min(3, Math.floor(own * 50)) : Math.max(0, 2 - Math.floor((own - RUN_STAY) * 30));
          const [x, y] = [from.x + stepX * way, from.y + stepY * way + (index % 2 === 0 ? 1 : -1)];
          picture.ellipse(x, y + 1, 6, 2.4, look.crack > 0 ? colorCode('wood', 0) : glowCode('blue', 0));
          picture.stamp(sprite, frame, x, y);
        }
      },
    });
  }

  return {
    strike(tower, enemies) {
      const look = strikes[tower.kind];
      if (!look) return;
      const foot = places.footOf(tower);
      const power = powerOf(tower);
      const groups: Spot[] = [];
      for (const enemy of enemies) {
        if (groups.length >= MOST_GROUPS) return;
        if (pauses.has(enemy.id)) continue;
        pauses.set(enemy.id, PAUSE);
        const spot = spotOf(enemy);
        // A little ahead, so that the enemy walks into it.
        const to = { x: spot.x + enemy.dirX * 3, y: spot.y + ENEMY_FEET + enemy.dirZ * 3 };
        if (groups.some(({ x, y }) => Math.hypot(to.x - x, to.y - y) < SHARED)) continue;
        const delay = look.spread * clamp((Math.hypot(to.x - foot.x, to.y - foot.y) - 20) / 40);
        comeUp(look, to, delay, power);
        if (groups.length < MOST_RUNNERS) runTo(look, foot, to, delay);
        groups.push(to);
      }
    },
    update(seconds) {
      for (const [id, left] of pauses) {
        if (left > seconds) pauses.set(id, left - seconds);
        else pauses.delete(id);
      }
    },
    clear: () => pauses.clear(),
  };
}
