import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { temporal } from 'zundo';
import type { EngineState } from './types';
import { loadedAnimationsRegistry } from './animation/registry';
import { createProjectLifecycle } from './project/lifecycle';
import type { SliceContext } from './context';
import { createObjectsSlice } from './scene/objects';
import { createScenesSlice } from './scene/scenes';
import { createTransformsSlice } from './scene/transforms';
import { createToolsSlice } from './editor/tools';
import { createLightingSlice } from './environment/lighting';
import { createFoliageSlice } from './environment/foliage';
import { createLibrarySlice } from './assets/library';
import { createSettingsSlice } from './preferences/settings';
import { createRuntimeSlice } from './gameplay/runtime';
import { createWorkspaceSlice } from './editor/workspace';
import { createEventsSlice } from './gameplay/events';
import { createPlaybackSlice } from './animation/playback';
import { createTimelineSlice } from './animation/timeline';
import { createRigSlice } from './animation/rig';
import { createFaceSlice } from './animation/face';
import { createEyesSlice } from './animation/eyes';
import { createClipsSlice } from './animation/clips';
import { createSelectionSlice } from './selection/selection';
import { createScriptsSlice } from './scripting/scripts';
import { createActionsSlice } from './project/actions';

import { workspacePersistence } from './project/persistence';
import { subscribeToWorkspace } from './project/subscriptions';

export type * from './types';
export { loadedAnimationsRegistry, bakeTracksToRegistry, saveTracksToObjects } from './animation/registry';
export { isKnuckleBoneName, getSymmetricalBoneName, syncActiveClonedScenePose } from './animation/pose';
export { computeObjectBounds, isDescendantOf, getWorldPositionOfObject, getTerrainWorldHeightAt, getSceneTerrainHeightAt } from './scene/geometry';
export { isAnimationTarget, animationTarget } from './animation/targets';
export { idbWorkspaceEngine } from './project/storage';

// Project actions run after creation and use the public middleware-wrapped API.
const context: SliceContext = {
  get: () => useStore.getState(),
  set: (update) => useStore.setState(update),
  initial: () => useStore.getInitialState(),
  history: () => useStore.temporal,
};
const lifecycle = createProjectLifecycle(context);
export const { switchProject } = lifecycle;

export const useStore = create<EngineState>()(
  persist(
    temporal(
      (set, get) => {
        const shared = { ...context, set, get };
        return {
          ...createObjectsSlice(shared),
          ...createScenesSlice(shared),
          ...createTransformsSlice(shared),
          ...createToolsSlice(shared),
          ...createLightingSlice(shared),
          ...createFoliageSlice(shared),
          ...createLibrarySlice(shared),
          ...createSettingsSlice(shared),
          ...createRuntimeSlice(shared),
          ...createWorkspaceSlice(shared),
          ...createEventsSlice(shared),
          ...createPlaybackSlice(shared),
          ...createTimelineSlice(shared),
          ...createRigSlice(shared),
          ...createFaceSlice(shared),
          ...createEyesSlice(shared),
          ...createClipsSlice(shared),
          ...createSelectionSlice(shared),
          ...createScriptsSlice(shared),
          ...createActionsSlice(shared, lifecycle),
        };
      },
      {
        partialize: (state) => ({ objects: state.objects, environment: state.environment, gameplaySettings: state.gameplaySettings,
          tracks: state.tracks, timelineOwner: state.timelineOwner, timelineDrafts: state.timelineDrafts, maxFrames: state.maxFrames }),
        equality: (a, b) => a.objects === b.objects && a.environment === b.environment && a.gameplaySettings === b.gameplaySettings &&
          (a.timelineOwner !== b.timelineOwner || a.tracks === b.tracks),
        limit: 15,
      },
    ),
    workspacePersistence(context),
  ),
);

subscribeToWorkspace(useStore);

if (typeof window !== 'undefined') {
  (window as any).useStore = useStore;
  (window as any).loadedAnimationsRegistry = loadedAnimationsRegistry;
}
