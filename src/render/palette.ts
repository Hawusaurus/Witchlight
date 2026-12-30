import data from '../../assets/sprites/sprites.json';

/**
 * Every pixel of the game is a code for one of the shared colours: its ramp
 * times 8, plus its step from dark to light. So light and shadow can move a
 * pixel along its own ramp, and the whole picture can be tinted at once.
 */
export type Ramp = keyof typeof data.ramps;

/** A pixel with nothing in it. */
export const EMPTY = 255;
/** Added to a code, it keeps the colour as it is, whatever the time of day. */
const GLOWING = 128;

const STEPS = 8;
const ramps = Object.entries(data.ramps) as [Ramp, string[]][];
const rampIndex = new Map(ramps.map(([name], index) => [name, index]));

export function colorCode(ramp: Ramp, step: number): number {
  return (rampIndex.get(ramp) ?? 0) * STEPS + step;
}

/** The same colour, but it shines on its own. */
export function glowCode(ramp: Ramp, step: number): number {
  return colorCode(ramp, step) + GLOWING;
}

/** Gives every code a new one. Drawing with a table changes the pixels that are already there. */
export type ColorTable = Uint8Array;

function createTable(change: (ramp: number, step: number, top: number) => number): ColorTable {
  const table = Uint8Array.from({ length: 256 }, (_, code) => code);
  ramps.forEach(([, colors], ramp) => {
    for (let step = 0; step < colors.length; step += 1) {
      const code = change(ramp, step, colors.length - 1);
      table[ramp * STEPS + step] = code;
      table[ramp * STEPS + step + GLOWING] = code | GLOWING;
    }
  });
  return table;
}

const shiftBy = (steps: number): ColorTable =>
  createTable((ramp, step, top) => ramp * STEPS + Math.min(top, Math.max(0, step + steps)));

export const darker = shiftBy(-1);
export const lighter = shiftBy(1);
export const muchLighter = shiftBy(2);

/** Makes everything shine on its own. The interface is drawn with it. */
export const glowing: ColorTable = Uint8Array.from({ length: 256 }, (_, code) => (code === EMPTY ? EMPTY : code | GLOWING));

/** Turns everything into one colour. */
export function onlyColor(code: number): ColorTable {
  return Uint8Array.from({ length: 256 }, (_, old) => (old === EMPTY ? EMPTY : code));
}

/** Shows sprites in the tones of another ramp. */
export function toRamp(target: Ramp): ColorTable {
  const tones = data.ramps[target].length - 1;
  return createTable((_ramp, step, top) => colorCode(target, Math.round((step / Math.max(1, top)) * tones)));
}

/** A color as red, green and blue from 0 to 255. */
type Rgb = readonly [number, number, number];

const parse = (hex: string): Rgb => {
  const value = Number.parseInt(hex, 16);
  return [value >> 16, (value >> 8) & 255, value & 255];
};

/** The code of every colour, by its red, green and blue as one number. */
export const codeOfColor: ReadonlyMap<number, number> = new Map(
  ramps.flatMap(([, colors], ramp) => colors.map((hex, step) => [Number.parseInt(hex, 16), ramp * STEPS + step] as const)),
);

/** The light of a time of day. All colours are multiplied with it. */
export type Mood = Rgb;

export const moods = {
  day: [1, 1, 1],
  /** The last hours of the night. */
  dusk: [0.6, 0.6, 0.88],
  /** After the Witchlight has gone out. */
  dark: [0.36, 0.37, 0.6],
  dawn: [1.08, 0.98, 0.88],
} as const satisfies Record<string, Mood>;

export function mixMoods(from: Mood, to: Mood, share: number): Mood {
  const mix = (index: 0 | 1 | 2): number => from[index] + (to[index] - from[index]) * share;
  return [mix(0), mix(1), mix(2)];
}

/** Writes the screen colour of every code into `target`, as the bytes of an image. */
export function writeScreenColors(target: Uint32Array, mood: Mood): void {
  ramps.forEach(([, colors], ramp) => {
    colors.forEach((hex, step) => {
      const color = parse(hex);
      const pack = (light: Rgb): number => {
        const [r, g, b] = color.map((part, i) => Math.min(255, Math.round(part * (light[i] ?? 1))));
        return ((255 << 24) | ((b ?? 0) << 16) | ((g ?? 0) << 8) | (r ?? 0)) >>> 0;
      };
      target[ramp * STEPS + step] = pack(mood);
      target[ramp * STEPS + step + GLOWING] = pack(moods.day);
    });
  });
}
