import {
  AdditiveBlending,
  BufferAttribute,
  Color,
  DoubleSide,
  DynamicDrawUsage,
  Euler,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicNodeMaterial,
  PlaneGeometry,
  Quaternion,
  Vector3,
} from 'three/webgpu';
import {
  cameraPosition,
  color,
  float,
  fract,
  mix,
  normalWorld,
  positionWorld,
  sin,
  smoothstep,
  time,
  uniform,
  uv,
} from 'three/tsl';
import { GROWTH_SECONDS, type GroundPoint, type Tower, type TowerKind, towers as towerData } from '../sim';
import { CAMERA_TILT } from './camera';
import { createCrowd } from './crowd';
import type { Lamp } from './lamp-light';
import { createMatteMaterial, type MatteOptions } from './materials';
import type { ModelLibrary } from './models';
import { palette } from './palette';
import type { Terrain } from './terrain';

const CAPACITY = 64;
/** Seconds the lamp takes to calm down after a shot. */
const RECOIL = 1.4;

interface Look {
  readonly post: string;
  readonly lamp: string;
  /** Where the lamp hangs on the post. */
  readonly hook: Vector3;
  /** The middle of the flame, seen from the hook. */
  readonly flame: Vector3;
}

const looks: Readonly<Record<TowerKind, Look>> = {
  lantern: {
    post: 'lantern_tower',
    lamp: 'lantern_lamp',
    hook: new Vector3(0.81, 2.64, 0.27),
    flame: new Vector3(0, -0.95, 0.13),
  },
};

/** Grows a little too far and settles. */
function grow(age: number): number {
  const t = Math.min(1, Math.max(0, age / GROWTH_SECONDS)) - 1;
  return 1 + 2.4 * t ** 3 + 1.4 * t ** 2;
}

/** What the picture remembers about a tower between two frames. */
interface Memory {
  readonly since: number;
  firedAt: number;
  settled: boolean;
}

/** A tower that is not built yet, following the mouse. */
export interface Ghost extends GroundPoint {
  readonly kind: TowerKind;
  readonly allowed: boolean;
}

export interface TowersView {
  readonly object: Group;
  recoil(id: number): void;
  /** Where the shots of a tower start. */
  muzzle(tower: Tower, target: Vector3): Vector3;
  preview(ghost: Ghost | undefined): void;
  /** Tells whether the lamps got brighter or darker, and whether finished towers came or went. */
  update(towers: readonly Tower[], now: number): { readonly lampsChanged: boolean; readonly standingChanged: boolean };
  /** The lamps that light up their surroundings. */
  readonly lamps: readonly Lamp[];
}

/** The range of a tower, lying on the ground. */
function createRange(terrain: Terrain) {
  const RINGS = 14;
  const SEGMENTS = 96;
  const geometry = new PlaneGeometry(1, 1, SEGMENTS, RINGS);
  const position = geometry.getAttribute('position') as BufferAttribute;
  position.setUsage(DynamicDrawUsage);
  const allowed = uniform(1);
  const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, side: DoubleSide });
  const out = uv().y;
  const dash = smoothstep(0.3, 0.24, fract(uv().x.mul(44).add(time.mul(0.35))).sub(0.5).abs());
  const line = smoothstep(0.972, 0.98, out).mul(smoothstep(1, 0.995, out)).mul(dash.mul(0.75).add(0.25));
  material.colorNode = mix(color(palette.ember), color(palette.mint), allowed);
  material.opacityNode = line.mul(0.95).add(out.pow(4).mul(0.12)).add(0.03);
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  return {
    mesh,
    allowed,
    lay(x: number, z: number, range: number): void {
      for (let ring = 0; ring <= RINGS; ring += 1) {
        for (let segment = 0; segment <= SEGMENTS; segment += 1) {
          const angle = (segment / SEGMENTS) * Math.PI * 2;
          const reach = range * (1 - ring / RINGS);
          const [atX, atZ] = [x + Math.cos(angle) * reach, z + Math.sin(angle) * reach];
          position.setXYZ(ring * (SEGMENTS + 1) + segment, atX, terrain.height(atX, atZ) + 0.22, atZ);
        }
      }
      position.needsUpdate = true;
    },
  };
}

