import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import type { SceneObject } from '../store/useStore';
import {
  characterMovementRole,
  modelOrientationOffset,
  ModelAnimationPlayer,
  resolveCharacterClip,
} from './characterAnimation';

const object = (data: Partial<SceneObject>) =>
  ({
    id: 'p',
    name: 'Character',
    type: 'gltf',
    position: [0, 0, 0],
    rotation: [0, 0, 0],
    scale: [1, 1, 1],
    ...data,
  }) as SceneObject;
const clips = ['Walking', 'RestPose', 'FastMove', 'DropPose'].map((name) => new THREE.AnimationClip(name, 1, []));
describe('character animation ownership and locomotion', () => {
  it('uses configured roles instead of clip array order or preview selection', () => {
    const p = object({
      activeAnimation: 'Walking',
      baseLocomotion: { idle: 'RestPose', walk: 'Walking', run: 'FastMove', jump: null, fall: 'DropPose' },
    });
    expect(resolveCharacterClip(p, 'idle', clips)?.name).toBe('RestPose');
    expect(resolveCharacterClip(p, 'sprint', clips)?.name).toBe('FastMove');
    expect(resolveCharacterClip(p, 'fall', clips)?.name).toBe('DropPose');
    expect(resolveCharacterClip({ ...p, animationMap: { idle: 'DropPose' } }, 'idle', clips)?.name).toBe('DropPose');
  });
  it('never falls back to walking when idle or an airborne clip is missing', () => {
    expect(resolveCharacterClip(object({}), 'idle', clips)).toBeNull();
    const noAirborneClips = clips.slice(0, 3);
    expect(resolveCharacterClip(object({}), 'fall', noAirborneClips)).toBeNull();
    const p = object({ baseLocomotion: { idle: 'RestPose', walk: null, run: null, jump: null, fall: null } });
    expect(resolveCharacterClip(p, 'fall', noAirborneClips)?.name).toBe('RestPose');
  });
  it('separates falling, blocked movement, pushes, movement intent and sprint', () => {
    const state = { grounded: true, verticalSpeed: 0, horizontalSpeed: 0, input: false, sprint: false };
    expect(characterMovementRole(state)).toBe('idle');
    expect(characterMovementRole({ ...state, grounded: false, verticalSpeed: -10 })).toBe('fall');
    expect(characterMovementRole({ ...state, grounded: false, verticalSpeed: 5 })).toBe('jump');
    expect(characterMovementRole({ ...state, input: true })).toBe('idle');
    expect(characterMovementRole({ ...state, horizontalSpeed: 5 })).toBe('idle');
    expect(characterMovementRole({ ...state, input: true, horizontalSpeed: 5 })).toBe('walk');
    expect(characterMovementRole({ ...state, input: true, horizontalSpeed: 10, sprint: true })).toBe('sprint');
    expect(characterMovementRole({ ...state, input: false, horizontalSpeed: 0, crouching: true })).toBe('crouch');
    expect(characterMovementRole({ ...state, input: true, horizontalSpeed: 2, crouching: true })).toBe('crouch_walk');
  });
  it('resolves action clips by explicit assignments or matching names, with safe idle fallbacks', () => {
    const actionClips = ['Idle', 'Crouch_Idle', 'Crouch_Walk', 'DashForward', 'ClimbUp'].map(
      (name) => new THREE.AnimationClip(name, 1, []),
    );
    expect(resolveCharacterClip(object({}), 'crouch', actionClips)?.name).toBe('Crouch_Idle');
    expect(resolveCharacterClip(object({}), 'crouch_walk', actionClips)?.name).toBe('Crouch_Walk');
    expect(resolveCharacterClip(object({}), 'dash', actionClips)?.name).toBe('DashForward');
    expect(resolveCharacterClip(object({ animationMap: { dash: 'DashForward', climb: 'ClimbUp' } }), 'dash', actionClips)?.name)
      .toBe('DashForward');
    expect(resolveCharacterClip(object({ animationMap: { climb: 'ClimbUp' } }), 'climb', actionClips)?.name).toBe('ClimbUp');
  });
  it('keeps legacy model axis and explicit zero or imported metadata separate from heading', () => {
    expect(modelOrientationOffset(object({}))).toBe(180);
    expect(modelOrientationOffset(object({ userData: { forwardAxis: '+Z' } }))).toBe(0);
    expect(modelOrientationOffset(object({ userData: { forwardAxis: '+X' } }))).toBe(-90);
    expect(modelOrientationOffset(object({}), { forwardAxis: '-X' })).toBe(90);
    expect(
      modelOrientationOffset(object({ characterActions: { orientationOffset: 0 } as any }), { forwardAxis: '-Z' }),
    ).toBe(0);
  });
  it('restores preview transforms and morphs, replaces actions, and starts runtime independently', () => {
    const root = new THREE.Group();
    root.name = 'Model';
    root.position.set(1, 2, 3);
    const bone = new THREE.Bone();
    bone.name = 'Bone';
    root.add(bone);
    const mesh = new THREE.Mesh();
    mesh.morphTargetInfluences = [0.2];
    root.add(mesh);
    const shift = new THREE.AnimationClip('Preview', 1, [
      new THREE.VectorKeyframeTrack('Model.position', [0, 1], [1, 2, 3, 7, 8, 9]),
      new THREE.VectorKeyframeTrack('Bone.position', [0, 1], [0, 0, 0, 0, 2, 0]),
    ]);
    const idle = new THREE.AnimationClip('Idle', 1, [
      new THREE.VectorKeyframeTrack('Bone.scale', [0, 1], [1, 1, 1, 1, 1.1, 1]),
    ]);
    const player = new ModelAnimationPlayer(root);
    player.select('hierarchy', shift);
    player.update(0.5);
    expect(root.position.x).toBe(4);
    expect(bone.position.y).toBe(1);
    for (let i = 0; i < 3; i++) {
      player.select('hierarchy', idle);
      player.select('hierarchy', shift);
    }
    expect(player.mixer.stats.actions.total).toBe(1);
    player.select('runtime', idle);
    expect(root.position.toArray()).toEqual([1, 2, 3]);
    expect(bone.position.y).toBe(0);
    const action = player.action;
    player.update(0.2);
    player.select('runtime', idle);
    expect(player.action).toBe(action);
    expect(player.action?.time).toBeCloseTo(0.2);
    player.stop();
    expect(player.mixer.stats.actions.inUse).toBe(0);
    expect(mesh.morphTargetInfluences).toEqual([0.2]);
    expect(bone.scale.toArray()).toEqual([1, 1, 1]);
  });
});
