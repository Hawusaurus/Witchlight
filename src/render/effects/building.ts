import { type Element, HIGHEST_LEVEL, type Part, type Tower, towers } from '../../sim';
import { colorCode, glowCode, glowing, onlyColor } from '../palette';
import type { Spot, TowerPlaces } from '../places';
import type { Sprites } from '../sprites';
import { flash, groundLight, shockRing } from './hits';
import type { ParticleKind } from './particles';
import { clamp, createBlobs, easeOut, type Layers, TURN } from './shapes';
import type { Spray, Stage } from './stage';

interface ElementLook {
  readonly tones: readonly [edge: number, body: number, core: number];
  readonly star: ParticleKind;
  readonly bit: ParticleKind;
}
const elements: Readonly<Record<Element, ElementLook>> = {
  sun: { tones: [glowCode('fox', 1), glowCode('gold', 1), glowCode('gold', 3)], star: 'goldStar', bit: 'spark' },
  nature: { tones: [glowCode('leaf', 1), glowCode('grass', 4), glowCode('grass', 5)], star: 'mintStar', bit: 'leaf' },
  moon: { tones: [glowCode('blue', 0), glowCode('blue', 3), glowCode('gold', 3)], star: 'silverStar', bit: 'blueStar' },
};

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

/** Both old towers turn into light, are pulled together and burst into the new one. */
export function mergeTowers(
  stage: Stage,
  places: TowerPlaces,
  sprites: Sprites,
  parts: readonly [Tower, Tower],
  tower: Tower,
): void {
  const foot = places.footOf(tower);
  const middle = { x: foot.x, y: foot.y - 18 };
  const looks = parts.map(({ kind }) => elements[towers[kind].parts[0] ?? 'sun']);
  parts.forEach((part, index) => {
    const start = places.footOf(part);
    const look = looks[index];
    if (!look) return;
    const [body, core] = [onlyColor(look.tones[1]), onlyColor(look.tones[2])];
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
        picture.stamp(sprites[part.kind], 0, x, y, { recolor: t < 0.3 ? core : body, stretch });
      },
    });
  });
  stage.play({
    layer: 'above',
    life: 1,
    draw: (picture, t) => picture.glow(middle.x, middle.y, 44 * (1 - t ** 3), 40 * (1 - t ** 3), glowing),
  });
  stage.later(PULL - 0.02, () => reward(stage, foot, middle, looks));
}

/** A part gets its next level: light in its colour runs up the tower. The last level shines the most. */
export function upgradePart(stage: Stage, places: TowerPlaces, tower: Tower, { element, level }: Part): void {
  const foot = places.footOf(tower);
  const { tones, star, bit } = elements[element];
  const share = (level - 1) / (HIGHEST_LEVEL - 1);
  groundLight(stage, foot, 26 + share * 14, 0.5);
  lightPillar(stage, foot, tones, tones, 7 + share * 6);
  shockRing(stage, foot, 24 + share * 14, 4 + share * 2, [tones[0], tones[1]], 0.45);
  shockRing(stage, foot, 18 + share * 12, 3, [tones[1], tones[2]], 0.45, 0.12);
  if (level === HIGHEST_LEVEL) flash(stage, { x: foot.x, y: foot.y - 18 }, 26, 8, tones, 0.26);
  const spot = { ...foot, height: 14 };
  const count = Math.round(6 + share * 8);
  stage.spray(spot, { kind: star, count, speed: [50, 110], rise: [40, 110], life: [0.5, 1], spread: 8 });
  stage.spray(spot, { kind: bit, count, speed: [30, 80], rise: [90, 150], life: [0.6, 1.1], spread: 10 });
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

/** The flash of a merge, with rings and stars in the colours of both elements. */
function reward(stage: Stage, foot: Spot, middle: Spot, looks: readonly ElementLook[]): void {
  const [first, second = first] = looks;
  if (!first || !second) return;
  groundLight(stage, foot, 52, 0.7);
  lightPillar(stage, foot, first.tones, second.tones);
  flash(stage, middle, 34, 8, first.tones, 0.3);
  flash(stage, middle, 24, 8, second.tones, 0.3, 0.07);
  shockRing(stage, foot, 48, 7, [first.tones[0], first.tones[1]], 0.5);
  shockRing(stage, foot, 36, 6, [second.tones[0], second.tones[1]], 0.55, 0.12);
  dustRing(stage, foot, 30, 0);
  for (const { star, bit } of [first, second]) {
    stage.spray({ ...foot, height: 18 }, {
      kind: star,
      count: 10,
      speed: [90, 170],
      rise: [10, 70],
      life: [0.6, 1.1],
      spread: 8,
    });
    stage.spray({ ...foot, height: 18 }, {
      kind: bit,
      count: 9,
      speed: [50, 110],
      rise: [90, 170],
      life: [0.8, 1.3],
      spread: 14,
    });
  }
  stage.play({
    layer: 'above',
    life: 1.1,
    update(seconds, t) {
      for (let left = stage.often(26 * (1 - t), seconds); left > 0; left -= 1) {
        const { star } = stage.between(0, 1) < 0.5 ? first : second;
        stage.throwOne(star, {
          x: foot.x + stage.between(-20, 20),
          y: foot.y,
          height: stage.between(0, 26),
          rise: 60,
          life: stage.between(0.5, 0.9),
        });
      }
    },
  });
  stage.shake(2.2, 'moment');
}

/** Light that stands on the ground and gets thinner. */
function lightPillar(
  stage: Stage,
  { x, y }: Spot,
  [edge, body]: ElementLook['tones'],
  [, other]: ElementLook['tones'],
  width = 15,
): void {
  stage.play({
    layer: 'above',
    life: 0.34,
    draw(picture, t) {
      const half = width * (1 - t) ** 1.5;
      const tall = 74 * easeOut(clamp(t * 3));
      for (const [share, paint] of [[1, edge], [0.86, body], [0.55, other], [0.3, glowCode('gold', 3)]] as const) {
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
