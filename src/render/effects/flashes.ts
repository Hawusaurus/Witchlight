import type { Element } from '../../sim';
import { glowCode, glowing, lighter, muchLighter } from '../palette';
import type { Paint } from '../picture';
import type { Spot } from '../places';
import { brightStar, easeOut, ring, TURN } from './shapes';
import type { Stage } from './stage';

export type Tones = readonly [edge: Paint, body: Paint, core: Paint];
/** The light of every element. */
export const elementTones = {
  sun: [glowCode('fox', 1), glowCode('gold', 1), glowCode('gold', 3)],
  nature: [glowCode('leaf', 1), glowCode('grass', 4), glowCode('grass', 5)],
  moon: [glowCode('blue', 0), glowCode('blue', 3), glowCode('gold', 3)],
} as const satisfies Record<Element, Tones>;

/** A star that is large at once and gone right after. */
export function flash(
  stage: Stage,
  { x, y }: Spot,
  size: number,
  rays: number,
  tones: Tones,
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
