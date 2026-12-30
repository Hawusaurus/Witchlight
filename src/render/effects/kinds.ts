import { type Element, type TowerData, type TowerKind, towerKinds, towers } from '../../sim';
import { isMoonShot } from '../power';

type ShotData = NonNullable<TowerData['shots']>[number];

/** How many parts of an element a tower has. Its attacks with this element look bigger with every one. */
export const countOf = (kind: TowerKind, element: Element): number =>
  towers[kind].parts.filter((part) => part === element).length;

/** What the effects need to know about one of the shots of a tower. */
export interface ShotKind extends ShotData {
  readonly isMoon: boolean;
  readonly isBeam: boolean;
  /** Parts of its own element. */
  readonly parts: number;
  /** Compared to the same shot of the smallest tower that has it. */
  readonly size: number;
}

function describeShot(kind: TowerKind, turn: number, data: ShotData): ShotKind {
  const { parts } = towers[kind];
  const isMoon = isMoonShot(kind, turn);
  const own = countOf(kind, isMoon ? 'moon' : 'sun');
  // Several at once are a little smaller, so that they do not hide each other.
  const size = (1 + 0.12 * (parts.length - own)) * (data.count ? 0.9 : 1);
  return { ...data, isMoon, isBeam: data.speed === Infinity, parts: own, size };
}

/** Works something out for every kind of tower. */
export const forEveryKind = <T>(make: (kind: TowerKind) => T): Readonly<Record<TowerKind, T>> =>
  Object.fromEntries(towerKinds.map((kind) => [kind, make(kind)])) as Record<TowerKind, T>;

/** All shots of every tower, in turns. */
export const shotKinds = forEveryKind((kind) =>
  (towers[kind].shots ?? []).map((shot, turn) => describeShot(kind, turn, shot)),
);
