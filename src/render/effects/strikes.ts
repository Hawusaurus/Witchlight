import { createPath, distanceBetween, type Enemy, gladeMap, type Tower, type TowerKind, towers } from '../../sim';
import { colorCode, darker, glowCode, glowing, lighter } from '../palette';
import type { Picture } from '../picture';
import { ENEMY_FEET, type Spot, spotOf, TILE, type TowerPlaces } from '../places';
import { powerOf } from '../power';
import type { Sprite } from '../sprites';
import { FLAME_FRAMES, flames, flowers } from './art';
import type { Grips } from './grips';
import { countOf, forEveryKind } from './kinds';
import type { ParticleKind } from './particles';
import { createPauses } from './pauses';
import { clamp, easeOut, ring } from './shapes';
import type { Spray, Stage } from './stage';
import { coatOf, drawArch, humpOf, VINE_FRAMES, type VineShape, type VineTones, vineOf } from './vines';

/** One vine of the group that comes up under an enemy. Its spot is counted from the feet of the enemy. */
interface Sprout {
  readonly shape: VineShape;
  readonly x: number;
  readonly y: number;
  readonly mirrored?: boolean;
  readonly delay?: number;
}

/** What comes up under an enemy. */
interface Growth {
  readonly sprouts: readonly Sprout[];
  /** What comes up next to them when the tower is upgraded: the first two at half of its power. */
  readonly more: readonly Sprout[];
  /** Seconds that the vines stay up. */
  readonly stay: number;
  /** Seconds until the furthest ones come up. */
  readonly spread: number;
  /** Radius of the broken ground. */
  readonly crack: number;
  /** Pixels between two pieces of the vine that runs from the tower to the enemy. */
  readonly runner: number;
  /** So many enemies get their own vines at most. Enemies this close together share them. */
  readonly most: number;
  readonly shared: number;
  /** What flies up with them. */
  readonly crumbs: number;
  readonly bits: Spray;
}

const flying = (kind: ParticleKind, count: number): Spray => ({
  kind,
  count,
  speed: [60, 105],
  rise: [65, 115],
  life: [0.6, 1.1],
  spread: 10,
});

const MORE_CLAWS: readonly Sprout[] = [
  { shape: 'claw', x: -17, y: 1, delay: 0.05 },
  { shape: 'claw', x: 18, y: 2, mirrored: true, delay: 0.06 },
  { shape: 'bigClaw', x: -5, y: 9, delay: 0.07 },
  { shape: 'bigClaw', x: 6, y: -9, mirrored: true, delay: 0.08 },
];
const JAWS: readonly Sprout[] = [
  { shape: 'jaw', x: -19, y: -4 },
  { shape: 'jaw', x: 20, y: -3, mirrored: true, delay: 0.02 },
  { shape: 'fang', x: -13, y: 6, delay: 0.05 },
  { shape: 'fang', x: 14, y: 7, mirrored: true, delay: 0.05 },
];
const MORE_FANGS: readonly Sprout[] = [
  { shape: 'bigClaw', x: -28, y: 3, delay: 0.06 },
  { shape: 'bigClaw', x: 29, y: 4, mirrored: true, delay: 0.07 },
];

/** By how many parts of Nature the tower has. */
const GROWTHS: readonly Growth[] = [
  {
    sprouts: [
      { shape: 'tendril', x: -9, y: -4 },
      { shape: 'claw', x: 11, y: -3, mirrored: true, delay: 0.03 },
      { shape: 'claw', x: -10, y: 3, delay: 0.02 },
      { shape: 'claw', x: 8, y: 4, mirrored: true },
    ],
    more: MORE_CLAWS,
    stay: 0.3,
    spread: 0.05,
    crack: 13,
    runner: 11,
    most: 9,
    shared: 15,
    crumbs: 6,
    bits: flying('leaf', 3),
  },
  {
    sprouts: [
      { shape: 'roseVine', x: -13, y: -5 },
      { shape: 'roseVine', x: 14, y: -3, mirrored: true, delay: 0.05 },
      { shape: 'bigClaw', x: -14, y: 4, delay: 0.03 },
      { shape: 'claw', x: 11, y: 5, mirrored: true },
    ],
    more: MORE_CLAWS,
    stay: 0.36,
    spread: 0.1,
    crack: 19,
    runner: 10,
    most: 9,
    shared: 15,
    crumbs: 9,
    bits: flying('petal', 5),
  },
  {
    sprouts: JAWS,
    more: MORE_FANGS,
    stay: 0.34,
    spread: 0.12,
    crack: 25,
    runner: 9,
    most: 6,
    shared: 26,
    crumbs: 12,
    bits: flying('leaf', 6),
  },
  {
    sprouts: JAWS,
    more: MORE_FANGS,
    stay: 0.42,
    spread: 0.16,
    crack: 28,
    runner: 9,
    most: 6,
    shared: 28,
    crumbs: 12,
    bits: flying('blossom', 7),
  },
];

