import { describe, expect, it } from 'vitest';
import { colorCode, darker, EMPTY, glowCode, lighter, moods, writeScreenColors } from './palette';
import { createPicture } from './picture';
import type { Sprite } from './sprites';

const [A, B] = [colorCode('grass', 2), colorCode('gold', 1)];

describe('createPicture', () => {
  const show = (picture: ReturnType<typeof createPicture>): string =>
    Array.from({ length: picture.height }, (_, y) =>
      Array.from(picture.pixels.subarray(y * picture.width, (y + 1) * picture.width), (code) => (code === EMPTY ? '.' : code === A ? 'a' : 'b')).join(''),
    ).join('|');

  it('cuts off everything outside', () => {
    const picture = createPicture(4, 3);
    picture.box(-5, 1, 7, 9, A);
    picture.dot(3, 0, B);
    picture.dot(9, 9, B);
    expect(show(picture)).toBe('...b|aa..|aa..');
  });

  it('can start at any coordinate', () => {
    const picture = createPicture(3, 2, -1, -1);
    picture.dot(-1, -1, A);
    picture.dot(1, 0, B);
    expect(show(picture)).toBe('a..|..b');
    picture.from(0, 0).dot(1, 0, A);
    expect(show(picture)).toBe('aa.|..b');
  });

  it('puts sprites with their ground pixel on the spot, mirrored or stretched', () => {
    const sprite: Sprite = { width: 3, height: 2, anchorX: 0, anchorY: 1, frames: [Uint8Array.of(A, EMPTY, EMPTY, B, B, EMPTY)] };
    const draw = (x: number, options?: Parameters<ReturnType<typeof createPicture>['stamp']>[4]): string => {
      const picture = createPicture(5, 3);
      picture.stamp(sprite, 0, x, 1, options);
      return show(picture);
    };
    expect(draw(1)).toBe('.a...|.bb..|.....');
    expect(draw(3, { mirrored: true })).toBe('...a.|..bb.|.....');
    expect(draw(4)).toBe('....a|....b|.....');
    expect(draw(0, { stretch: [2, 1] })).toBe('aa...|bbbb.|.....');
  });

  it('lets a glow fade out in dots, also at the edge of the picture', () => {
    for (const [x, y, radiusX, radiusY] of [[15, 10, 12, 8], [2.3, 4.7, 9.4, 11.2], [28.5, 21, 14, 3.5], [10, 10, 0, 5]] as const) {
      const picture = createPicture(30, 22, -3, -1);
      picture.glow(x, y, radiusX, radiusY, A);
      const expected = createPicture(30, 22, -3, -1);
      for (let line = -1; line < 21; line += 1) {
        for (let column = -3; column < 27; column += 1) {
          const far = ((column + 0.5 - x) / radiusX) ** 2 + ((line + 0.5 - y) / radiusY) ** 2;
          const isDense = far < 0.8 && (column + line) % 2 === 0;
          if (far < 0.58 || isDense || (far < 1 && column % 2 === 0 && line % 2 === 0)) expected.dot(column, line, A);
        }
      }
      expect(show(picture)).toBe(show(expected));
    }
  });
});

describe('colours', () => {
  it('get lighter and darker along their own ramp', () => {
    expect(darker[colorCode('grass', 2)]).toBe(colorCode('grass', 1));
    expect(darker[colorCode('grass', 0)]).toBe(colorCode('grass', 0));
    expect(lighter[glowCode('gold', 1)]).toBe(glowCode('gold', 2));
    expect(lighter[EMPTY]).toBe(EMPTY);
  });

  it('that glow stay as bright at night', () => {
    const [day, night] = [new Uint32Array(256), new Uint32Array(256)];
    writeScreenColors(day, moods.day);
    writeScreenColors(night, moods.dark);
    expect(night[A]).not.toBe(day[A]);
    expect(night[glowCode('gold', 1)]).toBe(day[B]);
  });
});
