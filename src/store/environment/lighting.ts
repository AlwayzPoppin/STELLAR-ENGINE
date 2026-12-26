import { readMode } from '../../utils/gameplayCamera';
import { resolveWorldGravity } from '../../physics/worldGravity';
import type { EngineState } from '../types';
import type { SliceContext } from '../context';
import { initialEnvironment } from './defaults';

type LightingSlice = Pick<EngineState,
  | 'environment' | 'updateEnvironment' | 'isDraggingTimeOfDay' | 'setIsDraggingTimeOfDay'
>;

export function createLightingSlice({ set }: SliceContext): LightingSlice {
  return {
    environment: initialEnvironment,
    updateEnvironment: (updates) =>
      set((state) => {
        // Accept legacy environment patches from old projects and assistant actions.
        const { cameraMode, ...patch } = updates;
        const mode = readMode(cameraMode);
        const environment = { ...state.environment, ...patch };
        environment.gravity = resolveWorldGravity(environment.gravity);
        return mode ? { environment, gameplaySettings: { ...state.gameplaySettings, cameraMode: mode } }
          : { environment };
      }),
    isDraggingTimeOfDay: false,
    setIsDraggingTimeOfDay: (isDragging) => set({ isDraggingTimeOfDay: isDragging }),
  };
}
