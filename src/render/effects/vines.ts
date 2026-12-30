import type { TowerKind } from '../../sim';
import { colorCode, EMPTY, glowCode } from '../palette';
import type { Picture } from '../picture';
import type { Spot } from '../places';
import type { Sprite } from '../sprites';
import { letters, outline, paintFrames } from './art';
import { countOf } from './kinds';
import { arrowHead, once, TURN } from './shapes';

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
  /** All of its thorns are on the side that it bends to, like the teeth of a jaw. */
  readonly bites?: boolean;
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
  /** One half of a mouth that closes over an enemy. */
  jaw: { length: 46, radius: 5, lean: -0.75, turn: 1.5, curl: 1.2, tip: 0.14, spikes: 4, stout: true, bites: true },
  fang: { length: 20, radius: 4.4, lean: -0.35, turn: 1.1, curl: 0, tip: 0.5, spikes: 0 },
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
  /** Of all three elements. */
  twilight: {
    edge: glowCode('dusk', 0),
    dark: glowCode('plum', 0),
    body: glowCode('plum', 1),
    light: glowCode('pink', 0),
    tip: glowCode('gold', 2),
    tipShade: glowCode('gold', 0),
  },
  /** Old wood with moss on it. */
  mossy: {
    edge: colorCode('line', 0),
    dark: colorCode('wood', 0),
    body: colorCode('wood', 2),
    light: colorCode('grass', 4),
    tip: colorCode('bone', 2),
    tipShade: colorCode('bone', 1),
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

/** The colours of the vines of a tower. The other elements in it change them. */
export function coatOf(kind: TowerKind): VineTones {
  const [suns, natures, moons] = [countOf(kind, 'sun'), countOf(kind, 'nature'), countOf(kind, 'moon')];
  if (suns > 0) return moons > 0 ? 'twilight' : 'charred';
  if (moons > 0) return 'moonlit';
  return natures > 3 ? 'mossy' : 'green';
}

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
  const { length, radius, lean, turn, curl, tip, spikes, stout, bites, rose: hasRose } = shape;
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
    const side = bites || spike % 2 === 0 ? 1 : -1;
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

const grownVines = once((key: `${VineShape} ${VineTones}`): Sprite => {
  const [shape, color] = key.split(' ') as [VineShape, VineTones];
  const { length } = shapes[shape];
  return paintFrames(Math.round(length * 1.5) + 14, length + 12, VINE_FRAMES, (picture, frame) => {
    drawVine(picture, shapes[shape], tones[color], (frame + 1) / VINE_FRAMES);
  }, 4);
});
/** A vine in all steps of its growth. */
export const vineOf = (shape: VineShape, color: VineTones): Sprite => grownVines(`${shape} ${color}`);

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
export const humpOf = once((color: VineTones): Sprite => {
  const { edge, dark, body, light, tip } = tones[color];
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
    picture.box(picture.left, 1, 19, 4, EMPTY);
  }, 4);
});

/** A thick root that comes out of the ground and dives back in. */
const archOf = once((color: VineTones): Sprite => {
  const { edge, dark, body, light, tip, tipShade } = tones[color];
  return paintFrames(35, 21, 5, (picture, frame) => {
    const tall = [2, 5, 9, 12, 11][frame] ?? 0;
    for (const [thick, shift, code] of [[3, 0, dark], [2.1, 0.7, body], [0.8, 1.7, light]] as const) {
      for (let across = -10; across <= 10; across += 0.4) {
        const up = Math.sqrt(1 - (across / 10.6) ** 2);
        const wide = thick * (0.75 + 0.25 * up);
        picture.ellipse(across - shift * 0.3, 2 - tall * up - shift, wide, wide, code);
      }
    }
    if (frame > 2) {
      arrowHead(picture, -8, -tall - 3, -2.1, 6, 2.2, tipShade);
      arrowHead(picture, 6, -tall - 4, -1.2, 6, 2.2, tip);
    }
    outline(picture, edge);
    // What is below the ground is not seen.
    picture.box(picture.left, 2, 35, 4, EMPTY);
  }, 5);
});

/** `out` tells how far it is out of the ground, from 0 to 1. */
export function drawArch(picture: Picture, color: VineTones, x: number, y: number, out: number): void {
  for (const side of [-10, 10]) picture.ellipse(x + side, y + 1, 5, 2, colorCode('wood', 0));
  picture.stamp(archOf(color), Math.min(4, out * 5), x, y);
}

export const COIL_FRAMES = 6;
const FEET_WIDTH = 12;

/** A vine that winds around the feet of an enemy. Its front and its back are drawn on their own. */
export const coilOf = once((color: VineTones): { readonly front: Sprite; readonly back: Sprite } => {
  const { edge, dark, body, light, tip, tipShade } = tones[color];
  const spotAt = (share: number): readonly [x: number, y: number, isFront: boolean] => {
    const angle = 0.5 + share * TURN * 1.85;
    const x = Math.cos(angle) * FEET_WIDTH * (1.08 - share * 0.2);
    return [x, 1 - share * 10 + Math.sin(angle) * 3.6, Math.sin(angle) > -0.12];
  };
  const half = (wantsFront: boolean): Sprite =>
    paintFrames(37, 27, COIL_FRAMES, (picture, frame) => {
      const reach = (frame + 1) / COIL_FRAMES;
      for (const [grow, shift, code] of [[0, 0, dark], [-0.8, 0.5, body], [-1.7, 0.9, light]] as const) {
        for (let share = 0; share <= reach; share += 0.006) {
          const [x, y, isFront] = spotAt(share);
          const wide = 2.9 * Math.max(0.3, 1 - share / reach) ** 0.45 + grow;
          if (isFront === wantsFront && wide > 0.3) picture.ellipse(x - shift * 0.6, y - shift, wide, wide, code);
        }
      }
      outline(picture, edge);
      for (let spike = 1; spike < 7; spike += 1) {
        const [x, y, isFront] = spotAt(spike / 7);
        if (spike / 7 > reach - 0.1 || isFront !== wantsFront) continue;
        const side = x < 0 ? -1 : 1;
        picture.box(x + side * 2, y - 3, 2, 2, tipShade);
        picture.dot(x + side * 4, y - 4, tip);
      }
    }, 6);
  return { front: half(true), back: half(false) };
});
