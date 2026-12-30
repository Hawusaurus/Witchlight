import { colorCode, glowCode } from '../palette';
import type { Picture } from '../picture';
import type { Spot } from '../places';
import type { Sprite } from '../sprites';
import { letters, outline, paintFrames } from './art';
import { arrowHead } from './shapes';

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
  /** Its thorns are short and thick. */
  readonly stout?: boolean;
  readonly rose?: boolean;
}

const shapes = {
  /** A stout claw. */
  claw: { length: 15, radius: 2.9, lean: -0.5, turn: 0.9, curl: 0, tip: 0.5, spikes: 0 },
  bigClaw: { length: 25, radius: 4.2, lean: -0.55, turn: 1.15, curl: 0, tip: 0.42, spikes: 2 },
  tendril: { length: 31, radius: 2.7, lean: -0.55, turn: 0.7, curl: 3.4, tip: 0.1, spikes: 3 },
  roseVine: { length: 46, radius: 3.6, lean: -0.6, turn: 0.8, curl: 2.6, tip: 0, spikes: 5, rose: true },
  /** The roots of a druid are stouter than the thorns of a tower. */
  stub: { length: 16, radius: 4, lean: -0.6, turn: 1.3, curl: 0, tip: 0.34, spikes: 0, stout: true },
  hook: { length: 26, radius: 4.6, lean: -0.75, turn: 1.9, curl: 0.9, tip: 0.22, spikes: 2, stout: true },
  spiral: { length: 36, radius: 4.6, lean: -0.9, turn: 1.4, curl: 4.8, tip: 0.06, spikes: 3, stout: true },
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
  root: {
    edge: colorCode('line', 0),
    dark: colorCode('wood', 1),
    body: colorCode('wood', 2),
    light: colorCode('wood', 4),
    tip: colorCode('bone', 2),
    tipShade: colorCode('bone', 1),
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

/** A place on a vine. */
interface VineSpot {
  readonly x: number;
  readonly y: number;
  readonly size: number;
  readonly angle: number;
  /** Share of its length. */
  readonly share: number;
}

/** `bend` leans it to the side, more and more towards its end. Returns the places it runs through. */
function drawVine(picture: Picture, shape: Shape, colors: Tones, grown: number, bend = 0): readonly VineSpot[] {
  const { length, radius, lean, turn, curl, tip, spikes, stout, rose: hasRose } = shape;
  const reach = length * grown;
  const spots: VineSpot[] = [];
  let [x, y] = [0, 1];
  for (let way = 0; way <= reach; way += 0.5) {
    const share = way / length;
    const angle = lean + turn * share + curl * share ** 3 + bend * share;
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
    if (stout) {
      const angle = Math.atan2(outY, outX);
      arrowHead(picture, x + outX * 4, y + outY * 4, angle, 5.5, 2.6, colors.tipShade);
      arrowHead(picture, x + outX * 3.4 - 0.4, y + outY * 3.4 - 0.6, angle, 4, 1.4, colors.tip);
      continue;
    }
    picture.box(x - 0.5, y - 0.5, 2, 2, colors.tipShade);
    for (const far of [1, 2, 3]) picture.dot(x + outX * far, y + outY * far, colors.tip);
  }
  outline(picture, colors.edge);
  const end = spots.at(-1);
  if (hasRose && end && grown > 0.5) picture.stamp(rose, grown > 0.95 ? 2 : grown > 0.75 ? 1 : 0, end.x, end.y);
  return spots;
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

/** A vine that goes on moving after it has grown, and the places on it where something can bloom. */
export interface LivingVine {
  /** First the steps of its growth, then the ones of its swaying. */
  readonly sprite: Sprite;
  /** For every frame: where the shares of its length are. */
  readonly buds: readonly (readonly Spot[])[];
}

export const SWAY_FRAMES = 8;
const livingVines = new Map<string, LivingVine>();

export function livingVineOf(shape: VineShape, color: VineTones, shares: readonly number[]): LivingVine {
  const key = `${shape} ${color} ${shares.join()}`;
  const known = livingVines.get(key);
  if (known) return known;
  const { length } = shapes[shape];
  const buds: Spot[][] = [];
  const sprite = paintFrames(Math.round(length * 1.6) + 16, length + 14, VINE_FRAMES + SWAY_FRAMES, (picture, frame) => {
    const sway = Math.max(0, frame - VINE_FRAMES + 1);
    const bend = sway > 0 ? 0.24 * Math.sin((sway / SWAY_FRAMES) * Math.PI * 2) : 0;
    const spots = drawVine(picture, shapes[shape], tones[color], Math.min(1, (frame + 1) / VINE_FRAMES), bend);
    buds.push(shares.map((share) => {
      const { x = 0, y = 0 } = spots.find((spot) => spot.share >= share) ?? {};
      return { x, y };
    }));
  }, 4);
  const vine = { sprite, buds };
  livingVines.set(key, vine);
  return vine;
}

/** A piece of vine that comes out of the ground and goes back in. */
export const humps = {
  green: hump(tones.green),
  charred: hump(tones.charred),
  moonlit: hump(tones.moonlit),
} as const;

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
