import {
  CustomBlending,
  type Node,
  type Object3D,
  OneFactor,
  OneMinusSrcAlphaFactor,
  Sprite,
  SpriteNodeMaterial,
  type Texture,
  Vector4,
} from 'three/webgpu';
import { atan, dFdx, dFdy, float, fwidth, mix, select, sin, smoothstep, sqrt, texture, time, uniform, uv, vec2, vec3 } from 'three/tsl';

/** Size of the picture the flame is drawn in, with room for wisps that fly off. */
const WIDTH = 4.4;
const HEIGHT = 5.2;
/** How far the picture reaches below the foot of the flame. */
const BELOW = 0.35;

/** Tongues that rise along the sides, tear off and dissolve. */
const RISING = 4;
/** Seconds one of them takes from the first bulge to nothing. */
const LIFETIME = 4.6;
/** Where along a tongue its hook begins, from 0 at the root to 1 at the tip. */
const HOOK = 0.55;
const MAIN_HOOK = 0.7;

type Value = Node<'float'>;
type Point = Node<'vec2'>;

/** A curved, pointed tongue, packed into the numbers the shader reads. */
interface Horn {
  /** Root x and y, then the direction it grows in as x and y. */
  readonly root: Vector4;
  /** Curl of the lower part, curl of the hook, length, width. */
  readonly form: Vector4;
}

const createHorn = (): Horn => ({ root: new Vector4(0, 0, 0, 1), form: new Vector4(0.1, 0.1, 1, 0) });

/** The shader divides by a curl, so it must never be exactly zero. */
const bend = (curl: number): number => (Math.abs(curl) < 0.004 ? 0.004 : curl);

function setHorn(horn: Horn, x: number, y: number, lean: number, curl: number, hook: number, length: number, width: number): void {
  horn.root.set(x, y, Math.sin(lean), Math.cos(lean));
  horn.form.set(bend(curl), bend(hook), length, width);
}

/** The point at a distance along a horn's lower part, and the direction it grows in there. */
function walkAlong(horn: Horn, distance: number): { x: number; y: number; lean: number } {
  const { x, y, z, w } = horn.root;
  const curl = horn.form.x;
  const side = (1 - Math.cos(curl * distance)) / curl;
  const up = Math.sin(curl * distance) / curl;
  return { x: x + side * w + up * z, y: y - side * z + up * w, lean: Math.atan2(z, w) + curl * distance };
}

const ramp = (from: number, to: number, value: number): number => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** A fixed random number from 0 to 1 for every pair of whole numbers. */
const pick = (a: number, b: number): number => {
  const value = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return value - Math.floor(value);
};

/** Decides how every part of the flame stands at a given moment. */
function createPose() {
  const main = createHorn();
  const heart = createHorn();
  const crown = createHorn();
  const rising = Array.from({ length: RISING }, createHorn);
  /** How far every loose tongue has dissolved, from 0 to 1. The crown comes last. */
  const age: number[] = Array.from({ length: RISING + 1 }, () => 0);
  let breath = 0;
  let last = Number.NaN;

  const update = (now: number): void => {
    if (now === last) return;
    last = now;
    // Rhythms that never line up, so the flame never repeats itself.
    breath = Math.sin(now * 1.15 + 0.7 * Math.sin(now * 0.31)) * 0.75 + Math.sin(now * 0.53 + 1.3) * 0.25;
    const swing = now * 0.92 + 0.9 * Math.sin(now * 0.27);

    // The main tongue stands in an S that swings over like a slow whip: leaning one way, bending back, hooking over.
    const lean = Math.sin(swing) * 0.13;
    const curl = Math.sin(swing - 0.8) * -0.26;
    // The hook lingers on each side and hurries across the middle.
    const hook = Math.tanh(2.4 * Math.sin(swing - 0.5)) * (1.5 + 0.2 * Math.sin(now * 0.41));
    // Now and then its tip stretches, lets go of a wisp and falls back.
    const crownTurn = now / 5.3 + 0.06 * Math.sin(now * 0.29);
    const crownCycle = Math.floor(crownTurn);
    const c = crownTurn - crownCycle;
    const stretch = ramp(0, 0.45, c) - ramp(0.45, 0.72, c);
    const stretched = 3.2;
    setHorn(main, 0, 0.8, lean, curl, hook, stretched + breath * 0.08 - (1 - stretch) * 0.4, 0.62 + breath * 0.02);

    const away = ramp(0.42, 1, c);
    const drift = pick(crownCycle, 5) - 0.5;
    const wisp = 1.35;
    // It starts out hidden in the main tongue, with its hook in the same place.
    const start = walkAlong(main, stretched * MAIN_HOOK - wisp * HOOK);
    setHorn(
      crown,
      start.x + drift * 0.8 * away,
      start.y + away * 1.8,
      start.lean + drift * away,
      curl + drift * away,
      hook * (1.6 + 0.4 * away),
      wisp * (1 + 0.15 * stretch - 0.5 * away),
      0.27 * ramp(0.3, 0.45, c) * (1 - ramp(0.55, 1, c)),
    );
    age[RISING] = ramp(0.55, 0.95, c);

    for (const [index, horn] of rising.entries()) {
      const turn = now / LIFETIME + index / RISING + 0.05 * Math.sin(now * 0.23 + index * 2.1);
      const cycle = Math.floor(turn);
      const p = turn - cycle;
      const random = (salt: number): number => pick(cycle * 13 + index, salt);
      const side = index % 2 === 0 ? -1 : 1;
      const size = 0.78 + random(1) * 0.36;
      const grown = ramp(0, 0.5, p);
      const freed = ramp(0.42, 1, p);
      const gone = ramp(0.6, 1, p);
      age[index] = gone;
      setHorn(
        horn,
        side * (0.6 + 0.04 * freed),
        0.4 + random(2) * 0.2 + freed * 2.2,
        side * (0.03 + 0.08 * freed),
        side * (-0.12 + 0.5 * freed),
        side * (0.5 + 0.8 * grown + 0.9 * freed) * (0.7 + 0.5 * random(3)),
        (1.2 + 1.15 * grown) * size * (1 - 0.6 * gone),
        0.36 * size * ramp(0, 0.3, p) * (1 - gone),
      );
    }

    setHorn(heart, 0.27 + lean, 0.7, 0.2 + lean, 0.1, Math.sin(swing * 1.3) * 1.2, 1 + 0.2 * Math.sin(now * 0.77), 0.25);
  };
  update(0);
  return { main, heart, loose: [...rising, crown], age, breath: () => breath, update };
}

