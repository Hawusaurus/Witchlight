import { type GameMap } from '../sim';
import { type Mood, writeScreenColors } from './palette';
import { createPicture, type Picture } from './picture';
import { type Spot, TILE } from './places';
import { FOREST_DEPTH, FOREST_WIDTH } from './scenery';

/** How much further than the edge of the picture the forest has to go, so that the picture can shake. */
const SHAKE_ROOM = 4;
/** Whole pixels look best. For them, the map may be this much smaller than the window allows. */
const WASTE = 1.15;

export interface Layout {
  /** Size of the picture in its own pixels. */
  readonly width: number;
  readonly height: number;
  /** Size of one of them on the screen. */
  readonly scale: number;
}

/** Fits the whole map into a window, given in screen pixels. The rest of the window shows more forest. */
export function fitPicture(windowWidth: number, windowHeight: number, map: GameMap): Layout {
  const [mapWidth, mapHeight] = [map.width * TILE, map.depth * TILE];
  const [mostWidth, mostHeight] = [mapWidth + 2 * (FOREST_WIDTH - SHAKE_ROOM), mapHeight + 2 * (FOREST_DEPTH - SHAKE_ROOM)];
  const fit = Math.max(0.1, Math.min(windowWidth / mapWidth, windowHeight / mapHeight));
  const whole = Math.floor(fit);
  const scale = whole > 0 && fit / whole <= WASTE ? whole : fit;
  return {
    width: Math.min(mostWidth, Math.ceil(windowWidth / scale)),
    height: Math.min(mostHeight, Math.ceil(windowHeight / scale)),
    scale,
  };
}

export interface Screen {
  /** What to draw on. The top left corner of the map is 0, 0. */
  readonly picture: Picture;
  /** Size of its pixels in the window. */
  readonly scale: number;
  /** Puts the picture on the screen, in the light of this time of day. */
  show(mood: Mood): void;
  /** Which pixel of the map is at this spot in the window. */
  locate(clientX: number, clientY: number): Spot;
}

export function createScreen(canvas: HTMLCanvasElement, map: GameMap): Screen {
  const context = canvas.getContext('2d', { alpha: false });
  const small = document.createElement('canvas');
  const smallContext = small.getContext('2d', { alpha: false });
  if (!context || !smallContext) throw new Error('This computer cannot draw pictures');

  const colors = new Uint32Array(256);
  let shownMood = '';
  let picture: Picture;
  let image: ImageData;
  let bytes: Uint32Array;
  let scale = 1;

  const resize = (): void => {
    const ratio = window.devicePixelRatio;
    const layout = fitPicture(window.innerWidth * ratio, window.innerHeight * ratio, map);
    const { width, height } = layout;
    scale = layout.scale / ratio;
    const [spareX, spareY] = [width - map.width * TILE, height - map.depth * TILE];
    picture = createPicture(width, height, -Math.floor(spareX / 2), -Math.floor(spareY / 2));
    [small.width, small.height] = [width, height];
    // First whole pixels, then the browser shrinks the result smoothly if the window is a bit smaller.
    const enlarged = Math.ceil(layout.scale);
    [canvas.width, canvas.height] = [width * enlarged, height * enlarged];
    canvas.style.width = `${width * scale}px`;
    canvas.style.height = `${height * scale}px`;
    context.imageSmoothingEnabled = false;
    image = smallContext.createImageData(width, height);
    bytes = new Uint32Array(image.data.buffer);
  };
  window.addEventListener('resize', resize);
  resize();

  return {
    get picture() {
      return picture;
    },
    get scale() {
      return scale;
    },
    show(mood) {
      if (mood.join() !== shownMood) {
        writeScreenColors(colors, mood);
        shownMood = mood.join();
      }
      const { pixels } = picture;
      for (let index = 0; index < pixels.length; index += 1) bytes[index] = colors[pixels[index] ?? 0] ?? 0;
      smallContext.putImageData(image, 0, 0);
      context.drawImage(small, 0, 0, canvas.width, canvas.height);
    },
    locate(clientX, clientY) {
      const { left, top } = canvas.getBoundingClientRect();
      return { x: (clientX - left) / scale + picture.left, y: (clientY - top) / scale + picture.top };
    },
  };
}
