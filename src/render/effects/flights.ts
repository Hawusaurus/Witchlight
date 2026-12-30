import type { GameEvent, Shot, SimulationState, Tower, TowerKind } from '../../sim';
import { glowCode, glowing, lighter, muchLighter } from '../palette';
import type { Picture } from '../picture';
import { ENEMY_CHEST, ENEMY_FEET, type Spot, spotBetween, spotOf, type TowerPlaces } from '../places';
import { powerOf } from '../power';
import { heartOf } from '../sprites';
import { CRESCENT_FRAMES, crescentOf } from './art';
import type { ParticleKind } from './particles';
import { brightStar, createBlobs, type Layers } from './shapes';
import type { Stage } from './stage';

/** How the shots of a tower fly. */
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
  readonly head: 'fire' | 'corona' | 'crescent';
  /** Radius of the crescent. */
  readonly crescent?: number;
  /** What it loses on its way, per second. */
  readonly loses: readonly (readonly [kind: ParticleKind, rate: number])[];
  /** Radius of its light on the ground. */
  readonly light: number;
}

const FIRE: Layers = [
  [1.3, glowCode('fox', 0)],
  [0.3, glowCode('fox', 2)],
  [-1, glowCode('gold', 0)],
  [-2, glowCode('gold', 2)],
];
/** Without an outline, so that the crescent stands out from its ribbon. */
const SILVER: Layers = [
  [0.6, glowCode('blue', 1)],
  [-0.6, glowCode('blue', 2)],
  [-1.9, glowCode('blue', 3)],
];
const CORONA = [glowCode('fox', 1), glowCode('gold', 0), glowCode('gold', 2)] as const;

const looks: Partial<Record<TowerKind, Look>> = {
  lantern: {
    radius: 3.6,
    tail: 0.42,
    arc: 11,
    bend: 0,
    layers: FIRE,
    flicker: 1.8,
    head: 'fire',
    loses: [['spark', 30], ['ember', 22]],
    light: 17,
  },
  'midsummer-lamp': {
    radius: 5.6,
    tail: 0.55,
    arc: 15,
    bend: 0,
    layers: FIRE,
    flicker: 2.6,
    head: 'corona',
    loses: [['spark', 45], ['ember', 40]],
    light: 27,
  },
  crescent: {
    radius: 2.2,
    tail: 0.5,
    arc: 6,
    bend: 15,
    layers: SILVER,
    flicker: 0.6,
    head: 'crescent',
    crescent: 7,
    loses: [['silverStar', 30]],
    light: 14,
  },
  'half-moon': {
    radius: 4.6,
    tail: 0.62,
    arc: 8,
    bend: 22,
    layers: SILVER,
    flicker: 1.4,
    head: 'crescent',
    crescent: 10,
    loses: [['silverStar', 34], ['blueStar', 20]],
    light: 22,
  },
};

interface Flight {
  readonly look: Look;
  readonly from: Spot;
  readonly start: Shot;
  /** 1 or -1: the side that it bends to. */
  readonly side: number;
  /** From 0 to 1, by the upgrades of its tower. */
  readonly power: number;
  to: Spot;
  /** Share of the way that it has come. After 1, only its tail is still arriving. */
  progress: number;
  /** Share of the way per second. */
  pace: number;
  age: number;
  hasLanded: boolean;
}

export interface Flights {
  handle(event: GameEvent): void;
  update(seconds: number, state: SimulationState, alpha: number): void;
  drawBelow(picture: Picture): void;
  drawAbove(picture: Picture): void;
  clear(): void;
}

const TAIL_POINTS = 13;

