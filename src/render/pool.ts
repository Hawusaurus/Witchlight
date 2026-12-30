import {
  CustomBlending,
  InstancedInterleavedBuffer,
  type Mesh,
  type Node,
  type NodeMaterial,
  OneFactor,
  OneMinusSrcAlphaFactor,
  type Sprite,
} from 'three/webgpu';
import { cameraPosition, instancedBufferAttribute, normalize, renderGroup, uniform } from 'three/tsl';

export type Value = Node<'float'>;
export type Point = Node<'vec2'>;
export type Place = Node<'vec3'>;

/** The shaders' `time`, which can also be read outside of them to set start times. */
export interface Clock {
  readonly time: Value;
  read(): number;
  /** How many pictures have been drawn with it. */
  pictures(): number;
}

export function createClock(): Clock {
  // The renderer adds up real seconds, also while the window is hidden, so the
  // distance to the system's clock never changes. Only its start is unknown.
  let ahead = 0;
  let pictures = 0;
  const time = uniform(0)
    .setGroup(renderGroup)
    .onRenderUpdate((frame) => {
      ahead = performance.now() / 1000 - frame.time;
      pictures += 1;
      return frame.time;
    });
  return { time, read: () => performance.now() / 1000 - ahead, pictures: () => pictures };
}

/** A fixed number of instances in one draw call. */
export interface Pool {
  readonly data: Float32Array;
  /** One of the four-number columns of the current instance, for the shader. */
  column(index: number): Node<'vec4'>;
  /** Makes room for an instance that ends at the given time and returns where its numbers start. */
  claim(end: number): number;
  /** Uses exactly this many instances, all of them rewritten, until it is called again. */
  fill(count: number): void;
  attach(object: Mesh | Sprite): void;
  /** Hides the object when nothing in it is alive any more. */
  rest(now: number): void;
}

export function createPool(size: number, columns: number): Pool {
  const stride = columns * 4;
  const data = new Float32Array(size * stride);
  const buffer = new InstancedInterleavedBuffer(data, stride);
  // One range that grows until it is uploaded, so that nothing is allocated while playing.
  const range = { start: 0, count: 0 };
  let object: Mesh | Sprite | undefined;
  let next = 0;
  let busyUntil = -Infinity;

  const touch = (start: number, count: number): void => {
    if (buffer.updateRanges.length === 0) {
      range.start = start;
      range.count = count;
      buffer.updateRanges.push(range);
    } else {
      const end = Math.max(range.start + range.count, start + count);
      range.start = Math.min(range.start, start);
      range.count = end - range.start;
    }
    buffer.needsUpdate = true;
  };
  const show = (count: number): void => {
    if (!object) return;
    object.visible = true;
    // Three.js builds a new shader when the count changes between one and more, so it never goes below two.
    object.count = Math.max(2, count);
  };

  return {
    data,
    column: (index) => instancedBufferAttribute<'vec4'>(buffer, 'vec4', stride, index * 4),
    claim(end) {
      const start = next * stride;
      next = (next + 1) % size;
      busyUntil = Math.max(busyUntil, end);
      touch(start, stride);
      show(object?.visible ? Math.max(object.count, start / stride + 1) : start / stride + 1);
      return start;
    },
    fill(count) {
      busyUntil = count > 0 ? Infinity : -Infinity;
      if (count === 0) return;
      data.fill(0, count * stride, Math.max(2, count) * stride);
      touch(0, Math.max(2, count) * stride);
      show(count);
    },
    attach(target) {
      object = target;
      object.count = 2;
    },
    rest(now) {
      if (!object?.visible || now < busyUntil) return;
      object.visible = false;
      busyUntil = -Infinity;
      next = 0;
    },
  };
}

export function put(data: Float32Array, start: number, a: number, b: number, c: number, d: number): void {
  data[start] = a;
  data[start + 1] = b;
  data[start + 2] = c;
  data[start + 3] = d;
}

/** Painted shapes hide what is behind them, glows only add light, and both fit into one material. */
export function paint<T extends NodeMaterial>(material: T, color: Place, cover: Value): T {
  material.transparent = true;
  material.depthWrite = false;
  material.fog = false;
  // The colour already includes how much it covers.
  material.blending = CustomBlending;
  material.blendSrc = OneFactor;
  material.blendDst = OneMinusSrcAlphaFactor;
  material.colorNode = color;
  material.opacityNode = cover;
  return material;
}

/** Turns a distance into a crisp edge, one pixel wide. */
export const crisp = (edge: Value, pixel: Value): Value => edge.div(pixel).add(0.5).clamp(0, 1);

/** Moves a point straight towards the camera, so that it looks the same but grass does not hide it. */
export const lift = (place: Place, distance: Value | number): Place =>
  place.add(normalize(cameraPosition.sub(place)).mul(distance));