/** Soft light around every lamp. */
function createHalos(): InstancedMesh {
  const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false });
  material.blending = AdditiveBlending;
  const falloff = float(1).sub(uv().sub(0.5).length().mul(2)).clamp(0, 1);
  material.colorNode = color(palette.mint).mul(falloff.pow(2.6)).mul(0.2);
  const halos = new InstancedMesh(new PlaneGeometry(4.6, 4.6), material, CAPACITY);
  halos.instanceMatrix.setUsage(DynamicDrawUsage);
  for (let i = 0; i < CAPACITY; i += 1) halos.setColorAt(i, new Color(1, 1, 1));
  halos.frustumCulled = false;
  halos.renderOrder = 3;
  return halos;
}

export function createTowers(terrain: Terrain, models: ModelLibrary, options: MatteOptions): TowersView {
  const object = new Group();
  object.name = 'Towers';
  // A lamp lights the ground more than its own post.
  const matte = createMatteMaterial({ ...options, lamps: options.lamps.mul(0.1) });
  const partsOf = (name: string) => {
    const parts = models.get(name);
    if (!parts) throw new Error(`The model files have no "${name}"`);
    return parts;
  };

  const ghost = new Group();
  const ghostAllowed = uniform(1);
  const ghostMaterial = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false });
  const edge = float(1).sub(normalWorld.dot(cameraPosition.sub(positionWorld).normalize()).abs());
  ghostMaterial.colorNode = mix(color(palette.ember), color(palette.mint), ghostAllowed);
  ghostMaterial.opacityNode = edge.pow(1.5).mul(0.7).add(0.2).add(sin(time.mul(4)).mul(0.04));
  // Drawn first and invisible, so that the ghost does not shine through itself.
  const ghostDepth = new MeshBasicNodeMaterial({ transparent: true, fog: false });
  ghostDepth.colorWrite = false;
  const range = createRange(terrain);
  range.mesh.visible = ghost.visible = false;
  const halos = createHalos();
  object.add(ghost, range.mesh, halos);

  const kinds = Object.keys(looks) as TowerKind[];
  const crowds = new Map(
    kinds.map((kind) => {
      const { post, lamp } = looks[kind];
      const crowd = {
        post: createCrowd(partsOf(post), matte, { capacity: CAPACITY, castShadow: true }),
        lamp: createCrowd(partsOf(lamp), matte, { capacity: CAPACITY }),
      };
      object.add(crowd.post.object, crowd.lamp.object);
      return [kind, crowd] as const;
    }),
  );
  for (const kind of kinds) {
    const { post, lamp, hook } = looks[kind];
    const shape = new Group();
    shape.name = kind;
    const pieces = [
      ...partsOf(post).map(({ geometry }) => ({ geometry, at: new Vector3() })),
      ...partsOf(lamp).map(({ geometry }) => ({ geometry, at: hook })),
    ];
    for (const { geometry, at } of pieces) {
      for (const [material, order] of [[ghostDepth, 5], [ghostMaterial, 6]] as const) {
        const mesh = new Mesh(geometry, material);
        mesh.position.copy(at);
        mesh.renderOrder = order;
        shape.add(mesh);
      }
    }
    ghost.add(shape);
  }

  const memories = new Map<number, Memory>();
  let lamps: Lamp[] = [];
  let last = 0;
  const place = new Matrix4();
  const hang = new Matrix4();
  const spot = new Vector3();
  const size = new Vector3();
  const turn = new Quaternion();
  const angles = new Euler();
  const bright = new Color();
  const towardsCamera = new Quaternion().setFromEuler(new Euler(-CAMERA_TILT, 0, 0));

  /** Every tower stands a little differently. Only a little, because the models are made to be seen from the front. */
  const turnOf = (id: number): number => Math.sin(id * 12.9) * 0.1;
  const stand = (tower: Tower, now: number): Matrix4 => {
    const grown = grow(now - (memories.get(tower.id)?.since ?? now));
    const y = terrain.height(tower.x, tower.z) - (1 - Math.min(1, grown)) * 0.6;
    angles.set(0, turnOf(tower.id), 0);
    return place.compose(
      spot.set(tower.x, y, tower.z),
      turn.setFromEuler(angles),
      size.set(0.6 + 0.4 * grown, Math.max(0.01, grown), 0.6 + 0.4 * grown),
    );
  };

  return {
    object,
    get lamps() {
      return lamps;
    },
    recoil(id) {
      const memory = memories.get(id);
      if (memory) memory.firedAt = last;
    },
    muzzle(tower, target) {
      const { hook, flame } = looks[tower.kind];
      return target.copy(hook).add(flame).applyMatrix4(stand(tower, last));
    },
    preview(next) {
      ghost.visible = range.mesh.visible = next !== undefined;
      if (!next) return;
      const { kind, x, z, allowed } = next;
      ghostAllowed.value = range.allowed.value = allowed ? 1 : 0;
      ghost.position.set(x, terrain.height(x, z), z);
      for (const shape of ghost.children) shape.visible = shape.name === kind;
      range.lay(x, z, towerData[kind].range);
    },
    update(towers, now) {
      last = now;
      let standingChanged = towers.length < memories.size;
      let lampsChanged = standingChanged;
      for (const { post, lamp } of crowds.values()) {
        post.begin();
        lamp.begin();
      }
      lamps = [];
      towers.slice(0, CAPACITY).forEach((tower, index) => {
        const memory = memories.get(tower.id) ?? { since: now, firedAt: -RECOIL, settled: false };
        memories.set(tower.id, memory);
        const age = now - memory.since;
        if (!memory.settled) {
          lampsChanged = true;
          standingChanged ||= memory.settled = age >= GROWTH_SECONDS;
        }
        const crowd = crowds.get(tower.kind);
        const { hook, flame } = looks[tower.kind];
        crowd?.post.add(stand(tower, now));

        const calm = Math.max(0, 1 - (now - memory.firedAt) / RECOIL);
        const kick = Math.sin((now - memory.firedAt) * 11) * calm ** 2 * 0.3;
        angles.set(Math.sin(now * 1.3 + tower.id) * 0.05 + kick, 0, Math.sin(now * 1.7 + tower.id * 2) * 0.07);
        hang.compose(hook, turn.setFromEuler(angles), size.setScalar(1));
        crowd?.lamp.add(hang.premultiply(place));

        const strength = Math.min(1, age / GROWTH_SECONDS) ** 2;
        lamps.push({ x: tower.x, z: tower.z, strength });
        spot.copy(flame).applyMatrix4(hang);
        halos.setMatrixAt(index, place.compose(spot, towardsCamera, size.setScalar(1)));
        halos.setColorAt(index, bright.setScalar(strength * (1 + calm ** 3 * 1.6)));
      });
      for (const { post, lamp } of crowds.values()) {
        post.end();
        lamp.end();
      }
      if (towers.length === 0) halos.setMatrixAt(0, place.makeScale(0, 0, 0));
      halos.count = Math.max(1, Math.min(CAPACITY, towers.length));
      halos.instanceMatrix.needsUpdate = true;
      if (halos.instanceColor) halos.instanceColor.needsUpdate = true;
      if (memories.size > towers.length) {
        const standing = new Set(towers.map(({ id }) => id));
        for (const id of memories.keys()) if (!standing.has(id)) memories.delete(id);
      }
      return { lampsChanged, standingChanged };
    },
  };
}
