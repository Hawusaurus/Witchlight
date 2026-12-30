import { type GameEvent, gladeMap, type Shot, type SimulationState, type Tower, towers } from '../sim';
import { createAfflictions } from './effects/afflictions';
import { shootBeam } from './effects/beams';
import { mergeTowers, placeTower, shimmer, upgradePart } from './effects/building';
import { type Chain, createChains } from './effects/chains';
import { createDreams } from './effects/dreams';
import { createFlights } from './effects/flights';
import { createGrips } from './effects/grips';
import { createHeat } from './effects/heat';
import { type HitSpot, moonHit, sparksOnly, sunHit } from './effects/hits';
import { shotKinds } from './effects/kinds';
import { breatheOut, celebrate, dissolve, goOut, gust, hurtLight } from './effects/moments';
import { createMotes } from './effects/motes';
import { bloom } from './effects/pollen';
import { createSpells } from './effects/spells';
import { createStage } from './effects/stage';
import { createStrikes } from './effects/strikes';
import type { Picture } from './picture';
import { ENEMY_CHEST, ENEMY_FEET, type Spot, spotOf, type Thing, TILE, type TowerPlaces } from './places';
import { powerOf } from './power';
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

/** Hits of one tower this close together share one burst. */
const SHARED_BURST = 16;

/** Where a shot comes from, until it lands. */
interface Origin {
  readonly tower: Tower;
  /** Which one of several it is that left at once. */
  readonly place: number;
  /** It has jumped here from another enemy. */
  readonly isJump: boolean;
  readonly chain?: Chain | undefined;
}

export function createEffects(sprites: Sprites, places: TowerPlaces): Effects {
  const light = spotOf(gladeMap.witchlight);
  const altar = { x: light.x, y: light.y + 18 };
  const flame = { x: light.x, y: light.y - 18 };
  const [width, height] = [gladeMap.width * TILE, gladeMap.depth * TILE];

  const stage = createStage();
  const flights = createFlights(stage, places);
  const chains = createChains(stage);
  const grips = createGrips(stage);
  const strikes = createStrikes(stage, places, grips);
  const dreams = createDreams(stage);
  const heat = createHeat(stage);
  const motes = createMotes(stage, flame);
  const afflictions = createAfflictions(stage);
  const spells = createSpells(stage, sprites);
  const origins = new Map<number, Origin>();
  /** The shot that has landed last. The one that jumps goes on from it. */
  let landed: Origin | undefined;
  /** How many shots every tower has sent since the last picture, and where they have burst. */
  const volleys = new Map<number, number>();
  let bursts: (Spot & { readonly tower: Tower })[] = [];
  /** From 0 to 1 during the night. Moonlight gets stronger with it. */
  let night = 0;

  function fire(tower: Tower, shot: Shot): void {
    const place = volleys.get(tower.id) ?? 0;
    volleys.set(tower.id, place + 1);
    origins.set(shot.id, { tower, place, isJump: false });
    flights.launch(tower, shot, place);
  }

  function jump(tower: Tower, shot: Shot): void {
    const chain = landed?.chain;
    if (chain) chain.isFlying = true;
    origins.set(shot.id, { tower, place: 0, isJump: true, chain });
    flights.jump(tower, shot);
  }

  function land({ shot, enemies }: Extract<GameEvent, { type: 'shot-landed' }>): void {
    flights.land(shot);
    const origin = origins.get(shot.id);
    origins.delete(shot.id);
    const kind = shotKinds[shot.kind][shot.turn];
    if (!origin || !kind) return;
    const { tower, place, isJump } = origin;
    const { x, y } = spotOf(shot);
    const spot: HitSpot = { chest: { x, y: y + ENEMY_CHEST }, feet: { x, y: y + ENEMY_FEET } };
    const power = powerOf(tower);
    landed = { ...origin, chain: chains.hit(kind, enemies[0], power, origin.chain) };
    if (towers[tower.kind].dream) dreams.hit(enemies);
    if (kind.isBeam) {
      // From the second enemy on, it is lightning.
      if (!isJump) shootBeam(stage, places, tower, shot, kind, place, enemies[0]);
    } else if (kind.isMoon) moonHit(stage, kind, spot, night + power, isJump);
    else if (bursts.some((other) => other.tower === tower && Math.hypot(other.x - x, other.y - y) < SHARED_BURST)) {
      sparksOnly(stage, spot);
    } else {
      bursts.push({ x, y, tower });
      sunHit(stage, kind, spot, power);
    }
  }

  return {
    handle(event) {
      spells.handle(event);
      switch (event.type) {
        case 'tower-placed':
          return placeTower(stage, places, event.tower);
        case 'towers-merged':
          return mergeTowers(stage, places, sprites, event.parts, event.tower);
        case 'tower-fired':
          return fire(event.tower, event.shot);
        case 'shot-jumped':
          return jump(event.tower, event.shot);
        case 'part-upgraded':
          return upgradePart(stage, places, event.tower, event.part);
        case 'shot-landed':
          return land(event);
        case 'tower-struck':
          if (towers[event.tower.kind].dream) dreams.hit(event.enemies);
          return strikes.strike(event.tower, event.enemies, event.grips);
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
          for (const part of [flights, chains]) part.clear();
          return goOut(stage, sprites, flame, altar);
        case 'restarted':
          for (const part of [stage, flights, chains, grips, strikes, dreams, heat, motes, afflictions, spells, origins]) part.clear();
          return;
      }
    },
    update(seconds, state, alpha) {
      night = (state.wave - 1) / Math.max(1, state.waveCount - 1);
      volleys.clear();
      bursts = [];
      stage.update(seconds, alpha);
      flights.update(seconds, state, alpha);
      chains.update(seconds);
      grips.update(seconds, state);
      strikes.update(seconds);
      dreams.update(seconds);
      heat.update(seconds, state);
      motes.update(seconds);
      afflictions.update(seconds, state, alpha);
      spells.update(seconds, state);
      if (state.light > 0) for (const tower of state.towers) shimmer(stage, places, tower, seconds);
    },
    drawBelow(picture) {
      heat.drawBelow(picture);
      spells.drawBelow(picture);
      stage.draw('below', picture);
      flights.drawBelow(picture);
    },
    things: () => [...stage.things(), ...grips.things(), ...afflictions.things(), ...spells.things()],
    drawAbove(picture) {
      spells.drawAbove(picture);
      flights.drawAbove(picture);
      stage.draw('above', picture);
      // Above the beam that it comes from.
      chains.drawAbove(picture);
      stage.particles.draw(picture);
      afflictions.drawAbove(picture);
      motes.draw(picture);
    },
    get shake() {
      return stage.offset;
    },
  };
}