/** Straightens a circular bend: x becomes the distance to the side, y the distance along the bend. */
function unbend(point: Point, curl: Value): Point {
  const up = point.y.mul(curl);
  const across = point.x.mul(curl).oneMinus();
  return vec2(sqrt(up.mul(up).add(across.mul(across))).oneMinus(), atan(up, across)).div(curl);
}

/** Where a point lies in a bent tongue: how far to the side, and how far along it from 0 to 1. */
function straighten(point: Point, root: Node<'vec4'>, form: Node<'vec4'>, hook: number): Point {
  const from = point.sub(root.xy);
  const upright = vec2(from.x.mul(root.w).sub(from.y.mul(root.z)), from.dot(root.zw));
  const lower = unbend(upright, form.x).toVar();
  const start = form.z.mul(hook);
  const hooked = unbend(lower.sub(vec2(0, start)), form.y).add(vec2(0, start));
  return select(lower.y.greaterThan(start), hooked, lower).div(vec2(1, form.z)).toVar();
}

/** Distance to the edge of a drop with a slim root and a sharp tip, positive inside. */
function drop(place: Point, length: Value, width: Value): Value {
  const h = place.y.clamp(0, 1);
  const beyond = place.y.sub(h).abs().mul(length);
  return h.pow(0.8).mul(h.oneMinus()).mul(3.44).mul(width).sub(place.x.abs()).sub(beyond);
}

const ball = (point: Point, height: number, radius: Value): Value => radius.sub(point.sub(vec2(0, height)).length());

/** Joins two shapes, with a soft hollow of the given size between them. */
function join(a: Value, b: Value, softness: number): Value {
  const near = float(softness).sub(a.sub(b).abs()).max(0);
  return a.max(b).add(near.mul(near).mul(0.25 / softness));
}

/** Turns a distance into a crisp edge that is one pixel wide at every size. */
function cover(edge: Value, pixel: Value): Value {
  // Where a bend closes on itself the distance jumps, which must not count as a slope.
  const perPixel = vec2(dFdx(edge), dFdy(edge)).length().clamp(pixel.mul(0.2), pixel.mul(3));
  return edge.div(perPixel).add(0.5).clamp(0, 1);
}

