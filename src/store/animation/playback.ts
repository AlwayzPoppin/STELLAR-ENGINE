import { readPreviewFrame, seekPreviewFrame } from '../../utils/editorAnimationPlayback';
import type { EngineState } from '../types';
import { syncActiveClonedScenePose } from './pose';
import { targetChange } from './targets';
import type { SliceContext } from '../context';

type PlaybackSlice = Pick<EngineState,
  | 'facialFocusMode' | 'setFacialFocusMode' | 'animationTargetId' | 'defaultRestPoses'
  | 'setDefaultRestPose' | 'animationVersion' | 'animationMode' | 'timelineOwner'
  | 'timelineDrafts' | 'setAnimationTargetId' | 'currentFrame' | 'setCurrentFrame'
  | 'maxFrames' | 'setMaxFrames' | 'isPlayingAnimation' | 'hierarchyAnimationPreview'
  | 'toggleHierarchyAnimationPreview' | 'stopHierarchyAnimationPreview' | 'setIsPlayingAnimation' | 'loopMode'
  | 'setLoopMode' | 'alternatingIdles' | 'setAlternatingIdles'
>;

export function createPlaybackSlice({ set, get }: SliceContext): PlaybackSlice {
  return {
    facialFocusMode: false,
    setFacialFocusMode: (mode) => set({ facialFocusMode: mode }),
    animationTargetId: null,
    defaultRestPoses: {},
    setDefaultRestPose: (objId, pose) => set((state) => ({
      defaultRestPoses: { ...state.defaultRestPoses, [objId]: pose }
    })),
    animationVersion: 0,
    animationMode: 'animate',
    timelineOwner: null,
    timelineDrafts: {},
    setAnimationTargetId: (id) =>
      set(state => {
        const change = targetChange(state, id);
        const target = change.animationTargetId === undefined ? state.animationTargetId : change.animationTargetId;
        return { ...change, selectedIds: target ? [target] : [] };
      }),
    currentFrame: 0,
    setCurrentFrame: (frame) => {
      const state = get();
      const clip = state.objects.find(object => object.id === state.animationTargetId)?.activeAnimation ?? null;
      seekPreviewFrame(state.animationTargetId, clip, frame);
      set({ currentFrame: frame });
      if (!get().isPlaying && !get().isPlayingAnimation) {
        syncActiveClonedScenePose(get());
      }
    },
    maxFrames: 60,
    setMaxFrames: (max) => set({ maxFrames: max }),
    isPlayingAnimation: false,
    hierarchyAnimationPreview: null,
    toggleHierarchyAnimationPreview: (objectId, clipName) => {
      if (get().isPlaying || !get().objects.some(object => object.id === objectId)) return;
      get().setIsPlayingAnimation(false);
      set(state => ({ hierarchyAnimationPreview: state.hierarchyAnimationPreview?.objectId === objectId && state.hierarchyAnimationPreview.clipName === clipName
        ? null : { objectId, clipName } }));
    },
    stopHierarchyAnimationPreview: () => set({ hierarchyAnimationPreview: null }),
    setIsPlayingAnimation: (playing) => set((state) => {
      const updates: any = { isPlayingAnimation: playing };
      if (!playing) {
        const clip = state.objects.find(object => object.id === state.animationTargetId)?.activeAnimation ?? null;
        updates.currentFrame = readPreviewFrame(state.animationTargetId, clip, state.currentFrame);
      }
      return updates;
    }),
    loopMode: 'repeat',
    setLoopMode: (mode) => set({ loopMode: mode }),
    alternatingIdles: true,
    setAlternatingIdles: (val) => set({ alternatingIdles: val }),
  };
}
