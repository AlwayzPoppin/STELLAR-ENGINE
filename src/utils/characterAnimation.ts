import * as THREE from 'three';
import type { SceneObject } from '../store/useStore';
import { autoMapLocomotion } from './animationAutoMapper';

export function resolveCharacterClip(object: SceneObject | undefined, role: string, clips: THREE.AnimationClip[]) {
  const named = (name: string | null | undefined) => clips.find((clip) => clip.name === name) ?? null;
  const map = object?.animationMap;
  const base = object?.baseLocomotion;
  const auto = autoMapLocomotion(clips.map((clip) => clip.name));
  const idle = named(map?.idle) ?? named(base?.idle) ?? named(auto.idle);
  switch (role) {
    case 'idle':
      return idle;
    case 'walk':
      return named(map?.walk_fwd) ?? named(base?.walk) ?? named(auto.walk) ?? idle;
    case 'sprint':
      return (
        named(map?.run_fwd) ??
        named(base?.run) ??
        named(auto.run) ??
        named(map?.walk_fwd) ??
        named(base?.walk) ??
        named(auto.walk) ??
        idle
      );
    case 'jump':
      return named(map?.jump) ?? named(base?.jump) ?? named(auto.jump) ?? idle;
    case 'fall':
      return resolveFallClip(object, clips) ?? idle;
    case 'land':
      return resolveLandingClip(object, clips) ?? idle;
    case 'crouch':
      return named(map?.crouch_idle) ?? clips.find((clip) => /crouch.*(idle|stand)|(?:idle|stand).*crouch/i.test(clip.name)) ?? idle;
    case 'crouch_walk':
      return named(map?.crouch_walk) ?? clips.find((clip) => /crouch.*(walk|move)|(?:walk|move).*crouch/i.test(clip.name)) ??
        named(map?.crouch_idle) ?? idle;
    case 'dash':
      return named(map?.dash) ?? named(map?.dodge) ?? clips.find((clip) => /(dash|dodge)/i.test(clip.name)) ?? idle;
    case 'climb':
      return named(map?.climb) ?? named(map?.vault) ?? clips.find((clip) => /(climb|mantle|vault)/i.test(clip.name)) ?? idle;
    default:
      return named(role) ?? idle;
  }
}

export function resolveFallClip(object: SceneObject | undefined, clips: THREE.AnimationClip[]) {
  const named = (name?: string | null) => clips.find((clip) => clip.name === name) ?? null;
  return (
    named(object?.animationMap?.fall) ??
    named(object?.baseLocomotion?.fall) ??
    named(autoMapLocomotion(clips.map((clip) => clip.name)).fall)
  );
}

export function resolveLandingClip(object: SceneObject | undefined, clips: THREE.AnimationClip[]) {
  const configured = object?.animationMap?.land ?? object?.baseLocomotion?.land;
  return (
    clips.find((clip) => clip.name === configured) ??
    clips.find((clip) => /^(land(ing)?|jump[_ -]land(ing)?)([_ -]\d+)?$/i.test(clip.name)) ??
    null
  );
}

export function characterMovementRole({
  grounded,
  verticalSpeed,
  horizontalSpeed,
  input,
  sprint,
  climbing,
  dashing,
  swimming,
  crouching,
}: {
  grounded: boolean;
  verticalSpeed: number;
  horizontalSpeed: number;
  input: boolean;
  sprint: boolean;
  climbing?: boolean;
  dashing?: boolean;
  swimming?: boolean;
  crouching?: boolean;
}) {
  if (climbing) return 'climb';
  if (dashing) return 'dash';
  if (!grounded && !swimming) return verticalSpeed > 0.1 ? 'jump' : 'fall';
  if (crouching) return input && horizontalSpeed > 0.1 ? 'crouch_walk' : 'crouch';
  // Gravity, blocked input and external horizontal pushes are not locomotion intent.
  return input && horizontalSpeed > 0.1 ? (sprint ? 'sprint' : 'walk') : 'idle';
}

