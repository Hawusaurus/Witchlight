import {
  CircleGeometry,
  Color,
  FogExp2,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  PointLight,
  Scene,
  SphereGeometry,
  WebGPURenderer,
} from 'three/webgpu';

const NIGHT = 0x05070c;
const MAX_PIXEL_RATIO = 2;

export interface GladeView {
  /** Draws one frame. `seconds` is the simulation time to show. */
  render(seconds: number): void;
}

/** The empty glade: bare ground and a stand-in for the Witchlight. */
export async function createGladeView(canvas: HTMLCanvasElement): Promise<GladeView> {
  // Uses WebGPU where available and falls back to WebGL 2 on its own.
  const renderer = new WebGPURenderer({ canvas, antialias: true });
  await renderer.init();

  const scene = new Scene();
  scene.background = new Color(NIGHT);
  scene.fog = new FogExp2(NIGHT, 0.028);

  const camera = new PerspectiveCamera(40, 1, 0.1, 200);
  camera.position.set(0, 15, 18);
  camera.lookAt(0, 0, 0);

  const ground = new Mesh(
    new CircleGeometry(80, 64),
    new MeshStandardMaterial({ color: 0x24382c, roughness: 1 }),
  );
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);

  const flame = new Mesh(
    new SphereGeometry(0.45, 32, 16),
    new MeshBasicMaterial({ color: 0xffe2a8, fog: false }),
  );
  flame.position.y = 1.6;
  scene.add(flame);

  const glow = new PointLight(0xffb65c, 90, 30);
  glow.position.copy(flame.position);
  scene.add(glow);
  scene.add(new HemisphereLight(0x35507a, 0x0a0f0c, 0.5));

  const resize = (): void => {
    const { clientWidth, clientHeight } = canvas;
    if (clientWidth === 0 || clientHeight === 0) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));
    renderer.setSize(clientWidth, clientHeight, false);
    camera.aspect = clientWidth / clientHeight;
    camera.updateProjectionMatrix();
  };
  new ResizeObserver(resize).observe(canvas);
  resize();

  return {
    render(seconds) {
      flame.position.y = 1.6 + Math.sin(seconds * 1.3) * 0.12;
      glow.position.y = flame.position.y;
      glow.intensity = 90 + Math.sin(seconds * 2.1) * 8;
      renderer.render(scene, camera);
    },
  };
}
