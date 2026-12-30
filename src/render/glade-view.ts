import {
  ACESFilmicToneMapping,
  Color,
  GPUTimer,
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
import enemiesUrl from '../../assets/models/enemies.glb?url';
import propsUrl from '../../assets/models/props.glb?url';
import thornsUrl from '../../assets/models/thorns.glb?url';
import towersUrl from '../../assets/models/towers.glb?url';
import treesUrl from '../../assets/models/trees.glb?url';
import {
  type Enemy,
  type GameEvent,
  gladeMap,
  type GroundPoint,
  type SimulationState,
  type Tower,
  towers as towerData,
} from '../sim';
import type { Thread } from '../ui/hand';
import { createFireflies, createFog, createMist, createNightLights, createWatchers } from './atmosphere';
import { createCamera, frameMap } from './camera';
import { createEffects } from './effects';
import { createEnemies, enemyLooks } from './enemies';
import { createForest } from './forest';
import { createFieldTexture } from './ground';
import { createHedges } from './hedges';
import { createLampLight } from './lamp-light';
import { loadModels } from './models';
import { createNoiseTexture } from './noise';
import { createPainting } from './painting';
import { palette } from './palette';
import { pickGround, pickTower } from './picking';
import { createResolutionControl } from './resolution';
import { createShots } from './shots';
import { createSpikes } from './spikes';
import { createTerrain } from './terrain';
import { createTowers, type Ghost } from './towers';
import { createWitchlight } from './witchlight';

const MAX_PIXEL_RATIO = 1.5;
/** Height of the flame's foot above the altar. */
const FLAME_HEIGHT = 0.95;

/** Every so many pictures, the time the graphics chip needs is measured. */
const MEASURE_EVERY = 10;
/** Pictures in which everything is drawn once, so that no shader has to be built during a fight. */
const WARM_UP = 2;

export interface GladeView {
  /** Shows something that happened in the rules. */
  handle(event: GameEvent): void;
  /** The spot on the ground under a point of the window. */
  pick(clientX: number, clientY: number): GroundPoint | undefined;
  /** The tower under a point of the window. */
  pickTower(clientX: number, clientY: number, towers: readonly Tower[]): Tower | undefined;
  /** Shows a tower that is about to be placed, or hides it again. */
  previewTower(ghost: Ghost | undefined): void;
  /** Shows a thread of light between a tower and the mouse, or hides it again. */
  previewThread(thread: Thread | undefined): void;
  /** Draws the game. `alpha` is how far the next step has come, from 0 to 1. */
  render(state: SimulationState, alpha: number): void;
}

/** The first map: the enchanted glade at night. */
export async function createGladeView(canvas: HTMLCanvasElement): Promise<GladeView> {
  // Uses WebGPU where available and falls back to WebGL 2 on its own.
  const renderer = new WebGPURenderer({ canvas, antialias: false });
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  const [, models] = await Promise.all([
    renderer.init(),
    loadModels([treesUrl, propsUrl, enemiesUrl, towersUrl, thornsUrl]),
  ]);

  const map = gladeMap;
  const terrain = createTerrain(map);
  const field = createFieldTexture(terrain);
  const noise = createNoiseTexture();
  const flame = new Vector3(map.witchlight.x, FLAME_HEIGHT, map.witchlight.z);
  const witchlight = createWitchlight(flame, noise);
  const lightPosition = flame.clone().add(witchlight.light.position);

  const lampLight = createLampLight(map);
  const surface = { light: lightPosition, lamps: lampLight.glow };
  const night = createNightLights();
  const painting = createPainting(map, terrain, field, noise, lampLight, night, witchlight, lightPosition);
  const forest = createForest(map, terrain, models, surface, {
    ...night,
    witchlight: witchlight.light,
    source: lightPosition,
    shadeAt: painting.shadeAt,
    lampTint: lampLight.tint,
  });
  painting.include(forest.solids);
  const towers = createTowers(terrain, models, surface);
  const hedges = createHedges(terrain, models, surface);
  const spikes = createSpikes(terrain, models, surface);
  const enemies = createEnemies(map, terrain, models, surface);
  const effects = createEffects(noise, lightPosition);
  const shots = createShots(towers, enemies, effects);

  const scene = new Scene();
  scene.background = new Color(palette.night);
  scene.fogNode = createFog(map, noise);
  scene.add(
    night.object,
    painting.ground,
    forest.object,
    towers.object,
    hedges.object,
    spikes.object,
    enemies.object,
    effects.object,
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

  /** Whether the ground and the shadows have to be painted again, because the view or the shadows have changed. */
  let repaint = true;
  const resize = (): void => {
    const { clientWidth, clientHeight } = canvas;
    if (clientWidth === 0 || clientHeight === 0) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));
    renderer.setSize(clientWidth, clientHeight, false);
    frameMap(camera, map, clientWidth / clientHeight);
    forest.watch(camera);
    repaint = true;
  };
  new ResizeObserver(resize).observe(canvas);
  resize();

  const adjustResolution = createResolutionControl((scale) => scenePass.setResolutionScale(scale));
  const spot = new Vector3();
  const timer = new GPUTimer(renderer);
  /** Seconds the graphics chip worked on a recent picture. Stays unknown where it cannot be measured. */
  let work: number | undefined;
  let previous = performance.now();
  let pictures = 0;
  /** What the flame shows. It follows the rules a little later. */
  let burning = 1;
  let thread: Thread | undefined;

  /** A point of the window as the camera sees it, from -1 to 1. */
  const toView = (clientX: number, clientY: number): readonly [number, number] => {
    const { left, top, width, height } = canvas.getBoundingClientRect();
    return [((clientX - left) / width) * 2 - 1, 1 - ((clientY - top) / height) * 2];
  };
  const drawThread = (): void => {
    if (!thread?.to) return effects.drawThread(undefined);
    const { from, to, second, holds } = thread;
    const end = second ? towers.heart(second, new Vector3()) : new Vector3(to.x, terrain.height(to.x, to.z) + 0.5, to.z);
    const mood = holds ? 'holds' : second ? 'refused' : 'open';
    effects.drawThread({ from: towers.heart(from, new Vector3()), to: end, mood });
  };
  const drawFlames = (walking: readonly Enemy[], alpha: number): void => {
    const onEnemies = walking
      .filter((enemy) => enemy.burning > 0)
      .map((enemy) => {
        const { x, y, z } = enemies.chest(enemy, alpha, spot);
        const { height } = enemyLooks[enemy.kind];
        return { id: enemy.id, x, y: y - height * 0.3, z: z + height * 0.4, size: height * 0.5, strength: Math.min(1, enemy.burning) };
      });
    effects.drawFlames([...onEnemies, ...hedges.flames]);
  };

  return {
    handle(event) {
      switch (event.type) {
        case 'tower-placed': {
          const { kind, x, z } = event.tower;
          forest.clear(x, z, towerData[kind].radius + 0.35);
          effects.raise(spot.set(x, terrain.height(x, z), z));
          return;
        }
        case 'tower-fired':
          towers.recoil(event.tower.id);
          effects.fire(towers.heart(event.tower, spot));
          return;
        case 'tower-struck':
          towers.recoil(event.tower.id);
          for (const enemy of event.enemies) {
            spikes.shoot(enemy);
            enemies.flash(enemy.id, 'thorns');
            effects.strike(spot.set(enemy.x, terrain.height(enemy.x, enemy.z), enemy.z));
          }
          return;
        case 'towers-bound': {
          const [a, b] = event.binding.towers;
          for (const { x, z } of hedges.cover(event.binding)) forest.clear(x, z, 0.7);
          effects.bind(towers.heart(a, spot), towers.heart(b, new Vector3()));
          return;
        }
        case 'enemy-hit':
          shots.land(event.shot.id);
          enemies.flash(event.enemy.id, 'light');
          effects.hit(enemies.chest(event.enemy, 1, spot));
          return;
        case 'enemy-fell':
          effects.fall(enemies.chest(event.enemy, 1, spot), enemyLooks[event.enemy.kind].height);
          return;
        case 'light-hurt':
          effects.hurt(enemies.chest(event.enemy, 1, spot));
          return;
        case 'restarted':
          forest.restore();
          return;
      }
    },
    pick(clientX, clientY) {
      return pickGround(camera, terrain, ...toView(clientX, clientY));
    },
    pickTower(clientX, clientY, standing) {
      return pickTower(camera, terrain, standing, ...toView(clientX, clientY));
    },
    previewTower: towers.preview,
    previewThread(next) {
      thread = next;
      towers.reach(next?.from, next?.partners ?? []);
    },
    render(state, alpha) {
      const now = performance.now();
      const elapsed = (now - previous) / 1000;
      previous = now;
      adjustResolution(elapsed, work);
      if (pictures <= WARM_UP) {
        towers.preview(pictures < WARM_UP ? { ...map.witchlight, kind: 'lantern', allowed: true } : undefined);
      }
      pictures += 1;

      burning += (state.light / state.fullLight - burning) * Math.min(1, elapsed * 3);
      witchlight.setStrength(burning < 0.005 ? 0 : burning);
      const changes = [towers.update(state.towers, now / 1000), hedges.update(state.bindings, now / 1000)];
      if (changes.some(({ lampsChanged }) => lampsChanged)) lampLight.update([...towers.lamps, ...hedges.lamps]);
      if (changes.some(({ standingChanged }) => standingChanged)) repaint = witchlight.light.shadow.needsUpdate = true;
      spikes.update(now / 1000);
      enemies.update(state.enemies, alpha, now / 1000);
      drawFlames(state.enemies, alpha);
      drawThread();
      shots.update(state, alpha);

      if (repaint) painting.paint(renderer, scene, camera);
      repaint = false;
      const measured = pictures % MEASURE_EVERY === 0;
      if (measured) timer.begin();
      pipeline.render();
      if (measured) void timer.end().then((time) => (work = time ? time.delta / 1000 : undefined));
    },
  };
}
