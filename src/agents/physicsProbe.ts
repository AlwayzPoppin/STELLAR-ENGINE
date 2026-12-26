import type { useRapier } from '@react-three/rapier';
import { PHYSICS_TIME_STEP } from '../physics/worldGravity';

type RigidBodyStateMap = ReturnType<typeof useRapier>['rigidBodyStates'];
type Probe = { runId: string; bodies: RigidBodyStateMap; steps: number };
let current: Probe | undefined;
export function attachPhysics(probe: Probe) {
  current = probe;
  return () => {
    if (current === probe) current = undefined;
  };
}

export function samplePhysics(runId: string | undefined, objectId?: string, offset = 0) {
  const probe = current;
  if (!probe || probe.runId !== runId) return null;
  const bodies = [];
  let total = 0;
  for (const { rigidBody: body, object } of probe.bodies.values()) {
    if (!body.isValid()) continue;
    const id = object.userData.id ?? (body.userData as { id?: string } | undefined)?.id;
    if (!id || (objectId && id !== objectId)) continue;
    if (total++ < offset || bodies.length >= 50) continue;
    const p = body.translation(),
      v = body.linvel(),
      r = body.rotation(),
      w = body.angvel();
    bodies.push({
      id,
      position: [p.x, p.y, p.z],
      velocity: [v.x, v.y, v.z],
      rotation: [r.x, r.y, r.z, r.w],
      angularVelocity: [w.x, w.y, w.z],
      dynamic: body.isDynamic(),
      sleeping: body.isSleeping(),
    });
  }
  return {
    steps: probe.steps,
    seconds: probe.steps * PHYSICS_TIME_STEP,
    stepSeconds: PHYSICS_TIME_STEP,
    total,
    next: offset + bodies.length < total ? offset + bodies.length : null,
    bodies,
  };
}
