import { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { loadedAnimationsRegistry, useStore } from '../store/useStore';
import {
  ModelAnimationPlayer,
  resolveCharacterClip,
  resolveFallClip,
  modelOrientationOffset,
} from '../utils/characterAnimation';
import { clipFromEditorTracks } from '../utils/editorAnimationPlayback';
import { airborneHoldClip, physicsAirborneClip, type MotionReference } from '../utils/characterAirbornePlayback';
import { playerLocomotionAnimationRate } from '../utils/playerMovement';

export function useModelAnimationPlayback(
  root: THREE.Object3D,
  clips: THREE.AnimationClip[],
  objId?: string,
  isPlayer?: boolean,
) {
  const player = useRef<ModelAnimationPlayer | null>(null);
  const customClip = useRef<{ tracks: unknown; name: string; clip: THREE.AnimationClip } | null>(null);
  const airborneCopies = useRef(new Map<THREE.AnimationClip, THREE.AnimationClip>());
  const heldPoses = useRef(new Map<THREE.AnimationClip, THREE.AnimationClip>());
  const motionReference = useRef<MotionReference>(new Map());
  useEffect(() => {
    const active = new ModelAnimationPlayer(root);
    player.current = active;
    airborneCopies.current.clear();
    heldPoses.current.clear();
    // Cache only clips actually needed, always against the authored pose.
    motionReference.current.clear();
    root.traverse((node) =>
      motionReference.current.set(node, { position: node.position.clone(), quaternion: node.quaternion.clone() }),
    );
    if (objId && clips.length) {
      loadedAnimationsRegistry[objId] = clips;
      const object = useStore.getState().objects.find((object) => object.id === objId);
      if (object && !object.availableAnimations?.length)
        useStore.getState().updateObject(objId, { availableAnimations: clips.map((clip) => clip.name) });
    }
    return () => {
      active.dispose();
      if (player.current === active) player.current = null;
    };
  }, [root, clips, objId]);

  useFrame(({ scene }, delta) => {
    const state = useStore.getState(),
      active = player.current;
    if (!active) return;
    const object = state.objects.find((object) => object.id === objId);
    if (isPlayer && root.parent?.name === objId) {
      const correction = modelOrientationOffset(object, root.userData) * THREE.MathUtils.DEG2RAD;
      root.parent.rotation.y = (state.isPlaying ? 0 : (object?.rotation[1] ?? 0)) + correction;
    }
    const preview =
      !state.isPlaying && state.hierarchyAnimationPreview?.objectId === objId ? state.hierarchyAnimationPreview : null;
    let mode = '',
      clip: THREE.AnimationClip | null = null,
      speed = 1,
      loop = true;
    if (state.isPlaying) {
      mode = 'runtime';
      clip = isPlayer ? resolveCharacterClip(object, state.playerAnimationState, clips) : (clips[0] ?? null);
      if (isPlayer && state.playerAnimationState === 'fall') {
        const fall = resolveFallClip(object, clips);
        if (!fall) {
          const jump = resolveCharacterClip(object, 'jump', clips);
          // Only a real jump clip supplies an airborne fallback, never locomotion.
          if (jump && jump !== resolveCharacterClip(object, 'idle', clips)) {
            if (!heldPoses.current.has(jump))
              heldPoses.current.set(jump, airborneHoldClip(root, jump, motionReference.current));
            clip = heldPoses.current.get(jump)!;
          }
        }
      }
      const config = clip && object?.animationConfigs?.[clip.name];
      speed = config?.timeScale ?? 1;
      if (isPlayer) {
        speed *= playerLocomotionAnimationRate(
          state.playerAnimationState,
          object?.walkSpeed,
          object?.runSpeed,
        );
      }
      loop = config?.loop ?? (!isPlayer || !['jump', 'fall', 'dash', 'climb'].includes(state.playerAnimationState));
      if (isPlayer && ['jump', 'fall', 'land', 'dash', 'climb'].includes(state.playerAnimationState)) {
        if (clip && !Array.from(heldPoses.current.values()).includes(clip)) {
          if (!airborneCopies.current.has(clip))
            airborneCopies.current.set(clip, physicsAirborneClip(root, clip, motionReference.current));
          clip = airborneCopies.current.get(clip)!;
        }
        // Takeoff and landing are events; configured fall may loop or hold its final pose.
        if (state.playerAnimationState !== 'fall') loop = false;
      }
    } else if (preview) {
      mode = 'hierarchy';
      const tracks = object?.customAnimations?.[preview.clipName];
      if (tracks) {
        if (customClip.current?.tracks !== tracks || customClip.current.name !== preview.clipName) {
          const end = Math.max(1, ...tracks.flatMap((track) => Object.keys(track.keyframes).map(Number)));
          customClip.current = {
            tracks,
            name: preview.clipName,
            clip: clipFromEditorTracks(preview.clipName, tracks, end / 30),
          };
        }
        clip = customClip.current.clip;
      } else clip = loadedAnimationsRegistry[objId!]?.find((clip) => clip.name === preview.clipName) ?? null;
      speed = object?.animationConfigs?.[preview.clipName]?.timeScale ?? 1;
      loop = object?.animationConfigs?.[preview.clipName]?.loop ?? true;
    }
    const blend = isPlayer && mode === 'runtime' ? (state.playerAnimationState === 'jump' ? 0.07 : 0.12) : 0;
    active.select(
      mode,
      clip,
      Number.isFinite(speed) ? speed : 1,
      loop,
      blend,
      mode === 'runtime' && isPlayer ? state.playerAnimationEvent : 0,
    );
    if ((mode === 'runtime' && !state.isPaused) || mode === 'hierarchy') active.update(delta);
    if (preview && !clip) state.stopHierarchyAnimationPreview();
    if ((window as any).__STELLAR_ANIMATION_DEBUG__) {
      scene.userData.modelAnimations ??= {};
      scene.userData.modelAnimations[objId!] = {
        mode,
        clip: active.name,
        role: isPlayer ? state.playerAnimationState : null,
        time: active.action?.time ?? 0,
        weight: active.action?.getEffectiveWeight() ?? 0,
        speed: active.action?.getEffectiveTimeScale() ?? 0,
        mixer: active.mixer,
        root,
      };
    }
  });
}
