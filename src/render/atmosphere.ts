import {
  AdditiveBlending,
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicNodeMaterial,
  Sprite,
  SpriteNodeMaterial,
  type Texture,
  Vector3,
} from 'three/webgpu';
import {
  color,
  exp,
  float,
  fog,
  fract,
  hash,
  instanceIndex,
  mix,
  positionWorld,
  sin,
  smoothstep,
  texture,
  time,
  uniform,
  uv,
  vec2,
  vec3,
} from 'three/tsl';
import { createRandom, type GameMap } from '../sim';
import { createTerrainSheet, readField } from './ground';
import { palette } from './palette';
import type { Terrain } from './terrain';

/** Fog that swallows the forest with distance and lies thickest near the ground. */
export function createFog(map: GameMap, noise: Texture) {
  const spot = positionWorld.xz;
  const lightDistance = spot.sub(vec2(map.witchlight.x, map.witchlight.z)).length();
  const drift = texture(noise, spot.mul(0.016).add(vec2(time.mul(0.006), time.mul(0.003)))).level(float(0)).r;
  const low = exp(positionWorld.y.max(0).mul(-0.22));
  const far = smoothstep(16, 56, lightDistance.add(drift.sub(0.5).mul(14)));
  const amount = far.mul(low.mul(0.6).add(0.3));
  const tint = mix(color(0x1a5a58), color(palette.mist), smoothstep(6, 26, lightDistance));
  const depth = mix(tint, color(palette.night), smoothstep(26, 62, lightDistance));
  // Fog changes slowly, so working it out at the corners of the models is enough.
  return fog(depth.toVertexStage(), amount.toVertexStage());
}

export interface NightLights {
  readonly object: Group;
  readonly sky: HemisphereLight;
  readonly moon: DirectionalLight;
}

export function createNightLights(): NightLights {
  const object = new Group();
  object.name = 'NightLights';
  const sky = new HemisphereLight(palette.sky, 0x16272a, 2.1);

  const moon = new DirectionalLight(palette.moon, 3);
  moon.position.set(-26, 38, -20);
  moon.castShadow = true;
  moon.shadow.mapSize.set(2048, 2048);
  const area = moon.shadow.camera;
  area.left = -46;
  area.right = 46;
  area.top = 36;
  area.bottom = -36;
  area.near = 1;
  area.far = 110;
  moon.shadow.bias = -0.0006;
  moon.shadow.normalBias = 0.06;
  moon.shadow.radius = 4;
  moon.shadow.autoUpdate = false;
  moon.shadow.needsUpdate = true;
  object.add(sky, moon);
  return { object, sky, moon };
}

/** Thin sheets of mist that drift between the trees and leave the open ground clear. */
export function createMist(terrain: Terrain, field: Texture, noise: Texture): Group {
  const mist = new Group();
  mist.name = 'Mist';
  const inForest = (x: number, z: number): boolean => terrain.forestDistance(x, z) > -3;
  [0.6, 1.7].forEach((lift, index) => {
    const spot = positionWorld.xz;
    const wind = vec2(time.mul(0.008 + index * 0.004), time.mul(index % 2 === 0 ? 0.004 : -0.005));
    const wisps = texture(noise, spot.mul(0.026).add(wind).add(index * 0.37)).r;
    const detail = texture(noise, spot.mul(0.05).sub(wind.mul(1.7)).add(index * 0.21)).g;
    const { forestDistance } = readField(field);
    const place = smoothstep(-2.5, 5, forestDistance);
    const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false });
    material.colorNode = mix(color(0x2f6f86), color(0x4a5fb0), smoothstep(-2, 10, forestDistance));
    material.opacityNode = smoothstep(0.42, 0.9, wisps.mul(0.72).add(detail.mul(0.28))).mul(place).mul(0.4 - index * 0.08);
    const sheet = new Mesh(createTerrainSheet(terrain, 75, 48, lift, inForest), material);
    sheet.renderOrder = 1;
    mist.add(sheet);
  });
  return mist;
}

export function createFireflies(map: GameMap, count = 80): Sprite {
  const id = instanceIndex.toFloat();
  const pick = (salt: number) => hash(id.add(salt));
  const wander = (salt: number, speed: number) =>
    sin(time.mul(pick(salt).mul(speed).add(speed * 0.4)).add(pick(salt + 7).mul(6.28)));
  const blink = sin(time.mul(pick(3).mul(1.2).add(0.6)).add(pick(5).mul(6.28))).mul(0.5).add(0.5).pow(3);
  const dot = float(1).sub(uv().sub(0.5).length().mul(2)).clamp(0, 1);

  const material = new SpriteNodeMaterial({ transparent: true, depthWrite: false, fog: false });
  material.blending = AdditiveBlending;
  material.positionNode = vec3(
    pick(11).sub(0.5).mul(map.width * 1.05).add(wander(21, 0.5).mul(1.6)),
    pick(12).mul(2.4).add(0.6).add(wander(22, 0.8).mul(0.5)),
    pick(13).sub(0.5).mul(map.depth * 1.1).add(wander(23, 0.4).mul(1.6)),
  );
  material.scaleNode = blink.mul(0.16).add(0.05);
  material.colorNode = mix(color(0xd8ff8a), color(palette.mint), pick(17)).mul(dot.pow(1.8).mul(blink).mul(2.6));
  const fireflies = new Sprite(material);
  fireflies.name = 'Fireflies';
  fireflies.count = count;
  fireflies.frustumCulled = false;
  fireflies.renderOrder = 4;
  return fireflies;
}

/** Pairs of eyes that open now and then between the trees. The dark is watching. */
export function createWatchers(map: GameMap, terrain: Terrain, count = 9): Group {
  const watchers = new Group();
  watchers.name = 'Watchers';
  const random = createRandom(77);
  let tries = 0;
  while (watchers.children.length < count && tries < 4000) {
    tries += 1;
    const x = (random.next() - 0.5) * map.width * 1.3;
    const z = (random.next() - 0.5) * map.depth * 1.5 - 4;
    const forest = terrain.forestDistance(x, z);
    const place = new Vector3(x, terrain.height(x, z) + 0.9 + random.next() * 0.7, z);
    const crowded = watchers.children.some((other) => other.position.distanceTo(place) < 6);
    if (forest < 0.6 || forest > 3 || z > 9 || crowded) continue;

    const at = uv().sub(0.5).mul(vec2(2, 1));
    const side = at.x.abs().sub(0.5);
    // Two slanted almonds: narrower and lower towards the middle.
    const slant = at.y.sub(side.mul(0.55));
    const almond = float(0.2).sub(side.mul(side).mul(2.6)).sub(slant.abs());
    const shape = smoothstep(0, 0.1, almond);
    const phase = uniform(random.next());
    const cycle = fract(time.mul(0.045).add(phase));
    const open = smoothstep(0.5, 0.53, cycle).mul(float(1).sub(smoothstep(0.93, 0.95, cycle)));
    const material = new SpriteNodeMaterial({ transparent: true, depthWrite: false, fog: false });
    material.colorNode = mix(color(palette.ember), color(0xffc27a), smoothstep(0.08, 0.2, almond)).mul(2.1);
    material.opacityNode = shape.mul(open);
    const eyes = new Sprite(material);
    eyes.position.copy(place);
    eyes.scale.set(0.95 + random.next() * 0.35, 0.5, 1);
    eyes.renderOrder = 2;
    watchers.add(eyes);
  }
  return watchers;
}

