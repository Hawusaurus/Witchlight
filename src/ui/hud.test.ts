import { beforeEach, describe, expect, it } from 'vitest';
import { createPicture } from '../render/picture';
import { createTowerPlaces, TILE } from '../render/places';
import { readSprites } from '../render/test-sprites';
import { createSimulation, findMerge, gladeMap, listSquares, type Night, type Simulation, towers } from '../sim';
import { createHud, type Hud } from './hud';
import { createLettering } from './lettering';
import { createProgress, type Progress } from './progress';

const sprites = readSprites();
const squares = listSquares(gladeMap);
const places = createTowerPlaces(gladeMap);

describe('createHud', () => {
  let simulation: Simulation;
  let hud: Hud;
  const step = (): void => {
    simulation.step();
    hud.update(1 / 30);
    hud.draw(createPicture(640, 360));
  };
  const clickAt = (x: number, y: number, keep = false): void => {
    hud.point({ x, y });
    hud.click(keep);
    step();
  };
  const clickSquare = (id: number, keep = false): void => {
    const { x = 0, z = 0 } = squares[id] ?? {};
    clickAt(x * TILE, z * TILE, keep);
  };

  beforeEach(() => {
    simulation = createSimulation(1, { motes: 1000, onEvent: (event) => hud?.handle(event) });
    hud = createHud(simulation, sprites, places);
    step();
    // From the title to the heroes, and from there into the night.
    hud.press(' ');
    hud.press(' ');
    step();
  });

  it('starts with the title and the heroes, and only then with the night', () => {
    expect(simulation.state.phase).toBe('building');
    hud.press(' ');
    step();
    expect(simulation.state.phase).toBe('wave');
  });

  describe('heroes', () => {
    const hero = () => simulation.state.heroes[0];
    const startAgain = (): void => {
      simulation = createSimulation(1, { motes: 1000, onEvent: (event) => hud?.handle(event) });
      hud = createHud(simulation, sprites, places);
      hud.press(' ');
      step();
    };

    it('are picked with keys', () => {
      startAgain();
      expect(simulation.state.heroes).toEqual([]);
      hud.press('3');
      hud.press('5');
      hud.press(' ');
      step();
      expect(hero()).toMatchObject({ race: 'otter', heroClass: 'hunter' });
      expect(hud.status).toContain('Otter Hunter');
    });

    it('are picked with the mouse', () => {
      startAgain();
      // The middle one in each row, and the button below them.
      clickAt(218, 110);
      clickAt(218, 180);
      expect(simulation.state.heroes).toEqual([]);
      clickAt(320, 295);
      expect(hero()).toMatchObject({ race: 'bear', heroClass: 'hunter' });
    });

    it('can be changed after a night', () => {
      const lost = { strength: 1000, bonus: 0, groups: [{ enemy: 'hound', count: 30, gap: 0.1, delay: 0 }] } as const;
      simulation = createSimulation(1, { waves: [lost], onEvent: (event) => hud?.handle(event) });
      hud = createHud(simulation, sprites, places);
      for (let count = 0; count < 3; count += 1) {
        hud.press(' ');
        step();
      }
      for (let count = 0; count < 3000 && simulation.state.phase === 'wave'; count += 1) simulation.step();
      expect(simulation.state.phase).toBe('lost');
      hud.press(' ');
      step();
      hud.press('2');
      hud.press(' ');
      step();
      expect(simulation.state).toMatchObject({ phase: 'building', heroes: [{ race: 'bear', heroClass: 'witch' }] });
    });

    it('cast with a key and a click on the path', () => {
      hud.press('q');
      clickAt(100, 70);
      expect(simulation.state.spells).toEqual([]);
      hud.press(' ');
      for (let count = 0; count < 200; count += 1) step();
      hud.press('Q');
      clickAt(100, 70);
      expect(simulation.state.spells).toMatchObject([{ heroClass: 'witch' }]);
      expect(hud.status).toBe('Hex cast');
      // It is not ready again, so the next click does nothing.
      hud.press('q');
      clickAt(150, 70);
      expect(simulation.state.spells).toHaveLength(1);
    });

    it('put their spell away again', () => {
      hud.press(' ');
      for (let count = 0; count < 200; count += 1) step();
      for (const putAway of [() => hud.press('q'), () => hud.press('Escape'), () => hud.cancel(), () => hud.press('1')]) {
        hud.press('q');
        putAway();
        clickAt(100, 70);
        expect(simulation.state.spells).toEqual([]);
        hud.cancel();
      }
    });
  });

  describe('nights', () => {
    const easy: Night = [{ strength: 0.01, bonus: 0, groups: [{ enemy: 'hound', count: 1, gap: 1, delay: 0 }] }];
    let progress: Progress;
    /** Goes from the title to the heroes. */
    const open = (nights?: readonly Night[]): void => {
      simulation = createSimulation(1, { ...(nights && { nights }), onEvent: (event) => hud?.handle(event) });
      hud = createHud(simulation, sprites, places, progress);
      hud.press(' ');
      step();
    };
    const press = (...keys: readonly string[]): void => {
      for (const key of keys) hud.press(key);
      step();
    };
    /** Puts a tower next to the path and waits until the night is over. */
    const playNight = (): void => {
      press('1');
      clickSquare(8);
      press(' ');
      for (let count = 0; count < 3000 && simulation.state.phase === 'wave'; count += 1) simulation.step();
    };

    beforeEach(() => {
      progress = createProgress();
    });

    it('lead from one to the next, and heroes learn something in between', () => {
      open([easy, easy]);
      press(' ');
      playNight();
      expect(simulation.state).toMatchObject({ phase: 'won', night: 1 });
      expect(progress.canLearn(progress.last)).toBe(true);
      press(' ');
      expect(hud.status).toBe('Fox Witch reaches level 2');
      press('4', ' ');
      expect(progress.of(progress.last)).toEqual({ nightsWon: 1, skills: ['pockets'] });
      press(' ');
      expect(simulation.state).toMatchObject({ phase: 'building', night: 2, heroes: [{ skills: ['pockets'] }] });
    });

    it('teach a hero with the mouse, too', () => {
      progress.win(progress.last, 1);
      open();
      // The second card, and the button below the cards.
      clickAt(240, 185);
      clickAt(320, 285);
      expect(progress.of(progress.last).skills).toEqual(['haste']);
    });

    it('do not teach the same night twice', () => {
      progress.win(progress.last, 1);
      progress.learn(progress.last, 'spell');
      open([easy, easy]);
      press('ArrowLeft', ' ');
      expect(simulation.state.night).toBe(1);
      playNight();
      press(' ');
      expect(progress.of(progress.last)).toEqual({ nightsWon: 1, skills: ['spell'] });
      expect(hud.status).toBe('Who guards the glade?');
    });

    it('are locked until the hero has won the one before', () => {
      open();
      press('ArrowRight', 'ArrowRight');
      // The last moon.
      clickAt(295, 240);
      press(' ');
      expect(simulation.state.night).toBe(1);
    });

    it('are tried again after a loss', () => {
      const lost: Night = [{ strength: 1000, bonus: 0, groups: [{ enemy: 'hound', count: 30, gap: 0.1, delay: 0 }] }];
      for (const night of [1, 2]) progress.win(progress.last, night);
      for (const skill of ['spell', 'spell'] as const) progress.learn(progress.last, skill);
      open([easy, lost, easy]);
      press('ArrowLeft', ' ');
      playNight();
      expect(simulation.state).toMatchObject({ phase: 'lost', night: 2 });
      press(' ');
      press(' ');
      expect(simulation.state).toMatchObject({ phase: 'building', night: 2 });
    });

    it('belong to one hero: another one starts with the first', () => {
      progress.win(progress.last, 1);
      progress.learn(progress.last, 'spell');
      open();
      press('2', ' ');
      expect(simulation.state).toMatchObject({ night: 1, heroes: [{ race: 'bear', skills: [] }] });
    });
  });

  it('places the tower that the player picked', () => {
    hud.press('1');
    expect(hud.isHolding).toBe(true);
    clickSquare(8);
    expect(simulation.state.towers).toMatchObject([{ kind: 'lantern', squares: [8] }]);
    expect(hud.isHolding).toBe(false);
  });

  it('keeps the tower in the hand if the player wants that', () => {
    hud.press('2');
    clickSquare(8, true);
    clickSquare(9, true);
    expect(simulation.state.towers).toHaveLength(2);
    hud.press('Escape');
    expect(hud.isHolding).toBe(false);
  });

  it('picks a tower from its card', () => {
    clickAt(300, 340);
    clickSquare(12);
    expect(simulation.state.towers).toMatchObject([{ kind: 'thorn' }]);
  });

  it('merges two neighbours with a click on the plus between them', () => {
    hud.press('1');
    clickSquare(8);
    hud.press('3');
    clickSquare(9);
    const [a, b] = [squares[8], squares[9]];
    clickAt((((a?.x ?? 0) + (b?.x ?? 0)) / 2) * TILE, (a?.z ?? 0) * TILE + 3);
    expect(simulation.state.towers).toMatchObject([{ kind: findMerge('lantern', 'crescent'), squares: [8, 9] }]);
    expect(hud.status).toContain('Eclipse');
  });

  it('makes a merged tower bigger, up to the whole plot', () => {
    const plus = (first: number, second: number, outward = 0): void => {
      const [a, b] = [squares[first], squares[second]];
      clickAt((((a?.x ?? 0) + (b?.x ?? 0)) / 2) * TILE + outward, (((a?.z ?? 0) + (b?.z ?? 0)) / 2) * TILE + 3);
    };
    for (const [key, square] of [['1', 8], ['1', 9], ['2', 10], ['3', 11]] as const) {
      hud.press(key);
      clickSquare(square);
    }
    plus(8, 9);
    plus(10, 11);
    expect(simulation.state.towers).toMatchObject([{ kind: 'midsummer-lamp' }, { kind: 'nightbloom' }]);
    // Both towers touch with two squares, but there is one plus in the middle.
    plus(8, 10, -11);
    expect(simulation.state.towers).toHaveLength(2);
    hud.press('Escape');
    plus(8, 11);
    expect(simulation.state.towers).toMatchObject([{ kind: 'blazing-garden', squares: [8, 9, 10, 11] }]);
    expect(hud.status).toContain('Blazing Twilight Garden');
  });

  describe('the window for upgrades', () => {
    const levels = () => simulation.state.towers.map(({ parts }) => parts.map(({ level }) => level));
    /** The spot in the middle of the tower on this square. */
    const middleOf = (id: number) => {
      const tower = simulation.state.towers.find(({ squares: own }) => own.includes(id));
      const { x, y } = tower ? places.footOf(tower) : { x: 0, y: 0 };
      return { x, y: y - 10, top: y - (tower ? sprites[tower.kind].height : 0) + 6 };
    };
    const buildEclipse = (): void => {
      hud.press('1');
      clickSquare(18);
      hud.press('3');
      clickSquare(19);
      const [a, b] = simulation.state.towers.map(({ id }) => id);
      simulation.send({ type: 'merge-towers', towers: [a ?? 0, b ?? 0] });
      step();
    };

    it('opens with a click on a tower and upgrades the part of the row', () => {
      buildEclipse();
      const { x, y, top } = middleOf(18);
      clickAt(x, y);
      expect(levels()).toEqual([[1, 1]]);
      // The rows are right above the tip of the window, the last one lowest.
      clickAt(x, top - 22);
      expect(levels()).toEqual([[1, 2]]);
      clickAt(x, top - 43);
      expect(levels()).toEqual([[2, 2]]);
      expect(hud.status).toBe('Eclipse: Sun is level 2');
    });

    it('closes with a click next to it, with Escape, and with a second click on the tower', () => {
      buildEclipse();
      const { x, y, top } = middleOf(18);
      const closers = [() => clickAt(620, 200), () => void hud.press('Escape'), () => clickAt(x, y), () => hud.cancel()];
      for (const close of closers) {
        clickAt(x, y);
        close();
        clickAt(x, top - 22);
        expect(levels()).toEqual([[1, 1]]);
        hud.press('Escape');
      }
    });

    it('takes the part with the lowest level with a key, also without the window', () => {
      buildEclipse();
      const { x, y } = middleOf(18);
      hud.point({ x, y });
      for (const expected of [[2, 1], [2, 2], [3, 2], [3, 3], [3, 3]]) {
        expect(hud.press('u')).toBe(true);
        step();
        expect(levels()).toEqual([expected]);
      }
      hud.point({ x: 620, y: 200 });
      expect(hud.press('u')).toBe(false);
    });
  });

  it('does not take a tower the players cannot pay for', () => {
    simulation = createSimulation(1, { motes: towers.thorn.cost });
    hud = createHud(simulation, sprites, places);
    hud.press(' ');
    hud.press(' ');
    hud.press('1');
    expect(hud.isHolding).toBe(false);
    hud.press('2');
    expect(hud.isHolding).toBe(true);
  });
});

describe('createLettering', () => {
  const { measure, wrap } = createLettering(sprites);

  it('breaks lines between words', () => {
    const lines = wrap('Its pollen sends enemies to sleep.', 80);
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.join(' ')).toBe('Its pollen sends enemies to sleep.');
    for (const line of lines) expect(measure(line)).toBeLessThanOrEqual(80);
  });

  it('knows that an i is narrower than an m', () => {
    expect(measure('i')).toBeLessThan(measure('m'));
    expect(measure('mm')).toBe(2 * measure('m'));
  });
});
