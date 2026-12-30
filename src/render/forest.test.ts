import { BoxGeometry, type InstancedMesh, Matrix4, PerspectiveCamera, PointLight, Vector3 } from 'three/webgpu';
import { vec2, vec3 } from 'three/tsl';
import { describe, expect, it } from 'vitest';
import { gladeMap } from '../sim';
import { createNightLights } from './atmosphere';
import { createCamera, frameMap } from './camera';
import { createForest } from './forest';
import { FOREST_LAYERS } from './scatter';
import { createTerrain } from './terrain';

/** A forest of plain boxes, so that no model files are needed. */
function plantForest() {
  const box = new BoxGeometry(1, 2, 1).translate(0, 1, 0);
  const names = ['altar', ...FOREST_LAYERS.flatMap(({ models }) => models)];
  const models = new Map(names.map((name) => [name, [{ geometry: box, glows: false }]]));
  const light = new Vector3();
  const forest = createForest(gladeMap, createTerrain(gladeMap), models, { light, lamps: vec3(0) }, {
    ...createNightLights(),
    witchlight: new PointLight(),
    source: light,
    shadeAt: () => vec2(1),
    lampTint: vec3(0),
  });
  const meshes = forest.object.children as InstancedMesh[];
  const find = (name: string): InstancedMesh => {
    const mesh = meshes.find((each) => each.name === name);
    if (!mesh) throw new Error(`No "${name}" in the forest`);
    return mesh;
  };
  return { forest, meshes, find };
}

function lookAtGlade(): PerspectiveCamera {
  const camera = createCamera();
  frameMap(camera, gladeMap, 16 / 9);
  return camera;
}

/** How many copies are drawn while the shadows are made. */
function countInShadows(mesh: InstancedMesh): number {
  const nothing = undefined as never;
  mesh.onBeforeShadow(nothing, nothing, nothing, nothing, nothing, nothing, nothing);
  const { count } = mesh;
  mesh.onAfterShadow(nothing, nothing, nothing, nothing, nothing, nothing, nothing);
  return count;
}

const spotsOf = (mesh: InstancedMesh, count = mesh.count): string[] => {
  const place = new Matrix4();
  return Array.from({ length: count }, (_, index) => {
    mesh.getMatrixAt(index, place);
    const { x, z } = new Vector3().setFromMatrixPosition(place);
    return `${x.toFixed(3)} ${z.toFixed(3)}`;
  }).sort();
};

describe('forest', () => {
  it('draws only the trees in view, but keeps the shadows of all', () => {
    const { forest, find } = plantForest();
    const fir = find('fir_a');
    const all = fir.count;
    forest.watch(lookAtGlade());
    expect(fir.count).toBeGreaterThan(0);
    expect(fir.count).toBeLessThan(all);
    expect(countInShadows(fir)).toBe(all);
    // Making shadows must not change what the next picture shows.
    expect(fir.count).toBeLessThan(all);
  });

  it('draws everything whose foot is in the picture', () => {
    const { forest, meshes } = plantForest();
    const camera = lookAtGlade();
    const everything = meshes.map((mesh) => spotsOf(mesh));
    forest.watch(camera);
    const terrain = createTerrain(gladeMap);
    meshes.forEach((mesh, index) => {
      const drawn = new Set(spotsOf(mesh));
      for (const spot of everything[index] ?? []) {
        const [x = 0, z = 0] = spot.split(' ').map(Number);
        const seen = new Vector3(x, terrain.height(x, z), z).project(camera);
        if (Math.abs(seen.x) < 1 && Math.abs(seen.y) < 1) expect(drawn.has(spot), `${mesh.name} at ${spot}`).toBe(true);
      }
    });
  });

  it('makes room for a tower and puts everything back', () => {
    const { forest, find } = plantForest();
    forest.watch(lookAtGlade());
    const grass = find('grass_a');
    const before = spotsOf(grass);
    forest.clear(-2, 3, 1.5);
    forest.clear(-1.5, 3, 1.5);
    const cleared = spotsOf(grass, countInShadows(grass)).map((spot) => spot.split(' ').map(Number));
    expect(grass.count).toBeLessThan(before.length);
    for (const [x = 0, z = 0] of cleared) {
      expect(Math.min(Math.hypot(x + 2, z - 3), Math.hypot(x + 1.5, z - 3))).toBeGreaterThan(1.5);
    }
    forest.restore();
    expect(spotsOf(grass)).toEqual(before);
  });

  it('never clears trees', () => {
    const { forest, find } = plantForest();
    const fir = find('fir_a');
    const all = spotsOf(fir);
    forest.clear(0, 0, 100);
    expect(spotsOf(fir)).toEqual(all);
    expect(find('rock_a').count).toBe(0);
  });
});
