import type { Enemy, GameEvent, Hero, SimulationState, Spell } from '../../sim';
import type { Picture } from '../picture';
import { heroSpots, type Spot, type Thing } from '../places';
import { handOf, type Sprites } from '../sprites';
import { createDecoys } from './decoys';
import { createHeadRoom } from './headroom';
import { castHex } from './hex';
import { castMark } from './mark';
import { castRoots } from './roots';
import type { Stage } from './stage';

/** What players see of one spell, from its cast until it has faded. */
export interface SpellShow {
  update(seconds: number, state: SimulationState): void;
  drawBelow(picture: Picture): void;
  things(): readonly Thing[];
  drawAbove(picture: Picture): void;
  /** Its rules are over, so it fades now. */
  end(): void;
  /** It goes on with another enemy. */
  jump?(enemy: Enemy): void;
  readonly isOver: boolean;
}

/** The spells of the heroes, and the toys that foxes leave behind. */
export interface Spells {
  handle(event: GameEvent): void;
  update(seconds: number, state: SimulationState): void;
  drawBelow(picture: Picture): void;
  things(): readonly Thing[];
  drawAbove(picture: Picture): void;
  clear(): void;
}

export function createSpells(stage: Stage, sprites: Sprites): Spells {
  const shows = new Map<number, SpellShow>();
  const room = createHeadRoom(stage, sprites);
  const decoys = createDecoys(stage, sprites, room);

  function cast(spell: Spell, hero: Hero, enemies: readonly Enemy[]): SpellShow {
    const [foot, hand] = [heroSpots[spell.hero] ?? { x: 0, y: 0 }, handOf(hero)];
    const from: Spot = { x: foot.x + hand.x, y: foot.y + hand.y };
    switch (spell.heroClass) {
      case 'witch':
        return castHex(stage, room, from, spell);
      case 'hunter':
        return castMark(stage, sprites, from, spell, enemies);
      case 'druid':
        return castRoots(stage, from, spell);
    }
  }

  return {
    handle(event) {
      switch (event.type) {
        case 'spell-cast':
          shows.set(event.spell.id, cast(event.spell, event.hero, event.enemies));
          return;
        case 'spell-jumped':
          return shows.get(event.spell.id)?.jump?.(event.enemy);
        case 'decoy-placed':
          return decoys.place(event.decoy);
        case 'decoy-gone':
          return decoys.burst(event.decoy);
        case 'lost':
          // The game stands still from now on, but nothing is left hanging in the air.
          for (const show of shows.values()) show.end();
          return decoys.end();
        default:
      }
    },
    update(seconds, state) {
      room.begin(state.enemies);
      for (const [id, show] of shows) {
        // No event tells when a spell is over.
        if (!state.spells.some((spell) => spell.id === id)) show.end();
        show.update(seconds, state);
        if (show.isOver) shows.delete(id);
      }
      decoys.update(seconds, state);
    },
    drawBelow(picture) {
      for (const show of shows.values()) show.drawBelow(picture);
      decoys.drawBelow(picture);
    },
    things: () => [...decoys.things(), ...[...shows.values()].flatMap((show) => show.things())],
    drawAbove(picture) {
      for (const show of shows.values()) show.drawAbove(picture);
      decoys.drawAbove(picture);
    },
    clear() {
      shows.clear();
      decoys.clear();
    },
  };
}
