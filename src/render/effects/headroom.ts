import type { Enemy } from '../../sim';
import { ENEMY_FEET, type Spot } from '../places';
import type { Sprites } from '../sprites';
import type { Stage } from './stage';

/** Half of the size of a sign, with a little air around it. */
const HALF = 5;
/** Signs that are shown already may come this much closer to something, so that they do not flicker. */
const PATIENCE = 2;
const PACE = 8;

/** The bar that shows the health of an enemy, counted from the middle of its upper edge. */
const BAR = { half: 9, height: 4 } as const;

/** A sign above the head of an enemy. */
export interface Sign {
  /** Its middle. */
  x: number;
  y: number;
  /** From 0 to 1: it is as large as it has room. */
  size: number;
}

/**
 * The room above the heads of a crowd. Health bars always stay free, and signs never lie on each other:
 * where enemies walk close together, only some of them have one.
 */
export interface HeadRoom {
  /** Starts a new picture. */
  begin(enemies: readonly Enemy[]): void;
  /** The middle of the upper edge of an enemy. */
  topOf(enemy: Enemy): Spot;
  /** Moves a sign, and lets it grow if it has room there or shrink if it has none. */
  place(sign: Sign, x: number, y: number, seconds: number): void;
}

export function createHeadRoom(stage: Stage, sprites: Sprites): HeadRoom {
  let tops: readonly Spot[] = [];
  let signs: Spot[] = [];

  const topOf = (enemy: Enemy): Spot => {
    const { x, y } = stage.whereIs(enemy);
    const side = Math.abs(enemy.dirX) > Math.abs(enemy.dirZ);
    const sprite = sprites[`${enemy.kind}-${side ? 'side' : enemy.dirZ > 0 ? 'down' : 'up'}`];
    return { x: Math.round(x), y: Math.round(y + ENEMY_FEET) - sprite.height };
  };

  const isFree = (x: number, y: number, half: number): boolean =>
    tops.every((top) =>
      Math.abs(top.x - x) >= BAR.half + half || y + half <= top.y || y - half >= top.y + BAR.height,
    ) && signs.every((sign) => Math.abs(sign.x - x) >= HALF + half || Math.abs(sign.y - y) >= HALF + half);

  return {
    topOf,
    begin(enemies) {
      tops = enemies.map(topOf);
      signs = [];
    },
    place(sign, x, y, seconds) {
      const hasRoom = isFree(x, y, sign.size > 0.5 ? HALF - PATIENCE : HALF);
      sign.size = Math.min(1, Math.max(0, sign.size + (hasRoom ? PACE : -PACE) * seconds));
      Object.assign(sign, { x, y });
      if (hasRoom) signs.push({ x, y });
    },
  };
}
