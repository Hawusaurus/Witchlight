import type { BufferGeometry, Mesh } from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

/** One piece of a model. "Glow" pieces give off light, "Matte" ones do not. */
export interface ModelPart {
  readonly geometry: BufferGeometry;
  readonly glows: boolean;
}

export type ModelLibrary = ReadonlyMap<string, readonly ModelPart[]>;

/** Loads model files and lists every model in them by its Blender name. */
export async function loadModels(urls: readonly string[]): Promise<ModelLibrary> {
  const loader = new GLTFLoader();
  const files = await Promise.all(urls.map((url) => loader.loadAsync(url)));
  const library = new Map<string, ModelPart[]>();
  for (const { scene } of files) {
    for (const node of scene.children) {
      const parts: ModelPart[] = [];
      node.traverse((child) => {
        const mesh = child as Mesh;
        if (!mesh.isMesh || Array.isArray(mesh.material)) return;
        parts.push({ geometry: mesh.geometry, glows: mesh.material.name === 'Glow' });
      });
      library.set(node.name, parts);
    }
  }
  return library;
}
