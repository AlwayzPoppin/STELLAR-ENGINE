import { describe, expect, it } from 'vitest';
import { playerJumpVelocity, playerLocomotionAnimationRate, playerMoveSpeed } from './playerMovement';

describe('player property runtime values', () => {
  it('preserves the serialized Jump Power scale and the old default launch', () => {
    expect(playerJumpVelocity(15)).toBe(7);
    expect(playerJumpVelocity(10)).toBeCloseTo(4.6666667);
    expect(playerJumpVelocity(0)).toBe(0);
    expect(playerJumpVelocity(undefined)).toBe(7);
    expect(playerJumpVelocity(Number.NaN)).toBe(7);
  });

  it('uses valid per-player movement values including zero', () => {
    expect(playerMoveSpeed(2.5, 5)).toBe(2.5);
    expect(playerMoveSpeed(0, 5)).toBe(0);
    expect(playerMoveSpeed(-2, 5)).toBe(0);
    expect(playerMoveSpeed(Number.NaN, 5)).toBe(5);
  });

  it('keeps locomotion cadence proportional to the configured movement pace', () => {
    expect(playerLocomotionAnimationRate('walk', 2.5, 10)).toBe(0.5);
    expect(playerLocomotionAnimationRate('crouch_walk', 2.5, 10)).toBe(0.5);
    expect(playerLocomotionAnimationRate('sprint', 2.5, 20)).toBe(2);
    expect(playerLocomotionAnimationRate('idle', 2.5, 20)).toBe(1);
  });
});
