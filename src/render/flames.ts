import { BufferGeometry, Float32BufferAttribute, Mesh, MeshBasicNodeMaterial, type Texture } from 'three/webgpu';
import {
  cameraWorldMatrix,
  float,
  floor,
  fract,
  fwidth,
  hash,
  mix,
  positionGeometry,
  select,
  sin,
  smoothstep,
  step,
  texture,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import { crisp, lift, paint, type Point, type Pool, type Value } from './pool';

/** A fire that burns for as long as it is drawn. */
export interface Flame {
  /** Stays the same for as long as the fire burns, so that its flicker does not jump. */
  readonly id: number;
  /** The foot of the fire. */
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** Height in units at full strength, 0.8 to 2.3. */
  readonly size: number;
  /** 0 is out, 1 is full strength. */
  readonly strength: number;
}

/** How many instances one fire takes up. */
export const FLAME_LAYERS = 3;
/** Outline of the picture one fire is drawn in, from its foot to its tip: height and half the width. */
const OUTLINE = [[-0.06, 0.34], [0.12, 0.46], [0.62, 0.42], [1.34, 0.16]] as const;
/** Sparks that fly off every fire. */
const SPARKS = 2;
/** Tongues that rise along the sides, tear off and burn out. */
const RISING = 4;

/** One picture for the fire and a tiny one for each spark. z tells them apart: 0 is the fire. */
function createShape(): BufferGeometry {
  const corners = OUTLINE.flatMap(([y, half]) => [-half, y, 0, half, y, 0]);
  const strip = OUTLINE.slice(1).flatMap((_, row) => [0, 1, 2, 2, 1, 3].map((corner) => row * 2 + corner));
  for (let spark = 1; spark <= SPARKS; spark += 1) {
    const first = corners.length / 3;
    corners.push(-1, -1, spark, 1, -1, spark, -1, 1, spark, 1, 1, spark);
    strip.push(...[0, 1, 2, 2, 1, 3].map((corner) => first + corner));
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(corners, 3));
  geometry.setIndex(strip);
  return geometry;
}

/** Distance to the edge of a tongue with a round foot and a long, sharp tip, positive inside. It is widest at a quarter of its length. */
function tongue(at: Point, length: Value, width: Value): Value {
  const h = at.y.div(length).clamp(0, 1);
  const beyond = at.y.sub(h.mul(length)).abs();
  return h.sqrt().mul(h.oneMinus().pow(1.5)).mul(3.08).mul(width).sub(at.x.abs()).sub(beyond);
}

/**
 * Every fire that burns right now, in one draw call. Each one comes in three layers: first the mint tongues of all
 * fires, then all golden hearts, then what is hottest in them. So a row of fires burns as one, and it never turns
 * white, because nothing is added up.
 */
export function createFlames(pool: Pool, time: Value, noise: Texture): Mesh {
  const [foot, form] = [pool.column(0), pool.column(1)];
  const seed = hash(foot.w).mul(60).toVar();
  const layer = form.z;
  const size = form.x.mul(form.y.clamp(0, 1).pow(0.7)).toVar();
  /** Counts the lives of the tongues. Small fires flicker faster. */
  const beat = time.mul(1.15).div(form.x.max(0.3).sqrt()).add(seed).toVar();

  const part = positionGeometry.z;
  // Hearts are smaller than their fires.
  const corner = positionGeometry.xy.mul(mix(vec2(1, 1), vec2(0.66, 0.5), layer.min(1))).toVar();
  const at = select(part.lessThan(0.5), corner, positionGeometry.xy).toVertexStage();
  const up = at.y.max(0).toVar();
  const pixel = fwidth(at.y).max(0.0001).toVar();
  const climb = beat.toVertexStage();
  // Waves that climb faster than the eye can follow make the edges lick.
  const wave = sin(at.y.mul(7).sub(climb.mul(7.3))).mul(0.6).add(sin(at.y.mul(12).sub(climb.mul(11.9)).add(at.x.mul(4))).mul(0.4));
  const bent = vec2(at.x.add(wave.mul(up).mul(0.085)), at.y).toVar();
  const licks = texture(noise, vec2(at.x.mul(0.34).add(climb.mul(0.013)), at.y.mul(0.2).sub(climb.mul(0.33)))).level(float(0)).g.toVar();

  const lean = sin(beat.mul(2.1)).mul(0.16).add(sin(beat.mul(3.7)).mul(0.08)).toVertexStage();
  const breath = sin(beat.mul(4.3)).mul(0.07).add(1).toVertexStage();
  const spine = bent.sub(vec2(lean.mul(up).mul(up), 0)).toVar();
  const ember = spine.sub(vec2(0, 0.13)).mul(vec2(0.62, 1)).length().toVar();
  let body: Value = tongue(spine, breath.mul(1.08), float(0.23)).max(float(0.17).sub(ember));
  for (let index = 0; index < RISING; index += 1) {
    const turn = beat.mul(0.85).add(index / RISING);
    const random = hash(floor(turn).mul(RISING).add(index)).toVar();
    const p = fract(turn).toVar();
    const side = index % 2 === 0 ? 1 : -1;
    const freed = smoothstep(0.35, 1, p);
    const gone = smoothstep(0.55, 1, p);
    const root = vec2(random.mul(0.2).add(0.08).mul(side), freed.mul(0.75).add(random.mul(0.06)));
    const reach = smoothstep(0, 0.5, p).mul(0.55).add(0.25).mul(gone.mul(-0.6).add(1)).mul(random.mul(0.4).add(0.8));
    const width = smoothstep(0, 0.3, p).mul(gone.oneMinus()).mul(0.125);
    const grown = vec4(root, reach, width).toVertexStage();
    const curl = random.sub(0.4).mul(side).mul(1.3).toVertexStage();
    const from = bent.sub(grown.xy);
    // Very thin tongues sink away, or they would end as a hairline.
    const sunk = float(0.05).sub(grown.w).max(0).mul(1.5);
    body = body.max(tongue(from.sub(vec2(curl.mul(from.y).mul(from.y), 0)), grown.z.max(0.01), grown.w).sub(sunk));
  }
  const edge = body.sub(licks.sub(0.3).mul(up).mul(0.11)).toVar();
  const mint = mix(
    mix(vec3(0, 0.2, 0.14), vec3(0.01, 0.66, 0.38), crisp(edge.sub(up.mul(0.012)).sub(0.03), pixel)),
    vec3(0.08, 1.05, 0.6),
    crisp(edge.sub(up.mul(0.03)).sub(0.1), pixel),
  );
  // Two small golden tongues wander from side to side past the big one.
  const flicker = vec4(
    sin(beat.mul(1.7)).mul(0.2),
    sin(beat.mul(4.1)).mul(0.08).add(0.34),
    sin(beat.mul(2.3).add(2)).mul(0.2),
    sin(beat.mul(5.3)).mul(0.07).add(0.27),
  ).toVertexStage();
  const heart = tongue(spine, breath.mul(0.54), float(0.125))
    .max(tongue(spine.sub(vec2(flicker.x, 0)), flicker.y, float(0.1)))
    .max(tongue(spine.sub(vec2(flicker.z, 0)), flicker.w, float(0.09)))
    .max(float(0.09).sub(spine.sub(vec2(0, 0.1)).mul(vec2(0.36, 1)).length()))
    .sub(licks.sub(0.35).mul(0.07));
  const depth = layer.toVertexStage().toVar();
  const isHeart = depth.min(1).toVar();
  const cover = crisp(mix(edge, heart.sub(depth.sub(1).mul(0.042)), isHeart), pixel).mul(mix(0.88, 1, isHeart)).mul(smoothstep(-0.05, 0.08, at.y));
  const fire = mix(mint, mix(vec3(1.3, 0.5, 0.09), vec3(1.6, 1.02, 0.34), depth.sub(1)), isHeart);
  const glow = edge.div(0.08).add(1).clamp(0, 1).pow(2).mul(cover.oneMinus()).mul(isHeart.oneMinus()).mul(up.mul(4).min(1));

  // Sparks fly off now and then and turn from gold to mint.
  const flight = beat.mul(0.6).add(part.mul(0.37)).toVar();
  const chance = hash(floor(flight).add(part.mul(97))).toVar();
  const flown = fract(flight).toVar();
  const spark = vec2(
    chance.sub(0.5).mul(0.5).add(sin(flown.mul(9).add(seed)).mul(flown).mul(0.12)),
    flown.mul(1.7).add(0.3),
  ).add(positionGeometry.xy.mul(0.045).mul(sin(flown.mul(Math.PI))).mul(step(0.35, chance)).mul(step(1.5, layer)));
  const dot = crisp(at.x.abs().add(at.y.abs()).oneMinus(), pixel);
  const glowing = mix(vec3(1.7, 1.1, 0.35), vec3(0.1, 1, 0.6), flown.toVertexStage());

  const isFire = part.toVertexStage().lessThan(0.5);
  const seen = select(isFire, cover, dot).toVar();
  const material = paint(new MeshBasicNodeMaterial(), select(isFire, fire.mul(seen).add(vec3(0.01, 0.14, 0.08).mul(glow)), glowing.mul(seen)), seen);
  const place = select(part.lessThan(0.5), corner, spark).mul(size).toVar();
  // The picture faces the camera, but it is as deep in the scene as a fire that stands upright.
  material.positionNode = lift(foot.xyz.add(cameraWorldMatrix.mul(vec4(place, 0, 0)).xyz), place.y.max(0).mul(0.8).add(0.5));
  const flames = new Mesh(createShape(), material);
  flames.renderOrder = 5;
  return flames;
}
