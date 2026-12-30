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
  vec3,
} from 'three/tsl';
import { bindings, GROWTH_SECONDS, type GroundPoint, type Tower, type TowerKind, towers as towerData } from '../sim';
import { CAMERA_TILT } from './camera';
import { createCrowd } from './crowd';
import type { Lamp } from './lamp-light';
import { createMatteMaterial, type MatteOptions } from './materials';
import type { ModelLibrary } from './models';
import { palette } from './palette';
import type { Terrain } from './terrain';

const CAPACITY = 64;
/** Seconds the heart takes to calm down after a shot or strike. */
const RECOIL = 1.4;

interface Look {
  readonly body: string;
  /** The part that moves and glows. */
  readonly heart: string;
  /** Where the heart hangs or sits on the body. */
  readonly seat: Vector3;
  /** The middle of its light, seen from there. */
  readonly light: Vector3;
  readonly halo: Color;
  /** How brightly it lights up the ground, from 0 to 1. */
  readonly lamp: number;
  /** Hearts swing like a lantern or beat. `kick` runs from 1 to 0 after a shot or strike. */
  move(now: number, since: number, kick: number, angles: Euler): number;
}

const looks: Readonly<Record<TowerKind, Look>> = {
  lantern: {
    body: 'lantern_tower',
    heart: 'lantern_lamp',
    seat: new Vector3(0.81, 2.64, 0.27),
    light: new Vector3(0, -0.95, 0.13),
    halo: new Color(palette.mint),
    lamp: 1,
    move(now, since, kick, angles) {
      const swing = Math.sin(since * 11) * kick ** 2 * 0.3;
      angles.set(Math.sin(now * 1.3) * 0.05 + swing, 0, Math.sin(now * 1.7) * 0.07);
      return 1;
    },
  },
  thorn: {
    body: 'thorn_tower',
    heart: 'thorn_heart',
    seat: new Vector3(0, 1.2, 0.06),
    light: new Vector3(),
    halo: new Color(palette.rose),
    lamp: 0.35,
    move(now, _since, kick, angles) {
      angles.set(Math.sin(now * 1.1) * 0.04, Math.sin(now * 0.7) * 0.12, 0);
      return 1 + Math.sin(now * 2.6) * 0.03 + kick ** 3 * 0.3;
    },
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
  /** Where the light of a tower burns. Shots and threads start there. */
  heart(tower: Tower, target: Vector3): Vector3;
  preview(ghost: Ghost | undefined): void;
  /** Shows how far a thread reaches from this tower, and the towers it can be tied to. */
  reach(from: Tower | undefined, partners: readonly Tower[]): void;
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
  /** How strongly the area inside of the line is coloured. */
  const fill = uniform(1);
  const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, side: DoubleSide });
  const out = uv().y;
  const dash = smoothstep(0.3, 0.24, fract(uv().x.mul(44).add(time.mul(0.35))).sub(0.5).abs());
  const line = smoothstep(0.972, 0.98, out).mul(smoothstep(1, 0.995, out)).mul(dash.mul(0.75).add(0.25));
  material.colorNode = mix(color(palette.ember), color(palette.mint), allowed);
  material.opacityNode = line.mul(0.95).add(out.pow(4).mul(0.12).add(0.03).mul(fill));
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  return {
    mesh,
    allowed,
    fill,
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
  material.colorNode = vec3(falloff.pow(2.6).mul(0.2));
  const halos = new InstancedMesh(new PlaneGeometry(4.6, 4.6), material, CAPACITY);
  halos.instanceMatrix.setUsage(DynamicDrawUsage);
  for (let i = 0; i < CAPACITY; i += 1) halos.setColorAt(i, new Color(1, 1, 1));
  halos.frustumCulled = false;
  halos.renderOrder = 3;
  return halos;
}

