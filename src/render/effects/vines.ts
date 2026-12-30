import { colorCode, glowCode } from '../palette';
import type { Picture } from '../picture';
import type { Sprite } from '../sprites';
import { letters, outline, paintFrames } from './art';

/** A vine that grows out of the ground along a curve. */
interface Shape {
  readonly length: number;
  /** Radius where it leaves the ground. */
  readonly radius: number;
  /** Pixels that it reaches to the side of its root. Angles run from pointing up. */
  readonly lean: number;
  /** How far it turns on its way, and how much more towards the end. */
  readonly turn: number;
  readonly curl: number;
  /** Share of its length that is a pale thorn. */
  readonly tip: number;
  /** Small thorns along its sides. */
  readonly spikes: number;
  readonly rose?: boolean;
}

const shapes = {
  /** A stout claw. */
  claw: { length: 15, radius: 2.9, lean: -0.5, turn: 0.9, curl: 0, tip: 0.5, spikes: 0 },
  bigClaw: { length: 25, radius: 4.2, lean: -0.55, turn: 1.15, curl: 0, tip: 0.42, spikes: 2 },
  tendril: { length: 31, radius: 2.7, lean: -0.55, turn: 0.7, curl: 3.4, tip: 0.1, spikes: 3 },
  roseVine: { length: 46, radius: 3.6, lean: -0.6, turn: 0.8, curl: 2.6, tip: 0, spikes: 5, rose: true },
} as const satisfies Record<string, Shape>;

export type VineShape = keyof typeof shapes;

interface Tones {
  readonly edge: number;
  readonly dark: number;
  readonly body: number;
  readonly light: number;
  readonly tip: number;
  readonly tipShade: number;
}

const tones = {
  green: {
    edge: colorCode('line', 0),
    dark: colorCode('leaf', 1),
    body: colorCode('leaf', 2),
    light: colorCode('leaf', 4),
    tip: colorCode('bone', 2),
    tipShade: colorCode('bone', 1),
  },
  charred: {
    edge: glowCode('blood', 0),
    dark: colorCode('plum', 0),
    body: colorCode('plum', 1),
    light: glowCode('fox', 2),
    tip: glowCode('gold', 2),
    tipShade: glowCode('fox', 2),
  },
  moonlit: {
    edge: glowCode('blue', 0),
    dark: glowCode('blue', 1),
    body: glowCode('blue', 2),
    light: glowCode('blue', 3),
    tip: glowCode('gold', 3),
    tipShade: glowCode('plum', 4),
  },
} as const satisfies Record<string, Tones>;

export type VineTones = keyof typeof tones;

const ROSE_COLORS = { d: colorCode('plum', 1), m: colorCode('plum', 2), l: colorCode('plum', 3), h: colorCode('plum', 4) };
const rose = letters(
  [
    '..../..mm/.mllm/..mm',
    '..mmm/.mlhlm/.mhdlm/.mlllm/..mmm',
    '..lhhhl/.lhmmmhl/lhmdddmhl/lmdhhmdml/lmdhmdmml/mlmddmllm/.mllllmm/..mmmmm',
  ],
  ROSE_COLORS,
  colorCode('line', 0),
);

export const VINE_FRAMES = 8;

function drawVine(picture: Picture, shape: Shape, colors: Tones, grown: number): void {
  const { length, radius, lean, turn, curl, tip, spikes, rose: hasRose } = shape;
  const reach = length * grown;
  const spots: { x: number; y: number; size: number; angle: number; share: number }[] = [];
  let [x, y] = [0, 1];
  for (let way = 0; way <= reach; way += 0.5) {
    const share = way / length;
    const angle = lean + turn * share + curl * share ** 3;
    // The tip is always thin, however far it has grown.
    const size = Math.max(0.55, radius * (1 - way / Math.max(1, reach)) ** 0.62);
    spots.push({ x, y, size: Math.min(size, radius), angle, share });
    x += Math.sin(angle) * 0.5;
    y -= Math.cos(angle) * 0.5;
  }
  const isPale = (index: number): boolean => index / spots.length > 1 - tip;
  spots.forEach((spot, index) => picture.ellipse(
    spot.x,
    spot.y,
    spot.size,
    spot.size,
    isPale(index) ? colors.tipShade : colors.dark,
  ));
  spots.forEach((spot, index) => {
    const size = spot.size - 0.7;
    if (size > 0.3) picture.ellipse(spot.x - 0.6, spot.y - 0.4, size, size, isPale(index) ? colors.tip : colors.body);
  });
  spots.forEach((spot, index) => {
    if (!isPale(index) && spot.size > 1.5 && index % 7 < 5) picture.dot(spot.x - spot.size * 0.5, spot.y, colors.light);
  });
  for (let spike = 1; spike <= spikes; spike += 1) {
    const spot = spots.find(({ share }) => share >= (spike - 0.3) / (spikes + 0.6));
    if (!spot || spot.size < 1.2) continue;
    const side = spike % 2 === 0 ? 1 : -1;
    const [outX, outY] = [Math.cos(spot.angle) * side, Math.sin(spot.angle) * side - 0.35];
    const [x, y] = [spot.x + outX * spot.size, spot.y + outY * spot.size];
    picture.box(x - 0.5, y - 0.5, 2, 2, colors.tipShade);
    for (const far of [1, 2, 3]) picture.dot(x + outX * far, y + outY * far, colors.tip);
  }
  outline(picture, colors.edge);
  const end = spots.at(-1);
  if (hasRose && end && grown > 0.5) picture.stamp(rose, grown > 0.95 ? 2 : grown > 0.75 ? 1 : 0, end.x, end.y);
}

const grownVines = new Map<string, Sprite>();

/** A vine in all steps of its growth. */
export function vineOf(shape: VineShape, color: VineTones): Sprite {
  const key = `${shape} ${color}`;
  const known = grownVines.get(key);
  if (known) return known;
  const { length } = shapes[shape];
  const sprite = paintFrames(Math.round(length * 1.5) + 14, length + 12, VINE_FRAMES, (picture, frame) => {
    drawVine(picture, shapes[shape], tones[color], (frame + 1) / VINE_FRAMES);
  }, 4);
  grownVines.set(key, sprite);
  return sprite;
}

/** A piece of vine that comes out of the ground and goes back in. */
export const humps: Readonly<Record<VineTones, Sprite>> = {
  green: hump(tones.green),
  charred: hump(tones.charred),
  moonlit: hump(tones.moonlit),
};

function hump({ edge, dark, body, light, tip }: Tones): Sprite {
  return paintFrames(19, 14, 4, (picture, frame) => {
    const tall = [2, 5, 7.5, 6.5][frame] ?? 0;
    for (const [thick, code] of [[2.2, dark], [1.4, body]] as const) {
      for (let across = -5; across <= 5; across += 0.5) {
        picture.ellipse(across, 1 - tall * Math.sqrt(1 - (across / 5.4) ** 2), thick, thick, code);
      }
    }
    for (const across of [-3, -1, 0, 1]) picture.dot(across, -tall, light);
    outline(picture, edge);
    picture.box(-1, -tall - 4, 1, 2, tip);
    picture.box(picture.left, 1, 19, 4, 255);
  }, 4);
}
