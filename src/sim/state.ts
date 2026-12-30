import type { EnemyKind } from './data/enemies';
import type { HeroChoice, HeroClass } from './data/heroes';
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
  /** Seconds that it goes on playing with a decoy. */
  readonly playing: number;
  /** Seconds that vines go on holding it. */
  readonly held: number;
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

/** The character of a player. It stands in the glade and casts its spell where the player clicks. */
export interface Hero extends HeroChoice {
  /** Seconds until its spell is ready again. */
  readonly wait: number;
}

/** A spell at work. */
export interface Spell {
  readonly id: number;
  /** Which of the heroes has cast it. */
  readonly hero: number;
  readonly heroClass: HeroClass;
  /** The middle of its circle, or the place of its enemy. */
  readonly x: number;
  readonly z: number;
  /** Seconds until it is over. */
  readonly left: number;
  /** The enemy it is on, for spells without a circle. */
  readonly targetId?: number;
}

/** A toy that enemies stop for. */
export interface Decoy {
  readonly id: number;
  readonly x: number;
  readonly z: number;
  /** Seconds until it is gone. */
  readonly left: number;
}

/** Where a spell is going to land. */
export interface SpellAim {
  readonly x: number;
  readonly z: number;
  readonly targetId?: number;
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
  /** Which of the nights it is. Starts at 1, and every night is harder than the one before. */
  readonly night: number;
  readonly nightCount: number;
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
  readonly heroes: readonly Hero[];
  readonly spells: readonly Spell[];
  readonly decoys: readonly Decoy[];
}

/** The only way for players to change the game. */
export type Command =
  /** One hero for every player. Only before the first tower of the night. */
  | { readonly type: 'choose-heroes'; readonly heroes: readonly HeroChoice[] }
  /** Goes to another night, counted from 1. Only before the first tower of the night. */
  | { readonly type: 'choose-night'; readonly night: number }
  /** Casts the spell of a hero, counted from 0, close to a spot on the ground. */
  | { readonly type: 'cast-spell'; readonly hero: number; readonly x: number; readonly z: number }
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

/** Why a hero cannot cast. `calm`: no wave is running. `wait`: its last spell was too recent. `nobody`: no enemy is there. */
export type SpellProblem = 'gone' | 'calm' | 'wait' | 'nobody' | 'over';

/** Things that happen in a single step, for effects and sound. */
export type GameEvent =
  | { readonly type: 'tower-placed'; readonly tower: Tower }
  | { readonly type: 'towers-merged'; readonly parts: readonly [Tower, Tower]; readonly tower: Tower }
  /** The part already has its new level. */
  | { readonly type: 'part-upgraded'; readonly tower: Tower; readonly part: Part }
  | { readonly type: 'tower-fired'; readonly tower: Tower; readonly shot: Shot }
  /** The enemies are the ones it hurt. */
  | { readonly type: 'shot-landed'; readonly shot: Shot; readonly enemies: readonly Enemy[] }
  /** A shot goes on to the next enemy, from the one it has just hit. */
  | { readonly type: 'shot-jumped'; readonly tower: Tower; readonly shot: Shot; readonly from: Enemy }
  /** Thorns shoot out of the ground under these enemies. `grips`: they take hold of them. */
  | { readonly type: 'tower-struck'; readonly tower: Tower; readonly enemies: readonly Enemy[]; readonly grips: boolean }
  /** Pollen puts these enemies to sleep. */
  | { readonly type: 'tower-bloomed'; readonly tower: Tower; readonly enemies: readonly Enemy[] }
  /** The enemies are the ones it caught at once. */
  | { readonly type: 'spell-cast'; readonly spell: Spell; readonly hero: Hero; readonly enemies: readonly Enemy[] }
  /** Its enemy has fallen, and it is on this one now. */
  | { readonly type: 'spell-jumped'; readonly spell: Spell; readonly enemy: Enemy }
  | { readonly type: 'decoy-placed'; readonly decoy: Decoy }
  | { readonly type: 'decoy-gone'; readonly decoy: Decoy }
  | { readonly type: 'heroes-chosen' }
  | { readonly type: 'night-chosen' }
  | { readonly type: 'enemy-fell'; readonly enemy: Enemy }
  | { readonly type: 'light-hurt'; readonly enemy: Enemy }
  | { readonly type: 'wave-started' }
  | { readonly type: 'wave-survived' }
  | { readonly type: 'won' }
  | { readonly type: 'lost' }
  | { readonly type: 'restarted' };
