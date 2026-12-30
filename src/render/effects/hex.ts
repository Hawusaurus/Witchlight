import { createPath, distanceBetween, gladeMap, heroClasses, type SimulationState, type Spell } from '../../sim';
import { type ColorTable, darker, glowCode, glowing, toRamp } from '../palette';
import type { Paint, Picture } from '../picture';
import { ENEMY_FEET, type Spot, spotOf, type Thing, TILE } from '../places';
import type { Sprite } from '../sprites';
import { letters, outline, paintFrames } from './art';
import { FLIGHT, send } from './casts';
import type { HeadRoom, Sign } from './headroom';
import { flash, groundLight, shockRing } from './flashes';
import { clamp, createBlobs, easeOut, isLeft, type Layers, ring, TURN } from './shapes';
import type { SpellShow } from './spells';
import type { Stage } from './stage';

const RADIUS = Math.round(heroClasses.witch.radius * TILE);
/** The band of runes lies between the edge and this. */
const BAND = RADIUS - 8;
const OPEN = 0.2;
const path = createPath(gladeMap.path);
const CLOSE = 0.45;

const chain = (...tables: readonly ColorTable[]): ColorTable =>
  Uint8Array.from({ length: 256 }, (_, code) => tables.reduce((old, table) => table[old] ?? old, code));

/** The ground turns violet, but keeps its light and shadow. */
const veil = toRamp('plum');
const BAND_PAINT = chain(veil, darker, darker, glowing);

/** Pixels around a middle at 0, 0. */
interface Dots {
  readonly xs: Int16Array;
  readonly ys: Int16Array;
}

function dotsWhere(test: (far: number) => boolean): Dots {
  const [xs, ys]: [number[], number[]] = [[], []];
  for (let y = -RADIUS - 2; y <= RADIUS + 2; y += 1) {
    for (let x = -RADIUS - 2; x <= RADIUS + 2; x += 1) {
      if (!test(Math.hypot(x, y))) continue;
      xs.push(x);
      ys.push(y);
    }
  }
  return { xs: Int16Array.from(xs), ys: Int16Array.from(ys) };
}

const circle = (radius: number, thickness = 1): Dots =>
  dotsWhere((far) => far >= radius - thickness + 0.5 && far < radius + 0.5);

const band = dotsWhere((far) => far < RADIUS - 0.5 && far >= BAND);
const inside = dotsWhere((far) => far < BAND);
/** The violet of the ground fades towards the middle, so that enemies stay easy to see. */
const fade = Float32Array.from(inside.xs, (x, index) => (Math.hypot(x, inside.ys[index] ?? 0) / BAND) ** 2.4);
const edge = circle(RADIUS + 1);
const outer = circle(RADIUS);
const inner = circle(BAND);

const RUNE_COLOR = { r: glowCode('gold', 2) };
const runes = [
  '..r../.r.r./r...r/.r.r./..r..',
  '.rrr./r...r/r.r.r/r...r/.rrr.',
  '..rr./.r.../rrrrr/...r./.rr..',
  '..r../..r../.rrr./r.r.r/..r..',
  'r...r/.r.r./..r../.r.r./r...r',
  '.rr../r..r./..r../.r..r/..rr.',
].map((rune) => letters([rune], RUNE_COLOR));
const RUNES = 12;

const moon = letters(['.mmm/mmm./mm../mmm./.mmm'], { m: glowCode('gold', 1) }, glowCode('plum', 0));

/** A shield that breaks: this enemy can be hurt more. */
const SIGN_COLORS = {
  o: glowCode('plum', 0),
  l: glowCode('plum', 4),
  m: glowCode('plum', 3),
  d: glowCode('plum', 2),
  g: glowCode('gold', 1),
  w: glowCode('gold', 3),
};
const sign = letters(
  [
    'ggggggg/glommmg/gllommg/glommdg/.glog./..gog../...g...',
    'ggggggg/glommmg/gllommg/glommdg/.glog./..gog../...g...',
    'ggggggg/glwmmmg/gllwmmg/glwmmdg/.glwg./..gwg../...g...',
  ],
  SIGN_COLORS,
  glowCode('plum', 0),
);