export function createFlights(stage: Stage, places: TowerPlaces): Flights {
  const flights = new Map<number, Flight>();
  const blobs = createBlobs();
  let growth = 0;

  function launch(tower: Tower, shot: Shot): void {
    const look = looks[shot.kind];
    if (!look) return;
    const [foot, heart] = [places.footOf(tower), heartOf(tower.kind)];
    const from = { x: foot.x + heart.x, y: foot.y + heart.y };
    const to = spotOf({ x: shot.aimX, z: shot.aimZ });
    flights.set(shot.id, {
      look,
      from,
      start: { ...shot },
      side: shot.id % 2 === 0 ? 1 : -1,
      power: powerOf(tower),
      to,
      progress: 0,
      pace: 0,
      age: 0,
      hasLanded: false,
    });
  }

  /** The spot of a flight after a share of its way. */
  function placeOn({ look, from, to, side }: Flight, share: number): Spot {
    const [aimX, aimY] = [to.x, to.y + ENEMY_CHEST];
    const [wayX, wayY] = [aimX - from.x, aimY - from.y];
    const far = Math.max(1, Math.hypot(wayX, wayY));
    const out = Math.sin(Math.PI * share);
    const bend = out * Math.min(look.bend, far * 0.35) * side;
    return {
      x: from.x + wayX * share - (wayY / far) * bend,
      y: from.y + wayY * share + (wayX / far) * bend - out * Math.min(look.arc, far * 0.3),
    };
  }

  function drawFlight(picture: Picture, flight: Flight): void {
    const { look, progress, age, power } = flight;
    const tip = Math.min(1, progress);
    const back = Math.max(0, progress - look.tail);
    const size = (look.head === 'crescent' ? 1 + growth * 0.35 : 1) * (1 + power * 0.35) * Math.min(1, 0.5 + age * 9);
    if (back >= 1) return;
    for (let index = 0; index <= TAIL_POINTS; index += 1) {
      const t = index / TAIL_POINTS;
      const { x, y } = placeOn(flight, back + (tip - back) * t);
      const wobble = Math.sin(age * 46 - index * 1.25) * look.flicker * (1 - t);
      blobs.add(x + wobble * 0.5, y + wobble, look.radius * size * t ** 0.75);
    }
    blobs.draw(picture, look.layers);
    if (flight.hasLanded) return;
    const { x, y } = placeOn(flight, tip);
    if (look.crescent) {
      const radius = Math.round(look.crescent * size);
      picture.stamp(crescentOf(radius), age * 34 * flight.side + CRESCENT_FRAMES, x, y);
      return;
    }
    if (look.head === 'corona') brightStar(picture, x, y, 8, (10 + Math.sin(age * 50)) * (1 + power * 0.35), age * 9, CORONA);
    blobs.add(x, y, look.radius * size);
    blobs.draw(picture, [[0.4, glowCode('gold', 1)], [-0.8, glowCode('gold', 3)]]);
  }

  return {
    handle(event) {
      if (event.type === 'tower-fired') launch(event.tower, event.shot);
      else if (event.type === 'shot-landed') {
        const flight = flights.get(event.shot.id);
        if (flight) Object.assign(flight, { hasLanded: true, to: spotOf(event.shot) });
      }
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
        if (flight.hasLanded) {
          flight.progress = Math.max(1, flight.progress) + seconds * Math.max(5, flight.pace);
          if (flight.progress > 1 + look.tail) flights.delete(id);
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
        if (flight.hasLanded) continue;
        const { from, to, progress, look } = flight;
        const [x, y] = [from.x + (to.x - from.x) * progress, from.y + 16 + (to.y + ENEMY_FEET - from.y - 16) * progress];
        picture.glow(x, y, look.light, look.light * 0.7, lighter);
        if (look.head === 'corona') picture.glow(x, y, look.light * 0.55, look.light * 0.4, muchLighter);
      }
    },

    drawAbove(picture) {
      for (const flight of flights.values()) {
        const { x, y } = placeOn(flight, Math.min(1, flight.progress));
        if (!flight.hasLanded) picture.glow(x, y, flight.look.light, flight.look.light, glowing);
        drawFlight(picture, flight);
      }
    },

    clear: () => flights.clear(),
  };
}
