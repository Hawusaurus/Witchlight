import type { Enemy, Shot, Tower } from '../../sim';
import { glowCode, glowing, lighter } from '../palette';
import { ENEMY_CHEST, ENEMY_FEET, type Spot, spotOf, type TowerPlaces } from '../places';
import { powerOf } from '../power';
import { heartOf } from '../sprites';
import { elementTones, flash, groundLight, shockRing, type Tones } from './flashes';
import { sunHit } from './hits';
import type { ShotKind } from './kinds';
import type { ParticleKind } from './particles';
import { brightStar, clamp, createBlobs, type Layers } from './shapes';
import type { Stage } from './stage';

interface Beam {
  readonly radius: number;
  /** From the edge to the core. */
  readonly layers: Layers;
  /** Two strands that wind around it. */
  readonly strands: number;
  readonly flare: Tones;
  readonly loses: ParticleKind;
  /** How many of them per second. */
  readonly rate: number;
  readonly shake: number;
  /** How much larger it gets with every further part of its element. */
  readonly growth: number;
}

const DAY: Beam = {
  radius: 3.6,
  layers: [
    [2, glowCode('fox', 0)],
    [1, glowCode('fox', 2)],
    [-0.4, glowCode('gold', 1)],
    [-1.6, glowCode('gold', 3)],
  ],
  strands: glowCode('gold', 0),
  flare: elementTones.sun,
  loses: 'spark',
  rate: 70,
  shake: 0,
  growth: 0.24,
};
const NIGHT: Beam = {
  radius: 4.8,
  layers: [
    [2.4, glowCode('blue', 1)],
    [1.4, glowCode('blue', 3)],
    [0.5, glowCode('gold', 3)],
    [-0.5, glowCode('blue', 0)],
    [-1.7, glowCode('dusk', 0)],
  ],
  strands: glowCode('plum', 3),
  flare: elementTones.moon,
  loses: 'silverStar',
  rate: 32,
  shake: 2,
  growth: 0.14,
};

const LIFE = 0.42;
const blobs = createBlobs();

/** How wide a beam is open. It opens too far, pulses and thins out. */
function openingAt(age: number): number {
  if (age < 0.035) return 0.5 + age * 24;
  if (age < 0.24) return 1.05 + 0.13 * Math.sin(age * 75) + 0.3 * (1 - clamp((age - 0.035) / 0.06));
  return Math.max(0, 1.05 * (1 - ((age - 0.24) / (LIFE - 0.24)) ** 1.4));
}

/** Pixels between two beams that leave at once. */
const APART = 12;
/** Seconds until a beam of day bursts, if it does. */
const BURST_DELAY = 0.1;
/** Waves of light that run through a large beam, per second. */
const PULSES = 3.4;

