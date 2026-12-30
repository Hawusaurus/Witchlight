import {
  ACESFilmicToneMapping,
  Color,
  type Node,
  RenderPipeline,
  Scene,
  SRGBColorSpace,
  Vector3,
  WebGPURenderer,
} from 'three/webgpu';
import { float, hash, pass, renderOutput, screenCoordinate, screenUV, smoothstep, time, vec2, vec4 } from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { fxaa } from 'three/addons/tsl/display/FXAANode.js';
import propsUrl from '../../assets/models/props.glb?url';
import treesUrl from '../../assets/models/trees.glb?url';
import { gladeMap } from '../sim';
import { createFireflies, createFog, createMist, createNightLights, createWatchers } from './atmosphere';
import { createCamera, frameMap } from './camera';
import { createForest } from './forest';
import { createFieldTexture, createGround } from './ground';
import { loadModels } from './models';
import { createNoiseTexture } from './noise';
import { palette } from './palette';
import { createResolutionControl } from './resolution';
import { createTerrain } from './terrain';
import { createWitchlight } from './witchlight';

const MAX_PIXEL_RATIO = 1.5;
/** Height of the flame's foot above the altar. */
const FLAME_HEIGHT = 0.95;

export interface GladeView {
  render(): void;
}

/** The first map: the enchanted glade at night. */
export async function createGladeView(canvas: HTMLCanvasElement): Promise<GladeView> {
  // Uses WebGPU where available and falls back to WebGL 2 on its own.
  const renderer = new WebGPURenderer({ canvas, antialias: false });
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  const [, models] = await Promise.all([renderer.init(), loadModels([treesUrl, propsUrl])]);

  const map = gladeMap;
  const terrain = createTerrain(map);
  const field = createFieldTexture(terrain);
  const noise = createNoiseTexture();
  const flame = new Vector3(map.witchlight.x, FLAME_HEIGHT, map.witchlight.z);
  const witchlight = createWitchlight(flame, noise);
  const lightPosition = flame.clone().add(witchlight.light.position);

  const scene = new Scene();
  scene.background = new Color(palette.night);
  scene.fogNode = createFog(map, noise);
  scene.add(
    createNightLights(),
    createGround(map, terrain, field, noise),
    createForest(map, terrain, models, lightPosition),
    createMist(terrain, field, noise),
    createFireflies(map),
    createWatchers(map, terrain),
    witchlight.object,
  );

  const camera = createCamera();
  const scenePass = pass(scene, camera);
  const image = scenePass.getTextureNode('output');
  const glow = bloom(image, 0.55, 0.65, 0.85);
  const vignette = float(1).sub(smoothstep(0.35, 0.95, screenUV.sub(0.5).mul(vec2(1, 0.85)).length()).mul(0.6));
  const toned = renderOutput(image.add(glow).mul(vignette), ACESFilmicToneMapping, SRGBColorSpace);
  // Smooths the edges afterwards. Multisampling is much slower with this much grass.
  const finished = fxaa(toned) as unknown as Node<'vec4'>;
  // A little grain hides the steps that dark gradients get on screens.
  const grain = hash(screenCoordinate.x.add(screenCoordinate.y.mul(4096)).add(time.mul(60).floor())).sub(0.5);
  const pipeline = new RenderPipeline(renderer);
  pipeline.outputColorTransform = false;
  pipeline.outputNode = vec4(finished.rgb.add(grain.mul(1.6 / 255)), 1);

  const resize = (): void => {
    const { clientWidth, clientHeight } = canvas;
    if (clientWidth === 0 || clientHeight === 0) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));
    renderer.setSize(clientWidth, clientHeight, false);
    frameMap(camera, map, clientWidth / clientHeight);
  };
  new ResizeObserver(resize).observe(canvas);
  resize();

  const adjustResolution = createResolutionControl((scale) => scenePass.setResolutionScale(scale));
  let previous = performance.now();
  return {
    render() {
      const now = performance.now();
      adjustResolution((now - previous) / 1000);
      previous = now;
      pipeline.render();
    },
  };
}
