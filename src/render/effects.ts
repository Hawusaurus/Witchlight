import { type GameEvent, gladeMap, type SimulationState, type Tower } from '../sim';
import { createAfflictions } from './effects/afflictions';
import { shootBeam } from './effects/beams';
import { mergeTowers, placeTower } from './effects/building';
import { createFlights } from './effects/flights';
import { type HitSpot, moonHit, sunHit } from './effects/hits';
import { breatheOut, celebrate, dissolve, goOut, gust, hurtLight } from './effects/moments';
import { createMotes } from './effects/motes';
import { bloom } from './effects/pollen';
import { createStage } from './effects/stage';
import { createStrikes } from './effects/strikes';
import type { Picture } from './picture';
import { ENEMY_CHEST, ENEMY_FEET, spotOf, type Thing, TILE, type TowerPlaces } from './places';
import type { Sprites } from './sprites';

/** Everything that flies, burns, bursts or shines for a moment. */
export interface Effects {
  handle(event: GameEvent): void;
  /** Moves everything on. */
  update(seconds: number, state: SimulationState, alpha: number): void;
  /** Light and marks on the ground, below everything that stands on it. */
  drawBelow(picture: Picture): void;
  /** What stands among the towers and enemies. */
  things(): readonly Thing[];
  /** What flies above everything. */
  drawAbove(picture: Picture): void;
  /** How far the whole picture is pushed to the side, in pixels. At most 3. */
  readonly shake: readonly [x: number, y: number];
}

/** Motes of light that are seen when an enemy falls. It leaves more than that. */
const MOTES_SEEN = 4;

export function createEffects(sprites: Sprites, places: TowerPlaces): Effects {
  const light = spotOf(gladeMap.witchlight);
  const altar = { x: light.x, y: light.y + 18 };
  const flame = { x: light.x, y: light.y - 18 };
  const [width, height] = [gladeMap.width * TILE, gladeMap.depth * TILE];

  const stage = createStage();
  const flights = createFlights(stage, places);
  const strikes = createStrikes(stage, places);
  const motes = createMotes(stage, flame);
  const afflictions = createAfflictions(stage);
  /** Which tower a beam comes from, until it lands. */
  const beamTowers = new Map<number, Tower>();
  /** From 0 to 1 during the night. Moonlight gets stronger with it. */
  let night = 0;

  function land({ shot, enemies }: Extract<GameEvent, { type: 'shot-landed' }>): void {
    const { x, y } = spotOf(shot);
    const spot: HitSpot = { chest: { x, y: y + ENEMY_CHEST }, feet: { x, y: y + ENEMY_FEET } };
    if (shot.kind === 'crescent' || shot.kind === 'half-moon') moonHit(stage, shot.kind, spot, night);
    else if (shot.kind !== 'eclipse') sunHit(stage, shot.kind, spot);
    else {
      const tower = beamTowers.get(shot.id);
      beamTowers.delete(shot.id);
      if (tower) shootBeam(stage, places, tower, shot, enemies[0]);
    }
  }

  return {
    handle(event) {
      flights.handle(event);
      switch (event.type) {
        case 'tower-placed':
          return placeTower(stage, places, event.tower);
        case 'towers-merged':
          return mergeTowers(stage, places, sprites, event.parts, event.tower);
        case 'tower-fired':
          if (event.shot.kind === 'eclipse') beamTowers.set(event.shot.id, event.tower);
          return;
        case 'shot-landed':
          return land(event);
        case 'tower-struck':
          return strikes.strike(event.tower, event.enemies);
        case 'tower-bloomed':
          return bloom(stage, places, event.tower, event.enemies);
        case 'enemy-fell': {
          const { x, y } = spotOf(event.enemy);
          motes.release({ x, y: y + ENEMY_CHEST }, MOTES_SEEN);
          return dissolve(stage, event.enemy);
        }
        case 'light-hurt':
          return hurtLight(stage, flame, altar);
        case 'wave-started':
          return gust(stage, width, height);
        case 'wave-survived':
          return breatheOut(stage, altar);
        case 'won':
          return celebrate(stage, flame, altar, width, height);
        case 'lost':
          // The game stands still from now on, and so would everything that flies.
          flights.clear();
          return goOut(stage, sprites, flame, altar);
        case 'restarted':
          for (const part of [stage, flights, strikes, motes, afflictions, beamTowers]) part.clear();
          return;
      }
    },
    update(seconds, state, alpha) {
      night = (state.wave - 1) / Math.max(1, state.waveCount - 1);
      stage.update(seconds, alpha);
      flights.update(seconds, state, alpha);
      strikes.update(seconds);
      motes.update(seconds);
      afflictions.update(seconds, state, alpha);
    },
    drawBelow(picture) {
      stage.draw('below', picture);
      flights.drawBelow(picture);
    },
    things: () => [...stage.things(), ...afflictions.things()],
    drawAbove(picture) {
      flights.drawAbove(picture);
      stage.draw('above', picture);
      stage.particles.draw(picture);
      afflictions.drawAbove(picture);
      motes.draw(picture);
    },
    get shake() {
      return stage.offset;
    },
  };
}
