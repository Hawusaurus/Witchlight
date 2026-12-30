import type { EnemyKind } from './data/enemies';
import type { Part } from './data/levels';
import type { TowerKind } from './data/towers';

/** Something that moves. The previous spot is where it was one step earlier. */
export interface Mover {
  readonly id: number;
  readonly x: number;
  readonly z: number;
  readonly previousX: number;
  readonly previousZ: number;
}

export interface Enemy extends Mover {
  readonly kind: EnemyKind;
  readonly health: number;
  readonly fullHealth: number;
  /** How far it has come along the path. */
  readonly distance: number;
  /** The direction it walks in. */
  readonly dirX: number;
  readonly dirZ: number;
  /** Seconds that it goes on burning. */
  readonly burning: number;
  /** Seconds that it goes on sleeping. */
  readonly sleeping: number;
}

export interface Tower {
  readonly id: number;
  readonly kind: TowerKind;
  /** What it is made of, in the order of its kind. */
  readonly parts: readonly Part[];
  /** The building squares it stands on. */
  readonly squares: readonly number[];
  /** The middle of its squares. */
  readonly x: number;
  readonly z: number;
}

/** On its way from a tower to an enemy. It lands even when the enemy is gone. */
export interface Shot extends Mover {
  readonly towerId: number;
  readonly kind: TowerKind;
  /** Which of the shots of its tower it is. */
  readonly turn: number;
  /** Where it is going to land. */
  readonly aimX: number;
  readonly aimZ: number;
}

/**
 * - `building`: the dark waits until the players start the next wave.
 * - `wave`: enemies are on their way.
 * - `won`: the night is over.
 * - `lost`: the Witchlight has gone out.
 */
export type Phase = 'building' | 'wave' | 'won' | 'lost';

export interface SimulationState {
  readonly tick: number;
  readonly phase: Phase;
  /** The running wave, or the next one while building. Starts at 1. */
  readonly wave: number;
  readonly waveCount: number;
  /** What is left of the Witchlight. */
  readonly light: number;
  readonly fullLight: number;
  /** Motes of light, which pay for towers, merging and upgrades. */
  readonly motes: number;
  readonly enemies: readonly Enemy[];
  readonly towers: readonly Tower[];
  readonly shots: readonly Shot[];
}

/** The only way for players to change the game. */
export type Command =
  | { readonly type: 'place-tower'; readonly tower: TowerKind; readonly square: number }
  /** Turns two towers into one that stands on the squares of both. Their parts keep their levels. */
  | { readonly type: 'merge-towers'; readonly towers: readonly [number, number] }
  /** Brings one part of a tower to its next level. `part` counts from 0. */
  | { readonly type: 'upgrade-part'; readonly tower: number; readonly part: number }
  | { readonly type: 'start-wave' }
  | { readonly type: 'restart' };

/** Why a tower cannot stand on a square. `kind`: players only get it by merging. */
export type PlacementProblem = 'kind' | 'taken' | 'motes' | 'over';

/** Why two towers cannot merge. `apart`: they do not share an edge. `kind`: there is no such tower. */
export type MergeProblem = 'apart' | 'kind' | 'motes' | 'over';

/** Why a part cannot be upgraded. `gone`: there is no such tower or part. `highest`: it has no next level. */
export type UpgradeProblem = 'gone' | 'highest' | 'motes' | 'over';

/** Things that happen in a single step, for effects and sound. */
export type GameEvent =
  | { readonly type: 'tower-placed'; readonly tower: Tower }
  | { readonly type: 'towers-merged'; readonly parts: readonly [Tower, Tower]; readonly tower: Tower }
  /** The part already has its new level. */
  | { readonly type: 'part-upgraded'; readonly tower: Tower; readonly part: Part }
  | { readonly type: 'tower-fired'; readonly tower: Tower; readonly shot: Shot }
  /** The enemies are the ones it hurt. */
  | { readonly type: 'shot-landed'; readonly shot: Shot; readonly enemies: readonly Enemy[] }
  /** Thorns shoot out of the ground under these enemies. */
  | { readonly type: 'tower-struck'; readonly tower: Tower; readonly enemies: readonly Enemy[] }
  /** Pollen puts these enemies to sleep. */
  | { readonly type: 'tower-bloomed'; readonly tower: Tower; readonly enemies: readonly Enemy[] }
  | { readonly type: 'enemy-fell'; readonly enemy: Enemy }
  | { readonly type: 'light-hurt'; readonly enemy: Enemy }
  | { readonly type: 'wave-started' }
  | { readonly type: 'wave-survived' }
  | { readonly type: 'won' }
  | { readonly type: 'lost' }
  | { readonly type: 'restarted' };