/** How the other elements of a tower change its vines. */
interface Coat {
  /** Share of the crumbs that are left. */
  readonly crumbs: number;
  /** The ground does not break under moonlight. */
  readonly isWhole?: boolean;
  /** Instead of leaves and petals. */
  readonly sprays?: readonly Spray[];
  /** Flames on the vines, as places next to the feet and sizes. */
  readonly flames?: readonly (readonly [x: number, y: number, size: number])[];
  /** Radius of the light around it. */
  readonly light?: number;
}
const EMBERS: Spray = { kind: 'ember', count: 6, speed: [15, 40], rise: [40, 90], life: [0.5, 1] };
const STARS: Spray = { kind: 'silverStar', count: 4, speed: [60, 90], rise: [20, 60], life: [0.4, 0.7], spread: 9 };
const COATS: Readonly<Partial<Record<VineTones, Coat>>> = {
  charred: { crumbs: 0.6, sprays: [EMBERS], flames: [[-12, -3, 2], [10, -2, 2], [-6, 4, 1], [5, 5, 1]], light: 24 },
  moonlit: { crumbs: 0, isWhole: true, sprays: [STARS], light: 17 },
  twilight: { crumbs: 0.4, sprays: [EMBERS, STARS], flames: [[-12, -3, 1], [11, -2, 1]], light: 24 },
};
const PLAIN: Coat = { crumbs: 1 };

interface Look extends Growth {
  readonly tones: VineTones;
  readonly coat: Coat;
  /** Compared to the smallest vines. Flames and light grow with it. */
  readonly size: number;
  /** The whole ground comes alive. */
  readonly wakes: boolean;
}
function lookOf(kind: TowerKind): Look | undefined {
  const natures = countOf(kind, 'nature');
  const growth = towers[kind].thorns && GROWTHS[natures - 1];
  const tones = coatOf(kind);
  if (!growth) return undefined;
  // Large towers do more than this, so their vines leave more room.
  const shared = growth.shared + (towers[kind].parts.length - natures) * 3;
  return { ...growth, shared, tones, coat: COATS[tones] ?? PLAIN, size: 1 + (natures - 1) * 0.3, wakes: natures > 3 };
}

const looks = forEveryKind(lookOf);

const RISE = 0.1;
const SINK = 0.18;
const RUN_STAY = 0.16;
/** So many enemies get a vine that leads to them, and so many vines stand at once, whatever the number of towers. */
const MOST_RUNNERS = 5;
const MOST_SPROUTS = 110;
/** Vines of several towers do not come up at the same enemy at the same time. */
const PAUSE = 0.35;

/** Roots of a tower that wakes the whole ground: how many at once, how many tiles apart, and seconds that they stay. */
const [ROOTS, ROOT_GAP, ROOT_STAY] = [9, 1.3, 0.62];
/** How far from the middle of the path they come up, in tiles. */
const BANK = 0.42;

export interface Strikes {
  /** `grips`: the vines take hold of these enemies. */
  strike(tower: Tower, enemies: readonly Enemy[], grips: boolean): void;
  update(seconds: number): void;
  clear(): void;
}

