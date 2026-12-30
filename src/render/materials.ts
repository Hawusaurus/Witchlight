import {
  type DirectionalLight,
  DoubleSide,
  type HemisphereLight,
  MeshBasicNodeMaterial,
  MeshLambertNodeMaterial,
  type Node,
  type NodeBuilder,
  type PointLight,
  type Vector3,
} from 'three/webgpu';
import {
  cameraPosition,
  cameraProjectionMatrix,
  cameraViewMatrix,
  color,
  float,
  Fn,
  getScreenPosition,
  mix,
  normalLocal,
  normalWorld,
  positionGeometry,
  positionLocal,
  positionWorld,
  screenUV,
  sin,
  smoothstep,
  time,
  uniform,
  varyingProperty,
  vec3,
  vec4,
  vertexColor,
} from 'three/tsl';
import { facingLamps } from './lamp-light';
import { palette } from './palette';

export interface MatteOptions {
  /** Where the Witchlight is, for the light that catches the edges. */
  readonly light: Vector3;
  /** The light of the towers around a surface. */
  readonly lamps: Node<'vec3'>;
  /** How far the wind moves the model at a height of one unit. */
  readonly sway?: number;
}

/** Everything that lights up the night, apart from the towers. */
export interface NightSources {
  readonly sky: HemisphereLight;
  readonly moon: DirectionalLight;
  /** The Witchlight at full strength. */
  readonly witchlight: PointLight;
}

/**
 * The light that falls on a surface, worked out the way Three.js does it. Only for
 * surfaces that do it at their corners or in advance; all others leave it to Three.js.
 */
export function nightLight(
  { sky, moon, witchlight }: NightSources,
  normal: Node<'vec3'>,
  toWitchlight: Node<'vec3'>,
  shade: { readonly moon: Node<'float'>; readonly witchlight: Node<'float'> },
): { readonly bySky: Node<'vec3'>; readonly byWitchlight: Node<'vec3'> } {
  const fromSky = mix(uniform(sky.groundColor), uniform(sky.color), normal.y.mul(0.5).add(0.5)).mul(sky.intensity);
  const fromMoon = uniform(moon.color)
    .mul(moon.intensity)
    .mul(normal.dot(uniform(moon.position.clone().normalize())).max(0))
    .mul(shade.moon);
  const distance = toWitchlight.length();
  const fading = distance
    .pow(witchlight.decay)
    .max(0.01)
    .reciprocal()
    .mul(float(1).sub(distance.div(witchlight.distance).pow(4)).clamp(0, 1).pow(2));
  const fromWitchlight = uniform(witchlight.color)
    .mul(witchlight.intensity)
    .mul(fading)
    .mul(normal.dot(toWitchlight.div(distance)).max(0))
    .mul(shade.witchlight);
  return { bySky: fromSky.add(fromMoon).div(Math.PI), byWitchlight: fromWitchlight.div(Math.PI) };
}

/** What thin leaves and blades need to know to work out their light by themselves. */
export interface LeafOptions extends NightSources {
  /** Where the Witchlight's light is in the world. */
  readonly source: Vector3;
  /** How much of the moon's light (x) and of the Witchlight (y) reaches a spot on the ground. */
  shadeAt(spot: Node<'vec3'>): Node<'vec2'>;
  /** The light of the towers around a spot. */
  readonly lampTint: Node<'vec3'>;
  readonly sway?: number;
}

/** How bright the Witchlight burns, from 0 to 1. */
export const witchlightStrength = uniform(1);
/** Share of its full light that it casts around itself. A weak flame still lights up the glade a little. */
export const witchlightPower = uniform(1);

/** Where a model would be without the wind. */
const stillPosition = varyingProperty('vec3', 'vStillPosition');

/** Where this spot of a model was on the screen when its shadows were painted: the same place, but without any wind. */
export function stillOnScreen(): Node<'vec2'> {
  return Fn((builder: NodeBuilder) => {
    const { positionNode } = builder.material as MeshLambertNodeMaterial;
    if (!positionNode) return screenUV;
    return getScreenPosition(cameraViewMatrix.mul(vec4(stillPosition, 1)).xyz, cameraProjectionMatrix);
  })();
}

