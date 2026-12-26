import * as THREE from 'three';
import fit from './blairFingerFit.json';

/**
 * The Blair GLB labels an almost entirely opaque atlas as BLEND. Three.js then
 * disables depth writing, which lets the model's overlapping boot layers
 * overdraw one another. Match the measured asset signature and restore depth
 * writing on that one material while preserving its blend mode and alpha.
 */
export function repairBlairBlendMaterial(root: THREE.Object3D) {
  const expectedMesh = (() => {
    let match: THREE.SkinnedMesh | null = null;
    root.traverse((node) => {
      if (match || !(node as THREE.SkinnedMesh).isSkinnedMesh) return;
      const mesh = node as THREE.SkinnedMesh;
      const position = mesh.geometry.getAttribute('position');
      if (
        mesh.skeleton.bones.length === 62 &&
        position?.count === fit.vertexCount &&
        fit.samples.every((sample) =>
          sample.p.every((value, axis) => Math.abs(position.getComponent(sample.index, axis) - value) < 1e-6),
        )
      ) match = mesh;
    });
    return match;
  })();

  if (!expectedMesh) return false;
  const mesh = expectedMesh as THREE.SkinnedMesh;
  const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  const index = materials.findIndex((material) =>
    material.name === 'Material_1' &&
    material.transparent &&
    material.opacity === 1 &&
    material.alphaTest === 0 &&
    !material.depthWrite &&
    Boolean((material as THREE.MeshStandardMaterial).map),
  );
  if (index < 0) return false;

  // SkeletonUtils.clone shares imported GLTF materials. Clone this one before
  // changing render state so the cached source and other asset instances stay
  // untouched.
  const repaired = materials[index].clone();
  repaired.depthWrite = true;
  repaired.needsUpdate = true;
  if (Array.isArray(mesh.material)) {
    const next = [...mesh.material];
    next[index] = repaired;
    mesh.material = next;
  } else {
    mesh.material = repaired;
  }
  return true;
}
