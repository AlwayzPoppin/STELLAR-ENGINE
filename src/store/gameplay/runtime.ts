import { simulationClock } from './simulationClock';
import { readMode } from '../../utils/gameplayCamera';
import { usesLuaRunner } from '../../utils/scriptMode';
import { useAssetStore } from '../useAssetStore';
import type { EngineState } from '../types';
import { isDescendantOf } from '../scene/geometry';
import { updateActivePlayerOnHierarchyChange } from './player';
import type { SliceContext } from '../context';
import { initialCameraMode } from '../environment/defaults';

type RuntimeSlice = Pick<
  EngineState,
  | 'simulationRun'
  | 'startAgentSimulation'
  | 'isPlaying'
  | 'isPaused'
  | 'playerAnimationState'
  | 'playerAnimationEvent'
  | 'setPlayerAnimationState'
  | 'modelAnimations'
  | 'activePlayerId'
  | 'setActivePlayerId'
  | 'togglePlay'
  | 'stopPlay'
  | 'togglePause'
  | 'setPaused'
  | 'gameplaySettings'
  | 'updateGameplaySettings'
>;

export function createRuntimeSlice({ set, get, history }: SliceContext): RuntimeSlice {
  function start(preview?: Partial<EngineState>) {
    const state = get();
    if (state.isPlaying) return;
    const run = { id: crypto.randomUUID(), clock: simulationClock(), preview };
    set({
      simulationRun: run,
      isPlaying: true,
      isPaused: false,
      hierarchyAnimationPreview: null,
      isPlayingAnimation: false,
      playerAnimationState: 'idle',
      playerAnimationEvent: 0,
      activePlayerId: updateActivePlayerOnHierarchyChange(state.objects, state.activePlayerId),
    });
    get().triggerScriptedEvents('on_level_start');

    // Dynamically import & run robloxLuaEngine for active scripts in simulation
    import('../../utils/robloxLuaEngine').then(async ({ executeRobloxLuaScript }) => {
      if (get().isPaused && !(await run.clock.wait(0))) return;
      if (get().simulationRun !== run || !get().isPlaying) return;
      const currentObjects = get().objects;
      currentObjects.forEach((obj) => {
        if (
          obj.type === 'script' &&
          obj.scriptCode &&
          usesLuaRunner(obj) &&
          !isDescendantOf(obj.id, 'asset_vault', currentObjects)
        ) {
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
  function stop() {
    const run = get().simulationRun;
    run?.clock.stop();
    try {
      set({
        isPlaying: false,
        isPaused: false,
        playerAnimationState: 'idle',
        playerAnimationEvent: 0,
        hierarchyAnimationPreview: null,
        ...run?.preview,
        simulationRun: null,
      });
    } finally {
      if (run?.preview) history().getState().resume();
    }
  }
  return {
    isPlaying: false,
    isPaused: false,
    playerAnimationState: 'idle',
    playerAnimationEvent: 0,
    setPlayerAnimationState: (animState) => set({ playerAnimationState: animState }),
    modelAnimations: {},
    activePlayerId: null,
    setActivePlayerId: (id) => set({ activePlayerId: id }),
    simulationRun: null,
    startAgentSimulation: () => {
      const s = get();
      if (s.isPlaying || !history().getState().isTracking) throw Error('Simulation unavailable.');
      // Keep immutable editor references for Undo and autosave. Runtime mutations
      // use the normal scene/gameplay actions, isolated from the history stack.
      const preview = {
        objects: s.objects,
        scenes: s.scenes,
        environment: s.environment,
        selectedIds: s.selectedIds,
        activePlayerId: s.activePlayerId,
        quests: s.quests,
        gameVariables: s.gameVariables,
        scriptedEvents: s.scriptedEvents,
        activeDialogue: s.activeDialogue,
        ultimateActive: s.ultimateActive,
        ultimateCharge: s.ultimateCharge,
        ultimateCharacterId: s.ultimateCharacterId,
        ultimateDuration: s.ultimateDuration,
        gameplaySettings: s.gameplaySettings,
        animationTargetId: s.animationTargetId,
        tracks: s.tracks,
        timelineOwner: s.timelineOwner,
        timelineDrafts: s.timelineDrafts,
        maxFrames: s.maxFrames,
        modelAnimations: s.modelAnimations,
        playerAnimationState: s.playerAnimationState,
        playerAnimationEvent: s.playerAnimationEvent,
      };
      history().getState().pause();
      try {
        start(preview);
      } catch (error) {
        if (get().simulationRun?.preview) stop();
        else history().getState().resume();
        throw error;
      }
    },
    togglePlay: () => (get().isPlaying ? stop() : start()),
    stopPlay: stop,
    togglePause: () => get().setPaused(!get().isPaused),
    setPaused: (paused) => {
      const s = get();
      if (!s.isPlaying) return;
      s.simulationRun?.clock.setPaused(paused);
      set({ isPaused: paused });
    },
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
      set((state) => ({
        gameplaySettings: {
          ...state.gameplaySettings,
          ...updates,
          cameraMode: readMode(updates.cameraMode) ?? state.gameplaySettings.cameraMode,
        },
      })),
  };
}
