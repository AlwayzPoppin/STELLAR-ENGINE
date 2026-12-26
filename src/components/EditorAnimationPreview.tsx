import { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { loadedAnimationsRegistry, useStore } from '../store/useStore';
import {
  advancePreviewFrame,
  clipFromEditorTracks,
  EditorPreviewPlayer,
  readPreviewFrame,
  seekPreviewFrame,
} from '../utils/editorAnimationPlayback';

export default function EditorAnimationPreview() {
  const player = useRef<EditorPreviewPlayer | null>(null);
  const selection = useRef<{ target: string; name: string; source: unknown; tracks: unknown; version: number } | null>(
    null,
  );
  useEffect(
    () => () => {
      player.current?.dispose();
    },
    [],
  );

  useFrame(({ scene }, delta) => {
    const state = useStore.getState();
    // Test Mode's model mixers retain ownership while simulation runs.
    if (state.isPlaying || state.hierarchyAnimationPreview) {
      player.current?.dispose(); player.current = null; selection.current = null;
      return;
    }
    const root = state.activeClonedScene;
    const target = state.animationTargetId;
    const object = state.objects.find((object) => object.id === target);
    if (state.workspaceMode !== 'animation' || !root || !object || (root.userData.id && root.userData.id !== target)) {
      player.current?.dispose();
      player.current = null;
      selection.current = null;
      return;
    }
    if (player.current?.root !== root) {
      player.current?.dispose();
      player.current = new EditorPreviewPlayer(root);
      selection.current = null;
      seekPreviewFrame(target, object.activeAnimation, state.currentFrame);
    }
    const name = object.activeAnimation;
    const source = loadedAnimationsRegistry[object.id]?.find((clip) => clip.name === name);
    const custom = name ? object.customAnimations?.[name] : null;
    const previous = selection.current;
    if (
      !previous ||
      previous.target !== target ||
      previous.name !== name ||
      previous.source !== source ||
      previous.tracks !== state.tracks ||
      previous.version !== state.animationVersion
    ) {
      const clip =
        name && name !== 'None'
          ? custom
            ? clipFromEditorTracks(name, state.tracks.length ? state.tracks : custom, state.maxFrames / 30)
            : source
          : null;
      player.current.select(clip ?? null);
      selection.current = { target, name, source, tracks: state.tracks, version: state.animationVersion };
    }
    const active = player.current;
    if (!active.action || !(active.clip.duration > 0)) {
      if (state.isPlayingAnimation) state.setIsPlayingAnimation(false);
      return;
    }
    const config = object.animationConfigs?.[name];
    const speed = Number.isFinite(config?.timeScale) ? config.timeScale : 1;
    const end = state.maxFrames > 0 ? state.maxFrames : active.clip.duration * 30;
    let frame = readPreviewFrame(target, name, state.currentFrame);
    if (state.isPlayingAnimation && !state.isSkeletonUnbound) {
      const next = advancePreviewFrame(frame, delta, speed, end, state.loopMode === 'repeat');
      frame = next.frame;
      seekPreviewFrame(target, name, frame);
      (window as any).updatePlayheadTransient?.(frame);
      if (next.finished) state.setIsPlayingAnimation(false);
    }
    if (!state.isSkeletonUnbound) active.evaluate(frame);
    // Opt-in diagnostic state, never noisy per-frame console logging.
    if ((window as any).__STELLAR_ANIMATION_DEBUG__) {
      scene.userData.editorAnimationPreview = {
        target,
        clip: name,
        playing: state.isPlayingAnimation,
        speed,
        frame,
        time: active.action.time,
        duration: active.clip.duration,
        updates: active.updates,
        mixer: active.mixer,
        action: active.action,
      };
    }
  });
  return null;
}
