import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { CharacterAirborneState, airborneHoldClip, physicsAirborneClip } from './characterAirbornePlayback';
import { ModelAnimationPlayer, resolveLandingClip } from './characterAnimation';

const frame = {
  grounded: true,
  verticalSpeed: 0,
  horizontalSpeed: 0,
  input: false,
  sprint: false,
  jumpAccepted: false,
  delta: 1 / 60,
  landingDuration: 0,
};

describe('accepted jump, descent and landing playback', () => {
  it('starts on acceptance, holds through the apex and latches descent without re-triggering', () => {
    const state = new CharacterAirborneState();
    expect(state.update({ ...frame, jumpAccepted: true }).role).toBe('jump');
    const event = state.event;
    for (const speed of [7, 3, 0.1, 0, -0.1, -0.2])
      expect(state.update({ ...frame, grounded: false, verticalSpeed: speed }).role).toBe('jump');
    expect(state.update({ ...frame, grounded: false, verticalSpeed: -0.4 }).role).toBe('fall');
    expect(state.update({ ...frame, grounded: false, verticalSpeed: 0.1 }).role).toBe('fall');
    expect(state.event).toBe(event);
    expect(state.update({ ...frame, grounded: false, jumpAccepted: true }).event).toBe(event + 1);
  });
  it('walks off an edge into falling, debounces contact and lands once', () => {
    const state = new CharacterAirborneState();
    expect(state.update({ ...frame, grounded: false, verticalSpeed: -0.1 }).role).toBe('idle');
    for (let i = 0; i < 8; i++) state.update({ ...frame, grounded: false, verticalSpeed: -2 });
    expect(state.phase).toBe('fall');
    expect(state.update({ ...frame }).landed).toBe(false);
    state.update({ ...frame, grounded: false, verticalSpeed: -0.1 });
    let landings = 0;
    for (let i = 0; i < 50; i++) if (state.update({ ...frame, landingDuration: 2 }).landed) landings++;
    expect(landings).toBe(1);
    expect(state.phase).toBe('ground');
  });
  it('keeps moving landings short and never locks movement', () => {
    const state = new CharacterAirborneState();
    state.update({ ...frame, jumpAccepted: true });
    for (let i = 0; i < 12; i++) state.update({ ...frame, grounded: false, verticalSpeed: -2 });
    const roles = [];
    for (let i = 0; i < 40; i++)
      roles.push(state.update({ ...frame, input: true, horizontalSpeed: 5, landingDuration: 3 }).role);
    expect(roles).toContain('land');
    expect(roles.at(-1)).toBe('walk');
    expect(roles.filter((role) => role === 'land').length).toBeLessThanOrEqual(12);
    expect(resolveLandingClip(undefined, [new THREE.AnimationClip('Dead', 1, [])])).toBeNull();
    expect(resolveLandingClip(undefined, [new THREE.AnimationClip('Landing', 1, [])])?.name).toBe('Landing');
  });
  it('ignores brief post-contact solver bounce instead of triggering another landing', () => {
    const state = new CharacterAirborneState();
    state.update({ ...frame, jumpAccepted: true });
    for (let i = 0; i < 30; i++) state.update({ ...frame, grounded: false, verticalSpeed: -5 });
    for (let i = 0; i < 4; i++) state.update(frame);
    const event = state.event;
    expect(state.update({ ...frame, grounded: false, verticalSpeed: 0.2, delta: 0.1 }).role).toBe('idle');
    for (let i = 0; i < 10; i++) state.update(frame);
    expect(state.event).toBe(event);
  });
  it('prepares airborne copies without changing authored clips, proportions or bone rotations', () => {
    const root = new THREE.Group();
    root.name = 'Scene';
    const hips = new THREE.Bone();
    hips.name = 'Hips';
    hips.position.y = 1;
    root.add(hips);
    const jump = new THREE.AnimationClip('Jump', 1, [
      new THREE.VectorKeyframeTrack('Hips.position', [0, 0.5, 1], [0, 1, 0, 4, 3, 8, 1, 0.5, 2]),
      new THREE.QuaternionKeyframeTrack('Hips.quaternion', [0, 1], [0, 0, 0, 1, 0, 0.2, 0, 0.98]),
    ]);
    const authored = Array.from(jump.tracks[0].values);
    const prepared = physicsAirborneClip(root, jump);
    expect(Array.from(jump.tracks[0].values)).toEqual(authored);
    expect(Array.from(prepared.tracks[0].values)).toEqual([0, 1, 0, 0, 1, 0, 0, 0.5, 0]);
    expect(Array.from(prepared.tracks[1].values)).toEqual(Array.from(jump.tracks[1].values));
    const held = airborneHoldClip(root, jump);
    const mixer = new THREE.AnimationMixer(root);
    mixer.clipAction(held).play();
    mixer.update(0.3);
    const pose = hips.position.clone();
    mixer.update(2);
    expect(hips.position.equals(pose)).toBe(true);
    expect(hips.position.y).toBe(1);
  });
  it('crossfades promptly, retires actions, holds non-looping fall and only restarts on a new event', () => {
    const root = new THREE.Group();
    root.name = 'Model';
    const idle = new THREE.AnimationClip('Idle', 1, [
      new THREE.VectorKeyframeTrack('Model.position', [0, 1], [0, 0, 0, 0, 0, 0]),
    ]);
    const jump = new THREE.AnimationClip('Jump', 1, [
      new THREE.VectorKeyframeTrack('Model.position', [0, 1], [0, 0, 0, 0, 1, 0]),
    ]);
    const player = new ModelAnimationPlayer(root);
    player.select('runtime', idle);
    player.update(0.2);
    player.select('runtime', jump, 1, false, 0.07, 1);
    const action = player.action;
    player.update(0.04);
    expect(player.action?.getEffectiveWeight()).toBeGreaterThan(0.5);
    player.select('runtime', jump, 1, false, 0.07, 1);
    expect(player.action).toBe(action);
    player.update(0.05);
    expect(player.mixer.stats.actions.inUse).toBe(1);
    expect(player.mixer.stats.actions.total).toBe(1);
    player.select('runtime', jump, 1, false, 0.07, 2);
    expect(player.action).not.toBe(action);
    player.update(2);
    expect(root.position.y).toBe(1);
    expect(player.action?.paused).toBe(true);
    const held = player.action;
    player.select('runtime', jump, 1, true, 0.07, 2);
    expect(player.action).toBe(held);
    expect(player.action?.paused).toBe(false);
    expect(player.action?.loop).toBe(THREE.LoopRepeat);
    for (let i = 0; i < 20; i++) {
      player.select('runtime', idle, 1, true, 0.12, 2);
      player.update(0.2);
      player.select('runtime', jump, 1, false, 0.07, 3 + i);
      player.update(0.2);
    }
    expect(player.mixer.stats.actions.total).toBe(1);
    player.dispose();
    expect(root.position.y).toBe(0);
  });
});
