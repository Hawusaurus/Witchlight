import type { TowerKind } from '../../sim';
import { darker, glowCode, glowing, lighter, muchLighter } from '../palette';
import type { Paint } from '../picture';
import type { Spot } from '../places';
import type { ParticleKind } from './particles';
import { brightStar, clamp, createBlobs, easeOut, type Layers, ring, TURN } from './shapes';
import type { Stage } from './stage';

const SUN = [glowCode('fox', 1), glowCode('gold', 1), glowCode('gold', 3)] as const;
const MOON = [glowCode('blue', 0), glowCode('blue', 3), glowCode('gold', 3)] as const;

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

/** A star that is large at once and gone right after. */
export function flash(
  stage: Stage,
  { x, y }: Spot,
  size: number,
  rays: number,
  tones: readonly [Paint, Paint, Paint],
  life = 0.17,
  delay = 0,
): void {
  stage.play({
    layer: 'above',
    life,
    delay,
    draw(picture, t) {
      const large = t < 0.35 ? 0.75 + t * 0.7 : 1 - ((t - 0.35) / 0.65) ** 2;
      brightStar(
        picture,
        x,
        y,
        rays,
        size * large,
        t < 0.35 ? 0 : TURN / rays,
        t < 0.35 ? [tones[0], tones[2], tones[2]] : tones,
      );
    },
  });
}

/** Lights up the ground for a moment. */
export function groundLight(stage: Stage, { x, y }: Spot, radius: number, life: number, delay = 0): void {
  stage.play({
    layer: 'below',
    life,
    delay,
    draw(picture, t) {
      const size = radius * (1 - t ** 3);
      picture.glow(x, y, size, size * 0.7, lighter);
      if (t < 0.5) picture.glow(x, y, size * 0.6, size * 0.42, muchLighter);
    },
  });
  stage.play({
    layer: 'above',
    life,
    delay,
    draw: (picture, t) => picture.glow(x, y - 8, radius * (1 - t ** 3), radius * 0.8 * (1 - t ** 3), glowing),
  });
}

/** A ring that runs outwards over the ground and gets thinner. */
export function shockRing(
  stage: Stage,
  { x, y }: Spot,
  radius: number,
  thickness: number,
  tones: readonly [outer: Paint, inner: Paint],
  life: number,
  delay = 0,
): void {
  stage.play({
    layer: 'below',
    life,
    delay,
    draw(picture, t) {
      const [size, thick] = [4 + (radius - 4) * easeOut(t), thickness * (1 - t)];
      ring(picture, x, y, size + 1, Math.max(1, thick * 0.6), 0.7, tones[0]);
      if (thick > 0.8) ring(picture, x, y, size, thick, 0.7, tones[1]);
    },
  });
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
export function slash(stage: Stage, { x, y }: Spot, angle: number, length: number, width: number, delay = 0): void {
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
  readonly rays: number;
  readonly fire: number;
  readonly fireLife: number;
  readonly sparks: number;
  readonly embers: number;
  readonly light: number;
}
const sunHits: Partial<Record<TowerKind, SunHit>> = {
  lantern: { flash: 14, rays: 8, fire: 9, fireLife: 0.3, sparks: 8, embers: 3, light: 24 },
  'midsummer-lamp': { flash: 26, rays: 12, fire: 17, fireLife: 0.42, sparks: 16, embers: 12, light: 42 },
};

/** Light turns into fire where it hits. `power` comes from upgrades. */
export function sunHit(stage: Stage, kind: TowerKind, { chest, feet }: HitSpot, power: number): void {
  const hit = sunHits[kind];
  if (!hit) return;
  const isBig = kind === 'midsummer-lamp';
  const size = 1 + power * 0.4;
  groundLight(stage, feet, hit.light * size, hit.fireLife + 0.1);
  fireball(stage, chest, hit.fire * size, hit.fireLife);
  flash(stage, chest, hit.flash * size, hit.rays, SUN, isBig ? 0.2 : 0.16);
  const height = feet.y - chest.y;
  stage.spray({ ...feet, height }, {
    kind: 'spark',
    count: Math.round(hit.sparks * (1 + power)),
    speed: [40, isBig ? 130 : 90],
    rise: [50, 140],
    life: [0.4, 0.75],
  });
  stage.spray({ ...feet, height }, {
    kind: 'ember',
    count: Math.round(hit.embers * (1 + power)),
    speed: [15, isBig ? 80 : 40],
    rise: [20, 70],
    life: [0.5, 1.1],
    spread: 4,
  });
  if (!isBig) return;
  shockRing(stage, feet, 33 * size, 6, [SUN[0], SUN[1]], 0.36, 0.03);
  sunRays(stage, chest, 12, 40 * size, 0.3);
  scorch(stage, feet, 20 * size, 1.5);
  stage.shake(1.6, 'tower');
}

/** Moonlight cuts. `strength` grows from 0 to 1 during the night, and by up to 1 more with upgrades. */
export function moonHit(stage: Stage, kind: TowerKind, { chest, feet }: HitSpot, strength: number): void {
  const isBig = kind === 'half-moon';
  const size = 1 + strength * 0.3;
  const angle = stage.between(-0.95, -0.6);
  groundLight(stage, feet, (isBig ? 32 : 18) * size, 0.3);
  slash(stage, chest, angle, (isBig ? 58 : 38) * size, (isBig ? 4.6 : 3) * size);
  if (isBig) slash(stage, chest, Math.PI - angle, 58 * size, 4.6 * size, 0.08);
  flash(stage, chest, (isBig ? 16 : 8) * size, 4, MOON, 0.16, isBig ? 0.17 : 0.09);
  const height = feet.y - chest.y;
  const star: ParticleKind = 'silverStar';
  stage.spray({ ...feet, height }, {
    kind: star,
    count: isBig ? 10 : 5,
    speed: isBig ? [140, 155] : [70, 100],
    life: [0.4, 0.6],
    spread: 5,
  });
  if (!isBig) return;
  shockRing(stage, feet, 30 * size, 4, [MOON[0], MOON[1]], 0.32, 0.06);
  stage.shake(1.4, 'tower');
}
