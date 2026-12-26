/**
 * Player speed controls are world units per second (the editor's current world
 * unit is one meter). Jump Power remains in its serialized legacy scale:
 * the authored default of 15 maps to the controller's former 7 m/s takeoff.
 */
export const DEFAULT_PLAYER_WALK_SPEED = 5;
export const DEFAULT_PLAYER_RUN_SPEED = 10;
export const DEFAULT_PLAYER_JUMP_POWER = 15;
export const LEGACY_JUMP_POWER_REFERENCE = 15;
export const LEGACY_JUMP_VELOCITY_REFERENCE = 7;

export function playerJumpVelocity(power: number | undefined) {
  const value = typeof power === 'number' && Number.isFinite(power) ? Math.max(0, power) : DEFAULT_PLAYER_JUMP_POWER;
  return value * (LEGACY_JUMP_VELOCITY_REFERENCE / LEGACY_JUMP_POWER_REFERENCE);
}

export function playerMoveSpeed(speed: number | undefined, fallback: number) {
  return typeof speed === 'number' && Number.isFinite(speed) ? Math.max(0, speed) : fallback;
}

export function playerLocomotionAnimationRate(
  role: string,
  walkSpeed: number | undefined,
  runSpeed: number | undefined,
) {
  if (role === 'sprint') return playerMoveSpeed(runSpeed, DEFAULT_PLAYER_RUN_SPEED) / DEFAULT_PLAYER_RUN_SPEED;
  if (role === 'walk' || role === 'crouch_walk')
    return playerMoveSpeed(walkSpeed, DEFAULT_PLAYER_WALK_SPEED) / DEFAULT_PLAYER_WALK_SPEED;
  return 1;
}
