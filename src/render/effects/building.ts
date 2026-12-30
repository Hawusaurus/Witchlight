import { type Element, HIGHEST_LEVEL, type Part, type Tower, towers } from '../../sim';
import { colorCode, glowCode, glowing, lighter, onlyColor } from '../palette';
import type { Paint } from '../picture';
import type { Spot, TowerPlaces } from '../places';
import type { Sprites } from '../sprites';
import { elementTones, flash, groundLight, shockRing, type Tones } from './flashes';
import type { ParticleKind } from './particles';
import { clamp, createBlobs, easeOut, type Layers, once, star, TURN } from './shapes';
import type { Spray, Stage } from './stage';

interface ElementLook {
  readonly tones: Tones;
  readonly star: ParticleKind;
  readonly bit: ParticleKind;
}
const elements: Readonly<Record<Element, ElementLook>> = {
  sun: { tones: elementTones.sun, star: 'goldStar', bit: 'spark' },
  nature: { tones: elementTones.nature, star: 'mintStar', bit: 'leaf' },
  moon: { tones: elementTones.moon, star: 'silverStar', bit: 'blueStar' },
};
/** Turns a tower into light of its elements. */
const lightOf = once((element: Element) => elementTones[element].slice(1).map(onlyColor));

const DUST: Layers = [
  [1, colorCode('dirt', 1)],
  [0, colorCode('dirt', 3)],
  [-1.4, colorCode('dirt', 4)],
];
const blobs = createBlobs();

/** A ring of dust that rolls outwards over the ground. */
function dustRing(stage: Stage, { x, y }: Spot, radius: number, delay: number): void {
  const puffs = Array.from(
    { length: 11 },
    (_, index) => ({ angle: (index / 11) * TURN + stage.between(-0.2, 0.2), size: stage.between(2.6, 4.4) }),
  );
  stage.play({
    layer: 'among',
    y: y + 1,
    life: 0.45,
    delay,
    draw(picture, t) {
      const way = 5 + (radius - 5) * easeOut(t);
      for (const { angle, size } of puffs) {
        blobs.add(x + Math.cos(angle) * way, y + Math.sin(angle) * way * 0.5 - t * 3, size * (1 - t * t));
      }
      blobs.draw(picture, DUST);
    },
  });
}

/** A new tower lands in a ring of dust. */
export function placeTower(stage: Stage, places: TowerPlaces, tower: Tower): void {
  const foot = places.footOf(tower);
  dustRing(stage, foot, 22, 0.05);
  const [element = 'sun'] = towers[tower.kind].parts;
  const { star, tones } = elements[element];
  shockRing(stage, foot, 26, 3, [tones[0], tones[1]], 0.35, 0.05);
  stage.spray(foot, { kind: 'leaf', count: 6, speed: [40, 80], rise: [60, 110], life: [0.7, 1.2] });
  const twinkle: Spray = { kind: star, count: 8, speed: [60, 90], rise: [0, 40], life: [0.4, 0.7], spread: 6 };
  stage.later(0.22, () => stage.spray({ ...foot, height: 20 }, twinkle));
}

/** Seconds until the light of both towers meets. */
export const PULL = 0.24;

/** How much more a tower shows than a pair, for every further part. */
const moreOf = ({ parts }: Tower): number => Math.max(0, parts.length - 2);
/** The middle of a tower. */
const middleOf = (tower: Tower, { x, y }: Spot): Spot => ({ x, y: y - 18 - moreOf(tower) * 4 });

/** Both old towers turn into light, are pulled together and burst into the new one. */
export function mergeTowers(
  stage: Stage,
  places: TowerPlaces,
  sprites: Sprites,
  parts: readonly [Tower, Tower],
  tower: Tower,
): void {
  const foot = places.footOf(tower);
  const middle = middleOf(tower, foot);
  const more = moreOf(tower);
  for (const part of parts) {
    const start = places.footOf(part);
    const own = towers[part.kind].parts;
    stage.play({
      layer: 'above',
      life: PULL,
      draw(picture, t) {
        const pull = t * t;
        const [x, y] = [
          start.x + (middle.x - start.x) * pull,
          start.y + (middle.y + 8 - start.y) * pull - Math.sin(Math.PI * t) * 9,
        ];
        const stretch = [1 - 0.65 * pull, 1 + 0.35 * Math.sin(Math.PI * t) - 0.6 * pull] as const;
        // All of its elements shine up, one after another.
        const [body, core] = lightOf(own[Math.min(own.length - 1, Math.floor(t * own.length))] ?? 'sun');
        picture.stamp(sprites[part.kind], 0, x, y, { recolor: t < 0.3 ? core : body, stretch });
      },
    });
  }
  const shine = 44 + more * 12;
  stage.play({
    layer: 'above',
    life: 1 + more * 0.2,
    draw: (picture, t) => picture.glow(middle.x, middle.y, shine * (1 - t ** 3), shine * 0.9 * (1 - t ** 3), glowing),
  });
  stage.later(PULL - 0.02, () => reward(stage, tower, foot, middle));
}