export function modelOrientationOffset(object?: SceneObject, imported?: Record<string, any>) {
  const explicit = object?.characterActions?.orientationOffset;
  if (typeof explicit === 'number' && Number.isFinite(explicit)) return explicit;
  const metadata = { ...imported, ...object?.userData };
  if (typeof metadata.orientationOffset === 'number' && Number.isFinite(metadata.orientationOffset))
    return metadata.orientationOffset;
  const axis = String(metadata.forwardAxis ?? metadata.modelForwardAxis ?? '-Z').toUpperCase();
  // The original Stellar controller used -Z-facing models. +Z heading belongs to
  // the controller; this correction belongs to the visual child only.
  return ({ '+Z': 0, Z: 0, '-Z': 180, '+X': -90, X: -90, '-X': 90 } as Record<string, number>)[axis] ?? 180;
}

export function captureModelPose(root: THREE.Object3D) {
  const nodes: {
    node: THREE.Object3D;
    position: THREE.Vector3;
    quaternion: THREE.Quaternion;
    scale: THREE.Vector3;
    morphs?: number[];
  }[] = [];
  root.traverse((node) =>
    nodes.push({
      node,
      position: node.position.clone(),
      quaternion: node.quaternion.clone(),
      scale: node.scale.clone(),
      morphs: (node as THREE.Mesh).morphTargetInfluences?.slice(),
    }),
  );
  return () => {
    for (const { node, position, quaternion, scale, morphs } of nodes) {
      node.position.copy(position);
      node.quaternion.copy(quaternion);
      node.scale.copy(scale);
      if (morphs) (node as THREE.Mesh).morphTargetInfluences = morphs.slice();
    }
    root.updateMatrixWorld(true);
  };
}

// One mixer per rendered model. Runtime and hierarchy preview share its lifecycle,
// but never share an active action across a mode transition.
export class ModelAnimationPlayer {
  readonly mixer: THREE.AnimationMixer;
  action: THREE.AnimationAction | null = null;
  mode = '';
  name: string | null = null;
  private restore: (() => void) | null = null;
  private source: THREE.AnimationClip | null = null;
  private event = 0;
  private retiring: { action: THREE.AnimationAction; remaining: number } | null = null;
  constructor(readonly root: THREE.Object3D) {
    this.mixer = new THREE.AnimationMixer(root);
  }
  select(mode: string, clip: THREE.AnimationClip | null, speed = 1, loop = true, blend = 0, event = 0) {
    if (this.mode === mode && this.source === clip && this.event === event) {
      this.action?.setEffectiveTimeScale(speed);
      const desiredLoop = loop ? THREE.LoopRepeat : THREE.LoopOnce;
      if (this.action && this.action.loop !== desiredLoop) {
        this.action.setLoop(desiredLoop, loop ? Infinity : 1);
        this.action.clampWhenFinished = !loop;
        if (loop) this.action.paused = false;
      }
      return;
    }
    const canBlend = mode === 'runtime' && this.mode === mode && this.action && clip && blend > 0;
    if (canBlend) {
      this.releaseRetiring();
      this.retiring = { action: this.action!, remaining: blend };
    } else this.stop();
    this.mode = mode;
    this.source = clip;
    this.name = clip?.name ?? null;
    this.event = event;
    if (!clip || !(clip.duration > 0)) return;
    this.restore ??= captureModelPose(this.root);
    this.action = this.mixer.clipAction(clip.clone());
    this.action.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1);
    this.action.clampWhenFinished = !loop;
    this.action.setEffectiveTimeScale(speed).setEffectiveWeight(1).play();
    if (this.retiring) this.action.crossFadeFrom(this.retiring.action, blend, false);
  }
  update(delta: number) {
    const elapsed = Math.max(0, delta);
    this.mixer.update(elapsed);
    if (this.retiring && (this.retiring.remaining -= elapsed) <= 0) this.releaseRetiring();
  }
  private releaseRetiring() {
    if (!this.retiring) return;
    const action = this.retiring.action;
    action.stop();
    this.mixer.uncacheAction(action.getClip(), this.root);
    this.retiring = null;
  }
  stop() {
    this.releaseRetiring();
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.root);
    this.restore?.();
    this.restore = null;
    this.action = null;
    this.source = null;
    this.name = null;
    this.mode = '';
  }
  dispose() {
    this.stop();
  }
}
