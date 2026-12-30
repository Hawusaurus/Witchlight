import type { SimulationState } from '../../sim';
import type { Picture } from '../picture';
import { ENEMY_FEET, spotBetween, type Thing } from '../places';
import { flames, sleepLetters } from './art';
import type { Stage } from './stage';

/** Flames on an enemy, counted from its feet, with the size of each. */
type Flames = readonly (readonly [x: number, y: number, size: number])[];
/** They blaze up behind its back, so that its face stays free. */
const FLAMES_BEHIND: Flames = [
  [-6, -8, 2],
  [6, -11, 1],
];
const FLAMES_IN_FRONT: Flames = [
  [-5, 0, 0],
  [5, -2, 0],
];

interface Sufferer {
  /** Its flames behind and in front of it. */
  readonly fires: readonly Fire[];
  id: number;
  x: number;
  y: number;
  /** Seconds left. */
  burning: number;
  sleeping: number;
}

interface Fire extends Thing {
  y: number;
}

export interface Afflictions {
  update(seconds: number, state: SimulationState, alpha: number): void;
  things(): readonly Thing[];
  drawAbove(picture: Picture): void;
  clear(): void;
}

/** Shows which enemies burn or sleep. */
export function createAfflictions(stage: Stage): Afflictions {
  const pool: Sufferer[] = [];
  let sufferers: readonly Sufferer[] = [];
  let fires: readonly Thing[] = [];
  let time = 0;

  function drawFlames(picture: Picture, { id, x, y, burning }: Sufferer, places: Flames): void {
    places.forEach(([offsetX, offsetY, size], index) => {
      const flame = flames[size];
      // The small ones in front come and go in turns.
      const dance = size === 0 ? Math.sin(time * 5 + id + index * Math.PI) : 1;
      const tall = Math.min(1, 0.35 + burning * 1.3) * dance;
      if (flame && tall > 0.2) picture.stamp(flame, time * 13 + index * 2.3 + id * 1.7, x + offsetX, y + offsetY, {
        stretch: [1, tall],
        mirrored: index % 2 === 1,
      });
    });
  }

  function createSufferer(): Sufferer {
    const fireOf = (places: Flames): Fire => ({ y: 0, draw: (picture) => drawFlames(picture, sufferer, places) });
    const sufferer: Sufferer = {
      fires: [fireOf(FLAMES_BEHIND), fireOf(FLAMES_IN_FRONT)],
      id: 0,
      x: 0,
      y: 0,
      burning: 0,
      sleeping: 0,
    };
    return sufferer;
  }

  function drawLetters(picture: Picture, { id, x, y, sleeping }: Sufferer): void {
    const rows = sleepLetters.length;
    for (let index = 0; index < rows; index += 1) {
      const t = (time * 0.6 + index / rows + id * 0.37) % 1;
      // Letters that would come up after it is awake again stay away.
      if (t > 0.94 || (1 - t) / 0.6 > sleeping + 1.4) continue;
      const letter = sleepLetters[Math.min(rows - 1, Math.floor(t * rows * 1.15))];
      if (letter) picture.stamp(letter, 0, x + 6 + t * 15 + Math.sin(t * 7 + id) * 2, y - 23 - t * 30);
    }
  }

  return {
    update(seconds, { phase, enemies }, alpha) {
      time += seconds;
      let count = 0;
      for (const enemy of enemies) {
        // After the night, enemies stand still and would burn for ever.
        if (phase !== 'wave' || (enemy.burning <= 0 && enemy.sleeping <= 0)) continue;
        const spot = spotBetween(enemy, alpha);
        const sufferer = (pool[count] ??= createSufferer());
        Object.assign(sufferer, {
          id: enemy.id,
          x: spot.x,
          y: spot.y + ENEMY_FEET,
          burning: enemy.burning,
          sleeping: enemy.sleeping,
        });
        sufferer.fires.forEach((fire, index) => (fire.y = sufferer.y + (index === 0 ? -0.5 : 0.5)));
        count += 1;
      }
      sufferers = pool.slice(0, count);
      fires = sufferers.flatMap((sufferer) => (sufferer.burning > 0 ? sufferer.fires : []));
      for (const { x, y, burning, sleeping } of sufferers) {
        if (burning > 0 && stage.often(4.5, seconds) > 0) {
          stage.throwOne('ember', {
            x: x + stage.between(-9, 9),
            y,
            height: stage.between(4, 24),
            speedX: stage.between(-12, 12),
            rise: 24,
            life: stage.between(0.4, 0.8),
          });
        }
        if (sleeping > 0 && stage.often(2.5, seconds) > 0) {
          stage.throwOne('plumStar', {
            x: x + stage.between(-13, 13),
            y,
            height: stage.between(0, 26),
            rise: -8,
            life: stage.between(0.5, 0.9),
          });
        }
      }
    },
    things: () => fires,
    drawAbove(picture) {
      for (const sufferer of sufferers) if (sufferer.sleeping > 0) drawLetters(picture, sufferer);
    },
    clear() {
      sufferers = [];
      fires = [];
    },
  };
}
