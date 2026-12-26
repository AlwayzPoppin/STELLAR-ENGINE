import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import fit from './blairFingerFit.json';
import { repairBlairBlendMaterial } from './blairMaterialRepair';

function makeBlairLikeRoot() {
  const root = new THREE.Group();
  const positions = new Float32Array(fit.vertexCount * 3);
  fit.samples.forEach(({ index, p }) => positions.set(p, index * 3));
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const texture = new THREE.Texture();
  const material = new THREE.MeshStandardMaterial({
    name: 'Material_1',
    map: texture,
    transparent: true,
    opacity: 1,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.SkinnedMesh(geometry, material);
  const bones = Array.from({ length: 62 }, () => new THREE.Bone());
  mesh.bind(new THREE.Skeleton(bones));
  root.add(mesh);
  return { root, sourceMaterial: material, texture, mesh };
}

describe('repairBlairBlendMaterial', () => {
  it('restores depth writing only for the measured Blair asset material', () => {
    const { root, sourceMaterial, texture, mesh } = makeBlairLikeRoot();

    expect(repairBlairBlendMaterial(root)).toBe(true);
    expect(mesh.material).not.toBe(sourceMaterial);
    expect(sourceMaterial.transparent).toBe(true);
    expect(sourceMaterial.depthWrite).toBe(false);
    expect(mesh.material).toMatchObject({
      name: 'Material_1',
      transparent: true,
      opacity: 1,
      depthWrite: true,
      side: THREE.DoubleSide,
      alphaTest: 0,
    });
    expect((mesh.material as THREE.MeshStandardMaterial).map).toBe(texture);
    expect(repairBlairBlendMaterial(root)).toBe(false);
  });

  it('leaves other transparent assets and nonmatching meshes unchanged', () => {
    const { root, mesh, sourceMaterial } = makeBlairLikeRoot();
    mesh.geometry.getAttribute('position').setX(0, 0.25);

    expect(repairBlairBlendMaterial(root)).toBe(false);
    expect(mesh.material).toBe(sourceMaterial);
    expect(sourceMaterial.transparent).toBe(true);
    expect(sourceMaterial.depthWrite).toBe(false);
  });

  it('reapplies on a fresh scene clone without mutating the shared GLTF material', () => {
    const first = makeBlairLikeRoot();
    const second = makeBlairLikeRoot();
    second.mesh.material = first.sourceMaterial;

    expect(repairBlairBlendMaterial(first.root)).toBe(true);
    expect(second.mesh.material).toBe(first.sourceMaterial);
    expect(repairBlairBlendMaterial(second.root)).toBe(true);
    expect(first.mesh.material).not.toBe(second.mesh.material);
    expect(first.mesh.material).toMatchObject({ transparent: true, depthWrite: true });
    expect(second.mesh.material).toMatchObject({ transparent: true, depthWrite: true });
    expect(first.sourceMaterial).toMatchObject({ transparent: true, depthWrite: false });
  });
});
