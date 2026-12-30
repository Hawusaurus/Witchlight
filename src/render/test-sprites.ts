import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { cutSprites, type Sprites } from './sprites';

/** Reads the sprite sheet without a browser. Only knows the kind of PNG that tools/pixel/build.py writes. */
export function readSprites(): Sprites {
  const file = readFileSync(new URL('../../assets/sprites/sprites.png', import.meta.url));
  const [width, height] = [file.readUInt32BE(16), file.readUInt32BE(20)];
  const [depth, colorType] = [file[24], file[25]];
  if (depth !== 8 || colorType !== 6) throw new Error('The sprite sheet is not a plain RGBA picture');

  const parts: Buffer[] = [];
  for (let at = 8; at < file.length; ) {
    const length = file.readUInt32BE(at);
    if (file.toString('latin1', at + 4, at + 8) === 'IDAT') parts.push(file.subarray(at + 8, at + 8 + length));
    at += length + 12;
  }
  const packed = inflateSync(Buffer.concat(parts));
  const row = width * 4;
  const data = new Uint8ClampedArray(row * height);
  for (let y = 0; y < height; y += 1) {
    const filter = packed[y * (row + 1)];
    for (let x = 0; x < row; x += 1) {
      const left = x < 4 ? 0 : (data[y * row + x - 4] ?? 0);
      const up = y === 0 ? 0 : (data[(y - 1) * row + x] ?? 0);
      const corner = x < 4 || y === 0 ? 0 : (data[(y - 1) * row + x - 4] ?? 0);
      const guess = left + up - corner;
      const [toLeft, toUp, toCorner] = [Math.abs(guess - left), Math.abs(guess - up), Math.abs(guess - corner)];
      const paeth = toLeft <= toUp && toLeft <= toCorner ? left : toUp <= toCorner ? up : corner;
      const base = [0, left, up, (left + up) >> 1, paeth][filter ?? 0] ?? 0;
      data[y * row + x] = ((packed[y * (row + 1) + 1 + x] ?? 0) + base) & 255;
    }
  }
  return cutSprites({ width, data });
}
