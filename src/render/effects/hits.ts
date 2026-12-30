import { darker, glowCode } from '../palette';
import { type Spot, TILE } from '../places';
import { flames } from './art';
import { elementTones, flash, groundLight, shockRing } from './flashes';
import type { ShotKind } from './kinds';
import { clamp, createBlobs, easeOut, type Layers, TURN } from './shapes';
import type { Stage } from './stage';

const { sun: SUN, moon: MOON } = elementTones;

const FIREBALL: Layers = [
  [1.2, glowCode('fox', 0)],
  [0.2, glowCode('fox', 2)],
  [-1.6, glowCode('gold', 0)],
  [-3.2, glowCode('gold', 2)],
];
const SLASH: Layers = [
  [1.3, glowCode('blue', 0)],
  [0.3, glowCode('blue', 2)],
  [-0.5, glowCode('blue', 3)],
  [-1.2, glowCode('gold', 3)],
];

const blobs = createBlobs();

/** `chest` is the middle of the enemy, `feet` the ground below it. */
export interface HitSpot {
  readonly chest: Spot;
  readonly feet: Spot;
}

/** Fire that bursts and burns away. */
function fireball(stage: Stage, { x, y }: Spot, radius: number, life: number): void {
  const parts = Array.from({ length: 6 }, (_, index) => ({
    angle: (index / 6) * TURN + stage.between(-0.3, 0.3),
    far: stage.between(0.75, 1.15),
    size: stage.between(0.42, 0.6),
  }));
  stage.play({
    layer: 'above',
    life,
    delay: 0.05,
    draw(picture, t) {
      const out = easeOut(t);
      blobs.add(x, y - t * 5, radius * 0.95 * (1 - t * 1.9));
      for (const { angle, far, size } of parts) {
        // Every part drags a tail, so that it looks like a tongue of fire.
        for (let part = 0; part < 3; part += 1) {
          const way = radius * far * (0.3 + 0.75 * out) * (1 - part * 0.24 * t);
          blobs.add(
            x + Math.cos(angle) * way,
            y + Math.sin(angle) * way * 0.8 - t * t * 10,
            radius * size * (1 - t ** 1.6) * (1 - part * 0.27),
          );
        }
      }
      blobs.draw(picture, FIREBALL);
    },
  });
}

/** Straight rays that shoot out of the middle. */
function sunRays(stage: Stage, { x, y }: Spot, count: number, reach: number, life: number): void {
  const turn = stage.between(0, TURN);
  stage.play({
    layer: 'above',
    life,
    delay: 0.03,
    draw(picture, t) {
      const [near, far] = [reach * 0.95 * easeOut(clamp(t * 1.1)) ** 1.6, reach * (0.5 + 0.5 * easeOut(clamp(t * 2)))];
      if (far - near < 2) return;
      for (const [thick, code] of [[3, SUN[0]], [1, SUN[1]]] as const) {
        for (let ray = 0; ray < count; ray += 1) {
          const angle = turn + (ray / count) * TURN;
          const long = ray % 2 === 0 ? 1 : 0.8;
          const [across, down] = [Math.cos(angle) * long, Math.sin(angle) * long * 0.85];
          picture.line(x + across * near, y + down * near, x + across * far, y + down * far, thick, code);
        }
      }
    },
  });
}

/** Burnt grass that slowly comes back. */
function scorch(stage: Stage, { x, y }: Spot, radius: number, life: number): void {
  stage.play({
    layer: 'below',
    life,
    draw(picture, t) {
      const size = radius * Math.min(1, 2.4 * (1 - t));
      picture.glow(x, y, size, size * 0.6, darker);
      picture.glow(x, y, size * 0.6, size * 0.36, darker);
    },
  });
}

