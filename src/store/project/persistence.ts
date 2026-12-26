import { restoreGameplay } from '../../utils/gameplayCamera';
import { snapshot, validateProject } from '../projectFile';
import { replaceAssets, useAssetStore } from '../useAssetStore';
import { createJSONStorage } from 'zustand/middleware';
import { toast } from '../useToastStore';
import { resolveWorldGravity } from '../../physics/worldGravity';
import type { SceneObject, SceneData, EngineState } from '../types';
import { isAnimationTarget } from '../animation/targets';
import { rebuildSceneObjects } from '../scene/initial';
import { session, idbWorkspaceEngine } from './storage';
import { restoreLinks } from './lifecycle';
import type { SliceContext } from '../context';
import type { PersistOptions } from 'zustand/middleware';

export function workspacePersistence({ set, history }: SliceContext): PersistOptions<EngineState, ReturnType<typeof snapshot>> {
  let sessionFound = false;
  return {
    name: 'stellar-engine-storage',
    storage: createJSONStorage(() => ({
      ...idbWorkspaceEngine,
      async getItem(name) {
        if (!useAssetStore.getState().hasHydrated) await new Promise<void>(resolve => {
          const off = useAssetStore.subscribe(s => { if (s.hasHydrated) { off(); resolve(); } });
        });
        return idbWorkspaceEngine.getItem(name);
      },
    })),
    partialize: (state) => {
      const { activeTool, foliageBrushAssetId, foliageBrushRadius, foliageBrushDensity, selectedIds,
        transformMode, pivotMode, snapGrid, snapValue, showGrid, showOverlays, showPhysicsDebug,
        spatialPartitioningEnabled, spatialStructureType, frustumCullingEnabled, showEmitters,
        wireframeMode, panelWidth, sidebarVisible, bottomPanelVisible, inspectorVisible } = state;
      return { ...snapshot(state, useAssetStore.getState().assets), activeTool, foliageBrushAssetId,
        foliageBrushRadius, foliageBrushDensity, selectedIds: state.simulationRun?.preview?.selectedIds ?? selectedIds, transformMode, pivotMode, snapGrid, snapValue,
        showGrid, showOverlays, showPhysicsDebug, spatialPartitioningEnabled, spatialStructureType,
        frustumCullingEnabled, showEmitters, wireframeMode, panelWidth, sidebarVisible, bottomPanelVisible, inspectorVisible };
    },
    merge: (saved: any, current) => {
      sessionFound = !!saved;
      if (!saved) return current;
      if (saved.formatVersion === 2) validateProject(saved);
      const { assets, formatVersion, ...data } = restoreLinks(saved, saved.assets ?? useAssetStore.getState().assets);
      if (saved.assets) replaceAssets(assets);
      if (data.scenes?.[data.activeSceneId]) {
        const active = data.scenes[data.activeSceneId];
        if (!formatVersion && data.objects?.length > active.objects.length) {
          const ids = new Set(active.objects.map((o: SceneObject) => o.id));
          active.objects.push(...data.objects.filter((o: SceneObject) => !ids.has(o.id)));
        }
        data.objects = active.objects;
      }
      else if (data.objects) data.scenes = {};
      const { cameraMode, ...environment } = data.environment ?? current.environment;
      const gameplaySettings = restoreGameplay(current.gameplaySettings, data.gameplaySettings, cameraMode);
      const objects: SceneObject[] = data.objects ?? current.objects;
      if (!objects.some(o => o.id === data.animationTargetId && isAnimationTarget(o, objects))) data.animationTargetId = null;
      return { ...current, ...data, environment, gameplaySettings, timelineOwner: data.animationTargetId ?? null, activeTool: data.activeTool === 'weightPaint' ? 'select' : data.activeTool ?? current.activeTool };
    },
    onRehydrateStorage: () => {
        return (state, error) => {
          if (error) {
            console.error('An error occurred during hydration:', error);
            set({ hasHydrated: true });
            toast.error('Recovery failed', 'Autosave paused to protect the previous session. Download your work before closing.', 15000);
          }
          if (state) {
            const updates: Partial<EngineState> = {};
            if (state.environment.gravity !== resolveWorldGravity(state.environment.gravity)) {
              updates.environment = { ...state.environment, gravity: resolveWorldGravity(state.environment.gravity) };
            }

            // Ensure asset_vault exists in all scenes
            let scenes = state.scenes ? { ...state.scenes } : {};
            let activeSceneId = state.activeSceneId;
            if (scenes) {
              const updatedScenes = { ...scenes };
              for (const sceneId of Object.keys(updatedScenes)) {
                const scene = updatedScenes[sceneId];
                if (scene && scene.objects) {
                  updatedScenes[sceneId] = {
                    ...scene,
                    objects: rebuildSceneObjects(scene.objects),
                  };
                }
              }
              scenes = updatedScenes;
              updates.scenes = updatedScenes;
            }
            let scenesUpdated = false;
            if (scenes) {
              const updatedScenes = { ...scenes };
              for (const sceneId of Object.keys(updatedScenes)) {
                const scene = updatedScenes[sceneId];
                if (scene && scene.objects) {
                  const hasVault = scene.objects.some((o) => o.id === 'asset_vault');
                  if (!hasVault) {
                    const vaultObj: SceneObject = {
                      id: 'asset_vault',
                      name: 'Asset Vault',
                      type: 'group',
                      position: [0, 0, 0],
                      rotation: [0, 0, 0],
                      scale: [1, 1, 1],
                      locked: true,
                    };
                    updatedScenes[sceneId] = {
                      ...scene,
                      objects: [...scene.objects, vaultObj],
                    };
                    scenesUpdated = true;
                  }
                }
              }
              if (scenesUpdated) {
                updates.scenes = updatedScenes;
                scenes = updatedScenes;
              }
            }

            // Migrate old persisted state that has objects but no scenes
            if (!state.scenes || Object.keys(state.scenes).length === 0) {
              const migratedId = `scene_${crypto.randomUUID().substring(0, 8)}`;
              const migratedScene: SceneData = {
                id: migratedId,
                name: 'Scene 1',
                objects: state.objects || [],
              };
              scenes = { [migratedId]: migratedScene };
              activeSceneId = migratedId;
              updates.scenes = scenes;
              updates.activeSceneId = activeSceneId;
            }

            const activeScene = scenes[activeSceneId];
            if (activeScene) updates.objects = activeScene.objects;
            const objectCount = (updates.objects || state.objects || []).length;
            const prefPrompt = state.enginePreferences?.promptSessionRecovery !== false;
            if (prefPrompt && sessionFound) {
              updates.showRecoveryModal = true;
              updates.recoverySessionData = {
                projectName: state.projectName || 'Previous Session',
                objectCount,
                timestamp: session.lastSavedAt,
              };
            }

            session.ready = true;
            updates.hasHydrated = true;

            // Apply all updates reactively to notify all subscribers after store initialization is complete
            set(updates);

            // Clear temporal history after hydration so the initial→hydrated
            // state transition doesn't appear as an undoable past state.
            // Use setTimeout to ensure this runs after all synchronous
            // subscribers have processed the hydrated state.
            setTimeout(() => {
              const temporalStore = history().getState();
              if (temporalStore) {
                temporalStore.clear();
              }
            }, 0);
          }
        };
      },
  };
}