const CURL_FRAMES = 14;
const CURL_SECONDS = 1.5;
/** The way of the smoke: it rises in a wave and rolls up at its end. */
const curlWay: readonly Spot[] = (() => {
  const way: Spot[] = [];
  let [x, y] = [0, 0];
  for (let step = 0; step < 116; step += 1) {
    way.push({ x, y });
    const share = step / 116;
    const roll = clamp((share - 0.42) / 0.58) ** 1.4 * TURN * 1.45;
    const angle = 0.55 * Math.sin(share * 11) * (1 - clamp(share * 1.6 - 0.4)) - roll;
    x += Math.sin(angle) * 0.5;
    y -= Math.cos(angle) * 0.5;
  }
  return way;
})();
const curl: Sprite = paintFrames(27, 40, CURL_FRAMES, (picture, frame) => {
  const t = (frame + 1) / CURL_FRAMES;
  const [front, back] = [clamp(t * 1.6), clamp((t - 0.35) / 0.68)];
  for (const [grow, code] of [[0, glowCode('plum', 2)], [-0.9, glowCode('plum', 3)], [-1.6, glowCode('plum', 4)]] as const) {
    curlWay.forEach(({ x, y }, index) => {
      const share = index / curlWay.length;
      if (share < back || share > front) return;
      const wide = 2.5 * Math.sin(Math.PI * clamp((share - back) / Math.max(0.01, front - back))) ** 0.6 * (1 - 0.45 * share);
      if (wide + grow > 0.4) picture.ellipse(x, y, wide + grow, wide + grow, code);
    });
  }
  outline(picture, glowCode('plum', 0));
}, 3);

const SMOKE: Layers = [
  [1.2, glowCode('plum', 0)],
  [0, glowCode('plum', 2)],
  [-1.8, glowCode('plum', 3)],
  [-3.4, glowCode('plum', 4)],
];
const BURST = [glowCode('plum', 0), glowCode('plum', 3), glowCode('gold', 3)] as const;
const blobs = createBlobs();

interface Curl extends Thing {
  readonly x: number;
  readonly mirrored: boolean;
  age: number;
}

