import {
  CustomBlending,
  Group,
  InstancedInterleavedBuffer,
  Mesh,
  MeshBasicNodeMaterial,
  type Node,
  type NodeMaterial,
  type Object3D,
  OneFactor,
  OneMinusSrcAlphaFactor,
  PlaneGeometry,
  Sprite,
  SpriteNodeMaterial,
  type Texture,
  Vector3,
} from 'three/webgpu';
import {
  atan,
  cameraPosition,
  cameraViewMatrix,
  cameraWorldMatrix,
  cos,
  cross,
  exp,
  float,
  floor,
  fract,
  fwidth,
  hash,
  instancedBufferAttribute,
  mix,
  normalize,
  positionGeometry,
  renderGroup,
  select,
  sin,
  smoothstep,
  step,
  texture,
  uniform,
  uv,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import { createRandom } from '../sim';

/** A burning light in flight. */
export interface Bolt {
  readonly id: number;
  readonly position: Vector3;
  readonly direction: Vector3;
}

export interface Effects {
  readonly object: Object3D;
  /** Draws the bolts that are in flight right now. Call once per frame, also when there are none. */
  drawBolts(bolts: readonly Bolt[]): void;
  /** A tower throws a bolt from here. */
  fire(at: Vector3): void;
  /** A bolt hits an enemy. */
  hit(at: Vector3): void;
  /** An enemy falls. `at` is its middle, `size` its height in units. */
  fall(at: Vector3, size: number): void;
  /** An enemy reaches the Witchlight and tears light out of it. `at` is the enemy's middle. */
  hurt(at: Vector3): void;
  /** A tower grows out of the ground here. */
  raise(at: Vector3): void;
}

/** How many of each part exist. When a pool is full, the newest part replaces the oldest. */
const RINGS = 48;
const BURSTS = 128;
const SCRAPS = 512;
const SPARKS = 1536;
const BOLTS = 64;

/** Thorns around the edge of a ring. */
const THORNS = 17;
const BOLT_RADIUS = 0.25;
/** The tail is a rope of two pieces that the head drags behind it. */
const TAIL = [0.85, 1.15] as const;
/** Seconds the tail takes to burn out after its bolt is gone. */
const TAIL_FADE = 0.09;

type Value = Node<'float'>;
type Point = Node<'vec2'>;
type Place = Node<'vec3'>;
type Rgb = readonly [number, number, number];

/** Linear light, brighter than white where it has to glow. Matches the flame of the Witchlight. */
const light = {
  mintDeep: [0, 0.27, 0.18],
  mint: [0.01, 0.6, 0.35],
  mintPale: [0.06, 0.9, 0.53],
  mote: [0.24, 1.3, 0.8],
  warm: [1.7, 0.95, 0.26],
  ember: [1.6, 0.13, 0.035],
  emberDeep: [0.36, 0.02, 0.014],
  shadow: [0.01, 0.006, 0.02],
  ash: [0.11, 0.1, 0.15],
  wound: [0.45, 0.007, 0.085],
  woundDeep: [0.075, 0.002, 0.04],
  earth: [0.12, 0.075, 0.055],
  leaf: [0.03, 0.2, 0.08],
} as const satisfies Record<string, Rgb>;

/** The shaders' `time`, which can also be read outside of them to set start times. */
interface Clock {
  readonly time: Value;
  read(): number;
  /** How many pictures have been drawn with it. */
  pictures(): number;
}

function createClock(): Clock {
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
interface Pool {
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

function createPool(size: number, columns: number): Pool {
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

function put(data: Float32Array, start: number, a: number, b: number, c: number, d: number): void {
  data[start] = a;
  data[start + 1] = b;
  data[start + 2] = c;
  data[start + 3] = d;
}

/** Painted shapes hide what is behind them, glows only add light, and both fit into one material. */
function paint<T extends NodeMaterial>(material: T, color: Place, cover: Value): T {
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
const crisp = (edge: Value, pixel: Value): Value => edge.div(pixel).add(0.5).clamp(0, 1);

/** Moves a point straight towards the camera, so that it looks the same but grass does not hide it. */
const lift = (place: Place, distance: number): Place =>
  place.add(normalize(cameraPosition.sub(place)).mul(distance));

/** From 0 to 1, fast at first. */
const rush = (t: Value): Value => t.oneMinus().pow(3).oneMinus();

/** Rings that run outwards over the ground. */
function createRings(pool: Pool, time: Value, noise: Texture): Mesh {
  const [origin, form, rim, body] = [pool.column(0), pool.column(1), pool.column(2), pool.column(3)];
  const [radius, life, seed, jag] = [form.x, form.y, form.z, form.w];
  const age = time.sub(origin.w).max(0);
  const t = age.div(life.max(0.001)).toVertexStage();
  const alive = step(age, life);

  const at = positionGeometry.xz.mul(1.1).toVertexStage();
  const r = at.length().toVar();
  const around = at.div(r.max(0.001));
  const pixel = fwidth(r).max(0.0001);
  const rough = texture(noise, around.mul(0.24).add(seed.mul(0.137))).level(float(0)).r.sub(0.5);
  // Curved thorns of different lengths that point outwards.
  const sector = atan(at.y, at.x).div(Math.PI * 2).add(1).add(r.mul(0.12)).mul(THORNS);
  const thorn = fract(sector).sub(0.5).abs().mul(-2).add(1).pow(2.4).mul(hash(floor(sector).mod(THORNS).add(seed)).mul(0.7).add(0.3));
  const torn = texture(noise, at.mul(0.42).add(seed.mul(0.071))).level(float(0)).g;

  const front = rush(t).mul(jag.mul(-1).add(0.97)).add(rough.mul(jag.mul(0.3).add(0.04)).add(thorn.mul(jag)).mul(smoothstep(0, 0.3, t))).toVar();
  const width = rim.w.mul(t.oneMinus().pow(0.7)).toVar();
  const outside = front.sub(r).toVar();
  // The back frays out: the further behind the front, the more of it is missing.
  const behind = outside.div(width.max(0.001)).toVar();
  const shape = crisp(outside, pixel).mul(crisp(torn.sub(behind.sub(0.18)).mul(width), pixel)).toVar();
  const line = crisp(width.mul(0.05).add(0.006).sub(outside), pixel);
  const fade = smoothstep(0.55, 1, t).oneMinus();
  const amount = shape.mul(fade).toVar();
  const shade = behind.oneMinus().max(0).mul(0.7).add(0.3);

  const material = paint(
    new MeshBasicNodeMaterial(),
    mix(body.xyz.mul(shade), rim.xyz, line).mul(amount),
    mix(body.w, 1, line).mul(amount),
  );
  material.positionNode = lift(origin.xyz.add(positionGeometry.mul(radius.mul(1.1).mul(alive))), 0.7);

  const geometry = new PlaneGeometry(2, 2);
  geometry.rotateX(-Math.PI / 2);
  const rings = new Mesh(geometry, material);
  // Below the flame of the Witchlight, which stands on the same ground.
  rings.renderOrder = 2.5;
  return rings;
}

/**
 * Distance to the edge of a star whose spikes all have different lengths, positive inside.
 * The hole, from 0 to 1, opens in the middle and leaves shards that slide outwards.
 */
function star(at: Point, spikes: Value, seed: Value, swirl: Value, hole: Value): Value {
  const r = at.length();
  const turn = atan(at.y, at.x).div(Math.PI * 2).add(r.mul(swirl)).add(hash(seed)).add(2);
  const sector = turn.mul(spikes).toVar();
  const spike = hash(floor(sector).mod(spikes).add(seed)).mul(0.5).add(0.5).toVar();
  const half = float(Math.PI).div(spikes);
  const a = fract(sector).sub(0.5).abs().mul(2).mul(half);
  const point = vec2(cos(a), sin(a)).mul(r).toVar();
  const low = vec2(cos(half), sin(half)).mul(0.36);
  const tip = vec2(spike, 0);
  const edge = normalize(low.sub(tip));
  const outside = point.sub(tip).dot(vec2(edge.y.negate(), edge.x));
  const opened = hole.mul(8).min(1);
  const cut = point.x.sub(point.y.mul(opened).mul(1.6)).sub(hole.mul(1.04)).add(opened.oneMinus().mul(2));
  return outside.min(cut.mul(0.6));
}

/** Star-shaped bursts and columns of light, always facing the camera. */
function createBursts(pool: Pool, time: Value, noise: Texture): Sprite {
  const [origin, form, rim, core] = [pool.column(0), pool.column(1), pool.column(2), pool.column(3)];
  const [size, life, seed, spikes] = [form.x, form.y, form.z, form.w];
  const swirl = core.w;
  const age = time.sub(origin.w).max(0);
  const t = age.div(life.max(0.001)).toVertexStage();
  const alive = step(age, life);
  const isColumn = spikes.lessThan(0.5);

  const at = uv().sub(0.5).mul(2).toVar();
  const pixel = fwidth(at.x).max(0.0001).toVar();
  const specks = texture(noise, at.mul(0.23).add(seed.mul(0.173))).level(float(0)).g.toVar();
  const rays = texture(noise, vec2(at.x.mul(0.21).add(seed.mul(0.173)), time.mul(0.12))).level(float(0)).g;

  // A star shoots out, and then the hole in its middle eats it up.
  const grown = rush(t.mul(1.5).min(1)).mul(0.65).add(0.35).toVar();
  const scaled = at.div(grown);
  const starEdge = star(scaled, spikes.max(3), seed, swirl, smoothstep(0.24, 1, t))
    .sub(specks.sub(0.4).mul(swirl.abs()).mul(0.5))
    .mul(grown)
    .toVar();
  const starCover = crisp(starEdge, pixel).toVar();
  // Light has a clean rim all around, shadow only glows here and there.
  const rimWidth = rim.w.mul(t.add(0.6)).mul(mix(specks.sub(0.42).mul(9), 1, step(0.5, core.x)));
  const inner = crisp(starEdge.sub(rimWidth), pixel);
  const starColor = mix(rim.xyz, core.xyz, inner).mul(starCover);

  // A column stands on a round foot, is softest at its sides and fades with the height.
  const across = at.x.abs().mul(t.mul(0.5).add(1));
  const height = uv().y.sub(at.x.mul(at.x).mul(0.07)).toVar();
  const ray = smoothstep(0.3, 0.7, rays).mul(0.6).add(0.4);
  const columnGlow = across.oneMinus().clamp(0, 1).pow(0.8).mul(height.oneMinus().clamp(0, 1).pow(2.2)).mul(ray)
    .mul(smoothstep(0, 0.12, t)).mul(t.oneMinus().pow(1.5)).mul(smoothstep(0, 0.025, height));

  const material = paint(
    new SpriteNodeMaterial(),
    select(isColumn, rim.xyz.mul(columnGlow), starColor),
    select(isColumn, float(0), starCover),
  );
  const tall = select(isColumn, float(2.4), float(1));
  // A column stands on its point, a star has it in its middle.
  const up = cameraWorldMatrix.mul(vec4(0, 1, 0, 0)).xyz.mul(select(isColumn, size.mul(tall).mul(0.86), float(0)));
  material.positionNode = lift(origin.xyz.add(up), 0.6);
  material.scaleNode = vec2(size.mul(2), size.mul(2).mul(tall)).mul(alive);
  const bursts = new Sprite(material);
  bursts.renderOrder = 6;
  return bursts;
}

/** Torn pieces that fly: shreds of shadow that burn away, and crumbs of earth and leaves. */
function createScraps(pool: Pool, time: Value, noise: Texture): Sprite {
  const [origin, speed, form, body] = [pool.column(0), pool.column(1), pool.column(2), pool.column(3)];
  const [size, seed, rise, burns] = [form.x, form.y, form.z, form.w];
  const age = time.sub(origin.w).max(0).toVar();
  const t = age.div(speed.w.max(0.001)).toVertexStage();
  const alive = step(age, speed.w);

  // Shadow is light and stops in the air, earth is heavy.
  const drag = mix(0.9, 4.2, burns);
  const flown = exp(age.mul(drag).negate()).oneMinus().div(drag);
  const sway = sin(age.mul(3).add(seed)).mul(age).mul(burns).mul(0.3);
  const place = origin.xyz.add(speed.xyz.mul(flown)).add(vec3(sway, rise.mul(age).mul(age).mul(0.5), 0));

  const at = uv().sub(0.5).mul(2).toVar();
  const pixel = fwidth(at.y).max(0.0001).toVar();
  const bent = at.x.add(at.y.mul(at.y).sub(0.3).mul(hash(seed).sub(0.5)).mul(0.9)).toVar();
  const teeth = fract(bent.mul(1.7).add(hash(seed.add(3)))).sub(0.5).abs().mul(2);
  const sides = at.y.oneMinus().max(0).mul(0.5).pow(0.6).mul(0.85).sub(bent.abs());
  const cloth = sides.min(at.y.add(0.95).sub(teeth.mul(0.7))).toVar();
  const crumb = at.y.mul(at.y).oneMinus().mul(hash(seed.add(5)).mul(0.4).add(0.35)).sub(bent.abs());
  const specks = texture(noise, at.mul(0.13).add(seed.mul(0.173))).level(float(0)).g;
  const eaten = specks.sub(smoothstep(0.1, 1, t).mul(1.05).sub(0.12)).mul(1.4);
  const edge = mix(crumb, cloth.min(eaten), burns).toVar();
  const cover = crisp(edge, pixel).toVar();

  const hot = crisp(mix(-0.07, 0.2, t).add(specks.sub(0.45).mul(0.4)).sub(edge), pixel).mul(burns);
  const glow = mix(vec3(...light.ember), vec3(...light.emberDeep), smoothstep(0.25, 0.75, t));
  const fold = crisp(bent.sub(at.y.mul(0.35)), pixel);
  const flat = body.xyz.mul(fold.mul(1.1).add(0.8));

  const material = paint(new SpriteNodeMaterial(), mix(flat, glow, hot).mul(cover), cover);
  material.positionNode = lift(place, 0.5);
  material.rotationNode = hash(seed.add(7)).mul(Math.PI * 2).add(body.w.mul(flown));
  const flutter = cos(age.mul(body.w).mul(0.8).add(seed)).mul(0.3).add(0.7);
  const shrink = mix(smoothstep(0.7, 1, t).oneMinus(), 1, burns);
  material.scaleNode = vec2(flutter, 1).mul(size).mul(alive).mul(shrink).mul(smoothstep(-0.12, 0.08, t));
  const scraps = new Sprite(material);
  scraps.renderOrder = 7;
  return scraps;
}

/** Glowing drops that stretch along their flight. Some of them fly home to the Witchlight. */
function createSparks(pool: Pool, time: Value, home: Vector3): Sprite {
  const [origin, speed, form, tint] = [pool.column(0), pool.column(1), pool.column(2), pool.column(3)];
  const [size, stretch, rise, hang] = [form.x, form.y, form.z, form.w];
  const seed = tint.w;
  const life = speed.w;
  const now = time.sub(origin.w).max(0).toVar();
  const t = now.div(life.max(0.001)).toVertexStage();
  const alive = step(now, life);
  const target = uniform(home);
  const homing = step(0.001, hang);
  // With a negative stretch the tip runs ahead, as in a flame.
  const torn = step(0.001, stretch.negate());

  const whereAt = (age: Value): Place => {
    const drag = 3.4;
    const flown = exp(age.mul(-drag)).oneMinus().div(drag);
    const sway = vec3(sin(age.mul(5).add(seed)), 0, cos(age.mul(4).add(seed))).mul(age).mul(0.12);
    const free = origin.xyz.add(speed.xyz.mul(flown)).add(sway).add(vec3(0, rise.mul(age).mul(age).mul(0.5), 0));
    // After hanging in the air it speeds up and swings out to the side on its way.
    const part = age.sub(hang).div(life.sub(hang).max(0.001)).clamp(0, 1);
    const way = target.sub(free);
    const swing = sin(part.mul(Math.PI)).mul(hash(seed).sub(0.5)).mul(0.6);
    const bow = vec3(way.z.negate(), 0, way.x).mul(swing).add(vec3(0, sin(part.mul(Math.PI)).mul(2), 0));
    return free.add(way.mul(part.pow(1.9)).add(bow.mul(part)).mul(homing));
  };
  const head = whereAt(now).toVar();
  const tail = whereAt(now.sub(stretch).max(0)).toVar();
  const seen = cameraViewMatrix.mul(vec4(head.sub(tail), 0)).xy.toVar();
  // Light on its way home stays a round, softly glowing drop, so that nobody takes it for a shot.
  const length = seen.length().min(homing.oneMinus().mul(2.6)).toVar();

  const swell = smoothstep(0, 0.08, t).mul(mix(t.oneMinus().max(0).pow(0.6), smoothstep(0.93, 1, t).oneMinus(), homing));
  const thick = size.mul(swell).mul(alive).toVar();
  // Room for long ones to wave in the air and for the glow of the round ones.
  const margin = thick.mul(homing).mul(0.8).toVar();
  const picture = vec2(length.add(thick).add(margin.mul(2)), thick.mul(1.8).add(margin.mul(0.8))).toVar();
  const box = vec2(length.add(thick), thick.mul(homing)).toVertexStage();
  const r = thick.toVertexStage().mul(0.5);
  const flat = uv().sub(0.5).mul(picture.toVertexStage()).add(vec2(box.x.mul(0.5), 0)).toVar();
  const long = box.x.div(r.max(0.0001)).sub(3).mul(0.2).clamp(0, 1);
  const at = flat.add(vec2(0, sin(uv().x.mul(5).add(time.mul(9)).add(seed)).mul(uv().x.oneMinus()).mul(r).mul(long).mul(0.7))).toVar();
  const from = box.x.sub(r).max(0.0001);
  const tapered = r.mul(at.x.div(from).clamp(0, 1).pow(0.8)).sub(at.y.abs());
  const round = r.sub(at.sub(vec2(from, 0)).length());
  // While it hangs still it is a round drop.
  const edge = select(at.x.greaterThan(from), round, mix(round, tapered, from.div(r.max(0.0001)).sub(1).clamp(0, 1))).toVar();
  const pixel = fwidth(at.y).max(0.0001);
  const cover = crisp(edge, pixel).toVar();
  const hot = crisp(edge.sub(r.mul(0.42)), pixel).mul(smoothstep(0.5, 0.8, at.x.div(box.x.max(0.0001))).max(homing)).mul(torn.mul(-0.55).add(1));
  // Torn light goes bad on its way up.
  const own = mix(tint.xyz, vec3(...light.wound), torn.mul(smoothstep(0.42, 0.62, t))).toVar();
  const pale = mix(mix(own, vec3(1.7, 1.2, 0.5), 0.8), vec3(...light.mote), homing);
  const glow = flat.sub(vec2(from, 0)).length().div(box.y.mul(1.3).max(0.0001)).oneMinus().clamp(0, 1).pow(2).mul(cover.oneMinus()).mul(step(0.0001, box.y)).mul(0.6);

  const material = paint(new SpriteNodeMaterial(), mix(own, pale, hot).mul(cover).add(tint.xyz.mul(glow)), cover);
  material.positionNode = lift(mix(head, head.add(tail).mul(0.5), length.div(seen.length().max(0.0001))), 0.6);
  material.rotationNode = atan(seen.y, seen.x.add(0.00001));
  material.scaleNode = picture.mul(alive);
  const sparks = new Sprite(material);
  sparks.renderOrder = 8;
  return sparks;
}

/** Comets of witchfire, drawn on ribbons that follow the way they came. */
function createComets(pool: Pool, time: Value, noise: Texture): Mesh {
  const [front, middle, end] = [pool.column(0), pool.column(1), pool.column(2)];
  const seed = front.w;
  const strength = middle.w;
  const ahead = 0.5;
  const breadth = 1.1;

  const first = middle.xyz.sub(front.xyz);
  const second = end.xyz.sub(middle.xyz);
  const length = first.length().add(second.length()).max(0.02).toVar();
  const along = mix(-ahead, length.add(0.1), uv().y).toVar();
  const part = along.div(length).clamp(0, 1).toVar();
  const spine = mix(mix(front.xyz, middle.xyz, part), mix(middle.xyz, end.xyz, part), part);
  const back = normalize(mix(first, second, part).add(vec3(0, 0.00001, 0))).toVar();
  const place = spine.add(back.mul(along.sub(part.mul(length)))).toVar();
  const side = normalize(cross(back, cameraPosition.sub(place)));

  const x = uv().x.sub(0.5).mul(breadth);
  const y = along.toVertexStage();
  const far = y.div(length.toVertexStage()).clamp(0, 1).toVar();
  const pixel = fwidth(x).max(0.0001).toVar();
  const beat = time.mul(3.1).add(seed.mul(0.37));
  const wave = sin(y.mul(7).sub(time.mul(24)).add(seed)).mul(0.07).mul(far);
  const licks = texture(noise, vec2(x.mul(0.5).add(seed.mul(0.19)), y.mul(0.24).sub(beat.mul(0.5)))).level(float(0)).g;
  const radius = strength.mul(BOLT_RADIUS);
  const off = x.add(wave).abs();
  const drop = (wide: Value, long: number, bite: number): Value => {
    const down = far.div(long);
    const tail = wide.mul(down.oneMinus().max(0).pow(0.72)).sub(licks.mul(down).mul(bite)).sub(off).sub(down.pow(4).mul(0.05));
    return select(y.lessThan(0), wide.sub(vec2(x, y).length()), tail);
  };
  const outer = drop(radius, 1, 0.24).toVar();
  const body = drop(radius.mul(0.74), 0.78, 0.2);
  const heart = drop(radius.mul(0.42), 0.36, 0.05);
  const cover = crisp(outer, pixel).toVar();
  const flat = mix(
    mix(vec3(...light.mintDeep), vec3(...light.mint), crisp(body, pixel)),
    vec3(...light.warm),
    crisp(heart, pixel),
  );
  const halo = vec2(x, y.max(0).mul(0.55).add(y.min(0))).length().div(0.5).oneMinus().clamp(0, 1).pow(2).mul(strength);

  const material = paint(
    new MeshBasicNodeMaterial(),
    flat.mul(cover).add(vec3(0.02, 0.5, 0.3).mul(halo).mul(cover.oneMinus()).mul(0.5)),
    cover,
  );
  material.positionNode = lift(place.add(side.mul(uv().x.sub(0.5).mul(breadth))).mul(step(0.001, strength)), 0.3);
  const comets = new Mesh(new PlaneGeometry(1, 1, 1, 14), material);
  comets.renderOrder = 9;
  return comets;
}

interface Trail {
  id: number;
  /** The picture in which its bolt was last seen. */
  seen: number;
  strength: number;
  readonly seed: number;
  readonly head: Vector3;
  readonly middle: Vector3;
  readonly end: Vector3;
}

/** Pulls a point along like a rope when its leader gets too far away. */
function drag(point: Vector3, leader: Vector3, rope: number): void {
  const distance = point.distanceTo(leader);
  if (distance > rope) point.lerp(leader, 1 - rope / distance);
}

/** Everything that flashes and flies in a fight, in five draw calls. */
export function createEffects(noise: Texture, witchlight: Vector3): Effects {
  const clock = createClock();
  const { time } = clock;
  const rings = createPool(RINGS, 4);
  const bursts = createPool(BURSTS, 4);
  const scraps = createPool(SCRAPS, 4);
  const sparks = createPool(SPARKS, 4);
  const comets = createPool(BOLTS, 3);
  const pools = [rings, bursts, scraps, sparks, comets];

  const object = new Group();
  object.name = 'Effects';
  // Every part is drawn from the first picture on, though empty, so that all shaders exist before the first shot.
  const parts = [
    createRings(rings, time, noise),
    createBursts(bursts, time, noise),
    createScraps(scraps, time, noise),
    createSparks(sparks, time, witchlight),
    createComets(comets, time, noise),
  ];
  parts.forEach((part, index) => {
    part.frustumCulled = false;
    pools[index]?.attach(part);
    object.add(part);
  });

  const random = createRandom(4242);
  const between = (from: number, to: number): number => from + random.next() * (to - from);
  // Half numbers stay in the same whole number when the shader's rounding is a little off.
  const seed = (): number => random.int(1, 900) + 0.5;

  const ring = (at: Vector3, up: number, radius: number, life: number, width: number, jag: number, rim: Rgb, body: Rgb, cover: number): void => {
    const start = clock.read();
    const i = rings.claim(start + life);
    put(rings.data, i, at.x, at.y + up + 0.05, at.z, start);
    put(rings.data, i + 4, radius, life, seed(), jag);
    put(rings.data, i + 8, rim[0], rim[1], rim[2], width);
    put(rings.data, i + 12, body[0], body[1], body[2], cover);
  };
  /** With no spikes it is a column of light. */
  const burst = (at: Vector3, up: number, size: number, life: number, spikes: number, swirl: number, edge: number, rim: Rgb, core: Rgb): void => {
    const start = clock.read();
    const i = bursts.claim(start + life);
    put(bursts.data, i, at.x, at.y + up, at.z, start);
    put(bursts.data, i + 4, size, life, seed(), spikes);
    put(bursts.data, i + 8, rim[0], rim[1], rim[2], edge);
    put(bursts.data, i + 12, core[0], core[1], core[2], swirl);
  };
  const scrap = (
    x: number, y: number, z: number, vx: number, vy: number, vz: number,
    life: number, size: number, rise: number, burns: number, body: Rgb,
  ): void => {
    const start = clock.read();
    const i = scraps.claim(start + life);
    put(scraps.data, i, x, y, z, start);
    put(scraps.data, i + 4, vx, vy, vz, life);
    put(scraps.data, i + 8, size, seed(), rise, burns);
    put(scraps.data, i + 12, body[0], body[1], body[2], between(-7, 7));
  };
  const spark = (
    x: number, y: number, z: number, vx: number, vy: number, vz: number,
    life: number, size: number, stretch: number, rise: number, hang: number, tint: Rgb, delay = 0, way = seed(),
  ): void => {
    const start = clock.read() + delay;
    const i = sparks.claim(start + life);
    put(sparks.data, i, x, y, z, start);
    put(sparks.data, i + 4, vx, vy, vz, life);
    put(sparks.data, i + 8, size, stretch, rise, hang);
    put(sparks.data, i + 12, tint[0], tint[1], tint[2], way);
  };

  const trails: Trail[] = Array.from({ length: BOLTS }, (_, index) => ({
    id: -1,
    seen: 0,
    strength: 0,
    seed: index * 7.3,
    head: new Vector3(),
    middle: new Vector3(),
    end: new Vector3(),
  }));
  let picture = 0;
  let previous = 0;

  const trailOf = (id: number): Trail | undefined => {
    let free: Trail | undefined;
    for (const trail of trails) {
      if (trail.strength > 0 && trail.id === id) return trail;
      if (trail.strength <= 0) free ??= trail;
    }
    return free;
  };

  return {
    object,

    drawBolts(bolts) {
      const now = clock.read();
      const passed = Math.min(0.1, Math.max(0, now - previous));
      previous = now;
      picture += 1;

      for (const { id, position, direction } of bolts) {
        const trail = trailOf(id);
        if (!trail) break;
        if (trail.strength <= 0) {
          trail.id = id;
          trail.middle.copy(position).addScaledVector(direction, -0.1);
          trail.end.copy(position).addScaledVector(direction, -0.2);
        }
        trail.seen = picture;
        trail.strength = 1;
        trail.head.copy(position);
        drag(trail.middle, trail.head, TAIL[0]);
        drag(trail.end, trail.middle, TAIL[1]);
      }

      let count = 0;
      for (const trail of trails) {
        if (trail.strength <= 0) continue;
        if (trail.seen !== picture) {
          // The bolt is gone. Its tail still arrives and burns out.
          trail.strength -= passed / TAIL_FADE;
          if (trail.strength <= 0) continue;
          drag(trail.middle, trail.head, TAIL[0] * trail.strength);
          drag(trail.end, trail.middle, TAIL[1] * trail.strength);
        }
        const { head, middle, end } = trail;
        const i = count * 12;
        put(comets.data, i, head.x, head.y, head.z, trail.seed);
        put(comets.data, i + 4, middle.x, middle.y, middle.z, trail.strength);
        put(comets.data, i + 8, end.x, end.y, end.z, 0);
        count += 1;
      }
      comets.fill(count);

      if (clock.pictures() < 3) return;
      for (const pool of pools) pool.rest(now);
    },

    fire(at) {
      burst(at, 0, 0.85, 0.18, 6, 0.1, 0.07, light.mint, light.warm);
      for (let n = 0; n < 4; n += 1) {
        const angle = between(0, Math.PI * 2);
        const pace = between(2, 4.5);
        const x = Math.cos(angle);
        const z = Math.sin(angle);
        spark(at.x + x * 0.4, at.y, at.z + z * 0.4, x * pace, between(1, 4), z * pace, between(0.25, 0.4), between(0.1, 0.15), 0.05, -7, 0, light.mint);
      }
    },

    hit(at) {
      burst(at, 0, 1, 0.27, 7, 0, 0.08, light.mint, light.warm);
      for (let n = 0; n < 6; n += 1) {
        const angle = ((n + between(0, 0.8)) / 6) * Math.PI * 2;
        const pace = between(5, 9);
        const x = Math.cos(angle);
        const z = Math.sin(angle);
        spark(at.x + x * 0.4, at.y, at.z + z * 0.4, x * pace, between(0, 6), z * pace, between(0.3, 0.45), between(0.11, 0.18), 0.05, -9, 0, light.mint);
      }
    },

    fall(at, size) {
      ring(at, size * -0.6, size * 1.25, 0.5, 0.5, 0.2, light.emberDeep, light.shadow, 0.9);
      burst(at, 0, size * 0.9, 0.42, 9, 0.12, 0.022, light.ember, light.shadow);
      for (let n = 0; n < 12; n += 1) {
        const angle = ((n + between(0, 0.9)) / 12) * Math.PI * 2;
        const out = between(3.5, 8) * size * 0.5;
        const x = Math.cos(angle);
        const z = Math.sin(angle);
        scrap(
          at.x + x * size * 0.2, at.y + size * between(-0.3, 0.35), at.z + z * size * 0.2,
          x * out, between(1, 5), z * out,
          between(0.75, 1.2), size * between(0.26, 0.48), between(0.8, 2.2), 1, light.shadow,
        );
      }
      for (let n = 0; n < 8; n += 1) {
        const angle = between(0, Math.PI * 2);
        const out = between(1, 5) * size * 0.5;
        scrap(
          at.x, at.y + size * between(-0.3, 0.4), at.z,
          Math.cos(angle) * out, between(2, 6), Math.sin(angle) * out,
          between(0.8, 1.3), size * between(0.09, 0.16), between(1.2, 2.6), 1, light.ash,
        );
      }
      for (let n = 0; n < 9; n += 1) {
        const angle = between(0, Math.PI * 2);
        const out = between(1, 6);
        spark(
          at.x, at.y + size * between(-0.3, 0.2), at.z, Math.cos(angle) * out, between(1, 6), Math.sin(angle) * out,
          between(0.6, 1.2), between(0.07, 0.12), 0.05, 1, 0, light.ember,
        );
      }
      const distance = at.distanceTo(witchlight);
      const motes = 5 + random.int(0, 3);
      for (let n = 0; n < motes; n += 1) {
        const angle = ((n + between(0, 0.8)) / motes) * Math.PI * 2;
        const out = between(2.5, 5.5);
        const x = Math.cos(angle) * out;
        const y = between(4, 8);
        const z = Math.sin(angle) * out;
        const hang = between(0.45, 0.75);
        const life = hang + 0.8 + distance * 0.045 + between(0, 0.25);
        const drop = between(0.2, 0.26);
        const way = seed();
        // The sparkles take the same way a moment later.
        for (let late = 0; late < 3; late += 1) {
          spark(at.x, at.y, at.z, x, y, z, life, drop / (1 + late), 0, 0, hang, light.mint, late * 0.06, way);
        }
      }
    },

    hurt(at) {
      ring(at, -0.8, 6, 0.85, 0.42, 0.2, light.wound, light.woundDeep, 0.88);
      ring(at, -0.8, 4, 0.7, 0.3, 0.25, light.wound, light.shadow, 0.8);
      burst(at, 0.6, 2.2, 0.42, 11, 0.1, 0.02, light.wound, light.woundDeep);
      for (let n = 0; n < 12; n += 1) {
        const angle = ((n + between(0, 0.8)) / 12) * Math.PI * 2;
        const out = between(0.5, 2);
        const x = Math.cos(angle);
        const z = Math.sin(angle);
        spark(at.x + x * 0.6, at.y + between(-0.5, 0.4), at.z + z * 0.6, x * out, between(8, 22), z * out, between(0.5, 1), between(0.2, 0.36), -0.2, 0, 0, light.mint);
      }
    },

    raise(at) {
      ring(at, 0, 2.9, 0.65, 0.34, 0, light.mintPale, light.mintDeep, 0);
      burst(at, 0, 1.15, 0.9, 0, 0, 0, light.mint, light.mint);
      for (let n = 0; n < 16; n += 1) {
        const angle = ((n + between(0, 0.9)) / 16) * Math.PI * 2;
        const out = between(1.2, 3.4);
        const x = Math.cos(angle);
        const z = Math.sin(angle);
        scrap(
          at.x + x * 0.6, at.y + 0.1, at.z + z * 0.6, x * out, between(4, 8), z * out,
          between(0.6, 0.9), between(0.24, 0.42), -17, 0, n % 3 === 0 ? light.leaf : light.earth,
        );
      }
    },
  };
}