/** A part gets its next level: light in its colour runs up the tower. The last level shines the most. */
export function upgradePart(stage: Stage, places: TowerPlaces, tower: Tower, { element, level }: Part): void {
  const foot = places.footOf(tower);
  const { tones, star, bit } = elements[element];
  const share = (level - 1) / (HIGHEST_LEVEL - 1);
  const size = 1 + moreOf(tower) * 0.16;
  groundLight(stage, foot, (26 + share * 14) * size, 0.5);
  lightPillar(stage, foot, [tones], (7 + share * 6) * size, 74 * size);
  shockRing(stage, foot, (24 + share * 14) * size, 4 + share * 2, [tones[0], tones[1]], 0.45);
  shockRing(stage, foot, (18 + share * 12) * size, 3, [tones[1], tones[2]], 0.45, 0.12);
  if (level === HIGHEST_LEVEL) flash(stage, middleOf(tower, foot), 26 * size, 8, tones, 0.26);
  const spot = { ...foot, height: 14 * size };
  const count = Math.round((6 + share * 8) * size);
  const spread = 8 * size;
  stage.spray(spot, { kind: star, count, speed: [50, 110], rise: [40, 110], life: [0.5, 1], spread });
  stage.spray(spot, { kind: bit, count, speed: [30, 80], rise: [90, 150], life: [0.6, 1.1], spread: spread + 2 });
  if (level === HIGHEST_LEVEL) stage.shake(1.4, 'moment');
}

/** Parts at the highest level lose a star of their element now and then. */
export function shimmer(stage: Stage, places: TowerPlaces, tower: Tower, seconds: number): void {
  for (const { element, level } of tower.parts) {
    if (level < HIGHEST_LEVEL || stage.often(2, seconds) === 0) continue;
    const { x, y } = places.footOf(tower);
    const wide = 5 + tower.squares.length * 5;
    stage.throwOne(elements[element].star, {
      x: x + stage.between(-wide, wide),
      y: y + 2,
      height: stage.between(4, 14 + tower.squares.length * 10),
      rise: 22,
      life: stage.between(0.5, 0.9),
    });
  }
}

/** The flash of a merge, with a ring, rays and stars for every part of the new tower. */
function reward(stage: Stage, tower: Tower, foot: Spot, middle: Spot): void {
  const { parts } = towers[tower.kind];
  const looks = parts.map((element) => elements[element]);
  const more = moreOf(tower);
  const size = 1 + more * 0.26;
  groundLight(stage, foot, 52 * size, 0.7);
  lightPillar(stage, foot, looks.map(({ tones }) => tones), 15 * size, 74 * size, 0.34 + more * 0.12);
  looks.forEach(({ tones }, index) => {
    flash(stage, middle, (34 - index * (10 - more * 2)) * size, 8, tones, 0.3, index * 0.07);
    shockRing(stage, foot, (48 - index * (12 - more * 3)) * size, 7 - index, [tones[0], tones[1]], 0.5 + index * 0.05, index * 0.12);
  });
  dustRing(stage, foot, 30 * size, 0);
  // Every element once, however many parts it has.
  for (const { star, bit } of new Set(looks)) {
    const spot = { ...foot, height: 18 * size };
    stage.spray(spot, { kind: star, count: 10, speed: [90, 170 * size], rise: [10, 70], life: [0.6, 1.1], spread: 8 });
    stage.spray(spot, { kind: bit, count: 9, speed: [50, 110 * size], rise: [90, 170], life: [0.8, 1.3], spread: 14 });
  }
  if (more > 0) {
    dance(stage, foot, looks, size);
    raysOnGround(stage, foot, 58 * size);
  }
  const wide = 20 * size;
  stage.play({
    layer: 'above',
    life: 1.1 + more * 0.3,
    update(seconds, t) {
      for (let left = stage.often(26 * size * (1 - t), seconds); left > 0; left -= 1) {
        const look = looks[Math.floor(stage.between(0, looks.length))];
        if (look) stage.throwOne(look.star, {
          x: foot.x + stage.between(-wide, wide),
          y: foot.y,
          height: stage.between(0, 26 * size),
          rise: 60,
          life: stage.between(0.5, 0.9),
        });
      }
    },
  });
  stage.shake(2.2 + more * 0.4, 'moment');
}

