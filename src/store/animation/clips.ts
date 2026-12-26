import * as THREE from 'three';
import { toast } from '../useToastStore';
import { seekPreviewFrame } from '../../utils/editorAnimationPlayback';
import type { AnimationTrack, EngineState } from '../types';
import { loadedAnimationsRegistry, bakeTracksToRegistry, saveTracksToObjects } from './registry';
import { syncSceneObjects } from '../scene/sync';
import type { SliceContext } from '../context';

type ClipsSlice = Pick<EngineState,
  | 'loadClipToTimeline' | 'bakeAnimationToStore' | 'renameAnimation' | 'deleteAnimation'
  | 'copyAnimationToTarget' | 'cloneActiveAnimation' | 'setObjectAnimations'
>;

export function createClipsSlice({ set, get }: SliceContext): ClipsSlice {
  return {
    loadClipToTimeline: (objId, clipName) => {
      // 'None' is a sentinel meaning "no animation selected" — not a real clip name
      if (!clipName || clipName === 'None') return;

      const clips = loadedAnimationsRegistry[objId];
      const clip = clips?.find((c) => c.name === clipName);

      const obj = get().objects.find((o) => o.id === objId);
      const customTracks = obj?.customAnimations?.[clipName];

      // If the clip doesn't exist in the runtime registry AND there are no
      // persisted custom tracks, there's nothing to load.
      if (!clip && !customTracks) {
        console.warn(`[Store] Clip not found in registry or customAnimations: ${clipName} for object ${objId}`);
        return;
      }

      seekPreviewFrame(objId, clipName, 0);

      if (customTracks) {
        // Bake them back to the Three.js AnimationClip so it is in sync
        // (only if the clip exists in the runtime registry)
        if (clip) {
          bakeTracksToRegistry(objId, clipName, customTracks);
        }

        // Determine max frames from custom tracks keyframes or from clip duration
        let maxFrames = 60;
        if (clip) {
          maxFrames = Math.round(clip.duration * 30) || 60;
        } else {
          // Derive maxFrames from the highest keyframe number in the custom tracks
          let highest = 0;
          customTracks.forEach((t: AnimationTrack) => {
            Object.keys(t.keyframes).forEach((k) => {
              const f = Number(k);
              if (f > highest) highest = f;
            });
          });
          maxFrames = highest > 0 ? highest : 60;
        }

        set({
          tracks: customTracks,
          maxFrames,
          currentFrame: 0,
          animationVersion: get().animationVersion + 1,
        });
        return;
      }

      const parsedTracks: AnimationTrack[] = [];
      clip.tracks.forEach((threeTrack) => {
        const match = threeTrack.name.match(/^(.+)\.(position|quaternion|scale|rotation)$/);
        if (!match) return;

        const boneNameRaw = match[1];
        const rawProp = match[2];
        const boneName = boneNameRaw.includes('/') ? boneNameRaw.split('/').pop()! : boneNameRaw;
        const property = rawProp === 'quaternion' ? 'rotation' : (rawProp as 'position' | 'rotation' | 'scale');

        const keyframes: Record<number, any> = {};
        const valueSize = property === 'rotation' ? 4 : 3;

        for (let i = 0; i < threeTrack.times.length; i++) {
          const time = threeTrack.times[i];
          const frame = Math.round(time * 30);

          const valSlice = [];
          for (let j = 0; j < valueSize; j++) {
            valSlice.push(threeTrack.values[i * valueSize + j]);
          }
          keyframes[frame] = valSlice;
        }

        parsedTracks.push({
          boneName,
          property,
          keyframes,
        });
      });

      const maxFrames = Math.round(clip.duration * 30);

      // Pre-populate empty tracks for finger bones if they exist in the scene graph
      const scene = get().activeClonedScene;
      if (scene) {
        scene.traverse((child: any) => {
          if ((child.isBone || child instanceof THREE.Bone) && /Hand(Thumb|Index|Middle|Ring|Pinky)_\d\d/i.test(child.name)) {
            // Rotation track
            const hasRot = parsedTracks.some(t => t.boneName === child.name && t.property === 'rotation');
            if (!hasRot) {
              parsedTracks.push({
                boneName: child.name,
                property: 'rotation',
                keyframes: {},
              });
            }
            // Position track
            const hasPos = parsedTracks.some(t => t.boneName === child.name && t.property === 'position');
            if (!hasPos) {
              parsedTracks.push({
                boneName: child.name,
                property: 'position',
                keyframes: {},
              });
            }
          }
        });
      }

      set({
        tracks: parsedTracks,
        maxFrames: maxFrames > 0 ? maxFrames : 60,
        currentFrame: 0,
      });
    },
    bakeAnimationToStore: (customClipName?: string) => {
      const state = get();
      const objId = state.animationTargetId;
      if (!objId) return;

      const obj = state.objects.find((o) => o.id === objId);
      const clipName = customClipName || obj?.activeAnimation || null;
      if (!clipName) return;

      bakeTracksToRegistry(objId, clipName, state.tracks);

      const newObjects = saveTracksToObjects(state, state.tracks, clipName);
      set((s) => ({
        ...syncSceneObjects(s, newObjects),
        animationVersion: s.animationVersion + 1,
      }));
    },
    renameAnimation: (objId, oldClipName, newClipName) => {
      if (!newClipName || !newClipName.trim() || oldClipName === newClipName) return;
      const newName = newClipName.trim();

      // 1. Update objects list in store
      const newObjects = get().objects.map((o) => {
        if (o.id === objId) {
          const custom = o.customAnimations || {};
          const updatedCustom = { ...custom };
          if (updatedCustom[oldClipName]) {
            updatedCustom[newName] = updatedCustom[oldClipName];
            delete updatedCustom[oldClipName];
          }

          const available = o.availableAnimations || [];
          const updatedAvailable = available.map(name => name === oldClipName ? newName : name);

          const isActive = o.activeAnimation === oldClipName;

          return {
            ...o,
            activeAnimation: isActive ? newName : o.activeAnimation,
            availableAnimations: updatedAvailable,
            customAnimations: updatedCustom,
          };
        }
        return o;
      });

      // 2. Update modelAnimations
      const currentModelAnims = get().modelAnimations[objId] || [];
      const updatedModelAnims = currentModelAnims.map((name: string) => name === oldClipName ? newName : name);

      // 3. Rename in loadedAnimationsRegistry
      const clips = loadedAnimationsRegistry[objId];
      if (clips) {
        const clip = clips.find(c => c.name === oldClipName);
        if (clip) {
          clip.name = newName;
        }
      }

      set((state) => ({
        ...syncSceneObjects(state, newObjects),
        modelAnimations: {
          ...state.modelAnimations,
          [objId]: updatedModelAnims,
        },
        animationVersion: state.animationVersion + 1,
      }));
    },
    deleteAnimation: (objId, clipName) => {
      let wasActive = false;

      // 1. Update objects list in store
      const newObjects = get().objects.map((o) => {
        if (o.id === objId) {
          const custom = o.customAnimations || {};
          const updatedCustom = { ...custom };
          delete updatedCustom[clipName];

          const available = o.availableAnimations || [];
          const updatedAvailable = available.filter(name => name !== clipName);

          wasActive = o.activeAnimation === clipName;

          return {
            ...o,
            activeAnimation: wasActive ? 'None' : o.activeAnimation,
            availableAnimations: updatedAvailable,
            customAnimations: updatedCustom,
          };
        }
        return o;
      });

      // 2. Update modelAnimations
      const currentModelAnims = get().modelAnimations[objId] || [];
      const updatedModelAnims = currentModelAnims.filter((name: string) => name !== clipName);

      // 3. Remove from loadedAnimationsRegistry
      const clips = loadedAnimationsRegistry[objId];
      if (clips) {
        loadedAnimationsRegistry[objId] = clips.filter(c => c.name !== clipName);
      }

      set((state) => ({
        ...syncSceneObjects(state, newObjects),
        modelAnimations: {
          ...state.modelAnimations,
          [objId]: updatedModelAnims,
        },
        tracks: wasActive ? [] : state.tracks,
        animationVersion: state.animationVersion + 1,
      }));
    },
    copyAnimationToTarget: (sourceObjId, targetObjId, clipName) => {
      const state = get();
      const sourceObj = state.objects.find((o) => o.id === sourceObjId);
      const targetObj = state.objects.find((o) => o.id === targetObjId);
      if (!sourceObj || !targetObj) return;

      // 1. Get the source clip from registry
      const sourceClips = loadedAnimationsRegistry[sourceObjId] || [];
      const sourceClip = sourceClips.find((c) => c.name === clipName);

      // 2. Resolve tracks
      let tracksToCopy: AnimationTrack[] = [];
      if (sourceObj.customAnimations?.[clipName]) {
        tracksToCopy = JSON.parse(JSON.stringify(sourceObj.customAnimations[clipName]));
      } else if (sourceClip) {
        // Convert registry tracks
        tracksToCopy = sourceClip.tracks.map((threeTrack) => {
          const parts = threeTrack.name.split('.');
          const boneName = parts[0];
          const threeProperty = parts[1];
          let property: 'position' | 'rotation' | 'scale' | 'morph' | 'expression';
          let propertySize = 3;

          if (threeProperty === 'quaternion') {
            property = 'rotation';
            propertySize = 4;
          } else if (threeProperty === 'position') {
            property = 'position';
            propertySize = 3;
          } else if (threeProperty === 'scale') {
            property = 'scale';
            propertySize = 3;
          } else {
            property = 'position';
            propertySize = 3;
          }

          const keyframes: Record<number, any> = {};
          for (let i = 0; i < threeTrack.times.length; i++) {
            const frame = Math.round(threeTrack.times[i] * 30);
            const startIndex = i * propertySize;
            const valueSlice = Array.from(threeTrack.values.slice(startIndex, startIndex + propertySize));
            keyframes[frame] = valueSlice;
          }

          return { boneName, property, keyframes };
        });
      }

      if (tracksToCopy.length === 0 && !sourceClip) {
        toast.error('Copy Failed', `Animation clip "${clipName}" not found.`);
        return;
      }

      // 3. Update loadedAnimationsRegistry for target
      if (!loadedAnimationsRegistry[targetObjId]) {
        loadedAnimationsRegistry[targetObjId] = [];
      }

      const targetClips = loadedAnimationsRegistry[targetObjId];
      const existingClipIdx = targetClips.findIndex((c) => c.name === clipName);

      // Clone or create a new Three.js AnimationClip
      let targetClip: THREE.AnimationClip;
      if (sourceClip) {
        targetClip = sourceClip.clone();
      } else {
        targetClip = new THREE.AnimationClip(clipName, -1, []);
      }

      if (existingClipIdx !== -1) {
        targetClips[existingClipIdx] = targetClip;
      } else {
        targetClips.push(targetClip);
      }

      // 4. Update tracks in registry
      bakeTracksToRegistry(targetObjId, clipName, tracksToCopy);

      // 5. Update target object's customAnimations and availableAnimations in state
      const updatedObjects = state.objects.map((o) => {
        if (o.id === targetObjId) {
          const available = o.availableAnimations || [];
          const updatedAvailable = available.includes(clipName) ? available : [...available, clipName];
          const custom = o.customAnimations || {};
          return {
            ...o,
            availableAnimations: updatedAvailable,
            customAnimations: {
              ...custom,
              [clipName]: tracksToCopy,
            },
          };
        }
        return o;
      });

      // 6. Update modelAnimations map in store
      const currentTargetAnims = state.modelAnimations[targetObjId] || [];
      const updatedTargetAnims = currentTargetAnims.includes(clipName)
        ? currentTargetAnims
        : [...currentTargetAnims, clipName];

      set((s) => ({
        ...syncSceneObjects(s, updatedObjects),
        modelAnimations: {
          ...s.modelAnimations,
          [targetObjId]: updatedTargetAnims,
        },
        animationVersion: s.animationVersion + 1,
      }));

      toast.success('Animation Copied', `Successfully copied "${clipName}" to "${targetObj.name}".`);
    },
    cloneActiveAnimation: () => {
      const state = get();
      const objId = state.animationTargetId;
      if (!objId) return null;

      const obj = state.objects.find((o) => o.id === objId);
      if (!obj) return null;

      const activeClipName = obj.activeAnimation;
      if (!activeClipName || activeClipName === 'None') return null;

      // Retrieve raw THREE.AnimationClip from registry
      const clips = loadedAnimationsRegistry[objId] || [];
      const clip = clips.find((c) => c.name === activeClipName);
      if (!clip) return null;

      // Use clone() to copy clip
      const clonedClip = clip.clone();
      const clonedName = `${activeClipName}_EDIT`;
      clonedClip.name = clonedName;

      // Add to loadedAnimationsRegistry
      loadedAnimationsRegistry[objId] = [...clips, clonedClip];

      // Add to availableAnimations and modelAnimations
      const originalAvailable = obj.availableAnimations || [];
      const updatedAvailable = originalAvailable.includes(clonedName)
        ? originalAvailable
        : [...originalAvailable, clonedName];

      const originalModelAnims = state.modelAnimations[objId] || [];
      const updatedModelAnims = originalModelAnims.includes(clonedName)
        ? originalModelAnims
        : [...originalModelAnims, clonedName];

      const updatedObjects = state.objects.map((o) => {
        if (o.id === objId) {
          return {
            ...o,
            availableAnimations: updatedAvailable,
            activeAnimation: clonedName,
          };
        }
        return o;
      });

      // Set the active animation and update availableAnimations
      set((s) => ({
        ...syncSceneObjects(s, updatedObjects),
        modelAnimations: {
          ...s.modelAnimations,
          [objId]: updatedModelAnims,
        },
      }));

      // Now load this clip to the timeline
      get().loadClipToTimeline(objId, clonedName);

      // Bake/save the initial tracks to customAnimations for safety
      get().bakeAnimationToStore(clonedName);

      return clonedName;
    },
    setObjectAnimations: (id, clipNames) => set((state) => ({
      modelAnimations: {
        ...state.modelAnimations,
        [id]: clipNames,
      },
    })),
  };
}
