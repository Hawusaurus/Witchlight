import {
  BufferAttribute,
  ClampToEdgeWrapping,
  DataTexture,
  LinearFilter,
  Mesh,
  type Node,
  MeshLambertNodeMaterial,
  PlaneGeometry,
  RGBAFormat,
  type Texture,
} from 'three/webgpu';
import {
  color,
  float,
  floor,
  Fn,
  fract,
  hash,
  If,
  mix,
  normalLocal,
  positionWorld,
  smoothstep,
  texture,
  transformNormalToView,
  vec2,
  vec3,
} from 'three/tsl';
import type { GameMap } from '../sim';
import type { Terrain } from './terrain';

/** The ground reaches well past the map, so the camera never sees its edge. */
export const GROUND = { width: 150, depth: 96, centerZ: -8 } as const;

const PATH_RANGE = 8;
const FOREST_RANGE = 16;

/**
 * Bakes the terrain's distances into a texture for the shaders: distance to the
 * path in red (0 to 8), distance to the forest edge in green (-16 to 16).
 */
export function createFieldTexture(terrain: Terrain): DataTexture {
  const columns = 450;
  const rows = 288;
  const data = new Uint8Array(columns * rows * 4);
  const byte = (value: number): number => Math.round(Math.min(1, Math.max(0, value)) * 255);
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const x = ((column + 0.5) / columns - 0.5) * GROUND.width;
      const z = ((row + 0.5) / rows - 0.5) * GROUND.depth + GROUND.centerZ;
      const index = (row * columns + column) * 4;
      data[index] = byte(terrain.pathDistance(x, z) / PATH_RANGE);
      data[index + 1] = byte(terrain.forestDistance(x, z) / (2 * FOREST_RANGE) + 0.5);
      data[index + 3] = 255;
    }
  }
  const field = new DataTexture(data, columns, rows, RGBAFormat);
  field.wrapS = field.wrapT = ClampToEdgeWrapping;
  field.magFilter = field.minFilter = LinearFilter;
  field.needsUpdate = true;
  return field;
}

/** Shader values for the current spot on the ground. */
export function readField(field: Texture) {
  const uv = vec2(
    positionWorld.x.div(GROUND.width).add(0.5),
    positionWorld.z.sub(GROUND.centerZ).div(GROUND.depth).add(0.5),
  );
  const value = texture(field, uv);
  return {
    pathDistance: value.r.mul(PATH_RANGE),
    forestDistance: value.g.sub(0.5).mul(2 * FOREST_RANGE),
  };
}

/** A sheet that follows the terrain, `lift` above it. */
export function createTerrainSheet(
  terrain: Terrain,
  columns: number,
  rows: number,
  lift = 0,
  keep?: (x: number, z: number) => boolean,
): PlaneGeometry {
  const geometry = new PlaneGeometry(GROUND.width, GROUND.depth, columns, rows);
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(0, 0, GROUND.centerZ);
  const position = geometry.getAttribute('position') as BufferAttribute;
  for (let i = 0; i < position.count; i += 1) {
    position.setY(i, terrain.height(position.getX(i), position.getZ(i)) + lift);
  }
  geometry.computeVertexNormals();
  if (keep && geometry.index) {
    const corners = Array.from(geometry.index.array);
    const kept = (corner: number): boolean => keep(position.getX(corner), position.getZ(corner));
    geometry.setIndex(corners.filter((_, i) => corners.slice(i - (i % 3), i - (i % 3) + 3).some(kept)));
  }
  return geometry;
}

/**
 * Splits the ground into irregular slabs. Returns the distance to the nearest
 * and second nearest slab centre, and a random number per slab.
 */
