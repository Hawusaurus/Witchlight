import type { BindingProblem, Command, GroundPoint, PlacementProblem, Tower, TowerKind } from '../sim';

/** What a player holds: a tower to place, or a thread of light to bind two towers with. */
export type Tool =
  | { readonly type: 'tower'; readonly kind: TowerKind }
  /** `from` is the tower the thread is tied to. Without it, the player still has to pick the first tower. */
  | { readonly type: 'thread'; readonly from?: Tower };

/** A thread of light on its way from the first tower to the second one. */
export interface Thread {
  readonly from: Tower;
  /** The ground under the mouse. Missing while the mouse is outside of the window. */
  readonly to: GroundPoint | undefined;
  /** The other tower under the mouse. */
  readonly second: Tower | undefined;
  /** Whether letting go here binds the two towers. */
  readonly holds: boolean;
  /** Towers that the thread could be tied to. */
  readonly partners: readonly Tower[];
}

/** What the hand needs from the rest of the game. */
export interface HandHost {
  /** The spot on the ground under a point of the window. */
  pick(clientX: number, clientY: number): GroundPoint | undefined;
  /** The tower under a point of the window. */
  pickTower(clientX: number, clientY: number): Tower | undefined;
  towers(): readonly Tower[];
  findPlacementProblem(kind: TowerKind, x: number, z: number): PlacementProblem | undefined;
  findBindingProblem(from: number, to: number): BindingProblem | undefined;
  /** Shows where the tower would stand, or hides it again. */
  previewTower(ghost: (GroundPoint & { readonly kind: TowerKind; readonly allowed: boolean }) | undefined): void;
  /** Shows the thread, or hides it again. */
  previewThread(thread: Thread | undefined): void;
  send(command: Command): void;
}

export interface Hand {
  readonly tool: Tool | undefined;
  /** Why the tool does not work under the mouse. Its meaning depends on the tool. */
  readonly problem: PlacementProblem | BindingProblem | undefined;
  hold(tool: Tool | undefined): void;
  /** Call once per frame. */
  update(): void;
}

/** Pixels the mouse moves before pressing it down counts as pulling. */
const PULL = 12;

/**
 * Lets a player build with the mouse. A click places the tower in hand. A click
 * on a standing tower ties a thread of light to it, and a click on a second one
 * binds the two. Pulling from tower to tower works too. Shift keeps the tool in
 * hand for the next time.
 */
export function createHand(surface: HTMLElement, host: HandHost): Hand {
  let tool: Tool | undefined;
  let problem: Hand['problem'];
  let mouse: { x: number; y: number } | undefined;
  /** Where the mouse went down on the first tower. */
  let pressed: { x: number; y: number } | undefined;

  const hold = (next: Tool | undefined): void => {
    tool = next;
    problem = undefined;
    pressed = undefined;
  };
  const follow = ({ clientX, clientY }: PointerEvent): void => {
    mouse = { x: clientX, y: clientY };
  };
  const isBound = ({ id }: Tower): boolean => host.findBindingProblem(id, id) === 'bound';

  const tie = (from: Tower, to: Tower, again: boolean): void => {
    if (host.findBindingProblem(from.id, to.id)) return;
    host.send({ type: 'bind-towers', from: from.id, to: to.id });
    hold(again ? { type: 'thread' } : undefined);
  };

  surface.addEventListener('pointermove', follow);
  surface.addEventListener('pointerleave', () => (mouse = undefined));
  surface.addEventListener('contextmenu', (event) => {
    event.preventDefault();
    hold(undefined);
  });
  surface.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    follow(event);
    const { clientX: x, clientY: y, shiftKey } = event;
    if (tool?.type === 'tower') {
      const spot = host.pick(x, y);
      if (!spot || host.findPlacementProblem(tool.kind, spot.x, spot.z)) return;
      host.send({ type: 'place-tower', tower: tool.kind, x: spot.x, z: spot.z });
      if (!shiftKey) hold(undefined);
      return;
    }
    const tower = host.pickTower(x, y);
    if (tool?.from) {
      if (!tower) hold(undefined);
      else if (tower.id !== tool.from.id) tie(tool.from, tower, shiftKey);
      return;
    }
    if (!tower || isBound(tower)) return;
    hold({ type: 'thread', from: tower });
    pressed = { x, y };
  });
  surface.addEventListener('pointerup', (event) => {
    const start = pressed;
    pressed = undefined;
    const { clientX: x, clientY: y } = event;
    if (!start || tool?.type !== 'thread' || !tool.from || Math.hypot(x - start.x, y - start.y) < PULL) return;
    const tower = host.pickTower(x, y);
    if (!tower) hold(undefined);
    else if (tower.id !== tool.from.id) tie(tool.from, tower, event.shiftKey);
  });

  const showTower = (kind: TowerKind): void => {
    const spot = mouse && host.pick(mouse.x, mouse.y);
    problem = spot && host.findPlacementProblem(kind, spot.x, spot.z);
    host.previewTower(spot && { ...spot, kind, allowed: !problem });
  };
  const showThread = (from: Tower | undefined, under: Tower | undefined): void => {
    if (!from) {
      problem = under && isBound(under) ? 'bound' : undefined;
      host.previewThread(undefined);
      return;
    }
    const second = under?.id === from.id ? undefined : under;
    problem = second && host.findBindingProblem(from.id, second.id);
    host.previewThread({
      from,
      to: mouse && host.pick(mouse.x, mouse.y),
      second,
      holds: second !== undefined && !problem,
      partners: host.towers().filter(({ id }) => !host.findBindingProblem(from.id, id)),
    });
  };

  return {
    get tool() {
      return tool;
    },
    get problem() {
      return problem;
    },
    hold,
    update() {
      if (tool?.type === 'tower') {
        surface.style.cursor = '';
        host.previewThread(undefined);
        showTower(tool.kind);
        return;
      }
      host.previewTower(undefined);
      const under = mouse && host.pickTower(mouse.x, mouse.y);
      surface.style.cursor = under && !isBound(under) ? 'pointer' : '';
      if (tool) return showThread(tool.from, under);
      problem = undefined;
      host.previewThread(undefined);
    },
  };
}