/** A silver cut through the enemy, with a slight bow. */
function slash(stage: Stage, { x, y }: Spot, angle: number, length: number, width: number, delay = 0): void {
  const [dirX, dirY] = [Math.cos(angle), Math.sin(angle)];
  const bow = length * 0.22;
  stage.play({
    layer: 'above',
    life: 0.26,
    delay,
    draw(picture, _t, age) {
      const front = easeOut(clamp(age / 0.08));
      const back = clamp((age - 0.09) / 0.17) ** 1.5;
      const points = Math.ceil(length / 2);
      const open = Math.min(1, (front - back) * 1.8);
      for (let point = 0; point <= points; point += 1) {
        const share = back + (front - back) * (point / points);
        const along = (share - 0.5) * length;
        const out = (0.25 - (share - 0.5) ** 2) * 4 * bow - bow * 0.6;
        const wide = width * open * Math.sin(Math.PI * (point / points)) ** 0.8;
        blobs.add(x + dirX * along - dirY * out, y + dirY * along + dirX * out, wide);
      }
      blobs.draw(picture, SLASH);
    },
  });
}

interface SunHit {
  readonly flash: number;
  readonly flashLife: number;
  readonly rays: number;
  readonly fire: number;
  readonly fireLife: number;
  readonly sparks: number;
  readonly embers: number;
  /** Pixels per second at most. */
  readonly sparkSpeed: number;
  readonly emberSpeed: number;
  readonly light: number;
  /** Long rays, burnt grass and flames that run outwards, for what bursts. */
  readonly beams: number;
  readonly scorch: number;
  readonly flames: number;
}
const SMALL_SUN: SunHit = {
  flash: 14,
  flashLife: 0.16,
  rays: 8,
  fire: 9,
  fireLife: 0.3,
  sparks: 8,
  embers: 3,
  sparkSpeed: 90,
  emberSpeed: 40,
  light: 24,
  beams: 0,
  scorch: 0,
  flames: 0,
};
const SUN_BURST: SunHit = {
  flash: 26,
  flashLife: 0.2,
  rays: 12,
  fire: 17,
  fireLife: 0.42,
  sparks: 16,
  embers: 12,
  sparkSpeed: 130,
  emberSpeed: 80,
  light: 42,
  beams: 40,
  scorch: 20,
  flames: 0,
};
/** For the little suns. */
const SUN_FALL: SunHit = {
  flash: 32,
  flashLife: 0.24,
  rays: 14,
  fire: 18,
  fireLife: 0.46,
  sparks: 22,
  embers: 16,
  sparkSpeed: 170,
  emberSpeed: 110,
  light: 58,
  beams: 56,
  scorch: 34,
  flames: 13,
};
/** The splash that the burst is drawn for, in tiles, and the one from which on whole suns fall. */
const BURST_SPLASH = 1.5;
const FALL_SPLASH = 2;
/** Pixels that the ring runs for every tile of the splash. */
const RING_REACH = 22;

/** Light turns into fire where it hits. `power` comes from upgrades. */
export function sunHit(stage: Stage, { splash = 0, size: tower }: ShotKind, { chest, feet }: HitSpot, power: number): void {
  const hit = splash >= FALL_SPLASH ? SUN_FALL : splash > 0 ? SUN_BURST : SMALL_SUN;
  const size = (splash === 0 ? tower : splash >= FALL_SPLASH ? 1 : 0.4 + (0.6 * splash) / BURST_SPLASH) * (1 + power * 0.4);
  groundLight(stage, feet, hit.light * size, hit.fireLife + 0.1);
  fireball(stage, chest, hit.fire * size, hit.fireLife);
  flash(stage, chest, hit.flash * size, hit.rays, SUN, hit.flashLife);
  const height = feet.y - chest.y;
  stage.spray({ ...feet, height }, {
    kind: 'spark',
    count: Math.round(hit.sparks * (1 + power)),
    speed: [40, hit.sparkSpeed],
    rise: [50, 140],
    life: [0.4, 0.75],
  });
  stage.spray({ ...feet, height }, {
    kind: 'ember',
    count: Math.round(hit.embers * (1 + power)),
    speed: [15, hit.emberSpeed],
    rise: [20, 70],
    life: [0.5, 1.1],
    spread: 4,
  });
  if (splash === 0) return;
  shockRing(stage, feet, splash * RING_REACH * (1 + power * 0.4), 6, [SUN[0], SUN[1]], hit.fireLife * 0.86, 0.03);
  sunRays(stage, chest, 12, hit.beams * size, 0.3);
  scorch(stage, feet, hit.scorch * size, 1.5);
  if (hit.flames > 0) ringOfFire(stage, feet, splash * TILE * 1.2 * size, hit.flames);
  stage.shake(hit.flames > 0 ? 2 : 1.6, 'tower');
}

