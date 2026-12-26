import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  advancePreviewFrame,
  clipFromEditorTracks,
  EditorPreviewPlayer,
  readPreviewFrame,
  seekPreviewFrame,
} from './editorAnimationPlayback';

describe('editor animation transport', () => {
  it('keeps time per target/clip and advances once per frame at the configured speed', () => {
    seekPreviewFrame('rig', 'Walk', 15);
    expect(readPreviewFrame('rig', 'Walk', 0)).toBe(15);
    expect(readPreviewFrame('other', 'Walk', 0)).toBe(0);
    expect(readPreviewFrame('rig', 'Run', 0)).toBe(0);
    expect(advancePreviewFrame(15, 0.1, 1, 60, true).frame).toBe(18);
    expect(advancePreviewFrame(15, 0.1, 2, 60, true).frame).toBe(21);
    expect(advancePreviewFrame(15, 0.1, 0, 60, true).frame).toBe(15);
    expect(advancePreviewFrame(15, 0.1, -1, 60, true).frame).toBe(12);
  });
  it('wraps repeat playback and holds the last pose in once mode', () => {
    expect(advancePreviewFrame(59, 0.1, 1, 60, true)).toEqual({ frame: 2, finished: false });
    expect(advancePreviewFrame(1, 0.1, -1, 60, true)).toEqual({ frame: 58, finished: false });
    expect(advancePreviewFrame(59, 0.1, 1, 60, false)).toEqual({ frame: 60, finished: true });
    expect(advancePreviewFrame(1, 0.1, -1, 60, false)).toEqual({ frame: 0, finished: true });
    expect(advancePreviewFrame(0, 0.1, 1, 0, false).finished).toBe(true);
  });
  it('evaluates the selected action, seeks/resumes, resets and replaces clips without accumulating actions', () => {
    const root = new THREE.Group();
    const bone = new THREE.Bone();
    bone.name = 'Bone';
    root.add(bone);
    const player = new EditorPreviewPlayer(root);
    const move = new THREE.AnimationClip('Move', 2, [
      new THREE.VectorKeyframeTrack('Bone.position', [0, 1, 2], [0, 0, 0, 2, 0, 0, 0, 0, 0]),
    ]);
    const stretch = new THREE.AnimationClip('Stretch', 2, [
      new THREE.VectorKeyframeTrack('Bone.scale', [0, 1, 2], [1, 1, 1, 2, 2, 2, 1, 1, 1]),
    ]);
    player.select(move);
    player.evaluate(15);
    expect(bone.position.x).toBe(1);
    player.evaluate(15);
    expect(bone.position.x).toBe(1);
    player.evaluate(24);
    expect(bone.position.x).toBeCloseTo(1.6);
    player.evaluate(0);
    expect(bone.position.x).toBe(0);
    for (let i = 0; i < 4; i++) {
      player.select(stretch);
      player.select(move);
    }
    player.select(stretch);
    player.evaluate(30);
    expect(bone.position.x).toBe(0);
    expect(bone.scale.x).toBe(2);
    expect(player.mixer.stats.actions.inUse).toBe(1);
    expect(player.mixer.stats.actions.total).toBe(1);
    player.dispose();
    expect(player.mixer.stats.actions.inUse).toBe(0);
  });
  it('rebuilds persisted custom tracks with correct duration and quaternion interpolation', () => {
    const clip = clipFromEditorTracks(
      'Custom',
      [{ boneName: 'Bone', property: 'rotation', keyframes: { 0: [0, 0, 0], 30: [0, 0, Math.PI / 2] } }],
      1,
    );
    const root = new THREE.Group(),
      bone = new THREE.Bone();
    bone.name = 'Bone';
    root.add(bone);
    const player = new EditorPreviewPlayer(root);
    player.select(clip);
    player.evaluate(15);
    expect(bone.rotation.z).toBeCloseTo(Math.PI / 4);
    expect(clip.duration).toBe(1);
    player.dispose();
  });
});
