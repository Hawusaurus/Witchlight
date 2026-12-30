import {
  type Camera,
  Group,
  HalfFloatType,
  type InstancedMesh,
  LinearFilter,
  LinearMipmapLinearFilter,
  type Material,
  Mesh,
  MeshBasicNodeMaterial,
  type Node,
  type NodeBuilder,
  type Renderer,
  RenderTarget,
  type Scene,
  type Texture,
  UnsignedByteType,
  Vector2,
  type Vector3,
} from 'three/webgpu';
import {
  cameraProjectionMatrix,
  cameraViewMatrix,
  float,
  Fn,
  getScreenPosition,
  pointShadow,
  positionWorld,
  screenUV,
  shadow,
  texture,
  uniform,
  vec4,
} from 'three/tsl';
import type { GameMap } from '../sim';
import type { NightLights } from './atmosphere';
import { createTerrainSheet, describeGround } from './ground';
import { facingLamps, type LampLight } from './lamp-light';
import { nightLight, stillOnScreen, witchlightPower } from './materials';
import type { Terrain } from './terrain';
import type { Witchlight } from './witchlight';

/** What is on these layers is only seen while painting. */
const GROUND = 1;
const SOLIDS = 2;

/**
 * Neither the camera nor the ground ever moves, so the stones, moss, light and
 * shadows of the ground are painted once, just as the camera sees them. So are the
 * shadows on trees and stones. That is far cheaper than working them out again for
 * every picture.
 */
export interface Painting {
  readonly ground: Group;
  /**
   * How much of the moon's light (x) and of the Witchlight (y) reaches a spot on
   * the ground, from 0 to 1. Works for the corners of a model, not for its pixels.
   */
  shadeAt(spot: Node<'vec3'>): Node<'vec2'>;
  /** Paints the shadows on these models too. They may sway, but they have to stay where they are. */
  include(solids: readonly InstancedMesh[]): void;
  /** Paints everything again. Needed before the next picture when the view or the shadows have changed. */
  paint(renderer: Renderer, scene: Scene, camera: Camera): void;
}

export function createPainting(
  map: GameMap,
  terrain: Terrain,
  field: Texture,
  noise: Texture,
  lampLight: LampLight,
  { sky, moon }: NightLights,
  { light }: Witchlight,
  source: Vector3,
): Painting {
  const { colour, normal } = describeGround(map, field, noise);
  const sheet = createTerrainSheet(terrain, 225, 144);

  const moonShadow = shadow(moon) as unknown as Node<'float'>;
  const lightShadow = pointShadow(light) as unknown as Node<'float'>;
  /** The shadows on trees and stones. */
  const solidShades = new RenderTarget(1, 1, { type: UnsignedByteType });
  const solids: InstancedMesh[] = [];
  const painted = new WeakSet<Material>();
  const shadeHere = texture(solidShades.texture, stillOnScreen());
  /** Models with painted shadows read those. All others look into the shadow map. */
  const pickShadow = (real: Node<'float'>, own: Node<'float'>): Node<'float'> =>
    Fn((builder: NodeBuilder) => (builder.material && painted.has(builder.material) ? own : real))();
  moon.shadow.shadowNode = pickShadow(moonShadow, shadeHere.x);
  light.shadow.shadowNode = pickShadow(lightShadow, shadeHere.y);
  // The first thing that needs new shadows is the painting. Without a layer of their
  // own, the shadow cameras would then see only what the painting camera sees.
  for (const each of [moon, light]) each.shadow.camera.layers.enable(SOLIDS);

  const { bySky, byWitchlight } = nightLight(
    { sky, moon, witchlight: light },
    normal,
    uniform(source).sub(positionWorld),
    { moon: moonShadow, witchlight: lightShadow },
  );
  const brush = (paint: Node<'vec4'>): MeshBasicNodeMaterial => {
    const material = new MeshBasicNodeMaterial({ fog: false });
    material.outputNode = paint;
    return material;
  };
  const nightBrush = brush(vec4(colour.mul(bySky), 1));
  const flameBrush = brush(vec4(colour.mul(byWitchlight), 1));
  // The square root keeps dark colours apart in only 8 bits.
  const colourBrush = brush(vec4(colour.sqrt(), facingLamps(normal.y)));
  const shadeBrush = brush(vec4(moonShadow, lightShadow, 0, 1));

  /** In the light of the sky and the moon, and in that of the Witchlight at full strength. */
  const inTheNight = new RenderTarget(1, 1, { type: HalfFloatType });
  const inTheFlame = new RenderTarget(1, 1, { type: HalfFloatType });
  /** The colours without any light, and how much the slope faces the lamps. */
  const colours = new RenderTarget(1, 1, { type: UnsignedByteType });
  const shades = new RenderTarget(1, 1, {
    type: UnsignedByteType,
    generateMipmaps: true,
    minFilter: LinearMipmapLinearFilter,
    magFilter: LinearFilter,
  });

  const painter = new Mesh(sheet, nightBrush);
  painter.layers.set(GROUND);

  const material = new MeshBasicNodeMaterial();
  const own = texture(colours.texture, screenUV);
  material.colorNode = texture(inTheNight.texture, screenUV)
    .rgb.add(texture(inTheFlame.texture, screenUV).rgb.mul(witchlightPower))
    .add(own.rgb.mul(own.rgb).mul(lampLight.tint).mul(own.a));
  const ground = new Mesh(sheet, material);
  // Drawn last, because plants and trees cover much of it.
  ground.renderOrder = 2;

  const both = new Group();
  both.name = 'Ground';
  both.add(ground, painter);
  const size = new Vector2();

  return {
    ground: both,
    shadeAt(spot) {
      const seen = getScreenPosition(cameraViewMatrix.mul(vec4(spot, 1)).xyz, cameraProjectionMatrix);
      // A smaller step of the picture, so that single points do not make neighbouring blades flicker.
      return texture(shades.texture, seen).level(float(2)).rg;
    },
    include(meshes) {
      for (const mesh of meshes) {
        mesh.layers.enable(SOLIDS);
        painted.add(mesh.material as Material);
        solids.push(mesh);
      }
    },
    paint(renderer, scene, camera) {
      const { width, height } = renderer.getDrawingBufferSize(size);
      const { mask } = camera.layers;
      const draw = (target: RenderTarget, scale = 1): void => {
        target.setSize(Math.ceil(width * scale), Math.ceil(height * scale));
        renderer.setRenderTarget(target);
        renderer.render(scene, camera);
      };
      camera.layers.set(GROUND);
      painter.material = nightBrush;
      draw(inTheNight);
      painter.material = flameBrush;
      draw(inTheFlame);
      painter.material = colourBrush;
      draw(colours);
      painter.material = shadeBrush;
      draw(shades, 0.5);

      const materials = solids.map(({ material }) => material);
      for (const mesh of solids) mesh.material = shadeBrush;
      camera.layers.set(SOLIDS);
      draw(solidShades);
      solids.forEach((mesh, index) => (mesh.material = materials[index] ?? shadeBrush));
      renderer.setRenderTarget(null);
      camera.layers.mask = mask;
    },
  };
}
