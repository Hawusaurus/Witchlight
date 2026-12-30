import {
  Color,
  DynamicDrawUsage,
  Euler,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  MeshBasicNodeMaterial,
  PlaneGeometry,
  Quaternion,
  Vector3,
} from 'three/webgpu';
import {
  attribute,
  color,
  float,
  mix,
  positionGeometry,
  positionLocal,
  sin,
  smoothstep,
  step,
  time,
  uv,
  vec3,
  vertexColor,
} from 'three/tsl';
import type { Enemy, EnemyKind, GameMap } from '../sim';
import { CAMERA_TILT } from './camera';
import { createCrowd } from './crowd';
import { createMatteMaterial, type MatteOptions } from './materials';
import type { ModelLibrary } from './models';
import { palette } from './palette';
import type { Terrain } from './terrain';

const CAPACITY = 96;
/** Seconds that an enemy flares up after a hit. */
const FLASH = 0.16;
/** What an enemy flares up in: light from a Lantern, or the thorns of a Thorn. */
const flares = {
  light: new Color(palette.mint).multiplyScalar(9),
  thorns: new Color(palette.rose).multiplyScalar(4),
} as const;
/** The glow on an enemy that burns. */
const SINGED = new Color(palette.core).multiplyScalar(3);
const PLAIN = new Color(1, 1, 1);

interface Look {
  readonly height: number;
  /** How high the health bar floats. */
  readonly bar: number;
  /** Width and length of the shadow on the ground. */
  readonly shadow: readonly [number, number];
  /** Units it covers with one sway from side to side and back. */
  readonly stride: number;
  /** Leaning sideways, nodding, turning and bouncing while it walks. */
  readonly roll: number;
  readonly nod: number;
  readonly turn: number;
  readonly bounce: number;
  /** Where the cloth hangs loose: at the bottom of a cloak, or at the back of a body. */
  readonly loose: 'bottom' | 'back';
}

export const enemyLooks: Readonly<Record<EnemyKind, Look>> = {
  hollow: {
    height: 2.4,
    bar: 3.35,
    shadow: [1.7, 1.9],
    stride: 2.4,
    roll: 0.09,
    nod: 0.05,
    turn: 0.1,
    bounce: 0.1,
    loose: 'bottom',
  },
  hound: {
    height: 1.1,
    bar: 1.5,
    shadow: [1.1, 2.3],
    stride: 3,
    roll: 0.05,
    nod: 0.17,
    turn: 0.05,
    bounce: 0.24,
    loose: 'back',
  },
};

/** Cloth that flutters where it hangs loose. */
function createClothMaterial(options: MatteOptions, loose: Look['loose']) {
  const material = createMatteMaterial(options);
  const hanging =
    loose === 'bottom'
      ? float(1).sub(smoothstep(0.05, 1.5, positionGeometry.y))
      : smoothstep(0, 1.4, positionGeometry.z.negate());
  // Bones are stiff. The models paint them in warm colours and cloth in cold ones.
  const paint = vertexColor().rgb;
  const amount = hanging.mul(step(paint.r, paint.b));
  const wave = (speed: number, scale: number, shift: number) =>
    sin(time.mul(speed).add(positionLocal.x.add(positionLocal.z.mul(0.8)).mul(scale)).add(positionGeometry.y.mul(2.2)).add(shift));
  const flutter = vec3(
    wave(5.1, 3.1, 0).add(wave(8.3, 5.3, 2).mul(0.5)),
    wave(6.2, 4.1, 1).mul(0.35),
    wave(4.6, 3.7, 4).add(wave(7.7, 5.9, 3).mul(0.5)),
  );
  material.positionNode = positionLocal.add(flutter.mul(amount.mul(amount)).mul(0.11));
  return material;
}

/** Soft dark spots under the enemies. The real shadows of the forest are drawn only once. */
function createShadows(): InstancedMesh {
  const geometry = new PlaneGeometry(1, 1);
  geometry.rotateX(-Math.PI / 2);
  const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false });
  material.colorNode = color(0x020308);
  material.opacityNode = smoothstep(1, 0.25, uv().sub(0.5).length().mul(2)).mul(0.62);
  const shadows = new InstancedMesh(geometry, material, CAPACITY);
  shadows.instanceMatrix.setUsage(DynamicDrawUsage);
  shadows.frustumCulled = false;
  return shadows;
}

/** A bar above every enemy that has been hurt. */
function createHealthBars() {
  const geometry = new PlaneGeometry(1, 1);
  const health = new InstancedBufferAttribute(new Float32Array(CAPACITY), 1);
  health.setUsage(DynamicDrawUsage);
  geometry.setAttribute('health', health);
  const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, depthTest: false, fog: false });
  const left = attribute<'float'>('health', 'float');
  const inside = smoothstep(0.5, 0.36, uv().y.sub(0.5).abs()).mul(smoothstep(0.5, 0.475, uv().x.sub(0.5).abs()));
  const filled = step(uv().x.sub(0.03).div(0.94), left).mul(inside);
  material.colorNode = mix(color(0x05070c), mix(color(palette.ember), color(0xffa24a), left), filled);
  material.opacityNode = mix(float(0.72), float(1), filled);
  const bars = new InstancedMesh(geometry, material, CAPACITY);
  bars.instanceMatrix.setUsage(DynamicDrawUsage);
  bars.frustumCulled = false;
  bars.renderOrder = 8;
  return { bars, health };
}

/** What the picture remembers about an enemy between two frames. */
interface Memory {
  heading: number;
  hitAt: number;
  hitBy: keyof typeof flares;
  seen: number;
}

