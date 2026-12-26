import type { EnginePreferences, EngineState } from '../types';
import type { SliceContext } from '../context';

type SettingsSlice = Pick<EngineState,
  | 'isPreferencesModalOpen' | 'setPreferencesModalOpen' | 'enginePreferences' | 'updateEnginePreferences'
>;

export function createSettingsSlice({ set }: SliceContext): SettingsSlice {
  return {
    isPreferencesModalOpen: false,
    setPreferencesModalOpen: (open) => set({ isPreferencesModalOpen: open }),
    enginePreferences: (() => {
      const defaults: EnginePreferences = {
        graphicsQuality: 'balanced',
        renderScale: 1.0,
        godRaysEnabled: true,
        showFpsCounter: false,
        shadowQuality: 'medium',
        promptSessionRecovery: true,
        aiUpscalingEnabled: false,
        aiUpscalingMode: 'auto',
        aiUpscalingSharpness: 0.65,
      };
      try {
        const saved = typeof window !== 'undefined' ? localStorage.getItem('stellar_engine_preferences') : null;
        if (saved) {
          return { ...defaults, ...JSON.parse(saved) };
        }
      } catch {
        // ignore
      }
      return defaults;
    })(),
    updateEnginePreferences: (updates) =>
      set((state) => {
        const updated = { ...state.enginePreferences, ...updates };
        try {
          if (typeof window !== 'undefined') {
            localStorage.setItem('stellar_engine_preferences', JSON.stringify(updated));
          }
        } catch {
          // ignore
        }
        const envUpdates: Partial<any> = {};
        if (updates.graphicsQuality !== undefined && updates.graphicsQuality !== 'custom') {
          envUpdates.godRaysQuality = updates.graphicsQuality;
        }
        if (updates.godRaysEnabled !== undefined) envUpdates.godRaysEnabled = updates.godRaysEnabled;
        return {
          enginePreferences: updated,
          environment: { ...state.environment, ...envUpdates },
        };
      }),
  };
}
