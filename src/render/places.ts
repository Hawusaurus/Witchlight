import { type GameMap, type GroundPoint, listSquares, type Mover, type Tower } from '../sim';
import type { Picture } from './picture';

/** Pixels in a tile. */
export const TILE = 16;

/** A pixel of the map. The top left corner of the map is 0, 0. */
export interface Spot {
  readonly x: number;
  readonly y: number;
}

/** Something that stands in the scene. Things further down are drawn over the ones behind them. */
export interface Thing {
  /** The pixel row where it stands on the ground. */
  readonly y: number;
  draw(picture: Picture): void;
}

export const spotOf = ({ x, z }: GroundPoint): Spot => ({ x: x * TILE, y: z * TILE });

/** Where something that moves is between two steps of the simulation. */
export function spotBetween({ x, z, previousX, previousZ }: Mover, alpha: number): Spot {
  return spotOf({ x: previousX + (x - previousX) * alpha, z: previousZ + (z - previousZ) * alpha });
}

/** Enemies stand a little below the middle of the path, because their bodies reach up from there. */
export const ENEMY_FEET = 6;
/** The middle of an enemy, where attacks hit it. */
export const ENEMY_CHEST = -6;

/** Where the heroes of the players stand and watch over the Witchlight. */
export const heroSpots: readonly Spot[] = [
  { x: 25.2 * TILE, y: 17.1 * TILE },
  { x: 28.2 * TILE, y: 17.3 * TILE },
];

export interface TowerPlaces {
  /** Where the foot of a tower goes that stands on these squares. */
  footOn(squares: readonly number[]): Spot;
  footOf(tower: Tower): Spot;
}

export function createTowerPlaces(map: GameMap): TowerPlaces {
  const all = listSquares(map);
  const footOn = (ids: readonly number[]): Spot => {
    const own = all.filter(({ id }) => ids.includes(id));
    const x = own.reduce((sum, square) => sum + square.x, 0) / own.length;
    const bottom = Math.max(...own.map(({ z }) => z));
    // Merged towers are larger than their squares. They lean away from what else stands in the plot.
    const lean = ((): Spot => {
      const [first] = own;
      if (own.length === 1) return { x: 0, y: 4 };
      if (own.length === 4) return { x: 0, y: 7 };
      if (own.length === 3) {
        // One corner is free. The other column and the other row have two squares each.
        const isLeft = own.filter(({ column }) => column === 0).length === 2;
        const isLow = own.filter(({ row }) => row === 1).length === 2;
        return { x: isLeft ? -4 : 4, y: isLow ? 8 : 2 };
      }
      if (own.every(({ column }) => column === first?.column)) return { x: first?.column === 0 ? -4 : 4, y: 8 };
      return { x: 0, y: first?.row === 0 ? -4 : 8 };
    })();
    return { x: Math.round(x * TILE + lean.x), y: Math.round(bottom * TILE + lean.y) };
  };
  return { footOn, footOf: ({ squares }) => footOn(squares) };
}