/** A comet, and the magic circle that it leaves on the ground. */
export function castHex(stage: Stage, room: HeadRoom, from: Spot, spell: Spell): SpellShow {
  const spot = spotOf(spell);
  const [x, y] = [Math.round(spot.x), Math.round(spot.y + ENEMY_FEET)];
  /** The sign of every enemy in the circle. */
  const caught = new Map<number, Sign>();
  let curls: Curl[] = [];
  let [age, closing, turn] = [0, 0, stage.between(0, TURN)];

  send(stage, 'comet', from, () => ({ x, y: y - 4 }));
  groundLight(stage, { x, y }, RADIUS, 0.3);
  stage.later(FLIGHT, burst);

  function burst(): void {
    flash(stage, { x, y: y - 4 }, 30, 10, BURST, 0.24);
    flash(stage, { x, y: y - 4 }, 17, 5, [glowCode('plum', 1), glowCode('gold', 1), glowCode('gold', 3)], 0.26, 0.05);
    shockRing(stage, { x, y }, RADIUS + 14, 5, [BURST[0], BURST[1]], 0.4);
    stage.spray({ x, y, height: 6 }, { kind: 'plumStar', count: 16, speed: [90, 190], rise: [0, 40], life: [0.5, 0.9] });
    stage.spray({ x, y, height: 6 }, { kind: 'goldStar', count: 10, speed: [60, 150], rise: [10, 60], life: [0.5, 1] });
    const puffs = Array.from({ length: 12 }, (_, index) => ({
      angle: (index / 12) * TURN + stage.between(-0.2, 0.2),
      size: stage.between(3.4, 6),
    }));
    stage.play({
      layer: 'above',
      life: 0.5,
      draw(picture, t) {
        for (const { angle, size } of puffs) {
          const [way, bent] = [8 + (RADIUS - 6) * easeOut(t), angle + t * 0.9];
          blobs.add(x + Math.cos(bent) * way, y + Math.sin(bent) * way - t * 8, size * (1 - t) ** 0.8);
        }
        blobs.draw(picture, SMOKE);
      },
    });
    stage.shake(1.6, 'moment');
  }

  function paintDots(picture: Picture, { xs, ys }: Dots, seen: number, paint: Paint, share?: Float32Array): void {
    for (let index = 0; index < xs.length; index += 1) {
      const [column, line] = [x + (xs[index] ?? 0), y + (ys[index] ?? 0)];
      if (isLeft(column, line, share ? seen * (share[index] ?? 0) : seen)) picture.dot(column, line, paint);
    }
  }

  function paintLine(picture: Picture, start: Spot, end: Spot, down: number, seen: number, paint: Paint): void {
    const steps = Math.ceil(Math.max(Math.abs(end.x - start.x), Math.abs(end.y - start.y)));
    for (let step = 0; step <= steps; step += 1) {
      const column = Math.round(start.x + ((end.x - start.x) * step) / steps);
      const line = Math.round(start.y + ((end.y - start.y) * step) / steps) + down;
      if (isLeft(column, line, seen)) picture.dot(column, line, paint);
    }
  }

  /** A star with five points in one line, and a moon on each of them. */
  function drawStar(picture: Picture, radius: number, seen: number): void {
    const points = Array.from({ length: 5 }, (_, index) => {
      const angle = turn * -0.8 + (index / 5) * TURN;
      return { x: x + Math.cos(angle) * radius, y: y + Math.sin(angle) * radius };
    });
    for (const [down, paint] of [[1, glowCode('plum', 1)], [0, glowCode('plum', 4)]] as const) {
      points.forEach((start, index) => {
        const end = points[(index + 2) % 5];
        if (end) paintLine(picture, start, end, down, seen, paint);
      });
    }
    if (seen > 0.4) for (const point of points) picture.stamp(moon, 0, point.x, point.y);
  }

  function drawCircle(picture: Picture): void {
    if (closing >= CLOSE) return;
    if (age < OPEN) {
      const size = 8 + (RADIUS - 8) * easeOut(age / OPEN);
      picture.ellipse(x, y, size, size, veil);
      ring(picture, x, y, size + 1.5, 4, 1, glowCode('plum', 0));
      ring(picture, x, y, size, 1.6, 1, glowCode('plum', 4));
      return drawStar(picture, size - 5, 1);
    }
    const seen = 1 - clamp(closing / CLOSE);
    paintDots(picture, inside, seen, veil, fade);
    paintDots(picture, band, seen, BAND_PAINT);
    paintDots(picture, edge, seen, glowCode('plum', 0));
    paintDots(picture, outer, seen, glowCode('plum', 4));
    paintDots(picture, inner, seen, glowCode('plum', 3));
    for (let index = 0; index < RUNES; index += 1) {
      const angle = turn + (index / RUNES) * TURN;
      const rune = runes[index % runes.length];
      const far = (RADIUS + BAND) / 2;
      if (rune && seen > 0.3) picture.stamp(rune, 0, x + Math.cos(angle) * far, y + Math.sin(angle) * far);
    }
    drawStar(picture, BAND - 1, seen);
  }

  return {
    get isOver() {
      // The smoke may roll up in peace.
      return closing >= CLOSE && curls.length === 0;
    },
    end() {
      if (closing === 0) closing = 0.001;
    },
    update(seconds: number, { enemies }: SimulationState) {
      age += seconds;
      if (closing > 0) closing += seconds;
      // It spins fast when it opens and when it closes.
      turn += seconds * (0.4 + 9 * (1 - clamp(age / 0.7)) ** 2 + 6 * clamp(closing / CLOSE));
      for (const enemy of enemies) {
        const isIn = closing === 0 && Math.hypot(enemy.x - spell.x, enemy.z - spell.z) <= heroClasses.witch.radius;
        const known = caught.get(enemy.id);
        if (!isIn) {
          if (known) caught.delete(enemy.id);
          continue;
        }
        const top = room.topOf(enemy);
        const shield = known ?? { x: 0, y: 0, size: 0 };
        room.place(shield, top.x, top.y - 5, seconds);
        caught.set(enemy.id, shield);
      }
      for (const id of caught.keys()) if (!enemies.some((enemy) => enemy.id === id)) caught.delete(id);
      for (const one of curls) one.age += seconds;
      curls = curls.filter((one) => one.age < CURL_SECONDS);
      if (age < FLIGHT || closing > 0) return;
      for (let left = stage.often(7, seconds); left > 0; left -= 1) addCurl();
      for (let left = stage.often(12, seconds); left > 0; left -= 1) {
        const angle = stage.between(0, TURN);
        const far = (RADIUS - 4) * stage.between(0.6, 1);
        stage.throwOne(stage.between(0, 1) < 0.6 ? 'goldStar' : 'plumStar', {
          x: x + Math.cos(angle) * far,
          y: y + Math.sin(angle) * far,
          rise: 45,
          life: stage.between(0.6, 1.1),
        });
      }
    },
    drawBelow: drawCircle,
    things: () => curls,
    drawAbove(picture) {
      // At night, everything inside keeps the colours of the day.
      const size = (RADIUS + 6) * easeOut(clamp(age / OPEN)) * (1 - clamp(closing / CLOSE));
      if (size > 2) picture.glow(x, y - 6, size, size, glowing);
      for (const { x: left, y: top, size: pop } of caught.values()) {
        if (pop > 0.2) picture.stamp(sign, age * 3, left, top - Math.max(0, Math.sin(age * 5)), { stretch: [pop, pop] });
      }
    },
  };

  function addCurl(): void {
    const angle = -stage.between(-0.25, Math.PI + 0.25);
    const [across, down] = [Math.cos(angle) * (RADIUS - 3), Math.sin(angle) * (RADIUS - 3)];
    const place = { x: spell.x + across / TILE, z: spell.z + down / TILE };
    // Not on the path and not from the front of the circle, where it would hide the enemies.
    if (distanceBetween(place, path.nearest(place.x, place.z)) < 1.1) return;
    const [left, foot] = [x + across, y + down];
    const one: Curl = {
      x: left,
      y: foot,
      mirrored: left > x,
      age: 0,
      draw: (picture) =>
        picture.stamp(curl, Math.min(CURL_FRAMES - 1, (one.age / CURL_SECONDS) * CURL_FRAMES), left, foot - one.age * 6, {
          mirrored: one.mirrored,
        }),
    };
    curls.push(one);
  }
}
