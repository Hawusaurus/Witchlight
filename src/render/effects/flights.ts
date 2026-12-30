import type { Shot, SimulationState, Tower } from '../../sim';
import { glowCode, glowing, lighter, muchLighter } from '../palette';
import type { Picture } from '../picture';
import { ENEMY_CHEST, ENEMY_FEET, type Spot, spotBetween, spotOf, type TowerPlaces } from '../places';
import { powerOf } from '../power';
import { heartOf, type Sprite } from '../sprites';
import { crescentOf, littleSunOf, wheelOf } from './art';
import { type ShotKind, shotKinds } from './kinds';
import type { ParticleKind } from './particles';
import { brightStar, createBlobs, type Layers } from './shapes';
import type { Stage } from './stage';

/** How a shot flies. */
interface Look {
  readonly radius: number;
  /** Share of the way that the tail covers. */
  readonly tail: number;
  /** Pixels that the way bends upwards and to the side. */
  readonly arc: number;
  readonly bend: number;
  /** From the outline to the core of the tail. */
  readonly layers: Layers;
  /** How much the tail flickers, in pixels. */
  readonly flicker: number;
  /** A ball of fire without anything, one with rays, or something that spins. */
  readonly head: 'fire' | 'corona' | Spinner;
  /** What it loses on its way, per second. */
  readonly loses: readonly (readonly [kind: ParticleKind, rate: number])[];
  /** Radius of its light on the ground. */
  readonly light: number;
}
interface Spinner {
  readonly radius: number;
  readonly spriteOf: (radius: number) => Sprite;
  /** Pictures per second. */
  readonly pace: number;
}

const FIRE: Layers = [
  [1.3, glowCode('fox', 0)],
  [0.3, glowCode('fox', 2)],
  [-1, glowCode('gold', 0)],
  [-2, glowCode('gold', 2)],
];
/** Without an outline, so that the blade stands out from its ribbon. */
const SILVER: Layers = [
  [0.6, glowCode('blue', 1)],
  [-0.6, glowCode('blue', 2)],
  [-1.9, glowCode('blue', 3)],
];
const CORONA = [glowCode('fox', 1), glowCode('gold', 0), glowCode('gold', 2)] as const;

const SMALL_COMET: Look = {
  radius: 3.6,
  tail: 0.42,
  arc: 11,
  bend: 0,
  layers: FIRE,
  flicker: 1.8,
  head: 'fire',
  loses: [['spark', 30], ['ember', 22]],
  light: 17,
};
/** For comets that burst. */
const COMET: Look = {
  radius: 5.6,
  tail: 0.55,
  arc: 15,
  bend: 0,
  layers: FIRE,
  flicker: 2.6,
  head: 'corona',
  loses: [['spark', 45], ['ember', 40]],
  light: 27,
};
const LITTLE_SUN: Look = {
  radius: 8,
  tail: 0.5,
  arc: 20,
  bend: 0,
  layers: FIRE,
  flicker: 3.6,
  head: { radius: 14, spriteOf: littleSunOf, pace: 14 },
  loses: [['spark', 40], ['ember', 60]],
  light: 38,
};
/** From this splash on, comets are little suns. */
const SUN_SPLASH = 2;
/** By how many parts of the Moon the tower has. */
const BLADES: readonly Look[] = [
  {
    radius: 2.2,
    tail: 0.5,
    arc: 6,
    bend: 15,
    layers: SILVER,
    flicker: 0.6,
    head: { radius: 7, spriteOf: crescentOf, pace: 34 },
    loses: [['silverStar', 30]],
    light: 14,
  },
  {
    radius: 4.6,
    tail: 0.62,
    arc: 8,
    bend: 22,
    layers: SILVER,
    flicker: 1.4,
    head: { radius: 10, spriteOf: crescentOf, pace: 34 },
    loses: [['silverStar', 34], ['blueStar', 20]],
    light: 22,
  },
  {
    radius: 4.8,
    tail: 0.7,
    arc: 8,
    bend: 24,
    layers: SILVER,
    flicker: 1,
    head: { radius: 13, spriteOf: wheelOf, pace: 26 },
    loses: [['silverStar', 34], ['blueStar', 20]],
    light: 26,
  },
  {
    radius: 6.4,
    tail: 0.7,
    arc: 8,
    bend: 28,
    layers: SILVER,
    flicker: 1.4,
    head: { radius: 16, spriteOf: crescentOf, pace: 30 },
    loses: [['silverStar', 40], ['goldStar', 14]],
    light: 34,
  },
];

