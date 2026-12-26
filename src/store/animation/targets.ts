import type { FacialWizardState, SceneObject, EngineState } from '../types';
import { isDescendantOf } from '../scene/geometry';

export const initialWizard: FacialWizardState = {
  active: false,
  currentStepIndex: 0,
  placedLandmarks: {},
  symmetryMode: true,
  targetObjectId: null,
};

export function resetAnimationSession() {
  return {
    timelineOwner: null, timelineDrafts: {}, animationMode: 'animate' as const,
    animationTargetId: null, activeClonedScene: null, activeSkeleton: [], selectedBoneId: null,
    isPlayingAnimation: false, activeTool: 'select' as const, tracks: [], currentFrame: 0,
    facialFocusMode: false, isSkeletonUnbound: false,
  };
}

export function isAnimationTarget(obj: SceneObject, objects: SceneObject[]) {
  if (!['mesh', 'gltf', 'fbx', 'obj', 'model', 'csg'].includes(obj.type)) return false;
  if (obj.id === 'obj_3' || obj.heightData || obj.userData?.isFacialMarker ||
      obj.id.startsWith('obj_sun') || obj.id.startsWith('obj_moon') ||
      (obj.geometry === 'plane' && obj.name === 'Ground Plane')) return false;
  return !obj.parentId || !isDescendantOf(obj.id, 'asset_vault', objects);
}

export function animationTarget(state: EngineState) {
  const obj = state.objects.find(o => o.id === state.animationTargetId);
  return obj && isAnimationTarget(obj, state.objects) ? obj : null;
}

// Keep unsaved timelines separate when switching models, including unnamed rig tracks.
export function targetChange(state: EngineState, id: string | null): Partial<EngineState> {
  const obj = id && state.objects.find(o => o.id === id);
  const target = obj && isAnimationTarget(obj, state.objects) ? obj : null;
  const next = target?.id ?? null;
  if (state.animationTargetId === next && state.timelineOwner === next) return {};
  const owner = state.timelineOwner ?? state.animationTargetId;
  const drafts = { ...state.timelineDrafts };
  if (owner && owner !== next) {
    drafts[owner] = { tracks: state.tracks, maxFrames: state.maxFrames,
      clip: state.objects.find(o => o.id === owner)?.activeAnimation };
  }
  const draft = next ? drafts[next] : undefined;
  if (next) delete drafts[next];
  const restore = draft && draft.clip === target?.activeAnimation ? draft : undefined;
  return {
    animationTargetId: next, timelineOwner: next, timelineDrafts: drafts,
    animationMode: 'animate', activeTool: 'select', selectedBoneId: null,
    activeClonedScene: null, activeSkeleton: [], isPlayingAnimation: false,
    hierarchyAnimationPreview: null, facialFocusMode: false, isSkeletonUnbound: false,
    facialWizardState: initialWizard,
    currentFrame: 0,
    ...(owner === next || (!owner && !Object.keys(drafts).length && state.tracks.length) ? {} : { tracks: restore?.tracks ?? [], maxFrames: restore?.maxFrames ?? 60 }),
  };
}
