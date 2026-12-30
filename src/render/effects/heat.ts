import { type SimulationState, type Tower, towers } from '../../sim';
import { glowCode, lighter } from '../palette';
import type { Picture } from '../picture';
import { ENEMY_FEET, spotOf, TILE } from '../places';
import { arrowHead, easeOut, ring, TURN } from './shapes';
import type { Stage } from './stage';

/** Seconds that it takes to appear and to fade. */
const FADE = 0.7;
/** How fast it turns, in turns per second. */
const PACE = 0.018;
const RAYS = 28;
/** Embers that rise from it, per second. */
const EMBERS = 9;
const DOTS = 4;
const [RAY, CORE] = [glowCode('fox', 2), glowCode('gold', 0)];

/** A wheel of sunlight on the ground, along the edge of the range in which everything burns. */
export interface Heat {
  update(seconds: number, state: SimulationState): void;
  drawBelow(picture: Picture): void;
  clear(): void;
}

export function createHeat(stage: Stage): Heat {
  let hot: readonly Tower[] = [];
  let [time, grown] = [0, 0];

  const placeOf = (tower: Tower): readonly [x: number, y: number, radius: number] => {
    const { x, y } = spotOf(tower);
    return [x, y + ENEMY_FEET, towers[tower.kind].range * TILE];
  };

  return {
    update(seconds, { phase, towers: all }) {
      time += seconds;
      hot = all.filter(({ kind }) => towers[kind].heat);
      grown = Math.min(1, Math.max(0, grown + (phase === 'wave' && hot.length > 0 ? seconds : -seconds) / FADE));
      if (grown < 1) return;
      for (const tower of hot) {
        if (stage.often(EMBERS, seconds) === 0) continue;
        const [x, y, radius] = placeOf(tower);
        const angle = stage.between(0, TURN);
        stage.throwOne('ember', {
          x: x + Math.cos(angle) * radius,
          y: y + Math.sin(angle) * radius,
          rise: 30,
          life: stage.between(0.7, 1.3),
        });
      }
    },
    drawBelow(picture) {
      if (grown <= 0) return;
      for (const tower of hot) {
        const [x, y, full] = placeOf(tower);
        const radius = full * (0.6 + 0.4 * easeOut(grown));
        ring(picture, x, y, radius + 1, 5, 1, lighter);
        for (let index = 0; index < RAYS; index += 1) {
          const angle = (index / RAYS + time * PACE) * TURN;
          const [across, down] = [Math.cos(angle), Math.sin(angle)];
          const isLong = index % 2 === 0;
          const [tip, long, half] = isLong ? [radius + 7, 9, 3.2] : [radius + 3, 5, 2.2];
          arrowHead(picture, x + across * tip, y + down * tip, angle, long * grown, half, RAY);
          if (isLong) arrowHead(picture, x + across * (tip - 2), y + down * (tip - 2), angle, 5 * grown, 1.6, CORE);
          // A line of dots from one ray to the next.
          for (let dot = 1; dot <= DOTS; dot += 1) {
            const own = angle + (dot / (DOTS + 1)) * (TURN / RAYS);
            picture.box(x + Math.cos(own) * (radius - 2), y + Math.sin(own) * (radius - 2), 2, 1, dot % 2 === 0 ? RAY : CORE);
          }
        }
      }
    },
    clear() {
      hot = [];
      grown = 0;
    },
  };
}
