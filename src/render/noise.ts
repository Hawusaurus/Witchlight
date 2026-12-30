import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat } from 'three/webgpu';
import { createRandom } from '../sim';

const SIZE = 256;

/** Seamless value noise with several octaves, from 0 to 1. */
function layer(seed: number, startCells: number): Float32Array {
  const random = createRandom(seed);
  const result = new Float32Array(SIZE * SIZE);
  let weight = 0.5;
  for (let cells = startCells; cells <= 64; cells *= 2) {
    const grid = Float32Array.from({ length: cells * cells }, () => random.next());
    const at = (x: number, y: number): number => grid[(y % cells) * cells + (x % cells)] ?? 0;
    for (let py = 0; py < SIZE; py += 1) {
      for (let px = 0; px < SIZE; px += 1) {
        const x = (px / SIZE) * cells;
        const y = (py / SIZE) * cells;
        const x0 = Math.floor(x);
        const y0 = Math.floor(y);
        const u = (x - x0) ** 2 * (3 - 2 * (x - x0));
        const v = (y - y0) ** 2 * (3 - 2 * (y - y0));
        const top = at(x0, y0) * (1 - u) + at(x0 + 1, y0) * u;
        const bottom = at(x0, y0 + 1) * (1 - u) + at(x0 + 1, y0 + 1) * u;
        const index = py * SIZE + px;
        result[index] = (result[index] ?? 0) + (top * (1 - v) + bottom * v) * weight;
      }
    }
    weight *= 0.5;
  }
  let low = Infinity;
  let high = -Infinity;
  for (const value of result) {
    low = Math.min(low, value);
    high = Math.max(high, value);
  }
  return result.map((value) => (value - low) / (high - low));
}

/**
 * Two seamless noise patterns in one texture: large soft shapes in red, finer
 * ones in green. Reading a texture is much cheaper than computing noise for
 * every pixel, which matters on laptops without a graphics card of their own.
 */
export function createNoiseTexture(): DataTexture {
  const soft = layer(11, 4);
  const fine = layer(23, 16);
  const data = new Uint8Array(SIZE * SIZE * 4);
  for (let i = 0; i < SIZE * SIZE; i += 1) {
    data[i * 4] = (soft[i] ?? 0) * 255;
    data[i * 4 + 1] = (fine[i] ?? 0) * 255;
    data[i * 4 + 3] = 255;
  }
  const texture = new DataTexture(data, SIZE, SIZE, RGBAFormat);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}
