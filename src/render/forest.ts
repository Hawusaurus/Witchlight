import {
  type Camera,
  Color,
  Euler,
  Frustum,
  Group,
  InstancedMesh,
  type Material,
  Matrix4,
  Quaternion,
  Sphere,
  Vector3,
} from 'three/webgpu';
import { createRandom, type GameMap } from '../sim';
import { createGlowMaterial, createLeafMaterial, createMatteMaterial, type LeafOptions, type MatteOptions } from './materials';
import type { ModelLibrary } from './models';
import { FOREST_LAYERS, type Placement, scatter, type TakenSpace } from './scatter';
import type { Terrain } from './terrain';

export interface Forest {
  readonly object: Group;
  /** Trees and stones, without the parts that glow. */
  readonly solids: readonly InstancedMesh[];
  /** Takes away plants and small stones, to make room for a tower. */
  clear(x: number, z: number, radius: number): void;
  /** Puts back everything that was cleared. */
  restore(): void;
  /** Draws only what this camera can see. Call it again when the camera has changed. */
  watch(camera: Camera): void;
}

/** One tree, stone or plant. */
interface Growth {
  readonly spot: Placement;
  readonly place: Matrix4;
  readonly tone: Color;
  /** The space it fills, with a little room to move in the wind. */
  readonly bounds: Sphere;
  cleared: boolean;
}

/** All copies of one model. */
interface Stand {
  readonly growths: readonly Growth[];
  readonly meshes: readonly InstancedMesh[];
  /** Whether it makes room for towers. */
  readonly clears: boolean;
}

/** How far the wind moves the highest leaves. */
const WIND_ROOM = 0.3;

/** Puts trees, stones, plants and the altar onto the map. Always the same way for the same map. */
export function createForest(
  map: GameMap,
  terrain: Terrain,
  models: ModelLibrary,
  options: Pick<MatteOptions, 'light' | 'lamps'>,
  leafOptions: LeafOptions,
): Forest {
  const forest = new Group();
  forest.name = 'Forest';
  const random = createRandom(1307);
  const glow = createGlowMaterial();
  const taken: TakenSpace[] = [];
  const stands: Stand[] = [];
  const solids: InstancedMesh[] = [];
  let view: Frustum | undefined;

  /** Sorts what the camera sees to the front of the list. The rest is only needed for its shadows. */
  const arrange = ({ growths, meshes }: Stand): void => {
    const standing = growths.filter(({ cleared }) => !cleared);
    const isSeen = ({ bounds }: Growth): boolean => view?.intersectsSphere(bounds) ?? true;
    const seen = standing.filter(isSeen);
    const sorted = [...seen, ...standing.filter((growth) => !isSeen(growth))];
    for (const mesh of meshes) {
      sorted.forEach(({ place, tone }, index) => {
        mesh.setMatrixAt(index, place);
        mesh.setColorAt(index, tone);
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.count = seen.length;
      mesh.onBeforeShadow = () => (mesh.count = sorted.length);
      mesh.onAfterShadow = () => (mesh.count = seen.length);
    }
  };

  const add = (
    name: string,
    placements: readonly Placement[],
    matte: Material,
    castShadow: boolean,
    order = 0,
    clears = false,
  ): void => {
    const parts = models.get(name);
    if (!parts) throw new Error(`The model files have no "${name}"`);
    if (placements.length === 0) return;

    const shape = new Sphere();
    for (const { geometry } of parts) {
      geometry.computeBoundingSphere();
      if (geometry.boundingSphere) shape.union(geometry.boundingSphere);
    }
    const growths = placements.map((spot): Growth => {
      const place = new Matrix4().compose(
        new Vector3(spot.x, terrain.height(spot.x, spot.z), spot.z),
        new Quaternion().setFromEuler(new Euler(spot.lean, spot.turn, spot.lean * 0.6)),
        new Vector3(spot.size, spot.size, spot.size),
      );
      const bounds = shape.clone().applyMatrix4(place);
      bounds.radius += WIND_ROOM;
      return { spot, place, tone: new Color().setScalar(spot.tone), bounds, cleared: false };
    });
    const meshes = parts.map(({ geometry, glows }) => {
      const mesh = new InstancedMesh(geometry, glows ? glow : matte, growths.length);
      mesh.name = name;
      mesh.castShadow = castShadow && !glows;
      mesh.receiveShadow = !glows;
      mesh.renderOrder = order;
      mesh.frustumCulled = false;
      forest.add(mesh);
      if (!glows && order === 0) solids.push(mesh);
      return mesh;
    });
    const stand: Stand = { growths, meshes, clears };
    stands.push(stand);
    arrange(stand);
  };

  const { x, z } = map.witchlight;
  add('altar', [{ x, z, size: 1, turn: 0, tone: 1, lean: 0 }], createMatteMaterial(options), true);

  for (const layer of FOREST_LAYERS) {
    const sway = layer.sway ?? 0;
    const matte = layer.leafy ? createLeafMaterial({ ...leafOptions, sway }) : createMatteMaterial({ ...options, sway });
    const groups = layer.models.map((): Placement[] => []);
    for (const placement of scatter(map, terrain, layer, random, taken)) {
      const index = random.int(0, groups.length - 1);
      const faces = layer.facing?.includes(layer.models[index] ?? '') ?? false;
      groups[index]?.push(faces ? { ...placement, turn: (placement.turn / Math.PI - 1) * 0.6 } : placement);
    }
    // Trees first, and the nearest ones first: whatever they cover does not have to be drawn.
    const order = layer.leafy ? 1 : 0;
    layer.models.forEach((name, index) =>
      add(name, (groups[index] ?? []).sort((a, b) => b.z - a.z), matte, layer.castShadow ?? true, order, !layer.tree),
    );
  }
  return {
    object: forest,
    solids,
    clear(clearX, clearZ, radius) {
      for (const stand of stands) {
        if (!stand.clears) continue;
        const inTheWay = stand.growths.filter(
          ({ spot, cleared }) => !cleared && Math.hypot(spot.x - clearX, spot.z - clearZ) <= radius,
        );
        if (inTheWay.length === 0) continue;
        for (const growth of inTheWay) growth.cleared = true;
        arrange(stand);
      }
    },
    restore() {
      for (const stand of stands) {
        if (!stand.growths.some(({ cleared }) => cleared)) continue;
        for (const growth of stand.growths) growth.cleared = false;
        arrange(stand);
      }
    },
    watch(camera) {
      camera.updateMatrixWorld();
      const seen = new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      view = new Frustum().setFromProjectionMatrix(seen, camera.coordinateSystem);
      for (const stand of stands) arrange(stand);
    },
  };
}
