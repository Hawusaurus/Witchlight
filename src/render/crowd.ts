import { Color, DynamicDrawUsage, Group, InstancedMesh, type Material, Matrix4 } from 'three/webgpu';
import { createGlowMaterial } from './materials';
import type { ModelPart } from './models';

const NOWHERE = new Matrix4().makeScale(0, 0, 0);
const WHITE = new Color(1, 1, 1);

/** Many moving copies of one model. Fill it anew every frame: begin, add each copy, end. */
export interface Crowd {
  readonly object: Group;
  begin(): void;
  add(place: Matrix4, tint?: Color): void;
  end(): void;
}

export interface CrowdOptions {
  readonly capacity: number;
  readonly castShadow?: boolean;
  readonly receiveShadow?: boolean;
  /** For the glowing parts, if they should not look like all others. */
  readonly glow?: Material;
}

export function createCrowd(parts: readonly ModelPart[], matte: Material, options: CrowdOptions): Crowd {
  const { capacity, castShadow = false, receiveShadow = true, glow = createGlowMaterial() } = options;
  const object = new Group();
  const meshes = parts.map(({ geometry, glows }) => {
    const mesh = new InstancedMesh(geometry, glows ? glow : matte, capacity);
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    for (let i = 0; i < capacity; i += 1) mesh.setColorAt(i, WHITE);
    mesh.instanceColor?.setUsage(DynamicDrawUsage);
    mesh.castShadow = castShadow && !glows;
    mesh.receiveShadow = receiveShadow && !glows;
    mesh.frustumCulled = false;
    object.add(mesh);
    return mesh;
  });

  let count = 0;
  const end = (): void => {
    for (const mesh of meshes) {
      // One invisible copy stays, so that the shaders are ready before the first real one.
      if (count === 0) mesh.setMatrixAt(0, NOWHERE);
      mesh.count = Math.max(1, count);
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  };
  end();

  return {
    object,
    begin() {
      count = 0;
    },
    add(place, tint = WHITE) {
      if (count >= capacity) return;
      for (const mesh of meshes) {
        mesh.setMatrixAt(count, place);
        mesh.setColorAt(count, tint);
      }
      count += 1;
    },
    end,
  };
}