/** A beam from the tower to its enemy, which it follows. `place` tells which one of several it is that leave at once. */
export function shootBeam(
  stage: Stage,
  places: TowerPlaces,
  tower: Tower,
  shot: Shot,
  kind: ShotKind,
  place: number,
  target: Enemy | undefined,
): void {
  const { isMoon, parts, count = 1, splash = 0 } = kind;
  const beam = isMoon ? NIGHT : DAY;
  const power = powerOf(tower, isMoon ? 'moon' : 'sun');
  const size = (1 + beam.growth * (parts - 1)) * (count > 1 ? 0.75 : 1);
  const [foot, heart] = [places.footOf(tower), heartOf(tower.kind)];
  const landed = spotOf(shot);
  /** Beams that leave at once run next to each other. */
  const aside = (place - (count - 1) / 2) * APART;
  const ends = (): readonly [from: Spot, to: Spot] => {
    const spot = target ? stage.whereIs(target) : landed;
    const [fromX, fromY, toX, toY] = [foot.x + heart.x, foot.y + heart.y, spot.x, spot.y + ENEMY_CHEST];
    const far = Math.max(1, Math.hypot(toX - fromX, toY - fromY));
    const [acrossX, acrossY] = [(-(toY - fromY) / far) * aside, ((toX - fromX) / far) * aside];
    return [
      { x: fromX + acrossX, y: fromY + acrossY },
      { x: toX + acrossX * 0.6, y: toY + acrossY * 0.6 },
    ];
  };

  stage.play({
    layer: 'above',
    life: LIFE,
    draw(picture, _t, age) {
      const [from, { x: toX, y: toY }] = ends();
      const [wayX, wayY] = [toX - from.x, toY - from.y];
      const far = Math.max(1, Math.hypot(wayX, wayY));
      const [alongX, alongY] = [wayX / far, wayY / far];
      const open = openingAt(age);
      picture.glow(toX, toY, 20 * open * size, 18 * open * size, glowing);
      const wide = beam.radius * size * open * (1 + power * (parts > 1 ? 0.3 : 0.45));
      for (let way = 0; way <= far; way += Math.max(2, wide * 0.5)) {
        const wave = Math.sin(way * 0.3 - age * 62) * 0.55 + Math.sin(way * 0.13 + age * 40) * 0.45;
        const pulse = parts > 1 ? Math.max(0, Math.sin(way * 0.09 - age * PULSES * Math.PI * 2)) ** 6 * 0.45 * wide : 0;
        blobs.add(from.x + alongX * way, from.y + alongY * way, wide + wave * open + pulse);
      }
      // The faces of large towers have to stay visible behind it.
      blobs.add(from.x, from.y, wide * (parts > 1 ? 1.2 : 1.7));
      blobs.draw(picture, open < 0.45 ? beam.layers.slice(0, 3) : beam.layers);
      for (let way = 6; way <= far && open > 0.5; way += 1) {
        const turn = way * 0.2 - age * 34;
        // Only the half of the strand that is in front of the beam.
        if (Math.cos(turn) < -0.2) continue;
        const side = Math.sin(turn) * (wide + 2.5);
        picture.box(from.x + alongX * way - alongY * side, from.y + alongY * way + alongX * side, 2, 1, beam.strands);
      }
      brightStar(picture, toX, toY, 8, (11 + power * 5) * open * size, Math.floor(age * 16) * (Math.PI / 4), beam.flare);
      if (age < 0.09) brightStar(picture, from.x, from.y, 8, 12 * size, 0.3, beam.flare);
    },
    update(seconds) {
      const [from, to] = ends();
      for (let left = stage.often(beam.rate * (1 + power), seconds); left > 0; left -= 1) {
        const share = stage.between(0, 1) ** 0.6;
        stage.throwOne(beam.loses, {
          x: from.x + (to.x - from.x) * share + stage.between(-4, 4),
          y: from.y + (to.y - from.y) * share + 14,
          height: 14 + stage.between(-4, 4),
          speedX: stage.between(-55, 55),
          speedY: stage.between(-30, 30),
          rise: stage.between(-10, 80),
          life: stage.between(0.3, 0.6),
        });
      }
    },
  });
  stage.play({
    layer: 'below',
    life: LIFE,
    draw(picture, _t, age) {
      const open = openingAt(age);
      const [from, to] = ends();
      for (const share of [0.3, 0.65]) {
        const [x, y] = [from.x + (to.x - from.x) * share, foot.y + (to.y + 12 - foot.y) * share];
        picture.glow(x, y, 20 * open, 11 * open, lighter);
      }
    },
  });
  const feet = { x: landed.x, y: landed.y + ENEMY_FEET };
  const [, end] = ends();
  if (splash > 0) {
    stage.later(BURST_DELAY, () => sunHit(stage, kind, { chest: { x: landed.x, y: landed.y + ENEMY_CHEST }, feet }, power));
  } else {
    groundLight(stage, feet, 26 * size, LIFE);
    shockRing(stage, feet, (24 + power * 10) * size, 4, [beam.flare[0], beam.flare[1]], 0.3, 0.02);
  }
  flash(stage, end, (17 + power * 8) * size, 8, beam.flare, 0.14);
  if (beam.shake > 0) stage.shake(beam.shake, 'tower');
}