/** Sparks for one more hit at a place where the same tower has just set off its fire. */
export function sparksOnly(stage: Stage, { chest, feet }: HitSpot): void {
  stage.spray({ ...feet, height: feet.y - chest.y }, { kind: 'spark', count: 6, speed: [60, 150], rise: [60, 150], life: [0.4, 0.7] });
}

/** Flames that run outwards over the ground until they burn down. */
function ringOfFire(stage: Stage, { x, y }: Spot, radius: number, count: number): void {
  const [turn, LIFE] = [stage.between(0, TURN), 0.78];
  const flame = flames[2];
  if (!flame) return;
  // Half of them stand behind the enemies in the middle.
  for (const side of [-1, 1]) {
    stage.play({
      layer: 'among',
      y: y + side * radius * 0.45,
      life: LIFE,
      delay: 0.06,
      draw(picture, t, age) {
        const [way, tall] = [radius * (0.3 + 0.7 * easeOut(clamp(t * 1.5))), Math.min(1.1, 0.5 + t * 4) * (1 - t ** 3)];
        for (let index = 0; index < count; index += 1) {
          const angle = turn + (index / count) * TURN;
          const down = Math.sin(angle);
          if (down >= 0 !== side > 0) continue;
          picture.stamp(flame, age * 15 + index * 2.3, x + Math.cos(angle) * way, y + down * way * 0.7, {
            stretch: [1, tall],
            mirrored: index % 2 === 0,
          });
        }
      },
    });
  }
}

interface MoonHit {
  readonly light: number;
  readonly cuts: number;
  readonly length: number;
  readonly width: number;
  readonly flash: number;
  readonly stars: number;
  /** How fast the stars fly, at least and at most. */
  readonly speed: readonly [number, number];
  /** Radius of the ring on the ground. */
  readonly ring: number;
}
/** By how many parts of the Moon the tower has. */
const MOON_HITS: readonly MoonHit[] = [
  { light: 18, cuts: 1, length: 38, width: 3, flash: 8, stars: 5, speed: [70, 100], ring: 0 },
  { light: 32, cuts: 2, length: 58, width: 4.6, flash: 16, stars: 10, speed: [140, 155], ring: 30 },
  // Blades that jump on cut only once, so that everyone sees where they go.
  { light: 36, cuts: 1, length: 58, width: 4.8, flash: 15, stars: 12, speed: [140, 160], ring: 34 },
  { light: 44, cuts: 1, length: 74, width: 6, flash: 19, stars: 16, speed: [150, 175], ring: 46 },
];
/** What is left of it after a jump. */
const JUMP_HIT: MoonHit = { light: 22, cuts: 1, length: 40, width: 3.6, flash: 10, stars: 5, speed: [90, 120], ring: 0 };
const CUT_PAUSE = 0.08;

/** Moonlight cuts. `strength` grows from 0 to 1 during the night, and by up to 1 more with upgrades. */
export function moonHit(
  stage: Stage,
  { parts, size: tower }: ShotKind,
  { chest, feet }: HitSpot,
  strength: number,
  isJump: boolean,
): void {
  const hit = isJump ? JUMP_HIT : MOON_HITS[parts - 1];
  if (!hit) return;
  const size = (1 + strength * (parts > 2 ? 0.18 : 0.3)) * (parts === 1 ? tower : 1);
  const angle = stage.between(-0.95, -0.6);
  groundLight(stage, feet, hit.light * size, 0.3);
  // The second one crosses the first.
  [angle, Math.PI - angle].slice(0, hit.cuts).forEach((cut, index) => {
    slash(stage, chest, cut, hit.length * size, hit.width * size, index * CUT_PAUSE);
  });
  flash(stage, chest, hit.flash * size, 4, MOON, 0.16, 0.01 + hit.cuts * CUT_PAUSE);
  stage.spray({ ...feet, height: feet.y - chest.y }, {
    kind: 'silverStar',
    count: hit.stars,
    speed: hit.speed,
    life: [0.4, 0.6],
    spread: 5,
  });
  if (hit.ring === 0) return;
  shockRing(stage, feet, hit.ring * size, 4, [MOON[0], MOON[1]], 0.32, 0.06);
  stage.shake(1.4, 'tower');
}
