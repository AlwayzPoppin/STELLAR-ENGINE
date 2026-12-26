import * as THREE from 'three';
import type { AnimationTrack } from '../store/useStore';

// Transient preview time is published to the timeline without per-frame autosaves.
const transport = { target: null as string | null, clip: null as string | null, frame: 0 };
export function seekPreviewFrame(target: string | null, clip: string | null, frame: number) {
  Object.assign(transport, { target, clip, frame });
}
export function readPreviewFrame(target: string | null, clip: string | null, fallback: number) {
  return transport.target === target && transport.clip === clip ? transport.frame : fallback;
}

export function advancePreviewFrame(frame: number, delta: number, speed: number, end: number, repeat: boolean) {
  const next = frame + Math.max(0, delta) * 30 * speed;
  if (!(end > 0) || !Number.isFinite(next)) return { frame: 0, finished: true };
  if (repeat && (next > end || next < 0)) return { frame: ((next % end) + end) % end, finished: false };
  return { frame: Math.max(0, Math.min(end, next)), finished: !repeat && speed !== 0 && (next >= end || next <= 0) };
}

export function clipFromEditorTracks(name: string, tracks: AnimationTrack[], duration: number) {
  const result: THREE.KeyframeTrack[] = [];
  for (const track of tracks) {
    const frames = Object.keys(track.keyframes)
      .map(Number)
      .filter(Number.isFinite)
      .sort((a, b) => a - b);
    if (!frames.length) continue;
    const times = frames.map((frame) => frame / 30);
    if (track.property === 'rotation') {
      const values = frames.flatMap((frame) => {
        const value = track.keyframes[frame];
        return value.length === 4
          ? value
          : new THREE.Quaternion().setFromEuler(new THREE.Euler(...(value as [number, number, number]))).toArray();
      });
      result.push(new THREE.QuaternionKeyframeTrack(`${track.boneName}.quaternion`, times, values));
    } else if (track.property === 'position' || track.property === 'scale') {
      result.push(
        new THREE.VectorKeyframeTrack(
          `${track.boneName}.${track.property}`,
          times,
          frames.flatMap((frame) => track.keyframes[frame]),
        ),
      );
    }
  }
  return new THREE.AnimationClip(name, duration, result);
}

// A single owner per selected target, reused across Play/Pause and clip changes.
export class EditorPreviewPlayer {
  readonly mixer: THREE.AnimationMixer;
  action: THREE.AnimationAction | null = null;
  clip: THREE.AnimationClip | null = null;
  updates = 0;
  constructor(readonly root: THREE.Object3D) {
    this.mixer = new THREE.AnimationMixer(root);
  }
  select(clip: THREE.AnimationClip | null) {
    this.mixer.stopAllAction();
    if (this.clip) this.mixer.uncacheClip(this.clip);
    this.clip = clip?.clone() ?? null;
    this.action = this.clip ? this.mixer.clipAction(this.clip) : null;
    if (this.action) {
      this.action.setLoop(THREE.LoopOnce, 1);
      this.action.clampWhenFinished = true;
      this.action.play();
    }
  }
  evaluate(frame: number) {
    if (!this.action) return;
    this.action.enabled = true;
    this.action.paused = false;
    this.action.setEffectiveWeight(1);
    this.action.setEffectiveTimeScale(1);
    this.mixer.setTime(frame / 30);
    this.root.updateMatrixWorld(true);
    this.updates++;
  }
  dispose() {
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.root);
  }
}