const slabs = Fn(([spot]: [Node<'vec2'>]) => {
  const cell = floor(spot);
  const inside = fract(spot);
  const random = (at: Node<'vec2'>, salt: number) =>
    hash(at.x.add(500).add(at.y.add(500).mul(1031)).add(salt * 7919));
  const nearest = float(8).toVar();
  const second = float(8).toVar();
  const pick = float(0).toVar();
  for (let y = -1; y <= 1; y += 1) {
    for (let x = -1; x <= 1; x += 1) {
      const neighbour = cell.add(vec2(x, y));
      const centre = vec2(random(neighbour, 1), random(neighbour, 2)).mul(0.8).add(0.1).add(vec2(x, y));
      const distance = centre.sub(inside).length();
      If(distance.lessThan(nearest), () => {
        second.assign(nearest);
        nearest.assign(distance);
        pick.assign(random(neighbour, 3));
      }).ElseIf(distance.lessThan(second), () => {
        second.assign(distance);
      });
    }
  }
  return vec3(nearest, second, pick);
});

export function createGround(
  map: GameMap,
  terrain: Terrain,
  field: Texture,
  noise: Texture,
  lamps: Node<'vec3'>,
): Mesh {
  const material = new MeshLambertNodeMaterial();
  material.emissiveNode = lamps;
  const spot = positionWorld.xz;

  material.colorNode = Fn(() => {
    const { pathDistance, forestDistance } = readField(field);
    const soft = texture(noise, spot.mul(0.021)).r.toVar();
    const patches = texture(noise, spot.mul(0.058)).r.toVar();
    const fine = texture(noise, spot.mul(0.17)).g.toVar();

    const moss = mix(color(0x1b302a), color(0x4a6a4a), smoothstep(0.3, 0.75, patches.mul(0.65).add(fine.mul(0.35))));
    const forestFloor = mix(color(0x0d1620), color(0x20293a), fine);
    const inForest = smoothstep(-1.5, 3.5, forestDistance.add(soft.sub(0.5).mul(4)));
    const result = mix(moss, forestFloor, inForest).toVar();

    const edge = pathDistance.add(patches.sub(0.5).mul(1.5)).add(fine.sub(0.5).mul(0.7)).toVar();
    const onPath = float(1).sub(smoothstep(map.pathWidth * 0.42, map.pathWidth * 0.68, edge)).toVar();
    // The paving is expensive, so it is worked out only where there is a path.
    If(onPath.greaterThan(0.001), () => {
      // Trodden earth, with old paving that gets denser near the Witchlight.
      const earth = mix(color(0x2c2329), color(0x5e4d4c), fine.mul(0.75).add(soft.mul(0.25)));
      const slab = slabs(spot.mul(1.05).add(vec2(patches, soft).mul(0.9)));
      const gap = slab.y.sub(slab.x).add(fine.sub(0.5).mul(0.12));
      const stone = mix(color(0x47454f), color(0x8b8a90), slab.z.mul(0.6).add(fine.mul(0.5)));
      const worn = stone.mul(smoothstep(0.02, 0.42, gap).mul(0.45).add(0.6));
      const lightDistance = spot.sub(vec2(map.witchlight.x, map.witchlight.z)).length();
      // Every slab is either there or gone; more are gone further out.
      const present = smoothstep(0, 0.04, float(1.05).sub(smoothstep(4, 40, lightDistance).mul(0.85)).sub(slab.z));
      const path = mix(earth, worn, smoothstep(0.07, 0.15, gap).mul(present));
      // A darker rim makes the path look sunken.
      const rim = smoothstep(map.pathWidth * 0.3, map.pathWidth * 0.6, edge).mul(onPath);
      result.assign(mix(result, path.mul(float(1).sub(rim.mul(0.55))), onPath));
    });
    return result;
  })();

  // Small bumps, so that the low light of the Witchlight brings out the surface.
  const bump = (offset: Node<'vec2'>) => texture(noise, spot.add(offset).mul(0.09)).g;
  const here = bump(vec2(0, 0));
  const slope = vec3(here.sub(bump(vec2(0.25, 0))), 0, here.sub(bump(vec2(0, 0.25))));
  const strength = smoothstep(map.pathWidth * 0.42, map.pathWidth * 0.68, readField(field).pathDistance).mul(0.8).add(0.9);
  material.normalNode = transformNormalToView(normalLocal.add(slope.mul(strength)).normalize());

  const ground = new Mesh(createTerrainSheet(terrain, 225, 144), material);
  ground.name = 'Ground';
  ground.receiveShadow = true;
  // Drawn last, because plants and trees cover much of it.
  ground.renderOrder = 2;
  return ground;
}
