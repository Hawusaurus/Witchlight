import {
  type Enemy,
  type GameEvent,
  gladeMap,
  GROWTH_SECONDS,
  type HeroChoice,
  type Part,
  type Race,
  type SimulationState,
  type Tower,
  type TowerKind,
} from '../sim';
import { createEffects } from './effects';
import { PULL } from './effects/building';
import { createGround, paintShadow } from './ground';
import { colorCode, glowing, lighter, type Mood, mixMoods, moods, onlyColor } from './palette';
import type { Picture } from './picture';
import { createTowerPlaces, ENEMY_FEET, heroSpots, type Spot, spotBetween, spotOf, type Thing, TILE, type TowerPlaces } from './places';
import { isMoonShot, powerOf } from './power';
import { createScenery } from './scenery';
import type { SpriteName, Sprites } from './sprites';

export interface GladeView {
  readonly places: TowerPlaces;
  handle(event: GameEvent): void;
  /** Moves all animations on. */
  update(seconds: number, state: SimulationState, alpha: number): void;
  /** Draws the whole scene. `paintSquares` can mark building squares, below everything that stands. */
  draw(picture: Picture, state: SimulationState, alpha: number, paintSquares?: (picture: Picture) => void): void;
  /** The light of the hour. */
  readonly mood: Mood;
}

/** Seconds that one picture of an attack is shown. */
const ATTACK_PACE = 0.075;
/** How fast the light of the day changes. */
const MOOD_PACE = 0.7;
const FLASH_SECONDS = 0.08;

const flash = onlyColor(colorCode('bone', 2));

interface Guard extends Spot {
  readonly hero: HeroChoice;
}
/** These three watch over the Witchlight until the players have picked their own heroes. */
const FRIENDS: readonly Guard[] = [
  { hero: { race: 'fox', heroClass: 'witch' }, x: 25.2 * TILE, y: 17.1 * TILE },
  { hero: { race: 'bear', heroClass: 'druid' }, x: 28.2 * TILE, y: 17.3 * TILE },
  { hero: { race: 'otter', heroClass: 'hunter' }, x: 29.4 * TILE, y: 11.8 * TILE },
];
/** The width of their shadows. */
const SHADOWS: Readonly<Record<Race, number>> = { fox: 7, bear: 8, otter: 7 };
/** How long a hero winds up and then holds its pose. */
const WIND_UP = 0.08;
const CAST_SECONDS = 0.75;
/** How far the light of a tower reaches on the ground, in pixels. */
const HALOS: Readonly<Record<TowerKind, number>> = {
  lantern: 27,
  thorn: 0,
  crescent: 22,
  'midsummer-lamp': 40,
  'thorn-thicket': 0,
  'half-moon': 32,
  'burning-bramble': 32,
  eclipse: 34,
  nightbloom: 28,

  'bonfire-king': 48,
  'briar-beast': 0,
  'full-moon': 42,
  'twilight-garden': 38,
  'blazing-bramble': 40,
  'wild-bramble': 34,
  'blazing-eclipse': 42,
  'silver-eclipse': 40,
  'wild-nightbloom': 30,
  'silver-nightbloom': 36,

  'captured-sun': 58,
  'old-forest': 0,
  'moon-queen': 50,
  'grand-blazing-bramble': 48,
  'grand-wild-bramble': 38,
  'twin-bramble': 44,
  'grand-blazing-eclipse': 50,
  'grand-silver-eclipse': 48,
  'twin-eclipse': 50,
  'grand-wild-nightbloom': 34,
  'grand-silver-nightbloom': 44,
  'twin-nightbloom': 40,
  'blazing-garden': 48,
  'wild-garden': 40,
  'silver-garden': 46,
};
/** The width of the shadow below a tower on this many squares. */
const FOOTS = [0, 8, 14, 17, 21] as const;

/** Pixels from one gem to the next. Their edges overlap. */
const GEM_STEP = 4;
/** Share of its growth that a tower repeats when a part gets better, so that it jumps a little. */
const JUMP = 0.35;

/** Share of the evening that is already over when the next night begins. */
const LATER = 0.07;

/** Someone is at home in the cottage. */
const WINDOW: Spot = { x: 15 * TILE + 11, y: 8.4 * TILE - 15 };

interface Attack {
  readonly sprite: SpriteName;
  time: number;
}

/** Jumps up a little too far and settles. */
const bounce = (t: number): number => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;

