import * as THREE from 'three';
import { toast } from '../useToastStore';
import { calculateEyeCenters, applyEyeSocketInset, restoreOriginalEyeSocketMesh } from '../../utils/EyeSocketManager';
import type { EngineState } from '../types';
import type { SliceContext } from '../context';

type EyesSlice = Pick<EngineState,
  | 'generateEyeRig' | 'removeEyeRig' | 'updateEyeRigProps'
>;

export function createEyesSlice({ get }: SliceContext): EyesSlice {
  return {
    generateEyeRig: (targetObjId, customPositions) => {
      const targetObj = get().objects.find((o) => o.id === targetObjId);
      if (!targetObj) return;

      const scene = get().activeClonedScene;
      let leftEyeLocal = new THREE.Vector3();
      let rightEyeLocal = new THREE.Vector3();
      let defaultScale = 0.035;
      let headBoneName: string | undefined = undefined;

      if (customPositions?.left && customPositions?.right) {
        leftEyeLocal.fromArray(customPositions.left);
        rightEyeLocal.fromArray(customPositions.right);
        defaultScale = Math.min(0.25, Math.max(0.02, leftEyeLocal.distanceTo(rightEyeLocal) * 0.35));
      } else if (targetObj.userData?.facialLandmarks?.['eye_left'] && targetObj.userData?.facialLandmarks?.['eye_right']) {
        leftEyeLocal.fromArray(targetObj.userData.facialLandmarks['eye_left']);
        rightEyeLocal.fromArray(targetObj.userData.facialLandmarks['eye_right']);
        defaultScale = Math.min(0.25, Math.max(0.02, leftEyeLocal.distanceTo(rightEyeLocal) * 0.35));
      } else if (scene) {
        const eyeCenters = calculateEyeCenters(scene);
        if (eyeCenters) {
          leftEyeLocal.copy(eyeCenters.leftEyeLocal);
          rightEyeLocal.copy(eyeCenters.rightEyeLocal);
          defaultScale = eyeCenters.eyeScale || 0.035;
          headBoneName = eyeCenters.headBone?.name;

          // Apply socket vertex recession (inset) to character mesh in scene
          scene.traverse((child: any) => {
            if (child.isMesh && child.geometry && !child.userData?.isEyeSphere) {
              applyEyeSocketInset(child, eyeCenters.leftEyeWorld, eyeCenters.rightEyeWorld, 0.035, 0.045);
            }
          });
        }
      }

      // Fallback for unrigged meshes, cubes, or when eye centers were not derived from bones
      if (!leftEyeLocal.lengthSq() && !rightEyeLocal.lengthSq()) {
        // Position eyes on the front face of the mesh (+Z) in local coordinates
        leftEyeLocal.set(-0.25, 0.15, 0.5);
        rightEyeLocal.set(0.25, 0.15, 0.5);
        defaultScale = 0.18;
      }

      const leftId = `${targetObjId}_eye_3d_left`;
      const rightId = `${targetObjId}_eye_3d_right`;

      // Remove existing eye objects if any
      if (get().objects.some((o) => o.id === leftId)) {
        get().deleteObject(leftId);
      }
      if (get().objects.some((o) => o.id === rightId)) {
        get().deleteObject(rightId);
      }

      // Add 3D Eyeball Left
      get().addObject({
        id: leftId,
        name: `${targetObj.name} 3D Eye (L)`,
        type: 'mesh',
        geometry: 'sphere',
        parentId: targetObj.id,
        attachedBoneName: headBoneName,
        position: [leftEyeLocal.x, leftEyeLocal.y, leftEyeLocal.z],
        rotation: [0, 0, 0],
        scale: [defaultScale, defaultScale, defaultScale],
        material: {
          color: '#ffffff',
          roughness: 0.05,
          metalness: 0.0,
          envMapIntensity: 1.5,
        },
        userData: { isEyeSphere: true, eyeSide: 'left', baseZ: leftEyeLocal.z },
      });

      // Add 3D Eyeball Right
      get().addObject({
        id: rightId,
        name: `${targetObj.name} 3D Eye (R)`,
        type: 'mesh',
        geometry: 'sphere',
        parentId: targetObj.id,
        attachedBoneName: headBoneName,
        position: [rightEyeLocal.x, rightEyeLocal.y, rightEyeLocal.z],
        rotation: [0, 0, 0],
        scale: [defaultScale, defaultScale, defaultScale],
        material: {
          color: '#ffffff',
          roughness: 0.05,
          metalness: 0.0,
          envMapIntensity: 1.5,
        },
        userData: { isEyeSphere: true, eyeSide: 'right', baseZ: rightEyeLocal.z },
      });

      // Update target object props
      get().updateObject(targetObjId, {
        eyeRigProps: {
          enabled: true,
          leftEyeObjId: leftId,
          rightEyeObjId: rightId,
          socketDepth: 0.035,
          socketRadius: 0.045,
          eyeScale: defaultScale,
          irisColor: '#2563eb',
          pupilSize: 0.35,
          roughness: 0.05,
          lookAtMode: 'manual',
          lookYaw: 0,
          lookPitch: 0,
          blinkLeft: 0,
          blinkRight: 0,
          autoBlink: true,
          autoBlinkDuration: 0.14,
          autoBlinkIntervalMin: 3.0,
          autoBlinkIntervalMax: 5.0,
        },
      });

      toast.success('3D Eyes & Sockets Generated', 'Recessed sockets & high-gloss 3D eye spheres attached to target.');
    },

    removeEyeRig: (targetObjId) => {
      const targetObj = get().objects.find((o) => o.id === targetObjId);
      if (!targetObj || !targetObj.eyeRigProps) return;

      const leftId = targetObj.eyeRigProps.leftEyeObjId || `${targetObjId}_eye_3d_left`;
      const rightId = targetObj.eyeRigProps.rightEyeObjId || `${targetObjId}_eye_3d_right`;

      get().deleteObject(leftId);
      get().deleteObject(rightId);

      const scene = get().activeClonedScene;
      if (scene) {
        scene.traverse((child: any) => {
          if (child.isMesh && child.geometry && child.userData?.originalPreSocketPositions) {
            restoreOriginalEyeSocketMesh(child);
          }
        });
      }

      get().updateObject(targetObjId, { eyeRigProps: undefined });
      toast.info('3D Eye Rig Removed', 'Restored original face mesh geometry.');
    },

    updateEyeRigProps: (targetObjId, updates) => {
      const targetObj = get().objects.find((o) => o.id === targetObjId);
      if (!targetObj || !targetObj.eyeRigProps) return;

      const updatedProps = { ...targetObj.eyeRigProps, ...updates };

      // Handle socket depth: dynamically sink eyeball spheres into head / face along Z
      if (updates.socketDepth !== undefined) {
        const depth = updates.socketDepth;
        const leftObj = updatedProps.leftEyeObjId ? get().objects.find((o) => o.id === updatedProps.leftEyeObjId) : null;
        const rightObj = updatedProps.rightEyeObjId ? get().objects.find((o) => o.id === updatedProps.rightEyeObjId) : null;

        if (leftObj) {
          const baseZ = leftObj.userData?.baseZ ?? leftObj.position[2];
          get().updateObject(leftObj.id, {
            userData: { ...leftObj.userData, baseZ },
            position: [leftObj.position[0], leftObj.position[1], baseZ - depth],
          });
        }

        if (rightObj) {
          const baseZ = rightObj.userData?.baseZ ?? rightObj.position[2];
          get().updateObject(rightObj.id, {
            userData: { ...rightObj.userData, baseZ },
            position: [rightObj.position[0], rightObj.position[1], baseZ - depth],
          });
        }
      }

      // Handle mesh vertex socket deformation on character mesh
      if (updates.socketDepth !== undefined || updates.socketRadius !== undefined) {
        const scene = get().activeClonedScene;
        if (scene) {
          const eyeCenters = calculateEyeCenters(scene);
          if (eyeCenters) {
            scene.traverse((child: any) => {
              if (child.isMesh && child.geometry && !child.userData?.isEyeSphere) {
                applyEyeSocketInset(
                  child,
                  eyeCenters.leftEyeWorld,
                  eyeCenters.rightEyeWorld,
                  updatedProps.socketDepth,
                  updatedProps.socketRadius
                );
              }
            });
          }
        }
      }

      // Handle eyeScale update
      if (updates.eyeScale !== undefined) {
        const s = updates.eyeScale;
        if (updatedProps.leftEyeObjId) {
          get().updateObject(updatedProps.leftEyeObjId, { scale: [s, s, s] });
        }
        if (updatedProps.rightEyeObjId) {
          get().updateObject(updatedProps.rightEyeObjId, { scale: [s, s, s] });
        }
      }

      // Handle manual look yaw/pitch
      if (updates.lookYaw !== undefined || updates.lookPitch !== undefined) {
        const yawRad = THREE.MathUtils.degToRad(updatedProps.lookYaw || 0);
        const pitchRad = THREE.MathUtils.degToRad(updatedProps.lookPitch || 0);
        const euler = [pitchRad, yawRad, 0] as [number, number, number];

        if (updatedProps.leftEyeObjId) {
          get().updateObject(updatedProps.leftEyeObjId, { rotation: euler });
        }
        if (updatedProps.rightEyeObjId) {
          get().updateObject(updatedProps.rightEyeObjId, { rotation: euler });
        }
      }

      get().updateObject(targetObjId, { eyeRigProps: updatedProps });
    },
  };
}
