import * as THREE from 'three';

// Use the same name/UUID identity as the hierarchy and bone gizmo. Property
// binding lookup also handles imported track paths without guessing rig names.
export function resolveAnimationPart(root: THREE.Object3D, identity: string | null) {
  if (!identity || identity === 'Root' || identity === root.userData.id) return root;
  let found: THREE.Object3D | null = null;
  root.traverse((node) => {
    if (node.name === identity || node.uuid === identity) found = node;
  });
  if (found) return found;
  try {
    const path = THREE.PropertyBinding.parseTrackName(identity);
    return THREE.PropertyBinding.findNode(root, path.nodeName) ?? null;
  } catch {
    return null;
  }
}

export function animationPartFrame(root: THREE.Object3D, part: THREE.Object3D, camera: THREE.PerspectiveCamera) {
  root.updateWorldMatrix(true, true);
  const bounds = new THREE.Box3().setFromObject(root, true);
  const size = bounds.getSize(new THREE.Vector3());
  const span = Math.max(size.x, size.y, size.z, 0.01);
  const center = bounds.isEmpty() ? root.getWorldPosition(new THREE.Vector3()) : bounds.getCenter(new THREE.Vector3());
  if (part !== root) {
    const bodyCenter = center.clone();
    part.getWorldPosition(center);
    const lengths = part.children
      .filter((node) => (node as THREE.Bone).isBone)
      .map((node) => node.getWorldPosition(new THREE.Vector3()).distanceTo(center));
    if ((part.parent as THREE.Bone)?.isBone)
      lengths.push(part.parent!.getWorldPosition(new THREE.Vector3()).distanceTo(center));
    const central = !(part.parent as THREE.Bone)?.isBone || center.distanceTo(bodyCenter) < span * 0.15;
    const extent = central
      ? span * 0.8
      : THREE.MathUtils.clamp(Math.max(...lengths, span * 0.12) * 2.2, span * 0.22, span * 0.65);
    return {
      center,
      distance: Math.max(camera.near * 8, (extent / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2))) * 1.35),
    };
  }
  const vertical = Math.max(size.y, size.x / camera.aspect, span * 0.6);
  return {
    center,
    distance: Math.max(
      camera.near * 8,
      (vertical / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2))) * 1.35 + size.z / 2,
    ),
  };
}