/** Rings on the ground around towers that can be bound. */
function createMarks(): InstancedMesh {
  const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false });
  material.blending = AdditiveBlending;
  const out = uv().sub(0.5).length().mul(2);
  const pulse = fract(time.mul(0.8));
  const ring = smoothstep(0.1, 0.02, out.sub(0.72).abs());
  const wave = smoothstep(0.08, 0, out.sub(pulse.mul(0.28).add(0.7)).abs()).mul(pulse.oneMinus());
  material.colorNode = color(palette.core).mul(ring.mul(0.7).add(wave));
  const marks = new InstancedMesh(new PlaneGeometry(3, 3).rotateX(-Math.PI / 2), material, CAPACITY);
  marks.instanceMatrix.setUsage(DynamicDrawUsage);
  marks.setMatrixAt(0, new Matrix4().makeScale(0, 0, 0));
  marks.count = 1;
  marks.frustumCulled = false;
  marks.renderOrder = 2;
  return marks;
}

export function createTowers(terrain: Terrain, models: ModelLibrary, options: MatteOptions): TowersView {
  const object = new Group();
  object.name = 'Towers';
  // A tower lights the ground more than itself.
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
  const marks = createMarks();
  object.add(ghost, range.mesh, halos, marks);

  const kinds = Object.keys(looks) as TowerKind[];
  const crowds = new Map(
    kinds.map((kind) => {
      const { body, heart } = looks[kind];
      const crowd = {
        body: createCrowd(partsOf(body), matte, { capacity: CAPACITY, castShadow: true }),
        heart: createCrowd(partsOf(heart), matte, { capacity: CAPACITY }),
      };
      object.add(crowd.body.object, crowd.heart.object);
      return [kind, crowd] as const;
    }),
  );
  for (const kind of kinds) {
    const { body, heart, seat } = looks[kind];
    const shape = new Group();
    shape.name = kind;
    const pieces = [
      ...partsOf(body).map(({ geometry }) => ({ geometry, at: new Vector3() })),
      ...partsOf(heart).map(({ geometry }) => ({ geometry, at: seat })),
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
    heart(tower, target) {
      const { seat, light } = looks[tower.kind];
      return target.copy(seat).add(light).applyMatrix4(stand(tower, last));
    },
    preview(next) {
      ghost.visible = range.mesh.visible = next !== undefined;
      if (!next) return;
      const { kind, x, z, allowed } = next;
      ghostAllowed.value = range.allowed.value = allowed ? 1 : 0;
      range.fill.value = 1;
      ghost.position.set(x, terrain.height(x, z), z);
      for (const shape of ghost.children) shape.visible = shape.name === kind;
      range.lay(x, z, towerData[kind].range);
    },
    reach(from, partners) {
      partners.forEach(({ x, z }, index) => {
        marks.setMatrixAt(index, place.makeTranslation(x, terrain.height(x, z) + 0.25, z));
      });
      if (partners.length === 0) marks.setMatrixAt(0, place.makeScale(0, 0, 0));
      marks.count = Math.max(1, Math.min(CAPACITY, partners.length));
      marks.instanceMatrix.needsUpdate = true;
      if (!from) return;
      const spans = Object.values(bindings).map(({ towers, span }) => (towers.includes(from.kind) ? span : 0));
      range.mesh.visible = true;
      range.allowed.value = 1;
      range.fill.value = 0.25;
      range.lay(from.x, from.z, Math.max(...spans));
    },
    update(towers, now) {
      last = now;
      let standingChanged = towers.length < memories.size;
      let lampsChanged = standingChanged;
      for (const { body, heart } of crowds.values()) {
        body.begin();
        heart.begin();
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
        const { seat, light, halo, lamp, move } = looks[tower.kind];
        crowd?.body.add(stand(tower, now));

        const since = now - memory.firedAt;
        const kick = Math.max(0, 1 - since / RECOIL);
        const swell = move(now + tower.id, since, kick, angles);
        hang.compose(seat, turn.setFromEuler(angles), size.setScalar(swell));
        crowd?.heart.add(hang.premultiply(place));

        const strength = Math.min(1, age / GROWTH_SECONDS) ** 2;
        lamps.push({ x: tower.x, z: tower.z, strength: strength * lamp, color: halo });
        spot.copy(light).applyMatrix4(hang);
        halos.setMatrixAt(index, place.compose(spot, towardsCamera, size.setScalar(1)));
        halos.setColorAt(index, bright.copy(halo).multiplyScalar(strength * (1 + kick ** 3 * 1.6)));
      });
      for (const { body, heart } of crowds.values()) {
        body.end();
        heart.end();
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
