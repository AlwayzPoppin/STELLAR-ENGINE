import * as THREE from 'three';
import type { SceneObject } from '../types';

export const computeObjectBounds = (obj: SceneObject): {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
} => {
  if (obj.customBounds) {
    return obj.customBounds;
  }

  // 1. Create the matching Three.js geometry
  let geom: THREE.BufferGeometry;
  const geomType = obj.geometry || 'box';

  switch (geomType) {
    case 'box':
      geom = new THREE.BoxGeometry(1, 1, 1);
      break;
    case 'sphere':
      geom = new THREE.SphereGeometry(0.5, 32, 32);
      break;
    case 'cylinder':
      geom = new THREE.CylinderGeometry(0.5, 0.5, 1, 32);
      break;
    case 'cone':
      geom = new THREE.ConeGeometry(0.5, 1, 32);
      break;
    case 'plane':
      geom = new THREE.PlaneGeometry(1, 1);
      break;
    case 'torus':
      geom = new THREE.TorusGeometry(0.4, 0.1, 16, 100);
      break;
    case 'torusKnot':
      geom = new THREE.TorusKnotGeometry(0.4, 0.1, 64, 8);
      break;
    case 'ring':
      geom = new THREE.RingGeometry(0.2, 0.5, 32);
      break;
    default:
      // Fallback for custom shapes, groups, lights or emitters
      geom = new THREE.BoxGeometry(1, 1, 1);
  }

  // 2. Apply transformations using a dummy mesh
  const mesh = new THREE.Mesh(geom);
  mesh.scale.set(obj.scale[0], obj.scale[1], obj.scale[2]);
  mesh.rotation.set(obj.rotation[0], obj.rotation[1], obj.rotation[2]);
  mesh.position.set(0, 0, 0);
  mesh.updateMatrixWorld(true);

  // 3. Compute bounding box in world space
  const box = new THREE.Box3();
  box.setFromObject(mesh);

  const bounds = {
    minX: -box.min.x,
    maxX: box.max.x,
    minY: -box.min.y,
    maxY: box.max.y,
    minZ: -box.min.z,
    maxZ: box.max.z,
  };

  // Clean up
  geom.dispose();

  return bounds;
};

export function isDescendantOf(objId: string, parentTargetId: string, objects: SceneObject[]): boolean {
  let currentId: string | null = objId;
  const visited = new Set<string>();
  while (currentId) {
    if (currentId === parentTargetId) return true;
    if (visited.has(currentId)) break;
    visited.add(currentId);
    const parentObj = objects.find((o) => o.id === currentId);
    currentId = parentObj?.parentId || null;
  }
  return false;
}

export function getWorldPositionOfObject(obj: SceneObject, objects: SceneObject[]): [number, number, number] {
  let x = obj.position[0];
  let y = obj.position[1];
  let z = obj.position[2];
  let currentParentId = obj.parentId;
  const visited = new Set<string>();
  while (currentParentId) {
    if (visited.has(currentParentId)) break;
    visited.add(currentParentId);
    const parentObj = objects.find((o) => o.id === currentParentId);
    if (parentObj) {
      x += parentObj.position[0];
      y += parentObj.position[1];
      z += parentObj.position[2];
      currentParentId = parentObj.parentId;
    } else {
      break;
    }
  }
  return [x, y, z];
}

const getTerrainLocalHeight = (localX: number, localY: number, heightData?: number[]): number => {
  if (!heightData || heightData.length === 0) return 0;

  // Convert local coordinates to grid coordinates (0 to 64)
  const colFloat = (localX + 0.5) * 64;
  const rowFloat = (0.5 - localY) * 64;

  // Clamp to grid boundaries
  const col = Math.max(0, Math.min(63, Math.floor(colFloat)));
  const row = Math.max(0, Math.min(63, Math.floor(rowFloat)));

  const colWeight = colFloat - col;
  const rowWeight = rowFloat - row;

  // The grid has 65 vertices per row (64 segments + 1)
  const i00 = row * 65 + col;
  const i10 = row * 65 + (col + 1);
  const i01 = (row + 1) * 65 + col;
  const i11 = (row + 1) * 65 + (col + 1);

  const h00 = heightData[i00] || 0;
  const h10 = heightData[i10] || 0;
  const h01 = heightData[i01] || 0;
  const h11 = heightData[i11] || 0;

  // Bilinear interpolation for smooth height mapping
  const hTop = h00 * (1 - colWeight) + h10 * colWeight;
  const hBottom = h01 * (1 - colWeight) + h11 * colWeight;
  const hFinal = hTop * (1 - rowWeight) + hBottom * rowWeight;

  return hFinal;
};

export const getTerrainWorldHeightAt = (
  worldX: number,
  worldZ: number,
  terrainObj: SceneObject
): number | null => {
  // 1. Recreate the terrain's world matrix
  const matrix = new THREE.Matrix4();
  const position = new THREE.Vector3(terrainObj.position[0], terrainObj.position[1], terrainObj.position[2]);
  const rotation = new THREE.Euler(terrainObj.rotation[0], terrainObj.rotation[1], terrainObj.rotation[2]);
  const scale = new THREE.Vector3(terrainObj.scale[0], terrainObj.scale[1], terrainObj.scale[2]);
  const quaternion = new THREE.Quaternion().setFromEuler(rotation);

  matrix.compose(position, quaternion, scale);

  // 2. Invert the matrix to transform world coordinates to local coordinates
  const invMatrix = matrix.clone().invert();
  const worldPoint = new THREE.Vector3(worldX, 0, worldZ);
  const localPoint = worldPoint.clone().applyMatrix4(invMatrix);

  // 3. Check if local coordinates are inside the plane boundary (width 1, height 1)
  if (localPoint.x >= -0.5 && localPoint.x <= 0.5 && localPoint.y >= -0.5 && localPoint.y <= 0.5) {
    // 4. Calculate local height using heightData
    const localHeight = getTerrainLocalHeight(localPoint.x, localPoint.y, terrainObj.heightData);

    // 5. Transform the local point (including local height) back to world space
    const surfaceLocalPoint = new THREE.Vector3(localPoint.x, localPoint.y, localHeight);
    const surfaceWorldPoint = surfaceLocalPoint.applyMatrix4(matrix);

    return surfaceWorldPoint.y;
  }

  return null;
};

export const getSceneTerrainHeightAt = (
  worldX: number,
  worldZ: number,
  objects: SceneObject[],
  defaultFallbackY: number = 0
): number => {
  const terrainObjects = objects.filter(
    (o) =>
      o.geometry === 'plane' &&
      (o.id === 'obj_3' || o.name === 'Ground Plane' || o.heightData) &&
      !isDescendantOf(o.id, 'asset_vault', objects)
  );

  let highestTerrain: number | null = null;
  for (const terrain of terrainObjects) {
    const height = getTerrainWorldHeightAt(worldX, worldZ, terrain);
    if (height !== null) {
      if (highestTerrain === null || height > highestTerrain) {
        highestTerrain = height;
      }
    }
  }

  return highestTerrain !== null ? highestTerrain : defaultFallbackY;
};
