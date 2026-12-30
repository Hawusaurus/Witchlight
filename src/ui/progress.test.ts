import { afterEach, describe, expect, it, vi } from 'vitest';
import { gladeNights, type HeroChoice, HIGHEST_RANK } from '../sim';
import { createProgress, type Memory } from './progress';

const fox: HeroChoice = { race: 'fox', heroClass: 'witch' };
const bear: HeroChoice = { race: 'bear', heroClass: 'druid' };

function createMemory(text: string | null = null): Memory {
  let saved = text;
  return { getItem: () => saved, setItem: (_, value) => void (saved = value) };
}
const read = (heroes: unknown) => createProgress(createMemory(JSON.stringify({ version: 1, last: 'fox-witch', heroes })));

describe('createProgress', () => {
  afterEach(() => vi.restoreAllMocks());

  it('starts every hero at level 1 with the first night', () => {
    const progress = createProgress(createMemory());
    expect([progress.levelOf(bear), progress.nextNightOf(bear), progress.canLearn(bear)]).toEqual([1, 1, false]);
  });

  it('is still there when the game starts again', () => {
    const memory = createMemory();
    const before = createProgress(memory);
    before.play(bear);
    before.win(bear, 1);
    before.learn(bear, 'tools');
    before.win(bear, 2);
    const after = createProgress(memory);
    expect(after.last).toEqual(bear);
    expect(after.of(bear)).toEqual({ nightsWon: 2, skills: ['tools'] });
    expect([after.levelOf(bear), after.nextNightOf(bear), after.canLearn(bear)]).toEqual([2, 3, true]);
    expect(after.of(fox)).toEqual({ nightsWon: 0, skills: [] });
  });

  it('teaches one thing for every night, up to the highest rank', () => {
    const progress = createProgress();
    progress.learn(fox, 'spell');
    expect(progress.of(fox).skills).toEqual([]);
    gladeNights.forEach((_, index) => progress.win(fox, index + 1));
    for (let count = 0; count < gladeNights.length; count += 1) progress.learn(fox, 'spell');
    expect(progress.of(fox).skills).toHaveLength(HIGHEST_RANK);
    expect(progress.canLearn(fox)).toBe(true);
    expect(progress.nextNightOf(fox)).toBe(gladeNights.length);
  });

  it('takes only what makes sense from a changed file', () => {
    expect(read({ 'fox-witch': { nightsWon: 99, skills: ['spell', 'gold', 'spell', 7, 'spell', 'spell', 'tools'] } }).of(fox)).toEqual({
      nightsWon: gladeNights.length,
      skills: ['spell', 'spell', 'spell', 'tools'],
    });
    expect(read({ 'fox-witch': { nightsWon: 1, skills: ['spell', 'tools'] } }).of(fox).skills).toEqual(['spell']);
    for (const odd of [null, 5, 'x', [], { nightsWon: -3 }, { nightsWon: 1.5, skills: 'spell' }]) {
      expect(read({ 'fox-witch': odd }).of(fox)).toEqual({ nightsWon: 0, skills: [] });
    }
  });

  it('starts over when nothing can be read, and goes on when nothing can be saved', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const fail = (): never => {
      throw new Error('no storage');
    };
    const progress = createProgress({ getItem: () => '{broken', setItem: fail });
    progress.win(fox, 1);
    expect(progress.of(fox).nightsWon).toBe(1);
    expect(warn).toHaveBeenCalledTimes(2);
  });
});
