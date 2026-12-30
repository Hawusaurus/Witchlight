import { type Color, DataTexture, DataUtils, HalfFloatType, LinearFilter, type Node, RGBAFormat } from 'three/webgpu';
import { diffuseColor, float, normalWorld, positionWorld, sin, texture, time, vec2 } from 'three/tsl';
import type { GameMap } from '../sim';

/** Texels per unit. */
const DETAIL = 2;
const MARGIN = 8;
/** How far the light of one lamp reaches on the ground. */
const REACH = 6;

export interface Lamp {
  readonly x: number;
  readonly z: number;
  /** From 0 to 1. */
  readonly strength: number;
  readonly color: Color;
}

/**
 * The light of all towers on the ground around them. Real lights would cost more
 * with every tower, so their light is drawn into one small texture instead.
 */
export interface LampLight {
  /** Light to add to a surface. Call it in the material's emissive colour. */
  readonly glow: Node<'vec3'>;
  /** The light alone, before the colour and the slope of a surface. */
  readonly tint: Node<'vec3'>;
  update(lamps: readonly Lamp[]): void;
}

/** Lamps shine from above, so slopes get less of their light. */
export const facingLamps = (up: Node<'float'>): Node<'float'> => up.mul(0.4).add(0.6);

export function createLampLight(map: GameMap): LampLight {
  const width = (map.width + MARGIN * 2) * DETAIL;
  const height = (map.depth + MARGIN * 2) * DETAIL;
  const values = new Float32Array(width * height * 3);
  // Half floats, because not every graphics chip can blend between full ones.
  const texels = new Uint16Array(width * height * 4);
  const image = new DataTexture(texels, width, height, RGBAFormat, HalfFloatType);
  image.minFilter = image.magFilter = LinearFilter;
  image.needsUpdate = true;

  const spot = positionWorld.xz.div(vec2(map.width + MARGIN * 2, map.depth + MARGIN * 2)).add(0.5);
  const flicker = sin(time.mul(2.3).add(positionWorld.x.mul(0.4))).mul(0.07).add(1);
  const tint = texture(image, spot).level(float(0)).rgb.mul(flicker.mul(1.9));

  return {
    glow: diffuseColor.rgb.mul(tint).mul(facingLamps(normalWorld.y)),
    tint,
    update(lamps) {
      values.fill(0);
      for (const { x, z, strength, color } of lamps) {
        const centerX = (x + map.width / 2 + MARGIN) * DETAIL - 0.5;
        const centerZ = (z + map.depth / 2 + MARGIN) * DETAIL - 0.5;
        const reach = REACH * DETAIL;
        for (let row = Math.max(0, Math.ceil(centerZ - reach)); row < Math.min(height, centerZ + reach); row += 1) {
          for (let column = Math.max(0, Math.ceil(centerX - reach)); column < Math.min(width, centerX + reach); column += 1) {
            const away = Math.hypot(column - centerX, row - centerZ) / reach;
            const light = strength * Math.max(0, 1 - away * away) ** 2.5;
            const index = (row * width + column) * 3;
            values[index] = (values[index] ?? 0) + light * color.r;
            values[index + 1] = (values[index + 1] ?? 0) + light * color.g;
            values[index + 2] = (values[index + 2] ?? 0) + light * color.b;
          }
        }
      }
      // Many lamps together get brighter, but never white.
      for (let i = 0; i < width * height; i += 1) {
        const [r = 0, g = 0, b = 0] = values.subarray(i * 3, i * 3 + 3);
        const brightest = Math.max(r, g, b, 1e-6);
        const softened = (1.6 * (1 - Math.exp(-brightest / 1.6))) / brightest;
        [r, g, b, 1].forEach((value, channel) => {
          texels[i * 4 + channel] = DataUtils.toHalfFloat(channel < 3 ? value * softened : 1);
        });
      }
      image.needsUpdate = true;
    },
  };
}
