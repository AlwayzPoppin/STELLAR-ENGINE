import { snapshot } from '../projectFile';
import { protectAssetReferences, useAssetStore } from '../useAssetStore';
import { toast } from '../useToastStore';
import { safeSerializeObjectsSync } from '../../utils/SerializationManager';
import type { EngineState } from '../types';
import { session } from './storage';
import type { StoreApi } from 'zustand';

export function subscribeToWorkspace(store: StoreApi<EngineState>) {
  protectAssetReferences(asset => {
    const { embeddedFiles, assets, ...content } = snapshot(store.getState(), useAssetStore.getState().assets);
    const refs = new Set([asset.id, asset.fileKey, asset.url].filter(Boolean));
    let used = false;
    JSON.stringify([content, assets.filter(a => a.id !== asset.id)], (_, value) => {
      if (typeof value === 'string' && refs.has(value)) used = true;
      return value;
    });
    if (used) toast.error('Asset in use', 'Remove references in all scenes and project assets before deleting it.');
    return used;
  });

  useAssetStore.subscribe((next, prev) => {
    if (session.ready && !session.changingProject && next.assets !== prev.assets) store.setState({});
  });
  let lastObjects = store.getState().objects;
  let lastEnvironment = store.getState().environment;
  store.subscribe((state) => {
    if (!session.ready || state.simulationRun?.preview) return;
    if (state.environment !== lastEnvironment) {
      lastEnvironment = state.environment;
      if (typeof localStorage !== 'undefined' && localStorage && typeof localStorage.setItem === 'function') {
        try {
          localStorage.setItem('stellar-engine-environment-autosave', JSON.stringify(state.environment));
        } catch (e) {
          console.error("Failed to autosave environment settings", e);
        }
      }
    }

    if (state.objects !== lastObjects) {
      lastObjects = state.objects;

      if (state.scenes && state.activeSceneId && state.scenes[state.activeSceneId]) {
        const activeSc = state.scenes[state.activeSceneId];
        if (activeSc.objects !== state.objects) {
          state.scenes[state.activeSceneId] = {
            ...activeSc,
            objects: state.objects,
          };
        }
      }

      try {
        if (typeof localStorage !== 'undefined' && localStorage && typeof localStorage.setItem === 'function') {
          try {
            localStorage.setItem('stellar-engine-autosave', safeSerializeObjectsSync(state.objects));
          } catch {}
        }
      } catch (e: any) {
        console.error("Failed to autosave workspace assets", e);
      }
    }
  });

  if (typeof window !== 'undefined') {
    // Auto-subscribe to state changes to preserve active scene across Vite HMR hot-reloads and code edits
    store.subscribe((state, previous) => {
      if (session.ready && !state.simulationRun?.preview && state.objects !== previous.objects) {
        (window as any).__STELLAR_HMR_STATE__ = {
          objects: state.objects,
          scenes: state.scenes,
          activeSceneId: state.activeSceneId,
          environment: state.environment,
        };
        try {
          sessionStorage.setItem('stellar-engine-session-backup', JSON.stringify(state.objects));

        } catch (e) {}
      }
    });
  }
}