/** Bends a model in the wind. Instances are already in place here, so gusts can roll across the map. */
function inTheWind(sway: number): Node<'vec3'> {
  return Fn(() => {
    stillPosition.assign(positionLocal);
    const bend = positionGeometry.y.max(0).pow(1.5).mul(sway);
    const gust = sin(time.mul(1.4).add(positionLocal.x.mul(0.35)).add(positionLocal.z.mul(0.22)));
    const flutter = sin(time.mul(3.7).add(positionLocal.x.mul(1.9)).add(positionLocal.z.mul(1.3)));
    const push = bend.mul(gust.mul(0.7).add(flutter.mul(0.3)));
    return positionLocal.add(vec3(push, 0, push.mul(0.6)));
  })();
}

/** Mint light on the edges of a shape that face the Witchlight. */
function edgeLight(light: Vector3): Node<'vec3'> {
  const toLight = uniform(light).sub(positionWorld);
  const distance = toLight.length();
  const towardsLight = normalWorld.dot(toLight.div(distance)).max(0);
  const towardsCamera = normalWorld.dot(cameraPosition.sub(positionWorld).normalize()).max(0);
  const edge = float(1).sub(towardsCamera).pow(2.5);
  const reach = float(1).sub(smoothstep(6, 34, distance));
  return color(palette.mint).mul(edge.mul(towardsLight).mul(reach).mul(witchlightStrength).mul(0.55));
}

/** The one material for everything solid, so that all models look like one world. */
export function createMatteMaterial({ light, lamps, sway = 0 }: MatteOptions): MeshLambertNodeMaterial {
  const material = new MeshLambertNodeMaterial({ vertexColors: true });
  material.emissiveNode = edgeLight(light).add(lamps);
  if (sway > 0) material.positionNode = inTheWind(sway);
  return material;
}

/**
 * For grass and ferns: visible from both sides and lit softly from above. There
 * are so many blades that light for every pixel of them would be very expensive.
 * They are too small for anyone to see a difference, so this material works out
 * the same light only at their corners.
 */
export function createLeafMaterial(options: LeafOptions): MeshBasicNodeMaterial {
  const { moon, source, shadeAt, lampTint, sway = 0 } = options;
  const material = new MeshBasicNodeMaterial({ vertexColors: true, side: DoubleSide });
  if (sway > 0) material.positionNode = inTheWind(sway);

  // Mostly upwards. Otherwise every blade seen from behind would be black.
  const normal = mix(vec3(0, 1, 0), normalLocal, 0.25).normalize();
  const height = positionGeometry.y.max(0);
  /** Follows a ray of light through this spot down to the ground, where the shadows are known. */
  const onGround = (ray: Node<'vec3'>): Node<'vec3'> => positionWorld.add(ray.mul(height.div(ray.y.negate().max(0.2)).min(0.7)));

  const fromMoon = uniform(moon.position.clone().normalize().negate());
  const toWitchlight = uniform(source).sub(positionWorld);
  const { bySky, byWitchlight } = nightLight(options, normal, toWitchlight, {
    moon: shadeAt(onGround(fromMoon)).x,
    witchlight: shadeAt(onGround(toWitchlight.normalize().negate())).y,
  });
  const light = bySky.add(byWitchlight.mul(witchlightPower)).add(lampTint.mul(facingLamps(normal.y)));
  material.colorNode = light.toVertexStage();
  return material;
}

/** For the parts of a model that give off light, such as runes and mushroom gills. */
export function createGlowMaterial(): MeshBasicNodeMaterial {
  const material = new MeshBasicNodeMaterial();
  const phase = positionWorld.x.mul(0.6).add(positionWorld.z.mul(0.4));
  material.colorNode = vertexColor().rgb.mul(sin(time.mul(1.1).add(phase)).mul(0.35).add(1.5));
  return material;
}