const lookOf = ({ isMoon, parts, splash = 0 }: ShotKind): Look =>
  (isMoon ? BLADES[parts - 1] : splash >= SUN_SPLASH ? LITTLE_SUN : splash > 0 ? COMET : undefined) ?? SMALL_COMET;

/** Pixels to the side between shots that leave at once, and how much higher the one in the middle flies. */
const FAN = 27;
const FAN_ARC = 16;
/** Seconds that the ribbon from one enemy to the next stays after the shot has landed. */
const LINGER = 0.5;

interface Flight {
  readonly look: Look;
  readonly from: Spot;
  readonly start: Shot;
  /** 1 or -1: the side that it bends to, and the way it spins. */
  readonly side: number;
  /** Pixels that its way bends upwards and to the side. */
  readonly arc: number;
  readonly bend: number;
  /** Bigger with the size of its tower and with upgrades. */
  readonly size: number;
  /** From 0 to 1, by the upgrades of its tower. */
  readonly power: number;
  /** It comes from an enemy and not from the tower. */
  readonly isJump: boolean;
  /** Seconds that its whole ribbon stays after it has landed. */
  readonly linger: number;
  to: Spot;
  /** Share of the way that it has come. After 1, only its tail is still arriving. */
  progress: number;
  /** Share of the way per second. */
  pace: number;
  age: number;
  /** Seconds since it has landed, or below 0 if it is still flying. */
  landed: number;
}

export interface Flights {
  /** `place` tells which one of several it is that leave at once. */
  launch(tower: Tower, shot: Shot, place: number): void;
  /** Sends a shot on from an enemy that it has hit. */
  jump(tower: Tower, shot: Shot): void;
  land(shot: Shot): void;
  update(seconds: number, state: SimulationState, alpha: number): void;
  drawBelow(picture: Picture): void;
  drawAbove(picture: Picture): void;
  clear(): void;
}

const TAIL_POINTS = 13;
const CORE: Layers = [
  [0.4, glowCode('gold', 1)],
  [-0.8, glowCode('gold', 3)],
];

