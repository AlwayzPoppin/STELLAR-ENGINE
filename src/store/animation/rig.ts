import * as THREE from 'three';
import { toast } from '../useToastStore';
import { restoreRigRestPose, captureRigRestPose } from '../../utils/blairFingerRepair';
import type { BoneNode, EngineState } from '../types';
import { bakeTracksToRegistry, saveTracksToObjects } from './registry';
import { isKnuckleBoneName } from './pose';
import { syncSceneObjects } from '../scene/sync';
import type { SliceContext } from '../context';

// Module-level cache for SkinnedMesh bind state during unbind/rebind workflow.
// Keyed by mesh UUID; entries are created on unbind and consumed on rebind.
const _skinnedMeshBindCache = new Map<string, {
  bindMatrix: THREE.Matrix4;
  bindMatrixInverse: THREE.Matrix4;
  bindMode: string;
  boneInverses: THREE.Matrix4[];
  bindProducts: THREE.Matrix4[];
}>();

type RigSlice = Pick<EngineState,
  | 'weightBrushRadius' | 'setWeightBrushRadius' | 'weightBrushStrength' | 'setWeightBrushStrength'
  | 'weightBrushValue' | 'setWeightBrushValue' | 'activeWeightChannel' | 'setActiveWeightChannel'
  | 'isSkeletonUnbound' | 'setIsSkeletonUnbound' | 'unbindSkeleton' | 'rebindSkeleton'
  | 'resetRestPose' | 'addRootBoneToRig' | 'generateBasicRig' | 'addBoneToRig'
  | 'deleteBoneFromRig' | 'renameBone'
>;

