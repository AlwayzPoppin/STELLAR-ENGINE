import type { SceneObject } from '../../store/types';

export function resolvePlayerTarget(selectedObj: SceneObject, objects: SceneObject[], activePlayerId: string | null) {
  const selectedIsPlayer = selectedObj.parentId === 'starter_player' || selectedObj.id === activePlayerId || !!selectedObj.characterActions;
  const activePlayer = objects.find((o) => o.id === activePlayerId);
  const targetPlayerObj = selectedIsPlayer
    ? selectedObj
    : (activePlayer || objects.find((o) => o.parentId === 'starter_player') || selectedObj);

  const targetActions = targetPlayerObj.characterActions || {
    autoJump: false,
    doubleJump: false,
    sprintEnabled: true,
    crouchEnabled: false,
    dashEnabled: false,
    dashDistance: 5.0,
    dashCooldown: 1.0,
    autoClimb: false,
    footstepAudioEnabled: false,
    footstepAudioUrl: '/sounds/footstep.wav',
    cameraZoomEnabled: true,
    minCameraDistance: 2.0,
    maxCameraDistance: 15.0,
    orientationOffset: 0,
  };
  return { targetPlayerObj, targetActions };
}

export type PlayerTarget = ReturnType<typeof resolvePlayerTarget>;
