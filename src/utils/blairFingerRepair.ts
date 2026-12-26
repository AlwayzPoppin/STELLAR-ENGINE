import * as THREE from 'three';
import fit from './blairFingerFit.json';

type RestTransform = { position: number[]; rotation: number[]; scale: number[] };
const authoredRigRest = new WeakMap<
  THREE.Object3D,
  Map<THREE.Object3D, { p: THREE.Vector3; q: THREE.Quaternion; s: THREE.Vector3 }>
>();
export function captureRigRestPose(root: THREE.Object3D) {
  const pose = new Map<THREE.Object3D, { p: THREE.Vector3; q: THREE.Quaternion; s: THREE.Vector3 }>();
  root.traverse((node) => {
    if ((node as THREE.Bone).isBone)
      pose.set(node, { p: node.position.clone(), q: node.quaternion.clone(), s: node.scale.clone() });
  });
  authoredRigRest.set(root, pose);
}
export function restoreRigRestPose(root: THREE.Object3D) {
  authoredRigRest.get(root)?.forEach((pose, bone) => {
    bone.position.copy(pose.p);
    bone.quaternion.copy(pose.q);
    bone.scale.copy(pose.s);
  });
  root.updateWorldMatrix(true, true);
}
export function isLegacyBlairFingerRest(name: string, rest: RestTransform) {
  const original = fit.originalJoints.find((joint) => joint.name === name);
  if (!original) return false;
  const quaternion = new THREE.Quaternion().setFromEuler(
    new THREE.Euler(...(rest.rotation as [number, number, number])),
  );
  return (
    new THREE.Vector3().fromArray(rest.position).distanceTo(new THREE.Vector3().fromArray(original.position)) < 1e-4 &&
    Math.abs(quaternion.dot(new THREE.Quaternion().fromArray(original.quaternion))) > 1 - 1e-6 &&
    rest.scale.every((v) => Math.abs(v - 1) < 1e-6)
  );
}

export function hasAuthoredBlairFingerRest(rest: Record<string, RestTransform> | undefined) {
  return Boolean(
    rest &&
    Object.entries(rest).some(
      ([name, transform]) =>
        fit.originalJoints.some((joint) => joint.name === name) && !isLegacyBlairFingerRest(name, transform),
    ),
  );
}

// Existing rest editing must rebuild bindings on load, not apply a bind pose
// later as an animation offset. Preserve the same imported common bind basis.
export function applySavedRestPose(
  root: THREE.Object3D,
  rest: Record<string, RestTransform> | undefined,
  repairedVersion?: number,
) {
  if (!rest) return;
  root.updateWorldMatrix(true, true);
  const skeletons = new Set<THREE.Skeleton>();
  root.traverse((node) => {
    if ((node as THREE.SkinnedMesh).isSkinnedMesh) skeletons.add((node as THREE.SkinnedMesh).skeleton);
  });
  const products = new Map<THREE.Skeleton, THREE.Matrix4[]>();
  skeletons.forEach((skeleton) => {
    products.set(
      skeleton,
      skeleton.bones.map((bone, i) => bone.matrixWorld.clone().multiply(skeleton.boneInverses[i])),
    );
    skeleton.boneInverses = skeleton.boneInverses.map((matrix) => matrix.clone());
  });
  root.traverse((node) => {
    const transform = rest[node.name];
    if (!(node as THREE.Bone).isBone || !transform) return;
    if (root.userData.blairFingerRepair && !repairedVersion && isLegacyBlairFingerRest(node.name, transform)) return;
    node.position.fromArray(transform.position);
    node.rotation.fromArray(transform.rotation as any);
    node.scale.fromArray(transform.scale);
  });
  root.updateWorldMatrix(true, true);
  skeletons.forEach((skeleton) => {
    skeleton.boneInverses = skeleton.bones.map((bone, i) =>
      bone.matrixWorld.clone().invert().multiply(products.get(skeleton)![i]),
    );
    skeleton.update();
  });
}