export function createRigSlice({ set, get }: SliceContext): RigSlice {
  return {
    weightBrushRadius: 0.5,
    setWeightBrushRadius: (r: number) => set({ weightBrushRadius: r }),
    weightBrushStrength: 0.2,
    setWeightBrushStrength: (s: number) => set({ weightBrushStrength: s }),
    weightBrushValue: 1.0,
    setWeightBrushValue: (v: number) => set({ weightBrushValue: v }),
    activeWeightChannel: 'r' as const,
    setActiveWeightChannel: (channel: 'r' | 'g' | 'b' | 'a') => set({ activeWeightChannel: channel }),
    isSkeletonUnbound: false,
    setIsSkeletonUnbound: (val) => set({ isSkeletonUnbound: val }),
    unbindSkeleton: () => {
      const scene = get().activeClonedScene;
      if (!scene) return;
      get().setIsPlayingAnimation(false);
      get().stopHierarchyAnimationPreview();
      restoreRigRestPose(scene);

      // Cache the original bind state for safety / potential future restore.
      scene.traverse((child: any) => {
        if (child instanceof THREE.SkinnedMesh && child.skeleton) {
          _skinnedMeshBindCache.set(child.uuid, {
            bindMatrix: child.bindMatrix.clone(),
            bindMatrixInverse: child.bindMatrixInverse.clone(),
            bindMode: child.bindMode,
            boneInverses: child.skeleton.boneInverses.map((m: THREE.Matrix4) => m.clone()),
            bindProducts: child.skeleton.bones.map((bone: THREE.Bone, i: number) => bone.matrixWorld.clone().multiply(child.skeleton.boneInverses[i])),
          });
        }
      });

      // Stop animation playback and set the unbound flag.
      // The useFrame guard in Viewport.tsx will prevent any animation tracks
      // or mixer updates from overwriting bone transforms while the user
      // manually repositions bones. Skinning stays fully active so the mesh
      // deforms in real-time as bones are moved — this gives the user direct
      // visual feedback on bone alignment.
      //
      // NOTE: We intentionally do NOT call skeleton.pose() here. Meshy AI
      // (and similar auto-riggers) export skeletons with non-bone parent
      // transforms (Groups with rotation). Three.js's skeleton.pose() does
      // not account for non-bone parents when decomposing root bone
      // matrices, causing a coordinate space collapse.
      set({ isSkeletonUnbound: true, isPlaying: false, isPaused: false });
    },
    rebindSkeleton: () => {
      const scene = get().activeClonedScene;
      const objId = get().animationTargetId;
      if (!scene || !objId) return;

      const customRestPose: Record<string, { position: [number, number, number]; rotation: [number, number, number]; scale: [number, number, number] }> = {};
      scene.updateWorldMatrix(true, true);

      // Snapshot every bone's current local transform. These are the
      // positions the user has adjusted (or left untouched).
      scene.traverse((child: any) => {
        if (child instanceof THREE.SkinnedMesh && child.skeleton) {
          const cached = _skinnedMeshBindCache.get(child.uuid);
          if (cached) {
            child.skeleton.boneInverses = child.skeleton.bones.map((bone: THREE.Bone, i: number) => bone.matrixWorld.clone().invert().multiply(cached.bindProducts[i]));
            child.skeleton.update();
          }
          // Clean up the cached bind state.
          _skinnedMeshBindCache.delete(child.uuid);
        }
        if (child.isBone || child instanceof THREE.Bone) {
          customRestPose[child.name] = {
            position: [child.position.x, child.position.y, child.position.z],
            rotation: [child.rotation.x, child.rotation.y, child.rotation.z],
            scale: [child.scale.x, child.scale.y, child.scale.z],
          };
        }
      });

      // Persist the custom rest pose on the scene object. On the next
      // model load/clone (triggered by sceneVersion bump), the Viewport.tsx
      // cloning logic applies these transforms before the initial bind,
      // establishing the corrected rest pose from scratch.
      get().updateObject(objId, { customRestPose, fingerRigRepairVersion: scene.userData.blairFingerRepair });
      captureRigRestPose(scene);

      set({ isSkeletonUnbound: false, sceneVersion: get().sceneVersion + 1 });
    },
    resetRestPose: () => {
      const objId = get().animationTargetId;
      if (!objId) return;

      const obj = get().objects.find((o) => o.id === objId);
      const clipName = obj?.activeAnimation || null;

      get().updateObject(objId, {
        customRestPose: undefined,
        activeAnimation: 'None',
      });

      // Also clear active animation tracks since they are relative/bound to the custom rest pose
      bakeTracksToRegistry(objId, clipName, []);

      set({
        isSkeletonUnbound: false,
        tracks: [],
        animationVersion: get().animationVersion + 1,
        sceneVersion: get().sceneVersion + 1
      });
    },
    addRootBoneToRig: (targetObjId, boneName = 'Root') => {
      let scene = get().activeClonedScene;
      const obj = get().objects.find((o) => o.id === targetObjId);
      if (!obj) {
        toast.error('Rigging Error', 'Target object not found');
        return;
      }

      if (!scene) {
        scene = new THREE.Group();
        scene.name = 'rigged_group';
        set({ activeClonedScene: scene });
      }

      const rootBone = new THREE.Bone();
      rootBone.name = boneName.trim() || 'Root';
      rootBone.position.set(0, 0, 0);
      scene.add(rootBone);

      const newTracks = [...get().tracks];
      ['position', 'rotation', 'scale'].forEach((prop) => {
        if (!newTracks.some((t) => t.boneName === rootBone.name && t.property === prop)) {
          newTracks.push({
            boneName: rootBone.name,
            property: prop as 'position' | 'rotation' | 'scale',
            keyframes: {},
          });
        }
      });

      const buildHierarchy = (object: THREE.Object3D): BoneNode[] => {
        const rootBones: THREE.Bone[] = [];
        const getDescendantBones = (o: THREE.Object3D): THREE.Bone[] => {
          const descendants: THREE.Bone[] = [];
          o.children.forEach((c: any) => {
            if (c.isBone || c instanceof THREE.Bone) {
              descendants.push(c);
            } else {
              descendants.push(...getDescendantBones(c));
            }
          });
          return descendants;
        };

        object.traverse((child: any) => {
          if (child.isBone || child instanceof THREE.Bone) {
            let isRoot = true;
            let parent = child.parent;
            while (parent) {
              if (parent.isBone || parent instanceof THREE.Bone) {
                isRoot = false;
                break;
              }
              parent = parent.parent;
            }
            if (isRoot && !rootBones.includes(child)) rootBones.push(child);
          }
        });

        const buildNode = (bone: THREE.Bone): BoneNode => ({
          id: bone.name || bone.uuid,
          name: bone.name || 'Unnamed Bone',
          children: getDescendantBones(bone).map(buildNode),
        });

        return rootBones.map(buildNode);
      };

      const updatedHierarchy = buildHierarchy(scene);
      set((state) => ({
        activeSkeleton: updatedHierarchy,
        tracks: newTracks,
        selectedBoneId: rootBone.name,
        animationTargetId: targetObjId,
        animationVersion: state.animationVersion + 1,
        sceneVersion: state.sceneVersion + 1,
      }));

      toast.success('Bone Created', `Added root bone "${rootBone.name}" to ${obj.name}`);
    },

    generateBasicRig: (targetObjId) => {
      let scene = get().activeClonedScene;
      const obj = get().objects.find((o) => o.id === targetObjId);
      if (!obj) {
        toast.error('Rigging Error', 'Target object not found');
        return;
      }

      if (!scene) {
        scene = new THREE.Group();
        scene.name = 'rigged_group';
        set({ activeClonedScene: scene });
      }

      const rootBone = new THREE.Bone();
      rootBone.name = 'Root';
      rootBone.position.set(0, 0, 0);

      const spineBone = new THREE.Bone();
      spineBone.name = 'Spine';
      spineBone.position.set(0, 0.4, 0);
      rootBone.add(spineBone);

      const chestBone = new THREE.Bone();
      chestBone.name = 'Chest';
      chestBone.position.set(0, 0.4, 0);
      spineBone.add(chestBone);

      const headBone = new THREE.Bone();
      headBone.name = 'Head';
      headBone.position.set(0, 0.4, 0);
      chestBone.add(headBone);

      const leftArm = new THREE.Bone();
      leftArm.name = 'Arm_L';
      leftArm.position.set(-0.3, 0.2, 0);
      chestBone.add(leftArm);

      const rightArm = new THREE.Bone();
      rightArm.name = 'Arm_R';
      rightArm.position.set(0.3, 0.2, 0);
      chestBone.add(rightArm);

      const leftLeg = new THREE.Bone();
      leftLeg.name = 'Leg_L';
      leftLeg.position.set(-0.2, -0.3, 0);
      rootBone.add(leftLeg);

      const rightLeg = new THREE.Bone();
      rightLeg.name = 'Leg_R';
      rightLeg.position.set(0.2, -0.3, 0);
      rootBone.add(rightLeg);

      scene.add(rootBone);

      const allBones = [rootBone, spineBone, chestBone, headBone, leftArm, rightArm, leftLeg, rightLeg];
      const newTracks = [...get().tracks];

      allBones.forEach((bone) => {
        ['position', 'rotation', 'scale'].forEach((prop) => {
          if (!newTracks.some((t) => t.boneName === bone.name && t.property === prop)) {
            newTracks.push({
              boneName: bone.name,
              property: prop as 'position' | 'rotation' | 'scale',
              keyframes: {},
            });
          }
        });
      });

      const buildHierarchy = (object: THREE.Object3D): BoneNode[] => {
        const rootBones: THREE.Bone[] = [];
        const getDescendantBones = (o: THREE.Object3D): THREE.Bone[] => {
          const descendants: THREE.Bone[] = [];
          o.children.forEach((c: any) => {
            if (c.isBone || c instanceof THREE.Bone) {
              descendants.push(c);
            } else {
              descendants.push(...getDescendantBones(c));
            }
          });
          return descendants;
        };

        object.traverse((child: any) => {
          if (child.isBone || child instanceof THREE.Bone) {
            let isRoot = true;
            let parent = child.parent;
            while (parent) {
              if (parent.isBone || parent instanceof THREE.Bone) {
                isRoot = false;
                break;
              }
              parent = parent.parent;
            }
            if (isRoot && !rootBones.includes(child)) rootBones.push(child);
          }
        });

        const buildNode = (bone: THREE.Bone): BoneNode => ({
          id: bone.name || bone.uuid,
          name: bone.name || 'Unnamed Bone',
          children: getDescendantBones(bone).map(buildNode),
        });

        return rootBones.map(buildNode);
      };

      const updatedHierarchy = buildHierarchy(scene);
      set((state) => ({
        activeSkeleton: updatedHierarchy,
        tracks: newTracks,
        selectedBoneId: 'Root',
        animationTargetId: targetObjId,
        animationVersion: state.animationVersion + 1,
        sceneVersion: state.sceneVersion + 1,
      }));

      toast.success('Rig Generated', `Generated basic skeleton for ${obj.name}`);
    },

    addBoneToRig: (parentBoneName, newBoneName) => {
      const scene = get().activeClonedScene;
      if (!scene) return;

      // Find the parent bone in the scene graph
      let parentBone: any = null;
      scene.traverse((child: any) => {
        if ((child.isBone || child instanceof THREE.Bone) && child.name === parentBoneName) {
          parentBone = child;
        }
      });

      if (!parentBone) {
        console.warn(`[addBoneToRig] Parent bone "${parentBoneName}" not found`);
        return;
      }

      const currentTracks = get().tracks;
      const newTracks = [...currentTracks];

      const objId = get().animationTargetId;
      const currentDefaultRestPoses = get().defaultRestPoses;
      const updatedDefaultRestPoses = { ...currentDefaultRestPoses };
      if (objId && !updatedDefaultRestPoses[objId]) {
        updatedDefaultRestPoses[objId] = {};
      } else if (objId) {
        updatedDefaultRestPoses[objId] = { ...currentDefaultRestPoses[objId] };
      }

      // Helper to cleanly create and bind a bone
      const createAndBindBone = (parent: THREE.Bone, name: string, pos: [number, number, number]) => {
        let exists = false;
        scene.traverse((child: any) => {
          if ((child.isBone || child instanceof THREE.Bone) && child.name === name) {
            exists = true;
          }
        });
        if (exists) {
          console.warn(`[addBoneToRig] Bone "${name}" already exists`);
          return null;
        }

        const boneObj = new THREE.Bone();
        boneObj.name = name;
        boneObj.position.fromArray(pos);
        parent.add(boneObj);

        // Update any SkinnedMesh skeletons to include the new bone
        scene.traverse((child: any) => {
          if (child.isSkinnedMesh && child.skeleton) {
            const skeleton = child.skeleton;
            if (skeleton.bones.includes(parent) && !skeleton.bones.includes(boneObj)) {
              const newBones = [...skeleton.bones, boneObj];
              const parentIdx = skeleton.bones.indexOf(parent);
              const parentInverse = skeleton.boneInverses[parentIdx];
              boneObj.updateMatrix();
              const newInverse = new THREE.Matrix4()
                .copy(boneObj.matrix)
                .invert()
                .multiply(parentInverse);
              const newInverses = [...skeleton.boneInverses, newInverse];
              const newSkeleton = new THREE.Skeleton(newBones, newInverses);
              child.bind(newSkeleton, child.bindMatrix);
            }
          }
        });

        // Add empty tracks
        ['position', 'rotation', 'scale'].forEach((prop) => {
          const hasTrack = newTracks.some(t => t.boneName === name && t.property === prop);
          if (!hasTrack) {
            newTracks.push({
              boneName: name,
              property: prop as 'position' | 'rotation' | 'scale',
              keyframes: {},
            });
          }
        });

        // Register default rest pose
        if (objId && updatedDefaultRestPoses[objId]) {
          updatedDefaultRestPoses[objId][name] = {
            position: [boneObj.position.x, boneObj.position.y, boneObj.position.z] as [number, number, number],
            rotation: [boneObj.quaternion.x, boneObj.quaternion.y, boneObj.quaternion.z, boneObj.quaternion.w] as [number, number, number, number],
            scale: [boneObj.scale.x, boneObj.scale.y, boneObj.scale.z] as [number, number, number],
          };
        }

        return boneObj;
      };

      // Create main bone
      const newBone = createAndBindBone(parentBone, newBoneName, [0, 0.1, 0]);
      if (!newBone) return;

      // If it is a knuckle bone, automatically add 4 socket child bones
      if (isKnuckleBoneName(newBoneName)) {
        createAndBindBone(newBone, `${newBoneName}_IndexSocket`, [-0.03, 0, 0]);
        createAndBindBone(newBone, `${newBoneName}_MiddleSocket`, [-0.01, 0, 0]);
        createAndBindBone(newBone, `${newBoneName}_RingSocket`, [0.01, 0, 0]);
        createAndBindBone(newBone, `${newBoneName}_PinkySocket`, [0.03, 0, 0]);
      }

      // Rebuild the hierarchy and update the store
      const buildHierarchy = (object: THREE.Object3D) => {
        const rootBones: THREE.Bone[] = [];
        const getDescendantBones = (obj: THREE.Object3D): THREE.Bone[] => {
          const descendants: THREE.Bone[] = [];
          obj.children.forEach((c: any) => {
            if (c.isBone || c instanceof THREE.Bone) {
              descendants.push(c);
            } else {
              descendants.push(...getDescendantBones(c));
            }
          });
          return descendants;
        };

        object.traverse((child: any) => {
          if (child.isBone || child instanceof THREE.Bone) {
            let isRoot = true;
            let parent = child.parent;
            while (parent) {
              if (parent.isBone || parent instanceof THREE.Bone) {
                isRoot = false;
                break;
              }
              parent = parent.parent;
            }
            if (isRoot) rootBones.push(child);
          }
        });

        const buildNode = (bone: THREE.Bone): BoneNode => ({
          id: bone.name || bone.uuid,
          name: bone.name || 'Unnamed Bone',
          children: getDescendantBones(bone).map(buildNode),
        });

        return rootBones.map(buildNode);
      };

      const obj = objId ? get().objects.find((o) => o.id === objId) : null;
      const clipName = obj?.activeAnimation || null;
      bakeTracksToRegistry(objId, clipName, newTracks);

      const newObjects = saveTracksToObjects(get(), newTracks);

      set((state) => ({
        activeSkeleton: buildHierarchy(scene),
        sceneVersion: state.sceneVersion + 1,
        tracks: newTracks,
        animationVersion: state.animationVersion + 1,
        defaultRestPoses: updatedDefaultRestPoses,
        ...syncSceneObjects(state, newObjects),
      }));
    },

    deleteBoneFromRig: (boneName) => {
      const scene = get().activeClonedScene;
      if (!scene) return;

      let targetBone: any = null;
      scene.traverse((child: any) => {
        if ((child.isBone || child instanceof THREE.Bone) && child.name === boneName) {
          targetBone = child;
        }
      });

      if (!targetBone || !targetBone.parent) {
        console.warn(`[deleteBoneFromRig] Bone "${boneName}" not found or has no parent`);
        return;
      }

      // Reparent any children to the deleted bone's parent
      const parent = targetBone.parent;
      const children = [...targetBone.children];
      children.forEach((child: any) => {
        targetBone.remove(child);
        parent.add(child);
      });

      parent.remove(targetBone);

      // Rebuild skeletons
      scene.traverse((child: any) => {
        if (child.isSkinnedMesh && child.skeleton) {
          const skeleton = child.skeleton;
          const boneIdx = skeleton.bones.indexOf(targetBone);
          if (boneIdx !== -1) {
            const newBones = skeleton.bones.filter((_: any, i: number) => i !== boneIdx);
            const newInverses = skeleton.boneInverses.filter((_: any, i: number) => i !== boneIdx);

            // Clone geometry to avoid modifying shared cache/original geometry
            child.geometry = child.geometry.clone();

            // Update skinIndex references
            const geo = child.geometry;
            const skinIndexAttr = geo?.attributes?.skinIndex;
            if (skinIndexAttr) {
              for (let i = 0; i < skinIndexAttr.count; i++) {
                const update = (getter: string, setter: string) => {
                  const val = (skinIndexAttr as any)[getter](i);
                  if (val === boneIdx) {
                    // Remap to parent bone index
                    const parentIdx = skeleton.bones.indexOf(parent);
                    (skinIndexAttr as any)[setter](i, parentIdx >= 0 ? parentIdx : 0);
                  } else if (val > boneIdx) {
                    (skinIndexAttr as any)[setter](i, val - 1);
                  }
                };
                update('getX', 'setX');
                update('getY', 'setY');
                update('getZ', 'setZ');
                update('getW', 'setW');
              }
              skinIndexAttr.needsUpdate = true;
            }

            const newSkeleton = new THREE.Skeleton(newBones, newInverses);
            child.bind(newSkeleton, child.bindMatrix);
          }
        }
      });

      // Rebuild hierarchy
      const buildHierarchy = (object: THREE.Object3D) => {
        const rootBones: THREE.Bone[] = [];
        const getDescendantBones = (obj: THREE.Object3D): THREE.Bone[] => {
          const descendants: THREE.Bone[] = [];
          obj.children.forEach((c: any) => {
            if (c.isBone || c instanceof THREE.Bone) {
              descendants.push(c);
            } else {
              descendants.push(...getDescendantBones(c));
            }
          });
          return descendants;
        };

        object.traverse((child: any) => {
          if (child.isBone || child instanceof THREE.Bone) {
            let isRoot = true;
            let p = child.parent;
            while (p) {
              if (p.isBone || p instanceof THREE.Bone) {
                isRoot = false;
                break;
              }
              p = p.parent;
            }
            if (isRoot) rootBones.push(child);
          }
        });

        const buildNode = (bone: THREE.Bone): BoneNode => ({
          id: bone.name || bone.uuid,
          name: bone.name || 'Unnamed Bone',
          children: getDescendantBones(bone).map(buildNode),
        });

        return rootBones.map(buildNode);
      };

      // Filter out deleted bone's tracks
      const currentTracks = get().tracks;
      const newTracks = currentTracks.filter(t => t.boneName !== boneName);

      const objId = get().animationTargetId;
      const obj = objId ? get().objects.find((o) => o.id === objId) : null;
      const clipName = obj?.activeAnimation || null;
      bakeTracksToRegistry(objId, clipName, newTracks);

      const newObjects = saveTracksToObjects(get(), newTracks);

      // Remove deleted bone from defaultRestPoses
      const currentDefaultRestPoses = get().defaultRestPoses;
      let updatedDefaultRestPoses = currentDefaultRestPoses;
      if (objId && currentDefaultRestPoses[objId] && currentDefaultRestPoses[objId][boneName]) {
        const poseObj = { ...currentDefaultRestPoses[objId] };
        delete poseObj[boneName];
        updatedDefaultRestPoses = {
          ...currentDefaultRestPoses,
          [objId]: poseObj,
        };
      }

      set((state) => ({
        activeSkeleton: buildHierarchy(scene),
        selectedBoneId: null,
        sceneVersion: state.sceneVersion + 1,
        tracks: newTracks,
        animationVersion: state.animationVersion + 1,
        defaultRestPoses: updatedDefaultRestPoses,
        ...syncSceneObjects(state, newObjects),
      }));
    },

    renameBone: (oldName, newName) => {
      const scene = get().activeClonedScene;
      if (!scene) return;

      let targetBone: any = null;
      scene.traverse((child: any) => {
        if ((child.isBone || child instanceof THREE.Bone) && child.name === oldName) {
          targetBone = child;
        }
      });

      if (!targetBone) return;
      targetBone.name = newName;

      // Rebuild hierarchy
      const buildHierarchy = (object: THREE.Object3D) => {
        const rootBones: THREE.Bone[] = [];
        const getDescendantBones = (obj: THREE.Object3D): THREE.Bone[] => {
          const descendants: THREE.Bone[] = [];
          obj.children.forEach((c: any) => {
            if (c.isBone || c instanceof THREE.Bone) {
              descendants.push(c);
            } else {
              descendants.push(...getDescendantBones(c));
            }
          });
          return descendants;
        };

        object.traverse((child: any) => {
          if (child.isBone || child instanceof THREE.Bone) {
            let isRoot = true;
            let p = child.parent;
            while (p) {
              if (p.isBone || p instanceof THREE.Bone) {
                isRoot = false;
                break;
              }
              p = p.parent;
            }
            if (isRoot) rootBones.push(child);
          }
        });

        const buildNode = (bone: THREE.Bone): BoneNode => ({
          id: bone.name || bone.uuid,
          name: bone.name || 'Unnamed Bone',
          children: getDescendantBones(bone).map(buildNode),
        });

        return rootBones.map(buildNode);
      };

      // Map old bone name to new bone name in tracks
      const currentTracks = get().tracks;
      let newTracks = currentTracks.map(t => {
        if (t.boneName === oldName) {
          return {
            ...t,
            boneName: newName,
          };
        }
        return t;
      });

      const objId = get().animationTargetId;
      const currentDefaultRestPoses = get().defaultRestPoses;
      let updatedDefaultRestPoses = { ...currentDefaultRestPoses };
      if (objId && !updatedDefaultRestPoses[objId]) {
        updatedDefaultRestPoses[objId] = {};
      } else if (objId) {
        updatedDefaultRestPoses[objId] = { ...currentDefaultRestPoses[objId] };
      }

      // Rename bone in defaultRestPoses
      if (objId && updatedDefaultRestPoses[objId] && updatedDefaultRestPoses[objId][oldName]) {
        updatedDefaultRestPoses[objId][newName] = updatedDefaultRestPoses[objId][oldName];
        delete updatedDefaultRestPoses[objId][oldName];
      }

      // If it is renamed to a knuckle bone, automatically add 4 socket child bones
      if (isKnuckleBoneName(newName)) {
        const createAndBindBone = (parent: THREE.Bone, name: string, pos: [number, number, number]) => {
          let exists = false;
          scene.traverse((child: any) => {
            if ((child.isBone || child instanceof THREE.Bone) && child.name === name) {
              exists = true;
            }
          });
          if (exists) return null;

          const boneObj = new THREE.Bone();
          boneObj.name = name;
          boneObj.position.fromArray(pos);
          parent.add(boneObj);

          scene.traverse((child: any) => {
            if (child.isSkinnedMesh && child.skeleton) {
              const skeleton = child.skeleton;
              if (skeleton.bones.includes(parent) && !skeleton.bones.includes(boneObj)) {
                const newBones = [...skeleton.bones, boneObj];
                const parentIdx = skeleton.bones.indexOf(parent);
                const parentInverse = skeleton.boneInverses[parentIdx];
                boneObj.updateMatrix();
                const newInverse = new THREE.Matrix4()
                  .copy(boneObj.matrix)
                  .invert()
                  .multiply(parentInverse);
                const newInverses = [...skeleton.boneInverses, newInverse];
                const newSkeleton = new THREE.Skeleton(newBones, newInverses);
                child.bind(newSkeleton, child.bindMatrix);
              }
            }
          });

          ['position', 'rotation', 'scale'].forEach((prop) => {
            const hasTrack = newTracks.some(t => t.boneName === name && t.property === prop);
            if (!hasTrack) {
              newTracks.push({
                boneName: name,
                property: prop as 'position' | 'rotation' | 'scale',
                keyframes: {},
              });
            }
          });

          if (objId && updatedDefaultRestPoses[objId]) {
            updatedDefaultRestPoses[objId][name] = {
              position: [boneObj.position.x, boneObj.position.y, boneObj.position.z],
              rotation: [boneObj.quaternion.x, boneObj.quaternion.y, boneObj.quaternion.z, boneObj.quaternion.w],
              scale: [boneObj.scale.x, boneObj.scale.y, boneObj.scale.z],
            };
          }

          return boneObj;
        };

        createAndBindBone(targetBone, `${newName}_IndexSocket`, [-0.03, 0, 0]);
        createAndBindBone(targetBone, `${newName}_MiddleSocket`, [-0.01, 0, 0]);
        createAndBindBone(targetBone, `${newName}_RingSocket`, [0.01, 0, 0]);
        createAndBindBone(targetBone, `${newName}_PinkySocket`, [0.03, 0, 0]);
      }

      const obj = objId ? get().objects.find((o) => o.id === objId) : null;
      const clipName = obj?.activeAnimation || null;
      bakeTracksToRegistry(objId, clipName, newTracks);

      const newObjects = saveTracksToObjects(get(), newTracks);

      set((state) => ({
        activeSkeleton: buildHierarchy(scene),
        selectedBoneId: newName,
        sceneVersion: state.sceneVersion + 1,
        tracks: newTracks,
        animationVersion: state.animationVersion + 1,
        defaultRestPoses: updatedDefaultRestPoses,
        ...syncSceneObjects(state, newObjects),
      }));
    },
  };
}
