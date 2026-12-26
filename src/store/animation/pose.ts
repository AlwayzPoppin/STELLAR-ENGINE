import * as THREE from 'three';
import { isLegacyBlairFingerRest } from '../../utils/blairFingerRepair';
import type { AnimationTrack } from '../types';
import { loadedAnimationsRegistry } from './registry';

export function isKnuckleBoneName(name: string): boolean {
  if (!name) return false;
  const lower = name.toLowerCase();
  if (
    lower.includes('socket') ||
    lower.includes('thumb') ||
    lower.includes('index') ||
    lower.includes('middle') ||
    lower.includes('ring') ||
    lower.includes('pinky')
  ) {
    return false;
  }
  return lower.includes('knuckle') || lower.includes('hand') || name === 'Bone_019' || name === 'Bone_024';
}

export function getSymmetricalBoneName(name: string): string | null {
  // Check prefixes (L_ / R_ / l_ / r_ / L- / R-)
  if (/^[Ll]_/.test(name)) {
    return name.replace(/^L/, 'R').replace(/^l/, 'r');
  }
  if (/^[Rr]_/.test(name)) {
    return name.replace(/^R/, 'L').replace(/^r/, 'l');
  }
  if (/^[Ll]-/.test(name)) {
    return name.replace(/^L/, 'R').replace(/^l/, 'r');
  }
  if (/^[Rr]-/.test(name)) {
    return name.replace(/^R/, 'L').replace(/^r/, 'l');
  }

  // Check suffixes (_L / _R / _l / _r / -L / -R / -l / -r)
  if (/[_-][Ll]$/.test(name)) {
    return name.replace(/L$/, 'R').replace(/l$/, 'r');
  }
  if (/[_-][Rr]$/.test(name)) {
    return name.replace(/R$/, 'L').replace(/r$/, 'l');
  }

  // Dot suffixes (.L / .R / .l / .r)
  if (/\.[Ll]$/.test(name)) {
    return name.replace(/L$/, 'R').replace(/l$/, 'r');
  }
  if (/\.[Rr]$/.test(name)) {
    return name.replace(/R$/, 'L').replace(/r$/, 'l');
  }

  // Word matches (case preserved: Left / Right or left / right)
  if (/left/i.test(name)) {
    return name.replace(/left/gi, (match) => {
      const isFirstUpper = match.charAt(0) === 'L';
      const isSecondUpper = match.charAt(1) === 'E';
      if (isFirstUpper) {
        return isSecondUpper ? 'RIGHT' : 'Right';
      }
      return 'right';
    });
  }
  if (/right/i.test(name)) {
    return name.replace(/right/gi, (match) => {
      const isFirstUpper = match.charAt(0) === 'R';
      const isSecondUpper = match.charAt(1) === 'I';
      if (isFirstUpper) {
        return isSecondUpper ? 'LEFT' : 'Left';
      }
      return 'left';
    });
  }

  return null;
}

