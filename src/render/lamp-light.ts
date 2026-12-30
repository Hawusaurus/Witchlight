import { DataTexture, DataUtils, HalfFloatType, LinearFilter, type Node, RedFormat } from 'three/webgpu';
import { color, diffuseColor, normalWorld, positionWorld, sin, texture, time, vec2 } from 'three/tsl';
import type { GameMap } from '../sim';
import { palette } from './palette';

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
}

/**
 * The light of all towers on the ground around them. Real lights would cost more
 * with every tower, so their light is drawn into one small texture instead.
 */
export interface LampLight {
  /** Light to add to a surface. Call it in the material's emissive colour. */
  readonly glow: Node<'vec3'>;
  update(lamps: readonly Lamp[]): void;
}

export function createLampLight(map: GameMap): LampLight {
  const width = (map.width + MARGIN * 2) * DETAIL;
  const height = (map.depth + MARGIN * 2) * DETAIL;
  const values = new Float32Array(width * height);
  // Half floats, because not every graphics chip can blend between full ones.
  const texels = new Uint16Array(width * height);
  const image = new DataTexture(texels, width, height, RedFormat, HalfFloatType);
  image.minFilter = image.magFilter = LinearFilter;
  image.needsUpdate = true;

  const spot = positionWorld.xz.div(vec2(map.width + MARGIN * 2, map.depth + MARGIN * 2)).add(0.5);
  const flicker = sin(time.mul(2.3).add(positionWorld.x.mul(0.4))).mul(0.07).add(1);
  const facing = normalWorld.y.mul(0.4).add(0.6);
  const glow = diffuseColor.rgb.mul(color(palette.mint)).mul(texture(image, spot).r.mul(facing).mul(flicker).mul(1.9));

  return {
    glow,
    update(lamps) {
      values.fill(0);
      for (const { x, z, strength } of lamps) {
        const centerX = (x + map.width / 2 + MARGIN) * DETAIL - 0.5;
        const centerZ = (z + map.depth / 2 + MARGIN) * DETAIL - 0.5;
        const reach = REACH * DETAIL;
        for (let row = Math.max(0, Math.ceil(centerZ - reach)); row < Math.min(height, centerZ + reach); row += 1) {
          for (let column = Math.max(0, Math.ceil(centerX - reach)); column < Math.min(width, centerX + reach); column += 1) {
            const away = Math.hypot(column - centerX, row - centerZ) / reach;
            const index = row * width + column;
            values[index] = (values[index] ?? 0) + strength * Math.max(0, 1 - away * away) ** 2.5;
          }
        }
      }
      // Many lamps together get brighter, but never white.
      values.forEach((value, i) => (texels[i] = DataUtils.toHalfFloat(1.6 * (1 - Math.exp(-value / 1.6)))));
      image.needsUpdate = true;
    },
  };
}
