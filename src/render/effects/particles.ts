import { colorCode, glowCode, type Ramp } from '../palette';
import type { Picture } from '../picture';
import type { Sprite } from '../sprites';
import { bits, stars } from './art';

interface Look {
  /** Pixels per second, per second. Below 0 it rises. */
  readonly gravity: number;
  /** How fast it loses its speed. */
  readonly drag: number;
  /** Share of its speed that it keeps when it hits the ground. Without it, it flies on. */
  readonly bounce?: number;
  /** Sways to the side by this many pixels. */
  readonly sway?: number;
  readonly shape:
    | { readonly type: 'streak'; readonly colors: readonly number[] }
    | { readonly type: 'square'; readonly size: number; readonly colors: readonly number[] }
    /** Grows and shrinks through the sizes of the star. */
    | { readonly type: 'star'; readonly sprite: Sprite; readonly size: number }
    | { readonly type: 'flutter'; readonly sprite: Sprite };
}

const glow = (...tones: readonly (readonly [
  Ramp,
  number,
])[]): readonly number[] => tones.map(([ramp, step]) => glowCode(ramp, step));
const twinkling = (sprite: Sprite, size: number, gravity = 0): Look => ({
  gravity,
  drag: 3,
  shape: { type: 'star', sprite, size },
});

const looks = {
  spark: {
    gravity: 300,
    drag: 0.8,
    bounce: 0.5,
    shape: { type: 'streak', colors: glow(['gold', 3], ['gold', 1], ['fox', 2], ['fox', 1]) },
  },
  ember: {
    gravity: -26,
    drag: 2.5,
    sway: 2,
    shape: { type: 'square', size: 2, colors: glow(['gold', 2], ['gold', 0], ['fox', 2], ['fox', 0]) },
  },
  firefly: {
    gravity: -6,
    drag: 1.5,
    sway: 5,
    shape: { type: 'square', size: 2, colors: glow(['fox', 3], ['gold', 2], ['gold', 2], ['gold', 0]) },
  },
  crumb: {
    gravity: 340,
    drag: 0.6,
    bounce: 0.3,
    shape: { type: 'square', size: 2, colors: [colorCode('dirt', 1), colorCode('dirt', 0), colorCode('wood', 1)] },
  },
  shade: {
    gravity: -30,
    drag: 2,
    sway: 3,
    shape: { type: 'square', size: 3, colors: [colorCode('dusk', 2), colorCode('dusk', 1), colorCode('dusk', 0)] },
  },
  drop: {
    gravity: 260,
    drag: 0.6,
    shape: { type: 'square', size: 3, colors: [colorCode('dusk', 0), colorCode('dusk', 1), colorCode('plum', 1)] },
  },
  silverStar: twinkling(stars.silver, 3),
  blueStar: twinkling(stars.blue, 2),
  goldStar: twinkling(stars.gold, 3),
  mintStar: twinkling(stars.mint, 3),
  plumStar: twinkling(stars.plum, 2),
  leaf: { gravity: 90, drag: 2.6, sway: 4, bounce: 0, shape: { type: 'flutter', sprite: bits.leaf } },
  petal: { gravity: 60, drag: 2.6, sway: 5, bounce: 0, shape: { type: 'flutter', sprite: bits.petal } },
  blossom: { gravity: 40, drag: 2.6, sway: 6, bounce: 0, shape: { type: 'flutter', sprite: bits.pinkPetal } },
  windLeaf: { gravity: 5, drag: 0, sway: 6, shape: { type: 'flutter', sprite: bits.windLeaf } },
  windAutumnLeaf: { gravity: 5, drag: 0, sway: 6, shape: { type: 'flutter', sprite: bits.autumnLeaf } },
  goldPetal: { gravity: 3, drag: 0, sway: 7, shape: { type: 'flutter', sprite: bits.goldPetal } },
} as const satisfies Record<string, Look>;

export type ParticleKind = keyof typeof looks;