/** Seconds that the lights of all parts dance around their new tower. */
const DANCE = 0.85;
const TRAIL = 9;

/** One light for every part winds up around the new tower, and all of them burst above it. */
function dance(stage: Stage, { x, y }: Spot, looks: readonly ElementLook[], size: number): void {
  const [wide, tall] = [24 * size, 46 * size];
  const placeOn = (share: number, index: number): Spot & { readonly depth: number } => {
    const angle = (index / looks.length + share * 1.6) * TURN;
    const far = wide * Math.sin(Math.PI * (0.22 + 0.78 * share)) ** 0.7;
    return { x: x + Math.cos(angle) * far, y: y - 4 - tall * share + Math.sin(angle) * far * 0.4, depth: Math.sin(angle) };
  };
  // The ones behind the tower are drawn before it.
  for (const side of [-1, 1]) {
    stage.play({
      layer: 'among',
      y: y + side,
      life: DANCE,
      draw(picture, t) {
        looks.forEach(({ tones }, index) => {
          for (let part = TRAIL; part >= 0; part -= 1) {
            const share = t - part * 0.018;
            if (share < 0) continue;
            const spot = placeOn(share, index);
            if (spot.depth >= 0 === side > 0) blobs.add(spot.x, spot.y, (part === 0 ? 4.6 : 3.8 * (1 - part / TRAIL)) * size);
          }
          blobs.draw(picture, [[1, tones[0]], [-0.4, tones[1]], [-2, tones[2]]]);
        });
      },
    });
  }
  const top = { x, y: y - 4 - tall };
  looks.forEach(({ tones, star }, index) => {
    stage.later(DANCE + index * 0.06, () => {
      flash(stage, top, (26 - index * 4) * size, 8, tones, 0.26);
      stage.spray({ x, y, height: y - top.y }, { kind: star, count: 8, speed: [70, 150], rise: [-20, 60], life: [0.6, 1.1] });
    });
  });
}

/** Rays of light that turn on the ground for a moment. */
function raysOnGround(stage: Stage, { x, y }: Spot, radius: number): void {
  stage.play({
    layer: 'below',
    life: 1.3,
    draw(picture, t, age) {
      const size = radius * easeOut(clamp(t * 4)) * Math.min(1, (1 - t) * 3);
      if (size > 8) star(picture, x, y, 10, size, size * 0.3, age * 0.9, lighter);
    },
  });
}

/** Light in the colours of these elements, from the outside in. It stands on the ground and gets thinner. */
function lightPillar(stage: Stage, { x, y }: Spot, colors: readonly Tones[], width: number, height: number, life = 0.34): void {
  const [first] = colors;
  if (!first) return;
  const bodies = colors.length > 1 ? colors.map(([, body]) => body) : [first[1], first[1]];
  const layers: readonly (readonly [share: number, paint: Paint])[] = [
    [1, first[0]],
    ...bodies.map((body, index) => [0.86 - (0.31 * index) / (bodies.length - 1), body] as const),
    [0.3, glowCode('gold', 3)],
  ];
  stage.play({
    layer: 'above',
    life,
    draw(picture, t) {
      const half = width * (1 - t) ** 1.5;
      const tall = height * easeOut(clamp(t * 3));
      for (const [share, paint] of layers) {
        const wide = Math.max(0, half * share);
        if (wide < 0.5) continue;
        for (let up = 0; up < tall; up += 1) {
          const narrow = wide * (1 - (up / tall) ** 3);
          picture.box(x - narrow, y - up, narrow * 2, 1, paint);
        }
        picture.ellipse(x, y, wide, wide * 0.45, paint);
      }
    },
  });
}