export function createGladeView(sprites: Sprites): GladeView {
  const map = gladeMap;
  const scenery = createScenery(map);
  const ground = createGround(map, sprites, scenery);
  const places = createTowerPlaces(map);
  const effects = createEffects(sprites, places);
  const light = spotOf(map.witchlight);
  const altar: Spot = { x: light.x, y: light.y + 18 };

  let time = 0;
  let mood: Mood = moods.day;
  /** Seconds since each tower began to grow. Below 0, its parts are still pulled together. */
  const ages = new Map<number, number>();
  const attacks = new Map<number, Attack>();
  /** Seconds that an enemy goes on flashing after a hit. */
  const flashes = new Map<number, number>();
  /** Seconds since the heroes began to cast. */
  let cast = CAST_SECONDS;

  const standing: readonly Thing[] = [
    ...scenery.props.map(({ sprite, x, y }) => ({
      y,
      draw: (picture: Picture) => picture.stamp(sprites[sprite], 0, x, y),
    })),
    { y: altar.y, draw: (picture) => picture.stamp(sprites.altar, 0, altar.x, altar.y) },
  ];

  /** Towers that switch between day and night have a second attack for their beams of night. */
  const attack = ({ id, kind }: Tower, turn = 0): void => {
    const day: SpriteName = `${kind}-attack`;
    const night = `${day}-night`;
    attacks.set(id, { sprite: isMoonShot(kind, turn) && night in sprites ? (night as SpriteName) : day, time: 0 });
  };

  function moodOf({ phase, night, wave, waveCount, light: left }: SimulationState): Mood {
    if (phase === 'lost' || left <= 0) return moods.dark;
    if (phase === 'won') return moods.dawn;
    // Evening falls wave by wave, and it gets darker while enemies are around.
    const hour = (wave - 1 + (phase === 'wave' ? 0.6 : 0)) / waveCount;
    // Every night begins a little later than the one before.
    const start = (night - 1) * LATER;
    return mixMoods(moods.day, moods.dusk, Math.min(1, start + (1 - start) * hour * 1.1));
  }

  function drawTower(picture: Picture, tower: Tower): void {
    const { x, y } = places.footOf(tower);
    const grown = Math.min(1, (ages.get(tower.id) ?? GROWTH_SECONDS) / GROWTH_SECONDS);
    if (grown < 0) return;
    const tall = bounce(grown);
    const running = attacks.get(tower.id);
    const sprite = running?.sprite ?? tower.kind;
    const frame = running ? running.time / ATTACK_PACE : time * 5 + tower.id * 1.7;
    picture.stamp(sprites[sprite], frame, x, y, grown < 1 ? { stretch: [2 - Math.min(1.6, tall), tall] } : {});
    drawLevels(picture, tower, { x, y });
  }

  /** Gems at the foot of a tower show the levels of its parts, as soon as one of them is upgraded. */
  function drawLevels(picture: Picture, { parts }: Tower, { x, y }: Spot): void {
    if (parts.every(({ level }) => level === 1)) return;
    const widthOf = ({ level }: Part): number => level * GEM_STEP + 1;
    let left = Math.round(x - (parts.reduce((sum, part) => sum + widthOf(part), 0) + parts.length - 1) / 2);
    for (const part of parts) {
      for (let gem = 0; gem < part.level; gem += 1) {
        picture.stamp(sprites[`pip-${part.element}`], 0, left + gem * GEM_STEP, y - 1, { recolor: glowing });
      }
      left += widthOf(part) + 1;
    }
  }

  /** The radius of its light on the ground. It grows with upgrades. */
  const haloOf = (tower: Tower): number => HALOS[tower.kind] * (1 + 0.2 * powerOf(tower));

  const guardsOf = ({ heroes }: SimulationState): readonly Guard[] =>
    heroes.length === 0
      ? FRIENDS
      : heroes.flatMap((hero, index) => heroSpots.slice(index, index + 1).map((spot) => ({ hero, ...spot })));

  function drawGuard(picture: Picture, { hero, x, y }: Guard, index: number): void {
    const casts = cast < CAST_SECONDS;
    const frame = casts ? Number(cast >= WIND_UP) : time * 4 + index;
    picture.stamp(sprites[`${hero.race}-${hero.heroClass}-${casts ? 'cast' : 'down'}`], frame, x, y);
  }

  function drawEnemy(picture: Picture, enemy: Enemy, { x, y }: Spot): void {
    const { kind, dirX, dirZ, sleeping, playing, distance, health, fullHealth } = enemy;
    const side = Math.abs(dirX) > Math.abs(dirZ);
    const sprite = sprites[`${kind}-${side ? 'side' : dirZ > 0 ? 'down' : 'up'}`];
    // They hop on the spot while they play.
    const frame = sleeping > 0 ? 0 : playing > 0 ? time * 9 : distance * 3.2;
    const breath = 1 + 0.05 * Math.sin(time * 4);
    picture.stamp(sprite, frame, x, y, {
      mirrored: side && dirX < 0,
      ...((flashes.get(enemy.id) ?? 0) > 0 && { recolor: flash }),
      ...(sleeping > 0 && { stretch: [2 - breath, breath * 0.9] as const }),
    });
    if (health >= fullHealth) return;
    const [left, top, width] = [Math.round(x) - 8, Math.round(y) - sprite.height + 1, 16];
    picture.box(left - 1, top - 1, width + 2, 4, colorCode('line', 0));
    picture.box(left, top, width, 2, colorCode('plum', 0));
    const filled = Math.max(1, Math.round((width * health) / fullHealth));
    picture.box(left, top, filled, 1, colorCode('blood', 3));
    picture.box(left, top + 1, filled, 1, colorCode('blood', 2));
  }

  return {
    places,
    get mood() {
      return mood;
    },

    handle(event) {
      effects.handle(event);
      switch (event.type) {
        case 'tower-placed':
          ages.set(event.tower.id, 0);
          return;
        case 'towers-merged':
          ages.set(event.tower.id, -PULL);
          cast = 0;
          return;
        case 'spell-cast':
          cast = 0;
          return;
        case 'part-upgraded':
          // Not while its parts are still being pulled together.
          if ((ages.get(event.tower.id) ?? 0) >= 0) ages.set(event.tower.id, JUMP * GROWTH_SECONDS);
          return;
        case 'tower-fired':
          return attack(event.tower, event.shot.turn);
        case 'shot-landed':
          for (const { id } of event.enemies) flashes.set(id, FLASH_SECONDS);
          return;
        case 'tower-struck':
          for (const { id } of event.enemies) flashes.set(id, FLASH_SECONDS);
          return attack(event.tower);
        case 'tower-bloomed':
          return attack(event.tower);
        case 'enemy-fell':
        case 'light-hurt':
          flashes.delete(event.enemy.id);
          return;
        case 'restarted':
          for (const memory of [ages, attacks, flashes]) memory.clear();
          mood = moods.day;
          return;
        default:
      }
    },

    update(seconds, state, alpha) {
      time += seconds;
      cast += seconds;
      mood = mixMoods(mood, moodOf(state), 1 - Math.exp(-seconds * MOOD_PACE));
      for (const [id, age] of ages) ages.set(id, age + seconds);
      for (const [id, left] of flashes) {
        if (left > seconds) flashes.set(id, left - seconds);
        else flashes.delete(id);
      }
      for (const [id, running] of attacks) {
        running.time += seconds;
        if (running.time >= sprites[running.sprite].frames.length * ATTACK_PACE) attacks.delete(id);
      }
      effects.update(seconds, state, alpha);
    },

    draw(screen, state, alpha, paintSquares) {
      const [shakeX, shakeY] = effects.shake;
      const picture = screen.from(screen.left + Math.round(shakeX), screen.top + Math.round(shakeY));
      const enemies = state.enemies.map((enemy) => {
        const { x, y } = spotBetween(enemy, alpha);
        return { enemy, x, y: y + ENEMY_FEET };
      });
      const isLit = state.light > 0;
      const guards = guardsOf(state);
      const lamps = isLit ? state.towers.filter(({ kind }) => HALOS[kind] > 0) : [];
      const flicker = Math.round(Math.sin(time * 3) * 1.5);
      const halo = 40 + 22 * (state.light / state.fullLight) + flicker;

      picture.copy(ground);
      paintSquares?.(picture);
      for (const { x, y } of enemies) paintShadow(picture, x, y, 8);
      for (const { hero, x, y } of guards) paintShadow(picture, x, y, SHADOWS[hero.race]);
      for (const tower of state.towers) {
        const { x, y } = places.footOf(tower);
        paintShadow(picture, x, y, FOOTS[tower.squares.length] ?? 8);
      }
      paintShadow(picture, altar.x, altar.y, 30);
      for (const tower of lamps) {
        const { x, y } = places.footOf(tower);
        const radius = haloOf(tower);
        picture.glow(x, y - 2, radius, radius * 0.72, lighter);
      }
      if (isLit) picture.glow(altar.x, altar.y - 4, halo, halo * 0.72, lighter);
      effects.drawBelow(picture);

      const things: Thing[] = [
        ...standing,
        ...effects.things(),
        ...state.towers.map((tower) => ({ y: places.footOf(tower).y, draw: () => drawTower(picture, tower) })),
        ...enemies.map(({ enemy, ...spot }) => ({ y: spot.y, draw: () => drawEnemy(picture, enemy, spot) })),
        ...guards.map((guard, index) => ({ y: guard.y, draw: () => drawGuard(picture, guard, index) })),
      ];
      if (isLit) {
        const size = 0.65 + 0.35 * (state.light / state.fullLight);
        const draw = (): void => picture.stamp(sprites.witchlight, time * 6, altar.x, altar.y - 17, { stretch: [size, size] });
        things.push({ y: altar.y + 0.5, draw });
      }
      for (const thing of things.sort((a, b) => a.y - b.y)) thing.draw(picture);

      // Close to a light, everything keeps the colours of the day.
      for (const tower of lamps) {
        const { x, y } = places.footOf(tower);
        const radius = haloOf(tower);
        // High enough for the crown of a big tower.
        picture.glow(x, y - Math.max(8, tower.squares.length * 5), radius * 1.15, radius, glowing);
      }
      if (isLit) {
        picture.glow(altar.x, altar.y - 16, halo * 1.2, halo, glowing);
        picture.glow(WINDOW.x, WINDOW.y, 9, 8, glowing);
      }
      effects.drawAbove(picture);
    },
  };
}
