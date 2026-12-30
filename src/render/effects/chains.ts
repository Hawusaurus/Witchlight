import type { Enemy } from '../../sim';
import { glowCode, glowing } from '../palette';
import type { Picture } from '../picture';
import { ENEMY_CHEST, ENEMY_FEET, type Spot } from '../places';
import { elementTones } from './flashes';
import type { ShotKind } from './kinds';
import { brightStar, clamp } from './shapes';
import type { Stage } from './stage';

/** Lightning for beams, and a chain of stars for the blades that jump the furthest. */
type ChainLook = 'lightning' | 'stars';
/** From so many jumps on, a blade draws stars. Others only leave their ribbons. */
const STAR_JUMPS = 4;

/** The way of one jumping shot, from enemy to enemy. */
export interface Chain {
  readonly look: ChainLook;
  readonly enemies: Enemy[];
  readonly power: number;
  /** The shot is on its way to the next one. */
  isFlying: boolean;
  /** Seconds since it has hit the last one. */
  ended: number;
}

export interface Chains {
  /** A shot has landed on this enemy. Returns the chain that it belongs to, if it leaves one. */
  hit(kind: ShotKind, enemy: Enemy | undefined, power: number, chain?: Chain): Chain | undefined;
  update(seconds: number): void;
  drawAbove(picture: Picture): void;
  clear(): void;
}

/** Seconds that they stay after the last hit. */
const STAY: Readonly<Record<ChainLook, number>> = { lightning: 0.4, stars: 0.75 };
/** Seconds until the light has run through all the stars. */
const RUN = 0.22;
/** Pixels between two corners of a flash of lightning, and how far they are off its way. */
const [CORNER, OFF] = [9, 5];
/** Lightning finds a new way this many times per second. */
const FLICKER = 17;
const [EDGE, BODY, CORE] = elementTones.moon;
const VEIL = glowCode('blue', 1);

export function createChains(stage: Stage): Chains {
  let chains: Chain[] = [];
  let time = 0;

  const spotsOf = ({ enemies }: Chain): readonly Spot[] =>
    enemies.map((enemy) => {
      const { x, y } = stage.whereIs(enemy);
      return { x, y: y + ENEMY_CHEST };
    });

  function drawLightning(picture: Picture, spots: readonly Spot[], { ended, power }: Chain): void {
    const open = 1 - clamp((ended - 0.12) / (STAY.lightning - 0.12));
    const beat = Math.floor(time * FLICKER);
    const ways = spots.slice(1).map((to, link) => {
      const from = spots[link] ?? to;
      const far = Math.max(1, Math.hypot(to.x - from.x, to.y - from.y));
      const corners = Math.max(2, Math.round(far / CORNER));
      return Array.from({ length: corners + 1 }, (_, corner): Spot => {
        const share = corner / corners;
        const off = Math.sin((corner * 7.3 + link * 3.1 + beat * 5.7) * 2.1) * OFF * Math.min(1, 3 * share, 3 * (1 - share));
        return {
          x: from.x + (to.x - from.x) * share - ((to.y - from.y) / far) * off,
          y: from.y + (to.y - from.y) * share + ((to.x - from.x) / far) * off,
        };
      });
    });
    const wide = 1 + power * 0.5;
    for (const [thick, code] of [[7 * wide, VEIL], [4.4 * wide, BODY], [2 * wide, CORE]] as const) {
      const own = Math.round(thick * open);
      if (own < 1) continue;
      for (const way of ways) {
        for (let corner = 1; corner < way.length; corner += 1) {
          const [a, b] = [way[corner - 1], way[corner]];
          if (a && b) picture.line(a.x, a.y, b.x, b.y, own, code);
        }
      }
    }
    for (const { x, y } of spots.slice(1)) brightStar(picture, x, y, 6, (9 + power * 3) * open, beat, [EDGE, BODY, CORE]);
  }

  function drawStars(picture: Picture, spots: readonly Spot[], { ended, power }: Chain): void {
    // The light runs from the first star to the last one, stays for a moment and goes out.
    const lit = clamp(ended / RUN) * spots.length;
    const fade = clamp((ended - RUN - 0.16) / (STAY.stars - RUN - 0.16));
    spots.forEach(({ x, y }, index) => {
      const next = spots[index + 1];
      if (!next) return;
      const far = Math.hypot(next.x - x, next.y - y);
      const share = clamp(lit - index);
      if (share > 0 && fade < 0.6) {
        const [toX, toY] = [x + (next.x - x) * share, y + (next.y - y) * share];
        picture.line(x, y, toX, toY, 3, BODY);
        picture.line(x, y, toX, toY, 1, CORE);
      }
      for (let way = 6 + ((time * 14) % 5); way < far - 4; way += 5) {
        if (way / far < share || fade > way / far) continue;
        picture.box(x + ((next.x - x) * way) / far, y + ((next.y - y) * way) / far, 2, 2, BODY);
      }
    });
    spots.forEach(({ x, y }, index) => {
      const flare = clamp(lit - index);
      const size = (flare > 0 ? 5 + 6 * flare : 5 + Math.sin(time * 14 + index * 2)) * (1 + power * 0.2) * (1 - fade);
      picture.glow(x, y, size + 6, size + 6, glowing);
      brightStar(picture, x, y, 4, size, 0, [EDGE, BODY, CORE]);
    });
  }

  return {
    hit({ isBeam, jumps }, enemy, power, old) {
      const look = isBeam ? 'lightning' : 'stars';
      if (!jumps || (look === 'stars' && jumps.count < STAR_JUMPS)) return undefined;
      const chain: Chain = old ?? { look, enemies: [], power, isFlying: false, ended: 0 };
      if (!old) chains.push(chain);
      if (enemy) chain.enemies.push(enemy);
      chain.isFlying = false;
      return chain;
    },
    update(seconds) {
      time += seconds;
      if (chains.length === 0) return;
      for (const chain of chains) {
        if (chain.isFlying) continue;
        const isNew = chain.ended === 0;
        chain.ended += seconds;
        if (!isNew || chain.look === 'lightning' || chain.enemies.length < 2) continue;
        for (const enemy of chain.enemies) {
          const { x, y } = stage.whereIs(enemy);
          stage.spray({ x, y: y + ENEMY_FEET, height: ENEMY_FEET - ENEMY_CHEST }, {
            kind: 'goldStar',
            count: 3,
            speed: [40, 80],
            rise: [10, 60],
            life: [0.5, 0.9],
          });
        }
      }
      chains = chains.filter(({ look, ended }) => ended < STAY[look]);
    },
    drawAbove(picture) {
      for (const chain of chains) {
        if (chain.enemies.length < 2) continue;
        if (chain.look === 'lightning') drawLightning(picture, spotsOf(chain), chain);
        else drawStars(picture, spotsOf(chain), chain);
      }
    },
    clear() {
      chains = [];
    },
  };
}
