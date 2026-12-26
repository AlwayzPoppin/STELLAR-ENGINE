import { validateProject } from '../projectFile';
import { useAssetStore } from '../useAssetStore';
import { toast } from '../useToastStore';
import type { EngineState } from '../types';
import { restoreLinks, type createProjectLifecycle } from './lifecycle';
import type { SliceContext } from '../context';

type ActionsSlice = Pick<EngineState,
  | 'showRecoveryModal' | 'setShowRecoveryModal' | 'recoverySessionData' | 'setRecoverySessionData'
  | 'restoreSession' | 'startFreshSession' | 'embeddedFiles' | 'projectName'
  | 'setProjectName' | 'saveProject' | 'saveProjectAs' | 'loadProject'
  | 'hasHydrated' | 'setHasHydrated'
>;

export function createActionsSlice({ set, get, history }: SliceContext, { switchProject, downloadProject, prepareProject }: ReturnType<typeof createProjectLifecycle>): ActionsSlice {
  return {
    showRecoveryModal: false,
    setShowRecoveryModal: (show) => set({ showRecoveryModal: show }),
    recoverySessionData: null,
    setRecoverySessionData: (data) => set({ recoverySessionData: data }),
    restoreSession: () => {
      set({ showRecoveryModal: false });
      toast.success('Session Restored', 'Restored previous workspace session.');
    },
    startFreshSession: () => { void switchProject(); },
    embeddedFiles: {},
    projectName: 'Untitled Project',
    setProjectName: (name: string) => set({ projectName: name }),
    saveProject: () => downloadProject(get().projectName),
    saveProjectAs: () => {
      const name = prompt('Save project as:', get().projectName)?.trim();
      if (name) return downloadProject(name);
    },
    loadProject: (text) => {
      try {
        const data = JSON.parse(text);
        if (data.formatVersion === 2) return switchProject(text);
        validateProject(data);
        set(prepareProject(restoreLinks(data, useAssetStore.getState().assets)));
        history().getState().clear();
      } catch (error) { toast.error('Could not load project', String(error)); }
    },
    hasHydrated: false,
    setHasHydrated: (hydrated) => set({ hasHydrated: hydrated }),
  };
}
