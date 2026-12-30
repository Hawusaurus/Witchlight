import type { Enemy, SimulationState, TowerKind } from '../../sim';
import type { Picture } from '../picture';
import { ENEMY_FEET, type Thing } from '../places';
import type { Sprite } from '../sprites';
import { flowers } from './art';
import { countOf } from './kinds';
import type { Stage } from './stage';
import { COIL_FRAMES, coatOf, coilOf, type VineTones } from './vines';

const GROW = 0.14;
const SINK = 0.2;
/** So many enemies are seen in vines at most. */
const MOST = 26;

/** A vine that winds around the feet of an enemy, one half behind it and one in front. */
export interface Grip {
  readonly things: readonly Thing[];
  x: number;
  y: number;
  /** From 0 to 1: how far it has come up around the enemy. */
  grown: number;
  age: number;
}

/** `hasFlower`: a flower opens on it after a while. */
export function createGrip(color: VineTones, hasFlower = true): Grip {
  const { front, back } = coilOf(color);
  const drawCoil = (picture: Picture, sprite: Sprite): void => {
    if (grip.grown > 0) picture.stamp(sprite, Math.min(COIL_FRAMES - 1, grip.grown * COIL_FRAMES), grip.x, grip.y);
  };
  const grip: Grip = {
    things: [
      {
        get y() {
          return grip.y - 0.5;
        },
        draw: (picture) => drawCoil(picture, back),
      },
      {
        get y() {
          return grip.y + 0.5;
        },
        draw(picture) {
          drawCoil(picture, front);
          const open = (grip.age - 0.6) * 9;
          if (hasFlower && open > 0 && grip.grown >= 1) picture.stamp(flowers[1], Math.min(2, open), grip.x + 7, grip.y - 3);
        },
      },
    ],
    x: 0,
    y: 0,
    grown: 0,
    age: 0,
  };
  return grip;
}

/** Moves a grip to its enemy, and lets it come up or sink back. */
export function moveGrip(stage: Stage, grip: Grip, enemy: Enemy | undefined, seconds: number): void {
  grip.grown = enemy ? Math.min(1, grip.grown + seconds / GROW) : grip.grown - seconds / SINK;
  if (!enemy) return;
  const { x, y } = stage.whereIs(enemy);
  Object.assign(grip, { x, y: y + ENEMY_FEET, age: grip.age + seconds });
}

export interface Grips {
  /** The vines of this tower take hold of these enemies. */
  hold(kind: TowerKind, enemies: readonly Enemy[]): void;
  update(seconds: number, state: SimulationState): void;
  things(): readonly Thing[];
  clear(): void;
}

/** Shows which enemies are held by the vines of towers. */
export function createGrips(stage: Stage): Grips {
  const grips = new Map<number, Grip>();
  let things: readonly Thing[] = [];

  return {
    hold(kind, enemies) {
      for (const { id } of enemies) {
        if (grips.size >= MOST) return;
        if (!grips.has(id)) grips.set(id, createGrip(coatOf(kind), countOf(kind, 'nature') > 3));
      }
    },
    update(seconds, { phase, enemies }) {
      if (grips.size === 0) return;
      const held = new Map(enemies.filter((enemy) => phase === 'wave' && enemy.held > 0).map((enemy) => [enemy.id, enemy]));
      for (const [id, grip] of grips) {
        const wasWhole = grip.grown >= 1;
        moveGrip(stage, grip, held.get(id), seconds);
        // It lets go with a few crumbs.
        if (wasWhole && grip.grown < 1) {
          stage.spray({ x: grip.x, y: grip.y, height: 4 }, {
            kind: 'crumb',
            count: 3,
            speed: [20, 50],
            rise: [30, 70],
            life: [0.3, 0.5],
            spread: 8,
          });
        }
        if (grip.grown <= 0) grips.delete(id);
      }
      things = [...grips.values()].flatMap((grip) => grip.things);
    },
    things: () => (grips.size > 0 ? things : []),
    clear: () => grips.clear(),
  };
}
