import type { RapierRigidBody, RapierCollider } from '@react-three/rapier';

// SceneNode owns registration. PlayerController checks world ownership before each use.
export const playerBinding: { body: RapierRigidBody | null; capsule: RapierCollider | null } = {
  body: null,
  capsule: null,
};
