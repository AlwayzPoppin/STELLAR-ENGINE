import type { EngineState } from '../types';
import { syncActiveClonedScenePose } from '../animation/pose';
import { syncSceneObjects } from '../scene/sync';
import { targetChange } from '../animation/targets';
import type { SliceContext } from '../context';

type WorkspaceSlice = Pick<EngineState,
  | 'workspaceMode' | 'gameplayTab' | 'setWorkspaceMode' | 'timelineHeight'
  | 'setTimelineHeight' | 'contextMenu' | 'openContextMenu' | 'closeContextMenu'
  | 'renamingId' | 'setRenamingId' | 'renamingAssetId' | 'setRenamingAssetId'
  | 'sidebarVisible' | 'bottomPanelVisible' | 'inspectorVisible' | 'toggleSidebar'
  | 'toggleBottomPanel' | 'toggleInspector' | 'panelWidth' | 'setPanelWidth'
  | 'sceneVersion' | 'undo' | 'redo'
>;

export function createWorkspaceSlice({ set, get, initial, history }: SliceContext): WorkspaceSlice {
  return {
    workspaceMode: 'level',
    gameplayTab: 'scripts',
    setWorkspaceMode: (mode) =>
      set((state) => {
        if (state.isPlaying) return state;
        // Legacy scripting shortcuts now enter Gameplay's Scripts section.
        const updates: Partial<EngineState> = {
          workspaceMode: mode === 'script' ? 'logic' : mode,
          activeTool: 'select',
          activeScriptId: null,
          animationTargetId: null,
        };
        if (mode === 'script') updates.gameplayTab = 'scripts';
        if (mode === 'animation') {
          const id = state.selectedIds.length ? (state.selectedIds.length === 1 ? state.selectedIds[0] : null)
            : state.animationTargetId;
          return { ...updates, animationTargetId: state.animationTargetId, ...targetChange(state, id),
            hierarchyAnimationPreview: null };
        }
        if (state.workspaceMode === 'animation') {
          Object.assign(updates, { animationMode: 'animate', isPlayingAnimation: false,
            activeClonedScene: null, activeSkeleton: [], selectedBoneId: null, facialFocusMode: false,
            facialWizardState: initial().facialWizardState });
        }
        return updates;
      }),
    timelineHeight: 240,
    setTimelineHeight: (height) => set({ timelineHeight: height }),
    contextMenu: null,
    openContextMenu: (x, y, type, targetId = null, extra = null) => set({ contextMenu: { x, y, type, targetId, extra } }),
    closeContextMenu: () => set({ contextMenu: null }),
    renamingId: null,
    setRenamingId: (id) => set({ renamingId: id }),
    renamingAssetId: null,
    setRenamingAssetId: (id) => set({ renamingAssetId: id }),
    sidebarVisible: true,
    bottomPanelVisible: true,
    inspectorVisible: true,
    toggleSidebar: () => set((state) => ({ sidebarVisible: !state.sidebarVisible })),
    toggleBottomPanel: () => set((state) => ({ bottomPanelVisible: !state.bottomPanelVisible })),
    toggleInspector: () => set((state) => ({ inspectorVisible: !state.inspectorVisible })),
    panelWidth: 450,
    setPanelWidth: (w) => set({ panelWidth: w }),
    sceneVersion: 0,
    undo: () => {
      if (get().simulationRun?.preview) return;
      const temporal = history().getState();
      if (temporal.pastStates.length === 0) return;
      temporal.pause();
      temporal.undo();
      // Sync scene objects and bump sceneVersion to trigger viewport re-render.
      // Do NOT deep-clone objects/tracks — temporal.undo() already restored
      // the correct references. Deep-cloning creates new references that
      // zundo's equality check (===) sees as a change, generating phantom
      // history entries on the next tracked update.
      set((state) => ({
        ...syncSceneObjects(state, state.objects),
        sceneVersion: state.sceneVersion + 1,
        animationVersion: state.animationVersion + 1,
      }));
      const restored = get();
      if (restored.workspaceMode === 'animation' && restored.timelineOwner !== restored.animationTargetId) {
        restored.setAnimationTargetId(restored.timelineOwner);
      }
      syncActiveClonedScenePose(get());
      temporal.resume();
    },
    redo: () => {
      if (get().simulationRun?.preview) return;
      const temporal = history().getState();
      if (temporal.futureStates.length === 0) return;
      temporal.pause();
      temporal.redo();
      // Same pattern as undo — sync without deep-cloning.
      set((state) => ({
        ...syncSceneObjects(state, state.objects),
        sceneVersion: state.sceneVersion + 1,
        animationVersion: state.animationVersion + 1,
      }));
      const restored = get();
      if (restored.workspaceMode === 'animation' && restored.timelineOwner !== restored.animationTargetId) {
        restored.setAnimationTargetId(restored.timelineOwner);
      }
      syncActiveClonedScenePose(get());
      temporal.resume();
    },
  };
}
