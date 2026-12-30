import { describe, expect, it } from 'vitest';
import { classNames, type HeroChoice, raceNames } from './data/heroes';
import { HIGHEST_LEVEL } from './data/levels';
import { type TowerKind, towerKinds, towers } from './data/towers';
import { growTowers, playNight, rankPairs, rankPlots, rankSquares, type Wish } from './test-player';

/** Computer players play whole nights, so these tests take a while. */
describe('fairness of the night', () => {
  const kindsOf = (parts: number): readonly TowerKind[] => towerKinds.filter((kind) => towers[kind].parts.length === parts);
  const [singles, pairs, threes, fours] = [kindsOf(1), kindsOf(2), kindsOf(3), kindsOf(4)];
  /** Players take turns through these towers, in another order every night. */
  const mix = (kinds: readonly TowerKind[], night: number) => (index: number): TowerKind =>
    kinds[(index * 3 + night * 2) % kinds.length] ?? 'lantern';
  const singleFor = (kind: TowerKind, part: number): TowerKind =>
    singles.find((single) => towers[single].parts[0] === towers[kind].parts[part]) ?? 'lantern';

  /** Brings every part of the tower on a square to the highest level. */
  const upgrade = (on: number, parts: number): readonly Wish[] =>
    Array.from({ length: (HIGHEST_LEVEL - 1) * parts }, (_, index) => ({ upgrade: on, part: index % parts }));
  /** Builds single towers only, on the squares with the best view, and upgrades them. */
  const onlySingles = (kind: TowerKind): readonly Wish[] => {
    const spots = rankSquares(kind);
    const build = (on: number): Wish => ({ build: kind, on });
    return [
      ...spots.slice(0, 8).map(build),
      ...spots.slice(0, 8).flatMap((on) => upgrade(on, 1)),
      ...spots.slice(8).flatMap((on) => [build(on), ...upgrade(on, 1)]),
    ];
  };
  /** Builds pairs only, the ones with the best view first. After four of them, it upgrades each one. */
  const onlyPairs = (night: number): readonly Wish[] => {
    const own = rankPairs(4).map((merge, index): readonly Wish[] => {
      const kind = mix(pairs, night)(index);
      return [{ build: singleFor(kind, 0), on: merge[0] }, { build: singleFor(kind, 1), on: merge[1] }, { merge }];
    });
    const better = rankPairs(4).map(([on]) => upgrade(on, 2));
    return [...own.slice(0, 4), ...better.slice(0, 4), ...own.slice(4).flatMap((wishes, index) => [wishes, better[index + 4] ?? []])].flat();
  };
  /** The plots where towers see a good part of the path, leaving out this share of the best ones. */
  const plotsFrom = (share: number): readonly number[] => {
    const plots = rankPlots(4.5);
    return plots.slice(Math.floor(plots.length * share));
  };

  /** All nine of them. */
  const heroes: readonly HeroChoice[] = raceNames.flatMap((race) => classNames.map((heroClass) => ({ race, heroClass })));
  const heroAt = (index: number): readonly HeroChoice[] => heroes.slice(index % heroes.length).slice(0, 1);
  const nights = [0, 1, 2, 3, 4, 5];

  it('always goes the same way for the same seed and commands', () => {
    const night = () => JSON.stringify(playNight(7, growTowers(plotsFrom(0.3), mix(fours, 1), true), { heroes: heroAt(0) }));
    expect(night()).toBe(night());
  });

  it.each(singles)('is lost with nothing but single towers, even upgraded (%s)', (kind) => {
    for (const heroClass of classNames) {
      const { phase, wave } = playNight(1, onlySingles(kind), { heroes: [{ race: 'bear', heroClass }] });
      expect(phase).toBe('lost');
      expect(wave).toBeGreaterThanOrEqual(5);
    }
  });

  it.each(nights)('is lost close to the end with nothing but pairs, even upgraded (night %i)', (night) => {
    const { phase, wave } = playNight(1 + night, onlyPairs(night), { heroes: heroAt(night) });
    expect(phase).toBe('lost');
    expect(wave).toBeGreaterThanOrEqual(7);
  });

  it.each([...threes, ...fours])('can be won with one kind of tower that is upgraded (%s)', (kind) => {
    expect(playNight(2, growTowers(rankPlots(towers[kind].range), () => kind, true), { heroes: heroAt(0) }).phase).toBe('won');
  });

  it.each(heroes)('can be won by a $race $heroClass with towers of four and no upgrades', (hero) => {
    expect(playNight(3, growTowers(plotsFrom(0), mix(fours, 1), false), { heroes: [hero] }).phase).toBe('won');
  });

  it('can mostly be won with upgraded towers of three, but hardly without upgrades', () => {
    const countWon = (isUpgraded: boolean): number =>
      nights.filter((night) => {
        const wishes = growTowers(plotsFrom(0.35), mix(threes, night), isUpgraded);
        return playNight(1 + night, wishes, { heroes: heroAt(night) }).phase === 'won';
      }).length;
    expect(countWon(true)).toBeGreaterThanOrEqual(3);
    expect(countWon(false)).toBeLessThanOrEqual(2);
  });

  it('is harder without a hero', () => {
    const lightLeft = (options: { heroes?: readonly HeroChoice[] }): number =>
      nights.reduce((sum, night) => sum + playNight(1 + night, growTowers(plotsFrom(0), mix(threes, night), true), options).light, 0);
    // A Witch, because neither her fox nor her hex adds light.
    expect(lightLeft({ heroes: heroAt(0) })).toBeGreaterThan(lightLeft({}) + 10);
  });
});
