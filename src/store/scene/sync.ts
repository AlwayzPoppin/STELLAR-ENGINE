import type { SceneObject, EngineState } from '../types';
import { isAnimationTarget, targetChange } from '../animation/targets';

// --- Helper: sync both scenes map and flat objects ---
export const syncSceneObjects = (state: EngineState, newObjects: SceneObject[]) => ({
  ...(state.animationTargetId && !newObjects.some(o => o.id === state.animationTargetId && isAnimationTarget(o, newObjects))
    ? targetChange(state, null) : {}),
  objects: newObjects,
  scenes: {
    ...state.scenes,
    [state.activeSceneId]: {
      ...state.scenes[state.activeSceneId],
      objects: newObjects,
    },
  },
});
