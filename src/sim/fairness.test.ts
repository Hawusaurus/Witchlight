import { describe, expect, it } from 'vitest';
import { classNames, type HeroChoice, raceNames } from './data/heroes';
import { HIGHEST_LEVEL } from './data/levels';
import type { TowerKind } from './data/towers';
import { playNight, rankPairs, rankSquares, type Wish } from './test-player';

/** Computer players play whole nights, so these tests take a while. */
describe('fairness of the night', () => {
  const singles: readonly TowerKind[] = ['lantern', 'thorn', 'crescent'];
  type Choice = (index: number) => readonly [TowerKind, TowerKind];
  /** Brings this many parts of the tower on a square to the highest level. */
  const upgrades = (upgrade: number, parts: number): readonly Wish[] =>
    Array.from({ length: (HIGHEST_LEVEL - 1) * parts }, (_, index) => ({ upgrade, part: index % parts }));
  /** Builds single towers only, on the squares with the best view. */
  const only = (kind: TowerKind, isUpgraded: boolean): readonly Wish[] => {
    const spots = rankSquares(kind);
    const [first, rest] = isUpgraded ? [spots.slice(0, 8), spots.slice(8)] : [spots, []];
    const build = (on: number): Wish => ({ build: kind, on });
    return [...first.map(build), ...[...first, ...rest].flatMap((on) => (isUpgraded ? [build(on), ...upgrades(on, 1)] : []))];
  };
  /** Merges every pair, leaving out this share of the best spots. After four towers, it upgrades each one. */
  const pairs = (from: number, choose: Choice, isUpgraded: boolean): readonly Wish[] => {
    const spots = rankPairs(4);
    const own = spots.slice(Math.floor(spots.length * from)).map((merge, index): readonly Wish[] => {
      const [a, b] = choose(index);
      return [{ build: a, on: merge[0] }, { build: b, on: merge[1] }, { merge }];
    });
    if (!isUpgraded) return own.flat();
    const better = spots.slice(Math.floor(spots.length * from)).map(([on]) => upgrades(on, 2));
    return [...own.slice(0, 4), ...better.slice(0, 4), ...own.slice(4).flatMap((wishes, index) => [wishes, better[index + 4] ?? []])].flat();
  };
  const everyMerge = singles.flatMap((a, index) => singles.slice(index).map((b) => [a, b] as const));
  /** All nine of them. */
  const heroes: readonly HeroChoice[] = raceNames.flatMap((race) => classNames.map((heroClass) => ({ race, heroClass })));
  const heroAt = (index: number): readonly HeroChoice[] => heroes.slice(index % heroes.length).slice(0, 1);
  const variety = (index: number): (typeof everyMerge)[number] => everyMerge[index % everyMerge.length] ?? ['lantern', 'thorn'];

  it('always goes the same way for the same seed and commands', () => {
    const night = () => JSON.stringify(playNight(7, pairs(0.3, variety, true), { heroes: heroAt(0) }));
    expect(night()).toBe(night());
  });

  it.each(singles.flatMap((kind) => [[kind, false] as const, [kind, true] as const]))(
    'is lost with nothing but single towers (%s, upgraded: %s)',
    (kind, isUpgraded) => {
      for (const heroClass of classNames) {
        const { phase, wave } = playNight(1, only(kind, isUpgraded), { heroes: [{ race: 'bear', heroClass }] });
        expect(phase).toBe('lost');
        expect(wave).toBeGreaterThanOrEqual(5);
      }
    },
  );

  it.each(everyMerge)('can be won with one kind of merge that is upgraded (%s and %s)', (a, b) => {
    expect(playNight(2, pairs(0, () => [a, b], true), { heroes: heroAt(0) }).phase).toBe('won');
  });

  it.each(heroes)('can be won by a $race $heroClass with all merges and no upgrades, without the best spots', (hero) => {
    expect(playNight(3, pairs(0.35, variety, false), { heroes: [hero] }).phase).toBe('won');
  });

  it('is harder without a hero', () => {
    const lightLeft = (options: { heroes?: readonly HeroChoice[] }): number =>
      [1, 2, 3].reduce((sum, seed) => sum + playNight(seed, pairs(0.35, variety, false), options).light, 0);
    // A Witch, because neither her fox nor her hex adds light.
    expect(lightLeft({ heroes: heroAt(0) })).toBeGreaterThan(lightLeft({}) + 10);
  });

  // Each night has the towers in another order.
  const orders = everyMerge.map((_, order) => order);
  const onWorstSpots = (order: number, isUpgraded: boolean) =>
    playNight(1, pairs(0.6, (index) => variety(index + order), isUpgraded), { heroes: heroAt(order) }).phase;

  it.each(orders)('can be won with upgrades on the worst spots (order %i)', (order) => {
    expect(onWorstSpots(order, true)).toBe('won');
  });

  it('is often lost on the worst spots without upgrades', () => {
    expect(orders.filter((order) => onWorstSpots(order, false) === 'lost').length).toBeGreaterThanOrEqual(2);
  });
});
