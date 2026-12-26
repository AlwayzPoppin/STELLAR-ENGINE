import { restoreGameplay } from '../../utils/gameplayCamera';
import { projectFields } from '../projectFile';
import type { SceneData, EngineState } from '../types';
import { createDefaultObjects } from './defaults';
import { defaultEnvironment } from '../environment/defaults';
import { syncSceneObjects } from './sync';
import { isDescendantOf } from './geometry';
import { resetAnimationSession } from '../animation/targets';
import { updateActivePlayerOnHierarchyChange } from '../gameplay/player';
import type { SliceContext } from '../context';

type ScenesSlice = Pick<EngineState,
  | 'clearScene' | 'startNewScene' | 'createNewScene' | 'switchScene'
  | 'renameScene' | 'deleteScene' | 'duplicateScene'
>;

export function createScenesSlice({ set, get, initial, history }: SliceContext): ScenesSlice {
  return {
    clearScene: () => {
      if (get().simulationRun?.preview) get().stopPlay();
      const state = get();
      const newObjects = state.objects.some(o => o.parentId === 'asset_vault')
        ? state.objects.filter(o => isDescendantOf(o.id, 'asset_vault', state.objects)) : [];
      const newActivePlayerId = updateActivePlayerOnHierarchyChange(newObjects, null);
      set({
        ...syncSceneObjects(state, newObjects),
        selectedIds: [],
        ...resetAnimationSession(),
        sceneId: crypto.randomUUID(),
        activePlayerId: newActivePlayerId,
      });
      history().getState().clear();
    },
    startNewScene: () => {
      if (get().simulationRun?.preview) get().stopPlay();
      const newObjects = createDefaultObjects();
      const freshSceneId = `scene_${crypto.randomUUID().substring(0, 8)}`;
      const freshScenes: Record<string, SceneData> = {
        [freshSceneId]: {
          id: freshSceneId,
          name: 'Scene 1',
          objects: newObjects,
        },
      };
      const newActivePlayerId = updateActivePlayerOnHierarchyChange(newObjects, null);
      set(() => ({
        ...projectFields(initial()),
        gameplaySettings: restoreGameplay(initial().gameplaySettings), embeddedFiles: {}, aiGenerationTasks: [],
        isPlaying: false, isPaused: false, isPlayingAnimation: false, hierarchyAnimationPreview: null,
        activeScriptId: null, openScripts: [], gameplayTab: 'scripts', workspaceMode: 'level', currentFrame: 0, showRecoveryModal: false, recoverySessionData: null,
        ...resetAnimationSession(),
        sceneId: crypto.randomUUID(),
        scenes: freshScenes,
        activeSceneId: freshSceneId,
        objects: newObjects,
        selectedIds: [],
        foliageInstances: [],
        environment: { ...defaultEnvironment },
        sceneHistories: {},
        activePlayerId: newActivePlayerId,
        projectName: 'Untitled Project',
      }));
      history().getState().clear();
    },
    // ===== Multi-scene actions =====
    createNewScene: (name) => {
      if (get().simulationRun?.preview) get().stopPlay();
      const state = get();
      const newId = `scene_${crypto.randomUUID().substring(0, 8)}`;
      const sceneCount = Object.keys(state.scenes).length;
      const sceneName = name || `Scene ${sceneCount + 1}`;
      const newSceneObjects = createDefaultObjects();
      const newScene: SceneData = {
        id: newId,
        name: sceneName,
        objects: newSceneObjects,
      };

      // Save current scene's temporal history
      const temporalStore = history().getState();
      const currentHistories = { ...state.sceneHistories };
      currentHistories[state.activeSceneId] = {
        pastStates: [...temporalStore.pastStates],
        futureStates: [...temporalStore.futureStates],
        timeline: { tracks: state.tracks, maxFrames: state.maxFrames,
          timelineOwner: state.timelineOwner, timelineDrafts: state.timelineDrafts },
      };

      // Clear temporal and set up the new scene WHILE paused so the
      // initial scene setup is not recorded as an undoable past state.
      temporalStore.pause();
      temporalStore.clear();

      set({
        scenes: { ...state.scenes, [newId]: newScene },
        activeSceneId: newId,
        objects: newSceneObjects,
        selectedIds: [],
        sceneHistories: currentHistories,
        ...resetAnimationSession(),
        sceneId: crypto.randomUUID(),
        sceneVersion: state.sceneVersion + 1,
        activeScriptId: null,
      });

      temporalStore.resume();
    },

    switchScene: (targetSceneId) => {
      if (targetSceneId === get().activeSceneId || !get().scenes[targetSceneId]) return;
      if (get().simulationRun?.preview) get().stopPlay();
      const state = get();
      const targetScene = state.scenes[targetSceneId];

      const temporalStore = history().getState();

      // 1. Save current scene's temporal history
      const currentHistories = { ...state.sceneHistories };
      currentHistories[state.activeSceneId] = {
        pastStates: [...temporalStore.pastStates],
        futureStates: [...temporalStore.futureStates],
        timeline: { tracks: state.tracks, maxFrames: state.maxFrames,
          timelineOwner: state.timelineOwner, timelineDrafts: state.timelineDrafts },
      };

      // 2. Clear temporal
      temporalStore.pause();
      temporalStore.clear();

      // 3. Restore target scene's history (if any)
      const targetHistory = currentHistories[targetSceneId];
      if (targetHistory) {
        history().setState({
          pastStates: targetHistory.pastStates,
          futureStates: targetHistory.futureStates,
        });
      }

      // 4. Switch state WHILE paused so the scene switch itself
      //    is not recorded as a phantom undoable past state.
      const newActivePlayerId = updateActivePlayerOnHierarchyChange(targetScene.objects, null);
      set({
        activeSceneId: targetSceneId,
        objects: targetScene.objects,
        selectedIds: [],
        sceneHistories: currentHistories,
        ...resetAnimationSession(),
        ...targetHistory?.timeline,
        sceneId: crypto.randomUUID(),
        sceneVersion: state.sceneVersion + 1,
        activeScriptId: null,
        activePlayerId: newActivePlayerId,
      });

      temporalStore.resume();
    },

    renameScene: (sceneId, name) => {
      set((state) => {
        const scene = state.scenes[sceneId];
        if (!scene) return state;
        return {
          scenes: {
            ...state.scenes,
            [sceneId]: { ...scene, name },
          },
        };
      });
    },

    deleteScene: (sceneId) => {
      if (get().simulationRun?.preview) get().stopPlay();
      const state = get();
      if (!state.scenes[sceneId] || Object.keys(state.scenes).length <= 1) return;
      const newScenes = { ...state.scenes };
      delete newScenes[sceneId];

      const newHistories = { ...state.sceneHistories };
      delete newHistories[sceneId];

      // If deleting the active scene, switch to another
      if (sceneId === state.activeSceneId) {
        const remainingIds = Object.keys(newScenes);
        const newActiveId = remainingIds[0];
        const newActiveScene = newScenes[newActiveId];

        const temporalStore = history().getState();
        temporalStore.pause();
        temporalStore.clear();

        // Restore target history if available
        const targetHistory = newHistories[newActiveId];
        if (targetHistory) {
          history().setState({
            pastStates: targetHistory.pastStates,
            futureStates: targetHistory.futureStates,
          });
        }

        // Switch state WHILE paused to avoid phantom history entry
        const newActivePlayerId = updateActivePlayerOnHierarchyChange(newActiveScene.objects, null);
        set({
          scenes: newScenes,
          activeSceneId: newActiveId,
          objects: newActiveScene.objects,
          selectedIds: [],
          sceneHistories: newHistories,
          ...resetAnimationSession(),
          ...newHistories[newActiveId]?.timeline,
          sceneId: crypto.randomUUID(),
          sceneVersion: state.sceneVersion + 1,
          activePlayerId: newActivePlayerId,
        });

        temporalStore.resume();
      } else {
        set({ scenes: newScenes, sceneHistories: newHistories });
      }
    },

    duplicateScene: (sceneId) => {
      if (get().simulationRun?.preview) get().stopPlay();
      const state = get();
      const sourceScene = state.scenes[sceneId];
      if (!sourceScene) return;

      const newId = `scene_${crypto.randomUUID().substring(0, 8)}`;
      const duplicatedObjects = sourceScene.objects.map(obj => ({
        ...obj,
      }));

      const newScene = {
        id: newId,
        name: `${sourceScene.name} (Copy)`,
        objects: duplicatedObjects,
      };

      set({
        scenes: {
          ...state.scenes,
          [newId]: newScene,
        },
      });
    },
  };
}
