import { DEFAULT_PLAYER_JUMP_POWER, DEFAULT_PLAYER_RUN_SPEED, DEFAULT_PLAYER_WALK_SPEED } from '../../utils/playerMovement';
import type { SceneObject } from '../types';

export const updateActivePlayerOnHierarchyChange = (objects: SceneObject[], currentActivePlayerId: string | null): string | null => {
  const children = objects.filter((o) => o.parentId === 'starter_player');
  if (children.length === 1) {
    return children[0].id;
  } else if (children.length === 0) {
    return null;
  } else {
    if (currentActivePlayerId && children.some((c) => c.id === currentActivePlayerId)) {
      return currentActivePlayerId;
    }
    return children[0].id;
  }
};

export function preparePlayer(obj: SceneObject): SceneObject {
  return {
    ...obj,
    physics: 'dynamic',
    physicsMass: 80,
    physicsCollisions: true,
    physicsColliderType: obj.physicsColliderType || 'cuboid',
    walkSpeed: obj.walkSpeed !== undefined ? obj.walkSpeed : DEFAULT_PLAYER_WALK_SPEED,
    runSpeed: obj.runSpeed !== undefined ? obj.runSpeed : DEFAULT_PLAYER_RUN_SPEED,
    jumpHeight: obj.jumpHeight !== undefined ? obj.jumpHeight : DEFAULT_PLAYER_JUMP_POWER,
    characterActions: {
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
      ...obj.characterActions,
    }
  };
}
