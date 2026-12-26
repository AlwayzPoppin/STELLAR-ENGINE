import * as THREE from 'three';
import { toast } from '../useToastStore';
import { FACIAL_LANDMARKS } from '../../utils/FacialLandmarks';
import type { BoneNode, EngineState } from '../types';
import { bakeTracksToRegistry, saveTracksToObjects } from './registry';
import { syncSceneObjects } from '../scene/sync';
import { initialWizard } from './targets';
import type { SliceContext } from '../context';

type FaceSlice = Pick<EngineState,
  | 'generateFacialRig' | 'removeFacialRig' | 'alignFacialRigToMesh' | 'facialWizardState'
  | 'startFacialRigWizard' | 'setFacialWizardLandmark' | 'nextFacialWizardStep' | 'prevFacialWizardStep'
  | 'skipFacialWizardStep' | 'cancelFacialRigWizard' | 'toggleFacialWizardSymmetry' | 'finishFacialRigWizard'
>;

export function createFaceSlice({ set, get }: SliceContext): FaceSlice {
  return {
    generateFacialRig: (targetObjId, customOffsets) => {
      const targetObj = get().objects.find((o) => o.id === targetObjId);
      if (!targetObj) return;

      const scene = get().activeClonedScene;
      const objId = targetObjId;

      // Auto-detect head bone if rigged scene exists
      let headBone: any = null;
      if (scene) {
        scene.traverse((child: any) => {
          if ((child.isBone || child instanceof THREE.Bone) && child.name.toLowerCase().includes('head')) {
            if (!headBone) headBone = child;
          }
        });
      }

      // Reference eye positions if placed
      const eyeL = customOffsets?.['eye_left'];
      const eyeR = customOffsets?.['eye_right'];
      const refY = eyeL ? eyeL[1] : 0.04;
      const refZ = eyeL ? eyeL[2] : 0.08;
      const refSpan = eyeL && eyeR ? Math.abs(eyeR[0] - eyeL[0]) : 0.06;

      const facialBones: Array<{ name: string; offset: [number, number, number] }> = [
        { name: 'Face_BrowLeft',        offset: customOffsets?.['brow_left'] || [-refSpan * 0.6, refY + refSpan * 0.3, refZ] },
        { name: 'Face_BrowRight',       offset: customOffsets?.['brow_right'] || [ refSpan * 0.6, refY + refSpan * 0.3, refZ] },
        { name: 'Face_EyeLeft',         offset: customOffsets?.['eye_left'] || [-refSpan * 0.5, refY, refZ] },
        { name: 'Face_EyeRight',        offset: customOffsets?.['eye_right'] || [ refSpan * 0.5, refY, refZ] },
        { name: 'Face_CheekLeft',       offset: customOffsets?.['cheek_left'] || [-refSpan * 0.8, refY - refSpan * 0.5, refZ - refSpan * 0.1] },
        { name: 'Face_CheekRight',      offset: customOffsets?.['cheek_right'] || [ refSpan * 0.8, refY - refSpan * 0.5, refZ - refSpan * 0.1] },
        { name: 'Face_NoseBridge',      offset: customOffsets?.['nose_tip'] || [ 0.0, refY - refSpan * 0.25, refZ + refSpan * 0.1] },
        { name: 'Face_Jaw',            offset: customOffsets?.['chin_jaw'] || [ 0.0, refY - refSpan * 1.2, refZ - refSpan * 0.2] },
        { name: 'Face_LipUpper',        offset: customOffsets?.['lip_upper'] || [ 0.0, refY - refSpan * 0.6, refZ] },
        { name: 'Face_LipLower',        offset: customOffsets?.['lip_lower'] || [ 0.0, refY - refSpan * 0.8, refZ] },
        { name: 'Face_LipCornerLeft',   offset: customOffsets?.['lip_corner_left'] || [-refSpan * 0.4, refY - refSpan * 0.7, refZ] },
        { name: 'Face_LipCornerRight',  offset: customOffsets?.['lip_corner_right'] || [ refSpan * 0.4, refY - refSpan * 0.7, refZ] },
        { name: 'Face_Chin',           offset: customOffsets?.['chin_jaw'] || [ 0.0, refY - refSpan * 1.4, refZ] },
      ];

      const newTracks = [...get().tracks];
      const currentDefaultRestPoses = get().defaultRestPoses;
      const updatedDefaultRestPoses = { ...currentDefaultRestPoses };
      if (objId && !updatedDefaultRestPoses[objId]) {
        updatedDefaultRestPoses[objId] = {};
      } else if (objId) {
        updatedDefaultRestPoses[objId] = { ...currentDefaultRestPoses[objId] };
      }


      if (scene && headBone) {
        for (const def of facialBones) {
          let boneObj: THREE.Bone | null = null;
          scene.traverse((child: any) => {
            if ((child.isBone || child instanceof THREE.Bone) && child.name === def.name) {
              boneObj = child;
            }
          });

          if (!boneObj) {
            boneObj = new THREE.Bone();
            boneObj.name = def.name;
            headBone.add(boneObj);

            // Bind into SkinnedMesh skeletons
            scene.traverse((child: any) => {
              if (child.isSkinnedMesh && child.skeleton) {
                const skeleton = child.skeleton;
                if (skeleton.bones.includes(headBone) && !skeleton.bones.includes(boneObj)) {
                  const newBones = [...skeleton.bones, boneObj];
                  const parentIdx = skeleton.bones.indexOf(headBone);
                  const parentInverse = skeleton.boneInverses[parentIdx];
                  boneObj!.updateMatrix();
                  const newInverse = new THREE.Matrix4()
                    .copy(boneObj!.matrix)
                    .invert()
                    .multiply(parentInverse);
                  const newInverses = [...skeleton.boneInverses, newInverse];
                  const newSkeleton = new THREE.Skeleton(newBones, newInverses);
                  child.bind(newSkeleton, child.bindMatrix);
                }
              }
            });
          }

          boneObj.position.fromArray(def.offset);

          // Add timeline animation tracks for this facial bone
          ['position', 'rotation', 'scale'].forEach((prop) => {
            const hasTrack = newTracks.some((t) => t.boneName === def.name && t.property === prop);
            if (!hasTrack) {
              newTracks.push({
                boneName: def.name,
                property: prop as 'position' | 'rotation' | 'scale',
                keyframes: prop === 'position' ? { 0: [...def.offset] } : {},
              });
            }
          });

          // Register default rest pose
          if (objId && updatedDefaultRestPoses[objId]) {
            updatedDefaultRestPoses[objId][def.name] = {
              position: [boneObj.position.x, boneObj.position.y, boneObj.position.z] as [number, number, number],
              rotation: [boneObj.quaternion.x, boneObj.quaternion.y, boneObj.quaternion.z, boneObj.quaternion.w] as [number, number, number, number],
              scale: [boneObj.scale.x, boneObj.scale.y, boneObj.scale.z] as [number, number, number],
            };
          }

        }
      } else {
        // Clean up any previously created marker objects from objects array
        const markerIdsToDelete = get().objects
          .filter((o) => o.parentId === targetObjId && o.userData?.isFacialMarker)
          .map((o) => o.id);
        markerIdsToDelete.forEach((id) => get().deleteObject(id));

        // Create animation timeline tracks for each facial landmark
        for (const def of facialBones) {
          ['position', 'rotation', 'scale'].forEach((prop) => {
            const hasTrack = newTracks.some((t) => t.boneName === def.name && t.property === prop);
            if (!hasTrack) {
              newTracks.push({
                boneName: def.name,
                property: prop as 'position' | 'rotation' | 'scale',
                keyframes: prop === 'position' ? { 0: [...def.offset] } : {},
              });
            }
          });

        }
      }

      // Rebuild hierarchy if scene exists
      let newActiveSkeleton = get().activeSkeleton;
      if (scene) {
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

        const rootBones: THREE.Bone[] = [];
        scene.traverse((child: any) => {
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

        newActiveSkeleton = rootBones.map(buildNode);
      }

      const obj = objId ? get().objects.find((o) => o.id === objId) : null;
      const clipName = obj?.activeAnimation || null;
      bakeTracksToRegistry(objId, clipName, newTracks);

      const newObjects = saveTracksToObjects(get(), newTracks);

      // Mark target object as having facial rig & save landmarks
      get().updateObject(targetObjId, {
        hasFacialRig: true,
        userData: { ...(targetObj.userData || {}), facialLandmarks: customOffsets },
      });

      set((state) => ({
        activeSkeleton: newActiveSkeleton,
        sceneVersion: state.sceneVersion + 1,
        animationTargetId: targetObjId,
        tracks: newTracks,
        animationVersion: state.animationVersion + 1,
        defaultRestPoses: updatedDefaultRestPoses,
        ...syncSceneObjects(state, newObjects),
      }));
    },

    removeFacialRig: (targetObjId) => {
      const scene = get().activeClonedScene;
      if (!scene) return;

      // Collect all Face_* bones
      const faceBones: any[] = [];
      scene.traverse((child: any) => {
        if ((child.isBone || child instanceof THREE.Bone) && child.name.startsWith('Face_')) {
          faceBones.push(child);
        }
      });

      if (faceBones.length === 0) return;

      // Remove each Face_* bone from the scene graph and skeleton
      for (const bone of faceBones) {
        const parent = bone.parent;
        if (!parent) continue;

        // Remove children (reparent to parent)
        const children = [...bone.children];
        children.forEach((child: any) => {
          bone.remove(child);
          parent.add(child);
        });

        parent.remove(bone);

        // Remove from skeletons
        scene.traverse((child: any) => {
          if (child.isSkinnedMesh && child.skeleton) {
            const skeleton = child.skeleton;
            const boneIdx = skeleton.bones.indexOf(bone);
            if (boneIdx !== -1) {
              const newBones = skeleton.bones.filter((_: any, i: number) => i !== boneIdx);
              const newInverses = skeleton.boneInverses.filter((_: any, i: number) => i !== boneIdx);

              child.geometry = child.geometry.clone();
              const skinIndexAttr = child.geometry?.attributes?.skinIndex;
              if (skinIndexAttr) {
                const parentIdx = skeleton.bones.indexOf(parent);
                for (let i = 0; i < skinIndexAttr.count; i++) {
                  const update = (getter: string, setter: string) => {
                    const val = (skinIndexAttr as any)[getter](i);
                    if (val === boneIdx) {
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
      }

      // Filter out Face_* tracks
      const faceNames = new Set(faceBones.map((b: any) => b.name));
      const currentTracks = get().tracks;
      const newTracks = currentTracks.filter(t => !faceNames.has(t.boneName));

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

      const objId = get().animationTargetId;
      const obj = objId ? get().objects.find((o) => o.id === objId) : null;
      const clipName = obj?.activeAnimation || null;
      bakeTracksToRegistry(objId, clipName, newTracks);

      const newObjects = saveTracksToObjects(get(), newTracks);

      // Remove Face_* from defaultRestPoses
      const currentDefaultRestPoses = get().defaultRestPoses;
      let updatedDefaultRestPoses = currentDefaultRestPoses;
      if (objId && currentDefaultRestPoses[objId]) {
        const poseObj = { ...currentDefaultRestPoses[objId] };
        faceNames.forEach((name) => delete poseObj[name]);
        updatedDefaultRestPoses = {
          ...currentDefaultRestPoses,
          [objId]: poseObj,
        };
      }

      // Clear hasFacialRig flag
      get().updateObject(targetObjId, { hasFacialRig: false });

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

    alignFacialRigToMesh: (targetObjId) => {
      const scene = get().activeClonedScene;
      if (!scene) {
        toast.error('Alignment Failed', 'Active scene not loaded.');
        return;
      }

      const targetObj = get().objects.find((o) => o.id === targetObjId);
      if (!targetObj) return;

      // Auto-detect head bone
      let headBone: any = null;
      scene.traverse((child: any) => {
        if ((child.isBone || child instanceof THREE.Bone) && child.name.toLowerCase().includes('head')) {
          if (!headBone) headBone = child;
        }
      });

      if (!headBone) {
        toast.error('Alignment Failed', 'No head bone found in skeleton. Is the character rigged?');
        return;
      }

      // Find the skinned mesh that represents the head/body
      let targetMesh: THREE.SkinnedMesh | null = null;
      scene.traverse((child: any) => {
        if (child.isSkinnedMesh && child.skeleton) {
          if (child.skeleton.bones.includes(headBone)) {
            targetMesh = child;
          }
        }
      });

      if (!targetMesh) {
        // Fallback to any SkinnedMesh in the scene
        scene.traverse((child: any) => {
          if (child.isSkinnedMesh) {
            targetMesh = child;
          }
        });
      }

      if (!targetMesh) {
        toast.error('Alignment Failed', 'No SkinnedMesh found in model.');
        return;
      }

      const mesh = targetMesh as THREE.SkinnedMesh;
      const skeleton = mesh.skeleton;
      const headBoneIndex = skeleton.bones.indexOf(headBone);

      const geometry = mesh.geometry;
      const positionAttr = geometry.attributes.position;
      const skinIndexAttr = geometry.attributes.skinIndex;
      const skinWeightAttr = geometry.attributes.skinWeight;

      if (!positionAttr || !skinIndexAttr || !skinWeightAttr || headBoneIndex === -1) {
        toast.error('Alignment Failed', 'Model geometry lacks skinning indices or weights.');
        return;
      }

      // Gather all vertices heavily influenced by the head bone
      const headVertices: THREE.Vector3[] = [];
      const tempVertex = new THREE.Vector3();

      // Fast sampling step to support high-poly models without lagging
      const step = positionAttr.count > 10000 ? Math.ceil(positionAttr.count / 2000) : 1;

      for (let i = 0; i < positionAttr.count; i += step) {
        const indices = [
          skinIndexAttr.getX(i),
          skinIndexAttr.getY(i),
          skinIndexAttr.getZ(i),
          skinIndexAttr.getW(i)
        ];
        const weights = [
          skinWeightAttr.getX(i),
          skinWeightAttr.getY(i),
          skinWeightAttr.getZ(i),
          skinWeightAttr.getW(i)
        ];

        let headInfluence = 0;
        for (let j = 0; j < 4; j++) {
          if (indices[j] === headBoneIndex) {
            headInfluence += weights[j];
          }
        }

        if (headInfluence > 0.15) {
          tempVertex.fromBufferAttribute(positionAttr, i);
          // Convert mesh local space vertex to head bone local space
          const worldVertex = tempVertex.clone().applyMatrix4(mesh.matrixWorld);
          const headInv = new THREE.Matrix4().copy(headBone.matrixWorld).invert();
          const localToHead = worldVertex.clone().applyMatrix4(headInv);
          headVertices.push(localToHead);
        }
      }

      if (headVertices.length === 0) {
        toast.error('Alignment Failed', 'Could not locate any vertices bound to the Head joint.');
        return;
      }

      // Calculate bounding box of head vertices in Head local space
      let minX = Infinity, maxX = -Infinity;
      let minY = Infinity, maxY = -Infinity;
      let minZ = Infinity, maxZ = -Infinity;

      for (const v of headVertices) {
        if (v.x < minX) minX = v.x;
        if (v.x > maxX) maxX = v.x;
        if (v.y < minY) minY = v.y;
        if (v.y > maxY) maxY = v.y;
        if (v.z < minZ) minZ = v.z;
        if (v.z > maxZ) maxZ = v.z;
      }

      const headWidth = maxX - minX;
      const headHeight = maxY - minY;
      const headDepth = maxZ - minZ;
      const headCenter = new THREE.Vector3(
        (minX + maxX) / 2,
        (minY + maxY) / 2,
        (minZ + maxZ) / 2
      );

      // Standard face is on the front side (+Z)
      const zFront = maxZ;

      // Apply alignment positions to the facial bones if they exist in the scene
      const alignmentMap: Record<string, [number, number, number]> = {
        'Face_BrowLeft':        [headCenter.x - headWidth * 0.18, headCenter.y + headHeight * 0.14, zFront - headDepth * 0.05],
        'Face_BrowRight':       [headCenter.x + headWidth * 0.18, headCenter.y + headHeight * 0.14, zFront - headDepth * 0.05],
        'Face_EyeLeft':         [headCenter.x - headWidth * 0.14, headCenter.y + headHeight * 0.04, zFront - headDepth * 0.08],
        'Face_EyeRight':        [headCenter.x + headWidth * 0.14, headCenter.y + headHeight * 0.04, zFront - headDepth * 0.08],
        'Face_CheekLeft':       [headCenter.x - headWidth * 0.22, headCenter.y - headHeight * 0.08, zFront - headDepth * 0.12],
        'Face_CheekRight':      [headCenter.x + headWidth * 0.22, headCenter.y - headHeight * 0.08, zFront - headDepth * 0.12],
        'Face_NoseBridge':      [headCenter.x, headCenter.y + headHeight * 0.02, zFront + headDepth * 0.01],
        'Face_Jaw':            [headCenter.x, headCenter.y - headHeight * 0.32, zFront - headDepth * 0.2],
        'Face_LipUpper':        [headCenter.x, headCenter.y - headHeight * 0.15, zFront - headDepth * 0.02],
        'Face_LipLower':        [headCenter.x, headCenter.y - headHeight * 0.23, zFront - headDepth * 0.02],
        'Face_LipCornerLeft':   [headCenter.x - headWidth * 0.15, headCenter.y - headHeight * 0.19, zFront - headDepth * 0.05],
        'Face_LipCornerRight':  [headCenter.x + headWidth * 0.15, headCenter.y - headHeight * 0.19, zFront - headDepth * 0.05],
        'Face_Chin':           [headCenter.x, headCenter.y - headHeight * 0.42, zFront - headDepth * 0.1],
      };

      let alignedCount = 0;
      headBone.children.forEach((child: any) => {
        if ((child.isBone || child instanceof THREE.Bone) && alignmentMap[child.name]) {
          child.position.fromArray(alignmentMap[child.name]);
          alignedCount++;
        }
      });

      // Re-bake rest poses in store
      const currentDefaultRestPoses = get().defaultRestPoses;
      const updatedDefaultRestPoses = { ...currentDefaultRestPoses };
      if (targetObjId && updatedDefaultRestPoses[targetObjId]) {
        const poses = { ...updatedDefaultRestPoses[targetObjId] };
        headBone.children.forEach((child: any) => {
          if ((child.isBone || child instanceof THREE.Bone) && alignmentMap[child.name]) {
            poses[child.name] = {
              position: [child.position.x, child.position.y, child.position.z] as [number, number, number],
              rotation: [child.quaternion.x, child.quaternion.y, child.quaternion.z, child.quaternion.w] as [number, number, number, number],
              scale: [child.scale.x, child.scale.y, child.scale.z] as [number, number, number],
            };
          }
        });
        updatedDefaultRestPoses[targetObjId] = poses;
      }

      set((state) => ({
        sceneVersion: state.sceneVersion + 1,
        defaultRestPoses: updatedDefaultRestPoses,
      }));

      toast.success('AI Alignment Succeeded', `Projected ${alignedCount} facial bones to character front mesh coordinates.`);
    },

    facialWizardState: initialWizard,

    startFacialRigWizard: (targetObjId) => {
      const targetObj = get().objects.find((o) => o.id === targetObjId);
      if (!targetObj) return;

      set({
        transformMode: 'select',
        facialWizardState: {
          active: true,
          currentStepIndex: 0,
          placedLandmarks: {},
          symmetryMode: true,
          targetObjectId: targetObjId,
        },
      });

      // Focus camera on face
      window.dispatchEvent(new CustomEvent('snap_camera', { detail: { view: 'front' } }));
      toast.info('Facial Setup Wizard Active', 'Click on the highlighted landmarks directly on the 3D model.');
    },

    setFacialWizardLandmark: (landmarkKey, localPos) => {
      set((state) => ({
        facialWizardState: {
          ...state.facialWizardState,
          placedLandmarks: {
            ...state.facialWizardState.placedLandmarks,
            [landmarkKey]: localPos,
          },
        },
      }));

      // Automatically advance to next landmark step
      const currentIndex = get().facialWizardState.currentStepIndex;
      if (currentIndex < FACIAL_LANDMARKS.length - 1) {
        get().nextFacialWizardStep();
      }
    },

    nextFacialWizardStep: () => {
      set((state) => ({
        facialWizardState: {
          ...state.facialWizardState,
          currentStepIndex: Math.min(FACIAL_LANDMARKS.length - 1, state.facialWizardState.currentStepIndex + 1),
        },
      }));
    },

    prevFacialWizardStep: () => {
      set((state) => ({
        facialWizardState: {
          ...state.facialWizardState,
          currentStepIndex: Math.max(0, state.facialWizardState.currentStepIndex - 1),
        },
      }));
    },

    skipFacialWizardStep: () => {
      get().nextFacialWizardStep();
    },

    cancelFacialRigWizard: () => {
      set({
        facialWizardState: {
          active: false,
          currentStepIndex: 0,
          placedLandmarks: {},
          symmetryMode: true,
          targetObjectId: null,
        },
      });
      toast.info('Facial Setup Wizard Cancelled');
    },

    toggleFacialWizardSymmetry: () => {
      set((state) => ({
        facialWizardState: {
          ...state.facialWizardState,
          symmetryMode: !state.facialWizardState.symmetryMode,
        },
      }));
    },

    finishFacialRigWizard: () => {
      const { targetObjectId, placedLandmarks } = get().facialWizardState;
      if (!targetObjectId) return;

      // Build facial rig using custom placed landmarks
      get().generateFacialRig(targetObjectId, placedLandmarks);

      // If eye landmarks were placed, automatically generate/snap 3D eye spheres
      if (placedLandmarks['eye_left'] && placedLandmarks['eye_right']) {
        get().generateEyeRig(targetObjectId, {
          left: placedLandmarks['eye_left'],
          right: placedLandmarks['eye_right'],
        });
      }

      set({
        facialWizardState: {
          active: false,
          currentStepIndex: 0,
          placedLandmarks: {},
          symmetryMode: true,
          targetObjectId: null,
        },
        facialFocusMode: true,
        workspaceMode: 'animation',
      });

      toast.success('Facial Rig Calibrated', 'Custom facial landmarks mapped and timeline tracks ready for animation.');
    },
  };
}
