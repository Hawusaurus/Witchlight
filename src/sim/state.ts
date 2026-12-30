import type { BindingKind } from './data/bindings';
import type { EnemyKind } from './data/enemies';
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
}

export interface Tower {
  readonly id: number;
  readonly kind: TowerKind;
  readonly x: number;
  readonly z: number;
}

/** Two towers that work together. The one that comes first in the recipe comes first here. */
export interface Binding {
  readonly id: number;
  readonly kind: BindingKind;
  readonly towers: readonly [Tower, Tower];
}

/** A burning light on its way to an enemy. */
export interface Shot extends Mover {
  readonly towerId: number;
  readonly targetId: number;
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
  /** Motes of light, which pay for towers and bindings. */
  readonly motes: number;
  readonly enemies: readonly Enemy[];
  readonly towers: readonly Tower[];
  readonly bindings: readonly Binding[];
  readonly shots: readonly Shot[];
}

/** The only way for players to change the game. */
export type Command =
  | { readonly type: 'place-tower'; readonly tower: TowerKind; readonly x: number; readonly z: number }
  /** Pulls a thread of light from one tower to another. */
  | { readonly type: 'bind-towers'; readonly from: number; readonly to: number }
  | { readonly type: 'start-wave' }
  | { readonly type: 'restart' };

/** Why a tower cannot stand somewhere. */
export type PlacementProblem = 'path' | 'forest' | 'altar' | 'tower' | 'motes' | 'over';

/**
 * Why two towers cannot be bound.
 *
 * - `kind`: these two do not go together.
 * - `bound`: one of them is bound already.
 * - `path`: nothing would grow across the path.
 */
export type BindingProblem = 'kind' | 'bound' | 'far' | 'path' | 'altar' | 'tower' | 'motes' | 'over';

/** Things that happen in a single step, for effects and sound. */
export type GameEvent =
  | { readonly type: 'tower-placed'; readonly tower: Tower }
  | { readonly type: 'tower-fired'; readonly tower: Tower; readonly shot: Shot }
  | { readonly type: 'enemy-hit'; readonly enemy: Enemy; readonly shot: Shot }
  /** Thorns shoot out of the ground under these enemies. */
  | { readonly type: 'tower-struck'; readonly tower: Tower; readonly enemies: readonly Enemy[] }
  | { readonly type: 'towers-bound'; readonly binding: Binding }
  | { readonly type: 'enemy-fell'; readonly enemy: Enemy }
  | { readonly type: 'light-hurt'; readonly enemy: Enemy }
  | { readonly type: 'wave-started' }
  | { readonly type: 'wave-survived' }
  | { readonly type: 'won' }
  | { readonly type: 'lost' }
  | { readonly type: 'restarted' };
