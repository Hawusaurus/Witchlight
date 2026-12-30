import { beforeEach, describe, expect, it } from 'vitest';
import type { Command, Tower } from '../sim';
import { createHand, type Hand, type HandHost, type Thread } from './hand';

const lantern: Tower = { id: 1, kind: 'lantern', x: 0, z: 0 };
const thorn: Tower = { id: 2, kind: 'thorn', x: 100, z: 0 };
const bound: Tower = { id: 3, kind: 'thorn', x: 200, z: 0 };
const towers = [lantern, thorn, bound];

describe('the hand', () => {
  let sent: Command[];
  let thread: Thread | undefined;
  let hand: Hand;
  let mouse: (type: string, x: number, options?: { button?: number; shiftKey?: boolean }) => void;

  beforeEach(() => {
    sent = [];
    const surface = Object.assign(new EventTarget(), { style: { cursor: '' } });
    // The window and the ground use the same numbers here, and towers are 20 wide.
    const host: HandHost = {
      pick: (x, z) => ({ x, z }),
      pickTower: (x) => towers.find((tower) => Math.abs(tower.x - x) <= 10),
      towers: () => towers,
      findPlacementProblem: (_, x) => (x < 0 ? 'path' : undefined),
      findBindingProblem: (from, to) => (from === 3 || to === 3 ? 'bound' : from === to ? 'kind' : undefined),
      previewTower: () => undefined,
      previewThread: (next) => (thread = next),
      send: (command) => sent.push(command),
    };
    hand = createHand(surface as unknown as HTMLElement, host);
    mouse = (type, x, options = {}) => {
      surface.dispatchEvent(Object.assign(new Event(type), { clientX: x, clientY: 0, button: 0, shiftKey: false }, options));
      hand.update();
    };
  });
  const click = (x: number, options?: { button?: number; shiftKey?: boolean }): void => {
    mouse('pointermove', x);
    mouse('pointerdown', x, options);
    mouse('pointerup', x, options);
  };

  it('places the tower it holds and is empty again', () => {
    hand.hold({ type: 'tower', kind: 'thorn' });
    click(50);
    expect(sent).toEqual([{ type: 'place-tower', tower: 'thorn', x: 50, z: 0 }]);
    expect(hand.tool).toBeUndefined();
  });

  it('keeps the tower with Shift, and when it cannot stand there', () => {
    hand.hold({ type: 'tower', kind: 'lantern' });
    click(-50);
    expect(hand.problem).toBe('path');
    click(50, { shiftKey: true });
    expect(sent).toHaveLength(1);
    expect(hand.tool).toEqual({ type: 'tower', kind: 'lantern' });
  });

  it('binds two towers with two clicks', () => {
    click(0);
    expect(thread).toMatchObject({ from: lantern, holds: false, partners: [thorn] });
    mouse('pointermove', 100);
    expect(thread).toMatchObject({ second: thorn, holds: true });
    click(100);
    expect(sent).toEqual([{ type: 'bind-towers', from: 1, to: 2 }]);
    expect(hand.tool).toBeUndefined();
    expect(thread).toBeUndefined();
  });

  it('binds two towers by pulling from one to the other', () => {
    mouse('pointerdown', 100);
    mouse('pointermove', 0);
    mouse('pointerup', 0);
    expect(sent).toEqual([{ type: 'bind-towers', from: 2, to: 1 }]);
  });

  it('does not tie a thread to a bound tower', () => {
    click(200);
    expect(hand.tool).toBeUndefined();
    hand.hold({ type: 'thread' });
    mouse('pointermove', 200);
    expect(hand.problem).toBe('bound');
  });

  it('lets go of the thread with a right-click or a click on the ground', () => {
    for (const [x, type] of [[50, 'pointerdown'], [100, 'contextmenu']] as const) {
      click(0);
      expect(hand.tool).toMatchObject({ type: 'thread', from: lantern });
      mouse(type, x);
      expect(hand.tool).toBeUndefined();
    }
    expect(sent).toHaveLength(0);
  });
});