// A measured asset repair, not a general finger generator. The geometry
// signature limits this migration to Blair's existing 62-joint added rig.
export function repairBlairFingerRig(root: THREE.Object3D) {
  if (root.userData.blairFingerRepair === fit.version) return false;
  let alreadyRepaired = false;
  root.traverse((node) => {
    if (node.userData.blairFingerRepair === fit.version) alreadyRepaired = true;
  });
  if (alreadyRepaired) {
    root.userData.blairFingerRepair = fit.version;
    return false;
  }
  const meshes: THREE.SkinnedMesh[] = [];
  root.traverse((node) => {
    if ((node as THREE.SkinnedMesh).isSkinnedMesh) meshes.push(node as THREE.SkinnedMesh);
  });
  const mesh = meshes.find((mesh) => {
    const position = mesh.geometry.getAttribute('position');
    return (
      mesh.skeleton.bones.length === 62 &&
      position?.count === fit.vertexCount &&
      fit.samples.every((sample) =>
        sample.p.every((value, axis) => Math.abs(position.getComponent(sample.index, axis) - value) < 1e-6),
      )
    );
  });
  if (!mesh || !root.getObjectByName('LeftHandThumb_03') || !root.getObjectByName('RightHandThumb_03')) return false;
  if (
    !fit.originalJoints.every((original) => {
      const bone = root.getObjectByName(original.name);
      return (
        bone &&
        bone.position.distanceTo(new THREE.Vector3().fromArray(original.position)) < 1e-4 &&
        Math.abs(bone.quaternion.dot(new THREE.Quaternion().fromArray(original.quaternion))) > 1 - 1e-6
      );
    })
  )
    return false;
  root.updateWorldMatrix(true, true);
  const skeleton = mesh.skeleton;
  // SkeletonUtils clones bones but shares this array with the source GLTF.
  skeleton.boneInverses = skeleton.boneInverses.map((matrix) => matrix.clone());
  skeleton.update();
  const oldProducts = skeleton.bones.map((bone, i) => bone.matrixWorld.clone().multiply(skeleton.boneInverses[i]));
  const handIndices = new Map<string, number[]>();
  const positions = new Map<string, Map<number, THREE.Vector3>>();
  const skinIndex = mesh.geometry.getAttribute('skinIndex'),
    skinWeight = mesh.geometry.getAttribute('skinWeight');
  for (const side of ['Left', 'Right'] as const) {
    const hand = root.getObjectByName(`${side}Hand`)!;
    const inverse = hand.matrixWorld.clone().invert();
    const indices = skeleton.bones
      .map((bone, i) => (bone.name.startsWith(`${side}Hand`) ? i : -1))
      .filter((i) => i >= 0);
    handIndices.set(side, indices);
    const pointMap = new Map<number, THREE.Vector3>();
    for (let i = 0; i < skinIndex.count; i++) {
      let weight = 0;
      for (let k = 0; k < 4; k++)
        if (indices.includes(skinIndex.getComponent(i, k))) weight += skinWeight.getComponent(i, k);
      if (weight > 0.01)
        pointMap.set(
          i,
          mesh.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(mesh.matrixWorld).applyMatrix4(inverse),
        );
    }
    positions.set(side, pointMap);
  }
  const changed = new Set<THREE.Bone>();
  for (const side of ['Left', 'Right'] as const) {
    const hand = root.getObjectByName(`${side}Hand`)!;
    for (const [name, data] of Object.entries(fit.hands[side])) {
      const points = data.points.map((p) => new THREE.Vector3().fromArray(p));
      const socket = root.getObjectByName(`${side}Hand_${name}Socket`) as THREE.Bone | undefined;
      if (socket) {
        socket.position.copy(points[0]).multiplyScalar(0.65);
        socket.quaternion.identity();
        changed.add(socket);
      }
      let parent = socket ?? hand;
      let previousOrientation = new THREE.Quaternion();
      for (let j = 0; j < 3; j++) {
        const bone = root.getObjectByName(`${side}Hand${name}_0${j + 1}`) as THREE.Bone;
        if (!bone) continue;
        parent.add(bone);
        const direction = points[j + 1].clone().sub(points[j]).normalize();
        // Thumb follows its lateral centerline with its own basis, never the
        // other fingers' generic +Y direction. +X flexes toward the palm (+Z).
        const x = direction
          .clone()
          .cross(new THREE.Vector3(0, 0, 1))
          .normalize();
        const z = x.clone().cross(direction).normalize();
        const orientation = new THREE.Quaternion().setFromRotationMatrix(
          new THREE.Matrix4().makeBasis(x, direction, z),
        );
        const parentPosition = j === 0 ? (socket?.position ?? new THREE.Vector3()) : points[j - 1];
        bone.position.copy(points[j]).sub(parentPosition).applyQuaternion(previousOrientation.clone().invert());
        bone.quaternion.copy(previousOrientation.clone().invert().multiply(orientation));
        changed.add(bone);
        previousOrientation = orientation;
        parent = bone;
      }
    }
  }
  root.updateWorldMatrix(true, true);
  skeleton.bones.forEach((bone, i) => {
    // Preserve the imported common bind basis. calculateInverses() alone would
    // discard Blair's existing Y-halfturn and move the neutral mesh.
    if (changed.has(bone)) skeleton.boneInverses[i] = bone.matrixWorld.clone().invert().multiply(oldProducts[i]);
  });
  // Clone geometry before touching cached GLTF attributes or another instance.
  mesh.geometry = mesh.geometry.clone();
  const indices = mesh.geometry.getAttribute('skinIndex'),
    weights = mesh.geometry.getAttribute('skinWeight');
  let affected = 0;
  for (const side of ['Left', 'Right'] as const) {
    const handSet = handIndices.get(side)!;
    const handIndex = skeleton.bones.findIndex((bone) => bone.name === `${side}Hand`);
    for (const [i, point] of positions.get(side)!) {
      const retained: { index: number; weight: number }[] = [];
      let pool = 0;
      for (let k = 0; k < 4; k++) {
        const index = indices.getComponent(i, k),
          weight = weights.getComponent(i, k);
        if (handSet.includes(index)) pool += weight;
        else if (weight > 0) retained.push({ index, weight });
      }
      let nearest: {
        name: string;
        distance: number;
        segment: number;
        t: number;
        length: number;
        data: typeof fit.hands.Left.Thumb;
      } | null = null;
      for (const [name, data] of Object.entries(fit.hands[side])) {
        const curve = data.points.map((p) => new THREE.Vector3().fromArray(p));
        for (let segment = 0; segment < 3; segment++) {
          const line = new THREE.Line3(curve[segment], curve[segment + 1]);
          const t = line.closestPointToPointParameter(point, false);
          const distance = line.closestPointToPoint(point, true, new THREE.Vector3()).distanceTo(point);
          if (!nearest || distance < nearest.distance)
            nearest = { name, data, distance, segment, t, length: line.distance() };
        }
      }
      const assigned = new Map<number, number>();
      const add = (index: number, value: number) => assigned.set(index, (assigned.get(index) ?? 0) + value);
      if (nearest && nearest.distance < nearest.data.radius * 1.4) {
        const { name, segment, t, length } = nearest;
        const blend = segment === 0 ? THREE.MathUtils.smoothstep(t * length, -0.8, 1.2) : 1;
        add(handIndex, pool * (1 - blend));
        let low = segment,
          high = segment,
          mix = 0;
        const jointBand = Math.min(0.3, 0.65 / Math.max(length, 0.01));
        if (segment > 0 && t < jointBand) {
          low = segment - 1;
          high = segment;
          mix = THREE.MathUtils.smoothstep(t, -jointBand, jointBand);
        } else if (segment < 2 && t > 1 - jointBand) {
          low = segment;
          high = segment + 1;
          mix = THREE.MathUtils.smoothstep(t, 1 - jointBand, 1 + jointBand);
        }
        const indexFor = (j: number) =>
          skeleton.bones.findIndex((bone) => bone.name === `${side}Hand${name}_0${j + 1}`);
        add(indexFor(low), pool * blend * (1 - mix));
        if (high !== low) add(indexFor(high), pool * blend * mix);
      } else add(handIndex, pool);
      const combined = [...retained, ...[...assigned].map(([index, weight]) => ({ index, weight }))]
        .filter((v) => v.weight > 1e-7)
        .sort((a, b) => b.weight - a.weight)
        .slice(0, 4);
      const total = combined.reduce((sum, v) => sum + v.weight, 0);
      for (let k = 0; k < 4; k++) {
        indices.setComponent(i, k, combined[k]?.index ?? 0);
        weights.setComponent(i, k, (combined[k]?.weight ?? 0) / total);
      }
      affected++;
    }
  }
  indices.needsUpdate = true;
  weights.needsUpdate = true;
  skeleton.update();
  root.userData.blairFingerRepair = fit.version;
  root.userData.blairFingerRepairVertices = affected;
  return true;
}
