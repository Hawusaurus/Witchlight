import { createRandom, type Mover } from '../../sim';
import type { Picture } from '../picture';
import { type Spot, spotBetween, type Thing } from '../places';
import { createParticles, type ParticleKind, type Particles, type Start } from './particles';
import { TURN } from './shapes';

/** `below` lies on the ground, `among` stands between towers and enemies, `above` flies over everything. */
export type Layer = 'below' | 'among' | 'above';

/** Something that is shown for a moment. */
export interface Act {
  readonly layer: Layer;
  /** The pixel row where it stands on the ground, for `among`. */
  readonly y?: number;
  /** Seconds that it takes. */
  readonly life: number;
  /** Seconds until it starts. */
  readonly delay?: number;
  /** `t` runs from 0 to 1, `age` counts the seconds. */
  draw?(picture: Picture, t: number, age: number): void;
  /** Called once per picture while it is running, to throw particles. */
  update?(seconds: number, t: number): void;
}

/** Throws particles in all directions. */
export interface Spray {
  readonly kind: ParticleKind;
  readonly count: number;
  /** Pixels per second along the ground, at least and at most. */
  readonly speed: readonly [number, number];
  readonly rise?: readonly [number, number];
  readonly life: readonly [number, number];
  /** How far from the middle they start. */
  readonly spread?: number;
}

export interface Stage {
  play(act: Act): void;
  /** Does something after this many seconds. */
  later(delay: number, action: () => void): void;
  readonly particles: Particles;
  spray(spot: { readonly x: number; readonly y: number; readonly height?: number }, spray: Spray): void;
  throwOne(kind: ParticleKind, start: Start): void;
  between(from: number, to: number): number;
  /** How often something happens in this picture that happens `rate` times per second. */
  often(rate: number, seconds: number): number;
  /** Shakes the picture by this many pixels. Attacks of towers only do it when it was calm before. */
  shake(strength: number, cause: 'tower' | 'moment'): void;
  readonly offset: readonly [x: number, y: number];
  /** Where something is in this picture. */
  whereIs(mover: Mover): Spot;
  update(seconds: number, alpha: number): void;
  draw(layer: 'below' | 'above', picture: Picture): void;
  things(): readonly Thing[];
  clear(): void;
}

interface Running extends Thing {
  readonly act: Act;
  age: number;
}

const MOST_ACTS = 220;
const SHAKE_SECONDS = 0.24;
/** Seconds between two shakes by towers. */
const CALM = 1.8;

export function createStage(): Stage {
  const random = createRandom(11);
  const particles = createParticles(random.next);
  let running: Running[] = [];
  let waiting: { left: number; readonly action: () => void }[] = [];
  let [shaking, shakeAge, calm] = [0, 0, 0];
  let stepShare = 1;

  const between = (from: number, to: number): number => from + random.next() * (to - from);

  return {
    particles,
    between,
    throwOne: particles.add,
    play(act) {
      if (running.length >= MOST_ACTS) running.shift();
      const entry: Running = {
        act,
        age: -(act.delay ?? 0),
        y: act.y ?? 0,
        draw(picture) {
          if (entry.age >= 0) act.draw?.(picture, entry.age / act.life, entry.age);
        },
      };
      running.push(entry);
    },
    later(delay, action) {
      if (delay <= 0) action();
      else waiting.push({ left: delay, action });
    },
    spray({ x, y, height = 0 }, { kind, count, speed, rise = [0, 0], life, spread = 0 }) {
      const first = random.next() * TURN;
      for (let index = 0; index < count; index += 1) {
        const angle = first + ((index + between(-0.3, 0.3)) / count) * TURN;
        const [across, down, fast] = [Math.cos(angle), Math.sin(angle) * 0.7, between(...speed)];
        particles.add(kind, {
          x: x + across * spread,
          y: y + down * spread,
          height,
          speedX: across * fast,
          speedY: down * fast,
          rise: between(...rise),
          life: between(...life),
        });
      }
    },
    often: (rate, seconds) => Math.floor(rate * seconds + random.next()),
    shake(strength, cause) {
      if (cause === 'tower' && calm > 0) return;
      const left = shaking * (1 - shakeAge / SHAKE_SECONDS);
      if (strength < left) return;
      [shaking, shakeAge, calm] = [Math.min(3, strength), 0, CALM];
    },
    get offset(): readonly [x: number, y: number] {
      const left = shaking * (1 - shakeAge / SHAKE_SECONDS);
      return [Math.sin(shakeAge * 62) * left, Math.cos(shakeAge * 49) * left * 0.7];
    },
    whereIs: (mover) => spotBetween(mover, stepShare),
    update(seconds, alpha) {
      stepShare = alpha;
      shakeAge = Math.min(SHAKE_SECONDS, shakeAge + seconds);
      calm = Math.max(0, calm - seconds);
      const due = waiting.filter((entry) => (entry.left -= seconds) <= 0);
      if (due.length > 0) waiting = waiting.filter(({ left }) => left > 0);
      for (const { action } of due) action();
      for (const entry of running) {
        entry.age += seconds;
        if (entry.age >= 0 && entry.age < entry.act.life) entry.act.update?.(seconds, entry.age / entry.act.life);
      }
      if (running.some(({ act, age }) => age >= act.life)) running = running.filter(({ act, age }) => age < act.life);
      particles.update(seconds);
    },
    draw(layer, picture) {
      for (const entry of running) if (entry.act.layer === layer) entry.draw(picture);
    },
    things: () => running.filter(({ act }) => act.layer === 'among'),
    clear() {
      running = [];
      waiting = [];
      particles.clear();
      [shaking, calm] = [0, 0];
    },
  };
}
