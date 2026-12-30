import { moods, writeScreenColors } from '../render/palette';
import type { SpriteName, Sprites } from '../render/sprites';

/** Turns a sprite into a mouse pointer with pixels as large as those of the game. */
export function createCursor(sprites: Sprites, name: SpriteName, scale: number): string {
  const { width, height, anchorX, anchorY, frames } = sprites[name];
  const size = Math.max(1, Math.round(scale));
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [width * size, height * size];
  const context = canvas.getContext('2d');
  const colors = new Uint32Array(256);
  writeScreenColors(colors, moods.day);
  frames[0]?.forEach((code, index) => {
    const color = colors[code] ?? 0;
    if (!context || color === 0) return;
    context.fillStyle = `rgb(${color & 255} ${(color >> 8) & 255} ${(color >> 16) & 255})`;
    context.fillRect((index % width) * size, Math.floor(index / width) * size, size, size);
  });
  return `url(${canvas.toDataURL()}) ${anchorX * size} ${anchorY * size}, auto`;
}
