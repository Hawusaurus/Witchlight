import { AdditiveBlending, Group, PointLight, Sprite, SpriteNodeMaterial, type Texture, type Vector3 } from 'three/webgpu';
import {
  color,
  cos,
  float,
  fract,
  hash,
  instanceIndex,
  mix,
  sin,
  time,
  uv,
  vec3,
} from 'three/tsl';
import { createFlame } from './flame';
import { witchlightPower, witchlightStrength } from './materials';
import { palette } from './palette';

const SPARKS = 46;
const FULL_POWER = 70;
const HALO_SIZE = 13;

export interface Witchlight {
  readonly object: Group;
  readonly light: PointLight;
  /** Sets how bright it burns, from 0 (gone out) to 1. */
  setStrength(strength: number): void;
}

function createHalo(): Sprite {
  const distance = uv().sub(0.5).length().mul(2);
  const falloff = float(1).sub(distance).clamp(0, 1);
  const breath = sin(time.mul(1.6)).mul(0.08).add(1);
  const material = new SpriteNodeMaterial({ transparent: true, depthWrite: false, depthTest: false, fog: false });
  material.blending = AdditiveBlending;
  material.colorNode = color(palette.mint).mul(falloff.pow(2.8).mul(0.16).mul(breath));
  const halo = new Sprite(material);
  halo.scale.setScalar(HALO_SIZE);
  halo.position.y = 1.1;
  halo.renderOrder = 2;
  return halo;
}

function createSparks(): Sprite {
  const id = instanceIndex.toFloat();
  const start = hash(id);
  const life = fract(time.mul(hash(id.add(71)).mul(0.12).add(0.1)).add(start));
  const angle = start.mul(Math.PI * 2).add(life.mul(hash(id.add(13)).sub(0.5).mul(7)));
  const radius = hash(id.add(31)).mul(1.5).add(0.25).mul(life.mul(0.8).add(0.5));

  const dot = float(1).sub(uv().sub(0.5).length().mul(2)).clamp(0, 1);
  const material = new SpriteNodeMaterial({ transparent: true, depthWrite: false, fog: false });
  material.blending = AdditiveBlending;
  material.positionNode = vec3(cos(angle).mul(radius), life.mul(6.5).add(0.2), sin(angle).mul(radius));
  material.scaleNode = sin(life.mul(Math.PI)).mul(hash(id.add(47)).mul(0.14).add(0.08));
  material.colorNode = mix(color(palette.core), color(palette.mint), life).mul(dot.pow(1.5).mul(2.4));
  const sparks = new Sprite(material);
  sparks.count = SPARKS;
  sparks.frustumCulled = false;
  sparks.renderOrder = 4;
  return sparks;
}

/** The magical flame the players defend, with its light, glow and sparks. */
export function createWitchlight(position: Vector3, noise: Texture): Witchlight {
  const object = new Group();
  object.name = 'Witchlight';
  object.position.copy(position);
  const halo = createHalo();
  const flame = createFlame(noise);
  const flameSize = flame.scale.clone();
  const sparks = createSparks();
  object.add(halo, flame, sparks);

  const light = new PointLight(palette.mint, FULL_POWER, 48, 1.25);
  light.position.set(0, 2.4, 0);
  light.castShadow = true;
  light.shadow.mapSize.set(1024, 1024);
  light.shadow.camera.near = 0.3;
  light.shadow.camera.far = 46;
  light.shadow.bias = -0.004;
  light.shadow.normalBias = 0.05;
  light.shadow.radius = 3;
  // Nothing that casts a shadow moves yet, so one shadow map is enough.
  light.shadow.autoUpdate = false;
  light.shadow.needsUpdate = true;
  object.add(light);
  return {
    object,
    light,
    setStrength(strength) {
      const burning = strength > 0.001;
      flame.visible = sparks.visible = halo.visible = burning;
      // It stays easy to see until it is nearly gone.
      flame.scale.copy(flameSize).multiplyScalar(0.35 + 0.65 * strength);
      halo.scale.setScalar(HALO_SIZE * (0.4 + 0.6 * strength));
      sparks.count = Math.max(1, Math.round(SPARKS * strength));
      witchlightPower.value = burning ? 0.25 + 0.75 * strength : 0;
      light.intensity = FULL_POWER * witchlightPower.value;
      witchlightStrength.value = strength;
    },
  };
}
