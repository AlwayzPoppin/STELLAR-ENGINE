import React, { useMemo, useEffect } from 'react';
import { useLoader } from '@react-three/fiber';
import { useModelAnimationPlayback } from '../../hooks/useModelAnimationPlayback';
import { repairBlairFingerRig, applySavedRestPose, hasAuthoredBlairFingerRest, captureRigRestPose } from '../../utils/blairFingerRepair';
import { repairBlairBlendMaterial } from '../../utils/blairMaterialRepair';
import { useGLTF, useFBX } from '@react-three/drei';
import { OBJLoader } from 'three-stdlib';
import { useStore, SceneObject, BoneNode, loadedAnimationsRegistry } from '../../store/useStore';
import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { toast } from '../../store/useToastStore';
import { isOrphanedBlobUrl } from '../../utils/blobRegistry';

export class ModelErrorBoundary extends React.Component<
  { children: React.ReactNode; fallback?: React.ReactNode; assetName?: string },
  { hasError: boolean; errorMessage?: string }
> {
  constructor(props: { children: React.ReactNode; fallback?: React.ReactNode; assetName?: string }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(error: any) {
    return { hasError: true, errorMessage: error?.message || 'Failed to load 3D model asset' };
  }

  componentDidCatch(error: any, errorInfo: any) {
    console.warn('ModelErrorBoundary caught model loading error:', error, errorInfo);
    const assetTitle = this.props.assetName ? ` "${this.props.assetName}"` : '';
    toast.error(
      'Model Load Error',
      `Failed to load 3D model${assetTitle}. The asset file may be corrupted, missing texture references, or in an unsupported format.`
    );
  }

  render() {
    if (this.state.hasError) {
      return (
        this.props.fallback || (
          <mesh>
            <boxGeometry args={[1, 1, 1]} />
            <meshBasicMaterial color="#ef4444" wireframe />
          </mesh>
        )
      );
    }
    return this.props.children;
  }
}

export function extractSkeletonFromScene(scene: THREE.Object3D): BoneNode[] {
  if (!scene) return [];

  const boneMap = new Map<string, THREE.Object3D>();
  const skinnedMeshBones = new Set<THREE.Object3D>();

  scene.traverse((child: any) => {
    if (child.isSkinnedMesh && child.skeleton && Array.isArray(child.skeleton.bones)) {
      child.skeleton.bones.forEach((b: THREE.Object3D) => {
        if (b) skinnedMeshBones.add(b);
      });
    }
    if (child.isBone || child instanceof THREE.Bone || child.type === 'Bone') {
      boneMap.set(child.name || child.uuid, child);
    }
  });

  skinnedMeshBones.forEach((b) => {
    boneMap.set(b.name || b.uuid, b);
  });

  if (boneMap.size === 0) return [];

  const rootBones: THREE.Object3D[] = [];
  boneMap.forEach((bone) => {
    let parent = bone.parent;
    let isRoot = true;
    while (parent) {
      if (boneMap.has(parent.name || parent.uuid) || (parent as any).isBone) {
        isRoot = false;
        break;
      }
      parent = parent.parent;
    }
    if (isRoot) {
      rootBones.push(bone);
    }
  });

  const buildBoneNode = (bone: THREE.Object3D): BoneNode => {
    const childrenNodes: BoneNode[] = [];
    const processChildren = (parentObj: THREE.Object3D) => {
      if (!parentObj.children) return;
      parentObj.children.forEach((c) => {
        if (boneMap.has(c.name || c.uuid) || (c as any).isBone) {
          childrenNodes.push(buildBoneNode(c));
        } else {
          processChildren(c);
        }
      });
    };

    processChildren(bone);

    return {
      id: bone.name || bone.uuid,
      name: bone.name || 'Unnamed Bone',
      children: childrenNodes,
    };
  };

  return rootBones.map(buildBoneNode);
}

export function useAnimationRoot(id: string | undefined, root: THREE.Object3D | React.RefObject<any>) {
  const active = useStore(s => s.workspaceMode === 'animation' && !s.isPlaying && s.animationTargetId === id);
  useEffect(() => {
    const scene = 'current' in root ? root.current : root;
    if (!active || !scene || !id) return;
    useStore.setState({ activeClonedScene: scene, activeSkeleton: extractSkeletonFromScene(scene) });
    const state = useStore.getState();
    const clip = state.objects.find(o => o.id === id)?.activeAnimation;
    if (clip && clip !== 'None' && !state.tracks.length) state.loadClipToTimeline(id, clip);
    return () => {
      if (useStore.getState().activeClonedScene === scene) {
        useStore.setState({ activeClonedScene: null, activeSkeleton: [] });
      }
    };
  }, [active, root, id]);
}

function GltfModelInner({ url, isPlayer, objId }: { url: string; isPlayer?: boolean; objId?: string }) {
  const { scene, animations: selfAnimations } = useGLTF(url);
  const savedRestPose = useStore(state => state.objects.find(object => object.id === objId)?.customRestPose);
  const savedFingerRepairVersion = useStore(state => state.objects.find(object => object.id === objId)?.fingerRigRepairVersion);
  const clonedScene = useMemo(() => {
    const clone = (SkeletonUtils.clone(scene) as THREE.Group) || scene.clone();

    // Always enable shadows for meshes (except the sun)
    clone.traverse((child: any) => {
      if (objId) {
        child.userData = { ...child.userData, id: objId };
      }
      if (child.isMesh) {
        // Fast bounding sphere check in regular mode; exact per-triangle raycasting in weightPaint mode
        const standardMeshRaycast = THREE.Mesh.prototype.raycast;
        child.raycast = function (raycaster: THREE.Raycaster, intersects: any[]) {
          if (useStore.getState().activeTool === 'weightPaint') {
            standardMeshRaycast.call(this, raycaster, intersects);
            return;
          }
          if (!this.geometry) return;
          if (!this.geometry.boundingSphere) {
            this.geometry.computeBoundingSphere();
          }
          if (!this.geometry.boundingSphere) return;

          const sphere = this.geometry.boundingSphere.clone();
          sphere.applyMatrix4(this.matrixWorld);

          if (raycaster.ray.intersectsSphere(sphere)) {
            intersects.push({
              distance: raycaster.ray.origin.distanceTo(sphere.center),
              point: sphere.center.clone(),
              object: this,
            });
          }
        };

        if (url.includes('_shining_sun')) {
          child.material = new THREE.MeshStandardMaterial({
            color: '#ffaa00',
            emissive: '#ffaa00',
            emissiveIntensity: 10,
            roughness: 0,
            metalness: 0,
          });
          child.castShadow = false;
          child.receiveShadow = false;
        } else if (url.includes('shining_moon_')) {
          child.material = new THREE.MeshStandardMaterial({
            color: '#e0e0ff',
            emissive: '#e0e0ff',
            emissiveIntensity: 2,
            roughness: 0,
            metalness: 0,
          });
          child.castShadow = false;
          child.receiveShadow = false;
        } else {
          child.castShadow = true;
          child.receiveShadow = true;
        }
      }
    });

    if (url.includes('humanoid+robot') || url.includes('humanoid_robot')) {
      clone.rotation.y = 0;
    }

    const authored = useStore.getState().objects.find(object => object.id === objId);
    if (!(window as any).__STELLAR_DISABLE_FINGER_REPAIR__ &&
      (authored?.fingerRigRepairVersion === 1 || !hasAuthoredBlairFingerRest(authored?.customRestPose))) repairBlairFingerRig(clone);
    applySavedRestPose(clone, authored?.customRestPose, authored?.fingerRigRepairVersion);
    captureRigRestPose(clone);
    repairBlairBlendMaterial(clone);

    return clone;
  }, [scene, url, objId, savedRestPose, savedFingerRepairVersion]);

  useAnimationRoot(objId, clonedScene);

  const targetObj = useStore((s) => s.objects.find((o) => o.id === objId));

  // Sync and restore vertexWeights onto GLTF geometry when weights update or on mount
  useEffect(() => {
    if (!clonedScene || !targetObj?.vertexWeights) return;
    clonedScene.traverse((child: any) => {
      if (child.isMesh && child.geometry) {
        const key = child.name || 'default';
        const storedWeights =
          targetObj.vertexWeights?.[key] ||
          targetObj.vertexWeights?.['default'] ||
          targetObj.vertexWeights?.[child.uuid] ||
          (targetObj.vertexWeights ? Object.values(targetObj.vertexWeights)[0] : null);

        const count = child.geometry.attributes.position?.count || 0;
        if (storedWeights && storedWeights.length === count * 4) {
          const colors = new Float32Array(storedWeights);
          child.geometry.setAttribute('color', new THREE.BufferAttribute(colors, 4));
          (child.geometry.attributes.color as THREE.BufferAttribute).needsUpdate = true;
          if (child.material) {
            if (Array.isArray(child.material)) {
              child.material.forEach((m: any) => {
                if (m) {
                  m.vertexColors = true;
                  m.needsUpdate = true;
                }
              });
            } else {
              child.material.vertexColors = true;
              child.material.needsUpdate = true;
            }
          }
        }
      }
    });
  }, [clonedScene, targetObj?.vertexWeights]);



  const resolvedClips = useMemo(() => {
    if (selfAnimations?.length) return selfAnimations;
    return (objId && loadedAnimationsRegistry[objId]) || [];
  }, [selfAnimations, objId]);
  useModelAnimationPlayback(clonedScene, resolvedClips, objId, isPlayer);
  return <primitive object={clonedScene} />;
}

export function GltfModel({ url, isPlayer, objId }: { url: string; isPlayer?: boolean; objId?: string }) {
  if (!url || isOrphanedBlobUrl(url)) {
    return (
      <mesh>
        <boxGeometry args={[1, 1, 1]} />
        <meshBasicMaterial color="#eab308" wireframe />
      </mesh>
    );
  }
  return <GltfModelInner url={url} isPlayer={isPlayer} objId={objId} />;
}

function FbxModelInner({ url, isPlayer, objId }: { url: string; isPlayer?: boolean; objId?: string }) {
  const fbx = useFBX(url);
  const savedRestPose = useStore(state => state.objects.find(object => object.id === objId)?.customRestPose);
  const clonedScene = useMemo(() => {
    const clone = (SkeletonUtils.clone(fbx) as THREE.Group) || fbx.clone();
    clone.traverse((child: any) => {
      if (objId) {
        child.userData = { ...child.userData, id: objId };
      }
      if (child.isMesh) {
        child.receiveShadow = true;
      }
    });
    applySavedRestPose(clone, useStore.getState().objects.find(object => object.id === objId)?.customRestPose);
    captureRigRestPose(clone);
    return clone;
  }, [fbx, objId, savedRestPose]);

  useAnimationRoot(objId, clonedScene);

  const targetObj = useStore((s) => s.objects.find((o) => o.id === objId));

  // Sync and restore vertexWeights onto FBX geometry when weights update or on mount
  useEffect(() => {
    if (!clonedScene || !targetObj?.vertexWeights) return;
    clonedScene.traverse((child: any) => {
      if (child.isMesh && child.geometry) {
        const key = child.name || 'default';
        const storedWeights =
          targetObj.vertexWeights?.[key] ||
          targetObj.vertexWeights?.['default'] ||
          targetObj.vertexWeights?.[child.uuid] ||
          (targetObj.vertexWeights ? Object.values(targetObj.vertexWeights)[0] : null);

        const count = child.geometry.attributes.position?.count || 0;
        if (storedWeights && storedWeights.length === count * 4) {
          const colors = new Float32Array(storedWeights);
          child.geometry.setAttribute('color', new THREE.BufferAttribute(colors, 4));
          (child.geometry.attributes.color as THREE.BufferAttribute).needsUpdate = true;
          if (child.material) {
            if (Array.isArray(child.material)) {
              child.material.forEach((m: any) => {
                if (m) {
                  m.vertexColors = true;
                  m.needsUpdate = true;
                }
              });
            } else {
              child.material.vertexColors = true;
              child.material.needsUpdate = true;
            }
          }
        }
      }
    });
  }, [clonedScene, targetObj?.vertexWeights]);



  useModelAnimationPlayback(clonedScene, fbx.animations, objId, isPlayer);

  return <primitive object={clonedScene} />;
}

export function FbxModel({ url, isPlayer, objId }: { url: string; isPlayer?: boolean; objId?: string }) {
  if (!url || isOrphanedBlobUrl(url)) {
    return (
      <mesh>
        <boxGeometry args={[1, 1, 1]} />
        <meshBasicMaterial color="#eab308" wireframe />
      </mesh>
    );
  }
  return <FbxModelInner url={url} isPlayer={isPlayer} objId={objId} />;
}

function ObjModelInner({ url, objId }: { url: string; objId?: string }) {
  const obj = useLoader(OBJLoader, url);
  const clonedScene = useMemo(() => {
    const clone = obj.clone();
    clone.traverse((child: any) => {
      if (objId) {
        child.userData = { ...child.userData, id: objId };
      }
      if (child.isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;

        if (child.geometry && !child.geometry.attributes.normal) {
          child.geometry.computeVertexNormals();
        }

        // Fast bounding sphere raycasting check in regular mode; exact per-triangle raycasting in weightPaint mode
        const standardMeshRaycast = THREE.Mesh.prototype.raycast;
        child.raycast = function (raycaster: THREE.Raycaster, intersects: any[]) {
          if (useStore.getState().activeTool === 'weightPaint') {
            standardMeshRaycast.call(this, raycaster, intersects);
            return;
          }
          if (!this.geometry) return;
          if (!this.geometry.boundingSphere) {
            this.geometry.computeBoundingSphere();
          }
          if (!this.geometry.boundingSphere) return;

          const sphere = this.geometry.boundingSphere.clone();
          sphere.applyMatrix4(this.matrixWorld);

          if (raycaster.ray.intersectsSphere(sphere)) {
            intersects.push({
              distance: raycaster.ray.origin.distanceTo(sphere.center),
              point: sphere.center.clone(),
              object: this,
            });
          }
        };

        // Ensure default fallback standard material if none assigned
        if (!child.material || (Array.isArray(child.material) && child.material.length === 0)) {
          child.material = new THREE.MeshStandardMaterial({
            color: '#d4d4d8',
            roughness: 0.5,
            metalness: 0.1,
          });
        }
      }
    });
    return clone;
  }, [obj, objId]);
  useAnimationRoot(objId, clonedScene);

  const targetObj = useStore((s) => s.objects.find((o) => o.id === objId));

  // Sync and restore vertexWeights onto OBJ geometry when weights update or on mount
  useEffect(() => {
    if (!clonedScene || !targetObj?.vertexWeights) return;
    clonedScene.traverse((child: any) => {
      if (child.isMesh && child.geometry) {
        const key = child.name || 'default';
        const storedWeights =
          targetObj.vertexWeights?.[key] ||
          targetObj.vertexWeights?.['default'] ||
          targetObj.vertexWeights?.[child.uuid] ||
          (targetObj.vertexWeights ? Object.values(targetObj.vertexWeights)[0] : null);

        const count = child.geometry.attributes.position?.count || 0;
        if (storedWeights && storedWeights.length === count * 4) {
          const colors = new Float32Array(storedWeights);
          child.geometry.setAttribute('color', new THREE.BufferAttribute(colors, 4));
          (child.geometry.attributes.color as THREE.BufferAttribute).needsUpdate = true;
          if (child.material) {
            if (Array.isArray(child.material)) {
              child.material.forEach((m: any) => {
                if (m) {
                  m.vertexColors = true;
                  m.needsUpdate = true;
                }
              });
            } else {
              child.material.vertexColors = true;
              child.material.needsUpdate = true;
            }
          }
        }
      }
    });
  }, [clonedScene, targetObj?.vertexWeights]);

  return <primitive object={clonedScene} />;
}

export function ObjModel({ url, objId }: { url: string; objId?: string }) {
  if (!url || isOrphanedBlobUrl(url)) {
    return (
      <mesh>
        <boxGeometry args={[1, 1, 1]} />
        <meshBasicMaterial color="#eab308" wireframe />
      </mesh>
    );
  }
  return <ObjModelInner url={url} objId={objId} />;
}

export function isObjFormat(obj: SceneObject): boolean {
  if ((obj.type as string) === 'obj') return true;
  const name = (obj.name || '').toLowerCase();
  const url = (obj.url || '').toLowerCase();
  return name.endsWith('.obj') || url.includes('.obj') || url.startsWith('data:model/obj');
}

export function isFbxFormat(obj: SceneObject): boolean {
  if ((obj.type as string) === 'fbx') return true;
  const name = (obj.name || '').toLowerCase();
  const url = (obj.url || '').toLowerCase();
  return name.endsWith('.fbx') || url.includes('.fbx') || url.startsWith('data:model/fbx');
}
