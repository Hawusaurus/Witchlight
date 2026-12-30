import { Color, Group, InstancedMesh, type Material, Matrix4, Quaternion, Euler, Vector3 } from 'three/webgpu';
import { createRandom, type GameMap } from '../sim';
import { createGlowMaterial, createMatteMaterial } from './materials';
import type { ModelLibrary } from './models';
import { FOREST_LAYERS, type Placement, scatter, type TakenSpace } from './scatter';
import type { Terrain } from './terrain';

/** Puts trees, stones, plants and the altar onto the map. Always the same way for the same map. */
export function createForest(map: GameMap, terrain: Terrain, models: ModelLibrary, light: Vector3): Group {
  const forest = new Group();
  forest.name = 'Forest';
  const random = createRandom(1307);
  const glow = createGlowMaterial();
  const taken: TakenSpace[] = [];

  const add = (name: string, placements: readonly Placement[], matte: Material, castShadow: boolean, order = 0): void => {
    const parts = models.get(name);
    if (!parts) throw new Error(`The model files have no "${name}"`);
    if (placements.length === 0) return;
    for (const { geometry, glows } of parts) {
      const mesh = new InstancedMesh(geometry, glows ? glow : matte, placements.length);
      const matrix = new Matrix4();
      const tone = new Color();
      placements.forEach((spot, index) => {
        matrix.compose(
          new Vector3(spot.x, terrain.height(spot.x, spot.z), spot.z),
          new Quaternion().setFromEuler(new Euler(spot.lean, spot.turn, spot.lean * 0.6)),
          new Vector3(spot.size, spot.size, spot.size),
        );
        mesh.setMatrixAt(index, matrix);
        mesh.setColorAt(index, tone.setScalar(spot.tone));
      });
      mesh.name = name;
      mesh.castShadow = castShadow && !glows;
      mesh.receiveShadow = !glows;
      mesh.renderOrder = order;
      forest.add(mesh);
    }
  };

  const { x, z } = map.witchlight;
  add('altar', [{ x, z, size: 1, turn: 0, tone: 1, lean: 0 }], createMatteMaterial({ light }), true);

  for (const layer of FOREST_LAYERS) {
    const matte = createMatteMaterial({ light, sway: layer.sway ?? 0, leafy: layer.leafy ?? false });
    const groups = layer.models.map((): Placement[] => []);
    for (const placement of scatter(map, terrain, layer, random, taken)) {
      const index = random.int(0, groups.length - 1);
      const faces = layer.facing?.includes(layer.models[index] ?? '') ?? false;
      groups[index]?.push(faces ? { ...placement, turn: (placement.turn / Math.PI - 1) * 0.6 } : placement);
    }
    // Trees first: whatever they cover does not have to be drawn.
    const order = layer.leafy ? 1 : 0;
    layer.models.forEach((name, index) => add(name, groups[index] ?? [], matte, layer.castShadow ?? true, order));
  }
  return forest;
}
