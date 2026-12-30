import type { Enemy } from '../../sim';
import { glowCode } from '../palette';
import { ENEMY_CHEST, ENEMY_FEET } from '../places';
import { flash, type Tones } from './flashes';
import { createPauses } from './pauses';
import type { Stage } from './stage';

const DREAM: Tones = [glowCode('plum', 1), glowCode('plum', 3), glowCode('plum', 4)];
/** So many dreams burst at once at most, and seconds until the same enemy shows it again. */
const MOST = 4;
const PAUSE = 0.5;

export interface Dreams {
  /** A tower that hurts sleeping enemies the most has hit these. */
  hit(enemies: readonly Enemy[]): void;
  update(seconds: number): void;
  clear(): void;
}

/** Lets the dream of an enemy burst into stars when it is hit in its sleep. */
export function createDreams(stage: Stage): Dreams {
  const pauses = createPauses();
  return {
    hit(enemies) {
      const dreaming = enemies.filter(({ id, sleeping }) => sleeping > 0 && !pauses.has(id));
      for (const enemy of dreaming.slice(0, MOST)) {
        pauses.start(enemy.id, PAUSE);
        const { x, y } = stage.whereIs(enemy);
        const head = { x, y: y + ENEMY_CHEST - 10 };
        flash(stage, head, 13, 5, DREAM, 0.3);
        const foot = { x, y: y + ENEMY_FEET, height: ENEMY_FEET - ENEMY_CHEST + 10 };
        stage.spray(foot, { kind: 'plumStar', count: 6, speed: [40, 90], rise: [30, 80], life: [0.5, 0.9], spread: 6 });
        stage.spray(foot, { kind: 'goldStar', count: 2, speed: [20, 50], rise: [60, 100], life: [0.5, 0.8], spread: 3 });
      }
    },
    update: pauses.update,
    clear: pauses.clear,
  };
}
