import { DoubleSide, MeshBasicNodeMaterial, MeshLambertNodeMaterial, type Node, type Vector3 } from 'three/webgpu';
import {
  cameraPosition,
  color,
  float,
  mix,
  normalLocal,
  normalWorld,
  positionGeometry,
  positionLocal,
  positionWorld,
  sin,
  smoothstep,
  time,
  transformNormalToView,
  uniform,
  vec3,
  vertexColor,
} from 'three/tsl';
import { palette } from './palette';

export interface MatteOptions {
  /** Where the Witchlight is, for the light that catches the edges. */
  readonly light: Vector3;
  /** The light of the towers around a surface. */
  readonly lamps: Node<'vec3'>;
  /** How far the wind moves the model at a height of one unit. */
  readonly sway?: number;
  /** For thin leaves and blades: visible from both sides and lit softly from above. */
  readonly leafy?: boolean;
}

/** How bright the Witchlight burns, from 0 to 1. */
export const witchlightStrength = uniform(1);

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
export function createMatteMaterial({ light, lamps, sway = 0, leafy = false }: MatteOptions): MeshLambertNodeMaterial {
  const material = new MeshLambertNodeMaterial({ vertexColors: true });
  if (leafy) {
    material.side = DoubleSide;
    // Without this, every blade seen from behind would turn black.
    material.normalNode = transformNormalToView(mix(vec3(0, 1, 0), normalLocal, 0.25).normalize());
    material.emissiveNode = lamps;
  } else {
    material.emissiveNode = edgeLight(light).add(lamps);
  }

  if (sway > 0) {
    // Instances are already in place here, so the wind can roll across the map.
    const bend = positionGeometry.y.max(0).pow(1.5).mul(sway);
    const gust = sin(time.mul(1.4).add(positionLocal.x.mul(0.35)).add(positionLocal.z.mul(0.22)));
    const flutter = sin(time.mul(3.7).add(positionLocal.x.mul(1.9)).add(positionLocal.z.mul(1.3)));
    const push = bend.mul(gust.mul(0.7).add(flutter.mul(0.3)));
    material.positionNode = positionLocal.add(vec3(push, 0, push.mul(0.6)));
  }
  return material;
}

/** For the parts of a model that give off light, such as runes and mushroom gills. */
export function createGlowMaterial(): MeshBasicNodeMaterial {
  const material = new MeshBasicNodeMaterial();
  const phase = positionWorld.x.mul(0.6).add(positionWorld.z.mul(0.4));
  material.colorNode = vertexColor().rgb.mul(sin(time.mul(1.1).add(phase)).mul(0.35).add(1.5));
  return material;
}
