import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { animationPartFrame, resolveAnimationPart } from './animationFraming';

describe('animation part framing', () => {
  it('uses current world transforms and scales its editing distance with the character', () => {
    const root = new THREE.Group();
    root.position.set(10, 3, -4);
    root.scale.setScalar(2);
    root.rotation.y = Math.PI / 2;
    root.add(new THREE.Mesh(new THREE.BoxGeometry(1, 2, 1)));
    const hips = new THREE.Bone(),
      hand = new THREE.Bone();
    hips.name = 'Pelvis';
    hand.name = 'Armature:Hand';
    hand.position.set(1, 1, 0);
    hips.add(hand);
    root.add(hips);
    const camera = new THREE.PerspectiveCamera(50, 1.5, 0.01, 1000);
    const frame = animationPartFrame(root, hand, camera);
    expect(frame.center.distanceTo(hand.getWorldPosition(new THREE.Vector3()))).toBeLessThan(1e-6);
    expect(resolveAnimationPart(root, hand.uuid)).toBe(hand);
    expect(resolveAnimationPart(root, 'Armature:Hand')).toBe(hand);
    const distance = frame.distance;
    root.scale.setScalar(4);
    expect(animationPartFrame(root, hand, camera).distance).toBeCloseTo(distance * 2);
    expect(animationPartFrame(root, hips, camera).distance).toBeGreaterThan(
      animationPartFrame(root, hand, camera).distance,
    );
  });
  it('resolves transform track owners and safely ignores missing bones', () => {
    const root = new THREE.Group(),
      head = new THREE.Bone();
    head.name = 'Head';
    root.add(head);
    expect(resolveAnimationPart(root, 'Head.position')).toBe(head);
    expect(resolveAnimationPart(root, 'Missing.rotation')).toBeNull();
    expect(resolveAnimationPart(root, 'Root')).toBe(root);
  });
});
