import { describe, expect, it } from 'vitest';
import { type HeroChoice, type Skill, skillNames } from './data/heroes';
import type { TowerKind } from './data/towers';
import { gladeNights } from './data/waves';
import { growTowers, heroes, kindsOf, mix, playNight, plotsFrom } from './test-player';

/** Computer players play whole nights, so these tests take a while. */
describe('later nights', () => {
  const later = gladeNights.slice(1).map((_, index) => ({ won: index + 1 }));
  const [threes, fours] = [kindsOf(3), kindsOf(4)];
  const seeds = [0, 1, 2, 3, 4, 5, 6, 7, 8];
  /** Between the first lanes of the path, where enemies come by twice. */
  const goodPlots: readonly number[] = [1, 3, 4, 2, 6, 5, 8, 7, 0, 9, 10, 14, 11, 12, 13, 15];
  /** Heroes who have learned different things in the nights they have won. */
  const heroWith = (won: number, seed: number): HeroChoice => {
    const skills = Array.from({ length: won }, (_, index): Skill => skillNames[(index + seed) % skillNames.length] ?? 'spell');
    return { race: 'fox', heroClass: 'witch', ...heroes[(seed * 4) % heroes.length], skills };
  };
  const countWon = (won: number, night: number, kinds: readonly TowerKind[], plots = goodPlots): number =>
    seeds.filter((seed) => {
      const options = { waves: gladeNights[night] ?? [], heroes: [heroWith(won, seed)] };
      return playNight(seed + 1, growTowers(plots, mix(kinds, seed), true, 1), options).phase === 'won';
    }).length;

  it.each(later)('can mostly be won by a good player with $won skills', ({ won }) => {
    expect(countWon(won, won, fours)).toBeGreaterThanOrEqual(6);
  });

  it.each(later)('need more than towers of three (after $won nights)', ({ won }) => {
    expect(countWon(won, won, threes)).toBeLessThanOrEqual(3);
  });

  it('end in one that needs good squares and everything the hero has learned', { timeout: 30_000 }, () => {
    const last = gladeNights.length - 1;
    const best = countWon(last, last, fours);
    expect(countWon(0, last, fours)).toBeLessThan(best);
    expect(countWon(last, last, fours, plotsFrom(0))).toBeLessThan(best);
  });

  it('end with stronger enemies than the night before', () => {
    const ends = gladeNights.map((waves) => waves.at(-1)?.strength ?? 0);
    expect(ends).toEqual(ends.toSorted((a, b) => a - b));
    expect(new Set(ends).size).toBe(ends.length);
  });
});
