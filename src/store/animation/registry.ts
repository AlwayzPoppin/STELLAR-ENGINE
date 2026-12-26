import * as THREE from 'three';
import type { AnimationTrack } from '../types';

export const loadedAnimationsRegistry: Record<string, THREE.AnimationClip[]> = {};

export const bakeTracksToRegistry = (objId: string | null, clipName: string | null, tracks: AnimationTrack[]) => {
  if (!objId || !clipName) return;

  const clips = loadedAnimationsRegistry[objId];
  const clip = clips?.find((c) => c.name === clipName);
  if (!clip) return;

  const newThreeTracks: THREE.KeyframeTrack[] = [];

  tracks.forEach((track) => {
    const frameNumbers = Object.keys(track.keyframes)
      .map(Number)
      .sort((a, b) => a - b);
    if (frameNumbers.length === 0) return;

    const times = new Float32Array(frameNumbers.map((f) => f / 30));
    const propertySize = track.property === 'rotation' ? 4 : 3;
    const values = new Float32Array(frameNumbers.length * propertySize);

    frameNumbers.forEach((f, index) => {
      const val = track.keyframes[f];
      for (let j = 0; j < propertySize; j++) {
        values[index * propertySize + j] = val[j] !== undefined ? val[j] : 0;
      }
    });

    const trackName = `${track.boneName}.${track.property === 'rotation' ? 'quaternion' : track.property}`;

    let newTrack: THREE.KeyframeTrack;
    if (track.property === 'rotation') {
      newTrack = new THREE.QuaternionKeyframeTrack(trackName, times as any, values as any);
    } else {
      newTrack = new THREE.VectorKeyframeTrack(trackName, times as any, values as any);
    }

    newThreeTracks.push(newTrack);
  });

  clip.tracks = newThreeTracks;

  let maxTime = 0.01;
  newThreeTracks.forEach((t) => {
    if (t.times.length > 0) {
      maxTime = Math.max(maxTime, t.times[t.times.length - 1]);
    }
  });
  clip.duration = maxTime;
};

export const saveTracksToObjects = (state: any, newTracks: AnimationTrack[], overrideClipName?: string) => {
  const objId = state.animationTargetId;
  if (!objId) return state.objects;

  const obj = state.objects.find((o: any) => o.id === objId);
  if (!obj) return state.objects;

  const clipName = overrideClipName || obj.activeAnimation || null;
  if (!clipName) return state.objects;

  const customAnimations = obj.customAnimations || {};
  const updatedCustom = {
    ...customAnimations,
    [clipName]: newTracks,
  };

  const newObjects = state.objects.map((o: any) => {
    if (o.id === objId) {
      const availableAnims = o.availableAnimations || [];
      const updatedAvailable = availableAnims.includes(clipName)
        ? availableAnims
        : [...availableAnims, clipName];

      return {
        ...o,
        activeAnimation: clipName,
        availableAnimations: updatedAvailable,
        customAnimations: updatedCustom,
      };
    }
    return o;
  });

  return newObjects;
};