export function createFlights(stage: Stage, places: TowerPlaces): Flights {
  const flights = new Map<number, Flight>();
  const blobs = createBlobs();
  let growth = 0;

  function start(tower: Tower, shot: Shot, from: Spot, place: number, isJump: boolean): void {
    const kind = shotKinds[shot.kind][shot.turn];
    // Beams are there at once.
    if (!kind || kind.isBeam) return;
    const { size, count = 1 } = kind;
    const look = lookOf(kind);
    const power = powerOf(tower);
    const side = shot.id % 2 === 0 ? 1 : -1;
    const fan = place - (count - 1) / 2;
    flights.set(shot.id, {
      look,
      from,
      start: { ...shot },
      side,
      arc: look.arc + (count > 1 ? FAN_ARC * (1 - Math.abs(fan)) : 0),
      bend: count > 1 ? FAN * fan : look.bend * side,
      size: size * (1 + power * 0.35),
      power,
      isJump,
      linger: isJump ? LINGER : 0,
      to: spotOf({ x: shot.aimX, z: shot.aimZ }),
      progress: 0,
      pace: 0,
      age: 0,
      landed: -1,
    });
  }

  /** The spot of a flight after a share of its way. */
  function placeOn({ from, to, arc, bend }: Flight, share: number): Spot {
    const [aimX, aimY] = [to.x, to.y + ENEMY_CHEST];
    const [wayX, wayY] = [aimX - from.x, aimY - from.y];
    const far = Math.max(1, Math.hypot(wayX, wayY));
    const out = Math.sin(Math.PI * share);
    const side = out * Math.sign(bend) * Math.min(Math.abs(bend), far * 0.35);
    return {
      x: from.x + wayX * share - (wayY / far) * side,
      y: from.y + wayY * share + (wayX / far) * side - out * Math.min(arc, far * 0.3),
    };
  }

  function drawFlight(picture: Picture, flight: Flight): void {
    const { look, progress, age, landed, linger, side, isJump } = flight;
    const { head } = look;
    const tip = Math.min(1, progress);
    const back = linger > 0 ? 0 : Math.max(0, progress - look.tail);
    if (back >= 1) return;
    const size = flight.size * (look.layers === SILVER ? 1 + growth * 0.35 : 1) * (isJump ? 1 : Math.min(1, 0.5 + age * 9));
    // A ribbon that stays gets thinner everywhere, first where it is the oldest.
    const thin = landed > 0 && linger > 0 ? landed / linger : 0;
    for (let index = 0; index <= TAIL_POINTS; index += 1) {
      const t = index / TAIL_POINTS;
      const { x, y } = placeOn(flight, back + (tip - back) * t);
      const wobble = Math.sin(age * 46 - index * 1.25) * look.flicker * (1 - t);
      const wide = linger > 0 ? 0.45 + 0.55 * t - thin * (1.25 - 0.25 * t) : t ** 0.75;
      blobs.add(x + wobble * 0.5, y + wobble, look.radius * size * wide);
    }
    blobs.draw(picture, look.layers);
    if (landed >= 0) return;
    const { x, y } = placeOn(flight, tip);
    if (typeof head === 'object') {
      // Only odd sizes, so that there are not too many sprites.
      picture.stamp(head.spriteOf(Math.round((head.radius * size - 1) / 2) * 2 + 1), age * head.pace * side, x, y);
      return;
    }
    if (head === 'corona') brightStar(picture, x, y, 8, (10 + Math.sin(age * 50)) * flight.size, age * 9, CORONA);
    blobs.add(x, y, look.radius * size);
    blobs.draw(picture, CORE);
  }

  return {
    launch(tower, shot, place) {
      const [foot, heart] = [places.footOf(tower), heartOf(tower.kind)];
      start(tower, shot, { x: foot.x + heart.x, y: foot.y + heart.y }, place, false);
    },
    jump(tower, shot) {
      const { x, y } = spotOf(shot);
      start(tower, shot, { x, y: y + ENEMY_CHEST }, 0, true);
    },
    land(shot) {
      const flight = flights.get(shot.id);
      if (flight) Object.assign(flight, { landed: 0, to: spotOf(shot) });
    },

    update(seconds, { shots, wave }, alpha) {
      growth = Math.min(1, (wave - 1) / 10);
      for (const shot of shots) {
        const flight = flights.get(shot.id);
        if (!flight) continue;
        const now = spotBetween(shot, alpha);
        const [start, aim] = [spotOf(flight.start), spotOf({ x: shot.aimX, z: shot.aimZ })];
        const come = Math.hypot(now.x - start.x, now.y - start.y);
        const left = Math.hypot(aim.x - now.x, aim.y - now.y);
        const progress = come / Math.max(1, come + left);
        flight.to = aim;
        if (progress > flight.progress && flight.age > 0) flight.pace = progress / flight.age;
        flight.progress = Math.max(flight.progress, progress);
      }
      for (const [id, flight] of flights) {
        const { look } = flight;
        flight.age += seconds;
        if (flight.landed >= 0) {
          flight.landed += seconds;
          flight.progress = Math.max(1, flight.progress) + seconds * Math.max(5, flight.pace);
          if (flight.linger > 0 ? flight.landed > flight.linger : flight.progress > 1 + look.tail) flights.delete(id);
          continue;
        }
        for (const [kind, rate] of look.loses) {
          for (let left = stage.often(rate * (1 + flight.power), seconds); left > 0; left -= 1) {
            const { x, y } = placeOn(flight, flight.progress - stage.between(0, 0.12));
            stage.throwOne(kind, {
              x: x + stage.between(-3, 3),
              y: y + 14,
              height: 14 + stage.between(-3, 3),
              speedX: stage.between(-24, 24),
              speedY: stage.between(-10, 10),
              rise: stage.between(-10, 40),
              life: stage.between(0.3, 0.6),
            });
          }
        }
      }
    },

    drawBelow(picture) {
      for (const flight of flights.values()) {
        if (flight.landed >= 0) continue;
        const { from, to, progress, look } = flight;
        const [x, y] = [from.x + (to.x - from.x) * progress, from.y + 16 + (to.y + ENEMY_FEET - from.y - 16) * progress];
        picture.glow(x, y, look.light, look.light * 0.7, lighter);
        if (look.layers === FIRE && look.head !== 'fire') picture.glow(x, y, look.light * 0.55, look.light * 0.4, muchLighter);
      }
    },

    drawAbove(picture) {
      for (const flight of flights.values()) {
        const { x, y } = placeOn(flight, Math.min(1, flight.progress));
        if (flight.landed < 0) picture.glow(x, y, flight.look.light, flight.look.light, glowing);
        drawFlight(picture, flight);
      }
    },

    clear: () => flights.clear(),
  };
}
