import type { TowerKind } from './towers';

/** Something that grows on the ground between two bound towers. */
export interface WallData {
  /** How far from the middle of the wall enemies are caught. */
  readonly reach: number;
  /** Share of their speed that enemies keep inside. */
  readonly pace: number;
  /** Damage per second to everything that burns. */
  readonly burn: number;
  /** Seconds that enemies go on burning after they got out. */
  readonly afterburn: number;
}

export interface BindingData {
  /** The two towers it takes. */
  readonly towers: readonly [TowerKind, TowerKind];
  /** Price in motes of light. */
  readonly cost: number;
  /** How far apart the towers can stand. */
  readonly span: number;
  readonly wall: WallData;
}

const data = {
  /** A hedge of thorns, burning with witchfire. */
  brambles: {
    towers: ['thorn', 'lantern'],
    cost: 70,
    span: 8,
    wall: { reach: 0.8, pace: 0.55, burn: 11, afterburn: 2.5 },
  },
} as const satisfies Record<string, BindingData>;

export type BindingKind = keyof typeof data;
export const bindings: Readonly<Record<BindingKind, BindingData>> = data;

/** What two towers become when they are bound. The order does not matter. */
export function findBinding(a: TowerKind, b: TowerKind): BindingKind | undefined {
  const kinds = Object.keys(bindings) as BindingKind[];
  return kinds.find((kind) => {
    const [first, second] = bindings[kind].towers;
    return (first === a && second === b) || (first === b && second === a);
  });
}
