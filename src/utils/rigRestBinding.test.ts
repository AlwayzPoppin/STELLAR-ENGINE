import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { applySavedRestPose, captureRigRestPose, restoreRigRestPose, repairBlairFingerRig } from './blairFingerRepair';

describe('rest correction binding', () => {
  function rig() {
    const root = new THREE.Group();
    root.rotation.y = 0.6;
    root.scale.setScalar(0.01);
    const bone = new THREE.Bone();
    bone.name = 'Hand';
    bone.position.y = 10;
    root.add(bone);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute([1, 12, 3], 3));
    geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute([0, 0, 0, 0], 4));
    geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute([1, 0, 0, 0], 4));
    const mesh = new THREE.SkinnedMesh(geometry);
    root.add(mesh);
    root.updateMatrixWorld(true);
    const basis = new THREE.Matrix4().makeRotationY(Math.PI);
    mesh.bind(new THREE.Skeleton([bone], [bone.matrixWorld.clone().invert().multiply(basis)]), new THREE.Matrix4());
    mesh.skeleton.update();
    return { root, bone, mesh };
  }
  it('preserves neutral geometry and cached sibling inverse binds after moving a rest joint', () => {
    const { root, mesh } = rig();
    const a = clone(root),
      b = clone(root);
    const original = mesh.skeleton.boneInverses[0].clone();
    const aMesh = a.children.find((node) => (node as THREE.SkinnedMesh).isSkinnedMesh) as THREE.SkinnedMesh;
    a.updateWorldMatrix(true, true);
    aMesh.skeleton.update();
    const neutral = aMesh.getVertexPosition(0, new THREE.Vector3());
    applySavedRestPose(a, { Hand: { position: [4, 15, 2], rotation: [0.1, 0.2, 0.3], scale: [1, 1, 1] } });
    expect(aMesh.getVertexPosition(0, new THREE.Vector3()).distanceTo(neutral)).toBeLessThan(1e-5);
    expect(mesh.skeleton.boneInverses[0].equals(original)).toBe(true);
    const bMesh = b.children.find((node) => (node as THREE.SkinnedMesh).isSkinnedMesh) as THREE.SkinnedMesh;
    expect(bMesh.skeleton.boneInverses[0].equals(original)).toBe(true);
  });
  it('restores the captured pose and leaves unrelated rigs out of the Blair repair', () => {
    const { root, bone } = rig();
    captureRigRestPose(root);
    bone.position.set(2, 3, 4);
    bone.rotation.x = 1;
    restoreRigRestPose(root);
    expect(bone.position.toArray()).toEqual([0, 10, 0]);
    expect(bone.rotation.x).toBeCloseTo(0);
    expect(repairBlairFingerRig(root)).toBe(false);
  });
});