export function createStrikes(stage: Stage, places: TowerPlaces, grips: Grips): Strikes {
  const path = createPath(gladeMap.path);
  const pauses = createPauses();
  /** Seconds until each group of vines is gone, and how many vines it has. */
  let standing: { left: number; readonly count: number }[] = [];

  /** How far a vine is out of the ground. It shoots up and sinks back slowly. */
  const outAt = (age: number, stay: number): number =>
    age < RISE ? easeOut(age / RISE) : 1 - clamp((age - RISE - stay) / SINK);

  function drawVine(picture: Picture, sprite: Sprite, x: number, y: number, out: number, mirrored: boolean): void {
    if (out > 0) picture.stamp(sprite, Math.min(VINE_FRAMES - 1, Math.floor(out * VINE_FRAMES)), x, y, { mirrored });
  }

  /** Lets a group of vines come up, and returns how many they are. */
  function comeUp(look: Look, { x, y }: Spot, delay: number, power: number): number {
    const { coat, crumbs, size } = look;
    const life = RISE + look.stay + SINK;
    const sprouts = [...look.sprouts, ...look.more.slice(0, Math.floor(power * 2) * 2)];
    sprouts.forEach((sprout, index) => {
      const sprite = vineOf(sprout.shape, look.tones);
      const [left, foot] = [x + sprout.x + stage.between(-2, 2), y + sprout.y];
      const stay = look.stay - (sprout.delay ?? 0) - index * 0.015;
      stage.play({
        layer: 'among',
        y: foot,
        life,
        delay: delay + (sprout.delay ?? 0),
        draw: (picture, _t, age) => drawVine(picture, sprite, left, foot, outAt(age, stay), sprout.mirrored ?? false),
      });
    });
    for (const [offsetX, offsetY, flameSize] of coat.flames ?? []) {
      const phase = stage.between(0, FLAME_FRAMES);
      stage.play({
        layer: 'among',
        y: y + offsetY + 0.5,
        life: life + 0.1,
        delay: delay + 0.05,
        draw(picture, t, age) {
          const tall = Math.min(1, age * 14, (1 - t) * 3.5);
          const flame = flames[flameSize];
          if (flame) picture.stamp(flame, phase + age * 14, x + offsetX * size, y + offsetY, { stretch: [0.5 + tall / 2, tall] });
        },
      });
    }
    breakGround(look, { x, y }, life, delay);
    stage.later(delay, () => {
      const throwAll = ({ count, ...spray }: Spray, share: number): void => {
        const own = Math.round(count * share * (1 + power));
        if (own > 0) stage.spray({ x, y: y + 1, height: 2 }, { ...spray, count: own });
      };
      throwAll({ kind: 'crumb', count: crumbs, speed: [25, 60], rise: [70, 130], life: [0.35, 0.6], spread: 6 }, coat.crumbs);
      if (coat.sprays) for (const spray of coat.sprays) throwAll(spray, size);
      else throwAll(look.bits, 1);
    });
    return sprouts.length;
  }

  function breakGround({ crack, coat, size: tower }: Look, { x, y }: Spot, life: number, delay: number): void {
    const light = (coat.light ?? 0) * tower;
    stage.play({
      layer: 'below',
      life: life + 0.15,
      delay,
      draw(picture, t) {
        const size = Math.min(1, t * 9) * Math.min(1, (1 - t) * 4);
        if (light > 0) picture.glow(x, y, light * size, light * 0.7 * size, lighter);
        if (coat.isWhole) return;
        const wide = crack * size;
        picture.ellipse(x, y + 1, wide, wide * 0.45, darker);
        picture.ellipse(x, y + 1, wide * 0.72, wide * 0.3, colorCode('dirt', 0));
        picture.ellipse(x, y + 1.5, wide * 0.5, wide * 0.2, colorCode('wood', 0));
      },
    });
    if (light > 0) stage.play({
      layer: 'above',
      life,
      delay,
      draw: (picture, t) => picture.glow(x, y - 8, light * (1 - t ** 4), light * (1 - t ** 4), glowing),
    });
  }

  /** A vine that dives in and out of the ground on its way to the enemy. */
  function runTo(look: Look, from: Spot, to: Spot, delay: number): void {
    const far = Math.hypot(to.x - from.x, to.y - from.y);
    const count = Math.floor((far - 24) / look.runner);
    if (count < 1) return;
    const [stepX, stepY] = [(to.x - from.x) / far, (to.y - from.y) / far];
    const sprite = humpOf(look.tones);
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
          picture.ellipse(x, y + 1, 6, 2.4, look.coat.isWhole ? glowCode('blue', 0) : colorCode('wood', 0));
          picture.stamp(sprite, frame, x, y);
        }
      },
    });
  }

  /** Roots with flowers break up the path everywhere around the tower. */
  function wakeGround(tower: Tower, { tones }: Look): void {
    const { range } = towers[tower.kind];
    const free: Spot[] = [];
    for (let way = stage.between(0, ROOT_GAP); way < path.length; way += ROOT_GAP) {
      const { x, z, dirX, dirZ } = path.at(way);
      if (distanceBetween({ x, z }, tower) > range) continue;
      const side = stage.between(0, 1) < 0.5 ? -BANK : BANK;
      free.push(spotOf({ x: x - dirZ * side, z: z + dirX * side }));
    }
    const roots = Array.from({ length: Math.min(ROOTS, free.length) }, () =>
      free.splice(Math.floor(stage.between(0, free.length)), 1),
    ).flat();
    for (const { x, y } of roots) {
      const delay = stage.between(0, 0.22);
      const flower = flowers[stage.between(0, 1) < 0.5 ? 0 : 1];
      stage.play({
        layer: 'among',
        y,
        life: RISE + ROOT_STAY + SINK,
        delay,
        draw(picture, _t, age) {
          const out = outAt(age, ROOT_STAY);
          if (out <= 0) return;
          drawArch(picture, tones, x, y, out);
          const open = (age - 0.2) * 11;
          if (open > 0 && out > 0.8) picture.stamp(flower, Math.min(2, open), x, y - 10);
        },
      });
      stage.later(delay, () => {
        stage.spray({ x, y, height: 2 }, { kind: 'crumb', count: 3, speed: [20, 50], rise: [60, 110], life: [0.3, 0.6], spread: 8 });
        stage.spray({ x, y, height: 4 }, { kind: 'leaf', count: 2, speed: [20, 60], rise: [70, 120], life: [0.8, 1.3], spread: 8 });
      });
    }
    const { x, y } = spotOf(tower);
    // The ground heaves from the tower to the edge of its range.
    stage.play({
      layer: 'below',
      life: 0.5,
      draw(picture, t) {
        const radius = 14 + (range * TILE - 14) * easeOut(t);
        for (const [far, wide] of [[0, 7], [9, 4]] as const) ring(picture, x, y + ENEMY_FEET, radius - far, wide * (1 - t), 1, darker);
      },
    });
  }

  return {
    strike(tower, enemies, holds) {
      const look = looks[tower.kind];
      if (!look) return;
      if (holds) {
        grips.hold(tower.kind, enemies);
        stage.shake(1.2, 'tower');
      }
      if (look.wakes) wakeGround(tower, look);
      const foot = places.footOf(tower);
      const power = powerOf(tower);
      const groups: Spot[] = [];
      for (const enemy of enemies) {
        if (groups.length >= look.most || standing.reduce((sum, { count }) => sum + count, 0) >= MOST_SPROUTS) return;
        if (pauses.has(enemy.id)) continue;
        pauses.start(enemy.id, PAUSE);
        const spot = spotOf(enemy);
        // A little ahead, so that the enemy walks into it.
        const to = { x: spot.x + enemy.dirX * 3, y: spot.y + ENEMY_FEET + enemy.dirZ * 3 };
        if (groups.some(({ x, y }) => Math.hypot(to.x - x, to.y - y) < look.shared)) continue;
        const delay = look.spread * clamp((Math.hypot(to.x - foot.x, to.y - foot.y) - 20) / 40);
        standing.push({ left: delay + RISE + look.stay + SINK, count: comeUp(look, to, delay, power) });
        if (groups.length < MOST_RUNNERS) runTo(look, foot, to, delay);
        groups.push(to);
      }
    },
    update(seconds) {
      pauses.update(seconds);
      for (const group of standing) group.left -= seconds;
      standing = standing.filter(({ left }) => left > 0);
    },
    clear() {
      pauses.clear();
      standing = [];
    },
  };
}
