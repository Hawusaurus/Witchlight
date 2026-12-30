import type { Command, GroundPoint, PlacementProblem, TowerKind } from '../sim';

/** What placing towers needs from the rest of the game. */
export interface PlacementHost {
  /** The spot on the ground under a point of the window. */
  pick(clientX: number, clientY: number): GroundPoint | undefined;
  findProblem(kind: TowerKind, x: number, z: number): PlacementProblem | undefined;
  /** Shows where the tower would stand, or hides it again. */
  preview(ghost: (GroundPoint & { readonly kind: TowerKind; readonly allowed: boolean }) | undefined): void;
  send(command: Command): void;
}

export interface Placement {
  readonly selected: TowerKind | undefined;
  /** Why the tower cannot stand under the mouse. */
  readonly problem: PlacementProblem | undefined;
  select(kind: TowerKind | undefined): void;
  /** Call once per frame. */
  update(): void;
}

/** Lets a player place towers with the mouse. Shift keeps the tower in hand for the next one. */
export function createPlacement(surface: HTMLElement, host: PlacementHost): Placement {
  let selected: TowerKind | undefined;
  let problem: PlacementProblem | undefined;
  let mouse: { x: number; y: number } | undefined;

  const select = (kind: TowerKind | undefined): void => {
    selected = kind;
    problem = undefined;
  };
  const follow = ({ clientX, clientY }: PointerEvent): void => {
    mouse = { x: clientX, y: clientY };
  };

  surface.addEventListener('pointermove', follow);
  surface.addEventListener('pointerleave', () => (mouse = undefined));
  surface.addEventListener('contextmenu', (event) => {
    event.preventDefault();
    select(undefined);
  });
  surface.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || !selected) return;
    follow(event);
    const spot = host.pick(event.clientX, event.clientY);
    if (!spot || host.findProblem(selected, spot.x, spot.z)) return;
    host.send({ type: 'place-tower', tower: selected, x: spot.x, z: spot.z });
    if (!event.shiftKey) select(undefined);
  });

  return {
    get selected() {
      return selected;
    },
    get problem() {
      return problem;
    },
    select,
    update() {
      const spot = selected && mouse ? host.pick(mouse.x, mouse.y) : undefined;
      if (!selected || !spot) {
        problem = undefined;
        host.preview(undefined);
        return;
      }
      problem = host.findProblem(selected, spot.x, spot.z);
      host.preview({ ...spot, kind: selected, allowed: !problem });
    },
  };
}
