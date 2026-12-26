import type { GameplaySettings } from '../store/useStore';

export const cameraModes = {
  third_person: ['Third Person', 'third-person'],
  first_person: ['First Person', 'first-person'],
  shift_lock: ['Shift Lock', 'shift-lock'],
  side_scroll: ['Side Scroller', 'side-scroller'],
  top_down: ['Top Down', 'top-down'],
  isometric_brawl: ['Dynamic Isometric', 'isometric-brawl'],
} as const;
export type GameplayCameraMode = keyof typeof cameraModes;
export const modeIds = Object.keys(cameraModes) as GameplayCameraMode[];

export function readMode(value: unknown) {
  return modeIds.find(id => id === value || cameraModes[id][1] === value);
}

export function restoreGameplay(defaults: GameplaySettings, saved?: Partial<GameplaySettings>, legacy?: unknown): GameplaySettings {
  return { ...defaults, ...saved, cameraMode: readMode(saved?.cameraMode) ?? readMode(legacy) ?? 'third_person' };
}

export function zoomRange(settings: { minCameraDistance?: number; maxCameraDistance?: number }) {
  const min = Math.max(0.5, settings.minCameraDistance ?? 2);
  return { min, max: Math.max(min, settings.maxCameraDistance ?? 15) };
}