export function updateKeyframeHelper(
  tracks: AnimationTrack[],
  boneName: string,
  property: 'position' | 'rotation' | 'scale',
  frame: number,
  value: any
): AnimationTrack[] {
  let found = false;
  const newTracks = tracks.map((track) => {
    if (track.boneName === boneName && track.property === property) {
      found = true;
      return {
        ...track,
        keyframes: {
          ...track.keyframes,
          [frame]: value,
        },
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
  return newTracks;
}

const interpolatedFramesCache = new WeakMap<object, { frameMap: Record<number, any>; frames: number[] }>();

function getNormalizedKeyframeData(keyframes: Record<number, any> | Array<{ frame: number; value: any }>) {
  if (!keyframes || typeof keyframes !== 'object') return null;

  let cached = interpolatedFramesCache.get(keyframes);
  if (cached) return cached;

  const frameMap: Record<number, any> = {};
  if (Array.isArray(keyframes)) {
    if (keyframes.length === 0) return null;
    for (const k of keyframes) {
      if (k && typeof k === 'object' && typeof k.frame === 'number') {
        frameMap[k.frame] = k.value;
      }
    }
  } else {
    Object.assign(frameMap, keyframes);
  }

  const frames = Object.keys(frameMap)
    .map(Number)
    .filter((f) => !isNaN(f))
    .sort((a, b) => a - b);

  if (frames.length === 0) return null;

  cached = { frameMap, frames };
  interpolatedFramesCache.set(keyframes, cached);
  return cached;
}

function getInterpolatedValueForFrame(
  keyframes: Record<number, any> | Array<{ frame: number; value: any }>,
  property: 'position' | 'rotation' | 'scale' | 'morph' | 'expression',
  currentFrame: number
) {
  const norm = getNormalizedKeyframeData(keyframes);
  if (!norm) return null;

  const { frameMap, frames } = norm;

  // Find prevFrame and nextFrame
  let prevFrame = frames[0];
  let nextFrame = frames[frames.length - 1];

  if (currentFrame <= prevFrame) {
    return frameMap[prevFrame];
  }
  if (currentFrame >= nextFrame) {
    return frameMap[nextFrame];
  }

  for (let i = 0; i < frames.length - 1; i++) {
    if (currentFrame >= frames[i] && currentFrame <= frames[i + 1]) {
      prevFrame = frames[i];
      nextFrame = frames[i + 1];
      break;
    }
  }

  if (prevFrame === nextFrame) {
    return frameMap[prevFrame];
  }

  const t = (currentFrame - prevFrame) / (nextFrame - prevFrame);

  if (property === 'rotation') {
    const valP = frameMap[prevFrame];
    const valN = frameMap[nextFrame];
    if (!valP || !valN) return valP || valN || null;
    const qPrev = new THREE.Quaternion().fromArray(valP);
    const qNext = new THREE.Quaternion().fromArray(valN);
    qPrev.slerp(qNext, t);
    return qPrev.toArray() as [number, number, number, number];
  } else if (property === 'morph' || property === 'expression') {
    const valPrev = Number(frameMap[prevFrame] ?? 0);
    const valNext = Number(frameMap[nextFrame] ?? 0);
    return valPrev + (valNext - valPrev) * t;
  } else {
    const valP = frameMap[prevFrame];
    const valN = frameMap[nextFrame];
    if (!valP || !valN) return valP || valN || null;
    const vPrev = new THREE.Vector3().fromArray(valP);
    const vNext = new THREE.Vector3().fromArray(valN);
    vPrev.lerp(vNext, t);
    return vPrev.toArray() as [number, number, number];
  }
}

/**
 * Automatically synchronizes live Three.js bone node transforms in activeClonedScene
 * from the current Zustand state (customRestPose and animated keyframe tracks at currentFrame).
 * Called on undo(), redo(), and state restorations to eliminate desync without manual rebinds.
 */
export function syncActiveClonedScenePose(state: any) {
  const scene = state.activeClonedScene;
  if (!scene) return;

  const objId = state.animationTargetId;
  const targetObj = objId ? state.objects?.find((o: any) => o.id === objId) : null;
  const customRestPose = targetObj?.customRestPose || state.customRestPose || {};
  const currentFrame = state.currentFrame ?? 0;
  const tracks = state.tracks || [];

  scene.traverse((child: any) => {
    if (child.isBone || child instanceof THREE.Bone) {
      const boneName = child.name;
      if (!boneName) return;

      // 1. Check custom rest pose default
      const rest = customRestPose[boneName];
      if (rest && !(scene.userData.blairFingerRepair && !targetObj?.fingerRigRepairVersion && isLegacyBlairFingerRest(boneName, rest))) {
        if (rest.position) child.position.set(rest.position[0], rest.position[1], rest.position[2]);
        if (rest.rotation) child.rotation.set(rest.rotation[0], rest.rotation[1], rest.rotation[2]);
        if (rest.scale) child.scale.set(rest.scale[0], rest.scale[1], rest.scale[2]);
      }

      // 2. Evaluate keyframe tracks at currentFrame
      const posTrack = tracks.find((t: any) => (t.boneName === boneName || t.boneId === boneName) && t.property === 'position');
      if (posTrack && posTrack.keyframes) {
        const val = getInterpolatedValueForFrame(posTrack.keyframes, 'position', currentFrame);
        if (val) {
          child.position.set(val[0], val[1], val[2]);
        }
      }

      const rotTrack = tracks.find((t: any) => (t.boneName === boneName || t.boneId === boneName) && t.property === 'rotation');
      if (rotTrack && rotTrack.keyframes) {
        const val = getInterpolatedValueForFrame(rotTrack.keyframes, 'rotation', currentFrame);
        if (val) {
          if (val.length === 4) {
            child.quaternion.set(val[0], val[1], val[2], val[3]);
          } else if (val.length === 3) {
            child.rotation.set(val[0], val[1], val[2]);
          }
        }
      }

      const scaleTrack = tracks.find((t: any) => (t.boneName === boneName || t.boneId === boneName) && t.property === 'scale');
      if (scaleTrack && scaleTrack.keyframes) {
        const val = getInterpolatedValueForFrame(scaleTrack.keyframes, 'scale', currentFrame);
        if (val) {
          child.scale.set(val[0], val[1], val[2]);
        }
      }

      child.updateMatrix();
      child.updateMatrixWorld(true);
    }
  });
}

export function getOriginalClipValue(
  objId: string,
  clipName: string | null | undefined,
  boneName: string,
  property: 'position' | 'rotation' | 'scale',
  frame: number,
  defaultPose: any
) {
  if (!clipName || clipName === 'None') {
    return defaultPose?.[boneName]?.[property] || null;
  }

  const clips = loadedAnimationsRegistry[objId];
  const clip = clips?.find((c) => c.name === clipName);
  if (!clip) {
    return defaultPose?.[boneName]?.[property] || null;
  }

  const targetTrackName = `${boneName}.${property === 'rotation' ? 'quaternion' : property}`;
  const track = clip.tracks.find((t) => {
    const name = t.name;
    const cleanName = name.includes('/') ? name.split('/').pop()! : name;
    return cleanName === targetTrackName || cleanName.replace('.rotation', '.quaternion') === targetTrackName;
  });

  if (!track) {
    return defaultPose?.[boneName]?.[property] || null;
  }

  const keyframes: Record<number, any> = {};
  const valueSize = property === 'rotation' ? 4 : 3;
  for (let i = 0; i < track.times.length; i++) {
    const time = track.times[i];
    const f = Math.round(time * 30);
    const valSlice = [];
    for (let j = 0; j < valueSize; j++) {
      valSlice.push(track.values[i * valueSize + j]);
    }
    keyframes[f] = valSlice;
  }

  return getInterpolatedValueForFrame(keyframes, property, frame);
}
