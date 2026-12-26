import * as THREE from 'three';
import type { EngineState } from '../types';
import { bakeTracksToRegistry, saveTracksToObjects } from './registry';
import { getSymmetricalBoneName, updateKeyframeHelper, syncActiveClonedScenePose, getOriginalClipValue } from './pose';
import { syncSceneObjects } from '../scene/sync';
import type { SliceContext } from '../context';

type TimelineSlice = Pick<EngineState,
  | 'activeSkeleton' | 'setActiveSkeleton' | 'selectedBoneId' | 'setSelectedBoneId'
  | 'riggingSymmetry' | 'setRiggingSymmetry' | 'tracks' | 'setTracks'
  | 'updateKeyframe' | 'activeClonedScene' | 'setActiveClonedScene' | 'keyframeClipboard'
  | 'setKeyframeClipboard' | 'syncSkeletonPose' | 'resetFrameToDefault' | 'resetSelectedBoneFrameToDefault'
  | 'flipPoseSymmetrically' | 'deleteKeyframe' | 'deleteSelectedFrameGlobal' | 'weaponSocket'
  | 'setWeaponSocket'
>;

export function createTimelineSlice({ set, get }: SliceContext): TimelineSlice {
  return {
    activeSkeleton: [],
    setActiveSkeleton: (skeleton) => set({ activeSkeleton: skeleton }),
    selectedBoneId: null,
    setSelectedBoneId: (id) => set({ selectedBoneId: id }),
    riggingSymmetry: false,
    setRiggingSymmetry: (val) => set({ riggingSymmetry: val }),
    tracks: [],
    setTracks: (tracks) => set({ tracks }),
    updateKeyframe: (boneName, property, frame, value) =>
      set((state) => {
        let found = false;
        const newTracks = state.tracks.map((track) => {
          if (track.boneName === boneName && track.property === property) {
            found = true;
            let updatedKeyframes;
            if (Array.isArray(track.keyframes)) {
              const filtered = track.keyframes.filter((k: any) => !(k && typeof k === 'object' && k.frame === frame));
              updatedKeyframes = [...filtered, { frame, value }];
            } else {
              updatedKeyframes = {
                ...track.keyframes,
                [frame]: value,
              };
            }
            return {
              ...track,
              keyframes: updatedKeyframes,
            };
          }
          return track;
        });

        if (!found) {
          newTracks.push({
            boneName,
            property,
            keyframes: {
              [frame]: value,
            },
          });
        }

        if (state.riggingSymmetry) {
          const partnerName = getSymmetricalBoneName(boneName);
          if (partnerName) {
            let mirroredVal = value;
            if (property === 'position') {
              mirroredVal = [-value[0], value[1], value[2]];
            } else if (property === 'rotation') {
              mirroredVal = [value[0], -value[1], -value[2], value[3]];
            }

            let partnerFound = false;
            for (let i = 0; i < newTracks.length; i++) {
              const track = newTracks[i];
              if (track.boneName === partnerName && track.property === property) {
                partnerFound = true;
                let partnerKeyframes;
                if (Array.isArray(track.keyframes)) {
                  const filtered = track.keyframes.filter((k: any) => !(k && typeof k === 'object' && k.frame === frame));
                  partnerKeyframes = [...filtered, { frame, value: mirroredVal }];
                } else {
                  partnerKeyframes = {
                    ...track.keyframes,
                    [frame]: mirroredVal,
                  };
                }
                newTracks[i] = {
                  ...track,
                  keyframes: partnerKeyframes,
                };
                break;
              }
            }

            if (!partnerFound) {
              newTracks.push({
                boneName: partnerName,
                property,
                keyframes: {
                  [frame]: mirroredVal,
                },
              });
            }
          }
        }

        const objId = state.animationTargetId;
        const obj = objId ? state.objects.find((o) => o.id === objId) : null;
        const clipName = obj?.activeAnimation || null;
        bakeTracksToRegistry(objId, clipName, newTracks);

        const newObjects = saveTracksToObjects(state, newTracks);
        return {
          tracks: newTracks,
          animationVersion: state.animationVersion + 1,
          ...syncSceneObjects(state, newObjects)
        };
      }),
    activeClonedScene: null,
    setActiveClonedScene: (scene) => set({ activeClonedScene: scene }),
    keyframeClipboard: null,
    setKeyframeClipboard: (clipboard) => set({ keyframeClipboard: clipboard }),
    syncSkeletonPose: () => {
      syncActiveClonedScenePose(get());
    },
    resetFrameToDefault: () => {
      const state = get();
      const objId = state.animationTargetId;
      if (!objId) return;

      const roundedFrame = Math.round(state.currentFrame);
      const defaultPose = state.defaultRestPoses[objId];

      const obj = state.objects.find((o) => o.id === objId);
      const clipName = obj?.activeAnimation || null;

      // Collect all unique bone names in the skeleton to reset
      const boneNames = new Set<string>();
      if (defaultPose) {
        Object.keys(defaultPose).forEach(name => boneNames.add(name));
      }
      state.tracks.forEach(track => boneNames.add(track.boneName));

      let newTracks = [...state.tracks];
      boneNames.forEach((boneName) => {
        const position = getOriginalClipValue(objId, clipName, boneName, 'position', roundedFrame, defaultPose) || [0, 0, 0];
        const rotation = getOriginalClipValue(objId, clipName, boneName, 'rotation', roundedFrame, defaultPose) || [0, 0, 0, 1];
        const scale = getOriginalClipValue(objId, clipName, boneName, 'scale', roundedFrame, defaultPose) || [1, 1, 1];

        newTracks = updateKeyframeHelper(newTracks, boneName, 'position', roundedFrame, position);
        newTracks = updateKeyframeHelper(newTracks, boneName, 'rotation', roundedFrame, rotation);
        newTracks = updateKeyframeHelper(newTracks, boneName, 'scale', roundedFrame, scale);
      });

      bakeTracksToRegistry(objId, clipName, newTracks);
      const newObjects = saveTracksToObjects(state, newTracks);

      set({
        tracks: newTracks,
        animationVersion: state.animationVersion + 1,
        ...syncSceneObjects(state, newObjects)
      });
    },
    resetSelectedBoneFrameToDefault: () => {
      const state = get();
      const objId = state.animationTargetId;
      const boneName = state.selectedBoneId;
      if (!objId || !boneName) return;

      const roundedFrame = Math.round(state.currentFrame);
      const defaultPose = state.defaultRestPoses[objId];

      const obj = state.objects.find((o) => o.id === objId);
      const clipName = obj?.activeAnimation || null;

      const position = getOriginalClipValue(objId, clipName, boneName, 'position', roundedFrame, defaultPose) || [0, 0, 0];
      const rotation = getOriginalClipValue(objId, clipName, boneName, 'rotation', roundedFrame, defaultPose) || [0, 0, 0, 1];
      const scale = getOriginalClipValue(objId, clipName, boneName, 'scale', roundedFrame, defaultPose) || [1, 1, 1];

      let newTracks = [...state.tracks];
      newTracks = updateKeyframeHelper(newTracks, boneName, 'position', roundedFrame, position);
      newTracks = updateKeyframeHelper(newTracks, boneName, 'rotation', roundedFrame, rotation);
      newTracks = updateKeyframeHelper(newTracks, boneName, 'scale', roundedFrame, scale);

      bakeTracksToRegistry(objId, clipName, newTracks);
      const newObjects = saveTracksToObjects(state, newTracks);

      set({
        tracks: newTracks,
        animationVersion: state.animationVersion + 1,
        ...syncSceneObjects(state, newObjects)
      });
    },
    flipPoseSymmetrically: () => {
      const state = get();
      const objId = state.animationTargetId;
      const scene = state.activeClonedScene;
      if (!objId || !scene) return;

      const roundedFrame = Math.round(state.currentFrame);
      const obj = state.objects.find((o) => o.id === objId);
      const clipName = obj?.activeAnimation || null;

      // 1. Collect all bones in the scene
      const bones: any[] = [];
      scene.traverse((child: any) => {
        if (child.isBone || child instanceof THREE.Bone) {
          bones.push(child);
        }
      });

      if (bones.length === 0) return;

      // 2. Clone the current posed state of all bones so we can resolve swaps correctly
      const originalTransforms: Record<string, {
        position: THREE.Vector3;
        quaternion: THREE.Quaternion;
        scale: THREE.Vector3;
      }> = {};

      bones.forEach((bone) => {
        originalTransforms[bone.name] = {
          position: bone.position.clone(),
          quaternion: bone.quaternion.clone(),
          scale: bone.scale.clone(),
        };
      });

      // 3. Process each bone and calculate mirrored/flipped values
      let newTracks = [...state.tracks];
      const processed = new Set<string>();

      bones.forEach((bone) => {
        if (processed.has(bone.name)) return;

        const partnerName = getSymmetricalBoneName(bone.name);

        if (partnerName) {
          const partnerBone = bones.find((b) => b.name === partnerName);
          if (partnerBone) {
            // Swap Left/Right transforms with mirroring
            const t1 = originalTransforms[bone.name];
            const t2 = originalTransforms[partnerName];

            // Bone 1 gets mirrored Bone 2
            const newPos1 = [-t2.position.x, t2.position.y, t2.position.z];
            const newRot1 = [t2.quaternion.x, -t2.quaternion.y, -t2.quaternion.z, t2.quaternion.w];
            const newScale1 = [t2.scale.x, t2.scale.y, t2.scale.z];

            // Bone 2 gets mirrored Bone 1
            const newPos2 = [-t1.position.x, t1.position.y, t1.position.z];
            const newRot2 = [t1.quaternion.x, -t1.quaternion.y, -t1.quaternion.z, t1.quaternion.w];
            const newScale2 = [t1.scale.x, t1.scale.y, t1.scale.z];

            // Apply to THREE bones
            bone.position.set(newPos1[0], newPos1[1], newPos1[2]);
            bone.quaternion.set(newRot1[0], newRot1[1], newRot1[2], newRot1[3]);
            bone.scale.set(newScale1[0], newScale1[1], newScale1[2]);
            bone.updateMatrix();

            partnerBone.position.set(newPos2[0], newPos2[1], newPos2[2]);
            partnerBone.quaternion.set(newRot2[0], newRot2[1], newRot2[2], newRot2[3]);
            partnerBone.scale.set(newScale2[0], newScale2[1], newScale2[2]);
            partnerBone.updateMatrix();

            // Write to tracks
            newTracks = updateKeyframeHelper(newTracks, bone.name, 'position', roundedFrame, newPos1);
            newTracks = updateKeyframeHelper(newTracks, bone.name, 'rotation', roundedFrame, newRot1);
            newTracks = updateKeyframeHelper(newTracks, bone.name, 'scale', roundedFrame, newScale1);

            newTracks = updateKeyframeHelper(newTracks, partnerName, 'position', roundedFrame, newPos2);
            newTracks = updateKeyframeHelper(newTracks, partnerName, 'rotation', roundedFrame, newRot2);
            newTracks = updateKeyframeHelper(newTracks, partnerName, 'scale', roundedFrame, newScale2);

            processed.add(bone.name);
            processed.add(partnerName);
          } else {
            // Partner not found in scene, treat as central bone
            const t = originalTransforms[bone.name];
            const newPos = [-t.position.x, t.position.y, t.position.z];
            const newRot = [t.quaternion.x, -t.quaternion.y, -t.quaternion.z, t.quaternion.w];
            const newScale = [t.scale.x, t.scale.y, t.scale.z];

            bone.position.set(newPos[0], newPos[1], newPos[2]);
            bone.quaternion.set(newRot[0], newRot[1], newRot[2], newRot[3]);
            bone.scale.set(newScale[0], newScale[1], newScale[2]);
            bone.updateMatrix();

            newTracks = updateKeyframeHelper(newTracks, bone.name, 'position', roundedFrame, newPos);
            newTracks = updateKeyframeHelper(newTracks, bone.name, 'rotation', roundedFrame, newRot);
            newTracks = updateKeyframeHelper(newTracks, bone.name, 'scale', roundedFrame, newScale);

            processed.add(bone.name);
          }
        } else {
          // Central bone: mirror itself
          const t = originalTransforms[bone.name];
          const newPos = [-t.position.x, t.position.y, t.position.z];
          const newRot = [t.quaternion.x, -t.quaternion.y, -t.quaternion.z, t.quaternion.w];
          const newScale = [t.scale.x, t.scale.y, t.scale.z];

          bone.position.set(newPos[0], newPos[1], newPos[2]);
          bone.quaternion.set(newRot[0], newRot[1], newRot[2], newRot[3]);
          bone.scale.set(newScale[0], newScale[1], newScale[2]);
          bone.updateMatrix();

          newTracks = updateKeyframeHelper(newTracks, bone.name, 'position', roundedFrame, newPos);
          newTracks = updateKeyframeHelper(newTracks, bone.name, 'rotation', roundedFrame, newRot);
          newTracks = updateKeyframeHelper(newTracks, bone.name, 'scale', roundedFrame, newScale);

          processed.add(bone.name);
        }
      });

      // 4. Update the skeleton world matrices
      scene.traverse((child: any) => {
        if (child.isBone || child instanceof THREE.Bone) {
          child.updateMatrixWorld(true);
        }
      });

      // 5. Save and synchronize
      bakeTracksToRegistry(objId, clipName, newTracks);
      const newObjects = saveTracksToObjects(state, newTracks);

      set({
        tracks: newTracks,
        animationVersion: state.animationVersion + 1,
        ...syncSceneObjects(state, newObjects)
      });
    },
    deleteKeyframe: (boneName, property, frame) =>
      set((state) => {
        const newTracks = state.tracks.map((track) => {
          if (track.boneName === boneName && track.property === property) {
            let newKeyframes;
            if (Array.isArray(track.keyframes)) {
              newKeyframes = track.keyframes.filter((k: any) => !(k && typeof k === 'object' && k.frame === frame));
            } else {
              newKeyframes = { ...track.keyframes };
              delete newKeyframes[frame];
            }
            return {
              ...track,
              keyframes: newKeyframes,
            };
          }
          return track;
        });

        const objId = state.animationTargetId;
        const obj = objId ? state.objects.find((o) => o.id === objId) : null;
        const clipName = obj?.activeAnimation || null;
        bakeTracksToRegistry(objId, clipName, newTracks);

        const newObjects = saveTracksToObjects(state, newTracks);
        return {
          tracks: newTracks,
          animationVersion: state.animationVersion + 1,
          ...syncSceneObjects(state, newObjects)
        };
      }),
    deleteSelectedFrameGlobal: () =>
      set((state) => {
        const roundedFrame = Math.round(state.currentFrame);
        const newTracks = state.tracks.map((track) => {
          const newKeyframes = { ...track.keyframes };
          delete newKeyframes[roundedFrame];
          return {
            ...track,
            keyframes: newKeyframes,
          };
        });

        const objId = state.animationTargetId;
        const obj = objId ? state.objects.find((o) => o.id === objId) : null;
        const clipName = obj?.activeAnimation || null;
        bakeTracksToRegistry(objId, clipName, newTracks);

        const newObjects = saveTracksToObjects(state, newTracks);
        return {
          tracks: newTracks,
          animationVersion: state.animationVersion + 1,
          ...syncSceneObjects(state, newObjects)
        };
      }),
    weaponSocket: 'none',
    setWeaponSocket: (socket) => set({ weaponSocket: socket }),
  };
}
