import { readMode } from '../../utils/gameplayCamera';
import { usesLuaRunner } from '../../utils/scriptMode';
import { useAssetStore } from '../useAssetStore';
import type { EngineState } from '../types';
import { isDescendantOf } from '../scene/geometry';
import { updateActivePlayerOnHierarchyChange } from './player';
import type { SliceContext } from '../context';
import { initialCameraMode } from '../environment/defaults';

type RuntimeSlice = Pick<EngineState,
  | 'isPlaying' | 'isPaused' | 'playerAnimationState' | 'playerAnimationEvent'
  | 'setPlayerAnimationState' | 'modelAnimations' | 'activePlayerId' | 'setActivePlayerId'
  | 'togglePlay' | 'stopPlay' | 'togglePause' | 'setPaused'
  | 'gameplaySettings' | 'updateGameplaySettings'
>;

export function createRuntimeSlice({ set, get }: SliceContext): RuntimeSlice {
  return {
    isPlaying: false,
    isPaused: false,
    playerAnimationState: 'idle',
    playerAnimationEvent: 0,
    setPlayerAnimationState: (animState) => set({ playerAnimationState: animState }),
    modelAnimations: {},
    activePlayerId: null,
    setActivePlayerId: (id) => set({ activePlayerId: id }),
    togglePlay: () => {
      set((state) => {
        const nextPlaying = !state.isPlaying;
        const newActivePlayerId = nextPlaying
          ? updateActivePlayerOnHierarchyChange(state.objects, state.activePlayerId)
          : state.activePlayerId;
        return {
          isPlaying: nextPlaying,
          hierarchyAnimationPreview: null,
          isPlayingAnimation: false,
          playerAnimationState: 'idle',
          playerAnimationEvent: 0,
          isPaused: nextPlaying ? state.isPaused : false,
          activePlayerId: newActivePlayerId,
        };
      });
      if (get().isPlaying) {
        get().triggerScriptedEvents('on_level_start');

        // Dynamically import & run robloxLuaEngine for active scripts in simulation
        import('../../utils/robloxLuaEngine').then(({ executeRobloxLuaScript }) => {
          const currentObjects = get().objects;
          currentObjects.forEach((obj) => {
            if (obj.type === 'script' && obj.scriptCode && usesLuaRunner(obj) && !isDescendantOf(obj.id, 'asset_vault', currentObjects)) {
              executeRobloxLuaScript(obj.scriptCode);
            }
          });
          const currentAssets = useAssetStore.getState().assets;
          currentAssets.forEach((asset) => {
            if (asset.type === 'script' && asset.content && usesLuaRunner(asset)) {
              executeRobloxLuaScript(asset.content);
            }
          });
        });
      }
    },
    stopPlay: () => set({ isPlaying: false, isPaused: false, playerAnimationState: 'idle', playerAnimationEvent: 0, hierarchyAnimationPreview: null }),
    togglePause: () => set((state) => ({ isPaused: state.isPlaying ? !state.isPaused : false })),
    setPaused: (paused) => set((state) => ({ isPaused: state.isPlaying ? paused : false })),
    gameplaySettings: {
      showCrosshair: true,
      crosshairStyle: 'classic',
      crosshairColor: '#ffffff',
      cameraMode: readMode(initialCameraMode) ?? 'third_person',
      cameraFixed: false,
      fov: 75,
      pvpDamage: true,
      fallDamage: false,
      respawnTime: 3,
    },
    updateGameplaySettings: (updates) =>
      set(state => ({ gameplaySettings: { ...state.gameplaySettings, ...updates,
        cameraMode: readMode(updates.cameraMode) ?? state.gameplaySettings.cameraMode } })),
  };
}