/** The magical flame, drawn as living shapes: mint tongues, a pale middle and a warm heart. */
export function createFlame(noise: Texture): Object3D {
  const pose = createPose();
  const follow = (value: Vector4) =>
    uniform(value).onRenderUpdate(({ time: now }) => {
      pose.update(now);
      return undefined;
    });
  const followNumber = (read: () => number) =>
    uniform(0).onRenderUpdate(({ time: now }) => {
      pose.update(now);
      return read();
    });
  const trace = (point: Point, horn: Horn, hook = HOOK) => {
    const form = follow(horn.form);
    return { place: straighten(point, follow(horn.root), form, hook), length: form.z, width: form.w };
  };

  const at = uv().sub(vec2(0.5, 0)).mul(vec2(WIDTH, HEIGHT)).sub(vec2(0, BELOW)).toVar();
  const breath = followNumber(pose.breath);

  // Waves that climb make the edges flow, more so towards the tips.
  const wave = sin(at.y.mul(2).sub(time.mul(1.9)).add(at.x.mul(0.8))).mul(0.6)
    .add(sin(at.y.mul(3.5).sub(time.mul(3.1)).sub(at.x.mul(1.3))).mul(0.4));
  const point = at.add(vec2(wave.mul(smoothstep(0.2, 2.8, at.y)).mul(0.13), 0)).toVar();
  // Rising noise: long streaks for the inside, small specks that eat away old wisps.
  const streaks = texture(noise, vec2(point.x.mul(0.3), at.y.mul(0.11).sub(time.mul(0.09)))).level(float(2)).r;
  const specks = texture(noise, vec2(at.x.mul(0.2), at.y.mul(0.2).sub(time.mul(0.1)))).g;

  const main = trace(point, pose.main, MAIN_HOOK);
  const loose = pose.loose
    .map((horn, index) => {
      const { place, length, width } = trace(point, horn);
      const eaten = specks.mul(followNumber(() => pose.age[index] ?? 0)).mul(0.3);
      // Very thin tongues sink away, or they would end as a hairline with a glow of its own.
      const sunk = float(0.1).sub(width).max(0).mul(6);
      return drop(place, length, width).sub(eaten).sub(sunk);
    })
    .reduce((all, next) => all.max(next))
    .toVar();

  const outer = join(
    join(ball(point, 1.16, breath.mul(0.04).add(1.16)), drop(main.place, main.length, main.width), 0.4),
    loose,
    0.1,
  ).toVar();
  const middle = join(
    join(
      ball(point, 1, breath.mul(0.045).add(0.87)),
      drop(main.place.mul(vec2(1, 1.13)), main.length, main.width.mul(0.66)),
      0.35,
    ),
    loose.sub(0.16),
    0.3,
  ).toVar();
  const heart = trace(point, pose.heart);
  const core = join(
    join(
      ball(point, 0.88, breath.mul(0.06).add(0.6)),
      drop(main.place.mul(vec2(1, 1.95)), main.length, main.width.mul(0.5)),
      0.25,
    ),
    drop(heart.place, heart.length, heart.width),
    0.14,
  ).toVar();

  const height = at.y.div(3.6);
  // Fine lines that wander upwards through the outer mint, like the grain of old wood.
  const grain = float(1).sub(smoothstep(0.012, 0.03, streaks.sub(0.5).abs())).mul(0.25).add(1);
  // Linear light, chosen so that the palette's mint and cream come out after tone mapping and bloom.
  const mint = mix(vec3(0, 0.23, 0.19), vec3(0, 0.32, 0.21), smoothstep(0, 0.5, height));
  const outerColor = mix(mint, vec3(0, 0.48, 0.29), smoothstep(0.45, 1, height)).mul(grain);
  const middleColor = mix(vec3(0, 0.44, 0.26), vec3(0.05, 0.78, 0.46), smoothstep(0.1, 0.75, height));
  // Only the hot inside passes the bloom threshold, and it grows and shrinks with the breath.
  const hot = smoothstep(breath.mul(-0.03).add(0.05), breath.mul(-0.09).add(0.46), core);
  const coreColor = mix(vec3(1.08, 0.74, 0.25), vec3(1.5, 1.3, 0.62), hot);

  const pixel = fwidth(at.y).toVar();
  const outerCover = cover(outer, pixel).toVar();
  // A thin veil of light around the edge that ends well before the shapes stop being exact.
  const glow = outer.div(0.26).add(1).clamp(0, 1).pow(2).mul(outerCover.oneMinus()).mul(0.17);
  const flat = mix(mix(outerColor, middleColor, cover(middle, pixel)), coreColor, cover(core, pixel));

  const material = new SpriteNodeMaterial({ transparent: true, depthWrite: false, fog: false });
  // The colour already includes the coverage, so the glow can add light without hiding what is behind it.
  material.blending = CustomBlending;
  material.blendSrc = OneFactor;
  material.blendDst = OneMinusSrcAlphaFactor;
  material.colorNode = flat.mul(outerCover).add(vec3(0.02, 0.6, 0.36).mul(glow));
  material.opacityNode = outerCover;

  const flame = new Sprite(material);
  flame.name = 'Flame';
  flame.center.set(0.5, BELOW / HEIGHT);
  flame.scale.set(WIDTH, HEIGHT, 1);
  flame.renderOrder = 3;
  return flame;
}
