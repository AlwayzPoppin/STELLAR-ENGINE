import * as THREE from 'three';
import { characterMovementRole } from './characterAnimation';

type Movement = Parameters<typeof characterMovementRole>[0];
export type MotionReference = Map<THREE.Object3D, { position: THREE.Vector3; quaternion: THREE.Quaternion }>;

/** Animation state only: never changes jump impulses, steering or collision behavior. */
export class CharacterAirborneState {
  phase: 'ground' | 'jump' | 'fall' = 'ground';
  event = 0;
  private missingGround = 0;
  private contactTime = 0;
  private airTime = 0;
  private landingTime = 0;

  update(state: Movement & { jumpAccepted: boolean; delta: number; landingDuration: number }) {
    const dt = Math.min(Math.max(state.delta, 0), 0.1);
    let landed = false;
    if (state.jumpAccepted) {
      this.phase = 'jump';
      this.event++;
      this.missingGround = this.contactTime = this.airTime = this.landingTime = 0;
    } else if (state.swimming || state.climbing || state.dashing) {
      this.phase = 'ground';
      this.airTime = this.missingGround = this.contactTime = this.landingTime = 0;
    } else {
      this.contactTime = state.grounded ? this.contactTime + dt : 0;
      this.missingGround = state.grounded ? 0 : this.missingGround + dt;
      if (this.phase !== 'ground') {
        this.airTime += dt;
        // Descent is latched until actual contact or another accepted jump.
        if (this.phase === 'jump' && state.verticalSpeed < -0.35) this.phase = 'fall';
        if (this.contactTime >= 0.04 && this.airTime >= 0.08) {
          this.phase = 'ground';
          this.event++;
          landed = true;
          this.landingTime = Math.min(state.landingDuration, state.input ? 0.18 : 0.45);
        }
      } else if (this.missingGround >= 0.06 && (state.verticalSpeed < -0.35 || this.missingGround >= 0.2)) {
        this.phase = 'fall';
        this.airTime = this.missingGround;
        this.landingTime = 0;
      }
    }
    if (this.phase !== 'ground') return { role: this.phase, event: this.event, landed };
    if (state.input) this.landingTime = Math.min(this.landingTime, 0.18);
    const landing = this.landingTime > 0;
    this.landingTime = Math.max(0, this.landingTime - dt);
    return { role: landing ? 'land' : characterMovementRole({ ...state, grounded: true }), event: this.event, landed };
  }
}

/** Keep physics-owned translation out of runtime airborne copies. Preview stays authored. */
export function physicsAirborneClip(root: THREE.Object3D, source: THREE.AnimationClip, reference?: MotionReference) {
  const copy = source.clone();
  for (const track of copy.tracks) {
    const parsed = THREE.PropertyBinding.parseTrackName(track.name);
    const node = THREE.PropertyBinding.findNode(root, parsed.nodeName) as THREE.Object3D | null;
    if (!node) continue;
    const rest = reference?.get(node) ?? node;
    const rootBone = (node as THREE.Bone).isBone && !(node.parent as THREE.Bone)?.isBone;
    let containsBone = false;
    if (!(node as THREE.Bone).isBone)
      node.traverse((child) => {
        if ((child as THREE.Bone).isBone) containsBone = true;
      });
    if (parsed.propertyName === 'position' && (rootBone || node === root || containsBone)) {
      const firstY = track.values[1];
      for (let i = 0; i < track.values.length; i += 3) {
        // Retain root-bone crouch/compression; remove its authored travel and lift.
        track.values[i] = rest.position.x;
        track.values[i + 1] = rest.position.y + (rootBone ? Math.min(0, track.values[i + 1] - firstY) : 0);
        track.values[i + 2] = rest.position.z;
      }
    } else if (
      parsed.propertyName === 'quaternion' &&
      !(node as THREE.Bone).isBone &&
      (node === root || containsBone)
    ) {
      for (let i = 0; i < track.values.length; i += 4) rest.quaternion.toArray(track.values as any, i);
    }
  }
  return copy;
}

/** A stable midair pose, rather than replaying takeoff or freezing a walking frame. */
export function airborneHoldClip(root: THREE.Object3D, jump: THREE.AnimationClip, reference?: MotionReference) {
  let time = jump.duration * 0.45;
  const trajectory = jump.tracks.find((track) => {
    const parsed = THREE.PropertyBinding.parseTrackName(track.name);
    const node = THREE.PropertyBinding.findNode(root, parsed.nodeName) as THREE.Object3D | null;
    return parsed.propertyName === 'position' && (node as THREE.Bone)?.isBone && !(node?.parent as THREE.Bone)?.isBone;
  });
  if (trajectory) {
    let highest = -Infinity;
    for (let i = 0; i < trajectory.times.length; i++)
      if (trajectory.values[i * 3 + 1] > highest) {
        highest = trajectory.values[i * 3 + 1];
        time = trajectory.times[i];
      }
  }
  const prepared = physicsAirborneClip(root, jump, reference);
  const tracks = prepared.tracks.map((track) => {
    const values = (track as any).createInterpolant().evaluate(time);
    const copy = track.clone();
    copy.times = new Float32Array([0, 1]);
    copy.values = new Float32Array([...values, ...values]);
    return copy;
  });
  return new THREE.AnimationClip(`${jump.name} (airborne hold)`, 1, tracks);
}