interface Particle {
  look: Look;
  /** The spot on the ground below it. */
  x: number;
  y: number;
  /** Pixels above the ground. */
  height: number;
  speedX: number;
  speedY: number;
  rise: number;
  age: number;
  life: number;
  /** Makes each one move in its own way. */
  phase: number;
}

export interface Start {
  readonly x: number;
  readonly y: number;
  readonly height?: number;
  /** Pixels per second along the ground, and upwards. */
  readonly speedX?: number;
  readonly speedY?: number;
  readonly rise?: number;
  readonly life: number;
}

export interface Particles {
  add(kind: ParticleKind, start: Start): void;
  update(seconds: number): void;
  draw(picture: Picture): void;
  clear(): void;
}

const MOST = 340;

export function createParticles(chance: () => number): Particles {
  const pool: Particle[] = [];
  /** The next one to replace when there are too many. */
  let oldest = 0;
  let count = 0;

  function drawOne(picture: Picture, { look, x, y, height, speedX, speedY, rise, age, life, phase }: Particle): void {
    const t = age / life;
    const sway = look.sway ? Math.sin(phase * 6 + age * 5) * look.sway : 0;
    const [left, top] = [x + sway, y - height];
    const { shape } = look;
    if (shape.type === 'star') {
      const size = Math.sin(Math.PI * Math.min(1, t * 0.85 + 0.15)) * shape.size;
      return picture.stamp(shape.sprite, Math.min(shape.size, Math.round(size)), left, top);
    }
    if (shape.type === 'flutter') {
      if (t > 0.8 && Math.floor(age * 20) % 2 === 0) return;
      return picture.stamp(shape.sprite, look.bounce !== undefined && height <= 0 ? 1 : phase * 4 + age * 7, left, top);
    }
    const color = shape.colors[Math.floor(t * shape.colors.length)] ?? 0;
    if (shape.type === 'streak') {
      const long = 0.035 * (1 - t);
      picture.line(left - speedX * long, top - (speedY - rise) * long, left, top, 1, color);
      if (t < 0.6) picture.box(left - 1, top - 1, 2, 2, color);
      return;
    }
    const size = Math.max(1, Math.ceil(shape.size * (1 - t * t)));
    picture.box(left - size / 2, top - size / 2, size, size, color);
  }

  return {
    add(kind, { x, y, height = 0, speedX = 0, speedY = 0, rise = 0, life }) {
      let slot = count;
      if (count < MOST) count += 1;
      else {
        slot = oldest;
        oldest = (oldest + 1) % MOST;
      }
      const particle = (pool[slot] ??= {} as Particle);
      Object.assign(particle, { look: looks[kind], x, y, height, speedX, speedY, rise, age: 0, life, phase: chance() });
    },
    update(seconds) {
      for (let index = count - 1; index >= 0; index -= 1) {
        const particle = pool[index];
        const last = pool[count - 1];
        if (!particle || !last) continue;
        const { look } = particle;
        particle.age += seconds;
        if (particle.age >= particle.life) {
          pool[index] = last;
          pool[count - 1] = particle;
          count -= 1;
          continue;
        }
        const keep = Math.exp(-look.drag * seconds);
        particle.speedX *= keep;
        particle.speedY *= keep;
        particle.rise = particle.rise * keep - look.gravity * seconds;
        particle.x += particle.speedX * seconds;
        particle.y += particle.speedY * seconds;
        particle.height += particle.rise * seconds;
        if (look.bounce === undefined || particle.height > 0) continue;
        particle.height = 0;
        particle.rise = Math.abs(particle.rise) * look.bounce;
        particle.speedX *= look.bounce;
        particle.speedY *= look.bounce;
      }
    },
    draw(picture) {
      for (let index = 0; index < count; index += 1) {
        const particle = pool[index];
        if (particle) drawOne(picture, particle);
      }
    },
    clear() {
      count = 0;
    },
  };
}