export interface EnemiesView {
  readonly object: Group;
  /** Lets an enemy flare up. */
  flash(id: number, by: keyof typeof flares): void;
  /** The middle of an enemy, for shots and effects. `alpha` is how far the next step has come. */
  chest(enemy: Enemy, alpha: number, target: Vector3): Vector3;
  update(enemies: readonly Enemy[], alpha: number, now: number): void;
}

export function createEnemies(
  map: GameMap,
  terrain: Terrain,
  models: ModelLibrary,
  options: MatteOptions,
): EnemiesView {
  const object = new Group();
  object.name = 'Enemies';
  const shadows = createShadows();
  const { bars, health } = createHealthBars();
  object.add(shadows, bars);
  const kinds = Object.keys(enemyLooks) as EnemyKind[];
  const crowds = new Map(
    kinds.map((kind) => {
      const parts = models.get(kind);
      if (!parts) throw new Error(`The model files have no "${kind}"`);
      const crowd = createCrowd(parts, createClothMaterial(options, enemyLooks[kind].loose), { capacity: CAPACITY });
      object.add(crowd.object);
      return [kind, crowd] as const;
    }),
  );

  const memories = new Map<number, Memory>();
  const place = new Matrix4();
  const spot = new Vector3();
  const size = new Vector3();
  const stretch = new Vector3();
  const turn = new Quaternion();
  const angles = new Euler(0, 0, 0, 'YXZ');
  const tint = new Color();
  const towardsCamera = new Quaternion().setFromEuler(new Euler(-CAMERA_TILT, 0, 0));
  let last = 0;

  const ground = (enemy: Enemy, alpha: number, target: Vector3): Vector3 => {
    const x = enemy.previousX + (enemy.x - enemy.previousX) * alpha;
    const z = enemy.previousZ + (enemy.z - enemy.previousZ) * alpha;
    return target.set(x, terrain.height(x, z), z);
  };

  return {
    object,
    flash(id, by) {
      const memory = memories.get(id);
      if (!memory) return;
      memory.hitAt = last;
      memory.hitBy = by;
    },
    chest(enemy, alpha, target) {
      ground(enemy, alpha, target).y += enemyLooks[enemy.kind].height * 0.6;
      return target;
    },
    update(enemies, alpha, now) {
      const elapsed = Math.min(0.1, now - last);
      last = now;
      for (const crowd of crowds.values()) crowd.begin();
      let shown = 0;
      let hurt = 0;
      for (const enemy of enemies) {
        const { id, kind, dirX, dirZ, distance } = enemy;
        const look = enemyLooks[kind];
        const wanted = Math.atan2(dirX, dirZ);
        const memory = memories.get(id) ?? { heading: wanted, hitAt: -1, hitBy: 'light', seen: now };
        memories.set(id, memory);
        memory.seen = now;
        const difference = Math.atan2(Math.sin(wanted - memory.heading), Math.cos(wanted - memory.heading));
        memory.heading += difference * Math.min(1, elapsed * 7);

        // The walk follows the distance, so nothing slides over the ground.
        const swing = (distance / look.stride + id * 0.37) * Math.PI * 2;
        ground(enemy, alpha, spot);
        if (shown < CAPACITY) {
          // The shadow points away from the Witchlight.
          const awayX = spot.x - map.witchlight.x;
          const awayZ = spot.z - map.witchlight.z;
          const away = Math.max(1, Math.hypot(awayX, awayZ));
          const shift = 0.14 * look.height;
          angles.set(0, memory.heading, 0);
          place.compose(
            size.set(spot.x + (awayX / away) * shift, spot.y + 0.07, spot.z + (awayZ / away) * shift),
            turn.setFromEuler(angles),
            stretch.set(look.shadow[0] * 1.35, 1, look.shadow[1] * 1.35),
          );
          shadows.setMatrixAt(shown, place);
          shown += 1;
        }
        spot.y += Math.abs(Math.sin(swing)) * look.bounce;
        angles.set(
          Math.sin(swing * (look.loose === 'back' ? 1 : 2)) * look.nod,
          memory.heading + Math.sin(swing) * look.turn,
          Math.sin(swing) * look.roll,
        );
        place.compose(spot, turn.setFromEuler(angles), size.setScalar(1));
        const flare = Math.max(0, 1 - (now - memory.hitAt) / FLASH);
        const singed = Math.min(1, enemy.burning) * (0.3 + Math.sin(now * 17 + id) * 0.1);
        tint.copy(PLAIN).lerp(SINGED, singed).lerp(flares[memory.hitBy], memory.hitAt < 0 ? 0 : flare * flare);
        crowds.get(kind)?.add(place, tint);

        if (enemy.health < enemy.fullHealth && hurt < CAPACITY) {
          spot.y += look.bar;
          place.compose(spot, towardsCamera, size.set(1.25, 0.17, 1));
          bars.setMatrixAt(hurt, place);
          health.setX(hurt, enemy.health / enemy.fullHealth);
          hurt += 1;
        }
      }
      for (const crowd of crowds.values()) crowd.end();
      for (const [mesh, count] of [[shadows, shown], [bars, hurt]] as const) {
        if (count === 0) mesh.setMatrixAt(0, place.makeScale(0, 0, 0));
        mesh.count = Math.max(1, count);
        mesh.instanceMatrix.needsUpdate = true;
      }
      health.needsUpdate = true;
      for (const [id, { seen }] of memories) if (seen !== now) memories.delete(id);
    },
  };
}
